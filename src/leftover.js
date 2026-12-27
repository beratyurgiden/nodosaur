'use strict';
// A copy of this app that hung while closing has no window any more but can still hold the camera. Windows only:
// ends older processes of exactly this program, and only if none of them shows a window.
const { execFile } = require('child_process');
const SCRIPT = `
$old = @(Get-Process -Name $env:NOD_NAME -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:NOD_EXE -and $_.StartTime -lt [DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:NOD_SINCE).LocalDateTime })
if (@($old | Where-Object { $_.MainWindowHandle -ne 0 }).Count -gt 0) { 'open' } else { $old | Stop-Process -Force -ErrorAction SilentlyContinue; $old.Count }`;
/** 'open' if an older copy is on the screen, otherwise how many leftover processes were ended. */
function endLeftovers(since) {
    if (process.platform !== 'win32') return Promise.resolve(0);
    const name = require('path').basename(process.execPath, '.exe');
    return new Promise((done) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 15000, env: { ...process.env, NOD_NAME: name, NOD_EXE: process.execPath, NOD_SINCE: String(Math.round(since)) } }, (_e, out) => { const s = String(out || '').trim(); done(s === 'open' ? 'open' : Number(s) || 0); }));
}
module.exports = { endLeftovers };
