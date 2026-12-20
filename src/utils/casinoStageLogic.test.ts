import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectDoubleTap,
  detectHorizontalSwipe,
  detectStrongDownSwipe,
  getPotChipTowerSpec,
  getPotClinkIntensity,
  maskHoldemHandHint,
  maskSevenPokerHandHint,
  resolveOpponentTellKind,
  screenXToPan,
  shouldShowOpponentTell,
} from './casinoStageLogic.ts';

test('screenXToPan clamps smoothly between -0.75 and +0.75', () => {
  assert.equal(screenXToPan(50), 0);
  assert.equal(screenXToPan(0), -0.75);
  assert.equal(screenXToPan(100), 0.75);
  assert.equal(screenXToPan(-20), -0.75);
  assert.equal(screenXToPan(150), 0.75);
  assert.ok(screenXToPan(14) < -0.5);
  assert.ok(screenXToPan(86) > 0.5);
});

test('getPotChipTowerSpec scales columns and chip heights upward with pot size', () => {
  assert.equal(getPotChipTowerSpec(0).totalVisualChips, 0);
  const small = getPotChipTowerSpec(200, 100);
  const medium = getPotChipTowerSpec(1200, 100);
  const large = getPotChipTowerSpec(3500, 100);
  const massive = getPotChipTowerSpec(10000, 100);

  assert.equal(small.tier, 'small');
  assert.equal(medium.tier, 'medium');
  assert.equal(large.tier, 'large');
  assert.equal(massive.tier, 'massive');
  assert.ok(small.totalVisualChips < medium.totalVisualChips);
  assert.ok(medium.totalVisualChips < large.totalVisualChips);
  assert.ok(large.totalVisualChips < massive.totalVisualChips);
});

test('detectDoubleTap detects close quick double-taps and rejects slow or far taps', () => {
  const prev = { x: 200, y: 150, timeMs: 1000 };
  assert.equal(detectDoubleTap(prev, 212, 160, 1220), true);
  assert.equal(detectDoubleTap(prev, 212, 160, 1500), false);
  assert.equal(detectDoubleTap(prev, 290, 160, 1200), false);
  assert.equal(detectDoubleTap(prev, 200, 150, 1020), false);
  assert.equal(detectDoubleTap(null, 200, 150, 1200), false);
});

test('detectHorizontalSwipe distinguishes Blackjack Stand wave from vertical scroll', () => {
  assert.equal(detectHorizontalSwipe(72, 10, 220), true);
  assert.equal(detectHorizontalSwipe(-68, -8, 260), true);
  assert.equal(detectHorizontalSwipe(25, 4, 180), false);
  assert.equal(detectHorizontalSwipe(55, 60, 200), false);
  assert.equal(detectHorizontalSwipe(80, 5, 800), false);
});

test('detectStrongDownSwipe detects brisk downward Seotda slam only', () => {
  assert.equal(detectStrongDownSwipe(4, 70, 180), true);
  assert.equal(detectStrongDownSwipe(5, -60, 180), false); // upward squeeze is NOT a slam
  assert.equal(detectStrongDownSwipe(80, 60, 180), false); // mostly horizontal
  assert.equal(detectStrongDownSwipe(0, 46, 520), false); // too slow
  assert.equal(detectStrongDownSwipe(0, 24, 90), false); // too short
});

test('shouldShowOpponentTell activates only after 3s on active opponent turns', () => {
  assert.equal(shouldShowOpponentTell(2999, false, true), false);
  assert.equal(shouldShowOpponentTell(3000, false, true), true);
  assert.equal(shouldShowOpponentTell(5000, true, true), false);
  assert.equal(shouldShowOpponentTell(5000, false, false), false);
  assert.equal(resolveOpponentTellKind(0, 2000, 100), 'sweat');
});

test('spoiler masking hides hand ranks until squeeze cards are revealed', () => {
  assert.equal(maskHoldemHandHint('풀하우스', false, false), '카드 확인 중...');
  assert.equal(maskHoldemHandHint('풀하우스', true, false), '풀하우스');
  assert.equal(maskHoldemHandHint('풀하우스', false, true), '풀하우스');
  assert.equal(maskHoldemHandHint(null, false, false), null);

  assert.equal(maskSevenPokerHandHint('스트레이트', true, false), '히든 확인 전');
  assert.equal(maskSevenPokerHandHint('스트레이트', false, false), '스트레이트');
  assert.equal(maskSevenPokerHandHint('스트레이트', true, true), '스트레이트');
});

test('getPotClinkIntensity scales sound layer intensity with pot ratio', () => {
  assert.deepEqual(getPotClinkIntensity(100, 100), { count: 2, heavy: false });
  assert.deepEqual(getPotClinkIntensity(600, 100), { count: 3, heavy: false });
  assert.deepEqual(getPotClinkIntensity(1500, 100), { count: 5, heavy: true });
  assert.deepEqual(getPotClinkIntensity(5000, 100), { count: 7, heavy: true });
});
