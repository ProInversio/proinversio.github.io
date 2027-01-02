import { paidDeal, replay, xirr, at, addDays, parseNum, parseEur, parsePrice, parseImport, sortTx, versus, rebalance, due, isCrypto, guessRegion, REGIONS, EPS } from './core.js';
import { db, cache, save, uid, backup, restore, combine, MIRROR, refresh, loadFx, search, INDEXES, indexKey, indexName, terOf, inUse, hooks, needsBackup, HOUSE, GUEST } from './store.js';
import { fallLimits, fund, reset, prices, fxAt, hasFx, inMoney, summary, history, backdate, guessed, atMarket, since, dealGain, importDue } from './calc.js';
import { pushState, enablePush, disablePush, testPush } from './push.js';
import { sync, join, newCode, validCode } from './sync.js';
import { lineChart } from './chart.js';
import { axisNum, esc, money, eur0, num, signed, pct, date, dir, theDay, ofDay } from './format.js';
import { VERSION } from './config.js';
import { $, $$, sheet, view, today, col, colorOf, eur, sgn, qty, RANGES, TYPE, mine, cut, pensions, toast, stamp, seg, show, close, on, changed, erasing, term, say, sinceNote, plain } from './ui.js';
import { toolList, openTool, goalForm, accountForm, cashSheet, loanForm, loanSheet, cash, homes, things, debt, goalValue } from './toolsui.js';
import { TABS, renderAccounts, accountSheet, billForm, cushionSheet, versusSheet, dueDeposits } from './comptes.js';
import { closeMonth, newMilestone, goldSheet, brokerSheet, dailyCopy, copiesSheet, searchSheet } from './extres.js';
import { divForm, noteForm, notesList, notesFor } from './mapa.js';
import { variableForm, switchSheet, goodForm, workForm, reviewLoans, sweepFiles } from './pagaments.js';
import { shareSheet, publish, loadGuest, guestBar, forbidden } from './mira.js';
import { feed, feedSheet } from './full.js';
import { losses } from './renda.js';
import { repeatSheet, pickBar, pickDelete, pickEdit } from './diari.js';
import { parseBroker } from './brokers.js';
import { qrSvg } from './qr.js';
import { readXlsx, parseStatement, matchFund, navBefore, plan, settled } from './statement.js';
import { newAlerts } from './notify.js';
import { guard, lockPanel, unlocked } from './lock.js';
import { readShot, shotRows, loanAt, balanceAt, mendRate, rollAccount, rebase } from './tools.js';

const main = $('#main'), loanLeft = l => loanAt(l, today());
const watched = () => Object.keys(db.funds).filter(f => db.funds[f].watch);

/* ---------- Pantalla principal ---------- */

