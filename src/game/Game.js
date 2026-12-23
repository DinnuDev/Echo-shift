import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AmbientOcclusionPass } from '../utils/AmbientOcclusion.js';
import { GameLoop } from './GameLoop.js';
import { GameState } from './GameState.js';
import { CHAPTERS } from './story.js';
import { Environment } from '../world/Environment.js';
import { WorldManager } from '../world/WorldManager.js';
import { U, setFine } from '../world/Materials.js';
import { Aura } from '../player/Aura.js';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera.js';
import { InputManager } from '../utils/InputManager.js';
import { PRESETS, PerformanceManager, autoPreset, isSoftware, rendererName } from '../utils/PerformanceManager.js';
import { SensorManager } from '../sensors/SensorManager.js';
import { SensorFusionController } from '../sensors/SensorFusionController.js';
import { TouchGestureController } from '../sensors/TouchGestureController.js';
import { PuzzleManager } from '../puzzles/PuzzleManager.js';
import { AudioManager } from '../audio/AudioManager.js';
import { UI } from '../ui/UI.js';
import { loadAssets, loadDetail } from '../utils/assets.js';
import { clamp, damp } from '../utils/util.js';
import { DisplayManager } from '../utils/display.js';
import { freshSave } from '../save/SaveManager.js';
import { MenuScene } from '../world/chapters/menu.js';

