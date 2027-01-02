// Only content-addressed, public game assets belong in this cache. Never
// cache HTML, authentication, game API responses, avatars or player state.
const CACHE="iti-immutable-assets-v1";
const PREFIX="iti-immutable-assets-";
const MAX_ASSETS=64;
function assetType(request){
  if(request.method!=="GET"||request.mode==="navigate"||
    request.headers.has("authorization")||request.headers.has("range")||
    ["reload","no-store","no-cache"].includes(request.cache))return "";
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.search)return "";
  if(/^\/_next\/static\/immutable\/chunks\/[A-Za-z0-9._-]+\.js$/.test(url.pathname))return "javascript";
  if(/^\/_next\/static\/immutable\/chunks\/[A-Za-z0-9._-]+\.css$/.test(url.pathname))return "text/css";
  if(url.pathname==="/mascot-vintage-6f6bed43.webp")return "image/webp";
  return "";
}
async function saveAsset(cache,request,response){
  try{
    await cache.put(request,response);
    const keys=await cache.keys();
    await Promise.all(keys.slice(0,Math.max(0,keys.length-MAX_ASSETS)).map(key=>cache.delete(key)));
  }catch{/* A full or unavailable cache must never break gameplay. */}
}
async function getAsset(request,type){
  let cache;
  try{
    cache=await caches.open(CACHE);
    const hit=await cache.match(request);
    if(hit)return {response:hit};
  }catch{/* Fall back to the normal browser network/cache. */}
  const response=await fetch(request);
  const control=response.headers.get("cache-control")||"";
  const content=response.headers.get("content-type")||"";
  const safe=cache&&response.status===200&&response.type==="basic"&&!response.redirected&&
    /\bpublic\b/i.test(control)&&/\bimmutable\b/i.test(control)&&!/(?:private|no-store|no-cache)/i.test(control)&&
    content.toLowerCase().includes(type)&&response.headers.get("vary")!=="*";
  return {response,store:safe?saveAsset(cache,request,response.clone()):undefined};
}
self.addEventListener("install", e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", e=>e.waitUntil((async()=>{
  try{await Promise.all((await caches.keys()).filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));}catch{}
  await self.clients.claim();
})()));
self.addEventListener("fetch", e=>{
  if(e.request.mode==="navigate"){
    e.respondWith(fetch(e.request).catch(()=>new Response(
      '<meta name="viewport" content="width=device-width"><body style="background:#234837;color:ivory;text-align:center;font:20px sans-serif;padding:20vh 8vw"><h1>Ingat Tak Ingat</h1>Reconnect to the internet to return to your table.<p><a style="color:#ffd269" href="/">Try again</a></p>',
      {headers:{"Content-Type":"text/html"}}
    )));
    return;
  }
  const type=assetType(e.request);
  if(!type)return;
  const task=getAsset(e.request,type);
  e.respondWith(task.then(result=>result.response));
  // Return the network response without waiting for disk writes.
  e.waitUntil(task.then(result=>result.store).catch(()=>{}));
});
