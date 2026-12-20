import { evaluateBestHand } from '../poker/evaluator.ts';
import type { ChatMessage, EvaluatedHand } from '../poker/types.ts';
import {
  canDoubleBlackjackHand,
  canSplitBlackjackHand,
  evaluateBlackjackHand,
} from './blackjack.ts';
import type { BlackjackSeat, BlackjackState } from './blackjack.ts';
import { getSeatNetWorth } from './bluemarble.ts';
import type { MarbleSeat, MarbleState } from './bluemarble.ts';
import { DEFAULT_GOSTOP_RULES, evaluateGostopScore } from './gostop.ts';
import type { GostopSeat, GostopState } from './gostop.ts';
import type { LexioSeat, LexioState } from './lexio.ts';
import type { LiarGameState, LiarSeat } from './liarGame.ts';
import { DEFAULT_LIARS_RULES, getTotalDiceCount } from './liarsDice.ts';
import type { LiarsDiceSeat, LiarsDiceState } from './liarsDice.ts';
import { canPlayOneCard } from './onecard.ts';
import type { OneCardSeat, OneCardState } from './onecard.ts';
import type { PresidentSeat, PresidentState } from './president.ts';
import { evaluateSeotdaPair, getSeotdaValidActions, pickBestSeotdaPairFrom3 } from './seotda.ts';
import type { SeotdaSeat, SeotdaState } from './seotda.ts';
import { getSevenValidActions } from './sevenPoker.ts';
import type { SevenPokerSeat, SevenPokerState } from './sevenPoker.ts';
import type {
  BlackjackPublicSeat,
  BlackjackSnapshot,
  CatchMindPublicSeat,
  CatchMindSnapshot,
  GostopPublicSeat,
  GostopSnapshot,
  IndianPokerPublicSeat,
  IndianPokerSnapshot,
  LexioPublicSeat,
  LexioSnapshot,
  LiarGameSnapshot,
  LiarPublicSeat,
  LiarsDicePublicSeat,
  LiarsDiceSnapshot,
  MarblePublicSeat,
  MarbleSnapshot,
  OneCardPublicSeat,
  OneCardSnapshot,
  PresidentPublicSeat,
  PresidentSnapshot,
  SeotdaPublicSeat,
  SeotdaSnapshot,
  SevenPokerPublicCard,
  SevenPokerPublicSeat,
  SevenPokerSnapshot,
  SkullKingPublicSeat,
  SkullKingSnapshot,
  YachtPublicSeat,
  YachtSnapshot,
} from './snapshotTypes.ts';
import { buildCatchMindHintMask, DEFAULT_CATCH_MIND_RULES } from './catchMind.ts';
import type { CatchMindSeat, CatchMindState } from './catchMind.ts';
import { getIndianPokerTotalPot, getIndianPokerValidActions } from './indianPoker.ts';
import type { IndianPokerSeat, IndianPokerState } from './indianPoker.ts';
import { DEFAULT_SKULL_KING_RULES, getLegalSkullKingCards } from './skullKing.ts';
import type { SkullKingSeat, SkullKingState } from './skullKing.ts';
import { computeYachtTotals, evaluateYachtCategory, YACHT_CATEGORIES } from './yachtDice.ts';
import type { YachtCategoryId, YachtSeat, YachtState } from './yachtDice.ts';

export function makeSevenSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean,
  inActiveHand = false
): SevenPokerSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    cards: [],
    choiceDone: inActiveHand,
    folded: inActiveHand,
    allIn: false,
    betThisRound: 0,
    totalBetThisHand: 0,
    needsToAct: false,
    actedEpoch: 0,
    lastAction: null,
    lastActionAmount: 0,
  };
}

export function makeSeotdaSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean,
  inActiveHand = false
): SeotdaSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    cards: [],
    chosenIndices: null,
    folded: inActiveHand,
    allIn: false,
    betThisRound: 0,
    totalBetThisHand: 0,
    needsToAct: false,
    actedEpoch: 0,
    lastAction: null,
    lastActionAmount: 0,
  };
}

