'use strict';
// Runs in a worker, so that nothing on screen can make it late: takes each camera frame, makes it small
// and hands it to the main process in the camera's own colour format, which is under half the bytes of RGBA.
// In a dark room the picture for the SDK is brightened here; slowing the camera down is not an option.
const WANTED = 95, DARK = 60, MOST = 3;
let gain = 1, table = null, n = 0;

/** black: what a fully dark spot is worth, 16 in camera formats and 0 in RGBA. */
function brighten(y, count, black) {
    let sum = 0, seen = 0;
    if (n++ % 15 === 0) {
        for (let i = 0; i < count; i += 97) { sum += y[i]; seen++; }
        const mean = sum / seen - black, want = mean < DARK ? Math.min(MOST, WANTED / Math.max(1, mean)) : 1;
        if (Math.abs(want - gain) > gain * 0.15) {
            gain = want;
            table = gain === 1 ? null : Uint8Array.from({ length: 256 }, (_, v) => Math.max(0, Math.min(255, black + (v - black) * gain)));
        }
        postMessage({ mean, gain });
    }
    if (table) for (let i = 0; i < count; i++) y[i] = table[y[i]];
}

/** Returns { buffer, w, h, stride, format } with format one of the SDK's PixelFormat values. */
async function pack(frame, width) {
    const r = frame.visibleRect;
    if (r.width <= width * 1.1 && (frame.format === 'NV12' || frame.format === 'I420')) {
        const w = r.width & ~1, h = r.height & ~1, luma = w * h, quarter = luma / 4, buffer = new Uint8Array(luma * 1.5), rect = { x: r.x, y: r.y, width: w, height: h };
        if (frame.format === 'NV12') await frame.copyTo(buffer, { rect, layout: [{ offset: 0, stride: w }, { offset: luma, stride: w }] });
        else {
            const all = new Uint8Array(luma * 1.5);
            await frame.copyTo(all, { rect, layout: [{ offset: 0, stride: w }, { offset: luma, stride: w / 2 }, { offset: luma + quarter, stride: w / 2 }] });
            buffer.set(all.subarray(0, luma));
            for (let i = 0; i < quarter; i++) { buffer[luma + 2 * i] = all[luma + i]; buffer[luma + 2 * i + 1] = all[luma + quarter + i]; }
        }
        brighten(buffer, luma, 16);
        return { buffer, w, h, stride: w, format: 4 };
    }
    const w = Math.min(width, frame.displayWidth), h = 2 * Math.round((w * frame.displayHeight) / frame.displayWidth / 2);
    pack.canvas ||= new OffscreenCanvas(w, h);
    if (pack.canvas.width !== w || pack.canvas.height !== h) { pack.canvas.width = w; pack.canvas.height = h; }
    pack.draw ||= pack.canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    pack.draw.drawImage(frame, 0, 0, w, h);
    const buffer = new Uint8Array(pack.draw.getImageData(0, 0, w, h).data.buffer);
    brighten(buffer, buffer.length, 0);
    return { buffer, w, h, stride: w * 4, format: 2 };
}

self.onmessage = async ({ data: { frames, port, width } }) => {
    const reader = frames.getReader();
    // Never more than two frames on their way: a computer that falls behind gets fewer pictures, not a queue that
    // grows until everything stands still.
    let away = 0, sentAt = 0; port.onmessage = () => { away = Math.max(0, away - 1); };
    for (;;) {
        const { done, value: frame } = await reader.read();
        if (done) break;
        if (away >= 2 && performance.now() - sentAt < 3000) { frame.close(); continue; }
        if (away >= 2) away = 0;
        try {
            const t = frame.timestamp, out = await pack(frame, width);
            port.postMessage({ ...out, t }); away++; sentAt = performance.now();
        } catch (e) { postMessage({ error: String(e) }); } finally { frame.close(); }
    }
    port.close();
};
