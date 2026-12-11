#!/usr/bin/env node
/* global __dirname */
/**
 * Standalone RFC 7233 Byte-Range Media & Static Web Server
 *
 * Serves `/media/*` from `public/media` and `assets/media` with strict
 * HTTP 206 Partial Content byte-range support, plus optional `dist/` static files.
 *
 * Usage:
 *   node scripts/serve-media.js [port]
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleMediaRangeRequest } = require('../utils/mediaRangeServer');

const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const MEDIA_DIRS = [
  path.join(PROJECT_ROOT, 'public', 'media'),
  path.join(PROJECT_ROOT, 'assets', 'media'),
];
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  // 1. Handle `/media/*` strictly with RFC 7233 byte-range support
  if (handleMediaRangeRequest(req, res, MEDIA_DIRS)) {
    return;
  }

  // 2. Serve exported Expo web build from `dist/` if present
  const pathname = (req.url || '/').split('?')[0];
  const candidate = path.resolve(DIST_DIR, pathname === '/' ? 'index.html' : pathname.slice(1));
  const rel = path.relative(DIST_DIR, candidate);

  if (
    rel &&
    !rel.startsWith('..') &&
    !path.isAbsolute(rel) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    const stat = fs.statSync(candidate);
    res.writeHead(200, {
      'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
      'Content-Length': String(stat.size),
    });
    if ((req.method || 'GET').toUpperCase() === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(candidate).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`[CareBridge Media Server] Listening on http://localhost:${PORT} (RFC 7233 206 enabled)`);
});
