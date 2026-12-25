import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveIntroPlayback, stageAfterIntroFade } from './introLogic.ts';

test('plays intro.mp4 when the cinematic file is present', () => {
  const plan = resolveIntroPlayback({ videoAvailable: true, reducedMotion: false });
  assert.equal(plan.kind, 'video');
  assert.equal(plan.src, '/3d/video/intro.mp4');
});

test('mobile viewports use the lighter 720p intro encode', () => {
  const plan = resolveIntroPlayback({ videoAvailable: true, reducedMotion: false, mobile: true });
  assert.equal(plan.kind, 'video');
  assert.equal(plan.src, '/3d/video/intro_mobile.mp4');
});

test('falls back to the floor still with a camera push-in when video is missing', () => {
  const plan = resolveIntroPlayback({ videoAvailable: false, reducedMotion: false });
  assert.equal(plan.kind, 'still-push');
  assert.equal(plan.src, '/3d/stills/floor_join_table3_1080p.webp');
  assert.ok(plan.pushMs >= 2400);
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
