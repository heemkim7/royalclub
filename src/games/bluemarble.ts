import type { HandLogEntry } from '../poker/types.ts';

export type MarblePhase =
  | 'WAITING'
  | 'ROLL_DICE'
  | 'BUY_OR_BUILD'
  | 'WORLD_TRAVEL'
  | 'GOLDEN_KEY_MODAL'
  | 'GAME_OVER';

export type MarbleTileKind =
  | 'START'
  | 'CITY'
  | 'TOURIST'
  | 'GOLDEN_KEY'
  | 'ISLAND'
  | 'OLYMPIC'
  | 'SPACE'
  | 'TAX';

export type MarbleColorGroup =
  | 'special'
  | 'asia'
  | 'resort'
  | 'africa_med'
  | 'north_eu'
  | 'west_eu'
  | 'americas'
  | 'capital';

export interface MarbleTileTemplate {
  index: number;
  nameKo: string;
  flagOrIcon: string;
  kind: MarbleTileKind;
  colorGroup: MarbleColorGroup;
  landCostMult: number; // multiplied by baseUnit (ante)
  buildCostMult: number; // per level (별장/빌딩/호텔)
  baseTollMult: number; // base toll when level=1
}

export interface MarbleTileState extends MarbleTileTemplate {
  ownerSeatIndex: number | null;
  level: 0 | 1 | 2 | 3 | 4; // 0=unowned, 1=land, 2=villa, 3=building, 4=hotel/landmark
}

export interface MarbleGoldenKeyCard {
  id: string;
  titleKo: string;
  descriptionKo: string;
  effectKind: 'BONUS' | 'TAX' | 'GO_START' | 'GO_ISLAND' | 'ESCAPE_CARD' | 'GO_SPACE' | 'BIRTHDAY';
  amountMult?: number;
}

export interface MarbleSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
  connected: boolean;
  inMatch: boolean;
  position: number;
  islandTurnsLeft: number;
  escapeCards: number;
  consecutiveDoubles: number;
  bankrupt: boolean;
  lastActionText: string | null;
}

export interface MarbleState {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number; // baseUnit (default 100 -> salary 1000, cities 300~2000)
  startingChips: number;
  turnTimeoutSec: number;
  matchNumber: number;
  roundNumber: number;
  maxRounds: number;
  phase: MarblePhase;
  paused: boolean;
  seats: (MarbleSeat | null)[];
  board: MarbleTileState[];
  dice: [number, number];
  extraTurnPending: boolean;
  olympicTileIndex: number | null;
  welfarePot: number;
  activeGoldenKey: MarbleGoldenKeyCard | null;
  currentTurnIndex: number;
  turnDeadline: number | null;
  winnerSeatIndex: number | null;
  winnerName: string | null;
  lastEventBanner: string | null;
  actionSeq: number;
  lastSoundEvent: {
    seq: number;
    kind: 'dice' | 'double' | 'hop' | 'buy' | 'build' | 'toll' | 'key' | 'jail' | 'space' | 'win';
  } | null;
  handLogs: HandLogEntry[];
}