/** Torna a pintar la pantalla sense treure el cursor del camp on s'està escrivint. */
function render() {
  const a = document.activeElement, id = main.contains(a) && a.id, sel = id && a.type !== 'select-one' ? [a.selectionStart, a.selectionEnd] : null, val = a?.value;
  draw(); const n = id && document.getElementById(id); if (!n || n === a) return;
  n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) { n.value = val; try { n.setSelectionRange(...sel); } catch { /* el camp no ho admet */ } }
}
const PAGES = { home: 'ProInversió', inv: 'Inversions', acc: 'Comptes', tools: 'Eines' };
const H = window.history; let homing = false;
/** Canvia d'apartat. El botó enrere del mòbil torna a Inici abans de sortir de l'app. */
function go(page, sec) {
  if (page === 'home') { if (H.state?.page) { homing = true; H.back(); } } else if (!H.state?.page) H.pushState({ page: 1 }, '');
  view.page = page; if (page === 'acc') view.acc = sec || 'all'; render(); scrollTo(0, 0); $('#ports:not([hidden]) [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}
on.back = () => { if (homing) { homing = false; if (view.page !== 'home') H.pushState({ page: 1 }, ''); return; } if (view.page !== 'home') { view.page = 'home'; render(); scrollTo(0, 0); } };
function draw() {
  reset(); tidy(); document.body.classList.toggle('hid', !!db.ui.hide); if (view.page !== 'inv' || view.tab !== 'mov') view.pick = null; const P = view.page, many = db.ports.length > 1;
  if (!['all', 'watch'].includes(db.ui.port) && !db.ports.some(p => p.id === db.ui.port) || P === 'tools' && db.ui.port === 'watch') db.ui.port = 'all';
  if (db.ports.length === 1 && db.ui.port === 'all') db.ui.port = db.ports[0].id;
  const chip = (id, n) => `<button class="chip" data-port="${esc(id)}" aria-pressed="${db.ui.port === id}">${esc(n)}</button>`, inv = P === 'inv';
  $('#ports').hidden = P !== 'acc' && !(inv && (db.ports.length || watched().length) || P === 'tools' && many);
  $('#ports').innerHTML = P === 'acc' ? TABS.map(([k, n]) => `<button class="chip" data-acc="${k}" aria-pressed="${(view.acc || 'all') === k}">${n}</button>`).join('') : (many ? chip('all', 'Totes') : '') + db.ports.map(p => chip(p.id, p.name)).join('') + (inv ? chip('watch', 'Seguiment') : '');
  $('#title').textContent = PAGES[P]; $$('#bar [data-go]').forEach(b => b.dataset.go === P ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#refresh').classList.toggle('spin', view.busy); $('#hide').setAttribute('aria-pressed', db.ui.hide);
  main.className = P === 'inv' ? '' : 'duo'; $('#ports').setAttribute('aria-label', P === 'acc' ? 'Comptes' : 'Carteres');
  if (P === 'acc') renderAccounts(); else if (P === 'tools') main.innerHTML = toolList(view.area); else if (P === 'home') renderHome(); else if (db.ui.port === 'watch') renderWatch(); else renderInv();
  if (GUEST && db.ports.length) main.insertAdjacentHTML('afterbegin', guestBar());
}
const deposits = () => dueDeposits(today()).map(a => `<div class="warn row"><span><b>${esc(a.name)}</b> ${a.ended ? `va vèncer ${theDay(a.ended, { day: 'numeric', month: 'long' })} i ja no creix` : a.end === today() ? 'venç avui' : `venç ${theDay(a.end, { day: 'numeric', month: 'long' })}`}.</span><button class="btn" data-account="${esc(a.id)}">Obre'l</button></div>`).join('');
function lateImport() { const n = !GUEST && Date.now() > (db.ui.laterImp || 0) && importDue(today()); return n ? `<div class="warn"><b>Fa ${n} dies que no hi ha cap compra nova.</b> Si n'has fet, importa l'extracte.<div class="acts"><button class="btn p" data-import>Importa'l</button><button class="btn" data-laterimp>Més tard</button></div></div>` : ''; }
/** El que té data: interessos que canvien i dipòsits que vencen. */
function tidy() { const l = db.accounts.map(a => rollAccount(a, today())); if (l.some((a, i) => a !== db.accounts[i])) { db.accounts = l; save(); } reviewLoans(); }
const START = `<div class="card empty"><h2>Comença la teva cartera</h2><p class="note">Crea'n una i afegeix-hi compres, o carrega una còpia que ja tinguis.</p>
      <div class="acts"><button class="btn p" data-newport>Crea una cartera</button><button class="btn" data-restore>Carrega una còpia</button></div></div>`;
const opened = S => Object.keys(S.funds).filter(f => S.funds[f].n > EPS).sort((a, b) => S.funds[b].value - S.funds[a].value);
function stale(S) {
  const bad = view.failed.filter(f => f.startsWith('FX:') || S.funds[f]?.n > EPS);
  return bad.length > 1 && bad.length >= opened(S).length ? `<div class="warn">${navigator.onLine ? 'El servei de preus no respon ara mateix' : 'No tens connexió'}. Es mostren els últims valors coneguts.</div>` : bad.length ? `<div class="warn">No s'ha pogut actualitzar ${bad.map(f => esc(f.startsWith('FX:') ? 'el canvi ' + f.slice(3) : fund(f).name)).join(', ')}. Es mostra l'últim valor conegut.</div>` : '';
}
const notes = () => view.notes.length ? `<div class="warn row"><span>${view.notes.map(esc).join('<br>')}</span><button class="btn" data-seen>Entesos</button></div>` : '';
/** Ordre i peces d'Inici, triats a Configuració: [[peça, visible]…]. */
const HOME = { inv: 'Inversions', acc: 'Comptes, casa i préstecs', watch: 'Seguiment', goals: 'Objectius', month: 'Aquest mes' };
const homeList = () => { const l = (db.ui.home || []).filter(x => HOME[x[0]]), base = [['inv', 1], ['acc', 1], ['month', 1], ['goals', 1], ['watch', 1]]; return [...l, ...base.filter(x => !l.some(y => y[0] === x[0]))]; };
/** Inici: tot el que tens d'un cop d'ull. Cada fila obre el seu apartat. */
/** El que creix l'estalvi cada dia amb els interessos posats, en euros. */
const perDay = () => db.accounts.filter(a => a.kind !== HOUSE).reduce((s, a) => s + balanceAt(a.bal, addDays(today(), 1)) - balanceAt(a.bal, today()), 0);
function renderHome() {
  const S = summary(db.txs, today()), home = homes(), owe = debt(), saved = cash(), w = watched(), extra = db.accounts.length + db.loans.length + db.goods.length > 0;
  if (!db.ports.length && !extra && !w.length) { main.innerHTML = START; return; }
  const row = (at, n, s, v, r = '', c = '') => `<li><button class="item" ${at}><span class="n">${esc(n)}</span><span class="r v">${v}</span><span class="s">${s}</span><span class="r s ${c}">${r}</span></button></li>`;
  const live = db.loans.filter(l => loanLeft(l) > 0);
  const part = {
    inv: () => `<section class="card">${db.ports.length > 1 ? `<div class="item total"><h2>Total d'inversions</h2><b class="r">${eur(S.value)}</b><span class="s">Suma de les ${db.ports.length} carteres</span><span class="r s ${dir(S.day)}">${S.prev ? `${sgn(S.day)} · ${pct(S.day / S.prev)}` : ''}</span></div>` : '<h2>Inversions</h2>'}${db.ports.length ? `<ul class="list ${db.ports.length > 1 ? 'parts' : ''}">${db.ports.map(p => { const x = summary(db.txs.filter(t => t.p === p.id), today()), n = opened(x).length;
    return `<li><button class="item" data-go="inv" data-port="${esc(p.id)}"><span class="n">${esc(p.name)}</span><span class="r v">${eur(x.value)}</span>
      ${x.prev ? `<span class="s">Últim dia</span><span class="r s ${dir(x.day)}">${sgn(x.day)} · ${pct(x.day / x.prev)}</span>` : ''}${db.pend.some(o => o.p === p.id) ? `<span class="s">Compres en curs</span><span class="r s">${eur(pendSum(db.pend.filter(o => o.p === p.id)))}</span>` : ''}${x.cost ? `<span class="s">Guany total</span><span class="r s ${dir(x.gain)}">${sgn(x.gain)} · ${pct(x.gain / x.cost)}</span>` : `<span class="s">${n ? '' : 'Encara buida'}</span>`}${x.cost && ccyOf(p) !== 'EUR' ? (y => `<span class="s">En ${PAY.find(z => z[0] === p.ccy)[1].split(' (')[0].toLowerCase()}</span><span class="r s">${eur(y.value, p.ccy)} · <span class="${dir(y.gain)}">${pct(y.gain / y.cost)}</span></span>`)(summary(db.txs.filter(t => t.p === p.id), today(), p.ccy)) : ''}</button></li>`; }).join('')}</ul>` : '<div class="acts"><button class="btn" data-newport>Crea una cartera</button></div>'}</section>`,
    acc: () => `<section class="card"><h2>Comptes, casa i préstecs</h2>${extra ? `<ul class="list">${db.accounts.some(a => a.kind !== HOUSE) ? row('data-go="acc" data-sec="savings"', 'Estalvi', perDay() > .005 ? 'Interessos' : 'Sense interès posat', eur(saved), perDay() > .005 ? `${sgn(perDay())} al dia` : '', 'up') : ''}${home ? row('data-go="acc" data-sec="home"', 'Casa', 'Segons l\'índex de preus', eur(home)) : ''}${db.goods.length ? row('data-go="acc" data-sec="all"', 'Altres béns', db.goods.length === 1 ? esc(db.goods[0].name) : `${db.goods.length} béns`, eur(things())) : ''}${db.loans.length ? row('data-go="acc" data-sec="loans"', 'Préstecs', `${eur(live.reduce((s, l) => s + l.pay, 0))} al mes`, sgn(-owe)) : ''}
    ${row('data-tool="wealth"', 'Evolució del patrimoni', 'Gràfic i repartiment', '')}</ul>` : '<p class="note">Afegeix-hi l\'estalvi, la casa o la hipoteca i aquí dalt veuràs el patrimoni sencer.</p><div class="acts"><button class="btn" data-go="acc">Afegeix-los</button></div>'}</section>`,
    watch: () => `${w.length ? `<section class="card"><h2>Seguiment</h2><ul class="list">${w.slice(0, 4).map(f => { const c = change(f, 1), l = prices(f).at(-1); return row(`data-fund="${esc(f)}"`, fund(f).name, 'Últim dia', l ? `${num(l[1], 4, 2)} ${esc(fund(f).ccy)}` : '–', pct(c), dir(c)); }).join('')}</ul>${w.length > 4 ? `<div class="acts" style="margin-top:10px"><button class="btn" data-go="inv" data-port="watch">Mostra els ${w.length}</button></div>` : ''}</section>` : ''}`,
    goals: () => db.goals.length ? `<section class="card"><h2>Objectius</h2><ul class="list">${db.goals.map(g => { const v = goalValue(g); return `<li><button class="item" data-goal="${esc(g.id)}"><span class="n">${esc(g.name)}</span><span class="r v">${share(Math.min(1, v / g.target))}</span><span class="meter wide"><span style="width:${Math.min(100, v / g.target * 100)}%"></span></span><span class="s wide">${eur(v)} de ${eur(g.target)}</span></button></li>`; }).join('')}</ul></section>` : '',
    month: () => { const m = today().slice(0, 7), r = closeMonth(m, today()); return `<section class="card"><ul class="list">${row('data-tool="month"', `Aquest mes, ${date(today(), { month: 'long' })}`, 'Aportat, guanyat i tornat', sgn(r.total))}</ul></section>`; }
  };
  const mile = newMilestone(); if (mile && !view.notes.includes(mile)) view.notes.push(mile);
  main.innerHTML = `${notes()}${stale(S)}${deposits()}${lateImport()}
  ${!GUEST && needsBackup(Date.now()) ? `<div class="warn"><b>${db.ui.saved ? 'Fa més de 30 dies que no deses cap còpia' : 'Encara no has desat cap còpia'}.</b> Les dades només són en aquest dispositiu: si s'esborren, es perden.<div class="acts"><button class="btn p" data-backup>Desa una còpia</button><button class="btn" data-later>Més tard</button></div></div>` : ''}
  <section class="hero"><div><div class="k">${owe ? 'Patrimoni net' : extra ? 'Patrimoni total' : 'Valor actual'}</div><div class="big">${eur(S.value + saved + home - owe)}</div>${S.prev ? `<p class="sum"><b class="${dir(S.day)}">${sgn(S.day)}</b> l'últim dia</p>` : ''}</div></section>
  ${homeList().filter(x => x[1]).map(([k]) => part[k]()).join('')}`;
}
/** La moneda en què es mostra la cartera oberta: la que s'hagi triat, si ja se'n té el canvi. Els totals de tot plegat van en euros. */
const ccyOf = p => p?.ccy && p.ccy !== 'EUR' && hasFx(p.ccy) ? p.ccy : 'EUR', cc = () => ccyOf(db.ports.find(p => p.id === db.ui.port)), mny = v => eur(v, cc()), mnyS = v => sgn(v, cc());
const indexIn = () => { const p = indexPrices(), c = cc(); return p && c !== 'EUR' ? p.map(([d, v]) => [d, v / fxAt(c, d)]) : p; };
function renderInv() {
  if (!db.ports.length) { main.innerHTML = START; return; }
  const txs = mine(), S = summary(txs, today(), cc()), open = opened(S);
  if (!txs.length) { main.innerHTML = `<div class="card empty"><h2>Encara no hi ha moviments</h2><p class="note">Afegeix la primera compra d'aquesta cartera.</p>
      <div class="acts"><button class="btn p" data-addtx>Afegeix moviment</button><button class="btn" data-import>Importa</button></div></div>${pendCard()}`; return; }
  main.innerHTML = `${notes()}${stale(S)}
  ${S.short ? '<div class="warn">Hi ha una venda o un traspàs amb més participacions de les que tenies. Revisa els moviments.</div>' : ''}
  <section class="hero"><div><div class="k">Valor actual${cc() === 'EUR' ? '' : `, en ${PAY.find(x => x[0] === cc())[1].split(' (')[0].toLowerCase()}`}</div><div class="big">${mny(S.value)}</div><p class="sum"><b class="${dir(S.gain)}">${mnyS(S.gain)} · ${pct(S.gain / S.cost)}</b> de guany</p></div>
    <div class="stats">
      <div><div class="k">Últim dia</div><div class="v ${dir(S.day)}">${S.prev ? `<span>${mnyS(S.day)}</span> <span>${pct(S.day / S.prev)}</span>` : '–'}</div></div>
      <div><div class="k">Cost de compra</div><div class="v">${mny(S.cost)}</div></div>
      ${S.fees > .005 ? `<div><div class="k">Comissions pagades</div><div class="v">${mnyS(-S.fees)}</div></div>` : ''}
      ${Math.abs(S.realized) > .005 ? `<div><div class="k">Guany ja cobrat</div><div class="v ${dir(S.realized)}">${mnyS(S.realized)}</div></div>` : ''}
      ${S.divs > .005 ? `<div><div class="k">Dividends cobrats</div><div class="v up">${mnyS(S.divs)}</div></div>` : ''}
    </div></section>
  <div class="tabs">${seg([['fons', 'Fons'], ['mov', 'Moviments'], ['ana', 'Anàlisi']], view.tab, 'tab', 'Secció')}</div>
  ${view.tab !== 'fons' ? `<section class="card">${view.tab === 'mov' ? txList(txs) : analysis(S, open, txs)}</section>` : `  <div class="cols"><div><section class="card"><div class="row"><h2>Evolució</h2>${seg([['gain', 'Guany'], ['value', 'Valor'], ['index', 'Índex'], ['funds', 'Fons']], view.mode, 'mode', 'Què es mostra')}</div>
    <p class="note" id="mchg" aria-live="polite" style="font-size:16px"></p><div class="chart" id="chart"></div>
    ${view.mode === 'value' ? '<div class="legend"><span><i style="background:var(--s1)"></i>Valor</span><span><i style="background:var(--ink2)"></i><span id="lgc">Cost de compra</span></span></div>' : ''}
    <p class="note" id="dl" hidden>Cada punt és un dia que vas comprar o vendre. <span style="white-space:nowrap">Prem-lo</span> per veure'n l'import.</p>
    ${view.mode === 'funds' ? '<div id="fl"></div>' : ''}
    ${!['index', 'funds'].includes(view.mode) && txs.some(guessed) ? '<p class="note"><b>Estimació:</b> com si haguessis tingut tot aquest temps les participacions d\'ara. Amb les compres reals sortirà l\'evolució de debò.</p>' : ''}
    ${view.mode === 'index' && !txs.some(guessed) ? '<div class="legend"><span><i style="background:var(--s1)"></i>La teva cartera</span><span><i style="background:var(--f2)"></i>Els mateixos diners a l\'índex</span></div>' + (since(txs) ? `<p class="note">${esc(sinceNote(txs))}</p>` : '') : ''}
    ${view.mode === 'index' ? `<label>Índex<select id="ix">${Object.entries(INDEXES).map(([k, n]) => `<option value="${k}" ${indexKey() === '_index:' + k ? 'selected' : ''}>${n}</option>`).join('')}${Object.entries(db.funds).filter(([, f]) => f.ccy === 'EUR').map(([k, f]) => `<option value="${esc(k)}" ${indexKey() === k ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>` : ''}
    <div class="row" style="margin-top:10px">${seg(Object.keys(RANGES).map(k => [k, k]), view.range, 'range', 'Període')}<span id="nl"></span></div></section></div>
  <div>${pendCard()}<section class="card">${fundList(S, open, txs)}</section></div></div>`}`;
  drawMain(txs);
}
const change = (f, n) => { const s = prices(f), l = s.at(-1); if (!l || s.length < 2) return null; const p = n === 1 ? s.at(-2) : at(s, addDays(l[0], -n)); return p ? l[1] / p[1] - 1 : null; };
function renderWatch() {
  const w = watched();
  if (!w.length) { main.innerHTML = '<div class="card empty"><h2>Encara no segueixes cap fons</h2><p class="note">Afegeix-ne un per veure\'n l\'evolució sense haver-lo comprat.</p><div class="acts"><button class="btn p" data-watchnew>Segueix un fons o cripto</button></div></div>'; return; }
  main.innerHTML = `<section class="card"><ul class="list">${w.map(f => { const l = prices(f).at(-1), c = (n, t) => { const v = change(f, n); return `<span>${t} <b class="${dir(v)}">${pct(v)}</b></span>`; };
    return `<li><button class="item" data-fund="${esc(f)}"><span class="n">${esc(fund(f).name)}</span><span class="r v">${l ? `${num(l[1], 4, 2)} ${esc(fund(f).ccy)}` : '–'}</span>
      <span class="s chg">${c(1, 'Últim dia')}${c(31, '1 mes')}${c(183, '6 mesos')}${c(366, '1 any')}</span><span class="s wide">${stamp(f, l?.[0])}</span></button></li>`; }).join('')}</ul><div class="acts" style="margin-top:10px"><button class="btn" data-watchnew>Segueix un fons o cripto</button></div></section>`;
}
const indexPrices = () => cache[indexKey()]?.p;
function drawMain(txs) {
  const el = $('#chart'); if (!el) return;
  const mode = view.mode, h = history(backdate(txs, today()), today(), cc()), ax = (v, step) => db.ui.hide ? '••' : axisNum(v, step), part = l => l.length < h.length;
  if (mode === 'funds') {
    const from = addDays(today(), -Math.min(RANGES[view.range], 40000)), S = summary(txs, today(), cc()), ids = opened(S).filter(f => prices(f).length > 1), start = view.range === 'Max' ? txs.map(t => t.d).sort()[0] : from;
    if (!ids.length) { el.innerHTML = '<p class="note">Encara no hi ha prou preus dels teus fons.</p>'; return; }
    const pts = rebase(ids.map(f => prices(f)), start).map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k === 'd' ? v : v / 100 - 1]))), l = pts.at(-1), rows = ids.map((f, i) => [f, i, l?.['s' + i] ?? 0]).sort((a, b) => b[2] - a[2]);
    $('#mchg').textContent = pts.length > 1 ? `Què ha fet cada fons des ${ofDay(pts[0].d)}, l'hagis tingut tot aquest temps o no.` : '';
    $('#fl').innerHTML = pts.length > 1 ? `<ul class="list">${rows.map(([f, , v]) => `<li><button class="item" data-fund="${esc(f)}" style="padding:9px 0"><span><span class="sw" style="background:${colorOf(f)}"></span>${esc(fund(f).name)}</span><span class="r v ${dir(v)}">${pct(v)}</span></button></li>`).join('')}</ul>` : '';
    return lineChart(el, { pts, zero: true, axis: (v, step) => `${axisNum(v * 100, +(step * 100).toPrecision(6))} %`, label: 'Tots els fons de la cartera', lines: ids.map((f, i) => ({ key: 's' + i, name: fund(f).name, color: colorOf(f) })), tip: p => rows.map(([f, i]) => `<span class="tl"><i style="background:${colorOf(f)}"></i>${pct(p['s' + i])}</span>`).join('') + date(p.d) });
  }
  if (mode === 'index') {
    if (txs.some(guessed)) { el.innerHTML = '<p class="note">Per comparar-ho amb l\'índex calen les dates reals de les teves compres. Importa-les des de Moviments.</p>'; return; }
    const m = atMarket(txs), h = history(m, today(), cc()), idx = versus(summary(m, today(), cc()).flows, indexIn(), h.map(p => p.d));
    if (!idx) { el.innerHTML = '<p class="note">Encara no hi ha dades de l\'índex per a aquestes dates.</p>'; return; }
    const pts = cut(h.map(p => ({ ...p, idx: idx.get(p.d) })), view.range);
    // En un tros del temps, tots dos comencen de zero: es compara què ha fet cadascun aquests dies.
    if (part(pts) && pts.length > 1) {
      const a = pts[0], q = pts.map(p => ({ ...p, gain: p.gain - a.gain, idx: p.idx - a.idx })), z = q.at(-1);
      $('#mchg').innerHTML = `Des ${ofDay(a.d)}, tu <b class="${dir(z.gain)}">${mnyS(z.gain)}</b><br>${esc(indexName())} <b class="${dir(z.idx)}">${mnyS(z.idx)}</b>${view.range === '1S' ? '<br><span style="font-size:14px">Els fons publiquen el preu més tard que l\'índex: en pocs dies la comparació pot enganyar.</span>' : ''}`;
      return drawIdx(q);
    }
    const l = pts.at(-1), inv = summary(m, today(), cc()).invested; if (l) $('#mchg').innerHTML = `En total, tu <b class="${dir(l.gain)}">${mnyS(l.gain)} · ${pct(l.gain / inv)}</b><br>${esc(indexName())} <b class="${dir(l.idx)}">${mnyS(l.idx)} · ${pct(l.idx / inv)}</b>`;
    return drawIdx(pts);
    function drawIdx(pts) { return lineChart(el, { pts, zero: true, axis: ax, label: `El teu guany comparat amb ${indexName()}`, lines: [{ key: 'gain', name: 'El teu guany', color: 'var(--s1)' }, { key: 'idx', name: indexName(), color: 'var(--f2)' }],
      tip: p => `<b>${mnyS(p.gain)}</b><br>${esc(indexName())} ${mnyS(p.idx)}<br>${date(p.d)}` }); }
  }
  const gain = mode === 'gain', pts = cut(h, view.range), ds = pts.map(p => [p.d]), done = {};
  for (const t of txs.map(t => inMoney(t, cc()))) if (!t.open && t.t !== 'transfer' && ds.length && t.d >= ds[0][0]) { const d = at(ds, t.d)[0]; (done[d] ??= { buy: 0, sell: 0 })[t.t] += t.n * t.px * (t.fx || 1); }
  // El període sencer coincideix amb el guany de dalt; els altres es comparen amb el que hi havia més el que s'hi ha posat.
  if (pts.length > 1) { const a = pts[0], b = pts.at(-1), whole = pts.length === h.length, all = summary(txs, today(), cc()), realized = Math.abs(all.realized) + all.divs > .005, put = pts.slice(1).reduce((s, p) => s + Math.max(0, p.flow), 0);
    const g = b.gain - (whole ? 0 : a.gain), base = whole && !realized ? b.cost : (whole ? Math.max(0, a.flow) : a.value) + put; $('#mchg').innerHTML = `<b class="${dir(g)}">${mnyS(g)} · ${pct(base ? g / base : null)}</b> des ${ofDay(a.d)}`; }
  // Una nota d'un dia sense valors es marca el dia anterior que en tingui.
  const said = {}; for (const n of notesFor()) if (ds.length && n.d >= ds[0][0]) (said[at(ds, n.d)[0]] ??= []).push(n); $('#nl').innerHTML = `<button class="btn" data-notes>${notesFor().length ? `Notes (${notesFor().length})` : 'Afegeix una nota'}</button>`;
  const deals = d => ['buy', 'sell'].filter(k => done[d]?.[k]).map(k => `${TYPE[k]} ${mny(done[d][k])}<br>`).join('');
  $('#dl').hidden = !Object.keys(done).length;
  const c = lineChart(el, { pts, marks: Object.keys(done), flags: Object.keys(said), dot: 3, zero: gain, axis: ax, label: gain ? 'Guany al llarg del temps' : 'Valor i cost al llarg del temps',
    lines: gain ? [{ key: 'gain', color: 'var(--s1)', area: true }] : [{ key: 'value', name: 'Valor', color: 'var(--s1)', area: true }, { key: 'cost', name: 'Cost', color: 'var(--ink2)', soft: true }],
    tip: p => `<b>${gain ? mnyS(p.gain) : mny(p.value)}</b><br>${gain && p.cost ? `${pct(p.gain / p.cost)} del cost<br>` : ''}${gain ? '' : `Cost ${mny(p.cost)}<br>`}${deals(p.d)}${(said[p.d] || []).map(n => `<span class="say">${esc(n.text)}</span>`).join('')}${date(p.d)}` });
  if (!gain && c?.off.length) $('#lgc').textContent = `Cost de compra: ${db.ui.hide ? '••' : mny(pts.at(-1).cost)}, fora de l'escala`;
}
function fundList(S, open, txs) {
  const sold = {}; for (const p of new Set(txs.map(t => t.p))) for (const s of replay(txs.filter(t => t.p === p)).sales) sold[s.f] = (sold[s.f] || 0) + s.cost;
  const closed = Object.keys(S.funds).filter(f => S.funds[f].n <= EPS);
  return `<ul class="list">${open.map(f => { const x = S.funds[f]; return `<li><button class="item" data-fund="${esc(f)}">
    <span class="n">${esc(fund(f).name)}</span><span class="r v">${mny(x.value)}</span>
    <span class="s">${x.dayPct == null ? 'Encara sense variació' : `Últim dia <span class="${dir(x.day)}">${mnyS(x.day)} · ${pct(x.dayPct)}</span>`}</span><span class="r s ${dir(x.gain)}">${mnyS(x.gain)}</span>
    <span class="s">${stamp(f, x.d).split(' · ')[0]}</span><span class="r s ${dir(x.gain)}">${pct(x.gain / x.cost)}</span></button></li>`; }).join('')}
    ${closed.map(f => `<li><button class="item" data-fund="${esc(f)}"><span class="n">${esc(fund(f).name)}</span><span class="r s ${dir(S.funds[f].realized)}">${mnyS(S.funds[f].realized)}</span><span class="s">${sold[f] ? 'Posició tancada' : 'Traspassat a un altre fons'}</span>${sold[f] ? `<span class="r s ${dir(S.funds[f].realized)}">${pct(S.funds[f].realized / sold[f])}</span>` : ''}</button></li>`).join('')}</ul>`;
}
const typeOf = t => t.spent ? 'Pagament' : TYPE[t.t];
function txRow(t, single) {
  if (view.pick && !single) return `<li><label class="check" style="margin:0;min-height:60px"><input type="checkbox" data-pk="${esc(t.id)}" ${view.pick.has(t.id) ? 'checked' : ''}><span class="item" style="padding:9px 0"><span class="n">${esc(fund(t.f).name)}</span><span class="r v">${mny(inMoney(t, cc()).fx * t.n * t.px || t.n * t.px)}</span><span class="s wide">${TYPE[t.t]} · ${date(t.d)}${(t.tags || []).map(x => ` #${esc(x)}`).join('')}</span></span></label></li>`;
  const f = fund(t.f), m = inMoney(t, cc()), paid = m.n * m.px * (m.fx || 1) + (m.paid ? (m.t === 'sell' ? -1 : 1) * (m.fee || 0) : 0), { gain: g, cost } = dealGain(t, today(), cc());
  return `<li><button class="item" data-tx="${esc(t.id)}"><span class="n">${single ? '' : esc(f.name) + (t.to ? ' → ' + esc(fund(t.to.f).name) : '')}${single ? typeOf(t) : ''}</span><span class="r v">${mny(paid)}</span>
    <span class="s">${single ? '' : typeOf(t) + ' · '}${t.open ? 'Posició inicial' + (guessed(t) ? '' : ' del ' + date(t.d)) : date(t.d)} · ${t.paid ? `${qty(t.n)} per ${num(t.paid.tot, 2)} ${esc(t.paid.ccy)}` : `${qty(t.n)} × ${num(t.px, 4, 2)} ${esc(f.ccy)}`}</span>
    <span class="r s ${dir(g)}">${cost ? `${mnyS(g)} · ${pct(g / cost)}` : ''}</span>${t.note || t.tags?.length ? `<span class="s wide">${esc(t.note)} ${(t.tags || []).map(x => `<b class="tag">#${esc(x)}</b>`).join(' ')}</span>` : ''}</button></li>`;
}
const plainNum = v => v ? String(+(+v).toFixed(4)).replace('.', ',') : '';
function found(txs) {
  const q = plain(view.q).split(/\s+/).filter(Boolean);
  return sortTx(txs).reverse().filter(t => (!view.year || t.d.startsWith(view.year)) && (!view.type || t.t === view.type) && q.every(w => plain([fund(t.f).name, t.to ? fund(t.to.f).name : '', TYPE[t.t], t.note || '', ...(t.tags || []).map(x => '#' + x), date(t.d, { month: 'long', year: 'numeric' })].join(' ')).includes(w)));
}
const txRows = l => l.length ? l.map(t => txRow(t)).join('') : '<li class="note">Cap moviment coincideix amb la cerca.</li>';
function txList(txs) {
  const ys = [...new Set(txs.map(t => t.d.slice(0, 4)))].sort().reverse(), opt = (v, t, c) => `<option value="${v}" ${v === c ? 'selected' : ''}>${t}</option>`;
  return `<div class="row"><h2>${txs.length === 1 ? '1 moviment' : `${txs.length} moviments`}</h2><span class="row"><button class="btn" data-pick>${view.pick ? 'Fet' : 'Selecciona'}</button>${view.pick ? '' : '<button class="btn" data-import>Importa</button>'}</span></div>
  <input type="search" id="q" value="${esc(view.q)}" placeholder="Busca fons, notes o #etiquetes" aria-label="Busca moviments" style="margin-top:12px">
  <div class="two"><select id="qy" aria-label="Any" style="margin-top:8px">${opt('', 'Tots els anys', view.year)}${ys.map(y => opt(y, y, view.year)).join('')}</select><select id="qt" aria-label="Tipus" style="margin-top:8px">${opt('', 'Tots els tipus', view.type)}${Object.entries(TYPE).map(([k, n]) => opt(k, n, view.type)).join('')}</select></div>
  <ul class="list" id="ql">${txRows(found(txs))}</ul>${view.pick ? pickBar() : ''}<p class="note">A les compres, el guany és el d'avui, també si després ho has traspassat a un altre fons. A les vendes, el que vas cobrar. Als traspassos, el que portaves guanyat aquell dia.</p>
  <div class="row sp"><h2>Comissions del compte</h2><button class="btn" data-cost="+">Afegeix</button></div><p class="note">La gestió i la custòdia que et cobren a part. Van a part: el guany, la TIR i el gràfic no les resten, igual que a MyInvestor.</p>
  <ul class="list">${db.costs.filter(c => db.ui.port === 'all' || c.p === db.ui.port).sort((x, y) => x.d < y.d ? 1 : -1).map(c => `<li><button class="item" data-cost="${esc(c.id)}"><span class="n">${esc(c.name)}</span><span class="r v">${sgn(-c.eur)}</span><span class="s">${date(c.d)}</span></button></li>`).join('')}</ul>`;
}
/* ---------- Compres en curs: demanades, però encara sense preu ni participacions ---------- */
const pendEur = o => o.amt * fxAt(fund(o.f).ccy, today()), pendSum = l => l.reduce((s, o) => s + pendEur(o), 0);
const inCcy = o => fund(o.f).ccy === 'EUR' ? eur(o.amt) : db.ui.hide ? eur(0) : `${num(o.amt, 2)} ${esc(fund(o.f).ccy)}`;
/** Treu les compres en curs que corresponen a aquests moviments acabats d'apuntar. */
function settle(txs) { const done = settled(db.pend, txs, pendEur, f => fund(f).ccy); if (done.size) db.pend = db.pend.filter(o => !done.has(o.id)); }
function pendCard() {
  const l = db.pend.filter(o => db.ui.port === 'all' || o.p === db.ui.port).sort((a, b) => a.d < b.d ? -1 : 1); if (!l.length) return '';
  return `<section class="card" id="pend"><div class="row"><h2>Compres en curs</h2><b>${eur(pendSum(l))}</b></div><ul class="list">${l.map(o => `<li><button class="item" data-pend="${esc(o.id)}"><span class="n">${esc(fund(o.f).name)}</span><span class="r v">${inCcy(o)}</span><span class="s">Demanada ${theDay(o.d)}</span></button></li>`).join('')}</ul>
    <p class="note">${l[0].d < addDays(today(), -10) ? 'Alguna ja fa més de 10 dies que està demanada: importa l\'extracte o, si no es va fer, esborra-la.' : 'Encara no compten al valor. Quan importis l\'extracte, les que ja s\'hagin fet marxaran soles d\'aquí.'}</p><div class="acts" style="margin-top:10px"><button class="btn" data-pend="+">Afegeix</button><button class="btn p" data-import>Importa l'extracte</button></div></section>`;
}
function pendForm(id) {
  if (!db.ports.length) return portForm(); if (!Object.keys(db.funds).length) return fundForm(null, () => pendForm('+'));
  const o = db.pend.find(x => x.id === id), when = d => `<label>Dia que ${o ? 'la' : 'les'} vas demanar<input type="date" name="d" value="${d}" max="${today()}" required></label>`, amount = (f, v = '') => `<label>${esc(fund(f).name)} (${fund(f).ccy === 'EUR' ? '€' : esc(fund(f).ccy)})<input class="sec" data-f="${esc(f)}" inputmode="decimal" autocomplete="off" value="${v}"></label>`;
  const err = '<p class="err" role="alert" hidden></p>';
  if (o) {
    show('Compra en curs', `<form id="of1">${amount(o.f, num(o.amt, 2))}${when(o.d)}${err}<div class="acts"><button type="button" class="btn d" id="od">Esborra</button><button class="btn p">Desa</button></div></form>`);
    $('#od').onclick = () => { const undo = erasing(() => { db.pend = db.pend.filter(x => x.id !== o.id); }); changed('Compra en curs esborrada', undo); };
  } else {
    show('Compres en curs', `<p class="note" style="margin-top:0">Posa l'import de cada fons que has demanat i deixa els altres en blanc.</p><form id="of1"><label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === realPort() ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>${when(today())}<div id="ofs"></div>${err}<div class="acts"><button class="btn p">Desa</button></div></form>`);
    const list = () => { const S = summary(db.txs.filter(t => t.p === $('#of1').elements.p.value), today()), a = opened(S), rest = Object.keys(db.funds).filter(f => !a.includes(f)); $('#ofs').innerHTML = a.map(f => amount(f)).join('') + (rest.length ? `<details ${a.length ? '' : 'open'}><summary>Altres fons</summary>${rest.map(f => amount(f)).join('')}</details>` : ''); };
    $('#of1').elements.p.onchange = list; list();
  }
  $('#of1').onsubmit = e => {
    e.preventDefault(); const F = e.target.elements, l = $$('[data-f]', e.target).filter(i => i.value.trim()).map(i => ({ f: i.dataset.f, amt: parseEur(i.value) }));
    if (!l.length || l.some(x => !(x.amt > 0))) return say(l.length ? 'Els imports han de ser més grans que zero.' : 'Posa almenys un import.');
    if (o) db.pend = db.pend.map(x => x.id === o.id ? { ...x, amt: l[0].amt, d: F.d.value } : x); else { db.pend = [...db.pend, ...l.map(x => ({ id: uid(), p: F.p.value, ...x, d: F.d.value }))]; db.ui.port = F.p.value; view.tab = 'fons'; go('inv'); }
    changed(o ? 'Desat' : l.length === 1 ? '1 compra en curs apuntada' : `${l.length} compres en curs apuntades`);
  };
}
function costForm(id) {
  const c = db.costs.find(x => x.id === id) || { p: realPort(), name: 'Comissió de gestió', d: today(), eur: null };
  show(c.id ? 'Edita la comissió' : 'Comissió del compte', `<form id="cf"><label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === c.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><label>Concepte<input name="name" value="${esc(c.name)}" required></label>
    <div class="two"><label>Import, amb IVA (€)<input class="sec" name="eur" inputmode="decimal" autocomplete="off" value="${c.eur == null ? '' : num(c.eur, 2)}" required></label><label>Data<input type="date" name="d" value="${c.d}" max="${today()}" required></label></div><p class="err" role="alert" hidden></p><div class="acts">${c.id ? '<button type="button" class="btn d" id="cd">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#cf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.eur.value); if (!(v > 0)) return say('L\'import ha de ser més gran que zero.');
    const o = { id: c.id || uid(), p: F.p.value, name: F.name.value.trim(), d: F.d.value, eur: v }; db.costs = c.id ? db.costs.map(x => x.id === o.id ? o : x) : [...db.costs, o]; changed('Desat'); };
  if (c.id) $('#cd').onclick = () => { const undo = erasing(() => { db.costs = db.costs.filter(x => x.id !== c.id); }); changed('Comissió esborrada', undo); };
}
const share = v => pct(v).replace('+', '');
function split(rows, total) {
  return `<div class="stack">${rows.map(r => `<div style="flex:${r.v};background:${r.c}" title="${esc(r.n)}: ${share(r.v / total)}"></div>`).join('')}</div>
  <ul class="list">${rows.map(r => `<li class="item" style="padding:7px 0"><span><span class="sw" style="background:${r.c}"></span>${esc(r.n)}</span><span class="r">${mny(r.v)} · ${share(r.v / total)}</span></li>`).join('')}</ul>`;
}
function analysis(S, open, txs) {
  if (!open.length) return taxes();
  const max = Math.max(...open.map(f => Math.abs(S.funds[f].gain)), 1), neg = open.some(f => S.funds[f].gain < 0);
  const first = sortTx(txs)[0].d, hasOpen = txs.some(guessed), M = summary(atMarket(txs), today(), cc()), end = [today(), S.value], r = hasOpen ? null : xirr([...M.flows, end]);
  const long = addDays(first, 365) <= today();
  const idx = versus(M.flows, indexIn(), [today()])?.get(today()), ri = idx == null ? null : xirr([...M.flows, [today(), M.invested + idx]]);
  const reg = {}; for (const f of open) { const k = fund(f).region || guessRegion(fund(f).name); reg[k] = (reg[k] || 0) + S.funds[f].value; }
  const rows = view.by === 'reg' ? REGIONS.filter(k => reg[k]).map(k => ({ n: k, v: reg[k], c: col(REGIONS.indexOf(k)) })).sort((a, b) => b.v - a.v) : open.map(f => ({ n: fund(f).name, v: S.funds[f].value, c: colorOf(f) }));
  return `<div class="row"><h2>Repartiment</h2>${seg([['fund', 'Fons'], ['reg', 'Regió']], view.by || 'fund', 'by', 'Repartiment per')}</div>${split(rows, S.value)}
  ${targets(S)}
  <h2 class="sp">Guany per fons</h2>${open.map(f => { const g = S.funds[f].gain, w = Math.abs(g) / max * (neg ? 50 : 100), l = neg ? (g < 0 ? 50 - w : 50) : 0;
    return `<div class="bar"><span>${esc(fund(f).name)}</span><span class="${dir(g)}">${mnyS(g)} · ${pct(g / S.funds[f].cost)}</span><div class="t"><div style="left:${l}%;width:${w}%;background:${g < 0 ? 'var(--f8)' : 'var(--s1)'};border-radius:${g < 0 ? '4px 0 0 4px' : '0 4px 4px 0'}"></div></div></div>`; }).join('')}
  <h2 class="sp">Rendibilitat anual (${term('tir')})</h2>
  ${r == null || !long ? `<p class="note">${hasOpen ? 'Es podrà calcular quan hi hagi les compres amb la data real en lloc de la posició inicial.' : 'Es calcula a partir d\'un any d\'historial.'}</p>`
    : `<p class="mid ${dir(r)}">${pct(r)}</p><p class="note">Interès anual equivalent, tenint en compte quan vas posar cada import.${ri == null ? '' : ` Amb els mateixos diners a ${esc(indexName())} hauria estat ${pct(ri)}.`}${esc(sinceNote(txs))}</p>`}
  ${taxes()}`;
}
function targets(S) {
  const p = db.ports.find(x => x.id === db.ui.port); if (!p) return '<h2 class="sp">Pesos objectiu</h2><p class="note">Tria una cartera concreta per veure\'n el rebalanceig.</p>';
  if (!p.targets) return `<h2 class="sp">Pesos objectiu</h2><p class="note">Digues quin pes vols per a cada fons i t'avisaré quan se'n desviï.</p><div class="acts" style="margin-top:10px"><button class="btn" data-targets>Defineix els pesos</button></div>`;
  const vals = Object.fromEntries(Object.entries(S.funds).filter(([, x]) => x.n > EPS).map(([f, x]) => [f, x.value])), extra = view.extra || 0, rows = rebalance(vals, p.targets, extra);
  const off = rows.filter(r => Math.abs(r.now - r.target) >= .05), worst = off.sort((a, b) => Math.abs(b.now - b.target) - Math.abs(a.now - a.target))[0];
  return `<div class="row sp"><h2>Pesos objectiu</h2><button class="btn" data-targets>Edita</button></div>
   ${worst ? `<div class="warn" style="margin:10px 0 0">${esc(fund(worst.f).name)} s'ha desviat ${num(Math.abs(worst.now - worst.target) * 100, 1)} punts del seu pes.</div>` : '<p class="note">Cap fons s\'ha desviat 5 punts o més.</p>'}
   <label>Si ara hi aportes (${cc() === 'EUR' ? '€' : cc()})<input id="extra" inputmode="decimal" autocomplete="off" value="${extra || ''}" placeholder="0"></label>
   <ul class="list">${rebalance(vals, p.targets, extra).map(r => `<li class="item" style="padding:9px 0"><span class="n">${esc(fund(r.f).name)}</span><span class="r v">${Math.abs(r.diff) < 1 ? 'Bé' : `${r.diff > 0 ? (extra ? 'Compra' : 'Falten') : 'Sobren'} ${mny(Math.abs(r.diff))}`}</span><span class="s">Ara ${share(r.now)} · objectiu ${share(r.target)}</span></li>`).join('')}</ul>`;
}
function taxes() {
  // Hisenda aplica el FIFO per fons, encara que sigui en carteres diferents. Els plans de pensions no tributen com a guany.
  const pens = new Set(db.ports.filter(p => p.pension).map(p => p.id)), sales = replay(db.txs.filter(t => !pens.has(t.p))).sales, years = {};
  for (const s of sales) (years[s.d.slice(0, 4)] ??= []).push(s);
  return `<h2 class="sp">Plusvàlues per a la renda</h2>${sales.length ? Object.keys(years).sort().reverse().map(y => { const g = years[y].reduce((a, s) => a + s.gain, 0);
    return `<div class="row" style="margin-top:12px"><b>${y}</b><b class="${dir(g)}">${sgn(g)}</b></div><ul class="list">${years[y].map(s => `<li class="item" style="padding:8px 0"><span>${esc(fund(s.f).name)}</span><span class="r ${dir(s.gain)}">${sgn(s.gain)}${s.cost ? ` · ${pct(s.gain / s.cost)}` : ''}</span><span class="s">${date(s.d)} · transmissió ${eur(s.got)} · adquisició ${eur(s.cost)}</span></li>`).join('')}</ul>`; }).join('')
    + '<p class="note">De totes les carteres, amb el mètode FIFO. Els traspassos entre fons no hi compten. És una ajuda: contrasta-ho amb les dades fiscals.</p>' : '<p class="note">Encara no has fet cap retirada. Els traspassos entre fons no tributen.</p>'}`;
}

/* ---------- Lliscar de costat per canviar de cartera ---------- */
let swipe = null;
main.addEventListener('touchstart', e => {
  const t = e.touches[0], x = t.clientX;
  // Els gràfics i els camps tenen el seu propi gest, i les vores són el botó enrere d'Android.
  swipe = e.touches.length > 1 || matchMedia('(min-width:1000px)').matches || x < 24 || x > innerWidth - 24 || e.target.closest('.chart,input,select,textarea,.scroll') ? null : { x, y: t.clientY, at: Date.now() };
}, { passive: true });
main.addEventListener('touchend', e => {
  if (!swipe) return; const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, quick = Date.now() - swipe.at < 700; swipe = null;
  if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const l = $$('#ports:not([hidden]) .chip'), next = l[l.findIndex(b => b.getAttribute('aria-pressed') === 'true') + (dx < 0 ? 1 : -1)]; if (!next) return;
  next.click(); $('#ports [aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest' });
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) main.animate([{ transform: `translateX(${dx < 0 ? 40 : -40}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
}, { passive: true });

/* ---------- Finestres ---------- */
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-close]')) close(); });
on.render = render; hooks.other = () => { if (!sheet.open) render(); };

