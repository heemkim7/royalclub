import type { HandLogEntry } from '../poker/types.ts';

export type LiarsDicePhase = 'WAITING' | 'BIDDING' | 'REVEAL' | 'GAME_OVER';

export interface LiarsDiceBid {
  seatIndex: number;
  playerId: string;
  playerName: string;
  quantity: number;
  face: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface LiarsDiceSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inMatch: boolean;
  dice: number[];
  eliminated: boolean;
  lastBidText: string | null;
}

export interface LiarsDiceRevealResult {
  challengerIndex: number;
  challengerName: string;
  bidderIndex: number;
  bidderName: string;
  bid: LiarsDiceBid;
  actualCount: number;
  loserIndex: number;
  loserName: string;
  loserRemainingDice: number;
  wasLiar: boolean;
}

export interface LiarsDiceState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  matchNumber: number;
  roundNumber: number;
  phase: LiarsDicePhase;
  paused: boolean;
  seats: (LiarsDiceSeat | null)[];
  pot: number;
  starterIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentBid: LiarsDiceBid | null;
  lastReveal: LiarsDiceRevealResult | null;
  winnerSeatIndex: number | null;
  winnerPlayerId: string | null;
  winnerName: string | null;
  actionSeq: number;
  lastSoundEvent: { seq: number; kind: 'roll' | 'bid' | 'liar' | 'win' } | null;
  handLogs: HandLogEntry[];
}

function defaultRand(max: number): number {
  return Math.floor(Math.random() * max);
}

function addLog(state: LiarsDiceState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
  state.handLogs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 50) {
    state.handLogs.splice(0, state.handLogs.length - 50);
  }
}

function emitSound(state: LiarsDiceState, kind: 'roll' | 'bid' | 'liar' | 'win'): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

export function getActiveLiarsIndices(state: LiarsDiceState): number[] {
  const res: number[] = [];
  for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i];
    if (s && s.inMatch && !s.eliminated && s.dice.length > 0) {
      res.push(i);
    }
  }
  return res;
}

export function getTotalDiceCount(state: LiarsDiceState): number {
  return state.seats.reduce((acc, s) => acc + (s && s.inMatch && !s.eliminated ? s.dice.length : 0), 0);
}

export function isValidLiarsBid(
  currentBid: LiarsDiceBid | null,
  quantity: number,
  face: number,
  totalDice: number
): boolean {
  if (!Number.isInteger(quantity) || !Number.isInteger(face)) return false;
  if (face < 1 || face > 6) return false;
  if (quantity < 1 || quantity > Math.max(1, totalDice)) return false;
  if (!currentBid) return true;
  if (quantity > currentBid.quantity) return true;
  if (quantity === currentBid.quantity && face > currentBid.face) return true;
  return false;
}

export function countMatchingDiceInPool(allDice: number[], face: number): number {
  // Face 1 is Wild (Joker) for faces 2..6; bidding on 1s counts only 1s
  return allDice.filter((d) => (face === 1 ? d === 1 : d === face || d === 1)).length;
}

function findNextActiveFrom(state: LiarsDiceState, fromIdx: number): number {
  const len = state.seats.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromIdx + step + len) % len;
    const s = state.seats[idx];
    if (s && s.inMatch && !s.eliminated && s.dice.length > 0) {
      return idx;
    }
  }
  return -1;
}

function rollDiceArray(count: number, rand: (m: number) => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(rand(6) + 1);
  }
  out.sort((a, b) => a - b);
  return out;
}

export function startLiarsMatch(
  state: LiarsDiceState,
  rand: (maxExclusive: number) => number = defaultRand
): boolean {
  const playable = state.seats.filter((s): s is LiarsDiceSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    state.phase = 'WAITING';
    return false;
  }

  state.matchNumber += 1;
  state.roundNumber = 1;
  state.pot = 0;
  state.currentBid = null;
  state.lastReveal = null;
  state.winnerSeatIndex = null;
  state.winnerPlayerId = null;
  state.winnerName = null;

  for (const seat of state.seats) {
    if (!seat) continue;
    seat.lastBidText = null;
    if (seat.chips > 0) {
      const buyIn = Math.min(seat.chips, state.ante * 5);
      seat.chips -= buyIn;
      state.pot += buyIn;
      seat.inMatch = true;
      seat.eliminated = false;
      seat.dice = rollDiceArray(5, rand);
    } else {
      seat.inMatch = false;
      seat.eliminated = true;
      seat.dice = [];
    }
  }

  const active = getActiveLiarsIndices(state);
  const firstIdx = active[0] ?? 0;
  state.starterIndex = firstIdx;
  state.currentTurnIndex = firstIdx;
  state.phase = 'BIDDING';
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'roll');
  addLog(state, `매치 #${state.matchNumber} 시작! 총 ${getTotalDiceCount(state)}개 주사위 · 상금 ${state.pot.toLocaleString()}`, 'street');
  return true;
}

