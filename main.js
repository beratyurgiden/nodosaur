'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, globalShortcut, ipcMain, safeStorage, screen, session, shell } = require('electron');
const { createReader } = require('./src/reader');
const { endLeftovers } = require('./src/leftover');
const { others } = require('./src/others');
const { createKeys } = require('./src/keys');
const { createGameView } = require('./src/gameview');
const { Stroll } = require('./src/stroll');

// The camera has to keep running while a game covers our window.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,UseEcoQoSForBackgroundProcess');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
// A game is heavy work too. Reading the face is small but must not wait its turn.
function first() {
    for (const { pid } of app.getAppMetrics()) { try { os.setPriority(pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then as it was */ } }
}

const since = Date.now() - process.uptime() * 1000 - 500;   // anything of ours older than this is another copy
const PORTAL = ['https://physiology.presagetech.com/', 'https://physiology.presagetech.com/auth/register'];
const keys = createKeys();
const keyFile = () => path.join(app.getPath('userData'), 'presage-key.bin');
let win = null, overlay = null, game = null;
let playing = false, outside = false;   // outside: another program is being played, not the page in our window
createReader(() => win);
const fromMain = (e) => win && e.sender === win.webContents;

ipcMain.handle('key:load', (e) => {
    if (!fromMain(e)) return '';
    try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ''; }
});
ipcMain.handle('key:save', (e, k) => {
    if (!fromMain(e) || typeof k !== 'string' || !k || k.length > 1024 || !safeStorage.isEncryptionAvailable()) return false;
    fs.writeFileSync(keyFile(), safeStorage.encryptString(k), { mode: 0o600 });
    return true;
});
ipcMain.handle('key:forget', (e) => { if (fromMain(e)) fs.rmSync(keyFile(), { force: true }); });
ipcMain.handle('test:save', (e, r) => {   // numbers only, written when the player asks for it
    if (!fromMain(e)) return '';
    const dir = path.join(app.getPath('userData'), 'tests'), file = path.join(dir, `test-${Date.now()}.json`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(r, null, 1));
    return file;
});
// For adjusting the thresholds on a new face: numbers only, and only if the app was started with a folder for them.
ipcMain.on('tuning', (e, r) => {
    const dir = process.env.NODOSAUR_TUNING;
    if (!fromMain(e) || !dir) return;
    if (r.what.startsWith('play')) { r.sent = [...sent]; r.inside = { ...game?.counts }; }
    fs.writeFileSync(path.join(dir, `tuning-${r.what}-${Date.now()}.json`), JSON.stringify(r));
});
// How busy the computer is, for the tuning log.
let before = null;
ipcMain.handle('load', () => {
    const t = os.cpus().reduce((a, c) => { a.idle += c.times.idle; for (const k in c.times) a.all += c.times[k]; return a; }, { idle: 0, all: 0 });
    const busy = before ? 1 - (t.idle - before.idle) / (t.all - before.all) : null; before = t;
    if (process.platform === 'win32') first();
    return { busy, cores: os.cpus().length, cpu: os.cpus()[0]?.model, ours: Object.fromEntries(app.getAppMetrics().map((m) => [`${m.type}${m.name ? ' ' + m.name : ''} ${m.pid}`, Math.round(m.cpu.percentCPUUsage * 10) / 10])) };
});
// If something ever stands still, a line about it helps to find out what. Only in the tuning folder, only times.
const note = (what) => { const dir = process.env.NODOSAUR_TUNING; if (dir) fs.appendFile(path.join(dir, 'stalls.log'), `${new Date().toISOString()} ${what}\n`, () => {}); };
let ticked = Date.now(), beat = 0, asked = 0;
const look = () => { if (!process.env.NODOSAUR_TUNING || Date.now() - asked < 45000) return; asked = Date.now(); others().then(note); };
setInterval(() => {
    const now = Date.now(); if (now - ticked > 1500) note(`main stood still for ${now - ticked - 500} ms`); ticked = now;
    if (beat && now - beat > 5000) { note(`window silent for ${now - beat} ms, memory ${Math.round(process.memoryUsage().rss / 1e6)} MB`); beat = now; look(); }
}, 500);
ipcMain.on('beat', (e, what) => { if (!fromMain(e)) return; beat = Date.now(); if (typeof what === 'string') note(what.slice(0, 300)); });
ipcMain.handle('camera:free', (e) => (fromMain(e) ? endLeftovers(since) : 0));
ipcMain.handle('keys:real', () => keys.real);

