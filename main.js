'use strict'
const $ = id => document.getElementById(id)
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const tr = (a, b) => root.lang === 'tr' ? a : b
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = t => t * t * (3 - 2 * t)
const picked = name => document.querySelector(`[name=${name}]:checked`).value

/* ---------- a small WebGL2 renderer: bevelled prisms, one shadow map, studio light ----------
   World: the laptop lies upside down on the mat, x right, y towards the viewer, z up. */

const canvas = $('masa'), gl = canvas.getContext('webgl2', { antialias: true })
let W = 0, H = 0, dpr = 1, sheets = false, cam, mat = { mat: [1, .5, .6], line: [1, .7, .8] }
// room for the buttons above the machine, px
const TOP = 52
const FOV = Math.tan(13 * Math.PI / 180)
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec3 m;
uniform mat4 V, L, M; out vec3 P, N, C, K; out vec2 U; out vec4 S;
void main() { vec4 w = M * vec4(p, 1); P = w.xyz; N = mat3(M) * n; C = c; K = m; U = p.xy; S = L * w; gl_Position = V * w; }`
// K: metalness, roughness, decal (0 none, 1 parts, 1.4 board, 2 cover, 3 mat, 4 glow)
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 P, N, C, K; in vec2 U; in vec4 S; out vec4 o;
uniform sampler2D ic, ka, ya, bo; uniform sampler2DShadow sh; uniform vec3 eye, mc, ml; uniform float lab, vid, dim, tar;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float box(vec3 r, vec3 d, vec3 u, vec2 s, float b) { float k = dot(r, d); if (k <= 0.) return 0.; vec3 v = cross(d, u); vec2 q = abs(vec2(dot(r, v), dot(r, u)) / k) - s; return (1. - smoothstep(-b, b, q.x)) * (1. - smoothstep(-b, b, q.y)); }
vec3 env(vec3 r, float a) {
  vec3 g = mix(lin(mc) * .5, vec3(.2, .19, .24), smoothstep(-.25 - a, .3 + a, r.z));
  float b = .06 + a * .9;
  g += vec3(1.25, 1.2, 1.15) * box(r, normalize(vec3(-.5, -.75, .8)), normalize(vec3(.5, .75, 1.02)), vec2(.75, .34), b) / (1. + a);
  g += vec3(.6, .65, .85) * box(r, normalize(vec3(.95, -.1, .5)), vec3(0, 1, 0), vec2(.12, .9), b) / (1. + a);
  return g;
}
float shade() {
  vec3 q = S.xyz * .5 + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return 1.;
  float s = 0.; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) s += texture(sh, vec3(q.xy + vec2(i, j) * .00085, q.z - .0012));
  return s / 25.;
}
void main() {
  if (K.z > 4.5) { if (P.x > tar) discard; o = texture(ya, U / vec2(36, 25)); return; }
  if (K.z > 3.5) { o = vec4(C * K.x, K.x) ; return; }
  if (P.x < tar) {
    if (K.z < 2.5) discard;
    vec2 q = abs(U - vec2(18, 11.2)) - vec2(20.5, 15.6);
    if (max(q.x, q.y) < 0.) { o = vec4(vec3(.95, .97, 1.) * mix(.82, 1., dim), 1); return; }
  }
  vec3 n = normalize(N), v = normalize(eye - P), c = C; float me = K.x, ro = K.y;
  vec4 d = vec4(0);
  if (K.z > .5 && n.z > .5) {
    if (K.z < 1.2) d = texture(ic, U / vec2(36, 25));
    else if (K.z < 1.5) d = texture(bo, U / vec2(36, 25));
    else if (K.z < 2.5) d = texture(ka, U / vec2(36, 25));
    else {
      vec2 g = abs(fract(U / 4. - .5) - .5) * 4., w = fwidth(U); vec2 l = 1. - smoothstep(vec2(.02), vec2(.02) + w * 1.3, g);
      c = mix(mc, ml, max(l.x, l.y) * .9);
      vec2 u = (U - vec2(-1, 27)) / vec2(40, 8); if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) d = texture(ya, u) * lab;
    }
  }
  c = c * (1. - d.a) + d.rgb; me *= 1. - d.a; ro = mix(ro, .72, d.a); c = lin(c); if (K.z > 2.5) c *= vec3(.62, .82, 1.02);
  if (vid > .5) { c = mix(c, vec3(1., .62, .12), .85); }
  vec3 l = normalize(vec3(-.42, -.5, 1.)), h = normalize(l + v);
  float nl = max(dot(n, l), 0.), nv = max(dot(n, v), .02), nh = max(dot(n, h), 0.), a = max(ro * ro, .02), a2 = a * a;
  float t = nh * nh * (a2 - 1.) + 1., D = a2 / (3.1416 * t * t), k = a * .5, G = .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
  vec3 f0 = mix(vec3(.04), c, me), F = f0 + (1. - f0) * pow(1. - max(dot(h, v), 0.), 5.);
  float s = shade();
  // the case is a tub: less sky reaches the bottom of it
  float in_ = step(.7, P.x) * step(P.x, 35.3) * step(.7, P.y) * step(P.y, 24.3), ao = mix(1., mix(.42, 1., smoothstep(-.1, 1.7, P.z)), in_ * step(-.1, P.z));
  if (K.z > 2.5) { vec2 e = max(max(vec2(0) - P.xy, P.xy - vec2(36, 25)), 0.); ao = mix(.35, 1., smoothstep(-.4, 3.2, length(e))); }
  vec3 dif = c * (1. - me), amb = mix(lin(mc) * .55, vec3(.4, .385, .42), n.z * .5 + .5);
  vec3 r = reflect(-v, n), Fe = f0 + (max(vec3(1. - ro), f0) - f0) * pow(1. - nv, 5.);
  vec3 x = dif * amb * ao + env(r, ro) * Fe * ao * mix(.55, 1., s) + (dif / 3.1416 + min(D * G, 8.) * F) * nl * s * vec3(2.35, 2.2, 2.1);
  x *= dim; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14);
  o = vec4(pow(clamp(x, 0., 1.), vec3(1. / 2.2)), 1);
}`
// X-ray pass: every surface multiplies the light behind it; steep surfaces are "thicker", so outlines darken
const XS = `#version 300 es
precision highp float;
in vec3 P, N, C, K; in vec2 U; in vec4 S; out vec4 o; uniform vec3 eye; uniform float tar, ince;
void main() {
  if (P.x > tar) discard;
  float k = 1. / max(abs(dot(normalize(N), normalize(eye - P))), .16);
  vec3 a = K.x > .6 ? vec3(.30, .17, .045) : C.g > C.r * 1.4 ? vec3(.17, .05, .15) : vec3(.02, .085, .19);
  if (ince > 0.) a = vec3(.012, .04, .075) * ince;
  o = vec4(exp(-a * k), 1);
}`
let prog, dprog, xprog, U = {}, vao, vbo, fvao, fvbo, shTex, shFbo
const SH = 2048
function program(vs, fs) {
  const p = gl.createProgram()
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h) }
  gl.linkProgram(p)
  return p
}

/* geometry: every mesh is a range of one buffer, 12 floats per vertex */
const verts = [], MESH = {}
const v3 = (p, n, m) => verts.push(...p, ...n, ...m.c, m.m, m.r, m.d || 0)
const tri = (a, b, c, na, nb, nc, m) => { v3(a, na, m); v3(b, nb, m); v3(c, nc, m) }
const quad = (a, b, c, d, na, nb, m) => { tri(a, b, c, na, nb, nb, m); tri(a, c, d, na, nb, na, m) }
function mesh(name, build) { const s = verts.length / 12; build(); MESH[name] = [s, verts.length / 12 - s] }
function rect(x0, y0, x1, y1, r = 0, n = 6) {
  if (!r) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  const out = []
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) { const t = (a + 90 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]) }
  return out
}
const disc = (x, y, r, n = 40) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 6.2832), y + r * Math.sin(i / n * 6.2832)])
// vertex normals and mitred inset of a convex polygon
function edges(poly) {
  const N = poly.length, en = poly.map((p, i) => { const q = poly[(i + 1) % N], x = q[1] - p[1], y = p[0] - q[0], l = Math.hypot(x, y) || 1; return [x / l, y / l] })
  return poly.map((p, i) => { const a = en[(i + N - 1) % N], b = en[i], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1, k = 1 / Math.max(.35, (x * a[0] + y * a[1]) / l); return { e: b, n: [x / l, y / l], k, soft: a[0] * b[0] + a[1] * b[1] > .8 } })
}
// flip: seen from within; hollow: no lid
function prism(poly, z0, z1, m, b = .06, flip, hollow = flip) {
  const E = edges(poly), N = poly.length, s = flip ? -1 : 1, cx = poly.reduce((t, p) => t + p[0], 0) / N, cy = poly.reduce((t, p) => t + p[1], 0) / N
  const top = poly.map((p, i) => [p[0] - E[i].n[0] * E[i].k * b, p[1] - E[i].n[1] * E[i].k * b])
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, p = poly[i], q = poly[j], na = E[i].soft ? E[i].n : E[i].e, nb = E[j].soft ? E[j].n : E[i].e
    const f = n => [n[0] * s, n[1] * s, 0], g = n => [n[0] * .7071, n[1] * .7071, .7071]
    const md = { ...m, d: 0 }
    quad([...p, z0], [...q, z0], [...q, z1 - b], [...p, z1 - b], f(na), f(nb), md)
    if (hollow) continue
    if (b) quad([...p, z1 - b], [...q, z1 - b], [...top[j], z1], [...top[i], z1], g(na), g(nb), md)
    tri([cx, cy, z1], [...top[i], z1], [...top[j], z1], [0, 0, 1], [0, 0, 1], [0, 0, 1], m)
  }
}
const box = (x0, y0, x1, y1, z0, z1, m, b, r) => prism(rect(x0, y0, x1, y1, r), z0, z1, m, b)
const cyl = (x, y, r, z0, z1, m, b = .06, n) => prism(disc(x, y, r, n), z0, z1, m, b)
// round tube through points [x, y, z]; flat squashes it like a pressed heat pipe
function tube(points, r, m, flat = 1) {
  const P = [], n = points.length
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]]
    P.push(b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)))
  }
  P.push(points[n - 1])
  const ring = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1
    return Array.from({ length: 13 }, (_, k) => { const t = k / 12 * 6.2832, c = Math.cos(t), s = Math.sin(t); return [[p[0] - y / l * c * r, p[1] + x / l * c * r, p[2] + s * r * flat], [-y / l * c, x / l * c, s]] }) })
  for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < 12; k++) {
    const [a, b, c, d] = [ring[i][k], ring[i + 1][k], ring[i + 1][k + 1], ring[i][k + 1]]
    tri(a[0], b[0], c[0], a[1], b[1], c[1], m); tri(a[0], c[0], d[0], a[1], c[1], d[1], m)
  }
}

