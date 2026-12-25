import test from 'node:test'; import assert from 'node:assert/strict';
import { replay, series, xirr, parseNum, parsePrice, parseImport, mergePrices, at, freshen } from '../core.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
const b = (d, n, px, o = {}) => ({ id: d + n, f: 'A', d, t: 'buy', n, px, ...o });
test('nombres', () => { for (const [s, v] of [['1.234,56', 1234.56], ['1,234.56', 1234.56], ['13.111', 13.111], ['13,111', 13.111], ['€80.90', 80.9]]) near(parseNum(s), v); near(parseNum('1,234', true), 1234); assert.ok(isNaN(parseNum(''))); });
test('venda FIFO', () => { const s = replay([b('2025-01-01', 10, 10), b('2025-02-01', 10, 20), b('2025-03-01', 15, 30, { t: 'sell' })]); near(s.pos.A.n, 5); near(s.pos.A.cost, 100); near(s.realized, 450 - 200); });
test('comissions i divisa', () => { const s = replay([b('2025-01-01', 10, 10, { fx: .9, fee: 2 })]); near(s.pos.A.cost, 92); });
test('traspàs conserva cost i no realitza guany', () => { const s = replay([b('2025-01-01', 10, 10), b('2025-06-01', 10, 20, { t: 'transfer', to: { f: 'B', n: 4, px: 50 } })]); near(s.pos.B.cost, 100); near(s.pos.B.n, 4); near(s.realized, 0); assert.equal(s.pos.B.lots[0].d, '2025-01-01'); near(s.invested, 100); });
test('vendre més del que hi ha s\'avisa', () => assert.equal(replay([b('2025-01-01', 1, 10), b('2025-01-02', 3, 10, { t: 'sell' })]).short.length, 1));
test('sèrie', () => { const s = series([b('2025-01-01', 10, 10)], (f, d) => d < '2025-01-03' ? 10 : 12, '2025-01-06'); near(s.at(-1).gain, 20); near(s[0].gain, 0); });
test('TIR', () => { near(xirr([['2025-01-01', -100], ['2026-01-01', 110]]), .1, 1e-4); assert.equal(xirr([['2025-01-01', -100]]), null); });
test('preus', () => { const p = mergePrices([['2025-02-01', 5]], [], [b('2025-01-01', 1, 4), b('2025-02-03', 1, 9)], 'A'); assert.deepEqual(p, [['2025-01-01', 4], ['2025-02-01', 5]]); assert.equal(at(p, '2024-01-01'), null); });
test('importa Investing enganxat (mm/dd)', () => { const r = parseImport('Name\tSymbol\tOpen Date\tType\tAmount\tOpen Price\tCurrent Price\niShares Emerging\t0P0001XF3Z\t11/17/2026\tBUY\t4.5\t14.111\t14.2\n\tiShares X\t0P0001XF41\t08/07/2026\tSELL\t1,002.5\t11.5\t12.4').rows; assert.deepEqual([r[0].d, r[0].n, r[0].px], ['2026-11-17', 4.5, 14.111]); assert.equal(r[1].t, 'sell'); assert.equal(r[1].d, '2026-08-07'); });
test('importa CSV', () => { const r = parseImport('"Name","Symbol","Open Date","Type","Amount","Open Price"\n"F, x","0P0001XF3Z","11/17/2026","BUY","1,004.5","14.111"').rows; near(r[0].n, 1004.5); assert.equal(r[0].name, 'F, x'); });
import { versus, rebalance, due, guessRegion, mergeStates } from '../core.js';
test('comparació amb índex', () => { const v = versus([['2025-01-02', -100], ['2025-02-01', -100]], [['2025-01-01', 10], ['2025-02-01', 20]], ['2025-01-05', '2025-03-01']); near(v.get('2025-01-05'), 0); near(v.get('2025-03-01'), 100); });
test('rebalanceig', () => { const r = rebalance({ A: 80, B: 20 }, { A: 50, B: 50 }); near(r.find(x => x.f === 'B').diff, 30); const e = rebalance({ A: 80, B: 20 }, { A: 50, B: 50 }, 40); near(e.find(x => x.f === 'B').diff, 40); near(e.find(x => x.f === 'A').diff, 0); });
test('aportacions vençudes', () => { assert.deepEqual(due({ from: '2025-11-05', day: 1 }, '2026-01-15'), ['2025-12-01', '2026-01-01']); assert.deepEqual(due({ from: '2025-11-05', day: 1, last: '2026-01-01' }, '2026-01-15'), []); });
test('regions', () => { for (const [n, r] of [['Vanguard U.S. 500', 'Estats Units'], ['iShares Emerging Markets', 'Emergents'], ['Fidelity MSCI Pacific ex-Japan', 'Pacífic'], ['Fidelity MSCI Japan', 'Japó'], ['iShares Developed World', 'Global'], ['Fidelity MSCI Europe', 'Europa']]) assert.equal(guessRegion(n), r); });
test('fusió amb esborrats', () => { const m = mergeStates({ rec: { a: 1 }, st: { a: 1, b: 9 } }, { rec: { a: 2, b: 2, c: 3 }, st: { a: 5, b: 3, c: 1 } }); assert.deepEqual(m.rec, { a: 2, c: 3 }); });
test('venda queda per a la renda', () => near(replay([b('2025-01-01', 10, 10), b('2025-03-01', 4, 15, { t: 'sell' })]).sales[0].gain, 20));
test('un valor impossible desapareix quan la font el corregeix', () => {
  const old = [['2026-12-01', 5], ['2026-12-21', 12], ['2026-12-22', 12.1], ['2026-12-24', 1250]];
  assert.deepEqual(freshen(old, [['2026-12-21', 12], ['2026-12-23', 12.2]], '2026-12-14'), [['2026-12-01', 5], ['2026-12-21', 12], ['2026-12-22', 12.1], ['2026-12-23', 12.2]]);
  assert.deepEqual(freshen(old.slice(0, 3), [['2026-12-22', 6]], '2026-12-14').at(-1), ['2026-12-22', 6]); // un canvi de debò de la font s'accepta
  assert.deepEqual(freshen(old, [['2026-12-23', null]], '2026-12-14'), old);
});
test('un preu amb punt es llegeix segons el valor conegut', () => {
  assert.equal(parsePrice('95.000', 88000), 95000); assert.equal(parsePrice('13.111', 12.9), 13.111); assert.equal(parsePrice('1.234,5', 1200), 1234.5); assert.equal(parsePrice('100000', 88000), 100000); assert.equal(parsePrice('13.111'), 13.111); assert.ok(isNaN(parsePrice('', 5)));
});
