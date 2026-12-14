import * as THREE from 'three';
import {
  BREAKER_PANEL_POS,
  DISPATCH_BED_POS,
  DISPATCH_NIGHTSTAND_POS,
  DOOR_JAMB_DEPTH,
  DOOR_JAMB_WIDTH,
  DOOR_LEAF_THICKNESS,
  DOOR_LEAF_WIDTH,
  EXIT_BULKHEAD_POS,
  MAP_HEIGHT,
  MAP_WIDTH,
  SLAB_THICKNESS,
  STAIRWELLS,
  TILE_SIZE,
  VENT_CLEARANCE_HEIGHT,
  VENT_GRATE_LINKS,
  VIDEO_PLAYER_STATION_POS,
  WALL_HEIGHT,
  getArchways,
  getFloorBaseY,
  getTileKind,
  gridToWorld,
  isCeilingOpening,
  isFloorOpening,
} from '../game/bunkerMap';
import {
  CodeSafeEntity,
  CrateEntity,
  DistractionDeviceEntity,
  DoorEntity,
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  FieldNoteContent,
  FuseEntity,
  KeyEntity,
  KeycardEntity,
  LampDef,
  LockerEntity,
  PLAYER_SKINS,
  PlayerSkinId,
  VentGrateEntity,
  WorldPickupEntity,
} from '../game/types';
import { STALKER_RIG_DIMS } from '../game/stalkerRigKinematics';
import {
  CodeSafeRig,
  SearchableCrateRig,
  buildAccessKeycardModel,
  buildAgedIndustrialFuseModel,
  buildCodeSafeModel,
  buildIndustrialChairModel,
  buildIndustrialCrateModel,
  buildIndustrialFieldDeskModel,
  buildIndustrialLockerModel,
  buildPhysicalKeyModel,
  buildSearchableCrateRig,
  createIndustrialPropsShared,
  createWeatheredGunmetalTextures,
} from './industrialProps';
import {
  attachPremiumStalkerClothing,
  type StalkerClothingRefs,
} from './stalkerClothingBuilder';
import {
  buildBreakableBottleTable,
  buildSovietBatteryModel,
  buildSovietBreakerPanelRig,
  buildSovietCrtTvModel,
  buildSovietGlassBottleModel,
  buildSovietRadioModel,
  buildSovietSandwichModel,
  buildSovietVhsVideoStation,
  buildVhsCassetteModel,
} from './heroProps';

// Exact generated seamless texture paths
const TEX_CONCRETE_URL = '/src/assets/images/tex_bunker_concrete_1795200500060.jpg';
const TEX_FLOOR_URL = '/src/assets/images/tex_bunker_floor_1795200477998.jpg';
const TEX_STEEL_URL = '/src/assets/images/tex_rusted_steel_1795200478760.jpg';

export interface DoorRig {
  id: string;
  pivot: THREE.Group;
  padlockGroup: THREE.Group;
  baseRotationY: number;
}

export interface BreakerRig {
  group: THREE.Group;
  fuseMeshes: THREE.Object3D[];
  ledMaterials: THREE.MeshStandardMaterial[];
  leverPivot: THREE.Group;
  beaconMaterial: THREE.MeshStandardMaterial;
}

export interface ExitRig {
  group: THREE.Group;
  beaconMaterial: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
  exteriorNightLight: THREE.PointLight;
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  readerGroup: THREE.Group;
  readerMainLedMat: THREE.MeshStandardMaterial;
  readerSlotLedMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  forestGroup: THREE.Group;
  moonLight: THREE.DirectionalLight;
  forestFillLight: THREE.HemisphereLight;
}

export interface VentGrateRig {
  id: string;
  group: THREE.Group;
  panelGroup: THREE.Group;
  floor: number;
  gx: number;
  gz: number;
  mouthZ: number;
  dropDir: number;
}

export interface LampVisual {
  def: LampDef;
  bulbMaterial: THREE.MeshStandardMaterial;
  coneMaterial: THREE.MeshBasicMaterial;
  globeMesh: THREE.Mesh;
  coneMesh: THREE.Mesh;
}

export interface StalkerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  faceAnchor: THREE.Object3D;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForeArm: THREE.Group;
  rightForeArm: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftFingersPivot: THREE.Group;
  rightFingersPivot: THREE.Group;
  leftFingerRoots: THREE.Group[];
  rightFingerRoots: THREE.Group[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  contactShadow: THREE.Mesh;
  eyeGlowMaterial: THREE.MeshStandardMaterial;
  clothing: StalkerClothingRefs;
}

export interface FirstPersonHandsRig {
  root: THREE.Group;
  rightArm: THREE.Group;
  flashlightGroup: THREE.Group;
  lensMaterial: THREE.MeshStandardMaterial;
  beamMaterial: THREE.MeshBasicMaterial;
  crankPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  bandageGroup: THREE.Group;
}

export interface FuseVisualRig {
  root: THREE.Group; // crate pedestal + core (moves when randomized on new run!)
  coreGroup: THREE.Group; // grounded fuse cell
}

export interface PickupVisualRig {
  root: THREE.Group;
  baseY: number;
  restRotX: number;
  restYaw: number;
  restRotZ: number;
  kind: WorldPickupEntity['kind'];
}

export interface PickupRestTransform {
  baseY: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export function computePickupRestTransform(
  kind: WorldPickupEntity['kind'],
  gx: number,
  gz: number,
  floor: number
): PickupRestTransform {
  const floorY = getFloorBaseY(floor);
  const restYaw = ((Math.abs(gx) * 17 + Math.abs(gz) * 31) % 12) * 0.52;
  if (kind === 'sandwich') {
    return { baseY: floorY + 0.043, rotX: 0, rotY: restYaw, rotZ: 0 };
  }
  if (kind === 'tape') {
    return { baseY: floorY + 0.019, rotX: 0, rotY: restYaw, rotZ: 0 };
  }
  if (kind === 'battery') {
    return { baseY: floorY + 0.043, rotX: 0, rotY: restYaw, rotZ: Math.PI * 0.5 };
  }
  if (kind === 'bottle') {
    return { baseY: floorY + 0.049, rotX: 0, rotY: restYaw, rotZ: Math.PI * 0.5 };
  }
  // energy_drink: mix standing upright & lying on its side for natural bunker clutter
  const upright = (Math.abs(gx) + Math.abs(gz)) % 2 === 1;
  return upright
    ? { baseY: floorY + 0.086, rotX: 0, rotY: restYaw, rotZ: 0 }
    : { baseY: floorY + 0.045, rotX: 0, rotY: restYaw, rotZ: Math.PI * 0.5 };
}

export interface BottleProjectileVisual {
  root: THREE.Group;
  active: boolean;
}

export interface GlassShardVisual {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  vRotX: number;
  vRotY: number;
  vRotZ: number;
  floorY: number;
  life: number;
}

export interface DistractionVisualRig {
  root: THREE.Group;
  kind: DistractionDeviceEntity['kind'];
  screenMat?: THREE.MeshStandardMaterial;
  dialMat?: THREE.MeshStandardMaterial;
  intactGroup?: THREE.Group;
  shatteredGroup?: THREE.Group;
}

export interface VideoStationRig {
  root: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  defaultScreenMap: THREE.Texture | null;
}

export interface BunkerSceneAssets {
  worldGroup: THREE.Group;
  doorRigs: Map<string, DoorRig>;
  ventGrateRigs: Map<string, VentGrateRig>;
  lockerGroups: Map<string, THREE.Group>;
  fuseRigs: Map<string, FuseVisualRig>;
  crateRigs: Map<string, SearchableCrateRig>;
  keyMeshes: Map<string, THREE.Group>;
  codeSafeRig: CodeSafeRig;
  ventKeycardMesh: THREE.Group;
  noteMeshes: Map<string, THREE.Group>;
  noteDesks: Map<string, THREE.Group>;
  notebookGroup: THREE.Group;
  pickupRigs: Map<string, PickupVisualRig>;
  bottlePool: BottleProjectileVisual[];
  shardPool: GlassShardVisual[];
  distractionRigs: Map<string, DistractionVisualRig>;
  videoStationRig: VideoStationRig;
  breakerRig: BreakerRig;
  exitRig: ExitRig;
  lampVisuals: LampVisual[];
  dynamicLampPool: THREE.PointLight[];
  puddleMaterial: THREE.MeshPhysicalMaterial;
  floorPropMeshes: Array<{ object: THREE.Object3D; floor: number }>;
  stalkerRig: StalkerRig;
  hallucinationRig: THREE.Group;
  handsRig: FirstPersonHandsRig;
  dustPoints: THREE.Points;
  disposables: Array<{ dispose: () => void }>;
}

function createArchitecturalPbrMaps(
  kind: 'wall' | 'floor' | 'steel',
  maxAniso: number
): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  let s = (kind === 'wall' ? 11 : kind === 'floor' ? 23 : 37) * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Smooth tileable periodic 2D value-noise helper (eliminates single-pixel specular sparkle aliasing)
  const makeGrid = (n: number): Float32Array => {
    const g = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) g[i] = rand();
    return g;
  };
  const samplePeriodic = (g: Float32Array, n: number, u: number, v: number): number => {
    const fx = u * n;
    const fy = v * n;
    const x0 = Math.floor(fx) % n;
    const y0 = Math.floor(fy) % n;
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = g[y0 * n + x0];
    const b = g[y0 * n + x1];
    const c = g[y1 * n + x0];
    const d = g[y1 * n + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };

  const g4 = makeGrid(4);
  const g8 = makeGrid(8);
  const g16 = makeGrid(16);
  const g32 = makeGrid(32);
  const g64 = makeGrid(64);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const n4 = samplePeriodic(g4, 4, u, v);
      const n8 = samplePeriodic(g8, 8, u, v);
      const n16 = samplePeriodic(g16, 16, u, v);
      const n32 = samplePeriodic(g32, 32, u, v);
      const n64 = samplePeriodic(g64, 64, u, v);

      const fbm = (n4 * 0.42 + n8 * 0.28 + n16 * 0.16 + n32 * 0.09 + n64 * 0.05) - 0.5;
      const fine = (n64 - 0.5) * 0.08;

      if (kind === 'wall') {
        // Poured Soviet concrete formwork seams, recessed tie-rod cones, vertical damp streaks
        const seamDist = Math.min(y % 128, 128 - (y % 128));
        const boardSeam = seamDist < 2.5 ? -0.34 * (1 - seamDist / 2.5) : 0;
        const bx = (x % 128) - 64;
        const by = (y % 128) - 64;
        const boltD = Math.hypot(bx, by);
        const formBolt = boltD < 5.5 ? -0.38 * (1 - boltD / 5.5) : 0;
        const dampColumn = Math.max(0, samplePeriodic(g8, 8, u, 0.25) - 0.44) * 1.85;
        const dampStreak = Math.min(1, dampColumn * (0.28 + 0.72 * v));
        height[idx] = 0.5 + fbm * 0.52 + fine + boardSeam + formBolt;
        rough[idx] = Math.max(0.46, Math.min(0.96, 0.90 - dampStreak * 0.34 + (n16 - 0.5) * 0.12));
      } else if (kind === 'floor') {
        // 4x4 poured concrete tile grid (128px per tile) aligned 1:1 with TEX_FLOOR_URL + crisp grout joints & natural matte-mineral variation
        const jx = Math.min(x % 128, 128 - (x % 128));
        const jy = Math.min(y % 128, 128 - (y % 128));
        const joint = (jx < 2.2 ? -0.46 * (1 - jx / 2.2) : 0) + (jy < 2.2 ? -0.46 * (1 - jy / 2.2) : 0);
        // Subtle per-tile wear & moisture near expansion joints without shiny plastic glare
        const tileId = ((Math.floor(x / 128) * 7 + Math.floor(y / 128) * 13) % 5) * 0.03;
        const jointDamp = Math.max(0, 1 - Math.min(jx, jy) / 14) * 0.14;
        const broadDamp = Math.max(0, (n4 * 0.65 + n8 * 0.35) - 0.52) * 0.38;
        const damp = Math.min(0.32, broadDamp + jointDamp);
        height[idx] = 0.5 + fbm * 0.32 * (1 - damp * 0.4) + fine * 0.72 + joint;
        // Authentic matte-damp concrete (0.64..0.95) so dry tiles read as stone and puddles contrast cleanly
        rough[idx] = Math.max(0.60, Math.min(0.96, 0.88 + tileId - damp * 0.52 + (n16 - 0.5) * 0.08));
      } else {
        // Rolled corroded Soviet steel plate with riveted panel seams & anisotropic brush streaks
        const sx = Math.min(x % 256, 256 - (x % 256));
        const sy = Math.min(y % 256, 256 - (y % 256));
        const seam = (sx < 2.5 ? -0.32 * (1 - sx / 2.5) : 0) + (sy < 2.5 ? -0.32 * (1 - sy / 2.5) : 0);
        const brush = (samplePeriodic(g64, 64, u * 0.25, v) - 0.5) * 0.08;
        const rustPatch = Math.max(0, (n8 * 0.65 + n16 * 0.35) - 0.56) * 1.4;
        height[idx] = 0.5 + fbm * 0.24 + brush + seam - rustPatch * 0.16;
        rough[idx] = Math.max(0.28, Math.min(0.90, 0.42 + rustPatch * 0.42 + (n16 - 0.5) * 0.10));
      }
    }
  }

  // Sobel normal map conversion (tangent space RGB)
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const strength = kind === 'steel' ? 1.55 : kind === 'floor' ? 1.45 : 2.15;
  const sampleH = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const p4 = idx * 4;
      nImg.data[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round(rough[idx] * 255)));
      rImg.data[p4] = rv;
      rImg.data[p4 + 1] = rv;
      rImg.data[p4 + 2] = rv;
      rImg.data[p4 + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { normalMap, roughnessMap };
}

function createVolumetricConeTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 242, 210, 0.95)');
  grad.addColorStop(0.22, 'rgba(255, 232, 184, 0.42)');
  grad.addColorStop(0.65, 'rgba(235, 210, 165, 0.11)');
  grad.addColorStop(1.0, 'rgba(220, 195, 150, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createSoftBokehDustTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 250, 238, 0.95)');
  grad.addColorStop(0.35, 'rgba(228, 224, 210, 0.55)');
  grad.addColorStop(0.7, 'rgba(180, 180, 175, 0.14)');
  grad.addColorStop(1.0, 'rgba(180, 180, 175, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStencilSignTexture(title: string, subtext: string, accent = '#C8A84B'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1C2220';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 488, 168);

  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  for (let i = 0; i < 45; i++) {
    ctx.fillRect((i * 73) % 512, (i * 37) % 192, 6 + (i % 14), 3 + (i % 7));
  }

  ctx.fillStyle = '#E5DFD2';
  ctx.font = '700 54px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 78);

  ctx.fillStyle = accent;
  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.fillText(subtext, 256, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOrganicPuddleAlphaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const lobes = [
    { ox: 0, oy: 0, r: 92, a: 0.9 },
    { ox: -34, oy: 18, r: 64, a: 0.78 },
    { ox: 38, oy: -16, r: 68, a: 0.75 },
    { ox: 12, oy: 36, r: 54, a: 0.65 },
    { ox: -22, oy: -32, r: 52, a: 0.62 },
  ];

  for (const l of lobes) {
    const grad = ctx.createRadialGradient(
      cx + l.ox,
      cy + l.oy,
      l.r * 0.15,
      cx + l.ox,
      cy + l.oy,
      l.r
    );
    grad.addColorStop(0, `rgba(255,255,255,${l.a})`);
    grad.addColorStop(0.55, `rgba(210,210,210,${l.a * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx + l.ox, cy + l.oy, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(canvas);
}

function createKnurledGripBump(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#d8d8d8';
  ctx.lineWidth = 1.6;
  for (let i = -size; i < size * 2; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function createSovietTorchSpecPlateTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1f22';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#9aa09a';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#d4d0c4';
  ctx.font = '700 26px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ФЭСО-89 · Б4', 128, 42);
  ctx.fillStyle = '#b99752';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('4,5В · ГОСТ 4677-82', 128, 72);
  // Subtle grime scratches
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect((i * 43) % 240, (i * 19) % 86, 8 + (i % 9), 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function buildFirstPersonHandsRig(
  disposables: Array<{ dispose: () => void }>,
  maxAniso = 4
): FirstPersonHandsRig {
  const root = new THREE.Group();

  const knurlBump = createKnurledGripBump();
  const torchMetalTex = createWeatheredGunmetalTextures(maxAniso);
  const torchPlateTex = createSovietTorchSpecPlateTexture(maxAniso);

  // Heavy 1989 Soviet machined anodized aluminum & weathered olive-charcoal bunker flashlight («ФЭСО-89»)
  const torchMetalMat = new THREE.MeshStandardMaterial({
    map: torchMetalTex.map,
    bumpMap: torchMetalTex.bump,
    bumpScale: 0.0034,
    color: 0x626b67,
    emissive: 0x050707,
    emissiveIntensity: 0.08,
    roughness: 0.54,
    metalness: 0.78,
  });
  const torchGripMat = new THREE.MeshStandardMaterial({
    map: torchMetalTex.map,
    color: 0x2d3236,
    bumpMap: knurlBump,
    bumpScale: 0.0048,
    roughness: 0.68,
    metalness: 0.56,
  });
  const torchTrimMat = new THREE.MeshStandardMaterial({
    map: torchMetalTex.map,
    bumpMap: torchMetalTex.bump,
    bumpScale: 0.002,
    color: 0x9aa3a8,
    roughness: 0.30,
    metalness: 0.92,
  });
  const torchBrassMat = new THREE.MeshStandardMaterial({
    color: 0x8e7442,
    roughness: 0.38,
    metalness: 0.86,
  });
  const torchPlateMat = new THREE.MeshStandardMaterial({
    map: torchPlateTex,
    roughness: 0.42,
    metalness: 0.65,
  });
  const torchReflectorMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0e4,
    roughness: 0.08,
    metalness: 0.98,
    side: THREE.DoubleSide,
  });
  const switchRedMat = new THREE.MeshStandardMaterial({
    color: 0x9c201e,
    emissive: 0x260606,
    emissiveIntensity: 0.2,
    roughness: 0.52,
    metalness: 0.08,
  });
  const lensMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff5de,
    emissive: 0xffdf9e,
    emissiveIntensity: 2.8,
    roughness: 0.1,
    metalness: 0.08,
  });
  const outerGlassLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff6e5,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  const beamAlphaCanvas = document.createElement('canvas');
  beamAlphaCanvas.width = 16;
  beamAlphaCanvas.height = 128;
  const bCtx = beamAlphaCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  bGrad.addColorStop(0.1, 'rgba(255,255,255,0.65)');
  bGrad.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  bGrad.addColorStop(0.75, 'rgba(255,255,255,0.0)');
  bGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 16, 128);
  const beamAlphaTex = new THREE.CanvasTexture(beamAlphaCanvas);

  const beamMaterial = new THREE.MeshBasicMaterial({
    color: 0xffe8ba,
    alphaMap: beamAlphaTex,
    transparent: true,
    opacity: 0.04,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  disposables.push(
    knurlBump,
    torchMetalTex.map,
    torchMetalTex.bump,
    torchPlateTex,
    torchMetalMat,
    torchGripMat,
    torchTrimMat,
    torchBrassMat,
    torchPlateMat,
    torchReflectorMat,
    switchRedMat,
    lensMaterial,
    outerGlassLensMat,
    beamAlphaTex,
    beamMaterial
  );

  // Handless first-person flashlight sway pivot (no arm/sleeve/hand/watch geometry)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.175, -0.148, -0.365);
  rightArm.rotation.set(0.03, -0.11, 0.03);

  const flashlightGroup = new THREE.Group();
  flashlightGroup.position.set(0, 0, -0.052);

  const barrelProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.098),
    new THREE.Vector2(0.019, -0.098),
    new THREE.Vector2(0.0218, -0.094),
    new THREE.Vector2(0.0218, -0.076),
    new THREE.Vector2(0.0198, -0.073),
    new THREE.Vector2(0.0198, -0.050),
    new THREE.Vector2(0.0214, -0.047),
    new THREE.Vector2(0.0214, 0.044),
    new THREE.Vector2(0.0202, 0.047),
    new THREE.Vector2(0.0206, 0.076),
    new THREE.Vector2(0.0258, 0.084),
    new THREE.Vector2(0.0276, 0.086),
    new THREE.Vector2(0.0276, 0.090),
    new THREE.Vector2(0.0242, 0.092),
    new THREE.Vector2(0.0276, 0.094),
    new THREE.Vector2(0.0276, 0.098),
    new THREE.Vector2(0.0242, 0.100),
    new THREE.Vector2(0.0282, 0.103),
    new THREE.Vector2(0.0365, 0.118),
    new THREE.Vector2(0.0382, 0.122),
    new THREE.Vector2(0.0382, 0.146),
    new THREE.Vector2(0.0345, 0.149),
    new THREE.Vector2(0.0332, 0.144),
  ];
  const torchLatheGeo = new THREE.LatheGeometry(barrelProfile, 28);
  const gripSleeveGeo = new THREE.CylinderGeometry(0.0221, 0.0219, 0.086, 24);
  const gripBandGeo = new THREE.TorusGeometry(0.0222, 0.0017, 6, 24);
  const antiRollNutGeo = new THREE.CylinderGeometry(0.0402, 0.0398, 0.014, 8);
  const plateWrapGeo = new THREE.CylinderGeometry(0.0216, 0.0216, 0.024, 16, 1, true, -0.85, 1.7);
  const reflectorPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const rad = 0.0065 + t * 0.0268;
    const depth = t * t * 0.032;
    reflectorPts.push(new THREE.Vector2(rad, depth));
  }
  const reflectorGeo = new THREE.LatheGeometry(reflectorPts, 24);
  const bulbBaseGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 12);
  const bulbGeo = new THREE.SphereGeometry(0.0078, 12, 10);
  const lensGeo = new THREE.CircleGeometry(0.0328, 24);
  const outerGlassGeo = new THREE.CircleGeometry(0.0338, 24);
  const bezelRimGeo = new THREE.TorusGeometry(0.0364, 0.0024, 8, 24);
  const tailRimGeo = new THREE.TorusGeometry(0.0216, 0.0016, 6, 20);
  const lanyardRingGeo = new THREE.TorusGeometry(0.0098, 0.0015, 6, 16);
  const beamGeo = new THREE.ConeGeometry(0.42, 2.0, 18, 1, true);
  const switchBaseGeo = new THREE.BoxGeometry(0.0155, 0.0058, 0.034);
  const switchRailGeo = new THREE.BoxGeometry(0.0028, 0.0068, 0.030);
  const switchGeo = new THREE.BoxGeometry(0.0098, 0.0066, 0.0155);
  const switchRidgeGeo = new THREE.BoxGeometry(0.0096, 0.0018, 0.0022);
  const crankBossGeo = new THREE.CylinderGeometry(0.0072, 0.0078, 0.009, 12);
  const crankArmGeo = new THREE.BoxGeometry(0.0048, 0.036, 0.0072);
  const crankKnobGeo = new THREE.CylinderGeometry(0.0056, 0.0056, 0.018, 12);

  disposables.push(
    torchLatheGeo,
    gripSleeveGeo,
    gripBandGeo,
    antiRollNutGeo,
    plateWrapGeo,
    reflectorGeo,
    bulbBaseGeo,
    bulbGeo,
    lensGeo,
    outerGlassGeo,
    bezelRimGeo,
    tailRimGeo,
    lanyardRingGeo,
    beamGeo,
    switchBaseGeo,
    switchRailGeo,
    switchGeo,
    switchRidgeGeo,
    crankBossGeo,
    crankArmGeo,
    crankKnobGeo
  );

  const torchBody = new THREE.Mesh(torchLatheGeo, torchMetalMat);
  torchBody.rotation.x = -Math.PI / 2;

  const gripRing = new THREE.Mesh(gripSleeveGeo, torchGripMat);
  gripRing.rotation.x = Math.PI / 2;
  gripRing.position.z = 0.002;

  const gripBandFront = new THREE.Mesh(gripBandGeo, torchTrimMat);
  gripBandFront.position.z = -0.043;
  const gripBandBack = new THREE.Mesh(gripBandGeo, torchTrimMat);
  gripBandBack.position.z = 0.047;

  const specPlate = new THREE.Mesh(plateWrapGeo, torchPlateMat);
  specPlate.rotation.x = Math.PI / 2;
  specPlate.rotation.y = Math.PI;
  specPlate.position.z = -0.062;

  const antiRollNut = new THREE.Mesh(antiRollNutGeo, torchTrimMat);
  antiRollNut.rotation.x = Math.PI / 2;
  antiRollNut.position.z = -0.128;

  const bezelRim = new THREE.Mesh(bezelRimGeo, torchTrimMat);
  bezelRim.position.z = -0.148;

  const tailRim = new THREE.Mesh(tailRimGeo, torchTrimMat);
  tailRim.position.z = 0.097;
  const lanyardRing = new THREE.Mesh(lanyardRingGeo, torchBrassMat);
  lanyardRing.position.set(0, -0.009, 0.104);
  lanyardRing.rotation.x = Math.PI / 2 + 0.35;

  const reflector = new THREE.Mesh(reflectorGeo, torchReflectorMat);
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.z = -0.114;

  const bulbBase = new THREE.Mesh(bulbBaseGeo, torchBrassMat);
  bulbBase.rotation.x = Math.PI / 2;
  bulbBase.position.z = -0.114;

  const innerBulb = new THREE.Mesh(bulbGeo, lensMaterial);
  innerBulb.position.z = -0.123;

  const lens = new THREE.Mesh(lensGeo, lensMaterial);
  lens.position.z = -0.143;
  lens.rotation.y = Math.PI;

  const outerGlass = new THREE.Mesh(outerGlassGeo, outerGlassLensMat);
  outerGlass.position.z = -0.147;
  outerGlass.rotation.y = Math.PI;

  const beamCone = new THREE.Mesh(beamGeo, beamMaterial);
  beamCone.rotation.x = Math.PI / 2;
  beamCone.position.z = -1.14;

  const swBase = new THREE.Mesh(switchBaseGeo, torchTrimMat);
  swBase.position.set(0, 0.0222, -0.022);
  const swRailL = new THREE.Mesh(switchRailGeo, torchMetalMat);
  swRailL.position.set(-0.007, 0.025, -0.022);
  const swRailR = new THREE.Mesh(switchRailGeo, torchMetalMat);
  swRailR.position.set(0.007, 0.025, -0.022);
  const sw = new THREE.Mesh(switchGeo, switchRedMat);
  sw.position.set(0, 0.0262, -0.023);
  for (const rz of [-0.004, 0, 0.004]) {
    const ridge = new THREE.Mesh(switchRidgeGeo, switchRedMat);
    ridge.position.set(0, 0.0298, -0.023 + rz);
    flashlightGroup.add(ridge);
  }

  const crankPivot = new THREE.Group();
  crankPivot.position.set(-0.0225, 0, -0.058);
  const cBoss = new THREE.Mesh(crankBossGeo, torchBrassMat);
  cBoss.rotation.z = Math.PI / 2;
  const cArm = new THREE.Mesh(crankArmGeo, torchTrimMat);
  cArm.position.set(-0.004, 0.016, 0);
  const cKnob = new THREE.Mesh(crankKnobGeo, torchGripMat);
  cKnob.rotation.z = Math.PI / 2;
  cKnob.position.set(-0.012, 0.032, 0);
  crankPivot.add(cBoss, cArm, cKnob);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, -0.162);

  // Medical gauze bandage wrap shown around the flashlight grip after Night 1 hand injury
  const bandageGroup = new THREE.Group();
  bandageGroup.visible = false;
  const gauzeMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc0,
    roughness: 0.94,
    metalness: 0.02,
  });
  const gauzeStainMat = new THREE.MeshStandardMaterial({
    color: 0x6b2824,
    roughness: 0.92,
    metalness: 0.02,
  });
  const gauzeStripGeo = new THREE.CylinderGeometry(0.0256, 0.0264, 0.028, 16);
  const gauzeInnerGeo = new THREE.CylinderGeometry(0.0246, 0.0252, 0.098, 16);
  const gauzeTapeGeo = new THREE.BoxGeometry(0.012, 0.014, 0.044);
  disposables.push(gauzeMat, gauzeStainMat, gauzeStripGeo, gauzeInnerGeo, gauzeTapeGeo);

  const gauzeBase = new THREE.Mesh(gauzeInnerGeo, gauzeMat);
  gauzeBase.rotation.x = Math.PI / 2;
  gauzeBase.position.set(0, 0, 0.028);
  bandageGroup.add(gauzeBase);

  const bandZOffsets = [-0.012, 0.008, 0.028, 0.048, 0.068];
  for (let bi = 0; bi < bandZOffsets.length; bi++) {
    const ring = new THREE.Mesh(gauzeStripGeo, bi === 2 ? gauzeStainMat : gauzeMat);
    ring.rotation.x = Math.PI / 2 + (bi % 2 === 0 ? 0.09 : -0.08);
    ring.rotation.z = bi * 0.35;
    ring.position.set(0, 0, bandZOffsets[bi]);
    bandageGroup.add(ring);
  }
  const tape = new THREE.Mesh(gauzeTapeGeo, gauzeMat);
  tape.position.set(0.022, 0.006, 0.036);
  tape.rotation.z = -0.3;
  bandageGroup.add(tape);

  flashlightGroup.add(
    torchBody,
    gripRing,
    gripBandFront,
    gripBandBack,
    specPlate,
    antiRollNut,
    bezelRim,
    tailRim,
    lanyardRing,
    reflector,
    bulbBase,
    innerBulb,
    lens,
    outerGlass,
    beamCone,
    swBase,
    swRailL,
    swRailR,
    sw,
    crankPivot,
    muzzlePoint,
    bandageGroup
  );
  rightArm.add(flashlightGroup);
  root.add(rightArm);

  return {
    root,
    rightArm,
    flashlightGroup,
    lensMaterial,
    beamMaterial,
    crankPivot,
    muzzlePoint,
    bandageGroup,
  };
}

/**
 * Builds the pitch-black tall shadow hallucination silhouette that occasionally appears in dark passages
 * and disappears with an eerie impact sound when illuminated by a flashlight or approached closely.
 */
function buildHallucinationSilhouetteRig(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const root = new THREE.Group();
  root.visible = false;

  const voidMat = new THREE.MeshBasicMaterial({ color: 0x010102 });
  const torsoGeo = new THREE.CylinderGeometry(0.18, 0.13, 0.72, 10);
  const chestGeo = new THREE.BoxGeometry(0.46, 0.34, 0.18);
  const neckGeo = new THREE.CylinderGeometry(0.052, 0.065, 0.16, 8);
  const headGeo = new THREE.SphereGeometry(0.118, 12, 10);
  const legGeo = new THREE.CylinderGeometry(0.068, 0.044, 0.96, 8);
  const armGeo = new THREE.CylinderGeometry(0.044, 0.028, 0.88, 8);
  const clawGeo = new THREE.ConeGeometry(0.022, 0.18, 6);

  disposables.push(voidMat, torsoGeo, chestGeo, neckGeo, headGeo, legGeo, armGeo, clawGeo);

  const torso = new THREE.Mesh(torsoGeo, voidMat);
  torso.position.set(0, 1.26, 0);
  const chest = new THREE.Mesh(chestGeo, voidMat);
  chest.position.set(0, 1.46, 0.01);
  const neck = new THREE.Mesh(neckGeo, voidMat);
  neck.position.set(0, 1.69, 0.03);
  neck.rotation.x = 0.18;

  const head = new THREE.Mesh(headGeo, voidMat);
  head.scale.set(0.88, 1.24, 0.94);
  head.position.set(0.015, 1.84, 0.06);
  head.rotation.z = -0.14;

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, voidMat);
    leg.position.set(side * 0.11, 0.48, side * 0.03);
    const arm = new THREE.Mesh(armGeo, voidMat);
    arm.position.set(side * 0.27, 1.15, 0.04);
    arm.rotation.z = side * -0.09;
    arm.rotation.x = 0.08;
    const hand = new THREE.Mesh(clawGeo, voidMat);
    hand.position.set(side * 0.31, 0.65, 0.08);
    hand.rotation.x = Math.PI;
    root.add(leg, arm, hand);
  }

  root.add(torso, chest, neck, head);
  return root;
}

function createWeatheredPlankTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b2819';
  ctx.fillRect(0, 0, w, h);

  let s = 3921;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  for (let y = 0; y < h; y += 2) {
    const tone = 35 + Math.floor(Math.sin(y * 0.12) * 14 + rand() * 10);
    ctx.strokeStyle = `rgba(${tone + 28}, ${tone + 8}, ${Math.max(8, tone - 12)}, 0.45)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.35, y + (rand() - 0.5) * 6, w * 0.7, y + (rand() - 0.5) * 6, w, y);
    ctx.stroke();
  }
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = 'rgba(18, 10, 6, 0.6)';
    ctx.beginPath();
    ctx.ellipse(70 + rand() * 370, 20 + rand() * 88, 14, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10, 7, 5, 0.7)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBoardedWarningStencilTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4f4634';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#8b1e1b';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#a8221e';
  ctx.font = 'bold 28px "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('НЕ ОТКРЫВАТЬ', w / 2, 54);
  ctx.fillStyle = '#d4ccb8';
  ctx.font = 'bold 18px "IBM Plex Mono", monospace';
  ctx.fillText('ПРОХОД ЗАПЕЧАТАН', w / 2, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Adds boarded-up false dead-end passageways nailed shut with crooked planks & caution stencils
 * on unobstructed perimeter/inner solid wall segments across all 3 bunker floors.
 */
function buildBoardedDeadEndAlcoves(
  worldGroup: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number
): void {
  const plankTex = createWeatheredPlankTexture(maxAniso);
  const signTex = createBoardedWarningStencilTexture(maxAniso);

  const plankMat = new THREE.MeshStandardMaterial({
    map: plankTex,
    roughness: 0.9,
    metalness: 0.03,
  });
  const plankDarkMat = new THREE.MeshStandardMaterial({
    map: plankTex,
    color: 0x9e8b7a,
    roughness: 0.93,
    metalness: 0.03,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262b2d,
    roughness: 0.72,
    metalness: 0.64,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x452c20,
    roughness: 0.52,
    metalness: 0.78,
  });
  const abyssMat = new THREE.MeshBasicMaterial({ color: 0x020203 });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.78,
    metalness: 0.08,
  });

  const abyssGeo = new THREE.PlaneGeometry(1.52, 2.38);
  const jambGeo = new THREE.BoxGeometry(0.11, 2.48, 0.085);
  const lintelGeo = new THREE.BoxGeometry(1.74, 0.14, 0.095);
  const plankGeo = new THREE.BoxGeometry(1.76, 0.17, 0.034);
  const diagPlankGeo = new THREE.BoxGeometry(2.12, 0.16, 0.032);
  const nailGeo = new THREE.CylinderGeometry(0.011, 0.009, 0.022, 6);
  const signGeo = new THREE.BoxGeometry(0.56, 0.24, 0.018);

  disposables.push(
    plankTex,
    signTex,
    plankMat,
    plankDarkMat,
    frameMat,
    nailMat,
    abyssMat,
    signMat,
    abyssGeo,
    jambGeo,
    lintelGeo,
    plankGeo,
    diagPlankGeo,
    nailGeo,
    signGeo
  );

  // Selected solid wall faces adjacent to clear walkable '.' tiles (zero prop/door overlap)
  const spots: Array<{ floor: number; gx: number; gz: number; side: 'N' | 'S' | 'E' | 'W' }> = [
    { floor: 0, gx: 1, gz: 1, side: 'N' },
    { floor: 0, gx: 15, gz: 1, side: 'N' },
    { floor: 0, gx: 9, gz: 4, side: 'N' },
    { floor: 0, gx: 1, gz: 9, side: 'W' },
    { floor: 0, gx: 15, gz: 9, side: 'E' },
    { floor: 0, gx: 13, gz: 13, side: 'S' },

    { floor: 1, gx: 1, gz: 1, side: 'N' },
    { floor: 1, gx: 9, gz: 4, side: 'N' },
    { floor: 1, gx: 15, gz: 9, side: 'E' },
    { floor: 1, gx: 6, gz: 10, side: 'S' },

    { floor: 2, gx: 15, gz: 1, side: 'N' },
    { floor: 2, gx: 1, gz: 9, side: 'W' },
    { floor: 2, gx: 6, gz: 10, side: 'S' },
    { floor: 2, gx: 13, gz: 13, side: 'S' },
  ];

  const half = TILE_SIZE * 0.5 - 0.025;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const center = gridToWorld(s.gx, s.gz);
    const alcove = new THREE.Group();
    const baseY = getFloorBaseY(s.floor);

    if (s.side === 'N') {
      alcove.position.set(center.x, baseY, center.z - half);
      alcove.rotation.y = 0;
    } else if (s.side === 'S') {
      alcove.position.set(center.x, baseY, center.z + half);
      alcove.rotation.y = Math.PI;
    } else if (s.side === 'W') {
      alcove.position.set(center.x - half, baseY, center.z);
      alcove.rotation.y = Math.PI / 2;
    } else {
      alcove.position.set(center.x + half, baseY, center.z);
      alcove.rotation.y = -Math.PI / 2;
    }

    // Pitch-black false sealed doorway opening framed in rusted steel jambs
    const abyss = new THREE.Mesh(abyssGeo, abyssMat);
    abyss.position.set(0, 1.19, 0.01);
    const jambL = new THREE.Mesh(jambGeo, frameMat);
    jambL.position.set(-0.81, 1.24, 0.042);
    const jambR = new THREE.Mesh(jambGeo, frameMat);
    jambR.position.set(0.81, 1.24, 0.042);
    const lintel = new THREE.Mesh(lintelGeo, frameMat);
    lintel.position.set(0, 2.45, 0.046);
    alcove.add(abyss, jambL, jambR, lintel);

    // Crooked splintered horizontal wooden planks nailed across the opening
    const plankSpecs = [
      { y: 0.42, tilt: -0.05 + (i % 2) * 0.04, z: 0.072 },
      { y: 0.78, tilt: 0.06, z: 0.086 },
      { y: 1.18, tilt: -0.03, z: 0.074 },
      { y: 1.56, tilt: 0.05, z: 0.088 },
      { y: 1.98, tilt: -0.07, z: 0.073 },
    ];
    for (let p = 0; p < plankSpecs.length; p++) {
      const ps = plankSpecs[p];
      const plank = new THREE.Mesh(plankGeo, p % 2 === 0 ? plankMat : plankDarkMat);
      plank.position.set(0, ps.y, ps.z);
      plank.rotation.z = ps.tilt;
      alcove.add(plank);
      for (const nx of [-0.74, -0.68, 0.68, 0.74]) {
        const nail = new THREE.Mesh(nailGeo, nailMat);
        nail.rotation.x = Math.PI / 2;
        nail.position.set(nx, ps.y + Math.sin(ps.tilt) * nx, ps.z + 0.021);
        alcove.add(nail);
      }
    }

    // Diagonal bracing board across the dark gap
    const diag = new THREE.Mesh(diagPlankGeo, plankDarkMat);
    diag.position.set(0, 1.32, 0.106);
    diag.rotation.z = i % 2 === 0 ? 0.56 : -0.58;
    alcove.add(diag);

    // Caution plate nailed over center board
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0.04, 1.54, 0.125);
    sign.rotation.z = -0.08;
    alcove.add(sign);

    worldGroup.add(alcove);
  }
}

function createPaleSkinTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Ancient desiccated dirty grey-green corpse skin base (matte dry dungeon horror palette)
  ctx.fillStyle = '#5a6354';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Varied damp/parched skin roughness base (~0.64)
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1) Mottled necrotic grey-green, soot-black & faint dried burgundy patches
  for (let i = 0; i < 720; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 36;
    const grad = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    const roll = rand();
    if (roll < 0.38) {
      grad.addColorStop(0, 'rgba(24, 28, 21, 0.52)'); // deep olive-black rot/bruise
      grad.addColorStop(1, 'rgba(24, 28, 21, 0)');
    } else if (roll < 0.68) {
      grad.addColorStop(0, 'rgba(116, 122, 102, 0.34)'); // taut ash-grey skin over bone
      grad.addColorStop(1, 'rgba(116, 122, 102, 0)');
    } else if (roll < 0.88) {
      grad.addColorStop(0, 'rgba(16, 18, 15, 0.46)'); // soot / subterranean dirt
      grad.addColorStop(1, 'rgba(16, 18, 15, 0)');
    } else {
      grad.addColorStop(0, 'rgba(66, 24, 22, 0.34)'); // faint dried dark maroon stain
      grad.addColorStop(1, 'rgba(66, 24, 22, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const rGrad = rCtx.createRadialGradient(x, y, 1, x, y, r);
    rGrad.addColorStop(0, roll < 0.38 ? 'rgba(118, 118, 118, 0.45)' : 'rgba(215, 215, 215, 0.48)');
    rGrad.addColorStop(1, 'rgba(170, 170, 170, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 2) Stretched dark necrotic subdermal veins & sinew striations
  for (let v = 0; v < 64; v++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(22, 27, 20, 0.54)' : 'rgba(54, 24, 22, 0.38)';
    ctx.lineWidth = 1.0 + rand() * 1.6;
    bCtx.strokeStyle = 'rgba(168, 168, 168, 0.56)';
    bCtx.lineWidth = ctx.lineWidth + 0.7;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (rand() - 0.5) * 26;
      y += 10 + rand() * 20;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // 3) Deep dry-rot skin fissures, cracks & old healed scars
  for (let c = 0; c < 185; c++) {
    let px = rand() * size;
    let py = rand() * size;
    const isScar = c % 4 === 0;
    const segs = 3 + Math.floor(rand() * 5);
    const angleBase = rand() * Math.PI * 2;
    ctx.strokeStyle = isScar ? 'rgba(92, 74, 64, 0.66)' : 'rgba(12, 14, 11, 0.85)';
    ctx.lineWidth = isScar ? 1.8 + rand() * 1.8 : 1.1 + rand() * 1.5;
    bCtx.strokeStyle = isScar ? 'rgba(196, 196, 196, 0.82)' : 'rgba(20, 20, 20, 0.92)';
    bCtx.lineWidth = ctx.lineWidth + 0.8;
    rCtx.strokeStyle = 'rgba(232, 232, 232, 0.7)';
    rCtx.lineWidth = ctx.lineWidth + 0.8;

    ctx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    ctx.moveTo(px, py);
    bCtx.moveTo(px, py);
    rCtx.moveTo(px, py);
    for (let s = 0; s < segs; s++) {
      const a = angleBase + (rand() - 0.5) * 1.25;
      const len = 7 + rand() * 18;
      px += Math.cos(a) * len;
      py += Math.sin(a) * len;
      ctx.lineTo(px, py);
      bCtx.lineTo(px, py);
      rCtx.lineTo(px, py);
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // 4) Fine leathery skin pores & desiccated grain
  for (let i = 0; i < 1800; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const w = 1 + rand() * 2.4;
    const h = 1 + rand() * 3.8;
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(98, 98, 98, 0.65)' : 'rgba(156, 156, 156, 0.55)';
    bCtx.fillRect(gx, gy, w, h);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 4;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  return { map, bump, roughness };
}

/**
 * Builds a smooth tapered organic limb segment along Y = 0 (proximal joint) down to Y = -length (distal joint)
 * using high-segment LatheGeometry so gaunt pale limbs look sculptural and flesh-covered, never like skeletal rods.
 */
function createPaleLimbGeo(
  length: number,
  profile: readonly [number, number][],
  radialSegments = 16
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.012),
    ...profile.map(([r, frac]) => new THREE.Vector2(r, -length * frac)),
    new THREE.Vector2(0.001, -length - 0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered 3D curved ribbon (radius smoothly tapers to zero at both ends)
 * for subtle sculpted inner-lip crimson contour accents (never blunt uniform rubber tubes!).
 */
function createTaperedCurveGeo(
  points: THREE.Vector3[],
  maxRadius: number,
  tubularSegments = 40,
  radialSegments = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Smooth organic taper to razor-sharp cheek corners
    const taper = Math.pow(Math.sin(Math.PI * t), 0.72);
    const r = Math.max(0.0005, maxRadius * taper);

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      vertex.x = p.x + r * (cos * N.x + sin * B.x);
      vertex.y = p.y + r * (cos * N.y + sin * B.y);
      vertex.z = p.z + r * (cos * N.z + sin * B.z);
      positions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const ringStride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildStalkerRig(disposables: Array<{ dispose: () => void }>): StalkerRig {
  const root = new THREE.Group();
  const D = STALKER_RIG_DIMS;

  const corpseTex = createPaleSkinTextures();
  disposables.push(corpseTex.map, corpseTex.bump, corpseTex.roughness);

  // Ancient desiccated corpse grey-green cracked skin
  const paleSkinMat = new THREE.MeshStandardMaterial({
    map: corpseTex.map,
    bumpMap: corpseTex.bump,
    bumpScale: 0.046,
    roughnessMap: corpseTex.roughness,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.03,
  });

  // Vertex-colored sunken torso/pelvis with deep rib shadows, dark bruised abdomen & cracked flesh
  const paleTorsoMat = new THREE.MeshStandardMaterial({
    map: corpseTex.map,
    bumpMap: corpseTex.bump,
    bumpScale: 0.048,
    roughnessMap: corpseTex.roughness,
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
  });

  // Bruised necrotic grey-olive flesh for the crippled crooked right shin
  const injuredPaleSkinMat = new THREE.MeshStandardMaterial({
    map: corpseTex.map,
    bumpMap: corpseTex.bump,
    bumpScale: 0.046,
    roughnessMap: corpseTex.roughness,
    color: 0x6a6c5e,
    roughness: 0.72,
    metalness: 0.05,
  });

  // High-resolution sculpted corpse cranium & wide-smiling jaw (matte dry desiccated skin)
  const ovalFaceMat = new THREE.MeshStandardMaterial({
    map: corpseTex.map,
    bumpMap: corpseTex.bump,
    bumpScale: 0.048,
    roughnessMap: corpseTex.roughness,
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.01,
  });

  // Desiccated aged bone for exposed rib arches, spine osteophytes & skeletal growths
  const boneGrowthMat = new THREE.MeshStandardMaterial({
    color: 0x7b7561,
    bumpMap: corpseTex.bump,
    bumpScale: 0.022,
    roughness: 0.64,
    metalness: 0.04,
  });

  // Taut dried tendon & sinew cords along neck, shoulders, arms & calves
  const tendonMat = new THREE.MeshStandardMaterial({
    color: 0x352521,
    roughness: 0.56,
    metalness: 0.05,
  });

  // Dark organic intertwined abdominal tendrils & deep cavity growths (muted dark burgundy-black & rotting olive)
  const organicTendrilMat = new THREE.MeshStandardMaterial({
    color: 0x2e1316,
    bumpMap: corpseTex.bump,
    bumpScale: 0.03,
    roughness: 0.36,
    metalness: 0.08,
  });
  const organicDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161c15,
    bumpMap: corpseTex.bump,
    bumpScale: 0.028,
    roughness: 0.42,
    metalness: 0.06,
  });

  // Sharp jagged black finger claws
  const blackClawMat = new THREE.MeshStandardMaterial({
    color: 0x090a0b,
    roughness: 0.24,
    metalness: 0.16,
  });

  // Aged leather/webbing straps for existing crippled right-shin orthopedic splint
  const harnessStrapMat = new THREE.MeshStandardMaterial({
    color: 0x221c17,
    roughness: 0.86,
    metalness: 0.08,
  });

  // Rusted dark-iron containment collar, clamps & crippled right-leg splint
  const rustedIronMat = new THREE.MeshStandardMaterial({
    color: 0x332d28,
    roughness: 0.48,
    metalness: 0.76,
  });

  // Scarred dark desiccated lip border (dark maroon-ash, zero bright lipstick)
  const crimsonLipMat = new THREE.MeshStandardMaterial({
    color: 0x221212,
    roughness: 0.72,
    metalness: 0.03,
  });

  // Stained uneven decayed bone teeth
  const blackToothMat = new THREE.MeshStandardMaterial({
    color: 0x7c745d,
    roughness: 0.56,
    metalness: 0.04,
  });

  // Deep pitch-black matte orbital abyss (recessed deep under heavy brow)
  const smallBlackEyeMat = new THREE.MeshStandardMaterial({
    color: 0x010102,
    roughness: 0.96,
    metalness: 0.0,
  });

  // Eerie white inner eye glow recessed inside the pitch-black orbital sockets
  const eeriePinprickMat = new THREE.MeshStandardMaterial({
    color: 0xe6f0ff,
    emissive: 0xf2f7ff,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.02,
  });

  // Deep light-absorbing pitch-black oral hollow
  const mouthAbyssMat = new THREE.MeshBasicMaterial({
    color: 0x020203,
    side: THREE.DoubleSide,
  });

  const nasalSlitMat = new THREE.MeshBasicMaterial({
    color: 0x0d0e0d,
  });

  disposables.push(
    paleSkinMat,
    paleTorsoMat,
    injuredPaleSkinMat,
    ovalFaceMat,
    boneGrowthMat,
    tendonMat,
    organicTendrilMat,
    organicDarkMat,
    blackClawMat,
    harnessStrapMat,
    rustedIronMat,
    crimsonLipMat,
    blackToothMat,
    smallBlackEyeMat,
    eeriePinprickMat,
    mouthAbyssMat,
    nasalSlitMat
  );

  // Soft radial-gradient grounded contact shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
  sGrad.addColorStop(0.42, 'rgba(0, 0, 0, 0.42)');
  sGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.12)');
  sGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  const shadowGeo = new THREE.PlaneGeometry(1.52, 1.52);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.022;
  root.add(contactShadow);
  disposables.push(shadowTex, shadowGeo, shadowMat);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // =========================================================================
  // 1) EMACIATED ASYMMETRIC PELVIS & HIPS
  // =========================================================================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, D.standingPelvisY, 0);
  bodyPivot.add(pelvisGroup);

  const pelvisCoreGeo = new THREE.SphereGeometry(0.136, 20, 16);
  const pelvisCore = new THREE.Mesh(pelvisCoreGeo, paleSkinMat);
  pelvisCore.position.set(0, -0.018, -0.008);
  pelvisCore.scale.set(1.02, 0.86, 0.7);
  pelvisGroup.add(pelvisCore);

  const hipBlendGeo = new THREE.SphereGeometry(0.068, 14, 12);
  for (const side of [-1, 1]) {
    const hipBlend = new THREE.Mesh(hipBlendGeo, paleSkinMat);
    hipBlend.position.set(side * (D.hipSocketX - 0.012), D.hipSocketY + 0.005, D.hipSocketZ - 0.004);
    hipBlend.scale.set(0.92, 1.08, 0.92);
    pelvisGroup.add(hipBlend);
  }
  disposables.push(pelvisCoreGeo, hipBlendGeo);

  // =========================================================================
  // 2) EMACIATED, SUNKEN, RUPTURED CORPSE TORSO + EXPOSED RIBS, BONE GROWTHS & BELLY TENDRILS
  // =========================================================================
  const torso = new THREE.Group();
  torso.position.set(0, D.torsoMountY, D.torsoMountZ);
  pelvisGroup.add(torso);

  const torsoGeo = new THREE.CylinderGeometry(1, 1, 0.92, 44, 34, false);
  const tPos = torsoGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const torsoBaseCol = new THREE.Color(0x969b8d); // neutral multiplier over grey-green corpse map
  const torsoCreaseCol = new THREE.Color(0x30362b); // deep shadowed intercostal & hollow crease
  const torsoRuptureCol = new THREE.Color(0x180a0b); // dark bruised interior of abdominal rupture
  const torsoRimStainCol = new THREE.Color(0x4a2220); // dried dark maroon rim stain
  const tCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vy = tPos.getY(i); // -0.46 .. +0.46
    const vz = tPos.getZ(i);
    const u = THREE.MathUtils.clamp((vy + 0.46) / 0.92, 0, 1);
    const theta = Math.atan2(vx, vz); // 0 = front (+Z), +-PI = back (-Z)
    const absTheta = Math.abs(theta);

    let rx = 0.14;
    let rz = 0.098;
    if (u < 0.14) {
      const h = u / 0.14;
      rx = THREE.MathUtils.lerp(0.144, 0.138, h);
      rz = THREE.MathUtils.lerp(0.094, 0.096, h);
    } else if (u < 0.36) {
      const w = (u - 0.14) / 0.22;
      rx = THREE.MathUtils.lerp(0.138, 0.122, Math.sin(w * Math.PI * 0.85));
      rz = THREE.MathUtils.lerp(0.096, 0.084, Math.sin(w * Math.PI * 0.85));
    } else if (u < 0.84) {
      const c = Math.max(0, (u - 0.36) / 0.48);
      rx = THREE.MathUtils.lerp(0.122, 0.278, Math.pow(c, 0.78));
      rz = THREE.MathUtils.lerp(0.084, 0.138, Math.sin(c * Math.PI * 0.68));
    } else {
      const s = Math.max(0, (u - 0.84) / 0.16);
      rx = THREE.MathUtils.lerp(0.278, 0.066, Math.pow(s, 1.3));
      rz = THREE.MathUtils.lerp(0.134, 0.066, Math.pow(s, 1.3));
    }

    // Sharper emaciated ribcage ridges & deeply shadowed intercostal grooves
    let ribRipple = 0;
    let aoShade = 0;
    let ruptureMask = 0;
    let rimMask = 0;

    if (u > 0.34 && u < 0.79 && absTheta > 0.12 && absTheta < 2.35) {
      const ribBand = Math.sin(((u - 0.34) / 0.45) * Math.PI);
      const sideBand = Math.sin(((absTheta - 0.12) / 2.23) * Math.PI);
      const wave = Math.sin(u * 52.0);
      ribRipple = wave * 0.0115 * ribBand * sideBand;
      if (wave < 0) aoShade += -wave * 0.58 * ribBand * sideBand;
    }

    // Deeply sunken hollow sternum & crooked scoliotic spine
    const frontCenter = Math.exp(-Math.pow(theta / 0.36, 2));
    const backCenter = Math.exp(-Math.pow((Math.PI - absTheta) / 0.22, 2));
    const sternumDip = u > 0.36 && u < 0.84 ? -0.031 * frontCenter * Math.sin(((u - 0.36) / 0.48) * Math.PI) : 0;
    const spineRidge = u > 0.08 && u < 0.92 ? (0.022 + Math.sin(u * 70) * 0.005) * backCenter : 0;
    if (sternumDip < 0) aoShade += (-sternumDip / 0.031) * 0.66;

    // Damaged open abdominal cavity (u = 0.17..0.46, larger jagged asymmetric wound)
    const bellyCenterTheta = -0.05;
    const bellyD = Math.hypot((theta - bellyCenterTheta) / 0.58, (u - 0.315) / 0.145);
    if (bellyD < 1.22 && vz > 0) {
      if (bellyD < 0.9) {
        ruptureMask = Math.pow(1 - bellyD / 0.9, 0.62);
      }
      if (bellyD >= 0.74 && bellyD <= 1.2) {
        rimMask = Math.sin(((bellyD - 0.74) / 0.46) * Math.PI);
      }
    }

    const clavBand = Math.exp(-Math.pow((u - 0.83) / 0.045, 2));
    const clavHollow = Math.exp(-Math.pow((u - 0.875) / 0.036, 2));
    const clavBump = absTheta > 0.15 && absTheta < 1.35 ? 0.019 * clavBand - 0.015 * clavHollow : 0;
    if (absTheta > 0.15 && absTheta < 1.35) aoShade += clavHollow * 0.54;

    // Asymmetric hunched scoliosis curve + sunken rib depression
    const spineCurveZ = -0.014 - Math.sin(u * Math.PI) * 0.03 + Math.pow(u, 1.48) * 0.135;
    const scoliosisX = Math.sin(u * Math.PI * 1.35) * 0.018;
    const woundCarve = -ruptureMask * 0.058 + rimMask * 0.0095;

    const rMod = 1 + (ribRipple + sternumDip + spineRidge + clavBump + woundCarve) / Math.max(0.06, (rx + rz) * 0.5);
    tPos.setXYZ(
      i,
      scoliosisX + vx * rx * rMod,
      -0.055 + u * 0.92,
      spineCurveZ + vz * rz * rMod
    );

    tCol.copy(torsoBaseCol).lerp(torsoCreaseCol, THREE.MathUtils.clamp(aoShade, 0, 0.82));
    if (rimMask > 0.05) tCol.lerp(torsoRimStainCol, rimMask * 0.72);
    if (ruptureMask > 0.05) tCol.lerp(torsoRuptureCol, THREE.MathUtils.clamp(ruptureMask * 1.25, 0, 0.98));
    tColors[i * 3] = tCol.r;
    tColors[i * 3 + 1] = tCol.g;
    tColors[i * 3 + 2] = tCol.b;
  }
  torsoGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, paleTorsoMat);
  torso.add(torsoMesh);

  // Sculpted 3D Exposed Bone Rib Arches protruding starkly across sunken ribcage
  for (const side of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const uRib = 0.45 + r * 0.062;
      const yRib = -0.055 + uRib * 0.92;
      const zSwell = 0.11 + r * 0.004;
      const ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.028, yRib + 0.016, zSwell - 0.008),
        new THREE.Vector3(side * 0.108, yRib + 0.005, zSwell + 0.014),
        new THREE.Vector3(side * 0.174, yRib - 0.016, zSwell - 0.036),
      ]);
      const ribGeo = createTaperedCurveGeo(ribCurve.getPoints(10), 0.0092, 16, 6);
      torso.add(new THREE.Mesh(ribGeo, boneGrowthMat));
      disposables.push(ribGeo);
    }
  }

  // Protruding Dorsal Spine Vertebrae & Jagged Asymmetric Bone Osteophyte Spurs (clearly visible through back split!)
  const spurGeo = new THREE.ConeGeometry(0.0145, 0.072, 6);
  spurGeo.translate(0, 0.032, 0);
  for (let v = 0; v < 10; v++) {
    const uV = 0.18 + v * 0.074;
    const yV = -0.055 + uV * 0.92;
    const zV = -0.014 - Math.sin(uV * Math.PI) * 0.03 + Math.pow(uV, 1.48) * 0.135 - 0.106;
    const vert = new THREE.Mesh(spurGeo, boneGrowthMat);
    vert.position.set(Math.sin(uV * Math.PI * 1.35) * 0.018 + (v % 2 === 0 ? 0.005 : -0.005), yV, zV);
    vert.rotation.set(-Math.PI * 0.56 - (v % 3) * 0.09, 0, (v % 2 === 0 ? 0.14 : -0.16));
    vert.scale.set(0.92 + (v % 3) * 0.22, 0.85 + (v % 2) * 0.55, 0.92);
    torso.add(vert);
  }
  // Asymmetric bony shoulder/clavicle & scapula growths
  const boneSpurPlacements = [
    { x: -0.19, y: 0.72, z: -0.02, rx: -0.85, rz: 0.55, s: 1.45 },
    { x: -0.23, y: 0.65, z: -0.05, rx: -1.1, rz: 0.72, s: 1.2 },
    { x: 0.16, y: 0.69, z: 0.12, rx: 0.65, rz: -0.45, s: 1.05 },
    { x: 0.22, y: 0.61, z: -0.04, rx: -0.95, rz: -0.62, s: 1.35 },
  ];
  for (const sp of boneSpurPlacements) {
    const spur = new THREE.Mesh(spurGeo, boneGrowthMat);
    spur.position.set(sp.x, sp.y, sp.z);
    spur.rotation.set(sp.rx, 0, sp.rz);
    spur.scale.setScalar(sp.s);
    torso.add(spur);
  }

  // Damaged Open Abdomen Dark Organic Cavity + 6 Thick Intertwined Tentacle-Like Appendages
  const organCoreGeo = new THREE.SphereGeometry(0.104, 16, 14);
  const organCore = new THREE.Mesh(organCoreGeo, organicDarkMat);
  organCore.position.set(-0.006, 0.235, 0.052);
  organCore.scale.set(1.18, 1.32, 0.74);
  torso.add(organCore);

  const tendrilCurves: THREE.CatmullRomCurve3[] = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.062, 0.315, 0.052),
      new THREE.Vector3(0.028, 0.268, 0.126),
      new THREE.Vector3(-0.036, 0.198, 0.158),
      new THREE.Vector3(0.042, 0.118, 0.136),
      new THREE.Vector3(0.068, 0.052, 0.095),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.058, 0.302, 0.058),
      new THREE.Vector3(-0.038, 0.252, 0.134),
      new THREE.Vector3(0.048, 0.184, 0.152),
      new THREE.Vector3(-0.024, 0.122, 0.122),
      new THREE.Vector3(-0.052, 0.068, 0.088),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.014, 0.328, 0.048),
      new THREE.Vector3(-0.064, 0.244, 0.128),
      new THREE.Vector3(-0.086, 0.168, 0.146),
      new THREE.Vector3(-0.058, 0.096, 0.106),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.215, 0.062),
      new THREE.Vector3(0.084, 0.236, 0.132),
      new THREE.Vector3(0.072, 0.162, 0.144),
      new THREE.Vector3(0.018, 0.136, 0.104),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.042, 0.195, 0.064),
      new THREE.Vector3(0.012, 0.218, 0.146),
      new THREE.Vector3(-0.012, 0.154, 0.168),
      new THREE.Vector3(0.018, 0.092, 0.138),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.038, 0.278, 0.064),
      new THREE.Vector3(0.008, 0.225, 0.154),
      new THREE.Vector3(0.054, 0.152, 0.164),
      new THREE.Vector3(0.032, 0.084, 0.128),
    ]),
  ];
  for (let ti = 0; ti < tendrilCurves.length; ti++) {
    const tGeo = createTaperedCurveGeo(tendrilCurves[ti].getPoints(18), 0.021 + (ti % 2) * 0.0065, 26, 9);
    const tMesh = new THREE.Mesh(tGeo, ti % 2 === 0 ? organicTendrilMat : organicDarkMat);
    torso.add(tMesh);
    disposables.push(tGeo);
  }
  disposables.push(spurGeo, organCoreGeo);

  // Gaunt asymmetrical deltoid shoulder sockets + sculpted trapezius/pectoral sinews (eliminates toy ball-joint look!)
  const deltoidGeo = new THREE.SphereGeometry(0.052, 16, 14);
  for (const side of [-1, 1]) {
    const shY = D.shoulderY - (side === 1 ? 0.048 : 0.006);
    const deltoid = new THREE.Mesh(deltoidGeo, paleSkinMat);
    deltoid.position.set(side * (D.shoulderX - 0.018), shY, D.shoulderZ - 0.004);
    deltoid.scale.set(0.92, 1.18, 0.94);
    torso.add(deltoid);

    // Taut trapezius & pectoral sinew cords bridging neck/chest smoothly into upper arm
    const trapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.048, D.neckMountY - 0.01, D.neckMountZ - 0.025),
      new THREE.Vector3(side * 0.145, D.shoulderY + 0.055, D.shoulderZ - 0.018),
      new THREE.Vector3(side * D.shoulderX, shY, D.shoulderZ),
    ]);
    const trapGeo = createTaperedCurveGeo(trapCurve.getPoints(10), 0.022, 12, 7);
    const pecCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.045, D.shoulderY - 0.06, D.shoulderZ + 0.055),
      new THREE.Vector3(side * 0.16, D.shoulderY - 0.03, D.shoulderZ + 0.042),
      new THREE.Vector3(side * (D.shoulderX - 0.01), shY - 0.03, D.shoulderZ + 0.01),
    ]);
    const pecGeo = createTaperedCurveGeo(pecCurve.getPoints(10), 0.018, 12, 7);
    torso.add(new THREE.Mesh(trapGeo, paleSkinMat), new THREE.Mesh(pecGeo, tendonMat));
    disposables.push(trapGeo, pecGeo);
  }
  disposables.push(torsoGeo, deltoidGeo);

  // Existing rusted containment iron neck collar & bolts
  const collarRingGeo = new THREE.TorusGeometry(0.105, 0.02, 10, 22);
  const collarRing = new THREE.Mesh(collarRingGeo, rustedIronMat);
  collarRing.position.set(0, D.neckMountY + 0.018, D.neckMountZ + 0.006);
  collarRing.rotation.x = Math.PI / 2 + 0.24;
  torso.add(collarRing);

  const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.036, 8);
  for (const side of [-1, 1]) {
    const bolt = new THREE.Mesh(boltGeo, rustedIronMat);
    bolt.position.set(side * 0.108, D.neckMountY + 0.022, D.neckMountZ + 0.01);
    bolt.rotation.z = Math.PI / 2;
    torso.add(bolt);
  }

  disposables.push(collarRingGeo, boltGeo);

  // =========================================================================
  // 3) ANCIENT CORPSE HEAD: SUNKEN GLOWING EYES, HOLLOW CHEEKS, CRACKED SKIN & WIDE UNEVEN GRIN
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, D.neckMountY, D.neckMountZ);
  headGroup.scale.setScalar(1.02);
  torso.add(headGroup);

  // Gaunt corded neck + taut sternocleidomastoid tendons bridging collar into skull
  const neckGeo = createPaleLimbGeo(
    0.25,
    [
      [0.052, 0.02],
      [0.045, 0.25],
      [0.042, 0.52],
      [0.048, 0.78],
      [0.062, 0.98],
    ],
    16
  );
  const neckMesh = new THREE.Mesh(neckGeo, paleSkinMat);
  neckMesh.position.set(0, 0.21, 0.072);
  neckMesh.rotation.x = -0.28;
  headGroup.add(neckMesh);

  for (const side of [-1, 1]) {
    const neckTendonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.038, 0.18, 0.088),
      new THREE.Vector3(side * 0.026, 0.105, 0.058),
      new THREE.Vector3(side * 0.012, 0.02, 0.036),
    ]);
    const neckTendonGeo = createTaperedCurveGeo(neckTendonCurve.getPoints(8), 0.0082, 12, 6);
    headGroup.add(new THREE.Mesh(neckTendonGeo, tendonMat));
    disposables.push(neckTendonGeo);
  }

  // Gaunt narrow ancient-corpse skull proportions
  const OVAL_CY = 0.305;
  const OVAL_CZ = 0.115;
  const OVAL_RX = 0.12;
  const OVAL_RY = 0.194;
  const OVAL_RZ = 0.152;

  const EYE_THETA = 0.34;
  const EYE_Y = OVAL_CY + 0.036;
  const SMILE_MAX_THETA = 0.78; // Unnaturally wide knowing predatory rictus grin stretching into gaunt cheeks
  const JAW_PIVOT_Y = 0.246;
  const JAW_PIVOT_Z = 0.095;

  // Unnaturally wide upturned creepy smile curve (corners pull sharply upward into sunken cheeks)
  const smileCenterY = (absU: number): number => 0.203 + Math.pow(absU, 1.72) * 0.038;
  const smileHalfOpen = (absU: number): number => {
    const inside = Math.max(0, 1 - absU * absU);
    return 0.022 * Math.pow(inside, 0.68);
  };

  const ovalSurfacePoint = (theta: number, y: number, outward = 0): THREE.Vector3 => {
    const ny = THREE.MathUtils.clamp((y - OVAL_CY) / OVAL_RY, -0.975, 0.975);
    const ring = Math.sqrt(Math.max(0.025, 1 - ny * ny));
    return new THREE.Vector3(
      (OVAL_RX + outward) * ring * Math.sin(theta),
      y,
      OVAL_CZ + (OVAL_RZ + outward) * ring * Math.cos(theta)
    );
  };

  const ovalHeadGeo = new THREE.SphereGeometry(1, 76, 58);
  const hPos = ovalHeadGeo.attributes.position;
  const hColors = new Float32Array(hPos.count * 3);
  const baseSkinCol = new THREE.Color(0x969b8d); // neutral over dirty grey-green corpse map
  const cheekShadowCol = new THREE.Color(0x23281f); // deep gaunt cheek hollow shadow
  const eyeHollowCol = new THREE.Color(0x0d100c); // heavy bruised orbital recession
  const deepSocketCol = new THREE.Color(0x010102); // abyssal pitch-black eye socket
  const lipEdgeCol = new THREE.Color(0x361b1a); // cracked scarred corpse lip border
  const cavityBlackCol = new THREE.Color(0x010102); // pitch-black oral hollow
  const tmpCol = new THREE.Color();

  for (let i = 0; i < hPos.count; i++) {
    const ux = hPos.getX(i);
    const uy = hPos.getY(i);
    const uz = hPos.getZ(i);

    const jawTaper = uy < 0 ? 1 - Math.abs(uy) * 0.3 : 1 + Math.sin(uy * Math.PI) * 0.03;
    let px = ux * OVAL_RX * jawTaper;
    let py = OVAL_CY + uy * OVAL_RY;
    let pz = OVAL_CZ + uz * OVAL_RZ * (uy < -0.25 ? 0.92 : 1.0);

    const nxRaw = ux / OVAL_RX;
    const nyRaw = uy / OVAL_RY;
    const nzRaw = uz / OVAL_RZ;
    const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
    const nx = nxRaw / nLen;
    const ny = nyRaw / nLen;
    const nz = nzRaw / nLen;

    tmpCol.copy(baseSkinCol);
    let disp = 0;

    const theta = Math.atan2(ux, uz);
    const absTheta = Math.abs(theta);

    if (uz > -0.1) {
      // Sharp gaunt zygomatic cheekbones + deeply sunken temples & hollow cheeks
      const zigD = Math.hypot((absTheta - 0.54) / 0.24, (py - (EYE_Y - 0.034)) / 0.023);
      if (zigD < 1.0) {
        disp += Math.pow(1 - zigD, 1.3) * 0.022;
      }
      const templeD = Math.hypot((absTheta - 0.88) / 0.24, (py - (EYE_Y + 0.026)) / 0.036);
      if (templeD < 1.0) {
        const tm = Math.pow(1 - templeD, 1.35);
        disp -= tm * 0.022;
        tmpCol.lerp(cheekShadowCol, tm * 0.72);
      }
      const cheekD = Math.hypot((absTheta - 0.62) / 0.28, (py - (OVAL_CY - 0.046)) / 0.058);
      if (cheekD < 1.0) {
        const ck = Math.pow(1 - cheekD, 1.3);
        disp -= ck * 0.035;
        tmpCol.lerp(cheekShadowCol, ck * 0.88);
      }

      // Gaunt skeletal nasal bridge
      const noseD = Math.hypot(absTheta / 0.12, (py - (OVAL_CY + 0.006)) / 0.052);
      if (noseD < 1.0 && absTheta < 0.15) {
        const nb = Math.pow(1 - noseD, 1.2);
        disp += nb * 0.02;
      }

      // Heavy overhanging brow ridge + large deeply sunken pitch-black eye sockets
      for (const side of [-1, 1]) {
        const dTheta = (theta - side * EYE_THETA) / 0.27;
        const dY = (py - EYE_Y) / 0.056;
        const eDist = Math.hypot(dTheta, dY);
        if (eDist < 1.78) {
          const hollow = Math.pow(Math.max(0, 1 - eDist / 1.78), 1.3);
          disp -= hollow * 0.058;
          if (dY > 0.45 && dY < 1.48 && Math.abs(dTheta) < 1.34) {
            const brow = Math.sin(((dY - 0.45) / 1.03) * Math.PI) * Math.max(0, 1 - Math.abs(dTheta) / 1.34);
            disp += brow * 0.026;
          }
          if (eDist < 1.02) {
            tmpCol.lerp(deepSocketCol, Math.pow(1 - eDist / 1.02, 0.92) * 0.99);
          } else {
            tmpCol.lerp(eyeHollowCol, hollow * 0.95);
          }
        }
      }

      // Unnaturally wide grinning oral cavity & scarred stretched cheek creases
      const absU = absTheta / SMILE_MAX_THETA;
      if (absU < 1.24) {
        const clampedU = Math.min(1, absU);
        const yMid = smileCenterY(clampedU);
        const halfH = absU < 1 ? smileHalfOpen(absU) : 0;
        const yUp = yMid + halfH;
        const yLo = yMid - halfH;
        const yCavernBot = Math.max(OVAL_CY - OVAL_RY * 0.88, yLo - 0.076 * (0.45 + 0.55 * (1 - clampedU * clampedU)));

        if (absU < 1.02 && py < yUp && py > yCavernBot) {
          const topFade = THREE.MathUtils.clamp((yUp - py) / 0.01, 0, 1);
          const botFade = THREE.MathUtils.clamp((py - yCavernBot) / 0.015, 0, 1);
          const cornerFade = Math.pow(Math.max(0, 1 - Math.pow(absU / 1.02, 2)), 0.3);
          const cavernMask = topFade * botFade * cornerFade;
          disp -= 0.064 * cavernMask;
          tmpCol.lerp(cavityBlackCol, THREE.MathUtils.clamp(cavernMask * 2.4, 0, 1));
        } else {
          const distFromEdge =
            absU < 1.0 ? Math.abs(py - (py >= yUp ? yUp : yLo)) : Math.hypot((absU - 1.0) * 0.08, py - yMid);
          if (distFromEdge < 0.022) {
            const lipT = 1 - distFromEdge / 0.022;
            disp += Math.sin(lipT * Math.PI) * 0.0052;
            tmpCol.lerp(lipEdgeCol, lipT * 0.78);
          }
        }
      }

      // Desiccated cracked-skin forehead & cheek wrinkles
      const crackA = Math.sin(theta * 26 + py * 82) * 0.0028;
      const crackB = Math.cos(theta * 41 - py * 48) * 0.0018;
      disp += crackA + crackB;
    }

    px += nx * disp;
    py += ny * disp;
    pz += nz * disp;

    hPos.setXYZ(i, px, py, pz);
    hColors[i * 3] = tmpCol.r;
    hColors[i * 3 + 1] = tmpCol.g;
    hColors[i * 3 + 2] = tmpCol.b;
  }

  ovalHeadGeo.setAttribute('color', new THREE.BufferAttribute(hColors, 3));
  ovalHeadGeo.computeVertexNormals();
  const ovalHead = new THREE.Mesh(ovalHeadGeo, ovalFaceMat);
  headGroup.add(ovalHead);

  // Invisible world-space face target anchor used by 3-act Jumpscare camera lock
  const faceAnchor = new THREE.Object3D();
  faceAnchor.position.set(0, OVAL_CY - 0.008, OVAL_CZ + OVAL_RZ);
  headGroup.add(faceAnchor);

  // Deeply sunken pitch-black orbital cavities with cold glowing white pinprick eyes
  const smallEyeGeo = new THREE.SphereGeometry(0.029, 16, 14);
  const pinprickGeo = new THREE.SphereGeometry(0.0098, 12, 10);

  for (const side of [-1, 1]) {
    const eyeTheta = side * EYE_THETA;
    const eyePos = ovalSurfacePoint(eyeTheta, EYE_Y, -0.048);
    const eyeBall = new THREE.Mesh(smallEyeGeo, smallBlackEyeMat);
    eyeBall.position.copy(eyePos);
    eyeBall.scale.set(1.18, 0.94, 0.44);
    eyeBall.rotation.set(-0.08, eyeTheta, 0);
    headGroup.add(eyeBall);

    // Recessed cold pale-white gleam deep inside the black orbital hollow
    const irisPos = ovalSurfacePoint(eyeTheta, EYE_Y - 0.003, -0.036);
    const iris = new THREE.Mesh(pinprickGeo, eeriePinprickMat);
    iris.position.copy(irisPos);
    headGroup.add(iris);
  }

  // Recessed gaunt nasal cavities
  const nasalSlitGeo = new THREE.CapsuleGeometry(0.0034, 0.012, 4, 6);
  for (const side of [-1, 1]) {
    const nPos = ovalSurfacePoint(side * 0.046, OVAL_CY - 0.028, -0.002);
    const nSlit = new THREE.Mesh(nasalSlitGeo, nasalSlitMat);
    nSlit.position.copy(nPos);
    nSlit.rotation.set(0.18, side * 0.1, side * -0.2);
    headGroup.add(nSlit);
  }

  const SMILE_SAMPLES = 30;
  const upperLipPts: THREE.Vector3[] = [];
  const lowerLipJawLocalPts: THREE.Vector3[] = [];
  for (let i = 0; i <= SMILE_SAMPLES; i++) {
    const u = -1 + (2 * i) / SMILE_SAMPLES;
    const absU = Math.abs(u);
    const theta = u * SMILE_MAX_THETA;
    const yMid = smileCenterY(absU);
    const halfH = smileHalfOpen(absU);
    const yUp = yMid + halfH + 0.001;
    const yLo = yMid - halfH - 0.001;

    upperLipPts.push(ovalSurfacePoint(theta, yUp, 0.0015));
    const loPt = ovalSurfacePoint(theta, yLo, 0.0016);
    lowerLipJawLocalPts.push(new THREE.Vector3(loPt.x, loPt.y - JAW_PIVOT_Y, loPt.z - JAW_PIVOT_Z));
  }

  const upperLipAccentGeo = createTaperedCurveGeo(upperLipPts, 0.0042, 32, 6);
  const upperLipAccent = new THREE.Mesh(upperLipAccentGeo, crimsonLipMat);
  headGroup.add(upperLipAccent);

  // Recessed internal abyssal throat backing inside the wide mouth cavern
  const throatPos: number[] = [];
  const throatIdx: number[] = [];
  for (let i = 0; i <= SMILE_SAMPLES; i++) {
    const u = -1 + (2 * i) / SMILE_SAMPLES;
    const absU = Math.abs(u);
    const theta = u * SMILE_MAX_THETA * 1.03;
    const yMid = smileCenterY(absU);
    const halfH = smileHalfOpen(absU);
    const pUp = ovalSurfacePoint(theta, yMid + halfH * 0.96, -0.022);
    const pLo = ovalSurfacePoint(
      theta,
      Math.max(OVAL_CY - OVAL_RY * 0.88, yMid - halfH - 0.076 * (0.45 + 0.55 * (1 - absU * absU))),
      -0.026
    );
    throatPos.push(pUp.x, pUp.y, pUp.z, pLo.x, pLo.y, pLo.z);
    if (i < SMILE_SAMPLES) {
      const base = i * 2;
      throatIdx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const throatGeo = new THREE.BufferGeometry();
  throatGeo.setAttribute('position', new THREE.Float32BufferAttribute(throatPos, 3));
  throatGeo.setIndex(throatIdx);
  throatGeo.computeVertexNormals();
  const throatMesh = new THREE.Mesh(throatGeo, mouthAbyssMat);
  headGroup.add(throatMesh);

  // Larger uneven crooked jagged teeth across the unnaturally wide predatory grin
  const upperFangGeo = new THREE.ConeGeometry(0.0054, 0.024, 5);
  upperFangGeo.rotateX(Math.PI);
  upperFangGeo.translate(0, -0.011, 0);

  const lowerFangGeo = new THREE.ConeGeometry(0.0052, 0.022, 5);
  lowerFangGeo.translate(0, 0.01, 0);

  const upperToothUs = [-0.9, -0.78, -0.64, -0.5, -0.36, -0.22, -0.08, 0.05, 0.18, 0.31, 0.45, 0.59, 0.74, 0.87];
  for (let idx = 0; idx < upperToothUs.length; idx++) {
    const u = upperToothUs[idx];
    const absU = Math.abs(u);
    const theta = u * SMILE_MAX_THETA;
    const yUp = smileCenterY(absU) + smileHalfOpen(absU) * 0.9;
    const p = ovalSurfacePoint(theta, yUp, -0.0035);
    const tooth = new THREE.Mesh(upperFangGeo, blackToothMat);
    tooth.position.copy(p);
    tooth.scale.set(0.84 + (idx % 3) * 0.2, 0.65 + ((idx * 7) % 5) * 0.18, 0.9);
    tooth.rotation.set(0.08 + ((idx % 3) - 1) * 0.09, theta * 0.75, ((idx % 2 === 0 ? 1 : -1) * (0.09 + (idx % 3) * 0.06)));
    headGroup.add(tooth);
  }

  // =========================================================================
  // 3B) ARTICULATED WIDENED LOWER JAW (`jawGroup`)
  // =========================================================================
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, JAW_PIVOT_Y, JAW_PIVOT_Z);
  headGroup.add(jawGroup);

  const JAW_U_STEPS = 28;
  const JAW_V_STEPS = 10;
  const jawPos: number[] = [];
  const jawCols: number[] = [];
  const jawIdx: number[] = [];
  const jawColTmp = new THREE.Color();
  const chinBottomY = OVAL_CY - OVAL_RY * 0.95;

  for (let iv = 0; iv <= JAW_V_STEPS; iv++) {
    for (let iu = 0; iu <= JAW_U_STEPS; iu++) {
      const u = -1 + (2 * iu) / JAW_U_STEPS;
      const absU = Math.abs(u);
      const theta = u * SMILE_MAX_THETA * 0.97;
      const clampedU = Math.min(1, absU);
      const yMid = smileCenterY(clampedU);
      const halfH = absU < 1 ? smileHalfOpen(absU) : 0;
      const yLo = yMid - halfH;

      let wp: THREE.Vector3;
      jawColTmp.copy(baseSkinCol);

      if (iv === 0) {
        wp = ovalSurfacePoint(theta, yLo - 0.003, -0.02);
        jawColTmp.copy(cavityBlackCol);
      } else if (iv === 1) {
        wp = ovalSurfacePoint(theta, yLo, 0.0012);
        jawColTmp.copy(lipEdgeCol);
      } else {
        const frac = (iv - 1) / (JAW_V_STEPS - 1);
        const yMinHere = THREE.MathUtils.lerp(chinBottomY, yLo - 0.024, Math.pow(clampedU, 1.7));
        const yHere = THREE.MathUtils.lerp(yLo, yMinHere, Math.pow(frac, 0.92));
        const cornerTuck = Math.pow(clampedU, 2.2) * -0.012;
        const underTuck = frac > 0.78 ? -((frac - 0.78) / 0.22) * 0.018 : 0;
        wp = ovalSurfacePoint(theta, yHere, 0.0005 + cornerTuck + underTuck);
        jawColTmp.lerp(cheekShadowCol, frac * 0.42 + clampedU * 0.28);
      }

      jawPos.push(wp.x, wp.y - JAW_PIVOT_Y, wp.z - JAW_PIVOT_Z);
      jawCols.push(jawColTmp.r, jawColTmp.g, jawColTmp.b);
    }
  }

  const jawStride = JAW_U_STEPS + 1;
  for (let iv = 0; iv < JAW_V_STEPS; iv++) {
    for (let iu = 0; iu < JAW_U_STEPS; iu++) {
      const a = iv * jawStride + iu;
      const b = (iv + 1) * jawStride + iu;
      const c = (iv + 1) * jawStride + (iu + 1);
      const d = iv * jawStride + (iu + 1);
      jawIdx.push(a, b, d, b, c, d);
    }
  }
  const lowerJawShellGeo = new THREE.BufferGeometry();
  lowerJawShellGeo.setAttribute('position', new THREE.Float32BufferAttribute(jawPos, 3));
  lowerJawShellGeo.setAttribute('color', new THREE.Float32BufferAttribute(jawCols, 3));
  lowerJawShellGeo.setIndex(jawIdx);
  lowerJawShellGeo.computeVertexNormals();
  const lowerJawShell = new THREE.Mesh(lowerJawShellGeo, ovalFaceMat);
  jawGroup.add(lowerJawShell);

  const lowerLipAccentGeo = createTaperedCurveGeo(lowerLipJawLocalPts, 0.0032, 32, 6);
  const lowerLipAccent = new THREE.Mesh(lowerLipAccentGeo, crimsonLipMat);
  jawGroup.add(lowerLipAccent);

  const jawCurtainPos: number[] = [];
  const jawCurtainIdx: number[] = [];
  for (let i = 0; i <= SMILE_SAMPLES; i++) {
    const u = -1 + (2 * i) / SMILE_SAMPLES;
    const absU = Math.abs(u);
    const theta = u * SMILE_MAX_THETA * 0.98;
    const yMid = smileCenterY(absU);
    const halfH = smileHalfOpen(absU);
    const pTop = ovalSurfacePoint(theta, yMid + halfH * 0.72, -0.022);
    const pBot = ovalSurfacePoint(theta, yMid - halfH * 0.96, -0.014);
    jawCurtainPos.push(
      pTop.x,
      pTop.y - JAW_PIVOT_Y,
      pTop.z - JAW_PIVOT_Z,
      pBot.x,
      pBot.y - JAW_PIVOT_Y,
      pBot.z - JAW_PIVOT_Z
    );
    if (i < SMILE_SAMPLES) {
      const base = i * 2;
      jawCurtainIdx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const jawCurtainGeo = new THREE.BufferGeometry();
  jawCurtainGeo.setAttribute('position', new THREE.Float32BufferAttribute(jawCurtainPos, 3));
  jawCurtainGeo.setIndex(jawCurtainIdx);
  jawCurtainGeo.computeVertexNormals();
  const jawCurtain = new THREE.Mesh(jawCurtainGeo, mouthAbyssMat);
  jawGroup.add(jawCurtain);

  const lowerToothUs = [-0.86, -0.72, -0.57, -0.42, -0.26, -0.1, 0.06, 0.21, 0.37, 0.53, 0.69, 0.84];
  for (let idx = 0; idx < lowerToothUs.length; idx++) {
    const u = lowerToothUs[idx];
    const absU = Math.abs(u);
    const theta = u * SMILE_MAX_THETA;
    const yLo = smileCenterY(absU) - smileHalfOpen(absU) * 0.9;
    const wp = ovalSurfacePoint(theta, yLo, -0.0035);
    const tooth = new THREE.Mesh(lowerFangGeo, blackToothMat);
    tooth.position.set(wp.x, wp.y - JAW_PIVOT_Y, wp.z - JAW_PIVOT_Z);
    tooth.scale.set(0.84 + (idx % 3) * 0.2, 0.65 + ((idx * 5) % 4) * 0.2, 0.88);
    tooth.rotation.set(-0.08 + ((idx % 3) - 1) * 0.09, theta * 0.75, ((idx % 2 === 0 ? -1 : 1) * (0.09 + (idx % 3) * 0.06)));
    jawGroup.add(tooth);
  }
  jawGroup.rotation.x = 0.03;

  disposables.push(
    neckGeo,
    ovalHeadGeo,
    smallEyeGeo,
    pinprickGeo,
    nasalSlitGeo,
    upperLipAccentGeo,
    throatGeo,
    upperFangGeo,
    lowerFangGeo,
    lowerJawShellGeo,
    lowerLipAccentGeo,
    jawCurtainGeo
  );

  // =========================================================================
  // 4) DISPROPORTIONATELY LONG GAUNT ARMS, SINEW CORDS, ELONGATED FINGERS & SHARP BLACK CLAWS
  // =========================================================================
  const upperArmGeo = createPaleLimbGeo(
    D.humerusLength,
    [
      [0.046, -0.02],
      [0.042, 0.16],
      [0.034, 0.48],
      [0.032, 0.78],
      [0.036, 0.98],
    ],
    16
  );
  const forearmGeo = createPaleLimbGeo(
    D.forearmLength,
    [
      [0.037, -0.02],
      [0.038, 0.18],
      [0.029, 0.54],
      [0.024, 0.84],
      [0.026, 0.99],
    ],
    16
  );
  const jointCapGeo = new THREE.SphereGeometry(0.038, 14, 12);
  const wristCapGeo = new THREE.SphereGeometry(0.027, 12, 10);
  const palmGeo = new THREE.SphereGeometry(0.052, 12, 10);
  const armTendonGeo = createPaleLimbGeo(
    D.humerusLength * 0.82,
    [
      [0.008, 0.05],
      [0.006, 0.5],
      [0.007, 0.95],
    ],
    6
  );
  const proxFingerGeo = createPaleLimbGeo(
    0.098,
    [
      [0.0102, 0.04],
      [0.0084, 0.5],
      [0.0082, 0.96],
    ],
    8
  );
  const midFingerGeo = createPaleLimbGeo(
    0.082,
    [
      [0.0084, 0.04],
      [0.0068, 0.5],
      [0.0066, 0.96],
    ],
    8
  );
  const distFingerGeo = createPaleLimbGeo(
    0.072,
    [
      [0.0068, 0.04],
      [0.0052, 0.52],
      [0.0036, 0.94],
    ],
    8
  );
  // Sculpted curved hook-like sharp black claw tip attached to distal phalanx (curls toward palmar -Z)
  const clawHookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.002, 0),
    new THREE.Vector3(0, -0.024, -0.006),
    new THREE.Vector3(0, -0.048, -0.018),
    new THREE.Vector3(0, -0.064, -0.032),
  ]);
  const clawTipGeo = createTaperedCurveGeo(clawHookCurve.getPoints(8), 0.006, 9, 6);

  const knuckleCapGeo = new THREE.SphereGeometry(0.0108, 8, 7);

  disposables.push(
    upperArmGeo,
    forearmGeo,
    jointCapGeo,
    wristCapGeo,
    palmGeo,
    armTendonGeo,
    proxFingerGeo,
    midFingerGeo,
    distFingerGeo,
    clawTipGeo,
    knuckleCapGeo
  );

  const buildArm = (
    side: -1 | 1
  ): {
    arm: THREE.Group;
    foreArm: THREE.Group;
    hand: THREE.Group;
    fingersPivot: THREE.Group;
    fingerRoots: THREE.Group[];
  } => {
    const isLongRightArm = side === 1;
    const arm = new THREE.Group();
    arm.position.set(side * D.shoulderX, D.shoulderY - (isLongRightArm ? 0.048 : 0.006), D.shoulderZ);

    const upperArm = new THREE.Mesh(upperArmGeo, paleSkinMat);
    if (isLongRightArm) upperArm.scale.set(0.95, 1.04, 0.95);
    const armTendon = new THREE.Mesh(armTendonGeo, tendonMat);
    armTendon.position.set(side * 0.016, -0.04, 0.024);
    arm.add(upperArm, armTendon);

    const elbowY = isLongRightArm ? -D.humerusLength * 1.04 : -D.humerusLength;
    const elbowCap = new THREE.Mesh(jointCapGeo, paleSkinMat);
    elbowCap.position.set(0, elbowY, -0.004);
    elbowCap.scale.set(1.04, 1.08, 1.1);
    arm.add(elbowCap);

    // Knobby bony elbow spur on back of elbow
    const elbowBone = new THREE.Mesh(knuckleCapGeo, boneGrowthMat);
    elbowBone.position.set(side * 0.012, elbowY - 0.006, -0.036);
    elbowBone.scale.set(1.4, 1.6, 1.7);
    arm.add(elbowBone);

    const foreArm = new THREE.Group();
    foreArm.position.set(0, elbowY, 0);

    const foreArmMesh = new THREE.Mesh(forearmGeo, paleSkinMat);
    if (isLongRightArm) {
      // Right arm is noticeably longer & withered so black claws almost reach the floor
      foreArmMesh.scale.set(0.94, 1.12, 0.94);
    }
    foreArm.add(foreArmMesh);

    const distalY = isLongRightArm ? -D.forearmLength * 1.12 : -D.forearmLength;
    const wristCap = new THREE.Mesh(wristCapGeo, paleSkinMat);
    wristCap.position.set(0, distalY, 0);
    wristCap.scale.set(1.06, 0.9, 0.78);
    foreArm.add(wristCap);

    // Sculpted long bony 5-fingered grasping hand (anatomical rest: palm = -Z, dorsal = +Z, curl = +X)
    const hand = new THREE.Group();
    hand.position.set(0, distalY, -0.002);
    foreArm.add(hand);

    const palm = new THREE.Mesh(palmGeo, paleSkinMat);
    palm.position.set(0, -0.082, -0.004);
    palm.scale.set(0.76, 1.56, 0.34);
    hand.add(palm);

    const fingerSpecs = [
      { xBase: side * -0.03, spreadZ: side * -0.11, lenScale: 1.06, curlBias: 0.22 },
      { xBase: side * -0.009, spreadZ: side * -0.02, lenScale: 1.22, curlBias: 0.26 },
      { xBase: side * 0.012, spreadZ: side * 0.05, lenScale: 1.12, curlBias: 0.3 },
      { xBase: side * 0.03, spreadZ: side * 0.14, lenScale: 0.92, curlBias: 0.34 },
    ];

    const fingersPivot = new THREE.Group();
    fingersPivot.position.set(0, -0.152, -0.006);
    hand.add(fingersPivot);

    const fingerRoots: THREE.Group[] = [];
    for (const fs of fingerSpecs) {
      const fingerRoot = new THREE.Group();
      fingerRoot.position.set(fs.xBase, 0.004, -Math.abs(fs.xBase) * 0.12);
      fingerRoot.rotation.z = fs.spreadZ * 0.92;
      fingerRoot.rotation.x = fs.curlBias;
      fingerRoot.userData.baseCurlX = fs.curlBias;
      fingerRoots.push(fingerRoot);

      const mcp = new THREE.Mesh(knuckleCapGeo, paleSkinMat);
      fingerRoot.add(mcp);

      const proxLen = 0.098 * fs.lenScale;
      const prox = new THREE.Mesh(proxFingerGeo, paleSkinMat);
      prox.scale.set(1.0, fs.lenScale, 1.0);
      fingerRoot.add(prox);

      const midGroup = new THREE.Group();
      midGroup.position.set(0, -proxLen, 0);
      midGroup.rotation.x = 0.38 + fs.curlBias * 0.36;
      const pip = new THREE.Mesh(knuckleCapGeo, paleSkinMat);
      pip.scale.setScalar(0.86);
      const midSeg = new THREE.Mesh(midFingerGeo, paleSkinMat);
      midSeg.scale.set(0.95, fs.lenScale, 0.95);
      midGroup.add(pip, midSeg);
      fingerRoot.add(midGroup);

      const midLen = 0.082 * fs.lenScale;
      const distGroup = new THREE.Group();
      distGroup.position.set(0, -midLen, 0);
      distGroup.rotation.x = 0.42;
      const dip = new THREE.Mesh(knuckleCapGeo, paleSkinMat);
      dip.scale.setScalar(0.74);
      const distSeg = new THREE.Mesh(distFingerGeo, paleSkinMat);
      distSeg.scale.set(0.92, fs.lenScale, 0.92);

      // Sharp curved black hook claw at fingertip
      const claw = new THREE.Mesh(clawTipGeo, blackClawMat);
      claw.position.set(0, -0.07 * fs.lenScale, 0);
      distGroup.add(dip, distSeg, claw);
      midGroup.add(distGroup);

      fingersPivot.add(fingerRoot);
    }

    // Opposable long skeletal thumb + black claw on medial-palmar (-Z) side
    const thumbRoot = new THREE.Group();
    thumbRoot.position.set(side * -0.036, -0.058, -0.015);
    thumbRoot.rotation.set(0.28, side * -0.45, side * -0.58);
    const thumbBase = new THREE.Mesh(proxFingerGeo, paleSkinMat);
    thumbBase.scale.set(1.1, 0.78, 1.1);
    thumbRoot.add(thumbBase);

    const thumbDist = new THREE.Group();
    thumbDist.position.set(0, -0.076, 0);
    thumbDist.rotation.set(0.34, 0, side * 0.24);
    const thumbTip = new THREE.Mesh(distFingerGeo, paleSkinMat);
    thumbTip.scale.set(1.06, 0.94, 1.06);
    const thumbClaw = new THREE.Mesh(clawTipGeo, blackClawMat);
    thumbClaw.position.set(0, -0.066, 0);
    thumbDist.add(thumbTip, thumbClaw);
    thumbRoot.add(thumbDist);
    hand.add(thumbRoot);

    arm.add(foreArm);
    return { arm, foreArm, hand, fingersPivot, fingerRoots };
  };

  const leftArmBuilt = buildArm(-1);
  const rightArmBuilt = buildArm(1);
  torso.add(leftArmBuilt.arm, rightArmBuilt.arm);

  // =========================================================================
  // 5) CROOKED EMACIATED CORPSE LEGS, BOWED KNEES, SINEWS & CLAWED FEET
  // =========================================================================
  const thighGeo = createPaleLimbGeo(
    D.femurLength,
    [
      [0.066, -0.02],
      [0.058, 0.24],
      [0.048, 0.52],
      [0.044, 0.78],
      [0.048, 0.99],
    ],
    16
  );
  const calfGeo = createPaleLimbGeo(
    D.tibiaLength,
    [
      [0.048, -0.02],
      [0.05, 0.24],
      [0.039, 0.54],
      [0.029, 0.82],
      [0.032, 0.99],
    ],
    16
  );
  const injuredCalfGeo = createPaleLimbGeo(
    D.tibiaLength,
    [
      [0.049, -0.02],
      [0.042, 0.24],
      [0.034, 0.52],
      [0.028, 0.82],
      [0.031, 0.99],
    ],
    16
  );
  const kneeCapGeo = new THREE.SphereGeometry(0.05, 14, 12);
  const ankleCapGeo = new THREE.SphereGeometry(0.034, 12, 10);
  const footBodyGeo = new THREE.SphereGeometry(0.062, 12, 10);
  const toeGeo = createPaleLimbGeo(
    0.052,
    [
      [0.0088, 0.08],
      [0.0074, 0.55],
      [0.0046, 0.94],
    ],
    7
  );

  disposables.push(
    thighGeo,
    calfGeo,
    injuredCalfGeo,
    kneeCapGeo,
    ankleCapGeo,
    footBodyGeo,
    toeGeo
  );

  const buildLeg = (
    side: -1 | 1
  ): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } => {
    const isInjured = side === 1;
    const leg = new THREE.Group();
    leg.position.set(side * D.hipSocketX, D.hipSocketY, D.hipSocketZ);

    const thigh = new THREE.Mesh(thighGeo, paleSkinMat);
    thigh.position.set(side * 0.007, 0, 0);
    // Slight unnatural outward bow on both legs (stronger on crippled leg)
    thigh.rotation.z = side * (isInjured ? -0.048 : -0.026);
    leg.add(thigh);

    const kneeCap = new THREE.Mesh(kneeCapGeo, isInjured ? injuredPaleSkinMat : paleSkinMat);
    kneeCap.position.set(0, -D.femurLength, 0.008);
    kneeCap.scale.set(isInjured ? 1.06 : 0.98, 1.04, 1.04);
    leg.add(kneeCap);

    // Shin pivot at exact knee hinge (0, -D.femurLength, 0)
    const shin = new THREE.Group();
    shin.position.set(0, -D.femurLength, 0);

    const calf = new THREE.Mesh(
      isInjured ? injuredCalfGeo : calfGeo,
      isInjured ? injuredPaleSkinMat : paleSkinMat
    );
    calf.rotation.z = isInjured ? 0.055 : -0.022;
    calf.position.x = isInjured ? 0.01 : -0.004;

    if (isInjured) {
      // Rusted Soviet orthopedic steel splint strapped around the deformed bowed right shin
      const splintRodGeo = new THREE.CylinderGeometry(0.0075, 0.0075, D.tibiaLength * 0.82, 8);
      const splintBandGeo = new THREE.TorusGeometry(0.049, 0.0075, 6, 14);
      for (const sx of [-0.046, 0.052]) {
        const rod = new THREE.Mesh(splintRodGeo, rustedIronMat);
        rod.position.set(sx, -D.tibiaLength * 0.48, 0);
        shin.add(rod);
      }
      for (const sy of [-D.tibiaLength * 0.22, -D.tibiaLength * 0.74]) {
        const band = new THREE.Mesh(splintBandGeo, harnessStrapMat);
        band.position.set(0.004, sy, 0);
        band.rotation.x = Math.PI / 2;
        shin.add(band);
      }
      disposables.push(splintRodGeo, splintBandGeo);
    }
    shin.add(calf);

    const ankleCap = new THREE.Mesh(ankleCapGeo, isInjured ? injuredPaleSkinMat : paleSkinMat);
    ankleCap.position.set(0, -D.tibiaLength, 0);
    shin.add(ankleCap);

    // Grounded gaunt foot with crooked clawed toes
    const foot = new THREE.Group();
    foot.position.set(0, -D.tibiaLength, 0);
    shin.add(foot);

    const footMain = new THREE.Mesh(footBodyGeo, paleSkinMat);
    footMain.position.set(0, -D.ankleToSoleY + 0.032, 0.044);
    footMain.scale.set(0.68, 0.42, 2.05);
    foot.add(footMain);

    const toeSpecs = [
      { x: side * -0.028, len: 1.24, thick: 1.22, spread: side * 0.08 },
      { x: side * -0.012, len: 1.3, thick: 0.96, spread: side * 0.03 },
      { x: side * 0.004, len: 1.18, thick: 0.92, spread: side * -0.02 },
      { x: side * 0.019, len: 1.05, thick: 0.86, spread: side * -0.07 },
      { x: side * 0.032, len: 0.9, thick: 0.8, spread: side * -0.12 },
    ];
    for (const ts of toeSpecs) {
      const toe = new THREE.Mesh(toeGeo, paleSkinMat);
      toe.position.set(ts.x, -D.ankleToSoleY + 0.018, 0.145);
      toe.rotation.x = -Math.PI / 2 - 0.06;
      toe.rotation.y = ts.spread;
      toe.scale.set(ts.thick, ts.len, ts.thick);
      const tClaw = new THREE.Mesh(clawTipGeo, blackClawMat);
      tClaw.position.set(ts.x, -D.ankleToSoleY + 0.014, 0.145 + 0.052 * ts.len);
      tClaw.rotation.x = -Math.PI / 2 - 0.14;
      tClaw.scale.setScalar(0.66);
      foot.add(toe, tClaw);
    }

    leg.add(shin);
    return { leg, shin, foot };
  };

  const leftLegBuilt = buildLeg(-1);
  const rightLegBuilt = buildLeg(1);
  pelvisGroup.add(leftLegBuilt.leg, rightLegBuilt.leg);

  // =========================================================================
  // 6) PREMIUM AAA INDEPENDENT 3D PBR CLOTHING (EXACTLY 4 GARMENTS)
  //    1. Tattered dark-grey hood with folds, thickness & hanging ribbons
  //    2. Dirty multi-layer cloth bandages on forearms, elbows & neck
  //    3. Cracked old dark-brown/black leather straps on chest & waist with buckles
  //    4. 9 asymmetric tattered cloth strips hanging from waist (some down to knees)
  // =========================================================================
  const clothing = attachPremiumStalkerClothing(
    {
      pelvisGroup,
      torso,
      headGroup,
      leftArm: leftArmBuilt.arm,
      leftForeArm: leftArmBuilt.foreArm,
      rightArm: rightArmBuilt.arm,
      rightForeArm: rightArmBuilt.foreArm,
    },
    disposables
  );

  return {
    root,
    bodyPivot,
    pelvisGroup,
    torso,
    headGroup,
    jawGroup,
    faceAnchor,
    leftArm: leftArmBuilt.arm,
    rightArm: rightArmBuilt.arm,
    leftForeArm: leftArmBuilt.foreArm,
    rightForeArm: rightArmBuilt.foreArm,
    leftHand: leftArmBuilt.hand,
    rightHand: rightArmBuilt.hand,
    leftFingersPivot: leftArmBuilt.fingersPivot,
    rightFingersPivot: rightArmBuilt.fingersPivot,
    leftFingerRoots: leftArmBuilt.fingerRoots,
    rightFingerRoots: rightArmBuilt.fingerRoots,
    leftLeg: leftLegBuilt.leg,
    rightLeg: rightLegBuilt.leg,
    leftShin: leftLegBuilt.shin,
    rightShin: rightLegBuilt.shin,
    leftFoot: leftLegBuilt.foot,
    rightFoot: rightLegBuilt.foot,
    contactShadow,
    eyeGlowMaterial: eeriePinprickMat,
    clothing,
  };
}

