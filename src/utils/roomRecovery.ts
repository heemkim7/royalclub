import type { GameType } from '../games/registry';

export function isRoomNotFoundError(message: string, code?: string | null): boolean {
  if (code === 'ROOM_NOT_FOUND') return true;
  const text = String(message || '');
  return /방 코드 '.+'를 찾을 수 없습니다/.test(text) || text.includes('방을 찾을 수 없습니다');
}

export type RoomLossRecovery =
  | { action: 'restart_practice'; gameType: GameType; playerName: string }
  | { action: 'return_lobby' };

export function resolveRoomLossRecovery(params: {
  practice: boolean;
  gameType?: string | null;
  playerName?: string | null;
}): RoomLossRecovery {
  const gameType = params.gameType as GameType | undefined;
  if (params.practice && gameType) {
    return {
      action: 'restart_practice',
      gameType,
      playerName: (params.playerName || '나 (Player)').trim() || '나 (Player)',
    };
  }
  return { action: 'return_lobby' };
}
