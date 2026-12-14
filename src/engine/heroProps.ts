import * as THREE from 'three';
import type { IndustrialPropsShared } from './industrialProps';

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

// ============================================================================
// PROCEDURAL 1989 SOVIET TEXTURES FOR HERO PROPS
// ============================================================================

function createWoodVeneerTexture(
  seed: number,
  maxAniso: number,
  baseHex = '#3b2416'
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const rand = makeSeededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Rich lacquered Soviet walnut / birch veneer grain lines
  for (let y = 0; y < h; y += 2) {
    const wave = Math.sin(y * 0.045) * 8 + Math.cos(y * 0.017) * 5;
    const tone = 34 + Math.floor(Math.sin(y * 0.13 + wave * 0.1) * 14 + rand() * 8);
    ctx.strokeStyle = `rgba(${tone + 26}, ${tone + 6}, ${Math.max(8, tone - 8)}, 0.42)`;
    ctx.lineWidth = 1.6 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + (rand() - 0.5) * 7,
      w * 0.66,
      y + (rand() - 0.5) * 7,
      w,
      y
    );
    ctx.stroke();
  }

  // Aged varnish darkening along perimeter & scuffed corners
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.18, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10,6,4,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Fine scratches & dust streaks
  for (let i = 0; i < 65; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(165, 130, 96, 0.14)' : 'rgba(12, 8, 6, 0.25)';
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 44, sy + (rand() - 0.5) * 16);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCrtPhosphorTexture(
  variant: 'static' | 'archive',
  maxAniso: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const rand = makeSeededRand(variant === 'archive' ? 4219 : 7811);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Curved dark phosphor tube glass base
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.46, 20, w * 0.5, h * 0.5, w * 0.65);
  if (variant === 'archive') {
    bg.addColorStop(0, '#36685c');
    bg.addColorStop(0.6, '#1e3c36');
    bg.addColorStop(1, '#091110');
  } else {
    bg.addColorStop(0, '#6e8c96');
    bg.addColorStop(0.55, '#35484f');
    bg.addColorStop(1, '#0d1316');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal CRT scanlines & static snow bands
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.34)' : 'rgba(220,245,255,0.06)';
    ctx.fillRect(0, y, w, 1.5);
  }

  if (variant === 'archive') {
    // Soviet VHS Archive Standby OSD
    ctx.strokeStyle = 'rgba(130, 232, 198, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 24, w - 52, h - 48);

    ctx.fillStyle = 'rgba(182, 255, 224, 0.88)';
    ctx.font = 'bold 26px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('АРХИВ К-4 · ВИДЕОПОСТ', 48, 72);

    ctx.font = '18px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(155, 232, 202, 0.72)';
    ctx.fillText('КАНАЛ AV-1 · ЭЛЕКТРОНИКА ВМ-12', 48, 108);
    ctx.fillText('ВСТАВЬТЕ КАССЕТУ VHS [E]', 48, 142);

    // Subtle test-bar color strip at bottom
    const bars = ['#8fa89d', '#a69d52', '#498b88', '#467a52', '#7a4973', '#8a3939', '#314c7a'];
    const bw = (w - 96) / bars.length;
    bars.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.46;
      ctx.fillRect(48 + idx * bw, h - 98, bw, 46);
    });
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(220, 255, 238, 0.75)';
    ctx.font = '16px "IBM Plex Mono", monospace';
    ctx.fillText('REC/PLAY 00:00:00  1989', 48, h - 36);
  } else {
    // Analog Soviet broadcast static & ghosted test-card circle
    for (let i = 0; i < 1600; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sw = 3 + rand() * 24;
      const v = 90 + Math.floor(rand() * 145);
      ctx.fillStyle = `rgba(${v}, ${v + 12}, ${v + 18}, ${0.08 + rand() * 0.24})`;
      ctx.fillRect(sx, sy, sw, 2);
    }
    ctx.strokeStyle = 'rgba(210, 235, 245, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 150, h * 0.5);
    ctx.lineTo(w * 0.5 + 150, h * 0.5);
    ctx.moveTo(w * 0.5, h * 0.5 - 135);
    ctx.lineTo(w * 0.5, h * 0.5 + 135);
    ctx.stroke();
  }

  // Deep curved corner tube vignette + subtle diagonal glass reflection sheen
  const tubeVig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.64);
  tubeVig.addColorStop(0, 'rgba(0,0,0,0)');
  tubeVig.addColorStop(1, 'rgba(2,4,6,0.78)');
  ctx.fillStyle = tubeVig;
  ctx.fillRect(0, 0, w, h);

  const sheen = ctx.createLinearGradient(0, 0, w * 0.65, h * 0.55);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createVhsDeckFasciaTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 144;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Brushed Soviet anodized aluminum faceplate
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#5a6066');
  g.addColorStop(0.5, '#43484e');
  g.addColorStop(1, '#2b2f34');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, w, 1);
  }

  // Dark upper trim strip with model stencil
  ctx.fillStyle = '#14171a';
  ctx.fillRect(10, 10, w - 20, 28);
  ctx.fillStyle = '#d6d4c8';
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';
  ctx.fillText('ЭЛЕКТРОНИКА ВМ-12', 22, 30);
  ctx.fillStyle = '#c89b44';
  ctx.font = '13px "IBM Plex Mono", monospace';
  ctx.fillText('VHS · ГОСТ 25838', 352, 29);

  // Dark cassette loading window graphic on left
  ctx.fillStyle = '#0d1012';
  ctx.fillRect(18, 48, 224, 54);
  ctx.strokeStyle = '#757d84';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 48, 224, 54);
  ctx.fillStyle = 'rgba(200, 206, 210, 0.4)';
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.fillText('КАССЕТА E-180', 82, 80);

  // VFD digital tape counter screen on right
  ctx.fillStyle = '#071411';
  ctx.fillRect(262, 48, 128, 36);
  ctx.strokeStyle = '#334047';
  ctx.strokeRect(262, 48, 128, 36);
  ctx.fillStyle = '#4de8b8';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  ctx.fillText('04:18', 284, 74);

  // Transport button labels along bottom right
  ctx.fillStyle = '#c2c8cc';
  ctx.font = '10px "IBM Plex Mono", monospace';
  const labels = ['ЗАП', 'ВОСПР', '<<', '>>', 'СТОП', 'ПАУЗА'];
  labels.forEach((lbl, idx) => {
    ctx.fillText(lbl, 260 + idx * 40, 128);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRadioDialTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm vintage illuminated Soviet green-amber radio dial scale (ВЭФ-202)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#132418');
  bg.addColorStop(0.5, '#1d3826');
  bg.addColorStop(1, '#0e1b12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Scale rows: ДВ, СВ, КВ1, УКВ
  const bands = [
    { name: 'УКВ', y: 42, nums: ['66', '68', '70', '72', '74'] },
    { name: 'КВ1', y: 84, nums: ['9.5', '10', '11', '11.5', '12'] },
    { name: 'СВ', y: 126, nums: ['525', '700', '1000', '1300', '1605'] },
    { name: 'ДВ', y: 164, nums: ['150', '200', '250', '320', '408'] },
  ];

  bands.forEach((b, bi) => {
    ctx.fillStyle = bi === 0 ? '#f0c46c' : '#8ef0b0';
    ctx.font = 'bold 18px "IBM Plex Mono", monospace';
    ctx.fillText(b.name, 14, b.y);

    ctx.strokeStyle = bi === 0 ? 'rgba(240, 196, 108, 0.7)' : 'rgba(130, 240, 170, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(68, b.y - 6);
    ctx.lineTo(w - 20, b.y - 6);
    ctx.stroke();

    // Frequency ticks
    for (let t = 0; t <= 24; t++) {
      const tx = 74 + (t / 24) * (w - 102);
      const tall = t % 6 === 0 ? 12 : t % 2 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(tx, b.y - 6);
      ctx.lineTo(tx, b.y - 6 - tall);
      ctx.stroke();
    }

    ctx.font = '13px "IBM Plex Mono", monospace';
    b.nums.forEach((num, ni) => {
      const nx = 72 + (ni / (b.nums.length - 1)) * (w - 134);
      ctx.fillText(num, nx, b.y + 11);
    });
  });

  // Bright red vertical tuning needle
  ctx.fillStyle = '#ef3b2d';
  ctx.fillRect(w * 0.62, 10, 5, h - 20);
  ctx.fillStyle = 'rgba(255, 160, 140, 0.75)';
  ctx.fillRect(w * 0.62 + 1, 10, 2, h - 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBottleLabelTexture(variant: number, maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const rand = makeSeededRand(3310 + variant * 89);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged yellowed Soviet paper bottle label with damp stains
  ctx.fillStyle = variant % 2 === 0 ? '#cfc29e' : '#c6b692';
  ctx.fillRect(0, 0, w, h);

  // Moisture stains & dirt splotches
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(92, 68, 38, 0.14)' : 'rgba(32, 26, 18, 0.12)';
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 6 + rand() * 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ornamental Soviet border stripe
  const accent = variant % 2 === 0 ? '#244e3c' : '#6e2820';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 22, w - 36, h - 44);
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 34, w - 60, h - 68);

  // Cyrillic label typography (front half visible nicely around bottle)
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px "Oswald", sans-serif';
  ctx.fillText(variant % 2 === 0 ? 'СТОЛОВАЯ' : 'ЖИГУЛЁВСКОЕ', w * 0.5, 98);

  ctx.fillStyle = '#241e18';
  ctx.font = 'bold 20px "IBM Plex Mono", monospace';
  ctx.fillText('ГОСТ 13273-88 · 0,5 Л', w * 0.5, 138);

  ctx.fillStyle = '#4c4235';
  ctx.font = '15px "IBM Plex Mono", monospace';
  ctx.fillText('МИНПИЩЕПРОМ СССР · КОРПУС-4', w * 0.5, 174);
  ctx.fillText('ЦЕНА 32 КОП. · ПАРТИЯ 89', w * 0.5, 202);

  // Dark weathered grime at torn paper edges
  ctx.fillStyle = 'rgba(26, 20, 14, 0.35)';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 12, w, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSovietBatteryWrapTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const rand = makeSeededRand(5521);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Classic 1989 Soviet «ЭЛЕМЕНТ 373 · МАРС» color bands: deep Soviet red + warm mustard + charcoal
  ctx.fillStyle = '#8e2820';
  ctx.fillRect(0, 0, w, h * 0.44);
  ctx.fillStyle = '#cfa03c';
  ctx.fillRect(0, h * 0.44, w, h * 0.22);
  ctx.fillStyle = '#1f262c';
  ctx.fillRect(0, h * 0.66, w, h * 0.34);

  // Subtle metallic horizontal divider rules
  ctx.fillStyle = '#e2dcc8';
  ctx.fillRect(0, h * 0.43, w, 4);
  ctx.fillRect(0, h * 0.65, w, 4);

  // Scuffs & oxidation near rims
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(210, 204, 188, 0.12)' : 'rgba(18, 14, 12, 0.2)';
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 2 + rand() * 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp Soviet battery label repeated twice so readable from any side
  for (const cx of [w * 0.25, w * 0.75]) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2ead4';
    ctx.font = 'bold 34px "Oswald", sans-serif';
    ctx.fillText('ЭЛЕМЕНТ 373', cx, 66);
    ctx.font = 'bold 16px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#f5d790';
    ctx.fillText('+   МАРС · СССР   +', cx, 98);

    ctx.fillStyle = '#181410';
    ctx.font = 'bold 26px "IBM Plex Mono", monospace';
    ctx.fillText('1,5 В · ГОСТ', cx, 151);

    ctx.fillStyle = '#c8c4b4';
    ctx.font = '15px "IBM Plex Mono", monospace';
    ctx.fillText('А373 · R20 · 1989', cx, 205);
    ctx.fillStyle = '#8b959e';
    ctx.fillText('— — — — — —', cx, 232);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createVhsLabelTexture(tapeIndex: number, maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const rand = makeSeededRand(6600 + tapeIndex * 41);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged off-white archival paper sticker
  ctx.fillStyle = '#ded4bc';
  ctx.fillRect(0, 0, w, h);

  // Red Soviet archive header stripe
  ctx.fillStyle = '#8f261e';
  ctx.fillRect(0, 0, w, 58);

  // Paper aging & grease smudges
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(72, 54, 34, 0.1)';
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 6 + rand() * 18, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f5ecd8';
  ctx.font = 'bold 28px "Oswald", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('СВЕМА · VHS E-180', 22, 40);
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  ctx.fillText('1989', w - 22, 39);

  // Ruled handwriting lines
  ctx.strokeStyle = 'rgba(42, 48, 56, 0.34)';
  ctx.lineWidth = 2;
  for (const ly of [112, 162, 212]) {
    ctx.beginPath();
    ctx.moveTo(22, ly);
    ctx.lineTo(w - 22, ly);
    ctx.stroke();
  }

  const num = `0${(tapeIndex % 6) + 1}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1b1d22';
  ctx.font = 'bold 34px "IBM Plex Mono", monospace';
  ctx.fillText(`АРХИВ К-4 · КАССЕТА №${num}`, 26, 104);
  ctx.font = '24px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#2d333c';
  ctx.fillText('ОБЪЕКТ ЭХО-42 · СЕКРЕТНО', 26, 154);
  ctx.fillStyle = '#7c2019';
  ctx.font = 'bold 20px "IBM Plex Mono", monospace';
  ctx.fillText('НЕ РАЗМАГНИЧИВАТЬ!', 26, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createAnalogGaugeTexture(
  title: string,
  unit: string,
  maxVal: number,
  maxAniso: number
): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  // Aged ivory instrument dial background
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 16, s * 0.5, s * 0.5, s * 0.5);
  g.addColorStop(0, '#e3dcc6');
  g.addColorStop(0.82, '#c8be9e');
  g.addColorStop(1, '#8c8064');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  const cx = s * 0.5;
  const cy = s * 0.56;
  const r = s * 0.37;

  // Scale arc (-145 deg to -35 deg)
  const startA = -Math.PI * 0.82;
  const endA = -Math.PI * 0.18;
  ctx.strokeStyle = '#1b1c1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.stroke();

  // Red high-load danger arc
  ctx.strokeStyle = '#a81e18';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, startA + (endA - startA) * 0.72, endA);
  ctx.stroke();

  // Tick marks & numbers
  const steps = 10;
  ctx.fillStyle = '#181a1c';
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startA + t * (endA - startA);
    const major = i % 2 === 0;
    const r0 = r + 2;
    const r1 = r - (major ? 16 : 9);
    ctx.strokeStyle = i >= 8 ? '#a81e18' : '#181a1c';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
    if (major) {
      const val = Math.round(t * maxVal);
      ctx.fillText(`${val}`, cx + Math.cos(a) * (r - 29), cy + Math.sin(a) * (r - 29) + 6);
    }
  }

  ctx.fillStyle = '#1d2024';
  ctx.font = 'bold 28px "Oswald", sans-serif';
  ctx.fillText(unit, cx, cy - 10);
  ctx.font = 'bold 14px "IBM Plex Mono", monospace';
  ctx.fillText(title, cx, cy + 44);
  ctx.font = '11px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#4f4a3d';
  ctx.fillText('ГОСТ 8711-78 · СССР', cx, cy + 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBreakerDiagramTexture(maxAniso: number, variant: 'schematic' | 'log' = 'schematic'): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged, oil-stained Soviet yellowed drafting paper pasted inside cabinet door
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#c6ba93');
  grad.addColorStop(0.55, '#b8ab83');
  grad.addColorStop(1, '#9e916b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Grime & water-stain blotches along edges
  const stain = ctx.createRadialGradient(w * 0.8, h * 0.85, 8, w * 0.8, h * 0.85, 110);
  stain.addColorStop(0, 'rgba(62, 42, 22, 0.34)');
  stain.addColorStop(1, 'rgba(62, 42, 22, 0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 0, w, h);

  // Corner aged masking tape strips
  ctx.fillStyle = 'rgba(210, 198, 152, 0.72)';
  for (const [tx, ty, rot] of [
    [16, 14, -0.65],
    [w - 16, 14, 0.65],
    [16, h - 14, 0.65],
    [w - 16, h - 14, -0.65],
  ] as const) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.fillRect(-16, -6, 32, 12);
    ctx.restore();
  }

  ctx.strokeStyle = '#1e242b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.fillStyle = '#171b20';
  ctx.textAlign = 'center';
  if (variant === 'schematic') {
    ctx.font = 'bold 17px "IBM Plex Mono", monospace';
    ctx.fillText('СХЕМА ВРУ · ЩР-89', w * 0.5, 42);
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.fillText('380В · 3 ФАЗЫ · 50ГЦ · ГОСТ 79', w * 0.5, 60);

    // 3-phase color-coded busbar lines
    const phaseColors = ['#7c6410', '#1f5434', '#7a1f1b'];
    for (let i = 0; i < 3; i++) {
      const y = 86 + i * 16;
      ctx.strokeStyle = phaseColors[i];
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(26, y);
      ctx.lineTo(w - 26, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#1e2630';
    ctx.lineWidth = 1.8;
    for (let col = 0; col < 4; col++) {
      const x = 48 + col * 52;
      ctx.beginPath();
      ctx.moveTo(x, 86 + (col % 3) * 16);
      ctx.lineTo(x, 286);
      ctx.stroke();
      // Solder node dot
      ctx.fillStyle = '#1e2630';
      ctx.beginPath();
      ctx.arc(x, 86 + (col % 3) * 16, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Upper & lower fuse rectangles
      for (const fy of [148, 214]) {
        ctx.fillStyle = '#c4b892';
        ctx.fillRect(x - 9, fy, 18, 36);
        ctx.strokeRect(x - 9, fy, 18, 36);
        ctx.beginPath();
        ctx.moveTo(x, fy);
        ctx.lineTo(x, fy + 36);
        ctx.stroke();
      }
      ctx.fillStyle = '#1b2026';
      ctx.font = 'bold 11px "IBM Plex Mono", monospace';
      ctx.fillText(`Ф${col + 1}/Ф${col + 5}`, x, 308);
    }

    // Faded blue OTK inspection stamp
    ctx.save();
    ctx.translate(184, 336);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(32, 64, 128, 0.52)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-36, -15, 72, 30);
    ctx.fillStyle = 'rgba(32, 64, 128, 0.56)';
    ctx.font = 'bold 10px "IBM Plex Mono", monospace';
    ctx.fillText('ОТК-4 · 1986', 0, 4);
    ctx.restore();

    ctx.fillStyle = '#7e1c16';
    ctx.font = 'bold 12px "IBM Plex Mono", monospace';
    ctx.fillText('НЕ ВКЛЮЧАТЬ! РАБОТАЮТ ЛЮДИ', w * 0.5, 360);
  } else {
    ctx.font = 'bold 16px "IBM Plex Mono", monospace';
    ctx.fillText('ЖУРНАЛ ЩИТКА №4', w * 0.5, 42);
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.fillText('ДИСПЕТЧЕРСКАЯ · БЛОК А', w * 0.5, 60);

    ctx.strokeStyle = '#2a3036';
    ctx.lineWidth = 1.2;
    ctx.textAlign = 'left';
    const rows = [
      'Ф1-Ф2: ОСВЕЩЕНИЕ ЭТ.1',
      'Ф3-Ф4: ГЕРМОЗАТВОРЫ',
      'Ф5-Ф6: ВЕНТИЛЯЦИЯ БЛ.2',
      'Ф7-Ф8: ГЛАВНЫЙ ВЫХОД',
      '14.11: ПРОБОЙ ФАЗЫ B',
      '19.11: ЗАМЕНА ПН-2 250А',
      '27.11: ВЫБИВАЕТ АВТОМАТ',
      '03.12: НЕ СПУСКАТЬСЯ...',
    ];
    rows.forEach((line, idx) => {
      const y = 98 + idx * 30;
      ctx.beginPath();
      ctx.moveTo(24, y + 7);
      ctx.lineTo(w - 24, y + 7);
      ctx.stroke();
      ctx.fillStyle = idx === rows.length - 1 ? '#6e1612' : '#1b2025';
      ctx.font = idx === rows.length - 1 ? 'bold 11px "IBM Plex Mono", monospace' : '11px "IBM Plex Mono", monospace';
      ctx.fillText(line, 26, y);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBreakerCabinetEnamelTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Weathered Soviet olive-grey industrial hammered enamel
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#373f3c');
  bg.addColorStop(0.5, '#2d3431');
  bg.addColorStop(1, '#222725');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Hammered-enamel micro-pitting & steel speckles
  let seed = 41827;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2.8;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(130,142,136,0.08)' : 'rgba(12,14,13,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = bright ? 'rgba(170,170,170,0.22)' : 'rgba(78,78,78,0.22)';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Rust streaks dripping down from top rivets & bottom grime band
  for (let i = 0; i < 24; i++) {
    const rx = rand() * size;
    const ry = rand() * size * 0.72;
    const rh = 34 + rand() * 140;
    const rw = 3 + rand() * 9;
    const rg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    rg.addColorStop(0, 'rgba(98, 44, 18, 0.42)');
    rg.addColorStop(0.55, 'rgba(78, 36, 15, 0.22)');
    rg.addColorStop(1, 'rgba(78, 36, 15, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx - rw * 0.5, ry, rw, rh);
  }

  // Edge scratches exposing dark raw steel
  ctx.strokeStyle = 'rgba(155, 165, 162, 0.24)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 44, sy + (rand() - 0.5) * 32);
    ctx.stroke();
  }

  // Oil-darkened bottom skirt
  const grime = ctx.createLinearGradient(0, size * 0.74, 0, size);
  grime.addColorStop(0, 'rgba(10, 12, 10, 0)');
  grime.addColorStop(1, 'rgba(10, 12, 10, 0.55)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, size * 0.74, size, size * 0.26);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createBreakerHazardKickTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#191b1c';
  ctx.fillRect(0, 0, w, h);

  // Weathered industrial yellow/black diagonal hazard stripes
  ctx.fillStyle = '#a88322';
  for (let x = -h; x < w + h; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 24, h);
    ctx.lineTo(x + 24 + h * 0.7, 0);
    ctx.lineTo(x + h * 0.7, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Heavy grime/scuff darkening over stripes so it looks genuinely Soviet-aged
  const grime = ctx.createLinearGradient(0, 0, 0, h);
  grime.addColorStop(0, 'rgba(12, 12, 10, 0.42)');
  grime.addColorStop(0.5, 'rgba(20, 18, 14, 0.26)');
  grime.addColorStop(1, 'rgba(8, 8, 8, 0.68)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#151718';
  ctx.fillRect(w * 0.28, 22, w * 0.44, h - 44);
  ctx.strokeStyle = '#9c7820';
  ctx.lineWidth = 3;
  ctx.strokeRect(w * 0.28, 22, w * 0.44, h - 44);
  ctx.fillStyle = '#d4b24c';
  ctx.font = 'bold 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ВРУ-380В · ЩР-89', w * 0.5, h * 0.5 + 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// ============================================================================
// 1. PHOTOREALISTIC SOVIET CRT TELEVISION («ГОРИЗОНТ Ц-257»)
// ============================================================================

export function buildSovietCrtTvModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  active: boolean,
  options?: { withCart?: boolean; screenVariant?: 'static' | 'archive' }
): { root: THREE.Group; screenMat: THREE.MeshStandardMaterial } {
  const withCart = options?.withCart ?? true;
  const screenVariant = options?.screenVariant ?? 'static';
  const root = new THREE.Group();

  const woodTex = createWoodVeneerTexture(withCart ? 1104 : 1192, maxAniso, '#462b1c');
  const crtTex = createCrtPhosphorTexture(screenVariant, maxAniso);

  const woodMat = new THREE.MeshPhysicalMaterial({
    map: woodTex,
    roughness: 0.44,
    metalness: 0.04,
    clearcoat: 0.36,
    clearcoatRoughness: 0.38,
  });
  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: 0x16181b,
    roughness: 0.48,
    metalness: 0.14,
  });
  const alumMat = new THREE.MeshStandardMaterial({
    color: 0x8d959c,
    roughness: 0.34,
    metalness: 0.82,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6dc,
    roughness: 0.18,
    metalness: 0.94,
  });
  const redJewelMat = new THREE.MeshStandardMaterial({
    color: 0xb81d18,
    emissive: 0xaa1812,
    emissiveIntensity: active || screenVariant === 'archive' ? 1.8 : 0.22,
    roughness: 0.2,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: crtTex,
    color: screenVariant === 'archive' ? 0xc2ebe0 : 0xd4e8f0,
    emissive: screenVariant === 'archive' ? 0x2a7a68 : 0x9cd2e6,
    emissiveMap: crtTex,
    emissiveIntensity: screenVariant === 'archive' ? 1.25 : active ? 2.0 : 0.06,
    roughness: 0.12,
    metalness: 0.16,
  });
  const glassSheenMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8eef5,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  disposables.push(woodTex, crtTex, woodMat, bakeliteMat, alumMat, chromeMat, redJewelMat, screenMat, glassSheenMat);

  let tvBaseY = 0;

  if (withCart) {
    // 4-legged tubular Soviet steel AV rolling cart (0.68 x 0.56 x 0.48)
    const cartTopY = 0.55;
    const legGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.51, 8);
    const shelfGeo = new THREE.BoxGeometry(0.68, 0.026, 0.48);
    const rimHGeo = new THREE.BoxGeometry(0.7, 0.036, 0.018);
    const rimSGeo = new THREE.BoxGeometry(0.018, 0.036, 0.48);
    const wheelGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10);
    const casterForkGeo = new THREE.BoxGeometry(0.024, 0.034, 0.028);
    disposables.push(legGeo, shelfGeo, rimHGeo, rimSGeo, wheelGeo, casterForkGeo);

    const topShelf = new THREE.Mesh(shelfGeo, shared.darkIronMat);
    topShelf.position.y = cartTopY;
    const botShelf = new THREE.Mesh(shelfGeo, shared.gunmetalMat);
    botShelf.position.y = 0.17;
    root.add(topShelf, botShelf);

    // Lip rails on top shelf
    for (const rz of [-0.236, 0.236]) {
      const r = new THREE.Mesh(rimHGeo, shared.wornSteelMat);
      r.position.set(0, cartTopY + 0.012, rz);
      root.add(r);
    }
    for (const rx of [-0.336, 0.336]) {
      const r = new THREE.Mesh(rimSGeo, shared.wornSteelMat);
      r.position.set(rx, cartTopY + 0.012, 0);
      root.add(r);
    }

    for (const lx of [-0.31, 0.31]) {
      for (const lz of [-0.21, 0.21]) {
        const leg = new THREE.Mesh(legGeo, shared.darkIronMat);
        leg.position.set(lx, 0.305, lz);
        const fork = new THREE.Mesh(casterForkGeo, shared.wornSteelMat);
        fork.position.set(lx, 0.044, lz);
        const wheel = new THREE.Mesh(wheelGeo, bakeliteMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(lx, 0.026, lz);
        root.add(leg, fork, wheel);
      }
    }

    tvBaseY = cartTopY + 0.014;
  }

  const tvGroup = new THREE.Group();
  tvGroup.position.y = tvBaseY;

  // Rubber feet under cabinet
  const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.02, 8);
  disposables.push(footGeo);
  for (const fx of [-0.24, 0.24]) {
    for (const fz of [-0.15, 0.15]) {
      const ft = new THREE.Mesh(footGeo, bakeliteMat);
      ft.position.set(fx, 0.01, fz);
      tvGroup.add(ft);
    }
  }

  // Main lacquered walnut-veneer cabinet (0.64 x 0.48 x 0.34) + rear tapered CRT neck housing
  const cabGeo = new THREE.BoxGeometry(0.64, 0.48, 0.34);
  const rearNeckGeo = new THREE.BoxGeometry(0.36, 0.31, 0.16);
  const trimHGeo = new THREE.BoxGeometry(0.656, 0.022, 0.356);
  const frontMaskGeo = new THREE.BoxGeometry(0.60, 0.44, 0.032);
  const screenBezelTopGeo = new THREE.BoxGeometry(0.45, 0.032, 0.045);
  const screenBezelSideGeo = new THREE.BoxGeometry(0.032, 0.38, 0.045);
  const screenCavityGeo = new THREE.BoxGeometry(0.415, 0.335, 0.03);
  const ctrlPanelGeo = new THREE.BoxGeometry(0.135, 0.42, 0.024);
  const speakerSlatGeo = new THREE.BoxGeometry(0.105, 0.009, 0.014);
  const knobBigGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.026, 14);
  const knobCapGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.008, 12);
  const knobSmallGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.02, 10);
  const powerBtnGeo = new THREE.BoxGeometry(0.028, 0.018, 0.022);
  const jewelGeo = new THREE.SphereGeometry(0.008, 8, 8);
  const antDomeGeo = new THREE.SphereGeometry(0.036, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const antRodLowerGeo = new THREE.CylinderGeometry(0.0045, 0.006, 0.24, 8);
  const antRodUpperGeo = new THREE.CylinderGeometry(0.0028, 0.004, 0.24, 8);
  const antTipGeo = new THREE.SphereGeometry(0.008, 8, 8);

  // Convex curved CRT phosphor tube & outer glass lens (flattened sphere cap!)
  const crtScreenGeo = new THREE.SphereGeometry(0.54, 22, 16, -0.39, 0.78, Math.PI * 0.5 - 0.31, 0.62);

  disposables.push(
    cabGeo,
    rearNeckGeo,
    trimHGeo,
    frontMaskGeo,
    screenBezelTopGeo,
    screenBezelSideGeo,
    screenCavityGeo,
    ctrlPanelGeo,
    speakerSlatGeo,
    knobBigGeo,
    knobCapGeo,
    knobSmallGeo,
    powerBtnGeo,
    jewelGeo,
    antDomeGeo,
    antRodLowerGeo,
    antRodUpperGeo,
    antTipGeo,
    crtScreenGeo
  );

  const cab = new THREE.Mesh(cabGeo, woodMat);
  cab.position.set(0, 0.26, 0);
  const rearNeck = new THREE.Mesh(rearNeckGeo, bakeliteMat);
  rearNeck.position.set(-0.04, 0.26, -0.23);
  const topTrim = new THREE.Mesh(trimHGeo, woodMat);
  topTrim.position.set(0, 0.502, 0);
  const botTrim = new THREE.Mesh(trimHGeo, bakeliteMat);
  botTrim.position.set(0, 0.022, 0);

  const frontMask = new THREE.Mesh(frontMaskGeo, bakeliteMat);
  frontMask.position.set(0, 0.26, 0.164);

  // Recessed CRT screen bezel frame (left side of TV front)
  const scX = -0.068;
  const scY = 0.268;
  const scCav = new THREE.Mesh(screenCavityGeo, shared.lockerCavityMat);
  scCav.position.set(scX, scY, 0.168);
  const bzTop = new THREE.Mesh(screenBezelTopGeo, bakeliteMat);
  bzTop.position.set(scX, scY + 0.175, 0.18);
  const bzBot = new THREE.Mesh(screenBezelTopGeo, bakeliteMat);
  bzBot.position.set(scX, scY - 0.175, 0.18);
  const bzL = new THREE.Mesh(screenBezelSideGeo, bakeliteMat);
  bzL.position.set(scX - 0.21, scY, 0.18);
  const bzR = new THREE.Mesh(screenBezelSideGeo, bakeliteMat);
  bzR.position.set(scX + 0.21, scY, 0.18);

  // Curved convex CRT phosphor screen facing +Z
  const crtMesh = new THREE.Mesh(crtScreenGeo, screenMat);
  crtMesh.rotation.y = Math.PI * 0.5;
  crtMesh.scale.set(0.24, 1.0, 1.0);
  crtMesh.position.set(scX, scY, 0.068);

  const crtGlass = new THREE.Mesh(crtScreenGeo, glassSheenMat);
  crtGlass.rotation.y = Math.PI * 0.5;
  crtGlass.scale.set(0.245, 1.005, 1.005);
  crtGlass.position.set(scX, scY, 0.072);

  // Right-side Soviet anodized aluminum control strip
  const ctrlX = 0.225;
  const ctrlPanel = new THREE.Mesh(ctrlPanelGeo, alumMat);
  ctrlPanel.position.set(ctrlX, 0.262, 0.174);

  // Twin VHF/UHF channel selector rotary dials with chrome caps
  for (const ky of [0.395, 0.322]) {
    const kn = new THREE.Mesh(knobBigGeo, bakeliteMat);
    kn.rotation.x = Math.PI / 2;
    kn.position.set(ctrlX, ky, 0.194);
    const cap = new THREE.Mesh(knobCapGeo, chromeMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(ctrlX, ky, 0.208);
    tvGroup.add(kn, cap);
  }

  // 3 fine brightness/contrast/volume dials
  for (let i = 0; i < 3; i++) {
    const sk = new THREE.Mesh(knobSmallGeo, bakeliteMat);
    sk.rotation.x = Math.PI / 2;
    sk.position.set(ctrlX - 0.036 + i * 0.036, 0.258, 0.192);
    tvGroup.add(sk);
  }

  // Ribbed speaker grille below knobs
  for (let s = 0; s < 8; s++) {
    const slat = new THREE.Mesh(speakerSlatGeo, bakeliteMat);
    slat.position.set(ctrlX, 0.125 + s * 0.0145, 0.186);
    tvGroup.add(slat);
  }

  // Mechanical red power switch + ruby pilot lamp
  const pBtn = new THREE.Mesh(powerBtnGeo, bakeliteMat);
  pBtn.position.set(ctrlX - 0.025, 0.082, 0.19);
  const jewel = new THREE.Mesh(jewelGeo, redJewelMat);
  jewel.position.set(ctrlX + 0.034, 0.082, 0.192);

  // Twin chrome rabbit-ear telescopic antennas on top
  const antDome = new THREE.Mesh(antDomeGeo, bakeliteMat);
  antDome.position.set(0.05, 0.51, -0.02);
  tvGroup.add(antDome);

  for (const side of [-1, 1]) {
    const antPivot = new THREE.Group();
    antPivot.position.set(0.05 + side * 0.012, 0.532, -0.02);
    antPivot.rotation.z = side * -0.52;
    antPivot.rotation.x = -0.14;
    const lower = new THREE.Mesh(antRodLowerGeo, chromeMat);
    lower.position.y = 0.12;
    const upper = new THREE.Mesh(antRodUpperGeo, chromeMat);
    upper.position.y = 0.34;
    const tip = new THREE.Mesh(antTipGeo, redJewelMat);
    tip.position.y = 0.46;
    antPivot.add(lower, upper, tip);
    tvGroup.add(antPivot);
  }

  tvGroup.add(
    cab,
    rearNeck,
    topTrim,
    botTrim,
    frontMask,
    scCav,
    bzTop,
    bzBot,
    bzL,
    bzR,
    crtMesh,
    crtGlass,
    ctrlPanel,
    pBtn,
    jewel
  );

  root.add(tvGroup);
  return { root, screenMat };
}

// ============================================================================
// 2. DISPATCH VHS ARCHIVE DECK («ЭЛЕКТРОНИКА ВМ-12») + CRT STATION
// ============================================================================

export function buildSovietVhsVideoStation(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  buildDeskFn: () => THREE.Group
): {
  root: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  defaultScreenMap: THREE.Texture | null;
} {
  const root = new THREE.Group();

  const desk = buildDeskFn();
  desk.scale.set(0.86, 0.96, 0.78);
  root.add(desk);

  const deckBaseY = 0.745;

  const fasciaTex = createVhsDeckFasciaTexture(maxAniso);
  const deckBodyMat = new THREE.MeshStandardMaterial({
    color: 0x262a2e,
    roughness: 0.46,
    metalness: 0.62,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    map: fasciaTex,
    roughness: 0.34,
    metalness: 0.72,
  });
  const btnSilverMat = new THREE.MeshStandardMaterial({
    color: 0xaab2b8,
    roughness: 0.3,
    metalness: 0.84,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf2a93b,
    emissive: 0xe69524,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const deckGeo = new THREE.BoxGeometry(0.56, 0.145, 0.39);
  const fasciaGeo = new THREE.PlaneGeometry(0.54, 0.135);
  const slotRecessGeo = new THREE.BoxGeometry(0.23, 0.045, 0.022);
  const btnGeo = new THREE.BoxGeometry(0.032, 0.022, 0.024);
  const ledGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const footGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.016, 8);

  disposables.push(
    fasciaTex,
    deckBodyMat,
    fasciaMat,
    btnSilverMat,
    ledMat,
    deckGeo,
    fasciaGeo,
    slotRecessGeo,
    btnGeo,
    ledGeo,
    footGeo
  );

  // VHS Deck housing
  const deckBody = new THREE.Mesh(deckGeo, deckBodyMat);
  deckBody.position.set(-0.04, deckBaseY + 0.082, 0.01);
  const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
  fascia.position.set(-0.04, deckBaseY + 0.082, 0.207);
  const slotRecess = new THREE.Mesh(slotRecessGeo, shared.lockerCavityMat);
  slotRecess.position.set(-0.175, deckBaseY + 0.084, 0.202);
  root.add(deckBody, fascia, slotRecess);

  for (const fx of [-0.27, 0.19]) {
    for (const fz of [-0.14, 0.16]) {
      const ft = new THREE.Mesh(footGeo, shared.darkIronMat);
      ft.position.set(fx, deckBaseY + 0.008, fz);
      root.add(ft);
    }
  }

  // 6 mechanical brushed-aluminum transport piano keys
  for (let i = 0; i < 6; i++) {
    const key = new THREE.Mesh(btnGeo, btnSilverMat);
    key.position.set(0.01 + i * 0.039, deckBaseY + 0.048, 0.21);
    root.add(key);
  }

  const led = new THREE.Mesh(ledGeo, ledMat);
  led.position.set(0.195, deckBaseY + 0.118, 0.212);
  root.add(led);

  // Coiled black RCA video cable looping from rear of VHS deck up into rear of CRT TV
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, deckBaseY + 0.1, -0.18),
    new THREE.Vector3(-0.24, deckBaseY + 0.15, -0.25),
    new THREE.Vector3(-0.22, deckBaseY + 0.34, -0.26),
    new THREE.Vector3(-0.14, deckBaseY + 0.38, -0.21),
  ]);
  const cableGeo = new THREE.TubeGeometry(cableCurve, 14, 0.007, 6, false);
  disposables.push(cableGeo);
  const cable = new THREE.Mesh(cableGeo, shared.darkIronMat);
  root.add(cable);

  // Mounted Soviet «Горизонт Ц-257» CRT monitor resting cleanly atop the VHS deck
  const crt = buildSovietCrtTvModel(shared, disposables, maxAniso, true, {
    withCart: false,
    screenVariant: 'archive',
  });
  crt.root.scale.setScalar(0.88);
  crt.root.position.set(-0.04, deckBaseY + 0.154, -0.01);
  root.add(crt.root);

  // Stack of 2 archive VHS cassettes resting beside the deck on the desk
  const tape1 = buildVhsCassetteModel(disposables, maxAniso, 0);
  tape1.position.set(0.32, deckBaseY + 0.018, 0.07);
  tape1.rotation.y = 0.28;
  const tape2 = buildVhsCassetteModel(disposables, maxAniso, 1);
  tape2.position.set(0.31, deckBaseY + 0.052, 0.06);
  tape2.rotation.y = 0.08;
  root.add(tape1, tape2);

  return {
    root,
    screenMat: crt.screenMat,
    ledMat,
    defaultScreenMap: crt.screenMat.map,
  };
}

// ============================================================================
// 3. PHOTOREALISTIC SOVIET SHORTWAVE RADIO («ВЭФ-202») ON WORKSHOP STOOL
// ============================================================================

export function buildSovietRadioModel(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  active: boolean
): { root: THREE.Group; dialMat: THREE.MeshStandardMaterial } {
  const root = new THREE.Group();

  const dialTex = createRadioDialTexture(maxAniso);
  const stoolWoodTex = createWoodVeneerTexture(2244, maxAniso, '#36271d');

  const stoolWoodMat = new THREE.MeshStandardMaterial({
    map: stoolWoodTex,
    roughness: 0.78,
    metalness: 0.05,
  });
  const eboniteMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d20,
    bumpMap: shared.gunmetalBump,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.16,
  });
  const alumFaceMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2a8,
    roughness: 0.32,
    metalness: 0.84,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd4dbe0,
    roughness: 0.16,
    metalness: 0.94,
  });
  const ivoryKeyMat = new THREE.MeshStandardMaterial({
    color: 0xc8c0a8,
    roughness: 0.42,
    metalness: 0.08,
  });
  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    color: 0xc8ebd2,
    emissive: 0x45d678,
    emissiveMap: dialTex,
    emissiveIntensity: active ? 2.1 : 0.09,
    roughness: 0.16,
    metalness: 0.1,
  });
  const dialGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  // 4-legged weathered timber & iron workshop stool (height 0.62)
  const seatGeo = new THREE.BoxGeometry(0.54, 0.042, 0.40);
  const apronXGeo = new THREE.BoxGeometry(0.46, 0.07, 0.025);
  const apronZGeo = new THREE.BoxGeometry(0.025, 0.07, 0.32);
  const legGeo = new THREE.BoxGeometry(0.042, 0.60, 0.042);
  const stretcherXGeo = new THREE.BoxGeometry(0.46, 0.028, 0.028);
  const stretcherZGeo = new THREE.BoxGeometry(0.028, 0.028, 0.32);

  // VEF-202 Radio body geometry
  const bodyGeo = new THREE.BoxGeometry(0.38, 0.235, 0.128);
  const chromeTrimHGeo = new THREE.BoxGeometry(0.388, 0.011, 0.134);
  const grilleRecessGeo = new THREE.BoxGeometry(0.215, 0.132, 0.012);
  const grilleBarGeo = new THREE.BoxGeometry(0.212, 0.008, 0.014);
  const dialPlaneGeo = new THREE.PlaneGeometry(0.335, 0.068);
  const dialBezelGeo = new THREE.BoxGeometry(0.352, 0.082, 0.014);
  const keyGeo = new THREE.BoxGeometry(0.026, 0.016, 0.026);
  const knobGeo = new THREE.CylinderGeometry(0.021, 0.023, 0.024, 14);
  const handleSideGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.135, 8);
  const handleTopGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.34, 8);
  const antBaseGeo = new THREE.CylinderGeometry(0.0065, 0.0085, 0.26, 8);
  const antMidGeo = new THREE.CylinderGeometry(0.0042, 0.006, 0.26, 8);
  const antTopGeo = new THREE.CylinderGeometry(0.0024, 0.0038, 0.22, 8);
  const antBallGeo = new THREE.SphereGeometry(0.007, 8, 8);

  disposables.push(
    dialTex,
    stoolWoodTex,
    stoolWoodMat,
    eboniteMat,
    alumFaceMat,
    chromeMat,
    ivoryKeyMat,
    dialMat,
    dialGlassMat,
    seatGeo,
    apronXGeo,
    apronZGeo,
    legGeo,
    stretcherXGeo,
    stretcherZGeo,
    bodyGeo,
    chromeTrimHGeo,
    grilleRecessGeo,
    grilleBarGeo,
    dialPlaneGeo,
    dialBezelGeo,
    keyGeo,
    knobGeo,
    handleSideGeo,
    handleTopGeo,
    antBaseGeo,
    antMidGeo,
    antTopGeo,
    antBallGeo
  );

  // Stool assembly
  const seat = new THREE.Mesh(seatGeo, stoolWoodMat);
  seat.position.y = 0.60;
  root.add(seat);

  for (const az of [-0.155, 0.155]) {
    const ap = new THREE.Mesh(apronXGeo, shared.darkIronMat);
    ap.position.set(0, 0.545, az);
    const st = new THREE.Mesh(stretcherXGeo, stoolWoodMat);
    st.position.set(0, 0.18, az);
    root.add(ap, st);
  }
  for (const ax of [-0.225, 0.225]) {
    const ap = new THREE.Mesh(apronZGeo, shared.darkIronMat);
    ap.position.set(ax, 0.545, 0);
    const st = new THREE.Mesh(stretcherZGeo, stoolWoodMat);
    st.position.set(ax, 0.18, 0);
    root.add(ap, st);
  }
  for (const lx of [-0.225, 0.225]) {
    for (const lz of [-0.155, 0.155]) {
      const leg = new THREE.Mesh(legGeo, stoolWoodMat);
      leg.position.set(lx, 0.30, lz);
      root.add(leg);
    }
  }

  // Radio resting atop stool at y = 0.621
  const rGroup = new THREE.Group();
  rGroup.position.set(0, 0.622, 0);
  rGroup.rotation.y = 0.08;

  const body = new THREE.Mesh(bodyGeo, eboniteMat);
  body.position.y = 0.118;
  const trimTop = new THREE.Mesh(chromeTrimHGeo, alumFaceMat);
  trimTop.position.y = 0.23;
  const trimBot = new THREE.Mesh(chromeTrimHGeo, alumFaceMat);
  trimBot.position.y = 0.012;
  rGroup.add(body, trimTop, trimBot);

  // Backlit upper frequency dial window
  const dialBezel = new THREE.Mesh(dialBezelGeo, alumFaceMat);
  dialBezel.position.set(0, 0.182, 0.062);
  const dial = new THREE.Mesh(dialPlaneGeo, dialMat);
  dial.position.set(0, 0.182, 0.071);
  const dialGlass = new THREE.Mesh(dialPlaneGeo, dialGlassMat);
  dialGlass.position.set(0, 0.182, 0.073);
  rGroup.add(dialBezel, dial, dialGlass);

  // Left louvered brushed-aluminum speaker grille
  const gRecess = new THREE.Mesh(grilleRecessGeo, shared.lockerCavityMat);
  gRecess.position.set(-0.068, 0.074, 0.062);
  rGroup.add(gRecess);
  for (let i = 0; i < 8; i++) {
    const bar = new THREE.Mesh(grilleBarGeo, alumFaceMat);
    bar.position.set(-0.068, 0.019 + i * 0.0155, 0.069);
    rGroup.add(bar);
  }

  // 5 ivory piano-key band selector buttons on top deck
  for (let k = 0; k < 5; k++) {
    const key = new THREE.Mesh(keyGeo, ivoryKeyMat);
    key.position.set(-0.08 + k * 0.036, 0.242, 0.012);
    rGroup.add(key);
  }

  // Twin knurled chrome-and-ebonite tuning & volume knobs (right lower front + side)
  const knob1 = new THREE.Mesh(knobGeo, chromeMat);
  knob1.rotation.x = Math.PI / 2;
  knob1.position.set(0.118, 0.095, 0.072);
  const knob2 = new THREE.Mesh(knobGeo, eboniteMat);
  knob2.rotation.x = Math.PI / 2;
  knob2.scale.setScalar(0.78);
  knob2.position.set(0.118, 0.044, 0.072);
  const sideDrum = new THREE.Mesh(knobGeo, alumFaceMat);
  sideDrum.rotation.z = Math.PI / 2;
  sideDrum.position.set(0.196, 0.115, 0);
  rGroup.add(knob1, knob2, sideDrum);

  // Hinged chrome tubular carry handle arched slightly back
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, 0.19, 0);
  handleGroup.rotation.x = -0.35;
  const hLeft = new THREE.Mesh(handleSideGeo, chromeMat);
  hLeft.position.set(-0.172, 0.065, 0);
  const hRight = new THREE.Mesh(handleSideGeo, chromeMat);
  hRight.position.set(0.172, 0.065, 0);
  const hBar = new THREE.Mesh(handleTopGeo, chromeMat);
  hBar.rotation.z = Math.PI / 2;
  hBar.position.set(0, 0.132, 0);
  handleGroup.add(hLeft, hRight, hBar);
  rGroup.add(handleGroup);

  // Multi-stage stepped chrome telescopic whip antenna
  const antPivot = new THREE.Group();
  antPivot.position.set(0.155, 0.236, -0.032);
  antPivot.rotation.z = -0.26;
  antPivot.rotation.x = -0.08;
  const a1 = new THREE.Mesh(antBaseGeo, chromeMat);
  a1.position.y = 0.13;
  const a2 = new THREE.Mesh(antMidGeo, chromeMat);
  a2.position.y = 0.37;
  const a3 = new THREE.Mesh(antTopGeo, chromeMat);
  a3.position.y = 0.59;
  const aBall = new THREE.Mesh(antBallGeo, chromeMat);
  aBall.position.y = 0.705;
  antPivot.add(a1, a2, a3, aBall);
  rGroup.add(antPivot);

  root.add(rGroup);
  return { root, dialMat };
}

// ============================================================================
// 4. PHOTOREALISTIC SOVIET GLASS BOTTLE («ЧЕБУРАШКА» 0.5L) & LAB TABLE
// ============================================================================

export function buildSovietGlassBottleModel(
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  variant = 0
): THREE.Group {
  const group = new THREE.Group();

  // Lathe profile centered so y = -0.095 is bottom and max barrel radius = 0.045
  // (matches computePickupRestTransform baseY + 0.049 when lying horizontally!)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.086), // concave punt inside base
    new THREE.Vector2(0.032, -0.095),
    new THREE.Vector2(0.043, -0.094),
    new THREE.Vector2(0.045, -0.084),
    new THREE.Vector2(0.045, 0.022), // straight cylindrical body
    new THREE.Vector2(0.043, 0.042), // classic Soviet «Чебурашка» shoulder curve
    new THREE.Vector2(0.034, 0.068),
    new THREE.Vector2(0.022, 0.096),
    new THREE.Vector2(0.0155, 0.125), // slender neck
    new THREE.Vector2(0.015, 0.152),
    new THREE.Vector2(0.0185, 0.158), // glass pouring collar ring
    new THREE.Vector2(0.0155, 0.164),
    new THREE.Vector2(0.0172, 0.172), // rounded lip
    new THREE.Vector2(0.012, 0.172),
  ];

  const bottleGeo = new THREE.LatheGeometry(profile, 20);
  const labelGeo = new THREE.CylinderGeometry(0.0458, 0.0458, 0.082, 20, 1, true);
  const capGeo = new THREE.CylinderGeometry(0.0175, 0.0188, 0.011, 14);
  const dregsGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.036, 14);

  const labelTex = createBottleLabelTexture(variant, maxAniso);
  const isAmber = variant % 3 === 2;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isAmber ? 0x6b421a : 0x26633d,
    emissive: isAmber ? 0x1a0e04 : 0x081e11,
    emissiveIntensity: 0.22,
    roughness: 0.07,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.78,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x7a5c3a,
    roughness: 0.56,
    metalness: 0.72,
  });
  const dregsMat = new THREE.MeshStandardMaterial({
    color: 0x18130c,
    roughness: 0.18,
    transparent: true,
    opacity: 0.85,
  });

  disposables.push(bottleGeo, labelGeo, capGeo, dregsGeo, labelTex, glassMat, labelMat, capMat, dregsMat);

  const bottleMesh = new THREE.Mesh(bottleGeo, glassMat);
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.y = -0.032;
  const dregs = new THREE.Mesh(dregsGeo, dregsMat);
  dregs.position.y = -0.068;

  group.add(bottleMesh, labelMesh, dregs);

  // Some bottles have crimped rusted crown caps, some are uncapped
  if (variant % 2 === 0) {
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.175;
    group.add(cap);
  }

  return group;
}

export function buildBreakableBottleTable(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number
): { root: THREE.Group; intactGroup: THREE.Group; shatteredGroup: THREE.Group } {
  const root = new THREE.Group();

  const tableWoodTex = createWoodVeneerTexture(3108, maxAniso, '#463021');
  const tableWoodMat = new THREE.MeshStandardMaterial({
    map: tableWoodTex,
    roughness: 0.84,
    metalness: 0.04,
  });
  const tableDarkWoodMat = new THREE.MeshStandardMaterial({
    map: tableWoodTex,
    color: 0x9b8676,
    roughness: 0.88,
    metalness: 0.03,
  });
  const shardMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c6e44,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });

  // 4-legged planked bunker wooden table (0.78 x 0.64 x 0.48) with recessed seams & iron brackets
  const plankGeo = new THREE.BoxGeometry(0.76, 0.034, 0.106);
  const trimFrontGeo = new THREE.BoxGeometry(0.79, 0.042, 0.022);
  const trimSideGeo = new THREE.BoxGeometry(0.022, 0.042, 0.49);
  const shelfPlankGeo = new THREE.BoxGeometry(0.68, 0.022, 0.115);
  const apronXGeo = new THREE.BoxGeometry(0.68, 0.068, 0.024);
  const apronZGeo = new THREE.BoxGeometry(0.024, 0.068, 0.38);
  const legGeo = new THREE.BoxGeometry(0.046, 0.61, 0.046);
  const ferruleGeo = new THREE.BoxGeometry(0.052, 0.038, 0.052);
  const bracketGeo = new THREE.BoxGeometry(0.064, 0.064, 0.014);
  const boltGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.018, 6);
  const shardGeo = new THREE.TetrahedronGeometry(0.032, 0);

  disposables.push(
    tableWoodTex,
    tableWoodMat,
    tableDarkWoodMat,
    shardMat,
    plankGeo,
    trimFrontGeo,
    trimSideGeo,
    shelfPlankGeo,
    apronXGeo,
    apronZGeo,
    legGeo,
    ferruleGeo,
    bracketGeo,
    boltGeo,
    shardGeo
  );

  // 4 distinct timber tabletop planks with dark air gaps
  for (let p = 0; p < 4; p++) {
    const plank = new THREE.Mesh(plankGeo, p % 2 === 0 ? tableWoodMat : tableDarkWoodMat);
    plank.position.set(0, 0.622 + ((p % 2) * 0.0012), -0.171 + p * 0.114);
    root.add(plank);
  }
  // Mitered perimeter trim molding
  for (const tz of [-0.236, 0.236]) {
    const trim = new THREE.Mesh(trimFrontGeo, tableDarkWoodMat);
    trim.position.set(0, 0.62, tz);
    root.add(trim);
  }
  for (const tx of [-0.384, 0.384]) {
    const trim = new THREE.Mesh(trimSideGeo, tableDarkWoodMat);
    trim.position.set(tx, 0.62, 0);
    root.add(trim);
  }
  // Slatted lower storage shelf (3 planks)
  for (let sp = -1; sp <= 1; sp++) {
    const sPlank = new THREE.Mesh(shelfPlankGeo, tableWoodMat);
    sPlank.position.set(0, 0.19, sp * 0.125);
    root.add(sPlank);
  }

  for (const az of [-0.185, 0.185]) {
    const ap = new THREE.Mesh(apronXGeo, shared.darkIronMat);
    ap.position.set(0, 0.568, az);
    root.add(ap);
  }
  for (const ax of [-0.335, 0.335]) {
    const ap = new THREE.Mesh(apronZGeo, shared.darkIronMat);
    ap.position.set(ax, 0.568, 0);
    root.add(ap);
  }
  for (const lx of [-0.335, 0.335]) {
    for (const lz of [-0.185, 0.185]) {
      const leg = new THREE.Mesh(legGeo, tableWoodMat);
      leg.position.set(lx, 0.305, lz);
      const ferrule = new THREE.Mesh(ferruleGeo, shared.darkIronMat);
      ferrule.position.set(lx, 0.019, lz);
      const br = new THREE.Mesh(bracketGeo, shared.wornSteelMat);
      br.position.set(lx * 0.94, 0.565, lz + (lz > 0 ? 0.02 : -0.02));
      const bolt = new THREE.Mesh(boltGeo, shared.wornSteelMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(lx * 0.94, 0.565, lz + (lz > 0 ? 0.026 : -0.026));
      root.add(leg, ferrule, br, bolt);
    }
  }

  // 3 realistic Soviet bottles standing on tabletop (y = 0.639 + 0.095 = 0.734)
  const intactGroup = new THREE.Group();
  const configs = [
    { x: -0.2, z: 0.04, rotY: 0.3, v: 0 },
    { x: 0.02, z: -0.05, rotY: -0.8, v: 1 },
    { x: 0.21, z: 0.03, rotY: 1.4, v: 2 },
  ];
  for (const cfg of configs) {
    const b = buildSovietGlassBottleModel(disposables, maxAniso, cfg.v);
    b.position.set(cfg.x, 0.734, cfg.z);
    b.rotation.y = cfg.rotY;
    intactGroup.add(b);
  }

  // Shattered glass shards scattered on floor + tabletop
  const shatteredGroup = new THREE.Group();
  for (let s = 0; s < 14; s++) {
    const ang = (s / 14) * Math.PI * 2;
    const onTable = s < 4;
    const sh = new THREE.Mesh(shardGeo, shardMat);
    sh.scale.set(1.2, 0.32, 0.9);
    sh.position.set(
      onTable ? (s - 1.5) * 0.13 : Math.cos(ang) * (0.28 + (s % 3) * 0.15),
      onTable ? 0.648 : 0.012,
      onTable ? ((s % 2) - 0.5) * 0.14 : Math.sin(ang) * (0.26 + (s % 2) * 0.18)
    );
    sh.rotation.set(0.2, ang, s * 0.6);
    shatteredGroup.add(sh);
  }

  root.add(intactGroup, shatteredGroup);
  return { root, intactGroup, shatteredGroup };
}

function createButcherPaperTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const rand = makeSeededRand(7421);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8b48e';
  ctx.fillRect(0, 0, w, h);

  // Kraft paper fibers & wrinkle creases
  for (let i = 0; i < 480; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 104, 70, 0.15)' : 'rgba(235, 222, 195, 0.14)';
    ctx.lineWidth = 0.8 + rand() * 1.1;
    const x = rand() * w;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 18);
    ctx.stroke();
  }

  // Translucent oil / butter stains
  for (let g = 0; g < 6; g++) {
    const gx = 36 + rand() * (w - 72);
    const gy = 36 + rand() * (h - 72);
    const gr = 16 + rand() * 26;
    const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, 'rgba(122, 86, 44, 0.42)');
    grad.addColorStop(1, 'rgba(122, 86, 44, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  ctx.save();
  ctx.translate(w * 0.52, h * 0.56);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(52, 66, 110, 0.52)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-72, -22, 144, 44);
  ctx.fillStyle = 'rgba(52, 66, 110, 0.58)';
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('БУФЕТ №4', 0, -2);
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.fillText('СМЕНА · 1989', 0, 14);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRyeBreadTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = makeSeededRand(9135);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#755336';
  ctx.fillRect(0, 0, size, size);

  // Porous Soviet rye-bread crumb pockets
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 26, 14, 0.45)' : 'rgba(145, 112, 76, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Darker baked crust rim around borders
  ctx.strokeStyle = '#331c0d';
  ctx.lineWidth = 18;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSausageSliceTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const rand = makeSeededRand(5512);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#bd7b72';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(235, 205, 195, 0.35)' : 'rgba(148, 72, 66, 0.28)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1.5 + rand() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Photorealistic layered 1989 Soviet shift-worker rye sandwich wrapped halfway in stamped kraft paper.
 */
export function buildSovietSandwichModel(
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number
): THREE.Group {
  const group = new THREE.Group();

  const paperTex = createButcherPaperTexture(maxAniso);
  const breadTex = createRyeBreadTexture(maxAniso);
  const sausageTex = createSausageSliceTexture(maxAniso);

  const paperMat = new THREE.MeshStandardMaterial({
    map: paperTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const breadMat = new THREE.MeshStandardMaterial({
    map: breadTex,
    roughness: 0.92,
    metalness: 0.01,
  });
  const crustMat = new THREE.MeshStandardMaterial({
    color: 0x3b2212,
    roughness: 0.88,
    metalness: 0.02,
  });
  const sausageMat = new THREE.MeshStandardMaterial({
    map: sausageTex,
    roughness: 0.56,
    metalness: 0.04,
  });
  const cheeseMat = new THREE.MeshStandardMaterial({
    color: 0xd9b85b,
    roughness: 0.62,
    metalness: 0.03,
  });
  const pickleMat = new THREE.MeshStandardMaterial({
    color: 0x4b6e35,
    roughness: 0.48,
    metalness: 0.04,
  });

  // Grounded slightly thicker layered rye sandwich (bottom around y = -0.042)
  const breadBottomGeo = new THREE.BoxGeometry(0.185, 0.022, 0.125);
  const breadTopGeo = new THREE.BoxGeometry(0.182, 0.021, 0.122);
  const crustStripGeo = new THREE.BoxGeometry(0.188, 0.023, 0.014);
  const sausageGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.012, 16);
  const cheeseGeo = new THREE.BoxGeometry(0.16, 0.007, 0.116);
  const pickleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.006, 12);
  const paperBottomGeo = new THREE.BoxGeometry(0.14, 0.004, 0.145);
  const paperBackGeo = new THREE.BoxGeometry(0.138, 0.068, 0.004);
  const paperFlapGeo = new THREE.BoxGeometry(0.136, 0.004, 0.095);
  const twineGeo = new THREE.TorusGeometry(0.068, 0.0025, 6, 18);
  const twineMat = new THREE.MeshStandardMaterial({ color: 0xa8926e, roughness: 0.94 });

  disposables.push(
    paperTex,
    breadTex,
    sausageTex,
    paperMat,
    breadMat,
    crustMat,
    sausageMat,
    cheeseMat,
    pickleMat,
    twineMat,
    breadBottomGeo,
    breadTopGeo,
    crustStripGeo,
    sausageGeo,
    cheeseGeo,
    pickleGeo,
    paperBottomGeo,
    paperBackGeo,
    paperFlapGeo,
    twineGeo
  );

  // Lower rye bread slice
  const bBot = new THREE.Mesh(breadBottomGeo, breadMat);
  bBot.position.set(0, -0.028, 0);
  const crustBot = new THREE.Mesh(crustStripGeo, crustMat);
  crustBot.position.set(0, -0.028, -0.059);
  group.add(bBot, crustBot);

  // Twin overlapping slices of «Докторская» sausage
  for (const sx of [-0.038, 0.036]) {
    const sl = new THREE.Mesh(sausageGeo, sausageMat);
    sl.position.set(sx, -0.011, 0.006);
    group.add(sl);
  }

  // Slightly askew slice of Soviet cheese overhanging the front edge
  const cheese = new THREE.Mesh(cheeseGeo, cheeseMat);
  cheese.position.set(0.004, -0.001, 0.01);
  cheese.rotation.y = 0.09;
  group.add(cheese);

  // Two crisp green pickled cucumber rounds peeking forward
  for (const px of [-0.032, 0.032]) {
    const pk = new THREE.Mesh(pickleGeo, pickleMat);
    pk.position.set(px, 0.006, 0.032);
    group.add(pk);
  }

  // Upper rye bread slice tilted gently over filling
  const bTop = new THREE.Mesh(breadTopGeo, breadMat);
  bTop.position.set(0.002, 0.019, -0.002);
  bTop.rotation.set(0.04, -0.03, -0.02);
  const crustTop = new THREE.Mesh(crustStripGeo, crustMat);
  crustTop.position.set(0.002, 0.019, -0.058);
  crustTop.rotation.set(0.04, -0.03, -0.02);
  group.add(bTop, crustTop);

  // Stamped kraft butcher paper cradle around left half of sandwich + butcher twine tie
  const pBot = new THREE.Mesh(paperBottomGeo, paperMat);
  pBot.position.set(-0.032, -0.04, 0);
  const pBack = new THREE.Mesh(paperBackGeo, paperMat);
  pBack.position.set(-0.032, -0.007, -0.07);
  const pTop = new THREE.Mesh(paperFlapGeo, paperMat);
  pTop.position.set(-0.032, 0.031, -0.024);
  pTop.rotation.x = 0.09;
  const twine = new THREE.Mesh(twineGeo, twineMat);
  twine.position.set(-0.036, -0.004, -0.002);
  twine.scale.set(0.55, 0.62, 1.05);
  twine.rotation.y = Math.PI / 2;
  group.add(pBot, pBack, pTop, twine);

  return group;
}

// ============================================================================
// 5. PHOTOREALISTIC SOVIET D-CELL BATTERY («ЭЛЕМЕНТ 373 · МАРС»)
// ============================================================================

export function buildSovietBatteryModel(
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number
): THREE.Group {
  const group = new THREE.Group();

  const wrapTex = createSovietBatteryWrapTexture(maxAniso);
  const bodyGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.134, 18, 1, true);
  const rimGeo = new THREE.TorusGeometry(0.0405, 0.0038, 8, 18);
  const endPlateGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.005, 16);
  const insulatorGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.007, 16);
  const nippleGeo = new THREE.CylinderGeometry(0.012, 0.0145, 0.016, 12);

  const wrapMat = new THREE.MeshStandardMaterial({
    map: wrapTex,
    roughness: 0.44,
    metalness: 0.24,
  });
  const tinMat = new THREE.MeshStandardMaterial({
    color: 0xb6bec4,
    roughness: 0.28,
    metalness: 0.88,
  });
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: 0x1a1918,
    roughness: 0.72,
    metalness: 0.08,
  });
  const brassNippleMat = new THREE.MeshStandardMaterial({
    color: 0xc8a452,
    roughness: 0.24,
    metalness: 0.9,
  });

  disposables.push(
    wrapTex,
    bodyGeo,
    rimGeo,
    endPlateGeo,
    insulatorGeo,
    nippleGeo,
    wrapMat,
    tinMat,
    insulatorMat,
    brassNippleMat
  );

  const body = new THREE.Mesh(bodyGeo, wrapMat);
  const topRim = new THREE.Mesh(rimGeo, tinMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.066;
  const botRim = new THREE.Mesh(rimGeo, tinMat);
  botRim.rotation.x = Math.PI / 2;
  botRim.position.y = -0.066;

  const botPlate = new THREE.Mesh(endPlateGeo, tinMat);
  botPlate.position.y = -0.066;
  const topPlate = new THREE.Mesh(endPlateGeo, tinMat);
  topPlate.position.y = 0.065;
  const insulator = new THREE.Mesh(insulatorGeo, insulatorMat);
  insulator.position.y = 0.068;
  const nipple = new THREE.Mesh(nippleGeo, brassNippleMat);
  nipple.position.y = 0.077;

  group.add(body, topRim, botRim, botPlate, topPlate, insulator, nipple);
  return group;
}

// ============================================================================
// 6. PHOTOREALISTIC 1989 VHS E-180 CASSETTE («СВЕМА · АРХИВ К-4»)
// ============================================================================

export function buildVhsCassetteModel(
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  tapeIndex = 0
): THREE.Group {
  const group = new THREE.Group();

  const labelTex = createVhsLabelTexture(tapeIndex, maxAniso);

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x17191c,
    roughness: 0.54,
    metalness: 0.14,
  });
  const flapMat = new THREE.MeshStandardMaterial({
    color: 0x1e2125,
    roughness: 0.42,
    metalness: 0.2,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.78,
    metalness: 0.02,
  });
  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce6ee,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.32,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xdad5c8,
    roughness: 0.48,
    metalness: 0.06,
  });
  const magTapeMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.34,
    metalness: 0.32,
  });
  const silverScrewMat = new THREE.MeshStandardMaterial({
    color: 0xaab2ba,
    roughness: 0.28,
    metalness: 0.88,
  });

  // 0.214 x 0.032 x 0.126 centered at y=0 (matches computePickupRestTransform baseY + 0.019)
  const mainGeo = new THREE.BoxGeometry(0.214, 0.031, 0.114);
  const flapGeo = new THREE.BoxGeometry(0.212, 0.029, 0.014);
  const gripRibGeo = new THREE.BoxGeometry(0.004, 0.026, 0.008);
  const topLabelGeo = new THREE.PlaneGeometry(0.118, 0.056);
  const spineLabelGeo = new THREE.PlaneGeometry(0.184, 0.022);
  const winWellGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.006, 16);
  const winGlassGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.002, 16);
  const tapeRollLGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.007, 16);
  const tapeRollRGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.007, 16);
  const hubGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.011, 10);
  const screwGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.003, 6);

  disposables.push(
    labelTex,
    shellMat,
    flapMat,
    labelMat,
    windowGlassMat,
    hubMat,
    magTapeMat,
    silverScrewMat,
    mainGeo,
    flapGeo,
    gripRibGeo,
    topLabelGeo,
    spineLabelGeo,
    winWellGeo,
    winGlassGeo,
    tapeRollLGeo,
    tapeRollRGeo,
    hubGeo,
    screwGeo
  );

  const mainShell = new THREE.Mesh(mainGeo, shellMat);
  mainShell.position.z = 0.006;
  const frontFlap = new THREE.Mesh(flapGeo, flapMat);
  frontFlap.position.z = -0.058;
  group.add(mainShell, frontFlap);

  // Tactile side grip ridges along left & right walls
  for (const side of [-1, 1]) {
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(gripRibGeo, flapMat);
      rib.position.set(side * 0.107, 0, -0.025 + r * 0.016);
      group.add(rib);
    }
  }

  // Dual recessed viewing windows with white sprocket hubs & asymmetric magnetic tape pancakes
  for (const [sx, rollGeo] of [
    [-0.058, tapeRollLGeo],
    [0.058, tapeRollRGeo],
  ] as const) {
    const well = new THREE.Mesh(winWellGeo, shellMat);
    well.position.set(sx, 0.013, 0.002);
    const roll = new THREE.Mesh(rollGeo, magTapeMat);
    roll.position.set(sx, 0.014, 0.002);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(sx, 0.0145, 0.002);
    const glass = new THREE.Mesh(winGlassGeo, windowGlassMat);
    glass.position.set(sx, 0.0165, 0.002);
    group.add(well, roll, hub, glass);
  }

  // Archival top face sticker + rear spine label
  const topLabel = new THREE.Mesh(topLabelGeo, labelMat);
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.position.set(0, 0.0165, 0.024);
  const spineLabel = new THREE.Mesh(spineLabelGeo, labelMat);
  spineLabel.position.set(0, 0, 0.064);
  group.add(topLabel, spineLabel);

  // Corner brass/steel release tab & micro screws
  const tab = new THREE.Mesh(screwGeo, silverScrewMat);
  tab.scale.set(1.6, 2.2, 2.2);
  tab.position.set(0.106, 0, -0.052);
  group.add(tab);

  return group;
}

// ============================================================================
// 7. PHOTOREALISTIC SOVIET 380V BREAKER PANEL («ЩР-89 · 380В»)
// ============================================================================

export function buildSovietBreakerPanelRig(
  shared: IndustrialPropsShared,
  disposables: Array<{ dispose: () => void }>,
  maxAniso: number,
  steelMat: THREE.Material,
  buildFuseFn: () => THREE.Group
): {
  group: THREE.Group;
  fuseMeshes: THREE.Object3D[];
  ledMaterials: THREE.MeshStandardMaterial[];
  leverPivot: THREE.Group;
  beaconMaterial: THREE.MeshStandardMaterial;
} {
  const breakerGroup = new THREE.Group();

  const voltTex = createAnalogGaugeTexture('ВОЛЬТМЕТР', 'V', 500, maxAniso);
  const ampTex = createAnalogGaugeTexture('АМПЕРМЕТР', 'A', 150, maxAniso);
  const freqTex = createAnalogGaugeTexture('ЧАСТОТА', 'Hz', 60, maxAniso);
  const diagramTex = createBreakerDiagramTexture(maxAniso, 'schematic');
  const logTex = createBreakerDiagramTexture(maxAniso, 'log');
  const enamel = createBreakerCabinetEnamelTexture(maxAniso);
  const hazardTex = createBreakerHazardKickTexture(maxAniso);

  const enamelMat = new THREE.MeshStandardMaterial({
    map: enamel.map,
    bumpMap: enamel.bumpMap,
    bumpScale: 0.014,
    roughness: 0.56,
    metalness: 0.58,
  });
  const doorSteelMat = new THREE.MeshStandardMaterial({
    map: enamel.map,
    bumpMap: enamel.bumpMap,
    bumpScale: 0.012,
    color: 0xd8dfd8,
    roughness: 0.52,
    metalness: 0.62,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.64,
    metalness: 0.34,
  });
  const cavityBackingMat = new THREE.MeshStandardMaterial({
    color: 0x15191a,
    roughness: 0.78,
    metalness: 0.38,
  });
  const gasketRubberMat = new THREE.MeshStandardMaterial({
    color: 0x0e1011,
    roughness: 0.92,
    metalness: 0.04,
  });
  const voltMat = new THREE.MeshStandardMaterial({
    map: voltTex,
    roughness: 0.38,
    emissive: 0x2b2416,
    emissiveIntensity: 0.25,
  });
  const ampMat = new THREE.MeshStandardMaterial({
    map: ampTex,
    roughness: 0.38,
    emissive: 0x2b2416,
    emissiveIntensity: 0.25,
  });
  const freqMat = new THREE.MeshStandardMaterial({
    map: freqTex,
    roughness: 0.38,
    emissive: 0x2b2416,
    emissiveIntensity: 0.22,
  });
  const diagramMat = new THREE.MeshStandardMaterial({ map: diagramTex, roughness: 0.84 });
  const logMat = new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.84 });
  const gaugeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdde8ec,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.32,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: shared.breakerPlateMap,
    roughness: 0.48,
    metalness: 0.3,
  });
  const copperBusMat = new THREE.MeshStandardMaterial({
    color: 0xc27038,
    roughness: 0.30,
    metalness: 0.90,
  });
  const phaseYellowMat = new THREE.MeshStandardMaterial({
    color: 0xb08a24,
    roughness: 0.48,
    metalness: 0.42,
  });
  const phaseGreenMat = new THREE.MeshStandardMaterial({
    color: 0x2a6942,
    roughness: 0.48,
    metalness: 0.42,
  });
  const phaseRedMat = new THREE.MeshStandardMaterial({
    color: 0x992420,
    roughness: 0.48,
    metalness: 0.42,
  });
  const ceramicStandoffMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c2a18,
    roughness: 0.18,
    metalness: 0.06,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const bakeliteDividerMat = new THREE.MeshStandardMaterial({
    color: 0x231612,
    roughness: 0.46,
    metalness: 0.14,
  });
  const rubberCableMat = new THREE.MeshStandardMaterial({
    color: 0x131517,
    roughness: 0.82,
    metalness: 0.08,
  });
  const leverRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xa11a1a,
    roughness: 0.28,
    metalness: 0.10,
    clearcoat: 0.62,
  });
  const brassGlandMat = new THREE.MeshStandardMaterial({
    color: 0xbd9845,
    roughness: 0.30,
    metalness: 0.88,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 1.45,
    roughness: 0.16,
  });

  // --- TRUE RECESSED INDUSTRIAL STEEL CABINET GEOMETRIES ---
  const backWallGeo = new THREE.BoxGeometry(1.82, 1.76, 0.10);
  const sideWallGeo = new THREE.BoxGeometry(0.085, 1.76, 0.46);
  const topBotWallGeo = new THREE.BoxGeometry(1.88, 0.085, 0.48);
  const innerMountingPlateGeo = new THREE.BoxGeometry(1.62, 1.54, 0.032);
  const dinRailGeo = new THREE.BoxGeometry(1.56, 0.034, 0.022);
  const meterHeaderPanelGeo = new THREE.BoxGeometry(1.62, 0.34, 0.085);
  const cabBaseGeo = new THREE.BoxGeometry(1.74, 0.54, 0.40);
  const cabPlinthFootGeo = new THREE.BoxGeometry(1.84, 0.065, 0.48);
  const hazardStripGeo = new THREE.PlaneGeometry(1.68, 0.22);
  const gasketHGeo = new THREE.BoxGeometry(1.76, 0.024, 0.022);
  const gasketVGeo = new THREE.BoxGeometry(0.024, 1.66, 0.022);
  const boltHexGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.018, 6);

  // Twin beveled doors with inner reinforcement ribs & locking T-handle
  const openDoorGeo = new THREE.BoxGeometry(0.044, 1.64, 0.68);
  const doorLipGeo = new THREE.BoxGeometry(0.064, 1.66, 0.026);
  const doorRibHGeo = new THREE.BoxGeometry(0.026, 0.032, 0.62);
  const doorDiagGeo = new THREE.PlaneGeometry(0.46, 0.68);
  const hingeBarrelGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.125, 10);
  const hingePinGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.155, 8);
  const handleBaseGeo = new THREE.BoxGeometry(0.045, 0.16, 0.055);
  const handleBarGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.16, 8);

  // Conduits, wall clamps, brass hexagonal cable glands
  const conduitGeo = new THREE.CylinderGeometry(0.040, 0.040, 1.48, 12);
  const conduitBottomGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.54, 10);
  const pipeClampGeo = new THREE.TorusGeometry(0.048, 0.010, 6, 12);
  const glandGeo = new THREE.CylinderGeometry(0.054, 0.058, 0.075, 6);
  const glandCollarGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10);

  // Triple analog meters
  const gaugeBezelGeo = new THREE.CylinderGeometry(0.112, 0.124, 0.062, 20);
  const gaugeFaceGeo = new THREE.CircleGeometry(0.098, 20);
  const gaugeGlassDomeGeo = new THREE.SphereGeometry(0.098, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.28);
  const needleGeo = new THREE.BoxGeometry(0.007, 0.074, 0.004);
  const needleHubGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10);
  const plateGeo = new THREE.PlaneGeometry(0.52, 0.25);

  // Sculpted ribbed porcelain standoff insulator via LatheGeometry
  const insulatorPts = [
    new THREE.Vector2(0.004, 0.0),
    new THREE.Vector2(0.028, 0.0),
    new THREE.Vector2(0.026, 0.012),
    new THREE.Vector2(0.017, 0.018),
    new THREE.Vector2(0.027, 0.026),
    new THREE.Vector2(0.017, 0.035),
    new THREE.Vector2(0.026, 0.044),
    new THREE.Vector2(0.018, 0.054),
    new THREE.Vector2(0.024, 0.062),
    new THREE.Vector2(0.004, 0.062),
  ];
  const standoffGeo = new THREE.LatheGeometry(insulatorPts, 14);

  // Heavy porcelain fuse sockets, phase arc-chute dividers, double-leaf copper jaw clips, lugs
  const socketBaseGeo = new THREE.BoxGeometry(0.215, 0.34, 0.074);
  const socketEarGeo = new THREE.BoxGeometry(0.255, 0.055, 0.034);
  const arcBarrierGeo = new THREE.BoxGeometry(0.020, 0.38, 0.145);
  const jawClipGeo = new THREE.BoxGeometry(0.068, 0.048, 0.116);
  const lugBoltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.036, 6);
  const busBarGeo = new THREE.BoxGeometry(1.28, 0.032, 0.020);
  const busBandGeo = new THREE.BoxGeometry(0.11, 0.035, 0.024);

  // Caged jewel pilot lamps
  const ledGeo = new THREE.SphereGeometry(0.030, 12, 10);
  const ledCollarGeo = new THREE.CylinderGeometry(0.044, 0.049, 0.038, 12);
  const ledCageRingGeo = new THREE.TorusGeometry(0.035, 0.004, 6, 12);

  // Heavy cast-iron main throw lever + linkage + quadrant gate
  const leverBoxGeo = new THREE.BoxGeometry(0.165, 0.34, 0.115);
  const leverSlotGeo = new THREE.BoxGeometry(0.046, 0.25, 0.045);
  const leverRodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.48, 10);
  const leverCrossGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8);
  const leverGripGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.20, 14);
  const leverCapGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.018, 12);

  // Top caged industrial Fresnel strobe beacon
  const beaconBaseGeo = new THREE.CylinderGeometry(0.148, 0.168, 0.062, 14);
  const beaconGlobeGeo = new THREE.CylinderGeometry(0.094, 0.112, 0.175, 16);
  const beaconFresnelRingGeo = new THREE.TorusGeometry(0.104, 0.008, 6, 16);
  const beaconRingGeo = new THREE.TorusGeometry(0.122, 0.010, 6, 16);
  const beaconRibGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.195, 6);
  const sideLouverGeo = new THREE.BoxGeometry(0.020, 0.026, 0.28);

  disposables.push(
    voltTex,
    ampTex,
    freqTex,
    diagramTex,
    logTex,
    enamel.map,
    enamel.bumpMap,
    hazardTex,
    enamelMat,
    doorSteelMat,
    hazardMat,
    cavityBackingMat,
    gasketRubberMat,
    voltMat,
    ampMat,
    freqMat,
    diagramMat,
    logMat,
    gaugeGlassMat,
    plateMat,
    copperBusMat,
    phaseYellowMat,
    phaseGreenMat,
    phaseRedMat,
    ceramicStandoffMat,
    bakeliteDividerMat,
    rubberCableMat,
    leverRedMat,
    brassGlandMat,
    beaconMat,
    backWallGeo,
    sideWallGeo,
    topBotWallGeo,
    innerMountingPlateGeo,
    dinRailGeo,
    meterHeaderPanelGeo,
    cabBaseGeo,
    cabPlinthFootGeo,
    hazardStripGeo,
    gasketHGeo,
    gasketVGeo,
    boltHexGeo,
    openDoorGeo,
    doorLipGeo,
    doorRibHGeo,
    doorDiagGeo,
    hingeBarrelGeo,
    hingePinGeo,
    handleBaseGeo,
    handleBarGeo,
    conduitGeo,
    conduitBottomGeo,
    pipeClampGeo,
    glandGeo,
    glandCollarGeo,
    gaugeBezelGeo,
    gaugeFaceGeo,
    gaugeGlassDomeGeo,
    needleGeo,
    needleHubGeo,
    plateGeo,
    standoffGeo,
    socketBaseGeo,
    socketEarGeo,
    arcBarrierGeo,
    jawClipGeo,
    lugBoltGeo,
    busBarGeo,
    busBandGeo,
    ledGeo,
    ledCollarGeo,
    ledCageRingGeo,
    leverBoxGeo,
    leverSlotGeo,
    leverRodGeo,
    leverCrossGeo,
    leverGripGeo,
    leverCapGeo,
    beaconBaseGeo,
    beaconGlobeGeo,
    beaconFresnelRingGeo,
    beaconRingGeo,
    beaconRibGeo,
    sideLouverGeo
  );

  // 1. Recessed industrial steel cabinet shell (real interior depth!)
  const backWall = new THREE.Mesh(backWallGeo, enamelMat);
  backWall.position.set(0, 1.44, 0.06);
  const innerPlate = new THREE.Mesh(innerMountingPlateGeo, cavityBackingMat);
  innerPlate.position.set(0, 1.43, 0.205);
  const leftWall = new THREE.Mesh(sideWallGeo, enamelMat);
  leftWall.position.set(-0.895, 1.44, 0.24);
  const rightWall = new THREE.Mesh(sideWallGeo, enamelMat);
  rightWall.position.set(0.895, 1.44, 0.24);
  const topWall = new THREE.Mesh(topBotWallGeo, enamelMat);
  topWall.position.set(0, 2.31, 0.245);
  const botWall = new THREE.Mesh(topBotWallGeo, enamelMat);
  botWall.position.set(0, 0.56, 0.245);

  // Inner black rubber dust-seal perimeter gaskets along front bezel
  const gTop = new THREE.Mesh(gasketHGeo, gasketRubberMat);
  gTop.position.set(0, 2.26, 0.472);
  const gBot = new THREE.Mesh(gasketHGeo, gasketRubberMat);
  gBot.position.set(0, 0.61, 0.472);
  const gLeft = new THREE.Mesh(gasketVGeo, gasketRubberMat);
  gLeft.position.set(-0.85, 1.435, 0.472);
  const gRight = new THREE.Mesh(gasketVGeo, gasketRubberMat);
  gRight.position.set(0.85, 1.435, 0.472);

  // Floor plinth, anchor footplate & weathered yellow-black hazard kickplate
  const cabBase = new THREE.Mesh(cabBaseGeo, enamelMat);
  cabBase.position.set(0, 0.29, 0.21);
  const cabFoot = new THREE.Mesh(cabPlinthFootGeo, shared.darkIronMat);
  cabFoot.position.set(0, 0.032, 0.23);
  const hazardPlate = new THREE.Mesh(hazardStripGeo, hazardMat);
  hazardPlate.position.set(0, 0.29, 0.415);

  // Horizontal steel DIN mounting rails inside recessed bay
  for (const dy of [0.88, 1.40, 1.94]) {
    const rail = new THREE.Mesh(dinRailGeo, shared.wornSteelMat);
    rail.position.set(0, dy, 0.228);
    breakerGroup.add(rail);
  }

  // Hex bolt rivets around plinth & outer flange
  for (const bx of [-0.84, -0.42, 0, 0.42, 0.84]) {
    const topBolt = new THREE.Mesh(boltHexGeo, shared.wornSteelMat);
    topBolt.rotation.x = Math.PI / 2;
    topBolt.position.set(bx, 2.31, 0.488);
    const botBolt = new THREE.Mesh(boltHexGeo, shared.wornSteelMat);
    botBolt.rotation.x = Math.PI / 2;
    botBolt.position.set(bx, 0.56, 0.488);
    breakerGroup.add(topBolt, botBolt);
  }
  for (const ax of [-0.86, 0.86]) {
    for (const az of [0.08, 0.39]) {
      const anchor = new THREE.Mesh(boltHexGeo, brassGlandMat);
      anchor.position.set(ax, 0.072, az);
      breakerGroup.add(anchor);
    }
  }

  // Side stamped cooling louver grilles
  for (const side of [-1, 1]) {
    for (let l = 0; l < 8; l++) {
      const fin = new THREE.Mesh(sideLouverGeo, shared.wornSteelMat);
      fin.position.set(side * 0.942, 0.86 + l * 0.056, 0.24);
      fin.rotation.z = side * 0.38;
      breakerGroup.add(fin);
    }
  }

  // 2. Twin heavy hinged steel doors (reinforced ribs, gaskets, schematic/log sheets, locking T-handle)
  const buildDoor = (side: -1 | 1, openAngle: number, paperMat: THREE.Material) => {
    const dGroup = new THREE.Group();
    dGroup.position.set(side * 0.935, 1.435, 0.465);
    dGroup.rotation.y = openAngle;

    const panel = new THREE.Mesh(openDoorGeo, doorSteelMat);
    panel.position.set(0, 0, 0.34);
    const frontLip = new THREE.Mesh(doorLipGeo, shared.wornSteelMat);
    frontLip.position.set(-side * 0.008, 0, 0.675);
    dGroup.add(panel, frontLip);

    // Inner horizontal steel reinforcement Z-bars
    for (const ry of [-0.66, 0.66]) {
      const rib = new THREE.Mesh(doorRibHGeo, shared.darkIronMat);
      rib.position.set(-side * 0.028, ry, 0.34);
      dGroup.add(rib);
    }

    // Pasted yellowed wiring schematic (left) or maintenance log (right)
    const sheet = new THREE.Mesh(doorDiagGeo, paperMat);
    sheet.rotation.y = -side * (Math.PI / 2);
    sheet.position.set(-side * 0.025, 0.04, 0.34);
    dGroup.add(sheet);

    // Right door carries heavy cast-steel locking T-handle + outer latch escutcheon
    if (side === 1) {
      const hBase = new THREE.Mesh(handleBaseGeo, shared.darkIronMat);
      hBase.position.set(0.032, -0.02, 0.56);
      const hShaft = new THREE.Mesh(handleBarGeo, shared.wornSteelMat);
      hShaft.rotation.z = Math.PI / 2;
      hShaft.scale.set(0.7, 0.45, 0.7);
      hShaft.position.set(0.068, -0.02, 0.56);
      const hGrip = new THREE.Mesh(handleBarGeo, shared.wornSteelMat);
      hGrip.position.set(0.095, -0.02, 0.56);
      dGroup.add(hBase, hShaft, hGrip);
    }

    return dGroup;
  };

  const doorLGroup = buildDoor(-1, -0.44, diagramMat);
  const doorRGroup = buildDoor(1, 0.40, logMat);

  // Heavy steel barrel hinges with vertical hinge pins
  for (const side of [-1, 1]) {
    for (const hy of [0.84, 1.435, 2.02]) {
      const barrel = new THREE.Mesh(hingeBarrelGeo, shared.wornSteelMat);
      barrel.position.set(side * 0.94, hy, 0.468);
      const pin = new THREE.Mesh(hingePinGeo, brassGlandMat);
      pin.position.set(side * 0.94, hy, 0.468);
      breakerGroup.add(barrel, pin);
    }
  }

  // 3. Upper armored steel conduit risers + pipe clamps + brass hexagonal cable glands (flanking wall sign cleanly)
  for (const cx of [-0.86, -0.75, 0.75, 0.86]) {
    const cond = new THREE.Mesh(conduitGeo, shared.darkIronMat);
    cond.position.set(cx, 3.06, 0.21);
    const gland = new THREE.Mesh(glandGeo, brassGlandMat);
    gland.position.set(cx, 2.38, 0.21);
    const collar = new THREE.Mesh(glandCollarGeo, shared.wornSteelMat);
    collar.position.set(cx, 2.34, 0.21);
    const clamp = new THREE.Mesh(pipeClampGeo, shared.wornSteelMat);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.set(cx, 2.86, 0.21);
    breakerGroup.add(cond, gland, collar, clamp);
  }
  // Lower incoming feeder conduits rising from floor into plinth
  for (const cx of [-0.66, -0.50, 0.60]) {
    const bCond = new THREE.Mesh(conduitBottomGeo, shared.darkIronMat);
    bCond.position.set(cx, 0.28, 0.36);
    const bGland = new THREE.Mesh(glandGeo, brassGlandMat);
    bGland.scale.set(0.84, 0.85, 0.84);
    bGland.position.set(cx, 0.54, 0.36);
    breakerGroup.add(bCond, bGland);
  }

  // 4. Recessed Upper Metering Header Bay with TRIPLE authentic Soviet analog gauges
  const meterHeader = new THREE.Mesh(meterHeaderPanelGeo, shared.darkIronMat);
  meterHeader.position.set(0, 2.09, 0.265);
  breakerGroup.add(meterHeader);

  const gaugeDefs = [
    { x: -0.48, mat: voltMat, needleAngle: 0.56 },
    { x: -0.06, mat: ampMat, needleAngle: 0.74 },
    { x: 0.36, mat: freqMat, needleAngle: 0.14 },
  ];
  for (const gd of gaugeDefs) {
    const gBezel = new THREE.Mesh(gaugeBezelGeo, rubberCableMat);
    gBezel.rotation.x = Math.PI / 2;
    gBezel.position.set(gd.x, 2.09, 0.322);
    const gFace = new THREE.Mesh(gaugeFaceGeo, gd.mat);
    gFace.position.set(gd.x, 2.09, 0.354);
    const needle = new THREE.Mesh(needleGeo, leverRedMat);
    needle.position.set(gd.x, 2.076, 0.359);
    needle.rotation.z = gd.needleAngle;
    const hub = new THREE.Mesh(needleHubGeo, brassGlandMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(gd.x, 2.044, 0.360);
    const gGlass = new THREE.Mesh(gaugeGlassDomeGeo, gaugeGlassMat);
    gGlass.rotation.x = Math.PI / 2;
    gGlass.position.set(gd.x, 2.09, 0.322);
    breakerGroup.add(gBezel, gFace, needle, hub, gGlass);
  }

  // 5. Heavy armored rubber feeder & jumper cables (TubeGeometry) + side copper ground strap
  const cableRoutes: Array<{ pts: THREE.Vector3[]; radius: number; mat: THREE.Material }> = [
    {
      pts: [
        new THREE.Vector3(-0.74, 2.26, 0.23),
        new THREE.Vector3(-0.77, 1.94, 0.31),
        new THREE.Vector3(-0.66, 1.78, 0.31),
      ],
      radius: 0.019,
      mat: rubberCableMat,
    },
    {
      pts: [
        new THREE.Vector3(-0.64, 2.26, 0.23),
        new THREE.Vector3(-0.71, 1.56, 0.34),
        new THREE.Vector3(-0.66, 1.24, 0.31),
      ],
      radius: 0.019,
      mat: rubberCableMat,
    },
    {
      pts: [
        new THREE.Vector3(0.64, 2.26, 0.23),
        new THREE.Vector3(0.70, 1.88, 0.32),
        new THREE.Vector3(0.71, 1.54, 0.31),
      ],
      radius: 0.018,
      mat: rubberCableMat,
    },
    {
      pts: [
        new THREE.Vector3(-0.62, 1.00, 0.31),
        new THREE.Vector3(-0.69, 0.78, 0.34),
        new THREE.Vector3(-0.64, 0.58, 0.32),
      ],
      radius: 0.017,
      mat: rubberCableMat,
    },
    {
      pts: [
        new THREE.Vector3(0.66, 1.22, 0.31),
        new THREE.Vector3(0.71, 0.88, 0.34),
        new THREE.Vector3(0.60, 0.58, 0.33),
      ],
      radius: 0.017,
      mat: rubberCableMat,
    },
    // External braided copper grounding strap running down left flank to floor plinth
    {
      pts: [
        new THREE.Vector3(-0.945, 0.72, 0.24),
        new THREE.Vector3(-0.96, 0.42, 0.25),
        new THREE.Vector3(-0.93, 0.06, 0.26),
      ],
      radius: 0.011,
      mat: copperBusMat,
    },
  ];
  for (const route of cableRoutes) {
    const cGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(route.pts), 14, route.radius, 8, false);
    disposables.push(cGeo);
    breakerGroup.add(new THREE.Mesh(cGeo, route.mat));
  }

  // Enamel high-voltage warning sign mounted on lower inner deck
  const warnPlate = new THREE.Mesh(plateGeo, plateMat);
  warnPlate.position.set(-0.08, 0.74, 0.228);

  breakerGroup.add(
    backWall,
    innerPlate,
    leftWall,
    rightWall,
    topWall,
    botWall,
    gTop,
    gBot,
    gLeft,
    gRight,
    cabBase,
    cabFoot,
    hazardPlate,
    doorLGroup,
    doorRGroup,
    warnPlate
  );

  // 6. 3-Phase Laminated Copper Busbars on Ribbed Glazed Porcelain LatheGeometry Insulators
  const phaseMats = [phaseYellowMat, phaseGreenMat, phaseRedMat, phaseYellowMat];
  const busYs = [1.02, 1.24, 1.54, 1.76];
  busYs.forEach((by, idx) => {
    const bus = new THREE.Mesh(busBarGeo, copperBusMat);
    bus.position.set(-0.03, by, 0.292);
    breakerGroup.add(bus);

    // GOST phase color marker sleeves on copper bars
    const band = new THREE.Mesh(busBandGeo, phaseMats[idx]);
    band.position.set(-0.62, by, 0.292);
    breakerGroup.add(band);

    for (const sx of [-0.64, 0.0, 0.56]) {
      const ins = new THREE.Mesh(standoffGeo, ceramicStandoffMat);
      ins.rotation.x = Math.PI / 2;
      ins.position.set(sx, by, 0.218);
      breakerGroup.add(ins);
    }
  });

  // 7. 8 Heavy Porcelain Knife-Switch Fuse Blocks (ПН-2), Phase Arc Chutes & Caged Jewel Pilot Lamps
  const fuseMeshes: THREE.Object3D[] = [];
  const ledMaterials: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const sx = -0.52 + col * 0.34;
    const sy = row === 0 ? 1.65 : 1.13;
    const ledY = row === 0 ? 1.89 : 1.37;

    const sock = new THREE.Mesh(socketBaseGeo, shared.porcelainMat);
    sock.position.set(sx, sy, 0.295);
    const earTop = new THREE.Mesh(socketEarGeo, shared.porcelainMat);
    earTop.position.set(sx, sy + 0.145, 0.268);
    const earBot = new THREE.Mesh(socketEarGeo, shared.porcelainMat);
    earBot.position.set(sx, sy - 0.145, 0.268);
    breakerGroup.add(sock, earTop, earBot);

    // Tall bakelite arc-chute barrier fin separating adjacent phases
    if (col < 3) {
      const barrier = new THREE.Mesh(arcBarrierGeo, bakeliteDividerMat);
      barrier.position.set(sx + 0.17, sy, 0.325);
      breakerGroup.add(barrier);
    }

    // Spring-copper knife-blade jaw clips + brass hex terminal lugs
    for (const dy of [-0.125, 0.125]) {
      const jaw = new THREE.Mesh(jawClipGeo, copperBusMat);
      jaw.position.set(sx, sy + dy, 0.345);
      const lug = new THREE.Mesh(lugBoltGeo, brassGlandMat);
      lug.rotation.x = Math.PI / 2;
      lug.position.set(sx, sy + dy * 1.24, 0.312);
      breakerGroup.add(jaw, lug);
    }

    const installedFuse = buildFuseFn();
    installedFuse.position.set(sx, sy, 0.388);
    installedFuse.visible = false;
    breakerGroup.add(installedFuse);
    fuseMeshes.push(installedFuse);

    // Knurled brass bezel + wire ring cage + jewel pilot lamp
    const ledCollar = new THREE.Mesh(ledCollarGeo, brassGlandMat);
    ledCollar.rotation.x = Math.PI / 2;
    ledCollar.position.set(sx, ledY, 0.258);
    const ledCage = new THREE.Mesh(ledCageRingGeo, shared.wornSteelMat);
    ledCage.position.set(sx, ledY, 0.292);
    breakerGroup.add(ledCollar, ledCage);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0x991b1b,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });
    disposables.push(ledMat);
    ledMaterials.push(ledMat);
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(sx, ledY, 0.282);
    breakerGroup.add(led);
  }

  // 8. Heavy Cast-Iron Main Knife-Switch Quadrant Gate & Dual-Rod Throw Lever («ВР-32»)
  const leverHousing = new THREE.Mesh(leverBoxGeo, shared.darkIronMat);
  leverHousing.position.set(0.71, 1.38, 0.285);
  const leverSlot = new THREE.Mesh(leverSlotGeo, shared.lockerCavityMat);
  leverSlot.position.set(0.71, 1.38, 0.328);
  breakerGroup.add(leverHousing, leverSlot);
  for (const bx of [-0.062, 0.062]) {
    for (const by of [-0.145, 0.145]) {
      const bolt = new THREE.Mesh(boltHexGeo, brassGlandMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(0.71 + bx, 1.38 + by, 0.346);
      breakerGroup.add(bolt);
    }
  }

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.71, 1.38, 0.295);
  for (const rx of [-0.036, 0.036]) {
    const rod = new THREE.Mesh(leverRodGeo, shared.wornSteelMat);
    rod.position.set(rx, 0.23, 0.088);
    rod.rotation.x = 0.32;
    leverPivot.add(rod);
  }
  const crossBrace = new THREE.Mesh(leverCrossGeo, shared.darkIronMat);
  crossBrace.rotation.z = Math.PI / 2;
  crossBrace.position.set(0, 0.24, 0.095);
  leverPivot.add(crossBrace);

  const grip = new THREE.Mesh(leverGripGeo, leverRedMat);
  grip.position.set(0, 0.45, 0.165);
  grip.rotation.z = Math.PI / 2;
  const capL = new THREE.Mesh(leverCapGeo, brassGlandMat);
  capL.rotation.z = Math.PI / 2;
  capL.position.set(-0.102, 0.45, 0.165);
  const capR = new THREE.Mesh(leverCapGeo, brassGlandMat);
  capR.rotation.z = Math.PI / 2;
  capR.position.set(0.102, 0.45, 0.165);
  leverPivot.add(grip, capL, capR);
  breakerGroup.add(leverPivot);

  // 9. Top Caged Industrial Fresnel Warning Strobe Beacon («СВ-380»)
  const beaconBase = new THREE.Mesh(beaconBaseGeo, shared.darkIronMat);
  beaconBase.position.set(0, 2.38, 0.24);
  const beacon = new THREE.Mesh(beaconGlobeGeo, beaconMat);
  beacon.position.set(0, 2.49, 0.24);
  const bFresnel1 = new THREE.Mesh(beaconFresnelRingGeo, beaconMat);
  bFresnel1.rotation.x = Math.PI / 2;
  bFresnel1.position.set(0, 2.45, 0.24);
  const bFresnel2 = new THREE.Mesh(beaconFresnelRingGeo, beaconMat);
  bFresnel2.rotation.x = Math.PI / 2;
  bFresnel2.position.set(0, 2.51, 0.24);
  const bRingLow = new THREE.Mesh(beaconRingGeo, shared.wornSteelMat);
  bRingLow.rotation.x = Math.PI / 2;
  bRingLow.position.set(0, 2.43, 0.24);
  const bRingMid = new THREE.Mesh(beaconRingGeo, shared.wornSteelMat);
  bRingMid.rotation.x = Math.PI / 2;
  bRingMid.position.set(0, 2.50, 0.24);
  const bRingTop = new THREE.Mesh(beaconRingGeo, shared.wornSteelMat);
  bRingTop.rotation.x = Math.PI / 2;
  bRingTop.scale.setScalar(0.84);
  bRingTop.position.set(0, 2.575, 0.24);
  breakerGroup.add(beaconBase, beacon, bFresnel1, bFresnel2, bRingLow, bRingMid, bRingTop);

  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2 + Math.PI / 6;
    const rib = new THREE.Mesh(beaconRibGeo, shared.wornSteelMat);
    rib.position.set(Math.cos(a) * 0.12, 2.495, 0.24 + Math.sin(a) * 0.12);
    breakerGroup.add(rib);
  }

  // Silence unused steelMat param lint while keeping backward-compatible factory signature
  void steelMat;

  return {
    group: breakerGroup,
    fuseMeshes,
    ledMaterials,
    leverPivot,
    beaconMaterial: beaconMat,
  };
}
