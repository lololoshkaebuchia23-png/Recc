import React from 'react';
import type { EndingSnapshot } from '../game/types';

interface EndingCutsceneOverlayProps {
  ending: EndingSnapshot;
  onSkip: () => void;
}

export const EndingCutsceneOverlay: React.FC<EndingCutsceneOverlayProps> = ({
  ending,
  onSkip,
}) => {
  const isExit = ending.kind === 'exit';

  return (
    <div
      data-testid="ending-cutscene-overlay"
      data-ending-kind={ending.kind}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center pointer-events-auto select-none"
      style={{
        backgroundColor: `rgba(3, 4, 6, ${Math.max(0, Math.min(1, ending.fadeAlpha))})`,
      }}
      role="dialog"
      aria-modal="true"
      aria-label={ending.title}
    >
      {/* Subtle 1989 CRT / film grain border frame without any backdrop-blur */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          boxShadow: 'inset 0 0 110px rgba(0, 0, 0, 0.86)',
        }}
        aria-hidden="true"
      />

      {ending.showTitleCard && (
        <div
          data-testid="ending-title-card"
          className="k4-panel-enter relative z-10 flex max-w-2xl flex-col items-center px-8 text-center"
        >
          <div
            className={`font-mono-tabular text-xs font-semibold uppercase tracking-[0.34em] ${
              isExit ? (ending.intercepted ? 'text-[#EAB308]' : 'text-[#9CC4AE]') : 'text-[#DC2626]'
            }`}
          >
            {isExit
              ? ending.intercepted
                ? 'ОБЪЕКТ «КОРПУС-4» · ПОРОГ ШЛЮЗА'
                : 'ОБЪЕКТ «КОРПУС-4» · КОНЦОВКА I'
              : 'ПРОТОКОЛ ИЗОЛЯЦИИ · КОНЦОВКА II'}
          </div>

          <h1
            data-testid="ending-title-heading"
            className={`mt-4 font-display text-5xl font-bold tracking-[0.22em] md:text-6xl ${
              isExit ? 'text-[#F4F1EA]' : 'text-[#EF4444]'
            } hud-text-shadow`}
          >
            {ending.title}
          </h1>

          <div
            className={`mt-4 h-[1px] w-48 ${
              isExit ? 'bg-[#9CC4AE]/45' : 'bg-[#DC2626]/55'
            }`}
            aria-hidden="true"
          />

          <p className="mt-5 max-w-lg font-mono-tabular text-xs leading-relaxed tracking-wider text-[#C8C4BC] md:text-sm">
            {ending.subtitle}
          </p>
        </div>
      )}

      {ending.skippable && (
        <button
          type="button"
          data-testid="ending-skip-btn"
          onClick={onSkip}
          className="fixed bottom-6 right-6 z-20 border border-white/20 bg-black/55 px-4 py-2 font-mono-tabular text-xs tracking-wider text-[#D2CEC6] transition-colors hover:border-[#D4A43E]/70 hover:text-[#F5F2EB] cursor-pointer"
        >
          Нажмите [Пробел] или [Esc], чтобы пропустить
        </button>
      )}
    </div>
  );
};
