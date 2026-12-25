import assert from 'node:assert/strict';
import test from 'node:test';
import { holeCardsMayShowRank, resolveSqueezeRelease } from './squeeze3d.ts';
import { SQUEEZE_REVEAL_THRESHOLD } from '../utils/tableUxLogic.ts';

test('squeeze release springs back under 55% and opens at the threshold', () => {
  assert.equal(SQUEEZE_REVEAL_THRESHOLD, 0.55);
  assert.equal(resolveSqueezeRelease(0.54), 'spring');
  assert.equal(resolveSqueezeRelease(0.2), 'spring');
  assert.equal(resolveSqueezeRelease(0.55), 'open');
  assert.equal(resolveSqueezeRelease(0.9), 'open');
});

test('hole card ranks stay hidden until the squeeze is fully opened', () => {
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0.4, street: 'PREFLOP', folded: false }), false);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0.9, street: 'PREFLOP', folded: false }), false);
  assert.equal(holeCardsMayShowRank({ revealed: true, peel: 1, street: 'PREFLOP', folded: false }), true);
  assert.equal(holeCardsMayShowRank({ revealed: false, peel: 0, street: 'SHOWDOWN', folded: false }), true);
});
