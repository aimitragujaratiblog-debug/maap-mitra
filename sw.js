// Offline ચલાવવા માટે (PWA). નવું version મૂકો ત્યારે CACHE નું નામ બદલો.
const CACHE = 'maap-mitra-v3';
const ASSETS = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/app.js', 'js/ar.js', 'js/photo.js', 'js/i18n.js', 'js/units.js', 'js/geometry.js',
  'js/storage.js', 'js/diagram.js', 'js/ui.js', 'js/image.js', 'lib/three.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// પહેલા internet પરથી નવી ફાઇલ લાવો (જેથી સુધારા તરત મળે); internet ન હોય તો cache માંથી
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('.apk')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
