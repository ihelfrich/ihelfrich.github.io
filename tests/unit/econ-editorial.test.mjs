import test from 'node:test';
import assert from 'node:assert/strict';
import {screenLanguage,sourcePhrases} from '../../scripts/econ-practice/editorial-rules.ts';

test('editorial screen distinguishes original prompts from retained publishing instructions and a supplied reference passage',()=>{
 const stem='With fixed expected inflation, why might a central bank raise its policy interest rate during an expansion?';
 const reference=sourcePhrases(stem);
 assert.deepEqual(screenLanguage({stem}).errors,[]);
 assert.deepEqual(screenLanguage({stem},reference).errors,['referencePassage']);
 assert.equal(screenLanguage({stem:'Pick a direction.',alternatives:['All of the above']}).errors[0],'bannedOption');
 assert.equal(screenLanguage({stem:'Compute total receipts. Go on to the next page.'}).errors[0],'publicationBoilerplate');
 assert.equal(screenLanguage({stem:'The unit cost is ${cost} dollars.'}).errors[0],'unresolvedVariable');
 assert.deepEqual(screenLanguage({stem:'The slope of a vertical line is undefined.'}).errors,[]);
 assert.deepEqual(screenLanguage({stem:'The author cites Jane Smith.'}).errors,['sourceForName']);
 assert.deepEqual(screenLanguage({stem:'The author cites Jane Smith.',sourceUrls:['https://example.org/study']}).errors,[]);
 const long='spending '.repeat(91);
 assert.ok(screenLanguage({stem:long}).advisory.includes('longStem'));
 assert.ok(!screenLanguage({stem:long,cluster:true}).advisory.includes('longStem'));
});
