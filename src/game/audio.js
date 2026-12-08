class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, dur = 0.08, type = 'sine', gain = 0.08, slideTo = null) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
    }
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  step() {
    this.tone(190, 0.05, 'triangle', 0.05, 140);
  }

  pickup() {
    this.tone(520, 0.09, 'sine', 0.08, 860);
    setTimeout(() => this.tone(860, 0.12, 'triangle', 0.07, 1180), 60);
  }

  brew() {
    this.tone(300, 0.12, 'sine', 0.08, 450);
    setTimeout(() => this.tone(460, 0.14, 'triangle', 0.08, 700), 90);
    setTimeout(() => this.tone(720, 0.18, 'sine', 0.09, 1080), 180);
  }

  place() {
    this.tone(320, 0.06, 'square', 0.04, 420);
  }

  spring() {
    this.tone(240, 0.18, 'sine', 0.09, 780);
  }

  fan() {
    this.tone(440, 0.15, 'triangle', 0.06, 220);
  }

  zap() {
    this.tone(920, 0.1, 'sawtooth', 0.06, 280);
  }

  boom() {
    this.tone(130, 0.28, 'sawtooth', 0.11, 38);
  }

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.16, 'triangle', 0.08), i * 85);
    });
  }

  fail() {
    this.tone(240, 0.22, 'sawtooth', 0.07, 110);
    setTimeout(() => this.tone(160, 0.3, 'sawtooth', 0.07, 75), 140);
  }
}

export const sfx = new SoundFX();
