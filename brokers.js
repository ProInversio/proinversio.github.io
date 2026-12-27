// Lectura dels CSV de Trading 212 i de Revolut (accions i cripto). Sense DOM; tot es fa al dispositiu.
import { cells, parseNum, iso } from './core.js';
const hash = s => { let a = 5381, b = 52711; for (const c of s) { a = (a * 33 ^ c.charCodeAt(0)) >>> 0; b = (b * 31 + c.charCodeAt(0)) >>> 0; } return a.toString(36) + b.toString(36); };
const SIGN = { '€': 'EUR', '$': 'USD', '£': 'GBP' }, ccyOf = s => String(s).match(/\b[A-Z]{3}\b/)?.[0] || SIGN[String(s).match(/[€$£]/)?.[0]];
/**
 * Torna { src, ops, other, split } o null si no és de cap dels dos. divs: { id, d, amt, ccy, tax, tc, key, isin, symbol }. ops: { id, t, d, n, px, ccy, eur, fee, key, name, isin, symbol }.
 * eur: import en euros sense comissions, o null si el fitxer no el porta en euros. other: files que no són compres ni vendes.
 */
export function parseBroker(text) {
  const rows = cells(text.replace(/^\uFEFF/, '')).filter(r => r.some(Boolean)), h = rows.findIndex(r => r.some(c => /^(action|type)$/i.test(c)) && r.some(c => /^(no\. of shares|quantity)$/i.test(c))); if (h < 0) return null;
  const H = rows[h], col = re => H.findIndex(c => re.test(c)), body = rows.slice(h + 1), t212 = col(/^action$/i) >= 0, coin = !t212 && col(/^symbol$/i) >= 0;
  if (!t212 && col(/^(ticker|symbol)$/i) < 0) return null;
  const C = { type: col(/^(action|type)$/i), time: col(/^(time|date)/i), isin: col(/^isin$/i), tick: col(/^(ticker|symbol)$/i), name: col(/^name$/i), n: col(/^(no\. of shares|quantity)$/i), px: col(/^price/i), pc: col(/^currency \(price/i), tot: col(/^(total|value)/i), tc: col(/^currency \(total\)/i), id: col(/^id$/i), ccy: col(/^currency$/i), fees: col(/^fees$/i) };
  const val = r => [C.n, C.px, C.tot].map(i => r[i] || ''), dots = body.some(r => val(r).some(v => /\.\d{1,2}$|\.\d{4,}$/.test(v))), N = s => Math.abs(parseNum(s, dots));
  const src = t212 ? 'Trading 212' : 'Revolut', ops = [], divs = [], tw = col(/^withholding/i), twc = col(/^currency \(withholding/i), feeCols = t212 ? H.map((c, i) => /fee|duty|tax/i.test(c) && !/withholding|^currency \(/i.test(c) ? i : -1).filter(i => i >= 0) : [C.fees].filter(i => i >= 0); let other = 0, split = 0;
  for (const r of body) {
    const type = r[C.type] || '', t = /\bbuy\b/i.test(type) ? 'buy' : /\bsell\b/i.test(type) ? 'sell' : null; if (!t && /dividend/i.test(type) && !/tax/i.test(type)) {
      const time = r[C.time] || '', d = /^\d{4}-\d\d-\d\d/.test(time) ? time.slice(0, 10) : isNaN(Date.parse(time)) ? null : iso(new Date(time)), amt = N(r[C.tot]), ccy = (C.tc >= 0 && r[C.tc]) || H[C.tot]?.match(/\(([A-Z]{3})\)/)?.[1] || ccyOf(r[C.tot]) || (C.ccy >= 0 && r[C.ccy]) || 'USD', key = r[C.isin] || r[C.tick];
      if (d && amt > 0 && key) { const tax = tw >= 0 && N(r[tw]) || 0; divs.push({ id: (t212 ? 't2-' : 'rv-') + hash('div|' + [time, key, r[C.tot], r[C.n]].join('|')), d, amt, ccy, ...(tax > 0 && { tax, tc: twc >= 0 && r[twc] || ccy }), key, isin: r[C.isin] || '', symbol: r[C.tick] || '' }); } else other++; continue;
    }
    if (!t) { if (/split/i.test(type)) split++; else other++; continue; }
    const time = r[C.time] || '', when = /^\d{4}-\d\d-\d\d/.test(time) ? time.slice(0, 10) : isNaN(Date.parse(time)) ? null : iso(new Date(time)), n = N(r[C.n]), tick = r[C.tick] || '';
    let px = N(r[C.px]), ccy = (C.pc >= 0 && r[C.pc]) || (C.ccy >= 0 && r[C.ccy]) || ccyOf(r[C.px]) || 'USD';
    const tot = N(r[C.tot]), tc = (C.tc >= 0 && r[C.tc]) || H[C.tot]?.match(/\(([A-Z]{3})\)/)?.[1] || ccyOf(r[C.tot]) || ccy;
    if (/^GBX$|^GBp$/.test(ccy)) { ccy = 'GBP'; px /= 100; }
    if (!when || !(n > 0) || !(tick || r[C.isin])) { other++; continue; }
    if (!(px > 0) && tot > 0 && tc === ccy) px = tot / n; if (!(px > 0)) { other++; continue; }
    const fee = tc === 'EUR' ? feeCols.reduce((s, i) => s + (N(r[i]) || 0), 0) : 0;
    // A Trading 212 el total d'una compra ja porta les comissions a dins, i el d'una venda ja les té restades. A la cripto de Revolut van a part.
    const eur = tc !== 'EUR' || !(tot > 0) ? null : coin ? tot : t === 'buy' ? tot - fee : tot + fee;
    const isin = r[C.isin] || '';
    ops.push({ id: (t212 ? 't2-' : 'rv-') + hash(r[C.id] || [time, tick, type, r[C.n], r[C.tot]].join('|')), t, d: when, n, px, ccy, eur, fee, isin, symbol: coin ? tick.toUpperCase() + '-EUR' : tick, name: (C.name >= 0 && r[C.name]) || tick, key: isin || tick });
  }
  return { src, ops, divs, other, split };
}
/** Un moviment del fitxer, expressat en la divisa del fons: el cost en euros és el que mana. */
export function toTx(o, { p, f, ccy, rate }) {
  const eur = o.eur ?? o.n * o.px * rate(o.ccy, o.d), fx = ccy === 'EUR' ? 1 : o.ccy === ccy && o.eur ? o.eur / (o.n * o.px) : rate(ccy, o.d), t = { id: o.id, p, f, d: o.d, t: o.t, n: o.n, px: +(eur / o.n / fx).toPrecision(10) };
  if (ccy !== 'EUR') t.fx = +fx.toPrecision(9); if (o.fee > 0) t.fee = +o.fee.toFixed(2); return t;
}
