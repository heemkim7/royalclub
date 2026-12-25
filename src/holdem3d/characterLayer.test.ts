import assert from 'node:assert/strict';
import test from 'node:test';
import { CallbackCharacterLayer, seatTableAnchor } from './characterLayer.ts';
import { chipBetAnchor, holeCardAnchor } from './seatMap.ts';

test('each seat exposes card and chip anchors on the felt', () => {
  for (const seat of [0, 1, 2, 3, 4, 5]) {
    const anchor = seatTableAnchor(seat);
    assert.deepEqual(anchor.cards, holeCardAnchor(seat));
    assert.deepEqual(anchor.chips, chipBetAnchor(seat));
    assert.equal(anchor.cards.length, 3);
    assert.equal(anchor.chips.length, 3);
  }
});

test('character layer play forwards seat and clip, and anchors stay queryable', () => {
  const played: Array<{ seat: number; clip: string }> = [];
  const layer = new CallbackCharacterLayer((seat, clip) => {
    played.push({ seat, clip });
  });
  layer.play(0, 'chip_push');
  layer.play(2, 'deal_left');
  layer.play(-1, 'deal_center');
  assert.deepEqual(played, [
    { seat: 0, clip: 'chip_push' },
    { seat: 2, clip: 'deal_left' },
    { seat: -1, clip: 'deal_center' },
  ]);
  const dealer = layer.anchor(-1);
  assert.ok(dealer.cards[2] < 0);
  assert.deepEqual(layer.anchor(1).cards, holeCardAnchor(1));
});