// 24-tile loop around a 7x7 board (0 bottom-right -> clockwise/counter-clockwise around perimeter)
export const MARBLE_BOARD_TEMPLATE: MarbleTileTemplate[] = [
  { index: 0, nameKo: '출발지', flagOrIcon: '🏁', kind: 'START', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 1, nameKo: '타이베이', flagOrIcon: '🇹🇼', kind: 'CITY', colorGroup: 'asia', landCostMult: 3, buildCostMult: 2, baseTollMult: 1 },
  { index: 2, nameKo: '베이징', flagOrIcon: '🇨🇳', kind: 'CITY', colorGroup: 'asia', landCostMult: 4, buildCostMult: 2, baseTollMult: 2 },
  { index: 3, nameKo: '황금열쇠', flagOrIcon: '🗝️', kind: 'GOLDEN_KEY', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 4, nameKo: '제주도', flagOrIcon: '🍊', kind: 'TOURIST', colorGroup: 'resort', landCostMult: 8, buildCostMult: 0, baseTollMult: 6 },
  { index: 5, nameKo: '싱가포르', flagOrIcon: '🇸🇬', kind: 'CITY', colorGroup: 'asia', landCostMult: 5, buildCostMult: 3, baseTollMult: 2 },
  { index: 6, nameKo: '무인도', flagOrIcon: '🏝️', kind: 'ISLAND', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 7, nameKo: '카이로', flagOrIcon: '🇪🇬', kind: 'CITY', colorGroup: 'africa_med', landCostMult: 6, buildCostMult: 3, baseTollMult: 3 },
  { index: 8, nameKo: '이스탄불', flagOrIcon: '🇹🇷', kind: 'CITY', colorGroup: 'africa_med', landCostMult: 7, buildCostMult: 3, baseTollMult: 3 },
  { index: 9, nameKo: '황금열쇠', flagOrIcon: '🗝️', kind: 'GOLDEN_KEY', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 10, nameKo: '아테네', flagOrIcon: '🇬🇷', kind: 'CITY', colorGroup: 'africa_med', landCostMult: 8, buildCostMult: 4, baseTollMult: 4 },
  { index: 11, nameKo: '하와이', flagOrIcon: '🌺', kind: 'TOURIST', colorGroup: 'resort', landCostMult: 10, buildCostMult: 0, baseTollMult: 8 },
  { index: 12, nameKo: '올림픽', flagOrIcon: '🏅', kind: 'OLYMPIC', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 13, nameKo: '코펜하겐', flagOrIcon: '🇩🇰', kind: 'CITY', colorGroup: 'north_eu', landCostMult: 9, buildCostMult: 4, baseTollMult: 4 },
  { index: 14, nameKo: '스톡홀름', flagOrIcon: '🇸🇪', kind: 'CITY', colorGroup: 'north_eu', landCostMult: 10, buildCostMult: 5, baseTollMult: 5 },
  { index: 15, nameKo: '황금열쇠', flagOrIcon: '🗝️', kind: 'GOLDEN_KEY', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 16, nameKo: '베른', flagOrIcon: '🇨🇭', kind: 'CITY', colorGroup: 'west_eu', landCostMult: 11, buildCostMult: 5, baseTollMult: 5 },
  { index: 17, nameKo: '파리', flagOrIcon: '🇫🇷', kind: 'CITY', colorGroup: 'west_eu', landCostMult: 13, buildCostMult: 6, baseTollMult: 6 },
  { index: 18, nameKo: '우주여행', flagOrIcon: '🚀', kind: 'SPACE', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 19, nameKo: '런던', flagOrIcon: '🇬🇧', kind: 'CITY', colorGroup: 'west_eu', landCostMult: 14, buildCostMult: 6, baseTollMult: 7 },
  { index: 20, nameKo: '상파울루', flagOrIcon: '🇧🇷', kind: 'CITY', colorGroup: 'americas', landCostMult: 15, buildCostMult: 7, baseTollMult: 7 },
  { index: 21, nameKo: '국세청', flagOrIcon: '🏛️', kind: 'TAX', colorGroup: 'special', landCostMult: 0, buildCostMult: 0, baseTollMult: 0 },
  { index: 22, nameKo: '뉴욕', flagOrIcon: '🇺🇸', kind: 'CITY', colorGroup: 'americas', landCostMult: 16, buildCostMult: 8, baseTollMult: 8 },
  { index: 23, nameKo: '서울', flagOrIcon: '🇰🇷', kind: 'CITY', colorGroup: 'capital', landCostMult: 20, buildCostMult: 10, baseTollMult: 12 },
];

export const GOLDEN_KEY_CARDS: MarbleGoldenKeyCard[] = [
  { id: 'lotto', titleKo: '복권 1등 당첨!', descriptionKo: '은혜로운 황금열쇠! 은행에서 특별 보너스를 받습니다.', effectKind: 'BONUS', amountMult: 10 },
  { id: 'scholarship', titleKo: '세계 박람회 포상', descriptionKo: '투자 공로를 인정받아 지원금을 획득합니다.', effectKind: 'BONUS', amountMult: 6 },
  { id: 'go_start', titleKo: '출발지 급행 열차', descriptionKo: '즉시 출발지로 이동해 월급을 받습니다!', effectKind: 'GO_START' },
  { id: 'escape', titleKo: '무인도 탈출권', descriptionKo: '무인도에 갇혔을 때 즉시 빠져나올 수 있는 황금 패스입니다.', effectKind: 'ESCAPE_CARD' },
  { id: 'space', titleKo: '우주왕복선 탑승권', descriptionKo: '우주정거장으로 이동해 원하는 도시로 즉시 워프하세요!', effectKind: 'GO_SPACE' },
  { id: 'island', titleKo: '폭풍우 조난', descriptionKo: '갑작스런 돌풍을 만나 무인도로 표류합니다.', effectKind: 'GO_ISLAND' },
  { id: 'maintenance', titleKo: '도시 방역 및 수리비', descriptionKo: '국세청에 긴급 시설 정비 비용을 납부합니다.', effectKind: 'TAX', amountMult: 4 },
  { id: 'birthday', titleKo: '글로벌 생일 파티', descriptionKo: '다른 모든 참가자에게 축하금(기본단위 ×2)을 받습니다!', effectKind: 'BIRTHDAY', amountMult: 2 },
];

