import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyBlackjackAction,
  chooseBlackjackBotAction,
  confirmBlackjackBet,
  createBlackjackState,
  forceConfirmAllPendingBets,
  forfeitBlackjackSeat,
  startBlackjackRound,
} from './src/games/blackjack.ts';
import type { BlackjackState } from './src/games/blackjack.ts';
import {
  applyMarbleBuyOrBuild,
  applyMarbleWorldTravel,
  chooseMarbleBotAction,
  createMarbleState,
  forfeitMarbleSeat,
  resolveMarbleGoldenKey,
  rollMarbleDice,
  startMarbleMatch,
} from './src/games/bluemarble.ts';
import type { MarbleState } from './src/games/bluemarble.ts';
import {
  decideGostopBotMove,
  evaluateGostopScore,
  forfeitGostopSeat,
  playGostopCard,
  chooseGostopFloorCard,
  startGostopHand,
  submitGostopDecision,
} from './src/games/gostop.ts';
import type { GostopState } from './src/games/gostop.ts';
import {
  castLiarVote,
  chooseLiarBotGuess,
  chooseLiarBotVote,
  confirmLiarWordCheck,
  createLiarGameState,
  forceResolveVoting,
  forfeitLiarSeat,
  generateLiarBotHint,
  beginHintingPhase,
  startLiarGameRound,
  submitLiarFinalGuess,
  submitLiarHint,
} from './src/games/liarGame.ts';
import type { LiarGameState } from './src/games/liarGame.ts';
import {
  callLiarsChallenge,
  decideLiarsBotMove,
  forfeitLiarsSeat,
  placeLiarsBid,
  startLiarsMatch,
  startNextLiarsRound,
} from './src/games/liarsDice.ts';
import type { LiarsDiceState } from './src/games/liarsDice.ts';
import {
  decideLexioBotMove,
  forfeitLexioSeat,
  passLexioTurn,
  playLexioTiles,
  startLexioRound,
} from './src/games/lexio.ts';
import type { LexioState } from './src/games/lexio.ts';
import {
  callOneCardShout,
  chooseOneCardBotAction,
  createOneCardState,
  drawOneCardAction,
  forfeitOneCardSeat,
  pickOneCardSuit,
  playOneCardCard,
  startOneCardRound,
} from './src/games/onecard.ts';
import type { OneCardState } from './src/games/onecard.ts';
import {
  decidePresidentBotMove,
  forfeitPresidentSeat,
  passPresidentTurn,
  playPresidentCards,
  startPresidentRound,
} from './src/games/president.ts';
import type { PresidentState } from './src/games/president.ts';
import { getGameMeta } from './src/games/registry.ts';
import type { GameType } from './src/games/registry.ts';
import {
  applySeotdaAction,
  decideSeotdaBotAction,
  forfeitSeotdaSeat,
  pickBestSeotdaPairFrom3,
  startSeotdaHand,
  submitSeotdaPick2,
} from './src/games/seotda.ts';
import type { SeotdaState, SeotdaVariant } from './src/games/seotda.ts';
import {
  buildBlackjackSnapshot,
  buildGostopSnapshot,
  buildLexioSnapshot,
  buildLiarSnapshot,
  buildLiarsSnapshot,
  buildMarbleSnapshot,
  buildOneCardSnapshot,
  buildPresidentSnapshot,
  buildSeotdaSnapshot,
  buildSevenSnapshot,
  buildYachtSnapshot,
  makeBlackjackSeat,
  makeGostopSeat,
  makeLexioSeat,
  makeLiarSeat,
  makeLiarsSeat,
  makeMarbleSeat,
  makeOneCardSeat,
  makePresidentSeat,
  makeSeotdaSeat,
  makeSevenSeat,
  makeYachtSeat,
} from './src/games/serverAdapters.ts';
import {
  advanceSevenStreet,
  applySevenPokerAction,
  autoPickSevenChoice,
  decideSevenBotAction,
  forfeitSevenPokerSeat,
  startSevenPokerHand,
  submitSevenPokerChoice,
} from './src/games/sevenPoker.ts';
import type { SevenPokerState } from './src/games/sevenPoker.ts';
import type { AnyGameSnapshot, CreateRoomPayload } from './src/games/snapshotTypes.ts';
import {
  decideYachtBotAction,
  forfeitYachtSeat,
  rollYachtDice,
  selectYachtCategory,
  startYachtMatch,
  toggleYachtHold,
  YACHT_CATEGORIES,
} from './src/games/yachtDice.ts';
import type { YachtCategoryId, YachtState } from './src/games/yachtDice.ts';
import {
  advanceStreet,
  applyPlayerAction,
  decideBotAction,
  forfeitSeatInActiveHand,
  getPlayableIndices,
  getValidActions,
  pushHandLog,
  refreshTurnDeadline,
  startNewHand,
} from './src/poker/engine.ts';
import { evaluateBestHand, evaluateLiveHint } from './src/poker/evaluator.ts';
import type {
  ActionKind,
  BotPersona,
  ChatMessage,
  InternalGameState,
  PublicSeatView,
  RoomSettings,
  SeatData,
  SeatReaction,
} from './src/poker/types.ts';

interface ClientConn {
  ws: WebSocket;
  playerId: string;
  playerName: string;
  roomId: string | null;
}

type GameRoomState =
  | { gameType: 'holdem'; state: InternalGameState }
  | { gameType: 'blackjack'; state: BlackjackState }
  | { gameType: 'onecard'; state: OneCardState }
  | { gameType: 'seven_poker'; state: SevenPokerState }
  | { gameType: 'seotda_2' | 'seotda_3'; state: SeotdaState }
  | { gameType: 'gostop'; state: GostopState; turnDeadline: number | null }
  | { gameType: 'liars_dice'; state: LiarsDiceState }
  | { gameType: 'yacht_dice'; state: YachtState }
  | { gameType: 'president'; state: PresidentState }
  | { gameType: 'lexio'; state: LexioState }
  | { gameType: 'liar_game'; state: LiarGameState }
  | { gameType: 'bluemarble'; state: MarbleState };

interface RoomInstance {
  roomId: string;
  game: GameRoomState;
  clients: Map<string, ClientConn>;
  chatMessages: ChatMessage[];
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  runoutTimer: ReturnType<typeof setTimeout> | null;
  nextHandTimer: ReturnType<typeof setTimeout> | null;
  lastActivityAt: number;
}

const BOT_ROSTER: { name: string; persona: BotPersona }[] = [
  { name: '민준 (AI)', persona: 'SHARK' },
  { name: '서연 (AI)', persona: 'BALANCED' },
  { name: '도윤 (AI)', persona: 'TIGHT' },
  { name: '지우 (AI)', persona: 'CALLING' },
  { name: '하준 (AI)', persona: 'SHARK' },
  { name: '수빈 (AI)', persona: 'BALANCED' },
  { name: '현우 (AI)', persona: 'TIGHT' },
  { name: '예은 (AI)', persona: 'CALLING' },
];

const rooms = new Map<string, RoomInstance>();
const connections = new Set<ClientConn>();

