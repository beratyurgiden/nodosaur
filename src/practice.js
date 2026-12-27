'use strict';
// Before a game: every button of it, twice, with nothing at stake. A movement that does not get
// through is made easier on the spot, so whatever works here works in the game.
const { Pad } = require('./gestures');
const TIMES = 2, PATIENCE_S = 5, EASIER = 0.75, CHANCES = 3, GAP_S = 0.5;

class Practice {
    constructor(cal, buttons, need = {}) {
        this.cal = structuredClone(cal);
        // Each once, then each again: one more look at the whole controller.
        this.asks = Array.from({ length: TIMES }, () => buttons).flat();
        // Here everything is one press; holding and switching belong to the game.
        this.buttons = buttons.map((b) => ({ ...b, key: null, mode: 'tap' }));   // no key: two movements for one key are asked one by one
        this.pad = new Pad(this.cal, this.buttons, true, need);
        this.at = 0; this.chances = 0; this.since = null; this.calm = null; this.hard = new Set(); this.said = '';
    }
    get ask() { return this.asks[this.at]; }
    get done() { return this.at >= this.asks.length; }
    /** One reading. Returns 'hit', 'miss', 'other' or ''. */
    update(t, f) {
        const downs = this.pad.update(t, f).filter((e) => e.down).map((e) => e.id);
        if (this.done) return '';
        // A new ask waits for a face at rest, so the last movement cannot answer it.
        if (this.since === null) {
            const quiet = !this.pad.held.size && this.pad.buttons.every((b) => (this.pad.levels[b.move] || 0) < 0.5);
            this.calm = quiet ? this.calm ?? t : null;
            if (this.calm !== null && t - this.calm >= GAP_S) { this.since = t; this.calm = null; }
            else return '';
        }
        if (downs.includes(this.ask.id)) { this._next(); return 'hit'; }
        if (downs.length) { this.said = this.buttons.find((b) => b.id === downs[0]).label; return 'other'; }
        if (t - this.since < PATIENCE_S) return '';
        const c = this.pad.cal[this.ask.move];
        if (c && ++this.chances < CHANCES) { c.reach = Math.max(c.asked * 0.4, (c.wobble || 0) * 6, c.reach * EASIER); this.since = t; return 'miss'; }
        this.hard.add(this.ask.id); this._next();
        return 'miss';
    }
    _next() { this.at++; this.chances = 0; this.since = null; this.said = ''; }
    /** What was learned here goes into the game. */
    result() {
        const out = structuredClone(this.cal);
        for (const b of this.buttons) if (this.pad.cal[b.move] && out[b.move]) { out[b.move].reach = this.pad.cal[b.move].reach; out[b.move].asked = Math.min(out[b.move].asked, Math.max(out[b.move].reach, out[b.move].asked * 0.8)); }
        return out;
    }
}
module.exports = { Practice };
