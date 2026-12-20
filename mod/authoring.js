// Public operator editor verbs for catalogs whose portable schemas are not in the SDK,
// and for local quest bindings that cannot travel in a portable pack.
// No gameplay mutation until commitDataPlan; only newly allocated definitions are edited.
import { definitions, generateData } from './data.js';
import { adjustRecipe, recipeRatio } from './balance.js';
const ordered=x=>Array.isArray(x)?x.map(ordered):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
const fingerprint=x=>JSON.stringify(ordered(x));
const nameOf=d=>d.name??d.text;
const specs={
 items:['createItem','updateItem','deleteItem'],mobs:['createMobDef','updateMobDef','deleteMobDef'],
 mounts:['createMount','updateMount','deleteMount'],pets:['createPetDef','updatePetDef','deletePetDef'],
 quests:['createQuest','updateQuest','deleteQuest'],reputations:['createReputation','updateReputation','deleteReputation'],
 achievements:['createAchievement','updateAchievement','deleteAchievement'],titles:['createTitle','updateTitle','deleteTitle'],
 professions:['createProfession','updateProfession','deleteProfession'],gearSets:['createGearSet','updateGearSet','deleteGearSet'],symbols:['createSymbol','updateSymbol','deleteSymbol']
};
const byId=(mmos,catalog,id)=>definitions(mmos.state.sim,catalog).find(d=>d.id===id);
const fail=s=>{throw Error(s);};
function requireVerbs(mmos,mode,rows){
 const required=[...specs[mode]];
 if(mode==='quests')required.push('setQuestGiver');
 if(mode==='achievements')required.push('patchCriteria','patchOptions','patchReward');
 if(mode==='professions')required.push(...(rows.some(r=>r.extra.recipe)?['createRecipe']:['createGatherable','updateGatherable','deleteItem']));
 if(mode==='gearSets')required.push('createItem','updateItem','deleteItem','assignItemToSet');
 for(const k of required)if(typeof mmos.game[k]!=='function')fail('Игровой API не поддерживает '+k+'.');
}
function uniqueNames(mmos,mode,rows){
 const existing=new Set(definitions(mmos.state.sim,mode).map(nameOf));
 for(const row of rows){if(existing.has(row.name))fail('Такое имя уже существует: '+row.name+'. Измените seed.');existing.add(row.name);}
 if(mode==='gearSets'){
  const items=new Set(definitions(mmos.state.sim,'items').map(nameOf));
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
 if(rows.some(r=>r.patch.kind==='gear'||r.extra.pieces))notes.push(typeof mmos.game.fitItemsToTarget==='function'?'Экипировка: после создания штатная подгонка к уровню и редкости.':'Экипировка: штатная подгонка недоступна, баланс не подтверждён.');
 return {mode,opt,rows,calibrated,notes,signature:fingerprint(calibrated),kind:'authoring'};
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
export function commitDataPlan(mmos,prepared){
 const {mode,rows,opt}=prepared;
 const current=prepareDataPlan(mmos,mode,rows,opt);
 if(current.signature!==prepared.signature)fail('Предпросмотр устарел, выполните проверку повторно.');
 const created=[],results={},balanceNotes=[];
 function track(catalog,id){
  if(!created.some(x=>x.catalog===catalog&&x.id===id))created.push({catalog,id});
 }
 function allocate(catalog,args=[]){
  const before=new Set(definitions(mmos.state.sim,catalog).map(d=>d.id));
  let id,error;
  try{id=mmos.game[specs[catalog][0]](...args);}catch(e){error=e;}
  const added=definitions(mmos.state.sim,catalog).filter(d=>!before.has(d.id));
  for(const d of added)track(catalog,d.id);
  if(error)throw error;
  if(added.length!==1||!added.some(d=>d.id===id))fail('API не подтвердил создание '+catalog+'.');
  return id;
 }
 function patchItem(p){
  const seed={name:p.name,kind:p.kind};
  for(const k of ['slot','armorType','armamentType','minLevel','quality','classIds'])if(p[k]!==undefined)seed[k]=p[k];
  const id=allocate('items',[seed]);
  const result=mmos.game.updateItem(id,p);
  if(result?.droppedClassIds?.length)fail('Игра сняла ограничение класса с '+p.name);
  // Price/stack normalization is visible from the created definition, and no new graphic is assigned.
  verify(byId(mmos,'items',id),p,p.name);
  if(p.kind==='gear'&&typeof mmos.game.fitItemsToTarget==='function'){
   mmos.game.fitItemsToTarget([id]);
   const {effects,...identity}=p;verify(byId(mmos,'items',id),identity,p.name);
   const power=mmos.game.gearStrength?.(id);balanceNotes.push(p.name+': '+(power?.kind==='ok'?power.score.toFixed(2)+' / '+power.target.toFixed(2)+' ('+power.verdict+')':'сила не определена'));
  }
  return id;
 }
 try{
  for(const row of current.calibrated){
   const p=row.patch,e=row.extra;
   if(mode==='items'){patchItem(p);continue;}
   const id=allocate(mode,mode==='gearSets'?[p.name]:mode==='symbols'?[p]:[]);
   if(mode==='quests'){
    mmos.game.updateQuest(id,p);
    verify(byId(mmos,mode,id),p,row.name);
    mmos.game.setQuestGiver(id,e.giver,true);
    verify(byId(mmos,mode,id),{givers:[e.giver]},row.name+' — выдающий');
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
    if(e.recipe){
     const recipeId=mmos.game.createRecipe(id,e.recipe);
     const recipe=byId(mmos,mode,id)?.recipes?.find(r=>r.id===recipeId);
     verify(recipe,e.recipe,row.name+' — рецепт');
     let econ=mmos.game.recipeEconomics?.(recipeId);
     if(econ&&typeof mmos.game.updateRecipe==='function'){
      const output=byId(mmos,'items',e.recipe.outputItemId),ratio=recipeRatio(econ.inputs?.[0]?.unitPrice,econ.outputUnitPrice,output?.kind==='gear'?1:Math.max(1,Math.min(4,output?.stackSize||1)));
      if(ratio){const adjusted={inputs:[{...e.recipe.inputs[0],qty:ratio.qty}],outputQty:ratio.outputQty};mmos.game.updateRecipe(recipeId,adjusted);verify(byId(mmos,mode,id)?.recipes?.find(r=>r.id===recipeId),adjusted,row.name+' — баланс рецепта');econ=mmos.game.recipeEconomics(recipeId);}
     }
     balanceNotes.push(row.name+': '+(econ?.outputValue>0?'фактическая маржа '+Math.round(100*(1-econ.inputCost/econ.outputValue))+'% (до комиссий)':'экономика не подтверждена'));
    }else{
     // The official createGatherable also allocates its item. Track it in case the update fails.
     const previousItems=new Set(definitions(mmos.state.sim,'items').map(x=>x.id));
     let gatherId;
     try{gatherId=mmos.game.createGatherable(id);}finally{
      for(const item of definitions(mmos.state.sim,'items'))if(!previousItems.has(item.id))track('items',item.id);
     }
     if(gatherId==null)fail('Игра не создала ресурс профессии.');
     mmos.game.updateGatherable(gatherId,e.gather);
     const gather=byId(mmos,mode,id)?.gatherables?.find(g=>g.id===gatherId);
     verify(gather,e.gather,row.name+' — ресурс');
     if(!gather||!byId(mmos,'items',gather.itemId)||previousItems.has(gather.itemId))fail('Не создан собственный предмет ресурса.');
    }
   }else if(mode==='gearSets'){
    mmos.game.updateGearSet(id,p);verify(byId(mmos,mode,id),p,row.name);
    for(const piece of e.pieces){
     const itemId=patchItem(piece);
     if(mmos.game.assignItemToSet(itemId,id)!=='ok')fail('Не удалось включить предмет в комплект.');
     verify(byId(mmos,'items',itemId),{setId:id},piece.name+' — комплект');
    }
   }else{
    mmos.game[specs[mode][1]](id,p);
    verify(byId(mmos,mode,id),p,row.name);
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
