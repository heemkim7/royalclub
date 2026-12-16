import { compareHands } from './evaluator.ts';
import type { EvaluatedHand, PotSlice, PotWinResult } from './types.ts';

export interface PotCalculationResult {
  pots: PotSlice[];
  refunds: Record<string, number>;
}

/**
 * Computes ordered Main + Side pots from per-player total hand contributions.
 * Uncalled overbets by a single player are returned in `refunds`.
 */
export function calculateSidePots(
  contributions: Record<string, number>,
  foldedIds: Set<string>
): PotCalculationResult {
  const entries = Object.entries(contributions).filter(([, amt]) => amt > 0);
  if (entries.length === 0) {
    return { pots: [], refunds: {} };
  }

  const uniqueLevels = Array.from(new Set(entries.map(([, amt]) => amt))).sort((a, b) => a - b);
  const pots: PotSlice[] = [];
  const refunds: Record<string, number> = {};

  let prevLevel = 0;
  for (const level of uniqueLevels) {
    const delta = level - prevLevel;
    prevLevel = level;
    if (delta <= 0) continue;

    const contributors = entries.filter(([, amt]) => amt >= level).map(([id]) => id);
    const eligible = contributors.filter((id) => !foldedIds.has(id));
    const sliceAmount = delta * contributors.length;

    // Uncalled bet: only 1 player contributed at this tier and is not folded
    if (contributors.length === 1 && eligible.length === 1) {
      const id = contributors[0];
      refunds[id] = (refunds[id] ?? 0) + sliceAmount;
      continue;
    }

    if (eligible.length === 0) {
      // Edge case: shouldn't happen in normal play, attach to last pot if present
      if (pots.length > 0) {
        pots[pots.length - 1].amount += sliceAmount;
      }
      continue;
    }

    const lastPot = pots[pots.length - 1];
    const sameEligible =
      lastPot &&
      lastPot.eligiblePlayerIds.length === eligible.length &&
      lastPot.eligiblePlayerIds.every((id, idx) => id === eligible[idx]);

    if (sameEligible) {
      lastPot.amount += sliceAmount;
    } else {
      pots.push({
        amount: sliceAmount,
        eligiblePlayerIds: eligible,
      });
    }
  }

  return { pots, refunds };
}

/**
 * Distributes each pot slice to the highest-ranking eligible player(s).
 * Odd chips from split pots are awarded clockwise starting left of the dealer.
 */
export function distributePots(
  pots: PotSlice[],
  handsByPlayer: Record<string, EvaluatedHand>,
  playerSeatOrderClockwiseFromLeftOfDealer: string[]
): { payouts: Record<string, number>; results: PotWinResult[] } {
  const payouts: Record<string, number> = {};
  const results: PotWinResult[] = [];

  pots.forEach((pot, potIndex) => {
    const candidates = pot.eligiblePlayerIds.filter((id) => Boolean(handsByPlayer[id]));
    if (candidates.length === 0) return;

    let bestHand = handsByPlayer[candidates[0]];
    let winners = [candidates[0]];

    for (let i = 1; i < candidates.length; i++) {
      const id = candidates[i];
      const hand = handsByPlayer[id];
      const cmp = compareHands(hand, bestHand);
      if (cmp > 0) {
        bestHand = hand;
        winners = [id];
      } else if (cmp === 0) {
        winners.push(id);
      }
    }

    const orderedWinners = [...winners].sort((a, b) => {
      const ia = playerSeatOrderClockwiseFromLeftOfDealer.indexOf(a);
      const ib = playerSeatOrderClockwiseFromLeftOfDealer.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    const baseShare = Math.floor(pot.amount / orderedWinners.length);
    let remainder = pot.amount % orderedWinners.length;

    for (const wId of orderedWinners) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder--;
      payouts[wId] = (payouts[wId] ?? 0) + baseShare + extra;
    }

    results.push({
      potIndex,
      amount: pot.amount,
      winnerIds: orderedWinners,
      handNameKo: bestHand.nameKo,
      handDetailKo: bestHand.detailKo,
      bestFive: bestHand.bestFive,
    });
  });

  return { payouts, results };
}
