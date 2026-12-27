import test from 'node:test'; import assert from 'node:assert/strict';
import { reviewLoan, loanAt, loanPlan, payments, switchLoan, goodAt } from '../tools.js';
const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const L = { id: 'l', name: 'Prova', rate: 3, pay: 500, day: 5, bal: [['2025-01-05', 60000]], var: { plus: 1, months: 12, ref: 1, next: '2026-02-10' } }, EU = [['2026-01', 2.5], ['2027-01', 1]];
test('una hipoteca variable es revisa amb l\'euríbor del mes que toca i acaba el mateix dia', () => {
  const end = loanPlan(L, '2026-02-10').end, r = reviewLoan(L, EU, '2026-03-01');
  assert.equal(r.rate, 3.5); assert.equal(r.var.next, '2027-02-10'); assert.equal(loanPlan(r, '2026-02-10').end, end); assert.ok(r.pay > 500);
  near(loanAt(r, '2026-02-10'), loanAt(L, '2026-02-10')); // el que ja havia passat no canvia
  assert.equal(reviewLoan(L, EU, '2026-02-09'), L); assert.equal(reviewLoan(L, [], '2026-03-01'), L);
  assert.equal(reviewLoan(L, EU, '2027-03-01').rate, 2);
});
test('el calendari de pagaments porta quotes, despeses amb data i aportacions', () => {
  const db = { loans: [L], bills: [{ name: 'IBI', eur: 300, every: 6, on: '2025-08-31' }, { name: 'Sense data', eur: 1, every: 1 }], rules: [{ f: 'x', eur: 50, day: 31, from: '2026-01-01' }], accounts: [{ name: 'Dipòsit', end: '2026-02-20', bal: [] }] }, p = payments(db, '2026-02-01', '2026-03-05');
  assert.deepEqual(p.map(x => x.d + x.k), ['2026-02-05loan', '2026-02-10review', '2026-02-20end', '2026-02-28bill', '2026-02-28rule', '2026-03-05loan']);
});
test('canviar de préstec: estalvi, despeses i mesos per recuperar-les', () => {
  const l = { ...L, var: undefined }, n = loanPlan(l, '2026-01-10').n, c = switchLoan(l, '2026-01-10', 2, n, 1000); near(c.save, c.now - c.next - 1000); assert.ok(c.save > 0 && c.back > 0 && c.back < n && c.months <= 0);
  assert.equal(switchLoan(l, '2026-01-10', 3.5, n, 0).back, null); assert.equal(switchLoan(l, '2026-01-10', 2, n, 0).back, 0);
});
test('un bé perd el seu tant per cent cada any', () => { near(goodAt({ eur: 1000, d: '2025-01-01', down: 10 }, '2027-01-01'), 810); assert.equal(goodAt({ eur: 1000, d: '2025-01-01' }, '2024-01-01'), 0); });
