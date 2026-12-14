import {
  MAX_INVENTORY_SLOTS,
  type InventoryItem,
  type InventoryItemKind,
  type PlayerState,
} from './types.ts';

export const HAND_INJURED_MAX_INVENTORY_SLOTS = 4;
export const BATTERY_ITEM_RECHARGE = 45;
export const SANDWICH_STAMINA_RESTORE = 48;
export const ENERGY_DRINK_BOOST_SEC = 14.0;
export const BOTTLE_SHATTER_NOISE_RADIUS = 26.0;
export const SANDWICH_CONSUME_LOCK_SEC = 1.35;
export const ENERGY_CONSUME_LOCK_SEC = 1.15;

export function getEffectiveMaxInventorySlots(
  player?: Pick<PlayerState, 'handInjured'> | null
): number {
  return player?.handInjured ? HAND_INJURED_MAX_INVENTORY_SLOTS : MAX_INVENTORY_SLOTS;
}

export function createEmptyInventory(): (InventoryItem | null)[] {
  return Array.from({ length: MAX_INVENTORY_SLOTS }, () => null);
}

export function createStarterInventory(): (InventoryItem | null)[] {
  const inv = createEmptyInventory();
  inv[0] = {
    id: 'item_flashlight',
    kind: 'flashlight',
    label: 'Динамо-фонарь ФЭСО-89',
    shortLabel: 'Фонарь',
  };
  return inv;
}

export function isFlashlightEquipped(
  player: Pick<PlayerState, 'inventory' | 'selectedSlot'>
): boolean {
  return player.inventory[player.selectedSlot]?.kind === 'flashlight';
}

export function selectPlayerInventorySlot(player: PlayerState, index: number): boolean {
  if (index < 0 || index >= MAX_INVENTORY_SLOTS) return false;
  player.selectedSlot = index;
  if (player.inventory[index]?.kind !== 'flashlight') {
    player.flashlightOn = false;
  }
  return true;
}

export function getInventoryItemMeta(kind: InventoryItemKind, tapeNumber?: number): {
  label: string;
  shortLabel: string;
  hint: string;
} {
  if (kind === 'flashlight') {
    return {
      label: 'Динамо-фонарь ФЭСО-89',
      shortLabel: 'Фонарь',
      hint: 'Вкл/выкл свет [F / ПКМ / Q] · Вставить батарейку [R]',
    };
  }
  if (kind === 'battery') {
    return {
      label: 'Батарейка «Элемент-373»',
      shortLabel: 'Батарейка',
      hint: '+45% заряда фонаря',
    };
  }
  if (kind === 'sandwich') {
    return {
      label: 'Бутерброд смены',
      shortLabel: 'Бутерброд',
      hint: '+48% выносливости (гасит фонарь во время еды)',
    };
  }
  if (kind === 'energy_drink') {
    return {
      label: 'Энергетик «Заряд-4»',
      shortLabel: 'Энергетик',
      hint: '100% сил + 14с ускоренного бега (гасит фонарь)',
    };
  }
  if (kind === 'bottle') {
    return {
      label: 'Стеклянная бутылка',
      shortLabel: 'Бутылка',
      hint: 'Бросить [Q/G] — отвлечь тварь шумом',
    };
  }
  const num = tapeNumber ?? 1;
  return {
    label: `Видеокассета №0${num}`,
    shortLabel: `Кассета 0${num}`,
    hint: 'Вставить в видеоплеер в Диспетчерской (Эт.1)',
  };
}

export function countInventoryItems(inv: readonly (InventoryItem | null)[]): number {
  let count = 0;
  for (const item of inv) {
    if (item !== null) count++;
  }
  return count;
}

export function findFreeInventorySlot(
  inv: readonly (InventoryItem | null)[],
  maxSlots = MAX_INVENTORY_SLOTS
): number {
  const limit = Math.min(inv.length, Math.max(1, maxSlots));
  for (let i = 0; i < limit; i++) {
    if (inv[i] === null) return i;
  }
  return -1;
}

export function addInventoryItem(
  inv: (InventoryItem | null)[],
  item: InventoryItem,
  maxSlots = MAX_INVENTORY_SLOTS
): { added: boolean; slotIndex: number } {
  const limit = Math.max(1, Math.min(MAX_INVENTORY_SLOTS, maxSlots));
  if (countInventoryItems(inv) >= limit) {
    return { added: false, slotIndex: -1 };
  }
  const freeSlot = findFreeInventorySlot(inv, limit);
  if (freeSlot === -1) {
    return { added: false, slotIndex: -1 };
  }
  inv[freeSlot] = item;
  return { added: true, slotIndex: freeSlot };
}

export interface InventoryActionResult {
  used: boolean;
  consumed: boolean;
  statusMessage?: string;
  soundEvent?: 'battery' | 'eat' | 'drink' | 'glass_break' | 'locked' | 'flashlight';
  noiseBurst?: {
    x: number;
    z: number;
    floor: number;
    radius: number;
    priority: 'distraction';
  };
  droppedItem?: InventoryItem;
  bottleLaunch?: {
    mode: 'throw' | 'drop';
  };
}

