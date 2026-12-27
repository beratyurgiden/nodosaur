'use strict';
// The game inside our own window, and the two ways of reaching it: keys and a pointer.
// Games on the web usually sit in a frame that belongs to another site. Only the browser's own input
// path finds its way into such a frame, so that is the one used here; pages see ordinary key presses.
const { WebContentsView, session } = require('electron');
const { vk } = require('./keys');

const SIZE = 64;                       // of the drawn pointer
const web = (url) => /^https?:\/\//i.test(url);
/** What somebody typed or pasted, as an address; '' if it cannot be one. */
function address(text) {
    const s = String(text || '').trim();
    if (!s || s.length > 2000 || /\s/.test(s)) return '';
    try { const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`); return web(u.href) && /\.|^localhost$/.test(u.hostname) ? u.href : ''; } catch { return ''; }
}
/** One of our key names as the browser wants it. */
function keyEvent(name) {
    const code = vk(name);
    if (code === null) return null;
    if (name.length > 1) return { key: name === 'Space' ? ' ' : name, code: name, windowsVirtualKeyCode: code, text: { Space: ' ', Enter: '\r' }[name] };
    return /\d/.test(name) ? { key: name, code: `Digit${name}`, windowsVirtualKeyCode: code, text: name } : { key: name.toLowerCase(), code: `Key${name}`, windowsVirtualKeyCode: code, text: name.toLowerCase() };
}

function createGameView(win, cursorFile, tell) {
    const guest = session.fromPartition('persist:games');
    // The page gets nothing of the computer: no camera, no microphone, no files.
    guest.setPermissionRequestHandler((_wc, _p, done) => done(false));
    guest.setPermissionCheckHandler(() => false);
    guest.on('will-download', (e) => e.preventDefault());

    const view = new WebContentsView({ webPreferences: { session: guest, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const cursor = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } });
    cursor.setBackgroundColor('#00000000');
    cursor.webContents.loadFile(cursorFile);
    const wc = view.webContents;
    view.setVisible(false); cursor.setVisible(false);
    win.contentView.addChildView(view); win.contentView.addChildView(cursor);

    wc.setWindowOpenHandler(({ url }) => { tell({ kind: 'popup', url }); return { action: 'deny' }; });
    const only = (e) => { if (!web(e.url)) e.preventDefault(); };
    wc.on('will-frame-navigate', (e) => { if (e.isMainFrame) only(e); });
    wc.on('will-redirect', (e) => { if (e.isMainFrame) only(e); });
    wc.on('did-start-loading', () => tell({ kind: 'loading', on: true }));
    wc.on('did-stop-loading', () => tell({ kind: 'loading', on: false }));
    wc.on('did-navigate', (_e, url, code, text) => { tell({ kind: 'at', url }); if (code >= 400) tell({ kind: 'failed', text: `the site answered ${code}${text ? ` ${text}` : ''}` }); });
    wc.on('did-fail-load', (_e, code, text, _url, main) => { if (main && code !== -3) tell({ kind: 'failed', text }); });
    let again = 0;
    wc.on('render-process-gone', (_e, d) => {
        if (d?.reason === 'clean-exit') return;
        tell({ kind: 'failed', text: 'the page stopped' }); tell({ kind: 'stall', what: `game page gone: ${d?.reason}` });
        if (Date.now() - again > 60000) { again = Date.now(); setTimeout(() => { if (!wc.isDestroyed()) wc.reload(); }, 500); }
    });
    // A page that no longer answers gets one new start by itself; a player without hands can't press Reload.
    wc.on('unresponsive', () => { tell({ kind: 'stall', what: 'game page does not answer' }); wc.forcefullyCrashRenderer(); });

    // The pointer lives in the whole window, so that it reaches our own buttons above the game too.
    let box = { x: 0, y: 0, width: 0, height: 0 }, at = { x: 0, y: 0 }, home = null, pointing = false, shown = false, edge = 0;
    let middle = { x: 0.5, y: 0.5 };   // where the pointer first appears: some games have "play" in a known place
    const inGame = () => at.y >= box.y && at.x < box.x + box.width;
    // Your picture may stand to the right of the game: the pointer gets there only by way of the bar on top.
    const right = (y) => (y < box.y || at.x > box.x + box.width ? Math.max(win.getContentSize()[0], box.x + box.width) : box.x + box.width) - 2;
    const down = new Set(), counts = { keys: 0, clicks: 0, failed: 0 };
    async function input(what, args) {
        try {
            if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
            await wc.debugger.sendCommand(what, args); return true;
        } catch (e) { counts.failed++; counts.trouble = e.message; return false; }
    }
    const mouse = (type, more = {}) => input('Input.dispatchMouseEvent', { type, x: at.x - box.x, y: at.y - box.y, button: 'none', ...more });
    // One move at a time, always to where the pointer is by then. A busy page answers slowly, and moves that wait
    // in line for it would hold up every click and key behind them.
    let moving = false, moved = false;
    async function hover() {
        if (moving) { moved = true; return; }
        moving = true;
        do { moved = false; await Promise.race([mouse('mouseMoved', { button: down.has('Click') ? 'left' : 'none', buttons: down.has('Click') ? 1 : 0 }), new Promise((r) => setTimeout(r, 1000))]); } while (moved && shown && pointing);
        moving = false;
    }
    // Keys go to the part of a page that has the keyboard. On a game site that is often the page around the game, and
    // a player who never clicks would press keys into nothing. So the big frame in the middle gets it, all the way in.
    const INWARDS = `(() => { const a = document.activeElement; if (a && a !== document.body && !/^(IFRAME|HTML)$/.test(a.tagName)) return;
        const all = [...document.querySelectorAll('iframe')].map((f) => [f, f.getBoundingClientRect()]).filter(([, r]) => r.width * r.height > innerWidth * innerHeight * 0.2).sort((p, q) => q[1].width * q[1].height - p[1].width * p[1].height);
        if (all[0] && a !== all[0][0]) all[0][0].focus({ preventScroll: true }); })()`;
    let waking = null;
    function wake(wait = 0) {
        clearTimeout(waking);
        waking = setTimeout(async () => {
            if (!shown || wc.isDestroyed()) return;
            for (const f of wc.mainFrame.framesInSubtree.slice(0, 12)) { try { await Promise.race([f.executeJavaScript(INWARDS), new Promise((r) => setTimeout(r, 300))]); } catch { /* that part is gone or not ready */ } }
        }, wait);
    }
    wc.on('did-frame-finish-load', () => wake(700));
    let placed = '';
    const ours = (type, more = {}) => win.webContents.sendInputEvent({ type, x: Math.round(at.x), y: Math.round(at.y), ...more });
    const place = () => { const x = Math.round(at.x) - 8, y = Math.round(at.y) - 6; if (placed === `${x} ${y}`) return false; placed = `${x} ${y}`; cursor.setBounds({ x, y, width: SIZE, height: SIZE }); return true; };
    const look = () => { view.setVisible(shown); cursor.setVisible(shown && pointing); if (pointing) place(); };

    return {
        wc, counts,
        load(text, start) { const url = address(text); if (url) { this.forget(); middle = start && start.x > 0 && start.x < 1 && start.y > 0 && start.y < 1 ? { x: start.x, y: start.y } : { x: 0.5, y: 0.5 }; if (pointing) look(); wc.loadURL(url).catch(() => {}); } return url; },
        reload() { wc.reload(); },
        show(on) { shown = on; if (!on) this.releaseAll(); look(); if (on) { wc.focus(); wake(150); } },
        bounds(b) { const first = !box.width; box = b; view.setBounds(b); if (first) { this.goHome(); if (pointing) tell({ kind: 'pointer', x: at.x, y: at.y }); } at = { x: Math.min(at.x, b.x + b.width - 2), y: Math.min(at.y, b.y + b.height - 2) }; if (pointing) place(); },
        /** Where the last click was: after a lost game "play again" is usually there. */
        goHome() { const h = home || middle; at = { x: box.x + box.width * h.x, y: box.y + box.height * h.y }; },
        forget() { home = null; },
        point(on) { if (on && !pointing) this.goHome(); pointing = on; edge = 0; look(); if (on) { mouse('mouseMoved'); tell({ kind: 'pointer', x: at.x, y: at.y }); } else wake(100); },
        /** To a place in the window, in small steps: readings come 30 times a second, a screen shows 60. */
        toward(to, dt) {
            if (!shown || !pointing) return;
            const share = 1 - Math.exp(-dt / 0.025), dx = (to.x - at.x) * share, dy = (to.y - at.y) * share;
            if (Math.hypot(to.x - at.x, to.y - at.y) > 0.4) this.move(dx, dy, 0);
            if (to.scroll) input('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x - box.x, y: Math.max(1, at.y - box.y), button: 'none', deltaX: 0, deltaY: to.scroll * dt * 500 });
        },
        /** Moves the pointer; pushing on against the top or bottom of the window scrolls the page. */
        move(dx, dy, dt) {
            if (!shown || !pointing) return;
            const x = at.x + dx, y = at.y + dy;
            const was = inGame();
            at = { x: Math.max(box.x + 1, Math.min(right(y), x)), y: Math.max(1, Math.min(box.y + box.height - 2, y)) };
            edge = y !== at.y ? edge + dt : 0;
            if (place()) { if (inGame()) { hover(); if (!was) ours('mouseLeave'); } else ours('mouseMove'); }
            if (edge > 0.8) input('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x - box.x, y: Math.max(1, at.y - box.y), button: 'none', deltaX: 0, deltaY: (y - at.y) * 1.2 });
        },
        send(name, press) {
            if (press === down.has(name)) return true;
            if (press) down.add(name); else down.delete(name);
            if (name === 'Click' || name === 'RightClick') {
                if (press) counts.clicks++;
                const button = name === 'Click' ? 'left' : 'right';
                if (!inGame()) { ours(press ? 'mouseDown' : 'mouseUp', { button, clickCount: 1 }); if (!press) setTimeout(() => { if (shown) wc.focus(); }, 60); return true; }
                if (press) home = { x: (at.x - box.x) / box.width, y: (at.y - box.y) / box.height };
                mouse(press ? 'mousePressed' : 'mouseReleased', { button, clickCount: 1 }); return true;
            }
            const k = keyEvent(name); if (!k) return false;
            if (press) counts.keys++;
            input('Input.dispatchKeyEvent', { type: press ? (k.text ? 'keyDown' : 'rawKeyDown') : 'keyUp', ...k, text: press ? k.text : undefined });
            return true;
        },
        wake,
        releaseAll() { for (const k of [...down]) this.send(k, false); },
        close() { try { wc.close(); cursor.webContents.close(); } catch { /* gone already */ } },
    };
}
module.exports = { createGameView, address, keyEvent };
