import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameType } from '../games/registry';
import type { AnyGameSnapshot, CreateRoomPayload } from '../games/snapshotTypes';
import type { ActionKind, SeatReaction } from '../poker/types';

function getOrCreatePlayerId(): string {
  try {
    const key = 'royal_holdem_player_id';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const id = `p-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 10)}`;
  }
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
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<AnyGameSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<number, SeatReaction>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<string[]>([]);
  const lastRoomRef = useRef<{ roomId: string; playerName: string } | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const unmountedRef = useRef(false);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    } else {
      queueRef.current.push(serialized);
    }
  }, []);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setErrorMessage(null);
      if (lastRoomRef.current) {
        ws.send(
          JSON.stringify({
            type: 'join_room',
            roomId: lastRoomRef.current.roomId,
            playerId,
            playerName: lastRoomRef.current.playerName,
          })
        );
      }
      while (queueRef.current.length > 0) {
        const msg = queueRef.current.shift();
        if (msg) ws.send(msg);
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string);
        if (data.type === 'state') {
          const snap = data.snapshot as AnyGameSnapshot;
          setSnapshot(snap);
          lastRoomRef.current = {
            roomId: snap.roomId,
            playerName:
              snap.seats.find((s) => s?.playerId === playerId)?.name ||
              lastRoomRef.current?.playerName ||
              '플레이어',
          };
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
        } else if (data.type === 'error') {
          setErrorMessage(String(data.message || '오류가 발생했습니다.'));
          setTimeout(() => setErrorMessage(null), 4000);
        }
      } catch {
        // ignore invalid json
      }
    };

    ws.onclose = () => {
      setConnected(false);
      if (!unmountedRef.current) {
        reconnectTimerRef.current = setTimeout(connect, 1500);
      }
    };
  }, [playerId]);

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
      sendRaw({ type: 'create_room', gameType, playerId, playerName, settings, initialBots });
    },
    [playerId, sendRaw]
  );

  const quickPractice = useCallback(
    (gameType: GameType, playerName: string) => {
      saveNickname(playerName);
      sendRaw({ type: 'quick_practice', gameType, playerId, playerName });
    },
    [playerId, sendRaw]
  );

  const joinRoom = useCallback(
    (roomId: string, playerName: string) => {
      saveNickname(playerName);
      lastRoomRef.current = { roomId: roomId.toUpperCase().trim(), playerName };
      sendRaw({ type: 'join_room', roomId: roomId.toUpperCase().trim(), playerId, playerName });
    },
    [playerId, sendRaw]
  );

  const leaveRoom = useCallback(() => {
    lastRoomRef.current = null;
    sendRaw({ type: 'leave_room' });
    setSnapshot(null);
  }, [sendRaw]);

  const sendAction = useCallback(
    (action: ActionKind, amount?: number) => {
      sendRaw({ type: 'action', action, amount });
    },
    [sendRaw]
  );

  return {
    playerId,
    connected,
    snapshot,
    errorMessage,
    clearError: () => setErrorMessage(null),
    reactions,
    createRoom,
    quickPractice,
    joinRoom,
    leaveRoom,
    sendAction,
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
  };
}
