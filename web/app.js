import './style.css';
import {createClient} from 'genlayer-js';
import {studioDevnet} from 'genlayer-js/chains';
import {NOTICE,CORRECTION,WORK,UNRELATED,CHAIN,labels,pair,receipt} from './model.js';
import {auditKey,caseExample,evidenceHash} from './evidence.js';
const $=id=>document.getElementById(id),reader=createClient({chain:studioDevnet});
const explorer='https://explorer-studio-dev.genlayer.com';
const key='citation-notice-pending-v1', local=['localhost','127.0.0.1'].includes(location.hostname);
const deployed=import.meta.env.VITE_CONTRACT_ADDRESS||'';
let busy=false,quote,pending,live;
const keyOf=q=>auditKey(CHAIN,q.address,q.args);
try{pending=JSON.parse(sessionStorage.getItem(key))}catch{}
const save=value=>{pending=value;try{sessionStorage.setItem(key,JSON.stringify(value))}catch{}};
const say=s=>{$('status').textContent=s};
const addr=/^0x[0-9a-fA-F]{40}$/;
const txHash=/^0x[0-9a-fA-F]{64}$/;
const deadline=(promise,ms=18000)=>{let timer;return Promise.race([promise,new Promise((_,r)=>{timer=setTimeout(()=>r(Error('Network read timed out. Check again without resending.')),ms)})]).finally(()=>clearTimeout(timer))};
function inputs(){
  const address=(local?$('contract').value:deployed).trim();
  if(!addr.test(address)||/^0x0{40}$/.test(address)) throw Error('Enter a deployed Studio Dev address.');
  return {address,args:pair($('work').value,$('notice').value)};
}
function paint(){
  for(const id of ['read','history','rev','work','notice','conflict','wrong','correction'])$(id).disabled=busy;
  for(const id of ['work','notice','conflict','wrong','correction','contract'])$(id).disabled=busy||!!pending;
  $('contract').readOnly=!local;
  $('prepare').disabled=busy||!!pending;$('send').disabled=busy||!!pending;$('send').hidden=!quote;
  $('check').disabled=busy;$('check').hidden=!pending?.hash;
  let hash=null,captured=null;
  try{const q=inputs();hash=evidenceHash(q,pending,live);captured=caseExample(q)}catch{}
  const holder=$('tx-slot'),url=hash?explorer+'/tx/'+hash:null;
  const label=pending?'Open pending transaction ↗':'Open matching sample transaction ↗';
  if(url?(holder.firstElementChild?.getAttribute('href')!==url||holder.firstElementChild?.textContent!==label):holder.childNodes.length){
    holder.replaceChildren(...(url?[link(label,url)]:[]));
  }
  $('archive').disabled=busy||!captured;
}
async function run(task){if(busy)return;busy=true;paint();try{await task()}catch(e){say(String(e.shortMessage||e.message||e).slice(0,250))}finally{busy=false;paint()}}
function link(label,href){const a=document.createElement('a');a.textContent=label;a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
async function read(q,n){
  live=null;paint();
  $('record').textContent='Reading finalized Studio Dev state…';
  try{
    const raw=await deadline(reader.readContract({address:q.address,functionName:n?'revision':'latest',args:n?[...q.args,BigInt(n)]:q.args,transactionHashVariant:'latest-final'}));
    const r=receipt(raw,q.args,n);
    if(!r){$('record').textContent='No finalized audit for these DOIs and revision.';return null}
    live={key:keyOf(q),receipt:r};
    display(r);return r;
  }catch(e){$('record').textContent='No verified record displayed.';throw e;}
}
function display(r,archived=false){
    const d=r.decision,node=document.createElement('div'),title=document.createElement('p');title.className='verdict';title.textContent=labels[d.result];node.append(title);
    const dl=document.createElement('dl');
    for(const [k,v] of [[archived?'Captured revision':'Finalized revision',r.revision],['Work',link(d.work,'https://doi.org/'+d.work)],['Notice',link(d.notice,'https://doi.org/'+d.notice)],...d.update_types.map(t=>[t,d.sources_by_type[t].join(', ')])]){
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;v instanceof HTMLElement?dd.append(v):dd.textContent=v;dl.append(dt,dd);
    }
    node.append(dl);$('record').replaceChildren(node);
    if(archived)node.append(link('Archived sample transaction ↗',explorer+'/tx/'+r.hash));
}
function clear(){quote=null;live=null;$('record').textContent='Choose Read finalized audit for this pair.';say('Reads do not require a wallet.');paint()}
$('archive').onclick=()=>run(async()=>{
  const sample=caseExample(inputs());if(!sample)return;
  live=null;display(sample,true);
  say('Archived sample from 14 Dec 2026. This is not a live network read.');
});
for(const id of ['contract','work','notice'])$(id).addEventListener('input',clear);
function sample(work,notice=NOTICE){$('work').value=work;$('notice').value=notice;clear()}
$('conflict').onclick=()=>sample(WORK);$('wrong').onclick=()=>sample(UNRELATED);$('correction').onclick=()=>sample(WORK,CORRECTION);
$('read').onclick=()=>run(async()=>{const r=await read(inputs());say(r?'Loaded directly from finalized GenLayer state.':'This pair has no finalized audit yet.');});
$('history').onclick=()=>run(async()=>{const n=Number($('rev').value);if(!Number.isSafeInteger(n)||n<1||n>2147483647)throw Error('Enter a positive revision number.');const r=await read(inputs(),n);say(r?'Loaded finalized historical revision.':'No finalized audit at that revision.');});
function provider(){return window.okxwallet?.ethereum??window.okxwallet??window.ethereum}
async function wallet(p,account){
  if(BigInt(await p.request({method:'eth_chainId'}))!==CHAIN)throw Error('Switch the wallet to Studio Dev (61997).');
  const a=(await p.request({method:'eth_accounts'}))[0];
  if(!a||account&&a.toLowerCase()!==account.toLowerCase())throw Error('Wallet is disconnected or changed.');
  return a;
}
const args=q=>({address:q.address,functionName:'verify_notice',args:q.args,value:0n});
$('prepare').onclick=()=>run(async()=>{
  if(pending)throw Error('Check the previous transaction before continuing.');
  const q=inputs(); await read(q);
  const p=provider();if(!p?.request)throw Error('Unlock or enable a wallet for this test write.');
  await p.request({method:'eth_requestAccounts'});
  const account=await wallet(p);
  const fees=await deadline(createClient({chain:studioDevnet,account,provider:p}).estimateTransactionFeesForWrite(args(q)));
  const fee=BigInt(fees.feeValue);if(fee<0n||fee>200000000000000000n)throw Error('Fee estimate exceeds 0.2 test GEN.');
  quote={...q,account,p,fees,until:Date.now()+60000};
  say('Deposit estimate: '+(Number(fee)/1e18).toFixed(8)+' test GEN. The wallet must approve separately.');
});
async function check(){
  const q=pending;if(!q?.hash)return;
  const tx=await deadline(reader.getTransaction({hash:q.hash}));
  if((tx?.statusName??tx?.status)!=='FINALIZED'){say('Transaction not final yet. Do not resend.');return;}
  const execution=tx.txExecutionResultName;
  if(execution&&execution!=='FINISHED_WITH_RETURN'){
    save(null);say('Finalized with an execution error. Transaction: '+q.hash);return;
  }
  const r=await read(q);save(null);
  say(r?'Transaction finalized and audit is readable. Transaction: '+q.hash:'Finalized without a recorded audit. Transaction: '+q.hash);
}
$('check').onclick=()=>run(check);
$('send').onclick=()=>run(async()=>{
  const q=quote;quote=null;const now=inputs();
  if(!q||pending||q.until<Date.now()||now.address!==q.address||String(now.args)!==String(q.args))throw Error('Prepare a new fee estimate.');
  await wallet(q.p,q.account);
  save({address:q.address,args:q.args});say('Waiting for browser wallet confirmation.');
  let hash;
  try{hash=await createClient({chain:studioDevnet,account:q.account,provider:q.p}).writeContract({...args(q),fees:q.fees,validUntil:BigInt(Math.floor(Date.now()/1000)+150)})}
  catch(e){if(e.code===4001||e.cause?.code===4001){save(null);throw Error('Wallet request declined.')}throw Error('Broadcast could not be verified. Inspect wallet activity before another attempt.')}
  if(!txHash.test(hash))throw Error('No verified transaction identifier.');
  save({address:q.address,args:q.args,hash});say('Transaction sent. Check finality in this app.');paint();
  await check();
});
$('contract').value=deployed|| (local?new URL(location.href).searchParams.get('contract')||'':'');
sample(WORK);
if(pending){$('contract').value=pending.address;[$('work').value,$('notice').value]=pending.args;
  say(pending.hash?'Check the saved transaction before sending again.':'Broadcast unknown. Inspect the wallet before sending again.')}
paint();
