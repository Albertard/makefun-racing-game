// Synthesised sound: no audio files, everything comes from the
// WebAudio API. A sawtooth engine hum follows the player's speed, a
// short beep marks each countdown light, a two-note chime marks a lap
// and a soft thud marks a wall hit. M toggles mute; audio only starts
// after the first user gesture, as browsers require.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.started = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 480;
    this.engineFilter.Q.value = 2.5;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.started = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
  }

  // speedRatio 0..1, drifting true while the handbrake is held.
  updateEngine(speedRatio, drifting) {
    if (!this.ctx || !this.engineGain) return;
    const target = this.muted ? 0 : 0.045 + speedRatio * 0.075;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    const freq = 52 + speedRatio * 175 + (drifting ? 26 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + speedRatio * 1500, this.ctx.currentTime, 0.1);
  }

  beep(freq, durationMs, volume, whenMs = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + whenMs / 1000;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationMs / 1000);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + durationMs / 1000 + 0.05);
  }

  countdownBeep(isGo) {
    this.beep(isGo ? 880 : 440, isGo ? 420 : 160, 0.16);
  }

  lapChime() {
    this.beep(660, 140, 0.14);
    this.beep(990, 260, 0.14, 130);
  }

  checkpointTick() {
    this.beep(1200, 70, 0.07);
  }

  wallThud() {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.14);
    gain.gain.setValueAtTime(0.22, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  }
}
