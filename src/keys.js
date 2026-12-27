'use strict';
// Presses real keys, the way a keyboard does, so any program that is in front receives them.
// Uses SendInput with hardware scan codes: games tend to read those rather than characters.

const EXTENDED = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e]);
const NAMED = {
    Space: 0x20, Enter: 0x0d, Escape: 0x1b, Tab: 0x09, Backspace: 0x08, Shift: 0xa0, Control: 0xa2,
    ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28,
};

/** 'A'..'Z', '0'..'9' or a name above; anything else is null and never pressed. */
function vk(name) {
    if (typeof name !== 'string') return null;
    if (/^[A-Z0-9]$/.test(name)) return name.charCodeAt(0);
    return Object.hasOwn(NAMED, name) ? NAMED[name] : null;
}

function types(koffi) {
    const KEYBDINPUT = koffi.struct({ wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
    // INPUT holds a union whose largest member is the mouse one, hence the 8 spare bytes.
    return koffi.struct({ type: 'uint32', ki: KEYBDINPUT, spare: koffi.array('uint8', 8) });
}
function mouseType(koffi) {
    const MOUSEINPUT = koffi.struct({ dx: 'int32', dy: 'int32', mouseData: 'uint32', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
    return koffi.struct({ type: 'uint32', mi: MOUSEINPUT });
}
// Mouse buttons are pressed by name like keys: [down, up]
const MOUSE = { Click: [0x2, 0x4], RightClick: [0x8, 0x10] };

function createKeys({ platform = process.platform, koffi = require('koffi') } = {}) {
    if (platform !== 'win32') return { real: false, front: () => '', send: () => false, move: () => false, releaseAll: () => {} };
    const INPUT = types(koffi), size = koffi.sizeof(INPUT);
    const user32 = koffi.load('user32.dll');
    const SendInput = user32.func('__stdcall', 'SendInput', 'uint32', ['uint32', koffi.pointer(INPUT), 'int']);
    const MapVirtualKeyW = user32.func('__stdcall', 'MapVirtualKeyW', 'uint32', ['uint32', 'uint32']);
    const MINPUT = mouseType(koffi), msize = koffi.sizeof(MINPUT);
    const SendMouse = user32.func('__stdcall', 'SendInput', 'uint32', ['uint32', koffi.pointer(MINPUT), 'int']);
    const mouse = (dx, dy, dwFlags) => SendMouse(1, [{ type: 0, mi: { dx, dy, mouseData: 0, dwFlags, time: 0, dwExtraInfo: 0 } }], msize) === 1;
    // The kind of window in front (its class, never its title), to see in the tuning log where keys went.
    const GetForegroundWindow = user32.func('__stdcall', 'GetForegroundWindow', 'void *', []);
    const GetClassNameW = user32.func('__stdcall', 'GetClassNameW', 'int', ['void *', 'void *', 'int']);
    const front = () => { try { const b = Buffer.alloc(256), n = GetClassNameW(GetForegroundWindow(), b, 127); return b.toString('utf16le', 0, n * 2); } catch { return '?'; } };
    const down = new Set();
    const send = (name, press) => {
        if (Object.hasOwn(MOUSE, name)) {
            if (press) down.add(name); else down.delete(name);
            return mouse(0, 0, MOUSE[name][press ? 0 : 1]);
        }
        const code = vk(name);
        if (code === null) return false;
        const flags = 0x8 | (press ? 0 : 0x2) | (EXTENDED.has(code) ? 0x1 : 0);
        const ok = SendInput(1, [{ type: 1, ki: { wVk: 0, wScan: MapVirtualKeyW(code, 0), dwFlags: flags, time: 0, dwExtraInfo: 0 }, spare: Array(8).fill(0) }], size) === 1;
        if (press) down.add(name); else down.delete(name);
        return ok;
    };
    return { real: true, front, send, move: (dx, dy) => mouse(Math.round(dx), Math.round(dy), 0x1), releaseAll: () => { for (const k of [...down]) send(k, false); } };
}

module.exports = { createKeys, vk, types, mouseType };
