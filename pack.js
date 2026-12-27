'use strict';
// Puts a ready-to-run copy of the app (without Electron and the SDK's library) in the folder given.
const { buildSync } = require('esbuild'), fs = require('fs'), path = require('path');
require('./build.js');
const out = path.resolve(process.argv[2]), k = 'node_modules/koffi';
fs.mkdirSync(path.join(out, 'dist'), { recursive: true });
buildSync({ entryPoints: ['main.js'], outfile: path.join(out, 'main.js'), bundle: true, platform: 'node', external: ['electron', 'koffi'] });
for (const f of ['index.html', 'overlay.html', 'cursor.html', 'style.css', 'dist/app.js', 'dist/overlay.js', 'dist/pump.js', 'dist/preload.js']) fs.copyFileSync(f, path.join(out, f));
for (const d of ['fonts', 'pictures']) fs.cpSync(d, path.join(out, d), { recursive: true });
// The name stays the first one here: it decides the folder the saved key is in on the computer this copy is for.
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: 'raise-a-brow', version: '1.0.0', main: 'main.js' }));
