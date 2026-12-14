import {
  AIRLOCK_READER_POS,
  BREAKER_PANEL_POS,
  DISPATCH_NIGHTSTAND_POS,
  EXIT_BULKHEAD_POS,
  PLAYER_SPAWN_GRID,
  PLAYER_SPAWN_YAW,
  TILE_SIZE,
  VIDEO_PLAYER_STATION_POS,
  closestDistanceToDoorLeaf2D,
  computeDoorOpenDir,
  getDoorHitboxes,
  gridKey,
  gridKey3D,
  gridToWorld,
  hasLineOfSight,
  raycastDoorLeaf,
  worldToGrid,
} from './bunkerMap.ts';
import type { ChapterConfig } from './chapters.ts';
import {
  addInventoryItem,
  createStarterInventory,
  getEffectiveMaxInventorySlots,
  getInventoryItemMeta,
} from './inventory.ts';
import {
  LOCKER_MAX_BREATH_SEC,
  type CodeSafeEntity,
  type CrateEntity,
  type Difficulty,
  type DistractionDeviceEntity,
  type DoorEntity,
  type FieldNoteContent,
  type FuseEntity,
  type InteractTarget,
  type KeyEntity,
  type KeycardEntity,
  type LockerEntity,
  type NoiseLabel,
  type PlayerState,
  type StalkerState,
  type StealthLabel,
  type VentGrateEntity,
  type WorldPickupEntity,
} from './types.ts';
import { VIDEO_TAPES, getVideoTapeById, getVideoTapesForChapter } from './videoTapes.ts';

export const NORMAL_FUSES = 4;
export const HARD_FUSES = 8;
export const TOTAL_FUSES = NORMAL_FUSES;
export const TOTAL_KEYCARDS = 2;

export const NORMAL_FUSE_INSTALL_SEC = 5.0;
export const HARD_FUSE_INSTALL_SEC = 10.0;

export const BATTERY_RECHARGE_AMOUNT = 45;
export const STANDING_EYE_HEIGHT = 1.66;
export const CROUCH_EYE_HEIGHT = 1.02;
export const VENT_EYE_HEIGHT = 0.88;

export function getRequiredFuses(difficulty: Difficulty, chapterConfig?: ChapterConfig): number {
  if (chapterConfig) return chapterConfig.requiredFuses;
  if (difficulty === 'nightmare') return HARD_FUSES;
  if (difficulty === 'hard') return 6;
  return NORMAL_FUSES;
}

export function getFuseInstallDuration(difficulty: Difficulty, chapterConfig?: ChapterConfig): number {
  if (chapterConfig) return chapterConfig.fuseInstallSec;
  if (difficulty === 'nightmare') return HARD_FUSE_INSTALL_SEC;
  if (difficulty === 'hard') return 7.5;
  if (difficulty === 'easy') return 4.0;
  return NORMAL_FUSE_INSTALL_SEC;
}

export function getRequiredKeycards(chapterConfig?: ChapterConfig): number {
  if (chapterConfig) return chapterConfig.requiredKeycards;
  return TOTAL_KEYCARDS;
}

export interface SurvivalTuning {
  walkSpeed: number;
  sprintSpeed: number;
  crouchSpeed: number;
  batteryDrainPerSec: number;
  dynamoChargePerSec: number;
  staminaDrainPerSec: number;
  staminaRegenPerSec: number;
}

export function getSurvivalTuning(difficulty: Difficulty): SurvivalTuning {
  if (difficulty === 'easy') {
    return {
      walkSpeed: 3.42,
      sprintSpeed: 5.55,
      crouchSpeed: 2.0,
      batteryDrainPerSec: 0.42,
      dynamoChargePerSec: 32,
      staminaDrainPerSec: 14,
      staminaRegenPerSec: 26,
    };
  }
  if (difficulty === 'hard') {
    return {
      walkSpeed: 3.2,
      sprintSpeed: 5.18,
      crouchSpeed: 1.76,
      batteryDrainPerSec: 0.88,
      dynamoChargePerSec: 23,
      staminaDrainPerSec: 25,
      staminaRegenPerSec: 16,
    };
  }
  if (difficulty === 'nightmare') {
    return {
      walkSpeed: 3.15,
      sprintSpeed: 5.1,
      crouchSpeed: 1.72,
      batteryDrainPerSec: 1.05,
      dynamoChargePerSec: 21,
      staminaDrainPerSec: 27,
      staminaRegenPerSec: 15,
    };
  }
  return {
    walkSpeed: 3.25,
    sprintSpeed: 5.25,
    crouchSpeed: 1.82,
    batteryDrainPerSec: 0.72,
    dynamoChargePerSec: 26,
    staminaDrainPerSec: 23,
    staminaRegenPerSec: 18,
  };
}

/**
 * Pure posture resolver: pressing crouch while holding Sprint immediately cancels
 * sprinting and enforces crouching (enabling seamless Sprint -> Crouch -> Vent entry).
 */
export function resolveCrouchAndSprintState(params: {
  hiding: boolean;
  inVent: boolean;
  wantsCrouch: boolean;
  wantsSprint: boolean;
  moving: boolean;
  isInstallingFuse: boolean;
  staminaExhausted: boolean;
  stamina: number;
}): { isCrouching: boolean; isSprinting: boolean } {
  const isCrouching = params.hiding ? false : params.inVent || params.wantsCrouch;
  const isSprinting =
    !params.hiding &&
    !params.inVent &&
    !params.isInstallingFuse &&
    !isCrouching &&
    params.moving &&
    params.wantsSprint &&
    !params.staminaExhausted &&
    params.stamina > 1;
  return { isCrouching, isSprinting };
}

export function createInitialPlayer(injuries?: {
  handInjured?: boolean;
  eyeInjured?: boolean;
  legInjured?: boolean;
}): PlayerState {
  const spawn = gridToWorld(PLAYER_SPAWN_GRID.gx, PLAYER_SPAWN_GRID.gz);
  const floor = PLAYER_SPAWN_GRID.floor ?? 0;
  const explored = new Set<string>();
  explored.add(gridKey3D(floor, PLAYER_SPAWN_GRID.gx, PLAYER_SPAWN_GRID.gz));
  explored.add(gridKey(PLAYER_SPAWN_GRID.gx, PLAYER_SPAWN_GRID.gz));

  return {
    x: spawn.x,
    y: 0,
    z: spawn.z,
    floor,
    yaw: PLAYER_SPAWN_YAW,
    pitch: 0,
    eyeHeight: STANDING_EYE_HEIGHT,
    isCrouching: false,
    inVent: false,
    isSprinting: false,
    hidingLockerId: null,
    breathRemaining: LOCKER_MAX_BREATH_SEC,
    stamina: 100,
    staminaExhausted: false,
    battery: 100,
    spareBatteries: 0,
    flashlightOn: true,
    isCranking: false,
    isInstallingFuse: false,
    fuseInstallElapsed: 0,
    noiseLevel: 0,
    noiseRadius: 0,
    fusesCarried: 0,
    fusesInstalled: 0,
    breakerPowered: false,
    keysHeld: [],
    keycardsHeld: [],
    keycardsApplied: [],
    notesReadIds: [],
    exploredTiles: explored,
    inventory: createStarterInventory(),
    selectedSlot: 0,
    energyBoostTimer: 0,
    consumeLockTimer: 0,
    stealthVisibility: 0.92,
    stealthLabel: 'НА СВЕТУ',
    tapesCollectedIds: [],
    tapesWatchedIds: [],
    handInjured: Boolean(injuries?.handInjured),
    eyeInjured: Boolean(injuries?.eyeInjured),
    legInjured: Boolean(injuries?.legInjured),
  };
}

