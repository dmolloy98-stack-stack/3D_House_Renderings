// Procedural finish textures, painted on canvas from the design board callouts.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (c, a) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
function shade(c, k) { return c.map(v => Math.max(0, Math.min(255, v * k))); }
function mix(a, b, t) { return a.map((v, i) => v + (b[i] - v) * t); }

// draw f(x,y) at wrapped offsets so the tile repeats cleanly
function wrapDraw(w, h, x, y, r, f) { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx + r < 0 || x + dx - r > w || y + dy + r < 0 || y + dy - r > h) continue; f(x + dx, y + dy); } }

function mottle(ctx, w, h, R, colA, n, rMin, rMax, aMax) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = rMin + R() * (rMax - rMin), a = R() * aMax;
    const c = colA[(R() * colA.length) | 0];
    wrapDraw(w, h, x, y, r, (px, py) => { const g = ctx.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(px - r, py - r, r * 2, r * 2); });
  }
}
function speckle(ctx, w, h, R, n, cols, size = 1, aMax = 0.5) {
  for (let i = 0; i < n; i++) { const c = cols[(R() * cols.length) | 0]; ctx.fillStyle = rgba(c, R() * aMax); const s = size * (0.5 + R()); ctx.fillRect(R() * w, R() * h, s, s); }
}
function veins(ctx, w, h, R, n, col, widthMax, aMax, amp = 0.35) {
  for (let i = 0; i < n; i++) {
    let x = R() * w, y = R() * h; const ang = R() * Math.PI * 2; let dx = Math.cos(ang), dy = Math.sin(ang);
    const len = (0.4 + R() * 0.9) * w; const steps = 90; const lw = 0.4 + R() * widthMax; const a = 0.15 + R() * aMax;
    const pts = [];
    for (let s = 0; s < steps; s++) { pts.push([x, y]); const turn = (R() - 0.5) * amp; const c = Math.cos(turn), sn = Math.sin(turn); [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c]; x += dx * len / steps; y += dy * len / steps; }
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p[0] + ox, p[1] + oy) : ctx.moveTo(p[0] + ox, p[1] + oy));
      ctx.strokeStyle = rgba(col, a * 0.35); ctx.lineWidth = lw * 4; ctx.stroke();
      ctx.strokeStyle = rgba(col, a); ctx.lineWidth = lw; ctx.stroke();
    }
    // feather branches
    if (R() < 0.6) { const p = pts[(R() * pts.length) | 0]; ctx.beginPath(); ctx.moveTo(p[0], p[1]); let bx = p[0], by = p[1]; for (let k = 0; k < 20; k++) { bx += (R() - 0.3) * w * 0.02; by += (R() - 0.5) * w * 0.02; ctx.lineTo(bx, by); } ctx.strokeStyle = rgba(col, a * 0.6); ctx.lineWidth = lw * 0.6; ctx.stroke(); }
  }
}

function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

// ---- generators
function solidNoise(base, seed, opts = {}) {
  const { size = 256, mottles = 60, rMin = 20, rMax = 90, aMax = 0.12, light = 1.06, dark = 0.94, specks = 0, speckCols } = opts;
  const c = cv(size), x = c.getContext('2d'), R = rng(seed), b = hex(base);
  x.fillStyle = rgba(b, 1); x.fillRect(0, 0, size, size);
  mottle(x, size, size, R, [shade(b, light), shade(b, dark)], mottles, rMin * size / 256, rMax * size / 256, aMax);
  if (specks) speckle(x, size, size, R, specks, speckCols || [shade(b, 0.8), shade(b, 1.15)], 1.2, 0.35);
  return c;
}

function woodGrain(base, seed, size = 512, vertical = true) {
  const c = cv(size), x = c.getContext('2d'), R = rng(seed), b = hex(base);
  x.fillStyle = rgba(b, 1); x.fillRect(0, 0, size, size);
  // broad bands
  for (let i = 0; i < 26; i++) { const p = R() * size, wd = 4 + R() * 40; x.fillStyle = rgba(R() < 0.5 ? shade(b, 0.9) : shade(b, 1.07), 0.18 + R() * 0.2); x.fillRect(p, 0, wd, size); if (p + wd > size) x.fillRect(p - size, 0, wd, size); }
  // fine grain lines
  for (let i = 0; i < 260; i++) {
    let px = R() * size; const a = 0.05 + R() * 0.16, lw = 0.4 + R() * 1.3, col = shade(b, 0.72 + R() * 0.12);
    x.beginPath(); x.moveTo(px, 0); for (let y = 0; y <= size; y += 16) { px += (R() - 0.5) * 1.4; x.lineTo(px, y); }
    x.strokeStyle = rgba(col, a); x.lineWidth = lw; x.stroke();
  }
  // rays / flecks typical of white oak
  for (let i = 0; i < 90; i++) { x.fillStyle = rgba(shade(b, 1.12), 0.25 * R()); x.fillRect(R() * size, R() * size, 1 + R() * 2, 6 + R() * 18); }
  if (!vertical) { const c2 = cv(size), x2 = c2.getContext('2d'); x2.translate(size, 0); x2.rotate(Math.PI / 2); x2.drawImage(c, 0, 0); return c2; }
  return c;
}

