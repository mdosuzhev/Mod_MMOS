import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSpatialDraft,prepareSpatial,commitSpatial,validateBlueprint,editorTarget} from '../Mod Content Generator V0.8.5/worldgen.js';
function fixture({wireItem='item',wireTag=null,exemplar=false}={}){
 const sim={stats:{worldW:100,worldH:100,maxLevel:60},unlocks:{dungeons:true,raids:true,arenas:true,pvp:true},zones:[],grid:{width:100,height:140,isWalkable:(x,y)=>x>=0&&y>=0&&x<100&&y<100,terrainAt:()=>1},mobDefs:{defs:[{id:7,name:'Волк',dropTable:[{itemId:40,chance:10}]},{id:8,name:'Голем',dropTable:[]}]},items:{defs:[{id:40,name:'Лук Пепла',kind:'gear',minLevel:2,quality:1},{id:41,name:'Меч Дозора',kind:'gear',minLevel:4,quality:2},{id:42,name:'Руда',kind:'gatherable',quality:0},{id:43,name:'Хвост',kind:'gear',minLevel:30}]},professions:{defs:[{id:3,name:'Горное дело',gatherables:[{id:5,itemId:42,name:'Руда',requiredLevel:2}]}]},instances:[],pvpMaps:{defs:[]},settlements:[],npcs:[],mobSpawners:[],gatherNodes:[]};
 const game={};let writes=0,zoneId=0,pvpId=100;
 const ui={editingInstanceId:null,pendingContentTemplates:[],instances:[]};
 const store={getState:()=>({...ui,zones:sim.zones.map(z=>({...z,id:'Z'+z.id})),levelCap:60,activeRealmId:null})};
 game.createZone=points=>{writes++;sim.zones.push({id:++zoneId,name:'New',points:structuredClone(points),minLevel:1,maxLevel:5,pvpEnabled:false});return true;};
 game.updateZone=(id,p)=>{writes++;Object.assign(sim.zones.find(z=>'Z'+z.id===id),structuredClone(p));};
 game.deleteZone=id=>{writes++;sim.zones=sim.zones.filter(z=>'Z'+z.id!==id);};
 game.exportContentPack=selection=>{const entries={};for(const c of selection.catalogs||[]){const defs=(c.catalog==='mobs'?sim.mobDefs.defs:c.catalog==='items'?sim.items.defs:c.catalog==='pvpMaps'?sim.pvpMaps.defs:sim.instances);entries[c.catalog]=c.ids.map(id=>{const row={key:c.catalog+'-'+id,dependencyOnly:false,...structuredClone(defs.find(d=>d.id===id))};if(exemplar&&c.catalog==='mobs'){row.drops=row.dropTable.map(({itemId,...d})=>({...d,[wireItem]:{catalog:'items',key:'items-'+itemId},...(wireTag?{[wireTag]:'item'}:{})}));delete row.dropTable;}return row;});}return{json:JSON.stringify({formatVersion:12,gameVersion:'mock',name:'Export',entries}),warnings:[]};};
 game.planContentPackImport=raw=>{
  const p=JSON.parse(raw),defs={},linked={},instanceTemplates=[];
  for(const [cat,entries] of Object.entries(p.entries)){
   if(cat==='instances'){
    for(const entry of entries){
     if(!entry.blueprint)return {errors:[{code:'badEntry',field:'blueprint'}]};
     const {key,dependencyOnly,...t}=structuredClone(entry);
     for(const [i,s] of t.blueprint.spawners.entries()){
      if(!Array.isArray(s.drops)||'dropTable' in s)return {errors:[{code:'badEntry',catalog:'instances',key,field:'blueprint.spawners['+i+'].drops'}]};
      if(s.mob?.catalog!=='mobs'||!s.mob.key)return {errors:[{code:'badEntry',field:'mob'}]};
      // Real MMOS 1.x normalizes portable blueprint cells to integers.
      s.x=Math.floor(s.x);s.y=Math.floor(s.y);
      s.mobDefId=Number(s.mob.key.split('-').at(-1));delete s.mob;
      s.dropTable=[];
      for(const [j,d] of s.drops.entries()){
       if(d[wireItem]?.catalog!=='items'||!d[wireItem].key||wireTag&&d[wireTag]!=='item')return{errors:[{code:'badEntry',field:'blueprint.spawners['+i+'].drops['+j+']'}]};
       const itemId=Number(d[wireItem].key.split('-').at(-1)),row={...d};delete row[wireItem];if(wireTag)delete row[wireTag];s.dropTable.push({...row,itemId});
      }
      delete s.drops;
     }
     instanceTemplates.push({key,template:t,dependencyOnly:false});
    }
   }else if(cat==='pvpMaps'){defs[cat]=entries.map((e,i)=>({key:e.key,id:pvpId+i,def:{...structuredClone(e),id:pvpId+i}}));}
   else linked[cat]=entries.map(e=>({key:e.key,id:e.id,name:e.name}));
  }
  return {plan:{defs,linked,warnings:[],collections:[],instanceTemplates,deferredInstanceQuestBindings:[]},preview:{catalogs:[]}};
 };
 game.commitContentPackImport=plan=>{writes++;const created=[];for(const e of plan.defs.pvpMaps||[]){sim.pvpMaps.defs.push(e.def);created.push(e.id);pvpId++;}return {catalogs:{pvpMaps:{created}},instanceTemplates:plan.instanceTemplates};};
 return {sim,ui,mmos:{state:{sim,store},game},writes:()=>writes};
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
 sim.unlocks.arenas=false;assert.throws(()=>buildSpatialDraft(mmos,{...opts,kind:'arena'}),/Не открыты исследования: Арены/);
});

