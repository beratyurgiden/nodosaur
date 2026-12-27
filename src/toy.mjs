// Turns soft shapes described by distances into one smooth mesh, the way a vinyl toy is one moulded piece.
import * as THREE from 'three';

const ball = ([x, y, z], r) => (p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) - r;
/** A squashed ball. */
const egg = ([x, y, z], [a, b, c]) => (p) => {
    const X = p[0] - x, Y = p[1] - y, Z = p[2] - z, k = Math.hypot(X / a, Y / b, Z / c), g = Math.hypot(X / (a * a), Y / (b * b), Z / (c * c));
    return g < 1e-6 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
};
/** A sausage from a to b that may get thinner. */
const limb = (a, b, r, s = r) => (p) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const t = Math.max(0, Math.min(1, (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
    return Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t) - (r + (s - r) * t);
};
/** Joined with a soft fillet k wide. */
const melt = (k, ...parts) => (p) => {
    let d = parts[0](p);
    for (let i = 1; i < parts.length; i++) { const e = parts[i](p), h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * 0.25; }
    return d;
};
/** shape with hole taken out, the edge rounded k wide. */
const carve = (k, shape, hole) => (p) => { const d = shape(p), e = -hole(p), h = Math.max(0, k - Math.abs(d - e)) / k; return Math.max(d, e) + h * h * k * 0.25; };

/**
 * One mesh of the surface where shape is 0 (surface nets), inside the box lo..hi with cells of the given size.
 * The vertex colour holds only the soft shade that the shape `shade` throws on it; the colours come from the material.
 */
function mould(shape, lo, hi, cell, shade = shape) {
    const N = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = N, B = 6, far = 1e3;
    const D = new Float32Array(nx * ny * nz).fill(far), id = (x, y, z) => x + nx * (y + ny * z), at = (x, y, z) => [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell];
    for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) {
        const mid = shape(at(x + B / 2, y + B / 2, z + B / 2));
        if (Math.abs(mid) > cell * B * 1.5) { if (mid < 0) for (let k = z; k < Math.min(nz, z + B); k++) for (let j = y; j < Math.min(ny, y + B); j++) for (let i = x; i < Math.min(nx, x + B); i++) D[id(i, j, k)] = -far; continue; }
        for (let k = z; k < Math.min(nz, z + B); k++) for (let j = y; j < Math.min(ny, y + B); j++) for (let i = x; i < Math.min(nx, x + B); i++) D[id(i, j, k)] = shape(at(i, j, k));
    }
    const slope = (p) => { const e = cell * 0.35, g = [0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return shape(a) - shape(b); }), l = Math.hypot(...g) || 1; return g.map((v) => v / l); };
    const pos = [], normal = [], color = [], index = [], V = new Int32Array(D.length).fill(-1);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
        const c = []; for (let i = 0; i < 8; i++) c.push(D[id(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))]);
        if (c.every((v) => v < 0) || c.every((v) => v >= 0)) continue;
        let s = [0, 0, 0], n = 0;
        for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b) && c[i] < 0 !== c[i | b] < 0) { const t = c[i] / (c[i] - c[i | b]); s[0] += (i & 1) + (b === 1 ? t : 0); s[1] += ((i >> 1) & 1) + (b === 2 ? t : 0); s[2] += (i >> 2) + (b === 4 ? t : 0); n++; }
        let p = at(x + s[0] / n, y + s[1] / n, z + s[2] / n); let g = slope(p); const d = shape(p); p = p.map((v, i) => v - g[i] * d); g = slope(p);
        let open = 1; for (const [step, w] of [[0.08, 1], [0.2, 0.8], [0.42, 0.55]]) open -= w * 0.62 * Math.max(0, 1 - Math.max(0, shade(p.map((v, i) => v + g[i] * step))) / step);
        const a = Math.max(0.3, open);
        V[id(x, y, z)] = pos.length / 3; pos.push(...p); normal.push(...g); color.push(a ** 0.8, a, a ** 0.9);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
        const o = D[id(x, y, z)] < 0;
        if (o !== D[id(x + 1, y, z)] < 0) quad(V[id(x, y - 1, z - 1)], V[id(x, y, z - 1)], V[id(x, y, z)], V[id(x, y - 1, z)], !o);
        if (o !== D[id(x, y + 1, z)] < 0) quad(V[id(x - 1, y, z - 1)], V[id(x - 1, y, z)], V[id(x, y, z)], V[id(x, y, z - 1)], !o);
        if (o !== D[id(x, y, z + 1)] < 0) quad(V[id(x - 1, y - 1, z)], V[id(x, y - 1, z)], V[id(x, y, z)], V[id(x - 1, y, z)], !o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index);
    return g;
}
export { ball, egg, limb, melt, carve, mould };
