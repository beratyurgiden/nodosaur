'use strict';
const { MOVES, Pad, calibrate } = require('./gestures');
const { Glide } = require('./glide');
const { Follow, Busy, travelOf } = require('./follow');
const { STEPS, CHOICES, NAMES, read, stepOf } = require('./feel');
const { Lesson } = require('./learn');
const { Practice } = require('./practice');
const { GAMES, KEYS, keyName } = require('./games');
const { withChanges, keyFrom } = require('./saved');
const { KINDS, link, readMine, asGame } = require('./mine');
const { buildPad, drawPad } = require('./padview');
const { FaceCamera, PretendFace } = require('./source');
const { Nod, SHOW: MOVE } = require('./nod.mjs');

const $ = (id) => document.getElementById(id);
const desk = window.desk;
const LEARN = ['brows', 'mouth', 'left', 'right', 'up', 'down'];
const EXTRA = ['tiltL', 'tiltR', 'browL', 'browR', 'lipsL', 'lipsR'];
const SCAN_MS = 1800, PAUSE_S = 1.5, FAR = 2, READ_S = 30;

let startedAt = 0, warned = false, known = null, measured = 0;   // known: this face, until the app is closed
let track = [];   // the same while playing, since the last line in the log
const feel = read(localStorage.getItem('feel'));   // kept: how light each movement is, how the pointer moves
const keepFeel = () => localStorage.setItem('feel', JSON.stringify(feel));
const newPad = (buttons) => new Pad(cal, buttons, true, feel.need);
let glide = new Glide(), follow = null, hands = new Busy(), aim = null, aimed = false;
let trace = [];   // face measurements since the camera came on, for the test file; never pictures
let source = null, cal = null, game = null, pad = null, mode = 'setup';
let lastSeen = 0, unclear = [];
let practice = null, practised = new Set(), pressed = [], drawn = 0, playFrom = null;
let placed = false;   // the follower knows where the pointer was put down
let pointing = false, pointer = null, outside = false, shapeNow = '', loaded = '', page = { loading: false, note: '', until: 0 };
let learning = null, menu = null, proving = null, awaySince = null, noteUntil = 0, note = '', told = {};

// ---------- small things

let audio = null;
function beep(hz = 660, ms = 110) {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = hz; g.gain.value = 0.08; o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + ms / 1000);
}
function show(which) {
    for (const id of ['learn', 'menu', 'ready', 'add', 'practice', 'aim', 'prove']) $(id).hidden = id !== which;
}
const lean = (p) => ({ x: (p.levels.right || 0) - (p.levels.left || 0), y: (p.levels.down || 0) - (p.levels.up || 0) });
// The mouth calls the pointer wherever the game has no other use for it.
const CALL = { id: 'point', label: 'Pointer', key: null, move: 'mouth', mode: 'tap', wait: 0.25, still: true };
const calls = (g) => !g.pointer && !g.clicks && !outside && !g.buttons.some((b) => b.move === 'mouth' || MOVES[b.move].open);
const mapped = (g) => [...g.buttons.map(({ id, label, key, move, mode: how, stops }) => ({ id, label, key, move, mode: how, stops })), ...(calls(g) ? [CALL] : [])];
// One movement brings the pointer and takes it away again; the eyebrows choose, as they do in our own menus.
const POINTER = [{ id: 'click', label: 'Click', key: 'Click', move: 'brows', mode: 'tap', wait: 0.07, still: 2.4 }, { id: 'back', label: 'Back to playing', key: null, move: 'mouth', mode: 'tap', wait: 0.2, still: 2.4 }];
let travel;                                 // how far this player's head goes in a comfortable turn
const freshPointer = () => { glide = new Glide(feel.speed); follow = new Follow({ ...feel, travel }); hands = new Busy(); };
const store = {
    get: (id) => { try { return JSON.parse(localStorage.getItem(`game:${id}`)) || {}; } catch { return {}; } },
    set: (id, v) => localStorage.setItem(`game:${id}`, JSON.stringify(v)),
};
let mine = readMine(localStorage.getItem('mygames'));
const keepMine = () => localStorage.setItem('mygames', JSON.stringify(mine));
const allGames = () => [...GAMES, ...mine.map(asGame)];
const fresh = (id) => withChanges(allGames().find((g) => g.id === id), store.get(id));
const picture = (p) => ({ lean: lean(p), buttons: Object.fromEntries(p.buttons.map((b) => [b.id, { level: p.levels[b.move] || 0, down: p.held.has(b.id), mode: b.mode }])) });

// ---------- camera on and off

async function begin(src) {
    source = src;
    $('setup').hidden = true; $('stage').hidden = false; $('live').hidden = src instanceof PretendFace;
    $('pretend').hidden = !(src instanceof PretendFace);
    $('hint').textContent = '';
    show('');
    src.onstream = (s) => {
        // The little picture of yourself gets its own small, slower copy: showing it should cost next to nothing.
        const small = s.getVideoTracks()[0].clone(); 
        $('video').srcObject = new MediaStream([small]); sizePicture(); $('video').play().catch(() => {}); };
    src.onhint = (text) => { $('hint').textContent = text || ''; };
    src.onerror = (text) => stop(text);
    src.onslow = (now) => log('slow', now);
    src.onmood = (m) => { for (const p of [pad, pointer, menu?.pad, aim?.pad, proving?.plain, proving?.ours]) if (p) p.mood(p.seen ?? 0, m); };
    src.onface = onface;
    mode = 'waiting'; lastSeen = 0; trace = []; startedAt = performance.now(); warned = false;
    log('start');
    try { await src.start(); } catch (e) { stop(e.name === 'NotReadableError' ? 'Another program is using the camera. Close programs like Camera, Zoom or a browser call, then press the button again.' : `The camera could not start: ${e.message}`); }
}

/** You, big beside the game (Settings: "Your picture"). Only then does the picture get more pixels. */
function sizePicture() {
    const big = mode === 'play' && !outside && feel.camera === 'big';
    document.body.classList.toggle('bigcam', big);
    $('video').srcObject?.getVideoTracks()[0]?.applyConstraints(big ? { width: 640, height: 360, frameRate: 15 } : { width: 320, height: 180, frameRate: 12 }).catch(() => {});
}

async function stop(why = '') {
    if (!source) return;
    if (why) log('stopped', { why });
    const s = source; source = null;
    leaveGame(); mode = 'setup'; learning = menu = proving = practice = aim = cal = null;
    $('video').srcObject?.getTracks().forEach((t) => t.stop()); $('video').srcObject = null;
    $('setup').hidden = false; $('stage').hidden = true; $('live').hidden = true; $('pretend').hidden = true;
    $('error').textContent = why; showForm(!!why); $('delay').textContent = '';
    await s.stop();
}

