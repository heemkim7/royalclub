import type { HandLogEntry } from '../poker/types.ts';

export type LexioSuit = 'cloud' | 'star' | 'moon' | 'sun';

export interface LexioTile {
  id: string;
  number: number; // 1..15
  suit: LexioSuit;
}

export type LexioPhase = 'WAITING' | 'PLAYING' | 'ROUND_END';

export type LexioComboKind =
  | 'single'
  | 'pair'
  | 'triple'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_of_a_kind'
  | 'straight_flush';

export interface LexioEvalResult {
  valid: boolean;
  kind: LexioComboKind;
  count: number; // 1, 2, 3, or 5
  categoryRank: number; // for 5-card combos: 1..5
  primaryPower: number;
  secondaryPower: number;
  labelKo: string;
  error?: string;
}

export interface LexioPlayCombo {
  seatIndex: number;
  playerId: string;
  playerName: string;
  tiles: LexioTile[];
  eval: LexioEvalResult;
}

export interface LexioSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: LexioTile[];
  passedThisTrick: boolean;
  twosLeft: number;
  chipDelta: number;
  lastActionText: string | null;
}

export interface LexioState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  maxNumberInDeck: number; // 9 (3p), 13 (4p), 15 (5p)
  phase: LexioPhase;
  paused: boolean;
  seats: (LexioSeat | null)[];
  currentTrick: LexioPlayCombo | null;
  playedTiles: LexioTile[];
  lastPlayedSeatIndex: number;
  currentTurnIndex: number;
  lastWinnerSeatIndex: number;
  mustPlayCloud3: boolean;
  turnDeadline: number | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: { seq: number; kind: 'deal' | 'play' | 'pass' | 'special' | 'clear' | 'win' } | null;
  handLogs: HandLogEntry[];
}

export const LEXIO_SUIT_ORDER: Record<LexioSuit, number> = {
  cloud: 0, // 구름 (파랑)
  star: 1, // 별 (노랑)
  moon: 2, // 달 (초록)
  sun: 3, // 해 (빨강)
};

export const LEXIO_SUIT_LABEL_KO: Record<LexioSuit, string> = {
  cloud: '구름',
  star: '별',
  moon: '달',
  sun: '해',
};

function defaultRand(max: number): number {
  return Math.floor(Math.random() * max);
}

function addLog(state: LexioState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 60) {
    state.handLogs.splice(0, state.handLogs.length - 60);
  }
}

