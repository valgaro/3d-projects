import type { InventoryItem, ItemDef, ItemType } from './types';

export const GRID_COLS = 6;
export const GRID_ROWS = 4;

export const ITEM_CATALOG: Record<ItemType, ItemDef> = {
  pistol: {
    type: 'pistol',
    name: '9mm Service Pistol',
    shortLabel: '9mm Pistol',
    code: '9MM',
    w: 2,
    h: 2,
    maxStack: 1,
    description:
      'Standard-issue Gendarmería Nacional semi-automatic sidearm. Reliable stopping power against infected targets.',
    usable: true,
    discardable: false,
    accentColor: '#9ca3af',
  },
  ammo_9mm: {
    type: 'ammo_9mm',
    name: '9mm Parabellum Rounds',
    shortLabel: '9mm Ammo',
    code: 'AMMO',
    w: 2,
    h: 1,
    maxStack: 30,
    description: 'Box of 9mm service cartridges. Use to load the pistol, combine with the sidearm, or press [R] in the field.',
    usable: true,
    discardable: true,
    accentColor: '#d97706',
  },
  dagger: {
    type: 'dagger',
    name: 'Defensive Dagger',
    shortLabel: 'Dagger',
    code: 'DEF',
    w: 1,
    h: 2,
    maxStack: 1,
    description:
      'Tactical carbon-steel blade. When grabbed by an infected attacker, press [Q] or [Space] to stab and break free instantly.',
    usable: false,
    discardable: true,
    accentColor: '#38bdf8',
  },
  first_aid: {
    type: 'first_aid',
    name: 'First-Aid Spray',
    shortLabel: 'First-Aid',
    code: 'MED+',
    w: 1,
    h: 2,
    maxStack: 1,
    description: 'Pressurised medical aerosol. Completely restores health to FINE condition.',
    usable: true,
    discardable: true,
    accentColor: '#34d399',
  },
  yerba: {
    type: 'yerba',
    name: 'Yerba Mate Package',
    shortLabel: 'Yerba Mate',
    code: 'YERBA',
    w: 1,
    h: 1,
    maxStack: 4,
    description:
      'Classic Bariloche 500g yerba mate packet. Combine with your Mate & Thermos (with hot water) to brew a healing mate.',
    usable: true,
    discardable: true,
    accentColor: '#4ade80',
  },
  mate_kit: {
    type: 'mate_kit',
    name: 'Mate & Thermos',
    shortLabel: 'Mate/Termo',
    code: 'TERMO',
    w: 1,
    h: 2,
    maxStack: 1,
    description:
      'Traditional gourd, bombilla, and steel thermos. Refill hot water at a fireplace kettle, then combine with Yerba Mate to prepare a hot mate.',
    usable: true,
    discardable: false,
    accentColor: '#84cc16',
  },
  mate_ready: {
    type: 'mate_ready',
    name: 'Prepared Hot Mate',
    shortLabel: 'Hot Mate',
    code: 'MATE+',
    w: 1,
    h: 1,
    maxStack: 1,
    description:
      'Steaming Bariloche mate ready to drink. Restores heavy health (+60 HP) and steadies your aim briefly against the cold.',
    usable: true,
    discardable: true,
    accentColor: '#22c55e',
  },
  study_key: {
    type: 'study_key',
    name: 'Manager’s Study Key',
    shortLabel: 'Study Key',
    code: 'KEY-S',
    w: 1,
    h: 1,
    maxStack: 1,
    description: 'Heavy tarnished brass key engraved with "ADMINISTRACIÓN". Unlocks the Study door in the East Gallery.',
    usable: false,
    discardable: false,
    accentColor: '#fbbf24',
  },
  master_key: {
    type: 'master_key',
    name: 'Courtyard Master Key',
    shortLabel: 'Master Key',
    code: 'KEY-M',
    w: 1,
    h: 1,
    maxStack: 1,
    description: 'Ornate hotel master key stamped with an Andean condor crest. Unlocks the main exit in the Grand Reception Lobby.',
    usable: false,
    discardable: false,
    accentColor: '#f59e0b',
  },
};

export const MAX_THERMOS_WATER = 2;

export class GridInventory {
  items: InventoryItem[] = [];
  thermosWater = 1;
  private nextId = 1;

  constructor() {
    this.resetDefault();
  }

