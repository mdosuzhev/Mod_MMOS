// Confirmed editor limits: symbols 40, achievements 32, titles 24 UTF-16 code units.
// Other catalogs use the original conservative 40-character budget.
export const nameLimit=catalog=>({titles:24,achievements:32}[catalog]??40);
const adjectives=['Северного','Южного','Лунного','Зимнего','Ледяного','Серого','Алого','Золотого','Серебряного','Медного','Багрового','Древнего','Дальнего','Тихого','Вольного','Рунного','Тёмного','Светлого','Пепельного','Янтарного','Грозового','Лесного','Каменного','Ночного'];
const places=['дозора','леса','рубежа','ветра','предела','пика','берега','хребта','света','огня','неба','ущелья','звона','пламени','солнца','потока','странника','сокола','ворона','волка'];
const epithets=['Бури','Рассвета','Севера','Сумерек','Луны','Ветра','Рун','Пепла','Камня','Дозора','Леса','Огня','Моря','Снега','Света','Тени','Зари','Грозы','Меди','Янтаря','Искры','Стужи','Долины','Рубежа','Неба','Вершин','Прилива','Волны','Листа','Инея','Гранита','Полёта','Клинка','Сокола','Ворона','Волка','Пути','Перевала','Пламени','Песка','Реки','Росы','Кедра','Тумана','Звезды','Рощи','Солнца','Земли','Чести','Силы','Покоя','Мрака','Эха','Рассветных гор','Диких степей','Тихих вод','Белых скал','Синих озёр','Старых рун','Дальних троп','Красных скал','Высоких гор','Зелёных долин','Чёрных песков'];
export function hashName(text){
 let h=2166136261;
 for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;
 return h;
}
// Existing links can point to names made by v0.6.x. Remove their technical
// suffixes only from new labels; do not rename the definitions they refer to.
export function cleanName(value){
 return String(value??'').replace(/\s*·\s*ур\.\s*\d+(?:[–-]\d+)?/gu,'')
  .replace(/\s*·\s*\d+[–-]\d+(?:\s*\(#\d+\))?/gu,'')
  .replace(/\s*·\s*[a-z0-9]+(?:-[a-z0-9]+)*/giu,'')
  .replace(/\s*\(#\d+\)/gu,'').replace(/\s+/gu,' ').trim();
}
function clip(text,budget){
 let head='';
 for(const c of text){if(head.length+c.length>budget)break;head+=c;}
 if(head.length<text.length&&text[head.length]!==' '&&head.includes(' ')){
  const cut=head.slice(0,head.lastIndexOf(' ')).trim();if(cut)head=cut;
 }
 return head.replace(/[\s—,:/·(]+$/gu,'');
}
export function fitName(value,catalog){
 const full=cleanName(value),limit=nameLimit(catalog);
 return clip(full,limit)||'Безымянный';
}
// Seeded natural themes; digits and hashes are never rendered into names.
export function nameTheme(seed,identity){
 const h=hashName(String(seed)+'|'+identity);
 return adjectives[h%adjectives.length]+' '+places[Math.floor(h/adjectives.length)%places.length];
}
// Reserve names per catalog. Natural alternatives replace duplicates rather than
// exposing technical IDs. Existing world names are supplied for interactive runs.
export function createNameAllocator(seed=0,existing=()=>[]){
 const used=new Map();
 const reserve=(name,catalog)=>{
  if(!used.has(catalog))used.set(catalog,new Set(existing(catalog).map(v=>String(v??'').trim().toLowerCase())));
  const reserved=used.get(catalog),key=name.toLowerCase();
  if(!name||reserved.has(key))return false;reserved.add(key);return true;
 };
 const claim=(value,catalog,identity='')=>{
  const base=fitName(value,catalog),limit=nameLimit(catalog),take=name=>reserve(name,catalog);
  if(take(base))return base;
  const h=hashName(String(seed)+'|'+catalog+'|'+identity+'|'+base);
  // Preserve the main noun / phrase, plus a meaningful epithet. The pool also
  // includes two-word variants for large worlds and many identical skill types.
  const oldTheme=epithets.find(e=>base.endsWith(' '+e))||adjectives.flatMap(a=>places.map(p=>a+' '+p)).find(e=>base.endsWith(' '+e));
  const root=oldTheme?base.slice(0,-oldTheme.length-1):base;
  const head=root.split(/\s+/u)[0];
  const variants=[...epithets,...adjectives.flatMap(a=>places.map(p=>a+' '+p))];
  for(let i=0;i<variants.length;i++){
   const suffix=variants[(h+i)%variants.length],budget=limit-suffix.length-1;
   if(budget<head.length)continue;
   const candidate=clip(root,budget)+' '+suffix;
   if(take(candidate))return candidate;
  }
  throw Error('Не хватает уникальных естественных названий: '+base+'. Выберите другое зерно или сократите количество.');
 };
 // Reserve an exact natural label, without clipping or changing its meaning.
 claim.exact=(name,catalog)=>cleanName(name)===name&&name.length<=nameLimit(catalog)&&reserve(name,catalog);
 return claim;
}
export function normalizeRowNames(r,catalog=r.catalog,naming=null){
 const claim=(name,cat,key)=>naming?naming(name,cat,key):fitName(name,cat);
 const name=claim(r.name,catalog,r.key),patch={...r.patch},extra={...r.extra};
 if(catalog==='titles')patch.text=name;else if('name' in patch)patch.name=name;
 const normalize=(v,k,index)=>({...v,name:claim(v.name,k,r.key+'-'+index)});
 if(extra.pieces){
  const from=fitName(r.name,catalog).replace(/^Комплект\s+/u,''),to=name.replace(/^Комплект\s+/u,'');
  extra.pieces=extra.pieces.map((p,i)=>normalize({...p,name:from!==to&&p.name.endsWith(' '+from)?p.name.slice(0,-from.length)+to:p.name},'items','piece-'+i));
 }
 if(extra.gather){
  extra.gather=normalize(extra.gather,'gatherables','gather');
  extra.resourceName=claim(extra.gather.name,'items',r.key+'-resource');
 }
 if(extra.recipe)extra.recipe=normalize(extra.recipe,'recipes','recipe');
 if(extra.recipes)extra.recipes=extra.recipes.map((r,i)=>normalize(r,'recipes','recipe-'+i));
 return {...r,name,patch,extra};
}
