# Avatar model spec (for re-import / regeneration)

Source: Quaternius "Universal Base Character" + "Universal Animation Library" (CC0), exported from Blender (glTF I/O 5.1). Files: `avatar.glb`, `animations.glb` (21 clips), `animations_extra.glb` (10 clips). Download: https://valgaro-3d-playground.cloud.run/models/<file>

## Units / orientation
- glTF 2.0, meters, Y-up, right-handed. Scene scale 1 (no scale on nodes).
- Height: ~1.84 m (top of hair y≈1.84, eyes/head ≈1.70). Feet soles at y=0 (origin at floor between feet).
- Facing: +Z (glTF-standard forward). In three.js the camera sits at +Z looking at the model's front.
- The Blender Z-up conversion lives in bone `root` (rotation quat [-0.7071,0,0,0.7071]). Do NOT apply extra rotations to the Armature.
- If it imports facing the wrong way, rotate the parent 180° around Y.

## Skeleton (1 skin "Armature", 65 joints, UE-mannequin-like names, lowercase, `_l`/`_r`)
Hierarchy: root > pelvis > spine_01 > spine_02 > spine_03 > (neck_01 > Head) | (clavicle_l > upperarm_l > lowerarm_l > hand_l) | (clavicle_r > upperarm_r > lowerarm_r > hand_r)
pelvis > thigh_l > calf_l > foot_l > ball_l > ball_leaf_l (same for _r)

**Hand attachment bones**
- Left hand (flashlight): `hand_l`
- Right hand (pistol): `hand_r`
- Fingers per hand: `thumb_01..03`, `index_01..03`, `middle_01..03`, `ring_01..03`, `pinky_01..03` + `*_04_leaf_*` end bones (suffix `_l`/`_r`).
- Bone local axis: the bone's +Y runs along the arm toward the fingers (child offset ≈ 0.24 on Y for the hand's finger bases). Attach props as a child of `hand_r`/`hand_l`, then tune the offset/rotation per prop (the local rotation is not mirrored-identical between L/R; adjust each side).
- Note: some importers (three.js GLTFLoader) strip dots only; here names have no dots, so names are unchanged.

## Meshes (all skinned to the single skeleton)
Eyebrows, Eyes, Hair_Beard, Hair_SimpleParted, Male_Peasant_Arms (sleeves + skin: 2 primitives), Male_Peasant_Body (shirt), Male_Peasant_Feet (shoes), Male_Peasant_Legs (pants), SuperHero_Male (skin body/head).
Materials: MI_Hair_1 (eyebrows), MI_Eyes, MI_Hair_1.002 (beard), MI_Hair_1.001 (hair), MI_Peasant (clothes), MI_Regular_Male, MI_Superhero_Male (skin). Textures are embedded.
App look: skin `#bd8763`, hair/beard/brows `#1f1713`, red crew-neck t-shirt, no headset, no ponytail.

## Animation clips (all share the skeleton, 195 channels each, no retargeting needed)
Root/pelvis horizontal translation is baked into clips; the app strips X/Z translation on pelvis/root tracks to play in place (do the same for in-place gameplay or use it as root motion).

`animations.glb`: Idle_Loop (2.5s), Walk_Loop (1.33), Jog_Fwd_Loop (0.92), Sprint_Loop (0.67), Jump_Start (1.33), Jump_Loop (2.5), Jump_Land (1.25), Roll (1.46), Dance_Loop (1.0), Death01 (2.38), Spell_Simple_Shoot (0.5), Slide_Start (0.83), Slide_Loop (2.0), Sword_Regular_A (0.42), Yes (2.5), Sword_Dash (1.54), Shield_Dash (1.08), Idle_FoldArms_Loop (2.5), OverhandThrow (1.33), Swim_Loop (1.33), Swim_Idle (3.33)

`animations_extra.glb`: Dance_Loop, Idle_Loop, Interact (2.0), Jump_Land, Jump_Loop, Jump_Start, Spell_Simple_Enter (0.53), Spell_Simple_Exit (0.43), Spell_Simple_Idle_Loop (2.1), Walk_Loop

### Mapping to your requested actions
| Need | Clip | Notes |
|---|---|---|
| idle | `Idle_Loop` | loop |
| walk | `Walk_Loop` | loop; also `Jog_Fwd_Loop`, `Sprint_Loop` |
| aim | `Spell_Simple_Idle_Loop` (animations_extra) | one/two-arm raised pose, loop; enter/exit via `Spell_Simple_Enter` / `Spell_Simple_Exit` |
| shoot | `Spell_Simple_Shoot` (animations) | 0.5 s one-shot, arm thrust |
| jump | `Jump_Start` → `Jump_Loop` → `Jump_Land` | |
| die | `Death01` | |
There is NO dedicated pistol aim/shoot/reload clip in this library. For a pistol, either use the Spell clips above, or layer a procedural upper-body override (rotate `upperarm_r`/`lowerarm_r`/`spine_03` toward the aim target and add a small recoil on `shoot`).

## three.js usage
```js
const gltf = await new GLTFLoader().loadAsync('avatar.glb');
const anims = await new GLTFLoader().loadAsync('animations.glb');
const mixer = new THREE.AnimationMixer(gltf.scene);
mixer.clipAction(THREE.AnimationClip.findByName(anims.animations,'Idle_Loop')).play();
const handR = gltf.scene.getObjectByName('hand_r');
handR.add(pistolMesh);   // tune pistolMesh.position / rotation
```
Mixer binds by bone name, so keep the names `hand_l`, `hand_r`, etc.
For Unity/Unreal/Godot: import as Humanoid/generic; the rig is UE-mannequin-like but not identical to the UE4/5 skeleton (no twist/IK bones). Retarget if needed.
