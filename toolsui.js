// Pestanya Eines: cada eina s'obre en una finestra i calcula amb els moviments de la cartera triada.
import { replay, at, addDays, parseNum, parseEur, parseImport, sortTx, due, EPS } from './core.js';
import { db, cache, uid, save, loadCpi, loadInfo, loadHousing, terOf, HOUSE, GUEST } from './store.js';
import { fund, prices, fxAt, summary, history, backdate, costsOf, guessed, atMarket, since } from './calc.js';
import * as T from './tools.js';
import { lineChart } from './chart.js';
import { axisNum, esc, money, eur0, num, pct, date, dir, theDay, ofDay } from './format.js';
import { accountSheet, startAccount, leaveAccount, cameFrom, advanceForm, loanFile } from './comptes.js';
import { monthClose, milestones, weights, currencies } from './extres.js';
import { goalDates, netFuture, liveOff } from './futur.js';
import { paymentCalendar, reviewLoans, switchSheet, goodRow } from './pagaments.js';
import { taxSummary, sellToday, losses } from './renda.js';
import { heatmap, movers, allAtOnce, tracking, income, feeByFund } from './mapa.js';
import { $, $$, sheet, view, today, colorOf, col, eur, sgn, qty, RANGES, TYPE, mine, cut, pensions, toast, erasing, on, seg, legend, say, show, close, changed, term, WORDS, sinceNote } from './ui.js';

export const share = (v, d = 1) => `${num(v * 100, d, d)} %`, axis = (v, step) => db.ui.hide ? '••' : axisNum(v, step);
const v2 = n => n == null || n === '' ? '' : String(+(+n).toFixed(4)).replace('.', ',');
export const data = () => { const txs = mine(), S = summary(txs, today()), h = history(backdate(txs, today()), today()); return { txs, S, h, est: txs.some(guessed), idx: T.growth(history(backdate(atMarket(txs), today()), today())), ids: Object.keys(S.funds).filter(f => S.funds[f].n > EPS).sort((a, b) => S.funds[b].value - S.funds[a].value) }; };
export const EST = '<p class="note"><b>Estimació:</b> com si haguessis tingut l\'últim any les participacions d\'ara. Amb les compres reals sortirà l\'evolució de debò.</p>';
const NEED = '<p class="note">Per calcular-ho calen les dates reals de les teves compres. Importa-les des de Moviments.</p>';
export const kv = rows => `<ul class="list">${rows.filter(Boolean).map(([k, v, s, c]) => `<li class="item"><span class="n">${k}</span><span class="r v ${c || ''}">${v}</span>${s ? `<span class="s wide">${s}</span>` : ''}</li>`).join('')}</ul>`;
export const field = (name, label, val, extra = '') => `<label>${label}<input ${label.includes('(€)') ? 'class="sec" ' : ''}name="${name}" inputmode="decimal" autocomplete="off" value="${v2(val)}" ${extra}></label>`;
const read = (F, k, d = 0) => { const v = parseEur(F[k].value); return isNaN(v) ? d : v; };
/** Formulari que recalcula mentre s'escriu. */
function live(form, out) { const F = $(form).elements, go = () => out(F); $(form).oninput = go; $(form).onsubmit = e => e.preventDefault(); go(); }
export const goalValue = g => g.p === 'all' ? summary(db.txs, today()).value + cash() : summary(db.txs.filter(t => t.p === g.p), today()).value;
export const balance = (a, d = today()) => a.kind === HOUSE ? T.houseAt(a.bal, cache._ipv?.p, d) : T.balanceAt(a.bal, d);
export const isHome = a => a.kind === HOUSE;
/** Diners en comptes, sense comptar-hi la casa. */
export const cash = d => db.accounts.reduce((s, a) => isHome(a) ? s : s + balance(a, d), 0);
/** Cotxe i altres béns. */
export const things = (d = today()) => db.goods.reduce((s, g) => s + T.goodAt(g, d), 0);
export const homes = () => db.accounts.reduce((s, a) => isHome(a) ? s + balance(a) : s, 0);
export const debt = d => db.loans.reduce((s, l) => s + T.loanAt(l, d || today()), 0);
/** Aportació mensual que ja està programada. */
const planned = p => db.rules.filter(r => p === 'all' || r.p === p).reduce((a, r) => a + r.eur, 0);
const yearSales = y => replay(db.txs.filter(t => !pensions().has(t.p))).sales.filter(s => s.d.startsWith(y));
/** Posició inicial que podria incloure aportacions d'aquest any. */
const lateOpen = (t, y) => guessed(t) || (t.open && t.d >= y);
const pensionPut = y => { const P = pensions(); return db.txs.filter(t => P.has(t.p) && t.t === 'buy' && !t.open && t.d.startsWith(y)).reduce((a, t) => a + t.n * t.px * (t.fx || 1) + (t.fee || 0), 0); };