/* ---------- the machine ---------- */

const mt = (c, m, r, d) => ({ c: hex(c), m, r, d })
const Q = {
  cover: mt('#6b6780', .85, .36, 2), shell: mt('#5a566c', .85, .38), body: mt('#2a2733', .3, .5), floor: mt('#2b2836', .5, .55), pcb: mt('#0f6b55', .1, .38, 1.4), pcb2: mt('#0c4a3d', .1, .4), chip: mt('#1a1920', .1, .32, 1), chip0: mt('#17161c', .1, .35),
  copper: mt('#f09a5c', 1, .26), gold: mt('#ffce62', 1, .28), steel: mt('#d6d4de', 1, .24, 1), steel0: mt('#dcdae4', 1, .25), dark: mt('#0e0d12', .2, .4), rubber: mt('#1b1a20', 0, .8), fan: mt('#4d4a5c', .1, .36), cell: mt('#24222b', .1, .42, 1), wire: mt('#f3efe8', 0, .4), blk: mt('#101014', 0, .4), glass: mt('#3a0710', .2, .08), cap: mt('#3b63c9', .6, .3)
}
const C = { chip: '#1d1b24', gold: '#f3c14b', paper: '#f6f9ff', ink: '#0d1b3e', hot: '#ff5a1f', green: '#36d19c' }
const OUTER = rect(0, 0, 36, 25, 1.4), INNER = rect(.8, .8, 35.2, 24.2, .8)
const SPARE = ['Citation Graph', 'Me-Tor', 'The Last Garage', 'GF(2^m)', 'omarchy-suse']
// [hole x, hole y, x on the mat, y on the mat]; the first six carry a project
const SCREWS = [[13, 1.7], [23, 1.7], [18, 10.5], [7, 12.5], [29, 12.5], [13, 23.3], [23, 23.3], [1.8, 1.8], [34.2, 1.8], [1.8, 23.2], [34.2, 23.2]].map(([x, y], i) => i < 5 ? [x, y, 4 + i * 7, 28.8] : [x, y, 3 + (i - 5) * 6, 32.6])
const MAT_Z = -1.9, FAN = [5.7, 5.7], LIDAR = [30.3, 5.7]
const PARTS = { wifi: [19.5, 10.1, 22.2, 13.2], disk: [24.4, 10.3, 33.4, 12.8], islemci: [11.9, 3, 16.1, 6.6], gpu: [18.8, 2.7, 23.6, 7], lidar: [27.4, 2.8, 33.2, 8.6], depo: [2.6, 10.3, 10.5, 12.8], batarya: [4.6, 15, 31.4, 23.6], bellek: [11.3, 9.9, 18.6, 13.4], vidalar: [0, 27.4, 36, 33.6] }
const LIFT = { wifi: 5.4, disk: 4.4, islemci: 3, gpu: 3, lidar: 3.6, depo: 4.4, batarya: 2.4, bellek: 5.4, boru: 10, fan: 3.6 }