export function getMarbleTileToll(state: MarbleState, tile: MarbleTileState): number {
  if (tile.ownerSeatIndex === null || tile.level === 0) return 0;
  const levelMult = tile.level === 1 ? 1 : tile.level === 2 ? 2.4 : tile.level === 3 ? 4.2 : 7;
  const olympicMult = state.olympicTileIndex === tile.index ? 2 : 1;
  return Math.round(tile.baseTollMult * state.ante * levelMult * olympicMult);
}

export function getMarbleTileValue(state: MarbleState, tile: MarbleTileState): number {
  if (tile.ownerSeatIndex === null || tile.level === 0) return 0;
  return (tile.landCostMult + (tile.level - 1) * tile.buildCostMult) * state.ante;
}

export function getSeatNetWorth(state: MarbleState, seat: MarbleSeat): number {
  let propValue = 0;
  for (const tile of state.board) {
    if (tile.ownerSeatIndex === seat.seatIndex) {
      propValue += getMarbleTileValue(state, tile);
    }
  }
  return seat.chips + propValue;
}

function emitSound(
  state: MarbleState,
  kind: NonNullable<MarbleState['lastSoundEvent']>['kind']
): void {
  state.actionSeq += 1;
  state.lastSoundEvent = { seq: state.actionSeq, kind };
}

function addLog(
  state: MarbleState,
  message: string,
  kind: HandLogEntry['kind'] = 'action'
): void {
  state.handLogs.push({
    id: `${state.matchNumber}-${state.actionSeq}-${state.handLogs.length}`,
    text: message,
    kind,
    timestamp: Date.now(),
  });
  if (state.handLogs.length > 45) state.handLogs.shift();
}

export function createMarbleState(params: {
  roomId: string;
  hostId: string;
  roomName: string;
  maxSeats: number;
  ante: number;
  startingChips: number;
  turnTimeoutSec: number;
  seats: (MarbleSeat | null)[];
}): MarbleState {
  return {
    roomId: params.roomId,
    hostId: params.hostId,
    roomName: params.roomName,
    maxSeats: params.maxSeats,
    ante: params.ante,
    startingChips: params.startingChips,
    turnTimeoutSec: params.turnTimeoutSec,
    matchNumber: 0,
    roundNumber: 0,
    maxRounds: 16,
    phase: 'WAITING',
    paused: false,
    seats: params.seats,
    board: MARBLE_BOARD_TEMPLATE.map((t) => ({ ...t, ownerSeatIndex: null, level: 0 })),
    dice: [1, 1],
    extraTurnPending: false,
    olympicTileIndex: null,
    welfarePot: 0,
    activeGoldenKey: null,
    currentTurnIndex: -1,
    turnDeadline: null,
    winnerSeatIndex: null,
    winnerName: null,
    lastEventBanner: null,
    actionSeq: 0,
    lastSoundEvent: null,
    handLogs: [],
  };
}

export function startMarbleMatch(state: MarbleState): { started: boolean; reason?: string } {
  const active = state.seats.filter((s): s is MarbleSeat => Boolean(s && s.chips > 0));
  if (active.length < 2) {
    return { started: false, reason: '부루마블은 최소 2명의 칩 보유 참가자가 필요합니다.' };
  }

  state.matchNumber += 1;
  state.roundNumber = 1;
  state.phase = 'ROLL_DICE';
  state.board = MARBLE_BOARD_TEMPLATE.map((t) => ({ ...t, ownerSeatIndex: null, level: 0 }));
  state.dice = [1, 1];
  state.extraTurnPending = false;
  state.olympicTileIndex = null;
  state.welfarePot = 0;
  state.activeGoldenKey = null;
  state.winnerSeatIndex = null;
  state.winnerName = null;

  for (const s of state.seats) {
    if (!s) continue;
    s.inMatch = s.chips > 0;
    s.position = 0;
    s.islandTurnsLeft = 0;
    s.escapeCards = 0;
    s.consecutiveDoubles = 0;
    s.bankrupt = !s.inMatch;
    s.lastActionText = s.inMatch ? '출발 대기' : '칩 부족';
  }

  state.currentTurnIndex = state.seats.findIndex((s) => s && s.inMatch && !s.bankrupt);
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  state.lastEventBanner = `부루마블 제 ${state.matchNumber}회 세계일주 시작! ${state.seats[state.currentTurnIndex]?.name ?? ''}님부터 주사위를 굴리세요!`;
  addLog(state, `=== 부루마블 #${state.matchNumber} 시작 (최대 ${state.maxRounds}턴) ===`);
  return { started: true };
}