function emitSound(
  state: LexioState,
  kind: 'deal' | 'play' | 'pass' | 'special' | 'clear' | 'win'
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

/**
 * Official Lexio number power:
 * 3 (weakest=1) < 4 (2) < ... < 15 (13) < 1 (14) < 2 (strongest=15)
 */
export function getLexioNumberPower(num: number): number {
  if (num === 2) return 15;
  if (num === 1) return 14;
  return Math.max(1, num - 2);
}

export function getLexioMaxNumberForPlayers(playerCount: number): number {
  if (playerCount <= 3) return 9;
  if (playerCount === 4) return 13;
  return 15;
}

export function createLexioDeck(playerCount: number): { deck: LexioTile[]; maxNumber: number } {
  const maxNumber = getLexioMaxNumberForPlayers(playerCount);
  const suits: LexioSuit[] = ['cloud', 'star', 'moon', 'sun'];
  const deck: LexioTile[] = [];
  for (let n = 1; n <= maxNumber; n++) {
    for (const s of suits) {
      deck.push({
        id: `${n}-${s}`,
        number: n,
        suit: s,
      });
    }
  }
  return { deck, maxNumber };
}

export function sortLexioHand(hand: LexioTile[]): LexioTile[] {
  return [...hand].sort((a, b) => {
    const pa = getLexioNumberPower(a.number);
    const pb = getLexioNumberPower(b.number);
    if (pa !== pb) return pa - pb;
    return LEXIO_SUIT_ORDER[a.suit] - LEXIO_SUIT_ORDER[b.suit];
  });
}

function compareLexioEval(a: LexioEvalResult, b: LexioEvalResult): number {
  if (a.count !== b.count) return 0;
  if (a.categoryRank !== b.categoryRank) return a.categoryRank - b.categoryRank;
  if (a.primaryPower !== b.primaryPower) return a.primaryPower - b.primaryPower;
  return a.secondaryPower - b.secondaryPower;
}

function evaluateLexioStraight(
  tiles: LexioTile[],
  maxNumberInDeck: number
): { isStraight: boolean; rank: number; topSuit: number; nameTag: string } {
  const nums = tiles.map((t) => t.number).sort((a, b) => a - b);
  const unique = new Set(nums);
  if (unique.size !== 5) {
    return { isStraight: false, rank: 0, topSuit: 0, nameTag: '' };
  }

  // Official Lexio: 1-2-3-4-5 is the STRONGEST straight!
  if (nums[0] === 1 && nums[1] === 2 && nums[2] === 3 && nums[3] === 4 && nums[4] === 5) {
    const twoTile = tiles.find((t) => t.number === 2)!;
    return { isStraight: true, rank: 1000, topSuit: LEXIO_SUIT_ORDER[twoTile.suit], nameTag: '1~5' };
  }

  // Official Lexio: 2-3-4-5-6 is the SECOND strongest straight!
  if (nums[0] === 2 && nums[1] === 3 && nums[2] === 4 && nums[3] === 5 && nums[4] === 6) {
    const twoTile = tiles.find((t) => t.number === 2)!;
    return { isStraight: true, rank: 999, topSuit: LEXIO_SUIT_ORDER[twoTile.suit], nameTag: '2~6' };
  }

  // Wrap-to-1 straight: e.g. 12-13-14-15-1 (5p), 10-11-12-13-1 (4p), 6-7-8-9-1 (3p)
  if (
    nums[0] === 1 &&
    nums[4] === maxNumberInDeck &&
    nums[3] === maxNumberInDeck - 1 &&
    nums[2] === maxNumberInDeck - 2 &&
    nums[1] === maxNumberInDeck - 3
  ) {
    const oneTile = tiles.find((t) => t.number === 1)!;
    return {
      isStraight: true,
      rank: 100,
      topSuit: LEXIO_SUIT_ORDER[oneTile.suit],
      nameTag: `${nums[1]}~1`,
    };
  }

  // Standard ascending straight (3-4-5-6-7 ... 11-12-13-14-15)
  const isAscending =
    nums[0] >= 3 &&
    nums[1] === nums[0] + 1 &&
    nums[2] === nums[0] + 2 &&
    nums[3] === nums[0] + 3 &&
    nums[4] === nums[0] + 4;
  if (isAscending) {
    const topTile = tiles.find((t) => t.number === nums[4])!;
    return {
      isStraight: true,
      rank: nums[4],
      topSuit: LEXIO_SUIT_ORDER[topTile.suit],
      nameTag: `${nums[0]}~${nums[4]}`,
    };
  }

  return { isStraight: false, rank: 0, topSuit: 0, nameTag: '' };
}

export function evaluateLexioCombo(tiles: LexioTile[], maxNumberInDeck = 15): LexioEvalResult {
  const len = tiles.length;
  if (len === 0) {
    return {
      valid: false,
      kind: 'single',
      count: 0,
      categoryRank: 0,
      primaryPower: 0,
      secondaryPower: 0,
      labelKo: '',
      error: '낼 타일을 선택하세요.',
    };
  }

  if (len === 1) {
    const t = tiles[0];
    return {
      valid: true,
      kind: 'single',
      count: 1,
      categoryRank: 0,
      primaryPower: getLexioNumberPower(t.number),
      secondaryPower: LEXIO_SUIT_ORDER[t.suit],
      labelKo: `${LEXIO_SUIT_LABEL_KO[t.suit]} ${t.number}`,
    };
  }

  if (len === 2) {
    if (tiles[0].number !== tiles[1].number) {
      return {
        valid: false,
        kind: 'pair',
        count: 2,
        categoryRank: 0,
        primaryPower: 0,
        secondaryPower: 0,
        labelKo: '',
        error: '페어는 같은 숫자 2장이어야 합니다.',
      };
    }
    const maxSuit = Math.max(LEXIO_SUIT_ORDER[tiles[0].suit], LEXIO_SUIT_ORDER[tiles[1].suit]);
    return {
      valid: true,
      kind: 'pair',
      count: 2,
      categoryRank: 0,
      primaryPower: getLexioNumberPower(tiles[0].number),
      secondaryPower: maxSuit,
      labelKo: `${tiles[0].number} 페어`,
    };
  }

  if (len === 3) {
    if (tiles[0].number !== tiles[1].number || tiles[1].number !== tiles[2].number) {
      return {
        valid: false,
        kind: 'triple',
        count: 3,
        categoryRank: 0,
        primaryPower: 0,
        secondaryPower: 0,
        labelKo: '',
        error: '트리플은 같은 숫자 3장이어야 합니다.',
      };
    }
    return {
      valid: true,
      kind: 'triple',
      count: 3,
      categoryRank: 0,
      primaryPower: getLexioNumberPower(tiles[0].number),
      secondaryPower: 0,
      labelKo: `${tiles[0].number} 트리플`,
    };
  }

  if (len === 5) {
    const isFlush = tiles.every((t) => t.suit === tiles[0].suit);
    const straightInfo = evaluateLexioStraight(tiles, maxNumberInDeck);

    const freq = new Map<number, LexioTile[]>();
    for (const t of tiles) {
      const arr = freq.get(t.number) ?? [];
      arr.push(t);
      freq.set(t.number, arr);
    }
    const groups = [...freq.entries()].sort((a, b) => b[1].length - a[1].length);

    if (isFlush && straightInfo.isStraight) {
      return {
        valid: true,
        kind: 'straight_flush',
        count: 5,
        categoryRank: 5,
        primaryPower: straightInfo.rank,
        secondaryPower: straightInfo.topSuit,
        labelKo: `${LEXIO_SUIT_LABEL_KO[tiles[0].suit]} 스트레이트 플러쉬 (${straightInfo.nameTag})`,
      };
    }

    if (groups[0][1].length === 4) {
      const quadNum = groups[0][0];
      return {
        valid: true,
        kind: 'four_of_a_kind',
        count: 5,
        categoryRank: 4,
        primaryPower: getLexioNumberPower(quadNum),
        secondaryPower: 0,
        labelKo: `${quadNum} 포카드`,
      };
    }

    if (groups[0][1].length === 3 && groups[1]?.[1].length === 2) {
      const tripleNum = groups[0][0];
      const pairNum = groups[1][0];
      return {
        valid: true,
        kind: 'full_house',
        count: 5,
        categoryRank: 3,
        primaryPower: getLexioNumberPower(tripleNum),
        secondaryPower: getLexioNumberPower(pairNum),
        labelKo: `${tripleNum} 풀하우스`,
      };
    }

    if (isFlush) {
      const sorted = sortLexioHand(tiles);
      const top = sorted[sorted.length - 1];
      return {
        valid: true,
        kind: 'flush',
        count: 5,
        categoryRank: 2,
        primaryPower: getLexioNumberPower(top.number),
        secondaryPower: LEXIO_SUIT_ORDER[top.suit],
        labelKo: `${LEXIO_SUIT_LABEL_KO[top.suit]} 플러쉬 (${top.number} 하이)`,
      };
    }

    if (straightInfo.isStraight) {
      return {
        valid: true,
        kind: 'straight',
        count: 5,
        categoryRank: 1,
        primaryPower: straightInfo.rank,
        secondaryPower: straightInfo.topSuit,
        labelKo: `스트레이트 (${straightInfo.nameTag})`,
      };
    }

    return {
      valid: false,
      kind: 'straight',
      count: 5,
      categoryRank: 0,
      primaryPower: 0,
      secondaryPower: 0,
      labelKo: '',
      error: '5장 조합은 스트레이트·플러쉬·풀하우스·포카드·스티플이어야 합니다.',
    };
  }

  return {
    valid: false,
    kind: 'single',
    count: len,
    categoryRank: 0,
    primaryPower: 0,
    secondaryPower: 0,
    labelKo: '',
    error: '렉시오는 1장·2장·3장·5장 단위로만 낼 수 있습니다.',
  };
}

export function validateLexioSelection(
  tiles: LexioTile[],
  currentTrick: LexioPlayCombo | null,
  maxNumberInDeck: number,
  mustPlayCloud3 = false
): LexioEvalResult {
  const ev = evaluateLexioCombo(tiles, maxNumberInDeck);
  if (!ev.valid) return ev;

  if (mustPlayCloud3 && !tiles.some((t) => t.number === 3 && t.suit === 'cloud')) {
    return {
      ...ev,
      valid: false,
      error: '첫 턴에는 반드시 구름 3(☁️3)을 포함해 내야 합니다.',
    };
  }

  if (currentTrick) {
    if (ev.count !== currentTrick.eval.count) {
      return {
        ...ev,
        valid: false,
        error: `현재 바닥 패와 같은 ${currentTrick.eval.count}장 조합만 낼 수 있습니다.`,
      };
    }
    if (compareLexioEval(ev, currentTrick.eval) <= 0) {
      return {
        ...ev,
        valid: false,
        error: '현재 바닥 패보다 더 높은 조합(또는 문양)이어야 합니다.',
      };
    }
  }

  return ev;
}

function findNextTurn(state: LexioState, fromIdx: number): number {
  const len = state.seats.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromIdx + step) % len;
    const s = state.seats[idx];
    if (s && s.inRound && !s.passedThisTrick) {
      return idx;
    }
  }
  return -1;
}

