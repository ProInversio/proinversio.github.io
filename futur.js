// Futur: quan arribaràs a cada fita, tot el patrimoni d'aquí uns anys i viure de les inversions. Tot són supòsits que tries tu.
import { addDays, parseEur, parseNum } from './core.js';
import { db } from './store.js';
import { summary } from './calc.js';
import * as T from './tools.js';
import { lineChart } from './chart.js';
import { eur0, num, date } from './format.js';
import { $, sheet, today, eur, show, legend, view } from './ui.js';
import { kv, field, axis, balance, isHome, cash, homes, debt, things, monthYear } from './toolsui.js';
import { STEPS } from './extres.js';
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0), E = v => db.ui.hide ? '•••• €' : eur0(v) + ' €', inMonths = n => addDays(today(), Math.round(n * 30.4375)), long = n => { const y = Math.floor(n / 12), m = n % 12; return [y && (y === 1 ? '1 any' : `${y} anys`), m && (m === 1 ? '1 mes' : `${m} mesos`)].filter(Boolean).join(' i ') || 'ja hi ets'; };
/** El que aportes cada mes: el que has fet l'últim any de mitjana, o les aportacions programades. */
export function monthly() {
  const t = today(), from = addDays(t, -365), first = db.txs.map(x => x.d).sort()[0], l = db.txs.filter(x => x.t === 'buy' && !x.open && x.d > from), n = Math.max(1, Math.min(12, first ? (Date.parse(t) - Date.parse(first)) / 864e5 / 30.44 : 12));
  return Math.round(sum(l, x => x.n * x.px * (x.fx || 1) + (x.fee || 0)) / n) || sum(db.rules, r => r.eur);
}
const rate = () => (db.ui.rates || [2, 5, 8])[1], get = (F, k, d = 0) => { const v = parseEur(F[k].value); return isNaN(v) ? d : v; }, pc = (F, k) => Math.max(-50, Math.min(50, parseNum(F[k].value) || 0)) / 100;
const NOTE = '<p class="note">Són supòsits, no una previsió: ningú sap què farà el mercat, i hi haurà anys dolents entremig. No descompta impostos ni inflació.</p>';
const run = (id, f) => { const go = () => f($(id).elements); $(id).oninput = go; $(id).onsubmit = e => e.preventDefault(); go(); };

