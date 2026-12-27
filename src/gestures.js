'use strict';
// Decides which face movements are button presses.
//
// Each movement is scaled to the player: 0 is their own resting face, 1 is the size of
// that movement when they were asked to do it. A press then has to survive the filter,
// because talking, laughing and blinking move the same muscles.

const MOVES = {
    brows: { name: 'Raise your eyebrows', short: 'Brows up', of: (f) => f.brows },
    mouth: { name: 'Open your mouth', short: 'Mouth open', of: (f) => f.mouth, lips: true },
    smile: { name: 'Smile', short: 'Smile', of: (f) => f.smile, lips: true },
    left: { name: 'Turn your head a little to the left', short: 'Head left', of: (f) => f.turn, head: true, most: 0.25 },
    right: { name: 'Turn your head a little to the right', short: 'Head right', of: (f) => -f.turn, head: true, most: 0.25 },
    up: { name: 'Lift your chin a little', short: 'Head up', of: (f) => -f.nod, head: true, most: 0.16 },
    down: { name: 'Lower your chin a little', short: 'Head down', of: (f) => f.nod, head: true, most: 0.16 },
    tiltL: { name: 'Tip your head to your left shoulder, a little', short: 'Tip left', of: (f) => f.tilt, tip: true, most: 0.22, extra: true },
    tiltR: { name: 'Tip your head to your right shoulder, a little', short: 'Tip right', of: (f) => -f.tilt, tip: true, most: 0.22, extra: true },
    // Not everyone can do these, so they are only offered to people who can.
    browL: { name: 'Raise only your left eyebrow', short: 'Left brow', of: (f) => f.browside, extra: true },
    browR: { name: 'Raise only your right eyebrow', short: 'Right brow', of: (f) => -f.browside, extra: true },
    lipsL: { name: 'Pull your mouth to the left', short: 'Mouth left', of: (f) => f.lipside, lips: true, extra: true },
    lipsR: { name: 'Pull your mouth to the right', short: 'Mouth right', of: (f) => -f.lipside, lips: true, extra: true },
};

// 'most' caps how far the stick can ask for: people learn it with big turns, but a big turn takes the
// eyes off the game, and seen from the side a resting brow looks raised.
// With the mouth open the same head movements are other buttons, the way Shift works.
for (const [id, way] of [['left', 'to the left'], ['right', 'to the right'], ['up', 'up'], ['down', 'down']]) {
    MOVES['open-' + id] = { name: `Open your mouth and turn ${way}`.replace('turn up', 'lift your chin').replace('turn down', 'lower your chin'), short: `Mouth open + ${id}`, open: id, lips: true };
}

