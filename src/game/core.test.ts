import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AIRLOCK_READER_POS,
  BREAKER_PANEL_POS,
  DISPATCH_BED_POS,
  DISPATCH_BED_WAKE_POS,
  DISPATCH_NIGHTSTAND_POS,
  DOOR_LEAF_THICKNESS,
  DOOR_MAX_SWING_RAD,
  EXIT_BULKHEAD_POS,
  PLAYER_RADIUS,
  PLAYER_SPAWN_GRID,
  RED_EMERGENCY_LAMP_BOOST,
  STAIRWELLS,
  STALKER_SPAWN_CANDIDATES,
  TILE_SIZE,
  VENT_GRATE_LINKS,
  WALL_HEIGHT,
  buildWorldObstacleBoxes,
  closestDistanceToDoorLeaf2D,
  computeDoorOpenDir,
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
  findGridPath,
  getArchways,
  getDoorHitboxes,
  getDoorSwingAngle,
  getFloorBaseY,
  getGroundSupportElevation,
  getStairwellElevation,
  getStairwellRailBoxes,
  getStaticPropHitboxes,
  getTileKind,
  getUnderStairBlockerBoxes,
  getVentTiles,
  gridToWorld,
  hasBodyClearancePath,
  hasLineOfSight,
  isVentBlockedByGrate,
  projectWorldToMapSvg,
  raycastDoorLeaf,
  resolveCircleWallCollision,
  stepDoorCooldowns,
  stepDoorOpenAmount,
  verifyMapConnectivity,
} from './bunkerMap';
import {
  DIFFICULTY_AI_CONFIG,
  computeCalmHeadAngles,
  computeStalkerClimbKinematics,
  createInitialStalker,
  getStalkerConfig,
  pickClimbWall,
  stepCeilingClimbProgress,
  stepDistractions,
  stepStalkerAI,
} from './stalkerAI';
import {
  HAND_INJURED_MAX_INVENTORY_SLOTS,
  addInventoryItem,
  countInventoryItems,
  dropSelectedInventoryItem,
  getEffectiveMaxInventorySlots,
  isFlashlightEquipped,
  selectPlayerInventorySlot,
  useSelectedInventoryItem,
} from './inventory';
import {
  HALLUCINATION_MIN_SPAWN_SEC,
  HALLUCINATION_VANISH_DISTANCE,
  createInitialHallucinationState,
  stepHallucination,
} from './hallucination';
import { computeChaseAudioGain } from '../engine/horrorAudio';
import {
  ALL_VIDEO_TAPES,
  VIDEO_TAPES,
  getVideoTapeById,
  getVideoTapesForChapter,
} from './videoTapes';
import { getContinueChapter, getMaxUnlockedChapter } from './chapters';
import {
  BOTTLE_REST_RADIUS,
  createLaunchedBottle,
  stepLaunchedBottle,
} from './bottlePhysics';
import {
  DEFAULT_CONTROL_BINDINGS,
  GRAPHICS_QUALITY_CONFIG,
  MAX_INVENTORY_SLOTS,
  formatKeyCodeLabel,
} from './types';
import {
  STALKER_RIG_DIMS,
  applyEulerXYZ,
  computeJumpscareStaging,
  computeLegVerticalReach,
  computeStalkerFeetMinY,
  computeStalkerHandVectors,
  computeStalkerHandsMinY,
  computeStalkerRigPose,
  createStalkerAnimState,
  solveTwoBoneIK,
  stepStalkerAnimFrame,
} from './stalkerRigKinematics';
import {
  createInitialClothState,
  sampleForearmRadius,
  sampleNeckRadius,
  sampleTorsoSurfacePoint,
  stepClothStripSim,
} from './stalkerClothPhysics';
import {
  CONTENT_WARNING_DURATION_SEC,
  getContentWarningState,
} from '../components/ContentWarningOverlay';
import {
  TOTAL_FUSES,
  TOTAL_KEYCARDS,
  VENT_EYE_HEIGHT,
  applyInteraction,
  completeSingleFuseInstall,
  createInitialPlayer,
  findBestInteractTarget,
  getRequiredFuses,
  getRequiredKeycards,
  getSurvivalTuning,
  resolveCrouchAndSprintState,
  stepFuseInstallation,
  stepPlayerSurvival,
  tryRechargeFlashlightWithBattery,
  tryUnlockCodeSafe,
} from './survivalRules';
import {
  CHAPTER_CONFIGS,
  applyCompletedNightCampaignRewards,
  createDefaultInjuryState,
  getChapterConfig,
  getNextChapterId,
  resetCampaignSaveState,
} from './chapters';
import {
  NOTEBOOK_ENTRIES,
  getUnlockedNotebookEntries,
  paginateNotebookEntry,
} from './notebookData';
import {
  createTutorialState,
  dismissTutorial,
  getTutorialSnapshot,
  markTutorialEvent,
  toggleTutorialHidden,
} from './tutorial';
import {
  createInitialEndingState,
  getEndingSnapshot,
  resetEndingState,
  skipEndingSequence,
  startBadObject4Ending,
  startGoodExitEnding,
  stepEndingSequence,
} from './endings';
import {
  getActiveIntroBeat,
  getChapterIntroBeats,
  getChapterIntroTotalSec,
} from './introStory';
import {
  BRIGHTNESS_BOOST_MULTIPLIER,
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  LOCKER_MAX_BREATH_SEC,
} from './types';
import { FeedbackStore, validateFeedbackInput } from '../server/feedbackStore';
import {
  TITLE_LOOP_DURATION_SEC,
  evaluateTitleStalkerChoreography,
} from './titleChoreography';
import {
  CAPTURE_CONSTANT_FOV,
  CAPTURE_DRAG_DURATION_SEC,
  CAPTURE_EYE_CONTACT_SEC,
  DISPATCH_TARGET_GRID,
  buildCaptureDragWaypoints,
  createInitialCaptureSequenceState,
  startCaptureSequence,
  stepCaptureSequence,
} from './captureSequence';

test('3-floor bunker connectivity: all floors, fuses, keys, safe, vent keycard, notes, lockers, breaker, and exit are reachable', () => {
  const report = verifyMapConnectivity();
  assert.equal(report.ok, true, `Unreachable targets: ${report.unreachable.join(', ')}`);
  assert.equal(FLOOR_COUNT, 3);
  assert.equal(STAIRWELLS.length, 4);
  assert.ok(getVentTiles().length >= 6, 'Every floor should include crawlable ventilation duct tiles');
});

test('player spawn faces clear open corridor toward Dispatch breaker panel', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const spawn = gridToWorld(PLAYER_SPAWN_GRID.gx, PLAYER_SPAWN_GRID.gz);
  const breakerApproach = gridToWorld(8, 6);
  assert.equal(hasLineOfSight(spawn.x, spawn.z, breakerApproach.x, breakerApproach.z, doors, 0), true);
});

test('door hitbox matches thin 3D door model rather than full 3.6m tile cube', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const nsDoor = doors.find((d) => d.floor === 0 && d.axis === 'ns')!;
  const dp = gridToWorld(nsDoor.gx, nsDoor.gz);

  const approach = resolveCircleWallCollision(dp.x, dp.z + 0.9, PLAYER_RADIUS, doors, false, 0);
  assert.ok(Math.abs(approach.z - (dp.z + 0.9)) < 0.001, 'Should walk freely right up to closed door model');

  const touching = resolveCircleWallCollision(dp.x, dp.z + 0.1, PLAYER_RADIUS, doors, false, 0);
  const expectedMinZ = dp.z + DOOR_LEAF_THICKNESS / 2 + PLAYER_RADIUS - 0.01;
  assert.ok(touching.z >= expectedMinZ, `Closed door leaf should block at ${expectedMinZ}, got ${touching.z}`);

  nsDoor.isOpen = true;
  nsDoor.openAmount = 1;
  const centerPass = resolveCircleWallCollision(dp.x, dp.z, PLAYER_RADIUS, doors, false, 0);
  assert.equal(centerPass.x, dp.x);
  assert.equal(centerPass.z, dp.z);

  nsDoor.openAmount = 0;
  assert.equal(hasLineOfSight(dp.x, dp.z + 1.2, dp.x, dp.z - 1.2, doors, 0), false);
  nsDoor.openAmount = 1;
  assert.equal(hasLineOfSight(dp.x, dp.z + 1.2, dp.x, dp.z - 1.2, doors, 0), true);
});

test('3D multi-floor BFS pathfinding climbs stairwells across floors 0 -> 1 -> 2 and stairwell elevation smoothly tracks height', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const path = findGridPath(
    { floor: 0, gx: PLAYER_SPAWN_GRID.gx, gz: PLAYER_SPAWN_GRID.gz },
    { floor: 2, gx: 8, gz: 8 },
    doors,
    true
  );
  assert.ok(path.length > 12, 'Multi-floor path should traverse stairs');
  assert.equal(path[0].floor, 0);
  assert.equal(path[path.length - 1].floor, 2);

  // Verify continuous vertical stairwell elevation from Floor 0 -> Floor 1
  const sw = STAIRWELLS.find((s) => s.bottomFloor === 0 && s.topFloor === 1)!;
  const midRamp = gridToWorld(sw.gx, (sw.rampStartGz + sw.rampEndGz) / 2);
  const elevMid = getStairwellElevation(midRamp.x, midRamp.z, 0);
  assert.ok(
    elevMid.y > 0.5 && elevMid.y < FLOOR_HEIGHT - 0.5,
    `Mid-ramp elevation should be between 0 and ${FLOOR_HEIGHT}, got ${elevMid.y}`
  );
  const topRamp = gridToWorld(sw.gx, sw.rampEndGz - 0.45);
  const elevTop = getStairwellElevation(topRamp.x, topRamp.z, 0);
  assert.equal(elevTop.floor, 1);
  assert.ok(Math.abs(elevTop.y - FLOOR_HEIGHT) < 0.25);
});

test('crawlable ventilation ducts require crouching and lower eye height to vent clearance', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const vents = getVentTiles();
  assert.ok(vents.length > 0);
  const vPos = gridToWorld(vents[0].gx, vents[0].gz);

  // Standing player (canEnterVents=false) is pushed out of vent tile; crouched player (canEnterVents=true) enters freely
  const crouched = resolveCircleWallCollision(vPos.x, vPos.z, PLAYER_RADIUS, doors, false, 0, true);
  assert.ok(Math.hypot(crouched.x - vPos.x, crouched.z - vPos.z) < 0.05);

  const player = createInitialPlayer();
  for (let i = 0; i < 30; i++) {
    stepPlayerSurvival(player, {
      moving: true,
      wantsSprint: true,
      wantsCrouch: false,
      wantsCrank: false,
      inVent: true,
      dt: 0.05,
      difficulty: 'normal',
    });
  }
  assert.equal(player.inVent, true);
  assert.equal(player.isCrouching, true, 'Vent ducts force crouching');
  assert.equal(player.isSprinting, false, 'Cannot sprint inside vent ducts');
  assert.ok(Math.abs(player.eyeHeight - VENT_EYE_HEIGHT) < 0.05);
});

test('locker adaptive breath-hold drains slowly in safety, faster when monster is nearby, suffocates at 0, and recovers outside', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const lockers = createInitialLockers();
  const fuses = createInitialFuses();
  const notes = createInitialNotes();
  const player = createInitialPlayer();
  const stalker = createInitialStalker();

  const locker = lockers.find((l) => l.floor === 0)!;
  player.x = locker.exitX;
  player.z = locker.exitZ;
  applyInteraction(
    { kind: 'locker', id: locker.id, prompt: 'Hide' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers
  );
  assert.equal(player.hidingLockerId, locker.id);
  assert.equal(player.breathRemaining, LOCKER_MAX_BREATH_SEC);
  assert.ok(LOCKER_MAX_BREATH_SEC >= 25, 'Locker should feel like a genuine stealth shelter');

  // Calm hiding (monster far away): 10s uses only ~4.2s of breath
  let res = stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: false,
    dt: 10.0,
    difficulty: 'normal',
    stalkerDistance: 25,
  });
  assert.equal(res.suffocated, false);
  assert.ok(player.breathRemaining > 22.5, `Calm locker hiding should preserve breath, got ${player.breathRemaining}`);

  // Monster standing right outside (< 9m): tense drain (~1.18/s) exhausts remaining breath cleanly
  res = stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: false,
    dt: 22.0,
    difficulty: 'normal',
    stalkerDistance: 3.0,
  });
  assert.equal(res.suffocated, true);
  assert.equal(player.breathRemaining, 0);

  // Exiting locker recovers breath rapidly
  player.hidingLockerId = null;
  stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: false,
    dt: 8.0,
    difficulty: 'normal',
  });
  assert.equal(player.breathRemaining, LOCKER_MAX_BREATH_SEC);
});

