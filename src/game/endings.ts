import type { ChapterId, EndingKind, EndingSnapshot, OutcomeType } from './types';

export type EndingSubPhase =
  | 'idle'
  // Exit ending («ВЫХОД» on Night 4 with 6-beat finale / «ПЕРЕХВАТ У ШЛЮЗА» on Nights 1–3)
  | 'exit_doors_open'
  | 'exit_walk_out'
  | 'exit_tense_turn'
  | 'exit_corner_emerge'
  | 'exit_pursuit'
  | 'exit_final_intercept'
  | 'exit_reflection'
  | 'exit_grab'
  | 'exit_title'
  // Bad ending («ОБЪЕКТ №4»)
  | 'bad_corridor_blackout'
  | 'bad_crt_cut'
  | 'bad_signal_off'
  | 'bad_title'
  | 'completed';

export interface EndingState {
  active: boolean;
  kind: EndingKind | null;
  chapter: ChapterId;
  interceptedAtExit: boolean;
  subPhase: EndingSubPhase;
  elapsedSec: number;
  subPhaseElapsed: number;
  completed: boolean;
  deathReason: string;
  doorOpenProgress: number; // 0..1 for south blast bulkhead
  lampShutdownCount: number; // how many corridor lamps have sequentially clicked off
  crtFeedProgress: number; // 0..1 progress of Dispatch CRT surveillance feed
  crtSignalLost: boolean;
  fadeAlpha: number; // 0..1 screen black fade
  showTitleCard: boolean;
  cuesTriggered: {
    doorsStart: boolean;
    nightAir: boolean;
    reflectionPulse: boolean;
    chaseSprintStart: boolean;
    grabImpact: boolean;
    doorSlam: boolean;
    crtSwitch: boolean;
    crtOffClick: boolean;
    titleSting: boolean;
  };
  lastLampShutoffIndex: number;
  distantStepCount: number;
}

export function createInitialEndingState(): EndingState {
  return {
    active: false,
    kind: null,
    chapter: 4,
    interceptedAtExit: false,
    subPhase: 'idle',
    elapsedSec: 0,
    subPhaseElapsed: 0,
    completed: false,
    deathReason: '',
    doorOpenProgress: 0,
    lampShutdownCount: 0,
    crtFeedProgress: 0,
    crtSignalLost: false,
    fadeAlpha: 0,
    showTitleCard: false,
    cuesTriggered: {
      doorsStart: false,
      nightAir: false,
      reflectionPulse: false,
      chaseSprintStart: false,
      grabImpact: false,
      doorSlam: false,
      crtSwitch: false,
      crtOffClick: false,
      titleSting: false,
    },
    lastLampShutoffIndex: -1,
    distantStepCount: 0,
  };
}

export function resetEndingState(state: EndingState): void {
  const fresh = createInitialEndingState();
  Object.assign(state, fresh);
}

/**
 * Triggers the Exit Ending («ВЫХОД» on Night 4 or threshold capture on Nights 1–3).
 * Optionally starts directly at the title card (`startAtTitle`) when the Nights 1–3 5-phase capture
 * sequence has already dragged the player back into Dispatch.
 */
export function startGoodExitEnding(
  state: EndingState,
  chapter: ChapterId = 4,
  options?: { startAtTitle?: boolean }
): boolean {
  if (state.active || state.completed) return false;
  resetEndingState(state);
  state.active = true;
  state.kind = 'exit';
  state.chapter = chapter;
  state.interceptedAtExit = chapter !== 4;
  state.deathReason =
    chapter !== 4
      ? 'Гермошлюз открылся — но Сущность настигла вас прямо у порога и утащила обратно в Диспетчерскую. Следующий ярус открыт.'
      : 'Шлюз открылся, но Наблюдатель вышел из тени сектора «Шлюз» и перехватил вас в финальном рывке.';
  if (options?.startAtTitle && chapter !== 4) {
    state.elapsedSec = 7.26;
    state.subPhase = 'exit_title';
    state.doorOpenProgress = 1;
    state.fadeAlpha = 1;
    state.showTitleCard = true;
    state.cuesTriggered.doorsStart = true;
    state.cuesTriggered.nightAir = true;
    state.cuesTriggered.chaseSprintStart = true;
    state.cuesTriggered.grabImpact = true;
  } else {
    state.subPhase = 'exit_doors_open';
  }
  return true;
}

/**
 * Triggers the Bad Ending («ОБЪЕКТ №4») deterministically. Returns false if an ending is already active.
 * Pass `{ startAtCrt: true }` when transitioning straight from the 5-phase Dispatch blackout.
 */