const ON = 0.55, OFF = 0.35;
const WIDE_S = 0.3;         // no syllable keeps a mouth wide open this long
const ECHO_S = 2;           // the SDK's talking signal stays on this long after a mouth has closed
const LIPS_MOVE = 0.1;      // a mouth stiller than this, of a full opening, is not talking
const SETTLE_S = 2;         // a head kept this still is resting there
const AGAIN = 0.25;         // the next press of the same movement starts from wherever the last one eased to
const SAME_S = 0.35;        // chin and brows often go up together: for the same key that is one press
const TALK_TAIL_S = 0.9;    // speech has gaps; stay careful through them
const FACE_LOST_S = 0.4;
const WALK_LOST_S = 1;      // a walk goes on through a short gap in the readings
// Of a full lean. side: share of the larger direction that makes it a diagonal; turn: seconds a new direction has to
// last; back: this much less than the furthest of the last moment is a head on its way back; again: seconds a new
// start has to last right after a stop, because a head that comes back swings a little past the middle.
const WALK = { on: 0.42, off: 0.27, side: 0.6, sideOff: 0.45, turn: 0.08, back: 0.72, again: 0.16, after: 0.6, slow: 0.45, full: 1.15, least: 0.2, early: 0, gain: 1.4, gainNear: 6, near: 1.5 };
const MID_STILL = 0.07, MID_AFTER_S = 0.6, MID_S = 0.8, MID_MOST = 0.5;   // where a head rests while playing is the middle, not where it rested while learning
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** rest: features while still. tries: { move: [[features...], ...] }. */
function calibrate(rest, tries) {
    const out = {};
    for (const [id, reps] of Object.entries(tries)) {
        const of = MOVES[id].of, base = rest.map(of), zero = median(base);
        const wobble = median(base.map((x) => Math.abs(x - zero))) * 1.48;
        const peaks = reps.map((r) => {
            const v = r.map((f) => of(f) - zero).sort((a, b) => a - b), at = (q) => v[Math.floor((v.length - 1) * q)] ?? 0;
            return at(0.9);
        });
        const shown = median(peaks), reach = Math.min(shown, MOVES[id].most ?? Infinity);
        out[id] = { zero, reach, wobble, asked: reach, clear: shown > 0 && shown > wobble * 6 };
    }
    // How much each head movement seems to raise this player's brows: it depends on the face and on where
    // the camera stands, and is often more to one side than to the other.
    if (out.brows) for (const [id, reps] of Object.entries(tries)) {
        if (!MOVES[id].head || !out[id].clear) continue;
        const { zero, reach } = out[id], far = reps.flat().filter((f) => MOVES[id].of(f) - zero > reach * 0.7);
        // For each full lean: people learn it with turns two or three times as big as a game asks for.
        out[id].lifts = Math.max(0, Math.min(out.brows.reach * 0.6, median(far.map((f) => (MOVES.brows.of(f) - out.brows.zero) / ((MOVES[id].of(f) - zero) / reach))))) || 0;
    }
    // A head turns both ways. If one side was not caught, start from the size of the other; the practice
    // before a game then fits it. No direction is ever left dead.
    for (const [a, b] of [['left', 'right'], ['right', 'left'], ['up', 'down'], ['down', 'up']]) {
        if (out[a] && out[b] && !out[a].clear && out[b].clear) out[a] = { ...out[a], reach: out[b].reach, asked: out[b].reach, clear: true, guessed: true };
    }
    return out;
}

class Pad {
    /**
     * @param {object} cal      from calibrate()
     * @param {Array} buttons   { id, move, mode: 'tap' | 'hold' | 'switch', wait, still }: 'wait' is how long the
     *                          movement must last, 'still' asks for a head that is not leaning meanwhile
     * @param {boolean} filter  false gives the plain threshold version, for comparison
     * @param {object} need     { move: share } what the player set: 1 as learned, less for a lighter movement
     */
    constructor(cal, buttons, filter = true, need = {}) {
        this.need = need;
        this.cal = structuredClone(cal);
        this.buttons = buttons;
        this.taps = new Set(buttons.filter((b) => b.mode === 'tap' && MOVES[b.move].head).map((b) => b.move));
        // Head directions that are held, both ways: walking. The head is one stick then, not four buttons.
        const walk = buttons.filter((b) => b.mode === 'hold' && MOVES[b.move].head);
        this.walk = filter && walk.length > 2 ? walk : null;
        this.shift = buttons.some((b) => MOVES[b.move].open);   // is an open mouth a Shift here?
        this.shifted = false; this.used = false; this.tapUp = null;
        this.filter = filter;
        this.levels = {};
        this.active = {};       // movement currently past its threshold
        this.top = {}; this.low = {}; this.fired = {}; this.kept = {};
        this.since = {};
        this.held = new Set();  // buttons down right now
        this.mid = { x: 0, y: 0 }; this.pace = 1;
        this.presses = 0;
        this.peak = {}; this.recent = {}; this.missed = {};
        this.eased = {};         // movements that now need less than when the face was learned
        this.talkUntil = -Infinity; this.laughUntil = -Infinity;
        this.wideFrom = null; this.echoUntil = -Infinity; this.shut = false; this.lips = []; this.saying = false;
        this.seen = null;
        this.why = '';
    }

    /** Things the SDK says about the whole face rather than one point of it. */
    mood(t, { talking, happy }) {
        if (talking !== undefined) this.saying = !!talking;    // weighed in update(), next to what the lips do in the same frame
        if (happy != null && happy >= 60) this.laughUntil = t + 0.5;
    }

    _lipsMove() {
        if (!this.cal.mouth) return true;   // this player's mouth was not learned, so take the SDK's word
        const v = this.lips.map((l) => l[1]);
        return Math.max(...v) - Math.min(...v) >= LIPS_MOVE;
    }

