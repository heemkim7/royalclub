import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cardRestRotationX,
  communityCardTilt,
  holeCardTilt,
  squeezeCardLift,
  squeezePeelRotationX,
} from './cardPose.ts';

test('face-down cards keep the back toward the camera with a readable tilt', () => {
  const rot = cardRestRotationX(false, 0.86);
  assert.ok(rot > 0);
  assert.ok(Math.abs(rot - 0.86) < 1e-9);
});

test('face-up cards flip so the printed face tilts toward the seat camera', () => {
  const rot = cardRestRotationX(true, 0.88);
  assert.ok(rot > Math.PI);
  assert.ok(Math.abs(rot - (Math.PI + 0.88)) < 1e-9);
});

test('community cards stay tilted toward the seat without covering the hole cards', () => {
  assert.ok(communityCardTilt() > 0.5 && communityCardTilt() < 0.75);
  assert.ok(holeCardTilt(true, true) > holeCardTilt(true, false));
});

test('squeeze lift raises cards toward the camera instead of dropping them under the felt', () => {
  const rest = squeezeCardLift(0);
  const peeled = squeezeCardLift(0.7);
  assert.ok(rest.y > 0.02);
  assert.ok(peeled.y > rest.y);
  assert.ok(peeled.z > rest.z);
});

test('squeeze peel rotates hole cards from the back toward the printed face', () => {
  const tilt = holeCardTilt(true, true);
  const rest = squeezePeelRotationX(0, tilt);
  const early = squeezePeelRotationX(0.22, tilt);
  const mid = squeezePeelRotationX(0.55, tilt);
  const open = squeezePeelRotationX(1, tilt);
  assert.ok(Math.abs(rest - cardRestRotationX(false, tilt)) < 1e-9);
  assert.ok(Math.abs(early - cardRestRotationX(false, tilt)) < 0.25);
  assert.ok(mid > Math.PI);
  assert.ok(Math.abs(open - cardRestRotationX(true, tilt)) < 1e-9);
});

test('squeeze peel keeps printed ranks upright once the face turns toward the camera', () => {
  const tilt = holeCardTilt(true, true);
  const faceUp = cardRestRotationX(true, tilt);
  // 40 px of a 90 px drag is peel ≈ 0.44: ranks are visible, so they must already
  // sit in the same upright face-up pose as a tap reveal.
  const visible = squeezePeelRotationX(0.44, tilt);
  assert.ok(visible > Math.PI);
  assert.ok(Math.abs(visible - faceUp) < 0.2);
});
