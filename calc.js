// Valoració de les carteres amb els preus desats. El fan servir l'app i l'avís diari.
import { replay, series, mergePrices, sortTx, at, addDays, EPS } from './core.js';
import { db, cache } from './store.js';
export const fund = id => db.funds[id] || { name: '?', ccy: 'EUR' };
let P = {}, G = {}, B = 'EUR';
export const reset = () => { P = {}; G = {}; };
/** Fa un càlcul en una altra moneda: els preus, amb el canvi de cada dia, i les compres, amb el del dia que es van fer. */
const within = (c, fn) => { const old = B; B = c || 'EUR'; try { return fn(); } finally { B = old; } };
export const prices = f => P[f] ??= mergePrices(cache[f]?.p, fund(f).manual, db.txs, f);
export const fxAt = (c, d) => {
  if (c === 'EUR') return 1;
  const s = cache['FX:' + c]?.p || [], v = at(s, d) || s[0]; if (v) return v[1];
  // Sense canvi de mercat, el de l'última operació en aquesta divisa.
  return sortTx(db.txs).filter(t => t.fx && fund(t.f).ccy === c).at(-1)?.fx || 1;
};
/** Fals si encara no s'ha pogut baixar el canvi d'aquesta divisa: aleshores fxAt torna 1. */
export const hasFx = c => c === 'EUR' || !!cache['FX:' + c]?.p?.length || db.txs.some(t => t.fx && fund(t.f).ccy === c);
export const quote = (f, d) => { const p = at(prices(f), d) || prices(f)[0]; return p ? p[1] * fxAt(fund(f).ccy, d) / fxAt(B, d) : 0; };
/** Un moviment amb els imports en la moneda `c`. Si es va pagar en aquesta moneda, amb el canvi que es va aplicar. */
export function inMoney(t, c = 'EUR') {
  if (c === 'EUR') return t; const own = t.n * t.px * (t.fx || 1) + (t.t === 'sell' ? -1 : 1) * (t.fee || 0), k = t.paid?.ccy === c && own > 0 ? t.paid.tot / own : 1 / fxAt(c, t.d);
  return { ...t, fx: (t.fx || 1) * k, ...(t.fee && { fee: t.fee * k }), ...(t.basis != null && { basis: t.basis * k }) };
}

