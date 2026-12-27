'use strict';
// Learning a face, one movement at a time and at the player's own pace. There are only two things the
// screen ever asks: stay still, or do this one movement now. What comes next is never announced, and
// a movement is measured from the moment it is really seen, not from the moment it was asked for.
const { MOVES } = require('./gestures');

const REPS = 2, STILL_S = 1.8, PAUSE_S = 1.4, TRY_S = 5, HOLD_S = 0.4, GOT_S = 0.6, RETURN_S = 1.4;
// The least that counts as having moved, in the units of face.js. Far above what a resting face does.
const LEAST = { brows: 0.03, mouth: 0.08, smile: 0.05, left: 0.1, right: 0.1, up: 0.045, down: 0.045, tiltL: 0.06, tiltR: 0.06, browL: 0.025, browR: 0.025, lipsL: 0.035, lipsR: 0.035 };
const TURNED = 0.12;      // a head turned this far makes a resting brow look raised
const CALM_S = 0.5;       // how long a face has to be steady to count as resting
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };

/** One face that stands for many. */
function typical(faces) {
    return Object.fromEntries(Object.keys(faces[0]).filter((k) => typeof faces[0][k] === 'number').map((k) => [k, middle(faces.map((f) => f[k]))]));
}
const span = (faces, of) => { const v = faces.map(of).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * 0.95)] - v[Math.floor((v.length - 1) * 0.05)]; };

class Lesson {
    constructor(list) {
        this.list = list; this.at = 0; this.rep = 0; this.misses = 0; this.moved = 0;
        this.rest = []; this.seen = []; this.over = null; this.tries = {}; this.phase = 'still'; this.len = STILL_S; this.from = null; this.last = null;
    }
    get move() { return this.list[this.at]; }
    get done() { return this.at >= this.list.length; }
    _to(phase, len, t) { this.phase = phase; this.len = len; this.from = t; this.seen = []; this.over = null; }

    /** One reading. Returns true when the screen has something new to say. */
    update(t, f) {
        if (this.done) return false;
        if (this.from === null) this.from = t;
        // Nothing was read for a while: carry on as if that time had not passed.
        if (this.last !== null && t - this.last > 0.6) { this.from += t - this.last; this.over = null; }
        this.last = t; this.help = '';
        const into = t - this.from;
        this.bar = this.phase === 'do' ? Math.max(0, 1 - into / this.len) : Math.min(1, into / this.len);
        return this['_' + this.phase](t, f, into);
    }

    /** The resting face everything is compared with. If it moved, that was not a rest: once more. */
    _still(t, f, into) {
        if (into > 0.5) this.seen.push(f);
        if (into < this.len) return false;
        // A bad rest spoils everything after it, so it is asked for as often as it takes, a little less strictly.
        const lax = 1 + this.moved * 0.15;
        if (['brows', 'mouth', 'left', 'down'].some((id) => span(this.seen, MOVES[id].of) > LEAST[id] * lax * (id === 'left' ? 0.5 : 1))) { this.moved++; this._to('still', STILL_S, t); return true; }
        this.rest = this.seen; this.base = this.start = typical(this.seen);
        this._to('do', TRY_S, t);
        return true;
    }

    /** How far this movement is from the resting face just before it. */
    _off(id, f) { return MOVES[id].of(f) - MOVES[id].of(this.base); }

    _do(t, f, into) {
        const id = this.move, m = MOVES[id], x = this._off(id, f);
        // Something else is moving: raised brows and an open mouth lift the chin a little too. A turned head
        // only looks as if it raised its brows, more to one side than to the other, so that is no reason.
        const turned = !m.head && Math.abs(f.turn - this.base.turn) > TURNED;
        const nods = id === 'up' || id === 'down', face = (nods && this._off('brows', f) > LEAST.brows * 2) || (m.head && this._off('mouth', f) > LEAST.mouth);
        if (x > LEAST[id] && !turned && !face) {
            this.over ??= t; this.seen.push(f);
            if (t - this.over >= HOLD_S) {
                (this.tries[id] ||= []).push({ base: this.base, faces: this.seen });
                this._to('got', GOT_S, t);
                return true;
            }
            return false;
        }
        this.over = null; this.seen = [];
        if (turned) this.help = 'Keep your head facing the screen for this one.';
        if (face) this.help = 'Only your head for this one. Leave your face relaxed.';
        if (into < this.len) return false;
        // Not seen. One more chance; a good try from before still counts.
        if (++this.misses >= 2) this._next();
        this._to(this.done ? 'end' : 'pause', PAUSE_S, t);
        return true;
    }

    _got(t, f, into) {
        // The movement is often still growing when it is noticed.
        if (into < 0.25 && this._off(this.move, f) > LEAST[this.move]) this.tries[this.move].at(-1).faces.push(f);
        if (into < this.len) return false;
        this._to('back', RETURN_S, t);
        return true;
    }

    /** The next movement is only asked for once the last one is over and the face is steady again. */
    _back(t, f, into) {
        if (!this._calm(t, f, into)) return false;
        const id = this.move, reps = this.tries[id];
        // Two tries that hardly resemble each other: take a third, and let the middle one count.
        const size = reps.map((r) => middle(r.faces.map(MOVES[id].of)) - MOVES[id].of(r.base));
        const alike = Math.max(...size) < Math.min(...size) * 2, enough = MOVES[id].head ? 1 : REPS;   // a head turn is far bigger than is asked for later, so once will do
        if (reps.length > REPS || (reps.length >= enough && alike)) this._next();
        this._to(this.done ? 'end' : 'do', TRY_S, t);
        return true;
    }

    _pause(t, f, into) {
        if (!this._calm(t, f, into)) return false;
        this._to('do', TRY_S, t);
        return true;
    }

    /** People shift in their chair, so every movement is compared with the rest right before it. */
    _calm(t, f, into) {
        this.seen.push({ t, f });
        const late = this.seen.filter((x) => t - x.t <= CALM_S).map((x) => x.f), now = typical(late);
        const steady = into > CALM_S && ['brows', 'mouth', 'left', 'down'].every((id) => span(late, MOVES[id].of) < LEAST[id] * (id === 'left' ? 0.3 : 0.6))
            && this.list.every((id) => MOVES[id].of(now) - MOVES[id].of(this.start) < LEAST[id] * (MOVES[id].head ? 1 : 2));
        if (!steady && into < this.len) return false;
        if (steady) this.base = now;
        return true;
    }

    /** What calibrate() needs, with every try moved to the resting face of right now. */
    result() {
        const shift = (f, from) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' && k in from ? v - from[k] + this.base[k] : v]));
        return {
            rest: this.rest.map((f) => shift(f, this.start)),
            tries: Object.fromEntries(this.list.map((id) => [id, (this.tries[id] || []).map((r) => r.faces.map((f) => shift(f, r.base)))])),
        };
    }

    _next() { this.at++; this.misses = 0; }
}

module.exports = { Lesson };
