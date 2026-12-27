import assert from 'node:assert/strict';
import test from 'node:test';
import { differenceAlpha, forceMappedSilhouette, suppressBurnCard, type MatteState } from './seatMatte.ts';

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

test('a broken outline still fills the person and ignores a stray blob', () => {
  const width = 80;
  const height = 96;
  const plate = new Uint8ClampedArray(width * height * 4);
  const clip = new Uint8ClampedArray(plate);
  for (let i = 0; i < plate.length; i += 4) {
    plate[i] = 16;
    plate[i + 1] = 64;
    plate[i + 2] = 32;
    plate[i + 3] = 255;
    clip[i] = 16;
    clip[i + 1] = 64;
    clip[i + 2] = 32;
    clip[i + 3] = 255;
  }
  const paint = (x: number, y: number) => {
    const p = (y * width + x) * 4;
    clip[p] = 208;
    clip[p + 1] = 168;
    clip[p + 2] = 138;
  };
  // Vest and face match the plate. The outline has a gap wide enough that a
  // small close cannot seal it, which is what lets the background leak in.
  for (let y = 20; y <= 76; y++) {
    for (let x = 24; x <= 56; x++) {
      const edge = x === 24 || x === 56 || y === 20 || y === 76;
      if (!edge) continue;
      if (x === 56 && y >= 40 && y <= 54) continue;
      paint(x, y);
    }
  }
  // A bright speck away from the body must not become a second opaque person.
  paint(4, 4);
  paint(5, 4);
  paint(4, 5);
  const state: MatteState = { prev: null };
  const out = differenceAlpha(clip, plate, width, height, state);
  const interior = (48 * width + 40) * 4;
  const speck = (4 * width + 4) * 4;
  const outside = (2 * width + 40) * 4;
  assert.equal(out[interior + 3], 255, `leaked interior alpha ${out[interior + 3]}`);
  assert.equal(out[speck + 3], 0, `stray blob alpha ${out[speck + 3]}`);
  assert.equal(out[outside + 3], 0);
});

test('a dealer action keeps the idle body opaque inside the wider crop', () => {
  // Showdown plays push_pot in a wider box. The vest matches the plate, so the
  // difference matte goes clear and the plate dealer shows through as a ghost.
  const width = 36;
  const height = 20;
  const alpha = new Uint8ClampedArray(width * height * 4);
  const matteW = 10;
  const matteH = 10;
  const matte = new Uint8ClampedArray(matteW * matteH * 4);
  for (let y = 2; y <= 8; y++) {
    for (let x = 3; x <= 6; x++) {
      matte[(y * matteW + x) * 4 + 3] = 255;
    }
  }
  const action = { x: 0, y: 0, w: 36, h: 20 };
  const idle = { x: 10, y: 0, w: 10, h: 20 };
  forceMappedSilhouette(alpha, width, height, action, idle, matte, matteW, matteH);
  const body = (10 * width + 14) * 4;
  const outside = (10 * width + 2) * 4;
  const beside = (10 * width + 28) * 4;
  assert.equal(alpha[body + 3], 255, `dealer body alpha ${alpha[body + 3]}`);
  assert.equal(alpha[outside + 3], 0, `left of the idle body ${alpha[outside + 3]}`);
  assert.equal(alpha[beside + 3], 0, `right of the idle body ${alpha[beside + 3]}`);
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

test('a dealer clip cut does not keep the previous head in the alpha mask', () => {
  const width = 16;
  const height = 16;
  const plate = new Uint8ClampedArray(width * height * 4);
  const idle = new Uint8ClampedArray(plate);
  for (let i = 0; i < plate.length; i += 4) {
    plate[i] = 16;
    plate[i + 1] = 64;
    plate[i + 2] = 32;
    plate[i + 3] = 255;
    idle[i] = 16;
    idle[i + 1] = 64;
    idle[i + 2] = 32;
    idle[i + 3] = 255;
  }
  // Previous action pose left a solid head on the left. The idle frame matches
  // the plate, so a hard cut must drop that old mask instead of fading it.
  const center = (8 * width + 8) * 4;
  const state: MatteState = { prev: new Float32Array(width * height).fill(1) };
  const blended = differenceAlpha(idle, plate, width, height, state, 14);
  assert.ok(blended[center + 3] > 40, 'temporal blend kept the previous head');

  const cut: MatteState = { prev: new Float32Array(width * height).fill(1) };
  const hard = differenceAlpha(idle, plate, width, height, cut, 14, false);
  assert.equal(hard[center + 3], 0);
});
