// Built-ins from the LL Design elevations (sheets 002-018) and furniture staged from the design boards.
import * as THREE from 'three';
import { Xf, rounded, box, addColl } from './build.js';

export const LIGHTS = [];   // [x, y, z, intensity, distance, roomId]
export const PLANTS = [];   // where real plant models go: { top, base, h, potR, kind }
let PB = null;              // batch holding the simple stand-in foliage, hidden once the plant models load
const PI = Math.PI, FACE_S = 0, FACE_N = PI, FACE_E = PI / 2, FACE_W = -PI / 2;

const cyl = (rt, rb, h, s = 20, open = false, t0 = 0, tl = PI * 2) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open, t0, tl);
const sph = (r, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);

// ---------- cabinetry primitives (local frame: back at z=0, front faces +z)
function front(f, mat, a, b, y0, y1, z, style = 'shaker', handle = 'none', hmat) {
  const g = 0.012;
  f.box(mat, a + g, y0 + g, z, b - g, y1 - g, z + 0.06);
  if (style === 'shaker') { // micro shaker: thin raised frame
    const w = 0.1, t = 0.018, zz = z + 0.06;
    f.box(mat, a + g, y0 + g, zz, a + g + w, y1 - g, zz + t); f.box(mat, b - g - w, y0 + g, zz, b - g, y1 - g, zz + t);
    f.box(mat, a + g + w, y1 - g - w, zz, b - g - w, y1 - g, zz + t); f.box(mat, a + g + w, y0 + g, zz, b - g - w, y0 + g + w, zz + t);
  } else if (style === 'plank') {
    const n = Math.max(3, Math.round((b - a) / 0.28));
    for (let k = 1; k < n; k++) { const x = a + (b - a) * k / n; f.box(hmat && hmat.isMaterial ? mat : mat, x - 0.008, y0 + g, z + 0.06, x + 0.008, y1 - g, z + 0.066); }
  }
  const hz = z + (style === 'shaker' ? 0.1 : 0.08);
  if (handle === 'bar') { const L = Math.min(0.9, (b - a) * 0.45), cx = (a + b) / 2, cy = y1 - Math.min(0.25, (y1 - y0) / 2); f.box(hmat, cx - L / 2, cy - 0.015, hz, cx + L / 2, cy + 0.015, hz + 0.04); }
  if (handle === 'vl' || handle === 'vr') { const x = handle === 'vl' ? a + 0.15 : b - 0.15, L = Math.min(1.2, (y1 - y0) * 0.4); const cy = (y1 - y0) < 4 ? (y0 + y1) / 2 : y0 + 3.2; f.box(hmat, x - 0.015, cy - L / 2, hz, x + 0.015, cy + L / 2, hz + 0.04); }
  if (handle === 'knob') { f.geo(sph(0.04, 10, 8), hmat, a + 0.15, y1 - 0.2, hz + 0.02); }
  // upper cabinets (doors above ~4 ft): hardware at the BOTTOM of the door, on the opening edge
  if (handle === 'knobLowL' || handle === 'knobLowR') { f.geo(sph(0.04, 10, 8), hmat, handle === 'knobLowL' ? a + 0.15 : b - 0.15, y0 + 0.2, hz + 0.02); }
  if (handle === 'barLow') { const L = Math.min(0.9, (b - a) * 0.45), cx = (a + b) / 2, cy = y0 + Math.min(0.25, (y1 - y0) / 2); f.box(hmat, cx - L / 2, cy - 0.015, hz, cx + L / 2, cy + 0.015, hz + 0.04); }
}
// base cabinet run with segments [{w, k}] k: door, doors2, dr2, dr3, pull, blank, open, dw, app
// a slab with rectangular holes cut through it (holes: [[xa, xb, za, zb]], non-overlapping in x)
function cutSlab(f, mat, xa, xb, za, zb, ya, yb, holes, skip = '') {
  const xs = [xa, xb]; for (const h of holes) xs.push(h[0], h[1]); xs.sort((p, q) => p - q);
  for (let i = 0; i < xs.length - 1; i++) {
    const p = xs[i], q = xs[i + 1]; if (q - p < 1e-4) continue;
    const h = holes.find(o => o[0] <= p + 1e-4 && o[1] >= q - 1e-4);
    if (!h) { f.box(mat, p, ya, za, q, yb, zb, skip); continue; }
    if (h[2] > za + 1e-4) f.box(mat, p, ya, za, q, yb, h[2], skip);
    if (h[3] < zb - 1e-4) f.box(mat, p, ya, h[3], q, yb, zb, skip);
  }
}
// undermount basin under a hole [xa, xb, za, zb]: walls, floor and drain hang below the top at yTop
function basin(f, M, [xa, xb, za, zb], yTop, deep = 0.5, mat = M.porcelainWhite) {
  const t = 0.03, yb = yTop - deep;
  f.box(mat, xa, yb, za, xb, yb + t, zb);
  f.box(mat, xa, yb, za, xa + t, yTop, zb); f.box(mat, xb - t, yb, za, xb, yTop, zb);
  f.box(mat, xa, yb, za, xb, yTop, za + t); f.box(mat, xa, yb, zb - t, xb, yTop, zb);
  f.geo(cyl(0.07, 0.07, 0.012, 16), M.steel, (xa + xb) / 2, yb + t + 0.006, (za + zb) / 2);
}
function baseRun(f, M, { x0, depth = 2.0, h = 3.0, mat, top, topT = 0.125, segs, style = 'shaker', hmat, splash = 0, toe = 0.33, overhang = 0.08, noTop = false, sinks = [] }) {
  let x = x0;
  const x1 = x0 + segs.reduce((s, q) => s + q.w, 0);
  f.box(M.darkWood, x0, 0, 0, x1, toe, depth - 0.3);
  // sinks: [{x, w, z0, z1}] -> hole through the top, carcass lowered under it so the basin shows
  const holes = sinks.map(k => [k.x - k.w / 2, k.x + k.w / 2, k.z0, k.z1]), SD = 0.55;
  if (holes.length) { f.box(mat, x0, toe, 0, x1, h - topT - SD, depth - 0.06, 'pz'); cutSlab(f, mat, x0, x1, 0, depth - 0.06, h - topT - SD, h - topT, holes, 'pz'); }
  else f.box(mat, x0, toe, 0, x1, h - topT, depth - 0.06, 'pz');
  for (const s of segs) {
    const a = x, b = x + s.w, y0 = toe, y1 = h - topT;
    if (s.k === 'door') front(f, mat, a, b, y0, y1, depth - 0.06, style, s.h || 'vr', hmat);
    else if (s.k === 'doors2') { front(f, mat, a, (a + b) / 2, y0, y1, depth - 0.06, style, 'vr', hmat); front(f, mat, (a + b) / 2, b, y0, y1, depth - 0.06, style, 'vl', hmat); }
    else if (s.k === 'dr2' || s.k === 'dr3') { const n = s.k === 'dr2' ? 2 : 3; const hh = (y1 - y0) / n; for (let i = 0; i < n; i++) front(f, mat, a, b, y0 + i * hh, y0 + (i + 1) * hh, depth - 0.06, style, 'bar', hmat); }
    else if (s.k === 'pull') front(f, mat, a, b, y0, y1, depth - 0.06, 'flat', 'none', hmat);
    else if (s.k === 'blank') f.box(mat, a, y0, depth - 0.06, b, y1, depth - 0.0);
    else if (s.k === 'dw') { front(f, mat, a, b, y0, y1, depth - 0.06, style, 'bar', hmat); }
    else if (s.k === 'bev') { f.box(M.steel, a, y0, depth - 0.06, b, y1, depth); f.box(M.applianceGlass, a + 0.1, y0 + 0.15, depth, b - 0.1, y1 - 0.12, depth + 0.01); f.box(M.steel, b - 0.2, y0 + 0.5, depth + 0.01, b - 0.16, y1 - 0.5, depth + 0.07); }
    x = b;
  }
  if (!noTop) cutSlab(f, top, x0, x1, 0, depth + overhang, h - topT, h, holes);
  for (const hl of holes) basin(f, M, hl, h - topT + 0.002, SD - 0.02);
  if (splash) f.box(top, x0, h, 0, x1, h + splash, 0.06);
  return x1;
}
function uppers(f, M, { x0, segs, y0, y1, depth = 1.0, mat, style = 'shaker', hmat, glass = false, knob = true }) {
  let x = x0;
  for (const [i, w] of segs.entries()) {
    const a = x, b = x + w;
    f.box(mat, a, y0, 0, b, y1, depth - 0.06, 'pz');
    if (glass) { // glass door with thin frame
      const g = 0.012, fw = 0.12, z = depth - 0.06;
      f.box(mat, a + g, y0 + g, z, a + g + fw, y1 - g, z + 0.06); f.box(mat, b - g - fw, y0 + g, z, b - g, y1 - g, z + 0.06);
      f.box(mat, a + g, y0 + g, z, b - g, y0 + g + fw, z + 0.06); f.box(mat, a + g, y1 - g - fw, z, b - g, y1 - g, z + 0.06);
      f.with(f.glassB).box(M.glass, a + fw, y0 + fw, z + 0.02, b - fw, y1 - fw, z + 0.04);
      for (const yy of [y0 + (y1 - y0) / 3, y0 + 2 * (y1 - y0) / 3]) f.box(M.glass === mat ? mat : mat, a + 0.05, yy, 0.05, b - 0.05, yy + 0.04, depth - 0.1);
      f.geo(sph(0.035, 8, 6), hmat, b - 0.18, y0 + 0.25, depth + 0.03);
    } else front(f, mat, a, b, y0, y1, depth - 0.06, style, knob ? (i % 2 ? 'knobLowL' : 'knobLowR') : 'none', hmat);   // pairs: knobs at the meeting edges
    x = b;
  }
  return x;
}