/**
 * Uses the currently selected slot in the 5-slot survival inventory.
 * Flashlight occupies slot 1; eating food or switching away disables flashlight beams.
 */
export function useSelectedInventoryItem(
  player: PlayerState,
  slotIndex = player.selectedSlot
): InventoryActionResult {
  const idx = Math.max(0, Math.min(MAX_INVENTORY_SLOTS - 1, slotIndex));
  const item = player.inventory[idx];
  if (!item) {
    return { used: false, consumed: false };
  }

  if (item.kind === 'flashlight') {
    if ((player.consumeLockTimer ?? 0) > 0) {
      player.flashlightOn = false;
      return {
        used: false,
        consumed: false,
        statusMessage: 'Нельзя светить фонарём во время еды!',
        soundEvent: 'locked',
      };
    }
    if (player.battery <= 0 && !player.flashlightOn) {
      return {
        used: false,
        consumed: false,
        statusMessage: 'Батарея разряжена! Нажмите [R], чтобы вставить батарейку.',
        soundEvent: 'locked',
      };
    }
    player.flashlightOn = !player.flashlightOn;
    return {
      used: true,
      consumed: false,
      soundEvent: 'flashlight',
    };
  }

  if (item.kind === 'battery') {
    if (player.battery >= 99) {
      return {
        used: false,
        consumed: false,
        statusMessage: 'Фонарь уже заряжен на 100%',
        soundEvent: 'locked',
      };
    }
    player.battery = Math.min(100, player.battery + BATTERY_ITEM_RECHARGE);
    player.inventory[idx] = null;
    return {
      used: true,
      consumed: true,
      statusMessage: `Батарейка установлена (+${BATTERY_ITEM_RECHARGE}% заряда фонаря)`,
      soundEvent: 'battery',
    };
  }

  if (item.kind === 'sandwich') {
    player.flashlightOn = false;
    player.consumeLockTimer = SANDWICH_CONSUME_LOCK_SEC;
    player.stamina = Math.min(100, player.stamina + SANDWICH_STAMINA_RESTORE);
    player.staminaExhausted = false;
    player.inventory[idx] = null;
    return {
      used: true,
      consumed: true,
      statusMessage: `Вы съели бутерброд (+${SANDWICH_STAMINA_RESTORE}% выносливости)`,
      soundEvent: 'eat',
    };
  }

  if (item.kind === 'energy_drink') {
    player.flashlightOn = false;
    player.consumeLockTimer = ENERGY_CONSUME_LOCK_SEC;
    player.stamina = 100;
    player.staminaExhausted = false;
    player.energyBoostTimer = ENERGY_DRINK_BOOST_SEC;
    player.inventory[idx] = null;
    return {
      used: true,
      consumed: true,
      statusMessage: 'Энергетик «Заряд-4» выпит: 100% сил и прилив бодрости (14 сек)!',
      soundEvent: 'drink',
    };
  }

  if (item.kind === 'bottle') {
    const fx = -Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    const throwDist = 3.4;
    const impactX = player.x + fx * throwDist;
    const impactZ = player.z + fz * throwDist;
    player.inventory[idx] = null;
    return {
      used: true,
      consumed: true,
      statusMessage: 'Бутылка разбилась вдребезги! Грохот отвлечёт тварь.',
      soundEvent: 'glass_break',
      bottleLaunch: {
        mode: 'throw',
      },
      noiseBurst: {
        x: impactX,
        z: impactZ,
        floor: player.floor,
        radius: BOTTLE_SHATTER_NOISE_RADIUS,
        priority: 'distraction',
      },
    };
  }

  // VHS/DVD Tape
  return {
    used: false,
    consumed: false,
    statusMessage: 'Вставьте кассету в видеоплеер на столе Диспетчерской (Этаж 1) [E]',
    soundEvent: 'locked',
  };
}

/**
 * Drops the currently selected item to free inventory space.
 * Flashlight and archival tapes cannot be discarded; dropping a glass bottle shatters it!
 */
export function dropSelectedInventoryItem(
  player: PlayerState,
  slotIndex = player.selectedSlot
): InventoryActionResult {
  const idx = Math.max(0, Math.min(MAX_INVENTORY_SLOTS - 1, slotIndex));
  const item = player.inventory[idx];
  if (!item) {
    return { used: false, consumed: false };
  }

  if (item.kind === 'flashlight') {
    return {
      used: false,
      consumed: false,
      statusMessage: 'Фонарь нельзя выбросить — это ваше единственное освещение.',
      soundEvent: 'locked',
    };
  }

  if (item.kind === 'bottle') {
    const res = useSelectedInventoryItem(player, idx);
    return {
      ...res,
      bottleLaunch: { mode: 'drop' },
    };
  }

  if (item.kind === 'tape') {
    return {
      used: false,
      consumed: false,
      statusMessage: 'Архивную кассету лучше сохранить для видеоплеера в Диспетчерской (Эт.1).',
      soundEvent: 'locked',
    };
  }

  player.inventory[idx] = null;
  return {
    used: true,
    consumed: true,
    droppedItem: item,
    statusMessage: `Выброшено: ${item.shortLabel}`,
  };
}
