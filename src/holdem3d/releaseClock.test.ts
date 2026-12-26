import assert from 'node:assert/strict';
import test from 'node:test';
import { DEALER_ACTION_RATE, DEALER_RELEASES } from './plateCalibration.ts';
import { msUntilRelease, releaseDue, sweepFlightMs } from './releaseClock.ts';

test('dealer release stays closed until the manifest frame', () => {
  const release = DEALER_RELEASES.deal_player.releaseTime;
  assert.equal(releaseDue(release - 0.04, release), false);
  assert.equal(releaseDue(release, release), true);
  assert.equal(releaseDue(release + 0.01, release), true);
});

test('burn release waits until the fingers cover the card', () => {
  const release = DEALER_RELEASES.burn.releaseTime;
  assert.equal(releaseDue(1.167, release), false);
  assert.equal(releaseDue(release, release), true);
});

test('release wait shrinks with dealer playback rate', () => {
  const wait = msUntilRelease(1.0, 1.458, 2.4);
  assert.ok(Math.abs(wait - ((1.458 - 1.0) / 2.4) * 1000) < 0.01);
  assert.equal(msUntilRelease(1.5, 1.458, 2.4), 0);
  assert.ok(Math.abs(msUntilRelease(1.0, 1.458, 0) - 458) < 0.01);
});

test('burn and board cards finish the sweep while the hand is still moving', () => {
  const burnMs = sweepFlightMs(DEALER_RELEASES.burn, DEALER_ACTION_RATE);
  // Contact is 1.583s. The hand has left the card by 2.05s, so the card must
  // reach the pile in that window at the 2.4x dealer rate.
  assert.ok(burnMs > 120 && burnMs < 260, `burn flight ${burnMs}`);
  const boardMs = sweepFlightMs(DEALER_RELEASES.deal_board, DEALER_ACTION_RATE);
  // Board contact is 2.208s. The hand lifts off by about 2.75s.
  assert.ok(boardMs > 140 && boardMs < 300, `board flight ${boardMs}`);
});