export function startLexioRound(
  state: LexioState,
  rand: (maxExclusive: number) => number = defaultRand
): boolean {
  const playable = state.seats.filter((s): s is LexioSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    return false;
  }

  state.handNumber += 1;
  state.currentTrick = null;
  state.playedTiles = [];
  state.lastPlayedSeatIndex = -1;
  state.lastEventBanner = null;

  const { deck, maxNumber } = createLexioDeck(playable.length);
  state.maxNumberInDeck = maxNumber;

  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  const activeSeats: LexioSeat[] = [];
  for (const s of state.seats) {
    if (!s) continue;
    s.hand = [];
    s.passedThisTrick = false;
    s.twosLeft = 0;
    s.chipDelta = 0;
    s.lastActionText = null;
    if (s.chips > 0) {
      s.inRound = true;
      activeSeats.push(s);
    } else {
      s.inRound = false;
    }
  }

  // Deal evenly among active players
  deck.forEach((tile, idx) => {
    activeSeats[idx % activeSeats.length].hand.push(tile);
  });

  for (const s of activeSeats) {
    s.hand = sortLexioHand(s.hand);
  }

  // Round 1 (or if no previous winner): holder of Cloud 3 starts and must play it
  let starterSeat = -1;
  const prevWinner = state.lastWinnerSeatIndex >= 0 ? state.seats[state.lastWinnerSeatIndex] : null;
  if (state.handNumber === 1 || !prevWinner || !prevWinner.inRound) {
    const c3Holder = activeSeats.find((s) => s.hand.some((t) => t.number === 3 && t.suit === 'cloud'));
    starterSeat = c3Holder ? c3Holder.seatIndex : activeSeats[0].seatIndex;
    state.mustPlayCloud3 = Boolean(c3Holder);
  } else {
    starterSeat = prevWinner.seatIndex;
    state.mustPlayCloud3 = false;
  }

  state.phase = 'PLAYING';
  state.currentTurnIndex = starterSeat;
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;

  emitSound(state, 'deal');
  const starterName = state.seats[starterSeat]?.name ?? '';
  addLog(
    state,
    `라운드 #${state.handNumber} 시작! (타일 1~${maxNumber} · ${activeSeats[0].hand.length}장씩) 선: ${starterName}`,
    'street'
  );
  return true;
}

