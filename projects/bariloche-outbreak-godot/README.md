# Bariloche Outbreak — Godot 4 (Parallel Port)

Parallel Godot 4.3+ port of [`projects/bariloche-outbreak/`](../bariloche-outbreak/) (the live Three.js/TypeScript web game). The web version remains untouched and live.

## Structure

- `project.godot` — Godot 4.3 project (`GL Compatibility` renderer for desktop + optional Web export)
- `assets/` — Copied 3D models (`.glb`), PBR textures, Nano Banana art, audio, fonts, and UI icons
- `data/` — JSON exported directly from the TypeScript source (`hotel_data.json`, `inventory_data.json`, `i18n_data.json`)
- `tools/export_data.mjs` — Re-exports data from `projects/bariloche-outbreak/src/` whenever it changes
- `scripts/data_loader.gd` — Autoload singleton that loads the JSON data files
- `scenes/main.tscn` — Phase 1 bootstrap scene confirming all data loads cleanly

## Re-exporting Data

From the repository root:

```bash
node projects/bariloche-outbreak-godot/tools/export_data.mjs
```

## Opening Locally

1. Install **Godot 4.3 or newer** (standard build, not .NET).
2. Open `projects/bariloche-outbreak-godot/project.godot`.
3. Press **Play (F5)** to verify the Phase 0/1 bootstrap scene.

## Status

- [x] **Phase 0:** Export `hotelData.ts`, `inventory.ts`, `i18n.ts` to JSON
- [x] **Phase 1:** Project skeleton, assets copied, headless import verified
- [ ] **Phase 2:** Hotel Lobby vertical slice & fixed cameras
- [ ] **Phase 3:** Player rig & movement
- [ ] **Phase 4:** Zombies & animation retargeting
- [ ] **Phase 5:** Core gameplay, mate crafting, Pro Mode & UI
- [ ] **Phase 6:** Audio & shader polish
