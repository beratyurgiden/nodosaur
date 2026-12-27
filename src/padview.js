'use strict';
// The controller itself: one card for each movement, saying in large letters what it does in this game.
// Nod shows the movement on it (pictures/, made by pictures.js). The same card is used in the window, in the practice and on top of the game.
const { MOVES } = require('./gestures');
const { keyName } = require('./games');
const ORDER = ['left', 'right', 'up', 'down'];
const place = (b) => (ORDER.indexOf(b.move) + 1 || 9);

function buildPad(root, buttons, pointer) {
    const parts = [];
    if (pointer) {
        const el = document.createElement('div'); el.className = 'stick';
        el.innerHTML = '<i class="zone"></i><i class="knob"></i><span>Head points</span>';
        parts.push(el);
    }
    for (const b of [...buttons].sort((x, y) => place(x) - place(y))) {
        const el = document.createElement('div'); el.className = 'btn'; el.dataset.id = b.id;
        el.innerHTML = `<i class="fill"></i><img class="icon" src="pictures/${b.move}.png" alt=""><b></b><span class="how"></span>`;
        el.querySelector('b').textContent = b.label; el.querySelector('.how').textContent = MOVES[b.move].short;
        el.title = `${MOVES[b.move].name}: presses ${keyName(b.key)}`;
        parts.push(el);
    }
    root.replaceChildren(...parts);
}

function drawPad(root, state) {
    for (const el of root.querySelectorAll('[data-id]')) {
        const s = state.buttons[el.dataset.id];
        if (!s) continue;
        el.classList.toggle('down', s.down);
        // In steps, so that an idle face costs no drawing.
        const level = `${Math.round(Math.min(1, s.level) * 10) * 10}%`, fill = el.querySelector('.fill');
        if (fill.style.height !== level) fill.style.height = level;
        el.classList.toggle('latched', s.down && s.mode === 'switch');
    }
    const knob = root.querySelector('.knob');
    if (knob) { const { x, y } = state.lean || { x: 0, y: 0 }, far = Math.max(1, Math.hypot(x, y)); knob.style.transform = `translate(${(x / far) * 34}px, ${(y / far) * 34}px)`; }
}
module.exports = { buildPad, drawPad };
