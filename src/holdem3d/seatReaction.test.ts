import assert from 'node:assert/strict';
import test from 'node:test';
import { seatReactions } from './seatReaction.ts';

test('betting reactions still play while the dealer is pitching', () => {
  const reactions = seatReactions({
    dealing: true,
    handChanged: false,
    youSeatIndex: 0,
    previous: [
      { lastAction: null, lastActionAmount: 0 },
      { lastAction: null, lastActionAmount: 0 },
    ],
    next: [
      { lastAction: 'CALL', lastActionAmount: 100 },
      { lastAction: 'RAISE', lastActionAmount: 300 },
    ],
  });
  assert.deepEqual(reactions, [
    { visual: 0, clip: 'chip_push' },
    { visual: 1, clip: 'call_raise' },
  ]);
});

test('a check and a fold keep their own clips', () => {
  const reactions = seatReactions({
    dealing: false,
    handChanged: false,
    youSeatIndex: 0,
    previous: [
      { lastAction: 'CALL', lastActionAmount: 100 },
      { lastAction: 'CALL', lastActionAmount: 100 },
      { lastAction: 'CALL', lastActionAmount: 100 },
    ],
    next: [
      { lastAction: 'CALL', lastActionAmount: 100 },
      { lastAction: 'CHECK', lastActionAmount: 0 },
      { lastAction: 'FOLD', lastActionAmount: 0 },
    ],
  });
  assert.deepEqual(reactions, [
    { visual: 1, clip: 'check' },
    { visual: 2, clip: 'fold' },
  ]);
});
