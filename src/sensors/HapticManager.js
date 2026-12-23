export const HAPTICS = { // [vibrate, pause, vibrate...] in ms
  collect: { p: [18], cool: 60 }, activate: { p: [30, 30, 45], cool: 120 }, success: { p: [35, 50, 35, 50, 120], cool: 400 }, wrong: { p: [70, 45, 70], cool: 300 },
  danger: { p: [22, 60, 22], cool: 420 }, charge: { p: [14], cool: 110 }, boss: { p: [160, 70, 90, 50, 220], cool: 900 }, pulse: { p: [55], cool: 200 }, tick: { p: [9], cool: 50 },
};
/** Vibrates when it can. Every cue is also announced through onCue, so the screen can show it to everyone. */
export class HapticManager {
  constructor(settings, supported, win = globalThis) { this.s = settings; this.supported = supported; this.w = win; this.last = {}; this.onCue = null; }
  play(name) {
    const h = HAPTICS[name]; if (!h) return false; const t = this.w.performance.now(); if (t - (this.last[name] ?? -1e9) < h.cool) return false; this.last[name] = t;
    let felt = false; // the web has no vibration strength, so intensity shortens or lengthens each buzz
    if (this.supported && this.s.haptics && this.s.hapticIntensity > 0) { try { felt = this.w.navigator.vibrate(h.p.map((v, i) => (i % 2 ? v : Math.max(5, Math.round(v * this.s.hapticIntensity))))) !== false; } catch { felt = false; } }
    this.onCue?.(name, felt); return felt;
  }
  stop() { try { if (this.supported) this.w.navigator.vibrate(0); } catch { /* not permitted */ } }
}
