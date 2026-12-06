// The downloadable app uses one self-contained script so its shell can be saved atomically.
import {buildSync} from 'esbuild';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
let output;
export function offlineBundle(){
 if(!output){
  const entry=resolve('src/scripts/practice/offline.mjs');
  const code=buildSync({entryPoints:[entry],bundle:true,write:false,minify:true,format:'iife',platform:'browser',target:'es2022'}).outputFiles[0].text;
  const hash=createHash('sha256').update(code).digest('hex').slice(0,20);
  output={code,hash,url:'/economics-practice/offline-assets/'+hash+'.js'};
 }
 return output;
}
