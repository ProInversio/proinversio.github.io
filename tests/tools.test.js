import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as T from '../tools.js'; import { series } from '../core.js'; import { makePdf, makeXlsx } from '../files.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
test('el rendiment no compta les aportacions com a guany', () => {
  const px = d => d < '2026-01-07' ? 10 : 11, s = series([{ id: 1, f: 'A', d: '2026-01-05', t: 'buy', n: 10, px: 10 }, { id: 2, f: 'A', d: '2026-01-08', t: 'buy', n: 90, px: 11 }], (f, d) => px(d), '2026-01-12');
  near(T.growth(s).at(-1)[1], 110);
  const v = series([{ id: 1, f: 'A', d: '2026-01-05', t: 'buy', n: 10, px: 10 }, { id: 2, f: 'A', d: '2026-01-08', t: 'sell', n: 5, px: 11 }], (f, d) => px(d), '2026-01-12'); near(T.growth(v).at(-1)[1], 110);
});
test('mesos i anys encadenen', () => { const m = T.byMonth([['2025-12-01', 100], ['2025-12-31', 110], ['2026-01-31', 121], ['2026-02-28', 108.9]]); near(m[2025].total, .1); near(m[2026].m[0], .1); near(m[2026].m[1], -.1); near(m[2026].total, -.01); });
test('pitjor caiguda i recuperació', () => { const { worst, now } = T.drawdown([['2026-01-01', 100], ['2026-01-11', 80], ['2026-01-21', 100], ['2026-01-31', 95]]); near(worst.dd, -.2); assert.equal(worst.fall, 10); assert.equal(worst.rec, 10); near(now, -.05); });
test('impost de l\'estalvi per trams', () => { near(T.savingsTax(6000), 1140); near(T.savingsTax(10000), 1140 + 840); near(T.taxOn(1000, 5500), 500 * .19 + 500 * .21); near(T.taxOn(-100, 50), 0); near(T.savingsTax(400000), 1140 + 9240 + 34500 + 27000 + 30000); });
test('projecció', () => { near(T.project(100, 0, .05, 12), 105); near(T.project(0, 10, 0, 12), 120); assert.equal(T.monthsTo(100, 10, 0, 150), 5); });
test('inflació', () => near(T.inflate([['2025-01-10', -100]], [['2025-01-01', 100], ['2026-01-01', 103]]).value, 103));
test('alertes només en creuar', () => {
  const mk = v => ({ A: { p: [['2026-01-01', 9], ['2026-01-02', v]] } });
  assert.equal(T.alerts({ A: { above: 10 } }, mk(11), { A: '2026-01-01' }).out[0].k, 'above'); assert.equal(T.alerts({ A: { above: 10 } }, mk(11), {}).out.length, 0); assert.equal(T.alerts({ A: { above: 10 } }, mk(11), { A: '2026-01-02' }).out.length, 0);
});
test('semblança', () => { const a = [], b = []; for (let i = 0; i < 380; i++) { const d = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), v = 100 + 10 * Math.sin(i / 9); a.push([d, v]); b.push([d, v * 2]); } near(T.similarity(a, b, '2026-01-10'), 1, 1e-6); });
test('captura d\'Investing amb errors d\'OCR', () => {
  const r = T.readShot(fs.readFileSync(new URL('./captura-ocr.txt', import.meta.url), 'utf8'), ['0P0001XF3Z', '0P0001CJGN', '0P0001XF41', '0P00006TV8', '0P0001COSJ', '0P0001XF42', '0P0001CLDI']);
  assert.deepEqual(r.map(x => [x.sym, x.d, x.n]), [['0P0001XF3Z', '2026-11-17', 7.5], ['0P0001CJGN', '2026-11-16', 2.125], ['0P0001XF41', '2026-11-17', 1.75], ['0P00006TV8', '2026-11-16', .42], ['0P0001COSJ', '2026-11-17', .314], ['0P0001XF42', '2026-09-21', 4.25]]); near(r[0].px, 14.111);
});
test('operació solta', () => { const r = T.readShot('Suscripción\nFecha 05/11/2026\nISIN IE00BYX5N771\nParticipaciones 12,345\nValor liquidativo 10,20 €\nImporte 125,92 €', [])[0]; assert.deepEqual([r.isin, r.d, r.n, r.px, r.t], ['IE00BYX5N771', '2026-11-05', 12.345, 10.2, 'buy']); });
test('fitxers', () => { const p = makePdf([{ h1: 'Informe' }, { p: 'Guany de 10 €' }, { table: [['a', 'b'], ['1', '2']], w: [.5, .5], head: true }]); assert.equal(String.fromCharCode(...p.slice(0, 5)), '%PDF-'); fs.writeFileSync('/tmp/prova.pdf', p); fs.writeFileSync('/tmp/prova.xlsx', makeXlsx([{ name: 'Moviments', rows: [['Data', 'Nom', 'Import'], [{ d: '2026-10-29' }, 'Fons & Cia', 12.5]] }])); });
test('un màxim no es repeteix abans de 30 dies', () => {
  const p = Array.from({ length: 300 }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), 100 + i]), d = p.at(-2)[0];
  const a = T.alerts({ A: {} }, { A: { p } }, { A: d }); assert.equal(a.out[0].k, 'max'); assert.equal(T.alerts({ A: {} }, { A: { p } }, { ...a.next, A: d }).out.length, 0);
});
test('empreses repetides se sumen', () => { const h = T.holdings([{ value: 50, top: [['Alphabet Inc.', 4], ['Alphabet Inc Class C', 2], ['Apple Inc.', 5]] }, { value: 50, top: [['Apple Inc', 5]] }]); near(h[0].w, .05); near(h[1].w, .03); assert.equal(h.length, 2); });
test('aportació extra mensual', () => { const r = T.extraMonthly([['2026-01-01', 100], ['2026-01-20', 105], ['2026-02-01', 110]], 50); near(r.put, 100); near(r.val, 105); });