test('locked doors require matching physical keys and keys spawn without softlocks', () => {
  const doors = createInitialDoors(() => 0.35, true);
  const lockedDoors = doors.filter((d) => d.locked);
  assert.equal(lockedDoors.length, FLOOR_COUNT, 'Should lock 1 wing door per floor');

  const fuses = createInitialFuses('normal', () => 0.35);
  const keys = createInitialKeys(doors, () => 0.35);
  assert.equal(keys.length, lockedDoors.length);

  const player = createInitialPlayer();
  const stalker = createInitialStalker();
  const lockers = createInitialLockers();
  const notes = createInitialNotes();
  const locked = lockedDoors[0];
  const matchingKey = keys.find((k) => k.doorId === locked.id)!;
  assert.ok(matchingKey, 'Every locked door must have a matching physical key');

  // Cannot open locked door without key
  const blockedRes = applyInteraction(
    { kind: 'door', id: locked.id, prompt: 'Door' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    { keys }
  );
  assert.equal(blockedRes.soundEvent, 'locked');
  assert.equal(locked.locked, true);

  // Pick up key -> unlocks and opens the door
  const pickupRes = applyInteraction(
    { kind: 'key', id: matchingKey.id, prompt: 'Key' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    { keys }
  );
  assert.equal(pickupRes.soundEvent, 'key');
  assert.ok(player.keysHeld.includes(matchingKey.id));

  const unlockRes = applyInteraction(
    { kind: 'door', id: locked.id, prompt: 'Unlock' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    { keys }
  );
  assert.equal(unlockRes.soundEvent, 'unlock');
  assert.equal(locked.locked, false);
  assert.equal(locked.isOpen, true);
});

test('full escape progression requires Power + Code Safe Keycard #1 (PIN in notes) + Vent Keycard #2', () => {
  const doors = createInitialDoors(() => 0.4, false);
  const lockers = createInitialLockers();
  const fuses = createInitialFuses('normal', () => 0.4);
  const crates = createInitialCrates(fuses, 'normal', () => 0.4);
  const keys = createInitialKeys(doors, () => 0.4);
  const safe = createInitialCodeSafe(fuses, crates, () => 0.4);
  const ventCard = createInitialVentKeycard(() => 0.4);
  const notes = createInitialNotes(safe);
  const player = createInitialPlayer();
  const stalker = createInitialStalker();
  const extra = { keys, codeSafe: safe, ventKeycard: ventCard };

  // Notes must contain the live randomized 4-digit PIN!
  const allNoteText = notes.map((n) => n.body.join(' ')).join(' ');
  assert.ok(allNoteText.includes(safe.code), `Field notes must contain safe PIN ${safe.code}`);

  // Collect & install all 4 fuses
  for (const fuse of fuses) {
    applyInteraction({ kind: 'fuse', id: fuse.id, prompt: 'Fuse' }, player, stalker, fuses, notes, doors, lockers);
  }
  assert.equal(player.fusesCarried, TOTAL_FUSES);

  player.x = BREAKER_PANEL_POS.interactX;
  player.z = BREAKER_PANEL_POS.interactZ;
  player.floor = 0;
  player.yaw = 0;
  for (let i = 0; i < TOTAL_FUSES; i++) {
    const step = stepFuseInstallation(player, 'normal', true, 5.1);
    assert.equal(step.completedFuse, true);
    completeSingleFuseInstall(player, 'normal');
  }
  assert.equal(player.breakerPowered, true);

  // Even WITH breaker powered, Exit MUST remain locked until BOTH keycards are found!
  player.x = EXIT_BULKHEAD_POS.interactX;
  player.z = EXIT_BULKHEAD_POS.interactZ;
  player.yaw = Math.PI;
  const blockedWithoutCards = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(blockedWithoutCards.escaped, undefined);
  assert.equal(blockedWithoutCards.soundEvent, 'locked');

  // Wrong safe PIN fails; exact PIN unlocks safe -> take Keycard #1
  assert.equal(tryUnlockCodeSafe(safe, '0000').unlocked, false);
  assert.equal(tryUnlockCodeSafe(safe, safe.code).unlocked, true);

  const takeCard1 = applyInteraction(
    { kind: 'safe', id: safe.id, prompt: 'Take card' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(takeCard1.soundEvent, 'keycard');
  assert.equal(player.keycardsHeld.length, 1);

  // Still blocked with only 1/2 keycards!
  const blockedWithOneCard = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(blockedWithOneCard.escaped, undefined);

  // Take Vent Keycard #2 -> holding 2/2 cards STILL blocks Exit until scanned at the reader!
  const takeCard2 = applyInteraction(
    { kind: 'keycard', id: ventCard.id, prompt: 'Take vent card' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(takeCard2.soundEvent, 'keycard');
  assert.equal(player.keycardsHeld.length, TOTAL_KEYCARDS);

  const blockedBeforeReader = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(blockedBeforeReader.escaped, undefined);
  assert.equal(blockedBeforeReader.soundEvent, 'locked');

  // Scan both keycards at the airlock reader -> NOW escape succeeds!
  const scan1 = applyInteraction(
    { kind: 'airlock_reader', id: 'airlock_reader', prompt: 'Apply card 1' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(scan1.soundEvent, 'keycard_accepted');
  assert.equal(player.keycardsApplied.length, 1);

  const scan2 = applyInteraction(
    { kind: 'airlock_reader', id: 'airlock_reader', prompt: 'Apply card 2' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(scan2.soundEvent, 'keycard_accepted');
  assert.equal(player.keycardsApplied.length, TOTAL_KEYCARDS);

  const escapeRes = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal',
    extra
  );
  assert.equal(escapeRes.escaped, true);
});

test('randomized spawns vary across runs and across all 3 floors', () => {
  const fusesA = createInitialFuses('normal', () => 0.08);
  const fusesB = createInitialFuses('normal', () => 0.89);
  assert.equal(fusesA.length, getRequiredFuses('normal'));
  assert.equal(new Set(fusesA.map((f) => f.floor)).size, FLOOR_COUNT, 'Fuses should span all 3 floors');
  assert.notDeepEqual(
    fusesA.map((f) => `${f.floor}:${f.gx},${f.gz}`),
    fusesB.map((f) => `${f.floor}:${f.gx},${f.gz}`)
  );

  const crates = createInitialCrates(fusesA, 'normal', () => 0.25);
  assert.ok(crates.length >= 18);
  assert.ok(crates.filter((c) => c.hasBattery).length >= 6);
});

test('Stalker hunts on sightline, ambushes / watches from ceiling, and tracks players across floors', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const stalker = createInitialStalker();

  // Alarm on Floor 0 pulls Stalker into investigate
  const northPos = gridToWorld(9, 1);
  stalker.floor = 0;
  stalker.y = 0;
  stalker.x = northPos.x;
  stalker.z = northPos.z;
  stepStalkerAI(
    stalker,
    player,
    doors,
    'normal',
    0.05,
    [{ x: player.x, z: player.z, floor: 0, radius: 40, priority: 'alarm' }],
    () => 0.5
  );
  assert.equal(stalker.phase, 'investigate');

  // Direct close sightline triggers HUNT + proximity cue
  const dispatchNorth = gridToWorld(8, 6);
  stalker.x = dispatchNorth.x;
  stalker.z = dispatchNorth.z;
  stalker.floor = 0;
  stalker.telegraphTimer = 0;
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.55);
  assert.equal(stalker.phase, 'hunt');
  assert.equal(stalker.justTriggeredProximityCue, true);

  // Ceiling watch drops violently into HUNT ambush when player walks near
  stalker.phase = 'ceiling_watch';
  stalker.stance = 'crawl_ceiling';
  stalker.ceilingWatchTimer = 6.0;
  stalker.x = player.x;
  stalker.z = player.z - 2.2;
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5);
  assert.equal(stalker.phase, 'hunt');
  assert.equal(stalker.justTriggeredAmbush, true);
});

test('chapter-specific cutscenes exist for all 4 nights with smooth beat fade timing', () => {
  for (const ch of [1, 2, 3, 4] as const) {
    const beats = getChapterIntroBeats(ch);
    const total = getChapterIntroTotalSec(ch);
    assert.ok(beats.length >= 4, `Chapter ${ch} should have at least 4 narrative beats`);
    assert.ok(total >= 16 && total <= 35, `Chapter ${ch} cutscene length should be balanced, got ${total}`);

    const first = getActiveIntroBeat(beats[0].startSec + 0.8, ch);
    assert.ok(first !== null && first.index === 0 && first.opacity > 0.5);

    const afterEnd = getActiveIntroBeat(total + 1.0, ch);
    assert.equal(afterEnd, null);
  }
});

test('vent pathfinding snaps to vent mouth and never stalls Stalker AI when player crawls inside vents', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const vents = getVentTiles();
  const targetVent = vents[0];
  const vPos = gridToWorld(targetVent.gx, targetVent.gz);

  // Pathfinding with allowVents=false must snap to an adjacent walkable entrance tile cleanly
  const path = findGridPath(
    { floor: 0, gx: PLAYER_SPAWN_GRID.gx, gz: PLAYER_SPAWN_GRID.gz },
    { floor: 0, gx: targetVent.gx, gz: targetVent.gz },
    doors,
    true,
    false
  );
  assert.ok(path.length > 0, 'Stalker should route to the vent entrance instead of returning empty');
  const end = path[path.length - 1];
  const manhattanToVent = Math.abs(end.gx - targetVent.gx) + Math.abs(end.gz - targetVent.gz);
  assert.equal(manhattanToVent, 1, 'Snapped goal should be directly outside the vent opening');

  // Simulate 200 rapid frames of Stalker hunting & hearing a player crawling inside a vent
  const player = createInitialPlayer();
  player.floor = 0;
  player.x = vPos.x;
  player.z = vPos.z;
  player.inVent = true;
  player.isCrouching = true;
  player.noiseRadius = 5.2;

  const stalker = createInitialStalker();
  stalker.floor = 0;
  stalker.y = 0;
  stalker.phase = 'hunt';
  stalker.targetPos = { x: vPos.x, z: vPos.z };
  stalker.targetFloor = 0;

  const t0 = performance.now();
  for (let i = 0; i < 200; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 1 / 60, [], () => 0.5);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 150, `200 vent AI frames should finish fast without freezing (took ${elapsedMs.toFixed(1)}ms)`);
});

test('doors open smoothly with cubic ease-in-out instead of abruptly snapping open', () => {
  let openAmount = 0;
  // After 0.1s (6 frames), door should accelerate gently (< 12% of full swing angle)
  for (let i = 0; i < 6; i++) {
    openAmount = stepDoorOpenAmount(openAmount, true, 1 / 60);
  }
  const earlyAngleRatio = getDoorSwingAngle(openAmount) / DOOR_MAX_SWING_RAD;
  assert.ok(earlyAngleRatio > 0.005 && earlyAngleRatio < 0.12, `Expected gentle start, got ${earlyAngleRatio}`);

  // After ~1.4s total, door reaches fully open smoothly
  for (let i = 0; i < 84; i++) {
    openAmount = stepDoorOpenAmount(openAmount, true, 1 / 60);
  }
  assert.equal(openAmount, 1);
  assert.ok(Math.abs(getDoorSwingAngle(openAmount) - DOOR_MAX_SWING_RAD) < 1e-6);
});

test('flashlight battery drains slowly enough to last over 2 minutes on normal and over 85 seconds on nightmare', () => {
  const normalTuning = getSurvivalTuning('normal');
  const hardTuning = getSurvivalTuning('nightmare');
  assert.ok(100 / normalTuning.batteryDrainPerSec >= 120, 'Normal flashlight should last >= 120s');
  assert.ok(100 / hardTuning.batteryDrainPerSec >= 85, 'Nightmare flashlight should last >= 85s');

  const player = createInitialPlayer();
  stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: false,
    dt: 60,
    difficulty: 'normal',
  });
  assert.ok(player.battery > 50, `After 60s on normal, battery should remain > 50%, got ${player.battery}`);
});

test('brightness boost multiplier calibrates darker survival-horror atmosphere (0.85..1.0)', () => {
  assert.equal(BRIGHTNESS_BOOST_MULTIPLIER, 0.94);
});

test('Stalker ceiling climb follows continuous floor -> wall -> ceiling kinematics without teleporting', () => {
  const wallNormal = { x: 1, z: 0 };
  const samples = [];
  for (let i = 0; i <= 40; i++) {
    const p = i / 40;
    samples.push({
      p,
      kin: computeStalkerClimbKinematics(p, wallNormal, 1, WALL_HEIGHT, TILE_SIZE, false),
    });
  }

  // At p=0: firmly on the floor, upright
  const start = samples[0].kin;
  assert.equal(start.localY, 0);
  assert.equal(start.offsetX, 0);
  assert.equal(start.offsetZ, 0);
  assert.equal(start.roll, 0);

  // At p=0.5: scaling vertically along the wall (~90 deg roll, pressed against wall)
  const mid = samples[20].kin;
  assert.ok(
    Math.hypot(mid.offsetX, mid.offsetZ) > 0.95,
    `Expected Stalker to hug wall at mid-climb, got offset (${mid.offsetX}, ${mid.offsetZ})`
  );
  assert.ok(
    mid.localY > 0.6 && mid.localY < WALL_HEIGHT - 0.7,
    `Expected mid-climb height along wall, got ${mid.localY}`
  );
  assert.ok(
    Math.abs(Math.abs(mid.roll) - Math.PI * 0.5) < 0.25,
    `Expected ~90deg wall roll at mid-climb, got ${mid.roll}`
  );

  // At p=1.0: inverted cleanly on ceiling above corridor center
  const end = samples[40].kin;
  assert.ok(end.localY > WALL_HEIGHT - 0.7, `Expected ceiling height near ${WALL_HEIGHT - 0.52}, got ${end.localY}`);
  assert.ok(Math.hypot(end.offsetX, end.offsetZ) < 0.05, 'Should re-center cleanly onto ceiling');
  assert.ok(Math.abs(Math.abs(end.roll) - Math.PI) < 0.05, `Expected ~180deg ceiling inversion, got ${end.roll}`);

  // Continuous step-to-step transitions (no sudden teleport or convulsion spikes)
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1].kin;
    const curr = samples[i].kin;
    const dy = Math.abs(curr.localY - prev.localY);
    const dOff = Math.hypot(curr.offsetX - prev.offsetX, curr.offsetZ - prev.offsetZ);
    const dRoll = Math.abs(curr.roll - prev.roll);
    assert.ok(dy < 0.35, `Sudden Y jump ${dy} at step ${i}`);
    assert.ok(dOff < 0.35, `Sudden wall offset jump ${dOff} at step ${i}`);
    assert.ok(dRoll < 0.35, `Sudden roll snap ${dRoll} at step ${i}`);
  }

  // Open hall center (8,7) has no adjacent wall -> pickClimbWall must return null (prevents mid-air climbs!)
  assert.equal(pickClimbWall(8, 7, 0), null, 'Open Dispatch center should not permit climbing mid-air');
  // Corridor tile beside a solid wall returns a valid climbable wall normal
  const corridorWall = pickClimbWall(9, 1, 0);
  assert.ok(corridorWall !== null, 'Corridor tile adjacent to wall should return a climb wall');
});

test('Stalker head motion stays predominantly calm and steady with only rare slow tilts', () => {
  let calmFrames = 0;
  let maxAbsYaw = 0;
  let maxAbsRoll = 0;
  const totalSamples = 200;
  for (let i = 0; i < totalSamples; i++) {
    const t = i * 0.2; // 40 seconds
    const h = computeCalmHeadAngles(t, false, false, false);
    if (Math.abs(h.yaw) < 0.035 && Math.abs(h.roll) < 0.035) {
      calmFrames++;
    }
    maxAbsYaw = Math.max(maxAbsYaw, Math.abs(h.yaw));
    maxAbsRoll = Math.max(maxAbsRoll, Math.abs(h.roll));
  }
  const calmRatio = calmFrames / totalSamples;
  assert.ok(calmRatio >= 0.72, `Expected head to remain calm >= 72% of the time, got ${(calmRatio * 100).toFixed(1)}%`);
  assert.ok(maxAbsYaw > 0.04 && maxAbsYaw < 0.32, `Expected rare bounded yaw tilt, got ${maxAbsYaw}`);
  assert.ok(maxAbsRoll > 0.04 && maxAbsRoll < 0.32, `Expected rare bounded roll tilt, got ${maxAbsRoll}`);
});

test('Stalker anatomical rig kinematics enforce strict joint limits, ground contact, and smooth turn banking across all poses', () => {
  const scenarios = [
    { label: 'patrol_walk', hunting: false, crawlBlend: 0, isAmbush: false, isCeilingWatch: false, turnVelocity: 0, moveSpeedRatio: 0.45 },
    { label: 'hunt_chase', hunting: true, crawlBlend: 0, isAmbush: false, isCeilingWatch: false, turnVelocity: 0, moveSpeedRatio: 1.0 },
    { label: 'sharp_left_turn', hunting: true, crawlBlend: 0, isAmbush: false, isCeilingWatch: false, turnVelocity: 3.2, moveSpeedRatio: 0.9 },
    { label: 'sharp_right_turn', hunting: true, crawlBlend: 0, isAmbush: false, isCeilingWatch: false, turnVelocity: -3.2, moveSpeedRatio: 0.9 },
    { label: 'floor_crawl', hunting: true, crawlBlend: 1, isAmbush: false, isCeilingWatch: false, turnVelocity: 0.8, moveSpeedRatio: 0.85 },
    { label: 'corner_ambush', hunting: false, crawlBlend: 0, isAmbush: true, isCeilingWatch: false, turnVelocity: 0, moveSpeedRatio: 0 },
    { label: 'ceiling_watch', hunting: false, crawlBlend: 1, isAmbush: false, isCeilingWatch: true, turnVelocity: 0, moveSpeedRatio: 0 },
  ];

  for (const sc of scenarios) {
    for (let step = 0; step < 32; step++) {
      const cycle = (step / 32) * Math.PI * 2;
      const pose = computeStalkerRigPose({
        stance: sc.crawlBlend > 0.5 ? 'crawl_floor' : 'bipedal',
        phase: sc.isCeilingWatch ? 'ceiling_watch' : sc.isAmbush ? 'ambush' : sc.hunting ? 'hunt' : 'patrol',
        crawlBlend: sc.crawlBlend,
        cycle,
        nowSec: step * 0.15,
        emInterference: 0.4,
        hunting: sc.hunting,
        isAmbush: sc.isAmbush,
        isCeilingWatch: sc.isCeilingWatch,
        turnVelocity: sc.turnVelocity,
        moveSpeedRatio: sc.moveSpeedRatio,
      });

      // Knees NEVER hyperextend backward (always positive anatomical posterior bend >= 0.06 rad)
      assert.ok(pose.leftShinRotX >= 0.06 && pose.leftShinRotX <= 2.15, `${sc.label}: invalid leftShinRotX=${pose.leftShinRotX}`);
      assert.ok(pose.rightShinRotX >= 0.06 && pose.rightShinRotX <= 2.15, `${sc.label}: invalid rightShinRotX=${pose.rightShinRotX}`);

      // Elbows NEVER bend backward (always negative anatomical anterior bend <= -0.08 rad)
      assert.ok(pose.leftForeArmRotX <= -0.08 && pose.leftForeArmRotX >= -2.18, `${sc.label}: invalid leftForeArmRotX=${pose.leftForeArmRotX}`);
      assert.ok(pose.rightForeArmRotX <= -0.08 && pose.rightForeArmRotX >= -2.18, `${sc.label}: invalid rightForeArmRotX=${pose.rightForeArmRotX}`);

      // Arms NEVER clip into the ribcage; thighs NEVER scissor through each other
      assert.ok(pose.leftArmRot.z <= -0.08 && pose.rightArmRot.z >= 0.08, `${sc.label}: arm-ribcage clipping`);
      assert.ok(pose.leftLegRot.z <= -0.02 && pose.rightLegRot.z >= 0.02, `${sc.label}: leg scissoring`);

      // Fingers stay in natural grasping bone-curl range
      assert.ok(pose.leftFingerCurl >= 0.08 && pose.leftFingerCurl <= 1.18);
      assert.ok(pose.rightFingerCurl >= 0.08 && pose.rightFingerCurl <= 1.18);

      // Upright grounded locomotion keeps stance sole cleanly on y = 0 (never sinking below floor or floating!)
      if (sc.crawlBlend === 0 && !sc.isAmbush) {
        const minFootY = computeStalkerFeetMinY(pose);
        assert.ok(
          minFootY >= 0 && minFootY <= 0.14,
          `${sc.label}: lowest foot vertex must sit cleanly on floor y=0 (minFootY=${minFootY.toFixed(4)})`
        );
      }
    }
  }

  // Turn banking leans pelvis & torso cleanly in opposite directions for left vs right turns
  const leftTurn = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'hunt',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1,
    emInterference: 0,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 2.5,
    moveSpeedRatio: 1,
  });
  const rightTurn = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'hunt',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1,
    emInterference: 0,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: -2.5,
    moveSpeedRatio: 1,
  });
  assert.ok(leftTurn.torsoRot.z > rightTurn.torsoRot.z + 0.1, 'Turn banking should lean spine into turn direction');
  assert.ok(STALKER_RIG_DIMS.femurLength > 0.5 && STALKER_RIG_DIMS.humerusLength > 0.45);
});

test('content warning runs cleanly for 5 seconds with accurate progress state', () => {
  assert.equal(CONTENT_WARNING_DURATION_SEC, 5);
  const atStart = getContentWarningState(0);
  assert.equal(atStart.remainingSec, 5);
  assert.equal(atStart.completed, false);

  const atAlmostDone = getContentWarningState(4.9);
  assert.equal(atAlmostDone.remainingSec, 1);
  assert.equal(atAlmostDone.completed, false);

  const atEnd = getContentWarningState(5);
  assert.equal(atEnd.remainingSec, 0);
  assert.equal(atEnd.progress, 1);
  assert.equal(atEnd.completed, true);
});

test('Stalker bipedal limp shows pronounced left/right asymmetry and rarely stumbles onto all fours before recovering', () => {
  // 1) Kinematic limp asymmetry: healthy left leg takes noticeably longer stride & lower knee buckle than injured right leg
  let leftStrideSpan = 0;
  let rightStrideSpan = 0;
  let leftMin = Infinity;
  let leftMax = -Infinity;
  let rightMin = Infinity;
  let rightMax = -Infinity;
  let maxLimpingTorsoRoll = 0;
  let minPelvisY = Infinity;
  let maxPelvisY = -Infinity;

  for (let i = 0; i < 32; i++) {
    const cycle = (i / 32) * Math.PI * 2;
    const pose = computeStalkerRigPose({
      stance: 'bipedal',
      phase: 'patrol',
      crawlBlend: 0,
      cycle,
      nowSec: i * 0.1,
      emInterference: 0.2,
      hunting: false,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.65,
    });
    leftMin = Math.min(leftMin, pose.leftLegRot.x);
    leftMax = Math.max(leftMax, pose.leftLegRot.x);
    rightMin = Math.min(rightMin, pose.rightLegRot.x);
    rightMax = Math.max(rightMax, pose.rightLegRot.x);
    maxLimpingTorsoRoll = Math.max(maxLimpingTorsoRoll, Math.abs(pose.torsoRot.z));
    minPelvisY = Math.min(minPelvisY, pose.pelvisY);
    maxPelvisY = Math.max(maxPelvisY, pose.pelvisY);
  }
  leftStrideSpan = leftMax - leftMin;
  rightStrideSpan = rightMax - rightMin;
  assert.ok(
    leftStrideSpan > rightStrideSpan * 1.35,
    `Expected healthy left leg stride (${leftStrideSpan.toFixed(3)}) to exceed injured right leg (${rightStrideSpan.toFixed(3)})`
  );
  assert.ok(
    maxLimpingTorsoRoll > 0.14,
    `Expected visible asymmetric torso limp roll (>0.14 rad), got ${maxLimpingTorsoRoll.toFixed(3)}`
  );
  assert.ok(
    maxPelvisY - minPelvisY >= 0.08,
    `Expected real vertical pelvis limp drop (>=0.08m), got ${(maxPelvisY - minPelvisY).toFixed(3)}m`
  );

  // 2) Rare limp-stumble onto all fours in AI, with long cooldown and clean upright recovery
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const stalker = createInitialStalker();
  // Place stalker in open Dispatch corridor on floor 0, ready for stumble window (cooldown=0, injured right leg bearing weight)
  const startPos = gridToWorld(8, 7);
  stalker.floor = 0;
  stalker.y = 0;
  stalker.x = startPos.x;
  stalker.z = startPos.z;
  stalker.stance = 'bipedal';
  stalker.stumbleCooldown = 0;
  stalker.stumbleTimer = 0;
  stalker.walkCycle = -Math.PI * 0.5; // sin(walkCycle) = -1 < -0.52 (injured right leg weight-bearing!)
  stalker.phase = 'patrol';
  stalker.targetFloor = 0;
  stalker.targetPos = gridToWorld(8, 10);

  // Trigger rare stumble with a tiny rng draw (0.001)
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.001);
  assert.equal(stalker.justStumbled, true, 'Injured weight-bearing step should trigger rare stumble on low rng draw');
  assert.equal(stalker.stance, 'crawl_floor', 'Stumble must drop Stalker onto all fours');
  assert.ok(stalker.stumbleTimer >= 2.5 && stalker.stumbleTimer <= 4.1, `Expected 2.6..4.0s stumble timer, got ${stalker.stumbleTimer}`);
  assert.ok(stalker.stumbleCooldown >= 26, `Stumble must be genuinely rare (cooldown >= 26s), got ${stalker.stumbleCooldown}`);

  // While on long cooldown, even tiny rng draws must NOT re-trigger stumble after recovery
  for (let i = 0; i < 95; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.001);
  }
  assert.equal(stalker.stumbleTimer, 0, 'Stumble timer should expire cleanly');
  assert.equal(stalker.stance, 'bipedal', 'Stalker should rise back upright to bipedal limping walk after stumble ends');
  assert.ok(stalker.stumbleCooldown > 20, 'Cooldown must prevent frequent stumbles');
});

test('computeJumpscareStaging guarantees non-clipping macro face distance and unhinged smile across all 3 acts', () => {
  const samples = [0, 0.12, 0.24, 0.65, 0.95, 1.45, 1.85, 2.2, 2.35];
  let minDist = Infinity;
  let maxJaw = 0;
  let minFov = Infinity;

  for (const t of samples) {
    const js = computeJumpscareStaging(t, 2.35);
    minDist = Math.min(minDist, js.faceDistance);
    maxJaw = Math.max(maxJaw, js.jawOpenRad);
    minFov = Math.min(minFov, js.fov);
    assert.ok(js.faceDistance >= 0.4 && js.faceDistance <= 1.6, `Unsafe faceDistance=${js.faceDistance} at t=${t}`);
    assert.ok(js.edgeFlash >= 0 && js.edgeFlash <= 1);
    assert.ok(js.bloodSplatter >= 0 && js.bloodSplatter <= 1);
  }

  const start = computeJumpscareStaging(0, 2.35);
  const mid = computeJumpscareStaging(0.95, 2.35);
  const end = computeJumpscareStaging(2.25, 2.35);

  assert.ok(start.faceDistance > mid.faceDistance + 0.6, 'Act 1 should whip-lunge cleanly from >1.3m to macro portrait');
  assert.ok(mid.faceDistance > end.faceDistance + 0.1, 'Act 3 should lunge closer for lethal bite');
  assert.ok(minDist >= 0.42, `Face must never clip camera near plane (0.06m), minDist=${minDist}`);
  assert.ok(maxJaw >= 0.44 && maxJaw <= 0.56, `Clean jaw split should stay in 0.44..0.56 rad, got ${maxJaw}`);
  assert.ok(minFov <= 52, `Horror telephoto compression should tighten FOV <= 52deg, got ${minFov}`);
});

