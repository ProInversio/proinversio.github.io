import test from 'node:test'; import assert from 'node:assert/strict';
import { db, cache, combine } from '../store.js'; import { dayFall, fallLimits, reset } from '../calc.js'; import { alerts } from '../tools.js'; import { newAlerts } from '../notify.js';
const box = {}; globalThis.caches = { open: async () => ({ match: async k => box[k] && { json: async () => box[k] }, put: async (k, r) => { box[k] = await r.json(); } }) };
combine({ app: 'proinvest', ports: [{ id: 'p', name: 'P' }], funds: { A: { name: 'A', ccy: 'EUR' }, B: { name: 'B', ccy: 'EUR' } }, txs: ['A', 'B'].map(f => ({ id: f, p: 'p', f, d: '2026-03-02', t: 'buy', n: 10, px: 100 })) });
const put = (a, b) => { cache.A = { p: a }; cache.B = { p: b }; reset(); };
test('la caiguda de tota la cartera compara un dia amb l\'anterior', () => {
  put([['2026-03-02', 100], ['2026-03-03', 96], ['2026-03-04', 97]], [['2026-03-02', 100], ['2026-03-03', 99], ['2026-03-04', 99]]);
  const x = dayFall(db.txs, '2026-03-05', 2, '2026-03-02'); assert.equal(x.d, '2026-03-03'); assert.ok(Math.abs(x.v + .025) < 1e-9); assert.equal(Math.round(x.gain), -50);
  assert.equal(dayFall(db.txs, '2026-03-05', 3, '2026-03-02'), null); assert.equal(dayFall(db.txs, '2026-03-05', 2, '2026-03-03'), null);
});
test('posar o treure diners no és una caiguda', () => {
  put([['2026-03-02', 100], ['2026-03-03', 100]], [['2026-03-02', 100], ['2026-03-03', 100]]);
  assert.equal(dayFall([...db.txs, { id: 's', p: 'p', f: 'A', d: '2026-03-03', t: 'sell', n: 5, px: 100 }], '2026-03-05', 1, '2026-03-02'), null);
});
test('cada fons fa servir el percentatge triat i mira dia a dia', () => {
  const c = { A: { p: [['2026-03-02', 100], ['2026-03-03', 98], ['2026-03-04', 96.5]] } }, go = fall => alerts({ A: {} }, c, { A: '2026-03-02' }, { max: false, fall }).out;
  assert.equal(go(3).length, 0); assert.equal(go(2)[0].d, '2026-03-03'); assert.equal(go(0).length, 0); assert.equal(go(1).length, 1);
});
test('avisa un sol cop, i no de caigudes d\'abans d\'activar-ho', async () => {
  assert.deepEqual(fallLimits(), { p: 0, f: 3 }); db.ui.fall = { p: 2, f: 0 };
  put([['2026-03-02', 100], ['2026-03-03', 90]], [['2026-03-02', 100], ['2026-03-03', 100]]); assert.equal((await newAlerts('2026-03-04')).length, 0);
  // El dia 5 primer només publica un fons: encara no arriba al 2 %. Quan ho fa l'altre, sí.
  cache.A.p.push(['2026-03-05', 88]); reset(); assert.equal((await newAlerts('2026-03-05')).length, 0);
  cache.B.p.push(['2026-03-05', 97]); reset(); const l = await newAlerts('2026-03-06'); assert.equal(l.length, 1); assert.match(l[0], /inversions van caure un 2,63/); assert.equal((await newAlerts('2026-03-06')).length, 0);
});
