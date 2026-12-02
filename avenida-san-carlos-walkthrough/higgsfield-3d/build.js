// Geometry kit + house shell (walls, openings, floors, ceilings, roof, site)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WALLS, ROOMS, roomAt, FOOTPRINT, SKYLIGHT } from './plan.js';

// ---------- batching: one mesh per material per group
export class Batch {
  constructor(name) { this.name = name; this.parts = new Map(); }
  add(geo, mat) {
    if (!mat) throw new Error('missing material in ' + this.name);
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
  }
  build({ cast = true, receive = true } = {}) {
    const grp = new THREE.Group(); grp.name = this.name;
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list, false); if (!geo) continue;
      const m = new THREE.Mesh(geo, mat); m.castShadow = cast && !mat.transparent; m.receiveShadow = receive; m.matrixAutoUpdate = false; grp.add(m);
    }
    return grp;
  }
}

export const COLL = [];   // [x1,z1,x2,z2] blockers for the walk camera
export function addColl(x1, z1, x2, z2) { COLL.push([Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2)]); }

// world-projected UVs: textures are scaled in feet
function uvFor(p, n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return [p.x, p.z];
  if (ax >= az) return [p.z * Math.sign(n.x || 1) * -1, p.y];
  return [p.x * Math.sign(n.z || 1), p.y];
}
const _v = new THREE.Vector3();
export function quad(batch, mat, p0, u, v, worldUV = true) {
  const n = new THREE.Vector3().crossVectors(u, v).normalize();
  const P = [p0.clone(), p0.clone().add(u), p0.clone().add(u).add(v), p0.clone().add(v)];
  const pos = new Float32Array(18), nor = new Float32Array(18), uv = new Float32Array(12);
  const idx = [0, 1, 2, 0, 2, 3];
  const lu = u.length(), lv = v.length(), luv = [[0, 0], [lu, 0], [lu, lv], [0, lv]];
  idx.forEach((k, i) => {
    pos.set([P[k].x, P[k].y, P[k].z], i * 3); nor.set([n.x, n.y, n.z], i * 3);
    uv.set(worldUV ? uvFor(P[k], n) : luv[k], i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  batch.add(g, mat);
}
export function tri(batch, mat, a, b, c, ua, ub, uc) {
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([...ua, ...ub, ...uc]), 2));
  batch.add(g, mat);
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mulberry32 = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// axis-aligned box from (x1,y1,z1) to (x2,y2,z2); mats = material or {px,nx,py,ny,pz,nz}; skip = set of faces
export function box(batch, mats, x1, y1, z1, x2, y2, z2, skip = '') {
  const m = (k) => (mats && mats.isMaterial) ? mats : (mats[k] || mats.d);
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  if (!skip.includes('px') && m('px')) quad(batch, m('px'), V(x2, y1, z2), V(0, 0, -dz), V(0, dy, 0));
  if (!skip.includes('nx') && m('nx')) quad(batch, m('nx'), V(x1, y1, z1), V(0, 0, dz), V(0, dy, 0));
  if (!skip.includes('py') && m('py')) quad(batch, m('py'), V(x1, y2, z2), V(dx, 0, 0), V(0, 0, -dz));
  if (!skip.includes('ny') && m('ny')) quad(batch, m('ny'), V(x1, y1, z1), V(dx, 0, 0), V(0, 0, dz));
  if (!skip.includes('pz') && m('pz')) quad(batch, m('pz'), V(x1, y1, z2), V(dx, 0, 0), V(0, dy, 0));
  if (!skip.includes('nz') && m('nz')) quad(batch, m('nz'), V(x2, y1, z1), V(-dx, 0, 0), V(0, dy, 0));
}

// Local frame for furniture: position (x,z) in plan feet, rotation in quarter turns or radians
export class Xf {
  constructor(batch, x, z, rot = 0, y = 0) { this.b = batch; this.m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1)); this.rot = rot; }
  with(batch) { const o = Object.create(this); o.b = batch; return o; }
  box(mat, x1, y1, z1, x2, y2, z2, skip = '') {
    const tmp = new Batch('tmp'); box(tmp, mat, x1, y1, z1, x2, y2, z2, skip);
    for (const [mm, list] of tmp.parts) for (const g of list) { g.applyMatrix4(this.m); this.b.add(g, mm); }
  }
  geo(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.clone(); const mm = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
    g.applyMatrix4(mm); g.applyMatrix4(this.m); this.b.add(g, mat);
  }
  rbox(mat, cx, cy, cz, w, h, d, r = 0.15, seg = 2) { this.geo(rounded(w, h, d, r, seg), mat, cx, cy, cz); }
  solid(x1, z1, x2, z2) {
    const a = V(x1, 0, z1).applyMatrix4(this.m), b = V(x2, 0, z2).applyMatrix4(this.m);
    addColl(a.x, a.z, b.x, b.z);
  }
  pt(x, y, z) { return V(x, y, z).applyMatrix4(this.m); }
}
const _rb = new Map();
export function rounded(w, h, d, r, seg = 2) {
  const k = [w, h, d, r, seg].map(v => v.toFixed(3)).join(); if (_rb.has(k)) return _rb.get(k);
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)); _rb.set(k, g); return g;
}

// ---------- wall finishes from the rooms they face
function extFinish(x, z, nx, nz) {
  // per the front image: smooth white stucco everywhere; stone only on the garage block (front face and its west return)
  if (nz > 0.5 && x < 18.5 && z > 47.5 && z < 48.5) return 'stone';
  if (nx < -0.5 && x < 0.5 && z > 40) return 'stone';
  return 'stucco';
}
function faceFinish(x, z, nx, nz, y) {
  const r = roomAt(x + nx * 0.3, z + nz * 0.3);
  if (!r || r.outdoor) return { key: r && r.id === 'patio' && nx < 0 && x < 20 ? 'stucco' : extFinish(x, z, nx, nz), ext: true };
  if (r.zones) for (const zn of r.zones) {
    const q = zn.rect, px = x + nx * 0.3, pz = z + nz * 0.3;
    if (px >= q[0] && px <= q[2] && pz >= q[1] && pz <= q[3]) {
      if (zn.variant) return { key: zn.A, keyB: zn.B, variant: zn.variant, tile: true, room: r };
      return { key: zn.wall, tile: true, room: r };
    }
  }
  return { key: r.walls, room: r };
}

