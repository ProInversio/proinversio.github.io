// Eines d'inversions: mapa de colors, qui ha guanyat, tot de cop, seguiment de l'índex, dividends, notes i comissions per fons.
import { at, addDays, parseEur, replay, EPS } from './core.js';
import { db, cache, uid, save, loadInfo, loadIndex, terOf, INDEXES } from './store.js';
import { fund, prices, quote, fxAt, summary, history, backdate, atMarket, guessed } from './calc.js';
import * as T from './tools.js';
import { lineChart } from './chart.js';
import { esc, eur0, num, pct, date, dir, theDay, ofDay } from './format.js';
import { $, $$, sheet, today, eur, sgn, seg, legend, mine, show, say, on, changed, erasing, term, sinceNote } from './ui.js';
import { kv, stat, field, share, axis, data, EST } from './toolsui.js';
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);

/* ---------- Què ha fet cada fons en un període ---------- */
const SPAN = [['1', 'Últim dia'], ['7', '7 dies'], ['m', 'Mes'], ['y', 'Any'], ['t', 'Total']], CAP = { 1: .02, 7: .04, m: .06, y: .2, t: .4 };
const start = k => k === '7' ? addDays(today(), -7) : k === 'm' ? addDays(today().slice(0, 8) + '01', -1) : addDays(today().slice(0, 4) + '-01-01', -1);
/** [{ f, gain, base, value }] del període, de més a menys guany. Les aportacions no compten com a guany. */
export function moves(txs, k, day) {
  const S = summary(txs, day);
  if (k === '1') return Object.keys(S.funds).filter(f => S.funds[f].n > EPS && S.funds[f].dayPct != null).map(f => { const x = S.funds[f]; return { f, gain: x.day, base: x.value - x.day, value: x.value }; }).sort((a, b) => b.gain - a.gain);
  if (k === 't') return Object.keys(S.funds).filter(f => S.funds[f].n > EPS).map(f => ({ f, gain: S.funds[f].gain, base: S.funds[f].cost, value: S.funds[f].value })).sort((a, b) => b.gain - a.gain);
  return movesFrom(txs, S, k.length > 1 ? k : start(k), day);
}
function movesFrom(txs, S, from, day) {
  const n0 = {}, net = {}, put = {}, add = (f, v) => { net[f] = (net[f] || 0) + v; if (v > 0) put[f] = (put[f] || 0) + v; };
  for (const p of new Set(txs.map(t => t.p))) { const st = replay(txs.filter(t => t.p === p), from); for (const f in st.pos) n0[f] = (n0[f] || 0) + st.pos[f].n; }
  for (const t of txs) if (t.d > from && t.d <= day) {
    const v = t.n * t.px * (t.fx || 1); if (t.t === 'buy') add(t.f, v + (t.fee || 0)); else if (t.t === 'sell') add(t.f, (t.fee || 0) - v);
    else { add(t.f, -v); add(t.to.f, v); }
  }
  return [...new Set([...Object.keys(n0), ...Object.keys(net)])].filter(f => n0[f] > EPS || net[f]).map(f => { const v0 = (n0[f] || 0) * quote(f, from), v1 = S.funds[f]?.value || 0; return { f, gain: v1 - v0 - (net[f] || 0), base: v0 + (put[f] || 0), value: v1 }; }).sort((a, b) => b.gain - a.gain);
}
/** Rectangles amb l'àrea proporcional al valor, tan quadrats com es pugui. Torna [{ x, y, w, h }] en el mateix ordre (de gran a petit). */
export function squares(vals, W, H) {
  const total = vals.reduce((a, b) => a + b, 0), out = []; let x = 0, y = 0, w = W, h = H, i = 0; const A = vals.map(v => v / total * W * H);
  while (i < A.length) {
    const side = Math.min(w, h), bad = r => { const s = r.reduce((a, b) => a + b, 0); return Math.max(...r.map(a => Math.max(side * side * a / (s * s), s * s / (side * side * a)))); };
    let n = 1; while (i + n < A.length && bad(A.slice(i, i + n + 1)) <= bad(A.slice(i, i + n))) n++;
    const row = A.slice(i, i + n), s = row.reduce((a, b) => a + b, 0), t = s / side; let o = 0;
    for (const a of row) { const l = a / t; out.push(w >= h ? { x, y: y + o, w: t, h: l } : { x: x + o, y, w: l, h: t }); o += l; }
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; } i += n;
  }
  return out;
}
let span = '1';
const spans = redraw => { $$('[data-sp]').forEach(b => b.onclick = () => { span = b.dataset.sp; redraw(); }); }, GUESS = k => k !== 't' && k !== '1' && mine().some(guessed) ? EST : '';
export function heatmap() {
  show('Mapa de colors', '<div id="hm"></div>'); const draw = () => {
    const l = moves(mine(), span, today()).filter(x => x.value > .005).sort((a, b) => b.value - a.value), tot = sum(l, x => x.value); if (!l.length) { $('#hm').innerHTML = '<p class="note">Encara no hi ha cap fons amb valor.</p>'; return; }
    const W = 100, H = 82, q = squares(l.map(x => x.value), W, H);
    $('#hm').innerHTML = `${seg(SPAN, span, 'sp', 'Període')}<div id="tree">${l.map((x, i) => { const r = x.base ? x.gain / x.base : 0, b = q[i], big = b.w > 26 && b.h > 14; return `<button data-fund="${esc(x.f)}" aria-label="${esc(fund(x.f).name)}: ${pct(r)}, el ${share(x.value / tot)} de la cartera" style="left:${b.x}%;top:${b.y / H * 100}%;width:${b.w}%;height:${b.h / H * 100}%"><span style="background:color-mix(in oklab,var(--${r < 0 ? 'f8' : 's1'}) ${Math.round(Math.min(1, Math.abs(r) / CAP[span]) * 52)}%,var(--soft))">${big ? `<b>${pct(r)}</b><small>${esc(fund(x.f).name)}</small>` : b.w > 15 && b.h > 7 ? `<small>${pct(r).replace(/,\d+/, '')}</small>` : ''}</span></button>`; }).join('')}</div>
      <p class="note">Com més gran és el quadre, més hi tens. Blau si ha pujat i vermell si ha baixat; com més fort és el color, més s'ha mogut.</p>${GUESS(span)}<ul class="list">${l.map(x => `<li class="item" style="padding:9px 0"><span>${esc(fund(x.f).name)}</span><span class="r ${dir(x.gain)}">${pct(x.base ? x.gain / x.base : 0)}</span><span class="s">${share(x.value / tot)} de la cartera</span></li>`).join('')}</ul>`; spans(draw);
  }; draw();
}
export function movers() {
  show('Qui ha guanyat i qui ha perdut', '<div id="hm"></div>'); const draw = () => {
    const l = moves(mine(), span, today()), tot = sum(l, x => x.gain), base = sum(l, x => x.base), max = Math.max(.01, ...l.map(x => Math.abs(x.gain))), neg = l.some(x => x.gain < 0), all = l.every(x => x.gain <= 0);
    $('#hm').innerHTML = `${seg(SPAN, span, 'sp', 'Període')}<p class="mid ${dir(tot)}" style="margin-top:16px">${sgn(tot)}</p><p style="margin:0">${pct(base ? tot / base : null)} ${span === '1' ? 'l\'últim dia amb valors' : span === '7' ? 'els últims 7 dies' : span === 'm' ? 'aquest mes' : span === 'y' ? 'aquest any' : 'des que ho tens'}.</p>${GUESS(span)}
      <div style="margin-top:12px">${l.map(x => { const w = Math.abs(x.gain) / max * (neg && !all ? 50 : 100), left = neg && !all ? (x.gain < 0 ? 50 - w : 50) : 0; return `<div class="bar"><span>${esc(fund(x.f).name)}</span><span class="${dir(x.gain)}">${sgn(x.gain)} · ${pct(x.base ? x.gain / x.base : 0)}</span><div class="t"><div style="left:${left}%;width:${w}%;background:${x.gain < 0 ? 'var(--f8)' : 'var(--s1)'};border-radius:4px"></div></div></div>`; }).join('') || '<p class="note">Encara no hi ha valors per comparar.</p>'}</div>
      <p class="note">El que has aportat no compta com a guany. No hi entren les comissions del compte${span === 't' ? ', ni el que ja has cobrat de les vendes' : ''}. Cada fons publica el seu valor quan pot, i algun pot anar un dia o dos endarrere.</p>`; spans(draw);
  }; draw();
}