export function startNextLiarsRound(
  state: LiarsDiceState,
  rand: (maxExclusive: number) => number = defaultRand
): boolean {
  const active = getActiveLiarsIndices(state);
  if (active.length < 2) {
    return false;
  }

  state.roundNumber += 1;
  state.currentBid = null;
  state.lastReveal = null;
  for (const seat of state.seats) {
    if (!seat) continue;
    seat.lastBidText = null;
    if (seat.inMatch && !seat.eliminated && seat.dice.length > 0) {
      seat.dice = rollDiceArray(seat.dice.length, rand);
    }
  }

  let nextStarter = state.starterIndex;
  const starterSeat = state.seats[nextStarter];
  if (!starterSeat || !starterSeat.inMatch || starterSeat.eliminated || starterSeat.dice.length === 0) {
    nextStarter = findNextActiveFrom(state, nextStarter);
  }
  state.starterIndex = nextStarter;
  state.currentTurnIndex = nextStarter;
  state.phase = 'BIDDING';
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'roll');
  addLog(state, `라운드 #${state.roundNumber} · 남은 주사위 ${getTotalDiceCount(state)}개`, 'street');
  return true;
}

export function placeLiarsBid(
  state: LiarsDiceState,
  seatIndex: number,
  quantity: number,
  face: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'BIDDING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '지금은 내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch || seat.eliminated) {
    return { ok: false, error: '참여 중인 좌석이 아닙니다.' };
  }
  const totalDice = getTotalDiceCount(state);
  if (!isValidLiarsBid(state.currentBid, quantity, face, totalDice)) {
    return { ok: false, error: '이전 배팅보다 개수 또는 눈금이 높아야 합니다.' };
  }

  const typedFace = face as 1 | 2 | 3 | 4 | 5 | 6;
  state.currentBid = {
    seatIndex,
    playerId: seat.playerId,
    playerName: seat.name,
    quantity,
    face: typedFace,
  };
  seat.lastBidText = `${typedFace === 1 ? '★1' : typedFace} × ${quantity}`;
  emitSound(state, 'bid');
  addLog(state, `${seat.name}: ${typedFace === 1 ? '★1(조커)' : `${typedFace}눈`} ${quantity}개 선언`, 'action');

  state.currentTurnIndex = findNextActiveFrom(state, seatIndex);
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  return { ok: true };
}

export function callLiarsChallenge(
  state: LiarsDiceState,
  challengerIndex: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'BIDDING' || state.currentTurnIndex !== challengerIndex) {
    return { ok: false, error: '지금은 내 차례가 아닙니다.' };
  }
  if (!state.currentBid) {
    return { ok: false, error: '아직 선언된 배팅이 없습니다.' };
  }
  const challenger = state.seats[challengerIndex];
  const bidder = state.seats[state.currentBid.seatIndex];
  if (!challenger || !bidder) {
    return { ok: false, error: '플레이어를 찾을 수 없습니다.' };
  }

  const allDice: number[] = [];
  for (const s of state.seats) {
    if (s && s.inMatch && !s.eliminated) {
      allDice.push(...s.dice);
    }
  }
  const actualCount = countMatchingDiceInPool(allDice, state.currentBid.face);
  const wasLiar = actualCount < state.currentBid.quantity;
  const loserIdx = wasLiar ? bidder.seatIndex : challenger.seatIndex;
  const loser = state.seats[loserIdx]!;

  loser.dice.pop();
  if (loser.dice.length === 0) {
    loser.eliminated = true;
  }

  state.lastReveal = {
    challengerIndex,
    challengerName: challenger.name,
    bidderIndex: bidder.seatIndex,
    bidderName: bidder.name,
    bid: state.currentBid,
    actualCount,
    loserIndex: loserIdx,
    loserName: loser.name,
    loserRemainingDice: loser.dice.length,
    wasLiar,
  };

  addLog(
    state,
    `${challenger.name} "거짓말!" 선언 → 실제 ${actualCount}개! ${loser.name} 주사위 1개 감소 (남은 ${loser.dice.length}개)`,
    'win'
  );

  const survivors = getActiveLiarsIndices(state);
  if (survivors.length <= 1) {
    const winIdx = survivors[0] ?? challengerIndex;
    const winner = state.seats[winIdx]!;
    winner.chips += state.pot;
    state.winnerSeatIndex = winIdx;
    state.winnerPlayerId = winner.playerId;
    state.winnerName = winner.name;
    state.phase = 'GAME_OVER';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    emitSound(state, 'win');
    addLog(state, `🏆 ${winner.name} 최종 우승! 상금 ${state.pot.toLocaleString()} 획득`, 'win');
    return { ok: true };
  }

  state.starterIndex = loser.eliminated ? findNextActiveFrom(state, loserIdx) : loserIdx;
  state.phase = 'REVEAL';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  emitSound(state, 'liar');
  return { ok: true };
}