// Wall builder. Emits faces into batches[group], with variant faces into variant batches.
export function buildWalls(B, M) {
  const shell = B.shell;
  for (const w of WALLS) {
    const [x1, z1, x2, z2, h, ops] = w;
    const alongX = (x2 - x1) >= (z2 - z1);
    const a0 = alongX ? x1 : z1, a1 = alongX ? x2 : z2, t0 = alongX ? z1 : x1, t1 = alongX ? z2 : x1 + (x2 - x1);
    const T0 = alongX ? z1 : x1, T1 = alongX ? z2 : x2;
    const pieces = []; let cur = a0;
    const sorted = [...ops].sort((p, q) => p[0] - q[0]);
    for (const op of sorted) {
      const [f, t, sill, head] = op;
      if (f > cur + 1e-3) pieces.push([cur, f, 0, h]);
      if (sill > 0) pieces.push([f, t, 0, sill, 'sill']);
      if (head < h) pieces.push([f, t, head, h, 'head']);
      cur = Math.max(cur, t);
    }
    if (a1 > cur + 1e-3) pieces.push([cur, a1, 0, h]);

    for (const [pa, pb, lo, hi, kind] of pieces) {
      const P = (a, t, y) => alongX ? V(a, y, t) : V(t, y, a);
      // long faces with room-based finishes, split along their length
      for (const side of [-1, 1]) {
        const t = side < 0 ? T0 : T1;
        const nx = alongX ? 0 : side, nz = alongX ? side : 0;
        const runs = []; const step = 0.25;
        for (let a = pa; a < pb - 1e-6; a += step) {
          const b = Math.min(pb, a + step); const mid = (a + b) / 2;
          const sx = alongX ? mid : t, sz = alongX ? t : mid;
          const f = faceFinish(sx, sz, nx, nz, (lo + hi) / 2); const id = f.key + '|' + (f.keyB || '') + '|' + (f.variant || '');
          if (runs.length && runs[runs.length - 1].id === id) runs[runs.length - 1].b = b; else runs.push({ a, b, id, f });
        }
        for (const r of runs) {
          const p0 = side < 0 ? P(r.b, t, lo) : P(r.a, t, lo);
          const len = r.b - r.a;
          const u = alongX ? V(side < 0 ? -len : len, 0, 0) : V(0, 0, side < 0 ? len : -len);
          const p0b = alongX ? p0 : (side < 0 ? P(r.a, t, lo) : P(r.b, t, lo));
          const vv = V(0, hi - lo, 0);
          if (r.f.variant) { quad(B[r.f.variant + 'A'], M[r.f.key], p0b, u, vv); quad(B[r.f.variant + 'B'], M[r.f.keyB], p0b, u, vv); }
          else quad(shell, M[r.f.key] || M.paint, p0b, u, vv);
          // baseboard: 5" flat stock on painted interior faces
          if (lo === 0 && !r.f.ext && !r.f.tile && r.f.room && r.f.room.id !== 'garage' && hi > 1) {
            const bt = 0.05, bh = 0.42;
            if (alongX) box(B.trim, M.trim, r.a, 0, side < 0 ? t - bt : t, r.b, bh, side < 0 ? t : t + bt);
            else box(B.trim, M.trim, side < 0 ? t - bt : t, 0, r.a, side < 0 ? t : t + bt, bh, r.b);
          }
        }
      }
      // end caps, top & bottom faces
      const capMat = M.paint;
      const xa = alongX ? pa : T0, xb = alongX ? pb : T1, za = alongX ? T0 : pa, zb = alongX ? T1 : pb;
      box(shell, { py: lo === 0 && hi === h ? capMat : capMat, ny: lo > 0 ? capMat : null, px: alongX ? capMat : null, nx: alongX ? capMat : null, pz: alongX ? null : capMat, nz: alongX ? null : capMat }, xa, lo, za, xb, hi, zb);
      if (lo < 1 && hi > 1.5) addColl(xa, za, xb, zb);
    }
    for (const op of ops) buildOpening(B, M, w, op, alongX, T0, T1);
  }
}

function sideOutside(x, z, alongX, T0, T1) {
  // returns -1 if the low-t side is outside, +1 if the high-t side is outside, 0 if both inside
  const lo = alongX ? roomAt(x, T0 - 0.3) : roomAt(T0 - 0.3, z);
  const hi = alongX ? roomAt(x, T1 + 0.3) : roomAt(T1 + 0.3, z);
  const outLo = !lo || lo.outdoor, outHi = !hi || hi.outdoor;
  if (outLo && !outHi) return -1; if (outHi && !outLo) return 1; if (outLo && outHi) return 2; return 0;
}

