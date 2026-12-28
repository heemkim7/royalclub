import assert from 'node:assert/strict';
import test from 'node:test';
import { extendPlateFooter } from './plateFooter.ts';

function pixel(data: Uint8ClampedArray, width: number, x: number, y: number): [number, number, number, number] {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

test('a black plate footer is filled from the last lit rail row', () => {
  const width = 4;
  const height = 6;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lit = y < 4;
      data[i] = lit ? 70 : 0;
      data[i + 1] = lit ? 48 : 2;
      data[i + 2] = lit ? 30 : 1;
      data[i + 3] = 255;
    }
  }
  const filled = extendPlateFooter(data, width, height);
  assert.equal(filled, true);
  assert.deepEqual(pixel(data, width, 1, 3), [70, 48, 30, 255]);
  assert.deepEqual(pixel(data, width, 0, 4), [70, 48, 30, 255]);
  assert.deepEqual(pixel(data, width, 3, 5), [70, 48, 30, 255]);
});

test('a plate that already reaches the bottom edge stays unchanged', () => {
  const width = 3;
  const height = 3;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 40;
    data[i + 1] = 28;
    data[i + 2] = 18;
    data[i + 3] = 255;
  }
  const before = Uint8ClampedArray.from(data);
  assert.equal(extendPlateFooter(data, width, height), false);
  assert.deepEqual([...data], [...before]);
});
