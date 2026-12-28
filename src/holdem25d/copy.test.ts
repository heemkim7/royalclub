import assert from 'node:assert/strict';
import test from 'node:test';
import { actionBadge, handStrengthPill, raisePresetAmount, winnerBanner } from './copy.ts';

test('hand strength pill stays hidden until the hero reveals', () => {
  assert.equal(handStrengthPill('원 페어 · K', false, false), '카드 확인 중...');
  assert.equal(handStrengthPill('원 페어 · K', true, false), '원 페어 · K');
  assert.equal(handStrengthPill('투 페어 · K, 9', false, true), '투 페어 · K, 9');
});

test('action badges use the table language', () => {
  assert.equal(actionBadge('CHECK')?.label, '체크');
  assert.equal(actionBadge('CALL')?.label, '콜');
  assert.equal(actionBadge('RAISE')?.label, '레이즈');
  assert.equal(actionBadge('ALL_IN')?.label, '올인');
  assert.equal(actionBadge('FOLD')?.label, '폴드');
});

test('winner banner names the winner, hand, and chips', () => {
  assert.equal(
    winnerBanner({ hero: true, name: '나', handNameKo: '투 페어', amount: 6200 }),
    '내 승리! +₩6,200',
  );
  assert.equal(
    winnerBanner({ hero: false, name: '민준 (AI)', handNameKo: '투 페어', amount: 4800 }),
    '민준 승리 · 투 페어 +₩4,800',
  );
});

test('raise presets stay inside the legal raise window', () => {
  assert.equal(raisePresetAmount({ pot: 600, currentBet: 100, fraction: 1 / 3, minRaiseTo: 200, maxRaiseTo: 4000 }), 300);
  assert.equal(raisePresetAmount({ pot: 600, currentBet: 100, fraction: 1, minRaiseTo: 200, maxRaiseTo: 4000 }), 700);
  assert.equal(raisePresetAmount({ pot: 100, currentBet: 0, fraction: 0.5, minRaiseTo: 100, maxRaiseTo: 80 }), 80);
});
