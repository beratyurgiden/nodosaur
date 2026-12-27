'use strict';
// Makes the pictures of Nod on the controller's cards. Run with: npx electron pictures.js
const { app, BrowserWindow } = require('electron'), { buildSync } = require('esbuild'), fs = require('fs'), os = require('os'), path = require('path');
const code = `import { Nod, SHOW } from ${JSON.stringify(path.resolve('src/nod.mjs'))};
const out = {}, box = document.createElement('div'); document.body.append(box); const nod = new Nod();
const shot = (name, pose, view, w, h) => { box.style.cssText = 'width:' + w + 'px;height:' + h + 'px'; nod.into(box, view); Object.assign(nod.now, { b: 0, m: 0, t: 0, n: 0 }, pose); nod.want = { ...nod.now }; nod.blink = 1e9; nod.last = ''; nod.step(1, true); out[name] = nod.canvas.toDataURL('image/png'); };
for (const [name, pose] of Object.entries(SHOW)) shot(name, pose, 'head', 200, 200);
shot('rest', {}, 'head', 200, 200);
shot('nod', {}, 'whole', 900, 860); window.out = out;`;
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nod-')), page = path.join(dir, 'page.html');
    const js = buildSync({ stdin: { contents: code, resolveDir: __dirname }, bundle: true, write: false }).outputFiles[0].text;
    fs.writeFileSync(path.join(dir, 'page.js'), js); fs.writeFileSync(page, '<body><script src="page.js"></script>');
    const win = new BrowserWindow({ show: false, webPreferences: { offscreen: false } }); await win.loadFile(page);
    fs.mkdirSync('pictures', { recursive: true });
    for (const [name, url] of Object.entries(await win.webContents.executeJavaScript('window.out'))) fs.writeFileSync(`pictures/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    app.quit();
});
