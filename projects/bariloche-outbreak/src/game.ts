import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createAudio } from './webKit/audio.js';
import {
  deleteState,
  loadState,
  registerAutoSave,
  saveState,
  setTouchControls,
} from './webKit/platform.js';
type AudioManager = ReturnType<typeof createAudio>;
import {
  DIARY_PAGES,
  DOORS,
  ENV_INTERACTABLES,
  FLOOR_ZONES,
  LOBBY_FIREPLACE_POS,
  PICKUPS,
  ROOMS,
} from './hotelData';
import {
  DIARY_TEXT_ES,
  DOOR_TEXT_ES,
  ENV_TEXT_ES,
  getUI,
  ITEM_TEXT,
  loadSavedLang,
  PICKUP_LABELS_ES,
  ROOM_TITLES,
  saveLang,
  type Lang,
} from './i18n';
import { GridInventory, ITEM_CATALOG } from './inventory';
import { VintageRadioAudio } from './radioAudio';
import { warmupShaders } from './shaderWarmup';
import type {
  CheckpointSnapshot,
  DiaryPageDef,
  DoorDef,
  EnvInteractableDef,
  FloorSurface,
  InventoryItem,
  RoomId,
  ScreenState,
} from './types';
import { GameUI } from './ui';
import {
  HotelWorld,
  type DiaryPageEntity,
  type EnemyEntity,
  type PickupEntity,
} from './world';

const SAVE_KEY = 'bariloche_checkpoint_v1';
const MAG_CAPACITY = 12;
const FOCUS_AIM_DURATION = 0.85;
const FOCUS_READY_THRESHOLD = 0.96;
const QUICK_TURN_DURATION = 0.26;
const DOOR_TRANSITION_DURATION = 0.78;
const DOOR_SWAP_AT = 0.38;

interface EnemyCombatMeta {
  staggerAccum: number;
  flinchTimer: number;
  lungeTimer: number;
  lungeCooldown: number;
  kbVx: number;
  kbVz: number;
  kbTimer: number;
}

type ExtendedGameUI = GameUI & {
  setAimFocus?: (
    active: boolean,
    focus: number,
    lockedOn?: boolean,
    screenX?: number,
    screenY?: number
  ) => void;
  triggerDamagePulse?: (intensity?: number) => void;
  triggerCritFlash?: (isKill?: boolean) => void;
  setDoorFade: (active: boolean, roomTitle?: string) => void;
};

export class BarilocheGame {
  private canvas: HTMLCanvasElement;
  private renderer!: THREE.WebGLRenderer;
  private camera!: THREE.PerspectiveCamera;
  private world!: HotelWorld;
  private ui!: GameUI;
  private audio: AudioManager;
  private timer = new THREE.Timer();

  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private charController!: RAPIER.KinematicCharacterController;

  // Game state
  lang: Lang = loadSavedLang();
  screen: ScreenState = 'title';
  currentRoom: RoomId = 'lobby';
  inventory = new GridInventory();

  hp = 100;
  magAmmo = MAG_CAPACITY;
  score = 0;
  kills = 0;
  elapsedPlaySec = 0;

  playerX = 0;
  playerZ = 3.2;
  playerYaw = Math.PI; // Facing north toward reception desk & lobby

  private unlockedDoors = new Set<string>();
  private collectedDiaries = new Set<string>();
  private visitedRooms = new Set<RoomId>(['lobby']);
  private activeDiaryPage: DiaryPageDef | null = null;
  private envCommentIndex = new Map<string, number>();
  private enemyCombat = new Map<string, EnemyCombatMeta>();
  private lastCheckpoint: CheckpointSnapshot | null = null;
  private savedCheckpointAvailable = false;

  // Action & combat timers
  private keys = new Set<string>();
  private aiming = false;
  private mouseAiming = false;
  private keyAiming = false;
  private gamepadAiming = false;
  private aimFocus = 0;
  private focusLockCuePlayed = false;
  private lastHitCrit = false;
  private hitStopTimer = 0;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private shoveTimer = 0;
  private shoveCooldown = 0;
  private daggerTimer = 0;
  private recoilKick = 0;
  private muzzleTimer = 0;
  private walkCycle = 0;
  private moveBlend = 0;
  private sprintBlend = 0;
  private aimBlend = 0;
  private idleTime = 0;
  private lastWalkStepIndex = 0;
  private turnStepAccum = 0;
  private lastFootIsLeft = false;
  private currentFloorSurface: FloorSurface = 'hard';
  private creakTimer = 5.5;
  private transitionTimer = 0;
  private pendingDoor: DoorDef | null = null;

  // Classic RE 180° Quick-Turn & smooth tank movement / camera-cut continuity
  private quickTurnActive = false;
  private quickTurnElapsed = 0;
  private quickTurnStartYaw = 0;
  private quickTurnMidStepPlayed = false;
  private quickTurnCooldown = 0;
  private smoothTurnVel = 0;
  private smoothFwdVel = 0;
  private cameraCutGraceTimer = 0;
  private cameraCutLockedYaw: number | null = null;
  private cameraCutHeldDir = 0;

  // Survival horror resource pacing (herb fortitude & DANGER heartbeat)
  private herbFortitudeTimer = 0;
  private dangerHeartbeatTimer = 0.85;
  private showedHerbCombineHint = false;

  // Spatial creak buffers, surface Foley footstep buffers, procedural wind & fireplace audio
  private creakBuffers: AudioBuffer[] = [];
  private hardStepBuffers: AudioBuffer[] = [];
  private carpetStepBuffers: AudioBuffer[] = [];
  private lastHardStepIdx = -1;
  private lastCarpetStepIdx = -1;
  private windNodes: AudioNode[] = [];
  private windSources: AudioScheduledSourceNode[] = [];
  private fireGainNode: GainNode | null = null;
  private firePanNode: StereoPannerNode | null = null;
  private fireNodes: AudioNode[] = [];
  private fireSources: AudioScheduledSourceNode[] = [];
  private fireCrackleBuf: AudioBuffer | null = null;
  private fireCrackleTimer = 0.25;
  private vintageRadio = new VintageRadioAudio();
  private tmpFlashPos = new THREE.Vector3();
  private tmpMuzzlePos = new THREE.Vector3();
  private tmpMouthPos = new THREE.Vector3();
  private tmpMouthQuat = new THREE.Quaternion();
  private tmpMouthFwd = new THREE.Vector3();
  private tmpLaserStart = new THREE.Vector3();
  private tmpLaserEnd = new THREE.Vector3();
  private tmpPromptPos = new THREE.Vector3();
  private tmpAimProj = new THREE.Vector3();
  private tmpCamRight = new THREE.Vector3();
  private lastTouchControlSig = '';

  // Grab mechanic
  private grabbedBy: EnemyEntity | null = null;
  private grabEscapeProgress = 0;
  private grabBiteTimer = 0;
  private invulnTimer = 0;

  // Fixed camera state & tactile recoil shake
  private activeCameraId = '';
  private cameraBasePos = new THREE.Vector3();
  private cameraBaseLookAt = new THREE.Vector3();
  private cameraBaseFov = 48;
  private cameraShake = 0;
  private cameraFovKick = 0;

