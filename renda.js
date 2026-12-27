// Impostos: resum de l'any per a la renda, què pagaries si venguessis avui i pèrdues d'altres anys.
import { parseEur, replay, EPS } from './core.js';
import { db, uid } from './store.js';
import { fund, summary, fxAt, guessed } from './calc.js';
import * as T from './tools.js';
import { esc, money, num, pct, date, dir, theDay } from './format.js';
import { $, $$, today, eur, sgn, show, say, changed, erasing, term, pensions } from './ui.js';
import { kv, field } from './toolsui.js';
import { interestOf } from './mapa.js';
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0), NAME = { gp: 'Vendes', rcm: 'Dividends i interessos' }, KEEP = 4;
export const lossList = () => db.prefs.find(x => x.id === 'perdues')?.list || [];
const setLosses = list => { db.prefs = [...db.prefs.filter(x => x.id !== 'perdues'), ...(list.length ? [{ id: 'perdues', list }] : [])]; };
const owned = () => { const P = pensions(); return db.txs.filter(t => !P.has(t.p)); };
/** Tot el que va a la base de l'estalvi d'un any, segons el que hi ha apuntat. */
export function taxYear(y) {
  const P = pensions(), sales = replay(owned()).sales.filter(s => s.d.startsWith(y)), divs = db.divs.filter(x => !P.has(x.p) && x.d.startsWith(y)).sort((a, b) => a.d < b.d ? -1 : 1);
  const ints = interestOf(y).filter(x => x.net > .005).map(x => { const held = x.a.held !== false, gross = held ? x.net / (1 - T.WITHHELD) : x.net; return { name: x.a.name, gross, tax: gross - x.net }; });
  const gp = sum(sales, s => s.gain), rcm = sum(divs, x => x.eur + (x.tax || 0)) + sum(ints, x => x.gross), held = sum(divs, x => x.tax || 0) + sum(ints, x => x.tax);
  return { y, sales, divs, ints, gp, rcm, held, r: T.settleTax(gp, rcm, lossList(), +y) };
}
const years = () => [...new Set([today().slice(0, 4), ...replay(owned()).sales.map(s => s.d.slice(0, 4)), ...db.divs.map(x => x.d.slice(0, 4)), ...db.accounts.filter(a => a.rate || a.was).flatMap(a => { const y0 = +a.bal[0][0].slice(0, 4); return Array.from({ length: +today().slice(0, 4) - y0 + 1 }, (_, i) => String(y0 + i)); })])].sort().reverse();
/** Ventes amb pèrdua amb compres del mateix fons a prop: Hisenda no deixa restar-les fins que vens les noves. */
const rebought = X => X.sales.filter(s => s.gain < -.005 && owned().some(t => (t.t === 'buy' && t.f === s.f || t.t === 'transfer' && t.to.f === s.f) && !t.open && Math.abs(Date.parse(t.d) - Date.parse(s.d)) <= 366 * 864e5));
export function taxSummary(y) {
  const ys = years(), now = today().slice(0, 4); if (typeof y !== 'string' || !ys.includes(y)) y = +today().slice(5, 7) <= 6 && ys.includes(String(now - 1)) ? String(now - 1) : now;
  const X = taxYear(y), { r } = X, diff = r.tax - X.held, bad = rebought(X), used = X.r.used.length;
  show('Resum per a la renda', `<label>Any<select id="ry">${ys.map(k => `<option ${k === y ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <p class="mid" style="margin-top:16px">${eur(Math.abs(diff))}</p><p style="margin:0">${Math.abs(diff) < .5 ? 'No et tocaria pagar res més per això.' : diff > 0 ? `és el que et tocaria pagar${X.held > .005 ? ' de més, a part del que ja t\'han retingut' : ''}` : 'és el que t\'haurien de tornar, perquè t\'han retingut de més'}${Math.abs(diff) < .5 ? '' : y === now ? ', de moment.' : '.'}</p>
    ${kv([['Guanys i pèrdues de vendes', sgn(X.gp), X.sales.length ? `${X.sales.length === 1 ? '1 venda' : `${X.sales.length} vendes`}, amb el mètode ${term('fifo')}` : 'No has venut res. Els traspassos entre fons no compten.', dir(X.gp)], ['Dividends, sense descomptar res', eur(sum(X.divs, d => d.eur + (d.tax || 0)))], ['Interessos dels comptes, sense descomptar res', eur(sum(X.ints, i => i.gross)), X.ints.map(i => `${esc(i.name)}: ${eur(i.gross)}`).join('<br>')], ['Ja t\'han retingut', eur(X.held)], used && ['Pèrdues que has compensat', eur(sum(r.used, u => u.v)), r.used.map(u => `${u.y}: ${eur(u.v)}`).join('<br>')], ['Base que tributa', eur(r.base)], ['Impost', eur(r.tax), 'El 19 % fins a 6.000 €, i més a partir d\'aquí']])}
    ${r.fresh.length ? `<div class="warn" style="margin:12px 0 0">Et queden ${eur(sum(r.fresh, f => f.v))} de pèrdues del ${y} per restar els ${KEEP} anys següents. Quan facis la declaració, apunta-les a Pèrdues pendents.</div>` : ''}
    ${bad.length ? `<div class="warn" style="margin:12px 0 0">Has venut amb pèrdua ${[...new Set(bad.map(s => esc(fund(s.f).name)))].join(', ')} i n'has comprat a prop de la venda. Si entre una cosa i l'altra han passat menys de dos mesos (o d'un any, segons el tipus de fons), aquesta pèrdua encara no es pot restar. Aquí es compta com si sí.</div>` : ''}
    ${X.sales.length ? `<details><summary>Vendes, una per una</summary>${kv(X.sales.map(s => [esc(fund(s.f).name), sgn(s.gain), `${date(s.d)} · venut per ${eur(s.got)}, havia costat ${eur(s.cost)}`, dir(s.gain)]))}</details>` : ''}
    <div class="acts"><button class="btn" id="rx">Excel</button><button class="btn p" id="rp">Descarrega el PDF</button></div><div class="acts"><button class="btn" data-losses>Pèrdues pendents${lossList().length ? ` (${lossList().length})` : ''}</button></div>
    ${owned().some(guessed) ? '<p class="note">Hi ha posicions inicials amb una data i un cost aproximats: si n\'has venut, el guany també ho és.</p>' : ''}<p class="note">Només hi ha el que has apuntat aquí. Trams del ${T.TAX_YEAR}, sense les normes de Navarra i el País Basc ni el mínim personal. Els plans de pensions tributen a part. És una ajuda per contrastar l'esborrany, no un càlcul oficial: el que compta són les dades fiscals dels teus bancs.</p>`);
  $('#ry').onchange = e => taxSummary(e.target.value); $('#rp').onclick = () => taxFile(X, 'pdf'); $('#rx').onclick = () => taxFile(X, 'xlsx');
}
async function taxFile(X, kind) {
  const F = await import('./files.js'), D = d => date(d, { day: '2-digit', month: '2-digit', year: 'numeric' }), { r } = X, c = v => +v.toFixed(2), name = `renda-${X.y}`;
  const rows = [['Guanys i pèrdues de vendes', X.gp], ['Dividends (íntegres)', sum(X.divs, d => d.eur + (d.tax || 0))], ['Interessos (íntegres)', sum(X.ints, i => i.gross)], ['Retencions', X.held], ...(r.used.length ? [['Pèrdues d\'altres anys compensades', sum(r.used, u => u.v)]] : []), ['Base que tributa', r.base], ['Impost aproximat', r.tax], ['Diferència amb les retencions', r.tax - X.held]];
  if (kind === 'xlsx') return F.download(F.makeXlsx([{ name: 'Resum', rows: [['Concepte', 'Import (€)'], ...rows.map(([k, v]) => [k, c(v)])] }, { name: 'Vendes', rows: [['Data', 'Fons', 'ISIN', 'Participacions', 'Transmissió (€)', 'Adquisició (€)', 'Guany (€)'], ...X.sales.map(s => [{ d: s.d }, fund(s.f).name, fund(s.f).isin || '', s.n, c(s.got), c(s.cost), c(s.gain)])] }, { name: 'Dividends', rows: [['Data', 'Inversió', 'Íntegre (€)', 'Retenció (€)', 'Net (€)'], ...X.divs.map(x => [{ d: x.d }, fund(x.f).name, c(x.eur + (x.tax || 0)), c(x.tax || 0), c(x.eur)])] }, { name: 'Interessos', rows: [['Compte', 'Íntegre (€)', 'Retenció (€)', 'Net (€)'], ...X.ints.map(i => [i.name, c(i.gross), c(i.tax), c(i.gross - i.tax)])] }]), name + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  F.download(F.makePdf([{ h1: `Resum per a la renda ${X.y}` }, { p: `ProInversió · fet el ${D(today())}` }, { h2: 'Resum' }, { table: [['Concepte', 'Import'], ...rows.map(([k, v]) => [k, money(v)])], w: [.7, .3], right: [1], head: true },
    ...(X.sales.length ? [{ h2: 'Vendes (FIFO)' }, { table: [['Data', 'Fons', 'Transmissió', 'Adquisició', 'Guany'], ...X.sales.map(s => [D(s.d), fund(s.f).name, money(s.got), money(s.cost), money(s.gain)])], w: [.13, .39, .16, .16, .16], right: [2, 3, 4], head: true }] : []),
    ...(X.divs.length ? [{ h2: 'Dividends' }, { table: [['Data', 'Inversió', 'Íntegre', 'Retenció', 'Net'], ...X.divs.map(x => [D(x.d), fund(x.f).name, money(x.eur + (x.tax || 0)), money(x.tax || 0), money(x.eur)])], w: [.13, .39, .16, .16, .16], right: [2, 3, 4], head: true }] : []),
    ...(X.ints.length ? [{ h2: 'Interessos dels comptes' }, { table: [['Compte', 'Íntegre', 'Retenció', 'Net'], ...X.ints.map(i => [i.name, money(i.gross), money(i.tax), money(i.gross - i.tax)])], w: [.49, .17, .17, .17], right: [1, 2, 3], head: true }] : []),
    { p: 'Interessos calculats amb l\'interès apuntat. Document orientatiu: contrasta-ho amb les dades fiscals dels teus bancs.' }]), name + '.pdf', 'application/pdf');
}

/* ---------- Si venguessis avui ---------- */
export function sellToday() {
  const txs = owned(), S = summary(txs, today()), ids = Object.keys(S.funds).filter(f => S.funds[f].n > EPS); if (!ids.length) return show('Si venguessis avui', '<p class="note">No tens cap fons fora dels plans de pensions.</p>');
  const X = taxYear(today().slice(0, 4)), extra = g => T.settleTax(X.gp + g, X.rcm, lossList(), +X.y).tax - X.r.tax, l = ids.map(f => { const s = T.simulateSale(txs, f, S.funds[f].n, S.funds[f].px, fxAt(fund(f).ccy, today()), today()); return { f, gain: s.gain, got: s.got, tax: extra(s.gain) }; }).sort((a, b) => b.tax - a.tax), G = sum(l, x => x.gain), V = sum(l, x => x.got), all = extra(G);
  show('Si venguessis avui', `<p class="mid">${eur(Math.max(0, all))}</p><p style="margin:0">pagaries d'impost si ho venguessis tot. Et quedarien ${eur(V - all)}.</p><h2 class="sp">Si només venguessis un fons</h2>${kv(l.map(x => [esc(fund(x.f).name), eur(Math.max(0, x.tax)), `${x.gain < 0 ? 'Pèrdua' : 'Guany'} ${sgn(x.gain)} · et quedarien ${eur(x.got - x.tax)}${x.tax < -.005 ? ` · i pagaries ${eur(-x.tax)} menys per la resta` : ''}`]))}
    <p class="note">Compta el que ja has venut i cobrat aquest any${lossList().length ? ' i les pèrdues pendents' : ''}. Traspassar a un altre fons no tributa. Els ETF i les accions no es poden traspassar. Trams del ${T.TAX_YEAR}: és orientatiu.</p><div class="acts"><button class="btn" data-tool="withdraw">Prova un import concret</button></div>`);
}

/* ---------- Pèrdues d'altres anys ---------- */
export function losses() {
  const now = +today().slice(0, 4), l = [...lossList()].sort((a, b) => a.y - b.y), auto = years().filter(y => +y < now && +y >= now - KEEP).flatMap(y => { const X = taxYear(y); return X.r.fresh.map(f => ({ ...f, y: +y })); }).filter(a => !l.some(x => x.y === a.y && x.k === a.k));
  show('Pèrdues pendents', `<p class="note" style="margin-top:0">Si un any vas perdre més del que vas guanyar, ho pots restar dels guanys dels ${KEEP} anys següents. Surt a la declaració d'aquell any.</p>
    ${l.length ? `<ul class="list">${l.map(x => { const end = x.y + KEEP; return `<li><button class="item" data-loss="${esc(x.id)}"><span class="n">${x.y} · ${NAME[x.k]}</span><span class="r v">${eur(x.v)}</span><span class="s wide">${end < now ? 'Ja ha caducat' : end === now ? 'Últim any per restar-la' : `La pots restar fins a l'any ${end}`}</span></button></li>`; }).join('')}</ul>` : ''}
    ${auto.map((a, i) => `<div class="warn">L'app veu una pèrdua de ${eur(a.v)} el ${a.y} que no tens apuntada. <button class="btn" data-auto="${i}">Apunta-la</button></div>`).join('')}
    <form id="lo"><h2 class="sp">Afegeix-ne una</h2><div class="two"><label>Any<select name="y">${Array.from({ length: KEEP }, (_, i) => `<option>${now - 1 - i}</option>`).join('')}</select></label>${field('v', 'Encara et queda (€)', '', 'required')}</div><label>De què era<select name="k"><option value="gp">Vendes de fons, accions o cripto</option><option value="rcm">Dividends i interessos</option></select></label><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Afegeix</button></div></form>
    <p class="note">Primer es resten dels guanys del mateix tipus. Si en sobren, de l'altre tipus només en poden restar fins al 25 %. Es fan servir les més antigues primer, i cada any s'ha de restar tot el que es pugui.</p>`);
  const add = (y, k, v) => { setLosses([...lossList(), { id: uid(), y, k, v: +v.toFixed(2) }]); changed('Apuntada'); losses(); };
  $('#lo').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.v.value); if (!(v > 0)) return say('L\'import ha de ser més gran que zero.'); add(+F.y.value, F.k.value, v); };
  $$('[data-auto]').forEach(b => b.onclick = () => { const a = auto[b.dataset.auto]; add(a.y, a.k, a.v); });
  $$('[data-loss]').forEach(b => b.onclick = () => { const undo = erasing(() => setLosses(lossList().filter(x => x.id !== b.dataset.loss))); changed('Pèrdua treta', undo); losses(); });
}
