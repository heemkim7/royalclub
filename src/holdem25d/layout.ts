export interface LayoutBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RoyalMirageLayout {
  kind: 'desktop' | 'mobile';
  dealer: LayoutBox;
  hero: LayoutBox;
  board: LayoutBox;
  pot: LayoutBox;
  actionBar: LayoutBox;
  opponents: LayoutBox[];
}

export function heroHoleZ(index: 0 | 1): number {
  return index === 0 ? 6 : 8;
}

export function seatBoxesOverlap(boxes: LayoutBox[]): boolean {
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const hit = a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
      if (hit) return true;
    }
  }
  return false;
}

function box(id: string, left: number, top: number, width: number, height: number): LayoutBox {
  return { id, left, top, width, height };
}

/** Seat geometry for the Royal Mirage 2.5D table. Opponent count follows the live seat list. */
export function layoutRoyalMirage(width: number, height: number, opponentCount: number): RoyalMirageLayout {
  const mobile = height > width && width <= 430;
  const count = Math.max(0, Math.min(5, Math.floor(opponentCount)));
  if (mobile) {
    const slots = [
      box('opp-0', 6, 248, 84, 100),
      box('opp-1', 8, 92, 84, 100),
      box('opp-2', 298, 92, 84, 100),
      box('opp-3', 300, 248, 84, 100),
      box('opp-4', 153, 92, 84, 100),
    ];
    return {
      kind: 'mobile',
      dealer: box('dealer', 138, 6, 114, 86),
      hero: box('hero', 78, 556, 234, 132),
      board: box('board', 36, 418, 318, 96),
      pot: box('pot', 128, 378, 134, 34),
      actionBar: box('actions', 6, 698, 378, 140),
      opponents: slots.slice(0, count === 5 ? 5 : count).map((slot, index) => ({ ...slot, id: `opp-${index}` })),
    };
  }
  const slots = [
    box('opp-0', 14, 292, 156, 108),
    box('opp-1', 168, 78, 156, 108),
    box('opp-2', 956, 78, 156, 108),
    box('opp-3', 1110, 292, 156, 108),
    box('opp-4', 562, 96, 156, 100),
  ];
  return {
    kind: 'desktop',
    dealer: box('dealer', 548, 8, 184, 82),
    hero: box('hero', 500, 452, 280, 150),
    board: box('board', 390, 368, 500, 96),
    pot: box('pot', 540, 322, 200, 38),
    actionBar: box('actions', 16, 632, 1248, 80),
    opponents: (count === 5 ? slots : slots.filter((_, index) => index !== 4).slice(0, count)).map((slot, index) => ({
      ...slot,
      id: `opp-${index}`,
    })),
  };
}
