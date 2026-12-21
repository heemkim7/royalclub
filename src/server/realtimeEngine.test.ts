import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket, { WebSocketServer } from 'ws';
import { MAX_WS_PAYLOAD_BYTES, RealtimeEngine } from './realtimeEngine.ts';
import type { ConnectionHandle, RealtimeSocket } from './realtimeEngine.ts';

class MockSocket implements RealtimeSocket {
  readyState = 1;
  sent: Record<string, unknown>[] = [];
  closedWith: { code?: number; reason?: string } | null = null;
  terminated = false;
  pingCount = 0;

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closedWith = { code, reason };
  }

  ping(): void {
    this.pingCount++;
  }

  terminate(): void {
    this.terminated = true;
    this.readyState = 3;
  }

  latestOf<T = Record<string, unknown>>(type: string): T | undefined {
    for (let i = this.sent.length - 1; i >= 0; i--) {
      if (this.sent[i].type === type) return this.sent[i] as T;
    }
    return undefined;
  }

  allOf(type: string): Record<string, unknown>[] {
    return this.sent.filter((m) => m.type === type);
  }
}

function sendMsg(handle: ConnectionHandle, payload: Record<string, unknown>) {
  handle.onMessage(JSON.stringify(payload));
}

function connectClient(engine: RealtimeEngine) {
  const ws = new MockSocket();
  const handle = engine.acceptSocket(ws);
  return { ws, handle };
}

test('Blocks playerId spoofing on join_room and restores seat only with matching seatToken', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const host = connectClient(engine);
    sendMsg(host.handle, {
      type: 'create_room',
      gameType: 'holdem',
      playerId: 'attacker-forged-id',
      playerName: '호스트',
      settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
    });

    const hostSession = host.ws.latestOf<{ roomId: string; playerId: string; seatToken: string }>('session');
    assert.ok(hostSession);
    assert.notEqual(hostSession.playerId, 'attacker-forged-id');
    assert.ok(hostSession.seatToken.length >= 24);

    // Join second real player
    const bob = connectClient(engine);
    sendMsg(bob.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '밥',
    });
    const bobSession = bob.ws.latestOf<{ roomId: string; playerId: string; seatToken: string }>('session');
    assert.ok(bobSession);

    // Start hand so holeCards are dealt privately
    sendMsg(host.handle, { type: 'start_game', clientSeq: 1 });
    const bobSnap = bob.ws.latestOf<{ snapshot: { seats: ({ playerId: string; holeCards: unknown } | null)[] } }>('state');
    assert.ok(bobSnap);
    const bobOwnCards = bobSnap.snapshot.seats.find((s) => s?.playerId === bobSession.playerId)?.holeCards;
    assert.ok(Array.isArray(bobOwnCards) && bobOwnCards.length === 2);

    // Attacker passes Bob's public playerId WITHOUT Bob's secret seatToken
    const attacker = connectClient(engine);
    sendMsg(attacker.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerId: bobSession.playerId,
      playerName: '사칭범',
    });

    const attackerSession = attacker.ws.latestOf<{ playerId: string; seatToken: string }>('session');
    assert.ok(attackerSession);
    assert.notEqual(attackerSession.playerId, bobSession.playerId);

    // Attacker must NOT see Bob's hole cards
    const attackerSnap = attacker.ws.latestOf<{
      snapshot: { youPlayerId: string; seats: ({ playerId: string; holeCards: unknown } | null)[] };
    }>('state');
    assert.ok(attackerSnap);
    assert.equal(attackerSnap.snapshot.youPlayerId, attackerSession.playerId);
    const bobsViewToAttacker = attackerSnap.snapshot.seats.find((s) => s?.playerId === bobSession.playerId);
    assert.equal(bobsViewToAttacker?.holeCards, null);

    // Now Bob reconnects on a new socket WITH valid seatToken
    const bobReconnect = connectClient(engine);
    sendMsg(bobReconnect.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '밥',
      seatToken: bobSession.seatToken,
    });

    const restoredSession = bobReconnect.ws.latestOf<{ playerId: string; seatToken: string }>('session');
    assert.equal(restoredSession?.playerId, bobSession.playerId);

    // Old socket close event fired AFTER new socket replaced it must NOT drop the new socket or mark disconnected
    bob.handle.onClose();
    const bobAfterOldClose = bobReconnect.ws.latestOf<{
      snapshot: { seats: ({ playerId: string; connected: boolean; holeCards: unknown } | null)[] };
    }>('state');
    const bobSeat = bobAfterOldClose?.snapshot.seats.find((s) => s?.playerId === bobSession.playerId);
    assert.equal(bobSeat?.connected, true);
    assert.ok(Array.isArray(bobSeat?.holeCards) && (bobSeat!.holeCards as unknown[]).length === 2);

    // Verify new socket still receives broadcasts
    const countBefore = bobReconnect.ws.allOf('state').length;
    sendMsg(host.handle, { type: 'chat', text: '생존 확인', clientSeq: 2 });
    const countAfter = bobReconnect.ws.allOf('state').length;
    assert.equal(countAfter, countBefore + 1);
  } finally {
    engine.dispose();
  }
});

test('Host-only next_hand guard, paused action blocking across games, and host restore on reconnect', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const host = connectClient(engine);
    sendMsg(host.handle, {
      type: 'create_room',
      gameType: 'holdem',
      playerName: '방장',
      settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
    });
    const hostSession = host.ws.latestOf<{ roomId: string; playerId: string; seatToken: string }>('session')!;

    const guest = connectClient(engine);
    sendMsg(guest.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '게스트',
    });
    const guestSession = guest.ws.latestOf<{ playerId: string }>('session')!;

    // Non-host tries next_hand -> rejected
    sendMsg(guest.handle, { type: 'next_hand', clientSeq: 1 });
    const err = guest.ws.latestOf<{ message: string }>('error');
    assert.ok(err?.message.includes('방장'));
    const snapAfterBlockedNext = guest.ws.latestOf<{ snapshot: { handNumber: number } }>('state')!;
    assert.equal(snapAfterBlockedNext.snapshot.handNumber, 0);

    // Host starts game
    sendMsg(host.handle, { type: 'start_game', clientSeq: 1 });
    const startedSnap = host.ws.latestOf<{ snapshot: { handNumber: number; street: string } }>('state')!;
    assert.equal(startedSnap.snapshot.handNumber, 1);
    assert.equal(startedSnap.snapshot.street, 'PREFLOP');

    // Host pauses game -> turn player action MUST be rejected
    sendMsg(host.handle, { type: 'toggle_pause', clientSeq: 2 });
    const pausedSnap = host.ws.latestOf<{ snapshot: { paused: boolean; seats: ({ playerId: string; isTurn: boolean } | null)[] } }>('state')!;
    assert.equal(pausedSnap.snapshot.paused, true);

    const turnSeat = pausedSnap.snapshot.seats.find((s) => s?.isTurn);
    const turnActor = turnSeat?.playerId === hostSession.playerId ? host : guest;
    sendMsg(turnActor.handle, { type: 'action', action: 'FOLD', clientSeq: 99 });
    const pauseErr = turnActor.ws.latestOf<{ message: string }>('error');
    assert.ok(pauseErr?.message.includes('일시정지'));
    const stillPreflop = host.ws.latestOf<{ snapshot: { street: string } }>('state')!;
    assert.equal(stillPreflop.snapshot.street, 'PREFLOP');

    // Unpause for host migration test
    sendMsg(host.handle, { type: 'toggle_pause', clientSeq: 3 });

    // Host disconnects -> host temporarily migrates to guest
    host.handle.onClose();
    const migratedSnap = guest.ws.latestOf<{ snapshot: { hostId: string } }>('state')!;
    assert.equal(migratedSnap.snapshot.hostId, guestSession.playerId);

    // Original host reconnects with seatToken -> hostId restores to original host
    const hostRejoined = connectClient(engine);
    sendMsg(hostRejoined.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '방장',
      seatToken: hostSession.seatToken,
    });
    const restoredSnap = hostRejoined.ws.latestOf<{ snapshot: { hostId: string } }>('state')!;
    assert.equal(restoredSnap.snapshot.hostId, hostSession.playerId);
  } finally {
    engine.dispose();
  }
});

