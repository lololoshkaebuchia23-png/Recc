export interface TorsoContourPoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

/**
 * Exact anatomical torso surface equation matching `torsoGeo` in `bunkerBuilder.ts`.
 * `u` is normalized torso height in [0, 1] (0 = pelvis blend, 1 = base of neck).
 * `theta` is azimuth in radians (0 = front +Z, +PI/2 = left +X, +-PI = back -Z).
 * `radialOffset` pushes the point cleanly outward along the outward surface normal
 * so 3D leather straps and cloth layers sit physically ON TOP of skin with zero clipping.
 */
export function sampleTorsoSurfacePoint(
  uRaw: number,
  theta: number,
  radialOffset = 0
): TorsoContourPoint {
  const u = Math.max(0, Math.min(1, uRaw));
  const vx = Math.sin(theta);
  const vz = Math.cos(theta);
  const absTheta = Math.abs(Math.atan2(vx, vz));

  let rx = 0.132;
  let rz = 0.092;
  if (u < 0.14) {
    const h = u / 0.14;
    rx = 0.134 + (0.128 - 0.134) * h;
    rz = 0.090 + (0.092 - 0.090) * h;
  } else if (u < 0.36) {
    const w = (u - 0.14) / 0.22;
    const s = Math.sin(w * Math.PI * 0.85);
    rx = 0.128 + (0.116 - 0.128) * s;
    rz = 0.092 + (0.082 - 0.092) * s;
  } else if (u < 0.84) {
    const c = Math.max(0, (u - 0.36) / 0.48);
    rx = 0.116 + (0.244 - 0.116) * Math.pow(c, 0.78);
    rz = 0.082 + (0.126 - 0.082) * Math.sin(c * Math.PI * 0.68);
  } else {
    const s = Math.max(0, (u - 0.84) / 0.16);
    rx = 0.244 + (0.062 - 0.244) * Math.pow(s, 1.3);
    rz = 0.122 + (0.062 - 0.122) * Math.pow(s, 1.3);
  }

  let ribRipple = 0;
  if (u > 0.34 && u < 0.78 && absTheta > 0.10 && absTheta < 2.25) {
    const ribBand = Math.sin(((u - 0.34) / 0.44) * Math.PI);
    const sideBand = Math.sin(((absTheta - 0.10) / 2.15) * Math.PI);
    ribRipple = Math.sin(u * 50.0) * 0.0085 * ribBand * sideBand;
  }

  const frontCenter = Math.exp(-Math.pow(theta / 0.34, 2));
  const backCenter = Math.exp(-Math.pow((Math.PI - absTheta) / 0.22, 2));
  const sternumDip =
    u > 0.36 && u < 0.82
      ? -0.022 * frontCenter * Math.sin(((u - 0.36) / 0.46) * Math.PI)
      : 0;
  const spineDip = u > 0.10 && u < 0.90 ? -0.010 * backCenter : 0;

  const clavBand = Math.exp(-Math.pow((u - 0.82) / 0.045, 2));
  const clavHollow = Math.exp(-Math.pow((u - 0.87) / 0.036, 2));
  const clavBump =
    absTheta > 0.14 && absTheta < 1.30 ? 0.014 * clavBand - 0.012 * clavHollow : 0;

  const spineCurveZ = -0.010 - Math.sin(u * Math.PI) * 0.024 + Math.pow(u, 1.48) * 0.095;

  // Bridge gently across deep sternum dip so open vest front hangs naturally over ribs
  const surfaceBump = Math.max(-0.003, ribRipple + spineDip + clavBump) + Math.max(-0.005, sternumDip * 0.35);
  const rMod = 1 + surfaceBump / Math.max(0.06, (rx + rz) * 0.5);

  // Outward elliptical horizontal normal
  const nxRaw = vx / Math.max(0.05, rx);
  const nzRaw = vz / Math.max(0.05, rz);
  const nLen = Math.hypot(nxRaw, nzRaw) || 1;
  const nx = nxRaw / nLen;
  const nz = nzRaw / nLen;

  const x = vx * rx * rMod + nx * radialOffset;
  const y = -0.055 + u * 0.90;
  const z = spineCurveZ + vz * rz * rMod + nz * radialOffset;

  return { x, y, z, nx, ny: 0, nz };
}

/**
 * Exact forearm radial profile matching `forearmGeo` in `bunkerBuilder.ts`.
 * `t` is 0 at elbow down to 1 at wrist (`y = -t * forearmLength`).
 */
