# 3D Projects (`valgaro/3d-projects`)

Interactive 3D web projects built with Three.js, rigged Quaternius CC0 characters, and real skeletal animations.

Live deployment: **https://valgaro-3d-playground.cloud.run**

## Subprojects

| Subproject | Path | Live Route | Description |
|---|---|---|---|
| **3D Avatar Viewer** | [`projects/avatar-viewer/`](./projects/avatar-viewer/) | `/` and `/pillowfort/` | Interactive cartoon 3D avatar (65-bone Quaternius UBC rig), live color/skin customization, 4 environments (Studio, Snow, Jungle, Futuristic), real UAL mocap animations with ballistic gravity jump, plus Pillowfort reference renders. |
| **Bariloche Outbreak** | [`projects/bariloche-outbreak/`](./projects/bariloche-outbreak/) | `/game/` | PS2-style 3D survival horror game set in Hotel Nahuel Huapi (Bariloche, Argentina). Features the rigged Quaternius **Gendarme Nacional** protagonist (olive bloody jacket, Argentine flag shoulder patch, flashlight & 9mm pistol) and rigged **Alpine Hotel Staff** & **Winter Ski Tourist** zombies. |

## Quick Start (Full Monorepo)

```bash
npm install
npm run build
npm start
# Open http://localhost:8080/       -> 3D Avatar Viewer
# Open http://localhost:8080/game/  -> Bariloche Outbreak Prototype
```

## Running Each Subproject Independently

### 1. 3D Avatar Viewer
```bash
cd projects/avatar-viewer
npm install
npm run dev
```

### 2. Bariloche Outbreak
```bash
cd projects/bariloche-outbreak
npm install
npm run build
npm run dev
```

## Asset Credits
- 3D characters & skeletal animations: [Quaternius](https://quaternius.com) Universal Base Character, Ultimate Modular Men, and Universal Animation Library (**CC0**).
- Hotel environment, audio & UI assets for *Bariloche Outbreak*: see [`projects/bariloche-outbreak/LICENSES.txt`](./projects/bariloche-outbreak/LICENSES.txt).
