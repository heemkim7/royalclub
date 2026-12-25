import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOLDEM3D_CHARACTER_SEATS,
  mapServerSeatToVisual,
  resolveHoldem3DSeat,
  visualSeatWorld,
} from './seatMap.ts';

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

test('deal clip follows table side: player, left, right', () => {
  assert.equal(resolveHoldem3DSeat(0, 0, 6).dealClip, 'deal_player');
  assert.equal(resolveHoldem3DSeat(1, 0, 6).dealClip, 'deal_left');
  assert.equal(resolveHoldem3DSeat(2, 0, 6).dealClip, 'deal_left');
  assert.equal(resolveHoldem3DSeat(3, 0, 6).dealClip, 'deal_right');
  assert.equal(resolveHoldem3DSeat(4, 0, 6).dealClip, 'deal_right');
});