export function makeGostopSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): GostopSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    hand: [],
    captured: { gwang: [], animal: [], ribbon: [], pi: [] },
    goCount: 0,
    lastGoScore: 0,
    shakeCount: 0,
    bombPassCount: 0,
    bbukCount: 0,
    score: evaluateGostopScore({ gwang: [], animal: [], ribbon: [], pi: [] }),
  };
}

export function buildSevenSnapshot(
  state: SevenPokerState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): SevenPokerSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const winnerIds = new Set(state.winners.flatMap((w) => w.winnerIds));
  const isShowdownReveal = state.phase === 'SHOWDOWN' && !state.wonByFold;

  const publicSeats: (SevenPokerPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    const revealAll = isSelf || (isShowdownReveal && !seat.folded);

    const cards: SevenPokerPublicCard[] = seat.cards.map((entry) => ({
      faceUp: entry.faceUp,
      card: revealAll || entry.faceUp ? entry.card : null,
    }));

    let evaluatedHand: EvaluatedHand | null = null;
    if (revealAll && seat.cards.length >= 5) {
      try {
        evaluatedHand = evaluateBestHand(seat.cards.map((e) => e.card));
      } catch {
        evaluatedHand = null;
      }
    }

    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      cards,
      choiceDone: seat.choiceDone,
      folded: seat.folded,
      allIn: seat.allIn,
      betThisRound: seat.betThisRound,
      totalBetThisHand: seat.totalBetThisHand,
      lastAction: seat.lastAction,
      lastActionAmount: seat.lastActionAmount,
      isTurn: state.currentTurnIndex === idx,
      isBoss: state.bossIndex === idx,
      isWinner: winnerIds.has(seat.playerId),
      evaluatedHand,
    };
  });

  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  let yourHandHint: string | null = null;
  if (viewerSeat && !viewerSeat.folded && viewerSeat.cards.length >= 5) {
    try {
      yourHandHint = evaluateBestHand(viewerSeat.cards.map((e) => e.card)).nameKo;
    } catch {
      yourHandHint = null;
    }
  }

  const validActions =
    viewerSeatIndex >= 0 && !state.paused ? getSevenValidActions(state, viewerSeatIndex) : null;

  return {
    gameType: 'seven_poker',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    bossIndex: state.bossIndex,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    currentBet: state.currentBet,
    totalPot: state.pots.reduce((acc, p) => acc + p.amount, 0),
    pots: state.pots,
    validActions,
    yourHandHint,
    winners: state.winners,
    wonByFold: state.wonByFold,
    lastActionEvent: state.lastActionEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function buildSeotdaSnapshot(
  state: SeotdaState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): SeotdaSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const winnerIds = new Set(state.winners.flatMap((w) => w.winnerIds));
  const isShowdownReveal = state.phase === 'SHOWDOWN' && !state.wonByFold;

  const publicSeats: (SeotdaPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    const showCards = seat.cards.length > 0 && (isSelf || (isShowdownReveal && !seat.folded));

    let evalResult = null;
    if (showCards && seat.cards.length >= 2) {
      if (state.variant === 'seotda_3' && seat.cards.length === 3) {
        if (seat.chosenIndices) {
          evalResult = evaluateSeotdaPair(seat.cards[seat.chosenIndices[0]], seat.cards[seat.chosenIndices[1]]);
        } else if (isSelf) {
          evalResult = pickBestSeotdaPairFrom3(seat.cards).evalResult;
        }
      } else {
        evalResult = evaluateSeotdaPair(seat.cards[0], seat.cards[1]);
      }
    }

    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      cards: showCards ? seat.cards : null,
      cardCount: seat.cards.length,
      chosenIndices: isSelf || isShowdownReveal ? seat.chosenIndices : null,
      folded: seat.folded,
      allIn: seat.allIn,
      betThisRound: seat.betThisRound,
      totalBetThisHand: seat.totalBetThisHand,
      lastAction: seat.lastAction,
      lastActionAmount: seat.lastActionAmount,
      isTurn: state.currentTurnIndex === idx,
      isDealer: state.dealerIndex === idx,
      isWinner: winnerIds.has(seat.playerId),
      evalResult,
    };
  });

  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  let yourEvalHint = null;
  let yourBestPairIndices: [number, number] | null = null;
  if (viewerSeat && !viewerSeat.folded && viewerSeat.cards.length >= 2) {
    if (state.variant === 'seotda_3' && viewerSeat.cards.length === 3) {
      const best = pickBestSeotdaPairFrom3(viewerSeat.cards);
      yourBestPairIndices = best.indices;
      yourEvalHint = viewerSeat.chosenIndices
        ? evaluateSeotdaPair(
            viewerSeat.cards[viewerSeat.chosenIndices[0]],
            viewerSeat.cards[viewerSeat.chosenIndices[1]]
          )
        : best.evalResult;
    } else {
      yourEvalHint = evaluateSeotdaPair(viewerSeat.cards[0], viewerSeat.cards[1]);
    }
  }

  const validActions =
    viewerSeatIndex >= 0 && !state.paused ? getSeotdaValidActions(state, viewerSeatIndex) : null;

  return {
    gameType: state.variant,
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    dealerIndex: state.dealerIndex,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    currentBet: state.currentBet,
    totalPot: state.pots.reduce((acc, p) => acc + p.amount, 0),
    pots: state.pots,
    validActions,
    yourEvalHint,
    yourBestPairIndices,
    winners: state.winners,
    wonByFold: state.wonByFold,
    isRematch: state.isRematch,
    rematchReasonKo: state.rematchReasonKo,
    lastActionEvent: state.lastActionEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function buildGostopSnapshot(
  state: GostopState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[],
  turnDeadline: number | null
): GostopSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const publicSeats: (GostopPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      hand: isSelf ? seat.hand : null,
      handCount: seat.hand.length,
      captured: seat.captured,
      goCount: seat.goCount,
      lastGoScore: seat.lastGoScore,
      shakeCount: seat.shakeCount,
      bombPassCount: seat.bombPassCount ?? 0,
      bbukCount: seat.bbukCount,
      score: seat.score,
      isTurn: state.turnSeatIndex === idx,
    };
  });

  return {
    gameType: 'gostop',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    pointValue: state.pointValue,
    startingChips: state.startingChips,
    rules: state.rules ?? DEFAULT_GOSTOP_RULES,
    carryOverMultiplier: state.carryOverMultiplier ?? 1,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    deckCount: state.deck.length,
    floor: state.floor,
    seats: publicSeats,
    turnSeatIndex: state.turnSeatIndex,
    turnDeadline,
    serverNow: Date.now(),
    pending: state.pending,
    lastEventBanner: state.lastEventBanner,
    roundResult: state.roundResult,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeLiarsSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): LiarsDiceSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inMatch: false,
    dice: [],
    eliminated: false,
    lastBidText: null,
  };
}

