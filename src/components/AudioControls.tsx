import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  percentToVolume,
  volumeToPercent,
  type AudioVolumes,
} from '../utils/audioMix';
import { pokerSound } from '../utils/sound';

interface VolumeSliderRowProps {
  id: string;
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}

const VolumeSliderRow: React.FC<VolumeSliderRowProps> = ({
  id,
  label,
  value,
  disabled = false,
  onChange,
}) => {
  const pct = volumeToPercent(value);
  return (
    <label className="flex flex-col gap-1" htmlFor={id}>
      <span className="flex items-center justify-between text-[11px] font-semibold text-[#D4DDD8]">
        <span>{label}</span>
        <span className="font-mono-num text-[#F5E0A3]">{pct}%</span>
      </span>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        disabled={disabled}
        aria-label={`${label} ${pct}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        onChange={(e) => onChange(percentToVolume(Number(e.target.value)))}
        className="poker-slider h-6 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
      />
    </label>
  );
};

export const AudioVolumePanel: React.FC<{
  muted: boolean;
  onToggleMuted?: () => void;
  compact?: boolean;
}> = ({ muted, onToggleMuted, compact = false }) => {
  const [volumes, setVolumes] = useState<AudioVolumes>(() => pokerSound.getVolumes());

  const update = (channel: keyof AudioVolumes, next: number) => {
    pokerSound.unlock();
    pokerSound.setChannelVolume(channel, next);
    setVolumes(pokerSound.getVolumes());
  };

  return (
    <div
      data-audio-volume-panel="true"
      className={`flex flex-col gap-2.5 ${compact ? '' : 'rounded-lg border border-white/10 bg-[#08120E] px-3 py-3'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#F5E0A3]">볼륨 조절</span>
        {onToggleMuted && (
          <button
            type="button"
            onClick={onToggleMuted}
            className="rounded-md border border-white/15 bg-black/30 px-2 py-0.5 text-[11px] font-semibold text-[#D4DDD8] hover:bg-white/10"
          >
            {muted ? '음소거 해제' : '음소거'}
          </button>
        )}
      </div>
      <VolumeSliderRow
        id="audio-master-volume"
        label="마스터"
        value={volumes.master}
        disabled={muted}
        onChange={(v) => update('master', v)}
      />
      <VolumeSliderRow
        id="audio-voice-volume"
        label="딜러 보이스"
        value={volumes.voice}
        disabled={muted}
        onChange={(v) => update('voice', v)}
      />
      <VolumeSliderRow
        id="audio-sfx-volume"
        label="효과음"
        value={volumes.sfx}
        disabled={muted}
        onChange={(v) => update('sfx', v)}
      />
      <VolumeSliderRow
        id="audio-lounge-volume"
        label="라운지"
        value={volumes.lounge}
        disabled={muted}
        onChange={(v) => update('lounge', v)}
      />
    </div>
  );
};

export const AudioControlButton: React.FC<{
  muted: boolean;
  onToggleMuted: () => void;
  tone?: 'emerald' | 'crimson';
}> = ({ muted, onToggleMuted, tone = 'emerald' }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const surface =
    tone === 'crimson'
      ? 'border-white/15 bg-[#200C10] text-[#E8D8DC] hover:bg-white/10'
      : 'border-white/15 bg-[#0E1B16] text-[#D4DDD8] hover:bg-white/10';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-audio-control="true"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="볼륨 조절"
        title="볼륨 조절"
        onClick={() => {
          pokerSound.unlock();
          setOpen((v) => !v);
        }}
        className={`rounded-lg border p-1.5 short:p-1 transition-colors ${surface}`}
      >
        {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="볼륨 조절"
          className="absolute right-0 top-[calc(100%+6px)] z-[60] w-[min(232px,calc(100vw-24px))] rounded-xl border border-[#D4AF37]/35 bg-[#0B1612]/96 p-3 shadow-[0_16px_36px_rgba(0,0,0,0.55)]"
        >
          <AudioVolumePanel muted={muted} onToggleMuted={onToggleMuted} compact />
        </div>
      )}
    </div>
  );
};
