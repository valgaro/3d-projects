import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type RAPIER_TYPE from '@dimforge/rapier3d-compat';
import {
  DIARY_PAGES,
  DOORS,
  ENEMY_SPAWNS,
  FLOOR_ZONES,
  LOBBY_FIREPLACE_POS,
  LOBBY_RADIO_POS,
  PICKUPS,
  ROOMS,
} from './hotelData';
import { ITEM_CATALOG } from './inventory';
import { ColdBreathSystem } from './coldBreath';
import { PlayerSkeletalRig } from './playerRig';
import { ZombieSkeletalRig } from './zombieRig';
import type { DiaryPageDef, EnemySpawnDef, ItemType, PickupDef, RoomId } from './types';

export interface CharacterRig {
  root: THREE.Group;
  pelvis: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  forearmL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  forearmR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  shinL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  shinR: THREE.Object3D | null;
  pistolGroup: THREE.Object3D | null;
  daggerGroup: THREE.Object3D | null;
  flashlightTip: THREE.Object3D | null;
  muzzleTip: THREE.Object3D | null;
  pelvisBaseY: number;
  meshes: THREE.Mesh[];
}

export interface EnemyEntity {
  def: EnemySpawnDef;
  rig: CharacterRig;
  skeletalRig?: ZombieSkeletalRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  state: 'idle' | 'chase' | 'grab' | 'stagger' | 'dead';
  staggerTimer: number;
  attackCooldown: number;
  groanTimer: number;
  hitFlashTimer: number;
  walkCycle: number;
  moveBlend: number;
  staggerBlend: number;
  grabBlend: number;
  deathProgress: number;
  deathDir: number;
}

export interface PickupEntity {
  def: PickupDef;
  group: THREE.Group;
  collected: boolean;
}

export interface DiaryPageEntity {
  def: DiaryPageDef;
  group: THREE.Group;
  glint: THREE.Mesh;
  ring: THREE.Mesh;
  collected: boolean;
}

export interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface PBRTextureSet {
  timber: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  carpet: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  stone: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
  ceiling: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
}

interface RoomLightProfile {
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  dirColor: number;
  dirIntensity: number;
  dirOffset: [number, number, number];
  sconceColor: number;
  sconceIntensity: number;
  sconceDistance: number;
  hearthLight?: { pos: [number, number, number]; color: number; baseIntensity: number; distance: number };
  flickerMode: 'steady' | 'generator' | 'dying_hearth';
}

const ROOM_LIGHT_PROFILES: Record<RoomId, RoomLightProfile> = {
  lobby: {
    fogColor: 0x060810,
    fogDensity: 0.044,
    hemiSky: 0x4c6e96,
    hemiGround: 0x261a12,
    hemiIntensity: 0.44,
    dirColor: 0x7cb2ea,
    dirIntensity: 0.56,
    dirOffset: [3.8, 7.6, -5.2],
    sconceColor: 0xff943d,
    sconceIntensity: 7.4,
    sconceDistance: 12.5,
    hearthLight: {
      pos: [LOBBY_FIREPLACE_POS[0] + 0.48, LOBBY_FIREPLACE_POS[1] + 0.48, LOBBY_FIREPLACE_POS[2]],
      color: 0xff6e1e,
      baseIntensity: 16.5,
      distance: 14.5,
    },
    flickerMode: 'steady',
  },
  west_corridor: {
    fogColor: 0x05070d,
    fogDensity: 0.052,
    hemiSky: 0x40628a,
    hemiGround: 0x1d1410,
    hemiIntensity: 0.36,
    dirColor: 0x6ca4de,
    dirIntensity: 0.48,
    dirOffset: [0.5, 6.8, -5.4],
    sconceColor: 0xff8d36,
    sconceIntensity: 7.2,
    sconceDistance: 12.0,
    flickerMode: 'steady',
  },
  dining_hall: {
    fogColor: 0x050811,
    fogDensity: 0.046,
    hemiSky: 0x486e9a,
    hemiGround: 0x1c1613,
    hemiIntensity: 0.41,
    dirColor: 0x7cb6f2,
    dirIntensity: 0.62,
    dirOffset: [-1.8, 7.4, -6.5],
    sconceColor: 0xff903a,
    sconceIntensity: 7.5,
    sconceDistance: 13.0,
    flickerMode: 'steady',
  },
  east_gallery: {
    fogColor: 0x05070e,
    fogDensity: 0.050,
    hemiSky: 0x3f6088,
    hemiGround: 0x1b1410,
    hemiIntensity: 0.37,
    dirColor: 0x70a6e0,
    dirIntensity: 0.50,
    dirOffset: [-2.8, 6.8, -5.2],
    sconceColor: 0xff9440,
    sconceIntensity: 7.2,
    sconceDistance: 12.5,
    flickerMode: 'generator',
  },
  study: {
    fogColor: 0x050912,
    fogDensity: 0.047,
    hemiSky: 0x46709e,
    hemiGround: 0x1b1411,
    hemiIntensity: 0.39,
    dirColor: 0x7ab4f0,
    dirIntensity: 0.58,
    dirOffset: [-2.4, 7.0, -5.8],
    sconceColor: 0xff923c,
    sconceIntensity: 7.4,
    sconceDistance: 12.0,
    hearthLight: {
      pos: [26.2, 0.55, -19.8],
      color: 0xff4e16,
      baseIntensity: 4.4,
      distance: 8.5,
    },
    flickerMode: 'dying_hearth',
  },
};

function createContactShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { uOpacity: { value: 0.60 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float alpha = (1.0 - smoothstep(0.15, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(0.02, 0.02, 0.04, alpha);
      }
    `,
  });
}

type WindowVariant = 'forest' | 'lake' | 'porch' | 'ridge';

function createBlizzardWindowMaterial(swayAmp = 0.014, mistStrength = 0.22): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: null },
      uHasMap: { value: 0 },
      uSwayAmp: { value: swayAmp },
      uMistStrength: { value: mistStrength },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalRight;
      varying vec3 vLocalUp;
      varying vec3 vLocalNormal;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vLocalRight = normalize((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        vLocalUp = normalize((modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        vLocalNormal = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uSwayAmp;
      uniform float uMistStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vLocalRight;
      varying vec3 vLocalUp;
      varying vec3 vLocalNormal;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float snowLayer(vec2 uv, float scale, float speedX, float speedY, float t) {
        vec2 p = uv * scale + vec2(t * speedX, t * speedY);
        vec2 id = floor(p);
        vec2 f = fract(p) - 0.5;
        float rnd = hash(id);
        vec2 offs = vec2(rnd - 0.5, fract(rnd * 37.3) - 0.5) * 0.68;
        vec2 d = (f - offs) * vec2(1.65, 0.68);
        float flake = smoothstep(0.22, 0.03, length(d));
        return flake * step(0.40, rnd);
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime;

        // 3D camera-to-pane view ray projected into window tangent space (true perspective parallax!)
        vec3 viewDirW = normalize(vWorldPos - cameraPosition);
        float vz = max(0.26, abs(dot(viewDirW, vLocalNormal)));
        vec2 pDir = vec2(dot(viewDirW, vLocalRight), dot(viewDirW, vLocalUp)) / vz;
        pDir = clamp(pDir, vec2(-1.15), vec2(1.15));

        // Seamless periodic looping wind gust (8-second cycle: 2*pi/8)
        float loopW = t * 0.785398;
        float gustWave = sin(loopW) * 0.62 + sin(loopW * 2.0 + 0.9) * 0.28 + sin(loopW * 3.0) * 0.10;

        vec3 col;
        if (uHasMap > 0.5) {
          // Overscan zoom (0.76) gives generous room for view-ray parallax & sway with zero edge clipping
          vec2 baseUv = (uv - 0.5) * 0.76 + 0.5 + pDir * 0.092;

          // Organic wind sway anchored at the ground (scaled by uSwayAmp so rigid stone/timber stay solid!)
          float heightMask = smoothstep(0.05, 0.92, uv.y);
          float rippleAmp = uSwayAmp * 0.32;
          float branchRipple = sin(uv.y * 14.0 + loopW * 2.0) * rippleAmp + cos(uv.x * 9.0 - loopW * 2.0) * (rippleAmp * 0.65);
          baseUv.x += (gustWave * uSwayAmp + branchRipple) * heightMask;
          baseUv.y += sin(uv.x * 6.0 + loopW) * (uSwayAmp * 0.2) * heightMask;
          col = texture2D(uMap, clamp(baseUv, 0.002, 0.998)).rgb;

          // Subtle cold moonlit blizzard mist sweeping through the exterior scene
          float haze = noise(vec2(uv.x * 2.6 + pDir.x * 0.4 + t * 0.24, uv.y * 2.2 - t * 0.05));
          float valleyBand = smoothstep(0.10, 0.80, uv.y);
          col = mix(col, vec3(0.26, 0.38, 0.52), haze * uMistStrength * valleyBand);
        } else {
          // Procedural fallback before texture loads
          vec3 skyTop = vec3(0.04, 0.11, 0.22);
          vec3 skyLow = vec3(0.18, 0.38, 0.56);
          col = mix(skyLow, skyTop, smoothstep(0.0, 1.0, uv.y));
        }

        // Three parallax-shifted layers of slanting blizzard snow streaks across the exterior depth
        float sFar = snowLayer(uv + pDir * 0.05 + vec2(0.11, 0.53), 36.0, 1.8, 3.2, t);
        float sMid = snowLayer(uv + pDir * 0.12, 22.0, 3.2, 5.2, t);
        float sNear = snowLayer(uv + pDir * 0.21 + vec2(0.41, 0.23), 13.0, 5.0, 7.8, t);
        col += vec3(0.72, 0.86, 1.0) * (sFar * 0.28 + sMid * 0.44 + sNear * 0.52);

        // Crystalline frost rime creeping inward from glass borders & mullion edges
        vec2 edge = min(uv, 1.0 - uv);
        float borderDist = min(edge.x, edge.y);
        float frostNoise = noise(uv * 14.0) * 0.65 + noise(uv * 32.0) * 0.35;
        float frostMask = 1.0 - smoothstep(0.015, 0.16 + frostNoise * 0.11, borderDist);
        float centerFrost = smoothstep(0.62, 0.94, frostNoise) * 0.14;
        float totalFrost = clamp(frostMask * 0.68 + centerFrost, 0.0, 0.75);
        col = mix(col, vec3(0.56, 0.76, 0.94), totalFrost * 0.48);

        // Subtle icy glass Fresnel sheen at oblique camera angles so panes feel like real recessed glass
        float fresnel = pow(1.0 - clamp(vz, 0.0, 1.0), 3.0);
        col = mix(col, vec3(0.42, 0.56, 0.72), fresnel * 0.26);

        // Gentle moonlight cloud luminance pulse matching the wind gusts
        float gustLum = 0.96 + 0.09 * gustWave + 0.04 * sin(loopW * 4.0);
        gl_FragColor = vec4(col * gustLum * 1.18, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createLightShaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0x5da4e8) },
      uOpacity: { value: 0.13 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float horiz = smoothstep(0.0, 0.28, vUv.x) * (1.0 - smoothstep(0.72, 1.0, vUv.x));
        float vert = smoothstep(0.0, 0.15, vUv.y) * pow(vUv.y, 1.35);
        float alpha = horiz * vert * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function createDustMotesSystem(): {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
} {
  const count = 240;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    // Normalized [-0.5..0.5] room coords scaled by uRoomSize + uRoomCenter in shader
    positions[i * 3] = Math.random() - 0.5;
    positions[i * 3 + 1] = 0.08 + Math.random() * 0.84;
    positions[i * 3 + 2] = Math.random() - 0.5;

    seeds[i * 3] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.4 + Math.random() * 0.9;
    seeds[i * 3 + 2] = 0.6 + Math.random() * 1.1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRoomCenter: { value: new THREE.Vector3(0, 0, 0) },
      uRoomSize: { value: new THREE.Vector3(13, 4.0, 11) },
      uFlashPos: { value: new THREE.Vector3(0, 1.3, 3) },
      uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
      uHearthPos: { value: new THREE.Vector3(LOBBY_FIREPLACE_POS[0] + 0.5, 1.0, LOBBY_FIREPLACE_POS[2]) },
      uHearthStrength: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uRoomCenter;
      uniform vec3 uRoomSize;
      uniform vec3 uFlashPos;
      uniform vec3 uFlashDir;
      uniform vec3 uHearthPos;
      uniform float uHearthStrength;

      varying float vFlashLit;
      varying float vHearthLit;
      varying float vAlpha;

      void main() {
        float phase = aSeed.x;
        float speed = aSeed.y;
        float sizeMul = aSeed.z;

        // Gentle Patagonian cold air drift inside room volume
        vec3 normPos = position;
        normPos.x += sin(uTime * 0.28 * speed + phase) * 0.045;
        normPos.y = fract(normPos.y + uTime * 0.012 * speed + sin(phase) * 0.05) * 0.86 + 0.07;
        normPos.z += cos(uTime * 0.24 * speed + phase * 1.3) * 0.045;

        vec3 worldPos = vec3(
          uRoomCenter.x + normPos.x * uRoomSize.x,
          normPos.y * uRoomSize.y,
          uRoomCenter.z + normPos.z * uRoomSize.z
        );

        // Flashlight volumetric cone illumination
        vec3 toMote = worldPos - uFlashPos;
        float fDist = length(toMote);
        vec3 fDir = toMote / max(fDist, 0.001);
        float cone = smoothstep(0.68, 0.94, dot(fDir, uFlashDir));
        float fAtten = 1.0 / (1.0 + fDist * fDist * 0.10);
        vFlashLit = clamp(cone * fAtten * 2.2, 0.0, 1.0);

        // Warm fireplace draft illumination
        float hDist = length(worldPos - uHearthPos);
        vHearthLit = clamp((1.0 / (1.0 + hDist * hDist * 0.16)) * uHearthStrength, 0.0, 1.0);

        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        float camDist = max(-mvPos.z, 0.5);
        float nearFade = smoothstep(0.7, 1.8, camDist);
        float farFade = 1.0 - smoothstep(10.0, 18.0, camDist);
        float twinkle = 0.68 + 0.32 * sin(uTime * 2.4 * speed + phase * 3.0);

        vAlpha = nearFade * farFade * twinkle * (0.14 + vFlashLit * 0.72 + vHearthLit * 0.42);
        gl_PointSize = clamp((16.0 * sizeMul) / camDist, 1.8, 7.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying float vFlashLit;
      varying float vHearthLit;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float soft = 1.0 - smoothstep(0.1, 1.0, d);
        float alpha = soft * soft * vAlpha;
        if (alpha < 0.006) discard;

        vec3 coldAir = vec3(0.55, 0.76, 0.98);
        vec3 flashCol = vec3(1.0, 0.95, 0.82);
        vec3 hearthCol = vec3(1.0, 0.62, 0.25);

        vec3 col = mix(coldAir, flashCol, vFlashLit * 0.85);
        col = mix(col, hearthCol, vHearthLit * 0.70);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.58));
      }
    `,
  });

  const points = new THREE.Points(geo, material);
  points.name = 'VolumetricDustMotes';
  points.frustumCulled = false;
  points.renderOrder = 3;
  return { points, material };
}

function createDiaryPaperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e7dcc2';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#b9a57c';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 154);
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(16, 18, 68, 5);
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(16, 28, 96, 2);
    ctx.fillStyle = '#5c4b37';
    for (let y = 40; y < 142; y += 11) {
      const len = 62 + ((y * 17) % 34);
      ctx.fillRect(16, y, len, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPatagonianPaintingTexture(variant: 'tronador' | 'catedral_cracked' | 'founders'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 176;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);

  if (variant === 'founders') {
    // Stern vintage sepia-oil portrait of Hotel Nahuel Huapi's 1938 founders
    const bg = ctx.createRadialGradient(128, 72, 14, 128, 88, 148);
    bg.addColorStop(0, '#4a3826');
    bg.addColorStop(0.6, '#261a12');
    bg.addColorStop(1, '#120c08');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 176);

    // Two formal 1930s silhouettes (Founder in dark wool coat & companion)
    const drawFigure = (cx: number, headY: number, scale: number) => {
      // Shoulders & lapel coat
      ctx.fillStyle = '#18120e';
      ctx.beginPath();
      ctx.ellipse(cx, headY + 62 * scale, 34 * scale, 46 * scale, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      // White shirt collar & tie
      ctx.fillStyle = '#c8baa0';
      ctx.beginPath();
      ctx.moveTo(cx - 10 * scale, headY + 26 * scale);
      ctx.lineTo(cx + 10 * scale, headY + 26 * scale);
      ctx.lineTo(cx, headY + 52 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3c1b16';
      ctx.fillRect(cx - 2.5 * scale, headY + 28 * scale, 5 * scale, 22 * scale);
      // Warm sepia painterly face
      const fGrad = ctx.createRadialGradient(cx - 4, headY - 4, 3, cx, headY, 20 * scale);
      fGrad.addColorStop(0, '#c6a581');
      fGrad.addColorStop(0.7, '#8d6d4d');
      fGrad.addColorStop(1, '#4c3624');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.ellipse(cx, headY, 15 * scale, 19 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hair & shadowed brow/eyes
      ctx.fillStyle = '#241a12';
      ctx.beginPath();
      ctx.ellipse(cx, headY - 12 * scale, 16 * scale, 9 * scale, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e150e';
      ctx.fillRect(cx - 8 * scale, headY - 3 * scale, 5 * scale, 2.5 * scale);
      ctx.fillRect(cx + 3 * scale, headY - 3 * scale, 5 * scale, 2.5 * scale);
      ctx.fillRect(cx - 6 * scale, headY + 7 * scale, 12 * scale, 2.2 * scale);
    };

    drawFigure(96, 66, 1.05);
    drawFigure(162, 74, 0.94);

    // Vintage brass plaque caption at bottom
    ctx.fillStyle = '#b48d4a';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('FUNDADORES · 1938', 128, 162);
  } else {
    // Rich painterly oil landscape of Bariloche: Cerro Tronador / Cerro Catedral & Lake Nahuel Huapi
    const sky = ctx.createLinearGradient(0, 0, 0, 108);
    if (variant === 'tronador') {
      sky.addColorStop(0, '#121d2e');
      sky.addColorStop(0.45, '#2b4057');
      sky.addColorStop(0.78, '#6e5c52');
      sky.addColorStop(1, '#9b7b5d');
    } else {
      sky.addColorStop(0, '#18283b');
      sky.addColorStop(0.55, '#3b5870');
      sky.addColorStop(1, '#7e9098');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 176);

    // Soft atmospheric clouds
    ctx.fillStyle = 'rgba(215, 224, 232, 0.14)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(30 + i * 44, 34 + (i % 2) * 14, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant hazy Andean ridge
    ctx.fillStyle = '#2c3d4f';
    ctx.beginPath();
    ctx.moveTo(0, 104);
    ctx.lineTo(38, 62);
    ctx.lineTo(74, 82);
    ctx.lineTo(126, 38);
    ctx.lineTo(176, 76);
    ctx.lineTo(220, 48);
    ctx.lineTo(256, 86);
    ctx.lineTo(256, 120);
    ctx.lineTo(0, 120);
    ctx.closePath();
    ctx.fill();

    // Primary jagged peaks with shadowed west face & snowlit east face
    const drawPeak = (px: number, py: number, baseL: number, baseR: number, baseY: number) => {
      // Shadow side
      ctx.fillStyle = '#1f2b38';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(baseL, baseY);
      ctx.lineTo(px + 6, baseY);
      ctx.closePath();
      ctx.fill();
      // Lit rock side
      ctx.fillStyle = '#405161';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 6, baseY);
      ctx.lineTo(baseR, baseY);
      ctx.closePath();
      ctx.fill();
      // Glacial snow cap streaks
      ctx.fillStyle = '#cfd8e0';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 18, py + 24);
      ctx.lineTo(px + 6, py + 20);
      ctx.lineTo(px - 2, py + 30);
      ctx.lineTo(px - 10, py + 18);
      ctx.closePath();
      ctx.fill();
    };
    drawPeak(68, 44, 4, 134, 114);
    drawPeak(164, 32, 96, 236, 114);
    drawPeak(226, 52, 178, 256, 114);

    // Lake Nahuel Huapi reflective deep alpine water
    const lake = ctx.createLinearGradient(0, 110, 0, 176);
    lake.addColorStop(0, '#2a3d4e');
    lake.addColorStop(0.5, '#192938');
    lake.addColorStop(1, '#0e1720');
    ctx.fillStyle = lake;
    ctx.fillRect(0, 110, 256, 66);

    // Water shimmer reflection lines
    ctx.fillStyle = 'rgba(190, 206, 218, 0.16)';
    for (let y = 114; y < 168; y += 6) {
      ctx.fillRect(46 + ((y * 19) % 70), y, 52 + ((y * 7) % 45), 2);
    }

    // Foreground Patagonian cypress pines framing left & right shores
    ctx.fillStyle = '#0e1713';
    for (let x = -4; x < 260; x += 14) {
      const edgeWeight = Math.abs((x - 128) / 128);
      if (edgeWeight < 0.48 && (x % 28 !== 0)) continue;
      const h = 18 + edgeWeight * 44 + ((x * 13) % 16);
      ctx.beginPath();
      ctx.moveTo(x, 176 - h);
      ctx.lineTo(x - 10, 176);
      ctx.lineTo(x + 10, 176);
      ctx.closePath();
      ctx.fill();
    }

    // Spider-webbed cracked glass overlay for West Corridor painting
    if (variant === 'catedral_cracked') {
      ctx.strokeStyle = 'rgba(220, 235, 245, 0.55)';
      ctx.lineWidth = 1.4;
      const cx = 148;
      const cy = 76;
      const rays = [0.2, 0.9, 1.7, 2.5, 3.4, 4.3, 5.2, 5.9];
      for (const ang of rays) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        const midX = cx + Math.cos(ang + 0.08) * 34;
        const midY = cy + Math.sin(ang + 0.08) * 34;
        const endX = cx + Math.cos(ang) * 95;
        const endY = cy + Math.sin(ang) * 95;
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
      for (const r of [16, 34, 58]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Aged oil varnish vignette & subtle canvas crosshatch
  const vig = ctx.createRadialGradient(128, 88, 52, 128, 88, 152);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(12,8,5,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 256, 176);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWovenPatagonianRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Rich deep Patagonian crimson wool base
    ctx.fillStyle = '#471817';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven textile cross-grain threads
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(98, 36, 30, 0.28)' : 'rgba(28, 10, 9, 0.25)';
      ctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 4) {
      ctx.fillStyle = 'rgba(18, 7, 7, 0.16)';
      ctx.fillRect(x, 0, 1.5, 512);
    }

    // Outer braided fringe border & ornate gold/ochre Andean stepped borders
    ctx.strokeStyle = '#9c7338';
    ctx.lineWidth = 14;
    ctx.strokeRect(20, 20, 472, 472);
    ctx.strokeStyle = '#2a1210';
    ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, 440, 440);
    ctx.strokeStyle = '#c49852';
    ctx.lineWidth = 5;
    ctx.strokeRect(52, 52, 408, 408);

    // Geometric Andean guard dots along border
    ctx.fillStyle = '#c89e58';
    for (let p = 68; p <= 444; p += 24) {
      ctx.fillRect(p - 3, 28, 6, 6);
      ctx.fillRect(p - 3, 478, 6, 6);
      ctx.fillRect(28, p - 3, 6, 6);
      ctx.fillRect(478, p - 3, 6, 6);
    }

    // Central stepped Patagonian diamond medallion
    ctx.strokeStyle = '#c49b56';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(256, 86);
    ctx.lineTo(426, 256);
    ctx.lineTo(256, 426);
    ctx.lineTo(86, 256);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#2d1413';
    ctx.beginPath();
    ctx.moveTo(256, 126);
    ctx.lineTo(386, 256);
    ctx.lineTo(256, 386);
    ctx.lineTo(126, 256);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#a37538';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner Andean star cross
    ctx.fillStyle = '#74281e';
    ctx.fillRect(216, 216, 80, 80);
    ctx.strokeStyle = '#d1a862';
    ctx.lineWidth = 3;
    ctx.strokeRect(224, 224, 64, 64);

    // Subtle foot-traffic wear & soot patina
    const wear = ctx.createRadialGradient(256, 256, 40, 256, 256, 290);
    wear.addColorStop(0, 'rgba(18, 12, 10, 0.14)');
    wear.addColorStop(0.65, 'rgba(0, 0, 0, 0.0)');
    wear.addColorStop(1, 'rgba(10, 6, 5, 0.44)');
    ctx.fillStyle = wear;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPuddleOrFrostTexture(kind: 'puddle' | 'frost'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const drawLobe = (cx: number, cy: number, rx: number, ry: number, rot: number, alpha: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      if (kind === 'puddle') {
        g.addColorStop(0, `rgba(18, 32, 46, ${alpha})`);
        g.addColorStop(0.7, `rgba(16, 28, 40, ${alpha * 0.8})`);
        g.addColorStop(1, 'rgba(12, 20, 30, 0)');
      } else {
        g.addColorStop(0, `rgba(195, 224, 248, ${alpha})`);
        g.addColorStop(0.55, `rgba(165, 205, 238, ${alpha * 0.65})`);
        g.addColorStop(1, 'rgba(140, 185, 225, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    if (kind === 'puddle') {
      drawLobe(64, 64, 46, 36, 0.3, 0.78);
      drawLobe(46, 54, 28, 22, -0.5, 0.68);
      drawLobe(84, 72, 26, 20, 0.7, 0.64);
      drawLobe(56, 86, 18, 14, 0.1, 0.55);
    } else {
      drawLobe(64, 64, 52, 40, 0.2, 0.42);
      drawLobe(40, 58, 32, 24, -0.6, 0.36);
      drawLobe(88, 68, 30, 22, 0.8, 0.34);
      // Crystalline ice veins
      ctx.strokeStyle = 'rgba(218, 238, 255, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(64, 64);
        ctx.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 34);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWallPlaqueTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#21150e';
    ctx.fillRect(0, 0, 256, 72);
    ctx.strokeStyle = '#c49b56';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 246, 62);
    ctx.fillStyle = '#e7cf98';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 128, 28);
    ctx.fillStyle = '#b48a46';
    ctx.font = '11px monospace';
    ctx.fillText(subtitle, 128, 52);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPickupMesh(itemType: ItemType, accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  if (itemType === 'ammo_9mm') {
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d32,
      emissive: accent,
      emissiveIntensity: 0.16,
      roughness: 0.62,
      metalness: 0.12,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xd9a13b,
      emissive: 0xb47818,
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.55,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.14), boxMat);
    box.castShadow = true;
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.226, 0.036, 0.146), stripeMat);
    band.position.y = 0.015;
    g.add(band);
    // Tiny brass 9mm cartridges sitting beside the box
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.28, metalness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), brassMat);
      shell.position.set(-0.04 + i * 0.04, 0.08, 0.02);
      g.add(shell);
    }
  } else if (itemType === 'dagger') {
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      emissive: accent,
      emissiveIntensity: 0.18,
      roughness: 0.22,
      metalness: 0.92,
    });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.76, metalness: 0.12 });
    const guardMat = new THREE.MeshStandardMaterial({ color: 0xc49b56, roughness: 0.34, metalness: 0.82 });
    const daggerPivot = new THREE.Group();
    daggerPivot.rotation.set(0.18, 0.4, -0.35);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.01, 0.22), bladeMat);
    blade.position.z = 0.08;
    daggerPivot.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 4), bladeMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.22;
    daggerPivot.add(tip);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.02), guardMat);
    guard.position.z = -0.03;
    daggerPivot.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.12, 8), gripMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = -0.095;
    daggerPivot.add(grip);
    g.add(daggerPivot);
  } else if (itemType === 'yerba') {
    // Authentic Argentine 500g yerba mate paper packet textured with Nano Banana art
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xd9cdb2,
      emissive: 0x2e5b30,
      emissiveIntensity: 0.12,
      roughness: 0.85,
      metalness: 0.02,
    });
    const labelTex = new THREE.TextureLoader().load('assets/art/yerba_mate_pack.jpg');
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.wrapS = THREE.ClampToEdgeWrapping;
    labelTex.wrapT = THREE.ClampToEdgeWrapping;
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      emissive: 0x2d4a26,
      emissiveIntensity: 0.16,
      roughness: 0.72,
      metalness: 0.04,
    });
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.24, 0.11),
      [sideMat, sideMat, sideMat, sideMat, labelMat, labelMat]
    );
    pack.position.y = 0.07;
    pack.castShadow = true;
    g.add(pack);
    const foldTop = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.05), sideMat);
    foldTop.position.set(0, 0.20, 0);
    g.add(foldTop);
  } else if (itemType === 'mate' || itemType === 'mate_yerba' || itemType === 'mate_ready') {
    // Argentine gourd mate + metal bombilla
    const gourdMat = new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.68, metalness: 0.08 });
    const yerbaFillMat = new THREE.MeshStandardMaterial({ color: itemType === 'mate' ? 0x2a1a10 : 0x4b6a2b, roughness: 0.92, metalness: 0.0 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4d9df, roughness: 0.22, metalness: 0.9 });
    const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), gourdMat);
    gourd.scale.set(1, 0.92, 1);
    gourd.position.y = 0.03;
    gourd.castShadow = true;
    g.add(gourd);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 12), metalMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.085;
    g.add(rim);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.02, 10), yerbaFillMat);
    fill.position.y = 0.082;
    g.add(fill);
    const bombilla = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), metalMat);
    bombilla.position.set(0.024, 0.135, 0);
    bombilla.rotation.z = -0.35;
    g.add(bombilla);
  } else if (itemType === 'termo' || itemType === 'termo_hot') {
    // Classic Argentine stainless-steel thermos
    const steelMat = new THREE.MeshStandardMaterial({
      color: itemType === 'termo_hot' ? 0xb8d4e8 : 0xbec5cc,
      emissive: itemType === 'termo_hot' ? 0x0ea5e9 : 0x000000,
      emissiveIntensity: itemType === 'termo_hot' ? 0.25 : 0,
      roughness: 0.24,
      metalness: 0.88,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.72, metalness: 0.12 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.26, 14), steelMat);
    body.position.y = 0.09;
    body.castShadow = true;
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.045, 14), capMat);
    cap.position.y = 0.235;
    g.add(cap);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.13, 0.032), capMat);
    handle.position.set(0.068, 0.11, 0);
    g.add(handle);
  } else if (itemType === 'kettle' || itemType === 'kettle_hot') {
    // Cast-iron Argentine kettle ("pava") pickup
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      emissive: itemType === 'kettle_hot' ? 0xea580c : 0x3b1708,
      emissiveIntensity: itemType === 'kettle_hot' ? 0.35 : 0.14,
      roughness: 0.42,
      metalness: 0.78,
    });
    const brassKnobMat = new THREE.MeshStandardMaterial({ color: 0xc49b56, roughness: 0.28, metalness: 0.85 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.135, 0.18, 14), ironMat);
    body.position.y = 0.06;
    body.castShadow = true;
    g.add(body);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.092, 0.038, 14), ironMat);
    lid.position.y = 0.16;
    g.add(lid);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), brassKnobMat);
    knob.position.y = 0.19;
    g.add(knob);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.025, 0.15, 8), ironMat);
    spout.position.set(0.12, 0.10, 0);
    spout.rotation.z = -0.82;
    g.add(spout);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.011, 6, 14, Math.PI), ironMat);
    handle.position.y = 0.17;
    g.add(handle);
  } else if (itemType === 'first_aid') {
    // Classic RE cylindrical First-Aid Spray canister
    const canMat = new THREE.MeshStandardMaterial({
      color: 0xe6efe8,
      emissive: 0x16a34a,
      emissiveIntensity: 0.16,
      roughness: 0.34,
      metalness: 0.38,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x16a34a,
      emissiveIntensity: 0.32,
      roughness: 0.42,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.21, 12), canMat);
    can.position.y = 0.04;
    can.castShadow = true;
    g.add(can);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.060, 0.075, 12), bandMat);
    band.position.y = 0.05;
    g.add(band);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.055, 12), capMat);
    cap.position.y = 0.17;
    g.add(cap);
  } else {
    // Ornate antique brass/gold hotel skeleton key (study_key / master_key)
    const isMaster = itemType === 'master_key';
    const keyMat = new THREE.MeshStandardMaterial({
      color: isMaster ? 0xf5c84c : 0xd49b42,
      emissive: accent,
      emissiveIntensity: 0.38,
      roughness: 0.26,
      metalness: 0.88,
    });
    const keyPivot = new THREE.Group();
    keyPivot.rotation.set(0.25, 0, 0.22);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.015, 8, 16), keyMat);
    bow.position.x = -0.095;
    keyPivot.add(bow);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.20, 8), keyMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.05;
    keyPivot.add(shaft);
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.048, 0.016), keyMat);
    tooth1.position.set(0.11, -0.026, 0);
    keyPivot.add(tooth1);
    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.016), keyMat);
    tooth2.position.set(0.075, -0.022, 0);
    keyPivot.add(tooth2);
    g.add(keyPivot);
  }

  // Subtle floating classic RE shimmer diamond & ground indicator ring
  const glint = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85 })
  );
  glint.position.y = 0.24;
  g.add(glint);

  const ringGeo = new THREE.RingGeometry(0.15, 0.20, 18);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    })
  );
  ring.position.y = -0.07;
  g.add(ring);

  return g;
}