export function markExploredAroundPlayer(player: PlayerState): void {
  const g = worldToGrid(player.x, player.z);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      player.exploredTiles.add(gridKey3D(player.floor, g.gx + dx, g.gz + dz));
      if (player.floor === 0) {
        player.exploredTiles.add(gridKey(g.gx + dx, g.gz + dz));
      }
    }
  }
}

export function getNoiseLabel(noiseLevel: number): NoiseLabel {
  if (noiseLevel >= 0.62) return 'ГРОМКО';
  if (noiseLevel >= 0.22) return 'ШАГИ';
  return 'ТИХО';
}

export function getObjectiveText(
  player: PlayerState,
  difficulty: Difficulty = 'normal',
  chapterConfig?: ChapterConfig
): string {
  const total = getRequiredFuses(difficulty, chapterConfig);
  const reqCards = getRequiredKeycards(chapterConfig);
  const cards = player.keycardsHeld.length;
  const applied = player.keycardsApplied.length;
  const floorLabel =
    chapterConfig?.maxFloor === 0
      ? 'на 1-м этаже'
      : chapterConfig?.maxFloor === 1
        ? 'на 1–2 этажах'
        : 'на 3 этажах';

  if (player.breakerPowered && applied >= reqCards) {
    return reqCards > 0
      ? `Доступ подтверждён (${applied}/${reqCards}) — откройте южный шлюз (Этаж 1)`
      : 'Питание подано — бегите к южному шлюзу (Этаж 1)';
  }
  if (player.breakerPowered && cards >= reqCards && applied < reqCards) {
    return `Приложите ключ-карты к считывателю у южного шлюза (${applied}/${reqCards})`;
  }
  if (player.breakerPowered && cards < reqCards) {
    const hint =
      reqCards === 1
        ? chapterConfig?.enableSafe
          ? 'в сейфе («АРХИВ», Этаж 2) или в вентиляции'
          : 'в вентиляции'
        : 'сейф и вентиляция';
    return `Питание подано — найдите ключ-карты и приложите к считывателю (${applied}/${reqCards}: ${hint})`;
  }
  if (player.fusesInstalled >= total) {
    return 'Включите рубильник щитка в Диспетчерской (Этаж 1)';
  }
  const remaining = Math.max(0, total - (player.fusesInstalled + player.fusesCarried));
  if (player.fusesCarried > 0 && remaining === 0) {
    return 'Все предохранители собраны — установите их в щиток (Этаж 1)';
  }
  if (player.fusesCarried > 0) {
    return reqCards > 0
      ? `Щиток: ${player.fusesInstalled}/${total} предохр. · Карты: ${cards}/${reqCards}`
      : `Установите предохранители в щиток (${player.fusesInstalled}/${total})`;
  }
  if (reqCards === 0) {
    return `Найдите предохранители ${floorLabel} (${player.fusesInstalled}/${total}) и восстановите щиток`;
  }
  return `Соберите предохранители ${floorLabel} (${player.fusesInstalled}/${total}) и ключ-карты (${cards}/${reqCards})`;
}

export interface SurvivalStepInput {
  moving: boolean;
  wantsSprint: boolean;
  wantsCrouch: boolean;
  wantsCrank: boolean;
  inVent?: boolean;
  stalkerDistance?: number;
  dt: number;
  difficulty: Difficulty;
}

/**
 * Pure update for stamina, adaptive locker breath-hold (calm vs tense), vent crouch,
 * flashlight battery, dynamo charging, and noise output.
 */
export function stepPlayerSurvival(
  player: PlayerState,
  input: SurvivalStepInput
): {
  crankTick: boolean;
  usedSpareBattery: boolean;
  effectiveMoveSpeed: number;
  suffocated: boolean;
} {
  const tuning = getSurvivalTuning(input.difficulty);
  const hiding = player.hidingLockerId !== null;
  const inVent = Boolean(input.inVent) && !hiding;
  player.inVent = inVent;

  // Reworked Locker Breath-Hold: drains gently when calm, faster when the monster is nearby (more forgiving on Easy).
  let suffocated = false;
  if (hiding) {
    const stalkerNear = (input.stalkerDistance ?? 99) < 10.0;
    const drainRate =
      input.difficulty === 'easy'
        ? stalkerNear
          ? 0.85
          : 0.3
        : stalkerNear
          ? 1.18
          : 0.42;
    player.breathRemaining = Math.max(0, player.breathRemaining - drainRate * input.dt);
    if (player.breathRemaining <= 0) {
      suffocated = true;
    }
  } else {
    player.breathRemaining = Math.min(
      LOCKER_MAX_BREATH_SEC,
      player.breathRemaining + 5.2 * input.dt
    );
  }

  // Crouch & sprint resolution (crouch/vent immediately overrides sprint!)
  const posture = resolveCrouchAndSprintState({
    hiding,
    inVent,
    wantsCrouch: input.wantsCrouch,
    wantsSprint: input.wantsSprint,
    moving: input.moving,
    isInstallingFuse: player.isInstallingFuse,
    staminaExhausted: player.staminaExhausted,
    stamina: player.stamina,
  });
  player.isCrouching = posture.isCrouching;
  const canSprint = posture.isSprinting;
  player.isSprinting = canSprint;

  // Energy drink stamina boost & eating/drinking flashlight-lock countdown
  if (player.energyBoostTimer > 0) {
    player.energyBoostTimer = Math.max(0, player.energyBoostTimer - input.dt);
  }
  if ((player.consumeLockTimer ?? 0) > 0) {
    player.consumeLockTimer = Math.max(0, (player.consumeLockTimer ?? 0) - input.dt);
    player.flashlightOn = false;
  }
  if (player.inventory[player.selectedSlot]?.kind !== 'flashlight') {
    player.flashlightOn = false;
  }
  const boosted = player.energyBoostTimer > 0;

  // Stamina update (Energy drink cuts sprint drain by 55% and boosts regen; leg injury doubles drain and halves regen)
  const legDrainMult = player.legInjured ? 2.0 : 1.0;
  const legRegenMult = player.legInjured ? 0.5 : 1.0;
  if (canSprint) {
    const drainMult = (boosted ? 0.45 : 1.0) * legDrainMult;
    player.stamina = Math.max(0, player.stamina - tuning.staminaDrainPerSec * drainMult * input.dt);
    if (player.stamina <= 0.5) {
      player.staminaExhausted = true;
    }
  } else {
    const regenMult = (input.moving ? 0.68 : 1.0) * (boosted ? 1.5 : 1.0) * legRegenMult;
    player.stamina = Math.min(100, player.stamina + tuning.staminaRegenPerSec * regenMult * input.dt);
    if (player.staminaExhausted && player.stamina >= 28) {
      player.staminaExhausted = false;
    }
  }

  // Real battery drain + automatic overflow swap from spareBatteries when nearly depleted (zero infinite dynamo)
  player.isCranking = false;
  const crankTick = false;
  let usedSpareBattery = false;
  if (player.flashlightOn) {
    player.battery = Math.max(0, player.battery - tuning.batteryDrainPerSec * input.dt);
    if (player.battery <= 8 && player.spareBatteries > 0) {
      player.spareBatteries -= 1;
      player.battery = Math.min(100, player.battery + BATTERY_RECHARGE_AMOUNT);
      usedSpareBattery = true;
    } else if (player.battery <= 0) {
      player.flashlightOn = false;
    }
  }

  // Acoustic noise profile
  let targetNoise = 0;
  let targetRadius = 0;
  if (player.isCranking) {
    targetNoise = 0.92;
    targetRadius = 21.0;
  } else if (player.isInstallingFuse) {
    targetNoise = 0.72;
    targetRadius = 15.0;
  } else if (canSprint) {
    targetNoise = 0.85;
    targetRadius = 17.5;
  } else if (input.moving && !hiding) {
    if (inVent) {
      targetNoise = 0.24;
      targetRadius = 5.2; // subtle hollow metallic echo inside vent
    } else if (player.isCrouching) {
      targetNoise = 0.14;
      targetRadius = 3.2;
    } else {
      targetNoise = 0.42;
      targetRadius = 8.5;
    }
  } else {
    targetNoise = 0.04;
    targetRadius = 0;
  }

  const alpha = Math.min(1, input.dt * (targetNoise > player.noiseLevel ? 14 : 5));
  player.noiseLevel = player.noiseLevel + (targetNoise - player.noiseLevel) * alpha;
  player.noiseRadius = targetRadius;

  // Eye height smoothing
  const targetEye = hiding
    ? STANDING_EYE_HEIGHT
    : inVent
      ? VENT_EYE_HEIGHT
      : player.isCrouching
        ? CROUCH_EYE_HEIGHT
        : STANDING_EYE_HEIGHT;
  player.eyeHeight += (targetEye - player.eyeHeight) * Math.min(1, input.dt * 11);

  // Stealth visibility telemetry (light + posture genuinely govern Stalker sight!)
  let vis = 0.56;
  let sLabel: StealthLabel = 'ЗАМЕТЕН';
  if (hiding) {
    vis = 0.06;
    sLabel = 'СКРЫТНО';
  } else if (player.flashlightOn) {
    vis = canSprint ? 1.0 : 0.92;
    sLabel = 'НА СВЕТУ';
  } else if (inVent || player.isCrouching) {
    vis = input.moving ? 0.24 : 0.14;
    sLabel = vis <= 0.16 ? 'СКРЫТНО' : 'В ТЕНИ';
  } else if (canSprint) {
    vis = 0.78;
    sLabel = 'ЗАМЕТЕН';
  } else {
    vis = 0.52;
    sLabel = 'В ТЕНИ';
  }
  player.stealthVisibility = vis;
  player.stealthLabel = sLabel;

  const boostSpeedMult = boosted ? 1.12 : 1.0;
  const effectiveMoveSpeed = hiding
    ? 0
    : player.isCranking
      ? tuning.crouchSpeed * 0.8
      : canSprint
        ? tuning.sprintSpeed * boostSpeedMult
        : inVent
          ? tuning.crouchSpeed * 0.95
          : player.isCrouching
            ? tuning.crouchSpeed
            : tuning.walkSpeed * (boosted ? 1.05 : 1.0);

  return { crankTick, usedSpareBattery, effectiveMoveSpeed, suffocated };
}

