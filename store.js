// Dades al dispositiu. Res no surt d'aquí tret dels símbols dels fons que es consulten.
import { PRICE_API } from './config.js';
import { iso, addDays } from './core.js';
const K = 'proinvest:v1', Q = 'proinvest:preus:v1';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const uid = () => crypto.randomUUID().slice(0, 8);
export const blank = () => ({ app: 'proinvest', v: 1, ports: [], funds: {}, txs: [], rules: [], ui: { port: 'all', hide: false } });
export let db = { ...blank(), ...read(K, {}) };
export let cache = read(Q, {});
// L'avís diari s'executa sense accés a localStorage: se li deixa una còpia a la memòria cau del navegador.
export const MIRROR = 'dades-proinvest';
const mirror = (k, v) => globalThis.caches?.open(MIRROR).then(c => c.put('/' + k, new Response(JSON.stringify(v)))).catch(() => {});
export async function loadMirror() {
  const c = await caches.open(MIRROR), get = async k => (await c.match('/' + k))?.json();
  db = { ...blank(), ...await get('db') }; cache = await get('cache') || {};
}
// Cada registre porta l'hora de l'últim canvi, per poder fusionar dispositius.
const records = o => { const r = {}; for (const p of o.ports) r['p:' + p.id] = p; for (const k in o.funds) r['f:' + k] = o.funds[k]; for (const t of o.txs) r['t:' + t.id] = t; for (const x of o.rules) r['r:' + x.id] = x; return r; };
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
  db.txs = pick('t').map(k => rec[k]).filter(t => P.has(t.p) && okF(t.f) && (!t.to || okF(t.to.f))); db.rules = pick('r').map(k => rec[k]).filter(r => P.has(r.p));
  db.stamps = st; seen = Object.fromEntries(Object.entries(records(db)).map(([k, v]) => [k, JSON.stringify(v)])); store();
}
export const hooks = { saved: null };
export function save() { stamp(); store(); hooks.saved?.(); }
function store() { if (globalThis.localStorage) localStorage.setItem(K, JSON.stringify(db)); mirror('db', db); }
const saveCache = () => { mirror('cache', cache); try { localStorage.setItem(Q, JSON.stringify(cache)); } catch { /* la memòria cau és prescindible */ } };

export function backup() { const { ui, stamps, sync, ...rest } = db; return { ...rest, exported: new Date().toISOString() }; }
export function checkBackup(o) {
  const num = x => typeof x === 'number' && isFinite(x), day = x => /^\d{4}-\d\d-\d\d$/.test(x);
  if (o?.app !== 'proinvest' || !Array.isArray(o.ports) || !Array.isArray(o.txs) || !o.funds) throw Error('Aquest fitxer no és una còpia de ProInversió.');
  const P = new Set(o.ports.map(p => p.id)), F = o.funds;
  for (const t of o.txs) if (!P.has(t.p) || !F[t.f] || !['buy', 'sell', 'transfer'].includes(t.t) || !day(t.d) || !num(t.n) || !num(t.px)
    || (t.t === 'transfer' && !(F[t.to?.f] && num(t.to.n)))) throw Error('La còpia té algun moviment malmès i no s\'ha carregat.');
  return o;
}
export function restore(o) { checkBackup(o); db = { ...blank(), stamps: db.stamps, sync: db.sync, ports: o.ports, funds: o.funds, txs: o.txs, rules: Array.isArray(o.rules) ? o.rules : [], ui: { ...db.ui, port: o.ports.length === 1 ? o.ports[0].id : 'all' } }; save(); }

export async function api(path, params, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(`${PRICE_API}/${path}?${new URLSearchParams(params)}`, { signal: c.signal, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
    const j = await r.json(); if (!r.ok) throw Error(j.error || r.status); return j;
  } finally { clearTimeout(t); }
}
export const search = q => api('search', { q });

/** Baixa els valors nous de cada fons. Retorna els fons que han fallat. */
export async function refresh(ids) {
  const failed = [], ccy = new Set();
  const load = async (key, path, params, from) => {
    const old = cache[key]?.p || [], start = old.length && old[0][0] <= from ? addDays(old.at(-1)[0], -10) : from;
    const j = await api(path, { ...params, from: start });
    if (!j.prices?.length) throw Error('buit');
    const m = new Map(old); for (const [d, v] of j.prices) if (v > 0) m.set(d, v);
    cache[key] = { p: [...m].sort((a, b) => a[0] < b[0] ? -1 : 1), at: Date.now(), src: j.source };
    return j;
  };
  await Promise.all(ids.map(async id => {
    const f = db.funds[id]; if (f.manualOnly) return;
    const first = db.txs.filter(t => t.f === id || t.to?.f === id).map(t => t.d).sort()[0] || iso(new Date());
    // Sempre almenys un any, perquè el gràfic del fons tingui context.
    const year = addDays(iso(new Date()), f.watch ? -1830 : -366), from = addDays(first < year ? first : year, -10);
    try {
      const j = await load(id, 'prices', { symbol: f.symbol || '', isin: f.isin || '' }, from);
      if ((j.currency && j.currency !== f.ccy) || (j.isin && !f.isin)) { f.ccy = j.currency || f.ccy; f.isin ||= j.isin || ''; save(); }
    } catch { failed.push(id); }
    if (f.ccy !== 'EUR') ccy.add(f.ccy);
  }));
  // Índex de referència: iShares Core MSCI World (acumulació, en euros).
  const t0 = db.txs.map(t => t.d).sort()[0]; if (t0) await load('_index', 'prices', { symbol: 'EUNL.DE' }, addDays(t0, -10)).catch(() => {});
  const old = db.txs.map(t => t.d).sort()[0] || iso(new Date()), year = addDays(iso(new Date()), -366);
  await Promise.all([...ccy].map(c => load('FX:' + c, 'fx', { ccy: c }, addDays(old < year ? old : year, -10)).catch(() => failed.push('FX:' + c))));
  cache.at = Date.now(); saveCache(); return failed;
}
