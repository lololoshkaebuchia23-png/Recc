import React, { useState } from 'react';

interface WindowsExportModalProps {
  onClose: () => void;
}

export const WindowsExportModal: React.FC<WindowsExportModalProps> = ({ onClose }) => {
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/windows-bundle', { method: 'GET' });
      if (!res.ok) {
        let msg = 'Не удалось подготовить архив для Windows.';
        try {
          const data = (await res.json()) as { error?: string };
          if (typeof data.error === 'string' && data.error.trim().length > 0) {
            msg = data.error;
          }
        } catch {
          // Keep default error message
        }
        throw new Error(msg);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'KORPUS-4-Windows.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setStatusMessage(
        'Архив KORPUS-4-Windows.zip загружен. Распакуйте его и запустите «УСТАНОВИТЬ_KORPUS4_EXE.bat».'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Ошибка загрузки пакета для Windows.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="windows-exe-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4"
    >
      <div className="k4-frame-amber w-full max-w-lg p-6 text-[#EDEAE2]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-[11px] tracking-[0.2em] text-[#D4A43E]">
              WINDOWS 10 / 11 · ОФЛАЙН-СБОРКА
            </div>
            <h2
              id="windows-exe-modal-title"
              className="mt-1 font-display text-2xl tracking-wider text-[#F5F2EB]"
            >
              УСТАНОВКА НА WINDOWS (.EXE)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно Windows EXE"
            className="k4-btn-secondary px-3 py-1.5 text-xs font-medium text-[#C8C3B8] cursor-pointer"
          >
            Закрыть
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#C2BEB6]">
          Скачайте автономный пакет игры «КОРПУС-4» для Windows. Внутри уже собраны все ресурсы 3D-игры и автоматический сборщик нативного файла{' '}
          <span className="font-mono-tabular text-[#F5F2EB]">KORPUS-4.exe</span> — без сторонних программ и без вкладки «Windows EXE» в главном меню игры.
        </p>

        <ol className="mt-4 space-y-2 border border-[#E5E2DC]/12 bg-black/36 p-4 text-xs leading-relaxed text-[#B8B4AC]">
          <li>
            <span className="font-mono-tabular font-semibold text-[#D4A43E]">01.</span>{' '}
            Нажмите кнопку ниже и скачайте архив{' '}
            <span className="font-mono-tabular text-[#EDEAE2]">KORPUS-4-Windows.zip</span>.
          </li>
          <li>
            <span className="font-mono-tabular font-semibold text-[#D4A43E]">02.</span>{' '}
            Распакуйте архив в любую папку на диске и запустите{' '}
            <span className="font-mono-tabular text-[#EDEAE2]">УСТАНОВИТЬ_KORPUS4_EXE.bat</span>.
          </li>
          <li>
            <span className="font-mono-tabular font-semibold text-[#D4A43E]">03.</span>{' '}
            Через 1–2 секунды рядом появится готовый{' '}
            <span className="font-mono-tabular text-[#EDEAE2]">KORPUS-4.exe</span> — игра откроется в отдельном окне без рамок браузера.
          </li>
        </ol>

        {statusMessage && (
          <div className="mt-4 border border-[#D4A43E]/40 bg-[#D4A43E]/10 px-3.5 py-2.5 text-xs text-[#F5DC9B]">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 border border-[#B91C1C]/60 bg-[#7F1D1D]/25 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
            {errorMessage}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="k4-btn-primary flex items-center gap-2.5 px-5 py-3 font-display text-sm tracking-wider text-[#F7F4ED] disabled:opacity-60 cursor-pointer"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-none stroke-current"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
            </svg>
            <span>
              {downloading ? 'ПОДГОТОВКА АРХИВА...' : 'СКАЧАТЬ ДЛЯ WINDOWS (.ZIP → .EXE)'}
            </span>
          </button>

          <span className="font-mono-tabular text-[11px] text-[#8E8A82]">
            Без кнопки «Windows EXE» внутри игры
          </span>
        </div>
      </div>
    </div>
  );
};
