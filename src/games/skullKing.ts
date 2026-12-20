import type { HandLogEntry } from '../poker/types.ts';

export type SkullKingSuit = 'yellow' | 'purple' | 'green' | 'black';
export type SkullKingSpecialKind = 'escape' | 'pirate' | 'mermaid' | 'skull_king';
export type SkullKingCardKind = SkullKingSuit | SkullKingSpecialKind;
export type SkullKingPhase = 'WAITING' | 'BIDDING' | 'PLAYING' | 'ROUND_END' | 'GAME_OVER';

export interface SkullKingRules {
  shortMode: boolean; // false = 10 rounds (default), true = 5 rounds
}

export const DEFAULT_SKULL_KING_RULES: SkullKingRules = {
  shortMode: false,
};

export interface SkullKingCard {
  id: string;
  kind: SkullKingCardKind;
  value: number; // 1..13 for suits, 0 for special cards
  labelKo: string;
}

export interface SkullKingPlayedEntry {
  seatIndex: number;
  playerId: string;
  playerName: string;
  card: SkullKingCard;
}

export interface SkullKingTrickResolution {
  trickNumber: number;
  winnerSeatIndex: number;
  winnerPlayerId: string;
  winnerName: string;
  winningCard: SkullKingCard;
  bonusPoints: number;
  bonusDetailKo: string | null;
  reasonKo: string;
  cards: SkullKingPlayedEntry[];
}

export interface SkullKingRoundSeatSummary {
  seatIndex: number;
  playerName: string;
  bid: number;
  tricksWon: number;
  bonusPoints: number;
  roundDelta: number;
  totalScore: number;
}

export interface SkullKingSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: SkullKingCard[];
  bid: number | null;
  tricksWon: number;
  bonusPoints: number;
  totalScore: number;
  lastRoundDelta: number;
  lastActionText: string | null;
}

export interface SkullKingState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules: SkullKingRules;
  matchNumber: number;
  roundNumber: number;
  maxRounds: number;
  trickNumber: number;
  phase: SkullKingPhase;
  paused: boolean;
  seats: (SkullKingSeat | null)[];
  pot: number;
  roundStartIndex: number;
  leadSeatIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentTrick: SkullKingPlayedEntry[];
  leadSuit: SkullKingSuit | null;
  lastTrick: SkullKingTrickResolution | null;
  roundSummaries: SkullKingRoundSeatSummary[];
  winnerIds: string[];
  winnerNames: string[];
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'bid' | 'play' | 'special' | 'trick_win' | 'round_end' | 'match_win';
  } | null;
  handLogs: HandLogEntry[];
}

function defaultRand(max: number): number {
  return Math.floor(Math.random() * max);
}

