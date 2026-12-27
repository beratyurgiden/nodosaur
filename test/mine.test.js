'use strict';
const test = require('node:test'), assert = require('node:assert');
const { KINDS, link, readMine, asGame } = require('../src/mine');
test('a link may leave out https, and only web pages are links', () => {
    assert.equal(link(' example.com/play '), 'https://example.com/play'); assert.equal(link('http://a.org/x?y=1'), 'http://a.org/x?y=1');
    for (const bad of ['', 'hello', 'file:///c:/x', 'javascript:alert(1)', 'data:text/html,x']) assert.equal(link(bad), '', bad);
});
test('kept games come back, broken ones do not', () => {
    const good = { id: 'my-1', name: 'Mine', url: 'https://a.org/', kind: 'steps' };
    assert.deepEqual(readMine(JSON.stringify([good, { ...good, kind: 'x' }, { ...good, id: 'crossy' }, null])), [good]);
    assert.deepEqual(readMine('{oops'), []); assert.deepEqual(readMine(null), []);
});
test('every kind gives a playable game, and changing one leaves the kind alone', () => {
    for (const kind of Object.keys(KINDS)) { const g = asGame({ id: 'my-1', name: 'a', url: 'https://a.org/', kind }); assert.ok(g.clicks || g.buttons.length); if (g.buttons[0]) { g.buttons[0].key = 'Z'; assert.notEqual(KINDS[kind].buttons[0].key, 'Z'); } }
});
