// Peces compartides per totes les pantalles.
import { goBack } from './big.js';
import { iso, addDays } from './core.js';
import { db, cache, save, keep } from './store.js';
import { fund, prices, since } from './calc.js';
import { esc, money, signed, date, num, ofDay } from './format.js';
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const sheet = $('#sheet');
export const view = { page: 'home', tab: 'fons', range: 'Max', mode: 'gain', busy: false, failed: [], notes: [], q: '', year: '', type: '' };
export const today = () => iso(new Date());
export const col = i => i >= 0 && i < 8 ? `var(--f${i + 1})` : 'var(--other)';
export const colorOf = id => col(Object.keys(db.funds).indexOf(id));
export const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const secret = (h, c) => db.ui.hide ? `•••• ${c && c !== 'EUR' ? c : '€'}` : h;
export const eur = (v, c) => secret(money(v, c), c), sgn = (v, c) => secret(signed(v, c), c);
/** Participacions: amb el preu al costat permetrien calcular l'import. */
export const qty = v => db.ui.hide ? '••••' : num(v, v && Math.abs(v) < 1 ? 8 : 4);
export const RANGES = { '1S': 7, '1M': 31, '6M': 183, '1A': 366, 'Max': 1e5 };
export const TYPE = { buy: 'Compra', sell: 'Venda', transfer: 'Traspàs' };
export const mine = () => db.txs.filter(t => ['all', 'watch'].includes(db.ui.port) || t.p === db.ui.port);
export const cut = (pts, r) => { const from = addDays(today(), -Math.min(RANGES[r], 40000)); return pts.filter(p => p.d >= from); };
/** Aclareix des de quan es compta quan alguna cartera comença amb un saldo i no amb les compres. */
export function sinceNote(txs) {
  const d = since(txs); if (!d) return '';
  const late = new Set(txs.filter(t => t.open === 'saldo').map(t => t.p)), some = txs.some(t => !late.has(t.p));
  return some ? ` ${db.ports.filter(p => late.has(p.id)).map(p => p.name).join(' i ')}: es compta des ${ofDay(d)}, quan comencen les seves dades.` : ` Des ${ofDay(d)}, quan comencen les dades.`;
}
export const pensions = () => new Set(db.ports.filter(p => p.pension).map(p => p.id));
const tst = $('#toast');
/** Missatge breu. Amb undo, porta un botó per desfer i dura més. Amb una finestra oberta ha d'anar a dins per poder-se prémer. */
export function toast(m, undo) {
  (sheet.open ? sheet : document.body).append(tst); tst.textContent = m; tst.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { tst.className = ''; }, undo ? 9000 : 3200);
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Desfés'; b.onclick = () => { undo(); toast('Recuperat'); }; tst.append(b); }
}
export function stamp(f, d) {
  const at = cache[f]?.at, c = at && new Date(at).toLocaleString('ca-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), market = cache[f]?.p?.at(-1)?.[0] === d;
  return d ? `Valor ${ofDay(d)}${market ? '' : ' (manual)'}${c ? ` · consultat ${c}` : ''}` : 'Sense valor';
}
export const seg = (opts, cur, act, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([k, t]) => `<button type="button" data-${act}="${k}" aria-pressed="${k === cur}">${t}</button>`).join('')}</div>`;
export const legend = rows => `<div class="legend">${rows.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;
export const say = m => { const x = $('.err', sheet); x.hidden = false; x.textContent = m; };

export function show(title, html, back) {
  sheet.innerHTML = `<div class="in"><div class="row">${back ? `<button class="ico" data-up ${back.startsWith('loan:') ? `data-loan="${esc(back.slice(5))}"` : back.startsWith('acc:') ? `data-account="${esc(back.slice(4))}"` : `data-tool="${back}"`} aria-label="Enrere"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>` : ''}<h2>${esc(title)}</h2><button class="ico" data-close aria-label="Tanca"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>${html}</div>`;
  if (!sheet.open) { sheet.showModal(); mark(); } sheet.scrollTop = 0; if (tst.className) sheet.append(tst);
}
export const close = () => sheet.close();
// El botó enrere del mòbil tanca la finestra (o torna a l'anterior) en lloc de sortir de l'app.
const H = window.history, upper = () => $('[data-up]', sheet); let leaving = false;
const mark = () => { if (!H.state?.sheet) H.pushState({ sheet: 1 }, ''); };
if (H.state) H.replaceState(null, '');
sheet.addEventListener('close', () => document.body.append(tst));
sheet.addEventListener('close', () => setTimeout(() => { if (!sheet.open && H.state?.sheet && !leaving) { leaving = true; H.back(); } }, 50));
sheet.addEventListener('cancel', e => { const b = upper(); if (b && e.target === sheet) { e.preventDefault(); b.click(); } });
addEventListener('popstate', () => { if (goBack()) return; if (leaving) { leaving = false; if (sheet.open) mark(); return; } if (!sheet.open) return on.back(); const b = upper(); if (b) { mark(); b.click(); } else close(); });
export const on = { render: null, update: null, back: null };
export function changed(msg, undo) { save(); close(); on.render(); if (msg) toast(msg, undo); }
/** Fa un canvi que esborra coses i en retorna la manera de recuperar-les. */
export function erasing(f, again) { const back = keep(); f(); return () => { back(); save(); on.render(); again?.(); }; }

// ---------- Glossari ----------
export const WORDS = {
  tir: ['TIR', 'Interès anual equivalent de la teva inversió, tenint en compte quan vas posar i treure cada import.'],
  vol: ['Volatilitat', 'Com de fort puja i baixa un fons en un any. Un 15 % vol dir que és normal que es mogui un 15 % amunt o avall.'],
  dd: ['Caiguda màxima', 'La baixada més gran des d\'un màxim fins al punt més baix que ha vingut després.'],
  ter: ['Comissió (TER)', 'El que cobra el fons cada any. Ja està descomptada del valor de cada participació: no veuràs cap càrrec.'],
  nav: ['Valor liquidatiu', 'El preu d\'una participació del fons. Es publica un cop per dia hàbil, normalment l\'endemà.'],
  fifo: ['FIFO', 'En vendre, Hisenda considera que vens primer les participacions més antigues. D\'això depèn el guany que declares.'],
  plus: ['Plusvàlua', 'El guany quan vens: el que reps menys el que et va costar. Només tributa quan retires, no mentre ho tens invertit.'],
  tras: ['Traspàs', 'Passar diners d\'un fons a un altre sense retirar-los. No tributa: es conserven el cost i la data de compra.'],
  reb: ['Rebalanceig', 'Tornar cada fons al pes que havies decidit, comprant més del que s\'ha quedat curt.'],
  part: ['Participació', 'Cada una de les parts en què es divideix un fons. El teu valor és el nombre de participacions pel seu preu.'],
  index: ['Índex', 'Una llista d\'empreses que serveix de referència. L\'MSCI World, per exemple, en reuneix més de mil de països desenvolupats.'],
  infl: ['Inflació', 'La pujada general dels preus. Si guanyes un 5 % i els preus pugen un 3 %, el guany real és d\'un 2 % aproximadament.'],
  corr: ['Semblança', 'Va de 0 a 100 %. A prop de 100 %, dos fons pugen i baixen alhora, i tenir-los tots dos diversifica poc.'],
  rend: ['Rendiment', 'El que ha fet la inversió per si mateixa, sense comptar com a guany els diners que hi has anat posant.'],
  div: ['Efecte divisa', 'La part del guany que ve de com ha canviat la moneda del fons respecte de l\'euro.']
};
export const term = (k, text) => `<button type="button" class="term" data-term="${k}">${text || WORDS[k][0]}</button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-term]'); if (!b) return; const at = b.closest('h2,p,.row,.k,li') || b, old = at.nextElementSibling;
  if (old?.classList.contains('def')) old.remove(); else at.insertAdjacentHTML('afterend', `<p class="def">${esc(WORDS[b.dataset.term][1])}</p>`);
});
