'use strict';
// Scanner endpoint multi-bahasa: JS/TS (Express, Fastify, Hono, Koa-router, NestJS, Next.js),
// Python (FastAPI, Flask, Django), PHP (Laravel), Go (gin/chi/echo/net-http), Java (Spring).
const fs = require('fs');
const path = require('path');

const IGNORE = new Set(['node_modules', 'dist', 'build', 'vendor', 'target', 'coverage', 'out', '__pycache__', 'venv', 'env']);
const EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.php', '.go', '.java']);
const JS_RE = /\.(m?[jt]sx?|cjs)$/;

function walk(dir, out = [], depth = 0) {
  if (depth > 12 || out.length > 6000) return out;
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (e.name.startsWith('.') || IGNORE.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out, depth + 1);
    else if (EXT.has(path.extname(e.name)) && !/\.(test|spec|stories)\.|\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

function norm(p) {
  p = String(p || '');
  p = p.replace(/:(\w+)(\([^)]*\))?\??/g, '{$1}');
  p = p.replace(/<(?:[\w.]+:)?(\w+)>/g, '{$1}');
  p = p.replace(/\[\.\.\.(\w+)\]/g, '{$1}').replace(/\[(\w+)\]/g, '{$1}');
  p = '/' + p;
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/$/, '');
  return p;
}
const join = (a, b) => norm((a || '') + '/' + (b || ''));
const lineOf = (t, i) => t.slice(0, i).split('\n').length;

function resolveImport(from, spec, texts) {
  const base = path.resolve(path.dirname(from), spec);
  const exts = ['', '.js', '.ts', '.mjs', '.cjs', '.tsx', '.jsx'];
  for (const e of exts) if (texts.has(base + e)) return base + e;
  for (const e of exts.slice(1)) if (texts.has(path.join(base, 'index' + e))) return path.join(base, 'index' + e);
  return null;
}

