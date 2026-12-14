import * as THREE from 'three';
import {
  createInitialClothState,
  sampleTorsoSurfacePoint,
  type ClothStripSimConfig,
  type ClothStripSimState,
} from '../game/stalkerClothPhysics';

export interface ClothStripRigNode {
  pivot: THREE.Group;
  config: ClothStripSimConfig;
  state: ClothStripSimState;
}

export interface StalkerClothingRefs {
  hoodGroup: THREE.Group;
  vestGroup: THREE.Group;
  bandagesGroups: THREE.Group[];
  leatherHarnessGroup: THREE.Group;
  waistTattersGroup: THREE.Group;
  clothStrips: ClothStripRigNode[];
}

export interface StalkerClothingAttachTargets {
  pelvisGroup: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  leftForeArm: THREE.Group;
  rightArm: THREE.Group;
  rightForeArm: THREE.Group;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ClothPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
}

/**
 * Generates fallback woven matte canvas PBR maps for THE GRINNER's dark olive-charcoal vest
 * and dusty olive-gray knotted loincloth. `grinner_vest_albedo.jpg` replaces the vest diffuse
 * map asynchronously once loaded while keeping clean procedural weave bump/roughness/alpha.
 */
function createGrinnerClothTextures(
  variant: 'vest' | 'loincloth',
  disposables: Array<{ dispose: () => void }>
): ClothPbrSet {
  const size = 512;
  const rng = mulberry32(variant === 'vest' ? 4120 : 8813);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const alCtx = alphaCanvas.getContext('2d')!;

  // Matte weathered olive-charcoal for vest, slightly lighter dusty gray-olive for loincloth
  aCtx.fillStyle = variant === 'vest' ? '#464a42' : '#5e6055';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  alCtx.fillStyle = '#ffffff';
  alCtx.fillRect(0, 0, size, size);

  // Fine heavy linen / worn cotton weave
  const step = 3;
  for (let y = 0; y < size; y += step) {
    const shade = (variant === 'vest' ? 54 : 74) + Math.floor(rng() * 18);
    aCtx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade - 4}, 0.34)`;
    aCtx.fillRect(0, y, size, 1.5);

    const bVal = 112 + Math.floor(rng() * 34);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += step) {
    const shade = (variant === 'vest' ? 48 : 68) + Math.floor(rng() * 18);
    aCtx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade - 4}, 0.28)`;
    aCtx.fillRect(x, 0, 1.5, size);

    const bVal = 110 + Math.floor(rng() * 36);
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.65)`;
    bCtx.fillRect(x, 0, 1.5, size);
  }

  // Subtle damp mottling & crease wear (matches IMG_4012 worn fabric)
  for (let i = 0; i < 60; i++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const rad = 22 + rng() * 72;
    const isLight = rng() < 0.42;
    const grad = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    if (isLight) {
      grad.addColorStop(0, variant === 'vest' ? 'rgba(96, 100, 90, 0.24)' : 'rgba(122, 124, 112, 0.24)');
      grad.addColorStop(1, 'rgba(96, 100, 90, 0)');
    } else {
      grad.addColorStop(0, 'rgba(22, 24, 21, 0.36)');
      grad.addColorStop(1, 'rgba(22, 24, 21, 0)');
    }
    aCtx.fillStyle = grad;
    aCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  // Subtle worn bottom hem fray in alphaMap (v=0 -> bottom of canvas)
  alCtx.fillStyle = '#000000';
  for (let x = 0; x < size; x += 2) {
    const wave =
      Math.sin(x * 0.042 + (variant === 'vest' ? 0.5 : 1.9)) * 16 +
      Math.sin(x * 0.13) * 10 +
      Math.cos(x * 0.27) * 6;
    const tearDepth = (variant === 'vest' ? 14 : 24) + Math.max(0, wave) + rng() * 10;
    alCtx.fillRect(x, size - tearDepth, 2, tearDepth + 2);
    if (rng() < 0.35) {
      alCtx.fillStyle = '#c8c8c8';
      alCtx.fillRect(x, size - tearDepth, 1, 5 + rng() * 12);
      alCtx.fillStyle = '#000000';
    }
  }

  if (variant === 'loincloth') {
    // Slightly frayed side edges on narrow loincloth strips
    for (let y = Math.floor(size * 0.24); y < size; y += 3) {
      const notchL = 2 + Math.max(0, Math.sin(y * 0.08) * 6 + rng() * 5);
      const notchR = 2 + Math.max(0, Math.cos(y * 0.075 + 1.1) * 6 + rng() * 5);
      alCtx.fillStyle = '#000000';
      alCtx.fillRect(0, y, notchL, 3);
      alCtx.fillRect(size - notchR, y, notchR, 3);
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.ClampToEdgeWrapping;

  disposables.push(map, bumpMap, roughnessMap, alphaMap);
  return { map, bumpMap, roughnessMap, alphaMap };
}

/**
 * Contoured cloth belt strap around the waist (used for THE GRINNER's knotted loincloth waistband).
 */
function buildContouredWaistBandGeo(
  samples: Array<{ p: THREE.Vector3; n: THREE.Vector3 }>,
  width: number,
  thickness: number
): THREE.BufferGeometry {
  const count = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const halfW = width * 0.5;
  const tangent = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const next = new THREE.Vector3();

  const arcLen: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < count; i++) {
    totalLen += samples[i].p.distanceTo(samples[i - 1].p);
    arcLen.push(totalLen);
  }
  totalLen = Math.max(0.01, totalLen);

  const vProfile = [0.0, 0.14, 0.5, 0.86, 1.0];

  for (let i = 0; i < count; i++) {
    const cur = samples[i];
    prev.copy(samples[(i - 1 + (count - 1)) % (count - 1)].p);
    next.copy(samples[(i + 1) % (count - 1)].p);
    tangent.subVectors(next, prev).normalize();
    binormal.crossVectors(cur.n, tangent).normalize();

    const uCoord = (arcLen[i] / totalLen) * 3.0;
    const ringPts = [
      cur.p.clone().addScaledVector(binormal, -halfW),
      cur.p.clone().addScaledVector(binormal, halfW),
      cur.p.clone().addScaledVector(binormal, halfW).addScaledVector(cur.n, thickness),
      cur.p.clone().addScaledVector(binormal, -halfW).addScaledVector(cur.n, thickness),
      cur.p.clone().addScaledVector(binormal, -halfW),
    ];

    for (let j = 0; j < 5; j++) {
      positions.push(ringPts[j].x, ringPts[j].y, ringPts[j].z);
      uvs.push(uCoord, vProfile[j]);
    }
  }

  const stride = 5;
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < 4; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Thickened tattered cloth strip hanging downward from local origin (y = 0 -> y = -length).
 */
function buildTatteredStripGeo(opts: {
  topWidth: number;
  bottomWidth: number;
  length: number;
  seed: number;
  archOutZ?: number;
  foldAmp?: number;
  thickness?: number;
}): THREE.BufferGeometry {
  const segX = 8;
  const segY = 12;
  const archOutZ = opts.archOutZ ?? 0.014;
  const foldAmp = opts.foldAmp ?? 0.008;
  const thick = opts.thickness ?? 0.0036;
  const rng = mulberry32(opts.seed);

  const colLenMod: number[] = [];
  for (let ix = 0; ix <= segX; ix++) {
    const u = ix / segX;
    const slant = (u - 0.5) * (rng() < 0.5 ? 0.18 : -0.18);
    const tearWave =
      Math.sin(u * Math.PI * (2.4 + rng() * 1.4) + opts.seed) * 0.13 +
      (rng() - 0.5) * 0.09;
    colLenMod.push(Math.max(0.68, Math.min(1.12, 1.0 + slant + tearWave)));
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const strideX = segX + 1;
  const gridVerts = strideX * (segY + 1);

  for (let side = 0; side < 2; side++) {
    const zSideOff = side === 0 ? thick * 0.5 : -thick * 0.5;
    for (let iy = 0; iy <= segY; iy++) {
      const vFrac = iy / segY;
      const widthHere = THREE.MathUtils.lerp(opts.topWidth, opts.bottomWidth, Math.pow(vFrac, 0.85));
      const swayX = Math.sin(vFrac * 2.8 + opts.seed) * 0.006 * vFrac;

      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const centeredU = u - 0.5;
        const localLen = opts.length * colLenMod[ix];
        const y = -vFrac * localLen;

        const hipCurveZ = -Math.pow(centeredU * 2, 2) * 0.009 * (1 - vFrac * 0.65);
        const archZ = Math.sin(Math.min(1, vFrac * 1.35) * Math.PI * 0.5) * archOutZ;
        const foldZ =
          Math.sin(u * Math.PI * 3.0 + vFrac * 2.2 + opts.seed * 0.37) *
          foldAmp *
          (0.28 + vFrac * 0.85);

        positions.push(centeredU * widthHere + swayX, y, hipCurveZ + archZ + foldZ + zSideOff);
        uvs.push(u, 1 - vFrac);
      }
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * strideX + ix;
      const b = (iy + 1) * strideX + ix;
      const c = (iy + 1) * strideX + (ix + 1);
      const d = iy * strideX + (ix + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = gridVerts + iy * strideX + ix;
      const b = gridVerts + (iy + 1) * strideX + ix;
      const c = gridVerts + (iy + 1) * strideX + (ix + 1);
      const d = gridVerts + iy * strideX + (ix + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved cloth patch hugging the torso surface (used for left chest pocket & back center seam).
 */
function buildCurvedTorsoPatchGeo(opts: {
  uMin: number;
  uMax: number;
  thetaMin: number;
  thetaMax: number;
  baseOffset: number;
  thickness: number;
  segU?: number;
  segT?: number;
  puffAmp?: number;
}): THREE.BufferGeometry {
  const segU = opts.segU ?? 6;
  const segT = opts.segT ?? 8;
  const puff = opts.puffAmp ?? 0.002;
  const stride = segU + 1;
  const shellVerts = (segT + 1) * stride;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let shell = 0; shell < 2; shell++) {
    const isOuter = shell === 0;
    for (let it = 0; it <= segT; it++) {
      const ft = it / segT;
      const theta = THREE.MathUtils.lerp(opts.thetaMin, opts.thetaMax, ft);
      for (let iu = 0; iu <= segU; iu++) {
        const fu = iu / segU;
        const u = THREE.MathUtils.lerp(opts.uMin, opts.uMax, fu);
        const dome = Math.sin(ft * Math.PI) * Math.sin(fu * Math.PI) * puff;
        const off = opts.baseOffset + dome + (isOuter ? opts.thickness : 0);
        const pt = sampleTorsoSurfacePoint(u, theta, off);
        pos.push(pt.x, pt.y, pt.z);
        uv.push(ft, fu);
      }
    }
  }

  for (let it = 0; it < segT; it++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = it * stride + iu;
      const b = (it + 1) * stride + iu;
      const c = (it + 1) * stride + (iu + 1);
      const d = it * stride + (iu + 1);
      idx.push(a, b, d, b, c, d);
      const ia = shellVerts + a;
      const ib = shellVerts + b;
      const ic = shellVerts + c;
      const id = shellVerts + d;
      idx.push(ia, id, ib, ib, id, ic);
    }
  }
  for (let it = 0; it < segT; it++) {
    const ob0 = it * stride;
    const ob1 = (it + 1) * stride;
    idx.push(ob0, ob1, shellVerts + ob0, ob1, shellVerts + ob1, shellVerts + ob0);
    const ot0 = it * stride + segU;
    const ot1 = (it + 1) * stride + segU;
    idx.push(ot0, shellVerts + ot0, ot1, ot1, shellVerts + ot0, shellVerts + ot1);
  }
  for (let iu = 0; iu < segU; iu++) {
    idx.push(iu, shellVerts + iu, iu + 1, iu + 1, shellVerts + iu, shellVerts + iu + 1);
    const r0 = segT * stride + iu;
    idx.push(r0, r0 + 1, shellVerts + r0, r0 + 1, shellVerts + r0 + 1, shellVerts + r0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds THE GRINNER's tattered sleeveless dark olive-charcoal open-front vest (`IMG_4012`):
 * - Collarless open front revealing sunken ribs, sternum, and upper abdomen
 * - Deep sleeveless armholes clearing the gaunt shoulders
 * - Single worn left-chest pocket patch + vertical center-back stitched seam
 * - Ragged jagged lower hem ending around hip level + 4 subtle hanging hem shreds
 * - Zero quilting, zero lapels, zero zippers, zero metal buttons/D-rings
 */
function buildGrinnerVestAssembly(
  vestOuterMat: THREE.Material,
  vestInnerMat: THREE.Material,
  vestFlapMat: THREE.Material,
  clothStrips: ClothStripRigNode[],
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const vestGroup = new THREE.Group();
  vestGroup.name = 'grinner_tattered_vest';

  const segW = 56;
  const segV = 24;

  const getColumnShape = (w: number) => {
    // Open front gap (~50 deg total) so sternum, sunken ribs, navel & knotted waistband remain clearly visible
    const span = Math.PI * 2 - 0.88;
    const baseTheta = 0.44 + w * span;
    const normTheta = Math.atan2(Math.sin(baseTheta), Math.cos(baseTheta));
    const absT = Math.abs(normTheta);

    // Deep sleeveless armholes centered at sides (+-PI/2), cleanly clearing shoulder joints (u ≈ 0.56..0.875)
    const armholeDip = Math.exp(-Math.pow((absT - 1.57) / 0.34, 2));
    const frontNeckDip = Math.exp(-Math.pow(normTheta / 0.48, 2)) * 0.06;
    const backNeckDip = Math.exp(-Math.pow((Math.PI - absT) / 0.46, 2)) * 0.032;
    const uTop = Math.min(
      0.875,
      Math.max(0.55, 0.875 - armholeDip * 0.28 - frontNeckDip - backNeckDip)
    );

    // Jagged torn lower hem right around hip/pelvis line (`IMG_4012` front, side, back)
    const backCleftNotch = Math.exp(-Math.pow((Math.PI - absT) / 0.22, 2)) * 0.055;
    const sideHighNotch = Math.exp(-Math.pow((absT - 1.55) / 0.35, 2)) * 0.032;
    const hemRaggedWave =
      Math.sin(normTheta * 6.4 + 0.8) * 0.024 +
      Math.cos(normTheta * 13.5 - 0.5) * 0.014;
    const uBot = Math.max(
      0.045,
      Math.min(0.18, 0.088 + backCleftNotch + sideHighNotch + hemRaggedWave)
    );

    return { normTheta, uTop, uBot };
  };

  const strideV = segV + 1;
  const shellVerts = (segW + 1) * strideV;
  const positions: number[] = [];
  const uvs: number[] = [];
  const outerIndices: number[] = [];
  const innerIndices: number[] = [];

  for (let shell = 0; shell < 2; shell++) {
    const isOuter = shell === 0;
    for (let iw = 0; iw <= segW; iw++) {
      const w = iw / segW;
      const { normTheta, uTop, uBot } = getColumnShape(w);

      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV;
        const edgeFactor = w < 0.08 ? 1 - w / 0.08 : w > 0.92 ? (w - 0.92) / 0.08 : 0;
        const frontSplitJag =
          edgeFactor *
          (Math.sin(v * 14.0 + (w < 0.5 ? 0.5 : 2.6)) * 0.028 +
            Math.cos(v * 22.0) * 0.012 +
            (v > 0.72 ? (v - 0.72) * 0.16 : 0));
        const theta = normTheta + (w < 0.5 ? frontSplitJag : -frontSplitJag);
        const u = THREE.MathUtils.lerp(uBot, uTop, v);

        // Soft worn canvas drape folds (no puffy vatnik baffles)
        const fold =
          Math.sin(w * Math.PI * 14 + v * 3.8) * 0.0024 +
          Math.cos(w * Math.PI * 8 - v * 2.5) * 0.0018;
        const hemFlare = Math.pow(1 - v, 1.6) * 0.011;
        const frontHemFlare = edgeFactor * Math.pow(1 - v, 1.2) * 0.007;

        const baseOffset = 0.0095 + fold + hemFlare + frontHemFlare;
        const radialOffset = isOuter ? baseOffset + 0.0046 : baseOffset;
        const pt = sampleTorsoSurfacePoint(u, theta, radialOffset);

        positions.push(pt.x, pt.y, pt.z);
        uvs.push(w * 2.0, v);
      }
    }
  }

  for (let iw = 0; iw < segW; iw++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iw * strideV + iv;
      const b = (iw + 1) * strideV + iv;
      const c = (iw + 1) * strideV + (iv + 1);
      const d = iw * strideV + (iv + 1);
      outerIndices.push(a, b, d, b, c, d);

      const ia = shellVerts + a;
      const ib = shellVerts + b;
      const ic = shellVerts + c;
      const id = shellVerts + d;
      innerIndices.push(ia, id, ib, ib, id, ic);
    }
  }

  for (let iw = 0; iw < segW; iw++) {
    const ob0 = iw * strideV;
    const ob1 = (iw + 1) * strideV;
    const ib0 = shellVerts + ob0;
    const ib1 = shellVerts + ob1;
    outerIndices.push(ob0, ob1, ib0, ob1, ib1, ib0);

    const ot0 = iw * strideV + segV;
    const ot1 = (iw + 1) * strideV + segV;
    const it0 = shellVerts + ot0;
    const it1 = shellVerts + ot1;
    outerIndices.push(ot0, it0, ot1, ot1, it0, it1);
  }
  for (let iv = 0; iv < segV; iv++) {
    const ol0 = iv;
    const ol1 = iv + 1;
    const il0 = shellVerts + ol0;
    const il1 = shellVerts + ol1;
    outerIndices.push(ol0, il0, ol1, ol1, il0, il1);

    const or0 = segW * strideV + iv;
    const or1 = segW * strideV + iv + 1;
    const ir0 = shellVerts + or0;
    const ir1 = shellVerts + or1;
    outerIndices.push(or0, or1, ir0, or1, ir1, ir0);
  }

  const buildShellSubGeo = (idx: number[]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  const vestOuterGeo = buildShellSubGeo(outerIndices);
  const vestInnerGeo = buildShellSubGeo(innerIndices);
  vestGroup.add(new THREE.Mesh(vestOuterGeo, vestOuterMat));
  vestGroup.add(new THREE.Mesh(vestInnerGeo, vestInnerMat));
  disposables.push(vestOuterGeo, vestInnerGeo);

  // 1) Worn flat left-chest pocket (visible on left chest in IMG_4012 front view)
  const leftChestPocketGeo = buildCurvedTorsoPatchGeo({
    uMin: 0.49,
    uMax: 0.63,
    thetaMin: 0.56,
    thetaMax: 0.94,
    baseOffset: 0.0145,
    thickness: 0.0028,
    segU: 5,
    segT: 6,
    puffAmp: 0.0022,
  });
  // 2) Subtle vertical center-back stitched seam (visible in IMG_4012 & IMG_4015 back views)
  const backSeamGeo = buildCurvedTorsoPatchGeo({
    uMin: 0.14,
    uMax: 0.84,
    thetaMin: Math.PI - 0.035,
    thetaMax: Math.PI + 0.035,
    baseOffset: 0.0138,
    thickness: 0.0024,
    segU: 10,
    segT: 3,
    puffAmp: 0.0014,
  });
  vestGroup.add(
    new THREE.Mesh(leftChestPocketGeo, vestOuterMat),
    new THREE.Mesh(backSeamGeo, vestInnerMat)
  );
  disposables.push(leftChestPocketGeo, backSeamGeo);

  // 3) Smooth sleeveless shoulder straps bridging front chest over traps to upper back
  for (const side of [-1, 1] as const) {
    const sPts = 14;
    const strapWSeg = 4;
    const strapPos: number[] = [];
    const strapUv: number[] = [];
    const strapIdx: number[] = [];

    const frontAnch = sampleTorsoSurfacePoint(0.81, side * 0.72, 0.009);
    const backAnch = sampleTorsoSurfacePoint(0.85, side * 2.38, 0.009);
    const strapApex = new THREE.Vector3(side * 0.142, 0.772, 0.052);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(frontAnch.x, frontAnch.y, frontAnch.z),
      strapApex,
      new THREE.Vector3(backAnch.x, backAnch.y, backAnch.z)
    );

    const wWidth = 0.068;
    const sStride = strapWSeg + 1;
    const sShellVerts = (sPts + 1) * sStride;

    for (let shell = 0; shell < 2; shell++) {
      const thickOff = shell === 0 ? 0.0046 : -0.0004;
      for (let ip = 0; ip <= sPts; ip++) {
        const t = ip / sPts;
        const c = curve.getPoint(t);
        const tangent = curve.getTangent(t).normalize();
        const approxUp = new THREE.Vector3(side * 0.25, 0.92, t < 0.5 ? 0.28 : -0.28).normalize();
        const binorm = new THREE.Vector3().crossVectors(tangent, approxUp).normalize();
        const norm = new THREE.Vector3().crossVectors(binorm, tangent).normalize();

        for (let iw = 0; iw <= strapWSeg; iw++) {
          const wu = iw / strapWSeg - 0.5;
          const fray = Math.sin(t * 16 + side * 2.3 + iw) * 0.004;
          const arch = Math.cos(wu * Math.PI) * 0.003;
          const p = c
            .clone()
            .addScaledVector(binorm, wu * (wWidth + fray))
            .addScaledVector(norm, thickOff + arch);
          strapPos.push(p.x, p.y, p.z);
          strapUv.push(iw / strapWSeg, t);
        }
      }
    }

    for (let ip = 0; ip < sPts; ip++) {
      for (let iw = 0; iw < strapWSeg; iw++) {
        const a = ip * sStride + iw;
        const b = (ip + 1) * sStride + iw;
        const c = (ip + 1) * sStride + (iw + 1);
        const d = ip * sStride + (iw + 1);
        strapIdx.push(a, b, d, b, c, d);

        const ia = sShellVerts + a;
        const ib = sShellVerts + b;
        const ic = sShellVerts + c;
        const id = sShellVerts + d;
        strapIdx.push(ia, id, ib, ib, id, ic);
      }
    }

    const strapGeo = new THREE.BufferGeometry();
    strapGeo.setAttribute('position', new THREE.Float32BufferAttribute(strapPos, 3));
    strapGeo.setAttribute('uv', new THREE.Float32BufferAttribute(strapUv, 2));
    strapGeo.setIndex(strapIdx);
    strapGeo.computeVertexNormals();
    vestGroup.add(new THREE.Mesh(strapGeo, vestOuterMat));
    disposables.push(strapGeo);
  }

  // 4) 4 subtle ragged hem shreds along the lower vest border (`IMG_4012` side/back tattered hem tips)
  const flapDefs: Array<{
    id: string;
    azimuth: number;
    uAnchor: number;
    topW: number;
    botW: number;
    len: number;
    restPitchX: number;
    restRollZ: number;
    seed: number;
  }> = [
    {
      id: 'vest_flap_front_left',
      azimuth: 0.62,
      uAnchor: 0.095,
      topW: 0.044,
      botW: 0.020,
      len: 0.14,
      restPitchX: -0.10,
      restRollZ: 0.04,
      seed: 951,
    },
    {
      id: 'vest_flap_front_right',
      azimuth: -0.66,
      uAnchor: 0.105,
      topW: 0.040,
      botW: 0.018,
      len: 0.13,
      restPitchX: -0.11,
      restRollZ: -0.05,
      seed: 952,
    },
    {
      id: 'vest_flap_back_left',
      azimuth: 2.38,
      uAnchor: 0.095,
      topW: 0.048,
      botW: 0.022,
      len: 0.16,
      restPitchX: -0.09,
      restRollZ: 0.04,
      seed: 953,
    },
    {
      id: 'vest_flap_back_right',
      azimuth: -2.30,
      uAnchor: 0.105,
      topW: 0.042,
      botW: 0.020,
      len: 0.14,
      restPitchX: -0.10,
      restRollZ: -0.04,
      seed: 954,
    },
  ];

  for (let i = 0; i < flapDefs.length; i++) {
    const fd = flapDefs[i];
    const anchor = sampleTorsoSurfacePoint(fd.uAnchor, fd.azimuth, 0.011);
    const orientGroup = new THREE.Group();
    orientGroup.position.set(anchor.x, anchor.y, anchor.z);
    orientGroup.rotation.y = fd.azimuth;

    const pivot = new THREE.Group();
    orientGroup.add(pivot);

    const flapGeo = buildTatteredStripGeo({
      topWidth: fd.topW,
      bottomWidth: fd.botW,
      length: fd.len,
      seed: fd.seed,
      archOutZ: 0.014,
      foldAmp: 0.008,
      thickness: 0.0036,
    });
    pivot.add(new THREE.Mesh(flapGeo, vestFlapMat));
    vestGroup.add(orientGroup);
    disposables.push(flapGeo);

    const cfg: ClothStripSimConfig = {
      id: fd.id,
      category: 'waist_tatter',
      azimuthRad: fd.azimuth,
      restPitchX: fd.restPitchX,
      restRollZ: fd.restRollZ,
      stiffness: 24 + i * 2,
      damping: 5.5,
      phaseOffset: i * 1.15 + 0.4,
      legGuard: 'none',
      length: fd.len,
    };
    clothStrips.push({
      pivot,
      config: cfg,
      state: createInitialClothState(cfg),
    });
  }

  return vestGroup;
}

/**
 * Builds THE GRINNER's simple knotted waist loincloth (`IMG_4012`):
 * - Snug knotted fabric waistband at hip level (`u = 0.068`, tucked beneath the vest sides/back)
 * - Compact twisted front cloth knot
 * - 3 narrow jagged front strips hanging between upper thighs
 * - 1 narrow jagged back strip hanging between glutes
 */
function buildGrinnerLoinclothAssembly(
  stripMatA: THREE.Material,
  stripMatB: THREE.Material,
  clothStrips: ClothStripRigNode[],
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const tattersGroup = new THREE.Group();
  tattersGroup.name = 'grinner_loincloth';

  // Contoured cloth waistband hugging waist underneath the vest
  const waistSamples: Array<{ p: THREE.Vector3; n: THREE.Vector3 }> = [];
  const N_RING = 36;
  for (let i = 0; i <= N_RING; i++) {
    const f = i / N_RING;
    const theta = f * Math.PI * 2;
    const u = 0.072 - Math.cos(theta) * 0.006;
    const pt = sampleTorsoSurfacePoint(u, theta, 0.0052);
    waistSamples.push({
      p: new THREE.Vector3(pt.x, pt.y, pt.z),
      n: new THREE.Vector3(pt.nx, pt.ny, pt.nz),
    });
  }
  const bandGeo = buildContouredWaistBandGeo(waistSamples, 0.036, 0.0046);
  tattersGroup.add(new THREE.Mesh(bandGeo, stripMatA));
  disposables.push(bandGeo);

  // Subtle folded front cloth knot centered over pelvis front
  const knotPt = sampleTorsoSurfacePoint(0.068, 0, 0.011);
  const knotGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const knot = new THREE.Mesh(knotGeo, stripMatA);
  knot.position.set(knotPt.x, knotPt.y, knotPt.z);
  knot.scale.set(1.25, 0.85, 0.72);
  tattersGroup.add(knot);
  disposables.push(knotGeo);

  // 3 narrow front strips between thighs + 1 narrow back strip between glutes (`IMG_4012`)
  const stripDefs: Array<{
    id: string;
    azimuth: number;
    uBelt: number;
    radialBoost: number;
    topW: number;
    botW: number;
    len: number;
    restPitchX: number;
    restRollZ: number;
    legGuard: 'left' | 'right' | 'none';
    mat: THREE.Material;
    seed: number;
  }> = [
    {
      id: 'loin_front_center',
      azimuth: 0.02,
      uBelt: 0.068,
      radialBoost: 0.0085,
      topW: 0.056,
      botW: 0.026,
      len: 0.30,
      restPitchX: -0.05,
      restRollZ: 0.01,
      legGuard: 'none',
      mat: stripMatA,
      seed: 901,
    },
    {
      id: 'loin_front_left',
      azimuth: 0.22,
      uBelt: 0.068,
      radialBoost: 0.0075,
      topW: 0.048,
      botW: 0.022,
      len: 0.25,
      restPitchX: -0.06,
      restRollZ: 0.03,
      legGuard: 'left',
      mat: stripMatB,
      seed: 902,
    },
    {
      id: 'loin_front_right',
      azimuth: -0.20,
      uBelt: 0.068,
      radialBoost: 0.0075,
      topW: 0.048,
      botW: 0.024,
      len: 0.27,
      restPitchX: -0.06,
      restRollZ: -0.03,
      legGuard: 'right',
      mat: stripMatB,
      seed: 903,
    },
    {
      id: 'loin_back_center',
      azimuth: Math.PI,
      uBelt: 0.072,
      radialBoost: 0.008,
      topW: 0.054,
      botW: 0.024,
      len: 0.29,
      restPitchX: -0.06,
      restRollZ: 0.01,
      legGuard: 'none',
      mat: stripMatA,
      seed: 904,
    },
  ];

  for (let i = 0; i < stripDefs.length; i++) {
    const sd = stripDefs[i];
    const beltPt = sampleTorsoSurfacePoint(sd.uBelt, sd.azimuth, sd.radialBoost);

    const orientGroup = new THREE.Group();
    orientGroup.position.set(beltPt.x, beltPt.y, beltPt.z);
    orientGroup.rotation.y = sd.azimuth;

    const pivot = new THREE.Group();
    orientGroup.add(pivot);

    const stripGeo = buildTatteredStripGeo({
      topWidth: sd.topW,
      bottomWidth: sd.botW,
      length: sd.len,
      seed: sd.seed,
      archOutZ: 0.015,
      foldAmp: 0.008,
      thickness: 0.0036,
    });
    pivot.add(new THREE.Mesh(stripGeo, sd.mat));
    tattersGroup.add(orientGroup);
    disposables.push(stripGeo);

    const cfg: ClothStripSimConfig = {
      id: sd.id,
      category: 'waist_tatter',
      azimuthRad: sd.azimuth,
      restPitchX: sd.restPitchX,
      restRollZ: sd.restRollZ,
      stiffness: 22 + i * 2,
      damping: 5.5,
      phaseOffset: i * 1.1 + 0.3,
      legGuard: sd.legGuard,
      length: sd.len,
    };
    clothStrips.push({
      pivot,
      config: cfg,
      state: createInitialClothState(cfg),
    });
  }

  return tattersGroup;
}

/**
 * Attaches THE GRINNER's authentic minimal wardrobe (`IMG_4012`):
 * - Tattered sleeveless dark olive-charcoal open vest with left-chest pocket
 * - Simple knotted dusty olive-gray loincloth with narrow front/back strips
 * - Zero hood, zero bandages, zero leather harness/buckles
 */
export function attachPremiumStalkerClothing(
  targets: StalkerClothingAttachTargets,
  disposables: Array<{ dispose: () => void }>
): StalkerClothingRefs {
  const clothStrips: ClothStripRigNode[] = [];

  const vestTex = createGrinnerClothTextures('vest', disposables);
  const loinTex = createGrinnerClothTextures('loincloth', disposables);

  const vestOuterMat = new THREE.MeshStandardMaterial({
    map: vestTex.map,
    bumpMap: vestTex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: vestTex.roughnessMap,
    color: 0xb6bab0,
    roughness: 0.94,
    metalness: 0.02,
    alphaMap: vestTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const vestInnerMat = new THREE.MeshStandardMaterial({
    map: vestTex.map,
    bumpMap: vestTex.bumpMap,
    bumpScale: 0.016,
    color: 0x6f736b,
    roughness: 0.97,
    metalness: 0.01,
    alphaMap: vestTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const vestFlapMat = new THREE.MeshStandardMaterial({
    map: vestTex.map,
    bumpMap: vestTex.bumpMap,
    bumpScale: 0.02,
    roughnessMap: vestTex.roughnessMap,
    color: 0xa4a89e,
    roughness: 0.96,
    metalness: 0.02,
    alphaMap: vestTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });

  const loinMatA = new THREE.MeshStandardMaterial({
    map: loinTex.map,
    bumpMap: loinTex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: loinTex.roughnessMap,
    color: 0xb2b3a8,
    roughness: 0.96,
    metalness: 0.02,
    alphaMap: loinTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const loinMatB = new THREE.MeshStandardMaterial({
    map: loinTex.map,
    bumpMap: loinTex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: loinTex.roughnessMap,
    color: 0x999b90,
    roughness: 0.97,
    metalness: 0.02,
    alphaMap: loinTex.alphaMap,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });

  // Load real vest fabric texture extracted from IMG_4012
  const texLoader = new THREE.TextureLoader();
  texLoader.load(
    '/assets/grinner/grinner_vest_albedo.jpg',
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 1.5);
      tex.anisotropy = 4;
      vestOuterMat.map = tex;
      vestInnerMat.map = tex;
      vestFlapMat.map = tex;
      vestOuterMat.needsUpdate = true;
      vestInnerMat.needsUpdate = true;
      vestFlapMat.needsUpdate = true;
      disposables.push(tex);
    },
    undefined,
    () => {}
  );

  disposables.push(vestOuterMat, vestInnerMat, vestFlapMat, loinMatA, loinMatB);

  const hoodGroup = new THREE.Group();
  hoodGroup.name = 'grinner_no_hood';
  const bandagesGroups: THREE.Group[] = [];
  const leatherHarnessGroup = new THREE.Group();
  leatherHarnessGroup.name = 'grinner_no_harness';

  const vestGroup = buildGrinnerVestAssembly(
    vestOuterMat,
    vestInnerMat,
    vestFlapMat,
    clothStrips,
    disposables
  );
  targets.torso.add(vestGroup);

  const waistTattersGroup = buildGrinnerLoinclothAssembly(
    loinMatA,
    loinMatB,
    clothStrips,
    disposables
  );
  targets.torso.add(waistTattersGroup);

  return {
    hoodGroup,
    vestGroup,
    bandagesGroups,
    leatherHarnessGroup,
    waistTattersGroup,
    clothStrips,
  };
}