function buildOpening(B, M, w, op, alongX, T0, T1) {
  const [f, t, sill, head, type, opts = {}] = op;
  const mid = (f + t) / 2, tm = (T0 + T1) / 2, th = T1 - T0;
  const P = (a, tt, y) => alongX ? [a, y, tt] : [tt, y, a];
  const bx = (batch, mat, a1, y1, t1, a2, y2, t2) => {
    const [X1, Y1, Z1] = P(a1, t1, y1), [X2, Y2, Z2] = P(a2, t2, y2);
    box(batch, mat, Math.min(X1, X2), Math.min(Y1, Y2), Math.min(Z1, Z2), Math.max(X1, X2), Math.max(Y1, Y2), Math.max(Z1, Z2));
  };
  const cx = alongX ? mid : tm, cz = alongX ? tm : mid;
  const outSide = sideOutside(cx, cz, alongX, T0, T1);
  const fr = 0.12, fd = 0.18; // frame size / depth
  const frameAndGlass = (y0, y1, a0, a1, fixedGlass = true) => {
    bx(B.shell, M.frame, a0, y0, tm - fd / 2, a0 + fr, y1, tm + fd / 2);
    bx(B.shell, M.frame, a1 - fr, y0, tm - fd / 2, a1, y1, tm + fd / 2);
    bx(B.shell, M.frame, a0, y1 - fr, tm - fd / 2, a1, y1, tm + fd / 2);
    bx(B.shell, M.frame, a0, y0, tm - fd / 2, a1, y0 + fr, tm + fd / 2);
    if (fixedGlass) bx(B.glass, M.glass, a0 + fr, y0 + fr, tm - 0.01, a1 - fr, y1 - fr, tm + 0.01);
  };
  const extTrim = () => {
    if (outSide !== -1 && outSide !== 1) return;
    const tt = outSide < 0 ? T0 : T1, s = outSide;
    const w0 = 0.33, d = 0.06;
    const tA = s < 0 ? tt - d : tt, tB = s < 0 ? tt : tt + d;
    bx(B.shell, M.trim, f - w0, sill > 0 ? sill - 0.15 : 0, tA, f, head + w0, tB);
    bx(B.shell, M.trim, t, sill > 0 ? sill - 0.15 : 0, tA, t + w0, head + w0, tB);
    bx(B.shell, M.trim, f - w0, head, tA, t + w0, head + w0, tB);
    if (sill > 0) bx(B.shell, M.trim, f - w0, sill - 0.18, s < 0 ? tt - 0.16 : tt, t + w0, sill, s < 0 ? tt : tt + 0.16);
  };
  if (type === 'window' || type === 'window2') {
    frameAndGlass(sill, head, f, t);
    // black frames, clear glass, no grids (front image); a two-sash unit keeps its centre mullion
    if (type === 'window2') { const a0 = (f + t) / 2; bx(B.shell, M.frame, a0 - 0.06, sill, tm - fd / 2, a0 + 0.06, head, tm + fd / 2); }
    extTrim();
  } else if (type === 'slider' || type === 'slider2' || type === 'sidelite') {
    const half = (f + t) / 2;
    frameAndGlass(0, head, f, t, false);
    if (type === 'sidelite') { bx(B.glass, M.glass, f + fr, fr, tm - 0.01, t - fr, head - fr, tm + 0.01); }
    else {
      // fixed panel on the 'f' half, operable panel slid behind it
      bx(B.glass, M.glass, f + fr, fr, tm - 0.06, half, head - fr, tm - 0.04);
      bx(B.shell, M.frame, half - 0.1, 0, tm - 0.1, half + 0.02, head, tm);
      bx(B.glass, M.glass, f + fr + 0.3, fr, tm + 0.04, half - 0.2, head - fr, tm + 0.06);
      bx(B.shell, M.frame, half - 0.32, 0, tm, half - 0.2, head, tm + 0.1);
      const [X1, , Z1] = P(f, T0, 0), [X2, , Z2] = P(half, T1, 0); addColl(X1, Z1, X2, Z2);
    }
    extTrim();
  } else if (type === 'pocket') {
    bx(B.shell, M.frame, f, head - 0.15, tm - 0.25, t, head, tm + 0.25);
    bx(B.shell, M.frame, t - 0.12, 0, tm - 0.25, t, head, tm + 0.25);
    bx(B.shell, M.frame, f, 0, tm - 0.25, t, 0.03, tm + 0.25);
  } else if (type === 'door' || type === 'frontdoor') {
    const ext = type === 'frontdoor';
    // casing on interior faces
    for (const s of [-1, 1]) {
      if (ext && s === outSide) continue;
      const tt = s < 0 ? T0 : T1, d = 0.06, cw = 0.25;
      const tA = s < 0 ? tt - d : tt, tB = s < 0 ? tt : tt + d;
      bx(B.trim, M.trim, f - cw, 0, tA, f, head + cw, tB);
      bx(B.trim, M.trim, t, 0, tA, t + cw, head + cw, tB);
      bx(B.trim, M.trim, f - cw, head, tA, t + cw, head + cw, tB);
    }
    if (ext) extTrim();
    // jamb lining
    bx(B.trim, M.trim, f, head - 0.02, T0, t, head, T1);
    // slab open 90 deg into the swing side, hinged at 'a' (f) or 'b' (t)
    const hingeA = (opts.hinge || 'a') === 'a', s = opts.swing || 1;
    const ha = hingeA ? f + 0.08 : t - 0.08; const w0 = (t - f) - 0.1; const thk = ext ? 0.18 : 0.13;
    const tStart = s > 0 ? T1 : T0;
    const a1 = hingeA ? ha : ha - thk, a2 = hingeA ? ha + thk : ha;
    const tt1 = s > 0 ? tStart : tStart - w0, tt2 = s > 0 ? tStart + w0 : tStart;
    const slabMat = ext ? M.frontDoor : M.trim;
    // slab lies perpendicular to the wall: its long dimension runs along t
    const [X1, Y1, Z1] = P(a1, tt1, 0.04), [X2, Y2, Z2] = P(a2, tt2, head - 0.05);
    box(B.shell, slabMat, Math.min(X1, X2), Y1, Math.min(Z1, Z2), Math.max(X1, X2), Y2, Math.max(Z1, Z2));
    if (!ext) { // two-panel shaker detail on both faces
      for (const fs of [-1, 1]) {
        const aa = fs < 0 ? a1 - 0.02 : a2, ab = fs < 0 ? a1 : a2 + 0.02;
        for (const [y0, y1] of [[0.6, 3.6], [4.2, 7.3]]) {
          const [p1x, , p1z] = P(aa, Math.min(tt1, tt2) + 0.38, 0), [p2x, , p2z] = P(ab, Math.max(tt1, tt2) - 0.38, 0);
          box(B.shell, M.trim, Math.min(p1x, p2x), y0, Math.min(p1z, p2z), Math.max(p1x, p2x), y1, Math.max(p1z, p2z));
        }
      }
    } else { // vertical planks + long pull
      const [p1x, , p1z] = P(s > 0 ? a1 - 0.03 : a2, s > 0 ? tt2 - 0.5 : tt1 + 0.5, 0);
      box(B.shell, M.black, p1x - 0.03, 2.5, p1z - 0.03, p1x + 0.03, 5.5, p1z + 0.03);
    }
    // lever
    const [lx, , lz] = P(hingeA ? a2 + 0.04 : a1 - 0.04, s > 0 ? tt2 - 0.25 : tt1 + 0.25, 0);
    box(B.shell, ext ? M.black : M.black, lx - 0.04, 3.2, lz - 0.2, lx + 0.04, 3.28, lz + 0.2);
    const [cx1, , cz1] = P(a1 - 0.05, tt1, 0), [cx2, , cz2] = P(a2 + 0.05, tt2, 0); addColl(cx1, cz1, cx2, cz2);
    if (ext) { // threshold + exterior light sconces
      bx(B.shell, M.black, f, 0, T0, t, 0.04, T1);
    }
  } else if (type === 'barn') {
    // white oak plank barn door slid open on the bath side (x+), rail above
    const xs = T1 + 0.08;
    box(B.shell, M.black, xs - 0.03, 8.1, 25.5, xs + 0.06, 8.22, 31.4);
    box(B.shell, M.oak, xs, 0.05, 25.6, xs + 0.15, 8.1, 28.6);
    for (let k = 0; k < 6; k++) box(B.shell, M.walnut, xs + 0.15, 0.05, 25.6 + k * 0.5 - 0.01, xs + 0.155, 8.1, 25.6 + k * 0.5 + 0.01);
    box(B.shell, M.black, xs + 0.15, 3.0, 28.2, xs + 0.22, 5.0, 28.28);
    for (const [y0, y1] of [[0, 0]]) void y0;
    // casing
    for (const s of [-1, 1]) { const tt = s < 0 ? T0 : T1; const tA = s < 0 ? tt - 0.06 : tt, tB = s < 0 ? tt : tt + 0.06; box(B.trim, M.trim, tA, 0, f - 0.25, tB, head + 0.25, f); box(B.trim, M.trim, tA, 0, t, tB, head + 0.25, t + 0.25); box(B.trim, M.trim, tA, head, f - 0.25, tB, head + 0.25, t + 0.25); }
    addColl(xs, 25.6, xs + 0.15, 28.6);
  } else if (type === 'garage') {
    // stained horizontal wood-plank garage door, no windows (front image)
    const tt = tm + 0.05, gw = M.garageWood || (M.garageWood = new THREE.MeshStandardMaterial({ color: 0x6f4d34, roughness: 0.7 }));
    bx(B.shell, gw, f, 0, tt, t, head, tt + 0.15);
    for (let y = 0.5; y < head - 0.1; y += 0.5) bx(B.shell, M.darkWood, f, y - 0.015, tt + 0.15, t, y + 0.015, tt + 0.165);
    for (const y of [2, 4, 6]) bx(B.shell, M.black, f, y - 0.02, tt + 0.15, t, y + 0.02, tt + 0.17);
    extTrim();
    const [X1, , Z1] = P(f, T0, 0), [X2, , Z2] = P(t, T1, 0); addColl(X1, Z1, X2, Z2);
  }
}