export function forfeitLiarsSeat(state: LiarsDiceState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch || seat.eliminated) return;
  seat.eliminated = true;
  seat.dice = [];
  addLog(state, `${seat.name} 퇴장으로 자동 탈락`, 'info');

  if (state.phase === 'WAITING' || state.phase === 'GAME_OVER') return;

  const survivors = getActiveLiarsIndices(state);
  if (survivors.length <= 1) {
    const winIdx = survivors[0];
    if (winIdx !== undefined && state.seats[winIdx]) {
      const winner = state.seats[winIdx]!;
      winner.chips += state.pot;
      state.winnerSeatIndex = winIdx;
      state.winnerPlayerId = winner.playerId;
      state.winnerName = winner.name;
      state.phase = 'GAME_OVER';
      state.currentTurnIndex = -1;
      state.turnDeadline = null;
      emitSound(state, 'win');
      addLog(state, `🏆 ${winner.name} 부전승! 상금 ${state.pot.toLocaleString()} 획득`, 'win');
    } else {
      state.phase = 'WAITING';
      state.currentTurnIndex = -1;
    }
    return;
  }

  if (state.phase === 'BIDDING' && state.currentTurnIndex === seatIndex) {
    state.currentTurnIndex = findNextActiveFrom(state, seatIndex);
    state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  }
}

export function decideLiarsBotMove(
  state: LiarsDiceState,
  seatIndex: number
): { type: 'bid'; quantity: number; face: number } | { type: 'liar' } {
  const seat = state.seats[seatIndex]!;
  const totalDice = getTotalDiceCount(state);
  const unknownDice = Math.max(0, totalDice - seat.dice.length);

  if (!state.currentBid) {
    // Open with a plausible count based on own best face
    const counts: Record<number, number> = { 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    for (let f = 2; f <= 6; f++) {
      counts[f] = countMatchingDiceInPool(seat.dice, f);
    }
    let bestFace = 4;
    let bestCnt = -1;
    for (let f = 2; f <= 6; f++) {
      if (counts[f] >= bestCnt) {
        bestCnt = counts[f];
        bestFace = f;
      }
    }
    const expected = bestCnt + Math.floor(unknownDice / 3);
    const qty = Math.max(1, Math.min(totalDice, Math.max(1, Math.round(expected * 0.72))));
    return { type: 'bid', quantity: qty, face: bestFace };
  }

  const cur = state.currentBid;
  const ownMatches = countMatchingDiceInPool(seat.dice, cur.face);
  const pSingle = cur.face === 1 ? 1 / 6 : 1 / 3;
  const expectedTotal = ownMatches + unknownDice * pSingle;

  // Challenge if current bid noticeably exceeds expected total (or exceeds totalDice)
  if (cur.quantity > totalDice || cur.quantity > expectedTotal + 1.15) {
    return { type: 'liar' };
  }
  if (cur.quantity > expectedTotal + 0.35 && Math.random() < 0.58) {
    return { type: 'liar' };
  }

  // Try raising face at same quantity first if supported
  for (let f = cur.face + 1; f <= 6; f++) {
    const expF = countMatchingDiceInPool(seat.dice, f) + unknownDice / 3;
    if (cur.quantity <= expF + 0.75) {
      return { type: 'bid', quantity: cur.quantity, face: f };
    }
  }

  // Otherwise raise quantity by 1 with our strongest face
  const nextQty = Math.min(totalDice, cur.quantity + 1);
  if (nextQty > cur.quantity) {
    let bestFace = 5;
    let bestExp = -1;
    for (let f = 2; f <= 6; f++) {
      const exp = countMatchingDiceInPool(seat.dice, f);
      if (exp >= bestExp) {
        bestExp = exp;
        bestFace = f;
      }
    }
    return { type: 'bid', quantity: nextQty, face: bestFace };
  }

  return { type: 'liar' };
}
