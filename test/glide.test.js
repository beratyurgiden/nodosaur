'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Glide, SPEEDS } = require('../src/glide');
function lean(g, x, y, secs, from = 0) { let v; for (let i = 0; i < 15; i++) g.step(from - 0.5 + i / 30, { x: 0, y: 0 }); for (let i = 0; i <= secs * 30; i++) v = g.step(from + i / 30, { x, y }); return v; }

test('a head at rest, or trembling a little, leaves the pointer where it is', () => {
    const g = new Glide();
    for (let i = 0; i < 300; i++) assert.deepEqual(g.step(i / 30, { x: 0.3 * Math.sin(i), y: 0.25 * Math.cos(i * 1.7) }), { x: 0, y: 0 });
});
test('a small lean is slow, a full one quicker, and only a lean that is kept up hurries', () => {
    const small = lean(new Glide(), 0.5, 0, 0.6).x, full = lean(new Glide(), 1, 0, 0.6).x, kept = lean(new Glide(), 1, 0, 3).x;
    assert.ok(small > 2 && small < 90, `${small}`); assert.ok(full > small * 2 && full <= SPEEDS.normal); assert.ok(kept > full * 1.4 && kept < SPEEDS.normal * 2.01);
});
test('it goes all four ways alike and straightens a nearly straight lean', () => {
    const g = lean(new Glide(), 1, 0.2, 0.6); assert.equal(g.y, 0);
    assert.ok(Math.abs(lean(new Glide(), -1, 0, 0.6).x + lean(new Glide(), 0, 1, 0.6).y) < 1e-6);
});
test('it stops at once when told to, and the setting changes the speed', () => {
    const g = new Glide(); lean(g, 1, 0, 1); assert.deepEqual(g.step(1.1, { x: 1, y: 0 }, true), { x: 0, y: 0 });
    assert.ok(lean(new Glide('slow'), 1, 0, 1).x < lean(new Glide('fast'), 1, 0, 1).x);
});
test('no head, however wild, moves it faster than the limit', () => {
    const g = new Glide(); for (let i = 0; i < 300; i++) { const v = g.step(i / 30, { x: 5 * Math.sin(i), y: 5 }); assert.ok(Math.hypot(v.x, v.y) <= SPEEDS.normal * 2.01, `${Math.hypot(v.x, v.y)}`); }
});
test('a head that rests lower than it did while learning does not make it creep', () => {
    const g = new Glide(); let moved = 0; for (let i = 0; i < 300; i++) moved += Math.abs(g.step(i / 30, { x: 0, y: 0.6 + 0.04 * Math.sin(i) }).y) / 30; assert.equal(moved, 0);
    assert.ok(lean(new Glide(), 0, 1, 1).y > 40);
});
