import {readGearCurve} from './balance.js';
import {mobBodyLabels,mobSizeScale,itemFxLabels,weaponFx} from './appearance.js';
import { normalize } from './generator.js';
import { nativeRows, levelRows, previousCount } from './batch.js';
import { dataTabs, dataControls, defaultKind, generateData, definitions, giverList } from './data.js';
import { prepareDataPlan, prepareBatchPlan, commitDataPlan, repairableGear, prepareGearRepair, commitGearRepair } from './authoring.js';
let dispose=[];
export function activate(mmos) {
 const R=mmos.libs.React,h=R.createElement;
 let epoch=0, imported=new Set(), listeners=new Set();
 const read=()=>{const v=mmos.save.get();imported=new Set(Array.isArray(v?.imported)?v.imported:[]);};
 read();
 dispose.push(mmos.save.onLoad(value=>{epoch++;imported=new Set(Array.isArray(value?.imported)?value.imported:[]);for(const cb of listeners)cb();}));
 const tabs=[['levelPack','Пакет уровней'],['balance','Баланс'],['classes','Классы'],['subclasses','Подклассы'],['abilities','Способности'],['races','Расы'],...dataTabs];
 const roles={tank:'Танк',damage:'Урон',healer:'Лечение',support:'Поддержка'};
 const bounded=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.trunc(Number(n)))):fallback;
 function Window(){
   const [mode,setMode]=R.useState('classes'),[count,setCount]=R.useState(6),[seed,setSeed]=R.useState(1),[subs,setSubs]=R.useState(2);
   const [dualMode,setDualMode]=R.useState('auto'),[autoAbilities,setAutoAbilities]=R.useState(true);
   const [classChoice,setClassChoice]=R.useState('all'),[wielder,setWielder]=R.useState('player'),[role,setRole]=R.useState('damage'),[style,setStyle]=R.useState('magic');
   const [minLevel,setMinLevel]=R.useState(1),[maxLevel,setMaxLevel]=R.useState(10);
   const [dataLevel,setDataLevel]=R.useState(1),[dataLevelMax,setDataLevelMax]=R.useState(1),[quality,setQuality]=R.useState('auto'),[dataKind,setDataKind]=R.useState('default'),[refs,setRefs]=R.useState({});
   const [draft,setDraft]=R.useState(null),[prepared,setPrepared]=R.useState(null),[status,setStatus]=R.useState(''),[confirmed,setConfirmed]=R.useState(false),[busy,setBusy]=R.useState(false);
   const [repairIds,setRepairIds]=R.useState([]),[installCurve,setInstallCurve]=R.useState(false);
   const busyRef=R.useRef(false);
   const reset=()=>{setDraft(null);setPrepared(null);setConfirmed(false);setStatus('');};
   R.useEffect(()=>{const loaded=()=>{reset();setRepairIds([]);setInstallCurve(false);};listeners.add(loaded);return()=>listeners.delete(loaded);},[]);
   const isData=dataTabs.some(([key])=>key===mode);
   const classes=definitions(mmos.state.sim,'classes');
   const selected=classes.find(c=>String(c.id)===classChoice);
   const linked=(mode==='subclasses'||mode==='races'||(mode==='abilities'&&wielder==='player'))?selected:null;
   const o=normalize(count,seed,subs), abilityRole=linked?.availableRoles?.includes(role)?role:linked?.availableRoles?.[0]||role, abilityStyle=linked?.attackStyle||style;
   const common={version:6,mode,seed:o.seed};
   let opt;
   if(mode==='levelPack')opt={...common,level:bounded(dataLevel,1,60,1),levelMax:Math.max(bounded(dataLevel,1,60,1),bounded(dataLevelMax,1,60,5)),quality,giver:refs.giver||'auto'};
   else if(mode==='classes')opt={...o,...common,autoAbilities,dualMode};
   else if(mode==='subclasses')opt={...common,count:bounded(count,1,4,2),classId:linked?.id??null,autoAbilities,role:abilityRole,style:abilityStyle,color:linked?.color};
   else if(mode==='abilities')opt={...common,count:bounded(count,1,24,6),classId:linked?.id??null,wielder,role:abilityRole,style:abilityStyle,color:linked?.color,minLevel:bounded(minLevel,1,60,1),maxLevel:Math.max(bounded(minLevel,1,60,1),bounded(maxLevel,1,60,10))};
   else if(mode==='races')opt={...common,count:bounded(count,1,8,4),classId:linked?.id??null};
   else opt={...common,count:bounded(count,1,mode==='gearSets'?6:20,4),level:bounded(dataLevel,1,60,1),...(['items','gearSets','professions'].includes(mode)?{levelMax:Math.max(bounded(dataLevel,1,60,1),bounded(dataLevelMax,1,60,1))}:{}),...(['items','gearSets'].includes(mode)?{quality}:{}),kind:dataKind,style,...refs};
   const signature=JSON.stringify(opt);
   const change=setter=>e=>{setter(e.target.value);reset();};
   const toggle=setter=>e=>{setter(e.target.checked);reset();};
   const go=next=>{if(next===mode)return;setMode(next);setCount(next==='subclasses'?2:next==='races'||dataTabs.some(([k])=>k===next)?4:6);setClassChoice('all');setDataKind(defaultKind(next));setRefs(next==='mobs'?{a:'random'}:{});if(next==='mobs')setStyle('random');else if(style==='random')setStyle('magic');if(next==='levelPack'){setDataLevel(1);setDataLevelMax(5);}if(next==='balance'){setDataLevel(1);setDataLevelMax(60);setRepairIds([]);setInstallCurve(false);}reset();};
   const safe=fn=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);try{fn();}catch(e){setStatus(String(e?.message||e));mmos.log.warn(e);}finally{busyRef.current=false;setBusy(false);}};
   const builder=(o)=>()=>o.mode==='levelPack'?levelRows(mmos.state.sim,o):isData?generateData(mmos.state.sim,o.mode,o):nativeRows(mmos.state.sim,o.mode,o);
   const generate=()=>safe(()=>{
     reset();if(imported.has(signature)){setStatus('Этот набор уже импортирован. Измените seed или параметры.');return;}const effective={...opt,skipExisting:true,...(mode==='levelPack'?{}:{skip:previousCount(imported,opt)})};
     const rows=builder(effective)();
     if(!rows.length){setStatus('Новых записей нет: выбранное количество уже создано. Увеличьте количество или измените seed.');return;}
     setDraft({rows,opt:effective,signature,epoch});
   });
   const validDraft=()=>draft&&draft.epoch===epoch&&draft.signature===signature&&!imported.has(signature);
   const validate=()=>safe(()=>{
     setPrepared(null);setConfirmed(false);
     if(!validDraft())throw Error('Сгенерируйте новый набор. Этот набор уже импортирован или мир изменился.');
     const p=isData?prepareDataPlan(mmos,mode,draft.rows,draft.opt):prepareBatchPlan(mmos,draft.rows,builder(draft.opt),mode==='levelPack'?['Два контрольных комплекта на класс (при ширине диапазона достаточной для двух уровней), случайные предметы, зелья, профессии, мобы и связанные задания. Без размещения объектов на карте. Если нет города/NPC, задания останутся без выдающего.']:[]);
     setPrepared({...p,epoch,uiSignature:signature});setStatus('Параметры, ссылки и доступность API проверены. Запись после подтверждения.');
   });
   const commit=()=>safe(()=>{
     if(!confirmed||!validDraft()||!prepared||prepared.epoch!==epoch||prepared.uiSignature!==signature)throw Error('План устарел. Повторите проверку.');
     setPrepared(null);setConfirmed(false);
     const result=commitDataPlan(mmos,prepared);
     imported.add(signature);
     const summary=Object.entries(result).map(([k,v])=>k+': '+v.length).join(', ');
     try{mmos.save.set({imported:[...imported]});}catch(e){setStatus('Создано: '+summary+'; отметка сохранения не записана: '+String(e));return;}
     setStatus('Создано: '+summary+'. Проверьте разделы игры.\n'+(result.balanceNotes||[]).join('\n'));mmos.ui.toast('Контент создан','success');
   });
   const field=(title,value,min,max,setter)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4}},title,h('input',{type:'number',min,max,step:1,value,onChange:change(setter),style:{width:125}}));
   const dropdown=(title,value,setter,options)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135}},title,h('select',{value,onChange:change(setter)},...options.map(([key,label])=>h('option',{key,value:key},label))));
   const clsDropdown=()=>dropdown(mode==='subclasses'?'Родительский класс':'Привязка к классу',classChoice,setClassChoice,[['all',mode==='subclasses'?'Выберите класс':'Все классы'],...classes.map(c=>[String(c.id),c.name+' (#'+c.id+')'])]);
   const ability=a=>h('li',{key:a.key},a.name+' · ур. '+a.minLevel+' · '+a.cooldown+' с · ресурс '+a.cost.resource+' · '+a.effects.map(e=>e.kind+(e.amount?' '+e.amount:e.dps?' '+e.dps+'/с':e.hps?' '+e.hps+'/с':'')).join(', '));
   const subclass=s=>h('div',{key:s.key,style:{paddingLeft:12}},h('strong',null,s.name+' — '+(roles[s.role]||s.role)),h('ul',null,...s.abilities.map(ability)));
   const visibleRows=prepared?.calibrated||draft?.rows||[];
   const swatch=color=>Number.isInteger(color)?h('span',{style:{display:'inline-block',width:15,height:15,border:'1px solid currentColor',background:'#'+color.toString(16).padStart(6,'0'),verticalAlign:'middle',marginRight:5}}):null;
   const qualityLabel=q=>['Обычная (серая)','Необычная (зелёная)','Редкая (синяя)','Эпическая (фиолетовая)','Легендарная (оранжевая)'][q]||'';
   if(mode==='balance'){
    const lo=bounded(dataLevel,1,60,1),hi=Math.max(lo,bounded(dataLevelMax,1,60,60)),items=repairableGear(mmos.state.sim,lo,hi).sort((a,b)=>(a.minLevel||1)-(b.minLevel||1)||a.name.localeCompare(b.name));
    const curve=readGearCurve(mmos);
    const chosen=repairIds.filter(id=>items.some(i=>i.id===id));
    const select=ids=>{setRepairIds(ids);reset();};
    const planRepair=()=>safe(()=>{setPrepared(null);setConfirmed(false);const p=prepareGearRepair(mmos,chosen,installCurve);setPrepared({...p,epoch,kind:'repair'});setStatus('Проверьте выбранные предметы и настройки перед пересчётом.');});
    const applyRepair=()=>safe(()=>{if(!prepared||prepared.kind!=='repair'||prepared.epoch!==epoch||!confirmed)throw Error('Повторите проверку и подтверждение.');const p=prepared;setPrepared(null);setConfirmed(false);const notes=commitGearRepair(mmos,p);setStatus(notes.join('\n'));setRepairIds([]);setInstallCurve(false);mmos.ui.toast('Баланс пересчитан','success');});
    return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},...tabs.map(([key,label])=>h('button',{key,onClick:()=>go(key),disabled:key===mode||busy},label))),
     h('p',null,'Пересчёт характеристик уже существующих вещей по независимой цели. Не удаляет предметы, комплекты, рецепты и связи. Используйте копию сохранения.'),
     h('p',null,curve?.length?'В мире задана фиксированная кривая ('+curve.length+' точек).':curve===null?'Кривая мира недоступна для чтения.':'Кривая мира не задана: редактор оценивает предметы по соседним вещам.'),
     h('label',null,h('input',{type:'checkbox',checked:installCurve,disabled:busy||curve===null||typeof mmos.game.setGearCurve!=='function',onChange:e=>{setInstallCurve(e.target.checked);reset();}}),' Установить/заменить кривую всего мира: базовая сила предмета = уровень + 4 (уровни 1–60). Влияет на глобальные игровые оценки и требования к экипировке.'),
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Уровень от',dataLevel,1,60,v=>{setDataLevel(v);setRepairIds([]);}),field('Уровень до',dataLevelMax,1,60,v=>{setDataLevelMax(v);setRepairIds([]);}),h('button',{onClick:()=>select(items.map(i=>i.id)),disabled:busy||!items.length},'Выбрать все показанные'),h('button',{onClick:()=>select([]),disabled:busy},'Снять выбор')),
     h('strong',null,'Выбрано '+chosen.length+' из '+items.length),
     h('div',{style:{maxHeight:255,overflow:'auto',border:'1px solid currentColor',padding:6}},...items.map(i=>h('label',{key:i.id,style:{display:'block',padding:3}},h('input',{type:'checkbox',disabled:busy,checked:chosen.includes(i.id),onChange:e=>select(e.target.checked?[...chosen,i.id]:chosen.filter(id=>id!==i.id))}),i.name+' · ур. '+(i.minLevel||1)+' · '+qualityLabel(i.quality)+' (#'+i.id+')'))),
     h('p',null,'Покупные токены, отключённые пакеты, масштабируемые вещи и версии сложности исключены. Выбранные вручную активные вещи могут относиться и к оригинальному контенту.'),
     h('button',{onClick:planRepair,disabled:busy||(!chosen.length&&!installCurve)},'Проверить баланс'),
     prepared?.kind==='repair'&&h('div',{style:{border:'1px solid currentColor',padding:8}},h('strong',null,'План: '+prepared.entries.length+' предметов'+(prepared.installCurve?' + замена кривой мира':'')),prepared.installCurve&&h('p',null,'При фиксированной кривой точная цель редкости уточняется штатной шкалой после её установки.'),...prepared.entries.map(e=>h('div',{key:e.id},e.item.name+': '+e.score.toFixed(2)+' → ≈'+e.target.toFixed(2))),
      h('label',{style:{display:'block'}},h('input',{type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),' Подтверждаю изменение выбранных вещей'+(prepared.installCurve?' и кривой всего мира':'')+'.'),
      h('button',{disabled:!confirmed||busy,onClick:applyRepair},'Применить баланс')),
     status&&h('pre',{role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},status));
   }
   const effectLabel=fx=>fx?' · '+(itemFxLabels[fx.kind]||fx.kind):'';
   const gearInfo=(p,look)=>p.kind==='gear'?' · ур. '+p.minLevel+' · '+qualityLabel(p.quality)+effectLabel(look?look.fx:weaponFx(p)):'';
   const appearance=r=>r.patch?.body?h('div',null,swatch(r.patch.color),'Внешность: '+(mobBodyLabels[r.patch.body]||r.patch.body)+' · размер ×'+(r.extra?.sizeScale??mobSizeScale(r.name,r.patch.body)).toFixed(2)+' от стандартного'):r.extra?.pieces?h('ul',null,...r.extra.pieces.map((p,i)=>{const look=r.extra.pieceLooks?.[i];return h('li',{key:i},look&&swatch(look.color),p.name+gearInfo(p,look));})):r.extra?.itemLook||r.patch.kind==='gear'?h('div',null,r.extra?.itemLook&&swatch(r.extra.itemLook.color),r.extra?.itemLook?.model?'Подобрана модель предмета':'Предмет',gearInfo(r.patch,r.extra?.itemLook)):null;
   const nested=visibleRows.reduce((n,r)=>n+(r.extra?.pieces?.length||0)+(r.extra?.gather?2:0)+(r.extra?.recipes?.length||0)+(r.extra?.recipe?1:0),0);
   const summary=draft&&h('div',null,h('strong',null,visibleRows.length+' основных записей'+(nested?' + '+nested+' вложенных':'')+' · '+Object.entries(visibleRows.reduce((a,r)=>(a[r.catalog||mode]=(a[r.catalog||mode]||0)+1,a),{})).map(([k,v])=>(tabs.find(t=>t[0]===k)?.[1]||k)+': '+v).join(' · ')),
      ...visibleRows.map(r=>h('details',{key:r.key},h('summary',null,r.name),appearance(r),r.patch?.prims&&h('svg',{viewBox:'0 0 24 24',width:80,height:80,style:{background:'#eeeeee'}},...r.patch.prims.map((p,j)=>h(p.k==='c'?'circle':p.k==='g'?'polygon':'polyline',{key:j,...(p.k==='c'?{cx:p.x,cy:p.y,r:p.r}:{points:p.pts.join(' ')}),fill:p.f?(p.c||'#333333'):'none',stroke:p.c||'#333333',strokeWidth:p.w??1}))),h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify({...r.patch,...r.extra},null,2)))));
   return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},...tabs.map(([key,label])=>h('button',{key,onClick:()=>go(key),disabled:key===mode||busy},label))),
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},mode!=='levelPack'&&field('Количество',count,1,mode==='classes'?50:mode==='subclasses'?4:mode==='abilities'?24:mode==='races'?8:mode==='gearSets'?6:20,setCount),field('Зерно генерации (Seed)',seed,0,4294967295,setSeed),h('button',{onClick:()=>{setSeed((Math.imul(o.seed,1664525)+1013904223)>>>0);reset();}},'Новое зерно')),
     mode==='levelPack'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Уровень от',dataLevel,1,60,setDataLevel),field('Уровень до',dataLevelMax,1,60,setDataLevelMax),dropdown('Редкость экипировки',quality,setQuality,[['auto','Авто'],['0','Серая — обычная'],['1','Зелёная — необычная'],['2','Синяя — редкая'],['3','Фиолетовая — эпическая'],['4','Оранжевая — легендарная']]),dropdown('Выдающий задания',refs.giver||'auto',v=>setRefs(old=>({...old,giver:v})),[['auto','Автоматически'],['none','Без выдающего'],...giverList(mmos.state.sim).map(g=>[g.kind+':'+g.id,g.name])]),h('p',null,'Активные классы: '+classes.length+'. Пакет создаёт связанные определения, но не размещает лагеря, ресурсы и NPC.')),
     mode==='classes'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Подклассов на класс',subs,0,4,setSubs),dropdown('Два оружия',dualMode,setDualMode,[['auto','По архетипу'],['all','Все совместимые классы ближнего боя'],['off','Отключить']]),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способностей')),
     mode==='subclasses'&&h('div',null,clsDropdown(),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способности')),
     mode==='abilities'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},dropdown('Кто использует',wielder,setWielder,[['player','Игроки'],['mob','Мобы']]),wielder==='player'&&clsDropdown(),wielder==='player'&&dropdown('Роль / тип способностей',abilityRole,setRole,linked?.availableRoles?.length?linked.availableRoles.map(r=>[r,roles[r]||r]):Object.entries(roles)),!linked&&dropdown('Стиль атаки',style,setStyle,[['melee','Ближний бой'],['ranged','Дальний бой'],['magic','Магия']]),field('Уровень от',minLevel,1,60,setMinLevel),field('Уровень до',maxLevel,1,60,setMaxLevel)),
     mode==='races'&&h('div',null,clsDropdown(),h('p',null,'Расы нейтральные, с небольшими расовыми бонусами и встроенной внешностью.')),
     isData&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},!['titles','reputations','symbols'].includes(mode)&&field(mode==='achievements'?'Базовый порог':'Уровень',dataLevel,1,60,setDataLevel),['items','gearSets','professions'].includes(mode)&&field('Уровень до',dataLevelMax,1,60,setDataLevelMax),['items','gearSets'].includes(mode)&&dropdown('Редкость экипировки',quality,setQuality,[['auto','Авто'],['0','Серая — обычная'],['1','Зелёная — необычная'],['2','Синяя — редкая'],['3','Фиолетовая — эпическая'],['4','Оранжевая — легендарная']]),...dataControls(mmos.state.sim,mode,opt).map(control=>{
       const value=control.key==='style'?style:control.key==='kind'?dataKind:refs[control.key]||'none';
       const setter=control.key==='style'?setStyle:control.key==='kind'?v=>{setDataKind(v);setRefs({});}:v=>setRefs(old=>({...old,[control.key]:v,...(mode==='quests'&&control.key==='a'?{b:'none'}:mode==='items'&&control.key==='a'?{c:'none'}:{})}));
       return h('label',{key:control.key,style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135,maxWidth:'100%'}},control.label,h('select',{value,onChange:change(setter)},...control.options.map(([k,label])=>h('option',{key:k,value:k},label))));
     })),
     h('p',null,'Создаются только новые записи через редактор MMOS. Внешность новых мобов и предметов подбирается автоматически; размещение на карте не меняется. Запись выполняется поэтапно; при ошибке мод попробует удалить только созданные записи. Используйте копию сохранения.'),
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
