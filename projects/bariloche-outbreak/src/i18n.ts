import type { ItemType, RoomId } from './types';

export type Lang = 'en' | 'es';

const LANG_STORAGE_KEY = 'bariloche_lang_v1';

export function loadSavedLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_STORAGE_KEY);
    if (v === 'es' || v === 'en') return v;
  } catch {
    // Ignore storage errors in restricted frames
  }
  return 'es';
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

export interface UILexicon {
  langButtonLabel: string;
  langPauseLabel: string;
  titleEyebrow: string;
  titleSubtitleHtml: string;
  btnLoading: string;
  btnStart: string;
  btnContinue: string;
  controlsDesktopHtml: string;
  controlsTouchHtml: string;
  hudCaseBtn: string;
  hudMenuBtn: string;
  sfxOn: string;
  sfxOff: string;
  checkpointSaved: string;
  weaponName: string;
  daggerReady: string;
  ammoReloadHint: string;
  ammoReloading: string;
  ammoEmpty: string;
  speakerGendarme: string;
  objectivePrefix: string;
  objectiveFindStudyKey: string;
  objectiveUnlockStudy: string;
  objectiveReturnLobby: string;
  invHeader: string;
  invSub: string;
  invTabGear: string;
  invTabFiles: (found: number, total: number) => string;
  invClose: string;
  invConditionPrefix: string;
  condFine: string;
  condCaution: string;
  condDanger: string;
  invNoItem: string;
  invGridMeta: string;
  invEmptyDesc: string;
  invUseItem: string;
  invReloadPistol: string;
  invLoadAmmo: string;
  invMagFullBtn: string;
  invNoReserveBtn: string;
  invCombine: string;
  invCancelCombine: string;
  invMove: string;
  invCancelMove: string;
  invRotate: string;
  invDiscard: string;
  invHintMove: string;
  invHintCombine: string;
  invHintDefault: string;
  invLoadedMeta: (mag: number, cap: number) => string;
  invQtyMeta: (qty: number, max: number) => string;
  invSingleUnit: string;
  invSlotsLabel: (w: number, h: number) => string;
  filesEyebrow: string;
  filesNoneSelected: string;
  filesNoneMeta: string;
  filesUndiscovered: (n: number) => string;
  filesPageLabel: (n: number, total: number) => string;
  noteSavedHint: string;
  noteCloseBtn: string;
  pauseTitle: string;
  pauseControlsNote: string;
  btnResume: string;
  btnLoadCheckpoint: string;
  btnRestart: string;
  gameoverTitle: string;
  gameoverCopy: string;
  btnRetryCheckpoint: string;
  btnNewInvestigation: string;
  victoryEyebrow: string;
  victoryTitle: string;
  victorySummary: string;
  btnPlayAgain: string;
  victoryStats: (time: string, kills: number, diaries: number, totalDiaries: number, score: number) => string;
  grabDaggerTitle: string;
  grabDaggerAction: string;
  grabNoDaggerTitle: string;
  grabNoDaggerAction: string;
  promptPickUp: (label: string) => string;
  promptReadDiary: (title: string) => string;
  promptDoorLocked: (label: string) => string;
  promptDoorEnter: (label: string) => string;
  bannerStartGoal: string;
  bannerResumedCheckpoint: string;
  bannerRestoredCheckpoint: string;
  bannerHealthFull: string;
  bannerUsedHerb: string;
  bannerUsedHealFull: (name: string) => string;
  bannerCannotRotate: string;
  bannerMagAlreadyFull: string;
  bannerNoReserveAmmo: string;
  bannerReloading: string;
  bannerReloaded: (n: number) => string;
  bannerEmptyMag: string;
  bannerStabbedDagger: string;
  bannerShovedFree: string;
  bannerPickedUp: (label: string) => string;
  bannerCaseFull: string;
  bannerUnlockedWith: (keyName: string) => string;
  bannerDoorLockedDefault: string;
  bannerDiaryCollected: (title: string, found: number, total: number) => string;
  combineFail: string;
  combineHerbs: string;
  combineAmmo: string;
  combineReloaded: (n: number) => string;
  combineNothing: string;
  focusAiming: string;
  focusReady: string;
  focusCritHit: string;
  focusKillHit: string;
  doorFadeEyebrow: string;
  caseLatchCode: string;
  paperStamp: string;
  catWeapon: string;
  catAmmo: string;
  catDefense: string;
  catMedical: string;
  catKey: string;
  catEmpty: string;
}

