// Nod: a baby T-Rex and a very good player. He plays with his face, and does what the player does.
// He is a solid shape in a small 3D scene, but coloured like an anime drawing: flat tones, an ink line around everything.
import * as THREE from 'three';
import { ball, egg, limb, melt, carve, mould } from './toy.mjs';

const both = (f) => [f(-1), f(1)];
/** His proportions, a baby's: a wide low head, eyes below the middle of it, a tiny mouth close under them, a short round body. */
const P = {
    neck: 1, skull: [0, 0.78, -0.1, 1.12, 0.79, 0.92], cheek: [0.5, 0.46, 0.12, 0.52, 0.4, 0.54], snout: [0, 0.42, 0.62, 0.44, 0.26, 0.42], chin: [0, 0.24, 0.48, 0.44, 0.2, 0.46],
    eye: [0.53, 0.74, 0.325, 0.36], mouth: [0.16, 0.34, 2.4, 0.27], nose: [0.075, 0.56], brow: [0.48, 1.25], blush: [0.74, 0.4, 0.17], body: [1, 0.72, 0.98],
};
Object.assign(P, globalThis.NODP);
const NECK = P.neck, three = (a) => [a.slice(0, 3), a.slice(3)];
const CORAL = '#ff8468', BUTTER = '#ffd07a', PINE = '#2f6b66', CREAM = '#fff6e2';

// ---- shapes ----
const headAt = (open) => melt(0.24, egg(...three(P.skull)), melt(0.2, egg(...three(P.snout)), egg([0, P.chin[1] - open * 0.12, P.chin[2]], [P.chin[3], P.chin[4] + open * 0.05, P.chin[5]])), ...both((s) => egg([s * P.cheek[0], P.cheek[1], P.cheek[2]], P.cheek.slice(3))));
const [WIDE, LIP, CURVE, DEEP] = P.mouth, broad = (open) => WIDE * (0.85 + 0.35 * open);
const smile = (x) => LIP + CURVE * x * x;                       // the line of the mouth, corners up
const hole = (open) => (p) => {                                   // an open mouth: flat on top, round below
    const x = Math.abs(p[0]), w = broad(open), u = Math.min(1, x / w), low = smile(p[0]) - DEEP * open * Math.sqrt(1 - u * u);
    return Math.max((x - w) * 0.8, (p[1] - smile(p[0])) * 0.8, (low - p[1]) * 0.6, 0.4 - p[2]);
};
const head = (open) => (open < 0.05 ? headAt(0) : carve(0.06, headAt(open), hole(open)));
const body = melt(0.22,
    egg([0, 0.78, 0.04], [0.74, 0.74, 0.7]), egg([0, 1.34, 0], [0.46, 0.36, 0.42]),
    ...both((s) => egg([s * 0.5, 0.42, 0.12], [0.35, 0.4, 0.42])), ...both((s) => egg([s * 0.5, 0.15, 0.36], [0.25, 0.16, 0.36])),
    limb([0, 0.55, -0.45], [0.5, 0.42, -0.95], 0.42, 0.28), limb([0.5, 0.42, -0.95], [1.12, 0.92, -0.95], 0.27, 0.09));
const arm = (s) => melt(0.05, limb([s * 0.46, 1.12, 0.34], [s * 0.66, 0.98, 0.74], 0.15, 0.13), ball([s * 0.6, 0.97, 0.88], 0.07), ball([s * 0.73, 0.97, 0.86], 0.07));
/** The point on the head straight in front of (x, y). */
const front = (shape, x, y) => { let z = 2; for (let i = 0; i < 90; i++) z -= shape([x, y, z]) * 0.8; return z; };

