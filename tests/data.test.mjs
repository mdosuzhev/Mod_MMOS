import test from 'node:test';
import assert from 'node:assert/strict';
import {generateData,dataTabs,defaultKind,definitions,dataControls} from '../Mod Content Generator V0.8.3/data.js';
import {prepareDataPlan,prepareBatchPlan,commitDataPlan,prepareGearRepair,commitGearRepair,repairableGear} from '../Mod Content Generator V0.8.3/authoring.js';
import {recipeRatio} from '../Mod Content Generator V0.8.3/balance.js';
import {nativeRows,levelRows,previousCount} from '../Mod Content Generator V0.8.3/batch.js';
import {fitName,createNameAllocator,nameLimit} from '../Mod Content Generator V0.8.3/names.js';
function fixture(){
 const sim={unlocks:{},classes:{defs:[{id:1,name:'Танк',armorType:'heavy',availableRoles:['tank'],armamentTypes:['sword']}],weaponTypes:[{key:'sword',mainHand:true,defaultHands:1,offHand:'dualWield',defaultStyle:'melee'}]},abilities:{defs:[{id:2,name:'Коготь',wielder:'mob'},{id:3,name:'Удар',wielder:'player'}]},items:{defs:[{id:4,name:'Руда',kind:'material'},{id:5,name:'Зелье',kind:'consumable'}]},mobDefs:{defs:[{id:6,name:'Волк'}]},mounts:{defs:[{id:7,name:'Лошадь',tier:1,speed:1.3}]},petDefs:{defs:[]},quests:{defs:[]},reputations:{defs:[{id:8,name:'Гильдия'}]},achievements:{defs:[]},titles:{defs:[{id:9,text:'Славный'}]},professions:{defs:[{id:10,name:'Алхимия',recipes:[{id:11,name:'Зелье',requiredLevel:1,outputItemId:5}],gatherables:[]}]},gearSets:{defs:[]},symbols:{defs:[]},races:{defs:[]},settlements:[{id:12,kind:'city',name:'Столица',features:['questGiver']},{id:13,kind:'town',name:'Деревня',features:[]}],npcs:[],mobSpawners:[{id:14,mobDefId:6,x:10,y:15,minLevel:1,maxLevel:5,maxMobs:3}]};
 const game={};let counter=100;let writes=0;
 const get=(cat,id)=>definitions(sim,cat).find(x=>x.id===id);
 const catalogMap={items:'items',mobs:'mobDefs',mounts:'mounts',pets:'petDefs',quests:'quests',reputations:'reputations',achievements:'achievements',titles:'titles',professions:'professions',gearSets:'gearSets',symbols:'symbols',classes:'classes',abilities:'abilities',races:'races'};
 const apiMap={items:'Item',mobs:'MobDef',mounts:'Mount',pets:'PetDef',quests:'Quest',reputations:'Reputation',achievements:'Achievement',titles:'Title',professions:'Profession',gearSets:'GearSet',symbols:'Symbol',classes:'Class',abilities:'Ability',races:'Race'};
 function capPatch(cat,p){
  if(!p||typeof p!=='object')return p;
  return {...p,...(typeof p.name==='string'?{name:p.name.trim().slice(0,cat==='achievements'?32:40)}:{}),...(cat==='titles'&&typeof p.text==='string'?{text:p.text.trim().slice(0,24)}:{})};
 }
 for(const [cat,suffix] of Object.entries(apiMap)){
  game['create'+suffix]=(p)=>{writes++;const id=counter++;sim[catalogMap[cat]].defs.push({id,...(cat==='professions'?{recipes:[],gatherables:[]}:cat==='quests'?{givers:[]}:cat==='mobs'?{size:1}:{}),...(p&&typeof p==='object'?structuredClone(capPatch(cat,p)): {})});return id;};
  game['update'+suffix]=(id,p)=>{writes++;Object.assign(get(cat,id),structuredClone(capPatch(cat,p)));};
  game['delete'+suffix]=(id)=>{writes++;sim[catalogMap[cat]].defs=sim[catalogMap[cat]].defs.filter(d=>d.id!==id);};
 }
 // Model the engine's observed symbol clamp on both native creation and updates.
 const clamp=v=>Math.min(24,Math.max(0,Math.round(v)));
 const clampPrims=ps=>ps.map(p=>({...p,...(p.pts?{pts:p.pts.map(clamp)}:{x:clamp(p.x),y:clamp(p.y),r:clamp(p.r)}),...(p.w===undefined?{}:{w:clamp(p.w)})}));
 const createSymbol=game.createSymbol,updateSymbol=game.updateSymbol;
 game.createSymbol=p=>createSymbol({...p,prims:clampPrims(p.prims)});
 game.updateSymbol=(id,p)=>updateSymbol(id,{...p,prims:clampPrims(p.prims)});
 // Native Ability editor clamps the inactive chain and terrain parameters even for direct attacks.
 const updateAbility=game.updateAbility;
 game.updateAbility=(id,p)=>updateAbility(id,{...p,range:p.selfOnly?0:p.range,chainTargets:Math.max(2,p.chainTargets??2),chainRange:Math.max(1,p.chainRange??1),terrainDuration:Math.max(1,p.terrainDuration??1),terrainAnchor:p.terrainAnchor??'target'});
 sim.classes.subclasses=[];
 game.createSubclass=parent=>{writes++;const id=counter++;sim.classes.subclasses.push({id,classId:parent,released:false});return id;};
 game.updateSubclass=(id,p)=>{writes++;Object.assign(sim.classes.subclasses.find(d=>d.id===id),structuredClone(capPatch('subclasses',p)));};
 game.deleteSubclass=id=>{writes++;sim.classes.subclasses=sim.classes.subclasses.filter(d=>d.id!==id);};
 game.setQuestGiver=(id,g,on)=>{writes++;get('quests',id).givers=on?[structuredClone(g)]:[];};
 game.patchCriteria=(id,p)=>game.updateAchievement(id,p);
 game.patchOptions=(id,p)=>game.updateAchievement(id,p);
 game.patchReward=(id,reward)=>game.updateAchievement(id,{reward});
 game.createRecipe=(id,p)=>{writes++;const r={id:counter++,...structuredClone(capPatch('recipes',p))};get('professions',id).recipes.push(r);return r.id;};
 game.createGatherable=(id)=>{const itemId=game.createItem({kind:'gatherable',name:'Default'});const g={id:counter++,itemId};get('professions',id).gatherables.push(g);return g.id;};
 game.updateGatherable=(id,p)=>{writes++;const g=sim.professions.defs.flatMap(d=>d.gatherables||[]).find(x=>x.id===id);const {vendorPrice,...fields}=p;Object.assign(g,structuredClone(capPatch('gatherables',fields)));if(vendorPrice!==undefined)Object.assign(get('items',g.itemId),{vendorPrice,vendorPriceAuto:false});};
 game.assignItemToSet=(id,setId)=>{writes++;get('items',id).setId=setId;return 'ok';};
 return {sim,mmos:{state:{sim},game},writes:()=>writes};
}
const opts={mobs:{a:'2',b:'4',c:'8'},mounts:{},pets:{a:'2'},quests:{kind:'visit',a:'city:12',b:'town:13',c:'5',d:'9',e:'8'},reputations:{a:'9'},achievements:{kind:'mobKills',a:'6',b:'9'},titles:{kind:'mixed'},items:{kind:'gear',a:'1',b:'3'},gearSets:{a:'1'},professions:{kind:'craft',a:'4',b:'5'}};
for(const [mode] of dataTabs)test(mode+' deterministic draft, read-only preview, valid new definitions',()=>{
 const {sim,mmos,writes}=fixture();
 const opt={count:3,seed:42,level:3,kind:defaultKind(mode),style:'melee',...opts[mode]};
 const rows=generateData(sim,mode,opt);
 assert.deepEqual(rows,generateData(sim,mode,opt));assert.equal(rows.length,3);
 assert.equal(new Set(rows.map(r=>r.name)).size,3);
 const old=structuredClone(sim),plan=prepareDataPlan(mmos,mode,rows,opt);
 assert.equal(writes(),0);assert.deepEqual(sim,old);
 const result=commitDataPlan(mmos,plan);
 assert.equal(result[mode].length,3);assert.ok(writes()>0);
 // No edits to previous definitions or existing placements.
 for(const cat of ['items','mobs','mounts','pets','quests','reputations','achievements','titles','professions','gearSets','symbols']){
  for(const d of definitions(old,cat))assert.deepEqual(definitions(sim,cat).find(x=>x.id===d.id),d);
 }
 assert.deepEqual(sim.settlements,old.settlements);assert.deepEqual(sim.mobSpawners,old.mobSpawners);
 assert.throws(()=>prepareDataPlan(mmos,mode,rows,opt),/существует/);
});
test('gathering profession gets a new unplaced source and backing item',()=>{
 const {sim,mmos}=fixture(),opt={count:2,seed:3,kind:'gather',level:1};
 const result=commitDataPlan(mmos,prepareDataPlan(mmos,'professions',generateData(sim,'professions',opt),opt));
 assert.equal(result.professions.length,2);assert.equal(result.items.length,2);
});
for(const [kind,b] of [['kill','0'],['profession','craft:11']])test('quest uses actual local '+kind+' target',()=>{
 const {sim,mmos}=fixture(),opt={count:1,seed:3,kind,a:'city:12',b,level:3};
 const rows=generateData(sim,'quests',opt),result=commitDataPlan(mmos,prepareDataPlan(mmos,'quests',rows,opt));
 const quest=sim.quests.defs.find(q=>q.id===result.quests[0]);
 assert.equal(quest.objective.type,kind);assert.deepEqual(quest.givers,[{kind:'city',id:12}]);
 assert.ok(dataControls(sim,'quests',opt).find(c=>c.key==='b').options.some(([k])=>k===b));
});
test('changed camp target or missing linked item aborts before any writes',()=>{
 const {sim,mmos,writes}=fixture();
 const opt={count:1,seed:3,kind:'kill',a:'city:12',b:'0',level:3,c:'5'};
 const plan=prepareDataPlan(mmos,'quests',generateData(sim,'quests',opt),opt);
 sim.mobSpawners[0].id=999;
 assert.throws(()=>commitDataPlan(mmos,plan),/изменились/);assert.equal(writes(),0);
});
test('unlocked content remains under scenario controls',()=>{
 const {sim}=fixture();sim.unlocks.items=false;
 assert.throws(()=>generateData(sim,'items',{count:1,seed:1,kind:'material'}),/Не открыты исследования: Предметы/);
});
test('rollback removes only newly created definitions on changed field',()=>{
 const {sim,mmos}=fixture(),opt={count:3,seed:5,kind:'gear',a:'1',level:3};
 const plan=prepareDataPlan(mmos,'items',generateData(sim,'items',opt),opt),old=structuredClone(sim.items.defs);
 const original=mmos.game.updateItem;
 let n=0;mmos.game.updateItem=(id,p)=>{original(id,p);if(++n===2)original(id,{classIds:null});};
 assert.throws(()=>commitDataPlan(mmos,plan),/удалены при откате/);
 assert.deepEqual(sim.items.defs,old);
});
test('recipe must not consume output itself and quest cannot target its giver',()=>{
 const {sim}=fixture();
 assert.throws(()=>generateData(sim,'professions',{count:1,seed:1,kind:'craft',a:'4',b:'4'}),/разные/);
 assert.throws(()=>generateData(sim,'quests',{count:1,seed:1,kind:'visit',a:'city:12',b:'city:12',level:1}),/отличаться/);
});
test('automatic city quests select existing destinations, camps or profession sources',()=>{
 const {sim,mmos}=fixture(),opt={count:12,seed:77,kind:'auto',a:'city:12',level:3,f:'daily'};
 const rows=generateData(sim,'quests',opt);
 assert.ok(new Set(rows.map(r=>r.patch.objective.type)).size>=2);
 assert.ok(rows.every(r=>r.patch.repeatable&&r.patch.cooldownDays===1));
 const plan=prepareDataPlan(mmos,'quests',rows,opt);
 assert.equal(commitDataPlan(mmos,plan).quests.length,12);
});
test('subclass-specific gear and mount/pet loot reference existing definitions',()=>{
 const {sim,mmos}=fixture();
 sim.classes.subclasses=[{id:15,name:'Рыцарь',classId:1,armorType:'medium',role:'damage'}];
 sim.petDefs.defs.push({id:16,name:'Ворон'});
 const gear={count:1,seed:4,kind:'gear',a:'1',c:'15',level:3};
 const rows=generateData(sim,'items',gear);
 assert.deepEqual(rows[0].patch.subclassIds,[15]);assert.equal(rows[0].patch.armorType,'medium');
 commitDataPlan(mmos,prepareDataPlan(mmos,'items',rows,gear));
 const mob={count:1,seed:4,style:'melee',a:'2',d:'7',e:'16'};
 const m=generateData(sim,'mobs',mob)[0];
 assert.deepEqual(m.patch.dropTable,[{itemId:-2,mountId:7,chance:1},{itemId:-4,petId:16,chance:2}]);
});