export function makeYachtSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): YachtSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inMatch: false,
    scores: {},
    totals: computeYachtTotals({}),
    lastScoredCategory: null,
    lastScoredPoints: 0,
  };
}

export function makePresidentSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): PresidentSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    hand: [],
    passedThisTrick: false,
    finishOrder: null,
    title: null,
    prevTitle: null,
    chipDelta: 0,
    lastActionText: null,
  };
}

export function buildLiarsSnapshot(
  state: LiarsDiceState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): LiarsDiceSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const revealAll = state.phase === 'REVEAL' || state.phase === 'GAME_OVER';

  const publicSeats: (LiarsDicePublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inMatch: seat.inMatch,
      dice: isSelf || revealAll ? seat.dice : null,
      diceCount: seat.dice.length,
      eliminated: seat.eliminated,
      lastBidText: seat.lastBidText,
      isTurn: state.currentTurnIndex === idx,
    };
  });

  return {
    gameType: 'liars_dice',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    rules: state.rules ?? DEFAULT_LIARS_RULES,
    matchNumber: state.matchNumber,
    roundNumber: state.roundNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    pot: state.pot,
    totalDiceCount: getTotalDiceCount(state),
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    currentBid: state.currentBid,
    lastReveal: state.lastReveal,
    winnerSeatIndex: state.winnerSeatIndex,
    winnerPlayerId: state.winnerPlayerId,
    winnerName: state.winnerName,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function buildYachtSnapshot(
  state: YachtState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): YachtSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const winnerSet = new Set(state.winnerIds);

  const publicSeats: (YachtPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inMatch: seat.inMatch,
      scores: seat.scores,
      totals: seat.totals,
      lastScoredCategory: seat.lastScoredCategory,
      lastScoredPoints: seat.lastScoredPoints,
      isTurn: state.currentTurnIndex === idx,
      isWinner: winnerSet.has(seat.playerId),
    };
  });

  const previewScores: Partial<Record<YachtCategoryId, number>> = {};
  if (state.phase === 'PLAYING' && state.dice.length === 5) {
    for (const cat of YACHT_CATEGORIES) {
      previewScores[cat.id] = evaluateYachtCategory(state.dice, cat.id);
    }
  }

  return {
    gameType: 'yacht_dice',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    matchNumber: state.matchNumber,
    roundNumber: state.roundNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    pot: state.pot,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    dice: state.dice,
    held: state.held,
    rollsLeft: state.rollsLeft,
    rollsUsed: state.rollsUsed,
    previewScores,
    winnerIds: state.winnerIds,
    winnerNames: state.winnerNames,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function buildPresidentSnapshot(
  state: PresidentState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): PresidentSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);

  const publicSeats: (PresidentPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      hand: isSelf ? seat.hand : null,
      handCount: seat.hand.length,
      passedThisTrick: seat.passedThisTrick,
      finishOrder: seat.finishOrder,
      title: seat.title,
      prevTitle: seat.prevTitle,
      chipDelta: seat.chipDelta,
      lastActionText: seat.lastActionText,
      isTurn: state.currentTurnIndex === idx,
    };
  });

  return {
    gameType: 'president',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    revolution: state.revolution,
    currentTrick: state.currentTrick,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeLexioSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): LexioSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    hand: [],
    passedThisTrick: false,
    twosLeft: 0,
    chipDelta: 0,
    lastActionText: null,
  };
}