// ---------- every frame of face

function onface(t, f) {
    if (!f) return;
    lastSeen = performance.now();
    if (trace.length < 6000 && mode !== 'play') trace.push({ t, mode, step: learning ? `${learning.phase}:${learning.move}` : practice ? `practice:${practice.ask?.move}` : proving ? proving.waiting || proving.part : null, ...f });
    if (mode === 'play') track.push([+(t - (playFrom ?? t)).toFixed(2), pointing ? 1 : 0, ...['brows', 'mouth', 'turn', 'nod', 'tilt'].map((k) => +f[k].toFixed(3)), ...['brows', 'mouth', 'left', 'right', 'up', 'down'].map((k) => +((pointing ? pointer : pad).levels[k] || 0).toFixed(2)), t < pad.talkUntil ? 1 : 0]);
    if (mode === 'waiting') { $('hint').textContent = ''; if (known) { ({ cal, unclear } = structuredClone(known)); chooseGame(); } else { cal = null; startLearning(t); } }
    else if (mode === 'extra') startLearning(t, EXTRA);
    else if (mode === 'learning') learn(t, f);
    else if (mode === 'menu') { if (menu.read(t, menu.pad.update(t, f).filter((e) => e.down).map((e) => e.id))) menu.pick(); if (menu) { showReady(menu.pad); if (menu.settings) showBars(); } }
    else if (mode === 'practice') practise(t, f);
    else if (mode === 'aim') aiming(t, f);
    else if (mode === 'play') play(t, f);
    else if (mode === 'prove') prove(t, f);
}

// No face: let go of every key.
setInterval(() => {
    if (!source) return;
    const now = performance.now(), gone = now - lastSeen > 450;
    $('seen').classList.toggle('gone', gone); $('seen').lastElementChild.textContent = gone ? 'Looking for your face' : 'I see you';
    if (gone && mode === 'play' && pad.seen !== null) {
        send(pad.idle(pad.seen + (now - lastSeen) / 1000)); send(pointer.idle(pointer.seen === null ? 0 : pointer.seen + 1)); awaySince = null; desk.point(0, 0);
        draw(source.restarting ? 'The computer is busy. Back in a moment.' : 'I can’t see your face. Look at the screen and it goes on by itself.', true);
        if (outside && !source.restarting && now - lastSeen > PAUSE_S * 1000) return pause();
    }
    // Say what is wrong instead of waiting for ever, and leave a line about it in the log.
    if (now - Math.max(lastSeen, startedAt) > 20000 && !warned && !source.restarting) {
        warned = true; log('noface', { mode });
        const st = source.state?.();
        if (st) $('hint').textContent = !st.counts?.total ? 'The camera gives no picture. Another program may be using it: close that program, then start again.' : !st.sent ? 'The camera works, but Presage has not started reading yet. Still trying.' : 'The camera works, but I can’t find a face in the picture. Look straight at the camera.';
    } else if (!gone && warned) { warned = false; $('hint').textContent = ''; }
    // Measuring time is counted by Presage, so it is not spent on an empty chair.
    if (!(source instanceof PretendFace)) {
        if (now - Math.max(lastSeen, startedAt) > 60000 && !source.restarting) return stop('Nobody was in the picture for a minute, so the camera went off to save measuring time.');
        if (source.frames.length) measured += 0.2;
    }
    const r = source.rate, gain = source.camera?.light?.gain || 1;
    $('video').style.filter = gain > 1 ? `brightness(${gain})` : '';   // the preview shows what the SDK gets
    $('delay').textContent = r == null ? '' : `${Math.round(r)} face readings a second${measured ? ` · ${Math.floor(measured / 60)}:${String(Math.floor(measured % 60)).padStart(2, '0')} measured since the app was opened` : ''}`;
}, 200);

// ---------- learning this face

function startLearning(t, list = LEARN) {
    learning = new Lesson(list);
    mode = 'learning'; show('learn'); showLesson();
}

/** Either a resting face and "stay still", or one movement to do now. Never both, never what comes next. */
function showLesson() {
    const L = learning, m = MOVES[L.move];
    const doing = L.phase === 'do', got = L.phase === 'got';
    $('learn').className = `panel ${L.phase}`;
    $('say').textContent = doing ? m.name : got ? 'Got it' : 'Stay still';
    $('saymore').textContent = doing ? (m.head ? 'Just a little, eyes on the screen.' : 'As much as is comfortable.')
        : got ? 'Back to your normal face.'
            : L.phase === 'still' && L.moved ? 'That moved a little. Once more: do nothing.' : 'Rest your face and look at the screen.';
    if (doing) beep(880); else if (got) beep(1320, 90);
    $('step').replaceChildren(...L.list.map((id, i) => { const d = document.createElement('i'); d.className = i < L.at ? (L.tries[id]?.length ? 'done' : 'missed') : ''; return d; }));
    $('step').setAttribute('aria-label', `${L.at} of ${L.list.length} movements learned`);
}

function learn(t, f) {
    const L = learning, news = L.update(t, f);
    if (L.done) return finishLearning();
    if (news) showLesson(); else if (L.help) $('saymore').textContent = L.help;
    $('learnbar').style.width = `${L.bar * 100}%`;
}

/** Only when the app was started for tuning: main.js ignores it otherwise. */
function log(what, more = {}) {
    desk.tuning({ what, more, cal, unclear, rate: source?.rate ?? null, speed: source?.state?.() ?? null, busy: busy.slice(-12), steps: LEARN, extra: EXTRA, ...(what.startsWith('play') ? { track } : { trace }) });
    if (what.startsWith('play')) track = [];
}

function finishLearning() {
    const list = learning.list, { rest, tries } = learning.result(), found = calibrate(rest, tries);
    cal = { ...cal, ...found };
    if (tries.left) travel = travelOf(rest, tries);
    if (list === EXTRA) {
        const can = EXTRA.filter((m) => cal[m].clear);
        learning = null; log('extra');
        for (const m of EXTRA) if (!cal[m].clear) delete cal[m];
        chooseGame();
        $('menunote').textContent = can.length ? `You can also use: ${can.map((m) => MOVES[m].short.toLowerCase()).join(', ')}. Pick them on a game’s page.` : 'None of those were clear enough to trust.';
        return;
    }
    unclear = LEARN.filter((m) => !cal[m].clear);
    log('learned');
    learning = null;
    // Menus are worked with the eyebrows, so without them we have to ask again.
    if (unclear.includes('brows')) {
        $('say').textContent = 'I couldn’t see your eyebrows move';
        $('saymore').textContent = 'Hair off your forehead helps, and so does a bigger movement. Trying again.';
        mode = 'between'; setTimeout(() => { if (source) { known = null; mode = 'waiting'; } }, 4000);
        return;
    }
    if (!(source instanceof PretendFace)) known = structuredClone({ cal, unclear });
    chooseGame();
}