/**
 * Recharges the flashlight using an actual battery from inventory or spareBatteries on [R].
 * Never grants free charge without a battery, and refuses when already at 100%.
 */
export function tryRechargeFlashlightWithBattery(player: PlayerState): {
  recharged: boolean;
  consumedFrom: 'inventory' | 'spare' | null;
  statusMessage: string;
  soundEvent: 'battery' | 'locked';
} {
  if (player.hidingLockerId !== null) {
    return {
      recharged: false,
      consumedFrom: null,
      statusMessage: 'Нельзя менять батарейку внутри шкафа!',
      soundEvent: 'locked',
    };
  }
  if ((player.consumeLockTimer ?? 0) > 0) {
    return {
      recharged: false,
      consumedFrom: null,
      statusMessage: 'Подождите, пока закончите перекус!',
      soundEvent: 'locked',
    };
  }
  if (player.battery >= 99) {
    return {
      recharged: false,
      consumedFrom: null,
      statusMessage: 'Фонарь уже заряжен на 100% — батарейка не нужна.',
      soundEvent: 'locked',
    };
  }

  const slotIdx = player.inventory.findIndex((it) => it?.kind === 'battery');
  if (slotIdx !== -1) {
    player.inventory[slotIdx] = null;
    player.battery = Math.min(100, player.battery + BATTERY_RECHARGE_AMOUNT);
    return {
      recharged: true,
      consumedFrom: 'inventory',
      statusMessage: `Батарейка вставлена в фонарь (+${BATTERY_RECHARGE_AMOUNT}% · заряд ${Math.round(player.battery)}%)`,
      soundEvent: 'battery',
    };
  }

  if (player.spareBatteries > 0) {
    player.spareBatteries -= 1;
    player.battery = Math.min(100, player.battery + BATTERY_RECHARGE_AMOUNT);
    return {
      recharged: true,
      consumedFrom: 'spare',
      statusMessage: `Запасная батарейка вставлена (+${BATTERY_RECHARGE_AMOUNT}% · осталось ${player.spareBatteries})`,
      soundEvent: 'battery',
    };
  }

  return {
    recharged: false,
    consumedFrom: null,
    statusMessage: 'Нет батареек! Обыщите ящики или подберите «Элемент-373».',
    soundEvent: 'locked',
  };
}

/**
 * Pure timed fuse-installation step:
 * Holding [E] at the main breaker panel installs 1 fuse in 5.0s (normal) or 10.0s (nightmare/hard).
 */
export function stepFuseInstallation(
  player: PlayerState,
  difficulty: Difficulty,
  holdingAtBreaker: boolean,
  dt: number,
  chapterConfig?: ChapterConfig
): { completedFuse: boolean; tickSound: boolean } {
  const required = getRequiredFuses(difficulty, chapterConfig);
  const duration = getFuseInstallDuration(difficulty, chapterConfig);
  const canInstall =
    holdingAtBreaker &&
    player.floor === BREAKER_PANEL_POS.floor &&
    !player.hidingLockerId &&
    !player.breakerPowered &&
    player.fusesCarried > 0 &&
    player.fusesInstalled < required;

  if (!canInstall) {
    player.isInstallingFuse = false;
    player.fuseInstallElapsed = 0;
    return { completedFuse: false, tickSound: false };
  }

  player.isInstallingFuse = true;
  const prevTick = Math.floor(player.fuseInstallElapsed / 0.72);
  player.fuseInstallElapsed += dt;
  const nextTick = Math.floor(player.fuseInstallElapsed / 0.72);
  const tickSound = nextTick > prevTick;

  if (player.fuseInstallElapsed >= duration) {
    player.fuseInstallElapsed = 0;
    player.isInstallingFuse = false;
    return { completedFuse: true, tickSound: false };
  }

  return { completedFuse: false, tickSound };
}

/**
 * Completes installation of ONE fuse into the main breaker panel.
 */