export function buildLexioSnapshot(
  state: LexioState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): LexioSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const revealAll = state.phase === 'ROUND_END';

  const publicSeats: (LexioPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      hand: isSelf || revealAll ? seat.hand : null,
      handCount: seat.hand.length,
      passedThisTrick: seat.passedThisTrick,
      twosLeft: seat.twosLeft,
      chipDelta: seat.chipDelta,
      lastActionText: seat.lastActionText,
      isTurn: state.currentTurnIndex === idx,
    };
  });

  return {
    gameType: 'lexio',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    maxNumberInDeck: state.maxNumberInDeck,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    currentTrick: state.currentTrick,
    playedTiles: state.playedTiles,
    currentTurnIndex: state.currentTurnIndex,
    mustPlayCloud3: state.mustPlayCloud3,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeBlackjackSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): BlackjackSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    betConfirmed: false,
    pendingBet: 0,
    hands: [],
    activeHandIndex: 0,
    netDelta: 0,
    lastActionText: null,
  };
}

export function buildBlackjackSnapshot(
  state: BlackjackState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): BlackjackSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  const isViewerTurn = state.phase === 'PLAYING' && viewerSeatIndex >= 0 && state.currentTurnIndex === viewerSeatIndex;

  const publicSeats: (BlackjackPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      betConfirmed: seat.betConfirmed,
      pendingBet: seat.pendingBet,
      hands: seat.hands,
      activeHandIndex: seat.activeHandIndex,
      netDelta: seat.netDelta,
      lastActionText: seat.lastActionText,
      isTurn: state.phase === 'PLAYING' && state.currentTurnIndex === idx,
    };
  });

  const dealerCards = state.dealerCards.map((c, idx) =>
    idx === 1 && !state.dealerHoleRevealed ? null : c
  );
  const visibleDealerCards = dealerCards.filter((c): c is NonNullable<typeof c> => Boolean(c));
  const dealerEval =
    visibleDealerCards.length > 0
      ? evaluateBlackjackHand(visibleDealerCards, state.dealerHoleRevealed)
      : null;

  return {
    gameType: 'blackjack',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    dealerCards,
    dealerEval,
    dealerHoleRevealed: state.dealerHoleRevealed,
    currentTurnIndex: state.currentTurnIndex,
    canHit: isViewerTurn,
    canStand: isViewerTurn,
    canDouble: isViewerTurn && Boolean(viewerSeat && canDoubleBlackjackHand(viewerSeat)),
    canSplit: isViewerTurn && Boolean(viewerSeat && canSplitBlackjackHand(viewerSeat)),
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeOneCardSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): OneCardSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    hand: [],
    calledOneCard: false,
    busted: false,
    chipDelta: 0,
    lastActionText: null,
  };
}

