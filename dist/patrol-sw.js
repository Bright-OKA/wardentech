// Only cache the application shell and local OCR assets. Never store API traffic.
const cacheName='wardentech-shell-v1';
function allowed(url){
  return url.origin===self.location.origin && (url.pathname==='/' ||
    /^\/(assets|ocr|src|node_modules\/\.vite\/deps)\//.test(url.pathname) ||
    ['/node_modules/leaflet/dist/leaflet.css','/terminal.svg','/terminal.webmanifest','/index.html','/@vite/client','/@react-refresh','/node_modules/vite/dist/client/env.mjs'].includes(url.pathname));
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
  if(!Array.isArray(e.data?.urls))return;
  e.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    const urls=[...new Set(e.data.urls)].filter(s=>allowed(new URL(s,self.location.origin)));
    await Promise.all(urls.map(async s=>{
      const res=await fetch(s,{cache:'no-cache'});
      if(!res.ok||res.redirected)throw Error('Unavailable offline resource');
      await cache.put(s,res);
    }));
    e.ports[0]?.postMessage('ready');
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||!allowed(new URL(req.url)))return;
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try{
      const res=await fetch(req);
      if(res.ok&&!res.redirected)await cache.put(req,res.clone()).catch(()=>{});
      return res;
    }catch{
      return await cache.match(req,{ignoreVary:true}) || (req.mode==='navigate'&&await cache.match('/',{ignoreVary:true})) || Response.error();
    }
  })());
});