export function sampleForearmRadius(tRaw: number): number {
  const t = Math.max(0, Math.min(1, tRaw));
  const profile: readonly [number, number][] = [
    [0.043, 0.0],
    [0.044, 0.2],
    [0.037, 0.52],
    [0.03, 0.82],
    [0.03, 1.0],
  ];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, t0] = profile[i];
    const [r1, t1] = profile[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / Math.max(1e-5, t1 - t0);
      return r0 + (r1 - r0) * f;
    }
  }
  return 0.035;
}

/**
 * Exact neck radial profile matching `neckGeo` in `bunkerBuilder.ts`.
 * `t` is 0 at top of neck (under skull) down to 1 at base of neck (collar).
 */
export function sampleNeckRadius(tRaw: number): number {
  const t = Math.max(0, Math.min(1, tRaw));
  const profile: readonly [number, number][] = [
    [0.056, 0.0],
    [0.049, 0.25],
    [0.046, 0.52],
    [0.052, 0.78],
    [0.066, 1.0],
  ];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, t0] = profile[i];
    const [r1, t1] = profile[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / Math.max(1e-5, t1 - t0);
      return r0 + (r1 - r0) * f;
    }
  }
  return 0.052;
}

export type ClothStripCategory = 'waist_tatter' | 'hood_ribbon' | 'bandage_tail' | 'leather_tail';

export interface ClothStripSimConfig {
  id: string;
  category: ClothStripCategory;
  /** Azimuth around parent axis (0 = front +Z, +PI/2 = left +X, -PI/2 = right -X, PI = back -Z) */
  azimuthRad: number;
  /** Rest outward splay angle (radians) so strip hangs cleanly clear of skin */
  restPitchX: number;
  restRollZ: number;
  /** Stiffness & damping for second-order spring pendulum */
  stiffness: number;
  damping: number;
  /** Phase offset so adjacent tattered strips never swing in lockstep */
  phaseOffset: number;
  /** Optional leg side ('left' | 'right' | 'none') for thigh-swing collision push */
  legGuard: 'left' | 'right' | 'none';
  /** Length in meters (scales inertia & swing amplitude) */
  length: number;
}

export interface ClothStripSimState {
  pitchX: number;
  pitchVelX: number;
  rollZ: number;
  rollVelZ: number;
}

export interface ClothMotionInput {
  nowSec: number;
  dt: number;
  moveSpeedRatio: number; // 0 .. 1.3
  turnVelocity: number; // rad/s
  crawlBlend: number; // 0 .. 1
  leftLegRotX: number; // negative = forward swing, positive = back swing
  rightLegRotX: number;
  pelvisPitchX: number;
}

export function createInitialClothState(cfg: ClothStripSimConfig): ClothStripSimState {
  return {
    pitchX: cfg.restPitchX,
    pitchVelX: 0,
    rollZ: cfg.restRollZ,
    rollVelZ: 0,
  };
}

/**
 * Pure second-order damped pendulum solver for monster cloth strips, hood ribbons,
 * dangling bandage ends, and heavy leather strap tails.
 * Enforces anti-clipping thigh clearance on waist tatters so strips deflect
 * naturally outward over swinging legs instead of intersecting the thighs.
 */