test('gear level range and chosen rarity, game scaling limited to new IDs',()=>{
 const {sim,mmos}=fixture(),opt={count:3,seed:1,kind:'gear',a:'1',level:5,levelMax:15,quality:'3'};
 const rows=generateData(sim,'items',opt);
 assert.deepEqual(rows.map(r=>r.patch.minLevel),[5,15,6]);assert.ok(rows.every(r=>r.patch.quality===3));
 mmos.game.fitItemsToTarget=()=>{throw Error('adaptive fitter must not run');};
 mmos.game.gearStrength=id=>({kind:'ok',score:sim.items.defs.find(p=>p.id===id).effects.reduce((n,e)=>n+Math.abs(e.amount),0),target:9999,basis:'gear',verdict:'veryWeak'});
 const r=commitDataPlan(mmos,prepareDataPlan(mmos,'items',rows,opt));
 assert.equal(r.items.length,3);assert.equal(r.balanceNotes.length,3);assert.ok(r.balanceNotes.every(n=>n.includes('фикс. цель')));
});
test('profession output and input requirements, price ratio and market recalculation',()=>{
 const {sim,mmos}=fixture();
 sim.items.defs.push({id:40,name:'Броня',kind:'gear',minLevel:20,stackSize:1});
 sim.professions.defs[0].gatherables.push({id:41,name:'Руда',requiredLevel:23,itemId:4});
 const opt={count:1,seed:1,kind:'craft',a:'4',b:'40',level:7};
 const rows=generateData(sim,'professions',opt);
 assert.equal(rows[0].extra.recipe.requiredLevel,23);
 assert.equal(recipeRatio(3,15,1).qty,4);assert.equal(recipeRatio(0,15,1),null);
 mmos.game.getItemMarketValue=id=>({value:id===4?3:15});
 const plan=prepareDataPlan(mmos,'professions',rows,opt);
 assert.equal(plan.calibrated[0].extra.recipe.inputs[0].qty,4);
 mmos.game.recipeEconomics=()=>({inputs:[{unitPrice:3}],inputCost:12,outputUnitPrice:15,outputValue:15});
 mmos.game.updateRecipe=(id,p)=>{const r=sim.professions.defs.flatMap(x=>x.recipes||[]).find(x=>x.id===id);Object.assign(r,p);};
 const result=commitDataPlan(mmos,plan);
 assert.ok(result.balanceNotes[0].includes('20%'));
});
test('gatherables scale by selected level range',()=>{
 const {sim}=fixture();
 const r=generateData(sim,'professions',{kind:'gather',level:5,levelMax:25,count:3,seed:1});
 assert.deepEqual(r.map(x=>x.extra.gather.requiredLevel),[5,25,6]);
 assert.ok(r[0].extra.gather.vendorPrice<r[2].extra.gather.vendorPrice);
});

