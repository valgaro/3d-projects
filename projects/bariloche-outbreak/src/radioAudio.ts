import * as THREE from 'three';
import { LOBBY_RADIO_POS } from './hotelData';
import type { RoomId, ScreenState } from './types';

// Musical frequencies (Hz) for an authentic A-minor Argentine chacarera
const NOTE_HZ: Record<string, number> = {
  E2: 82.41,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  Gs3: 207.65,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  Gs4: 415.3,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

interface ChacareraBar {
  /** Plucked bass notes on the 3/4 hemiola beats (steps 0, 2, 4). */
  bass: [string, string, string];
  /** Criolla guitar rasgueo chord voicings (3 notes). */
  chord: [string, string, string];
  /** Bandoneón / folk accordion melody across the 6 eighth-note steps (null = rest/sustain). */
  melody: Array<{ note: string; durSteps: number; accent?: number } | null>;
}

/**
 * 16-bar traditional Argentine chacarera loop in A minor:
 *   Bars 0-3:  Introducción (Am -> E7 -> Am -> E7) with classic syncopated 6/8-3/4 hemiola
 *   Bars 4-7:  Copla A (C -> G7 -> C -> E7)
 *   Bars 8-11: Copla B / Respuesta (Am -> Dm -> E7 -> Am)
 *   Bars 12-15: Estribillo / Zapateo turnaround (Dm -> Am -> E7 -> Am)
 */
const CHACARERA_SCORE: ChacareraBar[] = [
  // --- INTRODUCCIÓN (4 bars) ---
  {
    bass: ['A2', 'E3', 'A2'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'E4', durSteps: 1, accent: 0.9 },
      { note: 'A4', durSteps: 1, accent: 0.85 },
      { note: 'C5', durSteps: 2, accent: 1.0 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.8 },
    ],
  },
  {
    bass: ['E2', 'B2', 'E3'],
    chord: ['Gs3', 'B3', 'E4'],
    melody: [
      { note: 'Gs4', durSteps: 2, accent: 0.95 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'E4', durSteps: 1, accent: 0.75 },
      { note: 'Gs4', durSteps: 2, accent: 0.9 },
      null,
    ],
  },
  {
    bass: ['A2', 'E3', 'C3'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'A4', durSteps: 1, accent: 0.95 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'C5', durSteps: 1, accent: 0.95 },
      { note: 'D5', durSteps: 1, accent: 0.9 },
      { note: 'C5', durSteps: 2, accent: 0.95 },
      null,
    ],
  },
  {
    bass: ['E2', 'Gs3', 'B2'],
    chord: ['Gs3', 'B3', 'D4'],
    melody: [
      { note: 'B4', durSteps: 2, accent: 0.95 },
      { note: 'Gs4', durSteps: 2, accent: 0.85 },
      { note: 'E4', durSteps: 2, accent: 0.8 },
      null,
    ],
  },

  // --- COPLA A (4 bars) ---
  {
    bass: ['C3', 'G2', 'C3'],
    chord: ['C4', 'E4', 'G4'],
    melody: [
      { note: 'E5', durSteps: 2, accent: 1.0 },
      { note: 'E5', durSteps: 1, accent: 0.85 },
      { note: 'D5', durSteps: 1, accent: 0.85 },
      { note: 'C5', durSteps: 2, accent: 0.95 },
      null,
    ],
  },
  {
    bass: ['G2', 'D3', 'G2'],
    chord: ['B3', 'D4', 'F4'],
    melody: [
      { note: 'D5', durSteps: 2, accent: 0.95 },
      { note: 'C5', durSteps: 1, accent: 0.8 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'G4', durSteps: 2, accent: 0.85 },
      null,
    ],
  },
  {
    bass: ['C3', 'E3', 'G2'],
    chord: ['C4', 'E4', 'G4'],
    melody: [
      { note: 'C5', durSteps: 1, accent: 0.9 },
      { note: 'D5', durSteps: 1, accent: 0.85 },
      { note: 'E5', durSteps: 2, accent: 1.0 },
      { note: 'C5', durSteps: 2, accent: 0.85 },
      null,
    ],
  },
  {
    bass: ['E2', 'B2', 'E3'],
    chord: ['Gs3', 'B3', 'E4'],
    melody: [
      { note: 'B4', durSteps: 2, accent: 0.95 },
      { note: 'A4', durSteps: 1, accent: 0.8 },
      { note: 'Gs4', durSteps: 1, accent: 0.85 },
      { note: 'E4', durSteps: 2, accent: 0.8 },
      null,
    ],
  },

  // --- COPLA B (4 bars) ---
  {
    bass: ['A2', 'E3', 'A2'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'C5', durSteps: 2, accent: 0.95 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.85 },
      { note: 'E4', durSteps: 2, accent: 0.8 },
      null,
    ],
  },
  {
    bass: ['D3', 'A2', 'D3'],
    chord: ['A3', 'D4', 'F4'],
    melody: [
      { note: 'F4', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.85 },
      { note: 'D5', durSteps: 2, accent: 1.0 },
      { note: 'C5', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.8 },
    ],
  },
  {
    bass: ['E2', 'B2', 'E3'],
    chord: ['Gs3', 'B3', 'D4'],
    melody: [
      { note: 'B4', durSteps: 1, accent: 0.95 },
      { note: 'C5', durSteps: 1, accent: 0.85 },
      { note: 'B4', durSteps: 2, accent: 0.9 },
      { note: 'Gs4', durSteps: 2, accent: 0.85 },
      null,
    ],
  },
  {
    bass: ['A2', 'E3', 'A2'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'A4', durSteps: 3, accent: 1.0 },
      null,
      null,
      { note: 'E4', durSteps: 1, accent: 0.7 },
      { note: 'A4', durSteps: 1, accent: 0.78 },
      { note: 'B4', durSteps: 1, accent: 0.82 },
    ],
  },

  // --- ESTRIBILLO / TURNAROUND (4 bars) ---
  {
    bass: ['D3', 'A2', 'D3'],
    chord: ['A3', 'D4', 'F4'],
    melody: [
      { note: 'D5', durSteps: 2, accent: 1.0 },
      { note: 'C5', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.85 },
      { note: 'F4', durSteps: 2, accent: 0.82 },
      null,
    ],
  },
  {
    bass: ['A2', 'C3', 'E3'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'C5', durSteps: 2, accent: 0.95 },
      { note: 'B4', durSteps: 1, accent: 0.85 },
      { note: 'A4', durSteps: 1, accent: 0.85 },
      { note: 'E4', durSteps: 2, accent: 0.8 },
      null,
    ],
  },
  {
    bass: ['E2', 'Gs3', 'B2'],
    chord: ['Gs3', 'B3', 'E4'],
    melody: [
      { note: 'Gs4', durSteps: 1, accent: 0.9 },
      { note: 'B4', durSteps: 1, accent: 0.9 },
      { note: 'D5', durSteps: 2, accent: 0.95 },
      { note: 'B4', durSteps: 2, accent: 0.85 },
      null,
    ],
  },
  {
    bass: ['A2', 'E2', 'A2'],
    chord: ['A3', 'C4', 'E4'],
    melody: [
      { note: 'A4', durSteps: 4, accent: 1.0 },
      null,
      null,
      null,
      null,
      null,
    ],
  },
];

