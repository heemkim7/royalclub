import assert from 'node:assert/strict';
import test from 'node:test';
import { HOLDEM3D_PRELOAD_URLS } from './preload.ts';

test('holdem preload stays on table assets and skips character models', () => {
  assert.equal(HOLDEM3D_PRELOAD_URLS.some((url) => url.includes('/cast/')), false);
  assert.equal(HOLDEM3D_PRELOAD_URLS.some((url) => url.includes('fp_hands')), false);
  assert.equal(HOLDEM3D_PRELOAD_URLS.some((url) => url.includes('opp_')), false);
  assert.ok(HOLDEM3D_PRELOAD_URLS.includes('/3d/glb/casino_env.glb'));
  assert.ok(HOLDEM3D_PRELOAD_URLS.includes('/3d/glb/props.glb'));
});
