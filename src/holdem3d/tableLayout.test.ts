import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_WIDTH_M } from './cardPose.ts';
import { fitPlate } from './plateLayout.ts';
import {
  CHIP_DISPLAY_SCALE,
  chipPushPose,
  heroHolePose,
  holeCardsFaceUp,
  muckPose,
  opponentHolePose,
  peekHolePose,
  platePixelToFelt,
  projectFeltToPlate,
} from './tableLayout.ts';

test('hero hole cards sit together in a slight fan between the POV hands', () => {
  const left = heroHolePose(0);
  const right = heroHolePose(1);
  const gap = Math.hypot(right.x - left.x, right.z - left.z);
  assert.ok(gap < CARD_WIDTH_M * 0.85, `hero cards are ${gap.toFixed(3)}m apart`);
  assert.ok(gap > CARD_WIDTH_M * 0.35);
  assert.ok(Math.abs(left.yaw) > 0.04 && Math.abs(right.yaw) > 0.04);
  assert.ok(left.yaw * right.yaw < 0);
  const mid = projectFeltToPlate((left.x + right.x) / 2, (left.z + right.z) / 2);
  assert.ok(mid.x > 560 && mid.x < 720, `hero pair x ${mid.x}`);
  assert.ok(mid.y > 520 && mid.y < 640, `hero pair y ${mid.y}`);
});

test('opponent hole cards rest together just in front of the rail, overlapped and angled', () => {
  for (const visual of [1, 2, 3, 4]) {
    const a = opponentHolePose(visual, 0);
    const b = opponentHolePose(visual, 1);
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(gap < CARD_WIDTH_M * 0.72, `seat ${visual} cards gap ${gap.toFixed(3)}`);
    assert.ok(Math.abs(a.yaw) > 0.08);
    const plate = projectFeltToPlate((a.x + b.x) / 2, (a.z + b.z) / 2);
    const railY = visual === 1 || visual === 4 ? 408 : 418;
    assert.ok(plate.y > railY - 8 && plate.y < railY + 36, `seat ${visual} card y ${plate.y} rail ${railY}`);
  }
  const marcus = projectFeltToPlate(opponentHolePose(1, 0).x, opponentHolePose(1, 0).z);
  const jack = projectFeltToPlate(opponentHolePose(4, 0).x, opponentHolePose(4, 0).z);
  assert.ok(marcus.x < 280);
  assert.ok(jack.x > 1000);
});

test('folded hands go to the muck and showdown turns every live hand face up', () => {
  const muck = muckPose(0);
  assert.ok(muck.z < -0.12);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: false, street: 'SHOWDOWN', hasHoleCards: true }), true);
  assert.equal(holeCardsFaceUp({ visual: 3, folded: false, street: 'SHOWDOWN', hasHoleCards: true }), true);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: true, street: 'SHOWDOWN', hasHoleCards: false }), false);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: false, street: 'FLOP', hasHoleCards: false }), false);
});

test('peek lifts the hero pair into the left-hand pinch and bends with the clip', () => {
  const rest = peekHolePose(0, 0);
  const lifted = peekHolePose(0, 0.7);
  assert.ok(lifted.y > rest.y + 0.01);
  assert.ok(lifted.peel > 0.5);
  const pinch = projectFeltToPlate(lifted.x, lifted.z);
  assert.ok(pinch.x > 420 && pinch.x < 560, `peek card x ${pinch.x}`);
  assert.ok(pinch.y > 430 && pinch.y < 540, `peek card y ${pinch.y}`);
});

test('chip push starts under the right fingers and ends on the hero bet line', () => {
  const start = chipPushPose(0);
  const mid = chipPushPose(0.45);
  const end = chipPushPose(1);
  const startPlate = projectFeltToPlate(start.x, start.z);
  const endPlate = projectFeltToPlate(end.x, end.z);
  assert.ok(startPlate.x > 780 && startPlate.y > 470, `push start ${startPlate.x},${startPlate.y}`);
  assert.ok(endPlate.y < startPlate.y - 20, 'chips slide forward onto the felt');
  assert.ok(Math.hypot(mid.x - start.x, mid.z - start.z) > 0.04);
  assert.ok(CHIP_DISPLAY_SCALE >= 1.8);
});

test('portrait cover-fills the screen and keeps the dealer in the middle', () => {
  const fit = fitPlate(390, 844);
  assert.ok(fit.width >= 390 - 0.5);
  assert.ok(fit.height >= 844 - 0.5);
  assert.ok(fit.left < 0);
  const dealer = fit.left + (640 / 1280) * fit.width;
  assert.ok(Math.abs(dealer - 195) < 8, `dealer x ${dealer}`);
});

test('plate pixels unproject back onto the felt', () => {
  const felt = platePixelToFelt(640, 545);
  const plate = projectFeltToPlate(felt.x, felt.z);
  assert.ok(Math.abs(plate.x - 640) < 1.5);
  assert.ok(Math.abs(plate.y - 545) < 1.5);
});
