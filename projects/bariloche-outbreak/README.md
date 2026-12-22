# Bariloche Outbreak

PS2-era fixed-camera 3D survival horror prototype set in **Hotel Nahuel Huapi** (San Carlos de Bariloche, Argentina) during a snowstorm outbreak.

## Rigged 3D Models
- **Protagonist — Gendarme Nacional (`src/playerRig.ts`):** Quaternius 65-bone `avatar.glb` styled in a weathered/blood-stained olive-green Argentine Gendarmería Nacional field jacket, 3D Argentine flag shoulder patch (`upperarm_l`), tactical utility belt, dark olive cargo trousers, and black military combat boots. Flashlight + volumetric cone on `hand_l`, 9mm pistol + laser sight + muzzle flash & defensive dagger on `hand_r`, driven by Quaternius UAL mocap clips (`player_anims.glb`).
- **Zombies (`src/zombieRig.ts`):**
  - **Alpine Hotel Staff (`staff`):** rigged `Business_Man` in torn bloody burgundy/gold bellhop uniform, gold chest plaque, crooked pillbox cap, and glowing pale-yellow eyes.
  - **Winter Ski Tourist (`guest`):** rigged `Adventurer` with 3D backpack in torn bloody teal/orange ski parka, knit pom-pom beanie + ski goggles, snow pants, winter boots, and glowing eyes.

## Controls
- `W/S` Move · `A/D` Turn · `Shift` Sprint
- `Right-Click` / `J` Aim · `Left-Click` / `Space` Fire · `R` Reload
- `Q` Shove / Dagger Counter · `E` Interact · `Tab` / `I` Attaché Case & Diary Files · `Esc` Pause

## Build & Run
```bash
npm install
npm run build
npm run dev
```