const EN_UI: UILexicon = {
  langButtonLabel: 'EN',
  langPauseLabel: 'LANGUAGE: ENGLISH (US)',
  titleEyebrow: 'GENDARMERÍA NACIONAL · CASE FILE #04-BRC',
  titleSubtitleHtml:
    'A winter storm has sealed <strong>Hotel Nahuel Huapi</strong>. Locate the <strong>Courtyard Master Key</strong> and escape the reception hall alive.',
  btnLoading: 'LOADING HOTEL...',
  btnStart: 'START INVESTIGATION',
  btnContinue: 'CONTINUE CHECKPOINT',
  controlsDesktopHtml:
    '<span>W/S Move</span> · <span>A/D Turn</span> · <span>Shift Sprint</span> · <span>F / S+Shift 180° Turn</span> · <span>Right-Click / J Focus Aim</span> · <span>Left-Click / Space Fire</span> · <span>R Reload</span> · <span>Q Shove</span> · <span>E Interact</span> · <span>Tab / I Case</span>',
  controlsTouchHtml:
    '<span>D-Pad Move/Turn</span> · <span>X Fire</span> · <span>A Interact/Stab</span> · <span>B Shove</span> · <span>Y Reload</span>',
  hudCaseBtn: 'CASE [TAB]',
  hudMenuBtn: 'MENU [ESC]',
  sfxOn: 'SFX ON',
  sfxOff: 'SFX OFF',
  checkpointSaved: 'CHECKPOINT SAVED',
  weaponName: '9MM SERVICE PISTOL',
  daggerReady: 'DAGGER READY',
  ammoReloadHint: 'RELOAD [R]',
  ammoReloading: 'RELOADING...',
  ammoEmpty: 'NO AMMO',
  speakerGendarme: 'GENDARME',
  objectivePrefix: 'Objective: ',
  objectiveFindStudyKey: 'Search the West Wing Dining Hall for the Manager’s Study Key',
  objectiveUnlockStudy: 'Unlock the Manager’s Study in the East Gallery for the Master Key',
  objectiveReturnLobby: 'Return to the Grand Reception Lobby and unlock the Exit Doors',
  invHeader: 'ATTACHÉ CASE',
  invSub: 'Manage gear & review collected outbreak diary pages',
  invTabGear: 'GEAR (6×4)',
  invTabFiles: (found, total) => `DIARY FILES (${found}/${total})`,
  invClose: 'CLOSE [TAB]',
  invConditionPrefix: 'CONDITION: ',
  condFine: 'FINE',
  condCaution: 'CAUTION',
  condDanger: 'DANGER',
  invNoItem: 'Empty Slot',
  invGridMeta: 'Grid capacity: 6 × 4 slots',
  invEmptyDesc: 'Select an item to inspect, use, combine, or rearrange.',
  invUseItem: 'USE ITEM',
  invReloadPistol: 'RELOAD PISTOL',
  invLoadAmmo: 'LOAD INTO PISTOL',
  invMagFullBtn: 'MAGAZINE FULL',
  invNoReserveBtn: 'NO RESERVE AMMO',
  invCombine: 'COMBINE',
  invCancelCombine: 'CANCEL COMBINE',
  invMove: 'MOVE',
  invCancelMove: 'CANCEL MOVE',
  invRotate: 'ROTATE',
  invDiscard: 'DISCARD',
  invHintMove: 'Click any highlighted green grid cell to place the item.',
  invHintCombine: 'Click a highlighted compatible item to combine.',
  invHintDefault: 'Select an item to use, reload, combine, move, or rotate.',
  invLoadedMeta: (mag, cap) => `Loaded: ${mag}/${cap}`,
  invQtyMeta: (qty, max) => `Quantity: ${qty}/${max}`,
  invSingleUnit: 'Single unit',
  invSlotsLabel: (w, h) => `Slots: ${w}×${h}`,
  filesEyebrow: 'CASE FILES · HOTEL NAHUEL HUAPI',
  filesNoneSelected: 'No Diary Page Selected',
  filesNoneMeta: 'Search hotel rooms for glowing diary pages and logs.',
  filesUndiscovered: (n) => `PAGE ${n} — UNDISCOVERED`,
  filesPageLabel: (n, total) => `CASE FILE · PAGE ${n} OF ${total}`,
  noteSavedHint: 'Filed in Attaché Case [Tab]',
  noteCloseBtn: 'CLOSE [E / ESC]',
  pauseTitle: 'INVESTIGATION PAUSED',
  pauseControlsNote:
    'W/S (Up/Down) move forward or back · A/D (Left/Right) rotate · Shift sprint · F or S+Shift 180° quick-turn · Hold Right-Click / J steady to Focus Aim (crit headshot) · Left-Click / Space fire · R reload · Q shove / dagger counter · E interact · Tab / I attaché case & diary files · Esc / P pause.',
  btnResume: 'RESUME',
  btnLoadCheckpoint: 'LOAD LAST CHECKPOINT',
  btnRestart: 'RESTART FROM BEGINNING',
  gameoverTitle: 'YOU DIED',
  gameoverCopy: 'The outbreak claimed another soul inside Hotel Nahuel Huapi.',
  btnRetryCheckpoint: 'RETRY FROM CHECKPOINT',
  btnNewInvestigation: 'NEW INVESTIGATION',
  victoryEyebrow: 'BARILOCHE OUTBREAK · CASE CLEARED',
  victoryTitle: 'ESCAPED HOTEL NAHUEL HUAPI',
  victorySummary:
    'You unlocked the Grand Reception doors of Hotel Nahuel Huapi and escaped into the Patagonian snowstorm.',
  btnPlayAgain: 'PLAY AGAIN',
  victoryStats: (time, kills, diaries, totalDiaries, score) =>
    `TIME: ${time} · INFECTED NEUTRALIZED: ${kills} · DIARIES: ${diaries}/${totalDiaries} · SCORE: ${score}`,
  grabDaggerTitle: 'GRABBED — DEFENSIVE DAGGER READY',
  grabDaggerAction: 'PRESS [Q] OR [SPACE] TO STAB & BREAK FREE!',
  grabNoDaggerTitle: 'GRABBED!',
  grabNoDaggerAction: 'MASH [Q] OR [SPACE] TO SHOVE FREE!',
  promptPickUp: (label) => `Pick up ${label}`,
  promptReadDiary: (title) => `Read ${title}`,
  promptDoorLocked: (label) => `${label} (Locked)`,
  promptDoorEnter: (label) => `Enter ${label}`,
  bannerStartGoal: 'Find the Courtyard Master Key to unlock Hotel Nahuel Huapi’s exit doors.',
  bannerResumedCheckpoint: 'Resumed from last doorway checkpoint.',
  bannerRestoredCheckpoint: 'Restored from last doorway checkpoint.',
  bannerHealthFull: 'Health is already at FINE condition.',
  bannerUsedHerb: 'Used Andean Green Herb (+45% health).',
  bannerUsedHealFull: (name) => `Used ${name}. Health restored to FINE.`,
  bannerCannotRotate: 'Not enough space to rotate here.',
  bannerMagAlreadyFull: 'Magazine is already full.',
  bannerNoReserveAmmo: 'No reserve 9mm ammunition left!',
  bannerReloading: 'Reloading...',
  bannerReloaded: (n) => `Loaded ${n} round${n === 1 ? '' : 's'} into the 9mm Pistol.`,
  bannerEmptyMag: 'Empty magazine! Press [R] to reload.',
  bannerStabbedDagger: 'Stabbed attacker with Defensive Dagger!',
  bannerShovedFree: 'Shoved attacker away!',
  bannerPickedUp: (label) => `Picked up ${label}.`,
  bannerCaseFull: 'Attaché case is full! Rearrange or discard items [Tab].',
  bannerUnlockedWith: (keyName) => `Unlocked using ${keyName}.`,
  bannerDoorLockedDefault: 'The door is locked.',
  bannerDiaryCollected: (title, found, total) => `Filed "${title}" (${found}/${total}).`,
  combineFail: 'These items cannot be combined.',
  combineHerbs: 'Combined into Mixed Andean Herbs (full recovery).',
  combineAmmo: 'Consolidated 9mm ammunition boxes.',
  combineReloaded: (n) => `Loaded ${n} round${n === 1 ? '' : 's'} into the 9mm Pistol.`,
  combineNothing: 'Nothing happened.',
  focusAiming: 'FOCUS',
  focusReady: 'CRIT LOCK',
  focusCritHit: 'CRITICAL',
  focusKillHit: 'HEADSHOT',
  doorFadeEyebrow: 'HOTEL NAHUEL HUAPI',
  caseLatchCode: 'GENDARMERÍA NACIONAL · TACTICAL ATTACHÉ CASE',
  paperStamp: 'CASE FILE #04-BRC',
  catWeapon: 'SIDEARM',
  catAmmo: 'AMMUNITION',
  catDefense: 'DEFENSIVE',
  catMedical: 'MEDICAL',
  catKey: 'KEY ITEM',
  catEmpty: 'CASE SLOT',
};

