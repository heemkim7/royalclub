import assert from 'node:assert/strict';
import test from 'node:test';
import { isRoomNotFoundError, resolveRoomLossRecovery } from './roomRecovery.ts';

test('room-not-found matches the server room-code error and ignores unrelated lookup failures', () => {
  assert.equal(isRoomNotFoundError("방 코드 'ABC123'를 찾을 수 없습니다."), true);
  assert.equal(isRoomNotFoundError('방을 찾을 수 없습니다'), true);
  assert.equal(isRoomNotFoundError('해당 플레이어를 찾을 수 없습니다.'), false);
  assert.equal(isRoomNotFoundError('요청이 너무 빠릅니다. 잠시 후 다시 시도하세요.'), false);
  assert.equal(isRoomNotFoundError('anything', 'ROOM_NOT_FOUND'), true);
});

test('lost practice tables recover by starting a fresh AI room instead of freezing', () => {
  assert.deepEqual(
    resolveRoomLossRecovery({ practice: true, gameType: 'holdem', playerName: '나' }),
    { action: 'restart_practice', gameType: 'holdem', playerName: '나' }
  );
  assert.deepEqual(
    resolveRoomLossRecovery({ practice: false, gameType: 'blackjack', playerName: '민수' }),
    { action: 'return_lobby' }
  );
});
