import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  IntroSoundCue,
  getActiveIntroBeat,
  getChapterIntroBeats,
  getChapterIntroTotalSec,
} from '../game/introStory';
import { ChapterId } from '../game/types';

interface StoryCutsceneOverlayProps {
  chapter: ChapterId;
  onBeatCue: (cue: IntroSoundCue, tenseDrop: boolean) => void;
  onComplete: () => void;
  onSkip: () => void;
}

/**
 * Chapter-specific atmospheric backstory cutscene on a deep dark canvas.
 * Fully skippable at any time via the «Пропустить [Space / Esc]» button or Space/Escape/Enter.
 */
export const StoryCutsceneOverlay: React.FC<StoryCutsceneOverlayProps> = ({
  chapter,
  onBeatCue,
  onComplete,
  onSkip,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);

  const onBeatCueRef = useRef(onBeatCue);
  const onCompleteRef = useRef(onComplete);
  const onSkipRef = useRef(onSkip);
  onBeatCueRef.current = onBeatCue;
  onCompleteRef.current = onComplete;
  onSkipRef.current = onSkip;

  const triggeredBeatRef = useRef<number>(-1);
  const finishedRef = useRef<boolean>(false);

  const totalRunSec = getChapterIntroTotalSec(chapter);
  const beats = getChapterIntroBeats(chapter);

  const triggerSkip = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onSkipRef.current();
  }, []);

  useEffect(() => {
    triggeredBeatRef.current = -1;
    finishedRef.current = false;
    const startMs = performance.now();
    let rafId = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        triggerSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    const tick = (nowMs: number) => {
      if (finishedRef.current) return;
      const sec = Math.max(0, (nowMs - startMs) * 0.001);
      setElapsedSec(sec);

      const active = getActiveIntroBeat(sec, chapter);
      if (active && active.index !== triggeredBeatRef.current) {
        triggeredBeatRef.current = active.index;
        onBeatCueRef.current(active.beat.cue, Boolean(active.beat.highlight));
      }

      if (sec >= totalRunSec && !finishedRef.current) {
        finishedRef.current = true;
        onCompleteRef.current();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [chapter, totalRunSec, triggerSkip]);

  const active = getActiveIntroBeat(elapsedSec, chapter);
  const progress = Math.max(0, Math.min(1, elapsedSec / Math.max(1, totalRunSec)));

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden bg-[#030406] px-8 select-none pointer-events-auto"
      role="region"
      aria-label={`Предыстория · Ночь ${chapter}`}
      data-testid="story-intro-overlay"
      data-beat-index={active ? active.index : -1}
      data-chapter={chapter}
    >
      {/* Top chapter header */}
      <div className="pointer-events-none absolute inset-x-0 top-10 flex flex-col items-center gap-1.5 text-center">
        <span className="font-mono-tabular text-xs tracking-[0.26em] text-[#D4A43E]/85">
          КОРПУС-4 · ГЛАВА {chapter}
        </span>
        <div className="h-[1px] w-28 bg-[#E5E2DC]/20" />
      </div>

      {/* Main narrative beat */}
      <div className="flex min-h-[120px] max-w-3xl items-center justify-center px-4">
        {active && (
          <p
            data-testid="intro-subtitle"
            className={`text-center font-sans text-xl font-normal leading-relaxed tracking-[0.02em] md:text-3xl ${
              active.beat.highlight
                ? 'font-display font-semibold tracking-[0.08em] text-[#F5EFE4]'
                : 'text-[#E6E2D9]'
            }`}
            style={{
              opacity: active.opacity,
              transform: `translate3d(0, ${((1 - active.opacity) * 5).toFixed(1)}px, 0)`,
            }}
          >
            {active.beat.line}
          </p>
        )}
      </div>

      {/* Bottom progress bar + clear Skip Cutscene CTA */}
      <div className="absolute inset-x-0 bottom-8 flex items-center justify-between gap-6 px-8 md:px-14">
        <div className="flex flex-1 items-center gap-3 max-w-md">
          <div className="h-[2px] flex-1 overflow-hidden bg-[#E5E2DC]/15">
            <div
              className="h-full origin-left bg-[#D4A43E]"
              style={{ transform: `scaleX(${Math.max(0.01, progress).toFixed(4)})` }}
            />
          </div>
          <span className="font-mono-tabular text-[11px] text-[#8E8A82]">
            {Math.min(beats.length, (active ? active.index + 1 : beats.length))}/{beats.length}
          </span>
        </div>

        <button
          type="button"
          data-testid="btn-skip-cutscene"
          onClick={triggerSkip}
          className="k4-btn-secondary flex items-center gap-2 border-[#D4A43E]/60 px-4 py-2 font-mono-tabular text-xs font-semibold tracking-wider text-[#F2EFE8] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>ПРОПУСТИТЬ</span>
          <span className="text-[#D4A43E]">[SPACE / ESC]</span>
        </button>
      </div>
    </div>
  );
};
