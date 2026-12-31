import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { db, cache } = await import('../store.js'), { summary, history, dealGain, reset } = await import('../calc.js');

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} no és ${b}`);
Object.assign(db, { ports: [{ id: 'b', name: 'B', ccy: 'USD' }], funds: { x: { name: 'X', symbol: 'BTC-EUR', ccy: 'EUR' } }, costs: [], divs: [], txs: [
  { id: '1', p: 'b', f: 'x', d: '2026-03-02', t: 'buy', n: 1, px: 90, paid: { ccy: 'USD', tot: 102 } },
  { id: '2', p: 'b', f: 'x', d: '2026-03-03', t: 'buy', n: 1, px: 80 }] });
cache.x = { p: [['2026-03-02', 90], ['2026-03-03', 80], ['2026-03-04', 100]] };
cache['FX:USD'] = { p: [['2026-03-02', .9], ['2026-03-03', .8], ['2026-03-04', .5]] };

test('en dòlars, cada compra compta amb el canvi del seu dia i el valor amb el d\'avui', () => {
  reset(); const S = summary(db.txs, '2026-03-04', 'USD');
  near(S.cost, 202); near(S.value, 400); near(S.gain, 198); near(S.day, 200);
});
test('l\'evolució acaba amb el mateix valor i guany', () => {
  const h = history(db.txs, '2026-03-04', 'USD').at(-1); near(h.value, 400); near(h.gain, 198);
});
test('els guanys dels moviments sumen el de la cartera i en euros no canvia res', () => {
  reset(); near(dealGain(db.txs[0], '2026-03-04', 'USD').gain + dealGain(db.txs[1], '2026-03-04', 'USD').gain, 198);
  near(dealGain(db.txs[0], '2026-03-04').gain, 10); const S = summary(db.txs, '2026-03-04'); near(S.cost, 170); near(S.value, 200); near(S.day, 40);
});
