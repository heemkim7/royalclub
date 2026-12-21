import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectDoubleTap,
  detectHorizontalSwipe,
  detectStrongDownSwipe,
  getPotChipTowerSpec,
  getPotClinkIntensity,
  getTableHeatLevel,
  getDealerPuckAnchor,
  getDealerShoeOrigin,
  getSeatChipStackSpec,
  maskHoldemHandHint,
  maskSevenPokerHandHint,
  resolveHwatuTease,
  resolveOpponentTellKind,
  resolvePlayingCardTease,
  resolveSeotdaStampLabel,
  screenXToPan,
  shouldBlackjackDealerPeek,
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

test('getTableHeatLevel escalates smoothly with pot ratio, street, and raise streak', () => {
  assert.equal(getTableHeatLevel(200, 100, false, 0), 0);
  assert.equal(getTableHeatLevel(900, 100, false, 0), 1);
  assert.equal(getTableHeatLevel(2200, 100, false, 0), 2);
  assert.equal(getTableHeatLevel(2200, 100, true, 2), 3);
  assert.equal(getTableHeatLevel(6000, 100, true, 3), 3);
});

test('squeeze tease resolvers classify premium vs dull cards accurately', () => {
  assert.equal(resolvePlayingCardTease('A'), 'gold');
  assert.equal(resolvePlayingCardTease('K'), 'gold');
  assert.equal(resolvePlayingCardTease('Q'), 'crimson');
  assert.equal(resolvePlayingCardTease('4'), 'dull');
  assert.equal(resolvePlayingCardTease('8'), 'none');

  assert.equal(resolveHwatuTease({ month: 3, isGwang: true }), 'gold');
  assert.equal(resolveHwatuTease({ month: 8, kind: 'pi' }), 'crimson');
  assert.equal(resolveHwatuTease({ month: 4, kind: 'pi' }), 'dull');
});

test('shouldBlackjackDealerPeek is true only for Ace or ten-value upcards before the hole is shown', () => {
  assert.equal(shouldBlackjackDealerPeek(14, false), true);
  assert.equal(shouldBlackjackDealerPeek(13, false), true);
  assert.equal(shouldBlackjackDealerPeek(10, false), true);
  assert.equal(shouldBlackjackDealerPeek(9, false), false);
  assert.equal(shouldBlackjackDealerPeek(14, true), false);
  assert.equal(shouldBlackjackDealerPeek(null, false), false);
});

test('getSeatChipStackSpec grows multi-denomination columns with chip count', () => {
  const empty = getSeatChipStackSpec(0, 100);
  const small = getSeatChipStackSpec(180, 100);
  const mid = getSeatChipStackSpec(2400, 100);
  const rich = getSeatChipStackSpec(18000, 100);
  assert.equal(empty.totalVisualChips, 0);
  assert.ok(small.totalVisualChips >= 1);
  assert.ok(small.totalVisualChips < mid.totalVisualChips);
  assert.ok(mid.totalVisualChips < rich.totalVisualChips);
  assert.ok(rich.columns.length >= 2);
});

test('getDealerShoeOrigin sits at the dealer rail for playing cards and hwatu decks', () => {
  const playing = getDealerShoeOrigin('playing');
  const hwatu = getDealerShoeOrigin('hwatu');
  assert.ok(playing.x > 30 && playing.x < 45);
  assert.ok(playing.y <= 22);
  assert.ok(hwatu.x > 30 && hwatu.x < 45);
  assert.ok(hwatu.y <= 22);
});

test('getDealerPuckAnchor parks the button beside the dealer seat, not between cards', () => {
  const hero = getDealerPuckAnchor(50, 86);
  assert.ok(hero.x >= 70);
  assert.ok(hero.y >= 86);
  const top = getDealerPuckAnchor(50, 14);
  assert.ok(top.y > 14);
});

test('resolveSeotdaStampLabel maps signature Seotda moments to compact calligraphy seals', () => {
  assert.equal(resolveSeotdaStampLabel('38광땡!!'), '三八광땡');
  assert.equal(resolveSeotdaStampLabel('18광땡!'), '광땡');
  assert.equal(resolveSeotdaStampLabel('어사출두!'), '어사');
  assert.equal(resolveSeotdaStampLabel('땡잡이!'), '잡이');
  assert.equal(resolveSeotdaStampLabel('장땡!'), '장땡');
  assert.equal(resolveSeotdaStampLabel('구사 재경기!'), '재경기');
  assert.equal(resolveSeotdaStampLabel('7끗'), null);
});