export function buildOneCardSnapshot(
  state: OneCardState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): OneCardSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  const revealAll = state.phase === 'ROUND_END';

  const publicSeats: (OneCardPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      hand: isSelf || revealAll ? seat.hand : null,
      handCount: seat.hand.length,
      calledOneCard: seat.calledOneCard,
      busted: seat.busted,
      chipDelta: seat.chipDelta,
      lastActionText: seat.lastActionText,
      isTurn: state.currentTurnIndex === idx,
    };
  });

  const playableCardIds =
    state.phase === 'PLAYING' && viewerSeat && viewerSeatIndex === state.currentTurnIndex
      ? viewerSeat.hand.filter((c) => canPlayOneCard(state, c)).map((c) => c.id)
      : [];

  return {
    gameType: 'onecard',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    deckCount: state.deck.length,
    topCard: state.topCard,
    declaredSuit: state.declaredSuit,
    direction: state.direction,
    attackPending: state.attackPending,
    attackTier: state.attackTier,
    playableCardIds,
    currentTurnIndex: state.currentTurnIndex,
    pendingSuitSeatIndex: state.pendingSuitSeatIndex,
    oneCardVulnerableSeatIndex: state.oneCardVulnerableSeatIndex,
    winnerSeatIndex: state.winnerSeatIndex,
    winnerName: state.winnerName,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeLiarSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): LiarSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    isLiar: false,
    checkedWord: false,
    hintText: null,
    votedTargetIndex: null,
    votesReceived: 0,
    chipDelta: 0,
  };
}

export function buildLiarSnapshot(
  state: LiarGameState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): LiarGameSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  const revealAll = state.phase === 'ROUND_END' || state.phase === 'LIAR_GUESS';

  const revealVotes = state.phase !== 'VOTING';

  const publicSeats: (LiarPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      isLiar: revealAll || isSelf ? seat.isLiar : null,
      checkedWord: seat.checkedWord,
      hintText: seat.hintText,
      votedTargetIndex: revealVotes || isSelf ? seat.votedTargetIndex : null,
      votesReceived: revealVotes ? seat.votesReceived : 0,
      chipDelta: seat.chipDelta,
      isTurn: state.currentTurnIndex === idx,
    };
  });

  const youAreLiar = Boolean(viewerSeat?.isLiar);
  return {
    gameType: 'liar_game',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    pot: state.pot,
    categoryNameKo: state.categoryNameKo,
    yourSecretWord: viewerSeat && viewerSeat.inRound && !youAreLiar ? state.secretWord : null,
    revealedSecretWord: state.phase === 'ROUND_END' ? state.secretWord : null,
    youAreLiar,
    candidateWords:
      state.phase === 'LIAR_GUESS' || state.phase === 'ROUND_END' ? state.candidateWords : [],
    liarSeatIndex: revealAll ? state.liarSeatIndex : null,
    liarGuessWord: state.liarGuessWord,
    accusedSeatIndex: state.accusedSeatIndex,
    liarWon: state.liarWon,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeMarbleSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): MarbleSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inMatch: false,
    position: 0,
    islandTurnsLeft: 0,
    escapeCards: 0,
    consecutiveDoubles: 0,
    bankrupt: false,
    lastActionText: null,
  };
}

