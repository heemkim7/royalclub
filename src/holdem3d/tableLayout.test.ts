import assert from 'node:assert/strict';
import test from 'node:test';
import { CARD_LENGTH_M, CARD_WIDTH_M, squeezeHingePose, squeezeRevealPose } from './cardPose.ts';
import { PLATE_ANCHORS } from './plateCalibration.ts';
import { fitPlate, panToCenterPlateX, setPlatePanX } from './plateLayout.ts';
import {
  CHIP_DISPLAY_SCALE,
  chipPushPose,
  heroHolePose,
  holeCardsFaceUp,
  muckPose,
  muckSlidePose,
  opponentBetPlate,
  potAwardPose,
  opponentHolePose,
  peekBend,
  peekHolePose,
  platePixelToFelt,
  projectFeltToPlate,
  stackedChipCount,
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
  // Idle index tip stays at plate x 576. The pair stays just in front of that
  // tip, with the tip resting on the near edge.
  assert.ok(mid.x > 612 && mid.x < 620, `hero pair x ${mid.x}`);
  assert.ok(mid.y > 546 && mid.y < 554, `hero pair y ${mid.y}`);
  assert.ok(leftPlate.x > 598 && leftPlate.x < 606, `left card x ${leftPlate.x}`);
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
  // The near edge meets the resting index tip.
  assert.ok(near > 568 && near < 580, `hero near edge y ${near}`);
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

test('a folded hole card slides across the felt into the muck', () => {
  const from = opponentHolePose(3, 0);
  const to = muckPose(6);
  const start = muckSlidePose(from, to, 0);
  const mid = muckSlidePose(from, to, 0.5);
  const end = muckSlidePose(from, to, 1);
  assert.ok(Math.hypot(start.x - from.x, start.z - from.z) < 1e-6);
  assert.ok(Math.hypot(end.x - to.x, end.z - to.z) < 1e-6);
  assert.ok(Math.abs(mid.y - from.y) < 1e-6, 'folded cards stay on the felt while they slide');
  const traveled = Math.hypot(mid.x - from.x, mid.z - from.z);
  const total = Math.hypot(to.x - from.x, to.z - from.z);
  assert.ok(traveled > total * 0.35 && traveled < total * 0.65, `mid slide traveled ${traveled} of ${total}`);
});

test('the pot slides across the felt to the winner', () => {
  const from = { x: 0, z: -0.12 };
  const to = { x: 0.39, z: 0.2 };
  const start = potAwardPose(from, to, 0);
  const mid = potAwardPose(from, to, 0.5);
  const end = potAwardPose(from, to, 1);
  assert.ok(Math.hypot(start.x - from.x, start.z - from.z) < 1e-6);
  assert.ok(Math.hypot(end.x - to.x, end.z - to.z) < 1e-6);
  const traveled = Math.hypot(mid.x - from.x, mid.z - from.z);
  const total = Math.hypot(to.x - from.x, to.z - from.z);
  assert.ok(traveled > total * 0.35 && traveled < total * 0.65, `mid award traveled ${traveled} of ${total}`);
});

test('folded hands go to the muck and showdown turns every live hand face up', () => {
  const muck = muckPose(0);
  assert.ok(muck.z < 0, `muck stays on the dealer side of the felt, z ${muck.z}`);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: false, street: 'SHOWDOWN', hasHoleCards: true }), true);
  assert.equal(holeCardsFaceUp({ visual: 3, folded: false, street: 'SHOWDOWN', hasHoleCards: true }), true);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: true, street: 'SHOWDOWN', hasHoleCards: false }), false);
  assert.equal(holeCardsFaceUp({ visual: 2, folded: false, street: 'FLOP', hasHoleCards: false }), false);
});

