// Carteres compartides només per mirar: una còpia xifrada de les que tries, amb un codi diferent del de la sincronització.
import { db, save, api, GUEST, blank, hooks } from './store.js';
import { b64, un, sha, newCode } from './sync.js';
import { iso } from './core.js';
import { summary } from './calc.js';
import { esc, date } from './format.js';
import { $, $$, sheet, today, show, toast } from './ui.js';
import { qrSvg } from './qr.js';
const TE = new TextEncoder();
const key = async c => crypto.subtle.importKey('raw', await sha('proinvest-mira-key:' + c), 'AES-GCM', false, ['encrypt', 'decrypt']);
const idOf = async c => b64(await sha('proinvest-mira-id:' + c));
async function put(code, o) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(code), TE.encode(JSON.stringify(o)));
  await api('sync-put', {}, { id: await idOf(code), data: b64(iv) + '.' + b64(body) });
}
/**
 * El que es comparteix: moviments, comissions i dividends de les carteres triades, sense notes ni etiquetes.
 * Amb `pct`, les quantitats es canvien per unes que sumen 1.000 € i no se'n pot treure l'import real.
 */
export function shared(o = db, s = db.share, day = today()) {
  const P = new Set(s.ports), cut = l => l.filter(x => P.has(x.p)), src = cut(o.txs), v = s.pct ? summary(src, day).value : 0, k = v > 0 ? 1000 / v : 1;
  const r = x => +(x * k).toFixed(8), used = new Set(src.flatMap(t => [t.f, t.to?.f]).filter(Boolean));
  const pick = (x, keys) => Object.fromEntries(keys.filter(n => x[n] != null).map(n => [n, x[n]]));
  return {
    v: 1, who: s.who || '', pct: !!s.pct, ports: o.ports.filter(p => P.has(p.id)).map(p => pick(p, ['id', 'name', 'pension', 'prev', 'ccy'])),
    funds: Object.fromEntries([...used].map(f => [f, pick(o.funds[f], ['name', 'isin', 'symbol', 'ccy', 'own', 'bench', 'ter'])])),
    txs: src.map(t => ({ ...pick(t, ['id', 'p', 'f', 'd', 't', 'px', 'fx', 'open']), n: r(t.n), ...(t.fee && { fee: r(t.fee) }), ...(t.to && { to: { ...t.to, n: r(t.to.n) } }) })),
    costs: cut(o.costs).map(c => ({ ...pick(c, ['id', 'p', 'd', 'name']), eur: r(c.eur) })),
    divs: cut(o.divs).map(x => ({ ...pick(x, ['id', 'p', 'f', 'd']), eur: r(x.eur), ...(x.tax && { tax: r(x.tax) }) }))
  };
}
let timer, busy = false;
const digest = async o => b64(await sha(JSON.stringify(o))).slice(0, 16);
/** Puja la còpia si ha canviat alguna cosa del que es comparteix. */
export async function publish(force) {
  const s = db.share; if (GUEST || !s || busy) return; busy = true;
  try {
    // La mida de «només percentatges» depèn dels preus d'avui: per saber si hi ha canvis es miren les dades de debò.
    const h = await digest(shared(db, { ...s, pct: false })); if (!force && h === s.h) return;
    await put(s.code, { ...shared(), at: Date.now() }); if (db.share?.code === s.code) { db.share = { ...db.share, h }; save(); }
  } finally { busy = false; }
}
if (!GUEST && globalThis.document) {
  const saved = hooks.saved; hooks.saved = () => { saved?.(); if (db.share) { clearTimeout(timer); timer = setTimeout(() => publish().catch(() => {}), 6000); } };
}

