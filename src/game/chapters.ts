import type { ChapterId, Difficulty, InjuryState, SavedRecords } from './types.ts';

export type StalkerAggressionMode = 'intro' | 'standard' | 'hunter' | 'nightmare';

export interface ChapterConfig {
  id: ChapterId;
  nightLabel: string;
  title: string;
  subtitle: string;
  summary: string;
  difficulty: Difficulty;
  /** Highest floor index (0 = Floor 1 only, 1 = Floors 1-2, 2 = all 3 floors) where objectives & patrols focus. */
  maxFloor: 0 | 1 | 2;
  requiredFuses: number;
  fuseInstallSec: number;
  requiredKeycards: 0 | 1 | 2;
  enableSafe: boolean;
  enableVentKeycard: boolean;
  lockedDoorsCount: number;
  stalkerMode: StalkerAggressionMode;
  /** Multiplier on base Stalker movement speed. */
  stalkerSpeedMult: number;
  /** Initial grace window (seconds) where the stalker patrols far from Dispatch so newcomers orient cleanly. */
  gracePeriodSec: number;
  /** Whether the stalker uses ceiling-watch ambushes in this chapter. */
  allowCeilingAmbush: boolean;
  /** Rate at which camping inside vents raises flush danger (per second when stalker is close). */
  ventFlushRate: number;
  /** Show step-by-step non-intrusive onboarding checklist by default. */
  tutorialEnabled: boolean;
}

export const CHAPTER_CONFIGS: readonly ChapterConfig[] = [
  {
    id: 1,
    nightLabel: 'НОЧЬ 1',
    title: 'Смена приёма',
    subtitle: 'Обучение · 1 этаж · 2 предохранителя',
    summary:
      'Освойте управление, фонарь, карту, вентиляцию и шкафы на первом этаже. Сущность держится осторожно, давая время привыкнуть к комплексу.',
    difficulty: 'normal',
    maxFloor: 0,
    requiredFuses: 2,
    fuseInstallSec: 3.0,
    requiredKeycards: 0,
    enableSafe: false,
    enableVentKeycard: false,
    lockedDoorsCount: 0,
    stalkerMode: 'intro',
    stalkerSpeedMult: 0.84,
    gracePeriodSec: 18,
    allowCeilingAmbush: false,
    ventFlushRate: 0.14,
    tutorialEnabled: true,
  },
  {
    id: 2,
    nightLabel: 'НОЧЬ 2',
    title: 'Первая встреча',
    subtitle: 'Охота · 3 этажа · 3 предохр. + 1 карта',
    summary:
      'Сущность начинает полноценную охоту по трём ярусам. Используйте шкафы с умом и не засиживайтесь в вентиляции — тварь слышит металл.',
    difficulty: 'normal',
    maxFloor: 2,
    requiredFuses: 3,
    fuseInstallSec: 4.0,
    requiredKeycards: 1,
    enableSafe: true,
    enableVentKeycard: true,
    lockedDoorsCount: 1,
    stalkerMode: 'standard',
    stalkerSpeedMult: 0.98,
    gracePeriodSec: 6,
    allowCeilingAmbush: false,
    ventFlushRate: 0.19,
    tutorialEnabled: false,
  },
  {
    id: 3,
    nightLabel: 'НОЧЬ 3',
    title: 'Верхние ярусы',
    subtitle: 'Весь бункер · 3 этажа · 4 предохр. + 2 карты',
    summary:
      'Все три этажа, кодовый сейф, запертые отсеки и потолочные засады. Сущность активно проверяет укрытия и перекрывает пути отхода.',
    difficulty: 'normal',
    maxFloor: 2,
    requiredFuses: 4,
    fuseInstallSec: 5.0,
    requiredKeycards: 2,
    enableSafe: true,
    enableVentKeycard: true,
    lockedDoorsCount: 3,
    stalkerMode: 'hunter',
    stalkerSpeedMult: 1.04,
    gracePeriodSec: 2,
    allowCeilingAmbush: true,
    ventFlushRate: 0.23,
    tutorialEnabled: false,
  },
  {
    id: 4,
    nightLabel: 'НОЧЬ 4',
    title: 'Изоляция (Кошмар)',
    subtitle: 'Максимум · 3 этажа · 6 предохр. + 2 карты',
    summary:
      'Финальная смена: повышенная скорость охоты, быстрое вскрытие вентиляции, долгий монтаж щитка и абсолютное напряжение.',
    difficulty: 'nightmare',
    maxFloor: 2,
    requiredFuses: 6,
    fuseInstallSec: 7.0,
    requiredKeycards: 2,
    enableSafe: true,
    enableVentKeycard: true,
    lockedDoorsCount: 3,
    stalkerMode: 'nightmare',
    stalkerSpeedMult: 1.12,
    gracePeriodSec: 0,
    allowCeilingAmbush: true,
    ventFlushRate: 0.28,
    tutorialEnabled: false,
  },
];

