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
  const left = nameplatePlacement(40, 180, 390, 844);
  assert.ok(left.left >= 8);
  assert.ok(left.left + left.width <= 40 || left.left === 8);
  assert.ok(left.top > 180);
  const right = nameplatePlacement(350, 180, 390, 844);
  assert.ok(right.left >= 350 || right.left === 390 - right.width - 8);
  assert.ok(right.left + right.width <= 382);
  assert.notEqual(Math.round(left.left), Math.round(right.left));
});

test('raise drawer opens only from the raise control and closes after the turn', () => {
  assert.equal(nextRaiseDrawer(false, 'raise'), true);
  assert.equal(nextRaiseDrawer(true, 'confirm'), false);
  assert.equal(nextRaiseDrawer(true, 'cancel'), false);
  assert.equal(nextRaiseDrawer(true, 'turn-end'), false);
  assert.equal(nextRaiseDrawer(false, 'turn-end'), false);
  assert.ok(HUD_TOAST_MS >= 1800 && HUD_TOAST_MS <= 4000);
});
