import * as THREE from 'three';
import { buildSovietBatteryModel } from './heroProps';

export interface IndustrialPropsShared {
  agedFuseMap: THREE.CanvasTexture;
  agedFuseBump: THREE.CanvasTexture;
  gunmetalMap: THREE.CanvasTexture;
  gunmetalBump: THREE.CanvasTexture;
  crateMap: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  breakerPlateMap: THREE.CanvasTexture;

  fuseCeramicMat: THREE.MeshStandardMaterial;
  fuseRibMat: THREE.MeshStandardMaterial;
  fuseEndCapMat: THREE.MeshStandardMaterial;
  fuseBladeMat: THREE.MeshStandardMaterial;
  fuseGlassMat: THREE.MeshStandardMaterial;
  fuseLinkMat: THREE.MeshStandardMaterial;

  gunmetalMat: THREE.MeshStandardMaterial;
  darkIronMat: THREE.MeshStandardMaterial;
  wornSteelMat: THREE.MeshStandardMaterial;
  porcelainMat: THREE.MeshStandardMaterial;
  crateBodyMat: THREE.MeshStandardMaterial;
  crateFrameMat: THREE.MeshStandardMaterial;
  lockerCavityMat: THREE.MeshStandardMaterial;
  lockerTagMat: THREE.MeshStandardMaterial;
  cradleLedMat: THREE.MeshStandardMaterial;
}

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Procedural 512x512 weathered, scratched, dark gunmetal-black Soviet steel texture + bump map.
 * Used across the dynamo flashlight, fuse ferrules, breaker cabinet, and locker fittings.
 */