test('regression 0.8.0: native rejects missing portable drops, including empty drops; generated dungeon preserves exact item refs and quantities',()=>{
 const {mmos,writes}=fixture(),draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
 const prepared=prepareSpatial(mmos,draft),entry=JSON.parse(prepared.raw).entries.instances[0];
 for(const [i,sp] of entry.blueprint.spawners.entries()){
  assert.ok(Array.isArray(sp.drops));assert.equal('dropTable' in sp,false);
  const local=draft.rows[0].blueprint.spawners[i];
  assert.deepEqual(sp.drops,local.dropTable.map(({itemId,...d})=>({...d,item:{catalog:'items',key:'items-'+itemId}})));
 }
 const old=JSON.parse(prepared.raw);for(const sp of old.entries.instances[0].blueprint.spawners){sp.dropTable=sp.drops;delete sp.drops;}
 assert.deepEqual(mmos.game.planContentPackImport(JSON.stringify(old)).errors,[{code:'badEntry',catalog:'instances',key:entry.key,field:'blueprint.spawners[0].drops'}]);
 assert.equal(writes(),0);
 assert.equal(commitSpatial(mmos,prepared).count,1);
});
test('portable item discriminator and reference field follow an exported mob sample',()=>{
 const {mmos,writes}=fixture({wireItem:'itemRef',wireTag:'kind',exemplar:true});
 const draft=buildSpatialDraft(mmos,{...opts,kind:'raid',count:1});
 const prepared=prepareSpatial(mmos,draft),entry=JSON.parse(prepared.raw).entries.instances[0];
 assert.ok(entry.blueprint.spawners.some(sp=>sp.drops.length));
 assert.ok(entry.blueprint.spawners.flatMap(sp=>sp.drops).every(d=>d.kind==='item'&&d.itemRef.catalog==='items'));
 assert.equal(writes(),0);
});
test('portable probe works without a sample on a tagged item shape',()=>{
 const {mmos,writes}=fixture({wireItem:'item',wireTag:'type'});
 const d=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1}),p=prepareSpatial(mmos,d);
 assert.ok(JSON.parse(p.raw).entries.instances[0].blueprint.spawners.flatMap(s=>s.drops).every(d=>d.type==='item'));
 assert.equal(writes(),0);
});
test('rejects native changes to loot quantities or loss of the boss reward',()=>{
 for(const mode of ['qty','missing']){
  const {mmos,writes}=fixture(),original=mmos.game.planContentPackImport;
  const draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
  mmos.game.planContentPackImport=(raw,o)=>{const p=original(raw,o);const boss=p.plan?.instanceTemplates[0]?.template.blueprint.spawners.find(s=>s.isBoss);if(boss){if(mode==='qty')boss.dropTable[0].qtyMax=2;else boss.dropTable=[];}return p;};
  assert.throws(()=>prepareSpatial(mmos,draft),/Формат принят, но игра изменила/);assert.equal(writes(),0);
 }
});
test('spatial research revoked between check and commit prevents any import',()=>{
 const {mmos,sim,writes}=fixture(),p=prepareSpatial(mmos,buildSpatialDraft(mmos,{...opts,kind:'arena',count:1}));
 sim.unlocks.arenas=false;
 assert.throws(()=>commitSpatial(mmos,p),/Не открыты исследования: Арены/);
 assert.equal(writes(),0);
});

