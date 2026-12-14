import React, { useEffect, useState } from 'react';
import { ChapterId } from '../game/types';

export type FeedbackCategory = 'bug' | 'balance' | 'idea' | 'other';

interface FeedbackItem {
  id: string;
  category: FeedbackCategory;
  author: string;
  message: string;
  chapter: number | null;
  createdAt: string;
}

interface FeedbackModalProps {
  defaultChapter?: ChapterId;
  defaultAuthor?: string;
  onClose: () => void;
}

const CATEGORY_OPTIONS: { id: FeedbackCategory; label: string }[] = [
  { id: 'bug', label: 'Ошибка / Баг' },
  { id: 'balance', label: 'Баланс и ИИ' },
  { id: 'idea', label: 'Предложение' },
  { id: 'other', label: 'Другое' },
];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'БАГ',
  balance: 'БАЛАНС',
  idea: 'ИДЕЯ',
  other: 'ОТЗЫВ',
};

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  defaultChapter,
  defaultAuthor = '',
  onClose,
}) => {
  const [category, setCategory] = useState<FeedbackCategory>('balance');
  const [author, setAuthor] = useState(defaultAuthor);
  const [chapter, setChapter] = useState<string>(defaultChapter ? String(defaultChapter) : '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [recentItems, setRecentItems] = useState<FeedbackItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    fetch('/api/feedback')
      .then(async (res) => {
        if (!res.ok) throw new Error('failed');
        const data = (await res.json()) as { items?: FeedbackItem[] };
        if (active && Array.isArray(data.items)) {
          setRecentItems(data.items);
        }
      })
      .catch(() => {
        // Offline / desktop build without backend server
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Опишите замечание или идею подробнее (минимум 5 символов).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          author: author.trim(),
          chapter: chapter ? Number(chapter) : null,
          message: trimmed,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; entry?: FeedbackItem; error?: string };
      if (!res.ok || !data.ok || !data.entry) {
        setErrorMsg(data.error || 'Не удалось отправить сообщение. Попробуйте позже.');
        return;
      }

      setRecentItems((prev) => [data.entry!, ...prev].slice(0, 30));
      setMessage('');
      setSuccessMsg('Сообщение сохранено и передано разработчику. Спасибо за обратную связь!');
    } catch {
      setErrorMsg('Нет связи с сервером обратной связи. Убедитесь, что игра запущена через сервер.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050709]/64 p-5 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Обратная связь разработчику"
      data-testid="feedback-modal"
    >
      <div className="k4-frame-amber flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 px-6 py-4">
          <div>
            <div className="font-mono-tabular text-[11px] tracking-widest text-[#D4A43E]">
              КОРПУС-4 · КАНАЛ СВЯЗИ С РАЗРАБОТЧИКОМ
            </div>
            <h2 className="mt-1 font-display text-2xl tracking-wider text-[#F4F1EA]">
              ОБРАТНАЯ СВЯЗЬ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно обратной связи"
            className="k4-btn-secondary flex h-9 w-9 items-center justify-center text-[#CFCBC2] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <p className="text-sm leading-relaxed text-[#B8B4AC]">
            Нашли ошибку, заметили проблему с балансом монстра или укрытий, либо хотите предложить идею для новой главы? Напишите прямо здесь — все записи сохраняются в журнале разработчика.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Category selector */}
            <div>
              <div className="mb-1.5 text-xs font-medium tracking-wider text-[#9A968E]">
                Категория
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategory(opt.id)}
                    className={`border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      category === opt.id
                        ? 'border-[#D4A43E] bg-[#242B32]/58 text-[#F5C451]'
                        : 'border-[#E5E2DC]/15 bg-black/32 text-[#A8A39A] hover:border-[#E5E2DC]/35 hover:text-[#F2EFE8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Author + Chapter row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="fb-author" className="mb-1.5 block text-xs font-medium tracking-wider text-[#9A968E]">
                  Ваш позывной / имя (необязательно)
                </label>
                <input
                  id="fb-author"
                  type="text"
                  maxLength={40}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Например: Алексей"
                  className="w-full border border-[#E5E2DC]/20 bg-black/38 px-3 py-2 text-sm text-[#F4F1EA] placeholder-[#6B6861] focus:border-[#D4A43E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="fb-chapter" className="mb-1.5 block text-xs font-medium tracking-wider text-[#9A968E]">
                  Глава / Ночь
                </label>
                <select
                  id="fb-chapter"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  className="w-full border border-[#E5E2DC]/20 bg-[#12161B]/75 px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#D4A43E] focus:outline-none"
                >
                  <option value="">Вся игра / общее</option>
                  <option value="1">Ночь 1 — Смена приёма</option>
                  <option value="2">Ночь 2 — Первая встреча</option>
                  <option value="3">Ночь 3 — Верхние ярусы</option>
                  <option value="4">Ночь 4 — Изоляция (Кошмар)</option>
                </select>
              </div>
            </div>

            {/* Message textarea */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="fb-message" className="text-xs font-medium tracking-wider text-[#9A968E]">
                  Сообщение
                </label>
                <span className="font-mono-tabular text-[11px] text-[#7E7A72]">
                  {message.length}/1000
                </span>
              </div>
              <textarea
                id="fb-message"
                data-testid="feedback-message-input"
                rows={4}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Опишите, что понравилось, что нужно исправить или как улучшить баланс..."
                className="w-full resize-none border border-[#E5E2DC]/20 bg-black/38 px-3 py-2.5 text-sm leading-relaxed text-[#F4F1EA] placeholder-[#6B6861] focus:border-[#D4A43E] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="border border-[#DC2626]/60 bg-[#2A0B0D]/60 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                data-testid="feedback-success"
                className="border border-[#4ADE80]/50 bg-[#0D2317]/60 px-3.5 py-2.5 text-xs text-[#BBF7D0]"
              >
                {successMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="k4-btn-secondary px-4 py-2.5 text-xs font-medium text-[#B8B4AC] cursor-pointer"
              >
                Закрыть
              </button>
              <button
                type="submit"
                data-testid="feedback-submit-btn"
                disabled={submitting}
                className="k4-btn-primary px-6 py-2.5 font-display text-sm tracking-wider text-[#F7F4ED] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'ОТПРАВКА...' : 'ОТПРАВИТЬ ОТЗЫВ'}
              </button>
            </div>
          </form>

          {/* Recent journal entries */}
          <div className="border-t border-[#E5E2DC]/15 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono-tabular text-[11px] font-semibold tracking-widest text-[#9A968E]">
                ПОСЛЕДНИЕ ЗАПИСИ В ЖУРНАЛЕ ({recentItems.length})
              </span>
            </div>

            {loadingList ? (
              <div className="text-xs text-[#7E7A72]">Загрузка записей...</div>
            ) : recentItems.length === 0 ? (
              <div className="border border-[#E5E2DC]/10 bg-black/30 px-4 py-3 text-xs text-[#8E8A82]">
                Пока нет записей. Ваше сообщение будет первым в журнале разработчика.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {recentItems.map((item) => (
                  <div
                    key={item.id}
                    className="border border-[#E5E2DC]/12 bg-black/32 px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[10px]">
                      <div className="flex items-center gap-2">
                        <span className="border border-[#D4A43E]/45 bg-black/40 px-1.5 py-0.5 text-[#F5C451]">
                          {CATEGORY_LABELS[item.category] ?? 'ОТЗЫВ'}
                        </span>
                        <span className="font-semibold text-[#E5E2DC]">{item.author}</span>
                        {item.chapter !== null && (
                          <span className="text-[#9A968E]">· Ночь {item.chapter}</span>
                        )}
                      </div>
                      <span className="text-[#7E7A72]">{formatDate(item.createdAt)}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#CFCBC2]">
                      {item.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
