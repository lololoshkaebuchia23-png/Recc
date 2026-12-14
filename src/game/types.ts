export type GamePhase =
  | 'title'
  | 'cutscene'
  | 'playing'
  | 'note'
  | 'notebook'
  | 'map'
  | 'safe'
  | 'tape'
  | 'paused'
  | 'ending'
  | 'gameover';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'nightmare';

export interface DifficultyMetadata {
  id: Difficulty;
  title: string;
  subtitle: string;
  description: string;
  recommended?: boolean;
}

export const DIFFICULTY_METADATA: readonly DifficultyMetadata[] = [
  {
    id: 'easy',
    title: 'ЛЁГКИЙ',
    subtitle: 'Осторожный хищник',
    description: 'Медленнее погоня, ниже дальность слуха и зрения, больше времени на реакцию и поиск.',
  },
  {
    id: 'normal',
    title: 'СРЕДНИЙ',
    subtitle: 'Баланс напряжения',
    description: 'Сбалансированный ИИ Наблюдателя, честный стелс и выверенный темп выживания.',
    recommended: true,
  },
  {
    id: 'hard',
    title: 'ВЫСОКИЙ',
    subtitle: 'Жёсткая охота',
    description: 'Быстрый разгон, острый слух, широкий угол обзора и активные проверки укрытий.',
  },
  {
    id: 'nightmare',
    title: 'КОШМАР',
    subtitle: 'Предельное давление',
    description: 'Молниеносная реакция, долгий поиск по всем ярусам и максимальная напряжённость.',
  },
];

export type GraphicsQualityPreset = 'low' | 'medium' | 'high';

export interface GraphicsQualitySpec {
  id: GraphicsQualityPreset;
  label: string;
  shortLabel: string;
  hint: string;
  renderScale: number;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  dynamicLightsCount: number;
  dustRatio: number;
  postProcessEnabled: boolean;
  puddleReflections: boolean;
  farFloorCulling: boolean;
}

export const GRAPHICS_QUALITY_CONFIG: Record<GraphicsQualityPreset, GraphicsQualitySpec> = {
  low: {
    id: 'low',
    label: 'НИЗКОЕ · Максимум FPS',
    shortLabel: 'НИЗКОЕ',
    hint: 'Пониженное 3D-разрешение, без теней, минимум ламп и частиц, отключена тяжёлая постобработка.',
    renderScale: 0.68,
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    dynamicLightsCount: 3,
    dustRatio: 0.28,
    postProcessEnabled: false,
    puddleReflections: false,
    farFloorCulling: true,
  },
  medium: {
    id: 'medium',
    label: 'СРЕДНЕЕ · Баланс',
    shortLabel: 'СРЕДНЕЕ',
    hint: 'Чёткая картинка со сглаженными тенями 1024px, шейдером хоррора и стабильным FPS.',
    renderScale: 0.88,
    maxPixelRatio: 1.35,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    dynamicLightsCount: 6,
    dustRatio: 0.65,
    postProcessEnabled: true,
    puddleReflections: true,
    farFloorCulling: true,
  },
  high: {
    id: 'high',
    label: 'ВЫСОКОЕ · Максимальная графика',
    shortLabel: 'ВЫСОКОЕ',
    hint: 'Полное разрешение до 2x DPR, тени 2048px, 10 источников света, отражения луж и все этажи.',
    renderScale: 1.0,
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    dynamicLightsCount: 10,
    dustRatio: 1.0,
    postProcessEnabled: true,
    puddleReflections: true,
    farFloorCulling: false,
  },
};

export type ChapterId = 1 | 2 | 3 | 4;

export type OutcomeType = 'none' | 'caught' | 'escaped';

export type EndingKind = 'exit' | 'object4';

export interface EndingSnapshot {
  kind: EndingKind;
  title: string;
  subtitle: string;
  showTitleCard: boolean;
  fadeAlpha: number;
  skippable: boolean;
  intercepted?: boolean;
}

