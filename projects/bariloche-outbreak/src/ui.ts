import { DIARY_PAGES } from './hotelData';
import { DIARY_TEXT_ES, getUI, ITEM_CODE, ITEM_TEXT, type Lang } from './i18n';
import { GRID_COLS, GRID_ROWS, GridInventory, ITEM_CATALOG } from './inventory';
import type { DiaryPageDef, InventoryItem, ItemType, ScreenState } from './types';

export interface UICallbacks {
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onToggleInventory: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleLanguage: () => void;
  onToggleProMode?: () => void;
  onCloseNote: () => void;
  onLoadCheckpoint: () => void;
  onRestartGame: () => void;
  onUseItem: (item: InventoryItem) => void;
  onCombineItems: (idA: string, idB: string) => void;
  onMoveItem: (id: string, x: number, y: number) => void;
  onRotateItem: (id: string) => void;
  onDiscardItem: (id: string) => void;
  onInteract: () => void;
  onUiClick: () => void;
}

const MAG_CAPACITY = 12;

type EcgState = 'fine' | 'caution' | 'danger';

const ECG_TARGETS: Record<EcgState, { r: number; g: number; b: number; bpm: number; cycles: number }> = {
  fine: { r: 52, g: 211, b: 153, bpm: 64, cycles: 1.45 },
  caution: { r: 245, g: 158, b: 11, bpm: 98, cycles: 2.0 },
  danger: { r: 239, g: 68, b: 68, bpm: 138, cycles: 2.65 },
};

