import type { ActionKind } from '../poker/types';

class PokerSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cachedEnglishVoice: SpeechSynthesisVoice | null = null;
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private lastHeroSpeechAt = 0;
  private delayedVoiceTimer: ReturnType<typeof setTimeout> | null = null;
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private speechPrimed = false;
  private audioUnlocked = false;

  public muted = false;
  public voiceEnabled = true;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.refreshVoices();
      });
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
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(comp);
        comp.connect(this.ctx.destination);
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
    return this.masterGain ?? ctx.destination;
  }

  public speakCallout(phrase: string, priority = false): void {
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

  public speakAction(action: ActionKind, priority = false): void {
    const phraseMap: Record<ActionKind, string> = {
      CHECK: 'Check.',
      CALL: 'Call.',
      BET: 'Bet.',
      RAISE: 'Raise.',
      ALL_IN: 'All in!',
      FOLD: 'Fold.',
    };
    const phrase = phraseMap[action];
    if (phrase) {
      this.speakCallout(phrase, priority);
    }
  }

  public playBettingAction(action: ActionKind, heavy = false, priority = false): void {
    const triggerSfx = () => {
      if (action === 'FOLD') {
        this.playFold();
      } else if (action === 'CHECK') {
        this.playCheck();
      } else if (action === 'ALL_IN') {
        this.playAllIn();
      } else {
        this.playChipBet(heavy);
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

    this.speakAction(action, priority);
  }

  public playCardDeal(staggerIndex = 0): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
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

  public playChipBet(heavy = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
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

  public playAllIn(): void {
    this.playChipBet(true);
    const ctx = this.ensureContext();
    const out = this.getOutput();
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

  public playCheck(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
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

  public playFold(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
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

  private triggerHwatuMatchAt(ctx: AudioContext, out: AudioNode, at: number, accent = false): void {
    // Crisp hard-PVC/lacquered Hwatu tile-on-tile impact ("탁!" / "딱!") — zero muddy bass
    const pitch = 0.96 + Math.random() * 0.08;
    const level = accent ? 1.12 : 1.0;

    // 1. Razor-sharp dry transient burst (22ms)
    const snapLen = Math.floor(ctx.sampleRate * 0.022);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapLen * 0.13));
    }
    const snapNoise = ctx.createBufferSource();
    snapNoise.buffer = snapBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(920, at);

    const snapBp = ctx.createBiquadFilter();
    snapBp.type = 'peaking';
    snapBp.frequency.setValueAtTime(2480 * pitch, at);
    snapBp.Q.value = 1.4;
    snapBp.gain.value = 7;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.62 * level, at);
    snapGain.gain.exponentialRampToValueAtTime(0.001, at + 0.022);

    snapNoise.connect(hp);
    hp.connect(snapBp);
    snapBp.connect(snapGain);
    snapGain.connect(out);
    snapNoise.start(at);

    // 2. Two tight modal plastic/acrylic tile pings (no sub-400Hz boom)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(1280 * pitch, at);
    bodyOsc.frequency.exponentialRampToValueAtTime(810 * pitch, at + 0.018);
    bodyGain.gain.setValueAtTime(0.24 * level, at);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, at + 0.02);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(at);
    bodyOsc.stop(at + 0.022);

    const rimOsc = ctx.createOscillator();
    const rimGain = ctx.createGain();
    rimOsc.type = 'triangle';
    rimOsc.frequency.setValueAtTime(2760 * pitch, at);
    rimOsc.frequency.exponentialRampToValueAtTime(1820 * pitch, at + 0.013);
    rimGain.gain.setValueAtTime(0.15 * level, at);
    rimGain.gain.exponentialRampToValueAtTime(0.001, at + 0.015);
    rimOsc.connect(rimGain);
    rimGain.connect(out);
    rimOsc.start(at);
    rimOsc.stop(at + 0.016);

    // 3. Micro-settle second click (+11ms) as tiles snap flush together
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
    settleGain.gain.setValueAtTime(0.16 * level, settleAt);
    settleGain.gain.exponentialRampToValueAtTime(0.001, settleAt + 0.011);

    settleNoise.connect(settleHp);
    settleHp.connect(settleGain);
    settleGain.connect(out);
    settleNoise.start(settleAt);
  }

  private triggerHwatuTossAt(ctx: AudioContext, out: AudioNode, at: number, soft = false): void {
    // Cushioned felt/blanket mat landing ("쓱-툭~") — clearly softer than tile-on-tile match
    const pitch = 0.95 + Math.random() * 0.1;
    const level = soft ? 0.78 : 1.0;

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
    slideGain.gain.setValueAtTime(0.08 * level, at);
    slideGain.gain.exponentialRampToValueAtTime(0.001, at + 0.024);

    slideNoise.connect(slideBp);
    slideBp.connect(slideGain);
    slideGain.connect(out);
    slideNoise.start(at);

    // 2. Cloth-damped mat tap (+13ms)
    const landAt = at + 0.013;
    const tapLen = Math.floor(ctx.sampleRate * 0.022);
    const tapBuf = ctx.createBuffer(1, tapLen, ctx.sampleRate);
    const tapData = tapBuf.getChannelData(0);
    for (let i = 0; i < tapLen; i++) {
      tapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (tapLen * 0.28));
    }
    const tapNoise = ctx.createBufferSource();
    tapNoise.buffer = tapBuf;

    const tapLpf = ctx.createBiquadFilter();
    tapLpf.type = 'lowpass';
    tapLpf.frequency.setValueAtTime(920, landAt);

    const tapGain = ctx.createGain();
    tapGain.gain.setValueAtTime(0.22 * level, landAt);
    tapGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.022);

    tapNoise.connect(tapLpf);
    tapLpf.connect(tapGain);
    tapGain.connect(out);
    tapNoise.start(landAt);

    // 3. Light cushioned felt body (brief 26ms, above sub-bass mud)
    const matOsc = ctx.createOscillator();
    const matGain = ctx.createGain();
    matOsc.type = 'sine';
    matOsc.frequency.setValueAtTime(295 * pitch, landAt);
    matOsc.frequency.exponentialRampToValueAtTime(128 * pitch, landAt + 0.025);
    matGain.gain.setValueAtTime(0.14 * level, landAt);
    matGain.gain.exponentialRampToValueAtTime(0.001, landAt + 0.027);
    matOsc.connect(matGain);
    matGain.connect(out);
    matOsc.start(landAt);
    matOsc.stop(landAt + 0.029);
  }

  public playHwatuMatch(accent = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    this.triggerHwatuMatchAt(ctx, out, ctx.currentTime, accent);
  }

  public playHwatuToss(soft = false): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    this.triggerHwatuTossAt(ctx, out, ctx.currentTime, soft);
  }

  public playHwatuSlap(heavy = false): void {
    if (heavy) this.playHwatuMatch(false);
    else this.playHwatuToss(false);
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

  public playCardFlip(): void {
    const ctx = this.ensureContext();
    const out = this.getOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.3));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(out);
    noise.start(now);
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
  }
}

export const pokerSound = new PokerSoundEngine();