test('regression: MMOS floors blueprint camp positions; integer-room generation preserves all coordinates and loot',()=>{
 for(const kind of ['dungeon','raid']){
  const {mmos,writes}=fixture();
  const draft=buildSpatialDraft(mmos,{...opts,kind,count:1});
  assert.ok(draft.rows[0].blueprint.spawners.every(s=>Number.isInteger(s.x)&&Number.isInteger(s.y)));
  const prepared=prepareSpatial(mmos,draft);
  // Reproduce user's original half-cell bug: the parser accepts the old shape,
  // but returns a different x/y. The generator now authors native cells.
  const raw=JSON.parse(prepared.raw);
  const old=raw.entries.instances[0].blueprint.spawners[0];
  const originalX=old.x,originalY=old.y;old.x+=.5;old.y+=.5;
  const native=mmos.game.planContentPackImport(JSON.stringify(raw)).plan.instanceTemplates[0].template.blueprint.spawners[0];
  assert.equal(native.x,originalX);assert.equal(native.y,originalY);
  assert.notEqual(old.x,native.x);assert.notEqual(old.y,native.y);
  const invalid=structuredClone(draft.rows[0]);invalid.blueprint.spawners[0].x+=.5;
  assert.throws(()=>validateBlueprint(invalid),/целыми клетками/);
  assert.equal(writes(),0);
  assert.equal(commitSpatial(mmos,prepared).count,1);
 }
});
test('native planner moving a camp to another integer cell still blocks import',()=>{
 const {mmos,writes}=fixture(),draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
 const original=mmos.game.planContentPackImport;
 mmos.game.planContentPackImport=(raw,o)=>{const p=original(raw,o);const s=p.plan?.instanceTemplates[0]?.template.blueprint.spawners[0];if(s)s.x++;return p;};
 assert.throws(()=>prepareSpatial(mmos,draft),/лагерь #1: x/);
 assert.equal(writes(),0);
});

test('regression: volatile exporter metadata does not invalidate already checked spatial JSON',()=>{
 for(const kind of ['dungeon','raid','arena']){
  const {mmos,writes}=fixture(),exp=mmos.game.exportContentPack,plan=mmos.game.planContentPackImport;
  let exports=0,raws=[];
  mmos.game.exportContentPack=(...args)=>{const res=exp(...args),body=JSON.parse(res.json);body.exportedAt=++exports;return {...res,json:JSON.stringify(body)};};
  mmos.game.planContentPackImport=(raw,options)=>{raws.push(raw);return plan(raw,options);};
  const p=prepareSpatial(mmos,buildSpatialDraft(mmos,{...opts,kind,count:1})),n=exports;
  assert.equal(writes(),0);
  assert.equal(commitSpatial(mmos,p).count,1);
  assert.equal(exports,n);assert.equal(raws.at(-1),p.raw);
 }
});
test('revalidation still rejects changed binding, geometry, and tampered JSON',()=>{
 for(const issue of ['binding','geometry','raw']){
  const {mmos,writes}=fixture(),native=mmos.game.planContentPackImport;
  const p=prepareSpatial(mmos,buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1}));
  if(issue==='raw')p.raw+=' ';
  else mmos.game.planContentPackImport=(raw,options)=>{const r=native(raw,options);if(issue==='binding')r.plan.linked.mobs[0].id=901;else r.plan.instanceTemplates[0].template.blueprint.spawners[0].x++;return r;};
  assert.throws(()=>commitSpatial(mmos,p),/План устарел|больше не подходит/);assert.equal(writes(),0);
 }
});
function editorFixture(){
 const f=fixture(),{mmos,sim,ui}=f;
 const old=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1,seed:10}).rows[0];
 sim.instances.push({...old,id:0,status:'closed',name:'Existing dungeon',x:20,y:20});
 ui.editingInstanceId=0;ui.instances=[{id:0,status:'closed',activeRuns:0,playersInside:0,queued:0,sizeClass:0}];
 let applied=[];
 const commit=mmos.game.commitContentPackImport;
 mmos.game.commitContentPackImport=plan=>{const result=commit(plan);
  for(const t of result.instanceTemplates)ui.pendingContentTemplates.push({key:t.key+'-new',bindKey:t.key,template:structuredClone(t.template),bindings:[]});
  return result;
 };
 mmos.game.applyContentTemplate=(id,key)=>{const t=ui.pendingContentTemplates.find(x=>x.key===key);if(!t)return false;applied.push([id,key]);Object.assign(sim.instances.find(x=>x.id===id),structuredClone(t.template));return true;};
 return {...f,applied};
}
test('editor target: use checked template on the same closed dungeon only, including id zero and collision in tray',()=>{
 const {mmos,sim,ui,applied,writes}=editorFixture(),target=editorTarget(mmos);
 const d=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1}),p=prepareSpatial(mmos,d,target);
 ui.pendingContentTemplates.push({key:p.keys[0],bindKey:p.keys[0],template:{name:'unrelated'},bindings:[]});
 assert.equal(writes(),0);assert.equal(applied.length,0);
 const result=commitSpatial(mmos,p);
 assert.equal(result.applied,true);assert.deepEqual(applied,[[0,p.keys[0]+'-new']]);
 assert.equal(sim.instances[0].name,d.rows[0].name);assert.equal(sim.instances[0].x,20);
});
test('editor target: refusal if opened, modified, switched, busy or wrong size',()=>{
 for(const issue of ['open','changed','switched','busy','size']){
  const {mmos,sim,ui,applied,writes}=editorFixture(),target=editorTarget(mmos);
  const draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
  if(issue==='size'){sim.instances[0].sizeClass=1;assert.throws(()=>prepareSpatial(mmos,draft,editorTarget(mmos)),/того же типа и размера/);continue;}
  const p=prepareSpatial(mmos,draft,target);
  if(issue==='open')ui.instances[0].status='open';
  else if(issue==='changed')sim.instances[0].blueprint.ground[0]=7;
  else if(issue==='switched')ui.editingInstanceId=null;
  else ui.instances[0].activeRuns=1;
  assert.throws(()=>commitSpatial(mmos,p),/изменилось|Закройте/);
  assert.equal(writes(),0);assert.equal(applied.length,0);
 }
});
test('editor fallback: no pending template means no automatic replacement',()=>{
 const {mmos,sim,ui,applied}=editorFixture(),draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1}),p=prepareSpatial(mmos,draft,editorTarget(mmos));
 const native=mmos.game.commitContentPackImport;
 mmos.game.commitContentPackImport=plan=>{const r=native(plan);ui.pendingContentTemplates=[];return r;};
 const result=commitSpatial(mmos,p);
 assert.equal(applied.length,0);assert.equal(sim.instances[0].name,'Existing dungeon');assert.match(result.notes,/Автоматическая замена не выполнялась/);
});