function createConcreteCeilingTextures(
  maxAniso: number
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Precast ribbed Soviet concrete soffit slab base
  ctx.fillStyle = '#262b2e';
  ctx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  // Subtle concrete aggregate noise & damp lime seepage blotches
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5.5;
    const pick = i % 5;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(10, 12, 14, 0.18)'
        : pick === 1
          ? 'rgba(72, 78, 76, 0.11)'
          : pick === 2
            ? 'rgba(64, 46, 32, 0.1)' // rust seepage around rebar
            : 'rgba(18, 22, 24, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Precast recessed coffer panels (2x2 per tile)
  const panels = [
    [22, 22, 212, 212],
    [278, 22, 212, 212],
    [22, 278, 212, 212],
    [278, 278, 212, 212],
  ];
  for (const [px, py, pw, ph] of panels) {
    ctx.fillStyle = 'rgba(14, 17, 19, 0.42)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(78, 84, 86, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    ctx.strokeStyle = 'rgba(5, 6, 8, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);
  }

  // Heavy bolted concrete panel joints, formwork seams & damp rebar streaks
  ctx.strokeStyle = 'rgba(5, 7, 9, 0.82)';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Subtle Soviet precast board formwork grain lines & moisture halos
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 98, 96, 0.07)' : 'rgba(10, 12, 14, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Matching coffered bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#acacac';
  bCtx.fillRect(0, 0, size, size);
  for (const [px, py, pw, ph] of panels) {
    bCtx.fillStyle = '#4a4a4a';
    bCtx.fillRect(px, py, pw, ph);
    bCtx.strokeStyle = '#dadada';
    bCtx.lineWidth = 6;
    bCtx.strokeRect(px - 4, py - 4, pw + 8, ph + 8);
  }
  bCtx.strokeStyle = '#141414';
  bCtx.lineWidth = 7;
  bCtx.strokeRect(0, 0, size, size);
  bCtx.beginPath();
  bCtx.moveTo(size / 2, 0);
  bCtx.lineTo(size / 2, size);
  bCtx.moveTo(0, size / 2);
  bCtx.lineTo(size, size / 2);
  bCtx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAniso;
  return { map, bump };
}

