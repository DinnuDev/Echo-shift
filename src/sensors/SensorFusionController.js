import { clamp, damp } from '../utils/util.js';
/** Merges every input into one stable set of controls. One source drives movement at a time, so sources never fight:
 *  the highest-priority source with real input wins, and control crossfades instead of snapping. */
export class SensorFusionController {
  constructor(sensors, input, settings) {
    this.sensors = sensors; this.input = input; this.s = settings; this.move = { x: 0, y: 0 }; this.tilt = { x: 0, y: 0 }; this.source = 'keys'; this.quiet = 99; this.twistRate = 0; this.twistDelta = 0; this.lastTwist = null;
    this.sound = { level: 0, hz: 0, clap: false, live: false }; this.manual = { level: 0, hz: 220, on: false }; this.events = { pulse: false, clap: false }; this.queue = { pulse: false, clap: false }; this.drag = { x: 0, y: 0 }; this.gesture = { twist: 0, zoom: 1 }; this.wantsTilt = false;
    sensors.on('shake', () => { if (settings.shakeEnabled && !settings.sensorFree) this.queue.pulse = true; });
  }
  trigger(name) { this.queue[name] = true; }
  get motionOn() { return this.sensors.active('motion') && !this.s.sensorFree; }
  pickSource() { const i = this.input, pref = this.s.moveMethod; const c = { keys: i.keyVector(), stick: i.stick, pad: i.padVector(), tilt: this.motionOn && (pref === 'tilt' || this.wantsTilt) ? this.sensors.orientation.tilt : { x: 0, y: 0 } };
    const order = pref === 'tilt' ? ['keys', 'pad', 'tilt', 'stick'] : ['keys', 'pad', 'stick', 'tilt']; const mag = (k) => Math.hypot(c[k].x, c[k].y);
    const best = order.find((k) => mag(k) > 0.05); return { best, v: best ? c[best] : { x: 0, y: 0 } }; }
  update(dt) {
    const { best, v } = this.pickSource(); this.quiet += dt;
    if (best && best !== this.source && (this.quiet > 0.18 || best === 'keys')) this.source = best; if (best === this.source) this.quiet = 0;
    const t = best === this.source ? v : { x: 0, y: 0 }, m = Math.hypot(t.x, t.y), k = m > 1 ? 1 / m : 1;
    this.move.x = damp(this.move.x, t.x * k, 16, dt); this.move.y = damp(this.move.y, t.y * k, 16, dt);
    // tilt for puzzles: device tilt and keys both work, plus a drag nudge that springs back
    this.drag.x = damp(this.drag.x, 0, this.dragging ? 0 : 5, dt); this.drag.y = damp(this.drag.y, 0, this.dragging ? 0 : 5, dt); const key = this.input.keyVector(), st = this.input.stick, dev = this.motionOn ? this.sensors.orientation.tilt : { x: 0, y: 0 };
    const hand = Math.hypot(key.x + st.x + this.drag.x, key.y + st.y + this.drag.y) > 0.04, tx = hand ? key.x + st.x + this.drag.x : dev.x, ty = hand ? key.y + st.y + this.drag.y : dev.y; // hands override the device, never add to it
    this.tilt.x = damp(this.tilt.x, clamp(tx, -1, 1), 11, dt); this.tilt.y = damp(this.tilt.y, clamp(ty, -1, 1), 11, dt);
    this.twistRate = damp(this.twistRate, this.input.twistAxis() * 1.5, 14, dt); this.twistDelta = this.twistRate * dt + this.gesture.twist; this.gesture.twist = 0;
    if (this.motionOn) { const w = this.sensors.orientation.twist; if (this.lastTwist !== null && Math.abs(w - this.lastTwist) < 1) this.twistDelta += (w - this.lastTwist) * 1.25; this.lastTwist = w; } else this.lastTwist = null;
    this.zoom = this.gesture.zoom; this.gesture.zoom = 1;
    const mic = this.sensors.mic, live = this.sensors.active('microphone') && mic.listening && !this.s.sensorFree; const S = this.sound; S.live = live; // whichever is louder wins, so the slider always works
    S.level = Math.max(live ? mic.level : 0, this.manual.on ? this.manual.level : 0); S.hz = this.manual.on ? this.manual.hz : live ? mic.hz : 0;
    this.events.clap = this.queue.clap || (live && mic.clap); this.events.pulse = this.queue.pulse; this.queue.clap = this.queue.pulse = false;
  }
  /** Absolute twist of the device for snap gestures, or 0 without motion. */
  get deviceTwist() { return this.motionOn ? this.sensors.orientation.twist : 0; }
}
