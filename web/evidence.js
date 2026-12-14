import {CHAIN,NOTICE,WORK,UNRELATED,pair} from './model.js';

export const deployment='0x6F517c2d8BDC706918D1c5C40CaaB740AFc40Ba8';
const txPattern=/^0x[0-9a-fA-F]{64}$/;
export function auditKey(chain,address,args){
  return JSON.stringify([String(chain),address.toLowerCase(),...pair(...args)]);
}
export const examples=[
  {hash:'0x4cb36c70bda004e2e67538f845652fa2c0f70c8439a1ed8602ce57eef0f45ee3',revision:1,decision:{work:WORK,notice:NOTICE,registry:'Crossref REST API',result:'multiple_types_review_required',update_types:['correction','retraction'],sources_by_type:{correction:['retraction-watch'],retraction:['publisher','retraction-watch']}}},
  {hash:'0x1e50b10bc17a42a2e22a82e6e2182d4c17046723b57936e5536a86ab1e2c187e',revision:1,decision:{work:UNRELATED,notice:NOTICE,registry:'Crossref REST API',result:'no_link_in_this_notice',update_types:[],sources_by_type:{}}},
];
export function caseExample(q){
  const key=auditKey(CHAIN,q.address,q.args);
  return examples.find(e=>auditKey(CHAIN,deployment,[e.decision.work,e.decision.notice])===key);
}
export function sameDecision(a,b){
  const canonical=d=>JSON.stringify([d.work,d.notice,d.registry,d.result,d.update_types.map(t=>[t,d.sources_by_type[t]])]);
  return a.revision===b.revision&&canonical(a.decision)===canonical(b.decision);
}
export function evidenceHash(q,pending,live){
  const key=auditKey(CHAIN,q.address,q.args);
  if(pending&&txPattern.test(pending.hash||'')&&auditKey(CHAIN,pending.address,pending.args)===key)return pending.hash;
  if(!live||live.key!==key)return null;
  const sample=caseExample(q);
  return sample&&sameDecision(sample,live.receipt)?sample.hash:null;
}
