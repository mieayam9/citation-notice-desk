export const NOTICE='10.1038/s41586-022-05294-9';
export const CORRECTION="10.1038/s41586-020-2955-8";
export const WORK='10.1038/s41586-020-2801-z';
export const UNRELATED='10.1038/nature05587';
export const CHAIN=61997n;
export const labels={
  explicit_update_link:'Explicit Crossref link',
  no_link_in_this_notice:'This notice is not linked to this DOI in Crossref',
  multiple_types_review_required:'Multiple update types: review required',
  unknown_type_review_required:'Unrecognized type: review required',
};
export function doi(s){
  if(typeof s!=='string'||/[^\x00-\x7f]/.test(s))throw Error('Use an ASCII DOI.');
  const d=s.trim().toLowerCase();
  if(!/^10\.[0-9]{4,9}\/[a-z0-9][a-z0-9._;()/-]{0,159}$/.test(d)||d.split('/').some(x=>['','.','..'].includes(x)))throw Error('Enter a supported DOI without a URL prefix.');
  return d;
}
export function pair(work,notice){
  const a=doi(work),b=doi(notice);
  if(a===b)throw Error('Use distinct work and notice DOIs.');
  return [a,b];
}
export function receipt(raw,args,revision){
  if(raw==='')return null;
  const r=JSON.parse(raw),d=r.decision;
  if(!Number.isSafeInteger(r.revision)||r.revision<1||revision&&r.revision!==revision||
      d.work!==args[0]||d.notice!==args[1]||!Object.hasOwn(labels,d.result)||
      !Array.isArray(d.update_types)||!d.update_types.every(x=>typeof x==='string')||
      !d.sources_by_type||typeof d.sources_by_type!=='object')throw Error('Receipt does not match these DOIs or revision.');
  for(const t of d.update_types){
    if(!Object.hasOwn(d.sources_by_type,t)||!Array.isArray(d.sources_by_type[t])||!d.sources_by_type[t].every(x=>typeof x==='string'))throw Error('Invalid source labels.');
  }
  return r;
}