function build() {
  mesh('mat', () => quad([-140, -140, MAT_Z], [180, -140, MAT_Z], [180, 170, MAT_Z], [-140, 170, MAT_Z], [0, 0, 1], [0, 0, 1], mt('#ffffff', 0, .75, 3)))
  // notes pinned over the X-ray, one flat sheet
  mesh('notlar', () => quad([0, 0, 2.6], [36, 0, 2.6], [36, 25, 2.6], [0, 25, 2.6], [0, 0, 1], [0, 0, 1], mt('#ffffff', 0, 1, 5)))
  mesh('kasa', () => {
    prism(rect(.5, .5, 35.5, 24.5, 1.4), MAT_Z + .35, -.5, Q.body, .1)
    for (const [x, y] of [[4, 3], [32, 3], [4, 22], [32, 22]]) cyl(x, y, 1, MAT_Z, MAT_Z + .4, Q.rubber)
    prism(OUTER, -.6, 1.5, Q.shell, 0, false, true); prism(INNER, 0, 1.6, Q.body, 0, true)
  })
  // the tub: rim between the two outlines, then the floor
  mesh('kenar', () => {
    const o = OUTER, i = INNER, up = [0, 0, 1], N = o.length
    for (let k = 0; k < N; k++) { const j = (k + 1) % N; quad([...o[k], 1.5], [...o[j], 1.5], [...i[j], 1.6], [...i[k], 1.6], up, up, Q.shell) }
    const c = [18, 12.5, 0]; for (let k = 0; k < N; k++) tri(c, [...i[k], 0], [...i[(k + 1) % N], 0], up, up, up, Q.floor)
    for (const [x, y] of [[1.8, 1.8], [34.2, 1.8], [1.8, 23.2], [34.2, 23.2]]) { cyl(x, y, .62, 0, 1.45, Q.shell); cyl(x, y, .36, 1.4, 1.5, Q.gold, .02) }
    for (let x = 3; x < 34; x += 3.1) box(x, 14.25, x + .12, 14.85, 0, .5, Q.body, .02)
  })
  mesh('kart', () => {
    box(10.2, 1.5, 25.8, 9.8, 0, .3, Q.pcb, .03); box(1.7, 9.7, 34.3, 13.8, 0, .301, Q.pcb, .03)
    for (const [x, y] of [[10.7, 2], [25.3, 2], [2.2, 13.3], [33.8, 13.3], [25.3, 9.2], [10.7, 9.2]]) { cyl(x, y, .3, .3, .36, Q.gold, .02); cyl(x, y, .2, .3, .5, Q.steel0, .04, 20) }
    // chokes, capacitors and small parts around the two chips
    for (let i = 0; i < 5; i++) box(16.95, 2.55 + i * .98, 17.75, 3.35 + i * .98, .3, .85, i % 2 ? Q.chip0 : mt('#55525f', .7, .4), .08)
    for (let i = 0; i < 6; i++) cyl(24.9, 2.9 + i * .78, .27, .3, .95, Q.cap, .05, 20)
    for (let i = 0; i < 26; i++) { const x = 11 + i * .56, y = 9.05 + (i % 3) * .2; box(x, y, x + .3, y + .16, .3, .42, i % 4 ? mt('#b98d62', .1, .5) : Q.chip0, .02) }
    for (let i = 0; i < 9; i++) box(22.9 + (i % 3) * .42, 10.1 + (i / 3 | 0) * 1.1, 23.15 + (i % 3) * .42, 10.55 + (i / 3 | 0) * 1.1, .3, .46, i % 2 ? Q.steel0 : Q.chip0, .02)
    for (const [x, y, w] of [[1.95, 10.4, .5], [33.55, 10.4, .5]]) box(x, y, x + w, y + 2.3, .3, .8, Q.blk, .05)
    box(19.3, 9.85, 22.4, 10.15, .3, .85, Q.blk, .04); box(11.2, 9.7, 18.7, 9.95, .3, .85, Q.blk, .04)
    // ports along the back edge
    for (const [x, w] of [[11, 2.2], [14, 2.2], [19, 3], [23, 1.4]]) { box(x, .82, x + w, 1.9, .3, 1.2, Q.steel0, .06, .12) }
  })
  // copper plates stay with the chips they cool
  mesh('islemci', () => {
    box(11.3, 2.5, 16.7, 7.1, .3, .5, Q.copper, .05, .2); prism(rect(...PARTS.islemci, .25), .5, 1, Q.steel, .1)
  })
  mesh('gpu', () => {
    box(18.2, 2.2, 24.2, 7.5, .3, .5, Q.copper, .05, .2); prism(rect(...PARTS.gpu, .15), .5, 1, Q.chip, .06)
  })
  mesh('boru', () => {
    const a = 1.18
    tube([[8.6, 3.1, .9], [10.6, 1.98, a], [18, 1.95, a], [25.3, 1.95, a], [26.8, 1.5, .9]], .36, Q.copper, .62)
    tube([[8.8, 7.7, .9], [10.8, 8.35, a], [18, 8.4, a], [25.2, 8.4, a], [26.6, 8.9, .9]], .36, Q.copper, .62)
    for (const [x0, x1] of [[12.3, 15.7], [19.2, 23.2]]) for (const y of [[1.95, 2.95], [7, 8.4]]) box(x0, y[0], x1, y[1], .95, 1.08, Q.copper, .03, .1)
    for (const x of [2.4, 27]) { for (let i = 0; i < 27; i++) box(x + i * .25, .95, x + i * .25 + .08, 2, .05, 1.15, Q.copper, 0); box(x, .9, x + 6.6, 2.05, 1.12, 1.2, Q.copper, .02) }
  })
  mesh('fan', () => {
    const [x, y] = FAN, n = 48, o = disc(x, y, 3.65, n), i = disc(x, y, 3.2, n), up = [0, 0, 1]
    prism(o, 0, 1, Q.chip0, 0)
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; quad([...o[k], 1.3], [...o[j], 1.3], [...i[j], 1.3], [...i[k], 1.3], up, up, Q.fan) ; quad([...o[k], 1], [...o[j], 1], [...o[j], 1.3], [...o[k], 1.3], [...disc(0, 0, 1, n)[k], 0], [...disc(0, 0, 1, n)[j], 0], Q.fan) }
  })
  mesh('pervane', () => {
    for (let k = 0; k < 17; k++) {
      const a = k / 17 * 6.2832, at = (r, t, z) => [Math.cos(a + t) * r, Math.sin(a + t) * r, z]
      for (let q = 0; q < 6; q++) {
        const r0 = 1.05 + q * .34, r1 = r0 + .34, s = t => t * t * .07, nn = (() => { const v = [-Math.sin(a) * .5, Math.cos(a) * .5, .8]; return v })()
        quad(at(r0, s(q), 1.06), at(r1, s(q + 1), 1.06), at(r1, s(q + 1) + .16, 1.24), at(r0, s(q) + .2, 1.24), nn, nn, Q.fan)
      }
    }
    cyl(0, 0, 1.15, 1, 1.34, Q.gold, .1); cyl(0, 0, .5, 1.3, 1.38, Q.steel0, .04); box(-.9, -.06, -.6, .06, 1.33, 1.36, Q.dark, 0)
  })
  mesh('lidar', () => { const [x, y] = LIDAR; box(x - 2.9, y - 2.9, x + 2.9, y + 2.9, 0, .35, Q.pcb2, .04, .5); cyl(x, y, 2.6, .35, .75, Q.chip0, .1); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(x + a * 2.4, y + b * 2.4, .28, .35, .5, Q.steel0, .05, 18) })
  mesh('kafa', () => {
    cyl(0, 0, 2.15, .75, .98, Q.steel0, .06); cyl(0, 0, 1.95, .98, 1.3, Q.glass, 0); cyl(0, 0, 2.15, 1.3, 1.52, Q.steel0, .08)
    box(1.6, -.55, 2.12, .55, .95, 1.32, Q.dark, .03); cyl(0, 0, .7, 1.5, 1.56, Q.dark, .03); box(1, -.08, 1.8, .08, 1.52, 1.55, Q.dark, 0)
  })
  for (const id of ['depo', 'disk']) mesh(id, () => {
    const [x0, y0, x1, y1] = PARTS[id]
    box(x0, y0, x1, y1, .5, .66, Q.pcb2, .02); prism(rect(x0 + .3, y0 + .22, x1 - 2.3, y1 - .22, .1), .66, .95, Q.chip, .04)
    box(x1 - 1.9, y0 + .4, x1 - .5, y1 - .4, .66, .98, Q.chip0, .04)
    for (let i = 0; i < 7; i++) box(id === 'disk' ? x1 - .1 : x0 - .1, y0 + .25 + i * .3, id === 'disk' ? x1 + .1 : x0 + .1, y0 + .42 + i * .3, .56, .68, Q.gold, 0)
  })
  mesh('bellek', () => {
    for (let r = 0; r < 2; r++) {
      const y = 9.95 + r * 1.8; box(11.3, y, 18.6, y + 1.5, .5, .64, Q.pcb2, .02)
      for (let i = 0; i < 4; i++) { const x = 11.6 + i * 1.75; box(x, y + .25, x + 1.5, y + 1.2, .64, .92, Q.chip, .05) }
      for (let i = 0; i < 24; i++) box(11.5 + i * .29, y - .02, 11.68 + i * .29, y + .14, .56, .66, Q.gold, 0)
    }
  })
  mesh('wifi', () => { box(19.5, 10.1, 22.2, 13.2, .5, .66, Q.pcb2, .02); box(19.7, 10.8, 22, 12.6, .66, 1, Q.steel, .08, .12); for (const x of [20.3, 21.4]) { cyl(x, 12.92, .16, .66, .82, Q.gold, .03, 16) } })
  mesh('tel', () => { tube([[21.4, 12.95, .85], [21.6, 14, 1], [25, 14.35, .7], [30, 14.3, .6], [34.7, 14.4, .7]], .09, Q.wire); tube([[20.3, 12.95, .85], [20.5, 14.2, 1], [24, 14.65, .7], [30, 14.6, .6], [34.7, 14.7, .7]], .09, Q.blk) })
  mesh('batarya', () => {
    box(4.6, 15, 31.4, 23.6, 0, .55, Q.chip0, .08, .4)
    for (let i = 0; i < 5; i++) box(5 + i * 5.22, 15.35, 10.1 + i * 5.22, 23.25, .3, 1.05, Q.cell, .22, .5)
    tube([[17.2, 15.2, .6], [17.2, 14.4, .7], [16.4, 13.7, .6]], .12, mt('#d8263c', 0, .4)); tube([[17.6, 15.2, .6], [17.6, 14.4, .7], [16.8, 13.7, .6]], .12, Q.blk)
  })
  mesh('ses', () => { for (const x of [1.5, 32.1]) { box(x, 15, x + 2.4, 23.6, 0, .9, Q.chip0, .12, .4); for (let i = 0; i < 9; i++) box(x + .5, 15.7 + i * .85, x + 1.9, 16 + i * .85, .88, .96, Q.fan, .03) } })
  mesh('kapak', () => { prism(OUTER, 0, .55, Q.cover, .2); for (const [x0, x1, y] of [[3.4, 9.4, .7], [26.6, 32.6, .7], [5, 31, 23.75]]) box(x0, y, x1, y + .62, .5, .85, Q.rubber, .12, .3) })
  // a screw standing in its hole, head on top; origin at the middle of the shaft
  mesh('vida', () => {
    cyl(0, 0, .5, .5, .8, Q.steel0, .1, 28); cyl(0, 0, .17, -.85, .5, Q.steel0, 0, 16)
    for (let i = 0; i < 8; i++) { const z = -.75 + i * .15, o = disc(0, 0, .26, 16), n = disc(0, 0, .17, 16), u = disc(0, 0, 1, 16); for (let k = 0; k < 16; k++) { const j = (k + 1) % 16; quad([...n[k], z], [...n[j], z], [...o[j], z + .06], [...o[k], z + .06], [...u[k], -.8], [...u[j], -.8], Q.steel0); quad([...o[k], z + .06], [...o[j], z + .06], [...n[j], z + .12], [...n[k], z + .12], [...u[k], .8], [...u[j], .8], Q.steel0) } }
    box(-.29, -.065, .29, .065, .795, .806, Q.dark, 0); box(-.065, -.29, .065, .29, .795, .806, Q.dark, 0)
  })
}

/* ---------- printed labels: one flat drawing per surface, projected from above ---------- */

