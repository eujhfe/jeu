export class Sfx {
  constructor() {
    this.ctx = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'square', vol = 0.06, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.05, filterFreq = 900) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t);
  }

  play(name) {
    if (!this.ctx) return;
    switch (name) {
      case 'dig': this.noise(0.06, 0.04, 700); break;
      case 'break': this.noise(0.15, 0.07, 500); this.tone(160, 0.1, 'triangle', 0.04, -60); break;
      case 'place': this.tone(220, 0.07, 'square', 0.05, -40); break;
      case 'pop': this.tone(520, 0.07, 'sine', 0.05, 200); break;
      case 'eat': this.noise(0.12, 0.04, 400); this.tone(300, 0.1, 'sine', 0.03, -80); break;
      case 'drink': this.tone(400, 0.12, 'sine', 0.04, 150); break;
      case 'craft': this.tone(440, 0.08, 'square', 0.05); this.tone(660, 0.12, 'square', 0.05); break;
      case 'deny': this.tone(140, 0.15, 'sawtooth', 0.05, -40); break;
      case 'hurt': this.tone(180, 0.2, 'sawtooth', 0.07, -80); break;
      case 'quest': this.tone(523, 0.1, 'square', 0.05); this.tone(659, 0.1, 'square', 0.05); this.tone(784, 0.18, 'square', 0.05); break;
      case 'sleep': this.tone(300, 0.4, 'sine', 0.04, -150); break;
      case 'thunder': this.noise(0.9, 0.12, 220); break;
      case 'rumble': this.noise(0.4, 0.09, 160); break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'square', 0.06), i * 140));
        break;
      default: break;
    }
  }
}