/* ---------- Entendre la cartera ---------- */
function months() {
  const { idx, est } = data(), M = T.byMonth(idx), ys = Object.keys(M).sort().reverse(), names = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString('ca-ES', { month: 'long' }));
  const cell = v => v == null ? '<td></td>' : `<td style="background:color-mix(in oklab,var(--${v < 0 ? 'f8' : 's1'}) ${Math.min(60, Math.round(Math.abs(v) * 700))}%,var(--card))">${num(v * 100, 1, 1)}</td>`;
  show('Rendiment per mesos', `<p class="note" style="margin-top:0">${term('rend')} de cada mes, en %. Blau si va pujar i vermell si va baixar.</p>${est ? EST : ''}
    ${ys.length ? `<div class="scroll"><table class="heat"><thead><tr><th>Mes</th>${ys.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>${names.map((n, i) => `<tr><th>${n}</th>${ys.map(y => cell(M[y].m[i])).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Any</th>${ys.map(y => cell(M[y].total)).join('')}</tr></tfoot></table></div>` : '<p class="note">Encara no hi ha prou dies.</p>'}`);
}
function origin() {
  const { S, ids } = data(), div = f => { const x = S.funds[f]; return fund(f).ccy === 'EUR' ? 0 : T.currencyGain(x.lots, x.px, fxAt(fund(f).ccy, today())); }, d = ids.reduce((a, f) => a + div(f), 0), m = S.gain - d, of = v => S.cost ? `${pct(v / S.cost)} del que has posat` : '';
  show('D\'on ve el guany', kv([['Has posat', eur(S.cost), 'Cost de les participacions que encara tens'], ['Ha fet el mercat', sgn(m), of(m), dir(m)], [term('div'), sgn(d), ids.filter(f => fund(f).ccy !== 'EUR').map(f => `${esc(fund(f).name)} (${esc(fund(f).ccy)}): ${sgn(div(f))}`).join('<br>') || 'Tots els teus fons cotitzen en euros', dir(d)],
    ['Guany', sgn(S.gain), of(S.gain), dir(S.gain)], ['Val ara', eur(S.value)], S.fees > .005 && ['Comissions del compte', sgn(-S.fees), 'Gestió i custòdia. Van a part i no es resten del guany'], Math.abs(S.realized) > .005 && ['Guany ja cobrat', sgn(S.realized), 'De les vendes que has fet', dir(S.realized)], S.divs > .005 && ['Dividends cobrats', sgn(S.divs), 'Ja sense la retenció', 'up']])
    + '<p class="note">Només es pot separar la divisa dels fons que cotitzen en una altra moneda. Un fons en euros que compra empreses americanes també es mou amb el dòlar, i aquí surt dins del mercat.</p>');
}
function falls() {
  const { idx, est } = data(), { worst: w, curve, now } = T.drawdown(idx);
  show('Caigudes', `${w.from ? `<p class="mid down">${pct(w.dd)}</p><p style="margin:0">La ${term('dd', 'caiguda màxima')} va ser ${ofDay(w.from)} al ${date(w.low)}: ${num(w.fall)} dies baixant. ${w.back ? `Va trigar ${num(w.rec)} dies més a recuperar-se.` : 'Encara no s\'ha recuperat.'}</p>` : '<p>De moment no hi ha hagut cap caiguda.</p>'}
    <p class="note">Ara ets ${now > -.0005 ? 'al màxim' : `un ${pct(-now).replace('+', '')} per sota del màxim`}. No es compten com a caiguda els diners que retires.</p>${est ? EST : ''}<div class="chart" id="tc"></div>`);
  lineChart($('#tc'), { pts: curve, zero: true, axis: (v, step) => `${axisNum(v * 100, +(step * 100).toPrecision(6))} %`, label: 'Distància fins a l\'últim màxim', lines: [{ key: 'dd', color: 'var(--f8)', area: true }], tip: p => `<b>${pct(p.dd)}</b><br>${date(p.d)}` });
}
function risk() {
  const { ids, idx, est } = data(), rows = ids.map(f => [f, T.volatility(cache[f]?.p || [], today())]).sort((a, b) => (b[1] || 0) - (a[1] || 0)), t = T.volatility(idx, today()), max = Math.max(...rows.map(r => r[1] || 0), .01);
  show('Volatilitat', `<p class="note" style="margin-top:0">${term('vol')} de l'últim any. Com més alta, més ensurts pel camí, amunt i avall.</p>
    ${t ? `<p class="mid">${share(t)}</p><p style="margin:0">Tota la cartera: ${T.volWord(t).toLowerCase()}.${est ? ' Estimat amb els pesos d\'ara.' : ''}</p>` : ''}<div style="margin-top:12px">${rows.map(([f, v]) => `<div class="bar"><span>${esc(fund(f).name)}</span><span>${v ? share(v) : '–'}</span><div class="t"><div style="left:0;width:${(v || 0) / max * 100}%;background:var(--s1);border-radius:0 4px 4px 0"></div></div><span class="note" style="margin:0">${v ? T.volWord(v) : 'Encara no hi ha prou historial'}</span></div>`).join('')}</div>`);
}
let cmp = null, cmpR = '1A';
function compare() {
  const all = Object.keys(db.funds).filter(f => cache[f]?.p?.length > 1); cmp = (cmp || data().ids.slice(0, 3)).filter(f => all.includes(f));
  show('Compara fons', `<p class="note" style="margin-top:0">Tots comencen a 100. Tria'n fins a cinc.</p><div id="cl"></div><div class="chart" id="tc"></div><div style="margin:10px 0">${seg(Object.keys(RANGES).map(k => [k, k]), cmpR, 'cr', 'Període')}</div><div id="ct"></div>
    <h2 class="sp">Fons</h2><ul class="list">${all.map(f => `<li><label class="check"><input type="checkbox" value="${esc(f)}" ${cmp.includes(f) ? 'checked' : ''}>${esc(fund(f).name)}</label></li>`).join('')}</ul>`);
  const draw = () => {
    $$('[data-cr]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cr === cmpR));
    const from = addDays(today(), -Math.min(RANGES[cmpR], 40000)), list = cmp.map(f => cache[f].p), pts = cmp.length ? T.rebase(list, from < '2000' ? '2000-01-01' : from) : [];
    $('#cl').innerHTML = legend(cmp.map(f => [fund(f).name, colorOf(f)]));
    lineChart($('#tc'), { pts, axis: axisNum, label: 'Fons comparats des de 100', lines: cmp.map((f, i) => ({ key: 's' + i, name: fund(f).name, color: colorOf(f) })), tip: p => cmp.map((f, i) => `<span class="tl"><i style="background:${colorOf(f)}"></i>${num(p['s' + i], 1, 1)}</span>`).join('') + date(p.d) });
    $('#ct').innerHTML = pts.length > 1 ? kv(cmp.map((f, i) => { const v = pts.at(-1)['s' + i] / 100 - 1; return [esc(fund(f).name), pct(v), '', dir(v)]; })) + `<p class="note">Des ${ofDay(pts[0].d)}, cada fons en la seva divisa.</p>` : '';
  };
  $$('[data-cr]').forEach(b => b.onclick = () => { cmpR = b.dataset.cr; draw(); });
  $$('input[type=checkbox]', sheet).forEach(c => c.onchange = () => { if (c.checked && cmp.length === 5) { c.checked = false; return toast('Com a màxim cinc'); } cmp = c.checked ? [...cmp, c.value] : cmp.filter(f => f !== c.value); draw(); });
  draw();
}
function twins() {
  const { ids } = data(), rows = []; ids.forEach((a, i) => ids.slice(i + 1).forEach(b => { const r = T.similarity(cache[a]?.p || [], cache[b]?.p || [], today()); if (r != null) rows.push([a, b, r]); })); rows.sort((a, b) => b[2] - a[2]);
  const word = r => r >= .95 ? 'Es mouen gairebé igual' : r >= .8 ? 'S\'assemblen molt' : r >= .5 ? 'S\'assemblen una mica' : 'Van força per lliure';
  show('Fons repetits', `<p class="note" style="margin-top:0">${term('corr')} dels moviments setmanals de l'últim any. Que dos fons es moguin igual no és un error, però afegir-hi diners no diversifica gaire.${rows.length > 8 ? ' Aquestes són les vuit parelles més semblants.' : ''}</p>${rows.length ? kv(rows.slice(0, 8).map(([a, b, r]) => [`${esc(fund(a).name)}<br>${esc(fund(b).name)}`, share(Math.max(0, r), 0), word(r)])) : '<p class="note">Calen dos fons amb més de mig any d\'historial.</p>'}`);
}
async function companies() {
  const { S, ids } = data(); show('Empreses principals', '<p class="note">Buscant què hi ha dins de cada fons…</p>'); const node = $('.in', sheet); await loadInfo(ids); if (!node.isConnected) return;
  const CASH = /landesbank|\b(repo|treasury|futures?|index|ice|liquidity|money market)\b/i, rows = ids.map(f => ({ f, value: S.funds[f].value, top: (cache['info:' + f]?.top || []).filter(x => !CASH.test(x[0])) })), top = T.holdings(rows).slice(0, 20), max = top[0]?.w || 1, none = rows.filter(r => !r.top.length);
  show('Empreses principals', top.length ? `<p class="note" style="margin-top:0">El que pesa cada empresa en tota la cartera, sumant els fons. És un mínim: només se saben les 10 posicions més grans de cada fons.</p>${top.map(h => `<div class="bar"><span>${esc(h.name)}</span><span>${db.ui.hide ? '' : money(h.w * S.value) + ' · '}${share(h.w, 2)}</span><div class="t"><div style="left:0;width:${h.w / max * 100}%;background:var(--s1);border-radius:0 4px 4px 0"></div></div></div>`).join('')}
    <p class="note">Dades del Financial Times.${none.length ? ` Sense dades de ${none.map(r => esc(fund(r.f).name)).join(', ')}.` : ''} No s'hi compten els dipòsits ni els futurs que tenen alguns fons.</p>` : '<p class="note">No s\'han trobat les dades dels teus fons ara mateix.</p>');
}
async function real() {
  const { S, est, txs } = data(), m = summary(atMarket(txs), today()), from = since(txs); if (est) return show('Guany real', `<p class="note" style="margin-top:0">El que has guanyat un cop descomptada la ${term('infl', 'inflació')}.</p>${NEED}`);
  show('Guany real', '<p class="note">Consultant la inflació a l\'INE…</p>'); const node = $('.in', sheet), cpi = await loadCpi(), r = T.inflate(m.flows, cpi); if (!node.isConnected) return;
  if (!r) return show('Guany real', '<p class="note">No s\'ha pogut consultar la inflació. Torna-ho a provar més tard.</p>');
  const g = S.value - r.value, inf = r.value - m.invested;
  show('Guany real', `<p class="mid ${dir(g)}">${sgn(g)}</p><p style="margin:0">El que has guanyat de debò, un cop descomptada la ${term('infl', 'inflació')}.</p>${kv([['Has posat', eur(m.invested), from ? 'Comptant-hi el que ja valia el que tenies en començar les dades' : 'Descomptant-hi el que has retirat'], ['La inflació se n\'ha menjat', eur(inf)], ['Hauries de tenir per no perdre', eur(r.value)], ['Tens', eur(S.value)]])}
    <p class="note">Amb l'IPC general d'Espanya de l'INE fins al ${date(r.d, { month: 'long', year: 'numeric' })}. El dels mesos següents encara no hi és.${esc(sinceNote(txs))}</p>`);
}

