import {hashName,nameTheme} from './names.js';

// These are the CreatureBody values declared by the supplied MMOS Mod API.
// A style selects plausible creatures, while name and body are rolled as one concept.
const creatures={
 melee:[['Волк','wolf'],['Медведь','bear'],['Кабан','boar'],['Пантера','cat'],['Краб','crab'],['Черепаха','turtle'],['Скорпион','scorpion'],['Ёж','hedgehog'],['Голем','earth'],['Демон','fiend']],
 ranged:[['Ястреб','hawk'],['Паук','spider'],['Лиса','fox'],['Сова','owl'],['Змея','snake'],['Скорпион','scorpion'],['Летучая мышь','bat'],['Лягушка','frog'],['Дракончик','whelp']],
 magic:[['Бес','imp'],['Демон','fiend'],['Огневик','fire'],['Водяной','water'],['Голем','earth'],['Ветродух','air'],['Дракончик','whelp'],['Грибовик','shroom'],['Сова','owl']]
};
const elemental={fire:['Пламени','Жара','Огня','Искры'],water:['Прилива','Волны','Реки','Моря'],earth:['Камня','Гранита','Земли','Гор'],air:['Ветра','Бури','Вихря','Неба']};
export const mobBodyLabels=Object.fromEntries(Object.values(creatures).flat().map(([name,body])=>[body,name]));
export function mobConcept(style,seed,key){
 const list=creatures[style]||creatures.melee,h=hashName(String(seed)+'|mob|'+key);
 const [noun,body]=list[h%list.length],pool=elemental[body];
 const theme=pool?pool[Math.floor(h/list.length)%pool.length]:nameTheme(seed,'mob-theme|'+key);
 return {name:noun+' '+theme,body};
}
// Explicit colour adjectives take precedence over a region's thematic noun.
const palettes={
 frost:[0x8acde7,0xaed8eb,0x71b9dd,0xd4e8f4],
 fire:[0xdf582c,0xcf3b25,0xff963a,0xe06b34],
 forest:[0x49874a,0x63994b,0x78944e,0x35694a],
 storm:[0x5979c3,0x7d7acb,0x5ca7c5,0xa18bd1],
 water:[0x308bb2,0x46a9bd,0x427ec3,0x64bec8],
 night:[0x58446d,0x62558b,0x3e4565,0x8671a8],
 stone:[0x797b7f,0x9b9387,0x67696e,0xa8a393],
 silver:[0xc3cbd2,0xa8b5c3,0xdce1e5,0x9fadb8],
 copper:[0xb76e47,0xd18c58,0xbb8257,0x9d633e],
 gold:[0xd6ac40,0xe6c35a,0xc89036,0xd9a862],
 red:[0xb43d47,0xd05456,0xa9394a,0xcf6263],
 light:[0xe2d7b1,0xf1dfae,0xcfc5a6,0xe9e1d0],
 arcane:[0x9167c8,0x795cb4,0xa78ad8,0x7951aa],
 earth:[0x8c704e,0xad875c,0x907450,0x7b6552],
 neutral:[0x7c9b9b,0xa59884,0x8996a9,0x9a8b9b]
};
const rules=[
 ['frost',/ледян|зимн|снеж|снег|мороз|стуж|ине[йя]|северн|севера/iu],
 ['red',/алого|алый|багров|красн|кровав/iu],
 ['gold',/золот|янтар/iu],['silver',/серебр/iu],['copper',/медн|меди/iu],
 ['stone',/серого|серый|пепель|пепла|каменн|камня|гранит/iu],
 ['night',/тёмн|темн|ночн|лунн|луны|сумер|тени|мрака|чёрн|черн/iu],
 ['light',/светл|бел[аыо]|света|рассвет|зар[ия]/iu],
 ['arcane',/рунн|^рун$|магич|аркан/iu],
 ['forest',/лесн|зелён|зелен|леса|рощи|листа|кедра/iu],
 ['fire',/огн|огня|пламен|жара|искр/iu],
 ['water',/водн|моря|волны|прилив|реки|озёр|озер/iu],
 ['storm',/гроз|бури|ветра|вихр|неба/iu],
 ['red',/лечеб|здоров/iu],['water',/энерги|ман[аы]/iu]
];
export function paletteForName(name,body){
 if(elemental[body])return ({fire:'fire',water:'water',earth:'earth',air:'storm'})[body];
 const text=String(name||'').toLowerCase(),words=text.split(/\s+/u);
 // A visible adjective near the start of the label wins over a later noun,
 // e.g. "Шлем Алого леса" is red, not green.
 for(const word of words)for(const [group,re] of rules)if(re.test(word))return group;
 return 'neutral';
}
export function thematicColor(name,body){
 const group=paletteForName(name,body),colors=palettes[group];
 // All pieces sharing the same named theme use exactly the same accent.
 const theme=String(name||'').trim().split(/\s+/u).slice(1).join(' ').toLowerCase()||String(name||'').toLowerCase();
 return colors[hashName(group+'|'+theme)%colors.length];
}
// Relative to the engine's own default MobDef.size, not a guessed absolute unit.
// A small deterministic spread keeps the same species recognisable.
const bodySizes={bat:.55,hedgehog:.55,frog:.60,rabbit:.60,shroom:.65,spider:.70,imp:.72,owl:.75,hawk:.78,fox:.82,snake:.82,scorpion:.84,crab:.85,whelp:.86,cat:.95,wolf:1,boar:1.10,turtle:1.10,air:1.05,water:1.12,fire:1.12,fiend:1.30,bear:1.48,earth:1.55};
export function mobSizeScale(name,body){
 const n=String(name||'').toLowerCase();
 const modifier=/гигант|исполин|огромн|великан/u.test(n)?1.15:/маленьк|карликов|дет[её]ныш/u.test(n)?.85:1;
 const variation=.95+(hashName(n+'|'+body+'|size')%11)/100;
 return Math.round(Math.max(.45,Math.min(1.80,(bodySizes[body]||1)*modifier*variation))*100)/100;
}
export function mobLook(p){
 return {...p,color:thematicColor(p.name,p.body)};
}
export const itemFxLabels={ember:'Угли',frost:'Иней',arcane:'Тайная магия',venom:'Яд',radiant:'Сияние',storm:'Гроза'};
const fxRules=[
 ['frost',/ледян|зимн|снеж|снег|мороз|стуж|ине[йя]|север/u],
 ['ember',/огн|огня|пламен|жар|искр|пеп|угл/u],
 ['venom',/яд|токс|отрав|змеин|болот/u],
 ['storm',/гроз|бур[ия]|вихр|ветр|молни|гром/u],
 ['radiant',/свет|рассвет|зар[ия]|солн|свят|золот/u],
 ['arcane',/рун|магич|аркан|лун|тен[ьи]|сумер|мрак/u]
];
const paletteFx={frost:'frost',fire:'ember',forest:'venom',storm:'storm',water:'frost',night:'arcane',stone:'arcane',silver:'radiant',copper:'ember',gold:'radiant',red:'ember',light:'radiant',arcane:'arcane',earth:'arcane',neutral:'arcane'};
const fxPalette={ember:'fire',frost:'frost',arcane:'arcane',venom:'forest',radiant:'light',storm:'storm'};
export function weaponFx(p){
 if(p.kind!=='gear'||!['weapon','offhand'].includes(p.slot)||![3,4].includes(Number(p.quality)))return null;
 const n=String(p.name||'').toLowerCase(),words=n.split(/\s+/u);
 let kind=null;
 // Explicit elemental words win over mundane material/colour words.
 for(const word of words){const found=fxRules.find(([,re])=>re.test(word));if(found){kind=found[0];break;}}
 kind=kind||paletteFx[paletteForName(p.name)]||'arcane';
 return {kind,color:palettes[fxPalette[kind]][hashName(kind+'|'+n)%4],intensity:Number(p.quality)>=4?1:.7};
}
export function materialFamily(name){
 const n=String(name||'').toLowerCase();
 if(/самоцвет|кристалл|gem|crystal|\boregem\b/u.test(n))return 'gem';
 if(/руд[аыеу]|металл|слиток|ore|ingot|metal/u.test(n))return 'ore';
 if(/ткань|л[её]н|шёлк|шерсть|cloth|silk|linen|wool/u.test(n))return 'cloth';
 if(/кож[аиеу]|шкур|leather|hide|pelt/u.test(n))return 'leather';
 if(/трав[аыеу]|цветок|растени|herb|flower|plant/u.test(n))return 'herb';
 if(/дерев|древес|wood|timber|log/u.test(n))return 'wood';
 if(/рыб|fish/u.test(n))return 'fish';
 return null;
}
const materialLabels={ore:'Руда',cloth:'Ткань',leather:'Кожа',gem:'Самоцвет',herb:'Трава',wood:'Древесина',fish:'Рыба'};
export function materialName(activeItems,theme,index){
 // In an empty world the default prop is not documented. Do not promise
 // "cloth"/"leather" if there is no corresponding verified available model.
 const families=[...new Set(activeItems.filter(p=>['material','gatherable'].includes(p.kind)&&typeof p.model==='string'&&p.model).map(p=>materialFamily(p.name)).filter(Boolean))].sort();
 return (families.length?materialLabels[families[index%families.length]]:'Материал')+' '+theme;
}
const validModel=m=>typeof m==='string'&&m.length>0;
const isPotion=p=>p.kind==='consumable'&&!p.teaches&&!/книг|свиток|book|scroll/u.test(String(p.name).toLowerCase());
function compatible(p,q){
 if(!validModel(q.model)||q.shopToken||q.difficultyTier)return false;
 if(p.kind==='gear'){
  if(q.kind!=='gear'||q.slot!==p.slot)return false;
  return p.slot==='head'||p.slot==='armor'?q.armorType===p.armorType:q.armamentType===p.armamentType&&!!q.twoHanded===!!p.twoHanded;
 }
 if(p.kind==='consumable')return isPotion(p)&&isPotion(q);
 if(p.kind==='material'||p.kind==='gatherable'){
  const family=materialFamily(p.name);
  return ['material','gatherable'].includes(q.kind)&&(!family||materialFamily(q.name)===family);
 }
 return p.kind===q.kind;
}
function gearColumnMatches(p,c){
 return c?.slot===p.slot&&((p.slot==='head'||p.slot==='armor')?c.armorType===p.armorType:c.armament===p.armamentType);
}
function nativeGearModels(game,p){
 const out=[],seed=hashName([p.slot,p.armorType,p.armamentType,p.quality,p.twoHanded].join('|'));
 // Both documented planner methods are read-only. Request a narrow brief,
 // use only matching columns/pieces, never use their generated stats or names.
 if(typeof game.previewGearPlan==='function')for(let i=0;i<3;i++){
  try{
   const plan=game.previewGearPlan({mode:'shared',...(p.armorType?{armorTypes:[p.armorType]}:{}),slots:[p.slot],...(p.armamentType?{armaments:[p.armamentType]}:{}),levels:[p.minLevel||1],quality:p.quality||0,skipCovered:false,seed:(seed+i*7919)>>>0});
   for(const cell of plan?.cells||[])if(cell.state==='new'&&gearColumnMatches(p,plan.columns?.[cell.column])&&validModel(cell.model))out.push({model:cell.model,modelColor:cell.modelColor});
  }catch{/* Old API/locked planner: use verified existing models or the typed default. */}
 }
 if(!out.length&&typeof game.previewClassGear==='function'&&p.classIds?.length)for(let i=0;i<2;i++){
  try{
   const plan=game.previewClassGear({classId:p.classIds[0],...(p.subclassIds?.length?{subclassId:p.subclassIds[0]}:{}),levelLo:p.minLevel||1,levelHi:p.minLevel||1,quality:p.quality||0,asSet:false,extraWeapons:true,slots:[p.slot],seed:(seed+i*7919)>>>0});
   for(const piece of plan?.pieces||[])if(compatible(p,{...piece,kind:'gear'}))out.push(piece);
  }catch{/* Safe fallback. */}
 }
 return out;
}
function gatherModel(mmos,name){
 // The node catalogue is exposed independently of content packs.
 let models=[];
 try{models=mmos.state.store?.getState?.()?.nodeModels||[];}catch{}
 const family=materialFamily(name);
 const eligible=models.filter(m=>validModel(m.id)&&family&&materialFamily(m.id+' '+m.name)===family);
 // Never pick a fish/water node for ore or cloth. Unplaced nodes are safe.
 const candidates=eligible.filter(m=>family==='fish'?m.surface==='water':m.surface==='land').sort((a,b)=>a.id.localeCompare(b.id));
 return candidates.length?candidates[hashName(name)%candidates.length].id:null;
}
export function prepareAppearance(mmos,rows,activeItems){
 const cache=new Map(),notes=[],stats={planned:0,defaults:0,mobs:0,fx:0};
 const lookFor=(p,resource=false)=>{
  const desired=thematicColor(p.name),key=JSON.stringify([p.kind,p.slot,p.armorType,p.armamentType,!!p.twoHanded,p.quality,Math.floor((p.minLevel||1)/10),p.kind==='material'?materialFamily(p.name):null]);
  let candidates=cache.get(key);
  if(!candidates){
   const native=p.kind==='gear'?nativeGearModels(mmos.game,p):[];
   const existing=activeItems.filter(q=>compatible(p,q));
   const unique=new Map();
   for(const model of [...native,...existing])if(validModel(model.model)){
    const old=unique.get(model.model);
    // A native preview or known coloured item is evidence the model supports tint.
    unique.set(model.model,{model:model.model,tintKnown:!!old?.tintKnown||Number.isInteger(model.modelColor)});
   }
   candidates=[...unique.values()].sort((a,b)=>a.model.localeCompare(b.model));cache.set(key,candidates);
  }
  // Resource models belong to their native gatherable: don't replace the
  // automatically generated item prop with an unrelated prop.
  const tintable=candidates.filter(m=>m.tintKnown),pool=tintable.length?tintable:candidates;
  const choice=!resource&&pool.length?pool[hashName(p.name+'|'+key)%pool.length]:null;
  const fx=weaponFx(p);if(fx)stats.fx++;
  stats.planned++;if(!choice)stats.defaults++;
  return {...(choice?{model:choice.model}:{}),color:desired,palette:paletteForName(p.name),...(p.kind==='gear'?{fx}:{})};
 };
 const configured=rows.map(r=>{
  if(r.catalog==='mobs'){stats.mobs++;return {...r,extra:{...r.extra,sizeScale:mobSizeScale(r.name,r.patch.body)}};}
  const extra={...r.extra};
  if(r.catalog==='items')extra.itemLook=lookFor(r.patch);
  if(extra.pieces)extra.pieceLooks=extra.pieces.map(p=>lookFor(p));
  if(extra.gather){
   const modelId=gatherModel(mmos,extra.gather.name),color=thematicColor(extra.resourceName);
   extra.gatherLook={...(modelId?{modelId}:{}),color};
   extra.resourceLook=lookFor({kind:'gatherable',name:extra.resourceName},true);
  }
  return {...r,extra};
 });
 if(stats.mobs)notes.push('Мобы: '+stats.mobs+' — тело, цвет и относительный размер выбраны по названию и виду.');
 if(stats.planned)notes.push('Предметы: '+stats.planned+' — тематические цвета; '+(stats.planned-stats.defaults)+' с подобранными моделями, '+stats.defaults+' со штатной моделью, если подходящий вариант не подтверждён.');
 if(stats.fx)notes.push('Косметические эффекты: '+stats.fx+' эпических/легендарных предметов для рук (не влияют на урон).');
 return {rows:configured,notes};
}
