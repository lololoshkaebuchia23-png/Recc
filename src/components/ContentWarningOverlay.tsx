import React, { useEffect, useRef, useState } from 'react';

export const CONTENT_WARNING_DURATION_SEC = 5;

export interface ContentWarningState {
  remainingSec: number;
  progress: number;
  completed: boolean;
}

export function getContentWarningState(elapsedSec: number): ContentWarningState {
  const clamped = Math.max(0, Math.min(CONTENT_WARNING_DURATION_SEC, elapsedSec));
  const remainingSec = Math.max(0, Math.ceil(CONTENT_WARNING_DURATION_SEC - clamped));
  return {
    remainingSec,
    progress: clamped / CONTENT_WARNING_DURATION_SEC,
    completed: elapsedSec >= CONTENT_WARNING_DURATION_SEC,
  };
}

interface ContentWarningOverlayProps {
  onComplete: () => void;
}

/**
 * Brief atmospheric horror content warning shown before entering a night.
 * Supports immediate Skip / Continue via Space / Enter / Escape or button click.
 */
export const ContentWarningOverlay: React.FC<ContentWarningOverlayProps> = ({ onComplete }) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const completedRef = useRef(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const startMs = performance.now();
    let rafId = 0;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish();
      }
    };
    window.addEventListener('keydown', onKey, true);

    const tick = (nowMs: number) => {
      const sec = Math.max(0, (nowMs - startMs) * 0.001);
      setElapsedSec(sec);

      if (sec >= CONTENT_WARNING_DURATION_SEC && !completedRef.current) {
        finish();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  const state = getContentWarningState(elapsedSec);
  const fadeIn = Math.min(1, elapsedSec / 0.45);
  const fadeOut =
    elapsedSec > CONTENT_WARNING_DURATION_SEC - 0.45
      ? Math.max(0, (CONTENT_WARNING_DURATION_SEC - elapsedSec) / 0.45)
      : 1;
  const contentOpacity = Math.min(fadeIn, fadeOut);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#030405] px-6 py-10 select-none pointer-events-auto"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="content-warning-title"
      data-testid="content-warning-overlay"
    >
      <div
        className="k4-frame-danger w-full max-w-2xl px-8 py-10 text-center"
        style={{ opacity: contentOpacity }}
      >
        <h1
          id="content-warning-title"
          className="font-display text-2xl tracking-[0.2em] text-[#E53E32] md:text-3xl"
        >
          ПРЕДУПРЕЖДЕНИЕ
        </h1>

        <div className="mt-7 space-y-4 font-sans text-base leading-relaxed text-[#E6E2D9] md:text-lg">
          <p>
            Игра содержит сцены психологического хоррора, резкие звуковые эффекты, тёмные
            помещения и напряжённую атмосферу.
          </p>
          <p className="text-sm text-[#B8B4AC] md:text-base">
            Рекомендуется играть в наушниках. Вы можете пропустить это предупреждение или любую
            кат-сцену клавишей Space / Esc.
          </p>
        </div>

        {/* Hairline countdown + immediate continue/skip CTA */}
        <div className="mx-auto mt-8 flex max-w-xs flex-col items-center gap-4">
          <div className="w-full">
            <div className="h-[2px] w-full overflow-hidden bg-[#E5E2DC]/15">
              <div
                className="h-full origin-left bg-[#A8201A]"
                style={{ transform: `scaleX(${Math.max(0.02, state.progress).toFixed(4)})` }}
              />
            </div>
            <p
              data-testid="content-warning-countdown"
              className="mt-2 font-mono-tabular text-xs tracking-[0.14em] text-[#8E897F]"
            >
              Автопереход через {state.remainingSec} сек
            </p>
          </div>

          <button
            type="button"
            data-testid="btn-skip-warning"
            onClick={finish}
            className="k4-btn-secondary border-[#D4A43E]/60 px-5 py-2 font-mono-tabular text-xs font-semibold tracking-wider text-[#F2EFE8] cursor-pointer"
          >
            ПРОДОЛЖИТЬ [SPACE]
          </button>
        </div>
      </div>
    </div>
  );
};
