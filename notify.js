// Text dels avisos i alertes. El fan servir el service worker i l'app.
import { db, cache, mirrorGet, mirrorPut } from './store.js';
import { summary, gained, fund, importDue, dayFall, fallLimits } from './calc.js';
import { alerts, payments } from './tools.js';
import { addDays, iso } from './core.js';
import { money, signed, pct, date, num, theDay, ofDay } from './format.js';

/** Alertes noves des de l'última comprovació (de l'app o de l'avís). */
export async function newAlerts(day = iso(new Date())) {
  const lim = fallLimits(), seen = await mirrorGet('seen') || {}, { out, next } = alerts(db.funds, cache, seen, { max: db.ui.moves !== false, fall: lim.f }), all = [];
  // La primera vegada només es pren nota del dia: no s'avisa de caigudes passades.
  if (!(lim.p > 0)) delete next['=all']; else if (!seen['=all']) next['=all'] = day; else { const x = dayFall(db.txs, day, lim.p, seen['=all']); if (x) { next['=all'] = x.d; all.push(`Les teves inversions van caure un ${pct(-x.v).replace('+', '')} ${theDay(x.d)}${db.ui.hide ? '' : ` (${signed(x.gain)})`}`); } }
  await mirrorPut('seen', next);
  return all.concat(out.map(a => { const n = fund(a.id).name, c = fund(a.id).ccy;
    return a.k === 'above' ? `${n} ha passat de ${num(a.lim)} ${c}: ara val ${num(a.v)}` : a.k === 'below' ? `${n} ha baixat de ${num(a.lim)} ${c}: ara val ${num(a.v)}`
      : a.k === 'drop' ? `${n} va caure un ${pct(-a.v).replace('+', '')} ${theDay(a.d)}` : `${n} és al valor més alt des ${ofDay(a.since)}`; }));
}
export function reminders(day) {
  // El cap de setmana no hi ha avís diari: el que hi tocava es recorda dilluns.
  const days = new Date(day + 'T12:00:00Z').getUTCDay() === 1 ? [addDays(day, -2), addDays(day, -1), day] : [day], when = d => d === day ? 'Avui toca' : `${date(d, { weekday: 'long' }).replace(/^./, c => c.toUpperCase())} tocava`;
  return days.flatMap(d => db.rules.filter(r => r.remind && r.day === +d.slice(8) && r.from <= d).map(r => `${when(d)} aportar${db.ui.hide ? '' : ' ' + money(r.eur)}${r.f === '*' ? '' : ` a ${fund(r.f).name}`}`));
}
/** Dipòsits que vencen avui o d'aquí una setmana. */
export function maturities(day) {
  const days = new Date(day + 'T12:00:00Z').getUTCDay() === 1 ? [addDays(day, -2), addDays(day, -1), day] : [day];
  return db.accounts.filter(a => a.end).flatMap(a => days.includes(a.end) ? [`${a.name} ${a.end === day ? 'venç avui' : 'ja ha vençut'}`] : days.includes(addDays(a.end, -7)) ? [`${a.name} venç ${theDay(a.end, { day: 'numeric', month: 'long' })}`] : []);
}
/** Despeses amb data i revisions d'interès que arriben d'aquí tres dies (dilluns, també les del cap de setmana). */
export function dues(day) {
  const mon = new Date(day + 'T12:00:00Z').getUTCDay() === 1;
  return payments(db, addDays(day, mon ? 1 : 3), addDays(day, 3)).filter(x => x.k === 'bill' || x.k === 'review').map(x => x.k === 'bill' ? `${x.name}${db.ui.hide ? '' : ` (${money(x.eur)})`} es paga ${theDay(x.d, { weekday: 'long', day: 'numeric' })}` : `Es revisa l'interès de ${x.name} ${theDay(x.d, { weekday: 'long', day: 'numeric' })}`);
}
/** Títol i text de l'avís segons el dia i la freqüència triada. */
export async function compose(day) {
  const S = summary(db.txs, day), freq = db.ui.freq || 'd', wd = new Date(day + 'T12:00:00Z').getUTCDay(), lines = []; let title = 'ProInversió';
  const d = Object.values(S.funds).filter(x => x.n > 0 && x.dayPct != null).map(x => x.d).sort().at(-1);
  const amount = (g, p) => db.ui.hide ? pct(p) : `${signed(g)} (${pct(p)})`;
  // Els festius no surten valors: no es torna a anunciar el guany que ja es va dir un altre dia.
  const told = await mirrorGet('told'), old = d && told?.d === d && told.day < day; if (d && !old) await mirrorPut('told', { d, day });
  if (freq.includes('d') && wd % 6 && S.prev) title = old ? 'Avui no hi ha valors nous' : `${db.ui.hide ? 'Últim dia: ' : ''}${amount(S.day, S.day / S.prev)}`;
  if (S.value) lines.push(`${db.ui.hide ? `Guany total ${pct(S.gain / S.cost)}` : `Total ${money(S.value)}, guany ${signed(S.gain)}`}.${d ? ` Valors ${ofDay(d)}`.replace(/\.?$/, '.') : ''}`);
  const period = (name, from) => { const g = gained(db.txs, from, day); if (!g?.base) return; const s = `${name}: ${amount(g.gain, g.gain / g.base)}`; if (title === 'ProInversió' || old && title.startsWith('Avui no')) title = s; else lines.unshift(s + '.'); };
  if (freq.includes('m') && day.endsWith('-01')) period('Últim mes', addDays(addDays(day, -1).slice(0, 8) + '01', -1));
  if (freq.includes('w') && wd === 1) period('Última setmana', addDays(day, -7));
  const late = wd === 1 && importDue(day); if (late) lines.push(`Fa ${late} dies que no hi ha cap compra nova. Si n'has fet, importa l'extracte.`);
  lines.unshift(...dues(day).map(x => x + '.'), ...maturities(day).map(x => x + '.'), ...reminders(day).map(x => x + '.'), ...(await newAlerts(day)).map(x => x + '.'));
  return { title, body: lines.join('\n') || 'Obre l\'app per veure el balanç d\'avui.' };
}
