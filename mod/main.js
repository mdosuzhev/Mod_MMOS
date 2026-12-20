const specializations = {
 "Страж":[["Защитник","Танк","Крепость"],["Рыцарь","Ближний бой","Ответный удар"]],
 "Берсерк":[["Разрушитель","Ближний бой","Сокрушение"],["Неистовый","Ближний бой","Кровавый натиск"]],
 "Маг":[["Пиромант","Дальний бой","Огненная буря"],["Криомант","Дальний бой","Ледяная стрела"]],
 "Жрец":[["Целитель","Лечение","Великое исцеление"],["Оракул","Лечение","Покров"]],
 "Следопыт":[["Снайпер","Дальний бой","Меткий выстрел"],["Охотник","Дальний бой","Залп"]],
 "Разбойник":[["Убийца","Ближний бой","Удар из тени"],["Дуэлянт","Ближний бой","Контратака"]]
};
const archetypes = [
 ["Страж","Танк",["Удар щитом","Защитная стойка","Провокация"]],
 ["Берсерк","Ближний бой",["Рассекающий удар","Ярость","Добивание"]],
 ["Маг","Дальний бой",["Огненная стрела","Огненный взрыв","Магический барьер"]],
 ["Жрец","Лечение",["Исцеление","Восстановление","Защитное благословение"]],
 ["Следопыт","Дальний бой",["Прицельный выстрел","Быстрый выстрел","Отступление"]],
 ["Разбойник","Ближний бой",["Быстрый удар","Ядовитый клинок","Уклонение"]]
];
export function generateClasses(count, seed) {
 let s = Number(seed) >>> 0;
 const random = () => { s = (Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; };
 const pool = archetypes.slice();
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]];}
 return pool.slice(0,Math.max(1,Math.min(pool.length,Number(count)||1))).map(([name,role,abilities])=>({name,role,abilities,subclasses:specializations[name].map(([name,role,ability])=>({name,role,abilities:[ability]}))}));
}
export function activate(mmos) {
 const R=mmos.libs.React, h=R.createElement;
 function Window(){
  const [count,setCount]=R.useState(6), [seed,setSeed]=R.useState(1), [rows,setRows]=R.useState([]);
  return h('div',{style:{padding:12,overflow:'auto',height:'100%',boxSizing:'border-box'}},
   h('p',null,'Прототип: концепции классов. Импорт пока отключён.'),
   h('label',null,'Количество ',h('input',{type:'number',min:1,max:6,value:count,onChange:e=>setCount(e.target.value)})),
   h('label',null,' Seed ',h('input',{type:'number',value:seed,onChange:e=>setSeed(e.target.value)})),
   h('button',{onClick:()=>setRows(generateClasses(count,seed))},'Сгенерировать'),
   ...rows.map(row=>h('section',{key:row.name},h('h3',null,row.name+' — '+row.role),h('p',null,row.abilities.join(' · ')),...row.subclasses.map(sub=>h('p',{key:sub.name},sub.name+' — '+sub.role+': '+sub.abilities.join(' · ')))))
  );
 }
 mmos.ui.registerWindow({id:'generator',title:'Генератор контента',width:520,height:460,openByDefault:false,render:()=>h(Window)});
 mmos.ui.registerToolbarButton({id:'generator',label:'Генератор',glyph:'✦',onClick:()=>mmos.ui.openWindow('generator')});
}
