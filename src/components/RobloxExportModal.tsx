import React, { useEffect, useMemo, useState } from 'react';
import { Difficulty } from '../game/types';
import {
  DEFAULT_ROBLOX_AUDIO,
  RobloxAudioAssets,
  sanitizeRobloxAssetId,
} from '../roblox/luauScripts';
import { generateKorpus4Rbxlx } from '../roblox/rbxlxBuilder';

interface RobloxExportModalProps {
  defaultDifficulty: Difficulty;
  onClose: () => void;
}

export const RobloxExportModal: React.FC<RobloxExportModalProps> = ({
  defaultDifficulty,
  onClose,
}) => {
  const [difficulty, setDifficulty] = useState<Difficulty>(defaultDifficulty);
  const [audio, setAudio] = useState<RobloxAudioAssets>({ ...DEFAULT_ROBLOX_AUDIO });
  const [activeTab, setActiveTab] = useState<'server' | 'client' | 'config'>('server');
  const [downloadedAt, setDownloadedAt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const place = useMemo(
    () =>
      generateKorpus4Rbxlx({
        defaultDifficulty: difficulty,
        audio,
      }),
    [difficulty, audio]
  );

  const activeScript = place.scripts.find((s) => s.id === activeTab) ?? place.scripts[0];
  const sizeKb = Math.max(1, Math.round(place.byteSize / 1024));

  const handleDownloadRbxlx = () => {
    const blob = new Blob([place.xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = place.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setDownloadedAt(`${hh}:${mm}`);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(activeScript.code);
      setCopiedId(activeScript.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050709]/86 p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Экспорт плейса для Roblox Studio"
    >
      <div className="my-auto w-full max-w-5xl border border-[#E5E2DC]/25 bg-[#0B0E11]/98 p-6 md:p-7 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-xs text-[#D4A43E]">
              Roblox Studio · Формат .rbxlx · Карта 27×23 · {place.partCount} 3D-деталей · {sizeKb} КБ
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-wider text-[#F4F1EA]">
              ЭКСПОРТ ПЛЕЙСА «КОРПУС-4» В ROBLOX
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть экспорт в Roblox"
            className="flex h-10 w-10 items-center justify-center border border-[#E5E2DC]/20 bg-[#14191E] text-[#CFCBC2] transition-colors hover:border-[#D4A43E]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Two-column balanced layout */}
        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* Left column: Place configuration + Download CTA + 4-step Roblox Studio guide */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[#C7C3BB]">
                Готовый файл <span className="font-mono-tabular text-[#F4F1EA]">.rbxlx</span> открывается напрямую в Roblox Studio: внутри уже собраны все 10 секторов бункера, 10 шкафов с 3D-прорезями, 16 ящиков с батарейками, 8-гнездовой щиток (5с / 10с), 6 записок и ИИ ползающего монстра с мультиплеером.
              </p>

              {/* Default Difficulty selector for exported place */}
              <div>
                <div className="mb-1.5 text-xs font-medium text-[#9E9A92]">
                  Стартовый режим плейса (можно менять и внутри игры клавишей O)
                </div>
                <div
                  role="radiogroup"
                  aria-label="Стартовая сложность плейса Roblox"
                  className="inline-flex w-full border border-[#E5E2DC]/20 bg-[#11161A] p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'normal'}
                    onClick={() => setDifficulty('normal')}
                    className={`flex-1 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      difficulty === 'normal'
                        ? 'bg-[#262D33] text-[#F5F2EB]'
                        : 'text-[#96928A] hover:text-[#E5E2DC]'
                    }`}
                  >
                    Обычный (4 пред. · 5с)
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={difficulty === 'nightmare'}
                    onClick={() => setDifficulty('nightmare')}
                    className={`flex-1 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      difficulty === 'nightmare'
                        ? 'bg-[#7F1D1D] text-[#F5F2EB]'
                        : 'text-[#96928A] hover:text-[#E5E2DC]'
                    }`}
                  >
                    Сложный (8 пред. · 10с)
                  </button>
                </div>
              </div>

              {/* Optional Roblox Audio Asset IDs */}
              <div className="border-t border-[#E5E2DC]/12 pt-3.5">
                <div className="text-xs font-medium text-[#D2CEC6]">
                  Свои звуки из Roblox Creator Hub (необязательно)
                </div>
                <p className="mt-0.5 text-xs text-[#8E8A82]">
                  Если вы загрузили свои MP3 в Roblox Audio, вставьте их ID — они сразу пропишутся в <span className="font-mono-tabular">BunkerConfig</span>.
                </p>
                <div className="mt-2.5 grid gap-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor="rbx-screamer-id" className="w-28 shrink-0 text-xs text-[#A8A49C]">
                      Скример ID
                    </label>
                    <input
                      id="rbx-screamer-id"
                      type="text"
                      value={audio.screamerSoundId}
                      onChange={(e) => setAudio((prev) => ({ ...prev, screamerSoundId: e.target.value }))}
                      placeholder="rbxassetid://123456789"
                      className="w-full border border-[#E5E2DC]/20 bg-[#13181D] px-2.5 py-1.5 font-mono-tabular text-xs text-[#F4F1EA] placeholder-[#65625C] focus:border-[#D4A43E] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="rbx-prox-id" className="w-28 shrink-0 text-xs text-[#A8A49C]">
                      Рядом с тварью
                    </label>
                    <input
                      id="rbx-prox-id"
                      type="text"
                      value={audio.proximitySoundId}
                      onChange={(e) => setAudio((prev) => ({ ...prev, proximitySoundId: e.target.value }))}
                      placeholder="rbxassetid://123456789"
                      className="w-full border border-[#E5E2DC]/20 bg-[#13181D] px-2.5 py-1.5 font-mono-tabular text-xs text-[#F4F1EA] placeholder-[#65625C] focus:border-[#D4A43E] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="rbx-amb-id" className="w-28 shrink-0 text-xs text-[#A8A49C]">
                      Эмбиент бункера
                    </label>
                    <input
                      id="rbx-amb-id"
                      type="text"
                      value={audio.ambientSoundId}
                      onChange={(e) => setAudio((prev) => ({ ...prev, ambientSoundId: e.target.value }))}
                      placeholder="rbxassetid://123456789"
                      className="w-full border border-[#E5E2DC]/20 bg-[#13181D] px-2.5 py-1.5 font-mono-tabular text-xs text-[#F4F1EA] placeholder-[#65625C] focus:border-[#D4A43E] focus:outline-none"
                    />
                  </div>
                </div>
                {(audio.screamerSoundId || audio.proximitySoundId || audio.ambientSoundId) && (
                  <div className="mt-1.5 font-mono-tabular text-[11px] text-[#8FA998]">
                    Применено ID:{' '}
                    {[
                      sanitizeRobloxAssetId(audio.screamerSoundId) ? 'скример' : null,
                      sanitizeRobloxAssetId(audio.proximitySoundId) ? 'приближение' : null,
                      sanitizeRobloxAssetId(audio.ambientSoundId) ? 'эмбиент' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'ожидается числовой ID (4–16 цифр)'}
                  </div>
                )}
              </div>

              {/* Primary Download CTA */}
              <div className="pt-1">
                <button
                  type="button"
                  data-roblox-download="true"
                  onClick={handleDownloadRbxlx}
                  className="flex w-full items-center justify-center gap-2.5 border border-[#D4A43E]/80 bg-[#991B1B] px-5 py-3.5 font-display text-base font-semibold tracking-wider text-[#F7F4ED] transition-colors hover:bg-[#B91C1C] cursor-pointer whitespace-nowrap"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>СКАЧАТЬ ПЛЕЙС (.RBXLX)</span>
                </button>
                {downloadedAt && (
                  <div className="mt-2 font-mono-tabular text-xs text-[#4ADE80]">
                    Файл {place.fileName} скачан ({downloadedAt}) · {sizeKb} КБ
                  </div>
                )}
              </div>
            </div>

            {/* Clean 4-step publish instructions */}
            <div className="border-t border-[#E5E2DC]/12 pt-4">
              <div className="text-xs font-semibold tracking-wider text-[#D4A43E]">
                Как добавить игру в Roblox
              </div>
              <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#B8B4AC] list-decimal list-inside">
                <li>
                  Нажмите <span className="text-[#F4F1EA]">«Скачать плейс (.rbxlx)»</span> выше.
                </li>
                <li>
                  Откройте <span className="text-[#F4F1EA]">Roblox Studio</span> → <span className="font-mono-tabular text-[#E5E2DC]">File → Open from File...</span> и выберите скачанный файл.
                </li>
                <li>
                  Нажмите <span className="font-mono-tabular text-[#E5E2DC]">Play (F5)</span> — весь 3D-бункер, шкафы с прорезями, ящики и монстр сразу работают.
                </li>
                <li>
                  Нажмите <span className="font-mono-tabular text-[#E5E2DC]">File → Publish to Roblox...</span>, чтобы выложить плейс в свой аккаунт Roblox и играть с друзьями.
                </li>
              </ol>
            </div>
          </div>

          {/* Right column: Luau Scripts Inspector & Copy */}
          <div className="lg:col-span-7 flex flex-col border border-[#E5E2DC]/15 bg-[#080B0E] min-w-0">
            <div className="flex items-center justify-between gap-2 border-b border-[#E5E2DC]/15 bg-[#101418] px-3 py-2">
              <div className="flex items-center gap-1 min-w-0 overflow-x-auto" role="tablist" aria-label="Скрипты Luau плейса">
                {place.scripts.map((s) => {
                  const shortLabel = s.fileName.replace(/(\.server|\.client)?\.luau$/, '');
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === s.id}
                      title={s.fileName}
                      onClick={() => setActiveTab(s.id)}
                      className={`px-2.5 py-1.5 font-mono-tabular text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === s.id
                          ? 'bg-[#222930] text-[#F5C451]'
                          : 'text-[#96928A] hover:text-[#E5E2DC]'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleCopyScript}
                className="border border-[#E5E2DC]/20 bg-[#171D23] px-3 py-1.5 text-xs font-medium text-[#E5E2DC] transition-colors hover:border-[#D4A43E] cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedId === activeScript.id ? 'Скопировано' : 'Копировать Luau'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border-b border-[#E5E2DC]/10 bg-[#0C1014] px-3.5 py-2 font-mono-tabular text-[11px] text-[#8E8A82]">
              <span className="truncate" title={activeScript.robloxPath}>
                Explorer: {activeScript.robloxPath}
              </span>
              <span className="whitespace-nowrap shrink-0">
                {activeScript.className} · {activeScript.code.split('\n').length} строк
              </span>
            </div>

            <pre className="flex-1 min-h-[380px] max-h-[540px] overflow-auto p-4 font-mono-tabular text-[11.5px] leading-relaxed text-[#CFCBC2] select-text">
              <code>{activeScript.code}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