export function buildMarbleSnapshot(
  state: MarbleState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): MarbleSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const publicSeats: (MarblePublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    return {
      ...seat,
      netWorth: getSeatNetWorth(state, seat),
      isTurn: state.currentTurnIndex === idx,
    };
  });

  return {
    gameType: 'bluemarble',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    matchNumber: state.matchNumber,
    roundNumber: state.roundNumber,
    maxRounds: state.maxRounds,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    board: state.board,
    dice: state.dice,
    extraTurnPending: state.extraTurnPending,
    olympicTileIndex: state.olympicTileIndex,
    welfarePot: state.welfarePot,
    activeGoldenKey: state.activeGoldenKey,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    winnerSeatIndex: state.winnerSeatIndex,
    winnerName: state.winnerName,
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeSkullKingSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): SkullKingSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    hand: [],
    bid: null,
    tricksWon: 0,
    bonusPoints: 0,
    totalScore: 0,
    lastRoundDelta: 0,
    lastActionText: null,
  };
}

export function buildSkullKingSnapshot(
  state: SkullKingState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): SkullKingSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  const hideBids = state.phase === 'BIDDING';

  const publicSeats: (SkullKingPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      hand: isSelf ? seat.hand : null,
      handCount: seat.hand.length,
      bidSubmitted: seat.bid !== null,
      bid: hideBids && !isSelf ? null : seat.bid,
      tricksWon: seat.tricksWon,
      bonusPoints: seat.bonusPoints,
      totalScore: seat.totalScore,
      lastRoundDelta: seat.lastRoundDelta,
      lastActionText: seat.lastActionText,
      isTurn: state.phase === 'PLAYING' && state.currentTurnIndex === idx,
      isLead: state.phase === 'PLAYING' && state.leadSeatIndex === idx,
    };
  });

  const playableCardIds =
    state.phase === 'PLAYING' && viewerSeat && viewerSeat.inRound && viewerSeatIndex === state.currentTurnIndex
      ? getLegalSkullKingCards(viewerSeat.hand, state.currentTrick).map((c) => c.id)
      : [];

  return {
    gameType: 'skull_king',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    rules: state.rules ?? DEFAULT_SKULL_KING_RULES,
    matchNumber: state.matchNumber,
    roundNumber: state.roundNumber,
    maxRounds: state.maxRounds,
    trickNumber: state.trickNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    pot: state.pot,
    roundStartIndex: state.roundStartIndex,
    leadSeatIndex: state.leadSeatIndex,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    currentTrick: state.currentTrick,
    leadSuit: state.leadSuit,
    playableCardIds,
    lastTrick: state.lastTrick,
    roundSummaries: state.roundSummaries,
    winnerIds: state.winnerIds,
    winnerNames: state.winnerNames,
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeCatchMindSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): CatchMindSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inRound: false,
    totalScore: 0,
    roundScoreDelta: 0,
    guessedThisRound: false,
    lastActionText: null,
  };
}

