// Fails if the JavaScript loaded on start (entry script and module preloads in dist/index.html)
// exceeds 60 KB gzip. Run after `npm run build`.
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 60 * 1024;
const dist = new URL('../dist/', import.meta.url);

const html = await readFile(new URL('index.html', dist), 'utf8');
const sources = [
  ...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g),
].map((match) => match[1].replace(/^\.\//, ''));

if (sources.length === 0) {
  console.error('Kein Einstiegsskript in dist/index.html gefunden. Wurde `npm run build` ausgeführt?');
  process.exit(1);
}

let total = 0;
for (const source of new Set(sources)) {
  const size = gzipSync(await readFile(new URL(source, dist)), { level: 9 }).length;
  total += size;
  console.log(`${source}: ${(size / 1024).toFixed(1)} KB gzip`);
}

const summary = `Initiales JavaScript: ${(total / 1024).toFixed(1)} KB gzip (Budget ${BUDGET_BYTES / 1024} KB)`;
if (total > BUDGET_BYTES) {
  console.error(`${summary} – Budget überschritten.`);
  process.exit(1);
}
console.log(`${summary} – eingehalten.`);
