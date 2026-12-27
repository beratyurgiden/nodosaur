'use strict';
const test = require('node:test'); const assert = require('node:assert');
const koffi = require('koffi'); const { vk, types, mouseType, createKeys } = require('../src/keys');
test('INPUT is the 40 bytes 64-bit Windows expects', () => assert.equal(koffi.sizeof(types(koffi)), 40));
test('the mouse INPUT is 40 bytes too', () => assert.equal(koffi.sizeof(mouseType(koffi)), 40));
test('only known keys map to a code', () => {
    assert.equal(vk('A'), 0x41); assert.equal(vk('ArrowLeft'), 0x25);
    for (const bad of ['a', 'AB', '', 'toString', '__proto__', null, 65]) assert.equal(vk(bad), null);
});
test('does nothing outside Windows', () => assert.equal(createKeys({ platform: 'linux' }).send('A', true), false));
test('press and release reach SendInput as scan codes and nothing stays held', () => {
    const calls = [];
    const fake = { ...koffi, sizeof: koffi.sizeof, struct: () => 'x', array: () => 'a', pointer: () => 'p',
        load: () => ({ func: (_c, n) => n === 'SendInput' ? (_n, [i]) => { calls.push(i.ki || i.mi); return 1; } : (c) => c + 1000 }) };
    fake.sizeof = () => 40;
    const k = createKeys({ platform: 'win32', koffi: fake });
    k.send('A', true); k.send('ArrowUp', true); k.releaseAll(); k.releaseAll();
    assert.deepEqual(calls.map((c) => [c.wScan, c.dwFlags]), [[0x41 + 1000, 8], [0x26 + 1000, 9], [0x41 + 1000, 10], [0x26 + 1000, 11]]);
});
test('a click held by the mouth is let go too', () => {
    const calls = [];
    const fake = { struct: () => 'x', array: () => 'a', pointer: () => 'p', sizeof: () => 40, load: () => ({ func: () => (_n, [i]) => { calls.push(i.mi); return 1; } }) };
    const k = createKeys({ platform: 'win32', koffi: fake });
    k.move(3.4, -2.6); k.send('Click', true); k.releaseAll();
    assert.deepEqual(calls.map((m) => [m.dx, m.dy, m.dwFlags]), [[3, -3, 1], [0, 0, 2], [0, 0, 4]]);
});