const ES_UI: UILexicon = {
  langButtonLabel: 'ES',
  langPauseLabel: 'IDIOMA: ESPAÑOL (ARG)',
  titleEyebrow: 'GENDARMERÍA NACIONAL · EXPEDIENTE #04-BRC',
  titleSubtitleHtml:
    'Una tormenta de nieve aisló el <strong>Hotel Nahuel Huapi</strong>. Encontrá la <strong>Llave Maestra del Patio</strong> y salí con vida de la recepción.',
  btnLoading: 'CARGANDO HOTEL...',
  btnStart: 'INICIAR INVESTIGACIÓN',
  btnContinue: 'CONTINUAR PUNTO DE CONTROL',
  controlsDesktopHtml:
    '<span>W/S Moverse</span> · <span>A/D Girar</span> · <span>Shift Correr</span> · <span>F / S+Shift Giro 180°</span> · <span>Clic Der. / J Enfoque</span> · <span>Clic Izq. / Espacio Disparar</span> · <span>R Recargar</span> · <span>Q Empujar</span> · <span>E Interactuar</span> · <span>Tab / I Maletín</span>',
  controlsTouchHtml:
    '<span>Cruceta Mover/Girar</span> · <span>X Disparar</span> · <span>A Usar/Puñal</span> · <span>B Empujar</span> · <span>Y Recargar</span>',
  hudCaseBtn: 'MALETÍN [TAB]',
  hudMenuBtn: 'MENÚ [ESC]',
  sfxOn: 'AUDIO SÍ',
  sfxOff: 'AUDIO NO',
  checkpointSaved: 'PUNTO DE CONTROL GUARDADO',
  weaponName: 'PISTOLA DE SERVICIO 9MM',
  daggerReady: 'PUÑAL LISTO',
  ammoReloadHint: 'RECARGAR [R]',
  ammoReloading: 'RECARGANDO...',
  ammoEmpty: 'SIN BALAS',
  speakerGendarme: 'GENDARME',
  objectivePrefix: 'Objetivo: ',
  objectiveFindStudyKey: 'Buscá la Llave del Estudio en el Comedor del Ala Oeste',
  objectiveUnlockStudy: 'Abrí el Estudio del Director en la Galería Este por la Llave Maestra',
  objectiveReturnLobby: 'Volvé al Lobby de Recepción y abrí las Puertas de Salida',
  invHeader: 'MALETÍN TÁCTICO',
  invSub: 'Administrá tu equipo y revisá las páginas de diario recolectadas',
  invTabGear: 'EQUIPO (6×4)',
  invTabFiles: (found, total) => `DIARIOS (${found}/${total})`,
  invClose: 'CERRAR [TAB]',
  invConditionPrefix: 'ESTADO: ',
  condFine: 'BIEN',
  condCaution: 'PRECAUCIÓN',
  condDanger: 'PELIGRO',
  invNoItem: 'Espacio vacío',
  invGridMeta: 'Capacidad: 6 × 4 casilleros',
  invEmptyDesc: 'Seleccioná un objeto para inspeccionar, usar, combinar o reordenar.',
  invUseItem: 'USAR OBJETO',
  invReloadPistol: 'RECARGAR PISTOLA',
  invLoadAmmo: 'CARGAR EN PISTOLA',
  invMagFullBtn: 'CARGADOR LLENO',
  invNoReserveBtn: 'SIN MUNICIÓN DE RESERVA',
  invCombine: 'COMBINAR',
  invCancelCombine: 'CANCELAR',
  invMove: 'MOVER',
  invCancelMove: 'CANCELAR',
  invRotate: 'ROTAR',
  invDiscard: 'DESCARTAR',
  invHintMove: 'Hacé clic en una celda verde resaltada para ubicar el objeto.',
  invHintCombine: 'Hacé clic en un objeto compatible resaltado para combinar.',
  invHintDefault: 'Seleccioná un objeto para usar, recargar, combinar, mover o rotar.',
  invLoadedMeta: (mag, cap) => `Cargador: ${mag}/${cap}`,
  invQtyMeta: (qty, max) => `Cantidad: ${qty}/${max}`,
  invSingleUnit: 'Unidad individual',
  invSlotsLabel: (w, h) => `Espacios: ${w}×${h}`,
  filesEyebrow: 'ARCHIVOS DEL CASO · HOTEL NAHUEL HUAPI',
  filesNoneSelected: 'Ninguna página seleccionada',
  filesNoneMeta: 'Buscá en las habitaciones páginas de diario y registros del hotel.',
  filesUndiscovered: (n) => `PÁGINA ${n} — SIN ENCONTRAR`,
  filesPageLabel: (n, total) => `ARCHIVO · PÁGINA ${n} DE ${total}`,
  noteSavedHint: 'Archivado en el Maletín [Tab]',
  noteCloseBtn: 'CERRAR [E / ESC]',
  pauseTitle: 'INVESTIGACIÓN EN PAUSA',
  pauseControlsNote:
    'W/S (Arriba/Abajo) avanzar o retroceder · A/D (Izq./Der.) girar · Shift correr · F o S+Shift giro rápido 180° · Mantené Clic Der. / J firme para Enfoque (tiro crítico) · Clic Izq. / Espacio disparar · R recargar · Q empujar / puñal · E interactuar · Tab / I maletín y diarios · Esc / P pausa.',
  btnResume: 'REANUDAR',
  btnLoadCheckpoint: 'CARGAR ÚLTIMO PUNTO DE CONTROL',
  btnRestart: 'REINICIAR DESDE EL PRINCIPIO',
  gameoverTitle: 'CAÍSTE EN COMBATE',
  gameoverCopy: 'El brote se cobró otra vida dentro del Hotel Nahuel Huapi.',
  btnRetryCheckpoint: 'REINTENTAR DESDE EL CONTROL',
  btnNewInvestigation: 'NUEVA INVESTIGACIÓN',
  victoryEyebrow: 'BROTE EN BARILOCHE · CASO CERRADO',
  victoryTitle: 'ESCAPASTE DEL HOTEL NAHUEL HUAPI',
  victorySummary:
    'Abriste las puertas de la Recepción del Hotel Nahuel Huapi y escapaste hacia la tormenta patagónica.',
  btnPlayAgain: 'JUGAR DE NUEVO',
  victoryStats: (time, kills, diaries, totalDiaries, score) =>
    `TIEMPO: ${time} · INFECTADOS NEUTRALIZADOS: ${kills} · DIARIOS: ${diaries}/${totalDiaries} · PUNTAJE: ${score}`,
  grabDaggerTitle: '¡ATRAPADO! — PUÑAL DEFENSIVO LISTO',
  grabDaggerAction: '¡APRETÁ [Q] O [ESPACIO] PARA APUÑALAR Y SOLTARTE!',
  grabNoDaggerTitle: '¡ATRAPADO!',
  grabNoDaggerAction: '¡APRETÁ RÁPIDO [Q] O [ESPACIO] PARA EMPUJAR Y SOLTARTE!',
  promptPickUp: (label) => `Recoger ${label}`,
  promptReadDiary: (title) => `Leer ${title}`,
  promptDoorLocked: (label) => `${label} (Cerrada)`,
  promptDoorEnter: (label) => `Entrar a ${label}`,
  bannerStartGoal: 'Encontrá la Llave Maestra del Patio para abrir las puertas del Hotel Nahuel Huapi.',
  bannerResumedCheckpoint: 'Partida reanudada desde el último punto de control.',
  bannerRestoredCheckpoint: 'Restaurado desde el último punto de control.',
  bannerHealthFull: 'Tu salud ya está en estado BIEN.',
  bannerUsedHerb: 'Usaste Hierba Verde Andina (+45% de salud).',
  bannerUsedHealFull: (name) => `Usaste ${name}. Salud restaurada a BIEN.`,
  bannerCannotRotate: 'No hay espacio suficiente para rotar acá.',
  bannerMagAlreadyFull: 'El cargador ya está lleno.',
  bannerNoReserveAmmo: '¡No te queda munición 9mm de reserva!',
  bannerReloading: 'Recargando...',
  bannerReloaded: (n) => `Cargaste ${n} bala${n === 1 ? '' : 's'} en la Pistola 9mm.`,
  bannerEmptyMag: '¡Cargador vacío! Apretá [R] para recargar.',
  bannerStabbedDagger: '¡Apuñalaste al atacante con el Puñal Defensivo!',
  bannerShovedFree: '¡Lograste empujar al atacante!',
  bannerPickedUp: (label) => `Recogiste ${label}.`,
  bannerCaseFull: '¡El maletín está lleno! Reordená o descartá objetos [Tab].',
  bannerUnlockedWith: (keyName) => `Destrabado con ${keyName}.`,
  bannerDoorLockedDefault: 'La puerta está cerrada con llave.',
  bannerDiaryCollected: (title, found, total) => `Archivaste "${title}" (${found}/${total}).`,
  combineFail: 'Estos objetos no se pueden combinar.',
  combineHerbs: 'Combinaste Hierbas Andinas Mezcladas (recuperación total).',
  combineAmmo: 'Agrupaste las cajas de munición 9mm.',
  combineReloaded: (n) => `Cargaste ${n} bala${n === 1 ? '' : 's'} en la Pistola 9mm.`,
  combineNothing: 'No pasó nada.',
  focusAiming: 'ENFOQUE',
  focusReady: 'CRÍTICO',
  focusCritHit: '¡CRÍTICO!',
  focusKillHit: '¡TIRO LETAL!',
  doorFadeEyebrow: 'HOTEL NAHUEL HUAPI',
  caseLatchCode: 'GENDARMERÍA NACIONAL · MALETÍN TÁCTICO',
  paperStamp: 'EXPEDIENTE #04-BRC',
  catWeapon: 'ARMA',
  catAmmo: 'MUNICIÓN',
  catDefense: 'DEFENSIVO',
  catMedical: 'MÉDICO',
  catKey: 'OBJETO CLAVE',
  catEmpty: 'CASILLERO',
};

