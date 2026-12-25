import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEALER_ACTION_BOX,
  DEALER_RELEASES,
  HANDS_BOX,
  PLATE_ANCHORS,
  PLATE_CAMERA,
  dealerClipForVisual,
  normalizeSeatClip,
  seatClipUrl,
} from './plateCalibration.ts';
import { fitPlate, platePointToView } from './plateLayout.ts';
import { ActionQueue } from './actionQueue.ts';
import { pickTell } from './tellPicker.ts';

test('plate camera matches the seated calibration', () => {
  assert.deepEqual(PLATE_CAMERA.position, [0, 0.56, 1.08]);
  assert.equal(PLATE_CAMERA.fovVerticalDeg, 42.554);
  assert.deepEqual(PLATE_ANCHORS.myHoleL, [-0.0631, 0, 0.2215]);
  assert.deepEqual(PLATE_ANCHORS.board[0], [-0.1903, 0, 0.0575]);
});

test('dealer actions use the wide action box and measured release times', () => {
  assert.equal(DEALER_ACTION_BOX.x, 460);
  assert.equal(DEALER_ACTION_BOX.w, 360);
  assert.equal(DEALER_RELEASES.deal_left.releaseTime, 1.375);
  assert.deepEqual(DEALER_RELEASES.deal_player.releasePoint, [-0.0031, 0, -0.2609]);
  assert.equal(DEALER_RELEASES.deal_board.sweep?.length, 3);
  assert.equal(dealerClipForVisual(0), 'deal_player');
  assert.equal(dealerClipForVisual(2), 'deal_left');
  assert.equal(dealerClipForVisual(4), 'deal_right');
  assert.equal(seatClipUrl('dealer', 'deal_left'), '/3d/seats/dealer/dealer_deal_left_v1.mp4');
  assert.equal(seatClipUrl('dealer', 'deal_board'), '/3d/seats/dealer/dealer_deal_board_v1.mp4');
});

test('missing opponent v2 action clips fall back to v1', () => {
  assert.equal(seatClipUrl('seat_1_marcus', 'fold', 'v2'), '/3d/seats/seat_1_marcus/fold_v1.mp4');
  assert.equal(seatClipUrl('seat_1_marcus', 'idle', 'v2'), '/3d/seats/seat_1_marcus/idle_v2.mp4');
  assert.equal(normalizeSeatClip('bet_push'), 'call_raise');
  assert.equal(HANDS_BOX.y, 420);
});

test('plate fit letterboxes and keeps mask points aligned', () => {
  const fit = fitPlate(390, 844);
  assert.ok(fit.width <= 390);
  assert.ok(Math.abs(fit.width / fit.height - 1280 / 720) < 1e-6);
  const mid = platePointToView(640, 360, fitPlate(1280, 720));
  assert.equal(mid.x, 640);
  assert.equal(mid.y, 360);
});

test('action queue never starts a second overlapping clip', () => {
  const queue = new ActionQueue();
  const first = queue.request(2, 'fold');
  const dealer = queue.request(-1, 'deal_left');
  assert.equal(first?.clip, 'fold');
  assert.equal(dealer, null);
  assert.equal(queue.pending, 1);
  const next = queue.finish(2, 'fold');
  assert.equal(next?.seat, -1);
  assert.equal(next?.clip, 'deal_left');
});

test('friend-room tells stay on idle or neutral', () => {
  assert.equal(pickTell({ friendRoom: true, facingBet: true, rng: () => 0.9 }), 'neutral');
  const bot = pickTell({ friendRoom: false, facingBet: true, rng: () => 0 });
  assert.equal(bot, 'tank');
});
