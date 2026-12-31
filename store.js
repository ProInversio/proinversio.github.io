// Dades al dispositiu. Res no surt d'aquí tret dels símbols dels fons que es consulten.
import { PRICE_API } from './config.js';
import { iso, addDays, freshen } from './core.js';
const K = 'proinvest:v1', Q = 'proinvest:preus:v1';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const HOUSE = 'Habitatge';
export const uid = () => crypto.randomUUID().slice(0, 8);
/** Llistes que es desen, amb la lletra que tenen a la sincronització. */
const LISTS = { rules: 'r', goals: 'g', accounts: 'a', loans: 'l', costs: 'c', pend: 'o', bills: 'h', prefs: 'x', divs: 'd', notes: 'n', works: 'w', goods: 'b' };
/** Codi d'una cartera compartida que només es mira: les dades d'aquest dispositiu no s'obren ni es toquen. */
export const GUEST = globalThis.document && location.hash.match(/^#mira=([\w-]{22})$/)?.[1] || null;
export const blank = () => ({ app: 'proinvest', v: 1, ports: [], funds: {}, txs: [], ...Object.fromEntries(Object.keys(LISTS).map(k => [k, []])), ui: { port: 'all', hide: false } });
export let db = { ...blank(), ...(GUEST ? {} : read(K, {})) };
export let cache = GUEST ? {} : read(Q, {});
// L'avís diari s'executa sense accés a localStorage: se li deixa una còpia a la memòria cau del navegador.
export const MIRROR = 'dades-proinvest';
const mirror = async (k, v) => GUEST ? undefined : globalThis.caches?.open(MIRROR).then(c => c.put('/' + k, new Response(JSON.stringify(v)))).catch(() => {});
export const mirrorGet = async k => { try { return await (await (await caches.open(MIRROR)).match('/' + k))?.json(); } catch { return undefined; } };
export const mirrorPut = mirror;
export async function loadMirror() {
  const c = await caches.open(MIRROR), get = async k => (await c.match('/' + k))?.json();
  db = { ...blank(), ...await get('db') }; cache = await get('cache') || {};
}
// Cada registre porta l'hora de l'últim canvi, per poder fusionar dispositius.
const records = o => { const r = {}; for (const p of o.ports) r['p:' + p.id] = p; for (const k in o.funds) r['f:' + k] = o.funds[k]; for (const t of o.txs) r['t:' + t.id] = t; for (const k in LISTS) for (const x of o[k] || []) r[LISTS[k] + ':' + x.id] = x; return r; };
let seen = Object.fromEntries(Object.entries(records(db)).map(([k, v]) => [k, JSON.stringify(v)]));
function stamp() {
  const r = records(db), st = db.stamps ??= {}, now = Date.now();
  for (const k in r) { const j = JSON.stringify(r[k]); if (seen[k] !== j || !st[k]) { st[k] = seen[k] === j ? 1 : now; seen[k] = j; } }
  for (const k in seen) if (!(k in r)) { st[k] = now; delete seen[k]; }
}
export const snapshot = () => { stamp(); return { rec: records(db), st: { ...db.stamps } }; };
export function adopt({ rec, st }) {
  const pick = c => Object.keys(rec).filter(k => k[0] === c);
  db.ports = pick('p').map(k => rec[k]); db.funds = Object.fromEntries(pick('f').map(k => [k.slice(2), rec[k]]));
  const P = new Set(db.ports.map(p => p.id)), okF = f => f in db.funds;
  db.txs = pick('t').map(k => rec[k]).filter(t => P.has(t.p) && okF(t.f) && (!t.to || okF(t.to.f)));
  for (const k in LISTS) db[k] = pick(LISTS[k]).map(x => rec[x]);
  for (const k of ['rules', 'costs', 'pend', 'divs']) db[k] = db[k].filter(x => P.has(x.p)); for (const k of ['pend', 'divs']) db[k] = db[k].filter(x => okF(x.f));
  db.stamps = st; seen = Object.fromEntries(Object.entries(records(db)).map(([k, v]) => [k, JSON.stringify(v)])); store();
}
export const hooks = { saved: null, other: null };
// Si l'app és oberta en dues pestanyes, cadascuna recull el que desa l'altra en lloc de trepitjar-ho.
globalThis.window?.addEventListener('storage', e => { if (e.key !== K || !e.newValue) return; db = { ...blank(), ...read(K, {}) }; seen = Object.fromEntries(Object.entries(records(db)).map(([k, v]) => [k, JSON.stringify(v)])); hooks.other?.(); });
/** Hi ha moviments, aportacions periòdiques o pesos que fan servir aquest fons? */
export const inUse = id => db.txs.some(t => t.f === id || t.to?.f === id) || db.rules.some(r => r.f === id) || db.pend.some(o => o.f === id) || db.divs.some(o => o.f === id) || db.ports.some(p => p.targets?.[id] > 0);
export function save() { stamp(); store(); hooks.saved?.(); }
function store() {
  if (GUEST) return;
  const s = JSON.stringify(db);
  // Si el navegador no té més espai, els preus es treuen: es poden tornar a baixar i els moviments no.
  if (globalThis.localStorage) try { localStorage.setItem(K, s); } catch { localStorage.removeItem(Q); localStorage.setItem(K, s); }
  mirror('db', db);
}
const saveCache = () => { if (GUEST) return; mirror('cache', cache); try { localStorage.setItem(Q, JSON.stringify(cache)); } catch { /* la memòria cau és prescindible */ } };

export function backup() { const { ui, stamps, sync, share, ...rest } = db; return { ...rest, exported: new Date().toISOString() }; }
export function checkBackup(o) {
  const num = x => typeof x === 'number' && isFinite(x), day = x => /^\d{4}-\d\d-\d\d$/.test(x);
  if (o?.app !== 'proinvest' || !Array.isArray(o.ports) || !Array.isArray(o.txs) || !o.funds) throw Error('Aquest fitxer no és una còpia de ProInversió.');
  const P = new Set(o.ports.map(p => p.id)), F = o.funds;
  for (const t of o.txs) if (!P.has(t.p) || !F[t.f] || !['buy', 'sell', 'transfer'].includes(t.t) || !day(t.d) || !num(t.n) || !num(t.px)
    || (t.t === 'transfer' && !(F[t.to?.f] && num(t.to.n)))) throw Error('La còpia té algun moviment malmès i no s\'ha carregat.');
  if (o.costs != null && !(Array.isArray(o.costs) && o.costs.every(c => P.has(c.p) && day(c.d) && num(c.eur)))) throw Error('La còpia té alguna comissió malmesa i no s\'ha carregat.');
  if (!list(o.pend).every(x => x?.id && P.has(x.p) && F[x.f] && day(x.d) && num(x.amt))) throw Error('La còpia té alguna compra en curs malmesa i no s\'ha carregat.');
  for (const x of [...list(o.accounts), ...list(o.loans)]) if (!x?.id || !Array.isArray(x.bal) || !x.bal.length || !x.bal.every(b => day(b[0]) && num(b[1]))) throw Error('La còpia té algun compte o préstec malmès i no s\'ha carregat.');
  if (!list(o.bills).every(b => b?.id && num(b.eur) && b.every > 0)) throw Error('La còpia té alguna despesa malmesa i no s\'ha carregat.');
  if (!list(o.divs).every(x => x?.id && P.has(x.p) && F[x.f] && day(x.d) && num(x.eur))) throw Error('La còpia té algun dividend malmès i no s\'ha carregat.');
  if (!list(o.works).every(x => x?.id && day(x.d) && num(x.eur)) || !list(o.notes).every(x => x?.id && day(x.d))) throw Error('La còpia té alguna nota o reforma malmesa i no s\'ha carregat.');
  return o;
}
/** Fotografia de les dades. En cridar-la es recupera el que s'hagi esborrat des de llavors, sense tocar els canvis posteriors. */
export function keep() {
  const old = JSON.parse(JSON.stringify(db));
  return () => { for (const k of ['ports', 'txs', ...Object.keys(LISTS)]) { const has = new Set(db[k].map(x => x.id)); db[k] = [...db[k], ...(old[k] || []).filter(x => !has.has(x.id))]; } db.funds = { ...old.funds, ...db.funds }; };
}
/** Cal recordar que es desi una còpia? Només si no hi ha sincronització i fa 30 dies de l'última. */
export const needsBackup = now => !db.sync && db.txs.length >= 5 && now - (db.ui.saved || 0) > 30 * 864e5 && now > (db.ui.later || 0);
const list = x => Array.isArray(x) ? x : [];
export function restore(o) { checkBackup(o); db = { ...blank(), stamps: db.stamps, sync: db.sync, share: db.share, ports: o.ports, funds: o.funds, txs: o.txs, ...Object.fromEntries(Object.keys(LISTS).map(k => [k, list(o[k])])), ui: { ...db.ui, saved: Date.now(), port: o.ports.length === 1 ? o.ports[0].id : 'all' } }; save(); }

/** Afegeix els moviments d'un fitxer sense tocar la resta; els que tenen el mateix id se substitueixen. */
export function combine(o, dry) {
  checkBackup(o); const ids = new Set(o.txs.map(t => t.id)), P = new Set(o.txs.map(t => t.p)), rep = db.txs.filter(t => ids.has(t.id)).length;
  const n = { rep, add: o.txs.length - rep, old: db.txs.filter(t => P.has(t.p) && !ids.has(t.id)).length, costs: list(o.costs).filter(c => !db.costs.some(x => x.id === c.id)).length, own: [...list(o.accounts), ...list(o.loans)].map(x => x.name).concat(o.pend?.length ? `${o.pend.length} compres en curs` : []) }; if (dry) return n;
  for (const p of o.ports) if (!db.ports.some(x => x.id === p.id)) db.ports.push(p);
  for (const k in o.funds) db.funds[k] ??= o.funds[k];
  db.txs = [...db.txs.filter(t => !ids.has(t.id)), ...o.txs]; const cs = list(o.costs), cid = new Set(cs.map(c => c.id)); db.costs = [...db.costs.filter(c => !cid.has(c.id)), ...cs];
  for (const k of ['accounts', 'loans', 'pend', 'bills', 'prefs', 'divs', 'notes', 'works']) { const l = list(o[k]), has = new Set(l.map(x => x.id)); db[k] = [...db[k].filter(x => !has.has(x.id)), ...l]; }
  save(); return n;
}

export async function api(path, params, body) {
  // Les consultes es repeteixen un cop: el servei de preus de vegades falla un moment.
  if (!body) try { return await call(path, params); } catch (e) { if (globalThis.navigator?.onLine === false) throw e; await new Promise(r => setTimeout(r, 900)); }
  return call(path, params, body);
}
async function call(path, params, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(`${PRICE_API}/${path}?${new URLSearchParams(params)}`, { signal: c.signal, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
    const j = await r.json(); if (!r.ok) throw Error(j.error || r.status); return j;
  } finally { clearTimeout(t); }
}
export const search = q => api('search', { q });

// Índexs de referència: ETF d'acumulació en euros.
export const INDEXES = { 'EUNL.DE': 'MSCI World', 'SXR8.DE': 'S&P 500', 'IUSQ.DE': 'MSCI ACWI', 'IMAE.AS': 'MSCI Europe', 'IS3N.DE': 'MSCI Emergents', 'SXR7.DE': 'MSCI Zona euro' };
/** Clau dels preus de l'índex triat: un ETF ('_index:SÍMBOL') o un dels fons propis. */
export const indexKey = () => { const k = db.ui.index; return db.funds[k] ? k : '_index:' + (INDEXES[k] ? k : 'EUNL.DE'); };
export const indexName = () => db.funds[db.ui.index]?.name || INDEXES[db.ui.index] || 'MSCI World';

/** IPC general d'Espanya (INE), mensual. */
export async function loadCpi() {
  if (cache._cpi && Date.now() - cache._cpi.at < 5 * 864e5) return cache._cpi.p;
  try {
    const j = await (await fetch('https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/IPC290751?nult=400', { signal: AbortSignal.timeout(20000) })).json();
    const p = j.Data.filter(x => x.Valor > 0).map(x => [`${x.Anyo}-${String(x.FK_Periodo).padStart(2, '0')}-01`, x.Valor]).sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (p.length) { cache._cpi = { p, at: Date.now() }; saveCache(); }
  } catch { /* es fa servir l'última que hi hagi */ }
  return cache._cpi?.p || null;
}
/** Índex de preus de l'habitatge de segona mà a Catalunya (INE, trimestral). */
export async function loadHousing() {
  if (cache._ipv && Date.now() - cache._ipv.at < 5 * 864e5) return;
  try {
    const j = await (await fetch('https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/IPV1387?nult=200', { signal: AbortSignal.timeout(20000) })).json();
    const p = j.Data.filter(x => x.Valor > 0 && x.FK_Periodo >= 19 && x.FK_Periodo <= 22).map(x => [`${x.Anyo}-${['03-31', '06-30', '09-30', '12-31'][x.FK_Periodo - 19]}`, x.Valor]).sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (p.length) { cache._ipv = { p, at: Date.now() }; saveCache(); }
  } catch { /* es fa servir l'últim que hi hagi */ }
}
/** Comissió i empreses principals de cada fons. Canvien poc: es consulten un cop al mes. */
export async function loadInfo(ids) {
  let n = 0;
  await Promise.all(ids.map(async id => {
    const isin = db.funds[id]?.isin, k = 'info:' + id; if (!isin || (cache[k]?.isin === isin && Date.now() - cache[k].at < 30 * 864e5)) return;
    try { cache[k] = { ...await api('info', { isin }), isin, at: Date.now() }; n++; } catch { /* queda el que hi havia */ }
  }));
  if (n) saveCache();
}
/** Comissió anual en %: la posada a mà o la de la fitxa del fons. */
export const terOf = id => db.funds[id]?.ter ?? cache['info:' + id]?.ter ?? null;

/** Canvi d'una divisa, quan cal abans de tenir-ne cap fons. */
export async function loadFx(c, from) {
  if (c === 'EUR') return; const old = cache['FX:' + c]; if (old?.p?.[0]?.[0] <= from && Date.now() - old.at < 12 * 36e5) return;
  try { const start = old?.from < from ? old.from : from, j = await api('fx', { ccy: c, from: start }); if (j.prices?.length) { cache['FX:' + c] = { p: j.prices, at: Date.now(), src: j.source, from: start }; saveCache(); } } catch { /* es fa servir el que hi hagi */ }
}
/** Preus d'un ETF de referència, per comparar-hi un fons. */
export async function loadIndex(symbol, from) {
  const k = '_index:' + symbol, old = cache[k]; if (old?.p?.[0]?.[0] <= addDays(from, 7) && Date.now() - old.at < 6 * 36e5) return old.p;
  try { const start = old?.from < from ? old.from : from, j = await api('prices', { symbol, isin: '', from: start }); if (j.prices?.length) { cache[k] = { p: j.prices, at: Date.now(), src: j.source, from: start }; saveCache(); } } catch { /* es fa servir el que hi hagi */ }
  return cache[k]?.p || null;
}
/** Euríbor a 12 mesos, mitjana de cada mes (Eurostat): [['AAAA-MM', %]]. */
export async function loadEuribor() {
  if (cache._eur && Date.now() - cache._eur.at < 12 * 36e5) return cache._eur.p;
  try {
    const j = await (await fetch('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/irt_st_m?format=JSON&geo=EA&int_rt=IRT_M12&sinceTimePeriod=2015-01', { signal: AbortSignal.timeout(20000) })).json();
    const p = Object.entries(j.dimension.time.category.index).map(([m, i]) => [m, j.value[i]]).filter(x => typeof x[1] === 'number').sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (p.length) { cache._eur = { p, at: Date.now() }; saveCache(); }
  } catch { /* es fa servir l'últim que hi hagi */ }
  return cache._eur?.p || null;
}
/** Baixa els valors nous de cada fons. Retorna els fons que han fallat. */
export async function refresh(ids) {
  const failed = [], ccy = new Set();
  const load = async (key, path, params, from) => {
    const old = cache[key]?.p || [], start = old.length && (old[0][0] <= from || cache[key].from <= from) ? addDays(old.at(-1)[0], -10) : from;
    const j = await api(path, { ...params, from: start });
    if (!j.prices?.length) throw Error('buit');
    cache[key] = { p: freshen(old, j.prices, start), at: Date.now(), src: j.source, from: cache[key]?.from < from ? cache[key].from : from };
    return j;
  };
  await Promise.all(ids.map(async id => {
    const f = db.funds[id]; if (f.manualOnly) return;
    const first = db.txs.filter(t => t.f === id || t.to?.f === id).map(t => t.d).sort()[0] || iso(new Date());
    // Deu anys d'històric: calen per als màxims, les caigudes i les comparacions.
    const old = addDays(iso(new Date()), -3650), from = addDays(first < old ? first : old, -10);
    try {
      const j = await load(id, 'prices', { symbol: f.symbol || '', isin: f.isin || '' }, from);
      if ((j.currency && j.currency !== f.ccy) || (j.isin && !f.isin)) { f.ccy = j.currency || f.ccy; f.isin ||= j.isin || ''; save(); }
    } catch { failed.push(id); }
    if (f.ccy !== 'EUR') ccy.add(f.ccy);
  }));
  const t0 = db.txs.map(t => t.d).sort()[0], ix = indexKey(); if (t0 && ix.startsWith('_')) await load(ix, 'prices', { symbol: ix.slice(7) }, addDays(t0, -10)).catch(() => {});
  const old = db.txs.map(t => t.d).sort()[0] || iso(new Date()), year = addDays(iso(new Date()), -3650);
  for (const p of db.ports) if (p.ccy && p.ccy !== 'EUR') ccy.add(p.ccy);
  await Promise.all([...ccy].map(c => load('FX:' + c, 'fx', { ccy: c }, addDays(old < year ? old : year, -10)).catch(() => failed.push('FX:' + c))));
  if (db.accounts.some(a => a.kind === HOUSE)) await loadHousing();
  if (db.loans.some(l => l.var)) await loadEuribor();
  cache.at = Date.now(); saveCache(); return failed;
}
