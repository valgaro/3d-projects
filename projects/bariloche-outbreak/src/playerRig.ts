import * as THREE from 'three';

export interface PlayerAnimInput {
  dt: number;
  movedSpeed: number;
  isSprinting: boolean;
  isMovingBack: boolean;
  aiming: boolean;
  fireCooldown: number;
  recoilKick: number;
  muzzleFlash: number;
  reloadTimer: number;
  reloadDuration: number;
  shoveTimer: number;
  daggerTimer: number;
  grabbed: boolean;
  dead: boolean;
}

interface BoneRestPose {
  bone: THREE.Bone;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restWorldQuatInv: THREE.Quaternion;
  /** World quaternion of this bone when the arm is rotated from T-pose down to hanging -Y. */
  downWorldQuat: THREE.Quaternion;
  downWorldQuatInv: THREE.Quaternion;
}

interface PbrTextureSet {
  map: THREE.Texture | null;
  bumpMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
}

const REQUIRED_BONES = [
  'root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'thigh_r',
  'calf_r',
  'foot_r',
] as const;

type BoneName = (typeof REQUIRED_BONES)[number];

const UPPER_BODY_BONES = new Set<string>([
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'index_01_l',
  'index_02_l',
  'index_03_l',
  'index_04_leaf_l',
  'middle_01_l',
  'middle_02_l',
  'middle_03_l',
  'middle_04_leaf_l',
  'pinky_01_l',
  'pinky_02_l',
  'pinky_03_l',
  'pinky_04_leaf_l',
  'ring_01_l',
  'ring_02_l',
  'ring_03_l',
  'ring_04_leaf_l',
  'thumb_01_l',
  'thumb_02_l',
  'thumb_03_l',
  'thumb_04_leaf_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'index_01_r',
  'index_02_r',
  'index_03_r',
  'index_04_leaf_r',
  'middle_01_r',
  'middle_02_r',
  'middle_03_r',
  'middle_04_leaf_r',
  'pinky_01_r',
  'pinky_02_r',
  'pinky_03_r',
  'pinky_04_leaf_r',
  'ring_01_r',
  'ring_02_r',
  'ring_03_r',
  'ring_04_leaf_r',
  'thumb_01_r',
  'thumb_02_r',
  'thumb_03_r',
  'thumb_04_leaf_r',
]);

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpQuatTarget = new THREE.Quaternion();
const _tmpVec = new THREE.Vector3();

function makeSeededRandom(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  if (seed === 0) seed = 1337;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Strips horizontal (X/Z) translation from root/pelvis position tracks so
 * Quaternius UAL mocap clips play cleanly in place with the tank controller.
 */
export function stripHorizontalRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  cloned.tracks = cloned.tracks
    .filter((tr) => tr.name !== 'root.position' && !tr.name.endsWith('.root.position'))
    .map((tr) => {
      if (
        tr instanceof THREE.VectorKeyframeTrack &&
        (tr.name === 'pelvis.position' || tr.name.endsWith('.pelvis.position'))
      ) {
        const copy = tr.clone();
        const vals = copy.values;
        if (vals.length >= 3) {
          const baseX = vals[0];
          const baseZ = vals[2];
          for (let i = 0; i < vals.length; i += 3) {
            vals[i] = baseX;
            vals[i + 2] = baseZ;
          }
        }
        return copy;
      }
      return tr;
    });
  return cloned;
}

/** Builds an upper-body masked copy of a mocap clip so combat/aim/reload layer smoothly over legs. */
function createUpperBodyMaskedClip(clip: THREE.AnimationClip, suffix = '_Upper'): THREE.AnimationClip {
  const tracks = clip.tracks
    .filter((tr) => {
      const dotIdx = tr.name.lastIndexOf('.');
      const targetPath = dotIdx >= 0 ? tr.name.slice(0, dotIdx) : tr.name;
      const prop = dotIdx >= 0 ? tr.name.slice(dotIdx + 1) : '';
      if (prop === 'position' || prop === 'scale') return false;
      const boneName = targetPath.includes('/') ? targetPath.split('/').pop()! : targetPath;
      return UPPER_BODY_BONES.has(boneName);
    })
    .map((tr) => tr.clone());
  return new THREE.AnimationClip(`${clip.name}${suffix}`, clip.duration, tracks);
}

/**
 * Builds coordinated procedural PBR maps (`map`, `bumpMap`, `roughnessMap`) over a base
 * Quaternius texture so cloth weave, torn jacket rips, Patagonian frost dust, dried/damp blood,
 * scuffed boot leather, and weathered skin react authentically to flashlight & sconce lighting.
 */