export class HotelWorld {
  scene: THREE.Scene;
  physicsWorld: RAPIER_TYPE.World;
  textures: THREE.Texture[] = [];

  playerRig!: PlayerSkeletalRig;
  coldBreath: ColdBreathSystem;
  enemies: EnemyEntity[] = [];
  pickups: PickupEntity[] = [];
  diaries: DiaryPageEntity[] = [];
  particles: ParticleBurst[] = [];
  sparkParticles: ParticleBurst[] = [];

  // Pre-allocated aim laser sight & bullet tracer
  aimLaser!: THREE.Line;
  aimLaserMat!: THREE.LineBasicMaterial;
  aimDot!: THREE.Mesh;
  bulletTracer!: THREE.Line;
  tracerTimer = 0;

  // Constant-count lighting rig (never toggled via .visible; strictly <= 4 dynamic lights)
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  sconceLights: THREE.PointLight[] = [];
  muzzleLight: THREE.PointLight;

  private activeRoom: RoomId = 'lobby';
  private inLobby = true;
  private fireFlameMat: THREE.ShaderMaterial | null = null;
  private fireEmberMat: THREE.MeshBasicMaterial | null = null;
  private studyEmberMat: THREE.MeshBasicMaterial | null = null;
  private lanternFlameMat: THREE.MeshBasicMaterial | null = null;
  private radioDialMat: THREE.MeshStandardMaterial | null = null;
  private artTextures: Record<string, THREE.Texture> = {};
  private proMode = false;
  private diaryPageMat: THREE.MeshStandardMaterial | null = null;
  private pickupHighlightMats: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: number }> = [];
  private blizzardWindowMat: THREE.ShaderMaterial;
  private blizzardWindowMats: Record<WindowVariant, THREE.ShaderMaterial>;
  private lightShaftMat: THREE.ShaderMaterial;
  private dustMotesMat: THREE.ShaderMaterial;
  private eastSconceBulbs: THREE.MeshStandardMaterial[] = [];
  private fireEmbers: Array<{
    mesh: THREE.Mesh;
    phase: number;
    speed: number;
    baseX: number;
    baseZ: number;
    sway: number;
  }> = [];
  private contactShadowMat: THREE.ShaderMaterial;
  private readonly tmpFlashDir = new THREE.Vector3();
  private readonly texSetCache = new Map<
    string,
    { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
  >();
  private readonly wallMatCache = new Map<number, THREE.MeshStandardMaterial>();
  private readonly windowFrameMat = new THREE.MeshStandardMaterial({
    color: 0x26170f,
    roughness: 0.66,
    metalness: 0.08,
  });
  private readonly windowFrostMat = new THREE.MeshStandardMaterial({
    color: 0xb7d4ec,
    roughness: 0.42,
    metalness: 0.06,
  });

  constructor(RAPIER: typeof RAPIER_TYPE) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070e);
    this.scene.fog = new THREE.FogExp2(0x060810, 0.044);

    this.physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.contactShadowMat = createContactShadowMaterial();
    this.blizzardWindowMats = {
      forest: createBlizzardWindowMaterial(0.014, 0.22), // Full pine canopy wind sway
      lake: createBlizzardWindowMaterial(0.004, 0.26),   // Gentle lake/mist drift, solid horizon
      porch: createBlizzardWindowMaterial(0.0005, 0.28), // Rigid timber veranda posts + blowing snow
      ridge: createBlizzardWindowMaterial(0.002, 0.30),  // Solid granite spires + swirling fog
    };
    this.blizzardWindowMat = this.blizzardWindowMats.forest;
    this.lightShaftMat = createLightShaftMaterial();

    // Cold breath vapor particle system (single instanced draw call, uploaded during shader warmup)
    this.coldBreath = new ColdBreathSystem(0x060810, 0.044);
    this.scene.add(this.coldBreath.mesh);
    this.textures.push(this.coldBreath.texture);

    // Volumetric floating dust motes & Patagonian cold air particles (single Points draw call)
    const dust = createDustMotesSystem();
    this.dustMotesMat = dust.material;
    this.scene.add(dust.points);

    // Moody RE chiaroscuro fill: cold Andean midnight zenith vs. dark cypress wood bounce
    this.hemiLight = new THREE.HemisphereLight(0x4c6e96, 0x261a12, 0.44);
    this.scene.add(this.hemiLight);

    // Low-angle moonlit Patagonian blizzard window key light (cold cyan-blue vs. warm hearth contrast)
    this.dirLight = new THREE.DirectionalLight(0x7cb2ea, 0.56);
    this.dirLight.position.set(3.8, 7.6, -5.2);
    this.dirLight.castShadow = false;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Handheld Gendarme halogen flashlight beam (primary shadow-casting hero light)
    this.flashlight = new THREE.SpotLight(0xfff2d2, 42, 21, Math.PI / 4.6, 0.62, 1.25);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.25;
    this.flashlight.shadow.camera.far = 21;
    this.flashlight.shadow.bias = -0.0004;
    this.flashlight.shadow.normalBias = 0.025;
    this.flashlight.shadow.radius = 2.5;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // 2 pooled warm interior point lights (in Lobby & Study, index 1 becomes the hearth firelight)
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(0xff943d, 7.4, 12.5, 1.6);
      pl.position.set(0, 2.5, 0);
      this.scene.add(pl);
      this.sconceLights.push(pl);
    }

    // 1 pooled muzzle flash point light (toggled via intensity = 0)
    this.muzzleLight = new THREE.PointLight(0xffd27a, 0, 9, 1.55);
    this.scene.add(this.muzzleLight);
  }

  async load(RAPIER: typeof RAPIER_TYPE): Promise<void> {
    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();

    const loadTex = (url: string, isColor: boolean): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        texLoader.load(
          url,
          (t) => {
            t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            this.textures.push(t);
            resolve(t);
          },
          undefined,
          reject
        );
      });

    const [
      timberMap,
      timberNorm,
      timberRough,
      carpetMap,
      carpetNorm,
      carpetRough,
      stoneMap,
      stoneNorm,
      stoneRough,
      ceilingMap,
      ceilingNorm,
      ceilingRough,
      propsGltf,
      avatarGltf,
      playerAnimsGltf,
      weaponPropsGltf,
      guestGltf,
      staffGltf,
      zombieAnimsGltf,
      signLobbyTex,
      signDiningTex,
      signAdminTex,
      paintTronadorTex,
      paintCatedralTex,
      paintFoundersTex,
      windowForestTex,
      windowLakeTex,
      windowPorchTex,
      windowRidgeTex,
    ] = await Promise.all([
      loadTex('assets/textures/timber_wall.jpg', true),
      loadTex('assets/textures/timber_wall_normal.jpg', false),
      loadTex('assets/textures/timber_wall_roughness.jpg', false),
      loadTex('assets/textures/hotel_carpet.jpg', true),
      loadTex('assets/textures/hotel_carpet_normal.jpg', false),
      loadTex('assets/textures/hotel_carpet_roughness.jpg', false),
      loadTex('assets/textures/stone_floor.jpg', true),
      loadTex('assets/textures/stone_floor_normal.jpg', false),
      loadTex('assets/textures/stone_floor_roughness.jpg', false),
      loadTex('assets/textures/wood_ceiling.jpg', true),
      loadTex('assets/textures/wood_ceiling_normal.jpg', false),
      loadTex('assets/textures/wood_ceiling_roughness.jpg', false),
      gltfLoader.loadAsync('assets/models/hotel_props.glb'),
      gltfLoader.loadAsync('assets/models/avatar.glb'),
      gltfLoader.loadAsync('assets/models/player_anims.glb'),
      gltfLoader.loadAsync('assets/models/gendarme.glb'),
      gltfLoader.loadAsync('assets/models/zombie_tourist_rigged.glb'),
      gltfLoader.loadAsync('assets/models/zombie_staff_rigged.glb'),
      gltfLoader.loadAsync('assets/models/zombie_anims.glb'),
      loadTex('assets/art/sign_hotel_lobby.jpg', true),
      loadTex('assets/art/sign_dining_hall.jpg', true),
      loadTex('assets/art/sign_admin_office.jpg', true),
      loadTex('assets/art/painting_tronador.jpg', true),
      loadTex('assets/art/painting_catedral_cracked.jpg', true),
      loadTex('assets/art/painting_founders.jpg', true),
      loadTex('assets/art/window_forest_storm.jpg', true),
      loadTex('assets/art/window_lake_storm.jpg', true),
      loadTex('assets/art/window_porch_snow.jpg', true),
      loadTex('assets/art/window_study_ridge.jpg', true),
    ]);

    for (const artTex of [
      signLobbyTex,
      signDiningTex,
      signAdminTex,
      paintTronadorTex,
      paintCatedralTex,
      paintFoundersTex,
      windowForestTex,
      windowLakeTex,
      windowPorchTex,
      windowRidgeTex,
    ]) {
      artTex.wrapS = THREE.ClampToEdgeWrapping;
      artTex.wrapT = THREE.ClampToEdgeWrapping;
      artTex.anisotropy = 4;
      artTex.needsUpdate = true;
    }
    this.blizzardWindowMats.forest.uniforms.uMap.value = windowForestTex;
    this.blizzardWindowMats.forest.uniforms.uHasMap.value = 1;
    this.blizzardWindowMats.lake.uniforms.uMap.value = windowLakeTex;
    this.blizzardWindowMats.lake.uniforms.uHasMap.value = 1;
    this.blizzardWindowMats.porch.uniforms.uMap.value = windowPorchTex;
    this.blizzardWindowMats.porch.uniforms.uHasMap.value = 1;
    this.blizzardWindowMats.ridge.uniforms.uMap.value = windowRidgeTex;
    this.blizzardWindowMats.ridge.uniforms.uHasMap.value = 1;
    this.artTextures = {
      signLobby: signLobbyTex,
      signDining: signDiningTex,
      signAdmin: signAdminTex,
      tronador: paintTronadorTex,
      catedral_cracked: paintCatedralTex,
      founders: paintFoundersTex,
    };

    const pbr: PBRTextureSet = {
      timber: { map: timberMap, normalMap: timberNorm, roughnessMap: timberRough },
      carpet: { map: carpetMap, normalMap: carpetNorm, roughnessMap: carpetRough },
      stone: { map: stoneMap, normalMap: stoneNorm, roughnessMap: stoneRough },
      ceiling: { map: ceilingMap, normalMap: ceilingNorm, roughnessMap: ceilingRough },
    };

    // Upgrade GLB hotel props (fireplaces, chimneys, reception desk, doors, pillars, tables) with real PBR maps
    this.upgradePropMaterials(propsGltf.scene, pbr);

    // Extract named prop templates from hotel_props.glb
    const propTemplates = new Map<string, THREE.Object3D>();
    for (const child of propsGltf.scene.children) {
      propTemplates.set(child.name, child);
    }

    // Build all 5 hotel rooms with PBR walls/floors/ceilings, timber rafters, baseboards & sconces
    for (const room of Object.values(ROOMS)) {
      this.buildRoom(room, RAPIER, pbr, propTemplates);
    }

    // Enrich Grand Reception Lobby (signage, woven rugs, armchairs, typewriter save desk, lantern, hearth, radio, chaos)
    this.buildLobbyDecorAndChaos(RAPIER, propTemplates, pbr);

    // Enrich all 5 rooms with frosted blizzard windows, moonlight shafts, specular puddles, frost, blood trails & lore props
    this.buildAllRoomsStorytelling(RAPIER, propTemplates);

    // Place physical doorways
    const doorTemplate = propTemplates.get('HotelDoor');
    if (doorTemplate) {
      for (const door of DOORS) {
        const clone = doorTemplate.clone(true);
        clone.position.set(door.pos[0], door.pos[1], door.pos[2]);
        clone.rotation.y = door.rotY;
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.scene.add(clone);

        // Subtle brass lock indicator plaque for locked doors
        if (door.requiredKey) {
          const lockMat = new THREE.MeshStandardMaterial({
            color: 0xd97706,
            emissive: 0xb45309,
            emissiveIntensity: 0.8,
            metalness: 0.78,
            roughness: 0.30,
          });
          const lockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.16), lockMat);
          lockMesh.position.set(door.pos[0], 1.35, door.pos[2]);
          this.scene.add(lockMesh);
        }
      }
    }

    // Build upgraded rigged Gendarme Nacional player (Quaternius 65-bone avatar.glb + UAL mocap clips)
    this.playerRig = new PlayerSkeletalRig(
      avatarGltf.scene,
      playerAnimsGltf.animations,
      weaponPropsGltf.scene,
      this.contactShadowMat
    );
    this.scene.add(this.playerRig.root);

    // Build upgraded rigged Bariloche Zombies (Hotel Staff & Winter Ski Tourist)
    const zombieRetargetSource = {
      scene: zombieAnimsGltf.scene,
      clips: zombieAnimsGltf.animations,
    };
    for (const def of ENEMY_SPAWNS) {
      const tpl = def.variant === 'staff' ? staffGltf : guestGltf;
      const skeletalRig = new ZombieSkeletalRig(
        def.variant,
        tpl.scene,
        tpl.animations,
        this.contactShadowMat,
        zombieRetargetSource
      );
      skeletalRig.root.position.set(def.pos[0], 0, def.pos[2]);
      skeletalRig.root.rotation.y = def.yaw;
      this.scene.add(skeletalRig.root);

      const rig: CharacterRig = {
        root: skeletalRig.root,
        pelvis: null,
        torso: null,
        head: null,
        armL: null,
        forearmL: null,
        armR: null,
        forearmR: null,
        legL: null,
        shinL: null,
        legR: null,
        shinR: null,
        pistolGroup: null,
        daggerGroup: null,
        flashlightTip: null,
        muzzleTip: null,
        pelvisBaseY: 0.9,
        meshes: skeletalRig.meshes,
      };

      this.enemies.push({
        def,
        rig,
        skeletalRig,
        x: def.pos[0],
        z: def.pos[2],
        yaw: def.yaw,
        hp: def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        state: 'idle',
        staggerTimer: 0,
        attackCooldown: 0,
        groanTimer: 2 + Math.random() * 4,
        hitFlashTimer: 0,
        walkCycle: Math.random() * Math.PI * 2,
        moveBlend: 0,
        staggerBlend: 0,
        grabBlend: 0,
        deathProgress: 0,
        deathDir: Math.random() > 0.5 ? 1 : -1,
      });
    }

    // Extract existing MateSet (Mate gourd + Thermos flask) from ReceptionDesk GLB so pickups reuse the exact desk models!
    let deskMateModel: THREE.Group | null = null;
    let deskTermoModel: THREE.Group | null = null;
    const receptionDeskTemplate = propTemplates.get('ReceptionDesk');
    if (receptionDeskTemplate) {
      const mateSet = receptionDeskTemplate.getObjectByName('MateSet');
      if (mateSet) {
        deskMateModel = new THREE.Group();
        deskTermoModel = new THREE.Group();
        for (const child of [...mateSet.children]) {
          if (child.name === 'ThermosFlask') {
            const clone = child.clone(true);
            clone.position.set(0, 0, 0);
            deskTermoModel.add(clone);
          } else {
            deskMateModel.add(child.clone(true));
          }
        }
        // Remove static decorative MateSet from both template and already-placed ReceptionDesk in scene
        mateSet.removeFromParent();
      }
    }
    const liveMateSet = this.scene.getObjectByName('MateSet');
    if (liveMateSet) liveMateSet.removeFromParent();

    const applyHighlightClone = (root: THREE.Object3D, hex: number, intensity: number) => {
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const srcMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = srcMats.map((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            const cm = m.clone();
            cm.emissive.setHex(hex);
            cm.emissiveIntensity = intensity;
            this.pickupHighlightMats.push({ mat: cm, baseEmissive: intensity });
            return cm;
          }
          return m;
        });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
      });
    };

    // Build bespoke 3D survival-horror Pickup items (grounded flat on their surfaces, color-highlighted in Standard Mode)
    for (const def of PICKUPS) {
      const itemDef = ITEM_CATALOG[def.itemType];
      let group: THREE.Group;
      if (def.itemType === 'mate' && deskMateModel) {
        group = deskMateModel.clone(true);
        applyHighlightClone(group, 0x4ade80, 0.22);
      } else if (def.itemType === 'termo' && deskTermoModel) {
        group = deskTermoModel.clone(true);
        applyHighlightClone(group, 0x38bdf8, 0.18);
      } else {
        group = buildPickupMesh(def.itemType, itemDef.accentColor);
        group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial && m.emissiveIntensity > 0) {
                this.pickupHighlightMats.push({ mat: m, baseEmissive: m.emissiveIntensity });
              }
            }
          }
        });
      }

      // Snap exact bounding-box bottom flush onto the supporting surface (zero floating, zero sinking!)
      group.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(group);
      const liftY = Number.isFinite(b.min.y) ? -b.min.y : 0;
      group.position.set(def.pos[0], def.pos[1] + liftY, def.pos[2]);
      // Store grounded Y on def.pos[1] equivalent via userData so Pro Mode / resets stay exact
      group.userData.groundedY = group.position.y;
      this.scene.add(group);
      this.pickups.push({ def, group, collected: false });
    }

    // Build Collectible Diary Pages (parchment sheets with subtle pulsing glint)
    const diaryTex = createDiaryPaperTexture();
    this.textures.push(diaryTex);
    const pageGeo = new THREE.PlaneGeometry(0.30, 0.38);
    pageGeo.rotateX(-Math.PI / 2);
    const pageMat = new THREE.MeshStandardMaterial({
      map: diaryTex,
      emissive: new THREE.Color(0xd9c28a),
      emissiveIntensity: 0.24,
      roughness: 0.75,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.diaryPageMat = pageMat;
    const diaryGlintGeo = new THREE.OctahedronGeometry(0.055, 0);
    const diaryRingGeo = new THREE.RingGeometry(0.18, 0.23, 20);
    diaryRingGeo.rotateX(-Math.PI / 2);

    for (const def of DIARY_PAGES) {
      const group = new THREE.Group();
      group.position.set(def.pos[0], def.pos[1], def.pos[2]);
      if (def.rotY) group.rotation.y = def.rotY;

      const sheet = new THREE.Mesh(pageGeo, pageMat);
      sheet.receiveShadow = true;
      group.add(sheet);

      const glintMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
      });
      const glint = new THREE.Mesh(diaryGlintGeo, glintMat);
      glint.position.y = 0.22;
      group.add(glint);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(diaryRingGeo, ringMat);
      ring.position.y = 0.015;
      group.add(ring);

      this.scene.add(group);
      this.diaries.push({ def, group, glint, ring, collected: false });
    }

    // Pre-allocate pooled hit/blood particles (zero runtime allocations)
    const pGeo = new THREE.BoxGeometry(0.065, 0.065, 0.065);
    const pMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.38 });
    }

    // Pre-allocate pooled wall-impact spark particles
    const sGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    const sMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sGeo, sMat);
      m.visible = false;
      this.scene.add(m);
      this.sparkParticles.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.22 });
    }

    // Pre-allocate tactical laser sight & bullet tracer lines
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.3, 0),
      new THREE.Vector3(0, 1.3, 1),
    ]);
    this.aimLaserMat = new THREE.LineBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.55,
    });
    this.aimLaser = new THREE.Line(laserGeo, this.aimLaserMat);
    this.aimLaser.visible = false;
    this.aimLaser.frustumCulled = false;
    this.scene.add(this.aimLaser);

    this.aimDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    this.aimDot.visible = false;
    this.scene.add(this.aimDot);

    const tracerGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.3, 0),
      new THREE.Vector3(0, 1.3, 1),
    ]);
    const tracerMat = new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
    });
    this.bulletTracer = new THREE.Line(tracerGeo, tracerMat);
    this.bulletTracer.visible = false;
    this.bulletTracer.frustumCulled = false;
    this.scene.add(this.bulletTracer);
  }

  private cloneTexSet(
    set: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture },
    rx: number,
    ry: number
  ): { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } {
    const key = `${set.map.uuid}_${rx}_${ry}`;
    const cached = this.texSetCache.get(key);
    if (cached) return cached;

    const map = set.map.clone();
    map.repeat.set(rx, ry);
    map.needsUpdate = true;

    const normalMap = set.normalMap.clone();
    normalMap.repeat.set(rx, ry);
    normalMap.needsUpdate = true;

    const roughnessMap = set.roughnessMap.clone();
    roughnessMap.repeat.set(rx, ry);
    roughnessMap.needsUpdate = true;

    const result = { map, normalMap, roughnessMap };
    this.texSetCache.set(key, result);
    this.textures.push(map, normalMap, roughnessMap);
    return result;
  }

  private upgradePropMaterials(propsScene: THREE.Object3D, pbr: PBRTextureSet): void {
    // Dedicated PBR maps for fireplaces/stone masonry and varnished timber furniture in hotel_props.glb
    const masonryTex = this.cloneTexSet(pbr.stone, 2.2, 2.2);
    const chimneyTex = this.cloneTexSet(pbr.stone, 2.6, 2.8);
    const woodTex = this.cloneTexSet(pbr.ceiling, 1.5, 1.5);

    const upgraded = new Map<string, THREE.MeshStandardMaterial>();

    propsScene.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !(child.material instanceof THREE.MeshStandardMaterial)) {
        return;
      }
      const orig = child.material;
      const key = `${orig.name}_${child.name === 'Chimney' ? 'chimney' : 'std'}`;

      let mat = upgraded.get(key);
      if (!mat) {
        mat = orig.clone();
        if (orig.name === 'AndeanStone' || orig.name === 'SootStone') {
          const src = child.name === 'Chimney' ? chimneyTex : masonryTex;
          mat.map = src.map;
          mat.normalMap = src.normalMap;
          mat.normalScale = new THREE.Vector2(1.1, 1.1);
          mat.roughnessMap = src.roughnessMap;
          mat.roughness = 0.96;
          mat.metalness = 0.06;
          mat.color.setHex(orig.name === 'SootStone' ? 0x525258 : 0x9ca3ad);
        } else if (orig.name === 'DarkTimber' || orig.name === 'WarmOak' || orig.name === 'WalnutTrim') {
          mat.normalMap = woodTex.normalMap;
          mat.normalScale = new THREE.Vector2(0.45, 0.45);
          mat.roughnessMap = woodTex.roughnessMap;
          mat.roughness = orig.name === 'WalnutTrim' ? 0.68 : 0.78;
        } else if (orig.name === 'AgedBrass' || orig.name === 'AlpacaSilver' || orig.name === 'WroughtIron' || orig.name === 'ThermosSteel') {
          mat.envMapIntensity = 1.35;
        } else if (orig.name === 'LampShade') {
          mat.color.setHex(0xffd6a0);
          mat.emissive.setHex(0xff9636);
          mat.emissiveIntensity = 1.25;
          mat.roughness = 0.30;
        }
        mat.needsUpdate = true;
        upgraded.set(key, mat);
      }
      child.material = mat;
    });
  }

  private buildRoom(
    room: (typeof ROOMS)[RoomId],
    RAPIER: typeof RAPIER_TYPE,
    pbr: PBRTextureSet,
    propTemplates: Map<string, THREE.Object3D>
  ): void {
    const [cx, , cz] = room.center;
    const [w, h, d] = room.size;

    const floorSet = room.floorTex === 'carpet' ? pbr.carpet : pbr.stone;
    const floorRx = Math.max(2, Math.round(w / 2.6));
    const floorRy = Math.max(2, Math.round(d / 2.6));
    const floorMaps = this.cloneTexSet(floorSet, floorRx, floorRy);

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      normalScale: new THREE.Vector2(
        room.floorTex === 'stone' ? 1.15 : 0.85,
        room.floorTex === 'stone' ? 1.15 : 0.85
      ),
      roughnessMap: floorMaps.roughnessMap,
      roughness: 1.0,
      metalness: room.floorTex === 'stone' ? 0.08 : 0.02,
      envMapIntensity: room.floorTex === 'stone' ? 0.95 : 0.35,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceilMaps = this.cloneTexSet(pbr.ceiling, Math.max(2, Math.round(w / 3)), Math.max(2, Math.round(d / 3)));
    const ceilMat = new THREE.MeshStandardMaterial({
      map: ceilMaps.map,
      normalMap: ceilMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: ceilMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
    });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, h, cz);
    this.scene.add(ceil);

    // Fix Y repeat to 1.0 so carved Patagonian wainscoting stays cleanly along the lower third of every wall!
    const getWallMat = (span: number) => {
      const rx = Math.max(2, Math.round(span / 3.4));
      let mat = this.wallMatCache.get(rx);
      if (!mat) {
        const wallMaps = this.cloneTexSet(pbr.timber, rx, 1.0);
        mat = new THREE.MeshStandardMaterial({
          map: wallMaps.map,
          normalMap: wallMaps.normalMap,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughnessMap: wallMaps.roughnessMap,
          roughness: 1.0,
          metalness: 0.04,
          envMapIntensity: 0.55,
        });
        this.wallMatCache.set(rx, mat);
      }
      return mat;
    };

    const wallThick = 0.25;
    const walls: Array<{ pos: [number, number, number]; size: [number, number, number]; span: number }> = [
      { pos: [cx, h / 2, cz - d / 2], size: [w, h, wallThick], span: w }, // North
      { pos: [cx, h / 2, cz + d / 2], size: [w, h, wallThick], span: w }, // South
      { pos: [cx - w / 2, h / 2, cz], size: [wallThick, h, d], span: d }, // West
      { pos: [cx + w / 2, h / 2, cz], size: [wallThick, h, d], span: d }, // East
    ];

    for (const wall of walls) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(wall.size[0], wall.size[1], wall.size[2]),
        getWallMat(wall.span)
      );
      mesh.position.set(wall.pos[0], wall.pos[1], wall.pos[2]);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const desc = RAPIER.ColliderDesc.cuboid(
        wall.size[0] * 0.5,
        wall.size[1] * 0.5,
        wall.size[2] * 0.5
      ).setTranslation(wall.pos[0], wall.pos[1], wall.pos[2]);
      this.physicsWorld.createCollider(desc);
    }

    // Architectural dark cypress baseboards & overhead ceiling rafters for genuine 1938 Bariloche lodge depth
    const trimMat = this.windowFrameMat;

    // Perimeter baseboard moldings
    const baseH = 0.14;
    const baseThick = 0.06;
    const baseNorth = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, baseH, baseThick), trimMat);
    baseNorth.position.set(cx, baseH * 0.5, cz - d / 2 + 0.14);
    this.scene.add(baseNorth);
    const baseSouth = baseNorth.clone();
    baseSouth.position.z = cz + d / 2 - 0.14;
    this.scene.add(baseSouth);
    const baseWest = new THREE.Mesh(new THREE.BoxGeometry(baseThick, baseH, d - 0.2), trimMat);
    baseWest.position.set(cx - w / 2 + 0.14, baseH * 0.5, cz);
    this.scene.add(baseWest);
    const baseEast = baseWest.clone();
    baseEast.position.x = cx + w / 2 - 0.14;
    this.scene.add(baseEast);

    // Overhead exposed timber beams (high at ceiling line so cameras are never obstructed)
    const beamCount = Math.max(2, Math.floor(w / 4.2));
    for (let i = 1; i <= beamCount; i++) {
      const bx = cx - w / 2 + (w / (beamCount + 1)) * i;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, d - 0.3), trimMat);
      beam.position.set(bx, h - 0.11, cz);
      this.scene.add(beam);
    }

    // Room floor collider
    this.physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(w * 0.5, 0.1, d * 0.5).setTranslation(cx, -0.1, cz)
    );

    // Place furniture props + colliders
    for (const prop of room.props) {
      const template = propTemplates.get(prop.name);
      if (template) {
        const clone = template.clone(true);
        clone.position.set(prop.pos[0], prop.pos[1], prop.pos[2]);
        if (prop.rotY) clone.rotation.y = prop.rotY;
        if (prop.scale) clone.scale.setScalar(prop.scale);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        this.scene.add(clone);
      }
      if (prop.collider) {
        const [hx, hy, hz] = prop.collider;
        this.physicsWorld.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(prop.pos[0], hy, prop.pos[2])
        );
      }
    }

    // Place wall sconces (clone bulb material in East Gallery so generator brownout flicker visibly dims shades)
    const sconceTemplate = propTemplates.get('WallSconce');
    if (sconceTemplate) {
      for (const sc of room.sconces) {
        const clone = sconceTemplate.clone(true);
        clone.position.set(sc.pos[0], sc.pos[1], sc.pos[2]);
        clone.rotation.y = sc.rotY;
        if (room.id === 'east_gallery') {
          clone.traverse((c) => {
            if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial && c.material.name === 'LampShade') {
              const bulbMat = c.material.clone();
              c.material = bulbMat;
              this.eastSconceBulbs.push(bulbMat);
            }
          });
        }
        this.scene.add(clone);
      }
    }
  }

  private addAlpineWindow(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rotY: number,
    width: number,
    height: number,
    castBeam = true,
    variant: WindowVariant = 'forest'
  ): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const frameMat = this.windowFrameMat;
    const frostSillMat = this.windowFrostMat;

    // Animated Patagonian blizzard pane tailored to each room's compass view
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      this.blizzardWindowMats[variant] ?? this.blizzardWindowMat
    );
    pane.position.z = 0.03;
    g.add(pane);

    // Deep timber casing around window
    const bar = 0.11;
    const depth = 0.14;
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 2.4, bar * 1.3, depth), frameMat);
    topFrame.position.set(0, height / 2 + bar * 0.5, 0.05);
    g.add(topFrame);

    const botSill = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 2.8, bar * 1.1, depth + 0.08), frameMat);
    botSill.position.set(0, -height / 2 - bar * 0.4, 0.07);
    g.add(botSill);

    // Snow/frost rime crust along inner window sill
    const frostStrip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.025, 0.09), frostSillMat);
    frostStrip.position.set(0, -height / 2 + 0.02, 0.09);
    g.add(frostStrip);

    const sideL = new THREE.Mesh(new THREE.BoxGeometry(bar, height + bar, depth), frameMat);
    sideL.position.set(-width / 2 - bar * 0.5, 0, 0.05);
    g.add(sideL);
    const sideR = sideL.clone();
    sideR.position.x = width / 2 + bar * 0.5;
    g.add(sideR);

    // Classic alpine lodge cross mullions
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.045, height, 0.05), frameMat);
    mullionV.position.set(0, 0, 0.055);
    g.add(mullionV);
    const mullionH1 = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, 0.05), frameMat);
    mullionH1.position.set(0, height * 0.16, 0.055);
    g.add(mullionH1);
    const mullionH2 = mullionH1.clone();
    mullionH2.position.y = -height * 0.18;
    g.add(mullionH2);

    // Translucent cyan-blue volumetric moonlight shaft slanting into the room
    if (castBeam) {
      const shaftLen = 3.2;
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.92, shaftLen), this.lightShaftMat);
      shaft.position.set(0, -height * 0.35, shaftLen * 0.38);
      shaft.rotation.x = -Math.PI * 0.34;
      g.add(shaft);
    }

    parent.add(g);
  }

  private buildLobbyDecorAndChaos(
    RAPIER: typeof RAPIER_TYPE,
    propTemplates: Map<string, THREE.Object3D>,
    pbr: PBRTextureSet
  ): void {
    const lobbyDecor = new THREE.Group();
    lobbyDecor.name = 'LobbyDecorAndChaos';

    // 1. "HOTEL NAHUEL HUAPI" flagship carved mahogany & brass crest sign above the desk
    const signTex = this.artTextures.signLobby;
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.70, 1.52, 0.08),
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.42,
        metalness: 0.34,
      })
    );
    signMesh.position.set(0, 3.44, -5.82);
    lobbyDecor.add(signMesh);

    // 2. Woven Patagonian lobby rugs with textile bump/normal detail
    const rugTex = createWovenPatagonianRugTexture();
    this.textures.push(rugTex);
    const rugNorm = pbr.carpet.normalMap.clone();
    rugNorm.repeat.set(2, 2);
    rugNorm.needsUpdate = true;
    this.textures.push(rugNorm);
    const rugMat = new THREE.MeshStandardMaterial({
      map: rugTex,
      normalMap: rugNorm,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.92,
      metalness: 0.02,
    });

    for (const zone of FLOOR_ZONES) {
      if (zone.room !== 'lobby' || zone.surface !== 'carpet') continue;
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(zone.size[0], zone.size[1]), rugMat);
      rug.rotation.x = -Math.PI / 2;
      if (zone.rotY) rug.rotation.z = zone.rotY;
      rug.position.set(zone.center[0], 0.014, zone.center[1]);
      rug.receiveShadow = true;
      lobbyDecor.add(rug);
    }

    // 3. Plush leather armchairs & wooden accents
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x45221a, roughness: 0.58, metalness: 0.08 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2e1c13, roughness: 0.70, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc49b56, roughness: 0.30, metalness: 0.85, envMapIntensity: 1.3 });

    const makeArmchair = (x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.80), leatherMat);
      seat.position.y = 0.42;
      seat.castShadow = true;
      seat.receiveShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.64, 0.20), leatherMat);
      back.position.set(0, 0.76, -0.32);
      back.castShadow = true;
      g.add(back);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.80), leatherMat);
      armL.position.set(-0.38, 0.56, 0);
      armL.castShadow = true;
      g.add(armL);
      const armR = armL.clone();
      armR.position.x = 0.38;
      g.add(armR);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.72), darkWoodMat);
      base.position.y = 0.16;
      g.add(base);
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      lobbyDecor.add(g);
      this.physicsWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(0.45, 0.5, 0.45).setTranslation(x, 0.5, z)
      );
    };

    makeArmchair(-4.2, -4.4, 0.55);
    makeArmchair(-3.7, 1.35, 2.35);

    // 4. Overturned wooden chair lying near the fireplace + split cypress firewood basket
    const chairTemplate = propTemplates.get('WoodenChair');
    if (chairTemplate) {
      const tippedChair = chairTemplate.clone(true);
      tippedChair.position.set(-2.55, 0.26, -1.25);
      tippedChair.rotation.set(Math.PI / 2 - 0.08, 0.65, 0.35);
      tippedChair.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      lobbyDecor.add(tippedChair);
    }

    // Firewood log rack beside hearth
    const logRack = new THREE.Group();
    logRack.position.set(-5.7, 0, -0.45);
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3f291a, roughness: 0.90 });
    for (let i = 0; i < 5; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.58, 7), barkMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.08 + Math.floor(i / 3) * 0.11, -0.14 + (i % 3) * 0.13);
      log.castShadow = true;
      logRack.add(log);
    }
    lobbyDecor.add(logRack);

    // 5. Overturned brass luggage trolley & scattered leather suitcases
    const trolleyGroup = new THREE.Group();
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.64), darkWoodMat);
    trolleyGroup.add(baseDeck);
    const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8);
    const barL = new THREE.Mesh(barGeo, brassMat);
    barL.position.set(-0.48, 0.68, 0);
    trolleyGroup.add(barL);
    const barR = barL.clone();
    barR.position.x = 0.48;
    trolleyGroup.add(barR);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), brassMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 1.35, 0);
    trolleyGroup.add(topBar);
    trolleyGroup.position.set(3.2, 0.34, 2.3);
    trolleyGroup.rotation.set(Math.PI / 2 - 0.14, -0.52, 0.18);
    lobbyDecor.add(trolleyGroup);

    const caseMat1 = new THREE.MeshStandardMaterial({ color: 0x5c3620, roughness: 0.64 });
    const caseMat2 = new THREE.MeshStandardMaterial({ color: 0x2c363f, roughness: 0.68 });
    const suitcase1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.40), caseMat1);
    suitcase1.position.set(2.45, 0.10, 2.75);
    suitcase1.rotation.y = 0.48;
    suitcase1.castShadow = true;
    lobbyDecor.add(suitcase1);

    const suitcase2 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.34), caseMat2);
    suitcase2.position.set(3.95, 0.09, 1.85);
    suitcase2.rotation.y = -0.75;
    suitcase2.castShadow = true;
    lobbyDecor.add(suitcase2);

    // Leaning vintage wooden Bariloche skis near the frosted south porch window
    const skiMat = new THREE.MeshStandardMaterial({ color: 0x6f391b, roughness: 0.48, metalness: 0.08 });
    for (let s = 0; s < 2; s++) {
      const ski = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.65, 0.025), skiMat);
      ski.position.set(-4.85 + s * 0.14, 0.80, 5.55);
      ski.rotation.x = -0.18;
      ski.rotation.z = 0.06 - s * 0.10;
      ski.castShadow = true;
      lobbyDecor.add(ski);
    }

    this.physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(0.68, 0.42, 0.52).setTranslation(3.2, 0.42, 2.3)
    );

    // 6. Lush multi-tiered potted alpine cypress plants (ceramic urns with rim, soil & layered foliage)
    const potMat = new THREE.MeshStandardMaterial({ color: 0x5e3422, roughness: 0.72, metalness: 0.06 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x241913, roughness: 0.96 });
    const leafMatDark = new THREE.MeshStandardMaterial({ color: 0x183821, roughness: 0.78 });
    const leafMatLight = new THREE.MeshStandardMaterial({ color: 0x234c2e, roughness: 0.72 });
    const makePlant = (x: number, z: number, tilted = false) => {
      const g = new THREE.Group();
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.17, 0.44, 12), potMat);
      pot.position.y = 0.22;
      pot.castShadow = true;
      g.add(pot);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.026, 8, 14), potMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.44;
      g.add(rim);
      const soil = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.y = 0.43;
      g.add(soil);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, 0.52, 6), darkWoodMat);
      stem.position.y = 0.64;
      g.add(stem);
      for (let tier = 0; tier < 3; tier++) {
        const blades = 6;
        for (let i = 0; i < blades; i++) {
          const ang = (i / blades) * Math.PI * 2 + tier * 0.55;
          const r = 0.15 - tier * 0.032;
          const bough = new THREE.Mesh(
            new THREE.ConeGeometry(0.11 - tier * 0.02, 0.34 - tier * 0.04, 5),
            (i + tier) % 2 === 0 ? leafMatDark : leafMatLight
          );
          bough.position.set(Math.cos(ang) * r, 0.58 + tier * 0.22, Math.sin(ang) * r);
          bough.rotation.z = -Math.cos(ang) * (0.52 - tier * 0.12);
          bough.rotation.x = Math.sin(ang) * (0.52 - tier * 0.12);
          bough.castShadow = true;
          g.add(bough);
        }
      }
      g.position.set(x, tilted ? 0.24 : 0, z);
      if (tilted) g.rotation.set(0.15, 0.4, 1.32);
      lobbyDecor.add(g);
    };
    makePlant(-3.0, -5.2, false);
    makePlant(2.35, -5.2, false);
    makePlant(5.75, 4.15, true);

    // 7. Rich painterly oil landscape painting of Cerro Tronador & Lake Nahuel Huapi (hanging crooked!)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.56, metalness: 0.18 });
    const paintTex = this.artTextures.tronador;
    const paintMat = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.62, metalness: 0.04 });

    const makePainting = (x: number, y: number, z: number, rotY: number, crooked = 0) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.18, 0.07), frameMat);
      g.add(frame);
      const innerGold = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.00, 0.074), brassMat);
      g.add(innerGold);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 0.92), paintMat);
      art.position.z = 0.040;
      g.add(art);
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      g.rotation.z = crooked;
      lobbyDecor.add(g);
    };
    makePainting(-3.75, 2.32, -5.84, 0, -0.11);
    makePainting(6.84, 2.25, -2.2, -Math.PI / 2, 0.14);

    // 7b. Wooden Room-Key Pigeonhole Cubby Board behind the Reception Desk (Room 204 key missing!)
    const keyBoard = new THREE.Group();
    keyBoard.position.set(0, 2.15, -5.83);
    const kbBack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.92, 0.07), darkWoodMat);
    keyBoard.add(kbBack);
    for (let r = 0; r < 3; r++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.028, 0.12), darkWoodMat);
      shelf.position.set(0, -0.32 + r * 0.30, 0.04);
      keyBoard.add(shelf);
    }
    for (let col = 0; col < 5; col++) {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.88, 0.11), darkWoodMat);
      divider.position.set(-0.66 + col * 0.33, 0, 0.04);
      keyBoard.add(divider);
      // Hanging brass room-key tags (skip slot col=3, row=1 -> Room 204 checked out!)
      for (let row = 0; row < 2; row++) {
        if (col === 3 && row === 1) continue;
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.015), brassMat);
        tag.position.set(-0.50 + col * 0.33, -0.16 + row * 0.30, 0.06);
        tag.rotation.z = ((col + row) % 3 - 1) * 0.08;
        keyBoard.add(tag);
      }
    }
    lobbyDecor.add(keyBoard);

    // 8. Scattered loose papers across the lobby floor
    const loosePaperGeo = new THREE.PlaneGeometry(0.24, 0.31);
    loosePaperGeo.rotateX(-Math.PI / 2);
    const loosePaperMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfb6,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const paperSpots: Array<[number, number, number]> = [
      [-1.1, -2.55, 0.4],
      [-0.45, -2.15, -0.7],
      [1.35, -2.7, 1.1],
      [-2.1, -1.6, 0.25],
      [-3.05, -0.55, -0.9],
      [2.1, 1.85, 0.65],
      [2.85, 3.15, -0.3],
      [1.2, 2.4, 1.4],
      [-1.7, 1.65, -0.5],
      [3.95, -1.1, 0.85],
    ];
    for (const [px, pz, ry] of paperSpots) {
      const sheet = new THREE.Mesh(loosePaperGeo, loosePaperMat);
      sheet.position.set(px, 0.022, pz);
      sheet.rotation.y = ry;
      sheet.receiveShadow = true;
      lobbyDecor.add(sheet);
    }

    // 9. Lit fire inside the Grand Reception Lobby stone fireplace (animated flames, glowing embers, rising sparks)
    const [fx, fy, fz] = LOBBY_FIREPLACE_POS;
    const fireGroup = new THREE.Group();
    fireGroup.position.set(fx, fy, fz);

    this.fireEmberMat = new THREE.MeshBasicMaterial({
      color: 0xff5a14,
      transparent: true,
      opacity: 0.92,
    });
    const emberGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), this.fireEmberMat);
    emberGlow.scale.set(0.62, 0.26, 1.38);
    emberGlow.position.set(0.04, -0.06, 0);
    fireGroup.add(emberGlow);

    this.fireFlameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec2 uv = vUv;
          float t = uTime * 3.8;
          float sway = (sin(uv.y * 5.0 - t * 1.4) * 0.10 + (noise(vec2(uv.y * 3.5, t * 0.8)) - 0.5) * 0.16) * uv.y;
          float x = (uv.x - 0.5 + sway) * 2.0;

          float width = mix(0.88, 0.08, pow(uv.y, 0.78));
          float n = noise(vec2(uv.x * 4.5, uv.y * 4.8 - t)) * 0.62
                  + noise(vec2(uv.x * 9.0 + 3.1, uv.y * 8.5 - t * 1.65)) * 0.38;

          float shape = 1.0 - smoothstep(width * 0.35, width, abs(x));
          float vertical = smoothstep(0.0, 0.14, uv.y) * (1.0 - smoothstep(0.45, 1.0, uv.y + (n - 0.5) * 0.42));
          float alpha = clamp(shape * vertical * (0.72 + n * 0.65), 0.0, 1.0);
          if (alpha < 0.02) discard;

          vec3 coreCol = vec3(1.0, 0.96, 0.72);
          vec3 midCol = vec3(1.0, 0.48, 0.08);
          vec3 tipCol = vec3(0.75, 0.10, 0.02);
          vec3 col = mix(coreCol, midCol, smoothstep(0.08, 0.48, uv.y));
          col = mix(col, tipCol, smoothstep(0.50, 0.92, uv.y));
          gl_FragColor = vec4(col * 1.38, alpha * 0.90);
        }
      `,
    });

    const flameSpecs: Array<{ pos: [number, number, number]; rotY: number; w: number; h: number }> = [
      { pos: [0.02, 0.36, 0.0], rotY: Math.PI / 2, w: 0.92, h: 0.88 },
      { pos: [0.06, 0.32, 0.0], rotY: Math.PI / 2 + 0.52, w: 0.74, h: 0.78 },
      { pos: [0.06, 0.32, 0.0], rotY: Math.PI / 2 - 0.52, w: 0.74, h: 0.78 },
      { pos: [0.03, 0.27, -0.34], rotY: Math.PI / 2 + 0.25, w: 0.54, h: 0.64 },
      { pos: [0.03, 0.27, 0.34], rotY: Math.PI / 2 - 0.25, w: 0.54, h: 0.64 },
    ];
    for (const fs of flameSpecs) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(fs.w, fs.h), this.fireFlameMat);
      plane.position.set(fs.pos[0], fs.pos[1], fs.pos[2]);
      plane.rotation.y = fs.rotY;
      fireGroup.add(plane);
    }

    const sparkGeo = new THREE.BoxGeometry(0.024, 0.024, 0.024);
    const emberSparkMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(sparkGeo, emberSparkMat);
      const baseX = -0.05 + (i % 3) * 0.07;
      const baseZ = ((i / 11) - 0.5) * 0.82;
      mesh.position.set(baseX, 0.1, baseZ);
      fireGroup.add(mesh);
      this.fireEmbers.push({
        mesh,
        phase: (i / 12) * Math.PI * 2,
        speed: 0.55 + (i % 4) * 0.18,
        baseX,
        baseZ,
        sway: 0.06 + (i % 3) * 0.03,
      });
    }
    lobbyDecor.add(fireGroup);

    // 10. Classic Resident Evil Save-Desk Typewriter & Glowing Brass Kerosene Emergency Lantern on Reception Desk
    const enamelMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.28, metalness: 0.72, envMapIntensity: 1.3 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc5cdd4, roughness: 0.22, metalness: 0.90, envMapIntensity: 1.4 });
    const keycapMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.45, metalness: 0.15 });

    // Vintage 1938 mechanical typewriter on right side of Reception Desk (clear of Diary #1 at x=1.15)
    const typewriter = new THREE.Group();
    typewriter.name = 'LobbySaveTypewriter';
    typewriter.position.set(1.68, 1.15, -3.62);
    typewriter.rotation.y = -0.26;
    const twBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.30), enamelMat);
    twBody.position.y = 0.055;
    twBody.castShadow = true;
    typewriter.add(twBody);
    const twHood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.14), enamelMat);
    twHood.position.set(0, 0.13, -0.06);
    typewriter.add(twHood);
    const platen = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0x1f2124, roughness: 0.65 }));
    platen.rotation.z = Math.PI / 2;
    platen.position.set(0, 0.19, -0.09);
    typewriter.add(platen);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.11), chromeMat);
    lever.position.set(-0.21, 0.22, -0.04);
    typewriter.add(lever);
    // Cream hotel sheet rolled into typewriter carriage
    const twPaper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.20),
      new THREE.MeshStandardMaterial({ color: 0xe9dfc6, roughness: 0.85, side: THREE.DoubleSide })
    );
    twPaper.position.set(0, 0.26, -0.115);
    twPaper.rotation.x = -0.28;
    typewriter.add(twPaper);
    // Stepped vintage mechanical key rows
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 7; col++) {
        const key = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6), keycapMat);
        key.position.set(-0.12 + col * 0.04, 0.075 + row * 0.018, 0.11 - row * 0.035);
        typewriter.add(key);
      }
    }
    lobbyDecor.add(typewriter);

    // Warm Brass Kerosene Emergency Lantern on Reception Desk (left-center, clear of Mate & Ledger)
    const lantern = new THREE.Group();
    lantern.name = 'LobbyEmergencyLantern';
    lantern.position.set(-0.52, 1.15, -3.52);
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.102, 0.08, 12), brassMat);
    lBase.position.y = 0.04;
    lBase.castShadow = true;
    lantern.add(lBase);
    const lGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.072, 0.17, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffd28a,
        emissive: 0xff942e,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.78,
        roughness: 0.18,
      })
    );
    lGlass.position.y = 0.16;
    lantern.add(lGlass);
    this.lanternFlameMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const lWick = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 6), this.lanternFlameMat);
    lWick.position.y = 0.15;
    lantern.add(lWick);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.075, 12), brassMat);
    lCap.position.y = 0.275;
    lantern.add(lCap);
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12), brassMat);
    lRing.position.y = 0.34;
    lantern.add(lRing);
    lobbyDecor.add(lantern);

    // 11. Vintage 1950s wooden tabletop radio on the reception desk (beside the mate & thermos)
    const radioGroup = new THREE.Group();
    radioGroup.name = 'ReceptionVintageRadio';
    radioGroup.position.set(LOBBY_RADIO_POS[0], LOBBY_RADIO_POS[1], LOBBY_RADIO_POS[2]);
    radioGroup.rotation.y = 0.28;

    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.52, metalness: 0.08 });
    const bakeliteMat = new THREE.MeshStandardMaterial({ color: 0x19120e, roughness: 0.36, metalness: 0.14 });

    const radioBase = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.026, 0.24), darkWoodMat);
    radioBase.position.y = 0.013;
    radioBase.castShadow = true;
    radioBase.receiveShadow = true;
    radioGroup.add(radioBase);

    const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.255, 0.22), walnutMat);
    radioBody.position.y = 0.152;
    radioBody.castShadow = true;
    radioBody.receiveShadow = true;
    radioGroup.add(radioBody);

    const radioTop = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.024, 0.195), walnutMat);
    radioTop.position.y = 0.291;
    radioTop.castShadow = true;
    radioGroup.add(radioTop);

    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.21, 0.014), bakeliteMat);
    frontBezel.position.set(0, 0.155, 0.107);
    radioGroup.add(frontBezel);

    const grilleCanvas = document.createElement('canvas');
    grilleCanvas.width = 128;
    grilleCanvas.height = 96;
    const gctx = grilleCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#3d2d1d';
      gctx.fillRect(0, 0, 128, 96);
      gctx.fillStyle = '#5c462e';
      for (let y = 0; y < 96; y += 4) gctx.fillRect(0, y, 128, 2);
      gctx.fillStyle = '#2b1e12';
      for (let x = 0; x < 128; x += 6) gctx.fillRect(x, 0, 2, 96);
    }
    const grilleTex = new THREE.CanvasTexture(grilleCanvas);
    grilleTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(grilleTex);

    const speakerGrille = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.165),
      new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.9, metalness: 0.05 })
    );
    speakerGrille.position.set(-0.082, 0.156, 0.115);
    radioGroup.add(speakerGrille);

    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.008, 0.009), brassMat);
      slat.position.set(-0.082, 0.156 + i * 0.032, 0.117);
      radioGroup.add(slat);
    }

    const dialCanvas = document.createElement('canvas');
    dialCanvas.width = 160;
    dialCanvas.height = 80;
    const dctx = dialCanvas.getContext('2d');
    if (dctx) {
      const grad = dctx.createLinearGradient(0, 0, 160, 80);
      grad.addColorStop(0, '#c8721d');
      grad.addColorStop(0.5, '#f5b857');
      grad.addColorStop(1, '#b86218');
      dctx.fillStyle = grad;
      dctx.fillRect(0, 0, 160, 80);
      dctx.strokeStyle = '#331c0a';
      dctx.lineWidth = 5;
      dctx.strokeRect(3, 3, 154, 74);
      dctx.fillStyle = '#2d1607';
      dctx.fillRect(14, 44, 132, 2);
      for (let x = 18; x <= 142; x += 12) {
        const tall = (x - 18) % 24 === 0 ? 14 : 8;
        dctx.fillRect(x, 44 - tall, 2, tall);
      }
      dctx.font = 'bold 12px monospace';
      dctx.fillStyle = '#261205';
      dctx.fillText('550  840  1200', 18, 66);
      dctx.font = 'bold 10px serif';
      dctx.fillText('AM · BARILOCHE', 32, 21);
      dctx.fillStyle = '#b91c1c';
      dctx.fillRect(92, 12, 3, 56);
    }
    const dialTex = new THREE.CanvasTexture(dialCanvas);
    dialTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(dialTex);

    this.radioDialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      emissiveMap: dialTex,
      emissive: new THREE.Color(0xff9f38),
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.05,
    });
    const dialWindow = new THREE.Mesh(new THREE.PlaneGeometry(0.148, 0.088), this.radioDialMat);
    dialWindow.position.set(0.112, 0.194, 0.116);
    radioGroup.add(dialWindow);

    const dialFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.008, 0.01), brassMat);
    dialFrameTop.position.set(0.112, 0.240, 0.117);
    radioGroup.add(dialFrameTop);
    const dialFrameBot = dialFrameTop.clone();
    dialFrameBot.position.y = 0.148;
    radioGroup.add(dialFrameBot);

    const knobGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.024, 14);
    knobGeo.rotateX(Math.PI / 2);
    const knobCapGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.027, 10);
    knobCapGeo.rotateX(Math.PI / 2);
    for (const kx of [0.068, 0.152]) {
      const knob = new THREE.Mesh(knobGeo, bakeliteMat);
      knob.position.set(kx, 0.092, 0.120);
      radioGroup.add(knob);
      const cap = new THREE.Mesh(knobCapGeo, brassMat);
      cap.position.set(kx, 0.092, 0.121);
      radioGroup.add(cap);
    }

    const pilotLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa3b })
    );
    pilotLamp.position.set(0.110, 0.092, 0.118);
    radioGroup.add(pilotLamp);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, 0.36, 8), chromeMat);
    antenna.position.set(-0.175, 0.44, -0.075);
    antenna.rotation.z = 0.16;
    antenna.rotation.x = -0.10;
    radioGroup.add(antenna);
    const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), chromeMat);
    antennaTip.position.set(-0.204, 0.615, -0.093);
    radioGroup.add(antennaTip);

    lobbyDecor.add(radioGroup);

    this.scene.add(lobbyDecor);
  }

  private buildAllRoomsStorytelling(
    RAPIER: typeof RAPIER_TYPE,
    propTemplates: Map<string, THREE.Object3D>
  ): void {
    const story = new THREE.Group();
    story.name = 'HotelStorytellingAndAtmosphere';

    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2b1910, roughness: 0.72, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc49b56, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.35 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xc8d1d9, roughness: 0.22, metalness: 0.90, envMapIntensity: 1.4 });
    const chinaMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.32, metalness: 0.05 });
    const wineGlassMat = new THREE.MeshStandardMaterial({ color: 0x5c1118, roughness: 0.16, metalness: 0.12, envMapIntensity: 1.3 });
    const wroughtIronMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.44, metalness: 0.84, envMapIntensity: 1.1 });

    // --- 1. FROSTED PATAGONIAN BLIZZARD WINDOWS & MOONLIGHT SHAFTS ACROSS ALL 5 ROOMS ---
    // Lobby: Hero North-East Lake Nahuel Huapi bay window + South snow-buried veranda porch window (env_lobby_window)
    this.addAlpineWindow(story, 4.1, 2.38, -5.86, 0, 2.25, 1.85, true, 'lake');
    this.addAlpineWindow(story, -3.2, 2.38, 5.86, Math.PI, 2.4, 1.85, true, 'porch');

    // West Corridor: North blizzard window looking into dense cypress pine forest
    this.addAlpineWindow(story, -21.8, 2.28, -3.06, 0, 1.8, 1.55, true, 'forest');

    // Patagonian Dining Hall: Twin tall north windows overlooking Lake Nahuel Huapi & Andes!
    this.addAlpineWindow(story, -25.8, 2.42, -25.86, 0, 2.15, 1.95, true, 'lake');
    this.addAlpineWindow(story, -18.2, 2.42, -25.86, 0, 2.15, 1.95, true, 'lake');

    // East Stairway Gallery: North pine forest & South veranda porch storm windows
    this.addAlpineWindow(story, 17.4, 2.28, -3.46, 0, 1.75, 1.55, true, 'forest');
    this.addAlpineWindow(story, 24.8, 2.28, 3.46, Math.PI, 1.75, 1.55, false, 'porch');

    // Manager's Study: Tall frosted north window looking at jagged granite Andean spires
    this.addAlpineWindow(story, 19.6, 2.32, -24.86, 0, 2.05, 1.78, true, 'ridge');

    // --- 2. SPECULAR MELTED-SNOW PUDDLES, ANDEAN FROST RIME & BLOOD/DRAG FLOOR DECALS ---
    const puddleTex = createPuddleOrFrostTexture('puddle');
    const frostTex = createPuddleOrFrostTexture('frost');
    this.textures.push(puddleTex, frostTex);

    const puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.05,
      metalness: 0.14,
      envMapIntensity: 1.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const frostMat = new THREE.MeshStandardMaterial({
      map: frostTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.34,
      metalness: 0.06,
      envMapIntensity: 1.15,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const puddleSpots: Array<[number, number, number, number]> = [
      // Lobby entrance & beneath north-east storm window
      [0.35, 4.45, 2.1, 0.25],
      [-2.8, 4.7, 1.65, -0.4],
      [3.85, -4.3, 1.55, 0.7],
      // West Corridor meltwater near storm window
      [-21.8, -1.8, 1.4, 0.15],
      // East Gallery wet melted snow tracked in near gallery side table
      [21.6, 1.45, 1.55, -0.5],
      [17.6, -2.1, 1.3, 0.4],
      // Manager's Study near north window
      [19.5, -23.4, 1.45, 0.2],
    ];
    for (const [px, pz, sc, ry] of puddleSpots) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), puddleMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = ry;
      m.position.set(px, 0.018, pz);
      m.receiveShadow = true;
      story.add(m);
    }

    const frostSpots: Array<[number, number, number, number]> = [
      // Creeping frost beneath windows & surrounding the Study specimen table
      [4.1, -5.25, 1.8, 0.1],
      [-3.2, 5.25, 2.1, -0.2],
      [-25.8, -25.1, 1.9, 0.3],
      [-18.2, -25.1, 1.9, -0.3],
      [17.8, -23.4, 2.2, 0.45], // Creeping frost around shattered glacier phial
      [19.6, -24.2, 1.7, 0.0],
    ];
    for (const [fx, fz, sc, ry] of frostSpots) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), frostMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = ry;
      m.position.set(fx, 0.020, fz);
      story.add(m);
    }

    // Dried crimson bloodstain floor decals across ALL 5 hotel rooms
    const bloodCanvas = document.createElement('canvas');
    bloodCanvas.width = 128;
    bloodCanvas.height = 128;
    const bctx = bloodCanvas.getContext('2d');
    if (bctx) {
      bctx.clearRect(0, 0, 128, 128);
      const drawBlob = (cx: number, cy: number, r: number, a: number) => {
        const g = bctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
        g.addColorStop(0, `rgba(68, 7, 9, ${a})`);
        g.addColorStop(0.65, `rgba(92, 12, 14, ${a * 0.78})`);
        g.addColorStop(1, 'rgba(55, 6, 8, 0)');
        bctx.fillStyle = g;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      };
      drawBlob(64, 64, 42, 0.92);
      drawBlob(42, 52, 24, 0.78);
      drawBlob(88, 76, 22, 0.72);
      drawBlob(30, 86, 12, 0.65);
      drawBlob(96, 40, 10, 0.62);
      drawBlob(68, 102, 14, 0.65);
    }
    const bloodTex = new THREE.CanvasTexture(bloodCanvas);
    bloodTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(bloodTex);
    const bloodMat = new THREE.MeshStandardMaterial({
      map: bloodTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.22,
      metalness: 0.08,
      envMapIntensity: 1.2,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const bloodSpots: Array<[number, number, number, number]> = [
      // Lobby
      [-2.8, -1.65, 1.35, 0.3],
      [-5.1, -0.35, 1.1, 1.4],
      [0.4, -2.35, 0.95, 2.1],
      [2.6, 2.0, 1.25, -0.8],
      [-1.4, 0.8, 0.85, 0.9],
      // West Corridor trail from shattered vase toward Dining Hall
      [-20.6, -1.45, 1.15, 0.5],
      [-23.6, -0.55, 1.25, 1.2],
      [-26.0, -2.05, 1.05, -0.6],
      // Dining Hall chaos near banquet tables
      [-21.8, -19.5, 1.35, 0.2],
      [-18.2, -22.2, 1.15, -1.1],
      // East Gallery struggle near Study door & watch chair
      [22.4, -0.8, 1.10, 0.7],
      [26.1, -2.2, 1.25, -0.4],
      // Manager's Study
      [21.6, -21.2, 1.15, 0.8],
    ];
    for (const [bx, bz, scale, ry] of bloodSpots) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), bloodMat);
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = ry;
      decal.position.set(bx, 0.025, bz);
      story.add(decal);
    }

    // --- 3. WEST TIMBER CORRIDOR STORYTELLING PROPS ---
    // Cracked Cerro Catedral oil painting (env_west_painting at [-22.8, -2.85])
    const catedralTex = this.artTextures.catedral_cracked;
    const westFrame = new THREE.Group();
    westFrame.position.set(-23.6, 2.15, -3.05);
    westFrame.rotation.z = 0.09;
    westFrame.add(new THREE.Mesh(new THREE.BoxGeometry(1.54, 1.08, 0.06), darkWoodMat));
    const westArt = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.90),
      new THREE.MeshStandardMaterial({ map: catedralTex, roughness: 0.48 })
    );
    westArt.position.z = 0.036;
    westFrame.add(westArt);
    story.add(westFrame);

    // Directional brass corridor sign above Dining Hall door
    const diningSignTex = this.artTextures.signDining;
    const diningPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.72, 0.05),
      new THREE.MeshStandardMaterial({ map: diningSignTex, roughness: 0.42, metalness: 0.30 })
    );
    diningPlaque.position.set(-26.2, 2.86, -3.06);
    story.add(diningPlaque);

    // Shattered porcelain vase shards beside west_table_1 ([-20.5, -2.4])
    const shardMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.08 });
    const shardCoords: Array<[number, number, number]> = [
      [-19.75, -2.35, 0.4],
      [-19.55, -2.12, 1.3],
      [-19.95, -2.02, -0.8],
      [-19.62, -2.55, 2.1],
    ];
    for (const [sx, sz, ry] of shardCoords) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.035, 3), shardMat);
      shard.position.set(sx, 0.02, sz);
      shard.rotation.y = ry;
      story.add(shard);
    }

    // Silver room-service tray with cloche & cold teapot on west_table_2 ([-25.5, 2.4] - offset from herb)
    const tray = new THREE.Group();
    tray.position.set(-25.85, 0.78, 2.42);
    tray.add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.015, 16), silverMat));
    const cloche = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), silverMat);
    cloche.position.set(-0.02, 0.01, 0);
    tray.add(cloche);
    story.add(tray);

    // Overturned suitcase barricade tucked at far west dead-end corner (zero path obstruction)
    const westBag = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.24, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x4d2e1c, roughness: 0.72 })
    );
    westBag.position.set(-28.2, 0.12, 2.25);
    westBag.rotation.y = 0.55;
    westBag.castShadow = true;
    story.add(westBag);

    // --- 4. PATAGONIAN DINING HALL STORYTELLING PROPS ---
    // Tableware, overturned wine bottles, red wine spill & brass candelabras on both Banquet Tables
    const addDiningSetting = (tx: number, tz: number, rotY = 0) => {
      const s = new THREE.Group();
      s.position.set(tx, 0.80, tz);
      s.rotation.y = rotY;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.018, 14), chinaMat);
      s.add(plate);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.09, 10), wineGlassMat);
      cup.position.set(0.16, 0.045, 0.06);
      s.add(cup);
      story.add(s);
    };
    // West Banquet Table ([-23.8, -20.2], Study Key at center [-23.8, -20.2]) -> dress ends cleanly
    addDiningSetting(-23.5, -21.45, 0.2);
    addDiningSetting(-24.1, -18.95, -0.35);
    // East Banquet Table ([-19.4, -21.8], Diary #4 at [-19.4, -21.2]) -> dress ends cleanly
    addDiningSetting(-19.1, -23.05, 0.15);
    addDiningSetting(-19.7, -20.35, -0.2);

    // Brass dining candelabras at table corners
    const addCandelabra = (cx: number, cy: number, cz: number) => {
      const c = new THREE.Group();
      c.position.set(cx, cy, cz);
      c.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.04, 10), brassMat));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.28, 8), brassMat);
      stem.position.y = 0.15;
      c.add(stem);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.016, 0.016), brassMat);
      cross.position.y = 0.24;
      c.add(cross);
      const waxMat = new THREE.MeshStandardMaterial({ color: 0xe7dec8, roughness: 0.72 });
      for (const ox of [-0.10, 0, 0.10]) {
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.09, 8), waxMat);
        candle.position.set(ox, 0.295, 0);
        c.add(candle);
      }
      story.add(c);
    };
    addCandelabra(-23.8, 0.80, -21.65);
    addCandelabra(-19.4, 0.80, -23.15);

    // Mendoza Malbec bottles & tarnished silver ice bucket on Dining Sideboard ([-27.2, -17.0], ammo at center)
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x16291a, roughness: 0.18, metalness: 0.15, envMapIntensity: 1.4 });
    for (let i = 0; i < 3; i++) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.26, 8), bottleMat);
      bottle.position.set(-27.22 + (i % 2) * 0.06, 0.91, -17.36 + i * 0.08);
      story.add(bottle);
    }
    const iceBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.20, 12), silverMat);
    iceBucket.position.set(-27.18, 0.88, -16.64);
    story.add(iceBucket);

    // Tipped chair near East Banquet Table for outbreak dinner chaos
    const chairTpl = propTemplates.get('WoodenChair');
    if (chairTpl) {
      const diningTipped = chairTpl.clone(true);
      diningTipped.position.set(-18.1, 0.25, -20.5);
      diningTipped.rotation.set(Math.PI / 2 - 0.12, -0.85, 0.25);
      story.add(diningTipped);
    }

    // Cold grey ash pile inside the Dining Hall fireplace ([-22.0, -25.1])
    const ashPile = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 6),
      new THREE.MeshStandardMaterial({ color: 0x52565c, roughness: 0.98 })
    );
    ashPile.scale.set(1.3, 0.25, 0.75);
    ashPile.position.set(-22.0, 0.18, -24.95);
    story.add(ashPile);

    // Wrought-iron alpine lodge chandelier high overhead in Dining Hall (y=3.55 -> zero camera obstruction)
    const chandelier = new THREE.Group();
    chandelier.position.set(-21.8, 3.55, -20.8);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6), wroughtIronMat);
    chain.position.y = 0.42;
    chandelier.add(chain);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.032, 8, 24), wroughtIronMat);
    hoop.rotation.x = Math.PI / 2;
    chandelier.add(hoop);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.025, 0.025), wroughtIronMat);
      spoke.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
      spoke.rotation.y = -a;
      chandelier.add(spoke);
      const candleGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: 0xf4ead2, emissive: 0xff9a38, emissiveIntensity: 0.65, roughness: 0.6 })
      );
      candleGlow.position.set(Math.cos(a) * 0.85, 0.09, Math.sin(a) * 0.85);
      chandelier.add(candleGlow);
    }
    story.add(chandelier);

    // --- 5. EAST STAIRWAY GALLERY STORYTELLING PROPS ---
    // Stern 1938 Founders' Portrait (env_east_portrait at [22.0, -3.2])
    const foundersTex = this.artTextures.founders;
    const foundersGroup = new THREE.Group();
    foundersGroup.position.set(22.1, 2.25, -3.45);
    foundersGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.70, 1.24, 0.07), darkWoodMat));
    foundersGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.06, 0.075), brassMat));
    const foundersArt = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.96),
      new THREE.MeshStandardMaterial({ map: foundersTex, roughness: 0.56 })
    );
    foundersArt.position.z = 0.042;
    foundersGroup.add(foundersArt);
    story.add(foundersGroup);

    // Engraved "ADMINISTRACIÓN" plaque above the locked Study door ([26.2, -3.48])
    const adminSignTex = this.artTextures.signAdmin;
    const adminPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.72, 0.05),
      new THREE.MeshStandardMaterial({ map: adminSignTex, roughness: 0.40, metalness: 0.34 })
    );
    adminPlaque.position.set(26.2, 2.86, -3.46);
    story.add(adminPlaque);

    // Brass candlestick & snow-soaked wool scarf on Gallery Side Table ([22.0, 2.7] - offset from First-Aid Spray)
    addCandelabra(22.38, 0.78, 2.70);
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.035, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.88 })
    );
    scarf.position.set(21.65, 0.80, 2.68);
    scarf.rotation.y = 0.35;
    story.add(scarf);

    // Makeshift barricade wooden crate tucked against far east dead-end wall
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.62, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x4b3320, roughness: 0.86 })
    );
    crate.position.set(28.25, 0.31, -1.6);
    crate.rotation.y = 0.18;
    crate.castShadow = true;
    story.add(crate);
    this.physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(0.38, 0.32, 0.34).setTranslation(28.25, 0.31, -1.6)
    );

    // --- 6. MANAGER'S STUDY STORYTELLING PROPS ---
    // Tall mahogany bookshelf loaded with dark leather ledgers along north-east wall
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(25.2, 0, -24.58);
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.1, 0.46), darkWoodMat);
    shelfBack.position.y = 1.55;
    shelfBack.castShadow = true;
    shelfBack.receiveShadow = true;
    shelfGroup.add(shelfBack);
    const bookColors = [0x4a1d19, 0x1e3528, 0x263245, 0x5c3e1e, 0x3b2a22];
    const bookMats = bookColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.76 }));
    for (let row = 0; row < 4; row++) {
      const y = 0.55 + row * 0.62;
      for (let b = 0; b < 9; b++) {
        const bh = 0.24 + ((row * 5 + b * 3) % 4) * 0.035;
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.16, bh, 0.26), bookMats[(row + b) % bookMats.length]);
        book.position.set(-0.78 + b * 0.195, y + bh * 0.5, 0.13);
        shelfGroup.add(book);
      }
    }
    story.add(shelfGroup);
    this.physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(1.06, 1.55, 0.24).setTranslation(25.2, 1.55, -24.58)
    );

    // Classic green-glass brass banker's lamp & smashed shortwave radio on Director's Desk ([23.2, -22.2])
    const bankerLamp = new THREE.Group();
    bankerLamp.position.set(22.42, 0.80, -22.45);
    bankerLamp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 12), brassMat));
    const blStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.30, 8), brassMat);
    blStem.position.y = 0.16;
    bankerLamp.add(blStem);
    const blShade = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.09, 0.13),
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        emissive: 0x22c55e,
        emissiveIntensity: 0.85,
        roughness: 0.24,
      })
    );
    blShade.position.set(0, 0.32, 0.02);
    blShade.rotation.x = 0.25;
    bankerLamp.add(blShade);
    story.add(bankerLamp);

    // Smashed expedition shortwave radio on right end of Director's Desk
    const smashedRadio = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.20, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.56, metalness: 0.45 })
    );
    smashedRadio.position.set(24.0, 0.90, -22.38);
    smashedRadio.rotation.set(0.08, -0.35, -0.14);
    story.add(smashedRadio);

    // Frost-rimmed glacier specimen clamp & shattered phial on Specimen Table ([17.6, -23.6] - offset from ammo)
    const clampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 12), silverMat);
    clampBase.position.set(17.24, 0.81, -23.76);
    story.add(clampBase);
    const frostPhial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10),
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.72,
        roughness: 0.16,
      })
    );
    frostPhial.position.set(17.24, 0.93, -23.76);
    frostPhial.rotation.z = 0.42;
    story.add(frostPhial);

    // Dying residual orange embers among grey coals in the Study Hearth ([26.7, -19.8])
    this.studyEmberMat = new THREE.MeshBasicMaterial({ color: 0xd9380c, transparent: true, opacity: 0.85 });
    const studyCoals = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), this.studyEmberMat);
    studyCoals.scale.set(0.6, 0.22, 1.35);
    studyCoals.position.set(26.55, 0.26, -19.8);
    story.add(studyCoals);

    this.scene.add(story);
  }

  updateRoomLighting(roomId: RoomId): void {
    const room = ROOMS[roomId];
    const profile = ROOM_LIGHT_PROFILES[roomId];
    const [cx, , cz] = room.center;
    const [w, h, d] = room.size;

    this.activeRoom = roomId;
    this.inLobby = roomId === 'lobby';

    // Synchronize scene fog and cold breath mist fog per room
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(profile.fogColor);
      this.scene.fog.density = profile.fogDensity;
    }
    this.scene.background = new THREE.Color(profile.fogColor);
    this.coldBreath.setFog(profile.fogColor, profile.fogDensity);

    // Recenter volumetric dust motes volume onto active room
    this.dustMotesMat.uniforms.uRoomCenter.value.set(cx, 0, cz);
    this.dustMotesMat.uniforms.uRoomSize.value.set(w - 0.8, h - 0.4, d - 0.8);
    if (profile.hearthLight) {
      this.dustMotesMat.uniforms.uHearthPos.value.set(
        profile.hearthLight.pos[0],
        profile.hearthLight.pos[1] + 0.4,
        profile.hearthLight.pos[2]
      );
      this.dustMotesMat.uniforms.uHearthStrength.value = this.inLobby ? 1.0 : 0.35;
    } else {
      this.dustMotesMat.uniforms.uHearthStrength.value = 0.0;
    }

    // Apply per-room chiaroscuro hemisphere & cold Patagonian blizzard directional key light
    this.hemiLight.color.setHex(profile.hemiSky);
    this.hemiLight.groundColor.setHex(profile.hemiGround);
    this.hemiLight.intensity = profile.hemiIntensity;

    this.dirLight.color.setHex(profile.dirColor);
    this.dirLight.intensity = profile.dirIntensity;
    this.dirLight.position.set(
      cx + profile.dirOffset[0],
      profile.dirOffset[1],
      cz + profile.dirOffset[2]
    );
    this.dirLight.target.position.set(cx, 0, cz);
    this.dirLight.target.updateMatrixWorld();

    // Move pooled warm interior point lights to this room's sconces / hearth (strictly <= 4 dynamic lights)
    for (let i = 0; i < this.sconceLights.length; i++) {
      const light = this.sconceLights[i];
      if (profile.hearthLight && i === 1) {
        light.color.setHex(profile.hearthLight.color);
        light.distance = profile.hearthLight.distance;
        light.decay = 1.5;
        light.position.set(
          profile.hearthLight.pos[0],
          profile.hearthLight.pos[1],
          profile.hearthLight.pos[2]
        );
        light.intensity = profile.hearthLight.baseIntensity;
        continue;
      }
      light.color.setHex(profile.sconceColor);
      light.distance = profile.sconceDistance;
      light.decay = 1.6;
      const sc = room.sconces[i];
      if (sc) {
        light.position.set(sc.pos[0], sc.pos[1] - 0.12, sc.pos[2]);
        light.intensity = profile.sconceIntensity;
      } else {
        light.intensity = 0;
      }
    }
  }

  spawnBloodBurst(x: number, y: number, z: number, count = 6): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      p.mesh.scale.setScalar(0.75 + Math.random() * 0.65);
      p.vel.set(
        (Math.random() - 0.5) * 3.4,
        1.0 + Math.random() * 2.1,
        (Math.random() - 0.5) * 3.4
      );
      p.life = p.maxLife;
      spawned++;
      if (spawned >= count) break;
    }
  }

  spawnSparkBurst(x: number, y: number, z: number): void {
    let spawned = 0;
    for (const p of this.sparkParticles) {
      if (p.life > 0) continue;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 2.8,
        0.8 + Math.random() * 1.6,
        (Math.random() - 0.5) * 2.8
      );
      p.life = p.maxLife;
      spawned++;
      if (spawned >= 4) break;
    }
  }

  setAimLaser(visible: boolean, start?: THREE.Vector3, end?: THREE.Vector3, lockedOn = false): void {
    this.aimLaser.visible = visible;
    this.aimDot.visible = visible;
    if (!visible || !start || !end) return;
    const posAttr = this.aimLaser.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, start.x, start.y, start.z);
    posAttr.setXYZ(1, end.x, end.y, end.z);
    posAttr.needsUpdate = true;
    this.aimLaserMat.opacity = lockedOn ? 0.85 : 0.42;
    this.aimDot.position.copy(end);
    this.aimDot.scale.setScalar(lockedOn ? 1.35 : 0.85);
  }

  showBulletTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const posAttr = this.bulletTracer.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, start.x, start.y, start.z);
    posAttr.setXYZ(1, end.x, end.y, end.z);
    posAttr.needsUpdate = true;
    this.bulletTracer.visible = true;
    this.tracerTimer = 0.065;
  }

  setProMode(enabled: boolean): void {
    this.proMode = enabled;
    if (this.diaryPageMat) {
      this.diaryPageMat.emissiveIntensity = enabled ? 0 : 0.24;
    }
    for (const entry of this.pickupHighlightMats) {
      entry.mat.emissiveIntensity = enabled ? 0 : entry.baseEmissive;
    }
    for (const d of this.diaries) {
      if (enabled) {
        d.glint.visible = false;
        d.ring.visible = false;
      }
    }
    for (const pk of this.pickups) {
      if (enabled && !pk.collected) {
        pk.group.position.y = (pk.group.userData.groundedY as number) ?? pk.def.pos[1];
      }
    }
  }

  tickVfx(dt: number, elapsed: number): void {
    // Animate frosted alpine storm windows & volumetric dust motes (synced to player's flashlight cone)
    for (const wMat of Object.values(this.blizzardWindowMats)) {
      wMat.uniforms.uTime.value = elapsed;
    }
    this.dustMotesMat.uniforms.uTime.value = elapsed;
    this.dustMotesMat.uniforms.uFlashPos.value.copy(this.flashlight.position);
    this.tmpFlashDir.subVectors(this.flashlightTarget.position, this.flashlight.position);
    if (this.tmpFlashDir.lengthSq() > 1e-5) {
      this.tmpFlashDir.normalize();
      this.dustMotesMat.uniforms.uFlashDir.value.copy(this.tmpFlashDir);
    }

    // Keep all pickups grounded & still on their surfaces (color highlight only in Standard Mode)
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      pk.group.position.y = (pk.group.userData.groundedY as number) ?? pk.def.pos[1];
    }

    // Animate unread diary page glints (completely hidden in Pro Mode)
    for (const d of this.diaries) {
      const showGlint = !d.collected && !this.proMode;
      d.glint.visible = showGlint;
      d.ring.visible = showGlint;
      if (showGlint) {
        d.glint.position.y = 0.21 + Math.sin(elapsed * 2.8 + d.def.pageNumber) * 0.04;
        d.glint.rotation.y = elapsed * 2.1;
        const pulse = 0.85 + Math.sin(elapsed * 3.4 + d.def.pageNumber) * 0.18;
        d.ring.scale.setScalar(pulse);
      }
    }

    // Bullet tracer decay
    if (this.tracerTimer > 0) {
      this.tracerTimer -= dt;
      if (this.tracerTimer <= 0) {
        this.bulletTracer.visible = false;
      }
    }

    const profile = ROOM_LIGHT_PROFILES[this.activeRoom];

    // Sconce lighting modulation (organic candle sway or East Gallery generator brownout flicker)
    for (let i = 0; i < this.sconceLights.length; i++) {
      if (profile.hearthLight && i === 1) continue;
      const light = this.sconceLights[i];
      if (light.intensity <= 0 && profile.sconceIntensity <= 0) continue;

      if (profile.flickerMode === 'generator') {
        // Dramatic East Wing straining-generator power dips
        const wave = Math.sin(elapsed * 2.3 + i * 1.9);
        const dip = wave > 0.82 ? (Math.sin(elapsed * 43.0 + i * 7.0) > 0 ? 0.25 : 0.85) : 1.0;
        const flutter = 0.94 + Math.sin(elapsed * 14.0 + i * 3.1) * 0.06;
        light.intensity = profile.sconceIntensity * dip * flutter;
        const bulb = this.eastSconceBulbs[i];
        if (bulb) bulb.emissiveIntensity = 1.25 * dip * flutter;
      } else {
        light.intensity = profile.sconceIntensity + Math.sin(elapsed * 6.8 + i * 2.1) * 0.55;
      }
    }

    // Lobby fireplace flames, embers, kerosene lantern & hearth point light
    if (this.fireFlameMat) {
      this.fireFlameMat.uniforms.uTime.value = elapsed;
    }
    if (this.fireEmberMat) {
      const pulse = 0.82 + Math.sin(elapsed * 5.2) * 0.12 + Math.sin(elapsed * 11.7) * 0.06;
      this.fireEmberMat.color.setRGB(1.0, 0.30 + pulse * 0.12, 0.05);
    }
    if (this.lanternFlameMat && this.inLobby) {
      const lp = 0.9 + Math.sin(elapsed * 11.5) * 0.08 + Math.sin(elapsed * 19.0) * 0.04;
      this.lanternFlameMat.color.setRGB(1.0, 0.84 * lp, 0.52 * lp);
    }
    if (this.radioDialMat && this.inLobby) {
      this.radioDialMat.emissiveIntensity =
        1.22 + Math.sin(elapsed * 6.4) * 0.08 + Math.sin(elapsed * 21.3) * 0.03;
    }

    if (this.inLobby) {
      const hearthLight = this.sconceLights[1];
      if (hearthLight && profile.hearthLight) {
        const flicker =
          Math.sin(elapsed * 9.4) * 2.3 +
          Math.sin(elapsed * 16.8 + 1.1) * 1.35 +
          Math.sin(elapsed * 27.3 + 2.4) * 0.72;
        hearthLight.intensity = profile.hearthLight.baseIntensity + flicker;
        hearthLight.position.set(
          profile.hearthLight.pos[0] + Math.sin(elapsed * 13.1) * 0.045,
          profile.hearthLight.pos[1] + Math.sin(elapsed * 19.3) * 0.038,
          profile.hearthLight.pos[2] + Math.cos(elapsed * 11.2) * 0.045
        );
      }
      for (const em of this.fireEmbers) {
        const life = ((elapsed * em.speed + em.phase) % 1 + 1) % 1;
        em.mesh.position.set(
          em.baseX + Math.sin(elapsed * 4.5 + em.phase) * em.sway,
          0.08 + life * 1.05,
          em.baseZ + Math.cos(elapsed * 3.8 + em.phase * 1.3) * em.sway
        );
        const s = (1.0 - life) * (0.75 + 0.35 * Math.sin(elapsed * 18 + em.phase));
        em.mesh.scale.setScalar(Math.max(0.01, s));
      }
    } else if (this.activeRoom === 'study' && profile.hearthLight) {
      // Faint dying coal pulse in Manager's Study hearth
      const coalPulse = 0.78 + Math.sin(elapsed * 3.1) * 0.16 + Math.sin(elapsed * 7.4) * 0.06;
      const hearthLight = this.sconceLights[1];
      if (hearthLight) hearthLight.intensity = profile.hearthLight.baseIntensity * coalPulse;
      if (this.studyEmberMat) this.studyEmberMat.color.setRGB(0.95 * coalPulse, 0.24 * coalPulse, 0.05);
    }

    // Update blood particles
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
      } else {
        p.vel.y -= 9.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
    }

    // Update spark particles
    for (const p of this.sparkParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
      } else {
        p.vel.y -= 9.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
    }
  }
}