function oakFloor(seed) {
  // 1024 px = 13 planks of 7.5" = 8.125 ft square; planks run along U (east-west)
  const size = 1024, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  const grain = woodGrain('#c9ab83', seed + 1, 512, false);
  const n = 13, ph = size / n;
  for (let r = 0; r < n; r++) {
    let pos = -R() * 400;
    while (pos < size) {
      const len = 260 + R() * 520; const tone = 0.88 + R() * 0.2;
      x.save(); x.beginPath(); x.rect(pos, r * ph, len, ph); x.clip();
      x.drawImage(grain, pos - R() * 200, r * ph - R() * 300, 512 * 2, 512);
      x.fillStyle = tone > 1 ? `rgba(255,248,236,${(tone - 1) * 1.6})` : `rgba(120,90,60,${(1 - tone) * 1.3})`; x.fillRect(pos, r * ph, len, ph);
      x.restore();
      // seams
      x.fillStyle = 'rgba(90,65,40,0.55)'; x.fillRect(pos, r * ph, 1.5, ph);
      if (pos + len > size) { // wrap the remainder
        x.save(); x.beginPath(); x.rect(0, r * ph, pos + len - size, ph); x.clip(); x.drawImage(grain, pos - size - R() * 10, r * ph - 100, 1024, 512); x.restore();
      }
      pos += len;
    }
    x.fillStyle = 'rgba(80,58,36,0.45)'; x.fillRect(0, r * ph, size, 1.2);
  }
  return c;
}

function stoneSlab(base, veinCol, seed, opts = {}) {
  const { size = 1024, n = 14, wMax = 2.2, aMax = 0.55, warm = null } = opts;
  const c = cv(size), x = c.getContext('2d'), R = rng(seed), b = hex(base);
  x.fillStyle = rgba(b, 1); x.fillRect(0, 0, size, size);
  mottle(x, size, size, R, [shade(b, 1.04), shade(b, 0.95), ...(warm ? [hex(warm)] : [])], 120, 30, 220, 0.18);
  veins(x, size, size, R, n, hex(veinCol), wMax, aMax);
  veins(x, size, size, R, n * 2, shade(hex(veinCol), 1.25), wMax * 0.4, aMax * 0.5);
  speckle(x, size, size, R, 3000, [shade(b, 0.9), shade(b, 1.05)], 1.5, 0.25);
  return c;
}

// rectangular tile field: tw/th in px, grout px
function tileField(opts) {
  const { size = 512, tw, th, grout = 2, base, vary = 0.06, groutCol = '#d9d4cb', seed = 1, offsetRows = 0, glossy = false, edge = 0.12, colors } = opts;
  const c = cv(size), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = groutCol; x.fillRect(0, 0, size, size);
  const rows = Math.round(size / th), cols = Math.round(size / tw);
  for (let r = 0; r < rows; r++) for (let k = -1; k <= cols; k++) {
    const off = (r % 2) * offsetRows * tw; const tx = k * tw + off, ty = r * th;
    const bc = colors ? hex(colors[(R() * colors.length) | 0]) : hex(base);
    const col = shade(bc, 1 - vary + R() * vary * 2);
    const draw = (ox) => {
      const X = tx + ox + grout / 2, Y = ty + grout / 2, W = tw - grout, H = th - grout;
      x.fillStyle = rgba(col, 1); x.fillRect(X, Y, W, H);
      if (glossy) { // handmade zellige: pooled glaze, darker edges, highlight
        const g = x.createRadialGradient(X + W * (0.3 + R() * 0.4), Y + H * (0.3 + R() * 0.4), 0, X + W / 2, Y + H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, rgba(shade(col, 1.08), 0.9)); g.addColorStop(0.7, rgba(col, 0)); g.addColorStop(1, rgba(shade(col, 0.82), 0.7));
        x.fillStyle = g; x.fillRect(X, Y, W, H);
      }
      x.strokeStyle = rgba(shade(col, 0.85), edge); x.lineWidth = 1; x.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
    };
    draw(0); if (tx + tw > size) draw(-size); if (tx < 0) draw(size);
  }
  return c;
}