function buildGendarmePbrMaps(
  origTex: THREE.Texture | null,
  opts: {
    surface: 'jacket' | 'trousers' | 'boots' | 'skin' | 'hair';
    gamma?: number;
    gain?: number;
    floor?: number;
    warmBlend?: number;
    seed?: number;
  }
): PbrTextureSet {
  const img = origTex?.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  // Crisp 256x256 procedural PBR canvas for fast startup & lightweight VRAM
  const w = 256;
  const h = 256;

  const mapC = document.createElement('canvas');
  mapC.width = w;
  mapC.height = h;
  const mCtx = mapC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = w;
  bumpC.height = h;
  const bCtx = bumpC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = w;
  roughC.height = h;
  const rCtx = roughC.getContext('2d');

  if (!mCtx || !bCtx || !rCtx) {
    return { map: origTex, bumpMap: null, roughnessMap: null };
  }

  // Base luminance-normalized albedo
  if (img && img.width && img.height) {
    mCtx.drawImage(img, 0, 0, w, h);
    const imgData = mCtx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const gamma = opts.gamma ?? 0.65;
    const gain = opts.gain ?? 1.2;
    const floor = opts.floor ?? 0.25;
    const warmBlend = opts.warmBlend ?? 0.0;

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
    mCtx.putImageData(imgData, 0, 0);
  } else {
    mCtx.fillStyle = '#d8d8d8';
    mCtx.fillRect(0, 0, w, h);
  }

  const rand = makeSeededRandom(opts.seed ?? 1337);

  // Neutral bump baseline (mid-grey 128) & surface-specific base roughness
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, w, h);

  const baseRoughByte =
    opts.surface === 'boots'
      ? 112 // ~0.44 semi-polished tactical leather
      : opts.surface === 'skin'
        ? 148 // ~0.58 natural weathered skin
        : opts.surface === 'hair'
          ? 172 // ~0.67 dark hair sheen
          : opts.surface === 'trousers'
            ? 222 // ~0.87 heavy ripstop twill
            : 218; // ~0.85 olive field jacket canvas
  rCtx.fillStyle = `rgb(${baseRoughByte},${baseRoughByte},${baseRoughByte})`;
  rCtx.fillRect(0, 0, w, h);

  if (opts.surface === 'jacket' || opts.surface === 'trousers') {
    // 1. Ripstop / heavy military canvas cross-hatch micro-weave
    const step = opts.surface === 'jacket' ? 4 : 3;
    mCtx.strokeStyle = 'rgba(20, 24, 16, 0.08)';
    mCtx.lineWidth = 1;
    bCtx.strokeStyle = 'rgba(164, 164, 164, 0.42)';
    bCtx.lineWidth = 1;
    for (let x = 0; x < w; x += step) {
      bCtx.beginPath();
      bCtx.moveTo(x + 0.5, 0);
      bCtx.lineTo(x + 0.5, h);
      bCtx.stroke();
      if (x % (step * 4) === 0) {
        mCtx.beginPath();
        mCtx.moveTo(x + 0.5, 0);
        mCtx.lineTo(x + 0.5, h);
        mCtx.stroke();
      }
    }
    bCtx.strokeStyle = 'rgba(98, 98, 98, 0.38)';
    for (let y = 0; y < h; y += step) {
      bCtx.beginPath();
      bCtx.moveTo(0, y + 0.5);
      bCtx.lineTo(w, y + 0.5);
      bCtx.stroke();
      if (y % (step * 4) === 0) {
        mCtx.beginPath();
        mCtx.moveTo(0, y + 0.5);
        mCtx.lineTo(w, y + 0.5);
        mCtx.stroke();
      }
    }

    // 2. Field grime, mud & soot blotches (raises roughness slightly)
    const grimeCount = opts.surface === 'jacket' ? 75 : 65;
    for (let i = 0; i < grimeCount; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = (0.018 + rand() * 0.065) * w;
      const ry = (0.014 + rand() * 0.045) * h;
      const ang = rand() * Math.PI;
      mCtx.fillStyle = `rgba(24, 22, 16, ${0.12 + rand() * 0.2})`;
      mCtx.beginPath();
      mCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
      mCtx.fill();

      rCtx.fillStyle = `rgba(242, 242, 242, ${0.18 + rand() * 0.25})`;
      rCtx.beginPath();
      rCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
      rCtx.fill();
    }

    // 3. Torn jacket edges, jagged rips & frayed thread fibers
    const ripCount = opts.surface === 'jacket' ? 18 : 7;
    for (let i = 0; i < ripCount; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = (0.03 + rand() * 0.085) * w;
      const ang = rand() * Math.PI * 2;
      const x2 = x + Math.cos(ang) * len;
      const y2 = y + Math.sin(ang) * len;
      const mx = (x + x2) * 0.5 + (rand() - 0.5) * len * 0.3;
      const my = (y + y2) * 0.5 + (rand() - 0.5) * len * 0.3;

      // Frayed light edge halo
      mCtx.strokeStyle = 'rgba(175, 184, 152, 0.38)';
      mCtx.lineWidth = Math.max(3, w * 0.011);
      mCtx.beginPath();
      mCtx.moveTo(x, y);
      mCtx.quadraticCurveTo(mx, my, x2, y2);
      mCtx.stroke();

      // Dark torn slit exposing charcoal underlayer
      mCtx.strokeStyle = 'rgba(16, 15, 14, 0.85)';
      mCtx.lineWidth = Math.max(1.5, w * 0.0055);
      mCtx.beginPath();
      mCtx.moveTo(x, y);
      mCtx.quadraticCurveTo(mx, my, x2, y2);
      mCtx.stroke();

      // Deep cut in bumpMap + raised torn lip
      bCtx.strokeStyle = 'rgb(210, 210, 210)';
      bCtx.lineWidth = Math.max(3.5, w * 0.012);
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.quadraticCurveTo(mx, my, x2, y2);
      bCtx.stroke();

      bCtx.strokeStyle = 'rgb(28, 28, 28)';
      bCtx.lineWidth = Math.max(1.5, w * 0.0055);
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.quadraticCurveTo(mx, my, x2, y2);
      bCtx.stroke();
    }

    // 4. Patagonian blizzard frost / windblown snow dust on upper fabric & seams
    const frostCount = opts.surface === 'jacket' ? 85 : 55;
    for (let i = 0; i < frostCount; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = (0.004 + rand() * 0.022) * w;
      const grad = mCtx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(222, 236, 248, ${0.22 + rand() * 0.22})`);
      grad.addColorStop(1, 'rgba(222, 236, 248, 0)');
      mCtx.fillStyle = grad;
      mCtx.beginPath();
      mCtx.arc(x, y, r, 0, Math.PI * 2);
      mCtx.fill();

      // Subtle crystalline sparkle roughness contrast
      rCtx.fillStyle = 'rgba(170, 170, 170, 0.35)';
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = 'rgba(175, 175, 175, 0.25)';
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.55, 0, Math.PI * 2);
      bCtx.fill();
    }

    // 5. Dried & tacky stylized blood splatters (darker crimson + lower damp roughness!)
    const bloodCount = opts.surface === 'jacket' ? 42 : 12;
    for (let i = 0; i < bloodCount; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rad = (0.01 + rand() * 0.044) * w;
      const grad = mCtx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      grad.addColorStop(0, 'rgba(116, 14, 14, 0.90)');
      grad.addColorStop(0.55, 'rgba(78, 12, 12, 0.65)');
      grad.addColorStop(1, 'rgba(54, 10, 10, 0)');
      mCtx.fillStyle = grad;
      mCtx.beginPath();
      mCtx.arc(x, y, rad, 0, Math.PI * 2);
      mCtx.fill();

      // Satellite arterial droplets
      for (let dIdx = 0; dIdx < 3; dIdx++) {
        const da = rand() * Math.PI * 2;
        const dd = rad * (0.85 + rand() * 0.9);
        const dr = Math.max(1.2, rad * (0.1 + rand() * 0.14));
        mCtx.fillStyle = 'rgba(98, 13, 13, 0.75)';
        mCtx.beginPath();
        mCtx.arc(x + Math.cos(da) * dd, y + Math.sin(da) * dd, dr, 0, Math.PI * 2);
        mCtx.fill();
      }

      // Coagulated blood catches a damp specular glint under the flashlight!
      const rGrad = rCtx.createRadialGradient(x, y, 0, x, y, rad * 0.85);
      rGrad.addColorStop(0, 'rgba(74, 74, 74, 0.85)');
      rGrad.addColorStop(1, 'rgba(74, 74, 74, 0)');
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
      rCtx.fill();

      // Slight crust edge in bumpMap
      bCtx.fillStyle = 'rgba(162, 162, 162, 0.24)';
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (opts.surface === 'boots') {
    // Full-grain scuffed combat leather + Patagonian slush/snow crust
    for (let i = 0; i < 650; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1 + rand() * 2.5;
      const v = rand() > 0.5 ? 148 : 108;
      bCtx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }
    // Scuff scratches (brighter worn edges, lower roughness on polished leather peaks)
    for (let i = 0; i < 40; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = (0.02 + rand() * 0.08) * w;
      const ang = rand() * Math.PI * 2;
      mCtx.strokeStyle = `rgba(92, 88, 82, ${0.22 + rand() * 0.25})`;
      mCtx.lineWidth = 1.5 + rand() * 2;
      mCtx.beginPath();
      mCtx.moveTo(x, y);
      mCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      mCtx.stroke();

      rCtx.strokeStyle = 'rgba(175, 175, 175, 0.5)';
      rCtx.lineWidth = 2;
      rCtx.beginPath();
      rCtx.moveTo(x, y);
      rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      rCtx.stroke();
    }
    // Snow & Patagonian road-slush crust clinging to boots
    for (let i = 0; i < 70; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = (0.008 + rand() * 0.032) * w;
      const g = mCtx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(218, 232, 242, ${0.35 + rand() * 0.35})`);
      g.addColorStop(1, 'rgba(218, 232, 242, 0)');
      mCtx.fillStyle = g;
      mCtx.beginPath();
      mCtx.arc(x, y, r, 0, Math.PI * 2);
      mCtx.fill();

      // Powdery slush is much rougher than polished leather
      rCtx.fillStyle = 'rgba(230, 230, 230, 0.65)';
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = 'rgba(186, 186, 186, 0.35)';
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (opts.surface === 'skin') {
    // Subtle skin pores, cold Patagonian wind flush, light field grime & knuckle scratches
    for (let i = 0; i < 900; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const v = rand() > 0.5 ? 140 : 116;
      bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      bCtx.fillRect(x, y, 2, 2);
    }
    // Subtle weathered grime & cold redness
    for (let i = 0; i < 32; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = (0.015 + rand() * 0.045) * w;
      const g = mCtx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(135, 62, 52, 0.14)' : 'rgba(56, 46, 36, 0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mCtx.fillStyle = g;
      mCtx.beginPath();
      mCtx.arc(x, y, r, 0, Math.PI * 2);
      mCtx.fill();
    }
    // Natural skin oil variation (sweat/cold dampness on forehead/knuckles)
    for (let i = 0; i < 24; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = (0.03 + rand() * 0.08) * w;
      rCtx.fillStyle = i % 2 === 0 ? 'rgba(116, 116, 116, 0.25)' : 'rgba(176, 176, 176, 0.25)';
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();
    }
  } else if (opts.surface === 'hair') {
    // Directional hair strand grain + subtle frost specks
    for (let i = 0; i < 240; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 14 + rand() * 44;
      const v = rand() > 0.5 ? 168 : 90;
      bCtx.strokeStyle = `rgba(${v},${v},${v},0.4)`;
      bCtx.lineWidth = 1.2;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + (rand() - 0.5) * 6, y + len);
      bCtx.stroke();
    }
    for (let i = 0; i < 28; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1.5 + rand() * 4.5;
      mCtx.fillStyle = `rgba(210, 224, 236, ${0.14 + rand() * 0.14})`;
      mCtx.beginPath();
      mCtx.arc(x, y, r, 0, Math.PI * 2);
      mCtx.fill();
    }
  }

  const wrapS = origTex ? origTex.wrapS : THREE.RepeatWrapping;
  const wrapT = origTex ? origTex.wrapT : THREE.RepeatWrapping;
  const flipY = origTex ? origTex.flipY : false;

  const mapTex = new THREE.CanvasTexture(mapC);
  mapTex.flipY = flipY;
  mapTex.wrapS = wrapS;
  mapTex.wrapT = wrapT;
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 4;
  mapTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(bumpC);
  bumpTex.flipY = flipY;
  bumpTex.wrapS = wrapS;
  bumpTex.wrapT = wrapT;
  bumpTex.anisotropy = 4;
  bumpTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.flipY = flipY;
  roughTex.wrapS = wrapS;
  roughTex.wrapT = wrapT;
  roughTex.anisotropy = 4;
  roughTex.needsUpdate = true;

  return { map: mapTex, bumpMap: bumpTex, roughnessMap: roughTex };
}