test('progressive 4-Night chapter system gently scales floors, fuses, keycards, locked doors, and Stalker threat', () => {
  assert.equal(CHAPTER_CONFIGS.length, 4);
  const n1 = getChapterConfig(1);
  const n2 = getChapterConfig(2);
  const n3 = getChapterConfig(3);
  const n4 = getChapterConfig(4);

  assert.equal(n1.maxFloor, 0);
  assert.equal(n1.requiredFuses, 2);
  assert.equal(n1.requiredKeycards, 0);
  assert.equal(n1.lockedDoorsCount, 0);
  assert.equal(n1.tutorialEnabled, true);
  assert.ok(n1.gracePeriodSec >= 15);

  assert.equal(n2.maxFloor, 2);
  assert.equal(n2.requiredFuses, 3);
  assert.equal(n2.requiredKeycards, 1);

  assert.equal(n3.maxFloor, 2);
  assert.equal(n3.requiredFuses, 4);
  assert.equal(n3.requiredKeycards, 2);
  assert.equal(n3.allowCeilingAmbush, true);

  assert.equal(n4.difficulty, 'nightmare');
  assert.equal(n4.requiredFuses, 6);
  assert.ok(n4.stalkerSpeedMult > n1.stalkerSpeedMult);

  assert.equal(getNextChapterId(1), 2);
  assert.equal(getNextChapterId(2), 3);
  assert.equal(getNextChapterId(3), 4);
  assert.equal(getNextChapterId(4), null);
});

test('Night 1 onboarding tutorial tracks live player milestones and supports dismissal', () => {
  const state = createTutorialState(true);
  const initial = getTutorialSnapshot(state);
  assert.equal(initial.enabled, true);
  assert.equal(initial.completedCount, 0);
  assert.equal(initial.currentStep?.id, 'moved');

  markTutorialEvent(state, 'moved');
  markTutorialEvent(state, 'flashlight_used');
  const mid = getTutorialSnapshot(state);
  assert.equal(mid.completedCount, 2);
  assert.equal(mid.currentStep?.id, 'map_opened');

  dismissTutorial(state);
  assert.equal(getTutorialSnapshot(state).dismissed, true);
});

test('Stalker actively hunts players camping in ventilation ducts, pounds the grate, and flushes/catches them', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const vents = getVentTiles();
  const targetVent = vents[0];
  const vPos = gridToWorld(targetVent.gx, targetVent.gz);

  const player = createInitialPlayer();
  player.floor = 0;
  player.x = vPos.x;
  player.z = vPos.z;
  player.inVent = true;
  player.isCrouching = true;
  player.noiseRadius = 5.0;

  const stalker = createInitialStalker();
  stalker.floor = 0;
  stalker.y = 0;
  // Position stalker right outside the vent opening
  const path = findGridPath(
    { floor: 0, gx: PLAYER_SPAWN_GRID.gx, gz: PLAYER_SPAWN_GRID.gz },
    { floor: 0, gx: targetVent.gx, gz: targetVent.gz },
    doors,
    true,
    false
  );
  const ventMouthTile = path[path.length - 1];
  const mouthWorld = gridToWorld(ventMouthTile.gx, ventMouthTile.gz);
  stalker.x = mouthWorld.x;
  stalker.z = mouthWorld.z;
  stalker.phase = 'hunt';
  stalker.ventFlushProgress = 0;
  stalker.ventPoundCooldown = 0;

  let pounded = false;
  let caughtInVent = false;
  const chapter2 = getChapterConfig(2);

  for (let i = 0; i < 160; i++) {
    const res = stepStalkerAI(
      stalker,
      player,
      doors,
      'normal',
      0.05,
      [],
      () => 0.5,
      { chapterConfig: chapter2, elapsedSec: 30 }
    );
    if (stalker.justPoundedVent) pounded = true;
    if (res.caughtInVent) {
      caughtInVent = true;
      break;
    }
  }

  assert.equal(pounded, true, 'Stalker must pound the vent grate when player camps inside');
  assert.equal(caughtInVent, true, 'Camping inside a vent while stalker is at the grate must result in capture');
});

test('FeedbackStore validates categories, sanitizes input, rejects short messages, and enforces rate limit', () => {
  const badCat = validateFeedbackInput({ category: 'hack', message: 'Valid text here' });
  assert.equal(badCat.ok, false);

  const tooShort = validateFeedbackInput({ category: 'bug', message: 'hi' });
  assert.equal(tooShort.ok, false);

  const good = validateFeedbackInput({
    category: 'balance',
    author: '  Иван\u0007  ',
    chapter: 2,
    message: 'Вентиляция теперь работает отлично!\n\n\n\nСпасибо!',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.author, 'Иван');
    assert.equal(good.chapter, 2);
    assert.equal(good.message, 'Вентиляция теперь работает отлично!\n\nСпасибо!');
  }

  const store = new FeedbackStore();
  for (let i = 0; i < 5; i++) {
    const res = store.submit(
      { category: 'idea', author: 'Tester', message: `Отзыв номер ${i + 1} по балансу` },
      '127.0.0.1',
      10_000 + i * 100
    );
    assert.equal(res.ok, true);
  }
  assert.equal(store.list().length, 5);

  const rateLimited = store.submit(
    { category: 'idea', author: 'Tester', message: 'Шестой отзыв слишком быстро' },
    '127.0.0.1',
    10_800
  );
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) {
    assert.equal(rateLimited.status, 429);
  }
});

test('Open archways are walkable on all 3 floors and hardened LOS blocks walls & closed doors', () => {
  const arches = getArchways();
  assert.equal(arches.length, 9, 'Expected 3 open archways per floor across 3 floors');
  const doors = createInitialDoors(() => 0.5, false);

  // Solid wall between Dispatch (8,6) and North Corridor (8,4) across wall (8,5) must block LOS
  const south = gridToWorld(8, 6);
  const north = gridToWorld(8, 4);
  assert.equal(hasLineOfSight(south.x, south.z, north.x, north.z, doors, 0), false);

  // Open archway at (6,5) must allow clear LOS between (6,6) and (6,4)
  const archSouth = gridToWorld(6, 6);
  const archNorth = gridToWorld(6, 4);
  assert.equal(hasLineOfSight(archSouth.x, archSouth.z, archNorth.x, archNorth.z, doors, 0), true);

  // Closed door at (10,5) blocks LOS; opening it restores LOS
  const doorSouth = gridToWorld(10, 6);
  const doorNorth = gridToWorld(10, 4);
  assert.equal(hasLineOfSight(doorSouth.x, doorSouth.z, doorNorth.x, doorNorth.z, doors, 0), false);
  const d105 = doors.find((d) => d.floor === 0 && d.gx === 10 && d.gz === 5)!;
  d105.isOpen = true;
  d105.openAmount = 1;
  assert.equal(hasLineOfSight(doorSouth.x, doorSouth.z, doorNorth.x, doorNorth.z, doors, 0), true);
});

test('Stealth AI never sees through walls, never X-ray senses silent vent campers, and scales range by flashlight & crouch', () => {
  const doors = createInitialDoors(() => 0.5, false);

  // 1) Ambush Stalker separated by solid wall (8,5) must NEVER pounce on player at (8,6)
  const player = createInitialPlayer();
  const pPos = gridToWorld(8, 6);
  player.floor = 0;
  player.x = pPos.x;
  player.z = pPos.z;
  player.flashlightOn = true;
  player.noiseRadius = 0;

  const stalker = createInitialStalker();
  const sPos = gridToWorld(8, 4);
  stalker.floor = 0;
  stalker.x = sPos.x;
  stalker.z = sPos.z;
  stalker.phase = 'ambush';
  stalker.ambushTimer = 10;

  stepStalkerAI(stalker, player, doors, 'normal', 0.1, [], () => 0.5);
  assert.equal(stalker.phase, 'ambush', 'Ambush stalker must not pounce through solid walls');
  assert.equal(stalker.justTriggeredAmbush, false);

  // 2) Dark crouching player at 11m in direct LOS must remain UNDETECTED, whereas lit player at 11m IS detected
  const darkPlayer = createInitialPlayer();
  const pCor = gridToWorld(3, 4);
  darkPlayer.floor = 0;
  darkPlayer.x = pCor.x;
  darkPlayer.z = pCor.z;
  darkPlayer.flashlightOn = false;
  darkPlayer.isCrouching = true;
  darkPlayer.noiseRadius = 0;

  const patrolStalker = createInitialStalker();
  const sCor = gridToWorld(6, 4); // 3 tiles = 10.8m away in same corridor
  patrolStalker.floor = 0;
  patrolStalker.x = sCor.x;
  patrolStalker.z = sCor.z;
  patrolStalker.yaw = Math.atan2(pCor.x - sCor.x, pCor.z - sCor.z);
  patrolStalker.phase = 'patrol';
  patrolStalker.targetFloor = 0;
  patrolStalker.targetPos = gridToWorld(12, 4);

  stepStalkerAI(patrolStalker, darkPlayer, doors, 'normal', 0.05, [], () => 0.5);
  assert.notEqual(
    patrolStalker.phase,
    'hunt',
    'Dark crouching player at 10.8m must not be spotted immediately'
  );

  // Turning flashlight ON at the same 10.8m distance immediately exposes the player
  darkPlayer.flashlightOn = true;
  darkPlayer.isCrouching = false;
  stepStalkerAI(patrolStalker, darkPlayer, doors, 'normal', 0.05, [], () => 0.5);
  assert.equal(patrolStalker.phase, 'hunt', 'Flashlight ON at 10.8m in direct sightline must trigger hunt');
});

test('Interactive distractions (TV/Radio) lure Stalker away and get smashed upon arrival', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const distractions = createInitialDistractions();
  const tv = distractions.find((d) => d.kind === 'tv')!;
  tv.active = true;
  tv.activeTimer = 20;
  tv.pulseCooldown = 0;

  const stalker = createInitialStalker();
  stalker.floor = tv.floor;
  stalker.x = tv.x + 12;
  stalker.z = tv.z;
  stalker.phase = 'patrol';

  // Tick emits distraction stimulus
  const r1 = stepDistractions(distractions, stalker, 0.1);
  assert.equal(r1.emittedStimuli.length, 1);
  assert.equal(r1.emittedStimuli[0].priority, 'distraction');

  // Stalker hears the TV distraction and switches to investigate it
  const player = createInitialPlayer();
  player.floor = 2; // safely on another floor
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, r1.emittedStimuli, () => 0.5);
  assert.equal(stalker.phase, 'investigate');
  assert.ok(stalker.targetPos !== null, 'Stalker should have a valid target position');
  assert.ok(
    Math.hypot(stalker.targetPos!.x - tv.x, stalker.targetPos!.z - tv.z) < 0.5,
    'Stalker target should lock onto active TV'
  );

  // When Stalker arrives right next to the TV, stepDistractions smashes & silences it
  stalker.x = tv.x + 1.1;
  stalker.z = tv.z;
  const r2 = stepDistractions(distractions, stalker, 0.1);
  assert.equal(r2.silencedDevices.some((d) => d.id === tv.id), true);
  assert.equal(tv.active, false);
  assert.equal(tv.broken, true);
});

test('5-slot inventory keeps Flashlight in slot 1, enforces mutual exclusion with eating, and loads 4 VHS tapes', () => {
  const player = createInitialPlayer();
  assert.equal(player.inventory.length, MAX_INVENTORY_SLOTS);
  assert.equal(MAX_INVENTORY_SLOTS, 5);
  assert.equal(player.inventory[0]?.kind, 'flashlight');
  assert.equal(isFlashlightEquipped(player), true);
  assert.equal(countInventoryItems(player.inventory), 1);

  // Flashlight in slot 0 cannot be dropped
  player.selectedSlot = 0;
  const flashDrop = dropSelectedInventoryItem(player);
  assert.equal(flashDrop.used, false);
  assert.equal(player.inventory[0]?.kind, 'flashlight');

  const mkItem = (id: string, kind: 'sandwich' | 'energy_drink' | 'bottle' | 'battery') => ({
    id,
    kind,
    label: id,
    shortLabel: id,
  });

  assert.equal(addInventoryItem(player.inventory, mkItem('s1', 'sandwich')).added, true);
  assert.equal(addInventoryItem(player.inventory, mkItem('e1', 'energy_drink')).added, true);
  assert.equal(addInventoryItem(player.inventory, mkItem('b1', 'bottle')).added, true);
  assert.equal(addInventoryItem(player.inventory, mkItem('bat1', 'battery')).added, true);
  assert.equal(countInventoryItems(player.inventory), 5);
  assert.equal(
    addInventoryItem(player.inventory, mkItem('s2', 'sandwich')).added,
    false,
    '6th item must be rejected when 5 slots are full'
  );

  // Switching away from slot 0 forces flashlight off
  player.flashlightOn = true;
  selectPlayerInventorySlot(player, 1);
  assert.equal(player.flashlightOn, false);

  // Use sandwich in slot 1 -> restores stamina, forces flashlight off & locks flashlight briefly
  player.stamina = 30;
  const eatRes = useSelectedInventoryItem(player);
  assert.equal(eatRes.consumed, true);
  assert.equal(eatRes.soundEvent, 'eat');
  assert.ok(player.stamina >= 75);
  assert.equal(player.flashlightOn, false);
  assert.ok((player.consumeLockTimer ?? 0) > 1.0);

  // Trying to turn flashlight back on during consume lock is rejected
  selectPlayerInventorySlot(player, 0);
  const blockedFlash = useSelectedInventoryItem(player);
  assert.equal(blockedFlash.used, false);
  assert.equal(player.flashlightOn, false);

  // Ticking survival expires consumeLockTimer so flashlight can turn on again
  stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: false,
    inVent: false,
    dt: 2.0,
    difficulty: 'normal',
  });
  assert.equal(player.consumeLockTimer, 0);
  const unlockedFlash = useSelectedInventoryItem(player);
  assert.equal(unlockedFlash.used, true);
  assert.equal(player.flashlightOn, true);

  // Use energy drink in slot 2 -> full stamina + 14s boost & turns flashlight off
  selectPlayerInventorySlot(player, 2);
  player.stamina = 40;
  const drinkRes = useSelectedInventoryItem(player);
  assert.equal(drinkRes.consumed, true);
  assert.equal(drinkRes.soundEvent, 'drink');
  assert.equal(player.stamina, 100);
  assert.equal(player.flashlightOn, false);
  assert.ok(player.energyBoostTimer >= 13);

  // Use glass bottle in slot 3 -> shatters with loud distraction noise burst
  selectPlayerInventorySlot(player, 3);
  const bottleRes = useSelectedInventoryItem(player);
  assert.equal(bottleRes.consumed, true);
  assert.equal(bottleRes.soundEvent, 'glass_break');
  assert.ok(bottleRes.noiseBurst && bottleRes.noiseBurst.priority === 'distraction');

  // Drop battery in slot 4 -> only permanent flashlight remains
  selectPlayerInventorySlot(player, 4);
  const dropRes = dropSelectedInventoryItem(player);
  assert.ok(Boolean(dropRes.droppedItem), 'Battery should be dropped cleanly');
  assert.equal(countInventoryItems(player.inventory), 1);

  // 4 VHS tapes exist with scenes & world pickups
  assert.equal(VIDEO_TAPES.length, 4);
  assert.ok(getVideoTapeById('tape_1')?.scenes.length);
  const pickupsAllFloors = createInitialWorldPickups(2);
  const tapePickups = pickupsAllFloors.filter((p) => p.kind === 'tape');
  assert.equal(tapePickups.length, 4);
});

test('Monster clothing contour math guarantees positive radial clearance and cloth strips deflect cleanly over swinging legs', () => {
  // 1. Torso strap contour stays strictly outside skin across full height & 360° azimuth
  for (let u = 0.08; u <= 0.85; u += 0.11) {
    for (let deg = 0; deg < 360; deg += 30) {
      const th = (deg * Math.PI) / 180;
      const base = sampleTorsoSurfacePoint(u, th, 0);
      const strap = sampleTorsoSurfacePoint(u, th, 0.015);
      const nLen = Math.hypot(base.nx, base.ny, base.nz);
      assert.ok(Math.abs(nLen - 1) < 1e-4, 'Outward torso normal must be unit length');
      const disp =
        (strap.x - base.x) * base.nx + (strap.y - base.y) * base.ny + (strap.z - base.z) * base.nz;
      assert.ok(disp >= 0.0149 && disp <= 0.0151, `Expected 15mm radial clearance, got ${disp}`);
    }
  }

  // 2. Forearm & neck bandage profiles match positive anatomical bounds
  assert.ok(sampleForearmRadius(0) > sampleForearmRadius(1) && sampleForearmRadius(1) >= 0.028);
  assert.ok(sampleNeckRadius(0.5) >= 0.044 && sampleNeckRadius(1) >= 0.06);

  // 3. Secondary cloth physics stays bounded and deflects front waist strip outward when thigh kicks forward
  const frontStripCfg = {
    id: 'waist_front_left',
    category: 'waist_tatter' as const,
    azimuthRad: 0.36,
    restPitchX: -0.11,
    restRollZ: 0.04,
    stiffness: 22,
    damping: 5.5,
    phaseOffset: 0.2,
    legGuard: 'left' as const,
    length: 0.55,
  };
  const restState = createInitialClothState(frontStripCfg);
  const kickState = createInitialClothState(frontStripCfg);

  for (let i = 0; i < 40; i++) {
    stepClothStripSim(frontStripCfg, restState, {
      nowSec: i * 0.025,
      dt: 0.025,
      moveSpeedRatio: 0,
      turnVelocity: 0,
      crawlBlend: 0,
      leftLegRotX: 0,
      rightLegRotX: 0,
      pelvisPitchX: 0,
    });
    stepClothStripSim(frontStripCfg, kickState, {
      nowSec: i * 0.025,
      dt: 0.025,
      moveSpeedRatio: 1.0,
      turnVelocity: 0.5,
      crawlBlend: 0,
      leftLegRotX: -0.68, // left thigh kicks forward toward front strip
      rightLegRotX: 0.35,
      pelvisPitchX: 0.14,
    });
  }

  assert.ok(Number.isFinite(kickState.pitchX) && Number.isFinite(kickState.rollZ));
  assert.ok(
    kickState.pitchX < restState.pitchX - 0.18,
    `Front waist strip must deflect outward over forward-kicking thigh (kick=${kickState.pitchX.toFixed(3)}, rest=${restState.pitchX.toFixed(3)})`
  );
});

