import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBrowAlpha,
  browAlphaFromLuma,
  eyeIrisRadiusUv,
  restoreEyeTexturePixels,
  shouldHideLashTexture,
} from './characterMaterials.ts';

test('near-black eyelash atlases are treated as unusable cards', () => {
  assert.equal(shouldHideLashTexture(3), true);
  assert.equal(shouldHideLashTexture(40), false);
});

test('eyebrow black background becomes transparent while strands stay visible', () => {
  assert.equal(browAlphaFromLuma(2), 0);
  assert.ok(browAlphaFromLuma(30) > 200);
  const src = new Uint8ClampedArray([0, 0, 0, 255, 40, 32, 28, 255]);
  const out = applyBrowAlpha(src);
  assert.equal(out[3], 0);
  assert.ok(out[7] > 200);
});

test('eye restore paints opaque ivory sclera and keeps a darker iris', () => {
  const w = 64;
  const h = 64;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 70;
    src[i + 1] = 50;
    src[i + 2] = 42;
    src[i + 3] = 0;
  }
  const paint = (cx: number, cy: number) => {
    for (let y = cy - 3; y <= cy + 3; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        const i = (y * w + x) * 4;
        src[i] = 4;
        src[i + 1] = 3;
        src[i + 2] = 2;
      }
    }
  };
  paint(18, 40);
  paint(46, 20);
  const restored = restoreEyeTexturePixels(src, w, h);
  assert.equal(restored.pupils.length, 2);
  const sclera = (40 * w + 34) * 4;
  assert.ok(restored.data[sclera] > 190);
  assert.ok(restored.data[sclera] < 230);
  assert.equal(restored.data[3], 255);
  assert.ok(restored.data[0] > 180);
  assert.equal(restored.data[sclera + 3], 255);
  const iris = (40 * w + 18) * 4;
  assert.ok(restored.data[iris] < restored.data[sclera] - 40);
});

test('visible iris stays smaller than the cornea UV island so sclera remains visible', () => {
  const hitU = 0.935;
  const hitV = 0.933;
  const samples = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    samples.push({
      u: hitU + Math.cos(angle) * 0.02,
      v: hitV + Math.sin(angle) * 0.02,
      distanceM: 0.007,
    });
  }
  const radius = eyeIrisRadiusUv(hitU, hitV, samples);
  // A 7 mm cornea neighborhood spans about 0.04 UV. The iris must leave ivory around it.
  assert.ok(radius < 0.018, `iris radius ${radius} covers the visible eye`);
  assert.ok(radius > 0.01, `iris radius ${radius} is too small to read`);
});