export function stepClothStripSim(
  cfg: ClothStripSimConfig,
  state: ClothStripSimState,
  input: ClothMotionInput
): void {
  const dt = Math.max(0.001, Math.min(0.05, input.dt));
  const speed = Math.max(0, Math.min(1.5, input.moveSpeedRatio));
  const lenFactor = Math.max(0.5, Math.min(1.4, cfg.length / 0.45));

  // Subtle bunker draft + walking drag
  const breeze =
    Math.sin(input.nowSec * (1.7 + cfg.phaseOffset * 0.23) + cfg.phaseOffset) *
      (0.028 + speed * 0.045) +
    Math.cos(input.nowSec * 3.1 + cfg.phaseOffset * 1.7) * (0.012 + speed * 0.025);

  const cosAz = Math.cos(cfg.azimuthRad);
  const sinAz = Math.sin(cfg.azimuthRad);

  // Forward locomotion pushes strips slightly backward (+pitch for front strips, outward for back strips)
  const strideDrag = speed * 0.18 * lenFactor;
  // Turn velocity flings strips tangentially
  const turnFling = Math.max(-0.42, Math.min(0.42, -input.turnVelocity * 0.085 * lenFactor));

  let targetPitch = cfg.restPitchX;
  let targetRoll = cfg.restRollZ;

  if (cfg.category === 'waist_tatter') {
    const frontFactor = cosAz; // +1 front, -1 back
    const sideFactor = sinAz; // +1 left, -1 right

    // Exact 3D world-gravity projection into strip's local frame (orientGroup rotated by azimuthRad inside pitched torso)
    const gravScale = 0.72 + input.crawlBlend * 0.18;
    const gravPitch = -Math.sin(input.pelvisPitchX) * frontFactor * gravScale;
    const gravRoll = -Math.sin(input.pelvisPitchX) * sideFactor * gravScale;

    // Thigh kick clearance: if a leg swings toward this strip, push strip cleanly outward!
    let legKickOut = 0;
    if (cfg.legGuard === 'left') {
      const fwdSwing = Math.max(0, -input.leftLegRotX);
      const bwdSwing = Math.max(0, input.leftLegRotX);
      if (frontFactor >= 0) {
        legKickOut = -fwdSwing * (0.72 + frontFactor * 0.28);
      } else {
        legKickOut = bwdSwing * (0.68 + Math.abs(frontFactor) * 0.25);
      }
    } else if (cfg.legGuard === 'right') {
      const fwdSwing = Math.max(0, -input.rightLegRotX);
      const bwdSwing = Math.max(0, input.rightLegRotX);
      if (frontFactor >= 0) {
        legKickOut = -fwdSwing * (0.72 + frontFactor * 0.28);
      } else {
        legKickOut = bwdSwing * (0.68 + Math.abs(frontFactor) * 0.25);
      }
    }

    targetPitch =
      cfg.restPitchX +
      gravPitch +
      strideDrag * (frontFactor >= 0 ? -0.18 : 0.45) * (1 - input.crawlBlend * 0.6) +
      breeze +
      legKickOut * (1 - input.crawlBlend * 0.65);

    targetRoll =
      cfg.restRollZ +
      gravRoll +
      turnFling * (0.55 + 0.45 * Math.abs(frontFactor)) +
      sideFactor * (0.045 + speed * 0.06) +
      breeze * 0.55;

    // Hard anti-clipping guard in bipedal posture (relaxes smoothly as gravity drapes strips in horizontal crawl)
    const uprightW = Math.max(0, 1 - input.crawlBlend * 1.4);
    if (frontFactor > 0.25) {
      const maxInwardPitch = Math.min(cfg.restPitchX + 0.04, legKickOut + cfg.restPitchX + 0.03);
      if (targetPitch > maxInwardPitch) targetPitch = maxInwardPitch;
    } else if (frontFactor < -0.25 && uprightW > 0.05) {
      const minOutwardPitch = Math.max(cfg.restPitchX - 0.04, legKickOut + cfg.restPitchX - 0.03);
      if (targetPitch < minOutwardPitch) {
        targetPitch = targetPitch + (minOutwardPitch - targetPitch) * uprightW;
      }
    }
  } else if (cfg.category === 'hood_ribbon') {
    targetPitch = cfg.restPitchX + strideDrag * 0.65 + breeze * 1.15;
    targetRoll = cfg.restRollZ + turnFling * 1.1 + breeze * 0.75;
  } else if (cfg.category === 'bandage_tail') {
    targetPitch = cfg.restPitchX + strideDrag * 0.5 + breeze * 1.25;
    targetRoll = cfg.restRollZ + turnFling * 0.8 + breeze * 0.9;
  } else {
    // leather_tail: heavier, stiffer pendulum with mild forward gravity pull when crawling
    targetPitch =
      cfg.restPitchX - Math.sin(input.pelvisPitchX) * cosAz * 0.55 + strideDrag * 0.32 + breeze * 0.45;
    targetRoll =
      cfg.restRollZ - Math.sin(input.pelvisPitchX) * sinAz * 0.45 + turnFling * 0.5 + breeze * 0.35;
  }

  // Clamp targets to anatomically safe arcs
  targetPitch = Math.max(-1.26, Math.min(1.26, targetPitch));
  targetRoll = Math.max(-1.12, Math.min(1.12, targetRoll));

  // Semi-implicit Euler spring integration
  const accX = (targetPitch - state.pitchX) * cfg.stiffness - state.pitchVelX * cfg.damping;
  const accZ = (targetRoll - state.rollZ) * cfg.stiffness - state.rollVelZ * cfg.damping;
  state.pitchVelX += accX * dt;
  state.rollVelZ += accZ * dt;
  state.pitchX = Math.max(-1.3, Math.min(1.3, state.pitchX + state.pitchVelX * dt));
  state.rollZ = Math.max(-1.18, Math.min(1.18, state.rollZ + state.rollVelZ * dt));
}
