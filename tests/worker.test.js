import test from 'node:test'; import assert from 'node:assert/strict';
import worker, { push, daily, handle, sameFund, parseTer, parseTop, parsePlan, addLatest } from '../worker/worker.js';
const kv = () => { const m = new Map(); return { m, async get(k, t) { const v = m.get(k)?.v ?? null; return t === 'json' && v ? JSON.parse(v) : v; }, async put(k, v, o) { m.set(k, { v, metadata: o?.metadata }); }, async delete(k) { m.delete(k); }, async list({ prefix }) { return { list_complete: true, keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.metadata })) }; } }; };
const E = 'https://fcm.googleapis.com/fcm/send/abc';
test('avís: alta, enviament signat a l\'hora de Madrid, baixa quan caduca', async t => {
  const env = { SUBS: kv() }, sent = []; let status = 201;
  t.mock.method(globalThis, 'fetch', async (u, o) => { sent.push([u, o]); return new Response(null, { status }); });
  assert.equal((await push('/subscribe', { endpoint: E, hour: 20 }, env))[0], 200);
  const { key } = (await push('/key', null, env))[1];
  assert.equal(await daily(env, new Date('2026-12-21T19:00Z')), 1); assert.equal(await daily(env, new Date('2026-12-21T20:00Z')), 0); assert.equal(await daily(env, new Date('2026-12-20T19:00Z')), 0); assert.equal(await daily(env, new Date('2026-07-20T18:00Z')), 1);
  const [, tok, k] = sent[0][1].headers.Authorization.match(/^vapid t=(.+), k=(.+)$/); assert.equal(k, key);
  const [h, p, s] = tok.split('.'), pub = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), Buffer.from(h + '.' + p)));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://fcm.googleapis.com');
  status = 410; await daily(env, new Date('2026-12-21T19:00Z')); assert.equal(await daily(env, new Date('2026-12-21T19:00Z')), 0);
});
test('rebutja adreces i orígens estranys', async () => {
  const env = { SUBS: kv() };
  assert.equal((await push('/subscribe', { endpoint: 'https://evil.example/x', hour: 20 }, env))[0], 400);
  assert.equal((await push('/test', { endpoint: E }, env))[0], 404);
  assert.equal((await worker.fetch(new Request('https://w/prices?symbol=A', { headers: { Origin: 'https://evil.example' } }), env)).status, 403);
  assert.equal((await handle(new URL('https://w/prices?symbol=../x')))[0], 400);
});
test('no confon un fons amb un altre', () => {
  const s = (c, k) => ({ currency: c, prices: [['2026-01-01', 10 * k], ['2026-01-02', 11 * k], ['2026-01-05', 12 * k]] });
  assert.equal(sameFund(s('EUR', 1), s('EUR', 1)), true); assert.equal(sameFund(s('EUR', 1), s('EUR', 1.1)), false); assert.equal(sameFund(s('EUR', 1), s('GBP', 1)), false);
});
test('avís setmanal i mensual', async t => {
  const env = { SUBS: kv() }; t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 201 }));
  await push('/subscribe', { endpoint: E, hour: 9, freq: 'wm' }, env); assert.equal((await push('/subscribe', { endpoint: E, hour: 9, freq: 'x' }, env))[0], 400);
  assert.equal(await daily(env, new Date('2026-12-21T08:00Z')), 1); assert.equal(await daily(env, new Date('2026-12-22T08:00Z')), 0); assert.equal(await daily(env, new Date('2026-08-01T07:00Z')), 1);
});
test('fitxa: comissió i empreses', () => {
  assert.equal(parseTer('<th>Ongoing charge</th><td>0.16%</td>'), .16);
  assert.deepEqual(parseTop('<th>Company</th></thead><tr><td class="mod-ui-table__cell--text"><a href="x">A &amp; B</a><br/><span>A</span></td><td><span>+1%</span></td><td>8.16%</td><td></td></tr><tr><td class="mod-ui-table__cell--text">C<br/></td><td>--</td><td>2.00%</td></tr></table>'), [['A & B', 8.16], ['C', 2]]);
});

test('cerca de criptomonedes, en euros', async t => {
  const now = Math.floor(Date.now() / 1000), json = o => new Response(JSON.stringify(o));
  t.mock.method(globalThis, 'fetch', async u => String(u).includes('finance/search') ? json({ quotes: [{ symbol: 'BTC-USD', quoteType: 'CRYPTOCURRENCY' }, { symbol: 'BTC-EUR', quoteType: 'CRYPTOCURRENCY' }] })
    : String(u).includes('/chart/BTC-EUR') ? json({ chart: { result: [{ meta: { currency: 'EUR', shortName: 'Bitcoin EUR' }, timestamp: [now], indicators: { quote: [{ close: [50000] }] } }] } }) : json({}));
  assert.deepEqual((await handle(new URL('https://w/search?q=bitcoin')))[1].results, [{ symbol: 'BTC-EUR', isin: '', name: 'Bitcoin', currency: 'EUR' }]);
});

test('valor més nou d\'un pla de pensions', () => {
  const p = parsePlan('<p><span class="floatleft">Valor liquidativo: </span><span class="floatright">1.012,345600 EUR</span></p><p><span class="floatleft">Fecha: </span><span class="floatright">17/12/2026</span></p>');
  assert.deepEqual(p, ['2026-12-17', 1012.3456]); assert.equal(parsePlan('<html>'), null);
  const r = { prices: [['2026-12-16', 1000]], source: 'Y' }, n = (x, d = '2026-12-22') => addLatest(r, x, d).prices.length;
  assert.equal(n(p), 2); assert.equal(n(p, '2026-12-16'), 1); assert.equal(n(['2026-12-16', 1001]), 1); assert.equal(n(['2026-12-17', 100]), 1); assert.equal(n(null), 1);
});
test('Solell només pot fer servir la sincronització', async () => {
  const env = { SUBS: kv() }, id = 'a'.repeat(43), O = 'https://solell-app.github.io', ask = (path, body, o = O) => worker.fetch(new Request('https://w' + path, { headers: { Origin: o, 'Content-Type': 'application/json' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }), env);
  const r = await ask('/sync-put', { id, data: 'ab.cd' }); assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), O); assert.equal((await (await ask('/sync-get', { id })).json()).data, 'ab.cd');
  for (const p of ['/prices?symbol=A', '/search?q=a', '/fx?ccy=USD', '/key']) assert.equal((await ask(p)).status, 403);
  for (const p of ['/subscribe', '/test']) assert.equal((await ask(p, {})).status, 403); assert.equal((await ask('/sync-get', { id }, O + '.evil.example')).status, 403);
});
test('Canals, sense Origin, només pot fer servir la sincronització', async () => {
  const env = { SUBS: kv() }, id = 'b'.repeat(43), ask = (path, body, h = { 'X-Canals': '1' }) => worker.fetch(new Request('https://w' + path, { headers: h, ...(body && { method: 'POST', body: JSON.stringify(body) }) }), env);
  const r = await ask('/sync-put', { id, data: 'ab.cd' }); assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), null); assert.equal((await (await ask('/sync-get', { id })).json()).data, 'ab.cd');
  for (const p of ['/prices?symbol=A', '/search?q=a', '/fx?ccy=USD', '/key']) assert.equal((await ask(p)).status, 403);
  for (const p of ['/subscribe', '/test']) assert.equal((await ask(p, {})).status, 403);
  for (const h of [{}, { 'X-Canals': '0' }, { 'X-Canals': '1', Origin: 'https://evil.example' }]) assert.equal((await ask('/sync-get', { id }, h)).status, 403);
});