export function createWeatheredGunmetalTextures(
  maxAniso = 4
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const rand = makeSeededRand(8117);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep charcoal-gunmetal enamel base
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, '#2a2f35');
  grad.addColorStop(0.45, '#1f2328');
  grad.addColorStop(1.0, '#16191d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed machined metal horizontal grain
  for (let y = 0; y < size; y += 2) {
    const shade = 26 + Math.floor(rand() * 20);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 8}, 0.14)`;
    ctx.fillRect(0, y, size, 1);
  }

  // Oil grime, oxidation patches & dark soot blotches
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 18;
    const kind = i % 6;
    ctx.fillStyle =
      kind === 0
        ? 'rgba(10, 11, 13, 0.16)' // dark oil smudge
        : kind === 1
          ? 'rgba(84, 52, 34, 0.09)' // faint oxidation rust pit
          : 'rgba(95, 104, 112, 0.06)'; // worn dull steel sheen
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine metallic scratches & chipped enamel wear lines revealing bare dull steel
  for (let i = 0; i < 160; i++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const len = 8 + rand() * 44;
    const ang = (rand() - 0.5) * 0.9;
    ctx.strokeStyle =
      rand() > 0.35 ? 'rgba(148, 156, 164, 0.28)' : 'rgba(182, 190, 196, 0.42)';
    ctx.lineWidth = 0.6 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Faint stamped Soviet industrial serial mark
  ctx.fillStyle = 'rgba(195, 200, 204, 0.22)';
  ctx.font = 'bold 18px "IBM Plex Mono", monospace';
  ctx.fillText('ФД-4 · 1988 · ОТК', 42, 260);

  // Matching bump map for scratches & machined grain
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const v = 120 + Math.floor(rand() * 18);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 130; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 5 + rand() * 24;
    const ang = (rand() - 0.5) * 1.0;
    bCtx.strokeStyle = rand() > 0.5 ? '#545454' : '#a8a8a8';
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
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

/**
 * Procedural aged, scorched, dark grey-black industrial Soviet high-voltage fuse ceramic texture.
 */
function createAgedFuseTextures(
  maxAniso = 4
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const rand = makeSeededRand(3391);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Aged dark graphite-slate steatite ceramic base (weathered grey-black, NOT bright yellow!)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#17191c'); // scorched soot near top ferrule
  grad.addColorStop(0.18, '#32373c');
  grad.addColorStop(0.5, '#3d4247');
  grad.addColorStop(0.82, '#2d3136');
  grad.addColorStop(1.0, '#141619'); // scorched soot near bottom ferrule
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Grime, ceramic pitting, soot & oil streaks
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 8;
    const pick = i % 5;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(12, 13, 15, 0.24)'
        : pick === 1
          ? 'rgba(92, 97, 102, 0.14)'
          : pick === 2
            ? 'rgba(72, 48, 30, 0.1)' // faint thermal tarnish
            : 'rgba(120, 124, 128, 0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark subtle machined band stripes & worn white/grey technical Soviet stencil
  ctx.fillStyle = 'rgba(16, 18, 20, 0.52)';
  ctx.fillRect(0, 92, size, 72);
  ctx.strokeStyle = 'rgba(148, 152, 156, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 94);
  ctx.lineTo(size, 94);
  ctx.moveTo(0, 162);
  ctx.lineTo(size, 162);
  ctx.stroke();

  // Faded Soviet stencil text ("ПН-2 · 380В · 100А") repeated around cylinder circumference
  ctx.fillStyle = 'rgba(202, 198, 186, 0.68)';
  ctx.font = 'bold 20px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ПН-2  380В', 64, 124);
  ctx.fillText('ПН-2  380В', 192, 124);
  ctx.fillStyle = 'rgba(166, 146, 112, 0.62)';
  ctx.font = 'bold 15px "IBM Plex Mono", monospace';
  ctx.fillText('100А · К-4', 64, 148);
  ctx.fillText('100А · К-4', 192, 148);

  // Fine surface scratches & hairline ceramic crazing
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.4 ? 'rgba(165, 170, 174, 0.2)' : 'rgba(10, 12, 14, 0.34)';
    ctx.lineWidth = 0.8 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 28);
    ctx.stroke();
  }

  // Matching ceramic grain + groove bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const v = 95 + Math.floor(rand() * 68);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  bCtx.strokeStyle = '#404040';
  bCtx.lineWidth = 2;
  bCtx.beginPath();
  bCtx.moveTo(0, 94);
  bCtx.lineTo(size, 94);
  bCtx.moveTo(0, 162);
  bCtx.lineTo(size, 162);
  bCtx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.anisotropy = maxAniso;

  return { map, bump };
}

/**
 * Procedural 512x512 weathered dark charcoal-slate & worn wood plank Soviet crate texture.
 */
function createAgedCrateTextures(
  maxAniso = 4
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const rand = makeSeededRand(5521);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Weathered dark charcoal-slate military crate planks (readable wood grain & worn edges in low light)
  ctx.fillStyle = '#383631';
  ctx.fillRect(0, 0, size, size);

  const plankCount = 5;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = 56 + (p % 3) * 8 + Math.floor(rand() * 10);
    ctx.fillStyle = `rgb(${tone + 6}, ${tone + 2}, ${tone - 3})`;
    ctx.fillRect(0, y0 + 2, size, plankH - 4);

    // Wood grain streaks
    for (let g = 0; g < 36; g++) {
      const gy = y0 + 4 + rand() * (plankH - 8);
      ctx.strokeStyle =
        rand() > 0.5 ? 'rgba(18, 18, 16, 0.28)' : 'rgba(128, 120, 108, 0.18)';
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        size * 0.33,
        gy + (rand() - 0.5) * 6,
        size * 0.66,
        gy + (rand() - 0.5) * 6,
        size,
        gy
      );
      ctx.stroke();
    }

    // Deep dark shadow groove between planks
    ctx.fillStyle = '#0c0d0d';
    ctx.fillRect(0, y0, size, 4);
    ctx.fillStyle = 'rgba(110, 108, 100, 0.14)';
    ctx.fillRect(0, y0 + 4, size, 2);
  }

  // Moisture stains, grime & soot around bottom & corners
  const dampGrad = ctx.createLinearGradient(0, size * 0.55, 0, size);
  dampGrad.addColorStop(0, 'rgba(10, 11, 10, 0)');
  dampGrad.addColorStop(1, 'rgba(8, 9, 8, 0.55)');
  ctx.fillStyle = dampGrad;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);

  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(14, 15, 14, 0.18)' : 'rgba(86, 62, 42, 0.08)';
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faded industrial stencil marking
  ctx.fillStyle = 'rgba(196, 192, 178, 0.32)';
  ctx.font = 'bold 34px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('К-4 · 380В', size * 0.5, size * 0.47);
  ctx.font = 'bold 20px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(176, 148, 96, 0.28)';
  ctx.fillText('СПЕЦГРУЗ · ОПАСНО', size * 0.5, size * 0.58);

  // Matching plank-seam + wood grain bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#868686';
  bCtx.fillRect(0, 0, 256, 256);
  const bpH = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    bCtx.fillStyle = '#1f1f1f';
    bCtx.fillRect(0, p * bpH, 256, 4);
    for (let g = 0; g < 20; g++) {
      const gy = p * bpH + 5 + rand() * (bpH - 8);
      bCtx.strokeStyle = rand() > 0.5 ? '#686868' : '#a0a0a0';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(0, gy);
      bCtx.lineTo(256, gy);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = maxAniso;

  return { map, bump };
}

/**
 * Procedural weathered Soviet industrial blue-slate steel locker texture + bump map
 * with chipped enamel, edge rust, rivet dots, oil wear around latch & crisp Cyrillic stencil.
 */
function createAgedLockerTextures(
  lockerNumber: number,
  maxAniso = 4
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const rand = makeSeededRand(9100 + lockerNumber * 137);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Authentic aged Soviet workshop blue-grey / slate-olive hammer-tone steel enamel
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#36444b');
  grad.addColorStop(0.38, '#2d393f');
  grad.addColorStop(0.78, '#232c31');
  grad.addColorStop(1.0, '#1a1e20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Hammer-tone subtle mottled paint speckle
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 3.2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 152, 162, 0.055)' : 'rgba(12, 16, 18, 0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical damp grime streaks & condensation trails from top cornice & louvers
  for (let i = 0; i < 64; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.78;
    const len = 36 + rand() * 155;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(10, 12, 14, 0.24)' : 'rgba(92, 52, 28, 0.15)';
    ctx.fillRect(x, y, 1.4 + rand() * 3.6, len);
  }

  // Chipped paint patches & rust flaking along damp lower edge & perimeter seams
  for (let i = 0; i < 185; i++) {
    const edgeCluster = i < 75;
    const x = edgeCluster
      ? rand() < 0.5
        ? rand() * 26
        : w - rand() * 26
      : rand() * w;
    const y = edgeCluster
      ? rand() * h
      : h * 0.74 + rand() * (h * 0.26);
    const r = 2 + rand() * 11;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(108, 52, 24, 0.28)'
        : i % 3 === 1
          ? 'rgba(64, 34, 20, 0.3)'
          : 'rgba(24, 20, 18, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bare-metal scratches & greasy hand wear around the right-hand latch area
  for (let i = 0; i < 55; i++) {
    const x = w * 0.74 + (rand() - 0.5) * 52;
    const y = h * 0.49 + (rand() - 0.5) * 68;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(176, 184, 188, 0.34)' : 'rgba(98, 56, 30, 0.26)';
    ctx.lineWidth = 0.7 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 20, y + (rand() - 0.5) * 20);
    ctx.stroke();
  }

  // Recessed stamped inner door panel shadow line
  ctx.strokeStyle = 'rgba(8, 10, 12, 0.72)';
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = 'rgba(148, 166, 174, 0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Subtle horizontal faded Soviet safety stripe across lower mid-door
  ctx.fillStyle = 'rgba(156, 134, 72, 0.14)';
  ctx.fillRect(16, 326, w - 32, 10);

  // Crisp stenciled Soviet industrial locker classification + number
  const numStr = lockerNumber < 10 ? `0${lockerNumber}` : `${lockerNumber}`;
  ctx.fillStyle = 'rgba(210, 208, 196, 0.52)';
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ШРМ-${numStr}`, w * 0.5, 196);
  ctx.fillStyle = 'rgba(170, 174, 168, 0.32)';
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.fillText('ОБЪЕКТ 4 · ИНВ.', w * 0.5, 214);

  // Matching procedural bump map for panel bevel, rivets, and rust pitting
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, w, h);
  bCtx.strokeStyle = '#323232';
  bCtx.lineWidth = 8;
  bCtx.strokeRect(4, 4, w - 8, h - 8);
  bCtx.strokeStyle = '#bdbdbd';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(12, 12, w - 24, h - 24);

  // Corner weld/rivet dimples
  bCtx.fillStyle = '#d8d8d8';
  for (const rx of [18, w - 18]) {
    for (let ry = 26; ry < h - 20; ry += 56) {
      bCtx.beginPath();
      bCtx.arc(rx, ry, 2.6, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  // Rust pitting micro-texture along lower base
  for (let i = 0; i < 140; i++) {
    bCtx.fillStyle = i % 2 === 0 ? '#5a5a5a' : '#a8a8a8';
    bCtx.fillRect(rand() * w, h * 0.72 + rand() * (h * 0.28), 3, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = maxAniso;
  return { map, bump };
}

/**
 * High-voltage Soviet breaker warning & diagram plate texture.
 */
function createBreakerPlateTexture(maxAniso = 4): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1f22';
  ctx.fillRect(0, 0, w, h);

  // Worn oxidized yellow-black diagonal hazard band at top/bottom
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, 16);
  ctx.rect(0, h - 16, w, 16);
  ctx.clip();
  ctx.fillStyle = '#8b6d2c';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#14171a';
  for (let x = -h; x < w + h; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 13, 0);
    ctx.lineTo(x - 12, h);
    ctx.lineTo(x - 25, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(140, 146, 150, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#d4cfc2';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('380В · ОПАСНО', w / 2, 56);
  ctx.fillStyle = '#9c988e';
  ctx.font = '14px "IBM Plex Mono", monospace';
  ctx.fillText('ЩИТ ПН-2 · КОРПУС-4', w / 2, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Creates shared PBR materials & procedural textures for all upgraded Soviet industrial props.
 */
export function createIndustrialPropsShared(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>
): IndustrialPropsShared {
  const fuseTex = createAgedFuseTextures(maxAniso);
  const gunTex = createWeatheredGunmetalTextures(maxAniso);
  const crateTex = createAgedCrateTextures(maxAniso);
  const breakerPlateMap = createBreakerPlateTexture(maxAniso);

  const fuseCeramicMat = new THREE.MeshStandardMaterial({
    map: fuseTex.map,
    bumpMap: fuseTex.bump,
    bumpScale: 0.008,
    color: 0xd0d4d8,
    roughness: 0.78,
    metalness: 0.08,
  });
  const fuseRibMat = new THREE.MeshStandardMaterial({
    color: 0x262a2e,
    bumpMap: fuseTex.bump,
    bumpScale: 0.006,
    roughness: 0.74,
    metalness: 0.14,
  });
  const fuseEndCapMat = new THREE.MeshStandardMaterial({
    map: gunTex.map,
    bumpMap: gunTex.bump,
    bumpScale: 0.005,
    color: 0x565d64,
    roughness: 0.44,
    metalness: 0.82,
  });
  // Oxidized tarnished dark bronze-iron knife-blade contacts
  const fuseBladeMat = new THREE.MeshStandardMaterial({
    map: gunTex.map,
    color: 0x7a7062,
    roughness: 0.34,
    metalness: 0.88,
  });
  const fuseGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1a2024,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
  });
  // Subtle dim warm copper filament/indicator inside the sight slit (industrial, NOT bright arcade yellow!)
  const fuseLinkMat = new THREE.MeshStandardMaterial({
    color: 0xb08048,
    emissive: 0x6b3e12,
    emissiveIntensity: 0.65,
    roughness: 0.32,
    metalness: 0.75,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    map: gunTex.map,
    bumpMap: gunTex.bump,
    bumpScale: 0.006,
    color: 0xb6bec6,
    roughness: 0.48,
    metalness: 0.76,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    map: gunTex.map,
    bumpMap: gunTex.bump,
    bumpScale: 0.005,
    color: 0x4b5157,
    roughness: 0.52,
    metalness: 0.72,
  });
  const wornSteelMat = new THREE.MeshStandardMaterial({
    map: gunTex.map,
    bumpMap: gunTex.bump,
    bumpScale: 0.004,
    color: 0x868f98,
    roughness: 0.38,
    metalness: 0.85,
  });
  const porcelainMat = new THREE.MeshStandardMaterial({
    color: 0x404448,
    bumpMap: fuseTex.bump,
    bumpScale: 0.004,
    roughness: 0.56,
    metalness: 0.06,
  });

  const crateBodyMat = new THREE.MeshStandardMaterial({
    map: crateTex.map,
    bumpMap: crateTex.bump,
    bumpScale: 0.015,
    color: 0xe6e0d4,
    roughness: 0.84,
    metalness: 0.05,
  });
  const crateFrameMat = new THREE.MeshStandardMaterial({
    map: crateTex.map,
    bumpMap: crateTex.bump,
    bumpScale: 0.011,
    color: 0xa6a094,
    roughness: 0.86,
    metalness: 0.07,
  });
  const lockerCavityMat = new THREE.MeshStandardMaterial({
    color: 0x07090b,
    roughness: 0.96,
    metalness: 0.1,
  });
  const lockerTagMat = new THREE.MeshStandardMaterial({
    color: 0xa49b84,
    roughness: 0.85,
    metalness: 0.04,
  });
  const cradleLedMat = new THREE.MeshStandardMaterial({
    color: 0xc28a38,
    emissive: 0x945b14,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.2,
  });

  disposables.push(
    fuseTex.map,
    fuseTex.bump,
    gunTex.map,
    gunTex.bump,
    crateTex.map,
    crateTex.bump,
    breakerPlateMap,
    fuseCeramicMat,
    fuseRibMat,
    fuseEndCapMat,
    fuseBladeMat,
    fuseGlassMat,
    fuseLinkMat,
    gunmetalMat,
    darkIronMat,
    wornSteelMat,
    porcelainMat,
    crateBodyMat,
    crateFrameMat,
    lockerCavityMat,
    lockerTagMat,
    cradleLedMat
  );

  return {
    agedFuseMap: fuseTex.map,
    agedFuseBump: fuseTex.bump,
    gunmetalMap: gunTex.map,
    gunmetalBump: gunTex.bump,
    crateMap: crateTex.map,
    crateBump: crateTex.bump,
    breakerPlateMap,
    fuseCeramicMat,
    fuseRibMat,
    fuseEndCapMat,
    fuseBladeMat,
    fuseGlassMat,
    fuseLinkMat,
    gunmetalMat,
    darkIronMat,
    wornSteelMat,
    porcelainMat,
    crateBodyMat,
    crateFrameMat,
    lockerCavityMat,
    lockerTagMat,
    cradleLedMat,
  };
}

/**
 * Builds an aged, photorealistic Soviet high-voltage industrial knife-blade fuse (ПН-2 · 100А · 380В).
 * Features a LatheGeometry ribbed steatite-porcelain cartridge, oxidized brass ferrules,
 * beveled solid copper knife blades, hex anchor bolts, and recessed quartz sight-glass with coiled link.
 */
export function buildAgedIndustrialFuseModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  orientation: 'horizontal' | 'vertical',
  scale = 1.0
): THREE.Group {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();

  // 1) LatheGeometry ribbed steatite-porcelain cartridge with authentic Soviet insulator ridges
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.056, -0.126),
    new THREE.Vector2(0.064, -0.122),
    new THREE.Vector2(0.064, -0.092),
    new THREE.Vector2(0.074, -0.084),
    new THREE.Vector2(0.074, -0.068),
    new THREE.Vector2(0.063, -0.06),
    new THREE.Vector2(0.063, -0.014),
    new THREE.Vector2(0.075, -0.008),
    new THREE.Vector2(0.075, 0.008),
    new THREE.Vector2(0.063, 0.014),
    new THREE.Vector2(0.063, 0.06),
    new THREE.Vector2(0.074, 0.068),
    new THREE.Vector2(0.074, 0.084),
    new THREE.Vector2(0.064, 0.092),
    new THREE.Vector2(0.064, 0.122),
    new THREE.Vector2(0.056, 0.126),
  ];
  const barrelGeo = new THREE.LatheGeometry(lathePts, 20);
  // 2) Heavy oxidized brass/cast-iron end ferrules & stepped shoulder rings
  const ferruleGeo = new THREE.CylinderGeometry(0.072, 0.069, 0.052, 16);
  const collarGeo = new THREE.CylinderGeometry(0.076, 0.076, 0.014, 16);
  // 3) Flanged contact backing plates + beveled solid copper knife-blade lugs
  const flangeGeo = new THREE.BoxGeometry(0.096, 0.015, 0.072);
  const bladeGeo = new THREE.BoxGeometry(0.015, 0.074, 0.058);
  const bladeTipGeo = new THREE.BoxGeometry(0.011, 0.014, 0.044);
  const boltGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 0.014, 6);
  // 4) Recessed sight-glass window + internal coiled copper fusible link & quartz filler
  const windowFrameGeo = new THREE.BoxGeometry(0.032, 0.104, 0.018);
  const windowGlassGeo = new THREE.BoxGeometry(0.02, 0.084, 0.012);
  const linkWireGeo = new THREE.CylinderGeometry(0.0038, 0.0038, 0.076, 6);
  const linkBeadGeo = new THREE.SphereGeometry(0.0075, 8, 8);

  const copperBladeMat = new THREE.MeshStandardMaterial({
    color: 0xc2763e,
    roughness: 0.28,
    metalness: 0.9,
  });
  const glassInspectMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce8e4,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
  });

  disposables.push(
    barrelGeo,
    ferruleGeo,
    collarGeo,
    flangeGeo,
    bladeGeo,
    bladeTipGeo,
    boltGeo,
    windowFrameGeo,
    windowGlassGeo,
    linkWireGeo,
    linkBeadGeo,
    copperBladeMat,
    glassInspectMat
  );

  const barrel = new THREE.Mesh(barrelGeo, shared.fuseCeramicMat);
  bodyRoot.add(barrel);

  // Front recessed sight-glass inspection slot showing internal copper fusible link + solder bead
  const winFrame = new THREE.Mesh(windowFrameGeo, shared.darkIronMat);
  winFrame.position.set(0, 0, 0.065);
  const winGlass = new THREE.Mesh(windowGlassGeo, glassInspectMat);
  winGlass.position.set(0, 0, 0.071);
  const linkWire = new THREE.Mesh(linkWireGeo, copperBladeMat);
  linkWire.position.set(0, 0, 0.067);
  const linkBead = new THREE.Mesh(linkBeadGeo, shared.fuseLinkMat);
  linkBead.position.set(0, 0, 0.068);
  bodyRoot.add(winFrame, winGlass, linkWire, linkBead);

  // Top & bottom oxidized ferrules, bolted flanges, and beveled copper knife-blade contacts
  for (const dir of [-1, 1]) {
    const ferrule = new THREE.Mesh(ferruleGeo, shared.fuseEndCapMat);
    ferrule.position.y = dir * 0.148;
    const collar = new THREE.Mesh(collarGeo, shared.darkIronMat);
    collar.position.y = dir * 0.122;
    const flange = new THREE.Mesh(flangeGeo, shared.fuseEndCapMat);
    flange.position.y = dir * 0.179;
    const blade = new THREE.Mesh(bladeGeo, copperBladeMat);
    blade.position.y = dir * 0.218;
    const tip = new THREE.Mesh(bladeTipGeo, copperBladeMat);
    tip.position.y = dir * 0.258;
    bodyRoot.add(ferrule, collar, flange, blade, tip);

    for (const bx of [-0.034, 0.034]) {
      for (const bz of [-0.022, 0.022]) {
        const bolt = new THREE.Mesh(boltGeo, shared.wornSteelMat);
        bolt.position.set(bx, dir * 0.186, bz);
        bodyRoot.add(bolt);
      }
    }
  }

  if (orientation === 'horizontal') {
    bodyRoot.rotation.z = Math.PI / 2;
    bodyRoot.rotation.x = -0.58;
  }

  bodyRoot.scale.setScalar(scale);
  group.add(bodyRoot);
  return group;
}

/**
 * Builds a premium multi-part weathered Soviet industrial supply crate (0.72 x 0.68 x 0.72, grounded y=0).
 * Optionally mounts a dark-iron insulated fuse cradle tray on top for pickable fuses.
 */
