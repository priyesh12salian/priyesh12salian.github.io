// Inside a mechanical watch: a 3D model drawn entirely in code.
// Units are millimetres. +z points out of the dial towards the viewer.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const labelBox = document.getElementById('labels');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  stage.classList.add('no-gl');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(30, 50, 60);
scene.add(key);
const camera = new THREE.PerspectiveCamera(26, 1, 1, 600);

/* ---------- textures drawn on canvases ---------- */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const stripeTex = canvasTex(128, (g, s) => {   // Geneva stripes
  const grad = g.createLinearGradient(0, 0, s, 0);
  grad.addColorStop(0, '#f2f3f5'); grad.addColorStop(.48, '#b9bdc4'); grad.addColorStop(.5, '#f2f3f5'); grad.addColorStop(1, '#b9bdc4');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
});
stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
stripeTex.repeat.set(1 / 2.8, 1 / 2.8);
stripeTex.rotation = 0.5;

const perlageTex = canvasTex(256, (g, s) => {   // circular graining
  g.fillStyle = '#c9ccd1'; g.fillRect(0, 0, s, s);
  const step = s / 4, r = step * .62;
  for (let row = -1; row < 6; row++) for (let col = -1; col < 6; col++) {
    const x = col * step + (row % 2 ? step / 2 : 0), y = row * step * .86;
    const grad = g.createRadialGradient(x - r * .25, y - r * .25, r * .1, x, y, r);
    grad.addColorStop(0, '#e9ebee'); grad.addColorStop(.7, '#c9ccd1'); grad.addColorStop(1, '#b3b7bd');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
});
perlageTex.wrapS = perlageTex.wrapT = THREE.RepeatWrapping;
perlageTex.repeat.set(10, 10);

const DIAL_R = 15.1;
const dialTex = canvasTex(1024, (g, s) => {
  const k = s / (DIAL_R * 2), c = s / 2;
  const bg = g.createRadialGradient(c, c * .8, s * .05, c, c, s * .55);
  bg.addColorStop(0, '#f7f5ef'); bg.addColorStop(1, '#e2dfd5');
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.strokeStyle = g.fillStyle = '#1c1b19'; g.lineCap = 'butt';
  const tick = (cx, cy, a, r0, r1, w) => {
    g.lineWidth = w * k; g.beginPath();
    g.moveTo(cx + Math.sin(a) * r0 * k, cy - Math.cos(a) * r0 * k);
    g.lineTo(cx + Math.sin(a) * r1 * k, cy - Math.cos(a) * r1 * k); g.stroke();
  };
  for (let i = 0; i < 60; i++) tick(c, c, i * TAU / 60, i % 5 ? 14.1 : 13.8, 14.6, i % 5 ? .1 : .2);
  for (let h = 0; h < 12; h++) {
    if (h === 6) continue;
    const a = h * TAU / 12;
    if (h === 0) { g.save(); g.translate(-.55 * k, 0); tick(c, c, 0, 10.6, 13.2, .55); g.translate(1.1 * k, 0); tick(c, c, 0, 10.6, 13.2, .55); g.restore(); }
    else tick(c, c, a, 11.0, 13.2, .6);
  }
  // small seconds at six o'clock
  const sx = c, sy = c + 7.5 * k;
  g.fillStyle = '#ece9e0'; g.beginPath(); g.arc(sx, sy, 3.5 * k, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(28,27,25,.13)'; g.lineWidth = 1;
  for (let r = .5; r < 3.4; r += .22) { g.beginPath(); g.arc(sx, sy, r * k, 0, TAU); g.stroke(); }
  g.strokeStyle = '#1c1b19';
  g.lineWidth = .08 * k; g.beginPath(); g.arc(sx, sy, 3.5 * k, 0, TAU); g.stroke();
  for (let i = 0; i < 60; i++) tick(sx, sy, i * TAU / 60, i % 5 ? 3.05 : 2.75, 3.4, i % 5 ? .06 : .12);
  g.fillStyle = '#1c1b19'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${.95 * k}px Georgia, serif`;
  const word = 'AUTOMATIC', sp = 1.02 * k;
  [...word].forEach((ch, i) => g.fillText(ch, c + (i - (word.length - 1) / 2) * sp, c - 5.6 * k));
});

/* ---------- materials ---------- */
const M = {
  steel: new THREE.MeshStandardMaterial({ color: 0xdfe2e5, metalness: 1, roughness: .16 }),
  satin: new THREE.MeshStandardMaterial({ color: 0xd3d6da, metalness: 1, roughness: .36 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xd2a94f, metalness: 1, roughness: .3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe0bb62, metalness: 1, roughness: .24 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x8b94a1, metalness: 1, roughness: .26 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x1f3fae, metalness: 1, roughness: .26 }),
  spring: new THREE.MeshStandardMaterial({ color: 0x5d6f95, metalness: 1, roughness: .3, side: THREE.DoubleSide }),
  hair: new THREE.MeshStandardMaterial({ color: 0x2c4fc4, metalness: 1, roughness: .3, side: THREE.DoubleSide }),
  ruby: new THREE.MeshPhysicalMaterial({ color: 0xc4103c, metalness: 0, roughness: .08, clearcoat: 1, emissive: 0x3d0010 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: .02, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide }),
  dial: new THREE.MeshStandardMaterial({ map: dialTex, metalness: .25, roughness: .5 }),
  dialEdge: new THREE.MeshStandardMaterial({ color: 0xd9d6cc, metalness: .3, roughness: .5 }),
  plate: new THREE.MeshStandardMaterial({ map: perlageTex, metalness: 1, roughness: .34 }),
  plateEdge: new THREE.MeshStandardMaterial({ color: 0xc6c9ce, metalness: 1, roughness: .34 }),
  bridge: new THREE.MeshStandardMaterial({ map: stripeTex, metalness: 1, roughness: .3 }),
};

/* ---------- groups: one per layer of the watch ---------- */
const root = new THREE.Group();
scene.add(root);
const G = {};
// "off" is where the layer sits along the axis in the fully exploded view
[['crystal', 31], ['hands', 25], ['dial', 20], ['motion', 15.5], ['case', 6], ['mainplate', -3], ['barrel', -7], ['train', -7],
 ['escape', -7], ['balance', -7], ['bridges', -12.5], ['rotor', -17], ['caseback', -22]].forEach(([n, off]) => {
  const g = new THREE.Group(); g.name = n; g.userData = { off, vis: 1, z: 0 }; root.add(g); G[n] = g;
});

const add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const disc = (r, h, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2);   // axis along z
const sub = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

function holes(shape, n, hub, rimIn, gap) {
  for (let i = 0; i < n; i++) {
    const a0 = i * TAU / n + gap, a1 = (i + 1) * TAU / n - gap, h = new THREE.Path();
    h.absarc(0, 0, rimIn, a0, a1, false); h.absarc(0, 0, hub, a1, a0, true); h.closePath();
    shape.holes.push(h);
  }
}
// Spur gear with N teeth and pitch radius r. A tooth is centred on angle 0.
function gearGeo(N, r, thick, o = {}) {
  const m = 2 * r / N, tip = r + m * .9, rootR = r - m, p = TAU / N, s = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    const c = i * p;
    [[rootR, -.3], [tip, -.13], [tip, .13], [rootR, .3]].forEach(([rad, f], j) => {
      const a = c + f * p, x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      (i === 0 && j === 0) ? s.moveTo(x, y) : s.lineTo(x, y);
    });
  }
  s.closePath();
  if (o.spokes) holes(s, o.spokes, o.hub || r * .22, rootR - (o.rim || r * .13), o.gap || .16);
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -thick / 2);
}
function wheelGeo(rOut, thick, spokes, hub, rimIn, gap) {
  const s = new THREE.Shape(); s.absarc(0, 0, rOut, 0, TAU, false);
  holes(s, spokes, hub, rimIn, gap);
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -thick / 2);
}
function polyGeo(pts, depth, bevel = 0) {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
  return new THREE.ExtrudeGeometry(s, bevel ? { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 } : { depth, bevelEnabled: false });
}
// A spiral band with a small rectangular section. "twist" turns the inner end while the outer end stays put.
function spiral(n, turns, r0, r1, z0, z1, t) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) {
    const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4;
    idx.push(a, c, b, b, c, d);
  }
  geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const set = (twist) => {
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1), a = s * turns * TAU + (1 - s) * twist, r = r0 + s * (r1 - r0), cx = Math.cos(a), cy = Math.sin(a), ri = r - t / 2, ro = r + t / 2;
      pos.set([cx * ri, cy * ri, z0, cx * ri, cy * ri, z1, cx * ro, cy * ro, z1, cx * ro, cy * ro, z0], i * 12);
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  set(0);
  return { geo, set };
}
function jewel(parent, x, y, z, r = .42, chaton = false) {
  add(disc(r, .16, 20), M.ruby, parent, x, y, z);
  if (chaton) add(new THREE.TorusGeometry(r + .14, .12, 8, 24), M.gold, parent, x, y, z);
}
function screw(parent, x, y, z, r = .55, mat = M.blue) {
  const g = sub(parent, x, y, z); g.rotation.z = (x * 7 + y * 3) % 3;
  add(disc(r, .22, 20), mat, g);
  add(new THREE.BoxGeometry(r * 1.9, .1, .1), M.plateEdge, g, 0, 0, -.11);
  add(new THREE.BoxGeometry(r * 1.9, .1, .1), M.plateEdge, g, 0, 0, .11);
}

/* ---------- where each arbor sits on the plate (seen from the dial side) ---------- */
const P = { centre: [0, 0], barrel: [2.71, 5.82], third: [3.568, -4.349], fourth: [0, -7.5], escape: [-3.334, -5.575], pallet: [-4.85, -2.99], balance: [-7.5, 1.5] };
const dirTo = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
// rotation that makes a driven gear (NB teeth) mesh with a driver (NA teeth) whose tooth sits at angle 0
const meshPhase = (phi, NA, NB) => phi + Math.PI - Math.PI / NB + phi * NA / NB;
const arbors = [];   // { o, ratio, base } : rotation = base + ratio * escape-wheel angle
const arbor = (parent, at, z, ratio) => { const o = sub(parent, at[0], at[1], z); arbors.push({ o, ratio, base: 0 }); return o; };

/* crystal */
add(disc(15.3, .45, 64), M.glass, G.crystal, 0, 0, 3.45);

/* case */
{
  const prof = [[15.5, -6.0], [17.3, -6.3], [18.7, -5.0], [19.0, -1.2], [19.0, 1.2], [18.4, 2.7], [17.0, 3.5], [15.7, 3.7], [15.35, 3.3], [15.35, 2.2], [15.5, -6.0]];
  add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96).rotateX(Math.PI / 2), M.steel, G.case);
  const lug = [[15, 1.9], [19.6, 1.7], [22.4, .2], [23.8, -2.6], [23.9, -4.3], [22.6, -4.6], [20.6, -3.0], [15, -3.6]];
  [[1, 10], [1, -13.2], [-1, 13.2], [-1, -10]].forEach(([sy, x]) => {
    const g = polyGeo(lug, 3.0, .22);
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, sy, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(sy, 0, 0));
    g.applyMatrix4(basis); add(g, M.steel, G.case, x, 0, 0);
  });
  add(new THREE.CylinderGeometry(2.1, 2.1, 2.5, 26).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe2e5, metalness: 1, roughness: .25, flatShading: true }), G.case, 20.6, 0, -1.1);
  add(new THREE.CylinderGeometry(1.0, 1.0, 1.2, 20).rotateZ(Math.PI / 2), M.satin, G.case, 19.2, 0, -1.1);
}

/* hands: blued steel, pointing at 12 when the angle is zero */
const hand = {};
{
  const leaf = (len, w, tail) => polyGeo([[0, -tail], [w * .55, -tail * .3], [w, len * .34], [w * .1, len], [-w * .1, len], [-w, len * .34], [-w * .55, -tail * .3]], .14, .03).translate(0, 0, -.07);
  hand.h = sub(G.hands, 0, 0, 2.3); add(leaf(8.0, .78, 1.8), M.blue, hand.h); add(disc(1.0, .2, 28), M.blue, hand.h);
  hand.m = sub(G.hands, 0, 0, 2.6); add(leaf(12.3, .62, 2.2), M.blue, hand.m); add(disc(.85, .2, 28), M.blue, hand.m);
  add(disc(.5, .5, 20), M.steel, G.hands, 0, 0, 2.72);
  hand.s = sub(G.hands, P.fourth[0], P.fourth[1], 2.25);
  add(polyGeo([[-.1, -1.0], [.1, -1.0], [.05, 3.0], [-.05, 3.0]], .1).translate(0, 0, -.05), M.blue, hand.s); add(disc(.38, .16, 20), M.blue, hand.s);
}

/* dial */
add(disc(DIAL_R, .4, 96), M.dialEdge, G.dial, 0, 0, 1.8);
add(new THREE.CircleGeometry(DIAL_R, 96), M.dial, G.dial, 0, 0, 2.005);

/* motion works: 12 to 1 reduction for the hour hand, under the dial */
{
  const z = 1.0, mw = [4.8 * Math.cos(.5), 4.8 * Math.sin(.5)];
  const cannon = arbor(G.motion, P.centre, z, -1 / 600);
  add(gearGeo(12, 1.2, .4), M.brass, cannon); add(disc(.55, 1.5, 20), M.steel, cannon, 0, 0, .5);
  const minute = arbor(G.motion, mw, z, 1 / 1800);
  add(gearGeo(36, 3.6, .16, { spokes: 4, hub: .9 }), M.brass, minute).rotation.z = meshPhase(dirTo(P.centre, mw), 12, 36);
  add(gearGeo(10, .96, .5), M.brass, minute, 0, 0, .33); add(disc(.3, .9, 14), M.steel, minute, 0, 0, .1);
  const hour = arbor(G.motion, P.centre, z + .33, -1 / 7200);
  add(gearGeo(40, 3.84, .16, { spokes: 4, hub: 1.1 }), M.brass, hour).rotation.z = meshPhase(dirTo(mw, P.centre), 10, 40);
  add(disc(.85, .7, 24), M.brass, hour, 0, 0, .4);
}

/* mainplate */
{
  add(disc(14, .8, 96), M.plateEdge, G.mainplate, 0, 0, .2);
  add(new THREE.CircleGeometry(14, 96), M.plate, G.mainplate, 0, 0, .605);
  add(new THREE.CircleGeometry(14, 96).rotateY(Math.PI), M.plate, G.mainplate, 0, 0, -.205);
  ['centre', 'barrel', 'third', 'fourth', 'escape', 'pallet', 'balance'].forEach(n => jewel(G.mainplate, P[n][0], P[n][1], -.26, n === 'barrel' ? .7 : .42));
  [[-9.5, -8.2], [11.2, -6.5], [9.4, 9.2], [-4.2, 12.3], [-12.2, 5.6]].forEach(([x, y]) => add(disc(.75, .5, 20), M.brass, G.mainplate, x, y, -.4));
}

/* mainspring barrel: 72 teeth, open at the back so the spring shows */
{
  const b = arbor(G.barrel, P.barrel, 0, 1 / 3600);
  add(gearGeo(72, 5.5, .3), M.brass, b, 0, 0, -1.25);
  add(new THREE.CylinderGeometry(5.0, 5.0, 1.2, 64, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd2a94f, metalness: 1, roughness: .3, side: THREE.DoubleSide }), b, 0, 0, -1.7);
  add(disc(5.0, .12, 64), M.brass, b, 0, 0, -1.12);
  add(spiral(560, 11, 1.2, 4.7, -1.25, -2.2, .15).geo, M.spring, b);
  add(disc(1.0, 1.5, 24), M.steel, b, 0, 0, -1.7);
}

/* gear train: centre, third and fourth wheels */
{
  const c = arbor(G.train, P.centre, 0, -1 / 600);
  add(gearGeo(12, .917, .5), M.steel, c, 0, 0, -1.25).rotation.z = meshPhase(dirTo(P.barrel, P.centre), 72, 12);
  add(gearGeo(80, 5.0, .16, { spokes: 5, hub: .9 }), M.brass, c, 0, 0, -2.6);
  add(disc(.3, 3.0, 14), M.steel, c, 0, 0, -1.8);
  const t = arbor(G.train, P.third, 0, 1 / 75);
  add(gearGeo(10, .625, .5), M.steel, t, 0, 0, -2.6).rotation.z = meshPhase(dirTo(P.centre, P.third), 80, 10);
  add(gearGeo(75, 4.2, .16, { spokes: 5, hub: .7 }), M.brass, t, 0, 0, -1.8);
  add(disc(.22, 3.0, 14), M.steel, t, 0, 0, -1.8);
  const f = arbor(G.train, P.fourth, 0, -1 / 10);
  add(gearGeo(10, .56, .5), M.steel, f, 0, 0, -1.8).rotation.z = meshPhase(dirTo(P.third, P.fourth), 75, 10);
  add(gearGeo(70, 3.5, .16, { spokes: 5, hub: .6 }), M.brass, f, 0, 0, -1.2);
  add(disc(.2, 3.0, 14), M.steel, f, 0, 0, -1.8);
}

/* escapement: 15-tooth escape wheel and the pallet fork */
let fork;
const FORK_BASE = dirTo(P.pallet, P.balance);
{
  const e = arbor(G.escape, P.escape, 0, 1);
  add(gearGeo(7, .35, .5), M.steel, e, 0, 0, -1.2).rotation.z = meshPhase(dirTo(P.fourth, P.escape), 70, 7);
  const s = new THREE.Shape(), N = 15, p = TAU / N;
  for (let i = 0; i < N; i++) {   // club teeth, leaning the way the wheel turns
    [[1.5, -.34], [2.0, .16], [2.0, .3], [1.5, .12]].forEach(([r, fr], j) => {
      const a = i * p + fr * p, x = Math.cos(a) * r, y = Math.sin(a) * r;
      (i === 0 && j === 0) ? s.moveTo(x, y) : s.lineTo(x, y);
    });
  }
  s.closePath(); holes(s, 5, .38, 1.28, .2);
  const wheel = add(new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: false }).translate(0, 0, -.1), M.dark, e, 0, 0, -2.1);
  wheel.rotation.z = dirTo(P.escape, P.pallet) + 1.12;
  add(disc(.18, 1.6, 12), M.steel, e, 0, 0, -1.7);

  fork = sub(G.escape, P.pallet[0], P.pallet[1], -2.1);
  add(new THREE.BoxGeometry(3.7, .3, .2), M.dark, fork, 1.95, 0, 0);          // lever
  [-1, 1].forEach(sgn => {
    add(new THREE.BoxGeometry(.7, .2, .2), M.dark, fork, 4.0, sgn * .3, 0);     // fork horns
    const arm = add(new THREE.BoxGeometry(2.3, .3, .2), M.dark, fork, -.75, sgn * .95, 0); arm.rotation.z = -sgn * .9;
    const pal = add(new THREE.BoxGeometry(.75, .32, .3), M.ruby, fork, -1.72, sgn * 1.72, 0); pal.rotation.z = sgn * .35;
  });
  add(disc(.4, .3, 18), M.dark, fork);
}

/* balance wheel and hairspring */
let balance, hairSet;
{
  balance = sub(G.balance, P.balance[0], P.balance[1], 0);
  add(wheelGeo(4.5, .34, 3, .62, 3.95, .1), M.gold, balance, 0, 0, -2.9);
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + .26; add(disc(.26, .5, 12), M.gold, balance, Math.cos(a) * 4.5, Math.sin(a) * 4.5, -2.9); }
  add(disc(.2, 2.3, 12), M.steel, balance, 0, 0, -2.3);
  add(disc(1.0, .14, 28), M.dark, balance, 0, 0, -2.32);                          // roller table
  const pin = dirTo(P.balance, P.pallet);
  add(disc(.13, .42, 10), M.ruby, balance, Math.cos(pin) * .88, Math.sin(pin) * .88, -2.12);   // impulse pin
  const hs = spiral(400, 10, .5, 2.95, -3.16, -3.32, .07);
  hairSet = hs.set;
  add(hs.geo, M.hair, sub(G.balance, P.balance[0], P.balance[1], 0));
  add(disc(.4, .2, 16), M.gold, balance, 0, 0, -3.24);                             // collet
}

/* bridges: barrel bridge, train bridge and balance cock */
{
  const rad = d => d * Math.PI / 180;
  const arc = (a0, a1, r = 13.6, c = [0, 0], n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = rad(a0 + (a1 - a0) * i / n); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
  const C = P.balance, NOTCH = 6.2;                       // the plate is cut away in a circle around the balance
  const Z = -3.9, bridge = (pts) => add(polyGeo(pts, .5, .09), M.bridge, G.bridges, 0, 0, Z + .09);
  bridge([...arc(-19, 140), ...arc(112, -33.5, NOTCH, C)]);                 // barrel bridge
  bridge([...arc(198, 339), ...arc(-36.5, -133.6, NOTCH, C)]);              // train bridge
  bridge([...arc(152, 186, 13.5), [-9.6, .2], ...arc(-100, 100, 1.25, C), [-9.6, 3.6]]);   // balance cock
  const top = Z - .06;
  ['centre', 'third', 'fourth', 'escape', 'balance'].forEach(n => jewel(G.bridges, P[n][0], P[n][1], top, n === 'balance' ? .5 : .42, true));
  jewel(G.bridges, P.barrel[0], P.barrel[1], top, .8, true);
  [[9.8, 7.6], [11.6, -1.2], [-5.2, 10.6], [9.4, -7.4], [-3.4, -11.6], [3.6, -11.6], [-12.3, 2.6]].forEach(([x, y]) => screw(G.bridges, x, y, top));
}

/* rotor */
let rotor;
{
  rotor = sub(G.rotor, 0, 0, 0);
  const s = new THREE.Shape();
  s.absarc(0, 0, 13.3, Math.PI, TAU, false); s.lineTo(2.6, 0); s.absarc(0, 0, 2.6, 0, Math.PI, false); s.closePath();
  [[Math.PI + .22, 1.5 * Math.PI - .1], [1.5 * Math.PI + .1, TAU - .22]].forEach(([a0, a1]) => {
    const h = new THREE.Path(); h.absarc(0, 0, 10.2, a0, a1, false); h.absarc(0, 0, 4.2, a1, a0, true); h.closePath(); s.holes.push(h);
  });
  add(new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false, curveSegments: 40 }), M.bridge, rotor, 0, 0, -4.75);
  const rim = new THREE.Shape(); rim.absarc(0, 0, 13.3, Math.PI, TAU, false); rim.absarc(0, 0, 11.0, TAU, Math.PI, true); rim.closePath();
  add(new THREE.ExtrudeGeometry(rim, { depth: .75, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2, curveSegments: 40 }), M.gold, rotor, 0, 0, -5.15);
  add(disc(1.5, .5, 28), M.steel, rotor, 0, 0, -4.7);
  for (let i = 0; i < 3; i++) screw(rotor, Math.cos(i * TAU / 3) * .85, Math.sin(i * TAU / 3) * .85, -4.98, .3, M.steel);
}

/* caseback with a sapphire window */
{
  const prof = [[12.6, -5.75], [15.45, -5.75], [15.45, -6.15], [14.6, -6.6], [12.6, -6.6], [12.6, -5.75]];
  add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96).rotateX(Math.PI / 2), M.satin, G.caseback);
  add(disc(12.65, .35, 64), M.glass, G.caseback, 0, 0, -6.2);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3; add(new THREE.BoxGeometry(1.2, .5, .2), M.steel, G.caseback, Math.cos(a) * 14, Math.sin(a) * 14, -6.6).rotation.z = a + Math.PI / 2; }
}

/* give every layer its own copies of the materials so it can fade on its own */
Object.values(G).forEach(g => {
  const map = new Map(); g.userData.mats = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    if (!map.has(o.material)) { const c = o.material.clone(); c.userData = { base: c.opacity, glass: c.transparent }; map.set(o.material, c); g.userData.mats.push(c); }
    o.material = map.get(o.material);
  });
});

/* ---------- one camera pose and one set of visible layers per section ---------- */
const ALL = Object.keys(G);
const MOVE = ['mainplate', 'barrel', 'train', 'escape', 'balance'];
const S = [
  { name: 'The watch', show: ALL, gap: 0, yaw: -22, pitch: 12, dist: 116, at: [0, -1, -1],
    labels: [['Crown', 'case', [21.5, 0, -1]], ['Small seconds', 'hands', [0, -7.5, 2.4]]] },
  { name: 'Thirteen layers', show: ALL, gap: 1, yaw: -64, pitch: 14, dist: 178, at: [0, 0, 4],
    labels: [['Crystal', 'crystal', [0, 15, 3.4]], ['Case', 'case', [0, 19, 0]], ['Hands', 'hands', [0, 9, 2.6]], ['Dial', 'dial', [0, 15, 1.8]], ['Motion works', 'motion', [3, 6, 1]], ['Mainplate', 'mainplate', [0, 14, 0]], ['Gear train', 'train', [0, -11, -1.5]], ['Bridges', 'bridges', [0, 13.5, -3.7]], ['Rotor', 'rotor', [0, -13, -4.8]], ['Caseback', 'caseback', [0, 15.4, -6.2]]] },
  { name: 'Crystal and case', show: ['crystal', 'case', 'dial', 'hands'], gap: 0, lift: { crystal: 8 }, yaw: -42, pitch: 20, dist: 130, at: [0, 0, 1],
    labels: [['Sapphire crystal', 'crystal', [0, 15.2, 3.5]], ['Bezel', 'case', [-12.5, 12.5, 3.4]], ['Lug', 'case', [11.6, -24, -1.5]], ['Crown', 'case', [21.5, 0, -1]]] },
  { name: 'Dial', show: ['dial', 'hands'], focus: 'dial', gap: .5, yaw: -16, pitch: 8, dist: 90, at: [0, 0, 2],
    labels: [['Minute track', 'dial', [10.2, 10.2, 2]], ['Hour marker', 'dial', [-12.2, 0, 2]], ['Small seconds', 'dial', [3.2, -8.6, 2]]] },
  { name: 'Hands', show: ['dial', 'hands'], focus: 'dial', gap: .6, yaw: -34, pitch: 40, dist: 86, at: [0, 0, 3],
    labels: [['Hour hand', 'hands', [0, 0, 2.3], 'h'], ['Minute hand', 'hands', [0, 0, 2.6], 'm'], ['Seconds hand', 'hands', [0, -7.5, 2.3]]] },
  { name: 'Motion works', show: ['motion', 'mainplate'], focus: 'mainplate', gap: 0, yaw: -24, pitch: 40, dist: 52, at: [1.6, .6, 1],
    labels: [['Cannon pinion', 'motion', [0, 0, 1.9]], ['Minute wheel', 'motion', [4.2, 4.9, 1.1]], ['Hour wheel', 'motion', [-3.5, -1.2, 1.4]]] },
  { name: 'Mainplate', show: ['mainplate'], gap: 0, yaw: 152, pitch: 20, dist: 72, at: [0, 0, 0],
    labels: [['Jewel', 'mainplate', [0, 0, -.3]], ['Perlage', 'mainplate', [8, -4, -.2]], ['Bridge post', 'mainplate', [9.4, 9.2, -.6]]] },
  { name: 'Mainspring', show: ['mainplate', 'barrel'], gap: 0, yaw: 150, pitch: 34, dist: 56, at: [2.7, 5.2, -1.5],
    labels: [['Mainspring', 'barrel', [2.71, 3.0, -2.2]], ['Barrel teeth', 'barrel', [8.1, 6.6, -1.25]], ['Arbor', 'barrel', [2.71, 5.82, -2.45]]] },
  { name: 'Gear train', show: ['mainplate', 'barrel', 'train', 'escape'], gap: 0, yaw: 158, pitch: 30, dist: 64, at: [.5, -.6, -1.6],
    labels: [['Barrel', 'barrel', [5.5, 9.5, -2.2]], ['Centre wheel', 'train', [-2.2, 2.6, -2.6]], ['Third wheel', 'train', [6.6, -5.6, -1.8]], ['Fourth wheel', 'train', [.6, -10.2, -1.2]], ['Escape wheel', 'escape', [-3.33, -5.58, -2.1]]] },
  { name: 'Escapement', show: ['mainplate', 'escape', 'balance'], gap: 0, yaw: 172, pitch: 40, dist: 34, at: [-4.6, -3.4, -2.1], slow: true,
    labels: [['Escape wheel', 'escape', [-2.4, -6.9, -2.1]], ['Pallet fork', 'escape', [-5.7, -1.6, -2.1]], ['Ruby pallet', 'escape', [-3.1, -2.6, -2.1]]] },
  { name: 'Balance', show: ['mainplate', 'escape', 'balance'], gap: 0, yaw: 196, pitch: 34, dist: 46, at: [-7.0, .6, -2.8], slow: true,
    labels: [['Balance wheel', 'balance', [-11.9, 1.5, -2.9]], ['Hairspring', 'balance', [-7.5, 3.9, -3.3]], ['Impulse pin', 'balance', [-6.9, .9, -2.1]]] },
  { name: 'Bridges', show: [...MOVE, 'bridges'], gap: 0, lift: { bridges: -4.5 }, yaw: 150, pitch: 26, dist: 92, at: [0, 0, -3.4],
    labels: [['Barrel bridge', 'bridges', [6.5, 8.5, -3.95]], ['Train bridge', 'bridges', [3.5, -8.5, -3.95]], ['Balance cock', 'bridges', [-11.3, 2.2, -3.95]]] },
  { name: 'Rotor', show: [...MOVE, 'bridges', 'rotor'], gap: 0, lift: { rotor: -4.5 }, yaw: 152, pitch: 22, dist: 92, at: [0, 0, -4.6],
    labels: [['Rotor', 'rotor', [0, -7, -4.75], 'r'], ['Heavy rim', 'rotor', [0, -12.2, -5.2], 'r']] },
  { name: 'Caseback', show: ALL, gap: 0, lift: { caseback: -9 }, yaw: 150, pitch: 16, dist: 132, at: [0, 0, -5],
    labels: [['Sapphire window', 'caseback', [5, 5, -6.3]], ['Caseback ring', 'caseback', [0, 14.2, -6.5]]] },
  { name: 'Back together', show: ALL, gap: 0, yaw: 202, pitch: 10, dist: 116, at: [0, -1, -1], labels: [] },
];

// labels are plain HTML positioned over the canvas
S.forEach((st, i) => {
  st.els = st.labels.map(([text]) => { const el = document.createElement('span'); el.className = 'lab'; el.textContent = text; el.dataset.s = i; labelBox.appendChild(el); return el; });
});

const cur = { yaw: S[0].yaw, pitch: S[0].pitch, dist: S[0].dist, at: new THREE.Vector3(...S[0].at) };
const user = { yaw: 0, pitch: 0 };
let active = -1, userSlow = null, running = !reduced;
const figEl = document.getElementById('fig'), runBtn = document.getElementById('run'), slowBtn = document.getElementById('slow');

function setActive(i) {
  if (i === active) return;
  active = i; user.yaw = 0; user.pitch = 0;
  const st = S[i];
  ALL.forEach(n => {
    const g = G[n], on = st.show.includes(n);
    g.userData.tv = on ? 1 : 0;
    g.userData.tz = st.lift && n in st.lift ? st.lift[n] : st.gap * (g.userData.off - (st.focus ? G[st.focus].userData.off : 0));
  });
  figEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + S.length + ' · ' + st.name;
  labelBox.querySelectorAll('.lab').forEach(el => el.classList.toggle('on', +el.dataset.s === i));
  syncButtons();
}
const isSlow = () => userSlow == null ? !!S[active].slow : userSlow;
function syncButtons() {
  runBtn.textContent = running ? 'Pause' : 'Run'; runBtn.setAttribute('aria-pressed', String(!running));
  slowBtn.setAttribute('aria-pressed', String(isSlow()));
}
runBtn.addEventListener('click', () => { running = !running; syncButtons(); });
slowBtn.addEventListener('click', () => { userSlow = !isSlow(); syncButtons(); });

/* which section is being read */
const sections = [...document.querySelectorAll('section[data-s]')];
function pickSection() {
  const vh = window.innerHeight, sb = stage.getBoundingClientRect();
  const stacked = sb.width > window.innerWidth * .9;           // phone layout: stage on top, text under it
  const line = stacked ? sb.bottom + (vh - sb.bottom) * .45 : vh * .55;
  let i = 0;
  sections.forEach((s, n) => { if (s.getBoundingClientRect().top < line) i = n; });
  setActive(i);
}
let ticking = false;
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; pickSection(); }); } }, { passive: true });

/* drag to turn */
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; if (!drag.touch) canvas.setPointerCapture(e.pointerId); stage.classList.add('dragging'); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  user.yaw -= (e.clientX - drag.x) * .35;
  if (!drag.touch) user.pitch = Math.max(-60, Math.min(60, user.pitch + (e.clientY - drag.y) * .3));
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = () => { drag = null; stage.classList.remove('dragging'); };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('keydown', e => {
  const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
  if (!k) return; e.preventDefault(); user.yaw += k[0]; user.pitch = Math.max(-60, Math.min(60, user.pitch + k[1]));
});

/* size */
let W = 1, H = 1;
function resize() {
  W = stage.clientWidth; H = canvas.clientHeight || stage.clientHeight;
  renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  pickSection();
}
new ResizeObserver(resize).observe(canvas);

/* hands start at the visitor's local time */
const now0 = new Date();
const secs0 = now0.getSeconds() + now0.getMilliseconds() / 1000, mins0 = now0.getMinutes() + secs0 / 60, hrs0 = (now0.getHours() % 12) + mins0 / 60;
const handBase = { s: -secs0 / 60 * TAU, m: -mins0 / 60 * TAU, h: -hrs0 / 12 * TAU };

/* ---------- the loop ---------- */
const BEATS = 5;                    // 18,000 beats an hour
const HALF_TOOTH = TAU / 30;        // the 15-tooth escape wheel moves half a tooth per beat
const smooth = x => x * x * (3 - 2 * x);
const v = new THREE.Vector3();
let sim = 0, last = performance.now(), wall = 0;

function frame(t) {
  const real = Math.max(0, (t - last) / 1000), dt = Math.min(.1, real); last = t; wall += dt;
  // the mechanism follows real elapsed time, so the hands stay right even after the tab was in the background
  if (running) sim += real * (isSlow() ? .06 : 1);

  // mechanism: the balance swings, the fork follows its pin, the escape wheel steps, everything else is geared to that
  const u = sim * BEATS, k = Math.round(u), p = Math.max(0, Math.min(1, (u - k) / .14 + .5));
  const E = (k + smooth(p)) * HALF_TOOTH;
  const swing = 3.5 * Math.sin(Math.PI * u);
  balance.rotation.z = swing; hairSet(swing);
  fork.rotation.z = FORK_BASE - Math.max(-1, Math.min(1, swing / .42)) * .085;
  arbors.forEach(a => { a.o.rotation.z = a.base + a.ratio * E; });
  hand.s.rotation.z = handBase.s - E / 10;
  hand.m.rotation.z = handBase.m - E / 600;
  hand.h.rotation.z = handBase.h - E / 7200;
  rotor.rotation.z = reduced ? 0 : .5 * Math.sin(wall * .9) + .25 * Math.sin(wall * .37);

  // ease layers and camera towards the active section
  const st = S[active], e = reduced ? 1 : 1 - Math.exp(-dt * 4.2);
  ALL.forEach(n => {
    const g = G[n], d = g.userData;
    d.vis += (d.tv - d.vis) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
    d.z += (d.tz - d.z) * e; g.position.z = d.z;
    const vis = d.vis < .004 ? 0 : d.vis > .996 ? 1 : d.vis;
    g.visible = vis > 0;
    d.mats.forEach(m => { m.opacity = m.userData.base * vis; m.transparent = m.userData.glass || vis < 1; m.depthWrite = !m.userData.glass && vis > .5; });
  });
  const fit = Math.max(1, 1.05 / camera.aspect);
  cur.yaw += (st.yaw - cur.yaw) * e; cur.pitch += (st.pitch - cur.pitch) * e; cur.dist += (st.dist * fit - cur.dist) * e;
  cur.at.lerp(v.set(...st.at), e);
  const yaw = (cur.yaw + user.yaw + (reduced ? 0 : 3 * Math.sin(wall * .35))) * Math.PI / 180, pitch = (cur.pitch + user.pitch) * Math.PI / 180;
  camera.position.set(cur.at.x + cur.dist * Math.sin(yaw) * Math.cos(pitch), cur.at.y + cur.dist * Math.sin(pitch), cur.at.z + cur.dist * Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(cur.at);
  renderer.render(scene, camera);

  // labels follow their parts
  st.labels.forEach(([, gname, pos, follow], i) => {
    const g = G[gname];
    v.set(pos[0], pos[1], pos[2]);
    if (follow === 'h') v.set(-Math.sin(hand.h.rotation.z) * 5.5, Math.cos(hand.h.rotation.z) * 5.5, pos[2]);
    if (follow === 'm') v.set(-Math.sin(hand.m.rotation.z) * 9, Math.cos(hand.m.rotation.z) * 9, pos[2]);
    if (follow === 'r') v.applyAxisAngle(new THREE.Vector3(0, 0, 1), rotor.rotation.z);
    v.z += g.position.z; v.project(camera);
    const x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H, el = st.els[i];
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.classList.toggle('flip', x > W * .6);
    el.style.opacity = g.userData.vis > .9 && Math.abs(g.userData.tz - g.userData.z) < 1.5 ? 1 : 0;
  });
  requestAnimationFrame(frame);
}

resize();
if (active < 0) setActive(0);
stage.classList.add('ready');
window.__watch = { S, G, setActive };   // handy for testing from the console
requestAnimationFrame(frame);
