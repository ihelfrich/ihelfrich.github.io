import {offlineBundle} from '../../../../scripts/econ-practice/offline-bundle.mjs';
export function getStaticPaths(){return [{params:{code:offlineBundle().hash}}];}
export function GET(){return new Response(offlineBundle().code,{headers:{'Content-Type':'application/javascript'}});}