function parseGameType(raw: unknown): GameType {
  const val = String(raw || 'holdem');
  if (
    val === 'blackjack' ||
    val === 'onecard' ||
    val === 'seven_poker' ||
    val === 'seotda_2' ||
    val === 'seotda_3' ||
    val === 'gostop' ||
    val === 'liars_dice' ||
    val === 'yacht_dice' ||
    val === 'president' ||
    val === 'lexio' ||
    val === 'liar_game' ||
    val === 'bluemarble'
  ) {
    return val;
  }
  return 'holdem';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function sanitizeHoldemSettings(raw?: Partial<RoomSettings>): RoomSettings {
  const maxSeats = raw?.maxSeats === 9 ? 9 : 6;
  const smallBlind = Math.max(1, Math.min(100000, Math.round(Number(raw?.smallBlind) || 50)));
  const bigBlind = Math.max(smallBlind, Math.min(200000, Math.round(Number(raw?.bigBlind) || smallBlind * 2)));
  const startingChips = Math.max(Math.max(100, bigBlind * 5), Math.min(10000000, Math.round(Number(raw?.startingChips) || 10000)));
  const turnTimeoutSec =
    raw?.turnTimeoutSec === 0 ? 0 : Math.max(10, Math.min(60, Math.round(Number(raw?.turnTimeoutSec) || 25)));
  const roomName = (raw?.roomName ?? '로열 라스베가스 홀덤').toString().trim().slice(0, 28) || '로열 라스베가스 홀덤';
  const autoBlindUp = Boolean(raw?.autoBlindUp);
  return { roomName, maxSeats, smallBlind, bigBlind, startingChips, turnTimeoutSec, autoBlindUp };
}

function makeHoldemSeat(
  seatIndex: number,
  playerId: string,
  name: string,
  chips: number,
  isBot: boolean,
  botPersona?: BotPersona
): SeatData {
  return {
    seatIndex,
    playerId,
    name,
    chips,
    isBot,
    botPersona,
    connected: true,
    sittingOut: false,
    holeCards: [],
    folded: false,
    allIn: false,
    betThisRound: 0,
    totalBetThisHand: 0,
    needsToAct: false,
    actedEpoch: 0,
    lastAction: null,
    lastActionAmount: 0,
    revealedAtEnd: false,
  };
}

function createRoomInstance(
  gameType: GameType,
  hostId: string,
  rawSettings?: CreateRoomPayload['settings']
): RoomInstance {
  const roomId = generateRoomCode();
  const meta = getGameMeta(gameType);
  const roomName = (rawSettings?.roomName ?? `${meta.titleKo} VIP 테이블`).toString().trim().slice(0, 28) || `${meta.titleKo} VIP 테이블`;
  const startingChips = Math.max(100, Math.min(10000000, Math.round(Number(rawSettings?.startingChips) || meta.defaultStartingChips)));
  const turnTimeoutSec =
    rawSettings?.turnTimeoutSec === 0
      ? 0
      : Math.max(10, Math.min(60, Math.round(Number(rawSettings?.turnTimeoutSec) || 25)));

  let game: GameRoomState;

  if (gameType === 'holdem') {
    const settings = sanitizeHoldemSettings(rawSettings as Partial<RoomSettings>);
    game = {
      gameType: 'holdem',
      state: {
        roomId,
        hostId,
        settings,
        handNumber: 0,
        street: 'WAITING',
        paused: false,
        deck: [],
        communityCards: [],
        seats: Array.from({ length: settings.maxSeats }, () => null),
        dealerIndex: -1,
        sbIndex: -1,
        bbIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        currentBet: 0,
        minRaiseIncrement: settings.bigBlind,
        fullRaiseEpoch: 0,
        pots: [],
        winners: [],
        wonByFold: false,
        handLogs: [],
      },
    };
  } else if (gameType === 'seven_poker') {
    const maxSeats = Math.max(2, Math.min(5, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'seven_poker',
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        handNumber: 0,
        phase: 'WAITING',
        paused: false,
        deck: [],
        seats: Array.from({ length: maxSeats }, () => null),
        bossIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        currentBet: 0,
        minRaiseIncrement: ante,
        fullRaiseEpoch: 0,
        pots: [],
        winners: [],
        wonByFold: false,
        actionSeq: 0,
        lastActionEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'seotda_2' || gameType === 'seotda_3') {
    const maxCap = gameType === 'seotda_3' ? 5 : 6;
    const maxSeats = Math.max(2, Math.min(maxCap, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType,
      state: {
        variant: gameType as SeotdaVariant,
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        handNumber: 0,
        phase: 'WAITING',
        paused: false,
        deck: [],
        seats: Array.from({ length: maxSeats }, () => null),
        dealerIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        currentBet: 0,
        minRaiseIncrement: ante,
        fullRaiseEpoch: 0,
        pots: [],
        winners: [],
        wonByFold: false,
        isRematch: false,
        rematchReasonKo: null,
        actionSeq: 0,
        lastActionEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'gostop') {
    const maxSeats: 2 | 3 = rawSettings?.maxSeats === 2 ? 2 : 3;
    const pointValue = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.pointValue) || 100)));
    game = {
      gameType: 'gostop',
      turnDeadline: null,
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        pointValue,
        startingChips,
        handNumber: 0,
        phase: 'WAITING',
        paused: false,
        deck: [],
        floor: [],
        seats: Array.from({ length: maxSeats }, () => null),
        turnSeatIndex: -1,
        pending: null,
        lastEventBanner: null,
        roundResult: null,
        actionSeq: 0,
        lastSoundEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'liars_dice') {
    const maxSeats = Math.max(2, Math.min(6, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'liars_dice',
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        matchNumber: 0,
        roundNumber: 0,
        phase: 'WAITING',
        paused: false,
        seats: Array.from({ length: maxSeats }, () => null),
        pot: 0,
        starterIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        currentBid: null,
        lastReveal: null,
        winnerSeatIndex: null,
        winnerPlayerId: null,
        winnerName: null,
        actionSeq: 0,
        lastSoundEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'yacht_dice') {
    const maxSeats = Math.max(2, Math.min(5, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'yacht_dice',
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        matchNumber: 0,
        roundNumber: 0,
        phase: 'WAITING',
        paused: false,
        seats: Array.from({ length: maxSeats }, () => null),
        pot: 0,
        currentTurnIndex: -1,
        turnDeadline: null,
        dice: [1, 2, 3, 4, 5],
        held: [false, false, false, false, false],
        rollsLeft: 0,
        rollsUsed: 0,
        winnerIds: [],
        winnerNames: [],
        actionSeq: 0,
        lastSoundEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'president') {
    const maxSeats = Math.max(2, Math.min(6, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 200)));
    game = {
      gameType: 'president',
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        handNumber: 0,
        phase: 'WAITING',
        paused: false,
        seats: Array.from({ length: maxSeats }, () => null),
        revolution: false,
        currentTrick: null,
        lastPlayedSeatIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        finishCount: 0,
        lastEventBanner: null,
        actionSeq: 0,
        lastSoundEvent: null,
        handLogs: [],
      },
    };
  } else if (gameType === 'blackjack') {
    const maxSeats = Math.max(2, Math.min(5, Math.round(Number(rawSettings?.maxSeats) || 4)));
    const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 200)));
    game = {
      gameType: 'blackjack',
      state: createBlackjackState({
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        seats: Array.from({ length: maxSeats }, () => null),
      }),
    };
  } else if (gameType === 'onecard') {
    const maxSeats = Math.max(2, Math.min(6, Math.round(Number(rawSettings?.maxSeats) || 4)));
    const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'onecard',
      state: createOneCardState({
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        seats: Array.from({ length: maxSeats }, () => null),
      }),
    };
  } else if (gameType === 'liar_game') {
    const maxSeats = Math.max(3, Math.min(8, Math.round(Number(rawSettings?.maxSeats) || 5)));
    const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 200)));
    game = {
      gameType: 'liar_game',
      state: createLiarGameState({
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        seats: Array.from({ length: maxSeats }, () => null),
      }),
    };
  } else if (gameType === 'bluemarble') {
    const maxSeats = Math.max(2, Math.min(4, Math.round(Number(rawSettings?.maxSeats) || 4)));
    const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'bluemarble',
      state: createMarbleState({
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        seats: Array.from({ length: maxSeats }, () => null),
      }),
    };
  } else {
    const maxSeats = Math.max(2, Math.min(5, Math.round(Number(rawSettings?.maxSeats) || 4)));
    const ante = Math.max(1, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
    game = {
      gameType: 'lexio',
      state: {
        roomId,
        hostId,
        roomName,
        maxSeats,
        ante,
        startingChips,
        turnTimeoutSec,
        handNumber: 0,
        phase: 'WAITING',
        paused: false,
        seats: Array.from({ length: maxSeats }, () => null),
        maxNumberInDeck: maxSeats >= 5 ? 15 : maxSeats === 4 ? 13 : 9,
        currentTrick: null,
        playedTiles: [],
        lastPlayedSeatIndex: -1,
        mustPlayCloud3: false,
        lastWinnerSeatIndex: -1,
        currentTurnIndex: -1,
        turnDeadline: null,
        lastEventBanner: null,
        actionSeq: 0,
        lastSoundEvent: null,
        handLogs: [],
      },
    };
  }

  const room: RoomInstance = {
    roomId,
    game,
    clients: new Map(),
    chatMessages: [],
    turnTimer: null,
    botTimer: null,
    runoutTimer: null,
    nextHandTimer: null,
    lastActivityAt: Date.now(),
  };

  rooms.set(roomId, room);
  return room;
}