// ---- colours: airbrushed on, so they are worked out for every pixel and stay soft ----
const gl = (h) => `vec3(${new THREE.Color(h).toArray().map((v) => v.toFixed(4)).join(',')})`, spot = (list) => list.map(([x, y, z, r]) => `spot(p, vec3(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}), ${r.toFixed(3)})`).join(' + ');
const TINT = `float spot(vec3 p, vec3 c, float r) { p.x = abs(p.x); return smoothstep(r, r * .8, distance(p, c)); }`;
const HEAD_SPOTS = [[0.36, 1.48, 0.2, 0.13], [0.14, 1.5, 0.34, 0.07], [0.66, 1.34, 0.04, 0.1], [1.03, 1.02, -0.2, 0.14], [1.06, 0.78, -0.32, 0.09], [0.9, 1.22, -0.34, 0.09]];
const BODY_SPOTS = [[0.79, 0.62, 0.12, 0.1], [0.76, 0.42, 0.24, 0.065], [0.74, 0.82, -0.02, 0.07], [0.6, 1.0, -0.3, 0.1], [0.5, 0.75, -0.6, 0.1]];
const headTint = `
    vec3 c = mix(${gl('#74cf8c')}, ${gl('#a5e59c')}, smoothstep(1.5, .35, p.y) * smoothstep(-.5, .7, p.z));
    shiny = step(1.15, p.y) * step(p.z, .5);
    c = mix(c, ${gl('#4fb274')}, clamp(${spot(HEAD_SPOTS)}, 0., 1.) * .7);
    c = mix(c, ${gl(CREAM)}, smoothstep(.17, .15, p.y) * step(.0, p.z) * .0);
    c = mix(c, ${gl('#ff9fa0')}, .62 * step(.0, p.z) * smoothstep(${P.blush[2]}, .03, length(vec3((abs(p.x) - ${P.blush[0]}) * .8, (p.y - ${P.blush[1]}) * 1.25, 0.))));
    if (uOpen > .05) { float x = abs(p.x), w = ${WIDE.toFixed(3)} * (.85 + .35 * uOpen), u = min(1., x / w), lip = ${LIP.toFixed(3)} + ${CURVE.toFixed(3)} * p.x * p.x, low = lip - ${DEEP.toFixed(3)} * uOpen * sqrt(1. - u * u);
        float d = max(max((x - w) * .8, (p.y - lip) * .8), max((low - p.y) * .6, .2 - p.z)); float in_ = smoothstep(.034, .024, d); c = mix(c, ${gl('#8a2b42')}, in_); plain = in_; }`;
const bodyTint = `
    shiny = 0.;
    vec3 c = mix(${gl('#93dd97')}, ${gl('#74cf8c')}, smoothstep(.1, 1.3, p.y));
    c = mix(c, ${gl('#4fb274')}, clamp(${spot(BODY_SPOTS)}, 0., 1.) * .5);
    c = mix(c, c * vec3(.74, .84, .92), step(1.13, p.y + .1 * p.z));
    c = mix(c, ${gl(CREAM)}, smoothstep(.02, -.03, length(vec2(p.x / .5, (p.y - .7) / .6)) - 1.) * smoothstep(.1, .3, p.z)); plain = 0.; c = mix(c, ${gl('#f2dfb4')}, step(.965, cos((p.y - .1) * 27.)) * step(length(vec2(p.x / .4, (p.y - .7) / .5)), 1.) * step(.3, p.z));`;
const INK = new THREE.Color('#1d4446'), LIGHT = new THREE.Vector3(-0.5, 0.72, 0.62).normalize();
/** Paint in flat tones: light, shade, deep shade, and a hard-edged shine. tint is code that sets c, or just a colour. */
function paint(tint, { open = { value: 0 }, shine = 1, soft = false } = {}) {
    const code = tint.startsWith('#') ? `vec3 c = ${gl(tint)};` : tint;
    return new THREE.ShaderMaterial({
        uniforms: { uOpen: open, uLight: { value: LIGHT } },
        vertexShader: `${soft ? 'attribute vec3 color;' : ''} varying vec3 vAt, vN, vV; varying float vDim;
            void main() { vAt = position; vDim = ${soft ? 'color.g' : '1.'}; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * (normal / vec3(dot(modelMatrix[0].xyz, modelMatrix[0].xyz), dot(modelMatrix[1].xyz, modelMatrix[1].xyz), dot(modelMatrix[2].xyz, modelMatrix[2].xyz))); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uOpen; uniform vec3 uLight; varying vec3 vAt, vN, vV; varying float vDim; ${TINT}
            void main() { vec3 p = vAt; float plain = 0., shiny = 1.; ${code}
                vec3 n = normalize(vN), v = normalize(vV); float l = dot(n, uLight) * .5 + .5; l *= mix(.97, 1., vDim);
                float e = fwidth(l) + .004, lit = smoothstep(.37 - e, .37 + e, l);
                vec3 tone = c * mix(vec3(.74, .85, .90), vec3(1.), lit);
                float s = pow(max(0., dot(n, normalize(uLight + v))), 60.);
                tone = mix(tone, vec3(1.), ${shine.toFixed(2)} * .75 * shiny * smoothstep(.72, .76, s));
                gl_FragColor = vec4(mix(tone, c, plain), 1.); #include <colorspace_fragment>
            }`.replace('#include', '\n#include'),
    });
}
/** The ink line: the same shape a little larger, seen from inside. Thicker below and to the right, as a pen would. */
const inkLine = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uInk: { value: INK }, uWide: { value: 0.0105 } },
    vertexShader: `uniform float uWide; void main() { vec4 at = projectionMatrix * modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); vec2 d = normalize(n.xy + 1e-5); float side = projectionMatrix[1][1] / projectionMatrix[0][0];
        at.xy += d * vec2(1. / side, 1.) * uWide * (.72 + .5 * smoothstep(-.6, 1., dot(d, vec2(.6, -.8)))) * at.w; gl_Position = at; }`,
    fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.);\n#include <colorspace_fragment>\n}`,
});

