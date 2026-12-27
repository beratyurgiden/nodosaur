'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { Pad, calibrate } = require('../src/gestures');
const still = { brows: 0.5, mouth: 0.02, smile: 0.7, turn: 0, tilt: 0, nod: 0.5 };
const face = (o = {}) => ({ ...still, ...o });
const cal = () => calibrate(Array(60).fill(still), {
    brows: [Array(20).fill(face({ brows: 0.6 }))], mouth: [Array(20).fill(face({ mouth: 0.4 }))],
    left: [Array(20).fill(face({ turn: 0.2 }))], right: [Array(20).fill(face({ turn: -0.2 }))],
});
const B = (move, mode = 'tap') => ({ id: move, move, mode });
/** script: [seconds, face, mood?] */
function play(pad, script) {
    const ev = []; let t = 0;
    for (const [secs, f, mood] of script) for (let i = 0; i < Math.round(secs * 30); i++) {
        t += 1 / 30; if (mood) pad.mood(t, mood);
        for (const e of pad.update(t, f)) ev.push([e.id, e.down, +t.toFixed(2)]);
    }
    return ev;
}
const downs = (ev) => ev.filter((e) => e[1]).map((e) => e[0]);

test('one raised brow is one press and one release', () => {
    const ev = play(new Pad(cal(), [B('brows')]), [[1, face()], [0.4, face({ brows: 0.6 })], [1, face()]]);
    assert.deepEqual(ev.map((e) => e.slice(0, 2)), [['brows', true], ['brows', false]]);
});
test('left and right do not trigger each other', () => {
    assert.deepEqual(downs(play(new Pad(cal(), [B('left'), B('right')]), [[1, face()], [0.4, face({ turn: 0.2 })], [0.4, face()], [0.4, face({ turn: -0.2 })]])), ['left', 'right']);
});
test('a wobble around the threshold does not repeat the press', () => {
    const s = [[1, face()]]; for (let i = 0; i < 10; i++) s.push([0.05, face({ brows: 0.56 })], [0.05, face({ brows: 0.545 })]);
    assert.equal(downs(play(new Pad(cal(), [B('brows')]), s)).length, 1);
});
test('talking: the plain version presses, the filtered one does not', () => {
    const talk = [[1, face()]]; for (let i = 0; i < 8; i++) talk.push([0.2, face({ mouth: 0.35, brows: 0.58 }), { talking: true }], [0.2, face(), { talking: false }]);
    assert.equal(downs(play(new Pad(cal(), [B('mouth'), B('brows')], false), talk)).length, 16);
    assert.equal(downs(play(new Pad(cal(), [B('mouth'), B('brows')]), talk)).length, 0);
});
test('head turns still work while talking', () => {
    assert.deepEqual(downs(play(new Pad(cal(), [B('left')]), [[1, face(), { talking: true }], [0.5, face({ turn: 0.2 }), { talking: true }]])), ['left']);
});
test('a switch button stays down until the movement is made again', () => {
    const ev = play(new Pad(cal(), [B('brows', 'switch')]), [[1, face()], [0.3, face({ brows: 0.6 })], [3, face()], [0.3, face({ brows: 0.6 })], [1, face()]]);
    assert.deepEqual(ev.map((e) => e[1]), [true, false]); assert.ok(ev[1][2] - ev[0][2] > 3);
});
test('losing the face lets go of everything, switches too', () => {
    const p = new Pad(cal(), [B('brows', 'switch')]);
    play(p, [[1, face()], [0.3, face({ brows: 0.6 })]]);
    assert.equal(p.held.size, 1); assert.deepEqual(p.update(9, null), [{ id: 'brows', down: false }]);
});
test('slow slouching does not become a press', () => {
    const s = []; for (let i = 0; i < 60; i++) s.push([0.5, face({ brows: 0.5 + i * 0.0015 })]);
    assert.deepEqual(downs(play(new Pad(cal(), [B('brows')]), s)), []);
});
test('a movement that barely differs from rest is reported as unclear', () => {
    const noisy = Array.from({ length: 60 }, (_, i) => face({ brows: 0.5 + (i % 2 ? 0.01 : -0.01) }));
    assert.equal(calibrate(noisy, { brows: [Array(9).fill(face({ brows: 0.52 }))] }).brows.clear, false);
});

