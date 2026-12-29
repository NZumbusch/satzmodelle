// Vite plugin: writes sw.js, the service worker that lets the browser version run offline.
// Its list of files comes from the build, so a new build always is a new version.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

export function serviceWorker() {
  let out = '';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir); },
    closeBundle() {
      const all = files(out).map((f) => relative(out, f).split(sep).join('/')).filter((f) => f !== 'sw.js' && !f.endsWith('.md')).sort();
      const hash = (list) => { const h = createHash('sha256'); for (const f of list) h.update(f).update(readFileSync(join(out, f))); return h.digest('hex').slice(0, 12); };
      const samples = all.filter((f) => f.startsWith('samples/')), shell = all.filter((f) => !f.startsWith('samples/'));
      const values = { SHELL: `shell-${Date.now()}-${hash(shell)}`, FILES: shell, SOUND: `samples-${hash(samples)}`, SAMPLES: samples };
      const head = Object.entries(values).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};\n`).join('');
      writeFileSync(join(out, 'sw.js'), head + readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8'));
    },
  };
}
