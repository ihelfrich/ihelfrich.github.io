import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {serveEconomics} from '../helpers/serve-econ-practice.mjs';
import {issueCredential} from '../../services/econ-response/auth.mjs';
import {CONSENT_VERSION} from '../../services/econ-response/common.mjs';

test('invited tutors create a roster, share an exam, and export class-only results',async t=>{
 const server=await serveEconomics({CLASS_TUTOR_SUBJECT_HASHES:'browser-tutor'});t.after(()=>server.close());
 const browser=await chromium.launch(process.env.HG_CHROME?{executablePath:process.env.HG_CHROME}:{channel:'chrome'});t.after(()=>browser.close());
 async function as(subject){
  const id=crypto.randomUUID(),now=new Date().toISOString();
  await server.db.prepare("INSERT INTO participants(id,created_at,identity_kind,identity_subject_hash,verified_email,consent_version,consent_at) VALUES(?,?,'account',?,?,?,?)").bind(id,now,subject,subject+'@example.test',CONSENT_VERSION,now).run();
  const profile={participantId:id,identityKind:'account',...await issueCredential({DB:server.db},id,'account')};
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(p=>localStorage.setItem('econ-profile-v1',JSON.stringify(p)),profile);return page;
 }
 const teacher=await as('browser-tutor'),learner=await as('browser-student');
 await teacher.goto(server.base+'/economics-practice/classes/');
 await teacher.getByText('Create a class',{exact:true}).click();await teacher.locator('#class-name').fill('Evening macro');
 await teacher.getByRole('button',{name:'Create class',exact:true}).click();
 const shared=teacher.getByRole('link',{name:'Class invite link'});await shared.waitFor();await learner.goto(await shared.getAttribute('href'));
 await learner.getByLabel(/Share my verified email/).check();await learner.getByRole('button',{name:'Join class'}).click();
 await learner.getByText('Joined Evening macro.',{exact:true}).waitFor();
 assert.equal(await learner.locator('#class-teacher').isVisible(),false);
 await teacher.getByText('Assign practice or a timed quiz',{exact:true}).click();await teacher.locator('#task-format').selectOption('form-2');
 await teacher.getByLabel('Assignment title').fill('Classroom exam');await teacher.getByLabel('Opens in your local time').fill('2026-01-01T00:00');
 await teacher.getByLabel('Due in your local time').fill('2036-01-01T00:00');await teacher.getByRole('button',{name:'Assign to class'}).click();
 await teacher.getByText('Assignment saved for this class.',{exact:true}).waitFor();
 await learner.reload();await learner.getByRole('link',{name:'Classroom exam'}).click();await learner.getByLabel(/I agree to store/).check();
 await learner.getByRole('button',{name:'Start exam'}).click();await learner.getByRole('radio').first().waitFor();
 await teacher.getByRole('button',{name:'Evening macro',exact:true}).click();
 const attempts=teacher.getByRole('table',{name:'Exam attempts'});await attempts.getByRole('cell',{name:'Multiple choice',exact:true}).waitFor();
 const [csv]=await Promise.all([teacher.waitForEvent('download'),teacher.getByRole('button',{name:'Download class CSV'}).click()]);assert.equal(csv.suggestedFilename(),'economics-class.csv');
});
