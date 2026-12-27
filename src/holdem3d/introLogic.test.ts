import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveIntroPlayback, stageAfterIntroFade } from './introLogic.ts';

test('the lobby opens on the exterior still with a short push-in', () => {
  const plan = resolveIntroPlayback({ videoAvailable: true, reducedMotion: false });
  assert.equal(plan.kind, 'still-push');
  assert.equal(plan.src, '/3d/video/intro_poster.webp');
  assert.ok(plan.pushMs >= 1800 && plan.pushMs <= 2800);
});

test('mobile viewports use the same lightweight lobby still', () => {
  const plan = resolveIntroPlayback({ videoAvailable: true, reducedMotion: false, mobile: true });
  assert.equal(plan.kind, 'still-push');
  assert.equal(plan.src, '/3d/video/intro_poster.webp');
});

test('reduced motion skips the push-in and holds the still', () => {
  const plan = resolveIntroPlayback({ videoAvailable: false, reducedMotion: true });
  assert.equal(plan.kind, 'still-hold');
});

test('intro crossfade lands on the floor unless the player already joined', () => {
  assert.equal(stageAfterIntroFade('intro'), 'floor');
  assert.equal(stageAfterIntroFade('floor'), 'floor');
  assert.equal(stageAfterIntroFade('loading'), 'loading');
  assert.equal(stageAfterIntroFade('sitting'), 'sitting');
  assert.equal(stageAfterIntroFade('playing'), 'playing');
});
