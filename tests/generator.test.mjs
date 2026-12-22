import test from 'node:test';
import assert from 'node:assert/strict';
import {generateClasses,normalize,generateStandaloneAbilities,generateSubclassDrafts,generateRaces} from '../Mod Content Generator V0.8.4/generator.js';
import {prepareImport,checkPlan,prepareAbilities,prepareSubclasses,prepareRaces} from '../Mod Content Generator V0.8.4/pack.js';

test('seed deterministic, options hard bounded, unique names and ability ownership',()=>{
 assert.deepEqual(normalize(99,-20,9),{count:50,seed:0,subclasses:4});
 for(let seed=0;seed<100;seed++)for(let n=1;n<=6;n++)for(let sub=2;sub<=4;sub++){
  const rows=generateClasses(n,seed,sub);
  assert.deepEqual(rows,generateClasses(n,seed,sub));
  assert.equal(rows.length,n);
  const keys=[];
  for(const c of rows){
   keys.push(c.key,...c.abilities.map(a=>a.key));assert.equal(c.subclasses.length,sub);
   assert.deepEqual(c.abilities.map(a=>a.minLevel),[1,3,5]);
   assert.equal(c.abilities.length,3);
   for(const s of c.subclasses){assert.equal(s.role,c.role);keys.push(s.key,...s.abilities.map(a=>a.key));assert.ok(s.abilities.every(a=>a.minLevel>=10));}
   if(c.role==='healer')assert.ok(c.abilities.some(a=>a.effects.some(e=>e.kind==='heal')));
   if(c.role==='tank')assert.ok(c.abilities.some(a=>a.effects.some(e=>e.kind==='taunt')));
  }
  assert.equal(new Set(keys).size,keys.length);
 }
 assert.notDeepEqual(generateClasses(6,1,2),generateClasses(6,2,2));
});
// Synthetic fixture only; this deliberately exercises two plausible adapter shapes.
// It is NOT the game engine nor evidence that a specific portable schema is supported in MMOS.
function mock({nested=false,bad=false,locked=false,warning=false,extra=false,observed=false}={}){
 const classes=[{id:1,name:'Preset',symbol:'existing',attackStyle:'melee',armorType:'heavy',armamentTypes:['sword']}];
 const abilities=[{id:1,name:'Preset hit',icon:'existing-attack',wielder:'player',target:'enemy',effects:[{kind:'damage',amount:10}]},{id:2,name:'Preset heal',icon:'existing-heal',wielder:'player',target:'ally',effects:[{kind:'heal',amount:10}]}];
 const entry=(key,data)=>nested?{key,data}:{key,...data};
 const body=r=>nested?r.data:r;
 const sample={format:'synthetic-fixture',formatVersion:1,gameVersion:'fixture',packId:'source',revision:4,entries:{classes:[entry('old',{name:'Preset',availableRoles:['tank'],armamentTypes:['sword'],...(observed?{pets:[]}: {})})],abilities:[entry('old',{name:'Preset hit',classRefs:[]})]},collections:[{key:'old'}],menuSettings:{classes:{}},worldMap:{fake:true}};
 let calls=0;
 const game={
  exportContentPack:()=>({json:JSON.stringify(sample),warnings:[]}),
  planContentPackImport(raw){
   calls++;const p=JSON.parse(raw);
   assert.equal(p.format,sample.format);assert.equal(p.revision,1);assert.deepEqual(p.collections,[]);assert.ok(!p.worldMap&&!p.menuSettings);
   const fields=observed?['class','abilities']:nested?['classId','abilityIds']:['classRef','abilityRefs'];
   if(observed&&p.entries.classes.some(r=>!Array.isArray(body(r).pets)))return {errors:[{code:'badEntry',catalog:'classes',field:'pets'}]};
   if(p.entries.subclasses.some(r=>!body(r)[fields[0]]||!body(r)[fields[1]]))return {errors:[{code:'badEntry'}]};
   const ids={};for(const [cat,rows] of Object.entries(p.entries))ids[cat]=new Map(rows.map((r,i)=>[r.key,i+10]));
   const resolve=r=>ids[r.catalog]?.get(r.key);
   const defs={};for(const [cat,rows] of Object.entries(p.entries)){
    defs[cat]=rows.map(r=>{const d=structuredClone(body(r));if(cat==='abilities')d.classIds=d.classRefs.map(resolve);
      if(cat==='subclasses'){d.classId=resolve(d[fields[0]]);d.abilityIds=d[fields[1]].map(resolve);if(bad)d.abilityIds=[];}
      return {id:ids[cat].get(r.key),key:r.key,def:d};
    });
   }
   if(extra)defs.items=[{id:99}];
   return {plan:{defs,linked:{},warnings:warning?[{code:'detachedRef'}]:[],collections:[],instanceTemplates:[],guards:{}},preview:{catalogs:Object.keys(defs).map(catalog=>({catalog,locked})),warnings:[]}};
  },
  commitContentPackImport(){throw Error('prepare must never mutate world');}
 };
 const mmos={game,state:{sim:{classes:{defs:classes,subclasses:[],roles:['tank','damage','healer'].map(key=>({key})),weaponTypes:[{key:'sword',mainHand:true,defaultStyle:'melee',defaultHands:1,offHand:'dualWield'},{key:'bow',mainHand:true,defaultStyle:'ranged'},{key:'staff',mainHand:true,defaultStyle:'magic'}]},abilities:{defs:abilities}}}};
 return {mmos,calls:()=>calls};
}
for(const nested of [false,true])test('export-driven preview and exact link checks '+(nested?'nested':'flat'),()=>{
 const {mmos}=mock({nested});const opt=normalize(6,220,4),rows=generateClasses(opt.count,opt.seed,opt.subclasses);
 const p=prepareImport(mmos,rows,opt);
 assert.deepEqual(checkPlan(p.plan,p.preview,p.expected),[]);
 assert.equal(p.plan.defs.classes.length,6);assert.equal(p.plan.defs.subclasses.length,24);assert.equal(p.plan.defs.abilities.length,42);
 assert.equal(JSON.parse(p.raw).packId,'mdosuzhev.cg.220.6.4');
});
for(const k of ['bad','locked','warning','extra'])test('fails closed: '+k,()=>{
 const {mmos}=mock({[k]:true});const opt=normalize(2,1,2);
 assert.throws(()=>prepareImport(mmos,generateClasses(2,1,2),opt),/Импорт заблокирован/);
});
test('no game export without exemplar classes',()=>{
 const {mmos}=mock();mmos.state.sim.classes.defs=[];
 assert.throws(()=>prepareImport(mmos,generateClasses(1,1,2),normalize(1,1,2)),/хотя бы один/);
});

