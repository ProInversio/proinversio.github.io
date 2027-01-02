import test from 'node:test'; import assert from 'node:assert/strict';
import worker, { csv } from '../worker/worker.js';
globalThis.addEventListener ??= () => {}; globalThis.window = { addEventListener() {}, history: { state: null } }; globalThis.location = { hash: '', origin: 'https://proinversio.github.io' }; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const el = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => '' : k === 'dataset' ? {} : el(), set: () => true, apply: () => el() });
globalThis.document = { querySelector: el, querySelectorAll: () => [], addEventListener() {}, createElement: el };
const { db, cache } = await import('../store.js'), { rows, feed } = await import('../full.js'), { reset } = await import('../calc.js');
const K = 'a'.repeat(22), m = new Map(), env = { SUBS: { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } } };
// Xifres inventades.
Object.assign(db, { ports: [{ id: 'p', name: 'Cartera, A' }, { id: 'q', name: 'Pla', pension: true }], prefs: [{ id: 'full', code: K }],
  funds: { a: { name: '=Fons "A"', isin: 'IE0000000001', ccy: 'EUR' }, b: { name: 'Fons B', symbol: 'BBB', ccy: 'USD' }, c: { name: 'Pla C', ccy: 'EUR', manualOnly: true } },
  txs: [{ id: '1', p: 'p', f: 'a', t: 'buy', d: '2026-01-05', n: 10, px: 10 }, { id: '2', p: 'p', f: 'a', t: 'transfer', d: '2026-03-05', n: 4, px: 12, to: { f: 'b', n: 2, px: 20, fx: 1.2 } }, { id: '3', p: 'q', f: 'c', t: 'buy', d: '2026-02-05', n: 5, px: 20, open: true }, { id: '4', p: 'p', f: 'a', t: 'sell', d: '2026-04-05', n: 1, px: 15, fee: 1 }] });
const day = new Date().toISOString().slice(0, 10), net = t => t.mock.method(globalThis, 'fetch', async (u, o) => {
  u = String(u); if (u.includes('/sync-put')) return worker.fetch(new Request(u, { ...o, signal: undefined, headers: { Origin: 'https://proinversio.github.io' } }), env);
  if (u.includes('/chart/')) { const fx = u.includes('USDEUR'); return new Response(JSON.stringify({ chart: { result: [{ meta: { currency: fx ? 'EUR' : 'USD' }, timestamp: [Math.floor(Date.now() / 1000)], indicators: { quote: [{ close: [fx ? .5 : 30] }] } }] } })); }
  return new Response('{}', { status: 500 });
});
const ask = (q, o) => worker.fetch(new Request('https://w/full?' + q, o), env);
test('les posicions i els moviments surten amb el cost arrossegat pels traspassos', () => {
  reset(); const o = rows('2026-12-01'), f = Object.fromEntries(o.funds.map(x => [x.name, x]));
  assert.equal(f['=Fons "A"'].n, 5); assert.equal(f['=Fons "A"'].cost, 50); assert.equal(f['Fons B'].cost, 40); assert.equal(f['Pla C'].pension, true);
  assert.deepEqual(o.txs.map(x => x[2]), ['Venda', 'Traspàs', 'Posició inicial', 'Compra']); assert.equal(o.txs[0][8], 14);
});
test('el full llegeix el que envia l\'app, amb el preu d\'avui, i al magatzem només hi ha dades xifrades', async t => {
  net(t); await feed(true); assert.equal(m.size, 1); assert.ok(![...m.values()][0].includes('Fons')); assert.ok(![...m.keys()][0].includes(K));
  const r = await ask('k=' + K), l = (await r.text()).split('\n'); assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), null); assert.equal(l.length, 4);
  assert.ok(l.includes(`"Cartera, A",Inversió,Fons B,BBB,2,30,USD,${day},40,30,-10,-0.25`), l.join('\n'));
  assert.ok(l.some(x => x.startsWith('"Cartera, A",Inversió,"Fons ""A""",IE0000000001,5,15,EUR,2026-04-05,50,75,25,0.5')), 'sense preu nou queda el de l\'app');
  assert.match(await (await ask(`k=${K}&t=moviments`)).text(), /^Data,Cartera[^\n]+\n2026-04-05,"Cartera, A",Venda/);
});
test('sense canvis no es torna a enviar', async t => { net(t); const n = globalThis.fetch.mock.callCount(); await feed(); assert.equal(globalThis.fetch.mock.callCount(), n); });
test('un codi dolent no obre res', async () => { for (const q of ['', 'k=x', 'k=' + 'b'.repeat(22)]) assert.equal((await ask(q)).status, 404); assert.equal((await ask('k=' + K, { method: 'POST' })).status, 403); });
test('les cel·les no es poden convertir en fórmules', () => assert.equal(csv([['=IMPORTDATA("x")', -3, 'a,b']]), '"IMPORTDATA(""x"")",-3,"a,b"'));
test('els comptes d\'estalvi surten amb els interessos fins avui, sense la casa, i es poden treure', async t => {
  net(t); db.accounts = [{ id: 'e', name: 'Estalvi', kind: 'Compte d\'estalvi', rate: 4, bal: [[new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), 1000, .04]] }, { id: 'h', name: 'Casa', kind: 'Habitatge', bal: [['2026-01-01', 1]] }];
  await feed(); const l = (await (await ask(`k=${K}&t=comptes`)).text()).split('\n');
  assert.equal(l.length, 2); const [n, r, v] = l[1].split(','); assert.equal(n, 'Estalvi'); assert.equal(r, '4'); assert.ok(Math.abs(v - 1040) < .3, v);
  db.prefs = [{ id: 'full', code: K, accounts: false }]; await feed(); assert.equal((await (await ask(`k=${K}&t=comptes`)).text()).split('\n').length, 1);
});

