export interface AudioVolumes {
  master: number;
  voice: number;
  sfx: number;
  lounge: number;
}

export const AUDIO_VOLUME_STORAGE_KEY = 'royalclub_audio_volumes';

export const DEFAULT_AUDIO_VOLUMES: AudioVolumes = {
  master: 0.92,
  voice: 1,
  sfx: 1,
  lounge: 1,
};

const VOICE_PAN_MAX = 0.12;
const TARGET_VOICE_RMS = 0.11;
const MIN_VOICE_GAIN = 0.55;
const MAX_VOICE_GAIN = 1.45;

export function clampVolume01(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_VOLUMES.master;
  return Math.max(0, Math.min(1, value));
}

export function percentToVolume(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return clampVolume01(percent / 100);
}

export function volumeToPercent(volume: number): number {
  return Math.round(clampVolume01(volume) * 100);
}

function readChannel(raw: unknown, fallback: number): number {
  return typeof raw === 'number' ? clampVolume01(raw) : fallback;
}

export function parseAudioVolumes(raw: string | null | undefined): AudioVolumes {
  if (!raw) return { ...DEFAULT_AUDIO_VOLUMES };
  try {
    const parsed = JSON.parse(raw) as Partial<AudioVolumes>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_AUDIO_VOLUMES };
    return {
      master: readChannel(parsed.master, DEFAULT_AUDIO_VOLUMES.master),
      voice: readChannel(parsed.voice, DEFAULT_AUDIO_VOLUMES.voice),
      sfx: readChannel(parsed.sfx, DEFAULT_AUDIO_VOLUMES.sfx),
      lounge: readChannel(parsed.lounge, DEFAULT_AUDIO_VOLUMES.lounge),
    };
  } catch {
    return { ...DEFAULT_AUDIO_VOLUMES };
  }
}

export function serializeAudioVolumes(volumes: AudioVolumes): string {
  return JSON.stringify({
    master: clampVolume01(volumes.master),
    voice: clampVolume01(volumes.voice),
    sfx: clampVolume01(volumes.sfx),
    lounge: clampVolume01(volumes.lounge),
  });
}

export function loadAudioVolumes(): AudioVolumes {
  if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_VOLUMES };
  try {
    return parseAudioVolumes(window.localStorage.getItem(AUDIO_VOLUME_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_AUDIO_VOLUMES };
  }
}

export function saveAudioVolumes(volumes: AudioVolumes): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_VOLUME_STORAGE_KEY, serializeAudioVolumes(volumes));
  } catch {
    // ignore storage errors
  }
}

export function computeSampleRms(samples: ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

export function computeBufferRms(buffer: AudioBuffer): number {
  const channels = Math.max(1, buffer.numberOfChannels);
  let sum = 0;
  let count = 0;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const v = data[i] ?? 0;
      sum += v * v;
      count += 1;
    }
  }
  if (count === 0) return 0;
  return Math.sqrt(sum / count);
}

export function loudnessCompensationGain(rms: number, targetRms = TARGET_VOICE_RMS): number {
  if (!Number.isFinite(rms) || rms <= 0.0008) return 1;
  const raw = targetRms / rms;
  return Math.max(MIN_VOICE_GAIN, Math.min(MAX_VOICE_GAIN, raw));
}

/**
 * Dealer voice stays nearly centered so seat position never swings perceived loudness.
 */
export function screenXToVoicePan(xPercent: number): number {
  if (!Number.isFinite(xPercent)) return 0;
  const normalized = (xPercent - 50) / 50;
  const scaled = normalized * VOICE_PAN_MAX;
  return Math.max(-VOICE_PAN_MAX, Math.min(VOICE_PAN_MAX, Number(scaled.toFixed(3))));
}

export function applyVoicePanFromSfxPan(sfxPan: number): number {
  if (!Number.isFinite(sfxPan)) return 0;
  const scaled = (sfxPan / 0.75) * VOICE_PAN_MAX;
  return Math.max(-VOICE_PAN_MAX, Math.min(VOICE_PAN_MAX, Number(scaled.toFixed(3))));
}