function advanceMarbleTurn(state: MarbleState): void {
  const alive = state.seats.filter((s): s is MarbleSeat => Boolean(s && s.inMatch && !s.bankrupt));
  if (alive.length <= 1) {
    finishMarbleMatch(state);
    return;
  }

  const curSeat = state.seats[state.currentTurnIndex];
  if (state.extraTurnPending && curSeat && !curSeat.bankrupt && curSeat.islandTurnsLeft === 0) {
    state.extraTurnPending = false;
    state.phase = 'ROLL_DICE';
    state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
    state.lastEventBanner = `🎲 더블 보너스! ${curSeat.name}님 한 번 더!`;
    return;
  }

  state.extraTurnPending = false;
  const len = state.seats.length;
  let nextIdx = state.currentTurnIndex;
  for (let i = 1; i <= len; i++) {
    const candidate = (state.currentTurnIndex + i) % len;
    const s = state.seats[candidate];
    if (s && s.inMatch && !s.bankrupt) {
      if (candidate <= state.currentTurnIndex) {
        state.roundNumber += 1;
      }
      nextIdx = candidate;
      break;
    }
  }

  if (state.roundNumber > state.maxRounds) {
    finishMarbleMatch(state);
    return;
  }

  state.currentTurnIndex = nextIdx;
  state.phase = 'ROLL_DICE';
  state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
  state.lastEventBanner = `${state.seats[nextIdx]?.name ?? ''}님의 주사위 차례!`;
}

function finishMarbleMatch(state: MarbleState): void {
  state.phase = 'GAME_OVER';
  state.currentTurnIndex = -1;
  state.turnDeadline = null;

  const contenders = state.seats.filter((s): s is MarbleSeat => Boolean(s && s.inMatch));
  contenders.sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    return getSeatNetWorth(state, b) - getSeatNetWorth(state, a);
  });

  const winner = contenders[0];
  if (winner) {
    // Liquidate remaining property value cleanly? Keep player chips intact + award property liquidation bonus if needed,
    // or rank by net worth! Awarding a small match trophy pot (welfarePot) to winner keeps chip balances clean.
    if (state.welfarePot > 0) {
      winner.chips += state.welfarePot;
      state.welfarePot = 0;
    }
    state.winnerSeatIndex = winner.seatIndex;
    state.winnerName = winner.name;
    state.lastEventBanner = `🏆 ${winner.name} 세계일주 우승! (총 자산 ${getSeatNetWorth(state, winner).toLocaleString()})`;
    emitSound(state, 'win');
    addLog(state, `🏆 ${winner.name} 부루마블 최종 우승!`);
  }
}

function chargeSeatChips(state: MarbleState, seat: MarbleSeat, amount: number, creditor: MarbleSeat | null): boolean {
  if (seat.chips >= amount) {
    seat.chips -= amount;
    if (creditor) creditor.chips += amount;
    else state.welfarePot += amount;
    return true;
  }

  // Auto-liquidate owned properties at 70% value until debt covered
  const owned = state.board.filter((t) => t.ownerSeatIndex === seat.seatIndex);
  for (const tile of owned) {
    if (seat.chips >= amount) break;
    const refund = Math.floor(getMarbleTileValue(state, tile) * 0.7);
    seat.chips += refund;
    tile.ownerSeatIndex = null;
    tile.level = 0;
    if (state.olympicTileIndex === tile.index) state.olympicTileIndex = null;
    addLog(state, `🏦 ${seat.name} ${tile.nameKo} 긴급 매각 (+${refund.toLocaleString()})`);
  }

  if (seat.chips >= amount) {
    seat.chips -= amount;
    if (creditor) creditor.chips += amount;
    else state.welfarePot += amount;
    return true;
  }

  // Bankrupt!
  const remaining = seat.chips;
  seat.chips = 0;
  if (creditor) creditor.chips += remaining;
  else state.welfarePot += remaining;
  seat.bankrupt = true;
  seat.lastActionText = '파산!';
  state.lastEventBanner = `💥 ${seat.name} 파산 탈락!`;
  addLog(state, `💥 ${seat.name} 파산으로 게임에서 탈락했습니다.`);
  return false;
}