// Des de Seguiment es mostra el que se'n tingui a totes les carteres.
const scope = () => mine();
function fundSheet(id) {
  const f = fund(id), txs = scope().filter(t => t.f === id || t.to?.f === id), x = summary(scope(), today(), cc()).funds[id] || { n: 0, cost: 0, value: 0, gain: 0, realized: 0 };
  let r = '1A'; reset();
  show(f.name, `${txs.length ? '' : `<div style="font-size:28px;font-weight:650">${prices(id).length ? `${num(prices(id).at(-1)[1], 4, 2)} ${esc(f.ccy)}` : '–'}</div>`}<div class="stats" style="margin:0 0 6px" ${txs.length ? '' : 'hidden'}>
    <div><div class="k">Valor</div><div class="v">${mny(x.value)}</div></div><div><div class="k">Guany</div><div class="v ${dir(x.gain)}">${mnyS(x.gain)} · ${pct(x.cost ? x.gain / x.cost : null)}</div></div>
    <div><div class="k">Participacions</div><div class="v">${qty(x.n)}</div></div><div><div class="k">Preu mitjà</div><div class="v">${x.n > EPS ? mny(x.cost / x.n) : '–'}</div></div></div>
    <p class="note">${stamp(id, prices(id).at(-1)?.[0])}</p>
    <p class="note" id="fchg" aria-live="polite" style="font-size:16px"></p><div class="chart" id="fchart"></div><div id="frange" style="margin:10px 0 14px"></div>
    ${txs.length ? `<h2>Moviments</h2><ul class="list">${sortTx(txs).reverse().map(t => txRow(t, true)).join('')}</ul>` : ''}
    <details ${f.above || f.below ? 'open' : ''}><summary>Alerta de preu</summary><form id="al"><div class="two"><label>Si puja fins a (${esc(f.ccy)})<input name="a" inputmode="decimal" autocomplete="off" value="${plainNum(f.above)}"></label><label>Si baixa fins a (${esc(f.ccy)})<input name="b" inputmode="decimal" autocomplete="off" value="${plainNum(f.below)}"></label></div>
      <p class="note">És el preu d'una participació. Per a un percentatge de caiguda, ves a Configuració → Avisos. Es comprova amb cada avís i en obrir l'app. Per rebre-la al mòbil has de tenir els avisos activats a Configuració.</p><div class="acts"><button class="btn">Desa l'alerta</button></div></form></details>
    <div class="acts"><button class="btn" id="wt">${f.watch ? 'Deixa de seguir' : 'Segueix'}</button><button class="btn p" data-addfor="${esc(id)}">Afegeix moviment</button><button class="btn" data-editfund="${esc(id)}">Edita el fons</button></div>`);
  const draw = () => {
    $('#frange').innerHTML = seg(Object.keys(RANGES).map(k => [k, k]), r, 'fr', 'Període');
    const C = cc() === 'EUR' ? '' : cc(), pts = cut(prices(id).map(([d, v]) => ({ d, v: C ? v * fxAt(f.ccy, d) / fxAt(C, d) : v })), r);
    const chg = pts.length > 1 ? pts.at(-1).v / pts[0].v - 1 : null, line = colorOf(id) === 'var(--other)' ? 'var(--s1)' : colorOf(id);
    $('#fchg').innerHTML = chg == null ? '' : `<b class="${dir(chg)}">${pct(chg)}</b> des ${ofDay(pts[0].d)}`;
    const rates = x.n > EPS ? C ? x.cost / x.n : x.cost / x.n / fxAt(f.ccy, today()) : 0;
    const ds = pts.map(p => p.d), marks = txs.filter(t => t.d >= (ds[0] || '9')).map(t => at(ds.map(d => [d]), t.d)?.[0]).filter(Boolean);
    lineChart($('#fchart'), { pts, lines: [{ key: 'v', color: line, area: true }], marks, ref: rates && !db.ui.hide ? { v: rates, label: `Preu mitjà ${num(rates, 3)}` } : null,
      axis: axisNum, label: `Valor liquidatiu de ${f.name}`, tip: p => `<b>${num(p.v, 4)} ${esc(C || f.ccy)}</b><br>${pct(p.v / pts[0].v - 1)}<br>${date(p.d)}` });
    $$('[data-fr]').forEach(b => b.onclick = () => { r = b.dataset.fr; draw(); });
  };
  $('#al').onsubmit = e => { e.preventDefault(); for (const [k, n] of [['above', 'a'], ['below', 'b']]) { const v = parsePrice(e.target.elements[n].value, prices(id).at(-1)?.[1]); if (v > 0) f[k] = v; else delete f[k]; } save(); toast(f.above || f.below ? 'Alerta desada' : 'Sense alerta'); };
  $('#wt').onclick = () => { f.watch = !f.watch; if (!f.watch && !inUse(id)) { delete db.funds[id]; delete cache[id]; } changed(f.watch ? 'Afegit a seguiment' : 'Ja no el segueixes'); update(true); };
  draw();
}
/** El botó + serveix per a tot: el primer és el que es fa més sovint. */
function addSheet() {
  const o = (at, n, s) => `<li><button class="item" ${at}><span class="n">${n}</span><span class="s wide">${s}</span></button></li>`;
  show('Què vols afegir?', `<ul class="list">${db.ports.length ? o('data-addtx', 'Un moviment', 'Compra, venda o traspàs') + o('data-repeat', 'Les compres de cada mes', 'Les mateixes de l\'última vegada, amb un toc') + o('data-import', 'L\'extracte de MyInvestor', 'Apunta totes les compres noves de cop') + o('data-import', 'Un fitxer de Trading 212 o Revolut', 'Compres i vendes, en CSV') + o('data-pend="+"', 'Compres en curs', 'Les que has demanat i encara no s\'han fet') + o('data-rules', 'Una aportació periòdica', 'Una compra que es repeteix cada mes') : ''}
    ${db.txs.length ? o('data-div="+"', 'Un dividend', 'El que et paga una acció o un ETF') + o('data-note="+"', 'Una nota al gràfic', 'Per què vas comprar o canviar un dia') : ''}${db.ports.some(p => !p.pension) ? o('data-gold', 'Or físic', 'Lingots o monedes, amb el preu del dia') : ''}${o('data-watchnew', 'Un fons o cripto per seguir', 'Per veure\'n l\'evolució sense tenir-lo')}${db.accounts.some(a => a.kind !== HOUSE) ? o('data-cash', 'Un ingrés o una retirada', 'En un compte d\'estalvi que ja tens') : ''}${o('data-account="+"', 'Un compte d\'estalvi nou', 'Amb interès fix o sense')}${o('data-account="+home"', 'La casa', 'Amb el valor al dia segons l\'índex')}${o('data-loan="+"', 'Un préstec', 'El que queda baixa sol cada mes')}${o('data-bill="+"', 'Una despesa de la casa', 'IBI, comunitat, assegurança…')}${o('data-newport', 'Una cartera nova', 'Per separar inversions')}</ul>`);
}
function watchNew() { fundForm(null, id => { db.funds[id].watch = true; db.ui.port = 'watch'; go('inv'); changed('Afegit a seguiment'); }, 'Segueix un fons o cripto'); }

