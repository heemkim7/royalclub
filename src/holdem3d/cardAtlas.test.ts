import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_ATLAS_SRC, cardAtlasCell, cardAtlasUv } from './cardAtlas.ts';
import type { Card } from '../poker/types.ts';

test('atlas is 13 columns A-K and 4 rows spades-hearts-diamonds-clubs', () => {
  const aceSpade: Card = { rank: 14, suit: 's' };
  assert.deepEqual(cardAtlasCell(aceSpade), { col: 0, row: 0 });
  const twoHeart: Card = { rank: 2, suit: 'h' };
  assert.deepEqual(cardAtlasCell(twoHeart), { col: 1, row: 1 });
  const kingClub: Card = { rank: 13, suit: 'c' };
  assert.deepEqual(cardAtlasCell(kingClub), { col: 12, row: 3 });
  const tenDiamond: Card = { rank: 10, suit: 'd' };
  assert.deepEqual(cardAtlasCell(tenDiamond), { col: 9, row: 2 });
});

test('atlas UVs cover the full 13x4 cell with only a 1px bleed inset', () => {
  const uv = cardAtlasUv({ rank: 14, suit: 's' });
  const cellW = 1 / 13;
  const cellH = 1 / 4;
  assert.ok(uv.repeatX > cellW - 0.004 && uv.repeatX < cellW);
  assert.ok(uv.repeatY > cellH - 0.006 && uv.repeatY < cellH);
  assert.ok(uv.offsetX >= 0 && uv.offsetX < cellW);
  assert.ok(uv.offsetY > 0.74 && uv.offsetY < 0.76);
});

test('runtime atlas uses the full-resolution source image', () => {
  assert.equal(CARD_ATLAS_SRC, '/3d/textures/card_atlas_52.png');
});