export function buildIndustrialCrateModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  withFuseCradle = false
): THREE.Group {
  const group = new THREE.Group();

  // Recessed main planked crate core
  const coreGeo = new THREE.BoxGeometry(0.65, 0.58, 0.65);
  const lidGeo = new THREE.BoxGeometry(0.73, 0.065, 0.73);
  const postGeo = new THREE.BoxGeometry(0.075, 0.62, 0.075);
  const railHGeo = new THREE.BoxGeometry(0.72, 0.068, 0.055);
  const railSideGeo = new THREE.BoxGeometry(0.055, 0.068, 0.72);
  const braceGeo = new THREE.BoxGeometry(0.72, 0.052, 0.026);
  const cornerMetalGeo = new THREE.BoxGeometry(0.095, 0.095, 0.095);
  const strapGeo = new THREE.BoxGeometry(0.74, 0.026, 0.018);
  const claspGeo = new THREE.BoxGeometry(0.055, 0.11, 0.028);
  const handleBarGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8);
  const handleMountGeo = new THREE.BoxGeometry(0.032, 0.05, 0.04);

  disposables.push(
    coreGeo,
    lidGeo,
    postGeo,
    railHGeo,
    railSideGeo,
    braceGeo,
    cornerMetalGeo,
    strapGeo,
    claspGeo,
    handleBarGeo,
    handleMountGeo
  );

  const core = new THREE.Mesh(coreGeo, shared.crateBodyMat);
  core.position.y = 0.31;
  group.add(core);

  // Heavy slatted overhanging lid
  const lid = new THREE.Mesh(lidGeo, shared.crateFrameMat);
  lid.position.y = 0.648;
  group.add(lid);

  // 4 corner structural timber posts
  for (const cx of [-0.32, 0.32]) {
    for (const cz of [-0.32, 0.32]) {
      const post = new THREE.Mesh(postGeo, shared.crateFrameMat);
      post.position.set(cx, 0.31, cz);
      group.add(post);
    }
  }

  // Top & bottom perimeter frame rails + blackened iron edge straps
  for (const ry of [0.04, 0.59]) {
    for (const cz of [-0.33, 0.33]) {
      const rail = new THREE.Mesh(railHGeo, shared.crateFrameMat);
      rail.position.set(0, ry, cz);
      group.add(rail);
    }
    for (const cx of [-0.33, 0.33]) {
      const rail = new THREE.Mesh(railSideGeo, shared.crateFrameMat);
      rail.position.set(cx, ry, 0);
      group.add(rail);
    }
  }

  // Diagonal reinforcement timber cross-braces on front & back faces
  for (const cz of [-0.332, 0.332]) {
    const brace = new THREE.Mesh(braceGeo, shared.crateFrameMat);
    brace.position.set(0, 0.315, cz);
    brace.rotation.z = cz > 0 ? 0.72 : -0.72;
    group.add(brace);

    const strap = new THREE.Mesh(strapGeo, shared.darkIronMat);
    strap.position.set(0, 0.65, cz * 1.07);
    group.add(strap);
  }

  // 8 blackened iron reinforced corner brackets
  for (const cx of [-0.328, 0.328]) {
    for (const cz of [-0.328, 0.328]) {
      for (const cy of [0.048, 0.648]) {
        const bracket = new THREE.Mesh(cornerMetalGeo, shared.darkIronMat);
        bracket.position.set(cx, cy, cz);
        group.add(bracket);
      }
    }
  }

  // Front metal toggle clasps securing the crate lid
  for (const lx of [-0.19, 0.19]) {
    const clasp = new THREE.Mesh(claspGeo, shared.wornSteelMat);
    clasp.position.set(lx, 0.61, 0.365);
    group.add(clasp);
  }

  // Heavy dark-iron drop-bail side carry handles (left & right faces)
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(handleBarGeo, shared.wornSteelMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(side * 0.372, 0.36, 0);
    const m1 = new THREE.Mesh(handleMountGeo, shared.darkIronMat);
    m1.position.set(side * 0.355, 0.375, -0.09);
    const m2 = new THREE.Mesh(handleMountGeo, shared.darkIronMat);
    m2.position.set(side * 0.355, 0.375, 0.09);
    group.add(bar, m1, m2);
  }

  if (withFuseCradle) {
    // Insulated dark-iron & porcelain fuse resting tray mounted cleanly on the crate lid
    const trayBaseGeo = new THREE.BoxGeometry(0.56, 0.036, 0.3);
    const trayRimGeo = new THREE.BoxGeometry(0.58, 0.024, 0.024);
    const cradleJawGeo = new THREE.BoxGeometry(0.032, 0.062, 0.15);
    const pilotGeo = new THREE.SphereGeometry(0.015, 8, 8);
    disposables.push(trayBaseGeo, trayRimGeo, cradleJawGeo, pilotGeo);

    const trayBase = new THREE.Mesh(trayBaseGeo, shared.darkIronMat);
    trayBase.position.y = 0.698;
    group.add(trayBase);

    for (const rz of [-0.145, 0.145]) {
      const rim = new THREE.Mesh(trayRimGeo, shared.wornSteelMat);
      rim.position.set(0, 0.715, rz);
      group.add(rim);
    }

    for (const jx of [-0.165, 0.165]) {
      const jaw = new THREE.Mesh(cradleJawGeo, shared.porcelainMat);
      jaw.position.set(jx, 0.735, 0);
      group.add(jaw);
    }

    // Subtle dim amber inspection diode on tray corner so fuse crates read naturally in dark corridors
    const pilot = new THREE.Mesh(pilotGeo, shared.cradleLedMat);
    pilot.position.set(0.24, 0.722, 0.11);
    group.add(pilot);
  }

  return group;
}

export interface SearchableCrateRig {
  root: THREE.Group;
  lidPivot: THREE.Group;
  batteryGroup: THREE.Group;
}

/**
 * Builds an interactive weathered Soviet supply crate with a real hinged opening lid,
 * dark interior cavity, and a vintage Soviet "Элемент-373" battery resting inside when present.
 */
export function buildSearchableCrateRig(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>
): SearchableCrateRig {
  const root = new THREE.Group();

  const floorGeo = new THREE.BoxGeometry(0.64, 0.05, 0.64);
  const wallFBGeo = new THREE.BoxGeometry(0.66, 0.56, 0.045);
  const wallLRGeo = new THREE.BoxGeometry(0.045, 0.56, 0.62);
  const postGeo = new THREE.BoxGeometry(0.075, 0.6, 0.075);
  const railHGeo = new THREE.BoxGeometry(0.72, 0.064, 0.052);
  const railSideGeo = new THREE.BoxGeometry(0.052, 0.064, 0.72);
  const braceGeo = new THREE.BoxGeometry(0.68, 0.048, 0.024);
  const cornerMetalGeo = new THREE.BoxGeometry(0.092, 0.092, 0.092);
  const handleBarGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8);
  const lidGeo = new THREE.BoxGeometry(0.73, 0.062, 0.73);
  const lidRimGeo = new THREE.BoxGeometry(0.74, 0.026, 0.022);
  const claspGeo = new THREE.BoxGeometry(0.055, 0.105, 0.026);
  const hingeGeo = new THREE.BoxGeometry(0.065, 0.05, 0.036);

  // Vintage Soviet battery cells inside crate (hidden when empty or already collected)
  const batCellGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.2, 12);
  const batBandGeo = new THREE.CylinderGeometry(0.057, 0.057, 0.048, 12);
  const batCapGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.024, 10);
  const batCasingMat = new THREE.MeshStandardMaterial({
    color: 0x246b4c,
    emissive: 0x0f3322,
    emissiveIntensity: 0.48,
    roughness: 0.36,
    metalness: 0.35,
  });
  const batBandMat = new THREE.MeshStandardMaterial({
    color: 0xdca83c,
    emissive: 0x6b4710,
    emissiveIntensity: 0.58,
    roughness: 0.32,
    metalness: 0.25,
  });

  disposables.push(
    floorGeo,
    wallFBGeo,
    wallLRGeo,
    postGeo,
    railHGeo,
    railSideGeo,
    braceGeo,
    cornerMetalGeo,
    handleBarGeo,
    lidGeo,
    lidRimGeo,
    claspGeo,
    hingeGeo,
    batCellGeo,
    batBandGeo,
    batCapGeo,
    batCasingMat,
    batBandMat
  );

  const floor = new THREE.Mesh(floorGeo, shared.lockerCavityMat);
  floor.position.y = 0.06;
  root.add(floor);

  for (const cz of [-0.31, 0.31]) {
    const wall = new THREE.Mesh(wallFBGeo, shared.crateBodyMat);
    wall.position.set(0, 0.31, cz);
    root.add(wall);
    const brace = new THREE.Mesh(braceGeo, shared.crateFrameMat);
    brace.position.set(0, 0.31, cz * 1.07);
    brace.rotation.z = cz > 0 ? 0.72 : -0.72;
    root.add(brace);
  }
  for (const cx of [-0.31, 0.31]) {
    const wall = new THREE.Mesh(wallLRGeo, shared.crateBodyMat);
    wall.position.set(cx, 0.31, 0);
    root.add(wall);
    const bar = new THREE.Mesh(handleBarGeo, shared.wornSteelMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(cx * 1.19, 0.35, 0);
    root.add(bar);
  }

  for (const cx of [-0.32, 0.32]) {
    for (const cz of [-0.32, 0.32]) {
      const post = new THREE.Mesh(postGeo, shared.crateFrameMat);
      post.position.set(cx, 0.31, cz);
      const botB = new THREE.Mesh(cornerMetalGeo, shared.darkIronMat);
      botB.position.set(cx * 1.02, 0.048, cz * 1.02);
      const topB = new THREE.Mesh(cornerMetalGeo, shared.darkIronMat);
      topB.position.set(cx * 1.02, 0.58, cz * 1.02);
      root.add(post, botB, topB);
    }
  }
  for (const ry of [0.04, 0.56]) {
    for (const cz of [-0.33, 0.33]) {
      const rail = new THREE.Mesh(railHGeo, shared.crateFrameMat);
      rail.position.set(0, ry, cz);
      root.add(rail);
    }
    for (const cx of [-0.33, 0.33]) {
      const rail = new THREE.Mesh(railSideGeo, shared.crateFrameMat);
      rail.position.set(cx, ry, 0);
      root.add(rail);
    }
  }

  for (const hx of [-0.2, 0.2]) {
    const hinge = new THREE.Mesh(hingeGeo, shared.wornSteelMat);
    hinge.position.set(hx, 0.61, -0.358);
    root.add(hinge);
  }

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.615, -0.355);
  const lidMesh = new THREE.Mesh(lidGeo, shared.crateFrameMat);
  lidMesh.position.set(0, 0.025, 0.355);
  lidPivot.add(lidMesh);
  for (const rz of [0.005, 0.705]) {
    const strap = new THREE.Mesh(lidRimGeo, shared.darkIronMat);
    strap.position.set(0, 0.03, rz);
    lidPivot.add(strap);
  }
  for (const lx of [-0.19, 0.19]) {
    const clasp = new THREE.Mesh(claspGeo, shared.wornSteelMat);
    clasp.position.set(lx, -0.015, 0.72);
    lidPivot.add(clasp);
  }
  root.add(lidPivot);

  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(0, 0.36, 0);
  const shelf = new THREE.Mesh(floorGeo, shared.crateBodyMat);
  shelf.scale.set(0.88, 0.6, 0.88);
  shelf.position.y = -0.03;
  batteryGroup.add(shelf);

  // Authentic pair of 1989 Soviet «ЭЛЕМЕНТ 373» D-cell batteries inside the crate
  const bat1 = buildSovietBatteryModel(disposables, 4);
  bat1.scale.setScalar(1.25);
  bat1.position.set(-0.082, 0.092, -0.015);
  bat1.rotation.y = 0.4;

  const bat2 = buildSovietBatteryModel(disposables, 4);
  bat2.scale.setScalar(1.25);
  bat2.position.set(0.085, 0.056, 0.035);
  bat2.rotation.set(0, 0.38, Math.PI / 2);

  batteryGroup.add(bat1, bat2);
  root.add(batteryGroup);

  return { root, lidPivot, batteryGroup };
}

