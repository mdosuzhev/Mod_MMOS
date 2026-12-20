// Original, data-only content. All random choices are local to the supplied seed.
const archetypes = [
 {name:'Страж', role:'tank', style:'melee', armor:'heavy', color:0x607d9c, resource:'Стойкость', subs:['Бастион','Щитоносец','Дозорный','Несокрушимый'], attacks:['Удар щитом','Железная воля','Провокация']},
 {name:'Берсерк', role:'damage', style:'melee', armor:'medium', color:0xb54b42, resource:'Ярость', subs:['Разрушитель','Неистовый','Палач','Клинок войны'], attacks:['Рассекающий удар','Кровавый натиск','Добивание']},
 {name:'Маг', role:'damage', style:'magic', armor:'cloth', color:0x8e66cf, resource:'Мана', subs:['Пиромант','Криомант','Грозовой маг','Арканист'], attacks:['Магическая стрела','Всплеск энергии','Магический барьер']},
 {name:'Жрец', role:'healer', style:'magic', armor:'cloth', color:0xd9bf64, resource:'Вера', subs:['Целитель','Оракул','Светоч','Хранитель'], attacks:['Луч света','Исцеление','Благословение']},
 {name:'Следопыт', role:'damage', style:'ranged', armor:'light', color:0x629a62, resource:'Фокус', subs:['Снайпер','Охотник','Лесной дозор','Соколиный глаз'], attacks:['Прицельный выстрел','Залп','Отступление']},
 {name:'Разбойник', role:'damage', style:'melee', armor:'light', color:0x63726f, resource:'Энергия', subs:['Убийца','Дуэлянт','Тень','Ловкач'], attacks:['Быстрый удар','Ядовитый клинок','Уклонение']}
];
const epithets=['Рубежа','Севера','Сумерек','Рассвета','Искры','Камней','Бури','Долины'];
export function normalize(count, seed, subclasses) {
 const integer=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.trunc(Number(n)))):fallback;
 return {count:integer(count,1,50,6),seed:integer(seed,0,4294967295,1),subclasses:integer(subclasses,0,4,2)};
}
export function generateClasses(count,seed,subclasses=2,options={}) {
 const opt=normalize(count,seed,subclasses);
 let s=opt.seed;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const pool=archetypes.slice();
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 const suffix=opt.seed.toString(36)+'-'+opt.subclasses+'-v6'+(options.autoAbilities===false?'n':'a')+(options.dualMode==='off'?'0':options.dualMode==='all'?'2':'1');
 return Array.from({length:opt.count},(_,i)=>pool[i%pool.length]).map((a,i)=>{
   const title=a.name+' '+epithets[Math.floor(rnd()*epithets.length)]+' · '+suffix+'-'+(i+1);
   const key='c-'+i;
   const variation=0.9+Math.floor(rnd()*5)*0.05;
   const range=a.style==='melee'?2:8;
   const scale=n=>Math.round(n*variation);
   const ability=(name,target,minLevel,effects,cooldown,cost,extra={})=>({name,target,minLevel,effects,cooldown,cost:{resource:cost},range:extra.selfOnly?0:target==='ally'?8:range,...extra});
   const damage=(name,lvl,base,cd,cost)=>ability(name,'enemy',lvl,[{kind:'damage',amount:scale(base)}],cd,cost);
   const heal=(name,lvl,base,cd,cost)=>ability(name,'ally',lvl,[{kind:'heal',amount:scale(base)}],cd,cost);
   const shield=(name,lvl,base,cd,cost)=>ability(name,'ally',lvl,[{kind:'absorb',amount:scale(base),duration:4}],cd,cost,{selfOnly:true});
   const base=[damage(a.attacks[0],1,12,3,8)];
   if(a.role==='tank')base.push(shield(a.attacks[1],3,16,8,12),ability(a.attacks[2],'enemy',5,[{kind:'taunt'}],7,8));
   else if(a.role==='healer')base.push(heal(a.attacks[1],3,22,4,12),ability(a.attacks[2],'ally',5,[{kind:'hot',hps:scale(4),duration:4}],7,12));
   else base.push(ability(a.attacks[1],'enemy',3,[{kind:'dot',dps:scale(4),duration:3}],6,12),shield(a.attacks[2],5,10,9,10));
   const subpool=a.subs.slice();
   for(let i=subpool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[subpool[i],subpool[j]]=[subpool[j],subpool[i]];}
   const dualWield=a.style==='melee'&&options.dualMode!=='off'&&(options.dualMode==='all'||['Берсерк','Разбойник','Боевой монах'].includes(a.name));
   return {...a,name:title,key,dualWield,abilities:(options.autoAbilities===false?[]:base).map((b,i)=>({...b,key:key+'-a'+i,name:b.name+' ('+title+')'})),
     subclasses:subpool.slice(0,opt.subclasses).map((name,i)=>{
       const sk=key+'-s'+i, subname=name+' ('+title+')', k= a.subs.indexOf(name);
       let b;
       if(a.role==='healer') b=k%2===0?heal('Великое исцеление',10,30,7,18):ability('Восстанавливающий свет','ally',10,[{kind:'hot',hps:scale(6),duration:4}],8,16);
       else if(a.role==='tank') b=k%2===0?shield('Стальная крепость',10,25,9,16):ability('Удержание рубежа','enemy',10,[{kind:'damage',amount:scale(15)},{kind:'taunt'}],8,15);
       else b=k%2===0?damage('Мастерский удар',10,27,7,18):ability('Серия ударов','enemy',10,[{kind:'dot',dps:scale(6),duration:4}],8,16);
       // Distinct advanced skill variants, while preserving role and resource.
       if(k>=2)b={...b,minLevel:12,cooldown:b.cooldown+2,cost:{resource:b.cost.resource+3},effects:b.effects.map(e=>e.kind==='damage'||e.kind==='heal'||e.kind==='absorb'?{...e,amount:Math.round(e.amount*1.2)}:e.kind==='dot'?{...e,dps:e.dps+1}:e.kind==='hot'?{...e,hps:e.hps+1}:e)};
       return {key:sk,name:subname,role:a.role,abilities:options.autoAbilities===false?[]:[{...b,key:sk+'-a',name:b.name+' ('+subname+')'}]};
     })};
 });
}

