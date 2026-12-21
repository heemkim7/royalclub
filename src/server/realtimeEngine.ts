import crypto from 'node:crypto';
import type { WebSocketServer } from 'ws';
import {
  THROW_RATE_LIMIT_MS,
  isStrictThrowPayload,
  type ThrowPropId,
} from '../utils/tableUxLogic.ts';
import {
  applyBlackjackAction,
  chooseBlackjackBotAction,
  confirmBlackjackBet,
  createBlackjackState,
  forceConfirmAllPendingBets,
  forfeitBlackjackSeat,
  startBlackjackRound,
} from '../games/blackjack.ts';
import type { BlackjackState } from '../games/blackjack.ts';
import {
  applyMarbleBuyOrBuild,
  applyMarbleWorldTravel,
  chooseMarbleBotAction,
  createMarbleState,
  forfeitMarbleSeat,
  resolveMarbleGoldenKey,
  rollMarbleDice,
  startMarbleMatch,
} from '../games/bluemarble.ts';
import type { MarbleState } from '../games/bluemarble.ts';
import {
  chooseGostopFloorCard,
  decideGostopBotMove,
  evaluateGostopScore,
  forfeitGostopSeat,
  playGostopCard,
  startGostopHand,
  submitGostopDecision,
} from '../games/gostop.ts';
import type { GostopState } from '../games/gostop.ts';
import {
  beginHintingPhase,
  castLiarVote,
  chooseLiarBotGuess,
  chooseLiarBotVote,
  confirmLiarWordCheck,
  createLiarGameState,
  forceResolveVoting,
  forfeitLiarSeat,
  generateLiarBotHint,
  startLiarGameRound,
  submitLiarFinalGuess,
  submitLiarHint,
} from '../games/liarGame.ts';
import type { LiarGameState } from '../games/liarGame.ts';
import {
  callLiarsChallenge,
  callLiarsSpotOn,
  decideLiarsBotMove,
  forfeitLiarsSeat,
  placeLiarsBid,
  startLiarsMatch,
  startNextLiarsRound,
} from '../games/liarsDice.ts';
import type { LiarsDiceState } from '../games/liarsDice.ts';
import {
  decideLexioBotMove,
  forfeitLexioSeat,
  passLexioTurn,
  playLexioTiles,
  startLexioRound,
} from '../games/lexio.ts';
import type { LexioState } from '../games/lexio.ts';
import {
  callOneCardShout,
  chooseOneCardBotAction,
  createOneCardState,
  drawOneCardAction,
  forfeitOneCardSeat,
  pickOneCardSuit,
  playOneCardCard,
  startOneCardRound,
} from '../games/onecard.ts';
import type { OneCardState } from '../games/onecard.ts';
import {
  decidePresidentBotMove,
  forfeitPresidentSeat,
  passPresidentTurn,
  playPresidentCards,
  startPresidentRound,
} from '../games/president.ts';
import type { PresidentState } from '../games/president.ts';
import { getGameMeta } from '../games/registry.ts';
import type { GameType } from '../games/registry.ts';
import {
  applySeotdaAction,
  decideSeotdaBotAction,
  forfeitSeotdaSeat,
  pickBestSeotdaPairFrom3,
  startSeotdaHand,
  submitSeotdaPick2,
} from '../games/seotda.ts';
import type { SeotdaState, SeotdaVariant } from '../games/seotda.ts';
import {
  buildBlackjackSnapshot,
  buildCatchMindSnapshot,
  buildGostopSnapshot,
  buildIndianPokerSnapshot,
  buildLexioSnapshot,
  buildLiarSnapshot,
  buildLiarsSnapshot,
  buildMarbleSnapshot,
  buildOneCardSnapshot,
  buildPresidentSnapshot,
  buildSeotdaSnapshot,
  buildSevenSnapshot,
  buildSkullKingSnapshot,
  buildYachtSnapshot,
  makeBlackjackSeat,
  makeCatchMindSeat,
  makeGostopSeat,
  makeIndianPokerSeat,
  makeLexioSeat,
  makeLiarSeat,
  makeLiarsSeat,
  makeMarbleSeat,
  makeOneCardSeat,
  makePresidentSeat,
  makeSeotdaSeat,
  makeSevenSeat,
  makeSkullKingSeat,
  makeYachtSeat,
} from '../games/serverAdapters.ts';
import {
  advanceSevenStreet,
  applySevenPokerAction,
  autoPickSevenChoice,
  decideSevenBotAction,
  forfeitSevenPokerSeat,
  startSevenPokerHand,
  submitSevenPokerChoice,
} from '../games/sevenPoker.ts';
import type { SevenPokerState } from '../games/sevenPoker.ts';
import {
  createSkullKingState,
  decideSkullKingBotBid,
  decideSkullKingBotCard,
  forceSubmitPendingSkullKingBids,
  forfeitSkullKingSeat,
  playSkullKingCard,
  startNextSkullKingRound,
  startSkullKingMatch,
  submitSkullKingBid,
} from '../games/skullKing.ts';
import type { SkullKingState } from '../games/skullKing.ts';
import {
  advanceCatchMindHints,
  applyCatchMindDrawOp,
  catchMindTextContainsWord,
  chooseCatchMindBotGuess,
  createCatchMindState,
  finishCatchMindRound,
  forfeitCatchMindSeat,
  selectCatchMindWord,
  startCatchMindMatch,
  startNextCatchMindRound,
  submitCatchMindGuess,
} from '../games/catchMind.ts';
import type { CatchMindDrawOp, CatchMindState } from '../games/catchMind.ts';
import {
  applyIndianPokerAction,
  createIndianPokerState,
  decideIndianPokerBotAction,
  forfeitIndianPokerSeat,
  startIndianPokerHand,
} from '../games/indianPoker.ts';
import type { IndianPokerState } from '../games/indianPoker.ts';
import type { AnyGameSnapshot, CreateRoomPayload } from '../games/snapshotTypes.ts';
import {
  decideYachtBotAction,
  forfeitYachtSeat,
  rollYachtDice,
  selectYachtCategory,
  startYachtMatch,
  toggleYachtHold,
  YACHT_CATEGORIES,
} from '../games/yachtDice.ts';
import type { YachtCategoryId, YachtState } from '../games/yachtDice.ts';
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
} from '../poker/engine.ts';
import { evaluateBestHand, evaluateLiveHint } from '../poker/evaluator.ts';
import type {
  ActionKind,
  BotPersona,
  ChatMessage,
  InternalGameState,
  PublicSeatView,
  RoomSettings,
  SeatData,
  SeatReaction,
} from '../poker/types.ts';

export const MAX_WS_PAYLOAD_BYTES = 16 * 1024;
export const DEFAULT_MAX_MESSAGES_PER_SEC = 25;
export const DEFAULT_DISCONNECT_TURN_TIMEOUT_MS = 60_000;
export const DEFAULT_PING_INTERVAL_MS = 25_000;
export const DEFAULT_ROUND_END_AUTO_NEXT_MS = 15_000;
export const DEFAULT_ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

const WS_OPEN_STATE = 1;

export interface RealtimeSocket {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  ping?(): void;
  terminate?(): void;
}

export interface ConnectionHandle {
  connId: string;
  onMessage(raw: string | Buffer | ArrayBuffer | Buffer[]): void;
  onPong(): void;
  onClose(): void;
}

export interface RealtimeEngineOptions {
  maxPayloadBytes?: number;
  maxMessagesPerSec?: number;
  disconnectTurnTimeoutMs?: number;
  pingIntervalMs?: number;
  roundEndAutoNextMs?: number;
  roomIdleTtlMs?: number;
}

interface ClientConn {
  connId: string;
  ws: RealtimeSocket;
  playerId: string;
  playerName: string;
  roomId: string | null;
  isAlive: boolean;
  rateTimestamps: number[];
  lastRateErrorAt: number;
  lastThrowAt: number;
  preRoomSeqByScope: Map<string, number>;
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
  | { gameType: 'bluemarble'; state: MarbleState }
  | { gameType: 'skull_king'; state: SkullKingState }
  | { gameType: 'catch_mind'; state: CatchMindState }
  | { gameType: 'indian_poker'; state: IndianPokerState };

interface RoomInstance {
  roomId: string;
  originalHostId: string;
  game: GameRoomState;
  clients: Map<string, ClientConn>;
  seatTokens: Map<string, string>;
  savedChipsByPlayerId: Map<string, number>;
  clientSeqByScope: Map<string, number>;
  chatMessages: ChatMessage[];
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  runoutTimer: ReturnType<typeof setTimeout> | null;
  nextHandTimer: ReturnType<typeof setTimeout> | null;
  lastActivityAt: number;
}

export interface RoomListEntry {
  roomId: string;
  gameType: GameType;
  gameTitleKo: string;
  accentColor: string;
  roomName: string;
  hostName: string;
  players: number;
  humanCount: number;
  maxSeats: number;
  startingChips: number;
  stakeLabel: string;
  isWaiting: boolean;
}

export interface RoomPreview {
  roomId: string;
  gameType: GameType;
  gameTitleKo: string;
  roomName: string;
  players: number;
  maxSeats: number;
  stakeLabel: string;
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

const GAME_ACTION_TYPES = new Set([
  'action',
  'seven_choice',
  'seotda_pick2',
  'gostop_play',
  'gostop_choose_floor',
  'gostop_decision',
  'liars_bid',
  'liars_challenge',
  'liars_spot_on',
  'yacht_hold',
  'yacht_roll',
  'yacht_select',
  'president_play',
  'president_pass',
  'lexio_play',
  'lexio_pass',
  'blackjack_bet',
  'blackjack_action',
  'onecard_play',
  'onecard_draw',
  'onecard_suit',
  'onecard_call',
  'liar_word_checked',
  'liar_hint',
  'liar_vote',
  'liar_guess',
  'marble_roll',
  'marble_buy',
  'marble_key_ok',
  'marble_travel',
  'skull_king_bid',
  'skull_king_play',
  'catch_mind_select_word',
  'catch_mind_draw',
  'catch_mind_guess',
  'catch_mind_skip',
  'reveal_cards',
]);

function generatePlayerId(): string {
  return `p-${crypto.randomBytes(8).toString('hex')}`;
}

function generateSeatToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getRawByteLength(raw: string | Buffer | ArrayBuffer | Buffer[]): number {
  if (typeof raw === 'string') return Buffer.byteLength(raw, 'utf8');
  if (raw instanceof ArrayBuffer) return raw.byteLength;
  if (Array.isArray(raw)) return raw.reduce((sum, buf) => sum + buf.byteLength, 0);
  return raw.byteLength;
}

function rawToUtf8(raw: string | Buffer | ArrayBuffer | Buffer[]): string {
  if (typeof raw === 'string') return raw;
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8');
  if (Array.isArray(raw)) return Buffer.concat(raw).toString('utf8');
  return raw.toString('utf8');
}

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
    val === 'bluemarble' ||
    val === 'skull_king' ||
    val === 'catch_mind' ||
    val === 'indian_poker'
  ) {
    return val;
  }
  if (val === 'skullKing') return 'skull_king';
  if (val === 'catchMind') return 'catch_mind';
  if (val === 'indianPoker') return 'indian_poker';
  return 'holdem';
}

