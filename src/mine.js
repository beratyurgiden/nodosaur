'use strict';
// The player's own games: a name, a link and the kind of game it is, which decides the first set of buttons.
// After that every movement can be changed like in any other game.
const arrows = (mode) => [
    { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode }, { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode },
];
const KINDS = {
    steps: { name: 'Steps', how: 'one movement, one step', art: '👣', buttons: [
        { id: 'A', label: 'Forward', key: 'ArrowUp', move: 'brows', mode: 'tap' }, { id: 'U', label: 'Forward', key: 'ArrowUp', move: 'up', mode: 'tap' },
        ...arrows('tap'), { id: 'D', label: 'Back', key: 'ArrowDown', move: 'down', mode: 'tap' }] },
    walking: { name: 'Walking', how: 'your head walks, brows press Space', art: '🚶', buttons: [
        { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' }, { id: 'U', label: 'Up', key: 'ArrowUp', move: 'up', mode: 'hold' },
        { id: 'D', label: 'Down', key: 'ArrowDown', move: 'down', mode: 'hold' }, ...arrows('hold')] },
    driving: { name: 'Driving', how: 'brows: gas on and off, head left: brake', art: '🚙', buttons: [
        { id: 'A', label: 'Gas', key: 'ArrowRight', move: 'brows', mode: 'switch', stops: 'B' }, { id: 'B', label: 'Brake', key: 'ArrowLeft', move: 'left', mode: 'switch', stops: 'A' }] },
    mouse: { name: 'Mouse', how: 'your head points, brows click', art: '🖱️', clicks: true, buttons: [] },
};
/** A web address, or ''. People leave the https:// out. */
function link(text) {
    const s = String(text || '').trim(); if (!s) return '';
    try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d/.test(s) ? s : `https://${s}`); return /^https?:$/.test(u.protocol) && (u.hostname.includes('.') || u.hostname === 'localhost') ? u.href : ''; } catch { return ''; }
}
/** What was kept, or nothing where it makes no sense. */
function readMine(text) {
    let list; try { list = JSON.parse(text); } catch { list = []; }
    return (Array.isArray(list) ? list : []).filter((g) => g && /^my-\d+$/.test(g.id) && link(g.url) && KINDS[g.kind]).map(({ id, name, url, kind }) => ({ id, name: String(name || '').slice(0, 40) || new URL(url).hostname, url, kind }));
}
/** The same shape as a game in games.js. */
function asGame({ id, name, url, kind }) {
    const k = KINDS[kind];
    return { id, name, url, mine: true, main: true, kind, art: k.art, keysNeeded: k.name.toLowerCase(), clicks: !!k.clicks, buttons: k.buttons.map((b) => ({ ...b })) };
}
module.exports = { KINDS, link, readMine, asGame };