function addLog(state: SkullKingState, text: string, kind: HandLogEntry['kind'] = 'info'): void {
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
  state: SkullKingState,
  kind: NonNullable<SkullKingState['lastSoundEvent']>['kind']
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

export function isSkullKingNumberSuit(kind: SkullKingCardKind): kind is SkullKingSuit {
  return kind === 'yellow' || kind === 'purple' || kind === 'green' || kind === 'black';
}

export function isSkullKingSpecial(kind: SkullKingCardKind): kind is SkullKingSpecialKind {
  return kind === 'escape' || kind === 'pirate' || kind === 'mermaid' || kind === 'skull_king';
}

const SUIT_LABEL_KO: Record<SkullKingSuit, string> = {
  yellow: '노랑',
  purple: '보라',
  green: '초록',
  black: '검정 해적선',
};

export function createSkullKingDeck(): SkullKingCard[] {
  const deck: SkullKingCard[] = [];
  const suits: SkullKingSuit[] = ['yellow', 'purple', 'green', 'black'];
  for (const suit of suits) {
    for (let value = 1; value <= 13; value++) {
      deck.push({
        id: `sk-${suit}-${value}`,
        kind: suit,
        value,
        labelKo: `${SUIT_LABEL_KO[suit]} ${value}`,
      });
    }
  }
  for (let i = 1; i <= 5; i++) {
    deck.push({ id: `sk-escape-${i}`, kind: 'escape', value: 0, labelKo: '탈출' });
  }
  for (let i = 1; i <= 5; i++) {
    deck.push({ id: `sk-pirate-${i}`, kind: 'pirate', value: 0, labelKo: '해적' });
  }
  for (let i = 1; i <= 2; i++) {
    deck.push({ id: `sk-mermaid-${i}`, kind: 'mermaid', value: 0, labelKo: '인어' });
  }
  deck.push({ id: 'sk-king-1', kind: 'skull_king', value: 0, labelKo: '스컬킹' });
  return deck;
}

function shuffleDeck(deck: SkullKingCard[], rand: (max: number) => number): SkullKingCard[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function sortSkullKingHand(hand: SkullKingCard[]): SkullKingCard[] {
  const order: Record<SkullKingCardKind, number> = {
    skull_king: 0,
    pirate: 1,
    mermaid: 2,
    black: 3,
    yellow: 4,
    purple: 5,
    green: 6,
    escape: 7,
  };
  return [...hand].sort((a, b) => {
    const kindDiff = order[a.kind] - order[b.kind];
    if (kindDiff !== 0) return kindDiff;
    return b.value - a.value;
  });
}

export function createSkullKingState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules?: Partial<SkullKingRules>;
  seats: (SkullKingSeat | null)[];
}): SkullKingState {
  const shortMode = Boolean(params.rules?.shortMode);
  return {
    roomId: params.roomId,
    hostId: params.hostId,
    roomName: params.roomName,
    maxSeats: params.maxSeats,
    ante: params.ante,
    startingChips: params.startingChips,
    turnTimeoutSec: params.turnTimeoutSec,
    rules: { shortMode },
    matchNumber: 0,
    roundNumber: 0,
    maxRounds: shortMode ? 5 : 10,
    trickNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats: params.seats,
    pot: 0,
    roundStartIndex: 0,
    leadSeatIndex: -1,
    currentTurnIndex: -1,
    turnDeadline: null,
    currentTrick: [],
    leadSuit: null,
    lastTrick: null,
    roundSummaries: [],
    winnerIds: [],
    winnerNames: [],
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

export function getActiveSkullKingSeats(state: SkullKingState): SkullKingSeat[] {
  return state.seats.filter((s): s is SkullKingSeat => Boolean(s && s.inRound));
}

function findNextActiveSeatIndex(state: SkullKingState, fromIdx: number): number {
  const len = state.seats.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromIdx + step) % len;
    const seat = state.seats[idx];
    if (seat && seat.inRound) return idx;
  }
  return -1;
}

export function getTrickLeadSuit(trick: SkullKingPlayedEntry[]): SkullKingSuit | null {
  for (const entry of trick) {
    if (isSkullKingNumberSuit(entry.card.kind)) {
      return entry.card.kind;
    }
  }
  return null;
}

export function getLegalSkullKingCards(
  hand: SkullKingCard[],
  currentTrick: SkullKingPlayedEntry[]
): SkullKingCard[] {
  if (hand.length === 0) return [];
  const leadSuit = getTrickLeadSuit(currentTrick);
  if (!leadSuit) return hand;

  const hasLeadSuit = hand.some((c) => c.kind === leadSuit);
  if (!hasLeadSuit) return hand;

  return hand.filter((c) => c.kind === leadSuit || isSkullKingSpecial(c.kind));
}

