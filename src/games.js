'use strict';
// Which movement is which button, game by game. Nothing here may take your eyes off the game:
// small head movements, no closed eyes, and a switch instead of a pose you would have to keep up. Where
// the mouth is free it calls the pointer, for a game's own menus.
// The games are their makers' own browser versions, which already listen to these keys. The player can
// change every link and every key; see saved.js.
//   tap     one movement, one press
//   hold    down for as long as you hold the movement
//   switch  make the movement to press, make it again to let go: nobody can hold a face for a whole race

// Walking: the head is one stick. Buying and serving happen by standing on a spot, so there is nothing else to press.
const walking = () => [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']].map(([move, label]) => ({ id: label[0], label, key: `Arrow${label}`, move, mode: 'hold' }));
const GAMES = [
    {
        id: 'crossy', art: '🐔', start: { x: 0.42, y: 0.73 }, name: 'Crossy Road', url: 'https://poki.com/en/g/crossy-road', main: true, straight: true, keysNeeded: 'head and eyebrows',   // straight: its first screen starts with a hop, no click needed
        buttons: [
            { id: 'A', label: 'Hop', key: 'ArrowUp', move: 'brows', mode: 'tap' },
            { id: 'U', label: 'Hop', key: 'ArrowUp', move: 'up', mode: 'tap' },   // either one, or both at once
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'tap' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'tap' },
        ],
    },
    { id: 'monkey', art: '🍌', name: 'Monkey Mart', url: 'https://poki.com/en/g/monkey-mart', main: true, straight: true, keysNeeded: 'walk with your head', buttons: walking() },
    { id: 'pizza', art: '🐱', name: 'Cat Pizza', url: 'https://poki.com/en/g/cat-pizza', main: true, straight: true, keysNeeded: 'walk with your head', buttons: walking() },
    { id: 'hotel', art: '🛎️', name: 'My Perfect Hotel', url: 'https://poki.com/en/g/my-perfect-hotel', main: true, straight: true, keysNeeded: 'walk with your head', buttons: walking() },
    {
        id: 'chess', art: '♞', name: 'Chess on Lichess', url: 'https://lichess.org/#ai', main: true, clicks: true, keysNeeded: 'the pointer, no clock', buttons: [],   // clicks: the pointer stays out, nothing else is needed
    },
    {
        id: 'hill', art: '🚗', name: 'Hill Climb Racing', url: 'https://poki.com/en/g/hill-climb-racing-lite', main: true, keysNeeded: 'eyebrows and head',
        buttons: [
            { id: 'A', label: 'Gas', key: 'ArrowRight', move: 'brows', mode: 'switch', stops: 'B' },   // each stays on until the other one, or the same one again: nothing to hold
            { id: 'B', label: 'Brake', key: 'ArrowLeft', move: 'left', mode: 'switch', stops: 'A' },
        ],
    },
    {
        id: 'gamepad', any: true, name: 'Arrow keys', keysNeeded: 'for any program',
        buttons: [
            { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' },
            { id: 'U', label: 'Up', key: 'ArrowUp', move: 'up', mode: 'hold' },
            { id: 'D', label: 'Down', key: 'ArrowDown', move: 'down', mode: 'hold' },
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'hold' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'hold' },
        ],
    },
    {
        id: 'wasd', any: true, name: 'W A S D', keysNeeded: 'for any program',
        buttons: [
            { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' },
            { id: 'U', label: 'Up', key: 'W', move: 'up', mode: 'hold' },
            { id: 'D', label: 'Down', key: 'S', move: 'down', mode: 'hold' },
            { id: 'L', label: 'Left', key: 'A', move: 'left', mode: 'hold' },
            { id: 'R', label: 'Right', key: 'D', move: 'right', mode: 'hold' },
        ],
    },
    {
        id: 'mouse', any: true, name: 'Mouse only', keysNeeded: 'for any program', pointer: true,
        buttons: [
            { id: 'B', label: 'Click', key: 'Click', move: 'mouth', mode: 'hold' },
            { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' },
        ],
    },
];
// Offered to somebody who picks without a keyboard; pressing a key on one gives any other.
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'W', 'A', 'S', 'D', 'E', 'Click'];
const keyName = (k) => ({ RightClick: 'Right click', ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→', ArrowDown: '↓' }[k] || k);
module.exports = { GAMES, KEYS, keyName };
