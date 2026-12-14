import React, { useEffect, useRef, useState } from 'react';
import vhsAcousticChamberImg from '../assets/images/vhs_acoustic_chamber_1796822760164.jpg';
import vhsArchiveSafeImg from '../assets/images/vhs_archive_safe_1796822761459.jpg';
import vhsLockdownImg from '../assets/images/vhs_cam_bulkhead_1796547720411.jpg';
import vhsCorridorImg from '../assets/images/vhs_cam_corridor_1796547703016.jpg';
import vhsEntityFaceImg from '../assets/images/vhs_cam_entity_1796547703502.jpg';
import vhsLabImg from '../assets/images/vhs_cam_lab_1796547710772.jpg';
import vhsMedbayImg from '../assets/images/vhs_cam_medbay_1796547712952.jpg';
import vhsReactorImg from '../assets/images/vhs_cam_reactor_1796547709683.jpg';
import vhsCollectorFloodImg from '../assets/images/vhs_collector_flood_1796822762844.jpg';
import vhsCorridorSilhouetteImg from '../assets/images/vhs_corridor_silhouette_1796514294953.jpg';
import vhsDispatchConsoleImg from '../assets/images/vhs_dispatch_console_1796822760368.jpg';
import vhsEntityHoodImg from '../assets/images/vhs_entity_face_1796514294104.jpg';
import vhsLabEntityImg from '../assets/images/vhs_lab_entity_1796514294790.jpg';
import vhsLockdownBulkheadImg from '../assets/images/vhs_lockdown_bulkhead_1796514299062.jpg';
import vhsMedbayWreckageImg from '../assets/images/vhs_medbay_wreckage_1796514294466.jpg';
import vhsReactorBreachImg from '../assets/images/vhs_reactor_breach_1796514296061.jpg';
import vhsStairwellDropImg from '../assets/images/vhs_stairwell_drop_1796822761672.jpg';
import vhsVentGrateImg from '../assets/images/vhs_vent_grate_1796822761175.jpg';
import { ChapterId, VhsImageKey, VideoTapeDef, VideoTapeScene } from '../game/types';
import { getVideoTapesForChapter } from '../game/videoTapes';

interface TapePlayerModalProps {
  chapter?: ChapterId;
  activeTape: VideoTapeDef | null;
  collectedTapeIds: string[];
  watchedTapeIds: string[];
  onSelectTape: (tapeId: string) => void;
  onClose: () => void;
}

const VHS_IMAGE_MAP: Record<VhsImageKey, string> = {
  corridor: vhsCorridorImg,
  lab: vhsLabImg,
  medbay: vhsMedbayImg,
  lockdown: vhsLockdownImg,
  entity_face: vhsEntityFaceImg,
  reactor: vhsReactorImg,
  corridor_silhouette: vhsCorridorSilhouetteImg,
  lab_entity: vhsLabEntityImg,
  medbay_wreckage: vhsMedbayWreckageImg,
  lockdown_bulkhead: vhsLockdownBulkheadImg,
  entity_hood: vhsEntityHoodImg,
  reactor_breach: vhsReactorBreachImg,
  dispatch_console: vhsDispatchConsoleImg,
  vent_grate: vhsVentGrateImg,
  acoustic_chamber: vhsAcousticChamberImg,
  stairwell_drop: vhsStairwellDropImg,
  archive_safe: vhsArchiveSafeImg,
  collector_flood: vhsCollectorFloodImg,
};

const CAMERA_CHANNEL_MAP: Record<VhsImageKey, string> = {
  corridor: 'КАМ-01 · СЕВ. КОРИДОР',
  lab: 'КАМ-02 · БИО-ЛАБ',
  medbay: 'КАМ-03 · МЕДБЛОК',
  lockdown: 'КАМ-04 · ГЕРМОШЛЮЗ',
  entity_face: 'КАМ-05 · ОБЪЕКТ-04',
  reactor: 'КАМ-06 · РЕАКТОР',
  corridor_silhouette: 'КАМ-07 · ПЕРЕХОД',
  lab_entity: 'КАМ-08 · ИЗОЛЯТОР',
  medbay_wreckage: 'КАМ-09 · ПРОЦЕДУРНАЯ',
  lockdown_bulkhead: 'КАМ-10 · ЮЖН. ЗАТВОР',
  entity_hood: 'КАМ-11 · ТЕНЕВОЙ ПОСТ',
  reactor_breach: 'КАМ-12 · АВАР. КОНТУР',
  dispatch_console: 'КАМ-13 · ДИСПЕТЧЕРСКАЯ',
  vent_grate: 'КАМ-14 · ВЕНТ. ШАХТА',
  acoustic_chamber: 'КАМ-15 · КАМЕРА 42 ГЦ',
  stairwell_drop: 'КАМ-16 · ЛЕСТН. МАРШ',
  archive_safe: 'КАМ-17 · АРХИВ / СЕЙФ',
  collector_flood: 'КАМ-18 · КОЛЛЕКТОР',
};