export function goalDates() {
  const S = summary(db.txs, today()), v = S.value; if (!(v > 0)) return show('Quan arribaràs a cada fita', '<p class="note">Quan hi hagi alguna inversió, aquí veuràs quan arribaries a cada fita.</p>');
  show('Quan arribaràs a cada fita', `<form id="gf"><div class="two">${field('m', 'Aportes cada mes (€)', db.ui.hide ? '' : monthly(), db.ui.hide ? 'placeholder="Amagat"' : '')}${field('r', 'Creixement (% anual)', rate())}</div><label>Una fita teva (€)<input name="g" inputmode="decimal" placeholder="Opcional"></label></form><div id="go" aria-live="polite"></div>${NOTE}`);
  run('#gf', F => { const m = get(F, 'm', monthly()), r = pc(F, 'r'), own = parseEur(F.g.value), next = STEPS.filter(x => x > v).slice(0, 6), l = [...new Set([...next, ...(own > v ? [own] : [])])].sort((a, b) => a - b).map(g => [g, T.monthsTo(v, m, r, g)]), flat = g => T.monthsTo(v, m, 0, g);
    $('#go').innerHTML = `<p style="margin:16px 0 0">Ara les teves inversions valen <b>${eur(v)}</b>.</p>${kv(l.map(([g, n]) => { const f = flat(g); return [`${E(g)}${g === own ? ' · la teva' : ''}`, n == null ? 'Mai' : monthYear(inMonths(n)), n == null ? 'Amb aquests números no hi arribaries en 60 anys' : `D'aquí ${long(n)}${r > 0 && f != null && f > n ? `. Si no creixés res, ${long(f)}` : ''}`]; }))}`; });
}

export function netFuture() {
  const S = summary(db.txs, today()), acc = db.accounts.filter(a => !isHome(a)), H = homes(), owe = debt(), v0 = S.value, c0 = cash();
  if (!(v0 || c0 || H || owe)) return show('El teu patrimoni d\'aquí uns anys', '<p class="note">Afegeix inversions, estalvis, la casa o préstecs per veure-ho.</p>'); const h = db.ui.hide;
  show('El teu patrimoni d\'aquí uns anys', `<form id="nf2"><div class="two">${field('m', 'Inverteixes cada mes (€)', h ? '' : monthly(), h ? 'placeholder="Amagat"' : '')}${field('r', 'Les inversions creixen (%)', rate())}${field('s', 'Estalvies cada mes (€)', 0)}${H ? field('k', 'La casa puja (%)', 2) : ''}</div></form><div id="no"></div><div class="chart" id="nc"></div>${legend([['Inversions', 'var(--s1)'], (acc.length || c0) && ['Estalvi', 'var(--f3)'], H && ['Casa', 'var(--f2)'], owe && ['Préstecs', 'var(--f8)'], ['Patrimoni net', 'var(--ink)']].filter(Boolean))}
    <p class="note">Els préstecs baixen amb les quotes d'ara. ${acc.some(a => a.rate) ? 'L\'estalvi creix amb l\'interès que hi tens posat, com si no canviés. ' : ''}${db.goods.length ? 'El cotxe i els altres béns perden valor cada any. ' : ''}Quan s'acaba un préstec, la quota no es compta com a estalvi nou.</p>${NOTE}`);
  const plans = db.loans.map(l => T.loanPlan(l, today())), stuck = plans.some(p => !p), at = n => { const d = inMonths(n); return d; }, loanLeft = d => sum(plans, (p, i) => p ? [...p.pts].reverse().find(x => x[0] <= d)?.[1] ?? 0 : 0) + sum(db.loans.filter((l, i) => !plans[i]), l => T.loanAt(l, today()));
  run('#nf2', F => { const m = get(F, 'm', monthly()), r = pc(F, 'r'), s = get(F, 's'), k = F.k ? pc(F, 'k') : 0, e = c0 > 0 ? sum(acc, a => T.yearly(a.bal, today())) / c0 : 0;
    const pts = Array.from({ length: 81 }, (_, i) => { const n = i * 3, d = n ? inMonths(n) : today(), o = { d, inv: T.project(v0, m, r, n), cash: T.project(c0, s, e, n), home: H * (1 + k) ** (n / 12), loan: -loanLeft(d), goods: things(d) }; o.v = o.inv + o.cash + o.home + o.loan + o.goods; return o; });
    const put = n => pts[n * 4], t = h ? () => '••' : v => eur0(Math.abs(v) < .5 ? 0 : v); $('#no').innerHTML = `<div class="scroll"><table class="heat plain"><thead><tr><th style="text-align:left">En euros</th>${['Ara', '5 anys', '10 anys', '20 anys'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${[['Inversions', 'inv'], (c0 || s) && ['Estalvi', 'cash'], H && ['Casa', 'home'], db.goods.length && ['Altres béns', 'goods'], owe && ['Préstecs', 'loan']].filter(Boolean).map(([n, q]) => `<tr><th>${n}</th>${[0, 5, 10, 20].map(y => `<td>${t(put(y)[q])}</td>`).join('')}</tr>`).join('')}<tr><th><b>Patrimoni net</b></th>${[0, 5, 10, 20].map(y => `<td><b>${t(put(y).v)}</b></td>`).join('')}</tr></tbody></table></div>${stuck ? '<div class="warn">Hi ha un préstec que amb la quota d\'ara no s\'acabaria mai: es compta que es queda igual.</div>' : ''}`;
    lineChart($('#nc'), { pts, zero: true, axis, label: 'Patrimoni en els pròxims 20 anys', lines: [{ key: 'v', name: 'Patrimoni net', color: 'var(--ink)' }, { key: 'inv', name: 'Inversions', color: 'var(--s1)' }, ...(acc.length ? [{ key: 'cash', name: 'Estalvi', color: 'var(--f3)' }] : []), ...(H ? [{ key: 'home', name: 'Casa', color: 'var(--f2)' }] : []), ...(owe ? [{ key: 'loan', name: 'Préstecs', color: 'var(--f8)' }] : [])], tip: p => `<b>${eur(p.v)}</b><br>Inversions ${eur(p.inv)}<br>${p.cash ? `Estalvi ${eur(p.cash)}<br>` : ''}${p.home ? `Casa ${eur(p.home)}<br>` : ''}${p.goods ? `Altres béns ${eur(p.goods)}<br>` : ''}${p.loan ? `Préstecs ${eur(p.loan)}<br>` : ''}${date(p.d, { month: 'long', year: 'numeric' })}` }); });
}

export function liveOff() {
  const S = summary(db.txs, today()), c = db.prefs.find(x => x.id === 'coixi'), P = new Set(db.ports.filter(p => p.pension).map(p => p.id)), h = db.ui.hide, v = S.value;
  show('Viure de les inversions', `<form id="lv"><div class="two">${field('g', 'Despeses cada mes (€)', h ? '' : c?.eur ?? '', h && c ? 'placeholder="Amagat"' : 'placeholder="1.500"')}${field('o', 'Altres ingressos al mes (€)', 0)}${field('w', 'Retires cada any (%)', 4)}${field('m', 'Aportes cada mes (€)', h ? '' : monthly(), h ? 'placeholder="Amagat"' : '')}${field('r', 'Creixement (% anual)', rate())}</div></form><div id="lo2" aria-live="polite"></div>
    <p class="note">El 4 % ve d'estudis fets amb dades dels Estats Units i per a uns 30 anys: retirant això el primer any, i el mateix pujat amb la inflació els altres, els diners gairebé sempre van aguantar. Per a més anys o per anar més segur s'acostuma a posar un 3 o un 3,5 %.</p><p class="note">No compta els impostos de vendre${P.size ? ', i el pla de pensions no es pot tocar fins a la jubilació, tret d\'algunes excepcions' : ''}. Si poses el creixement sense inflació (per exemple, 3 en lloc de 5), l'any que surt és més realista.</p>`);
  run('#lv', F => { const g = get(F, 'g', c?.eur || 0), o = get(F, 'o'), w = parseNum(F.w.value), m = get(F, 'm', monthly()), r = pc(F, 'r'), out = $('#lo2'); if (!(g > 0)) return out.innerHTML = '<p class="note">Posa-hi quant gastes cada mes.</p>'; if (!(w > 0 && w <= 20)) return out.innerHTML = '<p class="note">El que retires ha de ser entre 0 i 20 %.</p>';
    const need = Math.max(0, g - o) * 12 / (w / 100), n = T.monthsTo(v, m, r, need), now = v * w / 1200; out.innerHTML = `<p class="mid" style="margin-top:18px">${E(need)}</p><p style="margin:0">és el que et caldria tenir invertit.</p><div class="meter"><div style="width:${need ? Math.min(100, v / need * 100) : 100}%"></div></div>${kv([['Ara tens', eur(v), need ? `El ${num(Math.min(100, v / need * 100), 1)} % del que cal` : ''], ['Et falten', eur(Math.max(0, need - v))], ['El que tens ara et donaria', `${eur(now)} al mes`], ['Hi arribaries', n == null ? 'En més de 60 anys' : n ? monthYear(inMonths(n)) : 'Ja hi ets', n ? `D'aquí ${long(n)}, amb el que aportes` : '']])}`; });
}
