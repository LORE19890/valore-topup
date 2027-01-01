'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const store = require('./src/store');
const { handleApi } = require('./src/routes');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 4 * 1024 * 1024; // 4 MB — enough for a 1.5 MB card photo in base64

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
};

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendFile(req, res, file) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const headers = {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': stat.size,
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  if (rel === '/') rel = '/index.html';
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  if (rel === '/favicon.ico') rel = '/favicon.svg';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep) && file !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403, { 'content-type': 'text/plain' });
    res.end('Forbidden');
    return;
  }
  sendFile(req, res, file);
}

async function onRequest(req, res) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400); res.end('Bad request'); return;
  }
  const pathname = url.pathname;
  const method = req.method || 'GET';

  if (pathname.startsWith('/api/')) {
    let body = null;
    let rawBody = '';
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const type = String(req.headers['content-type'] || '');
      if (!type.includes('application/json')) {
        res.writeHead(415, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Send JSON with content-type application/json.' }));
        return;
      }
      try {
        rawBody = await readBody(req);
        body = rawBody ? JSON.parse(rawBody) : {};
      } catch (err) {
        if (err.status === 413) {
          res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'That upload is too large. Use a smaller image (under 1.5 MB).' }));
          return;
        }
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'The request body was not valid JSON.' }));
        return;
      }
    }
    const db = store.init();
    const ctx = {
      req, res, method, path: pathname, query: url.searchParams, body, rawBody, db,
      save: store.save,
      cookies: parseCookies(req.headers.cookie),
      secure: String(req.headers['x-forwarded-proto'] || '').includes('https'),
    };
    try {
      await handleApi(ctx);
    } catch (err) {
      console.error('API error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Something went wrong on the server. Please try again.' }));
      }
    }
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain' });
    res.end('Method not allowed');
    return;
  }
  serveStatic(req, res, pathname);
}

store.init();
http.createServer((req, res) => {
  onRequest(req, res).catch((err) => {
    console.error('Unhandled error:', err);
    if (!res.headersSent) { res.writeHead(500); res.end('Server error'); }
  });
}).listen(PORT, HOST, () => {
  console.log(`Valore Top Up is running at http://localhost:${PORT}`);
  console.log(`Owner admin console: http://localhost:${PORT}/admin`);
});
