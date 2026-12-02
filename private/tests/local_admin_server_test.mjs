import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const origin = 'http://127.0.0.1:18743';
async function health() {
  const response = await fetch(origin + '/__batting_shop_health', {signal:AbortSignal.timeout(2000)});
  assert.equal(response.status, 200);
  const state = await response.json();
  assert.equal(state.service, 'batting-shop-admin-v1');
  return state;
}
const before = await health();
const page = await fetch(origin);
assert.equal(page.status, 200);
assert.equal(page.headers.get('cache-control'), 'no-store');
const html = await page.text();
assert.match(html, /id="adminEmail"/);
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
assert.ok(assets.length >= 4);
for (const asset of new Set(assets)) {
  const response = await fetch(origin + asset);
  assert.equal(response.status, 200, asset);
  assert.ok((await response.arrayBuffer()).byteLength > 0, asset);
}
for (const path of ['/.env.local','/private/scripts/start-local-admin.ps1','/_worker.js','/_headers','/%2e%2e%5c.env.local','/assets/','/missing']) {
  assert.equal((await fetch(origin + path)).status, 404, path);
}
assert.equal((await fetch(origin, {method:'POST'})).status, 405);
assert.equal((await fetch(origin, {method:'HEAD'})).status, 200);
// The user requested automatic recovery: terminate only the identified local worker.
process.kill(before.pid);
let after;
for (let attempt = 0; attempt < 40; attempt++) {
  await delay(250);
  try { after = await health(); if (after.pid !== before.pid) break; } catch {}
}
assert.ok(after && after.pid !== before.pid, 'El supervisor debe reiniciar el servidor');
assert.equal((await fetch(origin)).status, 200);
console.log(`OK: login, ${new Set(assets).size} recursos, rutas privadas, metodos HTTP y recuperacion automatica (${before.pid} -> ${after.pid}).`);
