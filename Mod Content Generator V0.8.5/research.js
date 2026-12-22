// The keys are public Unlocks fields from the MMOS Mod API. No research is
// purchased, simulated, or modified by this module.
export const researchNames=Object.freeze({
 classes:'Классы',roles:'Боевые роли',abilities:'Способности',mobAbilities:'Способности мобов',items:'Предметы',inventory:'Инвентарь',gear:'Экипировка',professions:'Профессии',quests:'Задания',repeatableQuests:'Повторяемые задания',reputations:'Репутации',achievements:'Достижения',titles:'Титулы',stables:'Конюшни',pets:'Питомцы',pvp:'PvP',dungeons:'Подземелья',raids:'Рейды',arenas:'Арены',mobChampions:'Элитные мобы',townDecor:'Городской декор',spookyTheme:'Мрачная тема',dungeonDressing:'Украшения подземелий',infernalTheme:'Инфернальная тема'
});
const base=Object.freeze({
 levelPack:['classes','items','gear','abilities','mobAbilities','professions','quests','reputations','achievements','titles'],
 zone:[],dungeon:['dungeons','items','gear'],raid:['dungeons','raids','items','gear'],arena:['pvp','arenas'],
 balance:['items','gear'],classes:['classes'],subclasses:['classes'],abilities:['abilities'],races:[],
 mobs:[],mounts:['stables'],pets:['pets'],quests:['quests'],reputations:['reputations'],achievements:['achievements'],titles:['titles'],
 items:['items'],gearSets:['items','gear','classes'],professions:['professions'],symbols:[]
});
export const researchLabel=k=>researchNames[k]||k;
export const baseRequirements=mode=>[...(base[mode]||[])];
const selected=v=>v!=null&&v!==''&&v!=='none'&&v!=='all';
export function optionRequirements(mode,key,value,opt={}){
 if(mode==='zone'&&key==='pvp')return value?['pvp']:[];
 if((mode==='classes'||mode==='subclasses')&&key==='autoAbilities')return value?['abilities']:[];
 if(mode==='abilities'&&key==='wielder')return value==='mob'?['abilities','mobAbilities']:[];
 if(['abilities','races'].includes(mode)&&key==='classId')return selected(value)?['classes']:[];
 if(mode==='items'&&key==='kind')return ['gear','mixed'].includes(value)?['gear']:[];
 if(mode==='quests'&&key==='kind')return value==='profession'?['professions']:[];
 if(mode==='quests'&&key==='f')return ['daily','weekly'].includes(value)?['repeatableQuests']:[];
 if(mode==='achievements'&&key==='kind')return ({
  questsTurnedIn:['quests'],crafts:['professions'],gathers:['professions'],itemsLooted:['inventory'],potionsUsed:['inventory'],mountsCollected:['stables']
 })[value]||[];
 if(!selected(value))return [];
 if(mode==='items'&&!['gear','mixed'].includes(opt.kind||'mixed'))return [];
 const map={
  mobs:{a:['abilities','mobAbilities'],b:['items'],c:['reputations'],d:['stables'],e:['pets']},
  pets:{a:['abilities','mobAbilities']},items:{a:['classes'],b:['abilities'],c:['classes']},
  quests:{c:['items'],d:['titles'],e:['reputations']},reputations:{a:['titles'],b:['stables']},
  achievements:{b:['titles'],c:['stables']}
 };
 return map[mode]?.[key]||[];
}
export function requirementsFor(mode,opt={}){
 const requirements=baseRequirements(mode),keys=['kind','a','b','c','d','e','f','classId','wielder','autoAbilities','pvp'];
 for(const key of keys){
  let value=opt[key];
  if(key==='kind'&&mode==='items'&&value==null)value='mixed';
  if(key==='autoAbilities'&&['classes','subclasses'].includes(mode)&&value==null)value=true;
  requirements.push(...optionRequirements(mode,key,value,opt));
 }
 return [...new Set(requirements)];
}
// Undefined fields are supported for old API/synthetic fixtures; only explicit
// false means the actual game has reported a locked technology.
export const missingResearch=(sim,keys)=>[...new Set(keys)].filter(k=>sim?.unlocks?.[k]===false);
export const baseMissing=(sim,mode)=>missingResearch(sim,baseRequirements(mode));
export function requireResearch(sim,mode,opt={}){
 const missing=missingResearch(sim,requirementsFor(mode,opt));
 if(missing.length)throw Error('Не открыты исследования: '+missing.map(researchLabel).join(', ')+'. Откройте их в штатном дереве исследований.');
}
export function unlockSignature(sim){
 return Object.keys(researchNames).map(k=>sim?.unlocks?.[k]===false?'0':sim?.unlocks?.[k]===true?'1':'?').join('');
}
export const researchSignature=sim=>unlockSignature(sim)+'|'+(sim?.research?.activeKey||'');
export function defaultsForResearch(sim,mode){
 return {
  autoAbilities:missingResearch(sim,['abilities']).length===0,
  kind:mode==='items'&&missingResearch(sim,['gear']).length?'material':null,
  mobAbility:missingResearch(sim,['abilities','mobAbilities']).length?'none':'random'
 };
}
