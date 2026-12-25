import test from 'node:test'; import assert from 'node:assert/strict';
const mem = {}; globalThis.caches = { open: async () => ({ put: async (k, r) => { mem[k] = await r.text(); }, match: async k => mem[k] && new Response(mem[k]) }) };
const { db, cache } = await import('../store.js'), { reset } = await import('../calc.js'), { compose, reminders } = await import('../notify.js');
Object.assign(db, { ports: [{ id: 'p', name: 'P' }], funds: { A: { name: 'A', ccy: 'EUR' } }, txs: [{ id: 'a', p: 'p', f: 'A', d: '2026-11-02', t: 'buy', n: 10, px: 100 }] });
cache.A = { p: [['2026-11-02', 100], ['2026-11-30', 100], ['2026-12-01', 110], ['2026-12-23', 118], ['2026-12-24', 120]] };
const on = async (d, freq) => { db.ui.freq = freq; reset(); return compose(d); };
test('un festiu no repeteix el guany del dia anterior', async () => {
  assert.match((await on('2026-12-24', 'd')).title, /\+20,00/); assert.match((await on('2026-12-24', 'd')).title, /\+20,00/);
  assert.equal((await on('2026-12-25', 'd')).title, 'Avui no hi ha valors nous');
  cache.A.p.push(['2026-12-28', 121]); assert.match((await on('2026-12-29', 'd')).title, /\+10,00/);
});
test('el resum del mes compta des del tancament del mes anterior', async () => { assert.match((await on('2027-01-01', 'm')).title, /^Últim mes: \+210,00/); });
test('el recordatori que cau en cap de setmana surt dilluns', () => {
  db.rules = [{ id: 'r', p: 'p', f: 'A', eur: 50, day: 26, from: '2026-12-01', remind: true }];
  assert.deepEqual(reminders('2026-12-25'), []); assert.match(reminders('2026-12-28')[0], /^Dissabte tocava aportar 50,00/); assert.match(reminders('2027-01-26')[0], /^Avui toca aportar/); assert.deepEqual(reminders('2026-12-29'), []); db.rules = [];
});
