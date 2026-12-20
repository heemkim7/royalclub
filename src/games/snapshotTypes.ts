import type {
  ActionKind,
  Card,
  ChatMessage,
  EvaluatedHand,
  HandLogEntry,
  PotSlice,
  PotWinResult,
  TableSnapshot,
  ValidActionsInfo,
} from '../poker/types.ts';
import type { BlackjackEval, BlackjackHand, BlackjackPhase } from './blackjack.ts';
import type { MarbleGoldenKeyCard, MarblePhase, MarbleTileState } from './bluemarble.ts';
import type {
  SkullKingCard,
  SkullKingPhase,
  SkullKingPlayedEntry,
  SkullKingRoundSeatSummary,
  SkullKingRules,
  SkullKingSuit,
  SkullKingTrickResolution,
} from './skullKing.ts';
import type {
  CatchMindPhase,
  CatchMindRoundSummary,
  CatchMindRoundWinnerInfo,
  CatchMindRules,
  CatchMindStroke,
  CatchMindWordEntry,
} from './catchMind.ts';
import type {
  IndianPokerCard,
  IndianPokerPhase,
  IndianPokerValidActions,
} from './indianPoker.ts';
import type {
  GostopCaptured,
  GostopPendingTurn,
  GostopPhase,
  GostopRoundResult,
  GostopRules,
  GostopScoreBreakdown,
  GostopSoundEvent,
} from './gostop.ts';
import type { HwatuCard } from './hwatuDeck.ts';
import type { LexioPhase, LexioPlayCombo, LexioTile } from './lexio.ts';
import type { LiarPhase } from './liarGame.ts';
import type {
  LiarsDiceBid,
  LiarsDicePhase,
  LiarsDiceRevealResult,
  LiarsDiceRules,
} from './liarsDice.ts';
import type { OneCardCard, OneCardPhase } from './onecard.ts';
import type { PresidentCard, PresidentPhase, PresidentPlayCombo, PresidentTitle } from './president.ts';
import type { GameType } from './registry.ts';
import type { SeotdaEvaluation, SeotdaPhase, SeotdaWinResult } from './seotda.ts';
import type { SevenPokerPhase } from './sevenPoker.ts';
import type { YachtCategoryId, YachtPhase, YachtTotals } from './yachtDice.ts';

export interface GameActionEvent {
  seq: number;
  seatIndex: number;
  playerId: string;
  action: ActionKind;
  amount: number;
}

export interface HoldemSnapshot extends TableSnapshot {
  gameType: 'holdem';
}

export interface SevenPokerPublicCard {
  card: Card | null;
  faceUp: boolean;
}

export interface SevenPokerPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  cards: SevenPokerPublicCard[];
  choiceDone: boolean;
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
  isTurn: boolean;
  isBoss: boolean;
  isWinner: boolean;
  evaluatedHand: EvaluatedHand | null;
}

export interface SevenPokerSnapshot {
  gameType: 'seven_poker';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: SevenPokerPhase;
  paused: boolean;
  seats: (SevenPokerPublicSeat | null)[];
  bossIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  currentBet: number;
  totalPot: number;
  pots: PotSlice[];
  validActions: ValidActionsInfo | null;
  yourHandHint: string | null;
  winners: PotWinResult[];
  wonByFold: boolean;
  lastActionEvent: GameActionEvent | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface SeotdaPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  cards: HwatuCard[] | null;
  cardCount: number;
  chosenIndices: [number, number] | null;
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
  isTurn: boolean;
  isDealer: boolean;
  isWinner: boolean;
  evalResult: SeotdaEvaluation | null;
}

export interface SeotdaSnapshot {
  gameType: 'seotda_2' | 'seotda_3';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: SeotdaPhase;
  paused: boolean;
  seats: (SeotdaPublicSeat | null)[];
  dealerIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  currentBet: number;
  totalPot: number;
  pots: PotSlice[];
  validActions: ValidActionsInfo | null;
  yourEvalHint: SeotdaEvaluation | null;
  yourBestPairIndices: [number, number] | null;
  winners: SeotdaWinResult[];
  wonByFold: boolean;
  isRematch: boolean;
  rematchReasonKo: string | null;
  lastActionEvent: GameActionEvent | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface GostopPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: HwatuCard[] | null;
  handCount: number;
  captured: GostopCaptured;
  goCount: number;
  lastGoScore: number;
  shakeCount: number;
  bombPassCount: number;
  bbukCount: number;
  score: GostopScoreBreakdown;
  isTurn: boolean;
}

