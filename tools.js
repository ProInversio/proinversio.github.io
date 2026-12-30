// Càlculs d'anàlisi (sense DOM): rendiment, risc, impostos, projeccions, alertes i lectura de captures.
import { at, addDays, parseNum, replay, EPS } from './core.js';
const dayNum = d => Date.parse(d) / 864e5;

/** Creixement anual net d'un compte a interès fix. TIN: es cobra cada mes. Amb retenció, cada pagament entra amb un 19 % menys. */
export const WITHHELD = .19;
export function netRate(pc, how, held) { const r = pc / 100, m = how === 'TIN' ? r / 12 : (1 + r) ** (1 / 12) - 1; return (1 + m * (held ? 1 - WITHHELD : 1)) ** 12 - 1; }
/** Un saldo és [data, import, creixement anual, sostre, creixement del que passa del sostre]. */
const grown = ([d, v, e, cap, e2], to) => {
  let n = Math.max(0, Math.round((Date.parse(to) - Date.parse(d)) / 864e5)); if (!(cap >= 0) || cap == null || !e) return v * (1 + (e || 0)) ** (n / 365);
  for (; n > 0; n -= 30) { const y = Math.min(30, n) / 365; v += Math.min(v, cap) * ((1 + e) ** y - 1) + Math.max(0, v - cap) * ((1 + (e2 || 0)) ** y - 1); } return v;
};
/** El que es desa a cada saldo per saber com creix: [] si no té interès. */
export const growth4 = ({ rate, how, held, cap, rest }) => rate > 0 ? [netRate(rate, how, held !== false), ...(cap > 0 ? [cap, rest > 0 ? netRate(rest, how, held !== false) : 0] : [])] : [];
/** Interessos que donaria un any el saldo que hi ha un dia. */
export function yearly(bal, d) { const b = at(bal, d); if (!b?.[2]) return 0; const v = grown(b, d); return grown([d, v, ...b.slice(2)], addDays(d, 365)) - v; }
/**
 * Aplica el que ja ha vençut: un interès nou a partir d'una data (`next`: { d, rate }) o un dipòsit que s'acaba (`end`).
 * Torna el mateix compte si no hi ha res a fer.
 */
export function rollAccount(a, day) {
  const turn = (x, d, g) => { const v = cents(balanceAt(x.bal, d)); return [...x.bal.filter(b => b[0] < d), [d, v, ...g], ...x.bal.filter(b => b[0] > d).map(b => [b[0], b[1], ...g])]; };
  if (a.next && a.next.d <= day && a.next.d >= a.bal[0][0]) { const { next, cap, rest, ...o } = a, n = { ...o, rate: next.rate }; if (!next.rate) delete n.rate; a = { ...n, bal: turn(a, next.d, growth4(n)) }; }
  if (a.end && a.end <= day && a.rate && a.end >= a.bal[0][0]) { const { rate, end, next, cap, rest, ...o } = a; a = { ...o, ended: end, was: rate, bal: turn(a, end, []) }; }
  return a;
}
/**
 * Què ha passat en un compte: ingressos, retirades i interessos de cada mes, del més nou al més vell.
 * paid: interessos que el banc ha pagat de debò, [[data, cobrat, previst]].
 */