/* ---------- Tot de cop o a poc a poc ---------- */
/** Què hi hauria si tot s'hagués posat el primer dia. h: històric amb value i flow; idx: rendiment en base 100. */
export function lump(h, idx) {
  const I = new Map(idx), put = sum(h, p => Math.max(0, p.flow)), i0 = I.get(h[0].d); let out = 0; if (!i0 || !(put > 0)) return null;
  const pts = h.map(p => { const i = I.get(p.d); if (p.flow < 0) out -= p.flow / i; return { d: p.d, value: p.value, lump: i * (put / i0 - out) }; }); return { put, pts };
}
export function allAtOnce() {
  const { idx, txs, est } = data(), h = history(backdate(atMarket(txs), today()), today()), r = h.length > 1 && lump(h, idx);
  if (est) return show('I si ho haguessis posat tot de cop?', '<p class="note">Per calcular-ho calen les dates reals de les teves compres. Importa-les des de Moviments.</p>'); if (!r) return show('I si ho haguessis posat tot de cop?', '<p class="note">Encara no hi ha prou dies.</p>');
  const b = r.pts.at(-1), d = b.lump - b.value;
  show('I si ho haguessis posat tot de cop?', `<p class="mid ${dir(d)}">${sgn(d)}</p><p style="margin:0">${Math.abs(d) < 1 ? 'Seria pràcticament igual' : d > 0 ? 'És el que tindries de més' : 'És el que tindries de menys'} si ${theDay(h[0].d, { day: 'numeric', month: 'long', year: 'numeric' })} haguessis invertit de cop els ${eur(r.put)} que has anat posant.</p><div class="chart" id="tc"></div>${legend([['La teva cartera', 'var(--s1)'], ['Tot el primer dia', 'var(--f2)']])}
    ${kv([['Ara tens', eur(b.value)], ['Tindries', eur(b.lump)]])}<p class="note">Es fa servir el rendiment real de la teva cartera, amb els fons que tenies cada dia. Si el mercat puja, posar-ho tot al principi hauria anat millor, i si baixa, pitjor: només se sap després. I potser el primer dia encara no tenies aquests diners.${esc(sinceNote(txs))}</p>`);
  lineChart($('#tc'), { pts: r.pts, axis, label: 'La teva cartera i la mateixa quantitat invertida el primer dia', lines: [{ key: 'value', name: 'La teva cartera', color: 'var(--s1)' }, { key: 'lump', name: 'Tot el primer dia', color: 'var(--f2)' }], tip: p => `<b>${eur(p.value)}</b><br>De cop ${eur(p.lump)}<br>${date(p.d)}` });
}

