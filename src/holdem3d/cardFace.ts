import type { Card, Rank, Suit } from '../poker/types.ts';

export const CARD_FACE_WIDTH = 512;
export const CARD_FACE_HEIGHT = 720;

const RANK_LABEL: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_GLYPH: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

export function cardInk(suit: Suit): string {
  return suit === 'h' || suit === 'd' ? '#C4122E' : '#1A1A1A';
}

export function formatCardLabel(card: Card): string {
  return `${RANK_LABEL[card.rank]}${SUIT_GLYPH[card.suit]}`;
}

function drawSuit(ctx: CanvasRenderingContext2D, suit: Suit, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = cardInk(suit);
  ctx.beginPath();
  if (suit === 'h') {
    ctx.moveTo(0, size * 0.32);
    ctx.bezierCurveTo(-size * 0.55, -size * 0.08, -size * 0.28, -size * 0.52, 0, -size * 0.18);
    ctx.bezierCurveTo(size * 0.28, -size * 0.52, size * 0.55, -size * 0.08, 0, size * 0.32);
  } else if (suit === 'd') {
    ctx.moveTo(0, -size * 0.48);
    ctx.lineTo(size * 0.34, 0);
    ctx.lineTo(0, size * 0.48);
    ctx.lineTo(-size * 0.34, 0);
    ctx.closePath();
  } else if (suit === 's') {
    ctx.moveTo(0, -size * 0.5);
    ctx.bezierCurveTo(size * 0.62, -size * 0.02, size * 0.42, size * 0.28, 0, size * 0.16);
    ctx.bezierCurveTo(-size * 0.42, size * 0.28, -size * 0.62, -size * 0.02, 0, -size * 0.5);
    ctx.moveTo(-size * 0.08, size * 0.12);
    ctx.lineTo(size * 0.08, size * 0.12);
    ctx.lineTo(size * 0.16, size * 0.48);
    ctx.lineTo(-size * 0.16, size * 0.48);
    ctx.closePath();
  } else {
    ctx.arc(0, -size * 0.16, size * 0.2, 0, Math.PI * 2);
    ctx.arc(-size * 0.2, size * 0.08, size * 0.2, 0, Math.PI * 2);
    ctx.arc(size * 0.2, size * 0.08, size * 0.2, 0, Math.PI * 2);
    ctx.moveTo(-size * 0.07, size * 0.16);
    ctx.lineTo(size * 0.07, size * 0.16);
    ctx.lineTo(size * 0.14, size * 0.48);
    ctx.lineTo(-size * 0.14, size * 0.48);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** High-contrast ivory card face with large corner indices. */
export function paintCardFace(card: Card): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_FACE_WIDTH;
  canvas.height = CARD_FACE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#F7F1E4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#D8CBB4';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  const ink = cardInk(card.suit);
  const rank = RANK_LABEL[card.rank];
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 118px Georgia, "Times New Roman", serif';
  ctx.fillText(rank, 78, 92);
  drawSuit(ctx, card.suit, 78, 188, 54);
  ctx.save();
  ctx.translate(canvas.width - 78, canvas.height - 92);
  ctx.rotate(Math.PI);
  ctx.font = '800 118px Georgia, "Times New Roman", serif';
  ctx.fillText(rank, 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(canvas.width - 78, canvas.height - 188);
  ctx.rotate(Math.PI);
  drawSuit(ctx, card.suit, 0, 0, 54);
  ctx.restore();
  drawSuit(ctx, card.suit, canvas.width / 2, canvas.height / 2 + 18, 168);
  return canvas;
}

/** 2048×1024 emerald felt with a sharp gold Royal Mirage print. */
export function paintFeltCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#0E4A32';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const grain = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = ((i * 17) % 23) - 11;
    grain.data[i] = Math.max(0, Math.min(255, grain.data[i] + n));
    grain.data[i + 1] = Math.max(0, Math.min(255, grain.data[i + 1] + n));
    grain.data[i + 2] = Math.max(0, Math.min(255, grain.data[i + 2] + n * 0.4));
  }
  ctx.putImageData(grain, 0, 0);
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(1024, 512, 760, 340, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#E4C56A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 92px Georgia, "Times New Roman", serif';
  ctx.fillText('ROYAL MIRAGE', 1024, 470);
  ctx.font = '700 36px Georgia, "Times New Roman", serif';
  ctx.fillText("LAS VEGAS  ·  HIGH LIMIT HOLD'EM", 1024, 548);
  ctx.fillStyle = '#CDB56A';
  ctx.font = '600 24px Georgia, "Times New Roman", serif';
  ctx.fillText('NO LIMIT  ·  BLINDS $50 / $100', 1024, 604);
  return canvas;
}