const FONT = { xc: '800 40px SofiaXC, Impact, sans-serif', body: '700 40px Sofia, sans-serif' }
function text(c, s, x, y, size, color, align = 'left', font = 'xc') {
  c.save(); c.translate(x, y); c.scale(size / 40, size / 40)
  c.font = FONT[font]; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, 0, 0); c.restore()
}
const PX = Math.min(96, Math.floor((gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096) / 36), innerWidth < 700 ? 64 : 96)
const TEX = {}
function sheet(name, unit, w, h, x0, y0, draw) {
  const cv = document.createElement('canvas'); cv.width = w * PX; cv.height = h * PX
  const c = cv.getContext('2d'); c.scale(PX, PX); c.translate(-x0, -y0); draw(c)
  TEX[name] ||= gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, TEX[name])
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
  const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8)
}
function drawBoard(c) {
  c.strokeStyle = '#3fae92'; c.lineWidth = .06; c.beginPath()
  for (let i = 0; i < 8; i++) { const k = i * .17; c.moveTo(24.4, 10.6 + k); c.lineTo(23.5, 10.6 + k); c.lineTo(22.6 - k * .2, 9.95 - k * .1); c.lineTo(19.3, 9.95 - k * .1); c.moveTo(12.2 + k * 2, 9.8); c.lineTo(12.2 + k * 2, 7); c.moveTo(16, 4 + k); c.lineTo(19, 4 + k); c.moveTo(10.4, 10.8 + k); c.lineTo(11.3, 10.8 + k); c.moveTo(18.6, 10.4 + k * 2); c.lineTo(19.5, 10.4 + k * 2) }
  c.stroke()
  c.fillStyle = '#d9b45a'; for (let i = 0; i < 90; i++) { const x = 10.6 + (i * 7.31) % 15, y = 2 + (i * 3.77) % 7.4; c.beginPath(); c.arc(x, y, .055, 0, 7); c.fill() }
  text(c, 'EBS-01  REV C', 2.4, 13.42, .42, '#dff5ec', 'left', 'body')
}
function drawParts(c) {
  for (const [id, name, bg] of [['depo', 'C-ryptFile', '#a9cbf2'], ['disk', 'willitboot', C.gold]]) {
    const [x0, y0, x1, y1] = PARTS[id]
    c.fillStyle = bg; c.beginPath(); c.roundRect(x0 + .45, y0 + .38, x1 - x0 - 2.9, y1 - y0 - .76, .12); c.fill()
    text(c, name, (x0 + x1 - 2) / 2, (y0 + y1) / 2 - .2, 1.15, C.ink, 'center')
    text(c, id === 'disk' ? 'C++20 · Tumbleweed · Arch' : 'C · Huffman', (x0 + x1 - 2) / 2, (y0 + y1) / 2 + .56, .4, C.ink, 'center', 'body')
  }
  ;['C', 'Python', 'Java', 'C#', 'Bash', 'SQL', 'HTML', 'CSS'].forEach((l, i) => text(c, l, 12.35 + (i % 4) * 1.75, 10.72 + (i >> 2) * 1.8, .6, C.paper, 'center'))
  c.fillStyle = '#7fd4ff'; c.beginPath(); c.roundRect(19.85, 11.2, 2, .98, .08); c.fill(); text(c, 'hotspotd', 20.85, 11.72, .62, C.ink, 'center')
  ;['Nesil', 'SiberTim', 'KOUBK', 'Outlier', 'Aparial'].forEach((j, i) => {
    const x = 5.45 + i * 5.22; c.fillStyle = C.gold; c.beginPath(); c.roundRect(x, 15.8, 4.2, 7, .2); c.fill()
    text(c, j, x + 2.1, 17, 1.25, C.ink, 'center'); text(c, ['2026', '2026', '2025 –', '2024 – 25', '2025'][i], x + 2.1, 18.1, .62, C.ink, 'center', 'body')
    c.fillStyle = C.ink; c.fillRect(x + .4, 21.7, 3.4, .07); text(c, '+', x + .65, 22.2, .9, C.ink, 'center', 'body'); text(c, '−', x + 3.5, 22.2, .9, C.ink, 'center', 'body')
  })
  const cpu = PROGRAM[state.cpu]
  text(c, 'RetroProc', 14, 3.65, .85, C.ink, 'center'); c.fillStyle = C.ink; c.beginPath(); c.roundRect(12.3, 4.35, 3.4, 1.85, .1); c.fill()
  text(c, 'AX', 12.55, 4.85, .72, C.gold); text(c, cpu.ax, 15.45, 4.85, .72, C.paper, 'right'); text(c, 'BX', 12.55, 5.72, .72, C.gold); text(c, cpu.bx, 15.45, 5.72, .72, C.paper, 'right')
  const b = state.boot, lit = b?.done && b.ok, dead = b?.done && !b.ok
  if (lit || dead) { c.fillStyle = dead ? C.hot : C.green; c.fillRect(...[18.9, 2.8, 4.6, 4.1]) }
  text(c, 'Pi-Cracker', 21.2, 4.3, 1.1, lit || dead ? C.ink : C.paper, 'center'); text(c, dead ? tr('sürücü yok', 'no driver') : lit ? tr('hazır', 'ready') : 'Hashcat', 21.2, 5.5, .8, lit || dead ? C.ink : C.gold, 'center')
}
function drawCoverArt(c) {
  c.fillStyle = '#0f0e14'
  for (const x of [2.6, 27.2]) for (let i = 0; i < 9; i++) { c.beginPath(); c.roundRect(x, 3 + i * .62, 6.2, .3, .15); c.fill() }
  for (let i = 0; i < 16; i++) { c.beginPath(); c.roundRect(11.4 + i * .84, 4.2, .4, 3.2, .2); c.fill() }
  c.fillStyle = C.paper; c.beginPath(); c.roundRect(9.2, 13.6, 17.6, 7.8, .35); c.fill()
  // the lid goes off with my label and comes back with the visitor's
  const sen = state.sen
  text(c, sen ? tr('SENİN CİHAZIN', 'YOUR DEVICE') : 'EMİR BERA SOĞUK', 10, 15.35, 2.75, C.ink)
  text(c, sen ? [SEN.sis, SEN.tar].filter(Boolean).join(', ') || tr('Adını söylemedi', 'Would not say its name') : tr('Bilgisayar mühendisliği öğrencisi', 'Computer engineering student'), 10, 17.45, .92, C.ink, 'left', 'body')
  text(c, sen ? `${screen.width} × ${screen.height}` : 'Kocaeli, Türkiye', 10, 18.65, .92, C.ink, 'left', 'body'); text(c, sen ? 'No. ' + SEN.iz : 'emirberasoguk.github.io', 10, 20.1, .92, '#c43600', 'left', 'body')
  c.fillStyle = C.ink; for (let i = 0, x = 21.4; x < 26.1; i++) { const w = [.12, .3, .12, .2, .4, .12][i % 6]; c.fillRect(x, 18.1, w, 2.5); x += w + [.14, .2, .12][i % 3] }
  for (const [x, y] of SCREWS) { c.fillStyle = '#0b0a0f'; c.beginPath(); c.arc(x, y, .62, 0, 7); c.fill() }
}
/* ---------- the visitor's machine: read here, shown here, sent nowhere ---------- */

