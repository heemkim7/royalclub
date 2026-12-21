export function sanitizeBetDraft(raw: string): string {
  return String(raw ?? '').replace(/[^\d]/g, '');
}

export function commitBetDraft(draft: string, minBet: number, maxBet: number): number {
  const min = Math.max(0, Math.floor(minBet));
  const max = Math.max(min, Math.floor(maxBet));
  const digits = sanitizeBetDraft(draft);
  if (!digits) return min;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}
