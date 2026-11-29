#!/usr/bin/env node
/** Minimal static server for local preview. Not a production server. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Resolve a URL path inside root only. `startsWith(root)` accepted siblings
   such as `dist-secret`; compare against the separator boundary instead. */
export function safePath(pathname, base = root) {
  const url = new URL(pathname, 'http://localhost');
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  if (rel === '/app') rel = '/app.html';
  if (rel.startsWith('//') || rel.startsWith('../') || rel.includes('..')) return null;
  const file = path.resolve(base, '.' + rel);
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  return file;
}

export function createServer(base = root) {
  return http.createServer((req, res) => {
    const file = safePath(req.url, base);
    if (!file) {
      res.writeHead(403).end('forbidden');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
        return;
      }
      res.writeHead(200, {
        'content-type': types[path.extname(file)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(data);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer()
    .listen(port, '127.0.0.1', () => {
      console.log(`Synoptik preview: http://127.0.0.1:${port}/`);
      console.log(`Workspace:        http://127.0.0.1:${port}/app.html`);
    });
}