export function buildCatchMindSnapshot(
  state: CatchMindState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): CatchMindSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const isDrawer = viewerSeatIndex >= 0 && viewerSeatIndex === state.drawerSeatIndex;
  const revealWord =
    isDrawer || state.phase === 'ROUND_END' || state.phase === 'GAME_OVER' || state.phase === 'WAITING';

  const publicSeats: (CatchMindPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inRound: seat.inRound,
      totalScore: seat.totalScore,
      roundScoreDelta: seat.roundScoreDelta,
      guessedThisRound: seat.guessedThisRound,
      lastActionText: seat.lastActionText,
      isDrawer:
        (state.phase === 'WORD_SELECT' || state.phase === 'DRAWING') && state.drawerSeatIndex === idx,
    };
  });

  const trimmedWord = state.currentWord.trim();
  const wordLength = Array.from(trimmedWord).length;
  const hintMask =
    state.phase === 'DRAWING' && trimmedWord ? buildCatchMindHintMask(trimmedWord, state.hintLevel) : '';

  return {
    gameType: 'catch_mind',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    rules: state.rules ?? DEFAULT_CATCH_MIND_RULES,
    matchNumber: state.matchNumber,
    roundNumber: state.roundNumber,
    maxRounds: state.maxRounds,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    pot: state.pot,
    drawerSeatIndex: state.drawerSeatIndex,
    wordChoices: state.phase === 'WORD_SELECT' && isDrawer ? state.wordChoices : null,
    currentWord: revealWord && trimmedWord ? state.currentWord : null,
    currentCategory: state.currentCategory,
    wordLength,
    hintLevel: state.hintLevel,
    hintMask,
    strokes: state.strokes,
    strokeSeq: state.strokeSeq,
    roundWinners: state.roundWinners,
    drawerRoundPoints: state.drawerRoundPoints,
    wrongGuesses: state.wrongGuesses.slice(-15),
    lastRoundSummary: state.lastRoundSummary,
    winnerIds: state.winnerIds,
    winnerNames: state.winnerNames,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}

export function makeIndianPokerSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean
): IndianPokerSeat {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    connected: true,
    inHand: false,
    folded: false,
    allIn: false,
    card: null,
    currentBet: 0,
    totalBetThisHand: 0,
    penaltyPaid: 0,
    actedThisRound: false,
    lastActionEpoch: -1,
    lastActionText: null,
    lastWonAmount: 0,
  };
}

export function buildIndianPokerSnapshot(
  state: IndianPokerState,
  viewerPlayerId: string,
  chatMessages: ChatMessage[]
): IndianPokerSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const isSpectator = viewerSeatIndex === -1;
  const revealAll = state.phase === 'SHOWDOWN' || isSpectator;

  const publicSeats: (IndianPokerPublicSeat | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    // Key Indian Poker privacy rule:
    // - Spectators and SHOWDOWN see every card
    // - Seated players during BETTING see every opponent's card, NEVER their own card
    const visibleCard = revealAll ? seat.card : isSelf ? null : seat.card;
    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      inHand: seat.inHand,
      folded: seat.folded,
      allIn: seat.allIn,
      card: visibleCard,
      currentBet: seat.currentBet,
      totalBetThisHand: seat.totalBetThisHand,
      penaltyPaid: seat.penaltyPaid,
      lastActionText: seat.lastActionText,
      lastWonAmount: seat.lastWonAmount,
      isDealer: state.dealerIndex === idx,
      isTurn: state.phase === 'BETTING' && state.currentTurnIndex === idx,
    };
  });

  const validActions =
    viewerSeatIndex >= 0
      ? getIndianPokerValidActions(state, viewerSeatIndex)
      : {
          canCheck: false,
          canCall: false,
          callAmount: 0,
          canBet: false,
          minBet: 0,
          canRaise: false,
          minRaiseTo: 0,
          maxBetTo: 0,
          canAllIn: false,
          canFold: false,
        };

  return {
    gameType: 'indian_poker',
    roomId: state.roomId,
    hostId: state.hostId,
    roomName: state.roomName,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    maxSeats: state.maxSeats,
    ante: state.ante,
    startingChips: state.startingChips,
    turnTimeoutSec: state.turnTimeoutSec,
    handNumber: state.handNumber,
    phase: state.phase,
    paused: state.paused,
    seats: publicSeats,
    dealerIndex: state.dealerIndex,
    currentTurnIndex: state.currentTurnIndex,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    currentBet: state.currentBet,
    totalPot: getIndianPokerTotalPot(state),
    penaltyPot: state.penaltyPot,
    pots: state.pots,
    potResults: state.potResults,
    winnerIds: state.winnerIds,
    winnerNames: state.winnerNames,
    wonByFold: state.wonByFold,
    validActions,
    lastEventBanner: state.lastEventBanner,
    lastSoundEvent: state.lastSoundEvent,
    handLogs: state.handLogs.slice(-30),
    chatMessages: chatMessages.slice(-40),
  };
}