function resolveSceneKey(scene: VideoTapeScene): VhsImageKey {
  if (scene.imageKey && VHS_IMAGE_MAP[scene.imageKey]) {
    return scene.imageKey;
  }
  if (scene.visualTag === 'lab') return 'lab';
  if (scene.visualTag === 'lockdown') return 'lockdown';
  if (scene.visualTag === 'anomaly' || scene.visualTag === 'static') return 'entity_face';
  return 'corridor';
}

function parseTimecodeSec(tc: string): number {
  const parts = tc.split(':').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function formatTimecode(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Real-time analog VHS CRT playback renderer over photorealistic 1989 Soviet bunker footage:
 * draws subtle handheld/CCTV pan & breathing zoom, horizontal tape tracking jitter slices,
 * magnetic signal dropout snow streaks, analog grain, and subtle phosphor scanlines.
 */
function TapeVisualScreen({
  scene,
  sceneIdx,
  playing,
}: {
  scene: VideoTapeScene;
  sceneIdx: number;
  playing: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const imageKey = resolveSceneKey(scene);
  const src = VHS_IMAGE_MAP[imageKey];
  const isStaticCut = scene.visualTag === 'static';
  const isAnomaly =
    scene.visualTag === 'anomaly' || imageKey === 'entity_face' || imageKey === 'entity_hood';

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 640;
    const H = 360;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let rafId = 0;
    let lastDraw = 0;
    const startMs = performance.now();

    const drawFrame = (nowMs: number) => {
      if (playing && !reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
      if (playing && nowMs - lastDraw < 42) return;
      lastDraw = nowMs;

      const t = (nowMs - startMs) * 0.001;
      ctx.clearRect(0, 0, W, H);

      // Live analog magnetic tape snow / grain & horizontal white dropout streaks (transparent overlay)
      if (!reducedMotion) {
        const specks = isStaticCut ? 240 : isAnomaly ? 120 : 75;
        for (let i = 0; i < specks; i++) {
          const sx = Math.random() * W;
          const sy = Math.random() * H;
          const lum = Math.random() > 0.4 ? 232 : 35;
          ctx.fillStyle = `rgba(${lum}, ${lum + 6}, ${lum}, ${isStaticCut ? 0.28 : 0.14})`;
          ctx.fillRect(sx, sy, 1 + Math.random() * 2.4, 1);
        }

        const bandY = Math.floor(((t * 68 + sceneIdx * 70) % (H + 36)) - 18);
        ctx.fillStyle = `rgba(218, 240, 232, ${isStaticCut ? 0.18 : 0.07})`;
        ctx.fillRect(0, bandY, W, isStaticCut ? 8 : 3);

        const dropoutChance = isStaticCut ? 0.55 : isAnomaly ? 0.25 : 0.14;
        if (Math.random() < dropoutChance) {
          const ly = Math.random() * H;
          const lw = 38 + Math.random() * 190;
          const lx = Math.random() * (W - lw);
          ctx.fillStyle = 'rgba(232, 244, 238, 0.36)';
          ctx.fillRect(lx, ly, lw, 1.5);
        }
      }

      // Subtle cool Soviet monochrome-green / crimson phosphor tint & CRT scanline raster
      ctx.fillStyle = isAnomaly ? 'rgba(42, 8, 8, 0.10)' : 'rgba(12, 28, 22, 0.10)';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let y = 0; y < H; y += 3) {
        ctx.fillRect(0, y, W, 1);
      }

      // Subtle CRT glass tube vignette
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, H * 0.3, W * 0.5, H * 0.5, W * 0.66);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.78, 'rgba(0, 0, 0, 0.28)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    };

    drawFrame(performance.now());
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [src, playing, sceneIdx, isStaticCut, isAnomaly]);

  const filterCss = isStaticCut
    ? 'contrast(1.26) saturate(0.42) brightness(0.86)'
    : isAnomaly
      ? 'contrast(1.22) saturate(0.74) brightness(0.92)'
      : 'contrast(1.14) saturate(0.76) brightness(0.96)';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#06090B] select-none">
      {/* Crisp photographic VHS footage layer */}
      {!imgFailed && (
        <img
          key={src}
          src={src}
          alt={scene.caption}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={{ filter: filterCss }}
          className={`absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[6000ms] ease-out ${
            playing ? 'scale-[1.07]' : 'scale-[1.02]'
          }`}
        />
      )}

      {/* Transparent animated VHS snow, scanline & vignette overlay */}
      <canvas
        ref={canvasRef}
        data-testid="vhs-crt-canvas"
        className="pointer-events-none relative z-10 h-full w-full object-cover"
      />

      {/* Brief horizontal tracking tear burst on each tape scene cut */}
      <div
        key={`glitch-${src}-${sceneIdx}`}
        className="pointer-events-none absolute inset-0 z-20 vhs-cut-glitch-burst"
        style={{
          background:
            'repeating-linear-gradient(0deg, rgba(220, 238, 230, 0.2) 0px, rgba(220, 238, 230, 0.2) 2px, transparent 2px, transparent 9px)',
        }}
      />

      {/* Subtle curved CRT monitor glass reflection sheen */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{
          background:
            'linear-gradient(125deg, rgba(210, 232, 224, 0.06) 0%, rgba(255, 255, 255, 0) 34%, rgba(0, 0, 0, 0.28) 100%)',
          boxShadow: 'inset 0 0 46px rgba(0, 0, 0, 0.88)',
        }}
      />
    </div>
  );
}

export const TapePlayerModal: React.FC<TapePlayerModalProps> = ({
  chapter = 1,
  activeTape,
  collectedTapeIds,
  watchedTapeIds,
  onSelectTape,
  onClose,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [sceneElapsedSec, setSceneElapsedSec] = useState(0);
  const chapterTapes = getVideoTapesForChapter(chapter);

  useEffect(() => {
    for (const url of Object.values(VHS_IMAGE_MAP)) {
      const preload = new Image();
      preload.src = url;
    }
  }, []);

  useEffect(() => {
    setSceneIdx(0);
    setPlaying(true);
    setSceneElapsedSec(0);
  }, [activeTape?.id]);

  useEffect(() => {
    setSceneElapsedSec(0);
  }, [sceneIdx]);

  useEffect(() => {
    if (!activeTape || !playing) return;
    const interval = window.setInterval(() => {
      setSceneElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTape, playing]);

  useEffect(() => {
    if (!activeTape || !playing) return;
    if (sceneIdx >= activeTape.scenes.length - 1) return;
    const timer = window.setTimeout(() => {
      setSceneIdx((prev) => Math.min(activeTape.scenes.length - 1, prev + 1));
    }, 6200);
    return () => window.clearTimeout(timer);
  }, [activeTape, sceneIdx, playing]);

  const safeSceneIdx = activeTape ? Math.min(sceneIdx, Math.max(0, activeTape.scenes.length - 1)) : 0;
  const currentScene = activeTape ? activeTape.scenes[safeSceneIdx] ?? activeTape.scenes[0] : null;
  const currentCamLabel = currentScene ? CAMERA_CHANNEL_MAP[resolveSceneKey(currentScene)] : 'КАМ-00';
  const liveTimecode = currentScene
    ? formatTimecode(parseTimecodeSec(currentScene.timecode) + sceneElapsedSec)
    : '00:00:00';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Архив ВМ-12"
      data-testid="tape-player-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4"
    >
      <div className="k4-frame-amber w-full max-w-4xl text-[#E6E2D8]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.12] px-5 py-3.5">
          <div className="flex items-center gap-3 font-mono-tabular text-xs uppercase tracking-[0.18em] text-[#9EB2AA]">
            <span className="font-display text-sm font-semibold tracking-[0.16em] text-[#F5C451]">
              АРХИВ ЭЛЕКТРОНИКА ВМ-12 · НОЧЬ {chapter}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#889690]">
              {collectedTapeIds.length}/{chapterTapes.length} КАССЕТ
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="tape-close-btn"
            className="k4-btn-secondary px-3 py-1 font-mono-tabular text-xs uppercase tracking-wider text-[#C6C2B8] cursor-pointer"
          >
            Закрыть [Esc]
          </button>
        </div>

        {/* 2-column player */}
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr]">
          {/* Left rail: cassette shelf */}
          <div className="border-b border-white/[0.08] divide-y divide-white/[0.07] md:border-b-0 md:border-r bg-black/38">
            {chapterTapes.map((tape) => {
              const found = collectedTapeIds.includes(tape.id);
              const watched = watchedTapeIds.includes(tape.id);
              const isSelected = activeTape?.id === tape.id;
              return (
                <button
                  key={tape.id}
                  type="button"
                  disabled={!found}
                  onClick={() => onSelectTape(tape.id)}
                  data-testid={`tape-item-${tape.id}`}
                  className={`flex w-full items-start justify-between gap-2 px-4 py-3.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#17201E] text-[#F5C451] border-l-2 border-l-[#F5C451]'
                      : found
                        ? 'text-[#DCD8CE] hover:bg-white/[0.04] cursor-pointer'
                        : 'text-[#555B59] cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono-tabular text-[10px] tracking-[0.16em] opacity-80">
                      №0{tape.number} · {tape.durationLabel}
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold tracking-wide">
                      {found ? tape.title : tape.sectorHint}
                    </div>
                  </div>
                  <span
                    className={`mt-1 shrink-0 font-mono-tabular text-[11px] font-bold ${
                      watched ? 'text-[#52C985]' : found ? 'text-[#D4A43E]' : 'text-[#4B514F]'
                    }`}
                  >
                    {watched ? '✓' : found ? '●' : '—'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right viewport */}
          <div className="flex flex-col justify-between p-4">
            {activeTape && currentScene ? (
              <>
                <div>
                  <div className="relative overflow-hidden border-2 border-[#2A3330] bg-[#040607] shadow-[inset_0_0_28px_rgba(0,0,0,0.95)]">
                    <div className="aspect-[16/9] w-full">
                      <TapeVisualScreen
                        scene={currentScene}
                        sceneIdx={safeSceneIdx}
                        playing={playing}
                      />
                    </div>

                    {/* Top CRT OSD overlay */}
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-3.5 py-2 font-mono-tabular text-[11px] tracking-widest text-[#9FE3C2]"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0) 100%)',
                      }}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={playing ? 'text-[#EF4444]' : 'text-[#D4A43E]'}>
                          {playing ? '● PLAY ►' : '❚❚ PAUSE'}
                        </span>
                        <span className="text-[#C8D6CE]">{currentCamLabel}</span>
                      </span>
                      <span className="text-[#E2EAE6]">
                        {activeTape.date} · {liveTimecode}
                      </span>
                    </div>

                    {/* Subtitles with measured contrast scrim */}
                    <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/84 to-transparent px-4 pb-3.5 pt-10">
                      {currentScene.speaker && (
                        <div className="mb-1 font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F5C451]">
                          {currentScene.speaker}
                        </div>
                      )}
                      <p className="text-xs md:text-sm leading-relaxed text-[#F2EFE6] hud-text-shadow">
                        {currentScene.caption}
                      </p>
                    </div>
                  </div>

                  {/* Segment scrubber */}
                  <div className="mt-3 flex items-center gap-1.5">
                    {activeTape.scenes.map((sc, idx) => (
                      <button
                        key={sc.timecode}
                        type="button"
                        onClick={() => setSceneIdx(idx)}
                        className={`h-1.5 flex-1 transition-colors cursor-pointer ${
                          idx === safeSceneIdx
                            ? 'bg-[#D4A43E]'
                            : idx < safeSceneIdx
                              ? 'bg-[#4E7A69]'
                              : 'bg-white/12 hover:bg-white/25'
                        }`}
                        title={sc.timecode}
                      />
                    ))}
                  </div>
                </div>

                {/* Transport bar */}
                <div className="mt-3 flex items-center justify-between font-mono-tabular text-xs text-[#9AA6A0]">
                  <span>
                    ФРАГМЕНТ {safeSceneIdx + 1}/{activeTape.scenes.length} · SP VHS
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSceneIdx((i) => Math.max(0, i - 1))}
                      disabled={sceneIdx === 0}
                      className="k4-btn-secondary px-2.5 py-1 transition-colors disabled:opacity-30 cursor-pointer"
                    >
                      ◄ Назад
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlaying((p) => !p)}
                      className="k4-btn-secondary border-[#D4A43E]/55 px-3 py-1 text-[#F5C451] cursor-pointer"
                    >
                      {playing ? 'Пауза' : 'Воспр.'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSceneIdx((i) => Math.min(activeTape.scenes.length - 1, i + 1))
                      }
                      disabled={sceneIdx >= activeTape.scenes.length - 1}
                      className="k4-btn-secondary px-2.5 py-1 transition-colors disabled:opacity-30 cursor-pointer"
                    >
                      Далее ►
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex min-h-[280px] flex-col items-center justify-center px-6 text-center">
                <div className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-[#7D8C86]">
                  Нет загруженных кассет
                </div>
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#9DA6A2]">
                  Соберите видеокассеты в секторах и вставьте их в терминал Диспетчерской.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
