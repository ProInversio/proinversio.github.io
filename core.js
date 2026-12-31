// Càlculs purs (sense DOM): posicions FIFO, traspassos, sèries, TIR i importació.
export const EPS = 1e-6;
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

/** Imports en euros escrits a mà: «1.000» són mil, no un. */
export const parseEur = s => typeof s === 'string' && /^\s*-?\d{1,3}(\.\d{3})+\s*€?\s*$/.test(s) ? Number(s.replace(/[^\d-]/g, '')) : parseNum(s);
/** Accepta "1.234,56", "1,234.56", "13.111" i "13,111". Una sola coma és decimal, tret que commaThousands. */
export function parseNum(s, commaThousands = false) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').replace(/[^\d.,\-]/g, '');
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = commaThousands ? s.replace(/,/g, '') : s.replace(',', '.');
  return s === '' || s === '-' ? NaN : Number(s);
}

/** Un preu escrit "95.000" pot ser 95 o 95 mil: es tria el que s'assembla més al preu que ja se sap. */
export function parsePrice(s, ref) {
  const a = parseNum(s), b = parseEur(s); if (a === b || !(a > 0) || !(ref > 0)) return a;
  return Math.abs(Math.log(b / ref)) < Math.abs(Math.log(a / ref)) ? b : a;
}

const ORDER = { buy: 0, transfer: 1, sell: 2 };
export const sortTx = txs => txs.map((t, i) => [t, i])
  .sort(([a, i], [b, j]) => a.d < b.d ? -1 : a.d > b.d ? 1 : ORDER[a.t] - ORDER[b.t] || i - j).map(x => x[0]);

export const newState = () => ({ pos: {}, realized: 0, invested: 0, flows: [], short: [], sales: [] });
const position = (st, f) => st.pos[f] ??= { lots: [], n: 0, cost: 0, realized: 0 };

function takeLots(st, t) {
  const p = position(st, t.f), out = [];
  let left = t.n;
  if (left > p.n + 1e-4) st.short.push(t.id);
  while (left > EPS && p.lots.length) {
    const l = p.lots[0], q = Math.min(l.n, left), c = l.cost * q / l.n;
    out.push({ n: q, cost: c, d: l.d, fx: l.fx, id: l.id });
    l.n -= q; l.cost -= c; left -= q; p.n -= q; p.cost -= c;
    if (l.n <= EPS) p.lots.shift();
  }
  if (!p.lots.length) { p.n = 0; p.cost = 0; }
  return out;
}

export function applyTx(st, t) {
  const fx = t.fx || 1, fee = t.fee || 0;
  if (t.t === 'buy') {
    const p = position(st, t.f), cost = t.n * t.px * fx + fee;
    // Un fons que arriba traspassat d'una altra banda (`basis`) conserva el que va costar, però al rendiment hi entra pel que valia aquell dia.
    const own = t.basis ?? cost; p.lots.push({ n: t.n, cost: own, d: t.d, fx, id: t.id }); p.n += t.n; p.cost += own;
    st.invested += cost; st.flows.push([t.d, -cost]);
  } else if (t.t === 'sell') {
    const p = position(st, t.f), lots = takeLots(st, t);
    const sold = lots.reduce((a, l) => a + l.n, 0), cost = lots.reduce((a, l) => a + l.cost, 0);
    const got = sold * t.px * fx - fee;
    p.realized += got - cost; st.realized += got - cost;
    st.sales.push({ id: t.id, d: t.d, f: t.f, n: sold, got, cost, gain: got - cost, lots: lots.map(l => ({ id: l.id, gain: sold ? got * l.n / sold - l.cost : 0 })) });
    st.invested -= got; st.flows.push([t.d, got]);
  } else if (t.t === 'transfer') {
    // Traspàs entre fons: es conserven el cost i la data d'origen de cada lot.
    const lots = takeLots(st, t), out = lots.reduce((a, l) => a + l.n, 0);
    const q = position(st, t.to.f), was = lots.reduce((a, l) => a + l.cost, 0); (st.moves ??= {})[t.id] = { cost: was, gain: out * t.px * fx - was };
    if (out > EPS) for (const l of lots) {
      const n = t.to.n * l.n / out;
      q.lots.push({ n, cost: l.cost, d: l.d, fx: t.to.fx, id: l.id }); q.n += n; q.cost += l.cost;
    }
    q.lots.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  }
  return st;
}
export const replay = (txs, until = '9999') => sortTx(txs).filter(t => t.d <= until).reduce(applyTx, newState());

/** Últim valor amb data <= d dins [[data, valor]…] ordenat. */
export function at(series, d) {
  let lo = 0, hi = series.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (series[m][0] <= d) lo = m + 1; else hi = m; }
  return lo ? series[lo - 1] : null;
}