export interface GostopSnapshot {
  gameType: 'gostop';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: 2 | 3;
  pointValue: number;
  startingChips: number;
  rules?: GostopRules;
  carryOverMultiplier?: number;
  handNumber: number;
  phase: GostopPhase;
  paused: boolean;
  deckCount: number;
  floor: HwatuCard[];
  seats: (GostopPublicSeat | null)[];
  turnSeatIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  pending: GostopPendingTurn | null;
  lastEventBanner: string | null;
  roundResult: GostopRoundResult | null;
  lastSoundEvent: GostopSoundEvent | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface LiarsDicePublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inMatch: boolean;
  dice: number[] | null;
  diceCount: number;
  eliminated: boolean;
  lastBidText: string | null;
  isTurn: boolean;
}

export interface LiarsDiceSnapshot {
  gameType: 'liars_dice';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules?: LiarsDiceRules;
  matchNumber: number;
  roundNumber: number;
  phase: LiarsDicePhase;
  paused: boolean;
  seats: (LiarsDicePublicSeat | null)[];
  pot: number;
  totalDiceCount: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  currentBid: LiarsDiceBid | null;
  lastReveal: LiarsDiceRevealResult | null;
  winnerSeatIndex: number | null;
  winnerPlayerId: string | null;
  winnerName: string | null;
  lastSoundEvent: { seq: number; kind: 'roll' | 'bid' | 'liar' | 'win' } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface YachtPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inMatch: boolean;
  scores: Partial<Record<YachtCategoryId, number>>;
  totals: YachtTotals;
  lastScoredCategory: YachtCategoryId | null;
  lastScoredPoints: number;
  isTurn: boolean;
  isWinner: boolean;
}

export interface YachtSnapshot {
  gameType: 'yacht_dice';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  matchNumber: number;
  roundNumber: number;
  phase: YachtPhase;
  paused: boolean;
  seats: (YachtPublicSeat | null)[];
  pot: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  dice: number[];
  held: boolean[];
  rollsLeft: number;
  rollsUsed: number;
  previewScores: Partial<Record<YachtCategoryId, number>>;
  winnerIds: string[];
  winnerNames: string[];
  lastSoundEvent: { seq: number; kind: 'roll' | 'hold' | 'score' | 'yacht' | 'win' } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface PresidentPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: PresidentCard[] | null;
  handCount: number;
  passedThisTrick: boolean;
  finishOrder: number | null;
  title: PresidentTitle | null;
  prevTitle: PresidentTitle | null;
  chipDelta: number;
  lastActionText: string | null;
  isTurn: boolean;
}

export interface PresidentSnapshot {
  gameType: 'president';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: PresidentPhase;
  paused: boolean;
  seats: (PresidentPublicSeat | null)[];
  revolution: boolean;
  currentTrick: PresidentPlayCombo | null;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: { seq: number; kind: 'deal' | 'play' | 'pass' | 'revolution' | 'clear' | 'win' } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface LexioPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: LexioTile[] | null;
  handCount: number;
  passedThisTrick: boolean;
  twosLeft: number;
  chipDelta: number;
  lastActionText: string | null;
  isTurn: boolean;
}

export interface LexioSnapshot {
  gameType: 'lexio';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  maxNumberInDeck: number;
  phase: LexioPhase;
  paused: boolean;
  seats: (LexioPublicSeat | null)[];
  currentTrick: LexioPlayCombo | null;
  playedTiles: LexioTile[];
  currentTurnIndex: number;
  mustPlayCloud3: boolean;
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: { seq: number; kind: 'deal' | 'play' | 'pass' | 'special' | 'clear' | 'win' } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface BlackjackPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  betConfirmed: boolean;
  pendingBet: number;
  hands: BlackjackHand[];
  activeHandIndex: number;
  netDelta: number;
  lastActionText: string | null;
  isTurn: boolean;
}

