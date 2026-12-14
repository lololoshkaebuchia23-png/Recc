import type { ChapterId } from './types.ts';

export type IntroSoundCue = 'silence' | 'click' | null;

export interface IntroStoryBeat {
  id: string;
  /** Exact time in seconds from start of intro when this single line begins fading in. */
  startSec: number;
  /** Exact time in seconds when this single line finishes fading out. */
  endSec: number;
  /** Clean narrative line displayed solo on the black screen. */
  line: string;
  /** Subtle non-musical cue (or silence) fired when this line enters. */
  cue: IntroSoundCue;
  /** True for key climax / horror reveal lines (tighter clock hush + colder tone). */
  highlight?: boolean;
}

const CHAPTER_BEATS: Record<ChapterId, readonly IntroStoryBeat[]> = {
  1: [
    {
      id: 'c1_1',
      startSec: 0.4,
      endSec: 4.4,
      line: 'НОЧЬ 1 · 14 НОЯБРЯ 1989 · 03:12.',
      cue: null,
      highlight: true,
    },
    {
      id: 'c1_2',
      startSec: 4.8,
      endSec: 9.2,
      line: 'Вас вызвали на ночную смену в подземный комплекс «Корпус-4» после аварии на линии питания.',
      cue: null,
    },
    {
      id: 'c1_3',
      startSec: 9.6,
      endSec: 14.0,
      line: 'Связь с поверхностью оборвалась. Автоматика заблокировала южный гермошлюз на первом этаже.',
      cue: null,
    },
    {
      id: 'c1_4',
      startSec: 14.4,
      endSec: 18.8,
      line: 'Из изолятора №4 пропал объект наблюдения. В коридорах слышен тяжёлый, неровный шаг.',
      cue: 'silence',
    },
    {
      id: 'c1_5',
      startSec: 19.2,
      endSec: 23.6,
      line: 'Найдите два резервных предохранителя на 1-м этаже, восстановите щиток и выйдите через шлюз.',
      cue: null,
    },
    {
      id: 'c1_6',
      startSec: 24.0,
      endSec: 28.0,
      line: 'Оно не слепое — и оно учится. Держите свет под контролем.',
      cue: 'click',
      highlight: true,
    },
  ],
  2: [
    {
      id: 'c2_1',
      startSec: 0.4,
      endSec: 4.2,
      line: 'НОЧЬ 2 · ПРОТОКОЛ СДЕРЖИВАНИЯ НАРУШЕН.',
      cue: null,
      highlight: true,
    },
    {
      id: 'c2_2',
      startSec: 4.6,
      endSec: 9.0,
      line: 'Аварийный шлюз снова заклинило. Верхний тех-уровень открыт, а воздух в коридорах стынет.',
      cue: null,
    },
    {
      id: 'c2_3',
      startSec: 9.4,
      endSec: 13.8,
      line: 'Теперь оно знает ваши повадки: прислушивается к металлу вентиляции и проверяет шкафы.',
      cue: 'silence',
    },
    {
      id: 'c2_4',
      startSec: 14.2,
      endSec: 18.6,
      line: 'Не засиживайтесь в коробах. Соберите 3 предохранителя на 1–2 этажах и ключ-карту из вентиляции.',
      cue: null,
    },
    {
      id: 'c2_5',
      startSec: 19.0,
      endSec: 23.0,
      line: 'Когда гул ламп резко стихает — оно уже за ближайшим поворотом.',
      cue: 'click',
      highlight: true,
    },
  ],
  3: [
    {
      id: 'c3_1',
      startSec: 0.4,
      endSec: 4.2,
      line: 'НОЧЬ 3 · ВСЕ ТРИ ЯРУСА «КОРПУСА-4».',
      cue: null,
      highlight: true,
    },
    {
      id: 'c3_2',
      startSec: 4.6,
      endSec: 9.0,
      line: 'Дежурные отчёты исчезли. На третьем ярусе нашли следы когтей прямо на потолочных балках.',
      cue: 'silence',
    },
    {
      id: 'c3_3',
      startSec: 9.4,
      endSec: 13.8,
      line: 'Для разблокировки шлюза нужны 4 предохранителя и обе ключ-карты — из кодового сейфа и вентиляции.',
      cue: null,
    },
    {
      id: 'c3_4',
      startSec: 14.2,
      endSec: 18.4,
      line: 'Код от сейфа записан в служебных записках на столах. Смотрите не только под ноги, но и наверх.',
      cue: 'click',
      highlight: true,
    },
  ],
  4: [
    {
      id: 'c4_1',
      startSec: 0.4,
      endSec: 4.2,
      line: 'НОЧЬ 4 · ПОЛНАЯ ИЗОЛЯЦИЯ (КОШМАР).',
      cue: null,
      highlight: true,
    },
    {
      id: 'c4_2',
      startSec: 4.6,
      endSec: 9.0,
      line: 'Реактор уходит в аварийный сброс. Силовая шина требует 6 предохранителей и обе карты доступа.',
      cue: null,
    },
    {
      id: 'c4_3',
      startSec: 9.4,
      endSec: 13.8,
      line: 'Наблюдатель больше не выжидает. Он идёт на любой щелчок, вздох и скрежет металла.',
      cue: 'silence',
    },
    {
      id: 'c4_4',
      startSec: 14.2,
      endSec: 18.2,
      line: 'Ни одно укрытие не спасёт навсегда. Выберитесь до того, как погаснет последний фонарь.',
      cue: 'click',
      highlight: true,
    },
  ],
};

/** Default intro story beats (Night 1). */
export const INTRO_STORY_BEATS: readonly IntroStoryBeat[] = CHAPTER_BEATS[1];

export function getChapterIntroBeats(chapter: ChapterId = 1): readonly IntroStoryBeat[] {
  return CHAPTER_BEATS[chapter] ?? CHAPTER_BEATS[1];
}

export function getChapterIntroTotalSec(chapter: ChapterId = 1): number {
  const beats = getChapterIntroBeats(chapter);
  const last = beats[beats.length - 1];
  return last ? last.endSec + 0.6 : 18.0;
}

export const INTRO_TOTAL_SEC = getChapterIntroTotalSec(1);

export interface ActiveIntroBeat {
  beat: IntroStoryBeat;
  index: number;
  opacity: number;
}

/**
 * Pure helper computing which single line (if any) is currently visible and its smooth fade alpha.
 */
export function getActiveIntroBeat(
  elapsedSec: number,
  chapter: ChapterId = 1
): ActiveIntroBeat | null {
  const beats = getChapterIntroBeats(chapter);
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (elapsedSec >= b.startSec && elapsedSec <= b.endSec) {
      const fadeIn = Math.min(1, (elapsedSec - b.startSec) / 0.7);
      const fadeOut = Math.min(1, (b.endSec - elapsedSec) / 0.65);
      const opacity = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
      return { beat: b, index: i, opacity };
    }
  }
  return null;
}
