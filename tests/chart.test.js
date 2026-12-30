import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisNum } from '../format.js';
import { scale, ticks, beside } from '../scale.js';
const P = (...v) => v.map((x, i) => ({ d: '2026-01-0' + (i + 1), a: x[0] ?? x, b: x[1] })), A = [{ key: 'a' }];
test('en un període curt la línia omple el gràfic i el zero no hi surt', () => {
  const s = scale(P(500, 507, 505), A, { zero: true }); assert.ok(s.lo > 498 && s.hi < 509);
  const n = scale(P(-500, -507), A, { zero: true }); assert.ok(n.hi < -498);
});
test('si la línia es mou prou, l\'eix surt des de zero', () => { const s = scale(P(100, 500), A, { zero: true }); assert.ok(s.lo <= 0 && s.hi > 500); });
test('el cost s\'amaga només quan aixafaria el valor', () => {
  const L = [{ key: 'a' }, { key: 'b', soft: true }];
  assert.equal(scale(P([1000, 800], [1005, 800]), L).shown.length, 1); assert.equal(scale(P([800, 790], [1000, 800]), L).shown.length, 2);
});
test('una línia plana no peta ni exagera cèntims', () => { const s = scale(P(1000, 1000), A); assert.ok(s.hi > s.lo); const c = scale(P(1000, 1000.01), A); assert.ok(c.hi - c.lo > .19); });
test('els números de l\'eix porten els decimals que calen', () => { assert.equal(axisNum(1922.5, 2.5), '1.922,5'); assert.equal(axisNum(1920, 10), '1.920'); assert.equal(axisNum(.25, .25), '0,25'); });
test('sempre hi ha tres ratlles o més', () => { for (const [a, b] of [[1580, 1960], [1922, 1945], [-3, .4], [0, 11000], [.001, .0094]]) assert.ok(ticks(a, b).length >= 3, `${a} ${b}`); });
test('el preu mitjà surt si no aixafa el preu', () => { const r = { v: 80 }; assert.equal(scale(P(100, 101), A, { ref: r }).ref, null); assert.equal(scale(P(90, 101), A, { ref: r }).ref, r); });
test('la caixa no tapa mai el punt', () => { for (let x = 0; x <= 300; x += 10) for (const y of [20, 90, 170]) for (const w of [90, 140, 220]) { const h = 60, b = beside(x, [y], w, h, 340, 190); assert.ok(b.left >= 0 && b.left + w <= 340); assert.ok(b.left > x || b.left + w < x || b.top + h < y || b.top > y, `${x} ${y} ${w}`); } });