function clearRoomTimers(room: RoomInstance): void {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.runoutTimer) {
    clearTimeout(room.runoutTimer);
    room.runoutTimer = null;
  }
  if (room.nextHandTimer) {
    clearTimeout(room.nextHandTimer);
    room.nextHandTimer = null;
  }
}

function getRoomSeats(room: RoomInstance) {
  return room.game.state.seats;
}

function isRoomWaitingOrEnd(room: RoomInstance): boolean {
  const g = room.game;
  if (g.gameType === 'holdem') return g.state.street === 'WAITING' || g.state.street === 'SHOWDOWN';
  if (g.gameType === 'seven_poker') return g.state.phase === 'WAITING' || g.state.phase === 'SHOWDOWN';
  if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    return g.state.phase === 'WAITING' || (g.state.phase === 'SHOWDOWN' && !g.state.isRematch);
  }
  if (g.gameType === 'liars_dice' || g.gameType === 'yacht_dice' || g.gameType === 'bluemarble') {
    return g.state.phase === 'WAITING' || g.state.phase === 'GAME_OVER';
  }
  return g.state.phase === 'WAITING' || g.state.phase === 'ROUND_END';
}

function addPlayerSeatToRoom(
  room: RoomInstance,
  playerId: string,
  name: string,
  isBot: boolean,
  botPersona?: BotPersona,
  preferredSeat?: number
): boolean {
  const seats = getRoomSeats(room);
  let targetIdx = -1;
  if (typeof preferredSeat === 'number' && preferredSeat >= 0 && preferredSeat < seats.length && seats[preferredSeat] === null) {
    targetIdx = preferredSeat;
  } else {
    targetIdx = seats.findIndex((s) => s === null);
  }
  if (targetIdx === -1) return false;

  const inActiveHand = !isRoomWaitingOrEnd(room);
  const g = room.game;

  if (g.gameType === 'holdem') {
    const seat = makeHoldemSeat(targetIdx, playerId, name, g.state.settings.startingChips, isBot, botPersona);
    if (inActiveHand) seat.folded = true;
    g.state.seats[targetIdx] = seat;
  } else if (g.gameType === 'blackjack') {
    g.state.seats[targetIdx] = makeBlackjackSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'onecard') {
    g.state.seats[targetIdx] = makeOneCardSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'seven_poker') {
    g.state.seats[targetIdx] = makeSevenSeat(targetIdx, playerId, name, g.state.startingChips, isBot, inActiveHand);
  } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    g.state.seats[targetIdx] = makeSeotdaSeat(targetIdx, playerId, name, g.state.startingChips, isBot, inActiveHand);
  } else if (g.gameType === 'gostop') {
    g.state.seats[targetIdx] = makeGostopSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'liars_dice') {
    g.state.seats[targetIdx] = makeLiarsSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'yacht_dice') {
    g.state.seats[targetIdx] = makeYachtSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'president') {
    g.state.seats[targetIdx] = makePresidentSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'liar_game') {
    g.state.seats[targetIdx] = makeLiarSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else if (g.gameType === 'bluemarble') {
    g.state.seats[targetIdx] = makeMarbleSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  } else {
    g.state.seats[targetIdx] = makeLexioSeat(targetIdx, playerId, name, g.state.startingChips, isBot);
  }
  return true;
}

function addBotToRoom(room: RoomInstance, preferredSeat?: number): boolean {
  const seats = getRoomSeats(room);
  const usedNames = new Set(seats.filter(Boolean).map((s) => s!.name));
  const candidate = BOT_ROSTER.find((b) => !usedNames.has(b.name)) ?? {
    name: `게스트 ${(Math.random() * 90 + 10).toFixed(0)} (AI)`,
    persona: 'BALANCED' as BotPersona,
  };
  const botId = `bot-${crypto.randomBytes(4).toString('hex')}`;
  const ok = addPlayerSeatToRoom(room, botId, candidate.name, true, candidate.persona, preferredSeat);
  if (ok) {
    room.game.state.handLogs.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: `${candidate.name} 착석`,
      kind: 'info',
      timestamp: Date.now(),
    });
  }
  return ok;
}

function buildHoldemSnapshot(room: RoomInstance, state: InternalGameState, viewerPlayerId: string): AnyGameSnapshot {
  const viewerSeatIndex = state.seats.findIndex((s) => s?.playerId === viewerPlayerId);
  const winnerIds = new Set(state.winners.flatMap((w) => w.winnerIds));
  const isShowdownReveal = state.street === 'SHOWDOWN' && !state.wonByFold;

  const publicSeats: (PublicSeatView | null)[] = state.seats.map((seat, idx) => {
    if (!seat) return null;
    const isSelf = seat.playerId === viewerPlayerId;
    const showCards =
      seat.holeCards.length > 0 && (isSelf || seat.revealedAtEnd || (isShowdownReveal && !seat.folded));

    let evaluated = null;
    if (showCards && seat.holeCards.length === 2 && state.communityCards.length >= 3) {
      try {
        evaluated = evaluateBestHand([...seat.holeCards, ...state.communityCards]);
      } catch {
        evaluated = null;
      }
    }

    return {
      seatIndex: idx,
      playerId: seat.playerId,
      name: seat.name,
      chips: seat.chips,
      isBot: seat.isBot,
      connected: seat.connected,
      sittingOut: seat.sittingOut,
      holeCards: showCards ? seat.holeCards : null,
      cardCount: seat.holeCards.length,
      folded: seat.folded,
      allIn: seat.allIn,
      betThisRound: seat.betThisRound,
      totalBetThisHand: seat.totalBetThisHand,
      lastAction: seat.lastAction,
      lastActionAmount: seat.lastActionAmount,
      isTurn: state.currentTurnIndex === idx,
      isDealer: state.dealerIndex === idx,
      isSB: state.sbIndex === idx,
      isBB: state.bbIndex === idx,
      isWinner: winnerIds.has(seat.playerId),
      revealedAtEnd: seat.revealedAtEnd,
      evaluatedHand: evaluated,
    };
  });

  const viewerSeat = viewerSeatIndex >= 0 ? state.seats[viewerSeatIndex] : null;
  const validActions = viewerSeatIndex >= 0 && !state.paused ? getValidActions(state, viewerSeatIndex) : null;
  const yourHandHint =
    viewerSeat && !viewerSeat.folded && viewerSeat.holeCards.length === 2
      ? evaluateLiveHint(viewerSeat.holeCards, state.communityCards)
      : null;

  return {
    gameType: 'holdem',
    roomId: state.roomId,
    hostId: state.hostId,
    youPlayerId: viewerPlayerId,
    youSeatIndex: viewerSeatIndex,
    settings: state.settings,
    handNumber: state.handNumber,
    street: state.street,
    paused: state.paused,
    communityCards: state.communityCards,
    seats: publicSeats,
    totalPot: state.pots.reduce((acc, p) => acc + p.amount, 0),
    pots: state.pots,
    currentBet: state.currentBet,
    turnDeadline: state.turnDeadline,
    serverNow: Date.now(),
    validActions,
    yourHandHint,
    winners: state.winners,
    wonByFold: state.wonByFold,
    handLogs: state.handLogs.slice(-30),
    chatMessages: room.chatMessages.slice(-40),
  };
}