export function resolveSkullKingTrick(
  trick: SkullKingPlayedEntry[],
  trickNumber = 1
): SkullKingTrickResolution {
  if (trick.length === 0) {
    throw new Error('Cannot resolve empty Skull King trick');
  }

  const mermaids = trick.filter((e) => e.card.kind === 'mermaid');
  const pirates = trick.filter((e) => e.card.kind === 'pirate');
  const skullKings = trick.filter((e) => e.card.kind === 'skull_king');

  let winner = trick[0];
  let bonusPoints = 0;
  let bonusDetailKo: string | null = null;
  let reasonKo = '선 탈출 승';

  if (skullKings.length > 0 && mermaids.length > 0) {
    // Mermaid captures Skull King (Mermaid > Skull King > Pirate > Mermaid)
    winner = mermaids[0];
    bonusPoints = 40;
    bonusDetailKo = '인어가 스컬킹 포획 +40';
    reasonKo = `${winner.playerName} 인어로 스컬킹 포획! (+40 보너스)`;
  } else if (skullKings.length > 0) {
    winner = skullKings[0];
    if (pirates.length > 0) {
      bonusPoints = 30 * pirates.length;
      bonusDetailKo = `스컬킹이 해적 ${pirates.length}명 포획 +${bonusPoints}`;
      reasonKo = `${winner.playerName} 스컬킹! 해적 ${pirates.length}명 포획 (+${bonusPoints})`;
    } else {
      reasonKo = `${winner.playerName} 스컬킹 제압 승!`;
    }
  } else if (pirates.length > 0) {
    winner = pirates[0];
    if (mermaids.length > 0) {
      bonusPoints = 30 * mermaids.length;
      bonusDetailKo = `해적이 인어 ${mermaids.length}명 포획 +${bonusPoints}`;
      reasonKo = `${winner.playerName} 해적! 인어 ${mermaids.length}명 포획 (+${bonusPoints})`;
    } else {
      reasonKo = `${winner.playerName} 해적 승리!`;
    }
  } else if (mermaids.length > 0) {
    winner = mermaids[0];
    reasonKo = `${winner.playerName} 인어 승리!`;
  } else {
    const blacks = trick.filter((e) => e.card.kind === 'black');
    if (blacks.length > 0) {
      winner = blacks.reduce((best, cur) => (cur.card.value > best.card.value ? cur : best));
      reasonKo = `${winner.playerName} 검정 해적선 ${winner.card.value} 트럼프 승!`;
    } else {
      const leadSuit = getTrickLeadSuit(trick);
      if (leadSuit) {
        const suited = trick.filter((e) => e.card.kind === leadSuit);
        winner = suited.reduce((best, cur) => (cur.card.value > best.card.value ? cur : best));
        reasonKo = `${winner.playerName} ${winner.card.labelKo} 리드 승!`;
      } else {
        winner = trick[0];
        reasonKo = `${winner.playerName} 전원 탈출 (선 승)!`;
      }
    }
  }

  return {
    trickNumber,
    winnerSeatIndex: winner.seatIndex,
    winnerPlayerId: winner.playerId,
    winnerName: winner.playerName,
    winningCard: winner.card,
    bonusPoints,
    bonusDetailKo,
    reasonKo,
    cards: [...trick],
  };
}

export function calculateSkullKingRoundDelta(
  roundNumber: number,
  bid: number,
  tricksWon: number,
  bonusPoints: number
): number {
  if (bid === 0) {
    return tricksWon === 0 ? 10 * roundNumber : -10 * roundNumber;
  }
  if (tricksWon === bid) {
    return 20 * bid + bonusPoints;
  }
  return -10 * Math.abs(bid - tricksWon);
}

function dealRoundCards(
  state: SkullKingState,
  roundNumber: number,
  rand: (max: number) => number
): void {
  const deck = shuffleDeck(createSkullKingDeck(), rand);
  state.roundNumber = roundNumber;
  state.trickNumber = 0;
  state.currentTrick = [];
  state.leadSuit = null;
  state.lastTrick = null;
  state.roundSummaries = [];
  state.phase = 'BIDDING';
  state.currentTurnIndex = -1;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;

  for (const seat of state.seats) {
    if (!seat) continue;
    if (!seat.inRound) {
      seat.hand = [];
      seat.bid = null;
      seat.tricksWon = 0;
      seat.bonusPoints = 0;
      seat.lastRoundDelta = 0;
      seat.lastActionText = null;
      continue;
    }
    const dealt = deck.splice(0, roundNumber);
    seat.hand = sortSkullKingHand(dealt);
    seat.bid = null;
    seat.tricksWon = 0;
    seat.bonusPoints = 0;
    seat.lastRoundDelta = 0;
    seat.lastActionText = '승수 예측 중...';
  }

  const starter = state.seats[state.roundStartIndex];
  state.lastEventBanner = `${roundNumber}라운드 (${roundNumber}장 배분) · 승수를 비공개로 예측하세요!`;
  emitSound(state, 'deal');
  addLog(
    state,
    `🏴‍☠️ ${roundNumber}라운드 시작 (${roundNumber}장 배분${starter ? `, 선: ${starter.name}` : ''})`,
    'info'
  );
}