export interface BlackjackSnapshot {
  gameType: 'blackjack';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: BlackjackPhase;
  paused: boolean;
  seats: (BlackjackPublicSeat | null)[];
  dealerCards: (Card | null)[];
  dealerEval: BlackjackEval | null;
  dealerHoleRevealed: boolean;
  currentTurnIndex: number;
  canHit: boolean;
  canStand: boolean;
  canDouble: boolean;
  canSplit: boolean;
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'bet' | 'deal' | 'hit' | 'stand' | 'double' | 'blackjack' | 'bust' | 'win' | 'lose' | 'push';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface OneCardPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: OneCardCard[] | null;
  handCount: number;
  calledOneCard: boolean;
  busted: boolean;
  chipDelta: number;
  lastActionText: string | null;
  isTurn: boolean;
}

export interface OneCardSnapshot {
  gameType: 'onecard';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: OneCardPhase;
  paused: boolean;
  seats: (OneCardPublicSeat | null)[];
  deckCount: number;
  topCard: OneCardCard | null;
  declaredSuit: 's' | 'h' | 'd' | 'c' | null;
  direction: 1 | -1;
  attackPending: number;
  attackTier: number;
  playableCardIds: string[];
  currentTurnIndex: number;
  pendingSuitSeatIndex: number;
  oneCardVulnerableSeatIndex: number;
  winnerSeatIndex: number | null;
  winnerName: string | null;
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'play' | 'attack' | 'draw' | 'onecard' | 'penalty' | 'jump' | 'reverse' | 'suit' | 'win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface LiarPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  isLiar: boolean | null;
  checkedWord: boolean;
  hintText: string | null;
  votedTargetIndex: number | null;
  votesReceived: number;
  chipDelta: number;
  isTurn: boolean;
}

export interface LiarGameSnapshot {
  gameType: 'liar_game';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: LiarPhase;
  paused: boolean;
  seats: (LiarPublicSeat | null)[];
  pot: number;
  categoryNameKo: string;
  yourSecretWord: string | null;
  revealedSecretWord: string | null;
  youAreLiar: boolean;
  candidateWords: string[];
  liarSeatIndex: number | null;
  liarGuessWord: string | null;
  accusedSeatIndex: number | null;
  liarWon: boolean | null;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'peek' | 'hint' | 'vote' | 'siren' | 'liar_win' | 'citizen_win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface MarblePublicSeat extends Omit<import('./bluemarble.ts').MarbleSeat, never> {
  netWorth: number;
  isTurn: boolean;
}

export interface MarbleSnapshot {
  gameType: 'bluemarble';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  matchNumber: number;
  roundNumber: number;
  maxRounds: number;
  phase: MarblePhase;
  paused: boolean;
  seats: (MarblePublicSeat | null)[];
  board: MarbleTileState[];
  dice: [number, number];
  extraTurnPending: boolean;
  olympicTileIndex: number | null;
  welfarePot: number;
  activeGoldenKey: MarbleGoldenKeyCard | null;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  winnerSeatIndex: number | null;
  winnerName: string | null;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'dice' | 'double' | 'hop' | 'buy' | 'build' | 'toll' | 'key' | 'jail' | 'space' | 'win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface SkullKingPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  hand: SkullKingCard[] | null;
  handCount: number;
  bidSubmitted: boolean;
  bid: number | null;
  tricksWon: number;
  bonusPoints: number;
  totalScore: number;
  lastRoundDelta: number;
  lastActionText: string | null;
  isTurn: boolean;
  isLead: boolean;
}