function finalizeLexioRound(state: LexioState, winnerSeatIndex: number): void {
  state.phase = 'ROUND_END';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.lastWinnerSeatIndex = winnerSeatIndex;

  const active = state.seats.filter((s): s is LexioSeat => Boolean(s && s.inRound));
  for (const s of active) {
    s.twosLeft = s.hand.filter((t) => t.number === 2).length;
    s.chipDelta = 0;
  }

  // Official Lexio pairwise settlement with 2-tile penalty multiplier
  const sortedByLeft = [...active].sort((a, b) => a.hand.length - b.hand.length);
  for (let i = 0; i < sortedByLeft.length; i++) {
    for (let j = i + 1; j < sortedByLeft.length; j++) {
      const better = sortedByLeft[i];
      const worse = sortedByLeft[j];
      const diff = worse.hand.length - better.hand.length;
      if (diff <= 0) continue;
      const mult = Math.pow(2, worse.twosLeft);
      const rawDebt = diff * mult * state.ante;
      const actualPay = Math.min(worse.chips, rawDebt);
      worse.chips -= actualPay;
      worse.chipDelta -= actualPay;
      better.chips += actualPay;
      better.chipDelta += actualPay;
    }
  }

  const winner = state.seats[winnerSeatIndex];
  if (winner) {
    state.lastEventBanner = `🏆 ${winner.name} 승리! (+${winner.chipDelta.toLocaleString()} 칩)`;
    addLog(state, `${winner.name}이(가) 모든 타일을 털어 승리했습니다!`, 'win');
  }
  emitSound(state, 'win');
}

