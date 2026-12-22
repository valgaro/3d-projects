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
}

/** Procedural stained/weathered fabric texture for zombie garments. */
function makeZombieClothTexture(
  baseHex: string,
  accentHex: string,
  opts: { bloodCount?: number; frost?: boolean; buttons?: boolean } = {}
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  let s = baseHex.charCodeAt(1) * 97 + (opts.bloodCount || 12) * 31;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Fabric noise & grime
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(18, 16, 14, ${0.08 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 256, 5 + rand() * 22, 4 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized frost/snow dust
  if (opts.frost) {
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(220, 234, 245, ${0.12 + rand() * 0.22})`;
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 2 + rand() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stylized dark blood splatters
  const bc = opts.bloodCount ?? 22;
  for (let i = 0; i < bc; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(110, 14, 14, 0.85)');
    g.addColorStop(0.65, 'rgba(72, 10, 10, 0.50)');
    g.addColorStop(1, 'rgba(55, 10, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle accent trim stripes
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 248, 256, 8);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rigged Quaternius Zombie Controller for Bariloche Outbreak:
 *  - 'staff': Alpine Hotel Bellhop / Concierge (Business_Man.glb styled in torn bloody burgundy/gold uniform + tilted bellhop cap)
 *  - 'guest': Bariloche Winter Ski Tourist (Adventurer.glb with 3D backpack styled in torn bloody teal/orange ski parka + pom-pom beanie & cracked goggles)
 *  - Drives real skeletal AnimationMixer clips (Idle, Walk, Punch, HitRecieve, Death) + eerie zombie hunch/arm-reach overlay
 */
export class ZombieSkeletalRig {
  readonly root: THREE.Group;
  readonly meshes: THREE.Mesh[] = [];
  readonly eyeMaterials: THREE.MeshStandardMaterial[] = [];

  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private activeClip = '';
  private deadPlayed = false;
  private staggerPlayed = false;

  private readonly upperArmL: THREE.Object3D | null = null;
  private readonly upperArmR: THREE.Object3D | null = null;
  private readonly torso: THREE.Object3D | null = null;
  private readonly head: THREE.Object3D | null = null;

  private reachBlend = 0;

  constructor(
    variant: 'staff' | 'guest',
    templateScene: THREE.Object3D,
    sourceClips: THREE.AnimationClip[],
    contactShadowMat: THREE.ShaderMaterial
  ) {
    this.root = new THREE.Group();
    this.root.name = variant === 'staff' ? 'ZombieHotelStaff' : 'ZombieWinterTourist';

    const model = SkeletonUtils.clone(templateScene);

    // Pre-build garment textures
    const staffJacketTex = variant === 'staff' ? makeZombieClothTexture('#6e1d2a', '#d4af37', { bloodCount: 28, frost: true }) : null;
    const touristParkaTex = variant === 'guest' ? makeZombieClothTexture('#2b7d96', '#d96b27', { bloodCount: 24, frost: true }) : null;
    const darkTrouserTex = makeZombieClothTexture('#25282e', '#14161a', { bloodCount: 14, frost: true });

    const undeadSkinColor = variant === 'staff' ? '#8c9b82' : '#85967e';

    // Clone & style every material cleanly per mesh
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;

      const meshName = child.name;
      const srcMats = Array.isArray(child.material) ? child.material : [child.material];
      const newMats = srcMats.map((m) => {
        const mat = (m instanceof THREE.MeshStandardMaterial ? m.clone() : new THREE.MeshStandardMaterial()) as THREE.MeshStandardMaterial;
        const mn = (m?.name || '').toLowerCase();

        if (mn === 'skin') {
          mat.color.set(undeadSkinColor);
          mat.roughness = 0.78;
          mat.metalness = 0.02;
        } else if (mn === 'eye') {
          mat.color.set('#f4f0a8');
          mat.emissive.set('#ebe68c');
          mat.emissiveIntensity = 1.35;
          mat.roughness = 0.15;
          this.eyeMaterials.push(mat);
        } else if (mn === 'hair' || mn === 'eyebrows') {
          mat.color.set(variant === 'staff' ? '#241f1c' : '#524f4a');
          mat.roughness = 0.88;
        } else if (variant === 'staff') {
          // Business_Man.glb -> Alpine Hotel Staff Bellhop
          if (meshName.includes('Legs')) {
            mat.color.set('#ffffff');
            mat.map = darkTrouserTex;
            mat.roughness = 0.9;
          } else if (mn === 'suit') {
            mat.color.set('#ffffff');
            mat.map = staffJacketTex;
            mat.roughness = 0.82;
          } else if (mn === 'white') {
            mat.color.set('#beb8aa');
            mat.roughness = 0.88;
          } else if (mn === 'tie') {
            mat.color.set('#261418');
            mat.roughness = 0.8;
          } else if (mn === 'black') {
            mat.color.set('#1e1d1f');
            mat.roughness = 0.62;
          }
        } else {
          // Adventurer.glb -> Bariloche Winter Ski Tourist
          if (meshName.includes('Backpack')) {
            if (mn === 'gold') {
              mat.color.set('#8c7a48');
              mat.metalness = 0.5;
            } else {
              mat.color.set(mn === 'brown' ? '#434a36' : '#535b42');
              mat.roughness = 0.9;
            }
          } else if (meshName.includes('Legs')) {
            mat.color.set('#ffffff');
            mat.map = darkTrouserTex;
            mat.roughness = 0.88;
          } else if (meshName.includes('Feet')) {
            mat.color.set(mn === 'black' ? '#2f2722' : '#55463a');
            mat.roughness = 0.85;
          } else if (mn === 'green') {
            mat.color.set('#ffffff');
            mat.map = touristParkaTex;
            mat.roughness = 0.78;
          } else if (mn === 'lightgreen') {
            mat.color.set('#cc6224');
            mat.roughness = 0.78;
          }
        }
        mat.needsUpdate = true;
        return mat;
      });

      child.material = Array.isArray(child.material) ? newMats : newMats[0];
      this.meshes.push(child);
    });

    // Normalize height (~1.84m) and ground feet at y = 0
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
    const shadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowDecal = new THREE.Mesh(shadowGeo, contactShadowMat);
    shadowDecal.position.y = 0.02;
    this.root.add(shadowDecal);

    // Find key bones (GLTFLoader sanitizes dots: UpperArm.L -> UpperArmL)
    const findBone = (...names: string[]): THREE.Object3D | null => {
      for (const n of names) {
        const obj = model.getObjectByName(n);
        if (obj) return obj;
      }
      return null;
    };

    this.head = findBone('Head');
    this.torso = findBone('Chest', 'Torso', 'Abdomen');
    this.upperArmL = findBone('UpperArmL', 'UpperArm.L', 'UpperArm_L');
    this.upperArmR = findBone('UpperArmR', 'UpperArm.R', 'UpperArm_R');

    // Attach variant-specific 3D signature headgear & badge!
    this.attachSignatureProps(variant, scale);

    // Bind built-in Quaternius skeletal animations
    this.mixer = new THREE.AnimationMixer(model);
    const findClip = (suffix: string) =>
      sourceClips.find((c) => c.name === suffix || c.name.endsWith(`|${suffix}`));

    const clipDefs: Array<[string, string, boolean]> = [
      ['idle', 'Idle', true],
      ['walk', 'Walk', true],
      ['attack', 'Punch_Right', true],
      ['hit', 'HitRecieve', false],
      ['death', 'Death', false],
    ];

    for (const [key, suffix, loop] of clipDefs) {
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
    this.mixer.update(Math.random() * 1.5);
  }

  /** Attaches signature Bariloche headgear: Bellhop Pillbox Cap (staff) or Knit Beanie + Ski Goggles (tourist). */
  private attachSignatureProps(variant: 'staff' | 'guest', modelScale: number): void {
    // Bones inside Quaternius Ultimate Modular Men live in cm (scale ~0.01 at CharacterArmature) or normalized units;
    // Measure actual Head world scale so our prop meshes always size identically in meters!
    if (!this.head) return;
    this.root.updateMatrixWorld(true);
    const headWorldScale = new THREE.Vector3();
    this.head.getWorldScale(headWorldScale);
    const invS = 1 / Math.max(0.001, headWorldScale.y);

    const holder = new THREE.Group();
    holder.scale.setScalar(invS);

    if (variant === 'staff') {
      // Crooked burgundy & gold Alpine Hotel Bellhop pillbox cap
      const capMat = new THREE.MeshStandardMaterial({ color: '#7d1e2e', roughness: 0.76 });
      const goldMat = new THREE.MeshStandardMaterial({ color: '#e0bc42', roughness: 0.32, metalness: 0.75 });
      const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.074, 16), capMat);
      const capTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.096, 0.015, 16), goldMat);
      capTrim.position.y = -0.024;
      const capTopTrim = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.006, 8, 16), goldMat);
      capTopTrim.rotation.x = Math.PI * 0.5;
      capTopTrim.position.y = 0.036;
      holder.add(capBody, capTrim, capTopTrim);
      holder.position.set(0.012 * invS, 0.20 * invS, -0.008 * invS);
      holder.rotation.set(-0.14, 0.1, -0.22);
      this.head.add(holder);

      // Gold HOTEL plaque on Chest
      if (this.torso) {
        const tScale = new THREE.Vector3();
        this.torso.getWorldScale(tScale);
        const tInv = 1 / Math.max(0.001, tScale.y);
        const badge = new THREE.Mesh(
          new THREE.BoxGeometry(0.072, 0.026, 0.012),
          goldMat
        );
        badge.scale.setScalar(tInv);
        badge.position.set(0.072 * tInv, 0.08 * tInv, 0.135 * tInv);
        this.torso.add(badge);
      }
    } else {
      // Winter Ski Tourist: snug knit beige pom-pom beanie + cracked dark ski goggles on forehead
      const beanieMat = new THREE.MeshStandardMaterial({ color: '#c4b69b', roughness: 0.94 });
      const cuffMat = new THREE.MeshStandardMaterial({ color: '#a89a80', roughness: 0.95 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), beanieMat);
      dome.position.y = 0.008;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.02, 10, 18), cuffMat);
      cuff.rotation.x = Math.PI * 0.5;
      cuff.position.y = 0.012;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), beanieMat);
      pom.position.set(0, 0.128, -0.01);

      // Ski goggles strapped across forehead
      const strapMat = new THREE.MeshStandardMaterial({ color: '#24262b', roughness: 0.85 });
      const lensMat = new THREE.MeshStandardMaterial({
        color: '#2b596b',
        emissive: '#102833',
        emissiveIntensity: 0.3,
        roughness: 0.2,
        metalness: 0.65,
      });
      const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.048, 0.038), strapMat);
      goggleFrame.position.set(0, 0.026, 0.102);
      goggleFrame.rotation.z = 0.07;
      const goggleLens = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.034, 0.014), lensMat);
      goggleLens.position.set(0, 0.026, 0.119);
      goggleLens.rotation.z = 0.07;

      holder.add(dome, cuff, pom, goggleFrame, goggleLens);
      holder.position.set(0, 0.145 * invS, -0.006 * invS);
      holder.rotation.set(-0.08, 0, 0.05);
      this.head.add(holder);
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

  reset(): void {
    this.deadPlayed = false;
    this.staggerPlayed = false;
    this.reachBlend = 0;
    this.mixer.stopAllAction();
    this.activeClip = '';
    this.playClip('idle', 0.01);
    for (const mat of this.eyeMaterials) {
      mat.emissive.set('#ebe68c');
      mat.emissiveIntensity = 1.35;
    }
    this.mixer.update(0.016);
  }

  setHitFlash(intensity: number): void {
    for (const m of this.meshes) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        if (this.eyeMaterials.includes(mat)) continue; // keep eerie glowing eyes intact!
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

    if (!input.alive) {
      if (!this.deadPlayed) {
        this.deadPlayed = true;
        this.playClip('death', 0.14);
        for (const mat of this.eyeMaterials) {
          mat.emissiveIntensity = 0.08;
        }
      }
      this.mixer.update(dt);
      return;
    }

    if (this.deadPlayed) {
      this.reset();
    }

    if (input.staggering) {
      if (!this.staggerPlayed) {
        this.staggerPlayed = true;
        this.playClip('hit', 0.08);
      }
    } else {
      this.staggerPlayed = false;
      if (input.grabbing) {
        this.playClip('attack', 0.12);
        const atk = this.actions.get('attack');
        if (atk) atk.timeScale = 1.15;
      } else if (input.moving) {
        this.playClip('walk', 0.22);
        const wk = this.actions.get('walk');
        if (wk) wk.timeScale = 0.78; // eerie shambling pace
      } else {
        this.playClip('idle', 0.25);
        const idl = this.actions.get('idle');
        if (idl) idl.timeScale = 0.72;
      }
    }

    this.mixer.update(dt);

    // Subtle zombie posture overlay: hunched forward torso + lolling head + outstretched reaching arms
    const targetReach = input.grabbing ? 1.0 : input.moving ? 0.78 : 0.25;
    this.reachBlend += (targetReach - this.reachBlend) * Math.min(1, dt * 6);
    const sway = Math.sin(input.elapsedSec * 2.1 + input.seed);

    if (this.torso) {
      this.torso.rotation.x += 0.18 + this.reachBlend * 0.14;
      this.torso.rotation.z += sway * 0.06;
    }
    if (this.head) {
      this.head.rotation.z += 0.16 + sway * 0.10;
      this.head.rotation.x -= 0.08;
    }
    if (!input.grabbing && !input.staggering) {
      // Positive X swings arms forward in Quaternius Ultimate Modular Men bone axes
      if (this.upperArmL) {
        this.upperArmL.rotation.x += 0.78 * this.reachBlend;
      }
      if (this.upperArmR) {
        this.upperArmR.rotation.x += 0.86 * this.reachBlend;
      }
    }
  }
}
