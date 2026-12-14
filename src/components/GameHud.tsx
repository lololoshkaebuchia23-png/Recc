import React from 'react';
import {
  ControlBindings,
  DEFAULT_CONTROL_BINDINGS,
  GameSnapshot,
  InventoryItemKind,
  formatKeyCodeLabel,
} from '../game/types';

export interface HudDomRefs {
  vignetteRef: React.RefObject<HTMLDivElement | null>;
  scanlineRef: React.RefObject<HTMLDivElement | null>;
  jumpscareFlashRef: React.RefObject<HTMLDivElement | null>;
  bloodOverlayRef: React.RefObject<HTMLDivElement | null>;
  suffocationOverlayRef: React.RefObject<HTMLDivElement | null>;
  eyelidTopRef: React.RefObject<HTMLDivElement | null>;
  eyelidBottomRef: React.RefObject<HTMLDivElement | null>;
  wakeVignetteRef: React.RefObject<HTMLDivElement | null>;
  batteryBarRef: React.RefObject<HTMLDivElement | null>;
  staminaBarRef: React.RefObject<HTMLDivElement | null>;
  noiseBarRef: React.RefObject<HTMLDivElement | null>;
  breathBarRef: React.RefObject<HTMLDivElement | null>;
}

interface GameHudProps {
  snap: GameSnapshot;
  domRefs: HudDomRefs;
  controlBindings?: ControlBindings;
  onToggleFlashlight: () => void;
  onToggleMute: () => void;
  onToggleMap: () => void;
  onTogglePause: () => void;
  onRequestPointerLock: () => void;
  onCycleSpectate?: () => void;
  onDismissTutorial?: () => void;
  onSelectInventorySlot?: (index: number) => void;
  onUseInventorySlot?: (index?: number) => void;
  onDropInventorySlot?: (index?: number) => void;
}

