import * as T from 'three';
/** Base for every close-up puzzle. uses: which controls the panel shows (tilt, twist, level, pitch, beat, zoom, trace, tones, hold, camera). */
export class Puzzle {
  constructor(game, o) { this.g = game; this.w = game.world; Object.assign(this, { title: '', uses: [], how: () => '' }, o); this.solved = false; this.progress = 0; this.t = 0; this.pos = new T.Vector3(...o.pos); this.group = new T.Group(); this.group.position.copy(this.pos); if (o.ry) this.group.rotation.y = o.ry; this.w.root.add(this.group); }
  get tol() { return this.g.s.assist ? 1.7 : 1; } // relaxed-timing option widens every target
  local(x, y, z) { return this.group.localToWorld(new T.Vector3(x, y, z)); }
  add(geo, mat, x = 0, y = 0, z = 0, p = this.group) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; }
  enter() {} exit() {} update() {} idle() {}
  /** Restores the solved look when a checkpoint is loaded. */
  settle() { this.solved = true; this.progress = 1; }
}
/** Opens, runs and closes puzzles. Exactly one can be open. */
export class PuzzleManager {
  constructor(game) { this.g = game; this.active = null; this.all = []; }
  clear() { this.active = null; this.all = []; this.g.fusion.wantsTilt = false; }
  register(p) { this.all.push(p); return p; }
  open(p) {
    if (this.active || p.solved) return; const g = this.g; this.active = p; this.done = 0; g.body.frozen = true; g.aura.focus = true; const d = new T.Vector3(...(p.face ?? p.pos)); g.body.yaw = Math.atan2(d.x - g.body.p.x, d.z - g.body.p.z); g.camera.setFocus(p.focus()); g.fusion.wantsTilt = p.uses.includes('tilt'); g.fusion.manual.on = false; g.fusion.manual.level = 0;
    const sound = p.uses.some((u) => ['level', 'pitch', 'beat'].includes(u)); g.sensors.mic.listen(sound && !g.s.sensorFree); g.audio.setDuck(sound ? 0.15 : 0.6); if (p.uses.includes('level') || p.uses.includes('pitch')) g.audio.drone(true); g.ui.openPuzzle(p); p.enter(); g.audio.play('activate', p.pos); g.haptics.play('activate');
  }
  close() { const p = this.active, g = this.g; if (!p) return; this.active = null; p.exit(); g.body.frozen = false; g.aura.focus = false; g.aura.coreGoal = null; g.camera.setFocus(null); g.fusion.wantsTilt = false; g.fusion.manual.on = false; g.sensors.mic.listen(g.chapter?.listens && !g.s.sensorFree); g.sensors.stopCamera(); g.audio.drone(false); g.audio.setDuck(1); g.ui.closePuzzle(); }
  solve(p = this.active) { if (!p || p.solved) return; p.solved = true; p.progress = 1; const g = this.g; g.audio.play('success'); g.haptics.play('success'); g.world.burst(p.pos.clone().setY(p.pos.y + 1.6), null, 70, 4); g.echo(p.pos, 1); g.ui.say(p.title + ': complete'); this.done = 1.1; }
  update(dt) { for (const p of this.all) { p.t += dt; p.idle(dt); } const p = this.active; if (!p) return; if (p.solved) { if ((this.done -= dt) <= 0) { this.close(); p.onSolve?.(); } return; } p.update(dt, this.g.fusion); this.g.ui.puzzleProgress(p.progress); }
}
