import test from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../tools.js'; import { replay } from '../core.js'; import { parseBroker, toTx } from '../brokers.js'; import { qr } from '../qr.js';
const near = (a, b, e = .01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
// Xifres inventades.
test('interès amb un límit de saldo', () => {
  const g = T.growth4({ rate: 4, how: 'TAE', held: false, cap: 1000, rest: 1 }); assert.equal(g[1], 1000);
  near(T.balanceAt([['2026-01-01', 500, ...g]], '2027-01-01'), 520); near(T.balanceAt([['2026-01-01', 3000, ...g]], '2027-01-01'), 3060, 1);
});
test('un dipòsit deixa de créixer quan venç i un interès futur s\'aplica el seu dia', () => {
  const a = { bal: [['2026-01-01', 1000, .03]], rate: 3, how: 'TAE', held: false, end: '2026-07-01' }, r = T.rollAccount(a, '2026-08-01');
  assert.equal(r.end, undefined); assert.equal(r.ended, '2026-07-01'); near(T.balanceAt(r.bal, '2026-12-01'), T.balanceAt(a.bal, '2026-07-01')); assert.equal(T.rollAccount(a, '2026-06-01'), a);
  const b = T.rollAccount({ bal: [['2026-01-01', 1000, .03]], rate: 3, how: 'TAE', held: false, next: { d: '2026-07-01', rate: 1 } }, '2026-08-01'); assert.equal(b.rate, 1); assert.equal(b.next, undefined); near(T.balanceAt(b.bal, '2027-07-01') / T.balanceAt(b.bal, '2026-07-01'), 1.01, .0005);
});
test('avançar diners baixa el termini o la quota', () => {
  const l = { id: 'l', name: 'L', rate: 3, day: 1, pay: T.quota(50000, 3, 240), bal: [['2026-01-01', 50000]] }, s = T.advance(l, '2026-01-01', 10000, 'soon'), m = T.advance(l, '2026-01-01', 10000, 'less');
  assert.ok(s.after.n < s.before.n); assert.equal(s.loan.pay, l.pay); assert.ok(m.loan.pay < l.pay); assert.ok(Math.abs(m.after.n - m.before.n) <= 1); assert.ok(s.after.interest < m.after.interest); near(m.loan.pay, l.pay * .8, .02); assert.equal(T.advance(l, '2026-01-01', 60000, 'soon'), null);
});
test('el guany segueix cada compra després d\'un traspàs i d\'una venda', () => {
  const st = replay([{ id: 'a', p: 'p', f: 'x', d: '2026-01-01', t: 'buy', n: 10, px: 10 }, { id: 'b', p: 'p', f: 'x', d: '2026-02-01', t: 'transfer', n: 10, px: 12, to: { f: 'y', n: 5, px: 24 } }, { id: 'c', p: 'p', f: 'y', d: '2026-03-01', t: 'sell', n: 2, px: 30 }]);
  near(st.moves.b.gain, 20); near(st.sales[0].gain, 20); assert.equal(st.sales[0].id, 'c'); assert.equal(st.sales[0].lots[0].id, 'a'); assert.equal(st.pos.y.lots[0].id, 'a'); near(st.pos.y.lots[0].n, 3); near(st.pos.y.lots[0].cost, 60);
});
test('CSV de Trading 212', () => {
  const B = parseBroker('Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total,Currency (Total),Currency conversion fee,Currency (Currency conversion fee),ID\nDeposit,2026-01-02 10:00:00,,,,,,,,500,EUR,,,A\nMarket buy,2026-01-03 10:00:00,US0000000001,ABC,Prova SA,2,110.00,USD,1.10,200.30,EUR,0.30,EUR,B\nLimit sell,2026-02-03 10:00:00,US0000000001,ABC,Prova SA,1,121.00,USD,1.10,109.80,EUR,0.20,EUR,C\n');
  assert.equal(B.src, 'Trading 212'); assert.equal(B.other, 1); assert.equal(B.ops.length, 2); near(B.ops[0].eur, 200, 1e-6); near(B.ops[1].eur, 110, 1e-6);
  const t = toTx(B.ops[0], { p: 'p', f: 'f', ccy: 'USD', rate: () => .9 }); near(t.n * t.px * t.fx, 200, 1e-4); near(t.fee, .3); assert.equal(parseBroker('hola,adeu\n1,2'), null);
});
test('CSV de Revolut', () => {
  const B = parseBroker('Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate\n2026-01-03T10:00:00.000Z,,CASH TOP-UP,,,USD 100,USD,1.1\n2026-01-03T10:00:00.000Z,ABC,BUY - MARKET,2,USD 50,USD 100,USD,1.1\n'); assert.equal(B.src, 'Revolut'); assert.equal(B.ops.length, 1); assert.deepEqual([B.ops[0].n, B.ops[0].px, B.ops[0].ccy, B.ops[0].eur], [2, 50, 'USD', null]);
  const C = parseBroker('Symbol,Type,Quantity,Price,Value,Fees,Date\nBTC,Buy,0.01,"€50,000.00",€500.00,€5.00,"Sep 5, 2026, 10:00:00 AM"\n'); assert.deepEqual([C.ops[0].symbol, C.ops[0].d, C.ops[0].eur, C.ops[0].fee], ['BTC-EUR', '2026-09-05', 500, 5]);
});
test('codi QR amb els tres quadrats de posició', () => { const m = qr('https://example.com/#sync=' + 'x'.repeat(60)), n = m.length; assert.equal(n % 4, 1); for (const [y, x] of [[0, 0], [0, n - 7], [n - 7, 0]]) { assert.ok(m[y][x] && m[y + 3][x + 3] && !m[y + 1][x + 1]); } });

test('ampliar un gràfic no surt mai de les dates que hi ha', async () => {
  globalThis.window ??= { history: {} }; const { zoom, fit } = await import('../big.js');
  assert.deepEqual(zoom(0, 100, .5, .5, 0, 100, 10), [25, 75]); assert.deepEqual(zoom(0, 100, .5, 1, 0, 100, 10), [50, 100]); assert.deepEqual(zoom(80, 100, 4, .9, 0, 100, 10), [20, 100]);
  assert.deepEqual(zoom(40, 50, .1, .5, 0, 100, 10), [40, 50]); assert.deepEqual(zoom(40, 60, 99, .2, 0, 100, 10), [0, 100]); assert.deepEqual(fit(90, 110, 0, 100, 10), [80, 100]); assert.deepEqual(fit(-20, 10, 0, 100, 10), [0, 30]);
});
