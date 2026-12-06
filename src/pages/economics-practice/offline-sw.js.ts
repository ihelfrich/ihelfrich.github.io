import {offlineBundle} from '../../../scripts/econ-practice/offline-bundle.mjs';
const client=offlineBundle().url;
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export function GET(){
 const shell='/economics-practice/offline/';
 const assets=[shell,client,'/economics-practice/manifest.webmanifest',...['192','512'].map(n=>'/economics-practice/icons/port-'+n+'.png')];
 const digest=createHash('sha256').update(JSON.stringify(assets)).update(readFileSync('src/pages/economics-practice/offline.astro')).update(process.env.PUBLIC_ECON_API_URL??'').digest('hex').slice(0,24);
 return new Response(`
const shell=${JSON.stringify(shell)},assets=${JSON.stringify(assets)},name='econ-download-${digest}';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(name);await cache.addAll(assets.map(path=>new Request(path,{cache:'reload',credentials:'omit'})));await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('econ-download-')&&key!==name)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('Authorization'))return;
 const isShell=url.pathname===shell;
 if(!isShell&&!assets.includes(url.pathname))return;
 event.respondWith((async()=>{const cache=await caches.open(name);return await cache.match(isShell?shell:url.pathname)||fetch(request);})());
});`,{headers:{'Content-Type':'application/javascript'}});
}
