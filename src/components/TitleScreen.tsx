import React, { useEffect } from 'react';
import { getChapterConfig, getContinueChapter } from '../game/chapters';
import { ChapterId, SavedRecords } from '../game/types';

interface TitleScreenProps {
  chapter: ChapterId;
  records: SavedRecords;
  muted: boolean;
  onNewGame: () => void;
  onContinueGame: () => void;
  onOpenCoop: () => void;
  onOpenPrologue: () => void;
  onOpenSettings: () => void;
  onOpenFeedback: () => void;
  onOpenWindowsExe?: () => void;
  onToggleMute: () => void;
  onPlayUiSound?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  chapter,
  records,
  muted,
  onNewGame,
  onContinueGame,
  onOpenCoop,
  onOpenPrologue,
  onOpenSettings,
  onOpenFeedback,
  onOpenWindowsExe,
  onToggleMute,
  onPlayUiSound,
}) => {
  const continueChapter = getContinueChapter(records);
  const activeNight = continueChapter ?? chapter;
  const activeCfg = getChapterConfig(activeNight);
  const hasContinue = continueChapter !== null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        onPlayUiSound?.();
        if (hasContinue) {
          onContinueGame();
        } else {
          onNewGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasContinue, onContinueGame, onNewGame, onPlayUiSound]);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between px-7 py-6 md:px-14 md:py-10"
      style={{
        background:
          'linear-gradient(90deg, rgba(4, 6, 8, 0.96) 0%, rgba(4, 6, 8, 0.8) 38%, rgba(4, 6, 8, 0.14) 74%, rgba(4, 6, 8, 0.38) 100%)',
      }}
    >
      {/* Top right minimal utility controls */}
      <div className="flex items-center justify-end gap-5 font-mono-tabular text-xs tracking-wider text-[#9A968E]">
        <button
          type="button"
          data-testid="btn-feedback"
          onClick={(e) => {
            e.currentTarget.blur();
            onPlayUiSound?.();
            onOpenFeedback();
          }}
          className="transition-colors hover:text-[#F2EFE8] cursor-pointer whitespace-nowrap"
        >
          Отзыв
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onPlayUiSound?.();
            onToggleMute();
          }}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          className="flex items-center gap-1.5 transition-colors hover:text-[#F2EFE8] cursor-pointer whitespace-nowrap"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <path d="M11 5L6 9H3v6h3l5 4V5z" />
            {muted ? (
              <path d="M22 9l-6 6M16 9l6 6" />
            ) : (
              <path d="M15.5 8.5a5 5 0 010 7M18.8 5.5a9.5 9.5 0 010 13" />
            )}
          </svg>
          <span>{muted ? 'Тихо' : 'Звук'}</span>
        </button>
      </div>

      {/* Left stack: extracted forged-iron & ember cut-out menu matching IMG_4006 with live horror animations */}
      <main className="k4-panel-enter relative my-auto max-w-[490px] select-none">
        {/* Header block with vertical barbed-wire rail on the left */}
        <div className="relative mb-6 pl-8 sm:pl-10">
          <img
            src="/assets/ui/menu_barbed_left.png"
            alt=""
            aria-hidden="true"
            className="k4-wire-glint pointer-events-none absolute -left-2 -top-3 h-[176px] w-auto object-contain opacity-95"
          />

          <div className="font-mono-tabular text-[11px] uppercase tracking-[0.28em] text-[#A8A296] hud-text-shadow">
            ОБЪЕКТ · ЭХО-42 · 1989
          </div>

          <h1 className="mt-1">
            <span className="sr-only">КОРПУС-4</span>
            <img
              src="/assets/ui/menu_title_korpus4.png"
              alt="КОРПУС-4"
              className="k4-ember-breathe h-[68px] sm:h-[82px] w-auto object-contain object-left select-none"
              draggable={false}
            />
          </h1>

          <div className="mt-2 flex items-center gap-2 font-mono-tabular text-[10px] uppercase tracking-[0.2em] text-[#B8B2A6] hud-text-shadow">
            <span className="text-[#E6B34A]">{activeCfg.nightLabel} ИЗ 4</span>
            <span aria-hidden="true">·</span>
            <span>{activeCfg.title}</span>
          </div>

          {/* Non-interactive sequential night progression ledger (strictly 1 -> 2 -> 3 -> 4, no night picking) */}
          <div className="mt-2.5 flex items-center gap-1.5" aria-label="Последовательность ночей">
            {([1, 2, 3, 4] as const).map((n) => {
              const done = records.completedChapters.includes(n);
              const current = n === activeNight;
              return (
                <div
                  key={n}
                  className={`relative flex h-[38px] w-[58px] items-center justify-center font-mono-tabular text-[11px] font-bold tracking-widest ${
                    current ? 'k4-ember-breathe scale-[1.03]' : ''
                  }`}
                >
                  <img
                    src={current ? '/assets/ui/menu_night_active.png' : '/assets/ui/menu_night_idle.png'}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                  />
                  <span
                    className={`relative z-10 hud-text-shadow ${
                      done
                        ? 'text-[#86EFAC]'
                        : current
                          ? 'text-[#FFE28A]'
                          : 'text-[#9A948A]'
                    }`}
                  >
                    Н{n}
                  </span>
                  {n === 4 && (
                    <img
                      src="/assets/ui/menu_night_hazard.png"
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -top-2 z-20 h-6 w-6 object-contain"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Core Menu Actions */}
        <nav aria-label="Главное меню" className="flex flex-col items-start gap-2.5 pl-1">
          {hasContinue && (
            <button
              type="button"
              data-continue="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onPlayUiSound?.();
                onContinueGame();
              }}
              className="group flex items-center gap-2.5 py-1 text-left transition-transform duration-150 hover:translate-x-1 active:scale-[0.985] focus-visible:outline-none cursor-pointer"
            >
              <img
                src="/assets/ui/menu_arrow_active.png"
                alt=""
                aria-hidden="true"
                className="k4-arrow-pulse h-8 w-8 object-contain"
              />
              <span className="sr-only">Продолжить</span>
              <img
                src="/assets/ui/menu_continue_word.png"
                alt="Продолжить"
                className="h-9 sm:h-10 w-auto object-contain transition-all group-hover:brightness-115 group-hover:drop-shadow-[0_0_10px_rgba(245,196,81,0.45)]"
                draggable={false}
              />
              <span className="relative ml-1 flex h-[34px] w-[78px] items-center justify-center">
                <img
                  src="/assets/ui/menu_night_badge_chain.png"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                />
                <span className="relative z-10 -mt-1 font-mono-tabular text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5C451] hud-text-shadow">
                  {activeCfg.nightLabel}
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayUiSound?.();
              onNewGame();
            }}
            className="group flex items-center gap-3 py-1 text-left transition-transform duration-150 hover:translate-x-1 active:scale-[0.985] focus-visible:outline-none cursor-pointer"
          >
            <img
              src={hasContinue ? '/assets/ui/menu_arrow_idle.png' : '/assets/ui/menu_arrow_active.png'}
              alt=""
              aria-hidden="true"
              className={`h-6 w-6 object-contain transition-transform group-hover:translate-x-0.5 ${
                hasContinue ? 'opacity-80 group-hover:opacity-100' : 'k4-arrow-pulse h-7 w-7'
              }`}
            />
            <span
              className={`font-display uppercase tracking-[0.11em] hud-text-shadow transition-colors ${
                hasContinue
                  ? 'text-[26px] text-[#DED9CF] group-hover:text-[#F5C451]'
                  : 'text-[32px] text-[#F7F4ED] group-hover:text-[#F5C451]'
              }`}
            >
              Новая игра
            </span>
            {hasContinue && (
              <span className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[#8E897F]">
                с ночи 1
              </span>
            )}
          </button>

          <button
            type="button"
            data-coop-open="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayUiSound?.();
              onOpenCoop();
            }}
            className="group flex items-center gap-3 py-1 text-left transition-transform duration-150 hover:translate-x-1 active:scale-[0.985] focus-visible:outline-none cursor-pointer"
          >
            <img
              src="/assets/ui/menu_biohazard_icon.png"
              alt=""
              aria-hidden="true"
              className="k4-bio-pulse h-6 w-6 object-contain"
            />
            <span className="font-display text-[26px] uppercase tracking-[0.11em] text-[#DED9CF] hud-text-shadow transition-colors group-hover:text-[#F5C451]">
              Кооператив
            </span>
          </button>
        </nav>

        {/* Barbed biohazard divider */}
        <div className="my-5">
          <img
            src="/assets/ui/menu_divider_barbed.png"
            alt=""
            aria-hidden="true"
            className="k4-wire-glint h-5 w-full object-contain object-left opacity-90"
          />
        </div>

        {/* Quiet inline secondary actions */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs tracking-wider text-[#9A958B] hud-text-shadow">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayUiSound?.();
              onOpenPrologue();
            }}
            className="transition-colors hover:text-[#F2EFE8] cursor-pointer whitespace-nowrap"
          >
            Предыстория
          </button>
          <span aria-hidden="true" className="text-[#6E6A62]">☣</span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayUiSound?.();
              onOpenSettings();
            }}
            className="transition-colors hover:text-[#F2EFE8] cursor-pointer whitespace-nowrap"
          >
            Настройки
          </button>
          {onOpenWindowsExe && (
            <>
              <span aria-hidden="true" className="text-[#6E6A62]">☣</span>
              <button
                type="button"
                data-windows-exe-open="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPlayUiSound?.();
                  onOpenWindowsExe();
                }}
                className="transition-colors hover:text-[#F5C451] cursor-pointer whitespace-nowrap"
              >
                Windows EXE
              </button>
            </>
          )}
        </div>
      </main>

      {/* Ultra-minimalist single footer line */}
      <div className="font-mono-tabular text-[11px] tracking-[0.14em] text-[#7A766E]">
        WASD · SHIFT · C · Z/X · F · E · Q/G · TAB
      </div>
    </div>
  );
};
