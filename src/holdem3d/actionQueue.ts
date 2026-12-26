export interface QueuedAction {
  seat: number;
  clip: string;
}

/**
 * Seat masks do not overlap, but the dealer action box covers Elena and Minsu.
 * Only one non-idle clip plays at a time so those boxes never composite together.
 */
export class ActionQueue {
  private queue: QueuedAction[] = [];
  private active: QueuedAction | null = null;

  get current(): QueuedAction | null {
    return this.active;
  }

  get pending(): number {
    return this.queue.length;
  }

  request(seat: number, clip: string): QueuedAction | null {
    // A second pitch of the same clip must restart. Returning null left the
    // card waiting on a release that never came, then the fallback spawned it late.
    if (seat < 0) {
      this.queue = this.queue.filter((item) => item.seat >= 0);
      this.active = { seat, clip };
      return this.active;
    }
    if (this.active && this.active.seat === seat && this.active.clip === clip) return null;
    // Checks pile up faster than a clip can finish. A fold or showdown reaction
    // jumps that backlog so the hand result is still visible.
    if (clip === 'fold' || clip === 'win' || clip === 'lose') {
      this.queue = this.queue.filter((item) => item.clip !== 'check');
      const firstBet = this.queue.findIndex((item) => item.clip !== 'fold' && item.clip !== 'win' && item.clip !== 'lose');
      const item = { seat, clip };
      if (firstBet < 0) this.queue.push(item);
      else this.queue.splice(firstBet, 0, item);
    } else {
      this.queue.push({ seat, clip });
      if (this.queue.length > 4) {
        const stale = this.queue.findIndex((item) => item.clip === 'check');
        if (stale >= 0) this.queue.splice(stale, 1);
      }
    }
    return this.pump();
  }

  finish(seat: number, clip: string): QueuedAction | null {
    if (this.active && this.active.seat === seat && this.active.clip === clip) {
      this.active = null;
    }
    return this.pump();
  }

  private pump(): QueuedAction | null {
    if (this.active || this.queue.length === 0) return null;
    this.active = this.queue.shift() ?? null;
    return this.active;
  }
}
