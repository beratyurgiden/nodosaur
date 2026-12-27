'use strict';
const { MetricType: M, ValidationCode, SmartSpectraErrorCode: E } = require('@smartspectra/node-sdk/renderer');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');
const { features } = require('./face');
const { Camera } = require('./camera');
const num = (x) => (x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x || 0));
const HAPPY = 5;
const PLAIN = {
    [E.kAuthenticationFailed]: 'Presage did not accept that key. Check it and try again.',
    [E.kCreditExhausted]: 'This Presage account has no measuring time left.',
    [E.kNetworkError]: 'Could not reach Presage. The SDK needs the internet to check the key.',
    [E.kMetricNotAuthorized]: 'This key is not allowed to read face movements.',
    [E.kSustainedLowFrameRate]: 'This computer was too busy to read your face, several times in a row. You can start again now.',
};
// Not worth a word: how you sit for breathing readings, which this app does not take, and the light and
// frame rate, which a player often cannot change and which the camera settings already work around.
const QUIET = new Set([ValidationCode.kOk, ValidationCode.kChestNotVisible, ValidationCode.kTooDark, ValidationCode.kFrameRateTooLow]);
// The SDK ends a session when frames stay too slow. The player has no hands to press Start with, and is told
// before the start that reading picks up again by itself; but never endlessly.
const AGAIN = 5, WITHIN_MS = 10 * 60e3;

/** The camera, through SmartSpectra. Calls onface(t, features) and onmood({ talking, happy }). */
class FaceCamera {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.onface = this.onmood = this.onhint = this.onerror = this.onstream = this.onslow = () => {};
        this.frames = []; this.stops = []; this.restarting = false; this.closed = false;
        this.sent = 0; this.dropped = 0;
        this.camera = new Camera();
    }
    async _session() {
        // Face signals only. No pulse, no breathing: a controller has no business knowing them,
        // and those are the values the SDK may forward to a language model.
        const requestedMetrics = this.camera.less ? [M.FACE_LANDMARKS, M.TALKING] : [M.FACE_LANDMARKS, M.TALKING, M.EXPRESSIONS];
        window.desk.onReader((m) => { if (!this.closed) this._heard(m); });
        const arrives = new Promise((done) => {
            const got = (e) => { if (e.source === window && e.data === 'reader:port') { removeEventListener('message', got); done(e.ports[0]); } };
            addEventListener('message', got);
        });
        await window.desk.startReader({ apiKey: this.apiKey, requestedMetrics });
        const port = await arrives;
        if (!this.closed) this.camera.feed(port, (why) => this.onerror(`The camera pictures stopped: ${why}`));
    }
    _heard(m) {
        this.heard = performance.now();
        if (m.kind === 'validation') this.onhint(QUIET.has(m.code) ? '' : m.hint);
        else if (m.kind === 'frame') { if (m.ok) this.sent++; else this.dropped++; }
        else if (m.kind === 'odd') this.odd = m.message;
        else if (m.kind === 'error') {
            if (m.code === E.kSustainedLowFrameRate && this._mayGoOn()) this._again();
            // The internet dropped for a moment, after it had worked: no reason to throw the player out of the game.
            else if (m.code === E.kNetworkError && this.sent > 0 && this._mayGoOn()) this._again(true);
            else this.onerror(PLAIN[m.code] || m.message);
        } else if (m.kind === 'metrics') {
            const f = decodeMetrics(m.buf).face;
            if (!f) return;
            for (const x of f.talking || []) this.onmood({ talking: x.detected });
            for (const x of f.expression || []) this.onmood({ happy: x.scores.find((s) => s.type === HAPPY || s.type === 'HAPPY')?.confidence ?? 0 });
            for (const l of f.landmarks || []) {
                const t = num(l.timestamp) / 1e6;
                if (this.restarting) { this.restarting = false; this.onhint(''); }
                this.frames.push(t); if (this.frames.length > 60) this.frames.shift();
                this.onface(t, features(l.value));
            }
        }
    }
    async start() {
        this.onhint('Setting the camera up.');
        await this.camera.open(this.onstream, () => this.onhint('Another program is using the camera. Close it if you can; I keep trying.'), () => this.closed);
        if (this.closed) return this.camera.close();
        this.onhint('Finding your face. This can take half a minute.');
        await this._session();
        this.watch = setInterval(() => this._watch(), 1000);
    }
    /** The SDK answers every frame. When it says nothing at all for a while, it hangs: start it again, keep playing. */
    _watch() {
        const now = performance.now(), quiet = now - (this.heard ?? now);
        if (this.closed || quiet < (this.restarting ? 25000 : 6000) || document.hidden) return;
        this.heard = now; window.desk.beat(`reading silent for ${Math.round(quiet)} ms, camera ${this.camera.track?.readyState}`);
        if (this._mayGoOn()) this._again('quiet'); else this.onerror('Reading your face keeps stopping. Press the button to start again.');
    }
    _mayGoOn() {
        const now = performance.now();
        this.stops = this.stops.filter((t) => now - t < WITHIN_MS);
        return this.stops.push(now) <= AGAIN;
    }
    /** A new session on the same camera, with less to do. What was learned about the face is kept. */
    async _again(offline = false) {
        if (this.restarting && !offline) return; this.restarting = true;
        this.onslow(this.state());
        this.onhint(offline === 'quiet' ? 'Reading your face paused. Picking up again.' : offline ? 'The internet dropped. Picking up again.' : 'The computer is busy. Making the picture lighter and picking up again.');
        this.frames = []; this.camera.unfeed();
        if (offline === true) await new Promise((r) => setTimeout(r, 2000 * this.stops.length));
        try {
            if (this.camera.track?.readyState === 'ended' && !this.closed) { this.camera.close(); this.camera.stream = null; await this.camera.open(this.onstream, () => {}, () => this.closed); }
            if (!offline) this.camera.lighter(); if (!this.closed) await this._session(); } catch (e) { if (!this.closed) this.onerror(`Reading your face could not pick up again: ${e.message}`); }
    }
    /** Numbers about speed, to see which part is slow. */
    state() { return { rate: this.rate, camera: this.camera.how, set: this.camera.set, cameraFps: this.camera.fps, light: this.camera.light, counts: this.camera.counts, trouble: this.camera.trouble || this.odd, sent: this.sent, dropped: this.dropped, stops: this.stops.length }; }
    /** Face readings a second, over the last two seconds or so. */
    get rate() { const f = this.frames; return f.length > 20 ? (f.length - 1) / (f.at(-1) - f[0]) : null; }
    async stop() {
        this.closed = true; clearInterval(this.watch);
        await this.camera.close();
        await window.desk.stopReader();
    }
}