/** Afegeix els valors acabats de baixar als desats. Si la font ja no dona un dia que tenia un valor impossible, s'oblida. */
export function freshen(old, got, from) {
  const good = got.filter(p => p[1] > 0), days = new Set(good.map(p => p[0])), m = new Map(old.filter(([d, v]) => {
    if (d < from || days.has(d) || !good.length) return true;
    const near = (at(good, d) || good[0])[1]; return v < near * 1.5 && v > near / 1.5;
  }));
  for (const [d, v] of good) m.set(d, v); return [...m].sort((a, b) => a[0] < b[0] ? -1 : 1);
}
/** Preus d'un fons: mercat + manuals; on no n'hi ha, els de les pròpies operacions. */
export function mergePrices(market = [], manual = [], txs = [], f) {
  const m = new Map();
  for (const t of txs) {
    if (t.f === f && t.px) m.set(t.d, t.px);
    if (t.to?.f === f && t.to.px) m.set(t.d, t.to.px);
  }
  if (market.length) for (const d of m.keys()) if (d >= market[0][0]) m.delete(d);
  for (const [d, v] of manual) m.set(d, v);
  for (const [d, v] of market) m.set(d, v);
  return [...m].sort((a, b) => a[0] < b[0] ? -1 : 1);
}

/** Sèrie diària {d, value, cost, gain} — gain inclou el que ja s'ha realitzat. */
export function series(txs, quote, to) {
  const list = sortTx(txs); if (!list.length) return [];
  const st = newState(), out = []; let i = 0;
  for (let d = list[0].d; d <= to; d = addDays(d, 1)) {
    let moved = false; const before = st.invested;
    while (i < list.length && list[i].d <= d) { applyTx(st, list[i++]); moved = true; }
    const wd = new Date(d + 'T12:00:00Z').getUTCDay();
    if ((wd === 0 || wd === 6) && !moved && d !== to) continue;
    let value = 0, cost = 0;
    for (const f in st.pos) { const p = st.pos[f]; if (p.n > EPS) { value += p.n * quote(f, d); cost += p.cost; } }
    out.push({ d, value, cost, gain: value - cost + st.realized, flow: st.invested - before });
  }
  return out;
}

/** Rendiment anual ponderat pels diners (TIR). null si no es pot calcular. */
export function xirr(flows) {
  if (!flows.some(f => f[1] < 0) || !flows.some(f => f[1] > 0)) return null;
  const t0 = flows.reduce((a, f) => f[0] < a ? f[0] : a, flows[0][0]);
  const npv = r => flows.reduce((a, [d, v]) => a + v / (1 + r) ** (days(t0, d) / 365), 0);
  let lo = -0.9999, hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (npv(lo) * npv(m) <= 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

export function cells(text) {
  if (text.includes('\t')) return text.split(/\r?\n/).map(l => l.split('\t').map(c => c.trim()));
  const semi = (text.match(/;/g) || []).length > (text.match(/,/g) || []).length;
  return text.split(/\r?\n/).map(l => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') { if (q && l[i + 1] === '"') { cur += c; i++; } else q = !q; }
      else if (!q && c === (semi ? ';' : ',')) { out.push(cur.trim()); cur = ''; } else cur += c;
    }
    return [...out, cur.trim()];
  });
}

/** Llegeix la taula "Transactions" d'Investing, enganxada o en CSV. */
export function parseImport(text) {
  const rows = cells(text), raw = [];
  const SYM = /^(0P[0-9A-Z]{8}|[A-Z]{2}[0-9A-Z]{9}\d)$/, DATE = /^(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4})$/;
  const TYPE = /^(buy|sell|compra|venda|venta)$/i;
  let head = null;
  const find = (r, re) => r.findIndex(c => re.test(c));
  for (const r of rows) {
    if (find(r, /date|data|fecha/i) >= 0 && find(r, /amount|quantit|cantidad|particip/i) >= 0) {
      head = { date: find(r, /date|data|fecha/i), name: find(r, /^(name|nom|nombre)/i), n: find(r, /amount|quantit|cantidad|particip/i), px: find(r, /open price|^price|preu|precio/i) };
      continue;
    }
    const s = find(r, SYM), d = find(r, DATE), t = find(r, TYPE);
    if (s < 0 || d < 0) continue;
    const next = Math.max(d, t) + 1;
    const aligned = head && head.date === d && head.n >= 0 && head.px >= 0 && r[head.n] && r[head.px];
    raw.push({ sym: r[s], date: r[d], type: t >= 0 && /^(s|v)/i.test(r[t]) ? 'sell' : 'buy',
      n: aligned ? r[head.n] : r[next], px: aligned ? r[head.px] : r[next + 1],
      name: (r[head?.name >= 0 ? head.name : s - 1] || '').trim() });
  }
  const dots = raw.some(r => /\.\d+$/.test(r.px) || /\.\d+$/.test(r.n));
  const parts = raw.map(r => r.date.match(DATE).slice(1).map(Number));
  const dayFirst = parts.some(p => p[0] > 12 && p[0] < 32);
  const out = raw.map((r, i) => {
    let [a, b, c] = parts[i];
    const [y, m, d] = a > 31 ? [a, b, c] : dayFirst ? [c, b, a] : [c, a, b];
    return { sym: r.sym, name: r.name, t: r.type, d: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      n: parseNum(r.n, dots), px: parseNum(r.px, dots) };
  });
  return { rows: out.filter(r => r.n > 0 && r.px > 0 && !isNaN(Date.parse(r.d))),
    bad: out.filter(r => !(r.n > 0 && r.px > 0) || isNaN(Date.parse(r.d))).length, dayFirst };
}