test('compte a interès fix', () => {
  near(T.netRate(3, 'TAE', false), .03, 1e-9); near(T.netRate(3, 'TIN', false), (1 + .03 / 12) ** 12 - 1, 1e-9); assert.ok(T.netRate(3, 'TAE', true) < .0245 && T.netRate(3, 'TAE', true) > .0242);
  const bal = [['2025-01-01', 1000, .02], ['2026-01-01', 2000, .03]];
  near(T.balanceAt(bal, '2025-12-31'), 1000 * 1.02 ** (364 / 365), 1e-6); near(T.balanceAt(bal, '2027-01-01'), 2060, 1e-6); assert.equal(T.balanceAt(bal, '2024-12-31'), 0); assert.equal(T.balanceAt([['2025-01-01', 500]], '2026-01-01'), 500);
  near(T.interest(bal, '2027-01-01'), 80, 1e-6); assert.equal(T.interest(bal, '2024-01-01'), 0);
});

test('préstecs i casa', () => {
  const l = { rate: 3, pay: 100, day: 31, bal: [['2026-01-31', 1000]] };
  near(T.loanAt(l, '2026-02-27'), 1000, 1e-9); near(T.loanAt(l, '2026-02-28'), 902.5, 1e-9); near(T.loanAt(l, '2026-03-31'), 804.76, 1e-9); assert.equal(T.loanAt(l, '2025-01-01'), 0); assert.equal(T.loanAt(l, '2030-01-01'), 0);
  const p = T.loanPlan(l, '2026-01-31'); assert.equal(p.n, 11); assert.equal(p.end, '2026-12-31'); assert.ok(p.interest > 13 && p.interest < 16);
  assert.ok(T.loanPlan(l, '2026-01-31', 500).n <= 6); assert.equal(T.loanPlan({ ...l, pay: 2 }, '2026-01-31'), null); assert.equal(T.loanPlan({ ...l, rate: 0 }, '2026-01-31').n, 10);
  const idx = [['2026-03-31', 100], ['2026-06-30', 110], ['2026-09-30', 121]];
  near(T.houseAt([['2026-05-10', 1000]], idx, '2026-12-01'), 1100, 1e-9); assert.equal(T.houseAt([['2026-08-10', 1000]], idx, '2026-12-01'), 1000); assert.equal(T.houseAt([['2026-05-10', 1000]], null, '2026-12-01'), 1000); assert.equal(T.houseAt([['2026-05-10', 1000]], idx, '2026-01-01'), 0);
});