export type StalkerPhase =
  | 'patrol'
  | 'investigate'
  | 'hunt'
  | 'search'
  | 'ambush'
  | 'ceiling_watch';

export type StalkerStance =
  | 'bipedal'
  | 'crawl_floor'
  | 'crawl_wall_left'
  | 'crawl_wall_right'
  | 'crawl_ceiling';

export type ShaderPreset = 'standard' | 'abyss' | 'vhs' | 'nvg';

export const FLOOR_COUNT = 3;
export const FLOOR_HEIGHT = 3.8;
/** Comfortable tense breath-hold budget inside a steel locker (drains slowly when calm, faster when stalker is near). */
export const LOCKER_MAX_BREATH_SEC = 28.0;

export interface GraphicsSettings {
  qualityPreset: GraphicsQualityPreset;
  brightness: number; // -0.25 .. +0.55 (0.14 = balanced readable atmospheric horror)
  contrast: number; // 0.85 .. 1.35
  preset: ShaderPreset;
  filmGrain: number; // 0 .. 1
  chromaticAberration: boolean;
}

/**
 * Darker cinematic horror luminance calibration (deep oppressive shadows with focused flashlight punch).
 */
export const BRIGHTNESS_BOOST_MULTIPLIER = 0.94;

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  qualityPreset: 'medium',
  brightness: -0.04,
  contrast: 1.14,
  preset: 'standard',
  filmGrain: 0.22,
  chromaticAberration: true,
};

/** Legacy alias preserved for module compatibility. */
export const LOCKED_GRAPHICS_SETTINGS: GraphicsSettings = {
  ...DEFAULT_GRAPHICS_SETTINGS,
};

export interface AudioSettings {
  master: number; // 0 .. 1
  ambient: number; // 0 .. 1 (bunker drone, hum, drips, pipe groans)
  sfx: number; // 0 .. 1 (footsteps, doors, dynamo, pickups, heartbeat)
  monster: number; // 0 .. 1 (stalker steps, alerts, proximity cue, screamer)
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.85,
  ambient: 0.8,
  sfx: 0.85,
  monster: 0.95,
};

export interface ControlBindings {
  peekLeftKey: string;
  peekRightKey: string;
}

export const DEFAULT_CONTROL_BINDINGS: ControlBindings = {
  peekLeftKey: 'KeyZ',
  peekRightKey: 'KeyX',
};

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  const map: Record<string, string> = {
    BracketLeft: '[',
    BracketRight: ']',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    CapsLock: 'CAPS',
  };
  return map[code] ?? code.toUpperCase();
}

export type NoiseLabel = 'ТИХО' | 'ШАГИ' | 'ГРОМКО';

export type StealthLabel = 'СКРЫТНО' | 'В ТЕНИ' | 'ЗАМЕТЕН' | 'НА СВЕТУ';

export type TileKind = 'wall' | 'floor' | 'door' | 'arch' | 'exit' | 'vent';

export type PlayerSkinId = 'engineer' | 'hazmat' | 'medic' | 'security';

export interface PlayerSkinDef {
  id: PlayerSkinId;
  name: string;
  role: string;
  suitColor: string;
  accentColor: string;
  helmetColor: string;
}

export const PLAYER_SKINS: readonly PlayerSkinDef[] = [
  {
    id: 'engineer',
    name: 'Инженер смены',
    role: 'Спецовка + каска',
    suitColor: '#2B362E',
    accentColor: '#D4A43E',
    helmetColor: '#C98A28',
  },
  {
    id: 'hazmat',
    name: 'Химзащита ОЗК',
    role: 'ОЗК + маска',
    suitColor: '#5B6233',
    accentColor: '#A3B842',
    helmetColor: '#484F2A',
  },
  {
    id: 'medic',
    name: 'Дежурный медик',
    role: 'Халат + повязка',
    suitColor: '#9AA3A0',
    accentColor: '#D94444',
    helmetColor: '#7D8785',
  },
  {
    id: 'security',
    name: 'Охрана корпуса',
    role: 'Броня + кепи',
    suitColor: '#222A35',
    accentColor: '#5CA0D3',
    helmetColor: '#1A212B',
  },
];

