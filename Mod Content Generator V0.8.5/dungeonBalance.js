// Balance policy for newly generated PvE instances. This module does not
// pretend to implement MMOS's internal Fun/Challenge/Lethality formulas.
export const difficulties=[
 ['relaxed','Облегчённая'],['normal','Сбалансированная'],['hard','Сложная']
];
export const difficultyName=key=>difficulties.find(x=>x[0]===key)?.[1]||difficulties[1][1];
export const normalizeDifficulty=key=>difficulties.some(x=>x[0]===key)?key:'normal';
const profile=key=>({
 relaxed:{pack:[2,2],guard:1,normalHp:1.04,eliteHp:1.6,bossHp:4.5,bossDamage:1.06},
 normal:{pack:[3,3],guard:2,normalHp:1.16,eliteHp:2.1,bossHp:6,bossDamage:1.18},
 hard:{pack:[4,3],guard:2,normalHp:1.32,eliteHp:2.5,bossHp:7.5,bossDamage:1.32}
}[normalizeDifficulty(key)]);
const round=x=>Math.round(x*100)/100;
const stat=x=>Math.round(x*10)/10;
export function encounterStats(opt,{room,boss=false,guard=false,second=false,last=false},unlocks={}){
 const p=profile(opt.difficulty),raid=opt.kind==='raid',novice=opt.level<=4;
 // Damage rises more gently than effective HP and encounter length. This keeps
 // the level-1 experience survivable and avoids multiplying shared mob defs.
 if(boss){
  return {maxMobs:1,champion:false,healthMult:stat(Math.min(8,p.bossHp+(raid?1+(last ? .7 : 0):0))),autoDamageMult:stat(1+(p.bossDamage-1)*(novice ? .65 : 1)+(raid ? .06 : 0)),attackSpeedMult:1,
   ...(opt.difficulty==='hard'||(raid&&opt.difficulty!=='relaxed')||(!novice&&opt.difficulty==='normal')?{enrage:true}:{})};
 }
 const champion=guard&&unlocks.mobChampions===true;
 const hp=guard?(champion?p.eliteHp:Math.min(1.65,p.eliteHp)):p.normalHp;
 const damage=guard?(champion?(novice?1.12:1.20):1.08):1+(p.normalHp-1)*(novice ? .22 : .35);
 return {maxMobs:guard?p.guard+(raid?1:0):p.pack[second?1:0]+(raid?1:0),champion,healthMult:stat(hp),autoDamageMult:stat(damage),attackSpeedMult:1};
}
// Guaranteed free nature props. The additional sets are used ONLY when their
// corresponding actual research flag is true, not merely absent from an old SDK.
export function decorationPool(wall,unlocks={}){
 const base={slate:['boulder','boulder','bush'],ice:['boulder','boulder','flowerTuft'],moss:['bush','boulder','flowerTuft','tree'],obsidian:['boulder','boulder','bush'],sandstone:['boulder','cactus','bush']}[wall]||['boulder','bush','flowerTuft'];
 const pool=base.slice();
 if(unlocks.townDecor===true)pool.push('torch','crate','barrel','torch');
 if(unlocks.spookyTheme===true)pool.push('standingStone','deadTree','gravestone');
 if(unlocks.dungeonDressing===true)pool.push(...(wall==='ice'?['crystals','runeCircle','statue']:wall==='moss'?['statue','altar','crystals']:['banner','statue','runeCircle','altar']));
 if(wall==='obsidian'&&unlocks.infernalTheme===true)pool.push('hellSpikes','hellfireBrazier','chainedObelisk');
 return pool;
}
export function lootReferencePerCamp(ui,kind,level){
 // Use the game's actual fair-haul reference for a comparable authored
 // instance, if present. Its formula is not public; use only same-level/kind
 // examples and normalize by number of camps. Freeze this in the draft.
 const matches=(ui?.instances||[]).filter(s=>s.kind===kind&&s.minLevel===level&&s.spawnerCount>0&&Number.isFinite(s.lootValue?.ref)&&s.lootValue.ref>0).sort((a,b)=>a.id-b.id);
 if(matches.length){
  const rates=matches.map(s=>s.lootValue.ref/s.spawnerCount).sort((a,b)=>a-b);
  return {perCamp:Math.max(.01,round(rates[Math.floor(rates.length/2)])),source:'native'};
 }
 // Initial heuristic (the reported level-1 dungeon: ~9g for three camps).
 return {perCamp:round((level+2)*(kind==='raid'?1.35:1)),source:'heuristic'};
}
export function itemLootPrice(item){
 const p=Number(item?.vendorPrice);
 if(Number.isFinite(p)&&p>0)return p;
 // Stable fallback: no live trading averages in the import signature.
 return Math.max(1,(Number(item?.minLevel)||1)+2)*[1,1.3,1.65,2.1,2.6][Math.max(0,Math.min(4,Math.trunc(Number(item?.quality)||0)))];
}
function itemOnlyValue(spawners,items){
 const byId=new Map(items.map(i=>[i.id,i]));
 let value=0;
 for(const c of spawners)for(const d of c.dropTable||[]){
  const i=byId.get(d.itemId);
  if(!i||i.kind!=='gear'||d.questId!=null||d.weight!=null||d.picks!=null||d.mountId!=null||d.petId!=null)return null;
  value+=c.maxMobs*itemLootPrice(i)*d.chance/100*((d.qtyMin??1)+(d.qtyMax??1))/2;
 }
 return value;
}
export function lootPriceCalibration(ui,instances,items,kind,level){
 // The native value can differ from vendor prices. When old same-level
 // instanced gear-only drops have a native readout, calibrate the proxy
 // against them, with a robust bounded median. Freeze it at generation.
 const ratios=[];
 for(const snap of ui?.instances||[]){
  if(snap.kind!==kind||snap.minLevel!==level||!(snap.lootValue?.gold>0))continue;
  const row=instances.find(x=>x.id===snap.id),sp=row?.blueprint?.spawners;
  if(!Array.isArray(sp)||!sp.length||sp.length!==snap.spawnerCount)continue;
  const estimate=itemOnlyValue(sp,items);
  if(estimate>0)ratios.push(snap.lootValue.gold/estimate);
 }
 ratios.sort((a,b)=>a-b);
 return ratios.length?{scale:round(Math.max(.25,Math.min(4,ratios[Math.floor(ratios.length/2)]))),source:'native'}:{scale:1,source:'vendor'};
}
export function intendedLootBudget(opt,n){return round(opt.lootRefPerCamp*n*(opt.lootPercent??100)/100);}
export function allocateDungeonLoot(opt,spawners,items,rand){
 const bosses=spawners.filter(s=>s.isBoss),trash=spawners.filter(s=>!s.isBoss&&items.some(i=>i.minLevel<=s.minLevel));
 const budget=intendedLootBudget(opt,spawners.length);
 // Bosses carry the majority of value. Every boss has a loot entry, but
 // its chance is capped to the budget, not always 100% as in older versions.
 const bossShare=trash.length ? .70 : 1;
 const eachBoss=budget*bossShare/Math.max(1,bosses.length),eachTrash=budget*(1-bossShare)/Math.max(1,trash.length);
 const used=new Set();
 for(const s of [...bosses,...trash]){
  const allowance=s.isBoss?eachBoss:eachTrash;
  const candidates=items.filter(i=>i.minLevel<=s.minLevel&&Number.isFinite(itemLootPrice(i))).map(i=>({i,price:itemLootPrice(i)*(opt.lootPriceScale??1),tie:rand()}));
  if(!candidates.length)continue;
  const targetChance=s.isBoss?65:10;
  // Prefer fair-value level-appropriate rewards, varied slots/IDs, and a
  // modest quality premium for bosses; an ultra-expensive legendary is not
  // more important than a dependable, useful reward.
  const score=x=>{
   const actual=Math.min(100,allowance*100/(x.price*s.maxMobs));
   const q=Number(x.i.quality)||0;
   return Math.abs(Math.log(Math.max(.01,actual)/targetChance))+(used.has(x.i.id) ? .40 : 0)+(s.isBoss?Math.abs(q-1.6)*.18:q*.12)+Math.max(0,s.minLevel-x.i.minLevel)*.035+x.tie*.15;
  };
  candidates.sort((a,b)=>score(a)-score(b)||a.i.id-b.i.id);
  const affordable=candidates.filter(x=>allowance*100/(x.price*s.maxMobs)>=1);
  const x=affordable[0]||candidates.slice().sort((a,b)=>a.price-b.price||a.i.id-b.i.id)[0],chance=Math.min(100,Math.floor(allowance*100/(x.price*s.maxMobs)));
  // A minimum 1% on bosses if even the cheapest item is too expensive.
  // Non-bosses can be loot-free rather than exceed the budget.
  if(chance<1&&!s.isBoss)continue;
  s.dropTable=[{itemId:x.i.id,chance:Math.max(1,chance),qtyMin:1,qtyMax:1}];
  used.add(x.i.id);
 }
}
export function dungeonBalanceSummary(row,items,opt){
 const s=row.blueprint.spawners||[],byId=new Map(items.map(i=>[i.id,i]));
 const estimated=s.reduce((sum,c)=>sum+c.maxMobs*(c.dropTable||[]).reduce((a,d)=>a+itemLootPrice(byId.get(d.itemId))*d.chance/100*((d.qtyMin??1)+(d.qtyMax??1))/2,0),0);
 return {decor:row.blueprint.decor?.length||0,camps:s.length,bosses:s.filter(c=>c.isBoss).length,
  mobs:s.reduce((n,c)=>n+c.maxMobs,0),elites:s.filter(c=>c.champion).reduce((n,c)=>n+c.maxMobs,0),
  healthBudget:round(s.reduce((n,c)=>n+c.maxMobs*(c.healthMult??(c.isBoss?4:c.champion?2:1)),0)),
  estimatedLoot:round(estimated*(opt.lootPriceScale??1)),lootBudget:intendedLootBudget(opt,s.length),lootRefSource:opt.lootRefSource,lootPriceSource:opt.lootPriceSource,
  fallbackPrices:s.some(c=>c.dropTable.some(d=>!(Number(byId.get(d.itemId)?.vendorPrice)>0)))};
}