export function getUI(lang: Lang): UILexicon {
  return lang === 'es' ? ES_UI : EN_UI;
}

export const ROOM_TITLES: Record<Lang, Record<RoomId, string>> = {
  en: {
    lobby: 'Hotel Nahuel Huapi — Grand Reception',
    west_corridor: 'West Timber Corridor',
    dining_hall: 'Patagonian Dining Hall',
    east_gallery: 'East Stairway Gallery',
    study: 'Manager’s Study',
  },
  es: {
    lobby: 'Hotel Nahuel Huapi — Gran Recepción',
    west_corridor: 'Pasillo de Madera Oeste',
    dining_hall: 'Comedor Patagónico',
    east_gallery: 'Galería de la Escalera Este',
    study: 'Estudio del Director',
  },
};

export const ITEM_CODE: Record<Lang, Record<ItemType, string>> = {
  en: {
    pistol: '9MM',
    ammo_9mm: 'AMMO',
    dagger: 'DEF',
    first_aid: 'MED+',
    yerba: 'YERBA',
    mate: 'MATE',
    termo: 'TERMO',
    termo_hot: 'HOT-T',
    kettle: 'PAVA',
    kettle_hot: 'PAVA+',
    mate_yerba: 'M+YRB',
    mate_ready: 'MATE+',
    study_key: 'KEY-S',
    master_key: 'KEY-M',
  },
  es: {
    pistol: '9MM',
    ammo_9mm: 'MUN.',
    dagger: 'DEF.',
    first_aid: 'MED+',
    yerba: 'YERBA',
    mate: 'MATE',
    termo: 'TERMO',
    termo_hot: 'T-CAL',
    kettle: 'PAVA',
    kettle_hot: 'PAVA+',
    mate_yerba: 'M+YRB',
    mate_ready: 'MATE+',
    study_key: 'LLAVE',
    master_key: 'MAEST.',
  },
};

