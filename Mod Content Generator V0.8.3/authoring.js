import {requireResearch} from './research.js';
import {prepareAppearance} from './appearance.js';
import {nameLimit,cleanName} from './names.js';
// Public operator editor verbs for catalogs whose portable schemas are not in the SDK,
// and for local quest bindings that cannot travel in a portable pack.
// No gameplay mutation until commitDataPlan; only newly allocated definitions are edited.
import { definitions, rawDefinitions, generateData } from './data.js';
import { expandDataRows } from './batch.js';
import { adjustRecipe, recipeRatio, readGearCurve, readGearMeter, stableGearTarget, defaultGearCurve, scaleGearRows, acceptablePower } from './balance.js';
const ordered=x=>Array.isArray(x)?x.map(ordered):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
const fingerprint=x=>JSON.stringify(ordered(x));
const nameOf=d=>d.name??d.text;
const specs={
 items:['createItem','updateItem','deleteItem'],mobs:['createMobDef','updateMobDef','deleteMobDef'],
 mounts:['createMount','updateMount','deleteMount'],pets:['createPetDef','updatePetDef','deletePetDef'],
 quests:['createQuest','updateQuest','deleteQuest'],reputations:['createReputation','updateReputation','deleteReputation'],
 achievements:['createAchievement','updateAchievement','deleteAchievement'],titles:['createTitle','updateTitle','deleteTitle'],
 professions:['createProfession','updateProfession','deleteProfession'],gearSets:['createGearSet','updateGearSet','deleteGearSet'],symbols:['createSymbol','updateSymbol','deleteSymbol'],classes:['createClass','updateClass','deleteClass'],subclasses:['createSubclass','updateSubclass','deleteSubclass'],abilities:['createAbility','updateAbility','deleteAbility'],races:['createRace','updateRace','deleteRace']
};
const byId=(mmos,catalog,id)=>rawDefinitions(mmos.state.sim,catalog).find(d=>d.id===id);
const fail=s=>{throw Error(s);};
function requireVerbs(mmos,mode,rows){
 const required=[...specs[mode]];
 if(mode==='quests'&&rows.some(r=>r.extra.giver))required.push('setQuestGiver');
 if(mode==='achievements')required.push('patchCriteria','patchOptions','patchReward');
 if(mode==='professions')required.push(...(rows.some(r=>r.extra.recipe||r.extra.recipes?.length)?['createRecipe']:['createGatherable','updateGatherable','updateItem','deleteItem']));
 if(mode==='gearSets')required.push('createItem','updateItem','deleteItem','assignItemToSet');
 for(const k of required)if(typeof mmos.game[k]!=='function')fail('Игровой API не поддерживает '+k+'.');
}
function uniqueNames(mmos,mode,rows){
 const existing=new Set(rawDefinitions(mmos.state.sim,mode).map(nameOf));
 for(const row of rows){if(existing.has(row.name))fail('Такое имя уже существует: '+row.name+'. Измените seed.');existing.add(row.name);}
 if(mode==='gearSets'){
  const items=new Set(rawDefinitions(mmos.state.sim,'items').map(nameOf));
  for(const row of rows)for(const p of row.extra.pieces){if(items.has(p.name))fail('Предмет уже существует: '+p.name);items.add(p.name);}
 }
}
export function prepareDataPlan(mmos,mode,rows,opt){
 if(!specs[mode]||!rows.length)fail('Нет данных для создания.');
 const fresh=generateData(mmos.state.sim,mode,opt);
 if(fingerprint(fresh)!==fingerprint(rows))fail('Игровые зависимости или параметры изменились. Сгенерируйте снова.');
 requireVerbs(mmos,mode,rows);uniqueNames(mmos,mode,rows);
 const notes=[];
 const calibrated=rows.map(row=>{if(!row.extra.recipe)return row;const output=byId(mmos,'items',row.extra.recipe.outputItemId);const r=adjustRecipe(mmos.game,row.extra.recipe,output?.kind==='gear'?1:Math.max(1,Math.min(4,output?.stackSize||1)));notes.push(row.name+': '+r.note);return {...row,extra:{...row.extra,recipe:r.recipe}};});

 const batch=expandDataRows(mode,calibrated,mmos.state.sim,opt);validateBatch(mmos,batch);
 const appearance=prepareAppearance(mmos,batch,definitions(mmos.state.sim,'items'));
 const curve=gearPlanCurve(mmos,appearance.rows);
 return {mode,opt,rows,calibrated:appearance.rows,curve,notes:[...notes,...gearPlanNotes(appearance.rows,curve),...appearance.notes],signature:fingerprint([appearance.rows,curve]),kind:'authoring'};
}
// Compare authored fields without requiring optional zero/empty defaults to be stored.
function diffs(actual,expected,path=''){
 if(expected==null){return actual==null||(actual===0&&expected===null)?[]:[path];}
 if(Array.isArray(expected)){
  if(actual==null&&expected.length===0)return [];
  if(!Array.isArray(actual)||actual.length!==expected.length)return [path];
  return expected.flatMap((e,i)=>diffs(actual[i],e,path+'['+i+']'));
 }
 if(typeof expected==='object'){
  if(actual==null&&Object.keys(expected).length===0)return [];
  if(!actual||typeof actual!=='object')return [path];
  return Object.entries(expected).flatMap(([k,v])=>diffs(actual[k],v,path?path+'.'+k:k));
 }
 if(typeof expected==='number'){
  if(actual==null&&expected===0)return [];
  if(actual==null&&expected===1&&/(qtyMin|qtyMax)$/.test(path))return [];
  return typeof actual==='number'&&Math.abs(actual-expected)<1e-6?[]:[path+' ('+actual+' вместо '+expected+')'];
 }
 if(expected===false&&actual==null)return [];
 return actual===expected?[]:[path+' ('+actual+' вместо '+expected+')'];
}
function verify(actual,expected,label){
 if(!actual)fail('Игра не вернула созданную запись: '+label);
 const problem=diffs(actual,expected);
 if(problem.length)fail('Игра изменила параметры '+label+': '+problem.slice(0,8).join(', '));
}
function validateBatch(mmos,rows){
 if(!rows.length)fail('Новых записей нет: выбранный набор уже создан.');
 const available=new Set(),names=new Map();
 function walk(x){if(!x||typeof x!=='object')return;if(x.$ref){if(!available.has(x.$ref))fail('Не найдена зависимость плана: '+x.$ref);return;}for(const v of Object.values(x))walk(v);}
 for(const r of rows){
  if(!specs[r.catalog])fail('Неизвестный каталог '+r.catalog);
  requireVerbs(mmos,r.catalog,[r]);walk(r.patch);walk(r.extra);
  const checkName=(name,cat)=>{if(typeof name!=='string'||!name.trim()||name.length>nameLimit(cat)||cleanName(name)!==name)fail('Недопустимая длина имени '+cat+' (максимум '+nameLimit(cat)+' знаков): '+name);};
  checkName(r.name,r.catalog);
  const authoredName=r.catalog==='titles'?r.patch.text:r.patch.name;
  if(authoredName!==r.name)fail('Имя в плане расходится с именем записи: '+r.name);
  for(const p of r.extra.pieces||[])checkName(p.name,'items');
  if(r.extra.gather){checkName(r.extra.gather.name,'gatherables');checkName(r.extra.resourceName,'items');}
  for(const recipe of [...(r.extra.recipes||[]),...(r.extra.recipe?[r.extra.recipe]:[])])checkName(recipe.name,'recipes');

  if(r.catalog==='abilities'){
   const a=r.patch;
   if(a.selfOnly&&(a.target!=='ally'||a.range!==0))fail('Способность '+r.name+' на себя должна иметь цель ally и дальность 0.');
   if(!['enemy','ally'].includes(a.target)||!['player','mob'].includes(a.wielder)||!['direct','chain','terrain'].includes(a.delivery))fail('Некорректная цель, владелец или доставка: '+r.name);
   if(!Number.isInteger(a.minLevel)||a.minLevel<1||a.minLevel>60||!Number.isFinite(a.range)||a.range<0||!Number.isFinite(a.cooldown)||a.cooldown<0)fail('Некорректный уровень, дальность или перезарядка: '+r.name);
   if(a.wielder==='mob'&&(a.allowAll||a.classIds?.length||a.ranks?.length||a.cost?.resource>0))fail('Способность моба не должна требовать класс, ранг или ресурс игрока: '+r.name);
   if(!Array.isArray(a.effects)||!a.effects.length)fail('Способность без эффектов: '+r.name);
  }
  if(available.has(r.key))fail('Повтор ключа '+r.key);
  if(!names.has(r.catalog))names.set(r.catalog,new Set(rawDefinitions(mmos.state.sim,r.catalog).map(nameOf)));
  const n=names.get(r.catalog);if(n.has(r.name))fail('Такое имя уже существует: '+r.name);n.add(r.name);
  if(r.catalog==='gearSets'){if(!names.has('items'))names.set('items',new Set(rawDefinitions(mmos.state.sim,'items').map(nameOf)));for(const p of r.extra.pieces){if(names.get('items').has(p.name))fail('Предмет уже существует: '+p.name);names.get('items').add(p.name);}}
  if(r.extra.gather){if(!names.has('items'))names.set('items',new Set(rawDefinitions(mmos.state.sim,'items').map(nameOf)));if(names.get('items').has(r.extra.resourceName))fail('Предмет ресурса уже существует: '+r.extra.resourceName);names.get('items').add(r.extra.resourceName);}
  available.add(r.key);
  for(const key of [...(r.extra.pieceKeys||[]),r.extra.gatherKey,r.extra.resourceKey,r.extra.recipeKey].filter(Boolean)){if(available.has(key))fail('Повтор ключа '+key);available.add(key);}
 }
}
export function prepareBatchPlan(mmos,rows,build,notes=[]){
 const fresh=build();if(fingerprint(fresh)!==fingerprint(rows))fail('Игровые зависимости или параметры изменились. Сгенерируйте снова.');
 validateBatch(mmos,rows);
 const appearance=prepareAppearance(mmos,rows,definitions(mmos.state.sim,'items'));
 const curve=gearPlanCurve(mmos,appearance.rows);
 return {kind:'authoring',mode:'batch',rows,calibrated:appearance.rows,curve,build,baseNotes:notes,notes:[...notes,...gearPlanNotes(appearance.rows,curve),...appearance.notes],signature:fingerprint([appearance.rows,curve])};
}
export function commitDataPlan(mmos,prepared){
 const {mode,rows,opt}=prepared;
 const current=mode==='batch'?prepareBatchPlan(mmos,rows,prepared.build,prepared.baseNotes||[]):prepareDataPlan(mmos,mode,rows,opt);
 if(current.signature!==prepared.signature)fail('Предпросмотр устарел, выполните проверку повторно.');
 return commitRows(mmos,current.calibrated,current.curve);
}
function hasGear(rows){return rows.some(r=>r.patch.kind==='gear'||r.extra?.pieces?.length);}
function gearPlanCurve(mmos,rows){return hasGear(rows)?readGearCurve(mmos):null;}
function gearPlanNotes(rows,curve){
 if(!hasGear(rows))return [];
 return [curve?.length?'Экипировка: используется заданная кривая мира; сила не зависит от соседних предметов.':'Экипировка: независимая цель (уровень + 4) × редкость. Адаптивная шкала редактора не используется для подгонки; при необходимости установите кривую во вкладке «Баланс».'];
}
function gearIdentity(item){
 const {effects,vendorPrice,...rest}=JSON.parse(JSON.stringify(item));
 return item.vendorPriceAuto?rest:{...rest,vendorPrice};
}
function writeGearEffects(mmos,id,effects,identity,label){
 const result=mmos.game.updateItem(id,{effects});
 if(result?.droppedClassIds?.length)fail('При балансировке снято ограничение класса: '+label);
 const actual=byId(mmos,'items',id);verify(actual,identity,label+' — параметры после балансировки');
 const stats=actual.effects||[];
 if(stats.some(e=>!Number.isFinite(e.amount)))fail('Игра вернула недопустимые характеристики: '+label);
 // The editor may snap amounts to a grid. The stat types, not exact
 // decimal values, must survive the operation.
 if(stats.length!==effects.length||effects.some(e=>!stats.some(a=>a.stat===e.stat&&Math.sign(a.amount)===Math.sign(e.amount))))
  fail('Игра изменила набор характеристик: '+label);
 return stats;
}
function calibrateGear(mmos,id,curve){
 const item=byId(mmos,'items',id);
 if(!item)fail('Предмет не найден для балансировки.');
 let meter=readGearMeter(mmos.game,id);
 const target=stableGearTarget(item,curve,meter);
 if(!meter||meter.score<=0||!item.effects?.length)return {target,confirmed:false};
 const identity=gearIdentity(item);
 let best=JSON.parse(JSON.stringify(item.effects)),bestError=Math.abs(meter.score-target.power),current=best;
 // Bounded corrections using ONLY the measured score, never the adaptive target.
 // Start from the best observed grid-rounded result, not cumulative peer growth.
 for(let i=0;i<4&&!acceptablePower(meter.score,target.power);i++){
  const ratio=target.power/meter.score;
  if(!Number.isFinite(ratio)||ratio<=0)break;
  const next=scaleGearRows(current,ratio);
  if(fingerprint(next)===fingerprint(current))break;
  current=writeGearEffects(mmos,id,next,identity,item.name);
  const updated=readGearMeter(mmos.game,id);
  if(!updated||updated.score<=0)break;
  meter=updated;
  const error=Math.abs(meter.score-target.power);
  if(error<bestError){best=JSON.parse(JSON.stringify(current));bestError=error;}
  else break;
 }
 if(fingerprint(byId(mmos,'items',id).effects)!==fingerprint(best))writeGearEffects(mmos,id,best,identity,item.name);
 return {target,confirmed:acceptablePower(readGearMeter(mmos.game,id)?.score,target.power)};
}
export function repairableGear(sim,low=1,high=60){
 return definitions(sim,'items').filter(i=>i.kind==='gear'&&!i.shopToken&&!i.difficultyTier&&!i.scalesWithLevel&&i.effects?.length&&Number(i.minLevel||1)>=low&&Number(i.minLevel||1)<=high);
}
export function prepareGearRepair(mmos,ids,installCurve=false){
 requireResearch(mmos.state.sim,'balance');
 const oldCurve=readGearCurve(mmos),items=repairableGear(mmos.state.sim,1,10000),selected=[...new Set(ids)].sort((a,b)=>a-b);
 if(!selected.length&&!installCurve)fail('Выберите предметы или установку кривой.');
 if(installCurve&&(oldCurve===null||typeof mmos.game.setGearCurve!=='function'))fail('API не позволяет безопасно прочитать и заменить кривую мира.');
 if(selected.length&&(typeof mmos.game.updateItem!=='function'||typeof mmos.game.gearStrength!=='function'))fail('API не позволяет безопасно пересчитать предметы.');
 const curve=installCurve?defaultGearCurve():oldCurve;
 const entries=selected.map(id=>{
  const item=items.find(i=>i.id===id);if(!item)fail('Предмет недоступен для обычной балансировки: #'+id);
  const meter=readGearMeter(mmos.game,id);if(!meter||meter.score<=0)fail('Не удалось измерить силу: '+item.name);
  // When replacing the curve, the old meter target is not the future target.
  return {id,item:JSON.parse(JSON.stringify(item)),score:meter.score,target:stableGearTarget(item,curve,installCurve?null:meter).power};
 });
 return {ids:selected,installCurve,oldCurve,curve,entries,signature:fingerprint([oldCurve,curve,entries])};
}
export function commitGearRepair(mmos,plan){
 requireResearch(mmos.state.sim,'balance');
 const fresh=prepareGearRepair(mmos,plan.ids,plan.installCurve);
 if(fresh.signature!==plan.signature)fail('План балансировки устарел. Повторите проверку.');
 const changed=[],notes=[];let curveChanged=false;
 try{
  if(plan.installCurve){
   curveChanged=true;mmos.game.setGearCurve(plan.curve);
   if(fingerprint(readGearCurve(mmos))!==fingerprint(plan.curve))fail('Игра не подтвердила фиксированную кривую.');
   notes.push('Установлена независимая кривая уровня 1–60 для всего мира.');
  }
  for(const e of plan.entries){
   changed.push(e);
   const {target}=calibrateGear(mmos,e.id,plan.curve);
   const score=readGearMeter(mmos.game,e.id)?.score;
   if(!Number.isFinite(score))fail('Не удалось подтвердить силу: '+e.item.name);
   notes.push(e.item.name+': '+e.score.toFixed(2)+' → '+score.toFixed(2)+' (цель '+target.power.toFixed(2)+')'+(!acceptablePower(score,target.power)?' — проверьте округление/нестатовые бонусы.':''));
  }
  return notes;
 }catch(error){
  const leftovers=[];
  for(const e of [...changed].reverse()){
   try{
    mmos.game.updateItem(e.id,{effects:e.item.effects});
    const actual=byId(mmos,'items',e.id);verify(actual,gearIdentity(e.item),e.item.name);verify(actual,{effects:e.item.effects},e.item.name);
   }catch{leftovers.push(e.item.name);}
  }
  if(curveChanged)try{mmos.game.setGearCurve(plan.oldCurve);if(fingerprint(readGearCurve(mmos))!==fingerprint(plan.oldCurve))throw Error();}catch{leftovers.push('кривая мира');}
  throw Error(String(error?.message||error)+(leftovers.length?'\nНе подтверждён откат: '+leftovers.join(', ')+'. Проверьте копию сохранения.':'\nПрежняя кривая и изменённые характеристики восстановлены.'));
 }
}
function commitRows(mmos,rows,curve){
 const created=[],results={},balanceNotes=[],ids=new Map(),newGear=[];
 function resolve(x){if(!x||typeof x!=='object')return x;if(x.$ref){if(!ids.has(x.$ref))fail('Не создана зависимость '+x.$ref);return x.prefix?x.prefix+ids.get(x.$ref):ids.get(x.$ref);}if(Array.isArray(x))return x.map(resolve);return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,resolve(v)]));}
 function track(catalog,id){
  if(!created.some(x=>x.catalog===catalog&&x.id===id))created.push({catalog,id});
 }
 function allocate(catalog,args=[]){
  const before=new Set(rawDefinitions(mmos.state.sim,catalog).map(d=>d.id));
  let id,error;
  try{id=mmos.game[specs[catalog][0]](...args);}catch(e){error=e;}
  const added=rawDefinitions(mmos.state.sim,catalog).filter(d=>!before.has(d.id));
  for(const d of added)track(catalog,d.id);
  if(error)throw error;
  if(added.length!==1||!added.some(d=>d.id===id))fail('API не подтвердил создание '+catalog+'.');
  return id;
 }
 // Cosmetics are isolated from the mechanical patch. A rejected colour or
 // model must never cause a successful item/level bundle to be deleted.
 function applyItemLook(id,look){
  if(!look)return;
  const before=byId(mmos,'items',id);if(!before)fail('Предмет исчез до назначения внешности.');
  const {model,modelColor,...mechanics}=JSON.parse(JSON.stringify(before));
  if((!look.model||look.model===model)&&modelColor===look.color)return;
  const visual={...(look.model?{model:look.model}:{}),modelColor:look.color};
  let error,result;
  try{result=mmos.game.updateItem(id,visual);}catch(e){error=e;}
  if(result?.droppedClassIds?.length)fail('Внешность сняла ограничение класса с '+before.name);
  const actual=byId(mmos,'items',id);
  // Never suppress a gameplay change even if the operation threw.
  verify(actual,mechanics,before.name+' — параметры после оформления');
  if(error||(look.model&&actual.model!==look.model)||actual.modelColor!==look.color)balanceNotes.push(before.name+': игра не подтвердила часть внешности ('+(error?String(error.message||error):look.model&&actual.model!==look.model?'модель':'окраска')+'); оставлен доступный визуал.');
 }
 // FX is a documented presentation-only field. Try it independently of model/tint
 // so a model rejected by an older editor cannot also suppress weapon particles.
 function applyWeaponFx(id,look){
  if(!look||!Object.hasOwn(look,'fx'))return;
  const before=byId(mmos,'items',id);if(!before)fail('Предмет исчез до назначения эффекта.');
  const {fx,...mechanics}=JSON.parse(JSON.stringify(before));
  if(fingerprint(fx??null)===fingerprint(look.fx))return;
  let error,result;
  try{result=mmos.game.updateItem(id,{fx:look.fx});}catch(e){error=e;}
  if(result?.droppedClassIds?.length)fail('Косметический эффект снял ограничение класса с '+before.name);
  const actual=byId(mmos,'items',id);verify(actual,mechanics,before.name+' — параметры после FX');
  if(error||(look.fx?diffs(actual.fx,look.fx).length:actual.fx!=null))
   balanceNotes.push(before.name+': игра не подтвердила запрошенный косметический эффект; сохранён доступный эффект'+(actual.fx?.kind?' ('+actual.fx.kind+')':' без частиц')+'.');
 }
 function applyMobSize(id,scale,defaultSize){
  if(!Number.isFinite(scale))return;
  const before=byId(mmos,'mobs',id);
  if(!before)fail('Моб исчез до изменения размера.');
  if(!(Number.isFinite(defaultSize)&&defaultSize>0)){
   balanceNotes.push(before.name+': базовый размер игры неизвестен; сохранён штатный размер.');return;
  }
  const size=Math.round(defaultSize*scale*1000)/1000;
  if(size===before.size)return;
  const {size:oldSize,...mechanics}=JSON.parse(JSON.stringify(before));
  let error;
  try{mmos.game.updateMobDef(id,{size});}catch(e){error=e;}
  const actual=byId(mmos,'mobs',id);verify(actual,mechanics,before.name+' — параметры после изменения размера');
  if(error||diffs(actual.size,size).length)balanceNotes.push(before.name+': размер '+size+' не полностью принят игрой; сохранено '+(actual.size??'штатное значение')+'.');
 }
 function patchItem(p,look){
  const seed={name:p.name,kind:p.kind};
  for(const k of ['slot','armorType','armamentType','minLevel','quality','classIds'])if(p[k]!==undefined)seed[k]=p[k];
  const id=allocate('items',[seed]);
  const result=mmos.game.updateItem(id,p);
  if(result?.droppedClassIds?.length)fail('Игра сняла ограничение класса с '+p.name);
  // Verify authored mechanics before applying optional presentation fields.
  verify(byId(mmos,'items',id),p,p.name);
  if(p.kind==='gear'){
   const calibration=calibrateGear(mmos,id,curve);
   newGear.push({id,...calibration});
  }
  applyItemLook(id,look);
  applyWeaponFx(id,look);
  return id;
 }
 try{
  for(const row of rows){
   const mode=row.catalog,p=resolve(row.patch),e=resolve(row.extra);
   if(mode==='items'){ids.set(row.key,patchItem(p,e.itemLook));continue;}
   const id=allocate(mode,mode==='gearSets'?[p.name]:mode==='symbols'?[p]:mode==='subclasses'?[e.parent]:[]);ids.set(row.key,id);
   if(mode==='subclasses')verify(byId(mmos,mode,id),{classId:e.parent,released:false},row.name);
   if(mode==='quests'){
    mmos.game.updateQuest(id,p);
    verify(byId(mmos,mode,id),p,row.name);
    if(e.giver){mmos.game.setQuestGiver(id,e.giver,true);verify(byId(mmos,mode,id),{givers:[e.giver]},row.name+' — выдающий');}
   }else if(mode==='achievements'){
    const {name,description,criteria,mode:logic,points,holderCap,hidden,reward}=p;
    mmos.game.updateAchievement(id,{name,description});
    mmos.game.patchOptions(id,{points,holderCap,hidden});
    mmos.game.patchReward(id,reward);
    // Criteria are applied last, after identity/reward verification. Count criteria start tracking now.
    verify(byId(mmos,mode,id),{name,description,points,holderCap,hidden,reward},row.name);
    mmos.game.patchCriteria(id,{criteria,mode:logic});
    verify(byId(mmos,mode,id),{criteria,mode:logic},row.name+' — критерии');
   }else if(mode==='professions'){
    mmos.game.updateProfession(id,p);verify(byId(mmos,mode,id),p,row.name);
    if(e.recipe||e.recipes?.length){
     for(const [recipeIndex,recipeDraft] of (e.recipes||[e.recipe]).entries()){
     const outputDraft=byId(mmos,'items',recipeDraft.outputItemId);
     const calibrated=adjustRecipe(mmos.game,recipeDraft,outputDraft?.kind==='gear'?1:Math.max(1,Math.min(4,outputDraft?.stackSize||1))).recipe;
     const recipeId=mmos.game.createRecipe(id,calibrated);if(e.recipeKey&&recipeIndex===0)ids.set(e.recipeKey,recipeId);
     const recipe=byId(mmos,mode,id)?.recipes?.find(r=>r.id===recipeId);
     verify(recipe,calibrated,row.name+' — рецепт');
     let econ=mmos.game.recipeEconomics?.(recipeId);
     if(econ&&typeof mmos.game.updateRecipe==='function'){
      const output=byId(mmos,'items',recipeDraft.outputItemId),ratio=recipeRatio(econ.inputs?.[0]?.unitPrice,econ.outputUnitPrice,output?.kind==='gear'?1:Math.max(1,Math.min(4,output?.stackSize||1)));
      if(ratio){const adjusted={inputs:[{...recipeDraft.inputs[0],qty:ratio.qty}],outputQty:ratio.outputQty};mmos.game.updateRecipe(recipeId,adjusted);verify(byId(mmos,mode,id)?.recipes?.find(r=>r.id===recipeId),adjusted,row.name+' — баланс рецепта');econ=mmos.game.recipeEconomics(recipeId);}
     }
     balanceNotes.push(row.name+': '+(econ?.outputValue>0?'фактическая маржа '+Math.round(100*(1-econ.inputCost/econ.outputValue))+'% (до комиссий)':'экономика не подтверждена'));
     }
    }else{
     // The official createGatherable also allocates its item. Track it in case the update fails.
     const previousItems=new Set(definitions(mmos.state.sim,'items').map(x=>x.id));
     let gatherId;
     try{gatherId=mmos.game.createGatherable(id);}finally{
      for(const item of definitions(mmos.state.sim,'items'))if(!previousItems.has(item.id))track('items',item.id);
     }
     if(gatherId==null)fail('Игра не создала ресурс профессии.');
     mmos.game.updateGatherable(gatherId,e.gather);
     let gather=byId(mmos,mode,id)?.gatherables?.find(g=>g.id===gatherId);
     // GatherableSnapshot exposes vendorPrice, but the live GatherableDef does not:
     // updateGatherable routes it into the newly created backing ItemDef.
     const {vendorPrice,...gatherFields}=e.gather;
     verify(gather,gatherFields,row.name+' — ресурс');
     if(e.gatherLook){
      const backingId=gather.itemId;let error;
      try{mmos.game.updateGatherable(gatherId,e.gatherLook);}catch(err){error=err;}
      gather=byId(mmos,mode,id)?.gatherables?.find(g=>g.id===gatherId);
      verify(gather,{...gatherFields,itemId:backingId},row.name+' — ресурс после внешности');
      if(error||diffs(gather,e.gatherLook).length)balanceNotes.push(e.gather.name+': игра не подтвердила модель/цвет узла сбора; оставлен доступный визуал.');
     }
     const item=gather&&byId(mmos,'items',gather.itemId);
     if(!item||previousItems.has(gather.itemId))fail('Не создан собственный предмет ресурса.');
     if(item.name!==e.resourceName)mmos.game.updateItem(item.id,{name:e.resourceName});
     verify(byId(mmos,'items',item.id),{name:e.resourceName,...(vendorPrice!==undefined?{vendorPrice}:{})},row.name+' — предмет ресурса');
     applyItemLook(item.id,e.resourceLook);
     if(e.gatherKey)ids.set(e.gatherKey,gatherId);if(e.resourceKey)ids.set(e.resourceKey,gather.itemId);
    }
   }else if(mode==='gearSets'){
    mmos.game.updateGearSet(id,p);verify(byId(mmos,mode,id),p,row.name);
    for(const [i,piece] of e.pieces.entries()){
     const itemId=patchItem(piece,e.pieceLooks?.[i]);if(e.pieceKeys?.[i])ids.set(e.pieceKeys[i],itemId);
     if(mmos.game.assignItemToSet(itemId,id)!=='ok')fail('Не удалось включить предмет в комплект.');
     verify(byId(mmos,'items',itemId),{setId:id},piece.name+' — комплект');
    }
   }else{
    const defaultSize=mode==='mobs'?byId(mmos,mode,id)?.size:undefined;
    mmos.game[specs[mode][1]](id,p);
    verify(byId(mmos,mode,id),p,row.name);
    if(mode==='mobs')applyMobSize(id,e.sizeScale,defaultSize);
   }
  }
  // Later association operations must not silently change a previously authored spell/class.
  for(const row of rows)if(['classes','subclasses','abilities'].includes(row.catalog)){
   const id=ids.get(row.key),p=resolve(row.patch);
   verify(byId(mmos,row.catalog,id),p,row.name+' — итоговая проверка');
   if(row.catalog==='subclasses')verify(byId(mmos,row.catalog,id),{classId:resolve(row.extra.parent),released:false},row.name+' — родительский класс');
  }
  // Read the native meter from the completed world, rather than from the
  // intermediate position in a level batch. Report inversions between
  // comparable newly authored pieces; never inflate stats past the game curve
  // or silently rebalance the player's pre-existing gear.
  const comparable=new Map();
  for(const {id,target} of newGear){
   const item=byId(mmos,'items',id);if(!item)fail('Предмет исчез до итоговой проверки баланса.');
   const power=readGearMeter(mmos.game,id);
   if(power){
    const outside=!acceptablePower(power.score,target.power);
    const live=Number.isFinite(power.target)?' · ориентир редактора '+power.target.toFixed(2)+' ('+power.verdict+')':'';
    const adaptive=target.source!=='set'&&Number.isFinite(power.target)&&!acceptablePower(power.target,target.power);
    balanceNotes.push(item.name+': '+power.score.toFixed(2)+' / фикс. цель '+target.power.toFixed(2)+live+(outside?' — ВНИМАНИЕ: за пределами стабильного баланса, проверьте статы.':'')+(adaptive?' — адаптивная шкала отличается; вкладка «Баланс» позволяет установить кривую.':''));
    const key=fingerprint([item.minLevel,item.slot,item.armorType??null,item.armamentType??null,!!item.twoHanded,item.classIds??null,item.subclassIds??null]);
    if(!comparable.has(key))comparable.set(key,[]);
    comparable.get(key).push({name:item.name,quality:item.quality,score:power.score});
   }else balanceNotes.push(item.name+': черновые статы; шкала силы недоступна, точный баланс не подтверждён.');
  }
  for(const group of comparable.values()){
   const ordered=group.sort((a,b)=>a.quality-b.quality||b.score-a.score);
   let lower=null,highest=null,tier=-1;
   for(const g of ordered){
    if(g.quality!==tier){lower=highest;tier=g.quality;}
    if(lower&&g.score<=lower.score+1e-6)balanceNotes.push(g.name+': ВНИМАНИЕ: более высокая редкость, но сила не выше сравнимого предмета «'+lower.name+'» того же уровня. Проверьте кривую экипировки.');
    if(!highest||g.score>highest.score)highest=g;
   }
  }
  for(const x of created)(results[x.catalog]||(results[x.catalog]=[])).push(x.id);
  Object.defineProperty(results,'balanceNotes',{value:balanceNotes,enumerable:false});
  return results;
 }catch(error){
  const remaining=[];
  for(const x of [...created].reverse()){
   if(!byId(mmos,x.catalog,x.id))continue;
   try{mmos.game[specs[x.catalog][2]](x.id);}catch(e){/* Report leftovers below. */}
  }
  for(const x of created)if(byId(mmos,x.catalog,x.id))remaining.push(x.catalog+' #'+x.id);
  if(remaining.length)throw Error(String(error?.message||error)+'\nНе удалось удалить созданные записи: '+remaining.join(', ')+'. Проверьте копию сохранения.');
  throw Error(String(error?.message||error)+'\nСозданные записи удалены при откате. Счётчики ID и уже выполненные игровые события могут не откатиться.');
 }
}