export function playLexioTiles(
  state: LexioState,
  seatIndex: number,
  tileIds: string[]
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.paused) {
    return { ok: false, error: '지금은 타일을 낼 수 없습니다.' };
  }
  if (state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) {
    return { ok: false, error: '라운드에 참여 중이 아닙니다.' };
  }

  const uniqueIds = [...new Set(tileIds)];
  const chosen: LexioTile[] = [];
  for (const id of uniqueIds) {
    const found = seat.hand.find((t) => t.id === id);
    if (!found) return { ok: false, error: '보유하지 않은 타일입니다.' };
    chosen.push(found);
  }

  const check = validateLexioSelection(
    chosen,
    state.currentTrick,
    state.maxNumberInDeck,
    state.mustPlayCloud3
  );
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const chosenSet = new Set(uniqueIds);
  seat.hand = seat.hand.filter((t) => !chosenSet.has(t.id));
  seat.lastActionText = check.labelKo;
  state.mustPlayCloud3 = false;

  state.currentTrick = {
    seatIndex,
    playerId: seat.playerId,
    playerName: seat.name,
    tiles: sortLexioHand(chosen),
    eval: check,
  };
  state.playedTiles.push(...sortLexioHand(chosen));
  state.lastPlayedSeatIndex = seatIndex;

  if (check.count === 5 && check.categoryRank >= 3) {
    state.lastEventBanner = `🔥 ${seat.name} · ${check.labelKo}!`;
    emitSound(state, 'special');
  } else {
    emitSound(state, 'play');
  }
  addLog(state, `${seat.name}: ${check.labelKo}`, 'action');

  if (seat.hand.length === 0) {
    finalizeLexioRound(state, seatIndex);
    return { ok: true };
  }

  // Advance turn
  const next = findNextTurn(state, seatIndex);
  if (next === -1 || next === seatIndex) {
    for (const s of state.seats) {
      if (s && s.inRound) s.passedThisTrick = false;
    }
    state.currentTrick = null;
    state.currentTurnIndex = seatIndex;
    emitSound(state, 'clear');
  } else {
    state.currentTurnIndex = next;
  }

  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  return { ok: true };
}