test('el valor de la casa surt a part, mogut amb l\'índex, i es pot treure', async t => {
  net(t); cache._ipv = { p: [['2025-12-31', 100], ['2026-03-31', 110]], at: Date.now() };
  db.accounts = [{ id: 'h', name: 'Casa', kind: 'Habitatge', bal: [['2025-11-01', 200000]] }]; db.prefs = [{ id: 'full', code: K }];
  const casa = async () => (await ask(`k=${K}&t=casa`)).text();
  await feed(); assert.equal(await casa(), '220000'); assert.equal((await (await ask(`k=${K}&t=comptes`)).text()).split('\n').length, 1);
  cache._ipv.p.push(['2026-06-30', 120]); await feed(); assert.equal(await casa(), '240000');
  db.prefs = [{ id: 'full', code: K, home: false }]; await feed(); assert.equal(await casa(), '0'); delete cache._ipv;
});

test('els préstecs surten amb el que en queda avui, també després d\'una amortització, i es poden treure', async t => {
  net(t); const { advance, loanAt } = await import('../tools.js'), now = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
  const l = { id: 'l', name: 'Préstec', rate: 3, pay: 100, day: 9, bal: [['2026-08-09', 5000]] }; db.accounts = []; db.loans = [l]; db.prefs = [{ id: 'full', code: K }];
  const get = async q => (await (await ask(`k=${K}&t=${q}`)).text()).split('\n').map(x => x.split(','));
  await feed(); let r = await get('prestecs'); assert.equal(r.length, 2); assert.equal(+r[1][1], loanAt(l, now)); assert.equal(+r[1][2], 100); assert.ok(r[1][4] > now); assert.ok(Math.abs(+r[1][5] + +r[1][6] - 100) < .001);
  const left = +r[1][1], q = await get('quadres'); assert.equal(q.at(-1)[6], '0'); assert.equal(q.at(-1)[1], r[1][7]); assert.equal(+q.filter(x => x[7] === 'Sí').at(-1)[6], left);
  db.loans = [advance(l, now, 1000, 'soon').loan]; await feed(); r = await get('prestecs'); assert.ok(Math.abs(+r[1][1] - (left - 1000)) < .01); assert.ok((await get('quadres')).some(x => x[2] === 'Amortització'));
  db.prefs = [{ id: 'full', code: K, loans: false }]; await feed(); assert.equal((await get('prestecs')).length, 1); db.loans = [];
});
