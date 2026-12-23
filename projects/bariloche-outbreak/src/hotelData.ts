import type {
  DiaryPageDef,
  DoorDef,
  EnemySpawnDef,
  EnvInteractableDef,
  FloorSurfaceZone,
  PickupDef,
  RoomDef,
  RoomId,
} from './types';

/**
 * 5 interconnected Bariloche mountain hotel rooms laid out on a spacious grid
 * so each room has isolated acoustics, fixed cameras, and zero wall overlap:
 *   lobby:         center (0, 0, 0)     size 14 x 4.4 x 12
 *   west_corridor: center (-22, 0, 0)   size 14 x 4.2 x 6.5
 *   dining_hall:   center (-22, 0, -20) size 13 x 4.4 x 12
 *   east_gallery:  center (22, 0, 0)    size 14 x 4.2 x 7.5
 *   study:         center (22, 0, -20)  size 11 x 4.2 x 10
 */
export const ROOMS: Record<RoomId, RoomDef> = {
  lobby: {
    id: 'lobby',
    title: 'Grand Reception Lobby',
    center: [0, 0, 0],
    size: [14, 4.4, 12],
    floorTex: 'stone',
    cameras: [
      {
        id: 'lobby_main',
        pos: [4.6, 3.55, 5.1],
        lookAt: [-1.2, 1.05, -2.0],
        fov: 54,
        zone: [-7, 1.8, -0.5, 6.2],
      },
      {
        id: 'lobby_desk',
        pos: [5.45, 3.25, -0.2],
        lookAt: [-0.85, 1.05, -3.75],
        fov: 56,
        zone: [-7, 7, -6.2, -0.5],
      },
      {
        id: 'lobby_south',
        pos: [0.25, 3.45, -1.6],
        lookAt: [0.0, 1.0, 5.4],
        fov: 56,
        zone: [-3.8, 2.2, 2.4, 6.2],
      },
      {
        id: 'lobby_east',
        pos: [-4.45, 3.4, 4.2],
        lookAt: [5.2, 1.05, -0.6],
        fov: 54,
        zone: [1.8, 7, -0.5, 6.2],
      },
    ],
    props: [
      // Reception desk against north wall
      { name: 'ReceptionDesk', pos: [0, 0, -3.7], rotY: 0, collider: [2.2, 0.6, 0.65] },
      // Grand stone fireplace on north-west wall
      { name: 'Fireplace', pos: [-5.6, 0, -2.5], rotY: Math.PI / 2, collider: [0.65, 1.5, 1.65] },
      // Timber & stone alpine columns tucked cleanly against perimeter corners (zero camera occlusion)
      { name: 'Pillar', pos: [-6.1, 0, 3.6], collider: [0.36, 2.2, 0.36] },
      { name: 'Pillar', pos: [6.1, 0, -2.4], collider: [0.36, 2.2, 0.36] },
      // Side table near east entrance
      { name: 'SideTable', pos: [4.8, 0, -4.4], rotY: 0, collider: [0.58, 0.5, 0.36] },
      { name: 'WoodenChair', pos: [-4.2, 0, -1.0], rotY: 0.6, collider: [0.3, 0.5, 0.3] },
    ],
    sconces: [
      { pos: [0, 2.5, -5.85], rotY: 0 },
      { pos: [-6.85, 2.4, 2.4], rotY: Math.PI / 2 },
      { pos: [6.85, 2.4, 2.4], rotY: -Math.PI / 2 },
    ],
  },

  west_corridor: {
    id: 'west_corridor',
    title: 'West Timber Corridor',
    center: [-22, 0, 0],
    size: [14, 4.2, 6.4],
    floorTex: 'carpet',
    cameras: [
      {
        id: 'west_east_end',
        pos: [-15.75, 3.15, 2.35],
        lookAt: [-24.0, 1.05, -0.8],
        fov: 56,
        zone: [-23.4, -14.5, -3.5, 3.5],
      },
      {
        id: 'west_far_end',
        pos: [-28.25, 3.15, -2.25],
        lookAt: [-19.4, 1.05, 0.2],
        fov: 56,
        zone: [-29.5, -23.4, -3.5, 3.5],
      },
    ],
    props: [
      { name: 'SideTable', pos: [-20.5, 0, -2.4], rotY: 0, collider: [0.58, 0.5, 0.36] },
      { name: 'SideTable', pos: [-25.5, 0, 2.4], rotY: Math.PI, collider: [0.58, 0.5, 0.36] },
      // Structural pilasters seated flush against corridor walls so foreground camera sightlines stay 100% clear
      { name: 'Pillar', pos: [-22.6, 0, 2.95], collider: [0.34, 2.1, 0.28] },
      { name: 'Pillar', pos: [-24.6, 0, -2.95], collider: [0.34, 2.1, 0.28] },
    ],
    sconces: [
      { pos: [-18.5, 2.35, -3.05], rotY: 0 },
      { pos: [-25.5, 2.35, -3.05], rotY: 0 },
    ],
  },

  dining_hall: {
    id: 'dining_hall',
    title: 'Patagonian Dining Hall',
    center: [-22, 0, -20],
    size: [13, 4.4, 12],
    floorTex: 'carpet',
    cameras: [
      {
        id: 'dining_entry',
        pos: [-16.25, 3.5, -15.0],
        lookAt: [-22.6, 1.0, -22.4],
        fov: 56,
        zone: [-29, -15, -26.5, -17.0],
      },
      {
        id: 'dining_north',
        pos: [-27.5, 3.45, -24.85],
        lookAt: [-21.4, 0.95, -16.8],
        fov: 56,
        zone: [-29, -15, -17.0, -13.5],
      },
    ],
    props: [
      { name: 'BanquetTable', pos: [-23.8, 0, -20.2], rotY: Math.PI / 2, collider: [0.72, 0.5, 1.85] },
      { name: 'BanquetTable', pos: [-19.4, 0, -21.8], rotY: Math.PI / 2, collider: [0.72, 0.5, 1.85] },
      { name: 'WoodenChair', pos: [-22.6, 0, -19.5], rotY: -1.4, collider: [0.28, 0.5, 0.28] },
      { name: 'WoodenChair', pos: [-25.0, 0, -21.2], rotY: 1.5, collider: [0.28, 0.5, 0.28] },
      { name: 'Fireplace', pos: [-22.0, 0, -25.1], rotY: 0, collider: [1.65, 1.5, 0.65] },
      { name: 'SideTable', pos: [-27.2, 0, -17.0], rotY: Math.PI / 2, collider: [0.36, 0.5, 0.58] },
    ],
    sconces: [
      { pos: [-28.35, 2.4, -20.0], rotY: Math.PI / 2 },
      { pos: [-15.65, 2.4, -20.0], rotY: -Math.PI / 2 },
    ],
  },

  east_gallery: {
    id: 'east_gallery',
    title: 'East Stairway Gallery',
    center: [22, 0, 0],
    size: [14, 4.2, 7.2],
    floorTex: 'carpet',
    cameras: [
      {
        id: 'east_west_end',
        pos: [16.0, 3.25, 2.75],
        lookAt: [24.2, 1.05, -1.05],
        fov: 56,
        zone: [14.5, 22.0, -4.0, 4.0],
      },
      {
        id: 'east_far_end',
        pos: [28.1, 3.25, 2.65],
        lookAt: [19.4, 1.05, -0.25],
        fov: 56,
        zone: [22.0, 29.5, -4.0, 4.0],
      },
    ],
    props: [
      // Flush architectural pilasters along north wall (frames Founders' Portrait & Study door with zero occlusion)
      { name: 'Pillar', pos: [19.8, 0, -3.28], collider: [0.34, 2.1, 0.28] },
      { name: 'Pillar', pos: [24.4, 0, -3.28], collider: [0.34, 2.1, 0.28] },
      { name: 'SideTable', pos: [22.0, 0, 2.7], rotY: Math.PI, collider: [0.58, 0.5, 0.36] },
      { name: 'WoodenChair', pos: [26.8, 0, 2.2], rotY: -2.4, collider: [0.28, 0.5, 0.28] },
    ],
    sconces: [
      { pos: [18.5, 2.35, -3.45], rotY: 0 },
      { pos: [25.5, 2.35, -3.45], rotY: 0 },
    ],
  },

  study: {
    id: 'study',
    title: 'Manager’s Study',
    center: [22, 0, -20],
    size: [11, 4.2, 10],
    floorTex: 'stone',
    cameras: [
      {
        id: 'study_main',
        pos: [17.25, 3.35, -15.8],
        lookAt: [22.8, 1.05, -21.8],
        fov: 56,
        zone: [16, 28, -26, -18.0],
      },
      {
        id: 'study_north',
        pos: [22.2, 3.4, -24.15],
        lookAt: [22.0, 1.0, -15.4],
        fov: 56,
        zone: [16, 28, -18.0, -14],
      },
    ],
    props: [
      { name: 'StudyDesk', pos: [23.2, 0, -22.2], rotY: 0, collider: [1.15, 0.5, 0.58] },
      { name: 'WoodenChair', pos: [23.2, 0, -23.4], rotY: 0, collider: [0.28, 0.5, 0.28] },
      { name: 'Fireplace', pos: [26.7, 0, -19.8], rotY: -Math.PI / 2, collider: [0.65, 1.5, 1.65] },
      { name: 'SideTable', pos: [17.6, 0, -23.6], rotY: 0.4, collider: [0.58, 0.5, 0.36] },
    ],
    sconces: [
      { pos: [22.0, 2.35, -24.85], rotY: 0 },
      { pos: [16.65, 2.35, -20.0], rotY: Math.PI / 2 },
    ],
  },
};

