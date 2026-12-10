#!/usr/bin/env node
// The static server of the web scenarios: serves the e2e build (default `dist-e2e/`, or the stub
// page of test/bdd/stub/) read-only on 127.0.0.1 at the port given, as any static web host serves the
// website (WEB-2): GET and HEAD of files only, `index.html` for a folder, no caching. It holds no
// test data: tiles come from the definitions through the seam's binding (docs/web-architecture.md 5).
//
// Usage: node test/bdd/support/serve.mjs <root> <port>
// `/__sunshine-bdd-health` answers 200 for Playwright's webServer check, also before a build exists.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const [rootArg, portArg] = process.argv.slice(2);
if (!rootArg || !portArg) {
  console.error('usage: serve.mjs <root> <port>');
  process.exit(2);
}
const root = resolve(rootArg);
const port = Number(portArg);
if (!existsSync(root)) console.warn(`serve.mjs: ${root} does not exist (build the e2e build first); serving 404s`);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/__sunshine-bdd-health') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  let path;
  try {
    path = normalize(join(root, decodeURIComponent(url.pathname)));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (path !== root && !path.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
    'content-length': statSync(path).size,
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(path).pipe(res);
});
server.on('error', (e) => {
  console.error(`serve.mjs: ${e.message}`);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`serve.mjs: ${root} on http://127.0.0.1:${port}/`));
