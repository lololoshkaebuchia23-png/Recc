import React, { useEffect, useMemo, useState } from 'react';
import {
  NOTEBOOK_ENTRIES,
  NotebookEntryDef,
  NotebookMarginNote,
  getUnlockedNotebookEntries,
  paginateNotebookEntry,
} from '../game/notebookData';

interface NotebookModalProps {
  unlockedCount: number;
  readEntryIds: string[];
  onMarkEntryRead: (entryId: string) => void;
  onPlayPageTurn?: () => void;
  onClose: () => void;
}

function MarginNoteStamp({ note }: { note: NotebookMarginNote }) {
  const posClass =
    note.position === 'top-right'
      ? 'ml-auto self-end text-right'
      : note.position === 'bottom-left'
        ? 'mr-auto self-start text-left'
        : 'ml-auto self-end text-right';

  return (
    <aside
      style={{ transform: `rotate(${note.rotationDeg}deg)` }}
      className={`my-2.5 max-w-[240px] border-l-2 border-[#7C2D12]/65 bg-[#D4C3A1]/45 px-2.5 py-1.5 font-serif italic text-[13px] leading-snug text-[#4B1D13] shadow-sm ${posClass}`}
    >
      {note.crossedOut && (
        <span className="mr-1.5 line-through decoration-[#7C2D12]/80 opacity-70">
          {note.crossedOut}
        </span>
      )}
      <span className="font-medium">{note.text}</span>
    </aside>
  );
}

interface PageColumnProps {
  entry: NotebookEntryDef;
  paragraphs: string[] | null;
  pageNumber: number;
  totalPages: number;
  marginNotes: NotebookMarginNote[];
  isFirstPage: boolean;
  isLastPage: boolean;
  side: 'left' | 'right';
}

