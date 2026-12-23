export type ScreenState = 'title' | 'playing' | 'inventory' | 'note' | 'paused' | 'gameover' | 'victory';

export type RoomId = 'lobby' | 'west_corridor' | 'dining_hall' | 'east_gallery' | 'study';

export type ItemType =
  | 'pistol'
  | 'ammo_9mm'
  | 'dagger'
  | 'first_aid'
  | 'yerba'
  | 'mate'
  | 'termo'
  | 'termo_hot'
  | 'kettle'
  | 'kettle_hot'
  | 'mate_yerba'
  | 'mate_ready'
  | 'study_key'
  | 'master_key';

export interface ItemDef {
  type: ItemType;
  name: string;
  shortLabel: string;
  code: string;
  w: number;
  h: number;
  maxStack: number;
  description: string;
  usable: boolean;
  discardable: boolean;
  accentColor: string;
}

export interface InventoryItem {
  id: string;
  type: ItemType;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
  qty: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraAngleDef {
  id: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
  /** World-space XZ trigger bounds [minX, maxX, minZ, maxZ] */
  zone: [number, number, number, number];
}

export interface DoorDef {
  id: string;
  room: RoomId;
  pos: [number, number, number];
  rotY: number;
  targetRoom: RoomId | 'exit';
  targetSpawn: [number, number, number];
  targetYaw: number;
  label: string;
  requiredKey?: ItemType;
  lockedMessage?: string;
}

export interface PickupDef {
  id: string;
  room: RoomId;
  itemType: ItemType;
  qty: number;
  pos: [number, number, number];
  label: string;
}

export interface DiaryPageDef {
  id: string;
  pageNumber: number;
  room: RoomId;
  pos: [number, number, number];
  rotY?: number;
  title: string;
  author: string;
  dateLine: string;
  body: string[];
  pickupComment: string;
}

export interface EnvInteractableDef {
  id: string;
  room: RoomId;
  pos: [number, number, number];
  radius: number;
  prompt: string;
  comments: string[];
}

export interface EnemySpawnDef {
  id: string;
  room: RoomId;
  variant: 'guest' | 'staff';
  pos: [number, number, number];
  yaw: number;
  maxHp: number;
}

export interface PropPlacement {
  name: string;
  pos: [number, number, number];
  rotY?: number;
  scale?: number;
  /** Optional AABB collider half-extents [hx, hy, hz] centered at pos */
  collider?: [number, number, number];
}

export type FloorSurface = 'hard' | 'carpet';

export interface FloorSurfaceZone {
  id: string;
  room: RoomId;
  surface: FloorSurface;
  center: [number, number];
  size: [number, number];
  rotY?: number;
}

export interface RoomDef {
  id: RoomId;
  title: string;
  center: [number, number, number];
  size: [number, number, number]; // width (X), height (Y), depth (Z)
  floorTex: 'carpet' | 'stone';
  cameras: CameraAngleDef[];
  props: PropPlacement[];
  sconces: Array<{ pos: [number, number, number]; rotY: number }>;
}

export interface CheckpointSnapshot {
  schemaVersion: number;
  room: RoomId;
  playerPos: Vec3Tuple;
  playerYaw: number;
  hp: number;
  magAmmo: number;
  inventory: InventoryItem[];
  collectedPickups: string[];
  collectedDiaries?: string[];
  unlockedDoors: string[];
  deadEnemies: string[];
  kills: number;
  score: number;
}

export interface GameHandle {
  state: {
    screen: ScreenState;
    score: number;
    lives: number;
    hp: number;
    room: RoomId;
    floorSurface: FloorSurface;
    magAmmo: number;
    reserveAmmo: number;
    aiming: boolean;
    grabbed: boolean;
    hasMasterKey: boolean;
    diariesCollected: number;
    totalDiaries: number;
    player: { x: number; y: number; z: number; yaw: number };
    zombiesAlive: number;
    aimFocus?: number;
    focusReady?: boolean;
    quickTurning?: boolean;
    activeCameraId?: string;
    lastHitCrit?: boolean;
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  toggleInventory(): void;
  teleportToRoom(room: RoomId): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
