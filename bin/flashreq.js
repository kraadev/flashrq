#!/usr/bin/env node
'use strict';
const net = require('net');
const path = require('path');
const { start } = require('../src/server');

const HELP = `
FlashReq - overlay API tester di browser aplikasi Anda

Pakai:
  npx flashreq [--target http://localhost:3000] [--dir .] [--port 4000] [--prefix /api]

Opsi:
  -t, --target   URL aplikasi/backend yang sedang jalan (default: deteksi otomatis port umum)
  -d, --dir      folder source project untuk dipindai (default: folder saat ini)
  -p, --port     port FlashReq (default: 4000)
      --prefix   prefix global untuk hasil scan, mis. /api (NestJS setGlobalPrefix)
  -h, --help     bantuan

Lalu buka http://localhost:<port> di browser. Tombol "FlashReq" muncul di pojok kanan bawah
(shortcut: Ctrl+Shift+E).
`;

const argv = process.argv.slice(2);
function arg(names, def) {
  for (let i = 0; i < argv.length; i++) for (const n of names) {
    if (argv[i] === n) return argv[i + 1];
    if (argv[i].startsWith(n + '=')) return argv[i].slice(n.length + 1);
  }
  return def;
}

const alive = p => new Promise(r => {
  const s = net.connect({ port: p, host: '127.0.0.1', timeout: 350 });
  s.on('connect', () => { s.destroy(); r(true); });
  s.on('timeout', () => { s.destroy(); r(false); });
  s.on('error', () => r(false));
});

(async () => {
  if (argv.includes('-h') || argv.includes('--help')) { console.log(HELP); return; }
  let target = arg(['--target', '-t']);
  const port = Number(arg(['--port', '-p'], 4000));
  const dir = path.resolve(arg(['--dir', '-d'], process.cwd()));
  const prefix = arg(['--prefix'], '');

  if (!target) {
    const found = [];
    for (const p of [3000, 3001, 5173, 4200, 8000, 8080, 5000, 8888, 9000, 4321]) if (p !== port && await alive(p)) found.push(p);
    if (!found.length) { console.error('Tidak menemukan aplikasi yang berjalan. Jalankan project Anda dulu, atau pakai --target http://localhost:PORT'); process.exit(1); }
    target = 'http://localhost:' + found[0];
    if (found.length > 1) console.log('Beberapa port aktif terdeteksi: ' + found.join(', ') + '. Memakai ' + found[0] + ' (ganti dengan --target).');
  } else if (/^:?\d+$/.test(target)) target = 'http://localhost:' + target.replace(':', '');
  else if (!/^https?:\/\//.test(target)) target = 'http://' + target;

  try {
    const s = await start({ target, port, dir, prefix });
    const info = await s.endpoints(true);
    console.log(`\n  FlashReq aktif ->  ${s.url}\n  Target         ->  ${target}\n  Source         ->  ${dir}`);
    console.log(`  Endpoint       ->  ${info.scanned} dari source${info.openapi ? ' + OpenAPI (' + info.openapi + ')' : ''}, total ${info.endpoints.length}\n`);
    console.log('  Buka URL FlashReq di browser, klik tombol FlashReq (Ctrl+Shift+E).\n');
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} dipakai. Coba --port ${port + 1}` : e.message);
    process.exit(1);
  }
})();
