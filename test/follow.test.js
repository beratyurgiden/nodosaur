'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Follow, Busy } = require('../src/follow');
const room = { left: 0, top: 0, right: 1500, bottom: 800, width: 1500 };
// Whole pixels and a face 92 of them wide, as the SDK gives it; + is the player's own right and down.
function run(F, script) { let t = 0, out; const all = []; for (const [secs, x, y, hold] of script) for (let i = 0; i < Math.round(secs * 30); i++) { t += 1 / 30; const n = (i % 2 ? 0.4 : 0) / 19; out = F.step(t, { px: 300 - x + n * 5, py: 200 + y - n * 4, size: 92 }, !!hold, room); all.push(out); } return all; }
const at = (F) => { F.begin(750, 400); return F; };

test('a head held still holds the pointer still', () => {
    const p = run(at(new Follow()), [[3, 0, 0]]).slice(20), xs = p.map((o) => o.x);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 3, `${Math.max(...xs) - Math.min(...xs)}`);
});
test('the same head position is the same place, and back again', () => {
    const p = run(at(new Follow()), [[1, 0, 0], [1, 30, 10], [1.5, 0, 0]]);
    assert.ok(p[55].x > 1000 && p[55].y > 450); assert.ok(Math.hypot(p.at(-1).x - 750, p.at(-1).y - 400) < 12, `${p.at(-1).x},${p.at(-1).y}`);
});
test('it arrives within a quarter of a second', () => {
    const p = run(at(new Follow()), [[1, 0, 0], [2, 36, 0]]), end = p.at(-1).x - 750;
    assert.ok(p[37].x - 750 > end * 0.85, `${(p[37].x - 750) / end}`);
});
test('a click keeps the place the pointer had before the face began to move', () => {
    const p = run(at(new Follow()), [[1, 0, 0], [0.1, 0, 4], [0.3, 0, 6, true], [1, 0, 0]]);
    assert.ok(Math.abs(p[36].y - 400) < 15, `${p[36].y}`); assert.ok(Math.abs(p.at(-1).y - 400) < 12);
});
test('at the edge, turning back is felt at once', () => {
    const p = run(at(new Follow()), [[1, 0, 0], [1, 120, 0], [0.3, 104, 0]]);
    assert.ok(p[55].x > 1490); assert.ok(p.at(-1).x < 1420, `${p.at(-1).x}`);
});
test('brows that rise fast are a click; brows that look raised in a turned head are not', () => {
    const fast = new Busy(); fast.step(0, { brows: 0 }); assert.equal(fast.step(0.1, { brows: 0.4 }), true);
    const slow = new Busy(); let any = false; for (let i = 0; i <= 30; i++) any ||= slow.step(i / 30, { brows: 0.3 * (i / 30) }); assert.equal(any, false);
});