// ---------- furniture kit
function sofa(f, M, { w, d = 3.2, h = 2.6, mat, seatH = 1.45, arms = true, legs = true, cushions = 3 }) {
  const arm = arms ? 0.55 : 0;
  if (legs) for (const [x, z] of [[-w / 2 + 0.25, 0.25], [w / 2 - 0.25, 0.25], [-w / 2 + 0.25, d - 0.25], [w / 2 - 0.25, d - 0.25]]) f.box(M.oak, x - 0.06, 0, z - 0.06, x + 0.06, 0.35, z + 0.06);
  f.rbox(mat, 0, 0.35 + (seatH - 0.35 - 0.4) / 2, d / 2, w, seatH - 0.35 - 0.4, d, 0.12);
  const cw = (w - arm * 2) / cushions;
  for (let i = 0; i < cushions; i++) {
    f.rbox(mat, -w / 2 + arm + cw * (i + 0.5), seatH - 0.2, d / 2 + 0.25, cw - 0.04, 0.45, d - 0.85, 0.18, 3);
    f.rbox(mat, -w / 2 + arm + cw * (i + 0.5), seatH + 0.5, 0.55, cw - 0.06, 1.25, 0.75, 0.25, 3);
  }
  f.rbox(mat, 0, (seatH + h) / 2 - 0.1, 0.25, w, h - seatH + 0.6, 0.5, 0.15);
  if (arms) { f.rbox(mat, -w / 2 + arm / 2, (0.35 + 2.1) / 2, d / 2, arm, 2.1 - 0.35, d, 0.2, 3); f.rbox(mat, w / 2 - arm / 2, (0.35 + 2.1) / 2, d / 2, arm, 2.1 - 0.35, d, 0.2, 3); }
  f.solid(-w / 2, 0, w / 2, d);
}
function pillow(f, mat, x, y, z, w = 1.5, h = 1.4, rx = 0, ry = 0) { f.geo(rounded(w, h, 0.45, 0.2, 3), mat, x, y, z, rx, ry, 0); }
function barrelChair(f, M, { mat, legMat }) { // curved boucle dining chair
  for (const [x, z] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.55], [0.6, 0.55]]) f.box(legMat, x - 0.05, 0, z - 0.05, x + 0.05, 1.5, z + 0.05);
  f.rbox(mat, 0, 1.55, 0.05, 1.65, 0.3, 1.55, 0.12, 3);
  f.geo(cyl(0.92, 0.88, 1.15, 28, true, PI * 0.15 + PI / 2, PI * 1.0), mat, 0, 2.2, 0.05);
  f.geo(new THREE.TorusGeometry(0.9, 0.09, 8, 28, PI), mat, 0, 2.78, 0.05, PI / 2, 0, PI);
  f.solid(-0.8, -0.8, 0.8, 0.8);
}
function table(f, M, { w, d, h = 2.5, top, leg = M.oak, round = false, pedestal = false }) {
  if (round) f.geo(cyl(w / 2, w / 2, 0.12, 40), top, 0, h - 0.06, 0); else f.rbox(top, 0, h - 0.07, 0, w, 0.14, d, 0.04, 2);
  if (pedestal) { f.geo(cyl(0.35, 0.55, h - 0.14, 20), leg, 0, (h - 0.14) / 2, 0); }
  else for (const [x, z] of [[-w / 2 + 0.25, -d / 2 + 0.25], [w / 2 - 0.25, -d / 2 + 0.25], [-w / 2 + 0.25, d / 2 - 0.25], [w / 2 - 0.25, d / 2 - 0.25]]) f.box(leg, x - 0.09, 0, z - 0.09, x + 0.09, h - 0.14, z + 0.09);
  f.solid(-w / 2, -d / 2, w / 2, d / 2);
}
function rug(f, mat, w, d) { f.box(mat, -w / 2, 0.006, -d / 2, w / 2, 0.035, d / 2); }
function lamp(f, M, x, y, z, { baseMat = M.ceramicDark, h = 1.6, r = 0.55 } = {}) {
  f.geo(sph(0.38, 16, 12), baseMat, x, y + 0.38, z, 0, 0, 0, 1, 1.15, 1);
  f.geo(cyl(0.03, 0.03, 0.5), M.brass, x, y + 1.0, z);
  f.geo(cyl(r * 0.75, r, 0.7, 24, true), M.shade, x, y + h - 0.1, z);
  f.geo(sph(0.12, 8, 6), M.bulb, x, y + h - 0.25, z);
}
function nightstand(f, M, x, z, { mat = M.oak, w = 2, d = 1.5, h = 2.1, lampOn = true } = {}) {
  for (const [lx, lz] of [[-w / 2 + 0.1, 0.1], [w / 2 - 0.1, 0.1], [-w / 2 + 0.1, d - 0.1], [w / 2 - 0.1, d - 0.1]]) f.box(mat, x + lx - 0.04, 0, z + lz - 0.04, x + lx + 0.04, 0.45, z + lz + 0.04);
  f.box(mat, x - w / 2, 0.45, z, x + w / 2, h, z + d - 0.05);
  front(f, mat, x - w / 2, x + w / 2, 0.45, (0.45 + h) / 2, z + d - 0.06, 'flat', 'none', M.brass);
  front(f, mat, x - w / 2, x + w / 2, (0.45 + h) / 2, h, z + d - 0.06, 'flat', 'none', M.brass);
  f.geo(sph(0.05, 8, 6), M.brass, x, (0.45 + h) / 2 - 0.35, z + d + 0.02); f.geo(sph(0.05, 8, 6), M.brass, x, h - 0.35, z + d + 0.02);
  if (lampOn) lamp(f, M, x, h, z + d / 2);
  f.solid(x - w / 2, z, x + w / 2, z + d);
}
function bed(f, M, { w, l, head = 4.4, frame, duvet, pillowMat, throwMat, accent }) { // headboard at z=0, foot at z=l
  f.rbox(frame, 0, head / 2, 0.25, w + 0.4, head, 0.5, 0.12, 3);
  f.rbox(frame, 0, 0.6, l / 2 + 0.2, w + 0.3, 1.0, l - 0.2, 0.1, 2);
  f.rbox(M.linenWhite, 0, 1.4, l / 2 + 0.25, w, 0.7, l - 0.3, 0.15, 3);
  f.rbox(duvet, 0, 1.6, l / 2 + 0.75, w + 0.25, 0.55, l - 1.2, 0.2, 3);
  f.rbox(duvet, 0, 1.1, l + 0.1, w + 0.25, 1.2, 0.18, 0.08, 2); // drape at foot
  if (throwMat) f.rbox(throwMat, 0, 1.9, l - 1.2, w + 0.35, 0.12, 1.6, 0.05, 2);
  const n = w > 6 ? 3 : 2; const pw = w / n;
  for (let i = 0; i < n; i++) pillow(f, pillowMat, -w / 2 + pw * (i + 0.5), 2.25, 0.9, pw - 0.15, 1.6, -0.25);
  for (let i = 0; i < n; i++) pillow(f, M.linenWhite, -w / 2 + pw * (i + 0.5), 2.1, 1.35, pw - 0.25, 1.4, -0.2);
  if (accent) pillow(f, accent, 0, 2.0, 1.75, 1.6, 1.0, -0.15);
  f.solid(-w / 2 - 0.2, 0, w / 2 + 0.2, l + 0.2);
}
function plant(f, M, x, z, { h = 6, pot = M.pot, potR = 0.8, y = 0, kind = 'olive' } = {}) {
  const fp = PB ? f.with(PB) : f;   // stand-in foliage; small leafy plants swap their pot too (the model has its own)
  const fpot = kind === 'leafy' ? fp : f;
  fpot.geo(cyl(potR, potR * 0.8, potR * 1.5, 20), pot, x, y + potR * 0.75, z);
  fpot.geo(cyl(potR * 0.95, potR * 0.95, 0.05, 20), M.mulch, x, y + potR * 1.5, z);
  PLANTS.push({ top: f.pt(x, y + potR * 1.5, z), base: f.pt(x, y, z), h, potR, kind });
  f = fp;
  if (kind === 'olive') {
    f.geo(cyl(0.06, 0.1, h * 0.6, 8), M.trunk, x, y + potR * 1.5 + h * 0.3, z);
    const R = mulberry(Math.round(x * 31 + z * 17));
    for (let i = 0; i < 26; i++) { const a = R() * PI * 2, rr = R() * h * 0.22, yy = h * (0.5 + R() * 0.45); f.geo(new THREE.IcosahedronGeometry(0.35 + R() * 0.45, 0), M.olive, x + Math.cos(a) * rr, y + potR * 1.5 + yy, z + Math.sin(a) * rr, R(), R(), R(), 1, 0.7, 1); }
  } else if (kind === 'fiddle') {
    const R = mulberry(Math.round(x * 13 + z * 7));
    f.geo(cyl(0.05, 0.07, h * 0.8, 8), M.trunk, x, y + potR * 1.5 + h * 0.4, z);
    for (let i = 0; i < 22; i++) { const a = R() * PI * 2, yy = h * (0.35 + R() * 0.65); f.geo(new THREE.CircleGeometry(0.45, 7), M.plant, x + Math.cos(a) * 0.5, y + potR * 1.5 + yy, z + Math.sin(a) * 0.5, R() * 2, a, R()); }
  } else { // low leafy
    const R = mulberry(Math.round(x * 7 + z * 3));
    for (let i = 0; i < 14; i++) { const a = R() * PI * 2; f.geo(new THREE.ConeGeometry(0.12, h, 4), M.plant, x + Math.cos(a) * 0.15, y + potR * 1.5 + h / 2, z + Math.sin(a) * 0.15, Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); }
  }
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function art(f, M, x, y, z, w, h, mat, frame = M.oak) { // on a wall, facing +z
  f.box(frame, x - w / 2 - 0.08, y - h / 2 - 0.08, z, x + w / 2 + 0.08, y + h / 2 + 0.08, z + 0.1);
  f.geo(new THREE.PlaneGeometry(w, h), mat, x, y, z + 0.105);
}
function toilet(f, M, tw = 1.6) { // back against wall at z=0, facing +z; tw = tank width
  f.rbox(M.porcelainWhite, 0, 2.4, 0.38, tw, 1.15, 0.55, 0.12, 3);
  f.geo(cyl(0.55, 0.42, 1.25, 24), M.porcelainWhite, 0, 0.62, 1.25, 0, 0, 0, 1, 1, 1.3);
  f.geo(cyl(0.62, 0.62, 0.09, 24), M.porcelainWhite, 0, 1.3, 1.3, 0, 0, 0, 1, 1, 1.32);
  f.rbox(M.porcelainWhite, 0, 0.85, 0.75, 0.9, 1.1, 0.7, 0.15, 2);
  f.box(M.chrome, 0.55, 2.75, 0.62, 0.7, 2.8, 0.68);
  f.solid(-0.85, 0, 0.85, 2.3);
}
function fan(f, M, x, z, clg, mat = M.trim) { // white three-blade fan (board)
  f.geo(cyl(0.05, 0.05, 1.0), mat, x, clg - 0.5, z);
  f.geo(cyl(0.45, 0.35, 0.45, 24), mat, x, clg - 1.15, z);
  f.geo(cyl(0.35, 0.35, 0.05, 20), M.bulb, x, clg - 1.4, z);
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; f.geo(rounded(2.4, 0.06, 0.55, 0.03, 1), mat, x + Math.cos(a) * 1.55, clg - 1.05, z + Math.sin(a) * 1.55, 0, -a, 0); }
}
function pendantCone(f, M, x, z, y, clg, mat = M.rattan, r = 0.85, h = 1.0) {
  f.geo(cyl(0.012, 0.012, clg - y), M.black, x, (clg + y) / 2, z);
  f.geo(cyl(0.12, r, h, 28, true), mat, x, y - h / 2, z);
  f.geo(sph(0.14, 10, 8), M.bulb, x, y - h * 0.6, z);
}
function sconce(f, M, x, y, z, { mat = M.brass, shade = true } = {}) { // on wall facing +z
  f.geo(cyl(0.12, 0.12, 0.05, 16), mat, x, y, z + 0.03, PI / 2, 0, 0);
  f.box(mat, x - 0.02, y - 0.02, z, x + 0.02, y + 0.02, z + 0.5);
  if (shade) f.geo(cyl(0.22, 0.32, 0.45, 20, true), M.shade, x, y + 0.1, z + 0.55);
  else f.geo(sph(0.16, 12, 10), M.bulb, x, y + 0.1, z + 0.55);
  f.geo(sph(0.08, 8, 6), M.bulb, x, y, z + 0.55);
}
function mirror(f, M, x, y, z, w, h, frame = M.brass, r = 0.4) {
  const shape = new THREE.Shape(); const rr = Math.min(r, w / 2, h / 2);
  shape.moveTo(-w / 2 + rr, -h / 2); shape.lineTo(w / 2 - rr, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr); shape.lineTo(w / 2, h / 2 - rr); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2); shape.lineTo(-w / 2 + rr, h / 2); shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr); shape.lineTo(-w / 2, -h / 2 + rr); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
  f.geo(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false, curveSegments: 8 }), frame, x, y, z);
  const s2 = new THREE.ShapeGeometry(shape, 8); s2.scale((w - 0.12) / w, (h - 0.12) / h, 1);
  f.geo(s2, M.mirror, x, y, z + 0.065);
}
function faucet(f, M, x, y, z, mat, wall = true) {
  if (wall) { f.box(mat, x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + 0.6); f.geo(cyl(0.08, 0.08, 0.04, 14), mat, x - 0.35, y, z + 0.02, PI / 2, 0, 0); f.geo(cyl(0.08, 0.08, 0.04, 14), mat, x + 0.35, y, z + 0.02, PI / 2, 0, 0); }
  else { f.geo(cyl(0.04, 0.05, 1.0, 12), mat, x, y + 0.5, z); f.geo(new THREE.TorusGeometry(0.25, 0.035, 8, 16, PI), mat, x, y + 1.0, z + 0.25, 0, PI / 2, 0); f.geo(cyl(0.05, 0.05, 0.25, 10), mat, x + 0.2, y + 0.12, z, 0, 0, PI / 2); f.geo(cyl(0.05, 0.05, 0.25, 10), mat, x - 0.2, y + 0.12, z, 0, 0, PI / 2); }
}
function showerSet(f, M, x, z, mat) { // on wall facing +z
  f.geo(cyl(0.2, 0.2, 0.04, 18), mat, x, 4.0, z + 0.02, PI / 2, 0, 0);
  f.box(mat, x - 0.02, 4.0, z, x + 0.02, 6.7, z + 0.04);
  f.box(mat, x - 0.02, 6.65, z, x + 0.02, 6.7, z + 1.0);
  f.geo(cyl(0.38, 0.38, 0.05, 24), mat, x, 6.6, z + 1.1);
  f.box(mat, x + 0.7, 3.4, z + 0.04, x + 0.74, 5.6, z + 0.08);
  f.geo(cyl(0.05, 0.08, 0.6, 10), mat, x + 0.72, 5.0, z + 0.15);
}
function basket(f, M, x, y, z, w = 1.2, h = 0.8, d = 1.0) { f.geo(rounded(w, h, d, 0.12, 2), M.rattan, x, y + h / 2, z); }
function books(f, M, x, y, z, n = 6, mats) { let xx = x; for (let i = 0; i < n; i++) { const t = 0.12 + (i % 3) * 0.04, h = 0.7 + ((i * 7) % 5) * 0.06; f.box(mats[i % mats.length], xx, y, z - 0.4, xx + t, y + h, z + 0.4); xx += t + 0.01; } }
function vase(f, M, x, y, z, mat, h = 0.9) { f.geo(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.26, h * 0.35), new THREE.Vector2(0.12, h * 0.85), new THREE.Vector2(0.14, h)], 16), mat, x, y, z); }
function stool(f, M, mat) {
  for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) f.box(M.oak, x - 0.05, 0, z - 0.05, x + 0.05, 2.1, z + 0.05);
  f.box(M.oak, -0.55, 0.8, -0.6, 0.55, 0.85, -0.5); f.box(M.oak, -0.55, 0.8, 0.5, 0.55, 0.85, 0.6);
  f.rbox(mat, 0, 2.2, 0, 1.45, 0.22, 1.4, 0.1, 2);
  f.rbox(mat, 0, 2.9, -0.62, 1.4, 1.2, 0.18, 0.08, 2);
  f.solid(-0.7, -0.7, 0.7, 0.7);
}
function loungeChair(f, M, mat, frame = M.oak) {
  f.box(frame, -1.25, 0, -1.2, -1.15, 1.9, 1.2); f.box(frame, 1.15, 0, -1.2, 1.25, 1.9, 1.2);
  f.rbox(mat, 0, 0.95, 0.15, 2.3, 0.5, 2.3, 0.18, 3);
  f.rbox(mat, 0, 1.9, -0.95, 2.3, 1.7, 0.45, 0.2, 3);
  f.box(frame, -1.25, 1.85, -1.2, 1.25, 1.95, -1.05);
  f.solid(-1.25, -1.2, 1.25, 1.2);
}
function clothesRow(f, M, x0, x1, yTop, z, len = 2.8) { // hanging garments facing +z (rod along x)
  f.geo(cyl(0.04, 0.04, x1 - x0, 8), M.brass, (x0 + x1) / 2, yTop, z, 0, 0, PI / 2);
  const R = mulberry(Math.round(x0 * 100 + yTop * 10)); let x = x0 + 0.1;
  while (x < x1 - 0.15) { const t = 0.12 + R() * 0.1; const L = len * (0.65 + R() * 0.35); f.box(M.clothes[(R() * M.clothes.length) | 0], x, yTop - L, z - 0.85, x + t, yTop - 0.15, z + 0.85); x += t + 0.03; }
}