test('disabled managed packs and unavailable entries never appear as candidates',()=>{
 const {sim}=fixture();sim.contentPacks={installations:[{enabled:false,entries:{mobs:{wolf:6},items:{ore:4}}}]};
 sim.mobDefs.defs.push({id:80,name:'Доступный моб'},{id:81,name:'Недоступный',unavailable:true});
 const o=dataControls(sim,'achievements',{kind:'mobKills'}).find(c=>c.key==='a').options;
 assert.ok(!o.some(([k])=>k==='6'||k==='81'));assert.ok(o.some(([k])=>k==='80'));
 assert.throws(()=>generateData(sim,'achievements',{count:1,kind:'mobKills',a:'6',seed:1}),/исчезла/);
 assert.throws(()=>generateData(sim,'quests',{count:1,kind:'kill',a:'city:12',b:'0',seed:1,level:2}),/лагерь/);
});
test('extending same seed is count-independent and creates only missing suffix',()=>{
 const {sim,mmos}=fixture(),opt={version:6,mode:'items',seed:14,count:5,kind:'material',level:1,levelMax:10,quality:'auto',style:'magic'};
 const first=generateData(sim,'items',opt),large=generateData(sim,'items',{...opt,count:20});
 assert.deepEqual(large.slice(0,5),first);
 commitDataPlan(mmos,prepareDataPlan(mmos,'items',first,opt));
 const next={...opt,count:20,skip:previousCount([JSON.stringify({...opt,version:5})],{...opt,count:20}),skipExisting:true};
 assert.equal(next.skip,5);
 const remainder=generateData(sim,'items',next);assert.equal(remainder.length,15);
 assert.equal(commitDataPlan(mmos,prepareDataPlan(mmos,'items',remainder,next)).items.length,15);
});
test('fresh install with no sample classes or abilities: new symbols for classes and subclasses',()=>{
 const {sim,mmos,writes}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'},{key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:20,seed:9,subclasses:2,dualMode:'auto',autoAbilities:true};
 const build=()=>nativeRows(sim,'classes',opt),rows=build();
 assert.equal(rows.filter(r=>r.catalog==='classes').length,20);assert.equal(rows.filter(r=>r.catalog==='subclasses').length,40);
 const plan=prepareBatchPlan(mmos,rows,build);assert.equal(writes(),0);
 const result=commitDataPlan(mmos,plan);assert.equal(result.classes.length,20);assert.equal(result.subclasses.length,40);assert.equal(result.symbols.length,60);
 assert.ok(sim.classes.subclasses.every(s=>s.symbol.startsWith('sym-')&&s.abilityIds.length===1));
 assert.equal(new Set(sim.classes.subclasses.map(s=>s.symbol)).size,40);
});
test('random mob style and original skills in empty ability catalog',()=>{
 const {sim,mmos}=fixture();sim.abilities.defs=[];const opt={count:9,seed:66,style:'random',a:'random',level:4};
 const rows=generateData(sim,'mobs',opt);assert.ok(new Set(rows.map(r=>r.patch.attackStyle)).size>1);
 const result=commitDataPlan(mmos,prepareDataPlan(mmos,'mobs',rows,opt));assert.equal(result.abilities.length,9);assert.equal(result.mobs.length,9);
 assert.ok(sim.mobDefs.defs.filter(m=>result.mobs.includes(m.id)).every(m=>result.abilities.includes(m.abilityIds[0])));
});
test('level 1–5 bundle covers each class, includes offhand where supported and linked loot, quests and crafts',()=>{
 const {sim,mmos,writes}=fixture();sim.settlements=[];sim.npcs=[];sim.classes.defs[0].dualWield=true;
 sim.classes.weaponTypes.push({key:'bow',defaultStyle:'ranged',mainHand:true,defaultHands:2,offHand:'no'});
 sim.classes.defs.push({id:50,name:'Лучник',armorType:'light',attackStyle:'ranged',armamentTypes:['bow'],availableRoles:['damage'],dualWield:false},{id:51,name:'Отключённый',armorType:'cloth',armamentTypes:['bow']});
 sim.contentPacks={installations:[{enabled:false,entries:{classes:{retired:51}}}]};
 const opt={level:1,levelMax:5,quality:'auto',seed:123},build=()=>levelRows(sim,opt),rows=build();
 const sets=rows.filter(r=>r.catalog==='gearSets');assert.equal(sets.length,4);
 assert.deepEqual([...new Set(sets.flatMap(s=>s.extra.pieces.map(p=>p.minLevel)))],[2,4]);
 assert.ok(sets.filter(s=>s.extra.pieces[0].classIds[0]===1).every(s=>s.extra.pieces.length===4));
 assert.ok(sets.filter(s=>s.extra.pieces[0].classIds[0]===50).every(s=>s.extra.pieces.length===3&&s.extra.pieces.find(p=>p.slot==='weapon').twoHanded));
 const plan=prepareBatchPlan(mmos,rows,build);assert.equal(writes(),0);
 const result=commitDataPlan(mmos,plan);assert.equal(result.gearSets.length,4);assert.equal(result.quests.length,2);
 const mobs=sim.mobDefs.defs.filter(m=>result.mobs.includes(m.id)),items=sim.items.defs.filter(d=>result.items.includes(d.id)&&d.kind==='gear');
 assert.ok(items.every(item=>mobs.some(m=>m.dropTable.some(d=>d.itemId===item.id))));
 assert.ok(sim.quests.defs.every(q=>q.givers.length===0&&q.objective.sourceId>=100));
 const craft=sim.professions.defs.find(p=>result.professions.includes(p.id)&&p.recipes.length);assert.equal(craft.recipes.length,6);
 assert.ok(craft.recipes.every(r=>result.items.includes(r.outputItemId)&&result.items.includes(r.inputs[0].itemId)));
 assert.throws(()=>prepareBatchPlan(mmos,build(),build),/существует/);
});

test('gatherable price is stored only on backing item, and matches the draft',()=>{
 const {sim,mmos}=fixture(),opt={count:4,seed:3,kind:'gather',level:1,levelMax:60};
 const rows=generateData(sim,'professions',opt);
 const result=commitDataPlan(mmos,prepareDataPlan(mmos,'professions',rows,opt));
 assert.equal(result.professions.length,4);
 for(const [i,id] of result.professions.entries()){
  const gather=sim.professions.defs.find(p=>p.id===id).gatherables[0];
  assert.equal(gather.vendorPrice,undefined);
  assert.equal(sim.items.defs.find(d=>d.id===gather.itemId).vendorPrice,rows[i].extra.gather.vendorPrice);
 }
});
test('wrong backing item price still rejects and rolls back newly created definitions',()=>{
 const {sim,mmos}=fixture(),opt={count:1,seed:3,kind:'gather',level:1};
 const old=structuredClone(sim),update=mmos.game.updateGatherable;
 mmos.game.updateGatherable=(id,p)=>update(id,{...p,vendorPrice:999});
 assert.throws(()=>commitDataPlan(mmos,prepareDataPlan(mmos,'professions',generateData(sim,'professions',opt),opt)),/предмет ресурса.*vendorPrice/);
 assert.deepEqual(sim,old);
});

test('reported seed: four classes now survive symbol geometry clamp and can seed a level bundle',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'},{key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:4,seed:parseInt('gsn5v0',36),subclasses:0,dualMode:'auto',autoAbilities:true};
 const build=()=>nativeRows(sim,'classes',opt);
 assert.throws(()=>levelRows(sim,{level:1,levelMax:5,seed:1}),/Сначала создайте/);
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build));
 assert.equal(result.classes.length,4);assert.equal(result.symbols.length,4);
 assert.ok(sim.symbols.defs.every(s=>s.prims.every(p=>p.pts?p.pts.every(x=>Number.isInteger(x)&&x>=0&&x<=24):[p.x,p.y,p.r].every(x=>Number.isInteger(x)&&x>=0&&x<=24))));
 assert.equal(levelRows(sim,{level:1,levelMax:5,seed:1}).filter(r=>r.catalog==='gearSets').length,8);
});

test('reported berserker and subclass survive native ability minimums; direct attack remains direct',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 const opt={mode:'classes',count:1,seed:parseInt('gsn5v0',36),subclasses:1,dualMode:'auto',autoAbilities:true};
 const build=()=>nativeRows(sim,'classes',opt),rows=build();
 assert.equal(rows.length,8);
 assert.ok(rows.filter(r=>r.catalog==='abilities').every(r=>!('chainTargets' in r.patch)&&!('chainRange' in r.patch)&&!('terrainDuration' in r.patch)&&r.patch.delivery==='direct'));
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(result.classes.length,1);assert.equal(result.subclasses.length,1);assert.equal(result.abilities.length,4);
 for(const a of sim.abilities.defs){assert.equal(a.delivery,'direct');assert.equal(a.chainTargets,2);assert.equal(a.chainRange,1);assert.equal(a.terrainDuration,1);}
 const strike=sim.abilities.defs.find(a=>a.name.startsWith('Рассекающий удар'));assert.equal(strike.effects[0].amount,12);assert.equal(strike.range,2);assert.deepEqual(strike.classIds,result.classes);
});
test('meaningful ability changes still abort and rollback',()=>{
 const {sim,mmos}=fixture(),opt={mode:'abilities',count:1,seed:4,wielder:'player',style:'melee',role:'damage',minLevel:1,maxLevel:1,classId:1};
 const build=()=>nativeRows(sim,'abilities',opt),old=structuredClone(sim),update=mmos.game.updateAbility;
 mmos.game.updateAbility=(id,p)=>update(id,{...p,delivery:'chain'});
 assert.throws(()=>commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build)),/delivery/);
 assert.deepEqual(sim,old);
});