/**
 * Overlaid floor surface zones (e.g., woven Patagonian rugs on stone flagstones).
 * Shared by world geometry placement and footstep surface detection.
 */
export const FLOOR_ZONES: FloorSurfaceZone[] = [
  {
    id: 'lobby_center_rug',
    room: 'lobby',
    surface: 'carpet',
    center: [0.1, 0.25],
    size: [4.4, 3.3],
    rotY: 0,
  },
  {
    id: 'lobby_hearth_rug',
    room: 'lobby',
    surface: 'carpet',
    center: [-3.9, -2.4],
    size: [2.4, 2.8],
    rotY: 0.06,
  },
];

/** World-space position of the lit fire inside the Grand Reception Lobby hearth. */
export const LOBBY_FIREPLACE_POS: [number, number, number] = [-5.52, 0.42, -2.5];

/** World-space position of the vintage tabletop radio on the reception desk (beside the mate & thermos). */
export const LOBBY_RADIO_POS: [number, number, number] = [-1.48, 1.15, -3.64];

export const DOORS: DoorDef[] = [
  // Lobby -> Main Exit (South wall)
  {
    id: 'door_main_exit',
    room: 'lobby',
    pos: [0, 0, 5.88],
    rotY: 0,
    targetRoom: 'exit',
    targetSpawn: [0, 0, 4.2],
    targetYaw: Math.PI,
    label: 'Grand Exit Doors',
    requiredKey: 'master_key',
    lockedMessage: 'Locked with a heavy brass padlock. Requires the Courtyard Master Key.',
  },
  // Lobby <-> West Corridor
  {
    id: 'door_lobby_to_west',
    room: 'lobby',
    pos: [-6.88, 0, 0.2],
    rotY: Math.PI / 2,
    targetRoom: 'west_corridor',
    targetSpawn: [-16.3, 0, 0.2],
    targetYaw: -Math.PI / 2,
    label: 'West Timber Corridor',
  },
  {
    id: 'door_west_to_lobby',
    room: 'west_corridor',
    pos: [-15.12, 0, 0.2],
    rotY: -Math.PI / 2,
    targetRoom: 'lobby',
    targetSpawn: [-5.4, 0, 0.2],
    targetYaw: Math.PI / 2,
    label: 'Grand Reception Lobby',
  },
  // West Corridor <-> Dining Hall
  {
    id: 'door_west_to_dining',
    room: 'west_corridor',
    pos: [-26.2, 0, -3.08],
    rotY: 0,
    targetRoom: 'dining_hall',
    targetSpawn: [-22.0, 0, -15.3],
    targetYaw: Math.PI,
    label: 'Patagonian Dining Hall',
  },
  {
    id: 'door_dining_to_west',
    room: 'dining_hall',
    pos: [-22.0, 0, -14.12],
    rotY: 0,
    targetRoom: 'west_corridor',
    targetSpawn: [-26.2, 0, -1.7],
    targetYaw: 0,
    label: 'West Timber Corridor',
  },
  // Lobby <-> East Gallery
  {
    id: 'door_lobby_to_east',
    room: 'lobby',
    pos: [6.88, 0, 0.2],
    rotY: -Math.PI / 2,
    targetRoom: 'east_gallery',
    targetSpawn: [16.3, 0, 0.2],
    targetYaw: Math.PI / 2,
    label: 'East Stairway Gallery',
  },
  {
    id: 'door_east_to_lobby',
    room: 'east_gallery',
    pos: [15.12, 0, 0.2],
    rotY: Math.PI / 2,
    targetRoom: 'lobby',
    targetSpawn: [5.4, 0, 0.2],
    targetYaw: -Math.PI / 2,
    label: 'Grand Reception Lobby',
  },
  // East Gallery <-> Manager's Study (Locked — needs Study Key)
  {
    id: 'door_east_to_study',
    room: 'east_gallery',
    pos: [26.2, 0, -3.48],
    rotY: 0,
    targetRoom: 'study',
    targetSpawn: [22.0, 0, -16.3],
    targetYaw: Math.PI,
    label: 'Manager’s Study',
    requiredKey: 'study_key',
    lockedMessage: 'The oak door is bolted shut. Engraved plaque reads "ADMINISTRACIÓN" — needs the Study Key.',
  },
  {
    id: 'door_study_to_east',
    room: 'study',
    pos: [22.0, 0, -15.12],
    rotY: 0,
    targetRoom: 'east_gallery',
    targetSpawn: [26.2, 0, -2.0],
    targetYaw: 0,
    label: 'East Stairway Gallery',
  },
];