export const MAX_INVENTORY_SLOTS = 5;

export type InventoryItemKind = 'flashlight' | 'battery' | 'sandwich' | 'energy_drink' | 'bottle' | 'tape';

export interface InventoryItem {
  id: string;
  kind: InventoryItemKind;
  label: string;
  shortLabel: string;
  tapeId?: string;
}

export interface WorldPickupEntity {
  id: string;
  kind: InventoryItemKind;
  label: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  sectorName: string;
  collected: boolean;
  tapeId?: string;
}

export type DistractionDeviceKind = 'tv' | 'radio' | 'breakable';

export interface DistractionDeviceEntity {
  id: string;
  kind: DistractionDeviceKind;
  label: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  yaw: number;
  sectorName: string;
  active: boolean;
  activeTimer: number;
  broken: boolean;
  noiseRadius: number;
  pulseCooldown: number;
}

export interface ArchwayDef {
  floor: number;
  gx: number;
  gz: number;
  axis: 'ns' | 'ew';
  sectorName: string;
}

export type VhsImageKey =
  | 'corridor'
  | 'lab'
  | 'medbay'
  | 'lockdown'
  | 'entity_face'
  | 'reactor'
  | 'corridor_silhouette'
  | 'lab_entity'
  | 'medbay_wreckage'
  | 'lockdown_bulkhead'
  | 'entity_hood'
  | 'reactor_breach'
  | 'dispatch_console'
  | 'vent_grate'
  | 'acoustic_chamber'
  | 'stairwell_drop'
  | 'archive_safe'
  | 'collector_flood';

export interface VideoTapeScene {
  timecode: string;
  speaker?: string;
  caption: string;
  visualTag: 'corridor' | 'lab' | 'anomaly' | 'lockdown' | 'static';
  imageKey?: VhsImageKey;
}

export interface VideoTapeDef {
  id: string;
  chapterId?: ChapterId;
  number: number;
  title: string;
  date: string;
  durationLabel: string;
  sectorHint: string;
  scenes: VideoTapeScene[];
}

export interface GridCoord {
  gx: number;
  gz: number;
  floor?: number;
}

export interface GridCoord3D {
  floor: number;
  gx: number;
  gz: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface StairwellDef {
  id: string;
  gx: number;
  bottomFloor: number;
  topFloor: number;
  bottomGz: number; // flat approach tile on bottomFloor
  rampStartGz: number; // south ramp tile
  rampEndGz: number; // north ramp tile
  topGz: number; // flat exit tile on topFloor
  label: string;
}

export interface SectorZone {
  id: string;
  name: string;
  minGx: number;
  maxGx: number;
  minGz: number;
  maxGz: number;
  labelGx: number;
  labelGz: number;
}

export interface DoorEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  axis: 'ns' | 'ew'; // ns: door blocks north-south passage (jambs on W/E)
  isOpen: boolean;
  openAmount: number; // 0..1 smooth animation
  openDir?: 1 | -1; // +1 or -1 swing direction so door always opens away from opener
  locked: boolean;
  requiredKeyId: string | null;
  requiredKeyName: string | null;
  label: string;
  cooldownTimer?: number;
}

export interface KeyEntity {
  id: string;
  name: string;
  doorId: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  sectorName: string;
  collected: boolean;
}

export interface CodeSafeEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  yaw: number;
  sectorName: string;
  code: string; // 4-digit PIN
  unlocked: boolean;
  openAmount: number; // 0..1 smooth safe door swing
  keycardCollected: boolean;
}

export type KeycardId = 'card_safe' | 'card_vent';

export interface KeycardEntity {
  id: KeycardId;
  name: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  sectorName: string;
  collected: boolean;
}

