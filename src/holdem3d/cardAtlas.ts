import type { Card, Rank, Suit } from '../poker/types.ts';

const SUIT_ROW: Record<Suit, number> = { s: 0, h: 1, d: 2, c: 3 };

export const CARD_ATLAS_COLS = 13;
export const CARD_ATLAS_ROWS = 4;
export const CARD_ATLAS_SRC = '/3d/textures/card_atlas_52.png';
export const CARD_ATLAS_WIDTH_PX = 3328;
export const CARD_ATLAS_HEIGHT_PX = 1432;

export function rankToAtlasCol(rank: Rank): number {
  if (rank === 14) return 0;
  return rank - 1;
}

export function cardAtlasCell(card: Card): { col: number; row: number } {
  return {
    col: rankToAtlasCol(card.rank),
    row: SUIT_ROW[card.suit],
  };
}

export function cardAtlasUv(card: Card): {
  offsetX: number;
  offsetY: number;
  repeatX: number;
  repeatY: number;
} {
  const { col, row } = cardAtlasCell(card);
  const insetX = 1 / CARD_ATLAS_WIDTH_PX;
  const insetY = 1 / CARD_ATLAS_HEIGHT_PX;
  const repeatX = 1 / CARD_ATLAS_COLS - insetX * 2;
  const repeatY = 1 / CARD_ATLAS_ROWS - insetY * 2;
  return {
    offsetX: col / CARD_ATLAS_COLS + insetX,
    offsetY: 1 - (row + 1) / CARD_ATLAS_ROWS + insetY,
    repeatX,
    repeatY,
  };
}