export const PICKUPS: PickupDef[] = [
  {
    id: 'pk_lobby_mate',
    room: 'lobby',
    itemType: 'mate',
    qty: 1,
    pos: [-0.68, 1.15, -3.56],
    label: 'Empty Mate Gourd',
  },
  {
    id: 'pk_lobby_termo',
    room: 'lobby',
    itemType: 'termo',
    qty: 1,
    pos: [-0.92, 1.15, -3.62],
    label: 'Empty Thermos',
  },
  {
    id: 'pk_lobby_ammo',
    room: 'lobby',
    itemType: 'ammo_9mm',
    qty: 12,
    pos: [4.8, 0.78, -4.4],
    label: '9mm Ammo Box (12)',
  },
  {
    id: 'pk_west_dagger',
    room: 'west_corridor',
    itemType: 'dagger',
    qty: 1,
    pos: [-20.5, 0.78, -2.4],
    label: 'Defensive Dagger',
  },
  {
    id: 'pk_west_yerba',
    room: 'west_corridor',
    itemType: 'yerba',
    qty: 1,
    pos: [-25.5, 0.78, 2.4],
    label: 'Yerba Mate Package',
  },
  {
    id: 'pk_dining_kettle',
    room: 'dining_hall',
    itemType: 'kettle',
    qty: 1,
    pos: [-22.0, 0.14, -24.15],
    label: 'Cast-Iron Kettle (Pava)',
  },
  {
    id: 'pk_dining_yerba',
    room: 'dining_hall',
    itemType: 'yerba',
    qty: 1,
    pos: [-19.4, 0.80, -21.8],
    label: 'Yerba Mate Package',
  },
  {
    id: 'pk_dining_study_key',
    room: 'dining_hall',
    itemType: 'study_key',
    qty: 1,
    pos: [-23.8, 0.80, -20.2],
    label: 'Manager’s Study Key',
  },
  {
    id: 'pk_dining_ammo',
    room: 'dining_hall',
    itemType: 'ammo_9mm',
    qty: 15,
    pos: [-27.2, 0.78, -17.0],
    label: '9mm Ammo Box (15)',
  },
  {
    id: 'pk_east_first_aid',
    room: 'east_gallery',
    itemType: 'first_aid',
    qty: 1,
    pos: [22.0, 0.78, 2.7],
    label: 'First-Aid Spray',
  },
  {
    id: 'pk_study_master_key',
    room: 'study',
    itemType: 'master_key',
    qty: 1,
    pos: [23.2, 0.80, -22.2],
    label: 'Courtyard Master Key',
  },
  {
    id: 'pk_study_ammo',
    room: 'study',
    itemType: 'ammo_9mm',
    qty: 12,
    pos: [17.6, 0.78, -23.6],
    label: '9mm Ammo Box (12)',
  },
];