test('stand_up then sit_down preserves non-zero chips and only rebuys when chips reach 0', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const host = connectClient(engine);
    sendMsg(host.handle, {
      type: 'create_room',
      gameType: 'holdem',
      playerName: '호스트',
      settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
    });
    const { roomId, playerId: hostId } = host.ws.latestOf<{ roomId: string; playerId: string }>('session')!;

    const guest = connectClient(engine);
    sendMsg(guest.handle, { type: 'join_room', roomId, playerName: '게스트' });
    const { playerId: guestId } = guest.ws.latestOf<{ playerId: string }>('session')!;

    // Start hand, host puts money in pot or folds; host (SB in HU) posts 50 -> fold -> guest wins 50, host has 9950!
    sendMsg(host.handle, { type: 'start_game', clientSeq: 1 });
    sendMsg(host.handle, { type: 'action', action: 'FOLD', clientSeq: 2 });

    const showdownSnap = host.ws.latestOf<{ snapshot: { seats: ({ playerId: string; chips: number } | null)[] } }>('state')!;
    const hostChipsAfterFold = showdownSnap.snapshot.seats.find((s) => s?.playerId === hostId)?.chips;
    const guestChipsAfterFold = showdownSnap.snapshot.seats.find((s) => s?.playerId === guestId)?.chips;
    assert.equal(hostChipsAfterFold, 9950);
    assert.equal(guestChipsAfterFold, 10050);

    // Host stands up and sits back down at seat 0 -> must keep 9950, NOT reset to 10000
    sendMsg(host.handle, { type: 'stand_up', clientSeq: 3 });
    sendMsg(host.handle, { type: 'sit_down', seatIndex: 0, clientSeq: 4 });
    const resatSnap = host.ws.latestOf<{ snapshot: { seats: ({ playerId: string; chips: number } | null)[] } }>('state')!;
    const hostChipsResat = resatSnap.snapshot.seats.find((s) => s?.playerId === hostId)?.chips;
    assert.equal(hostChipsResat, 9950);

    // Now test 0-chip rebuy on stand_up -> sit_down: play all-in hands until one seat hits 0 chips
    let brokeSeat: { seatIndex: number; playerId: string; isTurn: boolean; chips: number } | undefined;
    for (let handAttempt = 0; handAttempt < 10 && !brokeSeat; handAttempt++) {
      sendMsg(host.handle, { type: 'next_hand', clientSeq: 5 + handAttempt * 10 });
      const snap = host.ws.latestOf<{
        snapshot: { street: string; seats: ({ seatIndex: number; playerId: string; isTurn: boolean; chips: number } | null)[] };
      }>('state')!;
      const firstTurn = snap.snapshot.seats.find((s) => s?.isTurn);
      if (firstTurn) {
        const firstClient = firstTurn.playerId === hostId ? host : guest;
        const secondClient = firstTurn.playerId === hostId ? guest : host;
        sendMsg(firstClient.handle, { type: 'action', action: 'ALL_IN', clientSeq: 6 + handAttempt * 10 });
        sendMsg(secondClient.handle, { type: 'action', action: 'CALL', clientSeq: 7 + handAttempt * 10 });
      }
      const afterSnap = host.ws.latestOf<{
        snapshot: { street: string; seats: ({ seatIndex: number; playerId: string; isTurn: boolean; chips: number } | null)[] };
      }>('state')!;
      brokeSeat = afterSnap.snapshot.seats.find((s) => s && s.chips === 0) ?? undefined;
    }

    assert.ok(brokeSeat, 'Expected one player to reach 0 chips for rebuy test');
    const brokeClient = brokeSeat.playerId === hostId ? host : guest;
    sendMsg(brokeClient.handle, { type: 'stand_up', clientSeq: 200 });
    sendMsg(brokeClient.handle, { type: 'sit_down', seatIndex: brokeSeat.seatIndex, clientSeq: 201 });
    const rebuySnap = brokeClient.ws.latestOf<{
      snapshot: { seats: ({ playerId: string; chips: number } | null)[] };
    }>('state')!;
    const satChips = rebuySnap.snapshot.seats.find((s) => s?.playerId === brokeSeat!.playerId)?.chips;
    assert.equal(satChips, 10000);
  } finally {
    engine.dispose();
  }
});

test('Enforces 16KB payload limit, per-connection rate limit, clientSeq deduplication, and ping/pong dead cleanup', () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    maxMessagesPerSec: 5,
  });
  try {
    const client = connectClient(engine);
    sendMsg(client.handle, {
      type: 'create_room',
      gameType: 'holdem',
      playerName: '테스터',
      settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100 },
      clientSeq: 1,
      clientInstanceId: 'tab-A',
    });
    const session = client.ws.latestOf<{ roomId: string }>('session')!;
    assert.ok(session.roomId);

    // 1. Oversized message (> 16KB) rejected
    const hugeText = 'x'.repeat(MAX_WS_PAYLOAD_BYTES + 200);
    sendMsg(client.handle, { type: 'chat', text: hugeText, clientSeq: 2, clientInstanceId: 'tab-A' });
    assert.ok(client.ws.latestOf<{ message: string }>('error')?.message.includes('16KB'));

    // 2. Duplicate clientSeq ignored (wait slightly or keep under rate limit? Wait: we already sent 2 messages, 3 left in 1s)
    const chatCountBefore = client.ws.latestOf<{ snapshot: { chatMessages: unknown[] } }>('state')!.snapshot.chatMessages.length;
    sendMsg(client.handle, { type: 'chat', text: '정상1', clientSeq: 3, clientInstanceId: 'tab-A' });
    sendMsg(client.handle, { type: 'chat', text: '중복무시', clientSeq: 3, clientInstanceId: 'tab-A' });
    const chatCountAfter = client.ws.latestOf<{ snapshot: { chatMessages: unknown[] } }>('state')!.snapshot.chatMessages.length;
    assert.equal(chatCountAfter, chatCountBefore + 1);

    // 3. Rate limit triggered after exceeding 5 msgs/sec
    for (let i = 4; i <= 12; i++) {
      sendMsg(client.handle, { type: 'chat', text: `flood-${i}`, clientSeq: i, clientInstanceId: 'tab-A' });
    }
    assert.ok(client.ws.latestOf<{ message: string }>('error')?.message.includes('너무 빠릅니다'));

    // 4. Ping/pong heartbeat cleanup kills unresponsive socket
    engine.runHeartbeatSweep(); // marks isAlive = false & sends ping
    assert.equal(client.ws.pingCount, 1);
    assert.equal(client.ws.terminated, false);
    engine.runHeartbeatSweep(); // still no pong -> terminated!
    assert.equal(client.ws.terminated, true);
  } finally {
    engine.dispose();
  }
});

