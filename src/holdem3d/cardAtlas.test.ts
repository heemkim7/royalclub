import assert from 'node:assert/strict';
import test from 'node:test';
import { cardAtlasCell, cardAtlasUv } from './cardAtlas.ts';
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

test('atlas UVs stay inside the 13x4 grid with a small inset', () => {
  const uv = cardAtlasUv({ rank: 14, suit: 's' });
  assert.ok(uv.offsetX >= 0 && uv.offsetX < 1 / 13);
  assert.ok(uv.repeatX > 0.06 && uv.repeatX < 1 / 13);
  assert.ok(uv.repeatY > 0.2 && uv.repeatY < 0.25);
});