/**
 * Builds an aged, multi-part Soviet industrial steel hiding locker (0.92 x 2.24 x 0.68 footprint, y=0).
 * Preserves exact facing direction (-Z front door) and dimensions so hiding mechanics stay 100% synced.
 */
export function buildIndustrialLockerModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  lockerNumber: number,
  maxAniso: number
): THREE.Group {
  const group = new THREE.Group();

  const lockerTextures = createAgedLockerTextures(lockerNumber, maxAniso);
  const lockerSteelMat = new THREE.MeshStandardMaterial({
    map: lockerTextures.map,
    bumpMap: lockerTextures.bump,
    bumpScale: 0.015,
    color: 0xd6dde0,
    roughness: 0.5,
    metalness: 0.64,
  });
  const rustTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c24,
    bumpMap: shared.gunmetalBump,
    bumpScale: 0.014,
    roughness: 0.76,
    metalness: 0.52,
  });
  disposables.push(lockerTextures.map, lockerTextures.bump, lockerSteelMat, rustTrimMat);

  // 1) Heavy welded corner feet + recessed anti-damp plinth skirt
  const plinthGeo = new THREE.BoxGeometry(0.92, 0.1, 0.66);
  const kickRecessGeo = new THREE.BoxGeometry(0.82, 0.08, 0.05);
  const footGeo = new THREE.BoxGeometry(0.085, 0.055, 0.085);
  // 2) Main steel cabinet body, corner angle-iron framing & sloped Soviet anti-dust top hood
  const bodyGeo = new THREE.BoxGeometry(0.92, 2.04, 0.66);
  const cornerPostGeo = new THREE.BoxGeometry(0.042, 2.06, 0.042);
  const corniceGeo = new THREE.BoxGeometry(0.96, 0.045, 0.7);
  const dustHoodGeo = new THREE.BoxGeometry(0.92, 0.11, 0.62);
  const sideRibGeo = new THREE.BoxGeometry(0.02, 1.9, 0.048);
  // 3) Inset steel door leaf, raised reinforcement bead & dark perimeter gap seam
  const doorGapGeo = new THREE.BoxGeometry(0.84, 1.98, 0.02);
  const doorLeafGeo = new THREE.BoxGeometry(0.8, 1.94, 0.036);
  const doorBeadHGeo = new THREE.BoxGeometry(0.74, 0.022, 0.014);
  const doorBeadVGeo = new THREE.BoxGeometry(0.022, 1.88, 0.014);
  // 4) 3 external heavy steel barrel hinges + weld tabs along left door edge
  const hingeBarrelGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.098, 8);
  const hingePinGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.118, 6);
  const hingePlateGeo = new THREE.BoxGeometry(0.042, 0.084, 0.016);
  // 5) Upper (6 slats) & lower (4 slats) 3D recessed louver ventilation banks with side frames
  const louverWellUpperGeo = new THREE.BoxGeometry(0.58, 0.38, 0.024);
  const louverWellLowerGeo = new THREE.BoxGeometry(0.58, 0.26, 0.024);
  const louverFrameHGeo = new THREE.BoxGeometry(0.62, 0.022, 0.032);
  const louverFrameVUpperGeo = new THREE.BoxGeometry(0.022, 0.4, 0.032);
  const louverFrameVLowerGeo = new THREE.BoxGeometry(0.022, 0.28, 0.032);
  const louverSlatGeo = new THREE.BoxGeometry(0.56, 0.034, 0.028);
  // 6) Riveted stamped steel nameplate / inventory card holder
  const tagFrameGeo = new THREE.BoxGeometry(0.25, 0.095, 0.018);
  const tagCardGeo = new THREE.BoxGeometry(0.2, 0.064, 0.022);
  // 7) Recessed industrial latch pocket, lock cylinder, vertical locking rod, L-handle & padlock staple
  const pocketGeo = new THREE.BoxGeometry(0.115, 0.27, 0.026);
  const pocketRimGeo = new THREE.BoxGeometry(0.132, 0.288, 0.014);
  const lockRodGeo = new THREE.CylinderGeometry(0.009, 0.009, 1.56, 6);
  const lockKeyholeGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.024, 8);
  const handlePostGeo = new THREE.BoxGeometry(0.022, 0.024, 0.056);
  const handleBarGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.155, 8);
  const haspGeo = new THREE.BoxGeometry(0.048, 0.022, 0.044);
  const rivetGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);

  disposables.push(
    plinthGeo,
    kickRecessGeo,
    footGeo,
    bodyGeo,
    cornerPostGeo,
    corniceGeo,
    dustHoodGeo,
    sideRibGeo,
    doorGapGeo,
    doorLeafGeo,
    doorBeadHGeo,
    doorBeadVGeo,
    hingeBarrelGeo,
    hingePinGeo,
    hingePlateGeo,
    louverWellUpperGeo,
    louverWellLowerGeo,
    louverFrameHGeo,
    louverFrameVUpperGeo,
    louverFrameVLowerGeo,
    louverSlatGeo,
    tagFrameGeo,
    tagCardGeo,
    pocketGeo,
    pocketRimGeo,
    lockRodGeo,
    lockKeyholeGeo,
    handlePostGeo,
    handleBarGeo,
    haspGeo,
    rivetGeo
  );

  const plinth = new THREE.Mesh(plinthGeo, rustTrimMat);
  plinth.position.y = 0.075;
  const kickRecess = new THREE.Mesh(kickRecessGeo, shared.lockerCavityMat);
  kickRecess.position.set(0, 0.055, -0.325);
  group.add(plinth, kickRecess);

  for (const fx of [-0.41, 0.41]) {
    for (const fz of [-0.28, 0.28]) {
      const foot = new THREE.Mesh(footGeo, shared.darkIronMat);
      foot.position.set(fx, 0.028, fz);
      group.add(foot);
    }
  }

  const body = new THREE.Mesh(bodyGeo, lockerSteelMat);
  body.position.y = 1.14;
  const cornice = new THREE.Mesh(corniceGeo, shared.darkIronMat);
  cornice.position.y = 2.18;
  // Classic angled Soviet locker dust-cap crown sloping slightly down toward front (-Z)
  const dustHood = new THREE.Mesh(dustHoodGeo, lockerSteelMat);
  dustHood.position.set(0, 2.235, 0.02);
  dustHood.rotation.x = 0.14;
  group.add(body, cornice, dustHood);

  // Heavy welded steel angle-iron corner posts
  for (const cx of [-0.452, 0.452]) {
    for (const cz of [-0.322, 0.322]) {
      const post = new THREE.Mesh(cornerPostGeo, shared.darkIronMat);
      post.position.set(cx, 1.14, cz);
      group.add(post);
    }
  }

  // Side vertical sheet-metal reinforcement stiffeners
  for (const sx of [-0.464, 0.464]) {
    for (const sz of [-0.16, 0.16]) {
      const rib = new THREE.Mesh(sideRibGeo, rustTrimMat);
      rib.position.set(sx, 1.14, sz);
      group.add(rib);
    }
  }

  // Front inset door assembly facing -Z
  const doorGap = new THREE.Mesh(doorGapGeo, shared.lockerCavityMat);
  doorGap.position.set(0, 1.14, -0.332);
  const doorLeaf = new THREE.Mesh(doorLeafGeo, lockerSteelMat);
  doorLeaf.position.set(0, 1.14, -0.346);
  group.add(doorGap, doorLeaf);

  // Pressed rectangular stiffening perimeter bead around door face
  const beadTop = new THREE.Mesh(doorBeadHGeo, shared.darkIronMat);
  beadTop.position.set(0, 2.075, -0.365);
  const beadBot = new THREE.Mesh(doorBeadHGeo, shared.darkIronMat);
  beadBot.position.set(0, 0.205, -0.365);
  const beadL = new THREE.Mesh(doorBeadVGeo, shared.darkIronMat);
  beadL.position.set(-0.368, 1.14, -0.365);
  const beadR = new THREE.Mesh(doorBeadVGeo, shared.darkIronMat);
  beadR.position.set(0.368, 1.14, -0.365);
  group.add(beadTop, beadBot, beadL, beadR);

  // 3 external heavy steel barrel hinges with pins on left edge of front door
  for (const hy of [0.42, 1.14, 1.86]) {
    const barrel = new THREE.Mesh(hingeBarrelGeo, shared.wornSteelMat);
    barrel.position.set(-0.422, hy, -0.364);
    const pin = new THREE.Mesh(hingePinGeo, shared.darkIronMat);
    pin.position.set(-0.422, hy, -0.364);
    const plate = new THREE.Mesh(hingePlateGeo, rustTrimMat);
    plate.position.set(-0.398, hy, -0.363);
    group.add(barrel, pin, plate);
  }

  // Upper 6-slat recessed louver ventilation bank (eye-level viewing slits!)
  const upperY = 1.84;
  const upperWell = new THREE.Mesh(louverWellUpperGeo, shared.lockerCavityMat);
  upperWell.position.set(0, upperY, -0.36);
  const uFrameTop = new THREE.Mesh(louverFrameHGeo, shared.darkIronMat);
  uFrameTop.position.set(0, upperY + 0.195, -0.366);
  const uFrameBot = new THREE.Mesh(louverFrameHGeo, shared.darkIronMat);
  uFrameBot.position.set(0, upperY - 0.195, -0.366);
  const uFrameL = new THREE.Mesh(louverFrameVUpperGeo, shared.darkIronMat);
  uFrameL.position.set(-0.298, upperY, -0.366);
  const uFrameR = new THREE.Mesh(louverFrameVUpperGeo, shared.darkIronMat);
  uFrameR.position.set(0.298, upperY, -0.366);
  group.add(upperWell, uFrameTop, uFrameBot, uFrameL, uFrameR);

  for (let s = 0; s < 6; s++) {
    const slat = new THREE.Mesh(louverSlatGeo, shared.gunmetalMat);
    slat.position.set(0, upperY - 0.145 + s * 0.058, -0.369);
    slat.rotation.x = 0.52;
    group.add(slat);
  }

  // Lower 4-slat ventilation bank near floor
  const lowerY = 0.43;
  const lowerWell = new THREE.Mesh(louverWellLowerGeo, shared.lockerCavityMat);
  lowerWell.position.set(0, lowerY, -0.36);
  const lFrameTop = new THREE.Mesh(louverFrameHGeo, shared.darkIronMat);
  lFrameTop.position.set(0, lowerY + 0.135, -0.366);
  const lFrameBot = new THREE.Mesh(louverFrameHGeo, shared.darkIronMat);
  lFrameBot.position.set(0, lowerY - 0.135, -0.366);
  const lFrameL = new THREE.Mesh(louverFrameVLowerGeo, shared.darkIronMat);
  lFrameL.position.set(-0.298, lowerY, -0.366);
  const lFrameR = new THREE.Mesh(louverFrameVLowerGeo, shared.darkIronMat);
  lFrameR.position.set(0.298, lowerY, -0.366);
  group.add(lowerWell, lFrameTop, lFrameBot, lFrameL, lFrameR);

  for (let s = 0; s < 4; s++) {
    const slat = new THREE.Mesh(louverSlatGeo, shared.gunmetalMat);
    slat.position.set(0, lowerY - 0.088 + s * 0.058, -0.369);
    slat.rotation.x = 0.52;
    group.add(slat);
  }

  // Riveted steel inventory card holder
  const tagFrame = new THREE.Mesh(tagFrameGeo, shared.darkIronMat);
  tagFrame.position.set(0, 1.5, -0.367);
  const tagCard = new THREE.Mesh(tagCardGeo, shared.lockerTagMat);
  tagCard.position.set(0, 1.5, -0.371);
  group.add(tagFrame, tagCard);
  for (const rx of [-0.11, 0.11]) {
    const rv = new THREE.Mesh(rivetGeo, shared.wornSteelMat);
    rv.rotation.x = Math.PI / 2;
    rv.position.set(rx, 1.5, -0.374);
    group.add(rv);
  }

  // Industrial recessed latch cup, vertical 3-point locking rod, keyhole cylinder, handle & padlock hasp
  const pocketRim = new THREE.Mesh(pocketRimGeo, rustTrimMat);
  pocketRim.position.set(0.3, 1.13, -0.363);
  const pocket = new THREE.Mesh(pocketGeo, shared.lockerCavityMat);
  pocket.position.set(0.3, 1.13, -0.366);
  const lockRod = new THREE.Mesh(lockRodGeo, shared.wornSteelMat);
  lockRod.position.set(0.355, 1.14, -0.369);
  const keyhole = new THREE.Mesh(lockKeyholeGeo, shared.wornSteelMat);
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0.3, 1.21, -0.374);
  const postTop = new THREE.Mesh(handlePostGeo, shared.darkIronMat);
  postTop.position.set(0.295, 1.18, -0.386);
  const postBot = new THREE.Mesh(handlePostGeo, shared.darkIronMat);
  postBot.position.set(0.295, 1.05, -0.386);
  const hBar = new THREE.Mesh(handleBarGeo, shared.wornSteelMat);
  hBar.position.set(0.295, 1.115, -0.412);
  const hasp = new THREE.Mesh(haspGeo, shared.wornSteelMat);
  hasp.position.set(0.348, 0.99, -0.382);
  group.add(pocketRim, pocket, lockRod, keyhole, postTop, postBot, hBar, hasp);

  // Realistic structural detail: floor anchor bolts, machined chrome turn-handle escutcheon,
  // internal coat-rod hint behind upper louvers, deep claw gouges, rust base & dangling broken chain link
  const clawScarGeo = new THREE.BoxGeometry(0.011, 0.44, 0.008);
  const rustPatchGeo = new THREE.BoxGeometry(0.68, 0.16, 0.008);
  const brokenChainGeo = new THREE.TorusGeometry(0.019, 0.0045, 6, 10);
  const anchorBoltGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.016, 6);
  const escutcheonGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.012, 12);
  const tHandleStemGeo = new THREE.CylinderGeometry(0.01, 0.012, 0.042, 8);
  const tHandleCrossGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.088, 10);
  const clawScarMat = new THREE.MeshStandardMaterial({
    color: 0x0e0f10,
    roughness: 0.34,
    metalness: 0.88,
  });
  const chromeHardwareMat = new THREE.MeshStandardMaterial({
    color: 0xadb6bc,
    roughness: 0.24,
    metalness: 0.9,
  });
  disposables.push(
    clawScarGeo,
    rustPatchGeo,
    brokenChainGeo,
    anchorBoltGeo,
    escutcheonGeo,
    tHandleStemGeo,
    tHandleCrossGeo,
    clawScarMat,
    chromeHardwareMat
  );

  // Heavy hex floor anchor bolts clamping the plinth legs to the concrete floor
  for (const fx of [-0.43, 0.43]) {
    for (const fz of [-0.30, 0.30]) {
      const ab = new THREE.Mesh(anchorBoltGeo, shared.wornSteelMat);
      ab.position.set(fx, 0.008, fz);
      group.add(ab);
    }
  }

  // Chrome lock escutcheon & machined Soviet turn-T latch handle inside recessed pocket
  const esc = new THREE.Mesh(escutcheonGeo, chromeHardwareMat);
  esc.rotation.x = Math.PI / 2;
  esc.position.set(0.3, 1.21, -0.371);
  const tStem = new THREE.Mesh(tHandleStemGeo, chromeHardwareMat);
  tStem.rotation.x = Math.PI / 2;
  tStem.position.set(0.3, 1.115, -0.39);
  const tCross = new THREE.Mesh(tHandleCrossGeo, chromeHardwareMat);
  tCross.position.set(0.3, 1.115, -0.412);
  tCross.rotation.z = 0.12;
  group.add(esc, tStem, tCross);

  for (let c = 0; c < 3; c++) {
    const scar = new THREE.Mesh(clawScarGeo, clawScarMat);
    scar.position.set(-0.08 + c * 0.048, 1.02 - c * 0.032, -0.367);
    scar.rotation.z = 0.48 + c * 0.04;
    group.add(scar);
  }
  const baseRust = new THREE.Mesh(rustPatchGeo, rustTrimMat);
  baseRust.position.set(0, 0.24, -0.365);
  const brokenLink = new THREE.Mesh(brokenChainGeo, shared.wornSteelMat);
  brokenLink.position.set(0.352, 0.945, -0.392);
  brokenLink.rotation.y = 0.4;
  group.add(baseRust, brokenLink);

  return group;
}

