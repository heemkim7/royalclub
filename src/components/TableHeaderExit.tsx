import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { shouldConfirmTableExit } from '../utils/tableUxLogic';

interface TableHeaderExitProps {
  onLeave: () => void;
  seated: boolean;
  handInProgress: boolean;
  tone?: 'emerald' | 'crimson';
}

export const TableHeaderExit: React.FC<TableHeaderExitProps> = ({
  onLeave,
  seated,
  handInProgress,
  tone = 'emerald',
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const needsConfirm = shouldConfirmTableExit({ seated, handInProgress });

  const surface =
    tone === 'crimson'
      ? 'border-rose-300/35 bg-[#2A1014] text-rose-100 hover:bg-[#3A161C]'
      : 'border-white/15 bg-[#0E1B16] text-[#F5E0A3] hover:bg-white/10';

  const requestLeave = () => {
    if (needsConfirm) {
      setConfirmOpen(true);
      return;
    }
    onLeave();
  };

  return (
    <>
      <button
        type="button"
        data-exit-lobby="true"
        onClick={requestLeave}
        aria-label="나가기"
        title="로비로 나가기"
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 short:py-1 short:px-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors ${surface}`}
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span>나가기</span>
      </button>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-confirm-title"
        >
          <div className="w-full max-w-xs rounded-2xl border border-[#D4AF37]/40 bg-[#101814] p-4 shadow-2xl">
            <h2 id="exit-confirm-title" className="text-sm font-extrabold text-[#FFF4D2]">
              진행 중인 판에서 나갈까요?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#C9D4CE]">
              지금 나가면 좌석에서 일어나 로비로 돌아갑니다.
            </p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#D4DDD8] hover:bg-white/10"
              >
                계속하기
              </button>
              <button
                type="button"
                data-exit-confirm="true"
                onClick={() => {
                  setConfirmOpen(false);
                  onLeave();
                }}
                className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C]"
              >
                나가기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
