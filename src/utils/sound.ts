import type { ActionKind } from '../poker/types';
import {
  applyVoicePanFromSfxPan,
  clampVolume01,
  computeBufferRms,
  loadAudioVolumes,
  loudnessCompensationGain,
  saveAudioVolumes,
  type AudioVolumes,
} from './audioMix';

/** Typecast dealer-voice clips served from /audio/voice/<key>.mp3 (mono 44.1kHz MP3, trimmed + loudness matched). */
export type VoiceKey =
  | 'check' | 'call' | 'bet' | 'raise' | 'allin' | 'fold' | 'die'
  | 'go' | 'stop' | 'hit' | 'stand' | 'blackjack' | 'bust'
  | 'gwangttaeng' | 'jangttaeng' | 'ttaeng';

export const VOICE_KEYS: readonly VoiceKey[] = [
  'check', 'call', 'bet', 'raise', 'allin', 'fold', 'die',
  'go', 'stop', 'hit', 'stand', 'blackjack', 'bust',
  'gwangttaeng', 'jangttaeng', 'ttaeng',
];

const VOICE_PATH = '/audio/voice/';

/** Legacy English phrases that now map onto recorded clips (never sent to speechSynthesis). */
const PHRASE_TO_VOICE: Record<string, VoiceKey> = {
  'Check.': 'check', 'Call.': 'call', 'Bet.': 'bet', 'Raise.': 'raise',
  'All in!': 'allin', 'Fold.': 'fold', 'Go!': 'go', 'Stop!': 'stop',
};

class PokerSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private dryWetBus: GainNode | null = null;
  private volumes: AudioVolumes = loadAudioVolumes();
  private voiceClipGain = new Map<VoiceKey, number>();
  private cachedEnglishVoice: SpeechSynthesisVoice | null = null;
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private lastHeroSpeechAt = 0;
  private delayedVoiceTimer: ReturnType<typeof setTimeout> | null = null;
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private speechPrimed = false;
  private audioUnlocked = false;
  private voiceBuffers = new Map<VoiceKey, AudioBuffer>();
  private voiceLoading = new Map<VoiceKey, Promise<AudioBuffer | null>>();
  private voiceFailed = new Set<VoiceKey>();
  private voicePreloadStarted = false;
  private currentVoice: { source: AudioBufferSourceNode; gain: GainNode; endsAt: number } | null = null;

  private _muted = false;
  public voiceEnabled = true;

  private loungeEnabled = false;
  private loungeGain: GainNode | null = null;
  private loungeSource: AudioBufferSourceNode | null = null;
  private loungeClinkTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly loungeStorageKey = 'royalclub_lounge_audio';

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (val) this.stopVoice();
    this.applyMasterGain();
    this.syncLoungeAmbienceState();
  }

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.loungeEnabled = window.localStorage.getItem(this.loungeStorageKey) === '1';
      } catch {
        this.loungeEnabled = false;
      }
      if ('speechSynthesis' in window) {
        this.refreshVoices();
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          this.refreshVoices();
        });
      }
    }
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;

      const preferredNames = [
        'Google US English',
        'Microsoft Aria Online (Natural)',
        'Microsoft Jenny Online (Natural)',
        'Microsoft Ava Online (Natural)',
        'Microsoft Michelle Online (Natural)',
        'Samantha',
        'Ava',
        'Allison',
        'Victoria',
        'Google UK English Female',
        'Serena',
        'Karen',
        'Tessa',
        'Moira',
        'Fiona',
        'Kate',
        'Susan',
        'Veena',
        'Microsoft Aria',
        'Microsoft Jenny',
        'Microsoft Zira',
      ];

      const englishVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
      if (englishVoices.length === 0) return;

      for (const name of preferredNames) {
        const match = englishVoices.find((v) => v.name.includes(name));
        if (match) {
          this.cachedEnglishVoice = match;
          return;
        }
      }

      const maleOrRoboticPattern =
        /\b(david|mark|guy|alex|daniel|aaron|arthur|christopher|eric|ryan|steffan|thomas|george|fred|ralph|albert|bruce|male|espeak|mbrola|festival)\b/i;
      const femaleHintPattern =
        /\b(female|woman|girl|samantha|victoria|karen|aria|jenny|zira|susan|ava|allison|serena|moira|tessa|fiona|kate|natural|neural)\b/i;

      const femaleEnglish = englishVoices.find(
        (v) => femaleHintPattern.test(v.name) && !maleOrRoboticPattern.test(v.name)
      );
      if (femaleEnglish) {
        this.cachedEnglishVoice = femaleEnglish;
        return;
      }

      const nonMaleUs = englishVoices.find(
        (v) => v.lang.toLowerCase() === 'en-us' && !maleOrRoboticPattern.test(v.name)
      );
      const nonMaleAny = englishVoices.find((v) => !maleOrRoboticPattern.test(v.name));
      this.cachedEnglishVoice = nonMaleUs ?? nonMaleAny ?? englishVoices[0];
    } catch {
      // ignore voice enumeration errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        const comp = this.ctx.createDynamicsCompressor();
        // Compressor stays on the SFX bus only so chip/card hits cannot pump dealer voice.
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(comp);
        comp.connect(this.masterGain);

        this.voiceGain = this.ctx.createGain();
        this.voiceGain.connect(this.masterGain);
        this.applyChannelGains();

        // Shared dry+wet velvet casino room reverb bus (0 external assets)
        this.dryWetBus = this.ctx.createGain();
        this.dryWetBus.gain.value = 1.0;
        this.dryWetBus.connect(this.sfxGain);

        try {
          const convolver = this.ctx.createConvolver();
          const irDuration = 0.42;
          const irLength = Math.floor(this.ctx.sampleRate * irDuration);
          const irBuffer = this.ctx.createBuffer(2, irLength, this.ctx.sampleRate);
          for (let ch = 0; ch < 2; ch++) {
            const channel = irBuffer.getChannelData(ch);
            let prev = 0;
            for (let i = 0; i < irLength; i++) {
              const t = i / irLength;
              const env = Math.pow(1 - t, 3.1);
              // Slightly smoothed noise gives warm velvet table/booth acoustics rather than metallic hiss
              const white = Math.random() * 2 - 1;
              prev = prev * 0.42 + white * 0.58;
              channel[i] = prev * env * (i < 160 ? i / 160 : 1);
            }
          }
          convolver.buffer = irBuffer;

          this.reverbBus = this.ctx.createGain();
          this.reverbBus.gain.value = 0.28;
          const reverbLpf = this.ctx.createBiquadFilter();
          reverbLpf.type = 'lowpass';
          reverbLpf.frequency.value = 2600;

          this.dryWetBus.connect(convolver);
          convolver.connect(reverbLpf);
          reverbLpf.connect(this.reverbBus);
          this.reverbBus.connect(this.sfxGain);
        } catch {
          this.reverbBus = null;
        }
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // iOS Safari requires starting a silent buffer inside a direct user gesture to unmute WebAudio
      if (!this.audioUnlocked || ctx.state === 'suspended') {
        try {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
          this.audioUnlocked = true;
        } catch {
          // ignore silent buffer unlock failure
        }
      }
    }

    this.preloadVoices();
    this.refreshVoices();

    // Mobile Safari / Chrome require priming speechSynthesis inside a direct user tap before async AI turns can speak
    if (!this.speechPrimed && !this.muted && this.voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) {
          synth.resume();
        }
        if (!synth.speaking && !synth.pending) {
          const primer = new SpeechSynthesisUtterance(' ');
          primer.lang = this.cachedEnglishVoice?.lang || 'en-US';
          if (this.cachedEnglishVoice) {
            primer.voice = this.cachedEnglishVoice;
          }
          primer.volume = 0;
          primer.rate = 2;
          this.activeUtterances.add(primer);
          const cleanup = () => this.activeUtterances.delete(primer);
          primer.onend = cleanup;
          primer.onerror = cleanup;
          synth.speak(primer);
        }
        this.speechPrimed = true;
      } catch {
        // ignore speech priming errors
      }
    }
  }

  private getOutput(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.dryWetBus ?? this.sfxGain ?? this.masterGain ?? ctx.destination;
  }

  private getPannedOutput(pan = 0): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const base = this.dryWetBus ?? this.sfxGain ?? this.masterGain ?? ctx.destination;
    const clampedPan = Math.max(-0.75, Math.min(0.75, pan));
    if (Math.abs(clampedPan) < 0.02 || typeof ctx.createStereoPanner !== 'function') {
      return base;
    }
    try {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
      panner.connect(base);
      return panner;
    } catch {
      return base;
    }
  }

  /** Fetch + decode every dealer clip once (called on first user audio unlock). */
  public preloadVoices(): void {
    if (this.voicePreloadStarted) return;
    if (!this.ensureContext()) return;
    this.voicePreloadStarted = true;
    VOICE_KEYS.forEach((key) => {
      void this.loadVoice(key);
    });
  }

  private loadVoice(key: VoiceKey): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.voiceLoading.get(key);
    if (pending) return pending;
    const ctx = this.ensureContext();
    if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);
    const job = fetch(VOICE_PATH + key + '.mp3?v=2')
      .then((res) => {
        if (!res.ok) throw new Error('voice ' + key + ' HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(
        (data) =>
          new Promise<AudioBuffer>((resolve, reject) => {
            // callback form keeps old Safari working
            ctx.decodeAudioData(data, resolve, reject);
          })
      )
      .then((buf) => {
        this.voiceBuffers.set(key, buf);
        this.voiceClipGain.set(key, loudnessCompensationGain(computeBufferRms(buf)));
        this.voiceFailed.delete(key);
        return buf;
      })
      .catch(() => {
        this.voiceFailed.add(key);
        return null;
      })
      .finally(() => {
        this.voiceLoading.delete(key);
      });
    this.voiceLoading.set(key, job);
    return job;
  }

  /** Quickly fades out and stops whatever dealer clip is playing. */
  public stopVoice(): void {
    const cur = this.currentVoice;
    this.currentVoice = null;
    if (this.delayedVoiceTimer) {
      clearTimeout(this.delayedVoiceTimer);
      this.delayedVoiceTimer = null;
    }
    if (!cur || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
      cur.gain.gain.linearRampToValueAtTime(0.0001, t + 0.03);
      cur.source.stop(t + 0.04);
    } catch {
      // already stopped
    }
  }

  /**
   * Plays a recorded dealer voice clip (no robotic speechSynthesis).
   * priority = the local player's own action: interrupts any dealer clip immediately.
   * Non-priority clips never talk over an active clip and wait briefly after a hero clip.
   */
  public speakVoice(key: VoiceKey, priority = false, pan = 0): void {
    if (this.muted || !this.voiceEnabled || typeof window === 'undefined') return;
    const now = Date.now();
    if (key === this.lastSpokenText && now - this.lastSpokenAt < 380) return;

    if (priority) {
      this.lastHeroSpeechAt = now;
    } else if (now - this.lastHeroSpeechAt < 700) {
      if (this.delayedVoiceTimer) clearTimeout(this.delayedVoiceTimer);
      this.delayedVoiceTimer = setTimeout(() => {
        this.delayedVoiceTimer = null;
        this.speakVoice(key, false, pan);
      }, 700 - (now - this.lastHeroSpeechAt));
      return;
    }
    if (this.delayedVoiceTimer) {
      clearTimeout(this.delayedVoiceTimer);
      this.delayedVoiceTimer = null;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const buf = this.voiceBuffers.get(key);
    if (buf) {
      this.playVoiceBuffer(key, buf, priority, pan);
      return;
    }
    // not decoded yet: fetch now and play if it still arrives while relevant; stay silent on failure
    const requestedAt = Date.now();
    void this.loadVoice(key).then((loaded) => {
      if (loaded && Date.now() - requestedAt < 1500 && !this.muted && this.voiceEnabled) {
        this.playVoiceBuffer(key, loaded, priority, pan);
      }
    });
  }

  private playVoiceBuffer(key: VoiceKey, buf: AudioBuffer, priority: boolean, pan: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const cur = this.currentVoice;
    if (cur && ctx.currentTime < cur.endsAt) {
      if (!priority) return; // let the active clip finish
      this.stopVoice();
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buf;
      const gain = ctx.createGain();
      const clipGain = this.voiceClipGain.get(key) ?? 1;
      gain.gain.value = 1.04 * clipGain;
      source.connect(gain);
      const voicePan = applyVoicePanFromSfxPan(pan);
      const dest: AudioNode = this.voiceGain ?? this.masterGain ?? ctx.destination;
      if (Math.abs(voicePan) >= 0.02 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = voicePan;
        gain.connect(panner);
        panner.connect(dest);
      } else {
        gain.connect(dest);
      }
      const entry = { source, gain, endsAt: ctx.currentTime + buf.duration };
      this.currentVoice = entry;
      source.onended = () => {
        if (this.currentVoice === entry) this.currentVoice = null;
      };
      this.lastSpokenText = key;
      this.lastSpokenAt = Date.now();
      source.start(0);
    } catch {
      // ignore playback errors
    }
  }

  public speakCallout(phrase: string, priority = false): void {
    const mapped = PHRASE_TO_VOICE[phrase];
    if (mapped) {
      this.speakVoice(mapped, priority);
      return;
    }
    if (this.muted || !this.voiceEnabled || typeof window === 'undefined') return;
    if (!('speechSynthesis' in window)) return;

    const now = Date.now();
    if (phrase === this.lastSpokenText && now - this.lastSpokenAt < 380) {
      return;
    }

    if (priority) {
      this.lastHeroSpeechAt = now;
    } else if (now - this.lastHeroSpeechAt < 900) {
      if (this.delayedVoiceTimer) {
        clearTimeout(this.delayedVoiceTimer);
      }
      this.delayedVoiceTimer = setTimeout(() => {
        this.delayedVoiceTimer = null;
        this.speakCallout(phrase, false);
      }, 900 - (now - this.lastHeroSpeechAt));
      return;
    }

    if (this.delayedVoiceTimer) {
      clearTimeout(this.delayedVoiceTimer);
      this.delayedVoiceTimer = null;
    }

    try {
      const synth = window.speechSynthesis;
      this.refreshVoices();
      if (synth.paused) {
        synth.resume();
      }

      const speakNow = () => {
        if (this.muted || !this.voiceEnabled) return;
        const utter = new SpeechSynthesisUtterance(phrase);
        utter.lang = this.cachedEnglishVoice?.lang || 'en-US';
        if (this.cachedEnglishVoice) {
          utter.voice = this.cachedEnglishVoice;
        }
        // Natural 1.0 pitch/rate prevents robotic vocoder artifacts on sustained vowels like "Call"
        utter.rate = 1.0;
        utter.pitch = 1.0;
        utter.volume = 0.94;
        // Retain utterance reference until finished so mobile WebKit/Chromium doesn't GC it mid-speech
        this.activeUtterances.add(utter);
        const cleanup = () => this.activeUtterances.delete(utter);
        utter.onend = cleanup;
        utter.onerror = cleanup;
        this.lastSpokenText = phrase;
        this.lastSpokenAt = Date.now();
        this.speechPrimed = true;
        synth.speak(utter);
      };

      if (synth.speaking || synth.pending) {
        const staleQueue = Date.now() - this.lastSpokenAt > 4000;
        if (!priority && !staleQueue) {
          // Let the active callout finish cleanly instead of chopping mid-word
          return;
        }
        // Must cancel & speak SYNCHRONOUSLY inside user tap (priority=true) so mobile browsers preserve gesture activation
        synth.cancel();
        if (synth.paused) {
          synth.resume();
        }
        speakNow();
        return;
      }

      speakNow();
    } catch {
      // ignore speech synthesis blocked/unavailable errors
    }
  }

  public speakAction(action: ActionKind, priority = false, pan = 0, dieForFold = false): void {
    const voiceMap: Record<ActionKind, VoiceKey> = {
      CHECK: 'check',
      CALL: 'call',
      BET: 'bet',
      RAISE: 'raise',
      ALL_IN: 'allin',
      FOLD: dieForFold ? 'die' : 'fold',
    };
    const key = voiceMap[action];
    if (key) {
      this.speakVoice(key, priority, pan);
    }
  }

  public playBettingAction(action: ActionKind, heavy = false, priority = false, pan = 0, dieForFold = false): void {
    const triggerSfx = () => {
      if (action === 'FOLD') {
        this.playFold(pan);
      } else if (action === 'CHECK') {
        this.playCheck(pan);
      } else if (action === 'ALL_IN') {
        this.playAllIn(pan);
      } else {
        this.playChipBet(heavy, pan);
      }
    };

    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      if (priority) {
        void ctx.resume().then(() => {
          if (!this.muted && ctx.state === 'running') {
            triggerSfx();
          }
        });
      }
    } else {
      triggerSfx();
    }

    this.speakAction(action, priority, pan, dieForFold);
  }

  public playCardDeal(staggerIndex = 0, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const t0 = ctx.currentTime + staggerIndex * 0.085;

    // Crisp card snap noise burst
    const len = Math.floor(ctx.sampleRate * 0.06);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1950, t0);
    filter.frequency.exponentialRampToValueAtTime(980, t0 + 0.055);
    filter.Q.value = 1.05;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(t0);
  }

  public playChipClick(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const t0 = ctx.currentTime;

    // Short percussive clay chip tick (noise + fast damped click, no chirping sweep)
    const len = Math.floor(ctx.sampleRate * 0.022);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.16));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200 + Math.random() * 350, t0);
    bp.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.022);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(t0);
  }

  public playChipBet(heavy = false, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const offsets = heavy ? [0, 0.028, 0.058, 0.09, 0.125] : [0, 0.032, 0.066];

    offsets.forEach((offset, idx) => {
      const t = now + offset;
      // Percussive clay casino chip clack using filtered transient noise
      const len = Math.floor(ctx.sampleRate * 0.026);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.17));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900 + idx * 190 + (Math.random() - 0.5) * 200, t);
      bp.Q.value = 2.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.026);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      noise.start(t);
    });

    // Felt table landing thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(130, now + 0.015);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.085);
    thudGain.gain.setValueAtTime(0.2, now + 0.015);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now + 0.015);
    thud.stop(now + 0.095);
  }

  public playAllIn(pan = 0): void {
    this.playChipBet(true, pan);
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Warm low brass/bass swell for All-In impact
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(164.81, now + 0.24);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playChipSweep(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Soft felt brush + gentle ceramic chip slide (no high-pitched sine chirp)
    const len = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const slide = ctx.createBufferSource();
    slide.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(720, now + 0.16);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    slide.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    slide.start(now);

    // 3 light chip clacks as chips settle into center pot
    [0.02, 0.065, 0.115].forEach((offset, i) => {
      const t = now + offset;
      const cLen = Math.floor(ctx.sampleRate * 0.018);
      const cBuf = ctx.createBuffer(1, cLen, ctx.sampleRate);
      const cData = cBuf.getChannelData(0);
      for (let j = 0; j < cLen; j++) {
        cData[j] = (Math.random() * 2 - 1) * Math.exp(-j / (cLen * 0.16));
      }
      const cNoise = ctx.createBufferSource();
      cNoise.buffer = cBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600 + i * 220, t);
      bp.Q.value = 2.5;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.18, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      cNoise.connect(bp);
      bp.connect(cGain);
      cGain.connect(out);
      cNoise.start(t);
    });
  }

  public playCheck(pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Classic double knuckle tap on felt table
    [0, 0.105].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.exponentialRampToValueAtTime(64, t + 0.065);

      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  public playFold(pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Soft card slide / whoosh into muck
    const len = Math.floor(ctx.sampleRate * 0.11);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
  }

  public playTurnAlert(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Warm casino dealer wood rail double-tap + gentle low resonance (replaces high bird chirp)
    const knockOsc = ctx.createOscillator();
    const knockGain = ctx.createGain();
    knockOsc.type = 'triangle';
    knockOsc.frequency.setValueAtTime(210, now);
    knockOsc.frequency.exponentialRampToValueAtTime(86, now + 0.06);
    knockGain.gain.setValueAtTime(0.2, now);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    knockOsc.connect(knockGain);
    knockGain.connect(out);
    knockOsc.start(now);
    knockOsc.stop(now + 0.075);

    // Warm muted felt-piano chord note (G3 -> B3 very soft lowpass)
    [196.0, 246.94].forEach((freq, idx) => {
      const t = now + 0.03 + idx * 0.055;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(620, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playTimerTick(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Subtle mechanical watch/wood tick (no harsh 980Hz beep)
    const len = Math.floor(ctx.sampleRate * 0.014);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.2));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
  }

  /** Short gold chime when the showdown pot starts moving. */
  public playShowdownChime(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playWinFanfare(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];

    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1400, t);

      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.44);
    });
    this.playChipSweep();
  }

  public playHeroWinCelebration(premium = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const chord = premium
      ? [392.0, 493.88, 587.33, 783.99, 987.77]
      : [349.23, 440.0, 523.25, 659.25];
    chord.forEach((freq, i) => {
      const t = now + i * (premium ? 0.07 : 0.085);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(premium ? 0.15 : 0.12, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (premium ? 0.62 : 0.48));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + (premium ? 0.66 : 0.5));
    });
    this.playChipSweep();
    if (premium) {
      window.setTimeout(() => this.playChipSweep(), 140);
    }
  }

  public playOpponentWinResolution(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392.0, now);
    osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.28);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.34);
    this.playChipSweep();
  }

  public playTurnPass(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Soft subtle wood rail tick when turn passes to another player
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.048);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  private lastHapticAt = 0;

  public triggerHaptic(pattern: number | number[] = 14): void {
    if (this.muted || typeof navigator === 'undefined') return;
    const userActivation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (userActivation ? !userActivation.hasBeenActive : !this.audioUnlocked) return;
    const now = Date.now();
    if (now - this.lastHapticAt < 45) return;
    this.lastHapticAt = now;
    try {
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore unsupported/blocked vibration calls
    }
  }

  private triggerHwatuMatchAt(ctx: AudioContext, out: AudioNode, at: number, accent = false): void {
    // Crisp hard-PVC/lacquered Hwatu tile-on-tile impact ("찰진 딱! / 탁!")
    const pitch = 0.94 + Math.random() * 0.12;
    const level = accent ? 1.18 : 1.05;

    // 1. Razor-sharp dry transient burst (24ms)
    const snapLen = Math.floor(ctx.sampleRate * 0.024);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.12));
    }
    const snapNoise = ctx.createBufferSource();
    snapNoise.buffer = snapBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(860, at);

    const snapBp = ctx.createBiquadFilter();
    snapBp.type = 'peaking';
    snapBp.frequency.setValueAtTime(2560 * pitch, at);
    snapBp.Q.value = 1.45;
    snapBp.gain.value = 8;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.68 * level, at);
    snapGain.gain.exponentialRampToValueAtTime(0.001, at + 0.024);

    snapNoise.connect(hp);
    hp.connect(snapBp);
    snapBp.connect(snapGain);
    snapGain.connect(out);
    snapNoise.start(at);

    // 2. Tight felt/blanket punch under the acrylic snap (adds real physical weight without mud)
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(255 * pitch, at);
    punchOsc.frequency.exponentialRampToValueAtTime(92 * pitch, at + 0.032);
    punchGain.gain.setValueAtTime(0.28 * level, at);
    punchGain.gain.exponentialRampToValueAtTime(0.001, at + 0.036);
    punchOsc.connect(punchGain);
    punchGain.connect(out);
    punchOsc.start(at);
    punchOsc.stop(at + 0.038);

    // 3. Two tight modal plastic/acrylic tile pings
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(1340 * pitch, at);
    bodyOsc.frequency.exponentialRampToValueAtTime(820 * pitch, at + 0.019);
    bodyGain.gain.setValueAtTime(0.26 * level, at);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, at + 0.021);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(at);
    bodyOsc.stop(at + 0.023);

    const rimOsc = ctx.createOscillator();
    const rimGain = ctx.createGain();
    rimOsc.type = 'triangle';
    rimOsc.frequency.setValueAtTime(2880 * pitch, at);
    rimOsc.frequency.exponentialRampToValueAtTime(1850 * pitch, at + 0.014);
    rimGain.gain.setValueAtTime(0.18 * level, at);
    rimGain.gain.exponentialRampToValueAtTime(0.001, at + 0.016);
    rimOsc.connect(rimGain);
    rimGain.connect(out);
    rimOsc.start(at);
    rimOsc.stop(at + 0.017);

    // 4. Micro-settle second click (+11ms) as tiles snap flush together
    const settleAt = at + 0.011;
    const settleLen = Math.floor(ctx.sampleRate * 0.011);
    const settleBuf = ctx.createBuffer(1, settleLen, ctx.sampleRate);
    const settleData = settleBuf.getChannelData(0);
    for (let i = 0; i < settleLen; i++) {
      settleData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (settleLen * 0.16));
    }
    const settleNoise = ctx.createBufferSource();
    settleNoise.buffer = settleBuf;

    const settleHp = ctx.createBiquadFilter();
    settleHp.type = 'highpass';
    settleHp.frequency.setValueAtTime(2850, settleAt);

    const settleGain = ctx.createGain();
    settleGain.gain.setValueAtTime(0.19 * level, settleAt);
    settleGain.gain.exponentialRampToValueAtTime(0.001, settleAt + 0.011);

    settleNoise.connect(settleHp);
    settleHp.connect(settleGain);
    settleGain.connect(out);
    settleNoise.start(settleAt);
  }

  private triggerHwatuTossAt(ctx: AudioContext, out: AudioNode, at: number, soft = false): void {
    // Cushioned felt/blanket mat landing ("쓱-툭~") — clearly softer than tile-on-tile match
    const pitch = 0.95 + Math.random() * 0.1;
    const level = soft ? 0.8 : 1.05;

    // 1. Brief cloth/air slide swish (24ms)
    const slideLen = Math.floor(ctx.sampleRate * 0.024);
    const slideBuf = ctx.createBuffer(1, slideLen, ctx.sampleRate);
    const slideData = slideBuf.getChannelData(0);
    for (let i = 0; i < slideLen; i++) {
      const env = Math.sin((Math.PI * i) / slideLen);
      slideData[i] = (Math.random() * 2 - 1) * env;
    }
    const slideNoise = ctx.createBufferSource();
    slideNoise.buffer = slideBuf;

    const slideBp = ctx.createBiquadFilter();
    slideBp.type = 'bandpass';
    slideBp.frequency.setValueAtTime(1150 * pitch, at);
    slideBp.Q.value = 1.1;

    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.09 * level, at);
    slideGain.gain.exponentialRampToValueAtTime(0.001, at + 0.024);

    slideNoise.connect(slideBp);
    slideBp.connect(slideGain);
    slideGain.connect(out);
    slideNoise.start(at);

    // 2. Cloth-damped mat tap (+13ms)
    const landAt = at + 0.013;
    const tapLen = Math.floor(ctx.sampleRate * 0.024);
    const tapBuf = ctx.createBuffer(1, tapLen, ctx.sampleRate);
    const tapData = tapBuf.getChannelData(0);
    for (let i = 0; i < tapLen; i++) {
      tapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (tapLen * 0.28));
    }
    const tapNoise = ctx.createBufferSource();
    tapNoise.buffer = tapBuf;

    const tapLpf = ctx.createBiquadFilter();
    tapLpf.type = 'lowpass';
    tapLpf.frequency.setValueAtTime(980, landAt);

    const tapGain = ctx.createGain();
    tapGain.gain.setValueAtTime(0.24 * level, landAt);
    tapGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.024);

    tapNoise.connect(tapLpf);
    tapLpf.connect(tapGain);
    tapGain.connect(out);
    tapNoise.start(landAt);

    // 3. Light cushioned felt body (brief 28ms, above sub-bass mud)
    const matOsc = ctx.createOscillator();
    const matGain = ctx.createGain();
    matOsc.type = 'sine';
    matOsc.frequency.setValueAtTime(295 * pitch, landAt);
    matOsc.frequency.exponentialRampToValueAtTime(125 * pitch, landAt + 0.026);
    matGain.gain.setValueAtTime(0.16 * level, landAt);
    matGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.028);
    matOsc.connect(matGain);
    matGain.connect(out);
    matOsc.start(landAt);
    matOsc.stop(landAt + 0.03);
  }

  public playHwatuMatch(accent = false, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    this.triggerHwatuMatchAt(ctx, out, ctx.currentTime, accent);
    this.triggerHaptic(accent ? [16, 20, 26] : 18);
  }

  public playHwatuToss(soft = false, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    this.triggerHwatuTossAt(ctx, out, ctx.currentTime, soft);
    if (!soft) this.triggerHaptic(10);
  }

  public playHwatuSlap(heavy = false, pan = 0): void {
    if (heavy) this.playHwatuMatch(true, pan);
    else this.playHwatuToss(false, pan);
  }

  public playHwatuBomb(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const base = ctx.currentTime;
    this.triggerHwatuMatchAt(ctx, out, base, false);
    this.triggerHwatuMatchAt(ctx, out, base + 0.075, true);
    this.triggerHaptic([20, 28, 32]);
  }

  public playHwatuDeal(cardCount = 4): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const base = ctx.currentTime;
    const count = Math.max(1, Math.min(8, cardCount));
    for (let i = 0; i < count; i++) {
      this.triggerHwatuTossAt(ctx, out, base + i * 0.062, true);
    }
  }

  public playCardFlip(staggerIndex = 0, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime + staggerIndex * 0.085;
    const pitch = 0.93 + Math.random() * 0.14;

    // 1. Crisp finger flick / edge snap (16ms)
    const flickLen = Math.floor(ctx.sampleRate * 0.016);
    const flickBuf = ctx.createBuffer(1, flickLen, ctx.sampleRate);
    const flickData = flickBuf.getChannelData(0);
    for (let i = 0; i < flickLen; i++) {
      flickData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (flickLen * 0.18));
    }
    const flick = ctx.createBufferSource();
    flick.buffer = flickBuf;
    const flickHp = ctx.createBiquadFilter();
    flickHp.type = 'bandpass';
    flickHp.frequency.setValueAtTime(2900 * pitch, now);
    flickHp.Q.value = 1.6;
    const flickGain = ctx.createGain();
    flickGain.gain.setValueAtTime(0.28, now);
    flickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    flick.connect(flickHp);
    flickHp.connect(flickGain);
    flickGain.connect(out);
    flick.start(now);

    // 2. Air turn swoosh (+12ms -> +45ms)
    const airAt = now + 0.012;
    const airLen = Math.floor(ctx.sampleRate * 0.036);
    const airBuf = ctx.createBuffer(1, airLen, ctx.sampleRate);
    const airData = airBuf.getChannelData(0);
    for (let i = 0; i < airLen; i++) {
      airData[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / airLen);
    }
    const air = ctx.createBufferSource();
    air.buffer = airBuf;
    const airBp = ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.frequency.setValueAtTime(1650 * pitch, airAt);
    airBp.frequency.exponentialRampToValueAtTime(2400 * pitch, airAt + 0.034);
    airBp.Q.value = 1.2;
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.16, airAt);
    airGain.gain.exponentialRampToValueAtTime(0.001, airAt + 0.036);
    air.connect(airBp);
    airBp.connect(airGain);
    airGain.connect(out);
    air.start(airAt);

    // 3. Crisp face-up landing snap on felt (+42ms)
    const landAt = now + 0.042;
    const landLen = Math.floor(ctx.sampleRate * 0.022);
    const landBuf = ctx.createBuffer(1, landLen, ctx.sampleRate);
    const landData = landBuf.getChannelData(0);
    for (let i = 0; i < landLen; i++) {
      landData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (landLen * 0.22));
    }
    const land = ctx.createBufferSource();
    land.buffer = landBuf;
    const landBp = ctx.createBiquadFilter();
    landBp.type = 'bandpass';
    landBp.frequency.setValueAtTime(1450 * pitch, landAt);
    landBp.Q.value = 1.1;
    const landGain = ctx.createGain();
    landGain.gain.setValueAtTime(0.28, landAt);
    landGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.022);
    land.connect(landBp);
    landBp.connect(landGain);
    landGain.connect(out);
    land.start(landAt);

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(185 * pitch, landAt);
    thud.frequency.exponentialRampToValueAtTime(76 * pitch, landAt + 0.034);
    thudGain.gain.setValueAtTime(0.17, landAt);
    thudGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.036);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(landAt);
    thud.stop(landAt + 0.038);

    if (staggerIndex === 0) this.triggerHaptic(12);
  }

  public playTileSelect(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const pitch = 0.94 + Math.random() * 0.12;

    // Crisp engraved ivory/acrylic pickup click ("톡")
    const len = Math.floor(ctx.sampleRate * 0.015);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.14));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 * pitch, now);
    bp.Q.value = 2.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(720 * pitch, now + 0.016);
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
    osc.connect(oGain);
    oGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.02);

    this.triggerHaptic(8);
  }

  public playTileSlam(tileCount = 1, isStrongCombo = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const base = ctx.currentTime;
    const count = Math.max(1, Math.min(5, tileCount));

    for (let i = 0; i < count; i++) {
      const t = base + i * 0.038;
      const pitch = 0.94 + i * 0.04 + Math.random() * 0.06;

      // Heavy carved bakelite/ceramic tile crack
      const len = Math.floor(ctx.sampleRate * 0.024);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.14));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(780, t);

      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.setValueAtTime(2200 * pitch, t);
      peak.Q.value = 1.6;
      peak.gain.value = 7;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.48, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024);

      noise.connect(hp);
      hp.connect(peak);
      peak.connect(nGain);
      nGain.connect(out);
      noise.start(t);

      // Ceramic ping + table thud
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(1420 * pitch, t);
      ping.frequency.exponentialRampToValueAtTime(920 * pitch, t + 0.02);
      pingGain.gain.setValueAtTime(0.18, t);
      pingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
      ping.connect(pingGain);
      pingGain.connect(out);
      ping.start(t);
      ping.stop(t + 0.024);

      if (i === 0 || i === count - 1) {
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(isStrongCombo ? 190 : 165, t);
        thud.frequency.exponentialRampToValueAtTime(58, t + 0.048);
        thudGain.gain.setValueAtTime(isStrongCombo ? 0.3 : 0.22, t);
        thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
        thud.connect(thudGain);
        thudGain.connect(out);
        thud.start(t);
        thud.stop(t + 0.055);
      }
    }

    if (isStrongCombo) {
      const shimmerAt = base + count * 0.036;
      [523.25, 659.25].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, shimmerAt + idx * 0.045);
        gain.gain.setValueAtTime(0.13, shimmerAt + idx * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, shimmerAt + idx * 0.045 + 0.16);
        osc.connect(gain);
        gain.connect(out);
        osc.start(shimmerAt + idx * 0.045);
        osc.stop(shimmerAt + idx * 0.045 + 0.18);
      });
    }

    this.triggerHaptic(isStrongCombo ? [18, 22, 26] : 18);
  }

  public playCardSlam(cardCount = 1, isStrongCombo = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const base = ctx.currentTime;
    const count = Math.max(1, Math.min(4, cardCount));

    for (let i = 0; i < count; i++) {
      const t = base + i * 0.042;
      const pitch = 0.94 + Math.random() * 0.12;
      const len = Math.floor(ctx.sampleRate * 0.032);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.2));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1700 * pitch, t);
      bp.Q.value = 1.1;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.36, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      noise.start(t);
    }

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(isStrongCombo ? 195 : 160, base);
    thud.frequency.exponentialRampToValueAtTime(56, base + 0.06);
    thudGain.gain.setValueAtTime(isStrongCombo ? 0.28 : 0.2, base);
    thudGain.gain.exponentialRampToValueAtTime(0.001, base + 0.065);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(base);
    thud.stop(base + 0.07);

    this.triggerHaptic(isStrongCombo ? [16, 22, 24] : 16);
  }

  public playSpecialCallout(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const freqs = [293.66, 369.99, 440.0, 587.33];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1200, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playDiceRoll(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const base = ctx.currentTime;
    const rattleOffsets = [0, 0.045, 0.095, 0.145, 0.21];
    rattleOffsets.forEach((offset, idx) => {
      const t = base + offset;
      const len = Math.floor(ctx.sampleRate * 0.032);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 + idx * 140, t);
      bp.Q.setValueAtTime(1.8, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === rattleOffsets.length - 1 ? 0.28 : 0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.034);
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      noise.start(t);

      // Subtle ivory clack tone
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 + idx * 55, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.03);
      oscGain.gain.setValueAtTime(0.14, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(oscGain);
      oscGain.connect(out);
      osc.start(t);
      osc.stop(t + 0.036);
    });
    this.triggerHaptic([10, 20, 14]);
  }

  public playDiceHold(locked = true): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(locked ? 620 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(locked ? 880 : 340, now + 0.075);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);
    this.triggerHaptic(8);
  }

  public playScoreChime(isJackpot = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = isJackpot ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(isJackpot ? 0.22 : 0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (isJackpot ? 0.36 : 0.24));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + (isJackpot ? 0.38 : 0.26));
    });
  }

  public playRevolutionBoom(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(175, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(750, now);
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(lpf);
    lpf.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.46);
    this.playScoreChime(true);
    this.triggerHaptic([24, 30, 36]);
  }

  public playBlackjackBust(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [220, 146.83].forEach((freq, idx) => {
      const t = now + idx * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.68, t + 0.16);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 620;
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.19);
    });
    this.triggerHaptic([28, 30, 42]);
  }

  public playOneCardAttackStack(tier = 1): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    this.playCardSlam(1, true);
    const now = ctx.currentTime;
    const baseFreq = 260 + tier * 95;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.14);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 1400;
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(lpf);
    lpf.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
    this.triggerHaptic([20, 20, 32]);
  }

  public playOneCardShout(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const t = now + i * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
    this.triggerHaptic([24, 24, 34]);
  }

  public playLiarSiren(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.linearRampToValueAtTime(490, now + 0.16);
    osc.frequency.linearRampToValueAtTime(310, now + 0.34);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);
    this.triggerHaptic([18, 25, 18]);
  }

  public playMarbleStepHop(steps = 4): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const count = Math.max(1, Math.min(8, steps));
    for (let i = 0; i < count; i++) {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440 + i * 42, t);
      osc.frequency.exponentialRampToValueAtTime(620 + i * 45, t + 0.04);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.055);
    }
    this.triggerHaptic(12);
  }

  public playMarbleBuild(level = 1): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = level >= 3 ? [392, 493.88, 587.33, 783.99] : [392, 523.25];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
    this.triggerHaptic([16, 20, 24]);
  }

  public playMarbleGoldenKey(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
    this.triggerHaptic([14, 18, 28]);
  }

  /**
   * Subtle card-on-felt friction whisper for 패 쪼기 (Squeeze) peeking.
   * Throttled so dragging smoothly produces realistic sliding texture without clipping.
   */
  private lastSqueezeSfxAt = 0;
  public playCardSlideSqueeze(intensity = 0.5): void {
    const nowMs = Date.now();
    if (nowMs - this.lastSqueezeSfxAt < 85) return;
    this.lastSqueezeSfxAt = nowMs;

    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    const dur = 0.085;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1050 + clamped * 1150, now);
    bp.frequency.exponentialRampToValueAtTime(1450 + clamped * 1300, now + dur);
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08 + clamped * 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
  }

  /**
   * Crisp card/hwatu slap ("찰싹!" / "딱!") when snapping a card down on reveal.
   */
  public playCardSlap(isHwatu = false, pan = 0): void {
    if (isHwatu) {
      this.playHwatuMatch(true, pan);
      return;
    }
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const pitch = 0.94 + Math.random() * 0.12;

    // Sharp linen card snap
    const snapLen = Math.floor(ctx.sampleRate * 0.032);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.15));
    }
    const snap = ctx.createBufferSource();
    snap.buffer = snapBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(920, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.setValueAtTime(2200 * pitch, now);
    bp.Q.value = 1.5;
    bp.gain.value = 7;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);

    snap.connect(hp);
    hp.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    snap.start(now);

    // Table wood/felt body thump
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(205 * pitch, now);
    thud.frequency.exponentialRampToValueAtTime(68 * pitch, now + 0.052);
    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.062);

    this.triggerHaptic(18);
  }

  /**
   * Cascading clay-chip clink ("짤랑-탁!") for bet flights & pot sweeps.
   */
  public playChipStackClink(chipCount = 4, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const count = Math.max(2, Math.min(8, chipCount));

    for (let i = 0; i < count; i++) {
      const t = now + i * (0.026 + Math.random() * 0.012);
      const baseFreq = 2600 + i * 240 + (Math.random() - 0.5) * 260;

      // Transient click
      const len = Math.floor(ctx.sampleRate * 0.02);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.14));
      }
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(baseFreq, t);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 - i * 0.015, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(t);

      // Brief ceramic ping harmonic
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1650 + i * 190, t);
      osc.frequency.exponentialRampToValueAtTime(1250 + i * 110, t + 0.032);
      og.gain.setValueAtTime(0.075, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.034);
      osc.connect(og);
      og.connect(out);
      osc.start(t);
      osc.stop(t + 0.036);
    }
  }

  /**
   * Short dramatic drum/taiko boom + speed-line whoosh for comic cut-ins.
   */
  public playCutinImpact(theme: 'gold' | 'crimson' | 'ink' | 'electric' = 'gold'): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // 1. Taiko / cinematic drum boom
    const drum = ctx.createOscillator();
    const drumGain = ctx.createGain();
    drum.type = theme === 'crimson' ? 'sawtooth' : 'triangle';
    const startHz = theme === 'ink' ? 145 : theme === 'crimson' ? 160 : 185;
    drum.frequency.setValueAtTime(startHz, now);
    drum.frequency.exponentialRampToValueAtTime(42, now + 0.34);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(theme === 'crimson' ? 540 : 720, now);

    drumGain.gain.setValueAtTime(0.42, now);
    drumGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    drum.connect(lpf);
    lpf.connect(drumGain);
    drumGain.connect(out);
    drum.start(now);
    drum.stop(now + 0.4);

    // 2. Sharp wind/whoosh sweep (speed lines feel)
    const wLen = Math.floor(ctx.sampleRate * 0.24);
    const wBuf = ctx.createBuffer(1, wLen, ctx.sampleRate);
    const wData = wBuf.getChannelData(0);
    for (let i = 0; i < wLen; i++) {
      const env = Math.sin((i / wLen) * Math.PI);
      wData[i] = (Math.random() * 2 - 1) * env * env;
    }
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = wBuf;
    const wBp = ctx.createBiquadFilter();
    wBp.type = 'bandpass';
    wBp.frequency.setValueAtTime(theme === 'ink' ? 680 : 950, now);
    wBp.frequency.exponentialRampToValueAtTime(theme === 'electric' ? 3200 : 2100, now + 0.2);
    wBp.Q.value = 1.25;
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.24, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    whoosh.connect(wBp);
    wBp.connect(wGain);
    wGain.connect(out);
    whoosh.start(now);

    // 3. Thematic metallic ring / wooden clack (traditional Jangguchime for Seotda ink)
    if (theme === 'ink') {
      [587.33, 880, 1174.66].forEach((f, idx) => {
        const t = now + 0.04 + idx * 0.045;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } else if (theme === 'gold' || theme === 'electric') {
      const chord = theme === 'electric' ? [440, 554.37, 659.25, 880] : [392, 493.88, 587.33, 783.99];
      chord.forEach((f, idx) => {
        const t = now + 0.03 + idx * 0.035;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }

    this.triggerHaptic(theme === 'crimson' ? [28, 22, 42] : [22, 18, 30]);
  }

  /**
   * Low + speaker-audible harmonic lub-dub heartbeat ("두근… 두근…") for climactic showdowns.
   * Layered with 120–185Hz 2nd harmonic punch + chest thump noise so phone/laptop speakers feel it clearly.
   */
  public playHeartbeatSuspense(beats = 2): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    this.duckAmbience(beats * 0.46 + 0.35);
    const base = ctx.currentTime;
    const totalBeats = Math.max(1, Math.min(3, beats));
    for (let i = 0; i < totalBeats; i++) {
      const lubAt = base + i * 0.42;
      const dubAt = lubAt + 0.14;
      const urgency = 1 + i * 0.1;
      [
        { t: lubAt, f0: 78, f1: 42, h0: 162, h1: 88, g: 0.46 * urgency, dur: 0.16 },
        { t: dubAt, f0: 68, f1: 38, h0: 138, h1: 76, g: 0.34 * urgency, dur: 0.13 },
      ].forEach(({ t, f0, f1, h0, h1, g, dur }) => {
        // Sub body
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(f0, t);
        sub.frequency.exponentialRampToValueAtTime(f1, t + dur);
        subGain.gain.setValueAtTime(0.001, t);
        subGain.gain.linearRampToValueAtTime(g, t + 0.014);
        subGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        sub.connect(subGain);
        subGain.connect(out);
        sub.start(t);
        sub.stop(t + dur + 0.02);

        // Audible 2nd-harmonic chest punch for small speakers
        const harm = ctx.createOscillator();
        const hLpf = ctx.createBiquadFilter();
        const hGain = ctx.createGain();
        harm.type = 'triangle';
        harm.frequency.setValueAtTime(h0, t);
        harm.frequency.exponentialRampToValueAtTime(h1, t + dur * 0.85);
        hLpf.type = 'lowpass';
        hLpf.frequency.setValueAtTime(340, t);
        hGain.gain.setValueAtTime(0.001, t);
        hGain.gain.linearRampToValueAtTime(g * 0.52, t + 0.012);
        hGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
        harm.connect(hLpf);
        hLpf.connect(hGain);
        hGain.connect(out);
        harm.start(t);
        harm.stop(t + dur + 0.02);

        // Brief velvet thump noise transient
        const nLen = Math.floor(ctx.sampleRate * 0.055);
        const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
        const nData = nBuf.getChannelData(0);
        for (let j = 0; j < nLen; j++) {
          nData[j] = (Math.random() * 2 - 1) * Math.exp(-j / (nLen * 0.28));
        }
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = nBuf;
        const nBp = ctx.createBiquadFilter();
        nBp.type = 'bandpass';
        nBp.frequency.setValueAtTime(145, t);
        nBp.Q.value = 1.4;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(g * 0.35, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        nSrc.connect(nBp);
        nBp.connect(nGain);
        nGain.connect(out);
        nSrc.start(t);
      });
    }
    this.triggerHaptic([28, 85, 22]);
  }

  /**
   * Briefly ducks lounge ambience during climax moments so drops punch unmistakably.
   */
  public duckAmbience(durationSec = 0.7): void {
    const ctx = this.ctx;
    const lg = this.loungeGain;
    if (!ctx || !lg || !this.loungeEnabled || this._muted) return;
    try {
      const now = ctx.currentTime;
      lg.gain.cancelScheduledValues(now);
      lg.gain.setValueAtTime(lg.gain.value, now);
      lg.gain.linearRampToValueAtTime(0.004, now + 0.08);
      lg.gain.linearRampToValueAtTime(0.055 * this.volumes.lounge, now + Math.max(0.25, durationSec));
    } catch {
      // ignore scheduling errors
    }
  }

  /**
   * Tension riser -> 180ms dead-silence vacuum -> punchy boom drop!
   */
  public playClimaxDrop(theme: 'gold' | 'crimson' | 'ink' | 'electric' = 'gold'): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    this.duckAmbience(1.1);
    const now = ctx.currentTime;

    // 1. Rising breath/filter sweep (0 -> 0.34s)
    const rLen = Math.floor(ctx.sampleRate * 0.34);
    const rBuf = ctx.createBuffer(1, rLen, ctx.sampleRate);
    const rData = rBuf.getChannelData(0);
    for (let i = 0; i < rLen; i++) {
      const p = i / rLen;
      rData[i] = (Math.random() * 2 - 1) * p * p;
    }
    const riser = ctx.createBufferSource();
    riser.buffer = rBuf;
    const rBp = ctx.createBiquadFilter();
    rBp.type = 'bandpass';
    rBp.frequency.setValueAtTime(260, now);
    rBp.frequency.exponentialRampToValueAtTime(2400, now + 0.32);
    rBp.Q.value = 1.9;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.01, now);
    rGain.gain.linearRampToValueAtTime(0.28, now + 0.31);
    rGain.gain.linearRampToValueAtTime(0.0005, now + 0.34);
    riser.connect(rBp);
    rBp.connect(rGain);
    rGain.connect(out);
    riser.start(now);

    // 2. 180ms dead-silence vacuum before drop (0.34s -> 0.52s), then massive impact!
    const dropAt = now + 0.52;
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(theme === 'ink' ? 165 : 210, dropAt);
    boom.frequency.exponentialRampToValueAtTime(46, dropAt + 0.42);
    const bLpf = ctx.createBiquadFilter();
    bLpf.type = 'lowpass';
    bLpf.frequency.setValueAtTime(920, dropAt);
    boomGain.gain.setValueAtTime(0.001, dropAt);
    boomGain.gain.linearRampToValueAtTime(0.55, dropAt + 0.012);
    boomGain.gain.exponentialRampToValueAtTime(0.001, dropAt + 0.46);
    boom.connect(bLpf);
    bLpf.connect(boomGain);
    boomGain.connect(out);
    boom.start(dropAt);
    boom.stop(dropAt + 0.48);

    // Crisp transient crack at drop point
    const cLen = Math.floor(ctx.sampleRate * 0.06);
    const cBuf = ctx.createBuffer(1, cLen, ctx.sampleRate);
    const cData = cBuf.getChannelData(0);
    for (let i = 0; i < cLen; i++) {
      cData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (cLen * 0.16));
    }
    const crack = ctx.createBufferSource();
    crack.buffer = cBuf;
    const cBp = ctx.createBiquadFilter();
    cBp.type = 'highpass';
    cBp.frequency.value = 1100;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.32, dropAt);
    cGain.gain.exponentialRampToValueAtTime(0.001, dropAt + 0.06);
    crack.connect(cBp);
    cBp.connect(cGain);
    cGain.connect(out);
    crack.start(dropAt);

    // Shimmer chord / traditional brass ring
    const freqs =
      theme === 'ink'
        ? [587.33, 880, 1174.66]
        : theme === 'crimson'
          ? [329.63, 493.88, 659.25]
          : [440, 554.37, 659.25, 880];
    freqs.forEach((f, idx) => {
      const t = dropAt + 0.018 + idx * 0.028;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.45);
    });

    this.triggerHaptic([35, 30, 55]);
  }

  /**
   * Escalating squeeze tease tick when peeling past 35% / 65% / 85%.
   */
  public playSqueezeTick(progress: number, tease: 'gold' | 'crimson' | 'dull' | 'none' = 'none'): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const intensity = Math.max(0.3, Math.min(1, progress));

    // Tight breath/heartbeat pulse
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + intensity * 75, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.085);
    g.gain.setValueAtTime(0.24 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);

    // Subtle premium shimmer whisper near reveal
    if ((tease === 'gold' || tease === 'crimson') && progress >= 0.62) {
      const ping = ctx.createOscillator();
      const pg = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(tease === 'crimson' ? 1046.5 : 1318.5, now + 0.02);
      ping.frequency.exponentialRampToValueAtTime(tease === 'crimson' ? 1396.9 : 1760, now + 0.18);
      pg.gain.setValueAtTime(0.001, now + 0.02);
      pg.gain.linearRampToValueAtTime(0.085 * intensity, now + 0.045);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      ping.connect(pg);
      pg.connect(out);
      ping.start(now + 0.02);
      ping.stop(now + 0.24);
    }
    this.triggerHaptic(progress >= 0.65 ? 14 : 8);
  }

  /**
   * Rising harmonic chip accent scaled to consecutive raise / table heat level (0..3).
   */
  public playEscalatingRaise(heatLevel: number, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const clamped = Math.max(0, Math.min(3, Math.floor(heatLevel)));
    const baseHz = 392 * Math.pow(1.122, clamped); // climbs up whole steps with heat
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.25, now + 0.09);
    g.gain.setValueAtTime(0.14 + clamped * 0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * Heavy traditional wooden stamp slam + crisp paper snap for Seotda calligraphy seals.
   */
  public playInkStampSlam(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    tg.gain.setValueAtTime(0.48, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now);
    thud.stop(now + 0.19);

    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.2));
    }
    const snap = ctx.createBufferSource();
    snap.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.Q.value = 1.6;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    snap.connect(bp);
    bp.connect(sg);
    sg.connect(out);
    snap.start(now);
    this.triggerHaptic([32, 18, 22]);
  }

  /**
   * Crisp wooden/felt double-knock gesture feedback for double-tap Check / Hit.
   */
  public playTableKnock(pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [0, 0.095].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 195 : 225, t);
      osc.frequency.exponentialRampToValueAtTime(72, t + 0.055);
      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.072);
    });
    this.triggerHaptic(14);
  }

  /**
   * Rapid dry clay-chip riffle/shuffle ticks ("찰칵찰칵") for local idle Chip Trick animation.
   */
  public playChipTrick(pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const offsets = [0, 0.048, 0.092, 0.132, 0.185];
    offsets.forEach((offset, i) => {
      const t = now + offset;
      const len = Math.floor(ctx.sampleRate * 0.016);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.14));
      }
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3000 + i * 190 + (Math.random() - 0.5) * 180, t);
      bp.Q.value = 3.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28 - i * 0.015, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(t);

      // Subtle ceramic body ping
      const ping = ctx.createOscillator();
      const pg = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1850 + i * 210, t);
      ping.frequency.exponentialRampToValueAtTime(1280 + i * 110, t + 0.032);
      pg.gain.setValueAtTime(0.09, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
      ping.connect(pg);
      pg.connect(out);
      ping.start(t);
      ping.stop(t + 0.038);
    });
  }

  /**
   * Pot-size layered chip clink synthesis (small pot: light 1-2 clinks; big/all-in: cascading spill).
   */
  public playLayeredPotChips(count: number, heavy: boolean, pan = 0): void {
    this.playChipStackClink(count, pan);
    if (heavy) {
      window.setTimeout(() => {
        if (!this.muted) {
          this.playChipStackClink(Math.min(6, Math.max(3, count - 1)), pan * 0.5);
        }
      }, 95);
    }
  }

  public playCardFlickReveal(isHwatu = false, pan = 0): void {
    this.playCardSlap(isHwatu, pan);
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.028);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.14));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isHwatu ? 2100 : 2650, now);
    bp.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
  }

  public playRiffleShuffle(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const t = now + i * 0.028;
      const len = Math.floor(ctx.sampleRate * 0.018);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.16));
      }
      const n = ctx.createBufferSource();
      n.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400 + i * 70 + (i % 2) * 180, t);
      bp.Q.value = 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(t);
    }
  }

  public playFoldMuck(pan = 0): void {
    this.playFold(pan);
  }

  public playThrowProp(propId: string, pan = 0): void {
    const ctx = this.ensureContext();
    const out = this.getPannedOutput(pan);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    if (propId === 'tomato') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.12);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (propId === 'cash') {
      this.playChipStackClink(5, pan);
    } else if (propId === 'champagne') {
      [880, 1174, 1568].forEach((f, i) => {
        const t = now + i * 0.04;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    } else if (propId === 'ice') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.16);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 520;
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  public playDealerTipChime(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [784, 988, 1318].forEach((f, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
    this.playChipClick();
  }

  public getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setChannelVolume(channel: keyof AudioVolumes, value: number): void {
    this.volumes = { ...this.volumes, [channel]: clampVolume01(value) };
    saveAudioVolumes(this.volumes);
    this.applyChannelGains();
  }

  public setVolumes(next: Partial<AudioVolumes>): void {
    this.volumes = {
      master: clampVolume01(next.master ?? this.volumes.master),
      voice: clampVolume01(next.voice ?? this.volumes.voice),
      sfx: clampVolume01(next.sfx ?? this.volumes.sfx),
      lounge: clampVolume01(next.lounge ?? this.volumes.lounge),
    };
    saveAudioVolumes(this.volumes);
    this.applyChannelGains();
  }

  private applyMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this._muted ? 0 : this.volumes.master;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private applyChannelGains(): void {
    this.applyMasterGain();
    if (this.sfxGain) this.sfxGain.gain.value = this.volumes.sfx;
    if (this.voiceGain) this.voiceGain.gain.value = this.volumes.voice;
    if (this.loungeGain && this.loungeEnabled && !this._muted) {
      this.loungeGain.gain.value = 0.055 * this.volumes.lounge;
    }
  }

  public getLoungeAmbience(): boolean {
    return this.loungeEnabled;
  }

  public setLoungeAmbience(on: boolean): void {
    this.loungeEnabled = on;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(this.loungeStorageKey, on ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
    this.syncLoungeAmbienceState();
  }

  public syncLoungeAmbienceState(): void {
    if (this.loungeEnabled && !this._muted) {
      this.startLoungeAmbience();
    } else {
      this.stopLoungeAmbience();
    }
  }

  private startLoungeAmbience(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out || this.loungeSource) return;

    try {
      // Synthesize a warm 4-second looping brown-ish casino lounge room tone
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 4;
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.2;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(280, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.055 * this.volumes.lounge, ctx.currentTime + 0.65);

      source.connect(lpf);
      lpf.connect(gain);
      gain.connect(out);
      source.start();

      this.loungeSource = source;
      this.loungeGain = gain;
      this.scheduleDistantLoungeClink();
    } catch {
      // ignore ambience start failure
    }
  }

  private scheduleDistantLoungeClink(): void {
    if (this.loungeClinkTimer) clearTimeout(this.loungeClinkTimer);
    if (!this.loungeEnabled || this._muted) return;
    const delayMs = 3600 + Math.random() * 5200;
    this.loungeClinkTimer = setTimeout(() => {
      if (!this.loungeEnabled || this._muted || !this.loungeSource) return;
      const ctx = this.ensureContext();
      const pan = (Math.random() * 2 - 1) * 0.65;
      const out = this.getPannedOutput(pan);
      if (ctx && out) {
        const now = ctx.currentTime;
        const taps = Math.random() > 0.55 ? 2 : 1;
        for (let i = 0; i < taps; i++) {
          const t = now + i * 0.08;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(2400 + Math.random() * 800, t);
          osc.frequency.exponentialRampToValueAtTime(1600, t + 0.03);
          g.gain.setValueAtTime(0.014, t);
          g.gain.exponentialRampToValueAtTime(0.0005, t + 0.034);
          osc.connect(g);
          g.connect(out);
          osc.start(t);
          osc.stop(t + 0.036);
        }
      }
      this.scheduleDistantLoungeClink();
    }, delayMs);
  }

  private stopLoungeAmbience(): void {
    if (this.loungeClinkTimer) {
      clearTimeout(this.loungeClinkTimer);
      this.loungeClinkTimer = null;
    }
    if (this.loungeSource) {
      try {
        this.loungeSource.stop();
        this.loungeSource.disconnect();
      } catch {
        // ignore stop errors
      }
      this.loungeSource = null;
    }
    if (this.loungeGain) {
      try {
        this.loungeGain.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.loungeGain = null;
    }
  }
}

export const pokerSound = new PokerSoundEngine();

