// Only immutable quiz assets are cached. Code and room state always bypass this worker.
const cacheName='gorbil-media-v1'
const base=new URL('media-v1/',self.registration.scope).href
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||req.destination!=='image'||!req.url.startsWith(base))return
 event.respondWith((async()=>{
  let cache
  try{
   cache=await caches.open(cacheName)
   const hit=await cache.match(req)
   if(hit)return hit
  }catch{}
  const response=await fetch(req)
  if(cache&&response.ok&&response.headers.get('content-type')?.startsWith('image/')){
   const copy=response.clone()
   try{await cache.put(req,copy)}catch{}
  }
  return response
 })())
})