  resetDefault(): void {
    this.items = [];
    this.nextId = 1;
    this.thermosWater = 1;
    // Survival horror Gendarme loadout: Pistol (2x2), 12 reserve 9mm rounds (2x1), 1 Defensive Dagger (1x2), Mate & Thermos (1x2), 1 Yerba packet (1x1)
    this.addItem('pistol', 1);
    this.addItem('ammo_9mm', 12);
    this.addItem('dagger', 1);
    this.addItem('mate_kit', 1);
    this.addItem('yerba', 1);
  }

  loadFromSnapshot(saved: InventoryItem[]): void {
    this.items = saved.map((it) => ({ ...it }));
    let maxNum = 1;
    for (const it of this.items) {
      const m = /item_(\d+)/.exec(it.id);
      if (m) maxNum = Math.max(maxNum, Number(m[1]) + 1);
    }
    this.nextId = maxNum;
  }

  snapshot(): InventoryItem[] {
    return this.items.map((it) => ({ ...it }));
  }

  canPlace(x: number, y: number, w: number, h: number, ignoreId?: string): boolean {
    if (x < 0 || y < 0 || x + w > GRID_COLS || y + h > GRID_ROWS) return false;
    for (const item of this.items) {
      if (item.id === ignoreId) continue;
      const overlap =
        x < item.x + item.w &&
        x + w > item.x &&
        y < item.y + item.h &&
        y + h > item.y;
      if (overlap) return false;
    }
    return true;
  }

  findFreeSlot(w: number, h: number): { x: number; y: number; w: number; h: number; rotated: boolean } | null {
    for (let y = 0; y <= GRID_ROWS - h; y++) {
      for (let x = 0; x <= GRID_COLS - w; x++) {
        if (this.canPlace(x, y, w, h)) {
          return { x, y, w, h, rotated: false };
        }
      }
    }
    if (w !== h) {
      for (let y = 0; y <= GRID_ROWS - w; y++) {
        for (let x = 0; x <= GRID_COLS - h; x++) {
          if (this.canPlace(x, y, h, w)) {
            return { x, y, w: h, h: w, rotated: true };
          }
        }
      }
    }
    return null;
  }

  addItem(type: ItemType, qty = 1): boolean {
    const def = ITEM_CATALOG[type];
    let remaining = qty;
    const backup = this.snapshot();
    const prevNextId = this.nextId;

    if (def.maxStack > 1) {
      for (const existing of this.items) {
        if (existing.type === type && existing.qty < def.maxStack) {
          const space = def.maxStack - existing.qty;
          const add = Math.min(space, remaining);
          existing.qty += add;
          remaining -= add;
          if (remaining <= 0) return true;
        }
      }
    }

    while (remaining > 0) {
      const slot = this.findFreeSlot(def.w, def.h);
      if (!slot) {
        this.items = backup;
        this.nextId = prevNextId;
        return false;
      }
      const chunk = Math.min(def.maxStack, remaining);
      this.items.push({
        id: `item_${this.nextId++}`,
        type,
        x: slot.x,
        y: slot.y,
        w: slot.w,
        h: slot.h,
        rotated: slot.rotated,
        qty: chunk,
      });
      remaining -= chunk;
    }
    return true;
  }

  moveItem(id: string, x: number, y: number): boolean {
    const item = this.items.find((i) => i.id === id);
    if (!item) return false;
    if (!this.canPlace(x, y, item.w, item.h, id)) return false;
    item.x = x;
    item.y = y;
    return true;
  }

  rotateItem(id: string): boolean {
    const item = this.items.find((i) => i.id === id);
    if (!item || item.w === item.h) return false;
    const nw = item.h;
    const nh = item.w;
    if (this.canPlace(item.x, item.y, nw, nh, id)) {
      item.w = nw;
      item.h = nh;
      item.rotated = !item.rotated;
      return true;
    }
    // Try nudging into bounds if near right/bottom edge
    const nx = Math.min(item.x, GRID_COLS - nw);
    const ny = Math.min(item.y, GRID_ROWS - nh);
    if (this.canPlace(nx, ny, nw, nh, id)) {
      item.x = nx;
      item.y = ny;
      item.w = nw;
      item.h = nh;
      item.rotated = !item.rotated;
      return true;
    }
    return false;
  }

  removeItem(id: string): boolean {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    return true;
  }

  hasItemType(type: ItemType): boolean {
    return this.items.some((i) => i.type === type && i.qty > 0);
  }

  countItemType(type: ItemType): number {
    return this.items
      .filter((i) => i.type === type)
      .reduce((sum, i) => sum + i.qty, 0);
  }

  hasCombinableHerbs(): boolean {
    return this.hasItemType('yerba') && this.hasItemType('mate_kit') && this.thermosWater > 0;
  }

