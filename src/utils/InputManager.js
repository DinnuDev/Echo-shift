export const DEFAULT_KEYS = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', run: 'ShiftLeft', interact: 'KeyF', pulse: 'KeyX', clap: 'KeyC', twistLeft: 'KeyQ', twistRight: 'KeyE' };
export const KEY_LABELS = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', jump: 'Jump, or sound a note at a puzzle', run: 'Sprint', interact: 'Interact, hold to charge', pulse: 'Energy pulse (shake)', clap: 'Clap', twistLeft: 'Rotate left', twistRight: 'Rotate right' };
export const keyName = (c) => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' })[c] ?? c.replace(/^Key|^Digit/, '');
/** Keyboard, on-screen stick and gamepad state, plus one-shot action events. Arrow keys always move as well. */
export class InputManager {
  constructor(settings, win = globalThis) {
    this.s = settings; this.w = win; this.down = new Set(); this.pressed = new Set(); this.stick = { x: 0, y: 0 }; this.held = { interact: false, jump: false }; this.enabled = true; this.capture = null; this.onKey = null;
    this.kd = (e) => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; } if (/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName) && e.target.type !== 'range') return; if (e.target?.type === 'range' && e.code.startsWith('Arrow')) return; if (!this.enabled) { this.onKey?.(e); return; } if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.pressed.add(e.code); this.onKey?.(e); } };
    this.ku = (e) => this.down.delete(e.code); this.bl = () => { this.down.clear(); this.stick = { x: 0, y: 0 }; this.held = { interact: false, jump: false }; };
    win.addEventListener('keydown', this.kd); win.addEventListener('keyup', this.ku); win.addEventListener('blur', this.bl);
  }
  key(a) { return this.enabled && this.down.has(this.s.keys[a]); }
  hit(a) { return this.enabled && this.pressed.has(this.s.keys[a]); }
  press(a) { this.pressed.add(this.s.keys[a]); }
  keyVector() { if (!this.enabled) return { x: 0, y: 0 }; const d = this.down, k = this.s.keys, on = (a, b) => (d.has(k[a]) || d.has(b) ? 1 : 0); const x = on('right', 'ArrowRight') - on('left', 'ArrowLeft'), y = on('forward', 'ArrowUp') - on('back', 'ArrowDown'), m = Math.hypot(x, y) || 1; return { x: x / m, y: y / m }; }
  twistAxis() { return (this.key('twistRight') ? 1 : 0) - (this.key('twistLeft') ? 1 : 0) + (this.pad?.buttons[5]?.pressed ? 1 : 0) - (this.pad?.buttons[4]?.pressed ? 1 : 0); }
  padVector() { if (!this.pad || !this.enabled) return { x: 0, y: 0 }; const [x, y] = this.pad.axes, m = Math.hypot(x, y); return m > 0.18 ? { x, y: -y } : { x: 0, y: 0 }; }
  poll() { const g = this.w.navigator?.getGamepads?.(); this.pad = g ? [...g].find((p) => p?.connected && p.axes.length >= 4) ?? null : null; if (this.pad) { this.pb ??= []; const map = { 0: 'jump', 2: 'interact', 1: 'clap', 3: 'pulse' }; for (const i in map) { const p = this.pad.buttons[i]?.pressed; if (p && !this.pb[i]) this.press(map[i]); this.pb[i] = p; } } }
  get interactHeld() { return this.key('interact') || this.held.interact || !!this.pad?.buttons[2]?.pressed; }
  get jumpHeld() { return this.key('jump') || this.held.jump || !!this.pad?.buttons[0]?.pressed; }
  endFrame() { this.pressed.clear(); }
}