/** Procedural Cordura tactical webbing PBR maps for belt, pouches & drop-leg holster. */
function createCorduraPbr(baseHex: string, seed = 808): PbrTextureSet {
  const s = 128;
  const mC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  mC.width = bC.width = rC.width = s;
  mC.height = bC.height = rC.height = s;
  const mCtx = mC.getContext('2d')!;
  const bCtx = bC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const rand = makeSeededRandom(seed);

  mCtx.fillStyle = baseHex;
  mCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = 'rgb(218,218,218)';
  rCtx.fillRect(0, 0, s, s);

  // Heavy ballistic nylon weave
  for (let y = 0; y < s; y += 3) {
    for (let x = 0; x < s; x += 3) {
      const alt = ((x / 3 + y / 3) & 1) === 0;
      bCtx.fillStyle = alt ? 'rgb(156,156,156)' : 'rgb(102,102,102)';
      bCtx.fillRect(x, y, 2, 2);
      mCtx.fillStyle = alt ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      mCtx.fillRect(x, y, 2, 2);
    }
  }
  // Edge wear & subtle Patagonian frost specks
  for (let i = 0; i < 24; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 2 + rand() * 8;
    mCtx.fillStyle = i % 3 === 0 ? 'rgba(205, 222, 236, 0.14)' : 'rgba(18, 16, 14, 0.16)';
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  const makeTex = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: makeTex(mC, true),
    bumpMap: makeTex(bC, false),
    roughnessMap: makeTex(rC, false),
  };
}

/** Crisp procedural embroidered Argentine flag patch PBR maps (celeste / white with Sol de Mayo / celeste). */
function createArgentineFlagPbr(): PbrTextureSet {
  const w = 256;
  const h = 168;
  const mC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  mC.width = bC.width = rC.width = w;
  mC.height = bC.height = rC.height = h;

  const ctx = mC.getContext('2d')!;
  const bCtx = bC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;

  // Raised merrowed tactical olive-black embroidered border
  ctx.fillStyle = '#1b2217';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = 'rgb(205,205,205)';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(214,214,214)';
  rCtx.fillRect(0, 0, w, h);

  // Flag body recessed slightly inside stitched border
  const pad = 12;
  const fw = w - pad * 2;
  const fh = h - pad * 2;
  const sh = fh / 3;

  bCtx.fillStyle = 'rgb(122,122,122)';
  bCtx.fillRect(pad, pad, fw, fh);

  ctx.fillStyle = '#74ACDF';
  ctx.fillRect(pad, pad, fw, sh);
  ctx.fillStyle = '#F6F8FA';
  ctx.fillRect(pad, pad + sh, fw, sh);
  ctx.fillStyle = '#74ACDF';
  ctx.fillRect(pad, pad + sh * 2, fw, sh);

  // Embroidered horizontal stitch lines across cloth stripes
  for (let y = pad; y < pad + fh; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(pad, y, fw, 1);
    bCtx.fillStyle = y % 6 === 0 ? 'rgb(142,142,142)' : 'rgb(108,108,108)';
    bCtx.fillRect(pad, y, fw, 1);
  }

  // Merrowed border stitch dashes
  ctx.strokeStyle = '#333d2c';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.setLineDash([]);

  bCtx.strokeStyle = 'rgb(245,245,245)';
  bCtx.lineWidth = 4;
  bCtx.setLineDash([4, 3]);
  bCtx.strokeRect(6, 6, w - 12, h - 12);
  bCtx.setLineDash([]);

  // Golden Sun of May (Sol de Mayo — 16 alternating rays + face center)
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.strokeStyle = '#B45309';
  ctx.fillStyle = '#F0B814';
  bCtx.strokeStyle = 'rgb(228,228,228)';
  bCtx.fillStyle = 'rgb(225,225,225)';
  rCtx.fillStyle = 'rgb(145,145,145)';

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const outerR = i % 2 === 0 ? 22 : 17;
    ctx.lineWidth = i % 2 === 0 ? 2.8 : 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9);
    ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
    ctx.stroke();

    bCtx.lineWidth = 2.4;
    bCtx.beginPath();
    bCtx.moveTo(cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9);
    bCtx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
    bCtx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.stroke();

  bCtx.beginPath();
  bCtx.arc(cx, cy, 11.5, 0, Math.PI * 2);
  bCtx.fill();

  rCtx.beginPath();
  rCtx.arc(cx, cy, 18, 0, Math.PI * 2);
  rCtx.fill();

  // Subtle field grime + light frost on patch edges so it integrates with the jacket
  const grime = ctx.createRadialGradient(cx, cy, fh * 0.25, cx, cy, fw * 0.65);
  grime.addColorStop(0, 'rgba(30, 28, 22, 0.04)');
  grime.addColorStop(1, 'rgba(28, 26, 20, 0.28)');
  ctx.fillStyle = grime;
  ctx.fillRect(pad, pad, fw, fh);

  const mk = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(mC, true), bumpMap: mk(bC, false), roughnessMap: mk(rC, false) };
}