/* ---------- Cada fons i el seu índex ---------- */
const BENCH = { ...INDEXES, 'EUNN.DE': 'MSCI Japan', 'SXR1.DE': 'MSCI Pacífic sense Japó', 'IUSN.DE': 'MSCI World Small Cap' };
export const benchOf = n => { for (const [re, k] of [[/small/i, 'IUSN.DE'], [/acwi|all.?world|all.?countr/i, 'IUSQ.DE'], [/emerg/i, 'IS3N.DE'], [/pac[ií]f/i, 'SXR1.DE'], [/jap/i, 'EUNN.DE'], [/s ?& ?p|\b500\b|\busa?\b|u\.s\.|estats units/i, 'SXR8.DE'], [/\bemu\b|euro ?zon/i, 'SXR7.DE'], [/europ/i, 'IMAE.AS'], [/world|develop|global|mundial/i, 'EUNL.DE']]) if (re.test(n)) return k; return ''; };
export async function tracking() {
  const { ids } = data(), pick = f => fund(f).bench ?? (/-(EUR|USD)$/.test(fund(f).symbol || '') ? '' : benchOf(fund(f).name)); if (!ids.length) return show('Cada fons i el seu índex', '<p class="note">Encara no tens cap fons.</p>');
  show('Cada fons i el seu índex', '<p class="note">Consultant els índexs…</p>'); const node = $('.in', sheet), from = addDays(today(), -366); await Promise.all([...new Set(ids.map(pick).filter(Boolean))].map(k => loadIndex(k, from))); if (!node.isConnected) return;
  const row = f => {
    const k = pick(f), p = prices(f), q = k && cache['_index:' + k]?.p, sel = `<label style="margin:6px 0 0">Índex<select data-bn="${esc(f)}" style="min-height:44px"><option value="">Cap</option>${Object.entries(BENCH).map(([s, n]) => `<option value="${s}" ${s === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`; if (!k) return `<h2 class="sp">${esc(fund(f).name)}</h2>${sel}`;
    if (!q || p.length < 2) return `<h2 class="sp">${esc(fund(f).name)}</h2>${sel}<p class="note">No s'han pogut consultar els valors. Torna-ho a provar amb connexió.</p>`;
    // Es compara entre dies en què hi ha valor de tots dos: si no, el dia que falta semblaria una diferència.
    const Q = new Map(q), same = p.filter(x => x[0] >= from && Q.has(x[0])), a = same[0]?.[0], b = same.at(-1)?.[0]; if (!a || a === b) return `<h2 class="sp">${esc(fund(f).name)}</h2>${sel}<p class="note">Encara no hi ha prou dies en comú.</p>`;
    const mineR = quote(f, b) / quote(f, a) - 1, idxR = Q.get(b) / Q.get(a) - 1, d = mineR - idxR, eu = p.map(x => [x[0], x[1] * fxAt(fund(f).ccy, x[0])]), c = T.similarity(eu, q, today());
    return `<h2 class="sp">${esc(fund(f).name)}</h2>${sel}<div class="stats" style="grid-template-columns:repeat(3,1fr);gap:8px">${stat('El fons', pct(mineR), dir(mineR))}${stat('L\'índex', pct(idxR), dir(idxR))}${stat('Diferència', `${num(d * 100, 2, 2)} punts`, Math.abs(d) < .005 ? '' : dir(d))}</div><p class="note">${Date.parse(b) - Date.parse(a) < 340 * 864e5 ? `Des ${ofDay(a)}. ` : ''}${Math.abs(d) < .01 ? 'El segueix de prop' : Math.abs(d) < .025 ? 'Se n\'ha separat una mica' : 'Se n\'ha separat força: mira si aquest és el seu índex'}${c == null ? '' : `, i es mouen iguals al ${num(Math.max(0, c) * 100, 0)} %`}.</p>`;
  };
  node.innerHTML = node.querySelector('.row').outerHTML + `<p class="note" style="margin-top:0">Què han fet l'últim any, en euros, el fons i un ETF que segueix l'índex.</p>${ids.map(row).join('')}<p class="note">L'ETF també cobra una petita comissió i tanca a una altra hora que els fons, de manera que mig punt o un de diferència és normal. L'índex es tria pel nom del fons: si no és el bo, canvia'l.</p>`;
  $$('[data-bn]').forEach(s => s.onchange = () => { db.funds[s.dataset.bn] = { ...db.funds[s.dataset.bn], bench: s.value }; save(); tracking(); });
}

/* ---------- Dividends i interessos ---------- */
export const divGross = x => x.eur + (x.tax || 0);
/** Interessos nets de cada compte en un any: [{ a, net }]. */
export function interestOf(y) {
  const a = `${+y - 1}-12-31`, b = y === today().slice(0, 4) ? today() : `${y}-12-31`;
  return db.accounts.filter(x => x.bal[0][2] || x.rate || x.was).map(x => ({ a: x, net: T.interest(x.bal, b) - T.interest(x.bal, a) + sum((x.paid || []).filter(p => p[0] > a && p[0] <= b), p => p[1] - p[2]) }));
}
export function income() {
  const P = new Set(mine().map(t => t.p)), l = db.divs.filter(x => db.ui.port === 'all' || db.ui.port === 'watch' || x.p === db.ui.port || P.has(x.p) && db.ui.port === x.p).sort((a, b) => a.d < b.d ? 1 : -1), acc = db.accounts.filter(a => a.bal[0][2] || a.rate || a.was), t = today(), year = t.slice(0, 4);
  const int = y => sum(interestOf(y), x => x.net);
  const ys = [...new Set([year, ...l.map(x => x.d.slice(0, 4)), ...acc.flatMap(x => { const a = +x.bal[0][0].slice(0, 4); return Array.from({ length: +year - a + 1 }, (_, i) => String(a + i)); })])].sort().reverse(), rows = ys.map(y => ({ y, d: sum(l.filter(x => x.d.startsWith(y)), x => x.eur), i: int(y) })), L = addDays(t, -365), last = sum(l.filter(x => x.d > L), x => x.eur);
  show('Dividends i interessos', `<p class="mid up">${sgn(rows[0].d + rows[0].i)}</p><p style="margin:0">cobrats aquest any, ja sense la retenció.</p>${kv(rows.filter(r => r.d || r.i > .005).map(r => [r.y, sgn(r.d + r.i), [r.d && `Dividends ${eur(r.d)}`, r.i > .005 && `Interessos de l'estalvi ${eur(r.i)}`].filter(Boolean).join(' · ')]))}
    ${last ? `<p class="note">Els dividends dels últims 12 mesos són ${eur(last)}, uns ${eur(last / 12)} al mes.</p>` : ''}<h2 class="sp">Dividends</h2>${l.length ? `<ul class="list">${l.map(x => `<li><button class="item" data-div="${esc(x.id)}"><span class="n">${esc(fund(x.f).name)}</span><span class="r v up">${sgn(x.eur)}</span><span class="s">${date(x.d)}</span>${x.tax ? `<span class="r s">${eur(x.tax)} retinguts</span>` : ''}</button></li>`).join('')}</ul>` : '<p class="note">Els fons d\'acumulació, com la majoria de fons indexats, no en paguen: ho reinverteixen sols i ja es veu al seu valor. Això és per a accions i ETF que sí que reparteixen.</p>'}
    <div class="acts"><button class="btn p" data-div="+">Apunta un dividend</button></div>`);
}
export function divForm(id) {
  const x = db.divs.find(d => d.id === id) || { d: today(), p: db.ui.port }, own = Object.keys(db.funds).filter(f => db.txs.some(t => t.f === f || t.to?.f === f));
  if (!own.length) return show('Dividend', '<p class="note">Primer has d\'apuntar la compra de l\'acció o el fons que el paga.</p><div class="acts"><button class="btn p" data-addtx>Afegeix un moviment</button></div>');
  show(x.id ? 'Edita el dividend' : 'Dividend cobrat', `<form id="dv"><label>De quina inversió<select name="f">${own.map(f => `<option value="${esc(f)}" ${f === x.f ? 'selected' : ''}>${esc(fund(f).name)}</option>`).join('')}</select></label>${db.ports.length > 1 ? `<label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === x.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}<label>Dia<input type="date" name="d" value="${x.d}" max="${today()}" required></label>
    <div class="two">${field('eur', 'Has cobrat, net (€)', x.eur, 'required')}${field('tax', 'T\'han retingut (€)', x.tax, 'placeholder="0"')}</div><p class="note">La retenció serveix per al resum de la renda. Si reinverteixes el dividend, apunta també la compra.</p><p class="err" role="alert" hidden></p><div class="acts">${x.id ? '<button type="button" class="btn d" id="dx">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`, 'income');
  $('#dv').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.eur.value), t = F.tax.value.trim() ? parseEur(F.tax.value) : 0; if (!(v > 0)) return say('L\'import ha de ser més gran que zero.'); if (!(t >= 0)) return say('La retenció no és un número vàlid.');
    const own = db.txs.find(q => q.f === F.f.value || q.to?.f === F.f.value), o = { id: x.id || uid(), p: F.p?.value || own.p, f: F.f.value, d: F.d.value, eur: v, ...(t && { tax: t }) }; db.divs = x.id ? db.divs.map(q => q.id === o.id ? o : q) : [...db.divs, o]; save(); on.render(); income(); };
  if (x.id) $('#dx').onclick = () => { const undo = erasing(() => { db.divs = db.divs.filter(q => q.id !== x.id); }); changed('Dividend esborrat', undo); };
}

