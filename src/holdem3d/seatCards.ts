/** Luxury 2D seat cards placed around the far arc of the first-person table. */

export interface SeatCardAnchor {
  id: string;
  x: number;
  y: number;
  dealer?: boolean;
}

export interface SeatCardBox {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function seatCardSize(viewportW: number, viewportH: number, dealer = false): { width: number; height: number } {
  const portrait = viewportH > viewportW;
  const short = viewportH < 500;
  if (portrait) return { width: dealer ? 118 : 88, height: dealer ? 112 : 148 };
  if (short) return { width: dealer ? 132 : 118, height: 72 };
  return { width: dealer ? 176 : 162, height: dealer ? 96 : 108 };
}

function overlaps(a: SeatCardBox, b: SeatCardBox, gap: number): boolean {
  return a.left < b.left + b.width + gap && a.left + a.width + gap > b.left && a.top < b.top + b.height + gap && a.top + a.height + gap > b.top;
}

/**
 * Park each seat card on its projected rail point, then separate collisions.
 * Portrait uses a dealer row plus one opponent row so the tall table stays clear.
 */
export function layoutSeatCards(
  anchors: SeatCardAnchor[],
  viewportW: number,
  viewportH: number,
): SeatCardBox[] {
  const portrait = viewportH > viewportW;
  const gap = portrait ? 4 : 8;
  const boxes: SeatCardBox[] = anchors.map((anchor) => {
    const size = seatCardSize(viewportW, viewportH, Boolean(anchor.dealer));
    const left = Math.max(8, Math.min(viewportW - size.width - 8, anchor.x - size.width / 2));
    const minTop = portrait ? 56 : 52;
    const top = Math.max(minTop, Math.min(viewportH - size.height - 8, anchor.y - size.height - 8));
    return { id: anchor.id, left, top, width: size.width, height: size.height };
  });

  if (portrait) {
    const dealer = boxes.find((box) => anchors.find((anchor) => anchor.id === box.id)?.dealer);
    const others = boxes.filter((box) => box !== dealer).sort((a, b) => a.left - b.left);
    if (dealer) {
      dealer.left = Math.round((viewportW - dealer.width) / 2);
      dealer.top = 56;
    }
    const rowTop = dealer ? dealer.top + dealer.height + 6 : 56;
    const total = others.reduce((sum, box) => sum + box.width, 0) + gap * Math.max(0, others.length - 1);
    let cursor = Math.max(8, Math.min(viewportW - total - 8, (viewportW - total) / 2));
    for (const box of others) {
      box.top = rowTop;
      box.left = cursor;
      cursor += box.width + gap;
    }
    return boxes;
  }

  for (let pass = 0; pass < 8; pass++) {
    boxes.sort((a, b) => a.left - b.left || a.top - b.top);
    for (let i = 1; i < boxes.length; i++) {
      const prev = boxes[i - 1];
      const cur = boxes[i];
      if (!overlaps(prev, cur, gap)) continue;
      const push = (prev.left + prev.width + gap - cur.left) / 2;
      prev.left -= push;
      cur.left += push;
    }
    for (const box of boxes) {
      box.left = Math.max(8, Math.min(viewportW - box.width - 8, box.left));
      box.top = Math.max(viewportH < 500 ? 46 : 52, Math.min(viewportH - box.height - 8, box.top));
    }
  }
  return boxes;
}

export function seatActionLabel(action: string | null | undefined, winner = false): string | null {
  if (winner) return '승리!';
  if (!action) return null;
  if (action === 'CHECK') return '체크';
  if (action === 'CALL') return '콜';
  if (action === 'RAISE' || action === 'BET') return '레이즈';
  if (action === 'FOLD') return '폴드';
  if (action === 'ALL_IN') return '올인';
  return null;
}
