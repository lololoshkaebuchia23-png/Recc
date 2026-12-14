import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DISPATCH_BED_POS,
  DISPATCH_BED_WAKE_POS,
  EXIT_BULKHEAD_POS,
  PLAYER_RADIUS,
  TILE_SIZE,
  VIDEO_PLAYER_STATION_POS,
  WALL_HEIGHT,
  createBunkerLamps,
  createInitialCodeSafe,
  createInitialCrates,
  createInitialDistractions,
  createInitialDoors,
  createInitialFuses,
  createInitialKeys,
  createInitialLockers,
  createInitialNotes,
  createInitialVentGrates,
  createInitialVentKeycard,
  createInitialWorldPickups,
  getDoorSwingAngle,
  getFloorBaseY,
  getGroundSupportElevation,
  getSectorNameAt,
  getTileKind,
  gridToWorld,
  hasLineOfSight,
  resolveCircleWallCollision,
  stepDoorCooldowns,
  stepDoorOpenAmount,
  worldToGrid,
  type WorldObstacleContext,
} from '../game/bunkerMap';
import {
  SoundStimulus,
  computeStalkerClimbKinematics,
  createInitialStalker,
  pickClimbWall,
  stepDistractions,
  stepStalkerAI,
} from '../game/stalkerAI';
import {
  DropStage,
  STALKER_RIG_DIMS,
  StalkerAnimControllerState,
  computeJumpscareStaging,
  computeLowestArmRelY,
  computeLowestLegRelY,
  computeStalkerRigPose,
  createStalkerAnimState,
  stepStalkerAnimFrame,
} from '../game/stalkerRigKinematics';
import {
  CaptureSequenceState,
  createInitialCaptureSequenceState,
  startCaptureSequence,
  stepCaptureSequence,
} from '../game/captureSequence';
import { stepClothStripSim } from '../game/stalkerClothPhysics';
import { evaluateTitleStalkerChoreography } from '../game/titleChoreography';
import {
  applyInteraction,
  completeSingleFuseInstall,
  createInitialPlayer,
  findBestInteractTarget,
  getFuseInstallDuration,
  getNoiseLabel,
  getObjectiveText,
  getRequiredFuses,
  getRequiredKeycards,
  markExploredAroundPlayer,
  stepFuseInstallation,
  stepPlayerSurvival,
  tryRechargeFlashlightWithBattery,
  tryUnlockCodeSafe,
} from '../game/survivalRules';
import {
  dropSelectedInventoryItem,
  getEffectiveMaxInventorySlots,
  isFlashlightEquipped,
  selectPlayerInventorySlot,
  useSelectedInventoryItem,
} from '../game/inventory';
import {
  HallucinationState,
  createInitialHallucinationState,
  stepHallucination,
} from '../game/hallucination';
import {
  LaunchedBottleState,
  createLaunchedBottle,
  stepLaunchedBottle,
} from '../game/bottlePhysics';
import { VIDEO_TAPES, getVideoTapeById, getVideoTapesForChapter } from '../game/videoTapes';
import { ChapterConfig, getChapterConfig } from '../game/chapters';
import {
  EndingState,
  createInitialEndingState,
  getEndingSnapshot,
  resetEndingState,
  skipEndingSequence,
  startBadObject4Ending,
  startGoodExitEnding,
  stepEndingSequence,
} from '../game/endings';
import {
  TutorialState,
  createTutorialState,
  dismissTutorial,
  getTutorialSnapshot,
  markTutorialEvent,
  toggleTutorialHidden,
} from '../game/tutorial';
import { IntroSoundCue } from '../game/introStory';
import {
  AudioSettings,
  BRIGHTNESS_BOOST_MULTIPLIER,
  ChapterId,
  CodeSafeEntity,
  ControlBindings,
  CrateEntity,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROL_BINDINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  Difficulty,
  DistractionDeviceEntity,
  DoorEntity,
  FLOOR_COUNT,
  FieldNoteContent,
  FuseEntity,
  GamePhase,
  GameSnapshot,
  GRAPHICS_QUALITY_CONFIG,
  GraphicsSettings,
  InjuryState,
  InteractTarget,
  KeyEntity,
  KeycardEntity,
  LOCKER_MAX_BREATH_SEC,
  LampDef,
  LockerEntity,
  MAX_INVENTORY_SLOTS,
  OutcomeType,
  PlayerSkinId,
  PlayerState,
  StalkerPhase,
  StalkerState,
  VentGrateEntity,
  VideoTapeDef,
  WorldPickupEntity,
} from '../game/types';
import {
  ClientToServerMessage,
  CoopMatchInitPayload,
  CoopPlayerSync,
  CoopWorldEventPayload,
  CoopWorldTickPayload,
} from '../game/coopTypes';
import {
  BunkerSceneAssets,
  RemotePlayerRig,
  buildBunkerScene,
  buildRemotePlayerRig,
  computePickupRestTransform,
} from './bunkerBuilder';
import {
  ArticulatedProtagonistRig,
  animateArticulatedProtagonist,
  buildArticulatedProtagonistRig,
} from './protagonistBuilder';
import { HorrorAudioEngine } from './horrorAudio';

export interface HighFreqMetrics {
  dread: number; // 0..1
  staticFlash: number; // 0..1
  jumpscareFlash: number; // 0..1
  bloodSplatter: number; // 0..1
  battery: number; // 0..100
  stamina: number; // 0..100
  noise: number; // 0..1
  isHiding: boolean;
  breathRatio: number; // 0..1 (1 = full 15s breath, 0 = suffocating)
  wakeRatio: number; // 0..1 (1 = fully awake, <1 = opening prologue eye-open)
  captureFadeAlpha?: number; // 0..1 blackout overlay alpha during Dispatch capture blackout
}

export interface HorrorEngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onHighFreq?: (metrics: HighFreqMetrics) => void;
  onRuntimeError?: (message: string) => void;
  onRequestStartDifficulty?: () => void;
  onCampaignMutation?: (event: {
    removedVentGrateId?: string;
    readNotebookEntryId?: string;
  }) => void;
}