export function startBadObject4Ending(
  state: EndingState,
  reason: string,
  options?: { startAtCrt?: boolean }
): boolean {
  if (state.active || state.completed) return false;
  resetEndingState(state);
  state.active = true;
  state.kind = 'object4';
  state.deathReason = reason;
  if (options?.startAtCrt) {
    state.elapsedSec = 3.2;
    state.subPhase = 'bad_crt_cut';
    state.fadeAlpha = 1;
    state.lampShutdownCount = LAMP_SHUTDOWN_TIMES.length;
  } else {
    state.subPhase = 'bad_corridor_blackout';
  }
  return true;
}

export interface EndingStepResult {
  finishedOutcome: OutcomeType | null;
  triggerDoorOpenSound: boolean;
  triggerDoorSlamCue: boolean;
  triggerNightAirCue: boolean;
  triggerDistantStepCue: boolean;
  triggerChaseSprintCue: boolean;
  triggerGrabImpactCue: boolean;
  triggerFinalInterceptCue: boolean;
  triggerLampClick: boolean;
  triggerCrtSwitch: boolean;
  triggerCrtPowerOffClick: boolean;
  triggerTitleCue: boolean;
}

const LAMP_SHUTDOWN_TIMES = [0.45, 1.1, 1.75, 2.45] as const;
const N4_DISTANT_STEP_TIMES = [4.85, 5.55, 6.25] as const;

