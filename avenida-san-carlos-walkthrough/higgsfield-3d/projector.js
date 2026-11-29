// Photo projection: paints a photoreal still onto the 3D model from the exact spot it was taken.
// Standing on that spot you see the photo itself; step away and the photo stays stuck to the walls,
// floors and furniture it shows, fading back to the model as you leave. One photo is active at a time.
import * as THREE from 'three';

// x / z in plan feet, yaw in radians (same convention as the walk camera), fov = vertical degrees.
export const PHOTOS = [
  { id: 'entry',             name: 'Entry',                x: 31.2, z: 48.6, yaw: 0.08,             fov: 62 },
  { id: 'gallery',           name: 'Gallery',              x: 30.4, z: 30.8, yaw: Math.PI,          fov: 62 },
  { id: 'powder_bath',       name: 'Powder bath',          x: 24.7, z: 38.6, yaw: Math.PI / 2,      fov: 75 },
  { id: 'garage_hall',       name: 'Garage hall',          x: 25.0, z: 41.9, yaw: Math.PI / 2,      fov: 75 },
  { id: 'laundry',           name: 'Laundry',              x: 22.2, z: 45.0, yaw: Math.PI,          fov: 62 },
  { id: 'garage',            name: 'Garage',               x: 16.4, z: 45.8, yaw: 0.94,             fov: 70 },
  { id: 'kitchen',           name: 'Kitchen',              x: 13.2, z: 24.2, yaw: Math.PI / 4 + 0.35, fov: 62 },
  { id: 'dining_nook',       name: 'Dining nook',          x: 14.4, z: 11.8, yaw: Math.PI / 4 + 0.2,  fov: 62 },
  { id: 'great_room_2',      name: 'Great room',           x: 5.5,  z: 20.5, yaw: -1.35,            fov: 62 },
  { id: 'living_room',       name: 'Living room',          x: 21.0, z: 25.6, yaw: -0.62,            fov: 62 },
  { id: 'living_room_2',     name: 'Living room · media wall', x: 20.5, z: 13.5, yaw: -2.35,        fov: 62 },
  { id: 'patio_2',           name: 'Patio · looking in',   x: 26.0, z: 3.0,  yaw: Math.PI,          fov: 62 },
  { id: 'primary_bedroom',   name: 'Primary bedroom',      x: 45.4, z: 30.6, yaw: 0.95,             fov: 62 },
  { id: 'primary_bedroom_2', name: 'Primary bedroom · wardrobe', x: 41.0, z: 21.0, yaw: -2.5,       fov: 62 },
  { id: 'primary_closet',    name: 'Primary closet',       x: 43.0, z: 33.4, yaw: 2.6,              fov: 62 },
  { id: 'primary_bath',      name: 'Primary bath',         x: 51.4, z: 29.9, yaw: -1.75,            fov: 75 },
  { id: 'water_closet',      name: 'Primary water closet', x: 58.2, z: 34.2, yaw: -Math.PI / 2,     fov: 75 },
  { id: 'bedroom_hall',      name: 'Bedroom hall',         x: 35.4, z: 41.6, yaw: -Math.PI / 2,     fov: 70 },
  { id: 'hall_bath',         name: 'Hall bath',            x: 51.3, z: 37.4, yaw: -2.2,             fov: 75 },
  { id: 'bedroom_1',         name: 'Bedroom 1',            x: 43.4, z: 53.6, yaw: 1.25,             fov: 62 },
  { id: 'bedroom_2',         name: 'Bedroom 2',            x: 48.2, z: 45.0, yaw: -2.6,             fov: 62 },
  { id: 'bath_2',            name: 'Bath 2',               x: 59.9, z: 48.8, yaw: -1.1,             fov: 75 },
];
const ASPECT = 16 / 9, PITCH = 0.02;