// Eighth-note step duration (~102 dotted-quarter BPM -> ~1.18s per 6/8 bar)
const STEP_SEC = 0.196;

export type InvestigatorAudioCue =
  | 'door_latch'
  | 'door_close'
  | 'enter_danger'
  | 'key_found'
  | 'critical_hit'
  | 'focus_lock'
  | 'low_health'
  | 'radio_chatter';

/**
 * Synthesizes an Argentine chacarera (bombo legüero 6/8+3/4 hemiola, criolla
 * guitar bass & rasgueo, and reed bandoneón/accordion melody) processed through
 * a lo-fi vintage AM tabletop radio chain (narrow bandpass, warm tube saturation,
 * faint vinyl/radio static crackle) with spatial distance attenuation from the
 * Grand Reception desk, plus contextual Bariloche Gendarmería investigator &
 * Resident Evil horror cues.
 */
export class VintageRadioAudio {
  private ctx: AudioContext | null = null;
  private preBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private lpNode: BiquadFilterNode | null = null;
  private spatialGain: GainNode | null = null;
  private panNode: StereoPannerNode | null = null;
  private nodes: AudioNode[] = [];
  private sources: AudioScheduledSourceNode[] = [];
  private noiseBuf: AudioBuffer | null = null;
  private staticBuf: AudioBuffer | null = null;