export function stepEndingSequence(state: EndingState, dtRaw: number): EndingStepResult {
  const result: EndingStepResult = {
    finishedOutcome: null,
    triggerDoorOpenSound: false,
    triggerDoorSlamCue: false,
    triggerNightAirCue: false,
    triggerDistantStepCue: false,
    triggerChaseSprintCue: false,
    triggerGrabImpactCue: false,
    triggerFinalInterceptCue: false,
    triggerLampClick: false,
    triggerCrtSwitch: false,
    triggerCrtPowerOffClick: false,
    triggerTitleCue: false,
  };

  if (!state.active || state.completed || !state.kind) {
    return result;
  }

  const dt = Math.max(0.001, Math.min(0.05, dtRaw));
  state.elapsedSec += dt;
  state.subPhaseElapsed += dt;

  if (state.kind === 'exit') {
    const t = state.elapsedSec;
    if (!state.cuesTriggered.doorsStart) {
      state.cuesTriggered.doorsStart = true;
      result.triggerDoorOpenSound = true;
    }

    if (state.interceptedAtExit) {
      // Nights 1–3 fallback timeline (live game uses full 5-phase CaptureSequence + startAtTitle)
      if (t < 1.55) {
        state.subPhase = 'exit_doors_open';
        const u = Math.min(1, t / 1.45);
        state.doorOpenProgress = u * u * (3 - 2 * u);
        state.fadeAlpha = 0;
        state.showTitleCard = false;
      } else if (t < 4.25) {
        if (state.subPhase !== 'exit_walk_out') {
          state.subPhase = 'exit_walk_out';
          state.subPhaseElapsed = 0;
        }
        state.doorOpenProgress = 1;
        if (!state.cuesTriggered.nightAir) {
          state.cuesTriggered.nightAir = true;
          result.triggerNightAirCue = true;
        }
        state.fadeAlpha = 0;
        state.showTitleCard = false;
      } else if (t < 6.05) {
        if (state.subPhase !== 'exit_reflection') {
          state.subPhase = 'exit_reflection';
          state.subPhaseElapsed = 0;
        }
        if (!state.cuesTriggered.chaseSprintStart) {
          state.cuesTriggered.chaseSprintStart = true;
          result.triggerChaseSprintCue = true;
        }
        state.doorOpenProgress = 1;
        state.fadeAlpha = 0;
        state.showTitleCard = false;
      } else if (t < 7.25) {
        if (state.subPhase !== 'exit_grab') {
          state.subPhase = 'exit_grab';
          state.subPhaseElapsed = 0;
        }
        if (!state.cuesTriggered.grabImpact) {
          state.cuesTriggered.grabImpact = true;
          result.triggerGrabImpactCue = true;
        }
        state.doorOpenProgress = 1;
        const g = Math.min(1, Math.max(0, (t - 6.35) / 0.85));
        state.fadeAlpha = g * g;
        state.showTitleCard = false;
      } else if (t < 9.85) {
        if (state.subPhase !== 'exit_title') {
          state.subPhase = 'exit_title';
          state.subPhaseElapsed = 0;
        }
        state.doorOpenProgress = 1;
        state.fadeAlpha = 1;
        state.showTitleCard = true;
        if (!state.cuesTriggered.titleSting) {
          state.cuesTriggered.titleSting = true;
          result.triggerTitleCue = true;
        }
      } else {
        state.subPhase = 'completed';
        state.active = false;
        state.completed = true;
        state.fadeAlpha = 1;
        state.showTitleCard = true;
        result.finishedOutcome = 'escaped';
      }
      return result;
    }

    // Night 4 Exterior Night Forest Escape Finale:
    // 1) Heavy bulkhead doors slide open onto cold moonlit forest air (0..1.75s)
    // 2) Player exits bunker onto uneven dark forest trail (1.75..4.45s)
    // 3) Slows on trail, distant pounding steps inside Quarantine, turns back toward exit doorway (4.45..7.05s)
    // 4) Stalker emerges inside lit Quarantine corridor toward open threshold (7.05..9.35s)
    // 5) Stalker sprints rapidly toward doorway (9.35..10.95s)
    // 6) Heavy steel bulkhead physically slams shut right in front of Stalker before it exits (10.95..13.50s) -> Title 'ВЫХОД'
    if (t < 1.75) {
      state.subPhase = 'exit_doors_open';
      const u = Math.min(1, t / 1.65);
      state.doorOpenProgress = u * u * (3 - 2 * u);
      state.fadeAlpha = 0;
      state.showTitleCard = false;
    } else if (t < 4.45) {
      if (state.subPhase !== 'exit_walk_out') {
        state.subPhase = 'exit_walk_out';
        state.subPhaseElapsed = 0;
      }
      state.doorOpenProgress = 1;
      if (!state.cuesTriggered.nightAir) {
        state.cuesTriggered.nightAir = true;
        result.triggerNightAirCue = true;
      }
      state.fadeAlpha = 0;
      state.showTitleCard = false;
    } else if (t < 7.05) {
      if (state.subPhase !== 'exit_tense_turn') {
        state.subPhase = 'exit_tense_turn';
        state.subPhaseElapsed = 0;
      }
      state.doorOpenProgress = 1;
      let stepsSeen = 0;
      for (const st of N4_DISTANT_STEP_TIMES) {
        if (t >= st) stepsSeen++;
      }
      if (stepsSeen > state.distantStepCount) {
        state.distantStepCount = stepsSeen;
        result.triggerDistantStepCue = true;
      }
      state.fadeAlpha = 0;
      state.showTitleCard = false;
    } else if (t < 9.35) {
      if (state.subPhase !== 'exit_corner_emerge') {
        state.subPhase = 'exit_corner_emerge';
        state.subPhaseElapsed = 0;
      }
      state.doorOpenProgress = 1;
      state.fadeAlpha = 0;
      state.showTitleCard = false;
    } else if (t < 10.95) {
      if (state.subPhase !== 'exit_pursuit') {
        state.subPhase = 'exit_pursuit';
        state.subPhaseElapsed = 0;
      }
      if (!state.cuesTriggered.chaseSprintStart) {
        state.cuesTriggered.chaseSprintStart = true;
        result.triggerChaseSprintCue = true;
      }
      state.doorOpenProgress = 1;
      state.fadeAlpha = 0;
      state.showTitleCard = false;
    } else if (t < 13.55) {
      if (state.subPhase !== 'exit_final_intercept') {
        state.subPhase = 'exit_final_intercept';
        state.subPhaseElapsed = 0;
      }
      if (!state.cuesTriggered.reflectionPulse) {
        state.cuesTriggered.reflectionPulse = true;
        result.triggerFinalInterceptCue = true;
      }
      // Heavy steel bulkhead slams shut cleanly in 0.42s right in front of the Stalker
      const slamU = Math.min(1, Math.max(0, (t - 10.95) / 0.42));
      state.doorOpenProgress = Math.max(0, 1 - slamU * slamU);
      if (slamU >= 0.85 && !state.cuesTriggered.doorSlam) {
        state.cuesTriggered.doorSlam = true;
        result.triggerDoorSlamCue = true;
      }
      const r = Math.min(1, Math.max(0, (t - 12.35) / 1.15));
      state.fadeAlpha = r * r * (3 - 2 * r);
      state.showTitleCard = false;
    } else if (t < 16.15) {
      if (state.subPhase !== 'exit_title') {
        state.subPhase = 'exit_title';
        state.subPhaseElapsed = 0;
      }
      state.doorOpenProgress = 0;
      state.fadeAlpha = 1;
      state.showTitleCard = true;
      if (!state.cuesTriggered.titleSting) {
        state.cuesTriggered.titleSting = true;
        result.triggerTitleCue = true;
      }
    } else {
      state.subPhase = 'completed';
      state.active = false;
      state.completed = true;
      state.doorOpenProgress = 0;
      state.fadeAlpha = 1;
      state.showTitleCard = true;
      result.finishedOutcome = 'escaped';
    }
    return result;
  }

  // Bad Ending («ОБЪЕКТ №4»)
  const t = state.elapsedSec;
  if (t < 3.2) {
    state.subPhase = 'bad_corridor_blackout';
    let shutCount = 0;
    for (let i = 0; i < LAMP_SHUTDOWN_TIMES.length; i++) {
      if (t >= LAMP_SHUTDOWN_TIMES[i]) {
        shutCount = i + 1;
      }
    }
    if (shutCount > state.lampShutdownCount) {
      state.lampShutdownCount = shutCount;
      state.lastLampShutoffIndex = shutCount - 1;
      result.triggerLampClick = true;
    }
    state.crtFeedProgress = 0;
    state.crtSignalLost = false;
    // Brief smooth dark cut right before transitioning onto Dispatch CRT
    state.fadeAlpha = t > 2.8 ? Math.min(1, (t - 2.8) / 0.4) : 0;
    state.showTitleCard = false;
  } else if (t < 7.7) {
    if (state.subPhase !== 'bad_crt_cut') {
      state.subPhase = 'bad_crt_cut';
      state.subPhaseElapsed = 0;
    }
    if (!state.cuesTriggered.crtSwitch) {
      state.cuesTriggered.crtSwitch = true;
      result.triggerCrtSwitch = true;
    }
    state.lampShutdownCount = LAMP_SHUTDOWN_TIMES.length;
    state.crtFeedProgress = Math.min(1, (t - 3.2) / 4.2);
    state.crtSignalLost = false;
    state.fadeAlpha = t < 3.6 ? Math.max(0, 1 - (t - 3.2) / 0.4) : 0;
    state.showTitleCard = false;
  } else if (t < 8.55) {
    if (state.subPhase !== 'bad_signal_off') {
      state.subPhase = 'bad_signal_off';
      state.subPhaseElapsed = 0;
    }
    state.crtFeedProgress = 1;
    state.crtSignalLost = true;
    if (!state.cuesTriggered.crtOffClick) {
      state.cuesTriggered.crtOffClick = true;
      result.triggerCrtPowerOffClick = true;
    }
    state.fadeAlpha = Math.min(1, (t - 7.7) / 0.35);
    state.showTitleCard = false;
  } else if (t < 11.2) {
    if (state.subPhase !== 'bad_title') {
      state.subPhase = 'bad_title';
      state.subPhaseElapsed = 0;
    }
    state.crtSignalLost = true;
    state.fadeAlpha = 1;
    state.showTitleCard = true;
    if (!state.cuesTriggered.titleSting) {
      state.cuesTriggered.titleSting = true;
      result.triggerTitleCue = true;
    }
  } else {
    state.subPhase = 'completed';
    state.active = false;
    state.completed = true;
    state.fadeAlpha = 1;
    state.showTitleCard = true;
    result.finishedOutcome = 'caught';
  }

  return result;
}

