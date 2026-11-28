class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.platformEnabled = true;
    this.userMuted = false;
  }

  get enabled() {
    return this.platformEnabled && !this.userMuted;
  }

  setPlatformEnabled(val) {
    this.platformEnabled = Boolean(val);
  }

  toggleUserMute() {
    this.userMuted = !this.userMuted;
    return this.enabled;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const length = this.ctx.sampleRate * 1.5;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
  }

  tone(freq, duration, type = 'sine', gainVal = 0.14, freqEnd = null, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  noiseBurst(duration, filterType, freqStart, freqEnd, gainVal, delay = 0, q = 1.5) {
    if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  playClick() {
    this.unlock();
    this.tone(660, 0.06, 'sine', 0.14, 880);
  }

  playThrow() {
    this.unlock();
    // Air whoosh
    this.noiseBurst(0.16, 'bandpass', 1400, 420, 0.2, 0, 1.8);
    this.tone(320, 0.1, 'triangle', 0.05, 140);
  }

  playHit(multiplier, isBull, isPlayer = true) {
    this.unlock();
    // Crisp sisal thud when hitting the dartboard
    this.tone(145, 0.085, 'sine', 0.28, 48);
    this.noiseBurst(0.06, 'lowpass', 950, 220, 0.24, 0, 1.0);

    if (isBull) {
      this.tone(660, 0.18, 'triangle', 0.14, 990);
      if (isPlayer) this.playApplause(1.0);
    } else if (multiplier === 3) {
      this.tone(520, 0.16, 'triangle', 0.13, 780);
      if (isPlayer) this.playApplause(0.85);
    } else if (multiplier === 2) {
      this.tone(440, 0.14, 'triangle', 0.11, 580);
      if (isPlayer) this.playApplause(0.6);
    }
  }

  playMiss(isPlayer = true) {
    this.unlock();
    this.tone(95, 0.12, 'sine', 0.14, 50);
    if (isPlayer) {
      this.playCrowdOh();
    }
  }

  /**
   * Synthesized crowd applause (layered rhythmic clap bursts)
   */
  playApplause(intensity = 1.0) {
    if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
    const claps = Math.round(14 * intensity);
    for (let i = 0; i < claps; i++) {
      const delay = (i / claps) * 0.9 + Math.random() * 0.08;
      const freq = 900 + Math.random() * 1400;
      const vol = (0.06 + Math.random() * 0.08) * intensity * (1 - i / (claps * 1.4));
      this.noiseBurst(0.075, 'bandpass', freq, freq * 0.75, vol, delay, 1.2);
    }
  }

  /**
   * Synthesized crowd disappointed "Ooohhh..." groan
   */
  playCrowdOh() {
    if (!this.enabled || !this.ctx) return;
    const voices = [195, 202, 245, 253];
    for (const baseFreq of voices) {
      const now = this.ctx.currentTime + 0.06;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.75);

      // Vowel-like "oh" formant filter
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480, now);
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.75);
      filter.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.82);
    }
  }

  playLevelUp() {
    this.unlock();
    this.tone(523.25, 0.12, 'triangle', 0.14, null, 0);
    this.tone(659.25, 0.12, 'triangle', 0.14, null, 0.09);
    this.tone(783.99, 0.24, 'triangle', 0.16, null, 0.18);
    this.playApplause(1.2);
  }

  playGameOver() {
    this.unlock();
    this.tone(300, 0.18, 'sawtooth', 0.1, null, 0);
    this.tone(220, 0.28, 'sawtooth', 0.1, null, 0.15);
    this.playCrowdOh();
  }
}

export const sound = new SoundEngine();