// ---------- floors, ceilings, cans
export function buildFloorsCeilings(B, M) {
  for (const r of ROOMS) {
    for (const q of r.rects) {
      const [x1, z1, x2, z2] = q;
      let fm = M[r.floor];
      if (r.floor === 'b2floor') { quad(B.b2A, M.b2floorA, V(x1, 0.005, z2), V(x2 - x1, 0, 0), V(0, 0, z1 - z2)); quad(B.b2B, M.b2floorB, V(x1, 0.005, z2), V(x2 - x1, 0, 0), V(0, 0, z1 - z2)); }
      else quad(B.shell, fm, V(x1, r.id === 'deck' ? -0.3 : 0.005, z2), V(x2 - x1, 0, 0), V(0, 0, z1 - z2));
      if (r.clg > 0) {
        const cm = r.outdoor ? M.soffit : M.ceiling;
        if (r.id === 'gallery') { // skylight well
          const [sx1, sz1, sx2, sz2] = SKYLIGHT;
          if (q[0] < sx1 && q[2] > sx2 && q[1] < sz1 && q[3] > sz2) {
            const y = r.clg;
            quad(B.ceil, cm, V(x1, y, z1), V(x2 - x1, 0, 0), V(0, 0, sz1 - z1));
            quad(B.ceil, cm, V(x1, y, sz2), V(x2 - x1, 0, 0), V(0, 0, z2 - sz2));
            quad(B.ceil, cm, V(x1, y, sz1), V(sx1 - x1, 0, 0), V(0, 0, sz2 - sz1));
            quad(B.ceil, cm, V(sx2, y, sz1), V(x2 - sx2, 0, 0), V(0, 0, sz2 - sz1));
            box(B.ceil, { px: M.paint, nx: M.paint, pz: M.paint, nz: M.paint }, sx1, y, sz1, sx2, y + 1.5, sz2, 'pxnxpznz');
            quad(B.ceil, M.paint, V(sx1, y, sz1), V(0, 0, sz2 - sz1), V(0, 1.5, 0));
            quad(B.ceil, M.paint, V(sx2, y, sz2), V(0, 0, sz1 - sz2), V(0, 1.5, 0));
            quad(B.ceil, M.paint, V(sx2, y, sz1), V(sx1 - sx2, 0, 0), V(0, 1.5, 0));
            quad(B.ceil, M.paint, V(sx1, y, sz2), V(sx2 - sx1, 0, 0), V(0, 1.5, 0));
            quad(B.ceil, M.skylight, V(sx1, y + 1.5, sz1), V(sx2 - sx1, 0, 0), V(0, 0, sz2 - sz1));
            continue;
          }
        }
        quad(B.ceil, cm, V(x1, r.clg, z1), V(x2 - x1, 0, 0), V(0, 0, z2 - z1));
      }
    }
    // recessed cans on a ~5' grid inside each rect
    if (r.outdoor || r.id === 'garage' || r.clg === 0) continue;
    const can = new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16);
    for (const q of r.rects) {
      const w = q[2] - q[0], d = q[3] - q[1]; if (w < 3 || d < 3) continue;
      const nx = Math.max(1, Math.round(w / 6)), nz = Math.max(1, Math.round(d / 6));
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const x = q[0] + w * (i + 0.5) / nx, z = q[1] + d * (k + 0.5) / nz;
        if (r.id === 'gallery' && x > SKYLIGHT[0] - 0.5 && x < SKYLIGHT[2] + 0.5 && z > SKYLIGHT[1] - 0.5 && z < SKYLIGHT[3] + 0.5) continue;
        const g = can.clone(); g.translate(x, r.clg - 0.016, z); B.ceil.add(g, M.can);
      }
    }
  }
  // slab edge / foundation
  for (const [x1, z1, x2, z2] of FOOTPRINT) box(B.shell, M.foundation, x1, -0.6, z1, x2, 0, z2, 'py');
  // subfloor just under the room floors, so door thresholds (wall thickness) show wood instead of the lawn below
  const sub = M[(ROOMS.find(r => r.id === 'entry') || {}).floor] || M.foundation;
  for (const [x1, z1, x2, z2] of FOOTPRINT) quad(B.shell, sub, V(x1, -0.004, z2), V(x2 - x1, 0, 0), V(0, 0, z1 - z2));
}