/* ---------- Costos i impostos ---------- */
async function fees() {
  const { S, ids } = data(); show('Comissions', '<p class="note">Consultant les comissions…</p>'); const node = $('.in', sheet); await loadInfo(ids); if (!node.isConnected) return;
  const known = ids.filter(f => terOf(f) != null), y = known.reduce((a, f) => a + S.funds[f].value * terOf(f) / 100, 0), base = known.reduce((a, f) => a + S.funds[f].value, 0), avg = base ? y / base * 100 : 0;
  show('Comissions', `<p class="mid">${eur(y)} l'any</p><p style="margin:0">${share(avg / 100, 2)} de mitjana. La ${term('ter', 'comissió')} ja està descomptada del valor dels fons.</p>
    <ul class="list">${ids.map(f => `<li><button class="item" data-editfund="${esc(f)}"><span class="n">${esc(fund(f).name)}</span><span class="r v">${terOf(f) == null ? 'Posa-la tu' : eur(S.funds[f].value * terOf(f) / 100)}</span><span class="s">${terOf(f) == null ? 'No s\'ha trobat' : `${num(terOf(f), 2, 2)} % l'any${fund(f).ter == null ? '' : ' (posada a mà)'}`}</span></button></li>`).join('')}</ul>
    ${S.fees > .005 ? `<h2 class="sp">Cobrades al compte</h2>${kv([['Gestió i custòdia', eur(costsOf(mine(), today()).filter(c => c.d >= addDays(today(), -365)).reduce((x, c) => x + c.eur, 0)), 'Els últims 12 mesos. Les pots veure a Moviments.']])}` : ''}
    <h2 class="sp">Què costen a la llarga</h2><form id="tf"><div class="two">${field('y', 'Anys', 20)}${field('r', 'Creixement suposat (% anual)', 5)}${field('m', 'Aportació mensual (€)', planned(db.ui.port) || 0)}${field('c', 'Compara amb un fons que cobra (%)', 1.5)}</div></form><div id="to"></div>`);
  live('#tf', F => { const n = Math.min(60, read(F, 'y')) * 12, r = read(F, 'r') / 100, m = read(F, 'm'), end = t => T.project(S.value, m, (1 + r) * (1 - t / 100) - 1, n), zero = end(0), me = end(avg), alt = end(read(F, 'c'));
    $('#to').innerHTML = kv([['Amb els teus fons', eur(me), `Les comissions s'haurien quedat ${eur(zero - me)}`], [`Pagant un ${num(read(F, 'c'), 2)} %`, eur(alt), `Les comissions s'haurien quedat ${eur(zero - alt)}`], ['Diferència', sgn(me - alt), '', dir(me - alt)]]) + '<p class="note">El creixement és el que hi poses tu, no una previsió.</p>'; });
}
function withdraw() {
  const P = pensions(), S = summary(db.txs.filter(t => !P.has(t.p)), today()), ids = Object.keys(S.funds).filter(f => S.funds[f].n > EPS), y = today().slice(0, 4), done = yearSales(y).reduce((a, s) => a + s.gain, 0);
  if (!ids.length) return show('Simula una retirada', '<p class="note">No tens cap fons fora dels plans de pensions.</p>');
  show('Simula una retirada', `<form id="tf"><label>Fons<select name="f">${ids.map(f => `<option value="${esc(f)}">${esc(fund(f).name)}</option>`).join('')}</select></label>${field('e', 'Import que vols retirar (€)', db.ui.hide ? 1000 : Math.min(1000, Math.floor(S.funds[ids[0]].value)))}</form><div id="to"></div>
    <p class="note">Trams del ${T.TAX_YEAR} per a la base de l'estalvi, amb el mètode ${term('fifo')} i comptant les vendes que ja has fet aquest any. No hi entren altres guanys teus, ni les normes pròpies de Navarra i el País Basc. És una ajuda, no un càlcul oficial. Traspassar a un altre fons no tributa.</p>`);
  live('#tf', F => { const f = F.f.value, e = read(F, 'e'), max = S.funds[f].value, o = $('#to'); if (!(e > 0)) { o.innerHTML = ''; return; }
    const px = S.funds[f].px, fx = fxAt(fund(f).ccy, today()), all = e >= max - .01, s = T.simulateSale(db.txs.filter(t => !P.has(t.p)), f, all ? S.funds[f].n : e / px / fx, px, fx, today()), tax = T.taxOn(s.gain, done);
    o.innerHTML = `${e > max + .01 ? `<div class="warn" style="margin:12px 0 0">D'aquest fons en tens ${eur(max)}. Es calcula retirar-ho tot.</div>` : ''}${kv([['Retires', eur(s.got), `${qty(s.n)} participacions`], [term('plus'), sgn(s.gain), `Et van costar ${eur(s.cost)}${s.cost ? ` · ${pct(s.gain / s.cost)}` : ''}`, dir(s.gain)], ['Impost aproximat', eur(tax), s.gain < 0 ? 'Una pèrdua es pot compensar amb altres guanys' : ''], ['Et quedaria', eur(s.got - tax)]])}`; });
}
function limit() {
  const y = today().slice(0, 4), put = pensionPut(y), left = Math.max(0, T.PENSION_MAX - put), P = pensions(), hasOpen = db.txs.some(t => P.has(t.p) && lateOpen(t, y));
  show('Límit del pla de pensions', !P.size ? '<p class="note">No tens cap cartera marcada com a pla de pensions. Ho pots canviar a Configuració.</p>' : `${hasOpen ? `<div class="warn">Falten les teves aportacions reals: la posició inicial del pla no hi compta perquè no se'n saben les dates. Afegeix-les abans de refiar-te d'aquesta xifra.</div>` : ''}<p class="mid">${eur(put)}</p><p style="margin:0">aportats el ${y}, d'un màxim de ${eur(T.PENSION_MAX)}.</p><div class="meter"><div style="width:${Math.min(100, put / T.PENSION_MAX * 100)}%"></div></div>
    ${put > T.PENSION_MAX ? '<div class="warn">Has passat el límit. L\'excés s\'ha de retirar abans del 30 de juny de l\'any que ve per evitar una sanció.</div>' : hasOpen ? '' : `<p>Encara hi pots posar <b>${eur(left)}</b> aquest any.</p>`}
    <p class="note">El límit és per a tots els teus plans individuals junts. La deducció no pot passar del 30 % del que guanyes treballant. Els plans d'empresa tenen un límit més alt.</p>`);
}
function files() {
  const ys = [...new Set(mine().filter(t => !t.open).map(t => t.d.slice(0, 4))), today().slice(0, 4)].filter((x, i, a) => a.indexOf(x) === i).sort().reverse();
  show('Informe i Excel', `<h2>Informe anual</h2><p class="note">PDF amb les aportacions, les retirades i les plusvàlues d'un any, de la cartera que tens triada.</p><label>Any<select id="fy">${ys.map(y => `<option>${y}</option>`).join('')}</select></label><div class="acts"><button class="btn p" id="fp">Descarrega el PDF</button></div>
    <h2 class="sp">Excel</h2><p class="note">Tots els moviments, les posicions d'ara i l'evolució dia a dia.</p><div class="acts"><button class="btn p" id="fx">Descarrega l'Excel</button></div><p class="note">Els fitxers porten els imports, encara que els tinguis amagats.</p>`);
  $('#fp').onclick = async () => report($('#fy').value, await import('./files.js')); $('#fx').onclick = async () => excel(await import('./files.js'));
}
const portName = () => db.ports.find(p => p.id === db.ui.port)?.name || 'Totes les carteres';
const paid = t => t.n * t.px * (t.fx || 1) + (t.t === 'buy' ? 1 : -1) * (t.fee || 0);
function report(y, F) {
  const all = mine(), end = y === today().slice(0, 4) ? today() : y + '-12-31', inY = sortTx(all.filter(t => !t.open && t.d.startsWith(y))), S = summary(all.filter(t => t.d <= end), end), h = history(all.filter(t => t.d <= end), end), g0 = h.filter(p => p.d < y + '-01-01').at(-1)?.gain || 0;
  const P = pensions(), sales = replay(all.filter(t => !P.has(t.p))).sales.filter(s => s.d.startsWith(y)), sum = (l, f) => l.reduce((a, x) => a + f(x), 0), buys = inY.filter(t => t.t === 'buy'), sells = inY.filter(t => t.t === 'sell'), D = d => date(d, { day: '2-digit', month: '2-digit', year: 'numeric' }), hasOpen = all.some(guessed);
  const cy = sum(costsOf(all, end).filter(c => c.d.startsWith(y)), c => c.eur), ids = Object.keys(S.funds).filter(f => S.funds[f].n > EPS), value = f => S.funds[f].n * (at(prices(f), end)?.[1] || 0) * fxAt(fund(f).ccy, end), tv = sum(ids, value);
  F.download(F.makePdf([{ h1: `Informe ${y}` }, { p: `ProInversió · ${portName()} · fet el ${D(today())}` }, { h2: 'Resum' },
    { table: [['Concepte', 'Import'], ['Aportacions', money(sum(buys, paid))], ['Retirades', money(sum(sells, paid))], ...(cy ? [['Comissions del compte', money(cy)]] : []), ['Plusvàlues realitzades', money(sum(sales, s => s.gain))], ...(hasOpen ? [] : [['Guany de l\'any, cobrat o no', money((h.at(-1)?.gain || 0) - g0)]]), [`Valor el ${D(end)}`, money(tv)]], w: [.7, .3], right: [1], head: true },
    ...(sales.length ? [{ h2: 'Vendes (FIFO)' }, { table: [['Data', 'Fons', 'Transmissió', 'Adquisició', 'Guany'], ...sales.map(s => [D(s.d), fund(s.f).name, money(s.got), money(s.cost), money(s.gain)]), ['Total', '', money(sum(sales, s => s.got)), money(sum(sales, s => s.cost)), money(sum(sales, s => s.gain))]], w: [.13, .39, .16, .16, .16], right: [2, 3, 4], head: true, total: true }] : []),
    { h2: `Posicions el ${D(end)}` }, { table: [['Fons', 'ISIN', 'Particip.', 'Cost', 'Valor'], ...ids.map(f => [fund(f).name, fund(f).isin || fund(f).symbol, num(S.funds[f].n), money(S.funds[f].cost), money(value(f))]), ['Total', '', '', money(sum(ids, f => S.funds[f].cost)), money(tv)]], w: [.38, .19, .13, .15, .15], right: [2, 3, 4], head: true, total: true },
    ...(inY.length ? [{ h2: 'Moviments' }, { table: [['Data', 'Tipus', 'Fons', 'Particip.', 'Preu', 'Import'], ...inY.map(t => [D(t.d), TYPE[t.t], fund(t.f).name + (t.to ? ' > ' + fund(t.to.f).name : ''), num(t.n), `${num(t.px, 4, 2)} ${fund(t.f).ccy}`, money(paid(t))])], w: [.13, .11, .34, .13, .14, .15], right: [3, 4, 5], head: true }] : []),
    { p: `${hasOpen ? 'Hi ha posicions inicials sense la data real de compra, que no surten com a aportacions. ' : ''}Els plans de pensions no surten a les plusvàlues, perquè tributen d'una altra manera. Document orientatiu: contrasta-ho amb les dades fiscals del teu banc.` }]), `proinversio-${y}.pdf`, 'application/pdf');
}
function excel(F) {
  const { txs, S, h, est } = data(), d = x => ({ d: x });
  F.download(F.makeXlsx([{ name: 'Moviments', rows: [['Data', 'Cartera', 'Tipus', 'Fons', 'ISIN', 'Participacions', 'Preu', 'Divisa', 'Canvi', 'Comissió', 'Import (€)', 'Cap al fons', 'Participacions rebudes', 'Etiquetes', 'Nota'], ...sortTx(txs).map(t => [d(t.d), db.ports.find(p => p.id === t.p)?.name, t.open ? 'Posició inicial' : TYPE[t.t], fund(t.f).name, fund(t.f).isin, t.n, t.px, fund(t.f).ccy, t.fx || 1, t.fee || 0, +paid(t).toFixed(2), t.to ? fund(t.to.f).name : '', t.to?.n ?? '', (t.tags || []).join(', '), t.note || ''])] },
    { name: 'Fons', rows: [['Fons', 'ISIN', 'Participacions', 'Últim valor', 'Divisa', 'Data del valor', 'Cost (€)', 'Valor (€)', 'Guany (€)', 'Guany cobrat (€)', 'Comissió anual (%)'], ...Object.entries(S.funds).map(([f, x]) => [fund(f).name, fund(f).isin, x.n, x.px, fund(f).ccy, x.d ? d(x.d) : '', +x.cost.toFixed(2), +x.value.toFixed(2), +x.gain.toFixed(2), +x.realized.toFixed(2), terOf(f)])] },
    ...(costsOf(txs).length ? [{ name: 'Comissions', rows: [['Data', 'Cartera', 'Concepte', 'Import (€)'], ...costsOf(txs).map(c => [d(c.d), db.ports.find(p => p.id === c.p)?.name, c.name, c.eur])] }] : []),
    { name: est ? 'Evolució estimada' : 'Evolució', rows: [['Data', 'Valor (€)', 'Cost (€)', 'Guany (€)'], ...h.map(p => [d(p.d), +p.value.toFixed(2), +p.cost.toFixed(2), +p.gain.toFixed(2)])] }]), `proinversio-${today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ---------- Futur ---------- */
const RATES = [['Dolent', 2, 'var(--f2)'], ['Normal', 5, 'var(--s1)'], ['Bo', 8, 'var(--f3)']];
function future() {
  const { S } = data(), r0 = db.ui.rates || RATES.map(r => r[1]);
  show('Projecció', `<form id="tf"><div class="two">${field('v', 'Ara tens (€)', db.ui.hide ? '' : S.value.toFixed(0), db.ui.hide ? 'placeholder="Amagat"' : '')}${field('p', 'Ja hi has posat (€)', db.ui.hide ? '' : S.cost.toFixed(0), db.ui.hide ? 'placeholder="Amagat"' : '')}</div>${field('m', 'Aportació mensual (€)', planned(db.ui.port) || 0)}<div class="three">${RATES.map(([n], i) => field('r' + i, `${n} (% anual)`, r0[i])).join('')}</div></form><div id="to"></div><div class="chart" id="tc"></div>
    <p class="note">Els percentatges són supòsits que pots canviar, no una previsió: ningú sap què farà el mercat. No descompta impostos ni inflació.</p>`);
  live('#tf', F => { const v = read(F, 'v', S.value), m = read(F, 'm'), put = n => read(F, 'p', S.cost) + m * n, rs = RATES.map((_, i) => Math.max(-50, Math.min(50, read(F, 'r' + i)))); db.ui.rates = rs; const y0 = today();
    $('#to').innerHTML = `<div class="scroll"><table class="heat plain"><thead><tr><th aria-label="Termini"></th>${RATES.map(r => `<th>${r[0]}</th>`).join('')}</tr></thead><tbody>${[5, 10, 20].map(y => `<tr><th>${y} anys<small>Aportat</small><small><b>${db.ui.hide ? '••' : eur0(put(y * 12)) + ' €'}</b></small></th>${rs.map(r => { const e = T.project(v, m, r / 100, y * 12), g = e - put(y * 12); return `<td>${db.ui.hide ? '••' : eur0(e) + ' €'}<small class="${dir(g)}">${db.ui.hide ? '••' : (g > 0 ? '+' : '') + eur0(g) + ' €'}</small></td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="note">A sota de cada import hi ha el guany: el que tindries menys el que hi hauries posat.</p>${legend([...RATES.map(r => [r[0], r[2]]), ['Aportat', 'var(--ink2)']])}`;
    lineChart($('#tc'), { pts: Array.from({ length: 81 }, (_, i) => ({ d: addDays(y0, Math.round(i * 91.31)), put: put(i * 3), ...Object.fromEntries(rs.map((r, k) => ['r' + k, T.project(v, m, r / 100, i * 3)])) })), axis, label: 'Projecció a 20 anys', lines: [{ key: 'put', name: 'Aportat', color: 'var(--ink2)' }, ...RATES.map((r, k) => ({ key: 'r' + k, name: `${r[0]} (${r[1]} %)`, color: r[2] }))], tip: p => RATES.map((r, k) => `<span class="tl"><i style="background:${r[2]}"></i>${eur(p['r' + k])}</span>`).join('') + `<span class="tl"><i style="background:var(--ink2)"></i>Aportat ${eur(p.put)}</span>` + date(p.d, { month: 'long', year: 'numeric' }) }); });
  $('#tf').onchange = save;
}
function whatIf() {
  const { idx, est, S } = data();
  show('Què passaria si…', `<p class="note" style="margin-top:0">Què tindries si cada mes hi haguessis posat una mica més, repartit com la teva cartera.</p>${est ? EST : ''}<form id="tf">${field('e', 'Més cada mes (€)', 50)}</form><div id="to"></div>`);
  live('#tf', F => { const x = T.extraMonthly(idx, Math.max(0, read(F, 'e'))); $('#to').innerHTML = kv([['Hi hauries posat de més', eur(x.put), idx.length ? `Des ${ofDay(idx[0][0])}` : ''], ['Ara això valdria', eur(x.val)], ['Guany de més', sgn(x.val - x.put), '', dir(x.val - x.put)], ['Tindries en total', eur(S.value + x.val)]]); });
}
const eta = (g, v) => { if (v >= g.target) return 'Ja hi has arribat'; const m = T.monthsTo(v, g.monthly, g.rate / 100, g.target); return m == null ? 'Amb aquest ritme no s\'hi arriba en 60 anys' : `Previsió: ${date(addDays(today(), Math.round(m * 30.44)), { month: 'long', year: 'numeric' })}`; };
function goals() {
  show('Objectius d\'estalvi', `<ul class="list">${db.goals.map(g => { const v = goalValue(g); return `<li><button class="item" data-goal="${esc(g.id)}"><span class="n">${esc(g.name)}</span><span class="r v">${share(Math.min(1, v / g.target), 0)}</span><span class="meter wide"><span style="width:${Math.min(100, v / g.target * 100)}%"></span></span><span class="s wide">${eur(v)} de ${eur(g.target)} · ${eta(g, v)}</span></button></li>`; }).join('')}</ul>
    ${db.goals.length ? '<p class="note">La data és una estimació amb l\'aportació i el creixement que has posat a cada objectiu.</p>' : '<p class="note" style="margin-top:0">Posa\'t una xifra i veuràs quant et falta i quan hi podries arribar.</p>'}<div class="acts"><button class="btn p" data-goal="+">Afegeix un objectiu</button></div>`);
}
export function goalForm(id) {
  const g = db.goals.find(x => x.id === id) || { name: '', target: null, p: 'all', monthly: planned('all'), rate: 5 };
  show(g.id ? 'Edita l\'objectiu' : 'Objectiu nou', `<form id="gf"><label>Nom<input name="name" value="${esc(g.name)}" placeholder="Per exemple, Entrada del pis" required></label><label>Compta amb<select name="p"><option value="all">Totes les inversions i l'estalvi</option>${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === g.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <div class="two">${field('target', 'Objectiu (€)', g.target, 'required')}${field('monthly', 'Aportació mensual (€)', g.monthly)}</div>${field('rate', 'Creixement suposat (% anual)', g.rate)}<p class="err" role="alert" hidden></p><div class="acts">${g.id ? '<button type="button" class="btn d" id="gd">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`, 'goals');
  $('#gf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, o = { id: g.id || uid(), name: F.name.value.trim(), p: F.p.value, target: read(F, 'target'), monthly: Math.max(0, read(F, 'monthly')), rate: read(F, 'rate') };
    if (!(o.target > 0)) return say('L\'objectiu ha de ser més gran que zero.'); if (Math.abs(o.rate) > 50) return say('El creixement ha de ser entre -50 i 50.');
    db.goals = g.id ? db.goals.map(x => x.id === o.id ? o : x) : [...db.goals, o]; save(); toast('Desat'); goals(); };
  if (g.id) $('#gd').onclick = () => { const undo = erasing(() => { db.goals = db.goals.filter(x => x.id !== g.id); save(); }, () => { if (sheet.open) goals(); }); goals(); toast('Objectiu esborrat', undo); };
}
function calendar() {
  const y = today().slice(0, 4), ok = t => t.t === 'buy' && !t.open, put = mine().filter(t => ok(t) && t.d.startsWith(y)), done = put.reduce((a, t) => a + paid(t), 0), inPort = r => db.ui.port === 'all' || r.p === db.ui.port, next = [];
  for (const r of db.rules.filter(inPort)) for (const d of due({ ...r, last: today() }, addDays(today(), 183))) next.push([d, r]); next.sort((a, b) => a[0] < b[0] ? -1 : 1); const coming = next.filter(x => x[0].startsWith(y)).reduce((a, x) => a + x[1].eur, 0);
  const by = {}; for (const t of put) by[t.d.slice(0, 7)] = (by[t.d.slice(0, 7)] || 0) + paid(t);
  show('Calendari d\'aportacions', `<p class="mid">${eur(done)}</p><p style="margin:0">aportats el ${y}.${coming ? ` Amb el que tens previst, acabaries l'any amb ${eur(done + coming)}.` : ''}${mine().some(t => lateOpen(t, y)) ? ' No hi compta la posició inicial, perquè no se\'n saben les dates.' : ''}</p>
    ${Object.keys(by).length ? kv(Object.entries(by).sort().reverse().map(([m, v]) => [date(m + '-01', { month: 'long' }), eur(v)])) : ''}
    <h2 class="sp">Properes</h2>${next.length ? kv(next.slice(0, 12).map(([d, r]) => [date(d), eur(r.eur), `${r.f === '*' ? 'Repartida pels pesos objectiu' : esc(fund(r.f).name)}${r.remind ? ' · amb recordatori' : ''}`])) : '<p class="note">No tens cap aportació periòdica.</p>'}
    <div class="acts"><button class="btn p" data-rules>Gestiona les aportacions</button></div>`);
}

/* ---------- Patrimoni i resum de l'any ---------- */
const KINDS = ['Compte corrent', 'Compte d\'estalvi', 'Dipòsit', 'Efectiu', HOUSE, 'Altres'];
export const about = a => isHome(a) ? `Habitatge · valor ${ofDay(a.bal.at(-1)[0])}${cache._ipv ? ', al dia amb l\'índex' : ''}` : a.rate ? `${esc(a.kind)} · ${num(a.rate, 2)} % ${a.how}${a.cap ? ` fins a ${eur(a.cap)}` : ''}${a.end ? ` · venç ${theDay(a.end)}` : ''}` : `${esc(a.kind)} · saldo ${ofDay(a.bal.at(-1)[0])}`;
export const accountRow = a => { const i = T.interest(a.bal, today()); return `<li><button class="item" data-account="${esc(a.id)}"><span class="n">${esc(a.name)}</span><span class="r v">${eur(balance(a))}</span><span class="s">${about(a)}</span>${a.rate ? i < .005 && a.bal.at(-1)[0] === today() ? '<span class="r s">creix des de demà</span>' : `<span class="r s ${dir(i)}">${sgn(i)}</span>` : ''}</button></li>`; };
/** Els comptes, a sota dels fons de totes les carteres. */
export const monthYear = d => new Date(d + 'T12:00:00').toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' });
export const loanRow = l => { const p = T.loanPlan(l, today()); return `<li><button class="item" data-loan="${esc(l.id)}"><span class="n">${esc(l.name)}</span><span class="r v">${sgn(-T.loanAt(l, today()))}</span><span class="s">${num(l.rate, 2)} % · ${eur(l.pay)} al mes</span><span class="r s">${p ? p.n ? `fins al ${p.end.slice(0, 4)}` : 'Pagat' : 'No s\'acaba'}</span></button></li>`; };
let loanBack = '';
/** Fitxa d'un préstec: resum, gràfic, simulació i quadre d'amortització. */
export function loanSheet(id) {
  const l = db.loans.find(x => x.id === id), t = today(); if (!l) return; if (!$('#lf')) loanBack = fromWealth() ? 'wealth' : '';
  const left = T.loanAt(l, t), rows = T.loanTable(l, t), p0 = T.loanPlan(l, t), [d0, v0] = l.bal[0], done = (rows || []).filter(r => r.past), next = (rows || []).filter(r => !r.past), sum = (a, k) => a.reduce((s, r) => s + (r[k] || 0), 0);
  const amt = v => eur(v).replace(/\s*€$/, ''), first = Math.max(0, v0 - left), years = [...new Set((rows || []).map(r => r.d.slice(0, 4)))], paid = done.filter(r => !r.set), n = next[0], end = p0?.n ? p0.end : null;
  const line = r => `<tr class="${r.past ? 'done' : ''}"><th scope="row">${date(r.d, { day: 'numeric', month: 'short' })}</th>${r.set ? `<td colspan="3">${r.extra ? 'Diners avançats' : 'Saldo posat a mà'}</td>` : `<td>${amt(r.pay)}</td><td>${amt(r.i)}</td><td>${amt(r.c)}</td>`}<td>${amt(r.left)}</td></tr>`;
  const year = y => { const a = rows.filter(r => r.d.startsWith(y)); return `<details ${n?.d.startsWith(y) ? 'open' : ''}><summary>${y}<small>Capital ${eur(sum(a, 'c'))} · interessos ${eur(sum(a, 'i'))}</small></summary><table class="amort"><thead><tr><th scope="col">Dia</th><th scope="col">Quota</th><th scope="col">Interès</th><th scope="col">Capital</th><th scope="col">Queda</th></tr></thead><tbody>${a.map(line).join('')}</tbody></table></details>`; };
  show(l.name, `<div class="row"><div><div class="k">Et queda per pagar</div><p class="mid" style="margin:0">${eur(left)}</p></div><button class="btn" data-editloan="${esc(l.id)}">Edita</button></div>
    ${v0 > 0 && first > 0 ? `<span class="meter"><i style="width:${Math.min(100, first / v0 * 100).toFixed(1)}%"></i></span><p class="note" style="margin-top:0">Has tornat el ${num(first / v0 * 100, 1)} % dels ${eur(v0)} que devies ${theDay(d0)}</p>` : ''}
    ${!rows ? '<div class="warn">Amb aquesta quota el préstec no s\'acabaria mai: no cobreix els interessos.</div>' : ''}
    ${kv([['Quota mensual', eur(l.pay), `El dia ${l.day} de cada mes`], ['Interès anual (TIN)', `${num(l.rate, l.var ? 3 : 2)} %`, l.var ? `Variable: euríbor més ${num(l.var.plus, 2)} %. ${l.var.next < '9999' ? `Es revisa ${theDay(l.var.next)}` : ''}` : ''], l.seen && ['Última revisió', `${num(l.seen.from, 2)} → ${num(l.seen.rate, 2)} %`, `${date(l.seen.d)} · la quota ${l.seen.pay > l.seen.old ? 'va pujar' : 'va baixar'} de ${eur(l.seen.old)} a ${eur(l.seen.pay)}`],
      n && ['Pròxima quota', eur(n.pay), `${date(n.d)} · ${eur(n.i)} d'interessos i ${eur(n.c)} de capital`],
      end && ['Última quota', monthYear(end), `${p0.n === 1 ? 'Queda 1 quota' : `Queden ${p0.n} quotes`}`],
      end && ['Interessos que queden', eur(p0.interest), `En total encara pagaràs ${eur(left + p0.interest)}`],
      paid.length && ['Interessos ja pagats', eur(sum(paid, 'i')), `Des ${ofDay(d0)}, en ${paid.length === 1 ? '1 quota' : `${paid.length} quotes`}${done.some(r => r.set) ? '. No compta els mesos amb el saldo posat a mà' : ''}`]])}
    ${left > 0 && p0 ? `<div class="acts" style="margin-top:12px"><button class="btn" data-varloan="${esc(l.id)}">${l.var ? 'Interès variable' : 'És a interès variable?'}</button><button class="btn" data-switch="${esc(l.id)}">Canviar d'hipoteca?</button></div>` : ''}${l.var?.next <= t ? '<div class="warn" style="margin:12px 0 0">Toca revisar l\'interès, però l\'euríbor d\'aquell mes encara no és publicat. Es farà sol quan surti.</div>' : ''}
    ${next.length > 1 ? '<h2 class="sp">Com baixarà</h2><div class="chart" id="lg"></div>' : ''}
    ${left > 0 && p0 ? `<h2 class="sp">I si avances diners?</h2><form id="lx"></form>` : ''}
    ${years.length ? `<h2 class="sp">Quadre d'amortització</h2><p class="note">Calculat amb la quota i l'interès d'ara. Pot variar uns cèntims respecte del quadre del banc.</p><div class="acts" style="margin:10px 0 14px"><button class="btn" id="lp">PDF</button><button class="btn" id="le2">Excel</button></div>${years.map(year).join('')}` : ''}`, loanBack);
  if ($('#lg')) lineChart($('#lg'), { pts: [{ d: t, v: left }, ...next.map(r => ({ d: r.d, v: r.left }))], zero: true, axis, label: 'Deute pendent fins a l\'última quota', lines: [{ key: 'v', color: 'var(--f8)', area: true }], tip: p => `<b>${eur(p.v)}</b><br>${monthYear(p.d)}` });
  if ($('#lx')) advanceForm(l); if ($('#lp')) { $('#lp').onclick = () => loanFile(l, 'pdf'); $('#le2').onclick = () => loanFile(l, 'xlsx'); }
}
export function loanForm(id) {
  const H = db.accounts.filter(isHome), l = db.loans.find(x => x.id === id) || { name: '', bal: [], rate: null, pay: null, day: 1 }, t = today(), left = l.id ? T.loanAt(l, t) : null; if (!l.id) loanBack = fromWealth() ? 'wealth' : ''; const leave = () => loanBack ? wealth() : close();
  show(l.id ? l.name : 'Préstec nou', `<form id="lf"><label>Nom<input name="name" value="${esc(l.name)}" placeholder="Hipoteca, cotxe…" required></label><div class="two">${field('v', 'Et queda per pagar (€)', left, 'required')}<label>Data<input type="date" name="d" value="${t}" max="${t}" required></label>${field('rate', 'Interès anual, TIN (%)', l.rate, 'placeholder="0"')}${field('pay', 'Quota mensual (€)', l.pay, 'required')}<label>Dia que es cobra<input type="number" name="day" min="1" max="31" value="${l.day}" required></label></div>${H.length ? `<label>És la hipoteca de<select name="home"><option value="">Cap casa</option>${H.map((h, i) => `<option value="${esc(h.id)}" ${l.home === h.id || l.home === undefined && !i && /hipotec/i.test(l.name) ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>` : ''}<p class="note" id="li"></p>
    <p class="err" role="alert" hidden></p><div class="acts">${l.id ? '<button type="button" class="btn d" id="ld">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`, l.id ? 'loan:' + l.id : loanBack);
  const get = F => { const r = F.rate.value.trim() ? parseNum(F.rate.value) : 0; return { ...l, ...(F.home && (l.home !== undefined || F.home.value || /hipotec/i.test(F.name.value)) && { home: F.home.value }), name: F.name.value.trim(), rate: r, pay: parseEur(F.pay.value), day: +F.day.value }; }, val = F => parseEur(F.v.value);
  const info = () => { const F = $('#lf').elements, o = get(F), v = val(F); let s = ''; if (v > 0 && o.pay > 0 && o.rate >= 0 && o.day >= 1 && o.day <= 31 && F.d.value) { const p = T.loanPlan({ ...o, bal: [[F.d.value, v]] }, t); s = p ? `Última quota: ${monthYear(p.end)}. Interessos que queden: ${eur(p.interest)}.` : 'Amb aquesta quota no s\'acabaria mai: no cobreix els interessos.'; } $('#li').textContent = s; };
  $('#lf').oninput = info; info();
  $('#lf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = val(F), o = get(F); if (!(v >= 0)) return say('El que queda per pagar no és un número vàlid.'); if (!(o.rate >= 0 && o.rate < 50)) return say('L\'interès ha de ser un percentatge entre 0 i 50.'); if (!(o.pay > 0)) return say('La quota ha de ser més gran que zero.');
    const same = l.id && F.d.value === t && v === left && ['rate', 'pay', 'day'].every(k => o[k] === l[k]), n = { ...o, id: l.id || uid(), bal: same ? l.bal : [...(['rate', 'pay', 'day'].every(k => o[k] === l[k]) ? l.bal.filter(b => b[0] < F.d.value) : T.loanPast(l, F.d.value)), [F.d.value, v]] }; db.loans = l.id ? db.loans.map(x => x.id === n.id ? n : x) : [...db.loans, n]; save(); on.render(); l.id ? loanSheet(l.id) : leave(); toast('Desat'); };
  if (l.id) $('#ld').onclick = e => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = 'Segur? Esborra'; return; } const undo = erasing(() => { db.loans = db.loans.filter(x => x.id !== l.id); save(); }, () => { if (sheet.open) wealth(); }); on.render(); leave(); toast('Préstec esborrat', undo); };
}
export const fromWealth = () => sheet.open && !!$('[data-wealth],[data-up][data-tool=wealth]', sheet);
export const stat = (k, v, c = '') => `<div><div class="k">${k}</div><div class="v ${c}">${v}</div></div>`;
export function wealth() {
  const S = summary(db.txs, today()), inv = db.ports.map((p, i) => ({ n: p.name, v: summary(db.txs.filter(t => t.p === p.id), today()).value, c: col(i) })), rows = [...inv, ...db.accounts.map((a, i) => ({ n: a.name, v: balance(a), c: col(inv.length + i), a })), ...db.goods.map((g, i) => ({ n: g.name, v: T.goodAt(g, today()), c: col(inv.length + db.accounts.length + i), g }))], owe = debt(), tot = S.value + cash() + homes() + things() - owe, pos = rows.filter(r => r.v > 0), sum = pos.reduce((a, r) => a + r.v, 0) || 1;
  const extra = db.accounts.length + db.loans.length + db.goods.length > 0;
  show('Tot el patrimoni', `<p class="mid" data-wealth>${eur(tot)}</p>${extra ? '<div id="tw"></div><h2 class="sp">Què tens i què deus</h2>' : ''}<div class="stack">${pos.map(r => `<div style="flex:${r.v};background:${r.c}"></div>`).join('')}</div>
    <ul class="list">${rows.map(r => `<li>${r.a ? `<button class="item" data-account="${esc(r.a.id)}">` : r.g ? `<button class="item" data-good="${esc(r.g.id)}">` : '<div class="item">'}<span class="n"><span class="sw" style="background:${r.c}"></span>${esc(r.n)}</span><span class="r v">${eur(r.v)}</span><span class="s">${r.a ? about(r.a) : r.g ? 'Altres béns' : 'Cartera'}</span><span class="r s">${share(Math.max(0, r.v) / sum)}</span>${r.a || r.g ? '</button>' : '</div>'}</li>`).join('')}${db.loans.map(loanRow).join('')}</ul>
    <div class="acts"><button class="btn p" data-account="+">Compte o casa</button><button class="btn" data-loan="+">Préstec</button><button class="btn" data-good="+">Cotxe o un altre bé</button></div>${extra ? '' : '<p class="note">Afegeix comptes, dipòsits o efectiu i els veuràs al costat dels fons. El saldo el poses tu: l\'app no es connecta a cap banc.</p>'}`);
  if (extra) netChart();
}
export function netHistory() {
  const t = today(), part = (k, x, at) => ({ k, name: x.name, from: x.bal[0][0], at });
  return T.netPoints(history(backdate(db.txs, t), t), [...db.accounts.map(a => part(isHome(a) ? 'home' : 'cash', a, d => balance(a, d))), ...db.goods.map(g => ({ k: 'thing', name: g.name, from: g.d, at: d => T.goodAt(g, d) })), ...db.loans.map(l => part('loan', l, d => -T.loanAt(l, d)))], t);
}
/** Evolució del patrimoni net i d'on surt el canvi del període. */
function netChart() {
  const t = today();
  const { pts, news, whole } = netHistory();
  let range = 'Max', all = !whole || whole >= addDays(t, -7);
  const names = l => l.map(esc).join(', '), draw = () => {
    const p = cut(all ? pts : pts.filter(x => x.d >= whole), range), a = p[0], b = p.at(-1), later = !all && pts[0].d < whole; if (!a) return;
    const d = k => b[k] - a[k], came = k => k !== 'inv' && Object.keys(news).some(x => x > a.d && x <= b.d && (k === 'loan' ? db.loans : k === 'thing' ? db.goods.map(g => ({ bal: [[g.d]] })) : db.accounts.filter(y => isHome(y) === (k === 'home'))).some(y => y.bal[0][0] === x));
    const row = (k, n, s) => pts.some(x => x[k]) && [n, sgn(d(k)), came(k) ? 'Inclou el que hi has afegit en aquest temps' : s, dir(d(k))];
    $('#tw').innerHTML = `<p class="note" style="font-size:16px"><b class="${dir(d('v'))}">${sgn(d('v'))}</b> des ${ofDay(a.d)}</p><div class="chart" id="tc"></div>
      ${Object.keys(news).some(x => x > a.d) ? '<p class="note">Cada punt és un dia que hi vas afegir un compte, la casa o un préstec: el salt no és cap guany ni cap pèrdua.</p>' : ''}
      <div style="margin-top:10px">${seg(['1M', '6M', '1A', 'Max'].map(k => [k, k]), range, 'wr', 'Període')}</div>
      ${later ? `<p class="note">Comença ${theDay(whole)}, quan hi vas afegir: ${names(news[whole])}.</p>` : ''}${whole > pts[0].d ? `<div class="acts" style="margin-top:8px"><button class="btn" id="wa">${all ? `Comença ${theDay(whole)}` : 'Mostra-ho des del principi'}</button></div>` : ''}
      ${db.txs.some(guessed) ? EST : ''}<h2 class="sp">D'on surt el canvi</h2>${kv([row('inv', 'Inversions', `${sgn(d('gain'))} de guany i ${sgn(d('inv') - d('gain'))} d'aportacions`), row('cash', 'Estalvi', 'Ingressos, retirades i interessos'), row('home', 'Casa', 'Puja o baixa un cop per trimestre, amb l\'índex de preus'), row('thing', 'Altres béns', 'El que perden amb el temps'), row('loan', 'Préstecs', 'El que has anat tornant')])}`;
    lineChart($('#tc'), { pts: p, axis, marks: Object.keys(news).filter(x => x > a.d), label: 'Patrimoni net al llarg del temps', lines: [{ key: 'v', color: 'var(--s1)', area: true }],
      tip: x => `<b>${eur(x.v)}</b><br>${[['inv', 'Inversions'], ['cash', 'Estalvi'], ['home', 'Casa'], ['thing', 'Altres béns'], ['loan', 'Préstecs']].filter(([k]) => x[k]).map(([k, n]) => `${n} ${eur(x[k])}<br>`).join('')}${news[x.d] && x.d > a.d ? `Afegit: ${names(news[x.d])}<br>` : ''}${date(x.d)}` });
    $$('[data-wr]').forEach(x => x.onclick = () => { range = x.dataset.wr; draw(); }); if ($('#wa')) $('#wa').onclick = () => { all = !all; draw(); };
  };
  draw();
}
/** Ingressar o retirar: si només hi ha un compte, s'hi va directe. */
export function cashSheet() {
  const l = db.accounts.filter(a => !isHome(a)); if (l.length === 1) return accountSheet(l[0].id);
  show('De quin compte?', `<ul class="list">${l.map(accountRow).join('')}</ul>`);
}
const dot = d => date(d).replace(/\.?$/, '.');
export function accountForm(id) {
  const home0 = id === '+home', a = db.accounts.find(x => x.id === id) || { name: home0 ? 'Casa' : '', kind: home0 ? HOUSE : KINDS[1], bal: [], how: 'TAE', held: true }, [ld, lv] = a.bal.at(-1) || [today(), null], own = a.id && !isHome(a), others = own ? db.accounts.filter(x => x.id !== a.id && !isHome(x)) : [];
  if (!a.id) startAccount(); const leave = () => own ? accountSheet(a.id) : leaveAccount();
  show(a.id ? a.name : home0 ? 'La casa' : 'Compte nou', `<form id="af"><label>Nom<input name="name" value="${esc(a.name)}" required></label><label>Tipus<select name="kind">${KINDS.map(k => `<option ${k === a.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label><div class="two">${field('v', own ? 'Saldo posat (€)' : isHome(a) ? 'Valor (€)' : 'Saldo (€)', lv, 'required')}<label>${own ? 'Des del dia' : 'Data'}<input type="date" name="d" value="${ld}" max="${today()}" required></label>${field('rate', 'Interès anual (%)', a.rate, 'placeholder="0"')}<label>Tipus d'interès<select name="how">${['TAE', 'TIN'].map(k => `<option ${k === (a.how || 'TAE') ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <label id="ae">Dia que venç el dipòsit<input type="date" name="end" value="${a.end || ''}" min="${addDays(today(), 1)}"></label>
    <label class="check"><input type="checkbox" name="held" ${a.held === false ? '' : 'checked'}>Resta la retenció del 19 %</label>
    <details id="ax" ${a.cap || a.next ? 'open' : ''}><summary>L'interès canvia segons el saldo o la data</summary><p class="note" style="margin-top:0">Si només el donen fins a un import:</p><div class="two">${field('cap', 'Fins a (€)', a.cap)}${field('rest', 'La resta, al (%)', a.rest, 'placeholder="0"')}</div><p class="note">Si canviarà un dia, per exemple quan s'acabi una promoció:</p><div class="two"><label>A partir del<input type="date" name="nd" value="${a.next?.d || ''}" min="${addDays(today(), 1)}"></label>${field('nr', 'Interès nou (%)', a.next?.rate)}</div></details>
    <p class="note" id="ai"></p><p class="err" role="alert" hidden></p><div class="acts">${a.id ? '<button type="button" class="btn d" id="ad">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>${a.bal.length ? `<h2 class="sp">${isHome(a) ? 'Valors' : 'Saldos'} que has posat</h2><ul class="list">${[...a.bal].reverse().slice(0, 24).map(([d, v]) => `<li class="row"><span>${date(d)}</span><span><b>${eur(v)}</b>${a.bal.length > 1 ? ` <button class="btn" data-rmbal="${d}" aria-label="Treu el saldo ${ofDay(d)}">Treu</button>` : ''}</span></li>`).join('')}</ul>` : ''}${others.length ? `<h2 class="sp">Ajunta'l amb un altre compte</h2><p class="note">Els diners d'aquest compte es sumen a l'altre, i aquest desapareix.</p><div class="acts">${others.map(x => `<button class="btn" data-join="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : ''}`, own ? 'acc:' + a.id : cameFrom());
  $$('[data-join]').forEach(b => b.onclick = () => {
    const to = others.find(x => x.id === b.dataset.join); if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = `Segur? Ajunta'l amb ${to.name}`; return; }
    const old = db.accounts; db.accounts = db.accounts.filter(x => x.id !== a.id).map(x => x.id === to.id ? { ...x, ...T.joinAccount(x, a), ...((x.paid || a.paid) && { paid: [...(x.paid || []), ...(a.paid || [])].sort((p, q) => p[0] < q[0] ? -1 : 1) }) } : x); save(); on.render(); accountSheet(to.id); toast(`Ajuntat amb ${to.name}`, () => { db.accounts = old; save(); on.render(); if (sheet.open) accountSheet(a.id); });
  });
  const per = x => { const r = x.value.trim() ? parseNum(x.value) : 0; return r >= 0 && r < 30 ? r : NaN; };
  /** Condicions que hi ha escrites al formulari. */
  const terms = F => { const rate = per(F.rate), cap = parseEur(F.cap.value); return { rate, how: F.how.value, held: F.held.checked, ...(rate > 0 && cap > 0 && { cap, rest: per(F.rest) }) }; };
  const info = () => { const F = $('#af').elements, g = terms(F), r = g.rate, v = parseEur(F.v.value), home = F.kind.value === HOUSE; for (const x of ['rate', 'how', 'held']) F[x].closest('label').hidden = home; $('#ax').hidden = home; $('#ae').hidden = F.kind.value !== 'Dipòsit';
    $('#ai').textContent = home ? 'Posa-hi el valor i de quan és. Es mourà amb l\'índex de preus de l\'habitatge de segona mà a Catalunya (INE), que surt cada trimestre. És una mitjana: no sap com és casa teva.' : r > 0 && v > 0 ? `Uns ${eur(T.yearly([['2026-01-01', v, ...T.growth4(g)]], '2026-01-01'))} l'any${F.held.checked ? ', ja sense la retenció' : ''}. ${F.how.value === 'TIN' ? 'Es compta com si els cobressis cada mes. ' : ''}${a.id && a.rate && F.d.value === ld && v === lv && r !== a.rate ? 'L\'interès nou compta des d\'avui. ' : v > 0 && F.d.value ? `Compta des del ${dot(a.id && !a.rate && F.d.value === ld && v === lv ? a.bal[a.bal.findLastIndex(b => b[2]) + 1][0] : F.d.value)} ` : ''}El saldo creix una mica cada dia, encara que el banc pagui de cop.` : 'Si no té interès, deixa-ho en blanc.'; };
  $('#af').oninput = info; info();
  $$('[data-rmbal]').forEach(b => b.onclick = () => { db.accounts = db.accounts.map(x => x.id === a.id ? { ...x, bal: x.bal.filter(y => y[0] !== b.dataset.rmbal) } : x); save(); on.render(); accountForm(a.id); toast('Saldo tret', () => { db.accounts = db.accounts.map(x => x.id === a.id ? a : x); save(); on.render(); if (sheet.open) accountForm(a.id); }); });
  $('#af').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.v.value), home = F.kind.value === HOUSE; if (isNaN(v)) return say('El saldo no és un número vàlid.'); const g = home ? { rate: 0 } : terms(F), r = g.rate; if (isNaN(r) || isNaN(g.rest ?? 0)) return say('L\'interès ha de ser un percentatge entre 0 i 30.');
    const nr = per(F.nr), nd = F.nd.value; if (!home && nd && (isNaN(nr) || !F.nr.value.trim())) return say('Falta l\'interès nou a partir d\'aquella data.'); if (!home && nd && nd <= today()) return say('El canvi d\'interès ha de ser un dia que encara no hagi arribat.');
    const end = !home && F.kind.value === 'Dipòsit' && F.end.value; if (end && end <= today()) return say('El venciment ha de ser un dia que encara no hagi arribat.');
    const d = F.d.value, was = isHome(a) === home, sameRate = r === (a.rate || 0) && (!r || g.how === a.how && g.held === (a.held !== false) && (g.cap || 0) === (a.cap || 0) && (g.rest || 0) === (a.rest || 0)), kept = d === ld && v === lv;
    const e2 = T.growth4(g), prev = a.bal.at(-2)?.[0]; let bal;
    if (a.id && was && kept && sameRate) bal = a.bal;
    else if (a.id && was && kept && !a.rate) bal = a.ended ? [...a.bal.filter(b => b[0] !== today()), [today(), +balance(a).toFixed(2), ...e2]] : T.mendRate({ ...a, ...g }).bal;
    else if (a.id && was && kept) bal = [...a.bal.filter(b => b[0] !== today()), [today(), +balance(a).toFixed(2), ...e2]]; // un interès nou val des d'avui
    else if (prev && d <= prev) { // hi ha saldos entremig: només se'n pot canviar l'interès
      if (v !== lv || sameRate) return say(`Ja hi ha un saldo del ${dot(prev)} Si no és bo, treu-lo a la llista de sota i torna-ho a provar.`);
      bal = a.bal.map((b, i) => b[0] >= d || a.bal[i + 1]?.[0] > d ? [b[0], b[1], ...e2] : b);
    } else bal = [...(d > ld && v !== lv ? a.bal : a.bal.slice(0, -1)), [d, v, ...e2]];
    const o = { id: a.id || uid(), name: F.name.value.trim(), kind: F.kind.value, bal, ...(r && g), ...(!home && nd && { next: { d: nd, rate: nr } }), ...(end && { end }), ...(a.paid && !home && { paid: a.paid }), ...(a.ended && !r && { ended: a.ended, was: a.was }) }; db.accounts = a.id ? db.accounts.map(x => x.id === o.id ? o : x) : [...db.accounts, o]; save(); on.render(); own && !home ? accountSheet(o.id) : leaveAccount(); toast('Desat'); if (isHome(o)) loadHousing().then(() => { on.render(); }); };
  if (a.id) $('#ad').onclick = e => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = 'Segur? Esborra'; return; } const undo = erasing(() => { db.accounts = db.accounts.filter(x => x.id !== a.id); save(); }, () => { if (sheet.open) wealth(); }); on.render(); leaveAccount(); toast('Compte esborrat', undo); };
}
function wrapped() {
  const { idx, txs, S, est } = data(), M = T.byMonth(idx), ys = Object.keys(M).sort(), y = today().slice(5, 7) === '01' && ys.at(-2) || ys.at(-1); if (!y) return show('Resum de l\'any', '<p class="note">Encara no hi ha prou dies.</p>');
  const ms = M[y].m.map((v, i) => [i, v]).filter(x => x[1] != null), best = ms.reduce((a, b) => b[1] > a[1] ? b : a), bad = ms.reduce((a, b) => b[1] < a[1] ? b : a), name = i => new Date(2026, i, 1).toLocaleDateString('ca-ES', { month: 'long' });
  const from = y + '-01-01', star = Object.keys(S.funds).filter(f => S.funds[f].n > EPS).map(f => { const p = (cache[f]?.p || []).filter(x => x[0] <= y + '-12-31'), a = at(p, from) || p[0]; return [f, a ? p.at(-1)[1] / a[1] - 1 : -9]; }).sort((a, b) => b[1] - a[1])[0], n = txs.filter(t => !t.open && t.d.startsWith(y)).length, { worst } = T.drawdown(idx.filter(p => p[0] >= from && p[0] <= y + '-12-31'));
  const rows = [['Rendiment', pct(M[y].total)], ['Millor mes', `${name(best[0])}, ${pct(best[1])}`], ['Pitjor mes', `${name(bad[0])}, ${pct(bad[1])}`], star && star[1] > -9 && ['Millor fons', `${fund(star[0]).name}, ${pct(star[1])}`], ['Pitjor caiguda', pct(worst.dd)], n && ['Moviments fets', String(n)]].filter(Boolean);
  show(`El teu ${y}`, `<canvas id="wc" width="1080" height="1350" role="img" aria-label="${esc(rows.map(r => r.join(': ')).join('. '))}"></canvas><p class="note">La imatge no porta cap import, només percentatges.${est ? ' Són una estimació amb les participacions d\'ara.' : ''}</p><div class="acts"><button class="btn p" id="ws">Comparteix la imatge</button></div>`);
  const c = $('#wc'), x = c.getContext('2d'), F = 'Instrument, system-ui, sans-serif'; x.fillStyle = '#1d5b45'; x.fillRect(0, 0, 1080, 1350); x.textBaseline = 'top'; x.fillStyle = '#fff'; x.font = `700 44px ${F}`; x.fillText('ProInversió', 84, 80); x.font = `700 250px ${F}`; x.letterSpacing = '-10px'; x.fillText(y, 72, 150); x.letterSpacing = '0px';
  rows.forEach(([k, v], i) => { const Y = 500 + i * 128; x.fillStyle = '#b9d8cb'; x.font = `500 34px ${F}`; x.fillText(k, 84, Y); x.fillStyle = '#fff'; let s = 54; do x.font = `650 ${s}px ${F}`; while (x.measureText(v).width > 912 && --s > 24); x.fillText(v, 84, Y + 42); }); if (est) { x.fillStyle = '#b9d8cb'; x.font = `500 28px ${F}`; x.fillText('Estimació amb les participacions d\'ara', 84, 1280); }
  $('#ws').onclick = () => c.toBlob(async b => { const f = new File([b], `proinversio-${y}.png`, { type: 'image/png' }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* cancel·lat */ } } else (await import('./files.js')).download(b, f.name, f.type); });
}
function glossary() { show('Glossari', `<p class="note" style="margin-top:0">Quan vegis una paraula subratllada amb punts, prem-la i t'ho explica.</p><dl class="gl">${Object.values(WORDS).sort((a, b) => a[0].localeCompare(b[0], 'ca')).map(([n, t]) => `<dt>${n}</dt><dd>${t}</dd>`).join('')}</dl>`); }

