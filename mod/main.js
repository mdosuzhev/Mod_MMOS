import { generateClasses, normalize, generateStandaloneAbilities, generateSubclassDrafts, generateRaces } from './generator.js';
import { prepareImport, checkPlan, prepareAbilities, prepareSubclasses, prepareRaces } from './pack.js';
import { dataTabs, dataControls, defaultKind, generateData } from './data.js';
import { prepareDataPlan, commitDataPlan } from './authoring.js';
let dispose=[];
export function activate(mmos) {
 const R=mmos.libs.React,h=R.createElement;
 let epoch=0, imported=new Set(), listeners=new Set();
 const read=()=>{const v=mmos.save.get();imported=new Set(Array.isArray(v?.imported)?v.imported:[]);};
 read();
 dispose.push(mmos.save.onLoad(value=>{epoch++;imported=new Set(Array.isArray(value?.imported)?value.imported:[]);for(const cb of listeners)cb();}));
 const tabs=[['classes','Классы'],['subclasses','Подклассы'],['abilities','Способности'],['races','Расы'],...dataTabs];
 const roles={tank:'Танк',damage:'Урон',healer:'Лечение',support:'Поддержка'};
 const bounded=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.trunc(Number(n)))):fallback;
 function Window(){
   const [mode,setMode]=R.useState('classes'),[count,setCount]=R.useState(6),[seed,setSeed]=R.useState(1),[subs,setSubs]=R.useState(2);
   const [dualMode,setDualMode]=R.useState('auto'),[autoAbilities,setAutoAbilities]=R.useState(true);
   const [classChoice,setClassChoice]=R.useState('all'),[wielder,setWielder]=R.useState('player'),[role,setRole]=R.useState('damage'),[style,setStyle]=R.useState('magic');
   const [minLevel,setMinLevel]=R.useState(1),[maxLevel,setMaxLevel]=R.useState(10);
   const [dataLevel,setDataLevel]=R.useState(1),[dataLevelMax,setDataLevelMax]=R.useState(1),[quality,setQuality]=R.useState('auto'),[dataKind,setDataKind]=R.useState('default'),[refs,setRefs]=R.useState({});
   const [draft,setDraft]=R.useState(null),[prepared,setPrepared]=R.useState(null),[status,setStatus]=R.useState(''),[confirmed,setConfirmed]=R.useState(false),[busy,setBusy]=R.useState(false);
   const busyRef=R.useRef(false);
   const reset=()=>{setDraft(null);setPrepared(null);setConfirmed(false);setStatus('');};
   R.useEffect(()=>{listeners.add(reset);return()=>listeners.delete(reset);},[]);
   const isData=dataTabs.some(([key])=>key===mode);
   const classes=mmos.state.sim.classes?.defs||[];
   const selected=classes.find(c=>String(c.id)===classChoice);
   const linked=(mode==='subclasses'||mode==='races'||(mode==='abilities'&&wielder==='player'))?selected:null;
   const o=normalize(count,seed,subs), abilityRole=linked?.availableRoles?.includes(role)?role:linked?.availableRoles?.[0]||role, abilityStyle=linked?.attackStyle||style;
   const common={version:isData?5:3,mode,seed:o.seed};
   let opt;
   if(mode==='classes')opt={...o,...common,autoAbilities,dualMode};
   else if(mode==='subclasses')opt={...common,count:bounded(count,1,4,2),classId:linked?.id??null,autoAbilities,role:abilityRole,style:abilityStyle,color:linked?.color};
   else if(mode==='abilities')opt={...common,count:bounded(count,1,24,6),classId:linked?.id??null,wielder,role:abilityRole,style:abilityStyle,color:linked?.color,minLevel:bounded(minLevel,1,60,1),maxLevel:Math.max(bounded(minLevel,1,60,1),bounded(maxLevel,1,60,10))};
   else if(mode==='races')opt={...common,count:bounded(count,1,8,4),classId:linked?.id??null};
   else opt={...common,count:bounded(count,1,mode==='gearSets'?6:20,4),level:bounded(dataLevel,1,60,1),...(['items','gearSets','professions'].includes(mode)?{levelMax:Math.max(bounded(dataLevel,1,60,1),bounded(dataLevelMax,1,60,1))}:{}),...(['items','gearSets'].includes(mode)?{quality}:{}),kind:dataKind,style,...refs};
   const signature=JSON.stringify(opt);
   const change=setter=>e=>{setter(e.target.value);reset();};
   const toggle=setter=>e=>{setter(e.target.checked);reset();};
   const go=next=>{if(next===mode)return;setMode(next);setCount(next==='subclasses'?2:next==='races'||dataTabs.some(([k])=>k===next)?4:6);setClassChoice('all');setDataKind(defaultKind(next));setRefs({});reset();};
   const safe=fn=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);try{fn();}catch(e){setStatus(String(e?.message||e));mmos.log.warn(e);}finally{busyRef.current=false;setBusy(false);}};
   const generate=()=>safe(()=>{
     reset();let rows;
     if(mode==='classes')rows=generateClasses(opt.count,opt.seed,opt.subclasses,opt);
     else if(mode==='subclasses'){if(!linked)throw Error('Выберите существующий класс.');rows=generateSubclassDrafts(linked,opt.count,opt.seed,opt.autoAbilities);}
     else if(mode==='abilities')rows=generateStandaloneAbilities(opt.count,opt.seed,{...opt,ownerId:opt.classId,label:linked?linked.name:wielder==='mob'?'Моб '+style:'Общая '+role+' '+style});
     else if(mode==='races')rows=generateRaces(opt.count,opt.seed,opt);
     else rows=generateData(mmos.state.sim,mode,opt);
     setDraft({rows,opt,signature,epoch});
   });
   const validDraft=()=>draft&&draft.epoch===epoch&&draft.signature===signature&&!imported.has(signature);
   const validate=()=>safe(()=>{
     setPrepared(null);setConfirmed(false);
     if(!validDraft())throw Error('Сгенерируйте новый набор. Этот набор уже импортирован или мир изменился.');
     const prepare={classes:prepareImport,subclasses:prepareSubclasses,abilities:prepareAbilities,races:prepareRaces}[mode];
     const p=isData?prepareDataPlan(mmos,mode,draft.rows,draft.opt):prepare(mmos,draft.rows,draft.opt);
     setPrepared({...p,epoch,uiSignature:signature});setStatus(isData?'Параметры, ссылки и доступность API проверены. Запись произойдёт через штатный редактор игры после подтверждения.':'План проверен игровым импортёром. Проверьте перечень и подтвердите импорт.');
   });
   const commit=()=>safe(()=>{
     if(!confirmed||!validDraft()||!prepared||prepared.epoch!==epoch||prepared.uiSignature!==signature)throw Error('План устарел. Повторите проверку.');
     if(prepared.kind==='authoring'){
       setPrepared(null);setConfirmed(false);
       const result=commitDataPlan(mmos,prepared);
       imported.add(signature);
       const summary=Object.entries(result).map(([k,v])=>k+': '+v.length).join(', ');
       try{mmos.save.set({imported:[...imported]});}catch(e){setStatus('Создано: '+summary+'; отметка сохранения не записана: '+String(e));return;}
       setStatus('Создано через редактор: '+summary+'. Проверьте соответствующий раздел игры.\n'+(result.balanceNotes||[]).join('\n'));mmos.ui.toast('Контент создан','success');return;
     }
     const r=mmos.game.planContentPackImport(prepared.raw,{matchMode:'smart'});
     if(r?.errors)throw Error(JSON.stringify(r.errors));
     const issues=checkPlan(r?.plan,r?.preview,prepared.expected);
     if(issues.length)throw Error(issues.join('\n'));
     if(JSON.stringify(r.plan.guards)!==JSON.stringify(prepared.plan.guards)||JSON.stringify(r.preview)!==JSON.stringify(prepared.preview)){setPrepared(null);setConfirmed(false);throw Error('Мир изменился после предпросмотра. Проверьте набор ещё раз.');}
     const result=mmos.game.commitContentPackImport(r.plan,{applyMenuSettings:false});
     setPrepared(null);setConfirmed(false);
     if(!result||result.errors)throw Error('Импорт отклонён: '+JSON.stringify(result?.errors));
     imported.add(signature);
     const summary=Object.entries(result.catalogs||{}).filter(([,v])=>v.created.length).map(([k,v])=>k+': '+v.created.length).join(', ');
     try{mmos.save.set({imported:[...imported]});}catch(e){setStatus('Импорт выполнен ('+summary+'), но отметка в сохранении не записана: '+String(e));return;}
     setStatus('Импорт выполнен: '+summary+(mode==='abilities'?'. Способности доступны в редакторе.':'. Новые классы, подклассы и расы остаются черновиками до выпуска.'));
     mmos.ui.toast('Контент импортирован','success');
   });
   const field=(title,value,min,max,setter)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4}},title,h('input',{type:'number',min,max,step:1,value,onChange:change(setter),style:{width:125}}));
   const dropdown=(title,value,setter,options)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135}},title,h('select',{value,onChange:change(setter)},...options.map(([key,label])=>h('option',{key,value:key},label))));
   const clsDropdown=()=>dropdown(mode==='subclasses'?'Родительский класс':'Привязка к классу',classChoice,setClassChoice,[['all',mode==='subclasses'?'Выберите класс':'Все классы'],...classes.map(c=>[String(c.id),c.name+' (#'+c.id+')'])]);
   const ability=a=>h('li',{key:a.key},a.name+' · ур. '+a.minLevel+' · '+a.cooldown+' с · ресурс '+a.cost.resource+' · '+a.effects.map(e=>e.kind+(e.amount?' '+e.amount:e.dps?' '+e.dps+'/с':e.hps?' '+e.hps+'/с':'')).join(', '));
   const subclass=s=>h('div',{key:s.key,style:{paddingLeft:12}},h('strong',null,s.name+' — '+(roles[s.role]||s.role)),h('ul',null,...s.abilities.map(ability)));
   const summary=draft&&(
     mode==='classes'?h('div',null,h('strong',null,draft.rows.length+' классов · '+draft.rows.reduce((n,c)=>n+c.subclasses.length,0)+' подклассов · '+draft.rows.reduce((n,c)=>n+c.abilities.length+c.subclasses.reduce((m,s)=>m+s.abilities.length,0),0)+' способностей'),...draft.rows.map(c=>h('details',{key:c.key},h('summary',null,c.name+' — '+roles[c.role]+' / '+c.resource+(c.dualWield?' / Два оружия':'')),h('ul',null,...c.abilities.map(ability)),...c.subclasses.map(subclass)))):
     mode==='subclasses'?h('div',null,h('strong',null,draft.rows.length+' подклассов для '+linked?.name),...draft.rows.map(subclass)):
     mode==='abilities'?h('div',null,h('strong',null,draft.rows.length+' способностей · '+(linked?.name|| (wielder==='mob'?'Для мобов':'Все классы'))),h('ul',null,...draft.rows.map(ability))):
     mode==='races'?h('div',null,h('strong',null,draft.rows.length+' рас'),...draft.rows.map(r=>h('p',{key:r.key},r.name+' · '+r.effects.map(e=>e.stat+' +'+e.amount).join(', ')))):
     h('div',null,h('strong',null,draft.rows.length+' записей'),...draft.rows.map(r=>h('details',{key:r.key},h('summary',null,r.name),mode==='symbols'&&h('svg',{viewBox:'0 0 100 100',width:80,height:80,style:{background:'#eeeeee'}},...r.patch.prims.map((p,j)=>h(p.k==='c'?'circle':p.k==='g'?'polygon':'polyline',{key:j,...(p.k==='c'?{cx:p.x,cy:p.y,r:p.r}:{points:p.pts.join(' ')}),fill:p.f?(p.c||'#333333'):'none',stroke:p.c||'#333333',strokeWidth:p.w||3}))),h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify({...r.patch,...r.extra},null,2)))))
   );
   return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},...tabs.map(([key,label])=>h('button',{key,onClick:()=>go(key),disabled:key===mode||busy},label))),
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Количество',count,1,mode==='classes'?6:mode==='subclasses'?4:mode==='abilities'?24:mode==='races'?8:mode==='gearSets'?6:20,setCount),field('Зерно генерации (Seed)',seed,0,4294967295,setSeed),h('button',{onClick:()=>{setSeed((Math.imul(o.seed,1664525)+1013904223)>>>0);reset();}},'Новое зерно')),
     mode==='classes'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Подклассов на класс',subs,0,4,setSubs),dropdown('Два оружия',dualMode,setDualMode,[['auto','По архетипу'],['all','Все совместимые классы ближнего боя'],['off','Отключить']]),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способностей')),
     mode==='subclasses'&&h('div',null,clsDropdown(),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способности')),
     mode==='abilities'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},dropdown('Кто использует',wielder,setWielder,[['player','Игроки'],['mob','Мобы']]),wielder==='player'&&clsDropdown(),wielder==='player'&&dropdown('Роль / тип способностей',abilityRole,setRole,linked?.availableRoles?.length?linked.availableRoles.map(r=>[r,roles[r]||r]):Object.entries(roles)),!linked&&dropdown('Стиль атаки',style,setStyle,[['melee','Ближний бой'],['ranged','Дальний бой'],['magic','Магия']]),field('Уровень от',minLevel,1,60,setMinLevel),field('Уровень до',maxLevel,1,60,setMaxLevel)),
     mode==='races'&&h('div',null,clsDropdown(),h('p',null,'Расы нейтральные, с небольшими расовыми бонусами и встроенной внешностью.')),
     isData&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},!['titles','reputations','mobs','symbols'].includes(mode)&&field(mode==='achievements'?'Базовый порог':'Уровень',dataLevel,1,60,setDataLevel),['items','gearSets','professions'].includes(mode)&&field('Уровень до',dataLevelMax,1,60,setDataLevelMax),['items','gearSets'].includes(mode)&&dropdown('Редкость экипировки',quality,setQuality,[['auto','Авто'],['0','Обычная'],['1','Необычная'],['2','Редкая'],['3','Эпическая'],['4','Легендарная']]),...dataControls(mmos.state.sim,mode,opt).map(control=>{
       const value=control.key==='style'?style:control.key==='kind'?dataKind:refs[control.key]||'none';
       const setter=control.key==='style'?setStyle:control.key==='kind'?v=>{setDataKind(v);setRefs({});}:v=>setRefs(old=>({...old,[control.key]:v,...(mode==='quests'&&control.key==='a'?{b:'none'}:mode==='items'&&control.key==='a'?{c:'none'}:{})}));
       return h('label',{key:control.key,style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135,maxWidth:'100%'}},control.label,h('select',{value,onChange:change(setter)},...control.options.map(([k,label])=>h('option',{key:k,value:k},label))));
     })),
     isData&&h('p',null,'Создаются только новые записи через редактор MMOS. Символы создаются отдельно; модели и размещение на карте не меняются. Запись выполняется поэтапно; при ошибке мод попробует удалить только созданные записи. Используйте копию сохранения.'),
     h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h('button',{onClick:generate,disabled:busy||mode==='subclasses'&&!linked},'Сгенерировать'),h('button',{onClick:validate,disabled:busy||!validDraft()},'Проверить в игре')),
     imported.has(signature)&&h('p',null,'Этот набор уже импортирован. Измените seed или параметры.'),
     summary,
     prepared&&h('div',{style:{border:'1px solid currentColor',padding:10}},h('strong',null,prepared.kind==='authoring'?'План записи через редактор':'План игры'),...(prepared.notes||[]).map((n,i)=>h('p',{key:'note-'+i},n)),...(prepared.preview?.catalogs||[]).map(c=>h('details',{key:c.catalog},h('summary',null,c.catalog+': '+(c.direct+c.dependencyOnly)+' новых, '+c.linked+' связанных'),h('ul',null,...c.entries.map((e,i)=>h('li',{key:i},e.name+' — '+e.outcome))))),
     h('label',null,h('input',{type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),' Я понимаю: создание сохранится в мире после удаления мода.'),
     h('button',{disabled:!confirmed||busy,onClick:commit},prepared.kind==='authoring'?'Создать в игре':'Импортировать')),
     status&&h('pre',{role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},status)
   );
 }
 dispose.push(mmos.ui.registerWindow({id:'generator',title:'Генератор контента',width:740,height:650,openByDefault:false,render:()=>h(Window)}));
 dispose.push(mmos.ui.registerToolbarButton({id:'generator',label:'Генератор',glyph:'✦',onClick:()=>mmos.ui.openWindow('generator')}));
 dispose.push(mmos.ui.registerGuideArticle({id:'generator-help',title:'Генератор контента',body:'Отдельные генераторы игрового контента. Выберите вкладку и существующие связи. Генерация, проверка и подтверждение выполняются отдельно. Карты и модели не изменяются. Используйте отдельное сохранение.'}));
}
export function deactivate(){for(const fn of dispose.splice(0).reverse())if(typeof fn==='function')fn();}