function sanitizeHoldemSettings(raw?: Partial<RoomSettings>): RoomSettings {
  const maxSeats = raw?.maxSeats === 9 ? 9 : 6;
  const smallBlind = Math.max(1, Math.min(100000, Math.round(Number(raw?.smallBlind) || 50)));
  const bigBlind = Math.max(smallBlind, Math.min(200000, Math.round(Number(raw?.bigBlind) || smallBlind * 2)));
  const startingChips = Math.max(
    Math.max(100, bigBlind * 5),
    Math.min(10000000, Math.round(Number(raw?.startingChips) || 10000))
  );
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

export class RealtimeEngine {
  private readonly rooms = new Map<string, RoomInstance>();
  private readonly connections = new Set<ClientConn>();
  private readonly maxPayloadBytes: number;
  private readonly maxMessagesPerSec: number;
  private readonly disconnectTurnTimeoutMs: number;
  private readonly pingIntervalMs: number;
  private readonly roundEndAutoNextMs: number;
  private readonly roomIdleTtlMs: number;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RealtimeEngineOptions = {}) {
    this.maxPayloadBytes = options.maxPayloadBytes ?? MAX_WS_PAYLOAD_BYTES;
    this.maxMessagesPerSec = options.maxMessagesPerSec ?? DEFAULT_MAX_MESSAGES_PER_SEC;
    this.disconnectTurnTimeoutMs = options.disconnectTurnTimeoutMs ?? DEFAULT_DISCONNECT_TURN_TIMEOUT_MS;
    this.pingIntervalMs = options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
    this.roundEndAutoNextMs = options.roundEndAutoNextMs ?? DEFAULT_ROUND_END_AUTO_NEXT_MS;
    this.roomIdleTtlMs = options.roomIdleTtlMs ?? DEFAULT_ROOM_IDLE_TTL_MS;

    if (this.pingIntervalMs > 0) {
      this.pingTimer = setInterval(() => this.runHeartbeatSweep(), this.pingIntervalMs);
      this.pingTimer.unref?.();
    }
    if (this.roomIdleTtlMs > 0) {
      const cleanupIntervalMs = Math.min(5 * 60 * 1000, Math.max(1000, this.roomIdleTtlMs));
      this.cleanupTimer = setInterval(() => this.cleanupIdleRooms(), cleanupIntervalMs);
      this.cleanupTimer.unref?.();
    }
  }

  dispose(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    for (const conn of Array.from(this.connections)) {
      try {
        conn.ws.close(1001, 'Server shutting down');
      } catch {
        // ignore close errors
      }
    }
    this.connections.clear();
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoomsSummary(): RoomListEntry[] {
    return Array.from(this.rooms.values())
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
        const isWaiting = this.isRoomWaitingOrEnd(room);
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
  }

  getRoomPreview(roomIdRaw: string): RoomPreview | null {
    const roomId = String(roomIdRaw || '').toUpperCase().trim();
    const room = this.rooms.get(roomId);
    if (!room) return null;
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

    return {
      roomId,
      gameType: g.gameType,
      gameTitleKo: meta.titleKo,
      roomName,
      players: occupiedCount,
      maxSeats,
      stakeLabel,
    };
  }

  attachToWebSocketServer(wss: WebSocketServer): void {
    wss.on('error', (err) => {
      console.error('[realtime] wss error:', err instanceof Error ? err.message : err);
    });
    wss.on('connection', (ws) => {
      const handle = this.acceptSocket(ws);
      ws.on('error', () => {
        try {
          if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
            ws.close(1009, 'WebSocket error');
          } else {
            ws.terminate();
          }
        } catch {
          // ignore close/terminate errors
        }
      });
      ws.on('message', (raw) => handle.onMessage(raw));
      ws.on('pong', () => handle.onPong());
      ws.on('close', () => handle.onClose());
    });
  }

  acceptSocket(ws: RealtimeSocket): ConnectionHandle {
    const conn: ClientConn = {
      connId: crypto.randomUUID(),
      ws,
      playerId: '',
      playerName: '플레이어',
      roomId: null,
      isAlive: true,
      rateTimestamps: [],
      lastRateErrorAt: 0,
      lastThrowAt: 0,
      preRoomSeqByScope: new Map(),
    };
    this.connections.add(conn);

    return {
      connId: conn.connId,
      onMessage: (raw) => this.handleRawMessage(conn, raw),
      onPong: () => {
        conn.isAlive = true;
      },
      onClose: () => this.handleDisconnect(conn),
    };
  }

  runHeartbeatSweep(): void {
    for (const conn of Array.from(this.connections)) {
      if (!conn.isAlive) {
        try {
          if (typeof conn.ws.terminate === 'function') conn.ws.terminate();
          else conn.ws.close(4000, 'Heartbeat timeout');
        } catch {
          // ignore
        }
        this.handleDisconnect(conn);
        continue;
      }
      conn.isAlive = false;
      try {
        if (typeof conn.ws.ping === 'function') {
          conn.ws.ping();
        }
      } catch {
        // ignore ping error; next sweep or close will clean up
      }
    }
  }

  cleanupIdleRooms(): void {
    const now = Date.now();
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.clients.size === 0 && now - room.lastActivityAt > this.roomIdleTtlMs) {
        this.clearRoomTimers(room);
        this.rooms.delete(roomId);
      }
    }
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[crypto.randomInt(chars.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
  }

  private createRoomInstance(
    gameType: GameType,
    hostId: string,
    rawSettings?: CreateRoomPayload['settings']
  ): RoomInstance {
    const roomId = this.generateRoomCode();
    const meta = getGameMeta(gameType);
    const roomName =
      (rawSettings?.roomName ?? `${meta.titleKo} VIP 테이블`).toString().trim().slice(0, 28) ||
      `${meta.titleKo} VIP 테이블`;
    const startingChips = Math.max(
      100,
      Math.min(10000000, Math.round(Number(rawSettings?.startingChips) || meta.defaultStartingChips))
    );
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
          rules: {
            enableBomb: Boolean(rawSettings?.gostopEnableBomb),
            enableChongtong: Boolean(rawSettings?.gostopEnableChongtong),
            enableGobak: Boolean(rawSettings?.gostopEnableGobak),
            enableNagariCarryover: Boolean(rawSettings?.gostopEnableNagariCarryover),
          },
          carryOverMultiplier: 1,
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
          rules: {
            allowSpotOn: Boolean(rawSettings?.liarsAllowSpotOn),
            halfRuleForOnes: Boolean(rawSettings?.liarsHalfRuleForOnes),
          },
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
    } else if (gameType === 'skull_king') {
      const maxSeats = Math.max(2, Math.min(6, Math.round(Number(rawSettings?.maxSeats) || 4)));
      const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
      game = {
        gameType: 'skull_king',
        state: createSkullKingState({
          roomId,
          hostId,
          roomName,
          maxSeats,
          ante,
          startingChips,
          turnTimeoutSec,
          rules: {
            shortMode: Boolean(rawSettings?.skullKingShortMode),
          },
          seats: Array.from({ length: maxSeats }, () => null),
        }),
      };
    } else if (gameType === 'catch_mind') {
      const maxSeats = Math.max(2, Math.min(8, Math.round(Number(rawSettings?.maxSeats) || 4)));
      const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
      const drawTimeSec = Math.max(60, Math.min(90, Math.round(Number(rawSettings?.catchMindDrawTimeSec) || 75)));
      const lapCount: 1 | 2 = rawSettings?.catchMindLapCount === 2 ? 2 : 1;
      game = {
        gameType: 'catch_mind',
        state: createCatchMindState({
          roomId,
          hostId,
          roomName,
          maxSeats,
          ante,
          startingChips,
          turnTimeoutSec,
          rules: {
            drawTimeSec,
            lapCount,
            allowMultipleCorrect: Boolean(rawSettings?.catchMindAllowMultiple),
          },
          seats: Array.from({ length: maxSeats }, () => null),
        }),
      };
    } else if (gameType === 'indian_poker') {
      const maxSeats = Math.max(2, Math.min(6, Math.round(Number(rawSettings?.maxSeats) || 4)));
      const ante = Math.max(10, Math.min(100000, Math.round(Number(rawSettings?.ante) || 100)));
      game = {
        gameType: 'indian_poker',
        state: createIndianPokerState({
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
      originalHostId: hostId,
      game,
      clients: new Map(),
      seatTokens: new Map(),
      savedChipsByPlayerId: new Map(),
      clientSeqByScope: new Map(),
      chatMessages: [],
      turnTimer: null,
      botTimer: null,
      runoutTimer: null,
      nextHandTimer: null,
      lastActivityAt: Date.now(),
    };

    this.rooms.set(roomId, room);
    return room;
  }

  private clearRoomTimers(room: RoomInstance): void {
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

  private getRoomSeats(room: RoomInstance) {
    return room.game.state.seats;
  }

  private isRoomWaitingOrEnd(room: RoomInstance): boolean {
    const g = room.game;
    if (g.gameType === 'holdem') return g.state.street === 'WAITING' || g.state.street === 'SHOWDOWN';
    if (g.gameType === 'seven_poker' || g.gameType === 'indian_poker') {
      return g.state.phase === 'WAITING' || g.state.phase === 'SHOWDOWN';
    }
    if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
      return g.state.phase === 'WAITING' || (g.state.phase === 'SHOWDOWN' && !g.state.isRematch);
    }
    if (
      g.gameType === 'liars_dice' ||
      g.gameType === 'yacht_dice' ||
      g.gameType === 'bluemarble' ||
      g.gameType === 'skull_king' ||
      g.gameType === 'catch_mind'
    ) {
      return g.state.phase === 'WAITING' || g.state.phase === 'GAME_OVER';
    }
    return g.state.phase === 'WAITING' || g.state.phase === 'ROUND_END';
  }

  private addPlayerSeatToRoom(
    room: RoomInstance,
    playerId: string,
    name: string,
    isBot: boolean,
    botPersona?: BotPersona,
    preferredSeat?: number,
    initialChipsOverride?: number
  ): boolean {
    const seats = this.getRoomSeats(room);
    let targetIdx = -1;
    if (
      typeof preferredSeat === 'number' &&
      Number.isInteger(preferredSeat) &&
      preferredSeat >= 0 &&
      preferredSeat < seats.length &&
      seats[preferredSeat] === null
    ) {
      targetIdx = preferredSeat;
    } else {
      targetIdx = seats.findIndex((s) => s === null);
    }
    if (targetIdx === -1) return false;

    const inActiveHand = !this.isRoomWaitingOrEnd(room);
    const g = room.game;
    const defaultChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;
    const chips = initialChipsOverride !== undefined ? Math.max(0, Math.floor(initialChipsOverride)) : defaultChips;

    if (g.gameType === 'holdem') {
      const seat = makeHoldemSeat(targetIdx, playerId, name, chips, isBot, botPersona);
      if (inActiveHand) seat.folded = true;
      g.state.seats[targetIdx] = seat;
    } else if (g.gameType === 'blackjack') {
      g.state.seats[targetIdx] = makeBlackjackSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'onecard') {
      g.state.seats[targetIdx] = makeOneCardSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'seven_poker') {
      g.state.seats[targetIdx] = makeSevenSeat(targetIdx, playerId, name, chips, isBot, inActiveHand);
    } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
      g.state.seats[targetIdx] = makeSeotdaSeat(targetIdx, playerId, name, chips, isBot, inActiveHand);
    } else if (g.gameType === 'gostop') {
      g.state.seats[targetIdx] = makeGostopSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'liars_dice') {
      g.state.seats[targetIdx] = makeLiarsSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'yacht_dice') {
      g.state.seats[targetIdx] = makeYachtSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'president') {
      g.state.seats[targetIdx] = makePresidentSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'liar_game') {
      g.state.seats[targetIdx] = makeLiarSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'bluemarble') {
      g.state.seats[targetIdx] = makeMarbleSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'skull_king') {
      g.state.seats[targetIdx] = makeSkullKingSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'catch_mind') {
      g.state.seats[targetIdx] = makeCatchMindSeat(targetIdx, playerId, name, chips, isBot);
    } else if (g.gameType === 'indian_poker') {
      g.state.seats[targetIdx] = makeIndianPokerSeat(targetIdx, playerId, name, chips, isBot);
    } else {
      g.state.seats[targetIdx] = makeLexioSeat(targetIdx, playerId, name, chips, isBot);
    }
    return true;
  }

  private addBotToRoom(room: RoomInstance, preferredSeat?: number): boolean {
    const seats = this.getRoomSeats(room);
    const usedNames = new Set(seats.filter(Boolean).map((s) => s!.name));
    const candidate = BOT_ROSTER.find((b) => !usedNames.has(b.name)) ?? {
      name: `게스트 ${(Math.random() * 90 + 10).toFixed(0)} (AI)`,
      persona: 'BALANCED' as BotPersona,
    };
    const botId = `bot-${crypto.randomBytes(4).toString('hex')}`;
    const ok = this.addPlayerSeatToRoom(room, botId, candidate.name, true, candidate.persona, preferredSeat);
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

  private buildHoldemSnapshot(state: InternalGameState, room: RoomInstance, viewerPlayerId: string): AnyGameSnapshot {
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

  private buildSnapshotForPlayer(room: RoomInstance, viewerPlayerId: string): AnyGameSnapshot {
    const g = room.game;
    if (g.gameType === 'holdem') return this.buildHoldemSnapshot(g.state, room, viewerPlayerId);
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
    if (g.gameType === 'skull_king') {
      return buildSkullKingSnapshot(g.state, viewerPlayerId, room.chatMessages);
    }
    if (g.gameType === 'catch_mind') {
      return buildCatchMindSnapshot(g.state, viewerPlayerId, room.chatMessages);
    }
    if (g.gameType === 'indian_poker') {
      return buildIndianPokerSnapshot(g.state, viewerPlayerId, room.chatMessages);
    }
    throw new Error('Unknown game type');
  }

  private sendJson(ws: RealtimeSocket, payload: unknown): void {
    if (ws.readyState === WS_OPEN_STATE) {
      ws.send(JSON.stringify(payload));
    }
  }

  private broadcastState(room: RoomInstance): void {
    room.lastActivityAt = Date.now();
    for (const client of room.clients.values()) {
      const snapshot = this.buildSnapshotForPlayer(room, client.playerId);
      this.sendJson(client.ws, { type: 'state', snapshot });
    }
  }

  private broadcastCatchMindDraw(room: RoomInstance, op: CatchMindDrawOp): void {
    room.lastActivityAt = Date.now();
    const payload = JSON.stringify({ type: 'catch_mind_draw', op });
    for (const client of room.clients.values()) {
      if (client.ws.readyState === WS_OPEN_STATE) {
        client.ws.send(payload);
      }
    }
  }

  private broadcastReaction(room: RoomInstance, reaction: SeatReaction): void {
    for (const client of room.clients.values()) {
      this.sendJson(client.ws, { type: 'reaction', reaction });
    }
  }

  private broadcastThrow(
    room: RoomInstance,
    throwEvent: {
      id: string;
      playerId: string;
      fromSeatIndex: number;
      targetSeatIndex: number;
      propId: ThrowPropId;
      timestamp: number;
    }
  ): void {
    for (const client of room.clients.values()) {
      this.sendJson(client.ws, { type: 'throw_prop', throwEvent });
    }
  }

  private pushChat(room: RoomInstance, playerId: string, playerName: string, text: string, isSystem = false): void {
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

  private countPlayableWithChips(room: RoomInstance): number {
    const g = room.game;
    if (g.gameType === 'holdem') return getPlayableIndices(g.state.seats).length;
    return g.state.seats.filter((s) => Boolean(s && s.chips > 0)).length;
  }

  private hasBotRebuyNeeded(room: RoomInstance): boolean {
    return room.game.state.seats.some((s) => Boolean(s && s.isBot && s.chips <= 0));
  }

  private startNextHandWithBotRebuy(room: RoomInstance, carryOverRematch = false): void {
    this.clearRoomTimers(room);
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
    } else if (g.gameType === 'skull_king') {
      if (!startSkullKingMatch(g.state, rand).started) g.state.phase = 'WAITING';
    } else if (g.gameType === 'catch_mind') {
      if (!startCatchMindMatch(g.state, rand).started) g.state.phase = 'WAITING';
    } else if (g.gameType === 'indian_poker') {
      if (!startIndianPokerHand(g.state, rand).started) g.state.phase = 'WAITING';
    }

    this.broadcastState(room);
    this.scheduleNextStep(room);
  }

  private applyLiarsTimeoutFallback(state: LiarsDiceState, seatIndex: number): void {
    if (state.phase !== 'BIDDING' || state.currentTurnIndex !== seatIndex) return;
    if (state.currentBid) {
      const challengeRes = callLiarsChallenge(state, seatIndex);
      if (challengeRes.ok) {
        if (state.phase === 'BIDDING' && state.currentTurnIndex === seatIndex && !state.currentBid) {
          const bidRes = placeLiarsBid(state, seatIndex, 1, 2);
          if (!bidRes.ok) forfeitLiarsSeat(state, seatIndex);
        }
        return;
      }
      const move = decideLiarsBotMove(state, seatIndex);
      const retryRes =
        move.type === 'bid'
          ? placeLiarsBid(state, seatIndex, move.quantity, move.face)
          : callLiarsChallenge(state, seatIndex);
      if (!retryRes.ok) {
        forfeitLiarsSeat(state, seatIndex);
      }
      return;
    }

    const openRes = placeLiarsBid(state, seatIndex, 1, 2);
    if (!openRes.ok) {
      forfeitLiarsSeat(state, seatIndex);
    }
  }

  private scheduleNextStep(room: RoomInstance): void {
    this.clearRoomTimers(room);
    const g = room.game;
    if (g.state.paused) return;

    const disconnectDelay = Math.max(50, this.disconnectTurnTimeoutMs);

    // 1. HOLDEM
    if (g.gameType === 'holdem') {
      const { state } = g;
      if (state.street === 'SHOWDOWN') {
        if (getPlayableIndices(state.seats).length >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.street === 'WAITING') return;
      if (state.currentTurnIndex === -1) {
        room.runoutTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused) return;
          advanceStreet(state);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 950);
        return;
      }
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const dec = decideBotAction(state, activeSeat.seatIndex);
          applyPlayerAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 600 + crypto.randomInt(480));
        return;
      }
      if (state.settings.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const valid = getValidActions(state, activeSeat.seatIndex);
          if (!valid) return;
          applyPlayerAction(state, activeSeat.seatIndex, valid.canCheck ? 'CHECK' : 'FOLD');
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.settings.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const valid = getValidActions(state, activeSeat.seatIndex);
            if (!valid) return;
            applyPlayerAction(state, activeSeat.seatIndex, valid.canCheck ? 'CHECK' : 'FOLD');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else if (state.turnDeadline !== null) {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 2. SEVEN POKER
    if (g.gameType === 'seven_poker') {
      const { state } = g;
      if (state.phase === 'SHOWDOWN') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'CHOICE') {
        const pendingBot = state.seats.find((s) => s && !s.folded && !s.choiceDone && s.isBot);
        if (pendingBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'CHOICE') return;
            const pick = autoPickSevenChoice(pendingBot);
            submitSevenPokerChoice(state, pendingBot.seatIndex, pick.discardIndex, pick.openIndex);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 550);
          return;
        }
        const pendingHumans = state.seats.filter((s) => s && !s.folded && !s.choiceDone && !s.isBot);
        if (pendingHumans.length > 0 && state.turnTimeoutSec > 0) {
          const timeoutMs = Math.max(15000, state.turnTimeoutSec * 1000);
          state.turnDeadline = state.turnDeadline ?? Date.now() + timeoutMs;
          const remaining = Math.max(50, state.turnDeadline - Date.now());
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'CHOICE') return;
            for (const s of state.seats) {
              if (s && !s.folded && !s.choiceDone) {
                const pick = autoPickSevenChoice(s);
                submitSevenPokerChoice(state, s.seatIndex, pick.discardIndex, pick.openIndex);
              }
            }
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, remaining);
        } else if (state.turnTimeoutSec === 0) {
          const disconnectedPending = pendingHumans.filter((s) => s && !s.connected);
          if (disconnectedPending.length > 0) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'CHOICE') return;
              for (const s of state.seats) {
                if (s && !s.folded && !s.choiceDone && !s.isBot && !s.connected) {
                  const pick = autoPickSevenChoice(s);
                  submitSevenPokerChoice(state, s.seatIndex, pick.discardIndex, pick.openIndex);
                }
              }
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
        return;
      }

      if (state.currentTurnIndex === -1) {
        room.runoutTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused) return;
          advanceSevenStreet(state);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 900);
        return;
      }
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const dec = decideSevenBotAction(state, activeSeat.seatIndex);
          applySevenPokerAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 620 + crypto.randomInt(420));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const nextCheck = state.currentBet === activeSeat.betThisRound;
          applySevenPokerAction(state, activeSeat.seatIndex, nextCheck ? 'CHECK' : 'FOLD');
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const nextCheck = state.currentBet === activeSeat.betThisRound;
            applySevenPokerAction(state, activeSeat.seatIndex, nextCheck ? 'CHECK' : 'FOLD');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 3. SEOTDA (2 & 3 card)
    if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
      const { state } = g;
      if (state.phase === 'SHOWDOWN') {
        if (state.isRematch) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room, true);
          }, 2800);
        } else if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room, false);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'PICK_2') {
        const pendingHumans = state.seats.filter((s) => s && !s.folded && !s.chosenIndices && !s.isBot);
        if (pendingHumans.length > 0 && state.turnTimeoutSec > 0) {
          const remaining = state.turnDeadline ? Math.max(50, state.turnDeadline - Date.now()) : 20000;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'PICK_2') return;
            for (const s of state.seats) {
              if (s && !s.folded && !s.chosenIndices && s.cards.length === 3) {
                const best = pickBestSeotdaPairFrom3(s.cards);
                submitSeotdaPick2(state, s.seatIndex, best.indices);
              }
            }
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, remaining);
        } else if (state.turnTimeoutSec === 0) {
          const disconnectedPending = pendingHumans.filter((s) => s && !s.connected);
          if (disconnectedPending.length > 0) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'PICK_2') return;
              for (const s of state.seats) {
                if (s && !s.folded && !s.chosenIndices && !s.isBot && !s.connected && s.cards.length === 3) {
                  const best = pickBestSeotdaPairFrom3(s.cards);
                  submitSeotdaPick2(state, s.seatIndex, best.indices);
                }
              }
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
        return;
      }
      const activeSeat = state.currentTurnIndex >= 0 ? state.seats[state.currentTurnIndex] : null;
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const dec = decideSeotdaBotAction(state, activeSeat.seatIndex);
          applySeotdaAction(state, activeSeat.seatIndex, dec.action, dec.raiseTo);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 650 + crypto.randomInt(420));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const canCheck = state.currentBet === activeSeat.betThisRound;
          applySeotdaAction(state, activeSeat.seatIndex, canCheck ? 'CHECK' : 'FOLD');
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const canCheck = state.currentBet === activeSeat.betThisRound;
            applySeotdaAction(state, activeSeat.seatIndex, canCheck ? 'CHECK' : 'FOLD');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 4. GO-STOP
    if (g.gameType === 'gostop') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        g.turnDeadline = null;
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.turnSeatIndex < 0) return;
      const activeSeat = state.seats[state.turnSeatIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        g.turnDeadline = null;
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.turnSeatIndex !== activeSeat.seatIndex) return;
          decideGostopBotMove(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 680 + crypto.randomInt(360));
        return;
      }
      const timeoutMs = activeSeat.connected ? 35000 : disconnectDelay;
      g.turnDeadline = Date.now() + timeoutMs;
      room.turnTimer = setTimeout(() => {
        if (!this.rooms.has(room.roomId) || state.paused || state.turnSeatIndex !== activeSeat.seatIndex) return;
        decideGostopBotMove(state, activeSeat.seatIndex);
        this.broadcastState(room);
        this.scheduleNextStep(room);
      }, timeoutMs);
      return;
    }

    // 5. LIAR'S DICE
    if (g.gameType === 'liars_dice') {
      const { state } = g;
      if (state.phase === 'GAME_OVER') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'REVEAL') {
        room.runoutTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'REVEAL') return;
          startNextLiarsRound(state, (max) => crypto.randomInt(max));
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 4200);
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const move = decideLiarsBotMove(state, activeSeat.seatIndex);
          const res =
            move.type === 'liar'
              ? callLiarsChallenge(state, activeSeat.seatIndex)
              : placeLiarsBid(state, activeSeat.seatIndex, move.quantity, move.face);
          if (!res.ok) {
            this.applyLiarsTimeoutFallback(state, activeSeat.seatIndex);
          }
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 750 + crypto.randomInt(420));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          this.applyLiarsTimeoutFallback(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            this.applyLiarsTimeoutFallback(state, activeSeat.seatIndex);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 6. YACHT DICE
    if (g.gameType === 'yacht_dice') {
      const { state } = g;
      if (state.phase === 'GAME_OVER') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const rand = (max: number) => crypto.randomInt(max);
          const dec = decideYachtBotAction(state, activeSeat.seatIndex);
          if (dec.type === 'reroll') {
            state.held = dec.held;
            rollYachtDice(state, activeSeat.seatIndex, rand);
          } else {
            selectYachtCategory(state, activeSeat.seatIndex, dec.category, rand);
          }
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 650 + crypto.randomInt(360));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const openCat = YACHT_CATEGORIES.find((c) => typeof activeSeat.scores[c.id] !== 'number')?.id ?? 'choice';
          selectYachtCategory(state, activeSeat.seatIndex, openCat, (max) => crypto.randomInt(max));
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const openCat = YACHT_CATEGORIES.find((c) => typeof activeSeat.scores[c.id] !== 'number')?.id ?? 'choice';
            selectYachtCategory(state, activeSeat.seatIndex, openCat, (max) => crypto.randomInt(max));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 7. PRESIDENT / DALMUTI
    if (g.gameType === 'president') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const move = decidePresidentBotMove(state, activeSeat.seatIndex);
          if (move.type === 'play') playPresidentCards(state, activeSeat.seatIndex, move.cardIds);
          else passPresidentTurn(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 620 + crypto.randomInt(380));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          if (state.currentTrick) {
            passPresidentTurn(state, activeSeat.seatIndex);
          } else {
            const move = decidePresidentBotMove(state, activeSeat.seatIndex);
            if (move.type === 'play') playPresidentCards(state, activeSeat.seatIndex, move.cardIds);
          }
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            if (state.currentTrick) {
              passPresidentTurn(state, activeSeat.seatIndex);
            } else {
              const move = decidePresidentBotMove(state, activeSeat.seatIndex);
              if (move.type === 'play') playPresidentCards(state, activeSeat.seatIndex, move.cardIds);
            }
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 8. LEXIO
    if (g.gameType === 'lexio') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const move = decideLexioBotMove(state, activeSeat.seatIndex);
          if (move.type === 'play') playLexioTiles(state, activeSeat.seatIndex, move.tileIds);
          else passLexioTurn(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 650 + crypto.randomInt(350));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          if (state.currentTrick) {
            passLexioTurn(state, activeSeat.seatIndex);
          } else {
            const move = decideLexioBotMove(state, activeSeat.seatIndex);
            if (move.type === 'play') playLexioTiles(state, activeSeat.seatIndex, move.tileIds);
          }
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            if (state.currentTrick) {
              passLexioTurn(state, activeSeat.seatIndex);
            } else {
              const move = decideLexioBotMove(state, activeSeat.seatIndex);
              if (move.type === 'play') playLexioTiles(state, activeSeat.seatIndex, move.tileIds);
            }
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 9. BLACKJACK
    if (g.gameType === 'blackjack') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'BETTING') {
        const pendingBot = state.seats.find((s) => s && s.inRound && s.isBot && !s.betConfirmed);
        if (pendingBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BETTING') return;
            const mult = Math.random() < 0.25 ? 2 : 1;
            confirmBlackjackBet(state, pendingBot.seatIndex, Math.min(pendingBot.chips, state.ante * mult));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 420);
          return;
        }
        if (state.turnTimeoutSec > 0 && state.turnDeadline) {
          const remaining = Math.max(50, state.turnDeadline - Date.now());
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BETTING') return;
            forceConfirmAllPendingBets(state);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, remaining);
        } else if (state.turnTimeoutSec === 0) {
          const disconnectedBettors = state.seats.filter(
            (s) => s && s.inRound && !s.isBot && !s.betConfirmed && !s.connected
          );
          if (disconnectedBettors.length > 0) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BETTING') return;
              for (const s of state.seats) {
                if (s && s.inRound && !s.isBot && !s.betConfirmed && !s.connected) {
                  confirmBlackjackBet(state, s.seatIndex, Math.min(s.chips, state.ante));
                }
              }
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
        return;
      }
      if (state.phase === 'PLAYING' && state.currentTurnIndex >= 0) {
        const activeSeat = state.seats[state.currentTurnIndex];
        if (!activeSeat) return;
        if (activeSeat.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const act = chooseBlackjackBotAction(state, activeSeat.seatIndex);
            applyBlackjackAction(state, activeSeat.seatIndex, act);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 620 + crypto.randomInt(360));
          return;
        }
        if (state.turnTimeoutSec > 0 && state.turnDeadline) {
          const remaining = Math.max(50, state.turnDeadline - Date.now());
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            applyBlackjackAction(state, activeSeat.seatIndex, 'STAND');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, remaining);
        } else if (state.turnTimeoutSec === 0) {
          if (!activeSeat.connected) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
              applyBlackjackAction(state, activeSeat.seatIndex, 'STAND');
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
      }
      return;
    }

    // 10. ONE CARD
    if (g.gameType === 'onecard') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'SUIT_PICK') {
        const picker = state.seats[state.pendingSuitSeatIndex];
        if (picker?.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'SUIT_PICK') return;
            const act = chooseOneCardBotAction(state, picker.seatIndex);
            pickOneCardSuit(state, picker.seatIndex, act.type === 'SUIT' ? act.suit : 's');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 550);
          return;
        }
        if (state.turnDeadline) {
          const delay = picker && !picker.connected && state.turnTimeoutSec === 0 ? disconnectDelay : Math.max(50, state.turnDeadline - Date.now());
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'SUIT_PICK') return;
            pickOneCardSuit(state, state.pendingSuitSeatIndex, 's');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, delay);
        }
        return;
      }
      const activeSeat = state.currentTurnIndex >= 0 ? state.seats[state.currentTurnIndex] : null;
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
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
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 650 + crypto.randomInt(350));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          drawOneCardAction(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            drawOneCardAction(state, activeSeat.seatIndex);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 11. LIAR GAME
    if (g.gameType === 'liar_game') {
      const { state } = g;
      if (state.phase === 'ROUND_END') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'WORD_CHECK') {
        if (state.turnDeadline) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'WORD_CHECK') return;
            beginHintingPhase(state);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, Math.max(50, state.turnDeadline - Date.now()));
        }
        return;
      }
      if (state.phase === 'HINTING' && state.currentTurnIndex >= 0) {
        const activeSeat = state.seats[state.currentTurnIndex];
        if (!activeSeat) return;
        if (activeSeat.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            submitLiarHint(state, activeSeat.seatIndex, generateLiarBotHint(state, activeSeat.seatIndex));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 780 + crypto.randomInt(420));
          return;
        }
        if (state.turnTimeoutSec > 0 && state.turnDeadline) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            submitLiarHint(state, activeSeat.seatIndex, generateLiarBotHint(state, activeSeat.seatIndex));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, Math.max(50, state.turnDeadline - Date.now()));
        } else if (state.turnTimeoutSec === 0) {
          if (!activeSeat.connected) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
              submitLiarHint(state, activeSeat.seatIndex, generateLiarBotHint(state, activeSeat.seatIndex));
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
        return;
      }
      if (state.phase === 'VOTING') {
        const pendingBot = state.seats.find((s) => s && s.inRound && s.isBot && s.votedTargetIndex === null);
        if (pendingBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'VOTING') return;
            castLiarVote(state, pendingBot.seatIndex, chooseLiarBotVote(state, pendingBot.seatIndex));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 520 + crypto.randomInt(300));
          return;
        }
        if (state.turnDeadline) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'VOTING') return;
            forceResolveVoting(state);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, Math.max(50, state.turnDeadline - Date.now()));
        }
        return;
      }
      if (state.phase === 'LIAR_GUESS') {
        const liar = state.seats[state.liarSeatIndex];
        if (liar?.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'LIAR_GUESS') return;
            submitLiarFinalGuess(state, liar.seatIndex, chooseLiarBotGuess(state));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 1200);
          return;
        }
        if (state.turnDeadline) {
          const delay = liar && !liar.connected && state.turnTimeoutSec === 0 ? disconnectDelay : Math.max(50, state.turnDeadline - Date.now());
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'LIAR_GUESS') return;
            submitLiarFinalGuess(state, state.liarSeatIndex, chooseLiarBotGuess(state));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, delay);
        }
      }
      return;
    }

    // 12. BLUE MARBLE
    if (g.gameType === 'bluemarble') {
      const { state } = g;
      if (state.phase === 'GAME_OVER') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          chooseMarbleBotAction(state, activeSeat.seatIndex);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 720 + crypto.randomInt(380));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          if (state.phase === 'ROLL_DICE') rollMarbleDice(state, activeSeat.seatIndex, false);
          else if (state.phase === 'BUY_OR_BUILD') applyMarbleBuyOrBuild(state, activeSeat.seatIndex, 0);
          else if (state.phase === 'GOLDEN_KEY_MODAL') resolveMarbleGoldenKey(state, activeSeat.seatIndex);
          else if (state.phase === 'WORLD_TRAVEL') applyMarbleWorldTravel(state, activeSeat.seatIndex, 0);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, Math.max(50, state.turnDeadline - Date.now()));
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            if (state.phase === 'ROLL_DICE') rollMarbleDice(state, activeSeat.seatIndex, false);
            else if (state.phase === 'BUY_OR_BUILD') applyMarbleBuyOrBuild(state, activeSeat.seatIndex, 0);
            else if (state.phase === 'GOLDEN_KEY_MODAL') resolveMarbleGoldenKey(state, activeSeat.seatIndex);
            else if (state.phase === 'WORLD_TRAVEL') applyMarbleWorldTravel(state, activeSeat.seatIndex, 0);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
      return;
    }

    // 13. SKULL KING
    if (g.gameType === 'skull_king') {
      const { state } = g;
      if (state.phase === 'GAME_OVER') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'ROUND_END') {
        room.runoutTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'ROUND_END') return;
          startNextSkullKingRound(state, (max) => crypto.randomInt(max));
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 3000);
        return;
      }
      if (state.phase === 'BIDDING') {
        const pendingBot = state.seats.find((s) => s && s.inRound && s.isBot && s.bid === null);
        if (pendingBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BIDDING') return;
            submitSkullKingBid(state, pendingBot.seatIndex, decideSkullKingBotBid(state, pendingBot.seatIndex));
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 360 + crypto.randomInt(260));
          return;
        }
        if (state.turnTimeoutSec > 0 && state.turnDeadline) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BIDDING') return;
            forceSubmitPendingSkullKingBids(state);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, Math.max(50, state.turnDeadline - Date.now()));
        } else if (state.turnTimeoutSec === 0) {
          const disconnectedBidders = state.seats.filter(
            (s) => s && s.inRound && !s.isBot && s.bid === null && !s.connected
          );
          if (disconnectedBidders.length > 0) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'BIDDING') return;
              for (const s of state.seats) {
                if (s && s.inRound && !s.isBot && s.bid === null && !s.connected) {
                  submitSkullKingBid(state, s.seatIndex, decideSkullKingBotBid(state, s.seatIndex));
                }
              }
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
        return;
      }
      if (state.phase === 'PLAYING' && state.currentTurnIndex >= 0) {
        const activeSeat = state.seats[state.currentTurnIndex];
        if (!activeSeat) return;
        if (activeSeat.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const cardId = decideSkullKingBotCard(state, activeSeat.seatIndex);
            if (cardId) playSkullKingCard(state, activeSeat.seatIndex, cardId);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 560 + crypto.randomInt(340));
          return;
        }
        if (state.turnTimeoutSec > 0 && state.turnDeadline) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const cardId = decideSkullKingBotCard(state, activeSeat.seatIndex);
            if (cardId) playSkullKingCard(state, activeSeat.seatIndex, cardId);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, Math.max(50, state.turnDeadline - Date.now()));
        } else if (state.turnTimeoutSec === 0) {
          if (!activeSeat.connected) {
            state.turnDeadline = Date.now() + disconnectDelay;
            room.turnTimer = setTimeout(() => {
              if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
              const cardId = decideSkullKingBotCard(state, activeSeat.seatIndex);
              if (cardId) playSkullKingCard(state, activeSeat.seatIndex, cardId);
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }, disconnectDelay);
          } else {
            state.turnDeadline = null;
          }
        }
      }
      return;
    }

    // 14. CATCH MIND
    if (g.gameType === 'catch_mind') {
      const { state } = g;
      if (state.phase === 'GAME_OVER') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING') return;
      if (state.phase === 'ROUND_END') {
        room.runoutTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'ROUND_END') return;
          startNextCatchMindRound(state, (max) => crypto.randomInt(max));
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 3200);
        return;
      }
      const drawerSeat = state.seats[state.drawerSeatIndex];
      const drawerDisconnectDelay = Math.min(disconnectDelay, 20_000);
      if (state.phase === 'WORD_SELECT') {
        if (drawerSeat && !drawerSeat.isBot && !drawerSeat.connected) {
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'WORD_SELECT') return;
            finishCatchMindRound(state, 'drawer_disconnected');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, drawerDisconnectDelay);
          return;
        }
        if (drawerSeat?.isBot) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'WORD_SELECT') return;
            selectCatchMindWord(state, drawerSeat.seatIndex, 0);
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, 550);
          return;
        }
        const remaining = state.turnDeadline ? Math.max(50, state.turnDeadline - Date.now()) : 10_000;
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'WORD_SELECT') return;
          if (state.drawerSeatIndex >= 0 && state.wordChoices.length > 0) {
            selectCatchMindWord(state, state.drawerSeatIndex, 0);
          } else {
            finishCatchMindRound(state, 'timeout');
          }
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
        return;
      }
      if (state.phase === 'DRAWING') {
        if (drawerSeat && !drawerSeat.isBot && !drawerSeat.connected) {
          const remainingTotal = state.turnDeadline ? Math.max(50, state.turnDeadline - Date.now()) : drawerDisconnectDelay;
          const waitMs = Math.min(remainingTotal, drawerDisconnectDelay);
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'DRAWING') return;
            const currentDrawer = state.seats[state.drawerSeatIndex];
            if (currentDrawer && !currentDrawer.connected) {
              finishCatchMindRound(state, 'drawer_disconnected');
              this.broadcastState(room);
              this.scheduleNextStep(room);
            } else {
              this.scheduleNextStep(room);
            }
          }, waitMs);
          return;
        }

        const now = Date.now();
        if (advanceCatchMindHints(state, now).changed) {
          this.broadcastState(room);
        }
        if (state.turnDeadline) {
          const remaining = state.turnDeadline - now;
          if (remaining <= 0) {
            finishCatchMindRound(state, 'timeout');
            this.broadcastState(room);
            this.scheduleNextStep(room);
            return;
          }
          let nextWait = remaining;
          if (state.hintLevel < 1 && remaining > 30_000) nextWait = remaining - 30_000;
          else if (state.hintLevel < 2 && remaining > 15_000) nextWait = remaining - 15_000;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'DRAWING') return;
            const t = Date.now();
            if (state.turnDeadline && t >= state.turnDeadline) {
              finishCatchMindRound(state, 'timeout');
              this.broadcastState(room);
              this.scheduleNextStep(room);
            } else {
              advanceCatchMindHints(state, t);
              this.broadcastState(room);
              this.scheduleNextStep(room);
            }
          }, Math.max(50, nextWait));
        }

        // Gentle AI bot guessing during active drawing
        const botGuessers = state.seats.filter(
          (s) => Boolean(s && s.inRound && s.isBot && s.seatIndex !== state.drawerSeatIndex && !s.guessedThisRound)
        );
        if (botGuessers.length > 0 && state.strokes.length >= 1) {
          room.botTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.phase !== 'DRAWING') return;
            const pick = botGuessers[crypto.randomInt(botGuessers.length)];
            if (!pick) return;
            const guess = chooseCatchMindBotGuess(state, pick.seatIndex, (n) => crypto.randomInt(n));
            const res = submitCatchMindGuess(state, pick.seatIndex, guess);
            if (res.matched) {
              this.pushChat(room, 'system', '시스템', `🎉 ${pick.name}님 정답! (+${res.pointsAwarded ?? 0}점)`, true);
              this.clearRoomTimers(room);
              this.broadcastState(room);
              this.scheduleNextStep(room);
            } else if (!res.blocked && !catchMindTextContainsWord(guess, state.currentWord)) {
              this.pushChat(room, pick.playerId, pick.name, guess, false);
              this.broadcastState(room);
              this.scheduleNextStep(room);
            } else {
              this.scheduleNextStep(room);
            }
          }, 4200 + crypto.randomInt(2600));
        }
      }
      return;
    }

    // 15. INDIAN POKER
    if (g.gameType === 'indian_poker') {
      const { state } = g;
      if (state.phase === 'SHOWDOWN') {
        if (this.countPlayableWithChips(room) >= 2 || this.hasBotRebuyNeeded(room)) {
          room.nextHandTimer = setTimeout(() => {
            if (this.rooms.has(room.roomId) && !state.paused) this.startNextHandWithBotRebuy(room);
          }, this.roundEndAutoNextMs);
        }
        return;
      }
      if (state.phase === 'WAITING' || state.currentTurnIndex < 0) return;
      const activeSeat = state.seats[state.currentTurnIndex];
      if (!activeSeat) return;
      if (activeSeat.isBot) {
        room.botTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const dec = decideIndianPokerBotAction(state, activeSeat.seatIndex, (n) => crypto.randomInt(n));
          applyIndianPokerAction(state, activeSeat.seatIndex, dec.action, dec.amount);
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, 620 + crypto.randomInt(380));
        return;
      }
      if (state.turnTimeoutSec > 0 && state.turnDeadline) {
        const remaining = Math.max(50, state.turnDeadline - Date.now());
        room.turnTimer = setTimeout(() => {
          if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
          const canCheck = state.currentBet === activeSeat.currentBet;
          applyIndianPokerAction(state, activeSeat.seatIndex, canCheck ? 'CHECK' : 'FOLD');
          this.broadcastState(room);
          this.scheduleNextStep(room);
        }, remaining);
      } else if (state.turnTimeoutSec === 0) {
        if (!activeSeat.connected) {
          state.turnDeadline = Date.now() + disconnectDelay;
          room.turnTimer = setTimeout(() => {
            if (!this.rooms.has(room.roomId) || state.paused || state.currentTurnIndex !== activeSeat.seatIndex) return;
            const canCheck = state.currentBet === activeSeat.currentBet;
            applyIndianPokerAction(state, activeSeat.seatIndex, canCheck ? 'CHECK' : 'FOLD');
            this.broadcastState(room);
            this.scheduleNextStep(room);
          }, disconnectDelay);
        } else {
          state.turnDeadline = null;
        }
      }
    }
  }

  private forfeitSeatAcrossGames(
    room: RoomInstance,
    seatIdx: number,
    onBeforeClear?: (seatChips: number) => void
  ): void {
    const g = room.game;
    if (g.gameType === 'holdem') {
      forfeitSeatInActiveHand(g.state, seatIdx);
    } else if (g.gameType === 'blackjack') {
      forfeitBlackjackSeat(g.state, seatIdx);
    } else if (g.gameType === 'onecard') {
      forfeitOneCardSeat(g.state, seatIdx);
    } else if (g.gameType === 'seven_poker') {
      forfeitSevenPokerSeat(g.state, seatIdx);
    } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
      forfeitSeotdaSeat(g.state, seatIdx);
    } else if (g.gameType === 'gostop') {
      forfeitGostopSeat(g.state, seatIdx);
    } else if (g.gameType === 'liars_dice') {
      forfeitLiarsSeat(g.state, seatIdx);
    } else if (g.gameType === 'yacht_dice') {
      forfeitYachtSeat(g.state, seatIdx, (max) => crypto.randomInt(max));
    } else if (g.gameType === 'president') {
      forfeitPresidentSeat(g.state, seatIdx);
    } else if (g.gameType === 'lexio') {
      forfeitLexioSeat(g.state, seatIdx);
    } else if (g.gameType === 'liar_game') {
      forfeitLiarSeat(g.state, seatIdx);
    } else if (g.gameType === 'bluemarble') {
      forfeitMarbleSeat(g.state, seatIdx);
    } else if (g.gameType === 'skull_king') {
      forfeitSkullKingSeat(g.state, seatIdx);
    } else if (g.gameType === 'catch_mind') {
      forfeitCatchMindSeat(g.state, seatIdx);
    } else if (g.gameType === 'indian_poker') {
      forfeitIndianPokerSeat(g.state, seatIdx);
    }

    const remainingSeat = g.state.seats[seatIdx];
    if (onBeforeClear && remainingSeat) {
      onBeforeClear(remainingSeat.chips);
    }
    g.state.seats[seatIdx] = null;
  }

  private findPlayerIdBySeatToken(room: RoomInstance, candidateToken: string): string | null {
    if (!candidateToken) return null;
    for (const [playerId, token] of room.seatTokens.entries()) {
      if (tokensEqual(token, candidateToken)) {
        return playerId;
      }
    }
    return null;
  }

  private supersedeExistingConnection(room: RoomInstance, playerId: string, newConn: ClientConn): void {
    const prevConn = room.clients.get(playerId);
    if (prevConn && prevConn !== newConn) {
      prevConn.roomId = null;
      this.connections.delete(prevConn);
      try {
        prevConn.ws.close(4001, 'Superseded by new session');
      } catch {
        // ignore close failure
      }
    }
  }

  private detachFromPreviousRoom(conn: ClientConn): void {
    if (!conn.roomId) return;
    const prevRoom = this.rooms.get(conn.roomId);
    if (prevRoom && prevRoom.clients.get(conn.playerId) === conn) {
      prevRoom.clients.delete(conn.playerId);
      const seat = this.getRoomSeats(prevRoom).find((s) => s?.playerId === conn.playerId);
      if (seat) seat.connected = false;
      if (prevRoom.game.state.hostId === conn.playerId) {
        const nextHuman = Array.from(prevRoom.clients.values())[0];
        if (nextHuman) prevRoom.game.state.hostId = nextHuman.playerId;
      }
      this.broadcastState(prevRoom);
      this.scheduleNextStep(prevRoom);
    }
    conn.roomId = null;
  }

  private handleDisconnect(conn: ClientConn): void {
    if (!this.connections.has(conn)) return;
    this.connections.delete(conn);
    if (!conn.roomId) return;
    const room = this.rooms.get(conn.roomId);
    if (!room) return;

    // Only delete if conn is STILL the registered active connection for this playerId
    if (room.clients.get(conn.playerId) !== conn) return;

    room.clients.delete(conn.playerId);
    const seat = this.getRoomSeats(room).find((s) => s?.playerId === conn.playerId);
    if (seat) seat.connected = false;

    if (room.game.state.hostId === conn.playerId) {
      const nextHuman = Array.from(room.clients.values())[0];
      if (nextHuman) room.game.state.hostId = nextHuman.playerId;
    }

    this.broadcastState(room);
    this.scheduleNextStep(room);
  }

  private isDuplicateClientSeq(conn: ClientConn, msg: Record<string, unknown>, room?: RoomInstance): boolean {
    if (msg.clientSeq === undefined || msg.clientSeq === null) return false;
    const seq = Number(msg.clientSeq);
    if (!Number.isFinite(seq) || seq <= 0) return false;
    const scopeId =
      typeof msg.clientInstanceId === 'string' && msg.clientInstanceId.trim()
        ? msg.clientInstanceId.trim().slice(0, 48)
        : conn.connId;
    const seqMap = room ? room.clientSeqByScope : conn.preRoomSeqByScope;
    const lastSeq = seqMap.get(scopeId) ?? 0;
    if (seq <= lastSeq) return true;
    seqMap.set(scopeId, seq);
    if (seqMap.size > 200) {
      const firstKey = seqMap.keys().next().value;
      if (firstKey !== undefined) seqMap.delete(firstKey);
    }
    return false;
  }

  private handleRawMessage(conn: ClientConn, raw: string | Buffer | ArrayBuffer | Buffer[]): void {
    conn.isAlive = true;

    if (getRawByteLength(raw) > this.maxPayloadBytes) {
      this.sendJson(conn.ws, {
        type: 'error',
        message: '메시지 크기가 허용 한도(16KB)를 초과했습니다.',
      });
      return;
    }

    const now = Date.now();
    conn.rateTimestamps = conn.rateTimestamps.filter((ts) => now - ts < 1000);
    if (conn.rateTimestamps.length >= this.maxMessagesPerSec) {
      if (now - conn.lastRateErrorAt >= 1000) {
        conn.lastRateErrorAt = now;
        this.sendJson(conn.ws, {
          type: 'error',
          message: '요청이 너무 빠릅니다. 잠시 후 다시 시도하세요.',
        });
      }
      return;
    }
    conn.rateTimestamps.push(now);

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawToUtf8(raw)) as Record<string, unknown>;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    const type = String(msg.type || '');
    if (type === 'ping') {
      this.sendJson(conn.ws, { type: 'pong' });
      return;
    }

    const currentRoom = conn.roomId ? this.rooms.get(conn.roomId) : undefined;
    if (this.isDuplicateClientSeq(conn, msg, currentRoom)) {
      return;
    }

    const { ws } = conn;

    if (type === 'create_room') {
      this.detachFromPreviousRoom(conn);
      const gameType = parseGameType(msg.gameType);
      const playerId = generatePlayerId();
      const seatToken = generateSeatToken();
      const playerName = String(msg.playerName || '호스트').trim().slice(0, 18) || '호스트';
      const rawSettings = (msg.settings as CreateRoomPayload['settings']) || {};
      const room = this.createRoomInstance(gameType, playerId, rawSettings);
      const maxSeats = room.game.state.seats.length;
      const initialBots = Math.max(0, Math.min(maxSeats - 1, Math.round(Number(msg.initialBots) || 0)));

      room.seatTokens.set(playerId, seatToken);
      conn.playerId = playerId;
      conn.playerName = playerName;
      conn.roomId = room.roomId;
      room.clients.set(playerId, conn);

      this.addPlayerSeatToRoom(room, playerId, playerName, false, undefined, 0);
      for (let i = 0; i < initialBots; i++) {
        this.addBotToRoom(room);
      }
      this.pushChat(
        room,
        'system',
        '딜러',
        `${playerName}님이 ${getGameMeta(gameType).titleKo} 방(${room.roomId})을 개설했습니다.`,
        true
      );
      this.sendJson(ws, { type: 'session', roomId: room.roomId, playerId, seatToken });
      this.broadcastState(room);
      return;
    }

    if (type === 'quick_practice') {
      this.detachFromPreviousRoom(conn);
      const gameType = parseGameType(msg.gameType);
      const playerId = generatePlayerId();
      const seatToken = generateSeatToken();
      const playerName = String(msg.playerName || '나 (Player)').trim().slice(0, 18) || '나 (Player)';
      const meta = getGameMeta(gameType);
      const room = this.createRoomInstance(gameType, playerId, {
        roomName: `${meta.titleKo} · 라스베가스 VIP`,
        maxSeats: meta.defaultSeats,
        startingChips: meta.defaultStartingChips,
        ante: meta.defaultAnteOrBB,
        pointValue: meta.defaultAnteOrBB,
        smallBlind: 50,
        bigBlind: 100,
        turnTimeoutSec: 30,
      });

      room.seatTokens.set(playerId, seatToken);
      conn.playerId = playerId;
      conn.playerName = playerName;
      conn.roomId = room.roomId;
      room.clients.set(playerId, conn);

      this.addPlayerSeatToRoom(room, playerId, playerName, false, undefined, 0);
      const totalSeats = room.game.state.seats.length;
      for (let i = 1; i < totalSeats; i++) {
        this.addBotToRoom(room, i);
      }
      this.pushChat(
        room,
        'system',
        '딜러',
        `${meta.titleKo} 테이블이 시작되었습니다. 방 코드로 친구도 바로 초대할 수 있습니다.`,
        true
      );
      this.sendJson(ws, { type: 'session', roomId: room.roomId, playerId, seatToken });
      this.startNextHandWithBotRebuy(room);
      return;
    }

    if (type === 'join_room') {
      const roomId = String(msg.roomId || '').toUpperCase().trim();
      const playerName = String(msg.playerName || '플레이어').trim().slice(0, 18) || '플레이어';
      const room = this.rooms.get(roomId);
      if (!room) {
        this.sendJson(ws, {
          type: 'error',
          code: 'ROOM_NOT_FOUND',
          message: `방 코드 '${roomId}'를 찾을 수 없습니다.`,
        });
        return;
      }

      if (conn.roomId && conn.roomId !== roomId) {
        this.detachFromPreviousRoom(conn);
      }

      // Authenticate strictly by server-issued seatToken; never trust client msg.playerId.
      const providedToken = typeof msg.seatToken === 'string' ? msg.seatToken.trim() : '';
      const matchedPlayerId = this.findPlayerIdBySeatToken(room, providedToken);

      let playerId: string;
      let seatToken: string;

      if (matchedPlayerId) {
        playerId = matchedPlayerId;
        seatToken = room.seatTokens.get(matchedPlayerId) || providedToken;
        this.supersedeExistingConnection(room, playerId, conn);
      } else {
        playerId = generatePlayerId();
        seatToken = generateSeatToken();
        room.seatTokens.set(playerId, seatToken);
      }

      conn.playerId = playerId;
      conn.playerName = playerName;
      conn.roomId = roomId;
      room.clients.set(playerId, conn);

      const existing = this.getRoomSeats(room).find((s) => s?.playerId === playerId);
      if (existing) {
        existing.connected = true;
        existing.name = playerName;
      } else if (!matchedPlayerId) {
        const seated = this.addPlayerSeatToRoom(room, playerId, playerName, false);
        if (seated) {
          this.pushChat(room, 'system', '딜러', `${playerName}님이 테이블에 착석했습니다.`, true);
        } else {
          this.pushChat(room, 'system', '딜러', `${playerName}님이 관전자로 입장했습니다 (만석).`, true);
        }
      }

      if (room.originalHostId === playerId && room.game.state.hostId !== playerId) {
        room.game.state.hostId = playerId;
        this.pushChat(room, 'system', '시스템', `${playerName}님이 복귀하여 방장 권한이 복원되었습니다.`, true);
      }

      this.sendJson(ws, { type: 'session', roomId, playerId, seatToken });
      this.broadcastState(room);

      if (
        this.isRoomWaitingOrEnd(room) &&
        !room.nextHandTimer &&
        !room.game.state.paused &&
        this.countPlayableWithChips(room) >= 2
      ) {
        this.scheduleNextStep(room);
      } else if (!this.isRoomWaitingOrEnd(room) && !room.game.state.paused) {
        // Re-evaluate turn timers (e.g., clear 60s disconnect timer if turn player reconnected)
        this.scheduleNextStep(room);
      }
      return;
    }

    if (!conn.roomId) return;
    const room = this.rooms.get(conn.roomId);
    if (!room) return;
    const g = room.game;

    if (type === 'leave_room') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx !== -1) this.forfeitSeatAcrossGames(room, seatIdx);
      if (room.clients.get(conn.playerId) === conn) {
        room.clients.delete(conn.playerId);
      }
      room.seatTokens.delete(conn.playerId);
      room.savedChipsByPlayerId.delete(conn.playerId);
      conn.roomId = null;

      if (room.originalHostId === conn.playerId) {
        const nextHuman = Array.from(room.clients.values())[0];
        room.originalHostId = nextHuman ? nextHuman.playerId : '';
      }
      if (g.state.hostId === conn.playerId) {
        const nextHuman = Array.from(room.clients.values())[0];
        if (nextHuman) g.state.hostId = nextHuman.playerId;
      }

      if (room.clients.size === 0) {
        this.clearRoomTimers(room);
        this.rooms.delete(room.roomId);
      } else {
        this.broadcastState(room);
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'sit_down') {
      const seatIndex = Number(msg.seatIndex);
      const already = g.state.seats.find((s) => s?.playerId === conn.playerId);
      if (already) return;

      const defaultChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;
      const savedChips = room.savedChipsByPlayerId.get(conn.playerId);
      let initialChips = defaultChips;
      let didAutoRebuy = false;

      if (savedChips !== undefined) {
        if (savedChips > 0) {
          initialChips = savedChips;
        } else {
          initialChips = defaultChips;
          didAutoRebuy = true;
        }
      }

      if (this.addPlayerSeatToRoom(room, conn.playerId, conn.playerName, false, undefined, seatIndex, initialChips)) {
        room.savedChipsByPlayerId.delete(conn.playerId);
        if (didAutoRebuy) {
          this.pushChat(
            room,
            'system',
            '시스템',
            `${conn.playerName}님이 0칩 상태에서 착석하여 ${defaultChips.toLocaleString()} 칩을 리바인했습니다.`,
            true
          );
        }
        this.broadcastState(room);
        if (
          this.isRoomWaitingOrEnd(room) &&
          !room.nextHandTimer &&
          !g.state.paused &&
          this.countPlayableWithChips(room) >= 2
        ) {
          this.scheduleNextStep(room);
        }
      }
      return;
    }

    if (type === 'stand_up') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx !== -1) {
        let savedChips = 0;
        this.forfeitSeatAcrossGames(room, seatIdx, (chipsAfterForfeit) => {
          savedChips = Math.max(0, Math.floor(chipsAfterForfeit));
        });
        room.savedChipsByPlayerId.set(conn.playerId, savedChips);
        this.broadcastState(room);
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'add_bot') {
      if (g.state.hostId !== conn.playerId) return;
      const preferred = typeof msg.seatIndex === 'number' ? msg.seatIndex : undefined;
      if (this.addBotToRoom(room, preferred)) {
        this.broadcastState(room);
        if (
          this.isRoomWaitingOrEnd(room) &&
          !room.nextHandTimer &&
          !g.state.paused &&
          this.countPlayableWithChips(room) >= 2
        ) {
          this.scheduleNextStep(room);
        }
      }
      return;
    }

    if (type === 'remove_bot') {
      if (g.state.hostId !== conn.playerId) return;
      const seatIdx = Number(msg.seatIndex);
      const seat = g.state.seats[seatIdx];
      if (seat && seat.isBot) {
        this.forfeitSeatAcrossGames(room, seatIdx);
        this.broadcastState(room);
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'start_game' || type === 'next_hand') {
      if (g.state.hostId !== conn.playerId) {
        this.sendJson(ws, { type: 'error', message: '방장만 게임을 시작하거나 다음 라운드를 진행할 수 있습니다.' });
        return;
      }
      if (!this.isRoomWaitingOrEnd(room)) return;
      if (this.countPlayableWithChips(room) < 2 && !this.hasBotRebuyNeeded(room)) {
        this.sendJson(ws, {
          type: 'error',
          message: '게임을 시작하려면 최소 2명의 플레이어(칩 보유)가 필요합니다.',
        });
        return;
      }
      g.state.paused = false;
      this.startNextHandWithBotRebuy(room);
      return;
    }

    if (type === 'toggle_pause') {
      if (g.state.hostId !== conn.playerId) return;
      g.state.paused = !g.state.paused;
      if (g.state.paused) {
        this.clearRoomTimers(room);
        if (g.gameType === 'gostop') g.turnDeadline = null;
        else g.state.turnDeadline = null;
      } else {
        if (g.gameType === 'holdem') refreshTurnDeadline(g.state);
        this.scheduleNextStep(room);
      }
      this.broadcastState(room);
      return;
    }

    if (type === 'rebuy') {
      const seat = g.state.seats.find((s) => s?.playerId === conn.playerId);
      if (!seat || seat.chips > 0) return;
      const startChips = g.gameType === 'holdem' ? g.state.settings.startingChips : g.state.startingChips;
      seat.chips = startChips;
      this.pushChat(room, 'system', '시스템', `${seat.name}님이 ${startChips.toLocaleString()} 칩을 리바인했습니다.`, true);
      this.broadcastState(room);
      if (this.isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused) {
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'grant_chips') {
      if (g.state.hostId !== conn.playerId) {
        this.sendJson(ws, { type: 'error', message: '방장만 자금을 지급할 수 있습니다.' });
        return;
      }
      const targetPlayerId = String(msg.targetPlayerId || '');
      const rawAmount = Math.round(Number(msg.amount));
      const amount = Number.isFinite(rawAmount) ? Math.max(1, Math.min(10000000, rawAmount)) : 0;
      if (!targetPlayerId || amount <= 0) {
        this.sendJson(ws, { type: 'error', message: '올바른 지급 금액을 입력하세요.' });
        return;
      }
      const seat = g.state.seats.find((s) => s?.playerId === targetPlayerId);
      if (!seat) {
        this.sendJson(ws, { type: 'error', message: '해당 플레이어를 찾을 수 없습니다.' });
        return;
      }
      seat.chips += amount;
      this.pushChat(
        room,
        'system',
        '시스템',
        `방장님이 ${seat.name}님에게 +${amount.toLocaleString()} 칩을 지급했습니다.`,
        true
      );
      room.game.state.handLogs.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: `자금 지급: ${seat.name} +${amount.toLocaleString()}`,
        kind: 'info',
        timestamp: Date.now(),
      });
      this.broadcastState(room);
      if (this.isRoomWaitingOrEnd(room) && !room.nextHandTimer && !g.state.paused) {
        this.scheduleNextStep(room);
      }
      return;
    }

    // Reject ALL gameplay actions across every game when paused
    if (g.state.paused && GAME_ACTION_TYPES.has(type)) {
      this.sendJson(ws, { type: 'error', message: '게임이 일시정지 중입니다.' });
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
      } else if (g.gameType === 'indian_poker') {
        res = applyIndianPokerAction(g.state, seatIdx, action, amount);
      }

      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '행동할 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'seven_choice' && g.gameType === 'seven_poker') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      if (
        msg.discardIndex === undefined ||
        msg.discardIndex === null ||
        msg.openIndex === undefined ||
        msg.openIndex === null
      ) {
        this.sendJson(ws, { type: 'error', message: '초이스 카드 인덱스가 올바르지 않습니다.' });
        return;
      }
      const discardIndex = Number(msg.discardIndex);
      const openIndex = Number(msg.openIndex);
      const res = submitSevenPokerChoice(g.state, seatIdx, discardIndex, openIndex);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '초이스 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'seotda_pick2' && (g.gameType === 'seotda_2' || g.gameType === 'seotda_3')) {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const arr = Array.isArray(msg.indices) ? msg.indices : [];
      const res = submitSeotdaPick2(g.state, seatIdx, [Number(arr[0]), Number(arr[1])]);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '패 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'gostop_play' && g.gameType === 'gostop') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = playGostopCard(g.state, seatIdx, String(msg.cardId || ''), Boolean(msg.callShake));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '화투패를 낼 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'gostop_choose_floor' && g.gameType === 'gostop') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = chooseGostopFloorCard(g.state, seatIdx, String(msg.floorCardId || ''));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '바닥 패 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'gostop_decision' && g.gameType === 'gostop') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const decision = msg.decision === 'GO' ? 'GO' : 'STOP';
      const res = submitGostopDecision(g.state, seatIdx, decision);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '고/스톱 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'liars_bid' && g.gameType === 'liars_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = placeLiarsBid(g.state, seatIdx, Number(msg.quantity), Number(msg.face));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '배팅 선언 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'liars_challenge' && g.gameType === 'liars_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = callLiarsChallenge(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '거짓말 선언 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'liars_spot_on' && g.gameType === 'liars_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = callLiarsSpotOn(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '스팟온 선언 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'yacht_hold' && g.gameType === 'yacht_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = toggleYachtHold(g.state, seatIdx, Number(msg.dieIndex));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '주사위 고정 오류' });
        return;
      }
      this.broadcastState(room);
      return;
    }

    if (type === 'yacht_roll' && g.gameType === 'yacht_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = rollYachtDice(g.state, seatIdx, (max) => crypto.randomInt(max));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '주사위 굴리기 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'yacht_select' && g.gameType === 'yacht_dice') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const cat = String(msg.category || '') as YachtCategoryId;
      if (!YACHT_CATEGORIES.some((c) => c.id === cat)) {
        this.sendJson(ws, { type: 'error', message: '올바르지 않은 점수 항목입니다.' });
        return;
      }
      const res = selectYachtCategory(g.state, seatIdx, cat, (max) => crypto.randomInt(max));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '점수 기록 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'president_play' && g.gameType === 'president') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const ids = Array.isArray(msg.cardIds) ? msg.cardIds.map(String) : [];
      const res = playPresidentCards(g.state, seatIdx, ids);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '카드를 낼 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'president_pass' && g.gameType === 'president') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = passPresidentTurn(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '패스할 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'lexio_play' && g.gameType === 'lexio') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const ids = Array.isArray(msg.tileIds) ? msg.tileIds.map(String) : [];
      const res = playLexioTiles(g.state, seatIdx, ids);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '타일을 낼 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'lexio_pass' && g.gameType === 'lexio') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = passLexioTurn(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '패스할 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'blackjack_bet' && g.gameType === 'blackjack') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = confirmBlackjackBet(g.state, seatIdx, Number(msg.amount));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '베팅 확정 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'blackjack_action' && g.gameType === 'blackjack') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const act = String(msg.action || '') as 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT';
      const res = applyBlackjackAction(g.state, seatIdx, act);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '블랙잭 액션 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'onecard_play' && g.gameType === 'onecard') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = playOneCardCard(g.state, seatIdx, String(msg.cardId || ''));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '카드를 낼 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'onecard_draw' && g.gameType === 'onecard') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = drawOneCardAction(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '카드 뽑기 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'onecard_suit' && g.gameType === 'onecard') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const suit = String(msg.suit || 's') as 's' | 'h' | 'd' | 'c';
      const res = pickOneCardSuit(g.state, seatIdx, suit);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '무늬 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'onecard_call' && g.gameType === 'onecard') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = callOneCardShout(g.state, seatIdx);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '원카드 외치기 조건이 아닙니다.' });
        return;
      }
      this.broadcastState(room);
      return;
    }

    if (type === 'liar_word_checked' && g.gameType === 'liar_game') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = confirmLiarWordCheck(g.state, seatIdx);
      if (res.ok) {
        this.clearRoomTimers(room);
        this.broadcastState(room);
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'liar_hint' && g.gameType === 'liar_game') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = submitLiarHint(g.state, seatIdx, String(msg.hint || ''));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '힌트 입력 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'liar_vote' && g.gameType === 'liar_game') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = castLiarVote(g.state, seatIdx, Number(msg.targetSeatIndex));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '투표 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'liar_guess' && g.gameType === 'liar_game') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = submitLiarFinalGuess(g.state, seatIdx, String(msg.guess || ''));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '정답 제출 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'marble_roll' && g.gameType === 'bluemarble') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = rollMarbleDice(g.state, seatIdx, Boolean(msg.payBail));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '주사위 굴리기 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'marble_buy' && g.gameType === 'bluemarble') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = applyMarbleBuyOrBuild(g.state, seatIdx, Number(msg.targetLevel ?? 0));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '매입/건설 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'marble_key_ok' && g.gameType === 'bluemarble') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = resolveMarbleGoldenKey(g.state, seatIdx);
      if (!res.ok) return;
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'marble_travel' && g.gameType === 'bluemarble') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = applyMarbleWorldTravel(g.state, seatIdx, Number(msg.targetTileIndex));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.reason || '우주여행 이동 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'skull_king_bid' && g.gameType === 'skull_king') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = submitSkullKingBid(g.state, seatIdx, Number(msg.bid));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '예측 승수 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'skull_king_play' && g.gameType === 'skull_king') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = playSkullKingCard(g.state, seatIdx, String(msg.cardId || ''));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '카드를 낼 수 없습니다.' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'catch_mind_select_word' && g.gameType === 'catch_mind') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const res = selectCatchMindWord(g.state, seatIdx, Number(msg.choiceIndex));
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '제시어 선택 오류' });
        return;
      }
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'catch_mind_draw' && g.gameType === 'catch_mind') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const opObj = msg.op && typeof msg.op === 'object' ? (msg.op as CatchMindDrawOp) : (msg as unknown as CatchMindDrawOp);
      const prevStrokeCount = g.state.strokes.length;
      const res = applyCatchMindDrawOp(g.state, seatIdx, opObj);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '그리기 오류' });
        return;
      }
      if (res.sanitizedOp) {
        this.broadcastCatchMindDraw(room, res.sanitizedOp);
      }
      // Start bot guessing timer once the drawer begins drawing
      if (prevStrokeCount === 0 && g.state.strokes.length > 0 && !room.botTimer) {
        this.scheduleNextStep(room);
      }
      return;
    }

    if (type === 'catch_mind_skip' && g.gameType === 'catch_mind') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1 || seatIdx !== g.state.drawerSeatIndex) return;
      finishCatchMindRound(g.state, 'skip');
      this.clearRoomTimers(room);
      this.broadcastState(room);
      this.scheduleNextStep(room);
      return;
    }

    if (type === 'catch_mind_guess' && g.gameType === 'catch_mind') {
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      const text = String(msg.text || '').trim().slice(0, 60);
      if (!text) return;
      const res = submitCatchMindGuess(g.state, seatIdx, text);
      if (!res.ok) {
        this.sendJson(ws, { type: 'error', message: res.error || '정답 입력 오류' });
        return;
      }
      if (res.alreadyGuessed) {
        this.sendJson(ws, { type: 'error', message: '이미 정답을 맞히셨습니다. 다른 플레이어를 기다려주세요.' });
        return;
      }
      if (res.matched) {
        this.pushChat(room, 'system', '시스템', `🎉 ${conn.playerName}님 정답! (+${res.pointsAwarded ?? 0}점)`, true);
        if (res.roundEnded) {
          this.clearRoomTimers(room);
        }
        this.broadcastState(room);
        if (res.roundEnded) this.scheduleNextStep(room);
      } else if (res.blocked || catchMindTextContainsWord(text, g.state.currentWord)) {
        this.sendJson(ws, { type: 'error', message: '정답이 포함된 메시지는 채팅으로 보낼 수 없습니다.' });
        return;
      } else {
        this.pushChat(room, conn.playerId, conn.playerName, text, false);
        this.broadcastState(room);
      }
      return;
    }

    if (type === 'reveal_cards' && g.gameType === 'holdem') {
      if (g.state.street !== 'SHOWDOWN') return;
      const seat = g.state.seats.find((s) => s?.playerId === conn.playerId);
      if (!seat || seat.holeCards.length !== 2) return;
      seat.revealedAtEnd = true;
      pushHandLog(g.state, `${seat.name}님이 패를 공개했습니다`, 'info');
      this.broadcastState(room);
      return;
    }

    if (type === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 120);
      if (!text) return;
      if (g.gameType === 'catch_mind' && g.state.phase === 'DRAWING') {
        const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
        const seat = seatIdx !== -1 ? g.state.seats[seatIdx] : null;
        if (seat && seatIdx !== g.state.drawerSeatIndex) {
          if (seat.guessedThisRound) {
            this.sendJson(ws, { type: 'error', message: '이미 정답을 맞히셨습니다. 다른 플레이어를 기다려주세요.' });
            return;
          }
          if (g.state.paused) {
            this.sendJson(ws, { type: 'error', message: '게임이 일시정지 중입니다.' });
            return;
          }
          const res = submitCatchMindGuess(g.state, seatIdx, text);
          if (res.alreadyGuessed) {
            this.sendJson(ws, { type: 'error', message: '이미 정답을 맞히셨습니다. 다른 플레이어를 기다려주세요.' });
            return;
          }
          if (res.ok && res.matched) {
            this.pushChat(room, 'system', '시스템', `🎉 ${conn.playerName}님 정답! (+${res.pointsAwarded ?? 0}점)`, true);
            if (res.roundEnded) this.clearRoomTimers(room);
            this.broadcastState(room);
            if (res.roundEnded) this.scheduleNextStep(room);
            return;
          }
          if (res.blocked) {
            this.sendJson(ws, { type: 'error', message: '정답이 포함된 메시지는 채팅으로 보낼 수 없습니다.' });
            return;
          }
        }
        // Block drawer, spectators, and everyone else from leaking the word during DRAWING
        if (catchMindTextContainsWord(text, g.state.currentWord)) {
          this.sendJson(ws, { type: 'error', message: '정답이 포함된 메시지는 라운드가 끝난 뒤에 보낼 수 있습니다.' });
          return;
        }
      }
      this.pushChat(room, conn.playerId, conn.playerName, text, false);
      this.broadcastState(room);
      return;
    }

    if (type === 'reaction') {
      const text = String(msg.text || '').trim().slice(0, 24);
      if (!text) return;
      const seatIdx = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (seatIdx === -1) return;
      this.broadcastReaction(room, {
        seatIndex: seatIdx,
        playerId: conn.playerId,
        text,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
      });
      return;
    }

    if (type === 'throw_prop') {
      if (!isStrictThrowPayload(msg)) return;
      const now = Date.now();
      if (now - conn.lastThrowAt < THROW_RATE_LIMIT_MS) return;
      const fromSeatIndex = g.state.seats.findIndex((s) => s?.playerId === conn.playerId);
      if (fromSeatIndex === -1) return;
      const targetSeatIndex = Number(msg.targetSeatIndex);
      if (targetSeatIndex === fromSeatIndex) return;
      const targetSeat = g.state.seats[targetSeatIndex];
      if (!targetSeat) return;
      conn.lastThrowAt = now;
      this.broadcastThrow(room, {
        id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: conn.playerId,
        fromSeatIndex,
        targetSeatIndex,
        propId: msg.propId as ThrowPropId,
        timestamp: now,
      });
    }
  }
}

// Keep evaluateGostopScore imported cleanly if needed
void evaluateGostopScore;
