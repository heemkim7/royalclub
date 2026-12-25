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
    if (this.active && this.active.seat === seat && this.active.clip === clip) return null;
    // Dealer pitches must start on time so cards leave the fingers at the release frame.
    if (seat < 0) this.queue.unshift({ seat, clip });
    else this.queue.push({ seat, clip });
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
