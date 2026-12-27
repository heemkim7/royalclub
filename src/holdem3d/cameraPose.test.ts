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

test('portrait camera fills the tall frame while keeping the side seats', () => {
  const pose = seatedCameraPose(390, 844);
  // Closer than the old 1.72 m seat so the table fills the tall frame and the
  // near rail sits just above the action row instead of leaving a floor gap.
  assert.ok(pose.z >= 1.15 && pose.z <= 1.4, `portrait camera z ${pose.z}`);
  assert.ok(pose.fov >= 82 && pose.fov <= 94, `portrait fov ${pose.fov}`);
  assert.ok(pose.y >= 0.58 && pose.y <= 0.8, `portrait camera height ${pose.y}`);
  assert.ok(pose.lookY <= 0.08, 'portrait look stays down on the table');
});