export interface SkullKingSnapshot {
  gameType: 'skull_king';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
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
  seats: (SkullKingPublicSeat | null)[];
  pot: number;
  roundStartIndex: number;
  leadSeatIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  currentTrick: SkullKingPlayedEntry[];
  leadSuit: SkullKingSuit | null;
  playableCardIds: string[];
  lastTrick: SkullKingTrickResolution | null;
  roundSummaries: SkullKingRoundSeatSummary[];
  winnerIds: string[];
  winnerNames: string[];
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'bid' | 'play' | 'special' | 'trick_win' | 'round_end' | 'match_win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface CatchMindPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inRound: boolean;
  totalScore: number;
  roundScoreDelta: number;
  guessedThisRound: boolean;
  lastActionText: string | null;
  isDrawer: boolean;
}

export interface CatchMindSnapshot {
  gameType: 'catch_mind';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  rules: CatchMindRules;
  matchNumber: number;
  roundNumber: number;
  maxRounds: number;
  phase: CatchMindPhase;
  paused: boolean;
  seats: (CatchMindPublicSeat | null)[];
  pot: number;
  drawerSeatIndex: number;
  wordChoices: CatchMindWordEntry[] | null;
  currentWord: string | null;
  currentCategory: string;
  wordLength: number;
  hintLevel: 0 | 1 | 2;
  hintMask: string;
  strokes: CatchMindStroke[];
  strokeSeq: number;
  roundWinners: CatchMindRoundWinnerInfo[];
  drawerRoundPoints: number;
  wrongGuesses: { id: string; seatIndex: number; playerName: string; text: string; timestamp: number }[];
  lastRoundSummary: CatchMindRoundSummary | null;
  winnerIds: string[];
  winnerNames: string[];
  turnDeadline: number | null;
  serverNow: number;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'word_pick' | 'draw_start' | 'hint' | 'correct' | 'timeout' | 'match_win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export interface IndianPokerPublicSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  card: IndianPokerCard | null;
  currentBet: number;
  totalBetThisHand: number;
  penaltyPaid: number;
  lastActionText: string | null;
  lastWonAmount: number;
  isDealer: boolean;
  isTurn: boolean;
}

export interface IndianPokerSnapshot {
  gameType: 'indian_poker';
  roomId: string;
  hostId: string;
  roomName: string;
  youPlayerId: string;
  youSeatIndex: number;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  handNumber: number;
  phase: IndianPokerPhase;
  paused: boolean;
  seats: (IndianPokerPublicSeat | null)[];
  dealerIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  serverNow: number;
  currentBet: number;
  totalPot: number;
  penaltyPot: number;
  pots: PotSlice[];
  potResults: PotWinResult[];
  winnerIds: string[];
  winnerNames: string[];
  wonByFold: boolean;
  validActions: IndianPokerValidActions;
  lastEventBanner: string | null;
  lastSoundEvent: {
    seq: number;
    kind: 'deal' | 'bet' | 'raise' | 'check' | 'call' | 'fold' | 'penalty' | 'all_in' | 'win';
  } | null;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}

export type AnyGameSnapshot =
  | HoldemSnapshot
  | BlackjackSnapshot
  | OneCardSnapshot
  | SevenPokerSnapshot
  | SeotdaSnapshot
  | GostopSnapshot
  | LiarsDiceSnapshot
  | YachtSnapshot
  | PresidentSnapshot
  | LexioSnapshot
  | LiarGameSnapshot
  | MarbleSnapshot
  | SkullKingSnapshot
  | CatchMindSnapshot
  | IndianPokerSnapshot;

export interface CreateRoomPayload {
  gameType: GameType;
  playerName: string;
  initialBots?: number;
  settings?: {
    roomName?: string;
    maxSeats?: number;
    smallBlind?: number;
    bigBlind?: number;
    ante?: number;
    pointValue?: number;
    startingChips?: number;
    turnTimeoutSec?: number;
    autoBlindUp?: boolean;
    gostopEnableBomb?: boolean;
    gostopEnableChongtong?: boolean;
    gostopEnableGobak?: boolean;
    gostopEnableNagariCarryover?: boolean;
    liarsAllowSpotOn?: boolean;
    liarsHalfRuleForOnes?: boolean;
    skullKingShortMode?: boolean;
    catchMindDrawTimeSec?: number;
    catchMindLapCount?: 1 | 2;
    catchMindAllowMultiple?: boolean;
  };
}