export function startSkullKingMatch(
  state: SkullKingState,
  rand: (maxExclusive: number) => number = defaultRand
): { started: boolean; reason?: string } {
  const playable = state.seats.filter((s): s is SkullKingSeat => Boolean(s && s.chips > 0));
  if (playable.length < 2) {
    return { started: false, reason: '최소 2명 이상 필요합니다.' };
  }
  if (playable.length > 6) {
    return { started: false, reason: '최대 6명까지 플레이할 수 있습니다.' };
  }

  state.matchNumber += 1;
  state.maxRounds = state.rules?.shortMode ? 5 : 10;
  state.winnerIds = [];
  state.winnerNames = [];

  // Return any leftover pot defensively before starting a new match (keeps total chips invariant)
  if (state.pot > 0) {
    const first = playable[0];
    first.chips += state.pot;
    state.pot = 0;
  }

  let pot = 0;
  for (const s of state.seats) {
    if (!s) continue;
    s.hand = [];
    s.bid = null;
    s.tricksWon = 0;
    s.bonusPoints = 0;
    s.totalScore = 0;
    s.lastRoundDelta = 0;
    s.lastActionText = null;
    if (s.chips > 0) {
      const paid = Math.min(s.chips, state.ante);
      s.chips -= paid;
      pot += paid;
      s.inRound = true;
    } else {
      s.inRound = false;
    }
  }
  state.pot = pot;

  const firstActive = state.seats.findIndex((s) => Boolean(s && s.inRound));
  state.roundStartIndex = firstActive >= 0 ? firstActive : 0;
  state.leadSeatIndex = state.roundStartIndex;

  addLog(
    state,
    `⚓ 스컬킹 매치 #${state.matchNumber} 개시 (${state.maxRounds}라운드 · 총 상금 ${state.pot.toLocaleString()})`,
    'info'
  );
  dealRoundCards(state, 1, rand);
  return { started: true };
}

export function startNextSkullKingRound(
  state: SkullKingState,
  rand: (maxExclusive: number) => number = defaultRand
): { started: boolean; reason?: string } {
  if (state.phase !== 'ROUND_END') {
    return { started: false, reason: '라운드 종료 상태가 아닙니다.' };
  }
  const active = getActiveSkullKingSeats(state);
  if (active.length < 2) {
    finalizeSkullKingMatch(state);
    return { started: false, reason: '남은 인원이 부족하여 매치를 종료합니다.' };
  }
  if (state.roundNumber >= state.maxRounds) {
    finalizeSkullKingMatch(state);
    return { started: false, reason: '모든 라운드가 완료되었습니다.' };
  }

  const nextStart = findNextActiveSeatIndex(state, state.roundStartIndex);
  if (nextStart >= 0) {
    state.roundStartIndex = nextStart;
  }
  state.leadSeatIndex = state.roundStartIndex;
  dealRoundCards(state, state.roundNumber + 1, rand);
  return { started: true };
}

function beginPlayingPhaseAfterBids(state: SkullKingState): void {
  const active = getActiveSkullKingSeats(state);
  for (const s of active) {
    s.lastActionText = `예측 ${s.bid}승`;
  }
  state.phase = 'PLAYING';
  state.trickNumber = 1;
  state.currentTrick = [];
  state.leadSuit = null;

  let startIdx = state.roundStartIndex;
  if (!state.seats[startIdx]?.inRound) {
    startIdx = findNextActiveSeatIndex(state, startIdx);
  }
  state.leadSeatIndex = startIdx;
  state.currentTurnIndex = startIdx;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;

  const bidSummary = active.map((s) => `${s.name}:${s.bid}`).join(' · ');
  state.lastEventBanner = `예측 공개! [${bidSummary}] · 트릭 1 시작`;
  emitSound(state, 'bid');
  addLog(state, `📣 ${state.roundNumber}라운드 예측 공개: ${bidSummary}`, 'action');
}

