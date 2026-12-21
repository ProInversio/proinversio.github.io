import { loadMirror, refresh, db } from './store.js';
import { reset } from './calc.js';
import { iso } from './core.js';
import { compose } from './notify.js';

const C = 'proinvest-3', FILES = ['./', 'index.html', 'app.css', 'app.js', 'ui.js', 'toolsui.js', 'tools.js', 'files.js', 'notify.js', 'lock.js', 'ocr.js', 'core.js', 'store.js', 'calc.js', 'push.js', 'sync.js', 'chart.js', 'format.js', 'config.js', 'manifest.webmanifest', 'fonts/instrument-sans-latin-wght-normal.woff2', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('proinvest-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Xarxa primer (així les versions noves arriben soles) i memòria cau sense connexió.
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))); });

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