    _mouth(t) {
        const level = this.levels.mouth || 0;
        this.lips.push([t, level]);
        while (t - this.lips[0][0] > 1.5) this.lips.shift();
        if (level >= ON) {
            this.wideFrom ??= t;
            if (t - this.wideFrom >= WIDE_S) { this.echoUntil = t + ECHO_S; this.talkUntil = -Infinity; this.shut = false; }
        } else {
            this.wideFrom = null;
            // Closed after the long opening, and moving again: now it may be speech.
            if (level < 0.12) this.shut = true; else if (this.shut && level > 0.2) this.echoUntil = -Infinity;
        }
        // The SDK also says "talking" for a mouth that opened once, for a second and a half after it closed,
        // and for a head that turns with the mouth shut. Only lips that keep moving count as speech here.
        // It can also begin only after the mouth has closed, so its silence counts from a second later.
        if (!this.saying) { if (t > this.echoUntil - ECHO_S + 1) this.echoUntil = -Infinity; }
        else if (!(t < this.echoUntil) && this._lipsMove()) this.talkUntil = t + TALK_TAIL_S;
    }

    /**
     * A head that has settled somewhere else, sitting back for example, is not a movement that goes on for ever.
     * Only up and down, which change with how you sit, and only where they are single presses.
     */
    _settle(id, x, t) {
        const c = this.cal[id], k = this.kept[id], level = this.levels[id];
        if (level < 0.3 || level > 1.5 || !k || Math.abs(x - k.x) > c.reach * 0.2) { this.kept[id] = { x, t }; return; }
        if (t - k.t < SETTLE_S) return;
        c.zero += x; this.kept[id] = null;
        const back = this.cal[id === 'up' ? 'down' : 'up'];
        if (back) back.zero -= x;
        this.levels[id] = 0;
    }

    _veto(id, t, still = false) {
        if (!this.filter) return '';
        const m = MOVES[id];
        // People nod and turn as they talk, so then the stick wants a clearer lean.
        if (t < this.talkUntil && (!m.head || (this.levels[id] || 0) < 0.95)) return 'talking';
        if (t < this.laughUntil && id !== 'smile') return 'laughing';
        // Brows go up by themselves when a mouth opens wide.
        if (id === 'brows' && (this.levels.mouth || 0) > 0.3) return 'mouth open';
        // A turned head is part of playing; only a much bigger turn is looking away.
        const far = typeof still === 'number' ? still : still ? 0.8 : 1.4;
        if (!m.head && Math.max(...['left', 'right', 'up', 'down'].map((k) => this.levels[k] || 0)) > far) return 'looking away';
        return '';
    }

