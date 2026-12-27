// Apartat Comptes: estalvi, casa i préstecs, cada un a la seva pestanya.
import { at, addDays, parseEur, parseNum } from './core.js';
import { db, cache, uid, save, HOUSE } from './store.js';
import * as T from './tools.js';
import { lineChart } from './chart.js';
import { esc, eur0, num, pct, date, dir, money, theDay, ofDay } from './format.js';
import { $, $$, sheet, view, today, eur, sgn, seg, show, close, say, toast, on, erasing, changed } from './ui.js';
import { worksCard, goodRow } from './pagaments.js';
import { kv, stat, field, axis, share, balance, isHome, cash, homes, things, debt, about, accountRow, loanRow, monthYear, loanSheet, accountForm, wealth, fromWealth } from './toolsui.js';

export const TABS = [['all', 'Tot'], ['savings', 'Estalvi'], ['home', 'Casa'], ['loans', 'Préstecs']];
const savings = () => db.accounts.filter(a => !isHome(a)), houses = () => db.accounts.filter(isHome), sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const card = (title, right, body, acts = '') => `<section class="card"><div class="row"><h2>${title}</h2>${right ? `<b>${right}</b>` : ''}</div>${body}${acts ? `<div class="acts" style="margin-top:12px">${acts}</div>` : ''}</section>`;
const hero = (k, v, s = '') => `<section class="hero"><div><div class="k">${k}</div><div class="big">${v}</div>${s ? `<p class="sum">${s}</p>` : ''}</div></section>`;
const bar = (n, v, max, c) => `<div class="bar"><span>${n}</span><span><b>${v < 0 ? sgn(v) : eur(v)}</b></span><div class="t"><div style="left:0;width:${max ? Math.max(1, Math.abs(v) / max * 100) : 0}%;background:${c};border-radius:0 4px 4px 0"></div></div></div>`;
const pref = id => db.prefs.find(x => x.id === id);
const setPref = o => { db.prefs = [...db.prefs.filter(x => x.id !== o.id), o]; };