const ENDING_SKIP_DELAY_SEC = 1.2;

export function skipEndingSequence(state: EndingState): OutcomeType | null {
  if (!state.active || !state.kind || state.elapsedSec < ENDING_SKIP_DELAY_SEC) return null;
  const outcome: OutcomeType = state.kind === 'exit' ? 'escaped' : 'caught';
  state.subPhase = 'completed';
  state.active = false;
  state.completed = true;
  state.fadeAlpha = 1;
  state.showTitleCard = true;
  return outcome;
}

export function getEndingSnapshot(state: EndingState): EndingSnapshot | null {
  if (!state.active || !state.kind) return null;
  if (state.kind === 'exit') {
    if (state.interceptedAtExit) {
      return {
        kind: 'exit',
        title: 'ПЕРЕХВАТ У ШЛЮЗА',
        subtitle: 'Вы открыли гермошлюз, но Сущность настигла вас в дверном проёме. Смена засчитана.',
        showTitleCard: state.showTitleCard,
        fadeAlpha: Number(state.fadeAlpha.toFixed(3)),
        skippable: state.elapsedSec >= ENDING_SKIP_DELAY_SEC,
        intercepted: true,
      };
    }
    return {
      kind: 'exit',
      title: 'ВЫХОД',
      subtitle: 'Шлюз запечатан. В последний миг вы вырвались наружу — Сущность осталась за порогом.',
      showTitleCard: state.showTitleCard,
      fadeAlpha: Number(state.fadeAlpha.toFixed(3)),
      skippable: state.elapsedSec >= ENDING_SKIP_DELAY_SEC,
      intercepted: false,
    };
  }
  return {
    kind: 'object4',
    title: 'ОБЪЕКТ №4',
    subtitle: 'СТАТУС: СТАБИЛЕН · НАБЛЮДЕНИЕ ПРОДОЛЖИТЬ',
    showTitleCard: state.showTitleCard,
    fadeAlpha: Number(state.fadeAlpha.toFixed(3)),
    skippable: state.elapsedSec >= ENDING_SKIP_DELAY_SEC,
  };
}