export const ENEMY_SPAWNS: EnemySpawnDef[] = [
  // West corridor: first encounter (the missing night concierge & an infected guest)
  { id: 'z_west_1', room: 'west_corridor', variant: 'staff', pos: [-21.5, 0, 0.6], yaw: Math.PI / 2, maxHp: 65 },
  { id: 'z_west_2', room: 'west_corridor', variant: 'guest', pos: [-26.5, 0, -0.5], yaw: Math.PI / 2, maxHp: 70 },
  // Dining hall infected guests
  { id: 'z_dining_1', room: 'dining_hall', variant: 'guest', pos: [-21.5, 0, -20.0], yaw: 0.2, maxHp: 70 },
  { id: 'z_dining_2', room: 'dining_hall', variant: 'staff', pos: [-17.6, 0, -23.2], yaw: -0.6, maxHp: 75 },
  // East gallery infected staff
  { id: 'z_east_1', room: 'east_gallery', variant: 'staff', pos: [21.8, 0, -0.4], yaw: -Math.PI / 2, maxHp: 75 },
  { id: 'z_east_2', room: 'east_gallery', variant: 'guest', pos: [26.0, 0, 0.9], yaw: -Math.PI / 2, maxHp: 70 },
  // Study infected manager
  { id: 'z_study_1', room: 'study', variant: 'staff', pos: [20.5, 0, -21.0], yaw: 0.4, maxHp: 95 },
];

