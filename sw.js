const cache='stab-lab-v006'
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['./','index.html','engine.js','motion.js','detail.js','ui.js','loupe.js','manifest.json'].map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 if(e.request.method==='GET'&&e.request.cache!=='no-store'&&e.request.url.startsWith(self.registration.scope))
 e.respondWith(caches.open(cache).then(async c=>await c.match(e.request)||fetch(e.request)))
}
