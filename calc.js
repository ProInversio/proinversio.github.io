// Valoració de les carteres amb els preus desats. El fan servir l'app i l'avís diari.
import { replay, series, mergePrices, sortTx, at } from './core.js';
import { db, cache } from './store.js';
export const fund = id => db.funds[id] || { name: '?', ccy: 'EUR' };
let P = {};
export const reset = () => { P = {}; };
export const prices = f => P[f] ??= mergePrices(cache[f]?.p, fund(f).manual, db.txs, f);
export const fxAt = (c, d) => {
  if (c === 'EUR') return 1;
  const s = cache['FX:' + c]?.p || [], v = at(s, d) || s[0]; if (v) return v[1];
  // Sense canvi de mercat, el de l'última operació en aquesta divisa.
  return sortTx(db.txs).filter(t => t.fx && fund(t.f).ccy === c).at(-1)?.fx || 1;
};
export const quote = (f, d) => { const p = at(prices(f), d) || prices(f)[0]; return p ? p[1] * fxAt(fund(f).ccy, d) : 0; };

/** Els lots no es barregen entre carteres: el FIFO es calcula per cartera i després se suma. */
export function summary(txs, day) {
  const S = { value: 0, cost: 0, realized: 0, day: 0, prev: 0, invested: 0, flows: [], funds: {}, short: false };
  for (const p of new Set(txs.map(t => t.p))) {
    const st = replay(txs.filter(t => t.p === p));
    S.realized += st.realized; S.invested += st.invested; S.flows.push(...st.flows); S.short ||= st.short.length > 0;
    for (const f in st.pos) { const x = S.funds[f] ??= { n: 0, cost: 0, realized: 0 }, y = st.pos[f]; x.n += y.n; x.cost += y.cost; x.realized += y.realized; }
  }
  for (const f in S.funds) {
    const x = S.funds[f], s = prices(f), last = s.at(-1), prev = s.at(-2);
    x.px = last?.[1] || 0; x.d = last?.[0]; x.value = x.n * quote(f, day); x.gain = x.value - x.cost;
    // Variació de l'últim valor liquidatiu respecte de l'anterior, només amb preus de mercat.
    const real = (cache[f]?.p?.length || 0) > 1 && prev;
    x.day = real ? x.n * (quote(f, last[0]) - quote(f, prev[0])) : 0; x.dayPct = real ? quote(f, last[0]) / quote(f, prev[0]) - 1 : null;
    S.value += x.value; S.cost += x.cost; S.day += x.day; if (real) S.prev += x.value - x.day;
  }
  S.gain = S.value - S.cost; S.total = S.gain + S.realized;
  return S;
}
export function history(txs, day) {
  const by = [...new Set(txs.map(t => t.p))].map(p => series(txs.filter(t => t.p === p), quote, day));
  if (by.length < 2) return by[0] || [];
  const ds = [...new Set(by.flatMap(s => s.map(x => x.d)))].sort(), ix = by.map(() => -1);
  return ds.map(d => { const o = { d, value: 0, cost: 0, gain: 0 };
    by.forEach((s, i) => { while (ix[i] + 1 < s.length && s[ix[i] + 1].d <= d) ix[i]++; const x = s[ix[i]]; if (x) { o.value += x.value; o.cost += x.cost; o.gain += x.gain; } }); return o; });
}