export function submitSkullKingBid(
  state: SkullKingState,
  seatIndex: number,
  bidRaw: number
): { ok: boolean; error?: string } {
  if (state.phase !== 'BIDDING') {
    return { ok: false, error: '현재는 승수 예측 단계가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) {
    return { ok: false, error: '참여 중인 플레이어가 아닙니다.' };
  }
  if (seat.bid !== null) {
    return { ok: false, error: '이미 이번 라운드 승수를 선택했습니다.' };
  }
  const bid = Number(bidRaw);
  if (!Number.isInteger(bid) || bid < 0 || bid > state.roundNumber) {
    return { ok: false, error: `예측 승수는 0~${state.roundNumber} 사이의 정수여야 합니다.` };
  }

  seat.bid = bid;
  seat.lastActionText = '예측 완료';
  emitSound(state, 'bid');

  const active = getActiveSkullKingSeats(state);
  if (active.every((s) => s.bid !== null)) {
    beginPlayingPhaseAfterBids(state);
  }
  return { ok: true };
}

export function forceSubmitPendingSkullKingBids(state: SkullKingState): void {
  if (state.phase !== 'BIDDING') return;
  const active = getActiveSkullKingSeats(state);
  for (const s of active) {
    if (s.bid === null) {
      s.bid = decideSkullKingBotBid(state, s.seatIndex);
      s.lastActionText = '예측 완료 (자동)';
    }
  }
  if (active.every((s) => s.bid !== null)) {
    beginPlayingPhaseAfterBids(state);
  }
}

function finalizeSkullKingMatch(state: SkullKingState): void {
  const active = getActiveSkullKingSeats(state);
  const pool = active.length > 0 ? active : state.seats.filter((s): s is SkullKingSeat => Boolean(s));

  let topScore = -Infinity;
  for (const s of pool) {
    if (s.totalScore > topScore) topScore = s.totalScore;
  }
  const winners = pool.filter((s) => s.totalScore === topScore);
  if (winners.length > 0 && state.pot > 0) {
    const share = Math.floor(state.pot / winners.length);
    let rem = state.pot - share * winners.length;
    for (const w of winners) {
      w.chips += share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    state.pot = 0;
  }

  state.winnerIds = winners.map((w) => w.playerId);
  state.winnerNames = winners.map((w) => w.name);
  state.phase = 'GAME_OVER';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;
  state.lastEventBanner = `🏆 ${state.winnerNames.join(', ')} 스컬킹 최종 우승! (${topScore}점)`;
  emitSound(state, 'match_win');
  addLog(state, `🏆 최종 우승: ${state.winnerNames.join(', ')} (${topScore}점)`, 'win');
}

function finishSkullKingRound(state: SkullKingState): void {
  const active = getActiveSkullKingSeats(state);
  const summaries: SkullKingRoundSeatSummary[] = [];

  for (const seat of active) {
    const bid = seat.bid ?? 0;
    const roundDelta = calculateSkullKingRoundDelta(
      state.roundNumber,
      bid,
      seat.tricksWon,
      seat.bonusPoints
    );
    seat.totalScore += roundDelta;
    seat.lastRoundDelta = roundDelta;
    seat.lastActionText =
      roundDelta >= 0 ? `성공 +${roundDelta}점` : `실패 ${roundDelta}점`;
    summaries.push({
      seatIndex: seat.seatIndex,
      playerName: seat.name,
      bid,
      tricksWon: seat.tricksWon,
      bonusPoints: seat.bonusPoints,
      roundDelta,
      totalScore: seat.totalScore,
    });
  }

  state.roundSummaries = summaries;
  state.currentTurnIndex = -1;
  state.turnDeadline = null;

  const summaryText = summaries
    .map((r) => `${r.playerName} ${r.roundDelta >= 0 ? `+${r.roundDelta}` : r.roundDelta}`)
    .join(' · ');
  addLog(state, `📊 ${state.roundNumber}라운드 정산: ${summaryText}`, 'win');

  if (state.roundNumber >= state.maxRounds) {
    finalizeSkullKingMatch(state);
  } else {
    state.phase = 'ROUND_END';
    state.lastEventBanner = `${state.roundNumber}라운드 정산 완료! (${summaryText})`;
    emitSound(state, 'round_end');
  }
}

export function playSkullKingCard(
  state: SkullKingState,
  seatIndex: number,
  cardId: string
): { ok: boolean; error?: string } {
  if (state.phase !== 'PLAYING' || state.currentTurnIndex !== seatIndex) {
    return { ok: false, error: '내 차례가 아닙니다.' };
  }
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) {
    return { ok: false, error: '참여 중인 플레이어가 아닙니다.' };
  }

  const cardIdx = seat.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { ok: false, error: '손패에 없는 카드입니다.' };
  }
  const chosenCard = seat.hand[cardIdx];
  const legal = getLegalSkullKingCards(seat.hand, state.currentTrick);
  if (!legal.some((c) => c.id === chosenCard.id)) {
    return { ok: false, error: '리드 무늬를 따라 내야 합니다 (특수 카드는 언제든 가능).' };
  }

  seat.hand.splice(cardIdx, 1);
  seat.lastActionText = chosenCard.labelKo;
  state.currentTrick.push({
    seatIndex,
    playerId: seat.playerId,
    playerName: seat.name,
    card: chosenCard,
  });
  state.leadSuit = getTrickLeadSuit(state.currentTrick);

  const active = getActiveSkullKingSeats(state);
  const allPlayed = state.currentTrick.length >= active.length;

  if (!allPlayed) {
    const nextIdx = findNextActiveSeatIndex(state, seatIndex);
    state.currentTurnIndex = nextIdx;
    state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
    emitSound(
      state,
      chosenCard.kind === 'skull_king' || chosenCard.kind === 'pirate' || chosenCard.kind === 'mermaid'
        ? 'special'
        : 'play'
    );
    state.lastEventBanner = `${seat.name}: ${chosenCard.labelKo}`;
    return { ok: true };
  }

  // Resolve completed trick
  const resolution = resolveSkullKingTrick(state.currentTrick, state.trickNumber);
  state.lastTrick = resolution;
  const winnerSeat = state.seats[resolution.winnerSeatIndex];
  if (winnerSeat) {
    winnerSeat.tricksWon += 1;
    winnerSeat.bonusPoints += resolution.bonusPoints;
    winnerSeat.lastActionText = `트릭 승 (${winnerSeat.tricksWon}/${winnerSeat.bid ?? 0})`;
  }

  state.currentTrick = [];
  state.leadSuit = null;
  state.lastEventBanner = resolution.reasonKo;
  addLog(state, `⚔️ 트릭 ${resolution.trickNumber}: ${resolution.reasonKo}`, 'action');

  const anyCardsLeft = active.some((s) => s.hand.length > 0);
  if (!anyCardsLeft) {
    finishSkullKingRound(state);
    return { ok: true };
  }

  state.trickNumber += 1;
  let nextLead = resolution.winnerSeatIndex;
  if (!state.seats[nextLead]?.inRound) {
    nextLead = findNextActiveSeatIndex(state, nextLead);
  }
  state.leadSeatIndex = nextLead;
  state.currentTurnIndex = nextLead;
  state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
  emitSound(state, 'trick_win');
  return { ok: true };
}

