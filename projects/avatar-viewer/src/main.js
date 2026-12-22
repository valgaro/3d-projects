import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createEnvironmentManager } from './environments.js';

if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
  document.documentElement.classList.add('light');
}

const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const loaderEl = document.getElementById('loader');
const hintEl = document.getElementById('hint');

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// ---- Scene & Studio Reflections ----
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

// ---- Camera & OrbitControls ----
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 0.72;
controls.maxDistance = 5.4;
controls.minPolarAngle = 0.30;
controls.maxPolarAngle = Math.PI * 0.54;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.0;

function getViewportAspect() {
  const rect = stage.getBoundingClientRect();
  return rect.width / Math.max(1, rect.height);
}

function fullBodyPose() {
  const aspect = getViewportAspect();
  const dist = aspect < 0.65 ? 4.65 : aspect < 0.85 ? 4.30 : 4.05;
  return {
    pos: new THREE.Vector3(-0.48, 1.24, dist),
    target: new THREE.Vector3(0, 1.06, 0),
  };
}

function facePose() {
  const aspect = getViewportAspect();
  const dist = aspect < 0.65 ? 1.12 : aspect < 0.85 ? 0.98 : 0.84;
  return {
    pos: new THREE.Vector3(-0.14, 1.66, dist),
    target: new THREE.Vector3(0, 1.63, 0.01),
  };
}

const initialPose = fullBodyPose();
camera.position.copy(initialPose.pos);
controls.target.copy(initialPose.target);
controls.update();

// ---- 3-Point Studio Lighting ----
const hemiLight = new THREE.HemisphereLight('#dce8ff', '#3a3430', 0.75);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight('#fff6ec', 2.05);
keyLight.position.set(2.4, 3.8, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 12;
keyLight.shadow.camera.left = -1.6;
keyLight.shadow.camera.right = 1.6;
keyLight.shadow.camera.top = 2.6;
keyLight.shadow.camera.bottom = -0.4;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#b5d0ff', 0.85);
fillLight.position.set(-2.8, 1.8, 2.0);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight('#dbeafe', 1.15);
rimLight.position.set(-0.6, 2.6, -3.2);
scene.add(rimLight);

// ---- Floor & Pedestal Ring ----
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1.8, 48),
  new THREE.ShadowMaterial({ opacity: 0.28 })
);
floor.rotation.x = -Math.PI * 0.5;
floor.receiveShadow = true;
scene.add(floor);

const pedRing = new THREE.Mesh(
  new THREE.RingGeometry(0.46, 0.485, 64),
  new THREE.MeshBasicMaterial({
    color: '#64748b',
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  })
);
pedRing.rotation.x = -Math.PI * 0.5;
pedRing.position.y = 0.001;
scene.add(pedRing);

const envMgr = createEnvironmentManager(
  scene,
  { hemi: hemiLight, key: keyLight, fill: fillLight, rim: rimLight },
  floor,
  pedRing
);