/**
 * Procedural Soviet galvanized sheet-metal HVAC ventilation duct texture + bump map
 * with diagonal cross-break creases, riveted seam lines, soot & damp rust streaks.
 */
function createVentDuctTextures(
  maxAniso: number
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, '#5a6368');
  grad.addColorStop(0.45, '#4c5459');
  grad.addColorStop(0.75, '#424a4f');
  grad.addColorStop(1.0, '#363c40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 6617;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Galvanized zinc spangle patches & industrial grime
  for (let i = 0; i < 260; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 14;
    const h = 4 + rand() * 14;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(130, 142, 148, 0.08)'
        : i % 5 === 1
          ? 'rgba(84, 46, 24, 0.1)'
          : 'rgba(14, 17, 20, 0.1)';
    ctx.fillRect(x, y, w, h);
  }

  // Signature sheet-metal X cross-break stiffening creases
  ctx.strokeStyle = 'rgba(176, 188, 194, 0.22)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(size - 8, size - 8);
  ctx.moveTo(size - 8, 8);
  ctx.lineTo(8, size - 8);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(10, 12, 14, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(size - 6, size - 8);
  ctx.moveTo(size - 6, 8);
  ctx.lineTo(10, size - 8);
  ctx.stroke();

  // Panel lap seams & rivet rows along edges
  ctx.strokeStyle = 'rgba(12, 15, 18, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.strokeRect(2, size / 2 - 1, size - 4, 2);

  for (let r = 16; r < size; r += 28) {
    for (const edge of [10, size - 10]) {
      ctx.fillStyle = 'rgba(20, 22, 24, 0.7)';
      ctx.beginPath();
      ctx.arc(r, edge, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(165, 174, 178, 0.55)';
      ctx.beginPath();
      ctx.arc(r - 0.8, edge - 0.8, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Matching bump map for seams, rivets, and cross-break folds
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  bCtx.strokeStyle = '#bcbcbc';
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  bCtx.moveTo(8, 8);
  bCtx.lineTo(size - 8, size - 8);
  bCtx.moveTo(size - 8, 8);
  bCtx.lineTo(8, size - 8);
  bCtx.stroke();
  bCtx.strokeStyle = '#262626';
  bCtx.lineWidth = 5;
  bCtx.strokeRect(2, 2, size - 4, size - 4);
  bCtx.fillStyle = '#e0e0e0';
  for (let r = 16; r < size; r += 28) {
    for (const edge of [10, size - 10]) {
      bCtx.beginPath();
      bCtx.arc(r, edge, 3.0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAniso;
  return { map, bump };
}

export function buildBunkerScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  doors: readonly DoorEntity[],
  lockers: readonly LockerEntity[],
  fuses: readonly FuseEntity[],
  crates: readonly CrateEntity[],
  notes: readonly FieldNoteContent[],
  lamps: readonly LampDef[],
  keys: readonly KeyEntity[] = [],
  codeSafe?: CodeSafeEntity | null,
  ventKeycard?: KeycardEntity | null,
  pickups: readonly WorldPickupEntity[] = [],
  distractions: readonly DistractionDeviceEntity[] = [],
  ventGrates: readonly VentGrateEntity[] = []
): BunkerSceneAssets {
  const disposables: Array<{ dispose: () => void }> = [];
  const worldGroup = new THREE.Group();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const loader = new THREE.TextureLoader();

  const loadTiledColorMap = (url: string, repeatX: number, repeatY: number): THREE.Texture => {
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    disposables.push(tex);
    return tex;
  };

  const wallColorMap = loadTiledColorMap(TEX_CONCRETE_URL, 1, 1);
  const floorTileColorMap = loadTiledColorMap(TEX_FLOOR_URL, 1, 1);
  const steelColorMap = loadTiledColorMap(TEX_STEEL_URL, 1, 1);
  const ceilTextures = createConcreteCeilingTextures(maxAniso);
  const ventDuctTextures = createVentDuctTextures(maxAniso);

  const wallPbr = createArchitecturalPbrMaps('wall', maxAniso);
  const floorPbr = createArchitecturalPbrMaps('floor', maxAniso);
  const steelPbr = createArchitecturalPbrMaps('steel', maxAniso);
  disposables.push(
    wallPbr.normalMap,
    wallPbr.roughnessMap,
    floorPbr.normalMap,
    floorPbr.roughnessMap,
    steelPbr.normalMap,
    steelPbr.roughnessMap,
    ceilTextures.map,
    ceilTextures.bump,
    ventDuctTextures.map,
    ventDuctTextures.bump
  );

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xc8cecd,
    map: wallColorMap,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.05,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xaab2b0,
    map: floorTileColorMap,
    normalMap: floorPbr.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: floorPbr.roughnessMap,
    roughness: 0.90,
    metalness: 0.04,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xb0b8ba,
    map: ceilTextures.map,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6d5,
    map: steelColorMap,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.76,
    metalness: 0.72,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x1c2225,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.68,
    metalness: 0.82,
  });
  const pipeOxidizedMat = new THREE.MeshStandardMaterial({
    color: 0x4b392b,
    map: steelColorMap,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.78,
    metalness: 0.70,
  });
  const pipeConduitMat = new THREE.MeshStandardMaterial({
    color: 0x263236,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.36,
    metalness: 0.80,
  });
  const ductMetalMat = new THREE.MeshStandardMaterial({
    color: 0x7a848a,
    map: ventDuctTextures.map,
    bumpMap: ventDuctTextures.bump,
    bumpScale: 0.038,
    roughness: 0.40,
    metalness: 0.80,
  });
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0x263230,
    roughness: 0.34,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb68d40,
    roughness: 0.22,
    metalness: 0.88,
  });
  const padlockRedMat = new THREE.MeshStandardMaterial({
    color: 0xb8221e,
    emissive: 0x3b0806,
    emissiveIntensity: 0.55,
    roughness: 0.42,
    metalness: 0.35,
  });
  const puddleAlpha = createOrganicPuddleAlphaTexture();
  disposables.push(puddleAlpha);
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d11,
    roughness: 0.04,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
    alphaMap: puddleAlpha,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(
    wallMat,
    floorMat,
    ceilingMat,
    steelMat,
    darkIronMat,
    pipeOxidizedMat,
    pipeConduitMat,
    ductMetalMat,
    lampShadeMat,
    brassMat,
    padlockRedMat,
    puddleMat
  );

  // Collect tile coordinates once for the identical layout
  const floorPropMeshes: Array<{ object: THREE.Object3D; floor: number }> = [];
  const wallCoords: Array<{ gx: number; gz: number }> = [];
  const walkableCoords: Array<{ gx: number; gz: number }> = [];
  const floorOnlyCoords: Array<{ gx: number; gz: number }> = [];
  const ventCoords: Array<{ gx: number; gz: number }> = [];
  for (let gz = 0; gz < MAP_HEIGHT; gz++) {
    for (let gx = 0; gx < MAP_WIDTH; gx++) {
      const k = getTileKind(gx, gz);
      if (k === 'wall') wallCoords.push({ gx, gz });
      else if (k === 'vent') {
        ventCoords.push({ gx, gz });
        walkableCoords.push({ gx, gz });
      } else {
        walkableCoords.push({ gx, gz });
        if (k === 'floor') floorOnlyCoords.push({ gx, gz });
      }
    }
  }

  const dummy = new THREE.Object3D();

  // 1. Batched 3-Floor Instanced Floor Slabs & Coffered Concrete Ceiling Slabs (exact cutouts for stairwells!)
  const floorTileMatrices: THREE.Matrix4[] = [];
  const ceilTileMatrices: THREE.Matrix4[] = [];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const c of walkableCoords) {
      const p = gridToWorld(c.gx, c.gz);
      if (!isFloorOpening(c.gx, c.gz, floor)) {
        dummy.position.set(p.x, yBase - 0.04, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floorTileMatrices.push(dummy.matrix.clone());
      }
      if (!isCeilingOpening(c.gx, c.gz, floor)) {
        dummy.position.set(p.x, yBase + WALL_HEIGHT + SLAB_THICKNESS * 0.42, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ceilTileMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const floorTileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.08, TILE_SIZE);
  const floorSlabInst = new THREE.InstancedMesh(floorTileGeo, floorMat, floorTileMatrices.length);
  floorSlabInst.receiveShadow = !isSoftwareGl;
  floorTileMatrices.forEach((m, i) => floorSlabInst.setMatrixAt(i, m));
  floorSlabInst.computeBoundingSphere();

  const ceilTileGeo = new THREE.BoxGeometry(TILE_SIZE, SLAB_THICKNESS * 0.84, TILE_SIZE);
  const ceilSlabInst = new THREE.InstancedMesh(ceilTileGeo, ceilingMat, ceilTileMatrices.length);
  ceilTileMatrices.forEach((m, i) => ceilSlabInst.setMatrixAt(i, m));
  ceilSlabInst.computeBoundingSphere();
  worldGroup.add(floorSlabInst, ceilSlabInst);
  disposables.push(floorTileGeo, ceilTileGeo);

  // 2. Batched 3-Floor Reinforced Walls & Steel Baseboards
  const totalWalls = wallCoords.length * FLOOR_COUNT;
  const wallGeo = new THREE.BoxGeometry(TILE_SIZE, FLOOR_HEIGHT, TILE_SIZE);
  const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, totalWalls);
  wallInst.castShadow = !isSoftwareGl;
  wallInst.receiveShadow = !isSoftwareGl;

  const trimGeo = new THREE.BoxGeometry(TILE_SIZE + 0.08, 0.24, TILE_SIZE + 0.08);
  const trimInst = new THREE.InstancedMesh(trimGeo, darkIronMat, totalWalls);

  let wIdx = 0;
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const c of wallCoords) {
      const p = gridToWorld(c.gx, c.gz);
      dummy.position.set(p.x, yBase + FLOOR_HEIGHT / 2, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(wIdx, dummy.matrix);

      dummy.position.set(p.x, yBase + 0.12, p.z);
      dummy.updateMatrix();
      trimInst.setMatrixAt(wIdx, dummy.matrix);
      wIdx++;
    }
  }
  wallInst.computeBoundingSphere();
  trimInst.computeBoundingSphere();
  worldGroup.add(wallInst, trimInst);
  disposables.push(wallGeo, trimGeo);

  // 3. Upgraded Realistic & Optimized Instanced Ceiling I-Beams, Twin Pipes, Flanged Couplings, Hangers & Cable Trays
  const beamWebMatrices: THREE.Matrix4[] = [];
  const beamFlangeMatrices: THREE.Matrix4[] = [];
  const mainPipeMatrices: THREE.Matrix4[] = [];
  const subPipeMatrices: THREE.Matrix4[] = [];
  const collarMatrices: THREE.Matrix4[] = [];
  const hangerMatrices: THREE.Matrix4[] = [];
  const trayMatrices: THREE.Matrix4[] = [];
  const cofferRibMatrices: THREE.Matrix4[] = [];
  const gussetMatrices: THREE.Matrix4[] = [];
  const valveWheelMatrices: THREE.Matrix4[] = [];
  const junctionBoxMatrices: THREE.Matrix4[] = [];

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const c of floorOnlyCoords) {
      if (isCeilingOpening(c.gx, c.gz, floor)) continue;
      const p = gridToWorld(c.gx, c.gz);

      // Align primary ceiling girders cleanly wall-to-wall across each corridor & consistently across open halls!
      const openEW =
        getTileKind(c.gx - 1, c.gz) !== 'wall' || getTileKind(c.gx + 1, c.gz) !== 'wall';
      const openNS =
        getTileKind(c.gx, c.gz - 1) !== 'wall' || getTileKind(c.gx, c.gz + 1) !== 'wall';
      const corridorRunsEW = openEW && !openNS ? true : !openEW && openNS ? false : true;
      // Structural steel I-beam runs perpendicular to corridor axis so it visibly bears on concrete walls
      const beamRotY = corridorRunsEW ? Math.PI / 2 : 0;

      // Primary Flanged Steel I-Beam Girder (vertical web + heavy bottom flange)
      dummy.position.set(p.x, yBase + WALL_HEIGHT - 0.14, p.z);
      dummy.rotation.set(0, beamRotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beamWebMatrices.push(dummy.matrix.clone());

      dummy.position.set(p.x, yBase + WALL_HEIGHT - 0.255, p.z);
      dummy.updateMatrix();
      beamFlangeMatrices.push(dummy.matrix.clone());

      // Concrete transverse coffer rib perpendicular to I-beam creating recessed Soviet bunker soffit bays
      dummy.position.set(p.x, yBase + WALL_HEIGHT - 0.08, p.z);
      dummy.rotation.set(0, beamRotY + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cofferRibMatrices.push(dummy.matrix.clone());

      // Bolted steel splice/gusset plates at beam-wall bearing ends
      for (const endSign of [-1, 1]) {
        const gxOff = beamRotY === 0 ? endSign * (TILE_SIZE * 0.44) : 0;
        const gzOff = beamRotY === 0 ? 0 : endSign * (TILE_SIZE * 0.44);
        dummy.position.set(p.x + gxOff, yBase + WALL_HEIGHT - 0.19, p.z + gzOff);
        dummy.rotation.set(0, beamRotY, 0);
        dummy.updateMatrix();
        gussetMatrices.push(dummy.matrix.clone());
      }

      // Twin parallel industrial utility pipes running CONTINUOUSLY along the corridor axis
      const pipeRunsEW = corridorRunsEW;
      const pipeRotX = pipeRunsEW ? 0 : Math.PI / 2;
      const pipeRotZ = pipeRunsEW ? Math.PI / 2 : 0;

      // Main heavy oxidized steam/coolant pipe
      const ox1 = pipeRunsEW ? 0 : 0.98;
      const oz1 = pipeRunsEW ? 0.98 : 0;
      dummy.position.set(p.x + ox1, yBase + WALL_HEIGHT - 0.31, p.z + oz1);
      dummy.rotation.set(pipeRotX, 0, pipeRotZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mainPipeMatrices.push(dummy.matrix.clone());

      // Secondary parallel smaller dark-steel electrical conduit pipe
      const ox2 = pipeRunsEW ? 0 : 1.2;
      const oz2 = pipeRunsEW ? 1.2 : 0;
      dummy.position.set(p.x + ox2, yBase + WALL_HEIGHT - 0.24, p.z + oz2);
      dummy.updateMatrix();
      subPipeMatrices.push(dummy.matrix.clone());

      // Bolted flange coupling collar at tile joints
      dummy.position.set(p.x + ox1, yBase + WALL_HEIGHT - 0.31, p.z + oz1);
      dummy.updateMatrix();
      collarMatrices.push(dummy.matrix.clone());

      // Anchored ceiling hanger bracket strapping both pipes to the concrete slab
      dummy.position.set(p.x + (ox1 + ox2) * 0.5, yBase + WALL_HEIGHT - 0.16, p.z + (oz1 + oz2) * 0.5);
      dummy.rotation.set(0, pipeRunsEW ? Math.PI / 2 : 0, 0);
      dummy.updateMatrix();
      hangerMatrices.push(dummy.matrix.clone());

      // Periodic Soviet cast-iron overhead valve handwheel seated flush against the steam pipe collar
      if ((c.gx * 5 + c.gz * 3 + floor) % 7 === 0) {
        dummy.position.set(p.x + ox1, yBase + WALL_HEIGHT - 0.405, p.z + oz1);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        valveWheelMatrices.push(dummy.matrix.clone());
      }

      // Opposite-side continuous overhead steel cable tray + periodic junction box
      if (!openEW || !openNS || c.gz % 2 === 0) {
        const tx = p.x - (pipeRunsEW ? 0 : 1.08);
        const tz = p.z - (pipeRunsEW ? 1.08 : 0);
        dummy.position.set(tx, yBase + WALL_HEIGHT - 0.22, tz);
        dummy.rotation.set(0, pipeRunsEW ? Math.PI / 2 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trayMatrices.push(dummy.matrix.clone());

        if ((c.gx + c.gz * 2) % 4 === 0) {
          dummy.position.set(tx, yBase + WALL_HEIGHT - 0.12, tz);
          dummy.updateMatrix();
          junctionBoxMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }

  const beamWebGeo = new THREE.BoxGeometry(TILE_SIZE, 0.24, 0.085);
  const beamFlangeGeo = new THREE.BoxGeometry(TILE_SIZE, 0.048, 0.27);
  const cofferRibGeo = new THREE.BoxGeometry(TILE_SIZE, 0.15, 0.22);
  const gussetGeo = new THREE.BoxGeometry(0.24, 0.28, 0.28);
  const mainPipeGeo = new THREE.CylinderGeometry(0.076, 0.076, TILE_SIZE, 8);
  const subPipeGeo = new THREE.CylinderGeometry(0.042, 0.042, TILE_SIZE, 7);
  const collarGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.11, 8);
  const hangerGeo = new THREE.BoxGeometry(0.42, 0.3, 0.06);
  const trayGeo = new THREE.BoxGeometry(0.28, 0.055, TILE_SIZE);
  const valveWheelGeo = new THREE.TorusGeometry(0.12, 0.02, 6, 12);
  const junctionBoxGeo = new THREE.BoxGeometry(0.26, 0.14, 0.22);

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[]
  ): THREE.InstancedMesh => {
    const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.count = mats.length;
    inst.computeBoundingSphere();
    return inst;
  };

  worldGroup.add(
    makeInst(beamWebGeo, darkIronMat, beamWebMatrices),
    makeInst(beamFlangeGeo, darkIronMat, beamFlangeMatrices),
    makeInst(cofferRibGeo, ceilingMat, cofferRibMatrices),
    makeInst(gussetGeo, pipeConduitMat, gussetMatrices),
    makeInst(mainPipeGeo, pipeOxidizedMat, mainPipeMatrices),
    makeInst(subPipeGeo, pipeConduitMat, subPipeMatrices),
    makeInst(collarGeo, darkIronMat, collarMatrices),
    makeInst(hangerGeo, darkIronMat, hangerMatrices),
    makeInst(trayGeo, pipeConduitMat, trayMatrices),
    makeInst(valveWheelGeo, padlockRedMat, valveWheelMatrices),
    makeInst(junctionBoxGeo, darkIronMat, junctionBoxMatrices)
  );
  disposables.push(
    beamWebGeo,
    beamFlangeGeo,
    cofferRibGeo,
    gussetGeo,
    mainPipeGeo,
    subPipeGeo,
    collarGeo,
    hangerGeo,
    trayGeo,
    valveWheelGeo,
    junctionBoxGeo
  );

  // 4. Optimized & Realistic Batched InstancedMesh Ventilation Duct Tunnels ('V' tiles across all 3 floors)
  // Replaces ~200 individual per-vent meshes with 8 batched InstancedMesh draw calls while adding realistic
  // bolted HVAC flange seam rings, internal metal floor grating, steel lintel trim, and ajar intake louver grates!
  const ventTopWallMatrices: THREE.Matrix4[] = [];
  const ventDuctTopMatrices: THREE.Matrix4[] = [];
  const ventSideWallMatrices: THREE.Matrix4[] = [];
  const ventFlangeRingHMatrices: THREE.Matrix4[] = [];
  const ventFlangeRingVMatrices: THREE.Matrix4[] = [];
  const ventFloorGrateMatrices: THREE.Matrix4[] = [];
  const ventAjarGrateMatrices: THREE.Matrix4[] = [];

  const innerSpan = TILE_SIZE - 1.16; // crawlable duct width (~2.44m)
  const qRot = new THREE.Quaternion();
  const basePos = new THREE.Vector3();
  const localPos = new THREE.Vector3();
  const localQuat = new THREE.Quaternion();
  const localEuler = new THREE.Euler();
  const localScale = new THREE.Vector3(1, 1, 1);

  const pushVentLocal = (
    target: THREE.Matrix4[],
    centerX: number,
    centerY: number,
    centerZ: number,
    ventYaw: number,
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    qRot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ventYaw);
    localPos.set(lx, ly, lz).applyQuaternion(qRot);
    basePos.set(centerX + localPos.x, centerY + localPos.y, centerZ + localPos.z);
    localEuler.set(rx, ry, rz);
    localQuat.setFromEuler(localEuler);
    qRot.multiply(localQuat);
    const m = new THREE.Matrix4().compose(basePos, qRot, localScale);
    target.push(m);
  };

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const vc of ventCoords) {
      const p = gridToWorld(vc.gx, vc.gz);
      const wallLeft = getTileKind(vc.gx - 1, vc.gz) === 'wall';
      const wallRight = getTileKind(vc.gx + 1, vc.gz) === 'wall';
      const isNS = wallLeft && wallRight;
      const ventYaw = isNS ? 0 : Math.PI / 2;

      // Solid concrete bulkhead above the 1.38m low vent shaft
      pushVentLocal(
        ventTopWallMatrices,
        p.x,
        yBase,
        p.z,
        ventYaw,
        0,
        VENT_CLEARANCE_HEIGHT + (WALL_HEIGHT - VENT_CLEARANCE_HEIGHT) / 2,
        0
      );

      // Corrugated/creased galvanized sheet-metal duct roof & bottom pan
      pushVentLocal(ventDuctTopMatrices, p.x, yBase, p.z, ventYaw, 0, VENT_CLEARANCE_HEIGHT - 0.03, 0);
      pushVentLocal(ventDuctTopMatrices, p.x, yBase, p.z, ventYaw, 0, 0.025, 0);

      // Left & right thick concrete-backed galvanized side cheeks
      pushVentLocal(
        ventSideWallMatrices,
        p.x,
        yBase,
        p.z,
        ventYaw,
        -TILE_SIZE / 2 + 0.29,
        VENT_CLEARANCE_HEIGHT / 2,
        0
      );
      pushVentLocal(
        ventSideWallMatrices,
        p.x,
        yBase,
        p.z,
        ventYaw,
        TILE_SIZE / 2 - 0.29,
        VENT_CLEARANCE_HEIGHT / 2,
        0
      );

      // 3 bolted steel HVAC flange seam rings along each duct tile (mouth + center + rear)
      for (const fz of [-TILE_SIZE * 0.47, 0, TILE_SIZE * 0.47]) {
        // Upper & lower flange bars
        pushVentLocal(
          ventFlangeRingHMatrices,
          p.x,
          yBase,
          p.z,
          ventYaw,
          0,
          VENT_CLEARANCE_HEIGHT - 0.045,
          fz
        );
        pushVentLocal(ventFlangeRingHMatrices, p.x, yBase, p.z, ventYaw, 0, 0.055, fz);
        // Left & right vertical flange posts
        pushVentLocal(
          ventFlangeRingVMatrices,
          p.x,
          yBase,
          p.z,
          ventYaw,
          -innerSpan * 0.49,
          VENT_CLEARANCE_HEIGHT * 0.5,
          fz
        );
        pushVentLocal(
          ventFlangeRingVMatrices,
          p.x,
          yBase,
          p.z,
          ventYaw,
          innerSpan * 0.49,
          VENT_CLEARANCE_HEIGHT * 0.5,
          fz
        );
      }

      // Internal slatted steel floor crawlway grate ribs
      for (let r = -3; r <= 3; r++) {
        pushVentLocal(ventFloorGrateMatrices, p.x, yBase, p.z, ventYaw, 0, 0.052, r * 0.46);
      }

      // Check both duct mouths: if opening directly into a room (not another vent), add a bent ajar louver intake grate
      // (skip tiles covered by removable Ventilation Grate slots so panels never overlap)
      const isGrateSlot = VENT_GRATE_LINKS.some((v) => v.gx === vc.gx && v.gz === vc.gz);
      const fwdNeighbor = isNS
        ? getTileKind(vc.gx, vc.gz + 1)
        : getTileKind(vc.gx + 1, vc.gz);
      const backNeighbor = isNS
        ? getTileKind(vc.gx, vc.gz - 1)
        : getTileKind(vc.gx - 1, vc.gz);

      if (!isGrateSlot && fwdNeighbor !== 'vent' && fwdNeighbor !== 'wall') {
        // Forced-open / bent vent grate folded up & slightly askew at entrance top lintel
        pushVentLocal(
          ventAjarGrateMatrices,
          p.x,
          yBase,
          p.z,
          ventYaw,
          0,
          VENT_CLEARANCE_HEIGHT + 0.14,
          TILE_SIZE * 0.49,
          -0.38,
          0,
          0.04
        );
      }
      if (!isGrateSlot && backNeighbor !== 'vent' && backNeighbor !== 'wall') {
        pushVentLocal(
          ventAjarGrateMatrices,
          p.x,
          yBase,
          p.z,
          ventYaw,
          0,
          VENT_CLEARANCE_HEIGHT + 0.14,
          -TILE_SIZE * 0.49,
          0.38,
          0,
          -0.04
        );
      }
    }
  }

  const ventTopWallGeo = new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT - VENT_CLEARANCE_HEIGHT, TILE_SIZE);
  const ventDuctTopGeo = new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.06, TILE_SIZE);
  const ventSideWallGeo = new THREE.BoxGeometry(0.58, VENT_CLEARANCE_HEIGHT, TILE_SIZE);
  const ventFlangeHGeo = new THREE.BoxGeometry(innerSpan + 0.14, 0.085, 0.11);
  const ventFlangeVGeo = new THREE.BoxGeometry(0.085, VENT_CLEARANCE_HEIGHT - 0.04, 0.11);
  const ventFloorGrateGeo = new THREE.BoxGeometry(innerSpan - 0.12, 0.024, 0.065);
  const ventAjarGrateGeo = new THREE.BoxGeometry(innerSpan * 0.84, 0.24, 0.035);

  worldGroup.add(
    makeInst(ventTopWallGeo, wallMat, ventTopWallMatrices),
    makeInst(ventDuctTopGeo, ductMetalMat, ventDuctTopMatrices),
    makeInst(ventSideWallGeo, ductMetalMat, ventSideWallMatrices),
    makeInst(ventFlangeHGeo, darkIronMat, ventFlangeRingHMatrices),
    makeInst(ventFlangeVGeo, darkIronMat, ventFlangeRingVMatrices),
    makeInst(ventFloorGrateGeo, pipeConduitMat, ventFloorGrateMatrices),
    makeInst(ventAjarGrateGeo, darkIronMat, ventAjarGrateMatrices)
  );
  disposables.push(
    ventTopWallGeo,
    ventDuctTopGeo,
    ventSideWallGeo,
    ventFlangeHGeo,
    ventFlangeVGeo,
    ventFloorGrateGeo,
    ventAjarGrateGeo
  );

  // 4B. Pre-allocated Removable Steel Ventilation Grate Rigs for Key-Locked Room Ducts (all 3 floors)
  const ventGrateRigs = new Map<string, VentGrateRig>();
  const grateFrameTopGeo = new THREE.BoxGeometry(innerSpan + 0.04, 0.075, 0.08);
  const grateFrameSideGeo = new THREE.BoxGeometry(0.075, VENT_CLEARANCE_HEIGHT - 0.06, 0.08);
  const gratePanelRimHGeo = new THREE.BoxGeometry(innerSpan - 0.08, 0.055, 0.042);
  const gratePanelRimVGeo = new THREE.BoxGeometry(0.055, VENT_CLEARANCE_HEIGHT - 0.14, 0.042);
  const grateVertBarGeo = new THREE.CylinderGeometry(0.016, 0.016, VENT_CLEARANCE_HEIGHT - 0.18, 6);
  const grateHorizBarGeo = new THREE.BoxGeometry(innerSpan - 0.14, 0.028, 0.024);
  const grateBoltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.055, 6);
  disposables.push(
    grateFrameTopGeo,
    grateFrameSideGeo,
    gratePanelRimHGeo,
    gratePanelRimVGeo,
    grateVertBarGeo,
    grateHorizBarGeo,
    grateBoltGeo
  );

  const grateMap = new Map(ventGrates.map((g) => [g.id, g]));
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const spec of VENT_GRATE_LINKS) {
      const id = `grate_f${floor}_${spec.gx}_${spec.gz}`;
      const entity = grateMap.get(id);
      const wp = gridToWorld(spec.gx, spec.gz);
      const mouthZ = spec.gz === 3 ? TILE_SIZE * 0.44 : spec.gz === 11 ? -TILE_SIZE * 0.44 : 0;
      const dropDir = spec.gz === 11 ? -1 : 1;

      const gGroup = new THREE.Group();
      gGroup.position.set(wp.x, yBase, wp.z);
      gGroup.rotation.y = spec.axis === 'ns' ? 0 : Math.PI / 2;
      gGroup.visible = Boolean(entity);

      // Fixed outer steel mounting collar anchored at mouthZ
      const fTop = new THREE.Mesh(grateFrameTopGeo, darkIronMat);
      fTop.position.set(0, VENT_CLEARANCE_HEIGHT - 0.06, mouthZ);
      const fBot = new THREE.Mesh(grateFrameTopGeo, darkIronMat);
      fBot.position.set(0, 0.06, mouthZ);
      const fLeft = new THREE.Mesh(grateFrameSideGeo, darkIronMat);
      fLeft.position.set(-innerSpan * 0.5 + 0.01, VENT_CLEARANCE_HEIGHT * 0.5, mouthZ);
      const fRight = new THREE.Mesh(grateFrameSideGeo, darkIronMat);
      fRight.position.set(innerSpan * 0.5 - 0.01, VENT_CLEARANCE_HEIGHT * 0.5, mouthZ);
      gGroup.add(fTop, fBot, fLeft, fRight);

      // Removable steel grille panel centered at panelGroup origin (y = VENT_CLEARANCE_HEIGHT * 0.5, z = mouthZ)
      const panelGroup = new THREE.Group();
      panelGroup.position.set(0, VENT_CLEARANCE_HEIGHT * 0.5, mouthZ);

      const halfH = (VENT_CLEARANCE_HEIGHT - 0.18) * 0.5;
      const halfW = (innerSpan - 0.14) * 0.5;
      const pTop = new THREE.Mesh(gratePanelRimHGeo, steelMat);
      pTop.position.set(0, halfH, 0);
      const pBot = new THREE.Mesh(gratePanelRimHGeo, steelMat);
      pBot.position.set(0, -halfH, 0);
      const pLeft = new THREE.Mesh(gratePanelRimVGeo, steelMat);
      pLeft.position.set(-halfW, 0, 0);
      const pRight = new THREE.Mesh(gratePanelRimVGeo, steelMat);
      pRight.position.set(halfW, 0, 0);
      panelGroup.add(pTop, pBot, pLeft, pRight);

      for (let b = -4; b <= 4; b++) {
        const bar = new THREE.Mesh(grateVertBarGeo, darkIronMat);
        bar.position.set((b / 4.5) * halfW, 0, 0);
        panelGroup.add(bar);
      }
      for (const hy of [-0.26, 0, 0.26]) {
        const hBar = new THREE.Mesh(grateHorizBarGeo, darkIronMat);
        hBar.position.set(0, hy, 0);
        panelGroup.add(hBar);
      }
      for (const bx of [-halfW + 0.04, halfW - 0.04]) {
        for (const by of [-halfH + 0.04, halfH - 0.04]) {
          const bolt = new THREE.Mesh(grateBoltGeo, brassMat);
          bolt.rotation.x = Math.PI / 2;
          bolt.position.set(bx, by, 0);
          panelGroup.add(bolt);
        }
      }

      if (entity && entity.removeProgress > 0.01) {
        const rp = Math.min(1, entity.removeProgress);
        panelGroup.position.set(0, THREE.MathUtils.lerp(VENT_CLEARANCE_HEIGHT * 0.5, 0.055, rp), mouthZ + dropDir * rp * 0.68);
        panelGroup.rotation.set(dropDir * -Math.PI * 0.47 * rp, 0, 0.06 * rp);
      }

      gGroup.add(panelGroup);
      worldGroup.add(gGroup);
      ventGrateRigs.set(id, {
        id,
        group: gGroup,
        panelGroup,
        floor,
        gx: spec.gx,
        gz: spec.gz,
        mouthZ,
        dropDir,
      });
    }
  }

  // 5. Four Open Industrial Steel-and-Concrete Stairwells (Connecting Floors 0<->1 and 1<->2!)
  const stepCount = 16;
  const stairRun = 2 * TILE_SIZE; // 7.2m
  const stairRise = FLOOR_HEIGHT; // 3.8m
  const stairHypot = Math.hypot(stairRun, stairRise);
  const stairPitch = Math.atan2(stairRise, stairRun);

  const treadGeo = new THREE.BoxGeometry(TILE_SIZE - 0.36, 0.09, stairRun / stepCount + 0.05);
  const stringerGeo = new THREE.BoxGeometry(0.14, 0.34, stairHypot);
  const railGeo = new THREE.CylinderGeometry(0.032, 0.032, stairHypot, 8);
  const postGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.02, 8);
  const underBulkheadSouthGeo = new THREE.BoxGeometry(TILE_SIZE - 0.24, stairRise * 0.5, 0.12);
  const underBulkheadNorthGeo = new THREE.BoxGeometry(TILE_SIZE - 0.24, stairRise - 0.16, 0.12);
  const underSidePanelGeo = new THREE.BoxGeometry(0.1, stairRise * 0.5, stairRun * 0.5);
  const underSoffitGeo = new THREE.BoxGeometry(TILE_SIZE - 0.28, 0.1, stairHypot * 0.52);
  disposables.push(
    treadGeo,
    stringerGeo,
    railGeo,
    postGeo,
    underBulkheadSouthGeo,
    underBulkheadNorthGeo,
    underSidePanelGeo,
    underSoffitGeo
  );

  for (const st of STAIRWELLS) {
    const sGroup = new THREE.Group();
    const xCenter = st.gx * TILE_SIZE;
    const zBottom = (st.rampStartGz + 0.5) * TILE_SIZE;
    const zTop = (st.rampEndGz - 0.5) * TILE_SIZE;
    const yBottom = getFloorBaseY(st.bottomFloor);
    const zMid = (zBottom + zTop) / 2;
    const yMid = yBottom + stairRise / 2;

    // 16 heavy ribbed anti-slip steel steps ascending going North (-Z)
    for (let i = 0; i < stepCount; i++) {
      const t = (i + 0.5) / stepCount;
      const tread = new THREE.Mesh(treadGeo, steelMat);
      tread.position.set(xCenter, yBottom + t * stairRise - 0.045, zBottom - t * stairRun);
      sGroup.add(tread);
    }

    // Solid steel enclosure beneath the upper half of each flight (matches getUnderStairBlockerBoxes 1:1)
    const underSouthWall = new THREE.Mesh(underBulkheadSouthGeo, darkIronMat);
    underSouthWall.position.set(xCenter, yBottom + stairRise * 0.25, zMid);
    sGroup.add(underSouthWall);

    const underNorthWall = new THREE.Mesh(underBulkheadNorthGeo, darkIronMat);
    underNorthWall.position.set(xCenter, yBottom + (stairRise - 0.16) * 0.5, zTop + 0.06);
    sGroup.add(underNorthWall);

    const underSoffit = new THREE.Mesh(underSoffitGeo, steelMat);
    underSoffit.position.set(xCenter, yBottom + stairRise * 0.72, (zTop + zMid) * 0.5);
    underSoffit.rotation.x = stairPitch;
    sGroup.add(underSoffit);

    // Left & right sloped heavy steel I-beam stringers + tubular handrails + vertical stanchion posts
    const halfW = (TILE_SIZE - 0.32) / 2;
    for (const side of [-1, 1]) {
      const sx = xCenter + side * halfW;
      const underSide = new THREE.Mesh(underSidePanelGeo, darkIronMat);
      underSide.position.set(sx, yBottom + stairRise * 0.25, (zTop + zMid) * 0.5);
      sGroup.add(underSide);

      const stringer = new THREE.Mesh(stringerGeo, darkIronMat);
      stringer.position.set(sx, yMid - 0.12, zMid);
      stringer.rotation.x = stairPitch;
      sGroup.add(stringer);

      const rail = new THREE.Mesh(railGeo, pipeOxidizedMat);
      rail.position.set(sx, yMid + 0.96, zMid);
      rail.rotation.x = Math.PI / 2 + stairPitch;
      sGroup.add(rail);

      for (let pIdx = 0; pIdx <= 4; pIdx++) {
        const pt = pIdx / 4;
        const post = new THREE.Mesh(postGeo, darkIronMat);
        post.position.set(sx, yBottom + pt * stairRise + 0.48, zBottom - pt * stairRun);
        sGroup.add(post);
      }
    }

    worldGroup.add(sGroup);
  }

  // 6. Organic Reflective Floor Puddles (accurate 17x15 bunker coordinates across all 3 floors)
  const puddleSpots = [
    { gx: 8, gz: 7, r: 1.25, rot: 0.4 },
    { gx: 13, gz: 12, r: 1.75, rot: 1.1 },
    { gx: 14, gz: 13, r: 1.55, rot: 2.4 },
    { gx: 4, gz: 4, r: 1.35, rot: 2.1 },
    { gx: 12, gz: 4, r: 1.4, rot: 0.7 },
    { gx: 3, gz: 12, r: 1.3, rot: 1.8 },
    { gx: 11, gz: 10, r: 1.35, rot: 0.3 },
    { gx: 6, gz: 2, r: 1.2, rot: 1.5 },
  ];
  const puddleGeo = new THREE.PlaneGeometry(2, 2);
  disposables.push(puddleGeo);
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const ps of puddleSpots) {
      const p = gridToWorld(ps.gx, ps.gz);
      const mesh = new THREE.Mesh(puddleGeo, puddleMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = ps.rot + floor * 0.7;
      mesh.position.set(p.x + 0.18, yBase + 0.004, p.z - 0.14);
      mesh.scale.set(ps.r, ps.r * 0.82, 1);
      worldGroup.add(mesh);
      floorPropMeshes.push({ object: mesh, floor });
    }
  }

  // 7. Stenciled Soviet Corridor Wall Signs (accurate 17x15 wall placements with Floor badges)
  const signSpecs = [
    { gx: 8, gz: 5, face: 'S', title: 'ЩИТОК ПИТАНИЯ', sub: 'КОРПУС-4 · 380В', accent: '#D4A43E', floor0Only: true },
    { gx: 9, gz: 5, face: 'S', title: 'ВИДЕОАРХИВ', sub: 'ВМ-12 · КАССЕТЫ', accent: '#6FB899', floor0Only: true },
    { gx: 8, gz: 14, face: 'N', title: 'ШЛЮЗ ВЫХОДА', sub: '2 КАРТЫ + ТОК', accent: '#C92A2A', floor0Only: true },
    { gx: 4, gz: 3, face: 'S', title: 'АРХИВ', sub: 'СЕКТОР А-1', accent: '#8FA998', floor0Only: false },
    { gx: 12, gz: 3, face: 'S', title: 'РЕАКТОРНАЯ', sub: 'СЕКТОР Р-3', accent: '#D4A43E', floor0Only: false },
    { gx: 3, gz: 11, face: 'N', title: 'МЕДОТСЕК', sub: 'ИЗОЛЯТОР М-2', accent: '#B8D0BC', floor0Only: false },
    { gx: 13, gz: 11, face: 'N', title: 'КОЛЛЕКТОР', sub: 'ДРЕНАЖ К-4', accent: '#7D9AA6', floor0Only: false },
    { gx: 8, gz: 11, face: 'N', title: 'КАРАНТИН', sub: 'СЕКТОР Ш-1', accent: '#C97B59', floor0Only: false },
  ];
  const signGeo = new THREE.PlaneGeometry(1.48, 0.54);
  disposables.push(signGeo);
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const s of signSpecs) {
      if (s.floor0Only && floor !== 0) continue;
      const subText = s.floor0Only ? s.sub : `${s.sub} · ЭТАЖ ${floor + 1}`;
      const tex = createStencilSignTexture(s.title, subText, s.accent);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.62,
        metalness: 0.15,
      });
      disposables.push(tex, mat);
      const mesh = new THREE.Mesh(signGeo, mat);
      const p = gridToWorld(s.gx, s.gz);
      const offset = TILE_SIZE * 0.5 + 0.028;
      if (s.face === 'S') {
        mesh.position.set(p.x, yBase + 2.78, p.z + offset);
        mesh.rotation.y = 0;
      } else {
        mesh.position.set(p.x, yBase + 2.78, p.z - offset);
        mesh.rotation.y = Math.PI;
      }
      worldGroup.add(mesh);
      floorPropMeshes.push({ object: mesh, floor });
    }
  }

  // 7B. Open Reinforced Concrete & Steel Archways ('A' tiles — architectural variety without doors!)
  const archways = getArchways();
  const archPilasterGeo = new THREE.BoxGeometry(0.42, WALL_HEIGHT, 0.62);
  const archPlinthGeo = new THREE.BoxGeometry(0.48, 0.34, 0.7);
  const archCorbelGeo = new THREE.BoxGeometry(0.36, 0.42, 0.58);
  const archLintelGeo = new THREE.BoxGeometry(TILE_SIZE, 0.56, 0.64);
  const archBeamFlangeGeo = new THREE.BoxGeometry(TILE_SIZE - 0.18, 0.08, 0.72);
  const archPipeGeo = new THREE.CylinderGeometry(0.045, 0.045, TILE_SIZE - 0.3, 8);
  const archThresholdGeo = new THREE.BoxGeometry(TILE_SIZE - 0.44, 0.028, 0.52);
  const concreteTrimMat = new THREE.MeshStandardMaterial({
    color: 0x62696b,
    map: wallColorMap,
    normalMap: wallPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: wallPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });
  disposables.push(
    archPilasterGeo,
    archPlinthGeo,
    archCorbelGeo,
    archLintelGeo,
    archBeamFlangeGeo,
    archPipeGeo,
    archThresholdGeo,
    concreteTrimMat
  );

  for (const arch of archways) {
    const aGroup = new THREE.Group();
    const p = gridToWorld(arch.gx, arch.gz);
    aGroup.position.set(p.x, getFloorBaseY(arch.floor), p.z);
    if (arch.axis === 'ew') {
      aGroup.rotation.y = Math.PI / 2;
    }

    const halfW = TILE_SIZE / 2 - 0.21;
    for (const side of [-1, 1]) {
      const pilaster = new THREE.Mesh(archPilasterGeo, concreteTrimMat);
      pilaster.position.set(side * halfW, WALL_HEIGHT / 2, 0);
      const plinth = new THREE.Mesh(archPlinthGeo, darkIronMat);
      plinth.position.set(side * halfW, 0.17, 0);
      const corbel = new THREE.Mesh(archCorbelGeo, darkIronMat);
      corbel.position.set(side * (halfW - 0.22), WALL_HEIGHT - 0.72, 0);
      corbel.rotation.z = side * 0.42;
      aGroup.add(pilaster, plinth, corbel);
    }

    const lintel = new THREE.Mesh(archLintelGeo, concreteTrimMat);
    lintel.position.set(0, WALL_HEIGHT - 0.28, 0);
    const steelFlange = new THREE.Mesh(archBeamFlangeGeo, darkIronMat);
    steelFlange.position.set(0, WALL_HEIGHT - 0.56, 0);
    const conduit = new THREE.Mesh(archPipeGeo, pipeOxidizedMat);
    conduit.rotation.z = Math.PI / 2;
    conduit.position.set(0, WALL_HEIGHT - 0.64, 0.24);
    const threshold = new THREE.Mesh(archThresholdGeo, darkIronMat);
    threshold.position.set(0, 0.014, 0);

    aGroup.add(lintel, steelFlange, conduit, threshold);
    worldGroup.add(aGroup);
  }

  // 8. Upgraded Ribbed Industrial Bulkhead Steel Doors across all 3 floors (with Padlocks & Hazard Kickplates)
  const doorRigs = new Map<string, DoorRig>();
  const jambSideGeo = new THREE.BoxGeometry(DOOR_JAMB_WIDTH, WALL_HEIGHT, DOOR_JAMB_DEPTH);
  const jambFlangeGeo = new THREE.BoxGeometry(DOOR_JAMB_WIDTH + 0.08, WALL_HEIGHT, 0.08);
  const lintelGeo = new THREE.BoxGeometry(TILE_SIZE, 0.72, 0.52);
  const leafGeo = new THREE.BoxGeometry(DOOR_LEAF_WIDTH, WALL_HEIGHT - 0.72, DOOR_LEAF_THICKNESS);
  const leafRibGeo = new THREE.BoxGeometry(DOOR_LEAF_WIDTH - 0.14, 0.09, DOOR_LEAF_THICKNESS + 0.045);
  const leafKickGeo = new THREE.BoxGeometry(DOOR_LEAF_WIDTH - 0.08, 0.28, DOOR_LEAF_THICKNESS + 0.025);
  const leafVertFrameGeo = new THREE.BoxGeometry(0.085, WALL_HEIGHT - 0.84, DOOR_LEAF_THICKNESS + 0.03);
  const hingeBarrelGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8);
  const handleBackplateGeo = new THREE.BoxGeometry(0.11, 0.28, 0.2);
  const handleLeverGeo = new THREE.BoxGeometry(0.22, 0.045, 0.28);
  const portFrameGeo = new THREE.BoxGeometry(0.58, 0.44, 0.22);
  const portInnerGeo = new THREE.BoxGeometry(0.44, 0.3, 0.23);
  const portMullionGeo = new THREE.BoxGeometry(0.032, 0.32, 0.24);
  const padlockBodyGeo = new THREE.BoxGeometry(0.16, 0.2, 0.28);
  const padlockShackleGeo = new THREE.TorusGeometry(0.055, 0.015, 6, 12, Math.PI);
  const portDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0b1216,
    emissive: 0x071216,
    emissiveIntensity: 0.4,
    roughness: 0.16,
    metalness: 0.78,
  });
  const doorBulkheadMat = new THREE.MeshStandardMaterial({
    color: 0x6f7b77,
    map: steelColorMap,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.68,
    metalness: 0.62,
  });
  const hazardStripeCanvas = document.createElement('canvas');
  hazardStripeCanvas.width = 256;
  hazardStripeCanvas.height = 64;
  const hCtx = hazardStripeCanvas.getContext('2d')!;
  hCtx.fillStyle = '#24221E';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#B88928';
  for (let sx = -64; sx < 320; sx += 36) {
    hCtx.beginPath();
    hCtx.moveTo(sx, 64);
    hCtx.lineTo(sx + 18, 64);
    hCtx.lineTo(sx + 38, 0);
    hCtx.lineTo(sx + 20, 0);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardTex = new THREE.CanvasTexture(hazardStripeCanvas);
  hazardTex.colorSpace = THREE.SRGBColorSpace;
  hazardTex.wrapS = THREE.RepeatWrapping;
  hazardTex.wrapT = THREE.RepeatWrapping;
  const hazardKickMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.65,
    metalness: 0.35,
  });
  disposables.push(
    jambSideGeo,
    jambFlangeGeo,
    lintelGeo,
    leafGeo,
    leafRibGeo,
    leafKickGeo,
    leafVertFrameGeo,
    hingeBarrelGeo,
    handleBackplateGeo,
    handleLeverGeo,
    portFrameGeo,
    portInnerGeo,
    portMullionGeo,
    padlockBodyGeo,
    padlockShackleGeo,
    portDarkMat,
    doorBulkheadMat,
    hazardTex,
    hazardKickMat
  );

  for (const d of doors) {
    const doorGroup = new THREE.Group();
    const p = gridToWorld(d.gx, d.gz);
    doorGroup.position.set(p.x, getFloorBaseY(d.floor), p.z);
    if (d.axis === 'ew') {
      doorGroup.rotation.y = Math.PI / 2;
    }

    const leftJamb = new THREE.Mesh(jambSideGeo, darkIronMat);
    leftJamb.position.set(-TILE_SIZE / 2 + DOOR_JAMB_WIDTH / 2, WALL_HEIGHT / 2, 0);
    const rightJamb = new THREE.Mesh(jambSideGeo, darkIronMat);
    rightJamb.position.set(TILE_SIZE / 2 - DOOR_JAMB_WIDTH / 2, WALL_HEIGHT / 2, 0);
    const leftFlange = new THREE.Mesh(jambFlangeGeo, pipeConduitMat);
    leftFlange.position.set(-TILE_SIZE / 2 + DOOR_JAMB_WIDTH / 2, WALL_HEIGHT / 2, DOOR_JAMB_DEPTH * 0.44);
    const rightFlange = new THREE.Mesh(jambFlangeGeo, pipeConduitMat);
    rightFlange.position.set(TILE_SIZE / 2 - DOOR_JAMB_WIDTH / 2, WALL_HEIGHT / 2, -DOOR_JAMB_DEPTH * 0.44);
    const lintel = new THREE.Mesh(lintelGeo, darkIronMat);
    lintel.position.set(0, WALL_HEIGHT - 0.36, 0);
    doorGroup.add(leftJamb, rightJamb, leftFlange, rightFlange, lintel);

    const pivot = new THREE.Group();
    pivot.position.set(-TILE_SIZE / 2 + DOOR_JAMB_WIDTH, 0, 0);
    const leafH = WALL_HEIGHT - 0.72;

    const leaf = new THREE.Mesh(leafGeo, doorBulkheadMat);
    leaf.position.set(DOOR_LEAF_WIDTH / 2, leafH / 2, 0);
    pivot.add(leaf);

    // Structural steel ribs + diagonal gussets + perimeter vertical stiffeners + hazard kickplate + hinges
    for (const ry of [0.58, 1.24, 2.08, 2.48]) {
      const rib = new THREE.Mesh(leafRibGeo, darkIronMat);
      rib.position.set(DOOR_LEAF_WIDTH / 2, ry, 0);
      pivot.add(rib);
    }
    const diagBrace = new THREE.Mesh(leafRibGeo, darkIronMat);
    diagBrace.scale.set(0.78, 0.72, 0.85);
    diagBrace.position.set(DOOR_LEAF_WIDTH / 2, 0.91, 0);
    diagBrace.rotation.z = 0.36;
    pivot.add(diagBrace);

    const leftFrame = new THREE.Mesh(leafVertFrameGeo, darkIronMat);
    leftFrame.position.set(0.06, leafH / 2, 0);
    const rightFrame = new THREE.Mesh(leafVertFrameGeo, darkIronMat);
    rightFrame.position.set(DOOR_LEAF_WIDTH - 0.06, leafH / 2, 0);
    const kick = new THREE.Mesh(leafKickGeo, hazardKickMat);
    kick.position.set(DOOR_LEAF_WIDTH / 2, 0.19, 0);
    pivot.add(leftFrame, rightFrame, kick);

    for (const hy of [0.46, 1.4, 2.28]) {
      const hinge = new THREE.Mesh(hingeBarrelGeo, pipeOxidizedMat);
      hinge.position.set(0.02, hy, DOOR_LEAF_THICKNESS * 0.56);
      pivot.add(hinge);
    }

    // Reinforced security porthole with crossed iron guard grilles
    const portFrame = new THREE.Mesh(portFrameGeo, darkIronMat);
    portFrame.position.set(DOOR_LEAF_WIDTH / 2, 1.66, 0);
    const portInner = new THREE.Mesh(portInnerGeo, portDarkMat);
    portInner.position.set(DOOR_LEAF_WIDTH / 2, 1.66, 0);
    const portBar = new THREE.Mesh(portMullionGeo, pipeOxidizedMat);
    portBar.position.set(DOOR_LEAF_WIDTH / 2, 1.66, 0);
    const portBarL = new THREE.Mesh(portMullionGeo, pipeOxidizedMat);
    portBarL.position.set(DOOR_LEAF_WIDTH / 2 - 0.14, 1.66, 0);
    const portBarR = new THREE.Mesh(portMullionGeo, pipeOxidizedMat);
    portBarR.position.set(DOOR_LEAF_WIDTH / 2 + 0.14, 1.66, 0);
    const portCross = new THREE.Mesh(portMullionGeo, pipeOxidizedMat);
    portCross.scale.set(1, 1.35, 1);
    portCross.rotation.z = Math.PI / 2;
    portCross.position.set(DOOR_LEAF_WIDTH / 2, 1.66, 0);

    // Industrial brass lever latch & backplate
    const backplate = new THREE.Mesh(handleBackplateGeo, darkIronMat);
    backplate.position.set(DOOR_LEAF_WIDTH - 0.22, 1.15, 0);
    const handle = new THREE.Mesh(handleLeverGeo, brassMat);
    handle.position.set(DOOR_LEAF_WIDTH - 0.28, 1.15, 0);
    pivot.add(portFrame, portInner, portBar, portBarL, portBarR, portCross, backplate, handle);

    // Heavy hydraulic pneumatic door closer + articulated arm at top lintel + horror claw scars on leaf
    const closerBody = new THREE.Mesh(handleBackplateGeo, darkIronMat);
    closerBody.scale.set(2.8, 0.36, 0.72);
    closerBody.position.set(0.55, leafH - 0.14, DOOR_LEAF_THICKNESS * 0.56);
    const closerArm = new THREE.Mesh(portMullionGeo, pipeOxidizedMat);
    closerArm.scale.set(0.8, 1.35, 0.5);
    closerArm.position.set(0.66, leafH - 0.04, DOOR_LEAF_THICKNESS * 0.62);
    closerArm.rotation.z = 0.85;
    pivot.add(closerBody, closerArm);

    for (let sc = 0; sc < 3; sc++) {
      const gouge = new THREE.Mesh(portMullionGeo, portDarkMat);
      gouge.scale.set(0.35, 1.55, 0.68);
      gouge.position.set(DOOR_LEAF_WIDTH * 0.46 + sc * 0.065, 1.08 - sc * 0.04, 0);
      gouge.rotation.z = -0.34;
      pivot.add(gouge);
    }

    // Heavy red-painted industrial steel padlock + rusted shackle chain when door is locked
    const padlockGroup = new THREE.Group();
    padlockGroup.position.set(DOOR_LEAF_WIDTH - 0.22, 0.92, 0);
    const pBody = new THREE.Mesh(padlockBodyGeo, padlockRedMat);
    const pShackle = new THREE.Mesh(padlockShackleGeo, brassMat);
    pShackle.position.y = 0.1;
    const chainRingL = new THREE.Mesh(padlockShackleGeo, darkIronMat);
    chainRingL.scale.set(1.25, 1.25, 1.25);
    chainRingL.rotation.y = Math.PI / 2;
    chainRingL.position.set(-0.08, 0.14, 0);
    padlockGroup.add(pBody, pShackle, chainRingL);
    padlockGroup.visible = d.locked;
    pivot.add(padlockGroup);

    doorGroup.add(pivot);
    worldGroup.add(doorGroup);
    doorRigs.set(d.id, { id: d.id, pivot, padlockGroup, baseRotationY: 0 });
  }

  // Shared AAA procedural weathered Soviet industrial prop materials & textures
  const propShared = createIndustrialPropsShared(maxAniso, disposables);

  // 9. Aged Soviet Steel Hiding Lockers across all 3 floors
  const lockerGroups = new Map<string, THREE.Group>();
  lockers.forEach((l, idx) => {
    const group = buildIndustrialLockerModel(propShared, disposables, (idx % 10) + 1, maxAniso);
    group.position.set(l.x, getFloorBaseY(l.floor), l.z);
    group.rotation.y = l.facingYaw;
    worldGroup.add(group);
    lockerGroups.set(l.id, group);
  });

  // 10. Photorealistic Heavy Soviet 380V Main Electrical Breaker Panel («ЩР-89», Floor 0 Dispatch)
  const breakerRig: BreakerRig = buildSovietBreakerPanelRig(
    propShared,
    disposables,
    maxAniso,
    steelMat,
    () => buildAgedIndustrialFuseModel(propShared, disposables, 'vertical', 0.66)
  );
  breakerRig.group.position.set(
    BREAKER_PANEL_POS.x,
    getFloorBaseY(BREAKER_PANEL_POS.floor),
    BREAKER_PANEL_POS.z
  );
  worldGroup.add(breakerRig.group);

  // 11. Exit Blast Bulkhead (Floor 0 South Quarantine)
  const exitGroup = new THREE.Group();
  exitGroup.position.set(EXIT_BULKHEAD_POS.x, getFloorBaseY(EXIT_BULKHEAD_POS.floor), EXIT_BULKHEAD_POS.z);

  const blastDoorHalfGeo = new THREE.BoxGeometry(TILE_SIZE * 0.44, WALL_HEIGHT - 0.52, 0.24);
  const wheelTorusGeo = new THREE.TorusGeometry(0.32, 0.045, 8, 16);
  const beaconMountGeo = new THREE.BoxGeometry(0.28, 0.04, 0.28);
  const beaconCollarGeo = new THREE.CylinderGeometry(0.115, 0.135, 0.065, 12);
  const beaconGlassGeo = new THREE.CylinderGeometry(0.082, 0.095, 0.145, 14);
  const beaconDomeGeo = new THREE.SphereGeometry(0.082, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const beaconRingGeo = new THREE.TorusGeometry(0.105, 0.0085, 6, 14);
  const beaconRibGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.19, 6);
  const beaconBoltGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.025, 6);
  const exitBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xb91c1c,
    emissiveIntensity: 2.0,
    roughness: 0.2,
    metalness: 0.06,
  });
  const frameTopGeo = new THREE.BoxGeometry(TILE_SIZE, 0.56, 0.5);
  disposables.push(
    blastDoorHalfGeo,
    wheelTorusGeo,
    beaconMountGeo,
    beaconCollarGeo,
    beaconGlassGeo,
    beaconDomeGeo,
    beaconRingGeo,
    beaconRibGeo,
    beaconBoltGeo,
    exitBeaconMat,
    frameTopGeo
  );

  const buildBulkheadBeaconRig = (glassMat: THREE.MeshStandardMaterial): THREE.Group => {
    const bGroup = new THREE.Group();
    const mount = new THREE.Mesh(beaconMountGeo, darkIronMat);
    mount.position.set(0, 0.11, 0);
    const collar = new THREE.Mesh(beaconCollarGeo, steelMat);
    collar.position.set(0, 0.065, 0);
    const glassCyl = new THREE.Mesh(beaconGlassGeo, glassMat);
    glassCyl.position.set(0, -0.035, 0);
    const glassDome = new THREE.Mesh(beaconDomeGeo, glassMat);
    glassDome.rotation.x = Math.PI;
    glassDome.position.set(0, -0.105, 0);
    bGroup.add(mount, collar, glassCyl, glassDome);

    for (const bx of [-0.105, 0.105]) {
      for (const bz of [-0.105, 0.105]) {
        const bolt = new THREE.Mesh(beaconBoltGeo, brassMat);
        bolt.position.set(bx, 0.09, bz);
        bGroup.add(bolt);
      }
    }
    for (const ry of [0.02, -0.065, -0.145]) {
      const ring = new THREE.Mesh(beaconRingGeo, darkIronMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, ry, 0);
      bGroup.add(ring);
    }
    for (let r = 0; r < 4; r++) {
      const ang = (r / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rib = new THREE.Mesh(beaconRibGeo, darkIronMat);
      rib.position.set(Math.cos(ang) * 0.102, -0.065, Math.sin(ang) * 0.102);
      bGroup.add(rib);
    }
    return bGroup;
  };

  const frameTop = new THREE.Mesh(frameTopGeo, darkIronMat);
  frameTop.position.set(0, WALL_HEIGHT - 0.28, 0);
  const leftDoor = new THREE.Mesh(blastDoorHalfGeo, steelMat);
  leftDoor.position.set(-TILE_SIZE * 0.22, (WALL_HEIGHT - 0.52) / 2, -0.05);
  const rightDoor = new THREE.Mesh(blastDoorHalfGeo, steelMat);
  rightDoor.position.set(TILE_SIZE * 0.22, (WALL_HEIGHT - 0.52) / 2, -0.05);
  const wheel = new THREE.Mesh(wheelTorusGeo, brassMat);
  wheel.position.set(-0.12, 0.04, -0.22);
  rightDoor.add(wheel);

  const exitBeacon = buildBulkheadBeaconRig(exitBeaconMat);
  exitBeacon.rotation.x = -Math.PI * 0.5;
  exitBeacon.position.set(0, WALL_HEIGHT - 0.34, -0.26);
  const exitBeaconLight = new THREE.PointLight(0xdc2626, 3.8, 11, 1.8);
  exitBeaconLight.position.set(0, WALL_HEIGHT - 0.5, -0.6);

  // Connected Exterior Exit Threshold Apron & 3D Night Forest (Night 4 Escape Finale)
  const extApronFloorGeo = new THREE.BoxGeometry(TILE_SIZE + 0.8, 0.24, 2.2);
  const extApronCeilGeo = new THREE.BoxGeometry(TILE_SIZE + 0.8, 0.42, 1.85);
  const extCheekWallGeo = new THREE.BoxGeometry(0.45, WALL_HEIGHT + 0.6, 1.9);
  const extFacadeUpperGeo = new THREE.BoxGeometry(TILE_SIZE + 0.9, FLOOR_HEIGHT * 2 + 0.6, 0.55);
  const extFacadeWingGeo = new THREE.BoxGeometry(11.5, 4.6, 0.65);
  const extRibGeo = new THREE.BoxGeometry(0.18, WALL_HEIGHT, 0.24);
  const extLampBulbMat = new THREE.MeshStandardMaterial({
    color: 0x8bc2f0,
    emissive: 0x6ca8dc,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.06,
  });
  disposables.push(
    extApronFloorGeo,
    extApronCeilGeo,
    extCheekWallGeo,
    extFacadeUpperGeo,
    extFacadeWingGeo,
    extRibGeo,
    extLampBulbMat
  );

  const extApronFloor = new THREE.Mesh(extApronFloorGeo, floorMat);
  extApronFloor.position.set(0, -0.12, 1.0);
  const extApronCeil = new THREE.Mesh(extApronCeilGeo, wallMat);
  extApronCeil.position.set(0, WALL_HEIGHT + 0.16, 0.88);
  const extCheekL = new THREE.Mesh(extCheekWallGeo, wallMat);
  extCheekL.position.set(-(TILE_SIZE * 0.5 + 0.22), WALL_HEIGHT * 0.5 + 0.1, 0.9);
  const extCheekR = new THREE.Mesh(extCheekWallGeo, wallMat);
  extCheekR.position.set(TILE_SIZE * 0.5 + 0.22, WALL_HEIGHT * 0.5 + 0.1, 0.9);

  for (const sx of [-1, 1]) {
    const rib = new THREE.Mesh(extRibGeo, darkIronMat);
    rib.position.set(sx * (TILE_SIZE * 0.5 - 0.09), WALL_HEIGHT * 0.5, 1.62);
    exitGroup.add(rib);
  }
  const extBulb = buildBulkheadBeaconRig(extLampBulbMat);
  extBulb.position.set(0, WALL_HEIGHT - 0.12, 1.45);
  const exteriorNightLight = new THREE.PointLight(0x84b8e8, 0.0, 18, 1.35);
  exteriorNightLight.position.set(0, WALL_HEIGHT - 0.38, 2.2);

  // Full 3D Night Forest Group (visible during exterior escape ending sequences)
  const forestGroup = new THREE.Group();
  forestGroup.visible = false;

  const forestSoilGeo = new THREE.PlaneGeometry(58, 56);
  const forestTrailGeo = new THREE.PlaneGeometry(3.7, 38);
  const forestSkyGeo = new THREE.SphereGeometry(48, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const moonDiscGeo = new THREE.CircleGeometry(1.75, 20);
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.21, 7.6, 7);
  const foliage1Geo = new THREE.ConeGeometry(1.65, 2.9, 8);
  const foliage2Geo = new THREE.ConeGeometry(1.32, 2.6, 8);
  const foliage3Geo = new THREE.ConeGeometry(0.95, 2.2, 8);
  const foliage4Geo = new THREE.ConeGeometry(0.62, 1.75, 7);
  const boulderGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const shrubGeo = new THREE.IcosahedronGeometry(0.48, 0);

  const forestSoilMat = new THREE.MeshStandardMaterial({
    color: 0x0b120c,
    roughness: 0.96,
    metalness: 0.02,
  });
  const forestTrailMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c17,
    roughness: 0.93,
    metalness: 0.03,
  });
  const forestSkyMat = new THREE.MeshBasicMaterial({
    color: 0x040914,
    side: THREE.BackSide,
  });
  const moonDiscMat = new THREE.MeshBasicMaterial({
    color: 0xb7d4f6,
    transparent: true,
    opacity: 0.84,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x1c140f,
    roughness: 0.94,
    metalness: 0.02,
  });
  const pineNeedleMat = new THREE.MeshStandardMaterial({
    color: 0x0c1d14,
    roughness: 0.92,
    metalness: 0.03,
  });
  const forestRockMat = new THREE.MeshStandardMaterial({
    color: 0x1b211f,
    roughness: 0.94,
    metalness: 0.04,
  });
  disposables.push(
    forestSoilGeo,
    forestTrailGeo,
    forestSkyGeo,
    moonDiscGeo,
    trunkGeo,
    foliage1Geo,
    foliage2Geo,
    foliage3Geo,
    foliage4Geo,
    boulderGeo,
    shrubGeo,
    forestSoilMat,
    forestTrailMat,
    forestSkyMat,
    moonDiscMat,
    trunkMat,
    pineNeedleMat,
    forestRockMat
  );

  const forestGround = new THREE.Mesh(forestSoilGeo, forestSoilMat);
  forestGround.rotation.x = -Math.PI / 2;
  forestGround.position.set(0, -0.05, 25);

  const forestTrail = new THREE.Mesh(forestTrailGeo, forestTrailMat);
  forestTrail.rotation.x = -Math.PI / 2;
  forestTrail.position.set(0, -0.02, 20.5);

  const forestSky = new THREE.Mesh(forestSkyGeo, forestSkyMat);
  forestSky.position.set(0, -2, 16);

  const moonDisc = new THREE.Mesh(moonDiscGeo, moonDiscMat);
  moonDisc.position.set(-11, 21, 32);
  moonDisc.lookAt(0, 1.8, 4);

  // Concrete bunker embankment facade flanking the doorway when glancing back from the forest trail
  const facadeUpper = new THREE.Mesh(extFacadeUpperGeo, wallMat);
  facadeUpper.position.set(0, WALL_HEIGHT + FLOOR_HEIGHT + 0.1, 1.66);
  const wingL = new THREE.Mesh(extFacadeWingGeo, wallMat);
  wingL.position.set(-(TILE_SIZE * 0.5 + 5.75), 2.3, 1.56);
  const wingR = new THREE.Mesh(extFacadeWingGeo, wallMat);
  wingR.position.set(TILE_SIZE * 0.5 + 5.75, 2.3, 1.56);

  // Deterministic seeded placement of ~96 tall multi-tier pines/spruces surrounding the escape trail
  let fSeed = 40917;
  const fRand = () => {
    fSeed = (fSeed * 16807) % 2147483647;
    return (fSeed - 1) / 2147483646;
  };
  const treeSpots: Array<{ x: number; z: number; scale: number; yaw: number }> = [];
  for (let i = 0; i < 110; i++) {
    const z = 2.6 + fRand() * 38.0;
    const x = (fRand() - 0.5) * 44.0;
    // Keep the dirt trail & immediate doorway threshold unobstructed
    if (z < 22 && Math.abs(x) < 2.65) continue;
    if (z < 3.6 && Math.abs(x) < 3.8) continue;
    treeSpots.push({
      x,
      z,
      scale: 0.82 + fRand() * 0.58,
      yaw: fRand() * Math.PI * 2,
    });
  }

  const trunkMatrices: THREE.Matrix4[] = [];
  const f1Matrices: THREE.Matrix4[] = [];
  const f2Matrices: THREE.Matrix4[] = [];
  const f3Matrices: THREE.Matrix4[] = [];
  const f4Matrices: THREE.Matrix4[] = [];
  const fDummy = new THREE.Object3D();

  for (const ts of treeSpots) {
    fDummy.position.set(ts.x, 3.7 * ts.scale, ts.z);
    fDummy.rotation.set(0, ts.yaw, 0);
    fDummy.scale.set(ts.scale, ts.scale, ts.scale);
    fDummy.updateMatrix();
    trunkMatrices.push(fDummy.matrix.clone());

    const pushCone = (list: THREE.Matrix4[], yOff: number, spin: number) => {
      fDummy.position.set(ts.x, yOff * ts.scale, ts.z);
      fDummy.rotation.set(0, ts.yaw + spin, 0);
      fDummy.scale.set(ts.scale, ts.scale, ts.scale);
      fDummy.updateMatrix();
      list.push(fDummy.matrix.clone());
    };
    pushCone(f1Matrices, 2.75, 0.2);
    pushCone(f2Matrices, 4.35, 0.7);
    pushCone(f3Matrices, 5.75, 1.3);
    pushCone(f4Matrices, 6.95, 1.9);
  }

  const boulderMatrices: THREE.Matrix4[] = [];
  const shrubMatrices: THREE.Matrix4[] = [];
  for (let r = 0; r < 34; r++) {
    const side = r % 2 === 0 ? -1 : 1;
    const bxOff = side * (2.2 + fRand() * 6.5);
    const bzOff = 2.2 + fRand() * 19.0;
    const sc = 0.55 + fRand() * 0.85;
    fDummy.position.set(bxOff, 0.14 * sc, bzOff);
    fDummy.rotation.set(fRand(), fRand() * Math.PI, fRand());
    fDummy.scale.set(sc * 1.25, sc * 0.72, sc);
    fDummy.updateMatrix();
    if (r % 2 === 0) boulderMatrices.push(fDummy.matrix.clone());
    else shrubMatrices.push(fDummy.matrix.clone());
  }

  const moonLight = new THREE.DirectionalLight(0x88b2e8, 0);
  moonLight.position.set(-10, 18, 28);
  const moonTarget = new THREE.Object3D();
  moonTarget.position.set(0, 1.4, 3);
  moonLight.target = moonTarget;
  const forestFillLight = new THREE.HemisphereLight(0x213552, 0x050906, 0);

  forestGroup.add(
    forestGround,
    forestTrail,
    forestSky,
    moonDisc,
    facadeUpper,
    wingL,
    wingR,
    makeInst(trunkGeo, trunkMat, trunkMatrices),
    makeInst(foliage1Geo, pineNeedleMat, f1Matrices),
    makeInst(foliage2Geo, pineNeedleMat, f2Matrices),
    makeInst(foliage3Geo, pineNeedleMat, f3Matrices),
    makeInst(foliage4Geo, pineNeedleMat, f4Matrices),
    makeInst(boulderGeo, forestRockMat, boulderMatrices),
    makeInst(shrubGeo, pineNeedleMat, shrubMatrices),
    moonLight,
    moonTarget,
    forestFillLight
  );

  // Wall-mounted Keycard Reader beside the Emergency Airlock (flush on north face of south concrete wall)
  const readerGroup = new THREE.Group();
  readerGroup.position.set(2.12, 1.28, -0.26);

  const readerChassisGeo = new THREE.BoxGeometry(0.24, 0.36, 0.085);
  const readerPlateGeo = new THREE.BoxGeometry(0.18, 0.28, 0.015);
  const readerSlotGeo = new THREE.BoxGeometry(0.024, 0.16, 0.032);
  const readerHoodGeo = new THREE.BoxGeometry(0.26, 0.035, 0.115);
  const readerMainLedGeo = new THREE.BoxGeometry(0.12, 0.03, 0.02);
  const readerSlotLedGeo = new THREE.BoxGeometry(0.042, 0.022, 0.02);

  const readerPlateMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.42,
    metalness: 0.72,
  });
  const readerMainLedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.1,
  });
  const readerSlotLedMat0 = new THREE.MeshStandardMaterial({
    color: 0x3b1212,
    emissive: 0x450a0a,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.1,
  });
  const readerSlotLedMat1 = new THREE.MeshStandardMaterial({
    color: 0x3b1212,
    emissive: 0x450a0a,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.1,
  });

  disposables.push(
    readerChassisGeo,
    readerPlateGeo,
    readerSlotGeo,
    readerHoodGeo,
    readerMainLedGeo,
    readerSlotLedGeo,
    readerPlateMat,
    readerMainLedMat,
    readerSlotLedMat0,
    readerSlotLedMat1
  );

  const readerChassis = new THREE.Mesh(readerChassisGeo, darkIronMat);
  const readerPlate = new THREE.Mesh(readerPlateGeo, readerPlateMat);
  readerPlate.position.set(0, 0, -0.042);
  const readerHood = new THREE.Mesh(readerHoodGeo, steelMat);
  readerHood.position.set(0, 0.185, -0.015);
  const readerSlot = new THREE.Mesh(readerSlotGeo, darkIronMat);
  readerSlot.position.set(0.048, -0.02, -0.05);
  const readerMainLed = new THREE.Mesh(readerMainLedGeo, readerMainLedMat);
  readerMainLed.position.set(-0.02, 0.095, -0.048);
  const readerSlotLed0 = new THREE.Mesh(readerSlotLedGeo, readerSlotLedMat0);
  readerSlotLed0.position.set(-0.036, 0.015, -0.048);
  const readerSlotLed1 = new THREE.Mesh(readerSlotLedGeo, readerSlotLedMat1);
  readerSlotLed1.position.set(-0.036, -0.045, -0.048);

  readerGroup.add(
    readerChassis,
    readerPlate,
    readerHood,
    readerSlot,
    readerMainLed,
    readerSlotLed0,
    readerSlotLed1
  );

  exitGroup.add(
    frameTop,
    leftDoor,
    rightDoor,
    exitBeacon,
    exitBeaconLight,
    readerGroup,
    extApronFloor,
    extApronCeil,
    extCheekL,
    extCheekR,
    extBulb,
    exteriorNightLight,
    forestGroup
  );
  worldGroup.add(exitGroup);

  const exitRig: ExitRig = {
    group: exitGroup,
    beaconMaterial: exitBeaconMat,
    beaconLight: exitBeaconLight,
    exteriorNightLight,
    leftDoor,
    rightDoor,
    readerGroup,
    readerMainLedMat,
    readerSlotLedMats: [readerSlotLedMat0, readerSlotLedMat1],
    forestGroup,
    moonLight,
    forestFillLight,
  };

  // 12. Pickable Aged Grey-Black High-Voltage Power Fuses across all 3 floors (pre-allocated 8 slots)
  const fuseRigsMap = new Map<string, FuseVisualRig>();
  for (let idx = 0; idx < 8; idx++) {
    const id = `fuse_${idx + 1}`;
    const entity = fuses.find((f) => f.id === id);
    const fRoot = new THREE.Group();
    if (entity) {
      fRoot.position.set(entity.x, getFloorBaseY(entity.floor), entity.z);
      fRoot.visible = true;
    } else {
      fRoot.position.set(0, -20, 0);
      fRoot.visible = false;
    }
    const crate = buildIndustrialCrateModel(propShared, disposables, true);
    fRoot.add(crate);

    const coreGroup = buildAgedIndustrialFuseModel(propShared, disposables, 'horizontal', 1.0);
    coreGroup.position.set(0, 0.79, 0);
    coreGroup.visible = entity ? !entity.collected : false;
    fRoot.add(coreGroup);

    worldGroup.add(fRoot);
    fuseRigsMap.set(id, { root: fRoot, coreGroup });
  }

  // 12b. Searchable Weathered Soviet Supply Crates across all 3 floors
  const crateRigsMap = new Map<string, SearchableCrateRig>();
  for (const c of crates) {
    const cRig = buildSearchableCrateRig(propShared, disposables);
    cRig.root.position.set(c.x, getFloorBaseY(c.floor), c.z);
    cRig.root.rotation.y = c.yaw;
    cRig.lidPivot.rotation.x = -c.openAmount * 1.48;
    cRig.batteryGroup.visible = c.hasBattery && !c.batteryCollected;
    worldGroup.add(cRig.root);
    crateRigsMap.set(c.id, cRig);
  }

  // 12c. Physical Keys for Locked Doors (pre-allocated pool of >= 4 slots so Night 1 -> Nights 2-4 transitions always have meshes)
  const keyMeshesMap = new Map<string, THREE.Group>();
  const keyPoolCount = Math.max(4, keys.length);
  for (let i = 0; i < keyPoolCount; i++) {
    const k = keys[i];
    const kMesh = buildPhysicalKeyModel(propShared, disposables);
    kMesh.scale.setScalar(1.82);
    if (k) {
      kMesh.position.set(k.x, getFloorBaseY(k.floor) + 0.002, k.z);
      kMesh.rotation.y = ((Math.abs(k.gx) * 13 + Math.abs(k.gz) * 29) % 10) * 0.62;
      kMesh.visible = !k.collected;
      keyMeshesMap.set(k.id, kMesh);
    } else {
      kMesh.position.set(0, -30, 0);
      kMesh.visible = false;
      keyMeshesMap.set(`key_pool_${i}`, kMesh);
    }
    worldGroup.add(kMesh);
  }

  // 12d. Heavy Soviet Code Safe (holds Keycard #1)
  const codeSafeRig = buildCodeSafeModel(propShared, disposables);
  if (codeSafe) {
    codeSafeRig.root.position.set(codeSafe.x, getFloorBaseY(codeSafe.floor), codeSafe.z);
    codeSafeRig.root.rotation.y = codeSafe.yaw;
    codeSafeRig.keycardGroup.visible = !codeSafe.keycardCollected;
  } else {
    codeSafeRig.root.position.set(0, -30, 0);
    codeSafeRig.root.visible = false;
  }
  worldGroup.add(codeSafeRig.root);

  // 12e. Vent Access Keycard #2 («Ключ-карта Б») lying flat inside a ventilation duct
  const ventKeycardMesh = buildAccessKeycardModel(propShared, disposables, 'B');
  ventKeycardMesh.scale.setScalar(1.56);
  ventKeycardMesh.rotation.y = 0.42;
  if (ventKeycard) {
    ventKeycardMesh.position.set(
      ventKeycard.x,
      getFloorBaseY(ventKeycard.floor) + 0.008,
      ventKeycard.z
    );
    ventKeycardMesh.visible = !ventKeycard.collected;
  } else {
    ventKeycardMesh.position.set(0, -30, 0);
    ventKeycardMesh.visible = false;
  }
  worldGroup.add(ventKeycardMesh);

  // 13. Field Notes resting on weathered Soviet steel-and-timber field desks (across all 3 floors)
  const noteMeshesMap = new Map<string, THREE.Group>();
  const noteDesksMap = new Map<string, THREE.Group>();
  const paperGeo = new THREE.BoxGeometry(0.28, 0.025, 0.36);
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xe8e0cc,
    emissive: 0x453e2f,
    emissiveIntensity: 0.45,
    roughness: 0.85,
  });
  const folderStampMat = new THREE.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.7 });
  const stampGeo = new THREE.BoxGeometry(0.14, 0.03, 0.06);
  disposables.push(paperGeo, paperMat, folderStampMat, stampGeo);

  for (const n of notes) {
    const yBase = getFloorBaseY(n.floor);
    const desk = buildIndustrialFieldDeskModel(propShared, disposables);
    desk.position.set(n.x, yBase, n.z);
    worldGroup.add(desk);
    noteDesksMap.set(n.id, desk);

    const nGroup = new THREE.Group();
    nGroup.position.set(n.x, yBase + 0.8, n.z);
    nGroup.rotation.y = 0.3;
    const paper = new THREE.Mesh(paperGeo, paperMat);
    const stamp = new THREE.Mesh(stampGeo, folderStampMat);
    stamp.position.set(0, 0.008, -0.09);
    nGroup.add(paper, stamp);
    worldGroup.add(nGroup);
    noteMeshesMap.set(n.id, nGroup);
  }

  // 14. Room Dressing across all 3 identical floors (CRT Console, Corner Crates & Rusted Oil Drums)
  const crtBodyGeo = new THREE.BoxGeometry(0.54, 0.46, 0.46);
  const crtRearHoodGeo = new THREE.BoxGeometry(0.38, 0.34, 0.22);
  const crtBezelGeo = new THREE.BoxGeometry(0.05, 0.42, 0.44);
  const crtScreenGeo = new THREE.PlaneGeometry(0.38, 0.30);
  const crtKeyDeckGeo = new THREE.BoxGeometry(0.24, 0.048, 0.44);
  const crtKnobGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.026, 8);
  const crtScreenMat = new THREE.MeshStandardMaterial({
    color: 0x266a44,
    emissive: 0x134f2c,
    emissiveIntensity: 0.92,
    roughness: 0.16,
  });
  disposables.push(crtBodyGeo, crtRearHoodGeo, crtBezelGeo, crtScreenGeo, crtKeyDeckGeo, crtKnobGeo, crtScreenMat);

  const dispatchDeskPos = gridToWorld(10, 8);
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    const crtDesk = buildIndustrialFieldDeskModel(propShared, disposables);
    crtDesk.position.set(dispatchDeskPos.x + 1.1, yBase, dispatchDeskPos.z);
    crtDesk.rotation.y = Math.PI / 2;
    const crtChair = buildIndustrialChairModel(propShared, disposables);
    crtChair.position.set(dispatchDeskPos.x + 0.30, yBase, dispatchDeskPos.z + 0.22);
    crtChair.rotation.y = Math.PI * 0.56;
    if (floor === 2) {
      // Top floor Dispatch chair knocked violently onto its side
      crtChair.rotation.z = 1.48;
      crtChair.position.y = yBase + 0.21;
    }
    const crtBody = new THREE.Mesh(crtBodyGeo, propShared.darkIronMat);
    crtBody.position.set(dispatchDeskPos.x + 1.12, yBase + 1.02, dispatchDeskPos.z);
    const crtHood = new THREE.Mesh(crtRearHoodGeo, propShared.gunmetalMat);
    crtHood.position.set(dispatchDeskPos.x + 1.38, yBase + 1.01, dispatchDeskPos.z);
    const crtBezel = new THREE.Mesh(crtBezelGeo, propShared.wornSteelMat);
    crtBezel.position.set(dispatchDeskPos.x + 0.85, yBase + 1.02, dispatchDeskPos.z);
    const crtScreen = new THREE.Mesh(crtScreenGeo, crtScreenMat);
    crtScreen.position.set(dispatchDeskPos.x + 0.822, yBase + 1.02, dispatchDeskPos.z);
    crtScreen.rotation.y = -Math.PI / 2;
    const crtKeyDeck = new THREE.Mesh(crtKeyDeckGeo, propShared.gunmetalMat);
    crtKeyDeck.position.set(dispatchDeskPos.x + 0.86, yBase + 0.81, dispatchDeskPos.z);
    crtKeyDeck.rotation.z = -0.14;
    const crtKnob1 = new THREE.Mesh(crtKnobGeo, brassMat);
    crtKnob1.rotation.z = Math.PI / 2;
    crtKnob1.position.set(dispatchDeskPos.x + 0.83, yBase + 0.86, dispatchDeskPos.z + 0.16);
    const crtKnob2 = new THREE.Mesh(crtKnobGeo, brassMat);
    crtKnob2.rotation.z = Math.PI / 2;
    crtKnob2.position.set(dispatchDeskPos.x + 0.83, yBase + 0.86, dispatchDeskPos.z + 0.10);
    worldGroup.add(crtDesk, crtChair, crtBody, crtHood, crtBezel, crtScreen, crtKeyDeck, crtKnob1, crtKnob2);
  }

  // 14B. Floor 0 Dispatch Corner Aged Hospital Bed, Bedside Nightstand & Observer Notebook
  const bedGroup = new THREE.Group();
  bedGroup.position.set(DISPATCH_BED_POS.x, getFloorBaseY(0), DISPATCH_BED_POS.z);
  const bedFrameMat = new THREE.MeshStandardMaterial({
    color: 0x2d352e,
    roughness: 0.72,
    metalness: 0.58,
  });
  const dispatchMattressMat = new THREE.MeshStandardMaterial({
    color: 0xbcb6a4,
    roughness: 0.94,
    metalness: 0.02,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0x3b4437,
    roughness: 0.92,
    metalness: 0.02,
  });
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0xc9c3b4,
    roughness: 0.91,
    metalness: 0.02,
  });
  const bedPostGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.92, 8);
  const bedHeadBarGeo = new THREE.BoxGeometry(0.036, 0.036, 0.84);
  const bedRailGeo = new THREE.BoxGeometry(1.86, 0.045, 0.045);
  const bedDeckGeo = new THREE.BoxGeometry(1.80, 0.035, 0.78);
  const mattressGeo = new THREE.BoxGeometry(1.78, 0.14, 0.78);
  const blanketGeo = new THREE.BoxGeometry(1.18, 0.155, 0.80);
  const pillowGeo = new THREE.BoxGeometry(0.34, 0.085, 0.56);
  disposables.push(
    bedFrameMat,
    dispatchMattressMat,
    blanketMat,
    pillowMat,
    bedPostGeo,
    bedHeadBarGeo,
    bedRailGeo,
    bedDeckGeo,
    mattressGeo,
    blanketGeo,
    pillowGeo
  );

  for (const px of [-0.90, 0.90]) {
    const postH = px < 0 ? 0.92 : 0.74;
    for (const pz of [-0.40, 0.40]) {
      const post = new THREE.Mesh(bedPostGeo, bedFrameMat);
      post.scale.y = postH / 0.92;
      post.position.set(px, postH * 0.5, pz);
      bedGroup.add(post);
    }
    const barTop = new THREE.Mesh(bedHeadBarGeo, bedFrameMat);
    barTop.position.set(px, postH - 0.03, 0);
    const barMid = new THREE.Mesh(bedHeadBarGeo, bedFrameMat);
    barMid.position.set(px, postH * 0.62, 0);
    bedGroup.add(barTop, barMid);
  }
  for (const rz of [-0.39, 0.39]) {
    const rail = new THREE.Mesh(bedRailGeo, bedFrameMat);
    rail.position.set(0, 0.38, rz);
    bedGroup.add(rail);
  }
  const bedDeck = new THREE.Mesh(bedDeckGeo, darkIronMat);
  bedDeck.position.set(0, 0.40, 0);
  const mattress = new THREE.Mesh(mattressGeo, dispatchMattressMat);
  mattress.position.set(0, 0.49, 0);
  const blanket = new THREE.Mesh(blanketGeo, blanketMat);
  blanket.position.set(0.26, 0.495, 0);
  const pillow = new THREE.Mesh(pillowGeo, pillowMat);
  pillow.position.set(-0.62, 0.58, 0);
  pillow.rotation.z = -0.09;
  bedGroup.add(bedDeck, mattress, blanket, pillow);
  worldGroup.add(bedGroup);

  // Bedside Nightstand next to Dispatch Hospital Bed
  const standGroup = new THREE.Group();
  standGroup.position.set(DISPATCH_NIGHTSTAND_POS.x, getFloorBaseY(0), DISPATCH_NIGHTSTAND_POS.z);
  const standBodyGeo = new THREE.BoxGeometry(0.50, 0.44, 0.50);
  const standLegGeo = new THREE.BoxGeometry(0.04, 0.18, 0.04);
  const standDrawerGeo = new THREE.BoxGeometry(0.42, 0.16, 0.025);
  const standKnobGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.028, 8);
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x3a3e38,
    roughness: 0.78,
    metalness: 0.32,
  });
  disposables.push(standBodyGeo, standLegGeo, standDrawerGeo, standKnobGeo, standMat);

  const standBody = new THREE.Mesh(standBodyGeo, standMat);
  standBody.position.set(0, 0.40, 0);
  standGroup.add(standBody);
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.21, 0.21]) {
      const leg = new THREE.Mesh(standLegGeo, darkIronMat);
      leg.position.set(lx, 0.09, lz);
      standGroup.add(leg);
    }
  }
  const standDrawer = new THREE.Mesh(standDrawerGeo, propShared.gunmetalMat);
  standDrawer.position.set(0, 0.49, 0.255);
  const standKnob = new THREE.Mesh(standKnobGeo, brassMat);
  standKnob.rotation.x = Math.PI / 2;
  standKnob.position.set(0, 0.49, 0.275);
  standGroup.add(standDrawer, standKnob);
  worldGroup.add(standGroup);

  // Interactive Aged Leather Notebook resting on Nightstand top
  const notebookGroup = new THREE.Group();
  notebookGroup.position.set(DISPATCH_NIGHTSTAND_POS.x, getFloorBaseY(0) + 0.625, DISPATCH_NIGHTSTAND_POS.z + 0.02);
  notebookGroup.rotation.y = -0.28;
  const nbCoverGeo = new THREE.BoxGeometry(0.24, 0.026, 0.31);
  const nbSpineGeo = new THREE.BoxGeometry(0.026, 0.029, 0.312);
  const nbPagesGeo = new THREE.BoxGeometry(0.215, 0.017, 0.292);
  const nbRibbonGeo = new THREE.BoxGeometry(0.014, 0.004, 0.34);
  const nbCoverMat = new THREE.MeshStandardMaterial({
    color: 0x24150e,
    emissive: 0x090503,
    emissiveIntensity: 0.16,
    roughness: 0.92,
    metalness: 0.04,
  });
  const nbPagesMat = new THREE.MeshStandardMaterial({
    color: 0xc8bc9e,
    emissive: 0x1a150e,
    emissiveIntensity: 0.14,
    roughness: 0.90,
  });
  const nbRibbonMat = new THREE.MeshStandardMaterial({ color: 0x6b1a1a, roughness: 0.78 });
  disposables.push(nbCoverGeo, nbSpineGeo, nbPagesGeo, nbRibbonGeo, nbCoverMat, nbPagesMat, nbRibbonMat);

  const nbCover = new THREE.Mesh(nbCoverGeo, nbCoverMat);
  nbCover.position.set(0, 0.013, 0);
  const nbSpine = new THREE.Mesh(nbSpineGeo, nbCoverMat);
  nbSpine.position.set(-0.112, 0.014, 0);
  const nbPages = new THREE.Mesh(nbPagesGeo, nbPagesMat);
  nbPages.position.set(0.010, 0.013, 0);
  const nbRibbon = new THREE.Mesh(nbRibbonGeo, nbRibbonMat);
  nbRibbon.position.set(-0.02, 0.004, 0.04);
  notebookGroup.add(nbCover, nbSpine, nbPages, nbRibbon);
  worldGroup.add(notebookGroup);

  const cornerCrateSpots = [
    { gx: 6, gz: 6, ox: -1.12, oz: -1.08, rot: 0.14, stacked: true },
    { gx: 10, gz: 6, ox: 1.1, oz: -1.08, rot: -0.22, stacked: false },
    { gx: 1, gz: 1, ox: -1.1, oz: -1.05, rot: 0.08, stacked: true },
    { gx: 15, gz: 1, ox: 1.1, oz: -1.05, rot: -0.18, stacked: false },
  ];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const cs of cornerCrateSpots) {
      const p = gridToWorld(cs.gx, cs.gz);
      const baseCrate = buildIndustrialCrateModel(propShared, disposables, false);
      baseCrate.position.set(p.x + cs.ox, yBase, p.z + cs.oz);
      baseCrate.rotation.y = cs.rot;
      worldGroup.add(baseCrate);

      if (cs.stacked) {
        const topCrate = buildIndustrialCrateModel(propShared, disposables, false);
        topCrate.scale.setScalar(0.76);
        topCrate.position.set(p.x + cs.ox + 0.04, yBase + 0.68, p.z + cs.oz - 0.03);
        topCrate.rotation.y = cs.rot + 0.34;
        worldGroup.add(topCrate);
      }
    }
  }

  const drumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.94, 14);
  const drumRingGeo = new THREE.TorusGeometry(0.326, 0.022, 6, 16);
  const drumCapGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 8);
  disposables.push(drumGeo, drumRingGeo, drumCapGeo);
  const drumSpots = [
    { gx: 15, gz: 2, ox: 0.95, oz: -0.95 },
    { gx: 1, gz: 2, ox: -0.95, oz: 0.9 },
    { gx: 1, gz: 13, ox: -0.95, oz: 0.95 },
    { gx: 15, gz: 13, ox: 0.95, oz: 0.95 },
    { gx: 6, gz: 8, ox: -0.95, oz: 0.95 },
  ];
  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);
    for (const ds of drumSpots) {
      const p = gridToWorld(ds.gx, ds.gz);
      const drum = new THREE.Mesh(drumGeo, pipeOxidizedMat);
      drum.position.set(p.x + ds.ox, yBase + 0.47, p.z + ds.oz);
      const ring1 = new THREE.Mesh(drumRingGeo, propShared.darkIronMat);
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.22;
      const ring2 = new THREE.Mesh(drumRingGeo, propShared.darkIronMat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = -0.22;
      const rimTop = new THREE.Mesh(drumRingGeo, propShared.darkIronMat);
      rimTop.rotation.x = Math.PI / 2;
      rimTop.position.y = 0.46;
      const bungL = new THREE.Mesh(drumCapGeo, propShared.wornSteelMat);
      bungL.position.set(0.14, 0.48, 0.04);
      const bungS = new THREE.Mesh(drumCapGeo, brassMat);
      bungS.scale.set(0.65, 1, 0.65);
      bungS.position.set(-0.12, 0.48, -0.08);
      drum.add(ring1, ring2, rimTop, bungL, bungS);
      worldGroup.add(drum);
    }
  }

  // 14B. Sector-Specific Architectural Dressing (breaks Backrooms monotony across every wing!)
  const shelfPostGeo = new THREE.BoxGeometry(0.052, 2.28, 0.052);
  const shelfBoardGeo = new THREE.BoxGeometry(1.56, 0.046, 0.46);
  const shelfBraceGeo = new THREE.BoxGeometry(0.022, 2.15, 0.018);
  const binderGeo = new THREE.BoxGeometry(0.09, 0.3, 0.26);
  const floorPaperGeo = new THREE.BoxGeometry(0.24, 0.008, 0.30);
  const gurneyFrameGeo = new THREE.BoxGeometry(1.92, 0.085, 0.78);
  const gurneyMattressGeo = new THREE.BoxGeometry(1.82, 0.14, 0.72);
  const gurneyLegGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.74, 8);
  const gurneyStrapGeo = new THREE.BoxGeometry(0.06, 0.48, 0.014);
  const reactorTankGeo = new THREE.CylinderGeometry(0.46, 0.46, 2.4, 16);
  const reactorCapGeo = new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const reactorPipeVGeo = new THREE.CylinderGeometry(0.085, 0.085, WALL_HEIGHT - 0.12, 10);
  const gaugeCaseGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12);
  const gaugeDialGeo = new THREE.CircleGeometry(0.072, 12);
  const collectorValveWheelGeo = new THREE.TorusGeometry(0.24, 0.032, 8, 16);
  const valveSpokeGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.46, 6);
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0x5c645b, roughness: 0.92, metalness: 0.02 });
  const binderMatA = new THREE.MeshStandardMaterial({ color: 0x4d2a22, roughness: 0.86 });
  const binderMatB = new THREE.MeshStandardMaterial({ color: 0x2b3a31, roughness: 0.86 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.90 });
  const gaugeDialMat = new THREE.MeshStandardMaterial({ color: 0xbcb69f, roughness: 0.4, metalness: 0.1 });
  disposables.push(
    shelfPostGeo,
    shelfBoardGeo,
    shelfBraceGeo,
    binderGeo,
    floorPaperGeo,
    gurneyFrameGeo,
    gurneyMattressGeo,
    gurneyLegGeo,
    gurneyStrapGeo,
    reactorTankGeo,
    reactorCapGeo,
    reactorPipeVGeo,
    gaugeCaseGeo,
    gaugeDialGeo,
    collectorValveWheelGeo,
    valveSpokeGeo,
    mattressMat,
    binderMatA,
    binderMatB,
    strapMat,
    gaugeDialMat
  );

  for (let floor = 0; floor < FLOOR_COUNT; floor++) {
    const yBase = getFloorBaseY(floor);

    // Archive (NW): Soviet steel document shelving racks with cross-bracing, tilted sagging shelf & spilled dossiers
    for (const gx of [3, 5]) {
      const p = gridToWorld(gx, 1);
      const rack = new THREE.Group();
      rack.position.set(p.x, yBase, p.z - TILE_SIZE * 0.36);
      for (const sx of [-0.74, 0.74]) {
        for (const sz of [-0.19, 0.19]) {
          const post = new THREE.Mesh(shelfPostGeo, darkIronMat);
          post.position.set(sx, 1.14, sz);
          rack.add(post);
        }
      }
      // Rear X diagonal steel cross-braces
      const brace1 = new THREE.Mesh(shelfBraceGeo, propShared.wornSteelMat);
      brace1.position.set(0, 1.15, -0.20);
      brace1.rotation.z = 0.62;
      const brace2 = new THREE.Mesh(shelfBraceGeo, propShared.wornSteelMat);
      brace2.position.set(0, 1.15, -0.20);
      brace2.rotation.z = -0.62;
      rack.add(brace1, brace2);

      for (const sy of [0.32, 0.92, 1.52, 2.12]) {
        const board = new THREE.Mesh(shelfBoardGeo, steelMat);
        board.position.set(0, sy, 0);
        if (sy === 1.52 && gx === 5) board.rotation.z = -0.055;
        rack.add(board);
      }
      for (let b = 0; b < 7; b++) {
        const binder = new THREE.Mesh(binderGeo, b % 2 === 0 ? binderMatA : binderMatB);
        binder.position.set(-0.56 + b * 0.17, 1.09, 0);
        binder.rotation.z = b === 5 ? 0.34 : b === 2 ? -0.14 : 0;
        rack.add(binder);
      }
      // Fallen spilled dossier & papers on the floor in front of rack
      const fallenBinder = new THREE.Mesh(binderGeo, binderMatA);
      fallenBinder.position.set(-0.34, 0.045, 0.42);
      fallenBinder.rotation.set(Math.PI / 2, 0.4, 0.2);
      const spillPaper = new THREE.Mesh(floorPaperGeo, gaugeDialMat);
      spillPaper.position.set(0.22, 0.008, 0.48);
      spillPaper.rotation.y = 0.65;
      rack.add(fallenBinder, spillPaper);
      worldGroup.add(rack);
    }

    // Reactor (NE): Vertical pressure tank, bolted band rings, pressure gauge dial & heavy pipe manifold
    for (const gx of [11, 13]) {
      const p = gridToWorld(gx, 1);
      const tankGroup = new THREE.Group();
      tankGroup.position.set(p.x, yBase, p.z - TILE_SIZE * 0.32);
      const tank = new THREE.Mesh(reactorTankGeo, pipeConduitMat);
      tank.position.y = 1.24;
      const cap = new THREE.Mesh(reactorCapGeo, pipeOxidizedMat);
      cap.position.y = 2.44;
      const band1 = new THREE.Mesh(drumRingGeo, darkIronMat);
      band1.scale.set(1.44, 1.44, 1.2);
      band1.rotation.x = Math.PI / 2;
      band1.position.y = 0.72;
      const band2 = new THREE.Mesh(drumRingGeo, darkIronMat);
      band2.scale.set(1.44, 1.44, 1.2);
      band2.rotation.x = Math.PI / 2;
      band2.position.y = 1.78;
      const gaugeCase = new THREE.Mesh(gaugeCaseGeo, darkIronMat);
      gaugeCase.rotation.x = Math.PI / 2;
      gaugeCase.position.set(0, 1.48, 0.47);
      const gaugeDial = new THREE.Mesh(gaugeDialGeo, gaugeDialMat);
      gaugeDial.position.set(0, 1.48, 0.492);
      const pipeL = new THREE.Mesh(reactorPipeVGeo, pipeOxidizedMat);
      pipeL.position.set(-0.62, WALL_HEIGHT / 2, -0.1);
      const pipeR = new THREE.Mesh(reactorPipeVGeo, darkIronMat);
      pipeR.position.set(0.62, WALL_HEIGHT / 2, -0.1);
      tankGroup.add(tank, cap, band1, band2, gaugeCase, gaugeDial, pipeL, pipeR);
      worldGroup.add(tankGroup);
    }

    // Medbay (SW): Chilling Soviet steel gurney with tilted headrest, torn dangling leather restraint straps, bloodstains & rusted IV stand
    const medPos = gridToWorld(2, 13);
    const gurney = new THREE.Group();
    gurney.position.set(medPos.x, yBase, medPos.z + TILE_SIZE * 0.3);
    const frame = new THREE.Mesh(gurneyFrameGeo, steelMat);
    frame.position.y = 0.76;
    const mattress = new THREE.Mesh(gurneyMattressGeo, mattressMat);
    mattress.position.y = 0.87;
    const railSideGeo = new THREE.BoxGeometry(1.44, 0.032, 0.032);
    const pillowGeo = new THREE.BoxGeometry(0.42, 0.10, 0.58);
    const bloodPatchGeo = new THREE.PlaneGeometry(0.78, 0.52);
    const ivPoleGeo = new THREE.CylinderGeometry(0.014, 0.018, 1.94, 8);
    const casterGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.032, 10);
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x5c5e56, roughness: 0.94, metalness: 0.02 });
    const bloodPatchMat = new THREE.MeshStandardMaterial({ color: 0x360d0b, roughness: 0.52, metalness: 0.08 });
    disposables.push(railSideGeo, pillowGeo, bloodPatchGeo, ivPoleGeo, casterGeo, sheetMat, bloodPatchMat);

    const pillow = new THREE.Mesh(pillowGeo, sheetMat);
    pillow.position.set(-0.66, 0.97, 0.02);
    pillow.rotation.z = -0.16;
    const bloodPatch = new THREE.Mesh(bloodPatchGeo, bloodPatchMat);
    bloodPatch.rotation.x = -Math.PI / 2;
    bloodPatch.rotation.z = 0.24;
    bloodPatch.position.set(0.08, 0.943, -0.04);
    const railFront = new THREE.Mesh(railSideGeo, propShared.wornSteelMat);
    railFront.position.set(0, 0.98, -0.39);
    const railBack = new THREE.Mesh(railSideGeo, propShared.wornSteelMat);
    railBack.position.set(0, 0.98, 0.39);
    // Dangling torn leather restraint straps hanging off the gurney rails
    for (const sx of [-0.36, 0.34]) {
      const strap = new THREE.Mesh(gurneyStrapGeo, strapMat);
      strap.position.set(sx, 0.72, -0.40);
      strap.rotation.set(0.12, 0, sx > 0 ? 0.16 : -0.12);
      gurney.add(strap);
    }
    const ivPole = new THREE.Mesh(ivPoleGeo, propShared.wornSteelMat);
    ivPole.position.set(-1.05, 0.96, -0.32);
    ivPole.rotation.z = 0.06;
    const ivBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10), propShared.lockerTagMat);
    ivBottle.position.set(-0.98, 1.74, -0.32);
    disposables.push(ivBottle.geometry);

    for (const lx of [-0.82, 0.82]) {
      for (const lz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(gurneyLegGeo, darkIronMat);
        leg.position.set(lx, 0.4, lz);
        const wheel = new THREE.Mesh(casterGeo, propShared.darkIronMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(lx, 0.048, lz);
        gurney.add(leg, wheel);
      }
    }
    gurney.add(frame, mattress, pillow, bloodPatch, railFront, railBack, ivPole, ivBottle);
    worldGroup.add(gurney);

    // Collector (SE): Drainage manifold pipes & red industrial valve wheel along East wall (gx=15, gz=12)
    const colPos = gridToWorld(15, 12);
    const valveGroup = new THREE.Group();
    valveGroup.position.set(colPos.x + TILE_SIZE * 0.38, yBase, colPos.z);
    const drainPipe = new THREE.Mesh(reactorPipeVGeo, pipeOxidizedMat);
    drainPipe.position.y = WALL_HEIGHT / 2;
    const wheel = new THREE.Mesh(collectorValveWheelGeo, padlockRedMat);
    wheel.position.set(-0.18, 1.32, 0);
    wheel.rotation.y = Math.PI / 2;
    const sp1 = new THREE.Mesh(valveSpokeGeo, padlockRedMat);
    sp1.position.set(-0.18, 1.32, 0);
    const sp2 = new THREE.Mesh(valveSpokeGeo, padlockRedMat);
    sp2.position.set(-0.18, 1.32, 0);
    sp2.rotation.x = Math.PI / 2;
    valveGroup.add(drainPipe, wheel, sp1, sp2);
    worldGroup.add(valveGroup);
  }

  // 14C. Dispatch Photorealistic Soviet CRT («Горизонт Ц-257») + VHS Archive Deck («Электроника ВМ-12»)
  const videoStationRig: VideoStationRig = buildSovietVhsVideoStation(
    propShared,
    disposables,
    maxAniso,
    () => buildIndustrialFieldDeskModel(propShared, disposables)
  );
  videoStationRig.root.position.set(
    VIDEO_PLAYER_STATION_POS.x,
    getFloorBaseY(VIDEO_PLAYER_STATION_POS.floor),
    VIDEO_PLAYER_STATION_POS.z
  );
  worldGroup.add(videoStationRig.root);

  // 14D. 3D World Pickups (Upgraded Sandwiches, Energy Drinks, Photorealistic Bottles, Soviet Batteries, VHS Tapes)
  const pickupRigs = new Map<string, PickupVisualRig>();
  const canBodyGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.17, 12);
  const canRimGeo = new THREE.CylinderGeometry(0.041, 0.044, 0.018, 12);

  const energyCanMat = new THREE.MeshStandardMaterial({
    color: 0x1e8f7a,
    emissive: 0x0b3d32,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.62,
  });
  const shardGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b6b45,
    emissive: 0x0a2415,
    emissiveIntensity: 0.28,
    roughness: 0.09,
    metalness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });
  disposables.push(canBodyGeo, canRimGeo, energyCanMat, shardGlassMat);

  let bottleIdx = 0;
  let tapeIdx = 0;
  for (const pk of pickups) {
    const pGroup = new THREE.Group();
    const rest = computePickupRestTransform(pk.kind, pk.gx, pk.gz, pk.floor);
    pGroup.position.set(pk.x, rest.baseY, pk.z);
    pGroup.rotation.set(rest.rotX, rest.rotY, rest.rotZ);
    if (pk.kind === 'sandwich') {
      pGroup.add(buildSovietSandwichModel(disposables, maxAniso));
    } else if (pk.kind === 'energy_drink') {
      const body = new THREE.Mesh(canBodyGeo, energyCanMat);
      const rim = new THREE.Mesh(canRimGeo, brassMat);
      rim.position.y = 0.09;
      pGroup.add(body, rim);
    } else if (pk.kind === 'bottle') {
      pGroup.add(buildSovietGlassBottleModel(disposables, maxAniso, bottleIdx++));
    } else if (pk.kind === 'battery') {
      pGroup.add(buildSovietBatteryModel(disposables, maxAniso));
    } else if (pk.kind === 'tape') {
      pGroup.add(buildVhsCassetteModel(disposables, maxAniso, tapeIdx++));
    }
    pGroup.visible = !pk.collected;
    worldGroup.add(pGroup);
    pickupRigs.set(pk.id, {
      root: pGroup,
      baseY: rest.baseY,
      restRotX: rest.rotX,
      restYaw: rest.rotY,
      restRotZ: rest.rotZ,
      kind: pk.kind,
    });
  }

  // 14D-bis. Pooled Animated Thrown/Dropped Photorealistic Bottle Projectiles & Shatter Glass Shards
  const bottlePool: BottleProjectileVisual[] = [];
  for (let i = 0; i < 4; i++) {
    const bRoot = buildSovietGlassBottleModel(disposables, maxAniso, i);
    bRoot.visible = false;
    worldGroup.add(bRoot);
    bottlePool.push({ root: bRoot, active: false });
  }

  const shardBurstGeo = new THREE.TetrahedronGeometry(0.036, 0);
  disposables.push(shardBurstGeo);
  const shardPool: GlassShardVisual[] = [];
  for (let i = 0; i < 30; i++) {
    const sm = new THREE.Mesh(shardBurstGeo, shardGlassMat);
    sm.visible = false;
    worldGroup.add(sm);
    shardPool.push({
      mesh: sm,
      active: false,
      vx: 0,
      vy: 0,
      vz: 0,
      vRotX: 0,
      vRotY: 0,
      vRotZ: 0,
      floorY: 0,
      life: 0,
    });
  }

  // 14E. 3D Interactive Distractions (Photorealistic Soviet CRT TVs, Shortwave Radios & Breakable Bottle Tables)
  const distractionRigs = new Map<string, DistractionVisualRig>();

  for (const dist of distractions) {
    if (dist.kind === 'tv') {
      const tv = buildSovietCrtTvModel(propShared, disposables, maxAniso, dist.active, {
        withCart: true,
        screenVariant: 'static',
      });
      tv.root.position.set(dist.x, getFloorBaseY(dist.floor), dist.z);
      tv.root.rotation.y = dist.yaw;
      worldGroup.add(tv.root);
      distractionRigs.set(dist.id, { root: tv.root, kind: 'tv', screenMat: tv.screenMat });
    } else if (dist.kind === 'radio') {
      const radio = buildSovietRadioModel(propShared, disposables, maxAniso, dist.active);
      radio.root.position.set(dist.x, getFloorBaseY(dist.floor), dist.z);
      radio.root.rotation.y = dist.yaw;
      worldGroup.add(radio.root);
      distractionRigs.set(dist.id, { root: radio.root, kind: 'radio', dialMat: radio.dialMat });
    } else {
      const table = buildBreakableBottleTable(propShared, disposables, maxAniso);
      table.root.position.set(dist.x, getFloorBaseY(dist.floor), dist.z);
      table.root.rotation.y = dist.yaw;
      table.intactGroup.visible = !dist.broken;
      table.shatteredGroup.visible = dist.broken;
      worldGroup.add(table.root);
      distractionRigs.set(dist.id, {
        root: table.root,
        kind: 'breakable',
        intactGroup: table.intactGroup,
        shatteredGroup: table.shatteredGroup,
      });
    }
  }

  // 15. Upgraded Soviet Explosion-Proof Caged Bulkhead Ceiling Lamps (НСП) — Multi-Part Cast Housing + Filament Glass
  const lampCanopyGeo = new THREE.CylinderGeometry(0.115, 0.148, 0.065, 12);
  const lampJunctionFlangeGeo = new THREE.CylinderGeometry(0.062, 0.072, 0.048, 10);
  const lampStemGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.12, 8);
  const lampShadeGeo = new THREE.ConeGeometry(0.245, 0.115, 16, 1, true);
  const lampShadeRimGeo = new THREE.TorusGeometry(0.242, 0.0085, 6, 16);
  const lampRingGeo = new THREE.TorusGeometry(0.114, 0.010, 6, 14);
  const lampRibGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.215, 6);
  const lampGlobeGeo = new THREE.CapsuleGeometry(0.070, 0.105, 6, 12);
  const lampCoreGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.082, 8);
  disposables.push(
    lampCanopyGeo,
    lampJunctionFlangeGeo,
    lampStemGeo,
    lampShadeGeo,
    lampShadeRimGeo,
    lampRingGeo,
    lampRibGeo,
    lampGlobeGeo,
    lampCoreGeo
  );

  const canopyMats: THREE.Matrix4[] = [];
  const flangeMats: THREE.Matrix4[] = [];
  const stemMats: THREE.Matrix4[] = [];
  const shadeMats: THREE.Matrix4[] = [];
  const shadeRimMats: THREE.Matrix4[] = [];
  const ringMats: THREE.Matrix4[] = [];
  const ribMats: THREE.Matrix4[] = [];
  const coreMats: THREE.Matrix4[] = [];

  const lampConeTex = createVolumetricConeTexture();
  const lampConeGeo = new THREE.CylinderGeometry(0.16, 1.38, 2.35, 18, 1, true);
  const lampSocketCoreMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd0,
    emissive: 0xffe0a6,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.15,
  });
  disposables.push(lampConeTex, lampConeGeo, lampSocketCoreMat);

  const lampVisuals: LampVisual[] = [];
  for (const def of lamps) {
    const yTop = getFloorBaseY(def.floor) + WALL_HEIGHT;

    // Instanced cast-iron canopy, flange, stem, enamel reflector dome + rolled rim & 6-rib dual-ring wire guard
    dummy.position.set(def.x, yTop - 0.032, def.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    canopyMats.push(dummy.matrix.clone());

    dummy.position.set(def.x, yTop - 0.082, def.z);
    dummy.updateMatrix();
    flangeMats.push(dummy.matrix.clone());

    dummy.position.set(def.x, yTop - 0.132, def.z);
    dummy.updateMatrix();
    stemMats.push(dummy.matrix.clone());

    dummy.position.set(def.x, yTop - 0.195, def.z);
    dummy.updateMatrix();
    shadeMats.push(dummy.matrix.clone());

    dummy.position.set(def.x, yTop - 0.252, def.z);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    shadeRimMats.push(dummy.matrix.clone());

    for (const ry of [yTop - 0.245, yTop - 0.345]) {
      dummy.position.set(def.x, ry, def.z);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(ry < yTop - 0.3 ? 0.94 : 1.04, ry < yTop - 0.3 ? 0.94 : 1.04, 1);
      dummy.updateMatrix();
      ringMats.push(dummy.matrix.clone());
    }
    dummy.scale.set(1, 1, 1);

    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2;
      dummy.position.set(
        def.x + Math.cos(ang) * 0.106,
        yTop - 0.295,
        def.z + Math.sin(ang) * 0.106
      );
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      ribMats.push(dummy.matrix.clone());
    }

    dummy.position.set(def.x, yTop - 0.265, def.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    coreMats.push(dummy.matrix.clone());

    const bulbMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.color,
      emissiveIntensity: def.isEmergency ? 1.95 : 1.75,
      roughness: 0.20,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
    });
    const coneMat = new THREE.MeshBasicMaterial({
      color: def.color,
      map: lampConeTex,
      transparent: true,
      opacity: def.isEmergency ? 0.048 : 0.058,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(bulbMat, coneMat);
    const globe = new THREE.Mesh(lampGlobeGeo, bulbMat);
    globe.position.set(def.x, yTop - 0.29, def.z);
    worldGroup.add(globe);

    // Subtle dusty volumetric shaft descending from each industrial bunker cage lamp
    const coneMesh = new THREE.Mesh(lampConeGeo, coneMat);
    coneMesh.position.set(def.x, yTop - 1.46, def.z);
    worldGroup.add(coneMesh);
    floorPropMeshes.push({ object: globe, floor: def.floor });
    floorPropMeshes.push({ object: coneMesh, floor: def.floor });

    lampVisuals.push({
      def,
      bulbMaterial: bulbMat,
      coneMaterial: coneMat,
      globeMesh: globe,
      coneMesh,
    });
  }

  worldGroup.add(
    makeInst(lampCanopyGeo, darkIronMat, canopyMats),
    makeInst(lampJunctionFlangeGeo, steelMat, flangeMats),
    makeInst(lampStemGeo, darkIronMat, stemMats),
    makeInst(lampShadeGeo, lampShadeMat, shadeMats),
    makeInst(lampShadeRimGeo, darkIronMat, shadeRimMats),
    makeInst(lampRingGeo, darkIronMat, ringMats),
    makeInst(lampRibGeo, darkIronMat, ribMats),
    makeInst(lampCoreGeo, lampSocketCoreMat, coreMats)
  );

  const dynamicLampPool: THREE.PointLight[] = [];
  for (let i = 0; i < 10; i++) {
    const pl = new THREE.PointLight(0xe8bc66, 7.6, 23.0, 1.38);
    pl.position.set(0, WALL_HEIGHT - 0.42, 0);
    worldGroup.add(pl);
    dynamicLampPool.push(pl);
  }

  // 15B. Boarded-up sealed dead-end passage alcoves across all 3 bunker levels
  buildBoardedDeadEndAlcoves(worldGroup, disposables, maxAniso);

  // 16. Nightmare Grotesque Stalker Rig, Pitch-Black Hallucination Silhouette & Handless Dynamo Flashlight Rig
  const stalkerRig = buildStalkerRig(disposables);
  worldGroup.add(stalkerRig.root);

  const hallucinationRig = buildHallucinationSilhouetteRig(disposables);
  worldGroup.add(hallucinationRig);

  const handsRig = buildFirstPersonHandsRig(disposables, maxAniso);

  // 17. Floating Soft-Bokeh Dust Motes across all 3 floors
  const totalW = MAP_WIDTH * TILE_SIZE;
  const totalH = MAP_HEIGHT * TILE_SIZE;
  const dustCount = 520;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const fl = i % FLOOR_COUNT;
    dustPositions[i * 3] = Math.random() * totalW;
    dustPositions[i * 3 + 1] = getFloorBaseY(fl) + 0.25 + Math.random() * (WALL_HEIGHT - 0.5);
    dustPositions[i * 3 + 2] = Math.random() * totalH;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustSprite = createSoftBokehDustTexture();
  const dustMat = new THREE.PointsMaterial({
    color: 0xd8d2c2,
    map: dustSprite,
    size: 0.062,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  worldGroup.add(dustPoints);
  disposables.push(dustGeo, dustMat, dustSprite);

  return {
    worldGroup,
    doorRigs,
    ventGrateRigs,
    lockerGroups,
    fuseRigs: fuseRigsMap,
    crateRigs: crateRigsMap,
    keyMeshes: keyMeshesMap,
    codeSafeRig,
    ventKeycardMesh,
    noteMeshes: noteMeshesMap,
    noteDesks: noteDesksMap,
    notebookGroup,
    pickupRigs,
    bottlePool,
    shardPool,
    distractionRigs,
    videoStationRig,
    breakerRig,
    exitRig,
    lampVisuals,
    dynamicLampPool,
    puddleMaterial: puddleMat,
    floorPropMeshes,
    stalkerRig,
    hallucinationRig,
    handsRig,
    dustPoints,
    disposables,
  };
}

export interface RemotePlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  flashlightLight: THREE.PointLight | null;
  beamMesh: THREE.Mesh;
  lensMat: THREE.MeshStandardMaterial;
  labelSprite: THREE.Sprite;
  skin: PlayerSkinId;
  dispose: () => void;
}

function createCallsignTexture(name: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = 'rgba(10, 13, 16, 0.86)';
  ctx.fillRect(10, 12, 236, 40);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 12, 236, 40);

  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 12, 10, 40);

  ctx.fillStyle = '#F2EFE8';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 132, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a full articulated multi-skin 3D Soviet bunker operative avatar for online co-op (up to 4 players).
 * Skins: 'engineer' | 'hazmat' | 'medic' | 'security'
 */