export function furnish(B, M) {
  PB = B.plants || null;
  const F = (x, z, r = 0, batch = B.furn) => { const f = new Xf(batch, x, z, r); f.glassB = B.glass; return f; };
  const BI = (x, z, r = 0) => F(x, z, r, B.built);

  // ================= KITCHEN: range wall (west wall, faces east)
  {
    const f = BI(0.47, 28.27, FACE_E);
    baseRun(f, M, { x0: 0, mat: M.oak, top: M.taj, hmat: M.brass, splash: 0, segs: [{ w: 2, k: 'blank' }, { w: 2, k: 'door' }, { w: 1.708, k: 'dr3' }, { w: 1.708, k: 'dr3' }, { w: 0.75, k: 'pull' }] });
    // 48" range
    const r0 = 8.17;
    f.box(M.steel, r0, 0, 0.05, r0 + 4, 3.0, 2.3);
    f.box(M.applianceGlass, r0 + 0.2, 0.55, 2.3, r0 + 2.45, 2.25, 2.32); f.box(M.applianceGlass, r0 + 2.6, 0.55, 2.3, r0 + 3.8, 2.25, 2.32);
    f.box(M.brass, r0 + 0.3, 2.35, 2.32, r0 + 2.35, 2.38, 2.4); f.box(M.brass, r0 + 2.7, 2.35, 2.32, r0 + 3.7, 2.38, 2.4);
    for (let i = 0; i < 8; i++) f.geo(cyl(0.07, 0.07, 0.12, 12), M.brass, r0 + 0.4 + i * 0.45, 2.7, 2.35, PI / 2, 0, 0);
    f.box(M.black, r0 + 0.1, 3.0, 0.2, r0 + 3.9, 3.08, 2.2);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) f.geo(cyl(0.22, 0.22, 0.06, 16), M.black, r0 + 0.7 + i * 1.3, 3.12, 0.7 + k * 0.85);
    f.box(M.steel, r0, 3.0, 0, r0 + 4, 3.4, 0.25);
    addColl(0.47, 16.1, 2.6, 20.1);
    baseRun(f, M, { x0: 12.17, mat: M.oak, top: M.taj, hmat: M.brass, segs: [{ w: 0.75, k: 'pull' }, { w: 1.708, k: 'dr3' }, { w: 1.708, k: 'dr3' }] });
    // full slab selfsplash 3'-4.5' and behind range to hood
    f.box(M.taj, 0, 3.0, 0, 16.33, 4.6, 0.05); f.box(M.taj, 8.0, 4.6, 0, 12.35, 5.6, 0.05);
    // white oak uppers flanking squared plaster hood
    uppers(f, M, { x0: 1.0, segs: [1.5, 1.5, 2, 2], y0: 4.6, y1: 8.6, depth: 1.08, mat: M.oak, hmat: M.brass });
    f.box(M.plaster, 7.92, 5.6, 0, 12.42, 8.6, 2.1);
    f.box(M.plaster, 7.85, 8.45, 0, 12.5, 8.75, 2.18);
    uppers(f, M, { x0: 12.42, segs: [2, 2], y0: 4.6, y1: 8.6, depth: 1.08, mat: M.oak, hmat: M.brass });
    // gap: tall art + bench
    art(f, M, 18.2, 5.6, 0.02, 2.4, 3.4, M.art1);
    addColl(0.47, 11.94, 2.6, 28.27);
    // dining built-in (paint grade uppers / white oak lowers / bev fridge / zellige)
    const d0 = 19.97;
    baseRun(f, M, { x0: d0, mat: M.oak, top: M.taj, hmat: M.brass, segs: [{ w: 2, k: 'door' }, { w: 1.833, k: 'dr3' }, { w: 1.833, k: 'dr3' }, { w: 2, k: 'bev' }] });
    f.box(M.zelligeCasablanca, d0, 3.0, 0, d0 + 7.67, 8.6, 0.04);
    uppers(f, M, { x0: d0, segs: [2.125], y0: 4.2, y1: 8.6, depth: 1.08, mat: M.cabinetPaint, hmat: M.brass, glass: true });
    uppers(f, M, { x0: d0 + 7.67 - 2.125, segs: [2.125], y0: 4.2, y1: 8.6, depth: 1.08, mat: M.cabinetPaint, hmat: M.brass, glass: true });
    for (const y of [5.4, 6.8]) f.box(M.oakH, d0 + 2.125, y, 0, d0 + 7.67 - 2.125, y + 0.125, 1.0);
    f.box(M.cabinetPaint, d0, 8.6, 0, d0 + 7.67, 8.85, 1.12);
    // shelf styling
    for (const [x, y] of [[d0 + 2.6, 5.525], [d0 + 4.6, 6.925]]) { vase(f, M, x, y, 0.5, M.ceramicDark, 0.7); f.geo(cyl(0.35, 0.35, 0.18, 18), M.porcelainWhite, x + 0.8, y + 0.09, 0.5); }
    books(f, M, d0 + 3.6, 5.525, 0.5, 5, [M.book, M.linen, M.charcoal]);
    addColl(0.47, 0.47, 2.6, 8.3);
  }
  // ================= KITCHEN: fridge / pantry wall (south wall, faces north)
  {
    const f = BI(18.5, 28.27, FACE_N);
    // pantry: two tall doors
    f.box(M.oak, 0, 0, 0, 4, 9.0, 2.0, 'pz');
    front(f, M.oak, 0, 2, 0.33, 9.0, 1.94, 'shaker', 'vr', M.brass); front(f, M.oak, 2, 4, 0.33, 9.0, 1.94, 'shaker', 'vl', M.brass);
    // panel-ready fridge/freezer with stacked uppers
    f.box(M.oak, 4.08, 0, 0, 8.08, 9.0, 2.0, 'pz');
    front(f, M.oak, 4.08, 5.5, 0.4, 7.5, 1.94, 'shaker', 'vr', M.brass); front(f, M.oak, 5.5, 8.08, 0.4, 7.5, 1.94, 'shaker', 'vl', M.brass);
    front(f, M.oak, 4.08, 5.5, 7.5, 9.0, 1.94, 'shaker', 'barLow', M.brass); front(f, M.oak, 5.5, 8.08, 7.5, 9.0, 1.94, 'shaker', 'barLow', M.brass);
    baseRun(f, M, { x0: 8.2, mat: M.oak, top: M.taj, hmat: M.brass, segs: [{ w: 1.625, k: 'dr3' }, { w: 1.625, k: 'door', h: 'vr' }, { w: 1.625, k: 'door', h: 'vl' }, { w: 1.625, k: 'door', h: 'vr' }, { w: 1.625, k: 'dr3' }, { w: 2.0, k: 'blank' }] });
    f.box(M.taj, 8.2, 3.0, 0, 18.03, 4.6, 0.05);
    uppers(f, M, { x0: 8.2, segs: [1.54, 1.54, 1.54, 1.54, 1.54, 1.54], y0: 4.6, y1: 8.6, depth: 1.08, mat: M.cabinetPaint, hmat: M.brass, glass: true });
    f.box(M.cabinetPaint, 8.2, 8.6, 0, 17.45, 9.0, 1.12);
    // dishes behind glass
    for (let i = 0; i < 6; i++) for (const y of [5.95, 7.3]) { f.geo(cyl(0.45, 0.45, 0.35, 16), M.porcelainWhite, 8.97 + i * 1.54, y + 0.17, 0.55); }
    addColl(0.47, 25.9, 18.5, 28.27);
    // countertop styling
    f.geo(cyl(0.6, 0.45, 0.25, 20), M.oak, 11.0, 3.13, 1.1); // board
    vase(f, M, 15.4, 3.0, 1.2, M.pot, 1.1);
  }
  // ================= KITCHEN island (10' x 4', waterfall, sink faces range)
  {
    const f = BI(9.12, 12.75, FACE_W);
    baseRun(f, M, { x0: 0.12, depth: 2.6, mat: M.oak, top: M.taj, hmat: M.brass, noTop: true, segs: [{ w: 1.46, k: 'dr3' }, { w: 2.0, k: 'dw' }, { w: 1.42, k: 'door', h: 'vr' }, { w: 1.42, k: 'door', h: 'vl' }, { w: 1.29, k: 'pull' }, { w: 2.17, k: 'dr2' }] });
    // reeded apron sink + faucet
    f.box(M.porcelainWhite, 3.65, 2.35, 2.62, 6.35, 2.88, 2.7);
    for (let k = 0; k < 24; k++) f.box(M.porcelainWhite, 3.68 + k * 0.111, 2.38, 2.7, 3.72 + k * 0.111, 2.86, 2.73);
    f.box(M.steel, 3.85, 2.45, 1.0, 6.15, 2.88, 2.5);
    f.geo(cyl(0.05, 0.06, 1.2, 12), M.brass, 5.0, 3.6, 1.0);
    f.geo(new THREE.TorusGeometry(0.4, 0.045, 8, 18, PI), M.brass, 5.0, 4.2, 1.4, 0, PI / 2, 0);
    // waterfall slab top with 16" seating overhang
    f.box(M.taj, 0, 2.875, -1.33, 10, 3.0, 2.68);
    f.box(M.taj, -0.125, 0, -1.33, 0, 3.0, 2.68); f.box(M.taj, 10, 0, -1.33, 10.125, 3.0, 2.68);
    // push-to-open panels on seating side
    for (let i = 0; i < 5; i++) f.box(M.oak, 0.12 + i * 1.95 + 0.01, 0.33, -0.04, 0.12 + (i + 1) * 1.95 - 0.01, 2.85, 0);
    f.solid(-0.13, -1.33, 10.13, 2.68);
    // microwave drawer
    f.box(M.applianceGlass, 8.0, 2.0, 2.6, 9.9, 2.75, 2.64);
    // three counter stools on the living side
    for (const x of [2.1, 5.0, 7.9]) { const s = F(9.12 + 2.1, 12.75 + x, FACE_W); stool(s, M, M.boucle); }
    // three 'Kurt' flush mounts over the island (per the plan and spec sheet): 4.75" flat canopy, slim 3" aged-brass
    // cylinder, 6.25" overall, flush to the 11' ceiling. No stem, not a pendant, not a drum.
    for (const z of [14.75, 17.75, 20.75]) {
      const p = F(8.45, z), C = 11.0, rc = 4.75 / 24, rb = 3.0 / 24, H = 6.25 / 12, tc = 0.045;
      p.geo(cyl(rc, rc, tc, 32), M.brass, 0, C - tc / 2, 0);                       // canopy plate
      p.geo(cyl(rb, rb, H - tc, 32, true), M.brass, 0, C - tc - (H - tc) / 2, 0);   // body, open at the bottom
      for (let r = 0; r < 4; r++) for (let k = 0; k < 24; k++) {                   // 4 staggered rows of perforations near the rim
        const a = 2 * PI * k / 24 + (r % 2) * PI / 24;
        p.geo(sph(0.011, 5, 4), M.bulb, (rb + 0.002) * Math.cos(a), C - H + 0.03 + r * 0.027, (rb + 0.002) * Math.sin(a));
      }
      p.geo(cyl(rb * 0.97, rb * 0.97, 0.01, 24), M.bulb, 0, C - H + 0.12, 0);       // recessed glowing lamp
      LIGHTS.push([8.45, 10.3, z, 14, 18, 'kitchen']);
    }
    // bowl on island
    f.geo(new THREE.SphereGeometry(0.55, 20, 10, 0, PI * 2, PI / 2, PI / 2), M.ceramicDark, 6.0, 3.55, 0.6);
    for (let i = 0; i < 5; i++) f.geo(sph(0.15, 10, 8), M.terracotta, 5.8 + (i % 3) * 0.2, 3.25, 0.5 + (i > 2 ? 0.2 : 0));
  }
  // ================= NOOK dining
  {
    const t = F(8.0, 4.9); rug(t, M.rugJute, 11, 8.5); // under table
    const tb = F(8.0, 4.9); table(tb, M, { w: 6.0, d: 3.2, h: 2.5, top: M.oak });   // x 5.0-11.0, z 3.3-6.5
    // chairs sit outside the table top with ~2" clearance (chair reaches 0.83' in front of its centre); never inside the table
    const ch = (x, z, r) => barrelChair(F(x, z, r), M, { mat: M.boucle, legMat: M.oak });
    for (const x of [6.5, 9.5]) { ch(x, 3.3 - 1.0, 0); ch(x, 6.5 + 1.0, PI); }
    ch(5.0 - 1.0, 4.9, FACE_E); ch(11.0 + 1.0, 4.9, FACE_W);
    vase(tb, M, 0, 2.5, 0, M.pot, 1.0); tb.geo(new THREE.IcosahedronGeometry(0.5, 0), M.olive, 0, 3.9, 0, 0.3, 0.2, 0, 1, 1.4, 1);
    // empire shade chandelier over table
    const c = F(8.0, 4.9);
    c.geo(cyl(0.015, 0.015, 3.0), M.brass, 0, 9.5, 0); c.geo(cyl(0.05, 0.05, 0.6), M.brass, 0, 7.8, 0);
    for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5; c.geo(new THREE.TorusGeometry(0.9, 0.025, 6, 20, PI / 2), M.brass, Math.cos(a) * 0.9, 7.8, Math.sin(a) * 0.9, 0, -a, PI); c.geo(cyl(0.18, 0.32, 0.4, 16, true), M.shade, Math.cos(a) * 1.8, 7.85, Math.sin(a) * 1.8); c.geo(sph(0.08, 8, 6), M.bulb, Math.cos(a) * 1.8, 7.75, Math.sin(a) * 1.8); }
    LIGHTS.push([8.0, 7.4, 4.9, 16, 20, 'nook']);
    plant(F(14.2, 1.6), M, 0, 0, { h: 5.5, kind: 'fiddle' });
  }
  // ================= LIVING: media built-in (east wall, faces west)
  {
    const f = BI(34.2, 10.9, FACE_W);
    const segs = [[0, 4.5, 'side'], [4.5, 4.625, 'div'], [4.625, 12.75, 'center'], [12.75, 12.875, 'div'], [12.875, 17.375, 'side']];
    f.box(M.shiplap, 0, 3.0, 0, 17.375, 9.0, 0.06);
    for (const [a, b, k] of segs) {
      if (k === 'div') { f.box(M.cabinetPaint, a, 0, 0, b, 9.0, 1.5); continue; }
      if (k === 'side') baseRun(f, M, { x0: a, depth: 1.5, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.black, segs: [{ w: 1.5, k: 'door', h: 'knob' }, { w: 1.5, k: 'door', h: 'knob' }, { w: 1.5, k: 'door', h: 'knob' }] });
      else baseRun(f, M, { x0: a, depth: 1.5, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.black, segs: [{ w: 4.0625, k: 'dr3' }, { w: 4.0625, k: 'dr3' }] });
    }
    f.box(M.cabinetPaint, -0.125, 0, 0, 0, 9.0, 1.5); f.box(M.cabinetPaint, 17.375, 0, 0, 17.5, 9.0, 1.5); f.box(M.cabinetPaint, -0.125, 8.85, 0, 17.5, 9.0, 1.5);
    for (const [a, b] of [[0, 4.5], [12.875, 17.375]]) for (const y of [4.95, 6.85]) f.box(M.oakH, a, y, 0.06, b, y + 0.125, 1.06);
    f.box(M.oakH, 4.625, 6.85, 0.06, 12.75, 6.975, 1.06);
    // 65" TV
    f.box(M.tv, 6.25, 3.7, 0.06, 11.125, 6.45, 0.18); f.box(M.screen, 6.32, 3.77, 0.18, 11.055, 6.38, 0.19);
    // baskets / decor
    for (const x of [6.0, 8.7, 11.4]) basket(f, M, x, 6.975, 0.6, 1.3, 0.85, 0.9);
    books(f, M, 0.6, 5.075, 0.6, 7, [M.book, M.linen, M.charcoal, M.oatUph]); vase(f, M, 3.4, 5.075, 0.55, M.ceramicDark, 0.9);
    vase(f, M, 1.5, 6.975, 0.55, M.pot, 1.2); books(f, M, 13.6, 6.975, 0.6, 6, [M.linen, M.book, M.charcoal]); vase(f, M, 16.0, 5.075, 0.55, M.terracotta, 0.8);
    f.geo(new THREE.TorusKnotGeometry(0.18, 0.06, 40, 8), M.pot, 15.0, 3.35, 0.7);
    f.box(M.oak, 2.6, 3.13, 0.4, 3.4, 4.0, 0.46); // picture frame
    sconce(f, M, 2.25, 8.1, 0.06, { mat: M.black }); sconce(f, M, 15.125, 8.1, 0.06, { mat: M.black });
    LIGHTS.push([33.0, 7.6, 13.2, 6, 10, 'living']); LIGHTS.push([33.0, 7.6, 26.0, 6, 10, 'living']);
    addColl(32.6, 10.8, 34.2, 28.3);
  }
  // ================= LIVING seating
  {
    rug(F(25.6, 18.6), M.rugLiving, 11, 14);
    // L-sectional: long run facing east, chaise at north end
    const s = F(19.4, 18.4, FACE_E); sofa(s, M, { w: 10.5, d: 3.3, mat: M.boucle, cushions: 3 });
    const ch = F(20.0, 12.95, FACE_S); ch.rbox(M.boucle, 1.9, 0.8, 0, 3.0, 0.9, 3.0, 0.12); ch.rbox(M.boucle, 1.9, 1.35, 0.05, 2.9, 0.45, 2.85, 0.18, 3); ch.solid(0.3, -1.5, 3.4, 1.5);
    pillow(s, M.linen, -4.2, 2.1, 0.9, 1.5, 1.4, -0.2); pillow(s, M.oatUph, 4.2, 2.1, 0.9, 1.5, 1.4, -0.2); pillow(s, M.stripe, -2.7, 2.05, 1.1, 1.3, 1.2, -0.2);
    s.rbox(M.linen, 3.0, 1.9, 1.6, 1.8, 0.1, 1.2, 0.04, 1);
    // coffee table (oak, rounded), side table, accent chairs
    const ct = F(25.2, 18.6); ct.rbox(M.oak, 0, 1.25, 0, 3.6, 0.3, 5.4, 0.15, 3); ct.rbox(M.oak, 0, 0.55, 0, 3.0, 1.1, 4.8, 0.12, 2); ct.solid(-1.8, -2.7, 1.8, 2.7);
    ct.box(M.book, -0.6, 1.4, -1.0, 0.4, 1.5, 0.3); ct.box(M.linen, -0.5, 1.5, -0.9, 0.3, 1.58, 0.2); vase(ct, M, 0.4, 1.4, 1.2, M.ceramicDark, 0.9);
    loungeChair(F(29.4, 13.6, -PI * 0.78), M, M.oatUph);
    loungeChair(F(29.4, 23.8, -PI * 0.22), M, M.oatUph);
    const st = F(29.2, 18.7); st.geo(cyl(0.9, 0.9, 0.1, 24), M.oak, 0, 1.75, 0); st.geo(cyl(0.25, 0.4, 1.7, 16), M.oak, 0, 0.85, 0); st.solid(-0.9, -0.9, 0.9, 0.9); lamp(st, M, 0, 1.8, 0);
    plant(F(17.4, 11.6), M, 0, 0, { h: 7, potR: 0.9 });
    fan(F(25.4, 18.6), M, 0, 0, 11);
    LIGHTS.push([25.4, 9.4, 18.6, 12, 22, 'living']);
  }
  // ================= PATIO
  {
    rug(F(25.2, 4.7), M.rugJute, 10, 7);
    const s = F(25.2, 0.9, FACE_S); sofa(s, M, { w: 8, d: 3.0, mat: M.linenWhite, cushions: 3, legs: true });
    pillow(s, M.blueFab, -2.6, 2.0, 0.9, 1.4, 1.3, -0.2); pillow(s, M.stripe, 2.6, 2.0, 0.9, 1.4, 1.3, -0.2);
    const ct = F(25.2, 5.6); table(ct, M, { w: 4.5, d: 2.4, h: 1.3, top: M.oak, leg: M.oak });
    loungeChair(F(20.4, 6.4, PI * 0.65), M, M.linenWhite, M.darkWood); loungeChair(F(30.0, 6.4, -PI * 0.65), M, M.linenWhite, M.darkWood);
    plant(F(17.2, 1.2), M, 0, 0, { h: 6, potR: 1.0, pot: M.terracotta });
    plant(F(33.0, 8.2), M, 0, 0, { h: 2.4, potR: 0.8, kind: 'leafy' });
    fan(F(25.2, 4.7), M, 0, 0, 11);
  }
  // ================= GALLERY: white oak lowers with floating shelves (on powder N wall), skylight
  {
    const f = BI(25.4, 33.5, FACE_N);
    baseRun(f, M, { x0: 0.0, depth: 1.67, h: 3.0, mat: M.oak, top: M.taj, hmat: M.black, segs: [{ w: 2.15, k: 'doors2' }, { w: 2.15, k: 'dr3' }, { w: 2.15, k: 'doors2' }] });
    for (const y of [4.6, 6.1]) f.box(M.oakH, 0.1, y, 0, 6.35, y + 0.125, 1.0);
    vase(f, M, 1.0, 3.0, 0.7, M.ceramicDark, 1.4); f.geo(new THREE.IcosahedronGeometry(0.5, 0), M.olive, 1.0, 4.5, 0.7, 0, 0, 0, 1, 1.2, 1);
    books(f, M, 3.0, 4.725, 0.55, 6, [M.book, M.linen, M.charcoal]); basket(f, M, 5.2, 4.725, 0.5, 1.0, 0.7, 0.8);
    vase(f, M, 1.2, 6.225, 0.5, M.pot, 0.8); vase(f, M, 4.6, 6.225, 0.5, M.terracotta, 0.7);
    basket(f, M, 4.5, 3.0, 0.8, 1.3, 0.5, 0.9);
    addColl(19.05, 31.8, 25.4, 33.5);
    art(F(34.2, 34.0, FACE_W), M, 0, 5.4, 0.02, 4.0, 3.0, M.art2, M.black);
    rug(F(30.0, 36.6), M.rugBed, 5, 7);
    LIGHTS.push([30.0, 8.4, 36.6, 5, 14, 'gallery']);
  }
  // ================= ENTRY: white oak bench & drop zone wrapped in 10" board and batten
  {
    const f = BI(25.8, 52.55, FACE_E);
    // drop counter 1'-4" at south end with Taj top
    f.box(M.oak, 0, 0, 0, 1.33, 2.875, 1.4); f.box(M.taj, 0, 2.875, 0, 1.33, 3.0, 1.5);
    front(f, M.oak, 0, 1.33, 0.33, 2.875, 1.4, 'shaker', 'vr', M.black);
    // bench with three drawers
    f.box(M.darkWood, 1.42, 0, 0, 8.0, 0.33, 1.1);
    f.box(M.oak, 1.42, 0.33, 0, 8.0, 1.5, 1.33, 'pz'); f.box(M.oak, 1.42, 1.5, 0, 8.0, 1.625, 1.42);
    for (let i = 0; i < 3; i++) front(f, M.oak, 1.42 + i * 2.19, 1.42 + (i + 1) * 2.19, 0.4, 1.45, 1.33, 'shaker', 'bar', M.black);
    pillow(f, M.linen, 3.0, 2.3, 0.4, 1.4, 1.3, -0.1); pillow(f, M.stripe, 6.4, 2.25, 0.4, 1.3, 1.2, -0.1);
    basket(f, M, 0.6, 3.0, 0.7, 0.9, 0.6, 0.8);
    for (const x of [2.5, 4.0, 5.5, 7.0]) { f.box(M.black, x - 0.03, 5.8, 0, x + 0.03, 5.9, 0.35); f.geo(sph(0.05, 8, 6), M.black, x, 5.95, 0.35); }
    addColl(25.8, 44.5, 27.3, 52.55);
    // 3'-3" mirror unit with faux panel (east wall, faces west)
    const m = BI(34.2, 44.4, FACE_W);
    m.box(M.oak, 0, 0, 0, 3.25, 2.875, 1.4, 'pz'); m.box(M.taj, 0, 2.875, 0, 3.25, 3.0, 1.5);
    front(m, M.oak, 0, 1.92, 0.33, 2.875, 1.4, 'shaker', 'knob', M.black); m.box(M.oak, 1.92, 0.33, 1.4, 3.25, 2.875, 1.46);
    m.box(M.black, 0.25, 3.5, 0, 3.0, 8.5, 0.08); m.box(M.mirror, 0.35, 3.6, 0.08, 2.9, 8.4, 0.09);
    vase(m, M, 2.6, 3.0, 0.7, M.pot, 1.0); m.box(M.oak, 0.5, 3.0, 0.5, 1.3, 3.08, 1.1);
    addColl(32.7, 44.4, 34.2, 47.65);
    // woven bowl chandelier hung as a flush mount
    const c = F(30.0, 46.0);
    c.geo(new THREE.SphereGeometry(1.2, 28, 10, 0, PI * 2, PI * 0.55, PI * 0.45), M.rattan, 0, 9.85, 0);
    c.geo(sph(0.15, 10, 8), M.bulb, 0, 8.9, 0);
    LIGHTS.push([30.0, 8.3, 46.0, 8, 16, 'entry']);
    // runner
    const r = F(30.0, 46.0); rug(r, M.rugBed, 3.5, 7.0);
    plant(F(28.0, 51.6), M, 0, 0, { h: 2.0, potR: 0.6, kind: 'leafy', pot: M.ceramicDark });
  }
  // ================= POWDER: floating dolomite slab sink, oak shelf, brass mirror, woven pendant
  {
    const f = BI(18.93, 39.65, FACE_E);   // plan A-2: vanity fills the south end of the west wall (z 36.7-39.65)
    const ph = [0.65, 2.31, 0.4, 1.4];   // integrated basin carved into the slab
    f.box(M.dolomite, 0.02, 2.25, 0, 2.96, 2.7, 1.83);
    cutSlab(f, M.dolomite, 0.02, 2.96, 0, 1.83, 2.7, 3.25, [ph]);
    basin(f, M, ph, 3.252, 0.55, M.dolomite);
    f.box(M.dolomite, 0.4, 3.25, 0, 2.6, 3.75, 0.08); // 6" slab splash
    f.box(M.oakH, 0.02, 0.67, 0, 2.96, 0.8, 1.6);
    basket(f, M, 0.8, 0.8, 0.8, 0.9, 0.55, 0.8); f.box(M.linenWhite, 1.8, 0.8, 0.5, 2.6, 1.1, 1.2);
    faucet(f, M, 1.48, 3.55, 0.06, M.brass);
    mirror(f, M, 1.7, 5.6, 0.02, 2.67, 4.0, M.brass, 0.45);
    pendantCone(f, M, 0.6, 1.25, 6.8, 9.0, M.rattan, 0.45, 0.8);
    LIGHTS.push([19.6, 6.2, 38.2, 4, 9, 'powder']);
    const t = F(18.93, 35.15, FACE_E); toilet(t, M, 1.4);   // plan A-2: toilet in the back (north) corner, ~11" clear of the vanity
    f.solid(0, 0, 2.96, 1.83);
    art(F(25.4, 35.4, FACE_W), M, 0, 5.2, 0.02, 1.4, 1.9, M.art3, M.oak);
  }
  // ================= LAUNDRY: side by side units, quartz top, oak floating shelves
  {
    const f = BI(25.35, 52.55, FACE_N);
    f.box(M.cabinetPaint, 0, 0, 0, 0.75, 2.875, 2.2); front(f, M.cabinetPaint, 0, 0.75, 0.33, 2.3, 2.2, 'shaker', 'knob', M.brass); front(f, M.cabinetPaint, 0, 0.75, 2.3, 2.875, 2.2, 'shaker', 'knob', M.brass);
    f.box(M.cabinetPaint, 5.75, 0, 0, 6.4, 2.875, 2.2); front(f, M.cabinetPaint, 5.75, 6.4, 0.33, 2.3, 2.2, 'shaker', 'knob', M.brass); front(f, M.cabinetPaint, 5.75, 6.4, 2.3, 2.875, 2.2, 'shaker', 'knob', M.brass);
    for (const x0 of [0.75, 3.25]) {
      f.rbox(M.washer, x0 + 1.25, 1.55, 1.05, 2.4, 2.75, 2.1, 0.06, 2);
      f.geo(new THREE.TorusGeometry(0.72, 0.09, 10, 28), M.chrome, x0 + 1.25, 1.35, 2.12);
      f.geo(new THREE.CircleGeometry(0.66, 28), M.applianceGlass, x0 + 1.25, 1.35, 2.11);
      f.box(M.applianceGlass, x0 + 0.2, 2.45, 2.1, x0 + 2.3, 2.75, 2.12);
    }
    f.box(M.quartzWhite, 0, 2.875, 0, 6.4, 3.0, 2.3);
    for (const y of [4.5, 6.0]) f.box(M.oakH, 0, y, 0, 6.4, y + 0.125, 1.25);
    for (const x of [1.1, 3.2, 5.3]) { basket(f, M, x, 4.625, 0.6, 1.5, 1.0, 0.9); basket(f, M, x, 6.125, 0.6, 1.5, 1.0, 0.9); }
    f.geo(cyl(0.3, 0.3, 0.7, 16), M.glass, 4.4, 3.35, 0.8); f.geo(cyl(0.3, 0.3, 0.7, 16), M.glass, 5.1, 3.35, 0.8);
    f.geo(cyl(0.2, 0.2, 0.45, 12), M.linenWhite, 4.4, 3.25, 0.8); f.geo(cyl(0.2, 0.2, 0.45, 12), M.book, 5.1, 3.25, 0.8);
    addColl(18.95, 50.2, 25.35, 52.55);
    const p = F(22.1, 48.0); p.geo(cyl(0.7, 0.75, 0.25, 24), M.trim, 0, 8.85, 0); p.geo(cyl(0.6, 0.6, 0.03, 20), M.bulb, 0, 8.72, 0);
    LIGHTS.push([22.1, 8.0, 48.0, 5, 10, 'laundry']);
    rug(F(22.1, 47.8), M.rugBlue, 3, 5);
  }
  // ================= GARAGE
  {
    const f = BI(0.47, 28.7, FACE_S);
    baseRun(f, M, { x0: 2, depth: 2.0, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.black, style: 'flat', segs: [{ w: 3, k: 'doors2' }, { w: 3, k: 'doors2' }, { w: 3, k: 'dr3' }, { w: 3, k: 'doors2' }] });
    uppers(f, M, { x0: 2, segs: [3, 3, 3, 3], y0: 5.0, y1: 8.0, depth: 1.25, mat: M.cabinetPaint, style: 'flat', hmat: M.black });
    addColl(2.47, 28.7, 14.47, 30.7);
    // EV charger on west wall
    const ev = BI(0.47, 40, FACE_E); ev.rbox(M.black, 0, 4.2, 0.2, 0.9, 1.3, 0.35, 0.1, 2); ev.geo(cyl(0.05, 0.05, 2.5, 8), M.black, 0.4, 3.0, 0.5, 0.3, 0, 0.4);
    // wall-mounted bikes and a workbench instead of a parked car
    for (const z of [31.4, 34.4]) { const k = F(0.9, z, FACE_E); for (const x of [-1.6, 1.6]) { k.geo(new THREE.TorusGeometry(1.15, 0.08, 8, 28), M.tire, x, 4.2, 0.4); k.geo(cyl(0.05, 0.05, 2.3, 6), M.steel, x * 0.5, 4.6, 0.4, 0, 0, 0.9); } k.geo(cyl(0.06, 0.06, 2.8, 6), M.carPaint, 0, 4.9, 0.4, 0, 0, PI / 2); k.box(M.black, -0.2, 5.7, 0.25, 0.4, 5.85, 0.55); }
    const wb = BI(0.47, 42.0, FACE_E); wb.box(M.oakH, 0, 3.0, 0, 6.0, 3.2, 2.2); for (const x of [0.2, 5.6]) wb.box(M.black, x, 0, 0.2, x + 0.2, 3.0, 2.0); wb.box(M.oakH, 0, 0.8, 0.3, 6.0, 0.9, 2.0); wb.box(M.cabinetPaint, 0, 4.2, 0, 6.0, 7.0, 0.08);
    for (let i = 0; i < 9; i++) wb.box(M.black, 0.5 + i * 0.6, 5.0 + (i % 3) * 0.5, 0.08, 0.56 + i * 0.6, 5.6 + (i % 3) * 0.5, 0.2);
    addColl(0.47, 36.0, 2.7, 42.0);
    const bins = F(16.7, 44.5); bins.rbox(M.charcoal, 0, 1.75, 0, 2.0, 3.5, 2.3, 0.1, 2); bins.rbox(M.blueFab, 0, 1.75, -2.5, 2.0, 3.5, 2.3, 0.1, 2); bins.solid(-1, -3.7, 1, 1.2);
    LIGHTS.push([9.0, 9.0, 38.0, 6, 18, 'garage']);
    for (const z of [33, 43]) { const l = F(9.2, z); l.box(M.bulb, -2, 9.9, -0.2, 2, 10.0, 0.2); }
  }
  // ================= PRIMARY BEDROOM
  {
    // 18" board & batten headboard wall (west wall)
    const hb = BI(34.6, 19.05, FACE_E);
    for (let k = 1; k * 1.625 < 12.9; k++) hb.box(M.plaster, k * 1.625 - 0.0625, 0.42, 0, k * 1.625 + 0.0625, 9.0, 0.12);
    hb.box(M.plaster, 0, 8.75, 0, 12.95, 9.0, 0.14);
    const b = F(34.75, 25.5, FACE_E);
    bed(b, M, { w: 6.6, l: 7.0, head: 4.6, frame: M.linen, duvet: M.linenWhite, pillowMat: M.linen, throwMat: M.oatUph, accent: M.stripe });
    nightstand(F(34.75, 21.0, FACE_E), M, 0, 0, { mat: M.oak, w: 2.2 }); nightstand(F(34.75, 30.0, FACE_E), M, 0, 0, { mat: M.oak, w: 2.2 });
    for (const z of [21.0, 30.0]) { pendantCone(F(35.6, z), M, 0, 0, 5.6, 9.0, M.rattan, 0.75, 0.9); LIGHTS.push([35.6, 5.2, z, 5, 10, 'primary']); }
    rug(F(39.5, 25.5), M.rugBed, 9, 12);
    const bench = F(43.0, 25.5, FACE_E); bench.rbox(M.oatUph, 0, 1.4, 0, 4.8, 0.35, 1.5, 0.12, 2); bench.box(M.oak, -2.3, 0, -0.6, 2.3, 1.2, 0.6); bench.solid(-2.4, -0.75, 2.4, 0.75);
    // paint grade wardrobe built-in with TV (east wall)
    const w = BI(49.65, 19.3, FACE_W);
    w.box(M.cabinetPaint, 0, 0, 0, 2.8, 9.0, 1.94, 'pz'); front(w, M.cabinetPaint, 0, 1.4, 0.33, 9.0, 1.94, 'shaker', 'vr', M.brass); front(w, M.cabinetPaint, 1.4, 2.8, 0.33, 9.0, 1.94, 'shaker', 'vl', M.brass);
    w.box(M.cabinetPaint, 6.1, 0, 0, 8.9, 9.0, 1.94, 'pz'); front(w, M.cabinetPaint, 6.1, 7.5, 0.33, 9.0, 1.94, 'shaker', 'vr', M.brass); front(w, M.cabinetPaint, 7.5, 8.9, 0.33, 9.0, 1.94, 'shaker', 'vl', M.brass);
    baseRun(w, M, { x0: 2.8, depth: 1.75, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.brass, segs: [{ w: 1.65, k: 'dr3' }, { w: 1.65, k: 'dr3' }] });
    w.box(M.cabinetPaint, 2.8, 3.0, 0, 6.1, 9.0, 0.2);
    w.box(M.cabinetPaint, 2.8, 8.4, 0, 6.1, 9.0, 1.94);
    w.box(M.tv, 3.05, 4.1, 0.2, 5.85, 5.75, 0.3); w.box(M.screen, 3.1, 4.15, 0.3, 5.8, 5.7, 0.31);
    w.box(M.oakH, 2.8, 6.7, 0.2, 6.1, 6.825, 1.4); books(w, M, 3.2, 6.825, 0.7, 6, [M.book, M.linen]); vase(w, M, 5.4, 6.825, 0.7, M.ceramicDark, 0.8);
    addColl(47.65, 19.3, 49.65, 28.2);
    fan(F(41.5, 25.5), M, 0, 0, 9, M.trim); LIGHTS.push([41.5, 7.4, 25.5, 6, 16, 'primary']);
    loungeChair(F(45.6, 21.0, -PI * 0.72), M, M.linen); lamp(F(46.9, 19.7), M, 0, 0, 0, { h: 5.4, baseMat: M.black, r: 0.6 });
    plant(F(36.8, 19.9), M, 0, 0, { h: 5.5, potR: 0.8, pot: M.terracotta });
  }
  // ================= PRIMARY CLOSET
  {
    const W = BI(34.6, 39.6, FACE_E); // west run, rods along z
    W.box(M.cabinetPaint, 0, 7.0, 0, 7.3, 7.1, 2.0); W.box(M.cabinetPaint, 0, 8.3, 0, 7.3, 8.4, 2.0);
    clothesRow(W, M, 0.1, 7.2, 6.8, 1.0, 2.8); clothesRow(W, M, 0.1, 7.2, 3.4, 1.0, 2.6);
    for (let i = 0; i < 7; i++) W.box(M.clothes[i % 7], 0.3 + i, 7.1, 0.3, 0.9 + i, 7.5, 1.6);
    const E = BI(46.0, 32.3, FACE_W);
    E.box(M.cabinetPaint, 0, 7.0, 0, 7.3, 7.1, 2.0); E.box(M.cabinetPaint, 0, 8.3, 0, 7.3, 8.4, 2.0);
    clothesRow(E, M, 0.1, 4.0, 6.8, 1.0, 5.6);
    baseRun(E, M, { x0: 4.2, depth: 2.0, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.brass, segs: [{ w: 1.55, k: 'dr3' }, { w: 1.55, k: 'dr3' }] });
    for (const y of [4.2, 5.4]) E.box(M.oakH, 4.2, y, 0, 7.3, y + 0.1, 1.2);
    for (let i = 0; i < 4; i++) E.box(M.charcoal, 4.4 + i * 0.7, 4.3, 0.3, 4.9 + i * 0.7, 4.6, 0.9);
    addColl(34.6, 32.3, 36.6, 39.6); addColl(44.0, 32.3, 46.0, 39.6);
    const S = BI(43.9, 39.6, FACE_N);
    baseRun(S, M, { x0: 0, depth: 1.75, h: 3.0, mat: M.cabinetPaint, top: M.oakH, hmat: M.brass, segs: [{ w: 1.8, k: 'dr3' }, { w: 1.8, k: 'dr3' }, { w: 1.8, k: 'dr3' }, { w: 1.8, k: 'dr3' }] });
    for (const y of [5.6, 7.1]) S.box(M.oakH, 0, y, 0, 7.2, y + 0.1, 1.2);
    S.box(M.brass, 2.4, 3.4, 0, 4.8, 5.3, 0.06); S.box(M.mirror, 2.48, 3.48, 0.06, 4.72, 5.22, 0.07);
    for (let i = 0; i < 6; i++) S.box(M.clothes[(i + 2) % 7], 0.3 + i * 1.15, 5.7, 0.2, 1.1 + i * 1.15, 6.05, 1.0);
    vase(S, M, 0.8, 3.0, 0.7, M.ceramicDark, 0.8); S.box(M.walnut, 6.0, 3.0, 0.4, 6.8, 3.15, 1.1);
    addColl(36.7, 37.85, 43.9, 39.6);
    const o = F(40.3, 35.3); o.geo(cyl(1.1, 1.1, 1.5, 28), M.boucle, 0, 0.75, 0); o.solid(-1.1, -1.1, 1.1, 1.1);
    rug(F(40.3, 36.0), M.rugJute, 5, 5);
    const l = F(40.3, 36.0); l.geo(cyl(0.9, 1.0, 0.3, 24), M.brass, 0, 8.85, 0); l.geo(cyl(0.85, 0.85, 0.02, 24), M.bulb, 0, 8.7, 0);
    LIGHTS.push([40.3, 8.0, 36.0, 4, 10, 'closet']);
  }
  // ================= PRIMARY BATH
  {
    const v = BI(64.3, 25.45, FACE_W); // 7' white oak micro shaker vanity
    baseRun(v, M, { x0: 0, depth: 1.83, h: 3.0, mat: M.oak, top: M.calacatta, hmat: M.brass, segs: [{ w: 3.42, k: 'dr3' }, { w: 3.42, k: 'dr3' }], sinks: [1.71, 5.13].map(x => ({ x, w: 1.6, z0: 0.45, z1: 1.4 })) });
    v.box(M.calacatta, 0, 3.0, 0, 6.84, 3.54, 0.08);
    for (const x of [1.71, 5.13]) faucet(v, M, x, 3.35, 0.08, M.brass);   // wall-mounted, over the undermount basins
    mirror(v, M, 3.42, 5.7, 0.02, 5.33, 3.33, M.brass, 1.2);
    for (const x of [0.25, 6.59]) { v.box(M.brass, x - 0.05, 4.9, 0.0, x + 0.05, 6.4, 0.12); v.geo(cyl(0.12, 0.12, 0.5, 16), M.bulb, x, 6.15, 0.3); v.geo(cyl(0.12, 0.12, 0.5, 16), M.bulb, x, 5.15, 0.3); }
    LIGHTS.push([62.8, 7.0, 28.9, 6, 12, 'pbath']);
    addColl(62.4, 25.45, 64.3, 32.3);
    // freestanding tub + floor-mounted filler + globe chandelier
    const t = F(55.75, 27.55);
    const prof = [[0, 0.05], [0.8, 0.05], [0.93, 0.2], [1.0, 0.8], [1.03, 1.85], [0.97, 1.92], [0.92, 1.85], [0.88, 0.8], [0.75, 0.45], [0, 0.42]].map(p => new THREE.Vector2(p[0], p[1]));
    t.geo(new THREE.LatheGeometry(prof, 40), M.porcelainWhite, 0, 0, 0, 0, 0, 0, 2.8, 1, 1.3);
    t.solid(-2.8, -1.3, 2.8, 1.3);
    const fl = F(59.1, 27.6); fl.geo(cyl(0.05, 0.05, 3.2, 10), M.brass, 0, 1.6, 0); fl.geo(new THREE.TorusGeometry(0.35, 0.05, 8, 16, PI), M.brass, -0.35, 3.2, 0); fl.geo(cyl(0.18, 0.18, 0.06, 14), M.brass, 0, 0.03, 0);
    const ch = F(55.75, 27.55); ch.geo(cyl(0.012, 0.012, 1.6), M.brass, 0, 8.2, 0); ch.geo(sph(0.75, 24, 16), M.bulb, 0, 6.6, 0); ch.geo(new THREE.TorusGeometry(0.76, 0.03, 6, 30), M.brass, 0, 6.6, 0, PI / 2, 0, 0);
    LIGHTS.push([55.75, 6.4, 27.6, 6, 12, 'pbath']);
    // shower: glass, bench, fixtures (fixtures live in the shared batch)
    box(B.glass, M.glass, 52.6, 0.1, 31.75, 57.1, 8.0, 31.83);
    box(B.built, M.brass, 52.55, 0, 31.72, 52.65, 8.0, 31.86); box(B.built, M.brass, 52.6, 7.95, 31.72, 57.1, 8.02, 31.86);
    addColl(52.6, 31.7, 57.1, 31.9);
    for (const k of ['pshowerA', 'pshowerB']) box(B[k], k === 'pshowerA' ? M.calacatta : M.zellige26, 50.1, 0, 32.3, 51.6, 1.5, 35.85);
    addColl(50.1, 32.3, 51.6, 35.85);
    const sh = BI(57.1, 34.0, FACE_W); showerSet(sh, M, 0, 0, M.brass);
    // towel hooks / mat / plant
    rug(F(60.8, 28.9, FACE_E), M.rugBed, 2.2, 4.5);
    plant(F(51.0, 26.2), M, 0, 0, { h: 3.2, potR: 0.6, kind: 'leafy', pot: M.ceramicDark });
    // WC
    toilet(F(64.3, 34.3, FACE_W), M);
    const wc = F(60.9, 34.2); wc.geo(cyl(0.5, 0.55, 0.2, 16), M.trim, 0, 8.9, 0);
  }
  // ================= HALL BATH
  {
    const v = BI(58.1, 43.25, FACE_N);
    baseRun(v, M, { x0: 0, depth: 1.75, h: 3.0, mat: M.oak, top: M.quarzoBianco, hmat: M.brass, segs: [{ w: 1.6, k: 'dr3' }, { w: 1.6, k: 'doors2' }, { w: 1.6, k: 'doors2' }, { w: 1.6, k: 'dr3' }], sinks: [1.6, 4.8].map(x => ({ x, w: 1.4, z0: 0.5, z1: 1.35 })) });
    v.box(M.quarzoBianco, 0, 3.0, 0, 6.4, 3.33, 0.06);
    for (const x of [1.6, 4.8]) faucet(v, M, x, 3.0, 0.3, M.brass, false);
    mirror(v, M, 3.2, 5.3, 0.02, 5.0, 3.0, M.brass, 0.8);
    for (const x of [1.7, 4.7]) { v.box(M.brass, x - 0.7, 7.15, 0, x + 0.7, 7.45, 0.18); v.box(M.bulb, x - 0.6, 7.18, 0.18, x + 0.6, 7.42, 0.2); }
    LIGHTS.push([54.9, 7.0, 41.8, 6, 12, 'hbath']);
    addColl(51.7, 41.5, 58.1, 43.25);
    toilet(F(59.4, 43.25, FACE_N), M);
    // linen built-in on west wall
    const l = BI(50.1, 43.0, FACE_E);
    baseRun(l, M, { x0: 0, depth: 1.4, h: 3.0, mat: M.oak, top: M.quarzoBianco, hmat: M.brass, segs: [{ w: 3.0, k: 'doors2' }] });
    for (const y of [4.6, 5.95]) l.box(M.oakH, 0, y, 0, 3.0, y + 0.125, 1.0);
    basket(l, M, 1.5, 6.075, 0.5, 1.6, 0.9, 0.85); for (let i = 0; i < 3; i++) l.box(M.linenWhite, 0.3 + i * 0.8, 4.725, 0.2, 0.95 + i * 0.8, 5.2, 0.9);
    vase(l, M, 2.4, 3.0, 0.6, M.pot, 0.9);
    addColl(50.1, 40.0, 51.5, 43.0);
    // shower: glass on west, slab bench, fixtures on east wall
    box(B.glass, M.glass, 60.72, 0.1, 36.15, 60.8, 8.0, 39.5);
    box(B.built, M.brass, 60.7, 7.95, 36.15, 60.82, 8.02, 39.5);
    addColl(60.7, 36.15, 60.82, 39.5);
    box(B.built, M.quarzoBianco, 60.8, 0, 41.9, 64.3, 1.5, 43.25); addColl(60.8, 41.9, 64.3, 43.25);
    showerSet(BI(64.3, 38.7, FACE_W), M, 0, 0, M.brass);
    rug(F(55.0, 39.4), M.rugBed, 2.4, 4.0);
    const tb = F(54.0, 36.15, FACE_S); tb.box(M.brass, -1.2, 4.0, 0.05, 1.2, 4.05, 0.2); tb.box(M.linenWhite, -1.0, 2.8, 0.15, 1.0, 4.0, 0.25);
  }
  // ================= BEDROOM 1 (irregular board & batten headboard wall, oak wardrobe, woven pendant)
  {
    const hb = BI(34.6, 54.8, FACE_E); const L = 11.15; // origin at the south corner so the wall runs north over the bed (z 54.8 -> 43.65)
    for (const k of [1, 3.5, 5.5, 6.5, 8.5, 11]) { const x = k * L / 12; hb.box(M.headboardPaint, x - 0.0625, 0.42, 0, x + 0.0625, 9.0, 0.12); }
    for (const x of [2.25 * L / 12, 9.75 * L / 12]) { hb.box(M.oak, x - 0.8, 3.4, 0.0, x + 0.8, 7.8, 0.1); hb.box(M.mirror, x - 0.72, 3.48, 0.1, x + 0.72, 7.72, 0.11); }
    bed(F(34.7, 49.25, FACE_E), M, { w: 5.2, l: 6.9, head: 3.6, frame: M.greyUph, duvet: M.linenWhite, pillowMat: M.greyUph, throwMat: M.charcoal, accent: M.linen });
    nightstand(F(34.7, 45.75, FACE_E), M, 0, 0, { mat: M.oak, w: 1.8 }); nightstand(F(34.7, 52.75, FACE_E), M, 0, 0, { mat: M.oak, w: 1.8 });
    rug(F(39.0, 49.25), M.rugBed, 8, 10);
    // white oak wardrobe (5'-4 1/2"), flat panel, faces west
    const w = BI(46.7, 43.7, FACE_W);
    w.box(M.oak, 0, 0, 0, 5.3, 9.0, 2.14, 'pz');
    const dw = 5.3 / 4;
    for (let i = 0; i < 4; i++) { front(w, M.oak, i * dw, (i + 1) * dw, 1.17, 7.5, 2.14, 'flat', i % 2 ? 'vl' : 'vr', M.black); front(w, M.oak, i * dw, (i + 1) * dw, 7.5, 9.0, 2.14, 'flat', 'none', M.black); }
    front(w, M.oak, 0, 2.65, 0.33, 1.17, 2.14, 'flat', 'bar', M.black); front(w, M.oak, 2.65, 5.3, 0.33, 1.17, 2.14, 'flat', 'bar', M.black);
    addColl(44.5, 43.7, 46.7, 49.0);
    // woven disc pendant
    const p = F(39.5, 49.25); p.geo(cyl(0.012, 0.012, 1.6), M.black, 0, 8.2, 0); p.geo(cyl(1.7, 1.7, 0.08, 40), M.rattan, 0, 7.4, 0); p.geo(cyl(0.6, 0.9, 0.7, 24, true), M.shade, 0, 7.05, 0); p.geo(sph(0.14, 10, 8), M.bulb, 0, 6.9, 0);
    LIGHTS.push([39.5, 6.6, 49.25, 7, 14, 'bed1']);
    loungeChair(F(42.6, 53.0, -PI * 0.8), M, M.linen, M.oak);
    plant(F(43.6, 50.6), M, 0, 0, { h: 4.5, potR: 0.6, kind: 'fiddle', pot: M.ceramicDark });
  }
  // ================= BEDROOM 2 (Felted Wool wardrobe, striped bedding, fan)
  {
    bed(F(52.85, 54.8, FACE_N), M, { w: 5.2, l: 6.9, head: 4.0, frame: M.oak, duvet: M.stripe, pillowMat: M.linenWhite, throwMat: M.charcoal, accent: M.blueFab });
    nightstand(F(49.7, 54.8, FACE_N), M, 0, 0, { mat: M.darkWood, w: 1.8 }); nightstand(F(56.0, 54.8, FACE_N), M, 0, 0, { mat: M.darkWood, w: 1.8 });
    rug(F(52.85, 50.0), M.rugBlue, 8, 10);
    const w = BI(44.5, 54.8, FACE_E);
    w.box(M.feltedWool, 0, 0, 0, 5.45, 9.0, 2.14, 'pz');
    const dw = 5.45 / 2;
    for (let i = 0; i < 2; i++) for (const [a, b] of [[i * dw, i * dw + dw / 2], [i * dw + dw / 2, (i + 1) * dw]]) {
      front(w, M.feltedWool, a, b, 1.17, 7.5, 2.14, 'shaker', a === i * dw ? 'vr' : 'vl', M.brass); front(w, M.feltedWool, a, b, 7.5, 9.0, 2.14, 'shaker', 'none', M.brass);
    }
    front(w, M.feltedWool, 0, dw, 0.33, 1.17, 2.14, 'shaker', 'bar', M.brass); front(w, M.feltedWool, dw, 5.45, 0.33, 1.17, 2.14, 'shaker', 'bar', M.brass);
    addColl(44.5, 49.35, 46.7, 54.8);
    fan(F(52.85, 49.2), M, 0, 0, 9, M.trim); LIGHTS.push([52.85, 7.4, 49.2, 7, 14, 'bed2']);
    // low walnut dresser + art on hall wall
    const d = BI(53.6, 43.65, FACE_S);
    baseRun(d, M, { x0: -2.6, depth: 1.6, h: 2.8, mat: M.walnut, top: M.walnut, hmat: M.brass, style: 'flat', toe: 0.4, segs: [{ w: 1.7, k: 'dr3' }, { w: 1.7, k: 'dr3' }, { w: 1.7, k: 'dr3' }] });
    art(d, M, 0, 5.3, 0.02, 3.6, 2.6, M.art4, M.black); vase(d, M, -1.6, 2.8, 0.7, M.ceramicDark, 1.0); books(d, M, 1.0, 2.8, 0.7, 4, [M.book, M.linen]);
    addColl(51.0, 43.65, 56.2, 45.3);
  }
  // ================= BATH 2 (two design boards)
  {
    toilet(F(64.3, 48.2, FACE_W), M);
    box(B.glass, M.glass, 61.6, 0.1, 49.36, 64.3, 8.0, 49.44); addColl(61.6, 49.3, 64.3, 49.5);
    for (const variant of ['A', 'B']) {
      const bt = B['b2' + variant]; const f = new Xf(bt, 64.3, 43.9, FACE_W);
      const A = variant === 'A';
      const metal = A ? M.brass : M.black;
      baseRun(f, M, { x0: 0, depth: 1.75, h: 3.0, mat: A ? M.feltedWool : M.foggyDay, top: A ? M.calacatta : M.citrine, hmat: metal, style: 'plank', segs: [{ w: 3.33, k: 'dr3' }], sinks: [{ x: 1.66, w: 1.5, z0: 0.5, z1: 1.35 }] });
      f.box(A ? M.calacatta : M.citrine, 0, 3.0, 0, 3.33, 3.33, 0.06);
      faucet(f, M, 1.66, 3.0, 0.3, metal, false);
      if (A) { // rattan-wrapped arched mirror + brass sconce
        mirror(f, M, 1.66, 5.5, 0.02, 2.0, 3.0, M.rattan, 0.9);
        f.box(M.brass, 1.2, 7.5, 0, 2.1, 7.7, 0.2); f.geo(cyl(0.12, 0.12, 0.9, 12), M.bulb, 1.66, 7.6, 0.3, 0, 0, PI / 2);
      } else { // black rounded mirror + black bar light
        mirror(f, M, 1.66, 5.5, 0.02, 2.2, 3.0, M.black, 0.5);
        f.box(M.black, 1.0, 7.45, 0, 2.3, 7.65, 0.22); f.geo(sph(0.15, 10, 8), M.bulb, 1.25, 7.4, 0.35); f.geo(sph(0.15, 10, 8), M.bulb, 2.05, 7.4, 0.35);
        const bench = new Xf(bt, 59.2, 52.55, FACE_N); bench.box(M.citrine, -5.1 + 0.0, 0, 0, 0, 1.5, 1.33);
      }
      showerSet(new Xf(bt, 64.3, 51.0, FACE_W), M, 0, 0, metal);
      const tb = new Xf(bt, 59.2, 47.5, FACE_E); tb.box(metal, -1.2, 4.0, 0.05, 1.2, 4.05, 0.2); tb.box(A ? M.linenWhite : M.stripe, -1.0, 2.8, 0.15, 1.0, 4.0, 0.25);
      // shower niche (on back wall)
      const n = new Xf(bt, 61.75, 52.55, FACE_N); n.box(A ? M.zelligeWhite : M.b2Tile, -0.75, 3.6, -0.02, 0.75, 6.1, 0.02); n.box(M.frame, -0.75, 4.8, 0, 0.75, 4.85, 0.12);
    }
    addColl(62.55, 43.9, 64.3, 47.23);
    LIGHTS.push([62.0, 7.0, 45.5, 4, 10, 'bath2']);
    rug(F(61.0, 46.0), M.rugBed, 2.0, 3.4);
  }
  // ================= BEDROOM HALL + GARAGE HALL
  {
    rug(F(42.0, 41.6), M.rugBlue, 13, 2.6);
    art(F(46.0, 39.95, FACE_S), M, 0, 5.2, 0.02, 2.4, 1.8, M.art1, M.oak);
    LIGHTS.push([42.0, 7.4, 41.6, 3, 10, 'hall']);
    rug(F(22.3, 41.9), M.rugJute, 5.5, 2.6);
  }
  // ================= EXTERIOR: sconces, house numbers, landscaping
  {
    const s = (x, z, r) => { const f = F(x, z, r); f.box(M.black, -0.25, 5.6, 0, 0.25, 7.2, 0.08); f.box(M.black, -0.22, 6.0, 0.08, 0.22, 7.0, 0.55); f.box(M.bulb, -0.17, 6.05, 0.12, 0.17, 6.95, 0.5); };
    s(29.75, 50.15, FACE_S); s(34.0, 50.15, FACE_S);
    // black gooseneck barn lights over the garage door (front image)
    for (const x of [2.6, 16.6]) { const gn = F(x, 48.2); gn.box(M.black, -0.15, 9.3, 0.0, 0.15, 9.7, 0.1); gn.box(M.black, -0.04, 9.6, 0.1, 0.04, 9.66, 1.4); gn.geo(cyl(0.12, 0.65, 0.5, 20, true), M.black, 0, 9.3, 1.5); gn.geo(cyl(0.3, 0.3, 0.02, 16), M.bulb, 0, 9.06, 1.5); }
    const n = F(28.0, 53.0, FACE_S); n.box(M.black, -0.6, 6.0, 0, -0.35, 6.9, 0.05); n.box(M.black, -0.2, 6.0, 0, 0.05, 6.9, 0.05); n.box(M.black, 0.2, 6.0, 0, 0.45, 6.9, 0.05);
    
    // olive trees and planting
    const tree = (x, z, s = 1) => { const f = F(x, z); f.geo(cyl(0.25 * s, 0.4 * s, 7 * s, 10), M.trunk, 0, -0.6 + 3.5 * s, 0, 0.08, 0, 0.05); const R = mulberry(Math.round(x * 3 + z)); for (let i = 0; i < 40; i++) { const a = R() * PI * 2, rr = R() * 5 * s, y = 7 * s + R() * 5 * s; f.geo(new THREE.IcosahedronGeometry((0.9 + R() * 1.2) * s, 0), M.olive, Math.cos(a) * rr, y, Math.sin(a) * rr, R(), R(), R(), 1, 0.65, 1); } f.solid(-0.5, -0.5, 0.5, 0.5); };
    tree(47.0, 61.0, 1.15); tree(58.0, 11.0, 1.1);   // front olive (front image) and side-yard olive
    const agave = (x, z, s = 1) => { const f = F(x, z); for (let i = 0; i < 12; i++) { const a = i * PI * 2 / 12; f.geo(new THREE.ConeGeometry(0.18 * s, 2.0 * s, 4), M.agave, Math.cos(a) * 0.35 * s, -0.6 + 0.8 * s, Math.sin(a) * 0.35 * s, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); } };
    const grass = (x, z) => { const f = F(x, z); for (let i = 0; i < 18; i++) { const a = i * 2.4; f.geo(new THREE.ConeGeometry(0.05, 2.4, 3), M.olive, Math.cos(a) * 0.25, 0.6, Math.sin(a) * 0.25, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35); } };
    // drought-tolerant front planting in decomposed granite (front image): agaves, lavender, grasses, sage, barrel cactus, boulders
    const lav = M.lavender || (M.lavender = new THREE.MeshStandardMaterial({ color: 0x9a86b8, roughness: 1 }));
    const sageM = M.sage || (M.sage = new THREE.MeshStandardMaterial({ color: 0x9aa58a, roughness: 1 }));
    const rock = M.boulder || (M.boulder = new THREE.MeshStandardMaterial({ color: 0xb3aa9a, roughness: 1 }));
    const mound = (x, z, r, mat, hs = 0.7) => F(x, z).geo(new THREE.IcosahedronGeometry(r, 1), mat, 0, -0.6 + r * hs * 0.6, 0, 0, 0, 0, 1, hs, 1);
    const barrel = (x, z) => F(x, z).geo(new THREE.SphereGeometry(0.6, 12, 8), M.agave, 0, -0.35, 0, 0, 0, 0, 1, 0.9, 1);
    const R = mulberry(77);
    for (let k = 0; k < 44; k++) {
      const x = k < 12 ? 19.5 + R() * 9.5 : 35.5 + R() * 28.5, z = (x > 33 ? 56.5 : 53.6) + R() * (x > 33 ? 12.5 : 15.5);
      if (z > 68.8) continue;
      [() => mound(x, z, 0.8 + R() * 0.4, lav), () => grass(x, z), () => mound(x, z, 0.7 + R() * 0.4, sageM), () => barrel(x, z)][k % 4]();
    }
    for (const [x, z, s2] of [[22.5, 60.0, 1.1], [37.5, 63.5, 1.0], [55.0, 65.0, 1.15], [60.5, 59.0, 1.0], [26.5, 55.6, 0.9], [41.0, 58.0, 0.9]]) agave(x, z, s2);
    mound(41.0, 66.5, 1.6, rock, 0.6); mound(24.5, 66.0, 1.2, rock, 0.6);
    for (const [x, z] of [[66.5, 30], [66.5, 38], [66.5, 46]]) agave(x, z, 0.9);
    plant(F(34.0, 52.6), M, 0, 0, { h: 5, potR: 1.0, pot: M.terracotta });
  }
}
