import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const srcDir = path.join(repoRoot, 'projects/bariloche-outbreak/src');
const outDir = path.join(repoRoot, 'projects/bariloche-outbreak-godot/data');

fs.mkdirSync(outDir, { recursive: true });

function loadTsModule(entryFile) {
  const result = esbuild.buildSync({
    entryPoints: [path.join(srcDir, entryFile)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', code);
  fn(
    () => {
      throw new Error(`Unexpected runtime require while exporting ${entryFile}`);
    },
    mod,
    mod.exports,
  );
  return mod.exports;
}

function writeJson(filename, data) {
  const target = path.join(outDir, filename);
  fs.writeFileSync(target, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${path.relative(repoRoot, target)} (${fs.statSync(target).size} bytes)`);
}

// 1. Hotel layout, cameras, doors, pickups, enemies, diaries, interactables
const hotelData = loadTsModule('hotelData.ts');
writeJson('hotel_data.json', {
  rooms: hotelData.ROOMS,
  floorZones: hotelData.FLOOR_ZONES,
  lobbyFireplacePos: hotelData.LOBBY_FIREPLACE_POS,
  lobbyRadioPos: hotelData.LOBBY_RADIO_POS,
  doors: hotelData.DOORS,
  pickups: hotelData.PICKUPS,
  enemySpawns: hotelData.ENEMY_SPAWNS,
  diaryPages: hotelData.DIARY_PAGES,
  envInteractables: hotelData.ENV_INTERACTABLES,
});

// 2. Inventory grid, item catalog, and mate crafting metadata
const inventory = loadTsModule('inventory.ts');
writeJson('inventory_data.json', {
  gridCols: inventory.GRID_COLS,
  gridRows: inventory.GRID_ROWS,
  maxThermosWater: inventory.MAX_THERMOS_WATER,
  items: inventory.ITEM_CATALOG,
});

// 3. EN / ES-AR localization tables
const i18n = loadTsModule('i18n.ts');
writeJson('i18n_data.json', {
  ui: {
    en: i18n.getUI('en'),
    es: i18n.getUI('es'),
  },
  roomTitles: i18n.ROOM_TITLES,
  itemCodes: i18n.ITEM_CODE,
  itemText: i18n.ITEM_TEXT,
  doorTextEs: i18n.DOOR_TEXT_ES,
  pickupLabelsEs: i18n.PICKUP_LABELS_ES,
  diaryTextEs: i18n.DIARY_TEXT_ES,
  envTextEs: i18n.ENV_TEXT_ES,
});