const LOADERS = [() => import('../world/chapters/ch1.js'), () => import('../world/chapters/ch2.js'), () => import('../world/chapters/ch3.js'), () => import('../world/chapters/ch4.js'), () => import('../world/chapters/ch5.js')];
/** Last touch: a little contrast, richer mid-tones, crisper edges and a soft vignette. */
const GRADE = { uniforms: { tDiffuse: { value: null }, px: { value: new T.Vector2(1, 1) } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; varying vec2 u;
  void main(){ vec3 c = texture2D(tDiffuse, u).rgb, n = texture2D(tDiffuse, u + vec2(px.x, 0.)).rgb + texture2D(tDiffuse, u - vec2(px.x, 0.)).rgb + texture2D(tDiffuse, u + vec2(0., px.y)).rgb + texture2D(tDiffuse, u - vec2(0., px.y)).rgb; c = clamp(c + clamp(c - n * .25, -.08, .08) * .55, 0., 1.);
  c = mix(c, c * c * (3. - 2. * c), .34); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.1); vec2 q = u - .5; c *= 1. - dot(q, q) * .42; c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }` };
export class Game {
  constructor(canvas, settings, saves) {
    this.s = settings; this.saves = saves; this.canvas = canvas; this.save = freshSave(); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && this.display?.locked && this.state.is('play')) this.pause(); }); this.energy = 1; this.hasCore = false; this.timers = []; this.pulseR = 0; this.pulseSpeed = 0; this.holdT = 0; this.safe = null; this.inCine = false; this.coolPulse = 0; this.time = 0;
    const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: this.quality.msaa > 0 && !this.quality.bloom, powerPreference: 'high-performance', stencil: false })); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.24; r.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene(); this.cam3 = new T.PerspectiveCamera(settings.fov, 1, 0.08, 420); this.env = new Environment(r, this.scene); this.world = new WorldManager(this.scene, this.env, this.quality); this.state = new GameState(); this.display = new DisplayManager(settings); this.audio = new AudioManager(settings); this.sensors = new SensorManager(settings); this.haptics = this.sensors.haptics; this.input = new InputManager(settings); this.fusion = new SensorFusionController(this.sensors, this.input, settings); this.puzzles = new PuzzleManager(this); this.camera = new ThirdPersonCamera(this.cam3, this.world, settings); this.perf = new PerformanceManager(() => this.resize(), 55, () => this.stepDown()); this.ray = new T.Raycaster();
    this.loop = new GameLoop((dt) => this.update(dt), (dt, raw) => { this.render(dt); this.perf.frame(raw); }); this.ui = new UI(this); this.sensors.haptics.onCue = (n, felt) => this.ui.hapticCue(n, felt); this.audio.onSound = (n) => this.ui.soundCue(n);
    this.gestures = new TouchGestureController((t, d) => this.onGesture(t, d)); this.gestures.attach(canvas); addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state.is('play')) this.pause(); this.audio.suspend(true); this.loop.stop(); } else { this.audio.suspend(false); this.loop.start(); } });
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas && this.state.is('play')) { if (this.puzzles.active) this.puzzleDrag(e.movementX, e.movementY); else this.camera.orbit(e.movementX, e.movementY); } }); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.fatal('The graphics driver restarted. Reload the page to carry on from your last checkpoint.'); });
  }
  get quality() { return PRESETS[this.s.quality === 'auto' ? (this.autoQ ??= autoPreset(globalThis, (this.gpu ??= rendererName()))) : this.s.quality]; }
  get body() { return this.aura.body; }
  async init(progress) { await loadAssets(progress, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), this.quality.detail > 0); this.aura = new Aura(this.scene, this.world); Object.assign(this.body.events, { jump: () => this.audio.play('jump', this.body.p), land: (v, t) => { if (t > 0.25) { this.audio.play('land', this.body.p, clamp(v / 9)); this.aura.anim.land = clamp(v / 12, 0.1, 1); if (v > 9) this.haptics.play('tick'); this.world.puff(this.body.p, Math.round(4 + clamp(v / 10) * 10), 0.8 + v * 0.12); } }, skid: () => { this.audio.play('step', this.body.p, 1.5); this.world.puff(this.body.p, 7, 0.7, this.body.v.x * 0.35, this.body.v.z * 0.35); }, climb: () => { this.audio.play('step', this.body.p, 1.1); this.haptics.play('tick'); } }); this.applyGraphics(); }
  applyGraphics() {
    const q = this.quality, r = this.renderer; this.world.q = q; setFine(q.bloom); this.env.pool.forEach((l) => (l.visible = !q.simple)); this.aura.mats.plate.clearcoat = q.simple ? 0 : 0.3; r.shadowMap.enabled = q.shadows > 0; this.env.key.castShadow = q.shadows > 0; if (q.shadows && this.env.key.shadow.mapSize.x !== q.shadows) { this.env.key.shadow.mapSize.set(q.shadows, q.shadows); this.env.key.shadow.map?.dispose(); this.env.key.shadow.map = null; }
    this.composer?.dispose(); this.composer = null; if (q.bloom) { const c = new EffectComposer(r, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: q.msaa, depthTexture: q.ao ? new T.DepthTexture(4, 4) : null })); c.addPass(new RenderPass(this.scene, this.cam3)); if (q.ao) c.addPass(new AmbientOcclusionPass(this.cam3)); this.bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.26, 0.6, 1.0); c.addPass(this.bloom); c.addPass(new OutputPass()); this.grade = null; if (q.grade) c.addPass((this.grade = new ShaderPass(GRADE))); this.composer = c; } if (q.detail) loadDetail().then((ok) => { if (ok && this.quality.detail) { this.world.upgrade(); if (this.menu || this.chapter) this.warm(); } }); this.perf.auto = this.s.adaptive; if (!this.s.adaptive) this.perf.scale = 1; this.resize();
  }
  get software() { return isSoftware((this.gpu ??= rendererName())); }
  /** Automatic quality only: a device that still can't keep up gets the next preset down. */
  stepDown() { const order = ['lowest', 'low', 'medium', 'high'], i = order.indexOf(this.autoQ); if (this.s.quality !== 'auto' || i < 1) return; this.autoQ = order[i - 1]; this.perf.reset(0.75); this.applyGraphics(); if (this.state.is('play')) this.ui.say('Graphics lowered to keep the game smooth'); }
  resize() { const w = innerWidth, h = innerHeight, pr = Math.max(0.3, Math.min(devicePixelRatio || 1, this.quality.pixelRatio) * this.s.resolution * this.perf.scale); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.grade?.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr)); } this.cam3.aspect = w / h; this.cam3.updateProjectionMatrix(); this.ui?.layout(); }
  // ---- flow
  async load(index, step = 0) {
    await this.ui.fade(true); this.state.go('loading'); this.puzzles.close(); this.camera.stopCine(); this.camera.setFocus(null); this.puzzles.clear(); this.ui.clearPlay(); this.timers = []; this.safe = null; this.holdItem = null; this.chapter = null; this.world.reset(); this.inCine = false; this.aura.wake = false; this.aura.charge = 0; this.aura.focus = false; this.glyph = null; this.sensors.mic.listen(false); U.uPulseI.value = 0; U.uLife.value = 0.3;
    if (index < 0) { this.body.frozen = true; this.menu = new MenuScene(this); this.menu.build(); this.hasCore = true; this.compile(); this.state.go('menu'); this.ui.showMenu(); this.ui.fade(false); return; }
    this.menu = null; this.hasCore = index > 0 || step > 0; let mod; try { mod = await LOADERS[index](); sessionStorage.removeItem('echo-retry'); } catch (e) { return this.staleChapter(e); } const ch = new mod.default(this, index); this.chapter = ch; ch.build(); this.body.frozen = false; this.body.canGlide = this.save.done[2] || index > 2; this.energy = 1; this.aura.tint(this.world.th.accent); this.compile(); this.sensors.mic.listen(ch.listens && !this.s.sensorFree); this.state.go('play'); this.ui.showPlay(index); this.ui.fade(false); if (step === 0) await this.ui.chapterCard(CHAPTERS[index], index); ch.begin(step);
  }
  /** A chapter file is gone because the site was updated while this page was open. The checkpoint is saved, so reload once. */
  staleChapter(e) { console.warn(e); let tried = true; try { tried = !!sessionStorage.getItem('echo-retry'); sessionStorage.setItem('echo-retry', '1'); } catch { /* no storage: don't risk a loop */ } if (!tried && navigator.onLine) location.reload(); else this.ui.fatal('This chapter couldn’t be loaded. Check your connection, then reload. Your last checkpoint is safe.'); }
  compile() { this.world.env.update(this.body.p, this.cam3.position); try { this.renderer.compile(this.scene, this.cam3); } catch { /* compiled lazily instead */ } this.warm(); }
  /** Sends every model in the chapter to the graphics card behind the loading fade, so nothing hitches the first time it comes into view. */
  warm() { const seen = new Set(), s = new T.Scene(), m = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); this.world.root.traverse((o) => { if ((o.isMesh || o.isPoints) && o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); if (o.isMesh) { const q = new T.Mesh(o.geometry, m); q.scale.setScalar(1e-4); q.position.set(0, 0, -5); q.frustumCulled = false; s.add(q); } } }); const rt = new T.WebGLRenderTarget(2, 2), r = this.renderer, was = r.getRenderTarget(); r.setRenderTarget(rt); r.render(s, new T.PerspectiveCamera()); r.setRenderTarget(was); rt.dispose(); m.dispose(); }
  resumeAt(ch, step) { return this.load(ch, step); }
  newGame() { this.save = freshSave(); return this.start(0, 0); }
  start(ch, step) { this.save.chapter = ch; this.save.step = step; if (step === 0) this.save.flags = {}; this.persist(); return this.load(ch, step); }
  persist() { this.save.playtime = Math.round(this.save.playtime); return this.saves.save(this.save); }
  checkpoint(i) { this.save.step = i; this.save.chapter = this.chapter.index; this.persist(); this.ui.saved(); }
  flag(o) { this.save.flags = { ...this.save.flags, ...o }; this.persist(); }
  async chapterDone(i) { this.save.done[i] = true; const n = Math.min(4, i + 1); this.save.unlocked = Math.max(this.save.unlocked, n); this.save.chapter = n; this.save.step = 0; this.save.flags = {}; this.persist(); const go = await this.ui.chapterEnd(CHAPTERS[i], i, this.save); this.load(go === 'next' ? n : -1); }
  async finishGame(pick) { this.save.done[4] = true; this.save.ending = pick; this.save.chapter = 4; this.save.step = 0; this.save.flags = {}; this.persist(); await this.ui.ending(pick, this.save); this.load(-1); }
  pause() { if (!this.state.is('play') || this.ui.modal) return; if (this.state.go('paused')) { this.input.enabled = false; this.sensors.mic.listen(false); this.haptics.stop(); document.exitPointerLock?.(); this.ui.showPause(); } }
  resume() { if (this.state.go('play')) { if (this.ui.touchMode) this.display.enter(); this.input.enabled = true; this.input.bl(); this.audio.unlock(); const p = this.puzzles.active; this.sensors.mic.listen(!this.s.sensorFree && (this.chapter?.listens || !!p?.uses.some((u) => ['level', 'pitch', 'beat'].includes(u)))); this.ui.hidePause(); } }
  after(t, f) { this.timers.push({ t, f }); }
  place([x, z, yaw = 0, y = 0]) { this.body.teleport(x, y, z, yaw + Math.PI); this.camera.snap(yaw, this.body.p); this.aura.core.position.set(x, y + 1.5, z); this.safe = null; }
  cinematic(on) { this.inCine = on; this.body.frozen = on; this.ui.cinema(on); }
  skipCine() { this.camera.stopCine(); this.ui.skipDialogue(); }
  // ---- world actions
  echo(p, k = 1, speed = 13) { U.uPulse.value.set(p.x, p.y, p.z, 0); U.uPulseI.value = k; this.pulseR = 0; this.pulseSpeed = speed; }
  gainEnergy(v, p) { this.energy = clamp(this.energy + v); this.audio.play('collect', p); this.haptics.play('collect'); this.world.burst(p, null, 18, 2); }
  takeCore(p) { this.hasCore = true; this.aura.core.position.copy(p); this.audio.play('success'); this.haptics.play('success'); this.echo(p, 1.2); this.world.burst(p, null, 80, 5); this.camera.shake = 0.6; }
  pulse() { if (!this.hasCore || this.coolPulse > 0 || this.body.frozen) return; const cost = this.save.done[0] ? 0.16 : 0.24; if (this.energy < cost) { this.ui.say('The Core is drained. Wait, or find a mote of light', 'warn'); this.audio.play('wrong'); this.coolPulse = 0.6; return; } this.energy -= cost; this.coolPulse = 0.7; const p = this.body.p.clone().setY(this.body.p.y + 1); this.echo(p, 1.25, this.save.done[0] ? 19 : 14); this.audio.play('pulse', p); this.haptics.play('pulse'); this.camera.shake = 0.45; this.world.burst(p, null, 40, 5); this.aura.anim.act(); this.chapter?.onPulse(p); if (this.save.done[1]) this.ui.revealShards(6); }
  clap() { if (this.coolClap > 0) return; this.coolClap = 0.35; const p = this.body.p.clone().setY(this.body.p.y + 1); this.echo(p, 0.9, 16); this.audio.play('clap', p); this.sensors.mic.ignore(0.3); this.haptics.play('tick'); this.aura.anim.act(); this.chapter?.onClap(p); }
  hurt(v, dir) { this.energy = Math.max(0, this.energy - v); this.audio.play('hurt'); this.haptics.play('wrong'); this.camera.shake = 1.1; this.ui.flash(); if (dir) { this.body.v.addScaledVector(dir, 11); this.body.v.y = 4; this.body.grounded = false; } if (this.energy <= 0) { this.energy = 0.6; this.respawn(); } }
  async respawn() { if (this.respawning) return; this.respawning = true; this.audio.play('fall'); await this.ui.fade(true, 260); if (this.chapter) { const s = this.chapter.respawn(), k = this.safe; this.place(s); this.safe = k; this.energy = Math.max(this.energy, 0.5); } this.respawning = false; this.ui.fade(false, 420); }
  collectShard(id, sh, p) { if (!this.save.shards.includes(id)) this.save.shards.push(id); this.persist(); this.audio.play('shard'); this.haptics.play('success'); this.world.burst(p, '#ffe9c4', 60, 3); this.ui.memory(sh, this.save.shards.length); }
  learnGlyph(quiet) { this.glyph = true; if (!quiet) this.ui.say('You memorised the word. It stays in the corner of your view'); this.ui.showGlyph(true); }
  // ---- input
  puzzleDrag(dx, dy) { const p = this.puzzles.active, f = this.fusion; if (!p || p.uses.includes('trace')) return; if (p.drag) p.drag(dx, dy); else if (p.uses.includes('orbit')) p.turn?.(dy * 0.008, dx * 0.008, 0); else if (p.uses.includes('tilt')) { f.dragging = true; f.drag.x = clamp(f.drag.x + dx * 0.011, -1, 1); f.drag.y = clamp(f.drag.y - dy * 0.011, -1, 1); } else if (p.uses.includes('twist')) f.gesture.twist += dx * 0.007; }
  onGesture(type, d) {
    if (!this.state.is('play')) return; const p = this.puzzles.active, f = this.fusion; if (this.inCine) { if (type === 'tap') this.ui.nudgeDialogue(); return; }
    switch (type) {
      case 'drag': if (document.pointerLockElement) break; if (p) this.puzzleDrag(d.dx, d.dy); else this.camera.orbit(d.dx * (d.type === 'touch' ? 1.5 : 1), d.dy * (d.type === 'touch' ? 1.2 : 1)); break;
      case 'strokeend': case 'strokecancel': f.dragging = false; break; case 'zoom': if (p) f.gesture.zoom *= d; else this.camera.zoom(d); break; case 'rotate': if (p) f.gesture.twist += d * 1.2; break;
      case 'swipe': if (!p && this.near?.swipe) { this.near.swipe(d); this.camera.idle = 0; } break; case 'doubletap': if (!p) this.pulse(); break;
      case 'tap': if (p) { if (p.uses.includes('beat')) f.trigger('clap'); if (p.tap) { this.ray.setFromCamera(new T.Vector2((d.x / innerWidth) * 2 - 1, 1 - (d.y / innerHeight) * 2), this.cam3); p.tap(this.ray); } } else if (this.near && !this.near.holdTime) this.act(this.near); else if (!this.ui.touchMode && this.canvas.requestPointerLock) { try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* embedded pages may refuse */ } } break;
    }
  }
  act(it) { this.aura.anim.act(); this.haptics.play('tick'); it.act(); }
  // ---- frame
  update(dt) {
    U.uTime.value += dt; this.time += dt; this.input.poll(); this.sensors.update(dt); this.audio.update(); this.ui.update(dt); if (this.state.is('paused', 'loading')) { this.input.endFrame(); return; } const f = this.fusion, b = this.body, inp = this.input; f.update(dt); for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) this.timers.splice(i, 1)[0].f();
    if (U.uPulseI.value > 0.001) { this.pulseR += this.pulseSpeed * dt; U.uPulse.value.w = this.pulseR; U.uPulseI.value *= Math.exp(-dt * 0.95); }
    if (this.menu) { this.menu.update(dt); this.aura.update(dt); this.world.update(dt, b.p, this.cam3.position); inp.endFrame(); return; }
    this.save.playtime += dt; this.coolPulse -= dt; this.coolClap = (this.coolClap ?? 0) - dt; const p = this.puzzles.active;
    if (p) { if (inp.hit('jump')) { if (p.uses.includes('beat')) f.events.clap = true; } if (inp.hit('clap')) f.events.clap = true; if (inp.hit('pulse')) f.events.pulse = true; for (let i = 0; i < 9; i++) if (inp.pressed.has('Digit' + (i + 1)) || inp.pressed.has('Numpad' + (i + 1))) { if (p.uses.includes('tones') && i < 4) p.press(i); if (p.uses.includes('trace')) p.node(i); } if (p.uses.includes('trace') && inp.pressed.has('Enter')) p.check(); if (p.uses.includes('level') && inp.keyVector().y) { f.manual.on = true; f.manual.level = clamp(f.manual.level + inp.keyVector().y * dt * 0.9); this.ui.syncSliders(); } if (p.uses.includes('pitch') && inp.keyVector().x + inp.keyVector().y) { f.manual.on = true; f.manual.hz = clamp(f.manual.hz * Math.exp((inp.keyVector().x + inp.keyVector().y) * dt * 0.45), 110, 440); f.manual.level = Math.max(f.manual.level, 0.6); this.ui.syncSliders(); } }
    else if (!this.inCine) { if (f.events.pulse || inp.hit('pulse')) this.pulse(); if (f.events.clap || inp.hit('clap')) this.clap(); }
    b.update(dt, { move: f.move, camYaw: this.camera.yaw, run: inp.key('run') || (f.source === 'stick' && Math.hypot(inp.stick.x, inp.stick.y) > 0.98), jump: inp.hit('jump') && !p, jumpHeld: inp.jumpHeld });
    if (b.p.y < this.world.killY && !this.respawning) this.respawn(); if (b.grounded && b.on && !b.on.vel && !b.on.unsafe && !b.frozen) { this.sT = (this.sT ?? 0) + dt; if (this.sT > 0.3 && this.world.groundAt(b.p.x + b.v.x * 0.12, b.p.y, b.p.z + b.v.z * 0.12).y > b.p.y - 0.4) this.safe = { x: b.p.x, y: b.p.y, z: b.p.z, yaw: b.yaw - Math.PI, k: this.chapter?.tube?.k ?? 0 }; } else this.sT = 0;
    this.interact(dt, inp); this.chapter?.update(dt); this.puzzles.update(dt); this.energy = clamp(this.energy + dt * 0.035); this.aura.energy = this.energy; this.aura.core.visible = this.hasCore; const stepped = this.aura.update(dt, clamp(f.twistRate, -1, 1) * 0.4, this.camera.yaw); if (stepped) { this.audio.play('step', b.p, b.speed > 3 ? 1.3 : 0.8); if (b.speed > 3.4) this.world.puff(b.p, b.speed > 5 ? 3 : 1, 0.35, -b.v.x * 0.08, -b.v.z * 0.08); } this.camera.update(dt, b, f.source !== 'keys' || !document.pointerLockElement); this.world.update(dt, b.p, this.cam3.position); inp.endFrame();
  }
  interact(dt, inp) {
    let best = null, bd = 1e9; if (!this.puzzles.active && !this.inCine && this.body.grounded) for (const it of this.world.items) { if (!it.on) continue; const d = Math.hypot(it.p.x - this.body.p.x, it.p.z - this.body.p.z); if (d < it.r + 0.35 && Math.abs(it.p.y - this.body.p.y) < 3.2 && d < bd) { bd = d; best = it; } }
    if (best !== this.near) { this.near = best; this.holdT = 0; this.ui.prompt(best); } if (!best) { this.holdItem = null; if (!this.puzzles.active) this.aura.charge = 0; return; }
    if (best.holdTime) { const need = best.holdTime * (this.save.done[3] ? 0.5 : 1), held = inp.interactHeld; this.holdT = clamp(this.holdT + (held ? dt / need : -dt * 1.5)); this.holdItem = held ? best : null; this.aura.charge = held ? this.holdT : 0; if (held) { this.haptics.play('charge'); if (Math.random() < dt * 6) this.audio.tone(200 + this.holdT * 500, 0.3, { gain: 0.05, wet: 0.6 }); } this.ui.promptHold(this.holdT); if (this.holdT >= 1) { this.holdT = 0; this.holdItem = null; this.aura.charge = 0; this.act(best); } } else if (inp.hit('interact')) this.act(best);
  }
  render(dt) { if (this.state.is('loading') && !this.chapter && !this.menu) return; this.cam3.getWorldDirection((this.fwd ??= new T.Vector3())); this.audio.listener(this.cam3.position, this.fwd); this.composer ? this.composer.render(dt) : this.renderer.render(this.scene, this.cam3); }
}
export { damp };
