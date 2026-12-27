import type { ActionKind } from '../poker/types.ts';

export function handStrengthPill(hint: string | null, revealed: boolean, showdownOrFolded: boolean): string | null {
  if (!hint) return null;
  if (showdownOrFolded || revealed) return hint;
  return '카드 확인 중...';
}

export function actionBadge(action: ActionKind | null | undefined): { label: string; tone: string } | null {
  if (action === 'CHECK') return { label: '체크', tone: 'check' };
  if (action === 'CALL') return { label: '콜', tone: 'call' };
  if (action === 'RAISE' || action === 'BET') return { label: '레이즈', tone: 'raise' };
  if (action === 'ALL_IN') return { label: '올인', tone: 'allin' };
  if (action === 'FOLD') return { label: '폴드', tone: 'fold' };
  return null;
}

export function winnerBanner(input: { hero: boolean; name: string; handNameKo: string; amount: number }): string {
  const chips = `+₩${Math.max(0, Math.round(input.amount)).toLocaleString()}`;
  if (input.hero) return `내 승리! ${chips}`;
  const name = input.name.replace(/\s*\(AI\)\s*$/i, '').trim() || '상대';
  return `${name} 승리 · ${input.handNameKo} ${chips}`;
}

export function raisePresetAmount(input: {
  pot: number;
  currentBet: number;
  fraction: number;
  minRaiseTo: number;
  maxRaiseTo: number;
}): number {
  const raw = Math.round(input.currentBet + input.pot * input.fraction);
  return Math.min(input.maxRaiseTo, Math.max(input.minRaiseTo, raw));
}

export function turnStatusLabel(input: { heroTurn: boolean; actorName: string | null }): string | null {
  if (input.heroTurn) return '내 차례';
  if (!input.actorName) return null;
  const name = input.actorName.replace(/\s*\(AI\)\s*$/i, '').trim();
  return `${name} 고민 중...`;
}