  private started = false;
  private nextStepTime = 0;
  private barIndex = 0;
  private stepInBar = 0;

  private trackEl: HTMLAudioElement | null = null;
  private trackSource: MediaElementAudioSourceNode | null = null;
  private trackReady = false;
  private trackFailed = false;
  private lastPlayAttempt = 0;

  private readonly tmpCamRight = new THREE.Vector3();

  private initTrack(ctx: AudioContext, preBus: GainNode): void {
    if (typeof Audio === 'undefined' || typeof ctx.createMediaElementSource !== 'function') {
      return;
    }
    try {
      if (this.trackEl) {
        this.trackEl.pause();
        this.trackEl.src = '';
      }
      if (this.trackSource) {
        this.trackSource.disconnect();
        this.trackSource = null;
      }
      const el = new Audio('assets/audio/Un_nombre_sin_llamar.mp3');
      el.loop = true;
      el.preload = 'auto';
      el.addEventListener('canplay', () => {
        this.trackReady = true;
        this.trackFailed = false;
      });
      el.addEventListener('ended', () => {
        // Explicit loop safeguard in case a browser ignores el.loop on MediaElementAudioSourceNode
        el.currentTime = 0;
        el.play().catch(() => { /* retry in update */ });
      });
      el.addEventListener('error', () => {
        this.trackFailed = true;
        this.trackReady = false;
      });
      const srcNode = ctx.createMediaElementSource(el);
      const trackGain = ctx.createGain();
      trackGain.gain.value = 0.92;
      srcNode.connect(trackGain).connect(preBus);
      this.trackEl = el;
      this.trackSource = srcNode;
      this.trackFailed = false;
      this.nodes.push(srcNode, trackGain);
      el.play().catch(() => {
        // Will retry cleanly in update() once AudioContext is running after user gesture
      });
    } catch {
      this.trackFailed = true;
    }
  }

  /** Restarts the looping radio song cleanly from the beginning (called on New Game / Restart). */
  restart(): void {
    if (!this.ctx || !this.preBus) return;
    this.lastPlayAttempt = 0;
    if (!this.trackEl || this.trackFailed) {
      this.trackFailed = false;
      this.initTrack(this.ctx, this.preBus);
      return;
    }
    try {
      this.trackEl.loop = true;
      this.trackEl.currentTime = 0;
      if (this.ctx.state === 'running') {
        this.trackEl.play().catch(() => { /* retry in update */ });
      }
    } catch {
      this.trackFailed = false;
      this.initTrack(this.ctx, this.preBus);
    }
  }