export function passLexioTurn(state: LexioState, seatIndex: number): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.paused) {
    return { ok: false, error: '지금은 패스할 수 없습니다.' };
  }
  if (state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  if (!state.currentTrick) {
    return { ok: false, error: '선(리드) 차례에는 패스할 수 없습니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { ok: false, error: '잘못된 요청' };

  seat.passedThisTrick = true;
  seat.lastActionText = '패스';
  emitSound(state, 'pass');
  addLog(state, `${seat.name}: 패스`, 'action');

  const activeNotPassed = state.seats.filter(
    (s): s is LexioSeat => Boolean(s && s.inRound && !s.passedThisTrick)
  );
  if (activeNotPassed.length <= 1) {
    const leaderIdx = state.lastPlayedSeatIndex;
    for (const s of state.seats) {
      if (s && s.inRound) {
        s.passedThisTrick = false;
      }
    }
    state.currentTrick = null;
    const leader = state.seats[leaderIdx];
    state.currentTurnIndex =
      leader && leader.inRound ? leaderIdx : activeNotPassed[0]?.seatIndex ?? seatIndex;
    state.lastEventBanner = `${state.seats[state.currentTurnIndex]?.name ?? ''} 새 선(리드)!`;
    emitSound(state, 'clear');
  } else {
    const next = findNextTurn(state, seatIndex);
    state.currentTurnIndex = next >= 0 ? next : state.lastPlayedSeatIndex;
  }

  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  return { ok: true };
}

export function forfeitLexioSeat(state: LexioState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  seat.inRound = false;
  seat.passedThisTrick = true;
  const remaining = state.seats.filter((s): s is LexioSeat => Boolean(s && s.inRound));
  if (remaining.length <= 1) {
    if (remaining[0]) finalizeLexioRound(state, remaining[0].seatIndex);
    else state.phase = 'WAITING';
    return;
  }
  if (state.currentTurnIndex === seatIndex) {
    const next = findNextTurn(state, seatIndex);
    if (next === -1) {
      for (const s of remaining) s.passedThisTrick = false;
      state.currentTrick = null;
      state.currentTurnIndex = remaining[0].seatIndex;
    } else {
      state.currentTurnIndex = next;
    }
    state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  }
}

export function findValidLexioMoves(
  hand: LexioTile[],
  currentTrick: LexioPlayCombo | null,
  maxNumberInDeck: number,
  mustPlayCloud3 = false
): LexioTile[][] {
  const moves: LexioTile[][] = [];
  const sorted = sortLexioHand(hand);

  const byNum = new Map<number, LexioTile[]>();
  const bySuit = new Map<LexioSuit, LexioTile[]>();
  for (const t of sorted) {
    const nArr = byNum.get(t.number) ?? [];
    nArr.push(t);
    byNum.set(t.number, nArr);

    const sArr = bySuit.get(t.suit) ?? [];
    sArr.push(t);
    bySuit.set(t.suit, sArr);
  }

  const pushIfValid = (combo: LexioTile[]) => {
    if (validateLexioSelection(combo, currentTrick, maxNumberInDeck, mustPlayCloud3).valid) {
      moves.push(combo);
    }
  };

  const wantCount = currentTrick ? currentTrick.eval.count : null;

  // Singles
  if (!wantCount || wantCount === 1) {
    for (const t of sorted) pushIfValid([t]);
  }

  // Pairs
  if (!wantCount || wantCount === 2) {
    for (const arr of byNum.values()) {
      if (arr.length >= 2) {
        pushIfValid(arr.slice(0, 2));
        if (arr.length >= 3) pushIfValid([arr[arr.length - 2], arr[arr.length - 1]]);
      }
    }
  }

  // Triples
  if (!wantCount || wantCount === 3) {
    for (const arr of byNum.values()) {
      if (arr.length >= 3) {
        pushIfValid(arr.slice(0, 3));
      }
    }
  }

  // 5-card combos (straight, flush, full house, four of a kind, straight flush)
  if (!wantCount || wantCount === 5) {
    const numKeys = [...byNum.keys()].sort((a, b) => a - b);

    // Flushes & straight flushes
    for (const arr of bySuit.values()) {
      if (arr.length >= 5) {
        pushIfValid(arr.slice(0, 5));
        pushIfValid(arr.slice(arr.length - 5));
      }
    }

    // Straights (including 1-2-3-4-5, 2-3-4-5-6, wrap-to-1)
    const candidateSeqs: number[][] = [
      [1, 2, 3, 4, 5],
      [2, 3, 4, 5, 6],
      [maxNumberInDeck - 3, maxNumberInDeck - 2, maxNumberInDeck - 1, maxNumberInDeck, 1],
    ];
    for (let start = 3; start <= maxNumberInDeck - 4; start++) {
      candidateSeqs.push([start, start + 1, start + 2, start + 3, start + 4]);
    }
    for (const seq of candidateSeqs) {
      if (seq.every((n) => byNum.has(n))) {
        const combo = seq.map((n) => {
          const pool = byNum.get(n)!;
          if (mustPlayCloud3 && n === 3) {
            return pool.find((t) => t.suit === 'cloud') ?? pool[0];
          }
          return pool[0];
        });
        pushIfValid(combo);
      }
    }

    // Full house
    const triples = numKeys.filter((n) => (byNum.get(n)?.length ?? 0) >= 3);
    const pairs = numKeys.filter((n) => (byNum.get(n)?.length ?? 0) >= 2);
    for (const tr of triples) {
      for (const pr of pairs) {
        if (tr === pr) continue;
        pushIfValid([...byNum.get(tr)!.slice(0, 3), ...byNum.get(pr)!.slice(0, 2)]);
      }
    }

    // Four of a kind
    for (const n of numKeys) {
      const q = byNum.get(n)!;
      if (q.length === 4) {
        const kicker = sorted.find((t) => t.number !== n);
        if (kicker) pushIfValid([...q, kicker]);
      }
    }
  }

  // Deduplicate by sorted tile IDs
  const seen = new Set<string>();
  const deduped: LexioTile[][] = [];
  for (const m of moves) {
    const key = m
      .map((t) => t.id)
      .sort()
      .join(',');
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(m);
    }
  }

  deduped.sort((a, b) => {
    const ea = evaluateLexioCombo(a, maxNumberInDeck);
    const eb = evaluateLexioCombo(b, maxNumberInDeck);
    if (ea.count !== eb.count) return eb.count - ea.count;
    return compareLexioEval(ea, eb);
  });

  return deduped;
}

export function decideLexioBotMove(
  state: LexioState,
  seatIndex: number
): { type: 'play'; tileIds: string[] } | { type: 'pass' } {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return { type: 'pass' };

  const moves = findValidLexioMoves(
    seat.hand,
    state.currentTrick,
    state.maxNumberInDeck,
    state.mustPlayCloud3
  );
  if (moves.length === 0) return { type: 'pass' };

  if (!state.currentTrick) {
    // Leading: shed larger combos first, preferring lowest power within that size
    const fiveCard = moves.find((m) => m.length === 5);
    if (fiveCard) return { type: 'play', tileIds: fiveCard.map((t) => t.id) };
    const triple = moves.find((m) => m.length === 3);
    if (triple) return { type: 'play', tileIds: triple.map((t) => t.id) };
    const pair = moves.find((m) => m.length === 2);
    if (pair) return { type: 'play', tileIds: pair.map((t) => t.id) };
    return { type: 'play', tileIds: moves[0].map((t) => t.id) };
  }

  // Responding: play the weakest beating move; pass occasionally if forced to break a 2
  const weakest = moves[0];
  if (weakest.some((t) => t.number === 2) && seat.hand.length > 5 && moves.length === 1) {
    return { type: 'pass' };
  }
  return { type: 'play', tileIds: weakest.map((t) => t.id) };
}
