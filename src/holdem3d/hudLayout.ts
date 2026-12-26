export const HUD_TAP_MIN_PX = 44;
export const HUD_TOAST_MS = 2600;
export const HUD_NAMEPLATE_WIDTH = 78;
export const HUD_NAMEPLATE_HEIGHT = 28;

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
  // Portrait letterboxes the 16:9 plate. Park plates in the band under the table
  // so they stay tied to each seat without covering faces or hole cards.
  if (viewportH > viewportW) {
    const plateH = viewportW * (720 / 1280);
    const plateTop = (viewportH - plateH) / 2;
    const left = Math.max(8, Math.min(viewportW - width - 8, faceX - width / 2));
    const top = Math.min(viewportH - height - 72, plateTop + plateH + 8);
    return { left, top, width, height };
  }
  // Beside-the-head chips ran out of room and landed on shoulders. Anchor each
  // chip on the felt edge under that seat, clear of the face, torso, and hands.
  void side;
  const left = Math.max(8, Math.min(viewportW - width - 8, railX - width / 2));
  const minTop = faceY + 36;
  const top = Math.max(minTop, Math.min(viewportH - height - 8, railY - height / 2));
  return { left, top, width, height };
}

export type RaiseDrawerEvent = 'raise' | 'confirm' | 'cancel' | 'turn-end';

export function nextRaiseDrawer(open: boolean, event: RaiseDrawerEvent): boolean {
  if (event === 'raise') return true;
  if (event === 'confirm' || event === 'cancel' || event === 'turn-end') return false;
  return open;
}
