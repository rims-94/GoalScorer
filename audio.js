// audio.js - Générateur de sons rétro sans fichiers externes
const AudioFX = {
  ctx: null,
  muted: false,

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },

  playTone(freq, type, duration, vol = 0.15, slideTo = null) {
    if (this.muted) return;
    this.init();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
    }

    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },

  shoot() {
    this.playTone(180, 'triangle', 0.12, 0.25, 55);
  },

  goal(isCrit = false) {
    const base = isCrit ? 523.25 : 440;
    this.playTone(base, 'square', 0.12, 0.12);
    setTimeout(() => this.playTone(base * 1.25, 'square', 0.12, 0.12), 90);
    setTimeout(() => this.playTone(base * 1.5, 'square', 0.25, 0.15), 180);
  },

  save() {
    this.playTone(160, 'sawtooth', 0.25, 0.15, 70);
  },

  buy() {
    this.playTone(880, 'sine', 0.08, 0.15);
    setTimeout(() => this.playTone(1174.66, 'sine', 0.15, 0.15), 70);
  },

  powerup() {
    this.playTone(330, 'sine', 0.1, 0.18, 660);
    setTimeout(() => this.playTone(660, 'triangle', 0.2, 0.18, 990), 80);
  },

  whistle() {
    this.playTone(2800, 'sine', 0.35, 0.12, 2650);
  }
};