test('AAA animation overhaul: 2-bone IK solver, smooth cross-fade blending, 7-stage stand-to-crawl, and multi-stage drop', () => {
  // 1) Analytical 2-Bone IK accurately places foot & palm targets without hyperextension
  const legIK = solveTwoBoneIK(0, -0.98, 0.24, STALKER_RIG_DIMS.femurLength, STALKER_RIG_DIMS.tibiaLength, 1);
  assert.ok(legIK.lowerBendX >= 0.06 && legIK.lowerBendX <= 2.15, `Leg knee bend out of bounds: ${legIK.lowerBendX}`);
  const solvedReach = computeLegVerticalReach(legIK.upperRotX, legIK.lowerBendX);
  assert.ok(
    Math.abs(solvedReach - (0.98 + STALKER_RIG_DIMS.ankleToSoleY)) < 0.08,
    `Solved leg reach (${solvedReach.toFixed(3)}) should match target height`
  );

  const armIK = solveTwoBoneIK(0.02, -0.78, 0.26, STALKER_RIG_DIMS.humerusLength, STALKER_RIG_DIMS.forearmLength, -1);
  assert.ok(armIK.lowerBendX <= -0.08 && armIK.lowerBendX >= -2.18, `Arm elbow bend out of bounds: ${armIK.lowerBendX}`);

  // 2) 7-Stage Stand-to-Crawl dips head/torso first and plants left arm BEFORE right arm
  const midStagePose = computeStalkerRigPose({
    stance: 'crawl_floor',
    phase: 'hunt',
    crawlBlend: 0.48,
    crawlTransitionT: 0.48,
    cycle: 0,
    nowSec: 2.0,
    emInterference: 0.2,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.1,
  });
  const spinalPitch = midStagePose.pelvisRot.x + midStagePose.torsoRot.x;
  assert.ok(
    spinalPitch > 0.8,
    `Torso+pelvis must bow forward in stand-to-crawl stage (got ${spinalPitch.toFixed(3)})`
  );
  assert.ok(
    midStagePose.leftArmRot.x < midStagePose.rightArmRot.x - 0.14,
    `Left hand must reach forward to contact floor before right hand (L=${midStagePose.leftArmRot.x.toFixed(3)}, R=${midStagePose.rightArmRot.x.toFixed(3)})`
  );

  // 3) Stateful Animation Blender prevents sudden single-frame joint snaps across state switches
  const ctrl = createStalkerAnimState();
  const baseInput = {
    stance: 'bipedal' as const,
    phase: 'patrol' as const,
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1,
    emInterference: 0,
    hunting: false,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
  };
  const pIdle = stepStalkerAnimFrame(ctrl, baseInput, 0.016);
  const pNext = stepStalkerAnimFrame(
    ctrl,
    { ...baseInput, stance: 'crawl_ceiling', phase: 'ceiling_watch', crawlBlend: 1, moveSpeedRatio: 0.85 },
    0.016
  );
  const maxJumpFirstFrame = Math.max(
    Math.abs(pNext.torsoRot.x - pIdle.torsoRot.x),
    Math.abs(pNext.leftLegRot.x - pIdle.leftLegRot.x),
    Math.abs(pNext.rightArmRot.x - pIdle.rightArmRot.x)
  );
  assert.ok(
    maxJumpFirstFrame < 0.08,
    `Expected smooth cross-fade on state switch (first-frame delta=${maxJumpFirstFrame.toFixed(3)})`
  );

  // 4) Multi-stage ceiling/wall drop sequence steps smoothly through prepare -> release -> fall -> land -> hold -> recover -> none
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  player.floor = 0;
  const pWorld = gridToWorld(8, 7);
  player.x = pWorld.x;
  player.z = pWorld.z;
  const stalker = createInitialStalker();
  stalker.floor = 0;
  stalker.x = pWorld.x + 2.5;
  stalker.z = pWorld.z;
  stalker.stance = 'crawl_ceiling';
  stalker.phase = 'ceiling_watch';
  stalker.climbProgress = 1.0;
  stalker.climbDropFast = true;

  const observedStages = new Set<string>();
  for (let i = 0; i < 60; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5);
    if (stalker.dropStage && stalker.dropStage !== 'none') {
      observedStages.add(stalker.dropStage);
    }
  }
  for (const st of ['prepare', 'release', 'fall', 'land', 'hold', 'recover']) {
    assert.ok(observedStages.has(st), `Expected dropStage '${st}' to execute smoothly`);
  }
  assert.equal(stalker.dropStage, 'none', 'Drop sequence should complete cleanly back to none');

  // 5) Distinct Crawl-to-Stand rising choreography differs meaningfully from Stand-to-Crawl & keeps joints strictly bounded
  const descMid = computeStalkerRigPose({
    stance: 'crawl_floor',
    phase: 'hunt',
    crawlBlend: 0.45,
    cycle: 0,
    nowSec: 3.0,
    emInterference: 0.1,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.05,
  });
  const riseMid = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'hunt',
    crawlBlend: 0.45,
    cycle: 0,
    nowSec: 3.0,
    emInterference: 0.1,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.05,
  });
  assert.ok(
    Math.abs(riseMid.leftArmRot.x - descMid.leftArmRot.x) > 0.12 ||
      Math.abs(riseMid.torsoRot.x - descMid.torsoRot.x) > 0.08,
    'Crawl-to-Stand must use distinct push-off rising choreography instead of simply reversing Stand-to-Crawl'
  );
  assert.ok(riseMid.leftShinRotX >= 0.06 && riseMid.leftShinRotX <= 2.15);
  assert.ok(riseMid.leftForeArmRotX <= -0.08 && riseMid.leftForeArmRotX >= -2.18);

  // 6) Wall climbing & ceiling crawling exhibit active 4-beat claw clench/splay modulation and bounded joints
  let minWallFinger = Infinity;
  let maxWallFinger = -Infinity;
  for (let i = 0; i < 16; i++) {
    const pWall = computeStalkerRigPose({
      stance: 'crawl_wall_left',
      phase: 'hunt',
      crawlBlend: 1,
      cycle: (i / 16) * Math.PI * 2,
      nowSec: i * 0.1,
      emInterference: 0.3,
      hunting: true,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.9,
    });
    minWallFinger = Math.min(minWallFinger, pWall.leftFingerCurl);
    maxWallFinger = Math.max(maxWallFinger, pWall.leftFingerCurl);
    assert.ok(pWall.leftShinRotX >= 0.06 && pWall.leftShinRotX <= 2.15);
    assert.ok(pWall.rightForeArmRotX <= -0.08 && pWall.rightForeArmRotX >= -2.18);
  }
  assert.ok(
    maxWallFinger - minWallFinger > 0.45,
    `Wall climb claws should clearly alternate between wide reach and tight concrete grip (span=${(maxWallFinger - minWallFinger).toFixed(3)})`
  );
});

test('FNAF campaign progression and animated 3D bottle drop/throw physics work deterministically', () => {
  // 1) Brand-new save has no Continue option and starts unlocked at Night 1
  assert.equal(getContinueChapter({ completedChapters: [] }), null);
  assert.equal(getMaxUnlockedChapter({ completedChapters: [] }), 1);

  // 2) Active save resumes saved Night; completing Night 1 unlocks & continues at Night 2
  assert.equal(
    getContinueChapter({ hasActiveSave: true, activeChapter: 3, completedChapters: [1, 2] }),
    3
  );
  assert.equal(
    getContinueChapter({ hasActiveSave: false, completedChapters: [1] }),
    2
  );
  assert.equal(
    getMaxUnlockedChapter({ completedChapters: [1, 2, 3, 4] }),
    4
  );

  // 3) Bottle drop ('G') and throw ('Q') descend under gravity, spin, and shatter cleanly at floor rest height
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const spawnPos = gridToWorld(8, 7);
  player.x = spawnPos.x;
  player.y = 0;
  player.z = spawnPos.z;
  player.floor = 0;
  player.yaw = 0;
  player.pitch = 0.08;

  const dropped = createLaunchedBottle(player, 'drop', 0, 'test_drop');
  const startDropY = dropped.y;
  let dropHit = null;
  for (let i = 0; i < 120; i++) {
    const res = stepLaunchedBottle(dropped, doors, 0.025);
    if (res.justShattered) {
      dropHit = res;
      break;
    }
  }
  assert.ok(dropHit, 'Dropped bottle should shatter on floor impact');
  assert.ok(dropHit!.impactY <= BOTTLE_REST_RADIUS + 0.001);
  assert.ok(startDropY > dropHit!.impactY + 0.5);
  assert.ok(dropped.rotX > 1.0, 'Dropped bottle should visibly tumble while falling');

  const thrown = createLaunchedBottle(player, 'throw', 0, 'test_throw');
  let throwHit = null;
  for (let i = 0; i < 160; i++) {
    const res = stepLaunchedBottle(thrown, doors, 0.025);
    if (res.justShattered) {
      throwHit = res;
      break;
    }
  }
  assert.ok(throwHit, 'Thrown bottle should arc and shatter on floor or wall impact');
  assert.ok(
    Math.hypot(throwHit!.impactX - player.x, throwHit!.impactZ - player.z) > 1.2,
    'Thrown bottle should travel away from player before breaking'
  );
});

test('Main Menu Stalker choreography walks on floor, climbs East wall, crawls ceiling, drops, and loops seamlessly', () => {
  assert.equal(TITLE_LOOP_DURATION_SEC, 24.0);

  const observedActs = new Set<string>();
  const observedDropStages = new Set<string>();
  let walkMinX = Infinity;
  let walkMaxX = -Infinity;
  let sawWallClimb = false;
  let sawCeilingCrawl = false;

  const steps = 480; // 0.05s step across full 24s loop
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * TITLE_LOOP_DURATION_SEC;
    const f = evaluateTitleStalkerChoreography(t);

    assert.ok(Number.isFinite(f.x) && Number.isFinite(f.z) && Number.isFinite(f.yaw), `Non-finite pose at t=${t}`);
    assert.ok(Number.isFinite(f.climbProgress) && f.climbProgress >= 0 && f.climbProgress <= 1);
    assert.ok(Number.isFinite(f.cameraLookY) && f.cameraLookY >= 0.8 && f.cameraLookY <= 2.6);
    assert.ok(f.x < 10.5 * TILE_SIZE, `Stalker must stay strictly inside East Dispatch wall (x=${f.x})`);

    observedActs.add(f.act);
    if (f.dropStage !== 'none') observedDropStages.add(f.dropStage);

    if (f.act === 'floor_walk_in') {
      assert.equal(f.stance, 'bipedal');
      walkMinX = Math.min(walkMinX, f.x);
      walkMaxX = Math.max(walkMaxX, f.x);
    }
    if (f.act === 'wall_climb_up' && f.climbProgress > 0.45 && f.climbProgress < 0.78) {
      assert.equal(f.stance, 'crawl_wall_right');
      assert.deepEqual(f.climbWallNormal, { x: -1, z: 0 });
      sawWallClimb = true;
    }
    if (f.act === 'ceiling_crawl') {
      assert.equal(f.stance, 'crawl_ceiling');
      assert.equal(f.climbProgress, 1.0);
      sawCeilingCrawl = true;
    }
  }

  for (const act of [
    'floor_walk_in',
    'wall_approach',
    'wall_climb_up',
    'ceiling_crawl',
    'ceiling_watch',
    'ceiling_drop',
    'floor_recover_walk',
  ]) {
    assert.ok(observedActs.has(act), `Expected Title Screen choreography to visit act '${act}'`);
  }
  for (const st of ['prepare', 'release', 'fall', 'land', 'hold', 'recover']) {
    assert.ok(observedDropStages.has(st), `Expected Title Screen ceiling drop stage '${st}'`);
  }

  assert.ok(walkMaxX - walkMinX > 2.5, `Expected clear floor walking traversal (>2.5m), got ${walkMaxX - walkMinX}`);
  assert.equal(sawWallClimb, true, 'Must climb vertically along East concrete wall');
  assert.equal(sawCeilingCrawl, true, 'Must crawl upside-down across bunker ceiling');

  // Seamless loop continuity across t=0 / t=TITLE_LOOP_DURATION_SEC and negative wrap
  const fStart = evaluateTitleStalkerChoreography(0);
  const fEnd = evaluateTitleStalkerChoreography(TITLE_LOOP_DURATION_SEC - 0.001);
  const fWrap = evaluateTitleStalkerChoreography(TITLE_LOOP_DURATION_SEC);
  const fNeg = evaluateTitleStalkerChoreography(-0.001);
  assert.ok(Math.hypot(fStart.x - fEnd.x, fStart.z - fEnd.z) < 0.05, 'Loop start & end positions should match');
  assert.equal(fStart.x, fWrap.x);
  assert.equal(fStart.z, fWrap.z);
  assert.ok(Number.isFinite(fNeg.x) && Math.hypot(fNeg.x - fEnd.x, fNeg.z - fEnd.z) < 0.01);
});

test('Corridor hallucinations resist flashlight beams, vanish only at point-blank, have >=50s cooldown, chase volume scales by distance, and ambush peeks around corners', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const corStart = gridToWorld(3, 4);
  player.floor = 0;
  player.x = corStart.x;
  player.z = corStart.z;
  player.yaw = -Math.PI * 0.5; // looking East down North Corridor
  player.flashlightOn = false;

  const stalker = createInitialStalker();
  stalker.floor = 2; // far away on upper floor

  assert.ok(HALLUCINATION_MIN_SPAWN_SEC >= 50);

  // 1) Hallucination spawns silently in corridor ahead of player
  const h = createInitialHallucinationState(() => 0.5);
  h.spawnTimer = 0.02;
  const spawnRes = stepHallucination(h, player, stalker, doors, 0.05, () => 0.5);
  assert.equal(spawnRes.justSpawned, true);
  assert.equal(spawnRes.justVanished, false);
  assert.equal(h.active, true);

  // Aiming active flashlight beam directly at the silhouette does NOT vanish it
  player.flashlightOn = true;
  player.battery = 80;
  player.yaw = Math.atan2(-(h.x - player.x), -(h.z - player.z));
  const beamStay = stepHallucination(h, player, stalker, doors, 0.05, () => 0.5);
  assert.equal(beamStay.justVanished, false);
  assert.equal(h.active, true);

  // Walking to point-blank distance DOES vanish the silhouette cleanly
  const nearWorld = gridToWorld(6, 4);
  h.x = nearWorld.x;
  h.z = nearWorld.z;
  h.lifeTimer = 8;
  player.flashlightOn = false;
  player.x = nearWorld.x + HALLUCINATION_VANISH_DISTANCE * 0.5;
  player.z = nearWorld.z;
  const closeVanish = stepHallucination(h, player, stalker, doors, 0.05, () => 0.5);
  assert.equal(closeVanish.justVanished, true);
  assert.equal(h.active, false);
  assert.ok(h.spawnTimer >= HALLUCINATION_MIN_SPAWN_SEC);

  // 2) Distance-based chase volume is strictly stronger closer and silent far away
  const g2 = computeChaseAudioGain(2);
  const g10 = computeChaseAudioGain(10);
  const g20 = computeChaseAudioGain(20);
  const g32 = computeChaseAudioGain(32);
  assert.ok(g2 > g10 && g10 > g20 && g20 > g32);
  assert.equal(g32, 0);

  // 3) Ambush corner peeking computes bounded peekLean and tilts torso/head out toward corridor
  const pLeft = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'ambush',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1.5,
    emInterference: 0.2,
    hunting: false,
    isAmbush: true,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
    peekLean: 1,
  });
  const pRight = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'ambush',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1.5,
    emInterference: 0.2,
    hunting: false,
    isAmbush: true,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
    peekLean: -1,
  });
  assert.ok(Math.abs(pLeft.torsoRot.z - pRight.torsoRot.z) > 0.2);
  assert.ok(Math.abs(pLeft.headRot.y - pRight.headRot.y) > 0.15);
});

test('Stalker feet, clawed toes, knees, and hands/claws NEVER penetrate below floor y = 0 across grounded animations, drops & blends', () => {
  const ctrl = createStalkerAnimState();
  const scenarios = [
    { label: 'idle', stance: 'bipedal' as const, phase: 'patrol' as const, crawlBlend: 0, hunting: false, isAmbush: false, moveSpeedRatio: 0, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'limp_walk', stance: 'bipedal' as const, phase: 'patrol' as const, crawlBlend: 0, hunting: false, isAmbush: false, moveSpeedRatio: 0.65, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'limp_hunt', stance: 'bipedal' as const, phase: 'hunt' as const, crawlBlend: 0, hunting: true, isAmbush: false, moveSpeedRatio: 1.0, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'stumble', stance: 'bipedal' as const, phase: 'hunt' as const, crawlBlend: 0, hunting: true, isAmbush: false, moveSpeedRatio: 0.85, stumbleWeight: 0.9, peekLean: 0, dropStage: 'none' as const },
    { label: 'ambush_left', stance: 'bipedal' as const, phase: 'ambush' as const, crawlBlend: 0.22, hunting: false, isAmbush: true, moveSpeedRatio: 0, stumbleWeight: 0, peekLean: -1, dropStage: 'none' as const },
    { label: 'ambush_right', stance: 'bipedal' as const, phase: 'ambush' as const, crawlBlend: 0.22, hunting: false, isAmbush: true, moveSpeedRatio: 0, stumbleWeight: 0, peekLean: 1, dropStage: 'none' as const },
    { label: 'to_crawl_mid', stance: 'crawl_floor' as const, phase: 'hunt' as const, crawlBlend: 0.5, hunting: true, isAmbush: false, moveSpeedRatio: 0.5, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'crawl_floor', stance: 'crawl_floor' as const, phase: 'hunt' as const, crawlBlend: 1, hunting: true, isAmbush: false, moveSpeedRatio: 1.0, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'to_stand_mid', stance: 'bipedal' as const, phase: 'patrol' as const, crawlBlend: 0.45, hunting: false, isAmbush: false, moveSpeedRatio: 0.3, stumbleWeight: 0, peekLean: 0, dropStage: 'none' as const },
    { label: 'drop_land', stance: 'crawl_floor' as const, phase: 'hunt' as const, crawlBlend: 1, hunting: true, isAmbush: false, moveSpeedRatio: 0, stumbleWeight: 0, peekLean: 0, dropStage: 'land' as const },
    { label: 'drop_hold', stance: 'crawl_floor' as const, phase: 'hunt' as const, crawlBlend: 1, hunting: true, isAmbush: false, moveSpeedRatio: 0, stumbleWeight: 0, peekLean: 0, dropStage: 'hold' as const },
    { label: 'drop_recover', stance: 'bipedal' as const, phase: 'hunt' as const, crawlBlend: 0.35, hunting: true, isAmbush: false, moveSpeedRatio: 0.4, stumbleWeight: 0, peekLean: 0, dropStage: 'recover' as const },
  ];

  for (const sc of scenarios) {
    for (let i = 0; i < 24; i++) {
      const cycle = (i / 24) * Math.PI * 2;
      const input = {
        stance: sc.stance,
        phase: sc.phase,
        crawlBlend: sc.crawlBlend,
        cycle,
        nowSec: i * 0.14,
        emInterference: 0.25,
        hunting: sc.hunting,
        isAmbush: sc.isAmbush,
        isCeilingWatch: false,
        turnVelocity: i % 2 === 0 ? 1.8 : -1.8,
        moveSpeedRatio: sc.moveSpeedRatio,
        stumbleWeight: sc.stumbleWeight,
        peekLean: sc.peekLean,
        dropStage: sc.dropStage,
        dropStageT: i / 23,
      };
      const directPose = computeStalkerRigPose(input);
      const directMinY = computeStalkerFeetMinY(directPose);
      assert.ok(
        directMinY >= 0,
        `${sc.label} direct pose penetrated floor at i=${i}: minY=${directMinY.toFixed(4)}`
      );

      const directHandsMinY = computeStalkerHandsMinY(directPose);
      assert.ok(
        directHandsMinY >= 0,
        `${sc.label} direct pose hands penetrated floor at i=${i}: handsMinY=${directHandsMinY.toFixed(4)}`
      );

      const blendedPose = stepStalkerAnimFrame(ctrl, input, 0.016);
      const blendedMinY = computeStalkerFeetMinY(blendedPose);
      assert.ok(
        blendedMinY >= 0,
        `${sc.label} blended pose penetrated floor at i=${i}: minY=${blendedMinY.toFixed(4)}`
      );

      const blendedHandsMinY = computeStalkerHandsMinY(blendedPose);
      assert.ok(
        blendedHandsMinY >= 0,
        `${sc.label} blended pose hands penetrated floor at i=${i}: handsMinY=${blendedHandsMinY.toFixed(4)}`
      );
    }
  }
});

test('Stalker bipedal walk gait is C1-smooth across cycle wrap and keeps grounded support', () => {
  let prevPose = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'patrol',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1.0,
    emInterference: 0,
    hunting: false,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.68,
  });

  const stepCount = 120;
  for (let i = 1; i <= stepCount; i++) {
    const cycle = (i / 60) * Math.PI * 2;
    const pose = computeStalkerRigPose({
      stance: 'bipedal',
      phase: 'patrol',
      crawlBlend: 0,
      cycle,
      nowSec: 1.0 + i * 0.025,
      emInterference: 0,
      hunting: false,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.68,
    });
    assert.ok(
      Math.abs(pose.pelvisY - prevPose.pelvisY) < 0.035,
      `Discontinuity in pelvisY at i=${i}: prev=${prevPose.pelvisY.toFixed(4)}, next=${pose.pelvisY.toFixed(4)}`
    );
    assert.ok(
      Math.abs(pose.leftLegRot.x - prevPose.leftLegRot.x) < 0.14,
      `Discontinuity in leftLegRot.x at i=${i}: prev=${prevPose.leftLegRot.x.toFixed(4)}, next=${pose.leftLegRot.x.toFixed(4)}`
    );
    assert.ok(
      Math.abs(pose.rightLegRot.x - prevPose.rightLegRot.x) < 0.14,
      `Discontinuity in rightLegRot.x at i=${i}: prev=${prevPose.rightLegRot.x.toFixed(4)}, next=${pose.rightLegRot.x.toFixed(4)}`
    );
    assert.ok(computeStalkerFeetMinY(pose) <= 0.05, `Walk floated off floor at i=${i}`);
    prevPose = pose;
  }
});

test('Stairwell side railings block sideways clipping and getGroundSupportElevation prevents upward floor snapping', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const stair = STAIRWELLS[0];
  const center = gridToWorld(stair.gx, stair.rampStartGz);
  const midZ = (gridToWorld(stair.gx, stair.rampStartGz).z + gridToWorld(stair.gx, stair.rampEndGz).z) * 0.5;

  // Rail boxes exist along the stairwell flight and block sideways movement through the railings
  const rails = getStairwellRailBoxes(stair.bottomFloor);
  assert.ok(rails.length >= 2);

  const halfTile = TILE_SIZE * 0.5;

  // On lower floor next to ramp, ground support never teleports player up onto upper floor
  const lowerElev = getGroundSupportElevation(center.x, midZ, getFloorBaseY(stair.bottomFloor), stair.bottomFloor);
  assert.ok(lowerElev.y < getFloorBaseY(stair.topFloor) - 0.5);

  // Above stairwell ramp on upper floor, ground support drops smoothly down to ramp height (for gravity fall)
  const upperStartY = getFloorBaseY(stair.topFloor);
  const dropSupport = getGroundSupportElevation(center.x, midZ, upperStartY, stair.topFloor);
  assert.ok(
    dropSupport.y < upperStartY - 1.0,
    `Expected fall support below upper floor y=${upperStartY}, got y=${dropSupport.y}`
  );
});

