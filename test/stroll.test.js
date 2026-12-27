'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Stroll } = require('../src/stroll');
function walk(pace, ms) { const log = []; let down = 0, last = 0, on = false; const s = new Stroll((k, d) => { log.push([k, d]); on = d; }); s.pace = pace; s.set('ArrowLeft', true, 0); for (let t = 12; t <= ms; t += 12) { if (on) down += t - last; last = t; s.tick(t); } return { s, log, share: down / ms }; }
test('a clear lean holds the key, a small one takes short steps', () => {
    assert.equal(walk(1, 1800).log.length, 1);
    const slow = walk(0.3, 1800); assert.ok(slow.share > 0.25 && slow.share < 0.42, `${slow.share}`); assert.ok(slow.log.length >= 18);
});
test('letting go never waits, and nothing stays down', () => {
    for (let ms = 12; ms < 400; ms += 12) { const { s, log } = walk(0.5, ms); s.set('ArrowLeft', false, ms); assert.equal(s.down.size, 0); assert.equal(log.at(-1)[1], false); const n = log.length; s.tick(ms + 500); assert.equal(log.length, n); }
});
test('the first step starts at once, and two keys step together', () => {
    const log = [], s = new Stroll((k, d) => log.push(k + d)); s.pace = 0.4; s.set('ArrowUp', true, 777); s.set('ArrowLeft', true, 780); assert.deepEqual(log, ['ArrowUptrue', 'ArrowLefttrue']);
    s.stop(); assert.equal(s.down.size, 0);
});
