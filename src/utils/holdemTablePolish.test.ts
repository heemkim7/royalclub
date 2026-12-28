import assert from 'node:assert/strict';
import test from 'node:test';
import {
  actionBadgeLabel,
  dealFlightTiming,
  formatShowdownHandRankKo,
  getBetSpotAnchor,
  holdemQuickBetPresets,
  holdemSeatBetOffsetClass,
  holdemSeatCardPlacement,
  isPremiumWinHand,
  shouldDimShowdownHoleCard,
  turnTimerStroke,
  turnTimerTone,
} from './holdemTablePolish.ts';

test('showdown hand ranks render with readable Korean spacing', () => {
  assert.equal(formatShowdownHandRankKo('원페어'), '원 페어');
  assert.equal(formatShowdownHandRankKo('투페어'), '투 페어');
  assert.equal(formatShowdownHandRankKo('트리플'), '트리플');
  assert.equal(formatShowdownHandRankKo('스트레이트'), '스트레이트');
  assert.equal(formatShowdownHandRankKo('플러시'), '플러시');
  assert.equal(formatShowdownHandRankKo('풀하우스'), '풀하우스');
  assert.equal(formatShowdownHandRankKo('하이카드'), '하이 카드');
});

test('turn timer ring shifts green to amber to red as time runs out', () => {
  assert.equal(turnTimerTone(0.9), 'green');
  assert.equal(turnTimerTone(0.3), 'amber');
  assert.equal(turnTimerTone(0.1), 'red');
  assert.equal(turnTimerStroke('green'), '#34D399');
  assert.equal(turnTimerStroke('amber'), '#F59E0B');
  assert.equal(turnTimerStroke('red'), '#F43F5E');
});

test('action badges stay short and color-coded for table pills', () => {
  assert.equal(actionBadgeLabel('CHECK'), '체크');
  assert.equal(actionBadgeLabel('CALL', 200), '콜 200');
  assert.equal(actionBadgeLabel('RAISE', 600), '레이즈 600');
  assert.equal(actionBadgeLabel('ALL_IN'), '올인');
  assert.equal(actionBadgeLabel('FOLD'), '폴드');
});

test('quick-bet chips cover 1/3, 1/2, pot, and all-in within raise bounds', () => {
  const presets = holdemQuickBetPresets({
    minRaiseTo: 200,
    maxRaiseTo: 5000,
    currentBet: 100,
    potSize: 300,
  });
  assert.deepEqual(
    presets.map((p) => p.shortLabel),
    ['1/3', '1/2', '팟', '올인']
  );
  assert.equal(presets[3].value, 5000);
  for (const preset of presets) {
    assert.ok(preset.value >= 200 && preset.value <= 5000);
  }
});

test('bet spots sit between each seat and the pot, and dealing stays snappy', () => {
  const seat = getBetSpotAnchor(0, 6);
  assert.ok(seat.y < 86 && seat.y > 46);
  assert.equal(dealFlightTiming(0).durationMs, 260);
  assert.ok(dealFlightTiming(3).delayMs > dealFlightTiming(1).delayMs);
});

test('top seats park hole cards toward the felt so showdown reveals stay unclipped', () => {
  assert.equal(holdemSeatCardPlacement({ visualIdx: 0, maxSeats: 6, isHero: true }), 'above');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 2, maxSeats: 6, isHero: false }), 'below');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 3, maxSeats: 6, isHero: false }), 'beside');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 3, maxSeats: 6, isHero: false, showdown: true }), 'showdown-top');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 4, maxSeats: 6, isHero: false }), 'below');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 1, maxSeats: 6, isHero: false }), 'rail-left');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 5, maxSeats: 6, isHero: false }), 'rail-right');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 1, maxSeats: 6, isHero: false, showdown: true }), 'showdown-bl');
  assert.equal(holdemSeatCardPlacement({ visualIdx: 5, maxSeats: 6, isHero: false, showdown: true }), 'showdown-br');
});

test('premium win hands get the richer celebration flourish', () => {
  assert.equal(isPremiumWinHand('플러시'), true);
  assert.equal(isPremiumWinHand('풀하우스'), true);
  assert.equal(isPremiumWinHand('포카드'), true);
  assert.equal(isPremiumWinHand('스트레이트 플러시'), true);
  assert.equal(isPremiumWinHand('원페어'), false);
  assert.equal(isPremiumWinHand('하이카드'), false);
});

test('mobile six-max bet pills park in the open felt lane', () => {
  assert.match(holdemSeatBetOffsetClass(1, 6), /max-sm:left-\[calc\(100%\+2px\)\]/);
  assert.match(holdemSeatBetOffsetClass(2, 6), /max-sm:top-\[calc\(100%\+3px\)\]/);
  assert.match(holdemSeatBetOffsetClass(3, 6), /max-sm:top-\[calc\(100%\+8px\)\]/);
  assert.match(holdemSeatBetOffsetClass(5, 6), /max-sm:right-\[calc\(100%\+2px\)\]/);
});

test('showdown dims every hole card that is not in the winning five', () => {
  const winning = new Set(['14-s', '13-s']);
  assert.equal(
    shouldDimShowdownHoleCard({
      street: 'SHOWDOWN',
      wonByFold: false,
      winningCardKeys: winning,
      cardKey: '2-h',
      folded: false,
    }),
    true
  );
  assert.equal(
    shouldDimShowdownHoleCard({
      street: 'SHOWDOWN',
      wonByFold: false,
      winningCardKeys: winning,
      cardKey: '14-s',
      folded: false,
    }),
    false
  );
});
