import {requireResearch} from './research.js';
import {normalizeDifficulty,encounterStats,decorationPool,lootReferencePerCamp,lootPriceCalibration,allocateDungeonLoot} from './dungeonBalance.js';
// Spatial generation is deterministic and uses only operator APIs for writes.
// Terrain codes are stable SDK values from sim/nav/grid.d.ts.
import {definitions} from './data.js';
import {nameTheme,hashName,createNameAllocator} from './names.js';
const list=x=>Array.isArray(x)?x:[];
const clone=x=>JSON.parse(JSON.stringify(x));
const canon=x=>x&&typeof x==='object'?(Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]))):x;
const fingerprint=x=>JSON.stringify(canon(x));
const same=(a,b)=>fingerprint(a)===fingerprint(b);
const fail=s=>{throw Error(s);};
const int=(x,lo,hi,d)=>Number.isFinite(Number(x))?Math.max(lo,Math.min(hi,Math.trunc(Number(x)))):d;
const rng=seed=>{let s=Number(seed)>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
const choose=(arr,r)=>arr[Math.floor(r()*arr.length)];
const ref=(catalog,key)=>({catalog,key});
const rectPoints=({x,y,w,h})=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const bbox=points=>{const xs=points.map(p=>p.x),ys=points.map(p=>p.y);return{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};};
const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const inside=(r,p,pad=0)=>p.x>=r.x-pad&&p.x<=r.x+r.w+pad&&p.y>=r.y-pad&&p.y<=r.y+r.h+pad;
const zones=sim=>list(sim.zones);
const activeMaps=sim=>list(sim.pvpMaps?.defs??sim.pvpMaps);
const instances=sim=>list(sim.instances).filter(x=>x);
const themes=[
 {suffix:'Каменных залов',floor:7,wall:'slate',bg:'cave',color:0x8c939b},
 {suffix:'Ледяных глубин',floor:7,wall:'ice',bg:'cave',color:0x8acde7},
 {suffix:'Мшистых руин',floor:7,wall:'moss',bg:'cave',color:0x699653},
 {suffix:'Пепельных кузниц',floor:7,wall:'obsidian',bg:'lava',color:0xcc714b},
 {suffix:'Песчаных сводов',floor:7,wall:'sandstone',bg:'void',color:0xc2a36a}
];
const floorCodes=new Set([1,2,3,5,6,7,11,12,13,14,15,16,17]);
const pos=p=>({x:Number(p.x),y:Number(p.y)});
function getUi(mmos){try{return mmos.state.store?.getState?.()||{};}catch{return {};}}
export function spatialOptions(mmos,input){
 const sim=mmos.state.sim,ui=getUi(mmos),cap=int(ui.levelCap??sim.stats?.maxLevel,1,1000,60);
 const kind=['zone','dungeon','raid','arena'].includes(input.kind)?input.kind:'zone';
 const low=int(input.level,1,cap,1),high=int(input.levelMax,low,cap,Math.min(cap,low+4));
 const common={kind,seed:Number(input.seed)>>>0,count:int(input.count,1,kind==='zone'?4:3,1),level:low,levelMax:high,zoneSize:int(input.zoneSize,12,60,24),pvp:!!input.pvp};
 if(!['dungeon','raid'].includes(kind))return common;
 const quote=Number.isFinite(input.lootRefPerCamp)&&input.lootRefPerCamp>0?{perCamp:input.lootRefPerCamp,source:input.lootRefSource==='native'?'native':'heuristic'}:lootReferencePerCamp(ui,kind,low);
 const prices=Number.isFinite(input.lootPriceScale)&&input.lootPriceScale>0?{scale:input.lootPriceScale,source:input.lootPriceSource==='native'?'native':'vendor'}:lootPriceCalibration(ui,instances(sim),definitions(sim,'items'),kind,low);
 return {...common,difficulty:normalizeDifficulty(input.difficulty),lootRefPerCamp:quote.perCamp,lootRefSource:quote.source,lootPriceScale:prices.scale,lootPriceSource:prices.source,lootPercent:int(input.lootPercent,50,125,100)};
}
function activeLoot(sim,lo,hi){
 return definitions(sim,'items').filter(i=>i.kind==='gear'&&!i.shopToken&&!i.difficultyTier&&i.minLevel>=lo&&i.minLevel<=hi);
}
function suitableMobs(sim,lo,hi){
 const active=definitions(sim,'mobs'),items=activeLoot(sim,lo,hi),ids=new Set(items.map(i=>i.id));
 const known=active.filter(m=>list(m.dropTable).some(d=>ids.has(d.itemId))||list(sim.mobSpawners).some(s=>s?.mobDefId===m.id&&s.minLevel<=hi&&s.maxLevel>=lo));
 // Unknown-band mobs are preferable to explicitly unrelated loot tables. MobDef
 // itself has no level; the camp supplies levels. Strip inherited loot.
 return known.length?known:active;
}
function resources(sim,lo,hi){
 const ids=new Set(definitions(sim,'items').map(i=>i.id));
 return definitions(sim,'professions').flatMap(p=>list(p.gatherables).filter(g=>ids.has(g.itemId)&&g.requiredLevel>=lo&&g.requiredLevel<=hi).map(g=>({id:g.id,name:g.name,level:g.requiredLevel,profession:p.name,surface:g.surface||(/рыб|fish/u.test(String(g.name+' '+g.modelId).toLowerCase())?'water':'land')})));
}
function siteList(sim){
 return ['settlements','npcs','mobSpawners','worldBosses','gatherNodes','instances','factionSpawners','realmGates','summonStones','flightPaths','docks','stables','banks','graveyards','auctionHouses','craftStations','stalls'].flatMap(k=>list(sim[k]).filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.maxMobs!==0).map(p=>({...pos(p),padding:Math.max(3,Number(p.spawnRadius)||0)})));
}
function mainland(mmos){
 const sim=mmos.state.sim,g=sim.grid,ui=getUi(mmos);
 if(ui.activeRealmId!=null)fail('Откройте материк: генератор зон пока не работает в отдельных мирах.');
 const w=Math.min(g?.width||0,sim.stats?.worldW||g?.width||0),h=Math.min(g?.height||0,sim.stats?.worldH||g?.worldHeightHint||g?.height||0);
 if(!w||!h||typeof g.isWalkable!=='function')fail('Игровая сетка материка недоступна.');
 return {g,w,h};
}
function freeRect(mmos,r,occupied,sites){
 const {g,w,h}=mainland(mmos);
 if(r.x<1||r.y<1||r.x+r.w>w-1||r.y+r.h>h-1||occupied.some(z=>overlaps(r,z))||sites.some(p=>inside(r,p,p.padding)))return false;
 let region=null;
 for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){
  if(!g.isWalkable(x,y,'land'))return false;
  const code=g.terrainAt?.(x,y);if(code===0||code===4||code===8||code===9||code===10||code===15)return false;
  const reg=g.regions?.[y*g.width+x];if(Number.isInteger(reg)&&reg>=0){if(region===null)region=reg;else if(reg!==region)return false;}
 }
 return true;
}
function planZones(mmos,opt){
 const sim=mmos.state.sim,r=rng(opt.seed),{w,h}=mainland(mmos),size=opt.zoneSize;
 const reserved=zones(sim).filter(z=>z.points?.length>=3).map(z=>bbox(z.points)),sites=siteList(sim);
 const claim=createNameAllocator(opt.seed,()=>zones(sim).map(z=>z.name)),mobs=suitableMobs(sim,opt.level,opt.levelMax),loot=activeLoot(sim,opt.level,opt.levelMax),gathers=resources(sim,opt.level,opt.levelMax);
 const rows=[];
 if(size+2>=w||size+2>=h)fail('Материк слишком мал для зоны выбранного размера.');
 for(let n=0;n<opt.count;n++){
  let rect=null;
  // Seeded shortlist + bounded scan; no global terrain changes.
  for(let t=0;t<400&&!rect;t++){
   const candidate={x:1+Math.floor(r()*(w-size-1)),y:1+Math.floor(r()*(h-size-1)),w:size,h:size};
   if(freeRect(mmos,candidate,reserved,sites))rect=candidate;
  }
  let scanned=0;
  for(let y=1;!rect&&y+size<h&&scanned<5000;y+=Math.max(2,Math.floor(size/4)))for(let x=1;!rect&&x+size<w&&scanned++<5000;x+=Math.max(2,Math.floor(size/4))){
   const candidate={x,y,w:size,h:size};if(freeRect(mmos,candidate,reserved,sites))rect=candidate;
  }
  if(!rect)fail('Не найдено достаточно свободной связной земли для '+opt.count+' зон. Уменьшите размер или количество.');
  reserved.push(rect);
  const name=claim('Земли '+nameTheme(opt.seed,'zone-'+n),'zones',n),color=choose(themes,r).color;
  const at=(a,b)=>({x:rect.x+Math.floor(rect.w*a)+.5,y:rect.y+Math.floor(rect.h*b)+.5});
  const camps=mobs.length?[[.25,.25],[.75,.25],[.25,.75],[.75,.75]].map(([a,b],i)=>{
    const m=choose(mobs,r),level=opt.level+(i%(opt.levelMax-opt.level+1));const drop=loot.filter(x=>x.minLevel<=level);
    return {...at(a,b),mobDefId:m.id,name:m.name,minLevel:level,maxLevel:Math.min(opt.levelMax,level+1),maxMobs:3,spawnRadius:2,dropTable:drop.length?[{itemId:choose(drop,r).id,chance:10,qtyMin:1,qtyMax:1}]:[]};
   }):[];
  const nodes=gathers.filter(g=>g.surface!=='water').slice(0,3).map((g,i)=>({...at(.5,.2+.3*i),gatherableId:g.id,name:g.name,level:g.level,profession:g.profession}));
  rows.push({kind:'zone',name,rect,points:rectPoints(rect),minLevel:opt.level,maxLevel:opt.levelMax,displayColor:color,pvpEnabled:opt.pvp,camps,nodes,settlement:at(.5,.5)});
 }
 return rows;
}
function paintRect(b,x,y,w,h,code){
 for(let iy=y;iy<y+h;iy++)for(let ix=x;ix<x+w;ix++)if(ix>=0&&iy>=0&&ix<b.width&&iy<b.height)b.ground[iy*b.width+ix]=code;
}
function line(b,a,z,code,thick=3){
 const half=Math.floor(thick/2);
 paintRect(b,Math.min(a.x,z.x)-half,a.y-half,Math.abs(a.x-z.x)+thick,thick,code);
 paintRect(b,z.x-half,Math.min(a.y,z.y)-half,thick,Math.abs(a.y-z.y)+thick,code);
}
function makeBlueprint(size){return{width:size,height:size,ground:Array(size*size).fill(0),spawners:[],entrance:{x:1,y:1}};}
function wallBorder(b){
 const former=b.ground.slice();
 for(let y=1;y<b.height-1;y++)for(let x=1;x<b.width-1;x++)if(former[y*b.width+x]===0&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>floorCodes.has(former[(y+dy)*b.width+x+dx])))b.ground[y*b.width+x]=8;
}
function decorateDungeon(b,rooms,theme,r,unlocks,raid){
 const pool=decorationPool(theme.wall,unlocks),target=raid?42:24;
 const blocked=[b.entrance,b.exit,...b.spawners],used=new Set();
 b.decor=[];
 // Use the room perimeter, not the corridor centre or the encounter markers.
 // Every room gets its share, rather than a dense cluster at the entrance.
 for(let i=0;i<rooms.length;i++){
  const p=rooms[i],radius=p.radius,quota=Math.floor(target/rooms.length)+(i<target%rooms.length?1:0);
  const candidates=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
   const x=p.x+dx,y=p.y+dy,k=y*b.width+x;
   if(!floorCodes.has(b.ground[k])||used.has(k)||blocked.some(q=>Math.hypot(q.x-x,q.y-y)<1.9))continue;
   // Prefer corners then walls; don't block the view or crowd the centre.
   const corner=Math.abs(dx)===radius&&Math.abs(dy)===radius;
   candidates.push({x,y,k,priority:(corner?2:0)+r()});
  }
  candidates.sort((a,b)=>b.priority-a.priority);
  const selected=[];
  for(const c of candidates){
   if(selected.length>=quota)break;
   if(selected.some(d=>Math.hypot(d.x-c.x,d.y-c.y)<1.5))continue;
   selected.push(c);
  }
  // Fill a small room's remaining quota only with distinct floor cells.
  for(const c of candidates)if(selected.length<quota&&!selected.includes(c))selected.push(c);
  for(const c of selected){
   used.add(c.k);b.decor.push({x:c.x,y:c.y,kind:choose(pool,r)});
  }
 }
 if(b.decor.length!==target)fail('Не удалось разместить '+target+' украшений на проходимых клетках.');
}
function dungeonBlueprint(opt,theme,r,mobs,loot,unlocks={}){
 const raid=opt.kind==='raid',size=raid?52:26,b=makeBlueprint(size);
 const rooms=raid?[{x:8,y:8},{x:25,y:8},{x:43,y:8},{x:43,y:25},{x:25,y:25},{x:8,y:25},{x:8,y:43},{x:25,y:43},{x:43,y:43}]:[{x:6,y:6},{x:19,y:6},{x:19,y:19},{x:6,y:19}];
 if(r()<.5)for(const p of rooms)p.x=size-1-p.x;
 if(r()<.5)for(const p of rooms)p.y=size-1-p.y;
 rooms.forEach((p,i)=>{
  const radius=p.radius=(raid?5:3)+Math.floor(r()*2);
  if(i)line(b,rooms[i-1],p,theme.floor,raid?5:3);
  paintRect(b,p.x-radius,p.y-radius,radius*2+1,radius*2+1,theme.floor);
 });
 b.entrance=pos(rooms[0]);b.exit=pos(rooms.at(-1));wallBorder(b);
 const bossRooms=new Set(raid?[3,6,8]:[3]),minLootLevel=Math.min(...loot.map(x=>x.minLevel));
 let id=1,lastMob=null;
 const pickMob=(boss,guard)=>{
  const alternate=mobs.filter(m=>m.id!==lastMob),available=alternate.length?alternate:mobs;
  const kits=available.filter(m=>list(m.abilityIds).length>0);
  const m=choose((boss||guard)&&kits.length?kits:available,r);lastMob=m.id;return m;
 };
 const add=(p,i,isBoss,guard=false,second=false)=>{
  const m=pickMob(isBoss,guard),last=i===rooms.length-1,progress=raid?Math.floor(4*i/(rooms.length-1)):i-1;
  let level=Math.min(opt.levelMax,opt.level+progress+(isBoss?1:guard?1:0));
  if(isBoss)level=Math.max(level,minLootLevel);
  const stats=encounterStats(opt,{room:i,boss:isBoss,guard,second,last},unlocks);
  b.spawners.push({id:id++,x:p.x,y:p.y,mobDefId:m.id,moveSpeed:1,minLevel:level,maxLevel:level,
   ...stats,spawnRadius:isBoss||guard?1:2,aggroRadius:4,leashRadius:12,respawnTime:30,respawnEnabled:false,isBoss,dropTable:[],
   ...(isBoss?{bossLook:{scale:raid?1.8:1.5,adornment:theme.wall==='ice'?'frost':theme.wall==='obsidian'?'flame':'crown'}}:{})});
 };
 for(let i=1;i<rooms.length;i++){
  const p=rooms[i],isBoss=bossRooms.has(i);
  if(isBoss){add(p,i,true);continue;}
  // Two independent packs in the combat chamber, with the elite guard coming
  // later in the route. Boss chambers have no extra overlapping trash packs.
  const prev=rooms[i-1],delta=raid?3:2,vertical=prev.x!==p.x;
  add({x:p.x+(vertical?0:-delta),y:p.y+(vertical?-delta:0)},i,false);
  add({x:p.x+(vertical?0:delta),y:p.y+(vertical?delta:0)},i,false,i>1,true);
 }
 allocateDungeonLoot(opt,b.spawners,loot,r);
 b.bossOrder=b.spawners.filter(s=>s.isBoss).map(s=>s.id);b.nextSpawnerId=id;
 decorateDungeon(b,rooms,theme,r,unlocks,raid);
 return b;
}
function arenaBlueprint(theme,r){
 const b=makeBlueprint(26);b.entrance={x:13,y:13};
 paintRect(b,2,2,22,22,theme.floor);wallBorder(b);
 // Mirrored pillars; center & wide lanes always remain open.
 const offset=5+Math.floor(r()*3);
 for(const x of [offset,25-offset])for(const y of [8,17])paintRect(b,x-1,y-1,2,2,8);
 // Mirror both axes exactly, including the 2-cell width.
 for(let y=0;y<26;y++)for(let x=0;x<13;x++)b.ground[y*26+25-x]=b.ground[y*26+x];
 for(let y=0;y<13;y++)for(let x=0;x<26;x++)b.ground[(25-y)*26+x]=b.ground[y*26+x];
 return {blueprint:b,spawns:[{id:1,x:4,y:13,facing:2},{id:2,x:21,y:12,facing:6}],objectives:[],nextMarkerId:3};
}
export function validateBlueprint(row){
 const b=row.blueprint,inBounds=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<b.width&&y<b.height,ok=(x,y)=>inBounds(x,y)&&floorCodes.has(b.ground[y*b.width+x]);
 if(b.ground.length!==b.width*b.height||!ok(b.entrance.x,b.entrance.y))fail('Некорректное поле или вход: '+row.name);
 const queue=[b.entrance],seen=new Set([b.entrance.y*b.width+b.entrance.x]);
 for(let i=0;i<queue.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const x=queue[i].x+dx,y=queue[i].y+dy,k=y*b.width+x;if(ok(x,y)&&!seen.has(k)){seen.add(k);queue.push({x,y});}
 }
 const reachable=p=>inBounds(p.x,p.y)&&seen.has(p.y*b.width+p.x);
 if(b.spawners.some(s=>!Number.isInteger(s.x)||!Number.isInteger(s.y)))fail('Координаты лагерей должны быть целыми клетками: '+row.name);
 if(b.ground.some((c,i)=>floorCodes.has(c)&&!seen.has(i))||b.exit&&!reachable(b.exit)||b.spawners.some(s=>!reachable(s)))fail('Есть непроходимая комната или точка: '+row.name);
 if(row.kind==='arena'){
  if(b.spawners.length||row.spawns.length!==2||row.objectives.length||row.spawns.some(s=>!reachable(s)))fail('Недопустимая PvP-арена: '+row.name);
  for(let i=0;i<b.ground.length;i++)if(b.ground[i]!==b.ground[b.ground.length-1-i])fail('Арена несимметрична.');
 }else{
  const placed=list(b.decor),coords=new Set();
  for(const d of placed){
   const key=d.x+','+d.y;
   if(!reachable(d)||coords.has(key)||b.spawners.some(s=>s.x===d.x&&s.y===d.y)||[b.entrance,b.exit].some(p=>p&&p.x===d.x&&p.y===d.y))fail('Некорректное размещение декора: '+row.name);
   coords.add(key);
  }
  const bosses=b.spawners.filter(s=>s.isBoss);
  if(!bosses.length||!same(b.bossOrder,bosses.map(s=>s.id))||bosses.some(s=>s.maxMobs!==1||!s.dropTable.length))fail('Боссы должны иметь порядок и добычу: '+row.name);
 }
 return true;
}
export function buildSpatialDraft(mmos,input){
 const opt=spatialOptions(mmos,input),sim=mmos.state.sim;
 requireResearch(sim,opt.kind,opt);
 if(opt.kind==='zone')return{opt,rows:planZones(mmos,opt)};
 const rand=rng(opt.seed),mobs=suitableMobs(sim,opt.level,opt.levelMax),loot=activeLoot(sim,opt.level,opt.levelMax);
 if(opt.kind!=='arena'&&(!mobs.length||!loot.length))fail('Нужны активные мобы и экипировка выбранного диапазона. Сначала создайте пакет уровней.');
 const claim=createNameAllocator(opt.seed,()=>[...instances(sim),...activeMaps(sim)].map(x=>x.name));
 const rows=[];
 for(let i=0;i<opt.count;i++){
  const t=choose(themes,rand),kind=opt.kind,raid=kind==='raid',label=kind==='arena'?'Арена':raid?'Цитадель':'Подземелье',name=claim(label+' '+t.suffix,kind,i);
  const style={kind,name,color:t.color,bgTheme:t.bg,wallTheme:t.wall,sizeClass:raid?1:0};
  const row=kind==='arena'?{...style,status:'closed',...arenaBlueprint(t,rand)}:{...style,description:raid?'Рейд с тремя последовательными боссами.':'Подземелье с финальным боссом.',minLevel:opt.level,entryFee:0,recommendedParty:raid?10:5,lockoutMode:'days',lockoutDays:raid?7:1,portalSkin:'arch',blueprint:dungeonBlueprint(opt,t,rand,mobs,loot,sim.unlocks)};
  validateBlueprint(row);rows.push(row);
 }
 return {opt,rows};
}
function rowBody(row){
 if(row&&typeof row.name==='string')return{data:row,field:null};
 for(const [field,data] of Object.entries(row||{}))if(data&&typeof data==='object'&&typeof data.name==='string')return{data,field};
 return null;
}
function exportPack(mmos,catalogs){
 const r=mmos.game.exportContentPack({catalogs},{name:'Spatial schema',selectedOnly:false,includeMenuSettings:false});
 if(!r?.json)fail('Штатный экспорт недоступен: '+JSON.stringify(r?.errors||[]));
 const p=JSON.parse(r.json);if(!p.entries)fail('Неизвестный формат Content Pack.');
 return {p,warnings:r.warnings||[]};
}
function sourceCatalogs(sim,rows){
 const mobIds=[...new Set(rows.flatMap(r=>r.blueprint.spawners.map(s=>s.mobDefId)))];
 const itemIds=[...new Set(rows.flatMap(r=>r.blueprint.spawners.flatMap(s=>s.dropTable.map(d=>d.itemId))))];
 if(mobIds.length)return [{catalog:'mobs',ids:mobIds},{catalog:'items',ids:itemIds}];
 for(const c of ['mobs','items','classes','symbols','abilities']){
  const d=definitions(sim,c)[0];if(d)return [{catalog:c,ids:[d.id]}];
 }
 return []; // Some game builds can export an empty envelope.
}
function portableKey(pack,catalog,id,sim){
 const def=definitions(sim,catalog).find(x=>x.id===id);
 const matches=list(pack.entries[catalog]).filter(r=>rowBody(r)?.data.name===def?.name);
 if(matches.length!==1)fail('Нельзя однозначно связать '+catalog+' #'+id+' через экспорт.');
 return matches[0].key;
}
function expectedBindings(mmos,pack,rows){
 const out=[];
 for(const r of rows)for(const s of r.blueprint.spawners){
  out.push({catalog:'mobs',id:s.mobDefId,key:portableKey(pack,'mobs',s.mobDefId,mmos.state.sim)});
  for(const d of s.dropTable)out.push({catalog:'items',id:d.itemId,key:portableKey(pack,'items',d.itemId,mmos.state.sim)});
 }
 return [...new Map(out.map(x=>[x.catalog+':'+x.key,x])).values()];
}
function sampleShape(mmos,kind){
 const catalog=kind==='arena'?'pvpMaps':'instances',existing=(kind==='arena'?activeMaps(mmos.state.sim):instances(mmos.state.sim)).find(x=>!x.unavailable&&!x.difficultyTier);
 if(!existing)return null;
 try{const p=exportPack(mmos,[{catalog,ids:[existing.id]}]).p;return rowBody(list(p.entries[catalog])[0]);}catch{return null;}
}
// Runtime SpawnerConfig.dropTable contains numeric itemId. Portable instance entries
// use drops, with a pack-local item reference. Read a real exported item drop when
// available (from an instance OR a mob definition), otherwise probe a small set
// of wire shapes through the read-only native planner. Never drop loot to pass.
function exportedDropShape(bodies){
 for(const body of bodies){
  for(const field of ['drops','dropTable']){
   for(const drop of list(body?.[field])){
    if(!drop||typeof drop!=='object')continue;
    const itemField=Object.keys(drop).find(k=>drop[k]?.catalog==='items'&&typeof drop[k]?.key==='string');
    if(!itemField)continue; // gold/mount/pet/pool rows are not item exemplars
    const tags=Object.fromEntries(['kind','type'].filter(k=>typeof drop[k]==='string').map(k=>[k,drop[k]]));
    return {field,itemField,tags};
   }
  }
 }
 return null;
}
function dropShapes(pack,sample){
 const example=exportedDropShape([...list(sample?.data?.blueprint?.spawners),...list(pack.entries.mobs).map(r=>rowBody(r)?.data)]);
 const common=['item','itemRef','itemId'].flatMap(itemField=>[
  {field:'drops',itemField,tags:{}},
  {field:'drops',itemField,tags:{kind:'item'}},
  {field:'drops',itemField,tags:{type:'item'}}
 ]);
 // The reported MMOS validator explicitly requires drops. A legacy spelling
 // is tried only when a live exported sample actually uses it.
 const shapes=[...(example?[{...example,field:'drops'},example]:[]),...common];
 return [...new Map(shapes.map(x=>[fingerprint(x),x])).values()];
}
function portableRow(mmos,pack,row,key,field,mobField,dropShape){
 const data=clone(row);
 for(const s of data.blueprint.spawners){
  const id=s.mobDefId;delete s.mobDefId;s[mobField]=ref('mobs',portableKey(pack,'mobs',id,mmos.state.sim));
  const drops=s.dropTable.map(({itemId,...d})=>({...d,...dropShape.tags,[dropShape.itemField]:ref('items',portableKey(pack,'items',itemId,mmos.state.sim))}));
  delete s.dropTable;
  s[dropShape.field]=drops; // Required array, including for a camp without gear.
 }
 return field?{key,dependencyOnly:false,[field]:data}:{...data,key,dependencyOnly:false};
}
function itemDropsMatch(expected,actual){
 // Omitted quantity bounds are exactly one in the documented runtime schema.
 // Do not accept native normalization that removes or changes loot mechanics.
 const normalized=ds=>list(ds).map(d=>[d.itemId,d.chance,d.qtyMin??1,d.qtyMax??1]);
 return Array.isArray(actual)&&actual.every(d=>d&&Number.isInteger(d.itemId)&&d.questId==null&&d.mountId==null&&d.petId==null&&d.weight==null&&d.picks==null)&&same(normalized(expected),normalized(actual));
}
function decorMatch(expected,actual){
 const normalize=ds=>list(ds).map(d=>({x:d.x,y:d.y,kind:d.kind,rot:d.rot??0,scale:d.scale??1,tint:d.tint??null})).sort((a,b)=>a.y-b.y||a.x-b.x||String(a.kind).localeCompare(String(b.kind)));
 return same(normalize(expected),normalize(actual));
}
function spatialImportMismatch(result,rows,keys,bindings){
 if(!result?.plan||!result.preview||result.errors?.length)return 'Нет подтверждённого плана.';
 const p=result.plan,arena=rows[0].kind==='arena';
 if(list(p.warnings).length)return 'Предупреждения: '+JSON.stringify(p.warnings).slice(0,800);
 const locked=list(result.preview.catalogs).filter(c=>c.locked);if(locked.length)return 'Заблокированы каталоги: '+JSON.stringify(locked.map(c=>c.catalog)).slice(0,300);
 if(list(p.collections).length||list(p.deferredInstanceQuestBindings).length||list(p.builtinWeaponTypeEdits).length||p.menuSettings&&Object.keys(p.menuSettings).length)return 'План содержит посторонние изменения.';
 for(const [catalog,defs] of Object.entries(p.defs||{}))if((!arena||catalog!=='pvpMaps')&&list(defs).length)return 'План создаёт лишние записи: '+catalog+'.';
 if(arena&&list(p.instanceTemplates).length||!arena&&list(p.defs?.pvpMaps).length)return 'План содержит другой тип карты.';
 for(const dep of bindings)if(!list(p.linked?.[dep.catalog]).some(d=>d.id===dep.id&&d.key===dep.key))return 'Не подтверждена связь: '+dep.catalog+' #'+dep.id+' ('+dep.key+').';
 const planned=arena?list(p.defs?.pvpMaps):list(p.instanceTemplates);
 if(planned.length!==rows.length)return 'Количество шаблонов: '+planned.length+' вместо '+rows.length+'.';
 const describe=(key,a,b)=>key+' ('+JSON.stringify(b)?.slice(0,150)+' вместо '+JSON.stringify(a)?.slice(0,150)+')';
 for(let i=0;i<rows.length;i++){
  const a=rows[i],item=planned.find(x=>x.key===keys[i]),b=arena?item?.def:item?.template;
  if(!b)return 'Нет шаблона '+keys[i]+'.';
  for(const key of ['name','kind','sizeClass'])if(!same(a[key],b[key]))return a.name+': '+describe(key,a[key],b[key]);
  for(const key of ['width','height','ground','entrance','exit','bossOrder'])if(a.blueprint[key]!==undefined&&!same(a.blueprint[key],b.blueprint?.[key]))return a.name+': '+(key==='ground'?'изменилась сетка рельефа':describe('blueprint.'+key,a.blueprint[key],b.blueprint?.[key]));
  if(arena){
   if(b.status!=='closed'||!same(a.spawns,b.spawns)||b.nextMarkerId!==a.nextMarkerId||list(b.objectives).length||list(b.blueprint.spawners).length)return a.name+': изменены статус, точки команд или объекты.';
  }else{
   for(const key of ['minLevel','recommendedParty','entryFee','lockoutDays'])if(a[key]!==b[key])return a.name+': '+describe(key,a[key],b[key]);
   if(!decorMatch(a.blueprint.decor,b.blueprint?.decor))return a.name+': изменён декор ('+list(b.blueprint?.decor).length+' вместо '+list(a.blueprint.decor).length+').';
   const sp=list(b.blueprint?.spawners);
   if(sp.length!==a.blueprint.spawners.length)return a.name+': изменено количество лагерей.';
   for(const s of a.blueprint.spawners){
    const t=sp.find(x=>x.id===s.id),prefix=a.name+' · лагерь #'+s.id+': ';
    if(!t)return prefix+'спавнер отсутствует.';
    for(const k of ['mobDefId','x','y','maxMobs','minLevel','maxLevel','spawnRadius','aggroRadius'])if(s[k]!==t[k])return prefix+describe(k,s[k],t[k]);
    if(s.isBoss!==!!t.isBoss||!!t.respawnEnabled||!!s.champion!==!!t.champion||!!s.enrage!==!!t.enrage)return prefix+'изменены флаги босса, элиты, ярости или возрождения.';
    const tierHp=x=>x.isBoss?(x.champion?8:4):x.champion?2:1;
    const tierDamage=x=>x.champion?1.3:1;
    for(const [k,fallback] of [['healthMult',tierHp],['autoDamageMult',tierDamage],['attackSpeedMult',()=>1]]){
     const x=s[k]??fallback(s),y=t[k]??fallback(t);
     if(Math.abs(x-y)>1e-6)return prefix+describe(k,x,y);
    }
    if(t.healthTotal!=null||list(t.variants).length)return prefix+'изменён тип масштабирования или состав лагеря.';
    if(!itemDropsMatch(s.dropTable,t.dropTable))return prefix+describe('dropTable',s.dropTable,t.dropTable);
   }
  }
 }
 return null;
}
function planPack(mmos,draft){
 for(const k of ['exportContentPack','planContentPackImport','commitContentPackImport'])if(typeof mmos.game[k]!=='function')fail('В этой версии MMOS отсутствует '+k+'.');
 const {rows,opt}=draft,arena=opt.kind==='arena',catalog=arena?'pvpMaps':'instances';
 const source=exportPack(mmos,sourceCatalogs(mmos.state.sim,rows));
 if(!arena&&source.warnings.length)fail('Исходные связи имеют предупреждения: '+JSON.stringify(source.warnings).slice(0,1000));
 const p=source.p,bindings=expectedBindings(mmos,p,rows),sample=sampleShape(mmos,opt.kind);
 const sp=sample?.data?.blueprint?.spawners?.[0];
 const fieldOptions=[...new Set([...(sample?[sample.field]:[]),rowBody(list(p.entries[arena?'pvpMaps':'mobs'])[0])?.field??null,null,arena?'def':'template','data',arena?'map':'instance'])];
 const mf=sp?['mob','mobDef','mobRef','mobDefId'].find(k=>sp[k]?.catalog==='mobs'):null;
 const mobFields=arena?['mob']:[...new Set([...(mf?[mf]:[]),'mob','mobDef','mobRef','mobDefId'])],shapes=arena?[{field:'drops',itemField:'item',tags:{}}]:dropShapes(p,sample);
 const keys=rows.map((r,i)=>'cg-spatial-'+hashName(opt.seed+'|'+r.name).toString(36)+'-'+i);
 let errors=[],mismatch=null;
 for(const field of fieldOptions)for(const mobField of mobFields)for(const dropShape of shapes){
  const pack=clone(p);pack.name='Генератор: '+rows[0].name;pack.description='Generated spatial content';
  delete pack.worldMap;delete pack.menuSettings;if('collections' in pack)pack.collections=[];if('dependencies' in pack)pack.dependencies=[];
  if('packId' in pack)pack.packId='mdosuzhev.cg.spatial.'+hashName(keys.join('|')).toString(36);if('revision' in pack)pack.revision=1;
  pack.entries=arena?{}:clone(p.entries);delete pack.entries.instances;delete pack.entries.pvpMaps;
  pack.entries[catalog]=rows.map((r,i)=>portableRow(mmos,p,r,keys[i],field,mobField,dropShape));
  const raw=JSON.stringify(pack);let result;
  try{result=mmos.game.planContentPackImport(raw,{matchMode:'smart'});}catch(e){errors.push(String(e.message||e));continue;}
  const issue=spatialImportMismatch(result,rows,keys,bindings);
  if(!issue)return {raw,plan:result.plan,keys,rows,bindings};
  if(result?.plan&&!result.errors?.length&&!mismatch)mismatch=issue;
  if(result?.errors?.length)errors.push(JSON.stringify(result.errors).slice(0,1200));
 }
 fail('Игра не подтвердила формат пространственного пакета. '+(mismatch?'Формат принят, но игра изменила параметры или не подтвердила связи: '+mismatch:errors.find(e=>e.includes('.drops['))||errors.find(e=>e.includes('.drops'))||errors[0]||'Связи, размеры или параметры изменились в плане.')+(mismatch?' Изменения не внесены.':' Создайте один пробный '+(arena?'макет арены':'портал с мобом/добычей')+' в редакторе и повторите проверку.'));
}
// Keep the exact native JSON that was checked. Exports can contain volatile
// metadata, and the native plan itself is a short-lived reservation token.
export function editorTarget(mmos){
 const ui=getUi(mmos),id=ui.editingInstanceId;
 if(id==null)return null;
 const row=instances(mmos.state.sim).find(x=>x.id===id);
 if(!row||!['dungeon','raid'].includes(row.kind))return null;
 const snap=list(ui.instances).find(x=>x.id===id);
 const sizeClass=row.sizeClass??snap?.sizeClass??(row.kind==='raid'?1:0);
 const status=snap?.status??row.status??'open';
 // Only mutable authoring data, not changing live ratings or simulation clocks.
 const signature=fingerprint([row.id,row.kind,row.name,row.description,row.color,row.x,row.y,
  row.minLevel,row.entryFee,row.recommendedParty,row.lockoutDays,row.lockoutMode,sizeClass,
  row.bgTheme,row.wallTheme,row.portalSkin,row.gearRequirement,row.modifierOptIn,row.blueprint]);
 return {id,kind:row.kind,name:row.name,level:row.minLevel||1,sizeClass,status,
  busy:(snap?.activeRuns||0)>0||(snap?.playersInside||0)>0||(snap?.queued||0)>0,
  variant:!!row.difficultyTier,signature};
}
function requireTarget(mmos,target,draft){
 if(!target)return null;
 const live=editorTarget(mmos);
 if(!live||live.id!==target.id||live.signature!==target.signature)fail('Редактируемое подземелье изменилось. Сгенерируйте план заново.');
 if(live.status!=='closed'||live.busy||live.variant)fail('Закройте подземелье/рейд перед заменой; в нём не должно быть очереди, активных забегов или игроков. Варианты сложности не заменяются.');
 if(draft.rows.length!==1||draft.opt.kind!==live.kind||draft.rows[0].sizeClass!==live.sizeClass)fail('Для открытого инстанса нужен один шаблон того же типа и размера.');
 if(typeof mmos.game.applyContentTemplate!=='function')fail('Эта версия MMOS не предоставляет применение шаблона к открытому инстансу.');
 return live;
}
export function prepareSpatial(mmos,draft,target=null){
 const fresh=buildSpatialDraft(mmos,draft.opt);
 if(!same(fresh,draft))fail('Мир или параметры изменились. Сгенерируйте план заново.');
 requireTarget(mmos,target,draft);
 if(draft.opt.kind==='zone'){
  for(const k of ['createZone','updateZone','deleteZone'])if(typeof mmos.game[k]!=='function')fail('Отсутствует API '+k);
  return {draft,signature:fingerprint(draft)};
 }
 const p=planPack(mmos,draft);return {draft,...p,target,signature:fingerprint([draft,p.raw,target])};
}
function zoneUiId(mmos,z){
 const match=list(getUi(mmos).zones).find(s=>same(s.points,z.points));
 return match?.id??String(z.id);
}
function commitZones(mmos,rows){
 const added=[];
 try{
  for(const r of rows){
   const before=new Set(zones(mmos.state.sim).map(z=>z.id));let result,error;
   try{result=mmos.game.createZone(r.points);}catch(e){error=e;}
   const newZones=zones(mmos.state.sim).filter(z=>!before.has(z.id));
   for(const z of newZones)added.push({id:z.id,ui:zoneUiId(mmos,z)});
   if(error)throw error;
   if(!result||newZones.length!==1||!same(newZones[0].points,r.points))fail('Игра не подтвердила границы зоны.');
   const {id,ui}=added.at(-1);
   mmos.game.updateZone(ui,{name:r.name,minLevel:r.minLevel,maxLevel:r.maxLevel,faction:null,pvpEnabled:r.pvpEnabled,displayColor:r.displayColor});
   const z=zones(mmos.state.sim).find(z=>z.id===id);
   if(!z||z.name!==r.name||z.minLevel!==r.minLevel||z.maxLevel!==r.maxLevel||!!z.pvpEnabled!==r.pvpEnabled||!same(z.points,r.points))fail('Игра изменила параметры зоны '+r.name);
  }
  return {kind:'zone',count:added.length,notes:'Зоны созданы. Лагеря, узлы сбора и поселения — только план размещения; выберите точки и установите их штатными инструментами.'};
 }catch(e){
  const remains=[];for(const z of added.reverse())try{mmos.game.deleteZone(z.ui);if(zones(mmos.state.sim).some(x=>x.id===z.id))remains.push(z.id);}catch{remains.push(z.id);}
  fail(String(e.message||e)+(remains.length?'\nНе подтверждено удаление зон: '+remains.join(', '):'\nНовые зоны удалены.'));
 }
}
export function commitSpatial(mmos,prepared){
 const {draft,raw,target=null}=prepared;
 const rebuilt=buildSpatialDraft(mmos,draft.opt);
 if(!same(rebuilt,draft))fail('Мир или параметры изменились. Сгенерируйте план заново.');
 if(draft.opt.kind==='zone'){
  if(prepared.signature!==fingerprint(draft))fail('План устарел. Повторите проверку.');
  return commitZones(mmos,draft.rows);
 }
 if(prepared.signature!==fingerprint([draft,raw,target]))fail('План устарел. Повторите проверку.');
 requireTarget(mmos,target,draft);
 // Revalidate the checked bytes, not a freshly exported pack.
 const {rows}=draft;
 const current=mmos.game.planContentPackImport(raw,{matchMode:'smart'});
 const mismatch=spatialImportMismatch(current,rows,prepared.keys,prepared.bindings);
 if(mismatch)fail('Проверенный план больше не подходит: '+mismatch+' Повторите проверку.');
 const prior=new Set(list(getUi(mmos).pendingContentTemplates).map(x=>x.key));
 const result=mmos.game.commitContentPackImport(current.plan,{applyMenuSettings:false});
 if(!result||result.errors?.length)fail('Импорт отклонён: '+JSON.stringify(result?.errors||[]));
 if(draft.opt.kind==='arena'){
  const ids=list(result.catalogs?.pvpMaps?.created);
  if(ids.length!==rows.length||ids.some(id=>!activeMaps(mmos.state.sim).some(m=>m.id===id&&m.status==='closed')))fail('Игра не подтвердила создание закрытых арен. Проверьте редактор PvP.');
  return {kind:'arena',count:ids.length,notes:'Арены созданы закрытыми. Проверьте карту и вручную добавьте её в плейлист PvP.'};
 }
 const templates=list(result.instanceTemplates);
 if(templates.length!==rows.length||!templates.every(t=>prepared.keys.includes(t.key)))fail('Игра не подтвердила шаблоны инстансов.');
 const tray=list(getUi(mmos).pendingContentTemplates),newTray=tray.filter(x=>!prior.has(x.key));
 const candidates=t=>newTray.filter(x=>x.bindKey===t.key||x.key===t.key);
 const ready=templates.every(t=>candidates(t).length===1);
 if(target&&ready){
  requireTarget(mmos,target,draft);
  const entry=candidates(templates[0])[0];
  if(!same(entry.template,templates[0].template))fail('Импортированный шаблон в очереди отличается от проверенного. Подземелье не заменено.');
  if(!mmos.game.applyContentTemplate(target.id,entry.key))return {kind:draft.opt.kind,count:1,raw,notes:'Шаблон импортирован, но редактор не подтвердил его применение. Подземелье не подтверждено; проверьте очередь шаблонов.'};
  const applied=instances(mmos.state.sim).find(x=>x.id===target.id);
  const liveCheck=applied&&spatialImportMismatch({plan:{defs:{},linked:current.plan.linked,instanceTemplates:[{key:prepared.keys[0],template:applied}]},preview:{catalogs:[]}},rows,prepared.keys,prepared.bindings);
  if(!applied||liveCheck)
   return {kind:draft.opt.kind,count:1,raw,notes:'Игра приняла применение, но точное состояние карты не подтверждено. Проверьте открытый инстанс (при необходимости восстановите копию сохранения).'};
  return {kind:draft.opt.kind,count:1,raw,applied:true,notes:'Шаблон применён к открытому инстансу. Проверьте геометрию, лагеря, босса и добычу в редакторе перед открытием для игроков.'};
 }
 return {kind:draft.opt.kind,count:templates.length,raw,notes:ready?'Шаблоны добавлены в очередь размещения. Поставьте порталы штатным редактором.':'Штатный импорт вернул шаблоны, но не подтвердил очередь размещения. Скопируйте проверенный JSON ниже в файл .json и импортируйте его штатным окном Content Packs. '+(target?'Затем примените шаблон к выбранному закрытому инстансу штатным редактором. Автоматическая замена не выполнялась.':'Затем поставьте порталы. В мире новые порталы ещё не появились.')};
}
