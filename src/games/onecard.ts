import type { HandLogEntry, Rank, Suit } from '../poker/types.ts';

export type OneCardSuit = Suit | 'JOKER';
export type OneCardRank = Rank | 'BJ' | 'CJ';

export interface OneCardCard {
  id: string;
  suit: OneCardSuit;
  rank: OneCardRank;
}

export type OneCardPhase = 'WAITING' | 'PLAYING' | 'SUIT_PICK' | 'ROUND_END';

export interface OneCardSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: OneCardCard[];
  calledOneCard: boolean;
  busted: boolean;
  chipDelta: number;
  lastActionText: string | null;
}

export interface OneCardState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: OneCardPhase;
  paused: boolean;
  seats: (OneCardSeat | null)[];
  deck: OneCardCard[];
  discardPile: OneCardCard[];
  topCard: OneCardCard | null;
  declaredSuit: Suit | null;
  direction: 1 | -1;
  attackPending: number;
  attackTier: number; // 0 = none, 1 = 2 (+2), 2 = A (+3), 3 = BJ (+5), 4 = CJ (+7)
  currentTurnIndex: number;
  pendingSuitSeatIndex: number;
  oneCardVulnerableSeatIndex: number;
  turnDeadline: number | null;
  winnerSeatIndex: number | null;
  winnerName: string | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'play' | 'attack' | 'draw' | 'onecard' | 'penalty' | 'jump' | 'reverse' | 'suit' | 'win';
  } | null;
  handLogs: HandLogEntry[];
}

const SUITS: Suit[] = ['s', 'h', 'd', 'c'];
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const SUIT_LABEL_KO: Record<Suit, string> = {
  s: '스페이드 ♠',
  h: '하트 ♥',
  d: '다이아 ♦',
  c: '클로버 ♣',
};