/**
 * Builds a terrifying, heavily weathered Soviet industrial steel-and-oak field desk
 * with crooked ajar drawer, spilled yellowed dossiers, bent dead desk lamp with hanging cord,
 * old bakelite handset, overturned tin mug with dark spill stain, and riveted corner gussets.
 */
function createDeskOakVeneerTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const rand = makeSeededRand(4919);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c2516';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const tone = 38 + Math.floor(Math.sin(y * 0.085) * 14 + rand() * 8);
    ctx.strokeStyle = `rgba(${tone + 30}, ${tone + 10}, ${Math.max(8, tone - 10)}, 0.45)`;
    ctx.lineWidth = 1.4 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 8, w * 0.7, y + (rand() - 0.5) * 8, w, y);
    ctx.stroke();
  }

  // Water/coffee cup ring stains & ink smudges
  for (let c = 0; c < 3; c++) {
    ctx.strokeStyle = 'rgba(20, 11, 7, 0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(85 + rand() * 320, 95 + rand() * 320, 20 + rand() * 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 85; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(148, 112, 76, 0.16)' : 'rgba(12, 7, 4, 0.28)';
    ctx.lineWidth = 0.8 + rand() * 1.2;
    const x = rand() * w;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 52, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const v = 114 + Math.floor(rand() * 24);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, 256, 1.5);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  return { map, bump };
}

export function buildIndustrialFieldDeskModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const deskWoodTex = createDeskOakVeneerTextures();
  const deskWoodMat = new THREE.MeshStandardMaterial({
    map: deskWoodTex.map,
    bumpMap: deskWoodTex.bump,
    bumpScale: 0.0022,
    roughness: 0.72,
    metalness: 0.05,
  });
  const deskTrimWoodMat = new THREE.MeshStandardMaterial({
    color: 0x2b1b11,
    roughness: 0.78,
    metalness: 0.06,
  });

  const topGeo = new THREE.BoxGeometry(1.02, 0.054, 0.68);
  const edgeTrimGeo = new THREE.BoxGeometry(1.048, 0.028, 0.708);
  const apronGeo = new THREE.BoxGeometry(0.90, 0.125, 0.56);
  const pedestalGeo = new THREE.BoxGeometry(0.34, 0.58, 0.56);
  const drawerFaceGeo = new THREE.BoxGeometry(0.30, 0.148, 0.026);
  const drawerBoxGeo = new THREE.BoxGeometry(0.28, 0.12, 0.34);
  const topDrawerFaceGeo = new THREE.BoxGeometry(0.48, 0.095, 0.026);
  const pullGeo = new THREE.BoxGeometry(0.115, 0.022, 0.034);
  const lockCylGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.022, 8);
  const legGeo = new THREE.BoxGeometry(0.048, 0.74, 0.048);
  const footCapGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.024, 8);
  const gussetGeo = new THREE.BoxGeometry(0.07, 0.09, 0.012);
  const stretchXGeo = new THREE.BoxGeometry(0.88, 0.03, 0.03);
  const stretchZGeo = new THREE.BoxGeometry(0.03, 0.03, 0.52);
  const backPanelGeo = new THREE.BoxGeometry(0.54, 0.46, 0.026);
  const blotterGeo = new THREE.BoxGeometry(0.46, 0.012, 0.32);
  const lampBaseGeo = new THREE.CylinderGeometry(0.068, 0.088, 0.026, 14);
  const lampBaseStepGeo = new THREE.CylinderGeometry(0.036, 0.056, 0.018, 12);
  const lampSwitchGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.020, 8);
  const lampNeckGeo = new THREE.CylinderGeometry(0.009, 0.011, 0.16, 8);
  const lampUpperArmGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.15, 8);
  const lampKnuckleGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.026, 10);
  const lampSocketCollarGeo = new THREE.CylinderGeometry(0.021, 0.026, 0.034, 10);
  const lampShadeCapGeo = new THREE.CylinderGeometry(0.026, 0.044, 0.036, 14);
  const lampShadeGeo = new THREE.ConeGeometry(0.088, 0.095, 16, 1, true);
  const lampShadeRimGeo = new THREE.TorusGeometry(0.087, 0.0055, 6, 16);
  const lampBulbGeo = new THREE.SphereGeometry(0.023, 10, 10);
  const cordGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.28, 6);
  const cordDropGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.34, 6);
  const mugGeo = new THREE.CylinderGeometry(0.035, 0.033, 0.08, 10);
  const spillGeo = new THREE.CircleGeometry(0.11, 12);
  const paperSheetGeo = new THREE.BoxGeometry(0.21, 0.005, 0.28);
  const phoneBaseGeo = new THREE.BoxGeometry(0.14, 0.068, 0.12);
  const phoneHandsetGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.19, 8);
  const phoneCupGeo = new THREE.CylinderGeometry(0.028, 0.022, 0.032, 8);

  const blotterMat = new THREE.MeshStandardMaterial({
    color: 0x1e2924,
    roughness: 0.92,
    metalness: 0.04,
  });
  const grimeSpillMat = new THREE.MeshStandardMaterial({
    color: 0x1b0d0b,
    roughness: 0.28,
    metalness: 0.12,
  });
  const oldPaperMat = new THREE.MeshStandardMaterial({
    color: 0xb9ae92,
    roughness: 0.94,
    metalness: 0.02,
  });
  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: 0x141517,
    roughness: 0.32,
    metalness: 0.18,
  });
  const deadBulbMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b52,
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });
  const brassSwitchMat = new THREE.MeshStandardMaterial({
    color: 0xb68d40,
    roughness: 0.26,
    metalness: 0.88,
  });

  disposables.push(
    deskWoodTex.map,
    deskWoodTex.bump,
    deskWoodMat,
    deskTrimWoodMat,
    topGeo,
    edgeTrimGeo,
    apronGeo,
    pedestalGeo,
    drawerFaceGeo,
    drawerBoxGeo,
    topDrawerFaceGeo,
    pullGeo,
    lockCylGeo,
    legGeo,
    footCapGeo,
    gussetGeo,
    stretchXGeo,
    stretchZGeo,
    backPanelGeo,
    blotterGeo,
    lampBaseGeo,
    lampBaseStepGeo,
    lampSwitchGeo,
    lampNeckGeo,
    lampUpperArmGeo,
    lampKnuckleGeo,
    lampSocketCollarGeo,
    lampShadeCapGeo,
    lampShadeGeo,
    lampShadeRimGeo,
    lampBulbGeo,
    cordGeo,
    cordDropGeo,
    mugGeo,
    spillGeo,
    paperSheetGeo,
    phoneBaseGeo,
    phoneHandsetGeo,
    phoneCupGeo,
    blotterMat,
    grimeSpillMat,
    oldPaperMat,
    bakeliteMat,
    deadBulbMat,
    brassSwitchMat
  );

  const top = new THREE.Mesh(topGeo, deskWoodMat);
  top.position.y = 0.761;
  const edgeTrim = new THREE.Mesh(edgeTrimGeo, deskTrimWoodMat);
  edgeTrim.position.y = 0.742;
  const apron = new THREE.Mesh(apronGeo, shared.darkIronMat);
  apron.position.y = 0.675;

  // Center shallow lap drawer (slightly ajar!) + rusted lock cylinder
  const lapDrawer = new THREE.Mesh(topDrawerFaceGeo, shared.gunmetalMat);
  lapDrawer.position.set(-0.15, 0.675, 0.305);
  lapDrawer.rotation.y = 0.03;
  const lapPull = new THREE.Mesh(pullGeo, shared.wornSteelMat);
  lapPull.position.set(-0.15, 0.675, 0.326);
  const lapLock = new THREE.Mesh(lockCylGeo, shared.wornSteelMat);
  lapLock.rotation.x = Math.PI / 2;
  lapLock.position.set(-0.15, 0.70, 0.32);

  // Right-side 3-drawer Soviet steel cabinet pedestal with middle drawer ripped half-open + spilled papers!
  const ped = new THREE.Mesh(pedestalGeo, shared.darkIronMat);
  ped.position.set(0.26, 0.44, 0.01);
  group.add(top, edgeTrim, apron, lapDrawer, lapPull, lapLock, ped);

  const drawerYs = [0.25, 0.43, 0.61];
  for (let i = 0; i < drawerYs.length; i++) {
    const dy = drawerYs[i];
    const isAjar = i === 1;
    const zPull = isAjar ? 0.14 : 0;
    const df = new THREE.Mesh(drawerFaceGeo, shared.gunmetalMat);
    df.position.set(0.26, dy, 0.295 + zPull);
    if (isAjar) {
      df.rotation.z = -0.04;
      const dBox = new THREE.Mesh(drawerBoxGeo, shared.darkIronMat);
      dBox.position.set(0.26, dy - 0.005, 0.14 + zPull);
      const jammedSheet = new THREE.Mesh(paperSheetGeo, oldPaperMat);
      jammedSheet.position.set(0.25, dy + 0.04, 0.25 + zPull);
      jammedSheet.rotation.set(0.26, 0.22, -0.08);
      group.add(dBox, jammedSheet);
    }
    group.add(df);
    // Bottom drawer missing half-broken handle; others have rusted pulls
    if (i !== 0) {
      const dp = new THREE.Mesh(pullGeo, shared.wornSteelMat);
      dp.position.set(0.26, dy, 0.315 + zPull);
      if (isAjar) dp.rotation.z = 0.08;
      group.add(dp);
    }
  }

  // Rear modesty baffle panel
  const backPanel = new THREE.Mesh(backPanelGeo, shared.gunmetalMat);
  backPanel.position.set(-0.15, 0.46, -0.25);
  group.add(backPanel);

  // Legs, corner steel gussets, rubber glides & stretchers
  for (const lx of [-0.43, 0.43]) {
    for (const lz of [-0.27, 0.27]) {
      const leg = new THREE.Mesh(legGeo, shared.darkIronMat);
      leg.position.set(lx, 0.37, lz);
      const cap = new THREE.Mesh(footCapGeo, bakeliteMat);
      cap.position.set(lx, 0.012, lz);
      const gus = new THREE.Mesh(gussetGeo, shared.wornSteelMat);
      gus.position.set(lx * 0.92, 0.65, lz);
      group.add(leg, cap, gus);
    }
    const sz = new THREE.Mesh(stretchZGeo, shared.darkIronMat);
    sz.position.set(lx, 0.14, 0);
    group.add(sz);
  }
  const sx = new THREE.Mesh(stretchXGeo, shared.darkIronMat);
  sx.position.set(0, 0.14, -0.27);
  group.add(sx);

  // Askew stained leatherette desk blotter + scattered yellowed Soviet dossiers
  const blotter = new THREE.Mesh(blotterGeo, blotterMat);
  blotter.position.set(-0.08, 0.792, 0.04);
  blotter.rotation.y = 0.11;
  const looseSheet1 = new THREE.Mesh(paperSheetGeo, oldPaperMat);
  looseSheet1.position.set(-0.22, 0.799, 0.12);
  looseSheet1.rotation.y = -0.34;
  const looseSheet2 = new THREE.Mesh(paperSheetGeo, oldPaperMat);
  looseSheet2.position.set(0.11, 0.794, 0.15);
  looseSheet2.rotation.y = 0.48;

  // Articulated Soviet workshop desk lamp with stepped base, brass toggle, knuckle joint, enamel hood & rolled rim
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.35, 0.79, -0.18);
  const lampBase = new THREE.Mesh(lampBaseGeo, shared.darkIronMat);
  lampBase.position.y = 0.013;
  const lampBaseStep = new THREE.Mesh(lampBaseStepGeo, shared.gunmetalMat);
  lampBaseStep.position.y = 0.032;
  const lampSwitch = new THREE.Mesh(lampSwitchGeo, brassSwitchMat);
  lampSwitch.position.set(-0.028, 0.032, 0.042);
  const lampLowerArm = new THREE.Mesh(lampNeckGeo, shared.wornSteelMat);
  lampLowerArm.position.set(-0.012, 0.112, 0.008);
  lampLowerArm.rotation.set(0.18, 0, 0.15);
  const lampKnuckle = new THREE.Mesh(lampKnuckleGeo, shared.darkIronMat);
  lampKnuckle.rotation.z = Math.PI / 2;
  lampKnuckle.position.set(-0.026, 0.188, 0.022);
  const lampUpperArm = new THREE.Mesh(lampUpperArmGeo, shared.wornSteelMat);
  lampUpperArm.position.set(-0.062, 0.242, 0.056);
  lampUpperArm.rotation.set(0.58, 0, 0.48);

  const lampHeadPivot = new THREE.Group();
  lampHeadPivot.position.set(-0.105, 0.285, 0.095);
  lampHeadPivot.rotation.set(0.66, 0, 0.42);
  const socketCollar = new THREE.Mesh(lampSocketCollarGeo, shared.darkIronMat);
  socketCollar.position.y = 0.042;
  const shadeCap = new THREE.Mesh(lampShadeCapGeo, shared.gunmetalMat);
  shadeCap.position.y = 0.022;
  const lampShade = new THREE.Mesh(lampShadeGeo, shared.gunmetalMat);
  lampShade.position.y = -0.034;
  const shadeRim = new THREE.Mesh(lampShadeRimGeo, shared.darkIronMat);
  shadeRim.rotation.x = Math.PI / 2;
  shadeRim.position.y = -0.081;
  const lampBulb = new THREE.Mesh(lampBulbGeo, deadBulbMat);
  lampBulb.scale.set(0.95, 1.25, 0.95);
  lampBulb.position.y = -0.045;
  lampHeadPivot.add(socketCollar, shadeCap, lampShade, shadeRim, lampBulb);

  const cord = new THREE.Mesh(cordGeo, bakeliteMat);
  cord.position.set(0.062, 0.008, -0.095);
  cord.rotation.set(Math.PI * 0.48, -0.45, 0);
  const cordDrop = new THREE.Mesh(cordDropGeo, bakeliteMat);
  cordDrop.position.set(0.118, -0.14, -0.185);
  cordDrop.rotation.set(-0.14, 0, -0.08);
  lampGroup.add(lampBase, lampBaseStep, lampSwitch, lampLowerArm, lampKnuckle, lampUpperArm, lampHeadPivot, cord, cordDrop);

  // Knocked-over tin mug + dark dried spill stain
  const mug = new THREE.Mesh(mugGeo, shared.wornSteelMat);
  mug.position.set(-0.37, 0.822, -0.12);
  mug.rotation.set(Math.PI / 2, 0.42, 0.25);
  const spill = new THREE.Mesh(spillGeo, grimeSpillMat);
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(-0.30, 0.791, -0.08);

  // Abandoned Soviet black bakelite desk phone with handset knocked off-hook
  const phoneBase = new THREE.Mesh(phoneBaseGeo, bakeliteMat);
  phoneBase.position.set(-0.34, 0.822, 0.14);
  phoneBase.rotation.y = 0.28;
  const handset = new THREE.Mesh(phoneHandsetGeo, bakeliteMat);
  handset.position.set(-0.22, 0.806, 0.22);
  handset.rotation.set(0.08, 0.55, Math.PI / 2);
  const earCup1 = new THREE.Mesh(phoneCupGeo, bakeliteMat);
  earCup1.position.set(-0.30, 0.81, 0.27);
  earCup1.rotation.z = Math.PI / 2;
  const earCup2 = new THREE.Mesh(phoneCupGeo, bakeliteMat);
  earCup2.position.set(-0.14, 0.81, 0.17);
  earCup2.rotation.z = Math.PI / 2;

  group.add(
    blotter,
    looseSheet1,
    looseSheet2,
    lampGroup,
    mug,
    spill,
    phoneBase,
    handset,
    earCup1,
    earCup2
  );

  return group;
}

/**
 * Builds an eerie, weathered Soviet tubular-steel & cracked dark-leatherette bunker chair
 * with curved welded frame rails, bolted lumbar brackets, torn upholstery seam & stains.
 */
export function buildIndustrialChairModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const seatBaseGeo = new THREE.BoxGeometry(0.43, 0.022, 0.41);
  const seatCushionGeo = new THREE.BoxGeometry(0.41, 0.056, 0.39);
  const tearSeamGeo = new THREE.BoxGeometry(0.14, 0.012, 0.028);
  const backPlateGeo = new THREE.BoxGeometry(0.41, 0.29, 0.018);
  const backCushionGeo = new THREE.BoxGeometry(0.39, 0.27, 0.042);
  const legGeo = new THREE.CylinderGeometry(0.016, 0.014, 0.46, 8);
  const railSideGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.37, 7);
  const railFrontGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.38, 7);
  const uprightGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8);
  const boltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.018, 6);
  const rubberFootGeo = new THREE.CylinderGeometry(0.019, 0.021, 0.024, 8);
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x221b17,
    roughness: 0.84,
    metalness: 0.06,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0x6b5c3e,
    roughness: 0.96,
    metalness: 0.01,
  });

  disposables.push(
    seatBaseGeo,
    seatCushionGeo,
    tearSeamGeo,
    backPlateGeo,
    backCushionGeo,
    legGeo,
    railSideGeo,
    railFrontGeo,
    uprightGeo,
    boltGeo,
    rubberFootGeo,
    cushionMat,
    foamMat
  );

  const seatBase = new THREE.Mesh(seatBaseGeo, shared.darkIronMat);
  seatBase.position.set(0, 0.44, 0);
  const seat = new THREE.Mesh(seatCushionGeo, cushionMat);
  seat.position.set(0, 0.478, 0);
  // Torn cracked upholstery split revealing aged yellow-brown foam
  const seatTear = new THREE.Mesh(tearSeamGeo, foamMat);
  seatTear.position.set(0.07, 0.506, 0.06);
  seatTear.rotation.y = 0.38;

  const backPlate = new THREE.Mesh(backPlateGeo, shared.darkIronMat);
  backPlate.position.set(0, 0.77, -0.205);
  backPlate.rotation.x = -0.14;
  const backrest = new THREE.Mesh(backCushionGeo, cushionMat);
  backrest.position.set(0, 0.77, -0.184);
  backrest.rotation.x = -0.14;
  group.add(seatBase, seat, seatTear, backPlate, backrest);

  // Dual curved tubular steel backrest uprights + rear mounting bolts
  for (const sx of [-0.14, 0.14]) {
    const up = new THREE.Mesh(uprightGeo, shared.wornSteelMat);
    up.position.set(sx, 0.64, -0.20);
    up.rotation.x = -0.14;
    const b1 = new THREE.Mesh(boltGeo, shared.wornSteelMat);
    b1.rotation.x = Math.PI / 2;
    b1.position.set(sx, 0.72, -0.218);
    const b2 = new THREE.Mesh(boltGeo, shared.wornSteelMat);
    b2.rotation.x = Math.PI / 2;
    b2.position.set(sx, 0.82, -0.228);
    group.add(up, b1, b2);
  }

  // Splayed tubular steel legs, rubber floor tips & welded H-stretcher bars
  for (const lx of [-0.185, 0.185]) {
    for (const lz of [-0.175, 0.175]) {
      const leg = new THREE.Mesh(legGeo, shared.darkIronMat);
      leg.position.set(lx, 0.225, lz);
      leg.rotation.z = lx > 0 ? -0.06 : 0.06;
      leg.rotation.x = lz > 0 ? 0.06 : -0.06;
      const tip = new THREE.Mesh(rubberFootGeo, cushionMat);
      tip.position.set(lx * 1.07, 0.012, lz * 1.07);
      group.add(leg, tip);
    }
    const sRail = new THREE.Mesh(railSideGeo, shared.darkIronMat);
    sRail.rotation.x = Math.PI / 2;
    sRail.position.set(lx, 0.18, 0);
    group.add(sRail);
  }
  const crossRail = new THREE.Mesh(railFrontGeo, shared.darkIronMat);
  crossRail.rotation.z = Math.PI / 2;
  crossRail.position.set(0, 0.18, -0.02);
  group.add(crossRail);

  return group;
}

export interface CodeSafeRig {
  root: THREE.Group;
  doorPivot: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  keycardGroup: THREE.Group;
  interiorLight?: THREE.PointLight;
}