export function completeSingleFuseInstall(
  player: PlayerState,
  difficulty: Difficulty = 'normal',
  chapterConfig?: ChapterConfig
): InteractionOutcome {
  const required = getRequiredFuses(difficulty, chapterConfig);
  const reqCards = getRequiredKeycards(chapterConfig);
  if (player.breakerPowered || player.fusesCarried <= 0 || player.fusesInstalled >= required) {
    return {};
  }

  player.fusesCarried -= 1;
  player.fusesInstalled = Math.min(required, player.fusesInstalled + 1);
  player.fuseInstallElapsed = 0;
  player.isInstallingFuse = false;

  if (player.fusesInstalled >= required) {
    player.breakerPowered = true;
    const hasCards = player.keycardsHeld.length >= reqCards;
    return {
      statusMessage: hasCards
        ? 'Питание восстановлено! Сирена шлюза запущена — бегите на юг!'
        : `Питание восстановлено! Осталось найти ключ-карты доступа (${player.keycardsHeld.length}/${reqCards}).`,
      soundEvent: 'breaker_alarm',
      noiseBurst: {
        x: BREAKER_PANEL_POS.x,
        z: BREAKER_PANEL_POS.z,
        floor: BREAKER_PANEL_POS.floor,
        radius: 48,
        priority: 'alarm',
      },
    };
  }

  return {
    statusMessage: `Предохранитель установлен (${player.fusesInstalled} из ${required})`,
    soundEvent: 'breaker_insert',
    noiseBurst: {
      x: BREAKER_PANEL_POS.x,
      z: BREAKER_PANEL_POS.z,
      floor: BREAKER_PANEL_POS.floor,
      radius: 15,
      priority: 'normal',
    },
  };
}

export interface ExtraInteractables {
  keys?: readonly KeyEntity[];
  codeSafe?: CodeSafeEntity | null;
  ventKeycard?: KeycardEntity | null;
  pickups?: readonly WorldPickupEntity[];
  distractions?: readonly DistractionDeviceEntity[];
  ventGrates?: readonly VentGrateEntity[];
  unlockedNotebookCount?: number;
  chapterConfig?: ChapterConfig;
}

/**
 * Finds the best interactable target directly in front of the player on the same floor.
 */