export const ITEM_TEXT: Record<
  Lang,
  Record<ItemType, { name: string; shortLabel: string; description: string }>
> = {
  en: {
    pistol: {
      name: '9mm Service Pistol',
      shortLabel: '9mm Pistol',
      description:
        'Standard-issue Gendarmería Nacional semi-automatic sidearm. Reliable stopping power against infected targets.',
    },
    ammo_9mm: {
      name: '9mm Parabellum Rounds',
      shortLabel: '9mm Ammo',
      description:
        'Box of 9mm service cartridges. Use to load the pistol, combine with the sidearm, or press [R] in the field.',
    },
    dagger: {
      name: 'Defensive Dagger',
      shortLabel: 'Dagger',
      description:
        'Tactical carbon-steel blade. When grabbed by an infected attacker, press [Q] or [Space] to stab and break free instantly.',
    },
    first_aid: {
      name: 'First-Aid Spray',
      shortLabel: 'First-Aid',
      description: 'Pressurized medical aerosol. Completely restores health to FINE condition.',
    },
    yerba: {
      name: 'Yerba Mate Package',
      shortLabel: 'Yerba Mate',
      description:
        'Classic Bariloche 500g yerba mate packet. Combine with your Mate & Thermos (with hot water) to prepare a healing mate.',
    },
    mate: {
      name: 'Empty Mate Gourd',
      shortLabel: 'Mate',
      description: 'Traditional carved gourd with bombilla. Combine with Yerba Mate to pack it first.',
    },
    termo: {
      name: 'Empty Thermos',
      shortLabel: 'Thermos',
      description: 'Empty steel thermos. Find a kettle, heat water at a lit fireplace, and combine them to fill it.',
    },
    termo_hot: {
      name: 'Hot Water Thermos',
      shortLabel: 'Hot Thermos',
      description: 'Thermos filled with boiling water. Combine with Mate with Yerba to prepare a healing mate.',
    },
    kettle: {
      name: 'Cast-Iron Kettle (Pava)',
      shortLabel: 'Kettle',
      description: 'Cold kettle filled with water. Bring it to a lit fireplace and press [E] to heat the water.',
    },
    kettle_hot: {
      name: 'Boiling Kettle (Pava)',
      shortLabel: 'Hot Kettle',
      description: 'Steaming kettle fresh off the fire. Combine with your Empty Thermos to fill it with hot water.',
    },
    mate_yerba: {
      name: 'Mate with Yerba',
      shortLabel: 'Dry Mate',
      description: 'Gourd packed with dry Bariloche yerba. Combine with your Hot Water Thermos to finish brewing.',
    },
    mate_ready: {
      name: 'Prepared Hot Mate',
      shortLabel: 'Hot Mate',
      description:
        'Steaming Bariloche mate ready to drink. Restores heavy health (+60 HP) and steadies your aim briefly against the cold.',
    },
    study_key: {
      name: 'Manager’s Study Key',
      shortLabel: 'Study Key',
      description:
        'Heavy tarnished brass key engraved with "ADMINISTRACIÓN". Unlocks the Study door in the East Gallery.',
    },
    master_key: {
      name: 'Courtyard Master Key',
      shortLabel: 'Master Key',
      description:
        'Ornate Hotel Nahuel Huapi master key stamped with an Andean condor crest. Unlocks the main exit in the Grand Reception Lobby.',
    },
  },
  es: {
    pistol: {
      name: 'Pistola de Servicio 9mm',
      shortLabel: 'Pistola 9mm',
      description:
        'Arma reglamentaria semiautomática de Gendarmería Nacional. Poder de parada confiable frente a los infectados.',
    },
    ammo_9mm: {
      name: 'Munición 9mm Parabellum',
      shortLabel: 'Balas 9mm',
      description:
        'Caja de cartuchos reglamentarios 9mm. Usala para cargar la pistola, combinala con el arma o apretá [R].',
    },
    dagger: {
      name: 'Puñal Defensivo',
      shortLabel: 'Puñal',
      description:
        'Hoja táctica de acero al carbono. Si un infectado te agarra, apretá [Q] o [Espacio] para apuñalarlo y liberarte al instante.',
    },
    first_aid: {
      name: 'Aerosol de Primeros Auxilios',
      shortLabel: 'Botiquín',
      description: 'Aerosol médico presurizado. Restaura por completo tu salud al estado BIEN.',
    },
    yerba: {
      name: 'Paquete de Yerba Mate',
      shortLabel: 'Yerba Mate',
      description:
        'Paquete clásico de 500g de Bariloche. Combinalo con el Mate vacío para armarlo.',
    },
    mate: {
      name: 'Mate Vacío',
      shortLabel: 'Mate',
      description: 'Porongo tradicional con bombilla. Combinalo primero con Yerba Mate para prepararlo.',
    },
    termo: {
      name: 'Termo Vacío',
      shortLabel: 'Termo',
      description: 'Termo de acero sin agua. Buscá una pava, calentá agua en el fuego y combinalos para llenarlo.',
    },
    termo_hot: {
      name: 'Termo con Agua Caliente',
      shortLabel: 'Termo Cal.',
      description: 'Termo lleno de agua caliente. Combinalo con el Mate con Yerba para cebar un mate curativo.',
    },
    kettle: {
      name: 'Pava de Hierro',
      shortLabel: 'Pava',
      description: 'Pava fría con agua. Llevala a un hogar encendido y apretá [E] para calentarla.',
    },
    kettle_hot: {
      name: 'Pava Hirviendo',
      shortLabel: 'Pava Cal.',
      description: 'Pava recién salida del fuego. Combinala con el Termo vacío para llenarlo de agua caliente.',
    },
    mate_yerba: {
      name: 'Mate con Yerba',
      shortLabel: 'Mate c/Yrb',
      description: 'Mate armado con yerba seca. Combinalo con el Termo con Agua Caliente para terminarlo.',
    },
    mate_ready: {
      name: 'Mate Cebado Caliente',
      shortLabel: 'Mate Listo',
      description:
        'Mate bien caliente listo para tomar. Recupera bastante salud (+60 HP) y te afirma la puntería un rato contra el frío.',
    },
    study_key: {
      name: 'Llave del Estudio',
      shortLabel: 'Llave Estudio',
      description:
        'Llave pesada de bronce grabada con "ADMINISTRACIÓN". Abre la puerta del Estudio en la Galería Este.',
    },
    master_key: {
      name: 'Llave Maestra del Patio',
      shortLabel: 'Llave Maestra',
      description:
        'Llave maestra del Hotel Nahuel Huapi con el escudo del cóndor andino. Abre la salida principal en la Gran Recepción.',
    },
  },
};