const nav = navigator, touch = matchMedia('(pointer: coarse)').matches
const SEN = (() => {
  const u = nav.userAgent, has = L => (L.find(([r]) => r.test(u)) || [])[1] || ''
  const sis = has([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'macOS'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']])
  const tar = has([[/Firefox\/|FxiOS/, 'Firefox'], [/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Chrome\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']])
  let kart = '', geldi = ''
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'), r = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER); kart = /SwiftShader|llvmpipe/.test(r) ? '' : (r.match(/^ANGLE \([^,]+, (.+), [^,]+\)$/)?.[1] || r).replace(/ANGLE Metal Renderer: |\((?:R|TM)\)|\/PCIe.*| Direct3D.*|\([^)]*\)?/g, '').replace(/\s+/g, ' ').trim() } catch {}
  try { geldi = new URL(document.referrer).hostname } catch {}
  const cek = nav.hardwareConcurrency || 0, tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  // 32-bit FNV-1a over values that do not change with time
  let h = 2166136261
  for (const c of [u, (nav.languages || []).join(), screen.width, screen.height, devicePixelRatio, screen.colorDepth, tz, cek, nav.deviceMemory, kart, touch].join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = (h >>> 0).toString(16).toUpperCase().padStart(8, '0')
  return { sis, tar, kart, geldi, cek, tz, iz: h.slice(0, 4) + ' ' + h.slice(4), ram: nav.deviceMemory || 0, pil: null }
})()
let path = 0, px, py, sy = scrollY, left = 0, copied = ''
const stay = {}; let stayAt = 0, stayId = ''
function dwell(id, now) { if (stayId) stay[stayId] = (stay[stayId] || 0) + now - stayAt; stayId = id; stayAt = now }
const num = (v, d = 1) => v.toLocaleString(root.lang, { maximumFractionDigits: d })
const time = s => s < 60 ? `${Math.round(s)} ${tr('sn', 's')}` : `${Math.floor(s / 60)} ${tr('dk', 'min')} ${Math.floor(s % 60)} ${tr('sn', 's')}`
const metres = () => num(path * .0002646) + tr(' metre', ' metres')
const percent = () => tr(`%${Math.round(SEN.pil.level * 100)}`, `${Math.round(SEN.pil.level * 100)}%`)
const speed = () => nav.connection?.downlink ? num(nav.connection.downlink) + tr(' Mb/sn', ' Mb/s') : ''
const tongue = () => { try { const s = new Intl.DisplayNames(root.lang, { type: 'language' }).of(nav.language.split('-')[0]); return s[0].toLocaleUpperCase(root.lang) + s.slice(1) } catch { return nav.language || '' } }

// [part it belongs to, value, what it means, full width]; rows without a value stay hidden
const FOUND = [
  ['islemci', () => SEN.cek ? SEN.cek + tr(' çekirdek', ' cores') : '', () => tr('işlemcinin bildirdiği sayı', 'as reported by your processor')],
  ['bellek', () => SEN.ram ? SEN.ram + ' GB' : '', () => SEN.ram >= 8 ? tr('bellek, ya da daha fazlası', 'of memory, or more') : tr('bellek, yaklaşık', 'of memory, roughly')],
  ['gpu', () => SEN.kart, () => tr('ekran kartın; 3B çizim isteyen her site görür', 'your graphics chip; any site that draws 3D can see it'), 1],
  ['disk', () => SEN.sis, () => tr('işletim sistemin', 'your operating system')],
  ['depo', () => SEN.tar, () => tr('ya da onun motorunu kullanan bir tarayıcı', 'or a browser built on its engine')],
  ['batarya', () => SEN.pil ? tr('Pil ', 'Battery ') + percent() : '', () => SEN.pil.charging ? tr('şarjda ya da prizde', 'charging or plugged in') : tr('şarjda değil', 'not charging')],
  ['wifi', speed, () => tr('bağlantı hızın, tarayıcının tahmini', 'connection speed, your browser’s estimate')],
  ['', () => `${screen.width} × ${screen.height}`, () => (touch ? tr('ekranın; parmakla kullanıyorsun', 'your screen, used by touch') : tr('ekranın; fareyle kullanıyorsun', 'your screen, used with a mouse'))],
  ['', () => new Date().toLocaleTimeString(root.lang, { hour: '2-digit', minute: '2-digit' }), () => tr('saatin', 'your time') + (SEN.tz ? ', ' + SEN.tz : '')],
  ['', tongue, () => tr('tarayıcının ilk dili', 'your browser’s first language')],
  ['', () => SEN.geldi, () => tr('buraya bu siteden geldin', 'the site that sent you here')],
]
const NOTE = { islemci: [11.2, 2.2, 17, 7.6], gpu: [17.8, 2.2, 25.6, 7.6], disk: [24.6, 9.9, 34.6, 13.3], depo: [1.4, 9.9, 10.6, 13.3], bellek: [11.1, 9.9, 17.7, 13.3], wifi: [18.1, 9.9, 24.2, 13.3], batarya: [4.6, 15, 31.4, 23.6] }
const NAME = { bas: ['Özet', 'Summary'], ic: ['Parça listesi', 'Parts list'], wifi: ['hotspotd'], disk: ['willitboot'], islemci: ['RetroProc'], lidar: ['LidarRansac-C'], gpu: ['Pi-Cracker'], depo: ['C-ryptFile'], vidalar: ['Diğer işler', 'Other work'], batarya: ['Deneyim', 'Experience'], bellek: ['Yetenekler', 'Skills'], rontgen: ['Kendi röntgenin', 'Your own X-ray'], son: ['Bu fiş', 'This slip'] }

function drawNotes(c) {
  const fit = (s, x, y, w, size, color = C.ink, font = 'xc') => { c.font = FONT[font]; text(c, s, x, y, Math.min(size, w / c.measureText(s).width * 40), color, 'center', font) }
  const card = id => { const [x0, y0, x1, y1] = NOTE[id]; c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, .3); c.fill(); return [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 - .7] }
  for (const [id, value] of FOUND) {
    const v = value(); if (!id || !v) continue
    if (id === 'batarya') {
      const p = SEN.pil.level, [x0, y0, x1, y1] = NOTE.batarya; c.fillStyle = p < .2 ? 'rgba(255,90,31,.55)' : 'rgba(54,209,156,.55)'; c.fillRect(x0 + .4, y0 + .4, (x1 - x0 - .8) * p, y1 - y0 - .8)
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.roundRect(12, 17, 12, 4.6, .3); c.fill(); fit(v, 18, 19.4, 11, 3.6); continue
    }
    const [x, y, w] = card(id)
    if (id === 'islemci') {
      const n = Math.min(SEN.cek, 32), k = Math.ceil(Math.sqrt(n * 1.7)), r = Math.ceil(n / k), a = Math.min(w / k, 2.7 / r)
      fit(v, x, 3.3, w, 1.5); c.fillStyle = C.ink; for (let i = 0; i < n; i++) c.fillRect(x - k * a / 2 + (i % k) * a + a * .1, 4.4 + (i / k | 0) * a + a * .1, a * .8, a * .8)
    } else if (id === 'gpu') {
      const W = v.split(' '), L = ['']; for (const s of W) { if (L.at(-1) && (L.at(-1) + ' ' + s).length > 13) L.push(''); L[L.length - 1] = (L.at(-1) + ' ' + s).trim() }
      const z = Math.min(1.6, 4.6 / L.length); L.forEach((s, i) => fit(s, x, y + (i - (L.length - 1) / 2) * z * 1.05, w, z))
    } else fit(v, x, y + .1, w, 2.4)
  }
}
let sheetKey = ''
const slip = (id, rows, html) => { const e = $(id), k = html(rows); if (e._k !== k) { e._k = k; e.innerHTML = k } }
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
function visitor() {
  if (document.hidden) return
  const rows = FOUND.map(([id, v, w, wide]) => { const s = v(); return s && [id, s, w(), wide] }).filter(Boolean)
  const k = root.lang + rows.filter(r => r[0]).map(r => r[1]); if (k !== sheetKey && pos > KAP - 3) { sheetKey = k; print.no(); wake() }
  slip('bul', rows, R => R.map(([id, v, w, wide]) => `<li data-not="${id}"${wide ? ' class="tam"' : ''}><b>${esc(v)}</b>${esc(w)}</li>`).join(''))
  for (const e of document.querySelectorAll('.iz')) e.textContent = SEN.iz
  const now = performance.now(); dwell(stayId, now)
  const seen = PROJECTS.filter(id => stay[id] > 1500).length
  slip('fis', [[tr('Fiş no', 'Slip no.'), SEN.iz], [tr('Tezgâhta kaldığın süre', 'Time at the bench'), time(now / 1000)], [touch ? tr('Kaydırdığın yol', 'Distance scrolled') : tr('İmlecinin yolu', 'Pointer travel'), metres()], [tr('Baktığın proje', 'Projects seen'), `${seen}/${PROJECTS.length}`],
    ...left ? [[tr('Başka sekmeye gidiş', 'Trips to other tabs'), left]] : [], ...copied ? [[tr('Kopyaladığın', 'You copied'), `“${copied}”`]] : []], R => R.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join(''))
  const top = Object.entries(stay).filter(([id, t]) => NAME[id] && t > 1000).sort((a, b) => b[1] - a[1]).slice(0, 4)
  slip('sure', top, R => R.map(([id, t]) => `<li style="--p:${Math.round(t / R[0][1] * 100)}%">${NAME[id][root.lang === 'tr' ? 0 : NAME[id].length - 1]}<span>${time(t / 1000)}</span></li>`).join(''))
}
const PROJECTS = ['wifi', 'disk', 'islemci', 'lidar', 'gpu', 'depo']
if (!touch) addEventListener('pointermove', e => { if (px !== undefined) path += Math.hypot(e.screenX - px, e.screenY - py); px = e.screenX; py = e.screenY }, { passive: true })
else addEventListener('scroll', () => { path += Math.abs(scrollY - sy); sy = scrollY }, { passive: true })
document.addEventListener('visibilitychange', () => { if (document.hidden) { dwell('', performance.now()); left++ } else { stayAt = performance.now(); visitor() } })
document.addEventListener('copy', () => { copied = String(getSelection()).trim().slice(0, 40); visitor() })
nav.getBattery?.().then(b => { SEN.pil = b; for (const e of ['levelchange', 'chargingchange']) b.addEventListener(e, visitor); visitor() }).catch(() => {})
$('bul').addEventListener('pointerover', e => { state.not = e.target.closest('li')?.dataset.not; wake() })
$('bul').addEventListener('pointerleave', () => { state.not = ''; wake() })

const print = {
  ic: () => gl && sheet('ic', 0, 36, 25, 0, 0, drawParts),
  bo: () => gl && sheet('bo', 4, 36, 25, 0, 0, drawBoard),
  ka: () => gl && sheet('ka', 1, 36, 25, 0, 0, drawCoverArt),
  ya: () => gl && sheet('ya', 2, 40, 8, -1, 27, c => SPARE.forEach((s, i) => text(c, s, SCREWS[i][2], SCREWS[i][3] + 1.7, 1.05, mat.ink || C.ink, 'center'))),
  no: () => gl && pos > KAP - 3 && sheet('no', 5, 36, 25, 0, 0, drawNotes)
}

/* ---------- scene ---------- */

const state = { sen: false, xr: 0, fan: 0, cpu: 2, boot: null, hover: null, vida: -1, near: {} }
const smooth = (a, b, t) => ease(clamp((t - a) / (b - a)))
const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return o }
// move, then turn about z, then tip about x
const place = (x, y, z, rz = 0, rx = 0) => { const c = Math.cos(rz), s = Math.sin(rz), d = Math.cos(rx), e = Math.sin(rx); return new Float32Array([c, s, 0, 0, -s * d, c * d, e, 0, s * e, -c * e, d, 0, x, y, z, 1]) }

function look(c) {
  const yaw = c.yaw * Math.PI / 180, pitch = c.pitch * Math.PI / 180, cos = Math.cos(yaw), sin = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
  const d = H / 2 / FOV / c.s, dir = [sin * cp, cos * cp, sp], R = [cos, -sin, 0], Up = [-sin * sp, -cos * sp, cp], eye = [c.x + dir[0] * d, c.y + dir[1] * d, dir[2] * d]
  const dot = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]), asp = W / H, n = d * .1, f = d * 6, A = 1 / FOV
  const view = new Float32Array([R[0], Up[0], dir[0], 0, R[1], Up[1], dir[1], 0, R[2], Up[2], dir[2], 0, dot(R), dot(Up), dot(dir), 1])
  const proj = new Float32Array([A / asp, 0, 0, 0, 0, A, 0, 0, 0, c.oy, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0])
  cam = { ...c, eye, dir, R, Up, asp, V: mul(proj, view) }
}
// light space: fixed box around the machine and the mat in front of it
const LIGHT = (() => {
  const l = [-.42, -.5, 1], k = Math.hypot(...l), d = l.map(v => v / k), a = [d[2], 0, -d[0]], q = Math.hypot(...a), R = a.map(v => v / q), U = [d[1] * R[2] - d[2] * R[1], d[2] * R[0] - d[0] * R[2], d[0] * R[1] - d[1] * R[0]], c = [18, 15, 0], s = 1 / 29, t = v => -(v[0] * c[0] + v[1] * c[1] + v[2] * c[2])
  return new Float32Array([R[0] * s, U[0] * s, -d[0] / 60, 0, R[1] * s, U[1] * s, -d[1] / 60, 0, R[2] * s, U[2] * s, -d[2] / 60, 0, t(R) * s, t(U) * s, -t(d) / 60, 1])
})()

/* glow: flat strips and dots, rebuilt every frame */
let fx = []
function strip(pts, w, color, alpha, z, over = .2) {
  const c = hex(color), n = pts.length
  for (let i = 0; i < n - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l * w / 2, y = (b[0] - a[0]) / l * w / 2, e = [(b[0] - a[0]) / l * w * over, (b[1] - a[1]) / l * w * over]
    const q = [[a[0] + x - e[0], a[1] + y - e[1]], [b[0] + x + e[0], b[1] + y + e[1]], [b[0] - x + e[0], b[1] - y + e[1]], [a[0] - x - e[0], a[1] - y - e[1]]]
    for (const k of [0, 1, 2, 0, 2, 3]) fx.push(...q[k], z, 0, 0, 1, ...c, alpha, 0, 4)
  }
}
const ring = (x, y, r, w, color, alpha, z) => { const d = disc(x, y, r, 56); strip([...d, d[0]], w, color, alpha, z, .012) }
const dot = (x, y, r, color, alpha, z) => { const d = disc(x, y, r, 10), c = hex(color); for (let i = 0; i < 10; i++) for (const p of [[x, y], d[i], d[(i + 1) % 10]]) fx.push(...p, z, 0, 0, 1, ...c, alpha, 0, 4) }

/* the LIDAR really scans the case: 354 rays, noise, then RANSAC with 500 tries per wall */
const SCAN = (() => {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, [x, y] = LIDAR, pts = []
  for (let i = 0; i < 354; i++) {
    const a = i / 354 * 6.2832, c = Math.cos(a), d = Math.sin(a), t = Math.min(c > 0 ? (35.2 - x) / c : (.8 - x) / c, d > 0 ? (24.2 - y) / d : (.8 - y) / d)
    const k = rnd() < .06 ? t * (.35 + rnd() * .5) : t - .1 + (rnd() - .7) * .5
    pts.push({ x: x + c * k, y: y + d * k, a, w: -1 })
  }
  const walls = []; let left = pts.slice()
  while (walls.length < 6 && left.length > 12) {
    let best = []
    for (let i = 0; i < 500; i++) {
      const p = left[rnd() * left.length | 0], q = left[rnd() * left.length | 0], l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 1) continue
      const nx = (p.y - q.y) / l, ny = (q.x - p.x) / l, on = left.filter(r => Math.abs((r.x - p.x) * nx + (r.y - p.y) * ny) < .3); if (on.length > best.length) { best = on; best.d = [-ny, nx, p] }
    }
    if (best.length < 14) break
    const [dx, dy, p] = best.d, t = best.map(r => (r.x - p.x) * dx + (r.y - p.y) * dy), lo = Math.min(...t), hi = Math.max(...t)
    best.forEach(r => r.w = walls.length); walls.push([[p.x + dx * lo, p.y + dy * lo], [p.x + dx * hi, p.y + dy * hi]]); left = left.filter(r => r.w < 0)
  }
  return { pts, walls, on: pts.length - left.length }
})()
const WALLC = ['#ffd84a', '#5fe3ff', '#ff9ad0', '#8dff9a', '#ffffff', '#ff8a4a']

const BOOT_MS = 2200
const ROUTE = [[24.4, 11.5], [23.2, 11.5], [22.6, 9.75], [18.6, 9.75], [14, 9.75], [14, 6.6], [14, 4.8], [18.8, 4.8]]
function effects(now, lift) {
  fx = []
  const b = state.boot
  if (b && state.near.disk > 0) {
    const t = calm.matches ? 1 : clamp((now - b.start) / BOOT_MS), al = state.near.disk
    let left = ROUTE.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]), 0) * t
    const run = [ROUTE[0]]
    for (let i = 1; i < ROUTE.length && left > 0; i++) { const [a, p] = [ROUTE[i - 1], ROUTE[i]], d = Math.hypot(p[0] - a[0], p[1] - a[1]), k = Math.min(1, left / d); run.push([a[0] + (p[0] - a[0]) * k, a[1] + (p[1] - a[1]) * k]); left -= d }
    const col = b.done && !b.ok ? C.hot : C.green, z = 1.55
    strip(run, .9, col, al * .25, z); strip(run, .3, col, al, z + .01); dot(...run.at(-1), .42, '#ffffff', al, z + .02)
  }
  const w = state.near.wifi, zw = 1.15 + lift.wifi
  if (w > 0) {
    if (picked('kanal') === '6') for (let i = 0; i < 4; i++) { const k = ((calm.matches ? 0 : now / 2600) + i / 4) % 1; ring(20.85, 11.65, 1.7 + k * 6.5, .26, '#9fe2ff', (1 - k) * w * .9, zw + k * 1.2) }
    else { ring(20.85, 11.65, 2.2, .4, C.hot, w, zw); strip([[19.3, 10.1], [22.4, 13.2]], .4, C.hot, w, zw) }
  }
  const l = state.near.lidar, [lx, ly] = LIDAR, zl = 1.75
  if (l > 0) {
    const a = state.fan * .55 % 6.2832, found = picked('tarama') === 'duvar'
    for (const p of SCAN.pts) { const age = calm.matches ? 0 : ((a - p.a) % 6.2832 + 6.2832) % 6.2832 / 6.2832; dot(p.x, p.y, .1 + .09 * (1 - age), found && p.w >= 0 ? WALLC[p.w] : '#ff4d5e', l * (1 - age * .45), zl) }
    if (found) SCAN.walls.forEach((q, i) => { strip(q, .5, WALLC[i], l * .22, zl); strip(q, .14, WALLC[i], l, zl + .01) })
    if (!calm.matches) for (let i = 0; i < 9; i++) { const p = SCAN.pts[((a / 6.2832 * 354 | 0) - i + 354) % 354]; strip([[lx + Math.cos(p.a) * 2, ly + Math.sin(p.a) * 2], [p.x, p.y]], .07, '#ff2f45', l * .75 * (1 - i / 9), zl) }
  }
  if (state.xr > 0 && state.xr < 1) { const x = beam(); strip([[x, -4], [x, 27]], 1.6, '#ffffff', .35, 2.7); strip([[x, -4], [x, 27]], .22, C.hot, 1, 2.71) }
  const q = state.not && state.xr === 1 && NOTE[state.not]
  if (q) { const [x0, y0, x1, y1] = q; strip([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], .26, C.hot, 1, 2.65) }
  const h = state.hover
  if (h && PARTS[h] && h !== 'vidalar') { const [x0, y0, x1, y1] = PARTS[h]; strip([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], .16, '#ffffff', 1, 1.25 + (lift[h] || 0)) }
}