test('one eyebrow is told apart from both, and shaky movements are not offered', () => {
    const rest = Array.from({ length: 60 }, (_, i) => ({ browside: 0.002 * Math.sin(i), brows: 0.5 }));
    const one = Array.from({ length: 30 }, () => ({ browside: 0.06, brows: 0.53 }));
    const both = Array.from({ length: 30 }, () => ({ browside: 0.001, brows: 0.6 }));
    assert.equal(calibrate(rest, { browL: [one, one] }).browL.clear, true);
    assert.equal(calibrate(rest, { browL: [both, both] }).browL.clear, false);
});

test('when presses get smaller the pad asks for less, but never for next to nothing', () => {
    const pad = new Pad(cal(), [{ id: 'A', move: 'brows', mode: 'tap' }]);
    let t = 0, down = 0;
    const press = (size) => { for (const [n, v] of [[12, 0], [12, size], [12, 0]]) for (let i = 0; i < n; i++) { t += 1 / 30; down += pad.update(t, face({ brows: 0.5 + v })).filter((e) => e.down).length; } };
    for (let i = 0; i < 5; i++) press(0.1);
    assert.equal(down, 5);
    for (let i = 0; i < 4; i++) press(0.05);           // half size: too small at first
    down = 0; for (let i = 0; i < 5; i++) press(0.05);
    assert.equal(down, 5);
    down = 0; for (let i = 0; i < 20; i++) press(0.02);
    assert.equal(down, 0);
});

test('a big head turn while learning still gives a stick that needs only a small one', () => {
    const c = calibrate(Array(60).fill(still), { left: [Array(20).fill(face({ turn: 0.9 }))] });
    const p = new Pad(c, [{ id: 'L', move: 'left', mode: 'hold' }]);
    assert.deepEqual(p.update(0, face({ turn: 0.18 })), [{ id: 'L', down: true }]);
});

test('an open mouth turns the stick into other buttons, and is a button itself only when nothing else was done', () => {
    const make = () => new Pad(cal(), [{ id: 'L', move: 'left', mode: 'hold' }, { id: 'B', move: 'mouth', mode: 'tap' }, { id: 'X', move: 'open-left', mode: 'tap' }]);
    const open = face({ mouth: 0.4 }), both = face({ mouth: 0.4, turn: 0.2 });
    assert.deepEqual(downs(play(make(), [[1, face()], [0.4, open], [0.3, face()]])), ['B']);
    assert.deepEqual(downs(play(make(), [[1, face()], [0.3, open], [0.4, both], [0.3, open], [0.3, face()]])), ['X']);
    assert.deepEqual(downs(play(make(), [[1, face()], [0.4, face({ turn: 0.2 })], [0.3, face()]])), ['L']);
});

test('a mouth held wide open is not speech, however the SDK calls it; quick syllables still are', () => {
    const open = face({ mouth: 0.4 }), talk = { talking: true };
    const one = play(new Pad(cal(), [B('mouth')]), [[1, face()], [0.6, open, talk], [0.3, face()]]);
    assert.deepEqual(downs(one), ['mouth']);
    const after = play(new Pad(cal(), [B('mouth'), B('brows')]), [[1, face()], [0.6, open, talk], [0.4, face(), talk], [0.3, face({ brows: 0.6 }), talk]]);
    assert.deepEqual(downs(after), ['mouth', 'brows']);
    const shut = play(new Pad(cal(), [B('mouth'), B('brows')]), [[2, face()], [0.3, face({ brows: 0.6 }), talk]]);
    assert.deepEqual(downs(shut), ['brows']);
    const words = Array.from({ length: 20 }, (_, i) => [0.14, i % 2 ? open : face(), talk]);
    assert.deepEqual(downs(play(new Pad(cal(), [B('mouth'), B('brows')]), [[1, face()], ...words, [0.3, face({ brows: 0.6 }), talk]])), []);
    assert.deepEqual(downs(play(new Pad(cal(), [B('mouth'), B('brows')]), [[1, face()], [0.6, open, talk], [0.3, face(), talk], ...words, [0.3, face({ brows: 0.6 }), talk]])), ['mouth']);
});