  start(
    ctx: AudioContext,
    destinationBus: GainNode,
    initialRoom: RoomId,
    sfxBus?: GainNode | null
  ): void {
    if (this.started) {
      this.restart();
      return;
    }
    this.started = true;
    this.ctx = ctx;
    this.sfxBus = sfxBus ?? destinationBus;

    try {
      // 1. Pre-mix bus where the chacarera track + static enter the radio speaker
      const preBus = ctx.createGain();
      preBus.gain.value = 0.95;
      this.preBus = preBus;

      // 2. Warm vacuum-tube / paper-cone speaker saturation
      const shaper = ctx.createWaveShaper();
      const curveLen = 512;
      const curve = new Float32Array(curveLen);
      for (let i = 0; i < curveLen; i++) {
        const x = (i * 2) / (curveLen - 1) - 1;
        // Subtle asymmetric soft clip for vintage tube warmth
        curve[i] = Math.tanh(x * 2.4 + 0.08 * x * x) * 0.85;
      }
      shaper.curve = curve;
      shaper.oversample = '2x';

      // 3. Vintage AM tabletop radio bandpass (~260 Hz – 3400 Hz so vocals & guitar read clearly)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;
      hp.Q.value = 0.78;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      lp.Q.value = 0.85;
      this.lpNode = lp;

      const midPeak = ctx.createBiquadFilter();
      midPeak.type = 'peaking';
      midPeak.frequency.value = 1280;
      midPeak.Q.value = 1.35;
      midPeak.gain.value = 3.2;

      // 4. Spatial distance gain + stereo panner anchored at the reception desk
      const spatialGain = ctx.createGain();
      spatialGain.gain.value = initialRoom === 'lobby' ? 0.28 : 0.0;
      this.spatialGain = spatialGain;

      preBus.connect(shaper).connect(hp).connect(lp).connect(midPeak).connect(spatialGain);

      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = -0.15;
        this.panNode = pan;
        spatialGain.connect(pan).connect(destinationBus);
        this.nodes.push(pan);
      } else {
        spatialGain.connect(destinationBus);
      }
      this.nodes.push(preBus, shaper, hp, lp, midPeak, spatialGain);

      // 5. Short white-noise buffer reused for investigator cues
      const nLen = Math.floor(ctx.sampleRate * 0.16);
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = nBuf;

      // 6. Continuous faint AM broadcast hiss + vinyl/static crackle loop (4.5s)
      const sLen = Math.floor(ctx.sampleRate * 4.5);
      const sBuf = ctx.createBuffer(1, sLen, ctx.sampleRate);
      const sData = sBuf.getChannelData(0);
      let pink = 0;
      for (let i = 0; i < sLen; i++) {
        const w = Math.random() * 2 - 1;
        pink = pink * 0.84 + w * 0.16;
        // Occasional faint vintage AM/vinyl micro-crackle pops
        const crackle = Math.random() < 0.0018 ? (Math.random() * 2 - 1) * 0.65 : 0;
        sData[i] = pink * 0.12 + crackle;
      }
      this.staticBuf = sBuf;

      const staticSrc = ctx.createBufferSource();
      staticSrc.buffer = this.staticBuf;
      staticSrc.loop = true;

      const staticBp = ctx.createBiquadFilter();
      staticBp.type = 'bandpass';
      staticBp.frequency.value = 1750;
      staticBp.Q.value = 0.9;

      const staticGain = ctx.createGain();
      staticGain.gain.value = 0.09;

      staticSrc.connect(staticBp).connect(staticGain).connect(preBus);
      staticSrc.start();
      this.sources.push(staticSrc);
      this.nodes.push(staticSrc, staticBp, staticGain);

      // 7. Stream real Spanish melancholic chacarera ("Un nombre sin llamar") through the AM radio chain
      this.initTrack(ctx, preBus);

      this.nextStepTime = ctx.currentTime + 0.08;
      this.barIndex = 0;
      this.stepInBar = 0;
    } catch {
      // Non-fatal if WebAudio context is restricted
    }
  }

  update(
    playerX: number,
    playerZ: number,
    room: RoomId,
    screen: ScreenState,
    camera: THREE.Camera | null
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.spatialGain || !this.preBus) return;
    const now = ctx.currentTime;

    const isActiveScreen = screen === 'playing' || screen === 'title';
    const inLobby = room === 'lobby';
    // Subtle muffled doorway bleed into the adjacent timber wings right beside the lobby door
    const adjacentDist =
      room === 'west_corridor'
        ? Math.hypot(playerX - -15.12, playerZ - 0.2)
        : room === 'east_gallery'
        ? Math.hypot(playerX - 15.12, playerZ - 0.2)
        : Infinity;
    const adjacentBleed = isActiveScreen && !inLobby && adjacentDist < 5.5;

    if (!isActiveScreen || (!inLobby && !adjacentBleed)) {
      this.spatialGain.gain.setTargetAtTime(0.0, now, 0.10);
      return;
    }

    if (inLobby) {
      // Distance attenuation from the reception desk radio + subtle Patagonian blizzard AM fade drift
      const dx = LOBBY_RADIO_POS[0] - playerX;
      const dz = LOBBY_RADIO_POS[2] - playerZ;
      const distSq = dx * dx + dz * dz;
      const atten = Math.max(0.09, Math.min(1.0, 1.0 / (1.0 + distSq * 0.075)));
      const stormDrift = 0.93 + 0.07 * Math.sin(now * 0.37) * Math.cos(now * 0.19);
      const targetGain = (screen === 'title' ? 0.28 : 0.42) * atten * stormDrift;
      this.spatialGain.gain.setTargetAtTime(targetGain, now, 0.12);
      if (this.lpNode) {
        this.lpNode.frequency.setTargetAtTime(3400, now, 0.15);
      }
    } else {
      // Distant muffled AM music seeping beneath the heavy hotel lobby door
      const bleedFactor = Math.max(0, 1 - adjacentDist / 5.5);
      this.spatialGain.gain.setTargetAtTime(0.065 * bleedFactor * bleedFactor, now, 0.15);
      if (this.lpNode) {
        this.lpNode.frequency.setTargetAtTime(640, now, 0.15);
      }
    }

    // Stereo panning relative to active fixed camera orientation
    if (this.panNode && camera) {
      if (inLobby) {
        this.tmpCamRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        const toRadioX = LOBBY_RADIO_POS[0] - camera.position.x;
        const toRadioZ = LOBBY_RADIO_POS[2] - camera.position.z;
        const len = Math.max(0.01, Math.hypot(toRadioX, toRadioZ));
        const pan = THREE.MathUtils.clamp(
          (toRadioX / len) * this.tmpCamRight.x + (toRadioZ / len) * this.tmpCamRight.z,
          -0.78,
          0.78
        );
        this.panNode.pan.setTargetAtTime(pan, now, 0.12);
      } else {
        this.panNode.pan.setTargetAtTime(room === 'west_corridor' ? 0.45 : -0.45, now, 0.15);
      }
    }

    if (ctx.state !== 'running') return;

    // Always loop "Un nombre sin llamar" MP3 — never fall back to the basic synth music
    if (this.trackFailed && now - this.lastPlayAttempt > 2.0) {
      this.lastPlayAttempt = now;
      this.initTrack(ctx, this.preBus);
      return;
    }
    if (this.trackEl && this.trackEl.paused && now - this.lastPlayAttempt > 0.5) {
      this.lastPlayAttempt = now;
      this.trackEl.play().catch(() => {
        /* ignore autoplay rejections until next interaction */
      });
    }
    return;
  }

  /**
   * Procedural survival-horror & Bariloche Gendarmería patrol radio SFX cues.
   * Safe to call even if WebAudio is locked or unavailable.
   */
  playCue(kind: InvestigatorAudioCue): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    try {
      if (kind === 'door_latch') {
        // Brass handle turn click + tense low wooden hinge groan
        if (this.noiseBuf) {
          const click = ctx.createBufferSource();
          click.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1900, now);
          bp.Q.value = 5.5;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.28, now + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
          click.connect(bp).connect(g).connect(bus);
          click.start(now);
          click.stop(now + 0.065);
        }
        const creak = ctx.createOscillator();
        creak.type = 'sawtooth';
        creak.frequency.setValueAtTime(148, now + 0.06);
        creak.frequency.exponentialRampToValueAtTime(112, now + 0.34);
        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.setValueAtTime(420, now + 0.06);
        lp.Q.value = 4.2;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.0001, now + 0.06);
        cg.gain.linearRampToValueAtTime(0.11, now + 0.14);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
        creak.connect(lp).connect(cg).connect(bus);
        creak.start(now + 0.06);
        creak.stop(now + 0.40);
      } else if (kind === 'door_close') {
        // Heavy cypress door thud & iron bolt settling behind you
        const thud = ctx.createOscillator();
        thud.type = 'triangle';
        thud.frequency.setValueAtTime(115, now);
        thud.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.32, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        thud.connect(g).connect(bus);
        thud.start(now);
        thud.stop(now + 0.2);

        if (this.noiseBuf) {
          const latch = ctx.createBufferSource();
          latch.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1450, now + 0.05);
          bp.Q.value = 4.0;
          const lg = ctx.createGain();
          lg.gain.setValueAtTime(0.0001, now + 0.05);
          lg.gain.linearRampToValueAtTime(0.18, now + 0.056);
          lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
          latch.connect(bp).connect(lg).connect(bus);
          latch.start(now + 0.05);
          latch.stop(now + 0.12);
        }
      } else if (kind === 'enter_danger') {
        // Subtle Resident Evil dark-room dread sub-swell + brief patrol VHF static hiss
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(62, now);
        sub.frequency.exponentialRampToValueAtTime(44, now + 0.95);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.20, now + 0.22);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        sub.connect(sg).connect(bus);
        sub.start(now);
        sub.stop(now + 1.1);

        if (this.noiseBuf) {
          const sq = ctx.createBufferSource();
          sq.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2150, now + 0.08);
          bp.Q.value = 2.4;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.0001, now + 0.08);
          ng.gain.linearRampToValueAtTime(0.11, now + 0.11);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
          sq.connect(bp).connect(ng).connect(bus);
          sq.start(now + 0.08);
          sq.stop(now + 0.24);
        }
      } else if (kind === 'key_found') {
        // Classic eerie metallic brass chime + subtle minor-9th discovery sting
        const notes = [440, 659.25, 987.77];
        notes.forEach((hz, idx) => {
          const t0 = now + idx * 0.055;
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(hz, t0);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.14 - idx * 0.025, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
          osc.connect(g).connect(bus);
          osc.start(t0);
          osc.stop(t0 + 0.68);
        });
      } else if (kind === 'critical_hit') {
        // Crisp RE2-style headshot crunch: tight low punch + high wet snap
        const punch = ctx.createOscillator();
        punch.type = 'sine';
        punch.frequency.setValueAtTime(195, now);
        punch.frequency.exponentialRampToValueAtTime(52, now + 0.11);
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(0.0001, now);
        pg.gain.linearRampToValueAtTime(0.45, now + 0.004);
        pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        punch.connect(pg).connect(bus);
        punch.start(now);
        punch.stop(now + 0.14);

        if (this.noiseBuf) {
          const snap = ctx.createBufferSource();
          snap.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2600, now);
          bp.Q.value = 1.6;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.linearRampToValueAtTime(0.42, now + 0.003);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
          snap.connect(bp).connect(ng).connect(bus);
          snap.start(now);
          snap.stop(now + 0.095);
        }
      } else if (kind === 'focus_lock') {
        // Subtle crisp tactical iron-sight focus confirmation tick
        const tick = ctx.createOscillator();
        tick.type = 'sine';
        tick.frequency.setValueAtTime(1320, now);
        tick.frequency.exponentialRampToValueAtTime(1760, now + 0.035);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        tick.connect(g).connect(bus);
        tick.start(now);
        tick.stop(now + 0.055);
      } else if (kind === 'low_health') {
        // Deep survival-horror lub-dub heartbeat thump
        const beats = [
          { off: 0.0, freq: 64, amp: 0.22 },
          { off: 0.19, freq: 54, amp: 0.15 },
        ];
        for (const b of beats) {
          const t0 = now + b.off;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(b.freq, t0);
          osc.frequency.exponentialRampToValueAtTime(32, t0 + 0.13);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(b.amp, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
          osc.connect(g).connect(bus);
          osc.start(t0);
          osc.stop(t0 + 0.16);
        }
      } else if (kind === 'radio_chatter') {
        // Short Bariloche Gendarmería VHF patrol radio squelch + broken carrier tone
        if (this.noiseBuf) {
          const sq = ctx.createBufferSource();
          sq.buffer = this.noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1850, now);
          bp.Q.value = 3.2;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.linearRampToValueAtTime(0.15, now + 0.015);
          ng.gain.setValueAtTime(0.12, now + 0.11);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
          sq.connect(bp).connect(ng).connect(bus);
          sq.start(now);
          sq.stop(now + 0.16);
        }
        const beep = ctx.createOscillator();
        beep.type = 'sine';
        beep.frequency.setValueAtTime(1040, now + 0.11);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, now + 0.11);
        bg.gain.linearRampToValueAtTime(0.07, now + 0.118);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);
        beep.connect(bg).connect(bus);
        beep.start(now + 0.11);
        beep.stop(now + 0.185);
      }
    } catch {
      // Non-fatal transient WebAudio error
    }
  }

  private scheduleStep(time: number, barIdx: number, step: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus) return;
    const bar = CHACARERA_SCORE[barIdx];

    // 1. BOMBO LEGÜERO (classic chacarera 6/8 + 3/4 hemiola pattern):
    //    step 0: aro (wood rim), step 2: parche (head), step 3: aro (rim), step 4: parche (accented head)
    if (step === 0 || step === 3) {
      this.triggerBomboAro(time, step === 0 ? 0.24 : 0.20);
    }
    if (step === 2 || step === 4) {
      this.triggerBomboParche(time, step === 4 ? 0.42 : 0.30);
    }

    // 2. CRIOLLA GUITAR BASS (3/4 hemiola on steps 0, 2, 4)
    if (step === 0 || step === 2 || step === 4) {
      const bassNote = bar.bass[step / 2];
      const hz = NOTE_HZ[bassNote];
      if (hz) this.triggerGuitarPluck(time, hz, STEP_SEC * 1.8, step === 0 ? 0.22 : 0.17);
    }

    // 3. CRIOLLA GUITAR RASGUEO (syncopated folk strums on steps 1, 3, 5)
    if (step === 1 || step === 3 || step === 5) {
      const gain = step === 3 ? 0.12 : 0.085;
      this.triggerGuitarStrum(time, bar.chord, gain);
    }

    // 4. BANDONEÓN / FOLK ACCORDION LEAD MELODY
    const mel = bar.melody[step];
    if (mel) {
      const hz = NOTE_HZ[mel.note];
      if (hz) {
        this.triggerBandoneonNote(
          time,
          hz,
          mel.durSteps * STEP_SEC * 0.92,
          0.16 * (mel.accent ?? 0.9)
        );
      }
    }
  }

  /** Bombo legüero wooden rim click (aro). */
  private triggerBomboAro(time: number, amp: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus || !this.noiseBuf) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150 + Math.random() * 140, time);
    bp.Q.value = 3.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    src.connect(bp).connect(g).connect(bus);
    src.start(time);
    src.stop(time + 0.055);
  }

  /** Bombo legüero leather drumhead thump (parche). */
  private triggerBomboParche(time: number, amp: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus) return;

    // Warm resonant pitch drop (higher harmonic body so it reads through AM high-pass)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, time);
    osc.frequency.exponentialRampToValueAtTime(86, time + 0.12);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(g).connect(bus);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  /** Nylon-string Argentine criolla guitar bass pluck. */
  private triggerGuitarPluck(time: number, freq: number, dur: number, amp: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus) return;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    // Subtle second harmonic overtone so bass line cuts through the AM radio filter
    const overtone = ctx.createOscillator();
    overtone.type = 'sawtooth';
    overtone.frequency.setValueAtTime(freq * 2, time);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.35;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, time);
    lp.frequency.exponentialRampToValueAtTime(520, time + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    overtone.connect(overGain).connect(lp);
    lp.connect(g).connect(bus);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  }

  /** Criolla guitar chord rasgueo (staggered 3-note strum). */
  private triggerGuitarStrum(time: number, chord: [string, string, string], amp: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus) return;

    for (let i = 0; i < chord.length; i++) {
      const hz = NOTE_HZ[chord[i]];
      if (!hz) continue;
      const t0 = time + i * 0.011;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t0);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, t0);
      lp.frequency.exponentialRampToValueAtTime(680, t0 + 0.14);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp * 0.52, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);

      osc.connect(lp).connect(g).connect(bus);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    }
  }

  /** Reed bandoneón / folk accordion melody note with gentle bellows vibrato. */
  private triggerBandoneonNote(time: number, freq: number, dur: number, amp: number): void {
    const ctx = this.ctx;
    const bus = this.preBus;
    if (!ctx || !bus) return;

    // Dual slightly detuned reeds for authentic accordion/bandoneón chorus shimmer
    const reedA = ctx.createOscillator();
    reedA.type = 'sawtooth';
    reedA.frequency.setValueAtTime(freq * 0.997, time);

    const reedB = ctx.createOscillator();
    reedB.type = 'triangle';
    reedB.frequency.setValueAtTime(freq * 1.003, time);

    // Subtle vintage tape/radio wow & vibrato
    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.2, time);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(freq * 0.006, time);
    vib.connect(vibGain);
    vibGain.connect(reedA.frequency);
    vibGain.connect(reedB.frequency);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(Math.min(2200, freq * 2.1), time);
    formant.Q.value = 1.25;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.022);
    g.gain.setValueAtTime(amp * 0.86, time + Math.max(0.03, dur * 0.65));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    reedA.connect(formant);
    reedB.connect(formant);
    formant.connect(g).connect(bus);

    reedA.start(time);
    reedB.start(time);
    vib.start(time);
    const stopAt = time + dur + 0.03;
    reedA.stop(stopAt);
    reedB.stop(stopAt);
    vib.stop(stopAt);
  }

  dispose(): void {
    if (this.trackEl) {
      try {
        this.trackEl.pause();
        this.trackEl.src = '';
      } catch { /* ignore */ }
      this.trackEl = null;
    }
    if (this.trackSource) {
      try { this.trackSource.disconnect(); } catch { /* ignore */ }
      this.trackSource = null;
    }
    this.trackReady = false;
    this.trackFailed = false;
    for (const s of this.sources) {
      try { s.stop(); } catch { /* ignore */ }
    }
    for (const n of this.nodes) {
      try { n.disconnect(); } catch { /* ignore */ }
    }
    this.sources = [];
    this.nodes = [];
    this.started = false;
  }
}