// ---- Texture Luminance Normalization for Clean Arbitrary Recoloring ----
function makeTintableTexture(origTex, { gamma = 0.72, gain = 1.15, floor = 0.22, warmBlend = 0.0 } = {}) {
  const img = origTex?.image;
  if (!img || !img.width || !img.height) return origTex;
  const w = img.width;
  const h = img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const norm = Math.min(1, Math.max(floor, Math.pow(Math.max(lum, 0.001), gamma) * gain));
    const outR = (norm * (1 - warmBlend) + Math.min(1, r * 1.18) * warmBlend) * 255;
    const outG = (norm * (1 - warmBlend) + Math.min(1, g * 1.18) * warmBlend) * 255;
    const outB = (norm * (1 - warmBlend) + Math.min(1, b * 1.18) * warmBlend) * 255;
    d[i] = Math.round(Math.min(255, outR));
    d[i + 1] = Math.round(Math.min(255, outG));
    d[i + 2] = Math.round(Math.min(255, outB));
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = origTex.flipY;
  tex.wrapS = origTex.wrapS;
  tex.wrapT = origTex.wrapT;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---- Appearance Palette (Default skin tone = 4th swatch #bd8763) ----
const defaultLook = {
  shirt: '#d63638',
  pants: '#2e4461',
  shoes: '#e4e6ea',
  skin: '#bd8763',
};

const originalLook = {
  shirt: '#cfc4aa',
  pants: '#3a2c26',
  shoes: '#8f6c42',
  skin: '#dfaa88',
};

const materialRefs = {
  shirt: [],
  pants: [],
  shoes: [],
  skin: [],
  hair: [],
  origMaps: new Map(),
  tintMaps: new Map(),
};

let customTintEnabled = false;

function setCustomTintMode(enabled) {
  const wasDisabled = !customTintEnabled;
  customTintEnabled = enabled;
  for (const group of ['shirt', 'pants', 'shoes', 'skin']) {
    for (const m of materialRefs[group]) {
      const targetMap = enabled ? materialRefs.tintMaps.get(m) : materialRefs.origMaps.get(m);
      if (targetMap && m.map !== targetMap) {
        m.map = targetMap;
        m.needsUpdate = true;
      }
      if (!enabled) m.color.set('#ffffff');
    }
  }
  if (enabled && wasDisabled) {
    const s = document.getElementById('colShirt')?.value || defaultLook.shirt;
    const p = document.getElementById('colPants')?.value || defaultLook.pants;
    const sh = document.getElementById('colShoes')?.value || defaultLook.shoes;
    const sk = document.getElementById('colSkin')?.value || defaultLook.skin;
    for (const m of materialRefs.shirt) m.color.set(s);
    for (const m of materialRefs.pants) m.color.set(p);
    for (const m of materialRefs.shoes) m.color.set(sh);
    for (const m of materialRefs.skin) m.color.set(sk);
  }
}

function applyColors(look) {
  setCustomTintMode(true);
  for (const m of materialRefs.shirt) m.color.set(look.shirt);
  for (const m of materialRefs.pants) m.color.set(look.pants);
  for (const m of materialRefs.shoes) m.color.set(look.shoes);
  for (const m of materialRefs.skin) m.color.set(look.skin);
}

// ---- Avatar + Real AnimationMixer ----
const avatarHolder = new THREE.Group();
scene.add(avatarHolder);

let mixer = null;
let feetMesh = null;
let avatarModel = null;
const actions = {};
let activeAnimKey = 'relax';
let currentAction = null;

// Real ballistic jump physics (g = 9.81 m/s²)
const GRAVITY = 9.81;
const JUMP_PEAK_HEIGHT = 0.48; // meters (~48 cm athletic vertical jump)
const JUMP_TAKEOFF_VY = Math.sqrt(2 * GRAVITY * JUMP_PEAK_HEIGHT); // ~3.07 m/s
const JUMP_CROUCH_DUR = 0.22; // seconds of anticipation bend before takeoff
const JUMP_LAND_DUR = 0.48;   // seconds of landing shock absorption
const JUMP_PAUSE_DUR = 0.38;  // brief grounded pause between jumps

let jumpPhase = null; // 'crouch' | 'air' | 'land' | 'pause'
let jumpPhaseTime = 0;
let jumpY = 0;
let jumpVy = 0;
let baseModelY = 0;

const tmpVec = new THREE.Vector3();

/**
 * Computes exact lowest world Y of the skinned feet mesh so the soles
 * sit flush on the floor (y = 0) with zero hover.
 */
function measureSkinnedMinY(skinnedMesh) {
  if (!skinnedMesh) return 0;
  skinnedMesh.updateMatrixWorld(true);
  if (skinnedMesh.skeleton) skinnedMesh.skeleton.update();
  const posAttr = skinnedMesh.geometry.attributes.position;
  let minY = Infinity;
  const step = Math.max(1, Math.floor(posAttr.count / 350));
  for (let i = 0; i < posAttr.count; i += step) {
    skinnedMesh.getVertexPosition(i, tmpVec);
    tmpVec.applyMatrix4(skinnedMesh.matrixWorld);
    if (tmpVec.y < minY) minY = tmpVec.y;
  }
  return Number.isFinite(minY) ? minY : 0;
}

function playAction(name, { fade = 0.3, loop = THREE.LoopRepeat, speed = 1.0 } = {}) {
  const next = actions[name];
  if (!next) return null;
  if (currentAction === next && loop === THREE.LoopRepeat) return next;

  next.reset();
  next.setLoop(loop, loop === THREE.LoopOnce ? 1 : Infinity);
  next.clampWhenFinished = loop === THREE.LoopOnce;
  next.timeScale = speed;
  next.enabled = true;
  next.play();

  if (currentAction && currentAction !== next) {
    currentAction.crossFadeTo(next, fade, true);
  }
  currentAction = next;
  return next;
}

function triggerAnimation(key) {
  activeAnimKey = key;
  jumpPhaseTime = 0;

  if (key === 'relax') {
    jumpPhase = null;
    playAction('Idle_Loop', { fade: 0.35 });
  } else if (key === 'wave') {
    jumpPhase = null;
    playAction('Interact', { fade: 0.25, speed: 0.92 });
  } else if (key === 'dance') {
    jumpPhase = null;
    playAction('Dance_Loop', { fade: 0.30, speed: 1.0 });
  } else if (key === 'walk') {
    jumpPhase = null;
    playAction('Walk_Loop', { fade: 0.28, speed: 1.0 });
  } else if (key === 'jump') {
    jumpPhase = 'crouch';
    jumpPhaseTime = 0;
    jumpY = 0;
    jumpVy = 0;
    playAction('Jump_Start', { fade: 0.12, loop: THREE.LoopOnce, speed: 1.6 });
  }
}

// ---- Load Quaternius UBC Bearded Male + Real UAL Skeletal Animations ----
const gltfLoader = new GLTFLoader();

async function initAvatar() {
  try {
    const [avatarGltf, animMainGltf, animExtraGltf] = await Promise.all([
      gltfLoader.loadAsync('/models/avatar.glb'),
      gltfLoader.loadAsync('/models/animations.glb'),
      gltfLoader.loadAsync('/models/animations_extra.glb'),
    ]);

    const model = avatarGltf.scene;
    avatarModel = model;

    // Clone materials per garment mesh so Remera, Pantalón, Calzado, and Piel recolor independently
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const mat = obj.material.clone();
      obj.material = mat;

      const n = obj.name;
      if (n === 'Hair_SimpleParted' || n === 'Hair_Beard' || n === 'Eyebrows') {
        mat.color.set('#1f1713');
        mat.roughness = 0.80;
        mat.metalness = 0.02;
        materialRefs.hair.push(mat);
      } else if (n === 'Eyes') {
        mat.roughness = 0.10;
        mat.metalness = 0.0;
      } else if (n === 'Male_Peasant_Body' || n === 'Male_Peasant_Arms_1') {
        mat.roughness = 0.86;
        mat.metalness = 0.0;
        materialRefs.origMaps.set(mat, mat.map);
        materialRefs.tintMaps.set(mat, makeTintableTexture(mat.map, { gamma: 0.65, gain: 1.15, floor: 0.18 }));
        materialRefs.shirt.push(mat);
      } else if (n === 'Male_Peasant_Legs') {
        mat.roughness = 0.88;
        mat.metalness = 0.0;
        materialRefs.origMaps.set(mat, mat.map);
        materialRefs.tintMaps.set(mat, makeTintableTexture(mat.map, { gamma: 0.42, gain: 1.42, floor: 0.42 }));
        materialRefs.pants.push(mat);
      } else if (n === 'Male_Peasant_Feet') {
        feetMesh = obj;
        mat.roughness = 0.62;
        mat.metalness = 0.04;
        materialRefs.origMaps.set(mat, mat.map);
        materialRefs.tintMaps.set(mat, makeTintableTexture(mat.map, { gamma: 0.52, gain: 1.32, floor: 0.32 }));
        materialRefs.shoes.push(mat);
      } else if (n === 'SuperHero_Male' || n === 'Male_Peasant_Arms_2') {
        mat.roughness = 0.62;
        mat.metalness = 0.0;
        materialRefs.origMaps.set(mat, mat.map);
        materialRefs.tintMaps.set(
          mat,
          makeTintableTexture(mat.map, { gamma: 0.58, gain: 1.16, floor: 0.30, warmBlend: 0.18 })
        );
        materialRefs.skin.push(mat);
      }
    });

    // Normalize height to 1.85m
    model.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = new THREE.Vector3();
    const rawCenter = new THREE.Vector3();
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);

    const targetHeight = 1.85;
    const scale = targetHeight / Math.max(0.001, rawSize.y);
    model.scale.setScalar(scale);
    model.position.set(
      -rawCenter.x * scale,
      -rawBox.min.y * scale,
      -rawCenter.z * scale
    );
    avatarHolder.add(model);
    avatarHolder.updateMatrixWorld(true);

    // Bind real Quaternius Universal Animation Library clips (65-bone 1:1 skeleton match)
    mixer = new THREE.AnimationMixer(model);
    const allClips = [...animMainGltf.animations, ...animExtraGltf.animations];
    for (const clip of allClips) {
      if (!actions[clip.name]) {
        const cleaned = clip.clone();
        // Keep vertical pelvis motion (Y) so knees stay grounded, while zeroing horizontal X/Z drift
        cleaned.tracks = cleaned.tracks
          .filter((tr) => tr.name !== 'root.position')
          .map((tr) => {
            if (tr.name === 'pelvis.position') {
              const tCopy = tr.clone();
              const vals = tCopy.values;
              const baseX = vals[0];
              const baseZ = vals[2];
              for (let i = 0; i < vals.length; i += 3) {
                vals[i] = baseX;
                vals[i + 2] = baseZ;
              }
              return tCopy;
            }
            return tr;
          });
        actions[clip.name] = mixer.clipAction(cleaned);
      }
    }

    // Apply default look & pose, then ground exact skinned foot soles flush onto floor y = 0
    applyColors(defaultLook);
    triggerAnimation('relax');
    mixer.update(0.016);
    avatarHolder.updateMatrixWorld(true);
    const soleMinY = measureSkinnedMinY(feetMesh);
    model.position.y -= soleMinY;
    baseModelY = model.position.y;

    loaderEl.style.display = 'none';
  } catch (err) {
    console.error('Failed to load avatar or animations:', err);
    loaderEl.textContent = 'No se pudo cargar el avatar 3D.';
  }
}

