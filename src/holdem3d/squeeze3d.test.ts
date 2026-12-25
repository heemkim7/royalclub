import assert from 'node:assert/strict';
import test from 'node:test';
import { holeCardsMayShowRank, nextHoleRevealState, resolveSqueezeRelease } from './squeeze3d.ts';
import { SQUEEZE_REVEAL_THRESHOLD } from '../utils/tableUxLogic.ts';

test('squeeze release springs back under 55% and opens at the threshold', () => {
  assert.equal(SQUEEZE_REVEAL_THRESHOLD, 0.55);
  assert.equal(resolveSqueezeRelease(0.54), 'spring');
  assert.equal(resolveSqueezeRelease(0.2), 'spring');
  assert.equal(resolveSqueezeRelease(0.55), 'open');
  assert.equal(resolveSqueezeRelease(0.9), 'open');
});

test('hole card ranks stay hidden at rest and become readable as the squeeze peels', () => {
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0, street: 'PREFLOP', folded: false }), false);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0.2, street: 'PREFLOP', folded: false }), false);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0.4, street: 'PREFLOP', folded: false }), true);
  assert.equal(holeCardsMayShowRank({ revealed: true, peel: 1, street: 'PREFLOP', folded: false }), true);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0, street: 'SHOWDOWN', folded: false }), true);
  assert.equal(holeCardsMayShowRank({ revealed: true, peel: 1, street: 'FLOP', folded: true }), true);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0, street: 'FLOP', folded: true }), false);
});

test('a new hand hides hole cards even if the previous reveal flag is still true', () => {
  const next = nextHoleRevealState({
    newHand: true,
    incomingRevealed: true,
    currentHoleRevealed: true,
    currentSqueezeRevealed: true,
  });
  assert.equal(next.holeRevealed, false);
  assert.equal(next.squeezeRevealed, false);
});

test('a canvas squeeze stays revealed until React commits the flag', () => {
  const next = nextHoleRevealState({
    newHand: false,
    incomingRevealed: false,
    currentHoleRevealed: true,
    currentSqueezeRevealed: true,
  });
  assert.equal(next.holeRevealed, true);
  assert.equal(next.squeezeRevealed, true);
});