export function buildRemotePlayerRig(
  callsign: string,
  colorHex: string,
  isSoftwareGl: boolean,
  skin: PlayerSkinId = 'engineer'
): RemotePlayerRig {
  const localDisposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinDef = PLAYER_SKINS.find((s) => s.id === skin) ?? PLAYER_SKINS[0];
  const squadColor = new THREE.Color(colorHex);
  const suitColor = new THREE.Color(skinDef.suitColor);
  const helmetColor = new THREE.Color(skinDef.helmetColor);
  const skinAccentColor = new THREE.Color(skinDef.accentColor);

  const jacketMat = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.84, metalness: 0.08 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: skin === 'hazmat' ? suitColor : 0x1b2024,
    roughness: 0.88,
    metalness: 0.05,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.65, metalness: 0.18 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.72, metalness: 0.12 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc89e86, roughness: 0.74, metalness: 0.02 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.44, metalness: 0.28 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x12181c,
    emissive: 0x0a161b,
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.75,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: squadColor,
    emissive: squadColor,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skinAccentColor,
    emissive: skinAccentColor,
    emissiveIntensity: 0.28,
    roughness: 0.4,
  });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2a241d, roughness: 0.75, metalness: 0.2 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x3b362c, roughness: 0.88 });
  const torchMat = new THREE.MeshStandardMaterial({ color: 0x2a3035, roughness: 0.38, metalness: 0.75 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffdf99,
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe9bd,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  localDisposables.push(
    jacketMat,
    pantsMat,
    bootMat,
    gloveMat,
    skinMat,
    helmetMat,
    visorMat,
    stripeMat,
    accentMat,
    beltMat,
    packMat,
    torchMat,
    lensMat,
    beamMat
  );

  // Articulated legs with knee pads & heavy bunker boots
  const thighGeo = new THREE.CapsuleGeometry(0.088, 0.3, 6, 10);
  const shinGeo = new THREE.CapsuleGeometry(0.074, 0.3, 6, 10);
  const kneeGeo = new THREE.BoxGeometry(0.11, 0.11, 0.06);
  const bootGeo = new THREE.BoxGeometry(0.135, 0.12, 0.25);
  const pelvisGeo = new THREE.BoxGeometry(0.38, 0.18, 0.22);
  localDisposables.push(thighGeo, shinGeo, kneeGeo, bootGeo, pelvisGeo);

  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.82, 0);
  bodyGroup.add(pelvis);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.79, 0);
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.y = -0.18;
    const knee = new THREE.Mesh(kneeGeo, bootMat);
    knee.position.set(0, -0.37, -0.07);
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.y = -0.52;
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.73, -0.045);
    leg.add(thigh, knee, shin, boot);
    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Sculpted upper torso + tactical belt + collar + skin-specific vest/coat/backpack
  const chestGeo = new THREE.BoxGeometry(0.44, 0.56, 0.24);
  const shoulderPadGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const beltGeo = new THREE.BoxGeometry(0.46, 0.085, 0.27);
  const pouchGeo = new THREE.BoxGeometry(0.09, 0.12, 0.08);
  const collarGeo = new THREE.CylinderGeometry(0.095, 0.12, 0.09, 10);
  const packGeo = new THREE.BoxGeometry(0.31, 0.42, 0.16);
  const squadPatchGeo = new THREE.BoxGeometry(0.11, 0.055, 0.025);
  localDisposables.push(chestGeo, shoulderPadGeo, beltGeo, pouchGeo, collarGeo, packGeo, squadPatchGeo);

  const torso = new THREE.Mesh(chestGeo, jacketMat);
  torso.position.set(0, 1.15, 0);
  const lShoulder = new THREE.Mesh(shoulderPadGeo, jacketMat);
  lShoulder.position.set(-0.24, 1.36, 0);
  const rShoulder = new THREE.Mesh(shoulderPadGeo, jacketMat);
  rShoulder.position.set(0.24, 1.36, 0);
  const belt = new THREE.Mesh(beltGeo, beltMat);
  belt.position.set(0, 0.9, 0);
  const pouchL = new THREE.Mesh(pouchGeo, packMat);
  pouchL.position.set(-0.21, 0.89, -0.11);
  const pouchR = new THREE.Mesh(pouchGeo, packMat);
  pouchR.position.set(0.21, 0.89, -0.11);
  const collar = new THREE.Mesh(collarGeo, skin === 'hazmat' ? jacketMat : beltMat);
  collar.position.set(0, 1.45, 0);
  const pack = new THREE.Mesh(packGeo, skin === 'hazmat' ? helmetMat : packMat);
  pack.position.set(0, 1.17, 0.19);
  const squadBadge = new THREE.Mesh(squadPatchGeo, stripeMat);
  squadBadge.position.set(-0.12, 1.29, -0.125);
  bodyGroup.add(torso, lShoulder, rShoulder, belt, pouchL, pouchR, collar, pack, squadBadge);

  // Skin-specific torso gear
  if (skin === 'security') {
    const vestGeo = new THREE.BoxGeometry(0.47, 0.44, 0.28);
    const vestTrimGeo = new THREE.BoxGeometry(0.48, 0.05, 0.29);
    localDisposables.push(vestGeo, vestTrimGeo);
    const vest = new THREE.Mesh(vestGeo, bootMat);
    vest.position.set(0, 1.18, 0);
    const trim = new THREE.Mesh(vestTrimGeo, accentMat);
    trim.position.set(0, 1.3, 0);
    bodyGroup.add(vest, trim);
  } else if (skin === 'medic') {
    const coatTailGeo = new THREE.BoxGeometry(0.44, 0.28, 0.25);
    const crossHGeo = new THREE.BoxGeometry(0.14, 0.042, 0.02);
    const crossVGeo = new THREE.BoxGeometry(0.042, 0.14, 0.02);
    localDisposables.push(coatTailGeo, crossHGeo, crossVGeo);
    const coatTail = new THREE.Mesh(coatTailGeo, jacketMat);
    coatTail.position.set(0, 0.78, 0.02);
    const cH = new THREE.Mesh(crossHGeo, accentMat);
    cH.position.set(0.11, 1.26, -0.128);
    const cV = new THREE.Mesh(crossVGeo, accentMat);
    cV.position.set(0.11, 1.26, -0.128);
    bodyGroup.add(coatTail, cH, cV);
  } else if (skin === 'engineer') {
    const strapGeo = new THREE.BoxGeometry(0.055, 0.56, 0.26);
    localDisposables.push(strapGeo);
    for (const sx of [-0.14, 0.14]) {
      const strap = new THREE.Mesh(strapGeo, accentMat);
      strap.position.set(sx, 1.15, 0);
      bodyGroup.add(strap);
    }
  } else if (skin === 'hazmat') {
    const tankGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.44, 10);
    localDisposables.push(tankGeo);
    for (const sx of [-0.08, 0.08]) {
      const o2 = new THREE.Mesh(tankGeo, accentMat);
      o2.position.set(sx, 1.18, 0.22);
      bodyGroup.add(o2);
    }
  }

  // Head + Facial Structure + Skin-Specific Headgear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.49, 0);
  const neckGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.09, 8);
  const headGeo = new THREE.SphereGeometry(0.126, 14, 12);
  const eyeGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x16191c, roughness: 0.2 });
  localDisposables.push(neckGeo, headGeo, eyeGeo, eyeMat);

  const neck = new THREE.Mesh(neckGeo, skin === 'hazmat' ? jacketMat : skinMat);
  neck.position.y = 0.02;
  const head = new THREE.Mesh(headGeo, skin === 'hazmat' ? jacketMat : skinMat);
  head.position.y = 0.11;
  head.scale.set(0.95, 1.08, 0.98);
  headGroup.add(neck, head);

  if (skin === 'hazmat') {
    // Sealed NBC gas-mask hood + dark circular goggles + snout filter canister
    const hoodGeo = new THREE.SphereGeometry(0.142, 14, 12);
    const goggleGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.035, 10);
    const filterGeo = new THREE.CylinderGeometry(0.042, 0.046, 0.09, 10);
    localDisposables.push(hoodGeo, goggleGeo, filterGeo);
    const hood = new THREE.Mesh(hoodGeo, helmetMat);
    hood.position.set(0, 0.115, 0.01);
    for (const gx of [-0.045, 0.045]) {
      const gog = new THREE.Mesh(goggleGeo, visorMat);
      gog.rotation.x = Math.PI / 2;
      gog.position.set(gx, 0.13, -0.125);
      headGroup.add(gog);
    }
    const canister = new THREE.Mesh(filterGeo, bootMat);
    canister.rotation.x = Math.PI / 2 + 0.35;
    canister.position.set(0, 0.055, -0.155);
    headGroup.add(hood, canister);
  } else {
    // Visible eyes for human skins
    for (const ex of [-0.042, 0.042]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 0.13, -0.112);
      headGroup.add(eye);
    }
    if (skin === 'engineer') {
      const helmetGeo = new THREE.SphereGeometry(0.148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
      const brimGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.018, 14);
      const lampGeo = new THREE.BoxGeometry(0.06, 0.045, 0.045);
      localDisposables.push(helmetGeo, brimGeo, lampGeo);
      const helmet = new THREE.Mesh(helmetGeo, helmetMat);
      helmet.position.y = 0.12;
      const brim = new THREE.Mesh(brimGeo, helmetMat);
      brim.position.set(0, 0.13, -0.02);
      const headlamp = new THREE.Mesh(lampGeo, stripeMat);
      headlamp.position.set(0, 0.18, -0.145);
      headGroup.add(helmet, brim, headlamp);
    } else if (skin === 'medic') {
      const capGeo = new THREE.CylinderGeometry(0.128, 0.132, 0.085, 14);
      const badgeGeo = new THREE.BoxGeometry(0.05, 0.05, 0.02);
      localDisposables.push(capGeo, badgeGeo);
      const cap = new THREE.Mesh(capGeo, jacketMat);
      cap.position.y = 0.21;
      const badge = new THREE.Mesh(badgeGeo, accentMat);
      badge.position.set(0, 0.21, -0.13);
      headGroup.add(cap, badge);
    } else if (skin === 'security') {
      const capTopGeo = new THREE.CylinderGeometry(0.145, 0.128, 0.08, 14);
      const peakGeo = new THREE.BoxGeometry(0.16, 0.018, 0.12);
      const starGeo = new THREE.BoxGeometry(0.036, 0.036, 0.02);
      localDisposables.push(capTopGeo, peakGeo, starGeo);
      const capTop = new THREE.Mesh(capTopGeo, helmetMat);
      capTop.position.y = 0.21;
      const peak = new THREE.Mesh(peakGeo, bootMat);
      peak.position.set(0, 0.175, -0.145);
      peak.rotation.x = 0.2;
      const star = new THREE.Mesh(starGeo, accentMat);
      star.position.set(0, 0.21, -0.138);
      headGroup.add(capTop, peak, star);
    }
  }

  bodyGroup.add(headGroup);

  // Articulated Arms with gloved hands (right arm holds forward-pointing flashlight + cone)
  const armGeo = new THREE.CapsuleGeometry(0.058, 0.42, 6, 10);
  const handGeo = new THREE.SphereGeometry(0.056, 8, 8);
  const torchGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.22, 10);
  const lensGeo = new THREE.CircleGeometry(0.03, 10);
  const beamGeo = new THREE.ConeGeometry(0.65, 3.2, 14, 1, true);
  localDisposables.push(armGeo, handGeo, torchGeo, lensGeo, beamGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 1.35, 0);
  const lArmMesh = new THREE.Mesh(armGeo, jacketMat);
  lArmMesh.position.y = -0.22;
  const lHand = new THREE.Mesh(handGeo, gloveMat);
  lHand.position.y = -0.46;
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 1.35, 0);
  const rArmMesh = new THREE.Mesh(armGeo, jacketMat);
  rArmMesh.rotation.x = Math.PI / 2 - 0.14;
  rArmMesh.position.set(0, -0.05, -0.21);
  const rHand = new THREE.Mesh(handGeo, gloveMat);
  rHand.position.set(0, -0.04, -0.42);

  const torch = new THREE.Mesh(torchGeo, torchMat);
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0, -0.04, -0.49);

  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0, -0.04, -0.61);
  lens.rotation.y = Math.PI;

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.rotation.x = Math.PI / 2;
  beamMesh.position.set(0, -0.04, -2.22);

  rightArm.add(rArmMesh, rHand, torch, lens, beamMesh);
  bodyGroup.add(leftArm, rightArm);

  let flashlightLight: THREE.PointLight | null = null;
  if (!isSoftwareGl) {
    flashlightLight = new THREE.PointLight(0xffe7ba, 2.4, 8.5, 1.6);
    flashlightLight.position.set(0, -0.04, -1.6);
    rightArm.add(flashlightLight);
  }

  // Floating callsign badge above teammate's head
  const labelTex = createCallsignTexture(callsign, colorHex);
  const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.02, 0);
  labelSprite.scale.set(0.95, 0.24, 1);
  root.add(labelSprite);
  localDisposables.push(labelTex, labelMat);

  return {
    root,
    bodyGroup,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    flashlightLight,
    beamMesh,
    lensMat,
    labelSprite,
    skin,
    dispose: () => {
      for (const d of localDisposables) d.dispose();
    },
  };
}