export function findBestInteractTarget(
  player: PlayerState,
  fuses: readonly FuseEntity[],
  notes: readonly FieldNoteContent[],
  doors: readonly DoorEntity[],
  lockers: readonly LockerEntity[],
  crates: readonly CrateEntity[] = [],
  difficulty: Difficulty = 'normal',
  extra: ExtraInteractables = {}
): InteractTarget | null {
  if (player.hidingLockerId) {
    const pct = Math.round((Math.max(0, player.breathRemaining) / LOCKER_MAX_BREATH_SEC) * 100);
    return {
      kind: 'locker',
      id: player.hidingLockerId,
      prompt: 'Выйти из шкафа',
      sublabel: `Спокойное дыхание: ${pct}% · При близости твари воздух тает быстрее`,
    };
  }

  const required = getRequiredFuses(difficulty, extra.chapterConfig);
  const installSec = getFuseInstallDuration(difficulty, extra.chapterConfig);
  const reqCards = getRequiredKeycards(extra.chapterConfig);

  const forwardX = -Math.sin(player.yaw);
  const forwardZ = -Math.cos(player.yaw);

  let best: { score: number; target: InteractTarget } | null = null;
  const consider = (x: number, z: number, maxDist: number, target: InteractTarget, minDot = 0.42) => {
    const dx = x - player.x;
    const dz = z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist) return;
    const dot = dist > 0.05 ? (dx * forwardX + dz * forwardZ) / dist : 1;
    if (dot < minDot) return;
    const score = dist - dot * 1.4;
    if (!best || score < best.score) {
      best = { score, target };
    }
  };

  for (const f of fuses) {
    if (f.collected || f.floor !== player.floor) continue;
    consider(f.x, f.z, 2.75, {
      kind: 'fuse',
      id: f.id,
      prompt: 'Взять силовой предохранитель',
      sublabel: `${f.sectorName} · Этаж ${f.floor + 1}`,
    });
  }

  if (extra.keys) {
    for (const k of extra.keys) {
      if (k.collected || k.floor !== player.floor) continue;
      consider(k.x, k.z, 2.7, {
        kind: 'key',
        id: k.id,
        prompt: `Подобрать ключ`,
        sublabel: k.name,
      });
    }
  }

  if (extra.ventKeycard && !extra.ventKeycard.collected && extra.ventKeycard.floor === player.floor) {
    consider(
      extra.ventKeycard.x,
      extra.ventKeycard.z,
      2.7,
      {
        kind: 'keycard',
        id: extra.ventKeycard.id,
        prompt: 'Взять ключ-карту доступа Б',
        sublabel: 'Спрятана в вентиляционном коробе',
      },
      0.32
    );
  }

  if (extra.codeSafe && extra.codeSafe.floor === player.floor) {
    const safe = extra.codeSafe;
    if (!safe.unlocked) {
      consider(safe.x, safe.z, 2.8, {
        kind: 'safe',
        id: safe.id,
        prompt: 'Ввести код сейфа',
        sublabel: `Кодовый сейф · ${safe.sectorName} (код в записках)`,
      });
    } else if (!safe.keycardCollected) {
      consider(safe.x, safe.z, 2.8, {
        kind: 'safe',
        id: safe.id,
        prompt: 'Взять ключ-карту доступа А',
        sublabel: 'Из открытого кодового сейфа',
      });
    }
  }

  for (const c of crates) {
    if (c.floor !== player.floor) continue;
    if (!c.isOpen) {
      consider(c.x, c.z, 2.6, {
        kind: 'crate',
        id: c.id,
        prompt: 'Обыскать ящик',
        sublabel: c.sectorName,
      });
    } else if (c.hasBattery && !c.batteryCollected) {
      consider(c.x, c.z, 2.6, {
        kind: 'crate',
        id: c.id,
        prompt: 'Взять батарейку из ящика',
        sublabel: player.battery < 90 ? `+${BATTERY_RECHARGE_AMOUNT}% заряда сразу` : 'Положить в запас',
      });
    }
  }

  for (const n of notes) {
    if (n.floor !== player.floor) continue;
    consider(n.x, n.z, 2.7, {
      kind: 'note',
      id: n.id,
      prompt: `Читать журнал №${n.number}`,
      sublabel: n.title,
    });
  }

  for (const l of lockers) {
    if (l.floor !== player.floor) continue;
    consider(l.x, l.z, 2.55, {
      kind: 'locker',
      id: l.id,
      prompt: 'Спрятаться в шкафу',
      sublabel: 'Надёжное укрытие, если тварь не видит входа · Следите за дыханием',
    });
  }

  const cosPitch = Math.cos(player.pitch);
  const rayDirX = -Math.sin(player.yaw) * cosPitch;
  const rayDirY = Math.sin(player.pitch);
  const rayDirZ = -Math.cos(player.yaw) * cosPitch;
  const eyeY = player.y + player.eyeHeight;

  for (const d of doors) {
    if (d.floor !== player.floor) continue;
    const hit = raycastDoorLeaf(player.x, eyeY, player.z, rayDirX, rayDirY, rayDirZ, d, 2.95);
    let doorScore: number | null = null;
    if (hit) {
      doorScore = hit.dist * 0.85 - 1.55;
    } else {
      const leafDist = closestDistanceToDoorLeaf2D(player.x, player.z, d);
      if (leafDist <= 1.25) {
        const leaf = getDoorHitboxes(d)[2];
        const ldx = leaf.cx - player.x;
        const ldz = leaf.cz - player.z;
        const lLen = Math.hypot(ldx, ldz);
        const lDot = lLen > 0.04 ? (ldx * forwardX + ldz * forwardZ) / lLen : 1;
        if (lDot >= 0.35 && hasLineOfSight(player.x, player.z, leaf.cx, leaf.cz, [], d.floor)) {
          doorScore = leafDist - 1.25;
        }
      }
    }
    if (doorScore === null) continue;

    const cd = d.cooldownTimer ?? 0;
    const hasKey = d.requiredKeyId ? player.keysHeld.includes(d.requiredKeyId) : false;
    const prompt =
      cd > 0
        ? d.isOpen
          ? 'Переключение гермодвери...'
          : 'Открытие гермодвери...'
        : d.locked
          ? hasKey
            ? 'Отпереть гермодверь ключом'
            : 'Гермодверь заперта на замок'
          : d.isOpen
            ? 'Закрыть гермодверь'
            : 'Открыть гермодверь';
    const sublabel =
      cd > 0
        ? `Перезарядка механизма (${cd.toFixed(1)} с)`
        : d.locked
          ? hasKey
            ? `Использовать: ${d.requiredKeyName}`
            : `Требуется: ${d.requiredKeyName}`
          : d.label;

    if (!best || doorScore < best.score) {
      best = {
        score: doorScore,
        target: {
          kind: 'door',
          id: d.id,
          prompt,
          sublabel,
        },
      };
    }
  }

  // Main Breaker Panel (Floor 0 only)
  if (player.floor === BREAKER_PANEL_POS.floor) {
    const canInstallNow =
      !player.breakerPowered && player.fusesCarried > 0 && player.fusesInstalled < required;
    const breakerPrompt = player.breakerPowered
      ? 'Щиток под напряжением'
      : canInstallNow
        ? `Удерживайте — установить предохранитель (${installSec} сек)`
        : player.fusesInstalled >= required
          ? 'Повернуть главный рубильник'
          : `Главный щиток (${player.fusesInstalled}/${required} предохранителей)`;
    consider(BREAKER_PANEL_POS.x, BREAKER_PANEL_POS.z, 3.05, {
      kind: 'breaker',
      id: 'main_breaker',
      prompt: breakerPrompt,
      sublabel: player.breakerPowered
        ? 'Питание подано на южный шлюз'
        : canInstallNow
          ? `Щиток ${player.fusesInstalled}/${required} · При себе ${player.fusesCarried} · Монтаж создаёт шум`
          : 'Диспетчерская · Этаж 1',
      holdAction: canInstallNow,
    });
  }

  // Consumable survival pickups (sandwiches, energy drinks, glass bottles, batteries, VHS tapes)
  if (extra.pickups) {
    for (const pk of extra.pickups) {
      if (pk.collected || pk.floor !== player.floor) continue;
      const tapeNum = pk.tapeId ? getVideoTapeById(pk.tapeId)?.number : undefined;
      const meta = getInventoryItemMeta(pk.kind, tapeNum);
      consider(pk.x, pk.z, 2.65, {
        kind: 'pickup',
        id: pk.id,
        prompt: `Подобрать: ${meta.shortLabel}`,
        sublabel: `${meta.hint} · ${pk.sectorName}`,
      });
    }
  }

  // Interactive environmental distractions (CRT TVs, Radios, Breakable glass shelves)
  if (extra.distractions) {
    for (const dev of extra.distractions) {
      if (dev.floor !== player.floor || dev.broken) continue;
      const prompt =
        dev.kind === 'breakable'
          ? `Сбросить и разбить (${dev.label})`
          : dev.active
            ? `Выключить ${dev.label}`
            : `Включить ${dev.label}`;
      const sublabel =
        dev.kind === 'breakable'
          ? 'Громкий звон стекла — отвлечёт тварь'
          : dev.active
            ? 'Работает громко — приманивает тварь'
            : 'Громкий шум — уведёт тварь в этот сектор';
      consider(dev.x, dev.z, 2.75, {
        kind: 'distraction',
        id: dev.id,
        prompt,
        sublabel,
      });
    }
  }

  // Dispatch VHS/DVD Archival Video Player Terminal (Floor 0)
  if (player.floor === VIDEO_PLAYER_STATION_POS.floor) {
    const collectedCount = player.tapesCollectedIds.length;
    const tapesTotal = extra.chapterConfig
      ? getVideoTapesForChapter(extra.chapterConfig.id).length
      : VIDEO_TAPES.length;
    consider(VIDEO_PLAYER_STATION_POS.x, VIDEO_PLAYER_STATION_POS.z, 2.95, {
      kind: 'video_player',
      id: 'dispatch_vhs_player',
      prompt: 'Открыть видеоплеер VHS/DVD',
      sublabel:
        collectedCount > 0
          ? `Найдено кассет: ${collectedCount}/${tapesTotal} · Просмотр архивных записей`
          : `Найдите архивные видеокассеты (${tapesTotal} шт.) по этажам комплекса`,
    });
  }

  // Bedside Nightstand Notebook (Floor 0 Dispatch Corner)
  if (player.floor === DISPATCH_NIGHTSTAND_POS.floor) {
    const unlockedCount = Math.max(0, Math.min(4, extra.unlockedNotebookCount ?? 0));
    consider(
      DISPATCH_NIGHTSTAND_POS.x,
      DISPATCH_NIGHTSTAND_POS.z,
      2.55,
      {
        kind: 'notebook',
        id: 'dispatch_notebook',
        prompt: unlockedCount > 0 ? 'Открыть блокнот у койки' : 'Потёртый блокнот',
        sublabel:
          unlockedCount > 0
            ? `Доступно записей: ${unlockedCount}/4 · Пометки наблюдателя`
            : 'Пока нет доступных записей',
      },
      0.34
    );
  }

  // Removable Ventilation Grates sealing key-locked room ducts
  if (extra.ventGrates) {
    for (const grate of extra.ventGrates) {
      if (grate.removed || grate.floor !== player.floor) continue;
      if (!hasLineOfSight(player.x, player.z, grate.x, grate.z, doors, grate.floor)) continue;
      const linkedDoor = doors.find((d) => d.id === grate.linkedDoorId);
      const isRoomLocked = Boolean(linkedDoor?.locked);
      const target: InteractTarget = {
        kind: 'vent_grate',
        id: grate.id,
        prompt: isRoomLocked ? 'Вентиляционная решётка (закрыта)' : 'Снять вентиляционную решётку',
        sublabel: isRoomLocked
          ? `Сначала откройте комнату (${linkedDoor?.requiredKeyName ?? grate.linkedRoomLabel})`
          : `Открутить крепления · проход в ${grate.linkedRoomLabel}`,
      };
      consider(grate.x, grate.z, 2.85, target, 0.34);
      if (grate.gz === 3 || grate.gz === 11) {
        const panelZ = grate.z + (grate.gz === 3 ? TILE_SIZE * 0.44 : -TILE_SIZE * 0.44);
        consider(grate.x, panelZ, 2.65, target, 0.34);
      }
    }
  }

  // Wall-mounted Keycard Reader beside the Emergency Airlock (Floor 0, Nights with requiredKeycards > 0)
  if (player.floor === EXIT_BULKHEAD_POS.floor && reqCards > 0) {
    const appliedCount = player.keycardsApplied.length;
    const nextUnapplied = player.keycardsHeld.find((id) => !player.keycardsApplied.includes(id));
    const readerPrompt = !player.breakerPowered
      ? 'Считыватель обесточен'
      : appliedCount >= reqCards
        ? 'Доступ к шлюзу разрешён'
        : nextUnapplied
          ? 'Приложить ключ-карту к считывателю'
          : 'Нужна ключ-карта доступа';
    const readerSublabel = !player.breakerPowered
      ? 'Сначала восстановите питание на главном щитке'
      : appliedCount >= reqCards
        ? 'Карты подтверждены — откройте аварийный шлюз'
        : nextUnapplied
          ? `Применено: ${appliedCount}/${reqCards} · Карт при себе: ${player.keycardsHeld.length}`
          : `Применено: ${appliedCount}/${reqCards} · Найдено: ${player.keycardsHeld.length}/${reqCards}`;

    consider(
      AIRLOCK_READER_POS.x,
      AIRLOCK_READER_POS.z,
      2.95,
      {
        kind: 'airlock_reader',
        id: 'airlock_reader',
        prompt: readerPrompt,
        sublabel: readerSublabel,
      },
      0.52
    );
  }

  // Exit Blast Bulkhead (Floor 0 only) — strictly requires Power AND applied keycards at the reader!
  if (player.floor === EXIT_BULKHEAD_POS.floor) {
    const hasAppliedAll = player.keycardsApplied.length >= reqCards;
    const canEscape = player.breakerPowered && hasAppliedAll;
    const missingParts: string[] = [];
    if (!player.breakerPowered) missingParts.push('нет питания щитка');
    if (!hasAppliedAll) {
      if (player.keycardsHeld.length > player.keycardsApplied.length) {
        missingParts.push(
          `приложите карты к считывателю (${player.keycardsApplied.length}/${reqCards})`
        );
      } else {
        missingParts.push(
          `ключ-карты у считывателя (${player.keycardsApplied.length}/${reqCards})`
        );
      }
    }
    consider(EXIT_BULKHEAD_POS.x, EXIT_BULKHEAD_POS.z, 3.15, {
      kind: 'exit',
      id: 'exit_bulkhead',
      prompt: canEscape ? 'Открыть выходной шлюз' : 'Шлюз заблокирован',
      sublabel: canEscape
        ? 'Покинуть Корпус-4'
        : `Требуется: ${missingParts.join(' и ')}`,
    });
  }

  return best ? (best as { score: number; target: InteractTarget }).target : null;
}

