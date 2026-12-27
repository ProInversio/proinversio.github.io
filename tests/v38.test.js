import test from 'node:test'; import assert from 'node:assert/strict';
import { settleTax } from '../tools.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} ≠ ${b}`);
test('la base de l\'estalvi compensa dins de cada grup i fins al 25 % de l\'altre', () => {
  let r = settleTax(1000, 200, [], 2026); near(r.base, 1200); near(r.tax, 228); assert.equal(r.fresh.length, 0);
  r = settleTax(-500, 400, [], 2026); near(r.base, 300); near(r.fresh[0].v, 400); assert.equal(r.fresh[0].k, 'gp');
  r = settleTax(-50, 400, [], 2026); near(r.base, 350); assert.equal(r.fresh.length, 0);
});
test('les pèrdues d\'altres anys: primer les velles, 4 anys i el mateix límit del 25 %', () => {
  let r = settleTax(300, 0, [{ y: 2025, k: 'gp', v: 200 }, { y: 2023, k: 'gp', v: 200 }], 2026); near(r.base, 0); near(r.used[0].v, 200); assert.equal(r.used[0].y, 2023); near(r.left[0].left, 100);
  r = settleTax(300, 0, [{ y: 2021, k: 'gp', v: 200 }], 2026); near(r.base, 300);
  r = settleTax(0, 400, [{ y: 2025, k: 'gp', v: 1000 }], 2026); near(r.base, 300); near(r.left[0].left, 900);
  r = settleTax(-60, 400, [{ y: 2025, k: 'gp', v: 1000 }], 2026); near(r.base, 300); near(r.left[0].left, 960); // el límit del 25 % és un de sol
  r = settleTax(300, 0, [{ y: 2026, k: 'gp', v: 200 }], 2026); near(r.base, 300);
});