function buildSnapshotForPlayer(room: RoomInstance, viewerPlayerId: string): AnyGameSnapshot {
  const g = room.game;
  if (g.gameType === 'holdem') return buildHoldemSnapshot(room, g.state, viewerPlayerId);
  if (g.gameType === 'blackjack') return buildBlackjackSnapshot(g.state, viewerPlayerId, room.chatMessages);
  if (g.gameType === 'onecard') return buildOneCardSnapshot(g.state, viewerPlayerId, room.chatMessages);
  if (g.gameType === 'seven_poker') return buildSevenSnapshot(g.state, viewerPlayerId, room.chatMessages);
  if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    return buildSeotdaSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'gostop') {
    return buildGostopSnapshot(g.state, viewerPlayerId, room.chatMessages, g.turnDeadline);
  }
  if (g.gameType === 'liars_dice') {
    return buildLiarsSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'yacht_dice') {
    return buildYachtSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'president') {
    return buildPresidentSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'lexio') {
    return buildLexioSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'liar_game') {
    return buildLiarSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  if (g.gameType === 'bluemarble') {
    return buildMarbleSnapshot(g.state, viewerPlayerId, room.chatMessages);
  }
  throw new Error('Unknown game type');
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastState(room: RoomInstance): void {
  room.lastActivityAt = Date.now();
  for (const client of room.clients.values()) {
    const snapshot = buildSnapshotForPlayer(room, client.playerId);
    sendJson(client.ws, { type: 'state', snapshot });
  }
}

function broadcastReaction(room: RoomInstance, reaction: SeatReaction): void {
  for (const client of room.clients.values()) {
    sendJson(client.ws, { type: 'reaction', reaction });
  }
}

function pushChat(room: RoomInstance, playerId: string, playerName: string, text: string, isSystem = false): void {
  room.chatMessages.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerId,
    playerName,
    text,
    timestamp: Date.now(),
    isSystem,
  });
  if (room.chatMessages.length > 60) {
    room.chatMessages.splice(0, room.chatMessages.length - 60);
  }
}

function countPlayableWithChips(room: RoomInstance): number {
  const g = room.game;
  if (g.gameType === 'holdem') return getPlayableIndices(g.state.seats).length;
  return g.state.seats.filter((s) => Boolean(s && s.chips > 0)).length;
}

function hasBotRebuyNeeded(room: RoomInstance): boolean {
  return room.game.state.seats.some((s) => Boolean(s && s.isBot && s.chips <= 0));
}