test('reported ranger seed 1: retreat self-only range zero and two subclass skills remain attached',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'},{key:'crossbow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:1,seed:1,subclasses:2,dualMode:'auto',autoAbilities:true};
 const build=()=>nativeRows(sim,'classes',opt),rows=build();
 assert.equal(rows.length,11);
 assert.equal(rows.find(r=>r.name.startsWith('Отступление')).patch.range,0);
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(result.classes.length,1);assert.equal(result.subclasses.length,2);assert.equal(result.abilities.length,5);
 const retreat=sim.abilities.defs.find(a=>a.name.startsWith('Отступление'));
 assert.equal(retreat.range,0);assert.equal(retreat.selfOnly,true);assert.equal(retreat.target,'ally');assert.equal(retreat.effects[0].kind,'absorb');
 for(const sub of sim.classes.subclasses){assert.equal(sub.classId,result.classes[0]);assert.equal(sub.abilityIds.length,1);const skill=sim.abilities.defs.find(a=>a.id===sub.abilityIds[0]);assert.deepEqual(skill.classIds,[]);assert.equal(skill.allowAll,false);}
 assert.equal(sim.abilities.defs.find(a=>a.name.startsWith('Прицельный выстрел')).range,8);
});
test('all six archetypes with four subclass variants survive engine ability clamps across seeds',()=>{
 for(const seed of [1,2,9,83,parseInt('gsn5v0',36),4294967295]){
  const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
  sim.classes.weaponTypes.push({key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'},{key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
  const opt={mode:'classes',count:6,seed,subclasses:4,dualMode:'auto',autoAbilities:true},build=()=>nativeRows(sim,'classes',opt);
  const result=commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build));
  assert.equal(result.classes.length,6);assert.equal(result.subclasses.length,24);assert.equal(result.abilities.length,42);
  assert.ok(sim.abilities.defs.filter(a=>a.selfOnly).every(a=>a.range===0&&a.target==='ally'));
  assert.ok(sim.abilities.defs.filter(a=>!a.selfOnly).every(a=>a.range===2||a.range===8));
 }
});
test('standalone spells: all roles and styles, plus mob moves, respect targets and native defaults',()=>{
 for(const role of ['damage','tank','healer','support'])for(const style of ['melee','ranged','magic']){
  const {sim,mmos}=fixture(),opt={mode:'abilities',count:24,seed:17,role,style,wielder:'player',classId:1,minLevel:1,maxLevel:60},build=()=>nativeRows(sim,'abilities',opt);
  const result=commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build));assert.equal(result.abilities.length,24);
  assert.ok(sim.abilities.defs.filter(a=>a.selfOnly).every(a=>a.range===0));
  assert.ok(sim.abilities.defs.filter(a=>result.abilities.includes(a.id)).every(a=>a.classIds.includes(1)&&a.delivery==='direct'));
 }
 for(const style of ['melee','ranged','magic']){
  const {sim,mmos}=fixture(),opt={mode:'abilities',count:24,seed:17,role:'damage',style,wielder:'mob',classId:null,minLevel:1,maxLevel:60},build=()=>nativeRows(sim,'abilities',opt);
  const result=commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build));assert.equal(result.abilities.length,24);
  assert.ok(sim.abilities.defs.filter(a=>result.abilities.includes(a.id)).every(a=>a.wielder==='mob'&&a.classIds.length===0&&a.cost.resource===0));
 }
});
test('ability contradiction is rejected before writes',()=>{
 const {sim,mmos,writes}=fixture(),opt={mode:'abilities',count:1,seed:1,role:'damage',style:'melee',wielder:'player',classId:1,minLevel:1,maxLevel:1};
 const bad=()=>nativeRows(sim,'abilities',opt).map(r=>r.catalog==='abilities'?{...r,patch:{...r.patch,selfOnly:true,range:8}}:r);
 assert.throws(()=>prepareBatchPlan(mmos,bad(),bad),/дальность 0/);assert.equal(writes(),0);
});

test('subclass attachment may not silently corrupt earlier class ability ownership',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:1,seed:1,subclasses:1,dualMode:'auto',autoAbilities:true},build=()=>nativeRows(sim,'classes',opt),old=structuredClone(sim);
 const update=mmos.game.updateSubclass;
 mmos.game.updateSubclass=(id,p)=>{update(id,p);sim.abilities.defs.find(a=>a.classIds?.length).classIds=[];};
 assert.throws(()=>commitDataPlan(mmos,prepareBatchPlan(mmos,build(),build)),/итоговая проверка.*classIds/);
 assert.deepEqual(sim,old);
});

test('reported executioner symbol previously truncated: all 11 records fit name clamp and land correctly',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 const opt={mode:'classes',count:1,seed:parseInt('gsn5v0',36),subclasses:2,dualMode:'auto',autoAbilities:true},build=()=>nativeRows(sim,'classes',opt),rows=build();
 assert.equal(rows.length,11);
 assert.ok(rows.every(r=>r.name.length<=40));
 const symbol=rows.find(r=>r.catalog==='symbols'&&r.name.startsWith('Знак: Палач'));
 assert.ok(symbol);assert.equal(symbol.name,symbol.patch.name);
 assert.notEqual(symbol.name,'Знак: Палач (Берсерк Бури · gsn5v0-2-v6a');
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(result.symbols.length,3);assert.equal(result.subclasses.length,2);assert.equal(result.abilities.length,5);
 assert.equal(sim.symbols.defs.find(s=>s.id===result.symbols[1]).name,symbol.name);
});
test('legacy codes are removed and natural collision variants remain deterministic',()=>{
 const prefix='Знак: Очень длинное одинаковое начало имени · ';
 const claim=createNameAllocator(13);
 const a=claim(prefix+'seed-123-1','symbols','a'),b=claim(prefix+'seed-123-2','symbols','b');
 assert.notEqual(a,b);assert.ok(a.length<=40&&b.length<=40);assert.equal(fitName(a,'symbols'),a);
 assert.ok(fitName('Очень длинный титул с уникальным названием · 123','titles').length<=24);
 const emoji=fitName('😀'.repeat(50)+' unique','symbols');assert.ok(emoji.length<=40&&!/[\uD800-\uDBFF]$/.test(emoji));
});
test('maximum class generation: names fit and are unique per catalog, prefix stable when count grows',()=>{
 const {sim}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'},{key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:50,seed:4294967295,subclasses:4,dualMode:'auto',autoAbilities:true};
 const rows=nativeRows(sim,'classes',opt),small=nativeRows(sim,'classes',{...opt,count:5});
 assert.deepEqual(rows.slice(0,small.length),small);
 assert.ok(rows.every(r=>r.name.length<=40));
 for(const cat of ['classes','subclasses','symbols','abilities']){const names=rows.filter(r=>r.catalog===cat).map(r=>r.name);assert.equal(new Set(names).size,names.length);}
});
test('long class name in a level bundle: nested gear, gathering and recipes pass length caps and links',()=>{
 const {sim,mmos}=fixture();sim.classes.defs[0].name='Страж древнейшего рубежа северных земель и дальних долин · 123456z';
 const opt={level:1,levelMax:5,seed:4294967295},build=()=>levelRows(sim,opt),rows=build();
 for(const r of rows){
  assert.ok(r.name.length<=nameLimit(r.catalog));
  for(const p of r.extra.pieces||[])assert.ok(p.name.length<=40);
  if(r.extra.gather)assert.ok(r.extra.gather.name.length<=40);
  for(const recipe of r.extra.recipes||[])assert.ok(recipe.name.length<=40);
 }
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));assert.equal(result.gearSets.length,2);assert.ok(result.items.length>5);
});