// ---------- roof
function hipRoof(B, M, x1, z1, x2, z2, e, pitch) {
  const w = x2 - x1, d = z2 - z1;
  const along = w >= d; const run = (along ? d : w) / 2; const top = e + run * pitch;
  const R = (a, b, c, ua, ub, uc) => tri(B.roof, M.roof, a, b, c, ua, ub, uc);
  const slope = Math.sqrt(1 + pitch * pitch);
  if (along) {
    const r1 = V(x1 + run, top, (z1 + z2) / 2), r2 = V(x2 - run, top, (z1 + z2) / 2);
    const A = V(x1, e, z2), Bq = V(x2, e, z2), C = V(x2, e, z1), D = V(x1, e, z1);
    const sv = run * slope;
    // south face
    R(A, Bq, r2, [x1, 0], [x2, 0], [x2 - run, sv]); R(A, r2, r1, [x1, 0], [x2 - run, sv], [x1 + run, sv]);
    // north face
    R(C, D, r1, [-x2, 0], [-x1, 0], [-(x1 + run), sv]); R(C, r1, r2, [-x2, 0], [-(x1 + run), sv], [-(x2 - run), sv]);
    // hips
    R(D, A, r1, [z1, 0], [z2, 0], [(z1 + z2) / 2, sv]); R(Bq, C, r2, [-z2, 0], [-z1, 0], [-(z1 + z2) / 2, sv]);
  } else {
    const r1 = V((x1 + x2) / 2, top, z1 + run), r2 = V((x1 + x2) / 2, top, z2 - run);
    const A = V(x1, e, z2), Bq = V(x2, e, z2), C = V(x2, e, z1), D = V(x1, e, z1);
    const sv = run * slope;
    R(Bq, C, r1, [z2, 0], [z1, 0], [z1 + run, sv]); R(Bq, r1, r2, [z2, 0], [z1 + run, sv], [z2 - run, sv]);
    R(D, A, r2, [-z1, 0], [-z2, 0], [-(z2 - run), sv]); R(D, r2, r1, [-z1, 0], [-(z2 - run), sv], [-(z1 + run), sv]);
    R(A, Bq, r2, [x1, 0], [x2, 0], [(x1 + x2) / 2, sv]); R(C, D, r1, [-x2, 0], [-x1, 0], [-(x1 + x2) / 2, sv]);
  }
  // fascia + soffit
  const fh = 0.55, ft = 0.12;
  box(B.roof, M.fascia, x1 - ft, e - fh, z1 - ft, x2 + ft, e, z1);
  box(B.roof, M.fascia, x1 - ft, e - fh, z2, x2 + ft, e, z2 + ft);
  box(B.roof, M.fascia, x1 - ft, e - fh, z1, x1, e, z2);
  box(B.roof, M.fascia, x2, e - fh, z1, x2 + ft, e, z2);
  quad(B.roof, M.soffit, V(x1, e - fh, z1), V(x2 - x1, 0, 0), V(0, 0, z2 - z1));
}
export function buildRoof(B, M) {
  // flat TPO roof behind parapets (sheet A-3): zone A (kitchen, living, garage, foyer) parapet 13.33', zone B (bedrooms,
  // laundry, porch) 11.5'. The exterior walls in plan.js run up to these heights; here are the roof decks and parapet steps.
  const ZA = 13.33, ZB = 11.5, s = M.stucco;
  const tpo = M.tpo || (M.tpo = new THREE.MeshStandardMaterial({ color: 0xcfcdc6, roughness: 0.9 }));
  const [sx1, sz1, sx2, sz2] = SKYLIGHT;
  // zone A deck, cut around the 4040 skylight
  box(B.roof, tpo, 0.2, 12.3, 0.2, sx1, 12.6, 48.0); box(B.roof, tpo, sx2, 12.3, 0.2, 34.4, 12.6, 48.0);
  box(B.roof, tpo, sx1, 12.3, 0.2, sx2, 12.6, sz1); box(B.roof, tpo, sx1, 12.3, sz2, sx2, 12.6, 48.0);
  box(B.roof, s, sx1 - 0.3, 10.5, sz1 - 0.3, sx2 + 0.3, 12.8, sz1); box(B.roof, s, sx1 - 0.3, 10.5, sz2, sx2 + 0.3, 12.8, sz2 + 0.3);
  box(B.roof, s, sx1 - 0.3, 10.5, sz1, sx1, 12.8, sz2); box(B.roof, s, sx2, 10.5, sz1, sx2 + 0.3, 12.8, sz2);
  quad(B.roof, M.skylight || M.glass, V(sx1, 12.75, sz2), V(sx2 - sx1, 0, 0), V(0, 0, sz1 - sz2));
  // zone A parapet steps above the lower roof: along the entry/bedroom side (x 34.2) and across the front (z 47.7)
  box(B.roof, s, 34.2, 9.5, 39.85, 34.6, ZA, 48.2); box(B.roof, s, 18.45, 9.5, 47.7, 34.6, ZA, 48.2);
  // zone B decks: bedroom wing, laundry bay, front porch
  box(B.roof, tpo, 34.6, 10.3, 18.6, 50.1, 10.6, 55.0); box(B.roof, tpo, 50.1, 10.3, 25.1, 64.5, 10.6, 52.8); box(B.roof, tpo, 50.1, 10.3, 52.8, 59.0, 10.6, 55.0);
  box(B.roof, tpo, 18.7, 10.3, 48.2, 29.3, 10.6, 52.8); box(B.roof, tpo, 29.05, 10.3, 48.2, 34.4, 10.6, 55.0);
  // covered porch: flat roof edge band carrying the zone B parapet line across the open front and side
  box(B.roof, s, 29.05, 9.5, 54.9, 34.15, ZB, 55.25); box(B.roof, s, 29.05, 9.5, 53.0, 29.5, ZB, 55.25);
  box(B.roof, M.black, 29.5, 9.42, 50.15, 34.15, 9.5, 55.25);   // dark entry canopy soffit edge (front image)
  // patio post + beams (stucco), carried up to the zone A parapet; the patio sits under the flat roof
  box(B.shell, M.stucco, 33.9, 0, 0, 34.5, 13.33, 0.6);
  box(B.shell, M.stucco, 16.0, 10.2, 0, 34.5, 13.33, 0.5);
  box(B.shell, M.stucco, 33.9, 10.2, 0, 34.5, 13.33, 9.3);
  box(B.shell, M.stucco, 15.6, 0, 0, 16.0, 13.33, 0.47);
  addColl(33.9, 0, 34.5, 0.6);
  // porch post
  box(B.shell, M.stone, 34.6 - 0.01, 0, 54.4, 34.6 + 0.01, 0.01, 54.5);
}