/** Les compres d'aquesta cartera porten el valor del dia hàbil anterior? */
const prevDay = id => db.ports.find(p => p.id === id)?.prev !== false;
const realPort = () => db.ports.some(p => p.id === db.ui.port) ? db.ui.port : db.ports[0]?.id;
const PAY = [['EUR', 'Euros (EUR)'], ['USD', 'Dòlars (USD)'], ['GBP', 'Lliures (GBP)'], ['CHF', 'Francs suïssos (CHF)']];
function txSheet(tx, preFund, like) {
  if (!db.ports.length) return portForm();
  const isNew = !tx, t = tx || like || { t: 'buy', d: today(), f: preFund, p: realPort() };
  const funds = Object.entries(db.funds), opts = sel => funds.map(([id, f]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  if (!funds.length) return fundForm(null, id => txSheet(null, id));
  const v = n => n == null ? '' : String(+(+n).toFixed(8)).replace('.', ',');
  show(like ? 'Còpia del moviment' : isNew ? 'Nou moviment' : 'Edita el moviment', `<form id="tf">
    ${seg(Object.entries(TYPE), t.t, 'tt', 'Tipus')}
    <label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === t.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label><span id="lf">Fons</span><select name="f">${opts(t.f)}<option value="+">Afegeix un fons nou…</option></select></label>
    <label>Data<input type="date" name="d" value="${t.d}" max="${today()}" required></label>
    <label id="pl">Moneda en què vas pagar<select name="pay">${PAY.map(c => `<option value="${c[0]}" ${c[0] === (t.paid?.ccy || (!tx && !like && db.ports.find(p => p.id === t.p)?.ccy) || 'EUR') ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></label>
    <label class="check" id="sp"><input type="checkbox" name="spent" ${t.spent ? 'checked' : ''}>Els vaig fer servir per pagar una compra</label>
    <div class="two" id="pd"><label><span id="lg"></span><input class="sec" name="gross" inputmode="decimal" autocomplete="off" value="${v(t.paid?.tot)}"></label>
    <label><span id="le"></span><input class="sec" name="eur" inputmode="decimal" autocomplete="off" value="${t.paid && t.n ? v((t.n * t.px + (t.t === 'sell' ? -1 : 1) * (t.fee || 0)).toFixed(2)) : ''}"></label></div>
    <div class="two"><label><span id="ln"></span><input class="sec" name="n" inputmode="decimal" autocomplete="off" value="${v(t.n)}" required></label>
    <label class="ne"><span id="lp"></span><input name="px" inputmode="decimal" autocomplete="off" value="${v(t.px)}" required></label>
    <label class="ne">Import total (<span class="cc"></span>)<input class="sec" name="tot" inputmode="decimal" autocomplete="off" value="${t.n ? v((t.n * t.px).toFixed(2)) : v(like?.tot)}"></label>
    <label class="nt">Comissió (<span id="lc"></span>)<input name="fee" inputmode="decimal" autocomplete="off" value="${v(t.paid?.fee || t.fee || null)}" placeholder="0"></label></div>
    <label id="fxl">Canvi: 1 <span class="cc"></span> en euros<input name="fx" inputmode="decimal" autocomplete="off" value="${v(t.fx)}"></label>
    <p class="note" id="ineur" aria-live="polite" hidden></p>
    <div id="to"><label>Cap al fons<select name="tf">${opts(t.to?.f)}</select></label><div class="two"><label>Participacions rebudes<input class="sec" name="tn" inputmode="decimal" autocomplete="off" value="${v(t.to?.n)}"></label><label>Preu del fons nou<input name="tpx" inputmode="decimal" autocomplete="off" value="${v(t.to?.px)}"></label></div></div>
    <p class="note" id="hint"></p>
    <label>Nota<input name="note" maxlength="300" value="${esc(t.note)}" placeholder="Per què ho has fet?"></label><label>Etiquetes, separades per comes<input name="tags" maxlength="120" autocapitalize="none" value="${esc((t.tags || []).join(', '))}"></label>
    <p class="err" role="alert" hidden></p>
    <div class="acts">${isNew ? '' : '<button type="button" class="btn d" id="del">Esborra</button><button type="button" class="btn" id="cp">Copia</button>'}<button class="btn p">Desa</button></div></form>`);
  const F = $('#tf').elements; let type = t.t, touchedPx = !isNew, touchedFx = !isNew, by = like ? 'tot' : 'n';
  // Una cripto es pot pagar en una altra moneda: s'escriu què es va pagar i què va costar en euros, i d'aquí surten el preu i el canvi. Es desa en euros.
  const other = () => type !== 'transfer' && isCrypto(fund(F.f.value)) && fund(F.f.value).ccy === 'EUR' && F.pay.value !== 'EUR', rate = () => hasFx(F.pay.value) ? fxAt(F.pay.value, F.d.value) : 0;
  const last = () => prices(F.f.value).at(-1)?.[1], mine = { gross: !isNew || !!like?.paid, eur: !isNew, n: !isNew }; let day = null;
  const deal = () => paidDeal({ sell: type === 'sell', n: parseNum(F.n.value), gross: parseEur(F.gross.value), eur: parseEur(F.eur.value), fee: F.fee.value ? parseEur(F.fee.value) : 0 });
  const derive = () => {
    const r = rate(), x = k => parseEur(F[k].value);
    if (!mine.eur) F.eur.value = x('gross') > 0 && r ? v((x('gross') * r).toFixed(2)) : ''; else if (!mine.gross) F.gross.value = x('eur') > 0 && r ? v((x('eur') / r).toFixed(2)) : '';
    const net = x('eur') - (F.fee.value ? x('fee') : 0) * x('eur') / x('gross') * (type === 'sell' ? -1 : 1); if (!mine.n) F.n.value = day && net > 0 ? v((net / day).toFixed(8)) : '';
    const o = deal(), c = F.pay.value; $('#ineur').textContent = o ? `Surt a ${num(o.paid, 2)} ${c} per ${fund(F.f.value).symbol.split('-')[0]}, amb un canvi d'1 ${c} = ${num(o.fx, 4)} €.${mine.eur ? '' : ' Els euros són una estimació amb el canvi d\'aquell dia: posa-hi els teus si els saps.'}${mine.n ? '' : ` La quantitat també és estimada: posa-hi la que vas ${type === 'sell' ? 'vendre' : 'rebre'}.`}` : '';
  };
  const sync = () => {
    $$('[data-tt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tt === type));
    const f = fund(F.f.value); $$('.cc').forEach(e => e.textContent = f.ccy); $('#fxl').hidden = f.ccy === 'EUR'; $('#lc').textContent = other() ? F.pay.value + ', ja inclosa' : '€';
    const coin = isCrypto(f) && f.symbol.split('-')[0]; $('#pl').hidden = type === 'transfer' || !coin || f.ccy !== 'EUR'; $('#ln').textContent = coin ? `Quantitat (${coin})` : 'Participacions'; $('#lp').textContent = coin ? `Preu d'1 ${coin} (${f.ccy})` : 'Preu per participació';
    const O = other(), sell = type === 'sell'; $('#pd').hidden = $('#ineur').hidden = !O; $$('.ne').forEach(e => e.hidden = O); F.px.required = !O;
    $('#sp').hidden = !(sell && coin); const spent = sell && coin && F.spent.checked;
    $('#lg').textContent = `${spent ? 'Valia' : sell ? 'Has rebut' : 'Has pagat'} en total (${F.pay.value})`; $('#le').textContent = sell && !spent ? 'Que són, en euros' : 'Que eren, en euros'; $('#pl').firstChild.textContent = spent ? 'Moneda del preu que vas pagar' : sell ? 'Moneda en què vas cobrar' : 'Moneda en què vas pagar';
    $('#to').hidden = type !== 'transfer'; $('.nt').hidden = type === 'transfer'; $('#lf').textContent = type === 'transfer' ? 'Des del fons' : 'Fons';
    // Proposa el valor liquidatiu d'aquell dia si el tenim.
    const near = (id, d) => { const p = at(cache[id]?.p || [], d); return p && Date.parse(d) - Date.parse(p[0]) < 6 * 864e5 ? p : null; };
    const prev = type === 'buy' && prevDay(F.p.value) && !isCrypto(f), q = prev ? navBefore(cache[F.f.value]?.p || [], F.d.value) : near(F.f.value, F.d.value);
    if (!touchedPx) { F.px.value = q ? v(q[1]) : ''; if (!O) total('px'); }
    if (!touchedFx && f.ccy !== 'EUR') F.fx.value = hasFx(f.ccy) ? v(fxAt(f.ccy, F.d.value)) : '';
    $('#hint').textContent = q ? `Valor liquidatiu ${ofDay(q[0])}: ${num(q[1], 4)} ${f.ccy}${prev ? '. És el del dia hàbil anterior, el que aplica MyInvestor.' : ''}` : prev && cache[F.f.value]?.p?.length && F.d.value ? 'El valor del dia hàbil anterior encara no s\'ha publicat. Escriu-lo tu o torna-hi demà.' : '';
    day = q?.[1]; if (O) derive(); if (type === 'transfer' && isNew && !F.tpx.dataset.t) { const z = near(F.tf.value, F.d.value); F.tpx.value = z ? v(z[1]) : ''; }
  };
  const total = who => { const n = parseNum(F.n.value), px = parsePrice(F.px.value, last()), s = parseEur(F.tot.value);
    if (who !== 'px') by = who; if (by === 'tot') { if (px > 0 && s > 0) F.n.value = v((s / px).toFixed(isCrypto(fund(F.f.value)) ? 8 : 4)); } else if (n > 0 && px > 0) F.tot.value = v((n * px).toFixed(2)); };
  const needFx = () => { if (other() && F.d.value) loadFx(F.pay.value, addDays(F.d.value, -10)).then(() => { if ($('#tf')?.elements === F) sync(); }); };
  $$('[data-tt]').forEach(b => b.onclick = () => { type = b.dataset.tt; sync(); });
  F.n.oninput = () => { mine.n = !!F.n.value; if (other()) derive(); else total('n'); }; F.px.oninput = () => { touchedPx = true; total('px'); }; F.tot.oninput = () => total('tot'); F.fx.oninput = () => touchedFx = true;
  for (const k of ['gross', 'eur']) F[k].oninput = () => { mine[k] = !!F[k].value; derive(); };
  F.spent.onchange = sync; F.fee.oninput = () => { if (other()) derive(); };
  let was = other(); F.pay.onchange = () => {
    const before = was; was = other();
    if (!was) { const o = deal(); if (o) { F.px.value = v(o.px); F.fee.value = v(o.fee || null); touchedPx = true; by = 'n'; } sync(); if (o) total('n'); return; }
    if (before) { if (mine.eur) mine.gross = false; F.fee.value = ''; sync(); needFx(); return; }
    // El que ja hi havia en euros es manté, i es calcula què era en l'altra moneda.
    const n = parseNum(F.n.value), px = parsePrice(F.px.value, last()), fee = F.fee.value ? parseEur(F.fee.value) : 0;
    if (n > 0 && px > 0) { F.eur.value = v((n * px + (type === 'sell' ? -1 : 1) * fee).toFixed(2)); mine.eur = mine.n = true; mine.gross = false; }
    sync(); loadFx(F.pay.value, addDays(F.d.value, -10)).then(() => { if ($('#tf')?.elements !== F || !other()) return; if (fee > 0 && rate()) F.fee.value = v((fee / rate()).toFixed(2)); sync(); });
  };
  F.tpx.oninput = () => F.tpx.dataset.t = 1;
  let ccy = fund(t.f || F.f.value).ccy;
  F.f.onchange = () => { if (F.f.value === '+') return fundForm(null, id => txSheet(null, id)); const c = fund(F.f.value).ccy; if (c !== ccy) { ccy = c; touchedFx = false; } was = other(); sync(); needFx(); }; F.d.onchange = () => { sync(); needFx(); }; F.p.onchange = sync; F.tf.onchange = sync;
  $('#tf').onsubmit = e => {
    e.preventDefault(); const err = m => { const x = $('.err', sheet); x.hidden = false; x.textContent = m; };
    const O = other(), P = O && deal(); if (O && !P) return err('Falten dades: el total, els euros i la quantitat han de ser més grans que zero, i la comissió, més petita que el total.');
    const n = parseNum(F.n.value), px = O ? P.px : parsePrice(F.px.value, last()), fee = O ? P.fee : F.fee.value ? parseEur(F.fee.value) : 0, fx = fund(F.f.value).ccy === 'EUR' ? 1 : parseNum(F.fx.value);
    if (!(n > 0) || !(px > 0)) return err('Les participacions i el preu han de ser més grans que zero.');
    if (!(fee >= 0)) return err('La comissió no és un número vàlid.');
    if (!(fx > 0)) return err('Falta el canvi a euros.');
    const o = { id: t.id || uid(), p: F.p.value, f: F.f.value, d: F.d.value, t: type, n, px };
    if (O) o.paid = { ccy: F.pay.value, tot: parseEur(F.gross.value), ...(F.fee.value && { fee: parseEur(F.fee.value) }) }; if (fx !== 1) o.fx = fx; if (fee && type !== 'transfer') o.fee = fee; if (t.open && F.d.value === t.d) o.open = t.open;
    const note = F.note.value.trim(), tags = [...new Set(F.tags.value.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean))]; if (note) o.note = note; if (tags.length) o.tags = tags;
    if (type === 'sell' && isCrypto(fund(o.f)) && F.spent.checked) o.spent = true; if (t.auto) o.auto = true; if (t.basis && !isNew && t.n === n && t.f === o.f) o.basis = t.basis;
    if (type === 'transfer') { const tn = parseNum(F.tn.value), tpx = parsePrice(F.tpx.value, prices(F.tf.value).at(-1)?.[1]);
      if (F.tf.value === o.f) return err('Tria un fons de destinació diferent.'); if (!(tn > 0)) return err('Falten les participacions rebudes.');
      o.to = { f: F.tf.value, n: tn, px: tpx > 0 ? tpx : 0 }; }
    const next = isNew ? [...db.txs, o] : db.txs.map(x => x.id === o.id ? o : x);
    if (replay(next.filter(x => x.p === o.p)).short.length > replay(db.txs.filter(x => x.p === o.p)).short.length) return err('En aquella data no tenies tantes participacions d\'aquest fons.');
    db.txs = next; if (isNew) settle([o]); changed('Desat'); update();
  };
  // La còpia porta la data d'avui i el mateix import: el preu i les participacions són els del dia.
  if (!isNew) $('#cp').onclick = () => txSheet(null, null, { t: t.t, p: t.p, f: t.f, d: today(), tot: +(t.n * t.px).toFixed(2), ...(t.paid && { paid: t.paid }), ...(t.fee && !t.paid && { fee: t.fee }), ...(t.to && { to: { f: t.to.f } }), ...(t.note && { note: t.note }), ...(t.tags && { tags: t.tags }) });
  if (!isNew) $('#del').onclick = e => { if (e.target.dataset.ok) { const undo = erasing(() => { db.txs = db.txs.filter(x => x.id !== t.id); }); changed('Moviment esborrat', undo); } else { e.target.dataset.ok = 1; e.target.textContent = 'Segur? Esborra'; } };
  view.sync = () => { if ($('#tf')?.elements === F) sync(); }; // els preus poden arribar amb el formulari obert
  sync(); needFx();
}

function fundForm(id, done, title) {
  const f = id ? fund(id) : { name: '', isin: '', symbol: '', ccy: 'EUR' };
  show(id ? 'Edita el fons' : title || 'Fons nou', `${id ? '' : `<form id="sf"><label>Busca un fons, ETF, acció o criptomoneda<input name="q" autocomplete="off" required minlength="3"></label><div class="acts" style="margin-top:10px"><button class="btn p">Busca</button></div></form><ul class="list" id="res" aria-live="polite"></ul><h2 style="margin-top:22px">O escriu-lo tu</h2>`}
    <form id="ff"><label>Nom<input name="name" value="${esc(f.name)}" required></label>
    <div class="two"><label>ISIN<input name="isin" value="${esc(f.isin)}" autocapitalize="characters"></label><label>Codi Morningstar (0P…)<input name="symbol" value="${esc(f.symbol)}" autocapitalize="characters"></label></div>
    <label>Regió<select name="region">${REGIONS.map(r => `<option ${r === (f.region || guessRegion(f.name)) ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <label>Divisa<input name="ccy" value="${esc(f.ccy)}" pattern="[A-Za-z]{3}" required></label>
    ${id ? `<label>Comissió anual (%)<input name="ter" inputmode="decimal" autocomplete="off" value="${f.ter == null ? '' : num(f.ter, 3)}" placeholder="${cache['info:' + id]?.ter == null ? 'La trobaràs a la fitxa del fons' : num(cache['info:' + id].ter, 3)}"></label>` : ''}
    ${id ? `<div class="two"><label>Valor posat a mà<input name="mv" inputmode="decimal"></label><label>Data del valor<input type="date" name="md" value="${today()}" max="${today()}"></label></div><p class="note">Fes-ho servir si el valor d'aquest fons no s'actualitza sol.</p>` : ''}
    <p class="err" role="alert" hidden></p><div class="acts">${id && !inUse(id) ? '<button type="button" class="btn d" id="df">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  const add = o => { const same = Object.entries(db.funds).find(([, g]) => (o.isin && g.isin === o.isin) || (o.symbol && g.symbol === o.symbol)); if (same) return same[0]; const k = uid(); db.funds[k] = o; save(); return k; };
  if (!id) $('#sf').onsubmit = async e => {
    e.preventDefault(); const ul = $('#res'); ul.innerHTML = '<li class="note">Buscant…</li>';
    try {
      const { results } = await search(e.target.elements.q.value.trim());
      ul.innerHTML = results.map((r, i) => `<li><button class="item" data-i="${i}"><span class="n">${esc(r.name)}</span><span class="r s">${esc(r.currency || '')}</span><span class="s">${esc(r.isin || r.symbol)}</span></button></li>`).join('') || '<li class="note">No s\'ha trobat cap fons. Prova amb l\'ISIN o escriu-lo a sota.</li>';
      $$('[data-i]', ul).forEach(b => b.onclick = () => { const r = results[b.dataset.i]; const k = add({ name: r.name, isin: r.isin || '', symbol: r.symbol || '', ccy: r.currency || 'EUR', ...(isCrypto(r) && { region: 'Cripto' }) }); done(k); update(true); });
    } catch { ul.innerHTML = '<li class="note">La cerca no respon ara mateix. Pots escriure el fons a sota.</li>'; }
  };
  $('#ff').onsubmit = e => {
    e.preventDefault(); const E = e.target.elements, o = { ...f, name: E.name.value.trim(), isin: E.isin.value.trim().toUpperCase(), symbol: E.symbol.value.trim().toUpperCase(), ccy: E.ccy.value.trim().toUpperCase(), region: E.region.value };
    if (!id && o.region === 'Altres') o.region = guessRegion(o.name);
    if (!id) { done(add(o)); update(true); return; }
    const ter = parseNum(E.ter.value); if (ter >= 0 && ter < 20) o.ter = ter; else delete o.ter;
    if (o.symbol !== f.symbol || o.isin !== f.isin) delete cache[id];
    if (E.mv.value) { const x = parsePrice(E.mv.value, prices(id).at(-1)?.[1]); if (!(x > 0)) { const r = $('.err', sheet); r.hidden = false; r.textContent = 'El valor ha de ser més gran que zero.'; return; }
      o.manual = [...(f.manual || []).filter(m => m[0] !== E.md.value), [E.md.value, x]].sort(); }
    db.funds[id] = o; changed('Desat'); update(true);
  };
  if ($('#df')) $('#df').onclick = () => { const undo = erasing(() => { delete db.funds[id]; }); changed('Fons esborrat', undo); };
}

function portForm(id) {
  const p = db.ports.find(x => x.id === id), n = db.txs.filter(t => t.p === id).length;
  show(p ? 'Edita la cartera' : 'Cartera nova', `<form id="pf"><label>Nom<input name="n" value="${esc(p?.name)}" placeholder="Per exemple, Pla de pensions" required></label>
    <label>Moneda en què la vols veure<select name="ccy">${PAY.map(c => `<option value="${c[0]}" ${c[0] === (p?.ccy || 'EUR') ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></label><p class="note">A Inici i al total continua sortint en euros.</p>
    <label style="color:var(--ink);font-size:16px"><input type="checkbox" name="pen" ${p?.pension ? 'checked' : ''}>És un pla de pensions</label>
    <label class="check"><input type="checkbox" name="prev" ${p?.prev === false ? '' : 'checked'}>Les compres porten el valor del dia anterior, com a MyInvestor</label>
    <div class="acts">${p ? '<button type="button" class="btn d" id="dp">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#pf').onsubmit = e => { e.preventDefault(); const name = e.target.elements.n.value.trim(); if (!name) return; const pension = e.target.elements.pen.checked, prev = e.target.elements.prev.checked, ccy = e.target.elements.ccy.value; if (p) Object.assign(p, { name, pension, prev, ccy }); else { const k = uid(); db.ports.push({ id: k, name, pension, prev, ccy }); db.ui.port = k; go('inv'); } changed();
    if (ccy !== 'EUR') loadFx(ccy, addDays(db.txs.map(t => t.d).sort()[0] || today(), -10)).then(() => { reset(); if (!sheet.open) render(); if (!hasFx(ccy)) toast('Encara no s\'ha pogut baixar el canvi: de moment es veu en euros.'); }); };
  if (p) $('#dp').onclick = e => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = n ? `Segur? S'esborraran ${n} moviments` : 'Segur? Esborra'; return; } const undo = erasing(() => { for (const k of ['txs', 'rules', 'costs', 'goals', 'pend']) db[k] = db[k].filter(x => x.p !== id); db.ports = db.ports.filter(x => x.id !== id); }); changed('Cartera esborrada', undo); };
}

function importSheet() {
  const pid = realPort();
  show('Importa moviments', `<h2>Extracte de MyInvestor</h2><p class="note">Descarrega els moviments del compte en Excel i tria el fitxer aquí, o comparteix-lo directament amb ProInversió. Hi trobaré les compres i les comissions, i no repetiré les que ja tens.</p>
    <label>Fitxer Excel (.xlsx)<input type="file" id="xl" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><p class="err" id="ie" role="alert" hidden></p>
    <h2 class="sp">Trading 212 o Revolut</h2><p class="note">A Trading 212, demana l'historial en CSV. A Revolut, l'extracte d'accions o de cripto en format Excel (CSV). No repetiré el que ja tens.</p>
    <label>Fitxer CSV<input type="file" id="bk" accept=".csv,text/csv,text/*"></label><p class="err" id="be" role="alert" hidden></p>
    <h2 class="sp">Des d'Investing</h2><p class="note">Obre la pestanya Transactions a l'ordinador, selecciona tota la taula, copia-la i enganxa-la aquí. També serveix un fitxer CSV.</p>
    <label>Cartera<select id="ip">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Taula copiada<textarea id="it"></textarea></label><label>O un fitxer<input type="file" id="if" accept=".csv,.txt,.tsv,text/*"></label><label>O captures de pantalla<input type="file" id="ic" accept="image/*" multiple></label><p class="note">Les captures es llegeixen al teu dispositiu i abans de desar res ho pots corregir.</p><div id="iv"></div>`);
  let res = null;
  const look = () => {
    res = parseImport($('#it').value); const r = res.rows, box = $('#iv'); if (!$('#it').value.trim()) { box.innerHTML = ''; return; }
    if (!r.length) { box.innerHTML = '<p class="err">No hi he trobat cap moviment. Cal que hi hagi el símbol (0P…), la data, la quantitat i el preu.</p>'; return; }
    const ds = r.map(x => x.d).sort(), p = $('#ip').value, op = db.txs.some(t => t.p === p && guessed(t));
    const dup = r.filter(x => exists(x, p)).length;
    box.innerHTML = `<p><b>${r.length} moviments</b>, ${ofDay(ds[0])} al ${date(ds.at(-1))}.${res.bad ? ` ${res.bad} línies no s'han pogut llegir.` : ''}${dup ? ` ${dup} ja hi són i no es repetiran.` : ''}</p>
      <ul class="list">${r.slice(0, 3).map(x => `<li class="item"><span class="n">${esc(nameOf(x))}</span><span class="r">${num(x.n)} × ${num(x.px, 4)}</span><span class="s">${TYPE[x.t]} · ${date(x.d)}</span></li>`).join('')}</ul>
      ${op ? '<label style="color:var(--ink);font-size:16px"><input type="checkbox" id="io" checked>Treu les posicions inicials aproximades</label>' : ''}
      <div class="acts"><button class="btn p" id="ig">Importa</button></div>`;
    $('#ig').onclick = go;
  };
  const key = s => Object.entries(db.funds).find(([, f]) => f.symbol?.split('.')[0] === s || f.isin === s);
  const nameOf = x => key(x.sym)?.[1].name || x.name || x.sym;
  const exists = (x, p) => { const k = key(x.sym)?.[0]; return k && db.txs.some(t => t.p === p && t.f === k && t.d === x.d && t.t === x.t && !t.open && Math.abs(t.n - x.n) < 1e-6 && Math.abs(t.px - x.px) < 1e-6); };
  const go = async () => {
    const p = $('#ip').value, fresh = res.rows.filter(x => !exists(x, p));
    if ($('#io')?.checked) db.txs = db.txs.filter(t => !(t.p === p && guessed(t)));
    const ids = [];
    for (const x of fresh) {
      let k = key(x.sym)?.[0]; if (!k) { k = uid(); const is = !x.sym.startsWith('0P'); db.funds[k] = { name: x.name || x.sym, symbol: is ? '' : x.sym, isin: is ? x.sym : '', ccy: 'EUR' }; }
      const t = { id: uid(), p, f: k, d: x.d, t: x.t, n: x.n, px: x.px }; db.txs.push(t); ids.push(t);
    }
    save(); await update(true);
    for (const t of ids) if (fund(t.f).ccy !== 'EUR') t.fx = fxAt(fund(t.f).ccy, t.d);
    settle(ids); changed(`${fresh.length} moviments importats`);
  };
  $('#xl').onchange = async e => { const x = $('#ie'); x.hidden = true; try { const st = parseStatement(await readXlsx(await e.target.files[0].arrayBuffer())); statementSheet(st); } catch (er) { x.hidden = false; x.textContent = er.message || 'No s\'ha pogut llegir el fitxer.'; } };
  $('#bk').onchange = async e => { const x = $('#be'), B = parseBroker(await e.target.files[0].text()); x.hidden = !!B; if (B) brokerSheet(B, $('#ip').value, update); else x.textContent = 'No sembla un fitxer de Trading 212 ni de Revolut.'; };
  $('#ic').onchange = e => shotSheet([...e.target.files], $('#ip').value);
  $('#it').oninput = look; $('#ip').onchange = look; $('#if').onchange = async e => { $('#it').value = await e.target.files[0].text(); look(); };
}

/** Obre l'extracte que arriba des del menú Comparteix d'Android. */
async function openShared() {
  const act = { afegeix: () => txSheet(), compres: () => repeatSheet({ port: realPort(), settle, go, update }), importa: importSheet, busca: openSearch }[new URLSearchParams(location.search).get('fes')];
  if (act) { window.history.replaceState(window.history.state, '', location.pathname); await unlocked(); return act === importSheet && !db.ports.length ? portForm() : act(); }
  if (!new URLSearchParams(location.search).has('compartit')) return;
  window.history.replaceState(window.history.state, '', location.pathname); await unlocked();
  const title = 'Extracte de MyInvestor', say = t => show(title, `<p>${esc(t)}</p><div class="acts"><button class="btn p" ${db.ports.length ? 'data-import>Tria el fitxer' : 'data-newport>Crea una cartera'}</button></div>`);
  show(title, '<p class="note">Llegint el fitxer…</p>');
  try {
    const c = await caches.open(MIRROR), r = await c.match('/compartit'); await c.delete('/compartit');
    if (!db.ports.length) return say('Primer has de crear una cartera. Després torna a compartir l\'extracte.');
    if (!r) return say('El fitxer no ha arribat. Torna-ho a provar o tria\'l des d\'aquí.');
    await statementSheet(parseStatement(await readXlsx(await r.arrayBuffer())));
  } catch (e) { say(e.message || 'No s\'ha pogut llegir el fitxer.'); }
}
/** Ensenya què s'apuntarà d'un extracte abans de desar res. */
async function statementSheet(st) {
  const names = {}; for (const o of st.ops) { const x = names[o.name] ??= { n: 0, eur: 0, f: matchFund(o.name, db.funds) }; x.n++; x.eur += o.eur; }
  // Els abonaments sense fons (transferències, interessos) no hi fan res; els càrrecs desconeguts sí que es pregunten.
  const rows = Object.entries(names).filter(([, x]) => x.f || x.eur < 0).sort((a, b) => !!a[1].f - !!b[1].f), other = st.ops.length - rows.reduce((a, [, x]) => a + x.n, 0);
  if (!rows.length && !st.costs.length) return show('Extracte de MyInvestor', '<p>En aquest extracte no hi ha cap compra de fons ni cap comissió.</p>');
  const last = st.ops.map(o => o.d).sort().at(-1), F = [...new Set(rows.map(r => r[1].f).filter(Boolean))];
  if (F.some(f => !cache[f]?.p?.length || cache[f].p[0][0] > st.first || cache[f].p.at(-1)[0] < last)) { show('Extracte de MyInvestor', '<p class="note">Consultant els valors dels fons…</p>'); const node = $('.in', sheet); await update(true); if (!node.isConnected) return; }
  const pid = db.ports.find(p => p.id === db.ui.port && !p.pension)?.id || (db.ports.find(p => !p.pension) || db.ports[0]).id;
  show('Extracte de MyInvestor', `<form id="xf"><label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><div id="xr" aria-live="polite"></div><div class="acts"><button class="btn p" id="xg">Apunta-ho</button></div>
    <details ${rows.some(r => !r[1].f) ? 'open' : ''}><summary>A quin fons va cada nom</summary>${rows.map(([n, x], i) => `<label>${esc(n)} (${x.n}, ${eur(Math.abs(x.eur))})<select data-n="${i}"><option value="">No és cap fons</option>${Object.entries(db.funds).map(([k, f]) => `<option value="${esc(k)}" ${k === x.f ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>`).join('')}</details>
    <p class="note">Les participacions es calculen amb el valor del dia hàbil anterior, perquè l'extracte no les porta.${other ? ` Hi ha ${other} transferències o interessos que no s'apunten.` : ''}</p></form>`);
  const E = $('#xf').elements; let r;
  const calc = () => {
    const map = Object.fromEntries($$('[data-n]').map(s => [rows[s.dataset.n][0], s.value]));
    r = { map, ...plan(st, { p: E.p.value, map, txs: db.txs, costs: db.costs, nav: f => cache[f]?.p || [], fx: (f, d) => hasFx(fund(f).ccy) ? fxAt(fund(f).ccy, d) : null }) };
    const put = l => l.reduce((a, t) => a + t.n * t.px * (t.fx || 1), 0), buys = r.add.filter(t => t.t === 'buy'), sells = r.add.filter(t => t.t === 'sell'), line = (n, t) => n ? `<li>${t}</li>` : '', lost = Object.values(map).some(f => f && !cache[f]?.p?.length);
    const news = r.add.length + r.swap.length + r.fix.length + r.costs.length;
    $('#xr').innerHTML = `<ul class="pts">${news ? '' : '<li><b>No hi ha res de nou:</b> ja ho tens tot apuntat.</li>'}${line(buys.length, `<b>${buys.length === 1 ? '1 compra nova' : `${buys.length} compres noves`}</b>, ${eur(put(buys))}`)}${line(sells.length, `<b>${sells.length === 1 ? '1 venda nova' : `${sells.length} vendes noves`}</b>, ${eur(put(sells))}`)}${line(r.costs.length, `<b>${r.costs.length === 1 ? '1 comissió nova' : `${r.costs.length} comissions noves`}</b>, ${eur(r.costs.reduce((a, c) => a + c.eur, 0))}`)}${line(r.swap.length, `${r.swap.length} aportacions periòdiques es corregeixen amb l'import real`)}${line(r.fix.length, `${r.fix.length === 1 ? '1 moviment es posa' : `${r.fix.length} moviments es posen`} amb l'import exacte que vas pagar`)}${line(settled(db.pend, [...r.add, ...r.swap], pendEur, f => fund(f).ccy).size, 'Les compres en curs que ja s\'han fet es treuen de la llista')}${line(r.same, `${r.same} moviments ja hi eren i no es repeteixen`)}${line(r.old, `${r.old} són d'abans de la posició inicial i ja hi estan comptats`)}${line(r.open.length + r.drop.length, 'La posició inicial aproximada s\'ajusta perquè no compti dues vegades aquestes compres')}</ul>${r.wait ? `<div class="warn" style="margin:10px 0 0">${lost ? 'No s\'han pogut consultar els valors d\'algun fons. Torna-ho a provar amb connexió.' : `${r.wait === 1 ? 'Hi ha 1 operació' : `Hi ha ${r.wait} operacions`} sense el valor publicat. Torna a importar un extracte d'aquí un parell de dies i s'hi afegiran.`}</div>` : ''}`;
    $('#xg').disabled = !news && !r.open.length && !r.drop.length;
  };
  $('#xf').onchange = calc; calc();
  $('#xf').onsubmit = e => {
    e.preventDefault(); const ids = new Set([...r.add, ...r.swap, ...r.fix, ...r.open].map(t => t.id)), gone = new Set(r.drop), old = db.txs, oldPend = db.pend, oldCosts = new Set(r.costs.map(c => c.id));
    for (const [n, f] of Object.entries(r.map)) if (f && matchFund(n, db.funds) !== f) { for (const x of Object.values(db.funds)) if (x.alias) x.alias = x.alias.filter(a => a !== n); (db.funds[f].alias ??= []).push(n); }
    const next = [...db.txs.filter(t => !ids.has(t.id) && !gone.has(t.id)), ...r.add, ...r.swap, ...r.fix, ...r.open], n = r.add.length + r.costs.length;
    db.txs = next; db.costs = [...db.costs, ...r.costs]; settle([...r.add, ...r.swap]); db.ui.port = E.p.value; go('inv');
    changed(n === 1 ? '1 registre apuntat' : `${n} registres apuntats`, () => { db.txs = [...db.txs.filter(t => !ids.has(t.id)), ...old.filter(t => ids.has(t.id) || gone.has(t.id))]; db.costs = db.costs.filter(c => !oldCosts.has(c.id)); db.pend = [...db.pend, ...oldPend.filter(o => !db.pend.some(x => x.id === o.id))]; save(); render(); });
  };
}

/** Llegeix captures i ensenya cada moviment en un formulari editable abans de desar-lo. */
async function shotSheet(imgs, p) {
  if (!imgs.length) return; show('Captures', '<p class="note" id="os">Llegint… La primera vegada baixa el lector (uns 5 MB).</p>'); const node = $('.in', sheet); let rows = [], lost = 0;
  try { const { readImage } = await import('./ocr.js'); for (const [i, f] of imgs.entries()) { if (imgs.length > 1 && $('#os')) $('#os').textContent = `Llegint la captura ${i + 1} de ${imgs.length}…`; const txt = await readImage(f), got = readShot(txt, Object.values(db.funds).map(x => x.symbol?.split('.')[0]).filter(Boolean)); lost += Math.max(0, shotRows(txt) - got.length); rows.push(...got); } }
  catch (e) { if (node.isConnected) show('Captures', `<p class="err">${esc(e.message || 'No s\'ha pogut llegir la imatge.')}</p>`); return; }
  if (!node.isConnected) return;
  // Dues captures seguides solen repetir files.
  rows = rows.filter((r, i) => rows.findIndex(x => ['sym', 'isin', 'd', 't', 'n', 'px'].every(k => x[k] === r[k])) === i);
  const idOf = r => Object.entries(db.funds).find(([, f]) => (r.sym && f.symbol?.split('.')[0] === r.sym) || (r.isin && f.isin === r.isin))?.[0], v = n => n == null || isNaN(n) ? '' : String(n).replace('.', ','), op = db.txs.some(t => t.p === p && guessed(t));
  if (!rows.length) return show('Captures', '<p>No hi he sabut trobar cap moviment. Prova amb una captura més nítida o que es vegi la data, les participacions i el preu.</p><div class="acts"><button class="btn p" data-addtx>Escriu-lo a mà</button></div>');
  show('Revisa els moviments', `<p class="note" style="margin-top:0">La lectura pot fallar algun número: compara'ls amb la captura.</p>${lost ? `<div class="warn">${lost === 1 ? 'Hi ha 1 fila que no s\'ha pogut llegir' : `Hi ha ${lost} files que no s'han pogut llegir`}. Afegeix-la a mà o torna-ho a provar amb una captura més gran.</div>` : ''}<form id="of">${rows.map((r, i) => `<fieldset data-r="${i}"><label class="check"><input type="checkbox" name="ok" checked>Moviment ${i + 1}</label>
      <label>Fons<select name="f"><option value="">Tria el fons…</option>${Object.entries(db.funds).map(([k, f]) => `<option value="${esc(k)}" ${k === idOf(r) ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      <div class="two"><label>Tipus<select name="t"><option value="buy">Compra</option><option value="sell" ${r.t === 'sell' ? 'selected' : ''}>Venda</option></select></label><label>Data<input type="date" name="d" value="${r.d || ''}" max="${today()}"></label><label>Participacions<input name="n" inputmode="decimal" value="${v(r.n)}"></label><label>Preu<input name="px" inputmode="decimal" value="${v(r.px)}"></label></div></fieldset>`).join('')}
    ${op ? '<label class="check"><input type="checkbox" id="oo">Treu les posicions inicials aproximades (només si aquí hi ha totes les compres)</label>' : ''}<p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Desa'ls</button></div></form>`);
  $('#of').onsubmit = async e => {
    e.preventDefault(); const out = []; let dup = 0;
    for (const s of $$('fieldset', e.target)) { const E = s.elements; if (!E.ok.checked) continue; const t = { id: uid(), p, f: E.f.value, d: E.d.value, t: E.t.value, n: parseNum(E.n.value), px: parseNum(E.px.value) };
      if (!t.f || !t.d || !(t.n > 0) || !(t.px > 0)) { s.scrollIntoView({ block: 'center' }); return say(`Falta alguna dada del moviment ${+s.dataset.r + 1}.`); }
      if (db.txs.some(x => x.p === p && x.f === t.f && x.d === t.d && x.t === t.t && !x.open && Math.abs(x.n - t.n) < 1e-6 && Math.abs(x.px - t.px) < 1e-6)) dup++; else out.push(t); }
    if ($('#oo')?.checked) db.txs = db.txs.filter(t => !(t.p === p && guessed(t))); db.txs.push(...out); save(); await update(true);
    for (const t of out) if (fund(t.f).ccy !== 'EUR') t.fx = fxAt(fund(t.f).ccy, t.d); settle(out); changed(`${out.length} moviments desats${dup ? `, ${dup} ja hi eren` : ''}`);
  };
}

function settingsSheet() {
  show('Configuració', `<h2>Carteres</h2><ul class="list">${db.ports.map(p => `<li><button class="item" data-editport="${esc(p.id)}"><span class="n">${esc(p.name)}</span><span class="s">${p.ccy && p.ccy !== 'EUR' ? `En ${esc(p.ccy)} · ` : ''}Edita el nom i la moneda</span></button></li>`).join('')}</ul>
    <h2 class="sp">Aspecte</h2><div style="margin-top:8px">${seg([['', 'Automàtic'], ['light', 'Clar'], ['dark', 'Fosc']], db.ui.theme || '', 'theme', 'Aspecte')}</div>
    <h2 class="sp">Què surt a Inici</h2><ul class="list" id="ho"></ul>
    <h2 class="sp">Bloqueig</h2><div id="lb"></div>
    <h2 class="sp">Aportacions periòdiques</h2><div class="acts" style="margin-top:8px"><button class="btn" data-rules>${db.rules.length ? `Gestiona (${db.rules.length})` : 'Configura-les'}</button></div>
    <h2 class="sp">Sincronització</h2><div id="sy"></div>
    ${db.ports.length ? `<h2 class="sp">Comparteix una cartera</h2><p class="note">${db.share ? 'N\'hi ha una de compartida.' : 'Que la parella o la família la puguin mirar, sense poder canviar res.'}</p><div class="acts"><button class="btn" data-sharing>${db.share ? 'Canvia què es veu' : 'Comparteix'}</button></div>` : ''}
    ${db.ports.length ? `<h2 class="sp">Full de càlcul</h2><p class="note">${db.prefs.some(x => x.id === 'full') ? 'Connectat: cada canvi s\'envia sol.' : 'Els teus fons i moviments, sempre al dia en un full de Google.'}</p><div class="acts"><button class="btn" data-feed>${db.prefs.some(x => x.id === 'full') ? 'Mostra l\'enllaç' : 'Connecta\'l'}</button></div>` : ''}
    <h2 style="margin-top:20px">Còpia de seguretat</h2><p class="note">Un fitxer amb totes les dades, per guardar-lo on vulguis.</p>
    <div class="acts"><button class="btn p" id="exp">Desa una còpia</button><button class="btn" data-restore>Carrega una còpia</button><button class="btn" data-copies>Còpies dels últims dies</button></div>
    <h2 class="sp">Avisos</h2><div id="pu"></div>
    <h2 class="sp">Giny per a Android</h2><p class="note">Totes les inversions, una cartera o el patrimoni net a la pantalla d'inici. En pots posar més d'un. Fa servir la sincronització xifrada per saber què tens.</p><div class="acts"><a class="btn" href="giny.apk" download>1. Baixa el giny</a><button class="btn" id="gi">2. Connecta'l</button></div>
    <p class="note" style="margin-top:22px">Versió ${VERSION}. Els valors dels fons són orientatius i es publiquen un cop per dia hàbil.</p>`);
  pushPanel(); syncPanel(); lockPanel($('#lb')); homePanel();
  // El navegador només obre el giny just després d'un toc: si cal activar la sincronització, es demana un segon toc.
  $('#gi').onclick = async () => { if (!db.sync) { try { await join(newCode()); syncPanel(); toast('Sincronització activada. Torna a prémer Connecta\'l'); } catch { toast('Sense connexió no es pot connectar'); } return; } location.href = `intent://connecta#Intent;scheme=proinversio;package=io.github.proinversio.giny;S.codi=${db.sync};S.browser_fallback_url=${encodeURIComponent(location.origin + location.pathname + '#giny')};end`; };
  $('#exp').onclick = saveCopy;
}
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
function homePanel(focus) {
  const l = homeList(), put = (n, f) => { db.ui.home = n; save(); render(); homePanel(f); };
  $('#ho').innerHTML = l.map(([k, v], i) => `<li class="row" style="padding:6px 0;flex-wrap:nowrap"><label class="check" style="flex:1;margin:0"><input type="checkbox" data-h="${i}" ${v ? 'checked' : ''}>${HOME[k]}</label><button class="ico" data-hu="${i}" ${i ? '' : 'disabled'} aria-label="Puja ${HOME[k]}">${UP}</button><button class="ico" data-hd="${i}" ${i < l.length - 1 ? '' : 'disabled'} aria-label="Baixa ${HOME[k]}">${DOWN}</button></li>`).join('');
  const move = (i, j) => { const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; put(n, `[data-h="${j}"]`); };
  $$('[data-h]').forEach(b => b.onchange = () => put(l.map((x, i) => i === +b.dataset.h ? [x[0], b.checked ? 1 : 0] : x), `[data-h="${b.dataset.h}"]`)); $$('[data-hu]').forEach(b => b.onclick = () => move(+b.dataset.hu, +b.dataset.hu - 1)); $$('[data-hd]').forEach(b => b.onclick = () => move(+b.dataset.hd, +b.dataset.hd + 1));
  if (focus) $(focus)?.focus({ preventScroll: true });
}
function theme() {
  const t = db.ui.theme, h = document.documentElement; if (t) h.dataset.theme = t; else delete h.dataset.theme;
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; $$('meta[name=theme-color]').forEach(m => { m.content = t ? dark ? '#121614' : '#f6f7f4' : m.media.includes('dark') ? '#121614' : '#f6f7f4'; });
}
function saveCopy() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(backup(), null, 1)], { type: 'application/json' })); a.download = `proinversio-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  db.ui.saved = Date.now(); save(); render(); toast('Còpia desada a les baixades');
}
async function pushPanel() {
  const box = $('#pu'), s = await pushState(); if (!box) return;
  const hours = [8, 9, 10, 13, 18, 19, 20, 21, 22].map(h => `<option value="${h}" ${h === (s.hour ?? 20) ? 'selected' : ''}>${h}:00</option>`).join('');
  const L = fallLimits(), F = db.ui.freq || 'd', tick = (k, t) => `<label class="check"><input type="checkbox" name="fq" value="${k}" ${F.includes(k) ? 'checked' : ''}>${t}</label>`;
  box.innerHTML = s.no ? `<p class="note">${esc(s.no)}</p>` : `<p class="note">El càlcul es fa al mòbil: els teus imports no surten del dispositiu.</p>
    ${tick('d', 'Cada dia, de dilluns a divendres')}${tick('w', 'Resum de la setmana, els dilluns')}${tick('m', 'Resum del mes, el dia 1')}
    <label class="check"><input type="checkbox" id="mv" ${db.ui.moves === false ? '' : 'checked'}>Avisa'm quan un fons arribi al seu màxim</label>
    <h3 class="sp" style="margin-bottom:0">Si cau en un dia</h3><div class="two"><label>Tota la cartera (%)<input id="fp1" inputmode="decimal" autocomplete="off" placeholder="Sense avís" value="${plainNum(L.p || '')}"></label><label>Un fons qualsevol (%)<input id="ff1" inputmode="decimal" autocomplete="off" placeholder="Sense avís" value="${plainNum(L.f || '')}"></label></div>
    <p class="note">Per exemple, un 2. Compara cada dia amb l'anterior. Els fons publiquen el preu un o dos dies tard, i l'avís arriba llavors.</p>
    <label>Hora<select id="ph">${hours}</select></label><p class="err" role="alert" hidden></p>
    <div class="acts">${s.on ? '<button class="btn d" id="px">Desactiva</button><button class="btn" id="pt">Prova-ho</button>' : ''}<button class="btn p" id="pn">${s.on ? 'Desa els canvis' : 'Activa els avisos'}</button></div>`;
  const run = (id, f, msg) => { const b = $(id, box); if (b) b.onclick = async () => { b.disabled = true; try { await f(); toast(msg); pushPanel(); } catch (e) { const x = $('.err', box); x.hidden = false; x.textContent = e.message; b.disabled = false; } }; };
  run('#pn', () => { const fq = $$('[name=fq]:checked', box).map(x => x.value).join(''); if (!fq) throw Error('Tria almenys un avís.'); const lim = id => { const t = $(id).value.replace('%', '').trim(), v = t ? parseEur(t) : 0; if (!(v >= 0 && v <= 50)) throw Error('La caiguda ha de ser un percentatge entre 0 i 50.'); return v; }, fall = { p: lim('#fp1'), f: lim('#ff1') }; db.ui.moves = $('#mv').checked; db.ui.fall = fall; save(); return enablePush(+$('#ph').value, fq); }, 'Avisos activats'); run('#px', disablePush, 'Avisos desactivats'); run('#pt', testPush, 'Ara t\'arribarà una notificació');
}
function restoreFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => { try { const o = JSON.parse(await i.files[0].text());
    if (o.combina) { const n = combine(o, true);
      show(o.txs.length ? 'Afegeix els moviments' : 'Afegeix-ho a l\'app', `<p>${!o.txs.length ? `S'hi afegirà: ${n.own.map(esc).join(', ')}` : n.add ? `S'hi afegiran <b>${n.add}</b> moviments${n.rep ? ` i se'n substituiran ${n.rep}` : ''}` : `Els ${n.rep} moviments ja hi són i es posaran al dia`}${n.costs ? `, i ${n.costs} comissions del compte` : ''}. La resta de les teves dades no canvia.</p>${n.old && n.add ? `<div class="warn">En aquestes carteres ja hi ha ${n.old} moviments més. Si són compres que també surten al fitxer, quedaran duplicades: revisa-ho abans.</div>` : ''}<div class="acts"><button class="btn" data-close>Cancel·la</button><button class="btn p" id="ro">Afegeix-los</button></div>`);
      $('#ro').onclick = () => { combine(o); close(); render(); toast('Afegit'); update(true); }; return; }
    const go = () => { restore(o); close(); render(); toast('Còpia carregada'); update(true); };
    const own = db.accounts.length + db.loans.length + db.goals.length; if (!db.txs.length && !own) return go();
    show('Carrega la còpia', `<p>Substituirà els ${db.txs.length} moviments que hi ha ara pels ${o.txs?.length ?? 0} de la còpia.${own ? ' També canviarà els comptes, la casa, els préstecs i els objectius pels de la còpia.' : ''}</p><div class="acts"><button class="btn" data-close>Cancel·la</button><button class="btn p" id="ro">Substitueix</button></div>`);
    $('#ro').onclick = () => { try { go(); } catch (e) { toast(e.message); } };
  } catch (e) { toast(e instanceof SyntaxError ? 'El fitxer no és una còpia vàlida.' : e.message); } };
  i.click();
}

