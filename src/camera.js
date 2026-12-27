'use strict';
// The webcam, on its own automatic settings and never on anything else: a webcam remembers what a program
// set, also for the next program, so a fixed exposure would leave everybody's picture dark. If the room is
// dim, the picture for the SDK is brightened in pump.js instead.

// Smaller each time the SDK has had to stop for want of frames. The last one also reads less.
const SIZES = [{ w: 640 }, { w: 480 }, { w: 400, less: true }];
const TRIES = 20;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Camera {
    constructor() { this.size = 0; this.exposure = '?'; this.fps = 0; this.light = null; }
    /** onstream gets the picture first: Chromium only counts frames that somebody is looking at. */
    async open(onstream, onbusy = () => {}, gone = () => false) {
        for (let i = 0; !this.stream; i++) {
            try { this.stream = await this._ask(); } catch (e) {
                // Another program has it. That often passes, so keep trying for a while instead of asking for a hand.
                if ((e.name !== 'NotReadableError' && e.name !== 'AbortError') || i >= TRIES || gone()) throw e;
                onbusy(); if (i === 0) await window.desk.freeCamera().catch(() => {});
                await wait(1500);
            }
        }
        if (gone()) return;
        await this._ready(onstream);
    }
    // Any size will do in the end: a camera that another program has open may only give the one it is set to.
    async _ask() {
        try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30 } } }); } catch (e) {
            if (e.name !== 'NotReadableError' && e.name !== 'AbortError') throw e;
            return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }
    }
    async _ready(onstream) {
        this.track = this.stream.getVideoTracks()[0];
        this.can = this.track.getCapabilities?.() || {};
        await this.automatic();
        onstream(this.stream);
        await wait(1200);                   // let the automatic exposure settle first
        await this.count();
    }
    async count(ms = 1200) {
        const from = this.track.stats?.totalFrames, at = performance.now();
        await wait(ms);
        this.fps = from == null ? 30 : ((this.track.stats.totalFrames - from) * 1000) / (performance.now() - at);
    }
    /** Exposure and white balance back on automatic, whoever changed them; and look whether that took. */
    async automatic() {
        for (const what of ['exposureMode', 'whiteBalanceMode']) {
            if (this.can[what]?.includes('continuous')) await this.track.applyConstraints({ advanced: [{ [what]: 'continuous' }] }).catch((e) => { this.trouble = `${what}: ${e.message}`; });
        }
        const s = this.track.getSettings();
        this.exposure = s.exposureMode || 'its own'; this.set = { exposureMode: s.exposureMode, exposureTime: s.exposureTime, whiteBalanceMode: s.whiteBalanceMode, brightness: s.brightness, contrast: s.contrast };
    }
    /** Ask less of the computer from the next session on. */
    lighter() { if (this.size < SIZES.length - 1) this.size++; }
    /** Sends every frame to the port, with the moment it was taken. */
    feed(port, onstopped = () => {}) {
        this.unfeed();
        const own = this.track.clone();
        // A few frames may queue, so a busy moment makes one late instead of lost.
        const frames = new MediaStreamTrackProcessor({ track: own, maxBufferSize: 4 }).readable;
        const worker = new Worker('dist/pump.js');
        worker.onmessage = ({ data }) => { if (data.error) this.trouble = data.error; else this.light = data; };
        worker.onerror = (e) => onstopped(e.message);
        worker.postMessage({ frames, port, width: SIZES[this.size].w }, [frames, port]);
        this.feeding = { own, worker };
    }
    unfeed() { if (this.feeding) { this.feeding.own.stop(); this.feeding.worker.terminate(); this.feeding = null; } }
    get less() { return !!SIZES[this.size].less; }
    get how() { const s = this.track?.getSettings() || {}; return `${s.width}x${s.height} read at ${SIZES[this.size].w}, exposure ${this.exposure}`; }
    get counts() { const s = this.track?.stats; return s && { delivered: s.deliveredFrames, discarded: s.discardedFrames, total: s.totalFrames }; }
    async close() {
        this.unfeed();
        if (!this.stream) return;
        await this.automatic().catch(() => {});
        this.stream.getTracks().forEach((t) => t.stop());
    }
}

module.exports = { Camera };