test('Auto-acts after disconnect timeout when turnTimeoutSec is 0 (Holdem, Seven Poker CHOICE, Seotda PICK_2)', async () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 60,
  });

  try {
    // 1. Holdem turnTimeoutSec=0 disconnected turn player auto-checks/folds
    {
      const p1 = connectClient(engine);
      sendMsg(p1.handle, {
        type: 'create_room',
        gameType: 'holdem',
        playerName: 'P1',
        settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
      });
      const { roomId } = p1.ws.latestOf<{ roomId: string }>('session')!;
      const p2 = connectClient(engine);
      sendMsg(p2.handle, { type: 'join_room', roomId, playerName: 'P2' });
      sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });

      const snap = p1.ws.latestOf<{
        snapshot: { seats: ({ playerId: string; isTurn: boolean } | null)[] };
      }>('state')!;
      const turnSeat = snap.snapshot.seats.find((s) => s?.isTurn)!;
      const turnConn = turnSeat.playerId === p1.ws.latestOf<{ playerId: string }>('session')!.playerId ? p1 : p2;
      const survivorConn = turnConn === p1 ? p2 : p1;

      turnConn.handle.onClose();
      await new Promise((r) => setTimeout(r, 120));

      const afterSnap = survivorConn.ws.latestOf<{ snapshot: { street: string; wonByFold: boolean } }>('state')!;
      assert.equal(afterSnap.snapshot.street, 'SHOWDOWN');
      assert.equal(afterSnap.snapshot.wonByFold, true);
    }

    // 2. Seven Poker CHOICE with turnTimeoutSec=0 and disconnected human auto-picks choice
    {
      const p1 = connectClient(engine);
      sendMsg(p1.handle, {
        type: 'create_room',
        gameType: 'seven_poker',
        playerName: 'S1',
        settings: { startingChips: 10000, ante: 100, turnTimeoutSec: 0, maxSeats: 2 },
      });
      const { roomId } = p1.ws.latestOf<{ roomId: string }>('session')!;
      const p2 = connectClient(engine);
      sendMsg(p2.handle, { type: 'join_room', roomId, playerName: 'S2' });
      sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });

      let snap = p1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
      assert.equal(snap.snapshot.phase, 'CHOICE');

      // P1 submits choice; P2 disconnects during CHOICE
      sendMsg(p1.handle, { type: 'seven_choice', discardIndex: 0, openIndex: 1, clientSeq: 2 });
      p2.handle.onClose();
      await new Promise((r) => setTimeout(r, 120));

      snap = p1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
      assert.notEqual(snap.snapshot.phase, 'CHOICE');
    }

    // 3. Seotda 3-card PICK_2 with turnTimeoutSec=0 and disconnected human auto-picks best pair
    {
      const p1 = connectClient(engine);
      sendMsg(p1.handle, {
        type: 'create_room',
        gameType: 'seotda_3',
        playerName: 'D1',
        settings: { startingChips: 10000, ante: 100, turnTimeoutSec: 0, maxSeats: 2 },
      });
      const { roomId } = p1.ws.latestOf<{ roomId: string }>('session')!;
      const p2 = connectClient(engine);
      sendMsg(p2.handle, { type: 'join_room', roomId, playerName: 'D2' });
      sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });

      // Both players check/call through BET_1 and BET_2 to reach PICK_2
      for (let step = 0; step < 6; step++) {
        const cur = p1.ws.latestOf<{
          snapshot: { phase: string; seats: ({ playerId: string; isTurn: boolean } | null)[] };
        }>('state')!;
        if (cur.snapshot.phase === 'PICK_2' || cur.snapshot.phase === 'SHOWDOWN') break;
        const ts = cur.snapshot.seats.find((s) => s?.isTurn);
        if (!ts) break;
        const actor = ts.playerId === p1.ws.latestOf<{ playerId: string }>('session')!.playerId ? p1 : p2;
        sendMsg(actor.handle, { type: 'action', action: 'CHECK', clientSeq: 10 + step });
      }

      const pickSnap = p1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
      assert.equal(pickSnap.snapshot.phase, 'PICK_2');

      sendMsg(p1.handle, { type: 'seotda_pick2', indices: [0, 1], clientSeq: 30 });
      p2.handle.onClose();
      await new Promise((r) => setTimeout(r, 120));

      const resolvedSnap = p1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
      assert.notEqual(resolvedSnap.snapshot.phase, 'PICK_2');
    }
  } finally {
    engine.dispose();
  }
});

