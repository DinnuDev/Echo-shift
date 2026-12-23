import { describe, it, expect, vi } from 'vitest';
import { detectCapabilities } from '../../src/sensors/CapabilityDetector.js';
import { SensorManager } from '../../src/sensors/SensorManager.js';
import { SensorFusionController } from '../../src/sensors/SensorFusionController.js';
import { HapticManager } from '../../src/sensors/HapticManager.js';
import { TouchGestureController } from '../../src/sensors/TouchGestureController.js';
import { MicrophoneController } from '../../src/sensors/MicrophoneController.js';
import { InputManager } from '../../src/utils/InputManager.js';
import { mergeSettings, DEFAULTS } from '../../src/game/Settings.js';
/** A pretend browser window whose sensors we control. */
function fakeWindow({ motion = true, ask = null, gum = null, vibrate = null, touch = 5, secure = true } = {}) {
  const w = new EventTarget(); w.now = 0; w.performance = { now: () => (w.live ? performance.now() : w.now) }; w.isSecureContext = secure; w.document = new EventTarget(); w.document.hidden = false; w.navigator = { maxTouchPoints: touch, permissions: { query: async () => ({ state: 'prompt' }) } };
  if (motion) { w.DeviceMotionEvent = class {}; w.DeviceOrientationEvent = class {}; if (ask) { w.DeviceMotionEvent.requestPermission = ask; w.DeviceOrientationEvent.requestPermission = ask; } } if (gum) { w.navigator.mediaDevices = { getUserMedia: gum }; w.AudioContext = class {}; } if (vibrate) w.navigator.vibrate = vibrate;
  w.tilt = (alpha, beta, gamma) => w.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha, beta, gamma })); w.jolt = (x) => w.dispatchEvent(Object.assign(new Event('devicemotion'), { acceleration: { x, y: 0, z: 0 } })); return w;
}
const S = () => mergeSettings();
describe('capability detection', () => {
  it('finds nothing in an empty browser', () => { const c = detectCapabilities({ navigator: {} }); expect([c.motion, c.microphone, c.camera, c.vibration]).toEqual(Array(4).fill('unsupported')); });
  it('explains insecure pages', () => expect(detectCapabilities(fakeWindow({ secure: false })).motion).toBe('insecure'));
  it('knows when iOS-style permission is needed', () => expect(detectCapabilities(fakeWindow({ ask: async () => 'granted' })).motionNeedsPermission).toBe(true));
  it('does not call vibration available on a desktop that merely has the function', () => expect(detectCapabilities(fakeWindow({ vibrate: () => true, touch: 0 })).vibration).toBe('no-hardware'));
  it('reports a policy block from an embedding page', () => { const w = fakeWindow(); w.document.featurePolicy = { allowsFeature: () => false }; expect(detectCapabilities(w).motion).toBe('blocked'); });
});
describe('permissions', () => {
  it('becomes active once real data arrives', async () => { const w = fakeWindow({ ask: async () => 'granted' }); w.live = true; const m = new SensorManager(S(), w); setTimeout(() => w.tilt(0, 40, 0), 20); expect(await m.request('motion')).toBe('active'); });
  it('handles a refusal and never asks twice', async () => { const ask = vi.fn(async () => 'denied'), m = new SensorManager(S(), fakeWindow({ ask })); expect(await m.request('motion')).toBe('denied'); expect(await m.request('motion')).toBe('denied'); expect(ask).toHaveBeenCalledTimes(2); /* one per API, both from the first request */ expect(m.canAsk('motion')).toBe(false); });
  it('notices missing hardware behind a present API', async () => { const w = fakeWindow(); w.live = true; const m = new SensorManager(S(), w); expect(await m.request('motion')).toBe('no-hardware'); }, 4000);
  it('tells a refused microphone from a missing one', async () => { const err = (name) => async () => { throw Object.assign(new Error(), { name }); }; expect(await new SensorManager(S(), fakeWindow({ gum: err('NotAllowedError') })).request('microphone')).toBe('denied'); expect(await new SensorManager(S(), fakeWindow({ gum: err('NotFoundError') })).request('microphone')).toBe('no-hardware'); });
  it('marks a silent sensor interrupted, then reconnects', async () => { const w = fakeWindow(); w.live = true; const m = new SensorManager(S(), w); setTimeout(() => w.tilt(0, 40, 0), 10); await m.request('motion'); w.live = false; w.now = 1e9; m.update(0.016); expect(m.status.motion).toBe('interrupted'); w.tilt(0, 40, 0); m.update(0.016); expect(m.status.motion).toBe('active'); });
});
async function live(settings = S()) { const w = fakeWindow(); w.live = true; const m = new SensorManager(settings, w); setTimeout(() => w.tilt(0, 40, 0), 5); await m.request('motion'); const i = new InputManager(settings, w); return { w, m, i, f: new SensorFusionController(m, i, settings), step(n = 40) { for (let k = 0; k < n; k++) { this.m.update(1 / 60); this.f.update(1 / 60); } } }; }
describe('calibration and fusion', () => {
  it('calibration makes the current pose the new zero', async () => { const r = await live(); r.w.tilt(0, 60, 25); r.step(); expect(Math.abs(r.m.orientation.tilt.x)).toBeGreaterThan(0.2); r.m.orientation.calibrate(); r.step(); expect(r.m.orientation.tilt.x).toBeCloseTo(0, 1); expect(r.m.orientation.tilt.y).toBeCloseTo(0, 1); });
  it('sensitivity scales the response', async () => { const a = await live(), s = S(); s.motionSensitivity = 2; const b = await live(s); for (const r of [a, b]) { r.w.tilt(0, 40, 8); r.step(); } expect(b.m.orientation.tilt.x).toBeGreaterThan(a.m.orientation.tilt.x * 1.5); });
  it('tilt walks the character only when that is chosen', async () => { const s = S(), r = await live(s); r.w.tilt(0, 40, 25); r.step(); expect(r.f.move.x).toBeCloseTo(0, 1); s.moveMethod = 'tilt'; r.step(); expect(r.f.move.x).toBeGreaterThan(0.6); expect(r.f.source).toBe('tilt'); });
  it('keys override tilt instead of adding to it', async () => { const s = S(); s.moveMethod = 'tilt'; const r = await live(s); r.w.tilt(0, 40, 25); r.i.down.add('KeyA'); r.step(); expect(r.f.move.x).toBeCloseTo(-1, 1); r.i.down.clear(); r.step(90); expect(r.f.move.x).toBeGreaterThan(0.6); });
  it('a shake becomes one pulse, and sensor-free mode mutes it', async () => { const s = S(), r = await live(s); const go = () => { let n = 0; for (let k = 0; k < 24; k++) { r.w.live = false; r.w.now += 30; r.w.jolt(k % 4 < 2 ? 25 : -25); r.f.update(1 / 60); if (r.f.events.pulse) n++; } return n; }; expect(go()).toBe(1); s.sensorFree = true; r.w.now += 5000; expect(go()).toBe(0); });
  it('twist accumulates from the device and from keys', async () => { const r = await live(); r.step(5); let sum = 0; for (let k = 0; k < 40; k++) { r.w.tilt(-k, 40, 0); r.m.update(1 / 60); r.f.update(1 / 60); sum += r.f.twistDelta; } expect(sum).toBeGreaterThan(0.2); const d = await live(); d.i.down.add('KeyQ'); sum = 0; for (let k = 0; k < 40; k++) { d.f.update(1 / 60); sum += d.f.twistDelta; } expect(sum).toBeLessThan(-0.4); });
});
describe('microphone analysis', () => {
  const feed = (mic, hz, amp, n) => { const t = Float32Array.from({ length: 2048 }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / 48000)), f = new Uint8Array(1024).fill(2); f[Math.round((hz / 48000) * 2048)] = 200; for (let i = 0; i < n; i++) mic.analyse(t, f, 48000, 1 / 60); };
  it('turns a hum into level and pitch, and quiet into nothing', () => { const m = new MicrophoneController(S(), null, {}); feed(m, 200, 0.001, 60); expect(m.hz).toBe(0); feed(m, 220, 0.2, 40); expect(m.level).toBeGreaterThan(0.5); expect(m.hz).toBeGreaterThan(215); expect(m.hz).toBeLessThan(225); expect(m.clap).toBe(false); });
});
describe('haptics', () => {
  it('scales the pattern, and rate-limits it', () => { const v = vi.fn(() => true), w = fakeWindow({ vibrate: v }), s = S(); s.hapticIntensity = 0.5; const h = new HapticManager(s, true, w); expect(h.play('success')).toBe(true); expect(v.mock.calls[0][0][4]).toBe(60); expect(h.play('success')).toBe(false); w.now = 1000; expect(h.play('success')).toBe(true); });
  it.each([['unsupported', false, () => true], ['refused', true, () => false], ['throwing', true, () => { throw new Error(); }]])('still shows the cue when vibration is %s', (_, sup, fn) => { const h = new HapticManager(S(), sup, fakeWindow({ vibrate: fn })), cue = vi.fn(); h.onCue = cue; expect(h.play('danger')).toBe(false); expect(cue).toHaveBeenCalledWith('danger', false); });
});
describe('touch gestures', () => {
  const rig = () => { const got = [], g = new TouchGestureController((t, d) => got.push([t, d])); return { g, got, has: (t) => got.filter((x) => x[0] === t).map((x) => x[1]) }; };
  it('tap and double tap', () => { const r = rig(); r.g.down(1, 50, 50, 0); r.g.up(1, 51, 50, 80); expect(r.has('tap').length).toBe(1); r.g.down(1, 50, 50, 200); r.g.up(1, 50, 50, 260); expect(r.has('doubletap').length).toBe(1); });
  it.each([['right', 100, 0], ['left', -100, 0], ['up', 0, -100], ['down', 0, 100]])('swipe %s', (d, x, y) => { const r = rig(); r.g.down(1, 200, 200, 0); r.g.move(1, 200 + x, 200 + y, 90); r.g.up(1, 200 + x, 200 + y, 120); expect(r.has('swipe')).toEqual([d]); expect(r.has('tap')).toEqual([]); });
  it('long press', () => { vi.useFakeTimers(); const r = rig(); r.g.down(1, 5, 5, 0); vi.advanceTimersByTime(600); expect(r.has('longpress').length).toBe(1); r.g.up(1, 5, 5, 650); expect(r.has('tap').length).toBe(0); vi.useRealTimers(); });
  it('pinch and two-finger rotation, without stray taps', () => { const r = rig(); r.g.down(1, 100, 100, 0); r.g.down(2, 200, 100, 5); r.g.move(2, 300, 100, 30); expect(r.has('zoom').reduce((a, b) => a * b, 1)).toBeCloseTo(2); r.g.move(2, 100, 300, 60); expect(r.has('rotate').reduce((a, b) => a + b, 0)).toBeCloseTo(Math.PI / 2); r.g.up(1, 100, 100, 80); r.g.up(2, 100, 300, 90); expect(r.has('tap').length + r.has('swipe').length).toBe(0); });
});
describe('settings', () => { it('keeps good values and drops damaged ones', () => { const s = mergeSettings({ music: 0.2, master: 'loud', fov: NaN, nonsense: 1, keys: { jump: 'KeyJ', pulse: 7 }, neutral: { g: [1] } }); expect(s.music).toBe(0.2); expect(s.master).toBe(DEFAULTS.master); expect(s.fov).toBe(DEFAULTS.fov); expect(s.nonsense).toBeUndefined(); expect(s.keys.jump).toBe('KeyJ'); expect(s.keys.pulse).toBe(DEFAULTS.keys.pulse); expect(s.neutral).toBeNull(); }); });
