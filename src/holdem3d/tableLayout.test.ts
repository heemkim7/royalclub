import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_LENGTH_M, CARD_WIDTH_M, squeezeHingePose, squeezeRevealPose } from './cardPose.ts';
import { fitPlate } from './plateLayout.ts';
import {
  CHIP_DISPLAY_SCALE,
  chipPushPose,
  heroHolePose,
  holeCardsFaceUp,
  muckPose,
  opponentHolePose,
  peekBend,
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
  const leftPlate = projectFeltToPlate(left.x, left.z);
  // Idle index tip stays at plate x 591, y 584 across all 17 frames. The pair
  // stays just in front of that tip, with the tip resting on the near edge.
  assert.ok(mid.x > 613 && mid.x < 621, `hero pair x ${mid.x}`);
  assert.ok(mid.y > 568 && mid.y < 576, `hero pair y ${mid.y}`);
  assert.ok(leftPlate.x > 599 && leftPlate.x < 607, `left card x ${leftPlate.x}`);
  const nearYs = [0, 1].flatMap((index) => {
    const pose = heroHolePose(index as 0 | 1);
    const halfL = CARD_LENGTH_M / 2;
    const halfW = CARD_WIDTH_M / 2;
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    return [[-halfW, halfL], [halfW, halfL]].map(([lx, lz]) => {
      const x = pose.x + lx * c + lz * s;
      const z = pose.z - lx * s + lz * c;
      return projectFeltToPlate(x, z, pose.y).y;
    });
  });
  const near = Math.max(...nearYs);
  // The index tip reaches plate y 590 beside the rail. The near edge meets that tip.
  assert.ok(near > 593 && near < 602, `hero near edge y ${near}`);
  const later = projectFeltToPlate(heroHolePose(0, 0.917).x, heroHolePose(0, 0.917).z);
  // The trimmed idle hold does not move the pair.
  assert.ok(Math.abs(later.x - leftPlate.x) < 1, `held card x ${later.x}`);
  assert.ok(Math.abs(later.y - leftPlate.y) < 1, `held card y ${later.y}`);
});

