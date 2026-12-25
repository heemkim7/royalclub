import assert from 'node:assert/strict';
import test from 'node:test';
import { differenceAlpha, type MatteState } from './seatMatte.ts';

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