test('Night 1 enforces ~15s monster dormancy, vent crawl blends smoothly in ~2s, notes stay concise, and default peek controls resolve cleanly', () => {
  const ch1 = getChapterConfig(1);
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const stalker = createInitialStalker();

  const initX = stalker.x;
  const initZ = stalker.z;
  for (let i = 0; i < 10; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.5, [], () => 0.5, {
      chapterConfig: ch1,
      elapsedSec: 5.0 + i * 0.5,
    });
  }
  assert.equal(stalker.x, initX);
  assert.equal(stalker.z, initZ);
  assert.equal(stalker.phase, 'patrol');

  // After 15s elapsed on Night 1, stalker resumes active movement
  for (let i = 0; i < 12; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.25, [], () => 0.5, {
      chapterConfig: ch1,
      elapsedSec: 16.0 + i * 0.25,
    });
  }
  assert.ok(Math.hypot(stalker.x - initX, stalker.z - initZ) > 0.2);

  // Routing with allowVents=true enters vent tiles while default bipedal path avoids them
  const vents = getVentTiles();
  assert.ok(vents.length > 0);
  const vTile = vents[0];
  const withVents = findGridPath(
    { ...PLAYER_SPAWN_GRID, floor: 0 },
    { ...vTile, floor: 0 },
    doors,
    true,
    true
  );
  const withoutVents = findGridPath(
    { ...PLAYER_SPAWN_GRID, floor: 0 },
    { ...vTile, floor: 0 },
    doors,
    true,
    false
  );
  assert.ok(withVents.some((n) => getTileKind(n.gx, n.gz) === 'vent'));
  assert.equal(withoutVents.some((n) => getTileKind(n.gx, n.gz) === 'vent'), false);

  // Field notes are concise (<= 3 lines) and still preserve safe PIN when safe is present
  const safe = createInitialCodeSafe([], []);
  const notes = createInitialNotes(safe);
  assert.ok(notes.length >= 4);
  for (const n of notes) {
    assert.ok(n.body.length >= 2 && n.body.length <= 3, `Note ${n.id} had ${n.body.length} lines`);
  }
  assert.ok(notes.some((n) => n.body.some((line) => line.includes(safe.code))));

  assert.equal(DEFAULT_CONTROL_BINDINGS.peekLeftKey, 'KeyZ');
  assert.equal(DEFAULT_CONTROL_BINDINGS.peekRightKey, 'KeyX');
  assert.equal(formatKeyCodeLabel('KeyZ'), 'Z');
  assert.equal(formatKeyCodeLabel('KeyX'), 'X');
});

test('stairwell overhaul prevents under-stair teleporting and lets Stalker climb/descend cleanly without getting stuck', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const st = STAIRWELLS[0]; // bottomFloor=0, topFloor=1, gx=2, bottomGz=7, rampStartGz=6, rampEndGz=5, topGz=4
  const stairX = st.gx * TILE_SIZE;
  const underMidZ = st.rampEndGz * TILE_SIZE;

  // Standing under the north half of the stairs on bottomFloor must keep Y=0 and NEVER teleport up
  const underSupport = getGroundSupportElevation(stairX, underMidZ, 0, st.bottomFloor);
  assert.equal(underSupport.floor, st.bottomFloor);
  assert.equal(underSupport.y, getFloorBaseY(st.bottomFloor));
  assert.equal(underSupport.onStairs, false);

  // Under-stair steel bulkhead blocks walking underneath from topGz (gz=4) on bottomFloor
  const topApproach = gridToWorld(st.gx, st.topGz);
  let underX = topApproach.x;
  let underZ = topApproach.z;
  for (let i = 0; i < 40; i++) {
    const res = resolveCircleWallCollision(
      underX,
      underZ + 0.12,
      PLAYER_RADIUS,
      doors,
      false,
      st.bottomFloor,
      false,
      { entityY: 0 }
    );
    underX = res.x;
    underZ = res.z;
  }
  const blockerMinZ = (st.rampEndGz - 0.5) * TILE_SIZE - 0.06;
  assert.ok(
    underZ <= blockerMinZ - PLAYER_RADIUS + 0.02,
    `Expected under-stair bulkhead to stop ground-level entry, got z=${underZ}`
  );
  assert.ok(getUnderStairBlockerBoxes(st.bottomFloor, 0).length >= 2);
  assert.equal(getUnderStairBlockerBoxes(st.bottomFloor, 1.5).length, 0);

  // Simulate player climbing continuously from bottomGz (7) up to topGz (4) using entityY
  let py = 0;
  let px = stairX;
  let pz = st.bottomGz * TILE_SIZE;
  let pfloor = st.bottomFloor;
  for (let i = 0; i < 90; i++) {
    const res = resolveCircleWallCollision(px, pz - 0.12, PLAYER_RADIUS, doors, false, pfloor, false, {
      entityY: py,
    });
    px = res.x;
    pz = res.z;
    const sup = getGroundSupportElevation(px, pz, py, pfloor);
    py = sup.y;
    pfloor = sup.floor;
  }
  assert.equal(pfloor, st.topFloor, 'Player walking up stairs should smoothly reach topFloor');
  assert.ok(Math.abs(py - getFloorBaseY(st.topFloor)) < 0.05);

  // BFS stairwell edges never cross sideways through rails or under-stair cavity
  const pathUp = findGridPath(
    { floor: st.bottomFloor, gx: st.gx, gz: st.bottomGz },
    { floor: st.topFloor, gx: st.gx, gz: st.topGz },
    doors,
    true,
    false
  );
  assert.ok(pathUp.length >= 4);
  assert.equal(pathUp[0].floor, st.bottomFloor);
  assert.equal(pathUp[pathUp.length - 1].floor, st.topFloor);

  // Stalker actually walks up stairs from Floor 0 -> Floor 1 without snagging on rails/bulkhead
  const player = createInitialPlayer();
  const topTarget = gridToWorld(st.gx, st.topGz);
  player.floor = st.topFloor;
  player.y = getFloorBaseY(st.topFloor);
  player.x = topTarget.x;
  player.z = topTarget.z;
  player.flashlightOn = true;

  const stalker = createInitialStalker();
  stalker.floor = st.bottomFloor;
  stalker.y = getFloorBaseY(st.bottomFloor);
  stalker.x = stairX;
  stalker.z = st.bottomGz * TILE_SIZE;
  stalker.phase = 'investigate';
  stalker.targetPos = { x: topTarget.x, z: topTarget.z };
  stalker.targetFloor = st.topFloor;
  stalker.stateTimer = 20;
  stalker.path = findGridPath(
    { floor: st.bottomFloor, gx: st.gx, gz: st.bottomGz },
    { floor: st.topFloor, gx: st.gx, gz: st.topGz },
    doors,
    true,
    false
  );
  stalker.pathIndex = stalker.path.length > 1 ? 1 : 0;

  for (let i = 0; i < 180; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5);
    if (stalker.floor === st.topFloor && stalker.y >= getFloorBaseY(st.topFloor) - 0.1) break;
  }
  assert.equal(stalker.floor, st.topFloor, 'Stalker should ascend stairwell cleanly to upper floor');
});

test('Stalker speeds exceed normal player walking speed so sprint or stealth is required to survive', () => {
  const playerNormal = getSurvivalTuning('normal');
  const playerNightmare = getSurvivalTuning('nightmare');
  const stalkerNormal = getStalkerConfig('normal', 0, false);
  const stalkerNightmare = getStalkerConfig('nightmare', 0, false);

  assert.ok(
    stalkerNormal.huntSpeed > playerNormal.walkSpeed + 1.0,
    `Normal hunt (${stalkerNormal.huntSpeed}) must outpace walk (${playerNormal.walkSpeed})`
  );
  assert.ok(
    stalkerNormal.investigateSpeed > playerNormal.walkSpeed,
    `Normal investigate (${stalkerNormal.investigateSpeed}) must outpace walk (${playerNormal.walkSpeed})`
  );
  assert.ok(
    stalkerNightmare.huntSpeed > playerNightmare.sprintSpeed,
    `Nightmare hunt (${stalkerNightmare.huntSpeed}) should pressure sprinting (${playerNightmare.sprintSpeed})`
  );
  const night1 = getChapterConfig(1);
  assert.ok(
    stalkerNormal.huntSpeed * night1.stalkerSpeedMult > playerNormal.walkSpeed,
    'Even Night 1 hunt speed must outpace normal walking'
  );
});

test('furniture and dynamic props provide solid 2D collisions while leaving locker exit clear', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const fuses = createInitialFuses('normal', () => 0.4);
  const crates = createInitialCrates(fuses, 'normal', () => 0.4);
  const safe = createInitialCodeSafe(fuses, crates, () => 0.4, 1);
  const lockers = createInitialLockers();
  const staticBoxes = getStaticPropHitboxes(0);
  assert.ok(staticBoxes.length >= 10, 'Floor 0 should expose static furniture hitboxes');

  // Breaker panel plinth blocks walking straight through it
  const hitBreaker = resolveCircleWallCollision(
    BREAKER_PANEL_POS.x,
    BREAKER_PANEL_POS.z + 0.25,
    PLAYER_RADIUS,
    doors,
    false,
    0,
    false,
    { crates, fuses, codeSafe: safe, lockers, entityY: 0 }
  );
  assert.ok(hitBreaker.z > BREAKER_PANEL_POS.z + 0.35, 'Breaker plinth should push player forward');

  // Archive safe on Floor 1 blocks walking into safe body
  const hitSafe = resolveCircleWallCollision(
    safe.x,
    safe.z,
    PLAYER_RADIUS,
    doors,
    false,
    safe.floor,
    false,
    { crates, fuses, codeSafe: safe, lockers, entityY: getFloorBaseY(safe.floor) }
  );
  assert.ok(Math.hypot(hitSafe.x - safe.x, hitSafe.z - safe.z) >= 0.3, 'Safe body should push player out');

  // Supply crate blocks walking straight through crate center
  const crate0 = crates.find((c) => c.floor === 0)!;
  const hitCrate = resolveCircleWallCollision(
    crate0.x,
    crate0.z,
    PLAYER_RADIUS,
    doors,
    false,
    0,
    false,
    { crates, fuses, codeSafe: safe, lockers, entityY: 0 }
  );
  assert.ok(Math.hypot(hitCrate.x - crate0.x, hitCrate.z - crate0.z) >= 0.35, 'Crate should block player');

  // Dynamic obstacle context keeps locker exit walkable when exiting
  const locker0 = lockers.find((l) => l.floor === 0)!;
  const worldBoxes = buildWorldObstacleBoxes(0, { crates, fuses, lockers });
  assert.ok(worldBoxes.length > staticBoxes.length);
  const exitClear = resolveCircleWallCollision(
    locker0.exitX,
    locker0.exitZ,
    PLAYER_RADIUS,
    doors,
    false,
    0,
    false,
    { crates, fuses, lockers, ignoreLockerId: locker0.id, entityY: 0 }
  );
  assert.ok(Math.hypot(exitClear.x - locker0.exitX, exitClear.z - locker0.exitZ) < 0.25);
});

test('doors always swing away from whichever side the player or Stalker opens them', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const nsDoor = doors.find((d) => d.floor === 0 && d.axis === 'ns')!;
  const ewDoor = doors.find((d) => d.floor === 0 && d.axis === 'ew')!;
  const nsPos = gridToWorld(nsDoor.gx, nsDoor.gz);
  const ewPos = gridToWorld(ewDoor.gx, ewDoor.gz);

  // Opening NS door from +Z side swings leaf into -Z
  const dirFromSouth = computeDoorOpenDir(nsDoor, nsPos.x, nsPos.z + 1.5);
  assert.equal(dirFromSouth, 1);
  nsDoor.openDir = dirFromSouth;
  nsDoor.openAmount = 1;
  const leafSouth = getDoorHitboxes(nsDoor)[2];
  assert.ok(leafSouth.cz < nsPos.z - 0.5, `Expected leaf in -Z away from +Z opener, got ${leafSouth.cz}`);

  // Opening NS door from -Z side swings leaf into +Z
  const dirFromNorth = computeDoorOpenDir(nsDoor, nsPos.x, nsPos.z - 1.5);
  assert.equal(dirFromNorth, -1);
  nsDoor.openDir = dirFromNorth;
  const leafNorth = getDoorHitboxes(nsDoor)[2];
  assert.ok(leafNorth.cz > nsPos.z + 0.5, `Expected leaf in +Z away from -Z opener, got ${leafNorth.cz}`);

  // Opening EW door from +X swings leaf into -X, and from -X swings leaf into +X
  assert.equal(computeDoorOpenDir(ewDoor, ewPos.x + 1.5, ewPos.z), 1);
  ewDoor.openDir = 1;
  ewDoor.openAmount = 1;
  assert.ok(getDoorHitboxes(ewDoor)[2].cx < ewPos.x - 0.5);

  ewDoor.openDir = computeDoorOpenDir(ewDoor, ewPos.x - 1.5, ewPos.z);
  assert.equal(ewDoor.openDir, -1);
  assert.ok(getDoorHitboxes(ewDoor)[2].cx > ewPos.x + 0.5);

  // applyInteraction sets door.openDir away from player automatically
  const player = createInitialPlayer();
  const stalker = createInitialStalker();
  nsDoor.isOpen = false;
  nsDoor.openAmount = 0;
  player.x = nsPos.x;
  player.z = nsPos.z - 1.4;
  applyInteraction({ kind: 'door', id: nsDoor.id, prompt: 'Door' }, player, stalker, [], [], doors, []);
  assert.equal(nsDoor.isOpen, true);
  assert.equal(nsDoor.openDir, -1);
});

test('flashlight [R] recharge strictly requires and consumes a real battery (no free dynamo charging)', () => {
  const player = createInitialPlayer();
  player.battery = 40;

  // Holding R via survival step grants zero free charge
  const crankStep = stepPlayerSurvival(player, {
    moving: false,
    wantsSprint: false,
    wantsCrouch: false,
    wantsCrank: true,
    dt: 2.0,
    difficulty: 'normal',
  });
  assert.equal(crankStep.crankTick, false);
  assert.equal(player.isCranking, false);
  assert.ok(player.battery <= 40, 'Holding R without a battery must never charge the flashlight');

  // With 0 batteries, [R] rejects recharge
  const emptyRes = tryRechargeFlashlightWithBattery(player);
  assert.equal(emptyRes.recharged, false);
  assert.equal(emptyRes.soundEvent, 'locked');

  // With a battery in inventory, [R] consumes it and recharges +45%
  addInventoryItem(player.inventory, {
    id: 'bat_test_1',
    kind: 'battery',
    label: 'Батарейка «Элемент-373»',
    shortLabel: 'Батарейка',
  });
  const beforeBat = player.battery;
  const invRes = tryRechargeFlashlightWithBattery(player);
  assert.equal(invRes.recharged, true);
  assert.equal(invRes.consumedFrom, 'inventory');
  assert.ok(player.battery > beforeBat);
  assert.equal(player.inventory.some((it) => it?.kind === 'battery'), false);

  // At 100%, [R] refuses to waste a spare battery
  player.battery = 100;
  player.spareBatteries = 1;
  const fullRes = tryRechargeFlashlightWithBattery(player);
  assert.equal(fullRes.recharged, false);
  assert.equal(player.spareBatteries, 1);

  // Below 99% with spareBatteries, [R] consumes spare battery
  player.battery = 50;
  const spareRes = tryRechargeFlashlightWithBattery(player);
  assert.equal(spareRes.recharged, true);
  assert.equal(spareRes.consumedFrom, 'spare');
  assert.equal(player.spareBatteries, 0);
  assert.equal(player.battery, 95);
});

test('Archive Code Safe spawns reliably in АРХИВ on Floor 2 across Night 2+, Night 3, Night 4, and default mode', () => {
  const n2 = getChapterConfig(2);
  const n3 = getChapterConfig(3);
  const n4 = getChapterConfig(4);
  assert.equal(n2.enableSafe, true);
  assert.equal(n3.enableSafe, true);
  assert.equal(n4.enableSafe, true);

  for (const r of [0.05, 0.45, 0.92]) {
    const fuses = createInitialFuses('normal', () => r, n2.requiredFuses, n2.maxFloor);
    const crates = createInitialCrates(fuses, 'normal', () => r);
    const safe = createInitialCodeSafe(fuses, crates, () => r, n2.maxFloor);
    assert.equal(safe.floor, 1, 'Archive safe must spawn on Floor 2 (index 1)');
    assert.equal(safe.sectorName, 'АРХИВ', 'Code safe must spawn in АРХИВ');
    const notes = createInitialNotes(safe, () => r);
    assert.ok(
      notes.some((n) => n.body.some((line) => line.includes(safe.code))),
      `Notes must include safe PIN ${safe.code}`
    );
  }
});

test('Stalker initial spawn stays strictly on Floor 3 (floor index 2) across candidate wings', () => {
  const playerSpawn = gridToWorld(PLAYER_SPAWN_GRID.gx, PLAYER_SPAWN_GRID.gz);
  const seenFloor2 = new Set<string>();

  for (let i = 0; i < 20; i++) {
    const r = (i + 0.1) / 20;
    const s0 = createInitialStalker(0, () => r);
    assert.equal(s0.floor, 2, 'Stalker must always initialize on Floor 3 (floor === 2)');
    assert.ok(
      Math.hypot(s0.x - playerSpawn.x, s0.z - playerSpawn.z) >= 8,
      'Initial spawn must stay clear of vertical start shaft'
    );
    seenFloor2.add(`${s0.x.toFixed(1)},${s0.z.toFixed(1)}`);

    const sAll = createInitialStalker(2, () => r);
    assert.equal(sAll.floor, 2);
  }

  assert.ok(seenFloor2.size >= 6, 'Floor 3 Stalker should randomize across multiple Floor 3 sectors');
  assert.ok(STALKER_SPAWN_CANDIDATES.length >= 8);
  assert.ok(STALKER_SPAWN_CANDIDATES.every((c) => c.floor === 2 && getTileKind(c.gx, c.gz) !== 'wall'));
});

test('Endings state machine handles Good («ВЫХОД») and Bad («ОБЪЕКТ №4») sequences, cues, mutual exclusion, skip, and reset', () => {
  // 1) Good Ending («ВЫХОД») steps smoothly through all sub-phases and finishes as 'escaped'
  const good = createInitialEndingState();
  assert.equal(startGoodExitEnding(good), true);
  assert.equal(startBadObject4Ending(good, 'duplicate'), false, 'Active ending must prevent overlapping triggers');
  assert.equal(good.subPhase, 'exit_doors_open');

  let sawDoorsCue = false;
  let sawNightAir = false;
  let sawTitleCue = false;
  let finished: string | null = null;
  for (let i = 0; i < 400; i++) {
    const step = stepEndingSequence(good, 0.05);
    if (step.triggerDoorOpenSound) sawDoorsCue = true;
    if (step.triggerNightAirCue) sawNightAir = true;
    if (step.triggerTitleCue) sawTitleCue = true;
    if (step.finishedOutcome) {
      finished = step.finishedOutcome;
      break;
    }
  }
  assert.equal(sawDoorsCue, true);
  assert.equal(sawNightAir, true);
  assert.equal(sawTitleCue, true);
  assert.equal(finished, 'escaped');
  assert.equal(good.completed, true);
  assert.equal(startGoodExitEnding(good), false, 'Completed ending must stay locked until reset');

  // 2) Bad Ending («ОБЪЕКТ №4») clicks 4 corridor lamps off, cuts to CRT feed, powers off, and finishes as 'caught'
  const bad = createInitialEndingState();
  assert.equal(startBadObject4Ending(bad, 'Наблюдатель настиг вас.'), true);
  let lampClicks = 0;
  let sawCrtSwitch = false;
  let sawCrtOff = false;
  let badTitle = false;
  let badFinished: string | null = null;
  for (let i = 0; i < 300; i++) {
    const step = stepEndingSequence(bad, 0.05);
    if (step.triggerLampClick) lampClicks++;
    if (step.triggerCrtSwitch) sawCrtSwitch = true;
    if (step.triggerCrtPowerOffClick) sawCrtOff = true;
    if (step.triggerTitleCue) badTitle = true;
    if (step.finishedOutcome) {
      badFinished = step.finishedOutcome;
      break;
    }
  }
  assert.equal(lampClicks, 4, 'Should sequentially click off 4 corridor ceiling lamps');
  assert.equal(sawCrtSwitch, true);
  assert.equal(sawCrtOff, true);
  assert.equal(badTitle, true);
  assert.equal(badFinished, 'caught');

  // 3) Skipping works only after initial 1.2s beat and clean reset unlocks state
  resetEndingState(bad);
  assert.equal(bad.active, false);
  assert.equal(bad.completed, false);
  assert.equal(startBadObject4Ending(bad, 'Удушье'), true);
  stepEndingSequence(bad, 0.05);
  assert.equal(skipEndingSequence(bad), null, 'Skip should be ignored before 1.2s');
  for (let i = 0; i < 24; i++) stepEndingSequence(bad, 0.05);
  const snap = getEndingSnapshot(bad);
  assert.ok(snap && snap.title === 'ОБЪЕКТ №4' && snap.skippable);
  assert.equal(skipEndingSequence(bad), 'caught');
});

