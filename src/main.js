import './style.css';
import { Game } from './game/Game.js';
import { mergeSettings } from './game/Settings.js';
import { SaveManager } from './save/SaveManager.js';
import { registerPWA, watchInstall } from './utils/pwa.js';
watchInstall();
const bar = document.getElementById('bar');
async function boot() {
  const saves = await new SaveManager().open(), settings = mergeSettings(await saves.loadSettings()), params = new URLSearchParams(location.search); if (params.get('quality')) settings.quality = params.get('quality'); if (!saves.persistent) console.info('Storage is unavailable: progress lasts for this visit only.');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !(await saves.get('settings'))) settings.reducedMotion = true;
  let game; try { game = new Game(document.getElementById('view'), settings, saves); } catch (e) { console.error(e); document.getElementById('boot').textContent = 'Echo Shift needs WebGL 2, which this browser has turned off or doesn’t support. Try a current version of Chrome, Edge, Safari or Firefox.'; return; }
  game.display.boot(); const sv = await saves.load(); if (sv) game.save = sv; await game.init((p) => { bar.style.transform = `scaleX(${p})`; }); if (params.has('dev')) { globalThis.echo = game; game.ui.instant = true; } await game.load(-1); document.getElementById('boot').remove(); if (!params.has('still')) game.loop.start(); if (saves.recovered) game.ui.confirm('Your save was repaired', 'The latest save was damaged, so the game went back to the backup from one checkpoint earlier.', 'Good'); else if (saves.corrupt) game.ui.confirm('Your save couldn’t be read', 'Both copies were damaged, so you’ll need to start again. Your settings are safe.', 'Understood'); registerPWA(game.ui);
}
boot().catch((e) => { console.error(e); const b = document.getElementById('boot'); if (b) b.textContent = 'Echo Shift couldn’t load. Check your connection, then reload the page.'; });