export function createProjector({ renderer, scene, eye, groundAt, photoBase, exclude = [] }) {
  const U = {
    pjW: { value: 0 }, pjMap: { value: null }, pjDepth: { value: null },
    pjMat: { value: new THREE.Matrix4() }, pjNear: { value: 0.3 }, pjFar: { value: 160 },
  };
  const cam = new THREE.PerspectiveCamera(62, ASPECT, U.pjNear.value, U.pjFar.value);
  cam.rotation.order = 'YXZ';
  const depthRT = new THREE.WebGLRenderTarget(1280, 720, { depthBuffer: true });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  const loader = new THREE.TextureLoader(); const tex = {};
  let active = null, pending = null;

  function patch(m) {
    if (!m || !m.isMaterial || m.userData.pj) return;
    m.userData.pj = true;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPjWorld;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvPjWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPjWorld;\nuniform float pjW, pjNear, pjFar;\nuniform sampler2D pjMap, pjDepth;\nuniform mat4 pjMat;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (pjW > 0.002) {
    vec4 pc = pjMat * vec4(vPjWorld, 1.0);
    if (pc.w > 0.0) {
      vec3 nd = pc.xyz / pc.w; vec2 puv = nd.xy * 0.5 + 0.5;
      if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
        float zHere = -perspectiveDepthToViewZ(nd.z * 0.5 + 0.5, pjNear, pjFar);
        float zSeen = -perspectiveDepthToViewZ(unpackRGBAToDepth(texture2D(pjDepth, puv)), pjNear, pjFar);
        float vis = 1.0 - smoothstep(0.15, 0.5, zHere - zSeen);
        vec2 e = min(puv, 1.0 - puv); float edge = smoothstep(0.0, 0.035, min(e.x, e.y * 1.6));
        vec3 ph = linearToOutputTexel(vec4(texture2D(pjMap, puv).rgb, 1.0)).rgb;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, ph, clamp(pjW * vis * edge, 0.0, 1.0));
      }
    }
  }`);
    };
    const prevKey = m.customProgramCacheKey;
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + '|pj';
    m.needsUpdate = true;
  }

  function place(p) {
    cam.fov = p.fov; cam.updateProjectionMatrix();
    cam.position.set(p.x, groundAt(p.x, p.z) + eye, p.z);
    cam.rotation.set(-PITCH, p.yaw, 0); cam.updateMatrixWorld(true);
    U.pjMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  function renderDepth() {
    const hidden = exclude.filter(o => o && o.visible); hidden.forEach(o => o.visible = false);
    const prevOverride = scene.overrideMaterial, prevBg = scene.background, prevFog = scene.fog;
    scene.overrideMaterial = depthMat; scene.background = null; scene.fog = null;
    const prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(depthRT); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(prevRT); renderer.setClearColor(prevClear, prevA);
    scene.overrideMaterial = prevOverride; scene.background = prevBg; scene.fog = prevFog;
    hidden.forEach(o => o.visible = true);
    U.pjDepth.value = depthRT.texture;
  }
  function load(p) {
    if (tex[p.id]) return tex[p.id];
    tex[p.id] = new Promise(res => loader.load(photoBase + p.id + '.jpg', t => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null)));
    return tex[p.id];
  }
  async function activate(p) {
    if (active === p || pending === p) return; pending = p;
    const t = await load(p); if (pending !== p) return; pending = null;
    if (!t) return;
    active = p; place(p); U.pjMap.value = t; renderDepth();
  }

  // Score each photo by how close the walker is to where it was taken and how similar the view direction is.
  function score(p, x, z, yaw) {
    const d = Math.hypot(x - p.x, z - p.z);
    let a = yaw - p.yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const dw = 1 - THREE.MathUtils.smoothstep(d, 1.0, 5.5), aw = 1 - THREE.MathUtils.smoothstep(a, 0.25, 1.1);
    return dw * aw;
  }
  let w = 0;
  function update(x, z, yaw, enabled, dt) {
    let best = null, bs = 0;
    if (enabled) for (const p of PHOTOS) { const s = score(p, x, z, yaw); if (s > bs) { bs = s; best = p; } }
    if (best && bs > 0.02 && best !== active) { if (w < 0.05) activate(best); }
    const target = best && best === active ? bs : 0;
    w += (target - w) * Math.min(1, dt * 5);
    if (w < 0.002) w = 0;
    U.pjW.value = U.pjMap.value && U.pjDepth.value ? w : 0;
    return { weight: U.pjW.value, photo: active };
  }
  function preload(p) { load(p); }
  function refreshDepth() { if (active) renderDepth(); }
  return { patch, update, preload, refreshDepth, U, get active() { return active; } };
}
