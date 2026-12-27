import assert from 'node:assert/strict';
import test from 'node:test';
import { peekCameraPose, seatedCameraPose } from './cameraPose.ts';

test('desktop seated camera stays first-person above the near rail', () => {
  const pose = seatedCameraPose(1920, 1080);
  assert.ok(pose.y > 0.7 && pose.y < 1.05, `camera height ${pose.y}`);
  assert.ok(pose.z > 1.3 && pose.z < 1.8, `camera depth ${pose.z}`);
  assert.ok(pose.lookZ < 0, 'seated look faces the dealer');
});

test('peek looks down at the hero cards without dropping under the table', () => {
  const seated = seatedCameraPose(1920, 1080);
  const peek = peekCameraPose(1920, 1080);
  assert.ok(peek.y > 0.62, `peek camera fell to ${peek.y}`);
  assert.ok(peek.z > 1.2, `peek camera pulled back to ${peek.z}`);
  assert.ok(peek.lookY > 0.04, 'peek look stays above the felt');
  assert.ok(peek.lookZ > seated.lookZ, 'peek glances toward the hero cards');
  assert.ok(peek.lookZ < peek.z - 0.6, 'peek look stays in front of the camera');
});

test('portrait camera sits close enough for the table to fill the tall frame', () => {
  const pose = seatedCameraPose(390, 844);
  assert.ok(pose.z >= 1.28 && pose.z <= 1.55, `portrait camera z ${pose.z}`);
  assert.ok(pose.fov >= 64 && pose.fov <= 76, `portrait fov ${pose.fov}`);
  assert.ok(pose.lookY < 0.2, 'portrait look stays on the felt');
});
