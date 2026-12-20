import test from 'node:test';
import assert from 'node:assert/strict';
import {generateData,dataTabs,defaultKind,definitions,dataControls} from '../mod/data.js';
import {prepareDataPlan,commitDataPlan} from '../mod/authoring.js';
import {recipeRatio} from '../mod/balance.js';
function fixture(){
 const sim={unlocks:{},classes:{defs:[{id:1,name:'Танк',armorType:'heavy',availableRoles:['tank'],armamentTypes:['sword']}],weaponTypes:[{key:'sword',mainHand:true,defaultHands:1,offHand:'dualWield'}]},abilities:{defs:[{id:2,name:'Коготь',wielder:'mob'},{id:3,name:'Удар',wielder:'player'}]},items:{defs:[{id:4,name:'Руда',kind:'material'},{id:5,name:'Зелье',kind:'consumable'}]},mobDefs:{defs:[{id:6,name:'Волк'}]},mounts:{defs:[{id:7,name:'Лошадь',tier:1,speed:1.3}]},petDefs:{defs:[]},quests:{defs:[]},reputations:{defs:[{id:8,name:'Гильдия'}]},achievements:{defs:[]},titles:{defs:[{id:9,text:'Славный'}]},professions:{defs:[{id:10,name:'Алхимия',recipes:[{id:11,name:'Зелье',requiredLevel:1,outputItemId:5}],gatherables:[]}]},gearSets:{defs:[]},symbols:{defs:[]},settlements:[{id:12,kind:'city',name:'Столица',features:['questGiver']},{id:13,kind:'town',name:'Деревня',features:[]}],npcs:[],mobSpawners:[{id:14,mobDefId:6,x:10,y:15,minLevel:1,maxLevel:5,maxMobs:3}]};
 const game={};let counter=100;let writes=0;
 const get=(cat,id)=>definitions(sim,cat).find(x=>x.id===id);
 const catalogMap={items:'items',mobs:'mobDefs',mounts:'mounts',pets:'petDefs',quests:'quests',reputations:'reputations',achievements:'achievements',titles:'titles',professions:'professions',gearSets:'gearSets',symbols:'symbols'};
 const apiMap={items:'Item',mobs:'MobDef',mounts:'Mount',pets:'PetDef',quests:'Quest',reputations:'Reputation',achievements:'Achievement',titles:'Title',professions:'Profession',gearSets:'GearSet',symbols:'Symbol'};
 for(const [cat,suffix] of Object.entries(apiMap)){
  game['create'+suffix]=(p)=>{writes++;const id=counter++;sim[catalogMap[cat]].defs.push({id,...(cat==='professions'?{recipes:[],gatherables:[]}:cat==='quests'?{givers:[]}:{}),...(p&&typeof p==='object'?structuredClone(p):{})});return id;};
  game['update'+suffix]=(id,p)=>{writes++;Object.assign(get(cat,id),structuredClone(p));};
  game['delete'+suffix]=(id)=>{writes++;sim[catalogMap[cat]].defs=sim[catalogMap[cat]].defs.filter(d=>d.id!==id);};
 }
 game.setQuestGiver=(id,g,on)=>{writes++;get('quests',id).givers=on?[structuredClone(g)]:[];};
 game.patchCriteria=(id,p)=>game.updateAchievement(id,p);
 game.patchOptions=(id,p)=>game.updateAchievement(id,p);
 game.patchReward=(id,reward)=>game.updateAchievement(id,{reward});
 game.createRecipe=(id,p)=>{writes++;const r={id:counter++,...structuredClone(p)};get('professions',id).recipes.push(r);return r.id;};
 game.createGatherable=(id)=>{const itemId=game.createItem({kind:'gatherable',name:'Default'});const g={id:counter++,itemId};get('professions',id).gatherables.push(g);return g.id;};
 game.updateGatherable=(id,p)=>{writes++;const g=sim.professions.defs.flatMap(d=>d.gatherables||[]).find(x=>x.id===id);Object.assign(g,structuredClone(p));};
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
 assert.throws(()=>generateData(sim,'items',{count:1,seed:1,kind:'material'}),/не открыта/);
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
 assert.deepEqual(rows.map(r=>r.patch.minLevel),[5,10,15]);assert.ok(rows.every(r=>r.patch.quality===3));
 const fitted=[];mmos.game.fitItemsToTarget=ids=>{fitted.push(...ids);for(const id of ids)mmos.game.updateItem(id,{effects:[{stat:'damage',amount:10}]});return ids.length;};
 mmos.game.gearStrength=()=>({kind:'ok',score:10,target:10,verdict:'balanced'});
 const r=commitDataPlan(mmos,prepareDataPlan(mmos,'items',rows,opt));
 assert.deepEqual(fitted,r.items);assert.equal(r.balanceNotes.length,3);assert.ok(fitted.every(id=>id>=100));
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
 assert.deepEqual(r.map(x=>x.extra.gather.requiredLevel),[5,15,25]);
 assert.ok(r[0].extra.gather.vendorPrice<r[2].extra.gather.vendorPrice);
});