// Prefix mount: app.use('/users', usersRouter) / fastify.register(x,{prefix})
function jsMounts(files, texts) {
  const byFile = {};
  for (const f of files) {
    if (!JS_RE.test(f)) continue;
    const t = texts.get(f);
    if (!t) continue;
    const imp = {};
    let m;
    const r1 = /(?:import\s+(\w+)\s+from|(?:const|let|var)\s+(\w+)\s*=\s*require\()\s*['"](\.[^'"]+)['"]/g;
    while ((m = r1.exec(t))) { const r = resolveImport(f, m[3], texts); if (r) imp[m[1] || m[2]] = r; }
    const r2 = /\.use\(\s*['"`](\/[^'"`]*)['"`]\s*,(?:[^;]*?,)?\s*([A-Za-z_$][\w$.]*)\s*\)/g;
    while ((m = r2.exec(t))) if (imp[m[2]]) byFile[imp[m[2]]] = m[1];
    const r3 = /\.register\(\s*([A-Za-z_$][\w$.]*)\s*,\s*\{[^}]*prefix\s*:\s*['"`]([^'"`]+)['"`]/g;
    while ((m = r3.exec(t))) if (imp[m[1]]) byFile[imp[m[1]]] = m[2];
    const r4 = /\.use\(\s*['"`](\/[^'"`]*)['"`]\s*,\s*require\(\s*['"](\.[^'"]+)['"]\s*\)/g;
    while ((m = r4.exec(t))) { const r = resolveImport(f, m[2], texts); if (r) byFile[r] = m[1]; }
  }
  return byFile;
}

function jsScan(t, rel, filePrefix, add) {
  let m;
  const re = /\b([A-Za-z_$][\w$]*)\s*\.\s*(get|post|put|patch|delete|head|options|all)\s*\(\s*(['"`])(\/[^'"`\n]*)\3/g;
  const okObj = /^(app|api|router|route|routes|server|fastify|hono|v\d+|\w*(router|routes|app|api|server))$/i;
  while ((m = re.exec(t))) if (okObj.test(m[1])) add(m[2], join(filePrefix, m[4]), m.index);

  // NestJS
  if (/@Controller\(/.test(t)) {
    const c = /@Controller\(\s*(?:\{[^}]*path\s*:\s*)?(?:['"`]([^'"`]*)['"`])?/.exec(t);
    const pre = c && c[1] ? c[1] : '';
    const rm = /@(Get|Post|Put|Patch|Delete|Head|Options|All)\(\s*(?:['"`]([^'"`]*)['"`])?\s*\)/g;
    while ((m = rm.exec(t))) add(m[1], join(pre, m[2] || ''), m.index);
  }

  // Next.js app router
  let nm = /(?:^|\/)app\/((?:.*\/)?)route\.[jt]sx?$/.exec(rel);
  if (nm) {
    const segs = nm[1].split('/').filter(s => s && !/^\(.*\)$/.test(s) && !s.startsWith('@'));
    const base = '/' + segs.join('/');
    const mr = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;
    while ((m = mr.exec(t))) add(m[1], base, m.index);
  }
  // Next.js pages/api
  nm = /(?:^|\/)pages\/(api\/.*)\.[jt]sx?$/.exec(rel);
  if (nm) {
    const base = '/' + nm[1].replace(/\/index$/, '');
    const found = new Set();
    const mr = /req\.method\s*===?\s*['"](GET|POST|PUT|PATCH|DELETE)['"]|case\s+['"](GET|POST|PUT|PATCH|DELETE)['"]/g;
    while ((m = mr.exec(t))) found.add(m[1] || m[2]);
    if (!found.size) found.add('GET');
    found.forEach(x => add(x, base, 0));
  }
}

function pyScan(t, rel, add) {
  let m;
  const prefixes = {};
  const rp = /(\w+)\s*=\s*(?:APIRouter|Blueprint)\(([^)]*)\)/g;
  while ((m = rp.exec(t))) {
    const p = /(?:prefix|url_prefix)\s*=\s*['"]([^'"]*)['"]/.exec(m[2]);
    if (p) prefixes[m[1]] = p[1];
  }
  const re = /@(\w+)\.(get|post|put|patch|delete|head|options)\(\s*(['"])([^'"]*)\3/g;
  while ((m = re.exec(t))) add(m[2], join(prefixes[m[1]], m[4]), m.index);
  const rr = /@(\w+)\.route\(\s*(['"])([^'"]*)\2([^)]*)\)/g;
  while ((m = rr.exec(t))) {
    const ms = /methods\s*=\s*[\[(]([^\])]*)[\])]/.exec(m[4]);
    const list = ms ? (ms[1].match(/[A-Za-z]+/g) || ['GET']) : ['GET'];
    list.forEach(x => add(x, join(prefixes[m[1]], m[3]), m.index));
  }
  if (/urls\.py$/.test(rel)) {
    const rd = /\b(?:re_)?path\(\s*r?(['"])([^'"]*)\1/g;
    while ((m = rd.exec(t))) add('GET', m[2].replace(/^\^|\$$/g, ''), m.index);
  }
}

function phpScan(t, rel, add) {
  const pre = /(?:^|\/)routes\/api\.php$/.test(rel) ? '/api' : '';
  let m;
  const re = /Route::(get|post|put|patch|delete|options|any)\(\s*['"]([^'"]*)['"]/g;
  while ((m = re.exec(t))) add(m[1], join(pre, m[2]), m.index);
  const ra = /Route::apiResource\(\s*['"]([^'"]+)['"]/g;
  while ((m = ra.exec(t))) {
    const b = join(pre, m[1]);
    add('GET', b, m.index); add('POST', b, m.index);
    add('GET', b + '/{id}', m.index); add('PUT', b + '/{id}', m.index); add('DELETE', b + '/{id}', m.index);
  }
}

function goScan(t, rel, add) {
  const re = /\b(\w+)\.(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|Get|Post|Put|Patch|Delete|Head|Options|Handle|HandleFunc)\(\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(t))) {
    if (/^(client|redis|rdb|cache|db|ctx|c|req|resty|session)$/i.test(m[1])) continue;
    let method = m[2].toUpperCase(), p = m[3];
    const mm = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/.*)$/.exec(p);
    if (mm) { method = mm[1]; p = mm[2]; }
    if (!p.startsWith('/')) continue;
    add(/^HANDLE/.test(method) ? 'GET' : method, p, m.index);
  }
}

function javaScan(t, rel, add) {
  if (!/@(Rest)?Controller/.test(t)) return;
  const ci = t.search(/\bclass\s+\w+/);
  const head = ci > 0 ? t.slice(0, ci) : '';
  const cm = /@RequestMapping\(\s*(?:(?:value|path)\s*=\s*)?\{?\s*"([^"]*)"/.exec(head);
  const pre = cm ? cm[1] : '';
  const body = ci > 0 ? t.slice(ci) : t;
  const off = ci > 0 ? ci : 0;
  let m;
  const re = /@(Get|Post|Put|Patch|Delete)Mapping(?:\(\s*(?:(?:value|path)\s*=\s*)?\{?\s*(?:"([^"]*)")?[^)]*\))?/g;
  while ((m = re.exec(body))) add(m[1], join(pre, m[2] || ''), off + m.index);
  const rm = /@RequestMapping\(([^)]*)\)/g;
  while ((m = rm.exec(body))) {
    const p = /(?:value|path)\s*=\s*\{?\s*"([^"]*)"/.exec(m[1]);
    const me = /RequestMethod\.(\w+)/.exec(m[1]);
    if (p && me) add(me[1], join(pre, p[1]), off + m.index);
  }
}

function scan(root, opts = {}) {
  root = path.resolve(root);
  const files = walk(root);
  const texts = new Map();
  for (const f of files) {
    try { texts.set(f, fs.statSync(f).size > 600000 ? '' : fs.readFileSync(f, 'utf8')); } catch { texts.set(f, ''); }
  }
  const mounts = jsMounts(files, texts);
  const out = [];
  for (const f of files) {
    const t = texts.get(f);
    if (!t) continue;
    const rel = path.relative(root, f).split(path.sep).join('/');
    const add = (method, p, idx) => out.push({
      method: (method.toUpperCase() === 'ALL' ? 'GET' : method.toUpperCase()),
      path: norm(opts.prefix ? opts.prefix + '/' + p : p),
      source: 'scan', file: rel, line: lineOf(t, idx || 0)
    });
    try {
      if (JS_RE.test(f)) jsScan(t, rel, mounts[f] || '', add);
      else if (f.endsWith('.py')) pyScan(t, rel, add);
      else if (f.endsWith('.php')) phpScan(t, rel, add);
      else if (f.endsWith('.go')) goScan(t, rel, add);
      else if (f.endsWith('.java')) javaScan(t, rel, add);
    } catch { /* abaikan file yang gagal diparse */ }
  }
  const seen = new Set();
  return out.filter(e => { const k = e.method + ' ' + e.path; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------- OpenAPI / Swagger ----------
const SPEC_PATHS = ['/openapi.json', '/swagger.json', '/v3/api-docs', '/api-docs', '/api/openapi.json', '/api/swagger.json', '/docs-json', '/swagger/v1/swagger.json', '/api/docs.json'];

function skeleton(schema, doc, depth = 0) {
  if (!schema || depth > 4) return null;
  if (schema.$ref) {
    const parts = schema.$ref.replace(/^#\//, '').split('/');
    let n = doc;
    for (const p of parts) n = n && n[p];
    return skeleton(n, doc, depth + 1);
  }
  if (schema.example !== undefined) return schema.example;
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map(s => skeleton(s, doc, depth + 1) || {}));
  if (schema.enum) return schema.enum[0];
  switch (schema.type) {
    case 'object': case undefined: {
      if (!schema.properties) return schema.type === 'object' ? {} : null;
      const o = {};
      for (const k of Object.keys(schema.properties)) o[k] = skeleton(schema.properties[k], doc, depth + 1);
      return o;
    }
    case 'array': return [skeleton(schema.items, doc, depth + 1)];
    case 'integer': case 'number': return 0;
    case 'boolean': return false;
    default: return schema.format === 'date-time' ? new Date().toISOString() : 'string';
  }
}

async function fetchJson(url, ms = 1500) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(tm); }
}

async function probeOpenApi(target) {
  for (const sp of SPEC_PATHS) {
    const doc = await fetchJson(new URL(sp, target).href);
    if (!doc || !doc.paths) continue;
    let base = '';
    if (doc.basePath) base = doc.basePath;
    else if (doc.servers && doc.servers[0] && doc.servers[0].url) {
      try { base = new URL(doc.servers[0].url, target).pathname; } catch { base = ''; }
      if (base === '/') base = '';
    }
    const eps = [];
    for (const p of Object.keys(doc.paths)) {
      for (const method of Object.keys(doc.paths[p])) {
        if (!/^(get|post|put|patch|delete|head|options)$/.test(method)) continue;
        const op = doc.paths[p][method] || {};
        const params = [].concat(doc.paths[p].parameters || [], op.parameters || []);
        const q = params.filter(x => x.in === 'query' && x.required).map(x => x.name + '=');
        let body = null;
        const rb = op.requestBody && op.requestBody.content;
        if (rb) {
          const c = rb['application/json'] || rb[Object.keys(rb)[0]];
          if (c) body = c.example !== undefined ? c.example : skeleton(c.schema, doc);
        } else {
          const bp = params.find(x => x.in === 'body');
          if (bp) body = skeleton(bp.schema, doc);
        }
        eps.push({
          method: method.toUpperCase(), path: norm(base + '/' + p) + (q.length ? '?' + q.join('&') : ''),
          source: 'openapi', summary: op.summary || op.operationId || '', body
        });
      }
    }
    return { url: sp, endpoints: eps };
  }
  return null;
}

module.exports = { scan, probeOpenApi, norm };
