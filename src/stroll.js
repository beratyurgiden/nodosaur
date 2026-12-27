'use strict';
// Walking slower than a game knows how to. An arrow key has one speed: down. So for a small lean it is let go and
// pressed again a few times a second, and for a clear lean it simply stays down. Letting go never waits.
const PERIOD = 200, LEAST = 60, STEADY = 0.9;   // ms for one step, ms a game needs to notice a key, from this pace on no steps

class Stroll {
    constructor(press) { this.press = press; this.want = new Set(); this.down = new Set(); this.pace = 1; this.from = 0; }
    set(key, on, now) {
        if (on) { if (!this.want.size) this.from = now; this.want.add(key); } else this.want.delete(key);
        this.tick(now);
    }
    tick(now) {
        const step = this.pace >= STEADY || this.pace > 0 && (now - this.from) % Math.max(PERIOD, LEAST / this.pace) < Math.max(LEAST, this.pace * PERIOD);
        for (const k of [...this.down]) if (!step || !this.want.has(k)) { this.down.delete(k); this.press(k, false); }
        if (step) for (const k of this.want) if (!this.down.has(k)) { this.down.add(k); this.press(k, true); }
    }
    stop() { this.want.clear(); this.tick(this.from); }
}
module.exports = { Stroll, PERIOD, LEAST };