function mosaicStar(seed) {
  const size = 512, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  const marbleW = stoneSlab('#e9e9e7', '#9c9fa3', seed, { size: 512, n: 8, wMax: 1, aMax: 0.4 });
  const marbleG = stoneSlab('#9ea3a8', '#e5e6e7', seed + 3, { size: 512, n: 8, wMax: 1, aMax: 0.4 });
  x.drawImage(marbleG, 0, 0);
  // 4 star motifs per tile (each 6"), white petals on gray
  const cell = size / 2;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const cx = i * cell + cell / 2, cy = j * cell + cell / 2;
    x.save(); x.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const r1 = cell * 0.5, r2 = cell * 0.2; x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.lineTo(cx + Math.cos(a + Math.PI / 8) * r2, cy + Math.sin(a + Math.PI / 8) * r2); }
    x.closePath(); x.clip(); x.drawImage(marbleW, 0, 0); x.restore();
    x.strokeStyle = 'rgba(80,84,88,0.5)'; x.lineWidth = 1.2; x.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const r1 = cell * 0.5, r2 = cell * 0.2; x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.lineTo(cx + Math.cos(a + Math.PI / 8) * r2, cy + Math.sin(a + Math.PI / 8) * r2); }
    x.closePath(); x.stroke();
  }
  x.strokeStyle = 'rgba(70,72,76,0.35)'; x.lineWidth = 2; for (let k = 0; k <= 2; k++) { x.beginPath(); x.moveTo(k * cell, 0); x.lineTo(k * cell, size); x.stroke(); x.beginPath(); x.moveTo(0, k * cell); x.lineTo(size, k * cell); x.stroke(); }
  return c;
}

function linesTex(base, spacingPx, size, vertical, lineCol, opts = {}) {
  const c = cv(size), x = c.getContext('2d'), b = hex(base), R = rng(opts.seed || 3);
  x.fillStyle = rgba(b, 1); x.fillRect(0, 0, size, size);
  if (opts.mottle) mottle(x, size, size, R, [shade(b, 1.03), shade(b, 0.97)], 40, 30, 120, 0.12);
  const n = Math.round(size / spacingPx);
  for (let i = 0; i < n; i++) {
    const p = i * size / n;
    const w = opts.batten || 0;
    if (w) { // raised batten: highlight + shadow
      x.fillStyle = rgba(shade(b, 1.04), 1); vertical ? x.fillRect(p, 0, w, size) : x.fillRect(0, p, size, w);
      x.fillStyle = rgba(hex(lineCol), 0.28); vertical ? x.fillRect(p + w, 0, 2, size) : x.fillRect(0, p + w, size, 2);
      x.fillStyle = 'rgba(255,255,255,0.5)'; vertical ? x.fillRect(p, 0, 1, size) : x.fillRect(0, p, size, 1);
    } else {
      x.fillStyle = rgba(hex(lineCol), 0.45); vertical ? x.fillRect(p, 0, 1.5, size) : x.fillRect(0, p, size, 1.5);
      x.fillStyle = 'rgba(255,255,255,0.35)'; vertical ? x.fillRect(p + 1.5, 0, 1, size) : x.fillRect(0, p + 1.5, size, 1);
    }
  }
  return c;
}

function stackedStone(seed) {
  const size = 1024, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = '#b9b0a3'; x.fillRect(0, 0, size, size);
  const cols = ['#e4dccd', '#d8cdb9', '#efe8dc', '#cfc3ae', '#ddd3c4', '#c9bca5', '#e9e1d2'];
  let y = 0;
  while (y < size) {
    const h = 34 + R() * 70; let xx = -R() * 200;
    while (xx < size) {
      const w = 70 + R() * 200; const col = hex(cols[(R() * cols.length) | 0]);
      const draw = (ox) => {
        const X = xx + ox + 3, Y = y + 3, W = w - 6, H = Math.min(h, size - y) - 6; if (H <= 2) return;
        x.fillStyle = rgba(col, 1); x.beginPath(); const rr = 6; x.roundRect ? x.roundRect(X, Y, W, H, rr) : x.rect(X, Y, W, H); x.fill();
        const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(60,50,40,0.22)'); x.fillStyle = g; x.fill();
        for (let k = 0; k < 40; k++) { x.fillStyle = rgba(shade(col, 0.8 + R() * 0.35), 0.35); x.fillRect(X + R() * W, Y + R() * H, 2 + R() * 6, 1 + R() * 3); }
      };
      draw(0); if (xx + w > size) draw(-size);
      xx += w;
    }
    y += h;
  }
  return c;
}