initAvatar();

// ---- Smooth Camera Transitions ----
let camTransition = null;
function animateCameraTo(pos, target) {
  camTransition = {
    startPos: camera.position.clone(),
    endPos: pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: target.clone(),
    t: 0,
  };
}

controls.addEventListener('start', () => {
  camTransition = null;
  if (hintEl && !hintEl.classList.contains('hidden')) {
    hintEl.classList.add('hidden');
  }
  if (controls.autoRotate) {
    controls.autoRotate = false;
    document.getElementById('toggleSpin').classList.remove('active');
  }
});

// ---- UI: Top Bar ----
const viewFull = document.getElementById('viewFull');
const viewFace = document.getElementById('viewFace');
const toggleSpin = document.getElementById('toggleSpin');
const toggleTheme = document.getElementById('toggleTheme');

viewFull.addEventListener('click', () => {
  const pose = fullBodyPose();
  animateCameraTo(pose.pos, pose.target);
  viewFull.classList.add('active');
  viewFace.classList.remove('active');
});

viewFace.addEventListener('click', () => {
  const pose = facePose();
  animateCameraTo(pose.pos, pose.target);
  viewFace.classList.add('active');
  viewFull.classList.remove('active');
});

toggleSpin.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  toggleSpin.classList.toggle('active', controls.autoRotate);
});

