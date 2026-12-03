class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const pitchJitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(freq * pitchJitter, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq * pitchJitter),
        now + duration
      );
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPlotPlace() {
    this.playTone(520, 740, 0.09, 'triangle', 0.11);
  }

  public playUndo() {
    this.playTone(420, 260, 0.09, 'sine', 0.09);
  }

  public playExecute() {
    this.playTone(330, 660, 0.16, 'triangle', 0.14);
  }

  public playHit() {
    this.playTone(180, 65, 0.16, 'sawtooth', 0.18);
  }

  public playClash() {
    this.playTone(980, 540, 0.22, 'square', 0.14);
    this.playTone(1420, 880, 0.18, 'triangle', 0.12);
  }

  public playParry() {
    this.playTone(880, 1320, 0.28, 'sine', 0.16);
    this.playTone(1320, 1760, 0.22, 'triangle', 0.1);
  }

  public playShieldBlock() {
    this.playTone(360, 180, 0.14, 'triangle', 0.15);
  }

  public playDodge() {
    this.playTone(620, 960, 0.1, 'sine', 0.08);
  }

  public playExplosion() {
    this.playTone(140, 38, 0.34, 'sawtooth', 0.22);
  }

  public playVictory() {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.12);
    setTimeout(() => this.playTone(659.25, 659.25, 0.14, 'triangle', 0.12), 110);
    setTimeout(() => this.playTone(783.99, 1046.5, 0.28, 'triangle', 0.14), 220);
  }

  public playDefeat() {
    this.playTone(330, 260, 0.18, 'sawtooth', 0.11);
    setTimeout(() => this.playTone(240, 150, 0.3, 'sawtooth', 0.11), 160);
  }

  public playKoImpact() {
    this.playTone(160, 42, 0.42, 'sawtooth', 0.24);
    this.playTone(680, 1240, 0.22, 'triangle', 0.15);
  }

  public playGravityPull() {
    this.playTone(210, 95, 0.26, 'sine', 0.16);
    this.playTone(320, 160, 0.22, 'triangle', 0.1);
  }

  public playShockwave() {
    this.playTone(320, 68, 0.24, 'sawtooth', 0.18);
    this.playTone(520, 140, 0.16, 'triangle', 0.12);
  }

  public playCrossSlash() {
    this.playTone(760, 180, 0.15, 'sawtooth', 0.16);
    setTimeout(() => this.playTone(940, 220, 0.14, 'triangle', 0.14), 45);
  }

  public playChrono() {
    this.playTone(460, 230, 0.28, 'sine', 0.12);
    this.playTone(690, 345, 0.25, 'triangle', 0.08);
  }

  public playHook() {
    this.playTone(540, 240, 0.14, 'square', 0.11);
  }
}

export const soundEngine = new SoundEngine();
