import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEALER_ACTION_BOX,
  DEALER_IDLE_BOX,
  DEALER_RELEASES,
  dealerBoxForVideo,
  dealerCrossfadeAllowed,
  dealerFrameReady,
  HANDS_BOX,
  PLATE_ANCHORS,
  PLATE_CAMERA,
  dealerClipForVisual,
  normalizeSeatClip,
  seatClipUrl,
} from './plateCalibration.ts';
import { fitPlate, plateBoxForSeatElement, platePointToView, plateSourceRect } from './plateLayout.ts';
import { ActionQueue } from './actionQueue.ts';
import { isFriendTellRoom, pickTell, tableFacingBet } from './tellPicker.ts';

test('plate camera matches the seated calibration', () => {
  assert.deepEqual(PLATE_CAMERA.position, [0, 0.56, 1.08]);
  assert.equal(PLATE_CAMERA.fovVerticalDeg, 42.554);
  assert.deepEqual(PLATE_ANCHORS.myHoleL, [-0.0631, 0, 0.2215]);
  assert.deepEqual(PLATE_ANCHORS.board[0], [-0.1903, 0, 0.0575]);
});

test('dealer crop waits until the new clip reports its own width', () => {
  assert.equal(dealerBoxForVideo('idle', 360, DEALER_ACTION_BOX), null);
  assert.equal(dealerBoxForVideo('push_pot', 196, DEALER_IDLE_BOX), null);
  assert.equal(dealerBoxForVideo('push_pot', 0, DEALER_IDLE_BOX), null);
  assert.equal(dealerBoxForVideo('idle', 196, DEALER_ACTION_BOX), DEALER_IDLE_BOX);
  assert.equal(dealerBoxForVideo('push_pot', 360, DEALER_IDLE_BOX), DEALER_ACTION_BOX);
});

test('a dealer clip change cuts instead of crossfading head poses', () => {
  assert.equal(dealerCrossfadeAllowed('deal_board', 'idle'), false);
  assert.equal(dealerCrossfadeAllowed('idle', 'idle'), true);
  assert.equal(dealerCrossfadeAllowed('push_pot', 'idle'), false);
  assert.equal(dealerFrameReady('idle', 360, 4), false);
  assert.equal(dealerFrameReady('idle', 196, 1), false);
  assert.equal(dealerFrameReady('idle', 196, 2), true);
});

test('dealer matte canvas keeps the action box across label re-renders', () => {
  const idle = { x: 544, y: 50, w: 196, h: 410 };
  const action = { x: 460, y: 50, w: 360, h: 410 };
  assert.equal(plateBoxForSeatElement(null, 'dealer', idle, action).w, 360);
  assert.equal(plateBoxForSeatElement('dealer', null, idle, action).w, 360);
  assert.equal(plateBoxForSeatElement(null, 'seat_1_marcus', idle, action).w, 196);
});

