// Connexió amb un full de càlcul: una còpia xifrada del que tens i dels moviments, que el servei només obre quan el full la demana amb el seu codi.
import { db, cache, save, api, GUEST, hooks, HOUSE } from './store.js';
import { b64, sha, sync, newCode } from './sync.js';
import { PRICE_API } from './config.js';
import { EPS, sortTx } from './core.js';
import { houseAt } from './tools.js';
import { summary, fund, fxAt, costsOf, divsOf } from './calc.js';
import { esc } from './format.js';
import { $, today, show, toast, say, TYPE } from './ui.js';
const conf = () => db.prefs.find(x => x.id === 'full');
const setConf = o => { db.prefs = [...db.prefs.filter(x => x.id !== 'full'), ...(o ? [o] : [])]; };
async function put(code, o) {
  const k = await crypto.subtle.importKey('raw', await sha('proinvest-full-key:' + code), 'AES-GCM', false, ['encrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(o)));
  await api('sync-put', {}, { id: b64(await sha('proinvest-full-id:' + code)), data: b64(iv) + '.' + b64(body) });
}
const r2 = x => +x.toFixed(2), r8 = x => +x.toFixed(8);
/** El que rep el full: posicions i moviments, en euros, i els comptes d'estalvi, el valor de la casa i els préstecs si no s'han tret. Sense notes ni etiquetes. */
export function rows(day = today()) {
  const funds = [], txs = [];
  for (const p of db.ports) {
    const mine = db.txs.filter(t => t.p === p.id), S = summary(mine, day);
    for (const f in S.funds) { const x = S.funds[f], c = fund(f); if (x.n > EPS) funds.push({ port: p.name, pension: !!p.pension, name: c.name, isin: c.isin || '', symbol: c.symbol || '', ccy: c.ccy, n: r8(x.n), cost: r2(x.cost), ...(c.manualOnly && { manual: true }), px: x.px, d: x.d || '', fx: fxAt(c.ccy, day) }); }
    for (const t of sortTx(mine)) {
      const fee = t.fee || 0, c = fund(t.f), op = t.t === 'buy' ? t.open ? 'Posició inicial' : t.basis != null ? 'Traspàs d\'entrada' : TYPE.buy : TYPE[t.t];
      txs.push([t.d, p.name, op, c.name, t.to ? fund(t.to.f).name : '', r8(t.n), t.px, c.ccy, r2(t.n * t.px * (t.fx || 1) + (t.t === 'sell' ? -fee : fee))]);
    }
    for (const x of divsOf(mine, day)) txs.push([x.d, p.name, 'Dividend', fund(x.f).name, '', '', '', 'EUR', r2(x.eur)]);
    for (const x of costsOf(mine, day)) txs.push([x.d, p.name, 'Comissió', x.name || '', '', '', '', 'EUR', r2(x.eur)]);
  }
  // Dels comptes hi van els saldos amb les seves condicions: el servei hi suma els interessos fins al dia que el full els demana.
  const accounts = conf()?.accounts !== false ? db.accounts.filter(a => a.kind !== HOUSE).map(a => ({ name: a.name, rate: a.rate || 0, how: a.rate ? a.how || 'TAE' : '', bal: a.bal })) : null;
  const houses = conf()?.home !== false ? db.accounts.filter(a => a.kind === HOUSE) : [], home = houses.length ? r2(houses.reduce((s, a) => s + houseAt(a.bal, cache._ipv?.p, day), 0)) : null;
  // Com els comptes: hi van les condicions i el servei calcula què en queda el dia que el full ho demana.
  const loans = conf()?.loans !== false && db.loans.length ? db.loans.map(l => ({ name: l.name, rate: l.rate || 0, pay: l.pay, day: l.day, bal: l.bal, ...(l.was && { was: l.was }), ...(l.extra?.length && { extra: l.extra.map(e => ({ d: e.d })) }) })) : null;
  return { v: 1, funds, txs: txs.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0), ...(accounts && { accounts }), ...(home != null && { home }), ...(loans && { loans }) };
}
// Els preus canvien cada dia i el servei ja els busca: només compta si han canviat les posicions o els moviments.
const digest = async o => b64(await sha(JSON.stringify([o.funds.map(({ px, d, fx, ...x }) => x), o.txs, ...(o.accounts ? [o.accounts] : []), ...(o.home != null ? [o.home] : []), ...(o.loans ? [o.loans] : [])]))).slice(0, 16);
let timer, busy = false;
/** Puja les dades si han canviat. Amb la sincronització activada, primer recull el que s'ha fet als altres dispositius. */
export async function feed(force) {
  if (GUEST || !conf() || busy) return; busy = true;
  try {
    if (db.sync) await sync(); const c = conf(); if (!c) return;
    const o = rows(), h = await digest(o); if (!force && db.ui.full === c.code + h) return;
    await put(c.code, { ...o, at: Date.now() }); db.ui.full = c.code + h; save();
  } finally { busy = false; }
}
if (!GUEST && globalThis.document) { const saved = hooks.saved; hooks.saved = () => { saved?.(); if (conf()) { clearTimeout(timer); timer = setTimeout(() => feed().catch(() => {}), 7000); } }; }

export function feedSheet() {
  const c = conf(), url = c && `${PRICE_API}/full?k=${c.code}`;
  show('Connecta un full de càlcul', c ? `<p class="note" style="margin-top:0">Enganxa aquest enllaç al teu full. Cada canvi que facis aquí s'hi envia sol i el full el recull en menys d'una hora.</p><label>Enllaç<input id="fu" readonly value="${esc(url)}"></label>
      <label class="check"><input type="checkbox" id="fa" ${c.accounts === false ? '' : 'checked'}>Envia-hi també els comptes d'estalvi</label>${db.accounts.some(a => a.kind === HOUSE) ? `
      <label class="check"><input type="checkbox" id="fh" ${c.home === false ? '' : 'checked'}>Envia-hi també el valor de la casa</label>` : ''}${db.loans.length ? `
      <label class="check"><input type="checkbox" id="fl" ${c.loans === false ? '' : 'checked'}>Envia-hi també els préstecs</label>` : ''}
      <p class="note">És com una contrasenya: qui el tingui pot veure tot el que s'hi envia. No comparteixis el full amb ningú que no els hagi de veure.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p" id="fc">Copia l'enllaç</button><button class="btn" id="fs">Envia-ho ara</button><button class="btn d" id="fx">Desconnecta</button></div>`
    : `<p class="note" style="margin-top:0">El full rebrà cada fons, amb les participacions, el cost i el valor d'avui, tots els moviments, el saldo dels comptes d'estalvi, el valor de la casa i els préstecs. Els comptes, la casa i els préstecs els pots treure després. No hi van les notes.</p><p class="note">Les dades es desen xifrades. El servei les obre un moment cada cop que el full les demana amb el teu enllaç, i no en desa cap còpia sense xifrar.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn p" id="fn">Crea l'enllaç</button></div>`);
  const no = 'No s\'ha pogut enviar. Revisa la connexió i torna-ho a provar.';
  if (!c) { $('#fn').onclick = async e => { e.target.disabled = true; setConf({ id: 'full', code: newCode() }); try { await feed(true); feedSheet(); toast('Enllaç creat'); } catch { setConf(); e.target.disabled = false; say(no); } }; return; }
  $('#fc').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Enllaç copiat'); } catch { $('#fu').select(); } };
  for (const [id, k, yes, no2] of [['#fa', 'accounts', 'Comptes enviats', 'Els comptes ja no s\'envien'], ['#fh', 'home', 'Casa enviada', 'La casa ja no s\'envia'], ['#fl', 'loans', 'Préstecs enviats', 'Els préstecs ja no s\'envien']]) if (id === '#fa' || $(id)) $(id).onchange = async e => {
    const b = e.target, set = v => setConf({ ...conf(), [k]: v }), v = b.checked; b.disabled = true; set(v);
    try { await feed(true); toast(v ? yes : no2); } catch { set(!v); b.checked = !v; say(no); } b.disabled = false;
  };
  $('#fs').onclick = async e => { e.target.disabled = true; try { await feed(true); toast('Enviat'); } catch { say(no); } e.target.disabled = false; };
  $('#fx').onclick = async e => {
    const b = e.target; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Segur? El full es quedarà sense dades'; return; } b.disabled = true;
    try { await put(c.code, { v: 1, off: 1 }); } catch { b.disabled = false; return say(no); }
    clearTimeout(timer); setConf(); delete db.ui.full; save(); feedSheet(); toast('Desconnectat');
  };
}