test('regression: observed MMOS requires pets and subclass class/abilities',()=>{
 const {mmos,calls}=mock({observed:true});
 const opt=normalize(6,1,2), p=prepareImport(mmos,generateClasses(6,1,2),opt);
 const raw=JSON.parse(p.raw);
 assert.equal(calls(),1);
 assert.ok(raw.entries.classes.every(c=>Array.isArray(c.pets)&&!c.pets.length));
 assert.ok(raw.entries.subclasses.every(s=>s.class.catalog==='classes'&&s.abilities[0].catalog==='abilities'));
 assert.equal(p.plan.defs.abilities.length,30);
});

test('classes without skills; dual wield only melee and respected by plan',()=>{
 const {mmos}=mock({observed:true});
 const opt={...normalize(6,19,0),version:3,dualMode:'all',autoAbilities:false};
 const classes=generateClasses(opt.count,opt.seed,opt.subclasses,opt);
 assert.ok(classes.every(c=>c.abilities.length===0&&c.subclasses.length===0));
 const result=prepareImport(mmos,classes,opt);
 const defs=result.plan.defs.classes.map(r=>r.def);
 assert.ok(defs.every(c=>c.dualWield===(c.attackStyle==='melee')));
 assert.equal(result.plan.defs.abilities.length,0);
 const noDual=generateClasses(6,19,2,{dualMode:'off',autoAbilities:true});
 assert.ok(noDual.every(c=>!c.dualWield));
});
function supplementMock({wrongId=false,duplicate=false}={}){
 const {mmos}=mock({observed:true});
 const parent=mmos.state.sim.classes.defs[0];parent.availableRoles=['tank','damage'];parent.color=123;
 mmos.state.sim.races={defs:[{id:5,name:'Human'}]};
 const raceSample={key:'race-old',name:'Human',head:'none',back:'none',bodyScale:1,faction:null,classes:null,abilities:[],effects:[]};
 const classSample={key:'existing-class',name:parent.name,availableRoles:parent.availableRoles,armamentTypes:['sword'],pets:[]};
 const abilitySample={key:'existing-ability',name:'Preset hit',classes:[]};
 const envelope={format:'synthetic-fixture',formatVersion:1,gameVersion:'fixture',packId:'source',revision:1,entries:{}};
 mmos.game.exportContentPack=({catalogs})=>({json:JSON.stringify({...envelope,entries:catalogs.length===1&&catalogs[0].catalog==='races'?{races:[raceSample]}:{classes:[classSample],abilities:[abilitySample]}})});
 mmos.game.planContentPackImport=raw=>{
  const p=JSON.parse(raw), defs={},linked={}, preview={catalogs:[],warnings:[]}, ids={};
  for(const [cat,rows] of Object.entries(p.entries))ids[cat]=new Map(rows.map((r,i)=>[r.key,r.key==='existing-class'?(wrongId?99:parent.id):i+100]));
  const resolve=r=>ids[r.catalog]?.get(r.key);
  for(const [cat,rows] of Object.entries(p.entries)){
    defs[cat]=[];linked[cat]=[];
    for(const row of rows){
      const def=structuredClone(row), id=ids[cat].get(row.key);
      if(cat==='classes'&&row.key==='existing-class'&&!duplicate){linked[cat].push({key:row.key,id,how:'exact'});continue;}
      if(cat==='abilities')def.classIds=def.classes.map(resolve);
      if(cat==='subclasses'){def.classId=resolve(def.class);def.abilityIds=def.abilities.map(resolve);}
      if(cat==='races'){def.classIds=def.classes===null?null:def.classes.map(resolve);def.abilityIds=def.abilities.map(resolve);}
      defs[cat].push({key:row.key,id,def});
    }
    preview.catalogs.push({catalog:cat,locked:false});
  }
  return {plan:{defs,linked,warnings:[],collections:[],instanceTemplates:[],guards:{}},preview};
 };
 return {mmos,parent};
}
test('independent player skills with precise existing class binding',()=>{
 const {mmos,parent}=supplementMock();
 const opt={count:9,seed:42,classId:parent.id,wielder:'player',role:'tank',style:'melee',minLevel:5,maxLevel:12};
 const rows=generateStandaloneAbilities(opt.count,opt.seed,{...opt,ownerId:parent.id});
 assert.deepEqual(rows,generateStandaloneAbilities(opt.count,opt.seed,{...opt,ownerId:parent.id}));
 assert.ok(rows.some(a=>a.effects.some(e=>e.kind==='taunt')));
 const p=prepareAbilities(mmos,rows,opt);
 assert.equal(p.plan.defs.classes.length,0);
 assert.equal(p.plan.linked.classes[0].id,parent.id);
 assert.ok(p.plan.defs.abilities.every(a=>a.def.classIds[0]===parent.id&&!a.def.allowAll));
});
test('universal player and mob skills independently, no classes created',()=>{
 const {mmos}=supplementMock();
 for(const wielder of ['player','mob']){
  const opt={count:4,seed:42,classId:null,wielder,role:'damage',style:'magic',minLevel:1,maxLevel:5};
  const p=prepareAbilities(mmos,generateStandaloneAbilities(4,42,opt),opt);
  assert.ok(p.plan.defs.abilities.every(a=>a.def.classIds.length===0&&a.def.allowAll===(wielder==='player')&&a.def.wielder===wielder));
  assert.ok(!p.plan.defs.classes);
 }
});
test('separate subclasses and optional skills attach to existing class',()=>{
 const {mmos,parent}=supplementMock();
 const opt={count:2,seed:42,classId:parent.id,autoAbilities:true,role:'tank',style:'melee'};
 const rows=generateSubclassDrafts(parent,2,42,true);
 const p=prepareSubclasses(mmos,rows,opt);
 assert.ok(p.plan.defs.subclasses.every(s=>s.def.classId===parent.id&&s.def.abilityIds.length===1));
 assert.equal(p.plan.defs.abilities.length,2);
});
test('race generator: racial bonuses and optional existing class restrictions',()=>{
 const {mmos,parent}=supplementMock();
 for(const classId of [null,parent.id]){
  const opt={count:4,seed:42,classId};
  const rows=generateRaces(4,42,opt);
  assert.deepEqual(rows,generateRaces(4,42,opt));
  const p=prepareRaces(mmos,rows,opt);
  assert.equal(p.plan.defs.races.length,4);
  assert.ok(p.plan.defs.races.every(r=>r.def.released===false&&JSON.stringify(r.def.classIds)===JSON.stringify(classId==null?null:[classId])));
 }
});
for(const k of ['wrongId','duplicate'])test('never silently duplicates or misbinds existing class: '+k,()=>{
 const {mmos,parent}=supplementMock({[k]:true});
 const opt={count:4,seed:42,classId:parent.id,wielder:'player',role:'tank',style:'melee'};
 assert.throws(()=>prepareAbilities(mmos,generateStandaloneAbilities(4,42,{...opt,ownerId:parent.id}),opt),/Импорт заблокирован/);
});
test('single ability respects requested role',()=>{
 assert.equal(generateStandaloneAbilities(1,1,{role:'healer'})[0].effects[0].kind,'heal');
 assert.equal(generateStandaloneAbilities(1,1,{role:'tank'})[0].effects[0].kind,'taunt');
});
