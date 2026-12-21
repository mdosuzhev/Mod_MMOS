import {mobConcept,mobLook,materialName} from './appearance.js';
import {normalizeRowNames,createNameAllocator,cleanName} from './names.js';
// Independent, deterministic, non-spatial content drafts. No API writes in this file.
export const dataTabs=[
 ['mobs','Мобы'],['mounts','Транспорт'],['pets','Питомцы'],['quests','Задания'],
 ['reputations','Репутации'],['achievements','Достижения'],['titles','Титулы'],
 ['items','Предметы'],['gearSets','Комплекты'],['professions','Профессии'],['symbols','Символы']
];
const list=x=>Array.isArray(x)?x:[];
const registryKeys={items:'items',mobs:'mobDefs',mounts:'mounts',pets:'petDefs',quests:'quests',reputations:'reputations',achievements:'achievements',titles:'titles',professions:'professions',gearSets:'gearSets',symbols:'symbols',races:'races',classes:'classes',abilities:'abilities'};
export function rawDefinitions(sim,catalog){return catalog==='subclasses'?list(sim.classes?.subclasses):list(sim[registryKeys[catalog]]?.defs??sim[registryKeys[catalog]]);}
export function worldNameAllocator(sim,opt={}){
 return createNameAllocator(opt.seed,catalog=>{
  if(!opt.skipExisting)return [];
  if(catalog==='recipes'||catalog==='gatherables')return rawDefinitions(sim,'professions').flatMap(p=>list(p[catalog]).map(d=>d.name));
  return rawDefinitions(sim,catalog).map(d=>d.name??d.text);
 });
}
export function definitions(sim,catalog){
 const retired=new Set(list(sim.contentPacks?.installations).filter(p=>p.enabled===false).flatMap(p=>Object.values(p.entries?.[catalog]||{})));
 return rawDefinitions(sim,catalog).filter(d=>!d.unavailable&&!retired.has(d.id)&&(catalog!=='subclasses'||definitions(sim,'classes').some(c=>c.id===d.classId)));
}
// Symbols Workshop stores geometry in a 24 × 24 box, not SVG's 100-unit design space.
export function symbolPrims24(prims){
 const scale=v=>Math.max(0,Math.min(24,Math.round(v*24/100)));
 return prims.map(p=>({...p,...(p.pts?{pts:p.pts.map(scale)}:{x:scale(p.x),y:scale(p.y),r:Math.max(1,scale(p.r))}),...(p.w==null?{}:{w:Math.max(1,scale(p.w))})}));
}
export function activeWeapons(sim){
 const retired=new Set(list(sim.contentPacks?.installations).filter(p=>p.enabled===false).flatMap(p=>Object.values(p.entries?.weaponTypes||{})).flatMap(id=>[String(id),'wt-'+id]));
 return list(sim.classes?.weaponTypes).filter(w=>!w.unavailable&&!retired.has(w.key));
}
const nameOf=d=>d.name??d.text??('#'+d.id);
const bound=(n,min,max,base)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.trunc(Number(n)))):base;
const pick=(arr,id)=>arr.find(d=>String(d.id)===String(id));
const needs=(v,msg)=>{if(!v)throw Error(msg);return v;};
const selected=(sim,catalog,id,required=false)=>{
 if(id==null||id==='none'||id==='all'||id===''){if(required)throw Error('Выберите '+catalog+'.');return null;}
 return needs(pick(definitions(sim,catalog),id),'Выбранная запись исчезла: '+catalog+' #'+id);
};
export function giverList(sim){return [...list(sim.settlements).filter(s=>list(s.features).includes('questGiver')).map(s=>({id:s.id,kind:s.kind,name:s.name})),...list(sim.npcs).map(n=>({id:n.id,kind:'npc',name:n.name}))];}
function visitList(sim){return [...list(sim.settlements).map(s=>({id:s.id,kind:s.kind,name:s.name})),...list(sim.npcs).map(n=>({id:n.id,kind:'npc',name:n.name}))];}
function locationByToken(rows,token){return rows.find(r=>r.kind+':'+r.id===token);}
const campList=sim=>list(sim.mobSpawners).map((s,i)=>s&&s.mobDefId!=null&&s.maxMobs!==0&&pick(definitions(sim,'mobs'),s.mobDefId)?{id:i,placementId:s.id,mobDefId:s.mobDefId,level:s.minLevel,maxLevel:s.maxLevel,x:s.x,y:s.y,name:(pick(definitions(sim,'mobs'),s.mobDefId)?.name||'Лагерь')+' · '+s.minLevel+'–'+s.maxLevel+' (#'+i+')'}:null).filter(Boolean);
const professionSources=sim=>definitions(sim,'professions').flatMap(p=>[...list(p.recipes).filter(r=>definitions(sim,'items').some(x=>x.id===r.outputItemId)&&list(r.inputs).every(i=>definitions(sim,'items').some(x=>x.id===i.itemId))).map(r=>({id:r.id,name:p.name+' / '+r.name,activity:'craft',level:r.requiredLevel||1,professionId:p.id,outputItemId:r.outputItemId})),...list(p.gatherables).filter(g=>definitions(sim,'items').some(x=>x.id===g.itemId)).map(g=>({id:g.id,name:p.name+' / '+g.name,activity:'gather',level:g.requiredLevel||1,professionId:p.id,outputItemId:g.itemId}))]);
const usableItem=i=>!i.shopToken&&!i.difficultyTier&&i.kind!=='questItem';
const option=(id,label)=>[String(id),label];
const options=(sim,catalog,filter=()=>true)=>definitions(sim,catalog).filter(filter).map(d=>option(d.id,nameOf(d)+' (#'+d.id+')'));
const optional=(rows,label='Без привязки')=>[['none',label],...rows];
const required=rows=>[['none','Выберите…'],...rows];
export function dataControls(sim,mode,opt){
 const items=options(sim,'items',usableItem),abilities=options(sim,'abilities',a=>a.wielder==='mob'),titles=options(sim,'titles'),reps=options(sim,'reputations'),classes=options(sim,'classes'),mounts=options(sim,'mounts'),pets=options(sim,'pets');
 const c=(key,label,opts)=>({key,label,options:opts});
 const style=c('style','Стиль атаки',[...(mode==='mobs'?[['random','Случайный']]:[]),['melee','Ближний бой'],['ranged','Дальний бой'],['magic','Магия']]);
 switch(mode){
 case 'mobs': return [style,c('a','Способность',[['random','Создать случайную способность'],...optional(abilities)]),c('b','Предмет в добыче',optional(items)),c('c','Репутация за убийство',optional(reps)),c('d','Редкий транспорт в добыче',optional(mounts)),c('e','Редкий питомец в добыче',optional(pets))];
 case 'pets': return [style,c('a','Боевая способность',optional(abilities))];
 case 'mounts':return [];
 case 'items':return [c('kind','Тип',[['mixed','Разные'],['gear','Экипировка'],['material','Материал'],['consumable','Расходник'],['questItem','Предмет задания']]),...(opt.kind==='gear'||opt.kind==='mixed'?[c('a','Ограничение по классу',optional(classes,'Любой совместимый класс')),c('b','Способность экипировки',optional(options(sim,'abilities',x=>x.wielder==='player'))),c('c','Ограничение по подклассу',optional(options(sim,'subclasses',x=>String(x.classId)===opt.a),'Любой подкласс'))]:[])];
 case 'gearSets':return [c('a','Класс комплекта',required(classes))];
 case 'symbols':return [c('kind','Форма',[['mixed','Разные'],['shield','Щит'],['star','Звезда'],['rune','Руна']])];
 case 'professions':return [c('kind','Направление',[['gather','Собирательство'],['craft','Ремесло']]),...(opt.kind==='craft'?[c('a','Материал',required(options(sim,'items',i=>usableItem(i)&&['material','gatherable'].includes(i.kind)))),c('b','Результат рецепта',required(items))]:[])];
 case 'quests':{
   const kind=opt.kind||'auto';
   const targets=kind==='visit'?visitList(sim).filter(g=>g.kind+':'+g.id!==opt.a).map(g=>option(g.kind+':'+g.id,g.name+' ('+g.kind+')')):kind==='kill'?campList(sim).map(g=>option(g.id,g.name)):professionSources(sim).map(g=>option(g.activity+':'+g.id,g.name));
   return [c('kind','Тип задания',[['auto','Автоматически подобрать цели'],['visit','Посетить поселение / NPC'],['kill','Убить мобов существующего лагеря'],['profession','Заказ профессии']]),c('a','Выдающий задания',required(giverList(sim).map(g=>option(g.kind+':'+g.id,g.name+' ('+g.kind+')')))),...(kind==='auto'?[]:[c('b','Цель',required(targets))]),c('c','Награда: предмет',optional(items)),c('d','Награда: титул',optional(titles)),c('e','Награда: репутация',optional(reps)),c('f','Повторяемость',[['none','Однократное'],['daily','Ежедневное'],['weekly','Еженедельное']])];
 }
 case 'reputations':return [c('a','Титул за почтение',optional(titles)),c('b','Транспорт за превознесение',optional(mounts))];
 case 'achievements':return [c('kind','Критерий',[['mobKills','Убийства мобов'],['questsTurnedIn','Выполненные задания'],['crafts','Изготовленные предметы'],['gathers','Сбор ресурсов'],['itemsLooted','Добытые предметы'],['potionsUsed','Использованные зелья'],['mountsCollected','Полученные средства передвижения']]),...(opt.kind==='mobKills'?[c('a','Конкретный моб',optional(options(sim,'mobs')))]:opt.kind==='questsTurnedIn'?[c('a','Конкретное задание',optional(options(sim,'quests')))]:[]),c('b','Титул за достижение',optional(titles)),c('c','Транспорт за достижение',optional(mounts))];
 case 'titles':return [c('kind','Положение',[['mixed','Разные'],['prefix','Перед именем'],['suffix','После имени']])];
 default:return [];
 }
}
export function defaultKind(mode){return {items:'mixed',professions:'gather',quests:'auto',achievements:'mobKills',titles:'mixed',symbols:'mixed'}[mode]||'default';}
const unlockBy={items:'items',gearSets:'gear',pets:'pets',mounts:'stables',professions:'professions',quests:'quests',reputations:'reputations',achievements:'achievements',titles:'titles'};
function requireUnlock(sim,flag){if(flag&&sim.unlocks?.[flag]===false)throw Error('В текущем мире не открыта возможность: '+flag+'. Откройте её штатным способом.');}
const stems=['Севера','Сумерек','Пепла','Рун','Дозора','Луны','Меди','Янтаря','Тишины','Грозы','Рубежей','Ветра'];
const nouns={mobs:['разведчик','страж','скиталец','ловчий','налётчик'],mounts:['скакун','путник','верховой зверь','рысак'],pets:['спутник','хранитель','союзник','дозорный'],reputations:['Круг','Орден','Союз','Братство'],professions:['Промысел','Искусство','Школа','Ремесло'],titles:['Хранитель','Странник','Следопыт','Защитник','Искатель'],gearSets:['Рубеж','Дозор','Заря','Предел']};
export function gearLabel(p){
 if(p.slot==='head')return ({cloth:'Капюшон',light:'Шлем',medium:'Шлем',heavy:'Шлем'})[p.armorType]||'Шлем';
 if(p.slot==='armor')return ({cloth:'Одеяние',light:'Куртка',medium:'Кираса',heavy:'Латы'})[p.armorType]||'Доспех';
 return ({sword:'Меч',dagger:'Кинжал',axe:'Топор',mace:'Булава',staff:'Посох',wand:'Жезл',bow:'Лук',crossbow:'Арбалет',shield:'Щит',spear:'Копьё',fist:'Кастет',book:'Гримуар',orb:'Сфера',gun:'Ружьё',polearm:'Алебарда'})[p.armamentType]||(p.slot==='offhand'?'Защитный предмет':'Оружие');
}
export function gearDraft(sim,roleClass,ability,level,i,rnd,slotWanted,rarity){
 const armor=roleClass?.armorType||['cloth','light','medium','heavy'][Math.floor(rnd()*4)];
 const role=roleClass?.availableRoles?.[0]||'damage';
 const allowed=activeWeapons(sim).filter(w=>!roleClass||list(roleClass.armamentTypes).includes(w.key));
 const allWeapons=allowed.filter(w=>slotWanted==='offhand'?w.defaultHands===1&&w.offHand!=='no'&&(w.guard||roleClass?.dualWield||w.offHand==='free'):w.mainHand&&!w.guard);
 let slot=slotWanted||['head','armor','weapon'][i%3];
 if((slot==='weapon'||slot==='offhand')&&!allWeapons.length){if(slotWanted)throw Error('Нет оружия для выбранного класса.');slot='armor';}
 const weapon=(slot==='weapon'||slot==='offhand')?allWeapons[Math.floor(rnd()*allWeapons.length)]:null;
 const quality=rarity==null||rarity==='auto'?(level>=20?2:level>=8?1:0):bound(rarity,0,4,0);
 const budget=Math.max(1,Math.round((level+4)*(1+quality*.25)));
 const stat=role==='tank'?'maxHealth':role==='healer'?'healPower':'damage';
 const effects=weapon&&!weapon.guard?[{stat:'damage',amount:Math.max(1,Math.round(budget/2))}]:[{stat,amount:stat==='maxHealth'?budget:Math.max(1,Math.round(budget/3))},{stat:'armor',amount:Math.max(1,Math.round(budget/4))}].filter((r,j,a)=>a.findIndex(x=>x.stat===r.stat)===j);
 return {kind:'gear',slot,quality,minLevel:level,stackSize:1,healAmount:0,vendorPriceAuto:true,vendorSellable:true,effects,classIds:roleClass?[roleClass.id]:null,...(weapon?{armamentType:weapon.key,twoHanded:weapon.defaultHands===2,...(weapon.defaultHands===1&&weapon.offHand!=='no'?{eitherHand:true}:{})}:{armorType:armor}),...(ability?{abilityIds:[ability.id]}:{})};
}
export function generateData(sim,mode,opt){
 requireUnlock(sim,unlockBy[mode]);
 const count=bound(opt.count,1,mode==='gearSets'?6:20,4),baseLevel=bound(opt.level,1,60,1),levelMax=['items','gearSets','professions'].includes(mode)?Math.max(baseLevel,bound(opt.levelMax,1,60,baseLevel)):baseLevel;
 let s=Number(opt.seed)>>>0;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const kind=opt.kind||defaultKind(mode),style=['melee','ranged','magic'].includes(opt.style)?opt.style:'melee';
 const out=[];
 const a=opt.a,b=opt.b,c=opt.c;
 for(let i=0;i<count;i++){
  const span=levelMax-baseLevel+1,offset=i%span;
  const level=baseLevel+(offset%2?span-1-Math.floor(offset/2):Math.floor(offset/2));
  const stem=stems[Math.floor(rnd()*stems.length)],makeName=n=>cleanName(n);
  const noun=nouns[mode]?.[i%nouns[mode].length]||'';
  let name=makeName(noun.charAt(0).toUpperCase()+noun.slice(1)+' '+stem),patch={},extra={};
  if(mode==='mobs'){
   const mobStyle=opt.style==='random'?['melee','ranged','magic'][Math.floor(rnd()*3)]:style;
   const ability=a==='random'?null:selected(sim,'abilities',a),item=selected(sim,'items',b),rep=selected(sim,'reputations',c),mount=selected(sim,'mounts',opt.d),pet=selected(sim,'pets',opt.e);
   if(ability){requireUnlock(sim,'mobAbilities');if(ability.wielder!=='mob')throw Error('Выберите способность моба.');}
   if(item){requireUnlock(sim,'items');if(!usableItem(item))throw Error('Этот предмет нельзя положить в обычную добычу.');}
   if(rep)requireUnlock(sim,'reputations');if(mount)requireUnlock(sim,'stables');if(pet)requireUnlock(sim,'pets');
   const look=mobConcept(mobStyle,opt.seed,'mobs-'+i);name=look.name;
   patch={name,body:look.body,attackStyle:mobStyle,attackRange:mobStyle==='melee'?2:8,abilityIds:ability?[ability.id]:[],dropTable:[...(item?[{itemId:item.id,chance:20,qtyMin:1,qtyMax:1}]:[]),...(mount?[{itemId:-2,mountId:mount.id,chance:1}]:[]),...(pet?[{itemId:-4,petId:pet.id,chance:2}]:[])],reputationRewards:rep?[{reputationId:rep.id,amount:5}]:[]};
   extra={ability:ability?.name,item:item?.name,reputation:rep?.name,mount:mount?.name,pet:pet?.name,...(a==='random'?{randomAbility:{seed:Math.floor(rnd()*4294967296),style:mobStyle,level}}:{})};
  }else if(mode==='mounts'){
   const template=definitions(sim,'mounts').find(m=>m.tier===1);
   // No visual fields overwritten: createMount supplies the stock body.
   patch={name,tier:1,speed:Math.round((Number(template?.speed)||1.3)*100)/100,price:Math.max(10,level*10+i*5),minLevel:level,quality:level>=15?1:0};
  }else if(mode==='pets'){
   const ability=selected(sim,'abilities',a);if(ability&&ability.wielder!=='mob')throw Error('Выберите способность моба для питомца.');
   patch={name,category:'combat',attackStyle:style,attackRange:style==='melee'?2:8,hpBase:20+level*3+i*2,dpsBase:2+Math.floor(level/3),tanky:i%3===0,abilityIds:ability?[ability.id]:[],abilityLevels:ability?[0]:[],price:level*8+10,minLevel:level,quality:level>=15?1:0};
   extra={ability:ability?.name};
  }else if(mode==='items'){
   const chosen=kind==='mixed'?['gear','material','consumable'][i%3]:kind;
   const cls=selected(sim,'classes',a),ability=selected(sim,'abilities',b),sub=selected(sim,'subclasses',c);
   if(chosen==='gear'){requireUnlock(sim,'gear');if(ability&&ability.wielder!=='player')throw Error('Оружию нужна способность игрока.');
    if(sub&&(!cls||sub.classId!==cls.id))throw Error('Подкласс должен принадлежать выбранному классу.');
    const effective=sub?{...cls,armorType:sub.armorType||cls.armorType,armamentTypes:sub.armamentTypes||cls.armamentTypes,availableRoles:sub.role?[sub.role]:cls.availableRoles}:cls;
    patch=gearDraft(sim,effective,ability,level,i,rnd,undefined,opt.quality);if(sub)patch.subclassIds=[sub.id];name=makeName(gearLabel(patch)+' '+stem);
    extra={class:cls?.name,subclass:sub?.name,ability:ability?.name};
   }else if(chosen==='material'){name=materialName(definitions(sim,'items'),stem,i);patch={kind:chosen,stackSize:20,healAmount:0,quality:0,vendorPriceAuto:false,vendorPrice:Math.max(1,Math.round(level*1.5)),vendorSellable:true};}
   else if(chosen==='consumable'){name=makeName('Эликсир '+stem);patch={kind:chosen,stackSize:10,healAmount:10+level*3,quality:0,vendorPriceAuto:true,vendorSellable:true};}
   else if(chosen==='questItem'){name=makeName('Артефакт '+stem);patch={kind:chosen,stackSize:20,healAmount:0,quality:0,vendorSellable:false};}
   else throw Error('Тип предмета неизвестен.');
   patch.name=name;extra.designLevel=level;
  }else if(mode==='gearSets'){
   const cls=selected(sim,'classes',a,true);
   const basic=gearDraft(sim,cls,null,level,0,rnd,'weapon',opt.quality);
   const pieces=['head','armor','weapon'].map((slot,j)=>{const piece=slot==='weapon'?basic:gearDraft(sim,cls,null,level,j,rnd,slot,opt.quality);return {...piece,name:makeName(gearLabel(piece)+' '+stem)};});
   name=makeName('Комплект '+stem);
   patch={name,bonus2:{effects:[{stat:'maxHealth',amount:5+level}]},bonus3:{effects:[{stat:'damage',amount:Math.max(1,Math.floor(level/3)+1)}]}};
   extra={class:cls.name,pieces};
  }else if(mode==='professions'){
   patch={name,maxLevel:60,learnCost:10+level,xpBase:10,xpPerLevel:5,xpOverrides:{}};
   if(kind==='craft'){
    const input=selected(sim,'items',a,true),output=selected(sim,'items',b,true);
    if(!['material','gatherable'].includes(input.kind)||!usableItem(input)||!usableItem(output)||input.id===output.id)throw Error('Нужны разные допустимые материал и результат.');
    extra={recipe:{name:makeName('Изготовление: '+output.name),inputs:[{itemId:input.id,qty:2}],outputItemId:output.id,outputQty:1,requiredLevel:Math.max(level,Math.min(60,output.minLevel||1),...professionSources(sim).filter(s=>s.outputItemId===input.id&&s.activity==='gather').map(s=>s.level)),craftSeconds:4+Math.ceil(level/5),xpReward:5+Math.ceil(level/2)},input:input.name,output:output.name};
   }else extra={gather:{name:makeName('Руда '+stem),requiredLevel:level,gatherSeconds:3+Math.ceil(level/10),respawnSeconds:15+level,xpReward:3+Math.ceil(level/3),yield:1,vendorSellable:true,vendorPrice:Math.max(1,Math.round(level*1.5))}};
  }else if(mode==='quests'){
   const giver=needs(locationByToken(giverList(sim),a),'Выберите существующего выдающего задания (город с функцией заданий или NPC).');
   let objective,description,targetName,targetProof,questKind=kind,targetToken=b;
   if(kind==='auto'){
    const candidates=[...visitList(sim).filter(g=>g.id!==giver.id||g.kind!==giver.kind).map(g=>({kind:'visit',token:g.kind+':'+g.id})),...campList(sim).filter(g=>level>=g.level-5&&level<=g.maxLevel+5).map(g=>({kind:'kill',token:String(g.id)})),...professionSources(sim).map(g=>({kind:'profession',token:g.activity+':'+g.id}))];
    if(!candidates.length)throw Error('В текущем мире нет доступных целей для задания.');
    const target=candidates[Math.floor(rnd()*candidates.length)];questKind=target.kind;targetToken=target.token;
   }
   if(questKind==='visit'){
    const dest=needs(locationByToken(visitList(sim),targetToken),'Выберите существующее место назначения.');
    if(dest.id===giver.id&&dest.kind===giver.kind)throw Error('Место назначения должно отличаться от выдающего.');
    objective={type:'visit',target:{kind:'owner',owner:{kind:dest.kind,id:dest.id}},count:1,completeOnArrival:true};targetName=dest.name;targetProof=dest;description='Отправьтесь в '+cleanName(dest.name)+' и доложите о прибытии.';
   }else if(questKind==='kill'){
    const camp=needs(campList(sim).find(x=>String(x.id)===String(targetToken)),'Выберите существующий лагерь мобов.');
    if(level<camp.level-5||level>camp.maxLevel+5)throw Error('Уровень задания должен соответствовать диапазону лагеря.');
    const n=3+i%5;objective={type:'kill',spawnerId:camp.id,count:n};targetName=camp.name;targetProof=camp;description='Победите '+n+' мобов в лагере '+cleanName(camp.name)+'.';
   }else{
    const src=needs(professionSources(sim).find(x=>x.activity+':'+x.id===targetToken),'Выберите существующий рецепт или источник сбора.');
    const n=2+i%4;objective={type:'profession',activity:src.activity,sourceId:src.id,count:n};targetName=src.name;targetProof=src;description='Выполните заказ: '+cleanName(src.name)+' ('+n+').';
   }
   const item=selected(sim,'items',c),title=selected(sim,'titles',opt.d),rep=selected(sim,'reputations',opt.e);
   if(item&&!usableItem(item))throw Error('Неподходящий предмет в награде.');
   if(item)requireUnlock(sim,'items');if(title)requireUnlock(sim,'titles');if(rep)requireUnlock(sim,'reputations');
   name=makeName(questKind==='visit'?'Поручение: '+targetName:questKind==='kill'?'Охота: '+targetName:'Рабочий заказ: '+targetName);
   const repeatable=opt.f==='daily'||opt.f==='weekly';if(repeatable)requireUnlock(sim,'repeatableQuests');
   patch={name,description,level,minLevel:Math.max(1,level-2),objective,reward:{gold:level*2+3,bonusXp:level*3,items:item?[{itemId:item.id,qty:1}]:[],titleId:title?.id||0,choiceItems:[],reputationRewards:rep?[{reputationId:rep.id,amount:10}]:[],professionXp:questKind==='profession'?5:0},repeatable,cooldownDays:repeatable?(opt.f==='weekly'?7:1):0,nextQuestId:0};
   extra={giver:{kind:giver.kind,id:giver.id},giverName:giver.name,targetName,targetProof,item:item?.name,title:title?.text,reputation:rep?.name};
  }else if(mode==='reputations'){
   const title=selected(sim,'titles',a),mount=selected(sim,'mounts',b);if(title)requireUnlock(sim,'titles');if(mount)requireUnlock(sim,'stables');
   name=makeName(noun+' '+stem);
   patch={name,titleRewards:title?{revered:title.id}:{},rankRewards:mount?{exalted:{gold:0,items:[],achievementId:0,mountId:mount.id}}:{}};
   extra={title:title?.text,mount:mount?.name};
  }else if(mode==='achievements'){
   const stat=kind;const valid=['mobKills','questsTurnedIn','crafts','gathers','itemsLooted','potionsUsed','mountsCollected'];
   if(!valid.includes(stat))throw Error('Неизвестный критерий.');
   const labels={mobKills:'Охотник',questsTurnedIn:'Путешественник',crafts:'Мастер',gathers:'Собиратель',itemsLooted:'Искатель',potionsUsed:'Алхимик',mountsCollected:'Всадник'};
   const subject=stat==='mobKills'?selected(sim,'mobs',a):stat==='questsTurnedIn'?selected(sim,'quests',a):null;
   const title=selected(sim,'titles',b),mount=selected(sim,'mounts',c);if(title)requireUnlock(sim,'titles');if(mount)requireUnlock(sim,'stables');
   const n=Math.max(1,(stat==='mountsCollected'?1:Math.max(1,level))* (i+1));
   name=makeName(labels[stat]+' '+stem);
   patch={name,description:'Достигните '+n+' по критерию '+stat+(subject?' ('+cleanName(subject.name)+')':'')+'.',criteria:[{kind:'count',stat,count:n,...(subject?{subject:{kind:stat==='mobKills'?'mobDef':'quest',id:subject.id}}:{})}],mode:'all',points:10+i*5,holderCap:0,hidden:false,reward:{gold:0,items:[],titleId:title?.id||0,mountId:mount?.id||0}};
   extra={subject:subject?.name,title:title?.text,mount:mount?.name};
  }else if(mode==='symbols'){
   const shape=kind==='mixed'?['shield','star','rune'][i%3]:kind;
   const color=['#6ea8fe','#d9a441','#b06ae3','#45b88a','#c75a62'][Math.floor(rnd()*5)];
   const outlines={shield:[{k:'g',pts:[20,15,80,15,75,60,50,85,25,60],w:5,c:color},{k:'l',pts:[35,40,50,55,65,35],w:5}],star:[{k:'g',pts:Array.from({length:10},(_,j)=>{const a=-Math.PI/2+j*Math.PI/5,r=j%2?18:38;return [Math.round(50+r*Math.cos(a)),Math.round(50+r*Math.sin(a))];}).flat(),w:4,c:color},{k:'c',x:50,y:50,r:9,w:3}],rune:[{k:'g',pts:[50,12,84,50,50,88,16,50],w:4,c:color},{k:'l',pts:[50,26,50,74,32,55,68,35],w:4}]};
   if(!outlines[shape])throw Error('Неизвестный вид символа.');
   name=makeName(({shield:'Герб',star:'Звезда',rune:'Знак'}[shape])+' '+stem);patch={name,prims:symbolPrims24(outlines[shape])};
  }else if(mode==='titles'){
   const position=kind==='mixed'?(i%2?'suffix':'prefix'):kind;
   name=makeName(position==='prefix'?noun+' '+stem:'из земель '+stem);
   patch={text:name,position};
  }else throw Error('Неизвестный генератор: '+mode);
  out.push({key:mode+'-'+i,name,patch,extra});
 }
 const naming=worldNameAllocator(sim,opt);
 return out.slice(Math.max(0,Number(opt.skip)||0)).map(r=>{const named=normalizeRowNames(r,mode,naming);return mode==='mobs'?{...named,patch:mobLook(named.patch)}:named;});
}
