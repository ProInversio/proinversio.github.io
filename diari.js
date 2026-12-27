// El dia a dia: repetir les compres de cada mes, canviar moviments de cop i recordar que toca importar.
import { parseEur, replay, isCrypto, EPS } from './core.js';
import { db, cache, uid } from './store.js';
import { fund, fxAt, hasFx, summary } from './calc.js';
import { navBefore } from './statement.js';
import { esc, num, date, theDay } from './format.js';
import { $, $$, view, today, show, say, changed, erasing } from './ui.js';

/** Les compres de l'últim mes que se'n van fer: { d, list: [{ f, amt }] }, amb l'import en la divisa del fons. */
export function lastBuys(txs) {
  const l = txs.filter(t => t.t === 'buy' && !t.open), d = l.map(t => t.d).sort().at(-1); if (!d) return null;
  const by = {}; for (const t of l.filter(t => t.d.slice(0, 7) === d.slice(0, 7)).sort((a, b) => a.d < b.d ? -1 : 1)) by[t.f] = Math.round(t.n * t.px * 100) / 100;
  return { d, list: Object.entries(by).map(([f, amt]) => ({ f, amt })) };
}
export function repeatSheet({ port, settle, go, update }) {
  const P = db.ports.filter(p => lastBuys(db.txs.filter(t => t.p === p.id))), pid = P.some(p => p.id === port) ? port : P[0]?.id;
  if (!pid) return show('Les compres de cada mes', '<p class="note">Quan hi hagi alguna compra apuntada, d\'aquí la podràs repetir amb un sol toc.</p><div class="acts"><button class="btn p" data-addtx>Afegeix un moviment</button></div>');
  show('Les compres de cada mes', `<form id="rp">${P.length > 1 ? `<label>Cartera<select name="p">${P.map(p => `<option value="${esc(p.id)}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : `<input type="hidden" name="p" value="${esc(pid)}">`}<p class="note" id="rn"></p><div id="rl"></div>
    <label>Dia<input type="date" name="d" value="${today()}" max="${today()}" required></label><label>Estat<select name="s"><option value="pend">Demanades, encara en curs</option><option value="done">Ja estan fetes</option></select></label><p class="note" id="rs"></p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Apunta-les</button></div></form>`);
  const F = $('#rp').elements, fill = () => { const b = lastBuys(db.txs.filter(t => t.p === F.p.value));
    $('#rn').textContent = `Els imports són els de l'última vegada, ${theDay(b.d, { month: 'long', year: 'numeric' }).replace(/^el |^l'/, '')}. Canvia el que calgui o desmarca el que no.`;
    $('#rl').innerHTML = b.list.map(({ f, amt }) => `<div class="row" style="flex-wrap:nowrap;padding:6px 0"><label class="check" style="flex:1;margin:0"><input type="checkbox" checked data-ok="${esc(f)}">${esc(fund(f).name)}</label><input class="sec" style="width:112px;flex:none;margin:0;text-align:right" data-amt="${esc(f)}" inputmode="decimal" autocomplete="off" aria-label="Import de ${esc(fund(f).name)} en ${esc(fund(f).ccy)}" value="${num(amt, 2)}"><span style="width:34px">${fund(f).ccy === 'EUR' ? '€' : esc(fund(f).ccy)}</span></div>`).join(''); };
  const tell = () => { $('#rs').textContent = F.s.value === 'pend' ? 'Sortiran a part, i quan importis l\'extracte les que ja s\'hagin fet marxaran soles.' : 'Es calcularan les participacions amb el valor publicat per a aquell dia. Pot variar una mica del que et doni el banc.'; };
  if (F.p.type !== 'hidden') F.p.onchange = fill; F.s.onchange = tell; fill(); tell();
  $('#rp').onsubmit = e => {
    e.preventDefault(); const p = F.p.value, d = F.d.value, l = $$('[data-ok]:checked', e.target).map(b => ({ f: b.dataset.ok, amt: parseEur($(`[data-amt="${CSS.escape(b.dataset.ok)}"]`).value) }));
    if (!l.length) return say('Marca almenys un fons.'); if (l.some(x => !(x.amt > 0))) return say('Els imports han de ser més grans que zero.');
    let n, undo;
    if (F.s.value === 'pend') { const ids = l.map(() => uid()); db.pend = [...db.pend, ...l.map((x, i) => ({ id: ids[i], p, ...x, d }))]; undo = () => { db.pend = db.pend.filter(o => !ids.includes(o.id)); changed(); }; n = 'en curs apuntades'; }
    else {
      const prev = db.ports.find(x => x.id === p)?.prev !== false, made = [];
      for (const { f, amt } of l) {
        const c = fund(f), s = cache[f]?.p || [], own = s.filter(q => q[0] <= d).at(-1), q = prev && !isCrypto(c) ? navBefore(s, d) : own && Date.parse(d) - Date.parse(own[0]) < 6 * 864e5 ? own : null;
        if (!q || !hasFx(c.ccy)) return say(`Encara no hi ha el valor de ${c.name} per a aquell dia. Apunta-les com a «en curs».`);
        const fx = fxAt(c.ccy, d); made.push({ id: uid(), p, f, d, t: 'buy', n: +(amt / q[1]).toFixed(isCrypto(c) ? 8 : 4), px: q[1], ...(fx !== 1 && { fx }) });
      }
      const old = db.pend; db.txs = [...db.txs, ...made]; settle(made); const ids = new Set(made.map(t => t.id)); undo = () => { db.txs = db.txs.filter(t => !ids.has(t.id)); db.pend = old; changed(); }; n = 'apuntades';
    }
    db.ui.port = p; view.tab = 'fons'; go('inv'); changed(l.length === 1 ? '1 compra apuntada' : `${l.length} compres ${n}`, undo); update();
  };
}

/* ---------- Canviar uns quants moviments de cop ---------- */
export const picked = () => db.txs.filter(t => view.pick?.has(t.id));
export const pickBar = () => `<div id="pb" class="row"><b aria-live="polite">${view.pick.size === 1 ? '1 triat' : `${view.pick.size} triats`}</b><span class="row"><button class="btn" data-pickall>${view.pick.size ? 'Cap' : 'Tots'}</button><button class="btn" data-pickedit ${view.pick.size ? '' : 'disabled'}>Canvia</button><button class="btn d" data-pickdel ${view.pick.size ? '' : 'disabled'}>Esborra</button></span></div>`;
const short = (txs, P) => [...P].reduce((s, p) => s + replay(txs.filter(t => t.p === p)).short.length, 0);
const long = d => theDay(d, { day: 'numeric', month: 'long', year: 'numeric' }), days = l => { const d = l.map(t => t.d).sort(); return d[0] === d.at(-1) ? long(d[0]) : `entre ${long(d[0])} i ${long(d.at(-1))}`; };
export function pickDelete() {
  const l = picked(), next = db.txs.filter(t => !view.pick.has(t.id)), P = new Set(l.map(t => t.p)), bad = short(next, P) > short(db.txs, P);
  show('Esborra moviments', `<p>S'esborraran <b>${l.length === 1 ? '1 moviment' : `${l.length} moviments`}</b>, ${days(l)}.</p>${bad ? '<div class="warn">Sense aquestes compres, alguna venda o traspàs tindria més participacions de les que hi havia.</div>' : ''}<div class="acts"><button class="btn" data-close>Cancel·la</button><button class="btn p" id="pd">Esborra'ls</button></div>`);
  $('#pd').onclick = () => { const undo = erasing(() => { db.txs = next; }); view.pick = null; changed(l.length === 1 ? '1 moviment esborrat' : `${l.length} moviments esborrats`, undo); };
}
export function pickEdit() {
  const l = picked(), tags = [...new Set(l.flatMap(t => t.tags || []))];
  show(l.length === 1 ? 'Canvia 1 moviment' : `Canvia ${l.length} moviments`, `<form id="pe"><p class="note" style="margin-top:0">Només canviarà el que omplis.</p>${db.ports.length > 1 ? `<label>Passa'ls a la cartera<select name="p"><option value="">No la canviïs</option>${db.ports.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <label>Afegeix etiquetes, separades per comes<input name="add" maxlength="120" autocapitalize="none"></label>${tags.length ? `<label>Treu l'etiqueta<select name="del"><option value="">Cap</option>${tags.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>` : ''}<label>Nota nova<input name="note" maxlength="300" placeholder="Substitueix la que hi hagi"></label><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p">Desa</button></div></form>`);
  $('#pe').onsubmit = e => {
    e.preventDefault(); const F = e.target.elements, p = F.p?.value, add = F.add.value.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean), del = F.del?.value, note = F.note.value.trim(); if (!p && !add.length && !del && !note) return say('Omple almenys un camp.');
    const ids = view.pick, old = db.txs, next = old.map(t => { if (!ids.has(t.id)) return t; const o = { ...t, ...(p && { p }), ...(note && { note }) }, g = [...new Set([...(t.tags || []).filter(x => x !== del), ...add])]; if (g.length) o.tags = g; else delete o.tags; return o; });
    const P = new Set([...l.map(t => t.p), ...(p ? [p] : [])]); if (p && short(next, P) > short(old, P)) return say('Hi ha una venda o un traspàs que es quedaria sense prou participacions. Tria també les compres d\'aquell fons.');
    const was = new Map(l.map(t => [t.id, t])); db.txs = next; view.pick = null; changed(l.length === 1 ? '1 moviment canviat' : `${l.length} moviments canviats`, () => { db.txs = db.txs.map(t => was.get(t.id) || t); changed(); });
  };
}