    /** One frame. Returns [{ id, down }] for buttons that changed. */
    update(t, f) {
        const events = [];
        if (!f) return this.idle(t);
        const dt = this.seen === null ? 0 : Math.min(0.2, t - this.seen);
        this.seen = t; this.why = '';
        let lifted = 0;
        for (const id in this.cal) {
            const c = this.cal[id];
            if (c.lifts && c.reach > 0) lifted += c.lifts * Math.min(3, Math.max(0, (MOVES[id].of(f) - c.zero) / c.reach));
        }
        for (const id of Object.keys(this.cal)) {
            const c = this.cal[id];
            const x = MOVES[id].of(f) - c.zero - (id === 'brows' ? lifted : 0);
            this.levels[id] = c.reach > 0 ? Math.max(0, x / c.reach) / (this.need[id] ?? 1) : 0;
            if (this.filter && (id === 'up' || id === 'down') && this.taps.has(id)) this._settle(id, x, t);
            if (this.filter && !MOVES[id].head && !MOVES[id].tip) this._keepUp(id, t);
            // People settle and slouch: let the resting point follow, slowly, and only at rest.
            if (Math.abs(x) < Math.abs(c.reach) * 0.3) c.zero += x * Math.min(1, dt / 6);
        }
        this._mouth(t);
        if (this.walk) this._walk(t, events);
        if (this.shift) this._shift(t, events);
        for (const b of this.buttons) {
            if (this.walk?.includes(b)) continue;
            const id = b.move, was = !!this.active[id];
            if (this.shift && id === 'mouth') continue;
            let level = this.levels[id] || 0;
            if (MOVES[id].open) level = this.levels[id] = this.shifted ? this.levels[MOVES[id].open] || 0 : 0;
            else if (this.shifted && MOVES[id].head) level = 0;
            const tap = this.filter && b.mode === 'tap' && !MOVES[id].lips, back = MOVES[id].head ? 0.5 : 0.6;
            if (was) this.top[id] = Math.max(this.top[id] || 0, level); else this.low[id] = Math.min(this.low[id] ?? 0, level);
            // Quick repeats: nobody brings a face all the way back between two hops.
            const over = was && (level < OFF || (tap && level < this.top[id] * back));
            if (!was && level >= ON && !(tap && level < this.low[id] + AGAIN * Math.max(1, this.low[id] > 0 ? this.top[id] || 1 : 1))) {
                if (this.since[id] == null) this.since[id] = t;
                const wait = !this.filter ? 0 : b.wait ?? (MOVES[id].lips ? 0.12 : 0);
                if (t - this.since[id] < wait) continue;
                const veto = this._veto(id, t, b.still);
                if (veto) { this.why = veto; continue; }
                this.active[id] = true; this.top[id] = level;
                const last = b.key && this.fired[b.key];
                if (tap && last && last.move !== id && t - last.t < SAME_S) continue;
                if (b.key) this.fired[b.key] = { t, move: id };
                this.presses++;
                if (MOVES[id].open) this.used = true;
                const other = b.stops && this.buttons.find((x) => x.id === b.stops);
                if (other) this._set(other, false, events);
                if (b.mode === 'switch') this._set(b, !this.held.has(b.id), events);
                else this._set(b, true, events);
            } else if (was ? over : level < ON) {
                this.since[id] = null; if (was) this.low[id] = level;
                if (was) { this.active[id] = false; if (b.mode !== 'switch') this._set(b, false, events); }
            }
        }
        return events;
    }

    /**
     * Walking: a small lean walks slowly, a clear one at the game's own speed (pace, 0 to 1), and a clear lean both ways
     * is a diagonal. It stops as soon as the head starts back, not when it arrives: by then the figure is past the spot.
     * Talking never holds a step back: a figure that won't go is worse than one step too many.
     */
    _walk(t, events) {
        const l = this.levels, mid = this.mid, rx = (l.right || 0) - (l.left || 0), ry = (l.down || 0) - (l.up || 0);
        const x = rx - mid.x, y = ry - mid.y, far = Math.max(Math.abs(x), Math.abs(y)), going = this.walk.some((b) => this.held.has(b.id));
        const dt = this.walked == null ? 0 : Math.min(0.1, t - this.walked); this.walked = t;
        // Only a head that stands still while nobody walks shows where it rests.
        if (going || !this.still || Math.hypot(rx - this.still.x, ry - this.still.y) > MID_STILL) this.still = { x: rx, y: ry, t };
        else if (t - this.still.t > MID_AFTER_S) for (const [k, v] of [['x', rx], ['y', ry]]) mid[k] = Math.max(-MID_MOST, Math.min(MID_MOST, mid[k] + (v - mid[k]) * (1 - Math.exp(-dt / MID_S))));
        this.furthest = going ? Math.max(far, (this.furthest || 0) - dt * 0.5) : far;
        const back = going && far < this.furthest * WALK.back;
        const want = (b, v) => { const was = this.held.has(b.id); return !back && far >= (going ? WALK.off : WALK.on) && v >= far * (was ? WALK.sideOff : WALK.side) && v >= (was ? WALK.off * 0.7 : WALK.off); };
        const now = this.walk.map((b) => [b, want(b, { left: -x, right: x, up: -y, down: y }[b.move])]);
        const next = now.filter((n) => n[1]).map((n) => n[0].id).join();
        if (going && !next) { this.stopped = t; this.lowest = far; }
        if (!going && next) {
            // Stopped on the way back: the same lean, still there, is not a new one.
            this.lowest = Math.min(this.lowest ?? 0, far);
            if (t - (this.stopped ?? -9) < WALK.after) { if (far < this.lowest + 0.12) return; this.begun ??= t; if (t - this.begun < WALK.again) return; }
        } else this.begun = null;
        // On the way round a head brushes past directions nobody meant. A stop never waits.
        const turning = going && next && now.some(([b, down]) => down !== this.held.has(b.id));
        if (!turning) this.turnTo = null;
        else if (this.turnTo?.next !== next) { this.turnTo = { next, t }; return; } else if (t - this.turnTo.t < WALK.turn) return;
        // The last bit to a spot is made of short walks, so every walk begins slowly and only one that goes on gets fast.
        if (!going || (turning && this.walk.every((b) => !this.held.has(b.id) || !next.includes(b.id)))) { this.near = t - (this.stopped ?? -9) < WALK.near || going; this.setOff = t; }
        const lean = Math.max(0, Math.min(1, (far - WALK.slow) / (WALK.full - WALK.slow))), on = Math.min(1, WALK.early + (t - this.setOff) / (this.near ? WALK.gainNear : WALK.gain));
        this.pace = WALK.least + (1 - WALK.least) * Math.min(lean, on);
        for (const [b, down] of now) if (!down) this._set(b, false, events);
        for (const [b, down] of now) if (down) { if (!this.held.has(b.id)) this.presses++; this._set(b, true, events); }
    }

