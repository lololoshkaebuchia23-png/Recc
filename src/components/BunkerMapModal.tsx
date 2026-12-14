import React, { useState } from 'react';
import {
  BREAKER_PANEL_POS,
  MAP_HEIGHT,
  MAP_ROWS,
  MAP_WIDTH,
  SECTORS,
  STAIRWELLS,
  TILE_SIZE,
  createInitialLockers,
  gridKey,
  gridKey3D,
  projectWorldToMapSvg,
} from '../game/bunkerMap';
import { FLOOR_COUNT, GameSnapshot } from '../game/types';
import blueprintScanImg from '../assets/images/bunker_blueprint_scan_1796814225692.jpg';

interface BunkerMapModalProps {
  snap: GameSnapshot;
  onClose: () => void;
}

const LOCKERS = createInitialLockers();

export const BunkerMapModal: React.FC<BunkerMapModalProps> = ({ snap, onClose }) => {
  const [selectedFloor, setSelectedFloor] = useState<number>(snap.floor);
  const explored = new Set(snap.exploredKeys);
  const cell = 22;
  const svgW = MAP_WIDTH * cell;
  const svgH = MAP_HEIGHT * cell;

  const isTileKnown = (gx: number, gz: number) =>
    explored.has(gridKey3D(selectedFloor, gx, gz)) ||
    (selectedFloor === 0 && explored.has(gridKey(gx, gz)));

  // Exact continuous world -> SVG projection for player position & facing cone (yaw = 0 -> North / -Y)
  const dirX = -Math.sin(snap.playerYaw);
  const dirY = -Math.cos(snap.playerYaw);
  const { px, py } = projectWorldToMapSvg(snap.playerX, snap.playerZ, TILE_SIZE, cell);
  const fovHalf = 0.44;
  const coneLen = 20;
  const coneLeftX = px + (-Math.sin(snap.playerYaw + fovHalf)) * coneLen;
  const coneLeftY = py + (-Math.cos(snap.playerYaw + fovHalf)) * coneLen;
  const coneRightX = px + (-Math.sin(snap.playerYaw - fovHalf)) * coneLen;
  const coneRightY = py + (-Math.cos(snap.playerYaw - fovHalf)) * coneLen;

  const floorLockers = LOCKERS.filter((l) => l.floor === selectedFloor);

  // Stairwells accessible on selectedFloor
  const floorStairMarkers: { gx: number; gz: number; dir: 'up' | 'down'; key: string }[] = [];
  for (const st of STAIRWELLS) {
    if (st.bottomFloor === selectedFloor) {
      floorStairMarkers.push({ gx: st.gx, gz: st.rampStartGz, dir: 'up', key: `${st.id}_up` });
    }
    if (st.topFloor === selectedFloor) {
      floorStairMarkers.push({ gx: st.gx, gz: st.rampEndGz, dir: 'down', key: `${st.id}_dn` });
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06080A]/68 p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Тактическая схема Корпуса-4"
      data-testid="bunker-map-modal"
    >
      <div className="k4-frame-amber w-full max-w-3xl p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#7CD4EA]/25 pb-3">
          <div>
            <div className="font-mono-tabular text-[10px] tracking-[0.22em] text-[#7CD4EA]">
              ЧЕРТЁЖ № К4-019 · СОВЕТСКАЯ СХЕМА 1989 · М 1:100
            </div>
            <h2 className="mt-0.5 font-display text-xl tracking-wider text-[#E6F4F9]">
              СХЕМА ОБЪЕКТА «КОРПУС-4» · ЭТАЖ {selectedFloor + 1}
            </h2>
            <p className="mt-0.5 text-xs font-mono-tabular text-[#97C4D6]">
              Вы: Этаж {snap.floor + 1} ({snap.currentSector}) · Предохранители: {snap.fusesInstalled}/{snap.fusesTotal} · Карты: {snap.keycardsCount}/{snap.keycardsTotal}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* 3-Floor Switcher */}
            <div className="flex border border-[#7CD4EA]/30 bg-[#071726] p-0.5" role="tablist" aria-label="Выбор этажа">
              {Array.from({ length: FLOOR_COUNT }).map((_, f) => {
                const active = selectedFloor === f;
                const isHere = snap.floor === f;
                return (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedFloor(f)}
                    className={`px-2.5 py-1 font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#7CD4EA] text-[#071522]'
                        : 'text-[#9BC7D8] hover:text-[#E8F6FA]'
                    }`}
                  >
                    Эт. {f + 1}{isHere ? ' ●' : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="k4-btn-secondary px-3.5 py-1.5 text-xs font-medium text-[#E5E2DC] cursor-pointer whitespace-nowrap shrink-0"
            >
              Закрыть [Tab]
            </button>
          </div>
        </div>

        {/* Authentic 1989 Prussian Blueprint SVG */}
        <div className="flex justify-center overflow-hidden border border-[#7CD4EA]/35 bg-[#081B2C] p-3 shadow-[inset_0_0_28px_rgba(3,10,18,0.9)]">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full max-w-[640px] h-auto"
            role="img"
            aria-label={`Чертёж этажа ${selectedFloor + 1}`}
          >
            <defs>
              {/* Fine Soviet architectural millimeter grid */}
              <pattern id="bpGrid" width={cell} height={cell} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${cell} 0 L 0 0 0 ${cell}`}
                  fill="none"
                  stroke="#3680A6"
                  strokeWidth="0.45"
                  strokeOpacity="0.34"
                />
              </pattern>
              {/* Diagonal drafting hatching for explored concrete structural walls */}
              <pattern id="bpWallHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <rect width="6" height="6" fill="#0B2236" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#53A8C9" strokeWidth="1" strokeOpacity="0.42" />
              </pattern>
            </defs>

            {/* Blueprint paper backing + generated archival blueprint texture + drafting grid */}
            <rect x="0" y="0" width={svgW} height={svgH} fill="#081C2E" />
            <image
              href={blueprintScanImg}
              x="0"
              y="0"
              width={svgW}
              height={svgH}
              preserveAspectRatio="xMidYMid slice"
              opacity="0.34"
            />
            <rect x="0" y="0" width={svgW} height={svgH} fill="url(#bpGrid)" />

            {Array.from({ length: MAP_HEIGHT }).map((_, gz) =>
              Array.from({ length: MAP_WIDTH }).map((__, gx) => {
                const ch = MAP_ROWS[gz][gx];
                const isKnown = isTileKnown(gx, gz);
                if (ch === '#') {
                  return (
                    <rect
                      key={`${gx}-${gz}`}
                      x={gx * cell}
                      y={gz * cell}
                      width={cell}
                      height={cell}
                      fill={isKnown ? 'url(#bpWallHatch)' : '#05111D'}
                      fillOpacity={isKnown ? 0.92 : 0.72}
                      stroke={isKnown ? '#5AB5D6' : '#102B40'}
                      strokeWidth={isKnown ? '0.9' : '0.45'}
                    />
                  );
                }
                if (ch === 'X' && selectedFloor === 0) {
                  const ready = snap.breakerPowered && snap.keycardsCount >= snap.keycardsTotal;
                  return (
                    <g key={`${gx}-${gz}`}>
                      <rect
                        x={gx * cell + 1}
                        y={gz * cell + 1}
                        width={cell - 2}
                        height={cell - 2}
                        fill={ready ? '#134E3A' : '#64171D'}
                        stroke={ready ? '#4ADE80' : '#F87171'}
                        strokeWidth="1.6"
                      />
                      <text
                        x={(gx + 0.5) * cell}
                        y={(gz + 0.5) * cell + 3.5}
                        textAnchor="middle"
                        fill="#F5F9FC"
                        fontSize="9.5"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="700"
                      >
                        Ш
                      </text>
                    </g>
                  );
                }
                if (ch === 'V') {
                  return (
                    <g key={`${gx}-${gz}`}>
                      <rect
                        x={gx * cell + 1}
                        y={gz * cell + 1}
                        width={cell - 2}
                        height={cell - 2}
                        fill={isKnown ? '#113A52' : '#081D2C'}
                        stroke={isKnown ? '#7FE0F5' : '#1B4963'}
                        strokeWidth="1"
                        strokeDasharray="2.5 1.5"
                      />
                      <text
                        x={(gx + 0.5) * cell}
                        y={(gz + 0.5) * cell + 3}
                        textAnchor="middle"
                        fill={isKnown ? '#B4F0FC' : '#326A85'}
                        fontSize="8"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="700"
                      >
                        В
                      </text>
                    </g>
                  );
                }
                const fill = isKnown
                  ? ch === 'D'
                    ? '#234963'
                    : ch === 'A'
                      ? '#173A54'
                      : '#123149'
                  : '#061522';
                return (
                  <rect
                    key={`${gx}-${gz}`}
                    x={gx * cell + 0.5}
                    y={gz * cell + 0.5}
                    width={cell - 1}
                    height={cell - 1}
                    fill={fill}
                    fillOpacity={isKnown ? 0.84 : 0.68}
                    stroke={isKnown ? '#4DA4C7' : '#112B3F'}
                    strokeOpacity={isKnown ? 0.68 : 0.45}
                    strokeWidth="0.7"
                  />
                );
              })
            )}

            {/* Stairwells Up/Down Markers */}
            {floorStairMarkers.map((st) => (
              <g key={st.key}>
                <rect
                  x={st.gx * cell + 1.5}
                  y={st.gz * cell + 1.5}
                  width={cell - 3}
                  height={cell - 3}
                  fill="#1C2E3D"
                  stroke="#F5C451"
                  strokeWidth="1.2"
                />
                <text
                  x={(st.gx + 0.5) * cell}
                  y={(st.gz + 0.5) * cell + 3.5}
                  textAnchor="middle"
                  fill="#F5C451"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="700"
                >
                  {st.dir === 'up' ? '▲' : '▼'}
                </text>
              </g>
            ))}

            {/* Discovered Lockers on Selected Floor */}
            {floorLockers.map((l) =>
              isTileKnown(l.gx, l.gz) ? (
                <rect
                  key={l.id}
                  x={(l.gx + 0.25) * cell}
                  y={(l.gz + 0.25) * cell}
                  width={cell * 0.5}
                  height={cell * 0.5}
                  fill="none"
                  stroke="#9BE2D2"
                  strokeWidth="1.4"
                />
              ) : null
            )}

            {/* Main Breaker Panel Marker (Floor 1 only) */}
            {selectedFloor === 0 && (
              <g>
                <rect
                  x={BREAKER_PANEL_POS.gx * cell + 2}
                  y={BREAKER_PANEL_POS.gz * cell + 2}
                  width={cell - 4}
                  height={cell - 4}
                  fill="#6E4511"
                  stroke="#F5C451"
                  strokeWidth="1.5"
                />
                <text
                  x={(BREAKER_PANEL_POS.gx + 0.5) * cell}
                  y={(BREAKER_PANEL_POS.gz + 0.5) * cell + 3.5}
                  textAnchor="middle"
                  fill="#FFF9EB"
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="700"
                >
                  Щ
                </text>
              </g>
            )}

            {/* Sector Blueprint Stencil Labels */}
            {SECTORS.map((sec) => (
              <text
                key={sec.id}
                x={sec.labelGx * cell}
                y={sec.labelGz * cell}
                textAnchor="middle"
                fill="#D6F1FA"
                fillOpacity="0.82"
                fontSize="7.5"
                fontFamily="Oswald, sans-serif"
                letterSpacing="0.8"
              >
                {sec.name}
              </text>
            ))}

            {/* Compass Markers & Blueprint Frame Border */}
            <rect
              x="1"
              y="1"
              width={svgW - 2}
              height={svgH - 2}
              fill="none"
              stroke="#7CD4EA"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            <text x={svgW - 12} y={16} textAnchor="end" fill="#8BE0F5" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="700">
              С ▲
            </text>
            <text x={svgW - 12} y={svgH - 8} textAnchor="end" fill="#5D9CB5" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              Ю ▼
            </text>

            {/* Co-op Teammate Continuous Markers (filtered to selectedFloor) */}
            {snap.isCoop &&
              snap.coopPlayers
                .filter((p) => p.id !== snap.localPlayerId && p.alive && !p.escaped && p.floor === selectedFloor)
                .map((p) => {
                  const pos = projectWorldToMapSvg(p.x, p.z, TILE_SIZE, cell);
                  return (
                    <g key={p.id}>
                      <circle
                        cx={pos.px}
                        cy={pos.py}
                        r="5"
                        fill={p.color}
                        stroke="#061420"
                        strokeWidth="1.5"
                      />
                      <text
                        x={pos.px}
                        y={pos.py - 8}
                        textAnchor="middle"
                        fill={p.color}
                        fontSize="8"
                        fontFamily="IBM Plex Mono, monospace"
                        fontWeight="700"
                      >
                        {p.name.slice(0, 8)}
                      </text>
                    </g>
                  );
                })}

            {/* Continuous Player Facing Cone & Marker (only on player's active floor; NEVER shows monster) */}
            {selectedFloor === snap.floor && (
              <g data-testid="map-player-marker">
                <polygon
                  points={`${px},${py} ${coneLeftX},${coneLeftY} ${coneRightX},${coneRightY}`}
                  fill="#F5C451"
                  fillOpacity="0.24"
                />
                <line
                  x1={px}
                  y1={py}
                  x2={px + dirX * 15}
                  y2={py + dirY * 15}
                  stroke="#F5C451"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx={px} cy={py} r="5.2" fill="#F5C451" stroke="#061420" strokeWidth="1.6" />
              </g>
            )}
          </svg>
        </div>

        {/* Clean Unboxed Blueprint Legend */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular text-[#8DBCD0]">
          <span>● Вы · ▲/▼ Лестницы · В Вентиляция · Щ Щиток · Ш Шлюз · □ Шкаф</span>
          <span>КОРПУС-4 · 3 ЯРУСА</span>
        </div>
      </div>
    </div>
  );
};
