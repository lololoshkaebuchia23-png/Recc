import React, { useEffect, useState } from 'react';
import {
  AudioSettings,
  ControlBindings,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROL_BINDINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_QUALITY_CONFIG,
  GraphicsQualityPreset,
  GraphicsSettings,
  formatKeyCodeLabel,
} from '../game/types';

interface GraphicsSettingsModalProps {
  graphicsSettings: GraphicsSettings;
  audioSettings: AudioSettings;
  controlBindings: ControlBindings;
  muted: boolean;
  onChangeGraphics: (next: GraphicsSettings) => void;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeControls: (next: ControlBindings) => void;
  onToggleMute: () => void;
  onClose: () => void;
}

const RESERVED_GAME_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyE',
  'KeyF',
  'KeyC',
  'KeyR',
  'KeyQ',
  'KeyG',
  'KeyM',
  'KeyN',
  'KeyP',
  'KeyV',
  'Tab',
  'Space',
  'Enter',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Lighting (Brightness) + Audio + Control Bindings Settings modal.
 * Allows players to fine-tune bunker brightness and rebind corner-peek keys.
 */
export const GraphicsSettingsModal: React.FC<GraphicsSettingsModalProps> = ({
  graphicsSettings,
  audioSettings,
  controlBindings,
  muted,
  onChangeGraphics,
  onChangeAudio,
  onChangeControls,
  onToggleMute,
  onClose,
}) => {
  const [capturingKey, setCapturingKey] = useState<keyof ControlBindings | null>(null);
  const [bindError, setBindError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (capturingKey) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setCapturingKey(null);
          setBindError(null);
          return;
        }
        if (RESERVED_GAME_KEYS.has(e.code)) {
          setBindError(`Клавиша «${formatKeyCodeLabel(e.code)}» занята управлением`);
          return;
        }
        const otherKey: keyof ControlBindings =
          capturingKey === 'peekLeftKey' ? 'peekRightKey' : 'peekLeftKey';
        const next: ControlBindings = {
          ...controlBindings,
          [capturingKey]: e.code,
        };
        if (controlBindings[otherKey] === e.code) {
          next[otherKey] = controlBindings[capturingKey];
        }
        onChangeControls(next);
        setCapturingKey(null);
        setBindError(null);
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturingKey, controlBindings, onChangeControls, onClose]);

  // Map brightness [-0.25 .. +0.55] -> intuitive 60%..160% display (0.14 => ~110%)
  const brightnessPct = Math.round(100 + graphicsSettings.brightness * 100);

  const audioRows: {
    key: keyof AudioSettings;
    id: string;
    label: string;
    hint: string;
  }[] = [
    {
      key: 'master',
      id: 'aud-master',
      label: 'Общая громкость',
      hint: 'Все каналы звука в игре',
    },
    {
      key: 'ambient',
      id: 'aud-ambient',
      label: 'Эмбиент бункера',
      hint: 'Глубокий гул бункера и напряжённая тишина',
    },
    {
      key: 'sfx',
      id: 'aud-sfx',
      label: 'Шаги и окружение',
      hint: 'Шаги, вентиляция, двери, ключи, сейф, шкафы, фонарь, щиток',
    },
    {
      key: 'monster',
      id: 'aud-monster',
      label: 'Монстр и скример',
      hint: 'Хромые шаги и скрежет Наблюдателя, удары по вентиляции и скример',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end bg-[#050709]/48 p-5 md:p-10"
      role="dialog"
      aria-modal="true"
      aria-label="Настройки игры"
      data-testid="settings-modal"
    >
      <div className="k4-frame-amber flex max-h-full w-full max-w-md flex-col overflow-y-auto p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-[11px] tracking-widest text-[#D4A43E]">
              КОРПУС-4 · ОСВЕЩЕНИЕ, ЗВУК И КЛАВИШИ
            </div>
            <h2 className="mt-1 font-display text-2xl tracking-wider text-[#F4F1EA]">
              НАСТРОЙКИ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="k4-btn-secondary flex h-9 w-9 items-center justify-center text-[#CFCBC2] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Graphics Quality Preset Selector */}
        <div className="mt-5 border-b border-[#E5E2DC]/12 pb-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium tracking-wider text-[#E2DED6]">
              Качество 3D-графики и FPS
            </span>
            <span className="font-mono-tabular text-[11px] font-semibold text-[#D4A43E]">
              {GRAPHICS_QUALITY_CONFIG[graphicsSettings.qualityPreset ?? 'medium'].label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Качество графики">
            {(['low', 'medium', 'high'] as GraphicsQualityPreset[]).map((preset) => {
              const cfg = GRAPHICS_QUALITY_CONFIG[preset];
              const active = (graphicsSettings.qualityPreset ?? 'medium') === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`quality-preset-${preset}`}
                  onClick={() =>
                    onChangeGraphics({
                      ...graphicsSettings,
                      qualityPreset: preset,
                    })
                  }
                  className={`border px-2.5 py-2 text-center transition-colors cursor-pointer ${
                    active
                      ? 'border-[#F5C451] bg-[#362812]/75 text-[#FDE68A]'
                      : 'border-[#E5E2DC]/20 bg-[#14181D]/70 text-[#CFCBC2] hover:border-[#D4A43E]/60'
                  }`}
                >
                  <div className="font-display text-xs tracking-wider">{cfg.shortLabel}</div>
                  <div className="mt-0.5 font-mono-tabular text-[10px] text-[#9A958C]">
                    {cfg.label.split(' · ')[1] ?? ''}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-2 text-[11px] text-[#8E8A82]">
            {GRAPHICS_QUALITY_CONFIG[graphicsSettings.qualityPreset ?? 'medium'].hint}
          </div>
        </div>

        {/* Lighting / Brightness Section */}
        <div className="mt-5 border-b border-[#E5E2DC]/12 pb-5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="gfx-brightness" className="text-xs font-medium tracking-wider text-[#E2DED6]">
              Яркость и освещение бункера
            </label>
            <span className="font-mono-tabular text-xs font-semibold text-[#D4A43E]">
              {brightnessPct}%
            </span>
          </div>
          <input
            id="gfx-brightness"
            data-testid="brightness-slider"
            type="range"
            min={-0.2}
            max={0.55}
            step={0.05}
            value={graphicsSettings.brightness}
            onChange={(e) =>
              onChangeGraphics({
                ...graphicsSettings,
                brightness: parseFloat(e.target.value),
              })
            }
            className="h-1.5 w-full cursor-pointer accent-[#D4A43E]"
          />
          <div className="mt-1 text-[11px] text-[#8E8A82]">
            Регулирует видимость в коридорах и силу локальных ламп, сохраняя хоррор-тени
          </div>
        </div>

        {/* Audio Volume Sliders */}
        <div className="mt-5 space-y-4">
          {audioRows.map((row) => {
            const pct = Math.round(audioSettings[row.key] * 100);
            return (
              <div key={row.key}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor={row.id} className="text-xs font-medium tracking-wider text-[#E2DED6]">
                    {row.label}
                  </label>
                  <span className="font-mono-tabular text-xs font-semibold text-[#D4A43E]">
                    {pct}%
                  </span>
                </div>
                <input
                  id={row.id}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioSettings[row.key]}
                  onChange={(e) =>
                    onChangeAudio({
                      ...audioSettings,
                      [row.key]: parseFloat(e.target.value),
                    })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#D4A43E]"
                />
                <div className="mt-1 text-[11px] text-[#8E8A82]">{row.hint}</div>
              </div>
            );
          })}

          {/* Corner-Peek Keybindings */}
          <div className="border-t border-[#E5E2DC]/12 pt-4">
            <div className="text-xs font-medium tracking-wider text-[#E2DED6]">
              Выглядывание из-за угла
            </div>
            <div className="mt-0.5 text-[11px] text-[#8E8A82]">
              Позволяет осторожно заглядывать в коридор, оставаясь в укрытии
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="bind-peek-left"
                onClick={() => {
                  setBindError(null);
                  setCapturingKey(capturingKey === 'peekLeftKey' ? null : 'peekLeftKey');
                }}
                className={`flex items-center justify-between border px-3 py-2 font-mono-tabular text-xs transition-colors cursor-pointer ${
                  capturingKey === 'peekLeftKey'
                    ? 'border-[#F5C451] bg-[#3B2A12]/65 text-[#FDE68A]'
                    : 'border-[#E5E2DC]/20 bg-[#14181D]/70 text-[#E2DED6] hover:border-[#D4A43E]/65'
                }`}
              >
                <span className="text-[11px] text-[#9E9A92]">Влево</span>
                <span className="font-bold text-[#F5C451]">
                  {capturingKey === 'peekLeftKey'
                    ? 'КЛАВИША...'
                    : formatKeyCodeLabel(controlBindings.peekLeftKey)}
                </span>
              </button>

              <button
                type="button"
                data-testid="bind-peek-right"
                onClick={() => {
                  setBindError(null);
                  setCapturingKey(capturingKey === 'peekRightKey' ? null : 'peekRightKey');
                }}
                className={`flex items-center justify-between border px-3 py-2 font-mono-tabular text-xs transition-colors cursor-pointer ${
                  capturingKey === 'peekRightKey'
                    ? 'border-[#F5C451] bg-[#3B2A12]/65 text-[#FDE68A]'
                    : 'border-[#E5E2DC]/20 bg-[#14181D]/70 text-[#E2DED6] hover:border-[#D4A43E]/65'
                }`}
              >
                <span className="text-[11px] text-[#9E9A92]">Вправо</span>
                <span className="font-bold text-[#F5C451]">
                  {capturingKey === 'peekRightKey'
                    ? 'КЛАВИША...'
                    : formatKeyCodeLabel(controlBindings.peekRightKey)}
                </span>
              </button>
            </div>
            {bindError && (
              <div className="mt-1.5 text-[11px] text-[#FCA5A5]">{bindError}</div>
            )}
          </div>

          {/* Quick Mute Switch */}
          <div className="flex items-center justify-between border-y border-[#E5E2DC]/12 py-3.5">
            <div>
              <div className="text-xs font-medium tracking-wider text-[#D2CEC6]">
                Звук в игре [N]
              </div>
              <div className="mt-0.5 text-[11px] text-[#8E8A82]">
                Быстро включить или заглушить все каналы
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={muted}
              onClick={onToggleMute}
              className={`border px-3.5 py-1.5 font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                muted
                  ? 'border-[#DC2626] bg-[#3B1212]/58 text-[#FCA5A5]'
                  : 'border-[#D4A43E] bg-[#262D33]/58 text-[#F5C451]'
              }`}
            >
              {muted ? 'ВЫКЛ' : 'ВКЛ'}
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setCapturingKey(null);
              setBindError(null);
              onChangeGraphics({ ...DEFAULT_GRAPHICS_SETTINGS });
              onChangeAudio({ ...DEFAULT_AUDIO_SETTINGS });
              onChangeControls({ ...DEFAULT_CONTROL_BINDINGS });
            }}
            className="k4-btn-secondary px-4 py-2.5 text-xs font-medium text-[#B8B4AC] whitespace-nowrap cursor-pointer"
          >
            Сбросить
          </button>
          <button
            type="button"
            onClick={onClose}
            className="k4-btn-primary flex-1 px-5 py-2.5 font-display text-sm tracking-wider text-[#F7F4ED] whitespace-nowrap cursor-pointer"
          >
            ПРИМЕНИТЬ И ЗАКРЫТЬ
          </button>
        </div>
      </div>
    </div>
  );
};
