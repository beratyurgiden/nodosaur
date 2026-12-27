'use strict';
// Which movement is which button, game by game. Nothing here may take your eyes off the game:
// small head movements, no closed eyes, and a switch instead of a pose you would have to keep up. Where
// the mouth is free it calls the pointer, for a game's own menus.
// The games are their makers' own browser versions, which already listen to these keys. The player can
// change every link and every key; see saved.js.
//   tap     one movement, one press
//   hold    down for as long as you hold the movement
//   switch  make the movement to press, make it again to let go: nobody can hold a face for a whole race

const GAMES = [
    {
        id: 'crossy', name: 'Crossy Road', url: 'https://poki.com/en/g/crossy-road', main: true, straight: true, keysNeeded: 'head and eyebrows',   // straight: its first screen starts with a hop, no click needed
        buttons: [
            { id: 'A', label: 'Hop', key: 'ArrowUp', move: 'brows', mode: 'tap' },
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'tap' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'tap' },
        ],
    },
    {
        id: 'subway', name: 'Subway Surfers', url: 'https://poki.com/en/g/subway-surfers', main: true, keysNeeded: 'head and eyebrows',
        buttons: [
            { id: 'A', label: 'Jump', key: 'ArrowUp', move: 'brows', mode: 'tap' },
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'tap' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'tap' },
            { id: 'B', label: 'Roll', key: 'ArrowDown', move: 'down', mode: 'tap' },
        ],
    },
    {
        id: 'monkey', name: 'Monkey Mart', url: 'https://poki.com/en/g/monkey-mart', main: true, keysNeeded: 'head only',
        buttons: [
            { id: 'U', label: 'Up', key: 'ArrowUp', move: 'up', mode: 'hold' },
            { id: 'D', label: 'Down', key: 'ArrowDown', move: 'down', mode: 'hold' },
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'hold' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'hold' },
        ],
    },
    {
        id: 'hill', name: 'Hill Climb Racing', url: 'https://poki.com/en/g/hill-climb-racing-lite', keysNeeded: 'eyebrows and mouth',
        buttons: [
            { id: 'A', label: 'Gas', key: 'ArrowRight', move: 'brows', mode: 'switch' },
            { id: 'B', label: 'Brake', key: 'ArrowLeft', move: 'mouth', mode: 'hold' },
        ],
    },
    {
        id: 'gamepad', name: 'Your own game, arrow keys', keysNeeded: 'paste any link',
        buttons: [
            { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' },
            { id: 'U', label: 'Up', key: 'ArrowUp', move: 'up', mode: 'hold' },
            { id: 'D', label: 'Down', key: 'ArrowDown', move: 'down', mode: 'hold' },
            { id: 'L', label: 'Left', key: 'ArrowLeft', move: 'left', mode: 'hold' },
            { id: 'R', label: 'Right', key: 'ArrowRight', move: 'right', mode: 'hold' },
        ],
    },
    {
        id: 'wasd', name: 'Your own game, W A S D', keysNeeded: 'paste any link',
        buttons: [
            { id: 'A', label: 'Space', key: 'Space', move: 'brows', mode: 'tap' },
            { id: 'U', label: 'Up', key: 'W', move: 'up', mode: 'hold' },
            { id: 'D', label: 'Down', key: 'S', move: 'down', mode: 'hold' },
            { id: 'L', label: 'Left', key: 'A', move: 'left', mode: 'hold' },
            { id: 'R', label: 'Right', key: 'D', move: 'right', mode: 'hold' },
        ],
    },
    {
        id: 'mouse', name: 'Your own game, mouse only', keysNeeded: 'paste any link', pointer: true,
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
