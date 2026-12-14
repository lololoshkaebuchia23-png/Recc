import test from 'node:test';
import assert from 'node:assert/strict';
import { BREAKER_PANEL_POS, EXIT_BULKHEAD_POS } from './bunkerMap';
import { CoopRoomManager } from './coopRoom';
import { MAX_COOP_PLAYERS } from './coopTypes';

test('co-op lobby supports up to 4 players and rejects a 5th player', () => {
  const mgr = new CoopRoomManager(() => 0.42);
  const created = mgr.createRoom('p1', 'Морозов', 'normal');
  const code = created.lobby.roomCode;
  assert.equal(code.length, 4);
  assert.equal(created.lobby.members.length, 1);
  assert.equal(created.lobby.hostId, 'p1');

  const j2 = mgr.joinRoom('p2', code, 'Волков');
  const j3 = mgr.joinRoom('p3', code, 'Соколов');
  const j4 = mgr.joinRoom('p4', code, 'Орлова');
  assert.equal(j2.ok, true);
  assert.equal(j3.ok, true);
  assert.equal(j4.ok, true);
  if (j4.ok) {
    assert.equal(j4.lobby.members.length, MAX_COOP_PLAYERS);
  }

  const j5 = mgr.joinRoom('p5', code, 'Лишний');
  assert.equal(j5.ok, false);

  // Host leaves -> host transfers cleanly to next player
  const left = mgr.leaveRoom('p1');
  assert.ok(left && left.lobby);
  assert.equal(left.lobby.members.length, 3);
  assert.equal(left.lobby.hostId, 'p2');
});

test('co-op match shares randomized fuses & crates, prevents duplicate pickups, installs 1 fuse per hold, and completes escape', () => {
  let seed = 19;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const mgr = new CoopRoomManager(rng);
  const created = mgr.createRoom('p1', 'Игрок 1', 'normal');
  const code = created.lobby.roomCode;
  mgr.joinRoom('p2', code, 'Игрок 2');

  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const init1 = started.perPlayerInit.get('p1')!;
  const init2 = started.perPlayerInit.get('p2')!;
  assert.equal(init1.requiredFuses, 4);
  assert.equal(init1.fuses.length, 4);
  assert.deepEqual(
    init1.fuses.map((f) => [f.id, f.gx, f.gz]),
    init2.fuses.map((f) => [f.id, f.gx, f.gz])
  );
  assert.ok(init1.crates.length >= 12);
  assert.deepEqual(
    init1.crates.map((c) => [c.id, c.hasBattery]),
    init2.crates.map((c) => [c.id, c.hasBattery])
  );

  const room = started.room;

  // Test atomic crate opening + battery collection in co-op
  const fullCrate = room.crates.find((c) => c.hasBattery)!;
  mgr.updatePlayerPose('p1', {
    x: fullCrate.x,
    z: fullCrate.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });
  mgr.updatePlayerPose('p2', {
    x: fullCrate.x,
    z: fullCrate.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });

  const openCrateRes = mgr.handleInteraction('p1', 'crate', fullCrate.id);
  assert.ok(openCrateRes && openCrateRes.events.some((e) => e.kind === 'crate_opened'));
  const takeBat1 = mgr.handleInteraction('p1', 'crate', fullCrate.id);
  const takeBat2 = mgr.handleInteraction('p2', 'crate', fullCrate.id);
  assert.ok(takeBat1 && takeBat1.events.some((e) => e.kind === 'crate_battery_taken'));
  assert.ok(takeBat2 && takeBat2.events.length === 0, 'Duplicate battery pickup from crate must be rejected');

  // Player 1 & Player 2 both stand near fuse 0 and try to pick it up -> only first succeeds (atomic!)
  const f0 = room.fuses[0];
  mgr.updatePlayerPose('p1', {
    x: f0.x,
    z: f0.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });
  mgr.updatePlayerPose('p2', {
    x: f0.x,
    z: f0.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });

  const pick1 = mgr.handleInteraction('p1', 'fuse', f0.id);
  const pick2 = mgr.handleInteraction('p2', 'fuse', f0.id);
  assert.ok(pick1 && pick1.events.some((e) => e.kind === 'fuse_taken'));
  assert.ok(pick2 && pick2.events.length === 0, 'Duplicate pickup of same fuse must be rejected');

  // If Player 1 disconnects while carrying fuse 0, fuse 0 drops back on the floor so Player 2 can finish!
  const left = mgr.leaveRoom('p1');
  assert.ok(left && left.droppedFusesEvent && left.droppedFusesEvent.kind === 'fuse_dropped');
  assert.equal(room.fuses[0].collected, false);

  // Player 2 collects all 4 fuses, installs them one by one into breaker, powers airlock, and escapes!
  for (const f of room.fuses) {
    mgr.updatePlayerPose('p2', {
      x: f.x,
      z: f.z,
      yaw: 0,
      pitch: 0,
      eyeHeight: 1.66,
      flashlightOn: true,
      isCrouching: false,
      isSprinting: false,
      hidingLockerId: null,
      noiseLevel: 0.1,
      noiseRadius: 3,
      readingNote: false,
    });
    const res = mgr.handleInteraction('p2', 'fuse', f.id);
    assert.ok(res && res.events.some((e) => e.kind === 'fuse_taken'));
  }

  mgr.updatePlayerPose('p2', {
    x: BREAKER_PANEL_POS.x,
    z: BREAKER_PANEL_POS.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });

  // Each completed breaker hold installs exactly 1 fuse (4th fuse automatically powers the airlock!)
  for (let i = 1; i <= 4; i++) {
    const inst = mgr.handleInteraction('p2', 'breaker', 'main_breaker');
    assert.ok(inst);
    assert.strictEqual(room.fusesInstalled, i);
    assert.strictEqual(room.breakerPowered, i === 4);
  }

  mgr.updatePlayerPose('p2', {
    x: EXIT_BULKHEAD_POS.x,
    z: EXIT_BULKHEAD_POS.z,
    yaw: 0,
    pitch: 0,
    eyeHeight: 1.66,
    flashlightOn: true,
    isCrouching: false,
    isSprinting: false,
    hidingLockerId: null,
    noiseLevel: 0.1,
    noiseRadius: 3,
    readingNote: false,
  });
  const esc = mgr.handleInteraction('p2', 'exit', 'exit_bulkhead');
  assert.ok(esc && esc.ended && esc.ended.outcome === 'escaped');
});