export function shareSheet() {
  const s = db.share, url = s && `${location.origin}${location.pathname}#mira=${s.code}`, err = m => { const e = $('.err', sheet); e.hidden = false; e.textContent = m; };
  show('Comparteix una cartera', `<p class="note" style="margin-top:0">Per a la parella o la família: obren un enllaç i veuen les carteres que triïs, sempre al dia. No poden canviar res, ni veure els comptes, la casa, els préstecs, les notes o les etiquetes.</p>
    <form id="ms"><h2>Què es veu</h2>${db.ports.map(p => `<label class="check"><input type="checkbox" name="p" value="${esc(p.id)}" ${!s || s.ports.includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}<label class="check"><input type="checkbox" name="pct" ${s?.pct ? 'checked' : ''}>Només percentatges, sense els euros</label><label>El teu nom (opcional)<input name="who" maxlength="30" value="${esc(s?.who || '')}"></label>
    <p class="err" role="alert" hidden></p><div class="acts"><button class="btn ${s ? '' : 'p'}">${s ? 'Desa els canvis' : 'Crea l\'enllaç'}</button></div></form>
    ${s ? `<h2 class="sp">L'enllaç</h2><p class="note">Qui el tingui pot veure el que has triat. Envia'l només a qui vulguis.</p><div class="acts"><button class="btn p" id="mc">Comparteix l'enllaç</button><button class="btn" id="mo">Mira com es veu</button></div><div id="qr">${qrSvg(url, 'Codi QR de la cartera compartida')}</div><p class="note">Els canvis s'envien des d'aquest dispositiu. Si importes moviments en un altre, obre l'app aquí perquè es posi al dia.</p><div class="acts"><button class="btn d" id="mx">Deixa de compartir</button></div>` : ''}`);
  $('#ms').onsubmit = async e => {
    e.preventDefault(); const F = e.target, ports = $$('[name=p]:checked', F).map(x => x.value), b = $('button', F); if (!ports.length) return err('Tria almenys una cartera.');
    b.disabled = true; const old = db.share; db.share = { code: s?.code || newCode(), ports, pct: F.elements.pct.checked, who: F.elements.who.value.trim() };
    try { await publish(true); shareSheet(); toast(s ? 'Desat' : 'Ja es pot compartir'); } catch { if (old) db.share = old; else db.share = undefined; err('No s\'ha pogut pujar. Revisa la connexió i torna-ho a provar.'); b.disabled = false; }
  };
  if (!s) return;
  $('#mc').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'ProInversió', url }); else { await navigator.clipboard.writeText(url); toast('Enllaç copiat'); } } catch (x) { if (x.name !== 'AbortError') toast('No s\'ha pogut copiar. Fes servir el codi QR'); } };
  $('#mo').onclick = () => window.open(url, '_blank', 'noopener');
  $('#mx').onclick = async e => {
    const b = e.target; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Segur? L\'enllaç deixarà de funcionar'; return; } b.disabled = true;
    try { await put(s.code, { v: 1, off: 1 }); } catch { b.disabled = false; b.textContent = 'Sense connexió no es pot. Torna-ho a provar'; return; }
    clearTimeout(timer); db.share = undefined; save(); shareSheet(); toast('Ja no es comparteix');
  };
}

/* ---------- Qui ho mira ---------- */
let at = 0, who = '', pct = false;
export const guestBar = () => `<div class="warn" id="gb"><b>${who ? `Cartera de ${esc(who)}` : 'Cartera compartida'}, només per mirar.</b> Últims canvis: ${date(iso(new Date(at)), { day: 'numeric', month: 'long' })}.</div>`;
/** Baixa la cartera compartida. Torna null si ha anat bé, o el motiu si no. */
export async function loadGuest() {
  let o;
  try {
    const { data } = await api('sync-get', {}, { id: await idOf(GUEST) }); if (!data) return 'Aquest enllaç no és correcte o ja no existeix.';
    const [iv, body] = data.split('.').map(un); o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(GUEST), body)));
  } catch { return 'No s\'ha pogut obrir la cartera. Revisa la connexió i torna-ho a provar.'; }
  if (o.off) return 'Aquesta cartera ja no es comparteix.';
  at = o.at || Date.now(); who = o.who || ''; pct = !!o.pct;
  const ui = { ...db.ui, ...(pct && { hide: true }), home: [['inv', 1], ['acc', 0], ['month', 0], ['goals', 0], ['watch', 0]] };
  Object.assign(db, blank(), { ports: o.ports, funds: o.funds, txs: o.txs, costs: o.costs || [], divs: o.divs || [], ui }); return null;
}
/** Botons que canviarien coses: aquí no fan res. */
const EDITS = ['addtx', 'addfor', 'import', 'editfund', 'tx', 'div', 'note', 'notes', 'repeat', 'pick', 'goal', 'rules', 'rule', 'targets', 'newport', 'editport', 'watchnew', 'gold', 'account', 'loan', 'losses', 'backup', 'restore', 'openset', 'bill', 'good', 'work', 'cost', 'pend'];
export const forbidden = b => EDITS.some(k => k in b.dataset) || ['settings', 'add'].includes(b.id) || b.id === 'hide' && pct;
