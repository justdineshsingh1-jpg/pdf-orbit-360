const C="nova-v1";
const CORE=["./","index.html","app.js","manifest.json","lib/th/talkinghead.mjs","lib/th/lipsync-en.mjs","lib/th/lipsync-bn.mjs","lib/th/lipsync-bnx.mjs","lib/th/lipsync-hi.mjs","lib/th/lipsync-as.mjs","lib/th/dynamicbones.mjs","lib/th/retargeter.mjs","lib/th/playback-worklet.js","lib/three/build/three.module.js","lib/three/build/three.core.js","avatars/avaturn.glb"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url); if(u.origin!==location.origin) return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{ if(n.ok){const cp=n.clone(); caches.open(C).then(c=>c.put(e.request,cp));} return n; })));});
