import * as THREE from 'three';

const MAX_PUFFS = 28;

export interface ColdBreathUpdateInput {
  dt: number;
  mouthPos: THREE.Vector3;
  mouthForward: THREE.Vector3;
  playerVelX: number;
  playerVelZ: number;
  movedSpeed: number;
  isSprinting: boolean;
  aiming: boolean;
  grabbed: boolean;
  hp: number;
  dead: boolean;
  flashPos: THREE.Vector3;
  flashTargetPos: THREE.Vector3;
}

interface BreathPuff {
  active: boolean;
  age: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  buoyancy: number;
  startScale: number;
  endScale: number;
  peakAlpha: number;
  rot: number;
  rotSpeed: number;
  swirlPhase: number;
  swirlFreq: number;
  swirlAmp: number;
  seed: number;
}

/**
 * Generates a soft, irregular wispy mist texture (128x128 RGBA) using layered
 * off-center radial gradients so each breath puff reads as organic vapor rather
 * than a flat circular sprite.
 */
function createBreathMistTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Layered soft cloud lobes for subtle PS2-era atmospheric vapor texture
    const lobes: Array<{ x: number; y: number; r: number; a: number }> = [
      { x: 64, y: 64, r: 48, a: 0.48 },
      { x: 46, y: 56, r: 34, a: 0.34 },
      { x: 82, y: 54, r: 32, a: 0.30 },
      { x: 58, y: 80, r: 34, a: 0.30 },
      { x: 78, y: 76, r: 28, a: 0.24 },
      { x: 56, y: 42, r: 26, a: 0.22 },
      { x: 42, y: 72, r: 24, a: 0.18 },
    ];

    for (const lobe of lobes) {
      const grad = ctx.createRadialGradient(lobe.x, lobe.y, 0, lobe.x, lobe.y, lobe.r);
      grad.addColorStop(0.0, `rgba(255, 255, 255, ${lobe.a})`);
      grad.addColorStop(0.45, `rgba(240, 248, 255, ${lobe.a * 0.55})`);
      grad.addColorStop(0.78, `rgba(220, 236, 250, ${lobe.a * 0.16})`);
      grad.addColorStop(1.0, 'rgba(210, 230, 250, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    // Soft radial vignette mask to guarantee zero hard edges at quad borders
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.49);
    mask.addColorStop(0.0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.65, 'rgba(255,255,255,0.85)');
    mask.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Single-draw-call pooled cold breath vapor emitter for the Gendarme Nacional
 * investigator. Uses view-aligned instanced billboards with near-camera fade,
 * exponential hotel fog integration, and subtle flashlight beam illumination.
 */
export class ColdBreathSystem {
  readonly mesh: THREE.InstancedMesh;
  readonly texture: THREE.CanvasTexture;

  private readonly material: THREE.ShaderMaterial;
  private readonly puffs: BreathPuff[] = [];
  private readonly posArray: Float32Array;
  private readonly stateArray: Float32Array;
  private readonly posAttr: THREE.InstancedBufferAttribute;
  private readonly stateAttr: THREE.InstancedBufferAttribute;

  private breathCooldown = 0.65;
  private exhaleRemaining = 0;
  private exhalePuffTimer = 0;
  private exhaleIntensity = 1.0;
  private nextPuffCursor = 0;
  private activeCount = 0;

  private readonly tmpFlashDir = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);

  constructor(fogColor = 0x07060a, fogDensity = 0.05) {
    this.texture = createBreathMistTexture();

    const geo = new THREE.PlaneGeometry(1, 1);
    this.posArray = new Float32Array(MAX_PUFFS * 3);
    this.stateArray = new Float32Array(MAX_PUFFS * 4);

    this.posAttr = new THREE.InstancedBufferAttribute(this.posArray, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.stateAttr = new THREE.InstancedBufferAttribute(this.stateArray, 4);
    this.stateAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('aWorldPos', this.posAttr);
    geo.setAttribute('aState', this.stateAttr);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: this.texture },
        uFlashPos: { value: new THREE.Vector3() },
        uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
        uFogColor: { value: new THREE.Color(fogColor) },
        uFogDensity: { value: fogDensity },
      },
      vertexShader: `
        attribute vec3 aWorldPos;
        attribute vec4 aState; // x: scale, y: alpha, z: rotation, w: seed

        uniform vec3 uFlashPos;
        uniform vec3 uFlashDir;
        uniform float uFogDensity;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vFlashBoost;
        varying float vFogFactor;

        void main() {
          vUv = uv;
          float scale = aState.x;
          float alpha = aState.y;
          float rot = aState.z;

          if (alpha <= 0.001 || scale <= 0.001) {
            vAlpha = 0.0;
            vFlashBoost = 0.0;
            vFogFactor = 0.0;
            gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
            return;
          }

          // Camera-facing billboard in view space
          vec4 mvCenter = viewMatrix * vec4(aWorldPos, 1.0);
          float camDist = -mvCenter.z;

          // Smoothly fade puffs that drift too close to a fixed camera lens
          float nearFade = smoothstep(0.55, 1.45, camDist);

          float c = cos(rot);
          float s = sin(rot);
          vec2 localOffset = vec2(
            position.x * c - position.y * s,
            position.x * s + position.y * c
          ) * scale;

          mvCenter.xy += localOffset;
          gl_Position = projectionMatrix * mvCenter;

          // Subtle flashlight cone illumination catch
          vec3 toPuff = aWorldPos - uFlashPos;
          float dist = length(toPuff);
          vec3 dirToPuff = toPuff / max(dist, 0.001);
          float coneAlign = smoothstep(0.45, 0.90, dot(dirToPuff, uFlashDir));
          float distAtten = 1.0 / (1.0 + dist * dist * 0.16);
          vFlashBoost = clamp(coneAlign * distAtten, 0.0, 1.0);

          // Exponential squared fog matching scene.fog
          float fogArg = uFogDensity * max(camDist, 0.0);
          vFogFactor = clamp(exp(-fogArg * fogArg), 0.0, 1.0);

          vAlpha = alpha * nearFade;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uFogColor;

        varying vec2 vUv;
        varying float vAlpha;
        varying float vFlashBoost;
        varying float vFogFactor;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          float alpha = tex.a * vAlpha * (1.0 + vFlashBoost * 0.55) * vFogFactor;
          if (alpha < 0.004) discard;

          // Grounded icy-blue/cool-white Patagonian vapor in shadow, softly warmed by halogen flashlight cone
          vec3 ambientMist = vec3(0.66, 0.80, 0.96);
          vec3 litMist = vec3(1.0, 0.94, 0.84);
          vec3 col = mix(ambientMist, litMist, vFlashBoost * 0.78);
          col = mix(uFogColor, col, vFogFactor);

          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.40));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_PUFFS);
    this.mesh.name = 'ColdBreathVapor';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    // Initialize identity instance matrices once (positions come from aWorldPos)
    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.mesh.setMatrixAt(i, identity);
      this.puffs.push({
        active: false,
        age: 0,
        maxLife: 1.6,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        buoyancy: 0.28,
        startScale: 0.09,
        endScale: 0.44,
        peakAlpha: 0.22,
        rot: 0,
        rotSpeed: 0,
        swirlPhase: 0,
        swirlFreq: 2.2,
        swirlAmp: 0.05,
        seed: Math.random(),
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Synchronize vapor fog color and density with the active room atmosphere. */
  setFog(color: number, density: number): void {
    this.material.uniforms.uFogColor.value.setHex(color);
    this.material.uniforms.uFogDensity.value = density;
  }

  /** Clear all active vapor puffs (used on room transitions, teleports, and resets). */
  clear(initialDelay = 0.75): void {
    this.breathCooldown = initialDelay;
    this.exhaleRemaining = 0;
    this.exhalePuffTimer = 0;
    this.activeCount = 0;
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs[i].active = false;
      this.stateArray[i * 4 + 1] = 0;
    }
    this.stateAttr.needsUpdate = true;
  }

  /** Current number of live breath vapor puffs (useful for telemetry/verification). */
  getActivePuffCount(): number {
    return this.activeCount;
  }

  private spawnPuff(input: ColdBreathUpdateInput, intensity: number): void {
    // Pick next pooled slot (prefer an inactive one, fall back to round-robin)
    let slot = -1;
    for (let i = 0; i < MAX_PUFFS; i++) {
      const idx = (this.nextPuffCursor + i) % MAX_PUFFS;
      if (!this.puffs[idx].active) {
        slot = idx;
        break;
      }
    }
    if (slot === -1) {
      slot = this.nextPuffCursor;
    }
    this.nextPuffCursor = (slot + 1) % MAX_PUFFS;

    const p = this.puffs[slot];
    const fwd = input.mouthForward;

    // Lateral basis vector perpendicular to face forward
    this.tmpRight.crossVectors(fwd, this.tmpUp);
    if (this.tmpRight.lengthSq() < 1e-4) {
      this.tmpRight.set(1, 0, 0);
    } else {
      this.tmpRight.normalize();
    }

    p.active = true;
    p.age = 0;
    p.maxLife = 1.45 + Math.random() * 0.45;

    // Spawn right at mouth/face offset with subtle organic dispersion
    const jx = (Math.random() - 0.5) * 0.032;
    const jy = (Math.random() - 0.5) * 0.026;
    const jz = (Math.random() - 0.5) * 0.024;
    p.pos.set(
      input.mouthPos.x + this.tmpRight.x * jx + fwd.x * jz,
      input.mouthPos.y + jy,
      input.mouthPos.z + this.tmpRight.z * jx + fwd.z * jz
    );

    const forwardSpeed = (0.40 + Math.random() * 0.16) * (0.9 + intensity * 0.25);
    const lateralDrift = (Math.random() - 0.5) * 0.15;
    const initialVy = 0.02 + Math.random() * 0.07;

    // Inherit a modest fraction of player movement so vapor trails naturally while walking
    p.vel.set(
      fwd.x * forwardSpeed + this.tmpRight.x * lateralDrift + input.playerVelX * 0.34,
      fwd.y * forwardSpeed * 0.35 + initialVy,
      fwd.z * forwardSpeed + this.tmpRight.z * lateralDrift + input.playerVelZ * 0.34
    );

    p.buoyancy = 0.27 + Math.random() * 0.10;
    p.startScale = 0.09 + Math.random() * 0.025;
    p.endScale = (0.38 + Math.random() * 0.14) * (0.92 + intensity * 0.16);
    p.peakAlpha = (0.20 + Math.random() * 0.06) * (0.92 + intensity * 0.16);
    p.rot = Math.random() * Math.PI * 2;
    p.rotSpeed = (Math.random() - 0.5) * 0.9;
    p.swirlPhase = Math.random() * Math.PI * 2;
    p.swirlFreq = 1.8 + Math.random() * 1.4;
    p.swirlAmp = 0.045 + Math.random() * 0.04;
    p.seed = Math.random();
  }

  update(input: ColdBreathUpdateInput): void {
    const dt = Math.max(0, input.dt);

    // Sync flashlight beam uniforms for subtle vapor illumination
    this.material.uniforms.uFlashPos.value.copy(input.flashPos);
    this.tmpFlashDir.subVectors(input.flashTargetPos, input.flashPos);
    if (this.tmpFlashDir.lengthSq() > 1e-5) {
      this.tmpFlashDir.normalize();
      this.material.uniforms.uFlashDir.value.copy(this.tmpFlashDir);
    }

    // Compute physiological exertion (movement, sprint, aiming, grabbed, low health)
    if (!input.dead) {
      const moveExert = input.isSprinting && input.movedSpeed > 0.2
        ? 0.55
        : input.movedSpeed > 0.1
        ? 0.22
        : 0;
      const aimExert = input.aiming ? 0.18 : 0;
      const grabExert = input.grabbed ? 0.65 : 0;
      const injuryExert = input.hp < 60 ? ((60 - Math.max(0, input.hp)) / 60) * 0.5 : 0;
      const exertion = Math.min(1, moveExert + aimExert + grabExert + injuryExert);

      if (this.exhaleRemaining > 0) {
        this.exhaleRemaining = Math.max(0, this.exhaleRemaining - dt);
        this.exhalePuffTimer -= dt;
        if (this.exhalePuffTimer <= 0) {
          this.spawnPuff(input, this.exhaleIntensity);
          this.exhalePuffTimer = 0.078 + Math.random() * 0.024;
        }
      } else {
        this.breathCooldown -= dt;
        if (this.breathCooldown <= 0) {
          // Trigger an organic exhale stream (~4-5 soft wispy puffs over ~0.32-0.40s)
          this.exhaleIntensity = 0.88 + exertion * 0.42;
          this.exhaleRemaining = THREE.MathUtils.lerp(0.40, 0.30, exertion);
          this.exhalePuffTimer = 0;

          // Natural resting cadence ~2.6-3.4s; faster when exerting, aiming, grabbed, or injured
          const baseInterval = THREE.MathUtils.lerp(3.0, 1.45, exertion);
          this.breathCooldown = baseInterval * (0.87 + Math.random() * 0.26);
        }
      }
    } else {
      this.exhaleRemaining = 0;
    }

    // Integrate live puffs and pack GPU attributes
    const drag = Math.exp(-dt * 1.95);
    let live = 0;

    for (let i = 0; i < MAX_PUFFS; i++) {
      const p = this.puffs[i];
      const i3 = i * 3;
      const i4 = i * 4;

      if (!p.active) {
        this.stateArray[i4 + 1] = 0;
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxLife) {
        p.active = false;
        this.stateArray[i4 + 1] = 0;
        continue;
      }

      live++;
      const t = p.age / p.maxLife;

      // Horizontal deceleration + gentle upward thermal buoyancy + subtle air curl
      p.vel.x *= drag;
      p.vel.z *= drag;
      p.vel.y = Math.min(0.34, p.vel.y + p.buoyancy * dt);

      const swirl = Math.sin(p.age * p.swirlFreq + p.swirlPhase) * p.swirlAmp;
      p.pos.x += (p.vel.x + swirl) * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += (p.vel.z + Math.cos(p.age * p.swirlFreq * 0.8 + p.swirlPhase) * p.swirlAmp * 0.7) * dt;

      p.rot += p.rotSpeed * dt;

      // Smooth expansion (fast initial billow, gentle late spread)
      const growCurve = Math.sqrt(t);
      const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, growCurve);

      // Quick soft fade-in (0..14%), smooth cubic fade-out (14%..100%)
      const fadeIn = Math.min(1, t / 0.14);
      const outT = Math.max(0, (t - 0.14) / 0.86);
      const fadeOut = (1 - outT) * (1 - outT) * (1 - outT * 0.25);
      const alpha = p.peakAlpha * fadeIn * fadeOut;

      this.posArray[i3] = p.pos.x;
      this.posArray[i3 + 1] = p.pos.y;
      this.posArray[i3 + 2] = p.pos.z;

      this.stateArray[i4] = scale;
      this.stateArray[i4 + 1] = alpha;
      this.stateArray[i4 + 2] = p.rot;
      this.stateArray[i4 + 3] = p.seed;
    }

    this.activeCount = live;
    this.posAttr.needsUpdate = true;
    this.stateAttr.needsUpdate = true;
  }
}