function cardPlateBounds(pose: { x: number; y: number; z: number; yaw: number }) {
  const halfL = CARD_LENGTH_M / 2;
  const halfW = CARD_WIDTH_M / 2;
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  const corners = ([[-halfW, -halfL], [halfW, -halfL], [halfW, halfL], [-halfW, halfL]] as Array<[number, number]>).map(([lx, lz]) => {
    const x = pose.x + lx * c + lz * s;
    const z = pose.z - lx * s + lz * c;
    return projectFeltToPlate(x, z, pose.y);
  });
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

test('the muck tray sits on open felt left of a full pot and inside the portrait crop', () => {
  const seat2 = cardPlateBounds(opponentHolePose(2, 1));
  const board = projectFeltToPlate(-0.1903, 0.0575);
  // Left pot stack radius reaches plate x 536. The squared pile stays left of that
  // edge, below seat 2, above the board, and inside the 390 portrait crop.
  const potLeft = 536;
  const yaw0 = muckPose(0).yaw;
  for (let i = 0; i < 6; i++) {
    const pose = muckPose(i);
    const box = cardPlateBounds(pose);
    assert.ok(Math.abs(pose.yaw - yaw0) < 0.02, `muck card ${i} yaw ${pose.yaw} fans off the pile`);
    assert.ok(box.x0 > 458, `muck card ${i} clips the portrait crop at x ${box.x0}`);
    assert.ok(box.x1 < potLeft - 16, `muck card ${i} meets the pot, right edge ${box.x1}`);
    assert.ok(box.y0 > seat2.y1 + 8, `muck card ${i} overlaps seat 2, top ${box.y0}`);
    assert.ok(box.y1 < board.y - 18, `muck card ${i} reaches the board, bottom ${box.y1}`);
  }
  const tray = projectFeltToPlate(muckPose(0).x, muckPose(0).z);
  for (let i = 1; i < 6; i++) {
    const next = projectFeltToPlate(muckPose(i).x, muckPose(i).z);
    assert.ok(Math.hypot(next.x - tray.x, next.y - tray.y) < 16, `muck card ${i} drifted to ${next.x},${next.y}`);
    assert.ok(Math.hypot(next.x - tray.x, next.y - tray.y) > 1.5, `muck card ${i} is hidden under the pile`);
  }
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
  const lastPeek = projectFeltToPlate(peekHolePose(0, 1).x, peekHolePose(0, 1).z);
  assert.ok(lastPeek.x > 470 && lastPeek.x < 530, `last peek frame stays under the palm ${lastPeek.x}`);
  assert.ok(Math.hypot(lifted.x - rest.x, lifted.z - rest.z) > 0.04);
  const pinch = projectFeltToPlate(lifted.x, lifted.z);
  // Peak palm sits near plate x 480. The pair stays under that palm,
  // not out on the open felt toward the pot.
  assert.ok(pinch.x > 458 && pinch.x < 500, `peek card x ${pinch.x}`);
  assert.ok(pinch.y > 430 && pinch.y < 468, `peek card y ${pinch.y}`);
  // Peak knuckles sit at plate y 424. A corner that only reaches y 414 stays
  // hidden under the fist. The index has to clear the knuckle line by enough
  // pixels to read, while the card body stays under the palm.
  const farY = hingedFarPlateY(0, 0.54);
  assert.ok(farY < pinch.y - 8, `far corner y ${farY}`);
  assert.ok(farY < 406, `far corner does not clear the knuckles, y ${farY}`);
  assert.ok(farY > 388, `far corner floats onto the open felt, y ${farY}`);
  const waiting = projectFeltToPlate(peekHolePose(0, 0.22).x, peekHolePose(0, 0.22).z);
  // The pair holds the fixed rest seat until the fist covers it.
  assert.ok(waiting.x > 598 && waiting.x < 606, `rest card x ${waiting.x}`);
  assert.ok(waiting.y > 546 && waiting.y < 554, `rest card y ${waiting.y}`);
  const restPlate = projectFeltToPlate(rest.x, rest.z);
  assert.ok(Math.hypot(projectFeltToPlate(peekHolePose(0, 0).x, peekHolePose(0, 0).z).x - restPlate.x, projectFeltToPlate(peekHolePose(0, 0).x, peekHolePose(0, 0).z).y - restPlate.y) < 2, 'pair starts on the rest pose');
  const approach = projectFeltToPlate(peekHolePose(0, 0.22).x, peekHolePose(0, 0.22).z);
  assert.ok(Math.abs(approach.x - restPlate.x) < 2, `approach holds the rest seat ${approach.x}`);
  assert.ok(peekHolePose(0, 0.22).peel < 0.05, 'cards stay flat until the fist covers them');
  const sliding = projectFeltToPlate(peekHolePose(0, 0.38).x, peekHolePose(0, 0.38).z);
  assert.ok(sliding.x < restPlate.x - 40, `pair slides under the arriving fist ${sliding.x}`);
  assert.ok(sliding.y > 520, `arriving pair stays down by the hand ${sliding.y}`);
  const lowered = projectFeltToPlate(peekHolePose(0, 0.64).x, peekHolePose(0, 0.64).z);
  // As the fist drops, the open hand covers the pair. A card right of the palm
  // sits on the felt beside the fingers.
  assert.ok(lowered.x > 450 && lowered.x < 500, `lowered peek x ${lowered.x}`);
  assert.ok(lowered.y > 478 && lowered.y < 528, `lowered peek y ${lowered.y}`);
  assert.ok(peekHolePose(0, 0.64).peel < 0.5, 'bend eases as the fist drops');
  const settling = projectFeltToPlate(peekHolePose(0, 0.84).x, peekHolePose(0, 0.84).z);
  assert.ok(settling.x > 440 && settling.x < 500, `settling peek x ${settling.x}`);
  assert.ok(settling.y > 520, `settling pair stays under the hand ${settling.y}`);
  assert.ok(peekHolePose(0, 0.84).peel < 0.2, 'corner settles with the fist');
  const held = projectFeltToPlate(peekHolePose(1, 0.88).x, peekHolePose(1, 0.88).z);
  assert.ok(held.x > 450 && held.x < 510, `held card stays under the open hand ${held.x}`);
  assert.ok(held.y > 530, `held card stays down with the hand ${held.y}`);
  const late = projectFeltToPlate(peekHolePose(0, 0.96).x, peekHolePose(0, 0.96).z);
  assert.ok(late.x > 460 && late.x < 530, `late return stays under the palm ${late.x}`);
  assert.ok(late.y > 540, `late return stays down with the hand ${late.y}`);
  const almostHome = projectFeltToPlate(peekHolePose(0, 0.99).x, peekHolePose(0, 0.99).z);
  assert.ok(almostHome.x < 530, `pair stays under the palm until idle ${almostHome.x}`);
  const returning = projectFeltToPlate(peekHolePose(0, 0.74).x, peekHolePose(0, 0.74).z);
  assert.ok(returning.x > 445 && returning.x < 500, `return card stays under the palm ${returning.x}`);
  assert.ok(returning.y > 510 && returning.y < 550, `return card stays with the hand ${returning.y}`);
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
  assert.ok(startPlate.x > 832 && startPlate.x < 864 && startPlate.y > 576 && startPlate.y < 600, `push start ${startPlate.x},${startPlate.y}`);
  const early = chipPushPose(0.12);
  const earlyPlate = projectFeltToPlate(early.x, early.z);
  assert.ok(earlyPlate.x > 810 && earlyPlate.x < 842, `stack follows the lifted fingers at 0.12, x ${earlyPlate.x}`);
  // The index tip leads left as the hand lifts. The stack stays under that tip.
  const lag = projectFeltToPlate(chipPushPose(0.16).x, chipPushPose(0.16).z);
  const lag2 = projectFeltToPlate(chipPushPose(0.18).x, chipPushPose(0.18).z);
  assert.ok(lag.x > 790 && lag.x < 822, `stack stays with the fingers at 0.16, x ${lag.x}`);
  assert.ok(lag2.x > 780 && lag2.x < 812, `stack stays with the fingers at 0.18, x ${lag2.x}`);
  const reach = chipPushPose(0.41);
  const reachPlate = projectFeltToPlate(reach.x, reach.z);
  // The stack follows the fingers forward, then parks on the bet line ahead of
  // the hole cards so the chips do not cover the pair.
  assert.ok(reachPlate.x > 642 && reachPlate.x < 674, `push reach x ${reachPlate.x}`);
  assert.ok(reachPlate.y > 506 && reachPlate.y < 530, `push reach y ${reachPlate.y}`);
  // Board cards end at plate y 490. A centered stack on that line covers the flop,
  // and the gap down to the hero pair is shorter than the stack. Park to the right
  // of the pair, below the board, and inside the 390 portrait crop (plate x <= 806).
  assert.ok(endPlate.x > 732 && endPlate.x < 764, `push end x ${endPlate.x}`);
  assert.ok(endPlate.y > 536 && endPlate.y < 556, `push end y ${endPlate.y}`);
  // A short stack still rises ~36 plate px above its felt center. Board cards
  // end at plate y 490, so the center has to sit low enough to clear them.
  assert.ok(endPlate.y - 36 > 490, `bet stack top must clear the board, y ${endPlate.y}`);
  assert.ok(endPlate.x - 50 > 663, `bet stack must clear the hero pair, x ${endPlate.x}`);
  assert.ok(endPlate.x + 50 < 806, `bet stack must stay inside the portrait crop, x ${endPlate.x}`);
  assert.ok(Math.hypot(heldPlate.x - endPlate.x, heldPlate.y - endPlate.y) < 2, 'stack stays on the bet line after the hand returns');
  assert.ok(Math.hypot(mid.x - start.x, mid.z - start.z) > 0.04);
  assert.ok(CHIP_DISPLAY_SCALE < 1.05);
  assert.ok(stackedChipCount(1000) >= 10, `a large bet stays a real stack, count ${stackedChipCount(1000)}`);
});

function chipRadiusPx(px: number, py: number): number {
  const felt = platePixelToFelt(px, py);
  const edge = projectFeltToPlate(felt.x + 0.0195, felt.z);
  return Math.abs(edge.x - px);
}

function boardBoxes(): Array<{ left: number; right: number; top: number; bottom: number }> {
  return PLATE_ANCHORS.board.map(([x, , z]) => {
    const corners = ([[-CARD_WIDTH_M / 2, -CARD_LENGTH_M / 2], [CARD_WIDTH_M / 2, -CARD_LENGTH_M / 2], [CARD_WIDTH_M / 2, CARD_LENGTH_M / 2], [-CARD_WIDTH_M / 2, CARD_LENGTH_M / 2]] as Array<[number, number]>).map(([lx, lz]) =>
      projectFeltToPlate(x + lx, z + lz)
    );
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  });
}

test('opponent bets stay off the board, the hole cards, and each other', () => {
  const boards = boardBoxes();
  const boardLeft = Math.min(...boards.map((b) => b.left));
  const boardRight = Math.max(...boards.map((b) => b.right));
  const boardTop = Math.min(...boards.map((b) => b.top));
  const pot = projectFeltToPlate(PLATE_ANCHORS.pot[0], PLATE_ANCHORS.pot[2]);
  const button = projectFeltToPlate(PLATE_ANCHORS.button[0], PLATE_ANCHORS.button[2]);
  const bets = [1, 2, 3, 4].map((visual) => {
    const plate = opponentBetPlate(visual);
    return { visual, ...plate, radius: chipRadiusPx(plate.x, plate.y) };
  });

  for (const bet of bets) {
    const clearOfBoard =
      bet.x + bet.radius < boardLeft - 6 ||
      bet.x - bet.radius > boardRight + 6 ||
      bet.y + 8 < boardTop - 6;
    assert.ok(clearOfBoard, `seat ${bet.visual} bet ${bet.x},${bet.y} covers the board`);
    const card = projectFeltToPlate(
      (opponentHolePose(bet.visual, 0).x + opponentHolePose(bet.visual, 1).x) / 2,
      (opponentHolePose(bet.visual, 0).z + opponentHolePose(bet.visual, 1).z) / 2
    );
    assert.ok(
      Math.hypot(bet.x - card.x, bet.y - card.y) > bet.radius + 28,
      `seat ${bet.visual} bet covers that seat's cards`
    );
    assert.ok(Math.hypot(bet.x - pot.x, bet.y - pot.y) > bet.radius + 42, `seat ${bet.visual} bet hits the pot`);
    assert.ok(Math.hypot(bet.x - button.x, bet.y - button.y) > bet.radius + 16, `seat ${bet.visual} bet hits the button`);
  }

  for (let i = 0; i < bets.length; i++) {
    for (let j = i + 1; j < bets.length; j++) {
      const gap = Math.hypot(bets[i].x - bets[j].x, bets[i].y - bets[j].y);
      assert.ok(gap > bets[i].radius + bets[j].radius + 6, `seat ${bets[i].visual} and ${bets[j].visual} bets overlap`);
    }
  }

  // The settled hero stack parks right of the pair and below the board.
  const hero = projectFeltToPlate(chipPushPose(1).x, chipPushPose(1).z);
  const heroRadius = chipRadiusPx(hero.x, hero.y);
  assert.ok(hero.y - 36 > boardTop + 8, `hero bet climbs into the board, y ${hero.y}`);
  assert.ok(hero.x - heroRadius > 665 + 8, `hero bet covers the pair, x ${hero.x}`);
});

test('chips stay true casino size beside the cards', () => {
  // Real chip is 39 mm across and about 3.3 mm thick. A card is 63.5 mm wide,
  // so the chip is about 0.62 of a card width. The old 2.75 display scale made
  // a $100 stack wider than the card beside it.
  const felt = platePixelToFelt(640, 520);
  const radius = 0.0205 * CHIP_DISPLAY_SCALE;
  const left = projectFeltToPlate(felt.x - radius, felt.z);
  const right = projectFeltToPlate(felt.x + radius, felt.z);
  const chipPx = Math.abs(right.x - left.x);
  const cardLeft = projectFeltToPlate(felt.x - CARD_WIDTH_M / 2, felt.z);
  const cardRight = projectFeltToPlate(felt.x + CARD_WIDTH_M / 2, felt.z);
  const cardPx = Math.abs(cardRight.x - cardLeft.x);
  const ratio = chipPx / cardPx;
  assert.ok(ratio > 0.58 && ratio < 0.66, `chip/card width ratio ${ratio.toFixed(3)}`);
  assert.ok(CHIP_DISPLAY_SCALE < 1.05, `display scale ${CHIP_DISPLAY_SCALE}`);
  assert.ok(stackedChipCount(100) >= 8, `a $100 stack stays a real pile, count ${stackedChipCount(100)}`);
  assert.ok(stackedChipCount(100) <= 16, `a $100 stack stays a real pile, count ${stackedChipCount(100)}`);
});

test('portrait cover-fills the screen and keeps the dealer in the middle', () => {
  setPlatePanX(0);
  const fit = fitPlate(390, 844);
  assert.ok(fit.width >= 390 - 0.5);
  assert.ok(fit.height >= 844 - 0.5);
  assert.ok(fit.left < 0);
  const dealer = fit.left + (640 / 1280) * fit.width;
  assert.ok(Math.abs(dealer - 195) < 8, `dealer x ${dealer}`);
});

test('portrait pan brings an inner opponent onto the cover crop', () => {
  setPlatePanX(0);
  const centered = fitPlate(390, 844);
  const elena = centered.left + (422 / 1280) * centered.width;
  assert.ok(elena < 0, `centered crop hides 서연, x ${elena}`);
  setPlatePanX(panToCenterPlateX(422, 390, 844));
  const left = fitPlate(390, 844);
  const elenaIn = left.left + (422 / 1280) * left.width;
  assert.ok(elenaIn > 40 && elenaIn < 350, `서연 stays on screen, x ${elenaIn}`);
  assert.ok(left.width >= 390 - 0.5 && left.height >= 844 - 0.5);
  assert.ok(left.left <= 0 && left.left + left.width >= 390);
  setPlatePanX(panToCenterPlateX(862, 390, 844));
  const right = fitPlate(390, 844);
  const minsu = right.left + (862 / 1280) * right.width;
  assert.ok(minsu > 40 && minsu < 350, `도윤 stays on screen, x ${minsu}`);
  assert.ok(right.left <= 0 && right.left + right.width >= 390);
  setPlatePanX(0);
});

test('plate pixels unproject back onto the felt', () => {
  const felt = platePixelToFelt(640, 545);
  const plate = projectFeltToPlate(felt.x, felt.z);
  assert.ok(Math.abs(plate.x - 640) < 1.5);
  assert.ok(Math.abs(plate.y - 545) < 1.5);
});
