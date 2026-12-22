import { DIARY_PAGES } from './hotelData';
import { DIARY_TEXT_ES, getUI, ITEM_TEXT, type Lang } from './i18n';
import { GRID_COLS, GRID_ROWS, GridInventory, ITEM_CATALOG } from './inventory';
import type { DiaryPageDef, InventoryItem, ScreenState } from './types';

export interface UICallbacks {
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onToggleInventory: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleLanguage: () => void;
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

export class GameUI {
  private cb: UICallbacks;
  private lang: Lang = 'en';
  private isReady = false;
  private isMuted = false;

  // Screens
  private titleScreen = document.getElementById('title-screen')!;
  private hud = document.getElementById('hud')!;
  private invModal = document.getElementById('inventory-modal')!;
  private noteModal = document.getElementById('note-modal')!;
  private pauseModal = document.getElementById('pause-modal')!;
  private gameOverModal = document.getElementById('gameover-modal')!;
  private victoryModal = document.getElementById('victory-modal')!;
  private vignette = document.getElementById('vignette-overlay')!;
  private doorFade = document.getElementById('door-fade')!;

  // Title controls
  private titleEyebrow = document.querySelector('#title-screen .title-eyebrow')!;
  private titleSubtitle = document.querySelector('#title-screen .title-subtitle')!;
  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  private btnTitleLang = document.getElementById('btn-title-lang') as HTMLButtonElement;
  private titleHint = document.getElementById('title-controls-hint')!;

  // HUD elements
  private roomNameEl = document.getElementById('hud-room-name')!;
  private objectiveEl = document.getElementById('hud-objective')!;
  private btnHudInv = document.getElementById('btn-hud-inventory') as HTMLButtonElement;
  private btnHudPause = document.getElementById('btn-hud-pause') as HTMLButtonElement;
  private btnHudLang = document.getElementById('btn-hud-lang') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-hud-mute') as HTMLButtonElement;
  private checkpointToast = document.getElementById('checkpoint-toast')!;
  private checkpointToastText = document.getElementById('checkpoint-toast-text')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactPromptText = document.getElementById('interact-prompt-text')!;
  private statusBanner = document.getElementById('status-banner')!;
  private subtitleBox = document.getElementById('protagonist-subtitle')!;
  private subtitleSpeaker = document.querySelector('#protagonist-subtitle .subtitle-speaker')!;
  private subtitleText = document.getElementById('protagonist-subtitle-text')!;
  private grabPrompt = document.getElementById('grab-prompt')!;
  private grabPromptTitle = document.getElementById('grab-prompt-title')!;
  private grabPromptAction = document.getElementById('grab-prompt-action')!;
  private grabBarFill = document.getElementById('grab-bar-fill')!;
  private weaponNameEl = document.querySelector('.weapon-name')!;
  private ammoMagEl = document.getElementById('hud-ammo-mag')!;
  private ammoReserveEl = document.getElementById('hud-ammo-reserve')!;
  private ammoStatusEl = document.getElementById('hud-ammo-status')!;
  private daggerBadge = document.getElementById('hud-dagger-badge')!;

  // ECG canvases
  private hudEcgCanvas = document.getElementById('hud-ecg-canvas') as HTMLCanvasElement;
  private invEcgCanvas = document.getElementById('inv-ecg-canvas') as HTMLCanvasElement;
  private hudEcgStatus = document.getElementById('hud-ecg-status')!;
  private hudHpNum = document.getElementById('hud-hp-num')!;
  private invEcgStatus = document.getElementById('inv-ecg-status')!;

  // Inventory elements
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
  private invTitleEl = document.getElementById('inv-item-title')!;
  private invMetaEl = document.getElementById('inv-item-meta')!;
  private invDescEl = document.getElementById('inv-item-desc')!;
  private btnInvUse = document.getElementById('btn-inv-use') as HTMLButtonElement;
  private btnInvCombine = document.getElementById('btn-inv-combine') as HTMLButtonElement;
  private btnInvMove = document.getElementById('btn-inv-move') as HTMLButtonElement;
  private btnInvRotate = document.getElementById('btn-inv-rotate') as HTMLButtonElement;
  private btnInvDiscard = document.getElementById('btn-inv-discard') as HTMLButtonElement;

