'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { Lesson } = require('../src/learn'); const { calibrate } = require('../src/gestures');
const still = { brows: 0.5, browside: 0, lipside: 0, mouth: 0.02, smile: 0.7, turn: 0, tilt: 0, nod: 0.5, gaze: null };
const DO = { brows: { brows: 0.6 }, mouth: { mouth: 0.35 }, left: { turn: 0.2 }, right: { turn: -0.2 } };
/** who(lesson, secondsIntoPhase, t) gives the face at that moment. */
function run(list, who, max = 90) {
    const L = new Lesson(list), log = []; let t = 0, from = 0, was = '';
    while (!L.done && t < max) {
        t += 1 / 30; if (L.phase !== was) { was = L.phase; from = t; log.push(`${L.phase}:${L.move}`); }
        const n = () => (Math.sin(t * 77) * 0.002);
        const f = { ...still, ...who(L, t - from, t) }; for (const k in f) if (f[k] !== null) f[k] += n();
        L.update(t, f);
    }
    const { rest, tries } = L.result();
    return { L, log, t, cal: calibrate(rest, tries) };
}
const good = (L, s) => (L.phase === 'do' && s > 0.6 ? DO[L.move] : L.phase === 'got' && s < 0.6 ? DO[L.move] : {});

test('someone who follows the screen is learned, face movements twice and head turns once, in good time', () => {
    const { log, t, cal } = run(['brows', 'mouth', 'left', 'right'], good);
    assert.equal(log.filter((x) => x.startsWith('got')).length, 6);
    assert.ok(Object.values(cal).every((c) => c.clear)); assert.ok(Math.abs(cal.brows.reach - 0.1) < 0.01); assert.ok(t < 25, t);
});
test('moving early or during a rest is not measured', () => {
    const { cal, log } = run(['brows', 'mouth'], (L, s) => (L.phase === 'back' && s > 0.3 && s < 0.9 ? { mouth: 0.6 } : good(L, s)));
    assert.ok(Math.abs(cal.mouth.reach - 0.33) < 0.02, cal.mouth.reach); assert.ok(log.length > 6);
});
test('a rest that was not a rest is taken again', () => {
    const { L, cal } = run(['brows'], (L, s, t) => (t < 2.4 ? { brows: t > 1.2 ? 0.6 : 0.5 } : good(L, s)));
    assert.equal(L.moved, 1); assert.ok(Math.abs(cal.brows.zero - 0.5) < 0.01);
});
test('the wrong movement does not count, and one that never comes is left out', () => {
    const { cal, L } = run(['left', 'brows'], (L, s) => (L.phase === 'do' && L.move === 'left' ? { turn: -0.2 } : good(L, s)));
    assert.ok(!cal.left.clear); assert.ok(!L.tries.left); assert.ok(cal.brows.clear);
});
test('raised brows that lift the chin are not a lifted chin', () => {
    const { cal } = run(['up'], (L) => (L.phase === 'do' ? { brows: 0.6, nod: 0.44 } : {}));
    assert.ok(!cal.up.clear);
});
test('shifting in the chair between movements does not become a movement', () => {
    const { cal } = run(['brows', 'right'], (L, s) => { const f = good(L, s), off = L.at || (L.phase === 'back' && L.tries.brows.length > 1 && s > 0.1) ? -0.08 : 0; return { ...f, turn: (f.turn || 0) + off }; });
    assert.ok(Math.abs(cal.right.reach - 0.2) < 0.02, cal.right.reach); assert.ok(Math.abs(cal.right.zero - 0.08) < 0.01);
});
test('a turned head that looks as if it raised its brows is still a turned head', () => {
    // Numbers from a real face: turning right by 0.3 showed the brows 0.04 higher, turning left did not.
    const { cal } = run(['brows', 'left', 'right'], (L, s) => { const f = good(L, s); return f.turn < 0 ? { turn: -0.3, brows: 0.54 } : f; });
    assert.ok(cal.right.clear && !cal.right.guessed); assert.ok(cal.right.lifts > 0.03); assert.equal(Math.round(cal.left.lifts * 50), 0);
});
test('a side that was never caught starts from the other side, not from nothing', () => {
    const { cal } = run(['left', 'right'], (L, s) => (L.move === 'right' ? {} : good(L, s)));
    assert.ok(cal.right.guessed); assert.equal(cal.right.reach, cal.left.reach);
});
test('a hole in the readings does not use up the time', () => {
    const L = new Lesson(['brows']); let t = 0; while (L.phase !== 'do') L.update(t += 1 / 30, still);
    L.update(t += 20, still); assert.equal(L.phase, 'do'); assert.ok(L.bar > 0.9);
});
