import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveBlackjackCutin,
  resolvePokerAllInCutin,
  resolvePokerBigHandCutin,
  resolvePokerShowdownCutin,
  resolveSeotdaCutin,
} from './dramaticTriggers.ts';

test('Poker: ALL-IN cut-in returns gold dramatic event', () => {
  const ev = resolvePokerAllInCutin('민수', 15000, 'ai-1');
  assert.equal(ev.title, 'ALL-IN!!');
  assert.equal(ev.theme, 'gold');
  assert.equal(ev.shake, true);
  assert.match(ev.subtitle ?? '', /민수/);
  assert.match(ev.subtitle ?? '', /15,000/);
});

test('Poker: Big hand patterns trigger cut-ins while ordinary hands return null', () => {
  const royal = resolvePokerBigHandCutin('로열 플러시', '지우', 'r-1');
  assert.equal(royal?.title, '로열 플러시!!');
  assert.equal(royal?.theme, 'electric');

  const sf = resolvePokerBigHandCutin('스트레이트 플러시', '지우', 'r-2');
  assert.equal(sf?.title, '스티플 작렬!!');
  assert.equal(sf?.theme, 'electric');

  const quads = resolvePokerBigHandCutin('포카드 (K)', '현우', 'r-3');
  assert.equal(quads?.title, '포카드!!');
  assert.equal(quads?.theme, 'gold');

  const fh = resolvePokerBigHandCutin('풀하우스 (A·K)', '서연', 'r-4');
  assert.equal(fh?.title, '풀하우스!!');
  assert.equal(fh?.theme, 'gold');

  assert.equal(resolvePokerBigHandCutin('플러시', '민수', 'n-1'), null);
  assert.equal(resolvePokerBigHandCutin('스트레이트', '민수', 'n-2'), null);
  assert.equal(resolvePokerBigHandCutin('투페어', '민수', 'n-3'), null);
  assert.equal(resolvePokerBigHandCutin('원페어', '민수', 'n-4'), null);
  assert.equal(resolvePokerBigHandCutin('하이카드', '민수', 'n-5'), null);
});

test('Poker: Showdown skips fold wins, promotes monster hands and comebacks', () => {
  assert.equal(
    resolvePokerShowdownCutin({
      id: 's-1',
      wonByFold: true,
      winnerName: '나',
      winnerHandNameKo: '로열 플러시',
      heroWon: true,
    }),
    null
  );

  const comeback = resolvePokerShowdownCutin({
    id: 's-2',
    wonByFold: false,
    winnerName: '나',
    winnerHandNameKo: '플러시',
    runnerUpHandNameKo: '스트레이트',
    heroWon: true,
  });
  assert.equal(comeback?.title, '역전승!!');
  assert.equal(comeback?.theme, 'electric');

  const normalWin = resolvePokerShowdownCutin({
    id: 's-3',
    wonByFold: false,
    winnerName: '상대',
    winnerHandNameKo: '투페어',
    runnerUpHandNameKo: '원페어',
    heroWon: false,
  });
  assert.equal(normalWin, null);

  const behindWin = resolvePokerShowdownCutin({
    id: 's-4',
    wonByFold: false,
    winnerName: '나',
    winnerHandNameKo: '원페어',
    heroWon: true,
    heroWasBehind: true,
  });
  assert.equal(behindWin?.title, '역전승!!');
});

test('Blackjack: triggers on blackjack, bust, and double_win; null on ordinary win', () => {
  const bj = resolveBlackjackCutin({ id: 'bj-1', kind: 'blackjack', actorName: '나' });
  assert.equal(bj?.title, 'BLACKJACK 21!');
  assert.equal(bj?.theme, 'gold');

  const bust = resolveBlackjackCutin({ id: 'bj-2', kind: 'bust', actorName: '나' });
  assert.equal(bust?.title, 'BUST!');
  assert.equal(bust?.theme, 'crimson');

  const dbl = resolveBlackjackCutin({ id: 'bj-3', kind: 'double_win', amount: 4000 });
  assert.equal(dbl?.title, 'DOUBLE WIN!');
  assert.match(dbl?.subtitle ?? '', /4,000/);

  assert.equal(resolveBlackjackCutin({ id: 'bj-4', kind: 'win', amount: 2000 }), null);
});

test('Seotda: triggers on 38광땡, 광땡, 장땡, 어사출두, 땡잡이, 구사/멍텅구리 구사; null on ordinary hands', () => {
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-1', isRematch: false, winnerName: '나', handNameKo: '38광땡' })?.title,
    '38광땡!!'
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-2', isRematch: false, winnerName: '나', handNameKo: '18광땡' })?.title,
    '18광땡!!'
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-3', isRematch: false, winnerName: '나', handNameKo: '장땡' })?.title,
    '장땡!!'
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-4', isRematch: false, winnerName: '나', handNameKo: '암행어사 출두!' })?.title,
    '어사출두!'
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-5', isRematch: false, winnerName: '나', handNameKo: '땡잡이!' })?.title,
    '땡잡이!'
  );
  assert.equal(
    resolveSeotdaCutin({
      id: 'sd-6',
      isRematch: true,
      rematchReasonKo: '구사! 재경기 진행',
    })?.title,
    '구사! 재경기!'
  );
  assert.equal(
    resolveSeotdaCutin({
      id: 'sd-7',
      isRematch: true,
      rematchReasonKo: '멍텅구리 구사! 재경기 진행',
    })?.title,
    '멍텅구리 구사!'
  );

  // Negative cases
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-8', isRematch: false, winnerName: '나', handNameKo: '5끗' }),
    null
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-9', isRematch: false, winnerName: '나', handNameKo: '알리' }),
    null
  );
  assert.equal(
    resolveSeotdaCutin({ id: 'sd-10', isRematch: false, winnerName: '나', handNameKo: '38광땡', wonByFold: true }),
    null
  );
});
