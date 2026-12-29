import test from 'node:test'; import assert from 'node:assert/strict';
import { replay } from '../core.js'; import { readXlsx, parseStatement, matchFund, plan, navBefore, settled } from '../statement.js'; import { makeXlsx } from '../files.js';
const funds = { us5: { name: 'Vanguard U.S. 500' }, us: { name: 'iShares US Index' }, jp: { name: 'Fidelity MSCI Japan' }, pac: { name: 'Fidelity MSCI Pacific ex-Japan' }, eu: { name: 'Fidelity MSCI Europe' }, em: { name: 'iShares Emerging Markets Index' }, dw: { name: 'iShares Developed World' }, x: { name: 'Un altre', alias: ['NOM RAR'] } };
const rows = [['TITULAR'], [], ['Fecha Operación', 'Fecha Valor', 'Movimiento', '', 'Importe', 'Saldo'], ['02/03/2026', '02/03/2026', 'Enviada desde Revolut', '', 200, 200], ['03/03/2026', '04/03/2026', 'FIDELITY MSCI JAPAN INDEX P AC', '', -100, 100], ['20/03/2026', '20/03/2026', 'IVA COM. GESTION 1T 2026', '', -.21, 99], ['20/03/2026', '20/03/2026', 'COM. GESTION 1T 2026', '', -1, 98], ['06/04/2026', '06/04/2026', 'EFECTIVO-EUR @ 0', '', -2, 96], ['07/04/2026', '08/04/2026', 'FIDELITY MSCI JAPAN INDEX P AC', '', -50, 46]];
const P = [['2026-02-27', 9], ['2026-03-02', 10], ['2026-03-03', 11], ['2026-04-03', 12.5]], base = { p: 'p', map: { 'FIDELITY MSCI JAPAN INDEX P AC': 'jp' }, costs: [], nav: () => P, fx: () => 1 };
test('reconeix els fons pel nom escurçat de l\'extracte', () => {
  for (const [n, f] of [['VANGUARD US 500 STOCK INDEX I', 'us5'], ['VANGUARD US 500 IND I ACC EURH', 'us5'], ['ISHARES US INDEX FUND IE S EUR', 'us'], ['FIDELITY MSCI PACFC EXJAPAN IDX', 'pac'], ['MSCI JAPAN INDEX P ACC EUR @ 1', 'jp'], ['FIDELITY MSCI EUROPE INDEX P A', 'eu'], ['ISHARES EMERGING MRK IND S EUR', 'em'], ['ISHARES DEVELOPED WORLD SD IND', 'dw'], ['NOM RAR', 'x'], ['Enviada desde Revolut', null], ['FIDELITY MSCI WORLD INDEX P', null], ['SUPERMERCAT', null]]) assert.equal(matchFund(n, funds), f, n);
});
test('llegeix un Excel, agrupa les comissions i ignora les transferències', async () => {
  const x = makeXlsx([{ name: 'M', rows }]), s = parseStatement(await readXlsx(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength)));
  assert.equal(s.first, '2026-03-02'); assert.deepEqual(s.costs.map(c => [c.id, c.eur]), [['mi-g1T-2026', 1.21], ['mi-c-2026-04-06', 2]]); assert.equal(s.ops.length, 3);
  assert.throws(() => parseStatement([['a', 'b']]));
});
test('aplica el valor del dia hàbil anterior i espera si no ha sortit', () => {
  assert.equal(navBefore(P, '2026-03-03')[1], 10); assert.equal(navBefore(P, '2026-03-02')[1], 9); assert.equal(navBefore(P, '2026-04-07'), undefined);
  const r = plan(parseStatement(rows), { ...base, txs: [] }); assert.deepEqual(r.add, [{ id: 'mi-2026-03-02-jp', p: 'p', f: 'jp', d: '2026-03-02', t: 'buy', n: 10, px: 10 }]); assert.equal(r.wait, 1); assert.equal(r.costs.length, 2);
});
test('sense canvi de divisa espera, i la comissió d\'una altra cartera no hi topa', () => {
  const st = parseStatement(rows), other = st.costs.map(c => ({ ...c, p: 'q' })), r = plan(st, { ...base, txs: [], costs: other, fx: () => null }); assert.equal(r.add.length, 0); assert.equal(r.wait, 2);
  assert.deepEqual(r.costs.map(c => c.id), ['mi-g1T-2026-p', 'mi-c-2026-04-06-p']); assert.equal(plan(st, { ...base, txs: [], costs: [...other, ...r.costs] }).costs.length, 0);
});
test('no repeteix el que ja hi ha i corregeix la compra periòdica', () => {
  const st = parseStatement(rows), one = plan(st, { ...base, txs: [] }).add, two = plan(st, { ...base, txs: one, costs: st.costs.map(c => ({ ...c, p: 'p' })) }); assert.equal(two.add.length, 0); assert.equal(two.same, 1); assert.equal(two.costs.length, 0);
  const a = plan(st, { ...base, txs: [{ id: 'a-1', p: 'p', f: 'jp', d: '2026-03-03', t: 'buy', n: 9.0909, px: 11, auto: true }] }); assert.equal(a.swap[0].id, 'a-1'); assert.equal(a.swap[0].n, 10); assert.equal(a.add.length, 0);
});
test('resta les compres de la posició inicial aproximada', () => {
  const o = { id: 'o', p: 'p', f: 'jp', d: '2026-05-01', t: 'buy', n: 30, px: 8, open: true }, r = plan(parseStatement(rows), { ...base, txs: [o] });
  assert.deepEqual(r.open, [{ ...o, d: '2026-03-01', open: 'saldo', n: 20, px: 7 }]);
  assert.equal(plan(parseStatement(rows), { ...base, txs: [{ ...o, open: 'saldo' }] }).old, 2); assert.deepEqual(plan(parseStatement(rows), { ...base, txs: [{ ...o, n: 10, px: 10 }] }).drop, ['o']);
});
test('una compra en curs marxa quan arriba la de debò, i només aquella', () => {
  const o = (id, f, d, amt) => ({ id, p: 'p', f, d, amt }), t = (f, d, eur, x) => ({ p: 'p', f, d, t: 'buy', n: eur / 10, px: 10, ...x }), run = (l, txs, ccy) => [...settled(l, txs, x => x.amt, ccy)].join();
  const l = [o('a', 'A', '2026-12-21', 30.27), o('b', 'B', '2026-12-21', 14.77)];
  assert.equal(run(l, [t('A', '2026-12-18', 30.27)]), 'a'); // dilluns, amb el valor de divendres
  assert.equal(run(l, [t('A', '2026-12-17', 30.27)]), ''); // d'abans de demanar-la
  assert.equal(run(l, [t('A', '2026-12-22', 32)]), ''); assert.equal(run(l, [t('B', '2026-12-22', 30.27)]), '');
  assert.equal(run(l, [t('A', '2026-12-22', 30.27, { p: 'q' })]), ''); assert.equal(run(l, [t('A', '2027-02-01', 30.27)]), '');
  assert.equal(run([o('a', 'A', '2026-12-21', 50), o('c', 'A', '2026-12-22', 50)], [t('A', '2026-12-22', 50)]), 'a'); // una compra només en treu una
  assert.equal(run(l, [t('A', '2026-12-22', 31.2)], () => 'USD'), 'a');
});
test('un moviment apuntat a mà es queda amb l\'import de l\'extracte', () => {
  const st = parseStatement(rows), one = plan(st, { ...base, txs: [] }).add, near = one.map(t => ({ ...t, id: 'x' + t.id, px: t.px * 1.004 })), r = plan(st, { ...base, txs: near });
  assert.equal(r.add.length, 0); assert.equal(r.fix.length, one.length); r.fix.forEach((t, i) => { assert.equal(t.id, near[i].id); assert.equal(t.n, near[i].n); assert.ok(Math.abs(t.n * t.px * (t.fx || 1) - one[i].n * one[i].px * (one[i].fx || 1)) < .006); });
  const again = plan(st, { ...base, txs: r.fix }); assert.equal(again.fix.length, 0); assert.equal(again.same, one.length);
});

test('un fons traspassat de fora conserva el cost, però entra al rendiment pel que valia', () => {
  const st = replay([{ id: 'a', p: 'p', f: 'jp', d: '2026-01-02', t: 'buy', n: 10, px: 10, basis: 90 }]); assert.equal(st.pos.jp.cost, 90); assert.equal(st.pos.jp.lots[0].cost, 90); assert.equal(st.invested, 100); assert.deepEqual(st.flows, [['2026-01-02', -100]]);
});
