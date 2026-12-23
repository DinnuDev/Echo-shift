export const SAVE_VERSION = 3;
export const freshSave = () => ({ chapter: 0, step: 0, unlocked: 0, done: [false, false, false, false, false], shards: [], ending: null, playtime: 0, savedAt: 0 });
/** Each migration lifts data exactly one version. Old saves walk up the ladder; none is ever edited in place. */
export const MIGRATIONS = { 1: (d) => ({ ...d, shards: d.shards ?? [], playtime: d.playtime ?? 0 }), 2: (d) => ({ ...d, step: d.step ?? d.checkpoint ?? 0, unlocked: d.unlocked ?? Math.max(d.chapter ?? 0, (d.done ?? []).filter(Boolean).length) }) };
export const checksum = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export const pack = (d) => { const body = JSON.stringify(d); return { v: SAVE_VERSION, sum: checksum(body), body }; };
export function validate(d) { return !!d && Number.isInteger(d.chapter) && d.chapter >= 0 && d.chapter < 5 && Number.isInteger(d.step) && d.step >= 0 && d.step < 40 && Number.isInteger(d.unlocked) && d.unlocked >= 0 && d.unlocked < 5 && Array.isArray(d.done) && d.done.length === 5 && Array.isArray(d.shards) && d.shards.every((s) => typeof s === 'string'); }
/** Returns the save data, or null if the record is missing, damaged, or from a newer version of the game. */
export function unpack(rec) {
  try { if (!rec || typeof rec.body !== 'string' || checksum(rec.body) !== rec.sum || rec.v > SAVE_VERSION) return null; let d = JSON.parse(rec.body); for (let v = rec.v; v < SAVE_VERSION; v++) d = MIGRATIONS[v](d); d = { ...freshSave(), ...d }; return validate(d) ? d : null; } catch { return null; }
}
/** IndexedDB with a backup slot. If storage is unavailable the game still runs, and says that progress won't be kept. */
export class SaveManager {
  constructor(idb = globalThis.indexedDB, name = 'echo-shift') { this.idb = idb; this.name = name; this.mem = new Map(); this.persistent = false; this.recovered = false; this.chain = Promise.resolve(); }
  async open() { try { this.db = await new Promise((ok, no) => { const r = this.idb.open(this.name, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error); }); this.db.onversionchange = () => this.db.close(); this.persistent = true; } catch { this.persistent = false; } return this; }
  tx(mode, f) { return new Promise((ok, no) => { const t = this.db.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); }
  async get(k) { if (this.persistent) { try { return await this.tx('readonly', (s) => s.get(k)); } catch { /* fall through to memory */ } } return this.mem.get(k); }
  put(k, v) { this.mem.set(k, v); if (!this.persistent) return Promise.resolve(false); this.chain = this.chain.then(() => this.tx('readwrite', (s) => s.put(v, k))).then(() => true).catch(() => false); return this.chain; }
  async load() { const main = unpack(await this.get('save')); if (main) return main; const raw = await this.get('save'), bak = unpack(await this.get('save.bak')); this.recovered = !!raw && !!bak; this.corrupt = !!raw && !bak; return bak; }
  /** The previous good save becomes the backup before the new one is written. */
  async save(d) { const data = { ...d, savedAt: Date.now() }; if (!validate(data)) return false; const old = await this.get('save'); if (unpack(old)) this.put('save.bak', old); return this.put('save', pack(data)); }
  /** New Game keeps the replaced save under "save.archive" rather than destroying it. */
  async archive() { const old = await this.get('save'); if (old) await this.put('save.archive', old); }
  async loadSettings() { const r = await this.get('settings'); return r && typeof r === 'object' ? r : {}; }
  saveSettings(s) { return this.put('settings', JSON.parse(JSON.stringify(s))); }
}