/** Cada grup: títol, eines, de què va, pestanya (buida: només a Tot) i icona. */
export const TOOLS = [
  ['Com va', [['movers', 'Qui ha guanyat i qui ha perdut', movers], ['months', 'Rendiment per mesos', months], ['falls', 'Caigudes', falls], ['wrapped', 'Resum de l\'any', wrapped]], 'Guanys, mesos i caigudes', 'Cartera', 'M4 19V5M4 19h16M8 15l4-5 3 3 5-7'],
  ['D\'on surt el guany', [['origin', 'D\'on ve el guany', origin], ['real', 'Guany real, sense inflació', real], ['income', 'Dividends i interessos', income], ['lump', 'I si ho haguessis posat tot de cop?', allAtOnce]], 'Mercat, divisa, inflació i dividends', 'Cartera', 'M18.5 6.5a7.5 7.5 0 1 0 0 11M4 10.2h9.5M4 13.8h8.5'],
  ['Com està repartida', [['heat', 'Mapa de colors', heatmap], ['weights', 'Com ha canviat el repartiment', weights], ['currencies', 'Quant depens de cada moneda', currencies], ['companies', 'Empreses principals', companies], ['twins', 'Fons repetits', twins]], 'Fons, monedes i empreses', 'Cartera', 'M12 3a9 9 0 1 0 9 9h-9zM15.5 3.7a9 9 0 0 1 4.8 4.8h-4.8z'],
  ['Els fons, un per un', [['compare', 'Compara fons', compare], ['tracking', 'Cada fons i el seu índex', tracking], ['risk', 'Volatilitat', risk]], 'Comparar-los i veure com es mouen', 'Cartera', 'M6 20V10M12 20V4M18 20v-7'],
  ['Comissions', [['fees', 'Comissions', fees], ['feefund', 'Què et costarà cada fons', feeByFund]], 'El que pagues per invertir', 'Costos', 'M19 5 5 19M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16.5 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  ['Impostos', [['tax', 'Resum per a la renda', taxSummary], ['selltoday', 'Si venguessis avui', sellToday], ['withdraw', 'Simula una retirada', withdraw], ['losses', 'Pèrdues pendents', losses], ['limit', 'Límit del pla de pensions', limit]], 'La renda, vendre i el pla de pensions', 'Costos', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
  ['Objectius', [['goals', 'Objectius d\'estalvi', goals], ['when', 'Quan arribaràs a cada fita', goalDates], ['miles', 'Fites', milestones]], 'On vols arribar i quan', 'Futur', 'M5 21V4M5 4h12l-2.5 4L17 12H5'],
  ['Projeccions', [['future', 'Projecció a 5, 10 i 20 anys', future], ['netfuture', 'El teu patrimoni d\'aquí uns anys', netFuture], ['liveoff', 'Viure de les inversions', liveOff], ['whatif', 'Què passaria si…', whatIf]], 'Quant podries tenir d\'aquí uns anys', 'Futur', 'M3 17l6-6 4 4 8-9M15 6h6v6'],
  ['El teu patrimoni', [['wealth', 'Tot el patrimoni', wealth], ['month', 'Tancament de mes', monthClose], ['switch', 'Canviar d\'hipoteca?', switchSheet]], 'Tot el que tens i el tancament de mes', 'Patrimoni', 'M4 11l8-7 8 7M6 10v10h12V10'],
  ['Calendaris', [['calendar', 'Calendari d\'aportacions', calendar], ['pays', 'Calendari de pagaments', paymentCalendar]], 'Aportacions i pagaments', 'Patrimoni', 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4'],
  ['Informes i ajuda', [['files', 'Informe en PDF i Excel', files], ['glossary', 'Glossari', glossary]], 'Descàrregues i paraules explicades', '', 'M12 17v.01M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1 1-1.1 1.8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z']
];
export const openTool = k => TOOLS.flatMap(g => g[1]).find(t => t[0] === k)[2]();
export function toolList(area = 'Tot') {
  const { idx, h } = data(), M = T.byMonth(idx), y = Object.keys(M).sort().at(-1), { now } = T.drawdown(idx), g = db.goals[0], hint = {
    months: y && `${y}: ${pct(M[y].total)}`, falls: h.length > 1 && (now > -.0005 ? 'Al màxim' : pct(now)), goals: g && share(Math.min(1, goalValue(g) / g.target), 0), wealth: (db.accounts.length || db.loans.length || db.goods.length) && eur(summary(db.txs, today()).value + cash() + homes() + things() - debt()), limit: pensions().size && !db.txs.some(t => pensions().has(t.p) && lateOpen(t, today().slice(0, 4))) && eur(Math.max(0, T.PENSION_MAX - pensionPut(today().slice(0, 4)))) + ' lliures' };
  const seen = GUEST ? TOOLS.filter(g => g[3] === 'Cartera' || !g[3]).map(([n, l, ...r]) => [n, l.filter(t => t[0] !== 'files'), ...r]) : TOOLS;
  const areas = GUEST ? [] : ['Tot', ...new Set(TOOLS.map(g => g[3]).filter(Boolean))], cur = areas.includes(area) ? area : 'Tot';
  return (areas.length ? `<div class="tabs">${seg(areas.map(x => [x, x]), cur, 'area', 'Quines eines vols veure')}</div>` : '')
    + `${seen.filter(g => cur === 'Tot' || g[3] === cur).map(([n, l, sub, , d]) => `<section class="card tg"><div class="th"><span class="ti"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span><div><h2>${n}</h2><p>${sub}</p></div></div><ul class="list">${l.map(([k, t]) => `<li><button class="item tool" data-tool="${k}"><span class="n">${t}</span><span class="r s">${hint[k] || ''}</span></button></li>`).join('')}</ul></section>`).join('')}`;
}