/** Què hauria passat posant els mateixos diners, els mateixos dies, a l'índex. */
export function versus(flows, index, ds) {
  if (!index?.length || !flows.length) return null;
  const list = [...flows].sort((a, b) => a[0] < b[0] ? -1 : 1), px = d => (at(index, d) || index[0])[1];
  if (index[0][0] > addDays(list[0][0], 7)) return null;
  let i = 0, u = 0, put = 0; const out = new Map();
  for (const d of ds) {
    while (i < list.length && list[i][0] <= d) { const [fd, v] = list[i++]; u -= v / px(fd); put -= v; }
    out.set(d, u * px(d) - put);
  }
  return out;
}

/** Pesos objectiu (en %): quant falta (+) o sobra (−) a cada fons, comptant una aportació nova. */
export function rebalance(values, targets, extra = 0) {
  const sum = Object.values(targets).reduce((a, b) => a + b, 0); if (!(sum > 0)) return [];
  const ids = [...new Set([...Object.keys(values), ...Object.keys(targets)])], now = ids.reduce((a, f) => a + (values[f] || 0), 0), total = now + extra;
  const rows = ids.map(f => ({ f, target: (targets[f] || 0) / sum, now: now ? (values[f] || 0) / now : 0, diff: (targets[f] || 0) / sum * total - (values[f] || 0) }));
  if (extra > 0) { // Només compres: es reparteix l'aportació entre els que van curts.
    const need = rows.reduce((a, r) => a + Math.max(0, r.diff), 0);
    for (const r of rows) r.diff = need ? Math.max(0, r.diff) * extra / need : 0;
  }
  return rows.sort((a, b) => b.target - a.target);
}

/** Dates d'una aportació mensual que encara no s'han registrat. */
export function due(rule, today) {
  const out = []; let [y, m] = rule.from.split('-').map(Number);
  for (;;) {
    const d = `${y}-${String(m).padStart(2, '0')}-${String(rule.day).padStart(2, '0')}`; if (d > today) return out;
    if (d >= rule.from && d > (rule.last || '')) out.push(d);
    if (++m > 12) { m = 1; y++; }
  }
}
export const REGIONS = ['Estats Units', 'Europa', 'Japó', 'Pacífic', 'Emergents', 'Global', 'Altres', 'Cripto', 'Or'];
export const isCrypto = f => /^[A-Z0-9]+-(EUR|USD)$/.test(f?.symbol || '');
export function guessRegion(n) {
  for (const [re, r] of [[/bitcoin|ethereum|cr[iy]pto/i, 7], [/\bor\b|\bgold\b(?!man)/i, 8], [/emerg/i, 2 + 2], [/pac[ií]fic/i, 3], [/japan|jap[oó]/i, 2], [/world|global|acwi|mund/i, 5], [/euro(pe|pa|zone|zona| ?stoxx)|emu\b/i, 1], [/\bu\.?s\.?\b|s&p|500|usa|america/i, 0]]) if (re.test(n)) return REGIONS[r];
  return 'Altres';
}

/** Fusiona dues còpies registre a registre: guanya la modificació més nova. */
export function mergeStates(a, b) {
  const out = { rec: {}, st: {} };
  for (const k of new Set([...Object.keys(a.st), ...Object.keys(b.st)])) {
    const w = (a.st[k] || 0) >= (b.st[k] || 0) ? a : b; out.st[k] = w.st[k]; if (k in w.rec) out.rec[k] = w.rec[k];
  }
  return out;
}

/** Compra o venda en una altra moneda: del total (comissió inclosa), els euros i la quantitat en surten el canvi i el preu. */
export function paidDeal({ sell, n, gross, eur, fee = 0 }) {
  const s = sell ? -1 : 1; if (!(n > 0 && gross > 0 && eur > 0 && fee >= 0 && gross - s * fee > 0)) return null;
  const fx = eur / gross, f = +(fee * fx).toFixed(2); // n × px ± comissió torna a donar els euros exactes
  return { fx, fee: f, px: (eur - s * f) / n, paid: (gross - s * fee) / n };
}