test('a smile reading between two talking readings does not end the talking', () => {
    const pad = new Pad(cal(), [B('mouth'), B('brows')]);
    pad.mood(0, { talking: true }); pad.mood(0, { happy: 10 });
    assert.equal(pad.saying, true);
});

test('brows that rise with an opening mouth press nothing of their own', () => {
    assert.deepEqual(downs(play(new Pad(cal(), [B('mouth'), B('brows')]), [[1, face()], [0.4, face({ mouth: 0.4, brows: 0.6 })]])), ['mouth']);
});

const upCal = () => { const c = cal(); return { ...c, up: { zero: -0.5, reach: 0.16, wobble: 0, asked: 0.16, clear: true }, down: { zero: 0.5, reach: 0.16, wobble: 0, asked: 0.16, clear: true } }; };
const HOP = [{ id: 'A', move: 'brows', key: 'ArrowUp', mode: 'tap' }, { id: 'U', move: 'up', key: 'ArrowUp', mode: 'tap' }];
test('chin or brows hop, and both together are one hop', () => {
    const chin = face({ nod: 0.36 }), both = face({ nod: 0.36, brows: 0.6 }), brows = face({ brows: 0.6 });
    assert.deepEqual(downs(play(new Pad(upCal(), HOP), [[1, face()], [0.3, chin], [0.5, face()], [0.3, brows], [0.5, face()], [0.1, brows], [0.3, both], [0.5, face()]])), ['U', 'A', 'A']);
});
test('quick hops do not need the whole way back', () => {
    const s = [[1, face()]]; for (let i = 0; i < 5; i++) s.push([0.13, face({ brows: 0.6 })], [0.13, face({ brows: 0.55 })]);
    assert.equal(downs(play(new Pad(cal(), HOP.slice(0, 1)), s)).length, 5);
});
test('sitting back is not a chin held up for ever', () => {
    const back = face({ nod: 0.38 });
    assert.deepEqual(downs(play(new Pad(upCal(), HOP), [[1, face()], [3, back], [0.3, face({ nod: 0.24 })]])), ['U', 'U']);
});
test('a movement set to light needs less, one set to firm more', () => {
    const some = [[1, face()], [0.3, face({ brows: 0.545 })]], more = [[1, face()], [0.3, face({ brows: 0.56 })]];
    assert.equal(downs(play(new Pad(cal(), [B('brows')], true, { brows: 0.8 }), some)).length, 1);
    assert.equal(downs(play(new Pad(cal(), [B('brows')]), more)).length, 1);
    assert.equal(downs(play(new Pad(cal(), [B('brows')], true, { brows: 1.25 }), more)).length, 0);
});

test('braking lets go of a gas that was switched on', () => {
    const pad = new Pad(cal(), [{ id: 'gas', move: 'brows', key: 'ArrowRight', mode: 'switch' }, { id: 'brake', move: 'left', key: 'ArrowLeft', mode: 'hold', stops: 'gas' }]);
    const ev = play(pad, [[1, face()], [0.3, face({ brows: 0.6 })], [0.6, face()], [0.4, face({ turn: 0.2 })], [0.4, face()]]).map((e) => `${e[0]} ${e[1] ? 'down' : 'up'}`);
    assert.deepEqual(ev, ['gas down', 'gas up', 'brake down', 'brake up']);
});

