import test from 'node:test';
import assert from 'node:assert/strict';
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

