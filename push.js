// Avís diari: alta i baixa de les notificacions.
import { db, save, api } from './store.js';
const sub = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
export async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return { no: 'Aquest navegador no permet avisos. A l\'iPhone, primer has d\'afegir l\'app a la pantalla d\'inici.' };
  if (Notification.permission === 'denied') return { no: 'Les notificacions estan bloquejades. Activa-les a la configuració del navegador per a aquesta web.' };
  const s = await sub(); return { on: !!s && db.ui.push != null, hour: db.ui.push };
}
export async function enablePush(hour, freq) {
  if (await Notification.requestPermission() !== 'granted') throw Error('Cal que permetis les notificacions.');
  const reg = await navigator.serviceWorker.ready, { key } = await api('key', {}).catch(() => { throw Error('El servei d\'avisos no respon ara mateix.'); });
  const s = await sub() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api('subscribe', {}, { endpoint: s.endpoint, hour, freq }); db.ui.freq = freq; db.ui.push = hour; save();
}
export async function disablePush() {
  const s = await sub(); if (s) { await api('unsubscribe', {}, { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
  delete db.ui.push; save();
}
export async function testPush() { const s = await sub(); await api('test', {}, { endpoint: s?.endpoint }); }
