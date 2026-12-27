'use strict';
const { buildSync } = require('esbuild');
const common = { bundle: true, logLevel: 'warning' };
buildSync({ ...common, entryPoints: ['src/app.js', 'src/overlay.js', 'src/pump.js'], outdir: 'dist', platform: 'browser', format: 'iife' });
buildSync({ ...common, entryPoints: ['src/preload.js'], outfile: 'dist/preload.js', platform: 'node', external: ['electron'] });