function scene(now, open, closing, f) {
  const list = [['mat'], ['kasa']]
  // spread the parts apart in the overview and once more just before closing, then drop them home
  const spread = Math.max(closing ? .55 * smooth(0, .16, f) * (1 - smooth(.2, .44, f)) : 0, pos < 2 ? smooth(.72, 1, pos) * (1 - smooth(1.15, 1.75, pos)) : 0)
  const lift = {}
  for (const id in LIFT) lift[id] = LIFT[id] * spread + (PARTS[id] && !['lidar', 'batarya'].includes(id) ? .9 * (state.near[id] || 0) * (closing ? 0 : 1) : 0)
  lift.wifi *= 1 - .4 * (state.near.wifi || 0)
  if (open > .3) {
    const at = z => place(0, 0, z)
    list.push(['kenar'], ['kart'], ['ses'], ['tel', at(lift.wifi * .5)])
    for (const id of ['islemci', 'gpu', 'boru', 'fan', 'lidar', 'depo', 'disk', 'bellek', 'wifi', 'batarya']) list.push([id, at(lift[id] || 0)])
    // the pipes slide away while a chip is on show
    const clear = Math.max(state.near.islemci || 0, state.near.gpu || 0, (state.near.disk || 0) * .8); if (clear) list.find(o => o[0] === 'boru')[1] = place(0, -clear * 9, lift.boru + clear * 5)
    list.push(['pervane', place(...FAN, lift.fan, state.fan * 2)], ['kafa', place(...LIDAR, lift.lidar, state.fan * .55)])
  }
  const e = smooth(.42, 1, open)
  if (e < .995) list.push(['kapak', place(0, -e * e * 60, 1.6 + e * 15, 0, e * .5)])
  SCREWS.forEach(([hx, hy, mx, my], i) => {
    const t = smooth(i * .018, .36 + i * .018, open), up = smooth(0, .4, t), go = smooth(.3, 1, t), rest = MAT_Z + .5
    // unscrew straight up, then arc over to the mat and lie down
    const z = (1.42 + up * 3) * (1 - go) + rest * go + Math.sin(go * Math.PI) * 5
    list.push(['vida', place(hx + (mx - hx) * go, hy + (my - hy) * go, z, -up * 22 * (1 - go) + go * (.5 + (i * 2.4) % 1.3), go * 1.72), i])
  })
  return [list, lift]
}
// what the X-ray sees: the same machine, closed, with an ordinary second fan where I had put the LIDAR
const XLIST = [['kasa', , 1], ['kenar', , 1], ['kapak', place(0, 0, 1.6), 1], ['kart'], ['ses'], ['tel'], ['islemci'], ['gpu'], ['boru'], ['fan'], ['fan', place(LIDAR[0] - FAN[0], 0, 0)], ['pervane', place(...FAN, 0)], ['pervane', place(...LIDAR, 0, 1)], ['depo'], ['disk'], ['bellek'], ['wifi'], ['batarya'], ...SCREWS.map(([x, y]) => ['vida', place(x, y, 1.42)])]
const beam = () => -2.5 + 41 * ease(state.xr)
const ID = place(0, 0, 0)
function pass(list, u, light) {
  for (const [name, m, i] of list) {
    if (light && name === 'mat') continue
    gl.uniformMatrix4fv(u, false, m || ID)
    if (!light) gl.uniform1f(U.vid, i !== undefined && i === state.vida ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, ...MESH[name])
  }
}
function render(list) {
  gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
  gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(dprog)
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); gl.uniformMatrix4fv(U.dV, false, LIGHT); pass(list, U.dM, true); gl.disable(gl.POLYGON_OFFSET_FILL)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...mat.mat, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  gl.useProgram(prog); gl.uniformMatrix4fv(U.V, false, cam.V); gl.uniformMatrix4fv(U.L, false, LIGHT); gl.uniform3fv(U.eye, cam.eye); gl.uniform3fv(U.mc, mat.mat); gl.uniform3fv(U.ml, mat.line); gl.uniform1f(U.lab, cam.label); gl.uniform1f(U.dim, mat.dim || 1); gl.uniform1f(U.tar, state.xr ? beam() : -999)
  pass(list, U.M)
  if (state.xr) {
    gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ZERO, gl.SRC_COLOR)
    gl.useProgram(xprog); gl.uniformMatrix4fv(U.xV, false, cam.V); gl.uniform3fv(U.xeye, cam.eye); gl.uniform1f(U.xtar, beam())
    for (const [name, m, thin] of XLIST) { gl.uniformMatrix4fv(U.xM, false, m || ID); gl.uniform1f(U.xince, thin || 0); gl.drawArrays(gl.TRIANGLES, ...MESH[name]) }
    gl.useProgram(prog); gl.uniform1i(U.ya, 5); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(U.M, false, ID); gl.drawArrays(gl.TRIANGLES, ...MESH.notlar); gl.uniform1i(U.ya, 2)
  }
  if (!fx.length) return
  gl.bindVertexArray(fvao); gl.bindBuffer(gl.ARRAY_BUFFER, fvbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fx), gl.STREAM_DRAW)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniformMatrix4fv(U.M, false, ID); gl.drawArrays(gl.TRIANGLES, 0, fx.length / 12); gl.depthMask(true)
}
function setup() {
  build(); prog = program(VS, FS); dprog = program(VS, '#version 300 es\nvoid main(){}'); xprog = program(VS, XS)
  for (const k of ['V', 'M', 'eye', 'tar', 'ince']) U['x' + k] = gl.getUniformLocation(xprog, k)
  for (const k of ['V', 'L', 'M', 'eye', 'mc', 'ml', 'lab', 'vid', 'dim', 'tar', 'ya']) U[k] = gl.getUniformLocation(prog, k)
  U.dV = gl.getUniformLocation(dprog, 'V'); U.dM = gl.getUniformLocation(dprog, 'M')
  gl.useProgram(prog); ['ic', 'ka', 'ya', 'sh', 'bo'].forEach((k, i) => gl.uniform1i(gl.getUniformLocation(prog, k), i))
  const array = data => { const a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12) } return [a, b] }
  ;[vao, vbo] = array(new Float32Array(verts)); [fvao, fvbo] = array(null); verts.length = 0
  shTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  shFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
}

