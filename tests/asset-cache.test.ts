import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const source=readFileSync("public/sw.js","utf8");
const origin="https://game.example";
const asset="/_next/static/immutable/chunks/example.js";
function setup(){
 const entries=new Map<string,any>(),listeners=new Map<string,(event:any)=>void>();
 const cache={match:async(r:any)=>entries.get(r.url),put:async(r:any,v:any)=>{entries.set(r.url,v)},keys:async()=>[...entries.keys()].map(url=>({url})),delete:async(r:any)=>entries.delete(r.url)};
 let network=0,failCache=false,control="public, max-age=31536000, immutable",content="application/javascript",status=200;
 const response=()=>({status,type:"basic",redirected:false,headers:new Headers({"cache-control":control,"content-type":content}),clone:response});
 const deleted:string[]=[];
 runInNewContext(source,{URL,Response,caches:{open:async()=>{if(failCache)throw Error("quota");return cache},keys:async()=>["iti-immutable-assets-v0","iti-immutable-assets-v1","other-app"],delete:async(k:string)=>{deleted.push(k)}},fetch:async()=>{network++;return response()},self:{location:{origin},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(k:string,fn:(event:any)=>void)=>listeners.set(k,fn)}});
 const dispatch=async(path:string,options:Record<string,any>={})=>{
  let answer:Promise<any>|undefined;const background:Promise<any>[]=[];
  listeners.get("fetch")!({request:{url:path.startsWith("http")?path:origin+path,method:"GET",mode:"cors",cache:"default",headers:new Headers(),...options},respondWith:(p:Promise<any>)=>answer=p,waitUntil:(p:Promise<any>)=>background.push(p)});
  if(!answer)return false;
  await answer;await Promise.all(background);return true;
 };
 return {entries,dispatch,deleted,network:()=>network,configure:(c:string,t="application/javascript",s=200)=>{control=c;content=t;status=s},failCache:()=>{failCache=true},activate:async()=>{const waits:Promise<any>[]=[];listeners.get("activate")!({waitUntil:(p:Promise<any>)=>waits.push(p)});await Promise.all(waits)}};
}
test("public immutable chunks are fetched once, with no install-time downloads",async()=>{
 const s=setup();assert.equal(s.network(),0);assert.equal(await s.dispatch(asset),true);
 assert.equal(s.network(),1);assert.equal(s.entries.size,1);
 assert.equal(await s.dispatch(asset),true);assert.equal(s.network(),1);
 await s.activate();assert.deepEqual(s.deleted,["iti-immutable-assets-v0"]);
});
test("never intercept private state, cross-origin resources, requests with auth, range or forced reload",async()=>{
 const s=setup();
 for(const p of ["/api/game","/api/version","/api/avatar","/","/collection/v2/example.webp",asset+"?v=2","https://another.example"+asset])assert.equal(await s.dispatch(p),false);
 for(const options of [{method:"POST"},{cache:"reload"},{cache:"no-store"},{headers:new Headers({authorization:"Bearer fake"})},{headers:new Headers({range:"bytes=0-10"})}])assert.equal(await s.dispatch(asset,options),false);
 assert.equal(s.entries.size,0);assert.equal(s.network(),0);
 assert.equal(await s.dispatch("/",{mode:"navigate"}),true);assert.equal(s.entries.size,0);
});
test("only correct public immutable responses enter a bounded cache; cache failure uses network",async()=>{
 const s=setup();
 for(const [c,t,code] of [["private, no-store","application/javascript",200],["public, immutable","text/html",200],["public, immutable","application/javascript",404]] as const){
  s.configure(c,t,code);await s.dispatch(asset);assert.equal(s.entries.size,0);
 }
 s.configure("public, immutable");
 for(let i=0;i<70;i++)await s.dispatch("/_next/static/immutable/chunks/"+i+".js");
 assert.equal(s.entries.size,64);
 assert.ok(!s.entries.has(origin+"/_next/static/immutable/chunks/0.js"));
 s.failCache();assert.equal(await s.dispatch(asset),true);
});