export function getChapterConfig(id: ChapterId): ChapterConfig {
  return CHAPTER_CONFIGS.find((c) => c.id === id) ?? CHAPTER_CONFIGS[0];
}

export function getNextChapterId(id: ChapterId): ChapterId | null {
  if (id === 1) return 2;
  if (id === 2) return 3;
  if (id === 3) return 4;
  return null;
}

export function isValidChapterId(value: unknown): value is ChapterId {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export interface CampaignProgressLike {
  activeChapter?: ChapterId | null;
  hasActiveSave?: boolean;
  completedChapters?: readonly ChapterId[];
}

/**
 * Resolves the FNAF-style "Continue" night:
 * - Returns null when the player has never started or completed a night yet.
 * - Prefers explicit `activeChapter` when a save exists, otherwise advances to the next uncompleted night (capped at 4).
 */
export function getContinueChapter(records: CampaignProgressLike): ChapterId | null {
  const completed = (records.completedChapters ?? []).filter((c): c is ChapterId => isValidChapterId(c));
  if (records.hasActiveSave && isValidChapterId(records.activeChapter)) {
    return records.activeChapter;
  }
  if (completed.length === 0) {
    return null;
  }
  const highestDone = Math.max(...completed) as ChapterId;
  return getNextChapterId(highestDone) ?? 4;
}

/**
 * Highest night index unlocked for direct replay (1..4).
 */
export function getMaxUnlockedChapter(records: CampaignProgressLike): ChapterId {
  const completed = (records.completedChapters ?? []).filter((c): c is ChapterId => isValidChapterId(c));
  let maxCh: ChapterId = 1;
  if (isValidChapterId(records.activeChapter) && records.activeChapter > maxCh) {
    maxCh = records.activeChapter;
  }
  if (completed.length > 0) {
    const highestDone = Math.max(...completed) as ChapterId;
    const next = getNextChapterId(highestDone) ?? 4;
    if (next > maxCh) maxCh = next;
  }
  return maxCh;
}

export function createDefaultInjuryState(): InjuryState {
  return {
    handInjured: false,
    eyeInjured: false,
    legInjured: false,
  };
}

export function sanitizeInjuryState(raw?: Partial<InjuryState> | null): InjuryState {
  return {
    handInjured: Boolean(raw?.handInjured),
    eyeInjured: Boolean(raw?.eyeInjured),
    legInjured: Boolean(raw?.legInjured),
  };
}

/**
 * Applies cumulative post-night injuries & bedside notebook entry unlocks idempotently per completed night:
 * - Night 1 cleared -> handInjured (4 inventory slots + bandage) + Notebook Entry #1
 * - Night 2 cleared -> eyeInjured (mild smooth right-side WebGL blur) + Notebook Entry #2
 * - Night 3 cleared -> legInjured (stamina drain x2, regen x0.5) + Notebook Entry #3
 * - Night 4 cleared -> no new injury + Notebook Entry #4
 */
export function applyCompletedNightCampaignRewards(
  records: SavedRecords,
  completedNight: ChapterId
): SavedRecords {
  const prevApplied = (records.injuriesAppliedNights ?? []).filter((c): c is ChapterId =>
    isValidChapterId(c)
  );
  const appliedSet = new Set<ChapterId>(prevApplied);
  const prevInjuries = sanitizeInjuryState(records.injuries);
  const nextInjuries: InjuryState = { ...prevInjuries };

  if (!appliedSet.has(completedNight)) {
    appliedSet.add(completedNight);
    if (completedNight === 1) {
      nextInjuries.handInjured = true;
    } else if (completedNight === 2) {
      nextInjuries.eyeInjured = true;
    } else if (completedNight === 3) {
      nextInjuries.legInjured = true;
    }
  }

  // Ensure lower-night notebook entry is also unlocked if chapter N is cleared
  const minUnlocked = completedNight;
  const unlockedNotebookEntries = Math.max(
    minUnlocked,
    Math.min(4, Math.floor(records.unlockedNotebookEntries ?? 0))
  );

  return {
    ...records,
    injuries: nextInjuries,
    injuriesAppliedNights: Array.from(appliedSet).sort((a, b) => a - b),
    unlockedNotebookEntries,
  };
}

export function resetCampaignSaveState(records: SavedRecords): SavedRecords {
  return {
    ...records,
    completedChapters: [],
    activeChapter: 1,
    hasActiveSave: true,
    injuries: createDefaultInjuryState(),
    injuriesAppliedNights: [],
    unlockedNotebookEntries: 0,
    readNotebookEntries: [],
    removedVentGrates: [],
  };
}

