import { generateClasses, normalize } from './generator.js';
import { prepareImport, checkPlan } from './pack.js';
let dispose=[];
export function activate(mmos) {
 const R=mmos.libs.React,h=R.createElement;
 let epoch=0, imported=new Set(), listeners=new Set();
 const read=()=>{const v=mmos.save.get();imported=new Set(Array.isArray(v?.imported)?v.imported:[]);};
 read();
 dispose.push(mmos.save.onLoad(value=>{epoch++;imported=new Set(Array.isArray(value?.imported)?value.imported:[]);for(const cb of listeners)cb();}));
 function Window(){
   const [count,setCount]=R.useState(6),[seed,setSeed]=R.useState(1),[subs,setSubs]=R.useState(2);
   const [draft,setDraft]=R.useState(null),[prepared,setPrepared]=R.useState(null),[status,setStatus]=R.useState(''),[confirmed,setConfirmed]=R.useState(false),[busy,setBusy]=R.useState(false);
   const busyRef=R.useRef(false);
   const reset=()=>{setDraft(null);setPrepared(null);setConfirmed(false);setStatus('');};
   R.useEffect(()=>{listeners.add(reset);return()=>listeners.delete(reset);},[]);
   const opt=normalize(count,seed,subs), signature=JSON.stringify(opt);
   const change=setter=>e=>{setter(e.target.value);reset();};
   const generate=()=>{reset();setDraft({rows:generateClasses(opt.count,opt.seed,opt.subclasses),opt,signature,epoch});};
   const safe=fn=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);try{fn();}catch(e){setStatus(String(e?.message||e));mmos.log.warn(e);}finally{busyRef.current=false;setBusy(false);}};
   const validDraft=()=>draft&&draft.epoch===epoch&&draft.signature===signature&&!imported.has(signature);
   const validate=()=>safe(()=>{
     setPrepared(null);setConfirmed(false);
     if(!validDraft())throw Error('Сгенерируйте новый набор. Этот набор уже импортирован или мир изменился.');
     const p=prepareImport(mmos,draft.rows,draft.opt);
     setPrepared({...p,epoch,signature});setStatus('План проверен игровым импортёром. Проверьте перечень и подтвердите импорт.');
   });
   const commit=()=>safe(()=>{
     if(!confirmed||!validDraft()||!prepared||prepared.epoch!==epoch||prepared.signature!==signature)throw Error('План устарел. Повторите проверку.');
     // Re-plan against current registries but never silently accept changed content.
     const r=mmos.game.planContentPackImport(prepared.raw,{matchMode:'smart'});
     if(r?.errors)throw Error(JSON.stringify(r.errors));
     const issues=checkPlan(r?.plan,r?.preview,prepared.expected);
     if(issues.length)throw Error(issues.join('\n'));
     if(JSON.stringify(r.plan.guards)!==JSON.stringify(prepared.plan.guards)||JSON.stringify(r.preview)!==JSON.stringify(prepared.preview)){setPrepared(null);setConfirmed(false);throw Error('Мир изменился после предпросмотра. Проверьте набор ещё раз.');}
     const result=mmos.game.commitContentPackImport(r.plan,{applyMenuSettings:false});
     setPrepared(null);setConfirmed(false);
     if(!result||result.errors)throw Error('Импорт отклонён: '+JSON.stringify(result?.errors));
     imported.add(signature);
     const summary=Object.entries(result.catalogs||{}).map(([k,v])=>k+': '+v.created.length).join(', ');
     try{mmos.save.set({imported:[...imported]});}catch(e){setStatus('Импорт выполнен ('+summary+'), но отметка в сохранении не записана: '+String(e));return;}
     setStatus('Импорт выполнен: '+summary+'. Классы и подклассы оставлены черновиками. Выпустите их через меню игры.');
     mmos.ui.toast('Контент импортирован','success');
   });
   const field=(title,value,min,max,setter)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4}},title,h('input',{type:'number',min,max,step:1,value,onChange:change(setter),style:{width:125}}));
   const ability=a=>h('li',{key:a.key},a.name+' · ур. '+a.minLevel+' · '+a.cooldown+' с · ресурс '+a.cost.resource+' · '+a.effects.map(e=>e.kind+(e.amount?' '+e.amount:e.dps?' '+e.dps+'/с':e.hps?' '+e.hps+'/с':'')).join(', '));
   const roles={tank:'Танк',damage:'Урон',healer:'Лечение'};
   return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Классы',count,1,6,setCount),field('Подклассы',subs,2,4,setSubs),field('Seed',seed,0,4294967295,setSeed)),
     h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h('button',{onClick:generate,disabled:busy},'Сгенерировать'),h('button',{onClick:validate,disabled:busy||!validDraft()},'Проверить в игре')),
     imported.has(signature)&&h('p',null,'Этот набор уже импортирован в текущий мир. Измените seed или параметры.'),
     h('p',null,'Новые классы и подклассы создаются невыпущенными. Никаких изменений мира до подтверждения.'),
     draft&&h('div',null,h('strong',null,draft.rows.length+' классов · '+draft.rows.reduce((n,c)=>n+c.subclasses.length,0)+' подклассов · '+draft.rows.reduce((n,c)=>n+c.abilities.length+c.subclasses.length,0)+' способностей'),
     ...draft.rows.map(c=>h('details',{key:c.key},h('summary',null,c.name+' — '+roles[c.role]+' / '+c.resource),h('ul',null,...c.abilities.map(ability)),...c.subclasses.map(s=>h('div',{key:s.key,style:{paddingLeft:12}},h('strong',null,s.name),h('ul',null,...s.abilities.map(ability))))))),
     prepared&&h('div',{style:{border:'1px solid currentColor',padding:10}},h('strong',null,'План игры'),...prepared.preview.catalogs.map(c=>h('details',{key:c.catalog},h('summary',null,c.catalog+': '+(c.direct+c.dependencyOnly)+' новых, '+c.linked+' связанных'),h('ul',null,...c.entries.map((e,i)=>h('li',{key:i},e.name+' — '+e.outcome))))),
     h('label',null,h('input',{type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),' Я понимаю: импорт сохранится в мире после удаления мода.'),
     h('button',{disabled:!confirmed||busy,onClick:commit},'Импортировать')),
     status&&h('pre',{role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},status)
   );
 }
 dispose.push(mmos.ui.registerWindow({id:'generator',title:'Генератор контента',width:680,height:600,openByDefault:false,render:()=>h(Window)}));
 dispose.push(mmos.ui.registerToolbarButton({id:'generator',label:'Генератор',glyph:'✦',onClick:()=>mmos.ui.openWindow('generator')}));
 dispose.push(mmos.ui.registerGuideArticle({id:'generator-help',title:'Генератор контента',body:'Выберите seed, число классов и подклассов. Сгенерируйте, проверьте план и подтвердите импорт. Классы импортируются черновиками. Сначала используйте отдельное сохранение.'}));
}
export function deactivate(){for(const fn of dispose.splice(0).reverse())if(typeof fn==='function')fn();}