export const DOOR_TEXT_ES: Record<string, { label: string; lockedMessage?: string }> = {
  door_main_exit: {
    label: 'Puertas Principales de Salida',
    lockedMessage: 'Cerradas con un candado pesado de bronce. Necesitás la Llave Maestra del Patio.',
  },
  door_lobby_to_west: { label: 'Pasillo de Madera Oeste' },
  door_west_to_lobby: { label: 'Gran Recepción' },
  door_west_to_dining: { label: 'Comedor Patagónico' },
  door_dining_to_west: { label: 'Pasillo de Madera Oeste' },
  door_lobby_to_east: { label: 'Galería de la Escalera Este' },
  door_east_to_lobby: { label: 'Gran Recepción' },
  door_east_to_study: {
    label: 'Estudio del Director',
    lockedMessage:
      'La puerta de roble está trabada por dentro. La placa dice "ADMINISTRACIÓN" — necesitás la Llave del Estudio.',
  },
  door_study_to_east: { label: 'Galería de la Escalera Este' },
};

export const PICKUP_LABELS_ES: Record<string, string> = {
  pk_lobby_mate: 'Mate Vacío',
  pk_lobby_termo: 'Termo Vacío',
  pk_lobby_ammo: 'Caja de Munición 9mm (12)',
  pk_west_dagger: 'Puñal Defensivo',
  pk_west_yerba: 'Paquete de Yerba Mate',
  pk_dining_kettle: 'Pava de Hierro',
  pk_dining_yerba: 'Paquete de Yerba Mate',
  pk_dining_study_key: 'Llave del Estudio',
  pk_dining_ammo: 'Caja de Munición 9mm (15)',
  pk_east_first_aid: 'Aerosol de Primeros Auxilios',
  pk_study_master_key: 'Llave Maestra del Patio',
  pk_study_ammo: 'Caja de Munición 9mm (12)',
};