test('Blueprint continuous world->SVG projection and [V] tutorial curtain state work accurately', () => {
  const cell = 22;
  const tileWorld = gridToWorld(8, 7);
  const svgCenter = projectWorldToMapSvg(tileWorld.x, tileWorld.z, TILE_SIZE, cell);
  assert.ok(Math.abs(svgCenter.px - 8.5 * cell) < 0.001);
  assert.ok(Math.abs(svgCenter.py - 7.5 * cell) < 0.001);

  const shifted = projectWorldToMapSvg(tileWorld.x + TILE_SIZE * 0.25, tileWorld.z - TILE_SIZE * 0.25, TILE_SIZE, cell);
  assert.ok(Math.abs(shifted.px - 8.75 * cell) < 0.001);
  assert.ok(Math.abs(shifted.py - 7.25 * cell) < 0.001);

  const tut = createTutorialState(true);
  assert.equal(getTutorialSnapshot(tut).hidden, false);
  toggleTutorialHidden(tut);
  assert.equal(getTutorialSnapshot(tut).hidden, true);
  assert.equal(getTutorialSnapshot(tut).dismissed, false, 'Hiding curtain with V must NOT permanently dismiss tutorial');
  markTutorialEvent(tut, 'moved');
  assert.equal(getTutorialSnapshot(tut).completedCount, 1, 'Tutorial progress continues tracking while hidden');
  toggleTutorialHidden(tut);
  assert.equal(getTutorialSnapshot(tut).hidden, false);
});

test('Smarter Monster AI uses expiring visual memory, velocity prediction without wall X-ray, tactical search sweep, and patrol anti-repeat', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  const corA = gridToWorld(4, 4);
  const corB = gridToWorld(7, 4);
  player.floor = 0;
  player.x = corA.x;
  player.z = corA.z;
  player.flashlightOn = true;

  const stalker = createInitialStalker(0, () => 0.5);
  stalker.floor = 0;
  stalker.x = corB.x;
  stalker.z = corB.z;
  stalker.yaw = -Math.PI * 0.5; // looking West (-X) along North Corridor toward player
  stalker.phase = 'patrol';

  // Step while player moves South across two frames: Stalker acquires visual memory & observed velocity
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5, { elapsedSec: 25 });
  player.z += 0.16;
  stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5, { elapsedSec: 25.05 });
  assert.equal(stalker.phase, 'hunt');
  assert.ok(stalker.lastSeenPos !== null);
  assert.equal(stalker.lastSeenAge, 0);
  assert.ok((stalker.lastSeenVel?.z ?? 0) > 1.0, 'Observed velocity must reflect recent Southward movement');

  // Move player cleanly behind a solid concrete wall out of sight (Archives behind D(4,3)): no wall X-ray!
  const hiddenRoom = gridToWorld(2, 1);
  player.x = hiddenRoom.x;
  player.z = hiddenRoom.z;
  player.flashlightOn = false;
  for (let i = 0; i < 65; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.1, [], () => 0.5, { elapsedSec: 26 + i * 0.1 });
  }
  assert.ok(stalker.lastSeenAge > 2.5, 'Visual memory age must increase when player is hidden behind concrete walls');
  assert.notEqual(stalker.phase, 'hunt', 'Monster must not keep hunting indefinitely through walls without sight or noise');
});

test('Corner-peeking ambush rig leans laterally with wall-brace arm asymmetry and limp gait has authentic pelvic drop', () => {
  const ambushLeft = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'ambush',
    crawlBlend: 0.22,
    cycle: 0,
    nowSec: 1.2,
    emInterference: 0,
    hunting: false,
    isAmbush: true,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
    peekLean: -1,
  });
  const ambushRight = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'ambush',
    crawlBlend: 0.22,
    cycle: 0,
    nowSec: 1.2,
    emInterference: 0,
    hunting: false,
    isAmbush: true,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
    peekLean: 1,
  });
  assert.ok(Math.abs(ambushLeft.leftArmRot.x - ambushRight.leftArmRot.x) > 0.22, 'Ambush should brace opposite arm against wall');
  assert.ok(Math.abs(ambushLeft.headRot.z - ambushRight.headRot.z) > 0.2, 'Ambush should cant skull sideways when peeking');

  // Verify limp gait drops pelvis clearly during injured right-leg stance phase
  let minPelvisY = Infinity;
  let maxPelvisY = -Infinity;
  for (let i = 0; i < 32; i++) {
    const p = computeStalkerRigPose({
      stance: 'bipedal',
      phase: 'patrol',
      crawlBlend: 0,
      cycle: (i / 32) * Math.PI * 2,
      nowSec: 2.0 + i * 0.04,
      emInterference: 0,
      hunting: false,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.65,
    });
    minPelvisY = Math.min(minPelvisY, p.pelvisY);
    maxPelvisY = Math.max(maxPelvisY, p.pelvisY);
  }
  assert.ok(maxPelvisY - minPelvisY >= 0.06, `Expected pronounced antalgic limp pelvic excursion (>= 0.06m), got ${(maxPelvisY - minPelvisY).toFixed(4)}`);
});

test('Four-tier DIFFICULTY_AI_CONFIG scales speed, alertness, reaction latency, and search depth distinctly', () => {
  const easy = DIFFICULTY_AI_CONFIG.easy;
  const normal = DIFFICULTY_AI_CONFIG.normal;
  const hard = DIFFICULTY_AI_CONFIG.hard;
  const nightmare = DIFFICULTY_AI_CONFIG.nightmare;

  assert.ok(easy.patrolSpeed < normal.patrolSpeed && normal.patrolSpeed < hard.patrolSpeed && hard.patrolSpeed < nightmare.patrolSpeed);
  assert.ok(easy.huntSpeed < normal.huntSpeed && normal.huntSpeed < hard.huntSpeed && hard.huntSpeed < nightmare.huntSpeed);
  assert.ok(easy.visionRangeDark < normal.visionRangeDark && normal.visionRangeDark < hard.visionRangeDark && hard.visionRangeDark < nightmare.visionRangeDark);
  assert.ok(easy.visionRangeLit < normal.visionRangeLit && normal.visionRangeLit < hard.visionRangeLit && hard.visionRangeLit < nightmare.visionRangeLit);
  assert.ok(easy.hearingMultiplier < normal.hearingMultiplier && normal.hearingMultiplier < hard.hearingMultiplier && hard.hearingMultiplier < nightmare.hearingMultiplier);
  assert.ok(easy.reactionLatencySec > normal.reactionLatencySec && normal.reactionLatencySec > hard.reactionLatencySec && hard.reactionLatencySec > nightmare.reactionLatencySec);
  assert.ok(easy.searchDurationSec < normal.searchDurationSec && normal.searchDurationSec < hard.searchDurationSec && hard.searchDurationSec < nightmare.searchDurationSec);
  assert.ok(easy.lockerCheckIntervalSec > normal.lockerCheckIntervalSec && hard.lockerCheckIntervalSec > nightmare.lockerCheckIntervalSec);
  assert.equal(getStalkerConfig('nightmare', 0, false).huntSpeed, nightmare.huntSpeed);
  assert.equal(getStalkerConfig('easy', 0, false).patrolSpeed, easy.patrolSpeed);
});

test('Instant Sprint->Crouch transition cancels sprint immediately and enables direct vent entry', () => {
  const player = createInitialPlayer();
  player.stamina = 80;

  // 1) Pure crouch state resolution from held Shift + C
  const res = resolveCrouchAndSprintState({
    wantsCrouch: true,
    wantsSprint: true,
    moving: true,
    inVent: false,
    hiding: false,
    isInstallingFuse: false,
    staminaExhausted: false,
    stamina: 80,
  });
  assert.equal(res.isCrouching, true);
  assert.equal(res.isSprinting, false);

  // 2) Full stepPlayerSurvival sprint frame followed immediately by crouch toggle frame
  const sprintStep = stepPlayerSurvival(player, {
    moving: true,
    wantsSprint: true,
    wantsCrouch: false,
    wantsCrank: false,
    inVent: false,
    stalkerDistance: 20,
    dt: 0.05,
    difficulty: 'normal',
  });
  assert.equal(player.isSprinting, true);
  assert.equal(player.isCrouching, false);
  assert.ok(sprintStep.effectiveMoveSpeed > 5.0);

  const crouchFromSprintStep = stepPlayerSurvival(player, {
    moving: true,
    wantsSprint: true,
    wantsCrouch: true,
    wantsCrank: false,
    inVent: false,
    stalkerDistance: 20,
    dt: 0.05,
    difficulty: 'normal',
  });
  assert.equal(player.isCrouching, true);
  assert.equal(player.isSprinting, false);
  assert.ok(crouchFromSprintStep.effectiveMoveSpeed < 3.0);
});

test('Stalker ceiling drop integrates gravity velocity and corner obstacle slide prevents stuck lockups', () => {
  const stalker = createInitialStalker(2, () => 0.5);
  assert.equal(stalker.floor, 2);
  stalker.phase = 'hunt';
  stalker.stance = 'bipedal';
  stalker.climbProgress = 1;
  stalker.dropStage = 'fall';
  stalker.dropTimer = 0;
  stalker.verticalVelocity = 2.1;
  stalker.climbWallNormal = { x: 1, z: 0 };
  stalker.climbSide = 1;

  stepCeilingClimbProgress(stalker, 0.05);
  assert.ok((stalker.verticalVelocity ?? 0) > 2.5, 'Gravity acceleration must accelerate drop velocity');
  assert.ok(stalker.climbProgress < 1);

  // Place Stalker near a concrete wall corner on Floor 3 and step forward: AI must steer cleanly without freezing
  const doors = createInitialDoors(() => 0.5, false);
  const player = createInitialPlayer();
  player.floor = 2;
  const cornerTile = gridToWorld(1, 1);
  stalker.dropStage = 'none';
  stalker.climbProgress = 0;
  stalker.stance = 'bipedal';
  stalker.phase = 'patrol';
  stalker.floor = 2;
  stalker.x = cornerTile.x - 0.85;
  stalker.z = cornerTile.z - 0.85;
  stalker.yaw = Math.PI * 0.75; // pointed straight toward NW corner wall

  const startX = stalker.x;
  const startZ = stalker.z;
  for (let i = 0; i < 20; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5, { elapsedSec: 10 + i * 0.05 });
  }
  const movedDist = Math.hypot(stalker.x - startX, stalker.z - startZ);
  assert.ok(movedDist > 0.45, `Stalker must slide/turn out of corner cleanly (moved ${movedDist.toFixed(3)}m)`);
});

test('Graphics presets and +18% red emergency lamp localized boost with 27 emergency lamps preserve atmospheric balance', () => {
  assert.ok(GRAPHICS_QUALITY_CONFIG.low.renderScale < GRAPHICS_QUALITY_CONFIG.medium.renderScale);
  assert.ok(GRAPHICS_QUALITY_CONFIG.medium.renderScale <= GRAPHICS_QUALITY_CONFIG.high.renderScale);
  assert.equal(GRAPHICS_QUALITY_CONFIG.low.shadowsEnabled, false);
  assert.equal(GRAPHICS_QUALITY_CONFIG.low.postProcessEnabled, false);
  assert.equal(GRAPHICS_QUALITY_CONFIG.high.farFloorCulling, false);

  assert.equal(RED_EMERGENCY_LAMP_BOOST, 1.18);
  const lamps = createBunkerLamps();
  const redLamps = lamps.filter((l) => l.isEmergency);
  const warmLamps = lamps.filter((l) => !l.isEmergency);
  assert.equal(redLamps.length, 27);
  assert.ok(warmLamps.length >= 18);
  assert.ok(
    redLamps.every((l) => ((l.color >> 16) & 0xff) >= 0xc0 && ((l.color >> 8) & 0xff) <= 0x40),
    'All emergency lamps must stay strictly crimson red'
  );
  const dispatchLamp = warmLamps[0];
  assert.ok(Math.abs(dispatchLamp.baseIntensity - 8.8) < 0.001, 'Normal lamps must stay unboosted');
});

test('3rd fuse always spawns on Floor 3 in a named room and all Nights 2-4 fuses and keycards are guaranteed present & reachable', () => {
  const allowedRoomSectors = new Set(['АРХИВ', 'РЕАКТОР', 'МЕДОТСЕК', 'КОЛЛЕКТОР']);

  // Verify across 40 varied seeds on Nights 2, 3, and 4
  for (const chId of [2, 3, 4] as const) {
    const cfg = getChapterConfig(chId);
    assert.equal(cfg.enableSafe, true, `Night ${chId} must spawn Code Safe (Keycard A)`);
    assert.equal(cfg.enableVentKeycard, true, `Night ${chId} must spawn Vent Keycard (Keycard B)`);

    for (let s = 0; s < 40; s++) {
      let seed = (chId * 7919 + s * 104729) >>> 0;
      const rng = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      const doors = createInitialDoors(rng, cfg.lockedDoorsCount > 0, cfg.lockedDoorsCount, cfg.maxFloor);
      const fuses = createInitialFuses(cfg.difficulty, rng, cfg.requiredFuses, cfg.maxFloor);
      const crates = createInitialCrates(fuses, cfg.difficulty, rng);
      const keys = createInitialKeys(doors, rng);
      const safe = createInitialCodeSafe(fuses, crates, rng, cfg.maxFloor);
      const ventCard = createInitialVentKeycard(rng, cfg.maxFloor);
      const notes = createInitialNotes(safe, rng);

      assert.equal(fuses.length, cfg.requiredFuses, `Night ${chId} must spawn all ${cfg.requiredFuses} fuses`);
      const uniqueCoords = new Set(fuses.map((f) => `${f.floor}:${f.gx},${f.gz}`));
      assert.equal(uniqueCoords.size, fuses.length, `Night ${chId} fuses must never overlap`);

      const thirdFuse = fuses.find((f) => f.id === 'fuse_3');
      assert.ok(thirdFuse, `Night ${chId} must include fuse_3`);
      assert.equal(thirdFuse.floor, 2, `Night ${chId} fuse_3 must always spawn on Floor 3 (index 2)`);
      assert.ok(
        allowedRoomSectors.has(thirdFuse.sectorName),
        `Night ${chId} fuse_3 must spawn inside a room, got "${thirdFuse.sectorName}"`
      );

      // Verify keycards & PIN are present and reachable
      assert.ok(safe.code.length === 4, `Night ${chId} safe must have 4-digit PIN`);
      assert.ok(
        notes.some((n) => n.body.some((line) => line.includes(safe.code))),
        `Night ${chId} notes must include safe PIN`
      );
      assert.equal(ventCard.collected, false);
      assert.ok(ventCard.floor >= 0 && ventCard.floor <= cfg.maxFloor);
      assert.equal(keys.length, doors.filter((d) => d.locked).length);
      for (const f of fuses) {
        assert.ok(
          findGridPath(PLAYER_SPAWN_GRID, { floor: f.floor, gx: f.gx, gz: f.gz }, doors, true, true).length > 0,
          `Night ${chId} ${f.id} must be reachable`
        );
      }
      assert.ok(
        findGridPath(PLAYER_SPAWN_GRID, { floor: safe.floor, gx: safe.gx, gz: safe.gz }, doors, true, true).length > 0,
        `Night ${chId} safe must be reachable`
      );
      assert.ok(
        findGridPath(PLAYER_SPAWN_GRID, { floor: ventCard.floor, gx: ventCard.gx, gz: ventCard.gz }, doors, true, true).length > 0,
        `Night ${chId} vent keycard must be reachable`
      );
    }
  }
});

test('16 unique VHS cassettes across Nights 1-4 have zero intra-night image repeats and cover all 18 VHS image keys', () => {
  assert.equal(ALL_VIDEO_TAPES.length, 16);
  const allTapeIds = new Set(ALL_VIDEO_TAPES.map((t) => t.id));
  assert.equal(allTapeIds.size, 16, 'Every cassette across 4 nights must have a unique id');

  const allCaptions = new Set<string>();
  const allImagesUsed = new Set<string>();

  for (const ch of [1, 2, 3, 4] as const) {
    const chTapes = getVideoTapesForChapter(ch);
    assert.equal(chTapes.length, 4, `Night ${ch} must have exactly 4 cassettes`);
    const nightImages = new Set<string>();

    for (const tape of chTapes) {
      assert.equal(tape.scenes.length, 4);
      assert.ok(getVideoTapeById(tape.id) === tape);
      for (const sc of tape.scenes) {
        assert.ok(sc.imageKey, `Scene in ${tape.id} must specify imageKey`);
        assert.equal(
          nightImages.has(sc.imageKey!),
          false,
          `Night ${ch} must not repeat VHS imageKey "${sc.imageKey}"`
        );
        nightImages.add(sc.imageKey!);
        allImagesUsed.add(sc.imageKey!);
        assert.equal(allCaptions.has(sc.caption), false, 'Every scene caption across all 16 tapes must be unique');
        allCaptions.add(sc.caption);
      }
    }

    assert.equal(nightImages.size, 16, `Night ${ch} must render 16 distinct images across its 4 tapes`);

    const pickups = createInitialWorldPickups(ch === 1 ? 0 : 2, ch);
    const tapePickups = pickups.filter((p) => p.kind === 'tape');
    assert.equal(tapePickups.length, 4);
    assert.deepEqual(
      tapePickups.map((p) => p.tapeId),
      chTapes.map((t) => t.id)
    );
  }

  assert.equal(allImagesUsed.size, 18, 'All 18 VHS archival images must be actively utilized across Nights 1-4');
});

test('Notes spawn strictly on Floor 1 when Night 1 maxFloor=0 and Exit cutscenes branch cleanly between Nights 1-3 grab and Night 4 escape', () => {
  const ch1Notes = createInitialNotes(undefined, () => 0.37, 0);
  assert.equal(ch1Notes.length, 6);
  assert.ok(ch1Notes.every((n) => n.floor === 0), 'Night 1 notes must spawn on Floor 1 only');

  // Nights 1-3: Exit bulkhead triggers pursuit sprint -> threshold grab -> title -> 'escaped' (unlocks next night)
  for (const ch of [1, 2, 3] as const) {
    const st = createInitialEndingState();
    assert.equal(startGoodExitEnding(st, ch), true);
    assert.equal(st.interceptedAtExit, true);
    let sawSprint = false;
    let sawGrab = false;
    let finished: string | null = null;
    for (let i = 0; i < 240; i++) {
      const res = stepEndingSequence(st, 0.05);
      if (res.triggerChaseSprintCue) sawSprint = true;
      if (res.triggerGrabImpactCue) sawGrab = true;
      if (res.finishedOutcome) {
        finished = res.finishedOutcome;
        break;
      }
    }
    assert.equal(sawSprint, true, `Night ${ch} exit must trigger stalker pursuit sprint`);
    assert.equal(sawGrab, true, `Night ${ch} exit must trigger threshold grab`);
    assert.equal(finished, 'escaped', `Night ${ch} exit must still count as clearing the night`);
    assert.ok(st.deathReason.includes('порога'));
  }

  // Night 4: 6-beat forest escape finale (doors open -> walk out onto trail -> tense turn & 3 distant steps -> emerge -> pursuit -> bulkhead slam -> 'ВЫХОД' -> 'escaped')
  const ch4 = createInitialEndingState();
  assert.equal(startGoodExitEnding(ch4, 4), true);
  assert.equal(ch4.interceptedAtExit, false);
  let sawSprint4 = false;
  let sawFinalIntercept4 = false;
  let sawDoorSlam4 = false;
  let distantStepCues = 0;
  const seenSubPhases = new Set<string>();
  let finished4: string | null = null;
  for (let i = 0; i < 400; i++) {
    const res = stepEndingSequence(ch4, 0.05);
    seenSubPhases.add(ch4.subPhase);
    if (res.triggerDistantStepCue) distantStepCues++;
    if (res.triggerChaseSprintCue) sawSprint4 = true;
    if (res.triggerFinalInterceptCue) sawFinalIntercept4 = true;
    if (res.triggerDoorSlamCue) sawDoorSlam4 = true;
    if (stCheckTitle(ch4)) {
      const snap = getEndingSnapshot(ch4);
      assert.equal(snap?.title, 'ВЫХОД');
      assert.equal(snap?.intercepted, false);
      assert.equal(ch4.doorOpenProgress, 0, 'Heavy steel bulkhead must stay slammed shut at Night 4 title');
    }
    if (res.finishedOutcome) {
      finished4 = res.finishedOutcome;
      break;
    }
  }
  assert.equal(distantStepCues, 3, 'Night 4 tense turn must emit 3 distant footstep cues');
  assert.equal(sawSprint4, true);
  assert.equal(sawFinalIntercept4, true, 'Night 4 finale must emit final intercept cue');
  assert.equal(sawDoorSlam4, true, 'Night 4 finale must trigger heavy steel bulkhead slam cue');
  assert.ok(seenSubPhases.has('exit_tense_turn'));
  assert.ok(seenSubPhases.has('exit_corner_emerge'));
  assert.ok(seenSubPhases.has('exit_pursuit'));
  assert.ok(seenSubPhases.has('exit_final_intercept'));
  assert.equal(finished4, 'escaped');
});

