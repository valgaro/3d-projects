# Bariloche Outbreak — Godot 4 (Parallel Port)

Parallel Godot 4.3+ port of [`projects/bariloche-outbreak/`](../bariloche-outbreak/) (the live Three.js/TypeScript web game). The web version remains untouched and live.

## Structure

- `project.godot` — Godot 4.3 project (`GL Compatibility` renderer for desktop + optional Web export)
- `assets/` — 3D models (`.glb`), PBR textures, Nano Banana art, audio, fonts, and UI icons
- `data/` — JSON exported directly from the TypeScript source (`hotel_data.json`, `inventory_data.json`, `i18n_data.json`)
- `tools/export_data.mjs` — Re-exports data from `projects/bariloche-outbreak/src/` whenever it changes
- `shaders/window_blizzard.gdshader` — Parallax + Fresnel storm window shader with drifting snow
- `scripts/`
  - `data_loader.gd` — Autoload singleton loading the JSON data files
  - `hotel_builder.gd` — Builds all 5 rooms, PBR surfaces, colliders, props, windows, signs, fireplaces, grounded pickups (reusing desk `MateSet`/`ThermosFlask`)
  - `camera_director.gd` — Fixed RE-style `Camera3D` switching per room zone
  - `player_controller.gd` — Gendarme Nacional rig (`gendarme.glb`), flashlight, muzzle flash, cold breath particles, movement, death-pose freeze
  - `zombie_controller.gd` — Staff/tourist zombies with native GLB animations, crossfades, stagger, knockback, blood pool, clamped death pose
  - `inventory_system.gd` — 6×4 attaché case + manual mate/termo/kettle crafting chain
  - `audio_manager.gd` — AM-filtered looping radio track (`restart` on New Game, no synth fallback), ambience, WAV SFX pool
  - `ui_manager.gd` — Title screen, HUD, Attaché Case, Diary viewer, Pause, Game Over, Victory, Pro Mode, EN / ES-AR
  - `game_manager.gd` — Full game loop, combat, doors, diaries, fireplace boiling, checkpoints

## Opening Locally

1. Install **Godot 4.3 or newer** (standard build, not .NET).
2. Open `projects/bariloche-outbreak-godot/project.godot`.
3. Press **Play (F5)**.

## Controls

- `W`/`S` or `Up`/`Down`: Walk forward / backward (`Shift` Sprint)
- `A`/`D` or `Left`/`Right`: Turn left / right (classic tank controls)
- `F` or `S`/`Down` + `Shift` tap: 180° Quick-Turn
- `J` or Right-Click (hold): Aim (feet planted, gentle auto-aim lock)
- `Space` or Left-Click: Fire pistol (or Break Free when grabbed)
- `Q`: Shove zombie (or Break Free when grabbed)
- `R`: Reload
- `E`: Interact (pickups, doors, notes, boil kettle at lit fireplace, Break Free when grabbed)
- `Tab` / `I`: Attaché Case (Use / Combine / Discard)
- `Esc` / `P`: Pause / Close menu

## Status

- [x] **Phase 0:** Export `hotelData.ts`, `inventory.ts`, `i18n.ts` to JSON
- [x] **Phase 1:** Project skeleton, assets copied, headless import verified
- [x] **Phase 2:** Hotel world (5 rooms), PBR materials, storm window shader, fixed cameras
- [x] **Phase 3:** Player rig (`gendarme.glb`) & movement, flashlight, cold breath
- [x] **Phase 4:** Zombies, native animations, combat, blood pool, death-pose freeze
- [x] **Phase 5:** Inventory, manual mate crafting, Pro Mode, EN/ES-AR UI, checkpoints
- [x] **Phase 6:** AM-radio looping audio manager & headless smoke verification
