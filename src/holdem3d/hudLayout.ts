export const HUD_TAP_MIN_PX = 44;
export const HUD_TOAST_MS = 2600;
export const HUD_NAMEPLATE_WIDTH = 78;
/** Two text lines plus padding. Placement uses this so the plate cannot cover a face. */
export const HUD_NAMEPLATE_HEIGHT = 36;

export interface HudRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function area(rects: HudRect[]): number {
  return rects.reduce((sum, rect) => sum + rect.w * rect.h, 0);
}

/** Corner chrome used while it is not my turn, plus the action cluster on my turn. */
export function idleHudRects(width: number, height: number, myTurn: boolean): HudRect[] {
  const compact = width < 900 || height < 540;
  const pillW = compact ? 168 : 196;
  const pillH = HUD_TAP_MIN_PX;
  const icon = HUD_TAP_MIN_PX;
  const chipsW = compact ? 108 : 124;
  const plates = compact ? 4 : 5;
  const rects: HudRect[] = [
    { x: 8, y: 8, w: pillW, h: pillH },
    { x: width - 8 - icon * 2 - 6, y: 8, w: icon * 2 + 6, h: icon },
    { x: 8, y: height - 8 - icon, w: chipsW, h: icon },
  ];
  for (let i = 0; i < plates; i++) {
    const side = i % 2 === 0 ? 8 : width - 8 - HUD_NAMEPLATE_WIDTH;
    rects.push({
      x: side,
      y: 64 + Math.floor(i / 2) * 36,
      w: HUD_NAMEPLATE_WIDTH,
      h: HUD_NAMEPLATE_HEIGHT,
    });
  }
  if (myTurn) {
    const clusterW = compact ? 112 : 168;
    const clusterH = compact ? 96 : icon;
    rects.push({
      x: width - 8 - clusterW,
      y: height - 8 - clusterH,
      w: clusterW,
      h: clusterH,
    });
  }
  return rects;
}

export function idleHudCoverage(width: number, height: number, myTurn: boolean): number {
  const screen = Math.max(1, width * height);
  return area(idleHudRects(width, height, myTurn)) / screen;
}

export function nameplateSize(viewportW: number, viewportH: number): { width: number; height: number } {
  const compact = viewportW < 900 || viewportH < 540;
  return { width: compact ? 56 : HUD_NAMEPLATE_WIDTH, height: HUD_NAMEPLATE_HEIGHT };
}

function plateViewScale(viewportW: number, viewportH: number): number {
  // Match fitPlate: portrait cover-crops, landscape contains the 16:9 plate.
  return viewportH > viewportW
    ? Math.max(viewportW / 1280, viewportH / 720)
    : Math.min(viewportW / 1280, viewportH / 720);
}

/** Park a 3D cast plate just above the projected hair, clamped inside the view. */
export function nameplateAboveHead(
  headX: number,
  headY: number,
  viewportW: number,
  viewportH: number,
): { left: number; top: number; width: number; height: number } {
  const compact = viewportW < 700 || viewportH < 500;
  const width = compact ? 72 : HUD_NAMEPLATE_WIDTH;
  const height = compact ? 28 : HUD_NAMEPLATE_HEIGHT;
  const left = Math.max(8, Math.min(viewportW - width - 8, headX - width / 2));
  const top = Math.max(52, Math.min(viewportH - height - 8, headY - height - 8));
  return { left, top, width, height };
}

export interface NameplateAnchor {
  id: string;
  x: number;
  y: number;
}

