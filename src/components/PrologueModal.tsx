import React, { useEffect } from 'react';

interface PrologueModalProps {
  canStart?: boolean;
  onStart?: () => void;
  onClose: () => void;
}

export const PrologueModal: React.FC<PrologueModalProps> = ({
  canStart = false,
  onStart,
  onClose,
}) => {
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050709]/64 p-5 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Предыстория Корпуса-4"
    >
      <div className="k4-frame-amber max-h-full w-full max-w-2xl overflow-y-auto p-7 md:p-9">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-xs tracking-widest text-[#B91C1C]">
              ДЕЛО №19-К4 · ЗАСЕКРЕЧЕНО · 14 НОЯБРЯ 1989
            </div>
            <h2 className="mt-1 font-display text-3xl tracking-wider text-[#F4F1EA]">
              ПРЕДЫСТОРИЯ · КОРПУС-4
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть предысторию"
            className="k4-btn-secondary flex h-9 w-9 items-center justify-center text-[#CFCBC2] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-[#CFCBC2]">
          <p>
            В ночь на 14 ноября 1989 года подземный акустический изолятор{' '}
            <span className="font-semibold text-[#F4F1EA]">«Корпус-4»</span> перестал выходить
            на связь. Дежурного электромонтёра{' '}
            <span className="font-semibold text-[#F4F1EA]">Алексея Волкова</span> спустили на
            отметку −48 метров, чтобы восстановить резервную линию и проверить, почему аварийная
            автоматика обесточила весь блок.
          </p>

          <p>
            Спустя десять минут после спуска трос грузового лифта оборвался в шахте, а
            гермозатвор южного выхода автоматически захлопнулся на аварийный стопор. Последнее,
            что успел прохрипеть по интеркому инженер Кравцов: экспериментальная установка на
            частоте <span className="font-mono-tabular text-[#D4A43E]">42 Гц</span> не подавляла
            страх — она вскрыла глухую вентиляционную камеру под моргом.
          </p>

          <p>
            То, что выползло наружу, почти потеряло человеческий облик. Оно тяжело хромает на
            переломанную ногу, но не обманывайтесь этим:{' '}
            <span className="font-semibold text-[#F4F1EA]">оно пугающе умно и хитро</span>. Оно
            выслеживает жертву по всем трём одинаковым этажам, затаивается за углами, выскакивает
            в самый неожиданный момент и молча смотрит на вас прямо с потолка.
          </p>

          <div className="k4-frame px-4 py-3 text-sm text-[#D8D4CC]">
            <div className="font-mono-tabular text-xs font-semibold tracking-wider text-[#D4A43E]">
              ЗАДАЧА ВЫЖИВАНИЯ
            </div>
            <p className="mt-1 leading-relaxed">
              Соберите силовые предохранители на 3 этажах для главного щитка (Этаж 1), найдите
              ключи от запертых дверей и добудьте две ключ-карты доступа — в кодовом сейфе (код в
              записках) и в вентиляционных ходах (<span className="font-mono-tabular text-[#F4F1EA]">C</span>).
              Не сидите в шкафу дольше <span className="font-mono-tabular text-[#F4F1EA]">15 секунд</span> — иначе задохнётесь.
            </p>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-[#E5E2DC]/15 pt-5">
          <button
            type="button"
            onClick={onClose}
            className="k4-btn-secondary px-5 py-2.5 text-sm font-medium text-[#D2CEC6] cursor-pointer whitespace-nowrap"
          >
            Закрыть
          </button>
          {canStart && onStart && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStart();
              }}
              className="k4-btn-primary px-6 py-2.5 font-display text-base tracking-wider text-[#F7F4ED] cursor-pointer whitespace-nowrap"
            >
              ВОЙТИ В КОРПУС
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