  // Physics accumulator
  private simAccum = 0;
  private rafId = 0;
  private unsubscribeAutoSave: (() => void) | null = null;
  private audioUnlocked = false;
  private lastTouchTime = 0;
  private lastGamepadFire = false;
  private lastGamepadInteract = false;
  private lastGamepadShove = false;
  private lastGamepadReload = false;
  private lastGamepadInventory = false;
  private lastGamepadPause = false;
  private lastGamepadQuickTurn = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.audio = createAudio({ bgmVolume: 0.56, sfxVolume: 0.90 });
  }

  private getExtUI(): ExtendedGameUI | undefined {
    return this.ui as ExtendedGameUI | undefined;
  }

  private callSetDoorFade(active: boolean, roomTitle?: string): void {
    this.getExtUI()?.setDoorFade(active, roomTitle);
  }

  private callSetAimFocus(
    active: boolean,
    focus: number,
    lockedOn = false,
    screenX?: number,
    screenY?: number
  ): void {
    this.getExtUI()?.setAimFocus?.(active, focus, lockedOn, screenX, screenY);
  }

  private callTriggerDamagePulse(intensity = 0.85): void {
    this.getExtUI()?.triggerDamagePulse?.(intensity);
  }

  private callTriggerCritFlash(isKill = false): void {
    this.getExtUI()?.triggerCritFlash?.(isKill);
  }

  private getEnemyMeta(id: string): EnemyCombatMeta {
    let meta = this.enemyCombat.get(id);
    if (!meta) {
      meta = {
        staggerAccum: 0,
        flinchTimer: 0,
        lungeTimer: 0,
        lungeCooldown: 0,
        kbVx: 0,
        kbVz: 0,
        kbTimer: 0,
      };
      this.enemyCombat.set(id, meta);
    }
    return meta;
  }

  async init(): Promise<void> {
    await RAPIER.init();

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 60);

    this.world = new HotelWorld(RAPIER);
    await this.world.load(RAPIER);

    // Player kinematic body + character controller
    // Capsule half-height 0.55 + radius 0.32 = 0.87; y = 0.92 keeps bottom 0.05m above y=0 floor (> 0.04m offset)
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      this.playerX,
      0.92,
      this.playerZ
    );
    this.playerBody = this.world.physicsWorld.createRigidBody(bodyDesc);
    this.playerCollider = this.world.physicsWorld.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.32),
      this.playerBody
    );
    this.charController = this.world.physicsWorld.createCharacterController(0.04);
    this.charController.setSlideEnabled(true);

    this.ui = new GameUI(
      {
        onStartNew: () => this.startNewGame(),
        onContinue: () => this.continueFromSavedCheckpoint(),
        onResume: () => this.setScreen('playing'),
        onToggleInventory: () => this.toggleInventory(),
        onTogglePause: () => this.togglePause(),
        onToggleMute: () => {
          this.unlockAudio();
          this.audio.toggleMute();
          this.ui.setMuted(this.audio.isMuted());
        },
        onToggleLanguage: () => this.toggleLanguage(),
        onToggleProMode: () => this.toggleProMode(),
        onCloseNote: () => this.closeNote(),
        onLoadCheckpoint: () => this.restoreLastCheckpoint(),
        onRestartGame: () => this.startNewGame(),
        onUseItem: (item) => this.handleUseItem(item),
        onCombineItems: (a, b) => this.handleCombineItems(a, b),
        onMoveItem: (id, x, y) => {
          if (this.inventory.moveItem(id, x, y)) {
            this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
          }
        },
        onRotateItem: (id) => {
          if (this.inventory.rotateItem(id)) {
            this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
          } else {
            this.ui.showBanner(getUI(this.lang).bannerCannotRotate, 1.8);
          }
        },
        onDiscardItem: (id) => {
          this.inventory.removeItem(id);
          this.syncHud();
          this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
        },
        onInteract: () => {
          if (this.screen !== 'playing') return;
          this.unlockAudio();
          if (this.grabbedBy) this.tryBreakFree();
          else this.tryInteract();
        },
        onUiClick: () => {
          this.unlockAudio();
          this.audio.playSfx('ui_click');
        },
      },
      this.lang
    );

    // Load audio tracks (non-blocking if any fail) — Bariloche forest ambience, no music
    void this.audio.load({
      ambience: 'assets/audio/ambience_forest.mp3',
      hotel_creak_1: 'assets/audio/hotel_creak_1.wav',
      hotel_creak_2: 'assets/audio/hotel_creak_2.wav',
      hotel_creak_3: 'assets/audio/hotel_creak_3.wav',
      footstep: 'assets/audio/footstep.wav',
      footstep_hard_1: 'assets/audio/footstep_hard_1.wav',
      footstep_hard_2: 'assets/audio/footstep_hard_2.wav',
      footstep_hard_3: 'assets/audio/footstep_hard_3.wav',
      footstep_hard_4: 'assets/audio/footstep_hard_4.wav',
      footstep_carpet_1: 'assets/audio/footstep_carpet_1.wav',
      footstep_carpet_2: 'assets/audio/footstep_carpet_2.wav',
      footstep_carpet_3: 'assets/audio/footstep_carpet_3.wav',
      footstep_carpet_4: 'assets/audio/footstep_carpet_4.wav',
      pistol_shot: 'assets/audio/pistol_shot.wav',
      empty_click: 'assets/audio/empty_click.wav',
      reload: 'assets/audio/reload.wav',
      shove: 'assets/audio/shove.wav',
      dagger_stab: 'assets/audio/dagger_stab.wav',
      zombie_groan: 'assets/audio/zombie_groan.wav',
      zombie_hit: 'assets/audio/zombie_hit.wav',
      player_hurt: 'assets/audio/player_hurt.wav',
      door_open: 'assets/audio/door_open.wav',
      door_locked: 'assets/audio/door_locked.wav',
      pickup: 'assets/audio/pickup.wav',
      ui_click: 'assets/audio/ui_click.wav',
      checkpoint: 'assets/audio/checkpoint.wav',
    });

    // Check for saved doorway checkpoint
    const saved = await loadState<CheckpointSnapshot | null>(SAVE_KEY, null);
    if (saved && typeof saved === 'object' && saved.schemaVersion === 1 && ROOMS[saved.room]) {
      this.lastCheckpoint = saved;
      this.savedCheckpointAvailable = true;
    }

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.bindInput();

    // Position player & lobby camera for title backdrop
    this.placePlayer(0, 3.2, Math.PI, 'lobby');
    this.updateFixedCamera(true);
    this.syncPlayerVisuals(0);

    // Warm up WebGL2 shaders behind loading gate
    await warmupShaders({
      renderer: this.renderer,
      scene: this.world.scene,
      camera: this.camera,
      textures: this.world.textures,
    });

    this.ui.setMuted(this.audio.isMuted());
    this.ui.setProMode(this.proMode);
    this.world.setProMode(this.proMode);
    this.ui.setReady(this.savedCheckpointAvailable);
    this.setScreen('title');
    this.registerWindowHandle();

    this.unsubscribeAutoSave = registerAutoSave(
      () => (this.lastCheckpoint ? { [SAVE_KEY]: this.lastCheckpoint } : {}),
      { intervalMs: 12000 }
    );

    this.startLoop();
  }

  private unlockAudio(): void {
    if (this.audioUnlocked) return;
    this.audioUnlocked = true;
    this.audio.unlock();
    this.audio.playBgm('ambience', { loop: true, volume: 0.56, fadeMs: 1200 });
    this.startWindHowlSynth();
    this.startFireplaceAudio();
    if (this.audio.context && this.audio.bgmGain) {
      this.vintageRadio.start(
        this.audio.context,
        this.audio.bgmGain,
        this.currentRoom,
        this.audio.sfxGain
      );
    }
    void this.loadSpatialCreaks();
    void this.loadFootstepBuffers();
  }

  private startWindHowlSynth(): void {
    const ctx = this.audio.context;
    const bus = this.audio.bgmGain;
    if (!ctx || !bus || this.windSources.length > 0) return;

    try {
      // 6-second pink-ish noise loop for organic non-repeating howling wind swells
      const len = Math.floor(ctx.sampleRate * 6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + white * 0.5362) * 0.05;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      // Two resonant howling wind bands with slow, incommensurate LFO pitch & volume swells
      const bands = [
        { baseFreq: 315, sweepHz: 85, q: 5.8, pitchRate: 0.073, gainBase: 0.16, gainSwing: 0.11, gainRate: 0.059 },
        { baseFreq: 545, sweepHz: 115, q: 6.6, pitchRate: 0.107, gainBase: 0.09, gainSwing: 0.07, gainRate: 0.083 },
      ];

      for (const b of bands) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = b.baseFreq;
        filter.Q.value = b.q;

        const outGain = ctx.createGain();
        outGain.gain.value = b.gainBase;

        const pitchLfo = ctx.createOscillator();
        pitchLfo.type = 'sine';
        pitchLfo.frequency.value = b.pitchRate;
        const pitchDepth = ctx.createGain();
        pitchDepth.gain.value = b.sweepHz;
        pitchLfo.connect(pitchDepth).connect(filter.frequency);

        const gainLfo = ctx.createOscillator();
        gainLfo.type = 'sine';
        gainLfo.frequency.value = b.gainRate;
        const gainDepth = ctx.createGain();
        gainDepth.gain.value = b.gainSwing;
        gainLfo.connect(gainDepth).connect(outGain.gain);

        noise.connect(filter).connect(outGain).connect(bus);
        pitchLfo.start();
        gainLfo.start();
        this.windSources.push(pitchLfo, gainLfo);
        this.windNodes.push(filter, outGain, pitchDepth, gainDepth);
      }

      noise.start();
      this.windSources.push(noise);
      this.windNodes.push(noise);
    } catch {
      // Non-fatal if WebAudio context is restricted
    }
  }

  private startFireplaceAudio(): void {
    const ctx = this.audio.context;
    const bus = this.audio.bgmGain;
    if (!ctx || !bus || this.fireSources.length > 0) return;

    try {
      // Warm looped noise buffer for hearth rumble & flame flutter
      const len = Math.floor(ctx.sampleRate * 4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 1.8 + white * 0.08;
      }

      // Short crisp noise buffer reused for individual wood crackles/pops
      const crackLen = Math.floor(ctx.sampleRate * 0.032);
      const crackBuf = ctx.createBuffer(1, crackLen, ctx.sampleRate);
      const cdata = crackBuf.getChannelData(0);
      for (let i = 0; i < crackLen; i++) {
        const t = i / crackLen;
        cdata[i] = (Math.random() * 2 - 1) * Math.exp(-t * 9.0);
      }
      this.fireCrackleBuf = crackBuf;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.currentRoom === 'lobby' ? 0.34 : 0.0;
      this.fireGainNode = masterGain;

      let outNode: AudioNode = masterGain;
      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = -0.35;
        this.firePanNode = pan;
        masterGain.connect(pan).connect(bus);
        this.fireNodes.push(pan);
      } else {
        masterGain.connect(bus);
      }
      this.fireNodes.push(masterGain);

      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      // Warm low hearth rumble
      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.value = 185;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.55;
      noise.connect(rumbleLp).connect(rumbleGain).connect(outNode);

      // Flame flutter mid-band
      const flutterBp = ctx.createBiquadFilter();
      flutterBp.type = 'bandpass';
      flutterBp.frequency.value = 540;
      flutterBp.Q.value = 1.6;
      const flutterGain = ctx.createGain();
      flutterGain.gain.value = 0.16;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 4.3;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.08;
      lfo.connect(lfoDepth).connect(flutterGain.gain);
      noise.connect(flutterBp).connect(flutterGain).connect(outNode);

      noise.start();
      lfo.start();
      this.fireSources.push(noise, lfo);
      this.fireNodes.push(noise, rumbleLp, rumbleGain, flutterBp, flutterGain, lfo, lfoDepth);
    } catch {
      // Non-fatal if WebAudio is restricted
    }
  }

  private triggerFireCrackle(): void {
    const ctx = this.audio.context;
    if (!ctx || ctx.state !== 'running' || !this.fireGainNode || !this.fireCrackleBuf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.fireCrackleBuf;
      src.playbackRate.value = 0.75 + Math.random() * 0.7;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100 + Math.random() * 2800;
      bp.Q.value = 1.4 + Math.random() * 1.8;

      const g = ctx.createGain();
      g.gain.value = 0.22 + Math.random() * 0.30;

      src.connect(bp).connect(g).connect(this.fireGainNode);
      src.start();
    } catch {
      // Ignore transient WebAudio errors
    }
  }

  private updateFireplaceAudio(dt: number): void {
    const ctx = this.audio.context;
    if (!ctx || !this.fireGainNode) return;
    const now = ctx.currentTime;

    if (this.currentRoom !== 'lobby' || (this.screen !== 'playing' && this.screen !== 'title')) {
      this.fireGainNode.gain.setTargetAtTime(0.0, now, 0.08);
      return;
    }

    const dx = LOBBY_FIREPLACE_POS[0] - this.playerX;
    const dz = LOBBY_FIREPLACE_POS[2] - this.playerZ;
    const distSq = dx * dx + dz * dz;
    // Audible warm presence across the lobby, richer near the hearth
    const atten = Math.max(0.18, Math.min(1.0, 1.0 / (1.0 + distSq * 0.042)));
    this.fireGainNode.gain.setTargetAtTime(0.42 * atten, now, 0.12);

    if (this.firePanNode && this.camera) {
      this.tmpCamRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const toFireX = LOBBY_FIREPLACE_POS[0] - this.camera.position.x;
      const toFireZ = LOBBY_FIREPLACE_POS[2] - this.camera.position.z;
      const len = Math.max(0.01, Math.hypot(toFireX, toFireZ));
      const pan = THREE.MathUtils.clamp(
        (toFireX / len) * this.tmpCamRight.x + (toFireZ / len) * this.tmpCamRight.z,
        -0.75,
        0.75
      );
      this.firePanNode.pan.setTargetAtTime(pan, now, 0.12);
    }

    this.fireCrackleTimer -= dt;
    if (this.fireCrackleTimer <= 0) {
      this.fireCrackleTimer = 0.09 + Math.random() * 0.36;
      this.triggerFireCrackle();
    }
  }

  private async loadSpatialCreaks(): Promise<void> {
    const ctx = this.audio.context;
    if (!ctx) return;
    const urls = [
      'assets/audio/hotel_creak_1.wav',
      'assets/audio/hotel_creak_2.wav',
      'assets/audio/hotel_creak_3.wav',
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.creakBuffers.push(decoded);
      } catch {
        // Fallback to audio.playSfx handles missing buffers
      }
    }
  }

  private async loadFootstepBuffers(): Promise<void> {
    const ctx = this.audio.context;
    if (!ctx) return;
    const loadGroup = async (urls: string[], dest: AudioBuffer[]) => {
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          dest.push(decoded);
        } catch {
          // Fallback to audio.playSfx handles missing buffers
        }
      }
    };
    await Promise.all([
      loadGroup(
        [
          'assets/audio/footstep_hard_1.wav',
          'assets/audio/footstep_hard_2.wav',
          'assets/audio/footstep_hard_3.wav',
          'assets/audio/footstep_hard_4.wav',
        ],
        this.hardStepBuffers
      ),
      loadGroup(
        [
          'assets/audio/footstep_carpet_1.wav',
          'assets/audio/footstep_carpet_2.wav',
          'assets/audio/footstep_carpet_3.wav',
          'assets/audio/footstep_carpet_4.wav',
        ],
        this.carpetStepBuffers
      ),
    ]);
  }

  /** Detect floor surface under (x, z) by checking overlaid rug/carpet zones before room base floor. */
  private getFloorSurfaceAt(x: number, z: number): FloorSurface {
    for (const zone of FLOOR_ZONES) {
      if (zone.room !== this.currentRoom) continue;
      const dx = x - zone.center[0];
      const dz = z - zone.center[1];
      const rot = zone.rotY ?? 0;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const localX = dx * cos - dz * sin;
      const localZ = -dx * sin - dz * cos;
      if (Math.abs(localX) <= zone.size[0] * 0.5 && Math.abs(localZ) <= zone.size[1] * 0.5) {
        return zone.surface;
      }
    }
    return ROOMS[this.currentRoom].floorTex === 'carpet' ? 'carpet' : 'hard';
  }

  private playFootstep(kind: 'walk' | 'sprint' | 'back' | 'pivot'): void {
    const surface = this.getFloorSurfaceAt(this.playerX, this.playerZ);
    this.currentFloorSurface = surface;
    this.lastFootIsLeft = !this.lastFootIsLeft;

    const isHard = surface === 'hard';
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    const buffers = isHard ? this.hardStepBuffers : this.carpetStepBuffers;

    // Pick a non-repeating variant index
    let idx = 0;
    if (buffers.length > 1) {
      const prev = isHard ? this.lastHardStepIdx : this.lastCarpetStepIdx;
      idx = Math.floor(Math.random() * buffers.length);
      if (idx === prev) idx = (idx + 1 + Math.floor(Math.random() * (buffers.length - 1))) % buffers.length;
      if (isHard) this.lastHardStepIdx = idx;
      else this.lastCarpetStepIdx = idx;
    }

    // Per-gait volume and pitch tuning
    const baseGain = isHard
      ? kind === 'sprint'
        ? 0.62
        : kind === 'walk'
        ? 0.50
        : kind === 'back'
        ? 0.40
        : 0.25
      : kind === 'sprint'
      ? 0.48
      : kind === 'walk'
      ? 0.37
      : kind === 'back'
      ? 0.30
      : 0.20;

    const gainVar = baseGain * (0.90 + Math.random() * 0.20);
    const footPitchBias = this.lastFootIsLeft ? -0.02 : 0.02;
    const gaitRate = kind === 'sprint' ? 1.07 : kind === 'back' ? 0.93 : kind === 'pivot' ? 0.96 : 1.0;
    const rate = gaitRate + footPitchBias + (Math.random() * 0.12 - 0.06);

    if (ctx && bus && ctx.state === 'running' && buffers.length > 0) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffers[idx];
        src.playbackRate.value = rate;

        // Subtle per-step tonal coloration (and extra damping on pivot scuffs / carpet)
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = isHard
          ? kind === 'pivot'
            ? 2200 + Math.random() * 600
            : 4600 + Math.random() * 1400
          : kind === 'pivot'
          ? 780 + Math.random() * 200
          : 1050 + Math.random() * 320;

        const gain = ctx.createGain();
        gain.gain.value = gainVar;

        let tailTarget: AudioNode = gain;
        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (this.lastFootIsLeft ? -0.08 : 0.08) + (Math.random() * 0.04 - 0.02);
          src.connect(filter).connect(gain).connect(pan).connect(bus);
          tailTarget = pan;
        } else {
          src.connect(filter).connect(gain).connect(bus);
        }

        // Extra spacious interior hall slap-echo tap on hard floors in the Grand Reception Lobby
        if (isHard && this.currentRoom === 'lobby' && kind !== 'pivot') {
          const delay = ctx.createDelay(0.4);
          delay.delayTime.value = 0.135 + Math.random() * 0.022;
          const echoLp = ctx.createBiquadFilter();
          echoLp.type = 'lowpass';
          echoLp.frequency.value = 1250;
          const echoGain = ctx.createGain();
          echoGain.gain.value = kind === 'sprint' ? 0.24 : 0.18;
          tailTarget.connect(delay).connect(echoLp).connect(echoGain).connect(bus);
        }

        src.start();
        return;
      } catch {
        // Fall through to standard SFX playback
      }
    }

    const fallbackKeys = isHard
      ? (['footstep_hard_1', 'footstep_hard_2', 'footstep_hard_3', 'footstep_hard_4'] as const)
      : (['footstep_carpet_1', 'footstep_carpet_2', 'footstep_carpet_3', 'footstep_carpet_4'] as const);
    const key = fallbackKeys[Math.floor(Math.random() * fallbackKeys.length)];
    this.audio.playSfx(key, { volume: gainVar, rate, jitter: 0.05 });
  }

  private playSpatialCreak(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (ctx && bus && ctx.state === 'running' && this.creakBuffers.length > 0) {
      try {
        const buf = this.creakBuffers[Math.floor(Math.random() * this.creakBuffers.length)];
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.86 + Math.random() * 0.28;

        // Subtle distance low-pass + stereo pan left/right down the corridor
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 950 + Math.random() * 650;

        const gain = ctx.createGain();
        gain.gain.value = 0.28 + Math.random() * 0.14;

        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.72;
          src.connect(lp).connect(pan).connect(gain).connect(bus);
        } else {
          src.connect(lp).connect(gain).connect(bus);
        }
        src.start();
        return;
      } catch {
        // Fall through to standard SFX playback
      }
    }
    const keys = ['hotel_creak_1', 'hotel_creak_2', 'hotel_creak_3'] as const;
    const creakKey = keys[Math.floor(Math.random() * keys.length)];
    this.audio.playSfx(creakKey, { volume: 0.30, jitter: 0.14 });
  }

  private updateAimingState(): void {
    this.keyAiming = this.keys.has('KeyJ');
    const nextAiming = !this.quickTurnActive && (this.mouseAiming || this.keyAiming || this.gamepadAiming);
    if (!nextAiming && this.aiming) {
      this.aimFocus = 0;
      this.focusLockCuePlayed = false;
      this.callSetAimFocus(false, 0, false);
    }
    this.aiming = nextAiming;
  }

  private clearInputState(): void {
    this.keys.clear();
    this.mouseAiming = false;
    this.keyAiming = false;
    this.gamepadAiming = false;
    this.aiming = false;
    this.aimFocus = 0;
    this.focusLockCuePlayed = false;
    this.smoothTurnVel = 0;
    this.smoothFwdVel = 0;
    this.callSetAimFocus(false, 0, false);
  }

  private tryQuickTurn(): void {
    if (
      this.screen !== 'playing' ||
      this.transitionTimer > 0 ||
      this.grabbedBy ||
      this.quickTurnActive ||
      this.quickTurnCooldown > 0 ||
      this.reloadTimer > 0
    ) {
      return;
    }
    // Cancel aiming cleanly for classic RE snappy 180° escape pivot
    this.aiming = false;
    this.aimFocus = 0;
    this.focusLockCuePlayed = false;
    this.callSetAimFocus(false, 0, false);
    this.world.setAimLaser(false);

    this.quickTurnActive = true;
    this.quickTurnElapsed = 0;
    this.quickTurnStartYaw = this.playerYaw;
    this.quickTurnMidStepPlayed = false;
    this.quickTurnCooldown = 0.52;
    this.cameraCutLockedYaw = null;
    this.smoothTurnVel = 0;
    this.playFootstep('pivot');
    navigator.vibrate?.(14);
  }

  /** Keep mobile touch controls stable while playing so D-pad movement is never interrupted by nearby props/enemies. */
  private applyTouchControls(): void {
    if (this.screen !== 'playing') {
      if (this.lastTouchControlSig !== 'none') {
        this.lastTouchControlSig = 'none';
        setTouchControls(null);
      }
      return;
    }

    const sig = `playing|${this.lang}`;
    if (sig === this.lastTouchControlSig) return;
    this.lastTouchControlSig = sig;

    const es = this.lang === 'es';
    setTouchControls({
      dpad: 'wasd',
      a: { label: es ? 'USAR' : 'ACT', key: 'KeyE' },
      b: { label: es ? 'EMPUJ.' : 'SHOVE', key: 'KeyQ' },
      x: { label: es ? 'FUEGO' : 'FIRE', key: 'Space' },
      y: { label: es ? 'RECAR.' : 'RELOAD', key: 'KeyR' },
    });
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      // Prevent browser scrolling / focus tabbing while in-game or reading notes
      if (
        this.screen === 'playing' &&
        (e.code === 'Space' ||
          e.code === 'Tab' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        e.preventDefault();
      }

      // Closing an open diary note overlay with E, Escape, Space, or Enter
      if (this.screen === 'note') {
        if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (e.repeat) return;
          this.audio.playSfx('ui_click');
          this.closeNote();
        }
        return;
      }

      if (e.code === 'Tab' || e.code === 'KeyI') {
        if (this.screen === 'playing' || this.screen === 'inventory') {
          e.preventDefault();
          if (e.repeat) return;
          this.toggleInventory();
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'playing' || this.screen === 'paused') {
          e.preventDefault();
          if (e.repeat) return;
          this.togglePause();
        } else if (this.screen === 'inventory') {
          e.preventDefault();
          if (e.repeat) return;
          this.setScreen('playing');
        }
        return;
      }

      if (this.screen !== 'playing') return;

      // Ignore browser/OS shortcut chords (Ctrl/Alt/Meta) so swallowed keyup events never stick keys
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      this.keys.add(e.code);
      this.unlockAudio();

      if (e.code === 'KeyJ') {
        this.updateAimingState();
        return;
      }

      if (e.repeat) return;

      // Classic Resident Evil 180° Quick-Turn: [F] key OR [S/Down + Shift] tap
      const holdingBack = this.keys.has('KeyS') || this.keys.has('ArrowDown');
      const holdingFwd = this.keys.has('KeyW') || this.keys.has('ArrowUp');
      const holdingShift = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      if (e.code === 'KeyF') {
        this.tryQuickTurn();
      } else if (
        ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && holdingBack && !holdingFwd) ||
        ((e.code === 'KeyS' || e.code === 'ArrowDown') && holdingShift && !holdingFwd)
      ) {
        this.tryQuickTurn();
      } else if (e.code === 'KeyE') {
        if (this.grabbedBy) this.tryBreakFree();
        else this.tryInteract();
      } else if (e.code === 'Space') {
        if (this.grabbedBy) this.tryBreakFree();
        else this.tryShoot();
      } else if (e.code === 'KeyQ') {
        if (this.grabbedBy) this.tryBreakFree();
        else this.tryShove();
      } else if (e.code === 'KeyR') {
        this.tryReload();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.screen === 'playing') {
        e.preventDefault();
      }
      if (e.code === 'KeyJ') {
        this.updateAimingState();
      }
    });

    window.addEventListener('blur', () => {
      this.clearInputState();
    });
    window.addEventListener('pointercancel', () => {
      this.clearInputState();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearInputState();
      }
    });

    // Track touch timestamps so synthetic compat mousedown events on touch screens do not fire/aim
    this.canvas.addEventListener(
      'touchstart',
      () => {
        this.lastTouchTime = performance.now();
        this.unlockAudio();
      },
      { passive: true }
    );

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.mouseAiming && (e.buttons & 2) === 0) {
        this.mouseAiming = false;
        this.updateAimingState();
      }
    });

    // Use mousedown/mouseup (not pointerdown/pointerup) so simultaneous Right-Click Aim + Left-Click Fire
    // fires discrete button events and never leaves mouseAiming stuck when released in any order.
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.screen !== 'playing') return;
      if (performance.now() - this.lastTouchTime < 500) return;
      this.unlockAudio();
      if (e.button === 2) {
        this.mouseAiming = true;
        this.updateAimingState();
      } else if (e.button === 0) {
        if (this.grabbedBy) {
          this.tryBreakFree();
        } else {
          this.tryShoot();
        }
      }
    });

    const syncMouseAimButtons = (e: MouseEvent | PointerEvent) => {
      if (!this.mouseAiming) return;
      if ('pointerType' in e && e.pointerType === 'touch') return;
      if ((e.buttons & 2) === 0) {
        this.mouseAiming = false;
        this.updateAimingState();
      }
    };

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2 || (this.mouseAiming && (e.buttons & 2) === 0)) {
        this.mouseAiming = false;
        this.updateAimingState();
      }
    });
    window.addEventListener('mousemove', syncMouseAimButtons);
    window.addEventListener('pointermove', syncMouseAimButtons);
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  toggleLanguage(): void {
    this.lang = this.lang === 'en' ? 'es' : 'en';
    saveLang(this.lang);
    this.ui.setLanguage(this.lang);
    this.applyTouchControls();
    this.syncHud();
    if (this.screen === 'victory') {
      this.ui.setVictoryStats(
        this.kills,
        this.elapsedPlaySec,
        this.score,
        this.collectedDiaries.size,
        DIARY_PAGES.length
      );
    }
  }

  private proMode = (() => {
    try {
      return localStorage.getItem('bariloche_pro_mode') === '1';
    } catch {
      return false;
    }
  })();

  toggleProMode(): void {
    this.proMode = !this.proMode;
    try {
      localStorage.setItem('bariloche_pro_mode', this.proMode ? '1' : '0');
    } catch { /* ignore */ }
    this.ui.setProMode(this.proMode);
    this.world.setProMode(this.proMode);
    if (this.proMode) {
      this.ui.setInteractPrompt(null);
    }
    this.ui.showBanner(
      this.lang === 'es'
        ? this.proMode
          ? 'MODO PRO ACTIVADO — Sin brillos ni avisos'
          : 'MODO ESTÁNDAR ACTIVADO'
        : this.proMode
          ? 'PRO MODE ON — No highlights or prompts'
          : 'STANDARD MODE ON',
      2.4
    );
  }

  setScreen(next: ScreenState): void {
    this.screen = next;
    this.ui.setScreen(next);
    if (next === 'playing') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.applyTouchControls();
    } else {
      this.applyTouchControls();
      this.clearInputState();
      this.world?.setAimLaser(false);
    }
    this.syncWindowState();
  }

  toggleInventory(): void {
    if (this.screen === 'playing') {
      this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
      this.setScreen('inventory');
    } else if (this.screen === 'inventory') {
      this.setScreen('playing');
    }
  }

  togglePause(): void {
    if (this.screen === 'playing') this.setScreen('paused');
    else if (this.screen === 'paused') this.setScreen('playing');
  }

  private openNote(page: DiaryPageDef, isFirstDiscovery: boolean): void {
    this.activeDiaryPage = page;
    this.ui.showNote(page);
    this.setScreen('note');
    if (isFirstDiscovery) {
      const locTitle =
        this.lang === 'es' && DIARY_TEXT_ES[page.id] ? DIARY_TEXT_ES[page.id].title : page.title;
      this.ui.showBanner(
        getUI(this.lang).bannerDiaryCollected(
          locTitle,
          this.collectedDiaries.size,
          DIARY_PAGES.length
        ),
        3.0
      );
    }
  }

  closeNote(): void {
    const page = this.activeDiaryPage;
    this.activeDiaryPage = null;
    this.setScreen('playing');
    if (page) {
      const comment =
        this.lang === 'es' && DIARY_TEXT_ES[page.id]
          ? DIARY_TEXT_ES[page.id].pickupComment
          : page.pickupComment;
      this.ui.showSubtitle(comment, 4.4);
    }
  }

  private resetActionTimers(): void {
    this.mouseAiming = false;
    this.keyAiming = false;
    this.gamepadAiming = false;
    this.aiming = false;
    this.aimFocus = 0;
    this.focusLockCuePlayed = false;
    this.lastHitCrit = false;
    this.hitStopTimer = 0;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.shoveTimer = 0;
    this.shoveCooldown = 0;
    this.daggerTimer = 0;
    this.recoilKick = 0;
    this.muzzleTimer = 0;
    this.transitionTimer = 0;
    this.pendingDoor = null;
    this.quickTurnActive = false;
    this.quickTurnElapsed = 0;
    this.quickTurnCooldown = 0;
    this.smoothTurnVel = 0;
    this.smoothFwdVel = 0;
    this.cameraCutGraceTimer = 0;
    this.cameraCutLockedYaw = null;
    this.cameraCutHeldDir = 0;
    this.cameraShake = 0;
    this.cameraFovKick = 0;
    this.callSetDoorFade(false);
    this.callSetAimFocus(false, 0, false);
    this.ui.setGrabPrompt(false, false, 0);
    this.world.setAimLaser(false);
  }

  startNewGame(): void {
    this.unlockAudio();
    void deleteState(SAVE_KEY);
    this.savedCheckpointAvailable = false;

    this.hp = 100;
    this.magAmmo = MAG_CAPACITY;
    this.score = 0;
    this.kills = 0;
    this.elapsedPlaySec = 0;
    this.grabbedBy = null;
    this.grabEscapeProgress = 0;
    this.herbFortitudeTimer = 0;
    this.dangerHeartbeatTimer = 0.85;
    this.showedHerbCombineHint = false;
    this.unlockedDoors.clear();
    this.collectedDiaries.clear();
    this.visitedRooms = new Set<RoomId>(['lobby']);
    this.activeDiaryPage = null;
    this.envCommentIndex.clear();
    this.enemyCombat.clear();
    this.inventory.resetDefault();
    this.resetActionTimers();
    this.world.playerRig.reset();

    // Reset pickups
    for (const pk of this.world.pickups) {
      pk.collected = false;
      pk.group.visible = true;
    }

    // Reset diary pages
    for (const d of this.world.diaries) {
      d.collected = false;
    }

    // Reset enemies
    for (const z of this.world.enemies) {
      z.alive = true;
      z.hp = z.maxHp;
      z.x = z.def.pos[0];
      z.z = z.def.pos[2];
      z.yaw = z.def.yaw;
      z.state = 'idle';
      z.staggerTimer = 0;
      z.attackCooldown = 0;
      z.moveBlend = 0;
      z.staggerBlend = 0;
      z.grabBlend = 0;
      z.deathProgress = 0;
      z.rig.root.position.set(z.x, 0, z.z);
      z.rig.root.rotation.set(0, z.yaw, 0);
      z.rig.root.visible = true;
      z.skeletalRig?.reset();
      z.skeletalRig?.setHitFlash(0);
    }

    this.placePlayer(0, 3.2, Math.PI, 'lobby');
    this.saveCheckpoint(false);
    this.syncHud();
    this.setScreen('playing');
    this.ui.showBanner(getUI(this.lang).bannerStartGoal, 4.0);
  }

  continueFromSavedCheckpoint(): void {
    this.unlockAudio();
    if (this.lastCheckpoint) {
      this.applyCheckpoint(this.lastCheckpoint);
      this.setScreen('playing');
      this.ui.showBanner(getUI(this.lang).bannerResumedCheckpoint, 2.5);
    } else {
      this.startNewGame();
    }
  }

  restoreLastCheckpoint(): void {
    this.unlockAudio();
    if (this.lastCheckpoint) {
      this.applyCheckpoint(this.lastCheckpoint);
      this.setScreen('playing');
      this.ui.showBanner(getUI(this.lang).bannerRestoredCheckpoint, 2.5);
    } else {
      this.startNewGame();
    }
  }

  private buildSnapshot(): CheckpointSnapshot {
    return {
      schemaVersion: 1,
      room: this.currentRoom,
      playerPos: {
        x: Math.round(this.playerX * 100) / 100,
        y: 0,
        z: Math.round(this.playerZ * 100) / 100,
      },
      playerYaw: Math.round(this.playerYaw * 1000) / 1000,
      hp: Math.max(1, Math.round(this.hp)),
      magAmmo: this.magAmmo,
      inventory: this.inventory.snapshot(),
      collectedPickups: this.world.pickups.filter((p) => p.collected).map((p) => p.def.id),
      collectedDiaries: Array.from(this.collectedDiaries),
      unlockedDoors: Array.from(this.unlockedDoors),
      deadEnemies: this.world.enemies.filter((e) => !e.alive).map((e) => e.def.id),
      kills: this.kills,
      score: this.score,
    };
  }

  private saveCheckpoint(showToast = true): void {
    const snap = this.buildSnapshot();
    this.lastCheckpoint = snap;
    this.savedCheckpointAvailable = true;
    void saveState(SAVE_KEY, snap);
    if (showToast) {
      this.audio.playSfx('checkpoint', { volume: 0.55 });
      this.ui.showCheckpointToast(getUI(this.lang).checkpointSaved);
    }
  }

  private applyCheckpoint(snap: CheckpointSnapshot): void {
    this.hp = Number.isFinite(snap.hp) && snap.hp > 0 ? snap.hp : 100;
    this.magAmmo = Number.isFinite(snap.magAmmo) ? snap.magAmmo : MAG_CAPACITY;
    this.kills = Number.isFinite(snap.kills) ? snap.kills : 0;
    this.score = Number.isFinite(snap.score) ? snap.score : 0;
    this.herbFortitudeTimer = 0;

    this.inventory.loadFromSnapshot(Array.isArray(snap.inventory) ? snap.inventory : []);
    this.unlockedDoors = new Set(Array.isArray(snap.unlockedDoors) ? snap.unlockedDoors : []);
    this.collectedDiaries = new Set(
      Array.isArray(snap.collectedDiaries) ? snap.collectedDiaries : []
    );
    this.activeDiaryPage = null;
    this.enemyCombat.clear();
    this.resetActionTimers();
    this.world.playerRig.reset();

    const collectedSet = new Set(Array.isArray(snap.collectedPickups) ? snap.collectedPickups : []);
    for (const pk of this.world.pickups) {
      pk.collected = collectedSet.has(pk.def.id);
      pk.group.visible = !pk.collected;
    }

    for (const d of this.world.diaries) {
      d.collected = this.collectedDiaries.has(d.def.id);
    }

    const deadSet = new Set(Array.isArray(snap.deadEnemies) ? snap.deadEnemies : []);
    for (const z of this.world.enemies) {
      const isDead = deadSet.has(z.def.id);
      z.alive = !isDead;
      z.hp = isDead ? 0 : z.maxHp;
      z.x = z.def.pos[0];
      z.z = z.def.pos[2];
      z.yaw = z.def.yaw;
      z.state = isDead ? 'dead' : 'idle';
      z.staggerTimer = 0;
      z.attackCooldown = 0;
      z.moveBlend = 0;
      z.staggerBlend = 0;
      z.grabBlend = 0;
      z.deathProgress = isDead ? 1 : 0;
      if (z.skeletalRig) {
        z.rig.root.position.set(z.x, 0, z.z);
        z.rig.root.rotation.set(0, z.yaw, 0);
        z.skeletalRig.reset();
        z.skeletalRig.setHitFlash(0);
        if (isDead) {
          z.skeletalRig.update({
            dt: 4.0,
            alive: false,
            moving: false,
            staggering: false,
            grabbing: false,
            elapsedSec: 0,
            seed: z.def.pos[0],
          });
        }
      } else {
        z.rig.root.position.set(z.x, isDead ? 0.14 : 0, z.z);
        z.rig.root.rotation.set(isDead ? -Math.PI / 2 : 0, z.yaw, 0);
      }
    }

    this.grabbedBy = null;
    this.grabEscapeProgress = 0;
    this.invulnTimer = 0.5;
    const room: RoomId = ROOMS[snap.room] ? snap.room : 'lobby';
    const px = Number.isFinite(snap.playerPos?.x) ? snap.playerPos.x : 0;
    const pz = Number.isFinite(snap.playerPos?.z) ? snap.playerPos.z : 3.2;
    const pyaw = Number.isFinite(snap.playerYaw) ? snap.playerYaw : Math.PI;
    this.placePlayer(px, pz, pyaw, room);
    this.syncHud();
  }

  private placePlayer(x: number, z: number, yaw: number, room: RoomId): void {
    // Clear any transient grab / aim / quick-turn / stagger lock cleanly across room changes & teleports
    if (this.grabbedBy) {
      this.grabbedBy.grabBlend = 0;
      this.grabbedBy.attackCooldown = 0.8;
    }
    this.grabbedBy = null;
    this.grabEscapeProgress = 0;
    this.grabBiteTimer = 0;
    this.ui.setGrabPrompt(false, false, 0);

    this.aiming = false;
    this.mouseAiming = false;
    this.keyAiming = false;
    this.gamepadAiming = false;
    this.aimFocus = 0;
    this.focusLockCuePlayed = false;
    this.quickTurnActive = false;
    this.quickTurnElapsed = 0;
    this.hitStopTimer = 0;
    this.smoothTurnVel = 0;
    this.smoothFwdVel = 0;
    this.cameraCutGraceTimer = 0;
    this.cameraCutLockedYaw = null;
    this.cameraCutHeldDir = 0;
    this.cameraShake = 0;
    this.cameraFovKick = 0;
    this.callSetAimFocus(false, 0, false);
    this.world.setAimLaser(false);

    this.currentRoom = room;
    this.playerX = x;
    this.playerZ = z;
    this.playerYaw = yaw;
    this.turnStepAccum = 0;
    this.currentFloorSurface = this.getFloorSurfaceAt(x, z);
    this.playerBody.setNextKinematicTranslation({ x, y: 0.92, z });
    this.world.physicsWorld.step();
    this.world.updateRoomLighting(room);
    this.world.coldBreath.clear();
    this.activeCameraId = '';
    this.updateFixedCamera(true);
    this.syncPlayerVisuals(0, 0.016, false, false);
    this.updateFireplaceAudio(0);
    this.vintageRadio.update(this.playerX, this.playerZ, this.currentRoom, this.screen, this.camera);
    this.syncHud();
  }

  private syncHud(): void {
    const t = getUI(this.lang);
    const roomTitle = ROOM_TITLES[this.lang][this.currentRoom];
    let objective = t.objectiveFindStudyKey;
    if (this.inventory.hasItemType('master_key')) {
      objective = t.objectiveReturnLobby;
    } else if (this.inventory.hasItemType('study_key')) {
      objective = t.objectiveUnlockStudy;
    }
    this.ui.setRoomAndObjective(roomTitle, objective);
    this.ui.updateWeaponHud(
      this.magAmmo,
      this.inventory.getTotalAmmo(),
      this.inventory.hasItemType('dagger'),
      this.reloadTimer > 0
    );
    this.syncWindowState();
  }

  private handleUseItem(item: InventoryItem): void {
    const t = getUI(this.lang);
    if (item.type === 'pistol' || item.type === 'ammo_9mm') {
      if (this.magAmmo >= MAG_CAPACITY) {
        this.ui.showBanner(t.bannerMagAlreadyFull, 1.8);
      } else if (this.inventory.getTotalAmmo() <= 0) {
        this.audio.playSfx('empty_click');
        this.ui.showBanner(t.bannerNoReserveAmmo, 1.8);
      } else {
        const loaded = this.reloadInstant();
        if (loaded > 0) {
          this.audio.playSfx('reload');
          this.ui.showBanner(t.bannerReloaded(loaded), 2.2);
        }
      }
      this.syncHud();
      this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
      return;
    }

    if (item.type === 'mate_ready') {
      if (this.hp >= 100) {
        this.ui.showBanner(t.bannerHealthFull, 1.8);
        return;
      }
      this.hp = Math.min(100, this.hp + 60);
      this.herbFortitudeTimer = 12.0;
      this.inventory.removeItem(item.id);
      this.audio.playSfx('pickup');
      this.ui.showBanner(
        this.lang === 'es'
          ? 'Tomaste un mate caliente (+60 HP · pulso firme).'
          : 'Drank a steaming hot mate (+60 HP · steady aim).',
        2.6
      );
    } else if (item.type === 'yerba' || item.type === 'mate_kit') {
      const prep = this.inventory.prepareMate();
      if (prep.ok) {
        this.audio.playSfx('pickup');
        this.ui.showBanner(
          this.lang === 'es'
            ? `¡Mate cebado listo! (Termo: ${this.inventory.thermosWater}/2)`
            : `Hot mate ready! (Thermos water: ${this.inventory.thermosWater}/2)`,
          2.6
        );
      } else if (prep.reason === 'no_water') {
        this.audio.playSfx('empty_click');
        this.ui.showBanner(
          this.lang === 'es'
            ? 'Termo vacío — recargá agua caliente en la pava de un hogar encendido.'
            : 'Thermos empty — refill hot water at a lit fireplace kettle.',
          3.0
        );
      } else if (prep.reason === 'no_yerba') {
        this.audio.playSfx('empty_click');
        this.ui.showBanner(
          this.lang === 'es'
            ? 'Necesitás un paquete de Yerba Mate para cebar.'
            : 'You need a Yerba Mate package to brew.',
          2.6
        );
      } else if (prep.reason === 'no_space') {
        this.ui.showBanner(t.bannerCaseFull, 2.4);
      }
    } else if (item.type === 'first_aid') {
      if (this.hp >= 100) {
        this.ui.showBanner(t.bannerHealthFull, 1.8);
        return;
      }
      this.hp = 100;
      this.inventory.removeItem(item.id);
      this.audio.playSfx('pickup');
      this.ui.showBanner(t.bannerUsedHealFull(ITEM_TEXT[this.lang][item.type].name), 2.4);
    }
    this.syncHud();
    this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
  }

  private handleCombineItems(idA: string, idB: string): void {
    const t = getUI(this.lang);
    const a = this.inventory.items.find((i) => i.id === idA);
    const b = this.inventory.items.find((i) => i.id === idB);
    const res = this.inventory.combineItems(idA, idB, () => this.reloadInstant());
    let msg = res.message;
    if (a && b) {
      if (
        (a.type === 'yerba' && b.type === 'mate_kit') ||
        (a.type === 'mate_kit' && b.type === 'yerba')
      ) {
        msg = res.ok
          ? this.lang === 'es'
            ? `¡Mate cebado listo! (Termo: ${this.inventory.thermosWater}/2)`
            : `Hot mate ready! (Thermos water: ${this.inventory.thermosWater}/2)`
          : res.message;
      } else if (!res.ok && res.message.includes('full')) msg = t.bannerMagAlreadyFull;
      else if (!res.ok) msg = t.combineFail;
      else if (a.type === 'ammo_9mm' && b.type === 'ammo_9mm') msg = t.combineAmmo;
      else {
        const m = /(\d+)/.exec(res.message);
        msg = m ? t.combineReloaded(Number(m[1])) : t.combineNothing;
      }
    }
    this.ui.showBanner(msg, 2.4);
    if (res.ok) this.audio.playSfx('reload');
    this.syncHud();
    this.ui.renderInventory(this.inventory, this.magAmmo, this.collectedDiaries);
  }

  private reloadInstant(): number {
    const need = MAG_CAPACITY - this.magAmmo;
    if (need <= 0) return 0;
    const taken = this.inventory.consumeAmmo(need);
    this.magAmmo += taken;
    this.reloadTimer = 0;
    this.syncHud();
    return taken;
  }

  private tryReload(): void {
    const t = getUI(this.lang);
    if (this.transitionTimer > 0 || this.reloadTimer > 0 || this.grabbedBy) return;
    if (this.magAmmo >= MAG_CAPACITY) {
      this.ui.showBanner(t.bannerMagAlreadyFull, 1.5);
      return;
    }
    if (this.inventory.getTotalAmmo() <= 0) {
      this.audio.playSfx('empty_click');
      this.ui.showBanner(t.bannerNoReserveAmmo, 1.8);
      this.syncHud();
      return;
    }
    this.reloadTimer = 0.75;
    this.audio.playSfx('reload');
    this.ui.showBanner(t.bannerReloading, 0.85);
    this.syncHud();
  }

  /** Segment-vs-AABB test in XZ against tall room props (pillars, fireplaces) that block gunfire. */
  private segmentHitsTallProp(
    x0: number,
    z0: number,
    x1: number,
    z1: number
  ): { hit: boolean; t: number } {
    const room = ROOMS[this.currentRoom];
    const dx = x1 - x0;
    const dz = z1 - z0;
    let bestT = 1.0;
    let hit = false;

    for (const prop of room.props) {
      if (!prop.collider) continue;
      const [hx, hy, hz] = prop.collider;
      // Only tall cover (pillars, fireplaces) blocks chest-height pistol fire; desks/tables do not
      if (hy < 1.1) continue;
      const minX = prop.pos[0] - hx;
      const maxX = prop.pos[0] + hx;
      const minZ = prop.pos[2] - hz;
      const maxZ = prop.pos[2] + hz;

      let tMin = 0;
      let tMax = 1;
      if (Math.abs(dx) < 1e-6) {
        if (x0 < minX || x0 > maxX) continue;
      } else {
        let tx1 = (minX - x0) / dx;
        let tx2 = (maxX - x0) / dx;
        if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
        tMin = Math.max(tMin, tx1);
        tMax = Math.min(tMax, tx2);
        if (tMin > tMax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (z0 < minZ || z0 > maxZ) continue;
      } else {
        let tz1 = (minZ - z0) / dz;
        let tz2 = (maxZ - z0) / dz;
        if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
        tMin = Math.max(tMin, tz1);
        tMax = Math.min(tMax, tz2);
        if (tMin > tMax) continue;
      }

      if (tMin > 0.01 && tMin < bestT) {
        bestT = tMin;
        hit = true;
      }
    }
    return { hit, t: bestT };
  }

  /** Distance from (ox, oz) along unit ray (fx, fz) to the room walls or tall props. */
  private raycastRoomDistance(ox: number, oz: number, fx: number, fz: number, maxDist = 13.5): number {
    const room = ROOMS[this.currentRoom];
    const minX = room.center[0] - room.size[0] * 0.5 + 0.14;
    const maxX = room.center[0] + room.size[0] * 0.5 - 0.14;
    const minZ = room.center[2] - room.size[2] * 0.5 + 0.14;
    const maxZ = room.center[2] + room.size[2] * 0.5 - 0.14;

    let dist = maxDist;
    if (fx > 1e-5) dist = Math.min(dist, (maxX - ox) / fx);
    else if (fx < -1e-5) dist = Math.min(dist, (minX - ox) / fx);
    if (fz > 1e-5) dist = Math.min(dist, (maxZ - oz) / fz);
    else if (fz < -1e-5) dist = Math.min(dist, (minZ - oz) / fz);
    dist = Math.max(0.2, dist);

    const propCheck = this.segmentHitsTallProp(ox, oz, ox + fx * dist, oz + fz * dist);
    if (propCheck.hit) {
      dist = Math.max(0.2, dist * propCheck.t);
    }
    return dist;
  }

  /**
   * Reliable survival-horror target acquisition combining a true torso hit cylinder
   * (so point-blank and walking/staggered enemies never slip past the ray) with a
   * fair aim-assist cone and line-of-sight check against tall cover.
   */
  private findAimTarget(
    fx: number,
    fz: number,
    maxDist = 13.0
  ): { enemy: EnemyEntity; dist: number } | null {
    let best: EnemyEntity | null = null;
    let bestScore = Infinity;
    let bestDist = maxDist;

    for (const z of this.world.enemies) {
      if (!z.alive || z.def.room !== this.currentRoom) continue;
      const dx = z.x - this.playerX;
      const dz = z.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist || dist < 0.05) continue;

      const fwdDist = dx * fx + dz * fz;
      if (fwdDist < -0.15) continue; // Behind the player

      const perpDist = Math.abs(dx * -fz + dz * fx);
      const dot = fwdDist / dist;

      // Direct torso hit cylinder OR generous close/mid-range survival-horror aim-assist cone
      const directCylinderHit = fwdDist > 0.05 && perpDist <= 0.62;
      const closeRangeHit = dist < 2.5 && dot > 0.42;
      const coneHit = dot > 0.68;

      if (!directCylinderHit && !closeRangeHit && !coneHit) continue;

      // Check tall cover line-of-sight
      const los = this.segmentHitsTallProp(this.playerX, this.playerZ, z.x, z.z);
      if (los.hit) continue;

      // Score favors targets closest to the center line of fire, with distance tiebreaker
      const anglePenalty = (1 - Math.max(0, dot)) * 8.0;
      const score = anglePenalty + dist * 0.35 + (directCylinderHit ? -1.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = z;
        bestDist = dist;
      }
    }

    return best ? { enemy: best, dist: bestDist } : null;
  }

  private tryShoot(): void {
    const t = getUI(this.lang);
    if (
      this.transitionTimer > 0 ||
      this.fireCooldown > 0 ||
      this.reloadTimer > 0 ||
      this.grabbedBy ||
      this.quickTurnActive
    ) {
      return;
    }
    if (this.magAmmo <= 0) {
      this.audio.playSfx('empty_click');
      this.ui.showBanner(
        this.inventory.getTotalAmmo() > 0 ? t.bannerEmptyMag : t.bannerNoReserveAmmo,
        1.9
      );
      this.syncHud();
      return;
    }

    const focus = this.aiming ? this.aimFocus : 0;
    const isFullFocus = focus >= FOCUS_READY_THRESHOLD;

    this.magAmmo -= 1;
    this.fireCooldown = 0.31;
    this.muzzleTimer = 0.085;
    this.recoilKick = isFullFocus ? 1.15 : 0.95;
    // Firing disrupts focus slightly (RE2-style: pause ~0.72s between shots to re-lock full focus)
    this.aimFocus = this.aiming ? Math.min(this.aimFocus, 0.14) : 0;
    this.focusLockCuePlayed = false;
    this.lastHitCrit = false;

    this.audio.playSfx('pistol_shot', { volume: 1.35, jitter: 0.04 });
    navigator.vibrate?.(isFullFocus ? 24 : 16);

    // Unfocused hip-fire carries noticeable panic spread; aiming narrows it to pinpoint at full focus
    const spreadRad = this.aiming ? (1 - focus) * 0.055 : 0.12;
    const shotYaw = this.playerYaw + (Math.random() - 0.5) * spreadRad;
    const fx = Math.sin(shotYaw);
    const fz = Math.cos(shotYaw);

    // Muzzle start point for crisp bullet tracer
    if (this.world.playerRig.muzzleTip) {
      this.world.playerRig.muzzleTip.getWorldPosition(this.tmpLaserStart);
    } else {
      this.tmpLaserStart.set(this.playerX + fx * 0.65, 1.34, this.playerZ + fz * 0.65);
    }

    const hit = this.findAimTarget(fx, fz, 13.0);
    if (hit) {
      const target = hit.enemy;
      // Snap player cleanly toward locked target for tactile classic feedback
      this.playerYaw = Math.atan2(target.x - this.playerX, target.z - this.playerZ);

      // Compute RE2-style Focus Aim damage & critical headshot chance
      let baseDmg = this.aiming
        ? isFullFocus
          ? 32 + (hit.dist < 4.8 ? 6 : 0)
          : 22 + Math.round(focus * 9) + (hit.dist < 4.5 ? 5 : 0)
        : 20 + (hit.dist < 4.0 ? 4 : 0);

      const critChance = isFullFocus
        ? hit.dist <= 6.2
          ? 0.85
          : 0.68
        : this.aiming
        ? 0.06 + focus * 0.22
        : 0.05;
      const isCrit = Math.random() < critChance;
      if (isCrit) {
        baseDmg = Math.round(baseDmg * 2.15);
      }

      const hitY = isCrit ? 1.52 : 1.24;
      this.tmpLaserEnd.set(target.x, hitY, target.z);
      this.world.showBulletTracer(this.tmpLaserStart, this.tmpLaserEnd);

      this.lastHitCrit = isCrit;
      const kb = isCrit ? 0.85 : isFullFocus ? 0.58 : 0.36;
      this.damageEnemy(target, baseDmg, kb, {
        isCrit,
        guaranteedStagger: isFullFocus || isCrit,
        hitY,
      });

      if (isCrit) {
        // Crisp RE2 critical headshot punch: hit-stop, stronger camera kick, visceral audio & UI flash
        this.hitStopTimer = 0.068;
        this.cameraShake = Math.max(this.cameraShake, 0.42);
        this.cameraFovKick = Math.max(this.cameraFovKick, 1.45);
        this.vintageRadio.playCue('critical_hit');
        this.callTriggerCritFlash(!target.alive);
        this.score += target.alive ? 40 : 65;
        navigator.vibrate?.([20, 25, 35]);
      } else {
        this.cameraShake = Math.max(this.cameraShake, isFullFocus ? 0.24 : 0.17);
        this.cameraFovKick = Math.max(this.cameraFovKick, 0.72);
      }
    } else {
      // Miss: trace to wall/cover and emit impact sparks
      const wallDist = this.raycastRoomDistance(this.playerX, this.playerZ, fx, fz, 13.0);
      this.tmpLaserEnd.set(
        this.playerX + fx * wallDist,
        1.28,
        this.playerZ + fz * wallDist
      );
      this.world.showBulletTracer(this.tmpLaserStart, this.tmpLaserEnd);
      this.world.spawnSparkBurst(this.tmpLaserEnd.x, this.tmpLaserEnd.y, this.tmpLaserEnd.z);
      this.cameraShake = Math.max(this.cameraShake, 0.16);
      this.cameraFovKick = Math.max(this.cameraFovKick, 0.55);
    }

    this.syncHud();
  }

  private damageEnemy(
    z: EnemyEntity,
    dmg: number,
    knockback: number,
    opts: {
      isCrit?: boolean;
      guaranteedStagger?: boolean;
      staggerDuration?: number;
      hitY?: number;
      isMelee?: boolean;
    } = {}
  ): void {
    const meta = this.getEnemyMeta(z.def.id);
    const isGuest = z.def.variant === 'guest';
    const isDirector = z.def.id === 'z_study_1';
    const hitY = opts.hitY ?? 1.25;

    // Winter Tourists wear thick ski parkas that soften unfocused body shots (headshots bypass it!)
    const effectiveDmg =
      isGuest && !opts.isCrit && !opts.guaranteedStagger && !opts.isMelee
        ? Math.max(1, Math.round(dmg * 0.88))
        : dmg;

    z.hp -= effectiveDmg;
    z.hitFlashTimer = opts.isCrit ? 0.22 : 0.14;

    // Stronger multi-burst crimson blood mist on Focus-Aim headshots & dagger stabs
    this.world.spawnBloodBurst(z.x, hitY, z.z);
    if (opts.isCrit || (opts.isMelee && effectiveDmg >= 40)) {
      this.world.spawnBloodBurst(z.x + 0.12, hitY + 0.08, z.z - 0.09);
      this.world.spawnBloodBurst(z.x - 0.11, hitY - 0.05, z.z + 0.10);
    }
    this.audio.playSfx('zombie_hit', {
      volume: opts.isCrit ? 1.15 : 0.92,
      rate: opts.isCrit ? 1.12 : 1.0,
      jitter: 0.08,
    });

    // Apply smooth velocity-driven pushback impulse instead of instant 1-frame teleport!
    const effectiveKb = isGuest && !opts.isMelee ? knockback * 0.76 : knockback;
    const dx = z.x - this.playerX;
    const dz = z.z - this.playerZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const speedScale = opts.isMelee ? 5.6 : 4.8;
    meta.kbVx = (dx / len) * effectiveKb * speedScale;
    meta.kbVz = (dz / len) * effectiveKb * speedScale;
    meta.kbTimer = Math.max(meta.kbTimer, opts.isMelee ? 0.42 : 0.28);

    if (z.hp <= 0) {
      z.alive = false;
      z.state = 'dead';
      z.deathProgress = 0.01;
      z.deathDir = Math.random() > 0.5 ? 1 : -1;
      meta.staggerAccum = 0;
      meta.flinchTimer = 0;
      meta.lungeTimer = 0;
      this.kills += 1;
      this.score += 150;
      this.syncWindowState();
      return;
    }

    // Distinct RE stagger thresholds: Staff stagger readily; heavy Winter Tourists soak 1 unfocused shot
    meta.staggerAccum += effectiveDmg;
    meta.lungeTimer = 0;
    const staggerThreshold = isGuest ? 34 : isDirector ? 28 : 20;

    if (opts.guaranteedStagger || opts.isCrit || meta.staggerAccum >= staggerThreshold) {
      meta.staggerAccum = 0;
      meta.flinchTimer = 0;
      z.state = 'stagger';
      const isCritKnockdown = Boolean(opts.isCrit || (opts.isMelee && effectiveDmg >= 40));
      if (isCritKnockdown) {
        z.skeletalRig?.triggerKnockdown();
        z.staggerTimer = Math.max(opts.staggerDuration ?? 0, 4.1);
      } else {
        z.staggerTimer = opts.staggerDuration ?? (isGuest ? 0.62 : 0.78);
      }
    } else {
      // Shrugs through unfocused shot with brief heavy flinch slowdown while staying on the hunt
      meta.flinchTimer = 0.24;
      if (z.state === 'idle') z.state = 'chase';
    }
  }

  private tryShove(): void {
    if (
      this.transitionTimer > 0 ||
      this.shoveCooldown > 0 ||
      this.grabbedBy ||
      this.quickTurnActive
    ) {
      return;
    }
    // Cancel aiming cleanly so defensive shove always feels snappy in emergencies
    if (this.aiming) {
      this.aiming = false;
      this.aimFocus = 0;
      this.focusLockCuePlayed = false;
      this.callSetAimFocus(false, 0, false);
    }
    this.shoveTimer = 0.28;
    this.shoveCooldown = 0.62;
    this.audio.playSfx('shove');

    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    let pushed = false;
    for (const z of this.world.enemies) {
      if (!z.alive || z.def.room !== this.currentRoom) continue;
      const dx = z.x - this.playerX;
      const dz = z.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.35) {
        const dot = (dx / Math.max(0.01, dist)) * fx + (dz / Math.max(0.01, dist)) * fz;
        if (dot > 0.18 || dist < 1.25) {
          const isGuest = z.def.variant === 'guest';
          this.damageEnemy(z, 9, isGuest ? 1.28 : 1.5, {
            guaranteedStagger: true,
            staggerDuration: isGuest ? 1.15 : 1.38,
            isMelee: true,
          });
          pushed = true;
        }
      }
    }
    if (pushed) {
      this.hitStopTimer = 0.035;
      this.cameraShake = Math.max(this.cameraShake, 0.24);
      navigator.vibrate?.(26);
    }
  }

  private tryBreakFree(): void {
    const z = this.grabbedBy;
    if (!z) return;
    const t = getUI(this.lang);

    // Defensive Dagger instant counter-stab!
    if (this.inventory.consumeOne('dagger')) {
      this.daggerTimer = 0.46;
      this.audio.playSfx('dagger_stab');
      this.vintageRadio.playCue('critical_hit');
      navigator.vibrate?.([25, 20, 40]);
      this.damageEnemy(z, 52, 1.75, {
        guaranteedStagger: true,
        staggerDuration: 2.1,
        hitY: 1.42,
        isMelee: true,
      });
      this.hitStopTimer = 0.055;
      this.cameraShake = Math.max(this.cameraShake, 0.40);
      this.cameraFovKick = Math.max(this.cameraFovKick, 1.15);
      this.callTriggerCritFlash(!z.alive);
      this.grabbedBy = null;
      this.grabEscapeProgress = 0;
      this.invulnTimer = 1.25;
      this.ui.setGrabPrompt(false, false, 0);
      this.ui.showBanner(t.bannerStabbedDagger, 2.2);
      this.syncHud();
      return;
    }

    // Otherwise mash to shove free with tactile struggle shake
    this.grabEscapeProgress += 0.36;
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this.audio.playSfx('shove', { volume: 0.50 });
    if (this.grabEscapeProgress >= 1) {
      this.damageEnemy(z, 6, 1.38, {
        guaranteedStagger: true,
        staggerDuration: 1.25,
        isMelee: true,
      });
      this.hitStopTimer = 0.03;
      this.cameraShake = Math.max(this.cameraShake, 0.26);
      this.grabbedBy = null;
      this.grabEscapeProgress = 0;
      this.invulnTimer = 1.05;
      this.ui.setGrabPrompt(false, false, 0);
      this.ui.showBanner(t.bannerShovedFree, 1.5);
    }
  }

  private findNearbyPickup(): PickupEntity | null {
    let best: PickupEntity | null = null;
    let bestDist = 1.85;
    for (const pk of this.world.pickups) {
      if (pk.collected || pk.def.room !== this.currentRoom) continue;
      const d = Math.hypot(pk.def.pos[0] - this.playerX, pk.def.pos[2] - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = pk;
      }
    }
    return best;
  }

  private findNearbyDiary(): DiaryPageEntity | null {
    let best: DiaryPageEntity | null = null;
    let bestDist = 1.95;
    for (const d of this.world.diaries) {
      if (d.def.room !== this.currentRoom) continue;
      const dist = Math.hypot(d.def.pos[0] - this.playerX, d.def.pos[2] - this.playerZ);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  private findNearbyDoor(): DoorDef | null {
    let best: DoorDef | null = null;
    let bestDist = 1.95;
    for (const door of DOORS) {
      if (door.room !== this.currentRoom) continue;
      const d = Math.hypot(door.pos[0] - this.playerX, door.pos[2] - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = door;
      }
    }
    return best;
  }

  private findNearbyEnvInteractable(): EnvInteractableDef | null {
    let best: EnvInteractableDef | null = null;
    let bestDist = Infinity;
    for (const env of ENV_INTERACTABLES) {
      if (env.room !== this.currentRoom) continue;
      const d = Math.hypot(env.pos[0] - this.playerX, env.pos[2] - this.playerZ);
      if (d < env.radius && d < bestDist) {
        bestDist = d;
        best = env;
      }
    }
    return best;
  }

  private getPickupLabel(pk: PickupEntity): string {
    if (this.lang === 'es' && PICKUP_LABELS_ES[pk.def.id]) {
      return PICKUP_LABELS_ES[pk.def.id];
    }
    return pk.def.label;
  }

  private getDoorText(door: DoorDef): { label: string; lockedMessage?: string } {
    if (this.lang === 'es' && DOOR_TEXT_ES[door.id]) {
      return DOOR_TEXT_ES[door.id];
    }
    return { label: door.label, lockedMessage: door.lockedMessage };
  }

  private tryInteract(): void {
    if (this.transitionTimer > 0 || this.quickTurnActive) return;
    const t = getUI(this.lang);

    // 1. Pickups (highest priority)
    const pk = this.findNearbyPickup();
    if (pk) {
      if (this.inventory.addItem(pk.def.itemType, pk.def.qty)) {
        pk.collected = true;
        pk.group.visible = false;
        this.score += 50;
        this.world.playerRig.triggerInteract();
        this.audio.playSfx('pickup');
        this.ui.showBanner(t.bannerPickedUp(this.getPickupLabel(pk)), 2.4);

        // Contextual Bariloche investigator cues on key items & herb combining
        if (pk.def.itemType === 'study_key' || pk.def.itemType === 'master_key') {
          this.vintageRadio.playCue('key_found');
          if (pk.def.itemType === 'master_key') {
            this.vintageRadio.playCue('radio_chatter');
            this.ui.showSubtitle(
              this.lang === 'es'
                ? 'Tengo la Llave Maestra del Patio. Hora de volver a la recepción y salir hacia Bariloche.'
                : 'Got the Courtyard Master Key. Time to get back to the reception hall and warn Bariloche.',
              4.4
            );
          }
        } else if (
          pk.def.itemType === 'yerba' &&
          !this.showedHerbCombineHint
        ) {
          this.showedHerbCombineHint = true;
          this.ui.showSubtitle(
            this.lang === 'es'
              ? 'Yerba Mate. Combinala con el Mate y Termo [Tab] (recargá agua en la pava de un hogar encendido).'
              : 'Yerba Mate. Combine with your Mate & Thermos [Tab] (refill hot water at a lit fireplace kettle).',
            4.8
          );
        }

        this.syncHud();
      } else {
        this.ui.showBanner(t.bannerCaseFull, 2.6);
      }
      return;
    }

    // 2. Collectible Diary Pages
    const diary = this.findNearbyDiary();
    if (diary) {
      this.world.playerRig.triggerInteract();
      const isFirst = !this.collectedDiaries.has(diary.def.id);
      if (isFirst) {
        this.collectedDiaries.add(diary.def.id);
        diary.collected = true;
        this.score += 25;
        this.audio.playSfx('pickup', { volume: 0.75 });
      } else {
        this.audio.playSfx('ui_click');
      }
      this.syncHud();
      this.openNote(diary.def, isFirst);
      return;
    }

    // 3. Doors
    const door = this.findNearbyDoor();
    if (door) {
      this.world.playerRig.triggerInteract();
      const doorLoc = this.getDoorText(door);
      if (door.requiredKey && !this.unlockedDoors.has(door.id)) {
        if (this.inventory.hasItemType(door.requiredKey)) {
          this.unlockedDoors.add(door.id);
          this.audio.playSfx('door_open');
          this.vintageRadio.playCue('key_found');
          this.ui.showBanner(
            t.bannerUnlockedWith(ITEM_TEXT[this.lang][door.requiredKey].name),
            2.4
          );
          if (door.targetRoom === 'exit') {
            this.triggerVictory();
            return;
          }
          this.beginDoorTransition(door);
        } else {
          this.audio.playSfx('door_locked');
          this.ui.showSubtitle(doorLoc.lockedMessage || t.bannerDoorLockedDefault, 4.0);
        }
        return;
      }

      if (door.targetRoom === 'exit') {
        this.triggerVictory();
        return;
      }
      this.beginDoorTransition(door);
      return;
    }

    // 4. Environmental Interactables (kettle water refill at lit fireplaces + flavour comments)
    const env = this.findNearbyEnvInteractable();
    if (env) {
      this.world.playerRig.triggerInteract();
      if (env.id === 'env_lobby_fireplace' || env.id === 'env_study_fireplace') {
        if (this.inventory.refillThermos()) {
          this.audio.playSfx('pickup', { volume: 0.9, rate: 0.85 });
          this.ui.showBanner(
            this.lang === 'es'
              ? 'Termo recargado con agua caliente de la pava (2/2).'
              : 'Thermos refilled with boiling water from the kettle (2/2).',
            2.8
          );
          this.syncHud();
          return;
        }
      }
      const comments =
        this.lang === 'es' && ENV_TEXT_ES[env.id] ? ENV_TEXT_ES[env.id].comments : env.comments;
      const idx = this.envCommentIndex.get(env.id) ?? 0;
      const line = comments[idx % comments.length];
      this.envCommentIndex.set(env.id, idx + 1);
      this.audio.playSfx('ui_click', { volume: 0.45 });
      this.ui.showSubtitle(line, 4.4);
    }
  }

  private beginDoorTransition(door: DoorDef): void {
    this.pendingDoor = door;
    this.transitionTimer = DOOR_TRANSITION_DURATION;
    this.aiming = false;
    this.aimFocus = 0;
    this.focusLockCuePlayed = false;
    this.quickTurnActive = false;
    this.callSetAimFocus(false, 0, false);
    this.world.setAimLaser(false);

    // Classic RE tense door sequence: brass latch click + wooden hinge creak + frosted dark fade w/ room nameplate
    this.audio.playSfx('door_open', { volume: 0.85 });
    this.vintageRadio.playCue('door_latch');
    const destTitle =
      door.targetRoom !== 'exit' ? ROOM_TITLES[this.lang][door.targetRoom] : undefined;
    this.callSetDoorFade(true, destTitle);
  }

  private triggerVictory(): void {
    this.score += 500;
    this.ui.setVictoryStats(
      this.kills,
      this.elapsedPlaySec,
      this.score,
      this.collectedDiaries.size,
      DIARY_PAGES.length
    );
    void deleteState(SAVE_KEY);
    this.setScreen('victory');
  }

  private updateFixedCamera(force = false): void {
    const room = ROOMS[this.currentRoom];
    if (!force && this.activeCameraId) {
      const currentCam = room.cameras.find((c) => c.id === this.activeCameraId);
      if (currentCam) {
        const [minX, maxX, minZ, maxZ] = currentCam.zone;
        // Expanded anti-bounce hysteresis during camera-cut grace window prevents zone-seam ping-pong
        const pad = this.cameraCutGraceTimer > 0 ? 0.78 : 0.38;
        if (
          this.playerX >= minX - pad &&
          this.playerX <= maxX + pad &&
          this.playerZ >= minZ - pad &&
          this.playerZ <= maxZ + pad
        ) {
          return;
        }
      }
    }
    let chosen = room.cameras[0];
    for (const cam of room.cameras) {
      const [minX, maxX, minZ, maxZ] = cam.zone;
      if (
        this.playerX >= minX &&
        this.playerX <= maxX &&
        this.playerZ >= minZ &&
        this.playerZ <= maxZ
      ) {
        chosen = cam;
        break;
      }
    }
    if (!force && chosen.id === this.activeCameraId) return;

    // On live mid-room camera cut, briefly stabilize travel heading so player never walks back across the cut
    if (!force && this.activeCameraId) {
      this.cameraCutGraceTimer = 0.42;
      if (Math.abs(this.smoothFwdVel) > 0.35) {
        this.cameraCutLockedYaw = this.playerYaw;
        this.cameraCutHeldDir = Math.sign(this.smoothFwdVel);
      }
    }

    this.activeCameraId = chosen.id;
    this.cameraBaseFov = chosen.fov ?? 48;
    this.cameraBasePos.set(chosen.pos[0], chosen.pos[1], chosen.pos[2]);
    this.cameraBaseLookAt.set(chosen.lookAt[0], chosen.lookAt[1], chosen.lookAt[2]);

    this.camera.fov = this.cameraBaseFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.cameraBasePos);
    this.camera.lookAt(this.cameraBaseLookAt);
  }

  private applyCameraTransform(dt: number): void {
    const prevFovKick = this.cameraFovKick;
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    }
    if (this.cameraFovKick > 0) {
      this.cameraFovKick = Math.max(0, this.cameraFovKick - dt * 9.5);
    }

    if (this.cameraShake > 0.001) {
      const trauma = this.cameraShake * this.cameraShake;
      const t = this.elapsedPlaySec * 46;
      const ox = Math.sin(t * 1.13) * 0.085 * trauma;
      const oy = Math.cos(t * 1.47) * 0.065 * trauma;
      const oz = Math.sin(t * 0.89 + 1.2) * 0.055 * trauma;
      this.camera.position.set(
        this.cameraBasePos.x + ox,
        this.cameraBasePos.y + oy,
        this.cameraBasePos.z + oz
      );
      this.camera.lookAt(
        this.cameraBaseLookAt.x + ox * 0.45,
        this.cameraBaseLookAt.y + oy * 0.65,
        this.cameraBaseLookAt.z + oz * 0.45
      );
    } else {
      this.camera.position.copy(this.cameraBasePos);
      this.camera.lookAt(this.cameraBaseLookAt);
    }

    if (prevFovKick > 0.001 || this.cameraFovKick > 0.001) {
      this.camera.fov = this.cameraBaseFov + this.cameraFovKick;
      this.camera.updateProjectionMatrix();
    }
  }

  private pollHardwareGamepad(): { mx: number; mz: number; sprint: boolean } {
    let mx = 0;
    let mz = 0;
    let sprint = false;
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    const gp = pads.find((p) => p && p.connected) || null;
    if (!gp) {
      if (this.gamepadAiming) {
        this.gamepadAiming = false;
        this.updateAimingState();
      }
      this.lastGamepadQuickTurn = false;
      return { mx, mz, sprint };
    }

    if (Math.abs(gp.axes[0] || 0) > 0.2) mx = gp.axes[0];
    if (Math.abs(gp.axes[1] || 0) > 0.2) mz = gp.axes[1];
    if (gp.buttons[14]?.pressed) mx = -1;
    if (gp.buttons[15]?.pressed) mx = 1;
    if (gp.buttons[12]?.pressed) mz = -1;
    if (gp.buttons[13]?.pressed) mz = 1;
    sprint = Boolean(gp.buttons[4]?.pressed || gp.buttons[10]?.pressed);

    const quickTurnNow = Boolean(gp.buttons[11]?.pressed || (mz > 0.65 && sprint));
    if (quickTurnNow && !this.lastGamepadQuickTurn) {
      this.tryQuickTurn();
    }
    this.lastGamepadQuickTurn = quickTurnNow;

    const aimNow = Boolean(gp.buttons[6]?.pressed);
    if (aimNow !== this.gamepadAiming) {
      this.gamepadAiming = aimNow;
      this.updateAimingState();
    }

    const fireNow = Boolean(gp.buttons[7]?.pressed || gp.buttons[2]?.pressed);
    if (fireNow && !this.lastGamepadFire) {
      if (this.grabbedBy) this.tryBreakFree();
      else this.tryShoot();
    }
    this.lastGamepadFire = fireNow;

    const interactNow = Boolean(gp.buttons[0]?.pressed);
    if (interactNow && !this.lastGamepadInteract) {
      if (this.grabbedBy) this.tryBreakFree();
      else this.tryInteract();
    }
    this.lastGamepadInteract = interactNow;

    const shoveNow = Boolean(gp.buttons[1]?.pressed);
    if (shoveNow && !this.lastGamepadShove) {
      if (this.grabbedBy) this.tryBreakFree();
      else this.tryShove();
    }
    this.lastGamepadShove = shoveNow;

    const reloadNow = Boolean(gp.buttons[3]?.pressed);
    if (reloadNow && !this.lastGamepadReload) {
      this.tryReload();
    }
    this.lastGamepadReload = reloadNow;

    const invNow = Boolean(gp.buttons[8]?.pressed);
    if (invNow && !this.lastGamepadInventory) {
      this.toggleInventory();
    }
    this.lastGamepadInventory = invNow;

    const pauseNow = Boolean(gp.buttons[9]?.pressed);
    if (pauseNow && !this.lastGamepadPause) {
      this.togglePause();
    }
    this.lastGamepadPause = pauseNow;

    return { mx, mz, sprint };
  }

  private onRoomEnteredFirstTime(room: RoomId): void {
    const hasThreats = this.world.enemies.some((e) => e.alive && e.def.room === room);
    if (hasThreats) {
      this.vintageRadio.playCue('enter_danger');
    }

    if (this.visitedRooms.has(room)) return;
    this.visitedRooms.add(room);

    // Contextual Bariloche Gendarmería investigator radio/monologue cues on first wing entry
    if (room === 'west_corridor') {
      this.vintageRadio.playCue('radio_chatter');
      this.ui.showSubtitle(
        this.lang === 'es'
          ? 'Estática pura en el VHF... Hay movimiento al fondo del pasillo oeste. Apuntá firme.'
          : 'Pure static on the VHF... Movement down the West Corridor. Keep your aim steady.',
        4.6
      );
    } else if (room === 'dining_hall') {
      this.ui.showSubtitle(
        this.lang === 'es'
          ? 'El comedor quedó congelado a mitad de la cena. La llave del estudio tiene que estar por acá.'
          : 'Dinner ended in panic. The Manager’s Study Key should be somewhere in this hall.',
        4.4
      );
    } else if (room === 'study') {
      this.vintageRadio.playCue('radio_chatter');
      this.ui.showSubtitle(
        this.lang === 'es'
          ? 'El despacho de Belgrano... No estoy solo acá adentro.'
          : 'Director Belgrano’s study... I’m not alone in here.',
        4.2
      );
    }
  }

  stepSim(dt: number): void {
    this.ui.tick(dt, this.hp, this.screen);

    if (this.screen !== 'playing') {
      // Gentle idle breathing on title screen and Death01 collapse on gameover
      this.world.tickVfx(dt, performance.now() * 0.001);
      this.vintageRadio.update(this.playerX, this.playerZ, this.currentRoom, this.screen, this.camera);
      if (this.screen === 'title' || this.screen === 'gameover') {
        this.syncPlayerVisuals(0, dt, false, false);
      }
      return;
    }

    this.elapsedPlaySec += dt;

    // Brief tactile hit-stop on critical headshots, dagger counters, and heavy shoves
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.world.tickVfx(dt * 0.25, this.elapsedPlaySec);
      if (this.muzzleTimer > 0) {
        this.muzzleTimer -= dt;
        this.world.muzzleLight.intensity = this.muzzleTimer > 0 ? 28 : 0;
      }
      this.applyCameraTransform(dt);
      this.syncWindowState();
      return;
    }

    this.world.tickVfx(dt, this.elapsedPlaySec);

    // Handle classic Resident Evil tense doorway transition (dark pause -> swap & latch -> reveal)
    if (this.transitionTimer > 0) {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= DOOR_SWAP_AT && this.pendingDoor) {
        const door = this.pendingDoor;
        this.pendingDoor = null;
        if (door.targetRoom !== 'exit') {
          this.placePlayer(door.targetSpawn[0], door.targetSpawn[2], door.targetYaw, door.targetRoom);
          this.vintageRadio.playCue('door_close');
          this.saveCheckpoint(true);
          this.onRoomEnteredFirstTime(door.targetRoom);
        }
      }
      if (this.transitionTimer <= 0) {
        this.callSetDoorFade(false);
      }
      this.syncWindowState();
      return;
    }

    this.updateFireplaceAudio(dt);
    this.vintageRadio.update(this.playerX, this.playerZ, this.currentRoom, this.screen, this.camera);

    // Cooldowns, fortitude & subtle hotel wooden creaks
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.shoveTimer > 0) this.shoveTimer -= dt;
    if (this.shoveCooldown > 0) this.shoveCooldown -= dt;
    if (this.daggerTimer > 0) this.daggerTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.quickTurnCooldown > 0) this.quickTurnCooldown -= dt;
    if (this.cameraCutGraceTimer > 0) {
      this.cameraCutGraceTimer -= dt;
      if (this.cameraCutGraceTimer <= 0) {
        this.cameraCutLockedYaw = null;
        this.cameraCutHeldDir = 0;
      }
    }
    if (this.herbFortitudeTimer > 0) this.herbFortitudeTimer = Math.max(0, this.herbFortitudeTimer - dt);
    if (this.recoilKick > 0) this.recoilKick = Math.max(0, this.recoilKick - dt * 5.2);

    this.creakTimer -= dt;
    if (this.creakTimer <= 0) {
      this.creakTimer = 7.5 + Math.random() * 9.5;
      this.playSpatialCreak();
    }

    // Classic RE DANGER heartbeat audio pulse when critically injured
    if (this.hp > 0 && this.hp < 35) {
      this.dangerHeartbeatTimer -= dt;
      if (this.dangerHeartbeatTimer <= 0) {
        this.dangerHeartbeatTimer = this.hp < 20 ? 0.92 : 1.32;
        this.vintageRadio.playCue('low_health');
      }
    } else {
      this.dangerHeartbeatTimer = 0.65;
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.world.muzzleLight.intensity = this.muzzleTimer > 0 ? 24 : 0;
    } else {
      this.world.muzzleLight.intensity = 0;
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      this.aimFocus = 0;
      this.focusLockCuePlayed = false;
      if (this.reloadTimer <= 0) {
        const loaded = this.reloadInstant();
        if (loaded > 0) {
          this.ui.showBanner(getUI(this.lang).bannerReloaded(loaded), 1.8);
        }
      }
    }

    // Grabbed state (variant-distinct bite cadence & damage)
    if (this.grabbedBy) {
      if (!this.grabbedBy.alive || this.grabbedBy.def.room !== this.currentRoom) {
        this.grabbedBy = null;
        this.grabEscapeProgress = 0;
        this.ui.setGrabPrompt(false, false, 0);
      } else {
        this.aimFocus = 0;
        this.focusLockCuePlayed = false;
        this.grabEscapeProgress = Math.max(0, this.grabEscapeProgress - dt * 0.14);
        this.grabBiteTimer -= dt;
        this.ui.setGrabPrompt(
          true,
          this.inventory.hasItemType('dagger'),
          this.grabEscapeProgress
        );
        if (this.grabBiteTimer <= 0) {
          const isGuest = this.grabbedBy.def.variant === 'guest';
          this.grabBiteTimer = isGuest ? 1.12 : 0.95;
          this.applyPlayerDamage(isGuest ? 16 : 13);
        }
      }
    } else {
      this.ui.setGrabPrompt(false, false, 0);
    }

    // Player movement, 180° Quick-Turn, Focus Aim & camera-cut continuity (disabled while grabbed)
    let movedSpeed = 0;
    let actualSpeed = 0;
    let isSprinting = false;
    let isMovingBack = false;
    if (!this.grabbedBy) {
      const gp = this.pollHardwareGamepad();
      const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || gp.sprint;
      isSprinting = sprint;

      const ix = Math.max(-1, Math.min(1, (right ? 1 : 0) - (left ? 1 : 0) + gp.mx));
      const iy = Math.max(-1, Math.min(1, (down ? 1 : 0) - (up ? 1 : 0) + gp.mz));

      if (this.quickTurnActive) {
        // Smooth rapid 180° Quick-Turn with cubic ease-in-out
        this.quickTurnElapsed += dt;
        const u = Math.min(1, this.quickTurnElapsed / QUICK_TURN_DURATION);
        const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        this.playerYaw = this.quickTurnStartYaw + Math.PI * eased;
        if (u >= 0.65 && !this.quickTurnMidStepPlayed) {
          this.quickTurnMidStepPlayed = true;
          this.playFootstep('pivot');
        }
        if (u >= 1) {
          this.quickTurnActive = false;
          this.playerYaw = Math.atan2(Math.sin(this.playerYaw), Math.cos(this.playerYaw));
          this.smoothTurnVel = 0;
          this.updateAimingState();
        }
        this.smoothFwdVel *= Math.max(0, 1 - dt * 16);
      } else {
        // Classic tank controls with smooth acceleration and tighter aiming precision
        const maxTurnSpeed = this.aiming ? 2.05 : 2.75;
        // Soften unintended micro-turn right across a camera cut unless player is deliberately turning hard
        const cutTurnScale =
          this.cameraCutGraceTimer > 0.16 && Math.abs(ix) < 0.5 ? 0.55 : 1.0;
        const targetTurnVel = -ix * maxTurnSpeed * cutTurnScale;
        this.smoothTurnVel += (targetTurnVel - this.smoothTurnVel) * Math.min(1, dt * 18);
        this.playerYaw += this.smoothTurnVel * dt;

        // Gentle survival-horror auto-aim lock while holding Aim without manual turning
        if (this.aiming && Math.abs(ix) < 0.08) {
          const fx = Math.sin(this.playerYaw);
          const fz = Math.cos(this.playerYaw);
          const lock = this.findAimTarget(fx, fz, 11.5);
          if (lock) {
            const targetYaw = Math.atan2(lock.enemy.x - this.playerX, lock.enemy.z - this.playerZ);
            let diff = targetYaw - this.playerYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.playerYaw += diff * Math.min(1, dt * 8.5);
          }
        }

        // RE2-style Focus Aim build-up (~0.85s steady aim -> high-crit headshot + guaranteed stagger)
        if (this.aiming && this.reloadTimer <= 0 && this.daggerTimer <= 0) {
          if (Math.abs(ix) > 0.12) {
            this.aimFocus = Math.max(0, this.aimFocus - dt * 1.15);
            if (this.aimFocus < FOCUS_READY_THRESHOLD - 0.1) {
              this.focusLockCuePlayed = false;
            }
          } else if (this.fireCooldown <= 0.10) {
            const rate = (this.herbFortitudeTimer > 0 ? 1.25 : 1.0) / FOCUS_AIM_DURATION;
            this.aimFocus = Math.min(1, this.aimFocus + dt * rate);
            if (this.aimFocus >= FOCUS_READY_THRESHOLD && !this.focusLockCuePlayed) {
              this.focusLockCuePlayed = true;
              this.vintageRadio.playCue('focus_lock');
            }
          }
        } else {
          this.aimFocus = 0;
          this.focusLockCuePlayed = false;
        }

        let moveX = 0;
        let moveZ = 0;

        if (!this.aiming) {
          const fwd = -iy;
          isMovingBack = fwd < -0.05;
          const targetSpd =
            Math.abs(fwd) > 0.05
              ? fwd * (fwd > 0 ? (sprint ? 4.25 : 2.85) : 1.75)
              : 0;
          const accel = Math.abs(targetSpd) > Math.abs(this.smoothFwdVel) ? 16 : 20;
          this.smoothFwdVel += (targetSpd - this.smoothFwdVel) * Math.min(1, dt * accel);
          if (Math.abs(this.smoothFwdVel) < 0.03 && targetSpd === 0) {
            this.smoothFwdVel = 0;
          }

          // Maintain movement vector cleanly across fixed-camera angle cuts so player doesn't veer back
          let moveYaw = this.playerYaw;
          if (this.cameraCutLockedYaw !== null) {
            if (
              Math.abs(fwd) < 0.05 ||
              Math.abs(ix) > 0.45 ||
              (this.cameraCutHeldDir !== 0 && Math.sign(fwd) !== this.cameraCutHeldDir)
            ) {
              this.cameraCutLockedYaw = null;
              this.cameraCutHeldDir = 0;
            } else {
              moveYaw = this.cameraCutLockedYaw;
            }
          }

          moveX = Math.sin(moveYaw) * this.smoothFwdVel;
          moveZ = Math.cos(moveYaw) * this.smoothFwdVel;
        } else {
          this.smoothFwdVel = 0;
          this.cameraCutLockedYaw = null;
          this.cameraCutHeldDir = 0;
        }

        movedSpeed = Math.hypot(moveX, moveZ);
        if (movedSpeed > 0.05) {
          this.charController.computeColliderMovement(this.playerCollider, {
            x: moveX * dt,
            y: 0,
            z: moveZ * dt,
          });
          const corr = this.charController.computedMovement();
          this.playerX += corr.x;
          this.playerZ += corr.z;
          actualSpeed = Math.hypot(corr.x, corr.z) / Math.max(dt, 1e-4);
          this.playerBody.setNextKinematicTranslation({ x: this.playerX, y: 0.92, z: this.playerZ });
          this.world.physicsWorld.step();
          this.turnStepAccum = 0;
        } else if (Math.abs(ix) > 0.15) {
          // Subtle boot pivot scuff when turning in place on the current floor surface
          this.turnStepAccum += Math.abs(ix) * dt;
          if (this.turnStepAccum >= 0.42) {
            this.turnStepAccum = 0;
            this.playFootstep('pivot');
          }
        } else {
          this.turnStepAccum = Math.min(this.turnStepAccum, 0.18);
        }
      }
    }

    // Track current floor surface under player (hard stone/wood vs rug/carpet)
    this.currentFloorSurface = this.getFloorSurfaceAt(this.playerX, this.playerZ);

    // Update fixed camera angle for current room + apply tactile recoil/impact camera shake
    this.updateFixedCamera(false);
    this.applyCameraTransform(dt);

    // Update 3D-projected floating interact badge (priority: pickup -> diary page -> door -> env object)
    if (!this.grabbedBy) {
      const t = getUI(this.lang);
      const pk = this.findNearbyPickup();
      const diary = this.findNearbyDiary();
      const door = this.findNearbyDoor();
      const env = this.findNearbyEnvInteractable();

      let promptLabel: string | null = null;
      let anchor: [number, number, number] | null = null;
      if (pk) {
        promptLabel = this.getPickupLabel(pk);
        anchor = [pk.def.pos[0], pk.def.pos[1] + 0.36, pk.def.pos[2]];
      } else if (diary) {
        promptLabel =
          this.lang === 'es' && DIARY_TEXT_ES[diary.def.id]
            ? DIARY_TEXT_ES[diary.def.id].title
            : diary.def.title;
        anchor = [diary.def.pos[0], diary.def.pos[1] + 0.40, diary.def.pos[2]];
      } else if (door) {
        const doorLoc = this.getDoorText(door);
        const locked = door.requiredKey && !this.unlockedDoors.has(door.id);
        promptLabel = locked ? t.promptDoorLocked(doorLoc.label) : doorLoc.label;
        anchor = [door.pos[0], 1.48, door.pos[2]];
      } else if (env) {
        promptLabel =
          this.lang === 'es' && ENV_TEXT_ES[env.id] ? ENV_TEXT_ES[env.id].prompt : env.prompt;
        anchor = [env.pos[0], 1.08, env.pos[2]];
      }

      if (promptLabel && anchor) {
        this.tmpPromptPos.set(anchor[0], anchor[1], anchor[2]).project(this.camera);
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let sx = (this.tmpPromptPos.x * 0.5 + 0.5) * vw;
        let sy = (-this.tmpPromptPos.y * 0.5 + 0.5) * vh;
        // Clamp within safe HUD bounds so badge never clips off-screen
        sx = THREE.MathUtils.clamp(sx, 56, Math.max(56, vw - 56));
        sy = THREE.MathUtils.clamp(sy, 76, Math.max(76, vh - 86));
        this.ui.setInteractPrompt(promptLabel, sx, sy);
      } else {
        this.ui.setInteractPrompt(null);
      }
    } else {
      this.ui.setInteractPrompt(null);
    }

    // Update zombies in active room
    this.updateEnemies(dt);

    // Sync player 3D skeletal rig + flashlight + aim laser/focus reticle, then fire stride-synced Foley footsteps
    this.syncPlayerVisuals(movedSpeed, dt, isSprinting, isMovingBack);
    if (actualSpeed > 0.15) {
      const stepIdx = Math.floor((this.walkCycle + 0.55) / Math.PI);
      if (stepIdx !== this.lastWalkStepIndex) {
        this.lastWalkStepIndex = stepIdx;
        this.playFootstep(isSprinting && !isMovingBack ? 'sprint' : isMovingBack ? 'back' : 'walk');
      }
    }
    this.syncWindowState();
  }

  private applyPlayerDamage(amount: number): void {
    const mitigated =
      this.herbFortitudeTimer > 0 ? Math.max(1, Math.round(amount * 0.75)) : amount;
    this.hp = Math.max(0, this.hp - mitigated);
    this.cameraShake = Math.max(this.cameraShake, 0.55);
    this.callTriggerDamagePulse(this.hp < 35 ? 1.0 : 0.85);
    this.audio.playSfx('player_hurt');
    navigator.vibrate?.(45);
    if (this.hp <= 0) {
      this.grabbedBy = null;
      this.ui.setGrabPrompt(false, false, 0);
      this.callSetAimFocus(false, 0, false);
      this.setScreen('gameover');
    }
  }

  private updateEnemies(dt: number): void {
    const room = ROOMS[this.currentRoom];
    const halfW = room.size[0] * 0.5 - 0.55;
    const halfD = room.size[2] * 0.5 - 0.55;

    for (const z of this.world.enemies) {
      if (z.def.room !== this.currentRoom) continue;

      // Hit flash decay (also runs during death)
      if (z.hitFlashTimer > 0) {
        z.hitFlashTimer -= dt;
        const flash = z.hitFlashTimer > 0 ? 0.75 : 0;
        if (z.skeletalRig) {
          z.skeletalRig.setHitFlash(flash);
        } else {
          for (const m of z.rig.meshes) {
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat.emissive) {
              mat.emissive.setHex(0x991b1b);
              mat.emissiveIntensity = flash;
            }
          }
        }
      }

      // Smooth animated collapse/death sequence
      if (!z.alive) {
        if (z.skeletalRig) {
          z.rig.root.position.set(z.x, 0, z.z);
          z.rig.root.rotation.set(0, z.yaw, 0);
          z.skeletalRig.update({
            dt,
            alive: false,
            moving: false,
            staggering: false,
            grabbing: false,
            elapsedSec: this.elapsedPlaySec,
            seed: z.def.pos[0],
          });
          z.deathProgress = Math.min(1, z.deathProgress + dt * 1.1);
        } else if (z.deathProgress < 1) {
          z.deathProgress = Math.min(1, z.deathProgress + dt * 1.65);
          const p = z.deathProgress;
          const buckle = Math.sin(Math.min(1, p * 1.8) * Math.PI * 0.5);
          const fall = p * p * (3 - 2 * p);
          z.rig.root.position.set(z.x, 0.14 * fall, z.z);
          z.rig.root.rotation.set(-Math.PI * 0.5 * fall, z.yaw + z.deathDir * 0.25 * fall, z.deathDir * 0.14 * fall);
          if (z.rig.legL) z.rig.legL.rotation.x = -0.35 * buckle * (1 - fall * 0.5);
          if (z.rig.legR) z.rig.legR.rotation.x = -0.25 * buckle * (1 - fall * 0.5);
          if (z.rig.shinL) z.rig.shinL.rotation.x = 0.85 * buckle * (1 - fall * 0.4);
          if (z.rig.shinR) z.rig.shinR.rotation.x = 0.65 * buckle * (1 - fall * 0.4);
          if (z.rig.torso) z.rig.torso.rotation.x = -0.35 * fall;
          if (z.rig.armL) {
            z.rig.armL.rotation.x = THREE.MathUtils.lerp(-1.1, -0.35, fall);
            z.rig.armL.rotation.z = -0.55 * fall;
          }
          if (z.rig.armR) {
            z.rig.armR.rotation.x = THREE.MathUtils.lerp(-1.1, -0.2, fall);
            z.rig.armR.rotation.z = 0.65 * fall;
          }
          if (z.rig.head) z.rig.head.rotation.z = z.deathDir * 0.35 * fall;
        }
        continue;
      }

      const meta = this.getEnemyMeta(z.def.id);
      const isStaff = z.def.variant === 'staff';
      if (z.attackCooldown > 0) z.attackCooldown -= dt;
      if (meta.flinchTimer > 0) meta.flinchTimer = Math.max(0, meta.flinchTimer - dt);
      if (meta.lungeTimer > 0) meta.lungeTimer = Math.max(0, meta.lungeTimer - dt);
      if (meta.lungeCooldown > 0) meta.lungeCooldown = Math.max(0, meta.lungeCooldown - dt);
      // Gradually bleed accumulated stagger poise if player stops firing
      if (meta.staggerAccum > 0) meta.staggerAccum = Math.max(0, meta.staggerAccum - dt * 6.5);

      let moving = false;
      const isGrabbing = this.grabbedBy === z;

      if (z.state === 'stagger' || z.skeletalRig?.isIncapacitated()) {
        if (z.staggerTimer > 0) z.staggerTimer -= dt;
        if (!z.skeletalRig?.isIncapacitated() && z.staggerTimer <= 0) {
          z.state = 'chase';
        }
      } else {
        const dx = this.playerX - z.x;
        const dz = this.playerZ - z.z;
        const dist = Math.hypot(dx, dz);
        const awarenessDist = isStaff ? 9.5 : 8.0;

        if (z.state === 'idle' && dist < awarenessDist) {
          z.state = 'chase';
          this.audio.playSfx('zombie_groan', {
            volume: 0.55,
            rate: isStaff ? 1.08 : 0.90,
            jitter: 0.14,
          });
        }

        if (z.state === 'chase') {
          z.groanTimer -= dt;
          if (z.groanTimer <= 0 && dist < 8.5) {
            z.groanTimer = (isStaff ? 4.0 : 5.2) + Math.random() * 4.0;
            this.audio.playSfx('zombie_groan', {
              volume: 0.42,
              rate: isStaff ? 1.06 : 0.88,
              jitter: 0.16,
            });
          }

          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - z.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          z.yaw += diff * Math.min(1, dt * (isStaff ? 5.4 : 3.6));

          // Hotel Staff: faster hallway stalker with brief aggressive close-range lunge
          if (
            isStaff &&
            !isGrabbing &&
            dist < 2.85 &&
            dist > 1.05 &&
            Math.abs(diff) < 0.65 &&
            meta.lungeCooldown <= 0 &&
            meta.flinchTimer <= 0
          ) {
            meta.lungeTimer = 0.55;
            meta.lungeCooldown = 3.2;
            this.audio.playSfx('zombie_groan', { volume: 0.68, rate: 1.22, jitter: 0.08 });
          }

          if (dist > 0.92 && !isGrabbing) {
            let spd = isStaff ? (meta.lungeTimer > 0 ? 1.82 : 1.48) : 1.08;
            if (meta.flinchTimer > 0) {
              // Winter Tourist shrugs through an unfocused shot with brief heavy momentum drag
              spd *= 0.36;
            }

            // Subtle zombie-to-zombie separation so hallway pairs flank rather than stack
            let sepX = 0;
            let sepZ = 0;
            for (const other of this.world.enemies) {
              if (other === z || !other.alive || other.def.room !== this.currentRoom) continue;
              const ox = z.x - other.x;
              const oz = z.z - other.z;
              const od = Math.hypot(ox, oz);
              if (od > 0.01 && od < 0.95) {
                const push = (0.95 - od) * 1.1;
                sepX += (ox / od) * push;
                sepZ += (oz / od) * push;
              }
            }

            z.x = THREE.MathUtils.clamp(
              z.x + ((dx / dist) * spd + sepX) * dt,
              room.center[0] - halfW,
              room.center[0] + halfW
            );
            z.z = THREE.MathUtils.clamp(
              z.z + ((dz / dist) * spd + sepZ) * dt,
              room.center[2] - halfD,
              room.center[2] + halfD
            );
            z.walkCycle += dt * (isStaff ? (meta.lungeTimer > 0 ? 6.6 : 5.4) : 3.8);
            moving = true;
          } else if (!this.grabbedBy && this.invulnTimer <= 0 && z.attackCooldown <= 0) {
            // Grab player!
            this.grabbedBy = z;
            this.grabEscapeProgress = 0;
            this.grabBiteTimer = isStaff ? 0.68 : 0.80;
            z.attackCooldown = 2.0;
            this.cameraShake = Math.max(this.cameraShake, 0.34);
            this.callTriggerDamagePulse(0.45);
            this.audio.playSfx('zombie_groan', {
              volume: 0.85,
              rate: isStaff ? 1.18 : 0.94,
            });
          }
        }
      }

      // Apply smooth exponential-friction pushback velocity (shoves, crits, break-free)
      if (meta.kbTimer > 0 || Math.hypot(meta.kbVx, meta.kbVz) > 0.04) {
        meta.kbTimer = Math.max(0, meta.kbTimer - dt);
        z.x = THREE.MathUtils.clamp(
          z.x + meta.kbVx * dt,
          room.center[0] - halfW,
          room.center[0] + halfW
        );
        z.z = THREE.MathUtils.clamp(
          z.z + meta.kbVz * dt,
          room.center[2] - halfD,
          room.center[2] + halfD
        );
        const drag = Math.exp(-6.2 * dt);
        meta.kbVx *= drag;
        meta.kbVz *= drag;
      }

      // Tight face-to-face clinch alignment while grabbing the player!
      if (isGrabbing) {
        const clinchDist = 0.66;
        const pfx = Math.sin(this.playerYaw);
        const pfz = Math.cos(this.playerYaw);
        const targetX = THREE.MathUtils.clamp(
          this.playerX + pfx * clinchDist,
          room.center[0] - halfW,
          room.center[0] + halfW
        );
        const targetZ = THREE.MathUtils.clamp(
          this.playerZ + pfz * clinchDist,
          room.center[2] - halfD,
          room.center[2] + halfD
        );
        const snap = Math.min(1, dt * 11);
        z.x += (targetX - z.x) * snap;
        z.z += (targetZ - z.z) * snap;
        // Face zombie straight at the player
        const faceYaw = Math.atan2(this.playerX - z.x, this.playerZ - z.z);
        let yd = faceYaw - z.yaw;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        z.yaw += yd * Math.min(1, dt * 14);
      }

      // Smoothly blend zombie animation states
      const blendRate = Math.min(1, dt * 8);
      z.moveBlend += ((moving ? 1 : 0) - z.moveBlend) * blendRate;
      z.staggerBlend += ((z.state === 'stagger' ? 1 : 0) - z.staggerBlend) * Math.min(1, dt * 11);
      z.grabBlend += ((isGrabbing ? 1 : 0) - z.grabBlend) * Math.min(1, dt * 10);

      // Sync zombie rig
      const rig = z.rig;
      rig.root.position.set(z.x, 0, z.z);
      rig.root.rotation.set(0, z.yaw, 0);

      if (z.skeletalRig) {
        const biteDur = z.def.variant === 'guest' ? 1.12 : 0.95;
        const grabBitePhase = isGrabbing
          ? THREE.MathUtils.clamp(1 - this.grabBiteTimer / biteDur, 0, 1)
          : 0;
        const knockbackAmt = THREE.MathUtils.clamp(meta.kbTimer / 0.42, 0, 1);

        z.skeletalRig.update({
          dt,
          alive: true,
          moving,
          staggering: z.state === 'stagger',
          grabbing: isGrabbing,
          elapsedSec: this.elapsedPlaySec,
          seed: z.def.pos[0],
          grabBitePhase,
          knockbackAmt,
        });
        continue;
      }

      const c = z.walkCycle;
      const idleSway = Math.sin(this.elapsedPlaySec * 1.7 + z.def.pos[0]);
      const sw = Math.sin(c);
      const cw = Math.cos(c);

      // Pelvis limp bob & side lurch
      if (rig.pelvis) {
        const limpBob = (Math.abs(sw) * 0.035 - 0.025) * z.moveBlend;
        rig.pelvis.position.y = rig.pelvisBaseY + limpBob - z.staggerBlend * 0.05;
        rig.pelvis.rotation.z = (sw * 0.09 + 0.05) * z.moveBlend;
        rig.pelvis.rotation.y = -sw * 0.10 * z.moveBlend;
      }

      // Asymmetric legs: right leg drags heavier than left, knees bend naturally on swing
      const legLSwing = sw * 0.44 * z.moveBlend;
      const legRSwing = -sw * 0.28 * z.moveBlend;
      if (rig.legL) rig.legL.rotation.x = legLSwing - z.staggerBlend * 0.14;
      if (rig.legR) rig.legR.rotation.x = legRSwing + z.staggerBlend * 0.12;
      if (rig.shinL) rig.shinL.rotation.x = Math.max(0, cw) * 0.62 * z.moveBlend + 0.08;
      if (rig.shinR) rig.shinR.rotation.x = Math.max(0, -cw) * 0.36 * z.moveBlend + 0.16;

      // Hunched torso pitch, eerie side sway, stagger whip-back, grab bite lunge
      const bitePulse = isGrabbing ? Math.sin(this.elapsedPlaySec * 10.0) * 0.16 : 0;
      if (rig.torso) {
        const basePitch = 0.18 + z.moveBlend * 0.08 + z.grabBlend * (0.14 + bitePulse) - z.staggerBlend * 0.52;
        rig.torso.rotation.x = basePitch;
        rig.torso.rotation.y = sw * 0.16 * z.moveBlend + z.staggerBlend * 0.22;
        rig.torso.rotation.z = (idleSway * 0.06 + sw * 0.08 * z.moveBlend) + z.staggerBlend * 0.15;
      }

      // Lolling undead head
      if (rig.head) {
        rig.head.rotation.x = -0.10 - z.staggerBlend * 0.42 + bitePulse * 1.4;
        rig.head.rotation.z = 0.18 + Math.sin(c * 0.5 + this.elapsedPlaySec * 1.3) * 0.14;
        rig.head.rotation.y = Math.sin(this.elapsedPlaySec * 2.1 + z.def.pos[2]) * 0.14;
      }

      // Reaching / grabbing / flailing arms with bent elbows (ArmL is +X, ArmR is -X)
      if (rig.armL) {
        rig.armL.rotation.x = -0.95 - z.moveBlend * 0.35 - z.grabBlend * 0.35 + z.staggerBlend * 0.65 + sw * 0.16 * z.moveBlend;
        rig.armL.rotation.z = 0.08 + z.staggerBlend * 0.38 - z.grabBlend * 0.26;
      }
      if (rig.forearmL) {
        rig.forearmL.rotation.x = -0.45 - z.grabBlend * 0.55 + z.staggerBlend * 0.25;
      }
      if (rig.armR) {
        rig.armR.rotation.x = -1.05 - z.moveBlend * 0.32 - z.grabBlend * 0.32 + z.staggerBlend * 0.55 - sw * 0.16 * z.moveBlend;
        rig.armR.rotation.z = -0.08 - z.staggerBlend * 0.38 + z.grabBlend * 0.26;
      }
      if (rig.forearmR) {
        rig.forearmR.rotation.x = -0.52 - z.grabBlend * 0.55 + z.staggerBlend * 0.22;
      }
    }
  }

  private syncPlayerVisuals(
    movedSpeed: number,
    dt = 0.016,
    isSprinting = false,
    isMovingBack = false
  ): void {
    const rig = this.world.playerRig;
    rig.root.position.set(this.playerX, 0, this.playerZ);
    rig.root.rotation.y = this.playerYaw;

    this.idleTime += dt;
    const isMoving = movedSpeed > 0.1;
    const targetMove = isMoving ? Math.min(1, movedSpeed / 3.0) : 0;
    const targetSprint = isMoving && isSprinting ? 1 : 0;
    const targetAim = this.aiming || this.fireCooldown > 0.08 ? 1 : 0;

    const blendSpd = Math.min(1, dt * 11);
    this.moveBlend += (targetMove - this.moveBlend) * blendSpd;
    this.sprintBlend += (targetSprint - this.sprintBlend) * Math.min(1, dt * 8);
    this.aimBlend += (targetAim - this.aimBlend) * Math.min(1, dt * 13);

    if (isMoving) {
      this.walkCycle += dt * (2.6 + movedSpeed * 1.9);
    }

    // Advance THREE.AnimationMixer (Idle_Loop / Walk_Loop / Death01 / Interact) + procedural upper-body override
    rig.update({
      dt,
      movedSpeed,
      isSprinting,
      isMovingBack,
      aiming: this.aiming,
      fireCooldown: this.fireCooldown,
      recoilKick: this.recoilKick,
      muzzleFlash: this.muzzleTimer > 0 ? Math.min(1, this.muzzleTimer / 0.08) : 0,
      reloadTimer: this.reloadTimer,
      reloadDuration: 0.75,
      shoveTimer: this.shoveTimer,
      daggerTimer: this.daggerTimer,
      grabbed: Boolean(this.grabbedBy),
      dead: this.hp <= 0,
    });

    const sw = Math.sin(this.walkCycle);
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);
    const rx = Math.cos(this.playerYaw);
    const rz = -Math.sin(this.playerYaw);
    const flashBobY = Math.sin(this.walkCycle * 2) * 0.025 * this.moveBlend;
    const flashSwayX = sw * 0.035 * this.moveBlend * (1 - this.aimBlend * 0.7);

    if (rig.flashlightTip) {
      rig.flashlightTip.getWorldPosition(this.tmpFlashPos);
      // Sweep spotlight direction naturally with the animated left hand (and lock steady when aiming)
      const idleSweep =
        (1 - this.aimBlend) *
        (1 - this.moveBlend * 0.65) *
        Math.sin(this.idleTime * 1.15) *
        0.55;
      // Offset 0.06m forward from lens so the spotlight never self-shadows on the bezel
      this.world.flashlight.position.set(
        this.tmpFlashPos.x + fx * 0.06,
        this.tmpFlashPos.y,
        this.tmpFlashPos.z + fz * 0.06
      );
      this.world.flashlightTarget.position.set(
        this.tmpFlashPos.x + fx * 6.8 + rx * (flashSwayX + idleSweep),
        Math.max(0.25, this.tmpFlashPos.y - 0.34 + flashBobY),
        this.tmpFlashPos.z + fz * 6.8 + rz * (flashSwayX + idleSweep)
      );
    } else {
      this.world.flashlight.position.set(
        this.playerX + fx * 0.42 + rx * 0.22,
        1.26 + flashBobY,
        this.playerZ + fz * 0.42 + rz * 0.22
      );
      this.world.flashlightTarget.position.set(
        this.playerX + fx * 6.8 + rx * flashSwayX,
        0.94 + flashBobY * 1.4,
        this.playerZ + fz * 6.8 + rz * flashSwayX
      );
    }
    this.world.flashlightTarget.updateMatrixWorld();

    if (rig.muzzleTip) {
      rig.muzzleTip.getWorldPosition(this.tmpMuzzlePos);
      this.world.muzzleLight.position.copy(this.tmpMuzzlePos);
    } else {
      this.tmpMuzzlePos.set(this.playerX + fx * 0.78, 1.38, this.playerZ + fz * 0.78);
      this.world.muzzleLight.position.copy(this.tmpMuzzlePos);
    }

    // Update cold breathing vapor emitter from rigged head/mouth anchor
    rig.mouthAnchor.getWorldPosition(this.tmpMouthPos);
    rig.mouthAnchor.getWorldQuaternion(this.tmpMouthQuat);
    this.tmpMouthFwd.set(0, 0, 1).applyQuaternion(this.tmpMouthQuat).normalize();
    const signedSpeed = isMovingBack ? -movedSpeed : movedSpeed;
    this.world.coldBreath.update({
      dt,
      mouthPos: this.tmpMouthPos,
      mouthForward: this.tmpMouthFwd,
      playerVelX: fx * signedSpeed,
      playerVelZ: fz * signedSpeed,
      movedSpeed,
      isSprinting,
      aiming: this.aiming,
      grabbed: Boolean(this.grabbedBy),
      hp: this.hp,
      dead: this.hp <= 0,
      flashPos: this.world.flashlight.position,
      flashTargetPos: this.world.flashlightTarget.position,
    });

    // Tactical crimson laser sight & 3D-projected RE2 Focus-Aim reticle while aiming
    if (
      this.aiming &&
      this.screen === 'playing' &&
      !this.grabbedBy &&
      !this.quickTurnActive &&
      this.reloadTimer <= 0 &&
      this.daggerTimer <= 0
    ) {
      const target = this.findAimTarget(fx, fz, 13.0);
      const isFocused = this.aimFocus >= FOCUS_READY_THRESHOLD;
      if (target) {
        // Elevate laser dot smoothly from chest to head height as Focus Aim tightens
        const aimY = THREE.MathUtils.lerp(1.24, 1.52, Math.max(0, (this.aimFocus - 0.5) * 2));
        this.tmpLaserEnd.set(target.enemy.x, aimY, target.enemy.z);
        this.world.setAimLaser(true, this.tmpMuzzlePos, this.tmpLaserEnd, true);
      } else {
        const d = this.raycastRoomDistance(this.playerX, this.playerZ, fx, fz, 13.0);
        this.tmpLaserEnd.set(this.playerX + fx * d, this.tmpMuzzlePos.y, this.playerZ + fz * d);
        this.world.setAimLaser(true, this.tmpMuzzlePos, this.tmpLaserEnd, isFocused);
      }

      // Project target / laser point to screen coordinates for the tightening Focus-Aim reticle
      this.tmpAimProj.copy(this.tmpLaserEnd).project(this.camera);
      let sx: number | undefined;
      let sy: number | undefined;
      if (this.tmpAimProj.z >= -1 && this.tmpAimProj.z <= 1) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        sx = THREE.MathUtils.clamp((this.tmpAimProj.x * 0.5 + 0.5) * vw, 44, Math.max(44, vw - 44));
        sy = THREE.MathUtils.clamp((-this.tmpAimProj.y * 0.5 + 0.5) * vh, 56, Math.max(56, vh - 56));
      }
      this.callSetAimFocus(true, this.aimFocus, Boolean(target), sx, sy);
    } else {
      this.world.setAimLaser(false);
      this.callSetAimFocus(false, 0, false);
    }
  }

  private startLoop(): void {
    const tick = (time: number) => {
      this.rafId = requestAnimationFrame(tick);
      this.timer.update(time);
      const dt = Math.min(this.timer.getDelta(), 0.05);
      this.simAccum += dt;
      const fixed = 1 / 60;
      while (this.simAccum >= fixed) {
        this.stepSim(fixed);
        this.simAccum -= fixed;
      }
      this.renderer.render(this.world.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private syncWindowState(): void {
    if (!window.game) return;
    window.game.state = {
      screen: this.screen,
      score: this.score,
      lives: this.hp > 0 ? 1 : 0,
      hp: Math.round(this.hp),
      room: this.currentRoom,
      floorSurface: this.currentFloorSurface,
      magAmmo: this.magAmmo,
      reserveAmmo: this.inventory.getTotalAmmo(),
      aiming: this.aiming,
      grabbed: Boolean(this.grabbedBy),
      hasMasterKey: this.inventory.hasItemType('master_key'),
      diariesCollected: this.collectedDiaries.size,
      totalDiaries: DIARY_PAGES.length,
      player: {
        x: Math.round(this.playerX * 100) / 100,
        y: 0,
        z: Math.round(this.playerZ * 100) / 100,
        yaw: Math.round(this.playerYaw * 100) / 100,
      },
      zombiesAlive: this.world.enemies.filter((e) => e.alive).length,
      aimFocus: Math.round(this.aimFocus * 1000) / 1000,
      focusReady: this.aimFocus >= FOCUS_READY_THRESHOLD,
      quickTurning: this.quickTurnActive,
      activeCameraId: this.activeCameraId,
      lastHitCrit: this.lastHitCrit,
    };
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: this.screen,
        score: this.score,
        lives: 1,
        hp: this.hp,
        room: this.currentRoom,
        floorSurface: this.currentFloorSurface,
        magAmmo: this.magAmmo,
        reserveAmmo: this.inventory.getTotalAmmo(),
        aiming: this.aiming,
        grabbed: false,
        hasMasterKey: false,
        diariesCollected: 0,
        totalDiaries: DIARY_PAGES.length,
        player: { x: this.playerX, y: 0, z: this.playerZ, yaw: this.playerYaw },
        zombiesAlive: this.world.enemies.length,
        aimFocus: 0,
        focusReady: false,
        quickTurning: false,
        activeCameraId: this.activeCameraId,
        lastHitCrit: false,
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.stepSim(1 / 60);
        }
        this.renderer.render(this.world.scene, this.camera);
      },
      pause: () => this.setScreen('paused'),
      resume: () => this.setScreen('playing'),
      toggleInventory: () => this.toggleInventory(),
      teleportToRoom: (room: RoomId) => {
        const r = ROOMS[room];
        if (!r) return;
        this.placePlayer(r.center[0], r.center[2] + 1.5, Math.PI, room);
        this.renderer.render(this.world.scene, this.camera);
      },
    };
    this.syncWindowState();
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unsubscribeAutoSave?.();
    for (const s of this.windSources) {
      try { s.stop(); } catch { /* ignore */ }
    }
    for (const n of this.windNodes) {
      try { n.disconnect(); } catch { /* ignore */ }
    }
    for (const s of this.fireSources) {
      try { s.stop(); } catch { /* ignore */ }
    }
    for (const n of this.fireNodes) {
      try { n.disconnect(); } catch { /* ignore */ }
    }
    this.windSources = [];
    this.windNodes = [];
    this.fireSources = [];
    this.fireNodes = [];
    this.fireGainNode = null;
    this.firePanNode = null;
    this.vintageRadio.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
