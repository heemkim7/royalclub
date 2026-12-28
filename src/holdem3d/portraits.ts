/** Photoreal seat portraits cropped from the Royal Mirage plate. */
export const SEAT_PORTRAITS: Record<string, string> = {
  sophia: '/3d/portraits/sophia.webp',
  '민준': '/3d/portraits/minjun.webp',
  '서연': '/3d/portraits/seoyeon.webp',
  '도윤': '/3d/portraits/doyun.webp',
  '지우': '/3d/portraits/jiwoo.webp',
  '하준': '/3d/portraits/hajun.webp',
};

const VISUAL_PORTRAITS = [
  '/3d/portraits/sophia.webp',
  '/3d/portraits/minjun.webp',
  '/3d/portraits/seoyeon.webp',
  '/3d/portraits/doyun.webp',
  '/3d/portraits/jiwoo.webp',
];

export function portraitForSeat(name: string, visual = 0, dealer = false): string {
  if (dealer) return SEAT_PORTRAITS.sophia;
  const key = name.replace(/\s*\(AI\)\s*$/i, '').trim();
  if (SEAT_PORTRAITS[key]) return SEAT_PORTRAITS[key];
  return VISUAL_PORTRAITS[Math.max(1, Math.min(4, visual))] ?? VISUAL_PORTRAITS[1];
}
