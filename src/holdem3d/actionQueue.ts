export interface QueuedAction {
  seat: number;
  clip: string;
}

/**
 * The dealer pitch stays on its own clock. Opponent reactions play on their
 * own seats at the same time, so a deal or a pot push cannot hide a check,
 * fold, or showdown clip behind the dealer.
 */
export class ActionQueue {
  private dealer: QueuedAction | null = null;
  private seats = new Map<number, QueuedAction>();

  get current(): QueuedAction | null {
    return this.dealer;
  }

  get pending(): number {
    return 0;
  }

  seatClip(seat: number): QueuedAction | null {
    return this.seats.get(seat) ?? null;
  }

  request(seat: number, clip: string): QueuedAction | null {
    // A second pitch of the same clip must restart. Returning null left the
    // card waiting on a release that never came, then the fallback spawned it late.
    if (seat < 0) {
      this.dealer = { seat, clip };
      return this.dealer;
    }
    const active = this.seats.get(seat);
    if (active && active.clip === clip) return null;
    const item = { seat, clip };
    this.seats.set(seat, item);
    return item;
  }

  finish(seat: number, clip: string): QueuedAction | null {
    if (seat < 0) {
      if (this.dealer && this.dealer.clip === clip) this.dealer = null;
      return null;
    }
    const active = this.seats.get(seat);
    if (active && active.clip === clip) this.seats.delete(seat);
    return null;
  }
}
