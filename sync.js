// Sincronització entre dispositius: les dades viatgen i es desen xifrades amb un codi que només tens tu.
import { db, save, snapshot, adopt, api, hooks, GUEST } from './store.js';
import { mergeStates } from './core.js';
export const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const sha = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
const id = async c => b64(await sha('proinvest-id:' + c));
const key = async c => crypto.subtle.importKey('raw', await sha('proinvest-key:' + c), 'AES-GCM', false, ['encrypt', 'decrypt']);
export const newCode = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export const validCode = c => /^[\w-]{22}$/.test(c);
let running = null, timer;
/** Baixa, fusiona i puja si cal. Retorna true si han arribat canvis d'un altre dispositiu. */
export function sync() { return running ??= run().finally(() => { running = null; }); }
async function run() {
  const code = db.sync; if (!code) return false;
  const k = await key(code), sid = await id(code), { data } = await api('sync-get', {}, { id: sid }), mine = snapshot();
  let next = mine, theirs = null;
  if (data) {
    const [iv, body] = data.split('.').map(un);
    theirs = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, body))); next = mergeStates(mine, theirs);
  }
  const norm = o => JSON.stringify(Object.entries(o.st).sort()), incoming = norm(next) !== norm(mine);
  if (incoming) adopt(next);
  if (!theirs || norm(next) !== norm(theirs)) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(next)));
    await api('sync-put', {}, { id: sid, data: b64(iv) + '.' + b64(body) });
  }
  return incoming;
}
export async function join(code) { if (!validCode(code)) throw Error('El codi no és correcte.'); const old = db.sync; db.sync = code; try { await sync(); } catch (e) { db.sync = old; throw Error('No s\'ha pogut sincronitzar. Revisa la connexió i el codi.'); } save(); }
hooks.saved = () => { if (GUEST || !db.sync || !globalThis.document) return; clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), 4000); };
