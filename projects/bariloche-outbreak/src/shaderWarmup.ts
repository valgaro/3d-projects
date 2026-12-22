import * as THREE from 'three';

export interface WarmupOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  deferredObjects?: THREE.Object3D[];
  textures?: THREE.Texture[];
}

function buildAlpineEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090c14);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    look: [number, number, number],
    color: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    geometries.push(geo);
    materials.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(look[0], look[1], look[2]);
    envScene.add(m);
  };

  // Cold moonlit Patagonian blizzard windows (cyan-blue specular highlights on wet stone & glass)
  addPanel(7, 4.5, [-8, 2.5, 6], [0, 0, 0], 0x3b6ea5);
  addPanel(6, 4.0, [8, 3.0, 7], [0, 0, 0], 0x2d588a);
  // Warm amber hearth & brass wall sconce bounce pools
  addPanel(5, 3.5, [-9, 1.2, -3], [0, 0, 0], 0x9c4a18);
  addPanel(4, 2.8, [6, 2.2, -7], [0, 0, 0], 0x6b3b18);
  // Subtle overhead timber bounce & deep shadowed floor
  addPanel(14, 14, [0, 9, 0], [0, 0, 0], 0x161c28);
  addPanel(14, 14, [0, -7, 0], [0, 0, 0], 0x0b0908);

  const rt = pmrem.fromScene(envScene, 0.045);
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  pmrem.dispose();
  return rt.texture;
}

export async function warmupShaders({
  renderer,
  scene,
  camera,
  deferredObjects = [],
  textures = [],
}: WarmupOptions): Promise<void> {
  // Refine Resident Evil horror rendering pipeline: crisp PCF shadows & balanced ACES Filmic exposure
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  if (renderer.shadowMap.enabled) {
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.needsUpdate = true;
  }

  // Bake subtle Patagonian midnight/hearth PMREM reflection probe once so brass, wet stone & glass glisten
  if (!scene.environment) {
    scene.environment = buildAlpineEnvironmentMap(renderer);
    scene.environmentIntensity = 0.36;
  }

  // Crisp anisotropic filtering on tiled room floors & timber walls at grazing fixed-camera angles
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const tex of textures) {
    if (tex.wrapS === THREE.RepeatWrapping || tex.wrapT === THREE.RepeatWrapping) {
      tex.anisotropy = Math.max(tex.anisotropy, maxAniso);
    }
  }

  const savedState: Array<{
    obj: THREE.Object3D;
    visible: boolean;
    frustumCulled: boolean;
  }> = [];

  const liveVisibleLights = new Set<THREE.Light>();
  scene.traverseVisible((obj) => {
    if (obj instanceof THREE.Light) liveVisibleLights.add(obj);
  });

  const stagingGroup = new THREE.Group();
  stagingGroup.name = '_ShaderWarmupStaging';
  for (const obj of deferredObjects) {
    if (!obj.parent) stagingGroup.add(obj);
  }
  if (stagingGroup.children.length > 0) scene.add(stagingGroup);

  try {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        if (obj.visible && !liveVisibleLights.has(obj)) {
          savedState.push({
            obj,
            visible: obj.visible,
            frustumCulled: obj.frustumCulled,
          });
          obj.visible = false;
        }
        return;
      }
      if (obj instanceof THREE.Camera) return;
      if (!obj.visible || obj.frustumCulled) {
        savedState.push({
          obj,
          visible: obj.visible,
          frustumCulled: obj.frustumCulled,
        });
        obj.visible = true;
        obj.frustumCulled = false;
      }
    });

    for (const tex of textures) renderer.initTexture(tex);
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  } finally {
    for (const entry of savedState) {
      entry.obj.visible = entry.visible;
      entry.obj.frustumCulled = entry.frustumCulled;
    }
    if (stagingGroup.parent) {
      for (const child of [...stagingGroup.children]) stagingGroup.remove(child);
      scene.remove(stagingGroup);
    }
  }
}
