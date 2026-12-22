import test from 'node:test'; import assert from 'node:assert/strict';
import { db, cache, combine } from '../store.js'; import { summary, history, reset, atMarket } from '../calc.js';
test('les comissions del compte es resten del guany', () => {
  combine({ app: 'proinvest', ports: [{ id: 'p', name: 'P' }], funds: { A: { name: 'A', ccy: 'EUR' } }, txs: [{ id: 'o', p: 'p', f: 'A', d: '2026-01-05', t: 'buy', n: 10, px: 8, open: 'saldo' }], costs: [{ id: 'c1', p: 'p', d: '2026-01-10', eur: 2, name: 'x' }, { id: 'c0', p: 'p', d: '2025-12-01', eur: 9, name: 'abans' }] });
  cache.A = { p: [['2026-01-05', 10], ['2026-01-12', 11]] }; reset();
  const S = summary(db.txs, '2026-01-14'), M = summary(atMarket(db.txs), '2026-01-14'); assert.equal(S.fees, 2); assert.equal(S.gain, 28); assert.equal(M.gain, 8); assert.equal(M.invested, 102);
  const h = history(db.txs, '2026-01-14'); assert.equal(h.at(-1).gain, 28); assert.equal(h.find(p => p.d === '2026-01-09').gain, 20); assert.equal(h.find(p => p.d === '2026-01-12').flow, 2);
});
