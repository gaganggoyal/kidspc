// Test the production handler with real HTTP requests, on loopback only.
// Run after pnpm build. Set CADDY_BIN to a local Caddy 2 binary if needed.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'kidpc-routes-'));
const probe = createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const address = '127.0.0.1:' + probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const config = (
  await readFile(new URL('../../../infra/web-static.Caddyfile', import.meta.url), 'utf8')
)
  .replace(':80 {', 'http://' + address + ' {')
  .replace('root * /srv', 'root * "' + dist + '"');
await writeFile(join(dir, 'Caddyfile'), '{\n admin off\n persist_config off\n}\n' + config);
const server = spawn(process.env.CADDY_BIN || 'caddy', ['run', '--config', 'Caddyfile'], {
  cwd: dir,
  env: { ...process.env, HOME: dir, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir },
  stdio: 'inherit',
});
try {
  await once(server, 'spawn');
  const get = (path) => fetch('http://' + address + path, { redirect: 'manual' });
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw Error('Caddy stopped');
    if (await get('/').catch(() => null)) break;
    await delay(50);
  }
  const games = await readdir(join(dist, 'play'));
  assert.equal(games.length, 19);
  const valid = [
    '/',
    '/try',
    '/about',
    '/terms',
    '/refunds',
    '/delivery',
    '/privacy',
    '/contact',
    '/signin?new=1',
    '/forgot',
    '/reset?token=sample',
    '/verify?token=sample',
    '/household',
    '/parent',
    '/kid',
    '/kid/session/ses_123',
    ...games.flatMap((id) => ['/try/' + id, '/play/' + id]),
  ];
  const missing = [
    '/missing',
    '/try/missing',
    '/try/paint/bad',
    '/play/missing',
    '/kid/oops',
    '/bad.html',
  ];
  for (const path of valid) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.match(await res.text(), /id="root"/, path);
  }
  for (const path of missing) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
    const body = await res.text();
    assert.match(body, /Page not found/);
    assert.match(body, /href="\/try"/);
    assert.match(body, /href="\/contact"/);
  }
  console.log(
    'HTTP checks passed for ' +
      valid.length +
      ' valid links and ' +
      missing.length +
      ' missing pages',
  );
} finally {
  if (server.pid && server.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  await rm(dir, { recursive: true, force: true });
}
