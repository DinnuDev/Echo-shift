import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { SaveManager, freshSave, pack, unpack, checksum, SAVE_VERSION } from '../../src/save/SaveManager.js';
import { addNode, samePath, GLYPH } from '../../src/puzzles/FrequencyPuzzle.js';
import { MAZES } from '../../src/puzzles/GravityPuzzle.js';
import { GameState } from '../../src/game/GameState.js';
import { WorldManager } from '../../src/world/WorldManager.js';
import { CharacterController } from '../../src/player/CharacterController.js';
import { PerformanceManager, autoPreset } from '../../src/utils/PerformanceManager.js';
let n = 0; const mk = () => new SaveManager(indexedDB, 'test' + n++).open(); const at = (chapter, step) => ({ ...freshSave(), chapter, step, unlocked: chapter });
describe('saves', () => {
  it('round-trips through IndexedDB, including after reopening', async () => { const name = 'reopen', a = await new SaveManager(indexedDB, name).open(); expect(await a.save({ ...at(2, 3), shards: ['a1'] })).toBe(true); const b = await new SaveManager(indexedDB, name).open(), d = await b.load(); expect([d.chapter, d.step, d.shards]).toEqual([2, 3, ['a1']]); });
  it('falls back to the backup when the newest save is damaged', async () => { const s = await mk(); await s.save(at(1, 1)); await s.save(at(1, 2)); await s.put('save', { v: SAVE_VERSION, sum: 'x', body: '{"chapter":4' }); const d = await s.load(); expect(d.step).toBe(1); expect(s.recovered).toBe(true); });
  it('a damaged save never becomes the backup', async () => { const s = await mk(); await s.save(at(1, 1)); await s.save(at(1, 2)); await s.put('save', { junk: true }); await s.save(at(1, 3)); expect(unpack(await s.get('save.bak')).step).toBe(1); });
  it('reports when both copies are lost', async () => { const s = await mk(); await s.put('save', { junk: 1 }); expect(await s.load()).toBeNull(); expect(s.corrupt).toBe(true); });
  it('migrates version 1 and refuses a future version', () => { const body = JSON.stringify({ chapter: 2, checkpoint: 1, done: [true, true, false, false, false] }), d = unpack({ v: 1, sum: checksum(body), body }); expect([d.step, d.unlocked, d.shards]).toEqual([1, 2, []]); expect(unpack({ ...pack(freshSave()), v: 99 })).toBeNull(); });
  it('refuses to store nonsense', async () => { const s = await mk(); expect(await s.save({ ...freshSave(), chapter: 9 })).toBe(false); });
  it('keeps working without IndexedDB', async () => { const s = await new SaveManager({ open() { throw new Error('blocked'); } }).open(); expect(s.persistent).toBe(false); await s.save(at(0, 2)); expect((await s.load()).step).toBe(2); });
  it('New Game archives the old save', async () => { const s = await mk(); await s.save(at(3, 1)); await s.archive(); await s.save(freshSave()); expect(unpack(await s.get('save.archive')).chapter).toBe(3); });
});
describe('puzzle rules', () => {
  it('accepts the word in either direction, and nothing else', () => { expect(samePath(GLYPH, GLYPH)).toBe(true); expect(samePath([...GLYPH].reverse(), GLYPH)).toBe(true); expect(samePath(GLYPH.slice(1), GLYPH)).toBe(false); });
  it('fills in a point the finger passed over', () => { expect(addNode([0], 2)).toEqual([0, 1, 2]); expect(addNode([0], 5)).toEqual([0, 5]); expect(addNode([0, 1], 1)).toEqual([0, 1]); });
  it.each(Object.keys(MAZES))('the %s labyrinth can be solved', (k) => { const m = MAZES[k], all = []; m.forEach((r, y) => [...r].forEach((c, x) => { if ('S*G'.includes(c)) all.push([x, y, c]); })); const s = all.find((a) => a[2] === 'S'), seen = new Set([s[0] + ',' + s[1]]), q = [s]; while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const key = `${x + dx},${y + dy}`; if (m[y + dy]?.[x + dx] && m[y + dy][x + dx] !== '#' && !seen.has(key)) { seen.add(key); q.push([x + dx, y + dy]); } } } for (const [x, y] of all) expect(seen.has(`${x},${y}`)).toBe(true); });
});
const world = () => Object.assign(Object.create(WorldManager.prototype), { floors: [], solids: [], bounds: [] }); const idle = { move: { x: 0, y: 0 }, camYaw: 0 };
describe('movement', () => {
  it('runs the same distance at 30 and 120 frames a second', () => { const run = (hz) => { const w = world(); w.floorRect(0, 0, 200, 200); const c = new CharacterController(w); for (let i = 0; i < hz * 2; i++) c.update(1 / hz, { move: { x: 0, y: 1 }, camYaw: 0 }); return -c.p.z; }; expect(Math.abs(run(30) - run(120))).toBeLessThan(0.25); expect(run(60)).toBeGreaterThan(7); });
  it('jumps, lands, and cannot walk through solids', () => { const w = world(); w.floorRect(0, 0, 50, 50); w.solidBox(0, 1, -3, 4, 2, 1); const c = new CharacterController(w); let top = 0; c.update(1 / 60, { ...idle, jump: true, jumpHeld: true }); for (let i = 0; i < 90; i++) { c.update(1 / 60, { ...idle, jumpHeld: true }); top = Math.max(top, c.p.y); } expect(top).toBeGreaterThan(1); expect(c.grounded).toBe(true); for (let i = 0; i < 180; i++) c.update(1 / 60, { move: { x: 0, y: 1 }, camYaw: 0 }); expect(c.p.z).toBeGreaterThan(-2.3); });
  it('stays inside the walkable area', () => { const w = world(); w.floorCircle(0, 0, 9); w.boundCircle(0, 0, 5); const c = new CharacterController(w); for (let i = 0; i < 300; i++) c.update(1 / 60, { move: { x: 0.7, y: 0.7 }, camYaw: 0 }); expect(Math.hypot(c.p.x, c.p.z)).toBeLessThanOrEqual(5); });
});
describe('game state and performance', () => {
  it('refuses impossible transitions', () => { const s = new GameState(); expect(s.go('paused')).toBe(false); expect(s.go('menu')).toBe(true); expect(s.go('play')).toBe(true); expect(s.go('paused')).toBe(true); });
  it('reacts to very slow frames, and asks for a lower preset when resolution is not enough', () => { let asked = 0; const p = new PerformanceManager(() => {}, 55, () => asked++); for (let i = 0; i < 12; i++) p.frame(0.9); expect(p.scale).toBe(0.5); expect(p.fps).toBeLessThan(2); expect(asked).toBeGreaterThan(0); p.reset(); p.frame(60); expect(p.t).toBe(0); });
  it('picks the lowest preset when there is no graphics card', () => { const pc = { navigator: { hardwareConcurrency: 8 }, matchMedia: () => ({ matches: true }) }; expect(autoPreset(pc, 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)')).toBe('lowest'); expect(autoPreset(pc, 'Google SwiftShader')).toBe('lowest'); expect(autoPreset(pc, 'ANGLE (NVIDIA GeForce RTX 3060)')).toBe('high'); });
  it('lowers resolution when slow, and recovers carefully', () => { const p = new PerformanceManager(() => {}); for (let i = 0; i < 200; i++) p.frame(1 / 25); const low = p.scale; expect(low).toBeLessThan(0.8); for (let i = 0; i < 1500; i++) p.frame(1 / 60); expect(p.scale).toBeGreaterThan(low); });
});
