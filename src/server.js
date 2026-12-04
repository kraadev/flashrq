'use strict';
const http = require('http');
const https = require('https');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { scan, probeOpenApi } = require('./scanner');

const TAG = '<script src="/__flashreq/overlay.js" data-flashreq></script>';

function start({ target, port = 4000, dir = process.cwd(), prefix = '' }) {
  const t = new URL(target);
  const lib = t.protocol === 'https:' ? https : http;
  const tport = Number(t.port) || (t.protocol === 'https:' ? 443 : 80);
  const overlayJs = () => fs.readFileSync(path.join(__dirname, '..', 'overlay', 'overlay.js'));
  const self = `http://localhost:${port}`;
  let cache = { at: 0, data: null };

  async function endpoints(force) {
    if (!force && cache.data && Date.now() - cache.at < 3000) return cache.data;
    const scanned = scan(dir, { prefix });
    const oa = await probeOpenApi(t.origin).catch(() => null);
    const map = new Map();
    for (const e of scanned) map.set(e.method + ' ' + e.path, e);
    if (oa) for (const e of oa.endpoints) map.set(e.method + ' ' + e.path.split('?')[0], e); // OpenAPI menimpa (punya body/summary)
    const list = [...map.values()].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
    cache = { at: Date.now(), data: { target: t.origin, dir, openapi: oa ? oa.url : null, scanned: scanned.length, endpoints: list } };
    return cache.data;
  }

  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  };
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', ...cors }); res.end(JSON.stringify(obj)); };
  const readBody = req => new Promise(r => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });

  async function internal(req, res) {
    const u = new URL(req.url, self);
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (u.pathname === '/__flashreq/overlay.js') { res.writeHead(200, { 'content-type': 'application/javascript', ...cors, 'cache-control': 'no-store' }); return res.end(overlayJs()); }
    if (u.pathname === '/__flashreq/logo.png') {
      const logo = fs.readFileSync(path.join(__dirname, '..', 'overlay', 'logo.png'));
      res.writeHead(200, { 'content-type': 'image/png', ...cors, 'cache-control': 'no-store' });
      return res.end(logo);
    }
    if (u.pathname === '/__flashreq/endpoints') return json(res, 200, await endpoints(u.searchParams.has('refresh')));
    if (u.pathname === '/__flashreq/send' && req.method === 'POST') {
      try {
        const p = JSON.parse((await readBody(req)).toString() || '{}');
        const url = new URL(p.url, t.origin).href;
        const t0 = Date.now();
        const hasBody = p.body != null && p.body !== '' && !/^(GET|HEAD)$/i.test(p.method);
        const r = await fetch(url, { method: p.method || 'GET', headers: p.headers || {}, body: hasBody ? p.body : undefined, redirect: 'manual' });
        const text = await r.text();
        const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
        return json(res, 200, { status: r.status, statusText: r.statusText, headers, body: text, ms: Date.now() - t0 });
      } catch (e) { return json(res, 200, { error: String(e && e.message || e) }); }
    }
    json(res, 404, { error: 'not found' });
  }

  function proxy(req, res) {
    const headers = { ...req.headers, host: t.host, 'accept-encoding': 'identity' };
    if (headers.origin) headers.origin = t.origin;
    if (headers.referer) headers.referer = headers.referer.replace(self, t.origin);
    const up = lib.request({ hostname: t.hostname, port: tport, path: req.url, method: req.method, headers }, ur => {
      const h = { ...ur.headers };
      if (h.location) h.location = String(h.location).split(t.origin).join(self);
      delete h['content-security-policy']; delete h['content-security-policy-report-only']; delete h['x-frame-options'];
      if (h['set-cookie']) h['set-cookie'] = [].concat(h['set-cookie']).map(c => c.replace(/;\s*secure/ig, '').replace(/;\s*domain=[^;]+/ig, ''));
      const isHtml = /text\/html/i.test(h['content-type'] || '');
      if (!isHtml) { res.writeHead(ur.statusCode, h); return ur.pipe(res); }
      const chunks = [];
      ur.on('data', c => chunks.push(c));
      ur.on('end', () => {
        let html = Buffer.concat(chunks).toString('utf8');
        html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, TAG + '</body>') : html + TAG;
        delete h['content-length']; delete h['etag'];
        h['content-length'] = Buffer.byteLength(html);
        res.writeHead(ur.statusCode, h);
        res.end(html);
      });
    });
    up.on('error', e => { res.writeHead(502, { 'content-type': 'text/plain' }); res.end('FlashReq: target tidak bisa dihubungi (' + t.origin + '): ' + e.message); });
    req.pipe(up);
  }

  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/__flashreq/')) return internal(req, res).catch(e => json(res, 500, { error: String(e) }));
    proxy(req, res);
  });

  // WebSocket (HMR Vite/Next/webpack) diteruskan apa adanya
  server.on('upgrade', (req, socket, head) => {
    const up = net.connect(tport, t.hostname, () => {
      let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        const k = req.rawHeaders[i]; let v = req.rawHeaders[i + 1];
        if (/^host$/i.test(k)) v = t.host; else if (/^origin$/i.test(k)) v = t.origin;
        raw += `${k}: ${v}\r\n`;
      }
      up.write(raw + '\r\n'); if (head && head.length) up.write(head);
      up.pipe(socket); socket.pipe(up);
    });
    up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy());
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve({ server, url: self, endpoints }));
  });
}

module.exports = { start };
