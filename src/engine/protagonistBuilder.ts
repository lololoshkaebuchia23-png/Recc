import * as THREE from 'three';
import { PLAYER_SKINS, PlayerSkinId } from '../game/types';
import type { RemotePlayerRig } from './bunkerBuilder';

export interface ArticulatedProtagonistRig extends RemotePlayerRig {
  torsoGroup: THREE.Group;
  chestGroup: THREE.Group;
  neckGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  leftBoot: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  rightBoot: THREE.Group;
  leftEyelid: THREE.Mesh | null;
  rightEyelid: THREE.Mesh | null;
  leftEyePivot: THREE.Group | null;
  rightEyePivot: THREE.Group | null;
  jawGroup: THREE.Group | null;
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createWovenFabricTexture(baseHex: string, seed: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  const rng = makeSeededRng(seed);

  // Fine herringbone / heavy Soviet canvas twill weave
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const twill = ((x + y) % 8 === 0 || (x - y + size) % 8 === 0) ? 1 : -1;
      const noise = (rng() - 0.5) * 14;
      const delta = twill * 6 + noise;
      const cr = Math.max(0, Math.min(255, Math.round(r0 + delta)));
      const cg = Math.max(0, Math.min(255, Math.round(g0 + delta)));
      const cb = Math.max(0, Math.min(255, Math.round(b0 + delta)));
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(x, y, 2, 2);

      const bv = Math.max(0, Math.min(255, Math.round(128 + twill * 18 + noise * 1.4)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle fabric creases & bunker grime variation near seams
  for (let i = 0; i < 14; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const rad = 18 + rng() * 34;
    const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    grad.addColorStop(0, 'rgba(12, 14, 13, 0.14)');
    grad.addColorStop(1, 'rgba(12, 14, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

function createSkinTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  // Subterranean tired operator complexion (natural weathered skin, subtle under-eye/cheek shading)
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#aa7e67');
  bg.addColorStop(0.55, '#b2846c');
  bg.addColorStop(1, '#946752');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  const rng = makeSeededRng(42091);
  for (let i = 0; i < 2400; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const shade = (rng() - 0.5) * 18;
    ctx.fillStyle =
      shade > 0 ? `rgba(245, 205, 185, ${(shade / 110).toFixed(3)})` : `rgba(110, 65, 50, ${(-shade / 95).toFixed(3)})`;
    ctx.fillRect(px, py, 1.5, 1.5);

    const bv = Math.max(96, Math.min(160, Math.round(128 + shade * 1.4)));
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(px, py, 1.5, 1.5);
  }

  // Subtle stubble / tired jaw shadow along lower third
  const jawShade = ctx.createLinearGradient(0, size * 0.65, 0, size);
  jawShade.addColorStop(0, 'rgba(55, 42, 38, 0)');
  jawShade.addColorStop(1, 'rgba(55, 42, 38, 0.24)');
  ctx.fillStyle = jawShade;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  return { map, bumpMap };
}

function createLeatherTexture(baseHex: string, seed: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(baseHex);
  const r0 = Math.round(col.r * 255);
  const g0 = Math.round(col.g * 255);
  const b0 = Math.round(col.b * 255);
  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctx.fillRect(0, 0, size, size);

  const rng = makeSeededRng(seed);
  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const d = (rng() - 0.5) * 24;
    ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(r0 + d)))},${Math.max(0, Math.min(255, Math.round(g0 + d)))},${Math.max(0, Math.min(255, Math.round(b0 + d)))})`;
    ctx.fillRect(x, y, 2 + rng() * 2, 1.5);
  }
  // Subtle scuff lines
  ctx.strokeStyle = 'rgba(220, 200, 175, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 26, y + (rng() - 0.5) * 14);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCallsignBadgeTexture(name: string, accentHex: string): THREE.CanvasTexture {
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
 * Builds an anatomical, multi-jointed, non-plastic 3D Soviet bunker operator rig
 * for cutscenes and surveillance CRT feeds (preserving gameplay 1st-person controls completely).
 */
export function buildArticulatedProtagonistRig(
  callsign: string,
  colorHex: string,
  isSoftwareGl: boolean,
  skin: PlayerSkinId = 'engineer'
): ArticulatedProtagonistRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinDef = PLAYER_SKINS.find((s) => s.id === skin) ?? PLAYER_SKINS[0];
  const squadColor = new THREE.Color(colorHex);

  // Procedural matte PBR textures (zero plastic specular sheen)
  const jacketTex = createWovenFabricTexture(skinDef.suitColor, 101 + skin.length * 17);
  const pantsHex = skin === 'hazmat' ? skinDef.suitColor : '#1c2125';
  const pantsTex = createWovenFabricTexture(pantsHex, 307 + skin.length * 13);
  const skinTex = createSkinTexture();
  const leatherTex = createLeatherTexture('#241d17', 719);
  const bootLeatherTex = createLeatherTexture('#17191b', 911);

  disposables.push(
    jacketTex.map,
    jacketTex.bumpMap,
    pantsTex.map,
    pantsTex.bumpMap,
    skinTex.map,
    skinTex.bumpMap,
    leatherTex,
    bootLeatherTex
  );

  const jacketMat = new THREE.MeshStandardMaterial({
    map: jacketTex.map,
    bumpMap: jacketTex.bumpMap,
    bumpScale: 0.014,
    roughness: 0.88,
    metalness: 0.03,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    map: pantsTex.map,
    bumpMap: pantsTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.9,
    metalness: 0.03,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.005,
    roughness: 0.72,
    metalness: 0.01,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x9b6658,
    roughness: 0.68,
    metalness: 0.01,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1d1a18,
    roughness: 0.86,
    metalness: 0.04,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    map: bootLeatherTex,
    roughness: 0.68,
    metalness: 0.14,
  });
  const rubberSoleMat = new THREE.MeshStandardMaterial({
    color: 0x0f1112,
    roughness: 0.92,
    metalness: 0.04,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    map: leatherTex,
    color: 0x2a2927,
    roughness: 0.78,
    metalness: 0.06,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinDef.helmetColor),
    roughness: skin === 'hazmat' ? 0.62 : 0.44,
    metalness: skin === 'hazmat' ? 0.08 : 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinDef.accentColor),
    roughness: 0.56,
    metalness: 0.16,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: squadColor,
    emissive: squadColor,
    emissiveIntensity: 0.22,
    roughness: 0.45,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4248,
    roughness: 0.36,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x967c46,
    roughness: 0.38,
    metalness: 0.76,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x141e22,
    emissive: 0x0b171b,
    emissiveIntensity: 0.3,
    roughness: 0.16,
    metalness: 0.78,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x353128,
    bumpMap: jacketTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.92,
    metalness: 0.03,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xdcc89a,
    emissive: 0xc9a55c,
    emissiveIntensity: 0.72,
    roughness: 0.22,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe9bd,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xb0ada5,
    roughness: 0.42,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x3b4844,
    roughness: 0.28,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x090a0c,
    roughness: 0.14,
  });

  disposables.push(
    jacketMat,
    pantsMat,
    skinMat,
    lipMat,
    hairMat,
    leatherMat,
    bootMat,
    rubberSoleMat,
    gloveMat,
    helmetMat,
    accentMat,
    stripeMat,
    steelMat,
    brassMat,
    visorMat,
    packMat,
    lensMat,
    beamMat,
    scleraMat,
    irisMat,
    pupilMat
  );

  // =========================================================================
  // 1. ANATOMICAL PELVIS & ARTICULATED LEGS (Hip -> Thigh -> Knee -> Shin -> Boot)
  // =========================================================================
  const pelvisPts = [
    new THREE.Vector2(0.01, -0.09),
    new THREE.Vector2(0.145, -0.06),
    new THREE.Vector2(0.175, 0.0),
    new THREE.Vector2(0.162, 0.09),
    new THREE.Vector2(0.148, 0.12),
    new THREE.Vector2(0.01, 0.12),
  ];
  const pelvisGeo = new THREE.LatheGeometry(pelvisPts, 18);
  pelvisGeo.scale(1.18, 1.0, 0.74);

  const thighPts = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.076, 0.1),
    new THREE.Vector2(0.088, 0.24),
    new THREE.Vector2(0.094, 0.36),
    new THREE.Vector2(0.086, 0.42),
  ];
  const thighGeo = new THREE.LatheGeometry(thighPts, 14);
  thighGeo.translate(0, -0.41, 0);

  const shinPts = [
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.062, 0.1),
    new THREE.Vector2(0.074, 0.24),
    new THREE.Vector2(0.07, 0.35),
    new THREE.Vector2(0.065, 0.39),
  ];
  const shinGeo = new THREE.LatheGeometry(shinPts, 14);
  shinGeo.translate(0, -0.39, 0);

  const kneeCapGeo = new THREE.SphereGeometry(0.064, 12, 10);
  kneeCapGeo.scale(0.95, 1.05, 0.85);
  const kneePadGeo = new THREE.CapsuleGeometry(0.044, 0.045, 6, 10);
  const soleGeo = new THREE.BoxGeometry(0.126, 0.036, 0.265);
  const bootUpperGeo = new THREE.CapsuleGeometry(0.058, 0.105, 6, 12);
  const bootShaftGeo = new THREE.CylinderGeometry(0.065, 0.061, 0.13, 12);

  disposables.push(pelvisGeo, thighGeo, shinGeo, kneeCapGeo, kneePadGeo, soleGeo, bootUpperGeo, bootShaftGeo);

  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.position.set(0, 0.84, 0);
  bodyGroup.add(pelvisMesh);

  const buildAnatomicalLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.115, 0.83, 0);

    const thighMesh = new THREE.Mesh(thighGeo, pantsMat);
    thighMesh.castShadow = true;
    legGroup.add(thighMesh);

    const shinGroup = new THREE.Group();
    shinGroup.position.set(0, -0.41, 0);
    const kneeCap = new THREE.Mesh(kneeCapGeo, pantsMat);
    const kneePad = new THREE.Mesh(kneePadGeo, bootMat);
    kneePad.position.set(0, 0, -0.052);
    kneePad.rotation.z = Math.PI / 2;
    const shinMesh = new THREE.Mesh(shinGeo, pantsMat);
    shinMesh.castShadow = true;
    shinGroup.add(kneeCap, kneePad, shinMesh);

    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.39, 0);
    const shaft = new THREE.Mesh(bootShaftGeo, bootMat);
    shaft.position.set(0, 0.025, 0);
    const vamp = new THREE.Mesh(bootUpperGeo, bootMat);
    vamp.rotation.x = Math.PI / 2;
    vamp.position.set(0, -0.028, -0.058);
    const sole = new THREE.Mesh(soleGeo, rubberSoleMat);
    sole.position.set(0, -0.056, -0.048);
    bootGroup.add(shaft, vamp, sole);

    shinGroup.add(bootGroup);
    legGroup.add(shinGroup);
    return { legGroup, thighGroup: legGroup, shinGroup, bootGroup };
  };

  const leftLegBuilt = buildAnatomicalLeg(-1);
  const rightLegBuilt = buildAnatomicalLeg(1);
  bodyGroup.add(leftLegBuilt.legGroup, rightLegBuilt.legGroup);

  // =========================================================================
  // 2. CONTOURED TORSO, FIELD JACKET FOLDS, HARNESS, BELT & BACKPACK
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.9, 0);
  bodyGroup.add(torsoGroup);

  const chestGroup = new THREE.Group();
  torsoGroup.add(chestGroup);

  // Sculpted ribcage/waist/abdomen Lathe profile (realistic shoulder width & chest depth)
  const torsoPts = [
    new THREE.Vector2(0.01, -0.03),
    new THREE.Vector2(0.165, -0.02),
    new THREE.Vector2(0.156, 0.11), // waist tuck
    new THREE.Vector2(0.172, 0.24), // lower ribs
    new THREE.Vector2(0.194, 0.4), // upper chest
    new THREE.Vector2(0.178, 0.49), // trapezius taper
    new THREE.Vector2(0.072, 0.54), // collar opening
    new THREE.Vector2(0.01, 0.54),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 20);
  torsoGeo.scale(1.16, 1.0, 0.72);

  // Lower jacket skirt/hem flap around hips
  const hemPts = [
    new THREE.Vector2(0.172, -0.14),
    new THREE.Vector2(0.168, -0.05),
    new THREE.Vector2(0.158, 0.04),
  ];
  const hemGeo = new THREE.LatheGeometry(hemPts, 18);
  hemGeo.scale(1.18, 1.0, 0.76);

  const collarPts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.088, 0.035),
    new THREE.Vector2(0.084, 0.075),
    new THREE.Vector2(0.068, 0.082),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPts, 16);
  const lapelGeo = new THREE.BoxGeometry(0.042, 0.34, 0.022);
  const beltPts = [
    new THREE.Vector2(0.167, -0.032),
    new THREE.Vector2(0.171, 0.0),
    new THREE.Vector2(0.167, 0.032),
  ];
  const beltGeo = new THREE.LatheGeometry(beltPts, 18);
  beltGeo.scale(1.19, 1.0, 0.76);

  const buckleGeo = new THREE.BoxGeometry(0.062, 0.048, 0.024);
  const pouchGeo = new THREE.BoxGeometry(0.082, 0.115, 0.062);
  const strapGeo = new THREE.BoxGeometry(0.042, 0.49, 0.018);
  const packMainGeo = new THREE.CapsuleGeometry(0.135, 0.22, 6, 12);
  packMainGeo.scale(1.1, 1.0, 0.62);
  const bedrollGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.31, 12);
  const radioGeo = new THREE.BoxGeometry(0.058, 0.125, 0.038);
  const antennaGeo = new THREE.CylinderGeometry(0.004, 0.007, 0.24, 6);
  const shoulderCapGeo = new THREE.SphereGeometry(0.068, 12, 10);
  shoulderCapGeo.scale(0.86, 1.08, 0.84);

  disposables.push(
    torsoGeo,
    hemGeo,
    collarGeo,
    lapelGeo,
    beltGeo,
    buckleGeo,
    pouchGeo,
    strapGeo,
    packMainGeo,
    bedrollGeo,
    radioGeo,
    antennaGeo,
    shoulderCapGeo
  );

  const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
  torsoMesh.castShadow = true;
  const jacketHem = new THREE.Mesh(hemGeo, jacketMat);
  const collarMesh = new THREE.Mesh(collarGeo, jacketMat);
  collarMesh.position.set(0, 0.51, 0);

  const placket = new THREE.Mesh(lapelGeo, jacketMat);
  placket.position.set(0, 0.28, -0.136);
  const belt = new THREE.Mesh(beltGeo, leatherMat);
  belt.position.set(0, 0.02, 0);
  const buckle = new THREE.Mesh(buckleGeo, brassMat);
  buckle.position.set(0, 0.02, -0.136);

  const pouchL = new THREE.Mesh(pouchGeo, packMat);
  pouchL.position.set(-0.175, 0.01, -0.07);
  pouchL.rotation.y = 0.45;
  const pouchR = new THREE.Mesh(pouchGeo, packMat);
  pouchR.position.set(0.175, 0.01, -0.07);
  pouchR.rotation.y = -0.45;

  const pack = new THREE.Mesh(packMainGeo, packMat);
  pack.position.set(0, 0.28, 0.17);
  const bedroll = new THREE.Mesh(bedrollGeo, leatherMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.46, 0.175);

  const radio = new THREE.Mesh(radioGeo, steelMat);
  radio.position.set(-0.13, 0.36, -0.135);
  radio.rotation.z = 0.08;
  const antenna = new THREE.Mesh(antennaGeo, steelMat);
  antenna.position.set(-0.148, 0.52, -0.135);

  const lShoulderCap = new THREE.Mesh(shoulderCapGeo, jacketMat);
  lShoulderCap.position.set(-0.204, 0.438, 0);
  const rShoulderCap = new THREE.Mesh(shoulderCapGeo, jacketMat);
  rShoulderCap.position.set(0.204, 0.438, 0);

  chestGroup.add(
    torsoMesh,
    jacketHem,
    collarMesh,
    placket,
    belt,
    buckle,
    pouchL,
    pouchR,
    pack,
    bedroll,
    radio,
    antenna,
    lShoulderCap,
    rShoulderCap
  );

  // Chest harness straps (weathered leather/canvas front & back; subtle patch carries skin accent)
  for (const sx of [-0.112, 0.112]) {
    const fStrap = new THREE.Mesh(strapGeo, leatherMat);
    fStrap.position.set(sx, 0.27, -0.13);
    fStrap.rotation.x = -0.08;
    const bStrap = new THREE.Mesh(strapGeo, leatherMat);
    bStrap.position.set(sx, 0.27, 0.125);
    bStrap.rotation.x = 0.06;
    chestGroup.add(fStrap, bStrap);
  }

  // Skin-specific authentic tactical layering
  if (skin === 'security') {
    const vestGeo = new THREE.CylinderGeometry(0.188, 0.18, 0.36, 16);
    vestGeo.scale(1.16, 1, 0.78);
    const badgeGeo = new THREE.BoxGeometry(0.06, 0.032, 0.015);
    disposables.push(vestGeo, badgeGeo);
    const vest = new THREE.Mesh(vestGeo, bootMat);
    vest.position.set(0, 0.3, 0);
    const patch = new THREE.Mesh(badgeGeo, accentMat);
    patch.position.set(0.1, 0.37, -0.15);
    chestGroup.add(vest, patch);
  } else if (skin === 'medic') {
    const crossHGeo = new THREE.BoxGeometry(0.085, 0.024, 0.015);
    const crossVGeo = new THREE.BoxGeometry(0.024, 0.085, 0.015);
    disposables.push(crossHGeo, crossVGeo);
    const cH = new THREE.Mesh(crossHGeo, accentMat);
    cH.position.set(0.105, 0.36, -0.145);
    const cV = new THREE.Mesh(crossVGeo, accentMat);
    cV.position.set(0.105, 0.36, -0.145);
    chestGroup.add(cH, cV);
  } else if (skin === 'hazmat') {
    const tankGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.38, 12);
    disposables.push(tankGeo);
    for (const tx of [-0.072, 0.072]) {
      const tank = new THREE.Mesh(tankGeo, steelMat);
      tank.position.set(tx, 0.28, 0.21);
      chestGroup.add(tank);
    }
  } else {
    const badgeGeo = new THREE.BoxGeometry(0.075, 0.035, 0.015);
    disposables.push(badgeGeo);
    const squadPatch = new THREE.Mesh(badgeGeo, stripeMat);
    squadPatch.position.set(0.11, 0.38, -0.144);
    chestGroup.add(squadPatch);
  }

  // =========================================================================
  // 3. SCULPTED NECK, ANATOMICAL HEAD, FACE FEATURES, EYELIDS & HEADGEAR
  // =========================================================================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.515, 0);
  chestGroup.add(neckGroup);

  const neckGeo = new THREE.CylinderGeometry(0.062, 0.078, 0.095, 14);
  const craniumGeo = new THREE.SphereGeometry(0.114, 18, 16);
  craniumGeo.scale(0.92, 1.05, 1.04);
  const jawGeo = new THREE.SphereGeometry(0.086, 16, 12);
  jawGeo.scale(0.94, 0.9, 0.96);
  const browGeo = new THREE.CapsuleGeometry(0.022, 0.095, 4, 8);
  const noseGeo = new THREE.ConeGeometry(0.019, 0.048, 8);
  const earGeo = new THREE.SphereGeometry(0.024, 8, 8);
  earGeo.scale(0.45, 1.15, 0.78);
  const lipGeo = new THREE.CapsuleGeometry(0.008, 0.038, 4, 8);
  const hairCapGeo = new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCapGeo.scale(0.94, 1.04, 1.06);

  const scleraGeo = new THREE.SphereGeometry(0.016, 10, 8);
  const irisGeo = new THREE.SphereGeometry(0.0095, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.0055, 8, 8);
  const eyelidGeo = new THREE.SphereGeometry(0.0175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);

  disposables.push(
    neckGeo,
    craniumGeo,
    jawGeo,
    browGeo,
    noseGeo,
    earGeo,
    lipGeo,
    hairCapGeo,
    scleraGeo,
    irisGeo,
    pupilGeo,
    eyelidGeo
  );

  const neckMesh = new THREE.Mesh(neckGeo, skin === 'hazmat' ? jacketMat : skinMat);
  neckMesh.position.y = 0.032;
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.062, -0.004);
  neckGroup.add(headGroup);

  const cranium = new THREE.Mesh(craniumGeo, skin === 'hazmat' ? jacketMat : skinMat);
  cranium.position.set(0, 0.112, 0.008);
  cranium.castShadow = true;
  headGroup.add(cranium);

  let leftEyelid: THREE.Mesh | null = null;
  let rightEyelid: THREE.Mesh | null = null;
  let leftEyePivot: THREE.Group | null = null;
  let rightEyePivot: THREE.Group | null = null;
  let jawGroup: THREE.Group | null = null;

  if (skin === 'hazmat') {
    // Detailed NBC rubber respirator hood, twin glass circular goggles, snout filter & hose
    const hoodGeo = new THREE.SphereGeometry(0.128, 16, 14);
    hoodGeo.scale(0.96, 1.12, 1.06);
    const goggleRingGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.028, 14);
    const goggleLensGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.032, 14);
    const snoutGeo = new THREE.CylinderGeometry(0.028, 0.038, 0.075, 12);
    const filterGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.068, 14);
    disposables.push(hoodGeo, goggleRingGeo, goggleLensGeo, snoutGeo, filterGeo);

    const hood = new THREE.Mesh(hoodGeo, helmetMat);
    hood.position.set(0, 0.11, 0.01);
    headGroup.add(hood);

    for (const gx of [-0.042, 0.042]) {
      const ring = new THREE.Mesh(goggleRingGeo, steelMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(gx, 0.125, -0.108);
      const lens = new THREE.Mesh(goggleLensGeo, visorMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 0.125, -0.112);
      headGroup.add(ring, lens);
    }
    const snout = new THREE.Mesh(snoutGeo, rubberSoleMat);
    snout.rotation.x = Math.PI / 2 + 0.38;
    snout.position.set(0, 0.055, -0.118);
    const filter = new THREE.Mesh(filterGeo, bootMat);
    filter.rotation.x = Math.PI / 2 + 0.38;
    filter.position.set(0, 0.032, -0.165);
    headGroup.add(snout, filter);
  } else {
    jawGroup = new THREE.Group();
    jawGroup.position.set(0, 0.065, -0.02);
    const jaw = new THREE.Mesh(jawGeo, skinMat);
    jaw.position.set(0, -0.008, -0.012);
    const mouth = new THREE.Mesh(lipGeo, lipMat);
    mouth.rotation.z = Math.PI / 2;
    mouth.position.set(0, -0.015, -0.082);
    jawGroup.add(jaw, mouth);
    headGroup.add(jawGroup);

    const brow = new THREE.Mesh(browGeo, skinMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(0, 0.145, -0.095);

    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.rotation.x = -Math.PI * 0.42;
    nose.position.set(0, 0.108, -0.118);

    const hair = new THREE.Mesh(hairCapGeo, hairMat);
    hair.position.set(0, 0.125, 0.014);
    hair.rotation.x = 0.18;

    headGroup.add(brow, nose, hair);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(sx * 0.104, 0.106, 0.01);
      headGroup.add(ear);

      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sx * 0.038, 0.124, -0.098);
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(0, 0, -0.01);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(0, 0, -0.0135);
      eyeGroup.add(sclera, iris, pupil);

      const lid = new THREE.Mesh(eyelidGeo, skinMat);
      lid.position.set(sx * 0.038, 0.124, -0.098);
      lid.rotation.x = -0.58; // open resting angle

      headGroup.add(eyeGroup, lid);
      if (sx < 0) {
        leftEyePivot = eyeGroup;
        leftEyelid = lid;
      } else {
        rightEyePivot = eyeGroup;
        rightEyelid = lid;
      }
    }

    // Skin-specific Soviet headgear
    if (skin === 'engineer') {
      const helmetShellGeo = new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
      helmetShellGeo.scale(0.95, 1.0, 1.08);
      const brimGeo = new THREE.CylinderGeometry(0.146, 0.148, 0.015, 18);
      brimGeo.scale(0.94, 1.0, 1.12);
      const headlampMountGeo = new THREE.BoxGeometry(0.052, 0.038, 0.036);
      disposables.push(helmetShellGeo, brimGeo, headlampMountGeo);
      const shell = new THREE.Mesh(helmetShellGeo, helmetMat);
      shell.position.set(0, 0.122, 0.008);
      shell.rotation.x = 0.08;
      const brim = new THREE.Mesh(brimGeo, helmetMat);
      brim.position.set(0, 0.132, -0.014);
      brim.rotation.x = 0.08;
      const mount = new THREE.Mesh(headlampMountGeo, steelMat);
      mount.position.set(0, 0.172, -0.128);
      headGroup.add(shell, brim, mount);
    } else if (skin === 'medic') {
      const capGeo = new THREE.CylinderGeometry(0.118, 0.122, 0.078, 18);
      capGeo.scale(0.94, 1, 1.06);
      const crossGeo = new THREE.BoxGeometry(0.044, 0.044, 0.014);
      disposables.push(capGeo, crossGeo);
      const cap = new THREE.Mesh(capGeo, jacketMat);
      cap.position.set(0, 0.205, 0.006);
      const emblem = new THREE.Mesh(crossGeo, accentMat);
      emblem.position.set(0, 0.205, -0.118);
      headGroup.add(cap, emblem);
    } else if (skin === 'security') {
      const capCrownGeo = new THREE.CylinderGeometry(0.135, 0.12, 0.072, 18);
      capCrownGeo.scale(0.95, 1, 1.08);
      const visorGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.014, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7);
      const cockadeGeo = new THREE.BoxGeometry(0.03, 0.03, 0.014);
      disposables.push(capCrownGeo, visorGeo, cockadeGeo);
      const crown = new THREE.Mesh(capCrownGeo, helmetMat);
      crown.position.set(0, 0.205, 0.006);
      const peak = new THREE.Mesh(visorGeo, bootMat);
      peak.position.set(0, 0.172, -0.075);
      peak.rotation.x = 0.22;
      const star = new THREE.Mesh(cockadeGeo, brassMat);
      star.position.set(0, 0.202, -0.122);
      headGroup.add(crown, peak, star);
    }
  }

  // =========================================================================
  // 4. ARTICULATED ARMS (Shoulder -> UpperArm -> Elbow -> Forearm -> Palm + Fingers)
  // =========================================================================
  const upperArmPts = [
    new THREE.Vector2(0.046, 0.0),
    new THREE.Vector2(0.052, 0.14),
    new THREE.Vector2(0.058, 0.25),
    new THREE.Vector2(0.05, 0.28),
  ];
  const upperArmGeo = new THREE.LatheGeometry(upperArmPts, 12);
  upperArmGeo.translate(0, -0.28, 0);

  const forearmPts = [
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.044, 0.12),
    new THREE.Vector2(0.05, 0.23),
    new THREE.Vector2(0.045, 0.26),
  ];
  const forearmGeo = new THREE.LatheGeometry(forearmPts, 12);
  forearmGeo.translate(0, -0.26, 0);

  const elbowJointGeo = new THREE.SphereGeometry(0.044, 10, 8);
  const palmGeo = new THREE.BoxGeometry(0.068, 0.082, 0.034);
  const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.032, 4, 6);
  const fingerClusterGeo = new THREE.CapsuleGeometry(0.016, 0.048, 4, 8);
  fingerClusterGeo.scale(1.65, 1.0, 0.85);

  const torchGripGeo = new THREE.CylinderGeometry(0.021, 0.019, 0.145, 12);
  const torchBezelGeo = new THREE.CylinderGeometry(0.033, 0.022, 0.048, 14);
  const lensGeo = new THREE.CircleGeometry(0.028, 12);
  const beamGeo = new THREE.ConeGeometry(0.65, 3.2, 14, 1, true);

  disposables.push(
    upperArmGeo,
    forearmGeo,
    elbowJointGeo,
    palmGeo,
    thumbGeo,
    fingerClusterGeo,
    torchGripGeo,
    torchBezelGeo,
    lensGeo,
    beamGeo
  );

  const buildArticulatedArm = (side: -1 | 1) => {
    const shoulderGroup = new THREE.Group();
    shoulderGroup.position.set(side * 0.212, 1.345, 0);

    const upperArmMesh = new THREE.Mesh(upperArmGeo, jacketMat);
    upperArmMesh.castShadow = true;
    shoulderGroup.add(upperArmMesh);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -0.28, 0);
    const elbowBall = new THREE.Mesh(elbowJointGeo, jacketMat);
    const forearmMesh = new THREE.Mesh(forearmGeo, jacketMat);
    forearmMesh.castShadow = true;
    elbowGroup.add(elbowBall, forearmMesh);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.26, 0);
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.position.set(0, -0.04, 0);
    const thumb = new THREE.Mesh(thumbGeo, gloveMat);
    thumb.position.set(-side * 0.038, -0.032, -0.016);
    thumb.rotation.z = side * 0.45;
    const fingers = new THREE.Mesh(fingerClusterGeo, gloveMat);
    fingers.position.set(0, -0.095, -0.008);
    fingers.rotation.x = 0.28;
    handGroup.add(palm, thumb, fingers);

    elbowGroup.add(handGroup);
    shoulderGroup.add(elbowGroup);

    return { shoulderGroup, elbowGroup, handGroup };
  };

  const leftArmBuilt = buildArticulatedArm(-1);
  const rightArmBuilt = buildArticulatedArm(1);

  // Natural forward elbow bends (positive rotation.x lifts forearm toward -Z)
  leftArmBuilt.shoulderGroup.rotation.z = -0.07;
  leftArmBuilt.elbowGroup.rotation.x = 0.28;

  rightArmBuilt.shoulderGroup.rotation.x = 0.22;
  rightArmBuilt.shoulderGroup.rotation.z = 0.06;
  rightArmBuilt.elbowGroup.rotation.x = 0.92;

  // Multi-part brushed steel Soviet flashlight in right hand (angled slightly across/down, not straight at lens)
  const torchGroup = new THREE.Group();
  torchGroup.position.set(0, -0.075, -0.025);
  torchGroup.rotation.set(-Math.PI / 2 - 0.16, 0, 0.18);
  const torchGrip = new THREE.Mesh(torchGripGeo, steelMat);
  const torchBezel = new THREE.Mesh(torchBezelGeo, steelMat);
  torchBezel.position.set(0, 0.092, 0);
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0, 0.117, 0);
  lens.rotation.x = -Math.PI / 2;

  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 1.72, 0);
  beamMesh.rotation.x = Math.PI;
  torchGroup.add(torchGrip, torchBezel, lens, beamMesh);
  rightArmBuilt.handGroup.add(torchGroup);

  let flashlightLight: THREE.PointLight | null = null;
  if (!isSoftwareGl) {
    flashlightLight = new THREE.PointLight(0xffe7ba, 2.2, 8.2, 1.6);
    flashlightLight.position.set(0, 1.1, 0);
    torchGroup.add(flashlightLight);
  }

  bodyGroup.add(leftArmBuilt.shoulderGroup, rightArmBuilt.shoulderGroup);

  // Callsign sprite (hidden cleanly during CRT cutscene feed)
  const labelTex = createCallsignBadgeTexture(callsign, colorHex);
  const labelMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.02, 0);
  labelSprite.scale.set(0.95, 0.24, 1);
  root.add(labelSprite);
  disposables.push(labelTex, labelMat);

  return {
    root,
    bodyGroup,
    headGroup,
    leftLeg: leftLegBuilt.legGroup,
    rightLeg: rightLegBuilt.legGroup,
    leftArm: leftArmBuilt.shoulderGroup,
    rightArm: rightArmBuilt.shoulderGroup,
    flashlightLight,
    beamMesh,
    lensMat,
    labelSprite,
    skin,
    torsoGroup,
    chestGroup,
    neckGroup,
    leftShoulder: leftArmBuilt.shoulderGroup,
    leftElbow: leftArmBuilt.elbowGroup,
    leftHand: leftArmBuilt.handGroup,
    rightShoulder: rightArmBuilt.shoulderGroup,
    rightElbow: rightArmBuilt.elbowGroup,
    rightHand: rightArmBuilt.handGroup,
    leftThigh: leftLegBuilt.thighGroup,
    leftShin: leftLegBuilt.shinGroup,
    leftBoot: leftLegBuilt.bootGroup,
    rightThigh: rightLegBuilt.thighGroup,
    rightShin: rightLegBuilt.shinGroup,
    rightBoot: rightLegBuilt.bootGroup,
    leftEyelid,
    rightEyelid,
    leftEyePivot,
    rightEyePivot,
    jawGroup,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}

/**
 * Animates the articulated 3D operator rig with realistic breathing, micro-posture weight shift,
 * eyelid blinking, eye tracking, and a tense glance toward approaching movement behind camera.
 */
export function animateArticulatedProtagonist(
  rig: ArticulatedProtagonistRig,
  nowSec: number,
  feedProgress: number
): void {
  const p = Math.max(0, Math.min(1, feedProgress));
  const breath = Math.sin(nowSec * 2.05);
  const slowSway = Math.sin(nowSec * 0.72);

  // Subtle pelvic & chest weight shift + lung expansion
  rig.bodyGroup.position.y = breath * 0.007;
  rig.torsoGroup.rotation.y = slowSway * 0.045 + (p > 0.65 ? (p - 0.65) * 0.42 : 0);
  rig.chestGroup.scale.set(1 + breath * 0.012, 1 + breath * 0.008, 1 + breath * 0.018);

  // Head & neck cautious corridor scan -> startled turn near end of surveillance clip
  const alertTurn = p > 0.6 ? Math.pow((p - 0.6) / 0.4, 1.3) * 0.62 : 0;
  rig.neckGroup.rotation.y = Math.sin(nowSec * 0.85) * 0.16 + alertTurn * 0.45;
  rig.headGroup.rotation.y = Math.sin(nowSec * 1.1) * 0.14 + alertTurn * 0.55;
  rig.headGroup.rotation.x = Math.sin(nowSec * 1.35) * 0.045 - (p > 0.7 ? 0.07 : 0);
  rig.headGroup.rotation.z = Math.sin(nowSec * 0.62) * 0.03;

  // Left arm natural tension / breathing hang
  rig.leftShoulder.rotation.x = -0.04 + breath * 0.03;
  rig.leftShoulder.rotation.z = -0.07 - breath * 0.015;
  rig.leftElbow.rotation.x = 0.3 + Math.sin(nowSec * 1.45) * 0.05;
  rig.leftHand.rotation.x = Math.sin(nowSec * 1.9) * 0.04;

  // Right arm holding flashlight steady forward with slight wary sweep
  rig.rightShoulder.rotation.x = 0.22 + Math.sin(nowSec * 1.15) * 0.05 + (p > 0.6 ? 0.14 : 0);
  rig.rightShoulder.rotation.y = -0.18 + Math.sin(nowSec * 0.78) * 0.11 + alertTurn * 0.25;
  rig.rightElbow.rotation.x = 0.92 + breath * 0.035;
  rig.rightHand.rotation.y = Math.sin(nowSec * 1.55) * 0.05;

  // Natural periodic blinking (~every 3.5s) and eye glances
  const blinkPhase = (nowSec % 3.5) / 3.5;
  const blinkAmt =
    blinkPhase > 0.94
      ? Math.sin(((blinkPhase - 0.94) / 0.06) * Math.PI)
      : 0;
  const lidRotX = -0.58 + blinkAmt * 0.88;
  if (rig.leftEyelid) rig.leftEyelid.rotation.x = lidRotX;
  if (rig.rightEyelid) rig.rightEyelid.rotation.x = lidRotX;

  const eyeYaw = Math.sin(nowSec * 1.8) * 0.16 + alertTurn * 0.24;
  if (rig.leftEyePivot) rig.leftEyePivot.rotation.y = eyeYaw;
  if (rig.rightEyePivot) rig.rightEyePivot.rotation.y = eyeYaw;
}