// ---------- menus: one turn of the head is one button further, a raised brow picks

const HOLD_S = { short: 0.5, normal: 0.8, long: 1.3 };   // how long raised brows take to choose something in a menu
const WAYS = ['left', 'right', 'up', 'down'], BACK = { left: 'right', right: 'left', up: 'down', down: 'up' };
/** The button next to this one on that side; at the end of a row, the row after it. -1: there is none. */
function step(els, at, way) {
    const mid = els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }), me = mid[at];
    const side = way === 'left' || way === 'right', sign = way === 'left' || way === 'up' ? -1 : 1;
    let best = -1, least = Infinity;
    mid.forEach((m, i) => {
        const on = (side ? m.x - me.x : m.y - me.y) * sign, off = Math.abs(side ? m.y - me.y : m.x - me.x);
        if (on < 8 || (side && off > 20)) return;
        if (on + off * 2 < least) { least = on + off * 2; best = i; }
    });
    return best < 0 && side && els[at + sign] ? at + sign : best;
}
addEventListener('keydown', (e) => {
    if (mode !== 'menu' || !menu || $('menutitle').textContent.endsWith('press a key') || e.target.tagName === 'INPUT' || (source instanceof PretendFace && !e.isTrusted)) return;
    const way = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (way) { e.preventDefault(); menu.go(step(menu.els, menu.at(), way)); } else if (e.key === 'Enter') { e.preventDefault(); menu.pick(); }
});

function scan(root, items, from = 0) {
    clearInterval(menu?.timer);
    let at = Math.min(from, items.length - 1);
    const els = items.map(({ text, small, go, bar, art }) => {
        const b = document.createElement('button'), s = document.createElement('small');
        if (art) { const a = document.createElement('i'); a.className = 'art'; a.textContent = art; b.append(a); b.classList.add('pictured'); }
        const w = document.createElement('span'), c = document.createElement('i'); c.className = 'ring'; w.append(text); b.append(c, w); if (small) { s.textContent = small; b.append(s); }
        if (bar) b.dataset.bar = bar;
        b.addEventListener('click', () => { at = els.indexOf(b); go(); });
        return b;
    });
    root.replaceChildren(...els);
    // Somebody whose head movements were not learned gets a highlight that walks by itself.
    const walks = !['left', 'right', 'up', 'down'].every((m) => cal[m]?.clear);
    const mark = () => els.forEach((e, i) => e.classList.toggle('at', i === at));
    const timer = walks ? setInterval(() => { at = (at + 1) % els.length; mark(); }, SCAN_MS) : 0;
    mark();
    const go = (to) => { if (to >= 0 && to !== at) { at = to; mark(); beep(520, 30); } };
    const pad = newPad([{ id: 'pick', move: 'brows', mode: 'tap', still: 2.4 }, ...(walks ? [] : WAYS.map((move) => ({ id: move, move, mode: 'tap' })))]);
    let was = { at: 0, t: -1, way: '' }, again = 0, fill = null;
    const ring = (x) => els[at].style.setProperty('--fill', `${Math.round(x * 100)}%`);
    menu = {
        timer, at: () => at, pad, pick: () => { beep(740, 80); els[at].click(); },
        /** One reading: a step to another button, or raised brows that fill the circle. True when it is full. */
        read(t, downs) {
            if (downs.includes('pick')) {
                // Brows take the chin up with them, so a step made by that start of a raise is undone.
                if (t - was.t < 0.35 && (was.way === 'up' || was.way === 'down')) go(was.at);
                fill = t;
            }
            if (fill !== null) {
                // Letting go early is changing your mind.
                if ((pad.levels.brows || 0) < 0.35) { fill = null; ring(0); return false; }
                const full = Math.min(1, (t - fill) / HOLD_S[feel.hold]); ring(full);
                if (full < 1) return false;
                fill = null; ring(0); return true;
            }
            let way = downs.find((d) => WAYS.includes(d));
            // On the way back a head easily swings past the middle; that is not a step the other way.
            if (way && way === BACK[was.way] && t - was.t < 0.6) way = null;
            // Kept there, it goes on step by step.
            if (!way) { const on = WAYS.find((w) => pad.active[w]); if (on && on === was.way && t - was.t > 0.9 && t - again > 0.7) { way = on; again = t; } else return false; } else { was = { at, t, way }; again = t; }
            go(step(els, at, way));
            return false;
        },
        go, els,
    };
    els.forEach((e, i) => e.addEventListener('mousemove', () => go(i)));
    // A brow that is still up from the last choice must not make the next one.
    for (const b of pad.buttons) pad.active[b.move] = true;
    root.parentElement.querySelector('.scanline').innerHTML = walks ? 'The highlight moves by itself. <b>Raise your eyebrows</b> to choose.' : '<b>Turn your head</b>: one button further. <b>Raise your eyebrows and keep them up</b> until the circle is full: choose. The mouse and the arrow keys work too.';
    mode = 'menu';
}
const closeMenu = () => { clearInterval(menu?.timer); menu = null; };

function chooseGame(all = false) {
    show('menu'); practice = null; $('menu').classList.toggle('games', !all);
    $('menutitle').textContent = 'Pick a game';
    $('menunote').textContent = unclear.length ? `Hard to see on you right now: ${unclear.map((m) => MOVES[m].short.toLowerCase()).join(', ')}. The practice will help with those.` : '';
    const games = allGames().filter((g) => !!g.main !== all && !(outside && g.clicks) && (outside || !g.any)).map((g) => ({ text: g.name, small: g.keysNeeded, art: g.art, go: () => pickGame(g.id) }));
    scan($('choices'), all ? [...games,
        { text: 'Test it: talk, laugh, press', small: 'how many presses are real', go: startProof },
        { text: 'Look for more movements', small: 'up to six more buttons', go: () => { closeMenu(); mode = 'extra'; } },
        { text: outside ? 'Play here in the window again' : 'Play another program instead', small: outside ? 'now: another program' : 'keys go to what is in front', go: () => { outside = !outside; chooseGame(true); } },
        { text: 'Learn my face again', go: () => { closeMenu(); known = null; mode = 'waiting'; } },
        { text: 'Practise the pointer', go: () => { closeMenu(); startAim(() => chooseGame()); } },
        { text: 'Settings', small: 'lighter movements, the pointer', go: () => openSettings(() => chooseGame(true)) },
        { text: 'Turn the camera off', go: () => { closeMenu(); stop(); } },
        { text: 'Close Nodosaur', go: quit },
        { text: 'Back', go: () => chooseGame() },
    ] : [...games, { text: 'Add your own game', small: 'any link', art: '＋', go: () => openAdd() }, { text: 'More', small: 'settings, other games, the test', art: '⋯', go: () => chooseGame(true) }]);
}

