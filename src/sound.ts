class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playClick() {
    this.tone(420, 260, 0.06, 'triangle', 0.08);
  }

  playStep() {
    this.tone(130, 75, 0.055, 'sine', 0.07);
  }

  playCoin() {
    this.tone(784, 1046, 0.14, 'sine', 0.1);
    this.tone(1046, 1318, 0.18, 'sine', 0.09, 0.07);
  }

  playStrike() {
    this.tone(180, 48, 0.16, 'sawtooth', 0.13);
    this.tone(360, 90, 0.11, 'triangle', 0.08, 0.02);
  }

  playArrow() {
    this.tone(920, 280, 0.12, 'triangle', 0.08);
  }

  playSpell() {
    this.tone(260, 880, 0.28, 'sine', 0.11);
    this.tone(520, 1240, 0.3, 'triangle', 0.06, 0.04);
  }

  playHeal() {
    this.tone(440, 660, 0.22, 'sine', 0.09);
    this.tone(660, 880, 0.28, 'sine', 0.08, 0.08);
  }

  playEndTurn() {
    this.tone(220, 277.18, 0.22, 'triangle', 0.1);
    this.tone(329.63, 440, 0.36, 'triangle', 0.09, 0.11);
  }

  playBuild() {
    this.tone(196, 147, 0.12, 'square', 0.06);
    this.tone(392, 523.25, 0.22, 'triangle', 0.1, 0.08);
  }

  playVictory() {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      this.tone(f, f * 1.01, 0.35, 'triangle', 0.11, i * 0.11);
    });
  }

  playDefeat() {
    [293.66, 261.63, 220, 174.61].forEach((f, i) => {
      this.tone(f, f * 0.96, 0.35, 'sawtooth', 0.06, i * 0.14);
    });
  }
}

export const soundManager = new SoundEngine();