export const DIARY_PAGES: DiaryPageDef[] = [
  {
    id: 'diary_lobby_ledger',
    pageNumber: 1,
    room: 'lobby',
    pos: [1.15, 1.08, -3.55],
    rotY: -0.22,
    title: 'Hotel Nahuel Huapi — Night Ledger',
    author: 'Mateo Quiroga — Night Concierge',
    dateLine: '14 July · 22:40 · Grand Reception',
    body: [
      'The snowstorm has sealed the mountain road from Hotel Nahuel Huapi back towards San Carlos de Bariloche. Telephone lines snapped an hour ago, and the generator is already straining.',
      'Three geologists from the Cerro Tronador ice-core survey checked in late tonight, hauling a frosted steel cylinder straight past reception. Room 204 coughed black slush onto the blotter while signing the register—his skin felt colder than the porch.',
      'Director Belgrano ordered me not to call the clinic. Said the expedition paid double the winter tariff for discretion.',
    ],
    pickupComment: 'An ice-core sample from Cerro Tronador... and the director of Hotel Nahuel Huapi hushed it up.',
  },
  {
    id: 'diary_lobby_dispatch',
    pageNumber: 2,
    room: 'lobby',
    pos: [1.9, 0.04, 4.75],
    rotY: 0.45,
    title: 'Pinned Evacuation Notice',
    author: 'Gendarmería Mountain Rescue — Copy #2',
    dateLine: '15 July · 03:40 · Main Entrance',
    body: [
      'EMERGENCY QUARANTINE DIRECTIVE: By order of Hotel Nahuel Huapi management, the Grand Courtyard Doors have been padlocked from the inside until the storm clears.',
      'Guests are instructed to remain in the Patagonian Dining Hall and avoid the lower cellar stair. Only the Director holds the Courtyard Master Key.',
      'Written hastily in pencil along the margin: "Don’t trust the bell. If anyone knocks from the cellar, do not open."',
    ],
    pickupComment: 'They padlocked themselves inside Hotel Nahuel Huapi. No wonder radio contact cut out before dawn.',
  },
  {
    id: 'diary_west_housekeeper',
    pageNumber: 3,
    room: 'west_corridor',
    pos: [-23.2, 0.04, 2.25],
    rotY: -0.55,
    title: 'Housekeeping Slip — Wing B',
    author: 'Elena Vargas — Head Housekeeper',
    dateLine: '15 July · 00:55 · West Timber Corridor',
    body: [
      'We locked the kitchen pantry after the sous-chef collapsed beside the stove. His fever broke backwards—his lips turned grey and his breath came out like cellar frost.',
      'Twenty minutes later he stood back up without a pulse and lunged at young Tomás in the hallway. We shoved him into the dining wing, but half the guests from the late supper are already coughing the same dark mist.',
      'If anyone reaches the corridor, stay clear of their reach. A firm shove buys a second; a blade buys your life.',
    ],
    pickupComment: 'Twenty minutes without a pulse, then right back on his feet. That explains what I’m facing.',
  },
  {
    id: 'diary_dining_botanist',
    pageNumber: 4,
    room: 'dining_hall',
    pos: [-19.4, 0.92, -21.2],
    rotY: 0.18,
    title: 'Torn Expedition Field Notes',
    author: 'Dr H. Lindholm — Glacial Botanist',
    dateLine: '15 July · 01:30 · Patagonian Dining Hall',
    body: [
      'The containment seal fractured during the descent from the glacier. Whatever ancient spore lay dormant inside the meltwater is thermophilic—Hotel Nahuel Huapi’s roaring fireplaces woke it in minutes.',
      'Once inhaled, it hijacks motor nerves while lowering core body temperature to preserve the host tissue. Sedatives have zero effect.',
      'Firearms can neutralise them, provided you aim steady and conserve ammunition. I am leaving this page beside Table 7; my fingers are already too numb to hold a pen.',
    ],
    pickupComment: 'The hotel hearths thawed it out. At least Dr Lindholm confirmed 9mm rounds will stop them.',
  },
  {
    id: 'diary_east_security',
    pageNumber: 5,
    room: 'east_gallery',
    pos: [19.4, 0.04, 2.35],
    rotY: 0.35,
    title: 'Security Shift Report',
    author: 'Guard R. Méndez — Night Patrol',
    dateLine: '15 July · 02:15 · East Stairway Gallery',
    body: [
      'Power is flickering across the east wing. Director Belgrano bolted himself inside the Administration Study with the Courtyard Master Key so no infected guest could wander down the mountain track towards Bariloche.',
      'Before sealing the oak door, he dropped the spare Study Key in the Patagonian Dining Hall during the panic. I tried to fetch it, but the concierge is no longer himself.',
      'My service revolver is dry. Leaving this log where the relief patrol will spot it.',
    ],
    pickupComment: 'Méndez held the line as long as he could. The director’s study is just down this gallery.',
  },
  {
    id: 'diary_study_manager',
    pageNumber: 6,
    room: 'study',
    pos: [25.1, 0.04, -20.1],
    rotY: -0.4,
    title: 'Director’s Final Memorandum',
    author: 'Horacio Belgrano — Director, Hotel Nahuel Huapi',
    dateLine: '15 July · 03:50 · Manager’s Study',
    body: [
      'I took the expedition’s money and stored their cracked cylinder in the warm wine cellar beneath the lobby hearth. Every soul in Hotel Nahuel Huapi is on my ledger.',
      'I have left the Courtyard Master Key on my desk. My hands are trembling and the room feels unbearably warm even though the fire died an hour ago—I know what comes next.',
      'To whichever Gendarme reads this: take the key, unlock the Grand Reception doors, and tell Bariloche to seal the pass before sunrise.',
    ],
    pickupComment: 'Belgrano’s confession. I have the full picture now—time to get out and warn Bariloche.',
  },
];