test('opponent hole cards rest together just in front of the rail, overlapped and angled', () => {
  for (const visual of [1, 2, 3, 4]) {
    const a = opponentHolePose(visual, 0);
    const b = opponentHolePose(visual, 1);
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(gap < CARD_WIDTH_M * 0.72, `seat ${visual} cards gap ${gap.toFixed(3)}`);
    assert.ok(Math.abs(a.yaw) > 0.08);
    const plate = projectFeltToPlate((a.x + b.x) / 2, (a.z + b.z) / 2);
    // Hands end near plate y 350–370. Cards sit immediately in front of those
    // fingers, not halfway down the felt.
    const fingerY = visual === 1 || visual === 4 ? 372 : 362;
    assert.ok(plate.y > fingerY + 8 && plate.y < fingerY + 48, `seat ${visual} card y ${plate.y} fingers ${fingerY}`);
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

function hingedFarPlateY(index: 0 | 1, progress: number): number {
  const pose = peekHolePose(index, progress);
  const hinge = pose.peel > 0.45 ? squeezeRevealPose(pose.peel, pose.z, 0) : squeezeHingePose(pose.peel, pose.z, 0);
  const angle = hinge.rotationX > Math.PI ? hinge.rotationX - Math.PI : hinge.rotationX;
  const half = CARD_LENGTH_M / 2;
  const far = projectFeltToPlate(pose.x, hinge.z - Math.cos(angle) * half, hinge.y + Math.sin(angle) * half);
  return far.y;
}

test('peek lifts the hero pair into the left-hand pinch and bends with the clip', () => {
  const rest = peekHolePose(0, 0);
  const lifted = peekHolePose(0, 0.55);
  assert.ok(lifted.peel > 0.9, `lift bend ${lifted.peel}`);
  assert.ok(peekHolePose(0, 0.2).peel < 0.05, 'cards stay flat while the hands are still at rest');
  assert.ok(peekHolePose(0, 1).peel < 0.05, 'bend returns flat when the hand settles');
  assert.ok(Math.hypot(lifted.x - rest.x, lifted.z - rest.z) > 0.04);
  const pinch = projectFeltToPlate(lifted.x, lifted.z);
  // Peak fist sits over plate x 500. The pair stays under that fist, and the
  // hinged far corner clears the knuckle line.
  assert.ok(pinch.x > 488 && pinch.x < 510, `peek card x ${pinch.x}`);
  assert.ok(pinch.y > 458 && pinch.y < 478, `peek card y ${pinch.y}`);
  assert.ok(hingedFarPlateY(0, 0.55) > 408 && hingedFarPlateY(0, 0.55) < 430, `far corner y ${hingedFarPlateY(0, 0.55)}`);
  assert.ok(hingedFarPlateY(1, 0.55) > 408 && hingedFarPlateY(1, 0.55) < 432, `second far corner y ${hingedFarPlateY(1, 0.55)}`);
  // At 0.42 the fist is covering the pair. The far edge stays under the knuckle.
  const early = projectFeltToPlate(peekHolePose(0, 0.42).x, peekHolePose(0, 0.42).z);
  assert.ok(early.x > 500 && early.x < 524, `early peek x ${early.x}`);
  assert.ok(hingedFarPlateY(0, 0.42) > 490, `early far edge y ${hingedFarPlateY(0, 0.42)}`);
  const waiting = projectFeltToPlate(peekHolePose(0, 0.22).x, peekHolePose(0, 0.22).z);
  // The pair holds the fixed rest seat until the fist covers it.
  assert.ok(waiting.x > 599 && waiting.x < 607, `rest card x ${waiting.x}`);
  assert.ok(waiting.y > 567 && waiting.y < 575, `rest card y ${waiting.y}`);
  const back = projectFeltToPlate(peekHolePose(0, 1).x, peekHolePose(0, 1).z);
  const restPlate = projectFeltToPlate(rest.x, rest.z);
  assert.ok(Math.hypot(back.x - restPlate.x, back.y - restPlate.y) < 2, 'pair returns to the rest pose');
  const approach = projectFeltToPlate(peekHolePose(0, 0.38).x, peekHolePose(0, 0.38).z);
  assert.ok(Math.abs(approach.x - restPlate.x) < 2, `approach holds the rest seat ${approach.x}`);
  assert.ok(peekHolePose(0, 0.38).peel < 0.05, 'cards stay flat until the fist covers them');
  // After the peak the fist drops. The far corner follows the knuckles down
  // instead of staying lifted above a lowered hand.
  const lowered = projectFeltToPlate(peekHolePose(0, 0.64).x, peekHolePose(0, 0.64).z);
  assert.ok(lowered.y > 486, `lowered peek y ${lowered.y}`);
  assert.ok(hingedFarPlateY(0, 0.64) > 440 && hingedFarPlateY(0, 0.64) < 464, `lowered far corner ${hingedFarPlateY(0, 0.64)}`);
  assert.ok(peekHolePose(0, 0.64).peel < 0.8, 'bend eases as the fist drops');
  const settling = projectFeltToPlate(peekHolePose(0, 0.84).x, peekHolePose(0, 0.84).z);
  assert.ok(settling.x > 470 && settling.x < 510, `settling peek x ${settling.x}`);
  assert.ok(hingedFarPlateY(0, 0.84) > 478 && hingedFarPlateY(0, 0.84) < 510, `settling far corner ${hingedFarPlateY(0, 0.84)}`);
  assert.ok(peekHolePose(0, 0.84).peel < 0.55, 'corner settles with the fist');
  const held = projectFeltToPlate(peekHolePose(1, 0.88).x, peekHolePose(1, 0.88).z);
  assert.ok(held.x < 500, `held card stays under the open hand ${held.x}`);
  // At 0.91 the hand is still covering the pair. The far edge stays under it.
  assert.ok(hingedFarPlateY(0, 0.91) > 512, `return far edge ${hingedFarPlateY(0, 0.91)}`);
  const returning = projectFeltToPlate(peekHolePose(1, 0.91).x, peekHolePose(1, 0.91).z);
  assert.ok(returning.x < 510, `return card stays under the hand ${returning.x}`);
  const heldLate = projectFeltToPlate(peekHolePose(1, 0.96).x, peekHolePose(1, 0.96).z);
  assert.ok(heldLate.x < 510, `late return stays under the hand ${heldLate.x}`);
});

test('chip push starts under the right fingers and ends on the hero bet line', () => {
  const start = chipPushPose(0);
  const mid = chipPushPose(0.3);
  const end = chipPushPose(1);
  const held = chipPushPose(0.8);
  const startPlate = projectFeltToPlate(start.x, start.z);
  const endPlate = projectFeltToPlate(end.x, end.z);
  const heldPlate = projectFeltToPlate(held.x, held.z);
  // Right-hand lead sits near plate x 790 at push start. The stack starts
  // under those fingers, not on the open felt to their left.
  assert.ok(startPlate.x > 848 && startPlate.x < 888 && startPlate.y > 540 && startPlate.y < 572, `push start ${startPlate.x},${startPlate.y}`);
  const early = chipPushPose(0.12);
  const earlyPlate = projectFeltToPlate(early.x, early.z);
  assert.ok(earlyPlate.x > 812 && earlyPlate.x < 848, `stack follows the lifted fingers at 0.12, x ${earlyPlate.x}`);
  // At 0.16–0.18 the index tip is still near plate x 848. The stack must stay
  // under that tip instead of sliding ahead onto the open felt.
  const lag = projectFeltToPlate(chipPushPose(0.16).x, chipPushPose(0.16).z);
  const lag2 = projectFeltToPlate(chipPushPose(0.18).x, chipPushPose(0.18).z);
  assert.ok(lag.x > 824 && lag.x < 862, `stack stays with the fingers at 0.16, x ${lag.x}`);
  assert.ok(lag2.x > 816 && lag2.x < 856, `stack stays with the fingers at 0.18, x ${lag2.x}`);
  const reach = chipPushPose(0.41);
  const reachPlate = projectFeltToPlate(reach.x, reach.z);
  // The stack follows the fingers forward, then parks on the bet line ahead of
  // the hole cards so the chips do not cover the pair.
  assert.ok(reachPlate.x > 620 && reachPlate.x < 660, `push reach x ${reachPlate.x}`);
  assert.ok(reachPlate.y > 472 && reachPlate.y < 504, `push reach y ${reachPlate.y}`);
  assert.ok(endPlate.x > 620 && endPlate.x < 660 && endPlate.y > 472 && endPlate.y < 504, `push end ${endPlate.x},${endPlate.y}`);
  const hero = projectFeltToPlate(heroHolePose(0).x, heroHolePose(0).z);
  assert.ok(hero.y - endPlate.y > 36, `bet line must sit ahead of the hero cards, gap ${hero.y - endPlate.y}`);
  assert.ok(Math.hypot(heldPlate.x - endPlate.x, heldPlate.y - endPlate.y) < 2, 'stack stays on the bet line after the hand returns');
  assert.ok(Math.hypot(mid.x - start.x, mid.z - start.z) > 0.04);
  assert.ok(CHIP_DISPLAY_SCALE >= 2.6);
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
