// Adapt to the running game's own exporter. Never write directly to sim registries.
const clone=x=>JSON.parse(JSON.stringify(x));
const ref=(catalog,key)=>({catalog,key});
const arr=x=>Array.isArray(x)?x:[];
const ordered=x=>Array.isArray(x)?x.map(ordered):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const has=(x,key)=>Object.prototype.hasOwnProperty.call(x,key);
const fail=msg=>{throw new Error(msg);};
const fmt=x=>JSON.stringify(x,null,2);
function layout(row) {
 if(!row||typeof row.key!=='string')fail('Экспорт не содержит ключ записи Content Pack.');
 if(typeof row.name==='string')return null;
 const fields=Object.keys(row).filter(k=>row[k]&&typeof row[k]==='object'&&typeof row[k].name==='string');
 if(fields.length!==1)fail('Неизвестный формат записи Content Pack.');
 return fields[0];
}
function wrap(key,data,field){return field?{key,dependencyOnly:false,[field]:data}:{key,dependencyOnly:false,...data};}
function body(row){const f=layout(row);return f?row[f]:row;}
function registry(sim) {
 return {classes:arr(sim.classes?.defs),subclasses:arr(sim.classes?.subclasses),abilities:arr(sim.abilities?.defs),weaponTypes:arr(sim.classes?.weaponTypes),roles:arr(sim.classes?.roles)};
}
function exported(mmos, src) {
 const catalogs=['classes','subclasses','abilities'].map(catalog=>({catalog,ids:src[catalog].slice(0,24).map(d=>d.id)})).filter(c=>c.ids.length);
 if(!src.classes.length||!src.abilities.length)fail('Нужен хотя бы один существующий класс и способность для определения формата экспорта.');
 const result=mmos.game.exportContentPack({catalogs},{name:'Generator schema probe',selectedOnly:true,includeMenuSettings:false});
 if(!result||!result.json)fail('Штатный экспорт недоступен: '+fmt(result?.errors));
 const p=JSON.parse(result.json);
 if(!p.entries||!Array.isArray(p.entries.classes)||!p.entries.classes.length||!Array.isArray(p.entries.abilities)||!p.entries.abilities.length)fail('Экспорт не вернул классы и способности в ожидаемом каталоге entries.');
 return p;
}
function iconFor(src, target, effects) {
 const valid=src.abilities.filter(a=>typeof a.icon==='string'&&a.icon&&!/^sym-/.test(a.icon)&&a.wielder==='player');
 const match=valid.find(a=>a.target===target&&a.effects.some(e=>effects.some(x=>x.kind===e.kind)))||valid.find(a=>a.target===target)||valid[0];
 if(!match)fail('В мире нет подходящей встроенной иконки способности.');
 return match.icon;
}
function classVisual(src,c) {
 const preferred=src.classes.filter(d=>d.attackStyle===c.style);
 const source=preferred.find(d=>d.armorType===c.armor)||preferred[0]||src.classes[0];
 const symbol=(!/^sym-/.test(source.symbol||'')&&source.symbol)||src.classes.find(d=>d.symbol&&!/^sym-/.test(d.symbol))?.symbol;
 const weapons=src.weaponTypes.filter(w=>w.mainHand&&w.defaultStyle===c.style&&!/^wt-/.test(w.key));
 const admitted=weapons.filter(w=>source.armamentTypes?.includes(w.key));
 const selected=(admitted.length?admitted:weapons).slice(0,2).map(w=>w.key);
 if(!symbol||!selected.length)fail('Нет совместимого встроенного символа или оружия для '+c.name);
 if(!src.roles.some(r=>r.key===c.role))fail('В мире отсутствует роль '+c.role);
 return {symbol,selected};
}
function pickField(sample, names, fallback){return names.find(n=>has(sample,n))||fallback;}
function mapValue(value, kind, srcPack) {
 // Portable built-in refs, when the live exporter uses them, must point to an existing exported row.
 const rows=arr(srcPack.entries[kind]);
 const found=rows.find(r=>r.key===value||r.key.endsWith(':'+value)||Object.values(r).some(v=>v&&typeof v==='object'&&(v.key===value||v.name===value)));
 return found?ref(kind,found.key):value;
}
function construct(mmos, concepts, source, src, mode) {
 const p=clone(source);
 // Preserve format/version of canonical export, but not any source data or menu settings.
 p.name='MMOS Generator: '+concepts.map(c=>c.key).join(' ');
 if(has(p,'description'))p.description='Generated draft classes, subclasses and abilities';
 if(has(p,'packId'))p.packId='mdosuzhev.cg.'+mode.seed+'.'+mode.count+'.'+mode.subclasses;
 if(has(p,'revision'))p.revision=1;
 if(has(p,'dependencies'))p.dependencies=[];
 if(has(p,'collections'))p.collections=[];
 delete p.worldMap;delete p.menuSettings;
 const classSample=body(source.entries.classes[0]), abilitySample=body(source.entries.abilities[0]);
 const subclassSample=source.entries.subclasses?.[0]?body(source.entries.subclasses[0]):{};
 const shapes={classes:layout(source.entries.classes[0]),abilities:layout(source.entries.abilities[0]),subclasses:source.entries.subclasses?.[0]?layout(source.entries.subclasses[0]):layout(source.entries.classes[0])};
 p.entries={classes:[],subclasses:[],abilities:[]};
 const put=(catalog,key,data)=>p.entries[catalog].push(wrap(key,data,shapes[catalog]));
 const expected={classes:[],subclasses:[],abilities:[]};
 const roleField=pickField(classSample,['availableRoles','roleRefs','roles'],'availableRoles');
 const weaponField=pickField(classSample,['armamentTypes','weaponTypeRefs','armamentRefs','weaponTypes'],'armamentTypes');
 const classField=pickField(abilitySample,['classRefs','classes','classIds'],mode.classField);
 const parentField=pickField(subclassSample,['class','classRef','classId'],mode.parentField);
 const abilityField=pickField(subclassSample,['abilities','abilityRefs','abilityIds'],mode.abilityField);
 const petField=pickField(classSample,['pets','petRefs','petIds'],'pets');
 const roleValue=(r)=>mode.portable?mapValue(r,'roles',source):r;
 const weaponValue=(w)=>mode.portable?mapValue(w,'weaponTypes',source):w;
 function addAbility(a,c,sub) {
   const d={name:a.name,icon:iconFor(src,a.target,a.effects),target:a.target,wielder:'player',radius:0,aoeShape:'circle',delivery:'direct',chainTargets:1,chainRange:0,terrainDuration:0,terrainAnchor:'target',range:a.range,castTime:0,effects:a.effects,cost:a.cost,cooldown:a.cooldown,allowAll:false,roles:[],minLevel:a.minLevel,visual:c.style==='magic'?'bolt':'burst',color:c.color,ranks:[]};
   if(a.selfOnly)d.selfOnly=true;
   d[classField]=sub?[]:[ref('classes',c.key)];
   put('abilities',a.key,d);expected.abilities.push({key:a.key,def:d,owner:sub?null:c.key,sub:sub?.key});
 }
 for(const c of concepts){
   const {symbol,selected}=classVisual(src,c);
   const d={name:c.name,symbol,color:c.color,resourceMode:'recoverable',resourceName:c.resource,resourceColor:c.color,attackColor:c.color,magicVisual:'bolt',attackStyle:c.style,armorType:c.armor,dualWield:false,allowsPet:false,tamesPets:false,released:false,expansionIndex:null};
   d[roleField]=[roleValue(c.role)];d[weaponField]=selected.map(weaponValue);
   // The portable class adapter requires a pets array even when no pets are allowed.
   d[petField]=[];
   put('classes',c.key,d);expected.classes.push({key:c.key,def:d,role:c.role,weapons:selected});
   for(const a of c.abilities)addAbility(a,c,null);
   for(const sub of c.subclasses){
     const sd={name:sub.name,role:roleValue(sub.role),released:false,expansionIndex:null};
     sd[parentField]=ref('classes',c.key);
     sd[abilityField]=sub.abilities.map(a=>ref('abilities',a.key));
     put('subclasses',sub.key,sd);expected.subclasses.push({key:sub.key,def:sd,owner:c.key,role:sub.role,abilities:sub.abilities.map(a=>a.key)});
     for(const a of sub.abilities)addAbility(a,c,sub);
   }
 }
 // Include only support rows actually referenced by the generated data.
 function addRefs(obj) {
   if(!obj||typeof obj!=='object')return;
   if(typeof obj.catalog==='string'&&typeof obj.key==='string'&&!expected[obj.catalog]){
     if(!['roles','weaponTypes','symbols'].includes(obj.catalog))fail('Неподдерживаемая зависимость '+obj.catalog);
     const rows=p.entries[obj.catalog]||(p.entries[obj.catalog]=[]);
     if(!rows.some(r=>r.key===obj.key)){
       const row=arr(source.entries[obj.catalog]).find(r=>r.key===obj.key);
       if(!row)fail('Неразрешённая зависимость '+obj.key);
       rows.push(clone(row));addRefs(row);
     }
   }
   for(const v of Object.values(obj))addRefs(v);
 }
 for(const rows of Object.values(p.entries))addRefs(rows);
 return {pack:p,expected};
}
export function checkPlan(plan,preview,expected) {
 const problems=[];
 if(!plan||!preview)return ['Нет плана импорта.'];
 if(arr(plan.warnings).length)problems.push('Предупреждения: '+fmt(plan.warnings));
 if(arr(preview.catalogs).some(c=>c.locked))problems.push('Разделы контента заблокированы в текущем сценарии.');
 if(arr(plan.collections).length||arr(plan.instanceTemplates).length||(plan.menuSettings&&Object.keys(plan.menuSettings).length)||arr(plan.builtinWeaponTypeEdits).length)problems.push('План затрагивает лишние настройки или объекты мира.');
 for(const [catalog,rows] of Object.entries(plan.defs||{}))if(!expected[catalog]&&arr(rows).length)problems.push('Неожиданные новые записи '+catalog);
 const ids={};for(const catalog of Object.keys(expected)){
   const actual=arr(plan.defs?.[catalog]);ids[catalog]=new Map(actual.map(r=>[r.key,r.id]));
   if(actual.length!==expected[catalog].length||arr(plan.linked?.[catalog]).length)problems.push('Неверное количество новых записей '+catalog);
   for(const row of expected[catalog])if(!ids[catalog].has(row.key))problems.push('Нет '+row.key);
 }
 for(const [catalog,rows] of Object.entries(expected)) for(const row of rows){
   const d=arr(plan.defs?.[catalog]).find(r=>r.key===row.key)?.def;
   if(!d)continue;
   const o=row.def;
   if(d.name!==o.name)problems.push('Имя изменилось: '+row.key);
   if(catalog==='classes'){
     for(const k of ['attackStyle','armorType','resourceName','resourceMode','symbol','released'])if(d[k]!==o[k])problems.push(row.key+': '+k);
     if(!same(d.availableRoles,[row.role])||!same(d.armamentTypes,row.weapons)||d.allowsPet||arr(d.petIds).length)problems.push(row.key+': роли/оружие/питомцы');
   }else if(catalog==='subclasses'){
     if(d.classId!==ids.classes.get(row.owner)||d.role!==row.role||d.released!==false||!same(d.abilityIds,row.abilities.map(k=>ids.abilities.get(k))))problems.push(row.key+': связи подкласса');
   }else if(catalog==='abilities'){
     for(const k of ['icon','target','wielder','minLevel','cooldown','range','allowAll'])if(d[k]!==o[k])problems.push(row.key+': '+k+' ('+d[k]+' вместо '+o[k]+')');
     if(!same(d.classIds,row.owner?[ids.classes.get(row.owner)]:[])||arr(d.roles).length||!same(d.effects,o.effects)||d.cost?.resource!==o.cost.resource||!!d.selfOnly!==!!o.selfOnly)problems.push(row.key+': связи/эффекты/стоимость');
   }
 }
 return problems;
}
export function prepareImport(mmos,concepts,opt) {
 const src=registry(mmos.state.sim), source=exported(mmos,src);
 // Declarations expose destination types but not the portable adapter's manifest. Use exported
 // field names where possible, and probe bounded alternatives ONLY in the non-mutating planner.
 const failures=[], plannedFailures=[];
 for(const portable of [false,true])for(const classField of ['classRefs','classIds','classes'])for(const [parentField,abilityField] of [['class','abilities'],['classRef','abilityRefs'],['classId','abilityIds']]){
   const {pack,expected}=construct(mmos,concepts,source,src,{...opt,portable,classField,parentField,abilityField});
   const raw=JSON.stringify(pack);
   const r=mmos.game.planContentPackImport(raw,{matchMode:'smart'});
   if(r?.errors){failures.push(r.errors);continue;}
   const issues=checkPlan(r?.plan,r?.preview,expected);
   if(!issues.length)return {raw,plan:r.plan,preview:r.preview,expected};
   plannedFailures.push(issues);
 }
 // Prefer diagnostics from a structurally valid pack over rejected schema probes.
 if(plannedFailures.length){
   const best=plannedFailures.sort((a,b)=>a.length-b.length)[0];
   fail('Формат принят игрой, но проверка плана не пройдена. Импорт заблокирован.\n'+best.slice(0,20).join('\n')+(best.length>20?'\n… ещё '+(best.length-20):''));
 }
 const best=failures.sort((a,b)=>a.length-b.length)[0]||[];
 const groups=new Map();
 for(const e of best){
   const k=[e.code,e.catalog,e.field].filter(Boolean).join(' / ');
   const prev=groups.get(k);
   if(prev)prev.count++;else groups.set(k,{count:1,example:e});
 }
 fail('Игра не подтвердила формат или связи. Импорт заблокирован.\n'+[...groups].slice(0,20).map(([k,v])=>k+' (×'+v.count+'): '+JSON.stringify(v.example)).join('\n'));

}