export interface InteractionOutcome {
  statusMessage?: string;
  openedNote?: FieldNoteContent;
  openedNotebook?: boolean;
  openedSafe?: CodeSafeEntity;
  openedVideoPlayer?: boolean;
  removedVentGrateId?: string;
  escaped?: boolean;
  soundEvent?:
    | 'fuse'
    | 'crate_open'
    | 'battery'
    | 'note'
    | 'door'
    | 'unlock'
    | 'key'
    | 'keycard'
    | 'keycard_accepted'
    | 'safe_open'
    | 'locker'
    | 'breaker_insert'
    | 'breaker_alarm'
    | 'tv_toggle'
    | 'radio_toggle'
    | 'glass_break'
    | 'tape_pickup'
    | 'item_pickup'
    | 'grate_remove'
    | 'locked';
  noiseBurst?: {
    x: number;
    z: number;
    floor?: number;
    radius: number;
    priority?: 'normal' | 'alarm' | 'distraction';
  };
}

/**
 * Unlocks the Code Safe if the entered 4-digit PIN matches.
 */
export function tryUnlockCodeSafe(
  safe: CodeSafeEntity,
  enteredCode: string
): { unlocked: boolean; statusMessage: string } {
  const clean = enteredCode.trim();
  if (safe.unlocked) {
    return { unlocked: true, statusMessage: 'Сейф уже открыт.' };
  }
  if (clean === safe.code) {
    safe.unlocked = true;
    return {
      unlocked: true,
      statusMessage: 'Код принят! Заберите ключ-карту доступа А из сейфа [E].',
    };
  }
  return {
    unlocked: false,
    statusMessage: 'НЕВЕРНЫЙ КОД. Проверьте найденные записки персонала.',
  };
}

/**
 * Applies a single-press player interaction against world entities cleanly and deterministically.
 */
