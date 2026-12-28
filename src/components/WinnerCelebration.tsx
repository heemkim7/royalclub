import React, { useEffect, useRef } from 'react';
import { useFxLevel } from '../utils/fxSettings';
import { usePrefersReducedMotion } from '../hooks/useTableCosmetics';

export interface CelebrationOrigin {
  xPct: number;
  yPct: number;
  hero: boolean;
}

export const WinnerCelebration: React.FC<{
  burstKey: string;
  origins: CelebrationOrigin[];
  heroWin: boolean;
}> = ({ burstKey, origins, heroWin }) => {
  const { fxLevel } = useFxLevel();
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!burstKey || origins.length === 0 || fxLevel === 'off' || reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const heavy = fxLevel === 'high';
    const particles = origins.flatMap((origin) => {
      const count = origin.hero ? (heavy ? 46 : 22) : heavy ? 28 : 14;
      const ox = (origin.xPct / 100) * w;
      const oy = (origin.yPct / 100) * h;
      return Array.from({ length: count }).map((_, i) => {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 1.4 + Math.random() * (origin.hero ? 3.4 : 2.4);
        return {
          x: ox,
          y: oy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          life: 1,
          decay: 0.012 + Math.random() * 0.01,
          size: 2.4 + Math.random() * 3.2,
          gold: Math.random() > 0.28,
        };
      });
    });

    const shower = heroWin
      ? Array.from({ length: heavy ? 36 : 16 }).map(() => ({
          x: Math.random() * w,
          y: -10 - Math.random() * h * 0.35,
          vy: 1.6 + Math.random() * 2.4,
          vx: (Math.random() - 0.5) * 0.8,
          size: 2 + Math.random() * 2.5,
        }))
      : [];

    let start = performance.now();
    let raf = 0;
    let waiting = Boolean(document.querySelector('[data-dramatic-overlay="true"]'));
    const tick = (now: number) => {
      if (waiting) {
        if (document.querySelector('[data-dramatic-overlay="true"]')) {
          raf = requestAnimationFrame(tick);
          return;
        }
        waiting = false;
        start = now;
      }
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      const glow = Math.max(0, 1 - elapsed / 1400);
      for (const origin of origins) {
        const ox = (origin.xPct / 100) * w;
        const oy = (origin.yPct / 100) * h;
        const radius = 28 + (1 - glow) * (origin.hero ? 90 : 64);
        const grad = ctx.createRadialGradient(ox, oy, 4, ox, oy, radius);
        grad.addColorStop(0, `rgba(255, 226, 140, ${0.62 * glow})`);
        grad.addColorStop(1, 'rgba(255, 196, 66, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.035;
        p.life -= p.decay;
        if (p.life <= 0) continue;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.gold ? '#F5D76E' : '#FFF6DC';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const flake of shower) {
        flake.y += flake.vy;
        flake.x += flake.vx;
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 2200);
        ctx.fillStyle = '#F8E7A8';
        ctx.fillRect(flake.x, flake.y, flake.size, flake.size * 1.6);
      }
      ctx.globalAlpha = 1;

      if (elapsed < 3200) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [burstKey, origins, heroWin, fxLevel, reduced]);

  if (!burstKey || fxLevel === 'off' || reduced) return null;

  return (
    <canvas
      ref={canvasRef}
      data-winner-celebration="true"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[26]"
    />
  );
};