export function forfeitSkullKingSeat(state: SkullKingState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;

  seat.inRound = false;
  seat.hand = [];
  addLog(state, `${seat.name} 퇴장`, 'info');

  if (state.phase === 'WAITING' || state.phase === 'GAME_OVER') return;

  const active = getActiveSkullKingSeats(state);
  if (active.length === 0) {
    // Return pot to leaving seat before caller nulls seat slot so chips stay strictly conserved
    if (state.pot > 0) {
      seat.chips += state.pot;
      state.pot = 0;
    }
    state.phase = 'WAITING';
    state.currentTurnIndex = -1;
    state.turnDeadline = null;
    return;
  }

  if (active.length === 1) {
    finalizeSkullKingMatch(state);
    return;
  }

  if (state.phase === 'BIDDING') {
    if (active.every((s) => s.bid !== null)) {
      beginPlayingPhaseAfterBids(state);
    }
    return;
  }

  if (state.phase === 'PLAYING') {
    // Remove any card the forfeiting player already put on the trick? Keep played card if already played,
    // or if all remaining active seats have played in currentTrick, resolve immediately.
    const activeSet = new Set(active.map((a) => a.seatIndex));
    const playedActiveCount = state.currentTrick.filter((c) => activeSet.has(c.seatIndex)).length;
    if (playedActiveCount >= active.length) {
      const resolution = resolveSkullKingTrick(state.currentTrick, state.trickNumber);
      state.lastTrick = resolution;
      const wSeat = state.seats[resolution.winnerSeatIndex];
      if (wSeat && wSeat.inRound) {
        wSeat.tricksWon += 1;
        wSeat.bonusPoints += resolution.bonusPoints;
      }
      state.currentTrick = [];
      state.leadSuit = null;
      if (!active.some((s) => s.hand.length > 0)) {
        finishSkullKingRound(state);
        return;
      }
      state.trickNumber += 1;
      const nextLead =
        wSeat && wSeat.inRound
          ? wSeat.seatIndex
          : findNextActiveSeatIndex(state, resolution.winnerSeatIndex);
      state.leadSeatIndex = nextLead;
      state.currentTurnIndex = nextLead;
      state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
      return;
    }

    if (state.currentTurnIndex === seatIndex || !state.seats[state.currentTurnIndex]?.inRound) {
      const nextIdx = findNextActiveSeatIndex(state, seatIndex);
      state.currentTurnIndex = nextIdx;
      state.turnDeadline = state.turnTimeoutSec > 0 ? Date.now() + state.turnTimeoutSec * 1000 : null;
    }
  }
}

