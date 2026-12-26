'use strict';

/* 极简 WebAudio 合成音效，无需任何音频素材文件 */
class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggle() {
    this.muted = !this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (this.muted) return;
    const c = this.ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol) {
    if (this.muted) return;
    const c = this.ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    const gain = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 900;
    src.buffer = buf;
    gain.gain.value = vol || 0.05;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
  }

  hitLight() { this.tone(220, 0.09, 'square', 0.05, 90); this.noise(0.06, 0.04); }
  hitHeavy() { this.tone(120, 0.24, 'sawtooth', 0.07, 50); this.noise(0.16, 0.07); }
  block() { this.tone(420, 0.07, 'square', 0.045, 620); this.noise(0.05, 0.03); }
  guardBreak() { this.tone(260, 0.3, 'sawtooth', 0.06, 60); }
  jump() { this.tone(300, 0.1, 'triangle', 0.04, 480); }
  attack() { this.tone(520, 0.05, 'square', 0.02, 240); }
  countdown() { this.tone(440, 0.09, 'square', 0.04); }
  fight() { this.tone(660, 0.16, 'square', 0.05, 880); }
  ko() { this.tone(180, 0.8, 'sawtooth', 0.08, 45); }
  victory() {
    this.tone(523, 0.12, 'square', 0.05);
    setTimeout(() => this.tone(659, 0.12, 'square', 0.05), 120);
    setTimeout(() => this.tone(784, 0.3, 'square', 0.055), 240);
  }
  defeat() {
    this.tone(330, 0.18, 'square', 0.05);
    setTimeout(() => this.tone(247, 0.18, 'square', 0.05), 180);
    setTimeout(() => this.tone(165, 0.45, 'sawtooth', 0.055), 360);
  }
}
