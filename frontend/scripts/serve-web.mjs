import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function isInsideDist(targetPath) {
  return targetPath === DIST_DIR || targetPath.startsWith(`${DIST_DIR}${path.sep}`);
}

function resolveFilePath(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const normalized = path.posix.normalize(cleanPath);
  const relative = normalized.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relative);

  if (!isInsideDist(candidate)) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  const htmlCandidate = relative ? path.resolve(DIST_DIR, `${relative}.html`) : path.resolve(DIST_DIR, 'index.html');
  if (isInsideDist(htmlCandidate) && fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
    return htmlCandidate;
  }

  const indexNested = path.resolve(DIST_DIR, relative, 'index.html');
  if (isInsideDist(indexNested) && fs.existsSync(indexNested) && fs.statSync(indexNested).isFile()) {
    return indexNested;
  }

  const fallbackIndex = path.resolve(DIST_DIR, 'index.html');
  if (fs.existsSync(fallbackIndex)) {
    return fallbackIndex;
  }

  return null;
}

const server = http.createServer((req, res) => {
  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let filePath = null;
  try {
    filePath = resolveFilePath(req.url);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const isWellKnownApple = path.basename(filePath) === 'apple-app-site-association';
  const contentType = isWellKnownApple
    ? 'application/json; charset=utf-8'
    : MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl =
    filePath.includes(`${path.sep}_expo${path.sep}static${path.sep}`)
      ? 'public, max-age=31536000, immutable'
      : ext === '.html'
        ? 'no-cache'
        : 'public, max-age=3600';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`TinyOs web server listening on http://${HOST}:${PORT}`);
});