/** Closing is always one step, and it takes the camera with it. */
const quit = () => window.close();

// ---------- settings: every one works at once, and by face as well

const GROUPS = [['brows', 'Eyebrows'], ['mouth', 'Mouth'], ['left', 'Head left'], ['right', 'Head right'], ['up', 'Chin up'], ['down', 'Chin down']];
function openSettings(back) {
    show('menu'); $('menu').classList.remove('games');
    $('menutitle').textContent = 'Settings';
    $('menunote').textContent = 'Try a movement now: its bar fills, and at the line it counts. Light needs less of it.';
    const again = () => openSettings(back), next = (list, now) => list[(list.indexOf(now) + 1) % list.length];
    const turn = (k) => () => { feel[k] = next(CHOICES[k], feel[k]); keepFeel(); again(); };
    const at = menu?.settings ? menu.at() : 0;
    scan($('choices'), [
        ...GROUPS.filter(([m]) => cal[m]).map(([m, text]) => ({ text, small: STEPS[stepOf(feel, m)].name, bar: m, go: () => { feel.need[m] = STEPS[(stepOf(feel, m) + 1) % STEPS.length].need; keepFeel(); again(); } })),
        { text: 'Hold to choose', small: `${HOLD_S[feel.hold]} seconds`, go: turn('hold') },
        { text: 'Pointer speed', small: feel.speed, go: turn('speed') },
        { text: 'Pointer smoothing', small: feel.calm, go: turn('calm') },
        { text: 'Pointer', small: NAMES[feel.steer], go: turn('steer') },
        { text: 'Your picture', small: feel.camera, go: turn('camera') },
        { text: 'Try the pointer', go: () => { closeMenu(); startAim(again); } },
        ...(game && !game.clicks ? [{ text: 'Which movement does what', small: game.name, go: () => chooseMove(again) }] : []),
        { text: 'All back to normal', go: () => { Object.assign(feel, read('')); keepFeel(); again(); } },
        { text: 'Done', go: back },
    ], at);
    menu.settings = true;
}
function showBars() {
    for (const el of $('choices').querySelectorAll('[data-bar]')) {
        const level = menu.pad.levels[el.dataset.bar] || 0;
        el.style.setProperty('--level', `${Math.round(Math.min(1, level) * 50) * 2}%`); el.classList.toggle('counts', level >= 0.55);
    }
}

function pickGame(id) {
    closeMenu(); game = fresh(id);
    loadGame();                       // it loads while you practise
    if (game.clicks && !outside) { if (aimed) startPlaying(true); else startAim(() => startPlaying(true)); }
    else if (practised.has(id)) startPlaying(!game.straight); else startPractice();
}
async function loadGame(force = false) {
    if (outside || !game.url || (!force && loaded === game.url)) return;
    loaded = game.url; page.note = '';
    if (!await desk.loadGame(game.url, game.start)) page.note = 'That is not a link I can open.';
}

/** Where looking away from the game brings you. */
function openGame() {
    show('ready');
    $('gametitle').textContent = `${game.name} is paused`;
    buildPad($('pad'), game.clicks ? POINTER.slice(0, 1) : mapped(game), game.pointer || game.clicks);
    scan($('readychoices'), [
        { text: 'Keep playing', go: () => startPlaying(false) },
        ...(outside || game.pointer || game.clicks ? [] : [{ text: 'Use the pointer', go: () => startPlaying(true) }]),
        { text: 'Another game', go: () => chooseGame() },
        { text: 'Settings', small: 'lighter movements, the pointer', go: () => openSettings(openGame) },
        ...(game.clicks ? [] : [{ text: 'Change the keys', go: () => chooseMove() }]),
        { text: 'Practise again', go: () => { closeMenu(); if (game.clicks) startAim(openGame); else startPractice(); } },
        { text: 'Link and name', small: game.mine ? 'change or delete' : 'another link', go: () => openAdd(game) },
        { text: 'Close Nodosaur', small: 'the camera goes off', go: quit },
    ]);
}

// ---------- the player's own games

/** A new game, or another link, name or kind for one that is there. The games that came with the app only change their link. */
function openAdd(old = null) {
    show('add');
    const own = !old || !!old.mine; let kind = old?.kind || 'steps';
    $('addtitle').textContent = old ? old.name : 'Add your own game';
    $('addname').value = own ? old?.name || '' : ''; $('addname').parentElement.hidden = !own; $('addurl').value = old?.url || ''; $('addnote').textContent = '';
    const leave = () => { if (old) { game = fresh(old.id); openGame(); } else chooseGame(); };
    const keep = () => {
        const url = link($('addurl').value);
        if (!url) { $('addnote').textContent = 'That is not a link I can open. Copy it from the address bar of your browser.'; $('addurl').focus(); return; }
        if (!own) { store.set(old.id, { ...store.get(old.id), url }); return leave(); }
        const name = $('addname').value.trim().slice(0, 40) || new URL(url).hostname.replace(/^www\./, '');
        if (!old) { const id = `my-${Date.now()}`; mine.push({ id, name, url, kind }); keepMine(); return pickGame(id); }
        const it = mine.find((g) => g.id === old.id); if (it.kind !== kind) { store.set(old.id, {}); practised.delete(old.id); }
        Object.assign(it, { name, url, kind }); store.set(old.id, { ...store.get(old.id), url: '' }); keepMine(); leave();
    };
    const choices = (at) => {
        scan($('addchoices'), [
            ...(own ? Object.entries(KINDS).map(([id, k], i) => ({ text: k.name, small: k.how, art: k.art, go: () => { kind = id; choices(i); } })) : []),
            { text: old ? 'Save' : 'Save and play', go: keep },
            ...(old?.mine ? [{ text: 'Delete this game', go: () => { mine = mine.filter((g) => g.id !== old.id); keepMine(); localStorage.removeItem(`game:${old.id}`); game = null; chooseGame(); } }] : []),
            ...(!own ? [{ text: 'The link it came with', go: () => { store.set(old.id, { ...store.get(old.id), url: '' }); leave(); } }] : []),
            { text: 'Back', go: leave },
        ], at);
        if (own) Object.keys(KINDS).forEach((id, i) => $('addchoices').children[i].classList.toggle('chosen', id === kind));
    };
    choices(own ? 4 : 0);
    $('addurl').onkeydown = $('addname').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); keep(); } };
    if (!old) $('addurl').focus();
}