// ---------- site
export function buildSite(B, M) {
  const g = (mat, x1, z1, x2, z2, y) => quad(B.site, mat, V(x1, y, z2), V(x2 - x1, 0, 0), V(0, 0, z1 - z2));
  // front yard per the city site plan SP-1: curb line 70-71 (about 21 ft from the front door), street beyond; no sidewalk
  const CURB = 70;
  const EAST_PL = -5, HEDGE_Z = -4.3, DIAG = (z) => 3.91 + 0.9289 * (z + 59.47);   // property lines from SP-1: straight garage-side line, angled line on the bedroom side
  const lawn = M.lawn || M.grass;
  const lawnN = M.lawnN || (M.lawnN = lawn.clone()); lawnN.color.set(0xc9cc9a);   // neighbours' yards: a slightly duller lawn so our lot edge reads
  const shapeXZ = (pts, mat, y) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))); const geo = new THREE.ShapeGeometry(s); geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0); B.site.add(geo, mat); };
  g(lawnN, -400, -6.6, 400, CURB, -0.6);                      // ground beyond our lot
  // street corner (SP-1 "line of curb" + aerial): Avenida San Carlos runs along the front, Levante leaves it at the
  // bedroom-side corner; the front property line follows the curb return, so the angled side line meets it at about (100, 44)
  const LV = [125, 37], LD = [0.77, -0.64], LN = [0.64, 0.77], LW = 37;   // Levante south curb line, direction, normal, width
  const lv = (t, off = 0) => [LV[0] + LD[0] * t + LN[0] * off, LV[1] + LD[1] * t + LN[1] * off];
  const P0 = [55, 70.5], P1 = [84.2, 70.5], P2 = lv(-20);
  const bz = (t) => [0, 1].map(k => (1 - t) * (1 - t) * P0[k] + 2 * (1 - t) * t * P1[k] + t * t * P2[k]);
  const curve = []; for (let i = 0; i <= 16; i++) curve.push(bz(i / 16));
  // our lot (and its parkway) in the real lawn, bounded by the property lines and the curb
  shapeXZ([[EAST_PL, -6.6], [DIAG(-6.6), -6.6], [100, 44], ...curve.slice().reverse(), [EAST_PL, CURB]], lawn, -0.59);
  g(M.concrete, 1.0, 48.2, 18.0, CURB, -0.58);                // driveway
  box(B.site, M.concrete, -400, -0.62, CURB, 55, -0.45, CURB + 1);   // curb along Avenida
  for (let i = 0; i < curve.length - 1; i++) {                 // curb return into Levante
    const [xa, za] = curve[i], [xb, zb] = curve[i + 1], L = Math.hypot(xb - xa, zb - za), geo = new THREE.BoxGeometry(L, 0.17, 1.0);
    geo.rotateY(-Math.atan2(zb - za, xb - xa)); geo.translate((xa + xb) / 2, -0.535, (za + zb) / 2); B.site.add(geo, M.concrete);
  }
  { const a = lv(-20), b = lv(55), L = Math.hypot(b[0] - a[0], b[1] - a[1]), geo = new THREE.BoxGeometry(L, 0.17, 1.0);
    geo.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); geo.translate((a[0] + b[0]) / 2, -0.535, (a[1] + b[1]) / 2); B.site.add(geo, M.concrete); }
  g(M.asphalt, -400, CURB + 1, 400, 130, -0.62);              // Avenida San Carlos
  g(lawnN, -400, 130, 400, 260, -0.6);                        // across the street
  { const a = lv(-75), b = lv(55); quad(B.site, M.asphalt, V(a[0], -0.575, a[1]), V(LN[0] * LW, 0, LN[1] * LW), V(b[0] - a[0], 0, b[1] - a[1])); }   // Levante
  shapeXZ([P0, ...curve, lv(-20, LW), [P0[0], 100]], M.asphalt, -0.578);   // corner fillet
  // front walk pavers from the porch to the curb, set in the lawn
  for (let z = 55.6; z < CURB - 1.5; z += 2.6) box(B.site, M.paver, 30.0, -0.6, z, 33.6, -0.52, z + 2.1);
  // ---- backyard: hedge 40% closer than the city site plan (client, Dec 2 2026): patio edge to hedge face 6.7 -> 4.0 ft
  const hedgeMat = M.hedge || (M.hedge = new THREE.MeshStandardMaterial({ color: 0x4f6a3c, roughness: 0.95 }));
  const brush = M.brush || (M.brush = new THREE.MeshStandardMaterial({ color: 0x6b7552, roughness: 1 }));
  const town = M.town || (M.town = new THREE.MeshStandardMaterial({ color: 0x9a9878, roughness: 1 }));
  const sea = M.ocean || (M.ocean = new THREE.MeshLambertMaterial({ color: 0x2f6690, emissive: 0x0f2a40 }));   // matte so the dusk sky doesn't wash it out
  // patio apron (3 ft of pavers past the cover), then decomposed granite to the hedge
  g(M.paver, 0, -3, 34.6, 0, -0.57);
  // lawn from the paver apron to the hedge (the lot ground plane)
  // hedge: a trimmed box with a softened top, and a taller hedge along the angled property line
  const hedge = (x1, z1, x2, z2, h, w) => {
    const L = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
    const geo = new RoundedBoxGeometry(L, h, w, 2, 0.6); geo.rotateY(-a); geo.translate((x1 + x2) / 2, -0.6 + h / 2, (z1 + z2) / 2);
    B.site.add(geo, hedgeMat);
    const R = mulberry32(Math.round(x1 * 13 + z1 * 7));
    for (let t = 0.6; t < L - 0.6; t += 1.1) {
      const b = new THREE.IcosahedronGeometry(0.75 + R() * 0.35, 1);
      b.scale(1, 0.55, w / 2.2); b.rotateY(-a);
      b.translate(x1 + Math.cos(a) * t + (R() - 0.5) * 0.2, -0.6 + h - 0.15 + R() * 0.15, z1 + Math.sin(a) * t + (R() - 0.5) * 0.2);
      B.site.add(b, hedgeMat);
    }
    const n = Math.ceil(L / 2); for (let i = 0; i < n; i++) { const xa = x1 + (x2 - x1) * i / n, za = z1 + (z2 - z1) * i / n, xb = x1 + (x2 - x1) * (i + 1) / n, zb = z1 + (z2 - z1) * (i + 1) / n; addColl(Math.min(xa, xb) - w / 2, Math.min(za, zb) - w / 2, Math.max(xa, xb) + w / 2, Math.max(za, zb) + w / 2); }
  };
  hedge(EAST_PL + 1.0, HEDGE_Z - 1.0, DIAG(HEDGE_Z) - 1.5, HEDGE_Z - 1.0, 3.6, 2.6);
  hedge(DIAG(HEDGE_Z) - 1.5, HEDGE_Z - 1.0, DIAG(44) - 1.5, 44, 6.0, 3.0);   // angled side line, all the way to the front corner
  // slatted wood fence on the garage-side property line (5 ft from the garage), back hedge to the garage front, then a low hedge to the curb
  for (let k = 0; k < 6; k++) { const y = -0.4 + k * 1.0; box(B.site, M.fence, EAST_PL - 0.1, y, HEDGE_Z, EAST_PL + 0.0, y + 0.8, 47.7); }
  for (let z = HEDGE_Z; z <= 47.7; z += 8) box(B.site, M.darkWood, EAST_PL - 0.3, -0.6, z - 0.2, EAST_PL + 0.1, 5.6, z + 0.2);
  addColl(EAST_PL - 0.3, HEDGE_Z, EAST_PL + 0.1, 47.7);
  hedge(EAST_PL - 0.6, 49.0, EAST_PL - 0.6, 66.0, 2.6, 1.8);
  // ---- neighbouring houses (aerial, scaled to SP-1): simple stucco masses with hip roofs, to show the side yards
  {
    const nWall = M.nWall || (M.nWall = new THREE.MeshStandardMaterial({ color: 0xe7e0d3, roughness: 0.9 }));
    const nRoof = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, side: THREE.DoubleSide });
    const nbr = (cx, cz, ang, W, D, H, roofMat, pitch = 0.33) => {
      const wall = new THREE.BoxGeometry(W, H + 0.6, D); wall.translate(0, -0.6 + (H + 0.6) / 2, 0); wall.rotateY(ang); wall.translate(cx, 0, cz); B.site.add(wall, nWall);
      const o = 1.5, w = W / 2 + o, d = D / 2 + o, e = H, run = Math.min(w, d), top = e + run * pitch;
      const A = [-w, e, d], Bq = [w, e, d], C = [w, e, -d], Dq = [-w, e, -d];
      let tris;
      if (w >= d) { const r1 = [-(w - run), top, 0], r2 = [w - run, top, 0]; tris = [A, Bq, r2, A, r2, r1, C, Dq, r1, C, r1, r2, Dq, A, r1, Bq, C, r2]; }
      else { const r1 = [0, top, -(d - run)], r2 = [0, top, d - run]; tris = [A, Bq, r2, C, Dq, r1, Bq, C, r1, Bq, r1, r2, Dq, A, r2, Dq, r2, r1]; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(tris.map(p => [p[0] / 8, p[2] / 8]).flat(), 2)); geo.computeVertexNormals();
      geo.rotateY(ang); geo.translate(cx, 0, cz); B.site.add(geo, roofMat);
      const corners = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(([x, z]) => [cx + x * Math.cos(ang) + z * Math.sin(ang), cz - x * Math.sin(ang) + z * Math.cos(ang)]);
      addColl(Math.min(...corners.map(c => c[0])), Math.min(...corners.map(c => c[1])), Math.max(...corners.map(c => c[0])), Math.max(...corners.map(c => c[1])));
    };
    const gray = nRoof(0x6f7073), dark = nRoof(0x45474b), warm = nRoof(0x7c7a76);
    // garage side: the next house sits about 4.5 ft past the property line (about 9.5 ft wall to wall from our garage)
    nbr(-23.1, 39.5, 0, 27.2, 28.0, 10, gray);            // front wing  x -36.7..-9.5, z 25.5..53.5
    nbr(-36.25, 6.25, 0, 53.5, 38.5, 10, gray);           // main body   x -63..-9.5,  z -13..25.5
    box(B.site, nWall, -36.7, 8.6, -26, -9.5, 9.0, -12.9);   // white patio cover behind it
    for (const [x, z] of [[-36.2, -25.5], [-10, -25.5], [-36.2, -13.4]]) box(B.site, nWall, x - 0.25, -0.6, z - 0.25, x + 0.25, 8.6, z + 0.25);
    g(M.concrete, -72.5, 40, -64, CURB, -0.58);           // its driveway
    nbr(-99.5, 13.2, 0, 53, 63, 19, dark);                // next one along: two storey, x -126..-73, z -18..44.7
    // bedroom side: the house on Levante, parallel to our angled property line, about 8 ft beyond it
    const ang = Math.atan2(0.6806, 0.7327);
    nbr(100.5, 3.4, ang, 40, 39, 11, warm);
    // neighbours' level back yards (ours drops away behind the hedge)
    g(lawnN, -135, -42, EAST_PL - 0.15, -6.6, -0.6);            // only behind the two garage-side houses
    shapeXZ([[Math.max(66, DIAG(-6.6) + 0.5), -6.6], [140, -6.6], [140, -30], [66, -30]], lawnN, -0.6);   // only behind the Levante house
  }
  // natural slope beyond the hedge, dropping toward the lower town
  {
    const nx = 52, nz = 44, x0 = -300, x1 = 320, z0 = HEDGE_Z - 2.3, z1 = -560;
    const R = mulberry32(11), pos = [], uv = [];
    // neighbours' yards stay level further back (garage side to z -42, bedroom side to z -32); ours slopes from the hedge
    const start = (x, z) => (x < EAST_PL && x > -135) ? -42 : (x > Math.max(66, DIAG(z)) && x < 140 ? -30 : z0);
    const hAt = (x, z, i, j) => { const d = Math.max(0, start(x, z) - z); if (d === 0) { R(); return -0.7; } const y = -0.6 - Math.min(1, d / 3) - d * 0.55 - Math.pow(d, 1.15) * 0.05 + (R() - 0.5) * 3 * Math.min(1, d / 20); return Math.max(-130, y); };
    const H = []; for (let i = 0; i <= nx; i++) { H[i] = []; for (let j = 0; j <= nz; j++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * Math.pow(j / nz, 1.3); H[i][j] = [x, hAt(x, z, i, j), z]; } }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = H[i][j], b = H[i + 1][j], c = H[i + 1][j + 1], d = H[i][j + 1];
      for (const p of [a, c, b, a, d, c]) { pos.push(...p); uv.push(p[0] / 8, p[2] / 8); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
    B.site.add(geo, brush);
    // scattered native shrubs on the slope
    for (let k = 0; k < 70; k++) {
      const x = -60 + R() * 200, z = -15 - R() * 185, d = z0 - z;
      if ((x < EAST_PL + 8 && x > -143 && z > -52) || (x > 58 && x < 148 && z > -40)) continue;   // keep shrubs off the neighbours' level yards
      const y = Math.max(-130, -0.6 - 1 - d * 0.55 - Math.pow(d, 1.15) * 0.05);
      const r = 3 + R() * 4, s = new THREE.IcosahedronGeometry(r, 1); s.scale(1, 0.6, 1); s.translate(x, y + r * 0.35, z); B.site.add(s, hedgeMat);
    }
  }
  // distant lower town, then the ocean to the horizon
  box(B.site, town, -2500, -160, -760, 3500, -130, -190);
  {
    const R = mulberry32(23);
    const walls = [0xe2dccd, 0xece8de, 0xd2c4b0].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    const roofs = [0x96604a, 0x6e6e6e, 0xa86e50, 0x5a5c60].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    for (let k = 0; k < 120; k++) {
      const x = -900 + R() * 2400, z = -230 - R() * 480, w = 30 + R() * 25, d = 25 + R() * 20, h = 12 + R() * 12;
      box(B.site, walls[k % 3], x, -130, z - d, x + w, -130 + h, z);
      box(B.site, roofs[k % 4], x - 1, -130 + h, z - d - 1, x + w + 1, -130 + h + 4, z + 1);
    }
  }
  box(B.site, M.gravel, -2500, -134, -775, 3500, -130, -755);   // beach
  quad(B.site, sea, V(-8000, -133, -760), V(16000, 0, 0), V(0, 0, -4300));   // u x v points up
}
