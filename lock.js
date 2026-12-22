// Bloqueig de pantalla amb l'empremta del dispositiu. Amaga l'app; les dades no es xifren.
import { $, sheet, toast } from './ui.js';
import { MIRROR } from './store.js';
const K = 'proinvest:lock', rnd = n => crypto.getRandomValues(new Uint8Array(n));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const locked = () => !!localStorage.getItem(K);
export const canLock = async () => { try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
export async function setLock() {
  const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'ProInversió' }, user: { id: rnd(16), name: 'ProInversió', displayName: 'ProInversió' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
  localStorage.setItem(K, b64(c.rawId));
}
const check = () => navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: un(localStorage.getItem(K)), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
export async function dropLock() { await check(); localStorage.removeItem(K); }
let open = null, waiting = [];
/** Espera que es desbloquegi l'app, si ho està. */
export const unlocked = () => open ? new Promise(r => waiting.push(r)) : Promise.resolve();
/** Tapa l'app fins que es desbloqueja. */
export function guard() {
  if (!locked() || open) return; sheet.close();
  open = document.createElement('div'); open.id = 'lock'; open.innerHTML = `<h1>ProInversió</h1><button class="btn p" id="lo">Desbloqueja</button><p class="note" id="lm" role="alert"></p><button class="btn" id="lw">No puc desbloquejar-la</button>`;
  document.body.append(open); document.body.classList.add('locked');
  const go = async () => { try { await check(); open.remove(); open = null; document.body.classList.remove('locked'); waiting.splice(0).forEach(r => r()); } catch { const m = $('#lm'); if (m) m.textContent = 'No s\'ha pogut comprovar. Torna-ho a provar.'; } };
  $('#lo').onclick = go; go();
  $('#lw').onclick = async e => { if (!e.target.dataset.ok) { e.target.dataset.ok = 1; e.target.textContent = 'Esborra les dades d\'aquest dispositiu'; $('#lm').textContent = 'L\'única sortida és esborrar les dades d\'aquí i començar de nou. Si tens una còpia o la sincronització en un altre dispositiu, les podràs recuperar. No es pot desfer.'; return; }
    for (const k of Object.keys(localStorage)) if (k.startsWith('proinvest:')) localStorage.removeItem(k); await caches.delete(MIRROR); location.reload(); };
}
let left = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > 5 * 6e4) guard(); });
export async function lockPanel(box) {
  const draw = async () => {
    box.innerHTML = locked() ? '<p class="note">Activat. Torna a demanar-la quan fa 5 minuts que no fas servir l\'app.</p><div class="acts"><button class="btn d" id="lk">Desactiva</button></div>'
      : await canLock() ? '<p class="note">Demana l\'empremta, la cara o el PIN del mòbil en obrir l\'app. Tapa la pantalla, però no xifra les dades.</p><div class="acts"><button class="btn p" id="lk">Activa</button></div>' : '<p class="note">Aquest dispositiu o navegador no ho permet.</p>';
    const b = $('#lk', box); if (b) b.onclick = async () => { try { await (locked() ? dropLock() : setLock()); toast(locked() ? 'Bloqueig activat' : 'Bloqueig desactivat'); draw(); } catch { toast('No s\'ha pogut comprovar'); } };
  }; await draw();
}
