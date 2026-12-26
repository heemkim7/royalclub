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

  // Beside the head, clear of the face, the rail cards, and the hands.
  const landscape = nameplatePlacement(157, 91, 844, 390, 'left', 120, 221);
  assert.ok(landscape.left + landscape.width <= 157 - 20);
  assert.ok(landscape.left >= 8);
  assert.ok(landscape.top + landscape.height < 180);
  const desktop = nameplatePlacement(150, 208, 1280, 800, 'left', 168, 448);
  assert.ok(desktop.left + desktop.width <= 150 - 20);
  assert.ok(desktop.top < 208 + 20);
  const right = nameplatePlacement(1132, 208, 1280, 800, 'right', 1112, 448);
  assert.ok(right.left >= 1132 + 20);
  assert.ok(right.left + right.width <= 1272);
  const elena = nameplatePlacement(422, 228, 1280, 800, 'left', 430, 458);
  assert.ok(elena.left + elena.width <= 422 - 20);
});

test('raise drawer opens only from the raise control and closes after the turn', () => {
  assert.equal(nextRaiseDrawer(false, 'raise'), true);
  assert.equal(nextRaiseDrawer(true, 'confirm'), false);
  assert.equal(nextRaiseDrawer(true, 'cancel'), false);
  assert.equal(nextRaiseDrawer(true, 'turn-end'), false);
  assert.equal(nextRaiseDrawer(false, 'turn-end'), false);
  assert.ok(HUD_TOAST_MS >= 1800 && HUD_TOAST_MS <= 4000);
});