/* ---------- camera follows the text ---------- */

const sections = [...document.querySelectorAll('section')]
const IDS = sections.map(s => s.id), KAP = IDS.indexOf('rontgen')
// centre x, y, width of the view in world units, yaw, pitch
const VIEW = {
  bas: [18.5, 12.5, 47, -24, 50], ic: [18, 12.5, 50, -16, 50], wifi: [21, 11.2, 14, 20, 50], disk: [23, 8.6, 25, -10, 60],
  islemci: [14, 4.6, 10.5, 12, 58], lidar: [18, 12.2, 42, -8, 62], gpu: [21.2, 4.8, 13, -18, 52], depo: [7, 11.2, 13, 16, 52],
  vidalar: [18, 26, 40, -5, 58], batarya: [18, 18.6, 32, 8, 54], bellek: [15, 11.4, 11, -14, 54], rontgen: [18.2, 12, 47, -6, 67], son: [18.5, 14, 47, -30, 56],
}
let goal = 0, pos = null, raf = 0, last = 0, tiltX = 0, tiltY = 0, tx = 0, ty = 0

function measure() {
  const stacked = canvas.parentNode.offsetWidth > innerWidth * .9
  const h = stacked ? innerHeight - H : innerHeight, focus = (stacked ? H : 0) + h * .5
  goal = 0
  if (sheets) {
    // the camera travels while the gap above a sheet passes; closing ends early so the X-ray has the screen to itself
    const span = { ic: [1.05, .66], rontgen: [1.4, .95] }
    for (const s of sections.slice(1)) { const [from, to] = span[s.id] || [1, .66]; goal += clamp((from - s.getBoundingClientRect().top / H) / (from - to)) }
    return wake()
  }
  // opening and closing get a longer stretch of scroll than the other steps
  for (const s of sections.slice(1)) goal += clamp(1 - (h * .4 - focus + s.getBoundingClientRect().top) / (h * (s.id === 'ic' || s.id === 'rontgen' ? 1.25 : .8)))
  wake()
}

function frame(now) {
  raf = 0
  if (!gl || !W || !H) return
  const dt = clamp(now - last || 16, 0, 50); last = now
  if (pos === null || calm.matches) pos = calm.matches ? Math.round(goal) : goal
  else {
    pos += (goal - pos) * (1 - Math.exp(-dt / 130))
    if (Math.abs(goal - pos) < .0005) pos = goal
  }
  tx += (tiltX - tx) * .08; ty += (tiltY - ty) * .08

  const i = Math.min(Math.floor(pos), IDS.length - 2), f = ease(clamp(pos - i))
  const a = VIEW[IDS[i]], b = VIEW[IDS[i + 1]], m = a.map((v, k) => k === 2 ? v * (b[2] / v) ** f : v + (b[k] - v) * f)
  const cp = Math.min(1, pos - KAP + 1), closing = cp > 0, open = closing ? 1 - smooth(.3, 1, cp) : clamp(pos)
  // step back early in the last move so the parts can be seen dropping in
  if (closing && pos < KAP) { const w = smooth(0, .22, cp); for (const k of [0, 1, 3, 4]) m[k] = a[k] + (b[k] - a[k]) * w; m[2] = a[2] * (52 / a[2]) ** w * (1 - .1 * smooth(.6, 1, cp)) }
  // the part of the canvas left free by the text
  const free = sheets ? H * (.41 + .2 * clamp(pos)) : H, wide = sheets ? .94 : 1
  look({ x: m[0], y: m[1], oy: (TOP + free) / H - 1, s: Math.min(W / m[2] / wide, (free - TOP) / (m[2] * .74 * wide)), yaw: m[3] + tx * 9, pitch: clamp(m[4] + ty * 7, 30, 80), label: smooth(.6, .9, open) })
  state.near = Object.fromEntries(IDS.map((id, k) => [id, clamp(1.6 - 2 * Math.abs(pos - k))]))
  // swap the label while the lid is out of sight, switch the X-ray on once it is closed
  if (state.sen !== pos > KAP - 1.5) { state.sen = !state.sen; print.ka(); visitor() }
  const on = pos > KAP - .1 && pos < KAP + .55 ? 1 : 0, scanning = state.xr !== on
  state.xr = calm.matches ? on : clamp(state.xr + Math.sign(on - state.xr) * dt / (on ? 1900 : 700))
  dwell(IDS[Math.round(pos)], now)
  const [list, lift] = scene(now, open, closing, cp)
  effects(now, lift); render(list)

  const spinning = open > .3 && !calm.matches
  if (spinning) state.fan += dt * .0044
  if (spinning || scanning || pos !== goal || Math.abs(tiltX - tx) + Math.abs(tiltY - ty) > .002) wake()
}
const wake = () => { if (!document.hidden) raf ||= requestAnimationFrame(frame) }

