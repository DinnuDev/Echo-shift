export const STATE = { LOADING: 'loading', MENU: 'menu', PLAY: 'play', PAUSED: 'paused' };
const NEXT = { loading: ['menu', 'play'], menu: ['play', 'loading', 'menu'], play: ['paused', 'menu', 'loading', 'play'], paused: ['play', 'menu', 'loading'] };
/** Small explicit state machine, so impossible transitions are refused instead of half-happening. */
export class GameState { constructor(onChange) { this.now = 'loading'; this.onChange = onChange; } go(to) { if (!NEXT[this.now].includes(to)) return false; const from = this.now; this.now = to; this.onChange?.(to, from); return true; } is(...s) { return s.includes(this.now); } }
