import React from 'react';
import { getNextChapterId } from '../game/chapters';
import { GameSnapshot, SavedRecords } from '../game/types';

interface StatusModalsProps {
  snap: GameSnapshot;
  records: SavedRecords;
  onResume: () => void;
  onOpenSettings: () => void;
  onOpenPrologue: () => void;
  onOpenFeedback: () => void;
  onRestart: () => void;
  onNextChapter?: () => void;
  onTitle: () => void;
  onPlayUiSound?: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  snap,
  records,
  onResume,
  onOpenSettings,
  onOpenPrologue,
  onOpenFeedback,
  onRestart,
  onNextChapter,
  onTitle,
  onPlayUiSound,
}) => {
  if (snap.phase === 'paused') {
    const clickWithSound = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      onPlayUiSound?.();
      fn();
    };

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/76 p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label="Пауза"
      >
        <div className="k4-pause-panel k4-panel-enter relative w-full max-w-[440px] px-8 py-8">
          <img
            src="/assets/ui/pause_scratches.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-4 h-10 w-auto opacity-85"
          />

          <div className="text-center">
            <div className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#E6B34A] hud-text-shadow">
              {snap.chapterTitle}
            </div>
            {snap.isCoop ? (
              <h2 className="k4-ember-breathe mt-1.5 font-display text-3xl tracking-wider text-[#F2EFE8] hud-text-shadow">
                МЕНЮ ОТРЯДА
              </h2>
            ) : (
              <h2 className="mt-1.5 flex justify-center">
                <span className="sr-only">ПАУЗА</span>
                <img
                  src="/assets/ui/pause_title.png"
                  alt="ПАУЗА"
                  className="k4-ember-breathe h-10 w-auto object-contain select-none"
                  draggable={false}
                />
              </h2>
            )}
            <p className="mt-1.5 text-xs tracking-wide text-[#B4B0A8] hud-text-shadow">
              {snap.isCoop && snap.coopRoomCode
                ? `Комната ${snap.coopRoomCode} · Предохранители: ${snap.fusesInstalled}/${snap.fusesTotal}`
                : `Сектор: ${snap.currentSector} · Предохранители: ${snap.fusesInstalled}/${snap.fusesTotal}`}
            </p>
          </div>

          <img
            src="/assets/ui/pause_divider_wire.png"
            alt=""
            aria-hidden="true"
            className="k4-wire-glint my-3.5 h-5 w-full object-contain opacity-90"
          />

          <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular">
            <div>
              <div className="text-[10px] tracking-[0.18em] text-[#9E9A92]">ВРЕМЯ</div>
              <div className="mt-0.5 text-lg font-semibold text-[#F4F1EA] hud-text-shadow">
                {formatDuration(snap.elapsedSec)}
              </div>
            </div>
            <div>
              <div className="text-[10px] tracking-[0.18em] text-[#9E9A92]">ЗАРЯД</div>
              <div className="mt-0.5 text-lg font-semibold text-[#F5A623] drop-shadow-[0_0_8px_rgba(245,166,35,0.45)]">
                {snap.battery}%
              </div>
            </div>
            <div>
              <div className="text-[10px] tracking-[0.18em] text-[#9E9A92]">ЖУРНАЛЫ</div>
              <div className="mt-0.5 text-lg font-semibold text-[#F4F1EA] hud-text-shadow">
                {snap.notesReadCount}/{snap.notesTotal}
              </div>
            </div>
          </div>

          <img
            src="/assets/ui/pause_divider_wire.png"
            alt=""
            aria-hidden="true"
            className="k4-wire-glint my-3.5 h-5 w-full object-contain opacity-90"
          />

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={clickWithSound(onResume)}
              style={{ backgroundImage: "url('/assets/ui/pause_btn_continue.png')" }}
              className="k4-cutout-btn flex h-[54px] w-full items-center justify-center font-display text-base uppercase tracking-[0.14em] text-[#F9F5EE] hud-text-shadow cursor-pointer"
            >
              ПРОДОЛЖИТЬ [ESC]
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={clickWithSound(onOpenSettings)}
                style={{ backgroundImage: "url('/assets/ui/pause_btn_half_left.png')" }}
                className="k4-cutout-btn flex h-[44px] items-center justify-center text-xs font-semibold uppercase tracking-wider text-[#EDE9E0] hud-text-shadow cursor-pointer whitespace-nowrap"
              >
                Настройки
              </button>
              <button
                type="button"
                onClick={clickWithSound(onOpenPrologue)}
                style={{ backgroundImage: "url('/assets/ui/pause_btn_half_right.png')" }}
                className="k4-cutout-btn flex h-[44px] items-center justify-center text-xs font-semibold uppercase tracking-wider text-[#EDE9E0] hud-text-shadow cursor-pointer whitespace-nowrap"
              >
                Предыстория
              </button>
            </div>
            <button
              type="button"
              onClick={clickWithSound(onOpenFeedback)}
              style={{ backgroundImage: "url('/assets/ui/pause_btn_feedback.png')" }}
              className="k4-cutout-btn flex h-[40px] w-full items-center justify-center text-xs font-medium tracking-wider text-[#E8C978] hud-text-shadow cursor-pointer"
            >
              Отправить отзыв разработчику
            </button>
            {!snap.isCoop && (
              <button
                type="button"
                onClick={clickWithSound(onRestart)}
                style={{ backgroundImage: "url('/assets/ui/pause_btn_restart.png')" }}
                className="k4-cutout-btn flex h-[46px] w-full items-center justify-center text-sm font-medium tracking-wider text-[#ECE8DF] hud-text-shadow cursor-pointer"
              >
                Начать смену заново
              </button>
            )}
            <button
              type="button"
              onClick={clickWithSound(onTitle)}
              className="mt-1 w-full py-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#A29E96] transition-colors hover:text-[#F5C451] hud-text-shadow cursor-pointer"
            >
              {snap.isCoop ? 'Покинуть комнату' : 'Вернуться в меню'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'gameover') {
    const escaped = snap.outcome === 'escaped';
    const nextChapter = !snap.isCoop ? getNextChapterId(snap.chapter) : null;
    const best =
      records.bestChapterSec?.[snap.chapter] ??
      (snap.difficulty === 'nightmare' ? records.bestNightmareSec : records.bestNormalSec);

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-6"
        style={{
          background: escaped
            ? 'radial-gradient(circle at 50% 35%, rgba(28, 48, 38, 0.56) 0%, rgba(7, 10, 9, 0.72) 100%)'
            : 'radial-gradient(circle at 50% 35%, rgba(76, 14, 14, 0.56) 0%, rgba(6, 7, 8, 0.74) 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={escaped ? 'Шлюз пройден' : 'Связь потеряна'}
      >
        <div className={`${escaped ? 'k4-frame-green' : 'k4-frame-danger'} w-full max-w-lg p-8`}>
          <div
            className={`font-mono-tabular text-xs font-semibold tracking-widest ${
              escaped ? 'text-[#4ADE80]' : 'text-[#EF4444]'
            }`}
          >
            {snap.isCoop && snap.coopRoomCode
              ? `КООПЕРАТИВ · КОД ${snap.coopRoomCode} · `
              : `${snap.chapterTitle.toUpperCase()} · `}
            {escaped
              ? snap.chapter !== 4 && !snap.isCoop
                ? 'ПРОРЫВ К ШЛЮЗУ · СМЕНА ЗАСЧИТАНА'
                : 'СМЕНА ПРОЙДЕНА'
              : 'ИНЦИДЕНТ ЗАФИКСИРОВАН'}
          </div>
          <h2 className="mt-1.5 font-display text-4xl tracking-wider text-[#F5F2EB]">
            {escaped
              ? snap.isCoop
                ? 'ОТРЯД ВЫБРАЛСЯ'
                : snap.chapter !== 4
                  ? 'ПЕРЕХВАТ У ШЛЮЗА'
                  : 'ВЫ ВЫБРАЛИСЬ'
              : 'СВЯЗЬ ПОТЕРЯНА'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B2AEA6]">
            {snap.deathReason ||
              (escaped
                ? 'Гермошлюз закрылся за вашей спиной. Гул 42 Гц остался глубоко под бетоном.'
                : 'Наблюдатель настиг вас в темноте.')}
          </p>

          {escaped && !snap.isCoop && (
            <div
              data-testid="victory-campaign-summary"
              className="mt-3.5 border-l-2 border-[#D4A43E]/70 bg-black/35 px-3.5 py-2 text-xs leading-relaxed text-[#DDD5C4]"
            >
              <div>
                В блокноте на тумбочке открыта новая страница:{' '}
                <span className="font-semibold text-[#F5EAD2]">Запись №{snap.chapter}</span>.
              </div>
              {snap.chapter === 1 && (
                <div className="mt-0.5 text-[#DFA8A0]">
                  Последствие ночи: повреждена рука (повязка, максимум 4 слота инвентаря).
                </div>
              )}
              {snap.chapter === 2 && (
                <div className="mt-0.5 text-[#DFA8A0]">
                  Последствие ночи: повреждён правый глаз (лёгкая пелена с правой стороны обзора).
                </div>
              )}
              {snap.chapter === 3 && (
                <div className="mt-0.5 text-[#DFA8A0]">
                  Последствие ночи: травма ноги (быстрее расходуются и медленнее восстанавливаются силы).
                </div>
              )}
            </div>
          )}

          <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#E5E2DC]/15 py-4 font-mono-tabular">
            <div>
              <div className="text-[11px] text-[#8E8A82]">ВРЕМЯ</div>
              <div className="mt-1 text-xl font-semibold text-[#F5F2EB]">
                {formatDuration(snap.elapsedSec)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E8A82]">ПРЕДОХРАНИТЕЛИ</div>
              <div className="mt-1 text-xl font-semibold text-[#D4A43E]">
                {snap.fusesInstalled}/{snap.fusesTotal}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E8A82]">
                {escaped && best !== null ? 'РЕКОРД' : 'ЖУРНАЛЫ'}
              </div>
              <div className="mt-1 text-xl font-semibold text-[#F5F2EB]">
                {escaped && best !== null
                  ? formatDuration(best)
                  : `${snap.notesReadCount}/${snap.notesTotal}`}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {escaped && nextChapter && onNextChapter && (
                <button
                  type="button"
                  data-testid="btn-next-chapter"
                  onClick={onNextChapter}
                  className="flex-1 border border-[#4ADE80]/70 bg-[#14532D] px-5 py-3 font-display text-base tracking-wider text-[#F7F4ED] transition-colors hover:bg-[#166534] cursor-pointer whitespace-nowrap"
                >
                  СЛЕДУЮЩАЯ НОЧЬ (НОЧЬ {nextChapter}) →
                </button>
              )}

              {!snap.isCoop || snap.coopIsHost ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className={`flex-1 px-5 py-3 font-display text-base tracking-wider cursor-pointer whitespace-nowrap ${
                    escaped && nextChapter
                      ? 'k4-btn-secondary text-[#E5E2DC]'
                      : 'k4-btn-primary text-[#F7F4ED]'
                  }`}
                >
                  {snap.isCoop
                    ? 'НАЧАТЬ НОВУЮ СМЕНУ'
                    : escaped
                      ? 'ПОВТОРИТЬ НОЧЬ'
                      : 'ПОПРОБОВАТЬ СНОВА'}
                </button>
              ) : (
                <div className="flex-1 border border-[#E5E2DC]/15 bg-black/35 px-4 py-3 text-center font-mono-tabular text-xs text-[#9E9A92]">
                  Ожидание перезапуска от хоста...
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={onOpenFeedback}
                className="k4-btn-secondary flex-1 border-[#D4A43E]/40 px-4 py-2 text-xs font-medium text-[#E8C978] cursor-pointer whitespace-nowrap"
              >
                Обратная связь
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="k4-btn-secondary flex-1 px-4 py-2 text-xs font-medium text-[#D2CEC6] cursor-pointer whitespace-nowrap"
              >
                {snap.isCoop ? 'Покинуть комнату' : 'В главное меню'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