// ---------- which movement presses which key: pick the movement, then press the key

function chooseMove(back = openGame) {
    show('menu'); $('menu').classList.remove('games');
    $('menutitle').textContent = `Keys for ${game.name}`;
    $('menunote').textContent = 'Pick a movement to change what it presses. Kept for this game.';
    const moves = Object.keys(MOVES).filter((m) => !MOVES[m].open && cal[m] && !(game.pointer && MOVES[m].head));
    scan($('choices'), [...moves.map((m) => {
        const b = game.buttons.find((x) => x.move === m);
        return { text: MOVES[m].short, small: b ? `${keyName(b.key)}${b.mode === 'switch' ? ', stays on' : ''}` : m === 'mouth' && calls(game) ? 'calls the pointer' : 'nothing', go: () => chooseKey(m, back) };
    }),
    { text: 'Back to how it came', go: () => { store.set(game.id, { ...store.get(game.id), keys: {} }); game = fresh(game.id); chooseMove(back); } },
    { text: 'Done', go: back }]);
}
function chooseKey(move, back) {
    const now = game.buttons.find((b) => b.move === move), stay = now?.mode === 'switch';
    const set = (to) => {
        const was = store.get(game.id);
        store.set(game.id, { ...was, keys: { ...was.keys, [move]: to } });
        game = fresh(game.id); removeEventListener('keydown', typed, true); chooseMove(back);
    };
    const typed = (e) => { const key = keyFrom(e); if (!key) return; e.preventDefault(); e.stopPropagation(); set({ key, stay }); };
    if (!(source instanceof PretendFace)) addEventListener('keydown', typed, true);
    $('menutitle').textContent = `${MOVES[move].short}: press a key`;
    $('menunote').textContent = 'Press any key on the keyboard now, or pick one here.';
    scan($('choices'), [...KEYS.map((key) => ({ text: keyName(key), small: key === now?.key ? 'now' : '', go: () => set({ key, stay }) })),
        { text: 'Nothing', go: () => set({ key: '' }) },
        ...(now ? [{ text: stay ? 'Let go when I do' : 'Keep it pressed until I do it again', go: () => set({ key: now.key, stay: !stay }) }] : []),
        { text: 'Back', go: () => { removeEventListener('keydown', typed, true); chooseMove(back); } }]);
}

// ---------- practice: every button of this game, then the game starts by itself

function startPractice() {
    show('practice'); mode = 'practice';
    practice = new Practice(cal, mapped(game), feel.need);
    for (const b of practice.buttons) practice.pad.active[b.move] = true;   // same reason as in the menus
    $('practicename').textContent = game.name;
    buildPad($('practicepad'), mapped(game), game.pointer);
    showAsk();
}

/** One button to press now, or a face at rest: what comes next is not shown before it is time. */
function showAsk(text = '') {
    const P = practice, b = P.since === null ? null : P.ask;
    $('asknote').textContent = text;
    for (const el of $('practicepad').querySelectorAll('[data-id]')) el.classList.toggle('asked', !!b && el.dataset.id === b.id);
    $('asktitle').textContent = b ? b.label : P.done ? 'Ready' : P.at ? 'Got it' : 'Stay still';
    $('askhow').textContent = b ? MOVES[b.move].name : P.done ? 'The game starts now.' : 'Rest your face.';
    $('practice').classList.toggle('resting', !b);
    $('askbar').style.width = `${(P.at / P.asks.length) * 100}%`;
    P.shown = P.since === null;
}

function practise(t, f) {
    const P = practice, before = P.at, was = P.update(t, f);
    drawPad($('practicepad'), { ...picture(P.pad) });
    if (was === 'hit') { beep(1320, 90); showAsk(); }
    else if (was === 'other') { beep(330, 120); showAsk(`That was “${P.said}”.`); }
    else if (was === 'miss') { showAsk(P.at === before ? 'Not seen yet. It needs less now, try again.' : 'Leaving that one for now.'); if (P.at !== before && !P.done) $('asktitle').textContent = 'Stay still'; }
    else if (P.shown && P.since !== null) { beep(880); showAsk(); }
    if (!P.done || P.leaving) return;
    P.leaving = true;
    cal = P.result(); log('practice', { hard: [...P.hard] });
    setTimeout(() => {
        if (practice !== P || mode !== 'practice') return;
        practised.add(game.id);
        if (!aimed && calls(game)) startAim(() => startPlaying(!game.straight)); else startPlaying(!game.straight);
    }, 1200);
}

/** On the game's page the controller moves with you before you go on. */
function showReady(p) {
    if ($('ready').hidden) return;
    drawPad($('pad'), { lean: lean(p), buttons: Object.fromEntries(mapped(game).map((b) => [b.id, { level: p.levels[b.move] || 0, down: (p.levels[b.move] || 0) >= 0.55, mode: 'tap' }])) });
}

// ---------- the pointer, tried out once before it is needed

