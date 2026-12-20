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
 return {count:integer(count,1,6,6),seed:integer(seed,0,4294967295,1),subclasses:integer(subclasses,2,4,2)};
}
export function generateClasses(count,seed,subclasses=2) {
 const opt=normalize(count,seed,subclasses);
 let s=opt.seed;
 const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const pool=archetypes.slice();
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 const suffix=opt.seed.toString(36)+'-'+opt.count+'-'+opt.subclasses;
 return pool.slice(0,opt.count).map(a=>{
   const title=a.name+' '+epithets[Math.floor(rnd()*epithets.length)]+' · '+suffix;
   const key='c-'+archetypes.indexOf(a);
   const variation=0.9+Math.floor(rnd()*5)*0.05;
   const range=a.style==='melee'?2:8;
   const scale=n=>Math.round(n*variation);
   const ability=(name,target,minLevel,effects,cooldown,cost,extra={})=>({name,target,minLevel,effects,cooldown,cost:{resource:cost},range:target==='ally'?8:range,...extra});
   const damage=(name,lvl,base,cd,cost)=>ability(name,'enemy',lvl,[{kind:'damage',amount:scale(base)}],cd,cost);
   const heal=(name,lvl,base,cd,cost)=>ability(name,'ally',lvl,[{kind:'heal',amount:scale(base)}],cd,cost);
   const shield=(name,lvl,base,cd,cost)=>ability(name,'ally',lvl,[{kind:'absorb',amount:scale(base),duration:4}],cd,cost,{selfOnly:true});
   const base=[damage(a.attacks[0],1,12,3,8)];
   if(a.role==='tank')base.push(shield(a.attacks[1],3,16,8,12),ability(a.attacks[2],'enemy',5,[{kind:'taunt'}],7,8));
   else if(a.role==='healer')base.push(heal(a.attacks[1],3,22,4,12),ability(a.attacks[2],'ally',5,[{kind:'hot',hps:scale(4),duration:4}],7,12));
   else base.push(ability(a.attacks[1],'enemy',3,[{kind:'dot',dps:scale(4),duration:3}],6,12),shield(a.attacks[2],5,10,9,10));
   const subpool=a.subs.slice();
   for(let i=subpool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[subpool[i],subpool[j]]=[subpool[j],subpool[i]];}
   return {...a,name:title,key,abilities:base.map((b,i)=>({...b,key:key+'-a'+i,name:b.name+' ('+title+')'})),
     subclasses:subpool.slice(0,opt.subclasses).map((name,i)=>{
       const sk=key+'-s'+i, subname=name+' ('+title+')', k= a.subs.indexOf(name);
       let b;
       if(a.role==='healer') b=k%2===0?heal('Великое исцеление',10,30,7,18):ability('Восстанавливающий свет','ally',10,[{kind:'hot',hps:scale(6),duration:4}],8,16);
       else if(a.role==='tank') b=k%2===0?shield('Стальная крепость',10,25,9,16):ability('Удержание рубежа','enemy',10,[{kind:'damage',amount:scale(15)},{kind:'taunt'}],8,15);
       else b=k%2===0?damage('Мастерский удар',10,27,7,18):ability('Серия ударов','enemy',10,[{kind:'dot',dps:scale(6),duration:4}],8,16);
       // Distinct advanced skill variants, while preserving role and resource.
       if(k>=2)b={...b,minLevel:12,cooldown:b.cooldown+2,cost:{resource:b.cost.resource+3},effects:b.effects.map(e=>e.kind==='damage'||e.kind==='heal'||e.kind==='absorb'?{...e,amount:Math.round(e.amount*1.2)}:e.kind==='dot'?{...e,dps:e.dps+1}:e.kind==='hot'?{...e,hps:e.hps+1}:e)};
       return {key:sk,name:subname,role:a.role,abilities:[{...b,key:sk+'-a',name:b.name+' ('+subname+')'}]};
     })};
 });
}