/** Comissions cobrades al compte (gestió, custòdia) de les carteres d'aquests moviments, des que comencen. */
export function costsOf(txs, day = '9999') {
  const first = {}; for (const t of txs) if (!(first[t.p] <= t.d)) first[t.p] = t.d;
  return db.costs.filter(c => c.p in first && c.d >= first[c.p] && c.d <= day).sort((a, b) => a.d < b.d ? -1 : 1);
}
/** Dividends cobrats de les carteres d'aquests moviments, des que comencen. */
export function divsOf(txs, day = '9999') { const first = {}; for (const t of txs) if (!(first[t.p] <= t.d)) first[t.p] = t.d; return db.divs.filter(x => x.p in first && x.d >= first[x.p] && x.d <= day).sort((a, b) => a.d < b.d ? -1 : 1); }
/** Els lots no es barregen entre carteres: el FIFO es calcula per cartera i després se suma. */
export const summary = (txs, day, c) => within(c, () => summed(txs.map(t => inMoney(t, c)), day));
function summed(txs, day) {
  const S = { value: 0, cost: 0, realized: 0, day: 0, prev: 0, invested: 0, flows: [], funds: {}, short: false };
  for (const p of new Set(txs.map(t => t.p))) {
    const st = replay(txs.filter(t => t.p === p));
    S.realized += st.realized; S.invested += st.invested; S.flows.push(...st.flows); S.short ||= st.short.length > 0;
    for (const f in st.pos) { const x = S.funds[f] ??= { n: 0, cost: 0, realized: 0, lots: [] }, y = st.pos[f]; x.n += y.n; x.cost += y.cost; x.realized += y.realized; x.lots.push(...y.lots); }
  }
  for (const f in S.funds) {
    const x = S.funds[f], s = prices(f), last = s.at(-1), prev = s.at(-2);
    // El que s'ha comprat després del valor anterior no ha guanyat la variació sencera: només des del preu que es va pagar.
    let fresh = 0, since = 0;
    if (prev) for (const t of txs) {
      if (t.open || t.d <= prev[0] || t.d > day) continue;
      if (t.t === 'buy' && t.f === f) { fresh += t.n; if (t.d <= last[0]) since += t.n * (quote(f, last[0]) - t.px * (t.fx || 1)); }
      else if (t.t === 'transfer' && t.to.f === f) fresh += t.to.n;
    }
    x.px = last?.[1] || 0; x.d = last?.[0]; x.value = x.n * quote(f, day); x.gain = x.value - x.cost;
    // Variació de l'últim valor liquidatiu respecte de l'anterior, només amb preus de mercat.
    const real = (cache[f]?.p?.length || 0) > 1 && prev;
    x.day = real ? Math.max(0, x.n - fresh) * (quote(f, last[0]) - quote(f, prev[0])) + (x.n > EPS ? since : 0) : 0; x.dayPct = real ? quote(f, last[0]) / quote(f, prev[0]) - 1 : null;
    S.value += x.value; S.cost += x.cost; S.day += x.day; if (real) S.prev += x.value - x.day;
  }
  // Les comissions del compte van a part, com a MyInvestor: ni al guany ni al rendiment.
  S.fees = costsOf(txs, day).reduce((a, x) => a + x.eur / fxAt(B, x.d), 0);
  // Un dividend surt de la inversió i va a la butxaca, com una venda sense participacions.
  S.divs = 0; for (const x of divsOf(txs, day)) { const v = x.eur / fxAt(B, x.d); S.divs += v; S.invested -= v; S.flows.push([x.d, v]); }
  S.gain = S.value - S.cost; S.total = S.gain + S.realized + S.divs;
  return S;
}
export const history = (txs, day, c) => within(c, () => charted(txs.map(t => inMoney(t, c)), day));
function charted(txs, day) {
  const h = merged(txs, day), cs = divsOf(txs, day).map(x => ({ d: x.d, eur: -x.eur / fxAt(B, x.d) })); if (!cs.length) return h;
  let i = 0, sum = 0; return h.map(p => { let now = 0; while (i < cs.length && cs[i].d <= p.d) now += cs[i++].eur; sum += now; return { ...p, gain: p.gain - sum, flow: p.flow + now }; });
}
function merged(txs, day) {
  const by = [...new Set(txs.map(t => t.p))].map(p => series(txs.filter(t => t.p === p), quote, day));
  if (by.length < 2) return by[0] || [];
  const ds = [...new Set(by.flatMap(s => s.map(x => x.d)))].sort(), ix = by.map(() => -1);
  return ds.map(d => { const o = { d, value: 0, cost: 0, gain: 0, flow: 0 };
    by.forEach((s, i) => { while (ix[i] + 1 < s.length && s[ix[i] + 1].d <= d) ix[i]++; const x = s[ix[i]]; if (x) { o.value += x.value; o.cost += x.cost; o.gain += x.gain; if (x.d === d) o.flow += x.flow; } }); return o; });
}