test('ingressar, retirar i ajuntar comptes', () => {
  const r = .02, bal = [['2026-01-01', 1000, r], ['2026-06-01', 1500, r]];
  const a = T.moveCash(bal, '2026-07-01', 600); assert.equal(a.length, 3); near(a[2][1], T.balanceAt(bal, '2026-07-01') + 600, .006); assert.equal(a[2][2], r);
  assert.deepEqual(T.moveCash([['2026-01-01', 1000]], '2026-01-01', -200), [['2026-01-01', 800]]);
  assert.equal(T.moveCash(bal, '2026-03-01', 100)[2][1], 1600); assert.equal(T.moveCash(bal, '2025-01-01', 50)[0][1], 1050);
  assert.deepEqual(T.joinCash([['2026-01-01', 1000]], [['2026-02-01', 300], ['2026-03-01', 400]]), [['2026-01-01', 1000], ['2026-02-01', 1300], ['2026-03-01', 1400]]);
});
test('una aportació molt més gran que el que hi havia no fa cap salt de rendiment', () => {
  const g = T.growth([{ d: '2026-01-01', value: 3, flow: 3 }, { d: '2026-01-02', value: 1514, flow: 1504 }, { d: '2026-01-05', value: 1529.14, flow: 0 }]);
  assert.ok(Math.abs(g[1][1] / 100 - 1514 / 1507) < 1e-9); assert.ok(Math.abs(g[2][1] / g[1][1] - 1.01) < 1e-9);
});
test('el patrimoni net suma cada peça des del dia que hi és', () => {
  const h = [{ d: '2026-01-01', value: 1000, gain: 0 }, { d: '2026-01-05', value: 1100, gain: 100 }], part = (k, from, v) => ({ k, name: k, from, at: () => v });
  const r = T.netPoints(h, [part('home', '2026-01-03', 9000), part('loan', '2026-01-04', -5000), part('cash', '2026-01-06', 50)], '2026-01-07'), v = Object.fromEntries(r.pts.map(p => [p.d, p.v]));
  assert.deepEqual(v, { '2026-01-01': 1000, '2026-01-02': 1000, '2026-01-03': 10000, '2026-01-04': 5000, '2026-01-05': 5100, '2026-01-06': 5150, '2026-01-07': 5150 });
  assert.equal(r.whole, '2026-01-04'); assert.deepEqual(r.news['2026-01-03'], ['home']); // un compte petit no mou l'inici
  assert.deepEqual(T.netPoints([], [], '2026-01-07').pts, []); assert.equal(T.netPoints([], [part('cash', '2016-01-01', 5)], '2026-01-07').pts.at(-1).v, 5); assert.ok(T.netPoints([], [part('cash', '2016-01-01', 5)], '2026-01-07').pts.length < 810);
});
test('arregla els comptes amb interès que havien quedat sense créixer', () => {
  const a = { rate: 2, how: 'TIN', held: true, bal: [['2026-12-01', 5000, .016], ['2026-12-22', 5000]] }, m = T.mendRate(a); assert.equal(m.bal[0][2], .016); assert.ok(m.bal[1][2] > .016);
  assert.equal(T.mendRate(m), m); const free = { bal: [['2026-12-01', 5000, .02], ['2026-12-22', 5000]] }; assert.equal(T.mendRate(free), free);
});
test('un interès nou al préstec no canvia el que ja s\'havia pagat', () => {
  const l = { bal: [['2026-03-01', 120000]], rate: 2, pay: 400, day: 1 }, n = { ...l, rate: 3.1, bal: [...T.loanPast(l, '2026-12-24'), ['2026-12-24', T.loanAt(l, '2026-12-24')]] };
  for (const d of ['2026-08-01', '2026-09-15', '2026-11-01', '2026-12-10', '2026-12-24', '2026-12-31']) assert.equal(T.loanAt(n, d), T.loanAt(l, d));
  assert.ok(T.loanAt(n, '2027-06-01') > T.loanAt(l, '2027-06-01'));
});

test('ajuntar comptes conserva l\'interès encara que només el tingui el que desapareix', () => {
  const e = T.netRate(2, 'TAE', true), x = T.joinAccount({ id: 'a', bal: [['2026-12-01', 1000]] }, { id: 'b', rate: 2, how: 'TAE', held: true, bal: [['2026-12-22', 300, e]] });
  assert.deepEqual(x, { id: 'a', rate: 2, how: 'TAE', held: true, bal: [['2026-12-01', 1000], ['2026-12-22', 1300, e]] });
  assert.ok(T.balanceAt(x.bal, '2027-12-22') > 1310);
  assert.equal(T.joinAccount({ id: 'a', rate: 1, bal: [['2026-12-01', 1000, .01]] }, { rate: 2, bal: [['2026-12-22', 300, e]] }).rate, 1);
});

test('el quadre d\'amortització quadra amb el pla i amb els saldos', () => {
  const l = { rate: 3, pay: 500, day: 1, bal: [['2026-03-01', 100000]] }, day = '2026-12-25', r = T.loanTable(l, day), p = T.loanPlan(l, day), next = r.filter(x => !x.past);
  assert.equal(next.length, p.n); near(next.reduce((s, x) => s + x.i, 0), p.interest, .001); near(r.reduce((s, x) => s + x.c, 0), 100000, .001); assert.equal(r.at(-1).left, 0);
  for (const x of r) { near(x.pay, x.i + x.c, .001); assert.equal(T.loanAt(l, x.d), x.left); }
  const m = T.loanTable({ ...l, bal: [...l.bal, ['2026-10-15', 90000]] }, day), s = m.filter(x => x.set); assert.equal(s.length, 1); assert.equal(s[0].left, 90000); assert.equal(m.at(-1).left, 0);
  assert.equal(T.loanTable({ ...l, pay: 100 }, day), null); assert.deepEqual(T.loanTable({ ...l, bal: [['2026-03-01', 0]] }, day), []);
});