// Keys go out only while something is being played: to the page in our window or, if the player chose so,
// to whichever program is in front.
let sent = [];
const target = () => (outside ? keys : game);
ipcMain.on('keys:press', (e, name, down) => {
    if (!fromMain(e) || !(playing || !down)) return;
    const ok = target().send(name, !!down);
    if (process.env.NODOSAUR_TUNING && down && sent.length < 500) sent.push([name, ok, outside ? keys.front() : 'inside']);
});
// Walking games: the same keys, in short steps for a small lean (src/stroll.js).
const stroll = new Stroll((name, down) => target().send(name, down));
ipcMain.on('keys:walk', (e, name, down, pace) => {
    if (!fromMain(e) || !Number.isFinite(pace) || !(playing || !down)) return;
    stroll.pace = Math.max(0, Math.min(1, pace));
    if (/^Arrow|^[A-Z]$/.test(name)) stroll.set(name, !!down, Date.now());
});
setInterval(() => { if (playing && stroll.want.size) stroll.tick(Date.now()); }, 12);
// The face is read 30 times a second; the pointer glides between readings, and stops if they stop.
let speed = { x: 0, y: 0, at: 0 }, rest = { x: 0, y: 0 };
ipcMain.on('point', (e, x, y) => { if (fromMain(e) && Number.isFinite(x) && Number.isFinite(y)) speed = { x, y, at: Date.now() }; });
let goal = null;
ipcMain.on('point:to', (e, x, y, scroll) => { goal = fromMain(e) && [x, y, scroll].every(Number.isFinite) ? { x, y, scroll, at: Date.now() } : null; });
let glided = Date.now();
setInterval(() => {
    const now = Date.now(), dt = Math.min(0.05, (now - glided) / 1000); glided = now;
    if (playing && !outside && goal && now - goal.at < 200) return game.toward(goal, dt);
    if (!playing || now - speed.at > 200 || (!speed.x && !speed.y)) { rest = { x: 0, y: 0 }; return; }
    if (!outside) return game.move(speed.x * dt, speed.y * dt, dt);
    rest.x += speed.x * dt; rest.y += speed.y * dt;
    const dx = Math.trunc(rest.x), dy = Math.trunc(rest.y);
    if (dx || dy) { keys.move(dx, dy); rest.x -= dx; rest.y -= dy; }
}, 16);
ipcMain.on('keys:let-go', () => { stroll.stop(); keys.releaseAll(); game?.releaseAll(); });
ipcMain.on('pad', (e, state) => { if (fromMain(e) && overlay) overlay.webContents.send('pad', state); });
ipcMain.handle('game:load', (e, url, start) => (fromMain(e) ? game.load(url, start) : ''));
ipcMain.on('game:reload', (e) => { if (fromMain(e)) game.reload(); });
ipcMain.on('game:point', (e, on) => { if (fromMain(e)) game.point(!!on); });
ipcMain.on('game:bounds', (e, b) => {
    if (!fromMain(e) || !b || ![b.x, b.y, b.width, b.height].every((n) => Number.isFinite(n) && n >= 0 && n < 20000)) return;
    game.bounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.max(1, Math.round(b.width)), height: Math.max(1, Math.round(b.height)) });
});
/** how: 'inside' (the page in our window), 'outside' (another program), or nothing: the menus. */
ipcMain.on('play', (e, how) => {
    if (!fromMain(e)) return;
    keys.releaseAll(); game.releaseAll();
    playing = !!how; outside = how === 'outside'; sent = [];
    if (process.platform === 'win32') first();
    game.show(how === 'inside');
    if (how === 'inside') win.maximize();
    if (outside) { overlay.showInactive(); win.minimize(); }   // the program behind us comes to the front
    else { if (overlay.isVisible()) { overlay.hide(); win.restore(); win.show(); } if (!playing) { win.focus(); win.webContents.focus(); } }
});

