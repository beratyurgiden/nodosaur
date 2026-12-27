'use strict';
// What the player changed, game by game: the link and which movement presses which key.
const { keyName } = require('./games');
const { MOVES } = require('./gestures');

/** The game as it came, with the player's own changes on top. */
function withChanges(game, saved) {
    const out = { ...game, buttons: game.buttons.map((b) => ({ ...b })) };
    if (typeof saved?.url === 'string' && saved.url) out.url = saved.url;
    for (const [move, to] of Object.entries(saved?.keys || {})) {
        if (!MOVES[move]) continue;
        const at = out.buttons.findIndex((b) => b.move === move), key = to && to.key;
        if (!key) { if (at >= 0) out.buttons.splice(at, 1); continue; }
        const heads = game.buttons.filter((b) => MOVES[b.move].head);
        const mode = to.stay ? 'switch' : MOVES[move].head && !(heads.length && heads.every((b) => b.mode === 'tap')) ? 'hold' : 'tap';
        const was = out.buttons[at], b = { id: was?.id || `x-${move}`, label: was?.key === key ? was.label : keyName(key), key, move, mode };
        if (at >= 0) out.buttons[at] = b; else out.buttons.push(b);
    }
    return out;
}
/** Not every keyboard key can be sent; '' for the ones that cannot. */
function keyFrom(e) {
    if (e.code === 'Space') return 'Space';
    if (/^(Enter|Arrow(Up|Down|Left|Right)|Shift|Control|Tab|Escape|Backspace)$/.test(e.key)) return e.key;
    const m = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || ''); return m ? m[1] || m[2] : '';
}
module.exports = { withChanges, keyFrom };
