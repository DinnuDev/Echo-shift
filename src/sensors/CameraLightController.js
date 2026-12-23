import { brightSpot } from './signal.js';
/** Optional flashlight puzzle input. Frames shrink to 32x24 grey pixels, are measured, then overwritten. Runs only while the puzzle is open. */
export class CameraLightController {
  constructor(win = globalThis) { this.w = win; this.spot = null; this.acc = 0; }
  async start() {
    const d = this.w.document; this.stream = await this.w.navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 160 }, height: { ideal: 120 }, frameRate: { ideal: 15 } }, audio: false });
    this.video = Object.assign(d.createElement('video'), { muted: true, playsInline: true, srcObject: this.stream }); await this.video.play();
    this.cv = Object.assign(d.createElement('canvas'), { width: 32, height: 24 }); this.g = this.cv.getContext('2d', { willReadFrequently: true }); this.px = new Uint8Array(768);
  }
  update(dt) {
    if (!this.stream) return; this.acc += dt; if (this.acc < 0.08) return; this.acc = 0; this.g.drawImage(this.video, 0, 0, 32, 24); const d = this.g.getImageData(0, 0, 32, 24).data;
    for (let i = 0; i < 768; i++) this.px[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; this.spot = brightSpot(this.px, 32, 24);
  }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); if (this.video) this.video.srcObject = null; this.stream = null; this.spot = null; }
  get live() { return !!this.stream; }
}