function startNextHandWithBotRebuy(room: RoomInstance, carryOverRematch = false): void {
  clearRoomTimers(room);
  const g = room.game;
  const startingChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;

  if (!carryOverRematch) {
    for (const seat of g.state.seats) {
      if (seat && seat.isBot && seat.chips <= 0) {
        seat.chips = startingChips;
      }
    }
  }

  const rand = (max: number) => crypto.randomInt(max);
  if (g.gameType === 'holdem') {
    if (!startNewHand(g.state, rand)) g.state.street = 'WAITING';
  } else if (g.gameType === 'blackjack') {
    if (!startBlackjackRound(g.state).started) g.state.phase = 'WAITING';
  } else if (g.gameType === 'onecard') {
    if (!startOneCardRound(g.state).started) g.state.phase = 'WAITING';
  } else if (g.gameType === 'seven_poker') {
    if (!startSevenPokerHand(g.state, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    if (!startSeotdaHand(g.state, carryOverRematch, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'gostop') {
    if (!startGostopHand(g.state, rand)) g.state.phase = 'WAITING';
    g.turnDeadline = null;
  } else if (g.gameType === 'liars_dice') {
    if (!startLiarsMatch(g.state, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'yacht_dice') {
    if (!startYachtMatch(g.state, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'president') {
    if (!startPresidentRound(g.state, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'lexio') {
    if (!startLexioRound(g.state, rand)) g.state.phase = 'WAITING';
  } else if (g.gameType === 'liar_game') {
    if (!startLiarGameRound(g.state).started) g.state.phase = 'WAITING';
  } else if (g.gameType === 'bluemarble') {
    if (!startMarbleMatch(g.state).started) g.state.phase = 'WAITING';
  }

  broadcastState(room);
  scheduleNextStep(room);
}

const ROUND_END_AUTO_NEXT_MS = 15000;

function scheduleNextStep(room: RoomInstance): void {
  clearRoomTimers(room);
  const g = room.game;
  if (g.state.paused) return;

  // 1. HOLDEM
  if (g.gameType === 'holdem') {
    const { state } = g;
    if (state.street === 'SHOWDOWN') {
      if (getPlayableIndices(state.seats).length >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.street === 'WAITING') return;
    if (state.currentTurnIndex === -1) {
      room.runoutTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused) return;
        advanceStreet(state);
        broadcastState(room);
        scheduleNextStep(room);
      }, 950);
      return;
    }
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const dec = decideBotAction(state, activeSeat.seatIndex);
        applyPlayerAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
        broadcastState(room);
        scheduleNextStep(room);
      }, 600 + crypto.randomInt(480));
      return;
    }
    if (state.settings.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const valid = getValidActions(state, activeSeat.seatIndex);
        if (!valid) return;
        applyPlayerAction(state, activeSeat.seatIndex, valid.canCheck ? 'CHECK' : 'FOLD');
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 2. SEVEN POKER
  if (g.gameType === 'seven_poker') {
    const { state } = g;
    if (state.phase === 'SHOWDOWN') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING') return;
    if (state.phase === 'CHOICE') {
      const pendingBot = state.seats.find((s) => s && !s.folded && !s.choiceDone && s.isBot);
      if (pendingBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'CHOICE') return;
          const pick = autoPickSevenChoice(pendingBot);
          submitSevenPokerChoice(state, pendingBot.seatIndex, pick.discardIndex, pick.openIndex);
          broadcastState(room);
          scheduleNextStep(room);
        }, 550);
        return;
      }
      const pendingHuman = state.seats.some((s) => s && !s.folded && !s.choiceDone && !s.isBot);
      if (pendingHuman && state.turnTimeoutSec > 0) {
        state.turnDeadline = Date.now() + Math.max(15000, state.turnTimeoutSec * 1000);
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'CHOICE') return;
          for (const s of state.seats) {
            if (s && !s.folded && !s.choiceDone) {
              const pick = autoPickSevenChoice(s);
              submitSevenPokerChoice(state, s.seatIndex, pick.discardIndex, pick.openIndex);
            }
          }
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(15000, state.turnTimeoutSec * 1000));
      }
      return;
    }

    if (state.currentTurnIndex === -1) {
      room.runoutTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused) return;
        advanceSevenStreet(state);
        broadcastState(room);
        scheduleNextStep(room);
      }, 900);
      return;
    }
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const dec = decideSevenBotAction(state, activeSeat.seatIndex);
        applySevenPokerAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
        broadcastState(room);
        scheduleNextStep(room);
      }, 620 + crypto.randomInt(420));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const nextCheck = state.currentBet === activeSeat.betThisRound;
        applySevenPokerAction(state, activeSeat.seatIndex, nextCheck ? 'CHECK' : 'FOLD');
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 3. SEOTDA (2 & 3 card)
  if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    const { state } = g;
    if (state.phase === 'SHOWDOWN') {
      if (state.isRematch) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room, true);
        }, 2800);
      } else if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room, false);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING') return;
    if (state.phase === 'PICK_2') {
      const pendingHuman = state.seats.some((s) => s && !s.folded && !s.chosenIndices);
      if (pendingHuman && state.turnTimeoutSec > 0) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'PICK_2') return;
          for (const s of state.seats) {
            if (s && !s.folded && !s.chosenIndices && s.cards.length === 3) {
              const best = pickBestSeotdaPairFrom3(s.cards);
              submitSeotdaPick2(state, s.seatIndex, best.indices);
            }
          }
          broadcastState(room);
          scheduleNextStep(room);
        }, 20000);
      }
      return;
    }
    const activeSeat = state.currentTurnIndex >= 0 ? state.seats[state.currentTurnIndex] : null;
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const dec = decideSeotdaBotAction(state, activeSeat.seatIndex);
        applySeotdaAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
        broadcastState(room);
        scheduleNextStep(room);
      }, 650 + crypto.randomInt(420));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const canCheck = state.currentBet === activeSeat.betThisRound;
        applySeotdaAction(state, activeSeat.seatIndex, canCheck ? 'CHECK' : 'FOLD');
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 4. GO-STOP
  if (g.gameType === 'gostop') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      g.turnDeadline = null;
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING' || state.turnSeatIndex < 0) return;
    const activeSeat = state.seats[state.turnSeatIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      g.turnDeadline = null;
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.turnSeatIndex !== activeSeat.seatIndex) return;
        decideGostopBotMove(state, activeSeat.seatIndex);
        broadcastState(room);
        scheduleNextStep(room);
      }, 680 + crypto.randomInt(360));
      return;
    }
    // Human AFK fallback (35s)
    g.turnDeadline = Date.now() + 35000;
    room.turnTimer = setTimeout(() => {
      if (!rooms.has(room.roomId) || state.paused || state.turnSeatIndex !== activeSeat.seatIndex) return;
      decideGostopBotMove(state, activeSeat.seatIndex);
      broadcastState(room);
      scheduleNextStep(room);
    }, 35000);
    return;
  }

  // 5. LIAR'S DICE
  if (g.gameType === 'liars_dice') {
    const { state } = g;
    if (state.phase === 'GAME_OVER') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'REVEAL') {
      room.runoutTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.phase !== 'REVEAL') return;
        startNextLiarsRound(state, (max) => crypto.randomInt(max));
        broadcastState(room);
        scheduleNextStep(room);
      }, 4200);
      return;
    }
    if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const move = decideLiarsBotMove(state, activeSeat.seatIndex);
        if (move.type === 'liar') callLiarsChallenge(state, activeSeat.seatIndex);
        else placeLiarsBid(state, activeSeat.seatIndex, move.quantity, move.face);
        broadcastState(room);
        scheduleNextStep(room);
      }, 750 + crypto.randomInt(420));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        if (state.currentBid) callLiarsChallenge(state, activeSeat.seatIndex);
        else placeLiarsBid(state, activeSeat.seatIndex, 1, 4);
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 6. YACHT DICE
  if (g.gameType === 'yacht_dice') {
    const { state } = g;
    if (state.phase === 'GAME_OVER') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const rand = (max: number) => crypto.randomInt(max);
        const dec = decideYachtBotAction(state, activeSeat.seatIndex);
        if (dec.type === 'reroll') {
          state.held = dec.held;
          rollYachtDice(state, activeSeat.seatIndex, rand);
        } else {
          selectYachtCategory(state, activeSeat.seatIndex, dec.category, rand);
        }
        broadcastState(room);
        scheduleNextStep(room);
      }, 650 + crypto.randomInt(360));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const openCat = YACHT_CATEGORIES.find((c) => typeof activeSeat.scores[c.id] !== 'number')?.id ?? 'choice';
        selectYachtCategory(state, activeSeat.seatIndex, openCat, (max) => crypto.randomInt(max));
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 7. PRESIDENT / DALMUTI
  if (g.gameType === 'president') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const move = decidePresidentBotMove(state, activeSeat.seatIndex);
        if (move.type === 'play') playPresidentCards(state, activeSeat.seatIndex, move.cardIds);
        else passPresidentTurn(state, activeSeat.seatIndex);
        broadcastState(room);
        scheduleNextStep(room);
      }, 620 + crypto.randomInt(380));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        if (state.currentTrick) {
          passPresidentTurn(state, activeSeat.seatIndex);
        } else {
          const move = decidePresidentBotMove(state, activeSeat.seatIndex);
          if (move.type === 'play') playPresidentCards(state, activeSeat.seatIndex, move.cardIds);
        }
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 8. LEXIO
  if (g.gameType === 'lexio') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const move = decideLexioBotMove(state, activeSeat.seatIndex);
        if (move.type === 'play') playLexioTiles(state, activeSeat.seatIndex, move.tileIds);
        else passLexioTurn(state, activeSeat.seatIndex);
        broadcastState(room);
        scheduleNextStep(room);
      }, 650 + crypto.randomInt(350));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        if (state.currentTrick) {
          passLexioTurn(state, activeSeat.seatIndex);
        } else {
          const move = decideLexioBotMove(state, activeSeat.seatIndex);
          if (move.type === 'play') playLexioTiles(state, activeSeat.seatIndex, move.tileIds);
        }
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 9. BLACKJACK
  if (g.gameType === 'blackjack') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING') return;
    if (state.phase === 'BETTING') {
      const pendingBot = state.seats.find((s) => s && s.inRound && s.isBot && !s.betConfirmed);
      if (pendingBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'BETTING') return;
          const mult = Math.random() < 0.25 ? 2 : 1;
          confirmBlackjackBet(state, pendingBot.seatIndex, Math.min(pendingBot.chips, state.ante * mult));
          broadcastState(room);
          scheduleNextStep(room);
        }, 420);
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(500, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'BETTING') return;
          forceConfirmAllPendingBets(state);
          broadcastState(room);
          scheduleNextStep(room);
        }, remaining);
      }
      return;
    }
    if (state.phase === 'PLAYING' && state.currentTurnIndex >= 0) {
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const act = chooseBlackjackBotAction(state, activeSeat.seatIndex);
          applyBlackjackAction(state, activeSeat.seatIndex, act);
          broadcastState(room);
          scheduleNextStep(room);
        }, 620 + crypto.randomInt(360));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(500, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          applyBlackjackAction(state, activeSeat.seatIndex, 'STAND');
          broadcastState(room);
          scheduleNextStep(room);
        }, remaining);
      }
    }
    return;
  }

  // 10. ONE CARD
  if (g.gameType === 'onecard') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING') return;
    if (state.phase === 'SUIT_PICK') {
      const picker = state.seats[state.pendingSuitSeatIndex];
      if (picker?.isBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'SUIT_PICK') return;
          const act = chooseOneCardBotAction(state, picker.seatIndex);
          pickOneCardSuit(state, picker.seatIndex, act.type === 'SUIT' ? act.suit : 's');
          broadcastState(room);
          scheduleNextStep(room);
        }, 550);
        return;
      }
      if (state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'SUIT_PICK') return;
          pickOneCardSuit(state, state.pendingSuitSeatIndex, 's');
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(500, state.turnDeadline - Date.now()));
      }
      return;
    }
    const activeSeat = state.currentTurnIndex >= 0 ? state.seats[state.currentTurnIndex] : null;
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        const move = chooseOneCardBotAction(state, activeSeat.seatIndex);
        if (move.type === 'CALL_ONECARD') {
          callOneCardShout(state, activeSeat.seatIndex);
          const follow = chooseOneCardBotAction(state, activeSeat.seatIndex);
          if (follow.type === 'PLAY') playOneCardCard(state, activeSeat.seatIndex, follow.cardId);
          else drawOneCardAction(state, activeSeat.seatIndex);
        } else if (move.type === 'PLAY') {
          playOneCardCard(state, activeSeat.seatIndex, move.cardId);
        } else {
          drawOneCardAction(state, activeSeat.seatIndex);
        }
        broadcastState(room);
        scheduleNextStep(room);
      }, 650 + crypto.randomInt(350));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      const remaining = Math.max(500, state.turnDeadline - Date.now());
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        drawOneCardAction(state, activeSeat.seatIndex);
        broadcastState(room);
        scheduleNextStep(room);
      }, remaining);
    }
    return;
  }

  // 11. LIAR GAME
  if (g.gameType === 'liar_game') {
    const { state } = g;
    if (state.phase === 'ROUND_END') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING') return;
    if (state.phase === 'WORD_CHECK') {
      if (state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'WORD_CHECK') return;
          beginHintingPhase(state);
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(500, state.turnDeadline - Date.now()));
      }
      return;
    }
    if (state.phase === 'HINTING' && state.currentTurnIndex >= 0) {
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          submitLiarHint(state, activeSeat.seatIndex, generateLiarBotHint(state, activeSeat.seatIndex));
          broadcastState(room);
          scheduleNextStep(room);
        }, 780 + crypto.randomInt(420));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          submitLiarHint(state, activeSeat.seatIndex, generateLiarBotHint(state, activeSeat.seatIndex));
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(500, state.turnDeadline - Date.now()));
      }
      return;
    }
    if (state.phase === 'VOTING') {
      const pendingBot = state.seats.find((s) => s && s.inRound && s.isBot && s.votedTargetIndex === null);
      if (pendingBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'VOTING') return;
          castLiarVote(state, pendingBot.seatIndex, chooseLiarBotVote(state, pendingBot.seatIndex));
          broadcastState(room);
          scheduleNextStep(room);
        }, 520 + crypto.randomInt(300));
        return;
      }
      if (state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'VOTING') return;
          forceResolveVoting(state);
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(500, state.turnDeadline - Date.now()));
      }
      return;
    }
    if (state.phase === 'LIAR_GUESS') {
      const liar = state.seats[state.liarSeatIndex];
      if (liar?.isBot) {
        room.botTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'LIAR_GUESS') return;
          submitLiarFinalGuess(state, liar.seatIndex, chooseLiarBotGuess(state));
          broadcastState(room);
          scheduleNextStep(room);
        }, 1200);
        return;
      }
      if (state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!rooms.has(room.roomId) || state.paused || state.phase !== 'LIAR_GUESS') return;
          submitLiarFinalGuess(state, state.liarSeatIndex, chooseLiarBotGuess(state));
          broadcastState(room);
          scheduleNextStep(room);
        }, Math.max(500, state.turnDeadline - Date.now()));
      }
    }
    return;
  }

  // 12. BLUE MARBLE
  if (g.gameType === 'bluemarble') {
    const { state } = g;
    if (state.phase === 'GAME_OVER') {
      if (countPlayableWithChips(room) >= 2 || hasBotRebuyNeeded(room)) {
        room.nextHandTimer = setTimeout(() => {
          if (rooms.has(room.roomId) && !state.paused) startNextHandWithBotRebuy(room);
        }, ROUND_END_AUTO_NEXT_MS);
      }
      return;
    }
    if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
    const activeSeat = state.seats[state.currentTurnIndex];
    if (!activeSeat) return;
    if (activeSeat.isBot) {
      room.botTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        chooseMarbleBotAction(state, activeSeat.seatIndex);
        broadcastState(room);
        scheduleNextStep(room);
      }, 720 + crypto.randomInt(380));
      return;
    }
    if (state.turnTimeoutSec > 0 && state.turnDeadline) {
      room.turnTimer = setTimeout(() => {
        if (!rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
        if (state.phase === 'ROLL_DICE') rollMarbleDice(state, activeSeat.seatIndex, false);
        else if (state.phase === 'BUY_OR_BUILD') applyMarbleBuyOrBuild(state, activeSeat.seatIndex, 0);
        else if (state.phase === 'GOLDEN_KEY_MODAL') resolveMarbleGoldenKey(state, activeSeat.seatIndex);
        else if (state.phase === 'WORLD_TRAVEL') applyMarbleWorldTravel(state, activeSeat.seatIndex, 0);
        broadcastState(room);
        scheduleNextStep(room);
      }, Math.max(500, state.turnDeadline - Date.now()));
    }
  }
}

