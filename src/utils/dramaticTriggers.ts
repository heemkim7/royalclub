export type DramaticTheme = 'gold' | 'crimson' | 'ink' | 'electric';

export interface DramaticCutinEvent {
  id: number | string;
  title: string;
  subtitle?: string;
  badge?: string;
  theme: DramaticTheme;
  durationMs: number;
  shake: boolean;
}

const BIG_POKER_HAND_PATTERNS: Array<{ match: RegExp; title: string; badge: string; theme: DramaticTheme }> = [
  { match: /로열\s*플러시|로열\s*스트레이트\s*플러시/, title: '로열 플러시!!', badge: 'ROYAL FLUSH', theme: 'electric' },
  { match: /스트레이트\s*플러시|스티플/, title: '스티플 작렬!!', badge: 'STRAIGHT FLUSH', theme: 'electric' },
  { match: /포카드/, title: '포카드!!', badge: 'FOUR OF A KIND', theme: 'gold' },
  { match: /풀하우스/, title: '풀하우스!!', badge: 'FULL HOUSE', theme: 'gold' },
];

export function resolvePokerBigHandCutin(
  handNameKo: string,
  winnerName: string,
  id: string | number
): DramaticCutinEvent | null {
  for (const item of BIG_POKER_HAND_PATTERNS) {
    if (item.match.test(handNameKo)) {
      return {
        id,
        title: item.title,
        subtitle: winnerName ? `${winnerName} · ${handNameKo}` : handNameKo,
        badge: item.badge,
        theme: item.theme,
        durationMs: 1120,
        shake: true,
      };
    }
  }
  return null;
}

export function resolvePokerAllInCutin(
  playerName: string,
  amount: number,
  id: string | number
): DramaticCutinEvent {
  return {
    id,
    title: 'ALL-IN!!',
    subtitle: amount > 0 ? `${playerName} · ${amount.toLocaleString()} 승부!` : `${playerName} 올인 선언!`,
    badge: '올인 승부',
    theme: 'gold',
    durationMs: 1000,
    shake: true,
  };
}

export function resolvePokerShowdownCutin(params: {
  id: string | number;
  wonByFold: boolean;
  winnerName: string;
  winnerHandNameKo: string;
  runnerUpHandNameKo?: string | null;
  heroWon: boolean;
  heroWasBehind?: boolean;
}): DramaticCutinEvent | null {
  if (params.wonByFold) return null;

  // Priority 1: Monster hand (Full house / Quads / Straight Flush / Royal Flush)
  const big = resolvePokerBigHandCutin(params.winnerHandNameKo, params.winnerName, params.id);
  if (big) return big;

  // Priority 2: Dramatic comeback win (hero trailed earlier OR winner beat a strong made hand)
  const strongBeat =
    Boolean(params.runnerUpHandNameKo) &&
    /스트레이트|플러시|풀하우스|트리플|트립스|투페어/.test(params.runnerUpHandNameKo ?? '');
  if (params.heroWasBehind || (params.heroWon && strongBeat)) {
    return {
      id: params.id,
      title: '역전승!!',
      subtitle: `${params.winnerName} · ${params.winnerHandNameKo}`,
      badge: 'COMEBACK',
      theme: 'electric',
      durationMs: 1080,
      shake: true,
    };
  }

  return null;
}

export function resolveBlackjackCutin(params: {
  id: string | number;
  kind: 'blackjack' | 'bust' | 'win' | 'double_win';
  actorName?: string;
  amount?: number;
}): DramaticCutinEvent | null {
  if (params.kind === 'blackjack') {
    return {
      id: params.id,
      title: 'BLACKJACK 21!',
      subtitle: params.actorName ? `${params.actorName} · 3:2 배당!` : '내추럴 블랙잭 달성!',
      badge: 'NATURAL 21',
      theme: 'gold',
      durationMs: 1120,
      shake: true,
    };
  }
  if (params.kind === 'bust') {
    return {
      id: params.id,
      title: 'BUST!',
      subtitle: params.actorName ? `${params.actorName} · 21 초과!` : '버스트 폭발!',
      badge: 'OVER 21',
      theme: 'crimson',
      durationMs: 950,
      shake: true,
    };
  }
  if (params.kind === 'double_win') {
    return {
      id: params.id,
      title: 'DOUBLE WIN!',
      subtitle:
        params.amount && params.amount > 0
          ? `더블 다운 성공! +${params.amount.toLocaleString()}`
          : '더블 다운 2배 승리!',
      badge: '×2 JACKPOT',
      theme: 'gold',
      durationMs: 1080,
      shake: true,
    };
  }
  return null;
}

export function resolveSeotdaCutin(params: {
  id: string | number;
  isRematch: boolean;
  rematchReasonKo?: string | null;
  winnerName?: string;
  handNameKo?: string;
  wonByFold?: boolean;
}): DramaticCutinEvent | null {
  if (params.isRematch) {
    const isMeong = /멍텅구리/.test(params.rematchReasonKo ?? '');
    return {
      id: params.id,
      title: isMeong ? '멍텅구리 구사!' : '구사! 재경기!',
      subtitle: params.rematchReasonKo ?? '판돈 유지 · 다시 섞습니다!',
      badge: 'REMATCH',
      theme: 'electric',
      durationMs: 1150,
      shake: true,
    };
  }

  if (params.wonByFold || !params.handNameKo) return null;
  const hand = params.handNameKo;
  const sub = params.winnerName ? `${params.winnerName} · ${hand}` : hand;

  if (/암행어사|어사/.test(hand)) {
    return {
      id: params.id,
      title: '어사출두!',
      subtitle: sub,
      badge: '암행어사',
      theme: 'ink',
      durationMs: 1150,
      shake: true,
    };
  }
  if (/땡잡이/.test(hand)) {
    return {
      id: params.id,
      title: '땡잡이!',
      subtitle: sub,
      badge: '특수 역전',
      theme: 'ink',
      durationMs: 1120,
      shake: true,
    };
  }
  if (/38\s*광땡/.test(hand)) {
    return {
      id: params.id,
      title: '38광땡!!',
      subtitle: sub,
      badge: '최강 족보',
      theme: 'ink',
      durationMs: 1200,
      shake: true,
    };
  }
  if (/광땡/.test(hand)) {
    return {
      id: params.id,
      title: `${hand}!!`,
      subtitle: params.winnerName ? `${params.winnerName} · 광땡 작렬!` : '광땡 작렬!',
      badge: 'GWANG',
      theme: 'ink',
      durationMs: 1140,
      shake: true,
    };
  }
  if (/장땡/.test(hand)) {
    return {
      id: params.id,
      title: '장땡!!',
      subtitle: sub,
      badge: '10·10 땡',
      theme: 'ink',
      durationMs: 1100,
      shake: true,
    };
  }

  return null;
}
