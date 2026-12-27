'use strict';
// The pointer that goes where the head goes, like a mouse in the hand: the way Project Gameface, Enable
// Viacam and Apple's "relative to head" do it. Where the head was when the pointer was called is where the
// pointer starts; the same head position always means the same place on the screen.
const REACH = { 'very slow': 1.6, slow: 1.1, normal: 0.8, fast: 0.55 };       // how much of a comfortable turn goes to the edge of the window
const TRAVEL = 0.85;                                        // that turn, in eye distances, until the player's own is known
const CUTOFF = { light: 2.2, normal: 1.3, strong: 0.7 };    // Hz: how calm a head at rest is made
const BETA = 9, SPEED_HZ = 1;                               // and how quickly that lets go once it moves
const CAP = { 'very slow': 300, slow: 450, normal: 700, fast: 1200 };   // pixels a second, whatever the head does
const REWIND_S = 0.18, EASE_S = 0.12;

/** The 1 euro filter (Casiez, Roussel, Vogel 2012): calm when slow, without lag when fast. */
class OneEuro {
    constructor(cutoff) { this.cutoff = cutoff; this.x = null; this.dx = 0; }
    step(x, dt) {
        if (this.x === null) { this.x = this.raw = x; return x; }
        if (dt <= 0) return this.x;
        const share = (hz) => { const r = 2 * Math.PI * hz * dt; return r / (r + 1); };
        this.dx += ((x - this.raw) / dt - this.dx) * share(SPEED_HZ); this.raw = x;
        this.x += (x - this.x) * share(this.cutoff + BETA * Math.abs(this.dx));
        return this.x;
    }
}

class Follow {
    constructor({ speed = 'normal', calm = 'normal', travel = TRAVEL } = {}) { this.reach = (REACH[speed] || REACH.normal) * travel; this.cap = CAP[speed] || CAP.normal; this.calm = CUTOFF[calm] || CUTOFF.normal; this.begin(0, 0); }
    /** The pointer is put down here. The head's own middle is taken from the first quiet reading after this. */
    begin(x, y) {
        this.home = { x, y }; this.out = { x, y }; this.from = null; this.last = null; this.size = null; this.unit = null;
        this.fx = new OneEuro(this.calm); this.fy = new OneEuro(this.calm);
        this.past = []; this.held = null; this.slip = { x: 0, y: 0 };
    }
    /**
     * @param {object} f      px, py: the nose in the camera picture; size: between the eyes, in the same unit
     * @param {boolean} hold  the face is clicking: stay, and undo what the start of that did to the pointer
     * @param {object} room   { left, top, right, bottom, width }
     */
    step(t, f, hold, room) {
        const dt = this.last === null ? 0 : Math.min(0.1, t - this.last); this.last = t;
        // Turning brings the eyes closer together in the picture, by a third in a real face. That is not moving
        // away from the camera, so the widest seen counts and is let go only slowly.
        this.unit ??= f.size; this.size = this.size === null ? f.size : this.size + (f.size - this.size) * Math.min(1, dt / (f.size > this.size ? 1 : 30));
        const x = this.fx.step(f.px / this.unit, dt), y = this.fy.step(f.py / this.unit, dt), by = this.unit / this.size;
        if (hold) {
            if (!this.held) { const back = this.past.find((p) => t - p.t <= REWIND_S) || this.out; this.held = { x: back.x, y: back.y }; }
            this.out = { ...this.held }; this.past = [];
            return this.out;
        }
        this.from ??= { x, y }; const was = { ...this.out };
        const px = room.width / 2 / this.reach;
        // Finer near the middle, quicker further out; at full reach both come to the same.
        const go = (u) => u * (0.65 + 0.35 * Math.min(2, Math.abs(u) / this.reach)) * px;
        // The camera sees you from the front: your left is on its right.
        const live = { x: this.home.x - go((x - this.from.x) * by), y: this.home.y + go((y - this.from.y) * by) };
        if (this.held) { this.slip = { x: this.held.x - live.x, y: this.held.y - live.y }; this.held = null; }
        const keep = Math.exp(-dt / EASE_S); this.slip.x *= keep; this.slip.y *= keep;
        // At an edge the middle moves along, so turning back is felt at once.
        for (const [k, lo, hi] of [['x', room.left, room.right], ['y', room.top, room.bottom]]) {
            const v = Math.max(lo, Math.min(hi, live[k])); this.home[k] += v - live[k]; live[k] = v;
            this.out[k] = Math.max(lo, Math.min(hi, v + this.slip[k]));
        }
        const far = Math.hypot(this.out.x - was.x, this.out.y - was.y), may = this.cap * dt;
        if (far > may) this.out = { x: was.x + (this.out.x - was.x) * may / far, y: was.y + (this.out.y - was.y) * may / far };
        this.out = { ...this.out }; this.past.push({ t, ...this.out });
        while (t - this.past[0].t > 0.4) this.past.shift();
        return this.out;
    }
}

/** How far this player's head goes in a comfortable turn, from what was learned: { left, right }, each a list of tries. */
function travelOf(rest, tries) {
    const mid = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
    if (!rest.length || !(rest[0].size > 0)) return TRAVEL;
    const x = mid(rest.map((f) => f.px)), size = mid(rest.map((f) => f.size));
    const far = [...(tries.left || []), ...(tries.right || [])].filter((t) => t.length).map((t) => Math.max(...t.map((f) => Math.abs(f.px - x))) / size);
    return far.length ? Math.max(0.35, Math.min(1.2, mid(far))) : TRAVEL;
}

/** Is a click being made right now? Only a quick rise counts: a turned head can make brows look a little raised. */
class Busy {
    constructor() { this.past = []; this.since = null; this.top = 0; }
    step(t, { brows = 0, mouth = 0 }) {
        this.past.push([t, brows]); while (t - this.past[0][0] > 0.2) this.past.shift();
        if (this.since === null && brows - Math.min(...this.past.map((p) => p[1])) >= 0.2) { this.since = t; this.top = 0; }
        if (this.since !== null) { this.top = Math.max(this.top, brows); if (brows < this.top * 0.5 || t - this.since > 0.8) this.since = null; }
        return this.since !== null || mouth > 0.25;
    }
}
module.exports = { Follow, Busy, travelOf, OneEuro, REACH, CUTOFF };