export function applyInteraction(
  target: InteractTarget,
  player: PlayerState,
  stalker: StalkerState,
  fuses: FuseEntity[],
  notes: FieldNoteContent[],
  doors: DoorEntity[],
  lockers: LockerEntity[],
  crates: CrateEntity[] = [],
  difficulty: Difficulty = 'normal',
  extra: ExtraInteractables = {}
): InteractionOutcome {
  const required = getRequiredFuses(difficulty, extra.chapterConfig);
  const reqCards = getRequiredKeycards(extra.chapterConfig);

  if (target.kind === 'fuse') {
    const fuse = fuses.find((f) => f.id === target.id && !f.collected);
    if (!fuse) return {};
    fuse.collected = true;
    player.fusesCarried += 1;
    return {
      statusMessage: `Предохранитель подобран (${player.fusesCarried + player.fusesInstalled}/${required})`,
      soundEvent: 'fuse',
    };
  }

  if (target.kind === 'key' && extra.keys) {
    const key = extra.keys.find((k) => k.id === target.id && !k.collected);
    if (!key) return {};
    key.collected = true;
    if (!player.keysHeld.includes(key.id)) {
      player.keysHeld.push(key.id);
    }
    return {
      statusMessage: `Подобран ключ: ${key.name}`,
      soundEvent: 'key',
    };
  }

  if (target.kind === 'keycard' && extra.ventKeycard) {
    const card = extra.ventKeycard;
    if (card.id !== target.id || card.collected) return {};
    card.collected = true;
    if (!player.keycardsHeld.includes('card_vent')) {
      player.keycardsHeld.push('card_vent');
    }
    return {
      statusMessage: `Ключ-карта доступа Б найдена в вентиляции! (${player.keycardsHeld.length}/${reqCards})`,
      soundEvent: 'keycard',
    };
  }

  if (target.kind === 'safe' && extra.codeSafe && extra.codeSafe.id === target.id) {
    const safe = extra.codeSafe;
    if (!safe.unlocked) {
      return {
        openedSafe: safe,
        soundEvent: 'note',
      };
    }
    if (!safe.keycardCollected) {
      safe.keycardCollected = true;
      if (!player.keycardsHeld.includes('card_safe')) {
        player.keycardsHeld.push('card_safe');
      }
      return {
        statusMessage: `Ключ-карта доступа А взята из сейфа! (${player.keycardsHeld.length}/${reqCards})`,
        soundEvent: 'keycard',
      };
    }
    return {};
  }

  if (target.kind === 'crate') {
    const crate = crates.find((c) => c.id === target.id);
    if (!crate) return {};
    if (!crate.isOpen) {
      crate.isOpen = true;
      return {
        statusMessage: crate.hasBattery
          ? 'В ящике лежит батарейка для фонаря! Нажмите [E], чтобы забрать.'
          : 'Ящик пуст.',
        soundEvent: 'crate_open',
        noiseBurst: {
          x: crate.x,
          z: crate.z,
          floor: crate.floor,
          radius: 7.5,
          priority: 'normal',
        },
      };
    }
    if (crate.hasBattery && !crate.batteryCollected) {
      if (player.battery < 85) {
        crate.batteryCollected = true;
        player.battery = Math.min(100, player.battery + BATTERY_RECHARGE_AMOUNT);
        return {
          statusMessage: `Батарейка установлена (+${BATTERY_RECHARGE_AMOUNT}% заряда фонаря)`,
          soundEvent: 'battery',
        };
      }
      const meta = getInventoryItemMeta('battery');
      const maxSlots = getEffectiveMaxInventorySlots(player);
      const res = addInventoryItem(
        player.inventory,
        {
          id: `bat_${crate.id}`,
          kind: 'battery',
          label: meta.label,
          shortLabel: meta.shortLabel,
        },
        maxSlots
      );
      if (res.added) {
        crate.batteryCollected = true;
        return {
          statusMessage: `Батарейка убрана в слот ${res.slotIndex + 1} инвентаря`,
          soundEvent: 'battery',
        };
      }
      crate.batteryCollected = true;
      player.spareBatteries += 1;
      return {
        statusMessage: `Инвентарь полон — батарейка в запас (запасных: ${player.spareBatteries})`,
        soundEvent: 'battery',
      };
    }
    return {};
  }

  if (target.kind === 'pickup' && extra.pickups) {
    const pk = extra.pickups.find((p) => p.id === target.id && !p.collected);
    if (!pk) return {};

    // VHS Tapes always go cleanly into the player's tape pouch (never blocked by tactical slots!)
    if (pk.kind === 'tape' && pk.tapeId) {
      pk.collected = true;
      if (!player.tapesCollectedIds.includes(pk.tapeId)) {
        player.tapesCollectedIds.push(pk.tapeId);
      }
      const tapeDef = getVideoTapeById(pk.tapeId);
      const tapesTotal = extra.chapterConfig
        ? getVideoTapesForChapter(extra.chapterConfig.id).length
        : VIDEO_TAPES.length;
      return {
        statusMessage: `Найдена ${tapeDef ? tapeDef.title : 'видеокассета'} (${player.tapesCollectedIds.length}/${tapesTotal}) — посмотрите в Диспетчерской`,
        soundEvent: 'tape_pickup',
      };
    }

    const meta = getInventoryItemMeta(pk.kind);
    const maxSlots = getEffectiveMaxInventorySlots(player);
    const added = addInventoryItem(
      player.inventory,
      {
        id: pk.id,
        kind: pk.kind,
        label: meta.label,
        shortLabel: meta.shortLabel,
      },
      maxSlots
    );
    if (!added.added) {
      return {
        statusMessage: player.handInjured
          ? 'Повреждённая рука ограничивает инвентарь (4 слота)! Освободите место [Q/G].'
          : 'Инвентарь заполнен! Используйте [Q] или выбросьте предмет [G].',
        soundEvent: 'locked',
      };
    }
    pk.collected = true;
    return {
      statusMessage: `Подобрано в слот ${added.slotIndex + 1}: ${meta.label} (${meta.hint})`,
      soundEvent: pk.kind === 'battery' ? 'battery' : 'item_pickup',
    };
  }

  if (target.kind === 'distraction' && extra.distractions) {
    const dev = extra.distractions.find((d) => d.id === target.id && !d.broken);
    if (!dev) return {};
    if (dev.kind === 'breakable') {
      dev.broken = true;
      dev.active = false;
      return {
        statusMessage: `${dev.label}: стекло разбито! Шум приманит тварь сюда.`,
        soundEvent: 'glass_break',
        noiseBurst: {
          x: dev.x,
          z: dev.z,
          floor: dev.floor,
          radius: dev.noiseRadius,
          priority: 'distraction',
        },
      };
    }
    dev.active = !dev.active;
    dev.activeTimer = dev.active ? (dev.kind === 'tv' ? 18.0 : 16.0) : 0;
    dev.pulseCooldown = 0.25;
    if (dev.active) {
      return {
        statusMessage: `${dev.label} включён на полную громкость — уходите, тварь идёт на шум!`,
        soundEvent: dev.kind === 'tv' ? 'tv_toggle' : 'radio_toggle',
        noiseBurst: {
          x: dev.x,
          z: dev.z,
          floor: dev.floor,
          radius: dev.noiseRadius,
          priority: 'distraction',
        },
      };
    }
    return {
      statusMessage: `${dev.label} выключен.`,
      soundEvent: dev.kind === 'tv' ? 'tv_toggle' : 'radio_toggle',
    };
  }

  if (target.kind === 'video_player') {
    return {
      openedVideoPlayer: true,
      soundEvent: 'tape_pickup',
    };
  }

  if (target.kind === 'notebook') {
    const unlockedCount = Math.max(0, Math.min(4, extra.unlockedNotebookCount ?? 0));
    if (unlockedCount <= 0) {
      return {
        statusMessage: 'В блокноте пока нет доступных записей.',
        soundEvent: 'locked',
      };
    }
    return {
      openedNotebook: true,
      soundEvent: 'note',
    };
  }

  if (target.kind === 'vent_grate' && extra.ventGrates) {
    const grate = extra.ventGrates.find((g) => g.id === target.id && !g.removed);
    if (!grate) return {};
    const linkedDoor = doors.find((d) => d.id === grate.linkedDoorId);
    if (linkedDoor && linkedDoor.locked) {
      return {
        statusMessage: `Сначала нужно открыть комнату (${linkedDoor.requiredKeyName ?? grate.linkedRoomLabel}) — решётка заперта изнутри!`,
        soundEvent: 'locked',
      };
    }
    grate.removed = true;
    return {
      removedVentGrateId: grate.id,
      statusMessage: `Вентиляционная решётка снята — проход в ${grate.linkedRoomLabel} открыт.`,
      soundEvent: 'grate_remove',
      noiseBurst: {
        x: grate.x,
        z: grate.z,
        floor: grate.floor,
        radius: 10.5,
        priority: 'normal',
      },
    };
  }

  if (target.kind === 'note') {
    const note = notes.find((n) => n.id === target.id);
    if (!note) return {};
    note.read = true;
    if (!player.notesReadIds.includes(note.id)) {
      player.notesReadIds.push(note.id);
    }
    return {
      openedNote: note,
      soundEvent: 'note',
    };
  }

  if (target.kind === 'door') {
    const door = doors.find((d) => d.id === target.id);
    if (!door) return {};
    if ((door.cooldownTimer ?? 0) > 0) {
      return {};
    }
    if (door.locked) {
      if (door.requiredKeyId && player.keysHeld.includes(door.requiredKeyId)) {
        door.locked = false;
        door.openDir = computeDoorOpenDir(door, player.x, player.z);
        door.isOpen = true;
        door.cooldownTimer = 1.0;
        const dp = gridToWorld(door.gx, door.gz);
        return {
          statusMessage: `Замок снят: ${door.requiredKeyName}`,
          soundEvent: 'unlock',
          noiseBurst: { x: dp.x, z: dp.z, floor: door.floor, radius: 13.0, priority: 'normal' },
        };
      }
      return {
        statusMessage: `Дверь заперта! Нужен ключ: ${door.requiredKeyName ?? 'Ключ сектора'}`,
        soundEvent: 'locked',
      };
    }
    const nextOpen = !door.isOpen;
    if (nextOpen) {
      door.openDir = computeDoorOpenDir(door, player.x, player.z);
    }
    door.isOpen = nextOpen;
    door.cooldownTimer = 1.0;
    const dp = gridToWorld(door.gx, door.gz);
    return {
      soundEvent: 'door',
      noiseBurst: { x: dp.x, z: dp.z, floor: door.floor, radius: 13.0, priority: 'normal' },
    };
  }

  if (target.kind === 'locker') {
    const locker = lockers.find((l) => l.id === target.id);
    if (!locker) return {};
    if (player.hidingLockerId === locker.id) {
      player.hidingLockerId = null;
      player.x = locker.exitX;
      player.z = locker.exitZ;
      player.yaw = locker.facingYaw;
      return {
        statusMessage: 'Вы вышли из укрытия и перевели дыхание',
        soundEvent: 'locker',
        noiseBurst: {
          x: locker.x,
          z: locker.z,
          floor: locker.floor,
          radius: 5.5,
          priority: 'normal',
        },
      };
    }
    // Fair LOS check: Stalker only catches you entering a locker if it genuinely sees you nearby!
    const hasClearSight =
      stalker.floor === player.floor &&
      stalker.distanceToPlayer < 9.5 &&
      (stalker.phase === 'hunt' || stalker.distanceToPlayer < 5.0) &&
      hasLineOfSight(stalker.x, stalker.z, player.x, player.z, doors, player.floor);
    stalker.sawPlayerEnterLocker = hasClearSight;
    player.hidingLockerId = locker.id;
    player.x = locker.x;
    player.z = locker.z;
    player.yaw = locker.facingYaw;
    player.pitch = 0;
    player.flashlightOn = false;
    player.isInstallingFuse = false;
    player.fuseInstallElapsed = 0;
    return {
      statusMessage: hasClearSight
        ? 'Оно видело, как вы зашли в шкаф!'
        : 'Вы скрылись в шкафу. Дышите ровно — при близости твари воздух тает быстрее.',
      soundEvent: 'locker',
      noiseBurst: {
        x: locker.x,
        z: locker.z,
        floor: locker.floor,
        radius: 4.2,
        priority: 'normal',
      },
    };
  }

  if (target.kind === 'breaker') {
    if (player.breakerPowered) {
      return {
        statusMessage:
          player.keycardsApplied.length >= reqCards
            ? 'Питание подано — бегите к южному шлюзу!'
            : player.keycardsHeld.length >= reqCards
              ? `Питание подано — приложите ключ-карты к считывателю у шлюза (${player.keycardsApplied.length}/${reqCards})`
              : `Питание подано, но нужны ключ-карты доступа (${player.keycardsHeld.length}/${reqCards})`,
        soundEvent: 'locked',
      };
    }
    if (player.fusesCarried > 0 && player.fusesInstalled < required) {
      const sec = getFuseInstallDuration(difficulty, extra.chapterConfig);
      return {
        statusMessage: `Удерживайте [E] ${sec} сек., чтобы установить предохранитель`,
      };
    }
    if (player.fusesInstalled >= required) {
      player.breakerPowered = true;
      return {
        statusMessage:
          reqCards === 0
            ? 'Питание восстановлено! Сирена шлюза запущена — бегите на юг!'
            : player.keycardsHeld.length >= reqCards
              ? `Питание восстановлено! Приложите ключ-карты к считывателю у шлюза (${player.keycardsApplied.length}/${reqCards}).`
              : `Питание восстановлено! Найдите ключ-карты (${player.keycardsHeld.length}/${reqCards}) и приложите к считывателю.`,
        soundEvent: 'breaker_alarm',
        noiseBurst: {
          x: BREAKER_PANEL_POS.x,
          z: BREAKER_PANEL_POS.z,
          floor: BREAKER_PANEL_POS.floor,
          radius: 48,
          priority: 'alarm',
        },
      };
    }
    return {
      statusMessage: `Не хватает предохранителей (${player.fusesInstalled}/${required})`,
      soundEvent: 'locked',
    };
  }

  if (target.kind === 'airlock_reader') {
    if (reqCards <= 0) {
      return {
        statusMessage: 'На этой смене ключ-карты не требуются — откройте шлюз.',
        soundEvent: 'locked',
      };
    }
    if (!player.breakerPowered) {
      return {
        statusMessage: 'Считыватель обесточен! Восстановите питание на главном щитке (Этаж 1).',
        soundEvent: 'locked',
      };
    }
    if (player.keycardsApplied.length >= reqCards) {
      return {
        statusMessage: 'Доступ уже разрешён! Откройте аварийный шлюз.',
        soundEvent: 'locked',
      };
    }
    const nextCard = player.keycardsHeld.find((id) => !player.keycardsApplied.includes(id));
    if (!nextCard) {
      return {
        statusMessage: `Нужна ключ-карта доступа (${player.keycardsApplied.length}/${reqCards})! Сначала найдите карту.`,
        soundEvent: 'locked',
      };
    }
    if (!player.keycardsApplied.includes(nextCard)) {
      player.keycardsApplied.push(nextCard);
    }
    const appliedNow = player.keycardsApplied.length;
    return {
      statusMessage:
        appliedNow >= reqCards
          ? `Карта принята (${appliedNow}/${reqCards})! Доступ разрешён — откройте аварийный шлюз.`
          : `Карта принята (${appliedNow}/${reqCards})! Приложите следующую ключ-карту к считывателю.`,
      soundEvent: 'keycard_accepted',
    };
  }

  if (target.kind === 'exit') {
    const hasAppliedAll = player.keycardsApplied.length >= reqCards;
    if (player.breakerPowered && hasAppliedAll) {
      return {
        escaped: true,
        statusMessage: 'Гермошлюз открыт! Вы выбрались из Корпуса-4!',
        soundEvent: 'door',
      };
    }
    if (!player.breakerPowered && !hasAppliedAll) {
      return {
        statusMessage: `Шлюз заблокирован: восстановите питание и приложите карты к считывателю (${player.keycardsApplied.length}/${reqCards})`,
        soundEvent: 'locked',
      };
    }
    if (!player.breakerPowered) {
      return {
        statusMessage: 'Шлюз обесточен: восстановите питание на главном щитке (Этаж 1)',
        soundEvent: 'locked',
      };
    }
    if (player.keycardsHeld.length > player.keycardsApplied.length) {
      return {
        statusMessage: `Приложите ключ-карту к считывателю справа от шлюза (${player.keycardsApplied.length}/${reqCards})!`,
        soundEvent: 'locked',
      };
    }
    return {
      statusMessage:
        reqCards === 1
          ? extra.chapterConfig?.enableSafe
            ? `Нужна ключ-карта у считывателя (${player.keycardsApplied.length}/${reqCards}): ищите в сейфе («АРХИВ», Этаж 2) или в вентиляции`
            : `Нужна ключ-карта у считывателя (${player.keycardsApplied.length}/${reqCards}): ищите в вентиляции`
          : `Приложите обе ключ-карты к считывателю (${player.keycardsApplied.length}/${reqCards}): одна в кодовом сейфе, вторая в вентиляции`,
      soundEvent: 'locked',
    };
  }

  return {};
}
