'use strict';
// Which programs keep the computer busy, for the stall log on the player's own computer. Windows only.
const { execFile } = require('child_process');
const os = require('os');
const SCRIPT = `
[Threading.Thread]::CurrentThread.CurrentCulture = 'en-US'
$all = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' }
($all | Group-Object { $_.Name -replace '#.*$', '' } | ForEach-Object { [pscustomobject]@{ n = $_.Name; c = ($_.Group | Measure-Object PercentProcessorTime -Sum).Sum; m = ($_.Group | Measure-Object WorkingSetPrivate -Sum).Sum; k = $_.Count } } | Sort-Object c -Descending | Select-Object -First 9 | ForEach-Object { '{0} x{1} {2}% {3}MB' -f $_.n, $_.k, [math]::Round($_.c / ${os.cpus().length}), [math]::Round($_.m / 1MB) }) -join ', '`;
const memory = () => `free memory ${Math.round(os.freemem() / 1e6)} of ${Math.round(os.totalmem() / 1e6)} MB`;
function others() {
    if (process.platform !== 'win32') return Promise.resolve(memory());
    return new Promise((done) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 20000 }, (e, out) => done(`${memory()}; busiest: ${String(out || '').trim() || e?.message?.slice(0, 80)}`)));
}
module.exports = { others };
