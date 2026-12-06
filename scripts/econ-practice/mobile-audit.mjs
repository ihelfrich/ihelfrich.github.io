import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {chromium} from 'playwright-core';
import lighthouse from 'lighthouse';
import {launch,Launcher} from 'chrome-launcher';
import {issueCredential} from '../../services/econ-response/auth.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';
import {serveEconomics} from '../../tests/helpers/serve-econ-practice.mjs';

const file=process.argv[2],mode=process.argv[3]??'all';
const server=await serveEconomics({INSTRUCTOR_SUBJECT_HASHES:'audit-instructor',CLASS_TUTOR_SUBJECT_HASHES:'audit-instructor'}),report={runAt:new Date().toISOString(),accessibility:[]};
const browserPath=process.env.HG_CHROME??Launcher.getInstallations()[0];
let browser,chrome;
try{
 if(mode!=='axe'){
  chrome=await launch({chromePath:browserPath,chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage']});
  const {lhr}=await lighthouse(server.base+'/economics-practice/?course=ap-macro',{port:chrome.port,output:'json',onlyCategories:['performance','accessibility','best-practices','seo'],logLevel:'error'});
  report.lighthouse={version:lhr.lighthouseVersion,scores:Object.fromEntries(Object.entries(lhr.categories).map(([k,v])=>[k,Math.round(100*v.score)])),metrics:Object.fromEntries(['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift'].map(k=>[k,lhr.audits[k].numericValue])),remaining:Object.values(lhr.audits).filter(a=>a.score!==null&&a.score<.95&&['binary','numeric'].includes(a.scoreDisplayMode)).map(a=>({id:a.id,title:a.title,value:a.displayValue}))};
  await chrome.kill();chrome=null;
 }
 if(mode!=='lighthouse'){
  browser=await chromium.launch({executablePath:browserPath});
  const timingContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2});
  const phone=await timingContext.newPage(),cdp=await timingContext.newCDPSession(phone);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:1600000/8,uploadThroughput:750000/8});
  await phone.addInitScript(()=>{document.addEventListener('click',e=>{if(e.target?.id==='start')performance.mark('consented-start');},true);});
  await phone.goto(server.base+'/economics-practice/?course=ap-macro&unit=3',{waitUntil:'domcontentloaded'});
  await phone.locator('#consent').check();await phone.locator('#start').click();
  await phone.waitForFunction(()=>document.activeElement?.id==='question-heading'&&!document.querySelector('#question-panel').hidden&&!!document.querySelector('#answer-options input,#answer-options select'));
  report.firstQuestion=await phone.evaluate(()=>({fromNavigationMs:Math.round(performance.now()),fromConsentedStartMs:Math.round(performance.now()-performance.getEntriesByName('consented-start').at(-1).startTime),cpuSlowdown:4,latencyMs:100,downloadKbps:1600,uploadKbps:750}));
  await timingContext.close();
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const require=createRequire(import.meta.url),axe=require.resolve('axe-core/axe.min.js');
  async function audit(label){
   await page.addScriptTag({path:axe});
   const result=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}}));
   report.accessibility.push({page:label,violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,reason:n.failureSummary}))}))});
  }
  for(const route of ['','ap-macro/','ap-micro/','ap-micro/?model=welfare','curriculum/','ap-macro/unit-1/','ap-macro/unit-2/','ap-macro/unit-3/','ap-macro/unit-4/','ap-macro/unit-5/','ap-macro/unit-6/','graphs/','exams/','free-response/','progress/','mistakes/','review/','offline/','classes/','privacy/','ap-macro/packets/3/','teacher/items/','instructor/']){
   await page.goto(server.base+'/economics-practice/'+route);await audit(route||'hub');
  }
  await page.goto(server.base+'/economics-practice/ap-macro/unit-3/');
  const lesson=await page.locator('a[href*="/lessons/"]').first().getAttribute('href');await page.goto(new URL(lesson,server.base).href);await audit('worked lesson');
  await page.goto(server.base+'/economics-practice/?course=ap-macro&unit=3');await page.locator('#consent').check();await page.locator('#start').click();await page.locator('#question-heading').waitFor();await audit('active practice question');
  await page.getByText('Report a question issue',{exact:true}).click();
  await page.getByRole('button',{name:'Flag for review'}).click();await page.getByText('Flag saved for the editor.',{exact:true}).waitFor();
  await page.locator('#finish').click();await page.locator('#report-heading').waitFor();await audit('completed session');
  await page.goto(server.base+'/economics-practice/?course=ap-macro&unit=3');
  await page.locator('#mode').selectOption('assessment');await page.locator('#consent').check();await page.locator('#start').click();await page.locator('#question-heading').waitFor();
  await audit('active diagnostic');await page.locator('#skip').click();await page.waitForFunction(()=>document.getElementById('question-meta').textContent.includes('Question 2'));await audit('diagnostic after skipping');
  const owner=crypto.randomUUID(),now=new Date().toISOString();
  await server.db.prepare("INSERT INTO participants(id,created_at,identity_kind,identity_subject_hash,verified_email,consent_version,consent_at) VALUES(?,?,'account','audit-instructor','instructor@example.test',?,?)").bind(owner,now,CONSENT_VERSION,now).run();
  const profile={participantId:owner,identityKind:'account',...await issueCredential({DB:server.db},owner,'account')};
  await page.addInitScript(p=>localStorage.setItem('econ-profile-v1',JSON.stringify(p)),profile);
  await page.goto(server.base+'/economics-practice/classes/');
  await page.getByText('Create a class',{exact:true}).click();await page.locator('#class-name').fill('Audit seminar');
  await page.getByRole('button',{name:'Create class',exact:true}).click();await page.locator('#class-dashboard').waitFor();
  await page.getByText('Assign practice or a timed quiz',{exact:true}).click();await audit('authenticated class dashboard and assignment form');
  await page.goto(server.base+'/economics-practice/teacher/items/');await page.locator('#quality-list summary').first().waitFor();
  await page.locator('#quality-list summary').first().click();await audit('authenticated editorial report');

 }
}finally{await browser?.close();await chrome?.kill();await server.close();if(file)writeFileSync(file,JSON.stringify(report,null,2)+'\n');}
const errors=report.accessibility.filter(a=>a.violations.length);
console.log(JSON.stringify({scores:report.lighthouse?.scores,firstQuestion:report.firstQuestion,violations:errors.map(a=>[a.page,a.violations.map(v=>v.id)])}));
if(errors.length||(report.firstQuestion?.fromConsentedStartMs??0)>=2000||(report.firstQuestion?.fromNavigationMs??0)>=2000||Object.values(report.lighthouse?.scores??{}).some(s=>s<95))process.exitCode=1;