  refillThermos(): boolean {
    if (this.thermosWater >= MAX_THERMOS_WATER) return false;
    this.thermosWater = MAX_THERMOS_WATER;
    return true;
  }

  prepareMate(): { ok: boolean; reason: 'ok' | 'no_yerba' | 'no_kit' | 'no_water' | 'no_space' } {
    if (!this.hasItemType('mate_kit')) return { ok: false, reason: 'no_kit' };
    if (!this.hasItemType('yerba')) return { ok: false, reason: 'no_yerba' };
    if (this.thermosWater <= 0) return { ok: false, reason: 'no_water' };
    const slot = this.findFreeSlot(ITEM_CATALOG.mate_ready.w, ITEM_CATALOG.mate_ready.h);
    if (!slot) return { ok: false, reason: 'no_space' };
    this.consumeOne('yerba');
    this.thermosWater = Math.max(0, this.thermosWater - 1);
    this.addItem('mate_ready', 1);
    return { ok: true, reason: 'ok' };
  }

  consumeOne(type: ItemType): boolean {
    const item = this.items.find((i) => i.type === type && i.qty > 0);
    if (!item) return false;
    item.qty -= 1;
    if (item.qty <= 0) this.removeItem(item.id);
    return true;
  }

  getTotalAmmo(): number {
    return this.items
      .filter((i) => i.type === 'ammo_9mm')
      .reduce((sum, i) => sum + i.qty, 0);
  }

  consumeAmmo(needed: number): number {
    let taken = 0;
    for (let i = this.items.length - 1; i >= 0 && taken < needed; i--) {
      const it = this.items[i];
      if (it.type !== 'ammo_9mm') continue;
      const pull = Math.min(it.qty, needed - taken);
      it.qty -= pull;
      taken += pull;
      if (it.qty <= 0) this.items.splice(i, 1);
    }
    return taken;
  }

  canCombine(a: InventoryItem, b: InventoryItem): boolean {
    if (a.id === b.id) return false;
    if (
      (a.type === 'yerba' && b.type === 'mate_kit') ||
      (a.type === 'mate_kit' && b.type === 'yerba')
    ) {
      return true;
    }
    if (
      (a.type === 'ammo_9mm' && b.type === 'pistol') ||
      (a.type === 'pistol' && b.type === 'ammo_9mm')
    ) {
      return true;
    }
    if (a.type === 'ammo_9mm' && b.type === 'ammo_9mm') {
      const maxStack = ITEM_CATALOG.ammo_9mm.maxStack;
      return a.qty < maxStack && b.qty < maxStack;
    }
    return false;
  }

  combineItems(
    idA: string,
    idB: string,
    onReloadPistol: () => number
  ): { ok: boolean; message: string } {
    const a = this.items.find((i) => i.id === idA);
    const b = this.items.find((i) => i.id === idB);
    if (!a || !b || !this.canCombine(a, b)) {
      return { ok: false, message: 'These items cannot be combined.' };
    }
    if (
      (a.type === 'yerba' && b.type === 'mate_kit') ||
      (a.type === 'mate_kit' && b.type === 'yerba')
    ) {
      const res = this.prepareMate();
      if (res.ok) {
        return {
          ok: true,
          message: `Prepared a hot mate! (${this.thermosWater}/${MAX_THERMOS_WATER} water left in thermos)`,
        };
      }
      if (res.reason === 'no_water') {
        return { ok: false, message: 'Thermos is empty! Refill hot water at a fireplace kettle.' };
      }
      if (res.reason === 'no_space') {
        return { ok: false, message: 'Attaché Case is full — free 1 slot first.' };
      }
      return { ok: false, message: 'Need both Yerba Mate and Mate & Thermos.' };
    }
    if (a.type === 'ammo_9mm' && b.type === 'ammo_9mm') {
      const maxStack = ITEM_CATALOG.ammo_9mm.maxStack;
      const move = Math.min(b.qty, maxStack - a.qty);
      a.qty += move;
      b.qty -= move;
      if (b.qty <= 0) this.removeItem(b.id);
      return { ok: true, message: 'Consolidated 9mm ammunition boxes.' };
    }
    if (
      (a.type === 'ammo_9mm' && b.type === 'pistol') ||
      (a.type === 'pistol' && b.type === 'ammo_9mm')
    ) {
      const loaded = onReloadPistol();
      return loaded > 0
        ? { ok: true, message: `Loaded ${loaded} round${loaded > 1 ? 's' : ''} into the 9mm Pistol.` }
        : { ok: false, message: 'Magazine is already full.' };
    }
    return { ok: false, message: 'Nothing happened.' };
  }
}
