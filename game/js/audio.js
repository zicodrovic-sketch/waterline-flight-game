// WATERLINE sound: everything is synthesized with WebAudio — twin props,
// scoop spray, the drop whoosh, fire crackle and little mission chimes.
// No audio files, no network. Starts on the first key press or click.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.sprayGain = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Twin-prop drone: two detuned saws through a lowpass, pitch follows RPM.
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.engineOsc = [ctx.createOscillator(), ctx.createOscillator()];
    this.engineOsc[0].type = 'sawtooth'; this.engineOsc[1].type = 'square';
    this.engineOsc[0].frequency.value = 62; this.engineOsc[1].frequency.value = 93;
    for (const o of this.engineOsc) { o.connect(filter); o.start(); }
    filter.connect(this.engineGain); this.engineGain.connect(this.master);

    // Looping filtered noise for spray / wind, gain driven by the game.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const spray = ctx.createBufferSource(); spray.buffer = buf; spray.loop = true;
    const sprayFilter = ctx.createBiquadFilter();
    sprayFilter.type = 'bandpass'; sprayFilter.frequency.value = 1800; sprayFilter.Q.value = 0.6;
    this.sprayGain = ctx.createGain(); this.sprayGain.gain.value = 0;
    spray.connect(sprayFilter); sprayFilter.connect(this.sprayGain);
    this.sprayGain.connect(this.master); spray.start();
  }

  setEngine(throttle, speedKts, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 48 + throttle * 74 + speedKts * 0.12 : 0;
    this.engineOsc[0].frequency.setTargetAtTime(rpm, t, 0.12);
    this.engineOsc[1].frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.12);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.15);
  }

  setSpray(amount) {
    if (!this.ctx) return;
    this.sprayGain.gain.setTargetAtTime(Math.min(0.34, amount), this.ctx.currentTime, 0.08);
  }

  blip(freq, dur = 0.14, type = 'sine', gain = 0.16, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  chime() { this.blip(880, 0.16); setTimeout(() => this.blip(1318, 0.22), 110); }
  ringBell() { this.blip(1568, 0.3, 'triangle', 0.14); }
  alarm() { this.blip(1244, 0.11, 'square', 0.05); }
  thud() { this.blip(70, 0.3, 'sine', 0.3, 38); }

  dropWhoosh() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(320, t + 0.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.95);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }
}
