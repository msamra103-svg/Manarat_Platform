// مؤثرات صوتية هادئة مولَّدة بالكامل عبر Web Audio (لا ملفات صوتية خارجية).
export class LabAudio {
  constructor(settings) { this.s = settings; this.ctx = null; this.master = null; this.noiseBuf = null; this.amb = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.apply();
      const n = this.ctx.sampleRate * 0.5, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    } catch (e) { this.ctx = null; }
  }
  apply() { if (this.master) this.master.gain.value = this.s.muted ? 0 : this.s.volume * 0.9; this.setAmbient(this.s.ambient && !this.s.muted); }
  tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol, freq, q = 1, type = 'bandpass', delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.3, dur + 0.02);
  }
  play(name) {
    if (!this.ctx || this.s.muted || this.ctx.state !== 'running') return;
    try {
      switch (name) {
        case 'pick': this.noise(0.06, 0.1, 1800, 0.8); this.tone(260, 320, 0.05, 0.03); break;
        case 'place': this.tone(150, 82, 0.09, 0.2); this.noise(0.05, 0.1, 700, 0.7, 'lowpass'); break;
        case 'plug': this.noise(0.025, 0.25, 3200, 2); this.tone(1700, 1250, 0.045, 0.07, 'triangle'); this.tone(210, 150, 0.06, 0.1, 'sine', 0.012); break;
        case 'unplug': this.noise(0.03, 0.14, 2200, 1.5); this.tone(520, 320, 0.05, 0.05, 'triangle'); break;
        case 'near': this.tone(880, 880, 0.03, 0.022); break;
        case 'switchOn': this.noise(0.018, 0.3, 2600, 2); this.tone(330, 190, 0.05, 0.14, 'square'); this.noise(0.02, 0.16, 1500, 2, 'bandpass', 0.035); break;
        case 'switchOff': this.noise(0.018, 0.22, 2000, 2); this.tone(240, 160, 0.05, 0.1, 'square'); break;
        case 'buzz': this.tone(100, 96, 0.5, 0.07, 'sawtooth'); this.noise(0.45, 0.05, 4200, 3); break;
        case 'trip': this.noise(0.03, 0.45, 2400, 1.2); this.tone(190, 60, 0.16, 0.22, 'square'); break;
        case 'burn': this.noise(0.05, 0.4, 5200, 1); this.noise(0.3, 0.07, 6800, 2, 'bandpass', 0.04); break;
        case 'goal': this.tone(660, 660, 0.16, 0.07); this.tone(880, 880, 0.22, 0.07, 'sine', 0.11); break;
        case 'done': this.tone(523, 523, 0.18, 0.07); this.tone(659, 659, 0.18, 0.07, 'sine', 0.13); this.tone(784, 784, 0.34, 0.08, 'sine', 0.26); break;
        case 'wrong': this.tone(220, 180, 0.2, 0.07, 'triangle'); break;
        case 'ui': this.tone(520, 520, 0.03, 0.03); break;
        case 'record': this.noise(0.04, 0.12, 2800, 1.4); this.tone(740, 740, 0.07, 0.05, 'sine', 0.03); break;
      }
    } catch (e) { /* الصوت تحسين اختياري */ }
  }
  setAmbient(on) {
    if (!this.ctx) return;
    if (on && !this.amb) {
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = this.noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0.035;
      s.connect(f); f.connect(g); g.connect(this.master); s.start(); this.amb = s;
    } else if (!on && this.amb) { try { this.amb.stop(); } catch (e) {} this.amb = null; }
  }
}