export interface LockerEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  facingYaw: number; // direction player looks when peeking out
  exitX: number;
  exitZ: number;
}

export interface FuseEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  sectorName: string;
  collected: boolean;
}

export interface CrateEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  yaw: number;
  sectorName: string;
  isOpen: boolean;
  openAmount: number; // 0..1 smooth lid animation
  hasBattery: boolean;
  batteryCollected: boolean;
}

export interface FieldNoteContent {
  id: string;
  number: number;
  title: string;
  date: string;
  author: string;
  sectorName: string;
  floor: number;
  body: string[];
  gx: number;
  gz: number;
  x: number;
  z: number;
  read: boolean;
}

export interface LampDef {
  id: string;
  floor: number;
  x: number;
  z: number;
  color: number;
  baseIntensity: number;
  flickerSeed: number;
  isEmergency?: boolean;
}

export interface InjuryState {
  handInjured: boolean; // Night 1 cleared: max inventory slots 5 -> 4 + bandage on hand
  eyeInjured: boolean; // Night 2 cleared: mild smooth-gradient half-screen WebGL blur
  legInjured: boolean; // Night 3 cleared: stamina drain x2, stamina regen x0.5
}

export interface VentGrateEntity {
  id: string;
  floor: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  linkedDoorId: string;
  linkedRoomLabel: string;
  removed: boolean;
  removeProgress: number; // 0 = bolted over vent opening, 1 = detached & set aside
}

export interface InteractTarget {
  kind:
    | 'fuse'
    | 'crate'
    | 'note'
    | 'notebook'
    | 'door'
    | 'vent_grate'
    | 'locker'
    | 'breaker'
    | 'airlock_reader'
    | 'exit'
    | 'key'
    | 'safe'
    | 'keycard'
    | 'pickup'
    | 'distraction'
    | 'video_player';
  id: string;
  prompt: string;
  sublabel?: string;
  holdAction?: boolean;
}

export interface PlayerState {
  x: number;
  y: number; // vertical floor elevation (0, 3.8, 7.6 + smooth stair ramp)
  z: number;
  floor: number; // 0 | 1 | 2
  yaw: number;
  pitch: number;
  eyeHeight: number;
  isCrouching: boolean;
  inVent: boolean;
  isSprinting: boolean;
  hidingLockerId: string | null;
  breathRemaining: number; // 0..LOCKER_MAX_BREATH_SEC
  stamina: number; // 0..100
  staminaExhausted: boolean;
  battery: number; // 0..100
  spareBatteries: number;
  flashlightOn: boolean;
  isCranking: boolean;
  isInstallingFuse: boolean;
  fuseInstallElapsed: number;
  noiseLevel: number; // 0..1
  noiseRadius: number; // meters
  fusesCarried: number;
  fusesInstalled: number;
  breakerPowered: boolean;
  keysHeld: string[];
  keycardsHeld: KeycardId[];
  keycardsApplied: KeycardId[];
  notesReadIds: string[];
  exploredTiles: Set<string>;
  inventory: (InventoryItem | null)[];
  selectedSlot: number;
  energyBoostTimer: number;
  consumeLockTimer?: number;
  stealthVisibility: number; // 0..1
  stealthLabel: StealthLabel;
  tapesCollectedIds: string[];
  tapesWatchedIds: string[];
  handInjured: boolean;
  eyeInjured: boolean;
  legInjured: boolean;
}

