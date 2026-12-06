import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import {createLocalDB} from '../../services/econ-response/local-db.mjs';
import worker from '../../services/econ-response/worker.mjs';
import {serve} from './serve-dist.mjs';

// Exercise the compiled site's actual network and service-worker requests with an isolated receipt ledger.
export async function serveEconomics(environment={}){
 const staticSite=await serve(),db=createLocalDB();
 const migrations=new URL('../../services/econ-response/migrations/',import.meta.url);
 for(const name of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'));
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   if(url.pathname.startsWith('/local-api/')){
    const chunks=[];for await(const part of req)chunks.push(part);
    const response=await worker.fetch(new Request('http://localhost'+url.pathname.slice(10)+url.search,{
     headers:req.headers,method:req.method,...(chunks.length?{body:Buffer.concat(chunks)}:{})
    }),{...environment,DB:db,ALLOWED_ORIGINS:'http://127.0.0.1:'+server.address().port});
    res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());return;
   }
   const response=await fetch(staticSite.base+url.pathname+url.search);
   let bytes=Buffer.from(await response.arrayBuffer());const type=response.headers.get('Content-Type');
   if(type?.startsWith('text/html'))bytes=Buffer.from(bytes.toString().replace(/data-api(?:="[^"]*")?/g,'data-api="/local-api"'));
   res.writeHead(response.status,{'Content-Type':type??'application/octet-stream'}).end(bytes);
  }catch(e){res.writeHead(500).end(String(e));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {base:'http://127.0.0.1:'+server.address().port,db,close:async()=>{
  await Promise.all([server,staticSite.server].map(s=>new Promise(resolve=>{s.close(resolve);s.closeAllConnections();})));db.close();
 }};
}
