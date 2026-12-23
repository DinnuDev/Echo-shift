import { Emitter } from '../utils/util.js';
import { detectCapabilities } from './CapabilityDetector.js';
import { OrientationController } from './OrientationController.js';
import { MotionController } from './MotionController.js';
import { MicrophoneController } from './MicrophoneController.js';
import { CameraLightController } from './CameraLightController.js';
import { HapticManager } from './HapticManager.js';

/** Single owner of every sensor: detection, permission, liveness, interruption and reconnection. */
export class SensorManager extends Emitter {
  constructor(settings, win = globalThis) {
    super(); this.s = settings; this.w = win; this.caps = detectCapabilities(win); this.asked = new Set();
    this.status = { motion: this.caps.motion, microphone: this.caps.microphone, camera: this.caps.camera, vibration: this.caps.vibration === 'available' ? 'active' : this.caps.vibration, touch: this.caps.touch };
    this.orientation = new OrientationController(settings, win); this.motion = new MotionController(settings, () => this.emit('shake'), win); if (settings.neutral) this.orientation.neutral = settings.neutral;
    this.mic = new MicrophoneController(settings, () => this.set('microphone', 'interrupted'), win); this.cam = new CameraLightController(win); this.haptics = new HapticManager(settings, this.caps.vibration === 'available', win);
    win.document?.addEventListener('visibilitychange', () => { if (win.document.hidden) { this.haptics.stop(); this.mic.listen(false); this.stopCamera(); } });
    for (const [name, key] of [['microphone', 'microphone'], ['camera', 'camera']]) win.navigator?.permissions?.query?.({ name }).then((p) => { p.onchange = () => { if (p.state === 'denied') { this[key === 'camera' ? 'cam' : 'mic'].stop(); this.set(key, 'denied'); } else if (this.status[key] === 'denied') this.set(key, 'available'); }; }).catch(() => {});
  }
  set(k, v) { if (this.status[k] !== v) { this.status[k] = v; this.emit('status', k, v); } }
  /** True only when asking could help: never re-prompts after a "no", never asks for what isn't there. */
  canAsk(k) { return ['available', 'off', 'interrupted'].includes(this.status[k]) && !this.busy; }
  active(k) { return this.status[k] === 'active'; }
  /** Must be called from a tap or click. Resolves to the resulting status. */
  async request(kind, audioCtx) {
    if (!this.canAsk(kind)) return this.status[kind]; this.busy = true; const before = this.status[kind]; this.set(kind, 'requesting'); this.asked.add(kind);
    try {
      if (kind === 'motion') {
        const asks = [this.w.DeviceMotionEvent, this.w.DeviceOrientationEvent].filter((E) => typeof E?.requestPermission === 'function').map((E) => E.requestPermission()); // both inside the same tap, as Safari requires
        if ((await Promise.all(asks)).some((r) => r !== 'granted')) throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
        this.orientation.start(); this.motion.start(); // desktops expose these events but never send data, so wait for proof
        const t0 = this.w.performance.now(); while (!this.orientation.live && this.w.performance.now() - t0 < 1800) await new Promise((r) => setTimeout(r, 50));
        if (!this.orientation.live) { this.orientation.stop(); this.motion.stop(); this.set(kind, 'no-hardware'); } else { this.orientation.calibrate(); this.set(kind, 'active'); }
      } else if (kind === 'microphone') { await this.mic.start(audioCtx); this.set(kind, 'active'); } else if (kind === 'camera') { await this.cam.start(); this.set(kind, 'active'); }
    } catch (e) { this.set(kind, ['NotAllowedError', 'SecurityError'].includes(e.name) ? 'denied' : ['NotFoundError', 'OverconstrainedError'].includes(e.name) ? 'no-hardware' : before === 'requesting' ? 'available' : before); }
    finally { this.busy = false; } return this.status[kind];
  }
  disable(kind) { if (!this.active(kind) && this.status[kind] !== 'interrupted') return; if (kind === 'motion') { this.orientation.stop(); this.motion.stop(); } if (kind === 'microphone') this.mic.stop(); if (kind === 'camera') this.cam.stop(); this.set(kind, 'off'); }
  stopCamera() { if (this.cam.live) { this.cam.stop(); this.set('camera', 'available'); } }
  update(dt) {
    const st = this.status.motion; if (st === 'active' || st === 'interrupted') { const live = this.orientation.live; if (st === 'active' && !live) this.set('motion', 'interrupted'); if (st === 'interrupted' && live) this.set('motion', 'active'); this.orientation.update(dt); }
    if (this.mic.stream) this.mic.update(dt); this.cam.update(dt);
  }
  dispose() { this.orientation.stop(); this.motion.stop(); this.mic.stop(); this.cam.stop(); }
}
