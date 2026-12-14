import React, { useCallback, useEffect, useState } from 'react';

interface CodeSafeModalProps {
  sectorName: string;
  floor: number;
  onDigitBeep: () => void;
  onSubmitCode: (code: string) => { unlocked: boolean; message: string };
  onClose: () => void;
}

/**
 * Soviet industrial 4-digit keypad modal for unlocking the randomized Code Safe containing Keycard #1.
 */
export const CodeSafeModal: React.FC<CodeSafeModalProps> = ({
  sectorName,
  floor,
  onDigitBeep,
  onSubmitCode,
  onClose,
}) => {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  const handleClear = useCallback(() => {
    setDigits('');
    setErrorMsg(null);
    onDigitBeep();
  }, [onDigitBeep]);

  const handleSubmit = useCallback(
    (codeToTry: string) => {
      if (codeToTry.length < 4) {
        setErrorMsg('Введите 4 цифры кода.');
        setShakeCount((c) => c + 1);
        return;
      }
      const res = onSubmitCode(codeToTry);
      if (!res.unlocked) {
        setErrorMsg(res.message);
        setShakeCount((c) => c + 1);
        setDigits('');
      }
    },
    [onSubmitCode]
  );

  const handleDigit = useCallback(
    (d: string) => {
      onDigitBeep();
      setErrorMsg(null);
      setDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + d;
        return next;
      });
    },
    [onDigitBeep]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        setDigits((prev) => prev.slice(0, -1));
        setErrorMsg(null);
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        handleSubmit(digits);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [digits, handleDigit, handleSubmit, onClose]);

  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/64 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Кодовый замок сейфа"
      data-testid="code-safe-modal"
    >
      <div
        key={shakeCount}
        className="k4-frame-amber w-full max-w-sm p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E2DC]/15 pb-3.5">
          <div>
            <div className="font-mono-tabular text-[11px] tracking-widest text-[#D4A43E]">
              ЭТАЖ {floor + 1} · {sectorName}
            </div>
            <h2 className="mt-1 font-display text-xl tracking-wider text-[#F4F1EA]">
              КОДОВЫЙ СЕЙФ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть панель сейфа"
            className="k4-btn-secondary flex h-8 w-8 items-center justify-center text-[#CFCBC2] cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#A39E95]">
          Введите 4-значный код из найденных журналов персонала, чтобы открыть сейф и забрать ключ-карту доступа А.
        </p>

        {/* 4-Digit LED Readout */}
        <div className="mt-4 grid grid-cols-4 gap-2.5 border border-[#E5E2DC]/15 bg-black/40 p-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`flex h-12 items-center justify-center border font-mono-tabular text-2xl font-bold ${
                digits[idx]
                  ? 'border-[#D4A43E]/70 bg-[#161B20]/65 text-[#F5C451]'
                  : 'border-[#E5E2DC]/12 bg-black/35 text-[#454A50]'
              }`}
            >
              {digits[idx] ?? '•'}
            </div>
          ))}
        </div>

        {errorMsg && (
          <div className="mt-3 border border-[#DC2626]/55 bg-[#2A0D0E]/60 px-3 py-2 text-center font-mono-tabular text-xs text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        {/* Industrial Steel Keypad */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {keypadRows.flat().map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleDigit(n)}
              className="k4-btn-secondary h-12 font-mono-tabular text-lg font-semibold text-[#F2EFE8] cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-12 border border-[#E5E2DC]/20 bg-[#1A1516]/45 font-mono-tabular text-xs font-semibold tracking-wider text-[#D6B0B0] transition-colors hover:border-[#DC2626] hover:text-[#FCA5A5] cursor-pointer"
          >
            СБРОС
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="k4-btn-secondary h-12 font-mono-tabular text-lg font-semibold text-[#F2EFE8] cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(digits)}
            className="k4-btn-primary h-12 font-mono-tabular text-xs font-bold tracking-wider text-[#F7F4ED] cursor-pointer"
          >
            ВВОД
          </button>
        </div>

        <div className="mt-3.5 text-center font-mono-tabular text-[11px] text-[#7E7A72]">
          Клавиатура: 0–9 · Enter — подтвердить · Esc — отойти
        </div>
      </div>
    </div>
  );
};
