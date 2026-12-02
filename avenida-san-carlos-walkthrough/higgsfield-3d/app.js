import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ROOMS, WALLS, roomAt, FOOTPRINT, FLAT_OUTDOOR } from './plan.js';
import { buildMaterials, skyTex, upgradeMaterials } from './tex.js';
import { createProjector, PHOTOS } from './projector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Batch, COLL, buildWalls, buildFloorsCeilings, buildRoof, buildSite } from './build.js';
import { furnish, LIGHTS, PLANTS } from './furnish.js';

const $ = (s) => document.querySelector(s);
const status = (t) => { const el = $('#loadMsg'); if (el) el.textContent = t; };
const isTouch = matchMedia('(pointer: coarse)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;
const store = { get(k, d) { try { const v = localStorage.getItem('avenidaHF.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('avenidaHF.' + k, JSON.stringify(v)); } catch {} } };
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------- renderer & scene
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(isTouch && innerWidth < innerHeight ? 78 : 66, innerWidth / innerHeight, 0.15, 5200);
camera.rotation.order = 'YXZ';

async function init() {
  status('Painting finishes');
  await nextFrame();
  const M = buildMaterials(renderer.capabilities.getMaxAnisotropy());
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const texReady = upgradeMaterials(M, renderer.capabilities.getMaxAnisotropy());
  let hdrEnv = null;
  new RGBELoader().load('./textures/sunset_1k.hdr', (hdr) => { hdrEnv = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); try { setTod(tod); } catch (e) {} }, undefined, () => {});
  status('Framing walls');
  await nextFrame();
  const names = ['shell', 'trim', 'ceil', 'roof', 'site', 'built', 'furn', 'plants', 'glass', 'pshowerA', 'pshowerB', 'b2A', 'b2B'];
  const B = Object.fromEntries(names.map(n => [n, new Batch(n)]));
  buildWalls(B, M); buildFloorsCeilings(B, M); buildRoof(B, M); buildSite(B, M);
  status('Installing millwork & furniture');
  await nextFrame();
  furnish(B, M);
  const G = {};
  for (const n of names) { G[n] = B[n].build({ cast: n !== 'site' && n !== 'glass', receive: true }); scene.add(G[n]); }
  G.site.traverse(o => { if (o.isMesh) o.castShadow = true; });

  // wall cut faces read as solid in the dollhouse
  for (const k of ['paint', 'plaster', 'romanClay', 'entryBB', 'stucco', 'extBB', 'stone', 'headboardPaint', 'paintGarage', 'calacatta', 'zellige26', 'zelligeCream', 'zelligeWhite', 'b2Tile', 'shiplap', 'foundation']) M[k].side = THREE.DoubleSide;
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e5);
  const noClip = new Set(['grass', 'concrete', 'asphalt', 'fence', 'trunk', 'agave', 'mulch', 'gravel', 'roof', 'soffit', 'fascia', 'darkWood']);
  const allMats = new Set();
  for (const [k, m] of Object.entries(M)) { const list = Array.isArray(m) ? m : [m]; for (const mm of list) { if (!mm.isMaterial) continue; allMats.add(mm); if (!noClip.has(k)) mm.clippingPlanes = [clip]; } }

  // ---------- sky, sun, lights
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1; scene.add(sky);
  const skies = { day: skyTex('#7aa6cf', '#dfe9ee', '#eef0ea'), dusk: skyTex('#41507a', '#f0b38a', '#e9c9a8'), night: skyTex('#070c1a', '#1b2742', '#1d2537') };
  const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x8a7e66, 0.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  const sm = small ? 2048 : 4096; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  sun.target.position.set(32, 0, 28); scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xe6ebec, 350, 3600);

  // night lights: one or two per room, plus porch & garage
  const pts = []; const maxL = small ? 10 : 18; const perRoom = {};
  for (const l of [...LIGHTS].sort((a, b) => b[3] - a[3])) { perRoom[l[5]] = (perRoom[l[5]] || 0) + 1; if (perRoom[l[5]] > 2 || pts.length >= maxL) continue; pts.push(l); }
  pts.push([31.8, 7.5, 52.0, 6, 14, 'porch']);
  const pointLights = pts.map(([x, y, z, i, d]) => { const p = new THREE.PointLight(0xffd7a3, 0, d * 1.6, 1.6); p.position.set(x, y, z); p.userData.i = i; p.visible = false; scene.add(p); return p; });

  const MODES = {
    day: { sky: 'day', sun: [-40, 95, 80], sunC: 0xfff1dc, sunI: 3.4, hemi: 0.3, env: 0.6, exp: 0.92, fog: 0xe3eaed, glow: 0.35, lights: 0.32, hdr: true },
    dusk: { sky: 'dusk', sun: [-110, 26, 60], sunC: 0xffb36e, sunI: 2.9, hemi: 0.22, env: 0.55, exp: 1.02, fog: 0xdcb9a0, glow: 1.2, lights: 0.55, hdr: true },
    night: { sky: 'night', sun: [60, 80, -40], sunC: 0x8aa2d8, sunI: 0.18, hemi: 0.08, env: 0.08, exp: 1.1, fog: 0x141b2c, glow: 2.6, lights: 1 },
  };
  let tod = store.get('tod', 'dusk');
  const roomEnv = scene.environment;
  function setTod(k) {
    tod = MODES[k] ? k : 'dusk'; const m = MODES[tod];
    sky.material.map = skies[m.sky]; sky.material.needsUpdate = true;
    sun.position.set(32 + m.sun[0], m.sun[1], 28 + m.sun[2]); sun.color.set(m.sunC); sun.intensity = m.sunI;
    hemi.intensity = m.hemi; renderer.toneMappingExposure = m.exp; scene.fog.color.set(m.fog);
    scene.environment = (m.hdr && hdrEnv) ? hdrEnv : roomEnv;
    for (const mm of allMats) mm.envMapIntensity = (mm === M.glass ? 1.6 : mm === M.mirror ? 1.2 : 1) * m.env;
    M.bulb.emissiveIntensity = m.glow; M.can.emissiveIntensity = m.glow * 0.5; M.screen.emissiveIntensity = tod === 'night' ? 0.4 : 0;
    M.shade.emissive.set(0x5a4020); M.shade.emissiveIntensity = m.lights * 0.9; M.skylight.emissiveIntensity = tod === 'night' ? 0.05 : 0.9;
    for (const p of pointLights) { p.visible = m.lights > 0; p.intensity = p.userData.i * 9 * m.lights; }
    document.querySelectorAll('[data-tod]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tod === tod));
    store.set('tod', tod);
  }

  // ---------- ambient occlusion (N8AO), loaded on demand so the model never depends on it
  let composer = null, aoPass = null, aoLoading = null, aoOn = false;
  async function setAO(on) {
    aoOn = !!on;
    if (!aoOn || composer || aoLoading) return;
    aoLoading = (async () => {
      try {
        const [{ EffectComposer }, { RenderPass }, { OutputPass }, { N8AOPass }] = await Promise.all([
          import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'), import('three/addons/postprocessing/OutputPass.js'), import('n8ao')]);
        const c = new EffectComposer(renderer); c.addPass(new RenderPass(scene, camera));
        aoPass = new N8AOPass(scene, camera, innerWidth, innerHeight);
        Object.assign(aoPass.configuration, { aoRadius: 2.6, distanceFalloff: 1.2, intensity: 2.2, aoSamples: 12, denoiseSamples: 6, denoiseRadius: 10, halfRes: isTouch || small, gammaCorrection: false, color: new THREE.Color(0x2a2218) });
        c.addPass(aoPass); c.addPass(new OutputPass());
        c.setPixelRatio(renderer.getPixelRatio()); c.setSize(innerWidth, innerHeight);
        composer = c;
      } catch (e) { console.warn('AO unavailable', e); aoOn = false; }
    })();
  }

  // ---------- options
  const opts = { b2: store.get('b2', 'B'), shower: store.get('shower', 'A'), furn: true, ao: store.get('ao', !isTouch), photo: store.get('photo', true) };
  function applyOpts() {
    G.b2A.visible = opts.b2 === 'A'; G.b2B.visible = opts.b2 === 'B';
    G.pshowerA.visible = opts.shower === 'A'; G.pshowerB.visible = opts.shower === 'B';
    G.furn.visible = opts.furn;
    setAO(opts.ao); store.set('ao', opts.ao); store.set('photo', opts.photo);
    document.querySelectorAll('[data-opt]').forEach(b => b.setAttribute('aria-pressed', String(opts[b.dataset.opt]) === b.dataset.val));
    store.set('b2', opts.b2); store.set('shower', opts.shower);
  }
  document.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => { const v = b.dataset.val; opts[b.dataset.opt] = v === 'true' ? true : v === 'false' ? false : v; applyOpts(); }));
  applyOpts();

  // ---------- walk camera
  const SPOTS = {
    front: [31.6, 66, 0], entry: [31.2, 48.6, 0.08], gallery: [30.6, 39.0, 0.2], living: [21.0, 25.6, -0.62], kitchen: [13.2, 24.2, Math.PI / 4 + 0.35],
    nook: [14.4, 11.8, Math.PI / 4 + 0.2], patio: [32.6, 7.8, 1.25], powder: [24.7, 38.6, Math.PI / 2], laundry: [22.2, 45.0, Math.PI], mud: [24.8, 41.9, Math.PI / 2],
    garage: [16.2, 45.6, Math.PI / 4 + 0.15], primary: [45.4, 30.6, 0.95], closet: [43.0, 33.4, 2.6], pbath: [51.4, 29.9, -1.75], wc: [58.8, 34.2, -Math.PI / 2],
    hall: [35.4, 41.6, -Math.PI / 2], hbath: [51.3, 37.4, -2.2], bed1: [43.4, 53.6, 1.25], bed2: [48.2, 45.0, -2.6], bath2: [59.9, 48.8, -1.1], porch: [31.8, 54.2, 0], deck: [41.5, 16.0, Math.PI],
  };
  const walk = { x: SPOTS.front[0], z: SPOTS.front[1], yaw: SPOTS.front[2], pitch: 0.04, y: -0.6, vx: 0, vz: 0 };
  const keys = new Set();
  const EYE = 5.4, RAD = 0.8;
  function groundAt(x, z) {
    const inR = (r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
    if (FLAT_OUTDOOR.some(inR)) return (x > 35.5 && z < 18.4) ? -0.3 : 0;
    if (FOOTPRINT.some(inR)) return 0;
    return -0.6;
  }
  function collide(x, z) {
    for (const c of COLL) {
      const cx = Math.max(c[0], Math.min(x, c[2])), cz = Math.max(c[1], Math.min(z, c[3]));
      const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 < RAD * RAD) {
        if (d2 < 1e-8) return [x, z, true];
        const d = Math.sqrt(d2), push = RAD - d; x += dx / d * push; z += dz / d * push;
      }
    }
    return [x, z, false];
  }
  function tryMove(dx, dz) {
    let nx = walk.x + dx, nz = walk.z + dz;
    for (let i = 0; i < 3; i++) [nx, nz] = collide(nx, nz);
    nx = Math.max(-12, Math.min(78, nx)); nz = Math.max(-36, Math.min(112, nz));
    walk.x = nx; walk.z = nz;
  }
  function goSpot(id) {
    const s = SPOTS[id]; if (!s) return;
    if (mode !== 'walk') setMode('walk', true);
    flyTo = { x: s[0], z: s[1], yaw: s[2], t: 0, from: { x: walk.x, z: walk.z, yaw: walk.yaw } };
  }
  let flyTo = null;

  // ---------- photo projection (the rendered stills painted onto the model from where they were taken)
  const proj = createProjector({ renderer, scene, eye: EYE, groundAt, photoBase: '../higgsfield/photos/', exclude: [G.glass, sky] });
  for (const mm of allMats) if (mm !== M.glass) proj.patch(mm);
  let pj = { weight: 0, photo: null }; const baseFov = camera.fov;
  function goPhoto(id) {
    const p = PHOTOS.find(q => q.id === id); if (!p) return;
    if (mode !== 'walk') setMode('walk', true);
    proj.preload(p);
    flyTo = { x: p.x, z: p.z, yaw: p.yaw, t: 0, from: { x: walk.x, z: walk.z, yaw: walk.yaw }, pitch: 0.02 };
  }
  $('#photoList').innerHTML = PHOTOS.map(p => `<li><button type="button" data-photo="${p.id}"><img loading="lazy" alt="" src="../higgsfield/photos/${p.id}.jpg"><span>${p.name}</span></button></li>`).join('');
  $('#photoList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; goPhoto(b.dataset.photo); if (small) closePanels(); });

  // ---------- dollhouse
  const orbit = new OrbitControls(camera, canvas);
  orbit.enabled = false; orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI * 0.46; orbit.minDistance = 18; orbit.maxDistance = 220; orbit.target.set(32, 0, 28);
  let mode = 'walk';
  let tween = null;
  function setMode(m, instant = false) {
    if (m === mode) return; mode = m;
    const doll = mode === 'doll';
    G.ceil.visible = !doll; G.roof.visible = !doll; clip.constant = doll ? 8.6 : 1e5;
    orbit.enabled = doll;
    const fromP = camera.position.clone(), fromQ = camera.quaternion.clone();
    if (doll) {
      const tgt = new THREE.Vector3(Math.max(4, Math.min(60, walk.x)), 0, Math.max(4, Math.min(52, walk.z)));
      if (walk.z > 58 || walk.z < -2) tgt.set(32, 0, 28);
      orbit.target.copy(tgt);
      const to = tgt.clone().add(new THREE.Vector3(26, 62, 52));
      tween = { t: 0, fromP, fromQ, toP: to, look: tgt, dur: instant ? 0 : 0.9 };
    } else {
      tween = { t: 0, fromP, fromQ, toWalk: true, dur: instant ? 0 : 0.9 };
    }
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('#joy').hidden = !(isTouch && mode === 'walk');
    updateHint();
  }
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('[data-tod]').forEach(b => b.addEventListener('click', () => setTod(b.dataset.tod)));

  // ---------- input: keyboard, drag look, joystick
  addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('input,select,textarea')) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e', 'shift'].includes(k)) { keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); } if (k === 'm') togglePanel('#mapPanel'); if (k === 'v') setMode(mode === 'walk' ? 'doll' : 'walk'); });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'walk') return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || mode !== 'walk') return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    const s = isTouch ? 0.0055 : 0.0042;
    walk.yaw += dx * s; walk.pitch = Math.max(-1.1, Math.min(1.2, walk.pitch - dy * s));
    flyTo = null; markUsed();
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dblclick', (e) => { if (mode !== 'walk') return; walkToScreen(e.clientX, e.clientY); });

  // tap-to-walk on the floor (dollhouse tap jumps into walk at that spot)
  const ray = new THREE.Raycaster();
  function floorPoint(cx, cy) {
    const r = canvas.getBoundingClientRect(); const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, camera); const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }
  function walkToScreen(cx, cy) { const p = floorPoint(cx, cy); if (!p) return; const d = Math.hypot(p.x - walk.x, p.z - walk.z); if (d > 40) return; flyTo = { x: p.x, z: p.z, yaw: walk.yaw, t: 0, from: { x: walk.x, z: walk.z, yaw: walk.yaw }, walk: true }; }
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt) return; const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); const dt = performance.now() - downAt.t; downAt = null;
    if (moved > 8 || dt > 350) return;
    if (mode === 'doll') { const p = floorPoint(e.clientX, e.clientY); if (p && roomAt(p.x, p.z) && !roomAt(p.x, p.z).outdoor) { walk.x = p.x; walk.z = p.z; [walk.x, walk.z] = collide(walk.x, walk.z); walk.pitch = 0.05; setMode('walk'); } }
  });

  // joystick
  const joy = { x: 0, y: 0, id: null };
  const joyEl = $('#joy'), knob = $('#joy .knob');
  joyEl.hidden = !isTouch;
  joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; };
  joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
  function joyMove(e) {
    const r = joyEl.getBoundingClientRect(); const R = r.width / 2; let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; flyTo = null; markUsed();
  }

  // ---------- HUD
  const fmtFt = (v) => { const ft = Math.floor(v + 1e-6), inch = Math.round((v - ft) * 12); return inch === 12 ? `${ft + 1}'-0"` : `${ft}'-${inch}"`; };
  let lastRoom = undefined, lastKey = '';
  function updateHud(r) {
    const back = !r && walk.z < 0; const key = (r ? r.id : back ? 'back' : 'none') + mode; if (key === lastKey) return; lastKey = key; lastRoom = r;
    const name = $('#roomName'), meta = $('#roomMeta'), notes = $('#roomNotes');
    if (mode === 'doll' && !r) { name.textContent = 'Dollhouse'; meta.textContent = 'Drag to orbit · pinch or scroll to zoom · tap a room to step in'; notes.innerHTML = ''; return; }
    if (back && mode !== 'doll') { name.textContent = 'Backyard'; meta.textContent = 'Hedge 4\' past the patio · natural slope and ocean view beyond'; notes.innerHTML = '<li>Decomposed granite strip to a trimmed hedge</li><li>Ocean view over the hedge</li>'; return; }
    if (!r) { name.textContent = 'Front Yard'; meta.textContent = '200 Avenida San Carlos · San Clemente, CA'; notes.innerHTML = '<li>Smooth white stucco (Snow Omega), flat roof with parapets</li><li>El Dorado stone on the garage, stained wood plank garage door</li><li>Black windows, no grids · drought-tolerant planting</li>'; return; }
    name.textContent = r.name;
    const q = r.rects[0]; const w = q[2] - q[0], d = q[3] - q[1];
    meta.textContent = (r.clg ? `${fmtFt(r.clg)} CLG · ` : '') + `${fmtFt(w)} × ${fmtFt(d)}`;
    notes.innerHTML = (r.notes || []).map(n => `<li>${n}</li>`).join('');
    document.querySelectorAll('#roomList button').forEach(b => b.setAttribute('aria-current', b.dataset.room === r.id ? 'true' : 'false'));
  }

  // room list
  const order = ['entry', 'gallery', 'living', 'kitchen', 'nook', 'patio', 'powder', 'mud', 'laundry', 'garage', 'primary', 'closet', 'pbath', 'hall', 'hbath', 'bed1', 'bed2', 'bath2'];
  $('#roomList').innerHTML = `<li><button type="button" data-room="front">Front Yard</button></li>` + order.map(id => { const r = ROOMS.find(q => q.id === id); return `<li><button type="button" data-room="${id}">${r.name}</button></li>`; }).join('');
  $('#roomList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; goSpot(b.dataset.room); if (small) closePanels(); });

  // panels
  const panels = ['#roomsPanel', '#photosPanel', '#optPanel', '#mapPanel'];
  function closePanels(except) { for (const p of panels) if (p !== except) { $(p).hidden = true; const t = document.querySelector(`[aria-controls="${p.slice(1)}"]`); if (t) t.setAttribute('aria-expanded', 'false'); } }
  function togglePanel(sel) { const el = $(sel); const open = el.hidden; if (small) closePanels(sel); el.hidden = !open; const t = document.querySelector(`[aria-controls="${sel.slice(1)}"]`); if (t) t.setAttribute('aria-expanded', String(open)); if (sel === '#mapPanel' && open) drawMap(); }
  document.querySelectorAll('[aria-controls]').forEach(b => b.addEventListener('click', () => togglePanel('#' + b.getAttribute('aria-controls'))));
  if (small) $('#mapPanel').hidden = true;
  $('#notesToggle').addEventListener('click', () => { const c = $('#hud').classList.toggle('collapsed'); $('#notesToggle').setAttribute('aria-expanded', String(!c)); });
  if (small) { $('#hud').classList.add('collapsed'); $('#notesToggle').setAttribute('aria-expanded', 'false'); }

  // ---------- plan map
  const mapC = $('#map'), mctx = mapC.getContext('2d');
  const MB = { x0: -3, z0: -3, x1: 67, z1: 58 };
  function mapScale() { const r = mapC.getBoundingClientRect(); return Math.min(r.width / (MB.x1 - MB.x0), r.height / (MB.z1 - MB.z0)); }
  function drawMap() {
    const r = mapC.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(devicePixelRatio, 2); mapC.width = r.width * dpr; mapC.height = r.height * dpr;
    const s = mapScale(); const ox = (r.width - (MB.x1 - MB.x0) * s) / 2, oz = (r.height - (MB.z1 - MB.z0) * s) / 2;
    mapC._t = { s, ox, oz };
    const X = (x) => ox + (x - MB.x0) * s, Z = (z) => oz + (z - MB.z0) * s;
    const cs = getComputedStyle(document.documentElement);
    const col = (n) => cs.getPropertyValue(n).trim();
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, r.width, r.height);
    for (const rm of ROOMS) { mctx.fillStyle = rm.outdoor ? col('--map-out') : col('--map-room'); for (const q of rm.rects) mctx.fillRect(X(q[0]), Z(q[1]), (q[2] - q[0]) * s, (q[3] - q[1]) * s); }
    if (lastRoom) { mctx.fillStyle = col('--map-hi'); for (const q of lastRoom.rects) mctx.fillRect(X(q[0]), Z(q[1]), (q[2] - q[0]) * s, (q[3] - q[1]) * s); }
    mctx.fillStyle = col('--map-wall');
    for (const w of WALLS) {
      const [x1, z1, x2, z2, , ops] = w; const alongX = (x2 - x1) >= (z2 - z1);
      let cur = alongX ? x1 : z1; const end = alongX ? x2 : z2;
      const seg = (a, b) => alongX ? mctx.fillRect(X(a), Z(z1), (b - a) * s, Math.max(1.2, (z2 - z1) * s)) : mctx.fillRect(X(x1), Z(a), Math.max(1.2, (x2 - x1) * s), (b - a) * s);
      for (const op of [...ops].sort((p, q) => p[0] - q[0])) { if (op[0] > cur) seg(cur, op[0]); if (op[4] === 'window' || op[4] === 'window2') { mctx.globalAlpha = 0.35; seg(op[0], op[1]); mctx.globalAlpha = 1; } cur = Math.max(cur, op[1]); }
      if (end > cur) seg(cur, end);
    }
    mctx.fillStyle = col('--map-label'); mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
    const fs = Math.max(8, Math.min(11, s * 1.6)); mctx.font = `${fs}px "Architects Daughter", "Comic Sans MS", cursive`;
    const short = { nook: 'NOOK', kitchen: 'KITCHEN', living: 'LIVING', patio: 'PATIO', gallery: 'GALLERY', entry: 'ENTRY', powder: 'PWDR', laundry: 'LNDRY', garage: 'GARAGE', primary: 'PRIMARY', closet: 'CLOSET', pbath: 'P. BATH', hbath: 'HALL BATH', bed1: 'BED 1', bed2: 'BED 2', bath2: 'BATH 2' };
    for (const rm of ROOMS) { const t = short[rm.id]; if (!t) continue; const q = rm.rects[0]; mctx.fillText(t, X((q[0] + q[2]) / 2), Z((q[1] + q[3]) / 2)); }
    // you are here
    const px = X(walk.x), pz = Z(walk.z);
    if (walk.x > MB.x0 && walk.x < MB.x1 && walk.z > MB.z0 && walk.z < MB.z1) {
      mctx.save(); mctx.translate(px, pz); mctx.rotate(-walk.yaw);
      mctx.fillStyle = col('--accent'); mctx.globalAlpha = 0.25; mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 26, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); mctx.closePath(); mctx.fill();
      mctx.globalAlpha = 1; mctx.beginPath(); mctx.arc(0, 0, 4.5, 0, Math.PI * 2); mctx.fill(); mctx.strokeStyle = col('--panel'); mctx.lineWidth = 1.5; mctx.stroke(); mctx.restore();
    }
  }
  mapC.addEventListener('click', (e) => {
    const t = mapC._t; if (!t) return; const r = mapC.getBoundingClientRect();
    const x = (e.clientX - r.left - t.ox) / t.s + MB.x0, z = (e.clientY - r.top - t.oz) / t.s + MB.z0;
    const rm = roomAt(x, z); if (!rm) return;
    const spot = SPOTS[rm.id]; const inSpotRoom = spot && roomAt(spot[0], spot[1]) === rm;
    const [cx, cz] = collide(x, z);
    if (mode === 'doll') { orbit.target.set(x, 0, z); tween = { t: 0, fromP: camera.position.clone(), fromQ: camera.quaternion.clone(), toP: new THREE.Vector3(x + 20, 46, z + 38), look: new THREE.Vector3(x, 0, z), dur: 0.7 }; return; }
    flyTo = { x: inSpotRoom && e.shiftKey ? spot[0] : cx, z: inSpotRoom && e.shiftKey ? spot[1] : cz, yaw: walk.yaw, t: 0, from: { x: walk.x, z: walk.z, yaw: walk.yaw } };
  });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); if (composer) composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); drawMap(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', drawMap);

  // hint
  let used = false;
  function markUsed() { if (used) return; used = true; $('#hint').classList.add('gone'); }
  function updateHint() {
    $('#hint').textContent = mode === 'doll' ? (isTouch ? 'Drag to orbit · pinch to zoom · tap a room to walk in' : 'Drag to orbit · scroll to zoom · click a room to walk in')
      : (isTouch ? 'Left stick to move · drag to look around' : 'Drag to look · WASD or arrows to move · double-click the floor to walk there');
  }
  updateHint();

  // ---------- loop
  setTod(tod);
  const clock = new THREE.Clock(); let mapTick = 0;
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    if (mode === 'walk') {
      // keyboard / joystick
      let f = 0, s = 0, turn = 0;
      if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
      if (keys.has('a')) s -= 1; if (keys.has('d')) s += 1; if (keys.has('arrowleft') || keys.has('q')) turn += 1; if (keys.has('arrowright') || keys.has('e')) turn -= 1;
      if (joy.id !== null) { f += -joy.y; s += joy.x; }
      if (f || s || turn) { flyTo = flyTo && flyTo.walk ? null : flyTo; markUsed(); }
      walk.yaw += turn * dt * 1.9;
      const speed = keys.has('shift') ? 13 : 7.5;
      const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
      const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
      const tx = walk.vx * 0.82 + (fx * f + -fz * s) * speed * 0.18, tz = walk.vz * 0.82 + (fz * f + fx * s) * speed * 0.18;
      walk.vx = tx; walk.vz = tz;
      if (Math.abs(walk.vx) + Math.abs(walk.vz) > 0.001) tryMove(walk.vx * dt, walk.vz * dt);
      if (flyTo) {
        flyTo.t += dt / (flyTo.walk ? Math.max(0.4, Math.hypot(flyTo.x - flyTo.from.x, flyTo.z - flyTo.from.z) / 10) : 0.85);
        const k = ease(Math.min(1, flyTo.t));
        if (flyTo.walk) { const nx = flyTo.from.x + (flyTo.x - flyTo.from.x) * k, nz = flyTo.from.z + (flyTo.z - flyTo.from.z) * k; tryMove(nx - walk.x, nz - walk.z); }
        else { walk.x = flyTo.from.x + (flyTo.x - flyTo.from.x) * k; walk.z = flyTo.from.z + (flyTo.z - flyTo.from.z) * k; let dy = flyTo.yaw - flyTo.from.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); walk.yaw = flyTo.from.yaw + dy * k; walk.pitch = flyTo.pitch != null ? walk.pitch + (flyTo.pitch - walk.pitch) * Math.min(1, dt * 8) : walk.pitch * 0.9; }
        if (flyTo.t >= 1) flyTo = null;
      }
      const g = groundAt(walk.x, walk.z); walk.y += (g - walk.y) * Math.min(1, dt * 10);
      const tgt = { p: new THREE.Vector3(walk.x, walk.y + EYE, walk.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-walk.pitch, walk.yaw, 0, 'YXZ')) };
      if (tween && tween.toWalk) {
        tween.t += tween.dur ? dt / tween.dur : 1; const k = ease(Math.min(1, tween.t));
        camera.position.lerpVectors(tween.fromP, tgt.p, k); camera.quaternion.slerpQuaternions(tween.fromQ, tgt.q, k);
        if (tween.t >= 1) tween = null;
      } else { camera.position.copy(tgt.p); camera.quaternion.copy(tgt.q); }
      updateHud(roomAt(walk.x, walk.z));
      pj = proj.update(walk.x, walk.z, walk.yaw, opts.photo && tod !== 'night' && !tween && (!flyTo || flyTo.t > 0.75), dt);
      const pf = pj.photo ? baseFov + (pj.photo.fov - baseFov) * pj.weight : baseFov;
      if (Math.abs(camera.fov - pf) > 0.01) { camera.fov = pf; camera.updateProjectionMatrix(); }
      $('#photoBadge').classList.toggle('on', pj.weight > 0.6);
    } else {
      pj = proj.update(0, 0, 0, false, dt); if (camera.fov !== baseFov) { camera.fov = baseFov; camera.updateProjectionMatrix(); }
      $('#photoBadge').classList.remove('on');
      if (tween && tween.toP) {
        tween.t += tween.dur ? dt / tween.dur : 1; const k = ease(Math.min(1, tween.t));
        camera.position.lerpVectors(tween.fromP, tween.toP, k);
        const m = new THREE.Matrix4().lookAt(tween.toP, tween.look, new THREE.Vector3(0, 1, 0)); const q = new THREE.Quaternion().setFromRotationMatrix(m);
        camera.quaternion.slerpQuaternions(tween.fromQ, q, k);
        if (tween.t >= 1) tween = null;
      } else orbit.update();
      updateHud(null);
    }
    if ((mapTick += dt) > 0.1 && !$('#mapPanel').hidden) { mapTick = 0; drawMap(); }
    if (aoOn && composer && mode === 'walk' && !tween && pj.weight < 0.02) { if (aoPass) aoPass.configuration.intensity = 2.2; composer.render(dt); } else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  // start on the front walk
  const startHash = (location.hash || '').slice(1);
  if (SPOTS[startHash]) { const s = SPOTS[startHash]; walk.x = s[0]; walk.z = s[1]; walk.yaw = s[2]; }
  walk.y = groundAt(walk.x, walk.z);
  window.__avenida = { SPOTS, goSpot, goPhoto, PHOTOS, proj, setMode, setTod, walk, opts, applyOpts, renderer, scene, camera, G, M, info: () => renderer.info };
  texReady.then(() => proj.refreshDepth());
  loadPlants().then(ok => { if (ok) { G.plants.visible = false; proj.refreshDepth(); } });

  // real plant models in place of the simple stand-ins
  async function loadPlants() {
    try {
      const gl = new GLTFLoader();
      const get = (id) => new Promise((res, rej) => gl.load(`./models/${id}/${id}.gltf`, res, undefined, rej));
      const [tree, leafy] = await Promise.all([get('pachira_aquatica_01'), get('potted_plant_02')]);
      const prep = (root, keep) => {
        root.updateMatrixWorld(true);
        if (keep) { const drop = []; root.traverse(o => { if (o.isMesh && !keep(o)) drop.push(o); }); drop.forEach(o => o.parent && o.parent.remove(o)); }
        const box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
        const g = new THREE.Group(); root.position.sub(new THREE.Vector3(c.x, box.min.y, c.z)); g.add(root);
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.clippingPlanes = [clip]; allMats.add(o.material); proj.patch(o.material); } });
        return { g, h: box.max.y - box.min.y };
      };
      const treeKeep = (o) => { let n = o; while (n) { if (/_d$/i.test(n.name)) return true; n = n.parent; } return false; };
      const T = prep(tree.scene, treeKeep), L = prep(leafy.scene);
      const R = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      PLANTS.forEach((pl, i) => {
        const isLeafy = pl.kind === 'leafy', src = isLeafy ? L : T;
        const g = src.g.clone(true);
        const h = isLeafy ? pl.h + pl.potR * 1.5 : pl.h * 1.05;
        g.scale.setScalar(h / src.h);
        const at = isLeafy ? pl.base : pl.top; g.position.copy(at); if (!isLeafy) g.position.y -= 0.08;
        g.rotation.y = R(i + 1) * Math.PI * 2;
        scene.add(g);
      });
      return true;
    } catch (e) { console.warn('plant models unavailable', e); return false; }
  }
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading').hidden = true, 600);
  frame();
  drawMap();
}

init().catch((e) => { console.error(e); status('Could not start the 3D view: ' + e.message); });