const PageColumn: React.FC<PageColumnProps> = ({
  entry,
  paragraphs,
  pageNumber,
  totalPages,
  marginNotes,
  isFirstPage,
  isLastPage,
  side,
}) => {
  const topNotes = marginNotes.filter((n) => n.position === 'top-right');
  const bottomNotes = marginNotes.filter((n) => n.position !== 'top-right');

  return (
    <div
      className={`relative flex min-h-[420px] flex-col justify-between px-6 py-6 md:min-h-[500px] md:px-9 md:py-7 ${
        side === 'left'
          ? 'md:border-r md:border-[#5D4C36]/35'
          : ''
      }`}
      style={{
        background:
          side === 'left'
            ? 'linear-gradient(90deg, #E2D5B8 0%, #EADEC4 84%, #CBB996 100%)'
            : 'linear-gradient(90deg, #CBB996 0%, #EADEC4 16%, #E2D5B8 100%)',
      }}
    >
      {/* Subtle ruled paper texture & ink patina */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(64, 52, 36, 0.11) 0px, rgba(64, 52, 36, 0.11) 1px, transparent 1px, transparent 28px)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-1 flex-col">
        {paragraphs ? (
          <>
            {isFirstPage ? (
              <header className="mb-4 border-b border-[#5B4B35]/35 pb-3">
                <div className="flex items-center justify-between gap-2 font-mono-tabular text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#6B4A35]">
                  <span>{entry.headerLabel}</span>
                  <span>{entry.dateStamp}</span>
                </div>
                <h3 className="mt-1.5 font-display text-2xl font-bold tracking-wide text-[#241A12]">
                  {entry.title}
                </h3>
              </header>
            ) : (
              <div className="mb-3 flex items-center justify-between border-b border-[#5B4B35]/20 pb-1.5 font-mono-tabular text-[10px] uppercase tracking-[0.16em] text-[#6A5A45]/80">
                <span>{entry.headerLabel} · ПРОДОЛЖЕНИЕ</span>
                <span>АРХИВ ДИСПЕТЧЕРСКОЙ</span>
              </div>
            )}

            {topNotes.map((n, idx) => (
              <MarginNoteStamp key={`top-${idx}`} note={n} />
            ))}

            <div className="space-y-3.5 text-[14.5px] leading-[1.64] text-[#1D1610] md:text-[15px]">
              {paragraphs.map((p, i) => (
                <p key={i} className="indent-5 first:indent-0">
                  {p}
                </p>
              ))}
            </div>

            {bottomNotes.map((n, idx) => (
              <MarginNoteStamp key={`bot-${idx}`} note={n} />
            ))}

            {isLastPage && (
              <div className="mt-5 flex items-center justify-end gap-2 font-mono-tabular text-[11px] italic text-[#5C4C38]/80">
                <span>— конец {entry.headerLabel.toLowerCase()} —</span>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="border border-dashed border-[#6D5B45]/40 px-5 py-4 font-mono-tabular text-xs uppercase tracking-[0.18em] text-[#6B5A46]/70">
              ЧИСТЫЙ ЛИСТ БЛОКНОТА
            </div>
            <p className="mt-2 max-w-[210px] text-xs italic text-[#6B5A46]/75">
              Следующие страницы пока пусты. Загляните сюда после очередной смены.
            </p>
          </div>
        )}
      </div>

      <footer className="relative z-10 mt-4 flex items-center justify-between border-t border-[#5B4B35]/20 pt-2 font-mono-tabular text-[11px] text-[#5B4B35]/80">
        <span>{side === 'left' ? 'КОРПУС-4 · ТЕТРАДЬ НАБЛЮДЕНИЯ' : ''}</span>
        <span>
          {paragraphs ? `Стр. ${pageNumber + 1} / ${totalPages}` : '—'}
        </span>
      </footer>
    </div>
  );
};

export const NotebookModal: React.FC<NotebookModalProps> = ({
  unlockedCount,
  readEntryIds,
  onMarkEntryRead,
  onPlayPageTurn,
  onClose,
}) => {
  const unlockedEntries = useMemo(
    () => getUnlockedNotebookEntries(unlockedCount),
    [unlockedCount]
  );

  // Default to the newest unlocked unread entry (or newest unlocked entry overall)
  const defaultEntryId = useMemo(() => {
    const unread = [...unlockedEntries]
      .reverse()
      .find((e) => !readEntryIds.includes(e.id));
    return (
      unread?.id ??
      unlockedEntries[unlockedEntries.length - 1]?.id ??
      NOTEBOOK_ENTRIES[0].id
    );
  }, [unlockedEntries, readEntryIds]);

  const [activeEntryId, setActiveEntryId] = useState<string>(defaultEntryId);
  const [spreadIndex, setSpreadIndex] = useState<number>(0);
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [flipFlash, setFlipFlash] = useState(false);

  useEffect(() => {
    const onResize = () => setIsCompact(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeEntry = useMemo(
    () =>
      unlockedEntries.find((e) => e.id === activeEntryId) ??
      unlockedEntries[0] ??
      NOTEBOOK_ENTRIES[0],
    [unlockedEntries, activeEntryId]
  );

  const pages = useMemo(
    () => paginateNotebookEntry(activeEntry, 760),
    [activeEntry]
  );

  const pagesPerView = isCompact ? 1 : 2;
  const totalSpreads = Math.max(1, Math.ceil(pages.length / pagesPerView));
  const clampedSpread = Math.max(0, Math.min(totalSpreads - 1, spreadIndex));

  useEffect(() => {
    if (unlockedEntries.length > 0 && activeEntry) {
      onMarkEntryRead(activeEntry.id);
    }
  }, [activeEntry, unlockedEntries.length, onMarkEntryRead]);

  const triggerFlip = (nextSpread: number) => {
    const bounded = Math.max(0, Math.min(totalSpreads - 1, nextSpread));
    if (bounded === clampedSpread) return;
    setSpreadIndex(bounded);
    setFlipFlash(true);
    onPlayPageTurn?.();
    window.setTimeout(() => setFlipFlash(false), 180);
  };

  const handleSelectEntry = (entryId: string) => {
    if (entryId === activeEntry.id) return;
    setActiveEntryId(entryId);
    setSpreadIndex(0);
    setFlipFlash(true);
    onPlayPageTurn?.();
    onMarkEntryRead(entryId);
    window.setTimeout(() => setFlipFlash(false), 180);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        triggerFlip(clampedSpread - 1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        triggerFlip(clampedSpread + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const leftPageIdx = clampedSpread * pagesPerView;
  const rightPageIdx = leftPageIdx + 1;
  const leftParagraphs = pages[leftPageIdx] ?? null;
  const rightParagraphs = !isCompact ? pages[rightPageIdx] ?? null : null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/80 p-3 md:p-7"
      role="dialog"
      aria-modal="true"
      aria-label="Блокнот с тумбочки"
      data-testid="notebook-modal"
    >
      <div className="relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden border-2 border-[#3C2B1D] bg-[#201710] shadow-[0_32px_95px_rgba(0,0,0,0.95)]">
        {/* Worn dark-leather cover trim + entry tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#4D3928] bg-[#16100B] px-4 py-3 md:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 font-display text-sm uppercase tracking-[0.14em] text-[#D8C5A0]">
              БЛОКНОТ НАБЛЮДАТЕЛЯ
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Разделы блокнота">
              {unlockedEntries.map((entry) => {
                const isSelected = entry.id === activeEntry.id;
                const isUnread = !readEntryIds.includes(entry.id);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`notebook-tab-${entry.number}`}
                    onClick={() => handleSelectEntry(entry.id)}
                    className={`relative flex items-center gap-1.5 border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold tracking-wider transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#C9A86A] bg-[#3B2B1E] text-[#F5EAD2]'
                        : 'border-[#4D3A2A] bg-[#1F1711] text-[#B8A88C] hover:border-[#8E744F] hover:text-[#EFE2C4]'
                    }`}
                  >
                    <span>{entry.headerLabel}</span>
                    {isUnread && (
                      <span
                        data-testid={`notebook-unread-${entry.number}`}
                        className="h-2 w-2 rounded-full bg-[#DC2626]"
                        aria-label="Непрочитанная запись"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-testid="notebook-close-btn"
            onClick={onClose}
            className="border border-[#7E6346] bg-[#2C2017] px-3.5 py-1 font-display text-xs uppercase tracking-[0.14em] text-[#EFE3C8] transition-colors hover:bg-[#3F2E21] cursor-pointer whitespace-nowrap"
          >
            ЗАКРЫТЬ БЛОКНОТ [E / ESC]
          </button>
        </div>

        {/* Open physical double-page book spread */}
        <div className="relative overflow-y-auto p-3 md:p-5">
          <div
            className={`relative grid grid-cols-1 overflow-hidden border-2 border-[#4B3A29] shadow-[inset_0_0_24px_rgba(24,16,8,0.45)] transition-opacity duration-150 md:grid-cols-2 ${
              flipFlash ? 'opacity-80' : 'opacity-100'
            }`}
          >
            {/* Central stitched binding shadow (desktop two-page spread) */}
            {!isCompact && (
              <div
                className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-7 -translate-x-1/2"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(35,24,14,0) 0%, rgba(28,18,10,0.34) 48%, rgba(16,10,6,0.48) 50%, rgba(28,18,10,0.3) 52%, rgba(35,24,14,0) 100%)',
                }}
                aria-hidden="true"
              />
            )}

            <PageColumn
              entry={activeEntry}
              paragraphs={leftParagraphs}
              pageNumber={leftPageIdx}
              totalPages={pages.length}
              marginNotes={activeEntry.marginNotes.filter((n) => n.pageIndex === leftPageIdx)}
              isFirstPage={leftPageIdx === 0}
              isLastPage={leftPageIdx === pages.length - 1}
              side="left"
            />

            {!isCompact && (
              <PageColumn
                entry={activeEntry}
                paragraphs={rightParagraphs}
                pageNumber={rightPageIdx}
                totalPages={pages.length}
                marginNotes={activeEntry.marginNotes.filter((n) => n.pageIndex === rightPageIdx)}
                isFirstPage={false}
                isLastPage={rightPageIdx === pages.length - 1}
                side="right"
              />
            )}
          </div>
        </div>

        {/* Bottom spread turn controls */}
        <div className="flex items-center justify-between gap-3 border-t border-[#4D3928] bg-[#16100B] px-4 py-2.5 md:px-6">
          <button
            type="button"
            data-testid="notebook-prev-page"
            disabled={clampedSpread <= 0}
            onClick={() => triggerFlip(clampedSpread - 1)}
            className="border border-[#6D563E] bg-[#261C14] px-4 py-1.5 font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[#EFE3C8] transition-colors hover:bg-[#3A2B1E] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            ← ПРЕД. РАЗВОРОТ
          </button>

          <div className="font-mono-tabular text-xs tracking-wider text-[#C7B492]">
            РАЗВОРОТ {clampedSpread + 1} ИЗ {totalSpreads} · ЗАПИСЬ {activeEntry.number} ИЗ {unlockedEntries.length}
          </div>

          <button
            type="button"
            data-testid="notebook-next-page"
            disabled={clampedSpread >= totalSpreads - 1}
            onClick={() => triggerFlip(clampedSpread + 1)}
            className="border border-[#6D563E] bg-[#261C14] px-4 py-1.5 font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[#EFE3C8] transition-colors hover:bg-[#3A2B1E] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            СЛЕД. РАЗВОРОТ →
          </button>
        </div>
      </div>
    </div>
  );
};