const _camForward = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _faceWorld = new THREE.Vector3();
const _captureHandWorld = new THREE.Vector3();
const _rollQuat = new THREE.Quaternion();
const _localFwdAxis = new THREE.Vector3(0, 0, -1);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// Custom GLSL Post-Processing Shader (Brightness / Darkness / Contrast / VHS / Abyss / NVG / Film Grain / Chromatic Aberration)
const POST_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uBrightness;
  uniform float uBrightnessGain;
  uniform float uContrast;
  uniform float uPreset;
  uniform float uGrain;
  uniform float uChromatic;
  uniform float uTime;
  uniform float uEyeBlur;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float dist = length(centered);

    // Subtle radial chromatic aberration
    vec3 col;
    if (uChromatic > 0.0001) {
      vec2 offset = centered * dist * uChromatic * 0.025;
      col.r = texture2D(tDiffuse, vUv + offset).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - offset).b;
    } else {
      col = texture2D(tDiffuse, vUv).rgb;
    }

    // Night 2 Eye Injury: mild smooth-gradient right-half viewport blur (never affects DOM UI)
    if (uEyeBlur > 0.01) {
      float eyeMask = clamp(uEyeBlur, 0.0, 1.0) * smoothstep(0.28, 0.72, vUv.x);
      vec2 bRad = vec2(0.0048, 0.0070) * eyeMask;
      vec3 eyeBlurCol = (
        col +
        texture2D(tDiffuse, vUv + vec2(bRad.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv - vec2(bRad.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv + vec2(0.0, bRad.y)).rgb +
        texture2D(tDiffuse, vUv - vec2(0.0, bRad.y)).rgb +
        texture2D(tDiffuse, vUv + bRad * 0.75).rgb +
        texture2D(tDiffuse, vUv - bRad * 0.75).rgb +
        texture2D(tDiffuse, vUv + vec2(bRad.x, -bRad.y) * 0.75).rgb
      ) * 0.125;
      col = mix(col, eyeBlurCol, eyeMask * 0.88);
    }

    // Subtle highlight halation / soft bloom around lamps, CRT monitors, & wet speculars
    vec2 px = vec2(0.0024, 0.0040);
    vec3 b1 = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb;
    vec3 b2 = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;
    vec3 b3 = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb;
    vec3 b4 = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
    vec3 avgN = (b1 + b2 + b3 + b4) * 0.25;
    float lumN = dot(avgN, vec3(0.299, 0.587, 0.114));
    vec3 halo = avgN * smoothstep(0.46, 1.05, lumN) * 0.26;
    col += halo;

    // Brightness (exposure gain) & Contrast grading
    col = col * pow(2.0, uBrightness * 1.35);
    col = (col - 0.5) * uContrast + 0.5;
    col = max(col, 0.0);

    // Subtle filmic split-tone color grade (cool bunker shadows, warm tungsten highlights)
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 shadowTint = vec3(0.92, 0.97, 1.05);
    vec3 highTint = vec3(1.04, 1.00, 0.93);
    col *= mix(shadowTint, highTint, smoothstep(0.12, 0.78, luma));

    // Preset grading: 0=standard, 1=abyss, 2=vhs, 3=nvg
    if (uPreset > 0.5 && uPreset < 1.5) {
      // Abyss: deeper crushed blacks + cold shadow cast
      col = pow(col, vec3(1.18, 1.14, 1.08));
      col *= vec3(0.86, 0.92, 1.0);
    } else if (uPreset > 1.5 && uPreset < 2.5) {
      // VHS 1989: warm decayed tint + scanlines
      float scan = 0.92 + 0.08 * sin(vUv.y * 620.0 + uTime * 8.0);
      col *= scan;
      col = vec3(col.r * 1.08, col.g * 1.01, col.b * 0.86);
    } else if (uPreset > 2.5) {
      // NVG Soviet Green Phosphor: amplifies dark corridors into eerie green night vision
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float boosted = pow(clamp(lum * 2.15 + 0.035, 0.0, 1.0), 0.78);
      float scan = 0.93 + 0.07 * sin(vUv.y * 540.0);
      col = vec3(boosted * 0.24, boosted * 1.05, boosted * 0.36) * scan;
    }

    // Soft optical cinema lens vignette
    float vig = 1.0 - smoothstep(0.42, 0.96, dist) * 0.34;
    col *= vig;

    // Final luminance calibration
    col *= uBrightnessGain;

    // Animated organic 35mm film grain
    if (uGrain > 0.001) {
      float n = hash12(vUv * 512.0 + fract(uTime * 17.3)) - 0.5;
      col += n * uGrain * 0.11;
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function isRendererSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function presetToIndex(preset: GraphicsSettings['preset']): number {
  if (preset === 'abyss') return 1;
  if (preset === 'vhs') return 2;
  if (preset === 'nvg') return 3;
  return 0;
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private callbacks: HorrorEngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: BunkerSceneAssets;
  private audio: HorrorAudioEngine;

  // GPU GLSL Post-Processing Pass (skipped on software WebGL; mirrored via exposure + CSS filter)
  private postRT: THREE.WebGLRenderTarget | null = null;
  private postScene: THREE.Scene | null = null;
  private postCamera: THREE.OrthographicCamera | null = null;
  private postMaterial: THREE.ShaderMaterial | null = null;

  // Player handheld flashlight rig + ambient hemisphere + dual-tone cinematic close-up jumpscare lights
  private hemiLight!: THREE.HemisphereLight;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightBounce: THREE.PointLight;
  private jumpscareLight: THREE.PointLight;
  private jumpscareRimLight: THREE.PointLight;

  // Settings & World State
  private graphics: GraphicsSettings;
  private playerSkin: PlayerSkinId = 'engineer';
  private phase: GamePhase = 'title';
  private chapter: ChapterId = 1;
  private chapterConfig: ChapterConfig = getChapterConfig(1);
  private difficulty: Difficulty = 'normal';
  private outcome: OutcomeType = 'none';
  private deathReason = '';
  private elapsedSec = 0;
  private tutorial: TutorialState = createTutorialState(true);
  private caughtInVent = false;
  private hudHidden = false;

  private doors: DoorEntity[] = [];
  private ventGrates: VentGrateEntity[] = [];
  private lockers: LockerEntity[] = [];
  private fuses: FuseEntity[] = [];
  private crates: CrateEntity[] = [];
  private keysEntities: KeyEntity[] = [];
  private codeSafe: CodeSafeEntity | null = null;
  private ventKeycard: KeycardEntity | null = null;
  private notes: FieldNoteContent[] = [];
  private pickups: WorldPickupEntity[] = [];
  private distractions: DistractionDeviceEntity[] = [];
  private lamps: LampDef[] = [];
  private player: PlayerState = createInitialPlayer();
  private stalker: StalkerState = createInitialStalker();
  private hallucination: HallucinationState = createInitialHallucinationState();
  private persistedInjuries: InjuryState = {
    handInjured: false,
    eyeInjured: false,
    legInjured: false,
  };
  private unlockedNotebookEntries = 0;
  private readNotebookEntries: string[] = [];
  private persistedRemovedGrates: string[] = [];
  private activeNote: FieldNoteContent | null = null;
  private activeSafe: CodeSafeEntity | null = null;
  private activeTape: VideoTapeDef | null = null;
  private interactTarget: InteractTarget | null = null;
  private statusMessage: string | null = null;
  private statusTimer = 0;

  private pendingSounds: SoundStimulus[] = [];
  private activeBottles: Array<{
    state: LaunchedBottleState;
    visualIdx: number;
    noiseBurst?: SoundStimulus;
  }> = [];
  private keyMeshPool: THREE.Group[] = [];

  // Animation & feel state
  private bobCycle = 0;
  private lastFootstepBucket = 0;
  private playerVy = 0;
  private cameraTrauma = 0;
  private readonly captureDuration = 2.25;
  private captureTimer = 0;
  private isCapturing = false;
  private captureMode: 'none' | 'screamer' | 'exit_intercept' = 'none';
  private readonly screamerDuration = 2.35;
  private screamerCamStartPos = new THREE.Vector3();
  private screamerDirX = 0;
  private screamerDirZ = -1;
  private captureFromCeiling = false;
  private debugFreezeJumpscareSec: number | null = null;
  private captureSeq: CaptureSequenceState = createInitialCaptureSequenceState();
  private captureDragStepTimer = 0;
  private captureExitNightAirFired = false;
  private captureExitStepFired = false;
  private breathGaspCooldown = 0;
  private ventHintCooldown = 0;
  private ambientDetailTimer = 11;
  private titleClock = 0;
  private titleLookYSmooth = 1.12;
  private flashlightIntensitySmooth = 1;
  private staticFlash = 0;
  private jumpscareFlash = 0;
  private bloodSplatter = 0;
  private crankSpinAngle = 0;
  private readonly wakeDuration = 4.6;
  private wakeTimer = 0;
  private wakeMode: 'floor' | 'bed' = 'floor';
  private hallucinationGlitchTimer = 0;
  private hallucinationLastX = 0;
  private hallucinationLastY = 0;
  private hallucinationLastZ = 0;
  private hallucinationLastYaw = 0;

  // Story Cutscene & Deterministic Endings state
  private readonly cutsceneStepCount = 11;
  private cutsceneStep = 0;
  private cutsceneStepTimer = 0;
  private cutsceneReturnToTitle = false;
  private ending: EndingState = createInitialEndingState();
  private quadGeo: THREE.PlaneGeometry | null = null;
  private crtRenderTarget: THREE.WebGLRenderTarget | null = null;
  private crtScene: THREE.Scene | null = null;
  private crtCamera: THREE.PerspectiveCamera | null = null;
  private crtPlayerRig: ArticulatedProtagonistRig | null = null;
  private crtKeyLight: THREE.PointLight | null = null;
  private crtRimLight: THREE.PointLight | null = null;
  private crtOsdCanvas: HTMLCanvasElement | null = null;
  private crtOsdCtx: CanvasRenderingContext2D | null = null;
  private crtOsdTex: THREE.CanvasTexture | null = null;
  private crtOsdMat: THREE.MeshBasicMaterial | null = null;
  private crtDisposables: Array<{ dispose: () => void }> = [];
  private crtFeedLastDraw = -1;
  private crtLastSkin: PlayerSkinId | null = null;
  private lampSortScratch: Array<{
    lv: BunkerSceneAssets['lampVisuals'][number];
    dSq: number;
    dStalker: number;
  }> = [];
  private leftFingerScratch: [number, number, number, number] = [0, 0, 0, 0];
  private rightFingerScratch: [number, number, number, number] = [0, 0, 0, 0];
  private peekObstacleCtx: WorldObstacleContext | null = null;

  // Smooth Stalker locomotion surface pose interpolation (floor / wall / ceiling)
  private stancePosY = 0;
  private stanceOffsetX = 0;
  private stanceOffsetZ = 0;
  private stanceRoll = 0;
  private stancePitch = 0;
  private stanceCrawlBlend = 0;
  private stalkerStumbleWeight = 0;
  private prevStalkerYaw = 0;
  private stalkerTurnVelSmooth = 0;
  private prevDropStage: DropStage = 'none';
  private stalkerAnimCtrl: StalkerAnimControllerState = createStalkerAnimState();

  // Input state
  private keys = new Set<string>();
  private controlBindings: ControlBindings = { ...DEFAULT_CONTROL_BINDINGS };
  private crouchToggled = false;
  private peekAmount = 0;
  private lastWheelSwitchMs = 0;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private resizeObserver: ResizeObserver | null = null;
  private onWindowResize = (): void => this.handleResize();

  // Loop & throttling
  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = 0;
  private hudEmitAccum = 0;
  private reducedMotion = false;

  // Online Co-op Multiplayer state (server-authoritative when isCoop === true)
  private isCoop = false;
  private coopRoomCode: string | null = null;
  private coopIsHost = false;
  private localPlayerId: string | null = null;
  private localAlive = true;
  private localEscaped = false;
  private spectateTargetId: string | null = null;
  private coopPlayers: CoopPlayerSync[] = [];
  private coopSend: ((msg: ClientToServerMessage) => void) | null = null;
  private coopPoseSendAccum = 0;
  private coopPoseHeartbeatAccum = 0;
  private lastSentPose: {
    x: number;
    z: number;
    floor: number;
    yaw: number;
    pitch: number;
    flashlightOn: boolean;
    isCrouching: boolean;
    isSprinting: boolean;
    hidingLockerId: string | null;
    readingNote: boolean;
  } | null = null;
  private coopStalkerTargetX = 0;
  private coopStalkerTargetZ = 0;
  private coopStalkerTargetYaw = 0;
  private coopProximityCooldown = 0;
  private coopPendingMatchEnd: {
    outcome: OutcomeType;
    elapsedSec: number;
    reason: string;
  } | null = null;
  private remoteAvatars = new Map<
    string,
    {
      rig: RemotePlayerRig;
      x: number;
      z: number;
      yaw: number;
      pitch: number;
      eyeHeight: number;
      walkCycle: number;
      sync: CoopPlayerSync;
    }
  >();

  constructor(
    container: HTMLElement,
    callbacks: HorrorEngineCallbacks,
    initialMuted = false,
    initialGraphics: GraphicsSettings = DEFAULT_GRAPHICS_SETTINGS,
    initialAudio: AudioSettings = DEFAULT_AUDIO_SETTINGS,
    initialControls: ControlBindings = DEFAULT_CONTROL_BINDINGS
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.graphics = { ...DEFAULT_GRAPHICS_SETTINGS, ...initialGraphics };
    this.controlBindings = { ...DEFAULT_CONTROL_BINDINGS, ...initialControls };
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.audio = new HorrorAudioEngine();
    this.audio.applyAudioSettings(initialAudio);
    this.audio.setMuted(initialMuted);

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
      });
    }
    this.isSoftwareGl = isRendererSoftwareWebGL(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(initW, initH);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'horror-canvas';
    container.appendChild(this.renderer.domElement);

    // Setup custom GLSL post-processing pass on GPU (guarded so shader quirks fall back cleanly)
    if (!this.isSoftwareGl) {
      try {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rtW = Math.max(1, Math.floor(initW * dpr));
        const rtH = Math.max(1, Math.floor(initH * dpr));
        this.postRT = new THREE.WebGLRenderTarget(rtW, rtH, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          type: THREE.UnsignedByteType,
        });
        this.postScene = new THREE.Scene();
        this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.postMaterial = new THREE.ShaderMaterial({
          uniforms: {
            tDiffuse: { value: this.postRT.texture },
            uBrightness: { value: this.graphics.brightness },
            uBrightnessGain: { value: BRIGHTNESS_BOOST_MULTIPLIER },
            uContrast: { value: this.graphics.contrast },
            uPreset: { value: presetToIndex(this.graphics.preset) },
            uGrain: { value: this.graphics.filmGrain },
            uChromatic: { value: this.graphics.chromaticAberration ? 0.38 : 0.0 },
            uTime: { value: 0 },
            uEyeBlur: { value: 0 },
          },
          vertexShader: POST_VERTEX_SHADER,
          fragmentShader: POST_FRAGMENT_SHADER,
          depthTest: false,
          depthWrite: false,
        });
        this.quadGeo = new THREE.PlaneGeometry(2, 2);
        const quad = new THREE.Mesh(this.quadGeo, this.postMaterial);
        this.postScene.add(quad);
      } catch {
        this.postRT?.dispose();
        this.postMaterial?.dispose();
        this.postRT = null;
        this.postScene = null;
        this.postCamera = null;
        this.postMaterial = null;
      }
    }

    // Deep oppressive subterranean horror lighting: dense shadows sliced sharply by flashlight & sparse failing lamps
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020305);
    this.scene.fog = new THREE.FogExp2(0x020305, 0.074);

    let envTex: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.085;
      pmrem.dispose();
    } catch {
      envTex = null;
    }

    this.hemiLight = new THREE.HemisphereLight(0x202d38, 0x050608, 0.095);
    this.scene.add(this.hemiLight);

    // Near clip 0.05 so visible first-person leather-gloved right hand & flashlight never clip
    this.camera = new THREE.PerspectiveCamera(72, initW / initH, 0.05, 58);
    this.scene.add(this.camera);

    // Handheld Dynamo Flashlight SpotLight (punchy narrow warm-tungsten beam slicing through pitch darkness)
    this.flashlight = new THREE.SpotLight(0xfff1d6, 76, 38, Math.PI / 3.65, 0.56, 1.15);
    this.flashlight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.flashlight.shadow.mapSize.set(2048, 2048);
      this.flashlight.shadow.radius = 2.6;
      this.flashlight.shadow.camera.near = 0.15;
      this.flashlight.shadow.camera.far = 38;
      this.flashlight.shadow.bias = -0.00035;
      this.flashlight.shadow.normalBias = 0.018;
    }
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.flashlight);

    // Tight local bounce illuminating gloved hand + immediate corridor surfaces when flashlight is ON
    this.flashlightBounce = new THREE.PointLight(0xf2dfc2, 2.3, 8.8, 1.48);
    this.scene.add(this.flashlightBounce);

    // Dedicated close-up dual-tone lights for cinematic 3D screamer jumpscare (off normally)
    this.jumpscareLight = new THREE.PointLight(0xeef6ff, 0, 5.4, 1.3);
    this.scene.add(this.jumpscareLight);
    this.jumpscareRimLight = new THREE.PointLight(0xb81414, 0, 4.8, 1.35);
    this.scene.add(this.jumpscareRimLight);

    // Build initial 3-floor world & attach black-gloved right hand to camera
    this.lamps = createBunkerLamps();
    this.resetWorldEntities();
    this.assets = buildBunkerScene(
      this.renderer,
      this.isSoftwareGl,
      this.doors,
      this.lockers,
      this.fuses,
      this.crates,
      this.notes,
      this.lamps,
      this.keysEntities,
      this.codeSafe,
      this.ventKeycard,
      this.pickups,
      this.distractions,
      this.ventGrates
    );
    this.keyMeshPool = Array.from(this.assets.keyMeshes.values());
    if (envTex) this.assets.disposables.push(envTex);
    this.scene.add(this.assets.worldGroup);
    this.camera.add(this.assets.handsRig.root);
    this.assets.handsRig.root.visible = false; // Hidden on Title/Cutscene; visible in gameplay!

    this.applyGraphicsSettings(this.graphics);

    this.bindEvents();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.onWindowResize);
    }

    this.emitSnapshot(true);
    this.lastTimeMs = performance.now();
    // Step & render initial frame immediately so first paint is never a blank black canvas
    this.stepTitleTour(0.016);
    this.renderFrame(this.lastTimeMs * 0.001);
    this.audio.startMenuAmbient();
    this.scheduleNextFrame();
  }

  private resetWorldEntities(): void {
    const ch = this.chapterConfig;
    const useChapterRules = !this.isCoop;
    this.doors = createInitialDoors(
      Math.random,
      useChapterRules ? ch.lockedDoorsCount > 0 : true,
      useChapterRules ? ch.lockedDoorsCount : FLOOR_COUNT,
      useChapterRules ? ch.maxFloor : FLOOR_COUNT - 1
    );
    this.ventGrates = createInitialVentGrates(
      this.doors,
      this.isCoop ? [] : this.persistedRemovedGrates
    );
    this.lockers = createInitialLockers();
    this.fuses = createInitialFuses(
      this.difficulty,
      Math.random,
      useChapterRules ? ch.requiredFuses : undefined,
      useChapterRules ? ch.maxFloor : FLOOR_COUNT - 1
    );
    this.crates = createInitialCrates(this.fuses, this.difficulty);
    this.keysEntities = createInitialKeys(this.doors);
    const maxFloor = useChapterRules ? ch.maxFloor : FLOOR_COUNT - 1;
    this.codeSafe =
      !useChapterRules || ch.enableSafe
        ? createInitialCodeSafe(this.fuses, this.crates, Math.random, maxFloor)
        : null;
    this.ventKeycard =
      !useChapterRules || ch.enableVentKeycard
        ? createInitialVentKeycard(Math.random, maxFloor)
        : null;
    this.notes = createInitialNotes(this.codeSafe ?? undefined, Math.random, maxFloor);
    this.pickups = createInitialWorldPickups(maxFloor, useChapterRules ? this.chapter : 1);
    this.distractions = createInitialDistractions();
    this.player = createInitialPlayer(this.isCoop ? undefined : this.persistedInjuries);
    this.stalker = createInitialStalker(maxFloor, Math.random);
    this.hallucination = createInitialHallucinationState();
    this.tutorial = createTutorialState(useChapterRules && ch.tutorialEnabled);
    this.activeNote = null;
    this.activeSafe = null;
    this.activeTape = null;
    this.interactTarget = null;
    this.statusMessage = null;
    this.statusTimer = 0;
    this.pendingSounds = [];
    this.activeBottles = [];
    this.elapsedSec = 0;
    this.outcome = 'none';
    this.deathReason = '';
    this.isCapturing = false;
    this.captureMode = 'none';
    this.hudHidden = false;
    this.captureFromCeiling = false;
    this.caughtInVent = false;
    this.captureTimer = 0;
    this.debugFreezeJumpscareSec = null;
    this.captureSeq = createInitialCaptureSequenceState();
    this.captureDragStepTimer = 0;
    this.captureExitNightAirFired = false;
    this.captureExitStepFired = false;
    this.breathGaspCooldown = 0;
    this.ventHintCooldown = 0;
    this.ambientDetailTimer = 10 + Math.random() * 6;
    this.lastSentPose = null;
    this.crouchToggled = false;
    this.peekAmount = 0;
    this.playerVy = 0;
    this.wakeTimer = 0;
    this.wakeMode = 'floor';
    this.hallucinationGlitchTimer = 0;
    this.cameraTrauma = 0;
    this.staticFlash = 0;
    this.jumpscareFlash = 0;
    this.bloodSplatter = 0;
    this.bobCycle = 0;
    this.lastFootstepBucket = 0;
    this.stancePosY = 0;
    this.stanceOffsetX = 0;
    this.stanceOffsetZ = 0;
    this.stanceRoll = 0;
    this.stancePitch = 0;
    this.stanceCrawlBlend = 0;
    this.prevStalkerYaw = 0;
    this.stalkerTurnVelSmooth = 0;
    this.prevDropStage = 'none';
    this.stalkerAnimCtrl = createStalkerAnimState();
    resetEndingState(this.ending);
    this.crtFeedLastDraw = -1;
    this.audio.setEndingAmbientFade(1.0);
    this.jumpscareLight.intensity = 0;
    this.jumpscareRimLight.intensity = 0;
    if (this.hemiLight) this.hemiLight.intensity = 0.095;
    this.audio.stopStalkerRunningSound();
    if (Math.abs(this.camera.fov - 72) > 0.05) {
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
    }
    markExploredAroundPlayer(this.player);
  }

  private syncWorldVisualsAfterReset(): void {
    if (!this.assets) return;
    this.assets.hallucinationRig.visible = false;
    const activeFuseIds = new Set(this.fuses.map((f) => f.id));
    for (const [id, rig] of this.assets.fuseRigs.entries()) {
      const f = this.fuses.find((item) => item.id === id);
      if (f && activeFuseIds.has(id)) {
        rig.root.visible = true;
        rig.root.position.set(f.x, getFloorBaseY(f.floor), f.z);
        rig.coreGroup.visible = !f.collected;
      } else {
        rig.root.visible = false;
        rig.coreGroup.visible = false;
      }
    }
    for (const c of this.crates) {
      const rig = this.assets.crateRigs.get(c.id);
      if (rig) {
        rig.root.position.set(c.x, getFloorBaseY(c.floor), c.z);
        rig.root.rotation.y = c.yaw;
        rig.lidPivot.rotation.x = -c.openAmount * 1.48;
        rig.batteryGroup.visible = c.hasBattery && !c.batteryCollected;
      }
    }
    for (const d of this.doors) {
      const rig = this.assets.doorRigs.get(d.id);
      if (rig) {
        rig.pivot.rotation.y = getDoorSwingAngle(d.openAmount, d.openDir ?? 1);
        rig.padlockGroup.visible = d.locked;
      }
    }
    const activeGrateMap = new Map(this.ventGrates.map((g) => [g.id, g]));
    for (const [id, rig] of this.assets.ventGrateRigs.entries()) {
      const g = activeGrateMap.get(id);
      if (!g) {
        rig.group.visible = false;
      } else {
        rig.group.visible = true;
        const rp = Math.max(0, Math.min(1, g.removeProgress));
        rig.panelGroup.position.set(
          0,
          THREE.MathUtils.lerp(1.38 * 0.5, 0.055, rp),
          rig.mouthZ + rig.dropDir * rp * 0.68
        );
        rig.panelGroup.rotation.set(rig.dropDir * -Math.PI * 0.47 * rp, 0, 0.06 * rp);
      }
    }
    this.assets.handsRig.bandageGroup.visible = this.player.handInjured;
    this.assets.exitRig.forestGroup.visible = false;
    this.assets.exitRig.moonLight.intensity = 0;
    this.assets.exitRig.forestFillLight.intensity = 0;
    for (const grp of this.assets.lockerGroups.values()) {
      grp.visible = true;
    }

    // Re-sync randomized physical keys onto pooled key meshes (resting flush on floor)
    this.assets.keyMeshes.clear();
    for (let i = 0; i < this.keyMeshPool.length; i++) {
      const mesh = this.keyMeshPool[i];
      const key = this.keysEntities[i];
      if (key) {
        mesh.position.set(key.x, getFloorBaseY(key.floor) + 0.002, key.z);
        mesh.rotation.y = ((Math.abs(key.gx) * 13 + Math.abs(key.gz) * 29) % 10) * 0.62;
        mesh.visible = !key.collected;
        this.assets.keyMeshes.set(key.id, mesh);
      } else {
        mesh.visible = false;
      }
    }

    // Re-sync randomized Code Safe across active floors (hidden in Chapters 1-2 where safe is not needed)
    if (this.assets.codeSafeRig) {
      if (this.codeSafe) {
        const safe = this.codeSafe;
        this.assets.codeSafeRig.root.visible = true;
        this.assets.codeSafeRig.root.position.set(safe.x, getFloorBaseY(safe.floor), safe.z);
        this.assets.codeSafeRig.root.rotation.y = safe.yaw;
        const sOpen = safe.openAmount * safe.openAmount * (3 - 2 * safe.openAmount);
        this.assets.codeSafeRig.doorPivot.rotation.y = -sOpen * 1.82;
        this.assets.codeSafeRig.keycardGroup.visible = !safe.keycardCollected;
        if (this.assets.codeSafeRig.interiorLight) {
          this.assets.codeSafeRig.interiorLight.intensity = safe.unlocked ? 0.58 * safe.openAmount : 0;
        }
        this.assets.codeSafeRig.ledMat.color.setHex(safe.unlocked ? 0x22c55e : 0xb91c1c);
        this.assets.codeSafeRig.ledMat.emissive.setHex(safe.unlocked ? 0x16a34a : 0x991b1b);
      } else {
        this.assets.codeSafeRig.root.visible = false;
      }
    }

    // Re-sync randomized Vent Keycard across active floors (lying flat on duct floor)
    if (this.assets.ventKeycardMesh) {
      if (this.ventKeycard) {
        this.assets.ventKeycardMesh.position.set(
          this.ventKeycard.x,
          getFloorBaseY(this.ventKeycard.floor) + 0.008,
          this.ventKeycard.z
        );
        this.assets.ventKeycardMesh.rotation.y = 0.42;
        this.assets.ventKeycardMesh.visible = !this.ventKeycard.collected;
      } else {
        this.assets.ventKeycardMesh.visible = false;
      }
    }

    // Re-sync Notes & Desks across 3 floors
    for (const n of this.notes) {
      const fy = getFloorBaseY(n.floor);
      const paper = this.assets.noteMeshes.get(n.id);
      if (paper) paper.position.set(n.x, fy + 0.84, n.z);
      const desk = this.assets.noteDesks.get(n.id);
      if (desk) desk.position.set(n.x, fy, n.z);
    }

    // Re-sync 3D World Pickups (flat & stationary on floor) + reset pooled bottle/shard animations
    const activePickupMap = new Map(this.pickups.map((p) => [p.id, p]));
    for (const [id, rig] of this.assets.pickupRigs.entries()) {
      const pk = activePickupMap.get(id);
      if (pk) {
        const rest = computePickupRestTransform(pk.kind, pk.gx, pk.gz, pk.floor);
        rig.baseY = rest.baseY;
        rig.restRotX = rest.rotX;
        rig.restYaw = rest.rotY;
        rig.restRotZ = rest.rotZ;
        rig.root.position.set(pk.x, rest.baseY, pk.z);
        rig.root.rotation.set(rest.rotX, rest.rotY, rest.rotZ);
        rig.root.visible = !pk.collected;
      } else {
        rig.root.visible = false;
      }
    }
    for (const bp of this.assets.bottlePool) {
      bp.active = false;
      bp.root.visible = false;
    }
    for (const sp of this.assets.shardPool) {
      sp.active = false;
      sp.mesh.visible = false;
    }
    for (const dist of this.distractions) {
      const rig = this.assets.distractionRigs.get(dist.id);
      if (!rig) continue;
      if (rig.screenMat) {
        rig.screenMat.emissiveIntensity = dist.active ? 2.1 : 0.04;
      }
      if (rig.dialMat) {
        rig.dialMat.emissiveIntensity = dist.active ? 2.2 : 0.08;
      }
      if (rig.intactGroup && rig.shatteredGroup) {
        rig.intactGroup.visible = !dist.broken;
        rig.shatteredGroup.visible = dist.broken;
      }
    }

    const activeChapter = this.isCoop ? undefined : this.chapterConfig;
    const requiredFuses = getRequiredFuses(this.difficulty, activeChapter);
    const requiredCards = getRequiredKeycards(activeChapter);
    for (let i = 0; i < this.assets.breakerRig.fuseMeshes.length; i++) {
      const activeSlot = i < requiredFuses;
      const installed = activeSlot && i < this.player.fusesInstalled;
      this.assets.breakerRig.fuseMeshes[i].visible = installed;
      if (!activeSlot) {
        this.assets.breakerRig.ledMaterials[i].color.setHex(0x23272b);
        this.assets.breakerRig.ledMaterials[i].emissive.setHex(0x000000);
      } else {
        this.assets.breakerRig.ledMaterials[i].color.setHex(installed ? 0x22c55e : 0xb91c1c);
        this.assets.breakerRig.ledMaterials[i].emissive.setHex(installed ? 0x16a34a : 0x991b1b);
      }
    }
    this.assets.breakerRig.leverPivot.rotation.x = this.player.breakerPowered ? 1.15 : 0;
    this.assets.breakerRig.beaconMaterial.color.setHex(
      this.player.breakerPowered ? 0x22c55e : 0xd97706
    );
    this.assets.breakerRig.beaconMaterial.emissive.setHex(
      this.player.breakerPowered ? 0x16a34a : 0xb45309
    );

    const appliedCards = this.player.keycardsApplied.length;
    const exitReady =
      this.player.breakerPowered && appliedCards >= requiredCards;
    this.assets.exitRig.beaconMaterial.color.setHex(exitReady ? 0x22c55e : 0xb91c1c);
    this.assets.exitRig.beaconMaterial.emissive.setHex(exitReady ? 0x22c55e : 0xb91c1c);
    this.assets.exitRig.beaconLight.color.setHex(exitReady ? 0x22c55e : 0xdc2626);
    this.assets.exitRig.readerGroup.visible = requiredCards > 0;
    if (!this.player.breakerPowered) {
      this.assets.exitRig.readerMainLedMat.color.setHex(0xb91c1c);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0x991b1b);
    } else if (appliedCards >= requiredCards) {
      this.assets.exitRig.readerMainLedMat.color.setHex(0x22c55e);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0x16a34a);
    } else {
      this.assets.exitRig.readerMainLedMat.color.setHex(0xd97706);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0xb45309);
    }
    for (let i = 0; i < this.assets.exitRig.readerSlotLedMats.length; i++) {
      const slotMat = this.assets.exitRig.readerSlotLedMats[i];
      if (i >= requiredCards) {
        slotMat.color.setHex(0x1f2428);
        slotMat.emissive.setHex(0x000000);
      } else if (i < appliedCards) {
        slotMat.color.setHex(0x22c55e);
        slotMat.emissive.setHex(0x16a34a);
      } else if (this.player.breakerPowered) {
        slotMat.color.setHex(0xf59e0b);
        slotMat.emissive.setHex(0xb45309);
      } else {
        slotMat.color.setHex(0x7f1d1d);
        slotMat.emissive.setHex(0x450a0a);
      }
    }
    this.assets.exitRig.exteriorNightLight.intensity = 0;
    this.assets.exitRig.leftDoor.position.x = -TILE_SIZE * 0.22;
    this.assets.exitRig.rightDoor.position.x = TILE_SIZE * 0.22;
    if (this.assets.videoStationRig) {
      const defMap = this.assets.videoStationRig.defaultScreenMap;
      const sm = this.assets.videoStationRig.screenMat;
      if (sm.map !== defMap) {
        sm.map = defMap;
        sm.emissiveMap = defMap;
        sm.color.setHex(0xc2ebe0);
        sm.emissive.setHex(0x2a7a68);
        sm.emissiveIntensity = 1.25;
        sm.needsUpdate = true;
      }
    }
    this.applyGraphicsSettings(this.graphics);
  }

  private clearRemoteAvatars(): void {
    for (const entry of this.remoteAvatars.values()) {
      this.scene.remove(entry.rig.root);
      entry.rig.dispose();
    }
    this.remoteAvatars.clear();
  }

  private resetCoopState(): void {
    this.isCoop = false;
    this.coopRoomCode = null;
    this.coopIsHost = false;
    this.localPlayerId = null;
    this.localAlive = true;
    this.localEscaped = false;
    this.spectateTargetId = null;
    this.coopPlayers = [];
    this.coopSend = null;
    this.coopPoseSendAccum = 0;
    this.coopProximityCooldown = 0;
    this.coopPendingMatchEnd = null;
    this.clearRemoteAvatars();
  }

  // --- Public Commands ---

  public applyAudioSettings(settings: AudioSettings): void {
    this.audio.applyAudioSettings(settings);
  }

  public applyControlBindings(controls: ControlBindings): void {
    this.controlBindings = { ...DEFAULT_CONTROL_BINDINGS, ...controls };
  }

  public setPlayerSkin(skin: PlayerSkinId): void {
    this.playerSkin = skin;
    if (this.crtPlayerRig && this.crtScene && this.crtLastSkin !== skin) {
      this.crtScene.remove(this.crtPlayerRig.root);
      this.crtPlayerRig.dispose();
      this.crtPlayerRig = null;
      this.crtLastSkin = null;
    }
  }

  public applyGraphicsSettings(settings?: GraphicsSettings): void {
    const next = settings ? { ...DEFAULT_GRAPHICS_SETTINGS, ...settings } : this.graphics;
    next.brightness = THREE.MathUtils.clamp(next.brightness, -0.25, 0.55);
    next.contrast = THREE.MathUtils.clamp(next.contrast, 0.85, 1.35);
    if (!GRAPHICS_QUALITY_CONFIG[next.qualityPreset]) {
      next.qualityPreset = DEFAULT_GRAPHICS_SETTINGS.qualityPreset;
    }
    this.graphics = next;

    const qSpec = GRAPHICS_QUALITY_CONFIG[next.qualityPreset];
    const baseDpr = window.devicePixelRatio || 1;
    const effDpr = this.isSoftwareGl
      ? 1
      : Math.max(0.5, Math.min(baseDpr, qSpec.maxPixelRatio) * qSpec.renderScale);
    this.renderer.setPixelRatio(effDpr);

    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    if (this.postRT) {
      this.postRT.setSize(
        Math.max(1, Math.floor(w * effDpr)),
        Math.max(1, Math.floor(h * effDpr))
      );
    }

    const wantShadows = !this.isSoftwareGl && qSpec.shadowsEnabled;
    this.renderer.shadowMap.enabled = wantShadows;
    this.flashlight.castShadow = wantShadows;
    if (wantShadows && this.flashlight.shadow.mapSize.x !== qSpec.shadowMapSize) {
      this.flashlight.shadow.mapSize.set(qSpec.shadowMapSize, qSpec.shadowMapSize);
      this.flashlight.shadow.map?.dispose();
      this.flashlight.shadow.map = null;
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.assets) {
      this.assets.puddleMaterial.clearcoat = qSpec.puddleReflections ? 1.0 : 0.0;
      this.assets.puddleMaterial.envMapIntensity = qSpec.puddleReflections ? 1.85 : 0.22;
      this.assets.puddleMaterial.roughness = qSpec.puddleReflections ? 0.04 : 0.38;
      this.assets.dustPoints.geometry.setDrawRange(
        0,
        Math.max(24, Math.floor(520 * qSpec.dustRatio))
      );
      for (const lv of this.assets.lampVisuals) {
        lv.coneMesh.visible = qSpec.id !== 'low';
      }
    }

    const usePost =
      !this.isSoftwareGl &&
      Boolean(this.postMaterial) &&
      (qSpec.postProcessEnabled || this.player.eyeInjured);
    if (usePost && this.postMaterial) {
      // Deep atmospheric survival-horror grading: genuinely dark corridors carved by flashlight & dying lamps
      this.renderer.toneMappingExposure = 0.82 + next.brightness * 0.48;
      this.renderer.domElement.style.filter = '';
      this.postMaterial.uniforms.uBrightness.value = next.brightness * 0.52;
      this.postMaterial.uniforms.uBrightnessGain.value = BRIGHTNESS_BOOST_MULTIPLIER;
      this.postMaterial.uniforms.uContrast.value = next.contrast;
      this.postMaterial.uniforms.uPreset.value = presetToIndex(next.preset);
      this.postMaterial.uniforms.uGrain.value = next.filmGrain;
      this.postMaterial.uniforms.uChromatic.value = next.chromaticAberration ? 0.38 : 0.0;
      this.postMaterial.uniforms.uEyeBlur.value = this.player.eyeInjured ? 1.0 : 0.0;
    } else {
      // Software WebGL or Low quality direct render path — preserves brightness & contrast cleanly
      this.renderer.toneMappingExposure = 0.88 + next.brightness * 0.48;
      const cssBright = (0.86 + next.brightness * 0.48).toFixed(3);
      this.renderer.domElement.style.filter = `brightness(${cssBright}) contrast(${(next.contrast * 1.08).toFixed(2)}) saturate(0.84)`;
    }
  }

  public applyCampaignProgress(progress: {
    injuries?: InjuryState;
    unlockedNotebookEntries?: number;
    readNotebookEntries?: string[];
    removedVentGrates?: string[];
  }): void {
    if (progress.injuries) {
      this.persistedInjuries = { ...progress.injuries };
      if (!this.isCoop) {
        this.player.handInjured = this.persistedInjuries.handInjured;
        this.player.eyeInjured = this.persistedInjuries.eyeInjured;
        this.player.legInjured = this.persistedInjuries.legInjured;
        if (this.assets?.handsRig) {
          this.assets.handsRig.bandageGroup.visible = this.player.handInjured;
        }
        this.applyGraphicsSettings(this.graphics);
      }
    }
    if (typeof progress.unlockedNotebookEntries === 'number') {
      this.unlockedNotebookEntries = Math.max(0, Math.min(4, progress.unlockedNotebookEntries));
    }
    if (Array.isArray(progress.readNotebookEntries)) {
      this.readNotebookEntries = [...progress.readNotebookEntries];
    }
    if (Array.isArray(progress.removedVentGrates)) {
      this.persistedRemovedGrates = [...progress.removedVentGrates];
      if (!this.isCoop) {
        const remSet = new Set(this.persistedRemovedGrates);
        for (const g of this.ventGrates) {
          if (remSet.has(g.id)) {
            g.removed = true;
            g.removeProgress = 1;
          }
        }
      }
    }
    this.emitSnapshot(true);
  }

  public setChapter(chapter: ChapterId): void {
    this.chapter = chapter;
    this.chapterConfig = getChapterConfig(chapter);
    this.emitSnapshot(true);
  }

  public dismissTutorialBanner(): void {
    dismissTutorial(this.tutorial);
    this.emitSnapshot(true);
  }

  public toggleTutorialHidden(): void {
    toggleTutorialHidden(this.tutorial);
    this.emitSnapshot(true);
  }

  public toggleHudHidden(): void {
    this.hudHidden = !this.hudHidden;
    this.emitSnapshot(true);
  }

  public skipEnding(): void {
    if (this.phase !== 'ending') return;
    const skippedOutcome = skipEndingSequence(this.ending);
    if (skippedOutcome) {
      this.outcome = skippedOutcome;
      this.deathReason = this.ending.deathReason;
      this.jumpscareLight.intensity = 0;
      this.jumpscareRimLight.intensity = 0;
      this.audio.stopStalkerRunningSound();
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
      this.audio.setEndingAmbientFade(1.0);
      this.setPhase('gameover');
    }
  }

  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.emitSnapshot(true);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.emitSnapshot(true);
  }

  public toggleMuted(): void {
    this.setMuted(!this.audio.isMuted());
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing' || this.isCapturing) return;
    if (this.player.hidingLockerId) {
      this.showStatus('Нельзя включать фонарь внутри шкафа', 2.2);
      return;
    }
    if ((this.player.consumeLockTimer ?? 0) > 0) {
      this.player.flashlightOn = false;
      this.audio.playLockedClack();
      this.showStatus('Нельзя светить фонарём во время еды!', 2.2);
      this.emitSnapshot(true);
      return;
    }
    if (!this.player.flashlightOn && !isFlashlightEquipped(this.player)) {
      selectPlayerInventorySlot(this.player, 0);
    }
    if (this.player.battery > 0.5) {
      this.player.flashlightOn = !this.player.flashlightOn;
      markTutorialEvent(this.tutorial, 'flashlight_used');
      this.audio.playFlashlightClick(this.player.flashlightOn);
      this.emitSnapshot(true);
    } else {
      this.audio.playLockedClack();
      this.showStatus('Заряд на нуле — нажмите [R], чтобы вставить батарейку', 2.8);
    }
  }

  private getObstacleContextForCollision(includePlayerY = true): WorldObstacleContext {
    return {
      crates: this.crates,
      fuses: this.fuses,
      codeSafe: this.codeSafe,
      lockers: this.lockers,
      notes: this.notes,
      distractions: this.distractions,
      ventGrates: this.ventGrates,
      ignoreLockerId: this.player.hidingLockerId,
      entityY: includePlayerY ? this.player.y : undefined,
    };
  }

  public playMenuUiSound(): void {
    this.audio.playMenuUiSound();
  }

  public startCutscene(chapterOrDifficulty?: ChapterId | Difficulty, returnToTitle = false): void {
    if (typeof chapterOrDifficulty === 'number') {
      this.chapter = chapterOrDifficulty;
      this.chapterConfig = getChapterConfig(chapterOrDifficulty);
    } else if (chapterOrDifficulty) {
      this.difficulty = chapterOrDifficulty;
    }
    this.audio.stopMenuAmbient(false);
    this.audio.unlock();
    this.audio.setPaused(false);
    this.exitPointerLockSafe();
    this.keys.clear();
    this.isDraggingLook = false;
    this.cutsceneStep = 0;
    this.cutsceneStepTimer = 0;
    this.cutsceneReturnToTitle = returnToTitle;
    this.phase = 'cutscene';
    this.assets.handsRig.root.visible = false;
    this.audio.startIntroMusic();
    this.emitSnapshot(true);
  }

  public triggerIntroBeatCue(cue: IntroSoundCue, tenseDrop: boolean): void {
    if (this.phase !== 'cutscene') return;
    this.audio.setIntroTenseDrop(tenseDrop);
    if (cue) {
      this.audio.playIntroSceneCue(cue);
    }
  }

  public skipCutscene(): void {
    this.completeCutscene();
  }

  public completeCutscene(): void {
    if (this.phase !== 'cutscene') return;
    this.audio.stopIntroMusic(false);
    if (this.cutsceneReturnToTitle) {
      this.returnToTitle();
    } else {
      this.startGame(this.chapter, true);
    }
  }

  public startGame(
    chapterOrDifficulty?: ChapterId | Difficulty,
    requestLock = true,
    options?: { wakeFromBed?: boolean }
  ): void {
    if (typeof chapterOrDifficulty === 'number') {
      this.chapter = chapterOrDifficulty;
      this.chapterConfig = getChapterConfig(chapterOrDifficulty);
    } else if (chapterOrDifficulty) {
      this.difficulty = chapterOrDifficulty;
    }
    const wakeBed = !this.isCoop && (options?.wakeFromBed ?? this.chapter > 1);
    this.audio.stopMenuAmbient(true);
    this.audio.stopIntroMusic(true);
    this.resetCoopState();
    this.audio.unlock();
    this.audio.setPaused(false);
    this.keys.clear();
    this.isDraggingLook = false;
    this.resetWorldEntities();
    if (wakeBed) {
      this.wakeMode = 'bed';
      this.player.floor = 0;
      this.player.x = DISPATCH_BED_POS.x;
      this.player.z = DISPATCH_BED_POS.z;
      this.player.yaw = -0.35;
      this.player.pitch = 0.14;
      markExploredAroundPlayer(this.player);
    }
    this.syncWorldVisualsAfterReset();
    this.phase = 'playing';
    this.assets.handsRig.root.visible = true;
    this.wakeTimer = this.wakeDuration;
    this.audio.playBreathGasp(0.45);
    if (wakeBed) {
      this.audio.playBedCreak();
    } else {
      this.audio.playPaperRustle();
    }
    const ch = this.chapterConfig;
    const reqFuses = ch.requiredFuses;
    const cardNote =
      ch.requiredKeycards === 0
        ? ''
        : ch.requiredKeycards === 1
          ? ' и 1 ключ-карту в вентиляции'
          : ' и 2 ключ-карты (сейф и вентиляция)';
    this.showStatus(
      wakeBed
        ? `${ch.nightLabel} · Осмотрите блокнот на тумбочке`
        : `${ch.nightLabel} · «${ch.title}»: найдите ${reqFuses} предохр.${cardNote}`,
      5.8
    );

    if (requestLock && !this.isSoftwareGl) {
      this.requestPointerLockSafe();
    }
    this.stepGameplay(0.001);
    this.renderFrame(performance.now() * 0.001);
    this.emitSnapshot(true);
  }

  public startCoopMatch(
    init: CoopMatchInitPayload,
    isHost: boolean,
    sendMsg: (msg: ClientToServerMessage) => void
  ): void {
    this.audio.stopMenuAmbient(true);
    this.audio.unlock();
    this.audio.setPaused(false);
    this.keys.clear();
    this.isDraggingLook = false;
    this.clearRemoteAvatars();
    this.resetWorldEntities();

    this.isCoop = true;
    this.coopRoomCode = init.roomCode;
    this.coopIsHost = isHost;
    this.localPlayerId = init.localPlayerId;
    this.coopSend = sendMsg;
    this.coopPoseSendAccum = 0;
    this.coopProximityCooldown = 0;
    this.coopPendingMatchEnd = null;
    this.spectateTargetId = null;
    this.difficulty = init.difficulty;

    this.fuses = init.fuses.map((f) => ({ ...f }));
    this.crates = init.crates.map((c) => ({ ...c }));
    for (const ds of init.doors) {
      const d = this.doors.find((item) => item.id === ds.id);
      if (d) {
        d.isOpen = ds.isOpen;
        d.openDir = ds.openDir ?? 1;
        d.openAmount = ds.isOpen ? 1 : 0;
      }
    }

    this.player.fusesInstalled = init.fusesInstalled;
    this.player.breakerPowered = init.breakerPowered;
    this.coopPlayers = init.players.map((p) => ({ ...p }));

    const local = init.players.find((p) => p.id === init.localPlayerId);
    if (local) {
      this.player.x = local.x;
      this.player.z = local.z;
      this.player.yaw = local.yaw;
      this.player.pitch = local.pitch;
      this.player.eyeHeight = local.eyeHeight;
      this.player.fusesCarried = local.fusesCarried;
      this.player.hidingLockerId = local.hidingLockerId;
      this.localAlive = local.alive;
      this.localEscaped = local.escaped;
    } else {
      this.localAlive = true;
      this.localEscaped = false;
    }
    markExploredAroundPlayer(this.player);

    this.stalker.x = init.stalker.x;
    this.stalker.z = init.stalker.z;
    this.stalker.yaw = init.stalker.yaw;
    this.stalker.phase = init.stalker.phase;
    this.stalker.stance = init.stalker.stance;
    this.stalker.wallNormal = init.stalker.wallNormal ? { ...init.stalker.wallNormal } : null;
    this.stalker.walkCycle = init.stalker.walkCycle;
    this.stalker.emInterference = init.stalker.emInterference;
    this.stalker.distanceToPlayer = Math.hypot(
      this.stalker.x - this.player.x,
      this.stalker.z - this.player.z
    );
    this.coopStalkerTargetX = init.stalker.x;
    this.coopStalkerTargetZ = init.stalker.z;
    this.coopStalkerTargetYaw = init.stalker.yaw;

    for (const p of init.players) {
      if (p.id === init.localPlayerId) continue;
      this.ensureRemoteAvatar(p);
    }

    this.syncWorldVisualsAfterReset();
    this.phase = 'playing';
    this.assets.handsRig.root.visible = this.localAlive && !this.localEscaped;
    this.showStatus(
      `Отряд · Комната ${init.roomCode} · Найдите 4 предохранителя вместе`,
      5.2
    );

    if (!this.isSoftwareGl) {
      this.requestPointerLockSafe();
    }
    this.emitSnapshot(true);
  }

  public setCoopHost(isHost: boolean): void {
    this.coopIsHost = isHost;
    if (this.isCoop) {
      this.emitSnapshot(true);
    }
  }

  public exitCoopToTitle(): void {
    this.resetCoopState();
    this.returnToTitle();
  }

  public applyCoopWorldTick(tick: CoopWorldTickPayload): void {
    if (!this.isCoop) return;
    this.elapsedSec = tick.elapsedSec;
    this.player.fusesInstalled = tick.fusesInstalled;
    this.player.breakerPowered = tick.breakerPowered;

    for (const ds of tick.doors) {
      const d = this.doors.find((item) => item.id === ds.id);
      if (d) {
        d.isOpen = ds.isOpen;
        if (ds.openDir !== undefined) d.openDir = ds.openDir;
      }
    }

    this.coopPlayers = tick.players;
    const seenIds = new Set<string>();
    for (const p of tick.players) {
      seenIds.add(p.id);
      if (p.id === this.localPlayerId) {
        this.player.fusesCarried = p.fusesCarried;
        this.localAlive = p.alive;
        this.localEscaped = p.escaped;
      } else {
        this.ensureRemoteAvatar(p);
      }
    }

    for (const [id, entry] of this.remoteAvatars.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        this.remoteAvatars.delete(id);
      }
    }

    this.coopStalkerTargetX = tick.stalker.x;
    this.coopStalkerTargetZ = tick.stalker.z;
    this.coopStalkerTargetYaw = tick.stalker.yaw;
    this.stalker.phase = tick.stalker.phase;
    this.stalker.stance = tick.stalker.stance;
    this.stalker.wallNormal = tick.stalker.wallNormal ? { ...tick.stalker.wallNormal } : null;
    this.stalker.walkCycle = tick.stalker.walkCycle;
    this.stalker.emInterference = tick.stalker.emInterference;

    if (tick.stalker.justChangedPhase) {
      if (tick.stalker.justChangedPhase === 'hunt' && this.stalker.distanceToPlayer < 18) {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.42);
        this.staticFlash = 0.52;
      }
    }
    if (tick.stalker.justFootstep) {
      const sameFloor = this.stalker.floor === this.player.floor;
      const dist = Math.hypot(this.stalker.x - this.player.x, this.stalker.z - this.player.z);
      if (sameFloor && dist < 13.5) {
        this.audio.playStalkerFootstep(
          tick.stalker.phase === 'hunt',
          tick.stalker.stance !== 'bipedal',
          dist
        );
      }
    }
  }

  public applyCoopWorldEvent(event: CoopWorldEventPayload): void {
    if (!this.isCoop) return;

    if (event.kind === 'fuse_taken') {
      const f = this.fuses.find((item) => item.id === event.fuseId);
      if (f) f.collected = true;
      const rig = this.assets.fuseRigs.get(event.fuseId);
      if (rig) rig.coreGroup.visible = false;
      if (event.playerId === this.localPlayerId) {
        this.player.fusesCarried = event.fusesCarried;
        this.audio.playFusePickup();
        this.showStatus(`Предохранитель подобран (в руках: ${event.fusesCarried})`, 3.6);
      } else {
        this.showStatus(`${event.playerName} подобрал предохранитель`, 3.4);
      }
    } else if (event.kind === 'fuse_dropped') {
      for (const dropped of event.fuses) {
        const f = this.fuses.find((item) => item.id === dropped.id);
        if (f) {
          f.collected = false;
          f.x = dropped.x;
          f.z = dropped.z;
          const g = worldToGrid(dropped.x, dropped.z);
          f.gx = g.gx;
          f.gz = g.gz;
        }
        const rig = this.assets.fuseRigs.get(dropped.id);
        if (rig) {
          rig.root.position.set(dropped.x, 0, dropped.z);
          rig.coreGroup.visible = true;
        }
      }
      this.showStatus(`${event.playerName} выронил предохранитель — его можно подобрать!`, 4.6);
    } else if (event.kind === 'crate_opened') {
      const c = this.crates.find((item) => item.id === event.crateId);
      if (c) {
        c.isOpen = true;
        c.hasBattery = event.hasBattery;
      }
      this.audio.playCrateOpen();
      if (event.playerId === this.localPlayerId) {
        this.showStatus(
          event.hasBattery
            ? 'В ящике лежит батарейка! Нажмите [E], чтобы забрать.'
            : 'Ящик пуст.',
          3.4
        );
      } else if (event.hasBattery) {
        this.showStatus(`${event.playerName} открыл ящик с батарейкой`, 2.8);
      }
    } else if (event.kind === 'crate_battery_taken') {
      const c = this.crates.find((item) => item.id === event.crateId);
      if (c) c.batteryCollected = true;
      const rig = this.assets.crateRigs.get(event.crateId);
      if (rig) rig.batteryGroup.visible = false;
      if (event.playerId === this.localPlayerId) {
        this.audio.playBatteryPickup();
        if (this.player.battery >= 90) {
          this.player.spareBatteries += 1;
          this.showStatus('Запасная батарейка убрана в карман', 3.4);
        } else {
          this.player.battery = Math.min(100, this.player.battery + 45);
          this.showStatus('Батарейка вставлена в фонарь (+45%)', 3.4);
        }
      } else {
        this.showStatus(`${event.playerName} забрал батарейку из ящика`, 2.8);
      }
    } else if (event.kind === 'door_toggled') {
      const d = this.doors.find((item) => item.id === event.doorId);
      if (d) {
        d.isOpen = event.isOpen;
        if (event.openDir !== undefined) d.openDir = event.openDir;
      }
      this.audio.playDoorCreak();
    } else if (event.kind === 'breaker_updated') {
      this.player.fusesInstalled = event.fusesInstalled;
      this.player.breakerPowered = event.breakerPowered;
      this.audio.playBreakerSpark(event.alarmTriggered);
      if (event.alarmTriggered) {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
        this.staticFlash = 0.6;
        this.showStatus('СИРЕНА! Щиток запитан — бегите к южному шлюзу!', 5.2);
      } else {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
        this.showStatus(
          `${event.playerName} установил предохранитель (${event.fusesInstalled}/${event.requiredFuses})`,
          4.0
        );
      }
    } else if (event.kind === 'player_escaped') {
      if (event.playerId === this.localPlayerId) {
        this.localEscaped = true;
        this.player.hidingLockerId = null;
        this.audio.playEscapeChord();
        this.showStatus('Вы выбрались через шлюз! Наблюдение за отрядом [Q]', 5.0);
        this.ensureSpectateTarget();
      } else {
        this.showStatus(`${event.playerName} выбрался через шлюз!`, 4.2);
      }
    } else if (event.kind === 'player_caught') {
      if (event.playerId === this.localPlayerId) {
        this.localAlive = false;
        this.player.hidingLockerId = null;
        this.player.inVent = false;
        this.player.isCrouching = false;
        this.stalker.sawPlayerEnterLocker = event.sawInLocker;
        this.activeNote = null;
        if (this.phase === 'note' || this.phase === 'map' || this.phase === 'paused' || this.phase === 'safe' || this.phase === 'tape') {
          this.phase = 'playing';
          this.audio.setPaused(false);
        }
        const reason = event.sawInLocker
          ? 'Сущность заметила или услышала вас внутри шкафа.'
          : 'Наблюдатель выследил вас в темноте.';
        this.triggerStandardScreamer(reason);
      } else {
        this.showStatus(`${event.playerName} погиб в темноте!`, 4.6);
      }
    } else if (event.kind === 'status_message') {
      this.showStatus(event.message, 3.6);
      if (event.sound === 'locked') {
        this.audio.playLockedClack();
      } else if (event.sound === 'note') {
        this.audio.playPaperRustle();
      }
    }

    this.emitSnapshot(true);
  }

  public applyCoopMatchEnded(outcome: OutcomeType, elapsedSec: number, reason: string): void {
    if (!this.isCoop) return;
    if (this.isCapturing) {
      this.coopPendingMatchEnd = { outcome, elapsedSec, reason };
      return;
    }
    this.outcome = outcome;
    this.elapsedSec = elapsedSec;
    this.deathReason = reason;
    if (outcome === 'escaped' && !this.localEscaped) {
      this.audio.playEscapeChord();
    }
    this.setPhase('gameover');
  }

  public cycleSpectate(): void {
    if (!this.isCoop || (this.localAlive && !this.localEscaped)) return;
    const candidates = this.coopPlayers.filter(
      (p) => p.id !== this.localPlayerId && p.alive && !p.escaped
    );
    if (candidates.length === 0) {
      this.spectateTargetId = null;
      this.emitSnapshot(true);
      return;
    }
    const idx = candidates.findIndex((c) => c.id === this.spectateTargetId);
    const next = candidates[(idx + 1) % candidates.length];
    this.spectateTargetId = next.id;
    this.emitSnapshot(true);
  }

  private ensureSpectateTarget(): void {
    const candidates = this.coopPlayers.filter(
      (p) => p.id !== this.localPlayerId && p.alive && !p.escaped
    );
    if (candidates.length === 0) {
      this.spectateTargetId = null;
      return;
    }
    if (!candidates.some((c) => c.id === this.spectateTargetId)) {
      this.spectateTargetId = candidates[0].id;
    }
  }

  private ensureRemoteAvatar(sync: CoopPlayerSync): void {
    const existing = this.remoteAvatars.get(sync.id);
    if (existing) {
      if (existing.rig.skin !== (sync.skin ?? 'engineer')) {
        this.scene.remove(existing.rig.root);
        existing.rig.dispose();
        const rebuilt = buildRemotePlayerRig(
          sync.name,
          sync.color,
          this.isSoftwareGl,
          sync.skin ?? 'engineer'
        );
        rebuilt.root.position.set(existing.x, getFloorBaseY(sync.floor ?? 0), existing.z);
        rebuilt.root.rotation.y = existing.yaw;
        this.scene.add(rebuilt.root);
        existing.rig = rebuilt;
      }
      existing.sync = sync;
      return;
    }
    const rig = buildRemotePlayerRig(
      sync.name,
      sync.color,
      this.isSoftwareGl,
      sync.skin ?? 'engineer'
    );
    rig.root.position.set(sync.x, getFloorBaseY(sync.floor ?? 0), sync.z);
    rig.root.rotation.y = sync.yaw;
    this.scene.add(rig.root);
    this.remoteAvatars.set(sync.id, {
      rig,
      x: sync.x,
      z: sync.z,
      yaw: sync.yaw,
      pitch: sync.pitch,
      eyeHeight: sync.eyeHeight,
      walkCycle: 0,
      sync,
    });
  }

  private sendCoopPoseNow(readingNote: boolean): void {
    if (!this.isCoop || !this.coopSend) return;
    const flashlightOn =
      this.player.flashlightOn &&
      this.player.battery > 0 &&
      isFlashlightEquipped(this.player) &&
      (this.player.consumeLockTimer ?? 0) <= 0;
    this.coopSend({
      type: 'player_pose',
      x: this.player.x,
      z: this.player.z,
      floor: this.player.floor,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      eyeHeight: this.player.eyeHeight,
      flashlightOn,
      isCrouching: this.player.isCrouching,
      isSprinting: this.player.isSprinting,
      hidingLockerId: this.player.hidingLockerId,
      noiseLevel: this.player.noiseLevel,
      noiseRadius: this.player.noiseRadius,
      readingNote,
    });
    this.lastSentPose = {
      x: this.player.x,
      z: this.player.z,
      floor: this.player.floor,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      flashlightOn,
      isCrouching: this.player.isCrouching,
      isSprinting: this.player.isSprinting,
      hidingLockerId: this.player.hidingLockerId,
      readingNote,
    };
    this.coopPoseHeartbeatAccum = 0;
  }

  private sendCoopPoseIfDirty(readingNote: boolean, forceHeartbeat: boolean): void {
    if (!this.isCoop || !this.coopSend) return;
    const prev = this.lastSentPose;
    const flashlightOn =
      this.player.flashlightOn &&
      this.player.battery > 0 &&
      isFlashlightEquipped(this.player) &&
      (this.player.consumeLockTimer ?? 0) <= 0;
    const dirty =
      forceHeartbeat ||
      !prev ||
      Math.abs(prev.x - this.player.x) > 0.015 ||
      Math.abs(prev.z - this.player.z) > 0.015 ||
      prev.floor !== this.player.floor ||
      Math.abs(prev.yaw - this.player.yaw) > 0.015 ||
      Math.abs(prev.pitch - this.player.pitch) > 0.02 ||
      prev.flashlightOn !== flashlightOn ||
      prev.isCrouching !== this.player.isCrouching ||
      prev.isSprinting !== this.player.isSprinting ||
      prev.hidingLockerId !== this.player.hidingLockerId ||
      prev.readingNote !== readingNote;
    if (dirty) {
      this.sendCoopPoseNow(readingNote);
    }
  }

  private updateRemoteAvatars(dt: number, nowSec: number): void {
    if (!this.isCoop) return;
    const isSpectating = !this.localAlive || this.localEscaped;
    const damp = Math.min(1, dt * 12);

    for (const [id, entry] of this.remoteAvatars.entries()) {
      const s = entry.sync;
      const prevX = entry.x;
      const prevZ = entry.z;

      entry.x += (s.x - entry.x) * damp;
      entry.z += (s.z - entry.z) * damp;
      entry.eyeHeight += (s.eyeHeight - entry.eyeHeight) * damp;
      entry.pitch += (s.pitch - entry.pitch) * damp;

      let dYaw = s.yaw - entry.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      entry.yaw += dYaw * damp;

      const hidden =
        !s.alive ||
        s.escaped ||
        s.hidingLockerId !== null ||
        (isSpectating && this.spectateTargetId === id);
      entry.rig.root.visible = !hidden;
      if (hidden) continue;

      const movedDist = Math.hypot(entry.x - prevX, entry.z - prevZ);
      const speed = movedDist / Math.max(dt, 0.001);
      if (speed > 0.15) {
        entry.walkCycle += movedDist * (s.isSprinting ? 3.2 : 2.5);
      }

      entry.rig.root.position.set(entry.x, getFloorBaseY(s.floor ?? 0), entry.z);
      entry.rig.root.rotation.y = entry.yaw;

      const crouchDrop = s.isCrouching ? -0.34 : 0;
      const bob = speed > 0.15 ? Math.abs(Math.sin(entry.walkCycle)) * 0.05 : Math.sin(nowSec * 1.8) * 0.01;
      entry.rig.bodyGroup.position.y = crouchDrop + bob;

      const legSwing = speed > 0.15 ? Math.sin(entry.walkCycle) * (s.isSprinting ? 0.65 : 0.42) : 0;
      entry.rig.leftLeg.rotation.x = legSwing;
      entry.rig.rightLeg.rotation.x = -legSwing;
      entry.rig.leftArm.rotation.x = -legSwing * 0.6;
      entry.rig.headGroup.rotation.x = Math.max(-0.55, Math.min(0.55, entry.pitch * 0.65));
      entry.rig.rightArm.rotation.x = Math.max(-0.6, Math.min(0.6, entry.pitch * 0.7));

      const torchOn = s.flashlightOn;
      entry.rig.beamMesh.visible = torchOn;
      entry.rig.lensMat.emissiveIntensity = torchOn ? 2.6 : 0.04;
      entry.rig.lensMat.color.setHex(torchOn ? 0xfff5dc : 0x252a2e);
      if (entry.rig.flashlightLight) {
        entry.rig.flashlightLight.intensity = torchOn ? 2.4 : 0;
      }
    }
  }

  public setPhase(next: GamePhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.keys.clear();
    this.isDraggingLook = false;

    if (
      next === 'paused' ||
      next === 'gameover' ||
      next === 'ending' ||
      next === 'title' ||
      next === 'note' ||
      next === 'notebook' ||
      next === 'map' ||
      next === 'safe' ||
      next === 'tape' ||
      next === 'cutscene'
    ) {
      this.exitPointerLockSafe();
    }
    if (next === 'note' || next === 'notebook' || next === 'safe' || next === 'tape') {
      // Reading notes/notebook, entering safe PIN, or watching VHS tapes freezes monster safely in solo mode
      this.pendingSounds.length = 0;
      if (this.isCoop) this.sendCoopPoseNow(true);
    }
    this.audio.setPaused(next === 'paused' && !this.isCoop);
    if (next !== 'playing') {
      this.audio.stopStalkerRunningSound();
    }

    if (next === 'playing') {
      this.activeNote = null;
      this.activeSafe = null;
      this.assets.handsRig.root.visible = !this.isCoop || (this.localAlive && !this.localEscaped);
      this.audio.unlock();
      if (this.isCoop) this.sendCoopPoseNow(false);
    }
    this.emitSnapshot(true);
  }

  public returnToTitle(): void {
    this.audio.stopIntroMusic(true);
    this.audio.setEndingAmbientFade(1.0);
    this.exitPointerLockSafe();
    this.keys.clear();
    this.isDraggingLook = false;
    this.resetCoopState();
    this.resetWorldEntities();
    this.syncWorldVisualsAfterReset();
    this.phase = 'title';
    this.assets.handsRig.root.visible = false;
    this.audio.setPaused(false);
    this.audio.startMenuAmbient();
    this.emitSnapshot(true);
  }

  public toggleMap(): void {
    if (this.phase === 'playing') {
      markTutorialEvent(this.tutorial, 'map_opened');
      this.setPhase('map');
    } else if (this.phase === 'map') {
      this.setPhase('playing');
    }
  }

  public closeNote(): void {
    if (this.phase === 'note') {
      this.activeNote = null;
      this.setPhase('playing');
    }
  }

  public openNotebook(): void {
    if (this.phase !== 'playing' || this.isCoop) return;
    this.audio.playNotebookToggle();
    this.setPhase('notebook');
  }

  public closeNotebook(): void {
    if (this.phase === 'notebook') {
      this.audio.playNotebookToggle();
      this.setPhase('playing');
      if (!this.isSoftwareGl) {
        this.requestPointerLockSafe();
      }
    }
  }

  public markNotebookEntryRead(entryId: string): void {
    if (!this.readNotebookEntries.includes(entryId)) {
      this.readNotebookEntries.push(entryId);
      this.callbacks.onCampaignMutation?.({ readNotebookEntryId: entryId });
      this.emitSnapshot(true);
    }
  }

  public playNotebookPageTurn(): void {
    this.audio.playNotebookPageTurn();
  }

  public closeSafeModal(): void {
    if (this.phase === 'safe') {
      this.activeSafe = null;
      this.setPhase('playing');
    }
  }

  public openVideoPlayer(tapeId?: string): void {
    if (this.phase !== 'playing' && this.phase !== 'tape') return;
    const chosenId =
      tapeId ??
      (this.activeTape && this.player.tapesCollectedIds.includes(this.activeTape.id)
        ? this.activeTape.id
        : this.player.tapesCollectedIds[0] ?? null);
    if (chosenId) {
      this.selectVideoTape(chosenId, false);
    } else {
      this.activeTape = null;
    }
    this.audio.playTapeInsert();
    this.setPhase('tape');
  }

  public selectVideoTape(tapeId: string, playSound = true): void {
    if (!this.player.tapesCollectedIds.includes(tapeId)) return;
    const def = getVideoTapeById(tapeId);
    if (!def) return;
    this.activeTape = def;
    if (!this.player.tapesWatchedIds.includes(tapeId)) {
      this.player.tapesWatchedIds.push(tapeId);
    }
    if (playSound) this.audio.playTapeInsert();
    this.emitSnapshot(true);
  }

  public closeVideoPlayer(): void {
    if (this.phase === 'tape') {
      this.setPhase('playing');
      if (!this.isSoftwareGl) {
        this.requestPointerLockSafe();
      }
    }
  }

  public selectInventorySlot(index: number): void {
    if (this.phase !== 'playing' || this.isCapturing) return;
    const wasOn = this.player.flashlightOn;
    if (!selectPlayerInventorySlot(this.player, index)) return;
    if (wasOn && !this.player.flashlightOn) {
      this.audio.playFlashlightClick(false);
    }
    this.emitSnapshot(true);
  }

  private launchBottleProjectile(mode: 'throw' | 'drop', noiseBurst?: SoundStimulus): void {
    const floorY = getFloorBaseY(this.player.floor);
    const state = createLaunchedBottle(this.player, mode, floorY);
    let visualIdx = this.assets.bottlePool.findIndex((b) => !b.active);
    if (visualIdx < 0) visualIdx = 0;
    const vis = this.assets.bottlePool[visualIdx];
    vis.active = true;
    vis.root.visible = true;
    vis.root.position.set(state.x, state.y, state.z);
    vis.root.rotation.set(state.rotX, state.rotY, state.rotZ);
    this.activeBottles.push({ state, visualIdx, noiseBurst });
  }

  private spawnGlassShardBurst(x: number, y: number, z: number, floorY: number): void {
    let spawned = 0;
    for (let i = 0; i < this.assets.shardPool.length && spawned < 10; i++) {
      const s = this.assets.shardPool[i];
      if (s.active) continue;
      const angle = (spawned / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = 1.4 + Math.random() * 2.4;
      s.active = true;
      s.floorY = floorY + 0.014;
      s.life = 2.4;
      s.vx = Math.cos(angle) * speed;
      s.vy = 1.2 + Math.random() * 2.6;
      s.vz = Math.sin(angle) * speed;
      s.vRotX = (Math.random() - 0.5) * 18;
      s.vRotY = (Math.random() - 0.5) * 18;
      s.vRotZ = (Math.random() - 0.5) * 18;
      s.mesh.position.set(x, y + 0.02, z);
      s.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      s.mesh.scale.setScalar(0.85 + Math.random() * 0.55);
      s.mesh.visible = true;
      spawned += 1;
    }
  }

  private stepBottleProjectilesAndShards(dt: number): void {
    for (let i = this.activeBottles.length - 1; i >= 0; i--) {
      const entry = this.activeBottles[i];
      const step = stepLaunchedBottle(entry.state, this.doors, dt);
      const vis = this.assets.bottlePool[entry.visualIdx];
      if (step.justShattered) {
        if (vis) {
          vis.active = false;
          vis.root.visible = false;
        }
        this.spawnGlassShardBurst(
          step.impactX,
          step.impactY,
          step.impactZ,
          getFloorBaseY(step.floor)
        );
        this.audio.playGlassBreak();
        this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.18);
        this.showStatus('Бутылка разбилась вдребезги! Грохот отвлечёт тварь.', 3.4);
        const burst = entry.noiseBurst ?? {
          x: step.impactX,
          z: step.impactZ,
          floor: step.floor,
          radius: 26,
          priority: 'distraction' as const,
        };
        const impactNoise: SoundStimulus = {
          x: step.impactX,
          z: step.impactZ,
          floor: step.floor,
          radius: burst.radius,
          priority: burst.priority,
        };
        if (this.isCoop) {
          this.coopSend?.({
            type: 'player_noise',
            x: impactNoise.x,
            z: impactNoise.z,
            radius: impactNoise.radius,
            priority: impactNoise.priority,
          });
        } else {
          this.pendingSounds.push(impactNoise);
        }
        this.activeBottles.splice(i, 1);
      } else if (vis) {
        vis.root.position.set(entry.state.x, entry.state.y, entry.state.z);
        vis.root.rotation.set(entry.state.rotX, entry.state.rotY, entry.state.rotZ);
      }
    }

    for (const s of this.assets.shardPool) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      if (s.mesh.position.y > s.floorY || s.vy > 0) {
        s.vy -= 14.8 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += s.vRotX * dt;
        s.mesh.rotation.y += s.vRotY * dt;
        s.mesh.rotation.z += s.vRotZ * dt;
        if (s.mesh.position.y <= s.floorY) {
          s.mesh.position.y = s.floorY;
          if (Math.abs(s.vy) > 1.1) {
            s.vy = Math.abs(s.vy) * 0.28;
            s.vx *= 0.45;
            s.vz *= 0.45;
          } else {
            s.vy = 0;
            s.vx = 0;
            s.vz = 0;
          }
        }
      }
      if (s.life < 0.4) {
        s.mesh.scale.setScalar(Math.max(0.05, s.life / 0.4));
      }
    }
  }

  public useInventorySlot(index?: number): void {
    if (this.phase !== 'playing' || this.isCapturing) return;
    if (this.isCoop && (!this.localAlive || this.localEscaped)) return;
    if (typeof index === 'number' && index >= 0 && index < MAX_INVENTORY_SLOTS) {
      selectPlayerInventorySlot(this.player, index);
    }
    const res = useSelectedInventoryItem(this.player);
    if (res.bottleLaunch) {
      this.launchBottleProjectile(res.bottleLaunch.mode, res.noiseBurst);
      this.showStatus('Вы бросили стеклянную бутылку!', 2.2);
      this.emitSnapshot(true);
      return;
    }
    if (res.statusMessage) this.showStatus(res.statusMessage, 3.6);
    if (res.soundEvent === 'flashlight') {
      markTutorialEvent(this.tutorial, 'flashlight_used');
      this.audio.playFlashlightClick(this.player.flashlightOn);
    } else if (res.soundEvent === 'battery') {
      this.audio.playBatteryPickup();
    } else if (res.soundEvent === 'eat') {
      this.audio.playEatCrunch();
    } else if (res.soundEvent === 'drink') {
      this.audio.playEnergyCanOpen();
    } else if (res.soundEvent === 'glass_break') {
      this.audio.playGlassBreak();
      this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.16);
    } else if (res.soundEvent === 'locked') {
      this.audio.playLockedClack();
    }
    if (res.noiseBurst) {
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_noise',
          x: res.noiseBurst.x,
          z: res.noiseBurst.z,
          radius: res.noiseBurst.radius,
          priority: res.noiseBurst.priority,
        });
      } else {
        this.pendingSounds.push(res.noiseBurst);
      }
    }
    this.emitSnapshot(true);
  }

  public dropInventorySlot(index?: number): void {
    if (this.phase !== 'playing' || this.isCapturing) return;
    if (this.isCoop && (!this.localAlive || this.localEscaped)) return;
    if (typeof index === 'number' && index >= 0 && index < MAX_INVENTORY_SLOTS) {
      selectPlayerInventorySlot(this.player, index);
    }
    const res = dropSelectedInventoryItem(this.player);
    if (res.bottleLaunch) {
      this.launchBottleProjectile(res.bottleLaunch.mode, res.noiseBurst);
      this.showStatus('Бутылка выскользнула из рук...', 2.0);
      this.emitSnapshot(true);
      return;
    }
    if (res.statusMessage) this.showStatus(res.statusMessage, 3.4);
    if (res.soundEvent === 'glass_break') {
      this.audio.playGlassBreak();
      this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.16);
    } else if (res.droppedItem) {
      this.audio.playLockerClank();
    } else {
      this.audio.playLockedClack();
    }
    if (res.noiseBurst) {
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_noise',
          x: res.noiseBurst.x,
          z: res.noiseBurst.z,
          radius: res.noiseBurst.radius,
          priority: res.noiseBurst.priority,
        });
      } else {
        this.pendingSounds.push(res.noiseBurst);
      }
    }
    this.emitSnapshot(true);
  }

  public playKeypadBeep(): void {
    this.audio.playKeypadBeep(true);
  }

  public submitSafeCode(enteredCode: string): { unlocked: boolean; message: string } {
    if (!this.codeSafe) {
      return { unlocked: false, message: 'Сейф недоступен.' };
    }
    const res = tryUnlockCodeSafe(this.codeSafe, enteredCode);
    if (res.unlocked) {
      this.audio.playSafeOpen();
      this.showStatus(res.statusMessage, 4.8);
      if (this.assets.codeSafeRig) {
        this.assets.codeSafeRig.ledMat.color.setHex(0x22c55e);
        this.assets.codeSafeRig.ledMat.emissive.setHex(0x16a34a);
      }
      this.activeSafe = null;
      this.setPhase('playing');
      return { unlocked: true, message: res.statusMessage };
    }
    this.audio.playKeypadBeep(false);
    return { unlocked: false, message: res.statusMessage };
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    } else if (
      this.phase === 'map' ||
      this.phase === 'note' ||
      this.phase === 'notebook' ||
      this.phase === 'safe' ||
      this.phase === 'tape'
    ) {
      this.activeNote = null;
      this.activeSafe = null;
      this.setPhase('playing');
    }
  }

  public requestPointerLockSafe(): void {
    try {
      if (this.phase === 'playing' && document.pointerLockElement !== this.renderer.domElement) {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignore
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  private showStatus(msg: string, duration = 3.8): void {
    this.statusMessage = msg;
    this.statusTimer = duration;
  }

  private triggerInteract(): void {
    if (this.phase !== 'playing' || this.isCapturing) return;
    if (this.isCoop && (!this.localAlive || this.localEscaped)) return;

    const extraInteract = {
      keys: this.keysEntities,
      codeSafe: this.codeSafe,
      ventKeycard: this.ventKeycard,
      pickups: this.pickups,
      distractions: this.distractions,
      ventGrates: this.ventGrates,
      unlockedNotebookCount: this.isCoop ? 0 : this.unlockedNotebookEntries,
      chapterConfig: this.isCoop ? undefined : this.chapterConfig,
    };

    const target = findBestInteractTarget(
      this.player,
      this.fuses,
      this.notes,
      this.doors,
      this.lockers,
      this.crates,
      this.difficulty,
      extraInteract
    );
    if (!target) return;

    // Timed hold-[E] fuse installation runs continuously inside stepGameplay()
    if (target.kind === 'breaker' && target.holdAction) {
      const sec = getFuseInstallDuration(this.difficulty, extraInteract.chapterConfig);
      this.showStatus(`Удерживайте [E] ${sec} сек., чтобы установить предохранитель`, 2.2);
      return;
    }

    // In Online Co-op: fuses, crates, doors, breaker & exit are server-authoritative!
    if (
      this.isCoop &&
      target.kind !== 'note' &&
      target.kind !== 'notebook' &&
      target.kind !== 'vent_grate' &&
      target.kind !== 'locker' &&
      target.kind !== 'key' &&
      target.kind !== 'safe' &&
      target.kind !== 'keycard' &&
      target.kind !== 'airlock_reader' &&
      target.kind !== 'pickup' &&
      target.kind !== 'distraction' &&
      target.kind !== 'video_player'
    ) {
      this.coopSend?.({
        type: 'player_interact',
        kind: target.kind,
        id: target.id,
      });
      return;
    }

    const res = applyInteraction(
      target,
      this.player,
      this.stalker,
      this.fuses,
      this.notes,
      this.doors,
      this.lockers,
      this.crates,
      this.difficulty,
      extraInteract
    );

    if (res.noiseBurst) {
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_noise',
          x: res.noiseBurst.x,
          z: res.noiseBurst.z,
          radius: res.noiseBurst.radius,
          priority: res.noiseBurst.priority,
        });
      } else {
        this.pendingSounds.push(res.noiseBurst);
      }
    }
    if (res.statusMessage) this.showStatus(res.statusMessage, 4.4);

    if (target.kind === 'pickup') {
      const pk = this.pickups.find((p) => p.id === target.id);
      if (pk?.collected) {
        const pRig = this.assets.pickupRigs.get(target.id);
        if (pRig) pRig.root.visible = false;
      }
    }

    if (res.soundEvent === 'fuse') {
      this.audio.playFusePickup();
      const rig = this.assets.fuseRigs.get(target.id);
      if (rig) rig.coreGroup.visible = false;
    } else if (res.soundEvent === 'key') {
      this.audio.playKeyPickup();
      const mesh = this.assets.keyMeshes.get(target.id);
      if (mesh) mesh.visible = false;
    } else if (res.soundEvent === 'keycard') {
      this.audio.playKeyPickup();
      if (target.kind === 'keycard' && this.assets.ventKeycardMesh) {
        this.assets.ventKeycardMesh.visible = false;
      } else if (target.kind === 'safe' && this.assets.codeSafeRig) {
        this.assets.codeSafeRig.keycardGroup.visible = false;
      }
    } else if (res.soundEvent === 'unlock') {
      this.audio.playLockUnlock();
      this.audio.playDoorCreak();
      const dRig = this.assets.doorRigs.get(target.id);
      if (dRig) dRig.padlockGroup.visible = false;
    } else if (res.soundEvent === 'crate_open') {
      this.audio.playCrateOpen();
    } else if (res.soundEvent === 'battery') {
      this.audio.playBatteryPickup();
      const rig = this.assets.crateRigs.get(target.id);
      if (rig) rig.batteryGroup.visible = false;
    } else if (res.soundEvent === 'item_pickup') {
      this.audio.playItemPickup();
    } else if (res.soundEvent === 'tape_pickup') {
      this.audio.playTapeInsert();
    } else if (res.soundEvent === 'tv_toggle') {
      this.audio.playTvStaticBurst();
    } else if (res.soundEvent === 'radio_toggle') {
      this.audio.playRadioBroadcast();
    } else if (res.soundEvent === 'glass_break') {
      this.audio.playGlassBreak();
      this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.16);
    } else if (res.soundEvent === 'note') {
      this.audio.playPaperRustle();
    } else if (res.soundEvent === 'door') {
      this.audio.playDoorCreak();
    } else if (res.soundEvent === 'locker') {
      this.audio.playLockerClank();
      markTutorialEvent(this.tutorial, 'hid_in_locker');
      if (this.isCoop) this.sendCoopPoseNow(false);
    } else if (res.soundEvent === 'breaker_insert') {
      this.audio.playBreakerSpark(false);
      markTutorialEvent(this.tutorial, 'installed_fuse');
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
    } else if (res.soundEvent === 'breaker_alarm') {
      this.audio.playBreakerSpark(true);
      markTutorialEvent(this.tutorial, 'installed_fuse');
      markTutorialEvent(this.tutorial, 'powered_breaker');
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      this.staticFlash = 0.6;
    } else if (res.soundEvent === 'grate_remove') {
      this.audio.playGrateRemove();
      this.cameraTrauma = Math.min(0.42, this.cameraTrauma + 0.14);
      if (!this.isCoop && !this.persistedRemovedGrates.includes(target.id)) {
        this.persistedRemovedGrates.push(target.id);
        this.callbacks.onCampaignMutation?.({ removedVentGrateId: target.id });
      }
    } else if (res.soundEvent === 'keycard_accepted') {
      this.audio.playKeypadBeep(true);
    } else if (res.soundEvent === 'locked') {
      this.audio.playLockedClack();
    }

    if (res.openedNotebook) {
      this.openNotebook();
      return;
    }

    if (res.openedNote) {
      this.activeNote = res.openedNote;
      this.setPhase('note');
      return;
    }

    if (res.openedSafe) {
      this.activeSafe = res.openedSafe;
      this.setPhase('safe');
      return;
    }

    if (res.openedVideoPlayer) {
      this.openVideoPlayer();
      return;
    }

    if (res.escaped) {
      this.audio.stopStalkerRunningSound();
      if (!this.isCoop && this.chapter !== 4) {
        // Nights 1-3 ONLY: 5-phase exit intercept (open exit -> step out -> approach -> 2s eye contact -> head grab -> drag to Dispatch -> blackout)
        if (!this.isCapturing) {
          this.player.hidingLockerId = null;
          this.player.inVent = false;
          this.player.isCrouching = false;
          startCaptureSequence(this.captureSeq, {
            variant: 'exit_intercept',
            playerX: this.player.x,
            playerY: this.player.y,
            playerZ: this.player.z,
            playerFloor: this.player.floor,
            playerYaw: this.player.yaw,
            playerPitch: this.player.pitch,
            stalkerX: EXIT_BULKHEAD_POS.x,
            stalkerY: 0,
            stalkerZ: EXIT_BULKHEAD_POS.z - 5.8,
            stalkerFloor: 0,
            stalkerYaw: 0,
            doors: this.doors,
            obstacles: this.getObstacleContextForCollision(false),
            deathReason:
              'Гермошлюз открылся — но Сущность настигла вас прямо у порога и утащила обратно в Диспетчерскую. Следующий ярус открыт.',
          });
          this.captureMode = 'exit_intercept';
          this.isCapturing = true;
          this.debugFreezeJumpscareSec = null;
          this.captureDragStepTimer = 0;
          this.captureExitNightAirFired = false;
          this.captureExitStepFired = false;
          this.bloodSplatter = 0;
          this.jumpscareFlash = 0;
          this.audio.playDoorCreak();
          this.exitPointerLockSafe();
          this.emitSnapshot(true);
        }
        return;
      }
      this.audio.playEscapeChord();
      if (startGoodExitEnding(this.ending, this.isCoop ? 4 : this.chapter)) {
        this.setPhase('ending');
      } else {
        this.outcome = 'escaped';
        this.setPhase('gameover');
      }
      return;
    }

    this.emitSnapshot(true);
  }

  // --- Event Listeners ---

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (
      (this.phase === 'playing' || this.phase === 'cutscene') &&
      (code === 'Space' || code === 'Tab' || code.startsWith('Arrow'))
    ) {
      e.preventDefault();
    }
    if (
      this.phase === 'playing' &&
      e.ctrlKey &&
      (code === 'KeyR' ||
        code === 'KeyF' ||
        code === 'KeyS' ||
        code === 'KeyA' ||
        code === 'KeyD' ||
        code === 'KeyE' ||
        code === 'KeyP' ||
        code === 'Tab')
    ) {
      e.preventDefault();
    }
    if (this.phase === 'map' && code === 'Tab') {
      e.preventDefault();
    }
    if (e.repeat) return;

    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    const isTypingInField =
      activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

    if (this.phase === 'ending') {
      if (code === 'KeyN' && !isTypingInField) {
        this.toggleMuted();
      } else if (code === 'Space' || code === 'Escape' || code === 'Enter') {
        e.preventDefault();
        this.skipEnding();
      }
      return;
    }

    if (this.phase === 'cutscene') {
      if (code === 'KeyN' && !isTypingInField) {
        this.toggleMuted();
      } else if (code === 'Space' || code === 'Escape' || code === 'Enter') {
        e.preventDefault();
        this.skipCutscene();
      }
      return;
    }

    if (this.phase === 'title') {
      this.audio.unlock();
      this.audio.startMenuAmbient();
      if (code === 'Enter' || code === 'Space') {
        // Only auto-start on Enter/Space if no dialog modal (settings/feedback/prologue) is open
        if (!document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          this.audio.playMenuUiSound();
          if (this.callbacks.onRequestStartDifficulty) {
            this.callbacks.onRequestStartDifficulty();
          } else {
            this.startCutscene(this.chapter, false);
          }
        }
      }
      return;
    }

    if (isTypingInField) return;

    if (code === 'KeyN') {
      this.toggleMuted();
      return;
    }

    if (code === 'KeyV' && this.phase === 'playing') {
      this.toggleTutorialHidden();
      return;
    }

    if (
      code === 'KeyK' &&
      this.phase === 'playing' &&
      !this.isCapturing &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      this.toggleHudHidden();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'safe' && code === 'Escape') {
        e.preventDefault();
        this.closeSafeModal();
        return;
      }
      if (this.phase === 'tape' && code === 'Escape') {
        e.preventDefault();
        this.closeVideoPlayer();
        return;
      }
      if (this.phase === 'note' && code === 'Escape') {
        e.preventDefault();
        this.closeNote();
        return;
      }
      if (this.phase === 'notebook' && code === 'Escape') {
        e.preventDefault();
        this.closeNotebook();
        return;
      }
      if (this.phase === 'map' && code === 'Escape') {
        e.preventDefault();
        this.toggleMap();
        return;
      }
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if ((code === 'Tab' || code === 'KeyM') && (this.phase === 'playing' || this.phase === 'map')) {
      e.preventDefault();
      this.toggleMap();
      return;
    }

    if (this.phase === 'note' && code === 'KeyE') {
      this.closeNote();
      return;
    }
    if (this.phase === 'notebook' && code === 'KeyE') {
      this.closeNotebook();
      return;
    }

    if (this.phase !== 'playing') return;

    this.keys.add(code);

    if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyE') {
      this.triggerInteract();
    } else if (code === 'KeyC') {
      if (!e.repeat) {
        this.crouchToggled = !this.crouchToggled;
        if (this.crouchToggled) markTutorialEvent(this.tutorial, 'crouched');
      }
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!e.repeat) {
        const curGrid = worldToGrid(this.player.x, this.player.z);
        const inVentNow = getTileKind(curGrid.gx, curGrid.gz) === 'vent';
        if (!inVentNow && this.crouchToggled) {
          this.crouchToggled = false;
        }
      }
    } else if (code === 'ControlLeft' || code === 'ControlRight') {
      this.showStatus('Для приседа нажмите [C] (Ctrl+W закрывает вкладку браузера!)', 4.2);
    } else if (code === 'Digit1') {
      this.selectInventorySlot(0);
    } else if (code === 'Digit2') {
      this.selectInventorySlot(1);
    } else if (code === 'Digit3') {
      this.selectInventorySlot(2);
    } else if (code === 'Digit4') {
      this.selectInventorySlot(3);
    } else if (code === 'Digit5') {
      this.selectInventorySlot(4);
    } else if (code === 'KeyQ') {
      if (this.isCoop && (!this.localAlive || this.localEscaped)) {
        this.cycleSpectate();
      } else {
        this.useInventorySlot();
      }
    } else if (code === 'KeyR') {
      if (!e.repeat) {
        const res = tryRechargeFlashlightWithBattery(this.player);
        if (res.recharged) {
          this.audio.playBatteryPickup();
          markTutorialEvent(this.tutorial, 'flashlight_used');
        } else {
          this.audio.playLockedClack();
        }
        this.showStatus(res.statusMessage, 3.0);
        this.emitSnapshot(true);
      }
    } else if (code === 'KeyG') {
      this.dropInventorySlot();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.isCapturing) return;

    const sensitivity = 0.0022;
    if (this.pointerLocked) {
      this.applyLookDelta(e.movementX * sensitivity, e.movementY * sensitivity);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.applyLookDelta(dx * sensitivity * 1.4, dy * sensitivity * 1.4);
    }
  };

  private applyLookDelta(dYaw: number, dPitch: number): void {
    if (this.player.hidingLockerId) {
      const locker = this.lockers.find((l) => l.id === this.player.hidingLockerId);
      if (locker) {
        const nextYaw = this.player.yaw - dYaw;
        let rel = nextYaw - locker.facingYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        rel = Math.max(-0.42, Math.min(0.42, rel));
        this.player.yaw = locker.facingYaw + rel;
      }
      this.player.pitch = Math.max(-0.28, Math.min(0.28, this.player.pitch - dPitch));
      return;
    }
    this.player.yaw -= dYaw;
    this.player.pitch = Math.max(-1.22, Math.min(1.22, this.player.pitch - dPitch));
  }

  private onPointerDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    // Right-click also conveniently toggles flashlight ON/OFF
    if (e.button === 2) {
      e.preventDefault();
      this.toggleFlashlight();
      return;
    }
    if (e.button !== 0) return;

    if (!this.pointerLocked) {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (!this.isSoftwareGl) {
        this.requestPointerLockSafe();
      }
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
  };

  private onPointerUp = (): void => {
    this.isDraggingLook = false;
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitSnapshot(true);
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.isDraggingLook = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isDraggingLook = false;
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onContextRestored = (): void => {
    if (!this.destroyed && this.assets) {
      this.handleResize();
    }
  };

  private onGlobalTitleGesture = (): void => {
    if (this.destroyed || this.phase !== 'title') return;
    this.audio.unlock();
    this.audio.startMenuAmbient();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing' || this.isCapturing || this.player.hidingLockerId !== null) return;
    if (Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const nowMs = performance.now();
    if (nowMs - this.lastWheelSwitchMs < 45) return;
    this.lastWheelSwitchMs = nowMs;
    const dir = e.deltaY > 0 ? 1 : -1;
    const nextSlot = (this.player.selectedSlot + dir + MAX_INVENTORY_SLOTS) % MAX_INVENTORY_SLOTS;
    this.selectInventorySlot(nextSlot);
  };

  private bindEvents(): void {
    window.addEventListener('pointerdown', this.onGlobalTitleGesture, { passive: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onPointerUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onPointerDown);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const qSpec =
      GRAPHICS_QUALITY_CONFIG[this.graphics.qualityPreset] ?? GRAPHICS_QUALITY_CONFIG.medium;
    const effDpr = this.isSoftwareGl
      ? 1
      : Math.max(0.5, Math.min(window.devicePixelRatio || 1, qSpec.maxPixelRatio) * qSpec.renderScale);
    this.renderer.setPixelRatio(effDpr);
    this.renderer.setSize(w, h);
    if (this.postRT) {
      this.postRT.setSize(
        Math.max(1, Math.floor(w * effDpr)),
        Math.max(1, Math.floor(h * effDpr))
      );
    }
    if (this.assets && !this.destroyed) {
      this.renderFrame(performance.now() * 0.001);
    }
  }

  // --- Main Render Loop ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 120);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 120);
    }
  }

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private renderFrame(nowSec: number): void {
    const qSpec =
      GRAPHICS_QUALITY_CONFIG[this.graphics.qualityPreset] ?? GRAPHICS_QUALITY_CONFIG.medium;
    if (
      !this.isSoftwareGl &&
      (qSpec.postProcessEnabled || this.player.eyeInjured) &&
      this.postRT &&
      this.postScene &&
      this.postCamera &&
      this.postMaterial
    ) {
      try {
        this.postMaterial.uniforms.uTime.value = nowSec;
        const dynamicChroma =
          (this.graphics.chromaticAberration ? 0.55 : 0) +
          this.jumpscareFlash * 2.4;
        this.postMaterial.uniforms.uChromatic.value = dynamicChroma;
        this.postMaterial.uniforms.uEyeBlur.value = this.player.eyeInjured ? 1.0 : 0.0;

        this.renderer.setRenderTarget(this.postRT);
        this.renderer.render(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.postScene, this.postCamera);
        return;
      } catch {
        // Fall back directly to standard rendering if post-processing fails on driver
        this.renderer.setRenderTarget(null);
        this.postRT.dispose();
        this.postMaterial.dispose();
        this.postRT = null;
        this.postScene = null;
        this.postCamera = null;
        this.postMaterial = null;
        this.applyGraphicsSettings(this.graphics);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private tick = (): void => {
    if (this.destroyed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const soloOverlayPaused =
      !this.isCoop &&
      !this.debugTurnaround &&
      (this.phase === 'note' ||
        this.phase === 'notebook' ||
        this.phase === 'map' ||
        this.phase === 'tape' ||
        this.phase === 'safe' ||
        this.phase === 'paused' ||
        this.phase === 'gameover');

    try {
      if (this.phase === 'title') {
        this.stepTitleTour(dt);
      } else if (this.phase === 'cutscene') {
        this.stepCutscene(dt);
      } else if (this.phase === 'ending') {
        this.stepEnding(dt, nowMs * 0.001);
      } else if (this.phase === 'playing') {
        this.stepGameplay(dt);
      } else {
        // During 'note', 'map', 'paused', 'gameover': in solo everything freezes safely;
        // in co-op, keep remote teammates & doors visually animated and heartbeat readingNote state!
        this.pendingSounds.length = 0;
        if (this.isCoop && this.phase !== 'gameover') {
          this.updateRemoteAvatars(dt, nowMs * 0.001);
          const sDamp = Math.min(1, dt * 12);
          this.stalker.x += (this.coopStalkerTargetX - this.stalker.x) * sDamp;
          this.stalker.z += (this.coopStalkerTargetZ - this.stalker.z) * sDamp;
          this.assets.stalkerRig.root.position.set(this.stalker.x, this.stalker.y, this.stalker.z);
          this.assets.stalkerRig.root.rotation.y = this.stalker.yaw;
          this.applyStalkerPoseVisual(
            dt,
            this.stalker.stance,
            this.stalker.phase,
            this.stalker.wallNormal,
            this.stalker.climbProgress,
            this.stalker.climbWallNormal,
            this.stalker.climbSide,
            this.stalker.climbDropFast,
            this.stalker.walkCycle,
            nowMs * 0.001,
            this.stalker.emInterference,
            this.stalker.phase === 'hunt',
            false
          );
          for (const d of this.doors) {
            d.openAmount = stepDoorOpenAmount(d.openAmount, d.isOpen, dt);
            const rig = this.assets.doorRigs.get(d.id);
            if (rig) rig.pivot.rotation.y = getDoorSwingAngle(d.openAmount, d.openDir ?? 1);
          }
          this.coopPoseSendAccum += dt;
          if (this.coopPoseSendAccum >= 0.25) {
            this.coopPoseSendAccum = 0;
            this.sendCoopPoseNow(this.phase === 'note');
          }
          this.hudEmitAccum += dt;
          if (this.hudEmitAccum >= 0.2) {
            this.hudEmitAccum = 0;
            this.emitSnapshot(false);
          }
        }
        if (!soloOverlayPaused) {
          this.updateVisualWorld(dt, nowMs * 0.001);
        }
      }

      if (!soloOverlayPaused) {
        this.renderFrame(nowMs * 0.001);
      }
    } catch (err) {
      console.error('Korpus-4 tick error:', err);
      this.callbacks.onRuntimeError?.(
        err instanceof Error ? err.message : 'Ошибка рендеринга 3D-сцены.'
      );
      return;
    }

    if (soloOverlayPaused) {
      this.frameId = window.setTimeout(this.tick, 140);
    } else {
      this.scheduleNextFrame();
    }
  };

  /**
   * Keeps the background scene calm & low-cost while the full-screen cinematic intro plays.
   */
  private stepCutscene(dt: number): void {
    this.cutsceneStepTimer += dt;
    this.titleClock += dt;
    this.assets.handsRig.root.visible = false;
    this.jumpscareLight.intensity = 0;
    this.jumpscareRimLight.intensity = 0;
    this.audio.stopStalkerRunningSound();
  }

  private initDispatchCrtScene(): void {
    if (!this.crtRenderTarget) {
      this.crtRenderTarget = new THREE.WebGLRenderTarget(512, 384, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.UnsignedByteType,
      });
    }
    if (!this.crtScene) {
      const s = new THREE.Scene();
      s.background = new THREE.Color(0x040b09);
      s.fog = new THREE.FogExp2(0x040b09, 0.14);

      const hemi = new THREE.HemisphereLight(0x3a645a, 0x050908, 0.55);
      s.add(hemi);

      const keyLight = new THREE.PointLight(0xa4e2ce, 4.6, 8.5, 1.4);
      keyLight.position.set(0.45, 2.35, -1.35);
      const rimLight = new THREE.PointLight(0xc93b32, 2.6, 7.5, 1.45);
      rimLight.position.set(-0.95, 1.75, 1.15);
      s.add(keyLight, rimLight);
      this.crtKeyLight = keyLight;
      this.crtRimLight = rimLight;

      // Dim concrete bunker surveillance alcove behind the operator rig
      const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x202c29,
        roughness: 0.9,
        metalness: 0.08,
      });
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x131a18,
        roughness: 0.85,
        metalness: 0.12,
      });
      const pipeMat = new THREE.MeshStandardMaterial({
        color: 0x3b2f28,
        roughness: 0.65,
        metalness: 0.52,
      });

      const floorGeo = new THREE.PlaneGeometry(4.4, 4.8);
      const wallBackGeo = new THREE.BoxGeometry(4.4, 3.1, 0.2);
      const wallSideGeo = new THREE.BoxGeometry(0.2, 3.1, 4.8);
      const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 3.0, 10);
      this.crtDisposables.push(
        concreteMat,
        floorMat,
        pipeMat,
        floorGeo,
        wallBackGeo,
        wallSideGeo,
        pipeGeo
      );

      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      const backWall = new THREE.Mesh(wallBackGeo, concreteMat);
      backWall.position.set(0, 1.55, 1.55);
      const leftWall = new THREE.Mesh(wallSideGeo, concreteMat);
      leftWall.position.set(-1.65, 1.55, -0.35);
      const rightWall = new THREE.Mesh(wallSideGeo, concreteMat);
      rightWall.position.set(1.65, 1.55, -0.35);
      const pipeA = new THREE.Mesh(pipeGeo, pipeMat);
      pipeA.position.set(-1.32, 1.5, 1.28);
      const pipeB = new THREE.Mesh(pipeGeo, pipeMat);
      pipeB.position.set(1.22, 1.5, 1.28);
      s.add(floor, backWall, leftWall, rightWall, pipeA, pipeB);

      const cam = new THREE.PerspectiveCamera(42, 512 / 384, 0.1, 20);
      cam.position.set(0.08, 1.48, -2.05);
      cam.lookAt(0, 1.24, 0);
      s.add(cam);

      // Subtle CRT camera OSD + scanline overlay anchored neatly in front of offscreen camera
      const osdCanvas = document.createElement('canvas');
      osdCanvas.width = 512;
      osdCanvas.height = 384;
      const osdCtx = osdCanvas.getContext('2d');
      const osdTex = new THREE.CanvasTexture(osdCanvas);
      osdTex.colorSpace = THREE.SRGBColorSpace;
      const osdMat = new THREE.MeshBasicMaterial({
        map: osdTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      });
      // Exact frustum size at z = -0.32 for fov = 42deg, aspect = 4/3
      const dist = 0.32;
      const planeH = 2 * dist * Math.tan((42 * Math.PI) / 360);
      const planeW = planeH * (512 / 384);
      const osdGeo = new THREE.PlaneGeometry(planeW, planeH);
      const osdMesh = new THREE.Mesh(osdGeo, osdMat);
      osdMesh.position.set(0, 0, -dist);
      osdMesh.renderOrder = 999;
      cam.add(osdMesh);

      this.crtDisposables.push(osdTex, osdMat, osdGeo);
      this.crtScene = s;
      this.crtCamera = cam;
      this.crtOsdCanvas = osdCanvas;
      this.crtOsdCtx = osdCtx;
      this.crtOsdTex = osdTex;
      this.crtOsdMat = osdMat;
    }

    if (!this.crtPlayerRig && this.crtScene) {
      const rig = buildArticulatedProtagonistRig(
        'ОПЕРАТОР-К4',
        '#D4A43E',
        this.isSoftwareGl,
        this.playerSkin
      );
      rig.labelSprite.visible = false;
      rig.root.position.set(0, 0, 0);
      rig.root.rotation.y = 0.34;
      rig.beamMesh.visible = false;
      rig.lensMat.emissiveIntensity = 0.68;
      this.crtScene.add(rig.root);
      this.crtPlayerRig = rig;
      this.crtLastSkin = this.playerSkin;
    }
  }

  private drawDispatchCrtEndingFeed(progress: number, signalLost: boolean, nowSec: number): void {
    this.initDispatchCrtScene();
    if (!this.crtRenderTarget || !this.crtScene || !this.crtCamera || !this.crtPlayerRig) return;

    const minStep = this.isSoftwareGl ? 0.065 : 0.032;
    if (!signalLost && this.crtFeedLastDraw > 0 && nowSec - this.crtFeedLastDraw < minStep) {
      return;
    }
    this.crtFeedLastDraw = nowSec;

    // Update live anatomical 3D operator pose inside the surveillance feed
    const pClamped = THREE.MathUtils.clamp(progress, 0, 1);
    const rig = this.crtPlayerRig;
    rig.root.visible = !signalLost;
    rig.beamMesh.visible = false;
    animateArticulatedProtagonist(rig, nowSec, pClamped);

    if (this.crtKeyLight && this.crtRimLight) {
      const flick = Math.sin(nowSec * 18.7) * Math.sin(nowSec * 7.3) > 0.86 ? 0.48 : 1.0;
      this.crtKeyLight.intensity = (signalLost ? 0.15 : 5.2) * flick;
      this.crtRimLight.intensity = signalLost ? 0.05 : 2.8 + pClamped * 1.5;
    }

    // Subtle analog CRT HUD banner + scanlines overlay on top of the live 3D render
    if (this.crtOsdCtx && this.crtOsdTex) {
      const ctx = this.crtOsdCtx;
      const W = 512;
      const H = 384;
      ctx.clearRect(0, 0, W, H);
      if (signalLost) {
        ctx.fillStyle = 'rgba(3, 5, 4, 0.94)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(195, 224, 212, 0.45)';
        ctx.fillRect(0, H * 0.5 - 1.5, W, 3);
      } else {
        ctx.fillStyle = 'rgba(4, 12, 9, 0.68)';
        ctx.fillRect(14, 14, 484, 54);
        ctx.fillStyle = '#b4f0d8';
        ctx.font = 'bold 16px "IBM Plex Mono", monospace';
        ctx.fillText('КАМ-К4 · КОРПУС 4 · ВИДЕОКОНТРОЛЬ', 24, 37);
        ctx.fillStyle = '#f2c864';
        ctx.font = 'bold 12px "IBM Plex Mono", monospace';
        ctx.fillText('ОПЕРАТОР В СЕКТОРЕ · СИГНАЛ НЕСТАБИЛЕН', 24, 57);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        for (let y = 0; y < H; y += 3) {
          ctx.fillRect(0, y, W, 1);
        }
      }
      this.crtOsdTex.needsUpdate = true;
    }

    const prevRT = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.crtRenderTarget);
    this.renderer.render(this.crtScene, this.crtCamera);
    this.renderer.setRenderTarget(prevRT);
  }

  private stepEnding(dt: number, nowSec: number): void {
    const res = stepEndingSequence(this.ending, dt);

    if (res.triggerDoorOpenSound) {
      this.audio.playDoorCreak();
    }
    if (res.triggerNightAirCue) {
      this.audio.playEndingNightAir();
    }
    if (res.triggerDistantStepCue) {
      this.audio.playStalkerFootstep(false, false, 9.5);
    }
    if (res.triggerChaseSprintCue) {
      this.audio.playStalkerAlert('hunt');
      this.audio.playCutscenePulse(true);
    }
    if (res.triggerGrabImpactCue) {
      this.audio.stopStalkerRunningSound();
      this.audio.playThresholdGrabImpact();
    }
    if (res.triggerFinalInterceptCue) {
      this.audio.stopStalkerRunningSound();
      this.audio.setEndingAmbientFade(0.06);
    }
    if (res.triggerDoorSlamCue) {
      this.audio.stopStalkerRunningSound();
      this.audio.playBulkheadSlam();
      this.cameraTrauma = 0.52;
    }
    if (res.triggerLampClick) {
      this.audio.playEndingLampClick();
    }
    if (res.triggerCrtSwitch) {
      this.audio.playTvStaticBurst(true);
    }
    if (res.triggerCrtPowerOffClick) {
      this.audio.playEndingCrtOffClick();
    }
    if (res.triggerTitleCue && this.ending.kind) {
      this.audio.playEndingTitleSting(this.ending.kind);
    }

    this.assets.handsRig.root.visible = false;
    this.assets.hallucinationRig.visible = false;
    this.jumpscareFlash = 0;
    this.bloodSplatter = 0;
    this.staticFlash = 0;
    if (!res.triggerDoorSlamCue) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);
    }

    if (this.ending.kind === 'exit') {
      // Preserve natural 72° lens FOV throughout the entire Exit / Night 4 Night Forest Escape
      if (Math.abs(this.camera.fov - 72) > 0.1) {
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
      }
      const intercepted = this.ending.interceptedAtExit;
      this.assets.exitRig.forestGroup.visible = true;
      this.assets.exitRig.moonLight.intensity = intercepted ? 1.1 : 1.75;
      this.assets.exitRig.forestFillLight.intensity = intercepted ? 0.38 : 0.62;
      this.scene.environmentIntensity = intercepted ? 0.12 : 0.18;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(0x050b16);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = intercepted ? 0.044 : 0.025;
        this.scene.fog.color.setHex(0x050b16);
      }

      const p = this.ending.doorOpenProgress;
      this.assets.exitRig.leftDoor.position.x = -TILE_SIZE * 0.22 - p * 1.48;
      this.assets.exitRig.rightDoor.position.x = TILE_SIZE * 0.22 + p * 1.48;
      this.assets.exitRig.exteriorNightLight.intensity = p * 3.4;

      const bx = EXIT_BULKHEAD_POS.x;
      const bz = EXIT_BULKHEAD_POS.z;
      let monsterX = bx;
      let monsterZ = bz - 4.8;
      let monsterYaw = 0;
      let stalkerPhase: StalkerPhase = 'patrol';
      let isSprinting = false;
      let runSpeed = 0;
      let animCycle = 0.15;
      let cameraRoll = 0;
      let headTiltZ = 0;
      let shoulderShiftZ = 0;
      let interceptArmT = 0;

      if (intercepted) {
        this.hemiLight.intensity = 0.105;
        if (this.ending.subPhase === 'exit_doors_open') {
          this.camera.position.set(bx, 1.62, bz - 2.2);
          this.camera.lookAt(bx, 1.56, bz + 4.5);
        } else if (this.ending.subPhase === 'exit_walk_out') {
          const w = Math.min(1, this.ending.subPhaseElapsed / 2.7);
          const we = w * w * (3 - 2 * w);
          this.camera.position.set(bx, THREE.MathUtils.lerp(1.62, 1.72, we) + Math.sin(w * Math.PI * 7) * 0.025, THREE.MathUtils.lerp(bz - 2.2, bz + 4.2, we));
          this.camera.lookAt(bx, 1.9, bz + 14.0);
        } else {
          monsterZ = bz + 3.2;
          this.camera.position.set(bx, 1.68, bz + 4.35);
          this.camera.lookAt(bx, 1.48, monsterZ);
        }
      } else {
        // Night 4 Exterior 3D Night Forest Escape -> Stalker Sprint -> Heavy Steel Bulkhead Slams Shut
        if (this.ending.subPhase === 'exit_doors_open') {
          this.hemiLight.intensity = 0.14;
          monsterX = bx - 3.6;
          monsterZ = bz - 7.8;
          monsterYaw = 0.35;
          this.camera.position.set(bx, 1.62, bz - 1.9);
          this.camera.lookAt(bx, 1.65, bz + 9.5);
        } else if (this.ending.subPhase === 'exit_walk_out') {
          this.hemiLight.intensity = 0.16;
          monsterX = bx - 3.6;
          monsterZ = bz - 7.8;
          monsterYaw = 0.35;
          const w = Math.min(1, this.ending.subPhaseElapsed / 2.7);
          const we = w * w * (3 - 2 * w);
          const camZ = THREE.MathUtils.lerp(bz - 1.9, bz + 6.4, we);
          const camY = 1.64 + Math.sin(w * Math.PI * 7.5) * 0.032;
          this.camera.position.set(bx, camY, camZ);
          this.camera.lookAt(bx, 1.72, bz + 18.0);
        } else if (this.ending.subPhase === 'exit_tense_turn') {
          const t = Math.min(1, this.ending.subPhaseElapsed / 2.6);
          const te = t * t * (3 - 2 * t);
          this.audio.setEndingAmbientFade(1 - te * 0.65);
          this.hemiLight.intensity = THREE.MathUtils.lerp(0.16, 0.09, te);
          monsterX = bx - 3.6;
          monsterZ = bz - 7.8;
          monsterYaw = 0.35;
          this.camera.position.set(bx, 1.65, bz + 6.4);
          const lookX = THREE.MathUtils.lerp(bx, bx - 1.1, te);
          const lookY = THREE.MathUtils.lerp(1.72, 1.54, te);
          const lookZ = THREE.MathUtils.lerp(bz + 18.0, bz - 7.4, te);
          this.camera.lookAt(lookX, lookY, lookZ);
        } else if (this.ending.subPhase === 'exit_corner_emerge') {
          this.hemiLight.intensity = 0.09;
          const e = this.ending.subPhaseElapsed;
          if (e < 1.05) {
            const st = e / 1.05;
            monsterX = bx - 3.6 + Math.sin(st * Math.PI) * 0.16;
            monsterZ = bz - 7.8;
            monsterYaw = THREE.MathUtils.lerp(0.35, 0.2, st);
            shoulderShiftZ = Math.sin(st * Math.PI * 1.4) * 0.04;
            headTiltZ = Math.sin(st * Math.PI) * 0.16;
            runSpeed = 0;
            animCycle = nowSec * 1.4;
          } else if (e < 1.65) {
            monsterX = bx - 3.6;
            monsterZ = bz - 7.8;
            monsterYaw = 0.2;
            headTiltZ = 0.12;
            runSpeed = 0;
            animCycle = nowSec * 1.1;
          } else {
            const stepT = Math.min(1, (e - 1.65) / 0.65);
            const se = stepT * stepT * (3 - 2 * stepT);
            monsterX = THREE.MathUtils.lerp(bx - 3.6, bx, se);
            monsterZ = THREE.MathUtils.lerp(bz - 7.8, bz - 4.6, se);
            monsterYaw = THREE.MathUtils.lerp(0.2, 0, se);
            stalkerPhase = 'investigate';
            runSpeed = 2.05;
            animCycle = nowSec * 4.6;
          }
          this.camera.position.set(bx, 1.65, bz + 6.4);
          this.camera.lookAt(THREE.MathUtils.lerp(bx - 1.1, monsterX, 0.85), 1.58, monsterZ);
        } else if (this.ending.subPhase === 'exit_pursuit') {
          this.hemiLight.intensity = 0.11;
          const pt = Math.min(1, this.ending.subPhaseElapsed / 1.6);
          const pe = pt * pt * (1.75 - 0.75 * pt);
          monsterX = bx;
          // Stalker sprints down Quarantine toward the open bulkhead doorway, stopping inside bz - 0.65
          monsterZ = THREE.MathUtils.lerp(bz - 4.6, bz - 0.68, Math.min(1, pe));
          monsterYaw = 0;
          stalkerPhase = 'hunt';
          isSprinting = true;
          runSpeed = THREE.MathUtils.lerp(2.8, 6.2, pt);
          animCycle = nowSec * (8.5 + pt * 4.5);
          const strideJolt = Math.sin(nowSec * 16) * 0.016 * pt;
          this.camera.position.set(bx, 1.65 + strideJolt, THREE.MathUtils.lerp(bz + 6.4, bz + 7.25, pt));
          this.camera.lookAt(bx, 1.68, monsterZ);
        } else if (this.ending.subPhase === 'exit_final_intercept') {
          // Heavy steel bulkhead slams shut right in front of the Stalker before it exits into the night forest!
          this.hemiLight.intensity = 0.11;
          const ft = Math.min(1, this.ending.subPhaseElapsed / 2.6);
          monsterX = bx;
          monsterZ = THREE.MathUtils.lerp(bz - 0.68, bz - 0.52, Math.min(1, ft * 3.5));
          monsterYaw = 0;
          stalkerPhase = 'hunt';
          isSprinting = false;
          runSpeed = 0.15;
          animCycle = nowSec * 3.2;
          interceptArmT = Math.min(1, ft / 0.25);
          const slamShake = this.cameraTrauma * this.cameraTrauma * 0.04;
          const backOffZ = THREE.MathUtils.lerp(bz + 7.25, bz + 8.15, Math.min(1, ft * 1.4));
          this.camera.position.set(
            bx + (Math.random() - 0.5) * slamShake,
            1.65 + (Math.random() - 0.5) * slamShake,
            backOffZ
          );
          this.camera.lookAt(bx, 1.62, bz - 0.1);
        } else {
          monsterX = bx;
          monsterZ = bz - 0.52;
          this.camera.position.set(bx, 1.65, bz + 8.15);
          this.camera.lookAt(bx, 1.62, bz - 0.1);
        }
      }

      if (Math.abs(cameraRoll) > 0.001) {
        _rollQuat.setFromAxisAngle(_localFwdAxis, cameraRoll);
        this.camera.quaternion.multiply(_rollQuat);
      }

      this.assets.stalkerRig.root.position.set(monsterX, 0, monsterZ);
      this.assets.stalkerRig.root.rotation.set(0, monsterYaw, 0);
      this.applyStalkerPoseVisual(
        dt,
        'bipedal',
        stalkerPhase,
        null,
        0,
        null,
        1,
        false,
        animCycle,
        nowSec,
        isSprinting ? 0.52 : 0.25,
        isSprinting,
        false,
        0,
        runSpeed
      );

      // Night 4 organic corner micro-motion & lunge against the slamming bulkhead doors
      const rig = this.assets.stalkerRig;
      if (!intercepted && this.ending.subPhase === 'exit_corner_emerge') {
        rig.headGroup.rotation.z += headTiltZ;
        rig.pelvisGroup.rotation.z += shoulderShiftZ;
        for (let fi = 0; fi < rig.rightFingerRoots.length; fi++) {
          rig.rightFingerRoots[fi].rotation.x += Math.sin(nowSec * 3.1 + fi * 0.9) * 0.08;
        }
      } else if (!intercepted && this.ending.subPhase === 'exit_final_intercept') {
        const reachEase = interceptArmT * interceptArmT * (3 - 2 * interceptArmT);
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.42, reachEase * 0.72);
        rig.leftArm.rotation.y = THREE.MathUtils.lerp(rig.leftArm.rotation.y, 0.28, reachEase * 0.72);
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.36, reachEase * 0.72);
        rig.rightArm.rotation.y = THREE.MathUtils.lerp(rig.rightArm.rotation.y, -0.24, reachEase * 0.72);
        rig.leftForeArm.rotation.x = THREE.MathUtils.lerp(rig.leftForeArm.rotation.x, -0.44, reachEase * 0.72);
        rig.rightForeArm.rotation.x = THREE.MathUtils.lerp(rig.rightForeArm.rotation.x, -0.48, reachEase * 0.72);
        rig.leftHand.rotation.x = THREE.MathUtils.lerp(rig.leftHand.rotation.x, 0.18, reachEase * 0.72);
        rig.leftHand.rotation.y = THREE.MathUtils.lerp(rig.leftHand.rotation.y, -1.78, reachEase * 0.72);
        rig.rightHand.rotation.x = THREE.MathUtils.lerp(rig.rightHand.rotation.x, 0.18, reachEase * 0.72);
        rig.rightHand.rotation.y = THREE.MathUtils.lerp(rig.rightHand.rotation.y, 1.78, reachEase * 0.72);
        rig.leftFingersPivot.rotation.x = THREE.MathUtils.lerp(rig.leftFingersPivot.rotation.x, 0.36, reachEase * 0.72);
        rig.rightFingersPivot.rotation.x = THREE.MathUtils.lerp(rig.rightFingersPivot.rotation.x, 0.36, reachEase * 0.72);
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.22, reachEase * 0.55);
      }

      const chaseDist = Math.max(1.2, Math.hypot(this.camera.position.x - monsterX, this.camera.position.z - monsterZ));
      this.audio.updateStalkerRunningSound(isSprinting, chaseDist, 1.08);

      this.flashlight.position.copy(this.camera.position);
      this.camera.getWorldDirection(_camForward);
      this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_camForward, 12);
      this.flashlight.intensity = !intercepted && (this.ending.subPhase === 'exit_corner_emerge' || this.ending.subPhase === 'exit_pursuit') ? 28 : 18;
      this.flashlightBounce.position.copy(this.camera.position).addScaledVector(_camForward, 0.7);
      this.flashlightBounce.intensity = 1.1;

      if (!intercepted && this.ending.subPhase === 'exit_tense_turn') {
        const bWave = Math.sin(nowSec * 21.0) * Math.sin(nowSec * 13.4);
        this.assets.exitRig.beaconLight.intensity = (bWave > 0.25 ? 1.2 : 4.8) * p;
      }

      // Interior red emergency glow fades completely outside once blast doors seal shut!
      const doorOpenVis = p;
      this.jumpscareLight.position.set(bx, 2.2, monsterZ - 1.6);
      this.jumpscareLight.color.setHex(0xc92626);
      this.jumpscareLight.distance = 14;
      this.jumpscareLight.intensity = 6.2 * doorOpenVis;
      if (!intercepted && (this.ending.subPhase === 'exit_corner_emerge' || this.ending.subPhase === 'exit_pursuit')) {
        this.jumpscareRimLight.position.set(monsterX + 0.55, 2.15, monsterZ + 2.2);
        this.jumpscareRimLight.color.setHex(0x9fb2c2);
        this.jumpscareRimLight.distance = 8.5;
        this.jumpscareRimLight.intensity = 3.4 * doorOpenVis;
      } else {
        this.jumpscareRimLight.intensity = 0;
      }
    } else if (this.ending.kind === 'object4') {
      if (Math.abs(this.camera.fov - 64) > 0.1) {
        this.camera.fov = 64;
        this.camera.updateProjectionMatrix();
      }
      if (this.ending.subPhase === 'bad_corridor_blackout') {
        const t = Math.min(1, this.ending.elapsedSec / 3.2);
        this.audio.setEndingAmbientFade(Math.max(0.08, 1 - t * 0.85));
        this.hemiLight.intensity = THREE.MathUtils.lerp(0.085, 0.015, t);
        this.scene.environmentIntensity = THREE.MathUtils.lerp(0.085, 0.02, t);

        // Open North Gallery corridor (gz = 4, z = 14.4) with clear sightline and zero wall clipping
        const camPos = gridToWorld(4.2, 4);
        const monsterPos = gridToWorld(7.3, 4);
        this.camera.position.set(camPos.x, 1.54, camPos.z);
        this.camera.lookAt(monsterPos.x, 1.38, monsterPos.z);

        this.assets.stalkerRig.root.position.set(monsterPos.x, 0, monsterPos.z);
        this.assets.stalkerRig.root.rotation.set(0, -Math.PI * 0.5, 0);
        this.applyStalkerPoseVisual(
          dt,
          'bipedal',
          'patrol',
          null,
          0,
          null,
          1,
          false,
          0.1,
          nowSec,
          0.25,
          false,
          false,
          0,
          0.0
        );

        this.flashlight.position.copy(this.camera.position);
        this.flashlightTarget.position.set(monsterPos.x, 1.35, monsterPos.z);
        this.flashlight.intensity = Math.max(0, 22 * (1 - t * 1.15));
        this.flashlightBounce.position.copy(this.camera.position);
        this.flashlightBounce.intensity = this.flashlight.intensity * 0.04;
        this.jumpscareLight.intensity = 0;
        this.jumpscareRimLight.intensity = 0;
      } else {
        // Dispatch CRT Surveillance Cut
        this.audio.setEndingAmbientFade(this.ending.crtSignalLost ? 0.05 : 0.35);
        this.hemiLight.intensity = 0.075;
        this.scene.environmentIntensity = 0.06;

        const crtCenterX = VIDEO_PLAYER_STATION_POS.x - 0.06;
        const crtCenterY = 1.135;
        const crtCenterZ = VIDEO_PLAYER_STATION_POS.z;
        this.camera.position.set(crtCenterX, 1.16, crtCenterZ + 0.84);
        this.camera.lookAt(crtCenterX, crtCenterY, crtCenterZ - 0.02);

        this.flashlight.position.set(crtCenterX + 0.25, 1.55, crtCenterZ + 0.72);
        this.flashlightTarget.position.set(crtCenterX, crtCenterY, crtCenterZ);
        this.flashlight.intensity = this.ending.crtSignalLost ? 0.4 : 8.5;
        this.flashlightBounce.intensity = 0;
        this.jumpscareLight.intensity = 0;
        this.jumpscareRimLight.intensity = 0;

        this.drawDispatchCrtEndingFeed(
          this.ending.crtFeedProgress,
          this.ending.crtSignalLost,
          nowSec
        );
        if (this.assets.videoStationRig && this.crtRenderTarget) {
          const sm = this.assets.videoStationRig.screenMat;
          const rtTex = this.crtRenderTarget.texture;
          if (sm.map !== rtTex) {
            sm.map = rtTex;
            sm.emissiveMap = rtTex;
            sm.color.setHex(0xffffff);
            sm.emissive.setHex(0x8be6c8);
            sm.needsUpdate = true;
          }
          sm.emissiveIntensity = this.ending.crtSignalLost ? 0.14 : 1.95;
        }
      }
    }

    this.updateVisualWorld(dt, nowSec);
    this.emitSnapshot(false);

    if (res.finishedOutcome) {
      this.outcome = res.finishedOutcome;
      this.deathReason = this.ending.deathReason;
      this.jumpscareLight.intensity = 0;
      this.jumpscareRimLight.intensity = 0;
      this.audio.stopStalkerRunningSound();
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
      this.audio.setEndingAmbientFade(1.0);
      this.setPhase('gameover');
    }
  }

  /**
   * Internal non-visible helper for deterministic verification of Main Menu choreography timestamps.
   */
  public setTitleChoreographyTime(sec: number): void {
    this.titleClock = Math.max(0, sec);
    for (let i = 0; i < 12; i++) {
      this.stepTitleTour(0.032);
    }
    this.renderFrame(performance.now() * 0.001);
  }

  private stepTitleTour(dt: number): void {
    this.titleClock += dt;
    const t = this.titleClock;
    this.assets.handsRig.root.visible = false;
    this.assets.hallucinationRig.visible = false;
    this.jumpscareLight.intensity = 0;
    this.jumpscareLight.distance = 8.4;
    this.jumpscareRimLight.intensity = 0;
    this.jumpscareRimLight.distance = 7.4;
    this.hemiLight.intensity = 0.20;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.060;
      this.scene.fog.color.setHex(0x030508);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(0x030508);
    }
    this.scene.environmentIntensity = 0.34;
    this.audio.stopStalkerRunningSound();

    if (Math.abs(this.camera.fov - 62) > 0.1) {
      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();
    }

    // Evaluate continuous 24s Main Menu choreography: floor walk -> wall climb -> ceiling crawl -> drop -> prowl
    const choreo = evaluateTitleStalkerChoreography(t);
    const camDamp = 1 - Math.exp(-3.4 * Math.min(0.05, Math.max(0.001, dt)));
    this.titleLookYSmooth += (choreo.cameraLookY - this.titleLookYSmooth) * camDamp;

    // Position and animate the Stalker FIRST so lights and camera track its true floor/wall/ceiling world coordinates
    this.assets.stalkerRig.root.position.set(choreo.x, 0, choreo.z);
    this.assets.stalkerRig.root.rotation.y = choreo.yaw;
    this.applyStalkerPoseVisual(
      dt,
      choreo.stance,
      choreo.phase,
      choreo.climbWallNormal,
      choreo.climbProgress,
      choreo.climbWallNormal,
      choreo.climbSide,
      choreo.climbDropFast,
      choreo.walkCycle,
      t,
      0.18,
      false,
      false,
      0,
      choreo.speed,
      choreo.dropStage,
      choreo.dropTimer
    );

    const stalkerWorldX = this.assets.stalkerRig.root.position.x;
    const stalkerWorldZ = this.assets.stalkerRig.root.position.z;
    const stalkerVisY = Math.min(WALL_HEIGHT - 0.32, Math.max(0.92, this.stancePosY + (choreo.climbProgress > 0.7 ? -0.15 : 1.08)));

    // Wide cinematic Dispatch Hall framing with clean dark left negative space for menu typography
    // and full floor-to-wall-to-ceiling visibility on the right-center stage
    const camAnchor = gridToWorld(7.54, 8.34);
    const swayX = Math.sin(t * 0.22) * 0.045;
    const driftZ = Math.sin(t * 0.16) * 0.055;
    this.camera.position.set(
      camAnchor.x + swayX,
      1.28 + Math.sin(t * 0.52) * 0.014,
      camAnchor.z + driftZ
    );

    const lookAnchor = gridToWorld(8.62, 6.95);
    const followX = THREE.MathUtils.lerp(lookAnchor.x, stalkerWorldX - 0.85, 0.28);
    _targetVec.set(
      followX + Math.sin(t * 0.19) * 0.02,
      this.titleLookYSmooth,
      lookAnchor.z
    );
    this.camera.lookAt(_targetVec);

    this.flashlight.position.copy(this.camera.position);
    this.flashlight.position.y -= 0.04;
    this.flashlightTarget.position.set(
      THREE.MathUtils.lerp(_targetVec.x, stalkerWorldX, 0.78),
      THREE.MathUtils.lerp(this.titleLookYSmooth, stalkerVisY, 0.78),
      THREE.MathUtils.lerp(_targetVec.z, stalkerWorldZ, 0.78)
    );
    const flicker = Math.sin(t * 23.1) * Math.sin(t * 11.7) > 0.89 ? 0.76 : 1.0;
    this.flashlight.intensity = 34.0 * flicker;
    this.flashlightBounce.position.copy(this.camera.position);
    this.flashlightBounce.intensity = 1.65 * flicker;

    // Dynamic cold horror key light + warm-crimson silhouette rim strictly inside room bounds
    const isClimbingWall = choreo.act === 'wall_climb_up' || choreo.act === 'wall_approach';
    const roomSafeX = Math.min(stalkerWorldX - 1.25, 10.12 * TILE_SIZE);
    this.jumpscareLight.position.set(
      roomSafeX,
      Math.min(WALL_HEIGHT - 0.22, Math.max(1.25, stalkerVisY + 0.35)),
      stalkerWorldZ + 1.45
    );
    this.jumpscareLight.distance = 11.5;
    this.jumpscareLight.color.setHex(0xc8dde6);
    this.jumpscareLight.intensity = (isClimbingWall ? 28.0 : 21.0) * flicker;

    this.jumpscareRimLight.position.set(
      Math.min(stalkerWorldX - 0.35, 10.22 * TILE_SIZE),
      Math.max(0.75, stalkerVisY - 0.3),
      stalkerWorldZ - 0.75
    );
    this.jumpscareRimLight.distance = 8.5;
    this.jumpscareRimLight.color.setHex(0xb8482c);
    this.jumpscareRimLight.intensity = (isClimbingWall ? 16.0 : 12.0) * flicker;

    this.updateVisualWorld(dt, t);
  }

  /**
   * Internal non-visible preview hook allowing deterministic inspection of exact capture sequence acts.
   */
  public previewJumpscareAt(elapsedSec: number | null): void {
    if (elapsedSec === null) {
      this.debugFreezeJumpscareSec = null;
      return;
    }
    if (this.phase !== 'playing') {
      this.startGame('normal', false);
    }
    this.wakeTimer = 0;
    this.debugTurnaround = null;
    startCaptureSequence(this.captureSeq, {
      variant: 'caught',
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
      playerFloor: this.player.floor,
      playerYaw: this.player.yaw,
      playerPitch: this.player.pitch,
      stalkerX: this.player.x,
      stalkerY: this.player.y,
      stalkerZ: this.player.z - 3.6,
      stalkerFloor: this.player.floor,
      stalkerYaw: 0,
      doors: this.doors,
      obstacles: this.getObstacleContextForCollision(false),
      deathReason: 'Наблюдатель выследил вас в темноте.',
    });
    const target = Math.max(0, elapsedSec);
    let stepped = 0;
    while (stepped < target && !this.captureSeq.phase.startsWith('completed')) {
      const slice = Math.min(0.04, target - stepped);
      stepCaptureSequence(this.captureSeq, slice, this.doors, this.getObstacleContextForCollision(false));
      stepped += slice;
    }
    this.captureMode = 'exit_intercept';
    this.isCapturing = true;
    this.debugFreezeJumpscareSec = target;
    this.emitSnapshot(true);
    this.stepGameplay(0.016);
    this.renderFrame(performance.now() * 0.001);
  }

  private triggerStandardScreamer(
    deathReason: string,
    options?: { fromCeiling?: boolean; caughtInVent?: boolean }
  ): void {
    if (this.isCapturing) return;
    this.assets.handsRig.root.visible = false;
    this.assets.hallucinationRig.visible = false;
    this.player.hidingLockerId = null;
    this.player.inVent = false;
    this.player.isCrouching = false;
    this.activeNote = null;
    this.activeSafe = null;
    this.activeTape = null;
    if (
      this.phase === 'note' ||
      this.phase === 'map' ||
      this.phase === 'paused' ||
      this.phase === 'safe' ||
      this.phase === 'tape'
    ) {
      this.phase = 'playing';
      this.audio.setPaused(false);
    }
    this.captureMode = 'screamer';
    this.isCapturing = true;
    this.captureTimer = 0;
    this.caughtInVent = Boolean(options?.caughtInVent);
    this.captureFromCeiling = Boolean(options?.fromCeiling);
    this.debugFreezeJumpscareSec = null;
    this.deathReason = deathReason;
    this.bloodSplatter = 0;
    this.jumpscareFlash = 0;
    this.cameraTrauma = 1.0;

    const floorY = getGroundSupportElevation(
      this.player.x,
      this.player.z,
      this.player.y,
      this.player.floor
    ).y;
    const camY = Math.max(floorY + 1.50, Math.min(floorY + 1.70, this.camera.position.y || floorY + 1.56));
    this.screamerCamStartPos.set(this.player.x, camY, this.player.z);

    const candidates: Array<{ x: number; z: number }> = [];
    const sdx = this.stalker.x - this.player.x;
    const sdz = this.stalker.z - this.player.z;
    const sLen = Math.hypot(sdx, sdz);
    if (sLen > 0.12) {
      candidates.push({ x: sdx / sLen, z: sdz / sLen });
    }
    candidates.push({ x: -Math.sin(this.player.yaw), z: -Math.cos(this.player.yaw) });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      candidates.push({ x: Math.sin(a), z: Math.cos(a) });
    }

    let chosen = candidates[0];
    for (const c of candidates) {
      if (
        hasLineOfSight(
          this.player.x,
          this.player.z,
          this.player.x + c.x * 1.55,
          this.player.z + c.z * 1.55,
          this.doors,
          this.player.floor
        )
      ) {
        chosen = c;
        break;
      }
    }
    this.screamerDirX = chosen.x;
    this.screamerDirZ = chosen.z;

    this.audio.stopStalkerRunningSound();
    this.audio.playJumpscareScreamer();
    this.exitPointerLockSafe();
    this.emitSnapshot(true);
  }

  private debugTurnaround: {
    angleDeg: number;
    walkCycle: number;
    preset?:
      | 'idle'
      | 'limp_walk'
      | 'to_crawl'
      | 'crawl_floor'
      | 'wall_climb'
      | 'ceiling_crawl'
      | 'drop_fall'
      | 'drop_land'
      | 'sound_react'
      | 'ambush';
    progress?: number;
  } | null = null;

  /**
   * Internal non-visible preview hook allowing deterministic inspection of the monster
   * from all sides (front 0°, right 90°, back 180°, left 270°) across every animation pose.
   */
  public previewMonsterTurnaround(
    angleDeg: number | null,
    walkCycle = 0,
    preset?:
      | 'idle'
      | 'limp_walk'
      | 'to_crawl'
      | 'crawl_floor'
      | 'wall_climb'
      | 'ceiling_crawl'
      | 'drop_fall'
      | 'drop_land'
      | 'sound_react'
      | 'ambush',
    progress = 0.55
  ): void {
    if (angleDeg === null) {
      this.debugTurnaround = null;
      this.assets.handsRig.root.visible = true;
      return;
    }
    if (this.phase !== 'playing') {
      this.startGame('normal', false);
    }
    this.wakeTimer = 0;
    this.isCapturing = false;
    this.debugFreezeJumpscareSec = null;
    this.debugTurnaround = { angleDeg, walkCycle, preset, progress };
    this.stepGameplay(0.016);
    // Settle secondary cloth strips once when entering this pose
    const rig = this.assets.stalkerRig;
    const isCrawlPreset =
      preset === 'crawl_floor' ||
      preset === 'wall_climb' ||
      preset === 'ceiling_crawl' ||
      preset === 'drop_land';
    for (let s = 0; s < 16; s++) {
      for (const cloth of rig.clothing.clothStrips) {
        stepClothStripSim(cloth.config, cloth.state, {
          nowSec: 1.5 + walkCycle + s * 0.03,
          dt: 0.03,
          moveSpeedRatio: walkCycle > 0.01 || isCrawlPreset ? 0.9 : 0.0,
          turnVelocity: 0,
          crawlBlend: isCrawlPreset ? 1 : preset === 'to_crawl' ? progress : 0,
          leftLegRotX: rig.leftLeg.rotation.x,
          rightLegRotX: rig.rightLeg.rotation.x,
          pelvisPitchX: rig.pelvisGroup.rotation.x + rig.torso.rotation.x * 0.65,
        });
        cloth.pivot.rotation.x = cloth.state.pitchX;
        cloth.pivot.rotation.z = cloth.state.rollZ;
      }
    }
    this.renderFrame(performance.now() * 0.001);
  }

  private stepGameplay(dt: number): void {
    const nowSec = performance.now() * 0.001;

    // Non-visible turnaround & animation inspection mode
    if (this.debugTurnaround !== null) {
      const rig = this.assets.stalkerRig;
      const rad = (this.debugTurnaround.angleDeg * Math.PI) / 180;
      const wc = this.debugTurnaround.walkCycle;
      const preset = this.debugTurnaround.preset ?? (wc > 0.01 ? 'limp_walk' : 'idle');
      const prog = THREE.MathUtils.clamp(this.debugTurnaround.progress ?? 0.55, 0, 1);

      let center = gridToWorld(8, 7);
      let bodyY = 0;
      let bodyOffX = 0;
      let bodyOffZ = 0;
      let bodyPitch = 0;
      let bodyRoll = 0;
      let rootYaw = 0;
      let camY = 1.34;
      let lookY = 1.24;
      let dist = 3.25;

      let poseInput: Parameters<typeof computeStalkerRigPose>[0] = {
        stance: 'bipedal',
        phase: preset === 'limp_walk' ? 'patrol' : 'patrol',
        crawlBlend: 0,
        cycle: wc,
        nowSec: 1.5 + wc,
        emInterference: 0,
        hunting: false,
        isAmbush: false,
        isCeilingWatch: false,
        turnVelocity: 0,
        moveSpeedRatio: preset === 'limp_walk' ? 0.68 : 0.0,
        stumbleWeight: 0,
      };

      if (preset === 'to_crawl') {
        poseInput = {
          ...poseInput,
          stance: 'crawl_floor',
          crawlBlend: prog,
          crawlTransitionT: prog,
          moveSpeedRatio: 0.12,
        };
        camY = 1.15;
        lookY = 0.85;
      } else if (preset === 'crawl_floor') {
        poseInput = {
          ...poseInput,
          stance: 'crawl_floor',
          phase: 'hunt',
          crawlBlend: 1,
          hunting: true,
          moveSpeedRatio: 0.85,
        };
        camY = 0.92;
        lookY = 0.52;
      } else if (preset === 'wall_climb') {
        center = gridToWorld(9, 1);
        const picked = pickClimbWall(9, 1, 0) ?? { normal: { x: 1, z: 0 }, side: 1 as const };
        const kin = computeStalkerClimbKinematics(0.5, picked.normal, picked.side, WALL_HEIGHT, TILE_SIZE, false);
        bodyY = kin.localY;
        bodyOffX = kin.offsetX;
        bodyOffZ = kin.offsetZ;
        bodyPitch = kin.pitch;
        bodyRoll = kin.roll;
        poseInput = {
          ...poseInput,
          stance: picked.side === -1 ? 'crawl_wall_left' : 'crawl_wall_right',
          phase: 'ceiling_watch',
          crawlBlend: 1,
          climbProgress: 0.5,
          moveSpeedRatio: 0.82,
        };
        camY = 1.68;
        lookY = kin.localY;
        dist = 2.95;
      } else if (preset === 'ceiling_crawl') {
        bodyY = WALL_HEIGHT - 0.52;
        bodyRoll = Math.PI;
        poseInput = {
          ...poseInput,
          stance: 'crawl_ceiling',
          phase: 'ceiling_watch',
          crawlBlend: 1,
          climbProgress: 1.0,
          moveSpeedRatio: 0.78,
        };
        camY = 1.55;
        lookY = WALL_HEIGHT - 0.62;
        dist = 3.15;
      } else if (preset === 'drop_fall') {
        const kin = computeStalkerClimbKinematics(0.45 * (1 - prog * prog), null, 1, WALL_HEIGHT, TILE_SIZE, true);
        bodyY = THREE.MathUtils.lerp(WALL_HEIGHT - 0.78, 0.58, prog);
        bodyRoll = kin.roll;
        bodyPitch = kin.pitch;
        poseInput = {
          ...poseInput,
          stance: 'crawl_floor',
          phase: 'hunt',
          crawlBlend: 1,
          dropStage: 'fall',
          dropStageT: prog,
          moveSpeedRatio: 0.3,
        };
        camY = 1.55;
        lookY = bodyY + 0.1;
        dist = 3.35;
      } else if (preset === 'drop_land') {
        poseInput = {
          ...poseInput,
          stance: 'crawl_floor',
          phase: 'hunt',
          crawlBlend: 1,
          dropStage: 'land',
          dropStageT: this.debugTurnaround.progress ?? 0.45,
          moveSpeedRatio: 0.05,
        };
        camY = 0.96;
        lookY = 0.54;
      } else if (preset === 'sound_react') {
        poseInput = {
          ...poseInput,
          phase: 'investigate',
          moveSpeedRatio: 0.0,
          soundReactWeight: 0.95,
          soundReactYaw: 0.65,
        };
      } else if (preset === 'ambush') {
        poseInput = {
          ...poseInput,
          phase: 'ambush',
          isAmbush: true,
          moveSpeedRatio: 0.0,
          peekLean: prog >= 0.5 ? 1 : -1,
        };
      }

      this.assets.handsRig.root.visible = false;
      rig.root.position.set(center.x, 0, center.z);
      rig.root.rotation.set(0, rootYaw, 0);
      rig.bodyPivot.position.set(bodyOffX, bodyY, bodyOffZ);
      rig.bodyPivot.rotation.set(bodyPitch, 0, bodyRoll);
      rig.contactShadow.visible = preset !== 'wall_climb' && preset !== 'ceiling_crawl' && preset !== 'drop_fall';

      const pose = computeStalkerRigPose(poseInput);

      rig.pelvisGroup.position.set(0, pose.pelvisY, 0);
      rig.pelvisGroup.rotation.set(pose.pelvisRot.x, pose.pelvisRot.y, pose.pelvisRot.z);
      rig.torso.position.set(0, STALKER_RIG_DIMS.torsoMountY, STALKER_RIG_DIMS.torsoMountZ);
      rig.torso.rotation.set(pose.torsoRot.x, pose.torsoRot.y, pose.torsoRot.z);
      rig.leftLeg.rotation.set(pose.leftLegRot.x, pose.leftLegRot.y, pose.leftLegRot.z);
      rig.rightLeg.rotation.set(pose.rightLegRot.x, pose.rightLegRot.y, pose.rightLegRot.z);
      rig.leftShin.rotation.x = pose.leftShinRotX;
      rig.rightShin.rotation.x = pose.rightShinRotX;
      rig.leftFoot.rotation.set(pose.leftFootRot.x, pose.leftFootRot.y, pose.leftFootRot.z);
      rig.rightFoot.rotation.set(pose.rightFootRot.x, pose.rightFootRot.y, pose.rightFootRot.z);
      rig.leftArm.rotation.set(pose.leftArmRot.x, pose.leftArmRot.y, pose.leftArmRot.z);
      rig.rightArm.rotation.set(pose.rightArmRot.x, pose.rightArmRot.y, pose.rightArmRot.z);
      rig.leftForeArm.rotation.x = pose.leftForeArmRotX;
      rig.rightForeArm.rotation.x = pose.rightForeArmRotX;
      rig.leftHand.rotation.set(pose.leftHandRot.x, pose.leftHandRot.y, pose.leftHandRot.z);
      rig.rightHand.rotation.set(pose.rightHandRot.x, pose.rightHandRot.y, pose.rightHandRot.z);
      rig.leftFingersPivot.rotation.x = pose.leftFingerCurl;
      rig.rightFingersPivot.rotation.x = pose.rightFingerCurl;
      for (let fi = 0; fi < rig.leftFingerRoots.length; fi++) {
        const fr = rig.leftFingerRoots[fi];
        fr.rotation.x = (fr.userData.baseCurlX as number) + (pose.leftFingerOffsets[fi] ?? 0);
      }
      for (let fi = 0; fi < rig.rightFingerRoots.length; fi++) {
        const fr = rig.rightFingerRoots[fi];
        fr.rotation.x = (fr.userData.baseCurlX as number) + (pose.rightFingerOffsets[fi] ?? 0);
      }
      rig.headGroup.rotation.set(pose.headRot.x, pose.headRot.y, pose.headRot.z);
      rig.jawGroup.rotation.x = pose.jawRotX;

      let camX = center.x + Math.sin(rad) * dist;
      let camZ = center.z + Math.cos(rad) * dist;
      if (preset === 'wall_climb') {
        // Stay cleanly inside the open corridor away from adjacent solid walls
        camX = center.x - bodyOffX * 0.65 + Math.sin(rad) * 1.1;
        camZ = center.z - bodyOffZ * 0.65 + Math.cos(rad) * 1.65;
      }
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(center.x + bodyOffX * 0.75, lookY, center.z + bodyOffZ * 0.75);

      // Clean key + rim fill lighting so PBR fabric, bandages, cracked leather & buckles read clearly
      this.hemiLight.intensity = 0.28;
      this.flashlight.position.set(camX + Math.cos(rad) * 0.55, Math.max(1.4, camY + 0.35), camZ - Math.sin(rad) * 0.55);
      this.flashlightTarget.position.set(center.x + bodyOffX * 0.75, lookY, center.z + bodyOffZ * 0.75);
      this.flashlightTarget.updateMatrixWorld();
      this.flashlight.intensity = 42.0;
      this.jumpscareLight.position.set(camX - Math.cos(rad) * 0.85, Math.max(1.7, camY + 0.5), camZ + Math.sin(rad) * 0.85);
      this.jumpscareLight.color.setHex(0xd6cfc2);
      this.jumpscareLight.intensity = 16.0;
      this.jumpscareRimLight.position.set(center.x - Math.sin(rad) * 1.4, Math.max(1.8, lookY + 0.6), center.z - Math.cos(rad) * 1.4);
      this.jumpscareRimLight.color.setHex(0x88a4b8);
      this.jumpscareRimLight.intensity = 12.0;

      this.updateVisualWorld(dt, nowSec);
      return;
    }

    // --- CAPTURE SEQUENCE: Standard Jumpscare Screamer (normal catch) OR Nights 1-3 Exit Intercept ---
    if (this.isCapturing) {
      if (this.captureMode === 'screamer') {
        if (this.debugFreezeJumpscareSec === null) {
          this.captureTimer += dt;
        }
        const stage = computeJumpscareStaging(this.captureTimer, this.screamerDuration);
        this.assets.handsRig.root.visible = false;
        this.assets.hallucinationRig.visible = false;
        this.hemiLight.intensity = 0.055;
        this.scene.environmentIntensity = 0.08;
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.density = 0.095;
          this.scene.fog.color.setHex(0x040102);
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(0x040102);
        }
        if (Math.abs(this.camera.fov - stage.fov) > 0.05) {
          this.camera.fov = stage.fov;
          this.camera.updateProjectionMatrix();
        }

        const camX = this.screamerCamStartPos.x;
        const camY = this.screamerCamStartPos.y - stage.cameraDropY * 0.45;
        const camZ = this.screamerCamStartPos.z;
        const rigDist = stage.faceDistance + 0.44;
        const monsterX = camX + this.screamerDirX * rigDist;
        const monsterZ = camZ + this.screamerDirZ * rigDist;
        const floorY = getFloorBaseY(this.player.floor);

        const rig = this.assets.stalkerRig;
        rig.root.position.set(monsterX, floorY, monsterZ);
        rig.root.rotation.set(0, Math.atan2(camX - monsterX, camZ - monsterZ), 0);
        rig.bodyPivot.position.set(0, 0, 0);
        rig.bodyPivot.rotation.set(0, 0, 0);
        rig.contactShadow.visible = true;

        rig.pelvisGroup.position.set(0, STALKER_RIG_DIMS.standingPelvisY - 0.24 - stage.dragEase * 0.20, 0);
        rig.pelvisGroup.rotation.set(0, 0, Math.sin(this.captureTimer * 18.0) * 0.03);
        rig.torso.position.set(0, STALKER_RIG_DIMS.torsoMountY, STALKER_RIG_DIMS.torsoMountZ);
        rig.torso.rotation.set(
          0.16 - stage.grabEase * 0.04 + stage.dragEase * 0.12,
          Math.sin(this.captureTimer * 22.0) * 0.05,
          Math.sin(this.captureTimer * 15.0) * 0.035
        );
        rig.leftLeg.rotation.set(-0.36, 0.06, -0.04);
        rig.rightLeg.rotation.set(-0.34, -0.06, 0.04);
        rig.leftShin.rotation.set(0.60, 0, 0);
        rig.rightShin.rotation.set(0.56, 0, 0);
        rig.leftFoot.rotation.set(-0.20, 0, 0);
        rig.rightFoot.rotation.set(-0.18, 0, 0);

        rig.headGroup.rotation.set(
          -0.06 + Math.sin(this.captureTimer * 29.0) * 0.06,
          Math.sin(this.captureTimer * 24.0) * 0.05,
          stage.headRollRad * 0.72
        );
        rig.jawGroup.rotation.x = stage.jawOpenRad;

        const armReach = stage.grabEase;
        rig.leftArm.rotation.set(-1.14 * armReach + Math.sin(this.captureTimer * 18.0) * 0.07, -0.14, 0.18);
        rig.rightArm.rotation.set(-1.16 * armReach - Math.sin(this.captureTimer * 17.5) * 0.07, 0.14, -0.18);
        rig.leftForeArm.rotation.set(-0.62 - Math.sin(this.captureTimer * 22.0) * 0.10, 0, 0);
        rig.rightForeArm.rotation.set(-0.62 + Math.sin(this.captureTimer * 21.0) * 0.10, 0, 0);
        rig.leftHand.rotation.set(0.18, -1.72, 0.0);
        rig.rightHand.rotation.set(0.18, 1.72, 0.0);
        rig.leftFingersPivot.rotation.x = 0.55 + stage.grabEase * 0.35;
        rig.rightFingersPivot.rotation.x = 0.55 + stage.grabEase * 0.35;
        rig.eyeGlowMaterial.emissiveIntensity = 5.2;

        rig.root.updateMatrixWorld(true);
        _faceWorld.set(0, 0.28, 0.13);
        rig.headGroup.localToWorld(_faceWorld);

        this.camera.position.set(camX, camY, camZ);
        this.camera.up.set(0, 1, 0);
        _targetVec.set(_faceWorld.x, _faceWorld.y, _faceWorld.z);
        this.camera.lookAt(_targetVec);
        if (!this.reducedMotion && Math.abs(stage.cameraRoll) > 0.001) {
          _rollQuat.setFromAxisAngle(_localFwdAxis, stage.cameraRoll * 0.75);
          this.camera.quaternion.multiply(_rollQuat);
        }

        this.camera.updateMatrixWorld(true);
        this.camera.getWorldDirection(_camForward);
        this.flashlight.position.copy(this.camera.position);
        this.flashlightTarget.position.copy(_targetVec);
        this.flashlight.intensity = 5.0 * stage.strobePulse;
        this.flashlightBounce.position.copy(this.camera.position).addScaledVector(_camForward, 0.45);
        this.flashlightBounce.intensity = 0.7 * stage.strobePulse;

        this.jumpscareLight.position.set(
          camX + this.screamerDirX * (rigDist * 0.48),
          _faceWorld.y - 0.06,
          camZ + this.screamerDirZ * (rigDist * 0.48)
        );
        this.jumpscareLight.color.setHex(stage.strobePulse > 0.72 ? 0xffc8be : 0xdc2626);
        this.jumpscareLight.distance = 5.5;
        this.jumpscareLight.intensity = 15.0 * stage.strobePulse;

        this.jumpscareRimLight.position.set(
          monsterX + this.screamerDirX * 0.85,
          _faceWorld.y + 0.25,
          monsterZ + this.screamerDirZ * 0.85
        );
        this.jumpscareRimLight.color.setHex(0xef4444);
        this.jumpscareRimLight.distance = 6.5;
        this.jumpscareRimLight.intensity = 14.0 * stage.strobePulse;

        this.jumpscareFlash = stage.edgeFlash;
        this.bloodSplatter = stage.bloodSplatter;
        this.stalker.x = monsterX;
        this.stalker.z = monsterZ;

        this.updateVisualWorld(dt, nowSec);
        this.callbacks.onHighFreq?.({
          dread: 1,
          staticFlash: stage.strobePulse > 0.78 ? 0.28 : 0.08,
          jumpscareFlash: stage.edgeFlash,
          bloodSplatter: stage.bloodSplatter,
          battery: this.player.battery,
          stamina: this.player.stamina,
          noise: 1,
          isHiding: false,
          breathRatio: 1,
          wakeRatio: 1,
          captureFadeAlpha: stage.dragEase * 0.55,
        });

        if (this.captureTimer >= this.screamerDuration && this.debugFreezeJumpscareSec === null) {
          this.isCapturing = false;
          this.captureMode = 'none';
          this.captureFromCeiling = false;
          this.caughtInVent = false;
          this.jumpscareLight.intensity = 0;
          this.jumpscareLight.distance = 5.4;
          this.jumpscareRimLight.intensity = 0;
          this.jumpscareRimLight.distance = 4.8;
          this.jumpscareFlash = 0;
          this.bloodSplatter = 0;
          this.camera.fov = 72;
          this.camera.updateProjectionMatrix();
          if (this.isCoop) {
            if (this.coopPendingMatchEnd) {
              const ended = this.coopPendingMatchEnd;
              this.coopPendingMatchEnd = null;
              this.outcome = ended.outcome;
              this.elapsedSec = ended.elapsedSec;
              this.deathReason = ended.reason;
              this.setPhase('gameover');
            } else {
              this.ensureSpectateTarget();
              this.showStatus('Вы погибли · Наблюдение за отрядом [Q]', 5.0);
              this.emitSnapshot(true);
            }
          } else {
            this.outcome = 'caught';
            this.setPhase('gameover');
          }
        }
        return;
      }

      const obsCtx = this.getObstacleContextForCollision(false);
      let sample: ReturnType<typeof stepCaptureSequence>;
      if (this.debugFreezeJumpscareSec !== null) {
        const savedElapsed = this.captureSeq.phaseElapsed;
        const savedTotal = this.captureSeq.totalElapsed;
        const savedPhase = this.captureSeq.phase;
        sample = stepCaptureSequence(this.captureSeq, 0.001, this.doors, obsCtx);
        this.captureSeq.phase = savedPhase;
        this.captureSeq.phaseElapsed = savedElapsed;
        this.captureSeq.totalElapsed = savedTotal;
      } else {
        sample = stepCaptureSequence(this.captureSeq, dt, this.doors, obsCtx);
      }

      if (this.captureSeq.variant === 'exit_intercept') {
        this.assets.exitRig.forestGroup.visible = true;
        this.assets.exitRig.moonLight.intensity = 1.2;
        this.assets.exitRig.forestFillLight.intensity = 0.42;
        const p = sample.exitDoorOpenProgress;
        this.assets.exitRig.leftDoor.position.x = -TILE_SIZE * 0.22 - p * 1.48;
        this.assets.exitRig.rightDoor.position.x = TILE_SIZE * 0.22 + p * 1.48;
        this.assets.exitRig.exteriorNightLight.intensity = p * 3.2;
        if (this.captureSeq.phase === 'approach') {
          if (!this.captureExitNightAirFired && this.captureSeq.phaseElapsed >= 1.45) {
            this.captureExitNightAirFired = true;
            this.audio.playEndingNightAir();
          }
          if (!this.captureExitStepFired && this.captureSeq.phaseElapsed >= this.captureSeq.exitLeadDuration) {
            this.captureExitStepFired = true;
            this.audio.playStalkerFootstep(true, false, 6.2);
          }
        }
      }

      if (sample.justEnteredPhase === 'eye_contact') {
        this.audio.stopStalkerRunningSound();
      } else if (sample.justEnteredPhase === 'leg_grab') {
        this.audio.stopStalkerRunningSound();
        this.audio.playThresholdGrabImpact();
      } else if (sample.justEnteredPhase === 'drag_dispatch') {
        this.captureDragStepTimer = 0.08;
      } else if (sample.justEnteredPhase === 'dispatch_blackout') {
        this.audio.stopStalkerRunningSound();
        this.audio.setEndingAmbientFade(0.08);
        this.audio.playEndingLampClick();
      }

      if (sample.stalkerMoving && this.captureSeq.phase === 'approach') {
        const chaseDist = Math.max(
          1.1,
          Math.hypot(sample.cameraPos.x - sample.stalkerPos.x, sample.cameraPos.z - sample.stalkerPos.z)
        );
        this.audio.updateStalkerRunningSound(true, chaseDist, 1.06);
      } else if (sample.draggingActive) {
        this.audio.stopStalkerRunningSound();
        this.captureDragStepTimer -= dt;
        if (this.captureDragStepTimer <= 0) {
          this.captureDragStepTimer = 0.42;
          this.audio.playStalkerFootstep(false, false, 2.2);
        }
        // Push open any bulkhead doors along the dragged route so player is never hauled through closed steel doors
        for (const d of this.doors) {
          if (!d.isOpen && d.floor === sample.stalkerFloor) {
            const dx = d.gx * TILE_SIZE - sample.cameraPos.x;
            const dz = d.gz * TILE_SIZE - sample.cameraPos.z;
            if (dx * dx + dz * dz < 4.8) {
              d.isOpen = true;
              this.audio.playDoorCreak();
            }
          }
        }
      }

      // Keep Stalker & camera floor synced so updateVisualWorld lights every corridor & Dispatch on arrival
      this.player.floor = sample.stalkerFloor;
      this.stalker.floor = sample.stalkerFloor;
      this.stalker.x = sample.stalkerPos.x;
      this.stalker.z = sample.stalkerPos.z;
      this.stalker.yaw = sample.stalkerYaw;

      this.assets.handsRig.root.visible = false;
      this.assets.hallucinationRig.visible = false;
      this.hemiLight.intensity = 0.095;
      this.scene.environmentIntensity = 0.14;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = 0.072;
        this.scene.fog.color.setHex(0x020305);
      }
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.setHex(0x020305);
      }

      // Constant FOV (72° — zero artificial zoom!) and strictly zero blood/screamer flash
      if (Math.abs(this.camera.fov - sample.fov) > 0.05) {
        this.camera.fov = sample.fov;
        this.camera.updateProjectionMatrix();
      }
      this.cameraTrauma = 0;
      this.staticFlash = 0;
      this.jumpscareFlash = 0;
      this.bloodSplatter = 0;

      // Apply camera transform + subtle head-tilt/drag roll
      this.camera.position.set(sample.cameraPos.x, sample.cameraPos.y, sample.cameraPos.z);
      this.camera.up.set(0, 1, 0);
      _targetVec.set(sample.cameraLookAt.x, sample.cameraLookAt.y, sample.cameraLookAt.z);
      this.camera.lookAt(_targetVec);
      if (!this.reducedMotion && Math.abs(sample.cameraRoll) > 0.001) {
        _rollQuat.setFromAxisAngle(_localFwdAxis, sample.cameraRoll);
        this.camera.quaternion.multiply(_rollQuat);
      }

      // Soft flashlight held in line so monster & hand detail stay legible in dark corridors
      this.camera.updateMatrixWorld(true);
      this.camera.getWorldDirection(_camForward);
      this.flashlight.position.set(
        sample.cameraPos.x,
        Math.max(sample.stalkerPos.y + 0.25, sample.cameraPos.y - 0.18),
        sample.cameraPos.z
      );
      this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_camForward, 9);
      this.flashlight.intensity = 15.5;
      this.flashlightBounce.position.copy(this.camera.position).addScaledVector(_camForward, 0.55);
      this.flashlightBounce.intensity = 0.85;
      this.jumpscareLight.intensity = 0;
      this.jumpscareRimLight.intensity = 0;

      // Animate Stalker skeletal rig with continuous locomotion & expressive living contact/grab
      const rig = this.assets.stalkerRig;
      rig.root.position.set(sample.stalkerPos.x, sample.stalkerPos.y, sample.stalkerPos.z);
      rig.root.rotation.set(0, sample.stalkerYaw, 0);
      this.stalker.walkCycle += dt * (sample.stalkerMoving ? Math.max(1.8, sample.stalkerSpeed * 2.15) : 0.7);

      this.applyStalkerPoseVisual(
        dt,
        'bipedal',
        sample.stalkerMoving ? 'hunt' : 'patrol',
        null,
        0,
        null,
        1,
        false,
        this.stalker.walkCycle,
        nowSec,
        0.2,
        sample.stalkerMoving,
        false,
        0,
        sample.stalkerSpeed
      );

      // Phase-specific organic life & articulated hand-on-head capture
      const pe = this.captureSeq.phaseElapsed;
      if (this.captureSeq.phase === 'eye_contact') {
        // Subtle weight shift, breathing, inquisitive head tilt & micro finger movements (never frozen!)
        rig.pelvisGroup.rotation.z += Math.sin(pe * 1.65) * 0.024;
        rig.torso.rotation.x += Math.sin(pe * 2.2) * 0.025;
        rig.headGroup.rotation.z += Math.sin(pe * 1.25 - 0.35) * 0.095;
        rig.headGroup.rotation.y += Math.sin(pe * 0.9) * 0.055;
        for (let fi = 0; fi < rig.rightFingerRoots.length; fi++) {
          rig.rightFingerRoots[fi].rotation.x += Math.sin(pe * 3.1 + fi * 0.85) * 0.085;
        }
      } else if (this.captureSeq.phase === 'leg_grab') {
        const g = sample.handGrabProgress;
        const ge = g * g * (3 - 2 * g);
        const reach = Math.min(1, g / 0.65);
        const re = reach * reach * (3 - 2 * reach);
        // Stalker crouches down and grasps both of the player's ankles/legs near the floor
        rig.pelvisGroup.position.y -= 0.44 * ge;
        rig.torso.rotation.x += 0.62 * ge;
        rig.headGroup.rotation.x += 0.18 * ge;
        rig.leftLeg.rotation.x -= 0.72 * ge;
        rig.rightLeg.rotation.x -= 0.68 * ge;
        rig.leftShin.rotation.x += 1.14 * ge;
        rig.rightShin.rotation.x += 1.12 * ge;
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.08, re);
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.08, re);
        rig.leftArm.rotation.y = THREE.MathUtils.lerp(rig.leftArm.rotation.y, 0.16, re);
        rig.rightArm.rotation.y = THREE.MathUtils.lerp(rig.rightArm.rotation.y, -0.16, re);
        rig.leftForeArm.rotation.x = THREE.MathUtils.lerp(rig.leftForeArm.rotation.x, -0.52, re);
        rig.rightForeArm.rotation.x = THREE.MathUtils.lerp(rig.rightForeArm.rotation.x, -0.52, re);
        rig.leftHand.rotation.set(0.22 * re, -0.78 * re, -0.06 * re);
        rig.rightHand.rotation.set(0.22 * re, 0.78 * re, 0.06 * re);
        rig.leftFingersPivot.rotation.x = THREE.MathUtils.lerp(rig.leftFingersPivot.rotation.x, 0.78 * ge, re);
        rig.rightFingersPivot.rotation.x = THREE.MathUtils.lerp(rig.rightFingersPivot.rotation.x, 0.78 * ge, re);
      } else if (this.captureSeq.phase === 'drag_dispatch') {
        rig.rightForeArm.rotation.z = 0;
        // Crouched backward while both hands haul the player by the legs smoothly down corridors
        rig.pelvisGroup.position.y -= 0.24;
        rig.torso.rotation.x += 0.34;
        rig.headGroup.rotation.x += 0.16;
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.92, 0.78);
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.92, 0.78);
        rig.leftForeArm.rotation.x = THREE.MathUtils.lerp(rig.leftForeArm.rotation.x, -0.36, 0.78);
        rig.rightForeArm.rotation.x = THREE.MathUtils.lerp(rig.rightForeArm.rotation.x, -0.36, 0.78);
        rig.leftHand.rotation.set(0.26, -0.88, -0.06);
        rig.rightHand.rotation.set(0.26, 0.88, 0.06);
        rig.leftFingersPivot.rotation.x = 0.82;
        rig.rightFingersPivot.rotation.x = 0.82;
      }

      this.updateVisualWorld(dt, nowSec);
      this.callbacks.onHighFreq?.({
        dread: 0.75,
        staticFlash: 0,
        jumpscareFlash: 0,
        bloodSplatter: 0,
        battery: this.player.battery,
        stamina: this.player.stamina,
        noise: 0.2,
        isHiding: false,
        breathRatio: 1,
        wakeRatio: 1,
        captureFadeAlpha: sample.fadeAlpha,
      });

      if (sample.completed && this.debugFreezeJumpscareSec === null) {
        this.isCapturing = false;
        this.captureMode = 'none';
        this.captureFromCeiling = false;
        this.assets.exitRig.forestGroup.visible = false;
        this.assets.exitRig.moonLight.intensity = 0;
        this.assets.exitRig.forestFillLight.intensity = 0;
        this.hemiLight.intensity = 0.095;
        this.scene.environmentIntensity = 0.085;
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.density = 0.074;
          this.scene.fog.color.setHex(0x020305);
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(0x020305);
        }
        this.jumpscareLight.intensity = 0;
        this.jumpscareLight.distance = 5.4;
        this.jumpscareRimLight.intensity = 0;
        this.jumpscareRimLight.distance = 4.8;
        this.jumpscareFlash = 0;
        this.bloodSplatter = 0;
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
        if (this.isCoop) {
          if (this.coopPendingMatchEnd) {
            const ended = this.coopPendingMatchEnd;
            this.coopPendingMatchEnd = null;
            this.outcome = ended.outcome;
            this.elapsedSec = ended.elapsedSec;
            this.deathReason = ended.reason;
            this.setPhase('gameover');
          } else {
            this.ensureSpectateTarget();
            this.showStatus('Вы погибли · Наблюдение за отрядом [Q]', 5.0);
            this.emitSnapshot(true);
          }
        } else if (this.captureSeq.variant === 'exit_intercept') {
          if (startGoodExitEnding(this.ending, this.chapter, { startAtTitle: true })) {
            this.setPhase('ending');
          } else {
            this.outcome = 'escaped';
            this.deathReason = this.captureSeq.deathReason;
            this.setPhase('gameover');
          }
        } else {
          const reason = this.captureSeq.deathReason || 'Наблюдатель выследил вас в темноте.';
          if (startBadObject4Ending(this.ending, reason, { startAtCrt: true })) {
            this.setPhase('ending');
          } else {
            this.outcome = 'caught';
            this.deathReason = reason;
            this.setPhase('gameover');
          }
        }
      }
      return;
    }

    if (!this.isCoop) {
      this.elapsedSec += dt;
    }
    this.hemiLight.intensity = 0.095;
    this.scene.environmentIntensity = 0.085;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.074;
      this.scene.fog.color.setHex(0x020305);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(0x020305);
    }
    this.jumpscareFlash = 0;
    this.bloodSplatter = 0;
    this.jumpscareLight.intensity = 0;
    this.jumpscareLight.distance = 5.4;
    this.jumpscareRimLight.intensity = 0;
    this.jumpscareRimLight.distance = 4.8;

    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) this.statusMessage = null;
    }

    // Animate falling/thrown glass bottles & flying glass shards
    this.stepBottleProjectilesAndShards(dt);

    // Step per-door anti-spam cooldowns and animate doors 1:1 with exact eased physics OBB rotation
    stepDoorCooldowns(this.doors, dt);
    for (const d of this.doors) {
      d.openAmount = stepDoorOpenAmount(d.openAmount, d.isOpen, dt);
      const rig = this.assets.doorRigs.get(d.id);
      if (rig) {
        rig.pivot.rotation.y = getDoorSwingAngle(d.openAmount, d.openDir ?? 1);
      }
    }

    // Animate remote teammates in Co-op
    if (this.isCoop) {
      this.updateRemoteAvatars(dt, nowSec);
    }

    const isSpectating = this.isCoop && (!this.localAlive || this.localEscaped);

    if (isSpectating) {
      // --- CO-OP SPECTATOR MODE (follow surviving teammate camera, cycle with [Q]) ---
      this.ensureSpectateTarget();
      this.assets.handsRig.root.visible = false;
      this.interactTarget = null;

      // Smoothly interpolate server Stalker
      const sDamp = Math.min(1, dt * 12);
      this.stalker.x += (this.coopStalkerTargetX - this.stalker.x) * sDamp;
      this.stalker.z += (this.coopStalkerTargetZ - this.stalker.z) * sDamp;
      let dSYaw = this.coopStalkerTargetYaw - this.stalker.yaw;
      while (dSYaw > Math.PI) dSYaw -= Math.PI * 2;
      while (dSYaw < -Math.PI) dSYaw += Math.PI * 2;
      this.stalker.yaw += dSYaw * sDamp;

      this.assets.stalkerRig.root.position.set(this.stalker.x, this.stalker.y, this.stalker.z);
      this.assets.stalkerRig.root.rotation.y = this.stalker.yaw;
      this.applyStalkerPoseVisual(
        dt,
        this.stalker.stance,
        this.stalker.phase,
        this.stalker.wallNormal,
        this.stalker.climbProgress,
        this.stalker.climbWallNormal,
        this.stalker.climbSide,
        this.stalker.climbDropFast,
        this.stalker.walkCycle,
        nowSec,
        this.stalker.emInterference,
        this.stalker.phase === 'hunt',
        false
      );

      const spectated = this.spectateTargetId
        ? this.remoteAvatars.get(this.spectateTargetId)
        : undefined;
      const camX = spectated ? spectated.x : this.player.x;
      const camY = spectated ? spectated.eyeHeight : this.player.y + this.player.eyeHeight;
      const camZ = spectated ? spectated.z : this.player.z;
      const camYaw = spectated ? spectated.yaw : this.player.yaw;
      const camPitch = spectated ? spectated.pitch : this.player.pitch;
      const camTorchOn = spectated ? spectated.sync.flashlightOn : false;

      this.camera.position.set(camX, camY, camZ);
      _euler.set(camPitch, camYaw, 0);
      this.camera.quaternion.setFromEuler(_euler);

      this.camera.updateMatrixWorld(true);
      this.camera.getWorldDirection(_camForward);
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_camForward, 12);
      this.flashlight.intensity = camTorchOn ? 34 : 0;
      this.flashlightBounce.position.copy(this.camera.position).addScaledVector(_camForward, 0.75);
      this.flashlightBounce.intensity = camTorchOn ? 2.0 : 0;

      this.stalker.distanceToPlayer = Math.hypot(this.stalker.x - camX, this.stalker.z - camZ);
      this.updateVisualWorld(dt, nowSec);

      this.audio.updateSpatialAndAtmosphere(
        dt,
        camX,
        camY,
        camZ,
        camYaw,
        this.stalker.x,
        this.stalker.y + 1.4,
        this.stalker.z,
        this.stalker.emInterference,
        this.stalker.phase === 'hunt'
      );

      this.callbacks.onHighFreq?.({
        dread: this.stalker.emInterference * 0.75,
        staticFlash: this.staticFlash,
        jumpscareFlash: 0,
        bloodSplatter: 0,
        battery: 100,
        stamina: 100,
        noise: 0,
        isHiding: Boolean(spectated?.sync.hidingLockerId),
        breathRatio: 1,
        wakeRatio: 1,
        captureFadeAlpha: 0,
      });

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitSnapshot(false);
      }
      return;
    }

    // Wake-up prologue cutscene (first 4.6s after startGame: floor or Dispatch hospital bed rise)
    let wakeRatio = 1;
    let wakeDropY = 0;
    let wakePitch = 0;
    let wakeRoll = 0;
    if (!this.isCoop && this.wakeTimer > 0) {
      this.wakeTimer = Math.max(0, this.wakeTimer - dt);
      const w = 1 - this.wakeTimer / this.wakeDuration;
      wakeRatio = THREE.MathUtils.clamp(w, 0, 1);
      if (this.wakeMode === 'bed') {
        if (w < 0.36) {
          const b = w / 0.36;
          const be = b * b * (3 - 2 * b);
          this.player.x = DISPATCH_BED_POS.x;
          this.player.z = DISPATCH_BED_POS.z;
          wakeDropY = THREE.MathUtils.lerp(-0.84, -0.46, be);
          wakePitch = THREE.MathUtils.lerp(0.24, -0.08, be);
          wakeRoll = Math.sin((1 - b) * Math.PI) * 0.22 * (1 - be);
        } else if (w < 0.70) {
          const r = (w - 0.36) / 0.34;
          const re = r * r * (3 - 2 * r);
          this.player.x = THREE.MathUtils.lerp(DISPATCH_BED_POS.x, DISPATCH_BED_WAKE_POS.x, re);
          this.player.z = THREE.MathUtils.lerp(DISPATCH_BED_POS.z, DISPATCH_BED_WAKE_POS.z, re);
          wakeDropY = THREE.MathUtils.lerp(-0.46, 0, re);
          wakePitch = THREE.MathUtils.lerp(-0.08, 0, re);
          wakeRoll = 0;
          if (r > 0.92) {
            markExploredAroundPlayer(this.player);
          }
        } else {
          this.player.x = DISPATCH_BED_WAKE_POS.x;
          this.player.z = DISPATCH_BED_WAKE_POS.z;
        }
      } else {
        const wakeEase = w * w * (3 - 2 * w);
        wakeDropY = -(1 - wakeEase) * 0.88;
        wakePitch = -(1 - wakeEase) * 0.28;
        wakeRoll = Math.sin((1 - w) * Math.PI * 1.1) * 0.24 * (1 - wakeEase);
      }
    }

    // Keyboard turning
    const turnSpeed = 2.05;
    if (this.keys.has('ArrowLeft')) this.applyLookDelta(-turnSpeed * dt, 0);
    if (this.keys.has('ArrowRight')) this.applyLookDelta(turnSpeed * dt, 0);

    // Movement
    let forward = 0;
    let strafe = 0;
    if (wakeRatio >= 0.70) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
      if (this.keys.has('KeyD')) strafe += 1;
      if (this.keys.has('KeyA')) strafe -= 1;
    }

    const moving = (forward !== 0 || strafe !== 0) && this.player.hidingLockerId === null;
    const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const curGrid = worldToGrid(this.player.x, this.player.z);
    const inVentNow = getTileKind(curGrid.gx, curGrid.gz) === 'vent';

    if (this.player.hidingLockerId !== null) {
      this.crouchToggled = false;
    }

    // Crouch uses safe [C] toggle (no Ctrl+W browser tab close!)
    const wantsCrouch = this.crouchToggled;

    const survival = stepPlayerSurvival(this.player, {
      moving,
      wantsSprint,
      wantsCrouch,
      wantsCrank: false,
      inVent: inVentNow,
      stalkerDistance: this.stalker.distanceToPlayer,
      dt,
      difficulty: this.difficulty,
    });

    if (moving) {
      markTutorialEvent(this.tutorial, 'moved');
    }

    // Reworked Locker breath-hold cues & suffocation
    if (this.breathGaspCooldown > 0) this.breathGaspCooldown = Math.max(0, this.breathGaspCooldown - dt);
    if (this.ventHintCooldown > 0) this.ventHintCooldown = Math.max(0, this.ventHintCooldown - dt);

    if (survival.suffocated) {
      this.player.hidingLockerId = null;
      this.audio.playBreathGasp(1.0);
      const reason = 'Вы задохнулись, слишком долго скрываясь в шкафу без воздуха.';
      if (startBadObject4Ending(this.ending, reason)) {
        this.setPhase('ending');
      } else {
        this.outcome = 'caught';
        this.deathReason = reason;
        this.setPhase('gameover');
      }
      return;
    }
    if (this.player.hidingLockerId && this.player.breathRemaining < 6.2 && this.breathGaspCooldown <= 0) {
      const panic = Math.max(0.25, Math.min(1, (6.2 - this.player.breathRemaining) / 6.2));
      this.audio.playBreathGasp(panic);
      this.breathGaspCooldown = panic > 0.6 ? 1.05 : 1.75;
    }

    if (survival.crankTick) {
      markTutorialEvent(this.tutorial, 'flashlight_used');
      this.audio.playDynamoCrank();
      this.cameraTrauma = Math.min(0.4, this.cameraTrauma + 0.08);
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_noise',
          x: this.player.x,
          z: this.player.z,
          radius: 13.5,
          priority: 'normal',
        });
      }
    }
    if (survival.usedSpareBattery) {
      this.audio.playBatteryPickup();
      this.showStatus('Запасная батарейка установлена (+45%)', 3.4);
    }

    if (moving && survival.effectiveMoveSpeed > 0) {
      const len = Math.hypot(forward, strafe);
      const nf = forward / len;
      const ns = strafe / len;
      const sinY = Math.sin(this.player.yaw);
      const cosY = Math.cos(this.player.yaw);

      const moveX = (-sinY * nf + cosY * ns) * survival.effectiveMoveSpeed * dt;
      const moveZ = (-cosY * nf - sinY * ns) * survival.effectiveMoveSpeed * dt;

      const canEnterVents = this.player.isCrouching || this.player.inVent || wantsCrouch;
      const nextGrid = worldToGrid(this.player.x + moveX * 3.0, this.player.z + moveZ * 3.0);
      if (!canEnterVents && getTileKind(nextGrid.gx, nextGrid.gz) === 'vent' && this.ventHintCooldown <= 0) {
        this.showStatus('Нажмите [C], чтобы присесть и пролезть в вентиляцию', 3.0);
        this.ventHintCooldown = 4.2;
      }

      const resolved = resolveCircleWallCollision(
        this.player.x + moveX,
        this.player.z + moveZ,
        PLAYER_RADIUS,
        this.doors,
        false,
        this.player.floor,
        canEnterVents,
        this.getObstacleContextForCollision(true)
      );
      const actualDist = Math.hypot(resolved.x - this.player.x, resolved.z - this.player.z);
      this.player.x = resolved.x;
      this.player.z = resolved.z;

      const postGrid = worldToGrid(this.player.x, this.player.z);
      this.player.inVent = getTileKind(postGrid.gx, postGrid.gz) === 'vent';

      this.bobCycle += actualDist * (this.player.isSprinting ? 2.55 : 2.15);
      const stepBucket = Math.floor(this.bobCycle / Math.PI);
      if (stepBucket > this.lastFootstepBucket) {
        this.lastFootstepBucket = stepBucket;
        if (this.player.inVent) {
          this.audio.playVentCrawlStep();
        } else {
          this.audio.playPlayerFootstep(this.player.isSprinting, this.player.isCrouching);
        }
      }
      markExploredAroundPlayer(this.player);
    }

    // Continuous 3-floor stairwell elevation & physical gravity fall (runs even if player releases WASD mid-fall!)
    const support = getGroundSupportElevation(this.player.x, this.player.z, this.player.y, this.player.floor);
    if (this.player.y > support.y + 0.02) {
      this.playerVy = Math.max(-18, this.playerVy - 22 * dt);
      this.player.y = Math.max(support.y, this.player.y + this.playerVy * dt);
      if (this.player.y <= support.y + 0.005) {
        if (this.playerVy < -3.0) {
          this.audio.playPlayerFootstep(true, false);
          this.cameraTrauma = Math.min(0.65, this.cameraTrauma + Math.min(0.38, Math.abs(this.playerVy) * 0.032));
        }
        this.playerVy = 0;
        this.player.y = support.y;
      }
    } else {
      this.player.y = support.y;
      this.playerVy = 0;
    }
    if (support.floor !== this.player.floor) {
      this.player.floor = support.floor;
      this.showStatus(`Этаж ${support.floor + 1} из ${FLOOR_COUNT}`, 2.4);
    }

    if (this.isCoop) {
      // Optimized dirty-checked 15Hz player pose sync with 0.5s heartbeat
      this.coopPoseSendAccum += dt;
      this.coopPoseHeartbeatAccum += dt;
      if (this.coopPoseSendAccum >= 0.066) {
        this.coopPoseSendAccum = 0;
        this.sendCoopPoseIfDirty(false, this.coopPoseHeartbeatAccum >= 0.5);
      }

      // Smoothly interpolate authoritative server Stalker
      const sDamp = Math.min(1, dt * 12);
      this.stalker.x += (this.coopStalkerTargetX - this.stalker.x) * sDamp;
      this.stalker.z += (this.coopStalkerTargetZ - this.stalker.z) * sDamp;
      let dSYaw = this.coopStalkerTargetYaw - this.stalker.yaw;
      while (dSYaw > Math.PI) dSYaw -= Math.PI * 2;
      while (dSYaw < -Math.PI) dSYaw += Math.PI * 2;
      this.stalker.yaw += dSYaw * sDamp;
      this.stalker.distanceToPlayer = Math.hypot(
        this.stalker.x - this.player.x,
        this.stalker.z - this.player.z
      );

      // Local proximity dread cue when the server Stalker draws close
      if (this.coopProximityCooldown > 0) {
        this.coopProximityCooldown = Math.max(0, this.coopProximityCooldown - dt);
      }
      if (this.stalker.distanceToPlayer < 13.5 && this.coopProximityCooldown <= 0) {
        this.audio.playProximityDreadCue();
        this.coopProximityCooldown = 26;
      }
    } else {
      // Step active TV/Radio distractions before AI so stimuli reach Stalker immediately
      const distRes = stepDistractions(this.distractions, this.stalker, dt);
      for (const stim of distRes.emittedStimuli) {
        this.pendingSounds.push(stim);
      }
      for (const smashed of distRes.silencedDevices) {
        if (smashed.floor === this.player.floor) {
          this.audio.playGlassBreak();
          this.showStatus(`Сущность разбила «${smashed.label}»!`, 3.4);
        }
      }

      // Subtle atmospheric bunker water drips & distant pipe creaks when safe
      this.ambientDetailTimer -= dt;
      if (this.ambientDetailTimer <= 0) {
        this.ambientDetailTimer = 9 + Math.random() * 8;
        if (this.stalker.distanceToPlayer > 11 && !this.player.hidingLockerId) {
          this.audio.playAmbientBunkerDetail(Math.random() < 0.58 ? 'drip' : 'creak');
        }
      }

      // Step local solo intelligent Stalker AI (strict stealth LOS, distractions, vent/locker rules)
      const aiResult = stepStalkerAI(
        this.stalker,
        this.player,
        this.doors,
        this.difficulty,
        dt,
        this.pendingSounds,
        Math.random,
        {
          chapterConfig: this.chapterConfig,
          elapsedSec: this.elapsedSec,
          obstacles: this.getObstacleContextForCollision(false),
        }
      );
      this.pendingSounds.length = 0;

      if (aiResult.openedDoorId) {
        this.audio.playDoorCreak();
      }
      if (this.stalker.justPoundedVent) {
        this.audio.playVentPound();
        this.cameraTrauma = Math.min(0.85, this.cameraTrauma + 0.42);
        this.showStatus('Оно бьёт по вентиляции! Выбирайтесь в другой выход!', 2.6);
      }
      if (this.stalker.justTestedLocker) {
        this.audio.playLockerScrape();
        this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.14);
        this.showStatus('Оно проверяет шкафы рядом — не шевелитесь и следите за дыханием!', 2.8);
      }
      if (this.stalker.justTriggeredAmbush) {
        this.audio.playAmbushSting();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.52);
        this.staticFlash = 0.68;
      }
      if (this.stalker.justTriggeredProximityCue) {
        this.audio.playProximityDreadCue();
      }
      const isStalkerChasing =
        this.stalker.phase === 'hunt' &&
        this.stalker.telegraphTimer <= 0;

      this.audio.updateStalkerRunningSound(
        isStalkerChasing,
        this.stalker.distanceToPlayer,
        this.difficulty === 'nightmare' ? 1.12 : 1.04
      );

      if (this.stalker.justStumbled) {
        if (this.stalker.floor === this.player.floor && this.stalker.distanceToPlayer < 13.5) {
          this.audio.playStalkerFootstep(true, true, this.stalker.distanceToPlayer);
        }
        if (this.stalker.distanceToPlayer < 14) {
          const proximity = 1 - this.stalker.distanceToPlayer / 14;
          this.cameraTrauma = Math.min(0.45, this.cameraTrauma + proximity * 0.18);
        }
      }

      const curDropStage: DropStage = this.stalker.dropStage ?? 'none';
      if (curDropStage === 'land' && this.prevDropStage !== 'land') {
        if (this.stalker.floor === this.player.floor && this.stalker.distanceToPlayer < 14) {
          this.audio.playStalkerFootstep(true, true, this.stalker.distanceToPlayer);
          const impactProx = 1 - this.stalker.distanceToPlayer / 14;
          this.cameraTrauma = Math.min(0.65, this.cameraTrauma + impactProx * 0.38);
        }
      }
      this.prevDropStage = curDropStage;

      if (this.stalker.justFootstep) {
        const sameFloor = this.stalker.floor === this.player.floor;
        if (
          sameFloor &&
          this.stalker.distanceToPlayer < 13.5 &&
          (!isStalkerChasing || !this.audio.isStalkerRunningAudioReady())
        ) {
          this.audio.playStalkerFootstep(
            this.stalker.phase === 'hunt',
            this.stalker.stance !== 'bipedal',
            this.stalker.distanceToPlayer
          );
        }
      }

      // Trigger standard Jumpscare Screamer on normal gameplay capture (Nights 1-3 drag-to-Dispatch is exit-intercept only)
      if (aiResult.caught) {
        const caughtInVent = Boolean(aiResult.caughtInVent);
        const fromCeiling =
          this.stalker.phase === 'ceiling_watch' ||
          this.stalker.stance === 'crawl_ceiling' ||
          this.stalker.climbProgress > 0.55;
        const reason = caughtInVent
          ? 'Тварь пробила вентиляционный короб и вытащила вас наружу.'
          : this.stalker.sawPlayerEnterLocker
            ? 'Сущность заметила или услышала вас внутри шкафа.'
            : 'Наблюдатель выследил вас в темноте.';
        this.triggerStandardScreamer(reason, { fromCeiling, caughtInVent });
        return;
      }

      // Step silent hallway hallucination silhouettes (lights do NOT vanish; vanishes only at point-blank with glitch dissolve)
      const effFlashlight =
        this.player.flashlightOn &&
        isFlashlightEquipped(this.player) &&
        (this.player.consumeLockTimer ?? 0) <= 0;
      const hallRes = stepHallucination(
        this.hallucination,
        {
          x: this.player.x,
          z: this.player.z,
          yaw: this.player.yaw,
          floor: this.player.floor,
          flashlightOn: effFlashlight,
          battery: this.player.battery,
          hidingLockerId: this.player.hidingLockerId,
          inVent: this.player.inVent,
        },
        this.stalker,
        this.doors,
        dt
      );
      if (hallRes.justVanished) {
        this.audio.playHallucinationVanish();
        this.staticFlash = Math.min(1, this.staticFlash + 0.34);
        this.cameraTrauma = Math.min(0.5, this.cameraTrauma + 0.16);
        this.hallucinationGlitchTimer = 0.48;
        this.hallucinationLastX = this.hallucination.x;
        this.hallucinationLastY = getFloorBaseY(this.hallucination.floor);
        this.hallucinationLastZ = this.hallucination.z;
        this.hallucinationLastYaw = this.hallucination.yaw;
      }
      const hallRig = this.assets.hallucinationRig;
      if (this.hallucination.active) {
        hallRig.visible = true;
        hallRig.scale.set(1, 1, 1);
        hallRig.position.set(
          this.hallucination.x,
          getFloorBaseY(this.hallucination.floor),
          this.hallucination.z
        );
        hallRig.rotation.y = this.hallucination.yaw;
      } else if (this.hallucinationGlitchTimer > 0) {
        this.hallucinationGlitchTimer = Math.max(0, this.hallucinationGlitchTimer - dt);
        const gProg = 1 - this.hallucinationGlitchTimer / 0.48;
        const glitchBlink = Math.sin(nowSec * 65.0) > -0.45;
        hallRig.visible = this.hallucinationGlitchTimer > 0 && glitchBlink;
        const jitterX = Math.sin(nowSec * 92.0) * 0.14 * (1 - gProg * 0.4);
        const jitterZ = Math.cos(nowSec * 84.0) * 0.14 * (1 - gProg * 0.4);
        hallRig.position.set(
          this.hallucinationLastX + jitterX,
          this.hallucinationLastY + gProg * 0.08,
          this.hallucinationLastZ + jitterZ
        );
        hallRig.rotation.y = this.hallucinationLastYaw + Math.sin(nowSec * 58.0) * 0.35;
        const shrink = Math.max(0.15, 1 - gProg * 0.85);
        hallRig.scale.set(1 + gProg * 0.18, shrink, 1 - gProg * 0.25);
      } else {
        hallRig.visible = false;
        hallRig.scale.set(1, 1, 1);
      }
    }

    if (this.isCoop) {
      this.assets.hallucinationRig.visible = false;
    }

    // Update Stalker 3D rig on its true 3-floor elevation (y)
    const targetStumbleW = this.stalker.stumbleTimer > 0 ? 1 : 0;
    this.stalkerStumbleWeight += (targetStumbleW - this.stalkerStumbleWeight) * Math.min(1, dt * 6.0);

    const soundReactW = Math.min(1, (this.stalker.soundReactTimer ?? 0) / 0.45);
    let soundReactRelYaw = 0;
    if (this.stalker.soundReactYaw !== undefined) {
      let dy = this.stalker.soundReactYaw - this.stalker.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      soundReactRelYaw = THREE.MathUtils.clamp(dy, -0.9, 0.9);
    }

    this.assets.stalkerRig.root.position.set(this.stalker.x, this.stalker.y, this.stalker.z);
    this.assets.stalkerRig.root.rotation.y = this.stalker.yaw;
    this.applyStalkerPoseVisual(
      dt,
      this.stalker.stance,
      this.stalker.phase,
      this.stalker.wallNormal,
      this.stalker.climbProgress,
      this.stalker.climbWallNormal,
      this.stalker.climbSide,
      this.stalker.climbDropFast,
      this.stalker.walkCycle,
      nowSec,
      this.stalker.emInterference,
      this.stalker.phase === 'hunt',
      false,
      this.stalkerStumbleWeight,
      this.stalker.currentSpeed,
      this.stalker.dropStage ?? 'none',
      this.stalker.dropTimer ?? 0,
      soundReactW,
      soundReactRelYaw,
      this.stalker.peekLean ?? 0,
      this.stalker.ventEntryBlend ?? 0
    );

    // Camera pose + decaying impact trauma shake + Corner-Peek + Wake-Up Cutscene (zero proximity tremor)
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.45);
    this.staticFlash = Math.max(0, this.staticFlash - dt * 1.6);

    const traumaMag = this.reducedMotion ? 0 : this.cameraTrauma * this.cameraTrauma * 0.045;

    const bobY =
      this.reducedMotion || this.player.hidingLockerId
        ? 0
        : Math.sin(this.bobCycle * 2) * (this.player.isSprinting ? 0.055 : 0.032);
    const bobX =
      this.reducedMotion || this.player.hidingLockerId
        ? 0
        : Math.cos(this.bobCycle) * 0.022;

    // Corner-Peek (camera leans around cover with swept collision clamp while player hitbox remains safe)
    const canPeek = !this.player.hidingLockerId && !this.player.inVent && wakeRatio >= 0.70;
    const peekTarget = canPeek
      ? (this.keys.has(this.controlBindings.peekRightKey) ? 1 : 0) -
        (this.keys.has(this.controlBindings.peekLeftKey) ? 1 : 0)
      : 0;
    this.peekAmount += (peekTarget - this.peekAmount) * Math.min(1, dt * 10.5);
    if (Math.abs(this.peekAmount) < 0.002 && peekTarget === 0) {
      this.peekAmount = 0;
    }

    let peekOffX = 0;
    let peekOffZ = 0;
    if (Math.abs(this.peekAmount) > 0.004) {
      const rightX = Math.cos(this.player.yaw);
      const rightZ = -Math.sin(this.player.yaw);
      const maxOffset = 0.56 * this.peekAmount;
      let safeX = this.player.x;
      let safeZ = this.player.z;
      if (!this.peekObstacleCtx) {
        this.peekObstacleCtx = {
          crates: this.crates,
          fuses: this.fuses,
          codeSafe: this.codeSafe,
          lockers: this.lockers,
          notes: this.notes,
          distractions: this.distractions,
          ventGrates: this.ventGrates,
          ignoreLockerId: null,
          entityY: this.player.y,
        };
      } else {
        this.peekObstacleCtx.crates = this.crates;
        this.peekObstacleCtx.fuses = this.fuses;
        this.peekObstacleCtx.codeSafe = this.codeSafe;
        this.peekObstacleCtx.lockers = this.lockers;
        this.peekObstacleCtx.notes = this.notes;
        this.peekObstacleCtx.distractions = this.distractions;
        this.peekObstacleCtx.ventGrates = this.ventGrates;
        this.peekObstacleCtx.ignoreLockerId = null;
        this.peekObstacleCtx.entityY = this.player.y;
      }
      for (let stepIdx = 1; stepIdx <= 4; stepIdx++) {
        const frac = stepIdx / 4;
        const probeX = this.player.x + rightX * maxOffset * frac;
        const probeZ = this.player.z + rightZ * maxOffset * frac;
        const col = resolveCircleWallCollision(
          probeX,
          probeZ,
          0.24,
          this.doors,
          false,
          this.player.floor,
          false,
          this.peekObstacleCtx
        );
        safeX = col.x;
        safeZ = col.z;
        if (Math.hypot(col.x - probeX, col.z - probeZ) > 0.04) {
          break;
        }
      }
      peekOffX = safeX - this.player.x;
      peekOffZ = safeZ - this.player.z;
    }

    const playerCamY = Math.max(this.player.y + 0.35, this.player.y + this.player.eyeHeight + wakeDropY);
    this.camera.position.set(
      this.player.x + Math.cos(this.player.yaw) * bobX + peekOffX + (Math.random() - 0.5) * traumaMag,
      playerCamY + bobY + (Math.random() - 0.5) * traumaMag,
      this.player.z - Math.sin(this.player.yaw) * bobX + peekOffZ + (Math.random() - 0.5) * traumaMag
    );

    _euler.set(
      this.player.pitch + wakePitch + (Math.random() - 0.5) * traumaMag * 0.8,
      this.player.yaw + (Math.random() - 0.5) * traumaMag * 0.8,
      -this.peekAmount * 0.13 +
        wakeRoll +
        (this.player.isCranking ? Math.sin(nowSec * 18) * 0.02 : 0)
    );
    this.camera.quaternion.setFromEuler(_euler);

    // Animate visible First-Person Black-Gloved Right Hand & Handheld Dynamo Flashlight
    this.updateFirstPersonHands(dt, nowSec, moving);

    // Update flashlight beam, world props, dynamic lamps, and 3D audio (with dead-silence ducking!)
    this.updateFlashlightRig(dt, nowSec);
    this.updateVisualWorld(dt, nowSec);

    this.audio.updateSpatialAndAtmosphere(
      dt,
      this.player.x,
      playerCamY,
      this.player.z,
      this.player.yaw,
      this.stalker.x,
      this.stalker.y + 1.4,
      this.stalker.z,
      this.stalker.emInterference,
      this.stalker.phase === 'hunt'
    );

    const activeChapter = this.isCoop ? undefined : this.chapterConfig;
    this.interactTarget = findBestInteractTarget(
      this.player,
      this.fuses,
      this.notes,
      this.doors,
      this.lockers,
      this.crates,
      this.difficulty,
      {
        keys: this.keysEntities,
        codeSafe: this.codeSafe,
        ventKeycard: this.ventKeycard,
        pickups: this.pickups,
        distractions: this.distractions,
        ventGrates: this.ventGrates,
        unlockedNotebookCount: this.isCoop ? 0 : this.unlockedNotebookEntries,
        chapterConfig: activeChapter,
      }
    );

    // Timed hold-[E] fuse installation
    const holdingAtBreaker =
      this.keys.has('KeyE') &&
      this.interactTarget?.kind === 'breaker' &&
      Boolean(this.interactTarget.holdAction);
    const installRes = stepFuseInstallation(
      this.player,
      this.difficulty,
      holdingAtBreaker,
      dt,
      activeChapter
    );
    if (installRes.tickSound) {
      this.audio.playBreakerSpark(false);
      this.cameraTrauma = Math.min(0.35, this.cameraTrauma + 0.06);
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_noise',
          x: this.player.x,
          z: this.player.z,
          radius: 10.5,
          priority: 'normal',
        });
      } else {
        this.pendingSounds.push({
          x: this.player.x,
          z: this.player.z,
          floor: this.player.floor,
          radius: 10.5,
          priority: 'normal',
        });
      }
    }
    if (installRes.completedFuse) {
      if (this.isCoop) {
        this.coopSend?.({
          type: 'player_interact',
          kind: 'breaker',
          id: 'main_breaker',
        });
      } else {
        const bRes = completeSingleFuseInstall(this.player, this.difficulty, activeChapter);
        if (bRes.noiseBurst) this.pendingSounds.push(bRes.noiseBurst);
        if (bRes.statusMessage) this.showStatus(bRes.statusMessage, 4.4);
        if (bRes.soundEvent === 'breaker_alarm') {
          markTutorialEvent(this.tutorial, 'installed_fuse');
          markTutorialEvent(this.tutorial, 'powered_breaker');
          this.audio.playBreakerSpark(true);
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
          this.staticFlash = 0.6;
        } else if (bRes.soundEvent === 'breaker_insert') {
          markTutorialEvent(this.tutorial, 'installed_fuse');
          this.audio.playBreakerSpark(false);
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
        }
        this.emitSnapshot(true);
      }
    }

    this.callbacks.onHighFreq?.({
      dread: this.stalker.emInterference,
      staticFlash: this.staticFlash,
      jumpscareFlash: 0,
      bloodSplatter: 0,
      battery: this.player.battery,
      stamina: this.player.stamina,
      noise: this.player.noiseLevel,
      isHiding: this.player.hidingLockerId !== null,
      breathRatio: Math.max(0, Math.min(1, this.player.breathRemaining / LOCKER_MAX_BREATH_SEC)),
      wakeRatio,
      captureFadeAlpha: 0,
    });

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitSnapshot(false);
    }
  }

  /**
   * Animates the visible anatomical human right hand & handheld dynamo flashlight (no left hand).
   */
  private updateFirstPersonHands(
    dt: number,
    nowSec: number,
    moving: boolean
  ): void {
    const h = this.assets.handsRig;
    const equipped = isFlashlightEquipped(this.player) && (this.player.consumeLockTimer ?? 0) <= 0;
    h.root.visible = !this.player.hidingLockerId && equipped;
    if (!h.root.visible) return;

    const bobScale = this.reducedMotion ? 0 : moving ? (this.player.isSprinting ? 1.5 : 1.0) : 0.18;
    const breath = Math.sin(nowSec * 1.8) * 0.005;
    const walkX = Math.cos(this.bobCycle) * 0.016 * bobScale;
    const walkY = Math.abs(Math.sin(this.bobCycle)) * 0.018 * bobScale;

    // Compact handheld dynamo flashlight (no 3D hand mesh): lifts smoothly when ON
    const targetRightX = this.player.isCranking ? 0.145 : 0.175;
    const targetRightY = (this.player.flashlightOn ? -0.148 : -0.215) + breath - walkY;
    const targetRightZ = this.player.isCranking ? -0.33 : -0.365;

    h.rightArm.position.x += (targetRightX + walkX - h.rightArm.position.x) * Math.min(1, dt * 12);
    h.rightArm.position.y += (targetRightY - h.rightArm.position.y) * Math.min(1, dt * 12);
    h.rightArm.position.z += (targetRightZ - h.rightArm.position.z) * Math.min(1, dt * 12);

    const targetRightRotX = this.player.isCranking ? 0.16 : this.player.flashlightOn ? 0.03 : -0.24;
    const targetRightRotY = this.player.isCranking ? 0.2 : -0.11;
    const targetRightRotZ = this.player.isCranking ? 0.12 + Math.sin(nowSec * 22) * 0.04 : 0.03;
    h.rightArm.rotation.x += (targetRightRotX - h.rightArm.rotation.x) * Math.min(1, dt * 12);
    h.rightArm.rotation.y += (targetRightRotY - h.rightArm.rotation.y) * Math.min(1, dt * 12);
    h.rightArm.rotation.z += (targetRightRotZ - h.rightArm.rotation.z) * Math.min(1, dt * 12);

    if (this.player.isCranking) {
      this.crankSpinAngle += dt * 14.0;
      h.crankPivot.rotation.x = this.crankSpinAngle;
    }

    // Visibly switch the 3D flashlight lens glow + volumetric dust beam ON/OFF!
    const activeLight =
      this.player.flashlightOn && this.player.battery > 0 && equipped
        ? this.flashlightIntensitySmooth
        : 0;
    h.lensMaterial.emissiveIntensity = 0.02 + activeLight * 2.8;
    h.lensMaterial.color.setHex(activeLight > 0.12 ? 0xfff6e0 : 0x252a2e);
    h.beamMaterial.opacity = activeLight * 0.028;
  }

  /**
   * Smoothly animates the 100% skeletal creature with:
   * - Crippled right-leg limp on floor
   * - Smooth 3-stage Floor -> Wall -> Ceiling climbing kinematics (zero teleporting / zero convulsions!)
   * - Predominantly calm, steady skull pose with rare slow head tilts
   */
  private applyStalkerPoseVisual(
    dt: number,
    stance: StalkerState['stance'],
    phase: StalkerPhase,
    wallNormal: { x: number; z: number } | null,
    climbProgress: number,
    climbWallNormal: { x: number; z: number } | null,
    climbSide: -1 | 1,
    climbDropFast: boolean,
    cycle: number,
    nowSec: number,
    em: number,
    hunting: boolean,
    isJumpscare: boolean,
    stumbleWeight = 0,
    actualSpeed?: number,
    dropStage: DropStage = 'none',
    dropTimer = 0,
    soundReactWeight = 0,
    soundReactYaw = 0,
    peekLean = 0,
    ventEntryBlend = 0
  ): void {
    if (isJumpscare) return;
    const rig = this.assets.stalkerRig;
    const isDropActive = dropStage !== 'none';
    const expDamp = (rate: number) => 1 - Math.exp(-rate * Math.min(0.05, Math.max(0.001, dt)));
    const damp = expDamp(isDropActive ? 16.5 : 8.8);

    const isAmbush = phase === 'ambush';
    const isCeilingWatch = phase === 'ceiling_watch' && climbProgress > 0.92 && !isDropActive;
    const isClimbingOrCeiling = climbProgress > 0.005;

    let targetY = 0;
    let targetOffX = 0;
    let targetOffZ = 0;
    let targetRoll = 0;
    let targetPitch = 0;
    let targetCrawl = 0;

    if (dropStage === 'prepare') {
      targetY = WALL_HEIGHT - 0.56;
      targetRoll = climbSide * Math.PI;
      targetCrawl = 1;
    } else if (dropStage === 'release' || dropStage === 'fall') {
      const kin = computeStalkerClimbKinematics(
        climbProgress,
        climbWallNormal,
        climbSide,
        WALL_HEIGHT,
        TILE_SIZE,
        true
      );
      targetY = kin.localY;
      targetOffX = kin.offsetX;
      targetOffZ = kin.offsetZ;
      targetRoll = kin.roll;
      targetPitch = kin.pitch;
      targetCrawl = 1;
    } else if (dropStage === 'land' || dropStage === 'hold' || dropStage === 'recover') {
      targetY = 0;
      targetRoll = 0;
      targetPitch = 0;
      targetCrawl = dropStage === 'recover' ? 0.35 : 1;
    } else if (isClimbingOrCeiling) {
      const kin = computeStalkerClimbKinematics(
        climbProgress,
        climbWallNormal,
        climbSide,
        WALL_HEIGHT,
        TILE_SIZE,
        climbDropFast
      );
      targetY = isCeilingWatch ? WALL_HEIGHT - 0.38 : kin.localY;
      targetOffX = kin.offsetX;
      targetOffZ = kin.offsetZ;
      targetRoll = kin.roll;
      targetPitch = kin.pitch;
      targetCrawl = Math.max(kin.crawlBlend, stance === 'crawl_floor' ? 1 : 0);
    } else if (isAmbush) {
      // Crouch lowering is already handled cleanly by pose.pelvisY inside stalkerRigKinematics;
      // keeping targetY = 0 prevents double-lowering the feet below the bunker floor!
      targetY = 0;
      targetCrawl = 0.22;
      const rootYaw = rig.root.rotation.y;
      targetOffX = Math.cos(rootYaw) * peekLean * 0.34;
      targetOffZ = -Math.sin(rootYaw) * peekLean * 0.34;
    } else if (stance === 'crawl_floor' || ventEntryBlend > 0.01) {
      targetY = 0;
      targetCrawl = stance === 'crawl_floor' ? 1 : ventEntryBlend;
    } else if ((stance === 'crawl_wall_left' || stance === 'crawl_wall_right') && wallNormal) {
      targetY = 1.65;
      const wallPush = TILE_SIZE * 0.36;
      targetOffX = -wallNormal.x * wallPush;
      targetOffZ = -wallNormal.z * wallPush;
      targetRoll = stance === 'crawl_wall_left' ? -Math.PI / 2 : Math.PI / 2;
      targetCrawl = 1;
    }

    this.stancePosY += (targetY - this.stancePosY) * damp;
    this.stanceOffsetX += (targetOffX - this.stanceOffsetX) * damp;
    this.stanceOffsetZ += (targetOffZ - this.stanceOffsetZ) * damp;
    this.stancePitch += (targetPitch - this.stancePitch) * damp;

    // Continuous non-convulsive roll interpolation (follows climbSide cleanly without sign flips)
    let dRoll = targetRoll - this.stanceRoll;
    if (!isClimbingOrCeiling && !isDropActive) {
      while (dRoll > Math.PI) dRoll -= Math.PI * 2;
      while (dRoll < -Math.PI) dRoll += Math.PI * 2;
    }
    this.stanceRoll += dRoll * damp;
    this.stanceCrawlBlend += (targetCrawl - this.stanceCrawlBlend) * damp;

    // Apply world-space wall offset in root local coordinates
    const rootYaw = rig.root.rotation.y;
    const cosY = Math.cos(rootYaw);
    const sinY = Math.sin(rootYaw);
    const localOffX = this.stanceOffsetX * cosY - this.stanceOffsetZ * sinY;
    const localOffZ = this.stanceOffsetX * sinY + this.stanceOffsetZ * cosY;

    rig.bodyPivot.position.set(localOffX, this.stancePosY, localOffZ);
    rig.bodyPivot.rotation.set(this.stancePitch, 0, this.stanceRoll);
    rig.contactShadow.visible =
      !isClimbingOrCeiling &&
      dropStage !== 'prepare' &&
      dropStage !== 'release' &&
      dropStage !== 'fall' &&
      (stance === 'bipedal' || stance === 'crawl_floor');

    // Track smooth angular turning velocity (rad/s) for natural spinal banking into turns
    let dYaw = rootYaw - this.prevStalkerYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.prevStalkerYaw = rootYaw;
    const rawTurnVel = dt > 0.001 ? THREE.MathUtils.clamp(dYaw / dt, -5, 5) : 0;
    this.stalkerTurnVelSmooth += (rawTurnVel - this.stalkerTurnVelSmooth) * Math.min(1, dt * 8);

    const moveSpeedRatio =
      actualSpeed !== undefined
        ? THREE.MathUtils.clamp(actualSpeed / 4.2, 0, 1)
        : hunting
          ? 1.0
          : phase === 'investigate' || phase === 'search'
            ? 0.65
            : 0.45;

    const dropDur =
      dropStage === 'prepare'
        ? 0.22
        : dropStage === 'release'
          ? 0.14
          : dropStage === 'fall'
            ? 0.44
            : dropStage === 'land'
              ? 0.26
              : dropStage === 'hold'
                ? 0.34
                : 0.28;
    const dropStageT = dropStage === 'none' ? 0 : THREE.MathUtils.clamp(dropTimer / dropDur, 0, 1);

    const pose = stepStalkerAnimFrame(
      this.stalkerAnimCtrl,
      {
        stance,
        phase,
        crawlBlend: this.stanceCrawlBlend,
        cycle,
        nowSec,
        emInterference: em,
        hunting,
        isAmbush,
        isCeilingWatch,
        turnVelocity: this.stalkerTurnVelSmooth,
        moveSpeedRatio,
        stumbleWeight,
        climbProgress,
        dropStage,
        dropStageT,
        soundReactWeight,
        soundReactYaw,
        peekLean: isAmbush ? peekLean : 0,
      },
      dt
    );

    // Apply hierarchical skeletal pose with layered exponential damping:
    // pelvis/spine carry organic weight while limbs & head track responsively with zero snapping!
    const spineDamp = expDamp(isDropActive ? 22 : hunting ? 17.5 : 13.5);
    const limbDamp = expDamp(isDropActive ? 26 : hunting ? 22.5 : 17.5);
    const fineDamp = expDamp(isDropActive ? 24 : 16.0);

    rig.pelvisGroup.position.set(
      0,
      rig.pelvisGroup.position.y + (pose.pelvisY - rig.pelvisGroup.position.y) * spineDamp,
      0
    );
    rig.pelvisGroup.rotation.x += (pose.pelvisRot.x - rig.pelvisGroup.rotation.x) * spineDamp;
    rig.pelvisGroup.rotation.y += (pose.pelvisRot.y - rig.pelvisGroup.rotation.y) * spineDamp;
    rig.pelvisGroup.rotation.z += (pose.pelvisRot.z - rig.pelvisGroup.rotation.z) * spineDamp;

    rig.torso.position.set(0, STALKER_RIG_DIMS.torsoMountY, STALKER_RIG_DIMS.torsoMountZ);
    rig.torso.rotation.x += (pose.torsoRot.x - rig.torso.rotation.x) * spineDamp;
    rig.torso.rotation.y += (pose.torsoRot.y - rig.torso.rotation.y) * spineDamp;
    rig.torso.rotation.z += (pose.torsoRot.z - rig.torso.rotation.z) * spineDamp;

    rig.leftLeg.rotation.x += (pose.leftLegRot.x - rig.leftLeg.rotation.x) * limbDamp;
    rig.leftLeg.rotation.y += (pose.leftLegRot.y - rig.leftLeg.rotation.y) * limbDamp;
    rig.leftLeg.rotation.z += (pose.leftLegRot.z - rig.leftLeg.rotation.z) * limbDamp;
    rig.rightLeg.rotation.x += (pose.rightLegRot.x - rig.rightLeg.rotation.x) * limbDamp;
    rig.rightLeg.rotation.y += (pose.rightLegRot.y - rig.rightLeg.rotation.y) * limbDamp;
    rig.rightLeg.rotation.z += (pose.rightLegRot.z - rig.rightLeg.rotation.z) * limbDamp;

    rig.leftShin.rotation.x += (pose.leftShinRotX - rig.leftShin.rotation.x) * limbDamp;
    rig.rightShin.rotation.x += (pose.rightShinRotX - rig.rightShin.rotation.x) * limbDamp;

    rig.leftFoot.rotation.x += (pose.leftFootRot.x - rig.leftFoot.rotation.x) * limbDamp;
    rig.leftFoot.rotation.y += (pose.leftFootRot.y - rig.leftFoot.rotation.y) * limbDamp;
    rig.leftFoot.rotation.z += (pose.leftFootRot.z - rig.leftFoot.rotation.z) * limbDamp;
    rig.rightFoot.rotation.x += (pose.rightFootRot.x - rig.rightFoot.rotation.x) * limbDamp;
    rig.rightFoot.rotation.y += (pose.rightFootRot.y - rig.rightFoot.rotation.y) * limbDamp;
    rig.rightFoot.rotation.z += (pose.rightFootRot.z - rig.rightFoot.rotation.z) * limbDamp;

    rig.leftArm.rotation.x += (pose.leftArmRot.x - rig.leftArm.rotation.x) * limbDamp;
    rig.leftArm.rotation.y += (pose.leftArmRot.y - rig.leftArm.rotation.y) * limbDamp;
    rig.leftArm.rotation.z += (pose.leftArmRot.z - rig.leftArm.rotation.z) * limbDamp;
    rig.rightArm.rotation.x += (pose.rightArmRot.x - rig.rightArm.rotation.x) * limbDamp;
    rig.rightArm.rotation.y += (pose.rightArmRot.y - rig.rightArm.rotation.y) * limbDamp;
    rig.rightArm.rotation.z += (pose.rightArmRot.z - rig.rightArm.rotation.z) * limbDamp;

    rig.leftForeArm.rotation.x += (pose.leftForeArmRotX - rig.leftForeArm.rotation.x) * limbDamp;
    rig.rightForeArm.rotation.x += (pose.rightForeArmRotX - rig.rightForeArm.rotation.x) * limbDamp;
    rig.rightForeArm.rotation.z += (0 - rig.rightForeArm.rotation.z) * limbDamp;

    rig.leftHand.rotation.x += (pose.leftHandRot.x - rig.leftHand.rotation.x) * fineDamp;
    rig.leftHand.rotation.y += (pose.leftHandRot.y - rig.leftHand.rotation.y) * fineDamp;
    rig.leftHand.rotation.z += (pose.leftHandRot.z - rig.leftHand.rotation.z) * fineDamp;
    rig.rightHand.rotation.x += (pose.rightHandRot.x - rig.rightHand.rotation.x) * fineDamp;
    rig.rightHand.rotation.y += (pose.rightHandRot.y - rig.rightHand.rotation.y) * fineDamp;
    rig.rightHand.rotation.z += (pose.rightHandRot.z - rig.rightHand.rotation.z) * fineDamp;

    // Positive X curls 4 articulated fingers cleanly forward into -Z palmar grasp + subtle asynchronous finger micro-twitches
    rig.leftFingersPivot.rotation.x += (pose.leftFingerCurl - rig.leftFingersPivot.rotation.x) * fineDamp;
    rig.rightFingersPivot.rotation.x += (pose.rightFingerCurl - rig.rightFingersPivot.rotation.x) * fineDamp;
    for (let fi = 0; fi < rig.leftFingerRoots.length; fi++) {
      const fr = rig.leftFingerRoots[fi];
      const targetX = (fr.userData.baseCurlX as number) + (pose.leftFingerOffsets[fi] ?? 0);
      fr.rotation.x += (targetX - fr.rotation.x) * fineDamp;
    }
    for (let fi = 0; fi < rig.rightFingerRoots.length; fi++) {
      const fr = rig.rightFingerRoots[fi];
      const targetX = (fr.userData.baseCurlX as number) + (pose.rightFingerOffsets[fi] ?? 0);
      fr.rotation.x += (targetX - fr.rotation.x) * fineDamp;
    }

    // Exact post-damping FK floor-penetration guard:
    // Ensures rendered feet, toes, knees AND palms/claws NEVER clip below y = 0 after mixed-rate damping!
    const isGroundedOnFloor =
      !isClimbingOrCeiling &&
      dropStage !== 'prepare' &&
      dropStage !== 'release' &&
      dropStage !== 'fall' &&
      Math.abs(this.stanceRoll) < 0.08 &&
      Math.abs(this.stancePitch) < 0.08;
    if (isGroundedOnFloor) {
      const pelvisRotNow = {
        x: rig.pelvisGroup.rotation.x,
        y: rig.pelvisGroup.rotation.y,
        z: rig.pelvisGroup.rotation.z,
      };
      const legRelY = computeLowestLegRelY({
        pelvisRot: pelvisRotNow,
        leftLegRot: {
          x: rig.leftLeg.rotation.x,
          y: rig.leftLeg.rotation.y,
          z: rig.leftLeg.rotation.z,
        },
        rightLegRot: {
          x: rig.rightLeg.rotation.x,
          y: rig.rightLeg.rotation.y,
          z: rig.rightLeg.rotation.z,
        },
        leftShinRotX: rig.leftShin.rotation.x,
        rightShinRotX: rig.rightShin.rotation.x,
        leftFootRot: {
          x: rig.leftFoot.rotation.x,
          y: rig.leftFoot.rotation.y,
          z: rig.leftFoot.rotation.z,
        },
        rightFootRot: {
          x: rig.rightFoot.rotation.x,
          y: rig.rightFoot.rotation.y,
          z: rig.rightFoot.rotation.z,
        },
      });
      const checkArmsFloor = isDropActive || this.stanceCrawlBlend >= 0.12 || stumbleWeight > 0.15;
      const armRelY = checkArmsFloor
        ? computeLowestArmRelY({
            pelvisRot: pelvisRotNow,
            torsoRot: {
              x: rig.torso.rotation.x,
              y: rig.torso.rotation.y,
              z: rig.torso.rotation.z,
            },
            leftArmRot: {
              x: rig.leftArm.rotation.x,
              y: rig.leftArm.rotation.y,
              z: rig.leftArm.rotation.z,
            },
            rightArmRot: {
              x: rig.rightArm.rotation.x,
              y: rig.rightArm.rotation.y,
              z: rig.rightArm.rotation.z,
            },
            leftForeArmRotX: rig.leftForeArm.rotation.x,
            rightForeArmRotX: rig.rightForeArm.rotation.x,
            leftHandRot: {
              x: rig.leftHand.rotation.x,
              y: rig.leftHand.rotation.y,
              z: rig.leftHand.rotation.z,
            },
            rightHandRot: {
              x: rig.rightHand.rotation.x,
              y: rig.rightHand.rotation.y,
              z: rig.rightHand.rotation.z,
            },
            leftFingerCurl: rig.leftFingersPivot.rotation.x,
            rightFingerCurl: rig.rightFingersPivot.rotation.x,
            leftFingerOffsets: (() => {
              for (let fi = 0; fi < 4; fi++) {
                const fr = rig.leftFingerRoots[fi];
                this.leftFingerScratch[fi] = fr ? fr.rotation.x - (fr.userData.baseCurlX as number) : 0;
              }
              return this.leftFingerScratch;
            })(),
            rightFingerOffsets: (() => {
              for (let fi = 0; fi < 4; fi++) {
                const fr = rig.rightFingerRoots[fi];
                this.rightFingerScratch[fi] = fr ? fr.rotation.x - (fr.userData.baseCurlX as number) : 0;
              }
              return this.rightFingerScratch;
            })(),
          })
        : Infinity;
      const lowestRelY = Math.min(legRelY, armRelY);
      const minPelvisY = -this.stancePosY - lowestRelY + 0.008;
      if (rig.pelvisGroup.position.y < minPelvisY) {
        rig.pelvisGroup.position.y = minPelvisY;
      }
    }

    rig.headGroup.rotation.x += (pose.headRot.x - rig.headGroup.rotation.x) * fineDamp;
    rig.headGroup.rotation.y += (pose.headRot.y - rig.headGroup.rotation.y) * fineDamp;
    rig.headGroup.rotation.z += (pose.headRot.z - rig.headGroup.rotation.z) * fineDamp;

    rig.jawGroup.rotation.x += (pose.jawRotX - rig.jawGroup.rotation.x) * fineDamp;

    // Step secondary cloth physics for waist tatters, hood ribbons, vest flaps, bandage tails & leather strap ends
    const clothInput = {
      nowSec,
      dt,
      moveSpeedRatio,
      turnVelocity: this.stalkerTurnVelSmooth,
      crawlBlend: this.stanceCrawlBlend,
      leftLegRotX: rig.leftLeg.rotation.x,
      rightLegRotX: rig.rightLeg.rotation.x,
      pelvisPitchX: rig.pelvisGroup.rotation.x + rig.torso.rotation.x * 0.65,
    };
    for (const cloth of rig.clothing.clothStrips) {
      stepClothStripSim(cloth.config, cloth.state, clothInput);
      cloth.pivot.rotation.x = cloth.state.pitchX;
      cloth.pivot.rotation.z = cloth.state.rollZ;
    }

    // Occasional eerie pale-white eye glow in the dark (spikes during corner ambush, ceiling watch & hunts)
    const periodicEyePulse = Math.sin(nowSec * 0.85 + cycle * 0.12) > 0.72;
    const eyeGlowTarget = isAmbush
      ? 3.9
      : isCeilingWatch
        ? 3.5
        : hunting
          ? 2.85
          : periodicEyePulse
            ? 3.25
            : 0.12;
    rig.eyeGlowMaterial.emissiveIntensity +=
      (eyeGlowTarget - rig.eyeGlowMaterial.emissiveIntensity) * Math.min(1, dt * 7.5);
  }

  private updateFlashlightRig(dt: number, nowSec: number): void {
    const on =
      this.player.flashlightOn &&
      this.player.battery > 0 &&
      isFlashlightEquipped(this.player) &&
      (this.player.consumeLockTimer ?? 0) <= 0;
    let targetMult = on ? 1 : 0;

    if (on) {
      const lowBat = this.player.battery < 22 ? (22 - this.player.battery) / 22 : 0;
      const em = this.stalker.emInterference;
      const flickerNoise =
        Math.sin(nowSec * 37.3) * Math.sin(nowSec * 19.1) + Math.sin(nowSec * 61.7) * 0.5;
      if (lowBat > 0 && flickerNoise > 0.65 - lowBat * 0.55) {
        targetMult *= 0.22;
      }
      if (em > 0.42 && flickerNoise > 0.82 - em * 0.45) {
        targetMult *= 0.15;
      }
      if (this.player.battery < 15) {
        targetMult *= 0.55 + (this.player.battery / 15) * 0.45;
      }
    }

    this.flashlightIntensitySmooth +=
      (targetMult - this.flashlightIntensitySmooth) * Math.min(1, dt * 18);

    this.camera.updateMatrixWorld(true);
    this.camera.getWorldDirection(_camForward);

    // Originate light cleanly from the held flashlight bezel when visible
    if (this.assets.handsRig.root.visible) {
      this.assets.handsRig.muzzlePoint.getWorldPosition(_muzzleWorld);
      this.flashlight.position.copy(_muzzleWorld);
    } else {
      this.flashlight.position.copy(this.camera.position);
    }
    this.flashlightTarget.position
      .copy(this.camera.position)
      .addScaledVector(_camForward, 12);

    this.flashlight.intensity = 76 * this.flashlightIntensitySmooth;
    this.flashlightBounce.position
      .copy(this.camera.position)
      .addScaledVector(_camForward, 0.72);
    this.flashlightBounce.intensity = 2.3 * this.flashlightIntensitySmooth;
  }

  private updateVisualWorld(dt: number, nowSec: number): void {
    // Hide the 3D locker mesh currently occupied by the camera so hiding view is 100% clear & unobstructed!
    let hiddenLockerId: string | null = null;
    if (this.phase === 'playing' || this.phase === 'map' || this.phase === 'note' || this.phase === 'notebook' || this.phase === 'paused') {
      if (this.isCoop && (!this.localAlive || this.localEscaped)) {
        const spectated = this.spectateTargetId
          ? this.remoteAvatars.get(this.spectateTargetId)
          : undefined;
        hiddenLockerId = spectated?.sync.hidingLockerId ?? null;
      } else {
        hiddenLockerId = this.player.hidingLockerId;
      }
    }
    for (const [id, grp] of this.assets.lockerGroups.entries()) {
      grp.visible = id !== hiddenLockerId;
    }

    const bRig = this.assets.breakerRig;
    const activeChapter = this.isCoop ? undefined : this.chapterConfig;
    const reqFuses = getRequiredFuses(this.difficulty, activeChapter);
    const reqCards = getRequiredKeycards(activeChapter);
    for (let i = 0; i < bRig.fuseMeshes.length; i++) {
      const activeSlot = i < reqFuses;
      const installed = activeSlot && i < this.player.fusesInstalled;
      bRig.fuseMeshes[i].visible = installed;
      const mat = bRig.ledMaterials[i];
      if (!activeSlot) {
        mat.color.setHex(0x23272b);
        mat.emissive.setHex(0x000000);
      } else if (installed) {
        mat.color.setHex(0x22c55e);
        mat.emissive.setHex(0x16a34a);
      } else {
        mat.color.setHex(0xb91c1c);
        mat.emissive.setHex(0x991b1b);
      }
    }
    const targetLeverAngle = this.player.breakerPowered ? 1.15 : 0;
    bRig.leverPivot.rotation.x += (targetLeverAngle - bRig.leverPivot.rotation.x) * Math.min(1, dt * 8);

    const appliedCards = this.player.keycardsApplied.length;
    const exitReady =
      this.player.breakerPowered && appliedCards >= reqCards;
    if (this.player.breakerPowered) {
      bRig.beaconMaterial.color.setHex(0x22c55e);
      bRig.beaconMaterial.emissive.setHex(0x16a34a);
    }
    this.assets.exitRig.readerGroup.visible = reqCards > 0;
    if (!this.player.breakerPowered) {
      this.assets.exitRig.readerMainLedMat.color.setHex(0xb91c1c);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0x991b1b);
    } else if (exitReady) {
      this.assets.exitRig.readerMainLedMat.color.setHex(0x22c55e);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0x16a34a);
    } else {
      this.assets.exitRig.readerMainLedMat.color.setHex(0xd97706);
      this.assets.exitRig.readerMainLedMat.emissive.setHex(0xb45309);
    }
    for (let i = 0; i < this.assets.exitRig.readerSlotLedMats.length; i++) {
      const slotMat = this.assets.exitRig.readerSlotLedMats[i];
      if (i >= reqCards) {
        slotMat.color.setHex(0x1f2428);
        slotMat.emissive.setHex(0x000000);
      } else if (i < appliedCards) {
        slotMat.color.setHex(0x22c55e);
        slotMat.emissive.setHex(0x16a34a);
      } else if (this.player.breakerPowered) {
        slotMat.color.setHex(0xf59e0b);
        slotMat.emissive.setHex(0xb45309);
      } else {
        slotMat.color.setHex(0x7f1d1d);
        slotMat.emissive.setHex(0x450a0a);
      }
    }
    if (exitReady) {
      this.assets.exitRig.beaconMaterial.color.setHex(0x22c55e);
      this.assets.exitRig.beaconMaterial.emissive.setHex(0x22c55e);
      this.assets.exitRig.beaconLight.color.setHex(0x22c55e);
      this.assets.exitRig.beaconLight.intensity = 6.2 + Math.sin(nowSec * 6) * 1.4;
    } else {
      this.assets.exitRig.beaconMaterial.color.setHex(0xb91c1c);
      this.assets.exitRig.beaconMaterial.emissive.setHex(0xb91c1c);
      this.assets.exitRig.beaconLight.color.setHex(0xdc2626);
      this.assets.exitRig.beaconLight.intensity = 4.2 + Math.sin(nowSec * 2.4) * 1.1;
    }

    // Animate Code Safe door swing smoothly OUTWARD toward the player when unlocked
    if (this.codeSafe && this.assets.codeSafeRig) {
      const targetSafeOpen = this.codeSafe.unlocked ? 1 : 0;
      this.codeSafe.openAmount += (targetSafeOpen - this.codeSafe.openAmount) * Math.min(1, dt * 4.8);
      const s = this.codeSafe.openAmount;
      const easedOpen = s * s * (3 - 2 * s);
      this.assets.codeSafeRig.doorPivot.rotation.y = -easedOpen * 1.82;
      this.assets.codeSafeRig.keycardGroup.visible = !this.codeSafe.keycardCollected;
      if (this.assets.codeSafeRig.interiorLight) {
        const showLight =
          this.codeSafe.openAmount > 0.06 &&
          Math.abs(this.player.floor - this.codeSafe.floor) <= 1;
        this.assets.codeSafeRig.interiorLight.intensity = showLight ? 0.64 * easedOpen : 0;
      }
    }

    for (const f of this.fuses) {
      if (f.collected) continue;
      const rig = this.assets.fuseRigs.get(f.id);
      if (rig) {
        // Grounded solidly inside its insulated steel cradle atop the supply crate
        rig.coreGroup.position.y = 0.79;
        rig.coreGroup.rotation.y = 0.28 + ((f.gx * 7 + f.gz * 3) % 5) * 0.12;
      }
    }

    for (const c of this.crates) {
      const targetOpen = c.isOpen ? 1 : 0;
      c.openAmount += (targetOpen - c.openAmount) * Math.min(1, dt * 7.0);
      const rig = this.assets.crateRigs.get(c.id);
      if (rig) {
        rig.lidPivot.rotation.x = -c.openAmount * 1.48;
        rig.batteryGroup.visible = c.hasBattery && !c.batteryCollected;
      }
    }

    // Collectible world pickups lie grounded and stationary on bunker surfaces (no mid-air spin/hover)
    for (const pk of this.pickups) {
      const rig = this.assets.pickupRigs.get(pk.id);
      if (!rig) continue;
      rig.root.visible = !pk.collected;
      if (!pk.collected) {
        rig.root.position.y = rig.baseY;
        rig.root.rotation.set(rig.restRotX, rig.restYaw, rig.restRotZ);
      }
    }

    // Animate interactive distractions (TV static flicker, Radio dial LED, Breakable glass state)
    for (const dist of this.distractions) {
      const rig = this.assets.distractionRigs.get(dist.id);
      if (!rig) continue;
      if (rig.screenMat) {
        if (dist.active && !dist.broken) {
          const flick = 1.6 + Math.abs(Math.sin(nowSec * 37.0 + dist.gx)) * 1.4;
          rig.screenMat.emissiveIntensity = flick;
          rig.screenMat.emissive.setHex(Math.sin(nowSec * 23) > 0 ? 0xb9e4f5 : 0x7cb8cc);
        } else {
          rig.screenMat.emissiveIntensity = dist.broken ? 0.01 : 0.04;
        }
      }
      if (rig.dialMat) {
        rig.dialMat.emissiveIntensity =
          dist.active && !dist.broken ? 1.8 + Math.sin(nowSec * 8.5) * 0.6 : dist.broken ? 0.01 : 0.08;
      }
      if (rig.intactGroup && rig.shatteredGroup) {
        rig.intactGroup.visible = !dist.broken;
        rig.shatteredGroup.visible = dist.broken;
      }
    }

    // Animate Dispatch CRT VHS/DVD player monitor & tape-ready LED (preserve live ending feed when active)
    if (this.assets.videoStationRig) {
      const hasTapes = this.player.tapesCollectedIds.length > 0;
      const inEndingCrt =
        this.phase === 'ending' &&
        this.ending.kind === 'object4' &&
        (this.ending.subPhase === 'bad_crt_cut' || this.ending.subPhase === 'bad_signal_off');
      if (!inEndingCrt) {
        this.assets.videoStationRig.screenMat.emissiveIntensity =
          1.15 + Math.sin(nowSec * 4.2) * 0.22;
      }
      this.assets.videoStationRig.ledMat.emissiveIntensity = hasTapes
        ? 2.2 + Math.sin(nowSec * 5.0) * 0.8
        : 0.45;
    }

    // Prioritize dynamic ceiling lights on the camera's current floor using reusable scratch array
    const qSpec =
      GRAPHICS_QUALITY_CONFIG[this.graphics.qualityPreset] ?? GRAPHICS_QUALITY_CONFIG.medium;
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const camFloor = this.phase === 'title' || this.phase === 'ending' ? 0 : this.player.floor;

    // Far-floor prop culling on Low/Medium quality (hides floors separated by >= 2 levels behind concrete slabs)
    const cullFar =
      qSpec.farFloorCulling &&
      (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'map' || this.phase === 'note' || this.phase === 'notebook');
    for (const item of this.assets.floorPropMeshes) {
      item.object.visible = !cullFar || Math.abs(item.floor - camFloor) <= 1;
    }
    for (const lv of this.assets.lampVisuals) {
      lv.coneMesh.visible =
        qSpec.id !== 'low' && (!cullFar || Math.abs(lv.def.floor - camFloor) <= 1);
    }
    for (const c of this.crates) {
      const rig = this.assets.crateRigs.get(c.id);
      if (rig) rig.root.visible = !cullFar || Math.abs(c.floor - camFloor) <= 1;
    }
    for (const d of this.doors) {
      const rig = this.assets.doorRigs.get(d.id);
      if (rig) rig.pivot.visible = !cullFar || Math.abs(d.floor - camFloor) <= 1;
    }
    for (const g of this.ventGrates) {
      if (g.removed && g.removeProgress < 1) {
        g.removeProgress = Math.min(1, g.removeProgress + dt * 2.4);
      }
      const rig = this.assets.ventGrateRigs.get(g.id);
      if (rig) {
        rig.group.visible = !cullFar || Math.abs(g.floor - camFloor) <= 1;
        const rp = Math.max(0, Math.min(1, g.removeProgress));
        rig.panelGroup.position.set(
          0,
          THREE.MathUtils.lerp(1.38 * 0.5, 0.055, rp),
          rig.mouthZ + rig.dropDir * rp * 0.68
        );
        rig.panelGroup.rotation.set(rig.dropDir * -Math.PI * 0.47 * rp, 0, 0.06 * rp);
      }
    }

    const lampList = this.assets.lampVisuals;
    if (this.lampSortScratch.length !== lampList.length) {
      this.lampSortScratch = lampList.map((lv) => ({ lv, dSq: 0, dStalker: 99 }));
    }
    for (let i = 0; i < lampList.length; i++) {
      const entry = this.lampSortScratch[i];
      const lv = lampList[i];
      entry.lv = lv;
      const floorPenalty = lv.def.floor === camFloor ? 0 : 12000;
      entry.dSq = floorPenalty + (lv.def.x - cx) ** 2 + (lv.def.z - cz) ** 2;
      entry.dStalker =
        lv.def.floor === this.stalker.floor
          ? Math.hypot(lv.def.x - this.stalker.x, lv.def.z - this.stalker.z)
          : 99;
    }
    this.lampSortScratch.sort((a, b) => a.dSq - b.dSq);

    const isCorridorBlackout =
      this.phase === 'ending' &&
      this.ending.kind === 'object4' &&
      this.ending.subPhase === 'bad_corridor_blackout';
    const isQuarantineFlicker =
      this.phase === 'ending' &&
      this.ending.kind === 'exit' &&
      !this.ending.interceptedAtExit &&
      this.ending.subPhase === 'exit_tense_turn';
    const activeDynamicLightLimit = Math.min(
      qSpec.dynamicLightsCount,
      this.assets.dynamicLampPool.length
    );

    for (let i = 0; i < this.lampSortScratch.length; i++) {
      const { lv, dStalker } = this.lampSortScratch[i];
      const seed = lv.def.flickerSeed;
      let flick = 1.0;

      if (isCorridorBlackout) {
        if (i < this.ending.lampShutdownCount) {
          flick = 0.0;
        }
      } else {
        const baseWave = Math.sin(nowSec * (6.2 + seed) + seed * 3.1) * Math.sin(nowSec * 17.4 + seed);
        if (baseWave > 0.86) flick = 0.35;

        if (dStalker < 11.5) {
          const proximity = (11.5 - dStalker) / 11.5;
          const violent = Math.sin(nowSec * 41.3 + seed * 5.0);
          if (violent > 0.35 - proximity * 0.55) {
            flick = 0.08;
          }
        }

        if (lv.def.isEmergency) {
          flick *= 0.74 + 0.26 * Math.sin(nowSec * 2.9 + seed);
        }

        if (isQuarantineFlicker && lv.def.floor === 0) {
          const distExit = Math.hypot(lv.def.x - EXIT_BULKHEAD_POS.x, lv.def.z - EXIT_BULKHEAD_POS.z);
          if (distExit < 19.0) {
            flick *= 0.42 + 0.58 * Math.abs(Math.sin(nowSec * 19.2 + seed * 2.7));
          }
        }
      }

      lv.bulbMaterial.emissiveIntensity = (lv.def.isEmergency ? 1.65 : 1.45) * flick;
      lv.coneMaterial.opacity = (lv.def.isEmergency ? 0.048 : 0.056) * flick;

      if (i < this.assets.dynamicLampPool.length) {
        const pl = this.assets.dynamicLampPool[i];
        if (i < activeDynamicLightLimit) {
          pl.color.setHex(lv.def.color);
          pl.position.set(lv.def.x, getFloorBaseY(lv.def.floor) + WALL_HEIGHT - 0.46, lv.def.z);
          pl.intensity = lv.def.baseIntensity * (lv.def.isEmergency ? 0.68 : 0.62) * flick;
        } else {
          pl.intensity = 0;
        }
      }
    }

    this.assets.dustPoints.position.y = Math.sin(nowSec * 0.35) * 0.14;
  }

  private emitSnapshot(immediate: boolean): void {
    if (!immediate && this.destroyed) return;
    const isSpectating = this.isCoop && (!this.localAlive || this.localEscaped);
    const spectated = isSpectating && this.spectateTargetId
      ? this.coopPlayers.find((p) => p.id === this.spectateTargetId) ?? null
      : null;

    const pGrid = worldToGrid(
      spectated ? spectated.x : this.player.x,
      spectated ? spectated.z : this.player.z
    );
    const activeChapter = this.isCoop ? undefined : this.chapterConfig;
    const requiredFuses = getRequiredFuses(this.difficulty, activeChapter);
    const requiredKeycards = getRequiredKeycards(activeChapter);
    const fuseInstallDuration = getFuseInstallDuration(this.difficulty, activeChapter);
    const fuseInstallProgress =
      fuseInstallDuration > 0
        ? Math.max(0, Math.min(1, this.player.fuseInstallElapsed / fuseInstallDuration))
        : 0;

    const heldKeyNames = this.player.keysHeld
      .map((id) => this.keysEntities.find((k) => k.id === id)?.name)
      .filter((name): name is string => Boolean(name));

    const snap: GameSnapshot = {
      phase: this.phase,
      difficulty: this.difficulty,
      chapter: this.chapter,
      chapterTitle: `${this.chapterConfig.nightLabel} · ${this.chapterConfig.title}`,
      chapterSubtitle: this.chapterConfig.subtitle,
      outcome: this.outcome,
      elapsedSec: Math.floor(this.elapsedSec),
      floor: this.player.floor,
      floorCount: FLOOR_COUNT,
      activeMaxFloor: this.isCoop ? FLOOR_COUNT - 1 : this.chapterConfig.maxFloor,
      inVent: this.player.inVent,
      ventDangerRatio: Number(this.stalker.ventFlushProgress.toFixed(2)),
      breathRemaining: Number(this.player.breathRemaining.toFixed(1)),
      breathMax: LOCKER_MAX_BREATH_SEC,
      fusesCarried: this.player.fusesCarried,
      fusesInstalled: this.player.fusesInstalled,
      fusesTotal: requiredFuses,
      fuseInstallDuration,
      fuseInstallProgress,
      fuseInstallElapsed: this.player.fuseInstallElapsed,
      isInstallingFuse: this.player.isInstallingFuse,
      breakerPowered: this.player.breakerPowered,
      keysHeldCount: this.player.keysHeld.length,
      keysHeldNames: heldKeyNames,
      keycardsCount: this.player.keycardsHeld.length,
      keycardsAppliedCount: this.player.keycardsApplied.length,
      keycardsTotal: requiredKeycards,
      activeSafe: this.activeSafe
        ? {
            id: this.activeSafe.id,
            sectorName: this.activeSafe.sectorName,
            floor: this.activeSafe.floor,
            unlocked: this.activeSafe.unlocked,
          }
        : null,
      notesReadCount: this.player.notesReadIds.length,
      notesTotal: this.notes.length,
      activeNote: this.activeNote,
      battery: Math.round(this.player.battery),
      spareBatteries: this.player.spareBatteries,
      flashlightOn:
        this.player.flashlightOn &&
        isFlashlightEquipped(this.player) &&
        (this.player.consumeLockTimer ?? 0) <= 0,
      isCranking: this.player.isCranking,
      stamina: Math.round(this.player.stamina),
      isCrouching: this.player.isCrouching,
      isHiding: spectated ? spectated.hidingLockerId !== null : this.player.hidingLockerId !== null,
      isCapturing: this.isCapturing,
      hudHidden: this.hudHidden,
      noiseLabel: getNoiseLabel(this.player.noiseLevel),
      noiseLevel: this.player.noiseLevel,
      stealthVisibility: Number(this.player.stealthVisibility.toFixed(2)),
      stealthLabel: this.player.stealthLabel,
      energyBoostSec: Math.ceil(this.player.energyBoostTimer),
      inventory: this.player.inventory.map((it) => (it ? { ...it } : null)),
      selectedSlot: this.player.selectedSlot,
      effectiveMaxInventorySlots: getEffectiveMaxInventorySlots(this.player),
      handInjured: this.player.handInjured,
      eyeInjured: this.player.eyeInjured,
      legInjured: this.player.legInjured,
      unlockedNotebookCount: this.isCoop ? 0 : this.unlockedNotebookEntries,
      readNotebookEntryIds: [...this.readNotebookEntries],
      isBedAwakening: this.wakeTimer > 0 && this.wakeMode === 'bed',
      activeTape: this.activeTape,
      tapesCollectedIds: [...this.player.tapesCollectedIds],
      tapesWatchedIds: [...this.player.tapesWatchedIds],
      tapesTotal: this.isCoop ? VIDEO_TAPES.length : getVideoTapesForChapter(this.chapter).length,
      stalkerDistance: Math.round(this.stalker.distanceToPlayer),
      stalkerPhase: this.stalker.phase,
      stalkerStance: this.stalker.stance,
      emInterference: this.stalker.emInterference,
      currentSector: getSectorNameAt(pGrid.gx, pGrid.gz),
      objectiveText: getObjectiveText(this.player, this.difficulty, activeChapter),
      interactTarget: this.interactTarget,
      statusMessage: this.statusMessage,
      pointerLocked: this.pointerLocked,
      muted: this.audio.isMuted(),
      playerGx: pGrid.gx,
      playerGz: pGrid.gz,
      playerX: spectated ? spectated.x : this.player.x,
      playerZ: spectated ? spectated.z : this.player.z,
      playerYaw: spectated ? spectated.yaw : this.player.yaw,
      ending: getEndingSnapshot(this.ending),
      exploredKeys: Array.from(this.player.exploredTiles),
      collectedFuseIds: this.fuses.filter((f) => f.collected).map((f) => f.id),
      deathReason: this.deathReason,
      tutorial: getTutorialSnapshot(this.tutorial),
      cutsceneStep: this.cutsceneStep,
      cutsceneReturnToTitle: this.cutsceneReturnToTitle,
      isCoop: this.isCoop,
      coopRoomCode: this.coopRoomCode,
      coopIsHost: this.coopIsHost,
      localPlayerId: this.localPlayerId,
      localAlive: this.localAlive,
      localEscaped: this.localEscaped,
      spectatingName: spectated ? spectated.name : null,
      coopPlayers: this.coopPlayers.map((p) => {
        const g = worldToGrid(p.x, p.z);
        return {
          id: p.id,
          name: p.name,
          slot: p.slot,
          color: p.color,
          gx: g.gx,
          gz: g.gz,
          x: p.x,
          z: p.z,
          floor: p.floor ?? 0,
          alive: p.alive,
          escaped: p.escaped,
          hiding: p.hidingLockerId !== null,
          fusesCarried: p.fusesCarried,
        };
      }),
    };
    this.callbacks.onSnapshot(snap);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLockSafe();
    this.clearRemoteAvatars();

    window.removeEventListener('pointerdown', this.onGlobalTitleGesture);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onPointerUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    } else {
      window.removeEventListener('resize', this.onWindowResize);
    }
    this.audio.dispose();

    this.postRT?.dispose();
    this.postMaterial?.dispose();
    this.quadGeo?.dispose();
    this.crtRenderTarget?.dispose();
    this.crtPlayerRig?.dispose();
    for (const d of this.crtDisposables) {
      d.dispose();
    }

    for (const d of this.assets.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