/** What he sees with: a deep, glossy iris, light at the bottom, with catch-lights. */
function iris() {
    const k = document.createElement('canvas'), S = (k.width = k.height = 512), c = k.getContext('2d'), oval = (x, y, a, b, fill, turn = 0) => { c.beginPath(); c.ellipse(x * S, y * S, a * S, b * S, turn, 0, 7); c.fillStyle = fill; c.fill(); };
    c.fillStyle = '#10282a'; c.fillRect(0, 0, S, S);
    const g = c.createLinearGradient(0, S * 0.45, 0, S * 0.97); g.addColorStop(0, '#10282a'); g.addColorStop(0.5, '#1c6b68'); g.addColorStop(1, '#5fdcb8'); oval(0.5, 0.56, 0.42, 0.4, g);
    oval(0.5, 0.52, 0.31, 0.33, '#0b1d20');
    oval(0.35, 0.31, 0.17, 0.18, '#fff'); oval(0.67, 0.68, 0.095, 0.1, '#fff'); oval(0.61, 0.24, 0.035, 0.037, '#fff');
    const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const OPEN = [0, 0.25, 0.5, 0.75, 1];
function build() {
    const nod = new THREE.Group(), turned = new THREE.Group(), low = new THREE.Group(), top = new THREE.Group(); nod.add(turned); turned.add(low); low.scale.set(...P.body);
    const flat = (color) => new THREE.MeshBasicMaterial({ color }), line = (mesh) => { const o = new THREE.Mesh(mesh.geometry, inkLine); mesh.add(o); return mesh; };
    const add = (to, geometry, material, at, size = [1, 1, 1], turn = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(...at); m.scale.set(...size); m.rotation.set(...turn); to.add(m); return m; };
    const round = new THREE.SphereGeometry(1, 32, 22), open = { value: 0 }, claw = paint(CREAM, { shine: 0 });
    line(add(low, mould(body, [-1.0, -0.1, -1.45], [1.35, 1.85, 1.0], 0.04), paint(bodyTint, { soft: true }), [0, 0, 0]));
    const hands = both((s) => { const g = new THREE.Group(); g.position.set(s * 0.46, 1.12, 0.34); low.add(g); const m = line(add(g, mould(arm(s), [s > 0 ? 0.2 : -0.95, 0.75, 0.05], [s > 0 ? 0.95 : -0.2, 1.4, 1.1], 0.03), paint('#74cf8c', { shine: 0 }), [-s * 0.46, -1.12, -0.34])); for (const i of [-1, 1]) line(add(m, round, claw, [s * 0.665 + i * 0.07, 0.955, 0.94 - i * s * 0.01], [0.042, 0.042, 0.05])); return g; });
    top.position.y = NECK; turned.add(top);
    const once = (shape) => { let made; return () => (made ??= mould(shape, [-1.42, -0.4, -1.2], [1.42, 1.8, 1.5], 0.044)); };
    // The ink line goes round the whole head, not into the mouth.
    const faces = OPEN.map((o) => once(head(o))), around = OPEN.map((o, i) => (i ? once(headAt(o)) : faces[0]));
    const face = line(add(top, faces[0](), paint(headTint, { open, soft: true }), [0, 0, 0]));

    // soft spikes from the forehead to the tail
    const cone = new THREE.LatheGeometry([[0.66, -0.3], [0.62, 0.05], [0.46, 0.4], [0.28, 0.72], [0.14, 0.88], [0, 0.93]].map(([x, y]) => new THREE.Vector2(x, y)), 24), butter = paint(BUTTER, { shine: 0.5 });
    for (const [a, s] of [[0.32, 0.24], [-0.22, 0.32], [-0.78, 0.33], [-1.3, 0.28]]) line(add(top, cone, butter, [0, P.skull[1] + Math.cos(a) * (P.skull[4] + 0.01), P.skull[2] + Math.sin(a) * (P.skull[5] - 0.03)], [s * 0.85, s * 0.85, s], [a, 0, 0]));
    for (const [x, y, z, a, s] of [[0, 1.05, -0.6, -1.2, 0.2], [0.12, 0.88, -0.86, -0.9, 0.19], [0.46, 0.76, -1.06, -0.45, 0.17], [0.76, 0.9, -1.02, -0.3, 0.14]]) line(add(low, cone, butter, [x, y, z], [s * 0.7, s, s], [a, 0, 0]));
    for (const s of [-1, 1]) for (const i of [-1, 0, 1]) line(add(low, round, claw, [s * 0.5 + i * 0.13, 0.09, 0.705 - Math.abs(i) * 0.05], [0.055, 0.06, 0.045]));

    // his scarf
    const wool = paint(CORAL, { shine: 0 }), ring = new THREE.TorusGeometry(0.47, 0.135, 18, 48);
    line(add(low, ring, wool, [0, 1.38, 0.03], [1.08, 1.04, 0.95], [Math.PI / 2 + 0.12, 0, 0])); line(add(low, mould(melt(0.1, limb([-0.2, 1.36, 0.42], [0, 1.1, 0.66], 0.13, 0.05), limb([0.2, 1.36, 0.42], [0, 1.1, 0.66], 0.13, 0.05), ball([0, 1.3, 0.5], 0.16)), [-0.5, 0.9, 0.1], [0.5, 1.6, 0.9], 0.032), wool, [0, 0, 0]));

    // eyes, each on the curve of the head
    const shape = headAt(0), bead = new THREE.SphereGeometry(1, 40, 28); { const p = bead.attributes.position, u = bead.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) * 0.5, 0.5 + p.getY(i) * 0.5); }
    const glass = both(() => new THREE.MeshBasicMaterial({ map: iris() }));
    const pine = flat(INK), facing = (x, y) => { const z = front(shape, x, y), e = 0.02, d = (a, b, c) => shape([x + a, y + b, z + c]) - shape([x - a, y - b, z - c]); return { z, n: new THREE.Vector3(d(e, 0, 0), d(0, e, 0), d(0, 0, e)).normalize() }; };
    // A closed eye is one curved stroke: arched up when he laughs, down when he only blinks.
    const LID = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.6, 0, 0.6, 1].map((x) => new THREE.Vector3(x * 0.2, 0.1 * (1 - x * x) - 0.05, -0.05 * x * x))), 32, 0.024, 8);
    const eyes = both((s) => {
        const x = s * P.eye[0], y = P.eye[1], { z, n } = facing(x, y), g = new THREE.Group(); g.position.set(x, y, z).addScaledVector(n, -0.045); g.lookAt(g.position.clone().add(n)); top.add(g);
        const wide = new THREE.Group(), lid = new THREE.Mesh(LID, pine); g.add(wide, lid); g.userData = { wide, lid }; lid.position.z = 0.075;
        add(wide, bead, pine, [0, 0, -0.02], [P.eye[2], P.eye[3], 0.1]); add(wide, bead, glass[s < 0 ? 0 : 1], [0, 0, 0], [P.eye[2] * 0.93, P.eye[3] * 0.94, 0.13]); return g;
    });
    const pill = new THREE.CapsuleGeometry(0.03, 0.075, 8, 20);
    const brows = both((s) => { const x = s * P.brow[0], g = new THREE.Group(); g.userData = { x, s }; add(g, pill, pine, [0, 0, 0], [1, 1, 0.75], [0, 0, Math.PI / 2 + s * 0.12]); top.add(g); return g; });
    for (const s of [-1, 1]) { const x = s * P.nose[0], y = P.nose[1]; add(top, round, pine, [x, y, front(shape, x, y) - 0.012], [0.02, 0.028, 0.02], [0, 0, s * 0.45]); }

    // the closed smile, a line laid on the snout, and small blunt teeth
    const pts = []; for (let i = -18; i <= 18; i++) { const x = (i / 18) * WIDE, y = smile(x); pts.push(new THREE.Vector3(x, y, front(shape, x, y) - 0.003)); }
    const lips = add(top, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.015, 8), pine, [0, 0, 0]); for (const s of [-1, 1]) { const at = (x, y) => new THREE.Vector3(s * x, y, front(shape, s * x, y) - 0.003), y = smile(WIDE); add(lips, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(WIDE - 0.025, y + 0.035), at(WIDE + 0.012, y + 0.01), at(WIDE + 0.02, y - 0.03)]), 16, 0.015, 8), pine, [0, 0, 0]); }
    const teeth = new THREE.Group(); top.add(teeth);
    const pout = add(top, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((u) => { const x = u * 0.11, y = LIP - 0.05 * u * u; return new THREE.Vector3(x, y, front(shape, x, y) - 0.003); })), 24, 0.017, 8), pine, [0, 0, 0]);
    for (const x of [-WIDE * 0.62, WIDE * 0.62]) { const y = smile(x) - 0.016; add(teeth, round, flat('#fffdf6'), [x, y, front(shape, x, y) - 0.012], [0.03, 0.038, 0.025]); }
    const throat = add(top, round, flat('#8a2b42'), [0, LIP - 0.12, P.snout[2] - 0.1], [0.36, 0.22, 0.24]);
    const tongue = add(top, round, flat('#ff8d97'), [0, 0, 0]);

    /** brows b and mouth m 0..1, turn t and nod n -1..1 (right and down +), shut 0..1 for a blink, sway: seconds. */
    nod.pose = ({ b = 0, m = 0, t = 0, n = 0, shut = 0, sway = 0, reach = 0, puff = 0, roll = 0, glad = 0, spin = 0, cross = 0, fly = -1, heart = 0 }) => {
        const i = Math.round(Math.min(1, m) * (OPEN.length - 1)), o = OPEN[i], bob = Math.sin(sway * 1.7), nosy = Math.max(0, Math.sin(sway * 0.45)) ** 6;   // breathing, and a head tilted at you now and then
        face.geometry = faces[i](); face.children[0].geometry = around[i](); open.value = o; const sulk = puff > 0.4; lips.visible = i === 0 && !sulk; teeth.visible = !sulk; pout.visible = sulk;
        glass.forEach((g, k) => g.map.offset.set((k ? 1 : -1) * 0.13 * cross, 0.1 * cross));
        top.rotation.set(n * 0.36 + bob * 0.014, t * 0.8, -t * 0.08 + roll * 0.12 + nosy * 0.16); low.scale.set(P.body[0] * (1 + bob * 0.008), P.body[1] * (1 + bob * 0.014), P.body[2]); top.scale.set(1 + puff * 0.13, 1 - puff * 0.05, 1); turned.rotation.set(0, t * 0.14 + spin * Math.PI * 2 + Math.sin(sway * 3.1) * 0.03, -roll * 0.05); flutter(fly, sway); draw(heart, sway); dots.visible = !!nod.dotted; top.position.y = NECK + b * 0.03 + bob * 0.01;
        for (const h of hands) h.rotation.set(-0.1 + Math.sin(sway * 5) * 0.07 * reach, 0, 0);
        for (const e of eyes) { const { wide, lid } = e.userData; wide.visible = shut < 0.5; lid.visible = !wide.visible; lid.scale.y = glad ? 1.3 : -0.7; const up = Math.max(0, b); e.scale.set(1 + up * 0.06, (1 + up * 0.13) * (1 - 0.94 * Math.min(shut, 0.4) - (shut < 0.5 ? 0.2 * puff : 0)), 1); if (lid.visible) e.scale.set(1, 1, 1); }
        for (const g of brows) { const { x, s } = g.userData, y = P.brow[1] + b * 0.12; g.position.set(x, y, front(shape, x, y) + 0.002); g.rotation.set(-0.75 - b * 0.25, s * 0.42, s * (0.5 * puff - 0.22)); }
        tongue.visible = throat.visible = i > 0; tongue.position.set(0, smile(0) - DEEP * o + 0.05, P.snout[2] + 0.2); tongue.scale.set(broad(o) * 0.72, 0.04 + 0.07 * o, 0.26);
    };
    // A butterfly that comes by and sits down on his nose.
    const visitor = new THREE.Group(), wingAt = (() => { const w = new THREE.Shape(); w.moveTo(0, 0); w.bezierCurveTo(0.05, 0.22, 0.3, 0.3, 0.3, 0.12); w.bezierCurveTo(0.3, 0.02, 0.16, 0, 0.12, -0.02); w.bezierCurveTo(0.24, -0.06, 0.2, -0.2, 0.1, -0.17); w.bezierCurveTo(0.03, -0.14, 0.01, -0.06, 0, 0); return new THREE.ShapeGeometry(w, 16); })();
    const wings = both((s) => { const g = new THREE.Group(); const back = new THREE.Mesh(wingAt, new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })), fore = new THREE.Mesh(wingAt, new THREE.MeshBasicMaterial({ color: '#7fa8ff', side: THREE.DoubleSide })), spot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), new THREE.MeshBasicMaterial({ color: '#fff6e2', side: THREE.DoubleSide })); back.scale.setScalar(1.16); back.position.set(-0.012, 0, 0); fore.position.z = 0.006; spot.position.set(0.19, 0.13, 0.012); g.add(back, fore, spot); g.scale.x = s; visitor.add(g); return g; });
    add(visitor, pill, pine, [0, 0.0, 0.01], [0.6, 1.5, 0.6]); visitor.scale.setScalar(1.25); top.add(visitor);
    const seat = [0, P.nose[1] + 0.12, front(headAt(0), 0, P.nose[1] + 0.08) + 0.06];
    /** at: below 0 nowhere, then 0..1 from far away to his nose and off again. */
    const flutter = (at, now) => {
        visitor.visible = at >= 0; if (at < 0) return;
        const come = Math.min(1, at / 0.35), leave = Math.max(0, (at - 0.78) / 0.22), away = (1 - come) * (1 - come) + leave * leave, side = leave ? -1 : 1, flap = away > 0.01 ? Math.sin(now * 26) : Math.sin(now * 5);
        visitor.position.set(seat[0] + side * away * 1.5, seat[1] + away * 0.9 + Math.sin(at * 40) * 0.12 * Math.min(1, away * 4), seat[2] + away * 0.4);
        wings.forEach((g, k) => { g.rotation.y = (k ? -1 : 1) * (0.45 + 0.5 * flap); });
    };
    // A heart he draws in the air for you: a line that grows, not quite steady.
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const u = (i / 39) * Math.PI * 2, wob = 1 + 0.035 * Math.sin(i * 1.9); return new THREE.Vector3(16 * Math.sin(u) ** 3 * wob, (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) * wob, 0).multiplyScalar(0.026); }));
    const gift = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.036, 8), flat('#f0596b')); nod.add(gift);
    const strokes = gift.geometry.index.count;
    /** much: 0 none, up to 1 drawn whole, up to 2 floating off and shrinking; below 0 the small one. */
    const draw = (much, now) => {
        gift.visible = much !== 0; if (!much) return;
        const m = Math.abs(much), off = Math.max(0, m - 1); gift.geometry.setDrawRange(0, Math.floor((strokes / 48) * Math.min(1, m)) * 48);
        gift.position.set(1.55, 2.62 + off * 0.3, 0.5); gift.scale.setScalar((much < 0 ? 0.55 : 1) * (1 - off * 0.8)); gift.rotation.set(-0.1, 0.48, Math.sin(now * 3) * 0.08);
    };
    // What the camera software sees in a face: points. Shown on him on the page that explains it.
    const seen = []; for (let i = 0, k = 0; k < 478 && i < 4000; i++) { const x = ((i * 0.7548777) % 1) * 1.7 - 0.85, y = ((i * 0.5698403) % 1) * 1.5 + 0.12, z = front(shape, x, y); if (z > 0.15 && Math.hypot(x / 0.86, (y - 0.85) / 0.78) < 1) { seen.push(x, y, z + 0.03); k++; } }
    const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seen, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 0.05 })); top.add(dots);
    /** What a ray hits: his nose, his belly, some other part of him, or nothing. */
    nod.hit = (ray) => {
        const h = ray.intersectObject(turned, true).find((x) => x.object.isMesh && x.object.material !== inkLine); if (!h) return '';
        const on = top.worldToLocal(h.point.clone()); let o = h.object; while (o && o !== top) o = o.parent;
        if (o) return Math.abs(on.x) < 0.5 && on.y > 0.25 && on.y < 0.82 && on.z > 0.6 ? 'nose' : 'head';
        const p = low.worldToLocal(h.point.clone()); return p.z > 0.2 && p.y > 0.25 && p.y < 1.3 && Math.abs(p.x) < 0.6 ? 'belly' : 'body';
    };
    nod.hold = (thing) => low.add(thing);
    nod.warm = () => [...faces, ...around].forEach((f) => f());
    return nod;
}