function forfeitSeatAcrossGames(room: RoomInstance, seatIdx: number): void {
  const g = room.game;
  if (g.gameType === 'holdem') {
    forfeitSeatInActiveHand(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'blackjack') {
    forfeitBlackjackSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'onecard') {
    forfeitOneCardSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'seven_poker') {
    forfeitSevenPokerSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
    forfeitSeotdaSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'gostop') {
    forfeitGostopSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'liars_dice') {
    forfeitLiarsSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'yacht_dice') {
    forfeitYachtSeat(g.state, seatIdx, (max) => crypto.randomInt(max));
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'president') {
    forfeitPresidentSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'lexio') {
    forfeitLexioSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'liar_game') {
    forfeitLiarSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  } else if (g.gameType === 'bluemarble') {
    forfeitMarbleSeat(g.state, seatIdx);
    g.state.seats[seatIdx] = null;
  }
}

function handleDisconnect(conn: ClientConn): void {
  connections.delete(conn);
  if (!conn.roomId) return;
  const room = rooms.get(conn.roomId);
  if (!room) return;
  room.clients.delete(conn.playerId);

  const seat = getRoomSeats(room).find((s) => s?.playerId === conn.playerId);
  if (seat) seat.connected = false;

  if (room.game.state.hostId === conn.playerId) {
    const nextHuman = Array.from(room.clients.values())[0];
    if (nextHuman) room.game.state.hostId = nextHuman.playerId;
  }
  broadcastState(room);
}

setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.lastActivityAt > 30 * 60 * 1000) {
      clearRoomTimers(room);
      rooms.delete(roomId);
    }
  }
}, 5 * 60 * 1000);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((room) => room.clients.size > 0 || room.game.state.seats.some(Boolean))
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
      .map((room) => {
        const g = room.game;
        const meta = getGameMeta(g.gameType);
        const occupiedCount = g.state.seats.filter(Boolean).length;
        const humanCount = g.state.seats.filter((s) => Boolean(s && !s.isBot)).length;
        const hostSeat = g.state.seats.find((s) => s?.playerId === g.state.hostId);
        const roomName = g.gameType === 'holdem' ? g.state.settings.roomName : g.state.roomName;
        const maxSeats = g.gameType === 'holdem' ? g.state.settings.maxSeats : g.state.maxSeats;
        const startingChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;
        const stakeLabel =
          g.gameType === 'holdem'
            ? `블라인드 ${g.state.settings.smallBlind.toLocaleString()}/${g.state.settings.bigBlind.toLocaleString()}`
            : g.gameType === 'gostop'
              ? `점당 ${g.state.pointValue.toLocaleString()}원`
              : `기본 베팅 ${g.state.ante.toLocaleString()}`;
        const isWaiting = isRoomWaitingOrEnd(room);
        return {
          roomId: room.roomId,
          gameType: g.gameType,
          gameTitleKo: meta.titleKo,
          accentColor: meta.accentColor,
          roomName,
          hostName: hostSeat?.name ?? '호스트',
          players: occupiedCount,
          humanCount,
          maxSeats,
          startingChips,
          stakeLabel,
          isWaiting,
        };
      });
    res.json({ ok: true, rooms: list });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = String(req.params.roomId || '').toUpperCase().trim();
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ ok: false, error: '존재하지 않는 방 코드입니다.' });
      return;
    }
    const g = room.game;
    const occupiedCount = g.state.seats.filter(Boolean).length;
    const meta = getGameMeta(g.gameType);
    const roomName = g.gameType === 'holdem' ? g.state.settings.roomName : g.state.roomName;
    const maxSeats = g.gameType === 'holdem' ? g.state.settings.maxSeats : g.state.maxSeats;
    const stakeLabel =
      g.gameType === 'holdem'
        ? `블라인드 ${g.state.settings.smallBlind}/${g.state.settings.bigBlind}`
        : g.gameType === 'gostop'
          ? `점당 ${g.state.pointValue}원`
          : `판돈 ${g.state.ante}`;

    res.json({
      ok: true,
      roomId,
      gameType: g.gameType,
      gameTitleKo: meta.titleKo,
      roomName,
      players: occupiedCount,
      maxSeats,
      stakeLabel,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const conn: ClientConn = {
      ws,
      playerId: '',
      playerName: '플레이어',
      roomId: null,
    };
    connections.add(conn);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'create_room') {
        const gameType = parseGameType(msg.gameType);
        const playerId = String(msg.playerId || crypto.randomUUID()).slice(0, 48);
        const playerName = String(msg.playerName || '호스트').trim().slice(0, 18) || '호스트';
        const rawSettings = (msg.settings as CreateRoomPayload['settings']) || {};
        const room = createRoomInstance(gameType, playerId, rawSettings);
        const maxSeats = room.game.state.seats.length;
        const initialBots = Math.max(0, Math.min(maxSeats - 1, Math.round(Number(msg.initialBots) || 0)));

        conn.playerId = playerId;
        conn.playerName = playerName;
        conn.roomId = room.roomId;
        room.clients.set(playerId, conn);

        addPlayerSeatToRoom(room, playerId, playerName, false, undefined, 0);
        for (let i = 0; i < initialBots; i++) {
          addBotToRoom(room);
        }
        pushChat(room, 'system', '딜러', `${playerName}님이 ${getGameMeta(gameType).titleKo} 방(${room.roomId})을 개설했습니다.`, true);
        broadcastState(room);
        return;
      }

      if (type === 'quick_practice') {
        const gameType = parseGameType(msg.gameType);
        const playerId = String(msg.playerId || crypto.randomUUID()).slice(0, 48);
        const playerName = String(msg.playerName || '나 (Player)').trim().slice(0, 18) || '나 (Player)';
        const meta = getGameMeta(gameType);
        const room = createRoomInstance(gameType, playerId, {
          roomName: `${meta.titleKo} · 라스베가스 VIP`,
          maxSeats: meta.defaultSeats,
          startingChips: meta.defaultStartingChips,
          ante: meta.defaultAnteOrBB,
          pointValue: meta.defaultAnteOrBB,
          smallBlind: 50,
          bigBlind: 100,
          turnTimeoutSec: 30,
        });

        conn.playerId = playerId;
        conn.playerName = playerName;
        conn.roomId = room.roomId;
        room.clients.set(playerId, conn);

        addPlayerSeatToRoom(room, playerId, playerName, false, undefined, 0);
        const totalSeats = room.game.state.seats.length;
        for (let i = 1; i < totalSeats; i++) {
          addBotToRoom(room, i);
        }
        pushChat(room, 'system', '딜러', `${meta.titleKo} 테이블이 시작되었습니다. 방 코드로 친구도 바로 초대할 수 있습니다.`, true);
        startNextHandWithBotRebuy(room);
        return;
      }

      if (type === 'join_room') {
        const roomId = String(msg.roomId || '').toUpperCase().trim();
        const playerId = String(msg.playerId || crypto.randomUUID()).slice(0, 48);
        const playerName = String(msg.playerName || '플레이어').trim().slice(0, 18) || '플레이어';
        const room = rooms.get(roomId);
        if (!room) {
          sendJson(ws, { type: 'error', message: `방 코드 '${roomId}'를 찾을 수 없습니다.` });
          return;
        }
        if (conn.roomId && conn.roomId !== roomId) {
          rooms.get(conn.roomId)?.clients.delete(conn.playerId);
        }

        conn.playerId = playerId;
        conn.playerName = playerName;
        conn.roomId = roomId;
        room.clients.set(playerId, conn);

        const existing = getRoomSeats(room).find((s) => s?.playerId === playerId);
        if (existing) {
          existing.connected = true;
          existing.name = playerName;
        } else {
          const seated = addPlayerSeatToRoom(room, playerId, playerName, false);
          if (seated) {
            pushChat(room, 'system', '딜러', `${playerName}님이 테이블에 착석했습니다.`, true);
          } else {
            pushChat(room, 'system', '딜러', `${playerName}님이 관전자로 입장했습니다 (만석).`, true);
          }
        }
        broadcastState(room);
        if (isRoomWaitingOrEnd(room) && !room.nextHandTimer && !room.game.state.paused && countPlayableWithChips(room) >= 2) {
          scheduleNextStep(room);
        }
        return;
      }

      if (!conn.roomId) return;
      const room = rooms.get(conn.roomId);
      if (!room) return;
      const g = room.game;

      if (type === 'leave_room') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx !== -1) forfeitSeatAcrossGames(room, seatIdx);
        room.clients.delete(conn.playerId);
        conn.roomId = null;
        if (g.state.hostId === conn.playerId) {
          const nextHuman = Array.from(room.clients.values())[0];
          if (nextHuman) g.state.hostId = nextHuman.playerId;
        }
        if (room.clients.size === 0) {
          clearRoomTimers(room);
          rooms.delete(room.roomId);
        } else {
          broadcastState(room);
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'sit_down') {
        const seatIndex = Number(msg.seatIndex);
        const already = g.state.seats.find((s) => s?.playerId === conn.playerId);
        if (!already && addPlayerSeatToRoom(room, conn.playerId, conn.playerName, false, undefined, seatIndex)) {
          broadcastState(room);
          if (isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused && countPlayableWithChips(room) >= 2) {
            scheduleNextStep(room);
          }
        }
        return;
      }

      if (type === 'stand_up') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx !== -1) {
          forfeitSeatAcrossGames(room, seatIdx);
          broadcastState(room);
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'add_bot') {
        if (g.state.hostId !== conn.playerId) return;
        const preferred = typeof msg.seatIndex === 'number' ? msg.seatIndex : undefined;
        if (addBotToRoom(room, preferred)) {
          broadcastState(room);
          if (isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused && countPlayableWithChips(room) >= 2) {
            scheduleNextStep(room);
          }
        }
        return;
      }

      if (type === 'remove_bot') {
        if (g.state.hostId !== conn.playerId) return;
        const seatIdx = Number(msg.seatIndex);
        const seat = g.state.seats[seatIdx];
        if (seat && seat.isBot) {
          forfeitSeatAcrossGames(room, seatIdx);
          broadcastState(room);
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'start_game' || type === 'next_hand') {
        if (type === 'start_game' && g.state.hostId !== conn.playerId) return;
        if (!isRoomWaitingOrEnd(room)) return;
        if (countPlayableWithChips(room) < 2 && !hasBotRebuyNeeded(room)) {
          sendJson(ws, { type: 'error', message: '게임을 시작하려면 최소 2명의 플레이어(칩 보유)가 필요합니다.' });
          return;
        }
        g.state.paused = false;
        startNextHandWithBotRebuy(room);
        return;
      }

      if (type === 'toggle_pause') {
        if (g.state.hostId !== conn.playerId) return;
        g.state.paused = !g.state.paused;
        if (g.state.paused) {
          clearRoomTimers(room);
          if (g.gameType === 'gostop') g.turnDeadline = null;
          else g.state.turnDeadline = null;
        } else {
          if (g.gameType === 'holdem') refreshTurnDeadline(g.state);
          scheduleNextStep(room);
        }
        broadcastState(room);
        return;
      }

      if (type === 'rebuy') {
        const seat = g.state.seats.find((s) => s?.playerId === conn.playerId);
        if (!seat || seat.chips > 0) return;
        const startChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;
        seat.chips = startChips;
        pushChat(room, 'system', '시스템', `${seat.name}님이 ${startChips.toLocaleString()} 칩을 리바인했습니다.`, true);
        broadcastState(room);
        if (isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused) {
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'grant_chips') {
        if (g.state.hostId !== conn.playerId) {
          sendJson(ws, { type: 'error', message: '방장만 자금을 지급할 수 있습니다.' });
          return;
        }
        const targetPlayerId = String(msg.targetPlayerId || '');
        const rawAmount = Math.round(Number(msg.amount));
        const amount = Number.isFinite(rawAmount) ? Math.max(1, Math.min(10000000, rawAmount)) : 0;
        if (!targetPlayerId || amount <= 0) {
          sendJson(ws, { type: 'error', message: '올바른 지급 금액을 입력하세요.' });
          return;
        }
        const seat = g.state.seats.find((s) => s?.playerId === targetPlayerId);
        if (!seat) {
          sendJson(ws, { type: 'error', message: '해당 플레이어를 찾을 수 없습니다.' });
          return;
        }
        seat.chips += amount;
        pushChat(room, 'system', '시스템', `방장님이 ${seat.name}님에게 +${amount.toLocaleString()} 칩을 지급했습니다.`, true);
        room.game.state.handLogs.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: `자금 지급: ${seat.name} +${amount.toLocaleString()}`,
          kind: 'info',
          timestamp: Date.now(),
        });
        broadcastState(room);
        if (isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused) {
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'action') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const action = String(msg.action || '') as ActionKind;
        const amount = typeof msg.amount === 'number' ? msg.amount : undefined;

        let res: { ok: boolean; error?: string } = { ok: false, error: '지원하지 않는 게임입니다.' };
        if (g.gameType === 'holdem') res = applyPlayerAction(g.state, seatIdx, action, amount);
        else if (g.gameType === 'seven_poker') res = applySevenPokerAction(g.state, seatIdx, action, amount);
        else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
          res = applySeotdaAction(g.state, seatIdx, action, amount);
        }

        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '행동할 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'seven_choice' && g.gameType === 'seven_poker') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = submitSevenPokerChoice(g.state, seatIdx, Number(msg.discardIndex), Number(msg.openIndex));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '초이스 선택 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'seotda_pick2' && (g.gameType === 'seotda_2' || g.gameType === 'seotda_3')) {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const arr = Array.isArray(msg.indices) ? msg.indices : [];
        const res = submitSeotdaPick2(g.state, seatIdx, [Number(arr[0]), Number(arr[1])]);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '패 선택 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'gostop_play' && g.gameType === 'gostop') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = playGostopCard(g.state, seatIdx, String(msg.cardId || ''), Boolean(msg.callShake));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '화투패를 낼 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'gostop_choose_floor' && g.gameType === 'gostop') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = chooseGostopFloorCard(g.state, seatIdx, String(msg.floorCardId || ''));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '바닥 패 선택 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'gostop_decision' && g.gameType === 'gostop') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const decision = msg.decision === 'GO' ? 'GO' : 'STOP';
        const res = submitGostopDecision(g.state, seatIdx, decision);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '고/스톱 선택 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'liars_bid' && g.gameType === 'liars_dice') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = placeLiarsBid(g.state, seatIdx, Number(msg.quantity), Number(msg.face));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '배팅 선언 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'liars_challenge' && g.gameType === 'liars_dice') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = callLiarsChallenge(g.state, seatIdx);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '거짓말 선언 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'yacht_hold' && g.gameType === 'yacht_dice') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = toggleYachtHold(g.state, seatIdx, Number(msg.dieIndex));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '주사위 고정 오류' });
          return;
        }
        broadcastState(room);
        return;
      }

      if (type === 'yacht_roll' && g.gameType === 'yacht_dice') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = rollYachtDice(g.state, seatIdx, (max) => crypto.randomInt(max));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '주사위 굴리기 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'yacht_select' && g.gameType === 'yacht_dice') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const cat = String(msg.category || '') as YachtCategoryId;
        if (!YACHT_CATEGORIES.some((c) => c.id === cat)) {
          sendJson(ws, { type: 'error', message: '올바르지 않은 점수 항목입니다.' });
          return;
        }
        const res = selectYachtCategory(g.state, seatIdx, cat, (max) => crypto.randomInt(max));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '점수 기록 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'president_play' && g.gameType === 'president') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const ids = Array.isArray(msg.cardIds) ? msg.cardIds.map(String) : [];
        const res = playPresidentCards(g.state, seatIdx, ids);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '카드를 낼 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'president_pass' && g.gameType === 'president') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = passPresidentTurn(g.state, seatIdx);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '패스할 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'lexio_play' && g.gameType === 'lexio') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const ids = Array.isArray(msg.tileIds) ? msg.tileIds.map(String) : [];
        const res = playLexioTiles(g.state, seatIdx, ids);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '타일을 낼 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'lexio_pass' && g.gameType === 'lexio') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = passLexioTurn(g.state, seatIdx);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error || '패스할 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'blackjack_bet' && g.gameType === 'blackjack') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = confirmBlackjackBet(g.state, seatIdx, Number(msg.amount));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '베팅 확정 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'blackjack_action' && g.gameType === 'blackjack') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const act = String(msg.action || '') as 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT';
        const res = applyBlackjackAction(g.state, seatIdx, act);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '블랙잭 액션 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'onecard_play' && g.gameType === 'onecard') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = playOneCardCard(g.state, seatIdx, String(msg.cardId || ''));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '카드를 낼 수 없습니다.' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'onecard_draw' && g.gameType === 'onecard') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = drawOneCardAction(g.state, seatIdx);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '카드 뽑기 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'onecard_suit' && g.gameType === 'onecard') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const suit = String(msg.suit || 's') as 's' | 'h' | 'd' | 'c';
        const res = pickOneCardSuit(g.state, seatIdx, suit);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '무늬 선택 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'onecard_call' && g.gameType === 'onecard') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = callOneCardShout(g.state, seatIdx);
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '원카드 외치기 조건이 아닙니다.' });
          return;
        }
        broadcastState(room);
        return;
      }

      if (type === 'liar_word_checked' && g.gameType === 'liar_game') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = confirmLiarWordCheck(g.state, seatIdx);
        if (res.ok) {
          clearRoomTimers(room);
          broadcastState(room);
          scheduleNextStep(room);
        }
        return;
      }

      if (type === 'liar_hint' && g.gameType === 'liar_game') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = submitLiarHint(g.state, seatIdx, String(msg.hint || ''));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '힌트 입력 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'liar_vote' && g.gameType === 'liar_game') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = castLiarVote(g.state, seatIdx, Number(msg.targetSeatIndex));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '투표 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'liar_guess' && g.gameType === 'liar_game') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = submitLiarFinalGuess(g.state, seatIdx, String(msg.guess || ''));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '정답 제출 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'marble_roll' && g.gameType === 'bluemarble') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = rollMarbleDice(g.state, seatIdx, Boolean(msg.payBail));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '주사위 굴리기 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'marble_buy' && g.gameType === 'bluemarble') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = applyMarbleBuyOrBuild(g.state, seatIdx, Number(msg.targetLevel ?? 0));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '매입/건설 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'marble_key_ok' && g.gameType === 'bluemarble') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = resolveMarbleGoldenKey(g.state, seatIdx);
        if (!res.ok) return;
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'marble_travel' && g.gameType === 'bluemarble') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        const res = applyMarbleWorldTravel(g.state, seatIdx, Number(msg.targetTileIndex));
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.reason || '우주여행 이동 오류' });
          return;
        }
        clearRoomTimers(room);
        broadcastState(room);
        scheduleNextStep(room);
        return;
      }

      if (type === 'reveal_cards' && g.gameType === 'holdem') {
        if (g.state.street !== 'SHOWDOWN') return;
        const seat = g.state.seats.find((s) => s?.playerId === conn.playerId);
        if (!seat || seat.holeCards.length !== 2) return;
        seat.revealedAtEnd = true;
        pushHandLog(g.state, `${seat.name}님이 패를 공개했습니다`, 'info');
        broadcastState(room);
        return;
      }

      if (type === 'chat') {
        const text = String(msg.text || '').trim().slice(0, 120);
        if (!text) return;
        pushChat(room, conn.playerId, conn.playerName, text, false);
        broadcastState(room);
        return;
      }

      if (type === 'reaction') {
        const text = String(msg.text || '').trim().slice(0, 24);
        if (!text) return;
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        if (seatIdx === -1) return;
        broadcastReaction(room, {
          seatIndex: seatIdx,
          playerId: conn.playerId,
          text,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
        });
      }
    });

    ws.on('close', () => {
      handleDisconnect(conn);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Royal Vegas Card Club server listening on http://0.0.0.0:${port}`);
  });
}

// Keep evaluateGostopScore imported cleanly if needed
void evaluateGostopScore;

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
