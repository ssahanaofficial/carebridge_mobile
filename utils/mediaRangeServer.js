/**
 * RFC 7233 Byte-Range Media Server & Middleware
 *
 * Strictly supports HTTP 206 Partial Content for `/media/*` assets:
 * - Parses `Range: bytes=start-end`, open-ended `bytes=start-`, and suffix `bytes=-N`
 * - Returns `206 Partial Content` with exact `Content-Range`, exact `Content-Length`,
 *   `Accept-Ranges: bytes`, proper MIME type, and `Cache-Control: no-cache`
 * - Returns `416 Range Not Satisfiable` with `Content-Range: bytes *\/<totalSize>` for invalid ranges
 * - Supports `HEAD` requests cleanly without body
 * - Guards against path traversal outside allowed media directories
 */

const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogv': 'video/ogg',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function getMediaMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * Parses an HTTP `Range` header according to RFC 7233.
 *
 * @param {string} rangeHeader - Raw HTTP Range header value
 * @param {number} totalSize - File size in bytes
 * @returns {{ ok: true, start: number, end: number } | { ok: false }}
 */
function parseByteRange(rangeHeader, totalSize) {
  if (typeof rangeHeader !== 'string' || !Number.isFinite(totalSize) || totalSize <= 0) {
    return { ok: false };
  }

  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) {
    return { ok: false };
  }

  const rangeSpec = trimmed.slice(6).trim();
  // Reject multi-range requests or empty spec
  if (!rangeSpec || rangeSpec.includes(',')) {
    return { ok: false };
  }

  const dashIndex = rangeSpec.indexOf('-');
  if (dashIndex === -1) {
    return { ok: false };
  }

  const startStr = rangeSpec.slice(0, dashIndex).trim();
  const endStr = rangeSpec.slice(dashIndex + 1).trim();

  // Case 1: Suffix byte range `bytes=-N`
  if (startStr === '') {
    if (!/^\d+$/.test(endStr)) {
      return { ok: false };
    }
    const suffixLength = Number(endStr);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { ok: false };
    }
    const start = Math.max(0, totalSize - suffixLength);
    const end = totalSize - 1;
    return { ok: true, start, end };
  }

  // Validate start is a non-negative integer
  if (!/^\d+$/.test(startStr)) {
    return { ok: false };
  }
  const start = Number(startStr);
  if (!Number.isSafeInteger(start) || start < 0 || start >= totalSize) {
    return { ok: false };
  }

  // Case 2: Open-ended byte range `bytes=start-`
  if (endStr === '') {
    return { ok: true, start, end: totalSize - 1 };
  }

  // Case 3: Explicit byte range `bytes=start-end`
  if (!/^\d+$/.test(endStr)) {
    return { ok: false };
  }
  const parsedEnd = Number(endStr);
  if (!Number.isSafeInteger(parsedEnd) || parsedEnd < start) {
    return { ok: false };
  }

  // RFC 7233 §2.1: if last-byte-pos >= totalSize, clamp to totalSize - 1
  const end = Math.min(parsedEnd, totalSize - 1);
  return { ok: true, start, end };
}

/**
 * Resolves a `/media/<relPath>` URL safely inside one of the configured media directories.
 */
function resolveSafeMediaPath(requestPathname, mediaDirs) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestPathname);
  } catch {
    return null;
  }

  if (!decodedPath.startsWith('/media/')) {
    return null;
  }

  const relativePath = decodedPath.slice('/media/'.length);
  if (!relativePath || relativePath.includes('\0')) {
    return null;
  }

  for (const dir of mediaDirs) {
    const resolvedDir = path.resolve(dir);
    const candidate = path.resolve(resolvedDir, relativePath);
    const rel = path.relative(resolvedDir, candidate);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      if (fs.existsSync(candidate)) {
        try {
          const stat = fs.statSync(candidate);
          if (stat.isFile()) {
            return { filePath: candidate, stat };
          }
        } catch {
          // Continue searching
        }
      }
    }
  }

  return null;
}

/**
 * Handles a single HTTP request for `/media/*`.
 * Returns `true` if the request was handled (including 404/416/405 for `/media/*`),
 * or `false` if the request URL does not start with `/media/`.
 */
function handleMediaRangeRequest(req, res, mediaDirs) {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];

  if (!pathname.startsWith('/media/')) {
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, {
      Allow: 'GET, HEAD',
      'Cache-Control': 'no-cache',
    });
    res.end();
    return true;
  }

  const resolved = resolveSafeMediaPath(pathname, mediaDirs);
  if (!resolved) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(method === 'HEAD' ? undefined : 'Media asset not found');
    return true;
  }

  const { filePath, stat } = resolved;
  const totalSize = stat.size;
  const contentType = getMediaMimeType(filePath);
  const rangeHeader = req.headers && req.headers.range;

  if (rangeHeader) {
    const parsed = parseByteRange(rangeHeader, totalSize);
    if (!parsed.ok) {
      res.writeHead(416, {
        'Content-Range': `bytes */${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      });
      res.end();
      return true;
    }

    const { start, end } = parsed;
    const chunkLength = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${totalSize}`,
      'Content-Length': String(chunkLength),
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });

    if (method === 'HEAD') {
      res.end();
      return true;
    }

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      res.end();
    });
    stream.pipe(res);
    return true;
  }

  // Standard 200 OK full response with Accept-Ranges advertisement
  res.writeHead(200, {
    'Content-Length': String(totalSize),
    'Accept-Ranges': 'bytes',
    'Content-Type': contentType,
    'Cache-Control': 'no-cache',
  });

  if (method === 'HEAD') {
    res.end();
    return true;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500);
    }
    res.end();
  });
  stream.pipe(res);
  return true;
}

/**
 * Connect/Metro-compatible middleware factory for `/media/*` range streaming.
 */
function createMediaRangeMiddleware(mediaDirs) {
  return function mediaRangeMiddleware(req, res, next) {
    const handled = handleMediaRangeRequest(req, res, mediaDirs);
    if (!handled && typeof next === 'function') {
      next();
    }
  };
}

module.exports = {
  parseByteRange,
  getMediaMimeType,
  resolveSafeMediaPath,
  handleMediaRangeRequest,
  createMediaRangeMiddleware,
};
