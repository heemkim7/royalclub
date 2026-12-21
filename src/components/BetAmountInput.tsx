import React, { useEffect, useRef, useState } from 'react';
import { commitBetDraft, sanitizeBetDraft } from '../utils/betAmountDraft';

interface BetAmountInputProps {
  value: number;
  min: number;
  max: number;
  onCommit: (amount: number) => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

export const BetAmountInput: React.FC<BetAmountInputProps> = ({
  value,
  min,
  max,
  onCommit,
  ariaLabel = '베팅 금액',
  className = '',
  disabled = false,
}) => {
  const [draft, setDraft] = useState(String(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(String(value));
  }, [value]);

  const commit = () => {
    const next = commitBetDraft(draft, min, max);
    setDraft(String(next));
    onCommit(next);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      aria-label={ariaLabel}
      data-bet-amount-input="true"
      disabled={disabled}
      value={draft}
      onFocus={(e) => {
        focusedRef.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const next = sanitizeBetDraft(e.target.value);
        setDraft(next);
        if (!next) return;
        const parsed = Number(next);
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
};