/** Procedural brushed/knurled metal bump map for pistol slide, flashlight & dagger. */
function createWeaponMetalBump(knurled: boolean): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, s, s);
  if (knurled) {
    ctx.strokeStyle = 'rgb(195,195,195)';
    ctx.lineWidth = 1.5;
    for (let i = -s; i < s * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + s, 0);
      ctx.lineTo(i, s);
      ctx.stroke();
    }
  } else {
    const rand = makeSeededRandom(909);
    for (let y = 0; y < s; y++) {
      const v = 116 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, s, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/**
 * Upgraded Rigged Skeletal Gendarme Nacional Controller:
 *   - Real 65-bone Quaternius Universal Base Character (`avatar.glb`, ~1.85m, Y-up, +Z forward)
 *   - Full procedural PBR maps (`map`, `bumpMap`, `roughnessMap`) preserving sculpted normals:
 *     weathered/torn/bloody Argentine Gendarmería Nacional olive field jacket, embroidered
 *     Argentine flag patch on left shoulder (`upperarm_l`), detailed Cordura tactical belt,
 *     pouches, VHF radio & drop-leg holster on `thigh_r`, dark olive cargo trousers, scuffed
 *     snow-dusted black combat boots, weathered Patagonian skin, dark hair & beard.
 *   - Dual-layer AnimationMixer blending real Quaternius UAL mocap clips (`Idle_Loop`,
 *     `Pistol_Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Pistol_Aim_Neutral`, `Pistol_Shoot`,
 *     `Pistol_Reload`, `Hit_Chest`, `Punch_Cross`, `Interact`, `Death01`) smoothly with
 *     calibrated tactical flashlight & pistol-aim arm alignment.
 */
export class PlayerSkeletalRig {
  readonly root: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  readonly skeleton: THREE.Skeleton | null = null;
  readonly bones = new Map<string, BoneRestPose>();
  readonly clips = new Map<string, THREE.AnimationClip>();
  readonly actions = new Map<string, THREE.AnimationAction>();
  readonly meshes: THREE.Mesh[] = [];

  readonly flashlightGroup: THREE.Object3D | null = null;
  readonly flashlightTip: THREE.Object3D | null = null;
  readonly pistolGroup: THREE.Object3D | null = null;
  readonly muzzleTip: THREE.Object3D | null = null;
  readonly daggerGroup: THREE.Object3D | null = null;
  readonly mouthAnchor: THREE.Object3D;

  private readonly muzzleFlashMat: THREE.ShaderMaterial;
  private readonly muzzleFlashGroup: THREE.Group;
  private readonly beamConeMat: THREE.ShaderMaterial;
  private readonly laserEmitterMat: THREE.MeshStandardMaterial | null = null;

  private activeBaseAction = 'Idle_Loop';
  private aimOverlayAction: THREE.AnimationAction | null = null;
  private shootOverlayAction: THREE.AnimationAction | null = null;
  private reloadOverlayAction: THREE.AnimationAction | null = null;
  private hitOverlayAction: THREE.AnimationAction | null = null;
  private meleeOverlayAction: THREE.AnimationAction | null = null;
  private interactAction: THREE.AnimationAction | null = null;

  private interactTimer = 0;
  private aimBlend = 0;
  private moveBlend = 0;
  private sprintBlend = 0;
  private idleClock = 0;
  private isDead = false;
  private isTPoseAvatar = false;

  // Edge detectors for triggering real one-shot mocap overlays cleanly
  private wasReloading = false;
  private wasGrabbed = false;
  private wasMelee = false;
  private prevRecoilKick = 0;
  private grabFlinchCooldown = 0;

  constructor(
    avatarScene: THREE.Object3D,
    animClips: THREE.AnimationClip[],
    propsScene: THREE.Object3D | null,
    contactShadowMat: THREE.ShaderMaterial
  ) {
    this.root = new THREE.Group();
    this.root.name = 'GendarmePlayerRoot';

    let foundSkeleton: THREE.Skeleton | null = null;
    let feetMesh: THREE.SkinnedMesh | null = null;

    // Style Quaternius avatar.glb as Argentine Gendarme Nacional with full PBR maps
    avatarScene.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh || child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;
        if (child instanceof THREE.SkinnedMesh && child.skeleton) {
          foundSkeleton = child.skeleton;
        }
        this.meshes.push(child);

        if (child.material instanceof THREE.MeshStandardMaterial) {
          const mat = child.material.clone();
          child.material = mat;
          const n = child.name;

          if (n === 'Hair_SimpleParted' || n === 'Hair_Beard' || n === 'Eyebrows') {
            const pbr = buildGendarmePbrMaps(mat.map, {
              surface: 'hair',
              gamma: 0.72,
              gain: 1.05,
              floor: 0.18,
              seed: n === 'Hair_Beard' ? 303 : 202,
            });
            mat.map = pbr.map;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.008;
            mat.roughnessMap = pbr.roughnessMap;
            mat.metalnessMap = null;
            mat.color.set('#221914');
            mat.roughness = 0.88;
            mat.metalness = 0.04;
            mat.needsUpdate = true;
          } else if (n === 'Eyes') {
            mat.roughness = 0.08;
            mat.metalness = 0.02;
            mat.envMapIntensity = 1.25;
            mat.needsUpdate = true;
          } else if (n === 'Male_Peasant_Body' || n === 'Male_Peasant_Arms_1') {
            // Weathered, torn, frost-dusted & blood-splattered Gendarmería Nacional olive jacket
            const pbr = buildGendarmePbrMaps(mat.map, {
              surface: 'jacket',
              gamma: 0.52,
              gain: 1.38,
              floor: 0.34,
              seed: n === 'Male_Peasant_Body' ? 1337 : 1777,
            });
            mat.map = pbr.map;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.018;
            mat.roughnessMap = pbr.roughnessMap;
            mat.metalnessMap = null;
            if (mat.normalMap) mat.normalScale.set(1.12, 1.12);
            mat.roughness = 1.0;
            mat.metalness = 0.04;
            mat.color.set('#89a46d');
            mat.emissive.set('#151c11');
            mat.emissiveIntensity = 0.24;
            mat.needsUpdate = true;
          } else if (n === 'Male_Peasant_Legs') {
            // Heavy dark olive military cargo trousers with snow-dusted cuffs
            const pbr = buildGendarmePbrMaps(mat.map, {
              surface: 'trousers',
              gamma: 0.46,
              gain: 1.44,
              floor: 0.40,
              seed: 2441,
            });
            mat.map = pbr.map;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.015;
            mat.roughnessMap = pbr.roughnessMap;
            mat.metalnessMap = null;
            if (mat.normalMap) mat.normalScale.set(1.0, 1.0);
            mat.roughness = 1.0;
            mat.metalness = 0.03;
            mat.color.set('#59694f');
            mat.emissive.set('#0e120c');
            mat.emissiveIntensity = 0.16;
            mat.needsUpdate = true;
          } else if (n === 'Male_Peasant_Feet') {
            if (child instanceof THREE.SkinnedMesh) feetMesh = child;
            // Heavy rugged scuffed black military combat boots with Patagonian slush crust
            const pbr = buildGendarmePbrMaps(mat.map, {
              surface: 'boots',
              gamma: 0.50,
              gain: 1.30,
              floor: 0.30,
              seed: 3119,
            });
            mat.map = pbr.map;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.018;
            mat.roughnessMap = pbr.roughnessMap;
            mat.metalnessMap = null;
            mat.roughness = 1.0;
            mat.metalness = 0.14;
            mat.color.set('#34383e');
            mat.needsUpdate = true;
          } else if (n === 'SuperHero_Male' || n === 'Male_Peasant_Arms_2') {
            // Warm medium-tan weathered Patagonian skin (#bd8763)
            const pbr = buildGendarmePbrMaps(mat.map, {
              surface: 'skin',
              gamma: 0.58,
              gain: 1.16,
              floor: 0.3,
              warmBlend: 0.18,
              seed: n === 'SuperHero_Male' ? 5011 : 5099,
            });
            mat.map = pbr.map;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.0045;
            mat.roughnessMap = pbr.roughnessMap;
            mat.metalnessMap = null;
            if (mat.normalMap) mat.normalScale.set(0.85, 0.85);
            mat.roughness = 1.0;
            mat.metalness = 0.0;
            mat.color.set('#bf8a66');
            mat.needsUpdate = true;
          }
        }
      }
    });
    this.skeleton = foundSkeleton;

    // Normalize avatar height to 1.85m and ground soles at y=0
    avatarScene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(avatarScene);
    const rawSize = new THREE.Vector3();
    const rawCenter = new THREE.Vector3();
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);
    const scale = rawSize.y > 0.1 ? 1.85 / rawSize.y : 1.0;
    avatarScene.scale.setScalar(scale);
    avatarScene.position.set(
      -rawCenter.x * scale,
      -rawBox.min.y * scale,
      -rawCenter.z * scale
    );
    this.root.add(avatarScene);

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(0.94, 0.94);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowDecal = new THREE.Mesh(shadowGeo, contactShadowMat);
    shadowDecal.position.y = 0.02;
    this.root.add(shadowDecal);

    // Capture bind-pose world orientations
    this.root.updateMatrixWorld(true);

    // Detect if this is a T-pose skeleton (upperarm_l -> hand_l extends horizontally along +X)
    const uL = avatarScene.getObjectByName('upperarm_l');
    const hL = avatarScene.getObjectByName('hand_l');
    if (uL && hL) {
      const pU = uL.getWorldPosition(new THREE.Vector3());
      const pH = hL.getWorldPosition(new THREE.Vector3());
      this.isTPoseAvatar = Math.abs(pH.x - pU.x) > Math.abs(pH.y - pU.y);
    }

    const qDropL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI * 0.5);
    const qDropR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.5);

    for (const name of REQUIRED_BONES) {
      const obj = avatarScene.getObjectByName(name);
      if (obj && (obj as THREE.Bone).isBone) {
        const bone = obj as THREE.Bone;
        const restWorldQuat = bone.getWorldQuaternion(new THREE.Quaternion());
        const downWorldQuat = restWorldQuat.clone();
        if (this.isTPoseAvatar) {
          if (name === 'upperarm_l' || name === 'lowerarm_l' || name === 'hand_l') {
            downWorldQuat.premultiply(qDropL);
          } else if (name === 'upperarm_r' || name === 'lowerarm_r' || name === 'hand_r') {
            downWorldQuat.premultiply(qDropR);
          }
        }
        this.bones.set(name, {
          bone,
          restPos: bone.position.clone(),
          restQuat: bone.quaternion.clone(),
          restWorldQuat,
          restWorldQuatInv: restWorldQuat.clone().invert(),
          downWorldQuat,
          downWorldQuatInv: downWorldQuat.clone().invert(),
        });
      }
    }

    // Add Gendarme tactical accessories: embroidered Argentine flag patch, tactical belt/pouches/radio & drop-leg holster
    this.addGendarmeAccessories();

    // Extract FlashlightGroup, PistolGroup, and DaggerGroup from propsScene (or avatarScene)
    const propSource = propsScene || avatarScene;
    this.flashlightGroup = propSource.getObjectByName('FlashlightGroup') || null;
    this.flashlightTip = propSource.getObjectByName('FlashlightTip') || null;
    this.pistolGroup = propSource.getObjectByName('PistolGroup') || null;
    this.muzzleTip = propSource.getObjectByName('MuzzleTip') || null;
    this.daggerGroup = propSource.getObjectByName('DaggerGroup') || null;

    this.upgradeWeaponPropMaterials();

    // Add under-barrel tactical red laser emitter housing on the pistol
    if (this.pistolGroup) {
      const housingMat = new THREE.MeshStandardMaterial({
        color: '#1e2228',
        roughness: 0.42,
        metalness: 0.78,
      });
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.056), housingMat);
      housing.position.set(0, 0.016, 0.145);
      housing.castShadow = true;
      const emitterMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: new THREE.Color('#ff2020'),
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.2,
      });
      this.laserEmitterMat = emitterMat;
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 10), emitterMat);
      emitter.rotation.x = Math.PI * 0.5;
      emitter.position.set(0, 0.016, 0.175);
      this.pistolGroup.add(housing, emitter);
      this.meshes.push(housing, emitter);
    }

    this.attachHandProps();

    // Atmospheric volumetric flashlight beam cone attached to FlashlightTip (+Z forward along lens)
    this.beamConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1cf) },
        uOpacity: { value: 0.15 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float along = smoothstep(0.0, 0.80, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
          float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.85);
          // Subtle drifting Patagonian cold dust haze inside the beam
          float haze = 0.88 + 0.12 * sin(vUv.y * 18.0 - uTime * 1.4) * cos(vUv.x * 12.56 + uTime * 0.6);
          float alpha = along * edge * haze * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    if (this.flashlightTip) {
      const coneLen = 3.8;
      const coneGeo = new THREE.ConeGeometry(0.72, coneLen, 20, 1, true);
      coneGeo.translate(0, -coneLen * 0.5, 0);
      coneGeo.rotateX(-Math.PI * 0.5);
      const beamMesh = new THREE.Mesh(coneGeo, this.beamConeMat);
      beamMesh.name = 'FlashlightVolumetricCone';
      // Start cleanly ahead of the flashlight bezel and angle slightly upward to avoid floor clipping
      beamMesh.position.set(0, 0.012, 0.055);
      beamMesh.rotation.x = -0.045;
      beamMesh.frustumCulled = false;
      this.flashlightTip.add(beamMesh);
    }

    // Additive crossed-plane muzzle flash flare attached to MuzzleTip
    this.muzzleFlashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uIntensity: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float core = exp(-r * r * 6.0);
          float star = exp(-abs(p.x) * 6.8) * exp(-abs(p.y) * 2.0) + exp(-abs(p.y) * 6.8) * exp(-abs(p.x) * 2.0);
          float diag = exp(-abs(p.x + p.y) * 5.8) * exp(-abs(p.x - p.y) * 2.6) * 0.45;
          float mask = clamp(core + star * 0.68 + diag, 0.0, 1.0) * (1.0 - smoothstep(0.76, 1.0, r));
          vec3 col = mix(vec3(1.0, 0.50, 0.12), vec3(1.0, 0.97, 0.82), clamp(core * 1.45, 0.0, 1.0));
          gl_FragColor = vec4(col * uIntensity * 1.75, mask * uIntensity);
        }
      `,
    });
    this.muzzleFlashGroup = new THREE.Group();
    this.muzzleFlashGroup.name = 'MuzzleFlashGroup';
    const flashPlaneGeo = new THREE.PlaneGeometry(0.30, 0.30);
    const p1 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    const p2 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    p2.rotation.y = Math.PI * 0.5;
    const p3 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    p3.rotation.x = Math.PI * 0.5;
    p3.position.z = 0.09;
    this.muzzleFlashGroup.add(p1, p2, p3);
    this.muzzleFlashGroup.scale.setScalar(0.001);
    if (this.muzzleTip) {
      this.muzzleTip.add(this.muzzleFlashGroup);
    }

    // Attach MouthAnchor to Head bone for cold Bariloche breath vapor
    this.mouthAnchor = new THREE.Object3D();
    this.mouthAnchor.name = 'MouthAnchor';
    const headBone = this.bones.get('Head');
    if (headBone) {
      headBone.bone.add(this.mouthAnchor);
      const mouthOffset = new THREE.Vector3(0.0, 0.048, 0.125).applyQuaternion(
        headBone.restWorldQuatInv
      );
      this.mouthAnchor.position.copy(mouthOffset);
      this.mouthAnchor.quaternion.copy(headBone.restWorldQuatInv);
    } else {
      this.root.add(this.mouthAnchor);
      this.mouthAnchor.position.set(0.0, 1.64, 0.145);
    }

    // Bind real Quaternius UAL mocap AnimationClips + upper-body masked combat overlays
    this.mixer = new THREE.AnimationMixer(avatarScene);
    for (const rawClip of animClips) {
      const clip = stripHorizontalRootMotion(rawClip);
      this.clips.set(clip.name, clip);
      const action = this.mixer.clipAction(clip);
      if (clip.name === 'Death01') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else if (
        clip.name === 'Interact' ||
        clip.name === 'PickUp_Table' ||
        clip.name === 'Pistol_Shoot' ||
        clip.name === 'Pistol_Reload' ||
        clip.name === 'Hit_Chest' ||
        clip.name === 'Punch_Cross'
      ) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = false;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(clip.name, action);
    }

    // Build upper-body masked overlays so real mocap pistol aim/shoot/reload/hit/interact blend over walking legs
    const bindUpperOverlay = (
      baseName: string,
      loop: boolean
    ): THREE.AnimationAction | null => {
      const baseClip = this.clips.get(baseName);
      if (!baseClip) return null;
      const upperClip = createUpperBodyMaskedClip(baseClip);
      if (upperClip.tracks.length === 0) return null;
      this.clips.set(upperClip.name, upperClip);
      const act = this.mixer.clipAction(upperClip);
      if (loop) {
        act.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = false;
      }
      this.actions.set(upperClip.name, act);
      return act;
    };

    this.aimOverlayAction = bindUpperOverlay('Pistol_Aim_Neutral', true);
    if (this.aimOverlayAction) {
      this.aimOverlayAction.setEffectiveWeight(0.0);
      this.aimOverlayAction.play();
    }
    this.shootOverlayAction = bindUpperOverlay('Pistol_Shoot', false);
    this.reloadOverlayAction = bindUpperOverlay('Pistol_Reload', false);
    this.hitOverlayAction = bindUpperOverlay('Hit_Chest', false);
    this.meleeOverlayAction = bindUpperOverlay('Punch_Cross', false);
    this.interactAction = bindUpperOverlay('Interact', false) || this.actions.get('Interact') || null;

    const idle = this.actions.get('Idle_Loop');
    if (idle) {
      idle.play();
      this.activeBaseAction = 'Idle_Loop';
    }
    this.mixer.update(0.016);

    // Ground exact skinned foot soles flush onto y = 0 in idle pose
    if (feetMesh) {
      const fm = feetMesh as THREE.SkinnedMesh;
      this.root.updateMatrixWorld(true);
      fm.skeleton?.update();
      const posAttr = fm.geometry.attributes.position;
      let minY = Infinity;
      const step = Math.max(1, Math.floor(posAttr.count / 300));
      for (let i = 0; i < posAttr.count; i += step) {
        fm.getVertexPosition(i, _tmpVec);
        _tmpVec.applyMatrix4(fm.matrixWorld);
        if (_tmpVec.y < minY) minY = _tmpVec.y;
      }
      if (Number.isFinite(minY)) {
        avatarScene.position.y -= minY;
      }
    }
    this.root.updateMatrixWorld(true);
  }

  /** Upgrades weapon & flashlight materials with brushed/knurled PBR bump and metallic specular depth. */
  private upgradeWeaponPropMaterials(): void {
    const knurlBump = createWeaponMetalBump(true);
    const brushedBump = createWeaponMetalBump(false);

    for (const grp of [this.flashlightGroup, this.pistolGroup, this.daggerGroup]) {
      if (!grp) continue;
      grp.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        c.castShadow = true;
        c.receiveShadow = true;
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        const upgraded = mats.map((rawMat) => {
          if (!(rawMat instanceof THREE.MeshStandardMaterial)) return rawMat;
          const m = rawMat.clone();
          const mn = (m.name || '').toLowerCase();
          if (mn.includes('flashlightlens')) {
            m.color.set('#fff9e6');
            m.emissive.set('#ffefc2');
            m.emissiveIntensity = 2.1;
            m.roughness = 0.08;
            m.metalness = 0.05;
          } else if (mn.includes('flashlightmetal')) {
            m.color.set('#22262e');
            m.roughness = 0.36;
            m.metalness = 0.78;
            m.bumpMap = knurlBump;
            m.bumpScale = 0.008;
          } else if (mn.includes('pistolmetal')) {
            m.color.set('#2b313a');
            m.roughness = 0.3;
            m.metalness = 0.86;
            m.bumpMap = brushedBump;
            m.bumpScale = 0.004;
          } else if (mn.includes('pistolwoodgrip')) {
            m.color.set('#4c2a18');
            m.roughness = 0.72;
            m.metalness = 0.04;
            m.bumpMap = knurlBump;
            m.bumpScale = 0.006;
          } else if (mn.includes('daggersteel')) {
            m.color.set('#c4cdd6');
            m.roughness = 0.22;
            m.metalness = 0.92;
            m.bumpMap = brushedBump;
            m.bumpScale = 0.003;
          } else if (mn.includes('tarnishedbrass')) {
            m.color.set('#9c7738');
            m.roughness = 0.38;
            m.metalness = 0.82;
          }
          m.needsUpdate = true;
          return m;
        });
        c.material = Array.isArray(c.material) ? upgraded : upgraded[0];
        this.meshes.push(c);
      });
    }
  }

  /**
   * Attaches:
   *  - Embroidered Argentine Flag shoulder patch on `upperarm_l`
   *  - Detailed Cordura tactical utility belt + mag pouches + VHF radio on `spine_01`
   *  - Molded tactical drop-leg holster + dual thigh straps on `thigh_r`
   */
  private addGendarmeAccessories(): void {
    const corduraDark = createCorduraPbr('#26241f', 811);
    const corduraOlive = createCorduraPbr('#393d2d', 823);

    const beltMat = new THREE.MeshStandardMaterial({
      map: corduraDark.map,
      bumpMap: corduraDark.bumpMap,
      bumpScale: 0.008,
      roughnessMap: corduraDark.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
    });
    const pouchMat = new THREE.MeshStandardMaterial({
      map: corduraOlive.map,
      bumpMap: corduraOlive.bumpMap,
      bumpScale: 0.008,
      roughnessMap: corduraOlive.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    });
    const buckleMat = new THREE.MeshStandardMaterial({
      color: '#6b7369',
      emissive: new THREE.Color('#1a1d19'),
      emissiveIntensity: 0.2,
      roughness: 0.32,
      metalness: 0.78,
    });
    const brassSnapMat = new THREE.MeshStandardMaterial({
      color: '#d8b658',
      emissive: new THREE.Color('#3a2e0e'),
      emissiveIntensity: 0.22,
      roughness: 0.32,
      metalness: 0.82,
    });

    // 1. Crisp embroidered Argentine Flag patch on left upper arm (upperarm_l)
    const upperL = this.bones.get('upperarm_l');
    if (upperL) {
      const flagPbr = createArgentineFlagPbr();
      const flagMat = new THREE.MeshStandardMaterial({
        map: flagPbr.map,
        bumpMap: flagPbr.bumpMap,
        bumpScale: 0.008,
        roughnessMap: flagPbr.roughnessMap,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: flagPbr.map,
        emissiveIntensity: 0.36,
        roughness: 1.0,
        metalness: 0.04,
      });
      const patchGroup = new THREE.Group();
      patchGroup.name = 'ArgentineFlagPatchGroup';

      // Dark stitched velcro backing + slightly raised embroidered flag face
      const backing = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.076, 0.112), beltMat);
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.071, 0.105), flagMat);
      patch.name = 'ArgentineFlagPatch';
      patch.position.x = -0.0025;
      patchGroup.add(backing, patch);

      patchGroup.position.set(-0.080, 0.082, 0.005);
      patchGroup.rotation.set(0, 0, Math.PI);
      patchGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          this.meshes.push(o);
        }
      });
      upperL.bone.add(patchGroup);
    }

    // 1b. Gendarmería Nacional brass chest badge & olive rank epaulettes on spine_03
    const spine3 = this.bones.get('spine_03');
    if (spine3) {
      const chestInsignia = new THREE.Group();
      chestInsignia.name = 'GendarmeChestInsignia';
      const badgePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 0.008, 6), brassSnapMat);
      badgePlate.rotation.x = Math.PI * 0.5;
      badgePlate.position.set(0.082, 0.055, 0.132);
      const nameTag = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.008), beltMat);
      nameTag.position.set(-0.078, 0.055, 0.132);
      const nameStrip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.006, 0.009), brassSnapMat);
      nameStrip.position.set(-0.078, 0.055, 0.133);
      chestInsignia.add(badgePlate, nameTag, nameStrip);
      chestInsignia.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          this.meshes.push(o);
        }
      });
      chestInsignia.quaternion.copy(spine3.restWorldQuatInv);
      spine3.bone.add(chestInsignia);
    }

    // 2. Detailed tactical utility belt + flapped mag pouches + Gendarmería VHF radio on spine_01
    const spine1 = this.bones.get('spine_01');
    if (spine1) {
      const beltGroup = new THREE.Group();
      beltGroup.name = 'GendarmeTacticalBelt';

      // Main webbing belt + thin inner trim
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.056, 22, 1, false), beltMat);
      strap.scale.set(1.06, 1.0, 0.82);
      beltGroup.add(strap);

      // Tactical Cobra quick-release buckle + twin brass release ears
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.058, 0.026), buckleMat);
      buckle.position.set(0, 0, 0.142);
      const earL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.028), brassSnapMat);
      earL.position.set(-0.024, 0, 0.144);
      const earR = earL.clone();
      earR.position.x = 0.024;
      beltGroup.add(buckle, earL, earR);

      // 4 contoured tactical pouches with top flaps & brass snaps
      const pouchBodyGeo = new THREE.BoxGeometry(0.054, 0.078, 0.044);
      const pouchFlapGeo = new THREE.BoxGeometry(0.058, 0.028, 0.048);
      const snapGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 8);
      snapGeo.rotateX(Math.PI * 0.5);

      const pouchLayout: Array<[number, number, number, number]> = [
        [-0.122, -0.008, 0.112, -0.52],
        [-0.172, -0.008, 0.026, -1.25],
        [0.122, -0.008, 0.112, 0.52],
        [0.172, -0.008, 0.026, 1.25],
      ];
      for (const [px, py, pz, ry] of pouchLayout) {
        const pWrap = new THREE.Group();
        const body = new THREE.Mesh(pouchBodyGeo, pouchMat);
        const flap = new THREE.Mesh(pouchFlapGeo, beltMat);
        flap.position.set(0, 0.024, 0.002);
        const snap = new THREE.Mesh(snapGeo, brassSnapMat);
        snap.position.set(0, 0.015, 0.026);
        pWrap.add(body, flap, snap);
        pWrap.position.set(px, py, pz);
        pWrap.rotation.y = ry;
        beltGroup.add(pWrap);
      }

      // Compact tactical VHF radio clipped to rear-left hip
      const radioGroup = new THREE.Group();
      const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.095, 0.032), buckleMat);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0045, 0.125, 8), beltMat);
      antenna.position.set(-0.012, 0.105, 0);
      const radioLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.0045, 6, 6),
        new THREE.MeshStandardMaterial({
          color: '#22c55e',
          emissive: '#16a34a',
          emissiveIntensity: 1.4,
          roughness: 0.2,
        })
      );
      radioLed.position.set(0.012, 0.038, 0.016);
      radioGroup.add(radioBody, antenna, radioLed);
      radioGroup.position.set(0.145, 0.012, -0.092);
      radioGroup.rotation.y = 2.35;
      beltGroup.add(radioGroup);

      beltGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          this.meshes.push(o);
        }
      });

      beltGroup.position.set(0, -0.03, 0.005);
      beltGroup.quaternion.copy(spine1.restWorldQuatInv);
      spine1.bone.add(beltGroup);
    }

    // 3. Drop-leg tactical holster + dual thigh straps on right thigh (thigh_r)
    const thighR = this.bones.get('thigh_r');
    if (thighR) {
      const holsterGroup = new THREE.Group();
      holsterGroup.name = 'GendarmeDropLegHolster';

      // Two horizontal ballistic nylon thigh straps wrapping right leg
      const thighStrapGeo = new THREE.CylinderGeometry(0.092, 0.088, 0.026, 18, 1, false);
      const upperStrap = new THREE.Mesh(thighStrapGeo, beltMat);
      upperStrap.position.set(0, 0.042, 0);
      const lowerStrap = new THREE.Mesh(thighStrapGeo, beltMat);
      lowerStrap.scale.set(0.95, 1.0, 0.95);
      lowerStrap.position.set(0, -0.048, 0);

      // Vertical hanger strap linking up toward tactical belt
      const dropStrap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.036), beltMat);
      dropStrap.position.set(-0.092, 0.082, 0.002);

      // Molded tactical holster shell on outer right thigh (-X in character space)
      const shell = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.155, 0.086), pouchMat);
      shell.position.set(-0.105, -0.005, 0.006);
      shell.rotation.z = 0.06;

      // Retention thumb-break strap + buckle
      const retain = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.024, 0.092), buckleMat);
      retain.position.set(-0.106, 0.056, 0.006);

      holsterGroup.add(upperStrap, lowerStrap, dropStrap, shell, retain);
      holsterGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          this.meshes.push(o);
        }
      });

      // Position 0.18m below hip pivot in upright character space, then map into thigh_r bone local frame
      const offsetInBone = new THREE.Vector3(0, -0.18, 0.004).applyQuaternion(thighR.restWorldQuatInv);
      holsterGroup.position.copy(offsetInBone);
      holsterGroup.quaternion.copy(thighR.restWorldQuatInv);
      thighR.bone.add(holsterGroup);
    }
  }

  /**
   * Attaches FlashlightGroup to `hand_l` and PistolGroup/DaggerGroup to `hand_r`.
   * On Quaternius avatar.glb: in hand local space, +Y runs along fingers (forward when arm aims),
   * and +Z points toward the thumb (up when aiming). Map prop +Z -> bone +Y, prop +Y -> bone +Z.
   */
  private attachHandProps(): void {
    const qPropLocal = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(-1, 0, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 1, 0)
      )
    );

    const handL = this.bones.get('hand_l');
    if (handL && this.flashlightGroup) {
      handL.bone.add(this.flashlightGroup);
      this.flashlightGroup.position.set(0.026, 0.066, 0.015);
      this.flashlightGroup.quaternion.copy(qPropLocal);
      this.flashlightGroup.scale.setScalar(1.0);
    }

    const handR = this.bones.get('hand_r');
    if (handR && this.pistolGroup) {
      handR.bone.add(this.pistolGroup);
      this.pistolGroup.position.set(-0.024, 0.070, 0.018);
      this.pistolGroup.quaternion.copy(qPropLocal);
      this.pistolGroup.scale.setScalar(1.0);
    }

    if (handR && this.daggerGroup) {
      handR.bone.add(this.daggerGroup);
      this.daggerGroup.position.set(-0.022, 0.070, 0.014);
      this.daggerGroup.quaternion.copy(qPropLocal);
      this.daggerGroup.visible = false;
    }
  }

  /**
   * Converts a character-root-space Euler delta (rx, ry, rz) relative to the arms-down
   * reference posture into the bone's local quaternion.
   */
  private localQuatForCharDelta(
    name: BoneName,
    rx: number,
    ry: number,
    rz: number,
    out = _tmpQuatTarget
  ): THREE.Quaternion {
    const info = this.bones.get(name);
    if (!info) return out.identity();

    _tmpEuler.set(rx, ry, rz, 'YXZ');
    _tmpQuatA.setFromEuler(_tmpEuler);

    // If this is a T-pose upperarm, include the T-pose -> arms-down Z rotation on upperarm only
    if (this.isTPoseAvatar && name === 'upperarm_l') {
      _tmpQuatB.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI * 0.5);
      _tmpQuatA.multiply(_tmpQuatB);
    } else if (this.isTPoseAvatar && name === 'upperarm_r') {
      _tmpQuatB.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.5);
      _tmpQuatA.multiply(_tmpQuatB);
    }

    const refW =
      this.isTPoseAvatar &&
      (name === 'lowerarm_l' || name === 'hand_l' || name === 'lowerarm_r' || name === 'hand_r')
        ? info.downWorldQuat
        : info.restWorldQuat;
    const refWInv =
      this.isTPoseAvatar &&
      (name === 'lowerarm_l' || name === 'hand_l' || name === 'lowerarm_r' || name === 'hand_r')
        ? info.downWorldQuatInv
        : info.restWorldQuatInv;

    out
      .copy(info.restQuat)
      .multiply(_tmpQuatB.copy(refWInv).multiply(_tmpQuatA).multiply(refW));
    return out;
  }

  /** Blend a bone's current local quaternion toward a character-space target delta by weight `w` in [0, 1]. */
  private overrideBoneCharPose(
    name: BoneName,
    rx: number,
    ry: number,
    rz: number,
    weight: number
  ): void {
    if (weight <= 0.001) return;
    const info = this.bones.get(name);
    if (!info) return;
    const target = this.localQuatForCharDelta(name, rx, ry, rz, _tmpQuatTarget);
    if (weight >= 0.999) {
      info.bone.quaternion.copy(target);
    } else {
      info.bone.quaternion.slerp(target, weight);
    }
  }

  triggerInteract(): void {
    if (this.isDead || !this.interactAction) return;
    this.interactTimer = 0.72;
    this.interactAction.reset();
    this.interactAction.setEffectiveTimeScale(1.35);
    this.interactAction.setEffectiveWeight(2.4);
    this.interactAction.play();
  }

  reset(): void {
    this.isDead = false;
    this.interactTimer = 0;
    this.aimBlend = 0;
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.wasReloading = false;
    this.wasGrabbed = false;
    this.wasMelee = false;
    this.prevRecoilKick = 0;
    this.grabFlinchCooldown = 0;

    this.mixer.stopAllAction();
    const idle = this.actions.get('Idle_Loop');
    if (idle) {
      idle.reset().setEffectiveWeight(1.0).play();
      this.activeBaseAction = 'Idle_Loop';
    }
    if (this.aimOverlayAction) {
      this.aimOverlayAction.reset().setEffectiveWeight(0.0).play();
    }
    if (this.pistolGroup) this.pistolGroup.visible = true;
    if (this.daggerGroup) this.daggerGroup.visible = false;
    this.beamConeMat.uniforms.uOpacity.value = 0.15;
    this.muzzleFlashMat.uniforms.uIntensity.value = 0.0;
    this.muzzleFlashGroup.scale.setScalar(0.001);
    if (this.laserEmitterMat) this.laserEmitterMat.emissiveIntensity = 0.35;
    this.mixer.update(0.016);
  }

  private transitionBaseAction(next: string, fadeSec = 0.18): void {
    if (this.activeBaseAction === next) return;
    const prevAct = this.actions.get(this.activeBaseAction);
    const nextAct = this.actions.get(next);
    if (!nextAct) return;
    nextAct.reset().setEffectiveWeight(1.0).play();
    if (prevAct && prevAct !== nextAct) {
      prevAct.crossFadeTo(nextAct, fadeSec, false);
    }
    this.activeBaseAction = next;
  }

  update(input: PlayerAnimInput): void {
    const dt = Math.max(0, input.dt);
    this.idleClock += dt;
    this.beamConeMat.uniforms.uTime.value = this.idleClock;

    if (input.dead) {
      if (!this.isDead) {
        this.isDead = true;
        this.interactAction?.stop();
        this.aimOverlayAction?.setEffectiveWeight(0);
        this.shootOverlayAction?.stop();
        this.reloadOverlayAction?.stop();
        this.hitOverlayAction?.stop();
        this.meleeOverlayAction?.stop();
        this.transitionBaseAction('Death01', 0.24);
      }
      this.beamConeMat.uniforms.uOpacity.value = 0.04;
      this.muzzleFlashMat.uniforms.uIntensity.value = 0.0;
      this.muzzleFlashGroup.scale.setScalar(0.001);
      if (this.laserEmitterMat) this.laserEmitterMat.emissiveIntensity = 0.05;
      const deathAct = this.actions.get('Death01');
      if (deathAct) {
        const dur = Math.max(0.2, deathAct.getClip().duration);
        if (deathAct.time < dur - 0.004) {
          this.mixer.update(dt);
        }
        if (deathAct.time >= dur - 0.004) {
          deathAct.time = Math.max(0, dur - 0.002);
          deathAct.paused = true;
          this.mixer.update(0);
        }
      } else {
        this.mixer.update(dt);
      }
      this.root.updateMatrixWorld(true);
      return;
    } else if (this.isDead) {
      this.reset();
    }

    if (this.interactTimer > 0) {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
      if (this.interactTimer === 0 && this.interactAction) {
        this.interactAction.fadeOut(0.22);
      }
    }

    const isMoving = input.movedSpeed > 0.1;
    const targetMove = isMoving ? Math.min(1, input.movedSpeed / 2.85) : 0;
    const targetSprint = isMoving && input.isSprinting ? 1 : 0;
    const targetAim = input.aiming || input.fireCooldown > 0.08 ? 1 : 0;

    this.moveBlend += (targetMove - this.moveBlend) * Math.min(1, dt * 11);
    this.sprintBlend += (targetSprint - this.sprintBlend) * Math.min(1, dt * 8);
    this.aimBlend += (targetAim - this.aimBlend) * Math.min(1, dt * 14);

    // 1. Choose real Quaternius UAL full-body locomotion / stance clip
    if (isMoving) {
      const targetClip =
        input.isSprinting && !input.isMovingBack && this.actions.has('Jog_Fwd_Loop')
          ? 'Jog_Fwd_Loop'
          : 'Walk_Loop';
      this.transitionBaseAction(targetClip, 0.26);
      const act = this.actions.get(targetClip);
      if (act) {
        const baseSpeed = targetClip === 'Jog_Fwd_Loop' ? 3.35 : 2.15;
        const speedScale = THREE.MathUtils.clamp(input.movedSpeed / baseSpeed, 0.58, 1.65);
        act.timeScale = input.isMovingBack ? -speedScale * 0.85 : speedScale;
      }
    } else if (targetAim > 0.5 && this.actions.has('Pistol_Idle_Loop')) {
      // Squared-off Resident Evil combat stance when aiming stationary
      this.transitionBaseAction('Pistol_Idle_Loop', 0.22);
    } else {
      this.transitionBaseAction('Idle_Loop', 0.28);
    }

    // 2. Drive real upper-body Quaternius UAL mocap overlays (Aim, Shoot, Reload, Hit_Chest, Melee)
    if (this.aimOverlayAction) {
      // Smooth upper-body aim posture (strongest when moving+aiming, lighter when Pistol_Idle_Loop already plays)
      const aimOverlayW = this.aimBlend * (isMoving ? 1.45 : 0.65) * (input.reloadTimer > 0 ? 0.15 : 1.0);
      this.aimOverlayAction.setEffectiveWeight(aimOverlayW);
    }

    // Trigger real Pistol_Shoot mocap kick on rising shot edge
    const shotFired = input.recoilKick > 0.65 && this.prevRecoilKick <= 0.65;
    this.prevRecoilKick = input.recoilKick;
    if (shotFired && this.shootOverlayAction) {
      this.shootOverlayAction.reset();
      this.shootOverlayAction.setEffectiveTimeScale(1.35);
      this.shootOverlayAction.setEffectiveWeight(2.2);
      this.shootOverlayAction.play();
    }

    // Trigger real Pistol_Reload mocap magazine swap on reload start
    const isReloading = input.reloadTimer > 0.01;
    if (isReloading && !this.wasReloading && this.reloadOverlayAction) {
      const dur = Math.max(0.35, input.reloadDuration);
      const clipDur = this.reloadOverlayAction.getClip().duration || 1.667;
      this.reloadOverlayAction.reset();
      this.reloadOverlayAction.setEffectiveTimeScale(clipDur / dur);
      this.reloadOverlayAction.setEffectiveWeight(3.2);
      this.reloadOverlayAction.play();
    } else if (!isReloading && this.wasReloading && this.reloadOverlayAction) {
      this.reloadOverlayAction.fadeOut(0.22);
    }
    this.wasReloading = isReloading;

    // Trigger real Hit_Chest mocap flinch when grabbed / struggling
    if (this.grabFlinchCooldown > 0) this.grabFlinchCooldown -= dt;
    if (input.grabbed && (!this.wasGrabbed || this.grabFlinchCooldown <= 0) && this.hitOverlayAction) {
      this.hitOverlayAction.reset();
      this.hitOverlayAction.setEffectiveTimeScale(1.1);
      this.hitOverlayAction.setEffectiveWeight(2.8);
      this.hitOverlayAction.play();
      this.grabFlinchCooldown = 0.55;
    }
    this.wasGrabbed = input.grabbed;

    // Trigger Punch_Cross mocap lunge on shove / defensive dagger
    const isMelee = input.shoveTimer > 0.01 || input.daggerTimer > 0.01;
    if (isMelee && !this.wasMelee && this.meleeOverlayAction) {
      this.meleeOverlayAction.reset();
      this.meleeOverlayAction.setEffectiveTimeScale(1.75);
      this.meleeOverlayAction.setEffectiveWeight(2.4);
      this.meleeOverlayAction.play();
    }
    this.wasMelee = isMelee;

    // Advance real skeletal mocap mixer
    this.mixer.update(dt);

    // Toggle pistol vs defensive dagger
    if (this.pistolGroup) this.pistolGroup.visible = input.daggerTimer <= 0;
    if (this.daggerGroup) this.daggerGroup.visible = input.daggerTimer > 0;

    // Explosive RE shove curve: rapid snap-out (0..0.28), brief thrust hold (0.28..0.55), snappy retract (0.55..1.0)
    const shoveRaw = input.shoveTimer > 0 ? 1 - Math.min(1, input.shoveTimer / 0.30) : 0;
    const shoveAmt =
      input.shoveTimer > 0
        ? shoveRaw < 0.28
          ? Math.sin((shoveRaw / 0.28) * Math.PI * 0.5)
          : shoveRaw < 0.55
            ? 1.0
            : Math.cos(((shoveRaw - 0.55) / 0.45) * Math.PI * 0.5)
        : 0;
    const daggerAmt = input.daggerTimer > 0 ? Math.sin((input.daggerTimer / 0.48) * Math.PI) : 0;
    const reloadPhase =
      input.reloadTimer > 0 ? 1 - input.reloadTimer / Math.max(0.01, input.reloadDuration) : 0;
    const reloadAmt = input.reloadTimer > 0 ? Math.sin(reloadPhase * Math.PI) : 0;
    const grabStruggle = input.grabbed ? Math.sin(this.idleClock * 16.0) * 0.17 : 0;
    const grabBrace = input.grabbed ? 1.0 : 0.0;
    const interactAmt = this.interactTimer > 0 ? Math.sin((this.interactTimer / 0.72) * Math.PI) : 0;

    // Subtle tense breathing & watchful head micro-scan in the dark hotel
    const breathPitch = Math.sin(this.idleClock * 2.15) * 0.018 * (1 - this.moveBlend * 0.6);
    const idleHeadScan =
      (1 - this.aimBlend) * (1 - this.moveBlend * 0.75) * Math.sin(this.idleClock * 0.85) * 0.10;

    // 3. Spine_03 & Head refinement for aiming, recoil, explosive shove, dagger, grab struggle & breathing
    const upperOverrideWeight = Math.max(
      this.aimBlend * 0.78,
      shoveAmt * 0.96,
      daggerAmt * 0.9,
      reloadAmt * 0.42,
      input.grabbed ? 0.88 : 0,
      0.18
    );
    const spineLean =
      0.03 + breathPitch + shoveAmt * 0.34 - grabBrace * 0.18 - input.recoilKick * 0.06;
    const spineTwist = -this.aimBlend * 0.16 + daggerAmt * 0.44 + grabStruggle;
    const spineRoll = grabStruggle * 0.42;
    this.overrideBoneCharPose('spine_03', spineLean, spineTwist, spineRoll, upperOverrideWeight);
    this.overrideBoneCharPose(
      'Head',
      -0.02 - input.recoilKick * 0.055 - breathPitch * 0.5 - shoveAmt * 0.16 - grabBrace * 0.14,
      this.aimBlend * 0.16 + idleHeadScan - grabStruggle * 0.25,
      grabStruggle * 0.28,
      Math.max(this.aimBlend * 0.85, input.recoilKick * 0.82, shoveAmt * 0.8, grabBrace * 0.75, 0.25)
    );

    // 4. Left Arm (hand_l holds tactical flashlight forward; shields chest when grabbed; drives forward on shove!)
    const idleFlashSweepYaw =
      (1 - this.aimBlend) *
      (1 - this.moveBlend * 0.65) *
      Math.sin(this.idleClock * 1.15) *
      0.16;
    const walkArmBob = this.moveBlend * Math.sin(this.idleClock * (this.sprintBlend > 0.5 ? 11 : 7)) * 0.05;
    let lShX = -0.36 + walkArmBob;
    let lShY = idleFlashSweepYaw;
    let lShZ = 0.06;
    let lElX = -1.10 - walkArmBob * 0.6;
    let lWeight = Math.max(0.88, this.aimBlend * 0.95, shoveAmt * 0.98, grabBrace * 0.92);
    if (reloadAmt > 0.05) lWeight = THREE.MathUtils.lerp(lWeight, 0.44, reloadAmt);
    if (interactAmt > 0.05) lWeight = THREE.MathUtils.lerp(lWeight, 0.55, interactAmt);

    if (this.aimBlend > 0.01) {
      lShX = THREE.MathUtils.lerp(lShX, -0.84 - input.recoilKick * 0.05, this.aimBlend);
      lShY = THREE.MathUtils.lerp(lShY, 0.02, this.aimBlend);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.20, this.aimBlend);
      lElX = THREE.MathUtils.lerp(lElX, -0.72, this.aimBlend);
    }
    if (reloadAmt > 0.01) {
      const magInsert = Math.sin(reloadPhase * Math.PI * 2);
      lShX = THREE.MathUtils.lerp(lShX, -0.40 + magInsert * 0.34, reloadAmt);
      lShY = THREE.MathUtils.lerp(lShY, 0.0, reloadAmt);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.34, reloadAmt);
      lElX = THREE.MathUtils.lerp(lElX, -1.12, reloadAmt);
    }
    if (grabBrace > 0.01) {
      // Raise left forearm across chest pushing against the zombie's grip
      lShX = -1.18 + grabStruggle * 0.45;
      lShY = -0.32;
      lShZ = -0.24;
      lElX = -1.05;
    }
    if (shoveAmt > 0.01) {
      // Explosive two-handed push straight out into the zombie's chest!
      lShX = THREE.MathUtils.lerp(lShX, -1.52, shoveAmt);
      lShY = THREE.MathUtils.lerp(lShY, -0.08, shoveAmt);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.14, shoveAmt);
      lElX = THREE.MathUtils.lerp(lElX, -0.10, shoveAmt);
    }
    this.overrideBoneCharPose('upperarm_l', lShX, lShY, lShZ, lWeight);
    this.overrideBoneCharPose('lowerarm_l', lElX, 0, 0, lWeight);
    this.overrideBoneCharPose('hand_l', shoveAmt * -0.45, 0, 0, lWeight);

    // 5. Right Arm (hand_r holds 9mm pistol; braces defensively when grabbed; drives forward on shove!)
    let rWeight = Math.max(0.76, this.aimBlend * 0.96, shoveAmt * 0.98, daggerAmt * 0.96, grabBrace * 0.90);
    if (reloadAmt > 0.05) rWeight = THREE.MathUtils.lerp(rWeight, 0.42, reloadAmt);
    if (interactAmt > 0.05) rWeight = THREE.MathUtils.lerp(rWeight, 0.28, interactAmt);

    const recoilAngle = input.recoilKick * 0.25;
    let rShX = -0.24 - walkArmBob * 0.8;
    let rShY = 0;
    let rShZ = -0.06;
    let rElX = -0.66 + walkArmBob * 0.5;
    let rHandX = 0;

    if (this.aimBlend > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.36 - recoilAngle, this.aimBlend);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.08, this.aimBlend);
      rElX = THREE.MathUtils.lerp(rElX, -0.21 - recoilAngle * 0.32, this.aimBlend);
      rHandX = -recoilAngle * 0.44;
    }
    if (reloadAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -0.78, reloadAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.42, reloadAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.95, reloadAmt);
      rHandX = 0;
    }
    if (grabBrace > 0.01) {
      // Brace right forearm up pushing zombie's right shoulder away
      rShX = -1.14 - grabStruggle * 0.45;
      rShY = 0.28;
      rShZ = 0.22;
      rElX = -1.02;
      rHandX = -0.2;
    }
    if (shoveAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.52, shoveAmt);
      rShY = THREE.MathUtils.lerp(rShY, 0.08, shoveAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.14, shoveAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.10, shoveAmt);
      rHandX = -0.45 * shoveAmt;
    }
    if (daggerAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.58, daggerAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.44 - daggerAmt * 0.76, daggerAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.12, daggerAmt);
      rHandX = 0;
    }

    this.overrideBoneCharPose('upperarm_r', rShX, rShY, rShZ, rWeight);
    this.overrideBoneCharPose('lowerarm_r', rElX, 0, 0, rWeight);
    this.overrideBoneCharPose('hand_r', rHandX, 0, 0, rWeight);

    // 6. Flashlight volumetric cone, laser emitter glow & muzzle flash
    this.beamConeMat.uniforms.uOpacity.value =
      reloadAmt > 0.2 ? 0.06 : 0.145 + this.aimBlend * 0.035;
    if (this.laserEmitterMat) {
      this.laserEmitterMat.emissiveIntensity = 0.25 + this.aimBlend * 2.4;
    }

    const mf = THREE.MathUtils.clamp(input.muzzleFlash, 0, 1);
    this.muzzleFlashMat.uniforms.uIntensity.value = mf;
    if (mf > 0.02) {
      const s = 0.78 + mf * 0.68;
      this.muzzleFlashGroup.scale.set(s, s, s);
      this.muzzleFlashGroup.rotation.z = (this.idleClock * 47.3) % (Math.PI * 2);
    } else {
      this.muzzleFlashGroup.scale.setScalar(0.001);
    }

    this.root.updateMatrixWorld(true);
  }
}