test('chin hops in a row count, although the chin stays half up between them', () => {
    const s = [[1, face()]]; for (const top of [1.5, 1.9, 1.8, 2.4]) s.push([0.1, face({ nod: 0.5 - 0.08 * top })], [0.3, face({ nod: 0.5 - 0.16 * top })], [0.3, face({ nod: 0.42 })]);
    assert.equal(downs(play(new Pad(upCal(), HOP), s)).length, 4);
});
test('Hill Climb: gas and brake each stay on without holding, never both', () => {
    const { GAMES } = require('../src/games'), pad = new Pad(cal(), GAMES.find((g) => g.id === 'hill').buttons), brow = [0.3, face({ brows: 0.6 })], turn = [0.3, face({ turn: 0.2 })], rest = [1, face()];
    const ev = play(pad, [rest, brow, rest, turn, rest, brow, rest, brow, rest, turn, rest, turn, rest]).map((e) => `${e[0]}${e[1] ? '+' : '-'}`);
    assert.deepEqual(ev, ['A+', 'A-', 'B+', 'B-', 'A+', 'A-', 'B+', 'B-']);
});
const WALKS = ['up', 'down', 'left', 'right'].map((m) => ({ id: m, move: m, mode: 'hold', key: m }));
const calWalk = () => { const c = cal(); for (const [id, z] of [['up', -0.5], ['down', 0.5]]) c[id] = { zero: z, reach: 0.16, wobble: 0.005, asked: 0.16, clear: true }; return c; };
test('walking: a small lean keeps going, the middle stops, a lean both ways is a diagonal', () => {
    const ev = play(new Pad(calWalk(), WALKS), [[1, face()], [2, face({ turn: 0.1 })], [0.5, face()], [1, face({ turn: 0.12, nod: 0.6 })], [0.5, face()]]).map((e) => `${e[0]}${e[1] ? '+' : '-'}`);
    assert.deepEqual(ev, ['left+', 'left-', 'down+', 'left+', 'down-', 'left-']);
});
test('walking goes on while talking and through a short gap, and never both opposite ways', () => {
    const p = new Pad(calWalk(), WALKS); play(p, [[1, face()], [1, face({ turn: 0.15 }), { talking: true }]]);
    assert.ok(p.held.has('left')); assert.deepEqual(p.idle(p.seen + 0.7), []); assert.deepEqual(p.idle(p.seen + 1.1), [{ id: 'left', down: false }]);
    const q = new Pad(calWalk(), WALKS); let t = 0;
    for (let i = 0; i < 600; i++) { t += 1 / 30; q.update(t, face({ turn: 0.25 * Math.sin(t * 3), nod: 0.5 + 0.2 * Math.cos(t * 2) })); assert.ok(!(q.held.has('left') && q.held.has('right')) && !(q.held.has('up') && q.held.has('down'))); }
});
test('walking: the head on its way back stops it before the middle, and swinging past the middle starts nothing', () => {
    const p = new Pad(calWalk(), WALKS), ev = []; let t = 0;
    const go = (secs, f) => { for (let i = 0; i < secs * 30; i++) { t += 1 / 30; for (const e of p.update(t, face(f(i / 30)))) ev.push([e.id, e.down, t]); } };
    go(1, () => ({})); go(1, () => ({ turn: 0.15 })); const from = t; go(0.4, (s) => ({ turn: 0.15 - 0.5 * s })); go(0.1, () => ({ turn: -0.05 })); go(1, () => ({}));
    assert.deepEqual(ev.map((e) => `${e[0]}${e[1] ? '+' : '-'}`), ['left+', 'left-']); assert.ok(ev[1][2] - from < 0.15);
});
test('walking: small is slow, a clear lean that goes on is the full speed, a correction stays slow', () => {
    const p = new Pad(calWalk(), WALKS); play(p, [[1, face()], [2, face({ turn: 0.09 })]]); assert.ok(p.pace < 0.4, `${p.pace}`);
    const q = new Pad(calWalk(), WALKS); play(q, [[1, face()], [2, face({ turn: 0.22 })]]); assert.ok(q.pace >= 0.9, `${q.pace}`);
    play(q, [[0.5, face()], [1, face({ turn: -0.22 })]]); assert.ok(q.pace < 0.5, `${q.pace}`);
});