test('PvE balance: deterministic 24/42 decorations, more encounters, three monotone profiles, no shared mob mutation',async()=>{
 const {dungeonBalanceSummary}=await import('../Mod Content Generator V0.8.5/dungeonBalance.js');
 for(const kind of ['dungeon','raid']){
  const {mmos,sim}=fixture();sim.unlocks.mobChampions=true;sim.unlocks.townDecor=true;sim.unlocks.spookyTheme=true;sim.unlocks.dungeonDressing=true;
  const before=structuredClone(sim.mobDefs),summaries=[];
  for(const difficulty of ['relaxed','normal','hard']){
   const draft=buildSpatialDraft(mmos,{...opts,kind,count:1,difficulty});
   assert.deepEqual(draft,buildSpatialDraft(mmos,{...opts,kind,count:1,difficulty}));
   const row=draft.rows[0],b=row.blueprint,summary=dungeonBalanceSummary(row,sim.items.defs,draft.opt);
   summaries.push(summary);assert.equal(summary.decor,kind==='raid'?42:24);assert.equal(summary.camps,kind==='raid'?13:5);
   assert.ok(summary.mobs>(kind==='raid'?28:7));assert.ok(summary.elites>0);assert.ok(summary.estimatedLoot<=summary.lootBudget+.01);
   assert.ok(b.spawners.every(s=>s.minLevel>=1&&s.maxLevel<=5&&!s.respawnEnabled&&s.autoDamageMult<=1.5));
   assert.ok(b.spawners.filter(s=>s.isBoss).every(s=>s.healthMult>=4.5&&s.maxMobs===1&&s.dropTable.length));
  }
  assert.ok(summaries[0].healthBudget<summaries[1].healthBudget&&summaries[1].healthBudget<summaries[2].healthBudget);
  assert.deepEqual(sim.mobDefs,before);
 }
});
test('all seeds fill balanced decorations with distinct reachable floor cells, respecting locked decor and champions',()=>{
 const {mmos,sim}=fixture();Object.assign(sim.unlocks,{mobChampions:false,townDecor:false,spookyTheme:false,dungeonDressing:false,infernalTheme:false});
 const free=new Set(['boulder','bush','flowerTuft','tree','cactus']);
 for(const kind of ['dungeon','raid'])for(let seed=0;seed<64;seed++){
  const row=buildSpatialDraft(mmos,{...opts,kind,count:1,seed}).rows[0],b=row.blueprint;
  assert.equal(b.decor.length,kind==='raid'?42:24);
  assert.equal(new Set(b.decor.map(d=>d.x+','+d.y)).size,b.decor.length);
  assert.ok(b.decor.every(d=>free.has(d.kind)&&b.ground[d.y*b.width+d.x]===7));
  assert.ok(b.spawners.every(s=>!s.champion));assert.ok(validateBlueprint(row));
 }
 sim.unlocks.townDecor=true;sim.unlocks.dungeonDressing=true;sim.unlocks.mobChampions=true;
 const unlocked=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1}).rows[0];
 assert.ok(unlocked.blueprint.decor.some(d=>!free.has(d.kind)));assert.ok(unlocked.blueprint.spawners.some(s=>s.champion));
});
test('PvE rewards take the actual comparable fair-haul and calibrated native estimate; price movement cannot stale checked JSON',async()=>{
 const {dungeonBalanceSummary}=await import('../Mod Content Generator V0.8.5/dungeonBalance.js');
 const {mmos,sim,ui,writes}=fixture();
 sim.items.defs[0].vendorPrice=10;sim.items.defs[1].vendorPrice=20;
 sim.instances.push({id:42,name:'Reference',kind:'dungeon',minLevel:1,blueprint:{spawners:[{maxMobs:1,dropTable:[{itemId:40,chance:100}]}]}});
 ui.instances.push({id:42,kind:'dungeon',minLevel:1,spawnerCount:1,lootValue:{ref:3,gold:20}});
 const draft=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
 assert.equal(draft.opt.lootRefSource,'native');assert.equal(draft.opt.lootRefPerCamp,3);assert.equal(draft.opt.lootPriceScale,2);
 const summary=dungeonBalanceSummary(draft.rows[0],sim.items.defs,draft.opt);
 assert.equal(summary.lootBudget,15);assert.ok(summary.estimatedLoot<=15);
 const reduced=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1,lootPercent:50});
 assert.equal(dungeonBalanceSummary(reduced.rows[0],sim.items.defs,reduced.opt).lootBudget,7.5);
 const prepared=prepareSpatial(mmos,draft);ui.instances[0].lootValue.gold=33;ui.instances[0].lootValue.ref=4;
 assert.equal(commitSpatial(mmos,prepared).count,1);assert.equal(writes(),1);
});
test('PvE import refuses missing decorations, moved props, changed elite/health/damage or inserted enrage',()=>{
 for(const issue of ['decor','move','elite','health','damage','enrage']){
  const {mmos,sim,writes}=fixture();sim.unlocks.mobChampions=true;const original=mmos.game.planContentPackImport;
  const d=buildSpatialDraft(mmos,{...opts,kind:'dungeon',count:1});
  mmos.game.planContentPackImport=(raw,o)=>{const p=original(raw,o),b=p.plan?.instanceTemplates[0]?.template.blueprint;
   if(b){
    if(issue==='decor')b.decor.pop();else if(issue==='move')b.decor[0].x++;
    else if(issue==='elite')b.spawners.find(s=>s.champion).champion=false;
    else if(issue==='health')delete b.spawners.find(s=>s.isBoss).healthMult;
    else if(issue==='damage')b.spawners.find(s=>s.isBoss).autoDamageMult=4;
    else b.spawners[0].enrage=true;
   }
   return p;
  };
  assert.throws(()=>prepareSpatial(mmos,d),/декор|флаги|healthMult|autoDamageMult/);assert.equal(writes(),0);
 }
});
test('PvE balance works on exact level 1 and high level with only matching reward definitions',()=>{
 for(const level of [1,60]){
  const {mmos,sim}=fixture();sim.items.defs=[{id:40,name:'A',kind:'gear',minLevel:level,quality:2,vendorPrice:20}];
  const d=buildSpatialDraft(mmos,{...opts,kind:'dungeon',level,levelMax:level,count:1});
  assert.ok(d.rows[0].blueprint.spawners.every(s=>s.minLevel===level&&s.maxLevel===level));
  assert.ok(d.rows[0].blueprint.spawners.find(s=>s.isBoss).dropTable.length);
  assert.equal(prepareSpatial(mmos,d).rows.length,1);
 }
});