export interface StalkerState {
  x: number;
  y: number;
  z: number;
  floor: number; // 0 | 1 | 2
  yaw: number;
  phase: StalkerPhase;
  stance: StalkerStance;
  stanceTimer: number;
  wallNormal: WorldPoint | null; // outward normal from wall when wall-crawling
  climbProgress: number; // 0 = floor, 0..1 = smooth floor->wall->ceiling climb, 1 = ceiling
  climbWallNormal: WorldPoint | null; // cached adjacent wall normal used to climb up/down
  climbSide: -1 | 1; // wall side relative to stalker body so roll never flips/convulses
  climbDropFast: boolean; // true during deliberate ceiling_watch ambush drop
  path: GridCoord[];
  pathIndex: number;
  pathCooldown?: number;
  targetPos: WorldPoint | null;
  targetFloor: number;
  stateTimer: number;
  telegraphTimer: number;
  ambushTimer: number;
  ambushCooldown: number;
  ceilingWatchTimer: number;
  ceilingWatchCooldown: number;
  stumbleTimer: number;
  stumbleCooldown: number;
  justStumbled: boolean;
  walkCycle: number;
  distanceToPlayer: number;
  emInterference: number; // 0..1
  proximityCueCooldown: number;
  justTriggeredProximityCue: boolean;
  justTriggeredAmbush: boolean;
  sawPlayerEnterLocker: boolean;
  justChangedPhase: StalkerPhase | null;
  justFootstep: boolean;
  /** 0..1 pressure buildup when the player camps or hides inside a ventilation duct while stalked. */
  ventFlushProgress: number;
  /** True on frames when the stalker slams the metal vent grate trying to flush out the player. */
  justPoundedVent: boolean;
  /** Cooldown between vent grate bangs. */
  ventPoundCooldown: number;
  /** True on frames when the stalker scrapes/checks a nearby steel locker door. */
  justTestedLocker: boolean;
  /** Cooldown between locker door checks. */
  lockerCheckCooldown: number;
  /** Actual horizontal/world movement speed this tick (m/s) for velocity-matched stride & idle blend. */
  currentSpeed?: number;
  /** Brief organic pause timer while patrolling or inspecting a corner before moving on. */
  scanPauseTimer?: number;
  /** Brief sound-reaction telegraph timer when alerted by noise/distraction. */
  soundReactTimer?: number;
  /** Target world yaw toward the last triggering sound cue. */
  soundReactYaw?: number;
  /** Multi-stage ceiling/wall drop choreography phase. */
  dropStage?: 'none' | 'prepare' | 'release' | 'fall' | 'land' | 'hold' | 'recover';
  /** Elapsed time inside the current drop stage. */
  dropTimer?: number;
  /** Corner-peeking lean direction (-1 left, 0 center, +1 right) while waiting in ambush. */
  peekLean?: number;
  /** 0..1 smooth tuck-in blend when crouching into/crawling inside a 1.38m ventilation duct (~2.0s transition). */
  ventEntryBlend?: number;
  /** Internal watchdog tracking net progress to recover cleanly from corner/prop snags. */
  stuckTimer?: number;
  lastStuckPos?: WorldPoint;
  stuckEscalationCount?: number;
  stuckRetryCount?: number;
  /** Temporary blocked intermediate tile timers ("floor:gx,gz" -> seconds remaining) to reroute around snags. */
  blockedTiles?: Record<string, number>;
  /** Physical gravity velocity during ceiling drop & smooth yaw turn velocity. */
  verticalVelocity?: number;
  turnVelocity?: number;
  /** Expiring visual memory of last directly observed player position & velocity (no wall X-ray). */
  lastSeenPos?: WorldPoint | null;
  lastSeenVel?: WorldPoint | null;
  lastSeenFloor?: number;
  lastSeenAge?: number;
  /** Anti-repeat patrol waypoint ring buffer ("floor:gx,gz"). */
  patrolHistory?: string[];
  /** Multi-point tactical search sweep waypoints around last known location. */
  searchWaypoints?: GridCoord[];
  searchIndex?: number;
  /** Last observed player world position while visible, for velocity derivation. */
  prevObservedPlayerPos?: WorldPoint | null;
  /** Priority/category of last heard noise stimulus. */
  lastHeardKind?: 'player_step' | 'player_sprint' | 'door' | 'breaker' | 'distraction' | 'alarm' | null;
}

export interface TutorialStepView {
  id: string;
  label: string;
  hint: string;
  done: boolean;
}

