'use strict';
// Turns the SDK's 478 face points into a handful of movements a person can make on purpose.
// Every length is divided by the distance between the outer eye corners, so sitting
// closer to the camera changes nothing.

const P = {
    irisR: 468, irisL: 473,
    browR: [105, 66], browL: [334, 296], lidR: 159, lidL: 386,
    lipTop: 13, lipBottom: 14, mouthR: 61, mouthL: 291,
    nose: 1, cheekR: 234, cheekL: 454, top: 10, chin: 152,
};

// The SDK gives whole pixels, and a face is only some ninety of them wide: one point jumps where the average
// of these, all on the nose, glides.
const NOSE = [1, 4, 5, 6, 45, 51, 134, 195, 197, 220, 248, 275, 281, 3, 363, 440, 168, 122, 351];
const mean = (p, k) => NOSE.reduce((sum, i) => sum + p[i][k], 0) / NOSE.length;

function features(p) {
    if (!p || p.length < 468) return null;
    const d = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
    const size = d(33, 263);
    if (!(size > 0)) return null;
    // Measured down the face, not down the picture, so a tilted head is not a raised brow.
    const ux = (p[263].x - p[33].x) / size, uy = (p[263].y - p[33].y) / size;
    const down = (a, b) => (-(p[b].x - p[a].x) * uy + (p[b].y - p[a].y) * ux) / size;
    const across = (a, b, c) => {
        const wx = p[c].x - p[a].x, wy = p[c].y - p[a].y, w = wx * wx + wy * wy;
        return w ? ((p[b].x - p[a].x) * wx + (p[b].y - p[a].y) * wy) / w : 0.5;
    };
    const browR = (down(P.browR[0], 33) + down(P.browR[1], 133)) / 2, browL = (down(P.browL[0], 263) + down(P.browL[1], 362)) / 2;
    const nose = p[P.nose], mx = (p[P.mouthR].x + p[P.mouthL].x) / 2, my = (p[P.mouthR].y + p[P.mouthL].y) / 2;
    const f = {
        brows: (browR + browL) / 2,
        browside: browL - browR,                                      // only one brow up; both together cancel out
        lipside: ((mx - nose.x) * ux + (my - nose.y) * uy) / size,    // mouth pulled to one side, + is your left
        mouth: d(P.lipTop, P.lipBottom) / size,
        frown: d(55, 285) / size,
        smile: d(P.mouthR, P.mouthL) / size,
        turn: across(P.cheekR, P.nose, P.cheekL) - 0.5,
        tilt: Math.atan2(uy, ux),
        // From the eye line to the tip of the nose: neither an open mouth nor a raised brow moves these.
        nod: (down(33, P.nose) + down(263, P.nose)) / 2,
        gaze: null,
        px: mean(p, 'x'), py: mean(p, 'y'), size,                    // for the pointer: where the head is
    };
    // Seen from below, a resting brow looks raised, and from above lowered. Measured on a real face, lifting the
    // chin moved 'brows' by a quarter of what it moved 'nod', so that share is taken out again.
    f.brows += 0.25 * f.nod;
    if (p.length >= 478) f.gaze = (across(33, P.irisR, 133) + across(362, P.irisL, 263)) / 2 - 0.5;
    return f;
}

module.exports = { features };
