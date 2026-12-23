/** Pointer Events in, gestures out. Works the same for fingers, pens and a mouse. */
export class TouchGestureController {
  constructor(emit) { this.emit = emit; this.p = new Map(); this.lastTap = null; this.multi = null; this.long = null; }
  attach(el) {
    this.el = el; const o = { passive: false }; const h = (f) => (e) => { e.preventDefault?.(); f.call(this, e); };
    this.l = { pointerdown: h((e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, e.pointerType, e.button); }), pointermove: h((e) => this.move(e.pointerId, e.clientX, e.clientY, e.timeStamp)), pointerup: h((e) => this.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)), pointercancel: h((e) => this.cancel(e.pointerId)), contextmenu: h(() => {}), wheel: h((e) => this.emit('zoom', Math.exp(-e.deltaY * 0.0016))) };
    for (const k in this.l) el.addEventListener(k, this.l[k], o);
  }
  detach() { for (const k in this.l) this.el.removeEventListener(k, this.l[k]); this.p.clear(); clearTimeout(this.long); }
  down(id, x, y, t, type = 'touch', button = 0) {
    this.p.set(id, { x, y, x0: x, y0: y, t0: t, type, button, moved: false }); clearTimeout(this.long);
    if (this.p.size === 1) { this.emit('strokestart', { x, y, id }); this.long = setTimeout(() => { const q = this.p.get(id); if (q && !q.moved) { q.long = true; this.emit('longpress', { x, y }); } }, 480); }
    if (this.p.size === 2) { this.multi = this.pair(); this.emit('strokecancel'); }
  }
  pair() { const [a, b] = [...this.p.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) }; }
  move(id, x, y) {
    const q = this.p.get(id); if (!q) return; const dx = x - q.x, dy = y - q.y; q.x = x; q.y = y; if (Math.hypot(x - q.x0, y - q.y0) > 10) { q.moved = true; clearTimeout(this.long); }
    if (this.p.size === 1) this.emit('drag', { dx, dy, x, y, id, type: q.type, button: q.button });
    else if (this.p.size === 2 && this.multi) { const n = this.pair(); let r = n.a - this.multi.a; if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; this.emit('zoom', n.d / this.multi.d); this.emit('rotate', r); this.multi = n; q.multi = true; for (const o of this.p.values()) o.multi = true; }
  }
  up(id, x, y, t) {
    const q = this.p.get(id); if (!q) return; this.p.delete(id); clearTimeout(this.long); this.multi = this.p.size === 2 ? this.pair() : null; if (q.multi) return; this.emit('strokeend', { x, y });
    const dt = t - q.t0, dx = x - q.x0, dy = y - q.y0, d = Math.hypot(dx, dy);
    if (d > 45 && dt < 420) this.emit('swipe', Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    else if (d <= 10 && !q.long && dt < 480) { if (this.lastTap && t - this.lastTap.t < 320 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 40) { this.emit('doubletap', { x, y }); this.lastTap = null; } else { this.emit('tap', { x, y, button: q.button }); this.lastTap = { x, y, t }; } }
  }
  cancel(id) { this.p.delete(id); clearTimeout(this.long); this.multi = null; this.emit('strokecancel'); }
}