toggleTheme.addEventListener('click', () => {
  document.documentElement.classList.toggle('light');
  envMgr.applyLighting(document.documentElement.classList.contains('light'));
});

// ---- UI: Tabbed Bottom Dock + Collapse ----
const dock = document.getElementById('dock');
const collapseBtn = document.getElementById('collapseDock');
const tabBtns = document.querySelectorAll('[data-tab]');
const tabPanels = document.querySelectorAll('[data-panel]');

function setDockCollapsed(collapsed) {
  dock.classList.toggle('collapsed', collapsed);
  collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  collapseBtn.setAttribute('aria-label', collapsed ? 'Mostrar controles' : 'Ocultar controles');
  collapseBtn.textContent = collapsed ? '▴' : '▾';
}

tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    setDockCollapsed(false);
    tabBtns.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    tabPanels.forEach((p) => p.classList.toggle('active', p.dataset.panel === target));
  });
});

collapseBtn.addEventListener('click', () => {
  setDockCollapsed(!dock.classList.contains('collapsed'));
});

// ---- UI: Clothing & Skin Tone ----
const colShirt = document.getElementById('colShirt');
const colPants = document.getElementById('colPants');
const colShoes = document.getElementById('colShoes');
const colSkin = document.getElementById('colSkin');
const skinDots = document.querySelectorAll('[data-skin]');