function stCheckTitle(st: ReturnType<typeof createInitialEndingState>): boolean {
  return st.subPhase === 'exit_title' && st.showTitleCard;
}

test('Easy difficulty tuning softens stalker, battery drain, stamina, locker breath, and crate batteries while leaving normal/hard/nightmare intact', () => {
  const easyAi = DIFFICULTY_AI_CONFIG.easy;
  const normalAi = DIFFICULTY_AI_CONFIG.normal;
  assert.ok(easyAi.patrolSpeed <= 2.1 && easyAi.huntSpeed <= 3.9);
  assert.ok(easyAi.reactionLatencySec >= 0.6);
  assert.equal(normalAi.patrolSpeed, 2.75);
  assert.equal(DIFFICULTY_AI_CONFIG.hard.patrolSpeed, 3.02);
  assert.equal(DIFFICULTY_AI_CONFIG.nightmare.patrolSpeed, 3.22);

  const easySurv = getSurvivalTuning('easy');
  const normSurv = getSurvivalTuning('normal');
  assert.ok(easySurv.batteryDrainPerSec < normSurv.batteryDrainPerSec);
  assert.ok(easySurv.staminaDrainPerSec < normSurv.staminaDrainPerSec);
  assert.ok(easySurv.staminaRegenPerSec > normSurv.staminaRegenPerSec);
  assert.equal(normSurv.batteryDrainPerSec, 0.72);

  // Locker breath drains noticeably slower on easy than on normal when stalker is near
  const pEasy = createInitialPlayer();
  pEasy.hidingLockerId = 'locker_1';
  const pNorm = createInitialPlayer();
  pNorm.hidingLockerId = 'locker_1';
  stepPlayerSurvival(pEasy, { moving: false, wantsSprint: false, wantsCrouch: false, wantsCrank: false, stalkerDistance: 5, dt: 4.0, difficulty: 'easy' });
  stepPlayerSurvival(pNorm, { moving: false, wantsSprint: false, wantsCrouch: false, wantsCrank: false, stalkerDistance: 5, dt: 4.0, difficulty: 'normal' });
  assert.ok(pEasy.breathRemaining > pNorm.breathRemaining + 1.0);

  // Easy crates guarantee >= 12 batteries while normal keeps >= 8
  const fuses = createInitialFuses('easy', () => 0.4, 2, 0);
  const easyCrates = createInitialCrates(fuses, 'easy', () => 0.99);
  assert.ok(easyCrates.filter((c) => c.hasBattery).length >= 12);
});

test('5-phase captureSequence keeps constant 72 FOV, zero blood/screamer, ~2s eye contact, and drags player back to Dispatch on caught & Nights 1-3 exit', () => {
  const doors = createInitialDoors(() => 0.5, false, 0, 2);
  const dispatchWorld = gridToWorld(DISPATCH_TARGET_GRID.gx, DISPATCH_TARGET_GRID.gz);

  // 1) Mid-night Stalker catch from Floor 2 Corridor
  const catchPos = gridToWorld(12, 4);
  const st = createInitialCaptureSequenceState();
  startCaptureSequence(st, {
    variant: 'caught',
    playerX: catchPos.x,
    playerY: getFloorBaseY(1),
    playerZ: catchPos.z,
    playerFloor: 1,
    playerYaw: 0.4,
    playerPitch: -0.1,
    stalkerX: catchPos.x - 2.4,
    stalkerY: getFloorBaseY(1),
    stalkerZ: catchPos.z,
    stalkerFloor: 1,
    stalkerYaw: Math.PI * 0.5,
    doors,
    deathReason: 'Наблюдатель выследил вас в темноте.',
  });

  assert.equal(st.dragDuration, CAPTURE_DRAG_DURATION_SEC);
  assert.equal(CAPTURE_DRAG_DURATION_SEC, 3.0);

  const seenPhases = new Set<string>();
  let eyeContactSec = 0;
  let maxGrab = 0;
  let legGrabLookY = Infinity;
  let lastSample = stepCaptureSequence(st, 0.04, doors);
  for (let i = 0; i < 400; i++) {
    seenPhases.add(st.phase);
    assert.equal(lastSample.fov, CAPTURE_CONSTANT_FOV, 'FOV must stay constant with zero zoom');
    assert.equal(lastSample.bloodSplatter, 0, 'Blood splatter must remain 0');
    assert.equal(lastSample.jumpscareFlash, 0, 'Screamer flash must remain 0');
    if (st.phase === 'eye_contact') eyeContactSec += 0.04;
    if (st.phase === 'leg_grab') {
      maxGrab = Math.max(maxGrab, lastSample.handGrabProgress);
      legGrabLookY = Math.min(legGrabLookY, lastSample.cameraLookAt.y);
    }
    if (lastSample.completed) break;
    lastSample = stepCaptureSequence(st, 0.04, doors);
  }

  assert.equal(lastSample.completed, true);
  assert.ok(seenPhases.has('approach'));
  assert.ok(seenPhases.has('eye_contact'));
  assert.ok(seenPhases.has('leg_grab'));
  assert.ok(seenPhases.has('drag_dispatch'));
  assert.ok(seenPhases.has('dispatch_blackout'));
  assert.ok(
    Math.abs(eyeContactSec - CAPTURE_EYE_CONTACT_SEC) <= 0.12,
    `Eye contact must hold ~1.65s (got ${eyeContactSec.toFixed(2)}s)`
  );
  assert.ok(maxGrab > 0.9, 'Leg grab progress must reach player ankles');
  assert.ok(legGrabLookY < getFloorBaseY(1) + 0.9, 'Camera look target must dip toward crouched monster & legs during leg_grab');
  assert.ok(lastSample.fadeAlpha > 0.95, 'Blackout must fade smoothly to black');
  assert.ok(
    Math.hypot(lastSample.cameraPos.x - dispatchWorld.x, lastSample.cameraPos.z - dispatchWorld.z) < 0.25,
    'Player must arrive back at Dispatch Hall (8, 7) after drag'
  );

  // Verify direct CRT transition helper starts smoothly at bad_crt_cut
  const badEnd = createInitialEndingState();
  assert.equal(startBadObject4Ending(badEnd, st.deathReason, { startAtCrt: true }), true);
  assert.equal(badEnd.subPhase, 'bad_crt_cut');

  // 2) Nights 1-3 exit intercept shares the 5-phase capture & returns cleanly to Dispatch before title card
  const exitSt = createInitialCaptureSequenceState();
  startCaptureSequence(exitSt, {
    variant: 'exit_intercept',
    playerX: EXIT_BULKHEAD_POS.x,
    playerY: 0,
    playerZ: EXIT_BULKHEAD_POS.z,
    playerFloor: 0,
    playerYaw: Math.PI,
    playerPitch: 0,
    stalkerX: EXIT_BULKHEAD_POS.x,
    stalkerY: 0,
    stalkerZ: EXIT_BULKHEAD_POS.z - 5.8,
    stalkerFloor: 0,
    stalkerYaw: 0,
    doors,
    deathReason: 'Перехват у шлюза.',
  });
  let maxDoorOpen = 0;
  let sExit = stepCaptureSequence(exitSt, 0.05, doors);
  for (let i = 0; i < 400; i++) {
    maxDoorOpen = Math.max(maxDoorOpen, sExit.exitDoorOpenProgress);
    assert.equal(sExit.fov, CAPTURE_CONSTANT_FOV);
    assert.equal(sExit.bloodSplatter, 0);
    if (sExit.completed) break;
    sExit = stepCaptureSequence(exitSt, 0.05, doors);
  }
  assert.equal(sExit.completed, true);
  assert.ok(maxDoorOpen > 0.99);
  assert.ok(
    Math.hypot(sExit.cameraPos.x - dispatchWorld.x, sExit.cameraPos.z - dispatchWorld.z) < 0.25
  );

  const exitTitleEnd = createInitialEndingState();
  assert.equal(startGoodExitEnding(exitTitleEnd, 2, { startAtTitle: true }), true);
  assert.equal(exitTitleEnd.subPhase, 'exit_title');
  assert.equal(exitTitleEnd.showTitleCard, true);

  // Verify buildCaptureDragWaypoints returns multi-step corridor path
  const pts = buildCaptureDragWaypoints(catchPos.x, getFloorBaseY(1), catchPos.z, 1, doors, 'caught');
  assert.ok(pts.length >= 4);
});

test('Stalker hands maintain anatomical palm/dorsal/thumb orientation across all locomotion, climb, drop, ambush, and capture poses', () => {
  // 1) Standing Idle & Limp Walk: palms face inward toward body, thumbs forward
  const idlePose = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'patrol',
    crawlBlend: 0,
    cycle: 0,
    nowSec: 1.0,
    emInterference: 0,
    hunting: false,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0,
  });
  const idleHands = computeStalkerHandVectors(idlePose);
  assert.ok(idleHands.left.palmDir.x > 0.65, `Idle left palm should face inward (+X), got ${idleHands.left.palmDir.x.toFixed(3)}`);
  assert.ok(idleHands.right.palmDir.x < -0.65, `Idle right palm should face inward (-X), got ${idleHands.right.palmDir.x.toFixed(3)}`);
  assert.ok(idleHands.left.thumbDir.z > 0.45, `Idle left thumb should point forward (+Z), got ${idleHands.left.thumbDir.z.toFixed(3)}`);
  assert.ok(idleHands.right.thumbDir.z > 0.45, `Idle right thumb should point forward (+Z), got ${idleHands.right.thumbDir.z.toFixed(3)}`);

  for (let i = 0; i < 8; i++) {
    const walkPose = computeStalkerRigPose({
      stance: 'bipedal',
      phase: 'patrol',
      crawlBlend: 0,
      cycle: (i / 8) * Math.PI * 2,
      nowSec: 2 + i * 0.1,
      emInterference: 0,
      hunting: false,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.72,
    });
    const walkHands = computeStalkerHandVectors(walkPose);
    assert.ok(walkHands.left.palmDir.x > 0.60, `Walk left palm must face inward at step ${i}`);
    assert.ok(walkHands.right.palmDir.x < -0.60, `Walk right palm must face inward at step ${i}`);
  }

  // 2) Hunting Lunge: palms open inward & claws reach forward toward prey (never dorsal-forward)
  const huntPose = computeStalkerRigPose({
    stance: 'bipedal',
    phase: 'hunt',
    crawlBlend: 0,
    cycle: 0.4,
    nowSec: 1.5,
    emInterference: 0.2,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 1.0,
  });
  const huntHands = computeStalkerHandVectors(huntPose);
  assert.ok(huntHands.left.palmDir.x > 0.55 && huntHands.left.fingerDir.z > 0.5, 'Hunt left palm must open inward with fingers reaching forward toward player');
  assert.ok(huntHands.right.palmDir.x < -0.55 && huntHands.right.fingerDir.z > 0.3, 'Hunt right palm must open inward with fingers reaching forward toward player');

  // 3) Quadrupedal Floor Crawl: planted palms face straight DOWN onto concrete (-Y), backs UP (+Y), zero clipping
  const crawlLeftPlant = computeStalkerRigPose({
    stance: 'crawl_floor',
    phase: 'hunt',
    crawlBlend: 1,
    cycle: -Math.PI * 0.5, // s = -1 => left arm planted, right arm lifted
    nowSec: 1.2,
    emInterference: 0,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.85,
  });
  const crawlLeftHands = computeStalkerHandVectors(crawlLeftPlant);
  assert.ok(crawlLeftHands.left.palmDir.y < -0.82, `Planted crawl left palm must face down (-Y), got ${crawlLeftHands.left.palmDir.y.toFixed(3)}`);
  assert.ok(crawlLeftHands.left.dorsalDir.y > 0.82, 'Planted crawl left dorsal must face up (+Y)');
  assert.ok(computeStalkerHandsMinY(crawlLeftPlant) >= 0, 'Crawl hands must stay above floor y=0');

  // 4) Wall Climb, Ceiling Crawl & Ceiling Watch: palms press into surface (-Y in bodyPivot frame)
  const ceilingWatchPose = computeStalkerRigPose({
    stance: 'crawl_ceiling',
    phase: 'ceiling_watch',
    crawlBlend: 1,
    cycle: 0,
    nowSec: 1.0,
    emInterference: 0,
    hunting: false,
    isAmbush: false,
    isCeilingWatch: true,
    turnVelocity: 0,
    moveSpeedRatio: 0,
  });
  const cwHands = computeStalkerHandVectors(ceilingWatchPose);
  assert.ok(cwHands.left.palmDir.y < -0.80 && cwHands.right.palmDir.y < -0.80, 'Ceiling watch palms must press into ceiling slab');

  const wallPose = computeStalkerRigPose({
    stance: 'crawl_wall_left',
    phase: 'ceiling_watch',
    crawlBlend: 1,
    cycle: -Math.PI * 0.5, // lArmW pull/plant phase
    nowSec: 1.0,
    emInterference: 0,
    hunting: false,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.8,
    climbProgress: 0.5,
  });
  const wallHands = computeStalkerHandVectors(wallPose);
  assert.ok(wallHands.left.palmDir.y < -0.65, `Wall climb gripping palm must face into concrete (-Y local), got ${wallHands.left.palmDir.y.toFixed(3)}`);

  // 5) Drop Landing: both palms slap flat down onto floor (-Y) without penetrating floor
  const landPose = computeStalkerRigPose({
    stance: 'crawl_floor',
    phase: 'hunt',
    crawlBlend: 1,
    cycle: 0,
    nowSec: 1.0,
    emInterference: 0.2,
    hunting: true,
    isAmbush: false,
    isCeilingWatch: false,
    turnVelocity: 0,
    moveSpeedRatio: 0.05,
    dropStage: 'land',
    dropStageT: 0.38,
  });
  const landHands = computeStalkerHandVectors(landPose);
  assert.ok(landHands.left.palmDir.y < -0.80 && landHands.right.palmDir.y < -0.80, 'Drop landing palms must face down onto floor');
  assert.ok(computeStalkerHandsMinY(landPose) >= 0, 'Drop landing hands must stay above floor y=0');

  // 6) Stand <-> Crawl transitions stay non-clipping and never invert wrist
  for (const t of [0.25, 0.55, 0.85]) {
    const pDown = computeStalkerRigPose({
      stance: 'crawl_floor',
      phase: 'hunt',
      crawlBlend: t,
      crawlTransitionT: t,
      cycle: 0,
      nowSec: 2.0,
      emInterference: 0,
      hunting: true,
      isAmbush: false,
      isCeilingWatch: false,
      turnVelocity: 0,
      moveSpeedRatio: 0.1,
    });
    assert.ok(computeStalkerHandsMinY(pDown) >= 0, `to_crawl t=${t} hands must not clip floor`);
    assert.ok(computeStalkerHandVectors(pDown).left.palmDir.y <= 0.25, `to_crawl t=${t} left palm must never flip skyward`);
  }

  // 7) Capture head_grab pose: palm faces forward & downward onto player's forehead (+Z, -Y)
  const grabHands = computeStalkerHandVectors({
    pelvisRot: { x: 0.17, y: 0, z: 0 },
    torsoRot: { x: 0.32, y: 0, z: 0 },
    leftArmRot: idlePose.leftArmRot,
    rightArmRot: { x: -0.78, y: 0.02, z: 0.08 },
    leftForeArmRotX: idlePose.leftForeArmRotX,
    rightForeArmRotX: -1.62,
    leftHandRot: idlePose.leftHandRot,
    rightHandRot: { x: -0.08, y: 0.24, z: -0.10 },
  });
  assert.ok(grabHands.right.palmDir.z > 0.25 && grabHands.right.palmDir.y < -0.70, `head_grab palm must face player forehead (+Z, -Y), got (${grabHands.right.palmDir.x.toFixed(2)}, ${grabHands.right.palmDir.y.toFixed(2)}, ${grabHands.right.palmDir.z.toFixed(2)})`);
  assert.ok(grabHands.right.dorsalDir.y > 0.70 && grabHands.right.dorsalDir.z < -0.25, 'head_grab dorsal back must face away from player');
  assert.ok(applyEulerXYZ({ x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }).z === -1);
});