/** Compact portrait plates, staggered onto two rows so neighboring badges never touch. */
export function layoutNameplates(
  anchors: NameplateAnchor[],
  viewportW: number,
  viewportH: number,
): Array<NameplateAnchor & { left: number; top: number; width: number; height: number }> {
  const portrait = viewportH > viewportW && viewportW <= 520;
  const placed = anchors.map((anchor) => {
    const plate = nameplateAboveHead(anchor.x, anchor.y, viewportW, viewportH);
    if (!portrait) return { ...anchor, ...plate };
    return {
      ...anchor,
      left: plate.left,
      top: plate.top,
      width: 64,
      height: 18,
    };
  });
  if (!portrait) return placed;
  const ordered = [...placed].sort((a, b) => a.x - b.x);
  ordered.forEach((plate, index) => {
    plate.width = 62;
    plate.height = 18;
    plate.top = index % 2 === 0 ? 56 : 92;
    const slot = (index + 0.5) / Math.max(1, ordered.length);
    plate.left = Math.max(6, Math.min(viewportW - plate.width - 6, slot * viewportW - plate.width / 2));
  });
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const cur = ordered[i];
    const overlapX = prev.left + prev.width + 6 - cur.left;
    const overlapY = !(prev.top + prev.height + 4 <= cur.top || cur.top + cur.height + 4 <= prev.top);
    if (overlapX > 0 && overlapY) cur.left = Math.min(viewportW - cur.width - 8, prev.left + prev.width + 6);
  }
  return ordered;
}

export function nameplatePlacement(
  faceX: number,
  faceY: number,
  viewportW: number,
  viewportH: number,
  side: 'left' | 'right' = 'left',
  railX = faceX,
  railY = faceY
): { left: number; top: number; width: number; height: number } {
  const { width, height } = nameplateSize(viewportW, viewportH);
  // Sit above the hair, centered on the head, so the plate never covers a face,
  // torso, hole card, chip stack, or hand.
  const scale = Math.max(0.4, plateViewScale(viewportW, viewportH));
  const hairTop = faceY - Math.round(74 * scale);
  let left = faceX - width / 2;
  let top = hairTop - height - Math.round(6 * scale);
  // A tall view can drop the plate to just under the top chrome and still clear
  // the hair. A short view cannot, so park the plate beside the head.
  if (top < 56 && 56 + height <= hairTop) top = 56;
  // Short views have no room for a two-line plate above an inner head, and
  // the gap beside that head is the neighboring player. Outer plates stay
  // in the side margin. Inner plates become one line and sit in the band
  // between the top chrome and the hair.
  const shortView = viewportH < 500;
  let plateW = width;
  let plateH = height;
  if (shortView) {
    const outer = faceX < viewportW * 0.28 || faceX > viewportW * 0.72;
    if (outer) {
      // The outer heads fill the side edges at face height. Park the plate in
      // the margin above the cheek, below the top chrome, so it stays off the face.
      left = faceX < viewportW * 0.5 ? 8 : viewportW - width - 8;
      top = 68;
    } else {
      plateW = 96;
      plateH = 18;
      left = faceX - plateW / 2;
      top = 50;
    }
  } else if (top + height > hairTop - 2) {
    const outward = side === 'left' ? -1 : 1;
    const headHalf = Math.max(40, Math.round(58 * scale));
    left = faceX + outward * (headHalf + width / 2 + 8) - width / 2;
    const faceLeft = faceX - headHalf;
    const faceRight = faceX + headHalf;
    if (left < faceRight && left + width > faceLeft) {
      left = outward < 0 ? faceLeft - width - 6 : faceRight + 6;
    }
    // Stay on the outward side. Flipping inward lands the plate on the dealer.
    left = Math.max(8, Math.min(viewportW - width - 8, left));
    top = Math.max(8, Math.min(faceY - height / 2, viewportH - height - 8));
  }
  left = Math.max(8, Math.min(viewportW - plateW - 8, left));
  top = Math.max(8, Math.min(viewportH - plateH - 8, top));
  void railX;
  void railY;
  return { left, top, width: plateW, height: plateH };
}

/**
 * Portrait hero cards sit on the rail, just above the action row.
 * Lift the raise drawer so its bottom edge clears the top of that pair.
 */
export function portraitRaiseDrawerBottomPx(viewH: number): number {
  const cardTop = Math.round(viewH * (618 / 844));
  const gap = 12;
  const columnBottom = 8;
  return Math.max(228, viewH - cardTop - columnBottom + gap);
}

export type RaiseDrawerEvent = 'raise' | 'confirm' | 'cancel' | 'turn-end';

export function nextRaiseDrawer(open: boolean, event: RaiseDrawerEvent): boolean {
  if (event === 'raise') return true;
  if (event === 'confirm' || event === 'cancel' || event === 'turn-end') return false;
  return open;
}