const TARGETS = [[0.76, 0.3], [0.22, 0.68], [0.6, 0.78]], AIM_S = 20;
function startAim(then) {
    show('aim'); mode = 'aim'; practice = null; freshPointer();
    // -1: call the pointer. 0, 1, 2: a target. 3: send the pointer away.
    aim = { pad: newPad(POINTER), at: -1, x: 0.5, y: 0.5, since: null, last: null, then };
    for (const b of POINTER) aim.pad.active[b.move] = true;
    showAim();
}
function showAim() {
    const A = aim, spot = TARGETS[A.at];
    $('aimtitle').textContent = A.at < 0 ? 'Open your mouth' : spot ? 'Point, then raise your eyebrows' : 'Open your mouth again';
    $('aimtext').textContent = A.at < 0 ? 'That calls the pointer, for a game’s own menus.' : spot ? 'Lean your head a little and the pointer glides that way. Head back in the middle: it stops. On the button, raise your eyebrows to click.' : 'The same movement sends the pointer away.';
    $('spot').hidden = !spot; if (spot) { $('spot').style.left = `${spot[0] * 100}%`; $('spot').style.top = `${spot[1] * 100}%`; }
    $('dart').toggleAttribute('hidden', !spot);
    $('aimcount').textContent = spot ? `${A.at + 1} of ${TARGETS.length}` : '';
    A.since = null;
}
function aiming(t, f) {
    const A = aim, downs = A.pad.update(t, f).filter((e) => e.down).map((e) => e.id), dt = A.last === null ? 0 : Math.min(0.1, t - A.last), field = $('field');
    A.last = t; A.since ??= t;
    const spot = TARGETS[A.at], W = field.clientWidth, H = field.clientHeight;
    const next = (hz) => { beep(hz, 90); A.at++; if (A.at > TARGETS.length) { aimed = true; aim = null; A.then(); } else showAim(); };
    if (spot) {
        const hold = hands.step(t, A.pad.levels);
        if (feel.steer === 'lean') {
            const v = glide.step(t, lean(A.pad), hold);
            A.x = Math.max(0, Math.min(1, A.x + (v.x * dt) / W)); A.y = Math.max(0, Math.min(1, A.y + (v.y * dt) / H));
        } else {
            if (!A.led) { A.led = true; follow.begin(W / 2, H / 2); }
            const to = follow.step(t, f, hold, { left: 0, top: 0, right: W, bottom: H, width: innerWidth });
            A.x = to.x / W; A.y = to.y / H;
        }
        $('dart').style.transform = `translate(${A.x * W - 8}px, ${A.y * H - 6}px)`;
        const on = Math.abs(A.x - spot[0]) * W < $('spot').offsetWidth / 2 && Math.abs(A.y - spot[1]) * H < $('spot').offsetHeight / 2;
        $('spot').classList.toggle('on', on);
        if (downs.includes('click')) { if (on) return next(1320); beep(330, 120); $('aimtext').textContent = 'Not on the button yet. A little further.'; }
    } else if (downs.includes('back')) return next(1320);
    if (t - A.since > AIM_S) next(520);   // nobody gets stuck here
}

// ---------- playing

/** first: begin with the pointer, because a game opens with menus and a "play" to click. */
function startPlaying(first) {
    closeMenu(); practice = null; pressed = []; playFrom = null; shapeNow = '';
    pad = newPad(mapped(game)); pointer = newPad(game.clicks ? POINTER.slice(0, 1) : POINTER);
    for (const p of [pad, pointer]) for (const b of p.buttons) p.active[b.move] = true;   // same reason as in the menus
    awaySince = null; told = {}; mode = 'play'; track = []; freshPointer(); placed = false; note = ''; noteUntil = 0;
    pointing = !outside && !game.pointer && (first || !!game.clicks);
    if (outside) $('video').pause();   // nobody sees it behind the other program
    else {
        document.body.classList.add('playing'); $('play').hidden = false;
        $('url').value = game.url || ''; sizePicture(); loadGame(); showMode(); sizeView();
        if (!game.url) $('url').focus();
    }
    desk.pointing(!outside && (pointing || !!game.pointer));
    desk.play(outside ? 'outside' : 'inside');
}
function setPointing(on) {
    send(pad.release()); send(pointer.release()); desk.letGo(); desk.point(0, 0);
    // The movement that switched is still being made: it must end before it can do anything in the new mode.
    for (const p of [pad, pointer]) for (const b of p.buttons) p.active[b.move] = true;
    pointing = on; freshPointer(); placed = false; beep(on ? 520 : 780, 120); desk.pointing(on); showMode();
}
function showMode() {
    const p = pointing || game.pointer;
    $('play').classList.toggle('pointing', !!p);
    $('mode').querySelector('b').textContent = p ? 'Pointer' : 'Playing';
    $('mode').querySelector('span').textContent = game.pointer ? 'Your head moves it.' : game.clicks ? 'Your head moves it, your eyebrows click.' : pointing ? 'Close your mouth, lean your head to move it, eyebrows click. Mouth again: play on.' : calls(game) ? 'Lost, or in a menu? Open your mouth for the pointer.' : 'Look away for the menu.';
    shapeNow = '';
}
function sizeView() {
    const r = $('view').getBoundingClientRect(); if (!r.width) return;
    desk.gameBounds({ x: r.x, y: r.y, width: r.width, height: r.height });
    document.body.style.setProperty('--top', `${r.y}px`); document.body.style.setProperty('--tall', `${r.height}px`);
}
new ResizeObserver(sizeView).observe($('view'));

function send(events) {
    // A click the moment a face button lands: the finger-feel a face doesn't have.
    if (events.some((e) => e.down)) beep(1150, 28);
    for (const e of events) if (e.down) pressed.push([+(pad.seen - (playFrom ?? pad.seen)).toFixed(1), e.id]);
    for (const e of events) {
        const b = [...pad.buttons, ...pointer.buttons].find((x) => x.id === e.id);
        if (!b.key) continue;
        // A pointer click is over at once, so that a mouth still open cannot drag anything.
        if (b.id === 'click') { if (e.down) { desk.press('Click', true); setTimeout(() => desk.press('Click', false), 70); } } else if (pad.walk?.includes(b)) desk.walk(b.key, e.down, pad.pace); else desk.press(b.key, e.down);
    }
}

/** The controller under the game, or over another program. */
function draw(text = '', bad = false) {
    const now = pointing ? pointer : pad, stick = pointing || !!game.pointer;
    if (outside) return desk.pad({ shape: pad.buttons, pointer: game.pointer, ...picture(pad), note: text });
    const shape = `${pointing} ${game.id}`;
    if (shape !== shapeNow) { shapeNow = shape; buildPad($('playpad'), now.buttons, stick); }
    drawPad($('playpad'), { ...picture(now) });
    $('playnote').textContent = text; $('playnote').classList.toggle('bad', bad);
}

