'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// Frames go to the main process over a port of their own. It arrives here and is handed to the page, once.
let heard = () => {};
ipcRenderer.on('reader', (_e, m) => heard(m));
ipcRenderer.on('reader:port', (e) => window.postMessage('reader:port', '*', e.ports));

contextBridge.exposeInMainWorld('desk', {
    startReader: (o) => ipcRenderer.invoke('reader:start', o),
    stopReader: () => ipcRenderer.invoke('reader:stop'),
    onReader: (fn) => { heard = fn; },
    load: () => ipcRenderer.invoke('load'),
    beat: (what) => ipcRenderer.send('beat', what),
    freeCamera: () => ipcRenderer.invoke('camera:free'),
    onClosing: (fn) => ipcRenderer.on('closing', () => fn()),
    closed: () => ipcRenderer.send('closed'),
    loadKey: () => ipcRenderer.invoke('key:load'),
    saveKey: (k) => ipcRenderer.invoke('key:save', k),
    forgetKey: () => ipcRenderer.invoke('key:forget'),
    press: (name, down) => ipcRenderer.send('keys:press', name, down),
    walk: (name, down, pace) => ipcRenderer.send('keys:walk', name, down, pace),
    point: (vx, vy) => ipcRenderer.send('point', vx, vy),
    pointTo: (x, y, scroll) => ipcRenderer.send('point:to', x, y, scroll),
    letGo: () => ipcRenderer.send('keys:let-go'),
    loadGame: (url, start) => ipcRenderer.invoke('game:load', url, start),
    reloadGame: () => ipcRenderer.send('game:reload'),
    gameBounds: (b) => ipcRenderer.send('game:bounds', b),
    pointing: (on) => ipcRenderer.send('game:point', on),
    onGame: (fn) => ipcRenderer.on('game', (_e, m) => fn(m)),
    play: (how) => ipcRenderer.send('play', how),
    pad: (state) => ipcRenderer.send('pad', state),
    onPad: (fn) => ipcRenderer.on('pad', (_e, s) => fn(s)),
    onPause: (fn) => ipcRenderer.on('pause', () => fn()),
    saveTest: (r) => ipcRenderer.invoke('test:save', r),
    tuning: (r) => ipcRenderer.send('tuning', r),
    realKeys: () => ipcRenderer.invoke('keys:real'),
});