test('RealtimeEngine validates seven_choice integers, wires Go-Stop/Liar rules, and recovers on Liar’s Dice timeout with orphaned bid', async () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 60,
  });

  try {
    // 1. Seven Poker seven_choice rejects NaN / missing / non-integer over WebSocket
    {
      const s1 = connectClient(engine);
      sendMsg(s1.handle, {
        type: 'create_room',
        gameType: 'seven_poker',
        playerName: 'S1',
        settings: { startingChips: 10000, ante: 100, turnTimeoutSec: 0, maxSeats: 2 },
        initialBots: 1,
      });
      sendMsg(s1.handle, { type: 'start_game', clientSeq: 1 });
      sendMsg(s1.handle, { type: 'seven_choice', discardIndex: 'bad', openIndex: 1, clientSeq: 2 });
      const errMsg = s1.ws.latestOf<{ message: string }>('error');
      assert.ok(errMsg?.message.includes('정수'));
      const stillChoice = s1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
      assert.equal(stillChoice.snapshot.phase, 'CHOICE');
    }

    // 2. Go-Stop optional rules propagate from create_room into snapshot
    {
      const g1 = connectClient(engine);
      sendMsg(g1.handle, {
        type: 'create_room',
        gameType: 'gostop',
        playerName: 'G1',
        settings: {
          maxSeats: 2,
          pointValue: 100,
          startingChips: 20000,
          gostopEnableBomb: true,
          gostopEnableChongtong: true,
          gostopEnableGobak: true,
          gostopEnableNagariCarryover: true,
        },
      });
      const gSnap = g1.ws.latestOf<{
        snapshot: {
          rules: { enableBomb: boolean; enableChongtong: boolean; enableGobak: boolean; enableNagariCarryover: boolean };
        };
      }>('state')!;
      assert.deepEqual(gSnap.snapshot.rules, {
        enableBomb: true,
        enableChongtong: true,
        enableGobak: true,
        enableNagariCarryover: true,
      });
    }

    // 3. Liar’s Dice optional rules + liars_spot_on + timeout fallback when orphaned bid occurs
    {
      const l1 = connectClient(engine);
      sendMsg(l1.handle, {
        type: 'create_room',
        gameType: 'liars_dice',
        playerName: 'L1',
        settings: {
          startingChips: 10000,
          ante: 100,
          turnTimeoutSec: 0,
          maxSeats: 3,
          liarsAllowSpotOn: true,
          liarsHalfRuleForOnes: true,
        },
      });
      const { roomId } = l1.ws.latestOf<{ roomId: string }>('session')!;
      const l2 = connectClient(engine);
      sendMsg(l2.handle, { type: 'join_room', roomId, playerName: 'L2' });
      const l3 = connectClient(engine);
      sendMsg(l3.handle, { type: 'join_room', roomId, playerName: 'L3' });

      sendMsg(l1.handle, { type: 'start_game', clientSeq: 1 });
      const startSnap = l1.ws.latestOf<{
        snapshot: {
          currentTurnIndex: number;
          rules: { allowSpotOn: boolean; halfRuleForOnes: boolean };
        };
      }>('state')!;
      assert.deepEqual(startSnap.snapshot.rules, { allowSpotOn: true, halfRuleForOnes: true });

      // L1 places a bid (turn -> L2)
      sendMsg(l1.handle, { type: 'liars_bid', quantity: 4, face: 3, clientSeq: 2 });
      // Verify halfRuleForOnes works over WS: L2 bids ★1 x 2
      sendMsg(l2.handle, { type: 'liars_bid', quantity: 2, face: 1, clientSeq: 3 });

      // Now it's L3's turn, L2 leaves room (making currentBid bidder seat empty!), AND L3 disconnects so timeout fires!
      sendMsg(l2.handle, { type: 'leave_room', clientSeq: 4 });
      l3.handle.onClose();
      await new Promise((r) => setTimeout(r, 140));

      const recovered = l1.ws.latestOf<{
        snapshot: { phase: string; currentTurnIndex: number; currentBid: { seatIndex: number } | null };
      }>('state')!;
      assert.equal(recovered.snapshot.phase, 'BIDDING');
      assert.equal(recovered.snapshot.currentTurnIndex, 0, 'Timeout fallback must void orphaned bid, open fresh bid, and advance turn to L1');
      assert.equal(recovered.snapshot.currentBid?.seatIndex, 2);

      // L1 can call Spot-On over WS cleanly
      sendMsg(l1.handle, { type: 'liars_spot_on', clientSeq: 5 });
      const afterSpot = l1.ws.latestOf<{
        snapshot: { phase: string; lastReveal: { callType: string } | null };
      }>('state')!;
      assert.equal(afterSpot.snapshot.lastReveal?.callType, 'spot_on');
    }
  } finally {
    engine.dispose();
  }
});

test('WebSocketServer survives 20KB (>16KB) message cleanly without crashing server or killing existing rooms', async () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  const server = http.createServer();
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_WS_PAYLOAD_BYTES });
  engine.attachToWebSocketServer(wss);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const wsUrl = `ws://127.0.0.1:${address.port}/ws`;

  const openWs = () =>
    new Promise<WebSocket>((resolve, reject) => {
      const sock = new WebSocket(wsUrl);
      sock.once('open', () => resolve(sock));
      sock.once('error', reject);
    });

  const nextMsg = (sock: WebSocket, predicate: (msg: Record<string, unknown>) => boolean, timeoutMs = 2000) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        sock.off('message', onMsg);
        reject(new Error('Timed out waiting for WebSocket message'));
      }, timeoutMs);
      const onMsg = (raw: WebSocket.RawData) => {
        const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (predicate(parsed)) {
          clearTimeout(timer);
          sock.off('message', onMsg);
          resolve(parsed);
        }
      };
      sock.on('message', onMsg);
    });

  const clientA = await openWs();
  const clientB = await openWs();

  try {
    const aSessionPromise = nextMsg(clientA, (m) => m.type === 'session');
    clientA.send(
      JSON.stringify({
        type: 'create_room',
        gameType: 'holdem',
        playerName: '생존방장',
        settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
        initialBots: 1,
        clientSeq: 1,
      })
    );
    const aSession = (await aSessionPromise) as { roomId: string };
    assert.ok(aSession.roomId);

    // Connect offending client B and wait for close event after sending 20KB payload (>16KB)
    const bClosed = new Promise<number>((resolve) => {
      clientB.once('close', (code) => resolve(code));
      clientB.once('error', () => {
        // Ignore client-side ECONNRESET / close errors during oversize test
      });
    });
    const oversizePayload = JSON.stringify({
      type: 'chat',
      text: 'x'.repeat(20 * 1024),
      clientSeq: 1,
    });
    assert.ok(Buffer.byteLength(oversizePayload, 'utf8') > MAX_WS_PAYLOAD_BYTES);
    clientB.send(oversizePayload);

    const closeCode = await bClosed;
    assert.ok(closeCode >= 1000, 'Offending socket should be closed cleanly');

    // Verify server and Client A's existing room remain alive and responsive
    const chatStatePromise = nextMsg(
      clientA,
      (m) =>
        m.type === 'state' &&
        Array.isArray((m.snapshot as { chatMessages?: { text?: string }[] }).chatMessages) &&
        (m.snapshot as { chatMessages: { text: string }[] }).chatMessages.some((c) => c.text === '서버 정상 작동')
    );
    clientA.send(JSON.stringify({ type: 'chat', text: '서버 정상 작동', clientSeq: 2 }));
    const chatState = await chatStatePromise;
    assert.equal((chatState.snapshot as { roomId: string }).roomId, aSession.roomId);
  } finally {
    clientA.terminate();
    clientB.terminate();
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    engine.dispose();
  }
});