function targetSheet() {
  const p = db.ports.find(x => x.id === db.ui.port), S = summary(mine(), today()), ids = Object.keys(S.funds).filter(f => S.funds[f].n > EPS || p.targets?.[f]);
  show('Pesos objectiu', `<form id="wf">${ids.map(f => `<label>${esc(fund(f).name)} (%)<input name="${esc(f)}" inputmode="decimal" autocomplete="off" value="${num(p.targets ? p.targets[f] || 0 : S.funds[f].value / S.value * 100, 2)}"></label>`).join('')}
    <p class="note" id="ws"></p><p class="err" role="alert" hidden></p><div class="acts">${p.targets ? '<button type="button" class="btn d" id="wd">Treu-los</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  const read = () => Object.fromEntries(ids.map(f => [f, parseNum($('#wf').elements[f].value) || 0])), tot = () => Object.values(read()).reduce((a, b) => a + b, 0);
  const upd = () => { $('#ws').textContent = `Suma: ${num(tot(), 2)} %`; }; $('#wf').oninput = upd; upd();
  $('#wf').onsubmit = e => { e.preventDefault(); if (Math.abs(tot() - 100) > .5 || Object.values(read()).some(v => v < 0)) { const x = $('.err', sheet); x.hidden = false; x.textContent = 'Els pesos han de sumar 100 %.'; return; } p.targets = read(); changed('Desat'); };
  if ($('#wd')) $('#wd').onclick = () => { delete p.targets; changed(); };
}

function rulesSheet() {
  show('Aportacions periòdiques', `<p class="note" style="margin-top:0">Cada mes s'apunta sola la compra, amb el valor liquidatiu que li toca. La pots corregir després si l'import real ha estat un altre.</p>
    <ul class="list">${db.rules.map(r => `<li><button class="item" data-rule="${esc(r.id)}"><span class="n">${r.f === '*' ? 'Repartida pels pesos objectiu' : esc(fund(r.f).name)}</span><span class="r v">${eur(r.eur)}</span><span class="s">Dia ${r.day} · ${esc(db.ports.find(p => p.id === r.p)?.name)}</span></button></li>`).join('')}</ul>
    <div class="acts"><button class="btn p" data-rule="+">Afegeix-ne una</button></div>`);
}
function ruleForm(id) {
  const r = db.rules.find(x => x.id === id) || { p: realPort(), eur: null, day: 1, from: today() };
  const wt = p => db.ports.find(x => x.id === p)?.targets;
  show('Aportació mensual', `<form id="rf"><label>Cartera<select name="p">${db.ports.map(p => `<option value="${esc(p.id)}" ${p.id === r.p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Fons<select name="f"><option value="*">Repartida pels pesos objectiu</option>${Object.entries(db.funds).map(([k, f]) => `<option value="${esc(k)}" ${k === r.f ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
    <div class="two"><label>Import (€)<input class="sec" name="eur" inputmode="decimal" autocomplete="off" value="${r.eur || ''}" required></label><label>Dia del mes (1–28)<input name="day" type="number" min="1" max="28" value="${r.day}" required></label></div>
    <label>Des de<input type="date" name="from" value="${r.from}" required></label>
    <label class="check"><input type="checkbox" name="remind" ${r.remind ? 'checked' : ''}>Recorda-m'ho aquell dia</label><p class="note">El recordatori arriba amb l'avís diari.</p>
    <p class="err" role="alert" hidden></p><div class="acts">${id !== '+' ? '<button type="button" class="btn d" id="rd">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#rf').onsubmit = e => { e.preventDefault(); const E = e.target.elements, v = parseEur(E.eur.value), err = m => { const x = $('.err', sheet); x.hidden = false; x.textContent = m; };
    if (!(v > 0)) return err('L\'import ha de ser més gran que zero.');
    if (E.f.value === '*' && !wt(E.p.value)) return err('Aquesta cartera encara no té pesos objectiu. Defineix-los a Anàlisi o tria un fons.');
    const o = { ...r, id: r.id || uid(), p: E.p.value, f: E.f.value, eur: v, day: +E.day.value, from: E.from.value, remind: E.remind.checked };
    db.rules = r.id ? db.rules.map(x => x.id === o.id ? o : x) : [...db.rules, o]; const n = autoTx(); changed(n ? `Desat i ${n} compres apuntades` : 'Desat'); update(); };
  if ($('#rd')) $('#rd').onclick = () => { const undo = erasing(() => { db.rules = db.rules.filter(x => x.id !== id); }); changed('Esborrada. Les compres ja apuntades es queden.', undo); };
}
/** Apunta les compres mensuals vençudes. Espera que hi hagi valor liquidatiu de tots els fons. */
function autoTx() {
  let n = 0;
  for (const r of db.rules) for (const d of due(r, today())) {
    const w = r.f === '*' ? db.ports.find(p => p.id === r.p)?.targets : { [r.f]: 100 }; if (!w) break;
    const sum = Object.values(w).reduce((a, b) => a + b, 0), list = Object.entries(w).filter(([, x]) => x > 0).map(([f, x]) => ({ f, part: x / sum, q: cache[f]?.p?.find(q => q[0] >= d) }));
    if (!list.length || list.some(x => !x.q || !db.funds[x.f] || !hasFx(fund(x.f).ccy))) break;
    // El fons encara no existia: aquell mes no es podia comprar.
    if (list.some(x => cache[x.f].p[0][0] > addDays(d, 10))) { r.last = d; continue; }
    for (const { f, part, q: day } of list) {
      const q = [day[0], ((prevDay(r.p) && !isCrypto(fund(f)) && navBefore(cache[f].p, day[0])) || day)[1]];
      const id = `a-${r.id}-${d.slice(0, 7)}-${f}`; if (db.txs.some(t => t.id === id)) continue;
      const fx = fxAt(fund(f).ccy, q[0]), t = { id, p: r.p, f, d: q[0], t: 'buy', n: +(r.eur * part / fx / q[1]).toFixed(isCrypto(fund(f)) ? 8 : 4), px: q[1], auto: true }; if (fx !== 1) t.fx = fx;
      db.txs.push(t); n++;
    }
    r.last = d;
  }
  if (n) save(); return n;
}

function syncPanel() {
  const box = $('#sy'); if (!box) return; // la finestra es pot haver tancat mentre s'activava
  box.innerHTML = db.sync ? `<p class="note">Activada. Obre aquest enllaç a l'altre dispositiu. Qui el tingui pot veure les teves dades, no el comparteixis.</p>
      <div class="acts"><button class="btn p" id="sc">Copia l'enllaç</button><button class="btn" id="sq2">Mostra el codi QR</button><button class="btn d" id="sx">Desactiva</button></div>`
    : `<p class="note">Mòbil i PC amb les mateixes dades. Es xifren al teu dispositiu abans de sortir-ne.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p" id="sn">Activa</button></div>`;
  if (db.sync) {
    $('#sc').onclick = async () => { const u = `${location.origin}${location.pathname}#sync=${db.sync}`; try { await navigator.clipboard.writeText(u); toast('Enllaç copiat'); } catch { box.insertAdjacentHTML('beforeend', `<label>Enllaç<input readonly value="${esc(u)}"></label>`); } };
    $('#sq2').onclick = e => { const u = `${location.origin}${location.pathname}#sync=${db.sync}`, o = $('#qr'); if (o) { o.remove(); e.target.textContent = 'Mostra el codi QR'; return; } e.target.textContent = 'Amaga el codi QR'; box.insertAdjacentHTML('beforeend', `<div id="qr">${qrSvg(u, 'Codi QR per connectar un altre dispositiu')}<p class="note">Obre la càmera de l'altre dispositiu i enfoca'l. No en facis cap captura: és com una contrasenya.</p></div>`); };
    $('#sx').onclick = () => { delete db.sync; save(); syncPanel(); toast('Desactivada en aquest dispositiu'); };
  } else $('#sn').onclick = async e => { e.target.disabled = true; try { await join(newCode()); toast('Sincronització activada'); } catch (x) { const m = $('.err', box); m.hidden = false; m.textContent = x.message; e.target.disabled = false; return; } syncPanel(); };
}
const pull = async () => { if (db.sync && !sheet.open) try { if (await sync()) { render(); update(true); } } catch { /* es tornarà a provar */ } };
async function joinFromLink() {
  await unlocked();
  if (location.hash === '#giny') { window.history.replaceState(null, '', location.pathname); return toast('Primer has d\'instal·lar el giny'); }
  const c = location.hash.match(/^#sync=(.+)$/)?.[1]; if (!c) return; window.history.replaceState(null, '', location.pathname);
  if (!validCode(c)) return toast('L\'enllaç de sincronització no és correcte');
  if (c === db.sync) return;
  show('Sincronitza aquest dispositiu', `<p>Aquest dispositiu compartirà les dades amb l'altre.${db.txs.length ? ' Els moviments que ja hi ha aquí s\'hi afegiran.' : ''}</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn" data-close>Ara no</button><button class="btn p" id="sj">Sincronitza</button></div>`);
  $('#sj').onclick = async () => { try { await join(c); close(); render(); toast('Sincronitzat'); update(true); } catch (x) { const m = $('.err', sheet); m.hidden = false; m.textContent = x.message; } };
}

/* ---------- Actualització ---------- */
let job = null, again = null;
/** Si ja n'hi ha una en marxa, una actualització forçada s'espera i en fa una altra: pot haver-hi fons nous. */
function update(force) {
  if (job) return force ? again ??= job.then(() => { again = null; return update(true); }) : job;
  return job = refreshAll(force).finally(() => { job = null; });
}
async function refreshAll(force) {
  const ids = Object.keys(db.funds); if (!ids.length) return;
  if (!force && ids.every(f => cache[f]) && Date.now() - (cache.at || 0) < 30 * 6e4) return;
  view.busy = true; $('#refresh').classList.add('spin');
  try { view.failed = await refresh(ids); const n = autoTx(); if (n) toast(`${n === 1 ? 'S\'ha apuntat 1 compra periòdica' : `S'han apuntat ${n} compres periòdiques`}`); } finally { view.busy = false; try { const l = await newAlerts(); view.notes = [...new Set([...view.notes, ...l])]; } catch { /* sense memòria cau no hi ha alertes */ } render(); view.sync?.(); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.type === 'submit' && b.form) return; if (GUEST && forbidden(b)) return toast('Aquesta cartera només es pot mirar');
  if (d.go && sheet.open) close();
  if (d.tool) openTool(d.tool); else if ('search' in d) openSearch(); else if (d.area) { view.area = d.area; render(); scrollTo(0, 0); $(`[data-area="${d.area}"]`)?.focus({ preventScroll: true }); } else if (d.acc) { view.acc = d.acc; render(); scrollTo(0, 0); } else if (d.bill) billForm(d.bill); else if ('cushion' in d) cushionSheet(); else if ('versus' in d) versusSheet(d.versus); else if (d.hr) { view.hr = d.hr; render(); } else if ('gold' in d) goldSheet(update); else if ('copies' in d) copiesSheet(); else if ('theme' in d) { db.ui.theme = d.theme || undefined; save(); theme(); $$('[data-theme]', sheet).forEach(x => x.setAttribute('aria-pressed', x === b)); render(); } else if (d.editaccount) accountForm(d.editaccount); else if (d.goal) goalForm(d.goal); else if (d.account) d.account[0] === '+' ? accountForm(d.account) : accountSheet(d.account); else if ('cash' in d) cashSheet(); else if (d.editloan) loanForm(d.editloan); else if (d.loan) d.loan === '+' ? loanForm('+') : loanSheet(d.loan); else if (d.cost) costForm(d.cost); else if (d.pend) pendForm(d.pend); else if ('seen' in d) { view.notes = []; render(); }
  else if (d.go) { if (d.port) db.ui.port = d.port; save(); go(d.go, d.sec); }
  else if (d.port) { db.ui.port = d.port; save(); render(); }
  else if ('newport' in d) portForm(); else if (d.editport) portForm(d.editport);
  else if (d.mode) { view.mode = d.mode; render(); } else if (d.range) { view.range = d.range; render(); } else if (d.tab) { view.tab = d.tab; render(); }
  else if (d.by) { view.by = d.by; render(); } else if ('targets' in d) targetSheet(); else if ('rules' in d) rulesSheet(); else if (d.rule) ruleForm(d.rule);
  else if (d.fund) fundSheet(d.fund); else if (d.tx) txSheet(db.txs.find(t => t.id === d.tx));
  else if (d.addfor) txSheet(null, d.addfor); else if (d.editfund) fundForm(d.editfund);
  else if (b.id === 'add') addSheet(); else if ('watchnew' in d) watchNew(); else if ('addtx' in d) txSheet(); else if ('import' in d) importSheet(); else if ('backup' in d) saveCopy(); else if (d.div) divForm(d.div); else if (d.note) noteForm(d.note); else if ('notes' in d) notesList(); else if ('losses' in d) losses(); else if ('sharing' in d) shareSheet(); else if ('feed' in d) feedSheet(); else if (d.good) goodForm(d.good); else if (d.work) workForm(d.work); else if (d.varloan) variableForm(d.varloan); else if ('switch' in d) switchSheet(d.switch);
  else if ('repeat' in d) repeatSheet({ port: realPort(), settle, go, update }); else if ('pick' in d) { view.pick = view.pick ? null : new Set(); render(); } else if ('pickall' in d) { view.pick = new Set(view.pick.size ? [] : found(mine()).map(t => t.id)); render(); } else if ('pickdel' in d) pickDelete(); else if ('pickedit' in d) pickEdit(); else if ('laterimp' in d) { db.ui.laterImp = Date.now() + 14 * 864e5; save(); render(); }
  else if ('later' in d) { db.ui.later = Date.now() + 7 * 864e5; save(); render(); } else if ('restore' in d) restoreFile();
  else if (b.id === 'settings' || 'openset' in d) settingsSheet(); else if (b.id === 'hide') { db.ui.hide = !db.ui.hide; save(); render(); }
  else if (b.id === 'refresh') update(true).then(() => toast(view.failed.length ? 'Alguns valors no s\'han pogut actualitzar' : 'Valors actualitzats'));
});
document.addEventListener('change', e => { const id = e.target.dataset?.pk; if (!id) return; if (e.target.checked) view.pick.add(id); else view.pick.delete(id); $('#pb').outerHTML = pickBar(); });
document.addEventListener('change', e => { if (e.target.id === 'extra') { view.extra = Math.max(0, parseEur(e.target.value) || 0); render(); } });
document.addEventListener('change', e => { const k = { qy: 'year', qt: 'type' }[e.target.id]; if (k) { view[k] = e.target.value; $('#ql').innerHTML = txRows(found(mine())); } else if (e.target.id === 'ix') { db.ui.index = e.target.value; save(); render(); update(true); } });
document.addEventListener('input', e => { if (e.target.id === 'q') { view.q = e.target.value; $('#ql').innerHTML = txRows(found(mine())); } });
/** Algú altre mira una cartera compartida: es baixa, i es torna a baixar quan hi torna al cap d'una estona. */
async function watchOnly() {
  document.body.classList.add('guest'); main.innerHTML = '<div class="card empty"><p class="note">Obrint la cartera…</p></div>'; let last = 0;
  const load = async () => { const bad = await loadGuest(); if (bad && (!db.ports.length || bad.includes('ja no'))) { db.ports = []; main.innerHTML = `<div class="card empty"><h2>${esc(bad)}</h2><div class="acts"><button class="btn p" onclick="location.reload()">Torna-ho a provar</button></div></div>`; return; } last = Date.now(); render(); update(true); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 5 * 6e4) load(); }); await load();
}
const openSearch = () => searchSheet([['data-go="home"', 'Inici', 'Apartat'], ['data-go="inv"', 'Inversions', 'Apartat', 'carteres fons'], ['data-go="acc" data-sec="savings"', 'Estalvi', 'Comptes', 'compte interessos'], ['data-go="acc" data-sec="home"', 'Casa', 'Comptes', 'index preu habitatge ibi'], ['data-go="acc" data-sec="loans"', 'Préstecs', 'Comptes', 'hipoteca'], ['data-import', 'Importa moviments', 'Afegeix', 'extracte myinvestor trading 212 revolut'], ['data-div="+"', 'Apunta un dividend', 'Afegeix'], ['data-notes', 'Notes al gràfic', 'Inversions'], ['data-repeat', 'Les compres de cada mes', 'Afegeix', 'repetir mensual aportació'], ['data-gold', 'Afegeix or físic', 'Afegeix'], ['data-cushion', 'Coixí per a imprevistos', 'Estalvi'], ['data-versus', 'Avançar o estalviar?', 'Préstecs', 'hipoteca amortitzar'], ['data-sharing', 'Comparteix una cartera', 'Configuració', 'parella familia enllaç mirar'], ['data-copies', 'Còpies dels últims dies', 'Configuració', 'recuperar'], ['data-openset', 'Configuració', 'Avisos, sincronització, aspecte', 'qr bloqueig giny fosc clar inici']]);
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { update(); pull(); } });
addEventListener('hashchange', () => { if (GUEST || location.hash.startsWith('#mira=')) location.reload(); else joinFromLink(); });
// Treu l'ampliació que hagi pogut quedar d'abans.
if (matchMedia('(display-mode: standalone)').matches) $('meta[name=viewport]').content += ',maximum-scale=1';
if (!GUEST) sweepFiles().catch(() => {});
const mended = db.accounts.map(mendRate); if (mended.some((a, i) => a !== db.accounts[i])) { db.accounts = mended; save(); }
on.update = update; { const saved = hooks.saved; hooks.saved = () => { saved?.(); if (!GUEST) dailyCopy(); }; } if (!GUEST) dailyCopy(); theme();
if (GUEST) watchOnly(); else { guard(); render(); update().then(pull).then(() => Promise.allSettled([publish(), feed()])).catch(() => {}); joinFromLink(); openShared(); navigator.storage?.persist?.(); }
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, had = !!sw.controller; let fresh = false;
  const swap = () => { if (fresh && !sheet.open && !document.activeElement?.matches('input,textarea')) location.reload(); };
  sw.register('sw.js', { type: 'module', updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  // Quan s'instal·la una versió nova es torna a carregar sola, però mai amb una finestra oberta o escrivint.
  sw.addEventListener('controllerchange', () => { fresh = had; swap(); }); sheet.addEventListener('close', () => setTimeout(swap, 400)); document.addEventListener('visibilitychange', swap);
}
