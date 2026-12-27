#!/usr/bin/env node
// Usage: node scripts/editor.mjs [--port 4310]    Local only: nothing outside this computer can reach it.
import {build} from 'esbuild';
import {spawn} from 'node:child_process';
import {createReadStream, readFileSync, realpathSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {extname, join, sep} from 'node:path';
import {editPath, fail, readEdit, root, writeEdit} from './lib.mjs';

const flag = process.argv.indexOf('--port');
const port = flag < 0 ? 4310 : Number(process.argv[flag + 1]);
const version = () => createHash('sha1').update(readFileSync(editPath)).digest('hex');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff'};

const app = new Map();
const result = await build({
  absWorkingDir: root, entryPoints: {main: 'editor/main.tsx'}, bundle: true, format: 'esm', outdir: 'app', publicPath: '/app', write: false,
  minify: true, jsx: 'automatic', define: {'process.env.NODE_ENV': '"production"'}, loader: {'.woff2': 'file', '.woff': 'file'}, logLevel: 'error',
});
for (const f of result.outputFiles) app.set(f.path.slice(root.length).split(sep).join('/').replace(/^\/?/, '/'), f.contents);

let job = {state: 'idle'};
const render = () => {
  job = {state: 'running', text: '0%'};
  const child = spawn(process.execPath, ['scripts/render.mjs'], {cwd: root});
  let errors = '';
  child.stdout.on('data', (d) => { const m = String(d).match(/\d+%/g); if (m) job.text = m.at(-1); });
  child.stderr.on('data', (d) => { errors = (errors + d).slice(-4000); });
  child.on('error', (e) => { job = {state: 'failed', text: e.message}; });
  child.on('close', (code) => {
    if (code) console.error(errors);
    job = code === 0 ? {state: 'done'} : {state: 'failed', text: 'شوف التفاصيل في نافذة الأوامر'};
  });
};

const sendFile = (req, res, base, name) => {
  let file, stat;
  try {
    const home = realpathSync(join(root, base));
    file = realpathSync(join(home, name));
    if (!file.startsWith(home + sep)) throw new Error('outside');
    stat = statSync(file);
    if (!stat.isFile()) throw new Error('not a file');
  } catch { res.writeHead(404).end(); return; }
  const head = {'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache'};
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let [start, end] = [0, stat.size - 1];
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, stat.size - Number(m[2]));
    if (m[1] && m[2]) end = Math.min(end, Number(m[2]));
    if (start > end) { res.writeHead(416, {'content-range': `bytes */${stat.size}`}).end(); return; }
    head['content-range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  head['content-length'] = Math.max(0, end - start + 1);
  res.writeHead(head['content-range'] ? 206 : 200, head);
  if (req.method === 'HEAD' || !stat.size) { res.end(); return; }
  createReadStream(file, {start, end}).on('error', () => res.destroy()).pipe(res);
};

const body = async (req) => {
  const parts = [];
  let size = 0;
  for await (const p of req) { size += p.length; if (size > 2e7) throw new Error('too large'); parts.push(p); }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
};

const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
const server = createServer(async (req, res) => {
  const json = (code, data) => res.writeHead(code, {'content-type': 'application/json', 'cache-control': 'no-store'}).end(JSON.stringify(data));
  try {
    // Other websites open in the same browser must not be able to read or change the project.
    if (!hosts.includes(req.headers.host)) return json(403, {error: 'forbidden'});
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const from = req.headers.origin?.replace('http://', '');
      if (!hosts.includes(from) || !req.headers['content-type']?.startsWith('application/json')) return json(403, {error: 'forbidden'});
    }
    if (path === '/api/edit' && req.method === 'GET') return json(200, {edit: readEdit(), version: version()});
    if (path === '/api/edit' && req.method === 'PUT') {
      const data = await body(req);
      const e = data.edit;
      if (!e?.source || ![e.cuts, e.words, e.graphics, e.focus].every(Array.isArray)) return json(400, {error: 'bad edit'});
      if (data.version !== version()) return json(409, {error: 'changed elsewhere'});
      writeEdit(e);
      return json(200, {version: version()});
    }
    if (path === '/api/render' && req.method === 'GET') return json(200, job);
    if (path === '/api/render' && req.method === 'POST') { if (job.state !== 'running') render(); return json(200, job); }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, {error: 'method'});
    if (path === '/') return sendFile(req, res, 'editor', 'index.html');
    if (path === '/editor.css') return sendFile(req, res, 'editor', 'editor.css');
    if (app.has(path)) return res.writeHead(200, {'content-type': TYPES[extname(path)] ?? 'application/octet-stream'}).end(app.get(path));
    if (path === '/out/reel.mp4') return sendFile(req, res, 'out', 'reel.mp4');
    return sendFile(req, res, 'public', path.slice(1));
  } catch (e) { if (!res.headersSent) json(500, {error: e.message}); else res.destroy(); }
});
server.on('error', (e) => fail(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try --port ${port + 1}` : e.message));
server.listen(port, '127.0.0.1', () => console.log(`Editor: http://127.0.0.1:${port}`));