/** The gamepad in his hands. */
function gamepad() {
    const g = new THREE.Group(), shell = melt(0.14, egg([0, 0, 0], [0.4, 0.13, 0.22]), ...both((s) => limb([s * 0.33, 0, 0.02], [s * 0.4, -0.02, 0.2], 0.14, 0.11)));
    const m = new THREE.Mesh(mould(shell, [-0.7, -0.25, -0.35], [0.7, 0.25, 0.45], 0.03), paint('#fffaf0', { shine: 0.4 })); m.add(new THREE.Mesh(m.geometry, inkLine)); g.add(m);
    const dot = new THREE.SphereGeometry(1, 20, 14), put = (c, x, z, s) => { const d = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: c })); d.position.set(x, 0.12, z); d.scale.set(...s); g.add(d); };
    put(PINE, -0.22, 0.02, [0.1, 0.035, 0.034]); put(PINE, -0.22, 0.02, [0.034, 0.035, 0.1]); put(CORAL, 0.17, 0.07, [0.045, 0.035, 0.045]); put(BUTTER, 0.28, -0.03, [0.045, 0.035, 0.045]);
    return g;
}

/** The cup he has just won. */
function trophy() {
    const g = new THREE.Group(), gold = paint(BUTTER, { shine: 0.9 }), line = (geometry, material, at = [0, 0, 0], turn = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(...at); m.rotation.set(...turn); m.add(new THREE.Mesh(geometry, inkLine)); g.add(m); };
    line(new THREE.LatheGeometry([[0, 0.16], [0.09, 0.18], [0.07, 0.32], [0.2, 0.42], [0.3, 0.6], [0.33, 0.86], [0.28, 0.87], [0.22, 0.62], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x, y)), 40), gold);
    line(new THREE.CylinderGeometry(0.2, 0.24, 0.18, 32), paint(PINE, { shine: 0.3 }), [0, 0.09, 0]);
    for (const s of [-1, 1]) line(new THREE.TorusGeometry(0.13, 0.035, 12, 28), gold, [s * 0.35, 0.66, 0]);
    return g;
}

