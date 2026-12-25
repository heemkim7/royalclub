import { chipBetAnchor, holeCardAnchor } from './seatMap.ts';

export interface SeatTableAnchor {
  cards: [number, number, number];
  chips: [number, number, number];
}

/**
 * People at the table. The GLB actors implement this now; a photoreal video
 * layer can replace them later without moving card or chip targets.
 */
export interface CharacterLayer {
  play(seat: number, clip: string): void;
  anchor(seat: number): SeatTableAnchor;
}

const DEALER_ANCHOR: SeatTableAnchor = {
  cards: [-0.08, 0.94, -0.36],
  chips: [0, 0.76, -0.28],
};

export function seatTableAnchor(seat: number): SeatTableAnchor {
  if (seat < 0) return DEALER_ANCHOR;
  return {
    cards: holeCardAnchor(seat),
    chips: chipBetAnchor(seat),
  };
}

export class CallbackCharacterLayer implements CharacterLayer {
  constructor(private readonly playSeat: (seat: number, clip: string) => void) {}

  play(seat: number, clip: string): void {
    this.playSeat(seat, clip);
  }

  anchor(seat: number): SeatTableAnchor {
    return seatTableAnchor(seat);
  }
}
