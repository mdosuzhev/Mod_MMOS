import {baseRequirements,baseMissing,requirementsFor,optionRequirements,missingResearch,requireResearch,researchLabel,unlockSignature,researchSignature,defaultsForResearch} from './research.js';
import {brandIcon,brandGlyph} from './brand.js';
import {installLaunchers} from './toolbar.js';
import {buildSpatialDraft,prepareSpatial,commitSpatial,editorTarget} from './worldgen.js';
import {readGearCurve} from './balance.js';
import {difficulties,difficultyName,dungeonBalanceSummary} from './dungeonBalance.js';
import {mobBodyLabels,mobSizeScale,itemFxLabels,weaponFx} from './appearance.js';
import { normalize } from './generator.js';
import { nativeRows, levelRows, previousCount } from './batch.js';
import { dataTabs, dataControls, defaultKind, generateData, definitions, giverList } from './data.js';
import { prepareDataPlan, prepareBatchPlan, commitDataPlan, repairableGear, prepareGearRepair, commitGearRepair } from './authoring.js';
let dispose=[];
export function activate(mmos) {
 const R=mmos.libs.React,h=R.createElement;
 let epoch=0, imported=new Set(), listeners=new Set(), editorListeners=new Set(), requestedEditor=null;
 const read=()=>{const v=mmos.save.get();imported=new Set(Array.isArray(v?.imported)?v.imported:[]);};
 read();
 dispose.push(mmos.save.onLoad(value=>{epoch++;requestedEditor=null;imported=new Set(Array.isArray(value?.imported)?value.imported:[]);for(const cb of listeners)cb();}));
 const tabs=[['levelPack','Пакет уровней'],['zone','Зоны'],['dungeon','Подземелья'],['raid','Рейды'],['arena','PvP-арены'],['balance','Баланс'],['classes','Классы'],['subclasses','Подклассы'],['abilities','Способности'],['races','Расы'],...dataTabs];
 const roles={tank:'Танк',damage:'Урон',healer:'Лечение',support:'Поддержка'};
 const bounded=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Math.trunc(Number(n)))):fallback;
 function Window(){
   const [mode,setMode]=R.useState(()=>requestedEditor?.kind||'classes'),[count,setCount]=R.useState(()=>requestedEditor?1:6),[seed,setSeed]=R.useState(1),[subs,setSubs]=R.useState(2);
   const [dualMode,setDualMode]=R.useState('auto'),[autoAbilities,setAutoAbilities]=R.useState(()=>defaultsForResearch(mmos.state.sim,'classes').autoAbilities);
   const [classChoice,setClassChoice]=R.useState('all'),[wielder,setWielder]=R.useState('player'),[role,setRole]=R.useState('damage'),[style,setStyle]=R.useState('magic');
   const [minLevel,setMinLevel]=R.useState(1),[maxLevel,setMaxLevel]=R.useState(10);
   const [dataLevel,setDataLevel]=R.useState(()=>requestedEditor?.level||1),[dataLevelMax,setDataLevelMax]=R.useState(()=>requestedEditor?Math.min(60,requestedEditor.level+4):1),[quality,setQuality]=R.useState('auto'),[dataKind,setDataKind]=R.useState('default'),[refs,setRefs]=R.useState({});
   const [draft,setDraft]=R.useState(null),[prepared,setPrepared]=R.useState(null),[status,setStatus]=R.useState(''),[confirmed,setConfirmed]=R.useState(false),[busy,setBusy]=R.useState(false);
   const [repairIds,setRepairIds]=R.useState([]),[installCurve,setInstallCurve]=R.useState(false);
   const [zoneSize,setZoneSize]=R.useState(24),[zonePvp,setZonePvp]=R.useState(false),[spatialRaw,setSpatialRaw]=R.useState('');
   const [editorContext,setEditorContext]=R.useState(()=>requestedEditor);
   const [difficulty,setDifficulty]=R.useState('normal'),[lootPercent,setLootPercent]=R.useState(100),[liveReadout,setLiveReadout]=R.useState(null);
   const busyRef=R.useRef(false);
   const [,setResearchRevision]=R.useState(0);
   const reset=()=>{setDraft(null);setPrepared(null);setConfirmed(false);setStatus('');setSpatialRaw('');};
   R.useEffect(()=>{
    // Store snapshots and the research event refresh without closing the window.
    // Avoid re-rendering every simulation tick: only unlock/key transitions matter.
    let last=researchSignature(mmos.state.sim),unlocks=unlockSignature(mmos.state.sim);
    const refresh=()=>{
     const now=researchSignature(mmos.state.sim),nextUnlocks=unlockSignature(mmos.state.sim);
     if(now===last)return;last=now;
     if(unlocks!==nextUnlocks){unlocks=nextUnlocks;reset();}
     setResearchRevision(n=>n+1);
    };
    const loaded=()=>{setEditorContext(null);reset();setRepairIds([]);setInstallCurve(false);setAutoAbilities(defaultsForResearch(mmos.state.sim,'classes').autoAbilities);last=researchSignature(mmos.state.sim);unlocks=unlockSignature(mmos.state.sim);setResearchRevision(n=>n+1);};
    const launch=target=>{setEditorContext(target);if(target){setMode(target.kind);setCount(1);setDataLevel(target.level);setDataLevelMax(Math.min(60,target.level+4));}reset();};
    listeners.add(loaded);editorListeners.add(launch);
    const offStore=mmos.state.store?.subscribe?.(refresh),offEvent=mmos.events?.on?.('research',refresh);
    refresh();
    return()=>{listeners.delete(loaded);editorListeners.delete(launch);if(typeof offStore==='function')offStore();if(typeof offEvent==='function')offEvent();};
   },[]);
   R.useEffect(()=>{
    if(editorContext?.id==null){setLiveReadout(null);return;}
    let prior='';
    const refresh=()=>{
     const snap=(mmos.state.store?.getState?.()?.instances||[]).find(x=>x.id===editorContext.id);
     const value=snap?{name:snap.name,status:snap.status,ratings:snap.ratings,decor:snap.decorCount,loot:snap.lootValue,test:snap.lastTest}:null;
     const key=JSON.stringify(value);
     if(key!==prior){prior=key;setLiveReadout(value);}
    };
    refresh();
    const off=mmos.state.store?.subscribe?.(refresh);
    return ()=>{if(typeof off==='function')off();};
   },[editorContext?.id]);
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
   const go=next=>{if(next===mode)return;setEditorContext(null);setMode(next);setCount(next==='subclasses'?2:next==='races'||dataTabs.some(([k])=>k===next)?4:6);setClassChoice('all');const defaults=defaultsForResearch(mmos.state.sim,next);setDataKind(defaults.kind||defaultKind(next));setRefs(next==='mobs'?{a:defaults.mobAbility}:{});if(next==='classes'||next==='subclasses')setAutoAbilities(defaults.autoAbilities);if(next==='mobs')setStyle('random');else if(style==='random')setStyle('magic');if(next==='levelPack'){setDataLevel(1);setDataLevelMax(5);}if(['zone','dungeon','raid','arena'].includes(next)){setCount(1);setDataLevel(1);setDataLevelMax(5);setZonePvp(false);}if(next==='balance'){setDataLevel(1);setDataLevelMax(60);setRepairIds([]);setInstallCurve(false);}reset();};
   const sim=mmos.state.sim;
   const researchOpt=mode==='zone'?{pvp:zonePvp}:opt;
   const required= requirementsFor(mode,researchOpt),locked=baseMissing(sim,mode),missing=missingResearch(sim,required);
   const optionMissing=(key,value)=>missingResearch(sim,optionRequirements(mode,key,value,researchOpt));
   const techNames=keys=>keys.map(researchLabel).join(', ');
   const researchPanel=()=>h('div',{style:{border:'1px solid '+(missing.length?'#a16a38':'#a6a18a'),background:missing.length?'#f4e3cd':'#e5e9d8',borderRadius:5,padding:'9px 10px',color:'#3e382a'}},
    h('strong',null,missing.length?'🔒 Нужно исследование':'✓ Доступно для генерации'),
    required.length?h('div',{style:{display:'flex',flexWrap:'wrap',gap:5,marginTop:5}},...required.map(key=>{const off=missing.includes(key),active=off&&sim.research?.activeKey===key;return h('span',{key,style:{padding:'3px 6px',borderRadius:3,fontSize:12,background:off?'#ecd1b5':'#d7e2c6',color:off?'#834a22':'#375231'}},(off?(active?'⌛ ':'🔒 '):'✓ ')+researchLabel(key)+(active?' · изучается':''));})):h('div',{style:{fontSize:12,marginTop:4}},'Отдельное исследование не требуется.'),
    missing.length>0&&h('div',{style:{fontSize:12,marginTop:5}},'Откройте '+techNames(missing)+' в дереве исследований MMOS. Доступ обновится автоматически.'));
   const navigation=()=>h('div',{style:{display:'flex',flexDirection:'column',gap:9}},
    h('div',{style:{display:'flex',alignItems:'center',gap:10,padding:'2px 0 7px',borderBottom:'1px solid #aa9b78'}},h('div',{style:{position:'relative',width:48,height:48,flexShrink:0,borderRadius:6,background:'#17383b',color:'#ecd29a',display:'grid',placeItems:'center',fontSize:35}},brandGlyph,h('img',{src:brandIcon,width:48,height:48,alt:'',onError:e=>{e.currentTarget.style.display='none';},style:{borderRadius:6,position:'absolute',inset:0}})),h('div',null,h('strong',{style:{fontSize:17}},'Мастерская контента'),h('div',{style:{fontSize:12,opacity:.8}},'Доступно '+tabs.filter(([key])=>!baseMissing(sim,key).length).length+' из '+tabs.length+' генераторов'))),
    h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(122px,1fr))',gap:5}},...tabs.map(([key,label])=>{
     const need=baseRequirements(key),off=baseMissing(sim,key),active=key===mode;
     return h('button',{key,onClick:()=>go(key),disabled:busy,'aria-pressed':active,title:need.length?'Исследования: '+techNames(need)+(off.length?' · не открыты: '+techNames(off):''):'Без исследования',style:{minHeight:50,textAlign:'left',display:'flex',flexDirection:'column',justifyContent:'center',gap:3,padding:'6px 7px',borderRadius:4,border:active?'2px solid #a87b23':'1px solid '+(off.length?'#b5aea0':'#a99a78'),background:off.length?'#d8d4c8':active?'#e7d19a':'#eee5ce',color:off.length?'#645d50':'#3e3828',cursor:busy?'default':'pointer'}},
      h('strong',{style:{fontSize:12}},(off.length?'🔒 ':'')+label),
      h('span',{style:{fontSize:10,lineHeight:'1.2',opacity:.9}},off.length?(off.length>2?techNames(off.slice(0,2))+' +'+(off.length-2):techNames(off)):need.length?'✓ '+(need.length>2?techNames(need.slice(0,2))+' +'+(need.length-2):techNames(need)):'Без исследования'));
    })),researchPanel());
   const safe=fn=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);try{requireResearch(mmos.state.sim,mode,researchOpt);fn();}catch(e){setStatus(String(e?.message||e));mmos.log.warn(e);}finally{busyRef.current=false;setBusy(false);}};
   const builder=(o)=>()=>o.mode==='levelPack'?levelRows(mmos.state.sim,o):isData?generateData(mmos.state.sim,o.mode,o):nativeRows(mmos.state.sim,o.mode,o);
   const generate=()=>safe(()=>{
     reset();if(imported.has(signature)){setStatus('Этот набор уже импортирован. Измените seed или параметры.');return;}const effective={...opt,skipExisting:true,...(mode==='levelPack'?{}:{skip:previousCount(imported,opt)})};
     const rows=builder(effective)();
     if(!rows.length){setStatus('Новых записей нет: выбранное количество уже создано. Увеличьте количество или измените seed.');return;}
     setDraft({rows,opt:effective,signature,epoch});
   });
   const validDraft=()=>!missing.length&&draft&&draft.epoch===epoch&&draft.signature===signature&&!imported.has(signature);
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
   const dropdown=(title,value,setter,options,optionKey)=>h('label',{style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135}},title,h('select',{value,onChange:change(setter)},...options.map(([key,label])=>{const off=optionKey?optionMissing(optionKey,key):[];return h('option',{key,value:key,disabled:!!off.length},label+(off.length?' · 🔒 '+techNames(off):''));})));
   const clsDropdown=()=>dropdown(mode==='subclasses'?'Родительский класс':'Привязка к классу',classChoice,setClassChoice,[['all',mode==='subclasses'?'Выберите класс':'Все классы'],...classes.map(c=>[String(c.id),c.name+' (#'+c.id+')'])],'classId');
   const ability=a=>h('li',{key:a.key},a.name+' · ур. '+a.minLevel+' · '+a.cooldown+' с · ресурс '+a.cost.resource+' · '+a.effects.map(e=>e.kind+(e.amount?' '+e.amount:e.dps?' '+e.dps+'/с':e.hps?' '+e.hps+'/с':'')).join(', '));
   const subclass=s=>h('div',{key:s.key,style:{paddingLeft:12}},h('strong',null,s.name+' — '+(roles[s.role]||s.role)),h('ul',null,...s.abilities.map(ability)));
   const visibleRows=prepared?.calibrated||draft?.rows||[];
   const swatch=color=>Number.isInteger(color)?h('span',{style:{display:'inline-block',width:15,height:15,border:'1px solid currentColor',background:'#'+color.toString(16).padStart(6,'0'),verticalAlign:'middle',marginRight:5}}):null;
   const qualityLabel=q=>['Обычная (серая)','Необычная (зелёная)','Редкая (синяя)','Эпическая (фиолетовая)','Легендарная (оранжевая)'][q]||'';
   if(locked.length)return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},navigation());
   if(['zone','dungeon','raid','arena'].includes(mode)){
    const isPve=mode==='dungeon'||mode==='raid';
    const opt={kind:mode,seed:o.seed,count:editorContext?1:bounded(count,1,mode==='zone'?4:3,1),level:bounded(dataLevel,1,60,1),levelMax:Math.max(bounded(dataLevel,1,60,1),bounded(dataLevelMax,1,60,5)),zoneSize:bounded(zoneSize,12,60,24),pvp:mode==='zone'&&zonePvp,...(isPve?{difficulty,lootPercent:bounded(lootPercent,50,125,100)}:{})};
    const generateSpatial=()=>safe(()=>{reset();const target=editorContext?editorTarget(mmos):null;if(editorContext&&(!target||target.id!==editorContext.id))throw Error('Откройте генератор заново из нужного подземелья.');const d=buildSpatialDraft(mmos,opt);setDraft({spatial:d,epoch,target});setStatus('План построен без записи в мир.');});
    const validateSpatial=()=>safe(()=>{setPrepared(null);setConfirmed(false);if(!draft?.spatial||draft.epoch!==epoch)throw Error('Сгенерируйте план заново.');const p=prepareSpatial(mmos,draft.spatial,draft.target);setPrepared({...p,epoch,kind:'spatial'});setSpatialRaw(p.raw||'');setStatus('Границы, геометрия и связи проверены'+(p.raw?' штатным планировщиком импорта.':'.'));});
    const createSpatial=()=>safe(()=>{if(!prepared||prepared.kind!=='spatial'||prepared.epoch!==epoch||!confirmed)throw Error('Повторите проверку и подтверждение.');const p=prepared;setPrepared(null);setConfirmed(false);const result=commitSpatial(mmos,p);setSpatialRaw(result.raw||'');setStatus('Подтверждено: '+result.count+'. '+result.notes);mmos.ui.toast(result.kind==='zone'?'Зоны созданы':result.kind==='arena'?'Арены созданы':result.applied?'Подземелье обновлено':'Шаблоны проверены', 'success');});
    const mini=(row)=>{
     const children=[],palette={0:'#24282b',1:'#879a74',7:'#b3a68a',8:'#56535d'};
     if(row.kind==='zone'){
      const {rect}=row,marks=[...row.camps.map(p=>({...p,c:'#b43532'})),...row.nodes.map(p=>({...p,c:'#389c54'})),{...row.settlement,c:'#e6c068'}];
      children.push(h('rect',{key:'land',x:0,y:0,width:rect.w,height:rect.h,fill:'#89996e',stroke:'#32452d',strokeWidth:.35}));
      marks.forEach((p,i)=>children.push(h('circle',{key:i,cx:p.x-rect.x,cy:p.y-rect.y,r:.7,fill:p.c,stroke:'#222',strokeWidth:.15})));
      return h('svg',{viewBox:'0 0 '+rect.w+' '+rect.h,width:240,height:200,style:{background:'#eee'}},...children);
     }
     const b=row.blueprint;
     for(let y=0;y<b.height;y++)for(let x=0;x<b.width;){const k=b.ground[y*b.width+x];let end=x+1;while(end<b.width&&b.ground[y*b.width+end]===k)end++;children.push(h('rect',{key:y+'-'+x,x,y,width:end-x,height:1,fill:palette[k]||'#b0b0b0'}));x=end;}
     for(const [i,d] of (b.decor||[]).entries())children.push(h('rect',{key:'d'+i,x:d.x+.27,y:d.y+.27,width:.46,height:.46,rx:.1,fill:'#547950',stroke:'#c4d2a2',strokeWidth:.12}));
     const marks=row.kind==='arena'?row.spawns.map((p,i)=>({...p,c:i?'#df6e57':'#63a9ec',label:String(i+1)})):[{...b.entrance,c:'#4ba86e',label:'В'},...b.spawners.map(p=>({...p,c:p.isBoss?'#bd5bd2':p.champion?'#e7a336':'#c95b45',label:p.isBoss?'Б':p.champion?'Э':''})),{...b.exit,c:'#e5bf63',label:'X'}];
     marks.forEach((p,i)=>{children.push(h('circle',{key:'m'+i,cx:p.x+.5,cy:p.y+.5,r:row.kind==='raid'?1.1:.7,fill:p.c,stroke:'#222',strokeWidth:.12}));if(p.label)children.push(h('text',{key:'t'+i,x:p.x+.5,y:p.y+.83,fontSize:row.kind==='raid'?1.4:1,textAnchor:'middle',fill:'#fff'},p.label));});
     return h('svg',{viewBox:'0 0 '+b.width+' '+b.height,width:240,height:220},...children);
    };
    const balancePreview=row=>{
     const b=dungeonBalanceSummary(row,definitions(sim,'items'),draft.spatial.opt);
     return h('div',{style:{border:'1px solid #aa9b78',padding:8,background:'#eee5ce',marginBottom:8}},
      h('strong',null,difficultyName(draft.spatial.opt.difficulty)),
      h('div',null,'Украшения: '+b.decor+' · противники: '+b.mobs+' ('+b.elites+' элитных, '+b.bosses+' боссов)'),
      h('div',null,'Оценочный запас здоровья: '+b.healthBudget+' обычных мобов соответствующих уровней'),
      h('div',null,'Ожидаемая добыча ≈ '+b.estimatedLoot+' / '+b.lootBudget+' золота по '+(b.lootRefSource==='native'?'ориентиру игры для имеющихся инстансов':'предварительному ориентиру')+(b.lootPriceSource==='native'?' · цены сверены с игрой':'')+(b.fallbackPrices?' (часть цен оценочная)':'')),
      h('small',null,'Цель: больше веселья и умеренная сложность. Это расчётные параметры, реальные рейтинги зависят от игры и тестовых забегов.'));
    };
    const nativeReadout=liveReadout&&editorContext&&isPve?h('div',{style:{border:'1px solid #a6a18a',background:'#e5e9d8',padding:9}},
     h('strong',null,'Данные игры: '+liveReadout.name),
     liveReadout.ratings&&h('div',null,'Веселье: '+liveReadout.ratings.fun+' · сложность: '+liveReadout.ratings.challenge+' · смертоносность: '+liveReadout.ratings.lethality),
     h('div',null,'Декор: '+(liveReadout.decor??'—')+(liveReadout.loot?.ref>0?' · добыча: '+liveReadout.loot.gold+'g / ориентир '+liveReadout.loot.ref+'g':'')),
     liveReadout.test&&h('div',null,'Последний тест: '+liveReadout.test.result+' · '+Math.round(liveReadout.test.durationSec)+' с · смертей '+liveReadout.test.deaths),
     h('small',null,'Целевой ориентир обычного подземелья: веселье 70–90, сложность 40–65, смертоносность 15–35. Проверьте тестовым забегом и при необходимости измените сложность.')
    ):null;
    const focus=p=>typeof mmos.game.focusWorld==='function'&&h('button',{onClick:()=>mmos.game.focusWorld(p.x,p.y)},'К точке');
    return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     navigation(),
     editorContext&&h('div',{style:{border:'1px solid #a87b23',padding:9,background:'#eee5ce'}},h('strong',null,'Редактирование: '+editorContext.name),h('p',null,'Будет заменён текущий закрытый инстанс: его планировка, лагеря, награды и параметры шаблона. Используйте копию сохранения.'),h('button',{onClick:()=>{setEditorContext(null);reset();}},'Создать отдельный шаблон')),
     nativeReadout,
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},isPve&&dropdown('Сложность',difficulty,setDifficulty,difficulties),isPve&&field('Добыча % от ориентира',lootPercent,50,125,setLootPercent),!editorContext&&field('Количество',count,1,mode==='zone'?4:3,setCount),field('Seed',seed,0,4294967295,setSeed),h('button',{onClick:()=>{setSeed((Math.imul(o.seed,1664525)+1013904223)>>>0);reset();}},'Новое зерно'),mode!=='arena'&&field('Уровень от',dataLevel,1,60,setDataLevel),mode!=='arena'&&field('Уровень до',dataLevelMax,1,60,setDataLevelMax),mode==='zone'&&field('Сторона зоны, клетки',zoneSize,12,60,setZoneSize)),
     isPve&&h('p',{style:{margin:'2px 0',fontSize:12}},'Декор: '+(mode==='raid'?'42':'24')+' украшения. Тематические наборы и элитные мобы добавляются после соответствующих исследований. '+(['townDecor','spookyTheme','dungeonDressing','mobChampions'].filter(k=>sim.unlocks?.[k]===true).map(researchLabel).join(', ')||'Доступны базовые украшения.')),
     mode==='zone'&&h('label',null,h('input',{type:'checkbox',checked:zonePvp,disabled:!!optionMissing('pvp',true).length&&!zonePvp,onChange:toggle(setZonePvp)}),' Открытый PvP в новых зонах'+(optionMissing('pvp',true).length?' · 🔒 PvP':'')),
     h('p',null,mode==='zone'?'Создаются только свободные прямоугольные зоны на материке. Лагеря, ресурсы и поселение предложены как точки для ручного размещения.':mode==='arena'?'Симметричная закрытая карта с двумя командами. Плейлист и запуск — вручную.':editorContext?'Связанные комнаты, коридоры, боссы и добыча. Нужен активный контент выбранного уровня. Применение заменяет текущий инстанс только после проверки и подтверждения.':'Связанные комнаты, коридоры, боссы и добыча. Нужен активный контент выбранного уровня. Порталы размещаются отдельно штатным инструментом.'),
     h('div',{style:{display:'flex',gap:10}},h('button',{disabled:busy||!!missing.length,onClick:generateSpatial},'Сгенерировать'),h('button',{disabled:busy||!!missing.length||!draft?.spatial,onClick:validateSpatial},'Проверить в игре')),
     ...(draft?.spatial?.rows||[]).map((row,i)=>h('details',{key:i,open:true},h('summary',null,row.name+(row.kind==='zone'?' · ур. '+row.minLevel+'–'+row.maxLevel:row.kind==='arena'?' · 2 команды':' · ур. '+row.minLevel+' · '+row.recommendedParty+' игроков')),
      h('div',{style:{display:'flex',gap:12,alignItems:'flex-start',flexWrap:'wrap'}},mini(row),row.kind==='zone'?h('div',null,h('p',null,'Границы: '+row.rect.x+', '+row.rect.y+' · '+row.rect.w+'×'+row.rect.h),h('p',null,'Поселение: '+row.settlement.x+', '+row.settlement.y,' ',focus(row.settlement)),h('strong',null,'Лагеря — '+row.camps.length),...row.camps.map((c,j)=>h('div',{key:'c'+j},c.name+' · ур. '+c.minLevel+'–'+c.maxLevel+' · '+c.x+', '+c.y,' ',focus(c))),h('strong',null,'Узлы — '+row.nodes.length),...row.nodes.map((n,j)=>h('div',{key:'g'+j},n.name+' · '+n.x+', '+n.y,' ',focus(n)))):h('div',null,h('p',null,row.blueprint.width+' × '+row.blueprint.height+' · '+row.wallTheme),row.kind==='arena'?h('p',null,'Две зеркальные точки появления.'):h('div',null,balancePreview(row),...row.blueprint.spawners.map(s=>h('div',{key:s.id},(s.isBoss?'Босс: ':s.champion?'Элита: ':'Мобы: ')+(definitions(mmos.state.sim,'mobs').find(m=>m.id===s.mobDefId)?.name||'#'+s.mobDefId)+' ×'+s.maxMobs+' · ур. '+s.minLevel+' · HP ×'+s.healthMult+' · добыча '+(s.dropTable.length?s.dropTable.map(d=>d.chance+'%').join(', '):'—')))))))),
     prepared?.kind==='spatial'&&h('div',{style:{border:'1px solid currentColor',padding:8}},h('label',null,h('input',{type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),prepared.target?' Подтверждаю замену содержимого «'+prepared.target.name+'».':' Подтверждаю создание новых зон/карт или импорт шаблонов.'),h('button',{disabled:!confirmed||busy||!!missing.length,onClick:createSpatial},prepared.target?'Применить к подземелью':'Создать в игре')),
     spatialRaw&&h('details',null,h('summary',null,'Проверенный JSON Content Pack (для ручного импорта при необходимости)'),h('textarea',{readOnly:true,value:spatialRaw,rows:6,style:{width:'100%'},onFocus:e=>e.target.select()})),
     status&&h('pre',{role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},status));
   }
   if(mode==='balance'){
    const lo=bounded(dataLevel,1,60,1),hi=Math.max(lo,bounded(dataLevelMax,1,60,60)),items=repairableGear(mmos.state.sim,lo,hi).sort((a,b)=>(a.minLevel||1)-(b.minLevel||1)||a.name.localeCompare(b.name));
    const curve=readGearCurve(mmos);
    const chosen=repairIds.filter(id=>items.some(i=>i.id===id));
    const select=ids=>{setRepairIds(ids);reset();};
    const planRepair=()=>safe(()=>{setPrepared(null);setConfirmed(false);const p=prepareGearRepair(mmos,chosen,installCurve);setPrepared({...p,epoch,kind:'repair'});setStatus('Проверьте выбранные предметы и настройки перед пересчётом.');});
    const applyRepair=()=>safe(()=>{if(!prepared||prepared.kind!=='repair'||prepared.epoch!==epoch||!confirmed)throw Error('Повторите проверку и подтверждение.');const p=prepared;setPrepared(null);setConfirmed(false);const notes=commitGearRepair(mmos,p);setStatus(notes.join('\n'));setRepairIds([]);setInstallCurve(false);mmos.ui.toast('Баланс пересчитан','success');});
    return h('div',{style:{padding:14,overflow:'auto',height:'100%',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:10}},
     navigation(),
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
     navigation(),
     h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},mode!=='levelPack'&&field('Количество',count,1,mode==='classes'?50:mode==='subclasses'?4:mode==='abilities'?24:mode==='races'?8:mode==='gearSets'?6:20,setCount),field('Зерно генерации (Seed)',seed,0,4294967295,setSeed),h('button',{onClick:()=>{setSeed((Math.imul(o.seed,1664525)+1013904223)>>>0);reset();}},'Новое зерно')),
     mode==='levelPack'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Уровень от',dataLevel,1,60,setDataLevel),field('Уровень до',dataLevelMax,1,60,setDataLevelMax),dropdown('Редкость экипировки',quality,setQuality,[['auto','Авто'],['0','Серая — обычная'],['1','Зелёная — необычная'],['2','Синяя — редкая'],['3','Фиолетовая — эпическая'],['4','Оранжевая — легендарная']]),dropdown('Выдающий задания',refs.giver||'auto',v=>setRefs(old=>({...old,giver:v})),[['auto','Автоматически'],['none','Без выдающего'],...giverList(mmos.state.sim).map(g=>[g.kind+':'+g.id,g.name])]),h('p',null,'Активные классы: '+classes.length+'. Пакет создаёт связанные определения, но не размещает лагеря, ресурсы и NPC.')),
     mode==='classes'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},field('Подклассов на класс',subs,0,4,setSubs),dropdown('Два оружия',dualMode,setDualMode,[['auto','По архетипу'],['all','Все совместимые классы ближнего боя'],['off','Отключить']]),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,disabled:!!optionMissing('autoAbilities',true).length&&!autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способностей'+(optionMissing('autoAbilities',true).length?' · 🔒 Способности':''))),
     mode==='subclasses'&&h('div',null,clsDropdown(),h('label',null,h('input',{type:'checkbox',checked:autoAbilities,disabled:!!optionMissing('autoAbilities',true).length&&!autoAbilities,onChange:toggle(setAutoAbilities)}),' Автогенерация способности'+(optionMissing('autoAbilities',true).length?' · 🔒 Способности':''))),
     mode==='abilities'&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},dropdown('Кто использует',wielder,setWielder,[['player','Игроки'],['mob','Мобы']],'wielder'),wielder==='player'&&clsDropdown(),wielder==='player'&&dropdown('Роль / тип способностей',abilityRole,setRole,linked?.availableRoles?.length?linked.availableRoles.map(r=>[r,roles[r]||r]):Object.entries(roles)),!linked&&dropdown('Стиль атаки',style,setStyle,[['melee','Ближний бой'],['ranged','Дальний бой'],['magic','Магия']]),field('Уровень от',minLevel,1,60,setMinLevel),field('Уровень до',maxLevel,1,60,setMaxLevel)),
     mode==='races'&&h('div',null,clsDropdown(),h('p',null,'Расы нейтральные, с небольшими расовыми бонусами и встроенной внешностью.')),
     isData&&h('div',{style:{display:'flex',gap:10,flexWrap:'wrap'}},!['titles','reputations','symbols'].includes(mode)&&field(mode==='achievements'?'Базовый порог':'Уровень',dataLevel,1,60,setDataLevel),['items','gearSets','professions'].includes(mode)&&field('Уровень до',dataLevelMax,1,60,setDataLevelMax),['items','gearSets'].includes(mode)&&dropdown('Редкость экипировки',quality,setQuality,[['auto','Авто'],['0','Серая — обычная'],['1','Зелёная — необычная'],['2','Синяя — редкая'],['3','Фиолетовая — эпическая'],['4','Оранжевая — легендарная']]),...dataControls(mmos.state.sim,mode,opt).map(control=>{
       const value=control.key==='style'?style:control.key==='kind'?dataKind:refs[control.key]||'none';
       const setter=control.key==='style'?setStyle:control.key==='kind'?v=>{setDataKind(v);setRefs({});}:v=>setRefs(old=>({...old,[control.key]:v,...(mode==='quests'&&control.key==='a'?{b:'none'}:mode==='items'&&control.key==='a'?{c:'none'}:{})}));
       return h('label',{key:control.key,style:{display:'inline-flex',flexDirection:'column',gap:4,minWidth:135,maxWidth:'100%'}},control.label,h('select',{value,onChange:change(setter)},...control.options.map(([k,label])=>{const off=optionMissing(control.key,k);return h('option',{key:k,value:k,disabled:!!off.length},label+(off.length?' · 🔒 '+techNames(off):''));})));
     })),
     h('p',null,'Создаются только новые записи через редактор MMOS. Внешность новых мобов и предметов подбирается автоматически; размещение на карте не меняется. Запись выполняется поэтапно; при ошибке мод попробует удалить только созданные записи. Используйте копию сохранения.'),
     h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h('button',{onClick:generate,disabled:busy||!!missing.length||mode==='subclasses'&&!linked},'Сгенерировать'),h('button',{onClick:validate,disabled:busy||!validDraft()},'Проверить в игре')),
     imported.has(signature)&&h('p',null,'Этот набор уже импортирован. Измените seed или параметры.'),
     summary,
     prepared&&h('div',{style:{border:'1px solid currentColor',padding:10}},h('strong',null,prepared.kind==='authoring'?'План записи через редактор':'План игры'),...(prepared.notes||[]).map((n,i)=>h('p',{key:'note-'+i},n)),...(prepared.preview?.catalogs||[]).map(c=>h('details',{key:c.catalog},h('summary',null,c.catalog+': '+(c.direct+c.dependencyOnly)+' новых, '+c.linked+' связанных'),h('ul',null,...c.entries.map((e,i)=>h('li',{key:i},e.name+' — '+e.outcome))))),
     h('label',null,h('input',{type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),' Я понимаю: создание сохранится в мире после удаления мода.'),
     h('button',{disabled:!confirmed||busy||!!missing.length,onClick:commit},prepared.kind==='authoring'?'Создать в игре':'Импортировать')),
     status&&h('pre',{role:'status',style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},status)
   );
 }
 dispose.push(mmos.ui.registerWindow({id:'generator',title:'Генератор контента',width:780,height:650,openByDefault:false,render:()=>h(Window)}));
 const openGenerator=(target=null)=>{requestedEditor=target;for(const cb of editorListeners)cb(target);mmos.ui.openWindow('generator');};
 dispose.push(mmos.ui.registerToolbarButton({id:'generator',label:'Генератор',glyph:brandGlyph,onClick:()=>openGenerator()}));
 dispose.push(installLaunchers(mmos,()=>{const t=editorTarget(mmos);if(t)openGenerator(t);else mmos.ui.toast('Не удалось определить редактируемое подземелье','error');}));
 dispose.push(mmos.ui.registerGuideArticle({id:'generator-help',title:'Генератор контента',body:'Отдельные генераторы игрового контента. Выберите плитку: требования отображаются сразу, доступ обновляется после исследований. Выберите существующие связи. Генерация, проверка и подтверждение выполняются отдельно. Карты и модели не изменяются. Используйте отдельное сохранение.'}));
}
export function deactivate(){for(const fn of dispose.splice(0).reverse())if(typeof fn==='function')fn();}