/** The round table he stands on, with his shadow painted on it. */
function tabletop() {
    const g = new THREE.Group(), R = 1.95, edge = [[0, 0], [R - 0.06, 0], [R, -0.05], [R, -0.2], [R - 0.06, -0.26], [0, -0.26]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
    const m = new THREE.Mesh(new THREE.LatheGeometry(edge, 72), paint(`vec3 c = ${gl('#ffc98f')}; c = mix(c, ${gl('#f5ba82')}, step(.0, sin(p.x * 7. + sin(p.z * 1.7) * 1.2) - .985)); c = mix(c, ${gl('#d98f62')}, max(smoothstep(1.02, .99, length(vec2((p.x - .22) / 1.12, (p.z + .1) / .82))), smoothstep(1.02, .98, length(vec2((p.x + 1.32) / .42, (p.z + .02) / .27)))) * step(-.02, p.y));`, { shine: 0 }));
    m.add(new THREE.Mesh(m.geometry, inkLine)); g.add(m); return g;
}

function stage(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    return { renderer, scene: new THREE.Scene() };
}

const STILL = { b: 0, m: 0, t: 0, n: 0 };
/** What each movement looks like on him. */
const SHOW = { brows: { b: 1 }, mouth: { m: 1 }, left: { t: -1 }, right: { t: 1 }, up: { n: -1 }, down: { n: 1 }, lipsL: { m: 0.25 }, lipsR: { m: 0.25 }, tiltL: { t: -0.6 }, tiltR: { t: 0.6 }, browL: { b: 1 }, browR: { b: 1 }, 'open-left': { m: 1, t: -1 }, 'open-right': { m: 1, t: 1 }, 'open-up': { m: 1, n: -1 }, 'open-down': { m: 1, n: 1 } };
const VIEWS = { whole: { from: [0, 2.8, 9.6], to: [0.0, 1.16, 0], turn: -0.3, lean: 0.1 }, head: { from: [0, 2.1, 7.0], to: [0, 1.82, 0], turn: -0.28, lean: 0 } };

// What he does when he is clicked: seconds, and his pose at each share of that time.
const wave = (k, n) => Math.sin(k * Math.PI * 2 * n), hill = (k) => Math.sin(Math.min(1, k) * Math.PI);
const REACT = {
    butterfly: [4.2, (k) => { const on = k > 0.33 && k < 0.78; return { fly: k, cross: on ? 1 : 0, m: k < 0.33 ? 0.25 : on ? 0 : 0.5, b: k < 0.33 ? 0.6 : on ? 0.35 : 0.8, t: k < 0.33 ? 0.4 * (1 - k / 0.33) : k > 0.8 ? -0.6 : 0.3, n: k > 0.8 ? -0.6 : 0, shut: 0 }; }],
    heart: [3.4, (k) => { const up = Math.min(1, k / 0.45); return { m: 0.5 * hill(up), b: 0.5, roll: 0.7 * wave(up, 3) * hill(up), glad: 1, shut: k < 0.45 ? 1 : 0, t: 0.45, reach: 3, heart: k < 0.2 ? 0 : k < 0.65 ? (k - 0.2) / 0.45 : k < 0.75 ? 1 : 1 + (k - 0.75) * 4 }; }],
    sneeze: [2, (k) => (k < 0.4 ? { n: -1 * (k / 0.4), m: 0.5 * (k / 0.4), b: k / 0.4, shut: k > 0.18 ? 1 : 0 } : { n: 1.1 * (1 - (k - 0.4) / 0.6), m: k < 0.52 ? 1 : 0.5, shut: k < 0.6 ? 1 : 0, glad: 0, spin: 1 - (1 - Math.min(1, (k - 0.4) / 0.5)) ** 2 })],
    twirl: [1.7, (k) => ({ m: 0.5, b: 0.6, glad: 1, shut: 1, roll: wave(k, 2), spin: -(k * k * (3 - 2 * k)), reach: 3 })],
    puff: [3.6, (k) => { if (k > 0.55) return { m: 0.5, glad: 1, shut: k < 0.8 ? 1 : 0, t: 0.45, heart: -Math.min(2, (k - 0.55) * 4.4) }; const h = Math.min(1, k * 10, (0.55 - k) * 10); return { m: 0, puff: h, b: -0.75 * h, t: 0.55 * h, n: -0.15 * h, shut: 0 }; }],
};
/** Where he is touched: what may happen, never the same twice running. */
const TOUCH = { head: ['butterfly', 'twirl'], nose: ['sneeze', 'butterfly'], belly: ['heart', 'twirl'], body: ['twirl', 'heart'] };

/** The one live Nod. He moves from place to place on the page, because one 3D picture is enough for a busy computer. */
class Nod {
    constructor() {
        this.canvas = document.createElement('canvas'); this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', 'Nod the T-Rex');
        Object.assign(this, stage(this.canvas), { now: { ...STILL }, want: { ...STILL }, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 50), last: '', blink: 2 });
        this.nod = build(); this.scene.add(this.nod);
        this.cup = trophy(); this.cup.position.set(-1.45, 0, 0.0); this.cup.rotation.y = 0.35; this.table = tabletop(); this.scene.add(this.cup, this.table);
        this.pad = gamepad(); this.pad.scale.setScalar(1.22); this.pad.position.set(0, 0.9, 1.08); this.pad.rotation.x = 0.95; this.nod.hold(this.pad);
        setTimeout(() => this.nod.warm(), 300);
    }
    /** Into this element, seen whole or only the head. */
    into(host, view = 'head') {
        const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
        const place = `${view} ${w} ${h}`; if (this.canvas.parentNode === host && this.place === place) return;
        host.replaceChildren(this.canvas); this.place = place; this.view = VIEWS[view]; this.last = '';
        this.renderer.setPixelRatio(Math.min(2, devicePixelRatio)); this.renderer.setSize(w, h);
        const { from, to } = this.view; this.camera.aspect = w / h; this.camera.fov = w < h ? 24 * Math.min(1.7, h / w) : 24; this.camera.position.set(...from); this.camera.lookAt(...to); this.camera.updateProjectionMatrix();
        this.pad.visible = this.cup.visible = this.table.visible = view === 'whole';
    }
    /** The mouse is there (page pixels): he looks that way, a little. */
    look(x, y) {
        const r = this.canvas.getBoundingClientRect(); if (!r.width) return;
        const near = (v) => Math.max(-1, Math.min(1, v));
        this.to({ m: 0.5, t: 0.55 * near((x - r.left - r.width / 2) / (r.width * 0.9)) + 0.1, n: 0.6 * near((y - r.top - r.height * 0.42) / (r.height * 0.8)) });
    }
    /** Clicked there. Again and again: he has had enough, and then forgives you. */
    poke(x, y) {
        const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
        const what = this.nod.hit(ray), now = performance.now() / 1000; if (!what) return;
        this.pokes = [...(this.pokes || []).filter((t) => now - t < 3.5), now];
        const how = this.pokes.length >= 5 ? 'puff' : TOUCH[what].find((x) => x !== this.did);
        if (this.act && (how !== 'puff' || this.act.how === 'puff')) return;
        if (how === 'puff') this.pokes = [];
        this.did = how;
        this.act = { how, from: now };
    }
    to(p = {}) { this.want = { ...STILL, ...p }; }
    /** From a Pad's levels: 0 at rest, 1 for a full movement. */
    mirror(l = {}) {
        const soft = (x) => { x = Math.min(1, x || 0); return x < 0.12 ? 0 : x; };   // a resting face is a resting Nod
        this.to({ b: soft(l.brows), m: soft(l.mouth), t: soft(l.right) - soft(l.left), n: soft(l.down) - soft(l.up) });
    }
    /** One step towards where he should be. quiet: draw only when his face changes, for beside a game. */
    step(share = 0.4, quiet = false) {
        if (!this.view) return;
        const at = performance.now() / 1000, pose = {};
        for (const k in this.now) { this.now[k] += (this.want[k] - this.now[k]) * share; pose[k] = Math.round(this.now[k] * 24) / 24; }
        if (at > this.blink + 0.24) this.blink = at + 2.5 + Math.random() * 3;
        pose.dots = this.nod.dotted = !!this.dotted; pose.reach = quiet ? 0 : 1; pose.shut = at > this.blink ? 1 : 0; pose.sway = quiet ? 0 : Math.round(at * 12) / 12;
        if (this.act) { const [long, how] = REACT[this.act.how], k = (at - this.act.from) / long; if (k >= 1) this.act = null; else Object.assign(pose, how(k)); }
        const key = JSON.stringify(pose); if (key === this.last) return;
        this.last = key; this.nod.pose(pose); this.nod.rotation.set(this.view.lean, this.view.turn, 0, 'YXZ'); this.nod.position.y = this.view.lean * 0.75; this.renderer.render(this.scene, this.camera);
    }
}
export { Nod, SHOW };
