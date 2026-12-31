import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paidDeal } from '../core.js';

test('compra en dòlars: el cost torna a donar els euros exactes', () => {
  const o = paidDeal({ n: 0.005, gross: 500, eur: 450, fee: 10 });
  assert.equal(o.fx, 0.9); assert.equal(o.fee, 9); assert.equal(o.paid, 98000);
  assert.ok(Math.abs(0.005 * o.px + o.fee - 450) < 1e-9);
});
test('venda en dòlars: la comissió es descompta del que es rep', () => {
  const o = paidDeal({ sell: true, n: 0.005, gross: 490, eur: 441, fee: 10 });
  assert.equal(o.paid, 100000); assert.ok(Math.abs(0.005 * o.px - o.fee - 441) < 1e-9);
});
test('sense dades o amb una comissió més gran que el total no surt res', () => {
  assert.equal(paidDeal({ n: 1, gross: 10, eur: 9, fee: 11 }), null);
  assert.equal(paidDeal({ n: NaN, gross: 10, eur: 9 }), null);
});
