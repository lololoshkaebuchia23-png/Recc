import React, { useEffect, useState } from 'react';
import { getChapterConfig } from '../game/chapters';
import { ChapterId, DIFFICULTY_METADATA, Difficulty } from '../game/types';

interface DifficultyModalProps {
  chapter: ChapterId;
  initialDifficulty: Difficulty;
  isContinue: boolean;
  onConfirm: (difficulty: Difficulty) => void;
  onBack: () => void;
  onPlayUiSound?: () => void;
}

const DIFFICULTY_TACTICAL_NOTES: Record<Difficulty, string[]> = {
  easy: [
    'Спокойный темп патруля, слабее слух и уже угол обзора',
    'Быстрее прекращает поиск после потери следа',
    'Медленнее разряд фонаря, больше запас дыхания и батареек',
  ],
  normal: [
    'Баланс преследования, слуха и поиска по секторам',
    'Классическая реакция на свет фонаря и бег',
    'Рекомендуется для первого прохождения «Корпуса-4»',
  ],
  hard: [
    'Повышенная скорость, чуткий слух и быстрый разворот',
    'Чаще проверяет шкафы и быстрее поднимается по этажам',
    'Меньше времени на ошибку при встрече в коридоре',
  ],
  nightmare: [
    'Максимальная скорость и агрессивное прочёсывание ярусов',
    'Мгновенная реакция на шаги, двери и звук фонаря',
    'Для опытных операторов, знающих вентиляцию и маршруты',
  ],
};

export const DifficultyModal: React.FC<DifficultyModalProps> = ({
  chapter,
  initialDifficulty,
  isContinue,
  onConfirm,
  onBack,
  onPlayUiSound,
}) => {
  const [selected, setSelected] = useState<Difficulty>(initialDifficulty);
  const chapterCfg = getChapterConfig(chapter);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onPlayUiSound?.();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onBack, onPlayUiSound]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040608]/78 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Выбор уровня сложности"
      data-testid="difficulty-modal"
    >
      <div className="k4-frame-amber flex max-h-[92vh] w-full max-w-3xl flex-col overflow-y-auto p-6 md:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-[11px] uppercase tracking-[0.22em] text-[#D4A43E]">
              {isContinue ? `ПРОДОЛЖЕНИЕ · ${chapterCfg.nightLabel}` : 'НОВАЯ СМЕНА · НОЧЬ 1'} · {chapterCfg.title}
            </div>
            <h2 className="mt-1 font-display text-2xl tracking-wider text-[#F4F1EA] md:text-3xl">
              ВЫБОР СЛОЖНОСТИ
            </h2>
            <p className="mt-1 text-xs text-[#9C978E]">
              Определяет скорость, дальность обзора, чуткость слуха и тактику монстра на всех этажах
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onPlayUiSound?.();
              onBack();
            }}
            aria-label="Назад в меню"
            className="k4-btn-secondary flex h-9 w-9 shrink-0 items-center justify-center text-[#CFCBC2] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* 4 Difficulty Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DIFFICULTY_METADATA.map((item) => {
            const active = selected === item.id;
            const isNightmare = item.id === 'nightmare';
            const notes = DIFFICULTY_TACTICAL_NOTES[item.id];
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`difficulty-option-${item.id}`}
                data-difficulty={item.id}
                aria-pressed={active}
                onClick={() => {
                  onPlayUiSound?.();
                  setSelected(item.id);
                }}
                className={`group flex flex-col justify-between border p-4 text-left transition-all cursor-pointer ${
                  active
                    ? isNightmare
                      ? 'border-[#EF4444] bg-[#361111]/70 shadow-[0_0_24px_rgba(220,38,38,0.22)]'
                      : 'border-[#F5C451] bg-[#2D2312]/70 shadow-[0_0_24px_rgba(245,196,81,0.16)]'
                    : 'border-[#E5E2DC]/15 bg-[#101419]/80 hover:border-[#D4A43E]/55 hover:bg-[#171C22]/90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-display text-xl tracking-wider ${
                        active
                          ? isNightmare
                            ? 'text-[#FCA5A5]'
                            : 'text-[#FDE68A]'
                          : 'text-[#EFECE6]'
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.recommended && (
                      <span className="border border-[#D4A43E]/65 bg-[#3B2B11]/85 px-2 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-[#F5C451]">
                        РЕКОМЕНДУЕТСЯ
                      </span>
                    )}
                    {isNightmare && (
                      <span className="border border-[#DC2626]/65 bg-[#3B1212]/85 px-2 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-[#FCA5A5]">
                        ЭКСТРИМ
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#B8B3AA]">
                    {item.description}
                  </p>
                </div>

                <ul className="mt-3 space-y-1 border-t border-[#E5E2DC]/10 pt-2.5 font-mono-tabular text-[11px] text-[#8F8B82]">
                  {notes.map((line, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className={active ? 'text-[#F5C451]' : 'text-[#6A665E]'}>▸</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC]/12 pt-4">
          <button
            type="button"
            data-testid="difficulty-back"
            onClick={() => {
              onPlayUiSound?.();
              onBack();
            }}
            className="k4-btn-secondary px-5 py-2.5 font-display text-sm tracking-wider text-[#CFCBC2] cursor-pointer"
          >
            НАЗАД
          </button>
          <button
            type="button"
            data-testid="difficulty-confirm"
            onClick={() => {
              onPlayUiSound?.();
              onConfirm(selected);
            }}
            className="k4-btn-primary px-7 py-2.5 font-display text-sm tracking-wider text-[#F7F4ED] cursor-pointer"
          >
            {isContinue ? 'ПРОДОЛЖИТЬ СМЕНУ' : 'НАЧАТЬ СМЕНУ'}
          </button>
        </div>
      </div>
    </div>
  );
};
