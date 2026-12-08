import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const required = ['node_modules/.bin/vite', 'node_modules/svelte/package.json'];

if (!required.every((file) => existsSync(new URL(`../${file}`, import.meta.url)))) {
  console.log('Abhängigkeiten fehlen – führe npm ci aus …');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npm, ['ci', '--include=dev'], { cwd: root, stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
