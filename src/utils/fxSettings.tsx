import React, { createContext, useCallback, useContext, useState } from 'react';

export type FxLevel = 'high' | 'normal' | 'off';

const FX_STORAGE_KEY = 'royalclub_fx_level';

export function loadSavedFxLevel(): FxLevel {
  if (typeof window === 'undefined') return 'high';
  try {
    const raw = window.localStorage.getItem(FX_STORAGE_KEY);
    if (raw === 'high' || raw === 'normal' || raw === 'off') return raw;
  } catch {
    // ignore storage errors
  }
  return 'high';
}

export function saveFxLevel(level: FxLevel): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FX_STORAGE_KEY, level);
  } catch {
    // ignore storage errors
  }
}

export function nextFxLevel(current: FxLevel): FxLevel {
  if (current === 'high') return 'normal';
  if (current === 'normal') return 'off';
  return 'high';
}

export function fxLevelLabelKo(level: FxLevel): string {
  switch (level) {
    case 'high':
      return '화려함';
    case 'normal':
      return '기본';
    case 'off':
      return '끄기';
  }
}

interface FxContextValue {
  fxLevel: FxLevel;
  setFxLevel: (level: FxLevel) => void;
  cycleFxLevel: () => void;
}

const FxContext = createContext<FxContextValue>({
  fxLevel: 'high',
  setFxLevel: () => {},
  cycleFxLevel: () => {},
});

export const FxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [fxLevel, setFxLevelState] = useState<FxLevel>(() => loadSavedFxLevel());

  const setFxLevel = useCallback((level: FxLevel) => {
    setFxLevelState(level);
    saveFxLevel(level);
  }, []);

  const cycleFxLevel = useCallback(() => {
    setFxLevelState((prev) => {
      const next = nextFxLevel(prev);
      saveFxLevel(next);
      return next;
    });
  }, []);

  return (
    <FxContext.Provider value={{ fxLevel, setFxLevel, cycleFxLevel }}>
      {children}
    </FxContext.Provider>
  );
};

export function useFxLevel(): FxContextValue {
  return useContext(FxContext);
}

interface FxToggleButtonProps {
  tone?: 'emerald' | 'crimson';
  className?: string;
}

export const FxToggleButton: React.FC<FxToggleButtonProps> = ({
  tone = 'emerald',
  className = '',
}) => {
  const { fxLevel, cycleFxLevel } = useFxLevel();
  const label = fxLevelLabelKo(fxLevel);

  const surfaceCls =
    tone === 'crimson'
      ? fxLevel === 'high'
        ? 'border-[#F59E0B]/60 bg-[#3B160B]/90 text-[#FDE68A]'
        : fxLevel === 'normal'
          ? 'border-white/20 bg-[#200C10] text-[#E8D8DC]'
          : 'border-white/10 bg-[#17090C] text-[#9E848A]'
      : fxLevel === 'high'
        ? 'border-[#D4AF37]/60 bg-[#261B07]/90 text-[#FFF0B5]'
        : fxLevel === 'normal'
          ? 'border-white/20 bg-[#0E1B16] text-[#D4DDD8]'
          : 'border-white/10 bg-[#0A1410] text-[#7D8C84]';

  return (
    <button
      type="button"
      data-fx-toggle="true"
      data-fx-level={fxLevel}
      onClick={cycleFxLevel}
      aria-label={`연출 강도: ${label} (클릭하여 변경)`}
      title="연출 강도 전환: 화려함 → 기본 → 끄기"
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 short:py-1 short:px-1.5 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap hover:brightness-110 active:scale-95 ${surfaceCls} ${className}`}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        {fxLevel === 'high' ? '✦' : fxLevel === 'normal' ? '◐' : '○'}
      </span>
      <span className="hidden sm:inline">연출: {label}</span>
      <span className="sm:hidden">{label}</span>
    </button>
  );
};