test('Liar Game hides other players votes during VOTING and reveals them once voting ends', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const p1 = connectClient(engine);
    sendMsg(p1.handle, {
      type: 'create_room',
      gameType: 'liar_game',
      playerName: 'L1',
      settings: { startingChips: 10000, ante: 200, maxSeats: 3, turnTimeoutSec: 0 },
    });
    const { roomId, playerId: id1 } = p1.ws.latestOf<{ roomId: string; playerId: string }>('session')!;
    const p2 = connectClient(engine);
    sendMsg(p2.handle, { type: 'join_room', roomId, playerName: 'L2' });
    const { playerId: id2 } = p2.ws.latestOf<{ playerId: string }>('session')!;
    const p3 = connectClient(engine);
    sendMsg(p3.handle, { type: 'join_room', roomId, playerName: 'L3' });
    const { playerId: id3 } = p3.ws.latestOf<{ playerId: string }>('session')!;

    sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });
    sendMsg(p1.handle, { type: 'liar_word_checked', clientSeq: 2 });
    sendMsg(p2.handle, { type: 'liar_word_checked', clientSeq: 1 });
    sendMsg(p3.handle, { type: 'liar_word_checked', clientSeq: 1 });

    for (let step = 0; step < 3; step++) {
      const snap = p1.ws.latestOf<{ snapshot: { phase: string; currentTurnIndex: number } }>('state')!;
      if (snap.snapshot.phase !== 'HINTING') break;
      const actor = [p1, p2, p3][snap.snapshot.currentTurnIndex];
      sendMsg(actor.handle, { type: 'liar_hint', hint: `힌트-${step}`, clientSeq: 10 + step });
    }

    const votingSnap = p1.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
    assert.equal(votingSnap.snapshot.phase, 'VOTING');

    // P1 votes for seat 1 (L2)
    sendMsg(p1.handle, { type: 'liar_vote', targetSeatIndex: 1, clientSeq: 20 });

    // During VOTING, P1 sees its own vote; P2 must NOT see P1's vote or votesReceived counts
    const p1MidSnap = p1.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; votedTargetIndex: number | null; votesReceived: number } | null)[] };
    }>('state')!;
    const p2MidSnap = p2.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; votedTargetIndex: number | null; votesReceived: number } | null)[] };
    }>('state')!;
    assert.equal(p1MidSnap.snapshot.phase, 'VOTING');
    assert.equal(p1MidSnap.snapshot.seats.find((s) => s?.playerId === id1)?.votedTargetIndex, 1);
    assert.equal(p2MidSnap.snapshot.seats.find((s) => s?.playerId === id1)?.votedTargetIndex, null);
    assert.equal(p2MidSnap.snapshot.seats.find((s) => s?.playerId === id2)?.votesReceived, 0);

    // Remaining players cast votes -> voting resolves -> votes revealed!
    sendMsg(p2.handle, { type: 'liar_vote', targetSeatIndex: 0, clientSeq: 20 });
    sendMsg(p3.handle, { type: 'liar_vote', targetSeatIndex: 1, clientSeq: 20 });

    const endSnap = p2.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; votedTargetIndex: number | null; votesReceived: number } | null)[] };
    }>('state')!;
    assert.notEqual(endSnap.snapshot.phase, 'VOTING');
    assert.equal(endSnap.snapshot.seats.find((s) => s?.playerId === id1)?.votedTargetIndex, 1);
    assert.equal(endSnap.snapshot.seats.find((s) => s?.playerId === id3)?.votedTargetIndex, 1);
    assert.equal(endSnap.snapshot.seats.find((s) => s?.playerId === id2)?.votesReceived, 2);
  } finally {
    engine.dispose();
  }
});

test('Skull King hides hands & secret bids until PLAYING, blocks actions when paused, and auto-acts on disconnect', async () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 60,
  });

  try {
    const p1 = connectClient(engine);
    sendMsg(p1.handle, {
      type: 'create_room',
      gameType: 'skull_king',
      playerName: '선장1',
      settings: {
        startingChips: 10000,
        ante: 100,
        maxSeats: 2,
        turnTimeoutSec: 0,
        skullKingShortMode: true,
      },
    });
    const { roomId, playerId: id1 } = p1.ws.latestOf<{ roomId: string; playerId: string }>('session')!;
    const p2 = connectClient(engine);
    sendMsg(p2.handle, { type: 'join_room', roomId, playerName: '선원2' });
    const { playerId: id2 } = p2.ws.latestOf<{ playerId: string }>('session')!;

    sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });

    // 1. In BIDDING, each player sees ONLY own hand and own bid; opponent hand is null and bid is hidden until PLAYING
    const bidStartP1 = p1.ws.latestOf<{
      snapshot: {
        phase: string;
        maxRounds: number;
        seats: ({
          playerId: string;
          hand: unknown[] | null;
          handCount: number;
          bidSubmitted: boolean;
          bid: number | null;
        } | null)[];
      };
    }>('state')!;
    assert.equal(bidStartP1.snapshot.phase, 'BIDDING');
    assert.equal(bidStartP1.snapshot.maxRounds, 5);
    assert.equal(bidStartP1.snapshot.seats.find((s) => s?.playerId === id1)?.hand?.length, 1);
    assert.equal(bidStartP1.snapshot.seats.find((s) => s?.playerId === id2)?.hand, null);
    assert.equal(bidStartP1.snapshot.seats.find((s) => s?.playerId === id2)?.handCount, 1);

    // P1 submits bid = 1
    sendMsg(p1.handle, { type: 'skull_king_bid', bid: 1, clientSeq: 2 });

    const p2Mid = p2.ws.latestOf<{
      snapshot: {
        phase: string;
        seats: ({ playerId: string; bidSubmitted: boolean; bid: number | null } | null)[];
      };
    }>('state')!;
    assert.equal(p2Mid.snapshot.phase, 'BIDDING');
    // P2 sees bidSubmitted=true for P1, but P1's bid value stays hidden (null)!
    assert.equal(p2Mid.snapshot.seats.find((s) => s?.playerId === id1)?.bidSubmitted, true);
    assert.equal(p2Mid.snapshot.seats.find((s) => s?.playerId === id1)?.bid, null);

    // P1 pauses room -> P2 bid rejected while paused
    sendMsg(p1.handle, { type: 'toggle_pause', clientSeq: 3 });
    sendMsg(p2.handle, { type: 'skull_king_bid', bid: 0, clientSeq: 1 });
    assert.ok(p2.ws.latestOf<{ message: string }>('error')?.message.includes('일시정지'));

    // Unpause -> P2 disconnects while BIDDING (turnTimeoutSec=0) -> auto-bid completes and reveals both bids in PLAYING!
    sendMsg(p1.handle, { type: 'toggle_pause', clientSeq: 4 });
    p2.handle.onClose();
    await new Promise((r) => setTimeout(r, 120));

    const playSnap = p1.ws.latestOf<{
      snapshot: {
        phase: string;
        currentTurnIndex: number;
        playableCardIds: string[];
        seats: ({ playerId: string; bid: number | null } | null)[];
      };
    }>('state')!;
    assert.equal(playSnap.snapshot.phase, 'PLAYING');
    assert.equal(playSnap.snapshot.seats.find((s) => s?.playerId === id1)?.bid, 1);
    assert.equal(typeof playSnap.snapshot.seats.find((s) => s?.playerId === id2)?.bid, 'number');
  } finally {
    engine.dispose();
  }
});

