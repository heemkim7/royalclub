import type { Card, EvaluatedHand, HandCategory, Rank, Suit } from './types.ts';

const SUITS: Suit[] = ['s', 'h', 'd', 'c'];
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function rankToLabel(rank: Rank): string {
  switch (rank) {
    case 14: return 'A';
    case 13: return 'K';
    case 12: return 'Q';
    case 11: return 'J';
    default: return String(rank);
  }
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], randomInt?: (maxExclusive: number) => number): Card[] {
  const copy = deck.map((c) => ({ ...c }));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt ? randomInt(i + 1) : Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function compareScores(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function compareHands(a: EvaluatedHand, b: EvaluatedHand): number {
  return compareScores(a.score, b.score);
}

const CATEGORY_NAMES_KO: Record<HandCategory, string> = {
  9: '로열 플러시',
  8: '스트레이트 플러시',
  7: '포카드',
  6: '풀하우스',
  5: '플러시',
  4: '스트레이트',
  3: '트리플',
  2: '투페어',
  1: '원페어',
  0: '하이카드',
};

function getStraightHigh(sortedDescRanks: number[]): number | null {
  // Assumes 5 unique descending ranks
  if (sortedDescRanks.length !== 5) return null;
  if (sortedDescRanks[0] - sortedDescRanks[4] === 4) {
    return sortedDescRanks[0];
  }
  // Wheel straight: A-5-4-3-2 => [14, 5, 4, 3, 2]
  if (
    sortedDescRanks[0] === 14 &&
    sortedDescRanks[1] === 5 &&
    sortedDescRanks[2] === 4 &&
    sortedDescRanks[3] === 3 &&
    sortedDescRanks[4] === 2
  ) {
    return 5;
  }
  return null;
}

export function evaluate5CardHand(cards: Card[]): EvaluatedHand {
  if (cards.length !== 5) {
    throw new Error(`Expected 5 cards, got ${cards.length}`);
  }

  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  const counts = new Map<Rank, number>();
  for (const c of sorted) {
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  }

  // Group by [count desc, rank desc]
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const uniqueRanksDesc = groups.map((g) => g[0]);
  const straightHigh = groups.length === 5 ? getStraightHigh(sorted.map((c) => c.rank)) : null;

  let category: HandCategory = 0;
  let score: number[] = [];
  let detailKo = '';

  if (isFlush && straightHigh !== null) {
    if (straightHigh === 14) {
      category = 9;
      score = [9, 14];
      detailKo = 'A-K-Q-J-10';
    } else {
      category = 8;
      score = [8, straightHigh];
      detailKo = `${rankToLabel(straightHigh as Rank)} 하이`;
    }
  } else if (groups[0][1] === 4) {
    category = 7;
    const quad = groups[0][0];
    const kicker = groups[1][0];
    score = [7, quad, kicker];
    detailKo = `${rankToLabel(quad)} 포카드`;
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 6;
    const trips = groups[0][0];
    const pair = groups[1][0];
    score = [6, trips, pair];
    detailKo = `${rankToLabel(trips)}, ${rankToLabel(pair)} 풀하우스`;
  } else if (isFlush) {
    category = 5;
    const ranks = sorted.map((c) => c.rank);
    score = [5, ...ranks];
    detailKo = `${rankToLabel(ranks[0])} 하이`;
  } else if (straightHigh !== null) {
    category = 4;
    score = [4, straightHigh];
    detailKo = `${rankToLabel(straightHigh as Rank)} 하이`;
  } else if (groups[0][1] === 3) {
    category = 3;
    const trips = groups[0][0];
    const k1 = groups[1][0];
    const k2 = groups[2][0];
    score = [3, trips, k1, k2];
    detailKo = `${rankToLabel(trips)} 트리플`;
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 2;
    const p1 = groups[0][0];
    const p2 = groups[1][0];
    const kicker = groups[2][0];
    score = [2, p1, p2, kicker];
    detailKo = `${rankToLabel(p1)}, ${rankToLabel(p2)}`;
  } else if (groups[0][1] === 2) {
    category = 1;
    const pair = groups[0][0];
    const kickers = uniqueRanksDesc.slice(1);
    score = [1, pair, ...kickers];
    detailKo = `${rankToLabel(pair)} 원페어`;
  } else {
    category = 0;
    const ranks = sorted.map((c) => c.rank);
    score = [0, ...ranks];
    detailKo = `${rankToLabel(ranks[0])} 하이`;
  }

  return {
    category,
    nameKo: CATEGORY_NAMES_KO[category],
    detailKo,
    score,
    bestFive: sorted,
  };
}

export function evaluateBestHand(cards: Card[]): EvaluatedHand {
  if (cards.length < 5) {
    throw new Error(`Need at least 5 cards to evaluate, got ${cards.length}`);
  }
  if (cards.length === 5) {
    return evaluate5CardHand(cards);
  }

  let best: EvaluatedHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluate5CardHand([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || compareHands(candidate, best) > 0) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best!;
}

export function evaluateLiveHint(holeCards: Card[], communityCards: Card[]): string | null {
  if (holeCards.length < 2) return null;
  const combined = [...holeCards, ...communityCards];
  if (combined.length >= 5) {
    const best = evaluateBestHand(combined);
    if (best.category === 9) return '로열 플러시';
    if (best.category === 1 || best.category === 3 || best.category === 6 || best.category === 7) {
      return `${best.nameKo} (${best.detailKo.split(' ')[0]})`;
    }
    return `${best.nameKo} · ${best.detailKo}`;
  }

  const [c1, c2] = holeCards;
  if (c1.rank === c2.rank) {
    return `포켓 페어 (${rankToLabel(c1.rank)})`;
  }
  const high = Math.max(c1.rank, c2.rank) as Rank;
  const suited = c1.suit === c2.suit;
  const connected = Math.abs(c1.rank - c2.rank) === 1;
  if (suited && connected) return `${rankToLabel(high)} 하이 · 수티드 커넥터`;
  if (suited) return `${rankToLabel(high)} 하이 · 수티드`;
  return `${rankToLabel(high)} 하이`;
}
