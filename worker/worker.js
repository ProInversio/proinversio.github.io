// ProInversió: servei de preus (Cloudflare Worker, pla gratuït).
// Llegeix valors públics de fons. Els imports i les participacions només hi arriben xifrats; els obre un moment, sense desar-los, quan un full de càlcul els demana amb el seu codi.
import { balanceAt, loanAt, loanPlan, loanTable } from '../tools.js';
const ORIGINS = /^(https:\/\/proinversio\.github\.io|http:\/\/localhost:\d+)$/;
// Solell (l'app de consum) només hi desa i en llegeix dades xifrades; no pot fer servir els preus ni els avisos.
// Les apps natives de Canals no envien Origin i s'identifiquen amb la capçalera X-Canals: també només la sincronització.
const SYNC_ONLY = 'https://solell-app.github.io', SYNC_PATHS = ['/sync-get', '/sync-put'];
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36', Accept: '*/*' };
const Y = 'https://query1.finance.yahoo.com';
const day = ts => new Date(ts * 1000).toISOString().slice(0, 10);

async function get(url, type = 'json') {
  const r = await fetch(url, { headers: UA, cf: { cacheTtl: 1800, cacheEverything: true } });
  if (!r.ok) throw Error(`${new URL(url).hostname} ${r.status}`);
  return r[type]();
}
async function yahooSearch(q) {
  const j = await get(`${Y}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=15&newsCount=0`);
  return (j.quotes || []).filter(x => x.symbol);
}
async function yahooChart(symbol, from) {
  const p1 = Math.floor(Date.parse(from) / 1000), p2 = Math.floor(Date.now() / 1000) + 86400;
  const j = await get(`${Y}/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d`);
  const r = j.chart?.result?.[0]; if (!r) throw Error('Yahoo: sense dades');
  const off = r.meta.gmtoffset || 0, c = r.indicators.quote[0].close || [], m = new Map();
  (r.timestamp || []).forEach((t, i) => { if (c[i] > 0) m.set(day(t + off), +c[i].toFixed(6)); });
  if (r.meta.regularMarketPrice > 0 && r.meta.regularMarketTime) m.set(day(r.meta.regularMarketTime + off), r.meta.regularMarketPrice);
  let prices = [...m].filter(x => x[0] >= from).sort((a, b) => a[0] < b[0] ? -1 : 1), currency = r.meta.currency;
  if (currency === 'GBp') { currency = 'GBP'; prices = prices.map(([d, v]) => [d, v / 100]); }
  return { currency, name: r.meta.longName || r.meta.shortName, prices, source: 'Yahoo Finance' };
}
async function yahoo(symbol, isin, from) {
  const tries = symbol ? (/^0P\w{8}$/.test(symbol) ? [symbol + '.F', symbol] : [symbol]) : [];
  let err;
  for (const s of tries) try { const r = await yahooChart(s, from); if (r.prices.length) return r; } catch (e) { err = e; }
  for (const q of [isin, symbol].filter(Boolean)) for (const x of (await yahooSearch(q)).sort((a, b) => b.symbol.startsWith('0P') - a.symbol.startsWith('0P')).slice(0, 3))
    try { const r = await yahooChart(x.symbol, from); if (r.prices.length) return r; } catch (e) { err = e; }
  throw err || Error('Yahoo: no trobat');
}
// Financial Times: el valor més recent per als fons. La cerca entén ISIN, codi Morningstar (0P…) i nom.
async function ftSearch(q) {
  const j = await get(`https://markets.ft.com/data/searchapi/searchsecurities?query=${encodeURIComponent(q)}`);
  return (j.data?.security || []).filter(s => s.assetClass === 'Funds' && s.xid).map(s => {
    const [isin, currency = ''] = s.symbol.split(':'); return { isin, currency, name: s.name, xid: s.xid };
  });
}
async function ft(code, from) {
  if (!/^(0P\w{8}|[A-Z]{2}[0-9A-Z]{9}\d)$/.test(code)) throw Error('FT: codi no compatible');
  const found = await ftSearch(code), s = code.startsWith('0P') ? found[0] : found.find(x => x.isin === code); if (!s) throw Error('FT: no trobat');
  const days = Math.min(3700, Math.ceil((Date.now() - Date.parse(from)) / 864e5) + 3);
  const r = await fetch('https://markets.ft.com/data/chartapi/series', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({ days, dataNormalized: false, dataPeriod: 'Day', dataInterval: 1, realtime: false, yFormat: '0.######', timeServiceFormat: 'JSON', returnDateType: 'ISO8601',
      elements: [{ Label: 'a', Type: 'price', Symbol: s.xid, OverlayIndicators: [], Params: {} }] }) });
  if (!r.ok) throw Error(`FT ${r.status}`);
  const j = await r.json(), e = j.Elements?.[0], v = e?.ComponentSeries?.find(c => c.Type === 'Close')?.Values || [];
  const prices = (j.Dates || []).map((d, k) => [d.slice(0, 10), v[k]]).filter(x => x[1] > 0 && x[0] >= from);
  if (!prices.length) throw Error('FT: sense valors');
  return { currency: e.Currency || s.currency, name: s.name, isin: s.isin, prices, source: 'Financial Times' };
}

// Plans de pensions: Yahoo hi va uns dies endarrerit. QueFondos en publica abans l'últim valor, que s'afegeix a l'històric.
const PLANS = { '0P0001LIG7': 'N5396' };
export function parsePlan(html) {
  const m = html.match(/Valor liquidativo:\s*<\/span>\s*<span[^>]*>([\d.]+,\d+) EUR<[\s\S]{0,600}?Fecha:\s*<\/span>\s*<span[^>]*>(\d\d)\/(\d\d)\/(\d{4})</);
  return m && [`${m[4]}-${m[3]}-${m[2]}`, +m[1].replace(/\./g, '').replace(',', '.')];
}
export function addLatest(r, p, today) {
  const l = r.prices.at(-1); if (!p || !l || p[0] <= l[0] || p[0] > today || !(Math.abs(p[1] / l[1] - 1) < .2)) return r;
  return { ...r, prices: [...r.prices, p], source: r.source + ' i QueFondos' };
}
async function plan(r, symbol) {
  const code = PLANS[symbol]; if (!code) return r;
  try {
    // La pàgina de mòbil és més curta; la d'escriptori, a vegades, arriba sense l'última valoració.
    let p = null; for (const m of ['m/', '']) p ||= parsePlan(await get(`https://www.quefondos.com/${m}es/planes/ficha/index.html?isin=${code}`, 'text'));
    if (!p) throw Error('QueFondos: sense valor');
    return addLatest(r, p, new Date().toISOString().slice(0, 10));
  } catch (e) { return { ...r, warning: e.message }; }
}

const text = s => s.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
export function parseTer(html) { const m = html.match(/Ongoing charge[^<]*<\/th>\s*<td[^>]*>([\d.]+)%/i); return m ? +m[1] : null; }
export function parseTop(html) {
  const i = html.indexOf('>Company<'); if (i < 0) return [];
  return [...html.slice(i, html.indexOf('</table>', i)).matchAll(/<tr>\s*<td class="mod-ui-table__cell--text">([\s\S]*?)<\/td>[\s\S]*?<td>(-?[\d.]+)%<\/td>/g)]
    .map(m => [text(m[1].split('<br')[0]), +m[2]]).filter(x => x[0] && x[1] > 0);
}
async function info(isin) {
  const s = (await ftSearch(isin)).find(x => x.isin === isin); if (!s) throw Error('FT: no trobat');
  const page = p => get(`https://markets.ft.com/data/funds/tearsheet/${p}?s=${isin}:${s.currency}`, 'text').catch(() => null);
  const [a, b] = await Promise.all([page('summary'), page('holdings')]); if (a == null && b == null) throw Error('FT: sense fitxa');
  return { ter: a && parseTer(a), top: b ? parseTop(b) : [], source: 'Financial Times' };
}

export function sameFund(a, b) {
  const m = new Map(a.prices), both = b.prices.filter(p => m.has(p[0])).slice(-20);
  return a.currency === b.currency && both.length >= 2 && both.filter(([d, v]) => Math.abs(v / m.get(d) - 1) < .002).length >= both.length * .7;
}

export async function handle(url) {
  const q = url.searchParams, from = /^\d{4}-\d\d-\d\d$/.test(q.get('from') || '') ? q.get('from') : new Date(Date.now() - 370 * 864e5).toISOString().slice(0, 10);
  if (url.pathname === '/search') {
    const s = (q.get('q') || '').trim().slice(0, 80); if (s.length < 3) return [400, { error: 'Cerca massa curta' }];
    const [f, y] = await Promise.all([ftSearch(s).catch(() => []), yahooSearch(s).catch(() => [])]);
    // Els que no tenen ISIN de debò no es poden seguir: l'FT hi posa el codi de la borsa.
    const funds = f.filter(x => /^[A-Z]{2}[0-9A-Z]{9}\d$/.test(x.isin)).slice(0, 12).map(x => ({ symbol: '', isin: x.isin, name: x.name, currency: x.currency }));
    // De Yahoo, els ETF, accions i índexs; i els fons només si l'FT no en té cap (plans de pensions, per exemple).
    const more = y.filter(x => ['ETF', 'EQUITY', 'INDEX', ...(funds.length ? [] : ['MUTUALFUND'])].includes(x.quoteType)).slice(0, 6);
    // Les criptomonedes, en euros: Yahoo sovint només proposa la parella en dòlars.
    const coins = [...new Set(y.filter(x => x.quoteType === 'CRYPTOCURRENCY').map(x => x.symbol.replace(/-[A-Z]+$/, '')))].slice(0, 3);
    const crypto = await Promise.all(coins.map(async c => {
      const r = await yahooChart(c + '-EUR', new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)).catch(() => null);
      return r?.prices.length ? { symbol: c + '-EUR', isin: '', name: (r.name || c).replace(/ EUR$/, ''), currency: r.currency } : null;
    }));
    const extra = await Promise.all(more.map(async x => {
      const c = await yahooChart(x.symbol, new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)).catch(() => ({}));
      return { symbol: x.symbol.replace(/^(0P\w{8})\.F$/, '$1'), isin: '', name: x.longname || x.shortname || x.symbol, currency: c.currency || '' };
    }));
    const results = [...crypto.filter(Boolean), ...funds, ...extra.filter(x => x.currency)];
    return [200, { results }];
  }
  if (url.pathname === '/prices') {
    const symbol = (q.get('symbol') || '').toUpperCase(), isin = (q.get('isin') || '').toUpperCase();
    if (!/^[0-9A-Z.\-^=]{0,20}$/.test(symbol) || !/^([A-Z]{2}[0-9A-Z]{9}\d)?$/.test(isin) || !(symbol || isin)) return [400, { error: 'Codi no vàlid' }];
    // Or físic: preu d'un gram en dòlars, a partir del de l'unça.
    if (symbol === 'XAU-G') { const r = await yahooChart('GC=F', from); return [200, { ...r, name: 'Or (gram)', prices: r.prices.map(([d, v]) => [d, +(v / 31.1034768).toFixed(6)]) }]; }
    const errors = [], safe = p => p.catch(e => { errors.push(e.message); return null; });
    if (isin) { const r = await safe(ft(isin, from)); if (r) return [200, r]; }
    const [y, f] = await Promise.all([safe(yahoo(symbol, isin, from)), isin ? null : safe(ft(symbol, from))]);
    if (f && !y) return [502, { error: 'No s\'ha pogut comprovar que sigui el mateix fons' }];
    // La cerca de l'FT per codi Morningstar pot tornar un altre fons: només es fa servir si coincideix amb Yahoo.
    if (f && sameFund(y, f)) return [200, f];
    if (y) return [200, await plan(y, symbol)];
    return [502, { error: errors.join(' · ') }];
  }
  if (url.pathname === '/info') {
    const isin = (q.get('isin') || '').toUpperCase(); if (!/^[A-Z]{2}[0-9A-Z]{9}\d$/.test(isin)) return [400, { error: 'ISIN no vàlid' }];
    return [200, await info(isin)];
  }
  if (url.pathname === '/fx') {
    const c = (q.get('ccy') || '').toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) return [400, { error: 'Divisa no vàlida' }];
    return [200, await yahooChart(`${c}EUR=X`, from)];
  }
  return [404, { error: 'No existeix' }];
}
// ---------- Avís diari i sincronització ----------
// Es desa només l'adreça de notificació i l'hora. L'avís s'envia buit: el mòbil calcula el balanç.
const PUSH = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)\//;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
async function keys(env) {
  let k = await env.SUBS.get('vapid', 'json');
  if (!k) { // Es creen soles el primer cop
    const p = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    k = { pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey) };
    await env.SUBS.put('vapid', JSON.stringify(k));
  }
  return k;
}
const subId = async e => 's:' + b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)));
export async function send(env, endpoint) {
  const k = await keys(env), txt = o => b64(new TextEncoder().encode(JSON.stringify(o)));
  const head = `${txt({ typ: 'JWT', alg: 'ES256' })}.${txt({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://proinversio.github.io' })}`;
  const key = await crypto.subtle.importKey('jwk', k.jwk, EC, false, ['sign']);
  const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head)));
  const r = await fetch(endpoint, { method: 'POST', headers: { TTL: '14400', Urgency: 'normal', Authorization: `vapid t=${head}.${sig}, k=${k.pub}` } });
  if (r.status === 404 || r.status === 410) await env.SUBS.delete(await subId(endpoint));
  return r.status;
}
export async function push(path, body, env) {
  if (!env.SUBS) return [503, { error: 'Falta activar el magatzem SUBS al servei' }];
  if (path === '/key') return [200, { key: (await keys(env)).pub }];
  if (path === '/sync-get' || path === '/sync-put') { // Contingut xifrat al dispositiu: aquí no es pot llegir
    if (!/^[\w-]{43}$/.test(body?.id || '')) return [400, { error: 'Codi no vàlid' }];
    if (path === '/sync-get') return [200, { data: await env.SUBS.get('d:' + body.id) }];
    if (typeof body.data !== 'string' || body.data.length > 1e6 || !/^[\w-]+\.[\w-]+$/.test(body.data)) return [400, { error: 'Dades no vàlides' }];
    await env.SUBS.put('d:' + body.id, body.data, { expirationTtl: 730 * 86400 }); return [200, { ok: true }];
  }
  const e = String(body?.endpoint || ''); if (!PUSH.test(e) || e.length > 1000) return [400, { error: 'Adreça no vàlida' }];
  const id = await subId(e);
  if (path === '/subscribe') {
    const h = body.hour; if (!Number.isInteger(h) || h < 0 || h > 23) return [400, { error: 'Hora no vàlida' }];
    const f = String(body.freq ?? 'd'); if (!/^d?w?m?$/.test(f) || !f) return [400, { error: 'Freqüència no vàlida' }];
    await env.SUBS.put(id, e, { metadata: { h, f } }); return [200, { ok: true }];
  }
  if (path === '/unsubscribe') { await env.SUBS.delete(id); return [200, { ok: true }]; }
  // Prova: només a qui ja s'ha apuntat.
  if (!await env.SUBS.get(id)) return [404, { error: 'Primer activa l\'avís' }];
  const s = await send(env, e); return s < 300 ? [200, { ok: true }] : [502, { error: `No s'ha pogut enviar (${s})` }];
}
/** Diari (d) de dilluns a divendres, setmanal (w) els dilluns i mensual (m) el dia 1. */
export async function daily(env, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  const due = [!['Sat', 'Sun'].includes(p.weekday) && 'd', p.weekday === 'Mon' && 'w', p.day === '1' && 'm'].filter(Boolean); if (!due.length) return 0;
  let cursor, n = 0;
  do {
    const l = await env.SUBS.list({ prefix: 's:', cursor }); cursor = l.list_complete ? null : l.cursor;
    for (const k of l.keys) if (k.metadata?.h === +p.hour && due.some(x => (k.metadata.f || 'd').includes(x))) { await send(env, await env.SUBS.get(k.name)).catch(() => {}); n++; }
  } while (cursor);
  return n;
}
// ---------- Full de càlcul ----------
// El full porta el codi a l'adreça. Amb el codi s'obren les dades només mentre dura la resposta; desades, sempre estan xifrades.
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cell = v => { v = typeof v === 'number' ? String(v) : String(v ?? '').replace(/^[=+@-]+/, ''); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export const csv = rows => rows.map(r => r.map(cell).join(',')).join('\n');
async function openFeed(code, env) {
  const sha = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)), data = await env.SUBS.get('d:' + b64(await sha('proinvest-full-id:' + code))); if (!data) return null;
  const [iv, body] = data.split('.').map(un), k = await crypto.subtle.importKey('raw', await sha('proinvest-full-key:' + code), 'AES-GCM', false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, body)));
}
/** Cada fons amb l'últim preu publicat; si no es pot baixar, amb el que tenia l'app. */
export async function priced(funds, now = Date.now()) {
  const from = new Date(now - 15 * 864e5).toISOString().slice(0, 10), memo = new Map();
  const last = path => memo.get(path) || memo.set(path, handle(new URL('https://w' + path)).then(([s, r]) => s === 200 && r.prices?.length ? { ccy: r.currency, p: r.prices.at(-1) } : null).catch(() => null)).get(path);
  return Promise.all(funds.map(async f => {
    const [q, fx] = await Promise.all([!f.manual && (f.symbol || f.isin) ? last(`/prices?${new URLSearchParams({ symbol: f.symbol, isin: f.isin, from })}`) : null, f.ccy === 'EUR' ? null : last(`/fx?ccy=${f.ccy}&from=${from}`)]);
    const ok = q && q.ccy === f.ccy && q.p[0] >= f.d, px = ok ? q.p[1] : f.px, rate = f.ccy === 'EUR' ? 1 : fx?.p[1] || f.fx;
    return { ...f, px, d: ok ? q.p[0] : f.d, value: f.n * px * rate };
  }));
}
export async function full(url, env) {
  const code = url.searchParams.get('k') || '', o = /^[\w-]{22}$/.test(code) && env.SUBS ? await openFeed(code, env) : null;
  if (!o || o.off) return [404, 'Aquest enllaç no és correcte o ja no existeix.'];
  if (url.searchParams.get('t') === 'moviments') return [200, csv([['Data', 'Cartera', 'Operació', 'Fons', 'Cap a', 'Participacions', 'Preu', 'Moneda', 'Import (€)'], ...o.txs])];
  const t = url.searchParams.get('t'), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()), loans = o.loans || [];
  if (t === 'casa') return [200, String(o.home ?? 0)];
  if (t === 'prestecs') return [200, csv([['Préstec', 'Queda (€)', 'Quota (€)', 'Interès (%)', 'Propera quota', 'Interessos propera (€)', 'Capital propera (€)', 'Última quota', 'Interessos pendents (€)'],
    ...loans.map(l => { const left = loanAt(l, day), p = left > 0 && loanPlan(l, day), n = p && loanTable(l, day)?.find(r => !r.past && r.pay != null); return [l.name, left, left > 0 ? l.pay : 0, l.rate, n?.d ?? '', n?.i ?? 0, n?.c ?? 0, p ? p.end : '', p ? +p.interest.toFixed(2) : 0]; })])];
  if (t === 'quadres') return [200, csv([['Préstec', 'Data', 'Concepte', 'Quota (€)', 'Interessos (€)', 'Capital (€)', 'Queda (€)', 'Pagada'],
    ...loans.flatMap(l => (loanTable(l, day) || []).map(r => [l.name, r.d, r.extra ? 'Amortització' : r.set ? 'Saldo posat a mà' : 'Quota', r.pay ?? '', r.i ?? '', r.c, r.left, r.past ? 'Sí' : 'No']))])];
  if (t === 'comptes') {
    return [200, csv([['Compte', 'Interès (%)', 'Saldo (€)', 'Data'], ...(o.accounts || []).map(a => [a.name, a.rate, +balanceAt(a.bal, day).toFixed(2), day])])];
  }
  const l = (await priced(o.funds)).sort((a, b) => b.value - a.value), r = x => +x.toFixed(2);
  return [200, csv([['Cartera', 'Tipus', 'Fons', 'ISIN', 'Participacions', 'Preu', 'Moneda', 'Data del preu', 'Cost (€)', 'Valor (€)', 'Guany (€)', 'Guany (%)'],
    ...l.map(f => [f.port, f.pension ? 'Pla de pensions' : 'Inversió', f.name, f.isin || f.symbol, f.n, f.px, f.ccy, f.d, f.cost, r(f.value), r(f.value - f.cost), f.cost > 0 ? +(f.value / f.cost - 1).toFixed(6) : ''])])];
}
const PUSH_PATHS = ['/key', '/subscribe', '/unsubscribe', '/test', '/sync-get', '/sync-put'];
export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(daily(env)); },
  async fetch(req, env) {
    if (req.method === 'GET' && new URL(req.url).pathname === '/full') { // El demana Google, sense Origin: l'únic permís és el codi
      const [s, b] = await full(new URL(req.url), env).catch(() => [502, 'Ara mateix no es pot llegir.']);
      return new Response(b, { status: s, headers: { 'Content-Type': `text/${s === 200 ? 'csv' : 'plain'}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
    }
    const o = req.headers.get('Origin') || '', url = new URL(req.url), ok = ORIGINS.test(o) || (o === SYNC_ONLY || !o && req.headers.get('X-Canals') === '1') && SYNC_PATHS.includes(url.pathname), isPush = PUSH_PATHS.includes(url.pathname);
    const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...(ok && o && { 'Access-Control-Allow-Origin': o }) };
    const out = (s, b) => new Response(JSON.stringify(b), { status: s, headers: h });
    if (!ok) return out(403, { error: 'Origen no permès' });
    if (req.method !== (isPush && url.pathname !== '/key' ? 'POST' : 'GET')) return out(405, { error: 'Mètode no permès' });
    try { return out(...(isPush ? await push(url.pathname, req.method === 'POST' ? await req.json() : null, env) : await handle(url))); }
    catch (e) { return out(502, { error: e.message }); }
  }
};
