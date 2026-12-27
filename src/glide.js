'use strict';
// How a leaning head moves the pointer: still in the middle, slow and exact for a small lean, quicker only
// for somebody who keeps leaning. Never a jump: a head trembles, a pointer must not.
const SPEEDS = { 'very slow': 40, slow: 60, normal: 90, fast: 150 };   // pixels a second for a full lean; nothing goes faster than HURRY times this
const START = 0.38, REST = 0.26, FULL = 1, SMOOTH_S = 0.13, STOP_S = 0.05, FAR = 0.8, HURRY_S = 0.8, HURRY = 2;
const LOOK_S = 0.35, STEADY = 0.07, STEADY_S = 1, BACK_S = 1.2;   // finding the middle: where this head rests now, not where it rested while learning

class Glide {
    constructor(speed = 'normal') { this.top = SPEEDS[speed] || SPEEDS.normal; this.center(); this.halt(); }
    /** The pointer was called: how the head is held right now is the middle, if it is anywhere near one. */
    center() { this.mid = { x: 0, y: 0 }; this.first = []; this.since = null; this.calm = null; this.called = false; }
    halt() { this.x = this.y = 0; this.moving = false; this.far = null; this.last = null; }
    /** lean: -1..1 each way. still: stay where you are, whatever the head does. Returns pixels a second. */
    step(t, lean, still = false) {
        if (still) {
            // The mouth that called the pointer is still open: this is how the head is held before it goes anywhere.
            if (this.first) { this.first.push(lean); this.called = true; if (this.first.length > 18) this.first.shift(); }
            this.halt(); this.last = t; return { x: 0, y: 0 };
        }
        const dt = this.last === null ? 0 : Math.min(0.1, t - this.last), ease = (s) => 1 - Math.exp(-dt / s);
        this.last = t;
        if (this.first) {
            if (!this.called) { this.since ??= t; this.first.push(lean); if (t - this.since < LOOK_S) return { x: 0, y: 0 }; }
            for (const k of ['x', 'y']) { const v = this.first.map((p) => p[k]), m = v.reduce((a, b) => a + b, 0) / v.length; if (Math.max(...v) - Math.min(...v) < 0.25 && Math.abs(m) > 0.3 && Math.abs(m) < 0.75) this.mid[k] = m; }
            this.first = null;
        }
        // Somebody who slides down in the chair would otherwise have a pointer that creeps: a head that is held
        // steady, just out of the middle, is resting.
        const off = Math.hypot(lean.x - this.mid.x, lean.y - this.mid.y);
        if (!this.calm || off > START + 0.12 || Math.hypot(lean.x - this.calm.x, lean.y - this.calm.y) > STEADY) this.calm = { x: lean.x, y: lean.y, t };
        else if (t - this.calm.t > STEADY_S) for (const k of ['x', 'y']) this.mid[k] += (lean[k] - this.mid[k]) * (1 - Math.exp(-dt / BACK_S));
        // Starts gently, stops at once: going past a button is what makes a pointer feel too fast.
        for (const k of ['x', 'y']) { const to = lean[k] - this.mid[k]; this[k] += (to - this[k]) * ease(Math.abs(to) < Math.abs(this[k]) ? STOP_S : SMOOTH_S); }
        let { x, y } = this;
        // Hardly anybody leans exactly sideways, so nearly straight counts as straight.
        if (Math.abs(x) < Math.abs(y) * 0.35) x = 0; else if (Math.abs(y) < Math.abs(x) * 0.35) y = 0;
        const size = Math.hypot(x, y);
        this.moving = size > (this.moving ? REST : START);
        if (!this.moving) { this.far = null; return { x: 0, y: 0 }; }
        this.far = size > FAR ? this.far ?? t : null;
        const hurry = this.far === null ? 0 : Math.max(0, Math.min(1, (t - this.far - HURRY_S) / 0.8));
        const speed = this.top * Math.pow((Math.min(FULL, size) - REST) / (1 - REST), 1.5) * (1 + (HURRY - 1) * hurry);
        return { x: (x / size) * speed, y: (y / size) * speed };
    }
}
module.exports = { Glide, SPEEDS };
