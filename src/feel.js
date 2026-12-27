'use strict';
// What the player set for the whole app: how much of each movement is needed, and how the pointer behaves.
const STEPS = [{ need: 0.6, name: 'very light' }, { need: 0.8, name: 'light' }, { need: 1, name: 'normal' }, { need: 1.25, name: 'firm' }, { need: 1.5, name: 'very firm' }];
const CHOICES = { speed: ['slow', 'normal', 'fast'], calm: ['light', 'normal', 'strong'], steer: ['follow', 'lean'], hold: ['short', 'normal', 'long'] };
const NAMES = { follow: 'follows your head', lean: 'glides while you lean' };
function read(text) {
    let was; try { was = JSON.parse(text) || {}; } catch { was = {}; }
    const out = { need: {} };
    for (const [m, n] of Object.entries(was.need || {})) if (STEPS.some((s) => s.need === n)) out.need[m] = n;
    for (const k in CHOICES) out[k] = CHOICES[k].includes(was[k]) ? was[k] : k === 'steer' ? 'follow' : 'normal';
    return out;
}
const stepOf = (feel, move) => Math.max(0, STEPS.findIndex((s) => s.need === (feel.need[move] ?? 1)));
module.exports = { STEPS, CHOICES, NAMES, read, stepOf };