test('CatchMind RealtimeEngine: word privacy, chat-guess non-leak, <16KB draw sync, reconnect stroke recovery, pause, and drawer disconnect', async () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 70,
  });

  try {
    const drawer = connectClient(engine);
    sendMsg(drawer.handle, {
      type: 'create_room',
      gameType: 'catchMind',
      playerName: 'Drawer',
      settings: { startingChips: 10000, ante: 100, catchMindDrawTimeSec: 60, catchMindLapCount: 1, maxSeats: 4 },
    });
    const { roomId, playerId: drawerId } = drawer.ws.latestOf<{ roomId: string; playerId: string }>('session')!;
    const guesser = connectClient(engine);
    sendMsg(guesser.handle, { type: 'join_room', roomId, playerName: 'Guesser' });
    const guesserSession = guesser.ws.latestOf<{ playerId: string; seatToken: string }>('session')!;
    const spectator = connectClient(engine);
    sendMsg(spectator.handle, { type: 'join_room', roomId, playerName: 'Spec' });
    sendMsg(spectator.handle, { type: 'stand_up', clientSeq: 1 });

    sendMsg(drawer.handle, { type: 'start_game', clientSeq: 1 });

    // WORD_SELECT: only drawer gets wordChoices
    const selDrawer = drawer.ws.latestOf<{ snapshot: { phase: string; wordChoices: { word: string }[] | null } }>('state')!;
    const selGuesser = guesser.ws.latestOf<{ snapshot: { phase: string; wordChoices: unknown[] | null } }>('state')!;
    assert.equal(selDrawer.snapshot.phase, 'WORD_SELECT');
    assert.equal(selDrawer.snapshot.wordChoices?.length, 3);
    assert.equal(selGuesser.snapshot.wordChoices, null);
    const chosenWord = selDrawer.snapshot.wordChoices![0].word;

    sendMsg(drawer.handle, { type: 'catch_mind_select_word', choiceIndex: 0, clientSeq: 2 });

    // DRAWING privacy: drawer sees currentWord; guesser & spectator see null
    const dSnap = drawer.ws.latestOf<{ snapshot: { phase: string; currentWord: string | null } }>('state')!;
    const gSnap = guesser.ws.latestOf<{ snapshot: { phase: string; currentWord: string | null; wordLength: number } }>('state')!;
    const sSnap = spectator.ws.latestOf<{ snapshot: { phase: string; currentWord: string | null } }>('state')!;
    assert.equal(dSnap.snapshot.phase, 'DRAWING');
    assert.equal(dSnap.snapshot.currentWord, chosenWord);
    assert.equal(gSnap.snapshot.currentWord, null);
    assert.equal(sSnap.snapshot.currentWord, null);
    assert.equal(gSnap.snapshot.wordLength, Array.from(chosenWord).length);

    // Continuous batched drawing stays strictly < 16KB per message
    const startPayload = JSON.stringify({
      type: 'catch_mind_draw',
      op: { op: 'start', strokeId: 'live-1', color: '#3B82F6', width: 6, points: [100, 100, 140, 150] },
    });
    assert.ok(Buffer.byteLength(startPayload, 'utf8') < MAX_WS_PAYLOAD_BYTES);
    drawer.handle.onMessage(startPayload);
    for (let b = 0; b < 5; b++) {
      const pts: number[] = [];
      for (let k = 0; k < 40; k++) {
        pts.push(Math.min(999, 140 + b * 40 + k), Math.min(999, 150 + k * 2));
      }
      const batchPayload = JSON.stringify({
        type: 'catch_mind_draw',
        op: { op: 'append', strokeId: 'live-1', points: pts },
      });
      assert.ok(Buffer.byteLength(batchPayload, 'utf8') < MAX_WS_PAYLOAD_BYTES, 'Draw batch exceeded 16KB limit');
      drawer.handle.onMessage(batchPayload);
    }

    // Reconnecting guesser receives full stroke history on snapshot!
    const reconnected = connectClient(engine);
    sendMsg(reconnected.handle, {
      type: 'join_room',
      roomId,
      playerName: 'Guesser',
      seatToken: guesserSession.seatToken,
    });
    const recSnap = reconnected.ws.latestOf<{ snapshot: { strokes: { id: string; points: number[] }[]; currentWord: string | null } }>('state')!;
    assert.equal(recSnap.snapshot.currentWord, null);
    assert.equal(recSnap.snapshot.strokes.length, 1);
    assert.equal(recSnap.snapshot.strokes[0].id, 'live-1');
    assert.equal(recSnap.snapshot.strokes[0].points.length, 4 + 5 * 80);

    // Pause blocks drawing and chat guessing
    sendMsg(drawer.handle, { type: 'toggle_pause', clientSeq: 3 });
    sendMsg(drawer.handle, { type: 'catch_mind_draw', op: { op: 'clear' }, clientSeq: 4 });
    assert.ok(drawer.ws.latestOf<{ message: string }>('error')?.message.includes('일시정지'));
    sendMsg(reconnected.handle, { type: 'chat', text: chosenWord, clientSeq: 5 });
    assert.ok(reconnected.ws.latestOf<{ message: string }>('error')?.message.includes('일시정지'));

    // Unpause -> submitting exact word via chat scores points WITHOUT leaking secret word in chatMessages
    sendMsg(drawer.handle, { type: 'toggle_pause', clientSeq: 6 });
    sendMsg(reconnected.handle, { type: 'chat', text: ` ${chosenWord} `, clientSeq: 7 });
    const afterGuess = reconnected.ws.latestOf<{
      snapshot: {
        phase: string;
        chatMessages: { text: string; isSystem?: boolean }[];
        seats: ({ playerId: string; totalScore: number } | null)[];
      };
    }>('state')!;
    assert.equal(afterGuess.snapshot.phase, 'ROUND_END');
    assert.equal(afterGuess.snapshot.seats.find((s) => s?.playerId === guesserSession.playerId)?.totalScore, 3);
    assert.equal(afterGuess.snapshot.seats.find((s) => s?.playerId === drawerId)?.totalScore, 2);
    assert.ok(!afterGuess.snapshot.chatMessages.some((m) => m.text.trim() === chosenWord));

    // Drawer disconnect test in a fresh room advances round to ROUND_END after timeout
    const d2 = connectClient(engine);
    sendMsg(d2.handle, {
      type: 'create_room',
      gameType: 'catch_mind',
      playerName: 'D2',
      settings: { startingChips: 10000, ante: 100, catchMindDrawTimeSec: 60 },
    });
    const r2 = d2.ws.latestOf<{ roomId: string }>('session')!.roomId;
    const g2 = connectClient(engine);
    sendMsg(g2.handle, { type: 'join_room', roomId: r2, playerName: 'G2' });
    sendMsg(d2.handle, { type: 'start_game', clientSeq: 1 });
    sendMsg(d2.handle, { type: 'catch_mind_select_word', choiceIndex: 0, clientSeq: 2 });
    d2.handle.onClose();
    await new Promise((r) => setTimeout(r, 140));
    const afterDisc = g2.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
    assert.equal(afterDisc.snapshot.phase, 'ROUND_END');
  } finally {
    engine.dispose();
  }
});