// Standalone skills use a role-specific pool. No dependency is invented here.
export function generateStandaloneAbilities(count,seed,profile={}) {
 const n=Math.max(1,Math.min(24,Math.trunc(Number(count)||1)));
 const low=Math.max(1,Math.min(60,Math.trunc(Number(profile.minLevel)||1)));
 const high=Math.max(low,Math.min(60,Math.trunc(Number(profile.maxLevel)||low)));
 const role=profile.role||'damage', style=profile.style||'magic', wielder=profile.wielder||'player';
 let s=Number(seed)>>>0;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const enemy=['Точный удар','Сокрушительный выпад','Волна силы','Импульс','Вспышка','Пронзающий удар'];
 const periodic=['Истощение','Скверна','Жгучий след','Кровавый след'];
 const support=['Волна жизни','Оберег','Сияние','Восстановление','Благодать'];
 const templates=wielder==='mob'?['damage','dot','slow','stun','damage']:
   role==='tank'?['taunt','absorb','damage','stun','absorb','slow']:
   role==='healer'?['heal','hot','absorb','heal','damage','hot']:
   role==='support'?['buff','heal','absorb','slow','stun','damage']:
   ['damage','dot','slow','stun','damage','damage'];
 const out=[];
 for(let i=0;i<n;i++){
   const kind=templates[(i+(wielder==='mob'?(Number(seed)>>>0)%templates.length:0))%templates.length],level=low+Math.floor(rnd()*(high-low+1));
   const magnitude=Math.round((10+level*1.6)*(0.85+rnd()*0.3));
   const ally=['heal','hot','absorb','buff'].includes(kind), target=ally?'ally':'enemy';
   const effect=kind==='damage'||kind==='heal'?{kind,amount:magnitude}:kind==='absorb'?{kind,amount:magnitude,duration:4}:kind==='dot'?{kind,dps:Math.max(1,Math.round(magnitude/4)),duration:4}:kind==='hot'?{kind,hps:Math.max(1,Math.round(magnitude/4)),duration:4}:kind==='buff'?{kind,stat:'damage',mult:1.15,duration:5}:kind==='stun'?{kind,duration:1}:kind==='slow'?{kind,mult:0.7,duration:3}:{kind};
   const pool=ally?support:kind==='dot'?periodic:enemy;
   const name=pool[Math.floor(rnd()*pool.length)]+' · '+(profile.label||'Общая')+' '+(Number(seed)>>>0).toString(36)+'-'+(i+1)+'-'+low+'-'+high;
   out.push({key:'ability-'+i,name,target,minLevel:level,effects:[effect],cooldown:kind==='stun'?12:kind==='taunt'?7:kind==='damage'?4:6+Math.floor(rnd()*4),range:kind==='absorb'?0:ally?8:style==='melee'?2:8,cost:{resource:profile.ownerId==null?0:8+Math.floor(level/5)},...(kind==='absorb'?{selfOnly:true}:{}),wielder});
 }
 return out;
}
export function generateSubclassDrafts(parent,count,seed,autoAbilities=true) {
 const n=Math.max(1,Math.min(4,Math.trunc(Number(count)||1)));
 const labels=['Адепт','Мастер','Ветеран','Хранитель','Искатель','Наставник','Дозорный','Провидец'];
 const offset=(Number(seed)>>>0)%labels.length;
 const roles=parent.availableRoles?.length?parent.availableRoles:['damage'];
 return Array.from({length:n},(_,i)=>{
   const key='specialization-'+i,role=roles[(offset+i)%roles.length],name=labels[(offset+i)%labels.length]+' '+parent.name+' · '+(Number(seed)>>>0).toString(36)+'-'+(i+1)+'-'+(autoAbilities?'a':'n');
   const abilities=autoAbilities?generateStandaloneAbilities(1,(Number(seed)+i)>>>0,{role,style:parent.attackStyle,ownerId:parent.id,label:name,minLevel:10,maxLevel:12}).slice(-1).map(a=>({...a,key:key+'-a'})):[];
   return {key,name,role,abilities};
 });
}

