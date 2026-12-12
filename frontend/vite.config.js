import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss(), {
    name: 'offline-shell',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter(name => name.startsWith('assets/'));
      const version = assets.join('|');
      this.emitFile({type:'asset',fileName:'sw.js',source:`
        const cacheName = 'puncak-shell:' + ${JSON.stringify(version)};
        const paths = ${JSON.stringify(['/index.html', ...assets.map(name=>'/'+name)])};
        self.addEventListener('install', event => event.waitUntil(
          caches.open(cacheName).then(cache=>cache.addAll(paths)).then(()=>self.skipWaiting())));
        self.addEventListener('activate', event => event.waitUntil(
          caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('puncak-shell:')&&key!==cacheName)
          .map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
        self.addEventListener('fetch', event => {
          const url = new URL(event.request.url);
          if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
          if (event.request.mode === 'navigate') {
            event.respondWith(fetch(event.request).catch(()=>caches.open(cacheName).then(cache=>cache.match('/index.html'))));
          } else if (paths.includes(url.pathname)) {
            event.respondWith(caches.open(cacheName).then(cache=>cache.match(url.pathname)).then(hit=>hit||fetch(event.request)));
          }
        });
      `});
    }
  }]
});
