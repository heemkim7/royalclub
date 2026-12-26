import assert from 'node:assert/strict';
import test from 'node:test';
import { differenceAlpha, suppressBurnCard, type MatteState } from './seatMatte.ts';

test('matching plate pixels stay transparent and changed pixels become opaque', () => {
  const width = 24;
  const height = 24;
  const plate = new Uint8ClampedArray(width * height * 4);
  const clip = new Uint8ClampedArray(plate);
  for (let i = 0; i < plate.length; i += 4) {
    plate[i] = 20;
    plate[i + 1] = 80;
    plate[i + 2] = 40;
    plate[i + 3] = 255;
    clip[i] = 20;
    clip[i + 1] = 80;
    clip[i + 2] = 40;
    clip[i + 3] = 255;
  }
  const center = (12 * width + 12) * 4;
  clip[center] = 220;
  clip[center + 1] = 180;
  clip[center + 2] = 150;
  const state: MatteState = { prev: null };
  const out = differenceAlpha(clip, plate, width, height, state);
  assert.equal(out[3], 0);
  assert.ok(out[center + 3] > 180);
});

test('a still person stays opaque when the interior matches the plate', () => {
  const width = 32;
  const height = 40;
  const plate = new Uint8ClampedArray(width * height * 4);
  const clip = new Uint8ClampedArray(plate);
  for (let i = 0; i < plate.length; i += 4) {
    plate[i] = 18;
    plate[i + 1] = 70;
    plate[i + 2] = 36;
    plate[i + 3] = 255;
    clip[i] = 18;
    clip[i + 1] = 70;
    clip[i + 2] = 36;
    clip[i + 3] = 255;
  }
  // Outline differs from the plate, but the shirt and face match it. A raw
  // difference matte would leave the body see-through.
  for (let y = 8; y <= 32; y++) {
    for (let x = 10; x <= 22; x++) {
      const edge = x === 10 || x === 22 || y === 8 || y === 32;
      if (!edge) continue;
      const p = (y * width + x) * 4;
      clip[p] = 210;
      clip[p + 1] = 170;
      clip[p + 2] = 140;
    }
  }
  const state: MatteState = { prev: null };
  const out = differenceAlpha(clip, plate, width, height, state);
  const interior = (20 * width + 16) * 4;
  const outside = (2 * width + 2) * 4;
  assert.equal(out[interior + 3], 255, `interior alpha ${out[interior + 3]}`);
  assert.equal(out[outside + 3], 0);
});

test('burn matte drops the felt card and keeps dealer skin', () => {
  const width = 20;
  const height = 20;
  const clip = new Uint8ClampedArray(width * height * 4);
  const alpha = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) alpha[i * 4 + 3] = 255;
  const card = (16 * width + 10) * 4;
  clip[card] = 235;
  clip[card + 1] = 188;
  clip[card + 2] = 179;
  const skin = (16 * width + 16) * 4;
  clip[skin] = 210;
  clip[skin + 1] = 152;
  clip[skin + 2] = 119;
  suppressBurnCard(alpha, clip, width, height);
  assert.equal(alpha[card + 3], 0);
  assert.equal(alpha[skin + 3], 255);
});
