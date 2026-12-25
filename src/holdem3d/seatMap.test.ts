import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOLDEM3D_CHARACTER_SEATS,
  HOLDEM3D_CARD_REST_Y,
  HOLDEM3D_TABLE_FELT_Y,
  communityCardAnchor,
  holeCardAnchor,
  mapServerSeatToVisual,
  resolveHoldem3DSeat,
  visualSeatWorld,
} from './seatMap.ts';
import { CARD_LENGTH_M, CARD_WIDTH_M } from './cardPose.ts';

test('local player always maps to visual seat 0 regardless of server seat', () => {
  assert.equal(mapServerSeatToVisual(0, 0, 6), 0);
  assert.equal(mapServerSeatToVisual(3, 3, 6), 0);
  assert.equal(mapServerSeatToVisual(5, 5, 6), 0);
  assert.equal(mapServerSeatToVisual(2, 4, 6), 4);
  assert.equal(mapServerSeatToVisual(0, 4, 6), 2);
});

test('unseated spectator keeps server order with seat 0 as visual origin', () => {
  assert.equal(mapServerSeatToVisual(0, -1, 6), 0);
  assert.equal(mapServerSeatToVisual(4, -1, 6), 4);
});

test('visual seats 1-4 bind to the four opponent characters from the manifest', () => {
  assert.deepEqual(
    HOLDEM3D_CHARACTER_SEATS.map((s) => s.character),
    ['Marcus', 'Elena', 'Minsu', 'Jack']
  );
  const marcus = resolveHoldem3DSeat(1, 0, 6);
  assert.equal(marcus.visualIndex, 1);
  assert.equal(marcus.character, 'Marcus');
  assert.equal(marcus.glb, '/3d/glb/opp_marcus.glb');
  const jack = resolveHoldem3DSeat(4, 0, 6);
  assert.equal(jack.character, 'Jack');
});

test('sixth server seat still gets a world pose when the table is 6-max', () => {
  const extra = resolveHoldem3DSeat(5, 0, 6);
  assert.equal(extra.visualIndex, 5);
  assert.equal(extra.character, null);
  const pose = visualSeatWorld(5);
  assert.equal(pose.position.length, 3);
  assert.ok(Number.isFinite(pose.position[0]));
});

test('felt height matches the casino_env Table_Felt mesh', () => {
  assert.equal(HOLDEM3D_TABLE_FELT_Y, 0.76);
});

test('local hole cards sit just in front of the near rail, opponents in front of their seats', () => {
  const local = holeCardAnchor(0);
  // Camera sits at z=1.26; cards belong near the rail, about 25–35 cm onto the felt.
  assert.ok(local[2] > 0.30 && local[2] < 0.40);
  assert.ok(Math.abs(local[1] - HOLDEM3D_CARD_REST_Y) < 1e-6);
  assert.ok(HOLDEM3D_CARD_REST_Y > HOLDEM3D_TABLE_FELT_Y);
  const marcus = holeCardAnchor(1);
  assert.ok(marcus[0] < -0.28 && marcus[0] > -0.7);
  assert.ok(marcus[2] < -0.05 && marcus[2] > -0.32);
  const jack = holeCardAnchor(4);
  assert.ok(jack[0] > 0.28 && jack[0] < 0.7);
  const extra = holeCardAnchor(5);
  assert.ok(extra[0] > 0.22 && extra[0] < 0.62);
  assert.ok(extra[2] > 0.08 && extra[2] < 0.36);
  const board0 = communityCardAnchor(0);
  const board1 = communityCardAnchor(1);
  const gap = board1[0] - board0[0];
  assert.ok(gap > CARD_WIDTH_M && gap < CARD_WIDTH_M + 0.02);
  assert.ok(Math.abs(marcus[2] - board0[2]) > 0.08);
  assert.ok(board0[2] < 0.0);
  assert.ok(local[2] - board0[2] > 0.35);
  assert.ok(CARD_LENGTH_M < 0.1);
});

test('deal clip follows table side: player, left, right', () => {
  assert.equal(resolveHoldem3DSeat(0, 0, 6).dealClip, 'deal_player');
  assert.equal(resolveHoldem3DSeat(1, 0, 6).dealClip, 'deal_left');
  assert.equal(resolveHoldem3DSeat(2, 0, 6).dealClip, 'deal_left');
  assert.equal(resolveHoldem3DSeat(3, 0, 6).dealClip, 'deal_right');
  assert.equal(resolveHoldem3DSeat(4, 0, 6).dealClip, 'deal_right');
});
