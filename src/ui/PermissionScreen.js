import { h, svg, ICON } from './dom.js';
import { STATUS_TEXT } from '../sensors/CapabilityDetector.js';
const COPY = {
  motion: { icon: 'motion', title: 'Play by moving your phone?', why: 'Tilt to lean tables, turn the phone to turn gravity, and shake it to send out a pulse.', privacy: 'Movement is read only while the game is open, and never leaves this device.', alt: 'If you’d rather not, on-screen controls do everything.' },
  microphone: { icon: 'mic', title: 'Play with your voice?', why: 'Clap to reveal hidden paths, hum to tune the Forks, and use your breath to lift the Lung.', privacy: 'Sound is measured on this device, one moment at a time, and thrown away. Nothing is recorded, stored or sent.', alt: 'If you’d rather not, sliders and buttons do the same job.' },
  camera: { icon: 'torch', title: 'Shine a real light?', why: 'Point your camera at a torch or a lamp, and the game will steer its beam by where the light is.', privacy: 'Each picture is shrunk to 32 by 24 grey dots, measured on this device and thrown away. The camera turns off when you leave this puzzle.', alt: 'If you’d rather not, drag the beam by hand.' },
};
/** Explains a permission in plain words before the browser asks. "Not now" is remembered, so the game doesn't nag. */
export class PermissionScreen {
  constructor(ui) { this.ui = ui; }
  ask(kind) { const g = this.ui.g, c = COPY[kind]; return new Promise((res) => { const done = (v) => { close(); res(v); }; const note = h('p.note', { role: 'status' }); const yes = h('button.primary', { onclick: async () => { yes.disabled = true; note.textContent = 'Waiting for your answer…'; const st = await g.sensors.request(kind, g.audio.unlock()); if (st === 'active') { g.haptics.play('activate'); done(true); } else { note.textContent = STATUS_TEXT[st] + '. The on-screen controls will take over.'; yes.remove(); no.textContent = 'Continue'; no.focus(); } } }, kind === 'motion' ? 'Use motion' : kind === 'microphone' ? 'Use microphone' : 'Use camera'); const no = h('button', { onclick: () => { g.sensors.asked.add(kind); done(false); } }, 'Not now'); const close = this.ui.openModal(h('div.sheet.ask', {}, svg(ICON[c.icon], 'big'), h('h2', {}, c.title), h('p', {}, c.why), h('p.quiet', {}, c.privacy), h('p.quiet', {}, c.alt), note, h('div.row', {}, no, yes)), () => { g.sensors.asked.add(kind); done(false); }); yes.focus(); }); }
}