function play(t, f) {
    playFrom ??= t;
    // Both read every frame, so each knows the face when its turn comes; only one may press.
    const mine = pointing ? pointer : pad, other = pointing ? pad : pointer, events = mine.update(t, f);
    other.update(t, f); other.held.clear();
    const change = events.find((e) => e.down && (e.id === 'point' || e.id === 'back'));
    if (change) { setPointing(change.id === 'point'); return draw(); }
    send(events);
    if (!pointing && pad.walk && pad.held.size && !events.length) desk.walk('', false, pad.pace);
    if (pointing || game.pointer) {
        // It stands still while the face clicks. Talking only holds the clicks back: a pointer that is stuck for a
        // reason you can't see is worse than one that drifts a little.
        const hold = hands.step(t, mine.levels);
        if (outside || feel.steer === 'lean') { const v = glide.step(t, lean(mine), hold); desk.point(v.x, v.y); }
        else if (placed) {
            const box = $('view').getBoundingClientRect(), room = { left: box.left + 1, top: 1, right: box.right - 2, bottom: box.bottom - 2, width: box.width };
            const to = follow.step(t, f, hold, room), { up = 0, down = 0 } = mine.levels;
            // Looking further up or down with the pointer already at the edge scrolls the page.
            const scroll = hold ? 0 : to.y >= room.bottom - 1 && down > 1.1 ? 1 : to.y <= box.top + 40 && up > 1.6 ? -1 : 0;
            desk.pointTo(to.x, to.y, scroll);
            if (track.length) track.at(-1).push(Math.round(to.x), Math.round(to.y));
        }
    }
    if (mine.why) { note = mine.why === 'talking' ? 'Talking: buttons are resting' : mine.why === 'laughing' ? 'Laughing: buttons are resting' : 'Bring your head back to the middle first'; noteUntil = t + 1; }
    const less = Object.keys(mine.eased).filter((m) => mine.eased[m] < (told[m] ?? 1) - 0.08);
    if (less.length) { for (const m of less) told[m] = mine.eased[m]; note = `Your movement got smaller, so this needs less now: ${less.map((m) => MOVES[m].short.toLowerCase()).join(', ')}`; noteUntil = t + 3; }
    // Looking right away from the screen is the pause: nobody plays like that by accident.
    const away = Math.max(pad.levels.left || 0, pad.levels.right || 0) >= (pointing || game.pointer || pad.walk ? FAR * 1.4 : FAR);
    awaySince = away ? awaySince ?? t : null;
    if (away && t - awaySince >= PAUSE_S) { beep(440, 200); return pause(); }
    // Presses show at once, the rest ten times a second: drawing next to a game is not free.
    if (!events.length && t - drawn < 0.1) return;
    drawn = t;
    const about = page.note || (page.loading ? 'Loading the page.' : '');
    draw(t < noteUntil ? note : !outside && about ? about : t - playFrom < 15 ? 'Look away from the screen for the menu.' : '');
}

function leaveGame() {
    if (mode !== 'play') return;
    log('play', { game: game.id, outside, seconds: pad.seen - playFrom, pressed });
    send(pad.release()); send(pointer.release()); desk.letGo(); desk.point(0, 0); desk.pointing(false); desk.play('');
    pad = pointer = null; mode = 'left';
    document.body.classList.remove('playing'); sizePicture(); $('play').hidden = true;
    $('video').play().catch(() => {});
}
function pause() { leaveGame(); openGame(); }

desk.onGame((m) => {
    if (m.kind === 'stall') return desk.beat(m.what);
    if (m.kind === 'typed') { if (source instanceof PretendFace) source.key(m.key, m.down); }
    else if (m.kind === 'pointer') { follow?.begin(m.x, m.y); placed = true; }
    else if (m.kind === 'loading') page.loading = m.on;
    else if (m.kind === 'at') { page.note = ''; if (document.activeElement !== $('url')) $('url').value = m.url; }
    else if (m.kind === 'failed') { page.note = `This page did not open here (${m.text}). Check the link, or open it in your browser and pick More, “Play another program instead”.`; loaded = ''; }
    else if (m.kind === 'popup') { note = 'That wanted to open another page. It stays closed.'; if (pad) noteUntil = (pad.seen ?? 0) + 3; }
});
// Any link can take the place of the one that came with a game; it is kept for that game. Empty brings the first one back.
$('go').addEventListener('submit', async (e) => {
    e.preventDefault();
    const was = store.get(game.id), text = $('url').value.trim();
    const url = text ? await desk.loadGame(text, game.start) : '';
    if (text && !url) { page.note = 'That is not a link I can open.'; return; }
    store.set(game.id, { ...was, url }); game = fresh(game.id); page.note = '';
    if (!text) await loadGame(true);
    loaded = game.url; $('url').value = game.url || ''; $('url').blur();
});
$('reload').addEventListener('click', () => { page.note = ''; if (loaded) desk.reloadGame(); else loadGame(true); });
$('leave').addEventListener('click', () => { if (mode === 'play') pause(); });
$('others').addEventListener('click', () => { if (mode === 'play') { pause(); chooseGame(); } });
$('set').addEventListener('click', () => { if (mode === 'play') { pause(); openSettings(openGame); } });
$('about').addEventListener('click', () => $('credits').showModal());
for (const b of document.querySelectorAll('.quit')) b.addEventListener('click', quit);
desk.onClosing(async () => { await stop(); desk.closed(); });
let busy = [], drew = 0;
// A line in the tuning log every so often, so that a session cut short still says how fast it was.
setInterval(() => { if (mode === 'play') log('playing', { game: game.id, seconds: pad.seen - playFrom, pressed }); }, 30000);
let beatAt = performance.now();
setInterval(() => { const now = performance.now(), late = now - beatAt - 1000; beatAt = now; desk.beat(late > 1500 ? `window back after ${Math.round(late)} ms, was at ${mode}, longest drawing ${Math.round(drew)} ms` : undefined); drew = 0; }, 1000);
setInterval(async () => { if (source) { busy.push(await desk.load()); if (busy.length > 60) busy.shift(); } }, 5000);
desk.onPause(() => { if (mode === 'play') pause(); });

// ---------- the test: ten asked-for presses, then talking and laughing

const PASSAGE = 'Read this out loud, the way you would tell a friend. “My aunt once taught a parrot to say good morning. By spring it said good morning to the postman, the kettle and the moon. She tried teaching it good night. It thought about that, looked her in the eye, and said: good morning.” Now laugh, and keep talking about anything until the bar is full.';

function startProof() {
    closeMenu(); show('prove');
    const buttons = [{ id: 'brows', move: 'brows', mode: 'tap' }, { id: 'mouth', move: 'mouth', mode: 'tap' }, { id: 'left', move: 'left', mode: 'tap' }, { id: 'right', move: 'right', mode: 'tap' }]
        .filter((b) => cal[b.move].clear);
    const asks = [];
    while (asks.length < 10) asks.push(...buttons.map((b) => b.id).sort(() => Math.random() - 0.5));
    asks.length = 10;
    proving = { plain: new Pad(cal, buttons, false), ours: newPad(buttons), asks, n: -1, until: 0, hits: 0, wrong: 0, times: [], part: 'press' };
    $('counts').hidden = true; mode = 'prove';
}

