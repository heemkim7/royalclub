import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBrowAlpha,
  browAlphaFromLuma,
  corneaUvFromCap,
  isCorneaUv,
  paintCorneaEyes,
  restoreEyeTexture,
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

test('cornea cap UVs land on the shared MakeHuman eye island', () => {
  const samples = [
    { u: 0.936, v: 0.931, z: 0.012, side: -1 },
    { u: 0.934, v: 0.933, z: 0.0116, side: -1 },
    { u: 0.938, v: 0.929, z: 0.0117, side: -1 },
    { u: 0.935, v: 0.930, z: 0.012, side: 1 },
    { u: 0.933, v: 0.932, z: 0.0115, side: 1 },
    { u: 0.937, v: 0.928, z: 0.0118, side: 1 },
    { u: 0.70, v: 0.30, z: 0.004, side: -1 },
  ];
  const eyes = corneaUvFromCap(samples, 0.002);
  assert.equal(eyes.length, 2);
  for (const eye of eyes) {
    assert.ok(eye.u > 0.92 && eye.u < 0.95);
    assert.ok(eye.v > 0.92 && eye.v < 0.95);
    assert.ok(eye.radiusUv > 0.01 && eye.radiusUv < 0.03);
  }
});

test('painted cornea eyes have ivory sclera, iris, pupil, and a specular highlight', () => {
  const w = 512;
  const h = 512;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 62;
    src[i + 1] = 39;
    src[i + 2] = 23;
    src[i + 3] = 255;
  }
  const painted = paintCorneaEyes(src, w, h, [{ u: 0.935, v: 0.93, radiusUv: 0.018 }]);
  const at = (u: number, v: number) => {
    const x = Math.round(u * (w - 1));
    // Eye maps upload with flipY=false, so glTF v lands on canvas row v.
    const y = Math.round(v * (h - 1));
    const i = (y * w + x) * 4;
    return { r: painted[i], g: painted[i + 1], b: painted[i + 2], a: painted[i + 3] };
  };
  const sclera = at(0.90, 0.93);
  const iris = at(0.935, 0.93);
  const highlight = at(0.935 - 0.002, 0.93 - 0.002);
  assert.equal(sclera.a, 255);
  assert.ok(sclera.r > 210 && sclera.g > 200 && sclera.b > 190, `sclera ${JSON.stringify(sclera)}`);
  assert.ok(iris.r < 90 && iris.g < 70, `pupil/iris ${JSON.stringify(iris)}`);
  assert.ok(highlight.r > 200, `highlight ${JSON.stringify(highlight)}`);
});

test('cornea shell UVs stay on the shared island and eyeball irises stay outside it', () => {
  assert.equal(isCorneaUv(0.935, 0.931), true);
  assert.equal(isCorneaUv(0.706, 0.304), false);
  assert.equal(isCorneaUv(0.290, 0.716), false);
});

test('restored eye maps keep both irises and pupils while sclera turns ivory', () => {
  const w = 256;
  const h = 256;
  const src = new Uint8ClampedArray(w * h * 4);
  const paintDisk = (cx: number, cy: number, r: number, rgb: [number, number, number]) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (Math.hypot(x - cx, y - cy) > r) continue;
        const i = (y * w + x) * 4;
        src[i] = rgb[0];
        src[i + 1] = rgb[1];
        src[i + 2] = rgb[2];
        src[i + 3] = 255;
      }
    }
  };
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 67;
    src[i + 1] = 44;
    src[i + 2] = 26;
    src[i + 3] = 255;
  }
  paintDisk(74, 183, 28, [92, 48, 28]);
  paintDisk(74, 183, 10, [8, 6, 5]);
  paintDisk(181, 78, 28, [92, 48, 28]);
  paintDisk(181, 78, 10, [8, 6, 5]);
  const restored = restoreEyeTexture(src, w, h);
  const at = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return { r: restored[i], g: restored[i + 1], b: restored[i + 2] };
  };
  const sclera = at(20, 20);
  const pupil = at(74, 183);
  const iris = at(74 + 18, 183);
  const highlight = at(74 - 3, 183 - 3);
  assert.ok(sclera.r > 210 && sclera.g > 200 && sclera.b > 190, `sclera ${JSON.stringify(sclera)}`);
  assert.ok(pupil.r < 30 && pupil.g < 24, `pupil ${JSON.stringify(pupil)}`);
  assert.ok(iris.r > 70 && iris.r < 180 && iris.g > 40 && iris.g < 140, `iris ${JSON.stringify(iris)}`);
  assert.ok(iris.r > pupil.r + 40, `iris should read lighter than the pupil ${JSON.stringify(iris)}`);
  assert.ok(highlight.r > 200, `highlight ${JSON.stringify(highlight)}`);
  const otherPupil = at(181, 78);
  assert.ok(otherPupil.r < 30, `second pupil ${JSON.stringify(otherPupil)}`);
});

test('near-black authored irises still restore a coloured ring around the pupil', () => {
  const w = 256;
  const h = 256;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 67;
    src[i + 1] = 44;
    src[i + 2] = 26;
    src[i + 3] = 255;
  }
  const paintDisk = (cx: number, cy: number, r: number) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (Math.hypot(x - cx, y - cy) > r) continue;
        const i = (y * w + x) * 4;
        src[i] = 8;
        src[i + 1] = 6;
        src[i + 2] = 5;
      }
    }
  };
  paintDisk(74, 183, 28);
  paintDisk(181, 78, 28);
  const restored = restoreEyeTexture(src, w, h);
  const at = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return { r: restored[i], g: restored[i + 1], b: restored[i + 2] };
  };
  const pupil = at(74, 183);
  const iris = at(74 + 18, 183);
  const sclera = at(20, 20);
  assert.ok(pupil.r < 30, `pupil ${JSON.stringify(pupil)}`);
  assert.ok(iris.r > pupil.r + 40 && iris.r > 70, `iris ring ${JSON.stringify(iris)}`);
  assert.ok(sclera.r > 210 && sclera.g > 200, `sclera ${JSON.stringify(sclera)}`);
});
