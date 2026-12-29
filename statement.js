// Lectura de l'extracte de MyInvestor (Excel): compres, vendes i comissions del compte. Sense DOM; tot es fa al dispositiu.
import { addDays, guessRegion, parseNum } from './core.js';

const text = s => s.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([\da-f]+));/gi, (m, n, d, h) => d ? String.fromCodePoint(d) : h ? String.fromCodePoint(parseInt(h, 16)) : { lt: '<', gt: '>', quot: '"', apos: '\'', amp: '&' }[n.toLowerCase()]);
async function unzip(buf) {
  const v = new DataView(buf), out = {}; let e = v.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('Aquest fitxer no és un Excel (.xlsx).');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    if (/sharedStrings\.xml$|worksheets\/sheet\d+\.xml$/.test(name)) {
      const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Blob([new Uint8Array(buf, from, size)]);
      out[name] = await (method ? new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : new Response(raw)).text();
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
/** Files del primer full, com a llistes de cel·les en el seu ordre de columna. */
export async function readXlsx(buf) {
  const f = await unzip(buf), T = x => text([...x.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m => m[1]).join(''));
  const strings = [...(f['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => T(m[1])), sheet = f[Object.keys(f).filter(n => n.includes('worksheets/')).sort()[0]];
  if (!sheet) throw Error('L\'Excel no té cap full.');
  return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r => {
    const row = [];
    for (const [, at, body] of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = [...(at.match(/r="([A-Z]+)/)?.[1] || 'A')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1, type = at.match(/t="(\w+)"/)?.[1], v = body?.match(/<v>([^<]*)<\/v>/)?.[1];
      row[col] = type === 's' ? strings[v] : type === 'inlineStr' ? T(body) : type === 'str' ? text(v || '') : v == null ? '' : Number(v);
    }
    return row;
  });
}

const day = x => { if (typeof x === 'number') return addDays('1899-12-30', Math.floor(x)); const m = String(x ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
/** Separa l'extracte en comissions i la resta de càrrecs i abonaments, agrupats pel nom que hi surt. */
export function parseStatement(rows) {
  const find = (r, re) => Array.from(r, c => String(c ?? '')).findIndex(c => re.test(c)), h = rows.findIndex(r => find(r, /fecha op|data op/i) >= 0 && find(r, /^import/i) >= 0);
  if (h < 0) throw Error('No sembla un extracte de moviments de MyInvestor.');
  const D = find(rows[h], /fecha op|data op/i), N = find(rows[h], /movim|concept/i), A = find(rows[h], /^import/i), costs = {}, ops = []; let first = null;
  for (const r of rows.slice(h + 1)) {
    const d = day(r[D]), name = String(r[N] ?? '').trim(), eur = parseNum(r[A]); if (!d || !name || !eur) continue; if (!first || d < first) first = d;
    const q = name.match(/COM\. GESTION (\d)T (\d{4})/i);
    if (q) { const c = costs['g' + q[1] + q[2]] ??= { id: `mi-g${q[1]}T-${q[2]}`, name: `Gestió ${['1r', '2n', '3r', '4t'][q[1] - 1]} trimestre del ${q[2]}`, d, eur: 0 }; c.eur = +(c.eur - eur).toFixed(2); }
    else if (/^EFECTIVO-EUR/i.test(name)) { if (eur < 0) { const c = costs['c' + d] ??= { id: 'mi-c-' + d, name: 'Custòdia (EFECTIVO-EUR)', d, eur: 0 }; c.eur = +(c.eur - eur).toFixed(2); } }
    else ops.push({ d, name, eur });
  }
  return { first, ops, costs: Object.values(costs).filter(c => c.eur > 0) };
}

const NOISE = /^(index|idx|ind|fund|stock|ie|acc?|inst|eurh?|usd|sd|[a-z]|\d)$/;
const clean = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\bu\.\s?s\.?/g, 'us').replace(/@.*$/, '').replace(/\bpacfc\b/g, 'pacific').replace(/ex-?japan/g, 'ex japan').replace(/\bmrk\b/g, 'markets').replace(/s&p/g, 'sp').replace(/[^a-z\d]+/g, ' ').trim();
const words = s => new Set(clean(s).split(' ').filter(w => w && !NOISE.test(w)));
/** Fons que correspon al nom, escurçat, que surt a l'extracte. Null si no n'hi ha cap de prou clar. */
export function matchFund(name, funds) {
  const a = words(name), reg = guessRegion(clean(name)); let best = null, top = .59;
  for (const [id, f] of Object.entries(funds)) {
    if (f.alias?.includes(name)) return id;
    if (guessRegion(clean(f.name)) !== reg) continue;
    const b = words(f.name), both = [...a].filter(w => b.has(w)).length, s = 2 * both / (a.size + b.size || 1); if (s > top) { top = s; best = id; }
  }
  return best;
}
/** Dia hàbil anterior. */
export const before = d => { do d = addDays(d, -1); while (!(new Date(d + 'T12:00:00Z').getUTCDay() % 6)); return d; };
/** Valor que aplica MyInvestor: l'últim publicat abans de l'operació. Undefined si encara no ha sortit. */
export function navBefore(prices, d) {
  const p = prices.filter(q => q[0] < d).at(-1); if (!p || Date.parse(d) - Date.parse(p[0]) > 10 * 864e5) return;
  return p[0] >= before(d) || prices.at(-1)[0] >= d ? p : undefined;
}

/** Compres en curs que ja s'han fet: mateix fons i import semblant, des del dia hàbil anterior a l'ordre. eur(o): import de l'ordre en euros. */
export function settled(pend, txs, eur, ccy = () => 'EUR') {
  const free = txs.filter(t => t.t === 'buy' && !t.open), done = new Set();
  for (const o of [...pend].sort((a, b) => a.d < b.d ? -1 : 1)) {
    // En una altra divisa el canvi es mou entre l'ordre i la compra.
    const v = eur(o), max = v * (ccy(o.f) === 'EUR' ? .01 : .05) + .05;
    const i = free.findIndex(t => t.p === o.p && t.f === o.f && t.d >= before(o.d) && t.d <= addDays(o.d, 20) && Math.abs(t.n * t.px * (t.fx || 1) - v) <= max);
    if (i >= 0) { free.splice(i, 1); done.add(o.id); }
  }
  return done;
}

/**
 * Decideix què s'ha d'apuntar. map: nom de l'extracte → fons; nav(f): valors del fons; fx(f, d): canvi a euros.
 * Retorna els moviments nous, els que en substitueixen un de fet amb aportació periòdica i les posicions inicials corregides.
 */
export function plan(st, { p, map, txs, costs, nav, fx }) {
  const own = txs.filter(t => t.p === p), free = own.filter(t => !t.open), ids = new Set(txs.map(t => t.id)), out = { add: [], swap: [], fix: [], open: [], drop: [], costs: [], same: 0, old: 0, wait: 0 }, all = [];
  for (const o of [...st.ops].sort((a, b) => a.d < b.d ? -1 : 1)) {
    const f = map[o.name]; if (!f) continue; const type = o.eur < 0 ? 'buy' : 'sell', eur = Math.abs(o.eur);
    if (own.some(t => t.open === 'saldo' && t.f === f && o.d <= t.d)) { out.old++; continue; }
    const q = navBefore(nav(f), o.d), near = q?.[0] || before(o.d);
    const i = free.findIndex(t => t.f === f && t.t === type && t.d >= addDays(near, -3) && t.d <= addDays(o.d, 3) && Math.abs(t.n * t.px * (t.fx || 1) - eur) <= eur * (t.fx && t.fx !== 1 ? .03 : .01) + .02), old = i < 0 ? null : free.splice(i, 1)[0];
    // Un moviment apuntat a mà pot tenir l'import arrodonit o amb un altre canvi: es queden les participacions i s'hi posa el que s'ha pagat.
    if (old && !old.auto) { const paid = old.n * old.px * (old.fx || 1); if (!old.fee && Math.abs(paid - eur) > .006) out.fix.push({ ...old, px: +(eur / old.n / (old.fx || 1)).toFixed(6) }); else out.same++; continue; }
    const c = q && fx(f, q[0]); if (!c) { out.wait++; continue; } // encara falta el valor o el canvi
    const n = +(eur / q[1] / c).toFixed(3); if (!(n > 0)) continue;
    let id = `mi-${q[0]}-${f}`; for (let k = 2; ids.has(id); k++) id = `mi-${q[0]}-${f}-${k}`; ids.add(id);
    const t = { id: old?.id || id, p, f, d: q[0], t: type, n, px: +(eur / n / c).toFixed(5) }; if (c !== 1) t.fx = +c.toFixed(5);
    (old ? out.swap : out.add).push(t); all.push({ ...t, op: o.d });
  }
  // Una posició inicial aproximada ja inclou les compres de l'extracte: se li resten i passa a ser el saldo del primer dia.
  if (all.length) for (const o of own.filter(t => t.open === true)) {
    const l = all.filter(t => t.f === o.f && t.op <= o.d); if (l.some(t => t.t === 'sell')) continue;
    const k = o.fx || 1, n = +(o.n - l.reduce((a, t) => a + t.n, 0)).toFixed(3), cost = o.n * o.px * k - l.reduce((a, t) => a + t.n * t.px * (t.fx || 1), 0);
    if (n > o.n * .005 && cost > 0) out.open.push({ ...o, d: addDays(st.first, -1), open: 'saldo', n, px: +(cost / n / k).toFixed(5) }); else out.drop.push(o.id);
  }
  out.costs = st.costs.filter(c => !costs.some(x => x.p === p && (x.id === c.id || x.id === `${c.id}-${p}` || (Math.abs(x.eur - c.eur) < .005 && Math.abs(Date.parse(x.d) - Date.parse(c.d)) < 4 * 864e5)))).map(c => ({ ...c, p, id: costs.some(x => x.id === c.id) ? `${c.id}-${p}` : c.id })); // una altra cartera pot tenir la del mateix trimestre
  return out;
}