/**
 * Builds a smoothed-normal extruded silhouette geometry by averaging normals at shared spatial vertices
 * so sharp bevel/box edges never crack apart when expanded for a crisp BackSide contour outline.
 */
function createContourOutlineGeometry(
  sourceGeo: THREE.BufferGeometry,
  expandMeters: number
): THREE.BufferGeometry {
  const geo = sourceGeo.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const accum = new Map<string, [number, number, number]>();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
    const cur = accum.get(key) ?? [0, 0, 0];
    cur[0] += norm.getX(i);
    cur[1] += norm.getY(i);
    cur[2] += norm.getZ(i);
    accum.set(key, cur);
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
    const sum = accum.get(key) ?? [norm.getX(i), norm.getY(i), norm.getZ(i)];
    const len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    pos.setXYZ(
      i,
      x + (sum[0] / len) * expandMeters,
      y + (sum[1] / len) * expandMeters,
      z + (sum[2] / len) * expandMeters
    );
  }
  pos.needsUpdate = true;
  return geo;
}

function addRedContourOutline(
  targetMesh: THREE.Mesh,
  expandMeters: number,
  disposables: Array<{ dispose: () => void }>,
  haloExpandMeters = 0
): void {
  const coreGeo = createContourOutlineGeometry(targetMesh.geometry, expandMeters);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xff2626,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    toneMapped: false,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.renderOrder = 2;
  targetMesh.add(coreMesh);
  disposables.push(coreGeo, coreMat);

  if (haloExpandMeters > expandMeters) {
    const haloGeo = createContourOutlineGeometry(targetMesh.geometry, haloExpandMeters);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.renderOrder = 3;
    targetMesh.add(haloMesh);
    disposables.push(haloGeo, haloMat);
  }
}

/**
 * Builds a true hollow 5-wall armored Soviet Code Safe housing Keycard #1 («Ключ-карта А»),
 * featuring an open interior chamber, steel shelf, outward-swinging hinged door (+Z),
 * spoked capstan wheel, exposed locking bolts, 3x4 keypad & subtle interior reveal light.
 */
export function buildCodeSafeModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>
): CodeSafeRig {
  const root = new THREE.Group();

  // Outer plinth & 5-wall hollow armored shell (outer W=0.78, H=0.94, D=0.60, centered at y=0.57)
  const plinthGeo = new THREE.BoxGeometry(0.84, 0.11, 0.66);
  const backPlateGeo = new THREE.BoxGeometry(0.78, 0.94, 0.065);
  const sideWallGeo = new THREE.BoxGeometry(0.065, 0.94, 0.535);
  const capPlateGeo = new THREE.BoxGeometry(0.65, 0.065, 0.535);
  const innerBackGeo = new THREE.BoxGeometry(0.65, 0.81, 0.014);
  const innerSideGeo = new THREE.BoxGeometry(0.014, 0.81, 0.51);
  const innerCapGeo = new THREE.BoxGeometry(0.65, 0.014, 0.51);
  const jambTopBotGeo = new THREE.BoxGeometry(0.74, 0.042, 0.032);
  const jambSideGeo = new THREE.BoxGeometry(0.042, 0.83, 0.032);
  const shelfGeo = new THREE.BoxGeometry(0.62, 0.026, 0.42);
  const shelfClipGeo = new THREE.BoxGeometry(0.032, 0.045, 0.045);
  const innerPlateGeo = new THREE.BoxGeometry(0.24, 0.075, 0.008);

  const angleVGeo = new THREE.BoxGeometry(0.048, 0.96, 0.048);
  const rivetGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.014, 6);

  // Heavy hinged vault door (swings OUTWARD around left hinge barrel at x=0 in doorPivot space)
  const doorGeo = new THREE.BoxGeometry(0.71, 0.85, 0.056);
  const doorTrimHGeo = new THREE.BoxGeometry(0.72, 0.032, 0.066);
  const doorBackPlateGeo = new THREE.BoxGeometry(0.50, 0.68, 0.018);
  const doorCamBarGeo = new THREE.BoxGeometry(0.024, 0.62, 0.014);
  const lockBoltGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.064, 10);
  const keypadGeo = new THREE.BoxGeometry(0.19, 0.25, 0.032);
  const keyBtnGeo = new THREE.BoxGeometry(0.032, 0.028, 0.016);
  const conduitGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8);
  const wheelGeo = new THREE.TorusGeometry(0.088, 0.015, 10, 22);
  const hubGeo = new THREE.CylinderGeometry(0.026, 0.032, 0.052, 12);
  const spokeGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.175, 8);
  const ledGeo = new THREE.SphereGeometry(0.018, 10, 10);
  const hingeGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.15, 10);
  const hingeStrapGeo = new THREE.BoxGeometry(0.048, 0.065, 0.018);
  const badgeGeo = new THREE.BoxGeometry(0.18, 0.045, 0.012);

  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xcc2222,
    emissive: 0xcc1818,
    emissiveIntensity: 1.5,
    roughness: 0.24,
  });
  const keypadMat = new THREE.MeshStandardMaterial({
    color: 0x15181a,
    roughness: 0.44,
    metalness: 0.65,
  });

  disposables.push(
    plinthGeo,
    backPlateGeo,
    sideWallGeo,
    capPlateGeo,
    innerBackGeo,
    innerSideGeo,
    innerCapGeo,
    jambTopBotGeo,
    jambSideGeo,
    shelfGeo,
    shelfClipGeo,
    innerPlateGeo,
    angleVGeo,
    rivetGeo,
    doorGeo,
    doorTrimHGeo,
    doorBackPlateGeo,
    doorCamBarGeo,
    lockBoltGeo,
    keypadGeo,
    keyBtnGeo,
    conduitGeo,
    wheelGeo,
    hubGeo,
    spokeGeo,
    ledGeo,
    hingeGeo,
    hingeStrapGeo,
    badgeGeo,
    ledMat,
    keypadMat
  );

  const plinth = new THREE.Mesh(plinthGeo, shared.darkIronMat);
  plinth.position.y = 0.055;

  // Hollow 5-wall armored vault casing (open +Z front aperture)
  const backPlate = new THREE.Mesh(backPlateGeo, shared.gunmetalMat);
  backPlate.position.set(0, 0.57, -0.2675);
  const leftWall = new THREE.Mesh(sideWallGeo, shared.gunmetalMat);
  leftWall.position.set(-0.3575, 0.57, 0.0325);
  const rightWall = new THREE.Mesh(sideWallGeo, shared.gunmetalMat);
  rightWall.position.set(0.3575, 0.57, 0.0325);
  const topPlate = new THREE.Mesh(capPlateGeo, shared.gunmetalMat);
  topPlate.position.set(0, 1.0075, 0.0325);
  const bottomPlate = new THREE.Mesh(capPlateGeo, shared.gunmetalMat);
  bottomPlate.position.set(0, 0.1325, 0.0325);

  // Dark matte steel interior vault liner panels
  const innerBack = new THREE.Mesh(innerBackGeo, shared.lockerCavityMat);
  innerBack.position.set(0, 0.57, -0.228);
  const innerLeft = new THREE.Mesh(innerSideGeo, shared.lockerCavityMat);
  innerLeft.position.set(-0.318, 0.57, 0.03);
  const innerRight = new THREE.Mesh(innerSideGeo, shared.lockerCavityMat);
  innerRight.position.set(0.318, 0.57, 0.03);
  const innerTop = new THREE.Mesh(innerCapGeo, shared.lockerCavityMat);
  innerTop.position.set(0, 0.968, 0.03);
  const innerBottom = new THREE.Mesh(innerCapGeo, shared.lockerCavityMat);
  innerBottom.position.set(0, 0.172, 0.03);

  // Front steel doorframe jamb rebate
  const jambTop = new THREE.Mesh(jambTopBotGeo, shared.darkIronMat);
  jambTop.position.set(0, 0.985, 0.285);
  const jambBot = new THREE.Mesh(jambTopBotGeo, shared.darkIronMat);
  jambBot.position.set(0, 0.155, 0.285);
  const jambL = new THREE.Mesh(jambSideGeo, shared.darkIronMat);
  jambL.position.set(-0.348, 0.57, 0.285);
  const jambR = new THREE.Mesh(jambSideGeo, shared.darkIronMat);
  jambR.position.set(0.348, 0.57, 0.285);

  // Interior steel shelf + 4 corner bracket clips + rear inspection plate
  const shelf = new THREE.Mesh(shelfGeo, shared.darkIronMat);
  shelf.position.set(0, 0.495, 0.02);
  const innerSerial = new THREE.Mesh(innerPlateGeo, shared.lockerTagMat);
  innerSerial.position.set(0, 0.80, -0.217);

  root.add(
    plinth,
    backPlate,
    leftWall,
    rightWall,
    topPlate,
    bottomPlate,
    innerBack,
    innerLeft,
    innerRight,
    innerTop,
    innerBottom,
    jambTop,
    jambBot,
    jambL,
    jambR,
    shelf,
    innerSerial
  );

  for (const cx of [-0.295, 0.295]) {
    for (const cz of [-0.15, 0.18]) {
      const clip = new THREE.Mesh(shelfClipGeo, shared.wornSteelMat);
      clip.position.set(cx, 0.468, cz);
      root.add(clip);
    }
  }

  // Welded heavy corner steel angle-iron armor + rivets
  for (const ax of [-0.38, 0.38]) {
    for (const az of [-0.29, 0.29]) {
      const ang = new THREE.Mesh(angleVGeo, shared.darkIronMat);
      ang.position.set(ax, 0.57, az);
      root.add(ang);
    }
  }
  for (const ry of [0.22, 0.56, 0.90]) {
    for (const rx of [-0.37, 0.37]) {
      const rv = new THREE.Mesh(rivetGeo, shared.wornSteelMat);
      rv.rotation.x = Math.PI / 2;
      rv.position.set(rx, ry, 0.312);
      root.add(rv);
    }
  }

  // Heavy hinged vault door (hinge barrel at left edge x=0 in doorPivot; rotates outward -Y toward +Z)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.355, 0.57, 0.312);

  const doorLeaf = new THREE.Mesh(doorGeo, shared.wornSteelMat);
  doorLeaf.position.set(0.355, 0, -0.024);
  const doorTopTrim = new THREE.Mesh(doorTrimHGeo, shared.darkIronMat);
  doorTopTrim.position.set(0.355, 0.415, -0.024);
  const doorBotTrim = new THREE.Mesh(doorTrimHGeo, shared.darkIronMat);
  doorBotTrim.position.set(0.355, -0.415, -0.024);
  const badge = new THREE.Mesh(badgeGeo, shared.lockerTagMat);
  badge.position.set(0.24, 0.31, 0.008);

  // Inner door-back locking-bolt carriage & vertical cam guide so inside face looks mechanical when open
  const doorBackCover = new THREE.Mesh(doorBackPlateGeo, shared.lockerCavityMat);
  doorBackCover.position.set(0.355, 0, -0.056);
  const camBar = new THREE.Mesh(doorCamBarGeo, shared.darkIronMat);
  camBar.position.set(0.58, 0, -0.064);

  doorPivot.add(doorLeaf, doorTopTrim, doorBotTrim, badge, doorBackCover, camBar);

  // Exposed heavy cylindrical steel vault locking bolts along right door edge
  for (const by of [-0.24, 0, 0.24]) {
    const bolt = new THREE.Mesh(lockBoltGeo, shared.wornSteelMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(0.72, by, -0.028);
    doorPivot.add(bolt);
  }

  for (const hy of [-0.27, 0.27]) {
    const h = new THREE.Mesh(hingeGeo, shared.darkIronMat);
    h.position.set(0, hy, 0.008);
    const strap = new THREE.Mesh(hingeStrapGeo, shared.wornSteelMat);
    strap.position.set(0.024, hy, 0.008);
    doorPivot.add(h, strap);
  }

  // Recessed armored keypad housing + 3x4 tactile metal buttons + conduit + glowing LED
  const keypad = new THREE.Mesh(keypadGeo, keypadMat);
  keypad.position.set(0.49, 0.11, 0.012);
  const led = new THREE.Mesh(ledGeo, ledMat);
  led.position.set(0.49, 0.21, 0.028);
  const conduit = new THREE.Mesh(conduitGeo, shared.darkIronMat);
  conduit.position.set(0.57, 0.24, 0.01);
  conduit.rotation.z = -0.25;
  doorPivot.add(keypad, led, conduit);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const btn = new THREE.Mesh(keyBtnGeo, shared.wornSteelMat);
      btn.position.set(0.442 + col * 0.048, 0.155 - row * 0.042, 0.026);
      doorPivot.add(btn);
    }
  }

  // Heavy 3-spoke cast-iron vault capstan wheel with central hub
  const wheel = new THREE.Mesh(wheelGeo, shared.wornSteelMat);
  wheel.position.set(0.23, -0.04, 0.044);
  const hub = new THREE.Mesh(hubGeo, shared.darkIronMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0.23, -0.04, 0.028);
  doorPivot.add(wheel, hub);
  for (let s = 0; s < 3; s++) {
    const sp = new THREE.Mesh(spokeGeo, shared.darkIronMat);
    sp.position.set(0.23, -0.04, 0.044);
    sp.rotation.z = (s * Math.PI) / 3;
    doorPivot.add(sp);
  }

  root.add(doorPivot);

  // Subtle warm interior light illuminating shelf + keycard A strictly when door opens
  const interiorLight = new THREE.PointLight(0xffe1b0, 0, 1.35, 2.0);
  interiorLight.position.set(0, 0.90, 0.06);
  root.add(interiorLight);

  // Keycard #1 resting visibly on top of the open steel interior shelf
  const keycardGroup = buildAccessKeycardModel(shared, disposables, 'A');
  keycardGroup.scale.setScalar(1.25);
  keycardGroup.position.set(0, 0.514, 0.06);
  keycardGroup.rotation.y = 0.18;
  root.add(keycardGroup);

  return { root, doorPivot, ledMat, keycardGroup, interiorLight };
}