export const DIARY_TEXT_ES: Record<
  string,
  { title: string; author: string; dateLine: string; body: string[]; pickupComment: string }
> = {
  diary_lobby_ledger: {
    title: 'Hotel Nahuel Huapi — Libro Nocturno',
    author: 'Mateo Quiroga — Conserje Nocturno',
    dateLine: '14 de julio · 22:40 · Gran Recepción',
    body: [
      'La nevada cortó la ruta de montaña desde el Hotel Nahuel Huapi hacia San Carlos de Bariloche. Las líneas telefónicas se cayeron hace una hora y el generador ya está al límite.',
      'Tres geólogos de la expedición del Cerro Tronador llegaron tarde esta noche, cargando un cilindro metálico escarchado directo por la recepción. El huésped de la 204 tosió escarcha negra sobre el libro al firmar — tenía la piel más fría que la galería.',
      'El director Belgrano me ordenó no llamar a la clínica. Dijo que pagaron el doble de la tarifa de invierno por discreción.',
    ],
    pickupComment: 'Una muestra de hielo del Cerro Tronador... y el director del Hotel Nahuel Huapi lo tapó todo.',
  },
  diary_lobby_dispatch: {
    title: 'Aviso de Evacuación Clavado',
    author: 'Rescate de Montaña de Gendarmería — Copia #2',
    dateLine: '15 de julio · 03:40 · Entrada Principal',
    body: [
      'DIRECTIVA DE CUARENTENA: Por orden de la gerencia del Hotel Nahuel Huapi, las Puertas Principales del Patio fueron cerradas con candado desde adentro hasta que amaine el temporal.',
      'Se indica a los huéspedes permanecer en el Comedor Patagónico y evitar la escalera de la cava. Solo el Director tiene la Llave Maestra del Patio.',
      'Escrito a las apuradas en lápiz al margen: "No le hagan caso a la campanilla. Si alguien golpea desde el sótano, no abran."',
    ],
    pickupComment: 'Se encerraron con candado adentro del Hotel Nahuel Huapi. Con razón se cortó la radio antes del alba.',
  },
  diary_west_housekeeper: {
    title: 'Nota de Mucamas — Ala B',
    author: 'Elena Vargas — Jefa de Mucamas',
    dateLine: '15 de julio · 00:55 · Pasillo de Madera Oeste',
    body: [
      'Cerramos la despensa de cocina después de que el subchef se desplomara al lado del horno. La fiebre le dio al revés: los labios se le pusieron grises y el aliento le salía como escarcha de cámara fría.',
      'Veinte minutos después se paró sin pulso y se le tiró encima al pobre Tomás en el pasillo. Lo empujamos hacia el comedor, pero la mitad de los huéspedes de la cena ya están tosiendo la misma bruma oscura.',
      'Si alguien llega al pasillo, no dejen que los agarren. Un buen empujón te da un segundo; un puñal te salva el pellejo.',
    ],
    pickupComment: 'Veinte minutos sin pulso y volvió a pararse. Ahora entiendo contra qué me estoy metiendo.',
  },
  diary_dining_botanist: {
    title: 'Apuntes Rotos de la Expedición',
    author: 'Dr. H. Lindholm — Botánico Glacial',
    dateLine: '15 de julio · 01:30 · Comedor Patagónico',
    body: [
      'El sello de contención se fisuró durante el descenso del glaciar. La espora antigua que dormía en el agua de deshielo es termófila: los hogares encendidos del Hotel Nahuel Huapi la despertaron en minutos.',
      'Al inhalarla, toma el control de los nervios motores mientras desploma la temperatura corporal para conservar el tejido. Los sedantes no hacen absolutamente nada.',
      'Las armas de fuego pueden neutralizarlos si apuntás firme y cuidás la munición. Dejo esta hoja en la Mesa 7; ya tengo los dedos demasiado entumecidos para sostener la lapicera.',
    ],
    pickupComment: 'Las chimeneas del hotel la despertaron. Al menos Lindholm confirmó que la 9mm los frena.',
  },
  diary_east_security: {
    title: 'Parte de Guardia Nocturna',
    author: 'Vigilador R. Méndez — Patrulla Nocturna',
    dateLine: '15 de julio · 02:15 · Galería de la Escalera Este',
    body: [
      'La luz parpadea en toda el ala este. El director Belgrano se atrincheró en el Estudio de Administración con la Llave Maestra del Patio para evitar que algún infectado baje por el camino hacia Bariloche.',
      'Antes de trabar la puerta de roble, se le cayó la Llave del Estudio de repuesto en el Comedor Patagónico durante el caos. Intenté ir a buscarla, pero el conserje ya no es él mismo.',
      'Me quedé sin balas en el revólver. Dejo este parte donde lo vea la patrulla de relevo.',
    ],
    pickupComment: 'Méndez aguantó todo lo que pudo. El estudio del director está al fondo de esta galería.',
  },
  diary_study_manager: {
    title: 'Último Memorándum del Director',
    author: 'Horacio Belgrano — Director, Hotel Nahuel Huapi',
    dateLine: '15 de julio · 03:50 · Estudio del Director',
    body: [
      'Acepté la plata de la expedición y guardé su cilindro fisurado en la cava tibia debajo del hogar del lobby. Cada alma dentro del Hotel Nahuel Huapi pesa sobre mi conciencia.',
      'Dejé la Llave Maestra del Patio sobre mi escritorio. Me tiemblan las manos y siento un calor insoportable aunque el fuego se apagó hace una hora — ya sé lo que me espera.',
      'Al gendarme que lea esto: llevate la llave, abrí las puertas de la Gran Recepción y avisá en Bariloche que cierren el paso antes del amanecer.',
    ],
    pickupComment: 'La confesión de Belgrano. Ya tengo toda la verdad — hora de salir y avisarle a Bariloche.',
  },
};

