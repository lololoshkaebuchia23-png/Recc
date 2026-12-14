import { useCallback, useEffect, useRef, useState } from 'react';
import { BunkerMapModal } from './components/BunkerMapModal';
import { CodeSafeModal } from './components/CodeSafeModal';
import { ContentWarningOverlay } from './components/ContentWarningOverlay';
import { DifficultyModal } from './components/DifficultyModal';
import { EndingCutsceneOverlay } from './components/EndingCutsceneOverlay';
import { FeedbackModal } from './components/FeedbackModal';
import { GameHud, HudDomRefs } from './components/GameHud';
import { GraphicsSettingsModal } from './components/GraphicsSettingsModal';
import { NoteModal } from './components/NoteModal';
import { NotebookModal } from './components/NotebookModal';
import { PrologueModal } from './components/PrologueModal';
import { StatusModals } from './components/StatusModals';
import { StoryCutsceneOverlay } from './components/StoryCutsceneOverlay';
import { TapePlayerModal } from './components/TapePlayerModal';
import { TitleScreen } from './components/TitleScreen';
import { WindowsExportModal } from './components/WindowsExportModal';
import type { HighFreqMetrics, HorrorGameEngine } from './engine/horrorEngine';
import {
  applyCompletedNightCampaignRewards,
  createDefaultInjuryState,
  getContinueChapter,
  getNextChapterId,
  isValidChapterId,
  resetCampaignSaveState,
  sanitizeInjuryState,
} from './game/chapters';
import { isWindowsDesktopBuild } from './game/desktopEnv';
import { IntroSoundCue } from './game/introStory';
import {
  AudioSettings,
  ChapterId,
  ControlBindings,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROL_BINDINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  Difficulty,
  GameSnapshot,
  GRAPHICS_QUALITY_CONFIG,
  GraphicsQualityPreset,
  GraphicsSettings,
  PLAYER_SKINS,
  PlayerSkinId,
  SavedRecords,
} from './game/types';

const STORAGE_KEY = 'korpus4_records_v2';
const CALLSIGN_STORAGE_KEY = 'korpus4_callsign_v1';
const SKIN_STORAGE_KEY = 'korpus4_skin_v1';

function loadSkin(): PlayerSkinId {
  try {
    const v = localStorage.getItem(SKIN_STORAGE_KEY);
    if (v && PLAYER_SKINS.some((s) => s.id === v)) {
      return v as PlayerSkinId;
    }
  } catch {
    // Ignore
  }
  return 'engineer';
}

function saveSkin(skin: PlayerSkinId): void {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, skin);
  } catch {
    // Ignore
  }
}

function loadCallsign(): string {
  try {
    return localStorage.getItem(CALLSIGN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveCallsign(name: string): void {
  try {
    localStorage.setItem(CALLSIGN_STORAGE_KEY, name);
  } catch {
    // Ignore
  }
}

function sanitizeAudio(raw?: Partial<AudioSettings>): AudioSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AUDIO_SETTINGS };
  const clamp01 = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
  return {
    master: clamp01(raw.master, DEFAULT_AUDIO_SETTINGS.master),
    ambient: clamp01(raw.ambient, DEFAULT_AUDIO_SETTINGS.ambient),
    sfx: clamp01(raw.sfx, DEFAULT_AUDIO_SETTINGS.sfx),
    monster: clamp01(raw.monster, DEFAULT_AUDIO_SETTINGS.monster),
  };
}

function sanitizeGraphics(raw?: Partial<GraphicsSettings>): GraphicsSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GRAPHICS_SETTINGS };
  const brightness =
    typeof raw.brightness === 'number' && Number.isFinite(raw.brightness)
      ? Math.max(-0.25, Math.min(0.55, raw.brightness))
      : DEFAULT_GRAPHICS_SETTINGS.brightness;
  const contrast =
    typeof raw.contrast === 'number' && Number.isFinite(raw.contrast)
      ? Math.max(0.85, Math.min(1.35, raw.contrast))
      : DEFAULT_GRAPHICS_SETTINGS.contrast;
  const filmGrain =
    typeof raw.filmGrain === 'number' && Number.isFinite(raw.filmGrain)
      ? Math.max(0, Math.min(1, raw.filmGrain))
      : DEFAULT_GRAPHICS_SETTINGS.filmGrain;
  const validPreset =
    raw.preset === 'standard' || raw.preset === 'abyss' || raw.preset === 'vhs' || raw.preset === 'nvg'
      ? raw.preset
      : DEFAULT_GRAPHICS_SETTINGS.preset;
  const qualityPreset: GraphicsQualityPreset =
    raw.qualityPreset && raw.qualityPreset in GRAPHICS_QUALITY_CONFIG
      ? raw.qualityPreset
      : DEFAULT_GRAPHICS_SETTINGS.qualityPreset;
  return {
    brightness,
    contrast,
    preset: validPreset,
    qualityPreset,
    filmGrain,
    chromaticAberration:
      typeof raw.chromaticAberration === 'boolean'
        ? raw.chromaticAberration
        : DEFAULT_GRAPHICS_SETTINGS.chromaticAberration,
  };
}