/* ---------- Despeses de la casa ---------- */
const EVERY = { 1: 'cada mes', 2: 'cada dos mesos', 3: 'cada trimestre', 6: 'cada sis mesos', 12: 'cada any' };
const billsMonth = () => sum(db.bills, b => b.eur / b.every);
const paying = () => db.loans.filter(l => T.loanAt(l, today()) > 0);
/** Préstec amb què es va comprar un habitatge: el que s'ha triat o, si no s'ha dit res, el que es diu hipoteca. */
const mortgages = h => db.loans.filter(l => l.home === h.id || l.home === undefined && houses()[0] === h && /hipotec/i.test(l.name));
export function billForm(id) {
  const b = db.bills.find(x => x.id === id) || { name: '', eur: null, every: 12 }, nextOn = b.on && T.payments({ ...db, loans: [], rules: [], accounts: [], bills: [b] }, today(), addDays(today(), 370))[0]?.d;
  show(b.id ? 'Edita la despesa' : 'Despesa de la casa', `<form id="bf"><label>Nom<input name="name" list="bn" value="${esc(b.name)}" placeholder="IBI, comunitat…" required autocomplete="off"><datalist id="bn">${['IBI', 'Comunitat', 'Assegurança de la llar', 'Assegurança de vida', 'Taxa de residus', 'Manteniment'].map(x => `<option>${x}</option>`).join('')}</datalist></label>
    <div class="two">${field('eur', 'Import (€)', b.eur, 'required')}<label>Es paga<select name="every">${Object.entries(EVERY).map(([k, n]) => `<option value="${k}" ${+k === b.every ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><label>Pròxim cobrament (opcional)<input type="date" name="on" value="${nextOn || ''}"></label><p class="note">Amb la data, surt al calendari de pagaments i te n'aviso tres dies abans.</p><p class="note">La quota de la hipoteca no cal posar-la: ja la compta el préstec.</p>
    <p class="err" role="alert" hidden></p><div class="acts">${b.id ? '<button type="button" class="btn d" id="bd">Esborra</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#bf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.eur.value); if (!(v > 0)) return say('L\'import ha de ser més gran que zero.');
    const o = { id: b.id || uid(), name: F.name.value.trim(), eur: v, every: +F.every.value, ...(F.on.value && { on: F.on.value }) }; db.bills = b.id ? db.bills.map(x => x.id === o.id ? o : x) : [...db.bills, o]; changed('Desat'); };
  if (b.id) $('#bd').onclick = () => { const undo = erasing(() => { db.bills = db.bills.filter(x => x.id !== b.id); }); changed('Despesa esborrada', undo); };
}
function billsCard() {
  const m = billsMonth(), q = sum(houses().flatMap(mortgages).filter(l => T.loanAt(l, today()) > 0), l => l.pay);
  return card('Què costa la casa', db.bills.length || q ? `${eur(m + q)} al mes` : '', `${db.bills.length ? `<ul class="list">${db.bills.map(b => `<li><button class="item" data-bill="${esc(b.id)}"><span class="n">${esc(b.name)}</span><span class="r v">${eur(b.eur)}</span><span class="s">${EVERY[b.every]}</span>${b.every > 1 ? `<span class="r s">${eur(b.eur / b.every)} al mes</span>` : ''}</button></li>`).join('')}${q ? `<li class="item"><span class="n">Hipoteca</span><span class="r v">${eur(q)}</span><span class="s">cada mes</span></li>` : ''}</ul><p class="note">En un any, ${eur((m + q) * 12)}.</p>` : `<p class="note">${q ? 'De moment només hi ha la hipoteca. ' : ''}Afegeix-hi l'IBI, la comunitat o l'assegurança i veuràs què costa cada mes.</p>`}`, '<button class="btn" data-bill="+">Afegeix una despesa</button>');
}

/* ---------- Coixí per a imprevistos ---------- */
/** Diners que es poden fer servir ara: tot l'estalvi menys els dipòsits que encara no han vençut. */
const liquid = () => sum(savings().filter(a => !(a.end > today())), a => balance(a));
function cushionCard() {
  const c = pref('coixi'), have = liquid(), tied = cash() - have; if (!c) return card('Coixí per a imprevistos', '', '<p class="note">Digues quant gastes cada mes i veuràs quants mesos podries viure de l\'estalvi.</p>', '<button class="btn" data-cushion>Calcula\'l</button>');
  const m = have / c.eur, goal = c.months;
  return card('Coixí per a imprevistos', '', `<p class="mid">${num(m, 1)} mesos</p><p style="margin:0">de despeses coberts, gastant ${eur(c.eur)} al mes.</p>${goal ? `<div class="meter"><div style="width:${Math.min(100, m / goal * 100)}%"></div></div><p class="note" style="margin-top:0">${m >= goal ? `Ja tens els ${num(goal)} mesos que et vas proposar.` : `Per arribar a ${num(goal)} mesos et falten ${eur(goal * c.eur - have)}.`}</p>` : ''}${tied > .005 ? `<p class="note">No hi compten els ${eur(tied)} que tens en dipòsits fins que vencin.</p>` : ''}`, '<button class="btn" data-cushion>Canvia-ho</button>');
}
export function cushionSheet() {
  const c = pref('coixi') || {}, known = billsMonth() + sum(paying(), l => l.pay);
  show('Coixí per a imprevistos', `<form id="cu">${field('eur', 'Quant gastes cada mes (€)', c.eur, 'required')}${field('months', 'Mesos que vols tenir coberts', c.months, 'placeholder="Opcional"')}<p class="note">Compta-hi tot: menjar, llum, transport… ${known ? `Entre préstecs i despeses de la casa ja en són ${eur(known)}.` : ''}</p><p class="err" role="alert" hidden></p><div class="acts">${c.eur ? '<button type="button" class="btn d" id="cx">Treu-lo</button>' : ''}<button class="btn p">Desa</button></div></form>`);
  $('#cu').onsubmit = e => { e.preventDefault(); const F = e.target.elements, v = parseEur(F.eur.value), m = parseNum(F.months.value); if (!(v > 0)) return say('La despesa ha de ser més gran que zero.'); setPref({ id: 'coixi', eur: v, ...(m > 0 && { months: m }) }); changed('Desat'); };
  if (c.eur) $('#cx').onclick = () => { const undo = erasing(() => { db.prefs = db.prefs.filter(x => x.id !== 'coixi'); }); changed('Tret', undo); };
}

/* ---------- Pantalles ---------- */
function savingsChart(id) {
  const t = today(), l = savings(), first = l.map(a => a.bal[0][0]).sort()[0], pts = []; for (let d = first; d && d <= t; d = addDays(d, 1)) pts.push({ d, v: cash(d) });
  lineChart($(id), { pts, axis, label: 'Saldo dels comptes al llarg del temps', lines: [{ key: 'v', color: 'var(--s1)', area: true }], tip: p => `<b>${eur(p.v)}</b><br>${date(p.d)}` });
}
/** Interessos d'un compte fins avui, comptant el que el banc ha pagat de més o de menys. */
const earned = a => T.interest(a.bal, today()) + sum(a.paid || [], ([, got, thought]) => got - thought);
function savingsPage() {
  const l = savings(); if (!l.length) return card('Estalvi', '', '<p class="note">Posa-hi el compte d\'estalvi o un dipòsit. Si té un interès fix, el saldo creixerà sol.</p>', '<button class="btn p" data-account="+">Afegeix un compte</button>');
  const got = sum(l, earned), year = sum(l, a => T.yearly(a.bal, today()));
  return `${hero('Estalvi', eur(cash()), year > .005 ? `<b class="up">${sgn(year / 365)}</b> al dia d'interessos` : '')}
    <section class="card"><div class="acts" style="margin-top:0"><button class="btn p" data-cash>Ingressa o retira</button><button class="btn" data-account="+">Compte nou</button></div>
    <div class="stats">${stat('Interessos guanyats', sgn(got), dir(got))}${stat('Previstos en un any', sgn(year), dir(year))}</div><div class="chart" id="sc"></div></section>
    <section class="card"><h2>Els teus comptes</h2><ul class="list">${l.map(accountRow).join('')}</ul></section>
    ${cushionCard()}
    <section class="card"><h2>Moviments</h2>${logList(l.flatMap(a => logOf(a).map(x => ({ ...x, a }))).sort((a, b) => a.d < b.d ? 1 : -1), l.length > 1)}</section>`;
}
const RANGE = { '1A': ['1 any', 366], '5A': ['5 anys', 1830], Max: ['Des del 2007', 1e5] };
/** Valor de la casa a cada trimestre, tirant enrere des de l'última taxació amb l'índex. */
function housePoints(h) {
  const idx = cache._ipv?.p, [d0, v0] = h.bal.at(-1), t = today(); if (!idx?.length) return null;
  const end = `${d0.slice(0, 4)}-${['03-31', '06-30', '09-30', '12-31'][Math.ceil(+d0.slice(5, 7) / 3) - 1]}`, base = at(idx, end)?.[1]; if (!base) return null;
  const m = new Map(idx.map(([d, x]) => [d, v0 * x / base])); m.set(d0, v0); m.set(t, balance(h)); return [...m].filter(x => x[0] <= t).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([d, v]) => ({ d, v }));
}
function housePage() {
  const H = houses(); if (!H.length) return card('Casa', '', '<p class="note">Posa-hi el valor i de quan és. Es posarà al dia cada trimestre amb l\'índex de preus de Catalunya.</p>', '<button class="btn p" data-account="+home">Afegeix la casa</button>') + billsCard();
  return H.map((h, i) => { const [d0, v0] = h.bal.at(-1), v = balance(h), M = mortgages(h), owe = sum(M, l => T.loanAt(l, today())), mine = v - owe, last = cache._ipv?.p?.at(-1), ends = M.map(l => T.loanPlan(l, today())?.end).filter(Boolean).sort().at(-1);
    return `${hero(esc(h.name), eur(v), Math.abs(v - v0) > .005 ? `<b class="${dir(v - v0)}">${sgn(v - v0)} · ${pct(v / v0 - 1)}</b> des ${ofDay(d0)}` : `Valor ${ofDay(d0)}`)}
    <section class="card"><div class="row"><h2>Evolució segons l'índex</h2></div><div class="chart" id="hc${i}"></div><div style="margin-top:10px">${seg(Object.entries(RANGE).map(([k, [n]]) => [k, n]), view.hr || '5A', 'hr', 'Període')}</div><div id="hs${i}"></div>
      <p class="note">El punt marca el valor que vas posar. ${last ? `L'última dada de l'índex és ${ofDay(last[0], { month: 'long', year: 'numeric' })}. ` : ''}Abans del punt es veu com s'ha mogut el mercat de segona mà a Catalunya, no el que valia casa teva.</p>
      <div class="acts" style="margin-top:12px"><button class="btn" data-editaccount="${esc(h.id)}">Edita el valor</button></div></section>
    ${card('La part que ja és teva', M.length ? share(Math.max(0, mine) / v) : '', M.length ? `<p class="mid">${eur(mine)}</p><div class="meter"><div style="width:${Math.max(0, Math.min(100, mine / v * 100))}%"></div></div><p class="note" style="margin-top:0">El que val la casa menys els ${eur(owe)} que en queden per pagar${ends && owe ? `. Serà tota teva el ${monthYear(ends)}` : ''}.</p>` : `<p class="note">${db.loans.length ? 'Cap préstec és d\'aquesta casa. Si en tens la hipoteca, obre-la, prem Edita i tria-hi la casa.' : 'Afegeix la hipoteca i veuràs quina part de la casa ja has pagat.'}</p>`, M.length || db.loans.length ? '' : '<button class="btn" data-loan="+">Afegeix la hipoteca</button>')}`; }).join('') + billsCard() + `<div class="acts" style="margin:0 0 14px"><button class="btn" data-account="+home">Afegeix un altre habitatge</button></div>` + worksCard();
}
function drawHouses() {
  houses().forEach((h, i) => {
    const el = $('#hc' + i), all = housePoints(h); if (!all) { el.innerHTML = '<p class="note">Encara no s\'ha pogut baixar l\'índex de preus. Es tornarà a provar quan hi hagi connexió.</p>'; return; }
    const from = addDays(today(), -Math.min(RANGE[view.hr || '5A'][1], 40000)), pts = all.filter(p => p.d >= from || p.d >= h.bal.at(-1)[0]), a = pts[0], b = pts.at(-1);
    lineChart(el, { pts, axis, marks: [h.bal.at(-1)[0]], dot: 6, label: `Valor de ${h.name} segons l'índex de preus`, lines: [{ key: 'v', color: 'var(--f3)', area: true }], tip: p => `<b>${eur(p.v)}</b><br>${p.d === h.bal.at(-1)[0] ? 'Valor que vas posar<br>' : ''}${date(p.d)}` });
    const ys = (Date.parse(b.d) - Date.parse(a.d)) / 864e5 / 365.25; $('#hs' + i).innerHTML = pts.length > 1 ? `<p class="note" style="font-size:16px">El mercat ha fet un <b class="${dir(b.v - a.v)}">${pct(b.v / a.v - 1)}</b> des ${ofDay(a.d, { month: 'long', year: 'numeric' })}${ys > 1.9 ? `, un ${pct((b.v / a.v) ** (1 / ys) - 1)} cada any` : ''}.</p>` : '';
  });
}
function loansPage() {
  const t = today(); if (!db.loans.length) return card('Préstecs', '', '<p class="note">Hipoteca, cotxe o diners que deus. El que queda per pagar baixa sol cada mes.</p>', '<button class="btn p" data-loan="+">Afegeix un préstec</button>');
  const P = db.loans.map(x => T.loanPlan(x, t)), ok = P.filter(Boolean), end = ok.map(p => p.end).sort().at(-1), start = sum(db.loans, l => l.bal[0][1]);
  return `${hero('Et queda per pagar', eur(debt()), start > debt() ? `Ja has tornat ${eur(start - debt())}` : '')}
    <section class="card"><div class="stats" style="margin-top:0">${stat('Pagues cada mes', eur(sum(paying(), x => x.pay)))}${stat('Interessos que queden', eur(sum(ok, p => p.interest)))}${ok.length === P.length && debt() ? stat('Última quota', monthYear(end)) : ''}</div><ul class="list">${db.loans.map(loanRow).join('')}</ul><div class="acts" style="margin-top:12px"><button class="btn" data-loan="+">Afegeix un préstec</button>${debt() ? '<button class="btn" data-versus>Avançar o estalviar?</button><button class="btn" data-switch>Canviar d\'hipoteca?</button>' : ''}</div></section>
    ${loanPoints() ? '<section class="card"><h2>Com baixarà el deute</h2><div class="chart" id="lc"></div><p class="note">Amb les quotes d\'ara i sense avançar diners.</p></section>' : ''}`;
}
function loanPoints() {
  const t = today(), P = db.loans.map(x => T.loanPlan(x, t)), ok = P.filter(Boolean), end = ok.map(p => p.end).sort().at(-1), lp = []; if (ok.length !== P.length || !(end > t)) return null;
  for (let y = +t.slice(0, 4), m = +t.slice(5, 7), d = t; ;) { lp.push({ d, v: sum(ok, p => at(p.pts, d)?.[1] || 0) }); if (d >= end) break; if (++m > 12) { m = 1; y++; } d = `${y}-${String(m).padStart(2, '0')}-28`; } return lp;
}
function allPage() {
  const s = cash(), h = homes(), g = things(), owe = debt(), max = Math.max(s, h, g, owe), year = sum(savings(), a => T.yearly(a.bal, today())), go = (k, n, v, sub, r) => `<li><button class="item" data-acc="${k}"><span class="n">${n}</span><span class="r v">${v}</span><span class="s">${sub}</span><span class="r s">${r}</span></button></li>`;
  if (!db.accounts.length && !db.loans.length && !db.bills.length && !db.goods.length) return savingsPage() + housePage() + loansPage();
  return `${hero(owe ? 'Comptes i casa, menys préstecs' : 'Comptes i casa', eur(s + h + g - owe))}
    <section class="card"><h2>Què tens i què deus</h2>${savings().length ? bar('Estalvi', s, max, 'var(--s1)') : ''}${h ? bar('Casa', h, max, 'var(--f3)') : ''}${g ? bar('Altres béns', g, max, 'var(--f2)') : ''}${owe ? bar('Préstecs', -owe, max, 'var(--f8)') : ''}</section>
    <section class="card"><h2>Apartats</h2><ul class="list">${go('savings', 'Estalvi', savings().length ? eur(s) : '', savings().length ? `${savings().length === 1 ? '1 compte' : `${savings().length} comptes`}` : 'Encara no n\'hi ha', year > .005 ? `${sgn(year)} l'any` : '')}
      ${go('home', 'Casa', h ? eur(h) : '', houses().length ? 'Segons l\'índex de preus' : 'Encara no hi és', h && houses().some(x => mortgages(x).length) ? `${share(Math.max(0, h - sum(houses().flatMap(mortgages), l => T.loanAt(l, today()))) / h, 0)} teva` : '')}
      ${go('loans', 'Préstecs', db.loans.length ? sgn(-owe) : '', db.loans.length ? `${eur(sum(paying(), x => x.pay))} al mes` : 'Encara no n\'hi ha', '')}</ul></section>
    ${paying().length || db.bills.length || year > .005 ? card('Cada mes', '', kv([paying().length && ['Quotes dels préstecs', sgn(-sum(paying(), x => x.pay))], db.bills.length && ['Despeses de la casa', sgn(-billsMonth())], year > .005 && ['Interessos de l\'estalvi', sgn(year / 12), 'De mitjana', 'up']])) : ''}
    ${card('Cotxe i altres béns', g ? eur(g) : '', db.goods.length ? `<ul class="list">${db.goods.map(goodRow).join('')}</ul>` : '<p class="note">El cotxe, la moto… Perden valor cada any, i així el patrimoni és més real.</p>', '<button class="btn" data-good="+">Afegeix un bé</button>')}
    <section class="card"><ul class="list"><li><button class="item tool" data-tool="pays"><span class="n">Calendari de pagaments</span><span class="r s">Quotes, despeses i venciments</span></button></li><li><button class="item tool" data-tool="wealth"><span class="n">Evolució del patrimoni</span><span class="r s">Gràfic i repartiment</span></button></li><li><button class="item tool" data-tool="month"><span class="n">Tancament de mes</span><span class="r s">Aportat, guanyat i tornat</span></button></li></ul></section>`;
}
export function renderAccounts() {
  const k = view.acc || 'all'; $('#main').innerHTML = { all: allPage, savings: savingsPage, home: housePage, loans: loansPage }[k]();
  if ($('#sc')) savingsChart('#sc'); if ($('#hc0')) drawHouses();
  if ($('#lc')) lineChart($('#lc'), { pts: loanPoints(), zero: true, axis, label: 'Deute pendent en els pròxims anys', lines: [{ key: 'v', color: 'var(--f8)', area: true }], tip: p => `<b>${eur(p.v)}</b><br>${monthYear(p.d)}` });
}

/* ---------- Fitxa d'un compte ---------- */
const NAME = { start: 'Saldo inicial', move: ['Ingrés', 'Retirada'], interest: 'Interessos', fix: 'Diferència amb el banc' };
const logOf = a => T.accountLog(a.bal, today(), a.paid);
function logList(l, names) {
  const row = x => `<li class="item" style="padding:9px 0"><span class="n">${x.k === 'move' ? NAME.move[+(x.v < 0)] : NAME[x.k]}</span><span class="r v ${x.k === 'start' ? '' : dir(x.v)}">${x.k === 'start' ? eur(x.v) : sgn(x.v)}</span><span class="s">${x.k === 'interest' ? monthYear(x.d) + (x.d === today() ? ', fins avui' : '') : date(x.d)}${names ? ' · ' + esc(x.a.name) : ''}</span></li>`;
  return `<ul class="list">${l.slice(0, 12).map(row).join('')}</ul>${l.length > 12 ? `<details><summary>Els altres ${l.length - 12}</summary><ul class="list">${l.slice(12).map(row).join('')}</ul></details>` : ''}`;
}
let back = '';
export const cameFrom = () => back;
export const leaveAccount = () => back ? wealth() : close();
export const startAccount = () => { back = fromWealth() ? 'wealth' : ''; };
export function accountSheet(id) {
  const a = db.accounts.find(x => x.id === id), t = today(); if (!a) return; if (isHome(a)) { startAccount(); return accountForm(id); } if (!$('#af')) startAccount();
  const got = earned(a), year = T.yearly(a.bal, t), paid = a.paid || [], last = paid.at(-1), thought = d => T.accrued(a.bal, last?.[0], d);
  show(a.name, `<div class="row"><p class="mid" style="margin:0">${eur(balance(a))}</p><button class="btn" data-editaccount="${esc(a.id)}">Edita</button></div><p class="note" style="margin-top:0">${about(a)}</p>
    ${a.end ? `<div class="warn" style="margin:12px 0 0">Venç ${theDay(a.end)}. Aquell dia tindràs ${eur(T.balanceAt(a.bal, a.end))}.</div>` : a.ended ? `<div class="warn" style="margin:12px 0 0">Va vèncer ${theDay(a.ended)} i ja no creix.</div>` : ''}${a.next ? `<p class="note">A partir ${ofDay(a.next.d)}, l'interès serà del ${num(a.next.rate, 2)} %.</p>` : ''}
    <form id="mf"><div class="two">${field('x', 'Import (€)', '', 'required')}<label>Data<input type="date" name="d" value="${t}" min="${a.bal[0][0]}" max="${t}" required></label></div><p class="err" id="me" role="alert" hidden></p><div class="acts"><button class="btn p" value="1">Ingressa</button><button class="btn" value="-1">Retira</button></div></form>
    <h2 class="sp">Interessos</h2><div class="stats" style="margin-top:8px">${stat('Guanyats fins avui', sgn(got), dir(got))}${stat('Previstos en un any', sgn(year), dir(year))}</div>
    ${paid.length ? `<ul class="list" style="margin-top:8px">${[...paid].reverse().map(([d, g, x], i) => `<li class="item" style="padding:9px 0"><span class="n">Cobrats ${theDay(d)}</span><span class="r v up">${sgn(g)}</span><span class="s">Previstos ${eur(x)}</span><span class="r s ${dir(g - x)}">${Math.abs(g - x) < .005 ? 'Quadra' : sgn(g - x)}</span>${i ? '' : '<span class="s wide"><button class="btn" id="pd" style="margin-top:6px">Treu-lo</button></span>'}</li>`).join('')}</ul>` : ''}
    <details><summary>El banc m'ha pagat interessos</summary><form id="pf"><div class="two">${field('g', 'Import cobrat (€)', '', 'required')}<label>Data<input type="date" name="d" value="${t}" min="${last ? addDays(last[0], 1) : a.bal[0][0]}" max="${t}" required></label></div><p class="note" id="pi"></p><p class="err" id="pe" role="alert" hidden></p><div class="acts"><button class="btn p">Apunta-ho</button></div></form></details>
    <h2 class="sp">Moviments</h2>${logList(logOf(a))}`, back);
  const swap = (n, msg) => { const old = db.accounts; db.accounts = db.accounts.map(x => x.id === a.id ? n : x); save(); on.render(); accountSheet(a.id); toast(msg, () => { db.accounts = old; save(); on.render(); if (sheet.open) accountSheet(a.id); }); };
  $('#mf').onsubmit = e => {
    e.preventDefault(); const F = e.target.elements, x = parseEur(F.x.value), s = +(e.submitter?.value || 1), err = m => { $('#me').hidden = false; $('#me').textContent = m; };
    if (!(x > 0)) return err('L\'import ha de ser més gran que zero.');
    const bal = T.moveCash(a.bal, F.d.value, s * x); if (s < 0 && bal.some(b => b[0] >= F.d.value && b[1] < 0)) return err('En aquest compte no hi havia tants diners.');
    swap({ ...a, bal }, `${s > 0 ? 'Ingressats' : 'Retirats'} ${eur(x)}`);
  };
  const tell = () => { const d = $('#pf').elements.d.value; $('#pi').textContent = d ? `L'app en preveia ${eur(thought(d))}${last ? ` des ${ofDay(last[0])}` : ''}. El saldo es posarà d'acord amb el que has cobrat, sense la retenció.` : ''; };
  $('#pf').oninput = tell; tell();
  $('#pf').onsubmit = e => { e.preventDefault(); const F = e.target.elements, g = parseEur(F.g.value), d = F.d.value; if (!(g > 0)) { $('#pe').hidden = false; $('#pe').textContent = 'L\'import ha de ser més gran que zero.'; return; }
    const x = +thought(d).toFixed(2); swap({ ...a, bal: T.moveCash(a.bal, d, g - x), paid: [...paid, [d, g, x]] }, 'Interessos apuntats'); };
  if ($('#pd')) $('#pd').onclick = () => swap({ ...a, bal: T.moveCash(a.bal, last[0], last[2] - last[1]), paid: paid.slice(0, -1) }, 'Tret');
}

/* ---------- Avançar diners ---------- */
/** Part de la fitxa d'un préstec per avançar diners i apuntar-ho. */
export function advanceForm(l) {
  const t = today(), first = l.bal.at(-1)[0], last = l.extra?.at(-1); let mode = 'soon';
  $('#lx').innerHTML = `<div class="two">${field('x', 'Import (€)', '', 'placeholder="0"')}<label>Data<input type="date" name="d" value="${t}" min="${first}" max="${t}" required></label></div><p class="note" style="margin-bottom:6px">Què vols que baixi?</p>${seg([['soon', 'El termini'], ['less', 'La quota']], mode, 'am', 'Què vols que baixi')}<p class="note" id="lo" aria-live="polite" style="font-size:15px"></p><p class="err" id="le" role="alert" hidden></p><div class="acts"><button class="btn p">Ja els he avançat: apunta-ho</button><button type="button" class="btn" data-versus="${esc(l.id)}">Compara-ho amb l'estalvi</button></div>
    ${l.extra?.length ? `<ul class="list" style="margin-top:10px">${[...l.extra].reverse().map((e, i) => `<li class="item"><span class="n">Avançats ${theDay(e.d)}</span><span class="r v">${eur(e.eur)}</span><span class="s">${e.mode === 'less' ? 'Va baixar la quota' : 'Va baixar el termini'}</span>${!i && l.bal.at(-1)[0] === e.d ? '<span class="r s"><button type="button" class="btn" id="lu">Treu-lo</button></span>' : ''}</li>`).join('')}</ul>` : ''}`;
  const F = $('#lx').elements, calc = () => T.advance(l, F.d.value, parseEur(F.x.value), mode), tell = () => {
    const x = parseEur(F.x.value), r = x > 0 && F.d.value ? calc() : null, o = $('#lo');
    o.textContent = !(x > 0) ? 'Posa-hi un import i veuràs què canvia. No hi compta la comissió que et pugui cobrar el banc.' : !r ? `No pot passar dels ${eur(T.loanAt(l, F.d.value || t))} que quedaven aquell dia.` : !r.after?.n ? `L'acabaries de pagar i t'estalviaries ${eur(r.before.interest)} d'interessos.`
      : mode === 'less' ? `La quota passaria de ${eur(l.pay)} a ${eur(r.loan.pay)} i acabaries el ${monthYear(r.after.end)}, com ara. T'estalviaries ${eur(r.before.interest - r.after.interest)} d'interessos.` : `Acabaries el ${monthYear(r.after.end)}, ${r.before.n - r.after.n} quotes abans, i t'estalviaries ${eur(r.before.interest - r.after.interest)} d'interessos.`; };
  $('#lx').oninput = tell; tell(); $$('[data-am]').forEach(b => b.onclick = () => { mode = b.dataset.am; $$('[data-am]').forEach(x => x.setAttribute('aria-pressed', x === b)); tell(); });
  const swap = (n, msg) => { const old = db.loans; db.loans = db.loans.map(x => x.id === l.id ? n : x); save(); on.render(); loanSheet(l.id); toast(msg, () => { db.loans = old; save(); on.render(); if (sheet.open) loanSheet(l.id); }); };
  $('#lx').onsubmit = e => { e.preventDefault(); const r = calc(); if (!r) { $('#le').hidden = false; $('#le').textContent = 'L\'import ha de ser més gran que zero i no passar del que queda.'; return; } swap(r.loan, `Apuntats ${eur(parseEur(F.x.value))}`); };
  if ($('#lu')) $('#lu').onclick = () => { const left = Math.round((l.bal.at(-1)[1] + last.eur) * 100) / 100, was = l.was?.filter(w => w[0] !== last.d), o = { ...l, pay: last.pay, extra: l.extra.slice(0, -1), bal: [...l.bal.slice(0, -1), [last.d, left]] }; if (was?.length) o.was = was; else delete o.was; swap(o, 'Tret'); };
}
/** Avançar un préstec o deixar els diners a l'estalvi: només els números, la decisió és teva. */
export function versusSheet(id) {
  const L = paying().filter(l => T.loanPlan(l, today())); if (!L.length) return; const l0 = L.find(l => l.id === id) || [...L].sort((a, b) => b.rate - a.rate)[0], best = [...savings()].filter(a => a.rate).sort((a, b) => b.rate - a.rate)[0];
  show('Avançar o estalviar?', `<form id="vf"><label>Préstec<select name="l">${L.map(l => `<option value="${esc(l.id)}" ${l === l0 ? 'selected' : ''}>${esc(l.name)} (${num(l.rate, 2)} %)</option>`).join('')}</select></label><div class="two">${field('x', 'Import (€)', 1000)}${field('r', 'Interès de l\'estalvi, TAE (%)', best?.rate ?? 2)}</div><label class="check"><input type="checkbox" name="held" checked>Resta la retenció del 19 %</label></form><div id="vo" aria-live="polite"></div>
    <p class="note">Suposa que l'interès de l'estalvi serà el mateix tots aquests anys, i no sol ser així. No hi compten la comissió per avançar diners, les deduccions que puguis tenir ni que els diners avançats ja no els pots recuperar. Són números, no una recomanació.</p>`, id ? 'loan:' + id : '');
  const F = $('#vf').elements, go = () => { const l = L.find(x => x.id === F.l.value), x = parseEur(F.x.value), r = parseNum(F.r.value), net = r > 0 ? T.netRate(r, 'TAE', F.held.checked) : 0, left = T.loanAt(l, today()), c = x > 0 && x <= left && r < 30 ? T.advanceOrSave(l, today(), x, net) : null;
    $('#vo').innerHTML = !c ? `<p class="note">Posa un import de fins a ${eur(left)}.</p>` : kv([['Si avances', sgn(c.interest), `Interessos que no pagaries, acabant ${c.months} quotes abans`, 'up'], ['Si estalvies', sgn(c.keep - x), `Interessos nets fins al ${monthYear(c.end)}, quan s'acabaria el préstec`, 'up'], ['Tindries aquell dia si avances', eur(c.pay), 'Guardant a l\'estalvi les quotes que ja no pagaries'], ['Tindries aquell dia si estalvies', eur(c.keep)], ['Diferència', eur(Math.abs(c.pay - c.keep)), Math.abs(c.pay - c.keep) < 1 ? 'Pràcticament igual' : c.pay > c.keep ? 'Amb aquests números, avançant en tindries més' : 'Amb aquests números, estalviant en tindries més']]); };
  $('#vf').oninput = go; $('#vf').onsubmit = e => e.preventDefault(); go();
}
/** Quadre d'amortització en un fitxer. */
export async function loanFile(l, kind) {
  const F = await import('./files.js'), rows = T.loanTable(l, today()), D = d => date(d, { day: '2-digit', month: '2-digit', year: 'numeric' }), name = `quadre-${l.name.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'prestec'}`, p = T.loanPlan(l, today()), what = r => r.extra ? 'Diners avançats' : r.set ? 'Saldo posat a mà' : 'Quota';
  if (kind === 'xlsx') return F.download(F.makeXlsx([{ name: 'Quadre', rows: [['Data', 'Concepte', 'Quota (€)', 'Interessos (€)', 'Capital (€)', 'Queda (€)', 'Pagada'], ...rows.map(r => [{ d: r.d }, what(r), r.pay ?? '', r.i ?? '', r.c, r.left, r.past ? 'Sí' : 'No'])] }]), name + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  F.download(F.makePdf([{ h1: `Quadre d'amortització` }, { p: `${l.name} · ProInversió · fet el ${D(today())}` }, { h2: 'Resum' }, { table: [['Concepte', 'Import'], ['Queda per pagar', money(T.loanAt(l, today()))], ['Quota mensual', money(l.pay)], ['Interès anual (TIN)', `${num(l.rate, 3)} %`], ...(p?.n ? [['Interessos que queden', money(p.interest)], ['Última quota', D(p.end)]] : [])], w: [.7, .3], right: [1], head: true }, { h2: 'Quotes' },
    { table: [['Data', 'Concepte', 'Quota', 'Interessos', 'Capital', 'Queda'], ...rows.map(r => [D(r.d), what(r), r.pay == null ? '' : money(r.pay), r.i == null ? '' : money(r.i), money(r.c), money(r.left)])], w: [.15, .25, .14, .14, .15, .17], right: [2, 3, 4, 5], head: true }, { p: 'Calculat amb la quota i l\'interès d\'ara. Pot variar uns cèntims respecte del quadre del banc.' }]), name + '.pdf', 'application/pdf');
}
/** Dipòsits que vencen aviat o que acaben de vèncer. */
export const dueDeposits = t => savings().filter(a => a.end && a.end <= addDays(t, 14) || a.ended && a.ended >= addDays(t, -14));
