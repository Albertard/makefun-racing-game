// Senja Sprint dev server: serves game/ as static files on
// localhost:8080 so the game can be played and screenshotted during
// development. Dev only — the entry itself is plain static files.
//
//   node serve.ts
//   open http://localhost:8080/

import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_DIR = resolve(join(fileURLToPath(new URL('.', import.meta.url)), 'game'));
const PORT = Number(process.env.PORT ?? 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const safe = normalize(join(GAME_DIR, urlPath === '/' ? 'index.html' : urlPath));
  if (!safe.startsWith(GAME_DIR) || !existsSync(safe) || !statSync(safe).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found\n');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(safe)] ?? 'application/octet-stream' });
  createReadStream(safe).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Senja Sprint dev server: http://localhost:${PORT}/`);
});
