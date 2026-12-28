import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_FACE_HEIGHT, CARD_FACE_WIDTH, cardInk, formatCardLabel } from './cardFace.ts';

test('card faces are painted at 512 by 720 with readable labels', () => {
  assert.equal(CARD_FACE_WIDTH, 512);
  assert.equal(CARD_FACE_HEIGHT, 720);
  assert.equal(formatCardLabel({ rank: 14, suit: 's' }), 'A♠');
  assert.equal(formatCardLabel({ rank: 13, suit: 'd' }), 'K♦');
  assert.equal(cardInk('h'), '#C4122E');
  assert.equal(cardInk('c'), '#1A1A1A');
});
