import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serveEconomics} from '../helpers/serve-econ-practice.mjs';
import {issueCredential} from '../../services/econ-response/auth.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';

test('a learner flags a question and the editor reviews and retires its exact version',async t=>{
 const server=await serveEconomics({INSTRUCTOR_SUBJECT_HASHES:'browser-editor'});t.after(()=>server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 const learner=await browser.newPage();await learner.goto(server.base+'/economics-practice/?course=ap-macro');
 await learner.locator('#consent').check();await learner.locator('#start').click();await learner.locator('#question-heading').waitFor();
 await learner.getByText('Report a question issue',{exact:true}).click();await learner.getByLabel(/What should we check/).fill('Check the distinction between a rate and a level.');
 await learner.getByRole('button',{name:'Flag for review'}).click();await learner.getByText('Flag saved for the editor.',{exact:true}).waitFor();
 const id=crypto.randomUUID(),at=new Date().toISOString();await server.db.prepare("INSERT INTO participants(id,created_at,identity_kind,identity_subject_hash,consent_version,consent_at) VALUES(?,?,'account','browser-editor',?,?)").bind(id,at,CONSENT_VERSION,at).run();
 const account={participantId:id,identityKind:'account',...await issueCredential({DB:server.db},id,'account')},editor=await browser.newPage();
 await editor.addInitScript(p=>localStorage.setItem('econ-profile-v1',JSON.stringify(p)),account);
 await editor.goto(server.base+'/economics-practice/teacher/items/');
 await editor.locator('#quality-list details summary').first().click();await editor.getByRole('button',{name:'Read flag notes'}).click();
 await editor.getByText(/Check the distinction between a rate and a level/).waitFor();
 await editor.getByLabel('Editorial rationale').fill('Check the missing time units before assigning this version.');
 await editor.getByRole('button',{name:'Retire this version'}).click();
 await editor.locator('#quality-list summary').filter({hasText:'retired'}).waitFor();
 assert.equal((await server.db.prepare('SELECT COUNT(*) AS n FROM item_editorial_decisions WHERE retired=1').first()).n,1);
});