test('dealer actions use the wide action box and measured release times', () => {
  assert.equal(DEALER_ACTION_BOX.x, 460);
  assert.equal(DEALER_ACTION_BOX.w, 360);
  assert.equal(DEALER_RELEASES.deal_left.releaseTime, 1.375);
  // 1.167s is the frame where the burn card is already on the felt and the
  // fingers are still above it. Contact is the later frame where the hand covers the card.
  assert.equal(DEALER_RELEASES.burn.releaseTime, 1.583);
  assert.deepEqual(DEALER_RELEASES.burn.releasePoint, [0.0047, 0, -0.2487]);
  const burnSweep = DEALER_RELEASES.burn.sweep ?? [];
  assert.ok(burnSweep.length >= 2);
  assert.ok(burnSweep.every((point) => point.time > DEALER_RELEASES.burn.releaseTime));
  assert.deepEqual(DEALER_RELEASES.deal_player.releasePoint, [-0.0031, 0, -0.2609]);
  const board = DEALER_RELEASES.deal_board;
  const boardAfter = (board.sweep ?? []).filter((point) => point.time > board.releaseTime);
  assert.ok(boardAfter.length >= 1);
  // A waypoint behind the release point sends the card back toward the dealer
  // rail instead of toward the community slots.
  assert.ok(boardAfter.every((point) => point.point[2] > board.releasePoint[2]));
  assert.ok((board.placeTime ?? 0) > board.releaseTime);
  assert.ok((DEALER_RELEASES.burn.placeTime ?? 0) > DEALER_RELEASES.burn.releaseTime);
  assert.ok((DEALER_RELEASES.burn.placeTime ?? 0) <= 2.1);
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

test('portrait plate fit cover-fills the screen and landscape keeps mask points aligned', () => {
  const fit = fitPlate(390, 844);
  assert.ok(fit.width >= 390);
  assert.ok(fit.height >= 844);
  assert.ok(Math.abs(fit.width / fit.height - 1280 / 720) < 1e-6);
  const mid = platePointToView(640, 360, fitPlate(1280, 720));
  assert.equal(mid.x, 640);
  assert.equal(mid.y, 360);
});

test('matte samples scale 1280 plate boxes onto a 1920 plate image', () => {
  const source = plateSourceRect({ x: 544, y: 50, w: 196, h: 410 }, 1920, 1080);
  assert.deepEqual(source, { sx: 816, sy: 75, sw: 294, sh: 615 });
});

test('dealer can restart the same pitch clip', () => {
  const queue = new ActionQueue();
  assert.deepEqual(queue.request(-1, 'deal_left'), { seat: -1, clip: 'deal_left' });
  assert.deepEqual(queue.request(-1, 'deal_left'), { seat: -1, clip: 'deal_left' });
});

test('an opponent action starts even while the dealer is pitching', () => {
  const queue = new ActionQueue();
  const dealer = queue.request(-1, 'deal_left');
  const fold = queue.request(2, 'fold');
  const call = queue.request(4, 'call_raise');
  assert.equal(dealer?.clip, 'deal_left');
  assert.deepEqual(fold, { seat: 2, clip: 'fold' });
  assert.deepEqual(call, { seat: 4, clip: 'call_raise' });
  assert.equal(queue.current?.clip, 'deal_left');
  assert.equal(queue.seatClip(2)?.clip, 'fold');
  assert.equal(queue.seatClip(4)?.clip, 'call_raise');
});

test('showdown reactions start while the dealer pushes the pot', () => {
  const queue = new ActionQueue();
  queue.request(-1, 'push_pot');
  assert.deepEqual(queue.request(1, 'lose'), { seat: 1, clip: 'lose' });
  assert.deepEqual(queue.request(2, 'win'), { seat: 2, clip: 'win' });
  assert.equal(queue.current?.clip, 'push_pot');
  assert.equal(queue.seatClip(1)?.clip, 'lose');
  queue.finish(1, 'lose');
  assert.equal(queue.seatClip(1), null);
  assert.equal(queue.current?.clip, 'push_pot');
});

test('practice tells are visible reactions, not another idle loop', () => {
  const waiting = new Set(['confident', 'nervous', 'glance_player', 'glance_chips']);
  const facing = new Set(['confident', 'nervous', 'tank', 'glance_player', 'glance_chips']);
  for (let i = 0; i < 8; i++) {
    const roll = i / 8;
    assert.equal(waiting.has(pickTell({ friendRoom: false, facingBet: false, rng: () => roll })), true);
    assert.equal(facing.has(pickTell({ friendRoom: false, facingBet: true, rng: () => roll })), true);
  }
});

test('friend-room tells stay on idle or neutral', () => {
  assert.equal(pickTell({ friendRoom: true, facingBet: true, rng: () => 0.9 }), 'neutral');
  const bot = pickTell({ friendRoom: false, facingBet: true, rng: () => 0 });
  assert.equal(bot, 'tank');
});

test('practice tables with one human still play opponent tells', () => {
  assert.equal(isFriendTellRoom([{ isBot: false }, { isBot: true }, { isBot: true }]), false);
  assert.equal(isFriendTellRoom([{ isBot: false }, { isBot: false }]), true);
});

test('opponent tells treat a live table bet as facing a bet', () => {
  assert.equal(tableFacingBet('PREFLOP', 100), true);
  assert.equal(tableFacingBet('FLOP', 0), false);
  assert.equal(tableFacingBet('SHOWDOWN', 200), false);
  assert.equal(tableFacingBet('WAITING', 50), false);
});
