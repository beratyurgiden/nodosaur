'use strict';
// How a leaning head moves the pointer: still in the middle, slow and exact for a small lean, quicker only
// for somebody who keeps leaning. Never a jump: a head trembles, a pointer must not.
const SPEEDS = { slow: 210, normal: 320, fast: 520 };   // pixels a second for a full lean
const START = 0.38, REST = 0.26, FULL = 1.2, SMOOTH_S = 0.13, FAR = 0.8, HURRY_S = 0.7, HURRY = 1.8;

class Glide {
    constructor(speed = 'normal') { this.top = SPEEDS[speed] || SPEEDS.normal; this.halt(); }
    halt() { this.x = this.y = 0; this.moving = false; this.far = null; this.last = null; }
    /** lean: -1..1 each way. still: stay where you are, whatever the head does. Returns pixels a second. */
    step(t, lean, still = false) {
        if (still) { this.halt(); this.last = t; return { x: 0, y: 0 }; }
        const dt = this.last === null ? 0 : Math.min(0.1, t - this.last), share = 1 - Math.exp(-dt / SMOOTH_S);
        this.last = t;
        this.x += (lean.x - this.x) * share; this.y += (lean.y - this.y) * share;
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