/**
 * Builds a detailed aged Soviet oxidized steel/iron mortise key with weathered metal fob tag
 * and a subtle red contour outline tracing its silhouette for dim-light readability.
 */
export function buildPhysicalKeyModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const bowGeo = new THREE.TorusGeometry(0.044, 0.0115, 10, 22);
  const bowInnerGeo = new THREE.TorusGeometry(0.029, 0.004, 8, 18);
  const collarGeo = new THREE.CylinderGeometry(0.014, 0.012, 0.022, 10);
  const shaftGeo = new THREE.CylinderGeometry(0.0085, 0.008, 0.145, 10);
  const stopRingGeo = new THREE.CylinderGeometry(0.0125, 0.0125, 0.009, 10);
  const tooth1Geo = new THREE.BoxGeometry(0.024, 0.012, 0.028);
  const tooth2Geo = new THREE.BoxGeometry(0.018, 0.011, 0.021);
  const tooth3Geo = new THREE.BoxGeometry(0.014, 0.011, 0.015);
  const ringGeo = new THREE.TorusGeometry(0.026, 0.0042, 8, 16);
  const tagGeo = new THREE.BoxGeometry(0.088, 0.008, 0.044);
  const grommetGeo = new THREE.TorusGeometry(0.006, 0.002, 6, 12);

  // Weathered old oxidized iron / dull bunker steel (strictly non-gold)
  const keyMat = new THREE.MeshStandardMaterial({
    map: shared.gunmetalMap,
    bumpMap: shared.gunmetalBump,
    bumpScale: 0.0026,
    color: 0x626a72,
    roughness: 0.62,
    metalness: 0.78,
  });
  const oxidizedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4046,
    roughness: 0.74,
    metalness: 0.68,
  });
  const tagMat = new THREE.MeshStandardMaterial({
    color: 0x2e3136,
    roughness: 0.76,
    metalness: 0.34,
  });

  disposables.push(
    bowGeo,
    bowInnerGeo,
    collarGeo,
    shaftGeo,
    stopRingGeo,
    tooth1Geo,
    tooth2Geo,
    tooth3Geo,
    ringGeo,
    tagGeo,
    grommetGeo,
    keyMat,
    oxidizedSteelMat,
    tagMat
  );

  const bow = new THREE.Mesh(bowGeo, keyMat);
  bow.rotation.x = Math.PI / 2;
  bow.position.set(-0.072, 0.02, 0);

  const bowInner = new THREE.Mesh(bowInnerGeo, oxidizedSteelMat);
  bowInner.rotation.x = Math.PI / 2;
  bowInner.position.set(-0.072, 0.02, 0);

  const collar = new THREE.Mesh(collarGeo, oxidizedSteelMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.set(-0.024, 0.02, 0);

  const shaft = new THREE.Mesh(shaftGeo, keyMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0.042, 0.02, 0);

  const stopRing = new THREE.Mesh(stopRingGeo, oxidizedSteelMat);
  stopRing.rotation.z = Math.PI / 2;
  stopRing.position.set(0.022, 0.02, 0);

  const tooth1 = new THREE.Mesh(tooth1Geo, keyMat);
  tooth1.position.set(0.092, 0.02, 0.018);
  const tooth2 = new THREE.Mesh(tooth2Geo, oxidizedSteelMat);
  tooth2.position.set(0.068, 0.02, 0.014);
  const tooth3 = new THREE.Mesh(tooth3Geo, keyMat);
  tooth3.position.set(0.046, 0.02, 0.012);

  const ring = new THREE.Mesh(ringGeo, shared.wornSteelMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-0.122, 0.02, 0.014);

  const tag = new THREE.Mesh(tagGeo, tagMat);
  tag.position.set(-0.172, 0.016, 0.044);
  tag.rotation.y = 0.42;

  const grommet = new THREE.Mesh(grommetGeo, shared.wornSteelMat);
  grommet.rotation.x = Math.PI / 2;
  grommet.position.set(0.032, 0.005, 0);
  tag.add(grommet);

  // Crisp red silhouette contour around physical key components for low-light visibility
  addRedContourOutline(bow, 0.0036, disposables, 0.0062);
  addRedContourOutline(collar, 0.0032, disposables);
  addRedContourOutline(shaft, 0.0032, disposables, 0.0056);
  addRedContourOutline(tooth1, 0.0028, disposables);
  addRedContourOutline(tooth2, 0.0026, disposables);
  addRedContourOutline(tooth3, 0.0024, disposables);
  addRedContourOutline(ring, 0.0026, disposables);
  addRedContourOutline(tag, 0.0034, disposables, 0.0058);

  group.add(bow, bowInner, collar, shaft, stopRing, tooth1, tooth2, tooth3, ring, tag);
  return group;
}

function createKeycardFaceTexture(variant: 'A' | 'B'): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = variant === 'A' ? '#c8841c' : '#1f8a65';
  const accentDark = variant === 'A' ? '#6b420c' : '#0f4733';

  // Aged laminated Soviet off-white card stock
  ctx.fillStyle = '#ddd7c5';
  ctx.fillRect(0, 0, w, h);

  // Subtle weathered diagonal security guilloche lines
  ctx.strokeStyle = variant === 'A' ? 'rgba(200,132,28,0.12)' : 'rgba(31,138,101,0.12)';
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.stroke();
  }

  // Top clearance header band
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 68);
  ctx.fillStyle = accentDark;
  ctx.fillRect(0, 64, w, 6);

  ctx.fillStyle = '#f8f4e8';
  ctx.font = 'bold 30px "Oswald", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ПРОПУСК · ОБЪЕКТ ЭХО-42', 24, 44);
  ctx.textAlign = 'right';
  ctx.font = 'bold 28px "IBM Plex Mono", monospace';
  ctx.fillText(variant === 'A' ? 'ДОПУСК-А' : 'ДОПУСК-Б', w - 24, 44);

  // B&W Soviet staff ID photo frame on left
  ctx.fillStyle = '#25292d';
  ctx.fillRect(28, 94, 118, 152);
  ctx.strokeStyle = '#52585e';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 94, 118, 152);
  // Stylized staff silhouette inside photo
  ctx.fillStyle = '#6c7278';
  ctx.beginPath();
  ctx.arc(87, 146, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(87, 224, 44, 38, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Official Soviet pass details on right
  ctx.textAlign = 'left';
  ctx.fillStyle = '#181b1e';
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.fillText(variant === 'A' ? 'СЕКТОР А · СЕЙФ' : 'СЕКТОР Б · ШАХТА', 172, 128);
  ctx.font = '18px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#383e44';
  ctx.fillText('КОРПУС-4 · 1989 Г.', 172, 162);
  ctx.fillText(variant === 'A' ? '№ 04-891-А' : '№ 04-892-Б', 172, 194);
  ctx.fillText('ПОДПИСЬ: __________', 172, 232);

  // Red circular Soviet ink clearance stamp
  ctx.strokeStyle = 'rgba(166, 36, 28, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(428, 228, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(166, 36, 28, 0.75)';
  ctx.font = 'bold 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ДОПУСК', 428, 224);
  ctx.fillText('1989', 428, 242);

  // Optical punch barcode along bottom margin
  ctx.fillStyle = '#16181a';
  for (let b = 0; b < 28; b++) {
    const bw = b % 3 === 0 ? 7 : 3;
    ctx.fillRect(28 + b * 14, 272, bw, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a photorealistic laminated Soviet security access keycard («ПРОПУСК · КЛЮЧ-КАРТА А/Б»)
 * scaled for clean visual legibility with a crisp red perimeter contour outline.
 */
export function buildAccessKeycardModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  variant: 'A' | 'B'
): THREE.Group {
  const group = new THREE.Group();

  // Enlarged rounded-corner pass card shape (0.198 x 0.125 x 0.008)
  const w = 0.198;
  const h = 0.125;
  const r = 0.011;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

  const cardGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0064,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0014,
    bevelSegments: 2,
  });
  cardGeo.rotateX(Math.PI / 2);

  const faceGeo = new THREE.PlaneGeometry(0.188, 0.116);
  const magStripeGeo = new THREE.PlaneGeometry(0.19, 0.022);
  const chipGeo = new THREE.BoxGeometry(0.026, 0.002, 0.022);
  const slotGeo = new THREE.BoxGeometry(0.028, 0.01, 0.007);
  const ringGeo = new THREE.TorusGeometry(0.017, 0.0026, 8, 16);

  const faceTex = createKeycardFaceTexture(variant);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4cfc0,
    roughness: 0.24,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    emissive: 0xffffff,
    emissiveMap: faceTex,
    emissiveIntensity: 0.05,
    roughness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  });
  const goldChipMat = new THREE.MeshStandardMaterial({
    color: 0xd4a946,
    roughness: 0.24,
    metalness: 0.92,
  });
  const magMat = new THREE.MeshStandardMaterial({
    color: 0x161412,
    roughness: 0.36,
    metalness: 0.28,
  });

  disposables.push(
    cardGeo,
    faceGeo,
    magStripeGeo,
    chipGeo,
    slotGeo,
    ringGeo,
    faceTex,
    bodyMat,
    faceMat,
    goldChipMat,
    magMat
  );

  const body = new THREE.Mesh(cardGeo, bodyMat);
  body.position.y = 0.0036;

  const face = new THREE.Mesh(faceGeo, faceMat);
  face.rotation.x = -Math.PI / 2;
  face.position.set(0, 0.0054, 0);

  const magBack = new THREE.Mesh(magStripeGeo, magMat);
  magBack.rotation.x = Math.PI / 2;
  magBack.position.set(0, -0.0044, -0.028);

  const chip = new THREE.Mesh(chipGeo, goldChipMat);
  chip.position.set(0.058, 0.0058, -0.005);

  // Punched lanyard hole + brushed steel clip ring on left edge
  const slot = new THREE.Mesh(slotGeo, shared.lockerCavityMat);
  slot.position.set(-0.082, 0.0005, 0);
  const clipRing = new THREE.Mesh(ringGeo, shared.wornSteelMat);
  clipRing.rotation.x = Math.PI / 2;
  clipRing.position.set(-0.106, 0.001, 0);

  // Crisp red perimeter contour outline around keycard & steel clip ring
  addRedContourOutline(body, 0.0034, disposables, 0.006);
  addRedContourOutline(clipRing, 0.0022, disposables);

  group.add(body, face, magBack, chip, slot, clipRing);
  return group;
}

