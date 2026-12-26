import { mapServerSeatToVisual } from './seatMap.ts';

export interface SeatActionSnap {
  lastAction: string | null;
  lastActionAmount: number;
}

export interface SeatReaction {
  visual: number;
  clip: string;
}

/**
 * Betting clips must still be chosen while the dealer is pitching.
 * Practice streets advance before the deal animation finishes, and dropping
 * those actions leaves check, call, fold, and the hero chip push unseen.
 */
export function seatReactions(input: {
  dealing: boolean;
  handChanged: boolean;
  youSeatIndex: number;
  previous: Array<SeatActionSnap | null>;
  next: Array<SeatActionSnap | null>;
}): SeatReaction[] {
  void input.dealing;
  if (input.handChanged) return [];
  const reactions: SeatReaction[] = [];
  const maxSeats = input.next.length;
  input.next.forEach((seat, idx) => {
    if (!seat?.lastAction) return;
    const prev = input.previous[idx];
    const changed =
      !prev ||
      prev.lastAction !== seat.lastAction ||
      prev.lastActionAmount !== seat.lastActionAmount;
    if (!changed) return;
    const visual = mapServerSeatToVisual(idx, input.youSeatIndex, maxSeats);
    if (seat.lastAction === 'CHECK') {
      if (visual !== 0) reactions.push({ visual, clip: 'check' });
      return;
    }
    if (seat.lastAction === 'FOLD') {
      if (visual !== 0) reactions.push({ visual, clip: 'fold' });
      return;
    }
    if (
      seat.lastAction === 'CALL' ||
      seat.lastAction === 'BET' ||
      seat.lastAction === 'RAISE' ||
      seat.lastAction === 'ALL_IN'
    ) {
      reactions.push({ visual, clip: visual === 0 ? 'chip_push' : 'call_raise' });
    }
  });
  return reactions;
}
