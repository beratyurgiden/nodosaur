'use strict';
// The main-process half: owns the SmartSpectra session. Frames come straight from the worker over a port of
// their own; what the SDK reads goes to the window.
const { ipcMain, MessageChannelMain } = require('electron');
const FORMATS = new Set([2, 4]);   // RGBA and NV12, the two that pump.js sends

function createReader(getWindow, SDK = require('@smartspectra/node-sdk')) {
    let sdk = null, port = null, gone = Promise.resolve(), offset = null, last = 0, broken = false;
    const tell = (m) => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send('reader', m); };
    const mine = (e) => { const w = getWindow(); return w && e.sender === w.webContents; };

    function end() {
        const old = sdk; sdk = null;
        if (port) { port.close(); port = null; }
        if (old) gone = gone.then(() => (broken ? null : old.stopAsync())).catch(() => {}).then(() => old.destroy()).catch(() => {});
        return gone;
    }

    function frame({ data: d }) {
        if (!sdk || !d || !FORMATS.has(d.format) || !(d.w > 0 && d.w <= 1920 && d.h > 0 && d.h <= 1080) || !(d.buffer?.byteLength >= d.stride * d.h)) return;
        // The camera's own clock, moved to the time of day once and never allowed to run backwards.
        offset ??= Date.now() * 1000 - d.t;
        last = Math.max(last + 1, Math.trunc(d.t + offset));
        try { sdk.sendFrame(Buffer.from(d.buffer.buffer, d.buffer.byteOffset, d.buffer.byteLength), d.w, d.h, d.stride, d.format, last); } catch (e) { if (!frame.told) { frame.told = true; tell({ kind: 'odd', message: e.message }); } }
    }

    ipcMain.handle('reader:start', async (e, { apiKey, requestedMetrics }) => {
        if (!mine(e) || typeof apiKey !== 'string' || !apiKey || apiKey.length > 1024 || !Array.isArray(requestedMetrics) || !requestedMetrics.every(Number.isInteger)) throw new Error('The reader was asked for something odd.');
        await end();   // two sessions must never overlap
        broken = false;
        const now = sdk = new SDK.SmartSpectraSDK({ apiKey, requestedMetrics, enableTelemetry: false });
        const on = (name, fn) => now.on(name, (...a) => { if (sdk === now) fn(...a); });
        on('validationStatus', (code, _t, hint) => tell({ kind: 'validation', code, hint }));
        on('metrics', (buf) => tell({ kind: 'metrics', buf: new Uint8Array(buf) }));
        on('frameSentThrough', (ok) => tell({ kind: 'frame', ok }));
        on('error', (code, message) => { broken = true; tell({ kind: 'error', code, message: String(message).split(apiKey).join('•••') }); });
        now.useCustomInput(SDK.FrameTransform?.kNone ?? 0);
        now.start();
        const pair = new MessageChannelMain(); port = pair.port1; frame.told = false;
        const own = port;
        port.on('message', (m) => { try { frame(m); } finally { own.postMessage(1); } }); port.start();   // the answer lets the next frame come
        e.sender.postMessage('reader:port', null, [pair.port2]);
    });
    ipcMain.handle('reader:stop', (e) => { if (mine(e)) return end(); });
    return { end };
}
module.exports = { createReader };