/** Guany de cada moviment. D'una compra, el d'avui del que en queda, també si s'ha traspassat a un altre fons, més el que ja se'n va cobrar. D'una venda o un traspàs, el que portava guanyat aquell dia. */
export const dealGain = (t, day, c = 'EUR') => within(c, () => gainOf(t, day, c));
function gainOf(t, day, c) {
  let g = G[c]; if (!g) { g = G[c] = {}; const all = db.txs.map(x => inMoney(x, c)); for (const p of new Set(all.map(x => x.p))) { const st = replay(all.filter(x => x.p === p)), add = (id, v) => { g[id] = (g[id] || 0) + v; };
    for (const f in st.pos) { const q = quote(f, day); for (const l of st.pos[f].lots) add(l.id, l.n * q - l.cost); }
    for (const s of st.sales) { for (const l of s.lots) add(l.id, l.gain); g['=' + s.id] = [s.gain, s.cost]; } for (const id in st.moves || {}) g['=' + id] = [st.moves[id].gain, st.moves[id].cost]; } }
  const x = g['=' + t.id]; if (x) return { gain: x[0], cost: x[1] }; t = inMoney(t, c); return { gain: g[t.id] ?? 0, cost: t.basis ?? t.n * t.px * (t.fx || 1) + (t.fee || 0) };
}
/** Posició inicial sense data real (open: true). Amb open: 'saldo' se sap què hi havia aquell dia, però no quan es va comprar. */
export const guessed = t => t.open === true;
/** Els saldos inicials, valorats a mercat el dia que comencen: així el rendiment es compta des d'aquell dia. */
export const atMarket = txs => txs.map(t => { if (t.open !== 'saldo') return t; const p = at(prices(t.f), t.d); return p ? { ...t, px: p[1], fx: fxAt(fund(t.f).ccy, t.d) } : t; });
/** Primer dia dels saldos inicials, si n'hi ha. */
export const since = txs => txs.filter(t => t.open === 'saldo').map(t => t.d).sort()[0] || null;
/** Sense les dates reals de compra, l'evolució s'estima amb les participacions d'ara i l'últim any d'històric. */
export function backdate(txs, day) {
  const open = txs.filter(guessed), firsts = open.map(t => cache[t.f]?.p?.[0]?.[0]);
  if (!open.length || firsts.some(d => !d)) return txs;
  const from = [...firsts, addDays(day, -366)].sort().at(-1); return txs.map(t => guessed(t) && t.d > from ? { ...t, d: from } : t);
}
/** Guany entre una data i avui, sense comptar les aportacions. */
export function gained(txs, from, day) {
  const h = history(backdate(atMarket(txs), day), day); if (h.length < 2) return null;
  const a = h.filter(p => p.d <= from).at(-1), b = h.at(-1); return { gain: b.gain - (a?.gain || 0), base: (a?.value || 0) + h.filter(p => p.d > (a?.d || '')).reduce((s, p) => s + Math.max(0, p.flow), 0) };
}
/** Dies des de l'última compra, si ja toca importar l'extracte: només a qui compra sovint i no té res en curs. */
/** El dia més recent, després de `told`, en què totes les inversions juntes van caure `lim` % o més.
 * Es miren els últims dies sencers, perquè cada fons publica el preu quan vol i un dia es pot acabar de completar tard. */
export function dayFall(txs, day, lim, told) {
  const h = history(txs, day);
  for (let i = h.length - 1; i > 0 && h[i].d > told && h[i].d >= addDays(day, -10); i--) { const g = h[i].gain - h[i - 1].gain, base = h[i - 1].value + Math.max(0, h[i].flow); if (base > 0 && g / base <= -lim / 100 + 1e-9) return { d: h[i].d, gain: g, v: g / base }; }
  return null;
}
/** Els percentatges de caiguda triats: `p`, tot plegat; `f`, cada fons. Un 0 vol dir sense avís. */
export const fallLimits = () => db.ui.fall || { p: 0, f: db.ui.moves === false ? 0 : 3 };
export function importDue(day) {
  const P = new Set(db.ports.filter(p => !p.pension).map(p => p.id)), l = db.txs.filter(t => P.has(t.p) && t.t === 'buy' && !t.open && !t.auto).map(t => t.d).sort(), last = l.at(-1); if (!last || db.pend.length) return 0;
  const n = Math.round((Date.parse(day) - Date.parse(last)) / 864e5), months = new Set(l.filter(d => d > addDays(last, -150)).map(d => d.slice(0, 7))); return months.size >= 3 && n > 35 && n < 200 ? n : 0;
}