function getItemSvg(type: ItemType): string {
  switch (type) {
    case 'pistol':
      return `<svg viewBox="0 0 64 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 12H53V19H46L44 21H29L25 36H15L18 22H11L9 19V12Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <path d="M13 12V9H17V12M48 12V10H52V12" stroke="currentColor" stroke-width="1.8"/>
        <path d="M29 21H37L35 27H27.5" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M16 15.5H48" stroke="currentColor" stroke-width="1.3" stroke-opacity="0.7"/>
        <path d="M19 25L17.5 33" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.6"/>
      </svg>`;
    case 'ammo_9mm':
      return `<svg viewBox="0 0 64 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="7" width="32" height="22" rx="1.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2"/>
        <path d="M6 14H38" stroke="currentColor" stroke-width="1.4" stroke-opacity="0.75"/>
        <path d="M12 20H24M12 24H20" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.8"/>
        <path d="M44 14C44 10.5 45.8 8 47 8C48.2 8 50 10.5 50 14V28H44V14Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8"/>
        <path d="M53 14C53 10.5 54.8 8 56 8C57.2 8 59 10.5 59 14V28H53V14Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8"/>
        <path d="M43 28H51M52 28H60" stroke="currentColor" stroke-width="2"/>
      </svg>`;
    case 'dagger':
      return `<svg viewBox="0 0 36 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 5L24 19L22 41H14L12 19L18 5Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <path d="M18 11V39" stroke="currentColor" stroke-width="1.4" stroke-opacity="0.75"/>
        <path d="M8 41H28V45H8V41Z" fill="currentColor" fill-opacity="0.45" stroke="currentColor" stroke-width="1.6"/>
        <path d="M15 45H21V56L18 59L15 56V45Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8"/>
      </svg>`;
    case 'first_aid':
      return `<svg viewBox="0 0 36 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="13" y="7" width="10" height="7" rx="1" stroke="currentColor" stroke-width="1.8"/>
        <path d="M11 18L13 14H23L25 18V55C25 56.6 23.6 58 22 58H14C12.4 58 11 56.6 11 55V18Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2"/>
        <path d="M18 27V43M13 35H23" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/>
        <path d="M11 22H25M11 49H25" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.55"/>
      </svg>`;
    case 'yerba':
      return `<img src="assets/art/yerba_mate_pack.jpg" alt="Yerba Mate" style="width:100%;height:100%;object-fit:contain;border-radius:3px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.65));"/>`;
    case 'mate':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="21" cy="28" r="10" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2"/>
        <ellipse cx="21" cy="19.5" rx="7" ry="2" stroke="currentColor" stroke-width="1.5"/>
        <path d="M24 20L32 9" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
      </svg>`;
    case 'mate_yerba':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="21" cy="28" r="10" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2"/>
        <ellipse cx="21" cy="19.5" rx="7.2" ry="2.4" fill="currentColor" fill-opacity="0.5" stroke="currentColor" stroke-width="1.5"/>
        <path d="M24 20L32 9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'termo':
    case 'termo_hot':
      return `<svg viewBox="0 0 36 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="10" y="10" width="14" height="44" rx="4" fill="currentColor" fill-opacity="${type === 'termo_hot' ? '0.36' : '0.16'}" stroke="currentColor" stroke-width="2"/>
        <rect x="12" y="5" width="10" height="5" rx="1.5" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.5"/>
        <path d="M24 20H28V38H24" stroke="currentColor" stroke-width="1.8"/>
        ${type === 'termo_hot' ? '<path d="M14 30H20M14 36H20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' : ''}
      </svg>`;
    case 'kettle':
    case 'kettle_hot':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        ${type === 'kettle_hot' ? '<path d="M16 10C15 7 17 5 16 3M24 9C23 6 25 4 24 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' : ''}
        <path d="M11 26C11 19 15 15 21 15C27 15 31 19 31 26L30 34H12L11 26Z" fill="currentColor" fill-opacity="${type === 'kettle_hot' ? '0.38' : '0.18'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <path d="M15 15C15 10 27 10 27 15" stroke="currentColor" stroke-width="1.9"/>
        <path d="M31 24L38 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'mate_ready':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16 12C15 9 17 7 16 5M22 11C21 8 23 6 22 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.85"/>
        <circle cx="21" cy="27" r="10.5" fill="currentColor" fill-opacity="0.34" stroke="currentColor" stroke-width="2"/>
        <ellipse cx="21" cy="18.5" rx="7.5" ry="2.2" fill="currentColor" fill-opacity="0.4" stroke="currentColor" stroke-width="1.5"/>
        <path d="M24 19L33 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;
    case 'study_key':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="15" cy="17" r="7.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2.2"/>
        <circle cx="15" cy="17" r="2.5" stroke="currentColor" stroke-width="1.5"/>
        <path d="M20.5 22.5L35 37M28 30L32 26M32 34L36 30" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;
    case 'master_key':
      return `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 14L14 10L17 15L22 9L27 15L30 10L36 14L31 21H13L8 14Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M22 21V38M22 31H29M22 36H27" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="22" cy="16.5" r="2" fill="currentColor"/>
      </svg>`;
  }
}

function getItemCategory(type: ItemType, lang: Lang): { label: string; cls: string } {
  const t = getUI(lang);
  switch (type) {
    case 'pistol':
      return { label: t.catWeapon, cls: 'cat-weapon' };
    case 'ammo_9mm':
      return { label: t.catAmmo, cls: 'cat-ammo' };
    case 'dagger':
      return { label: t.catDefense, cls: 'cat-defense' };
    case 'first_aid':
    case 'yerba':
    case 'mate':
    case 'termo':
    case 'termo_hot':
    case 'kettle':
    case 'kettle_hot':
    case 'mate_yerba':
    case 'mate_ready':
      return { label: t.catMedical, cls: 'cat-medical' };
    case 'study_key':
    case 'master_key':
      return { label: t.catKey, cls: 'cat-key' };
  }
}

export class GameUI {
  private cb: UICallbacks;
  private lang: Lang = 'en';
  private isReady = false;
  private isMuted = false;

  // Screens & atmospheric overlays
  private titleScreen = document.getElementById('title-screen')!;
  private hud = document.getElementById('hud')!;
  private invModal = document.getElementById('inventory-modal')!;
  private noteModal = document.getElementById('note-modal')!;
  private pauseModal = document.getElementById('pause-modal')!;
  private gameOverModal = document.getElementById('gameover-modal')!;
  private victoryModal = document.getElementById('victory-modal')!;
  private vignette = document.getElementById('vignette-overlay')!;
  private damageVignette = document.getElementById('damage-vignette');
  private doorFade = document.getElementById('door-fade')!;
  private doorFadeEyebrow = document.getElementById('door-fade-eyebrow');
  private doorFadeRoom = document.getElementById('door-fade-room');

  // Title controls
  private titleTapeMeta = document.getElementById('title-tape-meta');
  private titleEyebrow = document.querySelector('#title-screen .title-eyebrow')!;
  private titleSubtitle = document.querySelector('#title-screen .title-subtitle')!;
  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  private btnTitleLang = document.getElementById('btn-title-lang') as HTMLButtonElement;
  private btnTitlePro = document.getElementById('btn-title-pro') as HTMLButtonElement | null;
  private proMode = false;
  private titleHint = document.getElementById('title-controls-hint')!;

  // HUD elements
  private roomNameEl = document.getElementById('hud-room-name')!;
  private objectiveEl = document.getElementById('hud-objective')!;
  private btnHudInv = document.getElementById('btn-hud-inventory') as HTMLButtonElement;
  private btnHudPause = document.getElementById('btn-hud-pause') as HTMLButtonElement;
  private btnHudPro = document.getElementById('btn-hud-pro') as HTMLButtonElement | null;
  private btnHudLang = document.getElementById('btn-hud-lang') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-hud-mute') as HTMLButtonElement;
  private checkpointToast = document.getElementById('checkpoint-toast')!;
  private checkpointToastText = document.getElementById('checkpoint-toast-text')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactPromptText = document.getElementById('interact-prompt-text')!;
  private focusReticle = document.getElementById('focus-reticle');
  private focusReticleTag = document.getElementById('focus-reticle-tag');
  private focusPill = document.getElementById('hud-focus-pill');
  private focusPillLabel = document.getElementById('hud-focus-label');
  private focusPillFill = document.getElementById('hud-focus-fill');
  private statusBanner = document.getElementById('status-banner')!;
  private subtitleBox = document.getElementById('protagonist-subtitle')!;
  private subtitleSpeaker = document.querySelector('#protagonist-subtitle .subtitle-speaker')!;
  private subtitleText = document.getElementById('protagonist-subtitle-text')!;
  private grabPrompt = document.getElementById('grab-prompt')!;
  private grabPromptTitle = document.getElementById('grab-prompt-title')!;
  private grabPromptAction = document.getElementById('grab-prompt-action')!;
  private grabBarFill = document.getElementById('grab-bar-fill')!;
  private weaponCardEl = document.getElementById('hud-weapon-card');
  private weaponNameEl = document.querySelector('.weapon-name')!;
  private ammoMagEl = document.getElementById('hud-ammo-mag')!;
  private ammoReserveEl = document.getElementById('hud-ammo-reserve')!;
  private ammoStatusEl = document.getElementById('hud-ammo-status')!;
  private ammoPipsEl = document.getElementById('hud-ammo-pips');
  private daggerBadge = document.getElementById('hud-dagger-badge')!;

  // ECG canvases & readouts
  private hudEcgCard = document.getElementById('hud-ecg-card')!;
  private invEcgWrap = document.getElementById('inv-ecg-wrap');
  private hudEcgCanvas = document.getElementById('hud-ecg-canvas') as HTMLCanvasElement;
  private invEcgCanvas = document.getElementById('inv-ecg-canvas') as HTMLCanvasElement;
  private hudEcgStatus = document.getElementById('hud-ecg-status')!;
  private hudEcgBpm = document.getElementById('hud-ecg-bpm');
  private hudHpNum = document.getElementById('hud-hp-num')!;
  private invEcgStatus = document.getElementById('inv-ecg-status')!;

  // Inventory elements
  private invLatchCode = document.getElementById('inv-latch-code');
  private invHeaderTitle = document.querySelector('#inventory-modal .inv-header h2')!;
  private invHeaderSub = document.querySelector('#inventory-modal .inv-sub')!;
  private btnInvClose = document.getElementById('btn-inv-close') as HTMLButtonElement;
  private btnTabGear = document.getElementById('btn-inv-tab-gear') as HTMLButtonElement;
  private btnTabFiles = document.getElementById('btn-inv-tab-files') as HTMLButtonElement;
  private invGearPanel = document.getElementById('inv-gear-panel')!;
  private invFilesPanel = document.getElementById('inv-files-panel')!;
  private invFilesList = document.getElementById('inv-files-list')!;
  private invFileEyebrow = document.getElementById('inv-file-eyebrow')!;
  private invFileTitle = document.getElementById('inv-file-title')!;
  private invFileMeta = document.getElementById('inv-file-meta')!;
  private invFileContent = document.getElementById('inv-file-content')!;
  private invGridEl = document.getElementById('inv-grid')!;
  private invModeHint = document.getElementById('inv-mode-hint')!;
  private invInspectorArt = document.getElementById('inv-inspector-art');
  private invItemBadge = document.getElementById('inv-item-badge');
  private invTitleEl = document.getElementById('inv-item-title')!;
  private invMetaEl = document.getElementById('inv-item-meta')!;
  private invDescEl = document.getElementById('inv-item-desc')!;
  private btnInvUse = document.getElementById('btn-inv-use') as HTMLButtonElement;
  private btnInvCombine = document.getElementById('btn-inv-combine') as HTMLButtonElement;
  private btnInvMove = document.getElementById('btn-inv-move') as HTMLButtonElement;
  private btnInvRotate = document.getElementById('btn-inv-rotate') as HTMLButtonElement;
  private btnInvDiscard = document.getElementById('btn-inv-discard') as HTMLButtonElement;

  // Note modal elements
  private paperStamps = Array.from(document.querySelectorAll('.paper-stamp'));
  private noteEyebrow = document.getElementById('note-eyebrow')!;
  private noteTitle = document.getElementById('note-title')!;
  private noteMeta = document.getElementById('note-meta')!;
  private noteBody = document.getElementById('note-body')!;
  private noteSavedHint = document.querySelector('#note-modal .note-saved-hint')!;
  private btnNoteClose = document.getElementById('btn-note-close') as HTMLButtonElement;

  // Pause / Game Over / Victory elements
  private pauseTitleEl = document.querySelector('#pause-modal h2')!;
  private pauseControlsNoteEl = document.querySelector('#pause-modal .settings-note')!;
  private btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
  private btnPauseLang = document.getElementById('btn-pause-lang') as HTMLButtonElement;
  private btnPauseCheckpoint = document.getElementById('btn-pause-checkpoint') as HTMLButtonElement;
  private btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;
  private gameoverTitleEl = document.querySelector('#gameover-modal .gameover-title')!;
  private gameoverCopyEl = document.querySelector('#gameover-modal .modal-copy')!;
  private btnRetryCheckpoint = document.getElementById('btn-retry-checkpoint') as HTMLButtonElement;
  private btnGameoverRestart = document.getElementById('btn-gameover-restart') as HTMLButtonElement;
  private victoryEyebrowEl = document.querySelector('#victory-modal .title-eyebrow')!;
  private victoryTitleEl = document.querySelector('#victory-modal .victory-title')!;
  private victorySummaryEl = document.getElementById('victory-summary')!;
  private victoryStatsEl = document.getElementById('victory-stats')!;
  private btnVictoryReplay = document.getElementById('btn-victory-replay') as HTMLButtonElement;

  // UI state
  private selectedId: string | null = null;
  private invMode: 'inspect' | 'move' | 'combine' = 'inspect';
  private invTab: 'gear' | 'files' = 'gear';
  private selectedDiaryId: string | null = null;
  private activeNote: DiaryPageDef | null = null;
  private statusTimer = 0;
  private subtitleTimer = 0;
  private checkpointTimer = 0;

  // Diegetic ECG & blood-vignette telemetry
  private ecgSweep = 0.72; // Start partway across sweep so first frame has a rich glowing trail
  private ecgBeatPhase = 0;
  private ecgColor = { r: 52, g: 211, b: 153 };
  private ecgBpm = 64;
  private ecgSpike = 0;
  private damageFlash = 0;
  private lastHp = 100;
  private lastRoomTitle = '';
  private titleClockSec = 0;
  private lastTitleSecShown = -1;

  // Focus-aim & crit flash state
  private aimActive = false;
  private aimFocus = 0;
  private aimLocked = false;
  private aimHasScreenPos = false;
  private critFlashTimer = 0;
  private critFlashIsKill = false;

  // Magazine pip cache
  private ammoPips: HTMLSpanElement[] = [];

  private lastInventory: GridInventory | null = null;
  private lastMagAmmo = MAG_CAPACITY;
  private lastCollectedDiaries: Set<string> = new Set();

  constructor(cb: UICallbacks, initialLang: Lang = 'es') {
    this.cb = cb;
    this.lang = initialLang;
    this.initAmmoPips();
    this.bindEvents();
    this.applyStaticTranslations();
  }

  private initAmmoPips(): void {
    if (!this.ammoPipsEl) return;
    this.ammoPipsEl.innerHTML = '';
    this.ammoPips = [];
    for (let i = 0; i < MAG_CAPACITY; i++) {
      const pip = document.createElement('span');
      pip.className = 'ammo-pip loaded';
      this.ammoPipsEl.appendChild(pip);
      this.ammoPips.push(pip);
    }
  }

  setLanguage(lang: Lang): void {
    this.lang = lang;
    this.applyStaticTranslations();
    if (this.activeNote) {
      this.renderNoteContent(this.activeNote);
    }
    if (this.lastInventory) {
      this.renderInventory(this.lastInventory, this.lastMagAmmo, this.lastCollectedDiaries);
    }
  }

  private applyStaticTranslations(): void {
    const t = getUI(this.lang);
    document.documentElement.lang = this.lang === 'es' ? 'es-AR' : 'en-US';

    this.titleEyebrow.textContent = t.titleEyebrow;
    this.titleSubtitle.innerHTML = t.titleSubtitleHtml;
    this.btnStart.textContent = this.isReady ? t.btnStart : t.btnLoading;
    this.btnContinue.textContent = t.btnContinue;
    this.btnTitleLang.textContent = this.lang === 'es' ? 'IDIOMA: ES (ARG)' : 'LANG: EN (US)';
    this.updateProModeLabels();

    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    this.titleHint.innerHTML = coarse ? t.controlsTouchHtml : t.controlsDesktopHtml;

    if (this.doorFadeEyebrow) {
      this.doorFadeEyebrow.textContent = t.doorFadeEyebrow;
    }

    this.btnHudInv.textContent = t.hudCaseBtn;
    this.btnHudPause.textContent = t.hudMenuBtn;
    this.btnHudLang.textContent = t.langButtonLabel;
    this.btnMute.textContent = this.isMuted ? t.sfxOff : t.sfxOn;

    this.weaponNameEl.textContent = t.weaponName;
    this.daggerBadge.textContent = t.daggerReady;
    this.subtitleSpeaker.textContent = t.speakerGendarme;

    if (this.invLatchCode) {
      this.invLatchCode.textContent = t.caseLatchCode;
    }
    for (const stamp of this.paperStamps) {
      stamp.textContent = t.paperStamp;
    }

    this.invHeaderTitle.textContent = t.invHeader;
    this.invHeaderSub.textContent = t.invSub;
    this.btnTabGear.textContent = t.invTabGear;
    this.btnTabFiles.textContent = t.invTabFiles(this.lastCollectedDiaries.size, DIARY_PAGES.length);
    this.btnInvClose.textContent = t.invClose;
    this.btnInvRotate.textContent = t.invRotate;
    this.btnInvDiscard.textContent = t.invDiscard;
    this.invFileEyebrow.textContent = t.filesEyebrow;
    this.noteSavedHint.textContent = t.noteSavedHint;
    this.btnNoteClose.textContent = t.noteCloseBtn;

    this.pauseTitleEl.textContent = t.pauseTitle;
    this.pauseControlsNoteEl.textContent = t.pauseControlsNote;
    this.btnResume.textContent = t.btnResume;
    this.btnPauseLang.textContent = t.langPauseLabel;
    this.btnPauseCheckpoint.textContent = t.btnLoadCheckpoint;
    this.btnPauseRestart.textContent = t.btnRestart;

    this.gameoverTitleEl.textContent = t.gameoverTitle;
    this.gameoverCopyEl.textContent = t.gameoverCopy;
    this.btnRetryCheckpoint.textContent = t.btnRetryCheckpoint;
    this.btnGameoverRestart.textContent = t.btnNewInvestigation;

    this.victoryEyebrowEl.textContent = t.victoryEyebrow;
    this.victoryTitleEl.textContent = t.victoryTitle;
    this.victorySummaryEl.textContent = t.victorySummary;
    this.btnVictoryReplay.textContent = t.btnPlayAgain;
  }

  private bindEvents(): void {
    this.btnStart.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onStartNew();
    });
    this.btnContinue.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onContinue();
    });
    this.btnTitleLang.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onToggleLanguage();
    });
    this.btnHudInv.addEventListener('click', () => {
      this.btnHudInv.blur();
      this.cb.onUiClick();
      this.cb.onToggleInventory();
    });
    this.btnHudPause.addEventListener('click', () => {
      this.btnHudPause.blur();
      this.cb.onUiClick();
      this.cb.onTogglePause();
    });
    this.btnHudLang.addEventListener('click', () => {
      this.btnHudLang.blur();
      this.cb.onUiClick();
      this.cb.onToggleLanguage();
    });
    this.btnTitlePro?.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onToggleProMode?.();
    });
    this.btnHudPro?.addEventListener('click', () => {
      this.btnHudPro?.blur();
      this.cb.onUiClick();
      this.cb.onToggleProMode?.();
    });
    this.btnMute.addEventListener('click', () => {
      this.btnMute.blur();
      this.cb.onToggleMute();
    });
    this.interactPrompt.addEventListener('click', (e) => {
      e.stopPropagation();
      this.interactPrompt.blur();
      this.cb.onInteract();
    });
    this.btnInvClose.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onToggleInventory();
    });
    this.btnTabGear.addEventListener('click', () => {
      this.cb.onUiClick();
      this.setInvTab('gear');
    });
    this.btnTabFiles.addEventListener('click', () => {
      this.cb.onUiClick();
      this.setInvTab('files');
    });
    this.btnNoteClose.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onCloseNote();
    });
    this.btnResume.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onResume();
    });
    this.btnPauseLang.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onToggleLanguage();
    });
    this.btnPauseCheckpoint.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onLoadCheckpoint();
    });
    this.btnPauseRestart.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onRestartGame();
    });
    this.btnRetryCheckpoint.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onLoadCheckpoint();
    });
    this.btnGameoverRestart.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onRestartGame();
    });
    this.btnVictoryReplay.addEventListener('click', () => {
      this.cb.onUiClick();
      this.cb.onRestartGame();
    });

    // Inventory inspector buttons
    this.btnInvUse.addEventListener('click', () => {
      if (!this.selectedId) return;
      this.cb.onUiClick();
      const it = this.lastInventory?.items.find((x) => x.id === this.selectedId);
      if (it) this.cb.onUseItem(it);
    });
    this.btnInvCombine.addEventListener('click', () => {
      if (!this.selectedId) return;
      this.cb.onUiClick();
      this.invMode = this.invMode === 'combine' ? 'inspect' : 'combine';
      if (this.lastInventory) {
        this.renderInventory(this.lastInventory, this.lastMagAmmo, this.lastCollectedDiaries);
      }
    });
    this.btnInvMove.addEventListener('click', () => {
      if (!this.selectedId) return;
      this.cb.onUiClick();
      this.invMode = this.invMode === 'move' ? 'inspect' : 'move';
      if (this.lastInventory) {
        this.renderInventory(this.lastInventory, this.lastMagAmmo, this.lastCollectedDiaries);
      }
    });
    this.btnInvRotate.addEventListener('click', () => {
      if (!this.selectedId) return;
      this.cb.onUiClick();
      this.cb.onRotateItem(this.selectedId);
    });
    this.btnInvDiscard.addEventListener('click', () => {
      if (!this.selectedId) return;
      this.cb.onUiClick();
      this.cb.onDiscardItem(this.selectedId);
      this.selectedId = null;
      this.invMode = 'inspect';
    });
  }

  private setInvTab(tab: 'gear' | 'files'): void {
    this.invTab = tab;
    this.btnTabGear.classList.toggle('active', tab === 'gear');
    this.btnTabFiles.classList.toggle('active', tab === 'files');
    this.btnTabGear.setAttribute('aria-selected', String(tab === 'gear'));
    this.btnTabFiles.setAttribute('aria-selected', String(tab === 'files'));
    this.invGearPanel.classList.toggle('hidden', tab !== 'gear');
    this.invFilesPanel.classList.toggle('hidden', tab !== 'files');
    if (tab === 'files') {
      this.renderDiaryFilesTab();
    }
  }

  setReady(hasSavedCheckpoint: boolean): void {
    this.isReady = true;
    this.btnStart.disabled = false;
    this.btnStart.dataset.gate = 'ready';
    this.btnStart.textContent = getUI(this.lang).btnStart;
    this.btnContinue.classList.toggle('hidden', !hasSavedCheckpoint);
  }

  setScreen(screen: ScreenState): void {
    this.titleScreen.classList.toggle('hidden', screen !== 'title');
    this.hud.classList.toggle('hidden', screen !== 'playing');
    this.invModal.classList.toggle('hidden', screen !== 'inventory');
    this.noteModal.classList.toggle('hidden', screen !== 'note');
    this.pauseModal.classList.toggle('hidden', screen !== 'paused');
    this.gameOverModal.classList.toggle('hidden', screen !== 'gameover');
    this.victoryModal.classList.toggle('hidden', screen !== 'victory');
    if (screen !== 'inventory') {
      this.invMode = 'inspect';
    }
    if (screen !== 'note') {
      this.activeNote = null;
    }
    if (screen !== 'playing') {
      this.setAimFocus(false, 0, false);
      if (this.damageVignette) {
        this.damageVignette.style.setProperty('--blood-edge', '0');
        this.damageVignette.style.setProperty('--damage-flash', '0');
      }
    }
  }

  showNote(page: DiaryPageDef): void {
    this.activeNote = page;
    this.renderNoteContent(page);
  }

  private getLocalizedDiary(page: DiaryPageDef): {
    title: string;
    author: string;
    dateLine: string;
    body: string[];
  } {
    if (this.lang === 'es' && DIARY_TEXT_ES[page.id]) {
      return DIARY_TEXT_ES[page.id];
    }
    return {
      title: page.title,
      author: page.author,
      dateLine: page.dateLine,
      body: page.body,
    };
  }

  private renderNoteContent(page: DiaryPageDef): void {
    const t = getUI(this.lang);
    const loc = this.getLocalizedDiary(page);
    this.noteEyebrow.textContent = t.filesPageLabel(page.pageNumber, DIARY_PAGES.length);
    this.noteTitle.textContent = loc.title;
    this.noteMeta.textContent = `${loc.author} · ${loc.dateLine}`;
    this.noteBody.innerHTML = '';
    for (const para of loc.body) {
      const p = document.createElement('p');
      p.textContent = para;
      this.noteBody.appendChild(p);
    }
  }

  /** Classic RE dark frosted door transition with optional destination room nameplate. */
  setDoorFade(active: boolean, roomTitle?: string): void {
    if (active) {
      const cleanTitle = roomTitle?.trim() || '';
      if (this.doorFadeRoom) {
        this.doorFadeRoom.textContent = cleanTitle;
      }
      this.doorFade.classList.toggle('has-room', cleanTitle.length > 0);
      this.doorFade.classList.add('active');
    } else {
      this.doorFade.classList.remove('active');
    }
  }

  setRoomAndObjective(roomTitle: string, objectiveText: string): void {
    if (roomTitle !== this.lastRoomTitle) {
      this.lastRoomTitle = roomTitle;
      this.roomNameEl.classList.remove('room-entered');
      // Force reflow so room transition highlight replays cleanly
      void this.roomNameEl.offsetWidth;
      this.roomNameEl.classList.add('room-entered');
    }
    this.roomNameEl.textContent = roomTitle;
    this.objectiveEl.textContent = `${getUI(this.lang).objectivePrefix}${objectiveText}`;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    const t = getUI(this.lang);
    this.btnMute.textContent = muted ? t.sfxOff : t.sfxOn;
  }

  /** Update RE2-style Focus Aim reticle and tactical HUD focus indicator. */
  setAimFocus(
    active: boolean,
    focus: number,
    lockedOn = false,
    screenX?: number,
    screenY?: number
  ): void {
    const clampedFocus = Math.max(0, Math.min(1, Number.isFinite(focus) ? focus : 0));
    this.aimActive = active;
    this.aimFocus = clampedFocus;
    this.aimLocked = lockedOn;

    const hasPos =
      active &&
      typeof screenX === 'number' &&
      typeof screenY === 'number' &&
      Number.isFinite(screenX) &&
      Number.isFinite(screenY);
    this.aimHasScreenPos = hasPos;

    if (this.focusReticle && hasPos) {
      const pad = 28;
      const cx = Math.max(pad, Math.min(window.innerWidth - pad, screenX!));
      const cy = Math.max(pad, Math.min(window.innerHeight - pad, screenY!));
      this.focusReticle.style.left = `${Math.round(cx)}px`;
      this.focusReticle.style.top = `${Math.round(cy)}px`;
    }

    this.syncFocusVisuals();
  }

  /** Trigger immediate crimson blood-edge damage flash + brief ECG waveform spike. */
  triggerDamagePulse(intensity = 0.85): void {
    const clamped = Math.max(0.25, Math.min(1.0, intensity));
    this.damageFlash = Math.min(1.0, Math.max(this.damageFlash, clamped));
    this.ecgSpike = Math.min(1.25, Math.max(this.ecgSpike, clamped * 1.15));
  }

  /** Trigger crisp confirmation pulse on Focus-Aim headshot critical hit/kill. */
  triggerCritFlash(isKill = false): void {
    this.critFlashTimer = isKill ? 0.54 : 0.38;
    this.critFlashIsKill = isKill;
    this.syncFocusVisuals();
  }

  private syncFocusVisuals(): void {
    const t = getUI(this.lang);
    const critReady = this.aimFocus >= 0.96;
    const critFlashing = this.critFlashTimer > 0;
    const showPill = this.aimActive || critFlashing;

    if (this.focusPill) {
      this.focusPill.classList.toggle('hidden', !showPill);
      this.focusPill.classList.toggle('ready', critReady && this.aimActive);
      this.focusPill.classList.toggle('locked', this.aimLocked && this.aimActive);
      this.focusPill.classList.toggle('crit-flash', critFlashing);
      this.focusPill.classList.toggle('crit-kill', critFlashing && this.critFlashIsKill);
    }

    if (this.focusPillLabel) {
      if (critFlashing) {
        this.focusPillLabel.textContent = this.critFlashIsKill ? t.focusKillHit : t.focusCritHit;
      } else {
        this.focusPillLabel.textContent = critReady ? t.focusReady : t.focusAiming;
      }
    }

    if (this.focusPillFill) {
      const pct = critFlashing ? 100 : Math.round(this.aimFocus * 100);
      this.focusPillFill.style.width = `${pct}%`;
    }

    if (this.focusReticle) {
      const showReticle = (this.aimActive && this.aimHasScreenPos) || (critFlashing && this.aimHasScreenPos);
      this.focusReticle.classList.toggle('hidden', !showReticle);
      this.focusReticle.classList.toggle('ready', critReady);
      this.focusReticle.classList.toggle('locked', this.aimLocked);
      this.focusReticle.classList.toggle('crit-flash', critFlashing);
      this.focusReticle.classList.toggle('crit-kill', critFlashing && this.critFlashIsKill);
      // Smoothly tighten bracket spread from 1 (wide) -> 0 (locked tight)
      const spread = critFlashing ? 0 : Math.pow(1 - this.aimFocus, 0.85);
      this.focusReticle.style.setProperty('--spread', spread.toFixed(3));
    }

    if (this.focusReticleTag) {
      if (critFlashing) {
        this.focusReticleTag.textContent = this.critFlashIsKill ? t.focusKillHit : t.focusCritHit;
      } else if (critReady && this.aimLocked) {
        this.focusReticleTag.textContent = t.focusReady;
      } else {
        this.focusReticleTag.textContent = '';
      }
    }
  }

  updateWeaponHud(
    magAmmo: number,
    reserveAmmo: number,
    hasDagger: boolean,
    isReloading = false
  ): void {
    const t = getUI(this.lang);
    this.ammoMagEl.textContent = String(magAmmo);
    this.ammoReserveEl.textContent = String(reserveAmmo);
    this.daggerBadge.classList.toggle('hidden', !hasDagger);

    const isLow = magAmmo > 0 && magAmmo <= 3;
    const isEmpty = magAmmo === 0;
    this.ammoMagEl.classList.toggle('empty', isEmpty);
    this.ammoMagEl.classList.toggle('low', isLow);

    if (this.weaponCardEl) {
      this.weaponCardEl.classList.toggle('reloading', isReloading);
      this.weaponCardEl.classList.toggle('ammo-empty', isEmpty && !isReloading);
    }

    // Sync 12-round tactile magazine pip strip
    for (let i = 0; i < this.ammoPips.length; i++) {
      const pip = this.ammoPips[i];
      const loaded = i < magAmmo;
      pip.classList.toggle('loaded', loaded);
      pip.classList.toggle('low', loaded && isLow);
    }

    if (isReloading) {
      this.ammoStatusEl.textContent = t.ammoReloading;
      this.ammoStatusEl.className = 'ammo-status reloading';
    } else if (magAmmo === 0 && reserveAmmo > 0) {
      this.ammoStatusEl.textContent = t.ammoReloadHint;
      this.ammoStatusEl.className = 'ammo-status empty';
    } else if (magAmmo === 0 && reserveAmmo === 0) {
      this.ammoStatusEl.textContent = t.ammoEmpty;
      this.ammoStatusEl.className = 'ammo-status empty';
    } else if (magAmmo <= 3 && reserveAmmo > 0) {
      this.ammoStatusEl.textContent = t.ammoReloadHint;
      this.ammoStatusEl.className = 'ammo-status';
    } else {
      this.ammoStatusEl.className = 'ammo-status hidden';
    }
  }

  private updateProModeLabels(): void {
    if (this.btnTitlePro) {
      this.btnTitlePro.textContent =
        this.lang === 'es'
          ? this.proMode
            ? 'MODO: PRO (SIN AYUDAS)'
            : 'MODO: ESTÁNDAR'
          : this.proMode
            ? 'MODE: PRO (NO PROMPTS)'
            : 'MODE: STANDARD';
    }
    if (this.btnHudPro) {
      this.btnHudPro.textContent = this.proMode ? 'PRO' : this.lang === 'es' ? 'EST' : 'STD';
      this.btnHudPro.style.borderColor = this.proMode ? '#f59e0b' : '';
      this.btnHudPro.style.color = this.proMode ? '#fbbf24' : '';
    }
  }

  setProMode(enabled: boolean): void {
    this.proMode = enabled;
    this.updateProModeLabels();
    if (enabled) {
      this.interactPrompt.classList.add('hidden');
    }
  }

  setInteractPrompt(text: string | null, screenX?: number, screenY?: number): void {
    if (this.proMode || !text) {
      this.interactPrompt.classList.add('hidden');
      return;
    }
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const badge = document.getElementById('interact-key-badge');
    if (badge) {
      badge.textContent = coarse ? (this.lang === 'es' ? 'USAR' : 'TAP') : 'E';
    }
    this.interactPromptText.textContent = text;
    if (typeof screenX === 'number' && typeof screenY === 'number') {
      this.interactPrompt.style.left = `${Math.round(screenX)}px`;
      this.interactPrompt.style.top = `${Math.round(screenY)}px`;
    }
    this.interactPrompt.classList.remove('hidden');
  }

  setGrabPrompt(active: boolean, hasDagger: boolean, progress: number): void {
    this.grabPrompt.classList.toggle('hidden', !active);
    if (!active) return;
    const t = getUI(this.lang);
    if (hasDagger) {
      this.grabPromptTitle.textContent = t.grabDaggerTitle;
      this.grabPromptAction.textContent = t.grabDaggerAction;
    } else {
      this.grabPromptTitle.textContent = t.grabNoDaggerTitle;
      this.grabPromptAction.textContent = t.grabNoDaggerAction;
    }
    this.grabBarFill.style.width = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`;
  }

  showBanner(text: string, duration = 2.8): void {
    this.statusBanner.textContent = text;
    this.statusBanner.classList.remove('hidden');
    this.statusTimer = duration;
  }

  showSubtitle(text: string, duration = 4.4): void {
    this.subtitleText.textContent = `“${text}”`;
    this.subtitleBox.classList.remove('hidden');
    this.subtitleTimer = duration;
  }

  showCheckpointToast(text?: string): void {
    this.checkpointToastText.textContent = text || getUI(this.lang).checkpointSaved;
    this.checkpointToast.classList.add('visible');
    this.checkpointTimer = 2.6;
  }

  setVictoryStats(
    kills: number,
    elapsedSec: number,
    score: number,
    diariesFound: number,
    totalDiaries: number
  ): void {
    const mins = Math.floor(elapsedSec / 60);
    const secs = Math.floor(elapsedSec % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.victoryStatsEl.textContent = getUI(this.lang).victoryStats(
      timeStr,
      kills,
      diariesFound,
      totalDiaries,
      score
    );
  }

  tick(dt: number, hp: number, screen: ScreenState): void {
    const safeDt = Math.min(0.1, Math.max(0, dt));

    // Live title-screen security camera timestamp
    if (screen === 'title' && this.titleTapeMeta) {
      this.titleClockSec += safeDt;
      const totalSec = Math.floor(this.titleClockSec);
      if (totalSec !== this.lastTitleSecShown) {
        this.lastTitleSecShown = totalSec;
        const mins = 50 + Math.floor(totalSec / 60);
        const hrs = 3 + Math.floor(mins / 60);
        const mm = String(mins % 60).padStart(2, '0');
        const ss = String(totalSec % 60).padStart(2, '0');
        const hh = String(hrs % 24).padStart(2, '0');
        this.titleTapeMeta.textContent = `15 JUL · ${hh}:${mm}:${ss} · -11°C · CAM-01 LOBBY`;
      }
    }

    if (this.statusTimer > 0) {
      this.statusTimer -= safeDt;
      if (this.statusTimer <= 0) {
        this.statusBanner.classList.add('hidden');
      }
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= safeDt;
      if (this.subtitleTimer <= 0) {
        this.subtitleBox.classList.add('hidden');
      }
    }
    if (this.checkpointTimer > 0) {
      this.checkpointTimer -= safeDt;
      if (this.checkpointTimer <= 0) {
        this.checkpointToast.classList.remove('visible');
      }
    }
    if (this.critFlashTimer > 0) {
      this.critFlashTimer = Math.max(0, this.critFlashTimer - safeDt);
      if (this.critFlashTimer === 0) {
        this.syncFocusVisuals();
      }
    }

    // Automatic damage pulse fallback if HP drops during gameplay
    if (screen === 'playing' && hp < this.lastHp - 0.5 && this.damageFlash < 0.35) {
      const drop = this.lastHp - hp;
      this.triggerDamagePulse(Math.min(1.0, 0.48 + drop / 36));
    }
    this.lastHp = hp;

    // Decay transient hit flash & ECG shock spike
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - safeDt * 1.65);
    }
    if (this.ecgSpike > 0) {
      this.ecgSpike = Math.max(0, this.ecgSpike - safeDt * 2.4);
    }

    const t = getUI(this.lang);
    const state: EcgState = hp >= 70 ? 'fine' : hp >= 35 ? 'caution' : 'danger';
    const target = ECG_TARGETS[state];
    const label = state === 'fine' ? t.condFine : state === 'caution' ? t.condCaution : t.condDanger;

    // Smoothly interpolate monitor phosphor color & heart rate
    const blend = 1 - Math.exp(-safeDt * 5.2);
    this.ecgColor.r += (target.r - this.ecgColor.r) * blend;
    this.ecgColor.g += (target.g - this.ecgColor.g) * blend;
    this.ecgColor.b += (target.b - this.ecgColor.b) * blend;
    const targetBpm = target.bpm + this.ecgSpike * 28;
    this.ecgBpm += (targetBpm - this.ecgBpm) * blend;

    // Advance phosphor sweep & heartbeat pulse
    const sweepSpeed = state === 'fine' ? 0.38 : state === 'caution' ? 0.52 : 0.72;
    this.ecgSweep = (this.ecgSweep + safeDt * sweepSpeed) % 1;
    this.ecgBeatPhase = (this.ecgBeatPhase + safeDt * (this.ecgBpm / 60)) % 1;

    // Update tiered crimson blood-edge vignette
    const isPlaying = screen === 'playing';
    this.vignette.classList.toggle('caution', state === 'caution' && isPlaying);
    this.vignette.classList.toggle('danger', state === 'danger' && isPlaying);

    if (this.damageVignette) {
      let bloodEdge = 0;
      if (isPlaying) {
        if (hp < 35) {
          // Heartbeat-synced arterial pulse in Danger
          const beatPulse = Math.pow(Math.max(0, Math.sin(this.ecgBeatPhase * Math.PI * 2)), 4);
          const severity = Math.min(1, (35 - Math.max(0, hp)) / 35);
          bloodEdge = 0.44 + severity * 0.2 + beatPulse * 0.22;
        } else if (hp < 70) {
          const severity = (70 - hp) / 35;
          bloodEdge = 0.1 + severity * 0.24;
        }
      }
      this.damageVignette.style.setProperty('--blood-edge', bloodEdge.toFixed(3));
      this.damageVignette.style.setProperty(
        '--damage-flash',
        (isPlaying ? this.damageFlash : 0).toFixed(3)
      );
    }

    // Update ECG card status glow & BPM readout
    this.hudEcgCard.dataset.state = state;
    if (this.invEcgWrap) {
      this.invEcgWrap.dataset.state = state;
    }
    this.hudEcgStatus.textContent = label;
    this.hudEcgStatus.className = `ecg-status ${state}`;
    if (this.hudEcgBpm) {
      this.hudEcgBpm.textContent = `${Math.round(this.ecgBpm)} BPM`;
    }
    this.hudHpNum.textContent = `${Math.max(0, Math.round(hp))}%`;

    this.invEcgStatus.textContent = `${t.invConditionPrefix}${label}`;
    this.invEcgStatus.className = `ecg-status ${state}`;

    if (screen === 'playing') {
      this.drawEcg(this.hudEcgCanvas, state, target.cycles);
    } else if (screen === 'inventory') {
      this.drawEcg(this.invEcgCanvas, state, target.cycles);
    }
  }

  private sampleEcgWave(p: number, state: EcgState, xNorm: number): number {
    let yOff = 0;
    if (p > 0.12 && p < 0.2) {
      // P wave
      yOff = -Math.sin(((p - 0.12) / 0.08) * Math.PI) * 0.17;
    } else if (p >= 0.25 && p < 0.285) {
      // Q dip
      yOff = Math.sin(((p - 0.25) / 0.035) * Math.PI) * 0.22;
    } else if (p >= 0.285 && p < 0.335) {
      // R peak (sharp cardiac spike)
      yOff = -1.04 * Math.sin(((p - 0.285) / 0.05) * Math.PI);
    } else if (p >= 0.335 && p < 0.385) {
      // S trough
      yOff = 0.4 * Math.sin(((p - 0.335) / 0.05) * Math.PI);
    } else if (p >= 0.47 && p < 0.62) {
      // T wave
      yOff = -0.26 * Math.sin(((p - 0.47) / 0.15) * Math.PI);
    }

    // Subtle erratic baseline tremor in Danger or during damage shock
    if (state === 'danger') {
      yOff += Math.sin(xNorm * 47 + this.ecgSweep * 24) * 0.055;
    }
    if (this.ecgSpike > 0.04) {
      yOff += Math.sin(xNorm * 68 + this.ecgSweep * 38) * 0.18 * this.ecgSpike;
    }
    return yOff;
  }

  private drawEcg(canvas: HTMLCanvasElement, state: EcgState, cycles: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const r = Math.round(this.ecgColor.r);
    const g = Math.round(this.ecgColor.g);
    const b = Math.round(this.ecgColor.b);

    // Deep CRT phosphor backdrop with subtle tinted radial glow
    ctx.fillStyle = '#040806';
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.52, 4, w * 0.5, h * 0.52, w * 0.62);
    bgGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.12)`);
    bgGrad.addColorStop(1, 'rgba(2, 4, 3, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Clinical oscilloscope grid (major + minor ticks)
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 12) {
      ctx.strokeStyle = x % 36 === 0 ? `rgba(${r}, ${g}, ${b}, 0.16)` : `rgba(${r}, ${g}, ${b}, 0.065)`;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 11) {
      ctx.strokeStyle = y === 22 ? `rgba(${r}, ${g}, ${b}, 0.15)` : `rgba(${r}, ${g}, ${b}, 0.06)`;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }

    const mid = h * 0.58;
    const amp = state === 'danger' ? h * 0.41 : state === 'caution' ? h * 0.36 : h * 0.32;
    const headX = this.ecgSweep * w;
    const gapWidth = w * 0.08;

    const getY = (x: number): number => {
      const xNorm = x / w;
      const p = (xNorm * cycles) % 1;
      return mid + this.sampleEcgWave(p, state, xNorm) * amp;
    };

    // Draw phosphor-persistence segments across the sweep
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const step = 2;
    for (let x = 0; x < w - step; x += step) {
      // Distance behind scanhead wrapping cleanly around [0, w)
      const distBehind = (headX - x + w) % w;
      // Erase gap immediately ahead of the moving scanhead
      if (distBehind > w - gapWidth) continue;

      const trailFactor = 1 - distBehind / (w - gapWidth); // 1 near head, 0 far behind
      const alpha = 0.16 + Math.pow(trailFactor, 1.85) * 0.84;

      const y0 = getY(x);
      const y1 = getY(x + step);

      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = trailFactor > 0.82 ? 2.2 : 1.7;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + step, y1);
      ctx.stroke();
    }

    // Glowing phosphor scanhead cursor dot
    const headY = getY(headX);
    const halo = ctx.createRadialGradient(headX, headY, 0.5, headX, headY, 8);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    halo.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, 0.85)`);
    halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(headX, headY, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(headX, headY, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderDiaryFilesTab(): void {
    const t = getUI(this.lang);
    this.invFilesList.innerHTML = '';

    // Auto-select first collected diary if none selected
    if (!this.selectedDiaryId || !this.lastCollectedDiaries.has(this.selectedDiaryId)) {
      const firstFound = DIARY_PAGES.find((d) => this.lastCollectedDiaries.has(d.id));
      this.selectedDiaryId = firstFound ? firstFound.id : null;
    }

    for (const page of DIARY_PAGES) {
      const found = this.lastCollectedDiaries.has(page.id);
      const loc = this.getLocalizedDiary(page);
      const btn = document.createElement('button');
      btn.className = 'inv-file-item';
      if (!found) {
        btn.classList.add('locked');
        btn.disabled = true;
      }
      if (found && page.id === this.selectedDiaryId) {
        btn.classList.add('selected');
      }
      btn.innerHTML = `
        <span class="inv-file-item-num">${t.filesPageLabel(page.pageNumber, DIARY_PAGES.length)}</span>
        <span class="inv-file-item-title">${found ? loc.title : t.filesUndiscovered(page.pageNumber)}</span>
      `;
      if (found) {
        btn.addEventListener('click', () => {
          this.cb.onUiClick();
          this.selectedDiaryId = page.id;
          this.renderDiaryFilesTab();
        });
      }
      this.invFilesList.appendChild(btn);
    }

    const active = DIARY_PAGES.find(
      (d) => d.id === this.selectedDiaryId && this.lastCollectedDiaries.has(d.id)
    );
    if (active) {
      const loc = this.getLocalizedDiary(active);
      this.invFileEyebrow.textContent = t.filesPageLabel(active.pageNumber, DIARY_PAGES.length);
      this.invFileTitle.textContent = loc.title;
      this.invFileMeta.textContent = `${loc.author} · ${loc.dateLine}`;
      this.invFileContent.innerHTML = '';
      for (const para of loc.body) {
        const p = document.createElement('p');
        p.textContent = para;
        this.invFileContent.appendChild(p);
      }
    } else {
      this.invFileEyebrow.textContent = t.filesEyebrow;
      this.invFileTitle.textContent = t.filesNoneSelected;
      this.invFileMeta.textContent = t.filesNoneMeta;
      this.invFileContent.innerHTML = '';
    }
  }

  renderInventory(inv: GridInventory, magAmmo: number, collectedDiaries?: Set<string>): void {
    this.lastInventory = inv;
    this.lastMagAmmo = magAmmo;
    if (collectedDiaries) {
      this.lastCollectedDiaries = new Set(collectedDiaries);
    }
    const t = getUI(this.lang);
    this.btnTabFiles.textContent = t.invTabFiles(this.lastCollectedDiaries.size, DIARY_PAGES.length);

    if (this.invTab === 'files') {
      this.renderDiaryFilesTab();
    }

    if (this.selectedId && !inv.items.some((i) => i.id === this.selectedId)) {
      this.selectedId = null;
      this.invMode = 'inspect';
    }
    if (!this.selectedId && inv.items.length > 0) {
      this.selectedId = inv.items[0].id;
    }

    const selectedItem = inv.items.find((i) => i.id === this.selectedId) || null;
    this.invGridEl.innerHTML = '';

    const cellSize = window.innerWidth <= 900 || window.innerHeight <= 500 ? 46 : 56;
    const gap = 4;
    const pad = 6;

    // Background grid cells
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const cell = document.createElement('div');
        cell.className = 'inv-cell';
        if (
          this.invMode === 'move' &&
          selectedItem &&
          inv.canPlace(x, y, selectedItem.w, selectedItem.h, selectedItem.id)
        ) {
          cell.classList.add('drop-target');
          cell.addEventListener('click', () => {
            this.cb.onUiClick();
            this.cb.onMoveItem(selectedItem.id, x, y);
            this.invMode = 'inspect';
          });
        }
        this.invGridEl.appendChild(cell);
      }
    }

    // Item tiles positioned cleanly over the grid cells
    const itemStrings = ITEM_TEXT[this.lang];
    const itemCodes = ITEM_CODE[this.lang];
    for (const item of inv.items) {
      const def = ITEM_CATALOG[item.type];
      const loc = itemStrings[item.type];
      const codeLabel = itemCodes[item.type] || def.code;
      const cat = getItemCategory(item.type, this.lang);
      const tile = document.createElement('div');
      tile.className = `inv-item-tile ${cat.cls}`;
      if (item.w === 1 && item.h === 1) tile.classList.add('tile-compact');
      if (item.id === this.selectedId) tile.classList.add('selected');
      if (this.invMode === 'combine' && selectedItem && inv.canCombine(selectedItem, item)) {
        tile.classList.add('combine-candidate');
      }

      tile.style.left = `${pad + item.x * (cellSize + gap)}px`;
      tile.style.top = `${pad + item.y * (cellSize + gap)}px`;
      tile.style.width = `${item.w * cellSize + (item.w - 1) * gap}px`;
      tile.style.height = `${item.h * cellSize + (item.h - 1) * gap}px`;
      tile.style.setProperty('--item-accent', def.accentColor);

      const badge =
        item.type === 'pistol' ? `${magAmmo}/${MAG_CAPACITY}` : def.maxStack > 1 ? `×${item.qty}` : '';
      tile.innerHTML = `
        <div class="inv-tile-top">
          <div class="inv-tile-icon">${codeLabel}</div>
          ${badge ? `<div class="inv-tile-qty">${badge}</div>` : ''}
        </div>
        <div class="inv-tile-art" style="color:${def.accentColor}">${getItemSvg(item.type)}</div>
        <div class="inv-tile-label" title="${loc.name}">${loc.shortLabel}</div>
      `;

      tile.addEventListener('click', () => {
        this.cb.onUiClick();
        if (this.invMode === 'combine' && selectedItem && item.id !== selectedItem.id) {
          this.cb.onCombineItems(selectedItem.id, item.id);
          this.invMode = 'inspect';
          return;
        }
        this.selectedId = item.id;
        this.invMode = 'inspect';
        this.renderInventory(inv, magAmmo, this.lastCollectedDiaries);
      });

      this.invGridEl.appendChild(tile);
    }

    // Update inspector panel
    this.btnInvRotate.textContent = t.invRotate;
    this.btnInvDiscard.textContent = t.invDiscard;
    if (selectedItem) {
      const def = ITEM_CATALOG[selectedItem.type];
      const loc = itemStrings[selectedItem.type];
      const cat = getItemCategory(selectedItem.type, this.lang);
      if (this.invInspectorArt) {
        this.invInspectorArt.innerHTML = getItemSvg(selectedItem.type);
        this.invInspectorArt.style.color = def.accentColor;
        this.invInspectorArt.style.borderColor = def.accentColor;
      }
      if (this.invItemBadge) {
        this.invItemBadge.textContent = cat.label;
        this.invItemBadge.className = `inv-item-badge ${cat.cls}`;
      }
      this.invTitleEl.textContent = loc.name;
      const qtyStr =
        selectedItem.type === 'pistol'
          ? t.invLoadedMeta(magAmmo, MAG_CAPACITY)
          : def.maxStack > 1
          ? t.invQtyMeta(selectedItem.qty, def.maxStack)
          : t.invSingleUnit;
      this.invMetaEl.textContent = `${t.invSlotsLabel(selectedItem.w, selectedItem.h)} · ${qtyStr}`;
      this.invDescEl.textContent = loc.description;

      const reserve = inv.getTotalAmmo();
      if (selectedItem.type === 'pistol') {
        const canReload = magAmmo < MAG_CAPACITY && reserve > 0;
        this.btnInvUse.disabled = !canReload;
        this.btnInvUse.textContent =
          magAmmo >= MAG_CAPACITY
            ? t.invMagFullBtn
            : reserve <= 0
            ? t.invNoReserveBtn
            : t.invReloadPistol;
      } else if (selectedItem.type === 'ammo_9mm') {
        const canLoad = magAmmo < MAG_CAPACITY && selectedItem.qty > 0;
        this.btnInvUse.disabled = !canLoad;
        this.btnInvUse.textContent = magAmmo >= MAG_CAPACITY ? t.invMagFullBtn : t.invLoadAmmo;
      } else {
        this.btnInvUse.disabled = !def.usable;
        this.btnInvUse.textContent = t.invUseItem;
      }

      const hasCombineTarget = inv.items.some((other) => inv.canCombine(selectedItem, other));
      this.btnInvCombine.disabled = !hasCombineTarget;
      this.btnInvCombine.textContent = this.invMode === 'combine' ? t.invCancelCombine : t.invCombine;
      this.btnInvMove.disabled = false;
      this.btnInvMove.textContent = this.invMode === 'move' ? t.invCancelMove : t.invMove;
      this.btnInvRotate.disabled = selectedItem.w === selectedItem.h;
      this.btnInvDiscard.disabled = !def.discardable;
    } else {
      if (this.invInspectorArt) {
        this.invInspectorArt.innerHTML = '';
        this.invInspectorArt.style.color = '';
        this.invInspectorArt.style.borderColor = '';
      }
      if (this.invItemBadge) {
        this.invItemBadge.textContent = t.catEmpty;
        this.invItemBadge.className = 'inv-item-badge cat-empty';
      }
      this.invTitleEl.textContent = t.invNoItem;
      this.invMetaEl.textContent = t.invGridMeta;
      this.invDescEl.textContent = t.invEmptyDesc;
      this.btnInvUse.disabled = true;
      this.btnInvUse.textContent = t.invUseItem;
      this.btnInvCombine.disabled = true;
      this.btnInvCombine.textContent = t.invCombine;
      this.btnInvMove.disabled = true;
      this.btnInvMove.textContent = t.invMove;
      this.btnInvRotate.disabled = true;
      this.btnInvDiscard.disabled = true;
    }

    if (this.invMode === 'move') {
      this.invModeHint.textContent = t.invHintMove;
    } else if (this.invMode === 'combine') {
      this.invModeHint.textContent = t.invHintCombine;
    } else {
      this.invModeHint.textContent = t.invHintDefault;
    }
  }
}