function InventoryIcon({ kind }: { kind: InventoryItemKind }) {
  if (kind === 'flashlight') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#F5C451]" strokeWidth="1.8" aria-hidden="true">
        <path d="M9 18h6M10 21h4M8 14a4 4 0 118 0c0 1.4-.7 2.4-1.5 3.2-.3.3-.5.5-.5.8h-4c0-.3-.2-.5-.5-.8C8.7 16.4 8 15.4 8 14z" />
        <path d="M12 2v2M5 5l1.4 1.4M19 5l-1.4 1.4" />
      </svg>
    );
  }
  if (kind === 'battery') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#F5C451]" strokeWidth="1.8" aria-hidden="true">
        <rect x="6" y="5" width="12" height="16" rx="1.5" />
        <path d="M9 5V3h6v2M12 9v6M9.5 12h5" />
      </svg>
    );
  }
  if (kind === 'sandwich') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#E6C28B]" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 11c0-3.5 3.6-6 8-6s8 2.5 8 6H4z" />
        <path d="M4 14h16M5 17h14a1 1 0 001-1v-2H4v2a1 1 0 001 1z" />
      </svg>
    );
  }
  if (kind === 'energy_drink') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#45D6A8]" strokeWidth="1.8" aria-hidden="true">
        <rect x="7" y="4" width="10" height="16" rx="2" />
        <path d="M12.5 8l-2.5 4h3l-1.5 4" />
      </svg>
    );
  }
  if (kind === 'bottle') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#7BC48B]" strokeWidth="1.8" aria-hidden="true">
        <path d="M10 3h4v4l2.5 3.5V19a2 2 0 01-2 2h-5a2 2 0 01-2-2v-8.5L10 7V3z" />
        <path d="M9.5 13.5h5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#D4A43E]" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="1" />
      <circle cx="8.5" cy="12" r="2" />
      <circle cx="15.5" cy="12" r="2" />
      <path d="M10.5 12h3" />
    </svg>
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  snap,
  domRefs,
  controlBindings = DEFAULT_CONTROL_BINDINGS,
  onToggleFlashlight,
  onToggleMute,
  onToggleMap,
  onTogglePause,
  onRequestPointerLock,
  onCycleSpectate,
  onDismissTutorial,
  onSelectInventorySlot,
  onUseInventorySlot,
  onDropInventorySlot,
}) => {
  const noiseColorClass =
    snap.noiseLabel === 'ГРОМКО'
      ? 'text-[#EF4444]'
      : snap.noiseLabel === 'ШАГИ'
        ? 'text-[#D4A43E]'
        : 'text-[#8FA998]';

  const batteryWarning = snap.battery <= 22;
  const peekLabel = `${formatKeyCodeLabel(controlBindings.peekLeftKey)}/${formatKeyCodeLabel(controlBindings.peekRightKey)}`;

  if (snap.hudHidden && snap.phase === 'playing') {
    return null;
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none" data-testid="game-hud-root">
      {/* Wake-up Prologue Eyelid Shutters & Vignette (mutated via refs for 4.6s eye-opening sequence) */}
      <div
        ref={domRefs.wakeVignetteRef}
        className="fixed inset-0 z-40 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.22) 10%, rgba(2,3,5,0.92) 70%, rgba(0,0,0,0.99) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        ref={domRefs.eyelidTopRef}
        className="fixed inset-x-0 top-0 z-40 pointer-events-none"
        style={{
          height: '0%',
          opacity: 0,
          background: 'linear-gradient(to bottom, #010203 72%, rgba(1,2,3,0.92) 90%, rgba(1,2,3,0) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        ref={domRefs.eyelidBottomRef}
        className="fixed inset-x-0 bottom-0 z-40 pointer-events-none"
        style={{
          height: '0%',
          opacity: 0,
          background: 'linear-gradient(to top, #010203 72%, rgba(1,2,3,0.92) 90%, rgba(1,2,3,0) 100%)',
        }}
        aria-hidden="true"
      />
      {/* Peripheral Dread Vignette (mutated via ref at 60Hz, no backdrop-blur) */}
      <div
        ref={domRefs.vignetteRef}
        className="fixed inset-0 pointer-events-none"
        style={{
          opacity: 0.25,
          background:
            'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 46%, rgba(8, 4, 4, 0.72) 82%, rgba(92, 12, 12, 0.92) 100%)',
        }}
      />

      {/* EM Static Scanline Interference (mutated via ref when Stalker is near) */}
      <div
        ref={domRefs.scanlineRef}
        className="fixed inset-0 pointer-events-none dread-scanlines"
        style={{ opacity: 0 }}
      />

      {/* Cinematic Screamer Jumpscare Edge-Only Crimson & Shadow Frame (center stays 100% clear for skeletal skull!) */}
      <div
        ref={domRefs.jumpscareFlashRef}
        className="fixed inset-0 z-30 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 32%, rgba(142, 6, 12, 0.68) 60%, rgba(10, 1, 2, 0.98) 94%)',
        }}
      />

      {/* Crimson Blood Droplets & Splatters on Camera Lens during Screamer Leap (mutated via ref at 60Hz) */}
      <div
        ref={domRefs.bloodOverlayRef}
        className="fixed inset-0 z-30 pointer-events-none overflow-hidden"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <radialGradient id="bloodDropGrad" cx="38%" cy="34%" r="65%">
              <stop offset="0%" stopColor="#DC2626" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#8A0E12" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#3B0406" stopOpacity="0.98" />
            </radialGradient>
            <linearGradient id="bloodStreakGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7F0B0E" stopOpacity="0.96" />
              <stop offset="68%" stopColor="#A91216" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#5C0608" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Subtle realistic dark-arterial edge streaks & micro-splatter (no cartoonish corner blobs) */}
          <path
            d="M42,18 C62,12 86,28 80,54 C76,74 68,108 64,174 C62,192 54,192 52,172 C50,118 40,84 26,64 C16,48 22,24 42,18 Z"
            fill="url(#bloodStreakGrad)"
            opacity="0.72"
          />
          <circle cx="118" cy="48" r="7" fill="url(#bloodDropGrad)" opacity="0.78" />
          <circle cx="152" cy="84" r="4" fill="url(#bloodDropGrad)" opacity="0.72" />
          <path d="M198,10 C203,10 206,44 202,94 C201,106 195,106 195,94 Z" fill="url(#bloodStreakGrad)" opacity="0.64" />

          <path
            d="M1344,24 C1382,14 1424,38 1414,76 C1408,104 1396,134 1390,214 C1388,236 1378,236 1376,210 C1374,142 1358,108 1334,88 C1314,70 1320,32 1344,24 Z"
            fill="url(#bloodStreakGrad)"
            opacity="0.74"
          />
          <circle cx="1286" cy="58" r="8" fill="url(#bloodDropGrad)" opacity="0.76" />
          <circle cx="1248" cy="96" r="4.5" fill="url(#bloodDropGrad)" opacity="0.7" />
          <path d="M1292,128 C1297,128 1299,162 1295,212 C1294,222 1288,222 1288,210 Z" fill="url(#bloodStreakGrad)" opacity="0.62" />

          {/* Thin peripheral micro-droplets framing the outer edges */}
          <path d="M28,412 C34,412 36,466 32,538 C31,552 24,552 24,536 Z" fill="url(#bloodStreakGrad)" opacity="0.68" />
          <circle cx="88" cy="496" r="5" fill="url(#bloodDropGrad)" opacity="0.66" />
          <circle cx="52" cy="792" r="9" fill="url(#bloodDropGrad)" opacity="0.72" />
          <circle cx="118" cy="836" r="5.5" fill="url(#bloodDropGrad)" opacity="0.68" />
          <path d="M1402,430 C1408,430 1410,486 1406,562 C1405,576 1398,576 1398,560 Z" fill="url(#bloodStreakGrad)" opacity="0.68" />
          <circle cx="1338" cy="512" r="5.5" fill="url(#bloodDropGrad)" opacity="0.66" />
          <circle cx="1372" cy="804" r="10" fill="url(#bloodDropGrad)" opacity="0.72" />
          <circle cx="1308" cy="842" r="5" fill="url(#bloodDropGrad)" opacity="0.68" />
          <circle cx="318" cy="96" r="4" fill="url(#bloodDropGrad)" opacity="0.58" />
          <circle cx="1122" cy="112" r="4.5" fill="url(#bloodDropGrad)" opacity="0.58" />
          <circle cx="264" cy="774" r="4.5" fill="url(#bloodDropGrad)" opacity="0.58" />
          <circle cx="1184" cy="768" r="5" fill="url(#bloodDropGrad)" opacity="0.58" />
        </svg>
      </div>

      {/* Darkening Suffocation Tunnel-Vision Vignette when holding breath inside a locker (< 7s) */}
      <div
        ref={domRefs.suffocationOverlayRef}
        className="fixed inset-0 z-20 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 50%, rgba(2, 3, 4, 0.15) 18%, rgba(2, 3, 4, 0.88) 65%, rgba(0, 0, 0, 0.99) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Hide all gameplay HUD plaques during fullscreen 3-act cinematic jumpscare */}
      {!snap.isCapturing && (<>
      {/* Locker Hiding Overlay + Adaptive Breath-Hold Meter */}
      {snap.isHiding && (() => {
        const breathPct = Math.max(0, Math.min(100, (snap.breathRemaining / Math.max(1, snap.breathMax)) * 100));
        const critical = snap.breathRemaining <= 5.5;
        return (
          <div
            className="fixed inset-0 z-20 pointer-events-none"
            style={{
              boxShadow: 'inset 0 0 72px rgba(4, 6, 8, 0.74)',
            }}
            data-testid="locker-breath-hud"
          >
            <div
              className={`fixed bottom-20 left-1/2 w-80 -translate-x-1/2 px-4 py-3 ${
                critical ? 'k4-frame-danger' : 'k4-frame'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono-tabular text-xs">
                <span className={critical ? 'font-bold text-[#FCA5A5]' : 'font-semibold text-[#A8C4B2]'}>
                  {critical ? 'МАЛО ВОЗДУХА · ВЫЙДИТЕ [E]' : 'УКРЫТИЕ В ШКАФУ · ДЫХАНИЕ'}
                </span>
                <span className={`font-bold ${critical ? 'text-[#EF4444]' : 'text-[#F4F1EA]'}`}>
                  {snap.breathRemaining.toFixed(1)} / {snap.breathMax.toFixed(0)} с
                </span>
              </div>
              <div className="mt-2 h-2 w-full bg-[#1C2126] overflow-hidden">
                <div
                  ref={domRefs.breathBarRef}
                  className="h-full origin-left"
                  style={{
                    transform: `scaleX(${breathPct / 100})`,
                    backgroundColor: critical ? '#DC2626' : '#8FA998',
                  }}
                />
              </div>
              <div className="mt-1.5 text-center font-mono-tabular text-[11px] text-[#9E9A92]">
                В тишине воздуха хватает надолго · [E] Выйти
              </div>
            </div>
          </div>
        );
      })()}

      {/* Vent Grate Pounding / Flush Danger Meter when monster hunts player inside vents */}
      {snap.inVent && snap.ventDangerRatio > 0.04 && (
        <div
          data-testid="vent-danger-hud"
          className="k4-frame-danger fixed bottom-20 left-1/2 z-20 w-80 -translate-x-1/2 px-4 py-3 pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2 font-mono-tabular text-xs">
            <span className="font-bold text-[#FCA5A5]">
              НАБЛЮДАТЕЛЬ У ВЕНТИЛЯЦИИ!
            </span>
            <span className="font-bold text-[#EF4444]">
              {Math.round(snap.ventDangerRatio * 100)}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full bg-[#2B1012] overflow-hidden">
            <div
              className="h-full origin-left bg-[#DC2626]"
              style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, snap.ventDangerRatio))})` }}
            />
          </div>
          <div className="mt-1.5 text-center font-mono-tabular text-[11px] text-[#E5B4B4]">
            Не задерживайтесь в коробе — оно вытащит вас через решётку!
          </div>
        </div>
      )}

      {/* Spectator Mode Banner in Co-op when local player was caught or escaped while squad is still active */}
      {snap.isCoop && (!snap.localAlive || snap.localEscaped) && (
        <div className="k4-frame-amber fixed bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2 pointer-events-auto">
          <span className="font-mono-tabular text-xs text-[#F5C451]">
            {snap.localEscaped
              ? 'ВЫ ВЫБРАЛИСЬ · ОЖИДАНИЕ ОТРЯДА'
              : `НАБЛЮДЕНИЕ${snap.spectatingName ? `: ${snap.spectatingName}` : ''}`}
          </span>
          {onCycleSpectate && (
            <button
              type="button"
              onClick={onCycleSpectate}
              className="k4-btn-secondary px-2.5 py-1 font-mono-tabular text-[11px] text-[#E5E2DC] cursor-pointer"
            >
              Сменить камеру [Q]
            </button>
          )}
        </div>
      )}

      {/* Co-op Squad Roster Plaque (Top-Left below Objective) */}
      {snap.isCoop && snap.coopPlayers.length > 0 && (
        <div className="k4-frame fixed top-[184px] left-4 w-64 px-3.5 py-2.5 font-hud">
          <div className="mb-1.5 flex items-center justify-between text-[12px] font-bold tracking-wider text-[#E6DCC8]">
            <span>ОТРЯД · КОД {snap.coopRoomCode}</span>
            <span className="text-[#E83A3A]">{snap.coopPlayers.filter((p) => p.alive).length}/{snap.coopPlayers.length}</span>
          </div>
          <div className="space-y-1">
            {snap.coopPlayers.map((p) => {
              const statusText = p.escaped
                ? 'Спасся'
                : !p.alive
                  ? 'Погиб'
                  : p.fusesCarried > 0
                    ? `Предохр. +${p.fusesCarried}`
                    : p.hiding
                      ? 'В шкафу'
                      : 'Жив';
              const statusColor = p.escaped
                ? 'text-[#4ADE80]'
                : !p.alive
                  ? 'text-[#EF4444]'
                  : p.fusesCarried > 0
                    ? 'text-[#F5C451]'
                    : 'text-[#8FA998]';
              return (
                <div key={p.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: p.color, opacity: p.alive ? 1 : 0.35 }}
                      aria-hidden="true"
                    />
                    <span className={`truncate ${p.alive ? 'text-[#E5E2DC]' : 'text-[#75726B] line-through'}`}>
                      {p.name}
                      {p.id === snap.localPlayerId ? ' (Вы)' : ''}
                    </span>
                  </div>
                  <span className={`text-[12px] shrink-0 ${statusColor}`}>
                    {statusText}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top-Left Forged-Iron Cut-Out Objective Frame */}
      <div className="k4-hud-objective fixed top-4 left-4 w-[408px] min-h-[154px] px-[26px] pt-[14px] pb-[18px] font-hud">
        <div className="flex items-baseline justify-between gap-3 border-b border-white/15 pb-1.5">
          <span className="truncate text-[15px] font-bold uppercase tracking-[0.06em] text-[#E6DDD0] hud-text-shadow">
            {snap.chapterTitle.toUpperCase()}
          </span>
          <span className="shrink-0 text-[13px] tracking-[0.04em] text-[#B8B4AC]">
            ЖУРНАЛ: {snap.notesReadCount}/{snap.notesTotal}
            {snap.tapesTotal > 0 ? ` · VHS: ${snap.tapesCollectedIds.length}/${snap.tapesTotal}` : ''}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-2 min-w-0">
          <span
            data-testid="hud-floor-badge"
            className="shrink-0 text-[16px] font-bold uppercase tracking-[0.05em] text-[#E83A3A] hud-text-shadow"
          >
            ЭТАЖ {snap.floor + 1}/{snap.floorCount}
          </span>
          <span className="text-[#C82A2A]/85 text-sm font-bold" aria-hidden="true">
            |
          </span>
          <span className="truncate text-[16px] font-bold uppercase tracking-[0.05em] text-[#F4F1EA] hud-text-shadow">
            {snap.currentSector}
          </span>
        </div>

        <p className="mt-1 text-[14.5px] leading-[1.2] text-[#D8D4CC] hud-text-shadow">
          {snap.objectiveText}
        </p>

        {/* Fuse Socket Pips (Installed / Carried / Empty) */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <div
            className="flex flex-wrap items-center gap-1"
            aria-label={`Предохранители: установлено ${snap.fusesInstalled}, при себе ${snap.fusesCarried} из ${snap.fusesTotal}`}
          >
            {Array.from({ length: snap.fusesTotal }).map((_, i) => {
              const isInstalled = i < snap.fusesInstalled;
              const isCarried = !isInstalled && i < snap.fusesInstalled + snap.fusesCarried;
              const pipClass = snap.fusesTotal > 4 ? 'h-3 w-3.5' : 'h-3.5 w-5';
              return (
                <svg key={i} viewBox="0 0 22 14" className={pipClass} aria-hidden="true">
                  <rect
                    x="1"
                    y="1"
                    width="20"
                    height="12"
                    rx="1"
                    fill={isInstalled ? '#1E6B43' : isCarried ? '#9A6316' : '#121519'}
                    stroke={isInstalled ? '#4ADE80' : isCarried ? '#F5C451' : '#8A8F94'}
                    strokeWidth="1.5"
                  />
                  <line
                    x1="5"
                    y1="7"
                    x2="17"
                    y2="7"
                    stroke={isInstalled ? '#BBF7D0' : isCarried ? '#FEF08A' : '#A6ACB2'}
                    strokeWidth="1.8"
                  />
                </svg>
              );
            })}
          </div>
          <span className="text-[14px] tracking-[0.03em] text-[#CFCBC2] hud-text-shadow">
            {snap.breakerPowered && snap.keycardsAppliedCount >= snap.keycardsTotal
              ? 'ШЛЮЗ ОТКРЫТ'
              : snap.breakerPowered
                ? 'ТОК ПОДАН'
                : `Щиток: ${snap.fusesInstalled}/${snap.fusesTotal}${snap.fusesCarried > 0 ? ` (+${snap.fusesCarried})` : ''}`}
          </span>
        </div>

        {/* Keycards (when chapter requires them) + Physical Door Keys + Vent indicator */}
        {(snap.keycardsTotal > 0 || snap.keysHeldCount > 0 || snap.inVent) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-1 text-[12.5px] tracking-[0.04em]">
            {snap.keycardsTotal > 0 && (
              <span
                data-testid="hud-keycards"
                className={
                  snap.keycardsAppliedCount >= snap.keycardsTotal
                    ? 'text-[#4ADE80] font-bold'
                    : 'text-[#E6C578] font-bold'
                }
              >
                КАРТЫ: {snap.keycardsCount}/{snap.keycardsTotal} · СЧИТЫВАТЕЛЬ: {snap.keycardsAppliedCount}/{snap.keycardsTotal}
              </span>
            )}
            {snap.keysHeldCount > 0 && (
              <span className="text-[#E5E2DC]">
                КЛЮЧИ: {snap.keysHeldCount}
              </span>
            )}
            {snap.inVent && (
              <span className="border border-[#67A9B8]/55 bg-[#0E242B]/65 px-1.5 py-0.5 text-[11px] font-bold text-[#9CE2F0]">
                ВЕНТИЛЯЦИЯ
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top-Right Compact Octagonal Iron Utility Buttons (Flashlight [F], Mute [V], Map [Tab], Pause [Esc]) */}
      <div className="fixed top-4 right-4 flex items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFlashlight();
          }}
          aria-label={snap.flashlightOn ? 'Выключить фонарь (F)' : 'Включить фонарь (F)'}
          title="Фонарь [F / ПКМ]"
          className={`flex h-[52px] w-[52px] items-center justify-center cursor-pointer ${
            snap.flashlightOn
              ? 'k4-hud-btn-active text-[#F4EFE4]'
              : 'k4-hud-btn text-[#9E9B95] hover:text-[#F5F2EB]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <path d="M9 18h6M10 22h4M12 2v2M4.9 4.9l1.4 1.4M19.1 4.9l-1.4 1.4M8 14a4 4 0 118 0c0 1.4-.7 2.4-1.5 3.2-.3.3-.5.5-.5.8h-4c0-.3-.2-.5-.5-.8C8.7 16.4 8 15.4 8 14z" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={snap.muted ? 'Включить звук (N)' : 'Выключить звук (N)'}
          title="Звук [N]"
          className={`flex h-[52px] w-[52px] items-center justify-center cursor-pointer ${
            snap.muted
              ? 'k4-hud-btn-active text-[#FCA5A5]'
              : 'k4-hud-btn text-[#E2DFD7] hover:text-[#FFFFFF]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <path d="M11 5L6 9H3v6h3l5 4V5z" />
            {snap.muted ? (
              <path d="M22 9l-6 6M16 9l6 6" />
            ) : (
              <path d="M15.5 8.5a5 5 0 010 7" />
            )}
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMap();
          }}
          aria-label="Схема бункера (Tab)"
          title="Схема [Tab]"
          className="k4-hud-btn flex h-[52px] w-[52px] items-center justify-center text-[#E2DFD7] hover:text-[#FFFFFF] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          aria-label="Пауза (Esc)"
          title="Пауза [Esc]"
          className="k4-hud-btn-active flex h-[52px] w-[52px] items-center justify-center text-[#F4EFE4] hover:text-[#FFFFFF] cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.1" aria-hidden="true">
            <path d="M8 5v14M16 5v14" />
          </svg>
        </button>
      </div>

      {/* Non-Intrusive Right-Docked Cut-Out Tutorial Curtain (toggles smoothly via [V]) */}
      {!snap.isCoop &&
        snap.tutorial.enabled &&
        !snap.tutorial.dismissed &&
        snap.tutorial.currentStep && (
          <>
            <aside
              data-testid="tutorial-card"
              data-hidden={snap.tutorial.hidden ? 'true' : 'false'}
              aria-hidden={snap.tutorial.hidden}
              className={`k4-hud-tutorial fixed top-[74px] right-4 w-[320px] min-h-[134px] px-[22px] pt-[14px] pb-[18px] font-hud transition-[transform,opacity] duration-300 ease-out will-change-transform ${
                snap.tutorial.hidden
                  ? 'translate-x-[calc(100%+2rem)] opacity-0 pointer-events-none'
                  : 'translate-x-0 opacity-100 pointer-events-auto'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-bold uppercase tracking-[0.06em] text-[#E6DFD2] hud-text-shadow">
                  ОБУЧЕНИЕ • {snap.tutorial.completedCount}/{snap.tutorial.totalCount}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="border border-white/20 bg-black/40 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold tracking-wider text-[#CFCBC2]">
                    Скрыть [V]
                  </span>
                  <span
                    className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-[#E83A3A] text-[11px] font-bold leading-none text-[#E83A3A]"
                    aria-hidden="true"
                  >
                    !
                  </span>
                  {onDismissTutorial && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onDismissTutorial();
                      }}
                      aria-label="Скрыть подсказки обучения"
                      title="Закрыть обучение навсегда"
                      className="px-1 text-sm leading-none text-[#9E9A92] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-1 text-[16px] font-bold leading-tight text-[#F6F3EC] hud-text-shadow">
                {snap.tutorial.currentStep.label}
              </div>
              <p className="mt-1 text-[13.5px] leading-[1.22] text-[#C8C4BC] hud-text-shadow">
                {snap.tutorial.currentStep.hint}
              </p>

              {/* Compact progress bar across all onboarding steps */}
              <div className="mt-2 flex items-center gap-1" aria-hidden="true">
                {snap.tutorial.steps.map((st) => (
                  <div
                    key={st.id}
                    className={`h-[3px] flex-1 ${
                      st.done
                        ? 'bg-[#4ADE80]'
                        : st.id === snap.tutorial.currentStep?.id
                          ? 'bg-[#E83A3A]'
                          : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </aside>

            {/* Subtle edge indicator when tutorial curtain is tucked away */}
            <div
              data-testid="tutorial-hidden-tab"
              className={`k4-frame-sm fixed top-[80px] right-4 px-2.5 py-1 font-mono-tabular text-[11px] tracking-wider text-[#CFCBC2] transition-[transform,opacity] duration-300 ease-out pointer-events-none ${
                snap.tutorial.hidden
                  ? 'translate-x-0 opacity-90'
                  : 'translate-x-8 opacity-0'
              }`}
            >
              Подсказка [V]
            </div>
          </>
        )}

      {/* Transient Top-Center Pointed Forged-Iron Status Ribbon with Crimson Chevron */}
      {snap.statusMessage && (
        <div className="k4-hud-banner fixed top-4 left-1/2 -translate-x-1/2 min-w-[380px] max-w-[490px] h-[68px] px-11 pt-[6px] pb-[15px] flex items-center justify-center text-center font-hud text-[15.5px] tracking-[0.03em] text-[#EFECE6] hud-text-shadow">
          <span className="truncate">{snap.statusMessage}</span>
        </div>
      )}

      {/* Center Minimal Reticle + Contextual [E] Prompt / Timed Fuse Installation Bar */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <div
          className={`transition-transform duration-150 ${
            snap.interactTarget || snap.isInstallingFuse
              ? 'h-2.5 w-2.5 rotate-45 border border-[#E83A3A] bg-[#E83A3A]/30 scale-110'
              : 'h-1 w-1 bg-[#E5E2DC]/80'
          }`}
        />

        {snap.isInstallingFuse ? (
          <div className="k4-frame-danger mt-4 w-72 px-4 py-3 text-center font-hud">
            <div className="flex items-center justify-between gap-2 text-[14px]">
              <span className="font-bold tracking-wider text-[#F5C451]">
                УСТАНОВКА ПРЕДОХРАНИТЕЛЯ
              </span>
              <span className="text-[#E5E2DC] font-bold">
                {snap.fuseInstallElapsed.toFixed(1)} / {snap.fuseInstallDuration.toFixed(1)} с
              </span>
            </div>
            <div className="k4-bar-track mt-2 h-2 w-full overflow-hidden">
              <div
                className="h-full bg-[#D4A43E] transition-[width] duration-75"
                style={{ width: `${Math.round(snap.fuseInstallProgress * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[12px] text-[#B8B4AC]">
              Удерживайте [E] · Отпустите для отмены
            </div>
          </div>
        ) : (
          snap.interactTarget && (
            <div className="k4-frame mt-4 px-3.5 py-2 text-center font-hud">
              <div className="flex items-center justify-center gap-2 text-[15px] font-bold text-[#F5F2EB] whitespace-nowrap">
                <span className="border border-[#E83A3A]/70 bg-black/55 px-1.5 py-0.5 text-[13px] font-bold text-[#F5E6C8]">
                  {snap.interactTarget.holdAction ? 'УДЕРЖ. E' : 'E'}
                </span>
                <span>{snap.interactTarget.prompt}</span>
              </div>
              {snap.interactTarget.sublabel && (
                <div className="mt-0.5 text-[13px] text-[#B8B4AC] whitespace-nowrap">
                  {snap.interactTarget.sublabel}
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* Subtle Post-Night Physical Injury Indicators above bottom-left status panel */}
      {(snap.handInjured || snap.eyeInjured || snap.legInjured) && (
        <div
          data-testid="hud-injuries"
          className="fixed bottom-[194px] left-4 flex flex-wrap items-center gap-1.5 font-mono-tabular text-[10.5px] tracking-wider"
        >
          {snap.handInjured && (
            <span
              data-testid="injury-badge-hand"
              title="Травма руки после 1-й ночи: максимум 4 слота инвентаря"
              className="border border-[#B91C1C]/65 bg-[#1B0B0C]/85 px-2 py-0.5 text-[#E8C5B8] hud-text-shadow"
            >
              РУКА · 4 СЛОТА
            </span>
          )}
          {snap.eyeInjured && (
            <span
              data-testid="injury-badge-eye"
              title="Повреждение правого глаза после 2-й ночи: частичное замутнение зрения"
              className="border border-[#B91C1C]/65 bg-[#1B0B0C]/85 px-2 py-0.5 text-[#E8C5B8] hud-text-shadow"
            >
              ГЛАЗ · ПЕЛЕНА
            </span>
          )}
          {snap.legInjured && (
            <span
              data-testid="injury-badge-leg"
              title="Травма ноги после 3-й ночи: ускоренный расход и медленное восстановление сил"
              className="border border-[#B91C1C]/65 bg-[#1B0B0C]/85 px-2 py-0.5 text-[#E8C5B8] hud-text-shadow"
            >
              НОГА · УСТАЛОСТЬ
            </span>
          )}
        </div>
      )}

      {/* Bottom-Left Verbatim Cut-Out Live Survival Panel (Flashlight, Stamina, Acoustics with preserved 3 left silver icons) */}
      <div className="k4-hud-status fixed bottom-4 left-4 w-[340px] h-[172px] pl-[66px] pr-[24px] pt-[23px] pb-[20px] flex flex-col justify-between font-hud">
        {/* Row 1: Flashlight / Battery (aligned with cut-out flashlight icon) */}
        <div className="min-w-0">
          <div className="mb-[5px] flex items-baseline justify-between gap-1.5 leading-none">
            <span
              className={`truncate text-[13.5px] font-bold uppercase tracking-[0.03em] hud-text-shadow ${
                batteryWarning ? 'text-[#F87171]' : 'text-[#E0DDD6]'
              }`}
            >
              ФОНАРЬ (F/ПКМ) - {snap.isCranking ? 'ДИНАМО' : snap.flashlightOn ? 'ВКЛ' : 'ВЫКЛ'}
            </span>
            <span
              className={`shrink-0 text-[15px] font-bold hud-text-shadow ${
                batteryWarning ? 'text-[#EF4444]' : 'text-[#F0EDE6]'
              }`}
            >
              {snap.battery}%
              {snap.spareBatteries > 0 && (
                <span className="ml-1 text-[12px] text-[#E6C578]">+{snap.spareBatteries}</span>
              )}
            </span>
          </div>
          <div className="k4-bar-track h-[7px] w-full overflow-hidden">
            <div
              ref={domRefs.batteryBarRef}
              className="h-full origin-left"
              style={{
                transform: `scaleX(${snap.battery / 100})`,
                backgroundColor: batteryWarning ? '#DC2626' : '#B5AA91',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.32), inset 0 -1px 0 rgba(0,0,0,0.45)',
              }}
            />
          </div>
        </div>

        {/* Row 2: Stamina (aligned with cut-out runner icon) */}
        <div className="min-w-0">
          <div className="mb-[5px] flex items-baseline justify-between gap-1.5 leading-none">
            <span className="truncate text-[13.5px] font-bold uppercase tracking-[0.03em] text-[#E0DDD6] hud-text-shadow">
              СИЛЫ (SHIFT)
              {snap.energyBoostSec > 0 ? (
                <span className="ml-1.5 text-[#45D6A8]">+ЭНЕРГ. {snap.energyBoostSec}с</span>
              ) : snap.isHiding ? (
                <span className="ml-1.5 text-[#9CC4AE]">· ШКАФ</span>
              ) : snap.inVent ? (
                <span className="ml-1.5 text-[#9CE2F0]">· ВЕНТ.</span>
              ) : snap.isCrouching ? (
                <span className="ml-1.5 text-[#C8C4BC]">· ПРИСЕД</span>
              ) : null}
            </span>
            <span className="shrink-0 text-[15px] font-bold text-[#F0EDE6] hud-text-shadow">
              {snap.stamina}%
            </span>
          </div>
          <div className="k4-bar-track h-[7px] w-full overflow-hidden">
            <div
              ref={domRefs.staminaBarRef}
              className="h-full origin-left"
              style={{
                transform: `scaleX(${snap.stamina / 100})`,
                backgroundColor: snap.energyBoostSec > 0 ? '#45D6A8' : '#8E979C',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.45)',
              }}
            />
          </div>
        </div>

        {/* Row 3: Acoustics + Stealth visibility feedback (aligned with cut-out waveform icon) */}
        <div className="min-w-0">
          <div className="mb-[5px] flex items-baseline justify-between gap-1.5 leading-none">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="shrink-0 text-[13.5px] font-bold uppercase tracking-[0.03em] text-[#E0DDD6] hud-text-shadow">
                АКУСТИКА
              </span>
              <span
                data-testid="hud-stealth-meter"
                className={`truncate text-[11.5px] uppercase tracking-[0.03em] ${
                  snap.stealthLabel === 'НА СВЕТУ'
                    ? 'text-[#F59E0B]'
                    : snap.stealthLabel === 'ЗАМЕТЕН'
                      ? 'text-[#D4A43E]'
                      : snap.stealthLabel === 'В ТЕНИ'
                        ? 'text-[#95AEA0]'
                        : 'text-[#62C584]'
                }`}
              >
                · {snap.stealthLabel}
              </span>
            </div>
            <span
              className={`shrink-0 text-[14px] font-bold uppercase tracking-[0.04em] hud-text-shadow ${noiseColorClass}`}
            >
              {snap.noiseLabel}
            </span>
          </div>
          <div className="k4-bar-track h-[7px] w-full overflow-hidden">
            <div
              ref={domRefs.noiseBarRef}
              className="h-full origin-left"
              style={{
                transform: `scaleX(${Math.max(0.04, snap.noiseLevel)})`,
                backgroundColor:
                  snap.noiseLabel === 'ГРОМКО'
                    ? '#DC2626'
                    : snap.noiseLabel === 'ШАГИ'
                      ? '#D4A43E'
                      : '#758288',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.24), inset 0 -1px 0 rgba(0,0,0,0.45)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom-Center Compact 5-Slot Distressed-Iron Inventory Hotbar (Slot 1 = Flashlight) */}
      {!snap.isHiding &&
        !(snap.inVent && snap.ventDangerRatio > 0.04) &&
        !(snap.isCoop && (!snap.localAlive || snap.localEscaped)) && (() => {
          const selectedItem = snap.inventory[snap.selectedSlot] ?? null;
          const isFlashlightSlot = selectedItem?.kind === 'flashlight';
          const canDrop = Boolean(selectedItem && selectedItem.kind !== 'flashlight' && selectedItem.kind !== 'tape');
          return (
            <div
              data-testid="inventory-hotbar"
              className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-auto font-hud"
            >
              {selectedItem && (
                <div className="k4-frame-sm flex items-center gap-2 px-2.5 py-0.5 text-[12.5px] text-[#E5E2DC]">
                  <span className="font-bold text-[#F0E2C4]">{selectedItem.label}</span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onUseInventorySlot?.(snap.selectedSlot);
                    }}
                    className="border border-[#E83A3A]/55 bg-black/45 px-1.5 py-0.5 text-[11.5px] text-[#F4E6C8] hover:border-[#EF4444] hover:bg-[#3A1214]/70 cursor-pointer"
                  >
                    {isFlashlightSlot
                      ? `[F / Q] ${snap.flashlightOn ? 'Выкл.' : 'Вкл.'}`
                      : `[Q] ${selectedItem.kind === 'bottle' ? 'Бросить' : 'Использ.'}`}
                  </button>
                  {canDrop && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onDropInventorySlot?.(snap.selectedSlot);
                      }}
                      className="border border-white/20 bg-black/45 px-1.5 py-0.5 text-[11.5px] text-[#B8B4AC] hover:border-[#EF4444]/65 hover:text-[#FCA5A5] cursor-pointer"
                    >
                      [G] Выбросить
                    </button>
                  )}
                </div>
              )}

              <div className="k4-frame-sm flex items-center gap-1 p-1">
                {snap.inventory.map((item, idx) => {
                  const isSel = idx === snap.selectedSlot;
                  const slotLocked = idx >= snap.effectiveMaxInventorySlots && !item;
                  return (
                    <button
                      key={idx}
                      type="button"
                      tabIndex={-1}
                      disabled={slotLocked}
                      data-testid={`inv-slot-${idx + 1}`}
                      data-locked={slotLocked ? 'true' : 'false'}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (!slotLocked) onSelectInventorySlot?.(idx);
                      }}
                      aria-label={
                        slotLocked
                          ? `Слот ${idx + 1} заблокирован из-за травмы руки`
                          : item
                            ? `${item.label}, слот ${idx + 1}`
                            : `Пустой слот ${idx + 1}`
                      }
                      title={
                        slotLocked
                          ? 'Слот заблокирован: травма руки (максимум 4 слота)'
                          : item
                            ? item.kind === 'flashlight'
                              ? `${item.label} ([F/ПКМ] вкл/выкл · [R] вставить батарейку)`
                              : `${item.label} ([Q] использовать)`
                            : `Пустой слот [${idx + 1}]`
                      }
                      className={`relative flex h-12 w-14 flex-col items-center justify-center overflow-hidden rounded-[2px] border transition-colors ${
                        slotLocked
                          ? 'border-[#8B2323]/65 bg-[#1B1212]/80 opacity-85 cursor-not-allowed'
                          : isSel
                            ? 'border-[#E83A3A]/85 bg-[#7A1818]/28 shadow-[inset_0_-2px_6px_rgba(220,38,38,0.35)] cursor-pointer'
                            : 'border-white/15 bg-black/30 hover:border-white/35 hover:bg-white/[0.06] cursor-pointer'
                      }`}
                    >
                      <span className="absolute left-1 top-0.5 text-[10px] font-bold text-[#9A968E]">
                        {idx + 1}
                      </span>
                      {slotLocked ? (
                        <>
                          <div
                            className="pointer-events-none absolute inset-0 opacity-60"
                            style={{
                              backgroundImage:
                                'repeating-linear-gradient(-35deg, rgba(226,216,196,0.22) 0px, rgba(226,216,196,0.22) 5px, rgba(138,28,28,0.28) 5px, rgba(138,28,28,0.28) 9px)',
                            }}
                            aria-hidden="true"
                          />
                          <svg
                            viewBox="0 0 24 24"
                            className="relative z-10 h-4 w-4 fill-none stroke-[#DFCBB4]"
                            strokeWidth="2"
                            aria-hidden="true"
                          >
                            <rect x="6" y="11" width="12" height="9" rx="1.5" />
                            <path d="M9 11V8a3 3 0 016 0v3" />
                          </svg>
                          <span className="relative z-10 mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#DFCBB4]">
                            ПОВЯЗКА
                          </span>
                        </>
                      ) : item ? (
                        <>
                          <InventoryIcon kind={item.kind} />
                          <span className="mt-0.5 max-w-[50px] truncate text-[10.5px] leading-none text-[#E5E2DC]">
                            {item.shortLabel}
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] text-[#565B61]">—</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

      {/* Bottom-Right Pointed Forged-Iron Controls Ribbon (only when PointerLock is not active) */}
      {!snap.pointerLocked && (
        <div className="fixed bottom-4 right-4 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRequestPointerLock();
            }}
            className="k4-hud-controls h-[46px] px-7 flex items-center justify-center gap-1.5 font-hud text-[13.5px] tracking-[0.02em] text-[#E2DFD7] whitespace-nowrap cursor-pointer hud-text-shadow"
          >
            <span>Кликните для захвата мыши</span>
            <span className="font-bold text-[#E83A3A]" aria-hidden="true">/</span>
            <span>C: присед</span>
            <span className="font-bold text-[#E83A3A]" aria-hidden="true">/</span>
            <span>{peekLabel}: наклон</span>
            <span className="font-bold text-[#E83A3A]" aria-hidden="true">/</span>
            <span>R: батарейка</span>
            <span className="font-bold text-[#E83A3A]" aria-hidden="true">/</span>
            <span className="text-[#E83A3A]" aria-hidden="true">◄►</span>
            <span>поворот</span>
          </button>
        </div>
      )}
      </>)}
    </div>
  );
};