function prove(t, f) {
    const P = proving, ours = P.ours.update(t, f).filter((e) => e.down).map((e) => e.id);
    P.plain.update(t, f);
    if (P.part === 'press') {
        if (P.waiting && ours.length) {
            for (const id of ours) if (P.waiting === id) { P.hits++; P.times.push(t - P.asked); P.waiting = null; } else P.wrong++;
        }
        if (t >= P.until) {
            P.n++;
            if (P.n >= P.asks.length * 2) {
                P.part = 'talk'; P.from = t; P.base = [P.plain.presses, P.ours.presses];
                $('provetitle').textContent = 'Now talk and laugh'; $('provetext').textContent = PASSAGE; $('counts').hidden = false;
                return;
            }
            if (P.n % 2) {
                P.waiting = P.asks[(P.n - 1) / 2]; P.asked = t; P.until = t + 2; beep(880);
                $('provetitle').textContent = MOVES[P.waiting].name; $('provetext').textContent = 'Now.';
            } else {
                P.waiting = null; P.until = t + 1.5;
                $('provetitle').textContent = 'Stay still'; $('provetext').textContent = `${P.n / 2} of 10 done.`;
            }
        }
        $('provebar').style.width = `${(P.n / 20) * 100}%`;
        return;
    }
    const plain = P.plain.presses - P.base[0], filtered = P.ours.presses - P.base[1];
    $('plain').textContent = plain; $('ours').textContent = filtered;
    $('provebar').style.width = `${Math.min(100, ((t - P.from) / READ_S) * 100)}%`;
    if (t - P.from < READ_S) return;
    const times = P.times.sort((a, b) => a - b);
    const result = { date: new Date().toISOString(), simulated: source instanceof PretendFace, asked: 10, right: P.hits, other: P.wrong, medianSeconds: times[times.length >> 1] ?? null, talkSeconds: READ_S, plainFalse: plain, filteredFalse: filtered, readingsPerSecond: source.rate, camera: source.camera?.how ?? null };
    proving = null;
    log('test', result);
    show('menu'); $('menu').classList.remove('games');
    $('menutitle').textContent = `${result.right} of 10 presses landed. ${filtered} pressed by accident.`;
    $('menunote').textContent = `While you talked and laughed for ${READ_S} seconds, the same movements without the filter would have pressed ${plain} times.${result.simulated ? ' These numbers come from the pretend face, not a person.' : ''}`;
    scan($('choices'), [
        { text: 'Choose a game', go: () => chooseGame() },
        { text: 'Do the test again', go: startProof },
        { text: 'Save these numbers on this computer', small: 'numbers only', go: async () => { const file = await desk.saveTest(result); $('menunote').textContent = `Saved: ${file}`; } },
    ]);
}

// ---------- the first page

const showForm = (on) => { $('keyform').hidden = !on; $('hello').hidden = on; $('powered').hidden = !on; $('setup').classList.toggle('form', on); };
$('next').addEventListener('click', () => { showForm(true); $('key').focus(); });
$('backhome').addEventListener('click', () => showForm(false));

// Nod: on the first page he plays, while learning he does the movement you are asked for (and nothing while
// you rest), and otherwise he mirrors you, so you can see what the app sees. Without 3D the app works as before.
let nod = null;
// Beside a game and with the pointer there is no 3D at all, only his pictures: the computer has enough to do then.
const flat = {}; let flatNow = '';
function drawFlat(levels) {
    const { brows = 0, mouth = 0, left = 0, right = 0, up = 0, down = 0 } = levels, way = Object.entries({ left, right, up, down }).reduce((a, b) => (b[1] > a[1] ? b : a));
    const turned = way[1] > 0.55 ? way[0] : '', name = mouth > 0.55 ? (turned ? `open-${turned}` : 'mouth') : turned || (brows > 0.55 ? 'brows' : 'rest');
    const img = flat[name] ||= Object.assign(new Image(), { src: `pictures/${name}.png`, alt: 'Nod' }), host = $('nodlive');
    if (flatNow !== name || img.parentNode !== host) { flatNow = name; host.replaceChildren(img); }
}
try { nod = new Nod(); } catch (e) { console.warn('Nod could not be drawn:', e.message); }
const HOME = ['brows', 'left', 'mouth', 'right'], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The mouse, wherever his face is not busy with yours: he looks at it, and minds being clicked.
let mouse = { x: 0, y: 0, at: -Infinity };
addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY, at: performance.now() }; });
if (nod) nod.canvas.addEventListener('click', (e) => { if (!$('setup').hidden || mode === 'menu') nod.poke(e.clientX, e.clientY); });
function live() {
    if (document.hidden) return;
    if (!$('setup').hidden) {
        nod.into($('nodhome'), 'whole');
        const now = performance.now() / 1000, turn = Math.floor(now / 2.4);
        nod.dotted = !$('keyform').hidden;
        if (performance.now() - mouse.at < 4000) nod.look(mouse.x, mouse.y);
        else nod.to(!still && now % 2.4 > 1.2 ? MOVE[HOME[turn % HOME.length]] : { m: 0.5 });
        return nod.step(0.5, still);
    }
    nod.dotted = false;
    if (mode === 'play') {   // the game comes first
        if (outside) return;
        return drawFlat(performance.now() - lastSeen > 450 ? {} : (pointing ? pointer : pad).levels);
    }
    if (learning) { nod.into($('learnicon')); nod.to(learning.phase === 'do' ? MOVE[learning.move] : {}); return nod.step(0.5, still); }
    const p = menu?.pad || practice?.pad || aim?.pad || proving?.ours;
    // From the moment a game page is there it needs the graphics for itself; waiting for them would stop our window too.
    if (practice || aim || loaded) return drawFlat(p && p.seen !== null && performance.now() - lastSeen < 450 ? p.levels : {});
    nod.into($('nodlive')); nod.mirror(p && p.seen !== null && performance.now() - lastSeen < 450 ? p.levels : {}); nod.step(0.8, true);
}
if (nod) setInterval(() => { const from = performance.now(); live(); drew = Math.max(drew, performance.now() - from); }, 83);   // twelve pictures a second, as in a hand-drawn film: lively, and light on the computer

desk.loadKey().then((k) => { if (k) { $('key').value = k; $('remember').checked = true; $('forget').hidden = false; } });
$('keyform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = $('key').value.trim();
    if (!key) return;
    $('error').textContent = '';
    if ($('remember').checked) $('forget').hidden = !(await desk.saveKey(key)); else await desk.forgetKey();
    if (!$('remember').checked) $('key').value = '';
    begin(new FaceCamera(key));
});
$('forget').addEventListener('click', async () => { await desk.forgetKey(); $('key').value = ''; $('remember').checked = false; $('forget').hidden = true; });
$('nocam').addEventListener('click', () => begin(new PretendFace()));
$('stop').addEventListener('click', () => stop());
