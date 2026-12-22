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

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpVec = new THREE.Vector3();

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

/** Luminance-normalized tintable texture with optional weathering, tears & stylized blood splatters. */
function makeGendarmeTexture(
  origTex: THREE.Texture | null,
  opts: {
    gamma?: number;
    gain?: number;
    floor?: number;
    warmBlend?: number;
    addWeathering?: boolean;
    addBlood?: boolean;
  } = {}
): THREE.Texture | null {
  const img = origTex?.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !img.width || !img.height) return origTex;
  const w = img.width;
  const h = img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return origTex;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const gamma = opts.gamma ?? 0.7;
  const gain = opts.gain ?? 1.15;
  const floor = opts.floor ?? 0.22;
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
  ctx.putImageData(imgData, 0, 0);

  // Subtle grime/scuff and stylized dark blood stains baked onto the jacket texture
  if (opts.addWeathering) {
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 60; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = (0.02 + rand() * 0.06) * w;
      const ry = (0.015 + rand() * 0.04) * h;
      ctx.fillStyle = `rgba(28, 26, 20, ${0.14 + rand() * 0.18})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torn fabric scratches / dark rip marks
    ctx.strokeStyle = 'rgba(20, 18, 15, 0.55)';
    ctx.lineWidth = Math.max(2, w * 0.006);
    for (let i = 0; i < 14; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * w * 0.08, y + (rand() - 0.5) * h * 0.05);
      ctx.stroke();
    }
  }

  if (opts.addBlood) {
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 36; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rad = (0.012 + rand() * 0.042) * w;
      const grad = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      grad.addColorStop(0, 'rgba(120, 16, 16, 0.82)');
      grad.addColorStop(0.65, 'rgba(85, 14, 14, 0.52)');
      grad.addColorStop(1, 'rgba(60, 12, 12, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = origTex ? origTex.flipY : false;
  tex.wrapS = origTex ? origTex.wrapS : THREE.RepeatWrapping;
  tex.wrapT = origTex ? origTex.wrapT : THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp procedural Argentine flag patch texture (celeste / white with Sol de Mayo / celeste). */
function createArgentineFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 84;
  const ctx = c.getContext('2d')!;

  // Stitched tactical border
  ctx.fillStyle = '#1f261b';
  ctx.fillRect(0, 0, 128, 84);

  // Flag stripes
  const pad = 6;
  const fw = 128 - pad * 2;
  const fh = 84 - pad * 2;
  const sh = fh / 3;
  ctx.fillStyle = '#74ACDF';
  ctx.fillRect(pad, pad, fw, sh);
  ctx.fillStyle = '#F6F7F9';
  ctx.fillRect(pad, pad + sh, fw, sh);
  ctx.fillStyle = '#74ACDF';
  ctx.fillRect(pad, pad + sh * 2, fw, sh);

  // Golden Sun of May (Sol de Mayo)
  const cx = 64;
  const cy = 42;
  ctx.fillStyle = '#EAB308';
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 5, cy + Math.sin(ang) * 5);
    ctx.lineTo(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 11);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle grime overlay so it blends with the weathered jacket
  ctx.fillStyle = 'rgba(35, 32, 24, 0.14)';
  ctx.fillRect(pad, pad, fw, fh);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Upgraded Rigged Skeletal Gendarme Nacional Controller:
 *   - Real 65-bone Quaternius Universal Base Character (`avatar.glb`, ~1.85m, Y-up, +Z forward)
 *   - Styled as Argentine Gendarmería Nacional: olive weathered/bloody tactical jacket,
 *     Argentine flag patch on left shoulder (`upperarm_l`), tactical utility belt,
 *     dark olive cargo trousers, matte black military boots, warm olive skin (#bd8763),
 *     short dark parted hair & full beard (#1f1713)
 *   - Real Quaternius UAL mocap clips (`Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Pistol_Aim_Neutral`,
 *     `Pistol_Shoot`, `Pistol_Reload`, `Interact`, `Death01`) + layered tactical arm/flashlight overrides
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

  private activeBaseAction = 'Idle_Loop';
  private interactAction: THREE.AnimationAction | null = null;
  private interactTimer = 0;
  private aimBlend = 0;
  private moveBlend = 0;
  private sprintBlend = 0;
  private idleClock = 0;
  private isDead = false;
  private isTPoseAvatar = false;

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

    // Style Quaternius avatar.glb as Argentine Gendarme Nacional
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
            mat.color.set('#1f1713');
            mat.roughness = 0.82;
            mat.metalness = 0.02;
          } else if (n === 'Eyes') {
            mat.roughness = 0.12;
            mat.metalness = 0.0;
          } else if (n === 'Male_Peasant_Body' || n === 'Male_Peasant_Arms_1') {
            // Weathered, torn & blood-splattered Argentine Gendarmería Nacional olive jacket
            mat.roughness = 0.84;
            mat.metalness = 0.02;
            mat.map = makeGendarmeTexture(mat.map, {
              gamma: 0.56,
              gain: 1.28,
              floor: 0.28,
              addWeathering: true,
              addBlood: true,
            });
            mat.color.set('#748d5e');
            mat.needsUpdate = true;
          } else if (n === 'Male_Peasant_Legs') {
            // Dark olive military cargo trousers
            mat.roughness = 0.88;
            mat.metalness = 0.0;
            mat.map = makeGendarmeTexture(mat.map, {
              gamma: 0.48,
              gain: 1.38,
              floor: 0.38,
              addWeathering: true,
            });
            mat.color.set('#4a5742');
            mat.needsUpdate = true;
          } else if (n === 'Male_Peasant_Feet') {
            if (child instanceof THREE.SkinnedMesh) feetMesh = child;
            // Heavy rugged black military combat boots
            mat.roughness = 0.68;
            mat.metalness = 0.08;
            mat.map = makeGendarmeTexture(mat.map, {
              gamma: 0.52,
              gain: 1.2,
              floor: 0.26,
              addWeathering: true,
            });
            mat.color.set('#222426');
            mat.needsUpdate = true;
          } else if (n === 'SuperHero_Male' || n === 'Male_Peasant_Arms_2') {
            // Warm medium-tan skin (#bd8763 — default 4th swatch)
            mat.roughness = 0.62;
            mat.metalness = 0.0;
            mat.map = makeGendarmeTexture(mat.map, {
              gamma: 0.58,
              gain: 1.16,
              floor: 0.30,
              warmBlend: 0.18,
            });
            mat.color.set('#bd8763');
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
    const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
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

    // Add Gendarme tactical accessories: Argentine Flag patch on left shoulder + tactical belt
    this.addGendarmeAccessories();

    // Extract FlashlightGroup, PistolGroup, and DaggerGroup from propsScene (or avatarScene)
    const propSource = propsScene || avatarScene;
    this.flashlightGroup = propSource.getObjectByName('FlashlightGroup') || null;
    this.flashlightTip = propSource.getObjectByName('FlashlightTip') || null;
    this.pistolGroup = propSource.getObjectByName('PistolGroup') || null;
    this.muzzleTip = propSource.getObjectByName('MuzzleTip') || null;
    this.daggerGroup = propSource.getObjectByName('DaggerGroup') || null;

    for (const grp of [this.flashlightGroup, this.pistolGroup, this.daggerGroup]) {
      if (!grp) continue;
      grp.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
          this.meshes.push(c);
        }
      });
    }

    this.attachHandProps();

    // Subtle volumetric flashlight beam cone attached to FlashlightTip (+Z forward along lens)
    this.beamConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1cf) },
        uOpacity: { value: 0.14 },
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
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float along = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
          float alpha = along * edge * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    if (this.flashlightTip) {
      const coneLen = 4.4;
      const coneGeo = new THREE.ConeGeometry(0.95, coneLen, 16, 1, true);
      coneGeo.translate(0, -coneLen * 0.5, 0);
      coneGeo.rotateX(-Math.PI * 0.5);
      const beamMesh = new THREE.Mesh(coneGeo, this.beamConeMat);
      beamMesh.name = 'FlashlightVolumetricCone';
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
          float core = exp(-r * r * 6.5);
          float star = exp(-abs(p.x) * 7.0) * exp(-abs(p.y) * 2.2) + exp(-abs(p.y) * 7.0) * exp(-abs(p.x) * 2.2);
          float mask = clamp(core + star * 0.65, 0.0, 1.0) * (1.0 - smoothstep(0.75, 1.0, r));
          vec3 col = mix(vec3(1.0, 0.52, 0.14), vec3(1.0, 0.96, 0.78), clamp(core * 1.4, 0.0, 1.0));
          gl_FragColor = vec4(col * uIntensity * 1.6, mask * uIntensity);
        }
      `,
    });
    this.muzzleFlashGroup = new THREE.Group();
    this.muzzleFlashGroup.name = 'MuzzleFlashGroup';
    const flashPlaneGeo = new THREE.PlaneGeometry(0.28, 0.28);
    const p1 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    const p2 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    p2.rotation.y = Math.PI * 0.5;
    const p3 = new THREE.Mesh(flashPlaneGeo, this.muzzleFlashMat);
    p3.rotation.x = Math.PI * 0.5;
    p3.position.z = 0.08;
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

    // Bind real Quaternius UAL mocap AnimationClips onto avatarScene
    this.mixer = new THREE.AnimationMixer(avatarScene);
    for (const rawClip of animClips) {
      const clip = stripHorizontalRootMotion(rawClip);
      this.clips.set(clip.name, clip);
      const action = this.mixer.clipAction(clip);
      if (clip.name === 'Death01') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else if (clip.name === 'Interact' || clip.name === 'PickUp_Table' || clip.name === 'Pistol_Shoot' || clip.name === 'Pistol_Reload') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = false;
        if (clip.name === 'Interact') this.interactAction = action;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(clip.name, action);
    }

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

  /** Attaches the Argentine flag shoulder patch to upperarm_l and tactical utility belt to pelvis. */
  private addGendarmeAccessories(): void {
    const upperL = this.bones.get('upperarm_l');
    if (upperL) {
      const flagTex = createArgentineFlagTexture();
      const flagMat = new THREE.MeshStandardMaterial({
        map: flagTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: flagTex,
        emissiveIntensity: 0.18,
        roughness: 0.72,
        metalness: 0.04,
      });
      // Thin patch sitting flush on the outer left shoulder (-X in upperarm_l local space)
      const patchGeo = new THREE.BoxGeometry(0.01, 0.064, 0.092);
      const patch = new THREE.Mesh(patchGeo, flagMat);
      patch.name = 'ArgentineFlagPatch';
      patch.position.set(-0.076, 0.072, 0.004);
      patch.rotation.set(0, 0, Math.PI);
      patch.castShadow = true;
      upperL.bone.add(patch);
      this.meshes.push(patch);
    }

    // Tactical belt + pouches around waist (attached to spine_01)
    const spine1 = this.bones.get('spine_01');
    if (spine1) {
      const beltGroup = new THREE.Group();
      beltGroup.name = 'GendarmeTacticalBelt';
      const beltMat = new THREE.MeshStandardMaterial({
        color: '#2c2923',
        roughness: 0.85,
        metalness: 0.08,
      });
      const buckleMat = new THREE.MeshStandardMaterial({
        color: '#4b5046',
        roughness: 0.45,
        metalness: 0.6,
      });
      const pouchMat = new THREE.MeshStandardMaterial({
        color: '#3a3b2e',
        roughness: 0.88,
        metalness: 0.04,
      });

      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.055, 18, 1, false), beltMat);
      strap.scale.set(1.05, 1.0, 0.82);
      beltGroup.add(strap);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.058, 0.025), buckleMat);
      buckle.position.set(0, 0, 0.142);
      beltGroup.add(buckle);

      const pouchGeo = new THREE.BoxGeometry(0.054, 0.076, 0.044);
      const pouchPositions: Array<[number, number, number, number]> = [
        [-0.12, -0.005, 0.11, -0.5],
        [-0.17, -0.005, 0.03, -1.2],
        [0.12, -0.005, 0.11, 0.5],
        [0.17, -0.005, 0.03, 1.2],
      ];
      for (const [px, py, pz, ry] of pouchPositions) {
        const pouch = new THREE.Mesh(pouchGeo, pouchMat);
        pouch.position.set(px, py, pz);
        pouch.rotation.y = ry;
        beltGroup.add(pouch);
      }

      // Position in character space slightly below spine_01, then convert to spine_01 local space
      beltGroup.position.set(0, -0.03, 0.005);
      beltGroup.quaternion.copy(spine1.restWorldQuatInv);
      spine1.bone.add(beltGroup);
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
      // Local +Y is toward fingers, +X is out of palm, +Z is thumb side
      this.flashlightGroup.position.set(0.028, 0.068, 0.015);
      this.flashlightGroup.quaternion.copy(qPropLocal);
      this.flashlightGroup.scale.setScalar(1.0);
    }

    const handR = this.bones.get('hand_r');
    if (handR && this.pistolGroup) {
      handR.bone.add(this.pistolGroup);
      // Local +Y is toward fingers, -X is palm side on hand_r? Check: hand_r +X = world +Y (back of hand in T-pose -> inward palm when down!)
      // Wait: hand_r T-pose +X->+Y (top/back of hand). So palm is -X on hand_r!
      this.pistolGroup.position.set(-0.026, 0.072, 0.018);
      this.pistolGroup.quaternion.copy(qPropLocal);
      this.pistolGroup.scale.setScalar(1.0);
    }

    if (handR && this.daggerGroup) {
      handR.bone.add(this.daggerGroup);
      this.daggerGroup.position.set(-0.024, 0.072, 0.014);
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
    out = new THREE.Quaternion()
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

    // Convert character-space delta into bone's local space around its parent's current/down frame
    const refW =
      this.isTPoseAvatar && (name === 'lowerarm_l' || name === 'hand_l' || name === 'lowerarm_r' || name === 'hand_r')
        ? info.downWorldQuat
        : info.restWorldQuat;
    const refWInv =
      this.isTPoseAvatar && (name === 'lowerarm_l' || name === 'hand_l' || name === 'lowerarm_r' || name === 'hand_r')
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
    const target = this.localQuatForCharDelta(name, rx, ry, rz, new THREE.Quaternion());
    if (weight >= 0.999) {
      info.bone.quaternion.copy(target);
    } else {
      info.bone.quaternion.slerp(target, weight);
    }
  }

  triggerInteract(): void {
    if (this.isDead || !this.interactAction) return;
    this.interactTimer = 0.65;
    this.interactAction.reset();
    this.interactAction.setEffectiveWeight(0.85);
    this.interactAction.play();
  }

  reset(): void {
    this.isDead = false;
    this.interactTimer = 0;
    this.aimBlend = 0;
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.mixer.stopAllAction();
    const idle = this.actions.get('Idle_Loop');
    if (idle) {
      idle.reset().setEffectiveWeight(1.0).play();
      this.activeBaseAction = 'Idle_Loop';
    }
    if (this.pistolGroup) this.pistolGroup.visible = true;
    if (this.daggerGroup) this.daggerGroup.visible = false;
    this.beamConeMat.uniforms.uOpacity.value = 0.14;
    this.muzzleFlashMat.uniforms.uIntensity.value = 0.0;
    this.muzzleFlashGroup.scale.setScalar(0.001);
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

    if (input.dead) {
      if (!this.isDead) {
        this.isDead = true;
        this.interactAction?.stop();
        this.transitionBaseAction('Death01', 0.14);
      }
      this.beamConeMat.uniforms.uOpacity.value = 0.04;
      this.muzzleFlashMat.uniforms.uIntensity.value = 0.0;
      this.muzzleFlashGroup.scale.setScalar(0.001);
      this.mixer.update(dt);
      this.root.updateMatrixWorld(true);
      return;
    } else if (this.isDead) {
      this.reset();
    }

    if (this.interactTimer > 0) {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
    }

    const isMoving = input.movedSpeed > 0.1;
    const targetMove = isMoving ? Math.min(1, input.movedSpeed / 2.85) : 0;
    const targetSprint = isMoving && input.isSprinting ? 1 : 0;
    const targetAim = input.aiming || input.fireCooldown > 0.08 ? 1 : 0;

    this.moveBlend += (targetMove - this.moveBlend) * Math.min(1, dt * 11);
    this.sprintBlend += (targetSprint - this.sprintBlend) * Math.min(1, dt * 8);
    this.aimBlend += (targetAim - this.aimBlend) * Math.min(1, dt * 14);

    // Choose real Quaternius UAL locomotion base clip
    if (isMoving) {
      const targetClip = input.isSprinting && !input.isMovingBack && this.actions.has('Jog_Fwd_Loop')
        ? 'Jog_Fwd_Loop'
        : 'Walk_Loop';
      this.transitionBaseAction(targetClip, 0.16);
      const act = this.actions.get(targetClip);
      if (act) {
        const baseSpeed = targetClip === 'Jog_Fwd_Loop' ? 3.4 : 2.2;
        const speedScale = THREE.MathUtils.clamp(input.movedSpeed / baseSpeed, 0.6, 1.65);
        act.timeScale = input.isMovingBack ? -speedScale * 0.85 : speedScale;
      }
    } else {
      this.transitionBaseAction('Idle_Loop', 0.22);
    }

    // Advance real skeletal mocap mixer
    this.mixer.update(dt);

    // Toggle pistol vs defensive dagger
    if (this.pistolGroup) this.pistolGroup.visible = input.daggerTimer <= 0;
    if (this.daggerGroup) this.daggerGroup.visible = input.daggerTimer > 0;

    const shoveAmt = input.shoveTimer > 0 ? Math.sin((input.shoveTimer / 0.32) * Math.PI) : 0;
    const daggerAmt = input.daggerTimer > 0 ? Math.sin((input.daggerTimer / 0.48) * Math.PI) : 0;
    const reloadPhase =
      input.reloadTimer > 0 ? 1 - input.reloadTimer / Math.max(0.01, input.reloadDuration) : 0;
    const reloadAmt = input.reloadTimer > 0 ? Math.sin(reloadPhase * Math.PI) : 0;
    const grabStruggle = input.grabbed ? Math.sin(this.idleClock * 15) * 0.14 : 0;

    // 1. Spine_03 & Head override for aiming, recoil, shove, dagger & grab struggle
    const upperOverrideWeight = Math.max(
      this.aimBlend,
      shoveAmt,
      daggerAmt,
      reloadAmt * 0.65,
      input.grabbed ? 0.8 : 0
    );
    if (upperOverrideWeight > 0.01) {
      const spineLean = 0.04 + shoveAmt * 0.22 - input.recoilKick * 0.055;
      const spineTwist = -this.aimBlend * 0.16 + daggerAmt * 0.45 + grabStruggle;
      const spineRoll = grabStruggle * 0.35;
      this.overrideBoneCharPose('spine_03', spineLean, spineTwist, spineRoll, upperOverrideWeight);
      this.overrideBoneCharPose(
        'Head',
        -0.02 - input.recoilKick * 0.05,
        this.aimBlend * 0.16,
        0,
        Math.max(this.aimBlend, input.recoilKick * 0.8)
      );
    }

    // 2. Left Arm (hand_l holds flashlight forward at all times with gentle search sweep!)
    const idleFlashSweepYaw =
      (1 - this.aimBlend) *
      (1 - this.moveBlend * 0.65) *
      Math.sin(this.idleClock * 1.15) *
      0.16;
    let lShX = -0.38;
    let lShY = idleFlashSweepYaw;
    let lShZ = 0.06;
    let lElX = -1.12;
    // Always keep left arm holding flashlight forward (weight 0.92+) unless interacting
    const lWeight = Math.max(0.92, this.aimBlend, reloadAmt, shoveAmt);

    if (this.aimBlend > 0.01) {
      lShX = THREE.MathUtils.lerp(lShX, -0.82 - input.recoilKick * 0.05, this.aimBlend);
      lShY = THREE.MathUtils.lerp(lShY, 0.0, this.aimBlend);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.18, this.aimBlend);
      lElX = THREE.MathUtils.lerp(lElX, -0.72, this.aimBlend);
    }
    if (reloadAmt > 0.01) {
      const magInsert = Math.sin(reloadPhase * Math.PI * 2);
      lShX = THREE.MathUtils.lerp(lShX, -0.38 + magInsert * 0.34, reloadAmt);
      lShY = THREE.MathUtils.lerp(lShY, 0.0, reloadAmt);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.34, reloadAmt);
      lElX = THREE.MathUtils.lerp(lElX, -1.12, reloadAmt);
    }
    if (shoveAmt > 0.01) {
      lShX = THREE.MathUtils.lerp(lShX, -1.42, shoveAmt);
      lShY = THREE.MathUtils.lerp(lShY, 0.0, shoveAmt);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.10, shoveAmt);
      lElX = THREE.MathUtils.lerp(lElX, -0.18, shoveAmt);
    }
    this.overrideBoneCharPose('upperarm_l', lShX, lShY, lShZ, lWeight);
    this.overrideBoneCharPose('lowerarm_l', lElX, 0, 0, lWeight);
    this.overrideBoneCharPose('hand_l', 0, 0, 0, lWeight);

    // 3. Right Arm (hand_r holds 9mm pistol in low-ready, snapping dead-level forward on aim!)
    const rWeight = Math.max(0.88, this.aimBlend, reloadAmt, shoveAmt, daggerAmt);
    const recoilAngle = input.recoilKick * 0.24;
    let rShX = -0.24;
    let rShZ = -0.06;
    let rElX = -0.68;
    let rHandX = 0;

    if (this.aimBlend > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.36 - recoilAngle, this.aimBlend);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.08, this.aimBlend);
      rElX = THREE.MathUtils.lerp(rElX, -0.21 - recoilAngle * 0.3, this.aimBlend);
      rHandX = -recoilAngle * 0.42;
    }
    if (reloadAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -0.78, reloadAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.42, reloadAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.95, reloadAmt);
      rHandX = 0;
    }
    if (shoveAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.42, shoveAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.10, shoveAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.18, shoveAmt);
      rHandX = 0;
    }
    if (daggerAmt > 0.01) {
      rShX = THREE.MathUtils.lerp(rShX, -1.58, daggerAmt);
      rShZ = THREE.MathUtils.lerp(rShZ, 0.44 - daggerAmt * 0.74, daggerAmt);
      rElX = THREE.MathUtils.lerp(rElX, -0.12, daggerAmt);
      rHandX = 0;
    }

    this.overrideBoneCharPose('upperarm_r', rShX, 0, rShZ, rWeight);
    this.overrideBoneCharPose('lowerarm_r', rElX, 0, 0, rWeight);
    this.overrideBoneCharPose('hand_r', rHandX, 0, 0, rWeight);

    // 4. Flashlight volumetric cone & muzzle flash
    this.beamConeMat.uniforms.uOpacity.value = reloadAmt > 0.2 ? 0.06 : 0.14;
    const mf = THREE.MathUtils.clamp(input.muzzleFlash, 0, 1);
    this.muzzleFlashMat.uniforms.uIntensity.value = mf;
    if (mf > 0.02) {
      const s = 0.75 + mf * 0.65;
      this.muzzleFlashGroup.scale.set(s, s, s);
      this.muzzleFlashGroup.rotation.z = (this.idleClock * 47.3) % (Math.PI * 2);
    } else {
      this.muzzleFlashGroup.scale.setScalar(0.001);
    }

    this.root.updateMatrixWorld(true);
  }
}