function guard(w) {
    w.webContents.setWindowOpenHandler(({ url }) => { if (PORTAL.includes(url)) shell.openExternal(url); return { action: 'deny' }; });
    w.webContents.on('will-navigate', (e) => e.preventDefault());
}

function createWindows() {
    const web = { preload: path.join(__dirname, 'dist', 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false };
    win = new BrowserWindow({ width: 1180, height: 760, minWidth: 900, minHeight: 620, backgroundColor: '#f4f1e8', autoHideMenuBar: true, title: 'Nodosaur', webPreferences: web });
    guard(win);
    note('started'); setTimeout(look, 50000);
    // A copy that hung earlier has no window any more, but may still hold the camera and keep the computer busy.
    endLeftovers(since).then((n) => { if (n) note(`older copies ended: ${n}`); });
    win.webContents.on('render-process-gone', (_e, d) => { note(`window gone: ${d.reason}`); if (win && d.reason !== 'clean-exit') { beat = 0; win.webContents.reload(); } });
    win.loadFile(path.join(__dirname, 'index.html'));
    game = createGameView(win, path.join(__dirname, 'cursor.html'), (m) => { if (win && !win.isDestroyed()) win.webContents.send('game', m); });
    // Keys typed while the page has the keyboard still reach the pretend face.
    game.wc.on('before-input-event', (_e, i) => { if (win && !i.isAutoRepeat) win.webContents.send('game', { kind: 'typed', key: i.key, down: i.type === 'keyDown' }); });
    // The webcam has to be handed back on its automatic settings, so closing waits a moment for that.
    let closing = false;
    win.on('close', (e) => {
        if (closing) return;
        e.preventDefault(); closing = true; playing = false;   // the pointer's clock must not reach for a page that is going away
        win.hide();   // gone for the player at once; the camera follows in a moment
        keys.releaseAll(); beat = 0; note('closing');
        win.webContents.send('closing');
        const shut = () => win && win.close();
        ipcMain.once('closed', shut); setTimeout(shut, 2500);
    });
    win.on('closed', () => { win = null; game?.close(); app.quit(); setTimeout(() => app.exit(), 1500); });   // the camera must be free again, whatever hangs

    const area = screen.getPrimaryDisplay().workArea, w = 900, h = 200;
    overlay = new BrowserWindow({
        width: w, height: h, x: area.x + Math.round((area.width - w) / 2), y: area.y + area.height - h - 8,
        frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, show: false, hasShadow: false, webPreferences: web,
    });
    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.setIgnoreMouseEvents(true);
    guard(overlay);
    overlay.loadFile(path.join(__dirname, 'overlay.html'));
}

// One copy at a time: a second one could not have the camera anyway. Starting it again brings the first one forward,
// or, if that one hung while closing, takes its place.
const only = app.requestSingleInstanceLock();
if (!only) endLeftovers(since).then((n) => { if (n !== 'open' && n > 0) app.relaunch(); app.exit(); });
app.on('second-instance', () => { if (win && win.isVisible()) { if (win.isMinimized()) win.restore(); win.focus(); } });
if (only) app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) => {
        const types = (details && details.mediaTypes) || [];
        done(permission === 'media' && win && wc === win.webContents && types.length === 1 && types[0] === 'video');
    });
    createWindows();
    if (process.platform === 'win32') win.webContents.once('did-finish-load', first);
    globalShortcut.register('F9', () => { if (win) win.webContents.send('pause'); });
});
app.on('will-quit', () => { keys.releaseAll(); globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => app.quit());
