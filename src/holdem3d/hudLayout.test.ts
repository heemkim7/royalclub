import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HUD_TAP_MIN_PX,
  HUD_TOAST_MS,
  idleHudCoverage,
  nameplatePlacement,
  nextRaiseDrawer,
} from './hudLayout.ts';

test('idle mobile HUD stays under 20 percent of the screen', () => {
  assert.ok(idleHudCoverage(390, 844, false) < 0.2);
  assert.ok(idleHudCoverage(844, 390, false) < 0.2);
  assert.ok(idleHudCoverage(1280, 800, false) < 0.2);
});

test('my-turn actions stay in the corners and tap targets are at least 44 px', () => {
  assert.ok(HUD_TAP_MIN_PX >= 44);
  assert.ok(idleHudCoverage(390, 844, true) < 0.34);
  assert.ok(idleHudCoverage(844, 390, true) < 0.36);
});

test('nameplates sit beside the face and stay inside the viewport', () => {
  const portraitLeft = nameplatePlacement(70, 220, 390, 844, 'left');
  assert.ok(portraitLeft.left >= 8);
  assert.ok(portraitLeft.top < 280);
  assert.ok(portraitLeft.top + portraitLeft.height < 360);
  const portraitRight = nameplatePlacement(320, 220, 390, 844, 'right');
  assert.ok(portraitRight.left + portraitRight.width <= 382);
  assert.notEqual(Math.round(portraitLeft.left), Math.round(portraitRight.left));

  // Above the hair on a tall view, and outside the head when the view is short.
  const landscape = nameplatePlacement(157, 91, 844, 390, 'left', 120, 221);
  assert.ok(landscape.left >= 8);
  assert.ok(landscape.top >= 8);
  assert.ok(landscape.top >= 120, `outer plate should sit under the chin, top ${landscape.top}`);
  // 민준's head on the 844×390 contain-fit spans well past 36 px from the face center.
  const landscapeFace = { x: 157 - 58, y: 91 - 42, w: 116, h: 86 };
  const overlapsFace =
    landscape.left < landscapeFace.x + landscapeFace.w &&
    landscape.left + landscape.width > landscapeFace.x &&
    landscape.top < landscapeFace.y + landscapeFace.h &&
    landscape.top + landscape.height > landscapeFace.y;
  assert.equal(overlapsFace, false);
  const jackLand = nameplatePlacement(688, 91, 844, 390, 'right');
  assert.ok(jackLand.left + jackLand.width <= 836);
  assert.ok(jackLand.top >= 120, `지우 plate top ${jackLand.top}`);
  const doyun = nameplatePlacement(542, 106, 844, 390, 'right');
  const doyunFace = { x: 542 - 52, y: 106 - 40, w: 104, h: 82 };
  const doyunOverlap =
    doyun.left < doyunFace.x + doyunFace.w &&
    doyun.left + doyun.width > doyunFace.x &&
    doyun.top < doyunFace.y + doyunFace.h &&
    doyun.top + doyun.height > doyunFace.y;
  assert.equal(doyunOverlap, false);
  const seoyeon = nameplatePlacement(304, 102, 844, 390, 'left');
  assert.ok(seoyeon.left + seoyeon.width <= 304 - 52, `서연 plate right ${seoyeon.left + seoyeon.width}`);
  assert.ok(seoyeon.left + seoyeon.width < 360, '서연 plate stays off the dealer');
  const desktop = nameplatePlacement(150, 208, 1280, 800, 'left', 168, 448);
  assert.ok(desktop.top + desktop.height <= 208 - 48);
  assert.ok(Math.abs(desktop.left + desktop.width / 2 - 150) < 8);
  const right = nameplatePlacement(1132, 208, 1280, 800, 'right', 1112, 448);
  assert.ok(right.top + right.height <= 208 - 48);
  assert.ok(right.left + right.width <= 1272);
  // A hat brim sits well above the face center. Keep the plate over the head, not on the brim.
  const jack = nameplatePlacement(1132, 168, 1280, 720, 'right');
  assert.ok(Math.abs(jack.left + jack.width / 2 - 1132) < 12, `jack plate left ${jack.left}`);
  assert.ok(jack.top >= 56);
  assert.ok(jack.top + jack.height <= 168 - 24);
  const elena = nameplatePlacement(422, 228, 1280, 800, 'left', 430, 458);
  assert.ok(elena.top + elena.height <= 228 - 48);
});

test('raise drawer opens only from the raise control and closes after the turn', () => {
  assert.equal(nextRaiseDrawer(false, 'raise'), true);
  assert.equal(nextRaiseDrawer(true, 'confirm'), false);
  assert.equal(nextRaiseDrawer(true, 'cancel'), false);
  assert.equal(nextRaiseDrawer(true, 'turn-end'), false);
  assert.equal(nextRaiseDrawer(false, 'turn-end'), false);
  assert.ok(HUD_TOAST_MS >= 1800 && HUD_TOAST_MS <= 4000);
});
