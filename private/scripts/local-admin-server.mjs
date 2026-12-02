import http from 'node:http';
import {readFile, stat, realpath, appendFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, extname, sep} from 'node:path';
import {spawn} from 'node:child_process';
const root = fileURLToPath(new URL('../../', import.meta.url));
export const port = 18743;
const directory = resolve(root, 'dist-panel');
const identity = 'batting-shop-admin-v1';
const logs = resolve(root, 'artifacts/local-admin');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.cur':'image/x-icon'};
if (process.argv.includes('--serve')) {
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    try {
      if (req.url === '/__batting_shop_health') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({service:identity,pid:process.pid}));
      }
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const candidate = resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!candidate.startsWith(directory + sep)) throw new Error('Forbidden');
      const relative = candidate.slice(directory.length + 1);
      if (relative.split(/[\\/]/).some(part => part.startsWith('.') || part.startsWith('_'))) throw new Error('Forbidden');
      const file = await realpath(candidate);
      if (!file.startsWith(directory + sep) || !(await stat(file)).isFile()) throw new Error('Forbidden');
      const body = await readFile(file);
      res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
      res.setHeader('Content-Length', body.length);
      res.writeHead(200); res.end(req.method === 'HEAD' ? undefined : body);
    } catch { res.writeHead(404); res.end('No encontrado'); }
  });
  server.requestTimeout = 15000;
  server.on('error', error => { console.error(error); process.exit(1); });
  server.listen(port, '127.0.0.1', () => console.log(`Admin: http://127.0.0.1:${port}/`));
} else {
  // The lock stays held while a failed worker is restarted.
  const lock = http.createServer();
  lock.on('error', () => process.exit(1));
  lock.listen(port + 1, '127.0.0.1', () => launch());
  let child;
  let stopping = false;
  async function log(message) {
    await mkdir(logs, {recursive:true});
    await appendFile(resolve(logs, 'watchdog.log'), `${new Date().toISOString()} ${message}\n`);
  }
  function launch() {
    child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve'], {cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
    child.stdout.on('data', data => { log(String(data).trim()).catch(() => {}); });
    child.stderr.on('data', data => { log(String(data).trim()).catch(() => {}); });
    child.on('exit', code => {
      log(`Servidor terminado (${code}); reintento en 2 segundos.`).catch(() => {});
      if (!stopping) setTimeout(launch, 2000);
    });
    child.on('error', error => { log(error.message).catch(() => {}); });
  }
  const timer = setInterval(async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/__batting_shop_health`, {signal:AbortSignal.timeout(4000)});
      const health = await response.json();
      if (health.service !== identity || health.pid !== child?.pid) throw new Error('Identidad incorrecta');
    } catch { child?.kill(); }
  }, 10000);
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => {
    stopping = true; clearInterval(timer); child?.kill(); lock.close();
  });
}