function resize() {
  const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2)
  sheets = getComputedStyle(root).getPropertyValue('--sheets').trim() === '1'
  W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr
  measure()
}
function colors() { const s = getComputedStyle(root), g = k => s.getPropertyValue(k).trim(); mat = { mat: hex(g('--mat')), line: hex(g('--mat-line')), ink: g('--mat-ink'), dim: matchMedia('(prefers-color-scheme: dark)').matches ? .82 : 1 }; print.ya(); wake() }

function hit(e) {
  if (!cam || pos < .8 || pos > KAP - .3) return null
  const a = (e.offsetX / W * 2 - 1) * FOV * cam.asp, b = (1 - e.offsetY / H * 2 + cam.oy) * FOV, d = cam.dir.map((v, k) => -v + a * cam.R[k] + b * cam.Up[k])
  for (const [id, [x0, y0, x1, y1]] of Object.entries(PARTS)) {
    const near = Math.abs(pos - 1) < .4 ? LIFT[id] || 0 : 0, t = ((id === 'vidalar' ? MAT_Z : 1 + near) - cam.eye[2]) / d[2], x = cam.eye[0] + d[0] * t, y = cam.eye[1] + d[1] * t
    if (x > x0 && x < x1 && y > y0 && y < y1) return id
  }
  return null
}
function hover(id) {
  if (id === state.hover) return
  state.hover = id
  for (const a of document.querySelectorAll('.parca a')) a.classList.toggle('on', a.hash === '#' + id)
  canvas.style.cursor = id ? 'pointer' : ''
  wake()
}
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && !calm.matches) { tiltX = e.offsetX / W - .5; tiltY = e.offsetY / H - .5 }
  hover(hit(e))
})
canvas.addEventListener('pointerleave', () => { tiltX = tiltY = 0; hover(null) })
canvas.addEventListener('click', e => { const id = hit(e); if (id) $(id).scrollIntoView() })
for (const a of document.querySelectorAll('.parca a')) { a.addEventListener('pointerenter', () => hover(a.hash.slice(1))); a.addEventListener('pointerleave', () => hover(null)) }
for (const li of document.querySelectorAll('.vida li')) {
  li.addEventListener('pointerenter', () => { state.vida = +li.dataset.vida; wake() })
  li.addEventListener('pointerleave', () => { state.vida = -1; wake() })
}
addEventListener('scroll', measure, { passive: true })
document.addEventListener('visibilitychange', wake)
// resizing clears the canvas: draw again before the browser paints, so folding or turning never flashes
new ResizeObserver(() => { resize(); cancelAnimationFrame(raf); frame(performance.now()) }).observe(canvas)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', colors)

/* ---------- controls ---------- */

// Same program as the RetroProc demo; registers after each step.
const PROGRAM = [
  { ax: '0000', bx: '0000' }, { ax: '1234', bx: '0000' }, { ax: '1234', bx: '0056' }, { ax: '128A', bx: '0056' },
]
const CODE = ['mov ax, 1234h', 'mov bx, 0056h', 'add ax, bx']
function cpu(step) {
  state.cpu = clamp(step, 0, 3)
  $('kod').innerHTML = CODE.map((l, i) => `<span${i === state.cpu - 1 ? ' class="on"' : ''}>${l}</span>`).join('')
  $('geri').disabled = state.cpu === 0; $('ileri').disabled = state.cpu === 3
  print.ic(); wake()
}
$('ileri').addEventListener('click', e => { cpu(state.cpu + 1); show(e.target) })
$('geri').addEventListener('click', e => { cpu(state.cpu - 1); show(e.target) })

// the tab, search results and shared links follow the language too
function head() {
  document.title = tr('Emir Bera Soğuk | Linux, güvenlik ve açık kaynak', 'Emir Bera Soğuk | Linux, security and open source')
  const d = tr('Kocaeli Üniversitesi Bilgisayar Mühendisliği öğrencisi. Linux araçları yazıyor, güvenlik testleri yapıyor.', 'Computer engineering student at Kocaeli University. Builds Linux tools and does security testing.')
  for (const m of document.querySelectorAll('[name=description], [property="og:description"]')) m.content = d
  document.querySelector('[property="og:title"]').content = document.title
  document.querySelector('.kose').setAttribute('aria-label', tr('Hızlı erişim', 'Quick links'))
  $('dil').setAttribute('aria-label', tr('English, dili değiştir', 'Türkçe, change language'))
}
function say(id, s, kind) { $(id).textContent = s; $(id).className = 'durum ' + kind }
function channel() {
  if (picked('kanal') === '6') say('kanal-d', tr('Yayında. Bu kart 6. kanalda erişim noktası açabiliyor.', 'On air. This card can host an access point on channel 6.'), 'iyi')
  else say('kanal-d', tr('Açılmaz: kart 48. kanala bağlanabilir ama yayın başlatması yasak (no-IR). 1–13 arasında bir kanala geç.', 'Blocked: the card may join channel 48 but is not allowed to start broadcasting there (no-IR). Move to a channel from 1 to 13.'), 'kotu')
  wake()
}
function scanText() {
  if (picked('tarama') === 'ham') say('lidar-d', tr(`${SCAN.pts.length} ölçüm. Bir kısmı gürültü, hiçbiri tek başına duvar demiyor.`, `${SCAN.pts.length} readings. Some are noise, and none of them says wall on its own.`), '')
  else say('lidar-d', tr(`${SCAN.walls.length} duvar bulundu: ${SCAN.pts.length} noktanın ${SCAN.on} tanesi bir doğruya oturuyor. Bu hesap şu an tarayıcında yapıldı.`, `${SCAN.walls.length} walls found: ${SCAN.on} of ${SCAN.pts.length} points sit on a line. Your browser just worked this out.`), 'iyi')
}
function bootText() {
  const b = state.boot
  if (!b) say('boot-d', tr('Akım diskten belleğe, işlemciye ve ekran kartına gidecek.', 'Power will travel from the drive to memory, the processor and the graphics chip.'), '')
  else if (!b.done) say('boot-d', tr('Açılıyor…', 'Booting…'), '')
  else if (b.ok) say('boot-d', tr('Açıldı. Sürücü yeni kernel’a uyuyor.', 'Booted. The driver matches the new kernel.'), 'iyi')
  else say('boot-d', tr('Ekran kartı sürücüsüz kaldı: elindeki modül eski kernel için derlenmiş. willitboot bunu kurulumdan önce söylerdi.', 'The graphics chip has no driver: the module was built for the old kernel. willitboot would have told you before the install.'), 'kotu')
}
// on a phone the sheet may cover the machine: slide it down until the result can be seen
function show(el) {
  if (!sheets) return
  const s = el.closest('section'), d = (s.querySelector('.durum') || el).getBoundingClientRect().bottom - innerHeight + 20
  if (d < 0 && s.getBoundingClientRect().top < innerHeight * .4) scrollBy({ top: d, behavior: calm.matches ? 'auto' : 'smooth' })
}
document.addEventListener('change', e => {
  const n = e.target.name
  show(e.target)
  if (n === 'kanal') channel()
  if (n === 'modul') { state.boot = null; print.ic(); bootText() }
  if (n === 'tarama') scanText()
  wake()
})
$('baslat').addEventListener('click', e => {
  show(e.target)
  const b = state.boot = { start: performance.now(), ok: picked('modul') === 'var', done: false }
  print.ic(); bootText(); wake()
  // finish on a timer: nothing is drawn once the section is out of view or without WebGL
  setTimeout(() => { if (state.boot !== b) return; b.done = true; print.ic(); bootText(); wake() }, calm.matches ? 0 : BOOT_MS)
})
$('dil').addEventListener('click', () => {
  root.lang = root.lang === 'tr' ? 'en' : 'tr'
  try { localStorage.lang = root.lang } catch {}
  channel(); bootText(); scanText(); head(); print.ic(); print.ka(); visitor(); measure()
})
if (gl) setup()
else root.classList.add('duz')
// phones drop the graphics context when memory runs short; build everything again when it returns
canvas.addEventListener('webglcontextlost', e => e.preventDefault())
canvas.addEventListener('webglcontextrestored', () => { for (const k in TEX) delete TEX[k]; setup(); resize(); colors(); for (const k in print) print[k]() })
head(); visitor(); setInterval(visitor, 1000)
resize(); colors(); cpu(2); print.ka(); print.bo(); channel(); bootText(); scanText()
document.fonts.load(FONT.xc, 'EMİRğ').then(() => document.fonts.load(FONT.body, 'aığ')).then(() => { for (const k in print) print[k](); wake() })
