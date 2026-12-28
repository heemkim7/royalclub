import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatchMindDrawOp } from '../games/catchMind';
import type { GameType } from '../games/registry';
import type { AnyGameSnapshot, CreateRoomPayload } from '../games/snapshotTypes';
import type { ActionKind, SeatReaction } from '../poker/types';
import { isAllowedThrowProp, type ThrowPropId } from '../utils/tableUxLogic';
import { isRoomNotFoundError, resolveRoomLossRecovery } from '../utils/roomRecovery';

interface ActiveRoomSession {
  roomId: string;
  playerName: string;
  gameType?: GameType;
  practice?: boolean;
}

export interface LiveThrowEvent {
  id: string;
  playerId: string;
  fromSeatIndex: number;
  targetSeatIndex: number;
  propId: ThrowPropId;
  timestamp: number;
}

interface SavedSeatSession {
  seatToken: string;
  playerId: string;
  playerName: string;
  updatedAt: number;
}

const SEAT_SESSIONS_KEY = 'royal_club_seat_sessions';
const ACTIVE_ROOM_KEY = 'royal_club_active_room';

function readSeatSessions(): Record<string, SavedSeatSession> {
  try {
    const raw = localStorage.getItem(SEAT_SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SavedSeatSession>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getSavedSeatToken(roomId: string): string | undefined {
  const clean = roomId.toUpperCase().trim();
  if (!clean) return undefined;
  return readSeatSessions()[clean]?.seatToken;
}

function saveSeatSession(roomId: string, session: SavedSeatSession): void {
  const clean = roomId.toUpperCase().trim();
  if (!clean) return;
  try {
    const all = readSeatSessions();
    all[clean] = session;
    const entries = Object.entries(all).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    const trimmed = Object.fromEntries(entries.slice(0, 20));
    localStorage.setItem(SEAT_SESSIONS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function removeSeatSession(roomId: string): void {
  const clean = roomId.toUpperCase().trim();
  if (!clean) return;
  try {
    const all = readSeatSessions();
    if (clean in all) {
      delete all[clean];
      localStorage.setItem(SEAT_SESSIONS_KEY, JSON.stringify(all));
    }
  } catch {
    // ignore storage errors
  }
}

function getInitialActiveRoom(): ActiveRoomSession | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room') || params.get('autostart') === '1') return null;
    const raw = localStorage.getItem(ACTIVE_ROOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRoomSession;
    if (parsed?.roomId && getSavedSeatToken(parsed.roomId)) {
      return {
        roomId: parsed.roomId.toUpperCase().trim(),
        playerName: (parsed.playerName || '플레이어').trim(),
        gameType: parsed.gameType,
        practice: Boolean(parsed.practice),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveActiveRoom(room: ActiveRoomSession | null): void {
  try {
    if (!room) {
      localStorage.removeItem(ACTIVE_ROOM_KEY);
    } else {
      localStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify(room));
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveWebSocketUrl(): string {
  const configured = (import.meta.env.VITE_WS_URL || '').trim();
  if (configured) {
    if (/^https:\/\//i.test(configured)) return configured.replace(/^https:/i, 'wss:');
    if (/^http:\/\//i.test(configured)) return configured.replace(/^http:/i, 'ws:');
    if (/^wss?:\/\//i.test(configured)) return configured;
    if (configured.startsWith('/')) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${window.location.host}${configured}`;
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function getSavedNickname(): string {
  try {
    return localStorage.getItem('royal_holdem_nickname') || '';
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try {
    localStorage.setItem('royal_holdem_nickname', name);
  } catch {
    // ignore storage errors
  }
}

export function usePokerSocket() {
  const [playerId, setPlayerId] = useState<string>('');
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [snapshot, setSnapshot] = useState<AnyGameSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<number, SeatReaction>>({});
  const [lastThrow, setLastThrow] = useState<LiveThrowEvent | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<string[]>([]);
  const lastRoomRef = useRef<ActiveRoomSession | null>(getInitialActiveRoom());
  const snapshotRef = useRef<AnyGameSnapshot | null>(null);
  const playerIdRef = useRef<string>('');
  const clientInstanceIdRef = useRef<string>(
    `c-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
  );
  const clientSeqRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recoveryLockRef = useRef(false);
  const reactionTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const catchMindDrawListenersRef = useRef<Set<(op: CatchMindDrawOp) => void>>(new Set());
  const unmountedRef = useRef(false);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const nextSeq = ++clientSeqRef.current;
    const serialized = JSON.stringify({
      ...payload,
      clientSeq: nextSeq,
      clientInstanceId: clientInstanceIdRef.current,
    });
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    } else {
      queueRef.current.push(serialized);
    }
  }, []);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    const wsUrl = resolveWebSocketUrl();
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws || unmountedRef.current) {
        ws.close();
        return;
      }
      reconnectAttemptRef.current = 0;
      setConnected(true);
      setReconnecting(false);
      setErrorMessage(null);

      if (lastRoomRef.current && lastRoomRef.current.roomId) {
        const roomId = lastRoomRef.current.roomId;
        const playerName = lastRoomRef.current.playerName;
        const seatToken = getSavedSeatToken(roomId);
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomId,
            playerName,
            seatToken,
            clientSeq: ++clientSeqRef.current,
            clientInstanceId: clientInstanceIdRef.current,
          })
        );
      }

      while (queueRef.current.length > 0) {
        const msg = queueRef.current.shift();
        if (msg) ws.send(msg);
      }
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      try {
        const data = JSON.parse(event.data as string);
        if (data.type === 'session') {
          const roomId = String(data.roomId || '').toUpperCase().trim();
          const serverPlayerId = String(data.playerId || '');
          const seatToken = String(data.seatToken || '');
          if (serverPlayerId) {
            playerIdRef.current = serverPlayerId;
            setPlayerId(serverPlayerId);
          }
          recoveryLockRef.current = false;
          if (roomId && seatToken && serverPlayerId) {
            const name = lastRoomRef.current?.playerName || getSavedNickname() || '플레이어';
            saveSeatSession(roomId, {
              seatToken,
              playerId: serverPlayerId,
              playerName: name,
              updatedAt: Date.now(),
            });
            lastRoomRef.current = {
              roomId,
              playerName: name,
              gameType: lastRoomRef.current?.gameType,
              practice: Boolean(lastRoomRef.current?.practice),
            };
            saveActiveRoom(lastRoomRef.current);
          }
        } else if (data.type === 'state') {
          const snap = data.snapshot as AnyGameSnapshot;
          if (snap.youPlayerId) {
            playerIdRef.current = snap.youPlayerId;
            setPlayerId(snap.youPlayerId);
          }
          snapshotRef.current = snap;
          setSnapshot(snap);
          const resolvedPid = snap.youPlayerId || playerIdRef.current;
          const resolvedName =
            snap.seats.find((s) => s?.playerId === resolvedPid)?.name ||
            lastRoomRef.current?.playerName ||
            '플레이어';
          lastRoomRef.current = {
            roomId: snap.roomId,
            playerName: resolvedName,
            gameType: snap.gameType,
            practice: Boolean(lastRoomRef.current?.practice),
          };
          saveActiveRoom(lastRoomRef.current);
        } else if (data.type === 'throw_prop' && data.throwEvent) {
          const ev = data.throwEvent as LiveThrowEvent;
          if (isAllowedThrowProp(ev.propId)) {
            setLastThrow(ev);
          }
        } else if (data.type === 'reaction') {
          const reaction = data.reaction as SeatReaction;
          setReactions((prev) => ({ ...prev, [reaction.seatIndex]: reaction }));
          if (reactionTimersRef.current[reaction.seatIndex]) {
            clearTimeout(reactionTimersRef.current[reaction.seatIndex]);
          }
          reactionTimersRef.current[reaction.seatIndex] = setTimeout(() => {
            setReactions((prev) => {
              const next = { ...prev };
              delete next[reaction.seatIndex];
              return next;
            });
          }, 2800);
        } else if (data.type === 'catch_mind_draw' && data.op) {
          const op = data.op as CatchMindDrawOp;
          catchMindDrawListenersRef.current.forEach((cb) => cb(op));
        } else if (data.type === 'error') {
          const msgText = String(data.message || '오류가 발생했습니다.');
          const errorCode = typeof data.code === 'string' ? data.code : null;
          if (isRoomNotFoundError(msgText, errorCode)) {
            if (recoveryLockRef.current) return;
            recoveryLockRef.current = true;
            const lost = lastRoomRef.current;
            const recovery = resolveRoomLossRecovery({
              practice: Boolean(lost?.practice),
              gameType: snapshotRef.current?.gameType || lost?.gameType,
              playerName: lost?.playerName,
            });
            if (lost?.roomId) removeSeatSession(lost.roomId);
            lastRoomRef.current = null;
            saveActiveRoom(null);
            snapshotRef.current = null;
            setSnapshot(null);
            if (recovery.action === 'restart_practice') {
              setErrorMessage('테이블 연결이 초기화되어 새 연습 테이블을 준비합니다.');
              sendRaw({
                type: 'quick_practice',
                gameType: recovery.gameType,
                playerName: recovery.playerName,
              });
              lastRoomRef.current = {
                roomId: '',
                playerName: recovery.playerName,
                gameType: recovery.gameType,
                practice: true,
              };
            } else {
              setErrorMessage('방을 찾을 수 없습니다. 로비로 돌아갑니다.');
              recoveryLockRef.current = false;
            }
            setTimeout(() => {
              setErrorMessage(null);
              recoveryLockRef.current = false;
            }, 4000);
            return;
          }
          setErrorMessage(msgText);
          setTimeout(() => setErrorMessage(null), 4000);
        }
      } catch {
        // ignore invalid json
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      setConnected(false);
      if (!unmountedRef.current) {
        setReconnecting(true);
        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current = Math.min(attempt + 1, 10);
        const delayMs = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.floor(Math.random() * 400);
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(connect, delayMs);
      }
    };
  }, []);

  const reconnectNow = useCallback(() => {
    if (unmountedRef.current) return;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectAttemptRef.current = 0;
    const prev = wsRef.current;
    if (prev && prev.readyState !== WebSocket.CLOSED) {
      wsRef.current = null;
      try {
        prev.close();
      } catch {
        // ignore close errors
      }
    }
    setReconnecting(true);
    connect();
  }, [connect]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();

    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);

    return () => {
      unmountedRef.current = true;
      clearInterval(pingInterval);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const createRoom = useCallback(
    (
      gameType: GameType,
      playerName: string,
      settings: CreateRoomPayload['settings'],
      initialBots = 0
    ) => {
      saveNickname(playerName);
      lastRoomRef.current = { roomId: '', playerName, gameType, practice: false };
      sendRaw({ type: 'create_room', gameType, playerName, settings, initialBots });
    },
    [sendRaw]
  );

  const quickPractice = useCallback(
    (gameType: GameType, playerName: string) => {
      saveNickname(playerName);
      lastRoomRef.current = { roomId: '', playerName, gameType, practice: true };
      sendRaw({ type: 'quick_practice', gameType, playerName });
    },
    [sendRaw]
  );

  const joinRoom = useCallback(
    (roomId: string, playerName: string) => {
      const cleanRoomId = roomId.toUpperCase().trim();
      saveNickname(playerName);
      lastRoomRef.current = { roomId: cleanRoomId, playerName, practice: false };
      saveActiveRoom(lastRoomRef.current);
      const seatToken = getSavedSeatToken(cleanRoomId);
      sendRaw({ type: 'join_room', roomId: cleanRoomId, playerName, seatToken });
    },
    [sendRaw]
  );

  const leaveRoom = useCallback(() => {
    const activeRoomId = lastRoomRef.current?.roomId || snapshot?.roomId;
    if (activeRoomId) removeSeatSession(activeRoomId);
    lastRoomRef.current = null;
    saveActiveRoom(null);
    sendRaw({ type: 'leave_room' });
    snapshotRef.current = null;
    setSnapshot(null);
  }, [sendRaw, snapshot?.roomId]);

  const sendAction = useCallback(
    (action: ActionKind, amount?: number) => {
      sendRaw({ type: 'action', action, amount });
    },
    [sendRaw]
  );

  const keepAlive = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ping' }));
    }
  }, []);

  return {
    playerId,
    connected,
    reconnecting,
    reconnectNow,
    snapshot,
    errorMessage,
    clearError: () => setErrorMessage(null),
    reactions,
    lastThrow,
    createRoom,
    quickPractice,
    joinRoom,
    leaveRoom,
    sendAction,
    keepAlive,
    sendSevenChoice: (discardIndex: number, openIndex: number) =>
      sendRaw({ type: 'seven_choice', discardIndex, openIndex }),
    sendSeotdaPick2: (indices: [number, number]) =>
      sendRaw({ type: 'seotda_pick2', indices }),
    sendGostopPlay: (cardId: string, callShake = false) =>
      sendRaw({ type: 'gostop_play', cardId, callShake }),
    sendGostopChooseFloor: (floorCardId: string) =>
      sendRaw({ type: 'gostop_choose_floor', floorCardId }),
    sendGostopDecision: (decision: 'GO' | 'STOP') =>
      sendRaw({ type: 'gostop_decision', decision }),
    sendLiarsBid: (quantity: number, face: number) =>
      sendRaw({ type: 'liars_bid', quantity, face }),
    sendLiarsChallenge: () =>
      sendRaw({ type: 'liars_challenge' }),
    sendLiarsSpotOn: () =>
      sendRaw({ type: 'liars_spot_on' }),
    sendYachtHold: (dieIndex: number) =>
      sendRaw({ type: 'yacht_hold', dieIndex }),
    sendYachtRoll: () =>
      sendRaw({ type: 'yacht_roll' }),
    sendYachtSelect: (category: string) =>
      sendRaw({ type: 'yacht_select', category }),
    sendPresidentPlay: (cardIds: string[]) =>
      sendRaw({ type: 'president_play', cardIds }),
    sendPresidentPass: () =>
      sendRaw({ type: 'president_pass' }),
    sendLexioPlay: (tileIds: string[]) =>
      sendRaw({ type: 'lexio_play', tileIds }),
    sendLexioPass: () =>
      sendRaw({ type: 'lexio_pass' }),
    sendBlackjackBet: (amount?: number) =>
      sendRaw({ type: 'blackjack_bet', amount }),
    sendBlackjackAction: (action: 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT') =>
      sendRaw({ type: 'blackjack_action', action }),
    sendOneCardPlay: (cardId: string) =>
      sendRaw({ type: 'onecard_play', cardId }),
    sendOneCardDraw: () =>
      sendRaw({ type: 'onecard_draw' }),
    sendOneCardSuit: (suit: 's' | 'h' | 'd' | 'c') =>
      sendRaw({ type: 'onecard_suit', suit }),
    sendOneCardCall: () =>
      sendRaw({ type: 'onecard_call' }),
    sendLiarWordChecked: () =>
      sendRaw({ type: 'liar_word_checked' }),
    sendLiarHint: (hint: string) =>
      sendRaw({ type: 'liar_hint', hint }),
    sendLiarVote: (targetSeatIndex: number) =>
      sendRaw({ type: 'liar_vote', targetSeatIndex }),
    sendLiarGuess: (guess: string) =>
      sendRaw({ type: 'liar_guess', guess }),
    sendMarbleRoll: (payBail = false) =>
      sendRaw({ type: 'marble_roll', payBail }),
    sendMarbleBuy: (targetLevel: number) =>
      sendRaw({ type: 'marble_buy', targetLevel }),
    sendMarbleKeyOk: () =>
      sendRaw({ type: 'marble_key_ok' }),
    sendMarbleTravel: (targetTileIndex: number) =>
      sendRaw({ type: 'marble_travel', targetTileIndex }),
    sendSkullKingBid: (bid: number) =>
      sendRaw({ type: 'skull_king_bid', bid }),
    sendSkullKingPlay: (cardId: string) =>
      sendRaw({ type: 'skull_king_play', cardId }),
    sendCatchMindWord: (choiceIndex: number) =>
      sendRaw({ type: 'catch_mind_select_word', choiceIndex }),
    sendCatchMindDraw: (op: CatchMindDrawOp) =>
      sendRaw({ type: 'catch_mind_draw', op }),
    sendCatchMindGuess: (text: string) =>
      sendRaw({ type: 'catch_mind_guess', text }),
    sendCatchMindSkip: () =>
      sendRaw({ type: 'catch_mind_skip' }),
    subscribeCatchMindDraw: (cb: (op: CatchMindDrawOp) => void) => {
      catchMindDrawListenersRef.current.add(cb);
      return () => {
        catchMindDrawListenersRef.current.delete(cb);
      };
    },
    sitDown: (seatIndex: number) => sendRaw({ type: 'sit_down', seatIndex }),
    standUp: () => sendRaw({ type: 'stand_up' }),
    addBot: (seatIndex?: number) => sendRaw({ type: 'add_bot', seatIndex }),
    removeBot: (seatIndex: number) => sendRaw({ type: 'remove_bot', seatIndex }),
    startGame: () => sendRaw({ type: 'start_game' }),
    nextHand: () => sendRaw({ type: 'next_hand' }),
    togglePause: () => sendRaw({ type: 'toggle_pause' }),
    rebuy: () => sendRaw({ type: 'rebuy' }),
    grantChips: (targetPlayerId: string, amount: number) =>
      sendRaw({ type: 'grant_chips', targetPlayerId, amount }),
    revealCards: () => sendRaw({ type: 'reveal_cards' }),
    sendChat: (text: string) => sendRaw({ type: 'chat', text }),
    sendReaction: (text: string) => sendRaw({ type: 'reaction', text }),
    sendThrowProp: (targetSeatIndex: number, propId: ThrowPropId) =>
      sendRaw({ type: 'throw_prop', targetSeatIndex, propId }),
  };
}
