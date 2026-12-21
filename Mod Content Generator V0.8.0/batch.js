import {draftSetBonuses,qualityDropChance} from './balance.js';
import {mobConcept,mobLook,thematicColor} from './appearance.js';
import {normalizeRowNames,nameTheme,nameLimit} from './names.js';
import {definitions,rawDefinitions,gearDraft,gearLabel,activeWeapons,giverList,symbolPrims24,worldNameAllocator} from './data.js';
import {generateClasses,generateStandaloneAbilities,generateSubclassDrafts,generateRaces} from './generator.js';
export const ref=(key,prefix='')=>({$ref:key,...(prefix?{prefix}:{})});
const hash=x=>{let h=2166136261;for(const c of String(x))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h;};
const row=(catalog,key,name,patch,extra={})=>normalizeRowNames({catalog,key,name,patch,extra});
const get=(sim,cat,id)=>definitions(sim,cat).find(d=>d.id===id);
function symbol(name,seed){
 const angle=hash(name+seed)%360*Math.PI/180,n=3+hash(seed+name)%5;
 const pts=Array.from({length:n*2},(_,i)=>{const a=angle+i*Math.PI/n,r=i%2?20:38;return [Math.round(50+r*Math.cos(a)),Math.round(50+r*Math.sin(a))];}).flat();
 return {name,prims:symbolPrims24([{k:'g',pts,w:4},{k:'c',x:50,y:50,r:8+hash(name)%8,w:3}])};
}
function addSymbol(rows,key,name,seed){const n='Знак: '+name;rows.push(row('symbols',key,n,symbol(n,seed)));return ref(key,'sym-');}
// Finalize owner names before symbol names, but preserve dependency order
// (symbol creation must still precede its class/ability/subclass). The
// preview label, authored name and reference always describe the same owner.
function finalizeBatchNames(sim,opt,rows,naming=worldNameAllocator(sim,opt)){
 const namedRows=new Map(),owners=new Map(),itemNames=new Map(),sourceNames=new Map();
 for(const initial of rows){
  if(initial.catalog==='symbols')continue;
  let r=initial;
  if(r.extra.recipes)r={...r,extra:{...r.extra,recipes:r.extra.recipes.map(recipe=>{
   const output=itemNames.get(recipe.outputItemId?.$ref);
   return output?{...recipe,name:output}:recipe;
  })}};
  let named=normalizeRowNames(r,r.catalog,naming);
  if(r.catalog==='mobs')named={...named,patch:mobLook(named.patch)};
  namedRows.set(r.key,named);
  if(r.catalog==='items')itemNames.set(r.key,named.name);
  for(const [i,piece] of (named.extra.pieces||[]).entries())if(named.extra.pieceKeys?.[i])itemNames.set(named.extra.pieceKeys[i],piece.name);
  if(named.extra.gatherKey&&named.extra.gather)sourceNames.set(named.extra.gatherKey,named.extra.gather.name);
  if(named.extra.recipeKey&&named.extra.recipes?.length)sourceNames.set(named.extra.recipeKey,named.extra.recipes[0].name);
  if(r.catalog==='quests'&&named.patch.objective?.type==='profession'){
   const o=named.patch.objective,source=sourceNames.get(o.sourceId?.$ref);
   if(source)named={...named,patch:{...named.patch,description:(o.activity==='gather'?'Соберите':'Изготовьте')+' '+o.count+' ед.: «'+source+'».'}};
   namedRows.set(r.key,named);
  }
  if(r.catalog==='achievements'){
   const criterion=named.patch.criteria?.find(c=>c.subject?.kind==='mobDef'&&c.subject.id?.$ref);
   const target=criterion&&namedRows.get(criterion.subject.id.$ref);
   if(target)named={...named,patch:{...named.patch,description:'Победите '+criterion.count+' мобов типа «'+target.name+'».'}};
   namedRows.set(r.key,named);
  }
  const main=r.catalog==='classes'||r.catalog==='subclasses',icon=main?named.patch.symbol:named.patch.icon;
  if(icon?.$ref&&(main||r.catalog==='abilities')){
   const priority=main?2:1,previous=owners.get(icon.$ref);
   if(!previous||priority>previous.priority)owners.set(icon.$ref,{name:named.name,priority});
  }
 }
 return rows.map(r=>{
  if(r.catalog!=='symbols')return namedRows.get(r.key);
  const owner=owners.get(r.key);
  if(!owner)return normalizeRowNames(r,r.catalog,naming);
  // A full owner name is more useful than "Знак: ..." clipped mid-title.
  const alternatives=['Знак: '+owner.name,'Символ: '+owner.name,owner.name].filter(n=>n.length<=nameLimit('symbols'));
  const label=alternatives.find(n=>naming.exact(n,'symbols'))||naming(owner.name,'symbols',r.key);
  return {...r,name:label,patch:symbol(label,opt.seed)};
 });
}
// Direct attacks do not author inactive chain/terrain settings; MMOS supplies its own valid defaults.
function abilityPatch(a,style,color,icon,owner,sub=false){
 return {name:a.name,icon,target:a.target,wielder:a.wielder||'player',radius:0,aoeShape:'circle',delivery:'direct',range:a.selfOnly?0:a.range,castTime:0,effects:a.effects,cost:a.cost,cooldown:a.cooldown,allowAll:!owner&&!sub&&a.wielder!=='mob',roles:[],classIds:owner?[owner]:[],minLevel:a.minLevel,visual:style==='magic'?'bolt':'burst',color:color??0x789bc1,ranks:[],...(a.selfOnly?{selfOnly:true}:{})};
}
function availableWeapons(sim,style,dual){
 return activeWeapons(sim).filter(w=>w.mainHand&&!w.guard&&w.defaultStyle===style&&(!dual||w.defaultHands===1&&w.offHand!=='no'));
}
export function nativeRows(sim,mode,opt){
 const rows=[],seed=opt.seed,skip=opt.skip||0;
 const parent=opt.classId==null?null:get(sim,'classes',opt.classId);
 if(opt.classId!=null&&!parent)throw Error('Класс отключён или удалён.');
 const addAbility=(a,style,color,icon,owner,sub)=>{rows.push(row('abilities',a.key,a.name,abilityPatch(a,style,color,icon,owner,sub)));return ref(a.key);};
 const addSub=(s,classRef,style,color)=>{
  const icon=addSymbol(rows,'sym-'+s.key,s.name,seed);
  const abilities=s.abilities.map(a=>addAbility(a,style,color,icon,null,true));
  rows.push(row('subclasses',s.key,s.name,{name:s.name,role:s.role,symbol:icon,abilityIds:abilities},{parent:classRef}));
 };
 if(mode==='classes'){
  const concepts=generateClasses(opt.count,seed,opt.subclasses,opt).slice(skip);
  for(const c of concepts){
   const weapons=availableWeapons(sim,c.style,c.dualWield);
   if(!weapons.length)throw Error('Нет подходящего типа оружия для '+c.name);
   const types=weapons.slice(0,2).map(w=>w.key);
   if(c.role==='tank'&&!c.dualWield){const guard=activeWeapons(sim).find(w=>w.guard&&w.offHand!=='no');if(guard)types.push(guard.key);}
   const icon=addSymbol(rows,'sym-'+c.key,c.name,seed),owner=ref(c.key);
   rows.push(row('classes',c.key,c.name,{name:c.name,symbol:icon,color:c.color,resourceName:c.resource,resourceMode:'recoverable',resourceColor:c.color,attackColor:c.color,magicVisual:'bolt',attackStyle:c.style,armorType:c.armor,dualWield:c.dualWield,availableRoles:[c.role],armamentTypes:types,allowsPet:false,petIds:[],tamesPets:false,released:false,expansionIndex:null}));
   for(const a of c.abilities)addAbility(a,c.style,c.color,icon,owner,false);
   for(const sub of c.subclasses)addSub(sub,owner,c.style,c.color);
  }
 }else if(mode==='subclasses'){
  if(!parent)throw Error('Выберите активный класс.');
  const subs=generateSubclassDrafts(parent,opt.count,seed,opt.autoAbilities).slice(skip);
  if(rawDefinitions(sim,'subclasses').filter(s=>s.classId===parent.id).length+subs.length>6)throw Error('Игра допускает максимум 6 подклассов на класс.');
  for(const s of subs)addSub(s,parent.id,parent.attackStyle,parent.color);
 }else if(mode==='abilities'){
  const drafts=generateStandaloneAbilities(opt.count,seed,{...opt,ownerId:opt.classId,label:parent?.name||(opt.wielder==='mob'?'Моб '+opt.style:'Общая '+opt.role+' '+opt.style)}).slice(skip);
  for(const a of drafts){const icon=addSymbol(rows,'sym-'+a.key,a.name,seed);addAbility(a,opt.style,opt.color,icon,parent?.id,false);}
 }else if(mode==='races'){
  for(const r of generateRaces(opt.count,seed,opt).slice(skip))rows.push(row('races',r.key,r.name,{name:r.name,head:r.head,back:r.back,bodyScale:r.bodyScale,faction:null,effects:r.effects,released:false,expansionIndex:null,classIds:parent?[parent.id]:null,abilityIds:[]}));
 }
 return finalizeBatchNames(sim,opt,rows);
}
export function expandDataRows(mode,rows,sim={},opt={}){
 const naming=worldNameAllocator(sim,opt);
 return rows.flatMap(r=>{
  if(mode!=='mobs'||!r.extra.randomAbility)return [{...r,catalog:mode}];
  const {seed,level,style}=r.extra.randomAbility;
  const a=generateStandaloneAbilities(1,seed,{wielder:'mob',style,minLevel:level,maxLevel:level,label:r.name})[0];
  const key=r.key+'-skill',out=[],icon=addSymbol(out,key+'-symbol',a.name,seed);
  out.push(row('abilities',key,a.name,abilityPatch(a,style,r.patch.color??0x789bc1,icon,null)));
  const named=finalizeBatchNames(sim,{...opt,seed},out,naming);
  named.push({...r,catalog:mode,patch:{...r.patch,abilityIds:[ref(key)]}});
  return named;
 });
}
// Same input produces the same names independently of count. On extension only new indices are authored.
export function previousCount(history,opt){
 const canonical=o=>{const out={...o};for(const k of ['version','count','skip','skipExisting'])delete out[k];for(const k of ['a','b','c','d','e','f'])if(out[k]==='none'||out[k]==null)delete out[k];if(out.levelMax===out.level)delete out.levelMax;if(out.quality==='auto')delete out.quality;return JSON.stringify(Object.fromEntries(Object.entries(out).sort()));};
 const want=canonical(opt);let high=0;
 for(const entry of history){try{const old=JSON.parse(entry);if(canonical(old)===want)high=Math.max(high,Number(old.count)||0);}catch{}}
 return high;
}
export function levelRows(sim,opt){
 const low=Math.max(1,Math.min(60,Number(opt.level)||1)),high=Math.max(low,Math.min(60,Number(opt.levelMax)||low)),seed=Number(opt.seed)>>>0;
 const classes=definitions(sim,'classes');
 if(!classes.length)throw Error('Сначала создайте хотя бы один класс во вкладке «Классы»: сгенерируйте, проверьте и подтвердите создание. Выпуск класса не требуется. Пакеты уровней покрывают существующие активные классы.');
 const keys=['items','gear','professions','quests','reputations','achievements','titles','mobAbilities'];
 for(const key of keys)if(sim.unlocks?.[key]===false)throw Error('Для пакета уровней нужна открытая возможность: '+key);
 const rows=[],tag='ур. '+low+'–'+high+' · '+seed.toString(36);
 const name=n=>n;
 const put=(catalog,key,n,patch,extra={})=>{const nm=name(n);rows.push(row(catalog,key,nm,{...patch,...(catalog==='titles'?{text:nm}:{name:nm})},extra));return ref(key);};
 const levels=[...new Set([Math.min(high,low+Math.floor((high-low)/3)),Math.min(high,low+Math.ceil((high-low)*2/3))])];
 let random=hash(tag);const rnd=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
 const title=put('titles','title','Защитник рубежа',{position:'prefix'});
 const rep=put('reputations','rep','Союз хранителей',{titleRewards:{revered:title},rankRewards:{}});
 const potion=put('items','potion','Лечебное зелье',{kind:'consumable',stackSize:10,healAmount:10+low*3,quality:0,vendorPriceAuto:true,vendorSellable:true});
 const mana=put('items','mana','Зелье энергии',{kind:'consumable',stackSize:10,healAmount:0,resourceAmount:10+high*3,quality:0,vendorPriceAuto:true,vendorSellable:true});
 const mount=sim.unlocks?.stables===false?null:put('mounts','mount','Рунный скакун',{tier:1,speed:1.3,price:Math.max(10,high*10),minLevel:high,quality:1});
 const pet=sim.unlocks?.pets===false?null:put('pets','pet','Рунный спутник',{category:'combat',attackStyle:'melee',attackRange:2,hpBase:20+high*3,dpsBase:2+Math.floor(high/3),tanky:false,abilityIds:[],abilityLevels:[],price:high*8+10,minLevel:high,quality:1});
 const resource=put('professions','gather','Сбор ресурсов',{maxLevel:60,learnCost:10+low,xpBase:10,xpPerLevel:5,xpOverrides:{}},{gather:{name:name('Рунная руда'),requiredLevel:low,gatherSeconds:3+Math.ceil(low/10),respawnSeconds:15+low,xpReward:3+Math.ceil(low/3),yield:1,vendorSellable:true,vendorPrice:Math.max(1,Math.round(low*1.5))},gatherKey:'source',resourceKey:'resource'});
 const recipes=[{name:name('Приготовление зелья'),inputs:[{itemId:ref('resource'),qty:2}],outputItemId:potion,outputQty:1,requiredLevel:low,craftSeconds:6,xpReward:5+low},{name:name('Приготовление зелья энергии'),inputs:[{itemId:ref('resource'),qty:3}],outputItemId:mana,outputQty:1,requiredLevel:high,craftSeconds:7,xpReward:5+high}];
 const gearKeys=[],gearQualities=new Map();
 for(const cls of classes){
  const skill=generateStandaloneAbilities(1,Math.floor(rnd()*4294967296),{wielder:'player',style:cls.attackStyle||'melee',role:cls.availableRoles?.[0]||'damage',ownerId:cls.id,minLevel:low,maxLevel:high,label:name(cls.name)})[0];
  const skillKey='class-skill-'+cls.id,skillIcon=addSymbol(rows,skillKey+'-symbol',skill.name,seed);
  rows.push(row('abilities',skillKey,skill.name,abilityPatch(skill,cls.attackStyle||'melee',cls.color,skillIcon,cls.id)));
  const variants=[{cls,label:cls.name,sub:null},...definitions(sim,'subclasses').filter(s=>s.classId===cls.id&&(s.armorType&&s.armorType!==cls.armorType||s.armamentTypes&&String(s.armamentTypes)!==String(cls.armamentTypes)||s.dualWield!=null&&s.dualWield!==cls.dualWield)).map(s=>({cls:{...cls,...Object.fromEntries(['armorType','armamentTypes','dualWield'].filter(k=>s[k]!=null).map(k=>[k,s[k]]))},label:s.name,sub:s}))];
  for(const v of variants)for(const level of levels){
   const k='set-'+cls.id+'-'+(v.sub?.id??'base')+'-'+level,theme=nameTheme(seed,tag+'|'+k),n='Комплект '+theme;
   const setQuality=opt.quality==null||opt.quality==='auto'?(level>=20?2:level>=8?1:0):opt.quality;
   const weapon=gearDraft(sim,{...v.cls,...(v.sub?.role?{availableRoles:[v.sub.role]}:{})},null,level,0,rnd,'weapon',setQuality);
   const pieces=['head','armor','weapon'].map((slot,i)=>{const piece=slot==='weapon'?weapon:gearDraft(sim,v.sub?.role?{...v.cls,availableRoles:[v.sub.role]}:v.cls,null,level,i,rnd,slot,weapon.quality);return {...piece,name:gearLabel(piece)+' '+theme};});
   if(!weapon.twoHanded){const off=activeWeapons(sim).find(w=>v.cls.armamentTypes?.includes(w.key)&&w.defaultHands===1&&w.offHand!=='no'&&(w.guard||v.cls.dualWield||w.offHand==='free'));if(off){const p=gearDraft(sim,v.sub?.role?{...v.cls,availableRoles:[v.sub.role]}:v.cls,null,level,3,rnd,'offhand',weapon.quality);delete p.eitherHand;pieces.push({...p,name:gearLabel(p)+' '+theme});}}
   if(v.sub)for(const p of pieces)p.subclassIds=[v.sub.id];
   const pieceKeys=pieces.map((p,i)=>k+'-'+i);gearKeys.push(...pieceKeys);pieceKeys.forEach((key,i)=>gearQualities.set(key,pieces[i].quality));
   recipes.push({name:pieces[2].name,inputs:[{itemId:ref('resource'),qty:Math.max(2,Math.ceil(level/2))}],outputItemId:ref(pieceKeys[2]),outputQty:1,requiredLevel:level,craftSeconds:5+Math.ceil(level/5),xpReward:5+level});
   put('gearSets',k,n,draftSetBonuses(level,weapon.quality),{pieces,pieceKeys});
  }
  const p=gearDraft(sim,cls,null,high,Math.floor(rnd()*3),rnd,undefined,opt.quality);const k='extra-'+cls.id;put('items',k,gearLabel(p)+' '+nameTheme(seed,tag+'|'+k),p);gearKeys.push(k);gearQualities.set(k,p.quality);
 }
 put('professions','craft','Ремесло рубежа',{maxLevel:60,learnCost:10+low,xpBase:10,xpPerLevel:5,xpOverrides:{}},{recipes,recipeKey:'recipe'});
 // Assign every new piece at least one loot source; no map placements are created.
 const numMobs=Math.max(3,Math.ceil(gearKeys.length/5));
 for(let i=0;i<numMobs;i++){
  const style=['melee','ranged','magic'][Math.floor(rnd()*3)],level=low+i%(high-low+1),key='mob-'+i,look=mobConcept(style,seed,tag+'|'+key),n=look.name;
  const a=generateStandaloneAbilities(1,Math.floor(rnd()*4294967296),{wielder:'mob',style,minLevel:level,maxLevel:level,label:name(n)})[0];
  const icon=addSymbol(rows,key+'-symbol',a.name,seed);rows.push(row('abilities',key+'-skill',a.name,abilityPatch(a,style,thematicColor(n,look.body),icon,null)));
  const loot=gearKeys.filter((_,j)=>j%numMobs===i).map(k=>({itemId:ref(k),chance:qualityDropChance(gearQualities.get(k)),qtyMin:1,qtyMax:1}));
  put('mobs',key,n,{body:look.body,attackStyle:style,attackRange:style==='melee'?2:8,abilityIds:[ref(key+'-skill')],dropTable:[...loot,{itemId:potion,chance:25,qtyMin:1,qtyMax:1},{itemId:mana,chance:15,qtyMin:1,qtyMax:1},{itemId:ref('resource'),chance:30,qtyMin:1,qtyMax:1},...(i===0&&mount?[{itemId:-2,mountId:mount,chance:1}]:[]),...(i===0&&pet?[{itemId:-4,petId:pet,chance:2}]:[])],reputationRewards:[{reputationId:rep,amount:5}]});
 }
 const givers=giverList(sim);
 const giver=opt.giver==='none'?null:opt.giver&&opt.giver!=='auto'?givers.find(g=>g.kind+':'+g.id===opt.giver):givers[0];
 if(opt.giver&&opt.giver!=='none'&&opt.giver!=='auto'&&!giver)throw Error('Выбранный выдающий задания недоступен.');
 const giverRef=giver?{kind:giver.kind,id:giver.id}:null;
 for(const [i,activity,source] of [[0,'gather','source'],[1,'craft','recipe']]){
  const quest=put('quests','quest-'+i,i?'Заказ ремесленника':'Заказ собирателя',{description:'Выполните заказ профессии.',level:low,minLevel:low,objective:{type:'profession',activity,sourceId:ref(source),count:3+i},reward:{gold:low*2+3,bonusXp:low*3,items:[{itemId:potion,qty:1}],titleId:0,choiceItems:[],reputationRewards:[{reputationId:rep,amount:10}],professionXp:5},repeatable:false,cooldownDays:0,nextQuestId:0},{giver:giverRef});
 }
 put('achievements','achievement','Покоритель рубежа',{description:'Победите противников рубежа.',criteria:[{kind:'count',stat:'mobKills',count:10+high,subject:{kind:'mobDef',id:ref('mob-0')}}],mode:'all',points:10,holderCap:0,hidden:false,reward:{gold:0,items:[],titleId:title,mountId:0}});
 return finalizeBatchNames(sim,opt,rows);
}
