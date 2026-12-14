import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORK,NOTICE,pair,doi,receipt} from './model.js';
test('canonical DOI parsing and path boundary',()=>{assert.deepEqual(pair(WORK.toUpperCase(),NOTICE),[WORK,NOTICE]);for(const x of ['10.1234/../x','10.1234/x?y','10.1234/a//b'])assert.throws(()=>doi(x));assert.throws(()=>pair(WORK,WORK));});
test('a receipt is bound to its pair and historical revision',()=>{const r={revision:2,decision:{work:WORK,notice:NOTICE,result:'explicit_update_link',update_types:['retraction'],sources_by_type:{retraction:['publisher']}}};assert.equal(receipt(JSON.stringify(r),[WORK,NOTICE],2).revision,2);assert.throws(()=>receipt(JSON.stringify(r),[NOTICE,WORK]));assert.throws(()=>receipt(JSON.stringify(r),[WORK,NOTICE],1));assert.equal(receipt('',[WORK,NOTICE]),null)});

import {CHAIN,UNRELATED,CORRECTION} from './model.js';
import {auditKey,deployment,examples,caseExample,evidenceHash} from './evidence.js';
const q=(work,notice=NOTICE,address=deployment)=>({address,args:[work,notice]});
const read=(x,r)=>({key:auditKey(CHAIN,x.address,x.args),receipt:r});
test('switching samples never carries the previous case hash',()=>{
  const a=q(WORK),b=q(UNRELATED);
  assert.equal(evidenceHash(a,null,read(a,examples[0])),examples[0].hash);
  assert.equal(evidenceHash(b,null,read(a,examples[0])),null);
  assert.equal(evidenceHash(b,null,read(b,examples[1])),examples[1].hash);
  assert.equal(evidenceHash(a,null,read(b,examples[1])),null);
});
test('fresh load can match each finalized sample but not a different contract, notice, or revision',()=>{
  const a=q(WORK),r=examples[0];
  assert.equal(evidenceHash(a,null,null),null);
  assert.equal(evidenceHash(a,null,read(a,r)),r.hash);
  assert.equal(caseExample(q(WORK,CORRECTION)),undefined);
  assert.equal(caseExample(q(WORK,NOTICE,'0x'+'1'.repeat(40))),undefined);
  assert.notEqual(auditKey(61999n,deployment,a.args),auditKey(CHAIN,deployment,a.args));
  assert.equal(evidenceHash(a,null,read(a,{...r,revision:2})),null);
  assert.equal(evidenceHash(a,null,read(a,{...r,decision:{...r.decision,sources_by_type:{...r.decision.sources_by_type,correction:['publisher']}}})),null);
});
test('pending link belongs only to its exact pair',()=>{
  const a=q(WORK),b=q(UNRELATED);
  const pending={...a,hash:examples[0].hash};
  assert.equal(evidenceHash(a,pending,null),pending.hash);
  assert.equal(evidenceHash(b,pending,null),null);
});
