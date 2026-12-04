/* FlashReq overlay - vanilla JS, Shadow DOM (tidak bentrok dengan CSS aplikasi). */
(function () {
  if (window.__flashreq) return;
  window.__flashreq = true;

  var scr = document.currentScript;
  var BASE = (scr && scr.src ? new URL(scr.src).origin : location.origin) + '/__flashreq';
  var rawFetch = window.fetch.bind(window);

  // ---------- storage ----------
  var LS = {
    get: function (k, d) {
      try {
        var v = localStorage.getItem('flashreq:' + k);
        if (v == null) {
          v = localStorage.getItem('easyreq:' + k);
          if (v != null) localStorage.setItem('flashreq:' + k, v);
        }
        return v == null ? d : JSON.parse(v);
      } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('flashreq:' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- state ----------
  var state = { discovered: [], live: new Map(), history: LS.get('history', []), meta: {}, filter: '' };

  // ---------- rekam request live dari aplikasi ----------
  function rec(method, url, body) {
    try {
      var u = new URL(url, location.href);
      if (u.pathname.indexOf('/__flashreq') === 0 || /^\/(@vite|_next\/static|__)/.test(u.pathname)) return;
      var p = u.origin === location.origin ? u.pathname : u.origin + u.pathname;
      method = String(method || 'GET').toUpperCase();
      var key = method + ' ' + p;
      var b = typeof body === 'string' ? body : '';
      if (!state.live.has(key)) { state.live.set(key, { method: method, path: p + u.search, source: 'live', bodyText: b }); renderList(); }
    } catch (e) {}
  }
  window.fetch = function (i, o) {
    try { rec((o && o.method) || (i && i.method) || 'GET', typeof i === 'string' ? i : (i && i.url) || String(i), o && o.body); } catch (e) {}
    return rawFetch.apply(window, arguments);
  };
  var xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { rec(m, u); return xo.apply(this, arguments); };

  // ---------- UI ----------
  var CSS = [
    ':host{all:initial}*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '.fab{position:fixed;right:16px;bottom:16px;background:#4f46e5;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}',
    '.panel{position:fixed;right:16px;bottom:16px;width:min(980px,96vw);height:72vh;background:#0f1117;color:#e6e8ee;border:1px solid #2a2f3d;border-radius:12px;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.5);font-size:13px;overflow:hidden}',
    '.panel[hidden],[hidden]{display:none!important}',
    '.bar{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#161a24;border-bottom:1px solid #2a2f3d}',
    '.icon{width:16px;height:16px;display:inline-block;vertical-align:-3px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.brand-logo{width:24px;height:24px;object-fit:contain}',
    '.fab-logo{width:28px;height:28px;object-fit:contain;margin-right:2px}',
    '.icon-button{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0}',
    '.fab{display:flex;align-items:center;gap:6px}',
    '.bar-title{display:inline-flex;align-items:center;gap:6px}',
    '.muted{color:#8b93a7;font-size:12px}.sp{flex:1}',
    '.body{flex:1;display:flex;min-height:0}',
    'aside{width:300px;border-right:1px solid #2a2f3d;display:flex;flex-direction:column;min-height:0}',
    'aside input{margin:8px;padding:7px 9px;background:#0b0d13;border:1px solid #2a2f3d;border-radius:6px;color:#e6e8ee}',
    '#list{overflow:auto;flex:1;padding-bottom:8px}',
    '.grp{padding:8px 12px 4px;color:#8b93a7;font-size:11px;text-transform:uppercase;letter-spacing:.05em}',
    '.item{display:flex;gap:8px;align-items:center;padding:5px 12px;cursor:pointer;white-space:nowrap}',
    '.item:hover{background:#1b2030}.item.sel{background:#262c44}',
    '.item .p{overflow:hidden;text-overflow:ellipsis;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px}',
    '.m{min-width:48px;text-align:center;font-size:10px;font-weight:700;border-radius:4px;padding:2px 4px;color:#0b0d13}',
    '.m.GET{background:#34d399}.m.POST{background:#fbbf24}.m.PUT{background:#60a5fa}.m.PATCH{background:#a78bfa}.m.DELETE{background:#f87171}.m.HEAD,.m.OPTIONS{background:#94a3b8}',
    'main{flex:1;display:flex;flex-direction:column;min-width:0;padding:10px;gap:8px;overflow:auto}',
    '.reqline{display:flex;gap:6px}',
    'select,input,textarea,button{font-size:13px;color:#e6e8ee;background:#0b0d13;border:1px solid #2a2f3d;border-radius:6px;padding:7px 9px}',
    '#url{flex:1;min-width:0;font-family:ui-monospace,Menlo,Consolas,monospace}',
    'button{cursor:pointer}button:hover{border-color:#4f46e5}',
    'button.primary{background:#4f46e5;border-color:#4f46e5;color:#fff;font-weight:600}',
    '.tabs{display:flex;gap:4px;align-items:center}.tabs button{padding:4px 10px}.tabs button.on{background:#262c44;border-color:#4f46e5}',
    'textarea{width:100%;min-height:120px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;resize:vertical}',
    '#params{display:flex;gap:6px;flex-wrap:wrap}#params label{font-size:11px;color:#8b93a7;display:flex;gap:4px;align-items:center}',
    '#params input{width:120px;padding:4px 6px}',
    '.resbar{display:flex;gap:12px;align-items:center;font-size:12px}',
    '.st{font-weight:700}.ok{color:#34d399}.err{color:#f87171}.warn{color:#fbbf24}',
    'pre{margin:0;padding:10px;background:#0b0d13;border:1px solid #2a2f3d;border-radius:6px;overflow:auto;flex:1;min-height:140px;font-size:12px;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,Menlo,Consolas,monospace}',
    'details{font-size:12px}details pre{min-height:0;max-height:160px}',
    '.row{display:flex;gap:6px;align-items:center}label.chk{font-size:12px;color:#8b93a7;display:flex;gap:4px;align-items:center}',
    '@media(max-width:700px){aside{width:140px}}'
  ].join('');

  var icons = {
    refresh: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/></svg>',
    close: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>'
  };
  var logo = '<img class="brand-logo" src="' + BASE + '/logo.png" alt="FlashReq">';
  var fabLogo = '<img class="fab-logo" src="' + BASE + '/logo.png" alt="" aria-hidden="true">';

  var HTML = '<button class="fab" id="fab">' + fabLogo + '<span>FlashReq</span></button>' +
    '<div class="panel" id="panel" hidden>' +
    '<div class="bar"><b class="bar-title">' + logo + '<span>FlashReq</span></b><span class="muted" id="meta"></span><span class="sp"></span>' +
    '<button id="rescan" title="Pindai ulang source">' + icons.refresh + ' Scan</button><button id="neww">+ Baru</button><button class="icon-button" id="close" title="Tutup">' + icons.close + '</button></div>' +
    '<div class="body"><aside><input id="q" placeholder="Cari endpoint…"><div id="list"></div></aside>' +
    '<main>' +
    '<div class="reqline"><select id="method"><option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option><option>HEAD</option><option>OPTIONS</option></select>' +
    '<input id="url" placeholder="/api/users" spellcheck="false"><button class="primary" id="send">Send</button></div>' +
    '<div id="params"></div>' +
    '<div class="tabs"><button data-t="body" class="on">Body</button><button data-t="headers">Headers</button><button data-t="auth">Auth</button>' +
    '<span class="sp"></span><label class="chk"><input type="checkbox" id="relay">via server (bypass CORS)</label><button id="curl">Copy cURL</button></div>' +
    '<textarea id="body" spellcheck="false" placeholder="{ &quot;key&quot;: &quot;value&quot; }"></textarea>' +
    '<textarea id="headers" spellcheck="false" hidden placeholder="Header-Name: value (satu per baris)"></textarea>' +
    '<div id="auth" hidden><input id="token" style="width:100%" placeholder="Bearer token (otomatis jadi header Authorization, tersimpan)"></div>' +
    '<div class="resbar" id="resbar"><span class="muted">Pilih endpoint di kiri lalu tekan Send (Ctrl+Enter).</span></div>' +
    '<details id="rh" hidden><summary>Response headers</summary><pre id="rhp"></pre></details>' +
    '<pre id="res"></pre></main></div></div>';

  var host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:0;bottom:0';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + CSS + '</style>' + HTML;
  document.documentElement.appendChild(host);
  var $ = function (s) { return root.querySelector(s); };
  var el = { fab: $('#fab'), panel: $('#panel'), list: $('#list'), q: $('#q'), method: $('#method'), url: $('#url'), body: $('#body'), headers: $('#headers'), auth: $('#auth'), token: $('#token'), res: $('#res'), resbar: $('#resbar'), params: $('#params'), meta: $('#meta'), relay: $('#relay'), rh: $('#rh'), rhp: $('#rhp') };
  el.token.value = LS.get('token', '');
  el.relay.checked = LS.get('relay', false);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toggle(open) { var o = open == null ? el.panel.hidden : open; el.panel.hidden = !o; el.fab.hidden = o; if (o) refresh(false); }

  // ---------- daftar endpoint ----------
  var selected = null;
  function groups() {
    var f = state.filter.toLowerCase();
    var match = function (e) { return !f || (e.method + ' ' + e.path + ' ' + (e.summary || '') + ' ' + (e.file || '')).toLowerCase().indexOf(f) > -1; };
    return [
      ['Dari OpenAPI / Source code', state.discovered.filter(match)],
      ['Live dari halaman ini', Array.from(state.live.values()).filter(match)],
      ['Riwayat', state.history.filter(match)]
    ];
  }
  var flat = [];
  function renderList() {
    flat = [];
    var html = '';
    groups().forEach(function (g) {
      if (!g[1].length) return;
      html += '<div class="grp">' + g[0] + ' (' + g[1].length + ')</div>';
      g[1].forEach(function (e) {
        var i = flat.push(e) - 1;
        var tip = e.summary || (e.file ? e.file + ':' + e.line : '');
        html += '<div class="item' + (e === selected ? ' sel' : '') + '" data-i="' + i + '" title="' + esc(tip) + '"><span class="m ' + e.method + '">' + e.method + '</span><span class="p">' + esc(e.path) + '</span></div>';
      });
    });
    el.list.innerHTML = html || '<div class="grp">Belum ada endpoint terbaca. Cek --dir atau tambah manual.</div>';
  }
  el.list.addEventListener('click', function (ev) {
    var n = ev.target.closest('.item'); if (!n) return;
    pick(flat[+n.getAttribute('data-i')]);
  });
  el.q.addEventListener('input', function () { state.filter = el.q.value; renderList(); });

  function pick(e) {
    selected = e;
    el.method.value = e.method;
    el.url.value = e.path;
    var b = '';
    if (e.bodyText != null && e.bodyText !== '') b = e.bodyText;
    else if (e.body != null) b = typeof e.body === 'string' ? e.body : JSON.stringify(e.body, null, 2);
    else if (/^(POST|PUT|PATCH)$/.test(e.method)) b = '{\n  \n}';
    el.body.value = b;
    el.headers.value = e.headersText || '';
    renderParams(); renderList();
  }

  // ---------- path params {id} ----------
  var paramVals = {};
  function renderParams() {
    var names = (el.url.value.match(/\{(\w+)\}/g) || []).map(function (s) { return s.slice(1, -1); });
    var seen = {}; names = names.filter(function (n) { return seen[n] ? false : (seen[n] = 1); });
    el.params.innerHTML = names.map(function (n) { return '<label>' + esc(n) + '<input data-p="' + esc(n) + '" value="' + esc(paramVals[n] || '') + '" placeholder="isi nilai"></label>'; }).join('');
  }
  el.params.addEventListener('input', function (ev) { var p = ev.target.getAttribute('data-p'); if (p) paramVals[p] = ev.target.value; });
  el.url.addEventListener('input', renderParams);
  function fillParams(u) { return u.replace(/\{(\w+)\}/g, function (m, n) { return paramVals[n] ? encodeURIComponent(paramVals[n]) : m; }); }

  // ---------- tabs ----------
  root.querySelectorAll('.tabs [data-t]').forEach(function (b) {
    b.addEventListener('click', function () {
      root.querySelectorAll('.tabs [data-t]').forEach(function (x) { x.classList.toggle('on', x === b); });
      ['body', 'headers', 'auth'].forEach(function (t) { $('#' + t).hidden = t !== b.getAttribute('data-t'); });
    });
  });
  el.token.addEventListener('input', function () { LS.set('token', el.token.value); });
  el.relay.addEventListener('change', function () { LS.set('relay', el.relay.checked); });

  // ---------- build request ----------
  function parseHeaders() {
    var h = {};
    el.headers.value.split('\n').forEach(function (l) { var i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
    return h;
  }
  function build() {
    var m = el.method.value, u = fillParams(el.url.value.trim()), h = parseHeaders();
    var has = function (k) { return Object.keys(h).some(function (x) { return x.toLowerCase() === k; }); };
    var tok = el.token.value.trim();
    if (tok && !has('authorization')) h.Authorization = /^(bearer|basic)\s/i.test(tok) ? tok : 'Bearer ' + tok;
    var body = el.body.value;
    var hasBody = !/^(GET|HEAD)$/.test(m) && body.trim() !== '';
    if (hasBody && !has('content-type')) { try { JSON.parse(body); h['Content-Type'] = 'application/json'; } catch (e) { h['Content-Type'] = 'text/plain'; } }
    return { method: m, url: new URL(u, location.href).href, headers: h, body: hasBody ? body : undefined };
  }

  // ---------- kirim ----------
  function setBusy(b) { $('#send').textContent = b ? '…' : 'Send'; $('#send').disabled = b; }
  function cls(s) { return s >= 500 ? 'err' : s >= 400 ? 'warn' : 'ok'; }
  async function send() {
    var r; try { r = build(); } catch (e) { el.res.textContent = 'URL tidak valid: ' + e.message; return; }
    setBusy(true); el.res.textContent = '';
    var t0 = performance.now(), out;
    try {
      if (el.relay.checked) {
        var rr = await rawFetch(BASE + '/send', { method: 'POST', body: JSON.stringify(r) });
        var j = await rr.json();
        if (j.error) throw new Error(j.error);
        out = { status: j.status, statusText: j.statusText, headers: j.headers, text: j.body, ms: j.ms };
      } else {
        var resp = await rawFetch(r.url, { method: r.method, headers: r.headers, body: r.body, credentials: 'include' });
        var text = await resp.text(), hs = {};
        resp.headers.forEach(function (v, k) { hs[k] = v; });
        out = { status: resp.status, statusText: resp.statusText, headers: hs, text: text, ms: Math.round(performance.now() - t0) };
      }
      var shown = out.text;
      try { shown = JSON.stringify(JSON.parse(out.text), null, 2); } catch (e) {}
      el.resbar.innerHTML = '<span class="st ' + cls(out.status) + '">' + out.status + ' ' + esc(out.statusText || '') + '</span><span class="muted">' + out.ms + ' ms</span><span class="muted">' + new Blob([out.text]).size + ' B</span>';
      el.res.textContent = shown;
      el.rhp.textContent = Object.keys(out.headers).map(function (k) { return k + ': ' + out.headers[k]; }).join('\n');
      el.rh.hidden = false;
      pushHistory(r);
    } catch (e) {
      el.resbar.innerHTML = '<span class="st err">Gagal</span>';
      el.res.textContent = String(e.message || e) + '\n\nJika ini error CORS (URL lain origin), aktifkan "via server (bypass CORS)".';
      el.rh.hidden = true;
    }
    setBusy(false);
  }
  function pushHistory() {
    var item = { method: el.method.value, path: el.url.value, source: 'history', bodyText: el.body.value, headersText: el.headers.value };
    state.history = state.history.filter(function (h) { return !(h.method === item.method && h.path === item.path && h.bodyText === item.bodyText); });
    state.history.unshift(item); state.history = state.history.slice(0, 25);
    LS.set('history', state.history); renderList();
  }
  function curl() {
    try {
      var r = build(), s = 'curl -X ' + r.method + " '" + r.url + "'";
      Object.keys(r.headers).forEach(function (k) { s += " -H '" + k + ': ' + String(r.headers[k]).replace(/'/g, "'\\''") + "'"; });
      if (r.body) s += " -d '" + r.body.replace(/'/g, "'\\''") + "'";
      navigator.clipboard.writeText(s); $('#curl').textContent = 'Tersalin'; setTimeout(function () { $('#curl').textContent = 'Copy cURL'; }, 1200);
    } catch (e) {}
  }

  // ---------- load data ----------
  async function refresh(force) {
    try {
      var r = await rawFetch(BASE + '/endpoints' + (force ? '?refresh=1' : ''));
      var d = await r.json();
      state.discovered = d.endpoints; state.meta = d;
      el.meta.textContent = d.endpoints.length + ' endpoint' + (d.openapi ? ' · OpenAPI OK' : '') + ' · target ' + d.target;
    } catch (e) { el.meta.textContent = 'tidak bisa memuat endpoint dari ' + BASE; }
    renderList();
  }

  // ---------- events ----------
  el.fab.addEventListener('click', function () { toggle(true); });
  $('#close').addEventListener('click', function () { toggle(false); });
  $('#rescan').addEventListener('click', function () { refresh(true); });
  $('#neww').addEventListener('click', function () { selected = null; el.method.value = 'GET'; el.url.value = ''; el.body.value = ''; el.headers.value = ''; renderParams(); renderList(); el.url.focus(); });
  $('#send').addEventListener('click', send);
  $('#curl').addEventListener('click', curl);
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); send(); }
    else if (ev.key === 'Enter' && ev.target === el.url) { ev.preventDefault(); send(); }
    ev.stopPropagation();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey && ev.shiftKey && (ev.key === 'E' || ev.key === 'e')) { ev.preventDefault(); toggle(el.panel.hidden); }
  });

  refresh(false);
})();
