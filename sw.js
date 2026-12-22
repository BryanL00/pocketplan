const cacheName='netmonth-shell-v4'
const files=['./vault.js','./extras.mjs','./upgrades.css','./ocr/tesseract.min.js','./ocr/worker.min.js','./ocr/tesseract-core-lstm.wasm.js','./ocr/eng.traineddata.gz','./','./index.html','./app.js','./math.mjs','./icons.js','./style.css','./dm.woff2','./logo.svg','./flow.svg','./netmonth-180.png','./netmonth-192.png','./netmonth-512.png','./manifest.webmanifest']
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(f=>new Request(f,{cache:'reload'})))))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()) if(name.startsWith('netmonth-shell-')&&name!==cacheName) await caches.delete(name)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope)) return
  event.respondWith(caches.open(cacheName).then(async c=>(await c.match(event.request,{ignoreSearch:true}))||fetch(event.request)))
})
