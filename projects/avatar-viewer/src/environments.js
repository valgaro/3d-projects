import * as THREE from 'three';

function makeParticleTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.45, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createParticleField(count, spreadX, minY, maxY, spreadZ, size, color, inner, outer, additive = false) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = minY + Math.random() * (maxY - minY);
    positions[i * 3 + 2] = (Math.random() - 0.5) * spreadZ;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size,
    color,
    map: makeParticleTexture(inner, outer),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { phases, minY, maxY, spreadX, spreadZ };
  return points;
}

export function createEnvironmentManager(scene, lights, floor, pedRing) {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // ---- Snow Scene ----
  const snowGroup = new THREE.Group();
  snowGroup.visible = false;
  const snowFlakes = createParticleField(
    320, 5.5, 0.05, 4.2, 5.5, 0.085, '#ffffff',
    'rgba(255,255,255,1)', 'rgba(220,240,255,0.55)', false
  );
  snowGroup.add(snowFlakes);

  const snowFloor = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 48),
    new THREE.MeshStandardMaterial({
      color: '#dce9f7',
      roughness: 0.82,
      metalness: 0.04,
      transparent: true,
      opacity: 0.72,
    })
  );
  snowFloor.rotation.x = -Math.PI * 0.5;
  snowFloor.position.y = -0.002;
  snowFloor.receiveShadow = true;
  snowGroup.add(snowFloor);
  envGroup.add(snowGroup);

  // ---- Jungle Scene ----
  const jungleGroup = new THREE.Group();
  jungleGroup.visible = false;
  const fireflies = createParticleField(
    180, 4.8, 0.12, 3.2, 4.8, 0.095, '#d9f99d',
    'rgba(235,255,160,1)', 'rgba(132,204,22,0.45)', true
  );
  jungleGroup.add(fireflies);

  const mossFloor = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 48),
    new THREE.MeshStandardMaterial({
      color: '#1e3a24',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.76,
    })
  );
  mossFloor.rotation.x = -Math.PI * 0.5;
  mossFloor.position.y = -0.002;
  mossFloor.receiveShadow = true;
  jungleGroup.add(mossFloor);

  // Stylized tropical palm/fern silhouette ring in the background
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#164228',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const dist = 2.0 + (i % 3) * 0.25;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 5), leafMat);
    leaf.scale.set(1.0, 1.0, 0.18);
    leaf.position.set(Math.cos(a) * dist, 0.35 + (i % 2) * 0.12, Math.sin(a) * dist);
    leaf.rotation.y = -a + Math.PI * 0.5;
    leaf.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.35;
    jungleGroup.add(leaf);
  }
  envGroup.add(jungleGroup);

  // ---- Futuristic Scene ----
  const cyberGroup = new THREE.Group();
  cyberGroup.visible = false;

  const grid = new THREE.GridHelper(8, 24, '#22d3ee', '#4c1d95');
  grid.position.y = -0.002;
  if (Array.isArray(grid.material)) {
    grid.material.forEach((m) => { m.transparent = true; m.opacity = 0.52; });
  } else {
    grid.material.transparent = true;
    grid.material.opacity = 0.52;
  }
  cyberGroup.add(grid);

  const neonRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.60, 64),
    new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  neonRing.rotation.x = -Math.PI * 0.5;
  neonRing.position.y = 0.002;
  cyberGroup.add(neonRing);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 0.945, 64),
    new THREE.MeshBasicMaterial({
      color: '#e879f9',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );
  outerRing.rotation.x = -Math.PI * 0.5;
  outerRing.position.y = 0.002;
  cyberGroup.add(outerRing);

  const cyberSparks = createParticleField(
    220, 5.0, 0.05, 3.8, 5.0, 0.08, '#67e8f9',
    'rgba(103,232,249,1)', 'rgba(192,132,252,0.45)', true
  );
  cyberGroup.add(cyberSparks);
  envGroup.add(cyberGroup);

  let activeBg = 'studio';

  function applyLighting(isLightTheme) {
    if (activeBg === 'studio') {
      lights.hemi.color.set('#dce8ff');
      lights.hemi.groundColor.set('#3a3430');
      lights.hemi.intensity = 0.72;
      lights.key.color.set('#fff6ec');
      lights.key.intensity = 2.0;
      lights.fill.color.set('#b5d0ff');
      lights.fill.intensity = 0.85;
      lights.rim.color.set('#dbeafe');
      lights.rim.intensity = 1.1;
      floor.material.opacity = isLightTheme ? 0.16 : 0.34;
      pedRing.visible = true;
      pedRing.material.opacity = isLightTheme ? 0.22 : 0.15;
      scene.environmentIntensity = isLightTheme ? 0.72 : 0.58;
    } else if (activeBg === 'snow') {
      lights.hemi.color.set('#e0f2fe');
      lights.hemi.groundColor.set('#93c5fd');
      lights.hemi.intensity = 0.95;
      lights.key.color.set('#f0f9ff');
      lights.key.intensity = 1.95;
      lights.fill.color.set('#bae6fd');
      lights.fill.intensity = 0.95;
      lights.rim.color.set('#ffffff');
      lights.rim.intensity = 1.35;
      floor.material.opacity = 0.22;
      pedRing.visible = false;
      scene.environmentIntensity = 0.72;
    } else if (activeBg === 'jungle') {
      lights.hemi.color.set('#fef08a');
      lights.hemi.groundColor.set('#14532d');
      lights.hemi.intensity = 0.8;
      lights.key.color.set('#ffefc2');
      lights.key.intensity = 2.15;
      lights.fill.color.set('#86efac');
      lights.fill.intensity = 0.7;
      lights.rim.color.set('#bef264');
      lights.rim.intensity = 1.15;
      floor.material.opacity = 0.32;
      pedRing.visible = false;
      scene.environmentIntensity = 0.55;
    } else if (activeBg === 'futuristic') {
      lights.hemi.color.set('#67e8f9');
      lights.hemi.groundColor.set('#3b0764');
      lights.hemi.intensity = 0.75;
      lights.key.color.set('#e0f2fe');
      lights.key.intensity = 1.85;
      lights.fill.color.set('#f0abfc');
      lights.fill.intensity = 1.15;
      lights.rim.color.set('#22d3ee');
      lights.rim.intensity = 1.85;
      floor.material.opacity = 0.35;
      pedRing.visible = false;
      scene.environmentIntensity = 0.5;
    }
  }

  function setBackground(name, isLightTheme) {
    activeBg = name;
    snowGroup.visible = name === 'snow';
    jungleGroup.visible = name === 'jungle';
    cyberGroup.visible = name === 'futuristic';
    document.documentElement.dataset.bg = name;
    applyLighting(isLightTheme);
  }

  function update(dt, t) {
    if (activeBg === 'snow') {
      const pos = snowFlakes.geometry.attributes.position;
      const { phases, minY, maxY } = snowFlakes.userData;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * (0.48 + (i % 5) * 0.08);
        let x = pos.getX(i) + Math.sin(t * 1.1 + phases[i]) * dt * 0.16;
        if (y < minY) y = maxY;
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    } else if (activeBg === 'jungle') {
      const pos = fireflies.geometry.attributes.position;
      const { phases } = fireflies.userData;
      for (let i = 0; i < pos.count; i++) {
        const p = phases[i];
        pos.setY(i, pos.getY(i) + Math.sin(t * 1.6 + p) * dt * 0.12);
        pos.setX(i, pos.getX(i) + Math.cos(t * 0.9 + p) * dt * 0.10);
      }
      pos.needsUpdate = true;
    } else if (activeBg === 'futuristic') {
      const pos = cyberSparks.geometry.attributes.position;
      const { minY, maxY } = cyberSparks.userData;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.42 + (i % 4) * 0.1);
        if (y > maxY) y = minY;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      neonRing.rotation.z = t * 0.4;
      outerRing.rotation.z = -t * 0.25;
      neonRing.scale.setScalar(1.0 + Math.sin(t * 2.5) * 0.025);
    }
  }

  return { setBackground, applyLighting, update };
}