test('CatchMind RealtimeEngine: blocks already-guessed re-input, drawer/spectator leaks, and substring leaks during DRAWING (allowMultipleCorrect ON)', () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 0,
  });

  try {
    const drawer = connectClient(engine);
    sendMsg(drawer.handle, {
      type: 'create_room',
      gameType: 'catchMind',
      playerName: 'Drawer',
      settings: {
        startingChips: 10000,
        ante: 100,
        catchMindDrawTimeSec: 60,
        catchMindLapCount: 1,
        catchMindAllowMultiple: true,
        maxSeats: 5,
      },
    });
    const { roomId } = drawer.ws.latestOf<{ roomId: string }>('session')!;
    const guesserA = connectClient(engine);
    sendMsg(guesserA.handle, { type: 'join_room', roomId, playerName: 'GuesserA' });
    const guesserB = connectClient(engine);
    sendMsg(guesserB.handle, { type: 'join_room', roomId, playerName: 'GuesserB' });
    const spectator = connectClient(engine);
    sendMsg(spectator.handle, { type: 'join_room', roomId, playerName: 'Spec' });
    sendMsg(spectator.handle, { type: 'stand_up', clientSeq: 1 });

    sendMsg(drawer.handle, { type: 'start_game', clientSeq: 1 });
    const selDrawer = drawer.ws.latestOf<{ snapshot: { wordChoices: { word: string }[] } }>('state')!;
    const chosenWord = selDrawer.snapshot.wordChoices[0].word;
    const normWord = chosenWord.replace(/\s+/g, '').toLowerCase();
    const spacedUpper = Array.from(chosenWord).join(' ').toUpperCase();

    sendMsg(drawer.handle, { type: 'catch_mind_select_word', choiceIndex: 0, clientSeq: 2 });

    // 1. Drawer tries to leak exact word and substring via chat during DRAWING
    sendMsg(drawer.handle, { type: 'chat', text: chosenWord, clientSeq: 3 });
    assert.ok(drawer.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));
    sendMsg(drawer.handle, { type: 'chat', text: `힌트: ${spacedUpper} 임`, clientSeq: 4 });
    assert.ok(drawer.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));

    // 2. Spectator tries to leak exact word and substring via chat during DRAWING
    sendMsg(spectator.handle, { type: 'chat', text: spacedUpper, clientSeq: 2 });
    assert.ok(spectator.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));
    sendMsg(spectator.handle, { type: 'chat', text: `정답은 ${chosenWord}!`, clientSeq: 3 });
    assert.ok(spectator.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));

    // 3. Unsolved guesser B sends substring via catch_mind_guess and chat
    sendMsg(guesserB.handle, { type: 'catch_mind_guess', text: `혹시 ${chosenWord}인가요`, clientSeq: 1 });
    assert.ok(guesserB.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));
    sendMsg(guesserB.handle, { type: 'chat', text: `${spacedUpper} 맞나요?`, clientSeq: 2 });
    assert.ok(guesserB.ws.latestOf<{ message: string }>('error')?.message.includes('정답'));

    // Non-leaking chat from drawer still passes through during DRAWING
    sendMsg(drawer.handle, { type: 'chat', text: '열심히 그리는 중!', clientSeq: 5 });

    // 4. Guesser A solves in allowMultipleCorrect ON mode -> round continues for Guesser B
    sendMsg(guesserA.handle, { type: 'catch_mind_guess', text: chosenWord, clientSeq: 1 });
    const midSnap = guesserB.ws.latestOf<{
      snapshot: {
        phase: string;
        chatMessages: { text: string }[];
        wrongGuesses: { text: string }[];
        handLogs: { text: string }[];
        seats: ({ lastActionText: string } | null)[];
      };
    }>('state')!;
    assert.equal(midSnap.snapshot.phase, 'DRAWING');

    // 5. Already-guessed Guesser A re-enters exact word / spaced word / chatter via BOTH catch_mind_guess and chat
    sendMsg(guesserA.handle, { type: 'catch_mind_guess', text: chosenWord, clientSeq: 2 });
    assert.ok(guesserA.ws.latestOf<{ message: string }>('error')?.message.includes('이미 정답'));
    sendMsg(guesserA.handle, { type: 'chat', text: chosenWord, clientSeq: 3 });
    assert.ok(guesserA.ws.latestOf<{ message: string }>('error')?.message.includes('이미 정답'));
    sendMsg(guesserA.handle, { type: 'chat', text: `힌트 줄게 ${spacedUpper}`, clientSeq: 4 });
    assert.ok(guesserA.ws.latestOf<{ message: string }>('error')?.message.includes('이미 정답'));
    sendMsg(guesserA.handle, { type: 'chat', text: '쉽네요 ㅋㅋ', clientSeq: 5 });
    assert.ok(guesserA.ws.latestOf<{ message: string }>('error')?.message.includes('이미 정답'));

    // Verify ZERO leak in public chatMessages, wrongGuesses, handLogs, or seat lastActionText for Guesser B
    const containsNorm = (s: string) => s.replace(/\s+/g, '').toLowerCase().includes(normWord);
    const checkSnap = guesserB.ws.latestOf<{
      snapshot: {
        phase: string;
        chatMessages: { text: string }[];
        wrongGuesses: { text: string }[];
        handLogs: { text: string }[];
        seats: ({ lastActionText: string } | null)[];
      };
    }>('state')!;
    assert.ok(checkSnap.snapshot.chatMessages.some((m) => m.text === '열심히 그리는 중!'));
    assert.ok(!checkSnap.snapshot.chatMessages.some((m) => containsNorm(m.text)));
    assert.ok(!checkSnap.snapshot.chatMessages.some((m) => m.text === '쉽네요 ㅋㅋ'));
    assert.ok(!checkSnap.snapshot.wrongGuesses.some((w) => containsNorm(w.text)));
    assert.ok(!checkSnap.snapshot.handLogs.some((l) => containsNorm(l.text)));
    assert.ok(!checkSnap.snapshot.seats.some((s) => s && containsNorm(s.lastActionText)));

    // 6. Guesser B solves -> ROUND_END -> normal chat containing word is now allowed
    sendMsg(guesserB.handle, { type: 'chat', text: chosenWord, clientSeq: 3 });
    const endSnap = guesserB.ws.latestOf<{ snapshot: { phase: string } }>('state')!;
    assert.equal(endSnap.snapshot.phase, 'ROUND_END');

    sendMsg(drawer.handle, { type: 'chat', text: `정답은 ${chosenWord}였습니다!`, clientSeq: 6 });
    const afterRoundChat = guesserB.ws.latestOf<{ snapshot: { chatMessages: { text: string }[] } }>('state')!;
    assert.ok(afterRoundChat.snapshot.chatMessages.some((m) => m.text === `정답은 ${chosenWord}였습니다!`));
  } finally {
    engine.dispose();
  }
});

