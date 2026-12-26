const WAITING = ['idle', 'neutral', 'glance_player', 'glance_chips', 'confident'] as const;
const FACING_BET = ['tank', 'glance_player', 'glance_chips', 'nervous', 'confident'] as const;
const FRIEND_SAFE = ['idle', 'neutral'] as const;

export interface TellContext {
  friendRoom: boolean;
  facingBet: boolean;
  rng?: () => number;
}

/** Practice tables use random room codes, so a second human is the friend-room signal. */
export function isFriendTellRoom(
  seats: Array<{ isBot?: boolean } | null> | undefined
): boolean {
  const humans = (seats ?? []).filter((seat) => seat && !seat.isBot);
  return humans.length > 1;
}

/** True while a live street still has chips to call. Uses the table bet, not the hero's buttons. */
export function tableFacingBet(street: string | undefined, currentBet: number | undefined): boolean {
  if (!street || street === 'WAITING' || street === 'SHOWDOWN') return false;
  return (currentBet ?? 0) > 0;
}

/** Public-state tells only. Never reads hole cards, hand strength, or bluff flags. */
export function pickTell(ctx: TellContext): string {
  const rng = ctx.rng ?? Math.random;
  const pool = ctx.friendRoom ? FRIEND_SAFE : ctx.facingBet ? FACING_BET : WAITING;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

export function pickIdleVariant(rng: () => number = Math.random): 'v1' | 'v2' {
  return rng() < 0.5 ? 'v1' : 'v2';
}