test('co-op hard (nightmare) mode spawns 8 fuses and requires all 8 to power airlock', () => {
  const mgr = new CoopRoomManager(() => 0.33);
  mgr.createRoom('p1', 'Командир', 'nightmare');
  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const init = started.perPlayerInit.get('p1')!;
  assert.equal(init.requiredFuses, 8);
  assert.equal(init.fuses.length, 8);
});

test('co-op syncs player skins in lobby/match and sends delta-only door ticks when unchanged', () => {
  const mgr = new CoopRoomManager(() => 0.42);
  const created = mgr.createRoom('p1', 'Инженер', 'normal', 'hazmat');
  const code = created.lobby.roomCode;
  assert.equal(created.lobby.members[0].skin, 'hazmat');

  const joined = mgr.joinRoom('p2', code, 'Доктор', 'medic');
  assert.equal(joined.ok, true);
  if (joined.ok) {
    assert.equal(joined.lobby.members[1].skin, 'medic');
  }

  // Live skin switch inside lobby
  const updatedLobby = mgr.setSkin('p2', 'security');
  assert.ok(updatedLobby);
  assert.equal(updatedLobby.members.find((m) => m.id === 'p2')?.skin, 'security');

  const started = mgr.startMatch('p1');
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const init = started.perPlayerInit.get('p1')!;
  assert.equal(init.players.find((p) => p.id === 'p1')?.skin, 'hazmat');
  assert.equal(init.players.find((p) => p.id === 'p2')?.skin, 'security');

  // First world tick with no door changes sends empty delta doors array (optimized bandwidth!)
  const tick1 = mgr.stepRoom(started.room, 0.066);
  assert.equal(tick1.tick.doors.length, 0, 'Unchanged doors must not be re-broadcast every tick');

  // Toggling a door sends ONLY that changed door in the next tick!
  const door = started.room.doors[0];
  door.isOpen = !door.isOpen;
  const tick2 = mgr.stepRoom(started.room, 0.066);
  assert.equal(tick2.tick.doors.length, 1);
  assert.equal(tick2.tick.doors[0].id, door.id);

  // Subsequent tick without door change sends 0 doors again
  const tick3 = mgr.stepRoom(started.room, 0.066);
  assert.equal(tick3.tick.doors.length, 0);
});

