// Static server for the update test: serves dist/ below /<scope>/ and can publish
// a "new release" per scope (POST /__release/<scope>). A release changes index.html
// and its precache revision in sw.js, exactly like a new build would.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../dist/', import.meta.url));
const port = Number(process.env.PORT) || 4320;
const releases = new Map();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

function release(content, file, number) {
  if (number === 0) return content;
  const text = content.toString('utf8');
  if (file === 'index.html') {
    return text.replace('</head>', `<meta name="einkauf-release" content="${number}"></head>`);
  }
  if (file === 'sw.js') {
    return text.replace(/(\{url:"index\.html",revision:")([^"]+)"/, `$1$2-r${number}"`);
  }
  return content;
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const releaseMatch = url.pathname.match(/^\/__release\/([\w-]+)$/);
  if (releaseMatch && request.method === 'POST') {
    releases.set(releaseMatch[1], (releases.get(releaseMatch[1]) ?? 0) + 1);
    response.writeHead(204).end();
    return;
  }
  const match = url.pathname.match(/^\/([\w-]+)\/(.*)$/);
  if (!match) {
    response.writeHead(200, { 'Content-Type': 'text/plain' }).end('Einkauf release server');
    return;
  }
  const [, scope, path] = match;
  const file = normalize(path || 'index.html');
  if (file.startsWith('..')) {
    response.writeHead(400).end();
    return;
  }
  try {
    const content = await readFile(join(root, file));
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    response.end(release(content, file, releases.get(scope) ?? 0));
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1');