export const ENV_TEXT_ES: Record<string, { prompt: string; comments: string[] }> = {
  env_lobby_desk: {
    prompt: 'Examinar Mostrador de Recepción',
    comments: [
      'Una campanilla de bronce, un termo frío de mate y el libro de registro del Hotel Nahuel Huapi. Quien atendía de noche salió corriendo.',
      'El registro de cuero se corta de golpe en la Habitación 204 — la tinta está corrida como si hubieran tirado la lapicera.',
    ],
  },
  env_lobby_fireplace: {
    prompt: 'Examinar Hogar de Piedra',
    comments: [
      'Solo quedan brasas grises en el hogar. La madera huele a ciprés húmedo y a algo metálico y agrio por debajo.',
      'Un chiflón helado baja por la chimenea desde la cordillera. El poco calor que tenía este lobby desapareció hace rato.',
    ],
  },
  env_lobby_luggage: {
    prompt: 'Examinar Carro de Valijas Volcado',
    comments: [
      'Un carro de bronce del Hotel Nahuel Huapi tumbado de costado, con las valijas reventadas sobre las lajas.',
      'Alguien intentó escapar hacia las puertas principales y soltó todo en la corrida.',
    ],
  },
  env_lobby_chair: {
    prompt: 'Examinar Silla de Madera',
    comments: [
      'Marcas frescas de arrastre y manchas oscuras sobre la piedra. Alguien arrastró esta silla hacia el hogar en medio del pánico.',
    ],
  },
  env_lobby_pillar: {
    prompt: 'Examinar Columna de Ciprés',
    comments: [
      'Arañazos profundos y desesperados marcados en la madera barnizada, justo a la altura del hombro.',
    ],
  },
  env_lobby_window: {
    prompt: 'Mirar hacia la Tormenta',
    comments: [
      'La ventisca golpea la galería del Hotel Nahuel Huapi. Visibilidad cero hacia el lago — ningún móvil va a poder subir esta noche.',
    ],
  },
  env_west_table_1: {
    prompt: 'Examinar Mesa del Pasillo',
    comments: [
      'Un florero de porcelana hecho pedazos contra la pared. Rastros oscuros y pegajosos siguen hacia el oeste, rumbo al comedor.',
    ],
  },
  env_west_painting: {
    prompt: 'Examinar Cuadro Enmarcado',
    comments: [
      'Un óleo del Cerro Catedral en verano. El vidrio está astillado por un golpe fuerte.',
    ],
  },
  env_west_table_2: {
    prompt: 'Examinar Bandeja de Servicio',
    comments: [
      'Una bandeja plateada con empanadas intactas y una tetera helada. El servicio al cuarto nunca llegó arriba.',
    ],
  },
  env_dining_table_west: {
    prompt: 'Examinar Mesa del Banquete Oeste',
    comments: [
      'Vajilla fina y copas de cristal abandonadas a mitad de la cena. El vino tinto se secó oscuro sobre el mantel blanco.',
      'Varias sillas quedaron pateadas hacia atrás — nadie esperó el postre.',
    ],
  },
  env_dining_table_east: {
    prompt: 'Examinar Mesa del Banquete Este',
    comments: [
      'Cubiertos desparramados por la alfombra y una jarra caída de costado. La cena terminó en puro caos.',
    ],
  },
  env_dining_fireplace: {
    prompt: 'Examinar Hogar del Comedor',
    comments: [
      'El gran hogar de piedra está helado. Bordes chamuscados de papelería del Hotel Nahuel Huapi se retuercen entre las cenizas.',
    ],
  },
  env_dining_sideboard: {
    prompt: 'Examinar Aparador del Comedor',
    comments: [
      'Botellas de Malbec mendocino y una frapera deslustrada. Nada acá adentro sirve para frenar lo que anda suelto.',
    ],
  },
  env_east_portrait: {
    prompt: 'Examinar Retrato de Fundadores',
    comments: [
      'Un retrato severo de los fundadores del Hotel Nahuel Huapi, fechado en 1938. El revestimiento de cedro cruje con cada ráfaga.',
    ],
  },
  env_east_table: {
    prompt: 'Examinar Mesa de la Galería',
    comments: [
      'Un candelabro de bronce y una bufanda de lana empapada en nieve derretida. Alguien dejó sus cosas al correr hacia el este.',
    ],
  },
  env_east_chair: {
    prompt: 'Examinar Silla de Guardia',
    comments: [
      'Cruzada justo en la esquina de la galería — parece que el vigilador intentó vigilar la puerta del estudio desde acá.',
    ],
  },
  env_study_desk: {
    prompt: 'Examinar Escritorio del Director',
    comments: [
      'Libros contables, telegramas sin enviar y una radio de onda corta destrozada. Imposible comunicarse con el escuadrón en Bariloche.',
      'El cable del micrófono de la radio fue arrancado de cuajo.',
    ],
  },
  env_study_fireplace: {
    prompt: 'Examinar Hogar del Estudio',
    comments: [
      'Carbón cubierto de ceniza y olor leve a queroseno. Lo que bajaron del Cerro Tronador jamás debió entrar al Hotel Nahuel Huapi.',
    ],
  },
  env_study_table: {
    prompt: 'Examinar Mesa de Muestras',
    comments: [
      'Abrazaderas metálicas de transporte y un frasco de vidrio roto con bordes de escarcha gris. Todavía se siente el frío alrededor.',
    ],
  },
};
