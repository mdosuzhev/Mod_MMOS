// Observed in MMOS: symbol names truncate at 40, title text at 24 UTF-16 code units.
// Other catalogs use a conservative authoring budget, not an asserted engine limit.
export const nameLimit=catalog=>catalog==='titles'?24:40;
function hashName(text){
 let h=2166136261;
 for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;
 return h.toString(36).padStart(7,'0');
}
function clean(s){return String(s??'').replace(/\s+/g,' ').trim();}
export function fitName(value,catalog){
 const full=clean(value),limit=nameLimit(catalog);
 if(full.length<=limit)return full;
 // Compact separator preserves both words of short titles within the 24-character budget.
 const suffix=(catalog==='titles'?' ·':' · ')+hashName(full),budget=limit-suffix.length;
 // Keep the readable label and hash the full original, including every seed/index.
 // A code-point loop also avoids splitting surrogate pairs.
 const label=full.split(' · ')[0].replace(/\(/g,'— ').replace(/\)/g,'').replace(/\s+/g,' ').trim();
 let head='';
 for(const c of label){if(head.length+c.length>budget)break;head+=c;}
 if(head.length<label.length&&label[head.length]!==' '&&head.includes(' ')){
  const word=head.slice(0,head.lastIndexOf(' ')).trim();
  if(word.length>=budget/2)head=word;
 }
 return head.replace(/[\s—,:/]+$/g,'')+suffix;
}
export function normalizeRowNames(r,catalog=r.catalog){
 const name=fitName(r.name,catalog),patch={...r.patch},extra={...r.extra};
 if(catalog==='titles')patch.text=name;else if('name' in patch)patch.name=name;
 const normalize=(v,k)=>({...v,name:fitName(v.name,k)});
 if(extra.pieces)extra.pieces=extra.pieces.map(p=>normalize(p,'items'));
 if(extra.gather)extra.gather=normalize(extra.gather,'gatherables');
 if(extra.recipe)extra.recipe=normalize(extra.recipe,'recipes');
 if(extra.recipes)extra.recipes=extra.recipes.map(r=>normalize(r,'recipes'));
 return {...r,name,patch,extra};
}