export function accountLog(bal, day, paid = []) {
  const out = [], put = (d, k, v) => { if (Math.abs(v) >= .005) out.push({ d, k, v: cents(v) }); }; put(bal[0][0], 'start', bal[0][1]);
  const fixed = Object.fromEntries(paid.map(([d, got, thought]) => [d, got - thought])), months = {};
  bal.forEach((b, i) => {
    if (b[0] > day) return; if (i) put(b[0], 'move', b[1] - grown(bal[i - 1], b[0]) - (fixed[b[0]] || 0));
    const end = bal[i + 1]?.[0] <= day ? bal[i + 1][0] : day; let v = b[1];
    for (let d = b[0]; d < end;) { const last = addDays(`${d.slice(0, 8)}01`, 31).slice(0, 8) + '01', to = last < end ? last : end, w = grown(b, to); months[d.slice(0, 7)] = (months[d.slice(0, 7)] || 0) + w - v; v = w; d = to; }
  });
  for (const m in months) put(m === day.slice(0, 7) ? day : addDays(addDays(m + '-01', 31).slice(0, 8) + '01', -1), 'interest', months[m]);
  for (const d in fixed) put(d, 'fix', fixed[d]);
  return out.filter(x => Math.abs(x.v) >= .01).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
}
/** Interessos previstos des de l'últim cobrament (o des del principi) fins a un dia. */
export const accrued = (bal, from, day) => interest(bal, day) - (from ? interest(bal, from) : 0);
/** Saldo d'un compte un dia: l'últim que vas posar ([data, import, creixement anual]) més els interessos des de llavors. */
export function balanceAt(bal, d) { const b = at(bal, d); return b ? grown(b, d) : 0; }
/** Fins a la versió 25, posar l'interès amb una data anterior deixava els saldos posteriors sense créixer. Torna el compte arreglat, o el mateix si estava bé. */
export function mendRate(a) {
  if (!(a.rate > 0) || a.bal.at(-1)?.[2]) return a;
  const e = growth4(a), last = a.bal.findLastIndex(b => b[2]);
  return { ...a, bal: a.bal.map((b, i) => i > last ? [b[0], b[1], ...e] : b) };
}
/** Suma (o resta) un import un dia concret i arrossega el canvi als saldos posteriors. */
export function moveCash(bal, day, amount) {
  const d = day < bal[0][0] ? bal[0][0] : day, r = at(bal, d).slice(2);
  return [...bal.filter(b => b[0] < d), [d, cents(balanceAt(bal, d) + amount), ...r], ...bal.filter(b => b[0] > d).map(([x, v, ...e]) => [x, cents(v + amount), ...e])];
}
/** Passa a un compte els diners que s'han anat posant en un altre. */
export const joinCash = (into, from) => from.reduce((bal, b, i) => moveCash(bal, b[0], b[1] - balanceAt(from.slice(0, i), b[0])), into);
/** Ajunta `from` dins d'`into`. Si només `from` tenia interès, el compte resultant el conserva des d'aquell dia. */
export function joinAccount(into, from) {
  const bal = joinCash(into.bal, from.bal); if (into.rate || !from.rate) return { ...into, bal };
  const { rate, how, held, cap, rest } = from, d = from.bal.find(b => b[2])?.[0] || from.bal[0][0], e = growth4(from);
  return { ...into, rate, how, held, ...(cap && { cap, rest }), bal: bal.map(b => b[0] >= d ? [b[0], b[1], ...e] : b) };
}
/** Valor d'un habitatge: el que vas posar, mogut amb l'índex de preus ([final de trimestre, índex]) des d'aquell trimestre. */
export function houseAt(bal, idx, d) {
  const b = at(bal, d); if (!b) return 0; if (!idx?.length) return b[1];
  const m = +b[0].slice(5, 7), end = `${b[0].slice(0, 4)}-${['03-31', '06-30', '09-30', '12-31'][Math.ceil(m / 3) - 1]}`, from = at(idx, end), to = at(idx, d);
  return from && to && to[0] > from[0] ? b[1] * to[1] / from[1] : b[1];
}
/* Préstecs: saldos ([data, pendent després de la quota]), interès nominal anual en % i quota el dia `day` de cada mes. */
const nextPay = (d, day) => { let y = +d.slice(0, 4), m = +d.slice(5, 7); for (;;) { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(), p = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`; if (p > d) return p; if (++m > 12) { m = 1; y++; } } };
const cents = v => Math.round(v * 100 + 1e-7) / 100;
/** Condicions d'una quota: si n'han canviat, `was` guarda les d'abans com a [fins al dia, interès, quota]. */
const terms = (l, d) => { const w = l.was?.find(x => d <= x[0]); return w ? { rate: w[1], pay: w[2] } : l; };
const pay = (l, left, d) => { const t = d ? terms(l, d) : l, i = cents(left * t.rate / 1200); return { i, q: t.pay, left: Math.max(0, cents(left + i - t.pay)) }; };
export function loanAt(l, d) {
  const b = at(l.bal, d); if (!b) return 0; let left = b[1];
  for (let p = nextPay(b[0], l.day); p <= d && left > 0; p = nextPay(p, l.day)) left = pay(l, left, p).left;
  return left;
}
/** Els saldos d'abans d'un dia, quota a quota: així un interès o una quota nous no canvien el que ja havia passat. */
export function loanPast(l, d) {
  const out = l.bal.filter(b => b[0] < d).slice(0, 1); if (!out.length) return out;
  for (let p = nextPay(out[0][0], l.day); p < d; p = nextPay(p, l.day)) out.push([p, loanAt(l, p)]);
  for (const b of l.bal) if (b[0] < d && !out.some(x => x[0] === b[0])) out.push(b);
  return out.sort((a, b) => a[0] < b[0] ? -1 : 1);
}
/** Què en queda des d'avui: última quota, interessos i saldo després de cada pagament. null si la quota no cobreix els interessos. */
export function loanPlan(l, d, extra = 0) {
  let left = Math.max(0, cents(loanAt(l, d) - extra)), interest = 0, p = d; const pts = [[d, left]];
  if (left > 0 && !(l.pay > cents(left * l.rate / 1200))) return null;
  while (left > 0 && pts.length < 1200) { p = nextPay(p, l.day); const x = pay(l, left); interest += x.i; left = x.left; pts.push([p, left]); }
  return left > 0 ? null : { end: p, interest, n: pts.length - 1, pts };
}
/**
 * Quadre d'amortització sencer: { d, pay, i, c, left, past }. Si un saldo posat a mà no surt de la quota, la fila porta `set` i no en sabem els interessos.
 * null si la quota no cobreix els interessos.
 */
export function loanTable(l, day) {
  let [d, left] = l.bal[0], k = 1; const rows = [];
  while (rows.length < 1500) {
    const b = l.bal[k], p = nextPay(d, l.day), x = pay(l, left, p);
    if (b && (b[0] < p || (b[0] === p && b[1] !== x.left))) { if (b[1] !== left) rows.push({ ...(l.extra?.some(e => e.d === b[0]) && { extra: true }), d: b[0], c: cents(left - b[1]), left: b[1], past: b[0] <= day, set: true }); [d, left] = b; k++; continue; }
    if (b?.[0] === p) k++;
    if (left <= 0) { if (!b) break; d = p; continue; }
    if (!(x.q > x.i)) return null;
    rows.push({ d: p, pay: cents(Math.min(x.q, left + x.i)), i: x.i, c: cents(left - x.left), left: x.left, past: p <= day }); d = p; left = x.left;
  }
  return rows;
}
/**
 * Patrimoni net dia a dia. h: històric de les inversions; parts: [{ k, name, from, at(d) }], amb els préstecs en negatiu.
 * whole: dia que s'hi va afegir l'última peça gran (la casa, la hipoteca…). Abans, el total no es pot comparar amb el d'ara.
 */
export function netPoints(h, parts, to) {
  const from = [h[0]?.d, ...parts.map(p => p.from)].filter(d => d && d <= to).sort()[0], pts = [], news = {}; if (!from) return { pts, news, whole: null };
  const step = Math.max(1, Math.ceil((dayNum(to) - dayNum(from)) / 800)), days = new Set([to]); for (let d = from; d < to; d = addDays(d, step)) days.add(d);
  for (const p of parts) if (p.from <= to) { days.add(p.from); (news[p.from] ??= []).push(p.name); }
  let i = -1; for (const d of [...days].sort()) {
    while (h[i + 1]?.d <= d) i++;
    const o = { d, inv: h[i]?.value || 0, gain: h[i]?.gain || 0, cash: 0, home: 0, thing: 0, loan: 0 }; for (const p of parts) if (p.from <= d) o[p.k] += p.at(d);
    o.v = o.inv + o.cash + o.home + o.thing + o.loan; pts.push(o);
  }
  const big = p => { const o = pts.find(x => x.d === p.from); return o && Math.abs(p.at(p.from)) > .2 * (o.inv + o.cash + o.home); };
  return { pts, news, whole: parts.filter(big).map(p => p.from).sort().at(-1) || from };
}
/** Quota que acaba un deute en n mesos. */
export const quota = (left, rate, n) => { const r = rate / 1200; return Math.ceil((r ? left * r / (1 - (1 + r) ** -n) : left / n) * 100 - 1e-6) / 100; };
/** Valor d'un bé que en perd una part cada any (`down`, en %). */
export const goodAt = (g, d) => d < g.d ? 0 : g.eur * (1 - (g.down || 0) / 100) ** ((dayNum(d) - dayNum(g.d)) / 365);
const addMonths = (d, n) => { const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n, last = new Date(Date.UTC(y, m + 1, 0)); return `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(+d.slice(8), last.getUTCDate())).padStart(2, '0')}`; };
/** Aplica les revisions vençudes d'un préstec variable (`var`: { plus, months, ref, next }). euribor: [['AAAA-MM', %]…]. Torna el mateix préstec si no n'hi ha cap o encara no se sap l'euríbor. */
export function reviewLoan(l, euribor, day) {
  while (l.var?.next <= day) {
    const { plus, months, ref, next } = l.var, m = addMonths(next.slice(0, 7) + '-01', -ref).slice(0, 7), e = euribor.find(x => x[0] === m), left = loanAt(l, next), p = loanPlan(l, next), v = { ...l.var, next: addMonths(next, months) };
    if (!(left > 0)) return { ...l, var: { ...v, next: '9999-12-31' } }; if (!e || !p) return l;
    const rate = Math.max(0, +(e[1] + plus).toFixed(3)); l = { ...l, was: [...(l.was || []).filter(w => w[0] < next), [next, l.rate, l.pay]], rate, pay: quota(left, rate, p.n), var: v, seen: { d: next, rate, from: l.rate, pay: quota(left, rate, p.n), old: l.pay } };
  }
  return l;
}
/** Què s'ha de pagar entre dos dies, amb les quotes, les despeses amb data, les aportacions i els venciments. */
export function payments(db, from, to, label = f => f) {
  const out = [];
  for (const l of db.loans) { const p = loanPlan(l, from); if (p) p.pts.slice(1).forEach(([d], i) => { if (d <= to) out.push({ d, k: 'loan', name: l.name, eur: i === p.n - 1 ? cents(p.pts[i][1] * (1 + l.rate / 1200)) : l.pay }); }); if (l.var && l.var.next >= from && l.var.next <= to) out.push({ d: l.var.next, k: 'review', name: l.name }); }
  for (const b of db.bills) if (b.on) for (let i = 0; i < 400; i++) { const d = addMonths(b.on, i * b.every); if (d > to) break; if (d >= from) out.push({ d, k: 'bill', name: b.name, eur: b.eur }); }
  for (const r of db.rules) for (let m = from.slice(0, 7) + '-01'; m <= to; m = addMonths(m, 1)) { const d = addMonths(m.slice(0, 8) + '31', 0); const x = `${m.slice(0, 8)}${String(Math.min(r.day, +d.slice(8) || 28)).padStart(2, '0')}`; if (x >= from && x <= to && x >= r.from) out.push({ d: x, k: 'rule', name: label(r.f), eur: r.eur }); }
  for (const a of db.accounts) if (a.end >= from && a.end <= to) out.push({ d: a.end, k: 'end', name: a.name });
  return out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
/** Canviar un préstec per un altre a `rate` % i `n` quotes, amb unes despeses `cost` i `link` euros l'any de més. */
export function switchLoan(l, d, rate, n, cost, link = 0) {
  const now = loanPlan(l, d), left = loanAt(l, d), pay2 = quota(left, rate, n), x = { ...l, was: undefined, rate, pay: pay2, bal: [[d, left]] }, next = loanPlan(x, d), extra = link * next.n / 12, a = [], b = []; const run = (o, m, acc) => { let v = left; for (let i = 0; i < m; i++) { const q = pay(o, v); acc.push(q.i); v = q.left; } };
  run({ ...l, was: undefined }, now.n, a); run(x, next.n, b); let gain = 0, back = cost > 0 ? null : 0; for (let i = 0; i < Math.max(a.length, b.length) && back == null; i++) { gain += (a[i] || 0) - (b[i] || 0) - (i < b.length ? link / 12 : 0); if (gain >= cost) back = i + 1; }
  const save = now.interest - next.interest - extra - cost; if (save < 0) back = null; return { save, pay: pay2, now: now.interest, next: next.interest, cost, link: extra, months: next.n - now.n, back, when: back ? addMonths(d, back) : null };
}
/** Avança diners un dia: amb mode 'less' baixa la quota i s'acaba igual; amb 'soon' es manté i s'acaba abans. Torna { loan, before, after } o null si no es pot. */
export function advance(l, d, eur, mode) {
  const left = loanAt(l, d), before = loanPlan(l, d); if (!before || !(eur > 0) || eur > left || d < l.bal.at(-1)[0]) return null;
  const rest = cents(left - eur), x = { ...l, bal: [...l.bal.filter(b => b[0] < d), [d, rest]], extra: [...(l.extra || []), { d, eur, mode, pay: l.pay }] };
  if (mode === 'less' && rest > 0) { x.was = [...(l.was || []), [d, l.rate, l.pay]]; x.pay = Math.min(l.pay, quota(rest, l.rate, before.n)); }
  return { loan: x, before, after: loanPlan(x, d) };
}
/**
 * Avançar `eur` d'un préstec o deixar-los en un compte que creix `net` l'any. Es compara el que tindries el dia que s'hauria acabat el préstec:
 * si l'acabes abans, les quotes que ja no pagues també van al compte.
 */
export function advanceOrSave(l, d, eur, net) {
  const a = loanPlan(l, d), b = loanPlan(l, d, eur); if (!a || !b) return null; const grow = (v, from) => v * (1 + net) ** ((dayNum(a.end) - dayNum(from)) / 365);
  let saved = 0; const n = b.pts.length; for (let i = 1; i < a.pts.length; i++) { const [p] = a.pts[i], x = pay(l, a.pts[i - 1][1]), due = cents(Math.min(l.pay, a.pts[i - 1][1] + x.i)), y = i < n ? cents(Math.min(l.pay, b.pts[i - 1][1] + pay(l, b.pts[i - 1][1]).i)) : 0; saved += grow(due - y, p); }
  return { interest: a.interest - b.interest, months: a.n - b.n, end: a.end, pay: saved, keep: grow(eur, d) };
}
/** Interessos acumulats fins a un dia, sumant cada tram entre saldos. */
export const interest = (bal, d) => bal.reduce((s, b, i) => b[0] > d ? s : s + grown(b, bal[i + 1]?.[0] < d ? bal[i + 1][0] : d) - b[1], 0);

/** Índex de rendiment (base 100) descomptant aportacions i retirades. */
export function growth(pts) {
  let v = 100, prev = null; const out = [];
  for (const p of pts) {
    const f = p.flow || 0;
    // Si entra molt més del que hi havia, una petita diferència de preu o de comissió semblaria un salt enorme.
    const big = f > prev && Math.abs((p.value - f) / prev - 1) > .12;
    if (prev > EPS) v *= big ? p.value / (prev + f) : (p.value - f) / prev; else if (f > EPS && p.value > EPS) v *= p.value / f;
    out.push([p.d, v]); prev = p.value;
  }
  return out;
}
/** {any: {m: [12], total}} a partir d'un índex. El primer mes compta des del primer dia. */
export function byMonth(idx) {
  const out = {}; if (idx.length < 2) return out;
  let prev = idx[0][1], yPrev = idx[0][1];
  idx.forEach(([d, v], i) => {
    const next = idx[i + 1]?.[0]; if (next && next.slice(0, 7) === d.slice(0, 7)) return;
    const y = d.slice(0, 4), o = out[y] ??= { m: Array(12).fill(null), total: 0 };
    o.m[+d.slice(5, 7) - 1] = v / prev - 1; prev = v; o.total = v / yPrev - 1;
    if (!next || next.slice(0, 4) !== y) yPrev = v;
  });
  return out;
}
export function drawdown(idx) {
  let peak = null, worst = { dd: 0 }; const curve = [];
  for (const [d, v] of idx) {
    if (!peak || v >= peak[1]) { if (worst.dd < 0 && !worst.back && v >= worst.pv) worst.back = d; peak = [d, v]; }
    const dd = v / peak[1] - 1; curve.push({ d, dd });
    if (dd < worst.dd - 1e-12) worst = { dd, from: peak[0], pv: peak[1], low: d, back: null };
  }
  if (worst.from) { worst.fall = dayNum(worst.low) - dayNum(worst.from); worst.rec = worst.back ? dayNum(worst.back) - dayNum(worst.low) : null; }
  return { worst, curve, now: curve.at(-1)?.dd || 0 };
}
/** Volatilitat anualitzada de l'últim any, o null amb menys de 60 dies. */
export function volatility(s, today) {
  const p = s.filter(x => x[0] >= addDays(today, -366)), r = []; for (let i = 1; i < p.length; i++) r.push(Math.log(p[i][1] / p[i - 1][1]));
  if (r.length < 60) return null; const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1) * (r.length / (dayNum(p.at(-1)[0]) - dayNum(p[0][0])) > .8 ? 365 : 252)); // la cripto té preu cada dia
}
export const volWord = v => v < .03 ? 'Molt tranquil' : v < .08 ? 'Tranquil' : v < .14 ? 'Moviment moderat' : v < .2 ? 'Es mou força' : 'Es mou molt';
/** Semblança de dos fons (correlació de rendiments setmanals de l'últim any). */
export function similarity(a, b, today) {
  const x = [], y = []; let pa, pb;
  for (let d = addDays(today, -371); d <= today; d = addDays(d, 7)) {
    const qa = at(a, d), qb = at(b, d); if (!qa || !qb) { pa = pb = null; continue; }
    if (pa) { x.push(qa[1] / pa - 1); y.push(qb[1] / pb - 1); } pa = qa[1]; pb = qb[1];
  }
  if (x.length < 26) return null; const mean = v => v.reduce((p, c) => p + c, 0) / v.length, mx = mean(x), my = mean(y);
  let sxy = 0, sx = 0, sy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sx += (v - mx) ** 2; sy += (y[i] - my) ** 2; });
  return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
}
/** Sèries reescalades a 100 des de la primera data comuna. */
export function rebase(list, from) {
  const start = [from, ...list.map(s => s[0]?.[0] || '9999')].sort().at(-1), ds = [...new Set(list.flatMap(s => s.map(p => p[0])))].filter(d => d >= start).sort();
  const base = list.map(s => (at(s, start) || s[0])?.[1]);
  return ds.map(d => Object.fromEntries([['d', d], ...list.map((s, i) => ['s' + i, (at(s, d) || s[0])[1] / base[i] * 100])]));
}
/** Part del guany obert que ve del canvi de divisa del fons. */
export function currencyGain(lots, px, fx) { return lots.reduce((a, l) => a + (l.fx ? l.n * px * (fx - l.fx) : 0), 0); }

// Base de l'estalvi, territori comú, 2025-2026.
export const TAX = [[6000, .19], [50000, .21], [200000, .23], [300000, .27], [Infinity, .30]];
export const TAX_YEAR = '2026';
export const PENSION_MAX = 1500;
export function savingsTax(base) { let t = 0, lo = 0; for (const [hi, r] of TAX) { if (base <= lo) break; t += (Math.min(base, hi) - lo) * r; lo = hi; } return t; }
export function taxOn(gain, already = 0) { return Math.max(0, savingsTax(Math.max(0, already + gain)) - savingsTax(Math.max(0, already))); }
/**
 * Base de l'estalvi d'un any. gp: guanys menys pèrdues de vendes; rcm: dividends i interessos íntegres; pending: pèrdues d'altres anys [{ y, k: 'gp' | 'rcm', v }].
 * Cada grup es compensa amb ell mateix i, si en sobra, amb l'altre fins al 25 % del que tingui de positiu. Les pendents duren 4 anys i van de la més vella a la més nova.
 */
export function settleTax(gp, rcm, pending, year) {
  const pos = { gp: Math.max(0, gp), rcm: Math.max(0, rcm) }, neg = { gp: Math.max(0, -gp), rcm: Math.max(0, -rcm) }, cap = { gp: pos.gp * .25, rcm: pos.rcm * .25 }, other = { gp: 'rcm', rcm: 'gp' }, used = [];
  const cross = (k, v) => { const o = other[k], x = Math.min(v, cap[o], pos[o]); pos[o] -= x; cap[o] -= x; return x; };
  for (const k of ['gp', 'rcm']) neg[k] -= cross(k, neg[k]);
  const old = pending.filter(p => p.y < year && p.y >= year - 4).sort((a, b) => a.y - b.y).map(p => ({ ...p, left: p.v }));
  for (const p of old) { const x = Math.min(p.left, pos[p.k]); pos[p.k] -= x; p.left -= x; }
  for (const p of old) p.left -= cross(p.k, p.left);
  for (const p of old) if (p.v - p.left > .005) used.push({ y: p.y, k: p.k, v: p.v - p.left });
  const base = pos.gp + pos.rcm;
  return { base, tax: savingsTax(base), used, left: old.filter(p => p.left > .005), fresh: ['gp', 'rcm'].filter(k => neg[k] > .005).map(k => ({ k, v: neg[k] })) };
}
/** Ven `eur` euros d'un fons amb FIFO sobre tots els moviments no de pensions. */
export function simulateSale(txs, f, n, px, fx, today) {
  const st = replay([...txs, { id: '_sim', p: '_', f, d: today, t: 'sell', n, px, fx }]), s = st.sales.at(-1);
  return s && { ...s, enough: s.n >= n - 1e-3 };
}

export const project = (v, monthly, rate, months) => { const r = (1 + rate) ** (1 / 12) - 1; return v * (1 + r) ** months + (r ? monthly * ((1 + r) ** months - 1) / r : monthly * months); };
export function monthsTo(v, monthly, rate, goal) { for (let m = 0; m <= 720; m++) if (project(v, monthly, rate, m) >= goal) return m; return null; }
/** Euros posats, actualitzats amb la inflació (IPC mensual [[AAAA-MM-01, índex]]). */
export function inflate(flows, cpi) {
  if (!cpi?.length || !flows.length) return null; const last = cpi.at(-1)[1];
  if (flows.some(([d]) => d.slice(0, 7) < cpi[0][0].slice(0, 7))) return null;
  return { d: cpi.at(-1)[0], value: flows.reduce((a, [d, v]) => a - v * last / at(cpi, d)[1], 0) };
}

/** Què hi hauria de més posant `eur` cada mes al ritme de l'índex de rendiment. */
export function extraMonthly(idx, eur) {
  let put = 0, val = 0, m = ''; const end = idx.at(-1)?.[1];
  for (const [d, v] of idx) if (d.slice(0, 7) !== m) { m = d.slice(0, 7); put += eur; val += eur * end / v; }
  return { put, val };
}
/** Suma les empreses principals de tots els fons. rows: [{value, top: [[nom, %]]}] */
export function holdings(rows) {
  const total = rows.reduce((a, r) => a + r.value, 0), m = new Map();
  for (const r of rows) for (const [name, w] of r.top) {
    const short = name.replace(/\b(class|cl|series|ser)\.? [a-c]\b.*$/i, '').replace(/[\s,.]+$/, ''), k = short.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(inc|corp|corporation|co|company|ltd|limited|plc|ag|sa|se|nv|the|holdings?|group|adr)\b/g, '').replace(/\s+/g, ' ').trim() || short;
    const x = m.get(k) || { name: short, w: 0 }; x.w += r.value * w / 100 / total; m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.w - a.w);
}

/** Alertes de preu i màxims des de l'última revisió. */
export function alerts(funds, cache, seen, { max = true, fall = 3 } = {}) {
  const out = [], next = { ...seen };
  for (const [id, f] of Object.entries(funds)) {
    const p = cache[id]?.p; if (!p?.length) continue; const last = p.at(-1), since = seen[id]; next[id] = last[0];
    if (!since || last[0] <= since) continue;
    const before = at(p, since)?.[1]; if (!before) continue; const v = last[1];
    if (f.above > 0 && v >= f.above && before < f.above) out.push({ id, k: 'above', v, lim: f.above });
    if (f.below > 0 && v <= f.below && before > f.below) out.push({ id, k: 'below', v, lim: f.below });
    // La pitjor caiguda d'un dia per l'altre des de l'última comprovació.
    if (fall > 0) { let worst = null; for (let i = p.length - 1; i > 0 && p[i][0] > since; i--) { const c = p[i][1] / p[i - 1][1] - 1; if (c <= -fall / 100 + 1e-9 && !(worst?.v <= c)) worst = { id, k: 'drop', v: c, d: p[i][0] }; } if (worst) out.push(worst); }
    if (!max) continue;
    // Els màxims venen en ratxa: com a molt un avís cada 30 dies per fons.
    if (p.length > 250 && !(seen['max:' + id] > addDays(last[0], -30)) && v > Math.max(...p.filter(x => x[0] <= since).map(x => x[1]))) { out.push({ id, k: 'max', v, since: p[0][0] }); next['max:' + id] = last[0]; }
  }
  return { out, next };
}

const lev = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
/** Codi 0P… llegit per OCR: es corregeixen les confusions habituals i es compara amb els coneguts. */
function fixSymbol(s, known) {
  s = s.toUpperCase().replace(/^[O0Q]P/, '0P').replace(/^0P[O0Q]+/, m => '0P' + '0'.repeat(m.length - 2));
  if (known.includes(s)) return s; const c = known.map(k => [lev(s, k), k]).sort((a, b) => a[0] - b[0]);
  return c[0]?.[0] <= 2 && (c[1]?.[0] ?? 9) > c[0][0] ? c[0][1] : /^0P[0-9A-Z]{8}$/.test(s) ? s : null;
}
/** Files de la taula que hi ha a la captura, encara que no s'hagin pogut llegir. */
export const shotRows = text => text.split('\n').filter(l => /\d[\/.]\d{1,2}[\/.]\d{4}\D{1,6}(BUY|SELL)\b/i.test(l) || /[O0Q]P[0-9A-Z]{6,}.*\b(BUY|SELL)\b/i.test(l)).length;
/** Text d'una captura -> moviments. Entén la taula d'Investing i, si no, una operació solta. */
export function readShot(text, known) {
  const rows = [];
  for (const line of text.split('\n')) {
    const m = line.match(/([O0Q]P[0-9A-Z]{6,10})\S*[^\w\n]+(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\s*[|:;]?\s*(BUY|SELL)\s+([\d.,]+)\s+([\d.,]+)/i); if (!m) continue;
    rows.push({ sym: fixSymbol(m[1], known), t: /sell/i.test(m[5]) ? 'sell' : 'buy', a: +m[2], b: +m[3], y: m[4], n: parseNum(m[6], true), px: parseNum(m[7], true) });
  }
  if (rows.length) {
    const df = rows.some(r => r.a > 12);
    return rows.map(({ a, b, y, ...r }) => { const [mo, d] = df ? [b, a] : [a, b]; return { ...r, d: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` }; }).filter(r => r.n > 0 && r.px > 0 && !isNaN(Date.parse(r.d)));
  }
  const NUM = '(\\d[\\d.,]*)', near = re => { const m = text.match(new RegExp(`(?:${re})[^\\d\\n]*(?:\\n[^\\d\\n]*)?${NUM}`, 'i')); return m ? parseNum(m[1]) : null; };
  const d = text.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/), isin = text.match(/\b[A-Z]{2}[0-9A-Z]{9}\d\b/)?.[0] || null;
  let n = near('particip\\w*|t[ií]tul\\w*|unidades|shares'), px = near('valor liquidativo|valor liquidatiu|precio|preu|\\bv\\.?l\\.?\\b|nav'), tot = near('importe|import|total|efectivo');
  if (!n && px && tot) n = +(tot / px).toFixed(4); if (!px && n && tot) px = +(tot / n).toFixed(4);
  if (!n && !px && !tot) return [];
  return [{ sym: null, isin, single: true, t: /reembolso|venta|sell|retirad/i.test(text) ? 'sell' : 'buy', d: d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : null, n, px, tot }];
}