function setSkinTone(hex) {
  setCustomTintMode(true);
  colSkin.value = hex;
  for (const m of materialRefs.skin) m.color.set(hex);
  skinDots.forEach((d) =>
    d.classList.toggle('active', d.dataset.skin.toLowerCase() === hex.toLowerCase())
  );
}

colShirt.addEventListener('input', () => {
  setCustomTintMode(true);
  for (const m of materialRefs.shirt) m.color.set(colShirt.value);
});
colPants.addEventListener('input', () => {
  setCustomTintMode(true);
  for (const m of materialRefs.pants) m.color.set(colPants.value);
});
colShoes.addEventListener('input', () => {
  setCustomTintMode(true);
  for (const m of materialRefs.shoes) m.color.set(colShoes.value);
});
colSkin.addEventListener('input', () => setSkinTone(colSkin.value));

skinDots.forEach((dot) => {
  dot.addEventListener('click', () => setSkinTone(dot.dataset.skin));
});

document.getElementById('presetMyLook').addEventListener('click', () => {
  colShirt.value = defaultLook.shirt;
  colPants.value = defaultLook.pants;
  colShoes.value = defaultLook.shoes;
  applyColors(defaultLook);
  setSkinTone(defaultLook.skin);
});

document.getElementById('presetOriginal').addEventListener('click', () => {
  colShirt.value = originalLook.shirt;
  colPants.value = originalLook.pants;
  colShoes.value = originalLook.shoes;
  colSkin.value = originalLook.skin;
  setCustomTintMode(false);
  skinDots.forEach((d) => d.classList.remove('active'));
});

const outfits = [
  { shirt: '#2563eb', pants: '#1f2937', shoes: '#f3f4f6' },
  { shirt: '#15803d', pants: '#44403c', shoes: '#e7e5e4' },
  { shirt: '#18181b', pants: '#334155', shoes: '#ef4444' },
  { shirt: '#7c3aed', pants: '#1e293b', shoes: '#f8fafc' },
  { shirt: '#ea580c', pants: '#1e3a5f', shoes: '#f5f5f4' },
  { shirt: '#0f766e', pants: '#292524', shoes: '#fde68a' },
];
let outfitIdx = 0;
document.getElementById('presetRandom').addEventListener('click', () => {
  const o = outfits[outfitIdx++ % outfits.length];
  setCustomTintMode(true);
  colShirt.value = o.shirt;
  colPants.value = o.pants;
  colShoes.value = o.shoes;
  for (const m of materialRefs.shirt) m.color.set(o.shirt);
  for (const m of materialRefs.pants) m.color.set(o.pants);
  for (const m of materialRefs.shoes) m.color.set(o.shoes);
});

// ---- UI: Animations ----
const animBtns = document.querySelectorAll('[data-anim]');
animBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    animBtns.forEach((b) => b.classList.toggle('active', b === btn));
    triggerAnimation(btn.dataset.anim);
  });
});

// ---- UI: Dynamic Backgrounds ----
const bgBtns = document.querySelectorAll('[data-bg-choice]');
bgBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const choice = btn.dataset.bgChoice;
    bgBtns.forEach((b) => b.classList.toggle('active', b === btn));
    envMgr.setBackground(choice, document.documentElement.classList.contains('light'));
  });
});
envMgr.setBackground('studio', document.documentElement.classList.contains('light'));

// ---- Resize ----
function resize() {
  const rect = stage.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
resize();
window.addEventListener('resize', resize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resize).observe(stage);
}