function roofSeam() {
  const size = 256, c = cv(size), x = c.getContext('2d');
  x.fillStyle = '#2c2e30'; x.fillRect(0, 0, size, size);
  const n = 4; // 16" panels over 64"
  for (let i = 0; i < n; i++) { const p = i * size / n; x.fillStyle = '#3d4043'; x.fillRect(p, 0, 3, size); x.fillStyle = '#1d1e20'; x.fillRect(p + 3, 0, 3, size); }
  return c;
}

function grassTex(seed) {
  const size = 512, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = '#6f8a47'; x.fillRect(0, 0, size, size);
  mottle(x, size, size, R, [hex('#81994f'), hex('#5f7a3c'), hex('#8ea45d')], 160, 10, 70, 0.35);
  for (let i = 0; i < 9000; i++) { x.fillStyle = rgba(R() < 0.5 ? hex('#9fb36a') : hex('#4e6a31'), 0.4); x.fillRect(R() * size, R() * size, 1, 2 + R() * 3); }
  return c;
}

function stripesFabric(base, stripe, seed, spacing = 40, w = 8) {
  const size = 256, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let p = 0; p < size; p += spacing) { x.fillStyle = stripe; x.fillRect(p, 0, w, size); }
  speckle(x, size, size, R, 3000, [hex('#ffffff'), hex('#8a8378')], 1, 0.12);
  return c;
}

function rugTex(kind, seed) {
  const size = 512, c = cv(size), x = c.getContext('2d'), R = rng(seed);
  if (kind === 'living') {
    x.fillStyle = '#d9cfbf'; x.fillRect(0, 0, size, size);
    mottle(x, size, size, R, [hex('#cbbfac'), hex('#e6ddcf'), hex('#b9ab95')], 200, 8, 50, 0.4);
    x.strokeStyle = 'rgba(150,135,112,0.35)'; x.lineWidth = 3; for (let i = 0; i < 18; i++) { x.beginPath(); const y = R() * size; x.moveTo(0, y); for (let k = 0; k < 12; k++) x.lineTo(k * size / 11, y + (R() - 0.5) * 30); x.stroke(); }
    x.strokeStyle = 'rgba(120,105,85,0.5)'; x.lineWidth = 10; x.strokeRect(14, 14, size - 28, size - 28);
  } else if (kind === 'bed') {
    x.fillStyle = '#e8e1d6'; x.fillRect(0, 0, size, size);
    for (let i = 0; i < 8000; i++) { x.fillStyle = rgba(R() < 0.5 ? hex('#cfc6b8') : hex('#f4efe7'), 0.6); x.fillRect(R() * size, R() * size, 2, 2); }
    x.strokeStyle = 'rgba(110,100,88,0.55)'; x.lineWidth = 4; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0, 60 + k * 80); for (let t = 0; t <= 16; t++) x.lineTo(t * size / 16, 60 + k * 80 + (t % 2 ? 14 : -14)); x.stroke(); }
  } else if (kind === 'blue') {
    x.fillStyle = '#c7ccc9'; x.fillRect(0, 0, size, size);
    mottle(x, size, size, R, [hex('#8f9ea6'), hex('#d9d6cd'), hex('#6f7f8a')], 260, 6, 40, 0.45);
    x.strokeStyle = 'rgba(70,82,92,0.6)'; x.lineWidth = 12; x.strokeRect(24, 24, size - 48, size - 48);
  } else if (kind === 'jute') {
    x.fillStyle = '#b79c74'; x.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) for (let xx = 0; xx < size; xx += 8) { x.fillStyle = rgba(((xx + y) / 8) % 2 ? hex('#a68a62') : hex('#c8ae88'), 0.9); x.fillRect(xx, y, 7, 7); }
  }
  return c;
}