export const ENV_INTERACTABLES: EnvInteractableDef[] = [
  // Grand Reception Lobby
  {
    id: 'env_lobby_desk',
    room: 'lobby',
    pos: [0, 0, -3.7],
    radius: 2.35,
    prompt: 'Examine Reception Desk',
    comments: [
      'A brass service bell, a cold thermos of mate, and the Hotel Nahuel Huapi guest register. Whoever worked the night shift left in a hurry.',
      'The leather register stops abruptly at Room 204—ink smeared across the page as if the pen was knocked aside.',
    ],
  },
  {
    id: 'env_lobby_fireplace',
    room: 'lobby',
    pos: [-5.6, 0, -2.5],
    radius: 2.25,
    prompt: 'Examine Stone Fireplace',
    comments: [
      'Split cypress logs still crackle in the stone hearth, throwing restless amber light across the flagstones.',
      'Warm smoke rises up the flue, yet a bitter Andean draught still creeps along the lobby floor.',
    ],
  },
  {
    id: 'env_lobby_luggage',
    room: 'lobby',
    pos: [3.2, 0, 2.3],
    radius: 1.9,
    prompt: 'Examine Overturned Luggage Trolley',
    comments: [
      'A brass Hotel Nahuel Huapi bellhop trolley tipped on its side, suitcases burst open across the flagstones.',
      'Someone tried to flee through the main doors and dropped everything in the rush.',
    ],
  },
  {
    id: 'env_lobby_chair',
    room: 'lobby',
    pos: [-4.2, 0, -1.0],
    radius: 1.75,
    prompt: 'Examine Wooden Chair',
    comments: [
      'Fresh scuff marks and dark stains across the slate floor. Someone dragged this chair towards the hearth in a panic.',
    ],
  },
  {
    id: 'env_lobby_pillar',
    room: 'lobby',
    pos: [-6.1, 0, 3.6],
    radius: 1.9,
    prompt: 'Examine Cypress Column',
    comments: [
      'Deep, frantic scratch marks scored into the varnished timber right at shoulder height.',
    ],
  },
  {
    id: 'env_lobby_window',
    room: 'lobby',
    pos: [-3.2, 0, 5.4],
    radius: 2.0,
    prompt: 'Look Out into the Storm',
    comments: [
      'Blizzard snow lashes the porch of Hotel Nahuel Huapi. Zero visibility down towards Lake Nahuel Huapi—no patrol vehicle is reaching us tonight.',
    ],
  },

  // West Timber Corridor
  {
    id: 'env_west_table_1',
    room: 'west_corridor',
    pos: [-20.5, 0, -2.4],
    radius: 1.9,
    prompt: 'Examine Hallway Table',
    comments: [
      'A porcelain vase lies shattered beside the wall. Dark, tacky smears trail west towards the dining hall.',
    ],
  },
  {
    id: 'env_west_painting',
    room: 'west_corridor',
    pos: [-22.8, 0, -2.85],
    radius: 1.9,
    prompt: 'Examine Framed Painting',
    comments: [
      'An oil painting of Cerro Catedral in summer. The glass is spider-webbed from a heavy blow.',
    ],
  },
  {
    id: 'env_west_table_2',
    room: 'west_corridor',
    pos: [-25.5, 0, 2.4],
    radius: 1.9,
    prompt: 'Examine Room-Service Tray',
    comments: [
      'A silver tray with untouched empanadas and a cold teapot. Room service never made it upstairs.',
    ],
  },

  // Patagonian Dining Hall
  {
    id: 'env_dining_table_west',
    room: 'dining_hall',
    pos: [-23.8, 0, -20.2],
    radius: 2.2,
    prompt: 'Examine West Banquet Table',
    comments: [
      'Fine china and crystal glasses abandoned mid-supper. Red wine has dried dark against the white linen.',
      'Several chairs were kicked back violently—nobody waited for dessert.',
    ],
  },
  {
    id: 'env_dining_table_east',
    room: 'dining_hall',
    pos: [-19.4, 0, -21.8],
    radius: 2.2,
    prompt: 'Examine East Banquet Table',
    comments: [
      'Silverware scattered across the carpet and a half-empty carafe knocked on its side. Dinner ended in chaos.',
    ],
  },
  {
    id: 'env_dining_fireplace',
    room: 'dining_hall',
    pos: [-22.0, 0, -25.1],
    radius: 2.25,
    prompt: 'Examine Dining Hearth',
    comments: [
      'The great stone hearth is stone cold. Curled edges of burnt Hotel Nahuel Huapi stationery sit among the ashes.',
    ],
  },
  {
    id: 'env_dining_sideboard',
    room: 'dining_hall',
    pos: [-27.2, 0, -17.0],
    radius: 1.9,
    prompt: 'Examine Dining Sideboard',
    comments: [
      'Rows of Mendoza Malbec bottles and a tarnished ice bucket. Nothing inside that can stop what’s roaming these halls.',
    ],
  },

  // East Stairway Gallery
  {
    id: 'env_east_portrait',
    room: 'east_gallery',
    pos: [22.0, 0, -3.2],
    radius: 2.0,
    prompt: 'Examine Founders’ Portrait',
    comments: [
      'A stern portrait of Hotel Nahuel Huapi’s founders, dated 1938. The cedar panelling behind it groans with every gust of wind.',
    ],
  },
  {
    id: 'env_east_table',
    room: 'east_gallery',
    pos: [22.0, 0, 2.7],
    radius: 1.9,
    prompt: 'Examine Gallery Side Table',
    comments: [
      'A brass candlestick and a woollen scarf soaked with melted snow. Someone dropped their belongings running east.',
    ],
  },
  {
    id: 'env_east_chair',
    room: 'east_gallery',
    pos: [26.8, 0, 2.2],
    radius: 1.85,
    prompt: 'Examine Watch Chair',
    comments: [
      'Pulled right across the gallery corner—looks like the night guard tried to keep watch over the study door from here.',
    ],
  },

  // Manager's Study
  {
    id: 'env_study_desk',
    room: 'study',
    pos: [23.2, 0, -22.2],
    radius: 2.15,
    prompt: 'Examine Director’s Desk',
    comments: [
      'Financial ledgers, unpaid telegrams, and a smashed shortwave radio. No chance of raising Bariloche headquarters from here.',
      'The radio’s handset cord was ripped straight out of the casing.',
    ],
  },
  {
    id: 'env_study_fireplace',
    room: 'study',
    pos: [26.7, 0, -19.8],
    radius: 2.2,
    prompt: 'Examine Study Hearth',
    comments: [
      'Ash-dusted coals and the faint reek of paraffin. Whatever they carried down from Cerro Tronador never belonged inside Hotel Nahuel Huapi.',
    ],
  },
  {
    id: 'env_study_table',
    room: 'study',
    pos: [17.6, 0, -23.6],
    radius: 1.95,
    prompt: 'Examine Specimen Table',
    comments: [
      'Steel transport clamps and a shattered glass phial rimmed with grey frost. Even now, the air around it feels bitter.',
    ],
  },
];
