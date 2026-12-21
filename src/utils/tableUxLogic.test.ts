import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SQUEEZE_REVEAL_THRESHOLD,
  THROW_PROP_IDS,
  THROW_RATE_LIMIT_MS,
  applyWinStreakUpdate,
  computeSlidePeel,
  isAllowedThrowProp,
  isBigHandFinisher,
  isHandActivelyInProgress,
  maskSeotdaHandHint,
  shouldConfirmTableExit,
  shouldSnapSqueezeOpen,
  shouldSpringSqueezeBack,
  streakBadgeLabel,
} from './tableUxLogic.ts';

test('slide peel maps vertical and slight diagonal drag onto 0..1 progress', () => {
  assert.equal(computeSlidePeel(0, 0, 80), 0);
  assert.ok(computeSlidePeel(0, 40, 80) > 0.45 && computeSlidePeel(0, 40, 80) < 0.55);
  assert.equal(computeSlidePeel(0, 90, 80), 1);
  const diagonal = computeSlidePeel(18, 36, 80);
  assert.ok(diagonal > 0.4 && diagonal < 0.7);
  assert.equal(computeSlidePeel(0, -20, 80), 0);
});

test('squeeze springs back below ~55% and snaps open at or past the threshold', () => {
  assert.equal(SQUEEZE_REVEAL_THRESHOLD, 0.55);
  assert.equal(shouldSpringSqueezeBack(0.54), true);
  assert.equal(shouldSnapSqueezeOpen(0.54), false);
  assert.equal(shouldSpringSqueezeBack(0.55), false);
  assert.equal(shouldSnapSqueezeOpen(0.55), true);
  assert.equal(shouldSnapSqueezeOpen(0.9), true);
});

test('throw prop allowlist accepts only the five cosmetic props', () => {
  assert.deepEqual([...THROW_PROP_IDS], ['tomato', 'cash', 'champagne', 'ice', 'bomb']);
  assert.equal(isAllowedThrowProp('tomato'), true);
  assert.equal(isAllowedThrowProp('bomb'), true);
  assert.equal(isAllowedThrowProp('nuke'), false);
  assert.equal(isAllowedThrowProp(''), false);
  assert.equal(isAllowedThrowProp({ id: 'tomato' }), false);
  assert.equal(THROW_RATE_LIMIT_MS, 1500);
});

test('exit confirmation is required only when seated during an active hand', () => {
  assert.equal(shouldConfirmTableExit({ seated: true, handInProgress: true }), true);
  assert.equal(shouldConfirmTableExit({ seated: true, handInProgress: false }), false);
  assert.equal(shouldConfirmTableExit({ seated: false, handInProgress: true }), false);
  assert.equal(isHandActivelyInProgress('holdem', 'PREFLOP'), true);
  assert.equal(isHandActivelyInProgress('holdem', 'SHOWDOWN'), false);
  assert.equal(isHandActivelyInProgress('holdem', 'WAITING'), false);
  assert.equal(isHandActivelyInProgress('blackjack', 'PLAYING'), true);
  assert.equal(isHandActivelyInProgress('blackjack', 'ROUND_END'), false);
  assert.equal(isHandActivelyInProgress('seotda_2', 'BET_1'), true);
  assert.equal(isHandActivelyInProgress('seven_poker', 'BET_7'), true);
});

test('win streaks increment on consecutive wins and reset on a loss', () => {
  let streaks: Record<string, number> = {};
  streaks = applyWinStreakUpdate(streaks, ['a'], ['a', 'b']);
  assert.equal(streaks.a, 1);
  assert.equal(streaks.b, 0);
  streaks = applyWinStreakUpdate(streaks, ['a'], ['a', 'b']);
  assert.equal(streaks.a, 2);
  assert.equal(streakBadgeLabel(2), '🔥 2연승');
  assert.equal(streakBadgeLabel(1), null);
  streaks = applyWinStreakUpdate(streaks, ['b'], ['a', 'b']);
  assert.equal(streaks.a, 0);
  assert.equal(streaks.b, 1);
});

test('big-hand finisher matches the requested premium hands and all-in comebacks', () => {
  assert.equal(isBigHandFinisher({ handNameKo: '38광땡' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '13광땡' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '장땡' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '블랙잭' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '로열 플러시' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '스트레이트 플러시' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '포카드 (A)' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '풀하우스 (K·Q)' }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '원페어', allInComeback: true }), true);
  assert.equal(isBigHandFinisher({ handNameKo: '원페어' }), false);
  assert.equal(isBigHandFinisher({ handNameKo: '망통' }), false);
});

test('seotda rank spoiler stays masked until squeeze cards are opened', () => {
  assert.equal(maskSeotdaHandHint('광땡', false, false), '패 확인 중...');
  assert.equal(maskSeotdaHandHint('광땡', true, false), '광땡');
  assert.equal(maskSeotdaHandHint('광땡', false, true), '광땡');
  assert.equal(maskSeotdaHandHint(null, false, false), null);
});
