import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface ZombieAnimInput {
  dt: number;
  alive: boolean;
  moving: boolean;
  staggering: boolean;
  grabbing: boolean;
  elapsedSec: number;
  seed: number;
  /** 0..1 progress toward the next bite during a grab clinch (triggers wind-up & snap lunge). */
  grabBitePhase?: number;
  /** 0..1 intensity of active pushback/shove knockback sliding across the floor. */
  knockbackAmt?: number;
  /** True only when the hit should knock the zombie flat to the ground (critical hits / dagger counters). */
  critKnockdown?: boolean;
}

interface BonePoseEntry {
  bone: THREE.Object3D;
  pos?: THREE.Vector3;
  quat: THREE.Quaternion;
}

type BonePoseSnapshot = BonePoseEntry[];

let _sharedBloodPoolTex: THREE.CanvasTexture | null = null;
function getSharedBloodPoolTexture(): THREE.CanvasTexture {
  if (_sharedBloodPoolTex) return _sharedBloodPoolTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rng = makeSeededRandom(9137);

  ctx.clearRect(0, 0, size, size);

  // Outer irregular crimson seepage
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  const lobes = 24;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const wobble =
      0.72 +
      Math.sin(a * 3 + 0.5) * 0.11 +
      Math.cos(a * 5 - 1.2) * 0.08 +
      (rng() - 0.5) * 0.10;
    const r = size * 0.42 * wobble;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const outerGrad = ctx.createRadialGradient(0, 0, size * 0.04, 0, 0, size * 0.46);
  outerGrad.addColorStop(0.0, 'rgba(54, 4, 6, 0.96)');
  outerGrad.addColorStop(0.45, 'rgba(98, 10, 14, 0.92)');
  outerGrad.addColorStop(0.78, 'rgba(116, 14, 18, 0.72)');
  outerGrad.addColorStop(1.0, 'rgba(72, 6, 8, 0.0)');
  ctx.fillStyle = outerGrad;
  ctx.fill();
  ctx.restore();

  // Secondary organic splatters around the main pool
  for (let i = 0; i < 16; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = size * (0.28 + rng() * 0.18);
    const rx = size * (0.018 + rng() * 0.048);
    const ry = rx * (0.65 + rng() * 0.65);
    ctx.save();
    ctx.translate(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist);
    ctx.rotate(rng() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${75 + Math.floor(rng() * 45)}, 8, 12, ${0.42 + rng() * 0.42})`;
    ctx.fill();
    ctx.restore();
  }

  // Dark clotted core
  const coreGrad = ctx.createRadialGradient(cx - 8, cy + 5, 4, cx, cy, size * 0.24);
  coreGrad.addColorStop(0.0, 'rgba(26, 2, 3, 0.95)');
  coreGrad.addColorStop(0.65, 'rgba(62, 5, 8, 0.80)');
  coreGrad.addColorStop(1.0, 'rgba(90, 8, 10, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.26, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _sharedBloodPoolTex = tex;
  return tex;
}

interface ZombiePbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeSeededRandom(seedInit: number): () => number {
  let s = seedInit >>> 0;
  if (s === 0) s = 4099;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates clean, distortion-free bind-pose UVs for Quaternius zombie meshes whose
 * original TEXCOORD_0 vertices were collapsed to a single palette point (0, 1).
 *
 * In the GLB bind-pose space (under CharacterArmature Rx(-90 deg)):
 *   x  = left/right
 *  -y  = forward (+Z world)
 *   z  = vertical height (+Y world)
 *
 * Cylindrical projection puts u = 0.5 dead-center FRONT (face, chest, buttons, bloodied torso)
 * and v in [0, 1] from bottom to top (so v > 0.75 maps cleanly to shoulders/collar/crown!).
 */
const _uvGeomCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

function ensureBindPoseUVs(mesh: THREE.Mesh, mode: 'body' | 'cylindrical' | 'box'): void {
  const srcGeom = mesh.geometry;
  const cached = _uvGeomCache.get(srcGeom);
  if (cached) {
    mesh.geometry = cached;
    return;
  }
  const geom = srcGeom.clone();
  mesh.geometry = geom;
  _uvGeomCache.set(srcGeom, geom);

  const pos = geom.attributes.position;
  if (!pos || pos.count === 0) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const spanX = Math.max(1e-5, maxX - minX);
  const spanY = Math.max(1e-5, maxY - minY);
  const spanZ = Math.max(1e-5, maxZ - minZ);
  const normal = geom.attributes.normal;

  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let u = 0.5;
    let v = 0.5;

    if (mode === 'box') {
      const nx = normal ? Math.abs(normal.getX(i)) : 0;
      const ny = normal ? Math.abs(normal.getY(i)) : 0;
      const nz = normal ? Math.abs(normal.getZ(i)) : 1;
      const fx = (x - minX) / spanX;
      const fy = (y - minY) / spanY;
      const fz = (z - minZ) / spanZ;
      if (nx >= ny && nx >= nz) {
        u = fy;
        v = fz;
      } else if (ny >= nx && ny >= nz) {
        u = fx;
        v = fz;
      } else {
        u = fx;
        v = fy;
      }
    } else if (mode === 'body' && Math.abs(x - cx) > spanX * 0.19) {
      // Outstretched T-pose sleeves: map along sleeve length (v) and circumference (u)
      const shoulderZ = minZ + spanZ * 0.72;
      const armAng = Math.atan2(z - shoulderZ, -(y - cy));
      u = armAng / (Math.PI * 2) + 0.5;
      v = THREE.MathUtils.clamp((Math.abs(x - cx) - spanX * 0.16) / (spanX * 0.34), 0, 1);
      // Keep shoulders near high v so frost & grime blend naturally onto upper arms
      v = 1.0 - v * 0.72;
    } else {
      // Cylindrical around vertical Z axis with u = 0.5 dead-center FRONT (-y)
      const theta = Math.atan2(x - cx, -(y - cy));
      u = theta / (Math.PI * 2) + 0.5;
      v = THREE.MathUtils.clamp((z - minZ) / spanZ, 0, 1);
    }

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function finalizePbrTriplet(
  mC: HTMLCanvasElement,
  bC: HTMLCanvasElement,
  rC: HTMLCanvasElement,
  repeat = 1
): ZombiePbrSet {
  const mk = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (repeat !== 1) t.repeat.set(repeat, repeat);
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: mk(mC, true),
    bumpMap: mk(bC, false),
    roughnessMap: mk(rC, false),
  };
}

/**
 * Rich procedural PBR fabric generator (`map`, `bumpMap`, `roughnessMap`) for zombie garments:
 *  - Bellhop burgundy wool coat with double-breasted gold braiding, torn slashes, frost & clotted blood
 *  - Ski tourist quilted teal/orange technical parka with baffle seams, clawed tears, frost & gore
 *  - Weathered hotel trousers, ski snow pants, boots & alpine daypack
 */
function createZombieGarmentPbr(
  style: 'bellhop_coat' | 'ski_parka' | 'parka_accent' | 'trousers' | 'backpack' | 'boots' | 'shirt',
  seed: number
): ZombiePbrSet {
  const w = 256;
  const h = 256;
  const mC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  mC.width = bC.width = rC.width = w;
  mC.height = bC.height = rC.height = h;
  const mCtx = mC.getContext('2d')!;
  const bCtx = bC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const rand = makeSeededRandom(seed);

  const baseColor =
    style === 'bellhop_coat'
      ? '#882132'
      : style === 'ski_parka'
        ? '#2d88a4'
        : style === 'parka_accent'
          ? '#de6d26'
          : style === 'backpack'
            ? '#5c6648'
            : style === 'boots'
              ? '#2e2926'
              : style === 'shirt'
                ? '#c7c0b0'
                : '#2d313a';

  const baseRough =
    style === 'ski_parka' || style === 'parka_accent'
      ? 162 // ~0.64 semi-matte nylon ripstop shell
      : style === 'boots'
        ? 124 // ~0.48 scuffed winter leather
        : style === 'bellhop_coat'
          ? 216 // ~0.85 brushed alpine wool
          : 224;

  mCtx.fillStyle = baseColor;
  mCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, w, h);

  // 1. Surface weave / quilting / pinstripes
  if (style === 'ski_parka' || style === 'parka_accent') {
    // Horizontal quilted down-jacket baffle seams
    for (let y = 18; y < h; y += 28) {
      const grad = mCtx.createLinearGradient(0, y - 10, 0, y + 10);
      grad.addColorStop(0, 'rgba(255,255,255,0.06)');
      grad.addColorStop(0.5, 'rgba(10,18,24,0.34)');
      grad.addColorStop(1, 'rgba(255,255,255,0.05)');
      mCtx.fillStyle = grad;
      mCtx.fillRect(0, y - 4, w, 8);

      bCtx.fillStyle = 'rgb(52,52,52)';
      bCtx.fillRect(0, y - 1, w, 3);
      bCtx.fillStyle = 'rgb(176,176,176)';
      bCtx.fillRect(0, y + 2, w, 3);
      bCtx.fillRect(0, y - 4, w, 3);
    }
    // Fine ripstop grid
    bCtx.strokeStyle = 'rgba(154,154,154,0.28)';
    bCtx.lineWidth = 1;
    for (let i = 0; i < w; i += 6) {
      bCtx.beginPath();
      bCtx.moveTo(i, 0);
      bCtx.lineTo(i, h);
      bCtx.moveTo(0, i);
      bCtx.lineTo(w, i);
      bCtx.stroke();
    }
    // Reflective white-silver chest/sleeve alpine stripe on parka
    if (style === 'ski_parka') {
      mCtx.fillStyle = 'rgba(226, 238, 246, 0.72)';
      mCtx.fillRect(0, Math.floor(h * 0.42), w, 10);
      rCtx.fillStyle = 'rgb(76,76,76)';
      rCtx.fillRect(0, Math.floor(h * 0.42), w, 10);
    }
  } else if (style === 'bellhop_coat') {
    // Brushed wool weave
    for (let i = 0; i < 600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const v = rand() > 0.5 ? 148 : 108;
      bCtx.fillStyle = `rgba(${v},${v},${v},0.42)`;
      bCtx.fillRect(x, y, 3, 2);
    }
    // Gold collar trim (top: v near 1.0 -> canvas y near 0 because flipY=true maps v=1 to y=0!)
    mCtx.fillStyle = '#e2bf4c';
    mCtx.fillRect(0, 0, w, 18);
    mCtx.fillStyle = '#b98f28';
    mCtx.fillRect(0, 18, w, 4);
    // Gold cuff/hem trim (bottom: v near 0 -> canvas y near h)
    mCtx.fillStyle = '#d4af37';
    mCtx.fillRect(0, h - 14, w, 10);
    rCtx.fillStyle = 'rgb(88,88,88)';
    rCtx.fillRect(0, 0, w, 22);
    rCtx.fillRect(0, h - 14, w, 10);
    bCtx.fillStyle = 'rgb(196,196,196)';
    bCtx.fillRect(0, 0, w, 20);

    // Double-breasted front gold braiding & brass button columns around u = 0.5 (canvas x = 128)
    mCtx.strokeStyle = '#dfb944';
    mCtx.lineWidth = 4;
    mCtx.beginPath();
    mCtx.moveTo(110, 22);
    mCtx.lineTo(114, h - 16);
    mCtx.moveTo(146, 22);
    mCtx.lineTo(142, h - 16);
    mCtx.stroke();

    for (let row = 0; row < 4; row++) {
      const by = 48 + row * 40;
      for (const bx of [112, 144]) {
        // Horizontal gold frogging cord
        mCtx.strokeStyle = '#cfa734';
        mCtx.lineWidth = 2.5;
        mCtx.beginPath();
        mCtx.moveTo(bx - 10, by);
        mCtx.lineTo(bx + 10, by);
        mCtx.stroke();

        // Gleaming brass button
        mCtx.fillStyle = '#f0cf65';
        mCtx.beginPath();
        mCtx.arc(bx, by, 5.5, 0, Math.PI * 2);
        mCtx.fill();
        bCtx.fillStyle = 'rgb(238,238,238)';
        bCtx.beginPath();
        bCtx.arc(bx, by, 6, 0, Math.PI * 2);
        bCtx.fill();
        rCtx.fillStyle = 'rgb(64,64,64)';
        rCtx.beginPath();
        rCtx.arc(bx, by, 6.5, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  } else if (style === 'trousers') {
    // Subtle vertical hotel pinstripe / twill weave
    mCtx.strokeStyle = 'rgba(210, 214, 222, 0.08)';
    mCtx.lineWidth = 1;
    bCtx.strokeStyle = 'rgba(156, 156, 156, 0.32)';
    for (let x = 0; x < w; x += 6) {
      mCtx.beginPath();
      mCtx.moveTo(x, 0);
      mCtx.lineTo(x, h);
      mCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.lineTo(x, h);
      bCtx.stroke();
    }
  } else if (style === 'backpack') {
    // Heavy Cordura weave + stitched strap bands
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const alt = ((x / 4 + y / 4) & 1) === 0;
        bCtx.fillStyle = alt ? 'rgb(154,154,154)' : 'rgb(102,102,102)';
        bCtx.fillRect(x, y, 3, 3);
      }
    }
    mCtx.fillStyle = '#2e2b24';
    mCtx.fillRect(0, 72, w, 16);
    mCtx.fillRect(0, 168, w, 14);
    bCtx.fillStyle = 'rgb(205,205,205)';
    bCtx.fillRect(0, 72, w, 16);
    bCtx.fillRect(0, 168, w, 14);
  } else if (style === 'boots') {
    // Heavy winter tread & pebbled leather
    for (let i = 0; i < 420; i++) {
      const v = rand() > 0.5 ? 156 : 98;
      bCtx.fillStyle = `rgba(${v},${v},${v},0.48)`;
      bCtx.fillRect(rand() * w, rand() * h, 3, 3);
    }
  }

  // 2. Weathered grime & dirt smears
  for (let i = 0; i < 70; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 6 + rand() * 24;
    const ry = 4 + rand() * 16;
    const ang = rand() * Math.PI;
    mCtx.fillStyle = `rgba(18, 15, 13, ${0.10 + rand() * 0.22})`;
    mCtx.beginPath();
    mCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    mCtx.fill();
    rCtx.fillStyle = 'rgba(240, 240, 240, 0.28)';
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
    rCtx.fill();
  }

  // 3. Clawed fabric rips & tattered tears
  const ripCount = style === 'bellhop_coat' || style === 'ski_parka' ? 12 : style === 'trousers' ? 7 : 3;
  for (let i = 0; i < ripCount; i++) {
    const x = rand() * w;
    const y = 26 + rand() * (h - 52);
    const len = 14 + rand() * 34;
    const ang = (rand() - 0.5) * 1.4;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;

    // Frayed pale down/lining edge on ski parka, tattered cloth edge on bellhop
    mCtx.strokeStyle = style === 'ski_parka' ? 'rgba(226, 232, 236, 0.72)' : 'rgba(180, 165, 152, 0.45)';
    mCtx.lineWidth = 5;
    mCtx.beginPath();
    mCtx.moveTo(x, y);
    mCtx.lineTo(x2, y2);
    mCtx.stroke();

    mCtx.strokeStyle = 'rgba(24, 12, 12, 0.9)';
    mCtx.lineWidth = 2.4;
    mCtx.beginPath();
    mCtx.moveTo(x, y);
    mCtx.lineTo(x2, y2);
    mCtx.stroke();

    bCtx.strokeStyle = 'rgb(218,218,218)';
    bCtx.lineWidth = 6;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
    bCtx.strokeStyle = 'rgb(22,22,22)';
    bCtx.lineWidth = 2.6;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }

  // 4. Patagonian snow & frost crust concentrated near shoulders/top (y near 0) and cuffs/boots (y near h)
  const frostTotal = style === 'ski_parka' || style === 'boots' ? 75 : 52;
  for (let i = 0; i < frostTotal; i++) {
    const x = rand() * w;
    // Bias frost heavily toward upper shoulders (top 30%) or lower cuffs/soles (bottom 25%)
    const onTop = style === 'boots' ? rand() < 0.35 : rand() < 0.76;
    const y = onTop ? rand() * h * 0.34 : h * (0.72 + rand() * 0.28);
    const rad = 4 + rand() * 18;
    const fg = mCtx.createRadialGradient(x, y, 0, x, y, rad);
    fg.addColorStop(0, `rgba(226, 238, 248, ${0.32 + rand() * 0.35})`);
    fg.addColorStop(1, 'rgba(226, 238, 248, 0)');
    mCtx.fillStyle = fg;
    mCtx.beginPath();
    mCtx.arc(x, y, rad, 0, Math.PI * 2);
    mCtx.fill();

    rCtx.fillStyle = 'rgba(232, 232, 232, 0.45)';
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
    rCtx.fill();

    bCtx.fillStyle = 'rgba(182, 182, 182, 0.35)';
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.65, 0, Math.PI * 2);
    bCtx.fill();
  }

  // 5. Dried & damp stylized blood splatters (concentrated on chest front u ≈ 0.5 + cuffs!)
  const bloodCount =
    style === 'bellhop_coat' || style === 'ski_parka' || style === 'shirt'
      ? 34
      : style === 'parka_accent'
        ? 22
        : 14;
  for (let i = 0; i < bloodCount; i++) {
    const focusFront = i < bloodCount * 0.62 && (style === 'bellhop_coat' || style === 'ski_parka' || style === 'shirt');
    const x = focusFront ? w * (0.34 + rand() * 0.32) : rand() * w;
    const y = focusFront ? h * (0.14 + rand() * 0.56) : rand() * h;
    const r = 5 + rand() * 20;

    const bg = mCtx.createRadialGradient(x, y, r * 0.12, x, y, r);
    bg.addColorStop(0, 'rgba(104, 10, 12, 0.92)');
    bg.addColorStop(0.55, 'rgba(68, 8, 10, 0.70)');
    bg.addColorStop(1, 'rgba(48, 8, 8, 0)');
    mCtx.fillStyle = bg;
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();

    // Vertical dried blood drip streak
    if (rand() < 0.45) {
      const dripLen = 10 + rand() * 26;
      mCtx.strokeStyle = 'rgba(78, 10, 12, 0.72)';
      mCtx.lineWidth = 1.6 + rand() * 2.2;
      mCtx.beginPath();
      mCtx.moveTo(x, y);
      mCtx.lineTo(x + (rand() - 0.5) * 4, Math.min(h, y + dripLen));
      mCtx.stroke();
    }

    // Glossy tacky blood response in roughnessMap so flashlight catches wet gore!
    const rg = rCtx.createRadialGradient(x, y, 0, x, y, r * 0.85);
    rg.addColorStop(0, 'rgba(62, 62, 62, 0.88)');
    rg.addColorStop(1, 'rgba(62, 62, 62, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    rCtx.fill();

    bCtx.fillStyle = 'rgba(166, 166, 166, 0.25)';
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  return finalizePbrTriplet(mC, bC, rC);
}

/**
 * Undead necrotic frostbitten skin PBR maps (`map`, `bumpMap`, `roughnessMap`) tailored to
 * cylindrical front-centered head/body UVs (`u = 0.5` = face/mouth/eyes, `y` top->bottom).
 */
function createUndeadSkinPbr(variant: 'staff' | 'guest'): ZombiePbrSet {
  const w = 256;
  const h = 256;
  const mC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  mC.width = bC.width = rC.width = w;
  mC.height = bC.height = rC.height = h;
  const mCtx = mC.getContext('2d')!;
  const bCtx = bC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const rand = makeSeededRandom(variant === 'staff' ? 7717 : 8821);

  // Pallid frostbitten olive-grey undead flesh
  mCtx.fillStyle = variant === 'staff' ? '#98a68e' : '#8da18f';
  mCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(164,164,164)'; // slightly clammy necrotic skin (~0.64)
  rCtx.fillRect(0, 0, w, h);

  // Mottled lividity bruising & frostbite pallor
  for (let i = 0; i < 65; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 8 + rand() * 24;
    const col =
      i % 3 === 0
        ? 'rgba(72, 82, 96, 0.24)' // cyanotic frost bruise
        : i % 3 === 1
          ? 'rgba(84, 72, 68, 0.20)' // necrotic blotch
          : 'rgba(205, 222, 232, 0.16)'; // pale frostbite
    const g = mCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    mCtx.fillStyle = g;
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Dark sunken eye sockets (front u ≈ 0.44 & 0.56 -> x ≈ 112 & 144, upper-mid face y ≈ 112)
  for (const ex of [111, 145]) {
    const eg = mCtx.createRadialGradient(ex, 114, 2, ex, 114, 18);
    eg.addColorStop(0, 'rgba(28, 22, 26, 0.72)');
    eg.addColorStop(0.65, 'rgba(54, 42, 48, 0.35)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    mCtx.fillStyle = eg;
    mCtx.beginPath();
    mCtx.arc(ex, 114, 18, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Grim dried & wet crimson blood smeared around mouth, lips & dripping down chin (x ≈ 128, y ≈ 154..205)
  const mouthGrad = mCtx.createRadialGradient(128, 162, 4, 128, 174, 34);
  mouthGrad.addColorStop(0, 'rgba(98, 10, 12, 0.90)');
  mouthGrad.addColorStop(0.55, 'rgba(68, 10, 12, 0.55)');
  mouthGrad.addColorStop(1, 'rgba(48, 8, 8, 0)');
  mCtx.fillStyle = mouthGrad;
  mCtx.beginPath();
  mCtx.ellipse(128, 172, 28, 32, 0, 0, Math.PI * 2);
  mCtx.fill();

  // Wet blood sheen on chin/jaw in roughnessMap
  const rMouth = rCtx.createRadialGradient(128, 168, 2, 128, 168, 30);
  rMouth.addColorStop(0, 'rgba(56, 56, 56, 0.85)');
  rMouth.addColorStop(1, 'rgba(56, 56, 56, 0)');
  rCtx.fillStyle = rMouth;
  rCtx.beginPath();
  rCtx.arc(128, 168, 30, 0, Math.PI * 2);
  rCtx.fill();

  // Dark necrotic veins across temples, cheeks & hands
  mCtx.strokeStyle = 'rgba(48, 58, 72, 0.45)';
  bCtx.strokeStyle = 'rgba(174, 174, 174, 0.5)';
  mCtx.lineWidth = 1.3;
  bCtx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    let vx = rand() * w;
    let vy = rand() * h;
    mCtx.beginPath();
    bCtx.beginPath();
    mCtx.moveTo(vx, vy);
    bCtx.moveTo(vx, vy);
    for (let s = 0; s < 4; s++) {
      vx += (rand() - 0.5) * 18;
      vy += (rand() - 0.5) * 18;
      mCtx.lineTo(vx, vy);
      bCtx.lineTo(vx, vy);
    }
    mCtx.stroke();
    bCtx.stroke();
  }

  // Fine pitted skin pores
  for (let i = 0; i < 450; i++) {
    const v = rand() > 0.5 ? 146 : 104;
    bCtx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    bCtx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  return finalizePbrTriplet(mC, bC, rC);
}

/** Chunky ribbed wool knit PBR maps for the tourist's beanie & frayed alpine scarf. */
function createKnitWoolPbr(baseHex: string, stripeHex: string | null, seed: number): ZombiePbrSet {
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
  rCtx.fillStyle = 'rgb(232,232,232)';
  rCtx.fillRect(0, 0, s, s);

  if (stripeHex) {
    mCtx.fillStyle = stripeHex;
    for (let y = 16; y < s; y += 32) {
      mCtx.fillRect(0, y, s, 9);
    }
  }

  // Ribbed vertical knit columns with chevron stitches
  for (let x = 0; x < s; x += 6) {
    mCtx.fillStyle = 'rgba(0,0,0,0.09)';
    mCtx.fillRect(x, 0, 2, s);
    bCtx.fillStyle = 'rgb(82,82,82)';
    bCtx.fillRect(x, 0, 2, s);
    bCtx.fillStyle = 'rgb(186,186,186)';
    bCtx.fillRect(x + 2, 0, 3, s);
    for (let y = 0; y < s; y += 6) {
      bCtx.fillStyle = 'rgb(212,212,212)';
      bCtx.fillRect(x + 3, y, 2, 3);
    }
  }

  // Frost dusting + dark blood stains
  for (let i = 0; i < 24; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 3 + rand() * 10;
    mCtx.fillStyle = i % 3 === 0 ? 'rgba(98, 12, 14, 0.55)' : 'rgba(228, 238, 248, 0.28)';
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  return finalizePbrTriplet(mC, bC, rC, 2);
}

/** Cracked reflective iridescent ski goggle lens texture with spiderweb fracture & blood smear. */
function createCrackedGoggleLensTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 128;
  const h = 64;
  const mC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  mC.width = bC.width = w;
  mC.height = bC.height = h;
  const mCtx = mC.getContext('2d')!;
  const bCtx = bC.getContext('2d')!;

  // Iridescent alpine ski-lens gradient (deep cyan -> amber-teal reflection)
  const grad = mCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1e5872');
  grad.addColorStop(0.45, '#3b95ad');
  grad.addColorStop(0.75, '#c48436');
  grad.addColorStop(1, '#224c60');
  mCtx.fillStyle = grad;
  mCtx.fillRect(0, 0, w, h);

  // Diagonal snow-glare highlight band
  mCtx.fillStyle = 'rgba(235, 248, 255, 0.34)';
  mCtx.beginPath();
  mCtx.moveTo(18, 0);
  mCtx.lineTo(44, 0);
  mCtx.lineTo(24, h);
  mCtx.lineTo(4, h);
  mCtx.closePath();
  mCtx.fill();

  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, w, h);

  // Spiderweb impact crack on right lens
  const cx = 92;
  const cy = 28;
  const rays = [0.2, 0.9, 1.7, 2.5, 3.3, 4.1, 5.0, 5.8];
  mCtx.strokeStyle = 'rgba(238, 248, 255, 0.92)';
  mCtx.lineWidth = 1.5;
  bCtx.strokeStyle = 'rgb(24,24,24)';
  bCtx.lineWidth = 2.4;
  for (const ang of rays) {
    const len = 18 + (ang * 7) % 18;
    const x2 = cx + Math.cos(ang) * len;
    const y2 = cy + Math.sin(ang) * len;
    mCtx.beginPath();
    mCtx.moveTo(cx, cy);
    mCtx.lineTo(x2, y2);
    mCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(cx, cy);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  }
  // Concentric fracture ring
  mCtx.beginPath();
  mCtx.arc(cx, cy, 11, 0, Math.PI * 2);
  mCtx.stroke();

  // Dried blood smudge across the crack
  const bg = mCtx.createRadialGradient(cx + 4, cy + 4, 2, cx + 4, cy + 4, 20);
  bg.addColorStop(0, 'rgba(116, 14, 16, 0.78)');
  bg.addColorStop(1, 'rgba(80, 10, 10, 0)');
  mCtx.fillStyle = bg;
  mCtx.beginPath();
  mCtx.arc(cx + 4, cy + 4, 20, 0, Math.PI * 2);
  mCtx.fill();

  const map = new THREE.CanvasTexture(mC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const bumpMap = new THREE.CanvasTexture(bC);
  bumpMap.needsUpdate = true;
  return { map, bumpMap };
}

/** Embossed brass HOTEL NAHUEL HUAPI staff nameplate texture. */
function createBellhopBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d9b346';
  ctx.fillRect(0, 0, 128, 48);
  ctx.strokeStyle = '#6c4f14';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 42);
  ctx.fillStyle = '#2b1908';
  ctx.font = 'bold 14px serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOTEL', 64, 21);
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('NAHUEL HUAPI', 64, 36);
  // Blood thumbprint smear on corner
  const g = ctx.createRadialGradient(108, 34, 2, 108, 34, 18);
  g.addColorStop(0, 'rgba(105, 12, 14, 0.85)');
  g.addColorStop(1, 'rgba(90, 10, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(80, 12, 48, 36);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

interface SharedZombieTextures {
  skinPbr: ZombiePbrSet;
  staffCoatPbr: ZombiePbrSet | null;
  staffShirtPbr: ZombiePbrSet | null;
  staffCapWool: ZombiePbrSet | null;
  staffBadgeTex: THREE.CanvasTexture | null;
  touristParkaPbr: ZombiePbrSet | null;
  touristAccentPbr: ZombiePbrSet | null;
  backpackPbr: ZombiePbrSet | null;
  beaniePbr: ZombiePbrSet | null;
  cuffPbr: ZombiePbrSet | null;
  goggleLensTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null;
  scarfPbr: ZombiePbrSet | null;
  trouserPbr: ZombiePbrSet;
  bootsPbr: ZombiePbrSet;
}

const _sharedZombieTexCache = new Map<'staff' | 'guest', SharedZombieTextures>();

function getSharedZombieTextures(variant: 'staff' | 'guest'): SharedZombieTextures {
  const existing = _sharedZombieTexCache.get(variant);
  if (existing) return existing;
  const isStaff = variant === 'staff';
  const entry: SharedZombieTextures = {
    skinPbr: createUndeadSkinPbr(variant),
    staffCoatPbr: isStaff ? createZombieGarmentPbr('bellhop_coat', 3011) : null,
    staffShirtPbr: isStaff ? createZombieGarmentPbr('shirt', 3049) : null,
    staffCapWool: isStaff ? createKnitWoolPbr('#9c2336', null, 7101) : null,
    staffBadgeTex: isStaff ? createBellhopBadgeTexture() : null,
    touristParkaPbr: !isStaff ? createZombieGarmentPbr('ski_parka', 4019) : null,
    touristAccentPbr: !isStaff ? createZombieGarmentPbr('parka_accent', 4073) : null,
    backpackPbr: !isStaff ? createZombieGarmentPbr('backpack', 4111) : null,
    beaniePbr: !isStaff ? createKnitWoolPbr('#ddd0b8', '#b8502c', 7209) : null,
    cuffPbr: !isStaff ? createKnitWoolPbr('#c4b498', null, 7219) : null,
    goggleLensTex: !isStaff ? createCrackedGoggleLensTexture() : null,
    scarfPbr: !isStaff ? createKnitWoolPbr('#a32a2a', '#e2d8c5', 7331) : null,
    trouserPbr: createZombieGarmentPbr('trousers', isStaff ? 5003 : 5119),
    bootsPbr: createZombieGarmentPbr('boots', isStaff ? 6011 : 6079),
  };
  _sharedZombieTexCache.set(variant, entry);
  return entry;
}

const ZOMBIE_BONE_MAP: ReadonlyArray<[string, string[]]> = [
  ['pelvis', ['Body']],
  ['spine_01', ['Abdomen']],
  ['spine_02', ['Torso']],
  ['spine_03', ['Chest']],
  ['neck_01', ['Neck']],
  ['Head', ['Head']],
  ['clavicle_l', ['ShoulderL', 'Shoulder.L', 'Shoulder_L']],
  ['upperarm_l', ['UpperArmL', 'UpperArm.L', 'UpperArm_L']],
  ['lowerarm_l', ['LowerArmL', 'LowerArm.L', 'LowerArm_L']],
  ['hand_l', ['WristL', 'Wrist.L', 'Wrist_L']],
  ['clavicle_r', ['ShoulderR', 'Shoulder.R', 'Shoulder_R']],
  ['upperarm_r', ['UpperArmR', 'UpperArm.R', 'UpperArm_R']],
  ['lowerarm_r', ['LowerArmR', 'LowerArm.R', 'LowerArm_R']],
  ['hand_r', ['WristR', 'Wrist.R', 'Wrist_R']],
  ['thigh_l', ['UpperLegL', 'UpperLeg.L', 'UpperLeg_L']],
  ['calf_l', ['LowerLegL', 'LowerLeg.L', 'LowerLeg_L']],
  ['foot_l', ['FootL', 'Foot.L', 'Foot_L']],
  ['thigh_r', ['UpperLegR', 'UpperLeg.R', 'UpperLeg_R']],
  ['calf_r', ['LowerLegR', 'LowerLeg.R', 'LowerLeg_R']],
  ['foot_r', ['FootR', 'Foot.R', 'Foot_R']],
];

interface ZombieBoneRest {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restWorldQuatInv: THREE.Quaternion;
}

const _zEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _zQuatA = new THREE.Quaternion();
const _zQuatB = new THREE.Quaternion();
const _zQuatC = new THREE.Quaternion();
const _zParentW = new THREE.Quaternion();
const _zParentWInv = new THREE.Quaternion();
const _zCurrW = new THREE.Quaternion();
const _zVecA = new THREE.Vector3();
const _zVecB = new THREE.Vector3();
const _zVecC = new THREE.Vector3();
const _zPosAnkle = new THREE.Vector3();
const _zPosLocal = new THREE.Vector3();

/**
 * Retargets a Quaternius UAL 65-bone mocap clip (zombie_anims.glb) onto a
 * Quaternius Ultimate Modular Men 62-bone skeleton (Business_Man / Adventurer).
 *
 * Key rig fixes:
 *  - Maps UAL `pelvis` -> `Body` (parent of Hips AND both UpperLegs) so legs follow hips & fall on Death01.
 *  - Emits `Body.position` (vertical Y drop scaled to model height, keeping X/Z in place for loops).
 *  - Emits `FootL.position` / `FootR.position` derived from `LowerLeg.L_end` / `LowerLeg.R_end` each frame
 *    so the detached IK foot bones follow the ankles cleanly with ZERO leg stretching!
 */
function retargetUalClipToZombie(
  clip: THREE.AnimationClip,
  srcScene: THREE.Object3D,
  dstModel: THREE.Object3D,
  opts: { isDeath?: boolean; isKnockdown?: boolean; isStandUp?: boolean } = {}
): { clip: THREE.AnimationClip; finalPose: BonePoseSnapshot } | null {
  const srcClone = SkeletonUtils.clone(srcScene);
  srcClone.updateMatrixWorld(true);
  dstModel.updateMatrixWorld(true);

  const srcRestW = new Map<string, THREE.Quaternion>();
  const dstBones = new Map<string, { bone: THREE.Object3D; refW: THREE.Quaternion }>();
  const srcNodes = new Map<string, THREE.Object3D>();

  for (const [srcName, dstCandidates] of ZOMBIE_BONE_MAP) {
    const sNode = srcClone.getObjectByName(srcName);
    let dNode: THREE.Object3D | undefined;
    for (const cand of dstCandidates) {
      dNode = dstModel.getObjectByName(cand);
      if (dNode) break;
    }
    if (!sNode || !dNode) continue;

    srcNodes.set(srcName, sNode);
    const sw = sNode.getWorldQuaternion(new THREE.Quaternion());
    srcRestW.set(srcName, sw);

    const dw = dNode.getWorldQuaternion(new THREE.Quaternion());
    dstBones.set(srcName, { bone: dNode, refW: dw });
  }

  if (dstBones.size < 8) return null;

  // Align target arm rest directions to source T-pose so mocap arms don't flare or cross
  const alignArm = (upperSrc: string, lowerSrc: string, handSrc: string) => {
    const sU = srcNodes.get(upperSrc);
    const sL = srcNodes.get(lowerSrc);
    const dU = dstBones.get(upperSrc);
    const dL = dstBones.get(lowerSrc);
    if (!sU || !sL || !dU || !dL) return;

    sU.getWorldPosition(_zVecA);
    sL.getWorldPosition(_zVecB);
    const sDir = _zVecB.sub(_zVecA).normalize();

    dU.bone.getWorldPosition(_zVecA);
    dL.bone.getWorldPosition(_zVecC);
    const dDir = _zVecC.sub(_zVecA).normalize();

    const qAlign = new THREE.Quaternion().setFromUnitVectors(dDir, sDir);
    dU.refW.premultiply(qAlign);
    dL.refW.premultiply(qAlign);
    const dH = dstBones.get(handSrc);
    if (dH) dH.refW.premultiply(qAlign);
  };
  alignArm('upperarm_l', 'lowerarm_l', 'hand_l');
  alignArm('upperarm_r', 'lowerarm_r', 'hand_r');

  // Capture rest world positions for Body/pelvis height scaling & detached ankle tracking
  const srcPelvis = srcNodes.get('pelvis');
  const dstBodyEntry = dstBones.get('pelvis');
  const srcPelvisRestWPos = srcPelvis ? srcPelvis.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.9, 0);
  const dstBodyRestWPos = dstBodyEntry ? dstBodyEntry.bone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.84, 0);
  const dstBodyRestLPos = dstBodyEntry ? dstBodyEntry.bone.position.clone() : new THREE.Vector3();

  // Compute height ratio between dstModel & srcClone (both in world units)
  const heightRatio =
    srcPelvisRestWPos.y > 0.05 && dstBodyRestWPos.y > 0.05
      ? dstBodyRestWPos.y / srcPelvisRestWPos.y
      : 1.0;

  // Locate detached IK foot bones and their corresponding shin-end ankle markers
  const findFirst = (names: string[]) => {
    for (const n of names) {
      const o = dstModel.getObjectByName(n);
      if (o) return o;
    }
    return undefined;
  };
  const footL = findFirst(['FootL', 'Foot.L', 'Foot_L']);
  const footR = findFirst(['FootR', 'Foot.R', 'Foot_R']);
  const shinEndL = findFirst(['LowerLegL_end', 'LowerLeg.L_end', 'LowerLeg_L_end']);
  const shinEndR = findFirst(['LowerLegR_end', 'LowerLeg.R_end', 'LowerLeg_R_end']);
  const lowerLegL = dstBones.get('calf_l')?.bone;
  const lowerLegR = dstBones.get('calf_r')?.bone;

  const footLRestLPos = footL ? footL.position.clone() : null;
  const footRRestLPos = footR ? footR.position.clone() : null;

  // Fallback shin length offset if *_end node is missing
  const shinLenL = new THREE.Vector3(0, 0.0045, 0);
  const shinLenR = new THREE.Vector3(0, 0.0045, 0);

  // Sample source clip at 30 FPS
  const duration = Math.max(0.05, clip.duration);
  const fps = 30;
  const numFrames = Math.max(2, Math.min(90, Math.round(duration * fps) + 1));
  const times: number[] = [];
  for (let f = 0; f < numFrames; f++) {
    times.push((f / (numFrames - 1)) * duration);
  }

  const mixer = new THREE.AnimationMixer(srcClone);
  const action = mixer.clipAction(clip);
  // CRITICAL: LoopOnce + clampWhenFinished prevents final frame t === duration from wrapping
  // back to frame 0 (standing pose!) during Death01, Hit_Knockback, and LayToIdle baking.
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();

  const boneOrder = ZOMBIE_BONE_MAP.map(([s]) => s).filter((s) => dstBones.has(s));
  const valuesByBone = new Map<string, number[]>();
  for (const sName of boneOrder) {
    valuesByBone.set(sName, []);
  }
  const bodyPosVals: number[] = [];
  const footLPosVals: number[] = [];
  const footRPosVals: number[] = [];

  // Save dstModel bind pose
  const savedDstQuats = new Map<string, THREE.Quaternion>();
  for (const sName of boneOrder) {
    savedDstQuats.set(sName, dstBones.get(sName)!.bone.quaternion.clone());
  }

  // Track min world Y during the clip so floor contact stays grounded
  const isDeath = Boolean(opts.isDeath);
  const isKnockdown = Boolean(opts.isKnockdown);
  const isStandUp = Boolean(opts.isStandUp);
  const isGroundClip = isDeath || isKnockdown || isStandUp;
  const maxSampleTime = Math.max(0, duration - 0.001);
  let srcBaseY0 = srcPelvisRestWPos.y;
  if (isDeath || isKnockdown) {
    mixer.setTime(0);
    srcClone.updateMatrixWorld(true);
    if (srcPelvis) {
      srcBaseY0 = srcPelvis.getWorldPosition(_zVecA).y;
    }
  } else if (isStandUp) {
    // LayToIdle starts lying flat and ends standing upright: use end-of-clip Y as standing ref
    mixer.setTime(maxSampleTime);
    srcClone.updateMatrixWorld(true);
    if (srcPelvis) {
      srcBaseY0 = srcPelvis.getWorldPosition(_zVecA).y;
    }
  }

  const finalPose: BonePoseSnapshot = [];

  for (let f = 0; f < numFrames; f++) {
    mixer.setTime(Math.min(times[f], maxSampleTime));
    srcClone.updateMatrixWorld(true);

    let lastBodyLocalPos: THREE.Vector3 | null = null;
    // 1. Update Body (pelvis) vertical position first so child world positions are exact
    if (srcPelvis && dstBodyEntry && dstBodyEntry.bone.parent) {
      const sPos = srcPelvis.getWorldPosition(_zVecA);
      const rawDy = (sPos.y - (isGroundClip ? srcBaseY0 : srcPelvisRestWPos.y)) * heightRatio;
      // On Death01 / Hit_Knockback / LayToIdle clamp floor clearance at ~0.12m so the body rests on the floor
      const minAllowedY = isGroundClip ? 0.12 : dstBodyRestWPos.y * 0.45;
      const targetWY = Math.max(minAllowedY, dstBodyRestWPos.y + rawDy);
      _zPosLocal.set(dstBodyRestWPos.x, targetWY, dstBodyRestWPos.z);
      dstBodyEntry.bone.parent.worldToLocal(_zPosLocal);
      dstBodyEntry.bone.position.copy(_zPosLocal);
      dstBodyEntry.bone.updateMatrixWorld(true);
      bodyPosVals.push(_zPosLocal.x, _zPosLocal.y, _zPosLocal.z);
      lastBodyLocalPos = _zPosLocal.clone();
    }

    // 2. Apply world-space rotation deltas in topological parent-to-child order
    for (const sName of boneOrder) {
      const sNode = srcNodes.get(sName)!;
      const sW0 = srcRestW.get(sName)!;
      const sWt = sNode.getWorldQuaternion(_zCurrW);

      const deltaW = _zQuatA.copy(sWt).multiply(_zQuatB.copy(sW0).invert());
      const dEntry = dstBones.get(sName)!;
      const targetW = _zQuatC.copy(deltaW).multiply(dEntry.refW);

      const parent = dEntry.bone.parent;
      if (parent) {
        parent.updateMatrixWorld(true);
        parent.getWorldQuaternion(_zParentW);
        _zParentWInv.copy(_zParentW).invert();
        dEntry.bone.quaternion.copy(_zParentWInv.multiply(targetW)).normalize();
      } else {
        dEntry.bone.quaternion.copy(targetW).normalize();
      }
      dEntry.bone.updateMatrixWorld(true);

      const arr = valuesByBone.get(sName)!;
      arr.push(
        dEntry.bone.quaternion.x,
        dEntry.bone.quaternion.y,
        dEntry.bone.quaternion.z,
        dEntry.bone.quaternion.w
      );
    }

    // 3. Snap detached IK foot bones (FootL / FootR) directly onto the animated shin ankles!
    dstModel.updateMatrixWorld(true);
    let lastFootLLocalPos: THREE.Vector3 | null = null;
    let lastFootRLocalPos: THREE.Vector3 | null = null;
    if (footL && footL.parent) {
      if (shinEndL) {
        shinEndL.getWorldPosition(_zPosAnkle);
      } else if (lowerLegL) {
        _zPosAnkle.copy(shinLenL);
        lowerLegL.localToWorld(_zPosAnkle);
      } else {
        footL.getWorldPosition(_zPosAnkle);
      }
      if (_zPosAnkle.y < 0.04) _zPosAnkle.y = 0.04;
      footL.parent.worldToLocal(_zPosAnkle);
      footLPosVals.push(_zPosAnkle.x, _zPosAnkle.y, _zPosAnkle.z);
      lastFootLLocalPos = _zPosAnkle.clone();
    }
    if (footR && footR.parent) {
      if (shinEndR) {
        shinEndR.getWorldPosition(_zPosAnkle);
      } else if (lowerLegR) {
        _zPosAnkle.copy(shinLenR);
        lowerLegR.localToWorld(_zPosAnkle);
      } else {
        footR.getWorldPosition(_zPosAnkle);
      }
      if (_zPosAnkle.y < 0.04) _zPosAnkle.y = 0.04;
      footR.parent.worldToLocal(_zPosAnkle);
      footRPosVals.push(_zPosAnkle.x, _zPosAnkle.y, _zPosAnkle.z);
      lastFootRLocalPos = _zPosAnkle.clone();
    }

    // Capture exact final-frame pose snapshot so Death01 & Hit_Knockback never pop back to standing!
    if (f === numFrames - 1) {
      for (const sName of boneOrder) {
        const dBone = dstBones.get(sName)!.bone;
        const entry: BonePoseEntry = {
          bone: dBone,
          quat: dBone.quaternion.clone(),
        };
        if (sName === 'pelvis' && lastBodyLocalPos) {
          entry.pos = lastBodyLocalPos;
        }
        finalPose.push(entry);
      }
      if (footL && lastFootLLocalPos) {
        finalPose.push({
          bone: footL,
          pos: lastFootLLocalPos,
          quat: footL.quaternion.clone(),
        });
      }
      if (footR && lastFootRLocalPos) {
        finalPose.push({
          bone: footR,
          pos: lastFootRLocalPos,
          quat: footR.quaternion.clone(),
        });
      }
    }
  }

  // Restore dstModel bind pose completely
  for (const sName of boneOrder) {
    dstBones.get(sName)!.bone.quaternion.copy(savedDstQuats.get(sName)!);
  }
  if (dstBodyEntry) dstBodyEntry.bone.position.copy(dstBodyRestLPos);
  if (footL && footLRestLPos) footL.position.copy(footLRestLPos);
  if (footR && footRRestLPos) footR.position.copy(footRRestLPos);
  dstModel.updateMatrixWorld(true);
  mixer.stopAllAction();

  const tracks: THREE.KeyframeTrack[] = [];
  for (const sName of boneOrder) {
    const dBone = dstBones.get(sName)!.bone;
    tracks.push(
      new THREE.QuaternionKeyframeTrack(`${dBone.name}.quaternion`, times, valuesByBone.get(sName)!)
    );
  }
  if (dstBodyEntry && bodyPosVals.length === numFrames * 3) {
    tracks.push(
      new THREE.VectorKeyframeTrack(`${dstBodyEntry.bone.name}.position`, times, bodyPosVals)
    );
  }
  if (footL && footLPosVals.length === numFrames * 3) {
    tracks.push(
      new THREE.VectorKeyframeTrack(`${footL.name}.position`, times, footLPosVals)
    );
  }
  if (footR && footRPosVals.length === numFrames * 3) {
    tracks.push(
      new THREE.VectorKeyframeTrack(`${footR.name}.position`, times, footRPosVals)
    );
  }

  return {
    clip: new THREE.AnimationClip(`retargeted_${clip.name}`, duration, tracks),
    finalPose,
  };
}

/**
 * Rigged Quaternius Zombie Controller for Bariloche Outbreak:
 *  - 'staff': Alpine Hotel Bellhop / Concierge (Business_Man.glb with bind-pose UVs, rich
 *    burgundy/gold torn bloody wool PBR uniform, brass double-breasted buttons & HOTEL plaque,
 *    high-contrast crooked burgundy/gold pillbox cap + dangling chinstrap)
 *  - 'guest': Bariloche Winter Ski Tourist (Adventurer.glb with bind-pose UVs, quilted teal &
 *    orange bloody/frosted ski parka PBR, weathered daypack, chunky knit pom-pom beanie, cracked
 *    reflective ski goggles, and frayed alpine wool scarf with swaying tail)
 *  - Uses real retargeted Quaternius UAL2/UAL1 zombie mocap clips (Zombie_Idle_Loop,
 *    Zombie_Walk_Fwd_Loop, Zombie_Scratch, Hit_Knockback, Death01) when provided, with
 *    exact character-space quaternion overrides for the reworked two-handed grab clinch & bite lunge.
 */
export class ZombieSkeletalRig {
  readonly root: THREE.Group;
  readonly meshes: THREE.Mesh[] = [];
  readonly eyeMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly variant: 'staff' | 'guest';
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private activeClip = '';
  private deadPlayed = false;
  private staggerPlayed = false;
  private hitToggle = false;
  private attackToggle = false;

  private readonly abdomen: THREE.Object3D | null = null;
  private readonly torso: THREE.Object3D | null = null;
  private readonly chest: THREE.Object3D | null = null;
  private readonly neck: THREE.Object3D | null = null;
  private readonly head: THREE.Object3D | null = null;
  private readonly upperArmL: THREE.Object3D | null = null;
  private readonly upperArmR: THREE.Object3D | null = null;
  private readonly lowerArmL: THREE.Object3D | null = null;
  private readonly lowerArmR: THREE.Object3D | null = null;
  private readonly wristL: THREE.Object3D | null = null;
  private readonly wristR: THREE.Object3D | null = null;
  private readonly boneRests = new Map<string, ZombieBoneRest>();
  private scarfTail: THREE.Object3D | null = null;

  private grabBlend = 0;
  private reachBlend = 0;
  private hitRecoil = 0;
  private prevHitFlash = 0;
  private deathTimer = 0;
  private deathDuration = 2.0;
  private deathFrozen = false;
  private hasMocap = false;

  // Bulletproof final-frame pose snapshots so lying-flat corpses & knockdowns never pop upright
  private deathFinalPose: BonePoseSnapshot | null = null;
  private knockdownFinalPose: BonePoseSnapshot | null = null;
  private transitionFromPose: BonePoseSnapshot | null = null;
  private transitionTimer = 0;
  private transitionDuration = 0.22;
  private deathSettledOnFloor = false;

  // 3-tier critical knockdown -> extended floor hold -> LayToIdle stand-up sequence
  private knockdownPhase: 'none' | 'knockdown' | 'down_hold' | 'standup' = 'none';
  private knockdownPhaseTimer = 0;
  private knockdownDuration = 0.83;
  private downHoldDuration = 1.75;
  private standupDuration = 1.53;

  // Wet crimson blood stain decal expanding beneath fully dead zombies
  private readonly bloodPoolMesh: THREE.Mesh;
  private readonly bloodPoolMat: THREE.MeshStandardMaterial;
  private bloodPoolTimer = 0;
  private bloodPoolActive = false;

  constructor(
    variant: 'staff' | 'guest',
    templateScene: THREE.Object3D,
    sourceClips: THREE.AnimationClip[],
    contactShadowMat: THREE.ShaderMaterial,
    retargetSource?: { scene: THREE.Object3D; clips: THREE.AnimationClip[] }
  ) {
    this.variant = variant;
    this.root = new THREE.Group();
    this.root.name = variant === 'staff' ? 'ZombieHotelStaff' : 'ZombieWinterTourist';

    const model = SkeletonUtils.clone(templateScene);

    // Reuse cached variant PBR texture sets across all zombie instances
    const texSet = getSharedZombieTextures(variant);
    const {
      skinPbr,
      staffCoatPbr,
      staffShirtPbr,
      touristParkaPbr,
      touristAccentPbr,
      backpackPbr,
      trouserPbr,
      bootsPbr,
    } = texSet;

    const applyPbr = (
      mat: THREE.MeshStandardMaterial,
      pbr: ZombiePbrSet,
      bumpScale: number,
      metalness = 0.04,
      tint = '#ffffff'
    ) => {
      mat.color.set(tint);
      mat.map = pbr.map;
      mat.bumpMap = pbr.bumpMap;
      mat.bumpScale = bumpScale;
      mat.roughnessMap = pbr.roughnessMap;
      mat.roughness = 1.0;
      mat.metalness = metalness;
      mat.vertexColors = false;
    };

    // Generate clean bind-pose UVs & apply PBR materials per mesh
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;

      const meshName = child.name;
      if (meshName.includes('Backpack') || meshName.includes('Feet')) {
        ensureBindPoseUVs(child, 'box');
      } else if (meshName.includes('Body')) {
        ensureBindPoseUVs(child, 'body');
      } else {
        ensureBindPoseUVs(child, 'cylindrical');
      }

      const srcMats = Array.isArray(child.material) ? child.material : [child.material];
      const newMats = srcMats.map((m) => {
        const mat = (
          m instanceof THREE.MeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial()
        ) as THREE.MeshStandardMaterial;
        const mn = (m?.name || '').toLowerCase();
        mat.vertexColors = false;

        if (mn === 'skin') {
          applyPbr(mat, skinPbr, 0.012, 0.02, '#ffffff');
          // Subtle pale necrotic rim readability in deep shadows
          mat.emissive.set('#141913');
          mat.emissiveIntensity = 0.2;
        } else if (mn === 'eye') {
          mat.color.set('#f7f2a8');
          mat.emissive.set('#efe682');
          mat.emissiveIntensity = 1.65;
          mat.roughness = 0.12;
          mat.metalness = 0.05;
          this.eyeMaterials.push(mat);
        } else if (mn === 'hair' || mn === 'eyebrows') {
          mat.color.set(variant === 'staff' ? '#251e1b' : '#4a4640');
          mat.roughness = 0.86;
          mat.metalness = 0.03;
        } else if (variant === 'staff') {
          if (meshName.includes('Legs')) {
            applyPbr(mat, trouserPbr, 0.014, 0.03, '#c8c4cc');
          } else if (meshName.includes('Feet')) {
            applyPbr(mat, bootsPbr, 0.016, 0.12, '#a8a4a2');
          } else if (mn === 'suit' && staffCoatPbr) {
            applyPbr(mat, staffCoatPbr, 0.018, 0.08, '#ffffff');
          } else if (mn === 'white' && staffShirtPbr) {
            applyPbr(mat, staffShirtPbr, 0.01, 0.02, '#ffffff');
          } else if (mn === 'tie') {
            mat.color.set('#38131a');
            mat.roughness = 0.72;
            mat.metalness = 0.06;
          } else if (mn === 'black') {
            applyPbr(mat, bootsPbr, 0.014, 0.1, '#8c8a8e');
          }
        } else {
          // Winter Ski Tourist
          if (meshName.includes('Backpack')) {
            if (mn === 'gold') {
              mat.color.set('#c4a454');
              mat.roughness = 0.36;
              mat.metalness = 0.76;
            } else if (backpackPbr) {
              applyPbr(mat, backpackPbr, 0.018, 0.06, mn === 'brown' ? '#b8b0a0' : '#d2d6c4');
            }
          } else if (meshName.includes('Legs')) {
            applyPbr(mat, trouserPbr, 0.015, 0.04, '#b8c0cc');
          } else if (meshName.includes('Feet')) {
            applyPbr(mat, bootsPbr, 0.018, 0.08, mn === 'black' ? '#9e9690' : '#d4c6ba');
          } else if (mn === 'green' && touristParkaPbr) {
            applyPbr(mat, touristParkaPbr, 0.02, 0.06, '#ffffff');
          } else if (mn === 'lightgreen' && touristAccentPbr) {
            applyPbr(mat, touristAccentPbr, 0.018, 0.05, '#ffffff');
          }
        }
        mat.needsUpdate = true;
        return mat;
      });

      child.material = Array.isArray(child.material) ? newMats : newMats[0];
      this.meshes.push(child);
    });

    // Normalize height (~1.84m staff, ~1.80m tourist) and ground feet at y = 0
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const targetH = variant === 'staff' ? 1.84 : 1.80;
    const scale = size.y > 0.001 ? targetH / size.y : 1.0;
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    this.root.add(model);

    // Grounded contact shadow decal
    const shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowDecal = new THREE.Mesh(shadowGeo, contactShadowMat);
    shadowDecal.position.y = 0.02;
    this.root.add(shadowDecal);

    // Expanding wet crimson blood stain decal (shown only once fully dead)
    const bloodGeo = new THREE.PlaneGeometry(1.55, 1.55);
    bloodGeo.rotateX(-Math.PI / 2);
    this.bloodPoolMat = new THREE.MeshStandardMaterial({
      map: getSharedBloodPoolTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: 0.22,
      metalness: 0.08,
      emissive: new THREE.Color('#280204'),
      emissiveIntensity: 0.14,
    });
    this.bloodPoolMesh = new THREE.Mesh(bloodGeo, this.bloodPoolMat);
    this.bloodPoolMesh.position.set(0, 0.024, 0.18);
    this.bloodPoolMesh.rotation.y = Math.random() * Math.PI * 2;
    this.bloodPoolMesh.scale.setScalar(0.08);
    this.bloodPoolMesh.visible = false;
    this.root.add(this.bloodPoolMesh);

    // Find key bones (GLTFLoader sanitizes dots: UpperArm.L -> UpperArmL)
    const findBone = (...names: string[]): THREE.Object3D | null => {
      for (const n of names) {
        const obj = model.getObjectByName(n);
        if (obj) return obj;
      }
      return null;
    };

    this.abdomen = findBone('Abdomen');
    this.torso = findBone('Torso');
    this.chest = findBone('Chest', 'Torso', 'Abdomen');
    this.neck = findBone('Neck');
    this.head = findBone('Head');
    this.upperArmL = findBone('UpperArmL', 'UpperArm.L', 'UpperArm_L');
    this.upperArmR = findBone('UpperArmR', 'UpperArm.R', 'UpperArm_R');
    this.lowerArmL = findBone('LowerArmL', 'LowerArm.L', 'LowerArm_L');
    this.lowerArmR = findBone('LowerArmR', 'LowerArm.R', 'LowerArm_R');
    this.wristL = findBone('WristL', 'Wrist.L', 'Wrist_L');
    this.wristR = findBone('WristR', 'Wrist.R', 'Wrist_R');

    // Capture exact bind-pose world orientations relative to model root (facing +Z, +Y up)
    this.root.updateMatrixWorld(true);
    const registerRest = (key: string, bone: THREE.Object3D | null) => {
      if (!bone) return;
      const rw = bone.getWorldQuaternion(new THREE.Quaternion());
      this.boneRests.set(key, {
        bone,
        restQuat: bone.quaternion.clone(),
        restWorldQuat: rw,
        restWorldQuatInv: rw.clone().invert(),
      });
    };
    registerRest('abdomen', this.abdomen);
    registerRest('torso', this.torso);
    registerRest('chest', this.chest);
    registerRest('neck', this.neck);
    registerRest('head', this.head);
    registerRest('upperArmL', this.upperArmL);
    registerRest('upperArmR', this.upperArmR);
    registerRest('lowerArmL', this.lowerArmL);
    registerRest('lowerArmR', this.lowerArmR);
    registerRest('wristL', this.wristL);
    registerRest('wristR', this.wristR);

    // Attach rich variant-specific 3D headgear, badges, brass buttons & frayed scarf
    this.attachSignatureProps(variant, scale);

    // Bind real retargeted Quaternius UAL2/UAL1 zombie mocap clips when available
    this.mixer = new THREE.AnimationMixer(model);

    if (retargetSource && retargetSource.clips.length > 0) {
      const mocapDefs: Array<[string, string, boolean]> = [
        ['idle', 'Zombie_Idle_Loop', true],
        ['walk', 'Zombie_Walk_Fwd_Loop', true],
        ['attack', 'Zombie_Scratch', true],
        ['knockback', 'Hit_Knockback', false],
        ['standup', 'LayToIdle', false],
        ['hit', 'Hit_Chest', false],
        ['hit2', 'Hit_Head', false],
        ['death', 'Death01', false],
      ];

      let retargetedCount = 0;
      for (const [key, clipName, loop] of mocapDefs) {
        const srcClip = retargetSource.clips.find((c) => c.name === clipName);
        if (!srcClip) continue;
        const retargeted = retargetUalClipToZombie(srcClip, retargetSource.scene, model, {
          isDeath: key === 'death',
          isKnockdown: key === 'knockback',
          isStandUp: key === 'standup',
        });
        if (!retargeted) continue;
        const action = this.mixer.clipAction(retargeted.clip);
        if (loop) {
          action.setLoop(THREE.LoopRepeat, Infinity);
        } else {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = key === 'death' || key === 'knockback' || key === 'standup';
        }
        if (key === 'death') {
          this.deathDuration = Math.max(0.2, retargeted.clip.duration);
          this.deathFinalPose = retargeted.finalPose;
        } else if (key === 'knockback') {
          this.knockdownDuration = Math.max(0.2, retargeted.clip.duration);
          this.knockdownFinalPose = retargeted.finalPose;
        } else if (key === 'standup') {
          this.standupDuration = Math.max(0.2, retargeted.clip.duration);
        }
        this.actions.set(key, action);
        retargetedCount++;
      }
      this.hasMocap = retargetedCount >= 3;
    }

    // Fallback to native clips for any missing action slot
    const findClip = (suffix: string) =>
      sourceClips.find((c) => c.name === suffix || c.name.endsWith(`|${suffix}`));

    const clipDefs: Array<[string, string, boolean]> = [
      ['idle', 'Idle', true],
      ['walk', 'Walk', true],
      ['attack', 'Punch_Right', true],
      ['attack2', 'Punch_Left', true],
      ['hit', 'HitRecieve', false],
      ['hit2', 'HitRecieve_2', false],
      ['knockback', 'HitRecieve_2', false],
      ['death', 'Death', false],
    ];

    for (const [key, suffix, loop] of clipDefs) {
      if (this.actions.has(key)) continue;
      const clip = findClip(suffix);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      if (loop) {
        action.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = key === 'death';
      }
      this.actions.set(key, action);
    }

    this.playClip('idle', 0.01);
    this.mixer.update(Math.random() * 1.3);
  }

  /**
   * Attaches high-contrast signature Bariloche 3D accessories:
   *  - 'staff': Crooked burgundy & gleaming gold pillbox cap with crest + dangling chinstrap,
   *    embossed brass HOTEL NAHUEL HUAPI chest nameplate, and twin rows of 3D brass uniform buttons
   *  - 'guest': Chunky ribbed knit pom-pom beanie, cracked iridescent reflective ski goggles
   *    with wrap-around strap, and frayed alpine wool scarf with swaying tattered tail
   */
  private attachSignatureProps(variant: 'staff' | 'guest', modelScale: number): void {
    if (!this.head) return;
    this.root.updateMatrixWorld(true);
    const headWorldScale = new THREE.Vector3();
    this.head.getWorldScale(headWorldScale);
    const invS = 1 / Math.max(0.001, headWorldScale.y);

    const holder = new THREE.Group();
    holder.scale.setScalar(invS);
    const shared = getSharedZombieTextures(variant);

    if (variant === 'staff') {
      const capWool = shared.staffCapWool!;
      const capMat = new THREE.MeshStandardMaterial({
        map: capWool.map,
        bumpMap: capWool.bumpMap,
        bumpScale: 0.008,
        roughnessMap: capWool.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        emissive: new THREE.Color('#28080e'),
        emissiveIntensity: 0.25,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#efd060',
        emissive: new THREE.Color('#4a370a'),
        emissiveIntensity: 0.24,
        roughness: 0.28,
        metalness: 0.82,
      });

      // Crooked burgundy & bold gold Alpine Hotel Bellhop pillbox cap
      const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.099, 0.082, 20), capMat);
      const capLowerTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.020, 20), goldMat);
      capLowerTrim.position.y = -0.028;
      const capTopTrim = new THREE.Mesh(new THREE.TorusGeometry(0.091, 0.0085, 8, 20), goldMat);
      capTopTrim.rotation.x = Math.PI * 0.5;
      capTopTrim.position.y = 0.040;

      // Front gold hotel crest medallion
      const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 12), goldMat);
      crest.rotation.x = Math.PI * 0.5;
      crest.position.set(0, 0.004, 0.097);

      // Loose gold braided chinstrap hanging slightly crooked across the front rim
      const chinStrap = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.0045, 6, 16, Math.PI * 0.85), goldMat);
      chinStrap.position.set(0, -0.036, 0.018);
      chinStrap.rotation.set(0.32, -Math.PI * 0.42, 0.14);

      holder.add(capBody, capLowerTrim, capTopTrim, crest, chinStrap);
      holder.position.set(0.012 * invS, 0.202 * invS, -0.008 * invS);
      holder.rotation.set(-0.14, 0.10, -0.24);
      holder.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          this.meshes.push(o);
        }
      });
      this.head.add(holder);

      // Embossed brass HOTEL NAHUEL HUAPI nameplate + twin 3D brass button rows on Chest
      const chestAnchor = this.chest || this.torso;
      if (chestAnchor) {
        const cScale = new THREE.Vector3();
        chestAnchor.getWorldScale(cScale);
        const cInv = 1 / Math.max(0.001, cScale.y);
        const chestGroup = new THREE.Group();
        chestGroup.scale.setScalar(cInv);

        const badgeMat = new THREE.MeshStandardMaterial({
          map: shared.staffBadgeTex!,
          roughness: 0.34,
          metalness: 0.72,
          emissive: new THREE.Color('#3a2a08'),
          emissiveIntensity: 0.18,
        });
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.028, 0.010), badgeMat);
        badge.position.set(0.070, 0.088, 0.132);
        chestGroup.add(badge);

        // Twin vertical rows of 3D gleaming brass bellhop buttons
        const btnGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 10);
        btnGeo.rotateX(Math.PI * 0.5);
        for (let r = 0; r < 3; r++) {
          const by = 0.068 - r * 0.056;
          for (const bx of [-0.044, 0.044]) {
            const btn = new THREE.Mesh(btnGeo, goldMat);
            btn.position.set(bx, by, 0.134);
            chestGroup.add(btn);
          }
        }

        // Torn gold shoulder epaulette tabs
        for (const side of [-1, 1]) {
          const ep = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.010, 0.034), goldMat);
          ep.position.set(side * 0.145, 0.138, 0.005);
          ep.rotation.z = -side * 0.22;
          chestGroup.add(ep);
        }

        chestGroup.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            this.meshes.push(o);
          }
        });
        chestAnchor.add(chestGroup);
      }
    } else {
      // Winter Ski Tourist: high-contrast chunky knit pom-pom beanie + cracked reflective ski goggles + frayed scarf
      const beaniePbr = shared.beaniePbr!;
      const cuffPbr = shared.cuffPbr!;
      const beanieMat = new THREE.MeshStandardMaterial({
        map: beaniePbr.map,
        bumpMap: beaniePbr.bumpMap,
        bumpScale: 0.012,
        roughnessMap: beaniePbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      });
      const cuffMat = new THREE.MeshStandardMaterial({
        map: cuffPbr.map,
        bumpMap: cuffPbr.bumpMap,
        bumpScale: 0.014,
        roughnessMap: cuffPbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.02,
      });

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.114, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        beanieMat
      );
      dome.position.y = 0.008;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.110, 0.022, 10, 20), cuffMat);
      cuff.rotation.x = Math.PI * 0.5;
      cuff.position.y = 0.012;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), beanieMat);
      pom.position.set(0.012, 0.132, -0.014);

      // Elastic wrap-around goggle strap + molded frame + cracked iridescent reflective lens
      const strapMat = new THREE.MeshStandardMaterial({
        color: '#20242a',
        roughness: 0.82,
        metalness: 0.08,
      });
      const lensTex = shared.goggleLensTex!;
      const lensMat = new THREE.MeshStandardMaterial({
        map: lensTex.map,
        bumpMap: lensTex.bumpMap,
        bumpScale: 0.012,
        emissive: new THREE.Color('#205468'),
        emissiveMap: lensTex.map,
        emissiveIntensity: 0.36,
        roughness: 0.14,
        metalness: 0.78,
      });

      const goggleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.028, 20, 1, true), strapMat);
      goggleBand.position.set(0, 0.026, -0.002);
      goggleBand.rotation.z = 0.07;

      const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.150, 0.052, 0.042), strapMat);
      goggleFrame.position.set(0, 0.026, 0.104);
      goggleFrame.rotation.z = 0.07;

      const goggleLens = new THREE.Mesh(new THREE.BoxGeometry(0.134, 0.038, 0.016), lensMat);
      goggleLens.position.set(0, 0.026, 0.123);
      goggleLens.rotation.z = 0.07;

      holder.add(dome, cuff, pom, goggleBand, goggleFrame, goggleLens);
      holder.position.set(0, 0.145 * invS, -0.006 * invS);
      holder.rotation.set(-0.08, 0, 0.06);
      holder.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          this.meshes.push(o);
        }
      });
      this.head.add(holder);

      // Frayed alpine wool scarf wrapped around Neck with swaying tattered hanging tail
      const neckAnchor = this.neck || this.chest || this.torso;
      if (neckAnchor) {
        const nScale = new THREE.Vector3();
        neckAnchor.getWorldScale(nScale);
        const nInv = 1 / Math.max(0.001, nScale.y);

        const scarfPbr = shared.scarfPbr!;
        const scarfMat = new THREE.MeshStandardMaterial({
          map: scarfPbr.map,
          bumpMap: scarfPbr.bumpMap,
          bumpScale: 0.014,
          roughnessMap: scarfPbr.roughnessMap,
          roughness: 1.0,
          metalness: 0.02,
        });

        const scarfGroup = new THREE.Group();
        scarfGroup.scale.setScalar(nInv);

        const collarLoop = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.030, 10, 18), scarfMat);
        collarLoop.rotation.x = Math.PI * 0.5;
        collarLoop.rotation.y = 0.12;
        collarLoop.position.set(0, 0.018, 0.008);
        scarfGroup.add(collarLoop);

        // Loose hanging tattered tail over left chest that sways during shambling
        const tailPivot = new THREE.Group();
        tailPivot.position.set(0.056, 0.008, 0.092);
        const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.21, 0.016), scarfMat);
        tailMesh.position.set(0, -0.105, 0.014);
        tailMesh.rotation.x = -0.12;
        tailMesh.rotation.z = -0.08;
        tailPivot.add(tailMesh);
        scarfGroup.add(tailPivot);
        this.scarfTail = tailPivot;

        scarfGroup.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            this.meshes.push(o);
          }
        });
        neckAnchor.add(scarfGroup);
      }
    }
    void modelScale;
  }

  private playClip(key: string, fade = 0.2): void {
    if (this.activeClip === key) return;
    const prev = this.actions.get(this.activeClip);
    const next = this.actions.get(key);
    if (!next) return;
    next.reset().setEffectiveWeight(1.0).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    }
    this.activeClip = key;
  }

  /**
   * Adds a character-root-space Euler rotation delta (rx=pitch forward/back around +X,
   * ry=yaw around +Y, rz=roll around +Z) on top of the bone's CURRENT animated pose.
   * Works accurately regardless of the bone's bind-pose local axis orientation.
   */
  private addCharDelta(key: string, rx: number, ry: number, rz: number, weight = 1.0): void {
    if (weight <= 0.001) return;
    const info = this.boneRests.get(key);
    if (!info || !info.bone.parent) return;

    _zEuler.set(rx * weight, ry * weight, rz * weight, 'YXZ');
    _zQuatA.setFromEuler(_zEuler);

    info.bone.getWorldQuaternion(_zCurrW);
    info.bone.parent.getWorldQuaternion(_zParentW);
    _zParentWInv.copy(_zParentW).invert();

    this.root.getWorldQuaternion(_zQuatB);
    _zQuatC.copy(_zQuatB).multiply(_zQuatA).multiply(_zQuatB.clone().invert());
    _zCurrW.premultiply(_zQuatC);

    info.bone.quaternion.copy(_zParentWInv.multiply(_zCurrW)).normalize();
    info.bone.updateMatrixWorld(true);
  }

  /**
   * Blends a bone's current animated orientation toward a character-space Euler pose
   * relative to the zombie's bind pose (ideal for clean two-handed grab clinches & arms).
   */
  private blendCharPose(key: string, rx: number, ry: number, rz: number, weight: number): void {
    if (weight <= 0.001) return;
    const info = this.boneRests.get(key);
    if (!info || !info.bone.parent) return;

    _zEuler.set(rx, ry, rz, 'YXZ');
    _zQuatA.setFromEuler(_zEuler);

    this.root.getWorldQuaternion(_zQuatB);
    const targetCharW = _zQuatC.copy(_zQuatA).multiply(info.restWorldQuat);
    const targetWorldW = targetCharW.premultiply(_zQuatB);

    info.bone.parent.getWorldQuaternion(_zParentW);
    _zParentWInv.copy(_zParentW).invert();
    const targetLocal = _zParentWInv.multiply(targetWorldW).normalize();

    if (weight >= 0.999) {
      info.bone.quaternion.copy(targetLocal);
    } else {
      info.bone.quaternion.slerp(targetLocal, weight);
    }
    info.bone.updateMatrixWorld(true);
  }

  reset(): void {
    this.deadPlayed = false;
    this.deathFrozen = false;
    this.deathSettledOnFloor = false;
    this.staggerPlayed = false;
    this.knockdownPhase = 'none';
    this.knockdownPhaseTimer = 0;
    this.transitionFromPose = null;
    this.transitionTimer = 0;
    this.grabBlend = 0;
    this.reachBlend = 0;
    this.hitRecoil = 0;
    this.prevHitFlash = 0;
    this.deathTimer = 0;
    this.bloodPoolTimer = 0;
    this.bloodPoolActive = false;
    this.bloodPoolMesh.visible = false;
    this.bloodPoolMesh.scale.setScalar(0.08);
    this.bloodPoolMat.opacity = 0;
    this.mixer.stopAllAction();
    this.activeClip = '';
    this.playClip('idle', 0.01);
    for (const mat of this.eyeMaterials) {
      mat.emissive.set('#efe682');
      mat.emissiveIntensity = 1.65;
    }
    this.mixer.update(0.016);
  }

  private captureCurrentPose(): BonePoseSnapshot | null {
    const template = this.deathFinalPose ?? this.knockdownFinalPose;
    if (!template) return null;
    return template.map((entry) => ({
      bone: entry.bone,
      pos: entry.pos ? entry.bone.position.clone() : undefined,
      quat: entry.bone.quaternion.clone(),
    }));
  }

  private startPoseTransition(durationSec: number): void {
    const snap = this.captureCurrentPose();
    if (!snap) return;
    this.transitionFromPose = snap;
    this.transitionTimer = 0;
    this.transitionDuration = Math.max(0.04, durationSec);
  }

  private applyTransitionBlend(dt: number): void {
    if (!this.transitionFromPose) return;
    this.transitionTimer += dt;
    const raw = THREE.MathUtils.clamp(this.transitionTimer / this.transitionDuration, 0, 1);
    if (raw >= 1) {
      this.transitionFromPose = null;
      return;
    }
    // Smooth cubic ease-out so the blend settles naturally with zero snap
    const keepFrom = Math.pow(1 - raw, 2.2);
    for (const entry of this.transitionFromPose) {
      if (entry.pos) {
        entry.bone.position.lerp(entry.pos, keepFrom);
      }
      entry.bone.quaternion.slerp(entry.quat, keepFrom);
    }
    this.root.updateMatrixWorld(true);
  }

  private applyPoseSnapshot(snap: BonePoseSnapshot | null): void {
    if (!snap) return;
    for (const entry of snap) {
      if (entry.pos) {
        entry.bone.position.copy(entry.pos);
      }
      entry.bone.quaternion.copy(entry.quat);
    }
    this.root.updateMatrixWorld(true);
  }

  /**
   * Triggers a full critical-hit knockdown -> extended floor hold -> LayToIdle stand-up sequence.
   * Regular body hits and shoves should NOT call this; they play in-place Hit_Chest/Hit_Head stagger.
   */
  triggerKnockdown(): void {
    if (this.deadPlayed) return;
    if (this.knockdownPhase === 'knockdown' || this.knockdownPhase === 'down_hold') {
      // Refresh extended floor hold if crit while already down
      if (this.knockdownPhase === 'down_hold') {
        this.knockdownPhaseTimer = 0;
      }
      return;
    }
    this.startPoseTransition(0.16);
    this.knockdownPhase = 'knockdown';
    this.knockdownPhaseTimer = 0;
    this.staggerPlayed = false;
    this.hitRecoil = 1.0;
    this.mixer.stopAllAction();
    const kbAct = this.actions.get('knockback');
    if (kbAct) {
      kbAct.reset();
      kbAct.setLoop(THREE.LoopOnce, 1);
      kbAct.clampWhenFinished = true;
      kbAct.setEffectiveWeight(1.0);
      kbAct.setEffectiveTimeScale(1.0);
      kbAct.play();
      this.activeClip = 'knockback';
    }
  }

  /** Returns true while the zombie is falling from a crit, lying on the floor, or standing back up. */
  isIncapacitated(): boolean {
    return this.knockdownPhase !== 'none';
  }

  private updateBloodPool(dt: number): void {
    if (!this.bloodPoolActive) return;
    this.bloodPoolTimer += dt;
    const p = THREE.MathUtils.clamp(this.bloodPoolTimer / 2.8, 0, 1);
    const eased = 1 - Math.pow(1 - p, 2.6);
    this.bloodPoolMesh.visible = true;
    this.bloodPoolMesh.scale.setScalar(THREE.MathUtils.lerp(0.10, 1.48, eased));
    this.bloodPoolMat.opacity = THREE.MathUtils.lerp(0.0, 0.92, Math.min(1, p * 1.45));
  }

  setHitFlash(intensity: number): void {
    if (intensity > 0.3 && this.prevHitFlash <= 0.1) {
      this.hitRecoil = 1.0;
    }
    this.prevHitFlash = intensity;

    for (const m of this.meshes) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        if (this.eyeMaterials.includes(mat)) continue;
        if (intensity > 0.01) {
          mat.emissive.setHex(0x991b1b);
          mat.emissiveIntensity = intensity;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }
  }

  update(input: ZombieAnimInput): void {
    const dt = Math.max(0, input.dt);

    if (this.hitRecoil > 0) {
      this.hitRecoil = Math.max(0, this.hitRecoil - dt * 3.6);
    }

    // ------------------------------------------------------------------
    // 0. DEATH: Smoothly transition from current live pose into Death01
    //    (or stay on the floor if killed while already knocked down!),
    //    then stop mixer & hold the exact lying-flat finalPose permanently.
    //    Also animate the expanding blood pool decal once fully dead.
    // ------------------------------------------------------------------
    if (!input.alive) {
      if (!this.deadPlayed) {
        this.deadPlayed = true;
        this.deathFrozen = false;
        this.deathTimer = 0;
        this.bloodPoolActive = false;
        this.bloodPoolTimer = 0;

        // If already lying flat from a critical knockdown, stay on the floor instead of standing up!
        this.deathSettledOnFloor = this.knockdownPhase === 'down_hold';
        this.startPoseTransition(this.deathSettledOnFloor ? 0.35 : 0.22);
        this.knockdownPhase = 'none';
        this.knockdownPhaseTimer = 0;
        this.mixer.stopAllAction();

        if (!this.deathSettledOnFloor) {
          const deathAct = this.actions.get('death');
          if (deathAct) {
            this.deathDuration = Math.max(0.2, deathAct.getClip().duration);
            deathAct.reset();
            deathAct.setLoop(THREE.LoopOnce, 1);
            deathAct.clampWhenFinished = true;
            deathAct.setEffectiveWeight(1.0);
            deathAct.setEffectiveTimeScale(1.0);
            deathAct.play();
          }
          this.activeClip = 'death';
        } else {
          this.activeClip = '';
          this.bloodPoolActive = true;
        }
      }

      if (this.deathFrozen) {
        // Keep corpse frozen flat on the floor while blood stain continues spreading
        this.updateBloodPool(dt);
        return;
      }

      this.deathTimer += dt;
      const eyeFade = Math.max(0.04, 1.4 * Math.exp(-this.deathTimer * 2.8));
      for (const mat of this.eyeMaterials) {
        mat.emissiveIntensity = eyeFade;
      }

      if (this.deathSettledOnFloor) {
        this.applyPoseSnapshot(this.deathFinalPose ?? this.knockdownFinalPose);
        this.applyTransitionBlend(dt);
        this.updateBloodPool(dt);
        if (!this.transitionFromPose) {
          for (const mat of this.eyeMaterials) {
            mat.emissiveIntensity = 0.04;
          }
          this.deathFrozen = true;
        }
        return;
      }

      if (this.deathTimer >= this.deathDuration * 0.85) {
        this.bloodPoolActive = true;
      }
      this.updateBloodPool(dt);

      const deathAct = this.actions.get('death');
      if (this.deathTimer >= this.deathDuration) {
        // Stop mixer completely so Three.js LoopOnce can never wrap/reset to standing!
        this.mixer.stopAllAction();
        this.activeClip = '';
        this.transitionFromPose = null;
        this.applyPoseSnapshot(this.deathFinalPose);
        for (const mat of this.eyeMaterials) {
          mat.emissiveIntensity = 0.04;
        }
        this.bloodPoolActive = true;
        this.deathFrozen = true;
        return;
      }

      if (deathAct) {
        // Scrub explicitly inside [0, duration - 0.002] to avoid end-of-clip wraparound
        deathAct.paused = false;
        deathAct.enabled = true;
        deathAct.time = Math.min(this.deathTimer, Math.max(0, this.deathDuration - 0.002));
        this.mixer.update(0);
      } else {
        this.mixer.update(dt);
      }
      this.applyTransitionBlend(dt);
      this.root.updateMatrixWorld(true);
      return;
    }

    if (this.deadPlayed) {
      this.reset();
    }

    // Trigger critical knockdown if requested by caller
    if (input.critKnockdown && this.knockdownPhase === 'none') {
      this.triggerKnockdown();
    }

    // ------------------------------------------------------------------
    // 0b. CRITICAL KNOCKDOWN -> EXTENDED FLOOR HOLD -> STAND UP (LayToIdle)
    // ------------------------------------------------------------------
    if (this.knockdownPhase !== 'none') {
      this.knockdownPhaseTimer += dt;

      if (this.knockdownPhase === 'knockdown') {
        const kbAct = this.actions.get('knockback');
        if (this.knockdownPhaseTimer >= this.knockdownDuration || !kbAct) {
          // Hold flat on the floor before standing back up
          this.mixer.stopAllAction();
          this.activeClip = '';
          this.transitionFromPose = null;
          this.applyPoseSnapshot(this.knockdownFinalPose);
          this.knockdownPhase = 'down_hold';
          this.knockdownPhaseTimer = 0;
          return;
        }
        kbAct.paused = false;
        kbAct.enabled = true;
        kbAct.time = Math.min(this.knockdownPhaseTimer, Math.max(0, this.knockdownDuration - 0.002));
        this.mixer.update(0);
        this.applyTransitionBlend(dt);
        this.root.updateMatrixWorld(true);
        return;
      }

      if (this.knockdownPhase === 'down_hold') {
        // Stay motionless on the floor longer before rising
        if (this.knockdownPhaseTimer >= this.downHoldDuration) {
          const suAct = this.actions.get('standup');
          if (suAct) {
            this.startPoseTransition(0.24);
            this.mixer.stopAllAction();
            suAct.reset();
            suAct.setLoop(THREE.LoopOnce, 1);
            suAct.clampWhenFinished = true;
            suAct.setEffectiveWeight(1.0);
            suAct.setEffectiveTimeScale(1.0);
            suAct.play();
            this.activeClip = 'standup';
            this.knockdownPhase = 'standup';
            this.knockdownPhaseTimer = 0;
            suAct.time = 0;
            this.mixer.update(0);
            this.applyTransitionBlend(0);
            this.root.updateMatrixWorld(true);
          } else {
            this.startPoseTransition(0.28);
            this.knockdownPhase = 'none';
            this.knockdownPhaseTimer = 0;
            this.playClip('idle', 0.28);
          }
        }
        return;
      }

      if (this.knockdownPhase === 'standup') {
        const suAct = this.actions.get('standup');
        if (!suAct || this.knockdownPhaseTimer >= this.standupDuration) {
          // Seamless snapshot blend out of LayToIdle into idle/walk (zero snap!)
          this.startPoseTransition(0.30);
          this.knockdownPhase = 'none';
          this.knockdownPhaseTimer = 0;
          this.mixer.stopAllAction();
          this.activeClip = '';
          this.playClip(input.moving ? 'walk' : 'idle', 0.28);
        } else {
          suAct.paused = false;
          suAct.enabled = true;
          suAct.time = Math.min(this.knockdownPhaseTimer, Math.max(0, this.standupDuration - 0.002));
          this.mixer.update(0);
          this.applyTransitionBlend(dt);
          this.root.updateMatrixWorld(true);
          return;
        }
      }
    }

    const isStaff = this.variant === 'staff';
    const kbAmt = THREE.MathUtils.clamp(input.knockbackAmt ?? 0, 0, 1);

    // Regular hit / shove: play in-place Hit_Chest / Hit_Head stagger ONLY (never Hit_Knockback!)
    if (input.staggering || kbAmt > 0.18) {
      if (!this.staggerPlayed) {
        this.staggerPlayed = true;
        this.hitRecoil = 1.0;
        this.hitToggle = !this.hitToggle;
        const hitKey = this.hitToggle && this.actions.has('hit2') ? 'hit2' : 'hit';
        this.playClip(hitKey, 0.12);
        const hAct = this.actions.get(hitKey);
        if (hAct) hAct.timeScale = isStaff ? 1.02 : 0.86;
      }
    } else {
      this.staggerPlayed = false;
      if (input.grabbing) {
        this.playClip('idle', 0.18);
        const idl = this.actions.get('idle');
        if (idl) idl.timeScale = 0.55;
      } else if (input.moving) {
        this.playClip('walk', 0.30);
        const wk = this.actions.get('walk');
        if (wk) wk.timeScale = isStaff ? 1.02 : 0.78;
      } else {
        this.playClip('idle', 0.34);
        const idl = this.actions.get('idle');
        if (idl) idl.timeScale = isStaff ? 0.85 : 0.72;
      }
    }

    this.mixer.update(dt);
    this.applyTransitionBlend(dt);
    this.root.updateMatrixWorld(true);

    // Eerie pulsing undead eyes (flare bright yellow during bite wind-up!)
    const bitePhase = THREE.MathUtils.clamp(input.grabBitePhase ?? 0, 0, 1);
    const eyePulse =
      1.48 +
      Math.sin(input.elapsedSec * 3.4 + input.seed * 2.3) * 0.22 +
      (input.grabbing ? 0.55 + bitePhase * 0.45 : 0);
    for (const mat of this.eyeMaterials) {
      mat.emissiveIntensity = eyePulse;
    }

    const t = input.elapsedSec;
    const strideFreq = isStaff ? 3.8 : 2.8;
    const sway = Math.sin(t * 2.1 + input.seed);
    const limpWave = input.moving ? Math.sin(t * strideFreq + input.seed) : sway * 0.35;
    const recoilAmt = Math.sin(this.hitRecoil * Math.PI * 0.5);

    this.grabBlend += ((input.grabbing ? 1 : 0) - this.grabBlend) * Math.min(1, dt * 11);
    const targetReach = input.grabbing ? 1.0 : input.moving ? 0.88 : 0.32;
    this.reachBlend += (targetReach - this.reachBlend) * Math.min(1, dt * 6.5);

    // ------------------------------------------------------------------
    // 1. REWORKED TWO-HANDED GRAB CLINCH & BITE-LUNGE (exact char-space!)
    // ------------------------------------------------------------------
    if (this.grabBlend > 0.02) {
      let bitePitch = 0;
      let torsoLunge = 0.22;
      if (bitePhase > 0.52 && bitePhase <= 0.78) {
        const w = (bitePhase - 0.52) / 0.26;
        bitePitch = -0.28 * Math.sin(w * Math.PI * 0.5);
        torsoLunge = 0.14;
      } else if (bitePhase > 0.78 && bitePhase <= 0.95) {
        const l = (bitePhase - 0.78) / 0.17;
        bitePitch = 0.42 * Math.sin(l * Math.PI * 0.5);
        torsoLunge = 0.36;
      } else if (bitePhase > 0.95) {
        const r = (bitePhase - 0.95) / 0.05;
        bitePitch = 0.42 * (1 - r);
        torsoLunge = 0.36 - 0.14 * r;
      }

      const tremble = Math.sin(t * 22.0 + input.seed) * 0.035;
      const g = this.grabBlend;

      this.blendCharPose('abdomen', torsoLunge * 0.4, tremble, tremble * 0.4, g);
      this.blendCharPose('torso', torsoLunge * 0.5, -tremble * 0.9, 0, g);
      this.blendCharPose('chest', torsoLunge * 0.4, tremble * 0.6, 0, g);
      this.blendCharPose('neck', bitePitch * 0.4 + 0.08, 0, (isStaff ? 0.06 : -0.06), g);
      this.blendCharPose('head', bitePitch * 0.72, Math.sin(t * 10) * 0.04, (isStaff ? 0.08 : -0.08), g);

      const armShake = Math.sin(t * 18.0) * 0.035;
      this.blendCharPose('upperArmL', -1.28 + armShake, -0.22, -0.12, g);
      this.blendCharPose('lowerArmL', -0.48 - armShake, -0.28, 0, g);
      this.blendCharPose('wristL', 0.32, 0, -0.12, g);

      this.blendCharPose('upperArmR', -1.32 - armShake, 0.22, 0.12, g);
      this.blendCharPose('lowerArmR', -0.48 + armShake, 0.28, 0, g);
      this.blendCharPose('wristR', 0.32, 0, 0.12, g);
    } else if (kbAmt > 0.15) {
      // ------------------------------------------------------------------
      // 2. REWORKED PUSHBACK / SHOVE STUMBLE (arms thrown wide, chest & head back!)
      // ------------------------------------------------------------------
      const w = Math.min(1, kbAmt * 1.25);
      this.addCharDelta('torso', -0.28, 0, limpWave * 0.08, w);
      this.addCharDelta('chest', -0.22, 0, 0, w);
      this.addCharDelta('head', -0.32, 0, (isStaff ? 0.12 : -0.12), w);
      this.addCharDelta('upperArmL', -0.78, 0.28, 0.36, w);
      this.addCharDelta('upperArmR', -0.74, -0.28, -0.36, w);
    } else {
      // ------------------------------------------------------------------
      // 3. LOCOMOTION / IDLE (let real UAL2 Zombie mocap drive head/neck/arms cleanly!)
      //    Only apply temporary bullet-hit recoil when actively shot.
      // ------------------------------------------------------------------
      if (!this.hasMocap) {
        const hunchScale = isStaff ? 1.0 : 1.12;
        this.blendCharPose('abdomen', 0.12 * hunchScale - recoilAmt * 0.16, 0, limpWave * 0.05, 0.72);
        this.blendCharPose('torso', 0.14 * hunchScale - recoilAmt * 0.22, limpWave * 0.05, sway * 0.04, 0.78);
        this.blendCharPose('chest', 0.10 * hunchScale - recoilAmt * 0.18, 0, (isStaff ? -0.05 : 0.05), 0.78);
        this.blendCharPose(
          'upperArmL',
          -1.08 * this.reachBlend + Math.sin(t * strideFreq + input.seed) * 0.10 + recoilAmt * 0.32,
          -0.08,
          0.08,
          0.88 * this.reachBlend
        );
        this.blendCharPose(
          'upperArmR',
          -1.16 * this.reachBlend + Math.cos(t * strideFreq + input.seed) * 0.10 + recoilAmt * 0.32,
          0.08,
          -0.08,
          0.88 * this.reachBlend
        );
        this.blendCharPose('lowerArmL', -0.28, 0, 0, 0.75 * this.reachBlend);
        this.blendCharPose('lowerArmR', -0.34, 0, 0, 0.75 * this.reachBlend);
      } else if (recoilAmt > 0.01) {
        // Temporary hit snap-back only (zero idle/walk head-spinning!)
        this.addCharDelta('torso', -0.18, 0, 0, recoilAmt);
        this.addCharDelta('chest', -0.20, 0, 0, recoilAmt);
        this.addCharDelta('head', -0.34, 0, 0, recoilAmt);
      }
    }

    // Secondary cloth sway on the tourist's frayed alpine scarf tail
    if (this.scarfTail) {
      this.scarfTail.rotation.x = -0.10 + Math.abs(limpWave) * 0.14 + recoilAmt * 0.24 + kbAmt * 0.30;
      this.scarfTail.rotation.z = -0.06 + limpWave * 0.14;
    }

    this.root.updateMatrixWorld(true);
  }
}
