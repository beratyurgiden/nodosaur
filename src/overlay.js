'use strict';
const { buildPad, drawPad } = require('./padview');
const pad = document.getElementById('pad'), note = document.getElementById('note');
let shape = '';
window.desk.onPad((s) => {
    const now = JSON.stringify(s.shape);
    if (now !== shape) { shape = now; buildPad(pad, s.shape, s.pointer); }
    drawPad(pad, s);
    note.textContent = s.note; note.hidden = !s.note;
});