function artTex(seed, palette) {
  const w = 512, h = 384, c = cv(w, h), x = c.getContext('2d'), R = rng(seed);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, palette[0]); g.addColorStop(1, palette[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let layer = 0; layer < 4; layer++) {
    x.fillStyle = palette[2 + (layer % (palette.length - 2))]; x.globalAlpha = 0.55 + layer * 0.1; x.beginPath();
    const base = h * (0.45 + layer * 0.12); x.moveTo(0, h); x.lineTo(0, base);
    for (let k = 0; k <= 10; k++) x.lineTo(k * w / 10, base - Math.sin(k * 0.7 + seed + layer) * 25 - R() * 30);
    x.lineTo(w, h); x.closePath(); x.fill();
  }
  x.globalAlpha = 1; speckle(x, w, h, R, 4000, [hex('#ffffff'), hex('#000000')], 1, 0.06);
  return c;
}

function skyTex(top, mid, bottom) {
  const c = cv(4, 256), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top); g.addColorStop(0.48, mid); g.addColorStop(0.5, bottom); g.addColorStop(1, bottom); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export { skyTex };

export function buildMaterials(maxAniso) {
  const M = {};
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const T = (canvas, tileFt, srgb = true) => { const t = tex(canvas, srgb); t.anisotropy = maxAniso; t.repeat.set(1 / tileFt, 1 / tileFt); return t; };

  // walls & ceilings
  M.paint = std({ color: 0xffffff, map: T(solidNoise('#eeece6', 11, { aMax: 0.05 }), 9), roughness: 0.92 });   // SW 7004 Snowbound
  M.ceiling = std({ color: 0xffffff, map: M.paint.map, roughness: 0.95 });
  M.paintGarage = std({ color: 0xf1efea, roughness: 0.95 });
  M.plaster = std({ map: T(solidNoise('#ece7df', 12, { aMax: 0.14, mottles: 140, rMin: 10, rMax: 70 }), 7), roughness: 0.96 });   // Creative White plaster
  M.romanClay = std({ map: T(solidNoise('#e2d8ca', 13, { aMax: 0.22, mottles: 200, rMin: 8, rMax: 60, light: 1.08, dark: 0.9 }), 6), roughness: 0.9 });
  M.entryBB = std({ map: T(linesTex('#efede8', 51.2, 512, false, '#8a8478', { batten: 7, mottle: true }), 10 * 512 / 51.2 / 12), roughness: 0.85 }); // 10" horizontal
  M.shiplap = std({ map: T(linesTex('#efede8', 64, 512, true, '#7d776d', { mottle: true }), 4), roughness: 0.85 });
  M.headboardPaint = std({ color: 0xffffff, map: T(solidNoise('#b9b2a6', 14, { aMax: 0.05 }), 9), roughness: 0.9 });
  M.feltedWool = std({ color: 0xb2aa9b, roughness: 0.8 });       // SW 9171
  M.foggyDay = std({ color: 0x7c878b, roughness: 0.7 });         // Foggy Day blue-gray
  M.cabinetPaint = std({ color: 0xedebe5, roughness: 0.6 });

  // wood
  const oakC = woodGrain('#cfb38c', 21, 512, true);
  M.oak = std({ map: T(oakC, 2.2), roughness: 0.62 });
  M.oakH = std({ map: T(woodGrain('#cfb38c', 22, 512, false), 2.2), roughness: 0.62 });
  M.oakFloor = std({ map: T(oakFloor(23), 8.125), roughness: 0.55 });
  M.walnut = std({ map: T(woodGrain('#5d4634', 24, 512, true), 2), roughness: 0.55 });
  M.darkWood = std({ map: T(woodGrain('#3a2f27', 25, 512, true), 2), roughness: 0.5 });
  M.frontDoor = std({ map: T(linesTex('#c9ab82', 40, 512, true, '#6e5638', { seed: 4 }), 1.6), roughness: 0.55 });
  M.frontDoor.map.image.getContext('2d').globalAlpha = 1;

  // stone & tile
  M.taj = std({ map: T(stoneSlab('#e8e0d1', '#b89f7c', 31, { warm: '#d8c9ae', n: 10, wMax: 3, aMax: 0.35 }), 7), roughness: 0.22 });
  M.calacatta = std({ map: T(stoneSlab('#f1f0ec', '#a19f9a', 32, { n: 9, wMax: 3.2, aMax: 0.32 }), 9), roughness: 0.18 });
  M.dolomite = std({ map: T(stoneSlab('#eeeeec', '#a7a8a7', 33, { n: 16, wMax: 1.6, aMax: 0.45 }), 5), roughness: 0.2 });
  M.quarzoBianco = std({ map: T(stoneSlab('#f0efed', '#c4c4c2', 34, { n: 10, wMax: 1.2, aMax: 0.35 }), 5), roughness: 0.2 });
  M.citrine = std({ map: T(stoneSlab('#f3f1ec', '#c5a66a', 35, { n: 10, wMax: 2, aMax: 0.5 }), 6), roughness: 0.2 });
  M.quartzWhite = std({ map: T(stoneSlab('#efeeeb', '#bdbcb8', 36, { n: 8, wMax: 1.2, aMax: 0.3 }), 6), roughness: 0.22 });
  M.limestone = std({ map: T(tileField({ size: 512, tw: 256, th: 128, grout: 2, base: '#d8cfc0', vary: 0.04, groutCol: '#c8bfb0', offsetRows: 0.5, seed: 41 }), 4), roughness: 0.75 });
  M.porcelain = std({ map: T(tileField({ size: 512, tw: 256, th: 128, grout: 2, base: '#ddd8cf', vary: 0.03, groutCol: '#cdc7bd', offsetRows: 0.5, seed: 42 }), 4), roughness: 0.55 });
  M.zelligeWhite = std({ map: T(tileField({ size: 512, tw: 85.3, th: 85.3, grout: 2, base: '#f3f1ec', vary: 0.035, groutCol: '#e3e0d9', glossy: true, seed: 43 }), 2), roughness: 0.12 });
  M.zelligeCream = std({ map: T(tileField({ size: 512, tw: 85.3, th: 85.3, grout: 2, base: '#ece5d6', vary: 0.045, groutCol: '#ddd6c8', glossy: true, seed: 44 }), 2), roughness: 0.12 });
  M.zelligeCasablanca = std({ map: T(tileField({ size: 512, tw: 85.3, th: 85.3, grout: 2, base: '#efe7d8', vary: 0.06, groutCol: '#e2dccf', glossy: true, seed: 45, colors: ['#f1e9db', '#e9dfcc', '#f4eee4'] }), 2), roughness: 0.1 });
  M.zellige26 = std({ map: T(tileField({ size: 512, tw: 85.3, th: 256, grout: 2, base: '#f6f5f1', vary: 0.03, groutCol: '#e6e4de', glossy: true, seed: 46 }), 2), roughness: 0.1 });
  M.b2Tile = std({ map: T(tileField({ size: 512, tw: 64, th: 256, grout: 2, base: '#efebe3', vary: 0.03, groutCol: '#dedad2', glossy: true, seed: 47 }), 2.66), roughness: 0.15 });
  M.b2floorA = std({ map: T(linesTex('#d7d0c4', 32, 512, false, '#a59c8e', { mottle: true, seed: 7 }), 2), roughness: 0.6 });
  M.b2floorB = std({ map: T(tileField({ size: 512, tw: 256, th: 128, grout: 2, base: '#e2ddd3', vary: 0.03, groutCol: '#d0cabf', offsetRows: 0.5, seed: 48 }), 4), roughness: 0.6 });
  M.mosaic = std({ map: T(mosaicStar(49), 1), roughness: 0.3 });
  M.paver = std({ map: T(tileField({ size: 512, tw: 256, th: 256, grout: 3, base: '#d6cfc2', vary: 0.04, groutCol: '#bdb5a7', seed: 50 }), 4), roughness: 0.8 });

  // exterior
  M.stucco = std({ map: T(solidNoise('#f2f0ea', 61, { aMax: 0.06, specks: 9000, speckCols: [hex('#d8d4cb'), hex('#ffffff')] }), 6), roughness: 0.98 }); // Snow Omega
  M.extBB = std({ map: T(linesTex('#f2f0ea', 128, 512, true, '#7d786f', { batten: 10, mottle: true }), 4), roughness: 0.9 });
  M.stone = std({ map: T(stackedStone(62), 7), roughness: 0.95 });
  M.roof = std({ map: T(roofSeam(), 5.33), roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
  M.fascia = std({ color: 0xf1efe9, roughness: 0.8 });
  M.soffit = std({ color: 0xf3f1eb, roughness: 0.9 });
  M.trim = std({ color: 0xf2f0ea, roughness: 0.7 });
  M.foundation = std({ color: 0xbdb8ae, roughness: 1 });
  M.grass = std({ map: T(grassTex(63), 12), roughness: 1 });
  M.lawn = std({ map: T(grassTex(63), 12), roughness: 1 });   // real lawn (kept procedural: not swapped for the DG photo)
  M.concrete = std({ map: T(solidNoise('#cdc9c1', 64, { aMax: 0.08, specks: 6000 }), 10), roughness: 0.92 });
  M.asphalt = std({ map: T(solidNoise('#4a4b4d', 65, { aMax: 0.1, specks: 9000, speckCols: [hex('#6a6b6d'), hex('#2f3032')] }), 10), roughness: 0.95 });
  M.epoxy = std({ map: T(solidNoise('#a7a7a3', 66, { aMax: 0.06, specks: 12000, speckCols: [hex('#dedcd6'), hex('#5e5e5b'), hex('#8c8a84')] }), 6), roughness: 0.35 });
  M.mulch = std({ color: 0x5b4636, roughness: 1 });
  M.gravel = std({ map: T(solidNoise('#d8d2c5', 67, { aMax: 0.1, specks: 15000, speckCols: [hex('#a89f8f'), hex('#f2ede3'), hex('#8d8578')] }), 6), roughness: 1 });
  M.garageDoor = std({ color: 0xc9bfae, roughness: 0.6 });
  M.fence = std({ map: T(woodGrain('#8a6a4c', 68, 256, false), 3), roughness: 0.8 });

  // metals, glass
  M.brass = std({ color: 0xc8a35e, metalness: 1, roughness: 0.32 });
  M.black = std({ color: 0x1f1f20, metalness: 0.6, roughness: 0.45 });
  M.frame = std({ color: 0x1c1d1f, metalness: 0.3, roughness: 0.5 });
  M.chrome = std({ color: 0xdcdcdc, metalness: 1, roughness: 0.15 });
  M.steel = std({ color: 0xb9babb, metalness: 0.9, roughness: 0.35 });
  M.glass = std({ color: 0xcfe0e6, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide });
  M.mirror = std({ color: 0xc9d0d2, metalness: 0.55, roughness: 0.06 });
  M.porcelainWhite = std({ color: 0xf6f6f3, roughness: 0.12 });
  M.tv = std({ color: 0x0b0c0d, roughness: 0.18, metalness: 0.2 });
  M.applianceW = std({ color: 0xf1f1ee, roughness: 0.3 });
  M.applianceGlass = std({ color: 0x15171a, roughness: 0.1, metalness: 0.3 });

  // soft goods
  const fab = (base, seed, tile = 2, rough = 1) => std({ map: T(solidNoise(base, seed, { aMax: 0.08, specks: 6000, speckCols: [shade(hex(base), 0.85), shade(hex(base), 1.1)] }), tile), roughness: rough });
  M.boucle = fab('#ebe5da', 71, 1.5);
  M.linen = fab('#e4ddd1', 72, 1.5);
  M.linenWhite = fab('#f3f1ec', 73, 1.5);
  M.greyUph = fab('#a9a59e', 74, 1.5);
  M.oatUph = fab('#cdbfa8', 75, 1.5);
  M.charcoal = fab('#5b5a57', 76, 1.5);
  M.blueFab = fab('#76838e', 77, 1.5);
  M.leather = std({ color: 0x9a6a42, roughness: 0.55 });
  M.stripe = std({ map: T(stripesFabric('#f2efe8', '#59626a', 78), 1.2), roughness: 1 });
  M.rugLiving = std({ map: T(rugTex('living', 81), 1), roughness: 1 });
  M.rugBed = std({ map: T(rugTex('bed', 82), 1), roughness: 1 });
  M.rugBlue = std({ map: T(rugTex('blue', 83), 1), roughness: 1 });
  M.rugJute = std({ map: T(rugTex('jute', 84), 1), roughness: 1 });
  M.rattan = std({ map: T(linesTex('#b99568', 10, 256, true, '#7a5a37', { seed: 9 }), 0.6), roughness: 0.8, side: THREE.DoubleSide });
  M.shade = std({ color: 0xf3ede2, roughness: 1, side: THREE.DoubleSide, emissive: 0x000000 });
  M.plant = std({ color: 0x5d7a4a, roughness: 0.9, side: THREE.DoubleSide });
  M.olive = std({ color: 0x8b9a78, roughness: 0.95 });
  M.trunk = std({ color: 0x6b5a4a, roughness: 1 });
  M.agave = std({ color: 0x8aa39b, roughness: 0.8 });
  M.pot = std({ color: 0xd9d2c4, roughness: 0.9 });
  M.terracotta = std({ color: 0xb77c5a, roughness: 0.9 });
  M.ceramicDark = std({ color: 0x3c3a37, roughness: 0.6 });
  M.book = std({ color: 0xbfb2a0, roughness: 0.9 });
  M.clothes = [0xd9d2c5, 0x8e9aa4, 0x2f3338, 0xb7a48b, 0xece9e2, 0x6d6a63, 0xa38f7b].map(c => std({ color: c, roughness: 1 }));
  M.carPaint = std({ color: 0x8f969c, metalness: 0.6, roughness: 0.3 });
  M.tire = std({ color: 0x1c1c1c, roughness: 0.9 });
  M.washer = std({ color: 0xeeeeea, roughness: 0.3 });
  M.art1 = std({ map: tex(artTex(1, ['#d9d2c4', '#cfc5b3', '#a8a28f', '#8d9584', '#c7b89c'])), roughness: 0.9 });
  M.art2 = std({ map: tex(artTex(2, ['#dfe3e4', '#d7d3c9', '#9fb0b6', '#7f9198', '#c9c2b2'])), roughness: 0.9 });
  M.art3 = std({ map: tex(artTex(3, ['#e6ddd0', '#d6c3a8', '#b49a7a', '#8a7360', '#d9cdb9'])), roughness: 0.9 });
  M.art4 = std({ map: tex(artTex(4, ['#e3e1da', '#cfd2cc', '#8e9c8f', '#5d6d61', '#b7b8a4'])), roughness: 0.9 });

  // light sources (emissive, brightened at night)
  M.bulb = std({ color: 0xfff6e5, emissive: 0xffe2b0, emissiveIntensity: 0.4, roughness: 0.5 });
  M.can = std({ color: 0xf7f5f0, emissive: 0xffe6bd, emissiveIntensity: 0.15, roughness: 0.5 });
  M.skylight = std({ color: 0xdfeef6, emissive: 0xd6ecff, emissiveIntensity: 0.9, roughness: 0.2 });
  M.screen = std({ color: 0x0b0c0d, emissive: 0x2a3a44, emissiveIntensity: 0.0, roughness: 0.2 });
  return M;
}

// ---------- photoreal texture upgrade: swaps the procedural canvases for generated material photos.
// Each entry: material key -> [file, tile size in feet, options]. Loads in the background; the
// procedural look stays in place for anything that fails to load.
const UPGRADES = {
  oakFloor: ['oak_floor.jpg', 6, { stretch: 2.6 }],
  paint: ['plaster.jpg', 9, { color: 0xfbf9f5 }], ceiling: ['plaster.jpg', 9, { color: 0xf3f4f6 }],
  plaster: ['plaster.jpg', 6], headboardPaint: ['plaster.jpg', 8, { color: 0xc9c1b4 }],
  taj: ['taj.jpg', 5], calacatta: ['calacatta.jpg', 6],
  oak: ['oak.jpg', 2.6], oakH: ['oak.jpg', 2.6, { rotate: true }],
  limestone: ['limestone.jpg', 4], paver: ['paver.jpg', 4],
  zelligeWhite: ['zellige.jpg', 2, { color: 0xfffdf8 }], zelligeCream: ['zellige.jpg', 2], zelligeCasablanca: ['zellige.jpg', 2],
  stucco: ['stucco.jpg', 6], stone: ['ledgestone.jpg', 6],
  grass: ['dg.jpg', 7, { color: 0xcdbfa9 }], gravel: ['dg.jpg', 6, { color: 0xd8ccb8 }],
  boucle: ['boucle_d.jpg', 1.3, { color: 0xebe5da }], oatUph: ['boucle_d.jpg', 1.3, { color: 0xcdbfa8 }],
  linen: ['linen_d.jpg', 1.4, { color: 0xe4ddd1 }], linenWhite: ['linen_d.jpg', 1.4, { color: 0xf6f3ee }],
  greyUph: ['linen_d.jpg', 1.4, { color: 0xa9a59e }], charcoal: ['linen_d.jpg', 1.4, { color: 0x5b5a57 }], blueFab: ['linen_d.jpg', 1.4, { color: 0x76838e }],
};
export function upgradeMaterials(M, maxAniso, base = './textures/') {
  const loader = new THREE.TextureLoader(); const cache = {};
  const load = (file) => cache[file] || (cache[file] = new Promise((res) => loader.load(base + file, res, undefined, () => res(null))));
  return Promise.all(Object.entries(UPGRADES).map(async ([key, [file, tile, o = {}]]) => {
    const src = await load(file); const m = M[key]; if (!src || !m) return;
    const t = src.clone(); t.needsUpdate = true;
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
    t.repeat.set(1 / tile, 1 / (tile * (o.stretch || 1))); if (o.rotate) { t.rotation = Math.PI / 2; }
    m.map = t; m.color.set(o.color ?? 0xffffff); m.needsUpdate = true;
  }));
}