test('door aiming across leaf span respects wall occlusion and enforces strict 1.0s anti-spam cooldown', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const door = doors.find((d) => !d.locked)!;
  const dp = gridToWorld(door.gx, door.gz);

  // Stand 1.7m back from door on its openable floor side and aim toward the latch/leaf edge (not exact center)
  const standX = door.axis === 'ns' ? dp.x + 0.35 : dp.x - 1.75;
  const standZ = door.axis === 'ns' ? dp.z - 1.75 : dp.z + 0.35;
  const hitYaw = Math.atan2(-(dp.x - standX), -(dp.z - standZ));
  const hit = raycastDoorLeaf(standX, 1.56, standZ, -Math.sin(hitYaw), 0, -Math.cos(hitYaw), door, 2.95);
  assert.ok(hit !== null && hit.dist < 2.95, `Expected 3D raycast to hit door leaf across span, got ${JSON.stringify(hit)}`);

  // When door is swung open, raycast against its rotated open leaf still succeeds
  door.openDir = 1;
  door.openAmount = 1;
  door.isOpen = true;
  const openLeaf = getDoorHitboxes(door)[2];
  const openYaw = Math.atan2(-(openLeaf.cx - standX), -(openLeaf.cz - standZ));
  const openHit = raycastDoorLeaf(standX, 1.56, standZ, -Math.sin(openYaw), 0, -Math.cos(openYaw), door, 2.95);
  assert.ok(openHit !== null && openHit.dist < 2.95, `Open door leaf must remain raycast-aimable, got ${JSON.stringify(openHit)}`);
  assert.ok(closestDistanceToDoorLeaf2D(openLeaf.cx, openLeaf.cz, door) < 0.05);
  door.openAmount = 0;
  door.isOpen = false;

  // Player standing behind a solid wall tile must NOT aim/interact through the wall
  const player = createInitialPlayer();
  player.floor = 0;
  const wallBoxPos = gridToWorld(0, 0);
  const behindWallHit = raycastDoorLeaf(wallBoxPos.x, 1.56, wallBoxPos.z, 1, 0, 0, door, 2.95);
  assert.equal(behindWallHit, null, 'Door behind solid walls must be rejected by wall occlusion');

  // Strict 1.0s cooldown on door toggle
  player.x = standX;
  player.z = standZ;
  player.floor = door.floor;
  player.yaw = hitYaw;
  const stalker = createInitialStalker();
  const fuses = createInitialFuses('normal', () => 0.5);
  const lockers = createInitialLockers();
  const notes = createInitialNotes();

  const openRes = applyInteraction(
    { kind: 'door', id: door.id, prompt: 'Открыть дверь' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal'
  );
  assert.equal(openRes.soundEvent, 'door');
  assert.equal(door.isOpen, true);
  assert.ok((door.cooldownTimer ?? 0) >= 0.99);

  // Rapid spam within < 1s must be ignored and leave isOpen unchanged
  stepDoorCooldowns(doors, 0.45);
  const spamRes = applyInteraction(
    { kind: 'door', id: door.id, prompt: 'Закрыть дверь' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal'
  );
  assert.equal(spamRes.soundEvent, undefined);
  assert.equal(door.isOpen, true, 'Rapid interaction inside 1.0s cooldown must not toggle door');

  // After full 1.0s cooldown expires, door closes cleanly
  stepDoorCooldowns(doors, 0.6);
  assert.equal(door.cooldownTimer, 0);
  const closeRes = applyInteraction(
    { kind: 'door', id: door.id, prompt: 'Закрыть дверь' },
    player,
    stalker,
    fuses,
    notes,
    doors,
    lockers,
    [],
    'normal'
  );
  assert.equal(closeRes.soundEvent, 'door');
  assert.equal(door.isOpen, false);
});

test('two-stage keycard reader enforces Night 1-3 rules without allowing inventory bypass', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const lockers = createInitialLockers();
  const notes = createInitialNotes();
  const stalker = createInitialStalker();

  // Night 1 (0 keycards): breaker alone unlocks airlock exit
  const ch1 = getChapterConfig(1);
  assert.equal(getRequiredKeycards(ch1), 0);
  const p1 = createInitialPlayer();
  p1.x = EXIT_BULKHEAD_POS.interactX;
  p1.z = EXIT_BULKHEAD_POS.interactZ;
  p1.yaw = Math.PI;
  p1.breakerPowered = true;
  const night1Exit = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    p1,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch1 }
  );
  assert.equal(night1Exit.escaped, true);

  // Night 2 (1 keycard): held card alone blocks exit until scanned at airlock_reader
  const ch2 = getChapterConfig(2);
  assert.equal(getRequiredKeycards(ch2), 1);
  const p2 = createInitialPlayer();
  p2.x = AIRLOCK_READER_POS.x;
  p2.z = AIRLOCK_READER_POS.z - 1.2;
  p2.yaw = Math.PI;
  p2.keycardsHeld = ['card_vent'];

  // Unpowered reader rejects card application
  const unpoweredScan = applyInteraction(
    { kind: 'airlock_reader', id: 'airlock_reader', prompt: 'Reader' },
    p2,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(unpoweredScan.soundEvent, 'locked');
  assert.equal(p2.keycardsApplied.length, 0);

  // Powered, but still not scanned -> exit blocked
  p2.breakerPowered = true;
  const night2Blocked = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    p2,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(night2Blocked.escaped, undefined);
  assert.equal(night2Blocked.soundEvent, 'locked');

  // Aim at reader near airlock -> findBestInteractTarget offers airlock_reader
  const targetReader = findBestInteractTarget(
    p2,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(targetReader?.kind, 'airlock_reader');

  // Scan card once -> accepted; duplicate scan without a second distinct card is ignored/blocked
  const acceptRes = applyInteraction(
    { kind: 'airlock_reader', id: 'airlock_reader', prompt: 'Reader' },
    p2,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(acceptRes.soundEvent, 'keycard_accepted');
  assert.deepEqual(p2.keycardsApplied, ['card_vent']);

  const dupScan = applyInteraction(
    { kind: 'airlock_reader', id: 'airlock_reader', prompt: 'Reader' },
    p2,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(dupScan.soundEvent, 'locked');
  assert.equal(p2.keycardsApplied.length, 1);

  const night2Exit = applyInteraction(
    { kind: 'exit', id: 'exit_bulkhead', prompt: 'Exit' },
    p2,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { chapterConfig: ch2 }
  );
  assert.equal(night2Exit.escaped, true);
});

test('monster vent entry, corner clearance, and stairwell multi-floor routing avoid stalling', () => {
  const doors = createInitialDoors(() => 0.5, false);
  const obstacles = { crates: createInitialCrates([], 'normal') };

  // 1) Body-clearance ray rejects corner-clipping diagonals near walls while grid path stays valid
  const corridor = gridToWorld(6, 5);
  const aroundCorner = gridToWorld(4, 3);
  assert.equal(
    hasBodyClearancePath(corridor.x, corridor.z, aroundCorner.x, aroundCorner.z, doors, 0, 0.48, obstacles, false),
    false,
    'Corner shortcut touching wall tile must be rejected'
  );

  // 2) Vent entry aligns smoothly and enters vent tile within ~0.55s without prolonged wall stall
  const ventTiles = getVentTiles();
  const entryVent = ventTiles.find((v) => getTileKind(v.gx + 1, v.gz) === 'floor' || getTileKind(v.gx - 1, v.gz) === 'floor' || getTileKind(v.gx, v.gz + 1) === 'floor' || getTileKind(v.gx, v.gz - 1) === 'floor');
  assert.ok(entryVent, 'Expected floor-adjacent vent entrance');
  let adjFloor = { gx: entryVent!.gx, gz: entryVent!.gz };
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const k = getTileKind(entryVent!.gx + dx, entryVent!.gz + dz);
    if (k === 'floor') {
      adjFloor = { gx: entryVent!.gx + dx, gz: entryVent!.gz + dz };
      break;
    }
  }
  const stalker = createInitialStalker(2, () => 0.5);
  const sPos = gridToWorld(adjFloor.gx, adjFloor.gz);
  const vPos = gridToWorld(entryVent!.gx, entryVent!.gz);
  stalker.floor = 0;
  stalker.x = sPos.x;
  stalker.z = sPos.z;
  stalker.phase = 'hunt';
  stalker.stance = 'bipedal';
  stalker.climbProgress = 0.4; // Verify climb resets cleanly when entering vent

  const player = createInitialPlayer();
  player.floor = 0;
  player.inVent = true;
  player.x = vPos.x;
  player.z = vPos.z;

  for (let i = 0; i < 24; i++) {
    stepStalkerAI(stalker, player, doors, 'normal', 0.05, [], () => 0.5, {
      elapsedSec: 30,
      obstacles,
    });
  }
  assert.equal(stalker.climbProgress, 0, 'Vent approach/crawl must clear wall/ceiling climb');
  assert.ok((stalker.ventEntryBlend ?? 0) > 0.2, `Expected smooth ventEntryBlend ramp, got ${stalker.ventEntryBlend}`);
  assert.ok(Math.hypot(stalker.x - vPos.x, stalker.z - vPos.z) < TILE_SIZE * 0.65, 'Monster must enter vent tile without wall-ram stall');

  // 3) Multi-floor stairwell ascent Floor 0 -> Floor 2 reaches destination without stalling
  const climber = createInitialStalker(2, () => 0.5);
  const startW = gridToWorld(STAIRWELLS[0].gx, STAIRWELLS[0].bottomGz);
  const destP = createInitialPlayer();
  const f2W = gridToWorld(STAIRWELLS[2].gx, STAIRWELLS[2].topGz);
  climber.floor = 0;
  climber.y = getFloorBaseY(0);
  climber.x = startW.x;
  climber.z = startW.z;
  climber.phase = 'investigate';
  climber.targetPos = { x: f2W.x, z: f2W.z };
  climber.targetFloor = 2;
  climber.stateTimer = 30;
  destP.floor = 2;
  destP.y = getFloorBaseY(2);
  destP.x = f2W.x;
  destP.z = f2W.z;

  const stimuli = [{ x: f2W.x, z: f2W.z, floor: 2, radius: 50, priority: 'alarm' as const }];
  for (let i = 0; i < 360; i++) {
    stepStalkerAI(climber, destP, doors, 'normal', 0.05, i === 0 ? stimuli : [], () => 0.5, {
      elapsedSec: 30,
      obstacles,
    });
    if (climber.floor === 2) break;
  }
  assert.equal(climber.floor, 2, 'Stalker must climb stairwell from Floor 0 to Floor 2 cleanly');
});

test('standard screamer staging stays strictly separate from Nights 1-3 exit_intercept sequence', () => {
  // Standard screamer staging: rapid lunge, FOV zoom <= 48, strong edge flash & blood splatter
  const peak = computeJumpscareStaging(0.35, 2.35);
  assert.ok(peak.faceDistance < 0.75, 'Standard screamer must bring skull close to camera');
  assert.ok(peak.fov < 50, 'Standard screamer uses tight telephoto punch FOV');
  assert.ok(peak.edgeFlash > 0.4 && peak.bloodSplatter > 0.5, 'Standard screamer emits crimson flash and blood vignette');

  // Exit intercept sequence: constant 72 FOV, zero blood/flash, 5 phases to Dispatch
  const doors = createInitialDoors(() => 0.5, false, 0, 2);
  const exitSeq = createInitialCaptureSequenceState();
  startCaptureSequence(exitSeq, {
    variant: 'exit_intercept',
    playerX: EXIT_BULKHEAD_POS.interactX,
    playerY: 0,
    playerZ: EXIT_BULKHEAD_POS.interactZ,
    playerFloor: 0,
    playerYaw: Math.PI,
    playerPitch: 0,
    stalkerX: EXIT_BULKHEAD_POS.x,
    stalkerY: 0,
    stalkerZ: EXIT_BULKHEAD_POS.z - 5.8,
    stalkerFloor: 0,
    stalkerYaw: 0,
    doors,
    deathReason: 'Перехват у шлюза.',
  });
  const sample = stepCaptureSequence(exitSeq, 0.04, doors);
  assert.equal(sample.fov, CAPTURE_CONSTANT_FOV);
  assert.equal(sample.jumpscareFlash, 0);
  assert.equal(sample.bloodSplatter, 0);
});

test('Notebook Entries 1-4 preserve 100% verbatim Russian prose from KORPUS_4_COMPLETE_BIOGRAPHY.txt Section 10', () => {
  const bioPath = join(process.cwd(), 'public', 'KORPUS_4_COMPLETE_BIOGRAPHY.txt');
  const rawBio = readFileSync(bioPath, 'utf8').replace(/\r\n/g, '\n');
  // Unwrap hard 85-col line breaks within paragraphs while keeping blank-line paragraph separators
  const normalizedBio = rawBio
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
    .join('\n\n');

  assert.equal(NOTEBOOK_ENTRIES.length, 4);
  assert.equal(getUnlockedNotebookEntries(0).length, 0);
  assert.equal(getUnlockedNotebookEntries(2).length, 2);
  assert.equal(getUnlockedNotebookEntries(4).length, 4);

  for (const entry of NOTEBOOK_ENTRIES) {
    const joined = entry.paragraphs.join('\n\n');
    assert.ok(
      normalizedBio.includes(joined),
      `Notebook ${entry.id} prose must match KORPUS_4_COMPLETE_BIOGRAPHY.txt Section 10 verbatim`
    );
    const pages = paginateNotebookEntry(entry, 760);
    assert.ok(pages.length >= 2, `Notebook ${entry.id} should paginate into multi-page spreads`);
    assert.deepEqual(pages.flat(), [...entry.paragraphs]);
  }
});

test('Post-night cumulative injuries & notebook unlocks apply idempotently and enforce gameplay constraints', () => {
  let save: import('./types').SavedRecords = {
    bestNormalSec: null,
    bestNightmareSec: null,
    completedChapters: [],
    bestChapterSec: {},
    activeChapter: 1,
    hasActiveSave: true,
    injuries: createDefaultInjuryState(),
    injuriesAppliedNights: [],
    unlockedNotebookEntries: 0,
    readNotebookEntries: [],
    removedVentGrates: [],
    muted: false,
    graphics: {
      brightness: 0,
      contrast: 1,
      preset: 'standard',
      qualityPreset: 'medium',
      filmGrain: 0.25,
      chromaticAberration: false,
    },
    audio: { master: 0.8, ambient: 0.8, sfx: 0.8, monster: 0.8 },
  };

  // Night 1 cleared -> handInjured + Entry 1
  save = applyCompletedNightCampaignRewards(save, 1);
  assert.deepEqual(save.injuries, { handInjured: true, eyeInjured: false, legInjured: false });
  assert.equal(save.unlockedNotebookEntries, 1);
  // Idempotent repeat of Night 1
  save = applyCompletedNightCampaignRewards(save, 1);
  assert.deepEqual(save.injuriesAppliedNights, [1]);
  assert.equal(save.unlockedNotebookEntries, 1);

  // Night 2 cleared -> +eyeInjured + Entry 2
  save = applyCompletedNightCampaignRewards(save, 2);
  assert.deepEqual(save.injuries, { handInjured: true, eyeInjured: true, legInjured: false });
  assert.equal(save.unlockedNotebookEntries, 2);

  // Night 3 cleared -> +legInjured + Entry 3
  save = applyCompletedNightCampaignRewards(save, 3);
  assert.deepEqual(save.injuries, { handInjured: true, eyeInjured: true, legInjured: true });
  assert.equal(save.unlockedNotebookEntries, 3);

  // Night 4 cleared -> no new injury + Entry 4
  save = applyCompletedNightCampaignRewards(save, 4);
  assert.deepEqual(save.injuries, { handInjured: true, eyeInjured: true, legInjured: true });
  assert.equal(save.unlockedNotebookEntries, 4);

  // New Game clean reset clears all campaign injuries, notebook & removed grates
  const reset = resetCampaignSaveState({ ...save, removedVentGrates: ['grate_foo'], readNotebookEntries: ['entry_1'] });
  assert.deepEqual(reset.injuries, { handInjured: false, eyeInjured: false, legInjured: false });
  assert.equal(reset.unlockedNotebookEntries, 0);
  assert.deepEqual(reset.readNotebookEntries, []);
  assert.deepEqual(reset.removedVentGrates, []);

  const mkItem = (id: string, kind: 'sandwich' | 'energy_drink' | 'bottle' | 'battery') => ({
    id,
    kind,
    label: id,
    shortLabel: id,
  });

  // 1) Hand injury caps inventory to 4 items while never deleting an existing 5th item
  const pHand = createInitialPlayer({ handInjured: true });
  assert.equal(getEffectiveMaxInventorySlots(pHand), HAND_INJURED_MAX_INVENTORY_SLOTS);
  assert.equal(addInventoryItem(pHand.inventory, mkItem('bat1', 'battery'), getEffectiveMaxInventorySlots(pHand)).added, true);
  assert.equal(addInventoryItem(pHand.inventory, mkItem('s1', 'sandwich'), getEffectiveMaxInventorySlots(pHand)).added, true);
  assert.equal(addInventoryItem(pHand.inventory, mkItem('e1', 'energy_drink'), getEffectiveMaxInventorySlots(pHand)).added, true);
  assert.equal(countInventoryItems(pHand.inventory), 4);
  const blockedFifth = addInventoryItem(pHand.inventory, mkItem('b1', 'bottle'), getEffectiveMaxInventorySlots(pHand));
  assert.equal(blockedFifth.added, false);
  assert.equal(countInventoryItems(pHand.inventory), 4);

  // Pre-existing item in slot 5 survives hand injury intact and stays usable
  const pLegacy = createInitialPlayer({ handInjured: false });
  addInventoryItem(pLegacy.inventory, mkItem('l1', 'battery'));
  addInventoryItem(pLegacy.inventory, mkItem('l2', 'battery'));
  addInventoryItem(pLegacy.inventory, mkItem('l3', 'battery'));
  addInventoryItem(pLegacy.inventory, mkItem('l4', 'sandwich'));
  assert.equal(countInventoryItems(pLegacy.inventory), 5);
  pLegacy.handInjured = true;
  assert.ok(pLegacy.inventory[4]?.kind === 'sandwich');
  assert.equal(addInventoryItem(pLegacy.inventory, mkItem('l5', 'bottle'), getEffectiveMaxInventorySlots(pLegacy)).added, false);

  // 2) Leg injury doubles sprint drain and halves stamina regen without affecting battery drain
  const pHealthy = createInitialPlayer({ legInjured: false });
  const pLeg = createInitialPlayer({ legInjured: true });
  pHealthy.flashlightOn = true;
  pLeg.flashlightOn = true;
  stepPlayerSurvival(pHealthy, { moving: true, wantsSprint: true, wantsCrouch: false, wantsCrank: false, stalkerDistance: 20, dt: 1.0, difficulty: 'normal' });
  stepPlayerSurvival(pLeg, { moving: true, wantsSprint: true, wantsCrouch: false, wantsCrank: false, stalkerDistance: 20, dt: 1.0, difficulty: 'normal' });
  const healthyDrain = 100 - pHealthy.stamina;
  const legDrain = 100 - pLeg.stamina;
  assert.ok(Math.abs(legDrain - healthyDrain * 2) < 0.05, `Expected leg drain 2x (${healthyDrain * 2}), got ${legDrain}`);
  assert.ok(Math.abs(pHealthy.battery - pLeg.battery) < 0.001, 'Leg injury must not affect flashlight battery');

  const healthyRegenStart = pHealthy.stamina;
  const legRegenStart = pLeg.stamina;
  stepPlayerSurvival(pHealthy, { moving: false, wantsSprint: false, wantsCrouch: false, wantsCrank: false, stalkerDistance: 20, dt: 1.0, difficulty: 'normal' });
  stepPlayerSurvival(pLeg, { moving: false, wantsSprint: false, wantsCrouch: false, wantsCrank: false, stalkerDistance: 20, dt: 1.0, difficulty: 'normal' });
  const healthyGain = pHealthy.stamina - healthyRegenStart;
  const legGain = pLeg.stamina - legRegenStart;
  assert.ok(Math.abs(legGain - healthyGain * 0.5) < 0.05, `Expected leg regen 0.5x (${healthyGain * 0.5}), got ${legGain}`);
});

test('Ventilation grates block both player and monster until linked door unlocks and player manually removes grate', () => {
  const doors = createInitialDoors(() => 0.5, true, 3, 2);
  const lockedDoors = doors.filter((d) => d.locked);
  assert.equal(lockedDoors.length, 3);

  const grates = createInitialVentGrates(doors);
  assert.ok(grates.length >= 2, 'Locked rooms must generate linked ventilation grates');
  for (const g of grates) {
    assert.equal(g.removed, false);
    assert.equal(isVentBlockedByGrate(g.floor, g.gx, g.gz, grates), true);
  }

  // Test first active grate (e.g. Medbay or Collector)
  const g0 = grates[0];
  const linkedDoor = doors.find((d) => d.id === g0.linkedDoorId)!;
  assert.equal(linkedDoor.locked, true);

  // 1) Monster cannot path through blocked vent tile
  const vW = gridToWorld(g0.gx, g0.gz);
  const adjX = g0.axis === 'ns' ? vW.x : vW.x - TILE_SIZE * 0.6;
  const adjZ = g0.axis === 'ns' ? vW.z - TILE_SIZE * 0.6 : vW.z;
  assert.equal(
    hasBodyClearancePath(adjX, adjZ, vW.x, vW.z, doors, g0.floor, 0.44, { ventGrates: grates }, false),
    false,
    'Blocked vent grate must reject monster routing'
  );

  // 2) Player cannot enter vent tile while grate is attached, nor remove grate while door is locked
  const player = createInitialPlayer();
  player.floor = g0.floor;
  player.x = adjX;
  player.z = adjZ;
  player.yaw = Math.atan2(-(vW.x - adjX), -(vW.z - adjZ));
  const stalker = createInitialStalker();
  const notes = createInitialNotes();
  const lockers = createInitialLockers();

  const lockedAttempt = applyInteraction(
    { kind: 'vent_grate', id: g0.id, prompt: 'Снять решётку' },
    player,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { ventGrates: grates }
  );
  assert.equal(lockedAttempt.soundEvent, 'locked');
  assert.equal(g0.removed, false);

  // 3) Unlocking the linked door must NOT auto-open the grate!
  linkedDoor.locked = false;
  assert.equal(g0.removed, false, 'Unlocking room door must leave vent grate bolted until manually removed');
  assert.equal(isVentBlockedByGrate(g0.floor, g0.gx, g0.gz, grates), true);

  // 4) Manual [E] interaction removes the grate and opens vent access for both player & monster
  const target = findBestInteractTarget(player, [], notes, doors, lockers, [], 'normal', { ventGrates: grates });
  assert.equal(target?.kind, 'vent_grate');
  const removeRes = applyInteraction(
    target!,
    player,
    stalker,
    [],
    notes,
    doors,
    lockers,
    [],
    'normal',
    { ventGrates: grates }
  );
  assert.equal(removeRes.soundEvent, 'grate_remove');
  assert.equal(removeRes.removedVentGrateId, g0.id);
  assert.equal(g0.removed, true);
  assert.equal(isVentBlockedByGrate(g0.floor, g0.gx, g0.gz, grates), false);
});

test('Dispatch bed + nightstand coordinates sit cleanly inside Floor 0 Dispatch and steel key material uses weathered iron (no gold)', () => {
  const dispatchBedTile = getTileKind(Math.round(DISPATCH_BED_POS.x / TILE_SIZE), Math.round(DISPATCH_BED_POS.z / TILE_SIZE));
  assert.equal(dispatchBedTile, 'floor');
  const wakeTile = getTileKind(Math.round(DISPATCH_BED_WAKE_POS.x / TILE_SIZE), Math.round(DISPATCH_BED_WAKE_POS.z / TILE_SIZE));
  assert.equal(wakeTile, 'floor');
  assert.ok(Math.hypot(DISPATCH_BED_POS.x - DISPATCH_NIGHTSTAND_POS.x, DISPATCH_BED_POS.z - DISPATCH_NIGHTSTAND_POS.z) < 1.8);
  assert.ok(VENT_GRATE_LINKS.length === 6);

  const propsSource = readFileSync(join(process.cwd(), 'src', 'engine', 'industrialProps.ts'), 'utf8');
  assert.equal(propsSource.includes('0xcfa34b'), false, 'Old gold key color must not exist in industrialProps.ts');
});