function resolveTileLanding(state: MarbleState, seat: MarbleSeat): void {
  const tile = state.board[seat.position];
  if (!tile) {
    advanceMarbleTurn(state);
    return;
  }

  if (tile.kind === 'START') {
    const bonus = state.ante * 5;
    seat.chips += bonus;
    seat.lastActionText = `출발지 +${bonus.toLocaleString()}`;
    state.lastEventBanner = `${seat.name} 출발지 도착! 보너스 +${bonus.toLocaleString()}`;
    emitSound(state, 'hop');
    advanceMarbleTurn(state);
    return;
  }

  if (tile.kind === 'ISLAND') {
    seat.islandTurnsLeft = 3;
    seat.consecutiveDoubles = 0;
    state.extraTurnPending = false;
    seat.lastActionText = '무인도 표류!';
    state.lastEventBanner = `🏝️ ${seat.name} 무인도 도착! (3턴 대기 또는 더블 탈출)`;
    emitSound(state, 'jail');
    addLog(state, `🏝️ ${seat.name} 무인도 입도`);
    advanceMarbleTurn(state);
    return;
  }

  if (tile.kind === 'SPACE') {
    state.phase = 'WORLD_TRAVEL';
    state.extraTurnPending = false;
    state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
    seat.lastActionText = '우주여행 대기';
    state.lastEventBanner = `🚀 ${seat.name} 우주정거장 도착! 이동할 칸을 클릭하세요!`;
    emitSound(state, 'space');
    return;
  }

  if (tile.kind === 'OLYMPIC') {
    const myCities = state.board.filter((t) => t.ownerSeatIndex === seat.seatIndex);
    if (myCities.length > 0) {
      myCities.sort((a, b) => getMarbleTileToll(state, b) - getMarbleTileToll(state, a));
      state.olympicTileIndex = myCities[0].index;
      seat.lastActionText = `${myCities[0].nameKo} 올림픽 2배!`;
      state.lastEventBanner = `🏅 ${seat.name} 올림픽 개최! ${myCities[0].nameKo} 통행료 2배!`;
    } else {
      const bonus = state.ante * 4;
      seat.chips += bonus;
      seat.lastActionText = `올림픽 축하금 +${bonus.toLocaleString()}`;
      state.lastEventBanner = `🏅 ${seat.name} 올림픽 관람 보너스 +${bonus.toLocaleString()}!`;
    }
    emitSound(state, 'build');
    advanceMarbleTurn(state);
    return;
  }

  if (tile.kind === 'TAX') {
    const tax = state.ante * 5;
    chargeSeatChips(state, seat, tax, null);
    seat.lastActionText = `국세청 -${tax.toLocaleString()}`;
    state.lastEventBanner = `🏛️ ${seat.name} 국세청 세금 ${tax.toLocaleString()} 납부!`;
    emitSound(state, 'toll');
    addLog(state, `🏛️ ${seat.name} 국세청 세금 -${tax.toLocaleString()}`);
    advanceMarbleTurn(state);
    return;
  }

  if (tile.kind === 'GOLDEN_KEY') {
    const keyCard = GOLDEN_KEY_CARDS[Math.floor(Math.random() * GOLDEN_KEY_CARDS.length)];
    state.activeGoldenKey = keyCard;
    state.phase = 'GOLDEN_KEY_MODAL';
    state.turnDeadline = Date.now() + 12000;
    seat.lastActionText = `황금열쇠: ${keyCard.titleKo}`;
    state.lastEventBanner = `🗝️ ${seat.name} 황금열쇠 뽑음! (${keyCard.titleKo})`;
    emitSound(state, 'key');
    addLog(state, `🗝️ ${seat.name} 황금열쇠: ${keyCard.titleKo}`);
    return;
  }

  // CITY or TOURIST
  if (tile.ownerSeatIndex === null) {
    const landCost = tile.landCostMult * state.ante;
    if (seat.chips >= landCost) {
      state.phase = 'BUY_OR_BUILD';
      state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
      state.lastEventBanner = `${seat.name} [${tile.nameKo}] 빈 땅 도착! (${landCost.toLocaleString()} 매입 가능)`;
      emitSound(state, 'hop');
      return;
    } else {
      seat.lastActionText = `${tile.nameKo} 패스 (칩 부족)`;
      emitSound(state, 'hop');
      advanceMarbleTurn(state);
      return;
    }
  }

  if (tile.ownerSeatIndex === seat.seatIndex) {
    if (tile.kind === 'CITY' && tile.level < 4) {
      const upgradeCost = tile.buildCostMult * state.ante;
      if (seat.chips >= upgradeCost) {
        state.phase = 'BUY_OR_BUILD';
        state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
        state.lastEventBanner = `${seat.name} 내 도시 [${tile.nameKo}] 건설 가능! (${upgradeCost.toLocaleString()})`;
        emitSound(state, 'hop');
        return;
      }
    }
    seat.lastActionText = `${tile.nameKo} 휴식`;
    emitSound(state, 'hop');
    advanceMarbleTurn(state);
    return;
  }

  // Owned by opponent -> pay toll!
  const owner = state.seats[tile.ownerSeatIndex];
  const toll = getMarbleTileToll(state, tile);
  chargeSeatChips(state, seat, toll, owner ?? null);
  seat.lastActionText = `${tile.nameKo} 통행료 -${toll.toLocaleString()}`;
  state.lastEventBanner = `💸 ${seat.name} → ${owner?.name ?? ''}에게 ${tile.nameKo} 통행료 ${toll.toLocaleString()} 지불!`;
  emitSound(state, 'toll');
  addLog(state, `💸 ${seat.name} → ${owner?.name ?? ''} [${tile.nameKo}] 통행료 ${toll.toLocaleString()}`);
  advanceMarbleTurn(state);
}

