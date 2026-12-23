import { defineConfig } from 'vite';
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
/** Fills the service worker with the exact list of built files and a hash of their contents. */
const precache = () => ({ name: 'precache', apply: 'build', closeBundle() { const out = 'dist', sw = join(out, 'service-worker.js'); let files; try { files = walk(out).filter((f) => f !== sw && !f.endsWith('.woff') && !f.endsWith('.map') && !f.includes('screenshots') && !f.endsWith('-hi.glb')); } catch { return; } const hash = createHash('sha256'); files.sort().forEach((f) => hash.update(f).update(readFileSync(f))); const list = ['./', ...files.map((f) => './' + relative(out, f).replaceAll('\\', '/')).filter((f) => f !== './index.html')]; writeFileSync(sw, readFileSync(sw, 'utf8').replace('echo-shift-__VERSION__', 'echo-shift-' + hash.digest('hex').slice(0, 10)).replace(/= __FILES__/, '= ' + JSON.stringify(list))); } });
export default defineConfig({ base: './', define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) }, build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0 }, plugins: [precache()], test: { environment: 'node', include: ['tests/unit/**/*.test.js'] } });