/** No camera, no key: number keys 1-6 pull the faces, T talks. Always labelled on screen. */
class PretendFace {
    constructor() {
        this.onface = this.onmood = this.onhint = this.onerror = this.onstream = () => {}; this.rate = null; this.on = new Set();
        this.down = (e) => this.key(e.key, true); this.up = (e) => this.key(e.key, false);
    }
    key(k, down) { if (down) this.on.add(k.toLowerCase()); else this.on.delete(k.toLowerCase()); }
    async start() {
        this.onhint('');
        addEventListener('keydown', this.down); addEventListener('keyup', this.up); this.f = { brows: 0.5, mouth: 0.02, smile: 0.7, turn: 0, nod: 0.5, tilt: 0, browside: 0, lipside: 0 };
        addEventListener('pretend', (e) => { this.head = e.detail; });
        this.timer = setInterval(() => {
            const k = (n) => (this.on.has(n) ? 1 : 0), talk = k('t') * (Math.sin(Date.now() / 90) > 0 ? 1 : 0);
            const want = { brows: 0.5 + 0.1 * Math.max(k('1'), talk * 0.8), mouth: 0.02 + 0.38 * Math.max(k('2'), talk * 0.8), smile: 0.7 + 0.15 * k('3'), tilt: 0.25 * (k('q') - k('e')), nod: 0.5 + 0.08 * (k('s') - k('w')), turn: 0.2 * (1 + 2 * k('4')) * (k('5') - k('6')), browside: 0.06 * (k('7') - k('8')), lipside: 0.1 * (k('9') - k('0')) };
            if (this.head) { want.turn += this.head.turn; want.nod += this.head.nod; }   // the tests point with this
            for (const n in want) this.f[n] += (want[n] - this.f[n]) * 0.45;
            this.onmood({ talking: !!k('t') }); this.onface(Date.now() / 1000, { ...this.f, px: this.f.turn * 1.4, py: this.f.nod * 1.4, size: 1 });
        }, 33);
    }
    async stop() { clearInterval(this.timer); removeEventListener('keydown', this.down); removeEventListener('keyup', this.up); }
}
module.exports = { FaceCamera, PretendFace };
