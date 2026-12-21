import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSpatialDraft,prepareSpatial,commitSpatial,validateBlueprint} from '../Mod Content Generator V0.8.0/worldgen.js';
function fixture(){
 const sim={stats:{worldW:100,worldH:100,maxLevel:60},unlocks:{dungeons:true,raids:true,arenas:true,pvp:true},zones:[],grid:{width:100,height:140,isWalkable:(x,y)=>x>=0&&y>=0&&x<100&&y<100,terrainAt:()=>1},mobDefs:{defs:[{id:7,name:'Волк',dropTable:[{itemId:40,chance:10}]},{id:8,name:'Голем',dropTable:[]}]},items:{defs:[{id:40,name:'Лук Пепла',kind:'gear',minLevel:2,quality:1},{id:41,name:'Меч Дозора',kind:'gear',minLevel:4,quality:2},{id:42,name:'Руда',kind:'gatherable',quality:0},{id:43,name:'Хвост',kind:'gear',minLevel:30}]},professions:{defs:[{id:3,name:'Горное дело',gatherables:[{id:5,itemId:42,name:'Руда',requiredLevel:2}]}]},instances:[],pvpMaps:{defs:[]},settlements:[],npcs:[],mobSpawners:[],gatherNodes:[]};
 const game={};let writes=0,zoneId=0,pvpId=100;
 const store={getState:()=>({zones:sim.zones.map(z=>({...z,id:'Z'+z.id})),levelCap:60,activeRealmId:null,pendingContentTemplates:[]})};
 game.createZone=points=>{writes++;sim.zones.push({id:++zoneId,name:'New',points:structuredClone(points),minLevel:1,maxLevel:5,pvpEnabled:false});return true;};
 game.updateZone=(id,p)=>{writes++;Object.assign(sim.zones.find(z=>'Z'+z.id===id),structuredClone(p));};
 game.deleteZone=id=>{writes++;sim.zones=sim.zones.filter(z=>'Z'+z.id!==id);};
 game.exportContentPack=selection=>{const entries={};for(const c of selection.catalogs||[]){const defs=(c.catalog==='mobs'?sim.mobDefs.defs:c.catalog==='items'?sim.items.defs:c.catalog==='pvpMaps'?sim.pvpMaps.defs:sim.instances);entries[c.catalog]=c.ids.map(id=>({key:c.catalog+'-'+id,dependencyOnly:false,...structuredClone(defs.find(d=>d.id===id))}));}return{json:JSON.stringify({formatVersion:12,gameVersion:'mock',name:'Export',entries}),warnings:[]};};
 game.planContentPackImport=raw=>{
  const p=JSON.parse(raw),defs={},linked={},instanceTemplates=[];
  for(const [cat,entries] of Object.entries(p.entries)){
   if(cat==='instances'){
    for(const entry of entries){
     if(!entry.blueprint)return {errors:[{code:'badEntry',field:'blueprint'}]};
     const {key,dependencyOnly,...t}=structuredClone(entry);
     for(const s of t.blueprint.spawners){
      if(!s.mob?.key)return {errors:[{code:'badEntry',field:'mob'}]};
      s.mobDefId=Number(s.mob.key.split('-').at(-1));delete s.mob;
      for(const d of s.dropTable){if(!d.item?.key)return{errors:[{code:'badEntry',field:'item'}]};d.itemId=Number(d.item.key.split('-').at(-1));delete d.item;}
     }
     instanceTemplates.push({key,template:t,dependencyOnly:false});
    }
   }else if(cat==='pvpMaps'){defs[cat]=entries.map((e,i)=>({key:e.key,id:pvpId+i,def:{...structuredClone(e),id:pvpId+i}}));}
   else linked[cat]=entries.map(e=>({key:e.key,id:e.id,name:e.name}));
  }
  return {plan:{defs,linked,warnings:[],collections:[],instanceTemplates,deferredInstanceQuestBindings:[]},preview:{catalogs:[]}};
 };
 game.commitContentPackImport=plan=>{writes++;const created=[];for(const e of plan.defs.pvpMaps||[]){sim.pvpMaps.defs.push(e.def);created.push(e.id);pvpId++;}return {catalogs:{pvpMaps:{created}},instanceTemplates:plan.instanceTemplates};};
 return {sim,mmos:{state:{sim,store},game},writes:()=>writes};
}
const opts={level:1,levelMax:5,zoneSize:24,count:2,seed:42};
test('zone selection is deterministic, disjoint, bounded to mainland and only writes on confirmation',()=>{
 const {mmos,sim,writes}=fixture();
 sim.zones.push({id:99,name:'Existing',points:[{x:0,y:0},{x:30,y:0},{x:30,y:30},{x:0,y:30}],minLevel:1,maxLevel:5});
 sim.settlements.push({x:50,y:50});
 const draft=buildSpatialDraft(mmos,{...opts,kind:'zone',pvp:true});assert.deepEqual(draft,buildSpatialDraft(mmos,{...opts,kind:'zone',pvp:true}));
 assert.equal(draft.rows.length,2);
 for(const r of draft.rows){assert.ok(r.rect.y+r.rect.h<100);assert.ok(r.points[0].x>=1);assert.equal(r.camps.length,4);assert.ok(r.camps.every(c=>c.minLevel>=1&&c.maxLevel<=5));assert.equal(r.nodes[0].gatherableId,5);}
 const p=prepareSpatial(mmos,draft);assert.equal(writes(),0);
 const old=structuredClone(sim.zones[0]);const a=commitSpatial(mmos,p);assert.equal(a.count,2);assert.equal(sim.zones.length,3);assert.deepEqual(sim.zones[0],old);assert.equal(sim.mobSpawners.length,0);assert.ok(sim.zones.slice(1).every(z=>z.pvpEnabled));
 assert.throws(()=>commitSpatial(mmos,p),/изменились/);
});
test('zone refuses water, off-map arena band, unavailable research, and rolls back only new zones',()=>{
 const {mmos,sim}=fixture();const opt={...opts,kind:'zone'};
 sim.grid.isWalkable=()=>false;assert.throws(()=>buildSpatialDraft(mmos,opt),/земли/);
 sim.grid.isWalkable=()=>true;sim.unlocks.pvp=false;assert.throws(()=>buildSpatialDraft(mmos,{...opt,pvp:true}),/PvP/);
 const p=prepareSpatial(mmos,buildSpatialDraft(mmos,opt)),update=mmos.game.updateZone;let i=0;
 mmos.game.updateZone=(id,patch)=>{update(id,patch);if(++i===2)throw Error('refused');};
 assert.throws(()=>commitSpatial(mmos,p),/Новые зоны удалены/);assert.equal(sim.zones.length,0);
});
for(const kind of ['dungeon','raid','arena'])test(kind+' layout reachability, deterministic geometry and native plan only after checking',()=>{
 const {mmos,sim,writes}=fixture(),opt={...opts,kind};
 const draft=buildSpatialDraft(mmos,opt);assert.deepEqual(draft,buildSpatialDraft(mmos,opt));assert.equal(draft.rows.length,2);
 for(const r of draft.rows){
  assert.ok(validateBlueprint(r));
  if(kind==='arena'){assert.equal(r.spawns.length,2);assert.equal(r.blueprint.spawners.length,0);assert.equal(r.status,'closed');}
  else{assert.equal(r.blueprint.bossOrder.length,kind==='raid'?3:1);assert.ok(r.blueprint.spawners.every(s=>s.mobDefId===7&&s.maxLevel<=5));assert.ok(r.blueprint.spawners.flatMap(s=>s.dropTable).every(d=>d.itemId!==43));}
 }
 const p=prepareSpatial(mmos,draft);assert.equal(writes(),0);
 assert.ok(p.raw);const out=commitSpatial(mmos,p);assert.equal(out.count,2);
 if(kind==='arena')assert.equal(sim.pvpMaps.defs.length,2);else{assert.match(out.notes,/JSON/);assert.equal(sim.instances.length,0);}
});
test('rejects native changes to spawn and loot references without any commit',()=>{
 const {mmos,writes}=fixture(),original=mmos.game.planContentPackImport;
 const draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
 mmos.game.planContentPackImport=(raw,o)=>{const p=original(raw,o);if(p.plan?.instanceTemplates.length)p.plan.instanceTemplates[0].template.blueprint.spawners[0].mobDefId=999;return p;};
 assert.throws(()=>prepareSpatial(mmos,draft),/не подтвердила/);assert.equal(writes(),0);
});
test('requires level-matched active definitions; supports clean-world arena and catches disconnected layout',()=>{
 const {mmos,sim}=fixture();
 sim.contentPacks={installations:[{enabled:false,entries:{mobs:{wolf:7,golem:8}}}]};
 assert.throws(()=>buildSpatialDraft(mmos,{...opts,kind:'raid'}),/активные мобы/);
 const d=buildSpatialDraft(mmos,{...opts,kind:'arena',count:1});
 const r=structuredClone(d.rows[0]);r.blueprint.ground.fill(8);assert.throws(()=>validateBlueprint(r),/вход/);
 sim.unlocks.arenas=false;assert.throws(()=>buildSpatialDraft(mmos,{...opts,kind:'arena'}),/исследование/);
});
