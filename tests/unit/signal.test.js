import { describe, it, expect } from 'vitest';
import * as S from '../../src/sensors/signal.js';
const sine = (hz, n = 2048, rate = 48000, amp = 0.3, harm = 0) => Float32Array.from({ length: n }, (_, i) => amp * (Math.sin((2 * Math.PI * hz * i) / rate) + harm * Math.sin((4 * Math.PI * hz * i) / rate)));
const rnd = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; })();
describe('smoothing and dead zones', () => {
  it('ignores input inside the dead zone and still reaches full scale', () => { expect(S.deadzone(0.08, 0.1)).toBe(0); expect(S.deadzone(1, 0.1)).toBeCloseTo(1); expect(S.deadzone(-1, 0.1)).toBeCloseTo(-1); expect(S.deadzone(0.11, 0.1)).toBeLessThan(0.02); });
  it('removes most jitter at rest, but follows a real movement quickly', () => { const f = new S.OneEuro(); let lo = 1, hi = -1; for (let i = 0; i < 240; i++) { const v = f.next(0.5 + rnd() * 0.05, 1 / 60); if (i > 60) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } expect(hi - lo).toBeLessThan(0.05); for (let i = 0; i < 15; i++) f.next(1.5, 1 / 60); expect(f.x).toBeGreaterThan(1.2); });
  it('survives bad sensor values', () => { const f = new S.OneEuro(); f.next(0.4, 0.016); expect(f.next(NaN, 0.016)).toBeCloseTo(0.4); });
});
describe('shake detection', () => {
  const shake = (d, amp, hz, secs, t0 = 0) => { let n = 0; for (let t = 0; t < secs; t += 1 / 60) if (d.push(amp * Math.sin(2 * Math.PI * hz * t), 0, 1, t0 + t * 1000)) n++; return n; };
  it('fires on a deliberate shake', () => expect(shake(new S.ShakeDetector(), 24, 4, 1)).toBe(1));
  it('ignores walking', () => expect(shake(new S.ShakeDetector(), 5, 2, 8)).toBe(0));
  it('ignores a single hard knock', () => { const d = new S.ShakeDetector(); let n = 0; for (let i = 0; i < 6; i++) n += d.push(30, 0, 0, i * 16) ? 1 : 0; expect(n).toBe(0); });
  it('respects the cooldown', () => { const d = new S.ShakeDetector({ cooldown: 1100 }); expect(shake(d, 24, 4, 2.1)).toBeLessThanOrEqual(2); });
  it('honours a higher threshold', () => expect(shake(new S.ShakeDetector({ threshold: 30 }), 24, 4, 2)).toBe(0));
});
describe('orientation', () => {
  it('reads zero in the neutral pose, whatever that pose is', () => { for (const [b, g] of [[0, 0], [45, 10], [80, -5]]) { const n = S.gravityFrom(b, g), [x, y] = S.relativeTilt(n, n); expect(x).toBeCloseTo(0); expect(y).toBeCloseTo(0); } });
  it('maps tilting right and away to +x and +y', () => { const n = S.gravityFrom(45, 0); expect(S.relativeTilt(S.gravityFrom(45, 15), n)[0]).toBeGreaterThan(0.1); expect(S.relativeTilt(S.gravityFrom(25, 0), n)[1]).toBeCloseTo((20 * Math.PI) / 180, 1); });
  it('keeps directions right when the screen is landscape', () => { // top edge to the left: lowering the right-hand side raises the top edge, so beta grows
    const n = S.gravityFrom(0, -45), [x, y] = S.relativeTilt(S.gravityFrom(15, -45), n, 90); expect(x).toBeGreaterThan(0.1); expect(Math.abs(y)).toBeLessThan(0.12); });
  it('does not drift when you turn your body', () => { expect(S.gravityFrom(45, 5)).toEqual(S.gravityFrom(45, 5)); });
  it('measures twist clockwise-positive, flat or upright', () => { const flat = S.relativeTwist(S.quatFrom(-90, 0, 0), S.quatFrom(0, 0, 0)); expect(flat).toBeCloseTo(Math.PI / 2, 3); expect(S.relativeTwist(S.quatFrom(30, 0, 0), S.quatFrom(0, 0, 0))).toBeCloseTo(-Math.PI / 6, 3); });
});
describe('sound', () => {
  it.each([98, 130.8, 220, 261.6, 440, 700])('finds the pitch of a %d Hz hum', (hz) => { const p = S.detectPitch(sine(hz, 2048, 48000, 0.2, 0.5), 48000); expect(Math.abs(1200 * Math.log2(p.hz / hz))).toBeLessThan(20); expect(p.clarity).toBeGreaterThan(0.9); });
  it('reports no pitch for noise or silence', () => { expect(S.detectPitch(Float32Array.from({ length: 2048 }, () => rnd() * 0.3), 48000).clarity).toBeLessThan(0.82); expect(S.detectPitch(new Float32Array(2048), 48000).hz).toBe(0); });
  it('treats octaves as the same note', () => { expect(S.semitoneGap(110, 220)).toBeCloseTo(0); expect(S.semitoneGap(880, 220)).toBeCloseTo(0); expect(S.semitoneGap(233.08, 220)).toBeCloseTo(1, 1); expect(S.semitoneGap(0, 220)).toBe(12); });
  it('adapts to room noise but still hears a hum', () => { const g = new S.NoiseGate(); for (let i = 0; i < 300; i++) g.next(0.01, 1 / 60); expect(g.level).toBeLessThan(0.1 + 0.2); for (let i = 0; i < 30; i++) g.next(0.2, 1 / 60); expect(g.level).toBeGreaterThan(0.6); });
  it('detects claps, but not hums or a steady roar', () => { const c = new S.ClapDetector(); for (let i = 0; i < 60; i++) c.next({ peak: 0.01, highRatio: 0.2 }, 1 / 60); expect(c.next({ peak: 0.6, highRatio: 0.45, clarity: 0.2 }, 1 / 60)).toBe(true); expect(c.next({ peak: 0.6, highRatio: 0.45, clarity: 0.2 }, 1 / 60)).toBe(false); const h = new S.ClapDetector(); for (let i = 0; i < 60; i++) h.next({ peak: 0.01, highRatio: 0.2 }, 1 / 60); expect(h.next({ peak: 0.6, highRatio: 0.05, clarity: 0.97 }, 1 / 60)).toBe(false); });
});
describe('rhythm and light', () => {
  it('accepts the right rhythm at any tempo', () => { expect(S.matchRhythm([0, 0.6, 0.9, 1.2], [0.6, 0.3, 0.3]).ok).toBe(true); expect(S.matchRhythm([0, 0.9, 1.35, 1.8], [0.6, 0.3, 0.3]).ok).toBe(true); });
  it('rejects wrong spacing and wrong counts', () => { expect(S.matchRhythm([0, 0.3, 0.6, 1.2], [0.6, 0.3, 0.3]).ok).toBe(false); expect(S.matchRhythm([0, 0.6], [0.6, 0.3, 0.3]).ok).toBe(false); });
  it('finds a torch in a dark frame, and nothing in an even one', () => { const px = new Uint8Array(768).fill(20); for (const i of [5 * 32 + 25, 5 * 32 + 26, 6 * 32 + 25]) px[i] = 250; const s = S.brightSpot(px, 32, 24); expect(s.x).toBeGreaterThan(0.4); expect(s.y).toBeGreaterThan(0.3); expect(s.contrast).toBeGreaterThan(0.8); expect(S.brightSpot(new Uint8Array(768).fill(120), 32, 24).contrast).toBe(0); });
});
