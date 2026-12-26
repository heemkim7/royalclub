import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FELT_LOGO_FLIP_Y,
  FELT_LOGO_PLATE,
  feltLogoTextureTransform,
  feltPrintAlpha,
  isFeltPrintPixel,
  multiplyFeltPrint,
} from './feltLogo.ts';

test('felt logo keeps source orientation so ROYAL MIRAGE reads from the seat', () => {
  const uv = feltLogoTextureTransform();
  assert.equal(uv.repeatX, 1);
  assert.equal(uv.offsetX, 0);
  // The albedo already faces the seated camera. Flipping Y turns the title upside down.
  assert.equal(uv.flipY, false);
  assert.equal(FELT_LOGO_FLIP_Y, false);
  assert.ok(FELT_LOGO_PLATE.y > 380);
});

test('printed felt multiplies the plate and leaves bare felt unchanged', () => {
  const plate: [number, number, number] = [28, 92, 54];
  assert.deepEqual(multiplyFeltPrint(plate, false), plate);
  const ink = multiplyFeltPrint(plate, true);
  assert.ok(ink[0] < plate[0] && ink[1] < plate[1] && ink[2] < plate[2]);
  assert.ok(ink[1] > ink[2]);
  assert.equal(isFeltPrintPixel(168, 140, 72), true);
  assert.equal(isFeltPrintPixel(28, 92, 54), false);
  assert.equal(feltPrintAlpha(28, 92, 54), 0);
  assert.ok(feltPrintAlpha(168, 140, 72) > 140);
});
