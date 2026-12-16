export type Suit = 's' | 'h' | 'd' | 'c';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type HandCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface EvaluatedHand {
  category: HandCategory;
  nameKo: string;
  detailKo: string;
  score: number[];
  bestFive: Card[];
}

export type Street = 'WAITING' | 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN';

export type ActionKind = 'FOLD' | 'CHECK' | 'CALL' | 'BET' | 'RAISE' | 'ALL_IN';

export type PreActionKind = 'NONE' | 'CHECK_FOLD' | 'AUTO_CHECK' | 'CALL_ANY';

export type BotPersona = 'SHARK' | 'TIGHT' | 'CALLING' | 'BALANCED';

export interface RoomSettings {
  roomName: string;
  maxSeats: 6 | 9;
  smallBlind: number;
  bigBlind: number;
  startingChips: number;
  turnTimeoutSec: number; // 0 = unlimited
  autoBlindUp: boolean;
}

export interface SeatData {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  botPersona?: BotPersona;
  connected: boolean;
  sittingOut: boolean;
  holeCards: Card[];
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  needsToAct: boolean;
  actedEpoch: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
  revealedAtEnd: boolean;
}

export interface PotSlice {
  amount: number;
  eligiblePlayerIds: string[];
}

export interface PotWinResult {
  potIndex: number;
  amount: number;
  winnerIds: string[];
  handNameKo: string;
  handDetailKo: string;
  bestFive: Card[];
}

export interface HandLogEntry {
  id: string;
  text: string;
  kind: 'info' | 'action' | 'street' | 'win';
  timestamp: number;
}

export interface ValidActionsInfo {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canRaise: boolean;
  isBet: boolean; // true if currentBet === 0
  minRaiseTo: number;
  maxRaiseTo: number; // player's betThisRound + player's chips
}

export interface InternalGameState {
  roomId: string;
  hostId: string;
  settings: RoomSettings;
  handNumber: number;
  street: Street;
  paused: boolean;
  deck: Card[];
  communityCards: Card[];
  seats: (SeatData | null)[];
  dealerIndex: number;
  sbIndex: number;
  bbIndex: number;
  currentTurnIndex: number;
  turnDeadline: number | null;
  currentBet: number;
  minRaiseIncrement: number;
  fullRaiseEpoch: number;
  pots: PotSlice[];
  winners: PotWinResult[];
  wonByFold: boolean;
  handLogs: HandLogEntry[];
}

export interface PublicSeatView {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  sittingOut: boolean;
  holeCards: Card[] | null; // null if hidden, 2 cards if visible
  cardCount: number;
  folded: boolean;
  allIn: boolean;
  betThisRound: number;
  totalBetThisHand: number;
  lastAction: ActionKind | null;
  lastActionAmount: number;
  isTurn: boolean;
  isDealer: boolean;
  isSB: boolean;
  isBB: boolean;
  isWinner: boolean;
  revealedAtEnd: boolean;
  evaluatedHand: EvaluatedHand | null;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface SeatReaction {
  seatIndex: number;
  playerId: string;
  text: string;
  id: string;
  timestamp: number;
}

export interface TableSnapshot {
  roomId: string;
  hostId: string;
  youPlayerId: string;
  youSeatIndex: number;
  settings: RoomSettings;
  handNumber: number;
  street: Street;
  paused: boolean;
  communityCards: Card[];
  seats: (PublicSeatView | null)[];
  totalPot: number;
  pots: PotSlice[];
  currentBet: number;
  turnDeadline: number | null;
  serverNow: number;
  validActions: ValidActionsInfo | null;
  yourHandHint: string | null;
  winners: PotWinResult[];
  wonByFold: boolean;
  handLogs: HandLogEntry[];
  chatMessages: ChatMessage[];
}
