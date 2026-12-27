// Eines que ajunten totes les dades: tancament de mes, fites, repartiment en el temps, monedes, or, importació de brokers, còpies i cercador.
import { at, addDays, parseNum, parseEur, guessRegion, isCrypto, replay, EPS } from './core.js';
import { db, cache, uid, save, backup, restore, loadFx } from './store.js';
import { fund, prices, quote, fxAt, hasFx, summary, history, backdate, guessed } from './calc.js';
import * as T from './tools.js';
import { lineChart } from './chart.js';
import { toTx } from './brokers.js';
import { esc, eur0, num, pct, date, dir, theDay } from './format.js';
import { $, $$, sheet, view, today, col, colorOf, eur, sgn, seg, legend, mine, cut, show, say, toast, on, changed, plain, WORDS } from './ui.js';
import { kv, field, share, balance, isHome, netHistory, monthYear, data, EST, TOOLS } from './toolsui.js';
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

/* ---------- Tancament de mes ---------- */
/** Resum d'un mes: què hi has posat, què has guanyat i què has tornat. */
export function closeMonth(m, day) {
  const a = addDays(m + '-01', -1), last = addDays(addDays(m + '-01', 31).slice(0, 8) + '01', -1), b = last < day ? last : day;
  const h = history(backdate(db.txs, day), day), upto = d => h.filter(p => p.d <= d).at(-1), put = sum(h.filter(p => p.d > a && p.d <= b), p => p.flow), gain = (upto(b)?.gain || 0) - (upto(a)?.gain || 0);
  const S = db.accounts.filter(x => !isHome(x)), H = db.accounts.filter(isHome), extra = (x, d) => sum((x.paid || []).filter(p => p[0] <= d), p => p[1] - p[2]);
  const interest = sum(S, x => T.interest(x.bal, b) - T.interest(x.bal, a) + extra(x, b) - extra(x, a)), saved = sum(S, x => balance(x, b) - balance(x, a)) - interest;
  const back = sum(db.loans.filter(l => l.bal[0][0] <= b), l => (l.bal[0][0] <= a ? T.loanAt(l, a) : l.bal[0][1]) - T.loanAt(l, b)), paid = sum(db.loans, l => sum((T.loanTable(l, day) || []).filter(r => r.d > a && r.d <= b), r => r.i || 0));
  const home = sum(H.filter(x => x.bal[0][0] <= b), x => balance(x, b) - (x.bal[0][0] <= a ? balance(x, a) : x.bal[0][1]));
  return { put, gain, saved, interest, back, paid, home, total: put + gain + saved + interest + back + home, done: last <= day, base: upto(a)?.value || 0 };
}
export function monthClose(m) {
  const t = today(), first = [...db.txs.map(x => x.d), ...db.accounts.map(x => x.bal[0][0]), ...db.loans.map(x => x.bal[0][0])].sort()[0]; if (!first) return show('Tancament de mes', '<p class="note">Encara no hi ha res per tancar.</p>');
  const ms = []; for (let d = t.slice(0, 7); d >= first.slice(0, 7) && ms.length < 120; d = addDays(d + '-01', -1).slice(0, 7)) ms.push(d);
  if (typeof m !== 'string' || !ms.includes(m)) m = +t.slice(8) <= 10 && ms[1] || ms[0]; const r = closeMonth(m, t), name = d => date(d + '-01', { month: 'long', year: 'numeric' }), any = db.loans.length, acc = db.accounts.some(x => !isHome(x)), house = db.accounts.some(isHome);
  show('Tancament de mes', `<label>Mes<select id="mm">${ms.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${name(x)}</option>`).join('')}</select></label><p class="mid ${dir(r.total)}" style="margin-top:16px">${sgn(r.total)}</p><p style="margin:0">${r.done ? 'és el que ha canviat el teu patrimoni aquest mes.' : 'de moment. El mes encara no s\'ha acabat.'}</p>
    ${kv([db.txs.length && ['Has aportat a inversions', sgn(r.put), r.put < 0 ? 'Has retirat més del que has posat' : ''], db.txs.length && ['Has guanyat amb inversions', sgn(r.gain), r.base ? `${pct(r.gain / (r.base + Math.max(0, r.put)))} del que hi tenies` : '', dir(r.gain)], acc && ['Has estalviat', sgn(r.saved), 'Ingressos menys retirades dels comptes'], acc && ['Interessos de l\'estalvi', sgn(r.interest), '', dir(r.interest)], any && ['Has tornat dels préstecs', sgn(r.back), `I has pagat ${eur(r.paid)} d'interessos`], house && ['La casa', sgn(r.home), 'Segons l\'índex, canvia un cop per trimestre', dir(r.home)]])}
    ${db.txs.some(guessed) ? EST : ''}<p class="note">El que hi afegeixes per primer cop, com un préstec o la casa, no compta com a canvi del mes.</p>`);
  $('#mm').onchange = e => monthClose(e.target.value);
}

/* ---------- Fites ---------- */
export const STEPS = [500, 1000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000, 2000000, 5000000];
const GAINS = [100, 250, 500, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000, 200000, 500000, 1000000];
/** Fites superades (amb el primer dia) i la següent. pts: [[data, valor]] */
export function steps(pts, list) { const now = pts.at(-1)?.[1] || 0, done = []; let i = 0; for (const [d, v] of pts) while (i < list.length && v >= list[i]) done.push([list[i++], d]); return { now, done, next: list.find(x => x > now && !done.some(y => y[0] === x)) || list.find(x => x > now) }; }
function putSeries() { const h = history(backdate(db.txs, today()), today()); let s = 0; return { h, put: h.map(p => [p.d, s += p.flow]) }; }
/** Avisa una sola vegada quan es passa una fita d'aportacions. */
export function newMilestone() {
  if (!db.txs.length || db.txs.some(guessed) && !db.txs.some(t => !t.open)) return null; const { put } = putSeries(), top = steps(put, STEPS).done.at(-1)?.[0] || 0, old = db.ui.mile;
  if (top !== old) { db.ui.mile = Math.max(top, old || 0); save(); } return old != null && top > old ? `Fita nova: ja has invertit més de ${db.ui.hide ? 'el que et proposaves' : eur0(top) + ' €'}` : null;
}
export function milestones() {
  const { h, put } = putSeries(), N = netHistory(), net = N.pts.filter(p => p.d >= (N.whole || '')).map(p => [p.d, p.v]), rows = [['Diners invertits', put, STEPS], ['Valor de les inversions', h.map(p => [p.d, p.value]), STEPS], ['Guany de les inversions', h.map(p => [p.d, p.gain]), GAINS], db.accounts.length + db.loans.length && ['Patrimoni net', net, STEPS]].filter(r => r && r[1].length > 1);
  const E = v => db.ui.hide ? '•••• €' : eur0(v) + ' €', loans = db.loans.map(l => { const v0 = l.bal[0][1], r = 1 - T.loanAt(l, today()) / v0, tb = T.loanTable(l, today()) || [], next = [.1, .25, .5, .75, 1].find(x => r < x - 1e-9), hit = next && tb.find(x => x.left <= v0 * (1 - next) + .005); return { l, r, next, hit }; }).filter(x => x.next && x.l.bal[0][1] > 0);
  show('Fites', !rows.length && !loans.length ? '<p class="note">Quan hi hagi moviments, aquí veuràs les fites que vas superant.</p>' : `${rows.map(([n, p, L]) => { const s = steps(p, L), lo = s.done.at(-1); return `<h2 class="sp">${n}</h2>${s.next ? `<div class="row" style="margin-top:6px"><span>${E(s.now)}</span><b>${E(s.next)}</b></div><div class="meter" style="margin:6px 0"><div style="width:${Math.max(0, Math.min(100, s.now / s.next * 100))}%"></div></div><p class="note" style="margin:0">Et falten ${eur(s.next - s.now)} per a la pròxima fita.</p>` : ''}
    ${lo ? `<details><summary>${s.done.length === 1 ? '1 fita superada' : `${s.done.length} fites superades`}<small>L'última, ${E(lo[0])}, ${theDay(lo[1])}</small></summary>${kv([...s.done].reverse().map(([v, d]) => [E(v), date(d)]))}</details>` : ''}`; }).join('')}
    ${loans.length ? `<h2 class="sp">Préstecs</h2>${kv(loans.map(({ l, r, next, hit }) => [esc(l.name), `${share(r, 0)} tornat`, next === 1 ? hit ? `Acabat del tot el ${monthYear(hit.d)}` : '' : hit ? `Arribaràs al ${share(next, 0)} el ${monthYear(hit.d)}` : '']))}` : ''}<p class="note">Si vols una fita a mida, crea-la a Objectius d'estalvi.</p>`);
}

/* ---------- Com ha canviat el repartiment ---------- */
export function weights() {
  const txs = backdate(mine(), today()), first = txs.map(t => t.d).sort()[0]; if (!first) return show('Com ha canviat el repartiment', '<p class="note">Encara no hi ha moviments.</p>');
  let by = 'fund', r = 'Max'; const ds = [], n = Math.max(1, Math.ceil((Date.parse(today()) - Date.parse(first)) / 864e5 / 150)); for (let d = first; d < today(); d = addDays(d, n)) ds.push(d); ds.push(today());
  const P = [...new Set(txs.map(t => t.p))].map(p => txs.filter(t => t.p === p)), at0 = ds.map(d => { const o = {}; for (const l of P) for (const [f, x] of Object.entries(replay(l, d).pos)) if (x.n > EPS) o[f] = (o[f] || 0) + x.n * quote(f, d); return o; });
  show('Com ha canviat el repartiment', `${seg([['fund', 'Fons'], ['reg', 'Regió']], by, 'wb', 'Repartiment per')}<div class="chart" id="tc"></div><div style="margin:10px 0">${seg(['6M', '1A', 'Max'].map(k => [k, k]), r, 'wr', 'Període')}</div><div id="wl"></div>${mine().some(guessed) ? EST : ''}`);
  const draw = () => {
    const key = f => by === 'fund' ? f : fund(f).region || guessRegion(fund(f).name), rows = at0.map((o, i) => { const g = {}; for (const f in o) g[key(f)] = (g[key(f)] || 0) + o[f]; const s = sum(Object.values(g), v => v); for (const k in g) g[k] = s ? g[k] / s : 0; return { d: ds[i], g }; }), show = cut(rows, r), ks = [...new Set(show.flatMap(x => Object.keys(x.g)))], end = show.at(-1)?.g || {}, first = show[0]?.g || {};
    ks.sort((a, b) => (end[b] || 0) - (end[a] || 0)); const colr = k => by === 'fund' ? colorOf(k) : col(REG.indexOf(k)), nm = k => by === 'fund' ? fund(k).name : k;
    lineChart($('#tc'), { pts: show.map(x => { let s = 0; const p = { d: x.d, g: x.g }; ks.forEach((k, i) => { p['k' + i] = s += x.g[k] || 0; }); return p; }), bounds: [0, 1], axis: v => `${num(v * 100, 0)} %`, label: 'Pes de cada part al llarg del temps', lines: ks.map((k, i) => ({ key: 'k' + i, name: nm(k), color: colr(k), solid: true })), tip: p => ks.filter(k => p.g[k] > .001).map(k => `<span class="tl"><i style="background:${colr(k)}"></i>${esc(cutName(nm(k)))} ${share(p.g[k])}</span>`).join('') + date(p.d) });
    $('#wl').innerHTML = `<ul class="list">${ks.map(k => { const a = first[k] || 0, b = end[k] || 0; return `<li class="item"><span class="n"><span class="sw" style="background:${colr(k)}"></span>${esc(nm(k))}</span><span class="r v">${share(b)}</span><span class="s">${share(a)} ${theDay(show[0].d)}</span><span class="r s">${Math.abs(b - a) < .0005 ? 'Igual' : `${b > a ? '+' : '−'}${num(Math.abs(b - a) * 100, 1)} punts`}</span></li>`; }).join('')}</ul>`;
  };
  $$('[data-wb]').forEach(b => b.onclick = () => { by = b.dataset.wb; $$('[data-wb]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); }); $$('[data-wr]').forEach(b => b.onclick = () => { r = b.dataset.wr; $$('[data-wr]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); }); draw();
}
const REG = ['Estats Units', 'Europa', 'Japó', 'Pacífic', 'Emergents', 'Global', 'Altres', 'Cripto', 'Or'], cutName = n => n.length > 26 ? n.slice(0, 25) + '…' : n;

/* ---------- Monedes ---------- */
// Pes aproximat de cada moneda a l'índex de cada regió (fitxes de l'MSCI, 30 de novembre de 2026; la part de l'euro i la resta són una aproximació).
const EXPO = { 'Estats Units': { USD: 1 }, Europa: { EUR: .52, GBP: .23, CHF: .15, Altres: .1 }, 'Japó': { JPY: 1 }, 'Pacífic': { AUD: .64, HKD: .18, SGD: .16, Altres: .02 }, Emergents: { 'Monedes emergents': 1 }, Global: { USD: .73, EUR: .08, JPY: .06, GBP: .04, CAD: .03, CHF: .02, Altres: .04 }, Cripto: { Cripto: 1 }, Or: { Or: 1 } };
const CNAME = { USD: 'Dòlar dels Estats Units', EUR: 'Euro', GBP: 'Lliura esterlina', JPY: 'Ien japonès', CHF: 'Franc suís', AUD: 'Dòlar australià', HKD: 'Dòlar de Hong Kong', SGD: 'Dòlar de Singapur', CAD: 'Dòlar canadenc', Altres: 'Altres monedes', Or: 'Or' };
export function exposure(rows) {
  const out = {}; for (const { f, value } of rows) { const n = f.name || '', reg = f.region || guessRegion(n), e = /hedged|cobert|\bh\b.*eur/i.test(n) ? { EUR: 1 } : /zona euro|eurozone|\bemu\b|euro ?stoxx/i.test(n) ? { EUR: 1 } : EXPO[reg] || { [f.ccy || 'EUR']: 1 }; for (const k in e) out[k] = (out[k] || 0) + value * e[k]; }
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
}
export function currencies() {
  const { S, ids } = data(), rows = exposure(ids.map(f => ({ f: fund(f), value: S.funds[f].value }))), tot = sum(rows, r => r[1]); if (!tot) return show('Quant depens de cada moneda', '<p class="note">Encara no tens cap fons.</p>');
  const max = rows[0][1], real = rows.filter(r => !['EUR', 'Altres', 'Cripto', 'Or', 'Monedes emergents'].includes(r[0])), out = tot - (rows.find(r => r[0] === 'EUR')?.[1] || 0);
  show('Quant depens de cada moneda', `<p class="mid">${share(out / tot, 0)}</p><p style="margin:0">del que tens invertit depèn d'una moneda que no és l'euro, encara que compris els fons en euros.</p><div style="margin-top:12px">${rows.map(([k, v]) => `<div class="bar"><span>${CNAME[k] || esc(k)}</span><span>${eur(v)} · ${share(v / tot, 0)}</span><div class="t"><div style="left:0;width:${v / max * 100}%;background:var(--s1);border-radius:0 4px 4px 0"></div></div></div>`).join('')}</div>
    ${real.length ? `<h2 class="sp">Si una moneda cau un 10 % respecte de l'euro</h2>${kv(real.slice(0, 4).map(([k, v]) => [CNAME[k] || k, sgn(-v * .1), `${pct(-v * .1 / tot)} de la cartera`, 'down']))}<p class="note">I si puja un 10 %, el mateix però a favor. No té en compte que les empreses també es mouen quan canvia la moneda.</p>` : ''}
    <p class="note">És una aproximació segons la regió de cada fons i els pesos dels índexs MSCI a finals de novembre del 2026. Si la regió d'un fons no és bona, canvia-la a Edita el fons.</p>`);
}

/* ---------- Or físic ---------- */
export const GOLD = 'XAU-G';
/** L'or es guarda en grams d'or pur. El Worker en dona el preu en dòlars per gram. */
export function goldSheet(update) {
  if (!db.ports.length) return toast('Primer crea una cartera');
  show('Or físic', `<form id="gg"><label>Cartera<select name="p">${db.ports.filter(p => !p.pension).map(p => `<option value="${esc(p.id)}" ${p.id === db.ui.port || /\bor\b/i.test(p.name) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="+">Una cartera nova, «Or»</option></select></label><div class="two">${field('g', 'Pes (grams)', '', 'required')}<label>Puresa<select name="k"><option value="0.9999">999,9 (lingot)</option><option value="0.999">999</option><option value="0.9167">916,7 (22 quirats)</option><option value="0.9">900 (monedes antigues)</option><option value="0.75">750 (18 quirats)</option></select></label>${field('e', 'Què vas pagar (€)', '', 'required')}<label>Data<input type="date" name="d" value="${today()}" max="${today()}" required></label></div><p class="note">Una unça són 31,1 grams. El valor és el del mercat: en vendre-la, una botiga te'n donarà una mica menys.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Desa</button></div></form>`);
  $('#gg').onsubmit = async e => {
    e.preventDefault(); const F = e.target.elements, g = parseNum(F.g.value), paid = parseEur(F.e.value); if (!(g > 0) || !(paid > 0)) return say('El pes i el que vas pagar han de ser més grans que zero.'); const b = e.submitter; if (b) b.disabled = true;
    await loadFx('USD', addDays(F.d.value, -10)); if (!hasFx('USD')) { if (b) b.disabled = false; return say('No s\'ha pogut consultar el canvi del dòlar. Torna-ho a provar amb connexió.'); }
    let k = Object.keys(db.funds).find(x => db.funds[x].symbol === GOLD), p = F.p.value; if (!k) { k = uid(); db.funds[k] = { name: 'Or físic (grams)', isin: '', symbol: GOLD, ccy: 'USD', region: 'Or', ter: 0 }; }
    if (p === '+') { p = uid(); db.ports.push({ id: p, name: 'Or', prev: false }); }
    const n = +(g * F.k.value).toFixed(4), fx = fxAt('USD', F.d.value); db.txs.push({ id: uid(), p, f: k, d: F.d.value, t: 'buy', n, px: +(paid / n / fx).toFixed(6), fx, note: `${num(g, 2)} g de puresa ${num(F.k.value * 1000, 1)}` }); changed('Or apuntat'); update(true);
  };
}

/* ---------- Importació de Trading 212 i Revolut ---------- */
export async function brokerSheet(B, port, update) {
  const seen = new Set(db.txs.map(t => t.id)), ops = B.ops.filter(o => !seen.has(o.id)), same = B.ops.length - ops.length, by = {}; for (const o of ops) (by[o.key] ??= []).push(o);
  const got = new Set(db.divs.map(x => x.id)), divs = (B.divs || []).filter(x => !got.has(x.id)), keys = Object.keys(by), known = k => { const o = by[k]?.[0] || divs.find(x => x.key === k); return Object.entries(db.funds).find(([, f]) => o.isin && f.isin === o.isin || !o.isin && o.symbol && f.symbol === o.symbol)?.[0]; }, own = db.ports.find(p => p.name === B.src), n = t => ops.filter(o => o.t === t).length, lost = `${B.other ? ` Hi ha ${B.other === 1 ? '1 línia' : `${B.other} línies`} que no són compres ni vendes (ingressos, interessos) i no s'apunten.` : ''}`;
  if (!ops.length && !divs.some(x => known(x.key))) return show(B.src, `<p>${same ? '<b>No hi ha res de nou:</b> ja ho tens tot apuntat.' : 'En aquest fitxer no hi ha cap compra ni cap venda.'}${lost}</p>`);
  show(B.src, `<form id="xf"><label>Cartera<select name="p">${own ? '' : `<option value="+">Una cartera nova, «${B.src}»</option>`}${db.ports.map(p => `<option value="${esc(p.id)}" ${p === own ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <ul class="pts">${n('buy') ? `<li><b>${n('buy') === 1 ? '1 compra nova' : `${n('buy')} compres noves`}</b></li>` : ''}${n('sell') ? `<li><b>${n('sell') === 1 ? '1 venda nova' : `${n('sell')} vendes noves`}</b></li>` : ''}${divs.length ? `<li><b>${divs.length === 1 ? '1 dividend nou' : `${divs.length} dividends nous`}</b></li>` : ''}${same ? `<li>${same} ja hi eren i no es repeteixen</li>` : ''}</ul>${B.split ? '<div class="warn" style="margin:10px 0 0">Aquest fitxer té divisions d\'accions (splits), que l\'app no sap apuntar. Revisa les participacions d\'aquestes accions després d\'importar.</div>' : ''}
    <details ${keys.length > 6 ? '' : 'open'} ${keys.length ? '' : 'hidden'}><summary>Què és cada nom</summary>${keys.map((k, i) => `<label>${esc(by[k][0].name)}${by[k][0].isin ? ` (${esc(by[k][0].isin)})` : ''}<select data-n="${i}"><option value="+">Afegeix-lo a l'app</option>${Object.entries(db.funds).map(([f, x]) => `<option value="${esc(f)}" ${f === known(k) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="">No l'importis</option></select></label>`).join('')}</details>
    <p class="note">${lost.trim()} Si una part l'has apuntat abans a mà, tria «No l'importis» perquè no quedi duplicada.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Apunta-ho</button></div></form>`);
  $('#xf').onsubmit = async e => {
    e.preventDefault(); const F = e.target.elements, b = e.submitter, node = $('.in', sheet), map = Object.fromEntries($$('[data-n]').map(s => [keys[s.dataset.n], s.value])), made = []; if (b) { b.disabled = true; b.textContent = 'Consultant preus…'; }
    const undoFunds = () => { for (const k of made) if (!db.txs.some(t => t.f === k)) { delete db.funds[k]; delete cache[k]; } };
    for (const k of keys) if (map[k] === '+') { const o = by[k][0], id = uid(); db.funds[id] = { name: o.name, isin: o.isin, symbol: o.isin ? '' : o.symbol, ccy: o.symbol?.endsWith('-EUR') ? 'EUR' : o.ccy, ...(o.symbol?.endsWith('-EUR') && { region: 'Cripto' }) }; made.push(id); map[k] = id; }
    const use = ops.filter(o => map[o.key]), inc = divs.map(x => ({ ...x, f: x.key in map ? map[x.key] : known(x.key) })).filter(x => x.f), first = [...use, ...inc].map(o => o.d).sort()[0]; if (!use.length && !inc.length) { undoFunds(); if (b) { b.disabled = false; b.textContent = 'Apunta-ho'; } return say('No has triat res per importar.'); }
    await update(true); const cs = new Set([...use.flatMap(o => [o.ccy, fund(map[o.key]).ccy]), ...inc.flatMap(x => [x.ccy, x.tc || 'EUR'])]); cs.delete('EUR'); await Promise.all([...cs].map(c => loadFx(c, addDays(first, -10)))); if (!node.isConnected) { undoFunds(); save(); return; }
    const need = inc.some(x => [x.ccy, x.tc || 'EUR'].some(c => c !== 'EUR' && !cache['FX:' + c]?.p?.length)) || use.some(o => [o.eur == null && o.ccy, fund(map[o.key]).ccy].some(c => c && !hasFx(c))); if (need) { undoFunds(); save(); if (b) { b.disabled = false; b.textContent = 'Apunta-ho'; } return say('No s\'ha pogut consultar el canvi d\'alguna moneda. Torna-ho a provar amb connexió.'); }
    let p = F.p.value; const newPort = p === '+'; if (newPort) { p = uid(); db.ports.push({ id: p, name: B.src, prev: false }); }
    const txs = use.map(o => toTx(o, { p, f: map[o.key], ccy: fund(map[o.key]).ccy, rate: fxAt })), ids = new Set(txs.map(t => t.id)), dv = inc.map(x => ({ id: x.id, p, f: x.f, d: x.d, eur: +(x.amt * fxAt(x.ccy, x.d)).toFixed(2), ...(x.tax && { tax: +(x.tax * fxAt(x.tc, x.d)).toFixed(2) }) })), dn = new Set(dv.map(x => x.id)); db.txs = [...db.txs, ...txs]; db.divs = [...db.divs, ...dv]; db.ui.port = p; view.page = 'inv'; view.tab = 'fons';
    changed([txs.length && (txs.length === 1 ? '1 moviment' : `${txs.length} moviments`), dv.length && (dv.length === 1 ? '1 dividend' : `${dv.length} dividends`)].filter(Boolean).join(' i ') + (txs.length + dv.length === 1 ? ' apuntat' : ' apuntats'), () => { db.divs = db.divs.filter(x => !dn.has(x.id)); db.txs = db.txs.filter(t => !ids.has(t.id)); undoFunds(); if (newPort && !db.txs.some(t => t.p === p)) db.ports = db.ports.filter(x => x.id !== p); save(); on.render(); }); update(true);
  };
}

/* ---------- Còpies automàtiques ---------- */
const COPIES = 'copies-proinvest', KEEP = 10; let wait;
/** Guarda com queden les dades cada dia, al mateix dispositiu. */
export function dailyCopy(now) {
  if (!globalThis.caches || !db.txs.length && !db.accounts.length && !db.loans.length) return; clearTimeout(wait);
  const go = async () => { try { const c = await caches.open(COPIES); await c.put('/' + today(), new Response(JSON.stringify(backup()))); const k = (await c.keys()).sort((a, b) => a.url < b.url ? 1 : -1); await Promise.all(k.slice(KEEP).map(x => c.delete(x))); } catch { /* sense espai no hi ha còpia, i l'app continua igual */ } };
  if (now) return go(); wait = setTimeout(go, 1500);
}
export async function copiesSheet() {
  const c = await caches.open(COPIES), l = []; for (const k of await c.keys()) { try { l.push([new URL(k.url).pathname.slice(1), await (await c.match(k)).json()]); } catch { /* malmesa: no es mostra */ } } l.sort((a, b) => a[0] < b[0] ? 1 : -1);
  show('Còpies dels últims dies', `<p class="note" style="margin-top:0">L'app en guarda una de cada dia que la fas servir, fins a ${KEEP}. Serveixen per desfer un error, però si perds el mòbil es perden també: per a això tens la sincronització o el fitxer.</p>${l.length ? `<ul class="list">${l.map(([d, o], i) => `<li class="item"><span class="n">${d === today() ? 'Avui' : date(d, { weekday: 'long', day: 'numeric', month: 'long' })}</span><span class="r"><button class="btn" data-cp="${i}">Recupera-la</button></span><span class="s">${o.txs.length} moviments · ${(o.accounts?.length || 0) + (o.loans?.length || 0)} comptes i préstecs</span></li>`).join('')}</ul>` : '<p class="note">Encara no n\'hi ha cap.</p>'}`);
  $$('[data-cp]').forEach(b => b.onclick = () => {
    if (!b.dataset.ok) { $$('[data-cp]').forEach(x => { delete x.dataset.ok; x.textContent = 'Recupera-la'; }); b.dataset.ok = 1; b.textContent = 'Segur? Substitueix'; return; }
    const put = o => { const saved = db.ui.saved; restore(o); db.ui.saved = saved; save(); on.render(); }, old = backup(); try { put(l[b.dataset.cp][1]); } catch (e) { return toast(e.message); } changed('Còpia recuperada', () => put(old)); on.update?.(true);
  });
}

/* ---------- Cercador ---------- */
export function searchSheet(more) {
  const go = (at, n, s, w = '') => ({ at, n, s, k: plain(`${n} ${s} ${w}`) }), L = [
    ...Object.entries(db.funds).map(([id, f]) => go(`data-fund="${esc(id)}"`, f.name, 'Fons', `${f.isin} ${f.symbol} ${f.region || guessRegion(f.name)}`)),
    ...db.ports.map(p => go(`data-go="inv" data-port="${esc(p.id)}"`, p.name, 'Cartera')),
    ...db.accounts.map(a => go(`data-account="${esc(a.id)}"`, a.name, a.kind)), ...db.loans.map(l => go(`data-loan="${esc(l.id)}"`, l.name, 'Préstec', 'quadre amortitzacio')), ...db.bills.map(b => go(`data-bill="${esc(b.id)}"`, b.name, 'Despesa de la casa')), ...db.goals.map(g => go(`data-goal="${esc(g.id)}"`, g.name, 'Objectiu')),
    ...TOOLS.flatMap(([g, l]) => l.map(([k, n]) => go(`data-tool="${k}"`, n, g))), ...more.map(x => go(...x)), ...Object.values(WORDS).map(([n, t]) => go('data-tool="glossary"', n, 'Glossari', t))];
  show('Busca', `<input type="search" id="sq" placeholder="Fons, moviments, comptes, eines…" aria-label="Busca a tota l'app" autocomplete="off"><ul class="list" id="sr" aria-live="polite" style="margin-top:8px"></ul>`);
  const li = x => `<li><button class="item" ${x.at}><span class="n">${esc(x.n)}</span><span class="r s">${esc(x.s)}</span></button></li>`, draw = () => { const q = plain($('#sq').value).split(/\s+/).filter(Boolean); if (!q.length) { $('#sr').innerHTML = '<li class="note">Escriu el que busques: «or», «hipoteca», «octubre 2025»…</li>'; return; }
    const hit = L.filter(x => q.every(w => x.k.includes(w))).sort((a, b) => plain(b.n).startsWith(q[0]) - plain(a.n).startsWith(q[0])), tx = db.txs.map(t => ({ t, k: plain([fund(t.f).name, t.to ? fund(t.to.f).name : '', { buy: 'Compra', sell: 'Venda', transfer: 'Traspàs' }[t.t], t.note || '', ...(t.tags || []).map(x => '#' + x), date(t.d, { day: 'numeric', month: 'long', year: 'numeric' })].join(' ')) })).filter(x => q.every(w => x.k.includes(w))).sort((a, b) => a.t.d < b.t.d ? 1 : -1);
    $('#sr').innerHTML = hit.slice(0, 20).map(li).join('') + tx.slice(0, 15).map(({ t }) => `<li><button class="item" data-tx="${esc(t.id)}"><span class="n">${esc(fund(t.f).name)}</span><span class="r v">${eur(t.n * t.px * (t.fx || 1))}</span><span class="s">${{ buy: 'Compra', sell: 'Venda', transfer: 'Traspàs' }[t.t]} · ${date(t.d)}</span></button></li>`).join('') + (tx.length > 15 ? `<li class="note">I ${tx.length - 15} moviments més. Afina la cerca o mira'ls a Inversions → Moviments.</li>` : '') || '<li class="note">No s\'ha trobat res.</li>'; };
  $('#sq').oninput = draw; draw(); $('#sq').focus();
}
