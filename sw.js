import { loadMirror, refresh, db, MIRROR } from './store.js';
import { reset } from './calc.js';
import { iso } from './core.js';
import { compose } from './notify.js';

const C = 'proinvest-51', FILES = ['./', 'index.html', 'app.css', 'app.js', 'ui.js', 'toolsui.js', 'comptes.js', 'extres.js', 'brokers.js', 'diari.js', 'mapa.js', 'renda.js', 'pagaments.js', 'futur.js', 'mira.js', 'full.js', 'qr.js', 'tools.js', 'statement.js', 'files.js', 'notify.js', 'lock.js', 'ocr.js', 'core.js', 'store.js', 'calc.js', 'push.js', 'sync.js', 'chart.js', 'scale.js', 'big.js', 'format.js', 'config.js', 'manifest.webmanifest', 'fonts/instrument-sans-latin-wght-normal.woff2', 'icons/icon-192.png'];
// 'reload' evita que la memòria cau del navegador barregi fitxers de dues versions.
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('proinvest-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Els fitxers de l'app surten de la versió instal·lada: obre a l'instant i també sense connexió. La resta, de la xarxa.
self.addEventListener('fetch', e => { const u = new URL(e.request.url);
  // Fitxer rebut del menú Comparteix: es deixa al dispositiu i l'app el recull en obrir-se.
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/comparteix')) return e.respondWith((async () => {
    try { const f = (await e.request.formData()).get('fitxer'); if (f?.size) await (await caches.open(MIRROR)).put('/compartit', new Response(f)); } catch { /* l'app avisarà que no ha arribat */ }
    return Response.redirect('./?compartit', 303);
  })());
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(u.pathname.includes('/ocr/') ? 'lector-1' : C), nav = e.request.mode === 'navigate' && !u.pathname.endsWith('.apk'), hit = await c.match(nav ? 'index.html' : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && !u.pathname.endsWith('.apk')) c.put(e.request, r.clone()); return r;
  })()); });

// Avís diari: arriba buit i el balanç es calcula aquí, amb les dades del dispositiu.
async function notice() {
  let title = 'ProInversió', body = 'Obre l\'app per veure el balanç d\'avui.';
  try {
    await loadMirror(); await refresh(Object.keys(db.funds)); reset(); ({ title, body } = await compose(iso(new Date())));
  } catch { /* sempre s'ha de mostrar alguna notificació */ }
  return self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'balanc', lang: 'ca' });
}
self.addEventListener('push', e => e.waitUntil(notice()));
self.addEventListener('notificationclick', e => { e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => w[0] ? w[0].focus() : self.clients.openWindow('./'))); });