export function decideSkullKingBotBid(state: SkullKingState, seatIndex: number): number {
  const seat = state.seats[seatIndex];
  if (!seat) return 0;
  let expected = 0;
  for (const card of seat.hand) {
    if (card.kind === 'skull_king') expected += 0.94;
    else if (card.kind === 'pirate') expected += 0.84;
    else if (card.kind === 'mermaid') expected += 0.65;
    else if (card.kind === 'black') {
      if (card.value >= 10) expected += 0.75;
      else if (card.value >= 6) expected += 0.45;
      else expected += 0.2;
    } else if (card.kind !== 'escape') {
      if (card.value >= 12) expected += 0.55;
      else if (card.value >= 10) expected += 0.3;
    }
  }
  return Math.max(0, Math.min(state.roundNumber, Math.round(expected)));
}

function cardStrengthScore(card: SkullKingCard, leadSuit: SkullKingSuit | null): number {
  if (card.kind === 'skull_king') return 500;
  if (card.kind === 'pirate') return 400;
  if (card.kind === 'mermaid') return 300;
  if (card.kind === 'black') return 200 + card.value;
  if (card.kind === leadSuit || !leadSuit) return 100 + card.value;
  if (card.kind === 'escape') return 0;
  return 20 + card.value;
}

export function decideSkullKingBotCard(state: SkullKingState, seatIndex: number): string {
  const seat = state.seats[seatIndex];
  if (!seat || seat.hand.length === 0) return '';
  const legal = getLegalSkullKingCards(seat.hand, state.currentTrick);
  if (legal.length === 1) return legal[0].id;

  const bid = seat.bid ?? 0;
  const needMore = seat.tricksWon < bid;
  const activeCount = Math.max(2, getActiveSkullKingSeats(state).length);
  const currentLeadSuit = getTrickLeadSuit(state.currentTrick);

  const winningCards = legal.filter((card) => {
    const hypothetical: SkullKingPlayedEntry[] = [
      ...state.currentTrick,
      { seatIndex, playerId: seat.playerId, playerName: seat.name, card },
    ];
    return resolveSkullKingTrick(hypothetical, state.trickNumber).winnerSeatIndex === seatIndex;
  });

  if (needMore) {
    // If others already have skull_king on table, mermaid wins cleanly!
    const hasKingOnTable = state.currentTrick.some((e) => e.card.kind === 'skull_king');
    if (hasKingOnTable) {
      const mermaid = legal.find((c) => c.kind === 'mermaid');
      if (mermaid) return mermaid.id;
    }
    if (winningCards.length > 0) {
      // Pick the cheapest card that currently takes the trick (save Skull King / Pirates unless needed)
      const sortedWin = [...winningCards].sort(
        (a, b) => cardStrengthScore(a, currentLeadSuit) - cardStrengthScore(b, currentLeadSuit)
      );
      // If we are leading and need tricks, prefer medium-strong or strong cards
      if (state.currentTrick.length === 0 && activeCount >= 3) {
        return sortedWin[sortedWin.length - 1].id;
      }
      return sortedWin[0].id;
    }
    // Cannot win right now: shed weakest card (save strong specials for later!)
    const sortedWeak = [...legal].sort(
      (a, b) => cardStrengthScore(a, currentLeadSuit) - cardStrengthScore(b, currentLeadSuit)
    );
    return sortedWeak[0].id;
  }

  // Already met bid (or bid === 0): avoid winning tricks!
  const losingCards = legal.filter((c) => !winningCards.some((w) => w.id === c.id));
  if (losingCards.length > 0) {
    // Prefer escape or highest off-suit/low card to safely dump dangerous high cards
    const escape = losingCards.find((c) => c.kind === 'escape');
    if (escape) return escape.id;
    const sortedSafe = [...losingCards].sort(
      (a, b) => cardStrengthScore(a, currentLeadSuit) - cardStrengthScore(b, currentLeadSuit)
    );
    return sortedSafe[0].id;
  }

  // Forced to win right now: dump weakest winning card
  const sortedMin = [...legal].sort(
    (a, b) => cardStrengthScore(a, currentLeadSuit) - cardStrengthScore(b, currentLeadSuit)
  );
  return sortedMin[0].id;
}