function sanitizeCompletedChapters(raw: unknown): ChapterId[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<ChapterId>();
  for (const item of raw) {
    if (isValidChapterId(item)) unique.add(item);
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function sanitizeBestChapterSec(raw: unknown): Partial<Record<ChapterId, number>> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<Record<ChapterId, number>> = {};
  for (const id of [1, 2, 3, 4] as ChapterId[]) {
    const v = (raw as Record<string, unknown>)[String(id)];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[id] = Math.floor(v);
    }
  }
  return out;
}

function sanitizeControls(raw?: Partial<ControlBindings>): ControlBindings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONTROL_BINDINGS };
  const validKey = (k: unknown, fallback: string) =>
    typeof k === 'string' && k.length > 0 && k.length <= 24 ? k : fallback;
  return {
    peekLeftKey: validKey(raw.peekLeftKey, DEFAULT_CONTROL_BINDINGS.peekLeftKey),
    peekRightKey: validKey(raw.peekRightKey, DEFAULT_CONTROL_BINDINGS.peekRightKey),
  };
}

function sanitizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && item.length <= 48) {
      seen.add(item);
    }
  }
  return Array.from(seen);
}

function loadRecords(): SavedRecords {
  const fallback: SavedRecords = {
    bestNormalSec: null,
    bestNightmareSec: null,
    completedChapters: [],
    bestChapterSec: {},
    activeChapter: null,
    hasActiveSave: false,
    injuries: createDefaultInjuryState(),
    injuriesAppliedNights: [],
    unlockedNotebookEntries: 0,
    readNotebookEntries: [],
    removedVentGrates: [],
    muted: false,
    graphics: { ...DEFAULT_GRAPHICS_SETTINGS },
    audio: { ...DEFAULT_AUDIO_SETTINGS },
    controls: { ...DEFAULT_CONTROL_BINDINGS },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('korpus4_records_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    const completedChapters = sanitizeCompletedChapters(parsed.completedChapters);
    const activeChapter = isValidChapterId(parsed.activeChapter) ? parsed.activeChapter : null;
    const hasActiveSave = Boolean(parsed.hasActiveSave) || completedChapters.length > 0 || activeChapter !== null;
    let base: SavedRecords = {
      bestNormalSec: typeof parsed.bestNormalSec === 'number' ? parsed.bestNormalSec : null,
      bestNightmareSec: typeof parsed.bestNightmareSec === 'number' ? parsed.bestNightmareSec : null,
      completedChapters,
      bestChapterSec: sanitizeBestChapterSec(parsed.bestChapterSec),
      activeChapter,
      hasActiveSave,
      injuries: sanitizeInjuryState(parsed.injuries),
      injuriesAppliedNights: sanitizeCompletedChapters(parsed.injuriesAppliedNights),
      unlockedNotebookEntries:
        typeof parsed.unlockedNotebookEntries === 'number' && Number.isFinite(parsed.unlockedNotebookEntries)
          ? Math.max(0, Math.min(4, Math.floor(parsed.unlockedNotebookEntries)))
          : 0,
      readNotebookEntries: sanitizeStringList(parsed.readNotebookEntries),
      removedVentGrates: sanitizeStringList(parsed.removedVentGrates),
      muted: Boolean(parsed.muted),
      graphics: sanitizeGraphics(parsed.graphics),
      audio: sanitizeAudio(parsed.audio),
      controls: sanitizeControls(parsed.controls),
    };
    if (parsed.injuriesAppliedNights === undefined && completedChapters.length > 0) {
      for (const ch of completedChapters) {
        base = applyCompletedNightCampaignRewards(base, ch);
      }
    }
    return base;
  } catch {
    return fallback;
  }
}

function saveRecords(records: SavedRecords): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);

  // High-frequency DOM refs updated directly outside React reconciliation
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const scanlineRef = useRef<HTMLDivElement | null>(null);
  const jumpscareFlashRef = useRef<HTMLDivElement | null>(null);
  const bloodOverlayRef = useRef<HTMLDivElement | null>(null);
  const suffocationOverlayRef = useRef<HTMLDivElement | null>(null);
  const eyelidTopRef = useRef<HTMLDivElement | null>(null);
  const eyelidBottomRef = useRef<HTMLDivElement | null>(null);
  const wakeVignetteRef = useRef<HTMLDivElement | null>(null);
  const batteryBarRef = useRef<HTMLDivElement | null>(null);
  const staminaBarRef = useRef<HTMLDivElement | null>(null);
  const noiseBarRef = useRef<HTMLDivElement | null>(null);
  const breathBarRef = useRef<HTMLDivElement | null>(null);
  const captureFadeRef = useRef<HTMLDivElement | null>(null);

  const hudDomRefs: HudDomRefs = {
    vignetteRef,
    scanlineRef,
    jumpscareFlashRef,
    bloodOverlayRef,
    suffocationOverlayRef,
    eyelidTopRef,
    eyelidBottomRef,
    wakeVignetteRef,
    batteryBarRef,
    staminaBarRef,
    noiseBarRef,
    breathBarRef,
  };

  const [records, setRecords] = useState<SavedRecords>(() => loadRecords());
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [slowBootHint, setSlowBootHint] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPrologue, setShowPrologue] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showWindowsExport, setShowWindowsExport] = useState(false);
  const [showContentWarning, setShowContentWarning] = useState(false);
  const [isDesktopBuild] = useState<boolean>(() => isWindowsDesktopBuild());
  const selectedChapterRef = useRef<ChapterId>(1);

  const [pendingLaunchMode, setPendingLaunchMode] = useState<'new' | 'continue' | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('normal');
  const [showCoopDevModal, setShowCoopDevModal] = useState(false);
  const [savedCallsign] = useState<string>(() => loadCallsign());
  const [playerSkin] = useState<PlayerSkinId>(() => loadSkin());
  const openDifficultyFromKeyboardRef = useRef<() => void>(() => {});
  const lastSyncedCampaignKeyRef = useRef<string>('');

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const payload = {
      injuries: sanitizeInjuryState(records.injuries),
      unlockedNotebookEntries: records.unlockedNotebookEntries ?? 0,
      readNotebookEntries: records.readNotebookEntries ?? [],
      removedVentGrates: records.removedVentGrates ?? [],
    };
    const key = JSON.stringify(payload);
    if (key === lastSyncedCampaignKeyRef.current) return;
    lastSyncedCampaignKeyRef.current = key;
    engine.applyCampaignProgress(payload);
  }, [
    records.injuries,
    records.unlockedNotebookEntries,
    records.readNotebookEntries,
    records.removedVentGrates,
  ]);

  useEffect(() => {
    if (!showCoopDevModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setShowCoopDevModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCoopDevModal]);

  const handleHighFreq = useCallback((m: HighFreqMetrics) => {
    if (vignetteRef.current) {
      const baseOp = m.isHiding ? 0.5 : 0.2;
      const op = Math.min(0.95, baseOp + m.staticFlash * 0.35);
      vignetteRef.current.style.opacity = op.toFixed(3);
    }
    if (scanlineRef.current) {
      const scanOp = Math.min(0.88, m.staticFlash * 0.65 + m.jumpscareFlash * 0.45);
      scanlineRef.current.style.opacity = scanOp.toFixed(3);
    }
    if (jumpscareFlashRef.current) {
      jumpscareFlashRef.current.style.opacity = Math.max(0, Math.min(1, m.jumpscareFlash)).toFixed(3);
    }
    if (bloodOverlayRef.current) {
      bloodOverlayRef.current.style.opacity = Math.max(0, Math.min(1, m.bloodSplatter)).toFixed(3);
    }
    if (suffocationOverlayRef.current) {
      const suffOp =
        m.isHiding && m.breathRatio < 0.36
          ? Math.min(0.92, ((0.36 - m.breathRatio) / 0.36) * 0.88)
          : 0;
      suffocationOverlayRef.current.style.opacity = suffOp.toFixed(3);
    }
    if (breathBarRef.current) {
      breathBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, m.breathRatio))})`;
    }
    if (batteryBarRef.current) {
      batteryBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, m.battery / 100))})`;
    }
    if (staminaBarRef.current) {
      staminaBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, m.stamina / 100))})`;
    }
    if (noiseBarRef.current) {
      noiseBarRef.current.style.transform = `scaleX(${Math.max(0.04, Math.min(1, m.noise))})`;
    }
    const wakeR = Math.max(0, Math.min(1, m.wakeRatio ?? 1));
    if (wakeR < 0.995) {
      const lidFrac = Math.max(0, Math.min(1, wakeR / 0.82));
      const lidEase = lidFrac * lidFrac * (3 - 2 * lidFrac);
      const lidPct = `${((1 - lidEase) * 52).toFixed(2)}%`;
      const lidOp = (1 - lidEase * 0.94).toFixed(3);
      if (eyelidTopRef.current) {
        eyelidTopRef.current.style.height = lidPct;
        eyelidTopRef.current.style.opacity = lidOp;
      }
      if (eyelidBottomRef.current) {
        eyelidBottomRef.current.style.height = lidPct;
        eyelidBottomRef.current.style.opacity = lidOp;
      }
      if (wakeVignetteRef.current) {
        wakeVignetteRef.current.style.opacity = ((1 - lidEase) * 0.85).toFixed(3);
      }
      if (canvasMountRef.current) {
        canvasMountRef.current.style.filter =
          wakeR < 0.85 ? `blur(${((1 - wakeR / 0.85) * 4.5).toFixed(2)}px)` : '';
      }
    } else {
      if (eyelidTopRef.current && eyelidTopRef.current.style.opacity !== '0') {
        eyelidTopRef.current.style.height = '0%';
        eyelidTopRef.current.style.opacity = '0';
      }
      if (eyelidBottomRef.current && eyelidBottomRef.current.style.opacity !== '0') {
        eyelidBottomRef.current.style.height = '0%';
        eyelidBottomRef.current.style.opacity = '0';
      }
      if (wakeVignetteRef.current && wakeVignetteRef.current.style.opacity !== '0') {
        wakeVignetteRef.current.style.opacity = '0';
      }
      if (canvasMountRef.current && canvasMountRef.current.style.filter) {
        canvasMountRef.current.style.filter = '';
      }
    }
    if (captureFadeRef.current) {
      captureFadeRef.current.style.opacity = Math.max(0, Math.min(1, m.captureFadeAlpha ?? 0)).toFixed(3);
    }
  }, []);

  // Mount isolated WebGL renderer once via dynamic import so React UI mounts immediately
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialRec = loadRecords();
    let engine: HorrorGameEngine | null = null;
    let cancelled = false;
    let receivedSnapshot = false;

    const slowHintTimerId = window.setTimeout(() => {
      if (!cancelled && !receivedSnapshot) {
        setSlowBootHint(true);
      }
    }, 10000);

    (async () => {
      try {
        const { HorrorGameEngine: EngineCtor } = await import('./engine/horrorEngine');
        if (cancelled) return;

        engine = new EngineCtor(
          mount,
          {
            onSnapshot: (nextSnap) => {
              receivedSnapshot = true;
              window.clearTimeout(slowHintTimerId);
              const isOverlay =
                nextSnap.phase === 'map' ||
                nextSnap.phase === 'note' ||
                nextSnap.phase === 'notebook' ||
                nextSnap.phase === 'safe' ||
                nextSnap.phase === 'tape';
              const bodyState = isOverlay ? 'playing' : nextSnap.phase;
              document.body.dataset.state = bodyState;
              document.body.dataset.overlay = isOverlay ? nextSnap.phase : '';
              if (nextSnap.phase !== 'playing' && canvasMountRef.current?.style.filter) {
                canvasMountRef.current.style.filter = '';
              }
              if (nextSnap.phase !== 'playing' && captureFadeRef.current) {
                captureFadeRef.current.style.opacity = '0';
              }

              // Persist escape & chapter completion record on victory
              if (nextSnap.phase === 'gameover' && nextSnap.outcome === 'escaped') {
                setRecords((prev) => {
                  const completedSet = new Set<ChapterId>(prev.completedChapters ?? []);
                  if (!nextSnap.isCoop) {
                    completedSet.add(nextSnap.chapter);
                  }
                  const bestChapterSec: Partial<Record<ChapterId, number>> = {
                    ...(prev.bestChapterSec ?? {}),
                  };
                  if (!nextSnap.isCoop) {
                    const prevChBest = bestChapterSec[nextSnap.chapter];
                    if (prevChBest === undefined || nextSnap.elapsedSec < prevChBest) {
                      bestChapterSec[nextSnap.chapter] = nextSnap.elapsedSec;
                    }
                  }

                  const nextUnlocked = !nextSnap.isCoop ? getNextChapterId(nextSnap.chapter) : null;
                  let updated: SavedRecords = {
                    ...prev,
                    completedChapters: Array.from(completedSet).sort((a, b) => a - b),
                    bestChapterSec,
                    activeChapter: !nextSnap.isCoop ? (nextUnlocked ?? nextSnap.chapter) : prev.activeChapter,
                    hasActiveSave: !nextSnap.isCoop ? true : prev.hasActiveSave,
                  };
                  if (!nextSnap.isCoop) {
                    updated = applyCompletedNightCampaignRewards(updated, nextSnap.chapter);
                  }
                  if (nextSnap.difficulty === 'nightmare') {
                    if (prev.bestNightmareSec === null || nextSnap.elapsedSec < prev.bestNightmareSec) {
                      updated.bestNightmareSec = nextSnap.elapsedSec;
                    }
                  } else {
                    if (prev.bestNormalSec === null || nextSnap.elapsedSec < prev.bestNormalSec) {
                      updated.bestNormalSec = nextSnap.elapsedSec;
                    }
                  }
                  saveRecords(updated);
                  return updated;
                });
              }

              setSnap(nextSnap);
            },
            onHighFreq: handleHighFreq,
            onRuntimeError: (msg) => {
              window.clearTimeout(slowHintTimerId);
              setWebglError(`Ошибка 3D-рендеринга: ${msg}`);
            },
            onRequestStartDifficulty: () => {
              openDifficultyFromKeyboardRef.current();
            },
            onCampaignMutation: (event) => {
              if (!event.removedVentGrateId && !event.readNotebookEntryId) return;
              setRecords((prev) => {
                let changed = false;
                let removedVentGrates = prev.removedVentGrates ?? [];
                let readNotebookEntries = prev.readNotebookEntries ?? [];
                if (event.removedVentGrateId && !removedVentGrates.includes(event.removedVentGrateId)) {
                  removedVentGrates = [...removedVentGrates, event.removedVentGrateId];
                  changed = true;
                }
                if (event.readNotebookEntryId && !readNotebookEntries.includes(event.readNotebookEntryId)) {
                  readNotebookEntries = [...readNotebookEntries, event.readNotebookEntryId];
                  changed = true;
                }
                if (!changed) return prev;
                const updated: SavedRecords = {
                  ...prev,
                  removedVentGrates,
                  readNotebookEntries,
                };
                saveRecords(updated);
                return updated;
              });
            },
          },
          initialRec.muted,
          initialRec.graphics,
          initialRec.audio,
          initialRec.controls ?? DEFAULT_CONTROL_BINDINGS
        );
        if (cancelled) {
          engine.dispose();
          engine = null;
          return;
        }
        engineRef.current = engine;
        engine.setPlayerSkin(loadSkin());
        const initialCampaignPayload = {
          injuries: sanitizeInjuryState(initialRec.injuries),
          unlockedNotebookEntries: initialRec.unlockedNotebookEntries ?? 0,
          readNotebookEntries: initialRec.readNotebookEntries ?? [],
          removedVentGrates: initialRec.removedVentGrates ?? [],
        };
        lastSyncedCampaignKeyRef.current = JSON.stringify(initialCampaignPayload);
        engine.applyCampaignProgress(initialCampaignPayload);
        (window as unknown as { __korpusEngine?: HorrorGameEngine }).__korpusEngine = engine;

        // Enforce strict sequential campaign order (Night 1 -> 2 -> 3 -> 4): no chapter skipping!
        const params = new URLSearchParams(window.location.search);
        const continueCh = getContinueChapter(initialRec);
        const startChapter: ChapterId = continueCh ?? 1;
        selectedChapterRef.current = startChapter;
        engine.setChapter(startChapter);

        if (params.get('autostart') === '1') {
          engine.startGame(startChapter, false, { wakeFromBed: startChapter > 1 });
        }
      } catch (err) {
        if (cancelled) return;
        window.clearTimeout(slowHintTimerId);
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        setWebglError(`Не удалось инициализировать 3D-движок игры${detail}.`);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(slowHintTimerId);
      delete (window as unknown as { __korpusEngine?: HorrorGameEngine }).__korpusEngine;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [handleHighFreq]);

  const persistActiveSave = useCallback((c: ChapterId) => {
    setRecords((prev) => {
      const updated: SavedRecords = {
        ...prev,
        activeChapter: c,
        hasActiveSave: true,
      };
      saveRecords(updated);
      return updated;
    });
  }, []);

  const launchCampaignChapter = (targetChapter: ChapterId, difficulty: Difficulty) => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(false);
    selectedChapterRef.current = targetChapter;
    engineRef.current?.setDifficulty(difficulty);
    engineRef.current?.setChapter(targetChapter);
    persistActiveSave(targetChapter);
    setShowContentWarning(true);
  };

  const handleNewGame = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(false);
    setPendingLaunchMode('new');
  };

  const handleContinueGame = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(false);
    setPendingLaunchMode('continue');
  };

  openDifficultyFromKeyboardRef.current = () => {
    if (getContinueChapter(records) !== null) {
      handleContinueGame();
    } else {
      handleNewGame();
    }
  };

  const handleConfirmDifficulty = (difficulty: Difficulty) => {
    const mode = pendingLaunchMode;
    setSelectedDifficulty(difficulty);
    setPendingLaunchMode(null);
    if (mode === 'new') {
      setRecords((prev) => {
        const resetCampaign = resetCampaignSaveState(prev);
        saveRecords(resetCampaign);
        return resetCampaign;
      });
      engineRef.current?.applyCampaignProgress({
        injuries: createDefaultInjuryState(),
        unlockedNotebookEntries: 0,
        readNotebookEntries: [],
        removedVentGrates: [],
      });
      launchCampaignChapter(1, difficulty);
      return;
    }
    const target = getContinueChapter(records) ?? 1;
    launchCampaignChapter(target, difficulty);
  };

  const handleContentWarningComplete = useCallback(() => {
    setShowContentWarning(false);
    const ch = selectedChapterRef.current;
    if (ch > 1) {
      engineRef.current?.startGame(ch, true, { wakeFromBed: true });
    } else {
      engineRef.current?.startCutscene(ch, false);
    }
  }, []);

  // Direct restart (from Pause / Game Over) jumps straight into a fresh run of current chapter
  const handleRestartDirect = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    const target = snap?.chapter ?? 1;
    persistActiveSave(target);
    engineRef.current?.setDifficulty(selectedDifficulty);
    engineRef.current?.startGame(target, true, { wakeFromBed: target > 1 });
  };

  const handleNextChapter = () => {
    const next = getNextChapterId(snap?.chapter ?? 1);
    if (!next) return;
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    selectedChapterRef.current = next;
    engineRef.current?.setDifficulty(selectedDifficulty);
    engineRef.current?.setChapter(next);
    persistActiveSave(next);
    engineRef.current?.startGame(next, true, { wakeFromBed: true });
  };

  const handlePlayPrologueCutscene = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(false);
    engineRef.current?.startCutscene(snap?.chapter ?? 1, true);
  };

  const handleOpenCoopLobby = () => {
    engineRef.current?.playMenuUiSound();
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowWindowsExport(false);
    setPendingLaunchMode(null);
    setShowCoopDevModal(true);
  };

  const handleOpenFeedback = () => {
    engineRef.current?.playMenuUiSound();
    setShowSettings(false);
    setShowPrologue(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(false);
    setShowFeedback(true);
  };

  const handleOpenWindowsExport = () => {
    if (isDesktopBuild) return;
    engineRef.current?.playMenuUiSound();
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setShowWindowsExport(true);
  };

  const handleCycleSpectate = () => {
    engineRef.current?.cycleSpectate();
  };

  const handleDismissTutorial = () => {
    engineRef.current?.dismissTutorialBanner();
  };

  const handleIntroBeatCue = useCallback((cue: IntroSoundCue, tenseDrop: boolean) => {
    engineRef.current?.triggerIntroBeatCue(cue, tenseDrop);
  }, []);

  const handleIntroComplete = useCallback(() => {
    engineRef.current?.completeCutscene();
  }, []);

  const handleIntroSkip = useCallback(() => {
    engineRef.current?.skipCutscene();
  }, []);

  const handleToggleFlashlight = () => {
    engineRef.current?.toggleFlashlight();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMuted();
    setRecords((prev) => {
      const updated = { ...prev, muted: !prev.muted };
      saveRecords(updated);
      return updated;
    });
  };

  const handleUpdateGraphics = (nextGraphics: GraphicsSettings) => {
    engineRef.current?.applyGraphicsSettings(nextGraphics);
    setRecords((prev) => {
      const updated: SavedRecords = { ...prev, graphics: nextGraphics };
      saveRecords(updated);
      return updated;
    });
  };

  const handleUpdateAudio = (nextAudio: AudioSettings) => {
    engineRef.current?.applyAudioSettings(nextAudio);
    setRecords((prev) => {
      const updated: SavedRecords = { ...prev, audio: nextAudio };
      saveRecords(updated);
      return updated;
    });
  };

  const handleUpdateControls = (nextControls: ControlBindings) => {
    engineRef.current?.applyControlBindings(nextControls);
    setRecords((prev) => {
      const updated: SavedRecords = { ...prev, controls: nextControls };
      saveRecords(updated);
      return updated;
    });
  };

  const handleToggleMap = () => {
    engineRef.current?.toggleMap();
  };

  const handleTogglePause = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    engineRef.current?.togglePause();
  };

  const handleCloseNote = () => {
    engineRef.current?.closeNote();
  };

  const handleCloseNotebook = () => {
    engineRef.current?.closeNotebook();
  };

  const handleMarkNotebookEntryRead = useCallback((entryId: string) => {
    engineRef.current?.markNotebookEntryRead(entryId);
  }, []);

  const handleNotebookPageTurn = useCallback(() => {
    engineRef.current?.playNotebookPageTurn();
  }, []);

  const handleCloseSafe = () => {
    engineRef.current?.closeSafeModal();
  };

  const handleSelectTape = (tapeId: string) => {
    engineRef.current?.selectVideoTape(tapeId);
  };

  const handleCloseTape = () => {
    engineRef.current?.closeVideoPlayer();
  };

  const handleSelectInventorySlot = (idx: number) => {
    engineRef.current?.selectInventorySlot(idx);
  };

  const handleUseInventorySlot = (idx?: number) => {
    engineRef.current?.useInventorySlot(idx);
  };

  const handleDropInventorySlot = (idx?: number) => {
    engineRef.current?.dropInventorySlot(idx);
  };

  const handleDigitBeep = () => {
    engineRef.current?.playKeypadBeep();
  };

  const handleSubmitSafeCode = (code: string) => {
    return (
      engineRef.current?.submitSafeCode(code) ?? {
        unlocked: false,
        message: 'Сейф недоступен.',
      }
    );
  };

  const handleReturnTitle = () => {
    setShowSettings(false);
    setShowPrologue(false);
    setShowFeedback(false);
    setShowCoopDevModal(false);
    setPendingLaunchMode(null);
    engineRef.current?.returnToTitle();
  };

  const handleRequestLock = () => {
    engineRef.current?.requestPointerLockSafe();
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07090B]">
      {/* Isolated WebGL Canvas Container (never re-mounted on HUD updates) */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Atmospheric dark boot notice before first engine snapshot */}
      {!snap && !webglError && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-[#07090B] p-6 text-center"
          style={{ backgroundColor: '#07090b', color: '#e5e2dc' }}
        >
          <div className="font-display text-2xl font-bold tracking-[0.22em] text-[#F2EFE8]">
            КОРПУС-4
          </div>
          <div className="mt-2 font-mono-tabular text-xs tracking-[0.18em] text-[#8E8A82]">
            ЗАГРУЗКА 3D-СЕКТОРА...
          </div>
          {slowBootHint && (
            <div className="mt-5 flex flex-col items-center gap-3">
              <div className="max-w-sm text-xs text-[#7E7A72]">
                Загрузка 3D-сцены занимает больше времени обычного.
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="border border-[#D4A43E]/70 bg-[#991B1B] px-4 py-1.5 font-display text-xs font-semibold tracking-wider text-[#F7F4ED] transition-colors hover:bg-[#B91C1C] cursor-pointer"
              >
                ОБНОВИТЬ
              </button>
            </div>
          )}
        </div>
      )}

      {/* Graceful fallback if WebGL is unavailable or fails */}
      {webglError && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090B] p-8 text-center"
          style={{ backgroundColor: '#07090b', color: '#e5e2dc' }}
        >
          <div className="k4-frame-danger max-w-md p-6">
            <h1 className="font-display text-2xl text-[#F2EFE8]">КОРПУС-4</h1>
            <p className="mt-2 text-sm text-[#A8A39A]">{webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="k4-btn-primary mt-5 px-5 py-2 font-display text-sm tracking-wider text-[#F7F4ED] cursor-pointer"
            >
              ПЕРЕЗАГРУЗИТЬ
            </button>
          </div>
        </div>
      )}

      {/* Minimalist FNAF-style Title Screen */}
      {snap && snap.phase === 'title' && (
        <TitleScreen
          chapter={snap.chapter}
          records={records}
          muted={snap.muted}
          onNewGame={handleNewGame}
          onContinueGame={handleContinueGame}
          onOpenCoop={handleOpenCoopLobby}
          onOpenPrologue={handlePlayPrologueCutscene}
          onOpenSettings={() => {
            engineRef.current?.playMenuUiSound();
            setShowPrologue(false);
            setShowFeedback(false);
            setShowCoopDevModal(false);
            setShowWindowsExport(false);
            setPendingLaunchMode(null);
            setShowSettings(true);
          }}
          onOpenFeedback={handleOpenFeedback}
          onOpenWindowsExe={isDesktopBuild ? undefined : handleOpenWindowsExport}
          onToggleMute={handleToggleMute}
          onPlayUiSound={() => engineRef.current?.playMenuUiSound()}
        />
      )}

      {/* Pre-Start 4-Tier Difficulty Selection Modal */}
      {pendingLaunchMode && snap?.phase === 'title' && (
        <DifficultyModal
          chapter={pendingLaunchMode === 'new' ? 1 : (getContinueChapter(records) ?? 1)}
          initialDifficulty={selectedDifficulty}
          isContinue={pendingLaunchMode === 'continue'}
          onConfirm={handleConfirmDifficulty}
          onBack={() => setPendingLaunchMode(null)}
          onPlayUiSound={() => engineRef.current?.playMenuUiSound()}
        />
      )}

      {/* Brief Skippable Horror Content Warning */}
      {showContentWarning && (
        <ContentWarningOverlay onComplete={handleContentWarningComplete} />
      )}

      {/* Skippable Chapter-Specific Backstory Cutscene */}
      {snap && snap.phase === 'cutscene' && (
        <StoryCutsceneOverlay
          chapter={snap.chapter}
          onBeatCue={handleIntroBeatCue}
          onComplete={handleIntroComplete}
          onSkip={handleIntroSkip}
        />
      )}

      {/* Active Gameplay HUD */}
      {snap &&
        (snap.phase === 'playing' ||
          snap.phase === 'map' ||
          snap.phase === 'note' ||
          snap.phase === 'notebook' ||
          snap.phase === 'safe' ||
          snap.phase === 'tape') && (
          <GameHud
            snap={snap}
            domRefs={hudDomRefs}
            controlBindings={records.controls ?? DEFAULT_CONTROL_BINDINGS}
            onToggleFlashlight={handleToggleFlashlight}
            onToggleMute={handleToggleMute}
            onToggleMap={handleToggleMap}
            onTogglePause={handleTogglePause}
            onRequestPointerLock={handleRequestLock}
            onCycleSpectate={handleCycleSpectate}
            onDismissTutorial={handleDismissTutorial}
            onSelectInventorySlot={handleSelectInventorySlot}
            onUseInventorySlot={handleUseInventorySlot}
            onDropInventorySlot={handleDropInventorySlot}
          />
        )}

      {/* Capture sequence Dispatch blackout fade (rendered outside GameHud so KeyK HUD toggle never hides it) */}
      <div
        ref={captureFadeRef}
        data-testid="capture-fade-overlay"
        className="fixed inset-0 z-[35] pointer-events-none bg-black"
        style={{ opacity: 0 }}
        aria-hidden="true"
      />

      {/* Tactical 3-Floor Bunker Blueprint Map */}
      {snap && snap.phase === 'map' && (
        <BunkerMapModal snap={snap} onClose={handleToggleMap} />
      )}

      {/* Field Note Dossier Reader */}
      {snap && snap.phase === 'note' && snap.activeNote && (
        <NoteModal note={snap.activeNote} onClose={handleCloseNote} />
      )}

      {/* Bedside Observer Notebook Reader */}
      {snap && snap.phase === 'notebook' && snap.unlockedNotebookCount > 0 && (
        <NotebookModal
          unlockedCount={snap.unlockedNotebookCount}
          readEntryIds={snap.readNotebookEntryIds}
          onMarkEntryRead={handleMarkNotebookEntryRead}
          onPlayPageTurn={handleNotebookPageTurn}
          onClose={handleCloseNotebook}
        />
      )}

      {/* Soviet Code Safe 4-Digit Keypad Modal */}
      {snap && snap.phase === 'safe' && snap.activeSafe && (
        <CodeSafeModal
          sectorName={snap.activeSafe.sectorName}
          floor={snap.activeSafe.floor}
          onDigitBeep={handleDigitBeep}
          onSubmitCode={handleSubmitSafeCode}
          onClose={handleCloseSafe}
        />
      )}

      {/* Soviet CRT VHS/DVD Archival Video Player Modal */}
      {snap && snap.phase === 'tape' && (
        <TapePlayerModal
          chapter={snap.chapter}
          activeTape={snap.activeTape}
          collectedTapeIds={snap.tapesCollectedIds}
          watchedTapeIds={snap.tapesWatchedIds}
          onSelectTape={handleSelectTape}
          onClose={handleCloseTape}
        />
      )}

      {/* Cinematic Ending Cutscene («ВЫХОД» / «ОБЪЕКТ №4») */}
      {snap && snap.phase === 'ending' && snap.ending && (
        <EndingCutsceneOverlay
          ending={snap.ending}
          onSkip={() => engineRef.current?.skipEnding()}
        />
      )}

      {/* Pause / Caught / Escaped Status Modals */}
      {snap &&
        (snap.phase === 'paused' || snap.phase === 'gameover') &&
        !showSettings &&
        !showPrologue &&
        !showFeedback && (
          <StatusModals
            snap={snap}
            records={records}
            onResume={handleTogglePause}
            onOpenSettings={() => setShowSettings(true)}
            onOpenPrologue={() => setShowPrologue(true)}
            onOpenFeedback={handleOpenFeedback}
            onRestart={handleRestartDirect}
            onNextChapter={handleNextChapter}
            onTitle={handleReturnTitle}
            onPlayUiSound={() => engineRef.current?.playMenuUiSound()}
          />
        )}

      {/* Lighting (Brightness) + Audio + Control Bindings Settings Modal */}
      {showSettings && (
        <GraphicsSettingsModal
          graphicsSettings={records.graphics}
          audioSettings={records.audio}
          controlBindings={records.controls ?? DEFAULT_CONTROL_BINDINGS}
          muted={snap?.muted ?? records.muted}
          onChangeGraphics={handleUpdateGraphics}
          onChangeAudio={handleUpdateAudio}
          onChangeControls={handleUpdateControls}
          onToggleMute={handleToggleMute}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Quick Dossier Backstory Reference inside Pause Menu */}
      {showPrologue && (
        <PrologueModal
          canStart={snap?.phase === 'title'}
          onStart={handleRestartDirect}
          onClose={() => setShowPrologue(false)}
        />
      )}

      {/* Developer Feedback Channel Modal */}
      {showFeedback && (
        <FeedbackModal
          defaultChapter={snap?.chapter}
          defaultAuthor={savedCallsign}
          onClose={() => setShowFeedback(false)}
        />
      )}

      {/* Co-op Placeholder Development Notice Modal */}
      {showCoopDevModal && snap?.phase === 'title' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#040608]/76 p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Кооперативный режим"
          data-testid="coop-dev-modal"
        >
          <div className="k4-frame-amber w-full max-w-md p-6">
            <div className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#D4A43E]">
              КОРПУС-4 · КООПЕРАТИВ
            </div>
            <h2 className="mt-1.5 font-display text-2xl tracking-wider text-[#F4F1EA]">
              СОВМЕСТНЫЙ РЕЖИМ
            </h2>
            <p className="mt-4 border-l-2 border-[#D4A43E]/70 bg-[#12161C]/75 px-4 py-3 text-sm leading-relaxed text-[#E5E2DC]">
              В разработке, примерная дата выпуска 20.06.2027
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                data-testid="coop-dev-close"
                onClick={() => {
                  engineRef.current?.playMenuUiSound();
                  setShowCoopDevModal(false);
                }}
                className="k4-btn-primary px-5 py-2 font-display text-sm tracking-wider text-[#F7F4ED] cursor-pointer"
              >
                НАЗАД
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Windows EXE Download Modal (only available in web version, never in Windows build) */}
      {!isDesktopBuild && showWindowsExport && snap?.phase === 'title' && (
        <WindowsExportModal onClose={() => setShowWindowsExport(false)} />
      )}
    </div>
  );
}