export interface TutorialSnapshot {
  enabled: boolean;
  dismissed: boolean;
  hidden: boolean;
  completedCount: number;
  totalCount: number;
  currentStep: TutorialStepView | null;
  steps: TutorialStepView[];
}

export interface GameSnapshot {
  phase: GamePhase;
  difficulty: Difficulty;
  chapter: ChapterId;
  chapterTitle: string;
  chapterSubtitle: string;
  outcome: OutcomeType;
  elapsedSec: number;
  cutsceneStep: number;
  cutsceneReturnToTitle: boolean;
  floor: number;
  floorCount: number;
  activeMaxFloor: number;
  inVent: boolean;
  ventDangerRatio: number;
  breathRemaining: number;
  breathMax: number;
  fusesCarried: number;
  fusesInstalled: number;
  fusesTotal: number;
  fuseInstallDuration: number;
  fuseInstallProgress: number; // 0..1
  fuseInstallElapsed: number;
  isInstallingFuse: boolean;
  breakerPowered: boolean;
  keysHeldCount: number;
  keysHeldNames: string[];
  keycardsCount: number;
  keycardsAppliedCount: number;
  keycardsTotal: number;
  activeSafe: {
    id: string;
    sectorName: string;
    floor: number;
    unlocked: boolean;
  } | null;
  notesReadCount: number;
  notesTotal: number;
  activeNote: FieldNoteContent | null;
  battery: number;
  spareBatteries: number;
  flashlightOn: boolean;
  isCranking: boolean;
  stamina: number;
  isCrouching: boolean;
  isHiding: boolean;
  isCapturing: boolean;
  hudHidden: boolean;
  noiseLabel: NoiseLabel;
  noiseLevel: number;
  stealthVisibility: number;
  stealthLabel: StealthLabel;
  energyBoostSec: number;
  inventory: (InventoryItem | null)[];
  selectedSlot: number;
  effectiveMaxInventorySlots: number;
  handInjured: boolean;
  eyeInjured: boolean;
  legInjured: boolean;
  unlockedNotebookCount: number;
  readNotebookEntryIds: string[];
  isBedAwakening: boolean;
  activeTape: VideoTapeDef | null;
  tapesCollectedIds: string[];
  tapesWatchedIds: string[];
  tapesTotal: number;
  stalkerDistance: number;
  stalkerPhase: StalkerPhase;
  stalkerStance: StalkerStance;
  emInterference: number;
  currentSector: string;
  objectiveText: string;
  interactTarget: InteractTarget | null;
  statusMessage: string | null;
  pointerLocked: boolean;
  muted: boolean;
  playerGx: number;
  playerGz: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  ending: EndingSnapshot | null;
  exploredKeys: string[];
  collectedFuseIds: string[];
  deathReason: string;
  tutorial: TutorialSnapshot;
  isCoop: boolean;
  coopRoomCode: string | null;
  coopIsHost: boolean;
  localPlayerId: string | null;
  localAlive: boolean;
  localEscaped: boolean;
  spectatingName: string | null;
  coopPlayers: {
    id: string;
    name: string;
    slot: number;
    color: string;
    gx: number;
    gz: number;
    x: number;
    z: number;
    floor: number;
    alive: boolean;
    escaped: boolean;
    hiding: boolean;
    fusesCarried: number;
  }[];
}

export interface SavedRecords {
  bestNormalSec: number | null;
  bestNightmareSec: number | null;
  completedChapters: ChapterId[];
  bestChapterSec: Partial<Record<ChapterId, number>>;
  activeChapter?: ChapterId | null;
  hasActiveSave?: boolean;
  injuries?: InjuryState;
  injuriesAppliedNights?: ChapterId[];
  unlockedNotebookEntries?: number;
  readNotebookEntries?: string[];
  removedVentGrates?: string[];
  muted: boolean;
  graphics: GraphicsSettings;
  audio: AudioSettings;
  controls?: ControlBindings;
}