  // Note modal elements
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
  private ecgPhase = 0;
  private statusTimer = 0;
  private subtitleTimer = 0;
  private checkpointTimer = 0;

  private lastInventory: GridInventory | null = null;
  private lastMagAmmo = 12;
  private lastCollectedDiaries: Set<string> = new Set();

  constructor(cb: UICallbacks, initialLang: Lang = 'es') {
    this.cb = cb;
    this.lang = initialLang;
    this.bindEvents();
    this.applyStaticTranslations();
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

    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    this.titleHint.innerHTML = coarse ? t.controlsTouchHtml : t.controlsDesktopHtml;

    this.btnHudInv.textContent = t.hudCaseBtn;
    this.btnHudPause.textContent = t.hudMenuBtn;
    this.btnHudLang.textContent = t.langButtonLabel;
    this.btnMute.textContent = this.isMuted ? t.sfxOff : t.sfxOn;

    this.weaponNameEl.textContent = t.weaponName;
    this.daggerBadge.textContent = t.daggerReady;
    this.subtitleSpeaker.textContent = t.speakerGendarme;

    this.invHeaderTitle.textContent = t.invHeader;
    this.invHeaderSub.textContent = t.invSub;
    this.btnTabGear.textContent = t.invTabGear;
    this.btnTabFiles.textContent = t.invTabFiles(this.lastCollectedDiaries.size, DIARY_PAGES.length);
    this.btnInvClose.textContent = t.invClose;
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

  setDoorFade(active: boolean): void {
    this.doorFade.classList.toggle('active', active);
  }

  setRoomAndObjective(roomTitle: string, objectiveText: string): void {
    this.roomNameEl.textContent = roomTitle;
    this.objectiveEl.textContent = `${getUI(this.lang).objectivePrefix}${objectiveText}`;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    const t = getUI(this.lang);
    this.btnMute.textContent = muted ? t.sfxOff : t.sfxOn;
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

    this.ammoMagEl.classList.toggle('empty', magAmmo === 0);
    this.ammoMagEl.classList.toggle('low', magAmmo > 0 && magAmmo <= 3);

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

  setInteractPrompt(text: string | null, screenX?: number, screenY?: number): void {
    if (!text) {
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
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        this.statusBanner.classList.add('hidden');
      }
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.subtitleBox.classList.add('hidden');
      }
    }
    if (this.checkpointTimer > 0) {
      this.checkpointTimer -= dt;
      if (this.checkpointTimer <= 0) {
        this.checkpointToast.classList.remove('visible');
      }
    }

    const t = getUI(this.lang);
    const state = hp >= 70 ? 'fine' : hp >= 35 ? 'caution' : 'danger';
    const label = state === 'fine' ? t.condFine : state === 'caution' ? t.condCaution : t.condDanger;
    const color = state === 'fine' ? '#34d399' : state === 'caution' ? '#f59e0b' : '#ef4444';
    const speed = state === 'fine' ? 1.15 : state === 'caution' ? 1.75 : 2.55;

    this.ecgPhase = (this.ecgPhase + dt * speed) % 1;
    this.vignette.classList.toggle('danger', state === 'danger' && screen === 'playing');

    this.hudEcgStatus.textContent = label;
    this.hudEcgStatus.className = `ecg-status ${state}`;
    this.hudHpNum.textContent = `${Math.max(0, Math.round(hp))}%`;

    this.invEcgStatus.textContent = `${t.invConditionPrefix}${label}`;
    this.invEcgStatus.className = `ecg-status ${state}`;

    if (screen === 'playing') {
      this.drawEcg(this.hudEcgCanvas, color, state);
    } else if (screen === 'inventory') {
      this.drawEcg(this.invEcgCanvas, color, state);
    }
  }

