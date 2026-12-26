import assert from 'node:assert/strict';
import test from 'node:test';
import { punchRailUnderHeroCards } from './handsMatte.ts';

test('rail under the hero cards clears, and the fingertip stays opaque', () => {
  const width = 8;
  const height = 8;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 180;
    data[i + 1] = 120;
    data[i + 2] = 80;
    data[i + 3] = 255;
  }
  // Finger pixel inside the keep box.
  const finger = (6 * width + 2) * 4;
  data[finger] = 220;
  data[finger + 1] = 170;
  data[finger + 2] = 140;
  const quads = [[{ x: 1, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 7 }, { x: 1, y: 7 }]];
  punchRailUnderHeroCards(data, width, height, quads, 4, { x0: 1, y0: 5, x1: 3, y1: 7 });
  const rail = (6 * width + 5) * 4;
  assert.equal(data[rail + 3], 0, 'rail inside the card clears');
  assert.equal(data[finger + 3], 255, 'fingertip stays');
  const above = (2 * width + 3) * 4;
  assert.equal(data[above + 3], 255, 'felt above the rail stays');
});
