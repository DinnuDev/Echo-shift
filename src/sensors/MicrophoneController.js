import { ClapDetector, NoiseGate, detectPitch, rms } from './signal.js';
/** Live analysis only: samples are read into one reused buffer, measured, and overwritten. Nothing is stored or sent. */
export class MicrophoneController {
  constructor(settings, onEnded, win = globalThis) { this.s = settings; this.w = win; this.onEnded = onEnded; this.gate = new NoiseGate(settings.micFloor); this.claps = new ClapDetector(); this.level = 0; this.hz = 0; this.clarity = 0; this.clap = false; this.hold = 0; this.stream = null; this.listening = false; }
  async start(ctx) {
    this.stream = await this.w.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false }); // filters would erase a hum
    this.ctx = ctx; this.src = ctx.createMediaStreamSource(this.stream); this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 65;
    this.an = ctx.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = 0; this.src.connect(this.hp).connect(this.an); // never connected to the speakers
    this.time = new Float32Array(2048); this.freq = new Uint8Array(1024); this.stream.getAudioTracks()[0].addEventListener('ended', () => { this.stop(); this.onEnded?.(); }); this.listen(false);
  }
  /** The track is switched off whenever no puzzle is listening. */
  listen(on) { this.listening = on; this.stream?.getAudioTracks().forEach((t) => { t.enabled = on; }); if (!on) { this.level = 0; this.hz = 0; this.clap = false; } }
  /** Ignore input briefly while the game itself is making a sound that the microphone would hear. */
  ignore(seconds) { this.hold = Math.max(this.hold, seconds); }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.src?.disconnect(); this.stream = null; this.level = 0; this.listening = false; }
  get live() { return !!this.stream && this.stream.getAudioTracks()[0]?.readyState === 'live'; }
  update(dt) {
    this.clap = false; if (!this.live || !this.listening) return; this.hold -= dt; if (this.hold > 0) { this.level = 0; this.hz = 0; return; }
    this.an.getFloatTimeDomainData(this.time); this.an.getByteFrequencyData(this.freq); this.analyse(this.time, this.freq, this.ctx.sampleRate, dt);
  }
  analyse(time, freq, rate, dt) {
    let peak = 0; for (let i = time.length - 1; i > time.length - 900 && i >= 0; i--) peak = Math.max(peak, Math.abs(time[i]));
    let hi = 0, all = 1; const split = Math.floor((1800 / rate) * freq.length * 2); for (let i = 2; i < freq.length; i++) { all += freq[i]; if (i > split) hi += freq[i]; }
    const p = detectPitch(time, rate); this.clarity = p.clarity; this.level = this.gate.next(rms(time), dt, this.s.micSensitivity);
    this.hz = p.clarity > 0.82 && this.level > 0.08 ? (this.hz > 0 && Math.abs(Math.log2(p.hz / this.hz)) < 0.3 ? this.hz + (p.hz - this.hz) * 0.35 : p.hz) : 0;
    this.clap = this.claps.next({ peak, highRatio: hi / all, clarity: p.clarity }, dt, this.s.micSensitivity);
  }
}