  private drawEcg(canvas: HTMLCanvasElement, color: string, state: 'fine' | 'caution' | 'danger'): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#050907';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 15) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 11) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const mid = h * 0.56;
    const amp = state === 'danger' ? h * 0.42 : state === 'caution' ? h * 0.36 : h * 0.32;
    const cycles = state === 'danger' ? 2.6 : state === 'caution' ? 2.0 : 1.5;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const p = ((x / w) * cycles - this.ecgPhase + 10) % 1;
      let yOff = 0;
      if (p > 0.12 && p < 0.2) {
        yOff = -Math.sin(((p - 0.12) / 0.08) * Math.PI) * 0.18;
      } else if (p >= 0.25 && p < 0.29) {
        yOff = 0.22;
      } else if (p >= 0.29 && p < 0.34) {
        yOff = -1.0 * Math.sin(((p - 0.29) / 0.05) * Math.PI);
      } else if (p >= 0.34 && p < 0.39) {
        yOff = 0.38 * Math.sin(((p - 0.34) / 0.05) * Math.PI);
      } else if (p >= 0.48 && p < 0.62) {
        yOff = -0.25 * Math.sin(((p - 0.48) / 0.14) * Math.PI);
      }
      const y = mid + yOff * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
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
    for (const item of inv.items) {
      const def = ITEM_CATALOG[item.type];
      const loc = itemStrings[item.type];
      const tile = document.createElement('div');
      tile.className = 'inv-item-tile';
      if (item.id === this.selectedId) tile.classList.add('selected');
      if (this.invMode === 'combine' && selectedItem && inv.canCombine(selectedItem, item)) {
        tile.classList.add('combine-candidate');
      }

      tile.style.left = `${pad + item.x * (cellSize + gap)}px`;
      tile.style.top = `${pad + item.y * (cellSize + gap)}px`;
      tile.style.width = `${item.w * cellSize + (item.w - 1) * gap}px`;
      tile.style.height = `${item.h * cellSize + (item.h - 1) * gap}px`;
      tile.style.borderLeft = `3px solid ${def.accentColor}`;

      const badge = item.type === 'pistol' ? `${magAmmo}/12` : def.maxStack > 1 ? `×${item.qty}` : '';
      tile.innerHTML = `
        <div class="inv-tile-icon">${def.code}</div>
        <div class="inv-tile-label">${loc.shortLabel}</div>
        ${badge ? `<div class="inv-tile-qty">${badge}</div>` : ''}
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
    if (selectedItem) {
      const def = ITEM_CATALOG[selectedItem.type];
      const loc = itemStrings[selectedItem.type];
      this.invTitleEl.textContent = loc.name;
      const qtyStr =
        selectedItem.type === 'pistol'
          ? t.invLoadedMeta(magAmmo, 12)
          : def.maxStack > 1
          ? t.invQtyMeta(selectedItem.qty, def.maxStack)
          : t.invSingleUnit;
      this.invMetaEl.textContent = `${t.invSlotsLabel(selectedItem.w, selectedItem.h)} · ${qtyStr}`;
      this.invDescEl.textContent = loc.description;

      const reserve = inv.getTotalAmmo();
      if (selectedItem.type === 'pistol') {
        const canReload = magAmmo < 12 && reserve > 0;
        this.btnInvUse.disabled = !canReload;
        this.btnInvUse.textContent =
          magAmmo >= 12 ? t.invMagFullBtn : reserve <= 0 ? t.invNoReserveBtn : t.invReloadPistol;
      } else if (selectedItem.type === 'ammo_9mm') {
        const canLoad = magAmmo < 12 && selectedItem.qty > 0;
        this.btnInvUse.disabled = !canLoad;
        this.btnInvUse.textContent = magAmmo >= 12 ? t.invMagFullBtn : t.invLoadAmmo;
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
      this.invTitleEl.textContent = t.invNoItem;
      this.invMetaEl.textContent = t.invGridMeta;
      this.invDescEl.textContent = t.invEmptyDesc;
      this.btnInvUse.disabled = true;
      this.btnInvUse.textContent = t.invUseItem;
      this.btnInvCombine.disabled = true;
      this.btnInvMove.disabled = true;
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
