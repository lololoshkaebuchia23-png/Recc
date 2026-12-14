import type { TutorialSnapshot, TutorialStepView } from './types.ts';

export type TutorialEventId =
  | 'moved'
  | 'flashlight_used'
  | 'map_opened'
  | 'crouched'
  | 'hid_in_locker'
  | 'installed_fuse'
  | 'powered_breaker';

export interface TutorialState {
  enabled: boolean;
  dismissed: boolean;
  hidden: boolean;
  completed: Set<TutorialEventId>;
}

const TUTORIAL_STEP_DEFS: readonly {
  id: TutorialEventId;
  label: string;
  hint: string;
}[] = [
  {
    id: 'moved',
    label: 'Пройдитесь по Диспетчерской',
    hint: 'Используйте [W A S D] для шага и мышь для обзора. [Shift] — бег (создаёт шум).',
  },
  {
    id: 'flashlight_used',
    label: 'Проверьте фонарь [F] или зарядку [R]',
    hint: '[F] включает/выключает фонарь. Если батарея садится, зажмите [R] для динамо-зарядки.',
  },
  {
    id: 'map_opened',
    label: 'Изучите схему этажа [Tab] или [M]',
    hint: 'На карте видны секторы, щиток, выходы и вентиляционные ходы.',
  },
  {
    id: 'crouched',
    label: 'Присядьте [C] для скрытности и вентиляции',
    hint: 'Пригнувшись [C], вы почти не шумите и можете пролезать в вентиляционные короба.',
  },
  {
    id: 'hid_in_locker',
    label: 'Опробуйте укрытие в шкафу [E]',
    hint: 'Подойдите к стальному шкафу и нажмите [E]. Внутри можно переждать обход, следя за дыханием.',
  },
  {
    id: 'installed_fuse',
    label: 'Найдите и вставьте предохранитель в щиток',
    hint: 'Заберите предохранитель [E] и зажмите [E] у главного щитка в Диспетчерской.',
  },
  {
    id: 'powered_breaker',
    label: 'Включите рубильник и бегите к южному шлюзу',
    hint: 'Когда все предохранители на месте, поднимите рубильник [E] и откройте южный шлюз.',
  },
];

export function createTutorialState(enabled: boolean): TutorialState {
  return {
    enabled,
    dismissed: false,
    hidden: false,
    completed: new Set<TutorialEventId>(),
  };
}

export function markTutorialEvent(state: TutorialState, event: TutorialEventId): boolean {
  if (!state.enabled || state.completed.has(event)) {
    return false;
  }
  state.completed.add(event);
  return true;
}

export function dismissTutorial(state: TutorialState): void {
  state.dismissed = true;
}

export function toggleTutorialHidden(state: TutorialState): boolean {
  state.hidden = !state.hidden;
  return state.hidden;
}

export function getTutorialSnapshot(state: TutorialState): TutorialSnapshot {
  const steps: TutorialStepView[] = TUTORIAL_STEP_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    hint: def.hint,
    done: state.completed.has(def.id),
  }));
  const completedCount = steps.filter((s) => s.done).length;
  const currentStep = steps.find((s) => !s.done) ?? null;
  return {
    enabled: state.enabled,
    dismissed: state.dismissed,
    hidden: state.hidden,
    completedCount,
    totalCount: steps.length,
    currentStep,
    steps,
  };
}