    /**
     * Where an open mouth is a Shift, it can only be a button of its own once it closes again
     * and nothing was done with it.
     */
    _shift(t, events) {
        const level = this.levels.mouth || 0, b = this.buttons.find((x) => x.move === 'mouth');
        if (this.tapUp !== null && t >= this.tapUp) { this.tapUp = null; if (b) this._set(b, false, events); }
        if (!this.shifted && level >= ON) {
            this.why = this._veto('mouth', t);
            if (!this.why) { this.shifted = true; this.used = false; this.opened = t; }
        } else if (this.shifted && level < OFF) {
            this.shifted = false;
            if (b && !this.used && t - this.opened >= 0.1 && !this._veto('mouth', t)) { this._set(b, true, events); this.presses++; this.tapUp = t + 0.08; }
        }
    }

    /**
     * Movements shrink over a long game. When the last few presses, or a few tries in a row that
     * did not quite make it, were smaller than the ones learned, ask for less. Never below what
     * can be told from a resting face, and never less than half of what was first shown.
     */
    _keepUp(id, t) {
        const need = this.need[id] ?? 1, level = this.levels[id] * need, c = this.cal[id];
        if (level > 0.3 && ['left', 'right', 'up', 'down'].some((k) => (this.levels[k] || 0) > 0.4)) this.leaned = true;
        if (level > 0.3) { this.peak[id] = Math.max(this.peak[id] || 0, level); return; }
        const peak = this.peak[id], leaned = this.leaned; if (!peak || level > 0.2) return;
        this.peak[id] = 0; this.leaned = false;
        if (leaned) return;      // brows that stirred with the head say nothing about how they are raised
        if (t < this.talkUntil || t < this.laughUntil) return;
        if (peak < ON * need) {
            const m = (this.missed[id] || []).filter((x) => t - x.t < 8); m.push({ t, peak }); this.missed[id] = m;
            if (m.length < 3) return;
            this.missed[id] = []; this._ask(id, median(m.map((x) => x.peak)));
        } else {
            const r = this.recent[id] ||= []; r.push(peak); if (r.length < 4) return;
            this.recent[id] = []; const usual = median(r);
            if (usual < 0.85 || usual > 1.2) this._ask(id, usual);
        }
    }

    _ask(id, share) {
        const c = this.cal[id], floor = Math.max(c.asked * 0.5, (c.wobble || 0) * 6);
        c.reach = Math.min(c.asked, Math.max(floor, c.reach * share));
        this.eased[id] = c.reach / c.asked;
    }

    /** No face for a moment: let go of everything, so nothing stays stuck. */
    idle(t) {
        if (this.seen !== null && t - this.seen < (this.walk ? WALK_LOST_S : FACE_LOST_S)) return [];
        return this.release();
    }

    release() {
        const events = [];
        for (const b of this.buttons) if (this.held.has(b.id)) this._set(b, false, events);
        this.active = {}; this.since = {}; this.shifted = false; this.tapUp = null;
        return events;
    }

    _set(b, down, events) {
        if (down === this.held.has(b.id)) return;
        if (down) this.held.add(b.id); else this.held.delete(b.id);
        events.push({ id: b.id, down });
    }
}

module.exports = { MOVES, Pad, calibrate };