export function createOneCardDeck(): OneCardCard[] {
  const deck: OneCardCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  deck.push({ id: 'joker-black', suit: 'JOKER', rank: 'BJ' });
  deck.push({ id: 'joker-color', suit: 'JOKER', rank: 'CJ' });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function getAttackInfo(card: OneCardCard): { tier: number; amount: number } {
  if (card.rank === 'CJ') return { tier: 4, amount: 7 };
  if (card.rank === 'BJ') return { tier: 3, amount: 5 };
  if (card.rank === 14) return { tier: 2, amount: 3 };
  if (card.rank === 2) return { tier: 1, amount: 2 };
  return { tier: 0, amount: 0 };
}

export function formatOneCardLabel(card: OneCardCard): string {
  if (card.rank === 'CJ') return '컬러 조커 (+7)';
  if (card.rank === 'BJ') return '흑백 조커 (+5)';
  const s = card.suit === 's' ? '♠' : card.suit === 'h' ? '♥' : card.suit === 'd' ? '♦' : '♣';
  const r =
    card.rank === 14
      ? 'A'
      : card.rank === 13
        ? 'K'
        : card.rank === 12
          ? 'Q'
          : card.rank === 11
            ? 'J'
            : String(card.rank);
  return `${s}${r}`;
}

function emitSound(
  state: OneCardState,
  kind: NonNullable<OneCardState['lastSoundEvent']>['kind']
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

function addLog(
  state: OneCardState,
  message: string,
  kind: HandLogEntry['kind'] = 'action'
): void {
  state.handLogs.push({
    id: `${state.handNumber}-${state.actionSeq}-${state.handLogs.length}`,
    text: message,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 40) state.handLogs.shift();
}

export function createOneCardState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  seats: (OneCardSeat | null)[];
}): OneCardState {
  return {
    roomId: params.roomId,
    hostId: params.hostId,
    roomName: params.roomName,
    maxSeats: params.maxSeats,
    ante: params.ante,
    startingChips: params.startingChips,
    turnTimeoutSec: params.turnTimeoutSec,
    handNumber: 0,
    phase: 'WAITING',
    paused: false,
    seats: params.seats,
    deck: [],
    discardPile: [],
    topCard: null,
    declaredSuit: null,
    direction: 1,
    attackPending: 0,
    attackTier: 0,
    currentTurnIndex: -1,
    pendingSuitSeatIndex: -1,
    oneCardVulnerableSeatIndex: -1,
    turnDeadline: null,
    winnerSeatIndex: null,
    winnerName: null,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

function replenishDeckIfNeeded(state: OneCardState): void {
  if (state.deck.length > 0) return;
  const pool: OneCardCard[] = [];

  if (state.discardPile.length > 1) {
    const top = state.discardPile[state.discardPile.length - 1];
    pool.push(...state.discardPile.slice(0, -1));
    state.discardPile = [top];
  }

  for (const seat of state.seats) {
    if (seat && seat.busted && seat.hand.length > 0) {
      pool.push(...seat.hand);
      seat.hand = [];
    }
  }

  if (pool.length === 0) return;
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  state.deck = pool;
}

function settleOneCardStalemateIfStuck(state: OneCardState): boolean {
  if (state.phase !== 'PLAYING') return false;
  replenishDeckIfNeeded(state);
  if (state.deck.length > 0) return false;

  const alive = state.seats.filter((s): s is OneCardSeat => Boolean(s && s.inRound && !s.busted));
  if (alive.length === 0) return false;
  if (alive.length === 1) {
    settleOneCardWin(state, alive[0].seatIndex, '최후 생존');
    return true;
  }

  const anyPlayable =
    state.attackPending > 0
      ? Boolean(state.seats[state.currentTurnIndex]?.hand.some((c) => canPlayOneCard(state, c)))
      : alive.some((s) => s.hand.some((c) => canPlayOneCard(state, c)));
  if (anyPlayable) return false;

  const sorted = [...alive].sort((a, b) => a.hand.length - b.hand.length || a.seatIndex - b.seatIndex);
  const winner = sorted[0];
  settleOneCardWin(state, winner.seatIndex, `덱 소진 · 최소 손패(${winner.hand.length}장) 판정승`);
  return true;
}

function drawFromDeck(state: OneCardState, count: number): OneCardCard[] {
  const drawn: OneCardCard[] = [];
  for (let i = 0; i < count; i++) {
    replenishDeckIfNeeded(state);
    const c = state.deck.pop();
    if (c) drawn.push(c);
  }
  return drawn;
}

function getNextActiveSeatIndex(state: OneCardState, fromIndex: number, steps = 1): number {
  const len = state.seats.length;
  let cursor = fromIndex;
  let remaining = steps;
  let safety = 0;
  while (remaining > 0 && safety < len * 4) {
    cursor = (cursor + state.direction + len) % len;
    const s = state.seats[cursor];
    if (s && s.inRound && !s.busted) {
      remaining -= 1;
    }
    safety += 1;
  }
  return cursor;
}

export function canPlayOneCard(state: OneCardState, card: OneCardCard): boolean {
  if (!state.topCard) return true;
  const activeSuit: Suit | null =
    state.declaredSuit ?? (state.topCard.suit === 'JOKER' ? null : state.topCard.suit);

  if (state.attackPending > 0) {
    // Defense / attack stacking
    if (card.rank === 3 && activeSuit && card.suit === activeSuit && state.attackTier <= 1) {
      return true; // 3 of matching suit shields a +2 attack!
    }
    if (card.rank === 14 && card.suit === 's' && state.attackTier === 3) {
      return true; // Ace of Spades blocks Black Joker!
    }
    const atk = getAttackInfo(card);
    if (atk.tier === 0) return false;
    if (atk.tier > state.attackTier) return true;
    if (atk.tier === state.attackTier) {
      if (atk.tier === 1 || atk.tier === 2) return true; // 2 on 2 or A on A
    }
    return false;
  }

  // Normal play
  if (card.suit === 'JOKER') return true;
  if (!activeSuit) return true; // e.g., top card was Joker without suit
  if (card.suit === activeSuit) return true;
  if (state.topCard.suit !== 'JOKER' && card.rank === state.topCard.rank) return true;
  return false;
}

export function startOneCardRound(state: OneCardState): { started: boolean; reason?: string } {
  const activeSeats = state.seats.filter((s): s is OneCardSeat => Boolean(s));
  if (activeSeats.length < 2) {
    return { started: false, reason: '원카드는 최소 2명이 필요합니다.' };
  }

  state.handNumber += 1;
  state.phase = 'PLAYING';
  state.deck = createOneCardDeck();
  state.discardPile = [];
  state.declaredSuit = null;
  state.direction = 1;
  state.attackPending = 0;
  state.attackTier = 0;
  state.pendingSuitSeatIndex = -1;
  state.oneCardVulnerableSeatIndex = -1;
  state.winnerSeatIndex = null;
  state.winnerName = null;

  const cardsPerPlayer = activeSeats.length >= 5 ? 6 : 7;
  for (const seat of state.seats) {
    if (!seat) continue;
    seat.inRound = true;
    seat.busted = false;
    seat.calledOneCard = false;
    seat.chipDelta = 0;
    seat.hand = drawFromDeck(state, cardsPerPlayer);
    seat.lastActionText = `${cardsPerPlayer}장 수령`;
  }

  // Pick a calm starter card (prefer non-joker, non-attack)
  let starterIdx = state.deck.findIndex(
    (c) =>
      c.suit !== 'JOKER' &&
      c.rank !== 2 &&
      c.rank !== 14 &&
      c.rank !== 11 &&
      c.rank !== 12 &&
      c.rank !== 13 &&
      c.rank !== 7
  );
  if (starterIdx < 0) starterIdx = state.deck.length - 1;
  const [starter] = state.deck.splice(starterIdx, 1);
  state.topCard = starter;
  state.discardPile.push(starter);
  state.declaredSuit = starter.suit === 'JOKER' ? 's' : starter.suit;

  const firstSeat = state.seats.findIndex((s) => s && s.inRound);
  state.currentTurnIndex = firstSeat;
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  state.lastEventBanner = `원카드 #${state.handNumber} 시작! 첫 카드 ${formatOneCardLabel(starter)}`;
  emitSound(state, 'deal');
  addLog(state, `=== 원카드 #${state.handNumber} (${cardsPerPlayer}장씩 배부) ===`);
  return { started: true };
}

function settleOneCardWin(state: OneCardState, winnerSeatIndex: number, reasonText: string): void {
  const winner = state.seats[winnerSeatIndex];
  if (!winner) return;

  state.phase = 'ROUND_END';
  state.currentTurnIndex = -1;
  state.pendingSuitSeatIndex = -1;
  state.turnDeadline = null;
  state.winnerSeatIndex = winnerSeatIndex;
  state.winnerName = winner.name;

  let totalGain = 0;
  for (const seat of state.seats) {
    if (!seat || !seat.inRound || seat.seatIndex === winnerSeatIndex) continue;
    const cardPenaltyCount = seat.busted ? 12 : Math.max(1, Math.min(12, seat.hand.length));
    const owed = Math.min(seat.chips, state.ante * cardPenaltyCount);
    seat.chips -= owed;
    seat.chipDelta = -owed;
    totalGain += owed;
  }

  winner.chips += totalGain;
  winner.chipDelta = totalGain;
  state.lastEventBanner = `${winner.name} 승리! (${reasonText}) +${totalGain.toLocaleString()}`;
  emitSound(state, 'win');
  addLog(state, `🏆 ${winner.name} 원카드 승리! +${totalGain.toLocaleString()}`);
}

function checkLastSurvivorAfterBust(state: OneCardState): boolean {
  const alive = state.seats.filter((s): s is OneCardSeat => Boolean(s && s.inRound && !s.busted));
  if (alive.length === 1) {
    settleOneCardWin(state, alive[0].seatIndex, '상대 전원 파산');
    return true;
  }
  return false;
}

export function playOneCardCard(
  state: OneCardState,
  seatIndex: number,
  cardId: string
): { ok: boolean; reason?: string } {
  if (state.phase !== 'PLAYING') return { ok: false, reason: '카드 내기 차례가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound || seat.busted) return { ok: false, reason: '참여 중인 플레이어가 아닙니다.' };

  const cardIdx = seat.hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) return { ok: false, reason: '보유하지 않은 카드입니다.' };
  const card = seat.hand[cardIdx];

  if (!canPlayOneCard(state, card)) {
    return { ok: false, reason: '지금 낼 수 없는 카드입니다.' };
  }

  seat.hand.splice(cardIdx, 1);
  state.discardPile.push(card);
  state.topCard = card;

  // Reset vulnerability once someone plays cleanly unless this player just reached 1 card
  state.oneCardVulnerableSeatIndex = -1;

  // Update suit when non-joker
  if (card.suit !== 'JOKER') {
    state.declaredSuit = card.suit;
  }

  // Handle Shield (3 blocking 2) or Attack Stack
  if (state.attackPending > 0 && card.rank === 3) {
    state.attackPending = 0;
    state.attackTier = 0;
    seat.lastActionText = `방어 성공! (${formatOneCardLabel(card)})`;
    emitSound(state, 'play');
  } else if (state.attackPending > 0 && card.rank === 14 && card.suit === 's' && state.attackTier === 3) {
    state.attackPending = 0;
    state.attackTier = 0;
    seat.lastActionText = '♠A로 흑백조커 방어!';
    emitSound(state, 'play');
  } else {
    const atk = getAttackInfo(card);
    if (atk.tier > 0) {
      state.attackPending += atk.amount;
      state.attackTier = atk.tier;
      seat.lastActionText = `공격 +${atk.amount} (누적 ${state.attackPending}장!)`;
      emitSound(state, 'attack');
    } else {
      seat.lastActionText = `${formatOneCardLabel(card)} 냄`;
      emitSound(state, 'play');
    }
  }

  addLog(state, `${seat.name}: ${formatOneCardLabel(card)}`);

  // Win check immediately when hand hits 0!
  if (seat.hand.length === 0) {
    settleOneCardWin(state, seatIndex, '손패 0장 달성');
    return { ok: true };
  }

  // One Card vulnerability check if player drops to 1 card without calling
  if (seat.hand.length === 1) {
    if (!seat.calledOneCard) {
      state.oneCardVulnerableSeatIndex = seatIndex;
      state.lastEventBanner = `${seat.name} 원카드 위기! "원카드!"를 외치거나 잡으세요!`;
    } else {
      state.lastEventBanner = `${seat.name} 원카드! (남은 1장)`;
    }
  } else {
    seat.calledOneCard = false;
  }

  // Special Card: 7 lets you pick suit!
  if (card.rank === 7 || card.suit === 'JOKER') {
    if (card.rank === 7) {
      state.phase = 'SUIT_PICK';
      state.pendingSuitSeatIndex = seatIndex;
      state.turnDeadline = Date.now() + 12000;
      state.lastEventBanner = `${seat.name} 7 발동! 바꿀 무늬를 선택하세요.`;
      return { ok: true };
    } else {
      if (!state.declaredSuit) state.declaredSuit = 's';
    }
  }

  const activeCount = state.seats.filter((s) => s && s.inRound && !s.busted).length;
  let step = 1;
  if (card.rank === 11) {
    step = 2;
    seat.lastActionText = 'J 점프!';
    emitSound(state, 'jump');
    state.lastEventBanner = `${seat.name} J 점프! 다음 사람 건너뜀!`;
  } else if (card.rank === 12) {
    state.direction = state.direction === 1 ? -1 : 1;
    step = activeCount === 2 ? 2 : 1;
    seat.lastActionText = 'Q 리버스!';
    emitSound(state, 'reverse');
    state.lastEventBanner = `${seat.name} Q 리버스! 진행 방향 전환!`;
  } else if (card.rank === 13) {
    step = 0;
    seat.lastActionText = 'K 한 장 더!';
    emitSound(state, 'play');
    state.lastEventBanner = `${seat.name} K 발동! 한 번 더 낼 수 있습니다!`;
  }

  state.currentTurnIndex = step === 0 ? seatIndex : getNextActiveSeatIndex(state, seatIndex, step);
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  return { ok: true };
}

export function pickOneCardSuit(
  state: OneCardState,
  seatIndex: number,
  suit: Suit
): { ok: boolean; reason?: string } {
  if (state.phase !== 'SUIT_PICK') return { ok: false, reason: '무늬 선택 단계가 아닙니다.' };
  if (state.pendingSuitSeatIndex !== seatIndex) return { ok: false, reason: '선택 권한이 없습니다.' };

  state.declaredSuit = suit;
  state.phase = 'PLAYING';
  state.pendingSuitSeatIndex = -1;
  const seat = state.seats[seatIndex];
  if (seat) seat.lastActionText = `무늬 → ${SUIT_LABEL_KO[suit]}`;
  state.lastEventBanner = `무늬가 ${SUIT_LABEL_KO[suit]}로 변경되었습니다!`;
  emitSound(state, 'suit');
  addLog(state, `${seat?.name ?? ''} 무늬 변경: ${SUIT_LABEL_KO[suit]}`);

  state.currentTurnIndex = getNextActiveSeatIndex(state, seatIndex, 1);
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  return { ok: true };
}

export function drawOneCardAction(
  state: OneCardState,
  seatIndex: number
): { ok: boolean; reason?: string } {
  if (state.phase !== 'PLAYING') return { ok: false, reason: '플레이 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound || seat.busted) return { ok: false, reason: '참여 중인 플레이어가 아닙니다.' };

  const count = state.attackPending > 0 ? state.attackPending : 1;
  const drawn = drawFromDeck(state, count);
  seat.hand.push(...drawn);
  seat.calledOneCard = false;
  if (state.oneCardVulnerableSeatIndex === seatIndex) {
    state.oneCardVulnerableSeatIndex = -1;
  }

  if (state.attackPending > 0) {
    seat.lastActionText = `공격 ${drawn.length}장 받음!`;
    state.lastEventBanner = `${seat.name} 공격 카드 ${drawn.length}장 수령!`;
    state.attackPending = 0;
    state.attackTier = 0;
    emitSound(state, 'penalty');
    addLog(state, `${seat.name} 공격 수비 실패 (${drawn.length}장 드로우)`);
  } else {
    seat.lastActionText = '1장 뽑음';
    emitSound(state, 'draw');
  }

  if (seat.hand.length >= 16) {
    seat.busted = true;
    seat.lastActionText = `파산 (${seat.hand.length}장)`;
    state.lastEventBanner = `${seat.name} 16장 이상 파산 탈락!`;
    emitSound(state, 'penalty');
    addLog(state, `💥 ${seat.name} 16장 파산!`);
    if (checkLastSurvivorAfterBust(state)) {
      return { ok: true };
    }
  }

  state.currentTurnIndex = getNextActiveSeatIndex(state, seatIndex, 1);
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  settleOneCardStalemateIfStuck(state);
  return { ok: true };
}

export function callOneCardShout(
  state: OneCardState,
  seatIndex: number
): { ok: boolean; reason?: string; caughtSomeone?: boolean } {
  if (state.phase !== 'PLAYING') return { ok: false, reason: '게임 중에만 가능합니다.' };
  const caller = state.seats[seatIndex];
  if (!caller || !caller.inRound || caller.busted) {
    return { ok: false, reason: '참여 중인 플레이어만 가능합니다.' };
  }

  // Case 1: Catching another player who has 1 card and forgot to shout!
  if (
    state.oneCardVulnerableSeatIndex >= 0 &&
    state.oneCardVulnerableSeatIndex !== seatIndex
  ) {
    const target = state.seats[state.oneCardVulnerableSeatIndex];
    state.oneCardVulnerableSeatIndex = -1;
    if (target && target.inRound && !target.busted && target.hand.length === 1) {
      const penalty = drawFromDeck(state, 1);
      target.hand.push(...penalty);
      target.calledOneCard = false;
      target.lastActionText = '원카드 잡힘 (+1장)';
      caller.lastActionText = `${target.name} 원카드 잡기!`;
      state.lastEventBanner = `${caller.name}님이 ${target.name}의 원카드를 잡았습니다! (+1장 벌칙)`;
      emitSound(state, 'penalty');
      addLog(state, `🚨 ${caller.name} → ${target.name} 원카드 잡기 성공! (+1장)`);
      return { ok: true, caughtSomeone: true };
    }
  }

  // Case 2: Calling "원카드!" for yourself (allowed at <=2 cards)
  if (caller.hand.length <= 2) {
    caller.calledOneCard = true;
    if (state.oneCardVulnerableSeatIndex === seatIndex) {
      state.oneCardVulnerableSeatIndex = -1;
    }
    caller.lastActionText = '원카드! 선언';
    state.lastEventBanner = `⚡ ${caller.name}: "원카드!!"`;
    emitSound(state, 'onecard');
    addLog(state, `⚡ ${caller.name} "원카드!" 선언`);
    return { ok: true, caughtSomeone: false };
  }

  return { ok: false, reason: '손패 2장 이하이거나 잡을 상대가 있을 때 외칠 수 있습니다.' };
}

export function chooseOneCardBotAction(
  state: OneCardState,
  seatIndex: number
):
  | { type: 'SUIT'; suit: Suit }
  | { type: 'CALL_ONECARD' }
  | { type: 'PLAY'; cardId: string }
  | { type: 'DRAW' } {
  if (state.phase === 'SUIT_PICK' && state.pendingSuitSeatIndex === seatIndex) {
    const seat = state.seats[seatIndex];
    const counts: Record<Suit, number> = { s: 0, h: 0, d: 0, c: 0 };
    if (seat) {
      for (const c of seat.hand) {
        if (c.suit !== 'JOKER') counts[c.suit] += 1;
      }
    }
    const bestSuit = (Object.keys(counts) as Suit[]).sort((a, b) => counts[b] - counts[a])[0] ?? 's';
    return { type: 'SUIT', suit: bestSuit };
  }

  // Catch vulnerable opponent 45% of the time, or protect own 1 card
  if (
    state.oneCardVulnerableSeatIndex >= 0 &&
    state.oneCardVulnerableSeatIndex !== seatIndex &&
    Math.random() < 0.45
  ) {
    return { type: 'CALL_ONECARD' };
  }

  const seat = state.seats[seatIndex];
  if (!seat) return { type: 'DRAW' };

  if (seat.hand.length === 2 && !seat.calledOneCard && Math.random() < 0.78) {
    return { type: 'CALL_ONECARD' };
  }

  const playable = seat.hand.filter((c) => canPlayOneCard(state, c));
  if (playable.length === 0) return { type: 'DRAW' };

  // Prefer normal non-joker cards first unless attacking
  playable.sort((a, b) => {
    const score = (c: OneCardCard) => {
      if (c.rank === 13) return 1;
      if (c.rank === 11 || c.rank === 12) return 2;
      if (c.suit !== 'JOKER' && getAttackInfo(c).tier === 0) return 3;
      if (c.rank === 7) return 4;
      return 5 + getAttackInfo(c).tier;
    };
    return score(a) - score(b);
  });

  return { type: 'PLAY', cardId: playable[0].id };
}

export function forfeitOneCardSeat(state: OneCardState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inRound) return;
  seat.inRound = false;
  seat.busted = true;
  if (checkLastSurvivorAfterBust(state)) return;
  if (state.phase === 'SUIT_PICK' && state.pendingSuitSeatIndex === seatIndex) {
    state.declaredSuit = state.declaredSuit ?? 's';
    state.phase = 'PLAYING';
    state.pendingSuitSeatIndex = -1;
    state.currentTurnIndex = getNextActiveSeatIndex(state, seatIndex, 1);
  } else if (state.phase === 'PLAYING' && state.currentTurnIndex === seatIndex) {
    state.currentTurnIndex = getNextActiveSeatIndex(state, seatIndex, 1);
  }
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  settleOneCardStalemateIfStuck(state);
}
