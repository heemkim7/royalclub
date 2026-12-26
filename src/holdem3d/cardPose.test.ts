import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CARD_LENGTH_M,
  CARD_THICKNESS_M,
  CARD_WIDTH_M,
  CARD_TEMPLATE_LENGTH_M,
  CARD_TEMPLATE_WIDTH_M,
  cardMeshScale,
  cardRestRotationX,
  squeezeHingeAngle,
  squeezeHingePose,
  squeezeRevealPose,
  squeezeBendY,
  flattenedCardY,
} from './cardPose.ts';

test('playing cards use real poker size in metres', () => {
  assert.equal(CARD_WIDTH_M, 0.0635);
  assert.equal(CARD_LENGTH_M, 0.0889);
  assert.equal(CARD_THICKNESS_M, 0.0003);
  const scale = cardMeshScale();
  assert.ok(Math.abs(CARD_TEMPLATE_WIDTH_M * scale.x - CARD_WIDTH_M) < 1e-6);
  assert.ok(Math.abs(CARD_TEMPLATE_LENGTH_M * scale.z - CARD_LENGTH_M) < 1e-6);
  assert.ok(scale.x < 1.05 && scale.z < 1.05);
});

test('resting cards lie flat on the felt', () => {
  assert.equal(cardRestRotationX(false), 0);
  assert.equal(cardRestRotationX(true), Math.PI);
});

test('squeeze hinges the far edge toward the camera around the near edge', () => {
  assert.equal(squeezeHingeAngle(0), 0);
  const mid = squeezeHingeAngle(0.5);
  const full = squeezeHingeAngle(1);
  assert.ok(mid > 0.2 && mid < 0.45);
  assert.ok(full >= (35 * Math.PI) / 180 && full <= (45 * Math.PI) / 180);
  const rest = squeezeHingePose(0, 0.4);
  const peeled = squeezeHingePose(1, 0.4);
  assert.equal(rest.rotationX, 0);
  assert.ok(peeled.rotationX > 0.6);
  // Near edge stays on the felt: centre shifts toward the camera as the far edge lifts.
  assert.ok(peeled.z > rest.z);
  assert.ok(peeled.y > rest.y);
});

test('squeeze turns the face toward the camera while the far edge stays lifted', () => {
  const rest = squeezeRevealPose(0, 0.4);
  const mid = squeezeRevealPose(0.45, 0.4);
  const full = squeezeRevealPose(1, 0.4);
  assert.equal(rest.faceUp, false);
  assert.equal(rest.rotationX, 0);
  assert.equal(mid.faceUp, true);
  assert.equal(full.faceUp, true);
  // Face-up base is PI; hinging adds at most 45 degrees so the printed face
  // tilts toward the seated camera instead of turning edge-on.
  assert.ok(full.rotationX >= Math.PI + (35 * Math.PI) / 180);
  assert.ok(full.rotationX <= Math.PI + (45 * Math.PI) / 180);
  assert.ok(mid.rotationX > Math.PI && mid.rotationX < full.rotationX);
  assert.ok(full.y > rest.y);
  // Near edge stays planted: centre rises by half the lifted span.
  const half = CARD_LENGTH_M / 2;
  const nearY = full.y - Math.sin(full.rotationX - Math.PI) * half;
  assert.ok(Math.abs(nearY - 0.0004) < 1e-6);
});

test('resting card faces flatten to the real 0.3 mm stock', () => {
  assert.equal(flattenedCardY(true), -CARD_THICKNESS_M / 2);
  assert.equal(flattenedCardY(false), CARD_THICKNESS_M / 2);
  assert.ok(Math.abs(flattenedCardY(false) - flattenedCardY(true) - CARD_THICKNESS_M) < 1e-9);
});

test('squeeze bend follows drag progress and stays flat at rest', () => {
  assert.equal(squeezeBendY(0.024, -0.0003, 0), -0.0003);
  assert.ok(Math.abs(squeezeBendY(0.024, -0.0003, 1) - 0.024) < 1e-9);
  const mid = squeezeBendY(0.024, -0.0003, 0.5);
  assert.ok(mid > 0.01 && mid < 0.014);
});
