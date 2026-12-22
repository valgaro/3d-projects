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
import type { DiaryPageDef, EnemySpawnDef, PickupDef, RoomId } from './types';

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

function createContactShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { uOpacity: { value: 0.55 } },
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

function extractRig(sceneObj: THREE.Object3D, shadowMat: THREE.ShaderMaterial): CharacterRig {
  const root = new THREE.Group();
  root.add(sceneObj);

  const meshes: THREE.Mesh[] = [];
  sceneObj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material instanceof THREE.MeshStandardMaterial) {
        child.material = child.material.clone();
      }
      meshes.push(child);
    }
  });

  // Grounded contact shadow decal
  const shadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowDecal = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDecal.position.y = 0.02;
  root.add(shadowDecal);

  const pelvis = sceneObj.getObjectByName('Pelvis') || null;
  const daggerGroup = sceneObj.getObjectByName('DaggerGroup') || null;
  if (daggerGroup) daggerGroup.visible = false;

  return {
    root,
    pelvis,
    torso: sceneObj.getObjectByName('Torso') || null,
    head: sceneObj.getObjectByName('Head') || null,
    armL: sceneObj.getObjectByName('ArmL') || null,
    forearmL: sceneObj.getObjectByName('ForearmL') || null,
    armR: sceneObj.getObjectByName('ArmR') || null,
    forearmR: sceneObj.getObjectByName('ForearmR') || null,
    legL: sceneObj.getObjectByName('LegL') || null,
    shinL: sceneObj.getObjectByName('ShinL') || null,
    legR: sceneObj.getObjectByName('LegR') || null,
    shinR: sceneObj.getObjectByName('ShinR') || null,
    pistolGroup: sceneObj.getObjectByName('PistolGroup') || null,
    daggerGroup,
    flashlightTip: sceneObj.getObjectByName('FlashlightTip') || null,
    muzzleTip: sceneObj.getObjectByName('MuzzleTip') || null,
    pelvisBaseY: pelvis ? pelvis.position.y : 0.9,
    meshes,
  };
}

function createDiaryPaperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e7dcc2';
    ctx.fillRect(0, 0, 128, 160);
    // Subtle aged edge vignette
    ctx.strokeStyle = '#b9a57c';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 154);
    // Title rule
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(16, 18, 68, 5);
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(16, 28, 96, 2);
    // Handwritten ink lines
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

  private inLobby = true;
  private fireFlameMat: THREE.ShaderMaterial | null = null;
  private fireEmberMat: THREE.MeshBasicMaterial | null = null;
  private radioDialMat: THREE.MeshStandardMaterial | null = null;
  private fireEmbers: Array<{
    mesh: THREE.Mesh;
    phase: number;
    speed: number;
    baseX: number;
    baseZ: number;
    sway: number;
  }> = [];
  private contactShadowMat: THREE.ShaderMaterial;

  constructor(RAPIER: typeof RAPIER_TYPE) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060508);
    this.scene.fog = new THREE.FogExp2(0x07060a, 0.050);

    this.physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.contactShadowMat = createContactShadowMaterial();

    // Cold breath vapor particle system (single instanced draw call, uploaded during shader warmup)
    this.coldBreath = new ColdBreathSystem(0x07060a, 0.050);
    this.scene.add(this.coldBreath.mesh);
    this.textures.push(this.coldBreath.texture);

    // Moody survival horror lighting: noticeably darker than before, flashlight-reliant, silhouettes readable
    this.hemiLight = new THREE.HemisphereLight(0x8295b8, 0x2f241d, 0.62);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xd4def2, 0.62);
    this.dirLight.position.set(4, 9, 5);
    this.dirLight.castShadow = false;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    // Handheld Gendarme flashlight beam (primary shadow-casting hero light)
    this.flashlight = new THREE.SpotLight(0xfff1cf, 34, 19, Math.PI / 4.8, 0.58, 1.25);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.3;
    this.flashlight.shadow.camera.far = 19;
    this.flashlight.shadow.bias = -0.0008;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // 2 pooled warm interior point lights (in Lobby, index 1 becomes the flickering hearth firelight)
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(0xff9c48, 6.2, 11.5, 1.65);
      pl.position.set(0, 2.5, 0);
      this.scene.add(pl);
      this.sconceLights.push(pl);
    }

    // 1 pooled muzzle flash point light (toggled via intensity = 0)
    this.muzzleLight = new THREE.PointLight(0xffd27a, 0, 8, 1.6);
    this.scene.add(this.muzzleLight);
  }

  async load(RAPIER: typeof RAPIER_TYPE): Promise<void> {
    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();

    const loadTex = (url: string): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        texLoader.load(
          url,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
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
      timberTex,
      carpetTex,
      stoneTex,
      ceilingTex,
      propsGltf,
      avatarGltf,
      playerAnimsGltf,
      weaponPropsGltf,
      guestGltf,
      staffGltf,
    ] = await Promise.all([
      loadTex('assets/textures/timber_wall.jpg'),
      loadTex('assets/textures/hotel_carpet.jpg'),
      loadTex('assets/textures/stone_floor.jpg'),
      loadTex('assets/textures/wood_ceiling.jpg'),
      gltfLoader.loadAsync('assets/models/hotel_props.glb'),
      gltfLoader.loadAsync('assets/models/avatar.glb'),
      gltfLoader.loadAsync('assets/models/player_anims.glb'),
      gltfLoader.loadAsync('assets/models/gendarme.glb'),
      gltfLoader.loadAsync('assets/models/zombie_tourist_rigged.glb'),
      gltfLoader.loadAsync('assets/models/zombie_staff_rigged.glb'),
    ]);

    // Extract named prop templates from hotel_props.glb
    const propTemplates = new Map<string, THREE.Object3D>();
    for (const child of propsGltf.scene.children) {
      propTemplates.set(child.name, child);
    }

    // Build all 5 hotel rooms
    for (const room of Object.values(ROOMS)) {
      this.buildRoom(room, RAPIER, { timberTex, carpetTex, stoneTex, ceilingTex }, propTemplates);
    }

    // Enrich Grand Reception Lobby with Hotel Nahuel Huapi signage, armchairs, rugs, plants, luggage & outbreak chaos
    this.buildLobbyDecorAndChaos(RAPIER, propTemplates);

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
            emissiveIntensity: 0.7,
            metalness: 0.7,
            roughness: 0.35,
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
    for (const def of ENEMY_SPAWNS) {
      const tpl = def.variant === 'staff' ? staffGltf : guestGltf;
      const skeletalRig = new ZombieSkeletalRig(
        def.variant,
        tpl.scene,
        tpl.animations,
        this.contactShadowMat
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

    // Build Pickups
    const glintGeo = new THREE.OctahedronGeometry(0.13, 0);
    for (const def of PICKUPS) {
      const itemDef = ITEM_CATALOG[def.itemType];
      const group = new THREE.Group();
      group.position.set(def.pos[0], def.pos[1], def.pos[2]);

      const boxMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(itemDef.accentColor),
        emissive: new THREE.Color(itemDef.accentColor),
        emissiveIntensity: 0.65,
        roughness: 0.35,
        metalness: 0.3,
      });
      const mesh = new THREE.Mesh(glintGeo, boxMat);
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(0.18, 0.24, 16);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(itemDef.accentColor),
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = -0.08;
      group.add(ring);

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
    const pGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.35 });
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

  private buildRoom(
    room: (typeof ROOMS)[RoomId],
    RAPIER: typeof RAPIER_TYPE,
    tex: {
      timberTex: THREE.Texture;
      carpetTex: THREE.Texture;
      stoneTex: THREE.Texture;
      ceilingTex: THREE.Texture;
    },
    propTemplates: Map<string, THREE.Object3D>
  ): void {
    const [cx, , cz] = room.center;
    const [w, h, d] = room.size;

    const floorMap = (room.floorTex === 'carpet' ? tex.carpetTex : tex.stoneTex).clone();
    floorMap.needsUpdate = true;
    floorMap.repeat.set(Math.max(2, Math.round(w / 2.6)), Math.max(2, Math.round(d / 2.6)));
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorMap,
      roughness: 0.88,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceilMap = tex.ceilingTex.clone();
    ceilMap.needsUpdate = true;
    ceilMap.repeat.set(Math.max(2, Math.round(w / 3)), Math.max(2, Math.round(d / 3)));
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilMap, roughness: 0.92 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(cx, h, cz);
    this.scene.add(ceil);

    const makeWallMat = (span: number) => {
      const m = tex.timberTex.clone();
      m.needsUpdate = true;
      m.repeat.set(Math.max(2, Math.round(span / 3.2)), 1.4);
      return new THREE.MeshStandardMaterial({ map: m, roughness: 0.82 });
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
        makeWallMat(wall.span)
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

    // Place wall sconces
    const sconceTemplate = propTemplates.get('WallSconce');
    if (sconceTemplate) {
      for (const sc of room.sconces) {
        const clone = sconceTemplate.clone(true);
        clone.position.set(sc.pos[0], sc.pos[1], sc.pos[2]);
        clone.rotation.y = sc.rotY;
        this.scene.add(clone);
      }
    }
  }

  private buildLobbyDecorAndChaos(
    RAPIER: typeof RAPIER_TYPE,
    propTemplates: Map<string, THREE.Object3D>
  ): void {
    const lobbyDecor = new THREE.Group();
    lobbyDecor.name = 'LobbyDecorAndChaos';

    // 1. "HOTEL NAHUEL HUAPI" brass-and-mahogany reception crest plaque above the desk
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sctx = signCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#231610';
      sctx.fillRect(0, 0, 512, 128);
      sctx.strokeStyle = '#c49b56';
      sctx.lineWidth = 6;
      sctx.strokeRect(8, 8, 496, 112);
      sctx.strokeStyle = 'rgba(196, 155, 86, 0.45)';
      sctx.lineWidth = 2;
      sctx.strokeRect(16, 16, 480, 96);
      sctx.fillStyle = '#e7cf98';
      sctx.font = 'bold 34px Georgia, serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('HOTEL NAHUEL HUAPI', 256, 54);
      sctx.fillStyle = '#b48a46';
      sctx.font = '15px monospace';
      sctx.fillText('SAN CARLOS DE BARILOCHE · EST. 1938', 256, 92);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(signTex);
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.78, 0.08),
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.45,
        metalness: 0.25,
      })
    );
    signMesh.position.set(0, 3.34, -5.82);
    lobbyDecor.add(signMesh);

    // 2. Woven Patagonian lobby rugs
    const rugCanvas = document.createElement('canvas');
    rugCanvas.width = 256;
    rugCanvas.height = 256;
    const rctx = rugCanvas.getContext('2d');
    if (rctx) {
      rctx.fillStyle = '#4c1d1b';
      rctx.fillRect(0, 0, 256, 256);
      rctx.strokeStyle = '#a1773a';
      rctx.lineWidth = 10;
      rctx.strokeRect(12, 12, 232, 232);
      rctx.strokeStyle = '#7c2d23';
      rctx.lineWidth = 6;
      rctx.strokeRect(28, 28, 200, 200);
      // Andean diamond motif
      rctx.strokeStyle = '#c49b56';
      rctx.lineWidth = 4;
      rctx.beginPath();
      rctx.moveTo(128, 48);
      rctx.lineTo(208, 128);
      rctx.lineTo(128, 208);
      rctx.lineTo(48, 128);
      rctx.closePath();
      rctx.stroke();
      rctx.fillStyle = '#2d1816';
      rctx.fillRect(98, 98, 60, 60);
    }
    const rugTex = new THREE.CanvasTexture(rugCanvas);
    rugTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(rugTex);
    const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94, metalness: 0.02 });

    for (const zone of FLOOR_ZONES) {
      if (zone.room !== 'lobby' || zone.surface !== 'carpet') continue;
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(zone.size[0], zone.size[1]), rugMat);
      rug.rotation.x = -Math.PI / 2;
      if (zone.rotY) rug.rotation.z = zone.rotY;
      rug.position.set(zone.center[0], 0.014, zone.center[1]);
      rug.receiveShadow = true;
      lobbyDecor.add(rug);
    }

    // 3. Plush leather armchairs & small coffee table
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x45221a, roughness: 0.62, metalness: 0.08 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2e1c13, roughness: 0.72, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc49b56, roughness: 0.34, metalness: 0.78 });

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

    // 4. Overturned wooden chair lying near the fireplace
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
    // Tip the luggage trolley onto its side!
    trolleyGroup.position.set(3.2, 0.34, 2.3);
    trolleyGroup.rotation.set(Math.PI / 2 - 0.14, -0.52, 0.18);
    lobbyDecor.add(trolleyGroup);

    const caseMat1 = new THREE.MeshStandardMaterial({ color: 0x5c3620, roughness: 0.68 });
    const caseMat2 = new THREE.MeshStandardMaterial({ color: 0x2c363f, roughness: 0.72 });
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

    this.physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(0.68, 0.42, 0.52).setTranslation(3.2, 0.42, 2.3)
    );

    // 6. Potted alpine plants (flanking reception & south-east corner)
    const potMat = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.84 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1f4027, roughness: 0.78 });
    const makePlant = (x: number, z: number, tilted = false) => {
      const g = new THREE.Group();
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 10), potMat);
      pot.position.y = 0.21;
      pot.castShadow = true;
      g.add(pot);
      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 5), leafMat);
        const ang = (i / 5) * Math.PI * 2;
        frond.position.set(Math.cos(ang) * 0.12, 0.58 + (i % 2) * 0.08, Math.sin(ang) * 0.12);
        frond.rotation.z = Math.cos(ang) * 0.36;
        frond.rotation.x = Math.sin(ang) * 0.36;
        frond.castShadow = true;
        g.add(frond);
      }
      g.position.set(x, tilted ? 0.22 : 0, z);
      if (tilted) g.rotation.set(0.15, 0.4, 1.32);
      lobbyDecor.add(g);
    };
    makePlant(-3.2, -5.15, false);
    makePlant(3.2, -5.15, false);
    makePlant(5.75, 4.15, true);

    // 7. Framed Patagonian landscape paintings (one hanging crooked!)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.6, metalness: 0.15 });
    const paintCanvas = document.createElement('canvas');
    paintCanvas.width = 160;
    paintCanvas.height = 112;
    const pctx = paintCanvas.getContext('2d');
    if (pctx) {
      const grad = pctx.createLinearGradient(0, 0, 0, 112);
      grad.addColorStop(0, '#1e2c3d');
      grad.addColorStop(0.55, '#596b78');
      grad.addColorStop(1, '#1c2420');
      pctx.fillStyle = grad;
      pctx.fillRect(0, 0, 160, 112);
      // Andean mountain peaks
      pctx.fillStyle = '#2d3b46';
      pctx.beginPath();
      pctx.moveTo(0, 78);
      pctx.lineTo(42, 30);
      pctx.lineTo(84, 62);
      pctx.lineTo(120, 22);
      pctx.lineTo(160, 74);
      pctx.lineTo(160, 112);
      pctx.lineTo(0, 112);
      pctx.closePath();
      pctx.fill();
      // Snow caps
      pctx.fillStyle = '#c8d4de';
      pctx.beginPath();
      pctx.moveTo(42, 30);
      pctx.lineTo(54, 44);
      pctx.lineTo(32, 44);
      pctx.closePath();
      pctx.fill();
      pctx.beginPath();
      pctx.moveTo(120, 22);
      pctx.lineTo(132, 39);
      pctx.lineTo(107, 39);
      pctx.closePath();
      pctx.fill();
    }
    const paintTex = new THREE.CanvasTexture(paintCanvas);
    paintTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(paintTex);
    const paintMat = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.72 });

    const makePainting = (x: number, y: number, z: number, rotY: number, crooked = 0) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.12, 0.06), frameMat);
      g.add(frame);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.94), paintMat);
      art.position.z = 0.036;
      g.add(art);
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      g.rotation.z = crooked;
      lobbyDecor.add(g);
    };
    makePainting(-3.75, 2.3, -5.84, 0, -0.11);
    makePainting(3.75, 2.3, -5.84, 0, 0.03);
    makePainting(6.84, 2.25, -2.2, -Math.PI / 2, 0.14);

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

    // 9. Dried crimson bloodstain floor decals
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
      drawBlob(64, 64, 42, 0.9);
      drawBlob(42, 52, 24, 0.75);
      drawBlob(88, 76, 22, 0.7);
      drawBlob(30, 86, 12, 0.65);
      drawBlob(96, 40, 10, 0.6);
      drawBlob(68, 102, 14, 0.65);
    }
    const bloodTex = new THREE.CanvasTexture(bloodCanvas);
    bloodTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(bloodTex);
    const bloodMat = new THREE.MeshStandardMaterial({
      map: bloodTex,
      transparent: true,
      depthWrite: false,
      roughness: 0.35,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const bloodSpots: Array<[number, number, number, number]> = [
      [-2.8, -1.65, 1.35, 0.3],
      [-5.1, -0.35, 1.1, 1.4],
      [0.4, -2.35, 0.95, 2.1],
      [2.6, 2.0, 1.25, -0.8],
      [-1.4, 0.8, 0.85, 0.9],
    ];
    for (const [bx, bz, scale, ry] of bloodSpots) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), bloodMat);
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = ry;
      decal.position.set(bx, 0.025, bz);
      lobbyDecor.add(decal);
    }

    // 10. Lit fire inside the Grand Reception Lobby stone fireplace (animated flames, glowing embers, rising sparks)
    const [fx, fy, fz] = LOBBY_FIREPLACE_POS;
    const fireGroup = new THREE.Group();
    fireGroup.position.set(fx, fy, fz);

    // Glowing incandescent ember coals nestled among the logs
    this.fireEmberMat = new THREE.MeshBasicMaterial({
      color: 0xff5a14,
      transparent: true,
      opacity: 0.92,
    });
    const emberGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8), this.fireEmberMat);
    emberGlow.scale.set(0.62, 0.26, 1.38);
    emberGlow.position.set(0.04, -0.06, 0);
    fireGroup.add(emberGlow);

    // Procedural animated flame tongues (additive ShaderMaterial, volumetric crossed planes)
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
          // Horizontal flame flicker increases with height
          float sway = (sin(uv.y * 5.0 - t * 1.4) * 0.10 + (noise(vec2(uv.y * 3.5, t * 0.8)) - 0.5) * 0.16) * uv.y;
          float x = (uv.x - 0.5 + sway) * 2.0;

          // Tapered flame silhouette
          float width = mix(0.88, 0.08, pow(uv.y, 0.78));
          float n = noise(vec2(uv.x * 4.5, uv.y * 4.8 - t)) * 0.62
                  + noise(vec2(uv.x * 9.0 + 3.1, uv.y * 8.5 - t * 1.65)) * 0.38;

          float shape = 1.0 - smoothstep(width * 0.35, width, abs(x));
          float vertical = smoothstep(0.0, 0.14, uv.y) * (1.0 - smoothstep(0.45, 1.0, uv.y + (n - 0.5) * 0.42));
          float alpha = clamp(shape * vertical * (0.72 + n * 0.65), 0.0, 1.0);
          if (alpha < 0.02) discard;

          // Hot yellow-white core -> bright orange body -> deep ember crimson tips
          vec3 coreCol = vec3(1.0, 0.96, 0.72);
          vec3 midCol = vec3(1.0, 0.48, 0.08);
          vec3 tipCol = vec3(0.75, 0.10, 0.02);
          vec3 col = mix(coreCol, midCol, smoothstep(0.08, 0.48, uv.y));
          col = mix(col, tipCol, smoothstep(0.50, 0.92, uv.y));
          gl_FragColor = vec4(col * 1.35, alpha * 0.88);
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

    // Pre-allocated rising glowing ember sparks (zero runtime allocations)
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

    // 11. Vintage 1950s wooden tabletop radio on the reception desk (beside the mate & thermos)
    const radioGroup = new THREE.Group();
    radioGroup.name = 'ReceptionVintageRadio';
    radioGroup.position.set(LOBBY_RADIO_POS[0], LOBBY_RADIO_POS[1], LOBBY_RADIO_POS[2]);
    radioGroup.rotation.y = 0.28; // Angled slightly toward lobby center & both fixed cameras

    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0x3b2214,
      roughness: 0.52,
      metalness: 0.08,
    });
    const bakeliteMat = new THREE.MeshStandardMaterial({
      color: 0x19120e,
      roughness: 0.36,
      metalness: 0.14,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xbfc7cf,
      roughness: 0.24,
      metalness: 0.88,
    });

    // Stepped wooden plinth base (sits flush at y=0 relative to desk surface y=1.15)
    const radioBase = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.026, 0.24), darkWoodMat);
    radioBase.position.y = 0.013;
    radioBase.castShadow = true;
    radioBase.receiveShadow = true;
    radioGroup.add(radioBase);

    // Main curved-top walnut cabinet housing
    const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.255, 0.22), walnutMat);
    radioBody.position.y = 0.152;
    radioBody.castShadow = true;
    radioBody.receiveShadow = true;
    radioGroup.add(radioBody);

    // Upper beveled wooden crown molding
    const radioTop = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.024, 0.195), walnutMat);
    radioTop.position.y = 0.291;
    radioTop.castShadow = true;
    radioGroup.add(radioTop);

    // Front recessed dark bezel frame
    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.21, 0.014), bakeliteMat);
    frontBezel.position.set(0, 0.155, 0.107);
    radioGroup.add(frontBezel);

    // Woven gold-brown vintage speaker cloth texture
    const grilleCanvas = document.createElement('canvas');
    grilleCanvas.width = 128;
    grilleCanvas.height = 96;
    const gctx = grilleCanvas.getContext('2d');
    if (gctx) {
      gctx.fillStyle = '#3d2d1d';
      gctx.fillRect(0, 0, 128, 96);
      gctx.fillStyle = '#5c462e';
      for (let y = 0; y < 96; y += 4) {
        gctx.fillRect(0, y, 128, 2);
      }
      gctx.fillStyle = '#2b1e12';
      for (let x = 0; x < 128; x += 6) {
        gctx.fillRect(x, 0, 2, 96);
      }
    }
    const grilleTex = new THREE.CanvasTexture(grilleCanvas);
    grilleTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(grilleTex);

    const grilleMat = new THREE.MeshStandardMaterial({
      map: grilleTex,
      roughness: 0.9,
      metalness: 0.05,
    });
    const speakerGrille = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.165), grilleMat);
    speakerGrille.position.set(-0.082, 0.156, 0.115);
    radioGroup.add(speakerGrille);

    // Horizontal brass/walnut louver slats across the speaker grille
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.008, 0.009), brassMat);
      slat.position.set(-0.082, 0.156 + i * 0.032, 0.117);
      radioGroup.add(slat);
    }

    // Warm backlit amber AM frequency dial scale ("RADIO NAHUEL")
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

      // Dark outer glass border
      dctx.strokeStyle = '#331c0a';
      dctx.lineWidth = 5;
      dctx.strokeRect(3, 3, 154, 74);

      // Horizontal AM scale baseline & tick marks
      dctx.fillStyle = '#2d1607';
      dctx.fillRect(14, 44, 132, 2);
      for (let x = 18; x <= 142; x += 12) {
        const tall = (x - 18) % 24 === 0 ? 14 : 8;
        dctx.fillRect(x, 44 - tall, 2, tall);
      }

      // Vintage AM band numerals & station label
      dctx.font = 'bold 12px monospace';
      dctx.fillStyle = '#261205';
      dctx.fillText('550  840  1200', 18, 66);
      dctx.font = 'bold 10px serif';
      dctx.fillText('AM · BARILOCHE', 32, 21);

      // Glowing red-orange tuning needle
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

    // Brass trim around the illuminated dial
    const dialFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.008, 0.01), brassMat);
    dialFrameTop.position.set(0.112, 0.240, 0.117);
    radioGroup.add(dialFrameTop);
    const dialFrameBot = dialFrameTop.clone();
    dialFrameBot.position.y = 0.148;
    radioGroup.add(dialFrameBot);

    // Two Bakelite rotary control knobs (Volume & Tuning) with brass center caps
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

    // Small warm amber power pilot jewel lamp
    const pilotLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa3b })
    );
    pilotLamp.position.set(0.110, 0.092, 0.118);
    radioGroup.add(pilotLamp);

    // Telescoping chrome AM/SW antenna extending from rear-left corner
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

  updateRoomLighting(roomId: RoomId): void {
    const room = ROOMS[roomId];
    const [cx, , cz] = room.center;
    this.inLobby = roomId === 'lobby';

    // Move directional key light & shadow frustum onto active room
    this.dirLight.position.set(cx + 3.5, 8.5, cz + 4.5);
    this.dirLight.target.position.set(cx, 0, cz);
    this.dirLight.target.updateMatrixWorld();

    // Move pooled dim warm sconce lights to this room's sconces
    // In the Lobby, sconceLights[1] serves as the warm flickering hearth firelight (keeps dynamic lights <= 4)
    for (let i = 0; i < this.sconceLights.length; i++) {
      const light = this.sconceLights[i];
      if (this.inLobby && i === 1) {
        light.color.setHex(0xff7b29);
        light.distance = 13.0;
        light.decay = 1.55;
        light.position.set(
          LOBBY_FIREPLACE_POS[0] + 0.45,
          LOBBY_FIREPLACE_POS[1] + 0.46,
          LOBBY_FIREPLACE_POS[2]
        );
        light.intensity = 14.5;
        continue;
      }
      light.color.setHex(0xff9c48);
      light.distance = 11.5;
      light.decay = 1.65;
      const sc = room.sconces[i];
      if (sc) {
        light.position.set(sc.pos[0], sc.pos[1] - 0.1, sc.pos[2]);
        light.intensity = 6.2;
      } else {
        light.intensity = 0;
      }
    }
  }

  spawnBloodBurst(x: number, y: number, z: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 3.2,
        1.0 + Math.random() * 2.0,
        (Math.random() - 0.5) * 3.2
      );
      p.life = p.maxLife;
      spawned++;
      if (spawned >= 6) break;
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

  tickVfx(dt: number, elapsed: number): void {
    // Animate pickups (bob & rotate)
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      pk.group.position.y = pk.def.pos[1] + Math.sin(elapsed * 3.2 + pk.def.pos[0]) * 0.05;
      pk.group.rotation.y = elapsed * 1.8;
    }

    // Animate unread diary page glints
    for (const d of this.diaries) {
      const showGlint = !d.collected;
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

    // Subtle dim sconce flicker (skip index 1 when in lobby, where it drives the hearth firelight)
    for (let i = 0; i < this.sconceLights.length; i++) {
      if (this.inLobby && i === 1) continue;
      if (this.sconceLights[i].intensity > 0) {
        this.sconceLights[i].intensity = 6.0 + Math.sin(elapsed * 7.5 + i * 2.1) * 0.55;
      }
    }

    // Lobby fireplace animated flames, embers & warm flickering point light
    if (this.fireFlameMat) {
      this.fireFlameMat.uniforms.uTime.value = elapsed;
    }
    if (this.fireEmberMat) {
      const pulse = 0.82 + Math.sin(elapsed * 5.2) * 0.12 + Math.sin(elapsed * 11.7) * 0.06;
      this.fireEmberMat.color.setRGB(1.0, 0.30 + pulse * 0.12, 0.05);
    }
    if (this.radioDialMat && this.inLobby) {
      this.radioDialMat.emissiveIntensity =
        1.22 + Math.sin(elapsed * 6.4) * 0.08 + Math.sin(elapsed * 21.3) * 0.03;
    }
    if (this.inLobby) {
      const hearthLight = this.sconceLights[1];
      if (hearthLight) {
        const flicker =
          Math.sin(elapsed * 9.4) * 2.1 +
          Math.sin(elapsed * 16.8 + 1.1) * 1.25 +
          Math.sin(elapsed * 27.3 + 2.4) * 0.65;
        hearthLight.intensity = 14.5 + flicker;
        hearthLight.position.set(
          LOBBY_FIREPLACE_POS[0] + 0.45 + Math.sin(elapsed * 13.1) * 0.04,
          LOBBY_FIREPLACE_POS[1] + 0.46 + Math.sin(elapsed * 19.3) * 0.035,
          LOBBY_FIREPLACE_POS[2] + Math.cos(elapsed * 11.2) * 0.045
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