test('Indian Poker RealtimeEngine: hides only own card during BETTING, spectator sees all, SHOWDOWN reveals all, pause blocks, disconnect auto check/fold', async () => {
  const engine = new RealtimeEngine({
    pingIntervalMs: 0,
    disconnectTurnTimeoutMs: 70,
  });

  try {
    const p1 = connectClient(engine);
    sendMsg(p1.handle, {
      type: 'create_room',
      gameType: 'indianPoker',
      playerName: 'P1',
      settings: { startingChips: 10000, ante: 100, turnTimeoutSec: 0, maxSeats: 3 },
    });
    const { roomId, playerId: id1 } = p1.ws.latestOf<{ roomId: string; playerId: string }>('session')!;
    const p2 = connectClient(engine);
    sendMsg(p2.handle, { type: 'join_room', roomId, playerName: 'P2' });
    const id2 = p2.ws.latestOf<{ playerId: string }>('session')!.playerId;
    const spec = connectClient(engine);
    sendMsg(spec.handle, { type: 'join_room', roomId, playerName: 'Spectator' });
    sendMsg(spec.handle, { type: 'stand_up', clientSeq: 1 });

    sendMsg(p1.handle, { type: 'start_game', clientSeq: 1 });

    const s1 = p1.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; card: { rank: number } | null; isTurn: boolean } | null)[] };
    }>('state')!;
    const s2 = p2.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; card: { rank: number } | null; isTurn: boolean } | null)[] };
    }>('state')!;
    const ss = spec.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; card: { rank: number } | null } | null)[] };
    }>('state')!;

    assert.equal(s1.snapshot.phase, 'BETTING');
    // P1 sees P2's card, NEVER own card
    assert.equal(s1.snapshot.seats.find((s) => s?.playerId === id1)?.card, null);
    assert.ok(s1.snapshot.seats.find((s) => s?.playerId === id2)?.card);
    // P2 sees P1's card, NEVER own card
    assert.equal(s2.snapshot.seats.find((s) => s?.playerId === id2)?.card, null);
    assert.ok(s2.snapshot.seats.find((s) => s?.playerId === id1)?.card);
    // Spectator sees ALL cards!
    assert.ok(ss.snapshot.seats.find((s) => s?.playerId === id1)?.card);
    assert.ok(ss.snapshot.seats.find((s) => s?.playerId === id2)?.card);

    // Pause blocks action
    const turnId = s1.snapshot.seats.find((s) => s?.isTurn)!.playerId;
    const turnConn = turnId === id1 ? p1 : p2;
    const waitConn = turnId === id1 ? p2 : p1;
    sendMsg(p1.handle, { type: 'toggle_pause', clientSeq: 2 });
    sendMsg(turnConn.handle, { type: 'action', action: 'CHECK', clientSeq: 10 });
    assert.ok(turnConn.ws.latestOf<{ message: string }>('error')?.message.includes('일시정지'));

    // Unpause -> disconnected active player auto-checks/folds -> progresses cleanly
    sendMsg(p1.handle, { type: 'toggle_pause', clientSeq: 3 });
    turnConn.handle.onClose();
    await new Promise((r) => setTimeout(r, 140));
    const afterTurn = waitConn.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; card: { rank: number } | null; isTurn: boolean } | null)[] };
    }>('state')!;
    assert.equal(
      afterTurn.snapshot.phase === 'SHOWDOWN' || afterTurn.snapshot.seats.find((s) => s?.playerId !== turnId)?.isTurn === true,
      true
    );

    // Finish hand if still betting -> SHOWDOWN reveals own card too
    if (afterTurn.snapshot.phase === 'BETTING') {
      sendMsg(waitConn.handle, { type: 'action', action: 'CHECK', clientSeq: 20 });
    }
    const endSnap = waitConn.ws.latestOf<{
      snapshot: { phase: string; seats: ({ playerId: string; card: { rank: number } | null } | null)[] };
    }>('state')!;
    assert.equal(endSnap.snapshot.phase, 'SHOWDOWN');
    assert.ok(endSnap.snapshot.seats.find((s) => s?.playerId === id1)?.card);
    assert.ok(endSnap.snapshot.seats.find((s) => s?.playerId === id2)?.card);
  } finally {
    engine.dispose();
  }
});

test('join_room for a missing room returns ROOM_NOT_FOUND without crashing', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const client = connectClient(engine);
    sendMsg(client.handle, {
      type: 'join_room',
      roomId: 'ZZZZZZ',
      playerName: '재접속',
      clientSeq: 1,
    });
    const err = client.ws.latestOf<{ message: string; code?: string }>('error');
    assert.ok(err);
    assert.equal(err.code, 'ROOM_NOT_FOUND');
    assert.match(err.message, /찾을 수 없습니다/);
  } finally {
    engine.dispose();
  }
});

test('throw_prop broadcasts allowlisted props and rejects invalid payloads, spectators, and rapid repeats', () => {
  const engine = new RealtimeEngine({ pingIntervalMs: 0 });
  try {
    const host = connectClient(engine);
    sendMsg(host.handle, {
      type: 'create_room',
      gameType: 'holdem',
      playerName: '방장',
      settings: { startingChips: 10000, smallBlind: 50, bigBlind: 100, turnTimeoutSec: 0 },
    });
    const hostSession = host.ws.latestOf<{ roomId: string; playerId: string }>('session')!;

    const guest = connectClient(engine);
    sendMsg(guest.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '게스트',
    });
    const guestSession = guest.ws.latestOf<{ playerId: string }>('session')!;
    const guestSnap = guest.ws.latestOf<{
      snapshot: { seats: ({ playerId: string } | null)[]; youSeatIndex: number };
    }>('state')!;
    const hostSeat = guestSnap.snapshot.seats.findIndex((s) => s?.playerId === hostSession.playerId);
    const guestSeat = guestSnap.snapshot.youSeatIndex;
    assert.ok(hostSeat >= 0);
    assert.ok(guestSeat >= 0);

    sendMsg(host.handle, {
      type: 'throw_prop',
      propId: 'tomato',
      targetSeatIndex: guestSeat,
      clientSeq: 1,
    });
    const thrown = guest.ws.latestOf<{
      throwEvent: { propId: string; fromSeatIndex: number; targetSeatIndex: number; playerId: string };
    }>('throw_prop');
    assert.ok(thrown);
    assert.equal(thrown.throwEvent.propId, 'tomato');
    assert.equal(thrown.throwEvent.targetSeatIndex, guestSeat);
    assert.equal(thrown.throwEvent.playerId, hostSession.playerId);

    sendMsg(host.handle, {
      type: 'throw_prop',
      propId: 'nuke',
      targetSeatIndex: guestSeat,
      clientSeq: 2,
    });
    assert.equal(guest.ws.allOf('throw_prop').length, 1);

    sendMsg(host.handle, {
      type: 'throw_prop',
      propId: 'cash',
      targetSeatIndex: guestSeat,
      extra: 'x'.repeat(200),
      clientSeq: 3,
    });
    assert.equal(guest.ws.allOf('throw_prop').length, 1);

    sendMsg(host.handle, {
      type: 'throw_prop',
      propId: 'ice',
      targetSeatIndex: guestSeat,
      clientSeq: 4,
    });
    assert.equal(guest.ws.allOf('throw_prop').length, 1);

    const spectator = connectClient(engine);
    sendMsg(spectator.handle, {
      type: 'join_room',
      roomId: hostSession.roomId,
      playerName: '관전',
    });
    // Table is 6-max with 2 seated; spectator may sit if a seat is free. Stand up first if seated.
    const specSnap = spectator.ws.latestOf<{ snapshot: { youSeatIndex: number } }>('state');
    if ((specSnap?.snapshot.youSeatIndex ?? -1) >= 0) {
      sendMsg(spectator.handle, { type: 'stand_up', clientSeq: 1 });
    }
    sendMsg(spectator.handle, {
      type: 'throw_prop',
      propId: 'bomb',
      targetSeatIndex: guestSeat,
      clientSeq: 2,
    });
    assert.equal(guest.ws.allOf('throw_prop').length, 1);
  } finally {
    engine.dispose();
  }
});