// ---- Main Loop ----
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  if (camTransition) {
    camTransition.t = Math.min(1, camTransition.t + dt * 2.8);
    const e = 1 - Math.pow(1 - camTransition.t, 3);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, e);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, e);
    if (camTransition.t >= 1) camTransition = null;
  }

  controls.update();
  envMgr.update(dt, t);

  if (mixer) {
    mixer.update(dt);
  }

  // ---- Real Gravity-Driven Jump Physics & Grounding ----
  if (activeAnimKey === 'jump') {
    jumpPhaseTime += dt;

    if (jumpPhase === 'crouch') {
      // Feet stay planted on the floor during anticipation bend
      jumpY = 0;
      jumpVy = 0;
      const crouchP = Math.min(1, jumpPhaseTime / JUMP_CROUCH_DUR);
      avatarHolder.rotation.x = Math.sin(crouchP * Math.PI) * 0.08;
      if (jumpPhaseTime >= JUMP_CROUCH_DUR) {
        jumpPhase = 'air';
        jumpPhaseTime = 0;
        jumpVy = JUMP_TAKEOFF_VY;
        playAction('Jump_Loop', { fade: 0.12, loop: THREE.LoopRepeat, speed: 1.25 });
      }
    } else if (jumpPhase === 'air') {
      // Exact ballistic gravity integration: v(t) = v0 - g*t, y(t) = ∫v dt
      jumpVy -= GRAVITY * dt;
      jumpY += jumpVy * dt;

      // Subtle natural pitch lean: slightly forward rising, gently upright falling
      const normVy = THREE.MathUtils.clamp(jumpVy / JUMP_TAKEOFF_VY, -1, 1);
      avatarHolder.rotation.x = normVy * 0.06;

      if (jumpY <= 0 && jumpVy < 0) {
        jumpY = 0;
        jumpVy = 0;
        jumpPhase = 'land';
        jumpPhaseTime = 0;
        playAction('Jump_Land', { fade: 0.08, loop: THREE.LoopOnce, speed: 2.1 });
      }
    } else if (jumpPhase === 'land') {
      jumpY = 0;
      jumpVy = 0;
      const landP = Math.min(1, jumpPhaseTime / JUMP_LAND_DUR);
      avatarHolder.rotation.x = Math.sin(landP * Math.PI) * 0.07;
      if (jumpPhaseTime >= JUMP_LAND_DUR) {
        jumpPhase = 'pause';
        jumpPhaseTime = 0;
        playAction('Idle_Loop', { fade: 0.22, loop: THREE.LoopRepeat, speed: 1.0 });
      }
    } else if (jumpPhase === 'pause') {
      jumpY = 0;
      jumpVy = 0;
      avatarHolder.rotation.x *= Math.max(0, 1 - dt * 10);
      if (jumpPhaseTime >= JUMP_PAUSE_DUR) {
        jumpPhase = 'crouch';
        jumpPhaseTime = 0;
        playAction('Jump_Start', { fade: 0.12, loop: THREE.LoopOnce, speed: 1.6 });
      }
    }

    avatarHolder.position.y = jumpY;
    // Keep pedestal ring grounded and subtly reactive to height for clear depth perception
    pedRing.scale.setScalar(1.0 - Math.min(0.28, jumpY * 0.35));
    // Gently restore baseModelY while airborne so Jump_Loop pose drives feet naturally
    if (avatarModel && jumpPhase === 'air') {
      avatarModel.position.y += (baseModelY - avatarModel.position.y) * Math.min(1, dt * 12);
    } else if (feetMesh && avatarModel) {
      const soleY = measureSkinnedMinY(feetMesh);
      if (Math.abs(soleY) > 0.001 && Math.abs(soleY) < 0.35) {
        avatarModel.position.y -= soleY * Math.min(1, dt * 14);
      }
    }
  } else {
    // Smooth gravity fall back to floor if user switched away mid-jump
    if (jumpY > 0.001) {
      jumpVy -= GRAVITY * dt;
      jumpY = Math.max(0, jumpY + jumpVy * dt);
      if (jumpY === 0) jumpVy = 0;
      avatarHolder.position.y = jumpY;
    } else {
      avatarHolder.position.y = 0;
    }
    avatarHolder.rotation.x *= Math.max(0, 1 - dt * 10);
    pedRing.scale.setScalar(1.0 - Math.min(0.28, jumpY * 0.35));

    if (feetMesh && avatarModel && jumpY === 0) {
      const soleY = measureSkinnedMinY(feetMesh);
      if (Math.abs(soleY) > 0.001 && Math.abs(soleY) < 0.35) {
        avatarModel.position.y -= soleY * Math.min(1, dt * 10);
      }
    }
  }

  renderer.render(scene, camera);
}

animate();
