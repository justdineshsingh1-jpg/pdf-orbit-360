const C="nova-a19",SHELL=["./","index.html","nova-intelligence.js","nova-voice-engine.js","nova-avatar-director.js","nova-pack.js","manifest.json","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("nova-")&&x!==C&&x!=="nova-libs").map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET")return;
  if(/\/nova-(models|tts)\//.test(u.pathname)) return;   // offline models / TTS files come straight from the Nova APK, never cached here
  if(u.origin===location.origin&&/\/(lib|avatars)\//.test(u.pathname)){ e.respondWith(caches.open("nova-libs").then(c=>c.match(e.request).then(h=>h||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r;})))); return; }
  if(u.origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:"no-cache"}).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request)));});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(clients.matchAll({type:"window"}).then(w=>w.length?w[0].focus():clients.openWindow("./")));});
