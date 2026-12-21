import { useEffect, useRef, useState } from 'react';
import type { ThrowPropId } from '../utils/tableUxLogic';
import {
  applyWinStreakUpdate,
  isBigHandFinisher,
} from '../utils/tableUxLogic';
import { useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';

export interface LiveThrowEvent {
  id: string;
  playerId: string;
  fromSeatIndex: number;
  targetSeatIndex: number;
  propId: ThrowPropId;
  timestamp: number;
}

export interface MuckFlight {
  id: string;
  fromX: number;
  fromY: number;
  kind: 'card' | 'hwatu';
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return reduced;
}

export function useWinStreaks(
  handKey: string | number,
  settled: boolean,
  winnerIds: string[],
  participantIds: string[]
): Record<string, number> {
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  const lastKeyRef = useRef<string>('');
  const winnerKey = winnerIds.slice().sort().join(',');
  const participantKey = participantIds.slice().sort().join(',');

  useEffect(() => {
    if (!settled) return;
    const key = `${handKey}:${winnerKey}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;
    setStreaks((prev) =>
      applyWinStreakUpdate(prev, winnerKey ? winnerKey.split(',') : [], participantKey ? participantKey.split(',') : [])
    );
  }, [handKey, settled, winnerKey, participantKey]);

  return streaks;
}

export function useRiffleShuffle(handNumber: number, enabled: boolean): boolean {
  const [active, setActive] = useState(false);
  const prevHandRef = useRef(handNumber);

  useEffect(() => {
    if (handNumber > prevHandRef.current && handNumber >= 1) {
      prevHandRef.current = handNumber;
      if (!enabled) return;
      setActive(true);
      pokerSound.playRiffleShuffle();
      const t = window.setTimeout(() => setActive(false), 640);
      return () => window.clearTimeout(t);
    }
    prevHandRef.current = handNumber;
  }, [handNumber, enabled]);

  return active;
}

export function useFoldMuck(
  seats: Array<{ folded?: boolean } | null>,
  getAnchor: (seatIndex: number) => { x: number; y: number },
  kind: 'card' | 'hwatu',
  enabled: boolean
): MuckFlight[] {
  const [flights, setFlights] = useState<MuckFlight[]>([]);
  const prevFoldedRef = useRef<boolean[]>([]);
  const foldedKey = seats.map((s) => (s?.folded ? '1' : '0')).join('');

  useEffect(() => {
    const nextFlags = foldedKey.split('').map((ch) => ch === '1');
    const spawned: MuckFlight[] = [];
    nextFlags.forEach((folded, idx) => {
      if (folded && !prevFoldedRef.current[idx] && enabled) {
        const from = getAnchor(idx);
        spawned.push({
          id: `muck-${idx}-${Date.now()}`,
          fromX: from.x,
          fromY: from.y,
          kind,
        });
      }
    });
    prevFoldedRef.current = nextFlags;
    if (spawned.length === 0) return;
    pokerSound.playFoldMuck();
    setFlights((prev) => [...prev, ...spawned]);
    const t = window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => !spawned.some((s) => s.id === f.id)));
    }, 720);
    return () => window.clearTimeout(t);
  }, [foldedKey, getAnchor, kind, enabled]);

  return flights;
}

export function useBigHandFinisher(
  triggerKey: string | number | null,
  handNameKo: string | null | undefined,
  extras?: { blackjack?: boolean; allInComeback?: boolean }
): number {
  const { fxLevel } = useFxLevel();
  const reduced = usePrefersReducedMotion();
  const [burstKey, setBurstKey] = useState(0);
  const lastRef = useRef<string>('');

  useEffect(() => {
    if (triggerKey == null || fxLevel === 'off' || reduced) return;
    if (!isBigHandFinisher({ handNameKo, blackjack: extras?.blackjack, allInComeback: extras?.allInComeback })) {
      return;
    }
    const key = `${triggerKey}:${handNameKo ?? ''}:${extras?.blackjack ? 1 : 0}:${extras?.allInComeback ? 1 : 0}`;
    if (lastRef.current === key) return;
    lastRef.current = key;
    setBurstKey((n) => n + 1);
  }, [triggerKey, handNameKo, extras?.blackjack, extras?.allInComeback, fxLevel, reduced]);

  return burstKey;
}

export function useDealerTipOffer(heroWon: boolean, handKey: string | number): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!heroWon) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 5200);
    return () => window.clearTimeout(t);
  }, [heroWon, handKey]);
  return visible;
}

export function useIncomingThrows(
  lastThrow: LiveThrowEvent | null
): { throws: LiveThrowEvent[]; shakenSeat: number | null } {
  const [throws, setThrows] = useState<LiveThrowEvent[]>([]);
  const [shakenSeat, setShakenSeat] = useState<number | null>(null);

  useEffect(() => {
    if (!lastThrow) return;
    setThrows((prev) => [...prev.slice(-6), lastThrow]);
    pokerSound.playThrowProp(lastThrow.propId);
    setShakenSeat(lastThrow.targetSeatIndex);
    const clearThrow = window.setTimeout(() => {
      setThrows((prev) => prev.filter((t) => t.id !== lastThrow.id));
    }, 1100);
    const clearShake = window.setTimeout(() => setShakenSeat(null), 420);
    return () => {
      window.clearTimeout(clearThrow);
      window.clearTimeout(clearShake);
    };
  }, [lastThrow]);

  return { throws, shakenSeat };
}

