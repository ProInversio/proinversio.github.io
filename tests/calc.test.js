import test from 'node:test'; import assert from 'node:assert/strict';
import { db, cache, combine } from '../store.js'; import { summary, history, reset, atMarket } from '../calc.js';
test('les comissions del compte van a part del guany', () => {
  combine({ app: 'proinvest', ports: [{ id: 'p', name: 'P' }], funds: { A: { name: 'A', ccy: 'EUR' } }, txs: [{ id: 'o', p: 'p', f: 'A', d: '2026-01-05', t: 'buy', n: 10, px: 8, open: 'saldo' }], costs: [{ id: 'c1', p: 'p', d: '2026-01-10', eur: 2, name: 'x' }, { id: 'c0', p: 'p', d: '2025-12-01', eur: 9, name: 'abans' }] });
  cache.A = { p: [['2026-01-05', 10], ['2026-01-12', 11]] }; reset();
  const S = summary(db.txs, '2026-01-14'), M = summary(atMarket(db.txs), '2026-01-14'); assert.equal(S.fees, 2); assert.equal(S.gain, 30); assert.equal(M.gain, 10); assert.equal(M.invested, 100);
  const h = history(db.txs, '2026-01-14'); assert.equal(h.at(-1).gain, 30); assert.equal(h.find(p => p.d === '2026-01-09').gain, 20); assert.equal(h.find(p => p.d === '2026-01-12').flow, 0);
});
test('una compra al preu de l\'últim valor no suma guany de l\'últim dia', () => {
  const t = (id, d, n, px, x) => ({ id, p: 'q', f: 'B', d, t: 'buy', n, px, ...x }), day = l => { reset(); return summary(l, '2026-02-10').day; };
  db.ports.push({ id: 'q', name: 'Q' }); db.funds.B = { name: 'B', ccy: 'EUR' }; cache.B = { p: [['2026-02-02', 9], ['2026-02-05', 10], ['2026-02-06', 11]] };
  const old = t('a', '2026-02-02', 100, 9);
  assert.equal(day([old]), 100); assert.equal(day([old, t('b', '2026-02-06', 100, 11)]), 100);
  assert.equal(day([old, t('b', '2026-02-06', 100, 10.5)]), 150); // comprat a mig dia
  assert.equal(day([old, t('b', '2026-02-09', 100, 12)]), 100); // més nou que l'últim valor
  assert.equal(day([t('o', '2026-02-06', 100, 11, { open: true })]), 100);
});
