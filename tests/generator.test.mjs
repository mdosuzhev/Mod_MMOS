import test from 'node:test';
import assert from 'node:assert/strict';
import {generateClasses,normalize} from '../mod/generator.js';
import {prepareImport,checkPlan} from '../mod/pack.js';

test('seed deterministic, options hard bounded, unique names and ability ownership',()=>{
 assert.deepEqual(normalize(99,-20,9),{count:6,seed:0,subclasses:4});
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
 const mmos={game,state:{sim:{classes:{defs:classes,subclasses:[],roles:['tank','damage','healer'].map(key=>({key})),weaponTypes:[{key:'sword',mainHand:true,defaultStyle:'melee'},{key:'bow',mainHand:true,defaultStyle:'ranged'},{key:'staff',mainHand:true,defaultStyle:'magic'}]},abilities:{defs:abilities}}}};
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
