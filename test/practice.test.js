'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { Practice } = require('../src/practice'); const { calibrate } = require('../src/gestures');
const still = { brows: 0.5, mouth: 0.02, smile: 0.7, turn: 0, tilt: 0, nod: 0.5 };
const cal = calibrate(Array(60).fill(still), { brows: [Array(20).fill({ ...still, brows: 0.6 })], left: [Array(20).fill({ ...still, turn: 0.2 })], right: [Array(20).fill({ ...still, turn: -0.2 })] });
const buttons = ['brows', 'left', 'right'].map((m) => ({ id: m, label: m, move: m, mode: 'hold' }));
function run(answer, max = 120) {
    const P = new Practice(cal, buttons), got = []; let t = 0, from = 0, was = null;
    while (!P.done && t < max) { t += 1 / 25; if (P.since !== was) { was = P.since; from = t; } const r = P.update(t, { ...still, ...(P.since !== null && t - from > 0.5 && t - from < 2 ? answer(P) : {}) }); if (r) got.push(r); }
    return { P, got, t };
}
const right = (size) => (P) => ({ brows: { brows: 0.5 + 0.1 * size }, left: { turn: 0.2 * size }, right: { turn: -0.2 * size } })[P.ask.move];
test('every button is asked twice and hit', () => { const { got, t } = run(right(1)); assert.deepEqual(got, Array(6).fill('hit')); assert.ok(t < 15, t); });
test('movements that are too small are met halfway, and the game keeps that', () => {
    const { P, got } = run(right(0.45)); assert.equal(got.filter((x) => x === 'hit').length, 6); assert.ok(P.result().brows.reach < cal.brows.reach); assert.equal(P.hard.size, 0);
});
test('the wrong movement is named, not counted', () => { const { P, got } = run((P) => (P.ask.move === 'left' ? { turn: -0.2 } : right(1)(P))); assert.ok(got.includes('other')); assert.ok(P.hard.has('left')); });
test('a player who does nothing still gets to the game', () => assert.ok(run(() => ({})).P.done));