export function rollMarbleDice(
  state: MarbleState,
  seatIndex: number,
  payBail = false
): { ok: boolean; reason?: string } {
  if (state.phase !== 'ROLL_DICE') return { ok: false, reason: '주사위를 굴릴 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch || seat.bankrupt) return { ok: false, reason: '유효한 참가자가 아닙니다.' };

  if (seat.islandTurnsLeft > 0) {
    if (seat.escapeCards > 0) {
      seat.escapeCards -= 1;
      seat.islandTurnsLeft = 0;
      seat.lastActionText = '탈출권 사용!';
    } else if (payBail) {
      const bail = state.ante * 5;
      if (seat.chips < bail) return { ok: false, reason: '보석금이 부족합니다.' };
      chargeSeatChips(state, seat, bail, null);
      seat.islandTurnsLeft = 0;
      seat.lastActionText = `보석금 ${bail.toLocaleString()} 탈출!`;
    }
  }

  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  const isDouble = d1 === d2;
  state.dice = [d1, d2];

  if (seat.islandTurnsLeft > 0) {
    if (isDouble) {
      seat.islandTurnsLeft = 0;
      seat.lastActionText = `더블 (${d1}+${d2}) 무인도 탈출!`;
      emitSound(state, 'double');
    } else {
      seat.islandTurnsLeft -= 1;
      seat.lastActionText = `무인도 대기 (${seat.islandTurnsLeft}턴 남음)`;
      state.lastEventBanner = `🏝️ ${seat.name} (${d1}+${d2}) 무인도 탈출 실패!`;
      emitSound(state, 'dice');
      advanceMarbleTurn(state);
      return { ok: true };
    }
  }

  if (isDouble) {
    seat.consecutiveDoubles += 1;
    if (seat.consecutiveDoubles >= 3) {
      seat.position = 6; // 무인도
      seat.islandTurnsLeft = 3;
      seat.consecutiveDoubles = 0;
      state.extraTurnPending = false;
      seat.lastActionText = '3연속 더블 → 무인도!';
      state.lastEventBanner = `🚨 ${seat.name} 3연속 더블로 무인도 직행!`;
      emitSound(state, 'jail');
      addLog(state, `🚨 ${seat.name} 3연속 더블 → 무인도!`);
      advanceMarbleTurn(state);
      return { ok: true };
    }
    state.extraTurnPending = true;
    emitSound(state, 'double');
  } else {
    seat.consecutiveDoubles = 0;
    state.extraTurnPending = false;
    emitSound(state, 'dice');
  }

  const steps = d1 + d2;
  const oldPos = seat.position;
  const newPos = (oldPos + steps) % state.board.length;
  if (newPos < oldPos && newPos !== 0) {
    const salary = state.ante * 10;
    seat.chips += salary;
    addLog(state, `💰 ${seat.name} 출발지 통과 월급 +${salary.toLocaleString()}`);
  }
  seat.position = newPos;
  addLog(state, `🎲 ${seat.name}: ${d1}+${d2}=${steps}칸 이동 → ${state.board[newPos].nameKo}`);
  resolveTileLanding(state, seat);
  return { ok: true };
}

export function applyMarbleBuyOrBuild(
  state: MarbleState,
  seatIndex: number,
  buyOrUpgradeLevels: number // 0 = skip, 1 = buy land / +1 level, 2..4 = buy & build up to target level
): { ok: boolean; reason?: string } {
  if (state.phase !== 'BUY_OR_BUILD') return { ok: false, reason: '매입/건설 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  const tile = seat ? state.board[seat.position] : null;
  if (!seat || !tile) return { ok: false, reason: '유효하지 않은 상태입니다.' };

  if (buyOrUpgradeLevels <= 0) {
    seat.lastActionText = `${tile.nameKo} 패스`;
    advanceMarbleTurn(state);
    return { ok: true };
  }

  if (tile.ownerSeatIndex === null) {
    const maxAllowedLevel = tile.kind === 'TOURIST' ? 1 : Math.min(4, buyOrUpgradeLevels);
    let cost = tile.landCostMult * state.ante;
    const extraLevels = Math.max(0, maxAllowedLevel - 1);
    cost += extraLevels * tile.buildCostMult * state.ante;

    if (seat.chips < cost) {
      return { ok: false, reason: '보유 칩이 부족합니다.' };
    }
    seat.chips -= cost;
    tile.ownerSeatIndex = seat.seatIndex;
    tile.level = maxAllowedLevel as 1 | 2 | 3 | 4;
    const lvlLabel = tile.level === 1 ? '땅 매입' : tile.level === 2 ? '별장 건설' : tile.level === 3 ? '빌딩 건설' : '호텔 랜드마크!';
    seat.lastActionText = `${tile.nameKo} ${lvlLabel}`;
    state.lastEventBanner = `🏗️ ${seat.name} [${tile.nameKo}] ${lvlLabel}! (-${cost.toLocaleString()})`;
    emitSound(state, tile.level > 1 ? 'build' : 'buy');
    addLog(state, `🏗️ ${seat.name} [${tile.nameKo}] ${lvlLabel} (-${cost.toLocaleString()})`);
    advanceMarbleTurn(state);
    return { ok: true };
  }

  if (tile.ownerSeatIndex === seat.seatIndex && tile.kind === 'CITY' && tile.level < 4) {
    const targetLevel = Math.min(4, Math.max(tile.level + 1, buyOrUpgradeLevels));
    const deltaLevels = targetLevel - tile.level;
    const cost = deltaLevels * tile.buildCostMult * state.ante;
    if (seat.chips < cost) return { ok: false, reason: '건설 비용이 부족합니다.' };
    seat.chips -= cost;
    tile.level = targetLevel as 2 | 3 | 4;
    const lvlLabel = tile.level === 2 ? '별장 증축' : tile.level === 3 ? '빌딩 증축' : '호텔 랜드마크!';
    seat.lastActionText = `${tile.nameKo} ${lvlLabel}`;
    state.lastEventBanner = `🏰 ${seat.name} [${tile.nameKo}] ${lvlLabel}! (-${cost.toLocaleString()})`;
    emitSound(state, 'build');
    addLog(state, `🏰 ${seat.name} [${tile.nameKo}] ${lvlLabel}`);
    advanceMarbleTurn(state);
    return { ok: true };
  }

  advanceMarbleTurn(state);
  return { ok: true };
}

export function resolveMarbleGoldenKey(state: MarbleState, seatIndex: number): { ok: boolean } {
  if (state.phase !== 'GOLDEN_KEY_MODAL') return { ok: false };
  if (state.currentTurnIndex !== seatIndex) return { ok: false };
  const seat = state.seats[seatIndex];
  const card = state.activeGoldenKey;
  state.activeGoldenKey = null;
  if (!seat || !card) {
    advanceMarbleTurn(state);
    return { ok: true };
  }

  const mult = card.amountMult ?? 4;
  switch (card.effectKind) {
    case 'BONUS': {
      const gain = state.ante * mult;
      seat.chips += gain;
      seat.lastActionText = `${card.titleKo} +${gain.toLocaleString()}`;
      break;
    }
    case 'TAX': {
      const loss = state.ante * mult;
      chargeSeatChips(state, seat, loss, null);
      seat.lastActionText = `${card.titleKo} -${loss.toLocaleString()}`;
      break;
    }
    case 'ESCAPE_CARD': {
      seat.escapeCards += 1;
      seat.lastActionText = '무인도 탈출권 획득!';
      break;
    }
    case 'BIRTHDAY': {
      const giftEach = state.ante * mult;
      let total = 0;
      for (const other of state.seats) {
        if (!other || !other.inMatch || other.bankrupt || other.seatIndex === seat.seatIndex) continue;
        const paid = Math.min(other.chips, giftEach);
        other.chips -= paid;
        total += paid;
      }
      seat.chips += total;
      seat.lastActionText = `생일 축하금 +${total.toLocaleString()}`;
      break;
    }
    case 'GO_START': {
      seat.position = 0;
      const salary = state.ante * 10;
      seat.chips += salary;
      seat.lastActionText = `출발지 워프 +${salary.toLocaleString()}`;
      break;
    }
    case 'GO_ISLAND': {
      seat.position = 6;
      seat.islandTurnsLeft = 3;
      state.extraTurnPending = false;
      seat.lastActionText = '무인도 조난!';
      break;
    }
    case 'GO_SPACE': {
      seat.position = 18;
      state.phase = 'WORLD_TRAVEL';
      state.turnDeadline = Date.now() + state.turnTimeoutSec * 1000;
      state.lastEventBanner = `🚀 ${seat.name} 황금열쇠로 우주정거장 워프! 이동할 칸을 선택하세요!`;
      return { ok: true };
    }
  }

  advanceMarbleTurn(state);
  return { ok: true };
}

export function applyMarbleWorldTravel(
  state: MarbleState,
  seatIndex: number,
  targetTileIndex: number
): { ok: boolean; reason?: string } {
  if (state.phase !== 'WORLD_TRAVEL') return { ok: false, reason: '우주여행 단계가 아닙니다.' };
  if (state.currentTurnIndex !== seatIndex) return { ok: false, reason: '당신의 차례가 아닙니다.' };
  const seat = state.seats[seatIndex];
  if (!seat || targetTileIndex < 0 || targetTileIndex >= state.board.length) {
    return { ok: false, reason: '유효하지 않은 칸입니다.' };
  }
  if (targetTileIndex < seat.position && targetTileIndex !== 0) {
    const salary = state.ante * 10;
    seat.chips += salary;
    addLog(state, `💰 ${seat.name} 우주여행 출발지 경유 +${salary.toLocaleString()}`);
  }
  seat.position = targetTileIndex;
  addLog(state, `🚀 ${seat.name} 우주여행 → ${state.board[targetTileIndex].nameKo}`);
  resolveTileLanding(state, seat);
  return { ok: true };
}

export function chooseMarbleBotAction(state: MarbleState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat) return;
  if (state.phase === 'ROLL_DICE') {
    const payBail = seat.islandTurnsLeft > 0 && seat.chips >= state.ante * 15;
    rollMarbleDice(state, seatIndex, payBail);
    return;
  }
  if (state.phase === 'BUY_OR_BUILD') {
    const tile = state.board[seat.position];
    if (!tile) {
      applyMarbleBuyOrBuild(state, seatIndex, 0);
      return;
    }
    const reserve = state.ante * 6;
    if (tile.ownerSeatIndex === null) {
      const landCost = tile.landCostMult * state.ante;
      const twoLevelCost = landCost + tile.buildCostMult * state.ante;
      if (tile.kind === 'CITY' && seat.chips - twoLevelCost >= reserve) {
        applyMarbleBuyOrBuild(state, seatIndex, 2);
      } else if (seat.chips - landCost >= reserve * 0.4) {
        applyMarbleBuyOrBuild(state, seatIndex, 1);
      } else {
        applyMarbleBuyOrBuild(state, seatIndex, 0);
      }
      return;
    }
    if (tile.ownerSeatIndex === seat.seatIndex && tile.level < 4) {
      const upCost = tile.buildCostMult * state.ante;
      if (seat.chips - upCost >= reserve * 0.4) {
        applyMarbleBuyOrBuild(state, seatIndex, tile.level + 1);
        return;
      }
    }
    applyMarbleBuyOrBuild(state, seatIndex, 0);
    return;
  }
  if (state.phase === 'GOLDEN_KEY_MODAL') {
    resolveMarbleGoldenKey(state, seatIndex);
    return;
  }
  if (state.phase === 'WORLD_TRAVEL') {
    // Pick best unowned city affordable, or own city to upgrade, else start (0)
    const unowned = state.board.find(
      (t) => (t.kind === 'CITY' || t.kind === 'TOURIST') && t.ownerSeatIndex === null && seat.chips >= t.landCostMult * state.ante
    );
    if (unowned) {
      applyMarbleWorldTravel(state, seatIndex, unowned.index);
      return;
    }
    const ownUpgrade = state.board.find((t) => t.ownerSeatIndex === seat.seatIndex && t.kind === 'CITY' && t.level < 4);
    applyMarbleWorldTravel(state, seatIndex, ownUpgrade ? ownUpgrade.index : 0);
  }
}

export function forfeitMarbleSeat(state: MarbleState, seatIndex: number): void {
  const seat = state.seats[seatIndex];
  if (!seat || !seat.inMatch) return;
  seat.bankrupt = true;
  seat.inMatch = false;
  for (const tile of state.board) {
    if (tile.ownerSeatIndex === seatIndex) {
      tile.ownerSeatIndex = null;
      tile.level = 0;
      if (state.olympicTileIndex === tile.index) state.olympicTileIndex = null;
    }
  }
  const alive = state.seats.filter((s) => s && s.inMatch && !s.bankrupt);
  if (alive.length <= 1) {
    finishMarbleMatch(state);
    return;
  }
  if (state.currentTurnIndex === seatIndex) {
    state.extraTurnPending = false;
    advanceMarbleTurn(state);
  }
}