export function generateRaces(count,seed,profile={}) {
 const n=Math.max(1,Math.min(8,Math.trunc(Number(count)||1)));
 let state=Number(seed)>>>0;
 const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const pool=[
  {name:'Каменорождённые',head:'ramHorns',back:'none',bodyScale:1.15,effects:[{stat:'maxHealth',amount:12},{stat:'armor',amount:2}]},
  {name:'Лесной народ',head:'pointyEars',back:'none',bodyScale:0.95,effects:[{stat:'healPower',amount:2},{stat:'maxHealth',amount:5}]},
  {name:'Пепельные',head:'horns',back:'lizardTail',bodyScale:1.05,effects:[{stat:'damage',amount:2},{stat:'maxHealth',amount:5}]},
  {name:'Лунники',head:'catEars',back:'fluffyTail',bodyScale:0.9,effects:[{stat:'damage',amount:1},{stat:'armor',amount:1}]},
  {name:'Волчий народ',head:'wolfEars',back:'fluffyTail',bodyScale:1.05,effects:[{stat:'maxHealth',amount:8},{stat:'damage',amount:1}]},
  {name:'Крыланы',head:'feathers',back:'featherWing',bodyScale:0.95,effects:[{stat:'healPower',amount:2},{stat:'armor',amount:1}]},
  {name:'Глубинники',head:'fin',back:'none',bodyScale:1,effects:[{stat:'armor',amount:2},{stat:'maxHealth',amount:8}]},
  {name:'Рогатые странники',head:'antlers',back:'none',bodyScale:1.1,effects:[{stat:'healPower',amount:1},{stat:'maxHealth',amount:10}]}
 ];
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 return pool.slice(0,n).map((r,i)=>({...r,key:'race-'+i,name:r.name+' · '+(Number(seed)>>>0).toString(36)+'-'+(i+1)+'-'+(profile.classId??'all')}));
}