/* ---------- Notes al gràfic ---------- */
export const notesFor = () => db.notes.filter(n => !n.p || ['all', 'watch'].includes(db.ui.port) || n.p === db.ui.port).sort((a, b) => a.d < b.d ? -1 : 1);
export function notesList() {
  const l = notesFor().reverse();
  show('Notes al gràfic', `${l.length ? `<ul class="list">${l.map(n => `<li><button class="item" data-note="${esc(n.id)}"><span class="n" style="font-weight:500">${esc(n.text)}</span><span class="r s">${date(n.d)}</span></button></li>`).join('')}</ul>` : '<p class="note" style="margin-top:0">Apunta per què vas comprar, canviar de fons o no vendre un dia de caiguda. Sortirà al gràfic, el seu dia, i d\'aquí un temps ho entendràs millor.</p>'}<div class="acts"><button class="btn p" data-note="+">Nota nova</button></div>`);
}
export function noteForm(id) {
  const n = db.notes.find(x => x.id === id) || { d: today(), text: '', p: ['all', 'watch'].includes(db.ui.port) ? '' : db.ui.port };
  show(n.id ? 'Edita la nota' : 'Nota nova', `<form id="nf"><label>Dia<input type="date" name="d" value="${n.d}" max="${today()}" required></label><label>Què va passar?<input name="text" maxlength="140" value="${esc(n.text)}" required></label>${db.ports.length > 1 ? `<label>On es veu<select name="p"><option value="">A totes les carteres</option>${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === n.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}<p class="err" role="alert" hidden></p><div class="acts">${n.id ? '<button type="button" class="btn d" id="nx">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#nf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, text = F.text.value.trim(); if (!text) return say('Escriu alguna cosa.'); const o = { id: n.id || uid(), d: F.d.value, text, ...(F.p?.value && { p: F.p.value }) }; db.notes = n.id ? db.notes.map(x => x.id === o.id ? o : x) : [...db.notes, o]; changed('Nota desada'); };
  if (n.id) $('#nx').onclick = () => { const undo = erasing(() => { db.notes = db.notes.filter(x => x.id !== n.id); }); changed('Nota esborrada', undo); };
}

/* ---------- Què costarà cada fons ---------- */
export async function feeByFund() {
  const { S, ids } = data(); show('Què et costarà cada fons', '<p class="note">Consultant les comissions…</p>'); const node = $('.in', sheet); await loadInfo(ids); if (!node.isConnected) return; const known = ids.filter(f => terOf(f) != null);
  node.innerHTML = node.querySelector('.row').outerHTML + (known.length ? `<form id="tf"><div class="two">${field('y', 'Anys', 20)}${field('r', 'Creixement suposat (% anual)', 5)}</div></form><div id="to"></div>` : '<p class="note">No s\'ha trobat la comissió de cap fons. La pots posar a mà: obre el fons i prem Edita el fons.</p>');
  if (!known.length) return; const go = () => {
    const F = $('#tf').elements, n = Math.max(0, Math.min(60, parseEur(F.y.value) || 0)), r = Math.max(-50, Math.min(50, parseEur(F.r.value) || 0)) / 100, l = known.map(f => { const v = S.funds[f].value, z = v * (1 + r) ** n, e = v * ((1 + r) * (1 - terOf(f) / 100)) ** n; return { f, lost: z - e, per: z ? (z - e) / z : 0 }; }).sort((a, b) => b.lost - a.lost), max = Math.max(.01, ...l.map(x => x.lost)), tot = sum(l, x => x.lost);
    $('#to').innerHTML = `<p class="mid">${eur(tot)}</p><p style="margin:0">s'emportarien les comissions en ${num(n, 1)} anys, pel que tens ara i sense aportar res més.</p><div style="margin-top:12px">${l.map(x => `<div class="bar"><span>${esc(fund(x.f).name)}</span><span><b>${eur(x.lost)}</b></span><div class="t"><div style="left:0;width:${x.lost / max * 100}%;background:var(--f2);border-radius:0 4px 4px 0"></div></div><span class="note" style="margin:0">${num(terOf(x.f), 2, 2)} % l'any · un ${share(x.per)} del que hi hauria</span></div>`).join('')}</div>${ids.length > known.length ? `<p class="note">Falten les comissions de ${ids.filter(f => !known.includes(f)).map(f => esc(fund(f).name)).join(', ')}.</p>` : ''}<p class="note">Compta la ${term('ter', 'comissió')} de cada any i el que aquells diners haurien crescut. El creixement és el que hi poses tu, no una previsió. Per veure-ho amb aportacions, obre Comissions.</p>`; };
  $('#tf').oninput = go; $('#tf').onsubmit = e => e.preventDefault(); go();
}