test('reported tier 1–5 seed gsn5v0: 25 rows import with exact 24-character title cap',()=>{
 const {sim,mmos}=fixture();
 sim.classes.defs=[{id:8,name:'Следопыт Сумерек · 1-2-v6a1-1',armorType:'light',attackStyle:'ranged',armamentTypes:['bow','crossbow'],availableRoles:['damage'],dualWield:false}];
 sim.classes.weaponTypes.push({key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'},{key:'crossbow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 sim.abilities.defs=[];sim.settlements=[];sim.npcs=[];
 const opt={level:1,levelMax:5,seed:parseInt('gsn5v0',36),quality:'auto',giver:'none'},build=()=>levelRows(sim,opt),rows=build();
 assert.equal(rows.length,25);
 const title=rows.find(r=>r.catalog==='titles');
 assert.equal(title.name,'Защитник рубежа');
 assert.equal(title.patch.text,title.name);assert.ok(title.name.length<=24);
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 const titleId=result.titles[0];
 assert.equal(sim.titles.defs.find(t=>t.id===titleId).text,title.name);
 assert.equal(sim.reputations.defs.find(r=>r.id===result.reputations[0]).titleRewards.revered,titleId);
 assert.equal(sim.achievements.defs.find(a=>a.id===result.achievements[0]).reward.titleId,titleId);
 assert.equal(result.gearSets.length,2);
 assert.equal(result.mobs.length,3);assert.equal(result.professions.length,2);assert.equal(result.quests.length,2);
});
test('title limit: preserve 24 characters, distinguish full seeds, validate 25-character draft before writes',()=>{
 const {mmos,writes}=fixture();
 const exact='Хранитель далёкого света';assert.equal(exact.length,24);
 assert.equal(fitName(exact,'titles'),exact);
 const raw='Защитник рубежа · 01zir8e';
 const claim=createNameAllocator(1);const old=claim(raw,'titles','a'),other=claim(raw+'-1','titles','b');
 assert.notEqual(old,other);assert.ok(old.length<=24&&other.length<=24);
 const bad={catalog:'titles',key:'test-title',name:raw,patch:{text:raw,position:'prefix'},extra:{}};
 assert.throws(()=>prepareBatchPlan(mmos,[bad],()=>[bad]),/Недопустимая длина имени titles/);
 assert.equal(writes(),0);
});
test('standalone titles remain deterministic and unique across count extensions and seeds',()=>{
 const {sim,mmos}=fixture();
 for(const kind of ['mixed','prefix','suffix']){
  const opt={count:20,seed:parseInt('gsn5v0',36)+(kind==='prefix'?1:kind==='suffix'?2:0),kind,skipExisting:true};
  const rows=generateData(sim,'titles',opt),smaller=generateData(sim,'titles',{...opt,count:5});
  assert.deepEqual(rows.slice(0,5),smaller);
  assert.ok(rows.every(r=>r.name.length<=24&&r.name===r.patch.text));
  assert.equal(new Set(rows.map(r=>r.name)).size,rows.length);
  const result=commitDataPlan(mmos,prepareDataPlan(mmos,'titles',rows,opt));
  assert.equal(result.titles.length,20);
 }
});

function assertNaturalNames(rows){
 const names=[];
 for(const r of rows){
  names.push([r.catalog||'items',r.name]);
  if(r.catalog==='titles'||r.patch.text!==undefined)assert.equal(r.patch.text,r.name);
  else assert.equal(r.patch.name,r.name);
  for(const p of r.extra?.pieces||[])names.push(['items',p.name]);
  if(r.extra?.gather)names.push(['gatherables',r.extra.gather.name],['items',r.extra.resourceName]);
  for(const recipe of [...(r.extra?.recipes||[]),...(r.extra?.recipe?[r.extra.recipe]:[])])names.push(['recipes',recipe.name]);
 }
 for(const [cat,name] of names){
  assert.ok(name?.length>0&&name.length<=nameLimit(cat),cat+': '+name);
  assert.ok(!/[a-z0-9·#]/iu.test(name),'Technical label: '+name);
 }
}
test('all separate data generators produce natural names in drafts and final definitions',()=>{
 for(const [mode] of dataTabs){
  const {sim,mmos}=fixture(),opt={count:mode==='gearSets'?6:20,seed:42,level:3,kind:defaultKind(mode),style:'melee',...opts[mode],skipExisting:true};
  if(mode==='mobs'){opt.style='random';opt.a='random';}
  const rows=generateData(sim,mode,opt);
  assertNaturalNames(rows.map(r=>({...r,catalog:mode})));
  const plan=prepareDataPlan(mmos,mode,rows,opt);assertNaturalNames(plan.calibrated);
  const result=commitDataPlan(mmos,plan);
  for(const cat of Object.keys(result))for(const id of result[cat]){
   const def=definitions(sim,cat).find(d=>d.id===id);
   if(def)assert.ok(!/[a-z0-9·#]/iu.test(def.name??def.text),'Saved name: '+(def.name??def.text));
  }
 }
});
test('50 classes plus level packs and all native catalogs contain no visible codes',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[];sim.abilities.defs=[];
 sim.classes.weaponTypes.push({key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'},{key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'});
 const opt={mode:'classes',count:50,seed:4294967295,subclasses:4,dualMode:'auto',autoAbilities:true,skipExisting:true};
 const build=()=>nativeRows(sim,'classes',opt),rows=build();assertNaturalNames(rows);
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(result.classes.length,50);
 const opts={level:1,levelMax:5,seed:7821,skipExisting:true},levelBuild=()=>levelRows(sim,opts),level=levelBuild();
 assertNaturalNames(level);assert.equal(level.filter(r=>r.catalog==='gearSets').length,100);
 const res=commitDataPlan(mmos,prepareBatchPlan(mmos,level,levelBuild));assert.equal(res.gearSets.length,100);
 const newPack=()=>levelRows(sim,{...opts,level:5,levelMax:10});const next=newPack();assertNaturalNames(next);
 assert.doesNotThrow(()=>prepareBatchPlan(mmos,next,newPack));
 for(const mode of ['abilities','races'])assertNaturalNames(nativeRows(sim,mode,{mode,count:8,seed:1,role:'damage',style:'magic',minLevel:1,maxLevel:5,wielder:'player',skipExisting:true}));
});
test('world collisions use words; extending a previous seed creates only new entries',()=>{
 const {sim,mmos}=fixture(),opt={mode:'items',seed:42,count:5,kind:'material',level:1,skipExisting:true};
 const initial=generateData(sim,'items',opt);
 commitDataPlan(mmos,prepareDataPlan(mmos,'items',initial,opt));
 const extension={...opt,count:20,skip:previousCount([JSON.stringify(opt)],{...opt,count:20})};
 assert.equal(extension.skip,5);
 const next=generateData(sim,'items',extension);
 assert.equal(next.length,15);assertNaturalNames(next);
 commitDataPlan(mmos,prepareDataPlan(mmos,'items',next,extension));
 const different={...opt,seed:43,count:20};const extra=generateData(sim,'items',different);
 assertNaturalNames(extra);assert.equal(extra.length,20);
 commitDataPlan(mmos,prepareDataPlan(mmos,'items',extra,different));
 assert.equal(new Set(sim.items.defs.map(i=>i.name)).size,42);
});
test('level sets and resource items display coherent names; historic names stay unchanged',()=>{
 const {sim,mmos}=fixture();sim.classes.defs[0].name='Страж Севера · 1-2-v6a1-1';
 const opt={level:1,levelMax:5,seed:parseInt('gsn5v0',36),skipExisting:true},build=()=>levelRows(sim,opt),rows=build();
 assertNaturalNames(rows);
 for(const set of rows.filter(r=>r.catalog==='gearSets')){
  const theme=set.name.replace(/^Комплект\s+/u,'');
  assert.ok(set.extra.pieces.every(p=>p.name.includes(theme)),JSON.stringify(set.extra.pieces));
 }
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(sim.classes.defs[0].name,'Страж Севера · 1-2-v6a1-1');
 const source=sim.professions.defs.find(p=>p.id===result.professions[0]).gatherables[0];
 const material=sim.items.defs.find(i=>i.id===source.itemId);
 assert.equal(material.name,rows.find(r=>r.extra.gather).extra.resourceName);
 assert.ok(!/[a-z0-9·#]/iu.test(material.name));
});

test('mob names identify the actual creature body; colours and styles vary deterministically in a clean world',()=>{
 const {sim,mmos}=fixture();sim.mobDefs.defs=[];sim.abilities.defs=[];
 const opt={count:20,seed:42,style:'random',a:'random',level:4,skipExisting:true};
 const rows=generateData(sim,'mobs',opt);assert.deepEqual(rows,generateData(sim,'mobs',opt));
 assert.notDeepEqual(rows,generateData(sim,'mobs',{...opt,seed:43}));
 assert.ok(new Set(rows.map(r=>r.patch.body)).size>=6);
 assert.ok(new Set(rows.map(r=>r.patch.color)).size>=6);
 for(const r of rows){
  assert.ok(r.name.startsWith(mobBodyLabels[r.patch.body]),r.name+' '+r.patch.body);
  assert.equal(r.patch.color,thematicColor(r.name,r.patch.body));
  assert.ok(r.patch.color>=0&&r.patch.color<=0xffffff);
 }
 const result=commitDataPlan(mmos,prepareDataPlan(mmos,'mobs',rows,opt));
 assert.equal(result.mobs.length,20);
 for(const id of result.mobs){const mob=sim.mobDefs.defs.find(m=>m.id===id);assert.ok(mob.name.startsWith(mobBodyLabels[mob.body]));assert.equal(mob.color,thematicColor(mob.name,mob.body));}
});
test('name semantics drive colours, including matching set pieces and elemental bodies',()=>{
 assert.equal(paletteForName('Меч Алого леса'),'red');
 assert.equal(paletteForName('Капюшон Ледяного дозора'),'frost');
 assert.equal(paletteForName('Латы Медного рубежа'),'copper');
 assert.equal(paletteForName('Лук Серебряного ветра'),'silver');
 assert.equal(paletteForName('Волк Лесного предела'),'forest');
 assert.equal(paletteForName('Огневик Пламени','fire'),'fire');
 assert.equal(paletteForName('Рунный знак'),'arcane');
 assert.equal(thematicColor('Меч Алого леса'),thematicColor('Шлем Алого леса'));
});
function mockGearPlanner(mmos){
 let calls=0;
 mmos.game.previewGearPlan=opts=>{
  calls++;
  const slot=opts.slots[0],armor=opts.armorTypes?.[0],weapon=opts.armaments?.[0],model='verified-'+slot+'-'+(armor||weapon)+'-'+(opts.seed%3);
  return {columns:[{slot,armorType:armor,armament:weapon},{slot:'wrong',armorType:'wrong',armament:'wrong'}],cells:[
   {state:'new',column:0,model,modelColor:0x888888},
   {state:'new',column:1,model:'incompatible-prop',modelColor:0xffffff}]};
 };
 return ()=>calls;
}
test('native read-only gear planner provides compatible models without enabled sample packs',()=>{
 const {sim,mmos,writes}=fixture();sim.items.defs=[];const calls=mockGearPlanner(mmos);
 const opt={count:9,seed:32,kind:'gear',a:'1',level:2,levelMax:4},rows=generateData(sim,'items',opt);
 const plan=prepareDataPlan(mmos,'items',rows,opt);assert.equal(writes(),0);assert.ok(calls()>0);
 for(const r of plan.calibrated){
  const piece=r.patch,look=r.extra.itemLook;
  assert.ok(look.model.startsWith('verified-'+piece.slot+'-'+(piece.armorType||piece.armamentType)));
  assert.equal(look.color,thematicColor(piece.name));
 }
 const result=commitDataPlan(mmos,plan);
 assert.equal(result.items.length,rows.length);
 for(const [i,id] of result.items.entries()){
  const p=sim.items.defs.find(x=>x.id===id),look=plan.calibrated[i].extra.itemLook;
  assert.equal(p.model,look.model);assert.equal(p.modelColor,look.color);
 }
});
test('active compatible models only; disabled packs, wrong item types and models do not leak into plans',()=>{
 const {sim,mmos}=fixture();
 sim.items.defs=[
  {id:41,name:'Руда',kind:'material',model:'ore-live',modelColor:7},
  {id:42,name:'Руда',kind:'material',model:'ore-retired',modelColor:8},
  {id:43,name:'Зелье',kind:'consumable',model:'bottle-live',modelColor:9},
  {id:44,name:'Книга',kind:'consumable',model:'book-live',teaches:{abilityId:3,rank:1}},
  {id:45,name:'Ткань',kind:'material',model:'cloth-live',modelColor:10}
 ];
 sim.contentPacks={installations:[{enabled:false,entries:{items:{retired:42}}}]};
 const material={count:8,seed:3,kind:'material'},rows=generateData(sim,'items',material);
 const plan=prepareDataPlan(mmos,'items',rows,material);
 assert.ok(plan.calibrated.some(r=>r.extra.itemLook.model==='ore-live'));
 assert.ok(plan.calibrated.some(r=>r.extra.itemLook.model==='cloth-live'));
 for(const r of plan.calibrated)assert.equal(r.extra.itemLook.model,r.name.startsWith('Руда')?'ore-live':'cloth-live');
 const potion={count:3,seed:8,kind:'consumable'},pots=prepareDataPlan(mmos,'items',generateData(sim,'items',potion),potion);
 assert.ok(pots.calibrated.every(r=>r.extra.itemLook.model==='bottle-live'));
});
test('a level bundle shares set colours; node models are taken from the independent live catalogue',()=>{
 const {sim,mmos}=fixture();mockGearPlanner(mmos);
 mmos.state.store={getState:()=>({nodeModels:[{id:'ore-live',name:'Ore',surface:'land'},{id:'fish-live',name:'Fish',surface:'water'}]})};
 const opt={seed:parseInt('gsn5v0',36),level:1,levelMax:5,skipExisting:true},build=()=>levelRows(sim,opt),rows=build();
 const plan=prepareBatchPlan(mmos,rows,build);
 for(const set of plan.calibrated.filter(r=>r.catalog==='gearSets')){
  assert.ok(set.extra.pieceLooks.every((look,i)=>look.model.startsWith('verified-'+set.extra.pieces[i].slot)));
  // Main and secondary same-armament pieces can acquire a different unique
  // thematic word at name allocation; ordinary pieces share the theme.
  assert.equal(set.extra.pieceLooks[0].color,set.extra.pieceLooks[1].color);
 }
 const gather=plan.calibrated.find(r=>r.extra.gather);
 assert.equal(gather.extra.gatherLook.modelId,'ore-live');
 const result=commitDataPlan(mmos,plan),g=sim.professions.defs.find(p=>p.id===result.professions[0]).gatherables[0];
 assert.equal(g.modelId,'ore-live');assert.equal(g.color,gather.extra.gatherLook.color);
 const item=sim.items.defs.find(i=>i.id===g.itemId);assert.equal(item.modelColor,gather.extra.resourceLook.color);
 assert.ok(sim.mobDefs.defs.filter(m=>result.mobs.includes(m.id)).every(m=>m.body&&m.color===thematicColor(m.name,m.body)));
});
test('unsupported cosmetic fields retain new item and report fallback, without weakening strict stat checks',()=>{
 const {sim,mmos}=fixture(),opt={count:3,seed:9,kind:'gear',a:'1',level:3};
 mockGearPlanner(mmos);
 const original=mmos.game.updateItem;
 mmos.game.updateItem=(id,p)=>{const {model,modelColor,...mechanics}=p;return original(id,mechanics);};
 const rows=generateData(sim,'items',opt),result=commitDataPlan(mmos,prepareDataPlan(mmos,'items',rows,opt));
 assert.equal(result.items.length,3);assert.ok(result.balanceNotes.filter(n=>n.includes('не подтвердила часть внешности')).length===3);
 const old=structuredClone(sim),next={...opt,seed:13,skipExisting:true};
 mmos.game.updateItem=(id,p)=>{original(id,p);if(p.modelColor!==undefined)original(id,{classIds:null});};
 assert.throws(()=>commitDataPlan(mmos,prepareDataPlan(mmos,'items',generateData(sim,'items',next),next)),/classIds/);
 assert.deepEqual(sim,old);
});
test('visual plan must still match at commit; model changes invalidate the preview before writes',()=>{
 const {sim,mmos,writes}=fixture(),opt={count:1,seed:8,kind:'gear',a:'1',level:2};
 mockGearPlanner(mmos);const plan=prepareDataPlan(mmos,'items',generateData(sim,'items',opt),opt);
 const original=mmos.game.previewGearPlan;
 mmos.game.previewGearPlan=o=>{const p=original(o);p.cells[0].model='different-prop';return p;};
 assert.throws(()=>commitDataPlan(mmos,plan),/Предпросмотр устарел/);assert.equal(writes(),0);
});
import {mobBodyLabels,thematicColor,paletteForName} from '../Mod Content Generator V0.8.3/appearance.js';

test('observed achievement editor clamps at 32 characters; reject the reported 40-character draft before writes',()=>{
 const {mmos,writes}=fixture(),long='Защитник нового рубежа Пепельного ущелья';
 assert.equal(long.length,40);assert.equal(long.slice(0,32),'Защитник нового рубежа Пепельног');
 assert.equal(nameLimit('achievements'),32);assert.equal(nameLimit('titles'),24);assert.equal(nameLimit('symbols'),40);
 const clean=fitName(long,'achievements');
 assert.equal(clean,'Защитник нового рубежа');
 const raw={catalog:'achievements',key:'ach',name:long,patch:{name:long,description:'Победите противников рубежа.'},extra:{}};
 assert.throws(()=>prepareBatchPlan(mmos,[raw],()=>[raw]),/максимум 32 знаков/);
 assert.equal(writes(),0);
});
test('reported four-class 5–10 level pack survives the native achievement name clamp, including name collisions',()=>{
 const {sim,mmos}=fixture();sim.classes.defs=[
  {id:6,name:'Следопыт',armorType:'light',attackStyle:'ranged',availableRoles:['damage'],armamentTypes:['bow','crossbow']},
  {id:7,name:'Страж',armorType:'heavy',attackStyle:'melee',availableRoles:['tank'],armamentTypes:['dagger','sword','shield']},
  {id:8,name:'Маг',armorType:'cloth',attackStyle:'magic',availableRoles:['damage'],armamentTypes:['wand']},
  {id:9,name:'Жрец',armorType:'cloth',attackStyle:'magic',availableRoles:['healer'],armamentTypes:['wand']}
 ];
 sim.classes.weaponTypes.push({key:'dagger',mainHand:true,defaultHands:1,defaultStyle:'melee',offHand:'dualWield'},
  {key:'shield',mainHand:false,defaultHands:1,defaultStyle:'melee',offHand:'free',guard:true},
  {key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'},
  {key:'crossbow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'},
  {key:'wand',mainHand:true,defaultHands:1,defaultStyle:'magic',offHand:'no'});
 sim.npcs=[{id:13,name:'Мастер'}];const opt={seed:92,level:5,levelMax:10,quality:'auto',giver:'npc:13',skipExisting:true};
 const build=()=>levelRows(sim,opt),before=build();
 assert.equal(before.length,49);assert.equal(before.filter(r=>r.catalog==='gearSets').length,8);
 // Force the naming collisions that appeared in the player's preview.
 for(const r of before.filter(r=>r.catalog==='abilities'))sim.abilities.defs.push({id:200+sim.abilities.defs.length,name:r.name,wielder:'player'});
 for(const r of before.filter(r=>r.catalog==='symbols'))sim.symbols.defs.push({id:300+sim.symbols.defs.length,name:r.name});
 sim.achievements.defs.push({id:450,name:'Покоритель рубежа'});
 const rows=build(),byKey=new Map(rows.map(r=>[r.key,r]));
 assert.equal(rows.length,49);
 for(const r of rows.filter(r=>r.catalog==='abilities')){
  const icon=byKey.get(r.patch.icon.$ref);
  assert.ok(['Знак: '+r.name,'Символ: '+r.name,r.name].includes(icon.name),icon.name+' vs '+r.name);
 }
 const itemsByKey=new Map(rows.filter(r=>r.catalog==='items').map(r=>[r.key,r.name]));
 for(const r of rows.filter(r=>r.extra.pieces))for(const [i,piece] of r.extra.pieces.entries())itemsByKey.set(r.extra.pieceKeys[i],piece.name);
 assert.equal(rows.filter(r=>r.extra.pieces).reduce((n,r)=>n+r.extra.pieces.length,0),26);
 const crafting=rows.find(r=>r.extra.recipes);
 assert.equal(crafting.extra.recipes.length,10);
 for(const recipe of crafting.extra.recipes)assert.equal(recipe.name,itemsByKey.get(recipe.outputItemId.$ref));
 const achievement=rows.find(r=>r.catalog==='achievements'),mob=byKey.get(achievement.patch.criteria[0].subject.id.$ref);
 assert.ok(achievement.name.length<=32);assert.ok(achievement.patch.description.includes(mob.name));
 const result=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,build));
 assert.equal(result.achievements.length,1);assert.equal(result.items.length,33);assert.equal(result.gearSets.length,8);assert.equal(result.mobs.length,6);
 const saved=sim.achievements.defs.find(a=>a.id===result.achievements[0]);
 assert.equal(saved.name,achievement.name);assert.equal(saved.reward.titleId,result.titles[0]);assert.equal(saved.criteria[0].subject.id,result.mobs[0]);
 assert.equal(sim.quests.defs.find(q=>q.id===result.quests[0]).givers[0].id,13);
});
test('new class and subclass symbols name their owner, with full names when prefix cannot fit',()=>{
 const {sim}=fixture();sim.classes.defs=[];
 sim.classes.weaponTypes.push({key:'bow',mainHand:true,defaultHands:2,defaultStyle:'ranged',offHand:'no'},{key:'staff',mainHand:true,defaultHands:2,defaultStyle:'magic',offHand:'no'});
 const opt={mode:'classes',count:50,seed:9,subclasses:4,autoAbilities:true,dualMode:'auto',skipExisting:true};
 const rows=nativeRows(sim,'classes',opt),byKey=new Map(rows.map(r=>[r.key,r]));
 for(const r of rows.filter(r=>r.catalog==='classes'||r.catalog==='subclasses')){
  const sym=byKey.get(r.patch.symbol.$ref);
  assert.ok(['Знак: '+r.name,'Символ: '+r.name,r.name].includes(sym.name),sym.name+' vs '+r.name);
  assert.ok(sym.name.length<=40);
 }
});
test('long achievement names from continuous generation and collisions respect the per-catalog cap',()=>{
 const {sim,mmos}=fixture();
 const opt={kind:'questsTurnedIn',count:20,seed:5,level:1,skipExisting:true};
 // Fill the world with same-seed names so that the allocator must choose
 // longer natural alternatives under the real 32-character limit.
 for(let i=0;i<3;i++){
  const rows=generateData(sim,'achievements',opt);
  assert.ok(rows.every(r=>r.name.length<=32&&r.name===r.patch.name));
  const result=commitDataPlan(mmos,prepareDataPlan(mmos,'achievements',rows,opt));
  assert.equal(result.achievements.length,20);
 }
 assert.equal(new Set(sim.achievements.defs.map(d=>d.name)).size,60);
});

import {mobSizeScale,weaponFx} from '../Mod Content Generator V0.8.3/appearance.js';
import {chooseGearQuality,draftGearBudget,draftGearEffects,qualityDropChance} from '../Mod Content Generator V0.8.3/balance.js';

test('mob scales are species-appropriate, varied, deterministic and bound to the engine default',()=>{
 assert.ok(mobSizeScale('Медведь Пламени','bear')>mobSizeScale('Волк Пламени','wolf'));
 assert.ok(mobSizeScale('Голем Камня','earth')>mobSizeScale('Летучая мышь Пламени','bat'));
 assert.ok(mobSizeScale('Гигантский волк','wolf')>mobSizeScale('Карликовый волк','wolf'));
 const {sim,mmos}=fixture(),opt={count:20,seed:42,style:'random',a:'none'},rows=generateData(sim,'mobs',opt);
 const create=mmos.game.createMobDef;mmos.game.createMobDef=()=>{const id=create();mmos.game.updateMobDef(id,{size:2});return id;};
 const plan=prepareDataPlan(mmos,'mobs',rows,opt);
 const r=commitDataPlan(mmos,plan);
 assert.ok(new Set(plan.calibrated.map(x=>x.extra.sizeScale)).size>5);
 for(const [i,id] of r.mobs.entries()){
  const m=sim.mobDefs.defs.find(m=>m.id===id),s=plan.calibrated[i].extra.sizeScale;
  assert.equal(m.size,Math.round(2*s*1000)/1000);
  assert.equal(s,mobSizeScale(m.name,m.body));
  assert.ok(s>=.45&&s<=1.8);
 }
});

test('mob-size clamps are cosmetic warnings, but corruption of a mechanical field still rolls back',()=>{
 const {sim,mmos}=fixture(),opt={count:12,seed:21,style:'random',a:'2'},update=mmos.game.updateMobDef;
 mmos.game.updateMobDef=(id,p)=>update(id,p.size===undefined?p:{...p,size:1});
 let r=commitDataPlan(mmos,prepareDataPlan(mmos,'mobs',generateData(sim,'mobs',opt),opt));
 assert.equal(r.mobs.length,12);assert.ok(r.balanceNotes.some(n=>n.includes('размер')&&n.includes('не полностью')));
 const prior=structuredClone(sim),next={...opt,seed:22,skipExisting:true};
 mmos.game.updateMobDef=(id,p)=>update(id,p.size===undefined?p:{...p,abilityIds:[]});
 assert.throws(()=>commitDataPlan(mmos,prepareDataPlan(mmos,'mobs',generateData(sim,'mobs',next),next)),/abilityIds/);
 assert.deepEqual(sim,prior);
});

test('only epic and legendary hand gear has thematic cosmetic FX',()=>{
 const make=(name,quality=3,slot='weapon')=>({name,kind:'gear',slot,quality});
 for(const [name,kind] of [['Меч Ледяного пламени','frost'],['Лук Пепла','ember'],['Кинжал Ядовитой рощи','venom'],['Посох Грозы','storm'],['Меч Рассвета','radiant'],['Гримуар Рун','arcane'],['Серебряный меч Инея','frost']]){
  const epic=weaponFx(make(name)),legend=weaponFx(make(name,4,'offhand'));
  assert.equal(epic.kind,kind);assert.equal(legend.kind,kind);assert.ok(legend.intensity>epic.intensity);
  assert.ok(Number.isInteger(epic.color)&&epic.color>=0&&epic.color<=0xffffff);
  assert.deepEqual(epic,weaponFx(make(name)));
  for(const q of [0,1,2])assert.equal(weaponFx(make(name,q)),null);
  assert.equal(weaponFx(make(name,4,'armor')),null);
 }
});

test('FX is applied to standalone weapons, including when model tint is not supported',()=>{
 const {sim,mmos}=fixture(),opt={count:9,seed:12,kind:'gear',a:'1',level:5,quality:'4'},update=mmos.game.updateItem;
 mmos.game.updateItem=(id,p)=>{const {model,modelColor,...rest}=p;return update(id,rest);};
 const rows=generateData(sim,'items',opt),plan=prepareDataPlan(mmos,'items',rows,opt),result=commitDataPlan(mmos,plan);
 assert.ok(plan.calibrated.some(r=>r.extra.itemLook.fx));
 for(const [i,id] of result.items.entries()){
  const p=sim.items.defs.find(x=>x.id===id),look=plan.calibrated[i].extra.itemLook;
  assert.deepEqual(p.fx??null,look.fx);
  assert.equal(p.minLevel,5);assert.equal(p.quality,4);assert.deepEqual(p.classIds,[1]);
 }
});

test('FX rejection is non-fatal but cosmetic updates cannot alter the equipment mechanics',()=>{
 const {sim,mmos}=fixture(),opt={count:6,seed:12,kind:'gear',a:'1',level:5,quality:'3'},update=mmos.game.updateItem;
 mmos.game.updateItem=(id,p)=>{if('fx' in p)return;return update(id,p);};
 const rows=generateData(sim,'items',opt),r=commitDataPlan(mmos,prepareDataPlan(mmos,'items',rows,opt));
 assert.equal(r.items.length,6);assert.ok(r.balanceNotes.some(n=>n.includes('не подтвердила запрошенный косметический эффект')));
 const old=structuredClone(sim),next={...opt,seed:13,skipExisting:true};
 mmos.game.updateItem=(id,p)=>{update(id,p);if('fx' in p)update(id,{minLevel:1});};
 assert.throws(()=>commitDataPlan(mmos,prepareDataPlan(mmos,'items',generateData(sim,'items',next),next)),/minLevel/);
 assert.deepEqual(sim,old);
});

test('fallback budgets rise with level and rarity; role and weapon type determine stat mix',()=>{
 for(let l=1;l<=60;l++)for(let q=0;q<5;q++){
  const b=draftGearBudget(l,q);
  if(q>0)assert.ok(b>draftGearBudget(l,q-1));
  if(l>1)assert.ok(b>draftGearBudget(l-1,q));
  assert.ok(b<=1.53*draftGearBudget(l,0));
  assert.equal(chooseGearQuality(l,String(q),.999),q);
 }
 for(const level of [1,30,60]){
  const r=Array.from({length:1000},(_,i)=>chooseGearQuality(level,'auto',(i+.5)/1000));
  assert.deepEqual([...new Set(r)],[0,1,2,3,4]);
  assert.ok(r.filter(q=>q===0).length>r.filter(q=>q===4).length);
 }
 const draft=(role,weapon)=>draftGearEffects({level:20,quality:2,slot:'weapon',role,weapon,armor:'medium'});
 assert.ok(draft('healer',{key:'staff'}).some(x=>x.stat==='healPower'));
 assert.ok(draft('tank',{key:'sword'}).some(x=>x.stat==='maxHealth'));
 assert.ok(draft('tank',{key:'shield',guard:true}).some(x=>x.stat==='armor'));
 assert.ok(!draft('tank',{key:'shield',guard:true}).some(x=>x.stat==='damage'));
 assert.notDeepEqual(draft('damage',{key:'dagger'}),draft('damage',{key:'axe'}));
});

test('epic level packs have uniform rarity within sets, FX on hand slots only, and rarity-aware loot',()=>{
 const {sim,mmos}=fixture(),opt={level:5,levelMax:10,seed:123,quality:'3',giver:'none'},build=()=>levelRows(sim,opt);
 const plan=prepareBatchPlan(mmos,build(),build),r=commitDataPlan(mmos,plan);
 const gear=sim.items.defs.filter(i=>r.items.includes(i.id)&&i.kind==='gear');
 assert.ok(gear.length>=7);
 assert.ok(gear.every(i=>i.quality===3&&i.minLevel>=5&&i.minLevel<=10));
 for(const i of gear){
  assert.deepEqual(i.fx??null,weaponFx(i));
  const drops=sim.mobDefs.defs.filter(m=>r.mobs.includes(m.id)).flatMap(m=>m.dropTable).filter(d=>d.itemId===i.id);
  assert.ok(drops.length);assert.ok(drops.every(d=>d.chance===qualityDropChance(3)));
 }
 for(let q=1;q<=4;q++)assert.ok(qualityDropChance(q)<qualityDropChance(q-1));
});

test('adaptive native fit is never called; final meter reports actual power and inability to reach a fixed target',()=>{
 const {mmos}=fixture(),opt={count:3,seed:13,kind:'gear',a:'1',level:5,quality:'3'};
 mmos.game.fitItemsToTarget=()=>{throw Error('adaptive fitter called');};
 mmos.game.gearStrength=id=>({kind:'ok',score:100,target:10,lo:9,hi:11,basis:'gear',verdict:'strong'});
 const r=commitDataPlan(mmos,prepareDataPlan(mmos,'items',generateData(mmos.state.sim,'items',opt),opt));
 assert.equal(r.items.length,3);assert.equal(r.balanceNotes.filter(n=>n.includes('за пределами стабильного баланса')).length,3);
});

test('same-level rarity comparison detects an inverted or tied native gear score without changing old items',()=>{
 const {sim,mmos}=fixture(),opt={count:1,seed:1,kind:'gear',a:'1',level:5,quality:'0'},base=generateData(sim,'items',opt)[0];
 const rows=[0,3,4].map(q=>({...base,catalog:'items',key:'q'+q,name:'Шлем '+['Севера','Сумерек','Пепла','Моря','Снега'][q],patch:{...base.patch,quality:q,name:'Шлем '+['Севера','Сумерек','Пепла','Моря','Снега'][q]}}));
 mmos.game.fitItemsToTarget=()=>{throw Error('adaptive fitter called');};
 mmos.game.gearStrength=id=>({kind:'ok',score:sim.items.defs.find(p=>p.id===id).quality===3?9:10,target:10,lo:9,hi:11,verdict:'balanced'});
 const r=commitDataPlan(mmos,prepareBatchPlan(mmos,rows,()=>rows));
 assert.equal(r.items.length,3);assert.equal(r.balanceNotes.filter(n=>n.includes('но сила не выше')).length,2);
});

import {defaultGearCurve,stableGearTarget,acceptablePower} from '../Mod Content Generator V0.8.3/balance.js';
const syntheticScore=p=>(p.effects||[]).reduce((n,e)=>n+e.amount*(e.stat==='maxHealth'?.1:1),0);
function mockRunawayMeter(mmos){
 const {sim}=mmos.state;
 mmos.game.fitItemsToTarget=()=>{throw Error('feedback loop: adaptive fit must never run');};
 mmos.game.gearStrength=id=>{
  const p=sim.items.defs.find(i=>i.id===id);if(!p)return null;
  const score=syntheticScore(p),curve=sim.tuning?.gearCurve;
  const target=curve?.length?stableGearTarget(p,curve,null).power:4018.2+sim.items.defs.length*100;
  return {kind:'ok',score,target,lo:target*.95,hi:target*1.05,basis:curve?.length?'set':'gear',verdict:score<target*.95?'veryWeak':score>target*1.05?'veryStrong':'balanced'};
 };
}

test('reported screenshot: independent 16-level target ignores inflated peer target and repairs crossbow in place',()=>{
 const {sim,mmos,writes}=fixture();sim.tuning={gearCurve:[]};
 const crossbow={id:99,name:'Арбалет Серого пика',kind:'gear',slot:'weapon',armamentType:'crossbow',twoHanded:true,minLevel:16,quality:2,model:'crossbow',classIds:[1],setId:42,effects:[{stat:'damage',amount:1498},{stat:'maxHealth',amount:642}]};
 sim.items.defs.push(crossbow);mockRunawayMeter(mmos);
 const plan=prepareGearRepair(mmos,[99],false);
 assert.equal(plan.entries[0].score,1562.2);assert.equal(plan.entries[0].target,24.8);assert.equal(writes(),0);
 const notes=commitGearRepair(mmos,plan);
 const result=sim.items.defs.find(i=>i.id===99);
 assert.ok(acceptablePower(syntheticScore(result),24.8));assert.ok(result.effects[0].amount<40);assert.equal(result.setId,42);assert.equal(result.model,'crossbow');
 assert.deepEqual(result.classIds,[1]);assert.deepEqual(sim.tuning.gearCurve,[]);assert.ok(notes[0].includes('1562.20'));
});

test('repeated level batches cannot compound power with a polluted adaptive target',()=>{
 const {sim,mmos}=fixture();sim.tuning={gearCurve:[]};mockRunawayMeter(mmos);
 for(let seed=1;seed<=4;seed++){
  const opt={seed,level:15,levelMax:20,quality:'4',skipExisting:true,giver:'none'},builder=()=>levelRows(sim,opt);
  const plan=prepareBatchPlan(mmos,builder(),builder),result=commitDataPlan(mmos,plan);
  for(const p of sim.items.defs.filter(i=>result.items.includes(i.id)&&i.kind==='gear')){
   assert.ok(acceptablePower(syntheticScore(p),stableGearTarget(p,[],null).power),JSON.stringify(p));
   assert.ok(syntheticScore(p)<40);
  }
 }
 assert.deepEqual(sim.tuning.gearCurve,[]);
});

test('explicit curve installation and selected repair preserve all unselected records; stale plans fail',()=>{
 const {sim,mmos}=fixture();sim.tuning={gearCurve:[]};mockRunawayMeter(mmos);
 const gear={kind:'gear',slot:'weapon',armamentType:'sword',quality:0,minLevel:16,effects:[{stat:'damage',amount:1498}]};
 sim.items.defs.push({id:98,name:'Old sword',...structuredClone(gear)},{id:99,name:'Other sword',...structuredClone(gear)},{id:97,name:'Scaling',...structuredClone(gear),scalesWithLevel:true});
 mmos.game.setGearCurve=c=>{sim.tuning.gearCurve=structuredClone(c);};
 assert.ok(!repairableGear(sim).some(i=>i.id===97));
 const p=prepareGearRepair(mmos,[98],true);
 assert.deepEqual(sim.tuning.gearCurve,[]);
 commitGearRepair(mmos,p);
 assert.deepEqual(sim.tuning.gearCurve,defaultGearCurve());assert.equal(sim.items.defs.find(i=>i.id===98).effects[0].amount,20);
 assert.equal(sim.items.defs.find(i=>i.id===99).effects[0].amount,1498);
 assert.throws(()=>commitGearRepair(mmos,p),/устарел/);
});

test('changed explicit curve invalidates generation preview; failed repair restores selected gear and curve',()=>{
 const {sim,mmos,writes}=fixture();sim.tuning={gearCurve:[]};mockRunawayMeter(mmos);
 const opt={count:1,seed:9,kind:'gear',a:'1',level:16,quality:'0'},rows=generateData(sim,'items',opt);
 const plan=prepareDataPlan(mmos,'items',rows,opt);
 sim.tuning.gearCurve=defaultGearCurve();
 assert.throws(()=>commitDataPlan(mmos,plan),/устарел/);assert.equal(writes(),0);
 sim.tuning.gearCurve=[];
 sim.items.defs.push({id:98,name:'Old sword',kind:'gear',quality:0, minLevel:16,effects:[{stat:'damage',amount:1498}]});
 mmos.game.setGearCurve=c=>{sim.tuning.gearCurve=structuredClone(c);};
 const old=structuredClone(sim),repair=prepareGearRepair(mmos,[98],true),update=mmos.game.updateItem;
 mmos.game.updateItem=(id,p)=>{update(id,p);if(p.effects?.[0]?.amount!==1498)throw Error('test failure');};
 assert.throws(()=>commitGearRepair(mmos,repair),/восстановлены/);assert.deepEqual(sim,old);
});
test('research revoked after preview refuses write through the native authoring flow',()=>{
 const {mmos,sim,writes}=fixture(),opt={count:1,seed:1,kind:'material',level:2};
 sim.unlocks.items=true;
 const plan=prepareDataPlan(mmos,'items',generateData(sim,'items',opt),opt);
 sim.unlocks.items=false;
 assert.throws(()=>commitDataPlan(mmos,plan),/Не открыты исследования: Предметы/);
 assert.equal(writes(),0);
});
