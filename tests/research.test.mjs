import test from 'node:test';
import assert from 'node:assert/strict';
import {baseRequirements,baseMissing,requirementsFor,optionRequirements,requireResearch,defaultsForResearch,researchSignature} from '../Mod Content Generator V0.8.5/research.js';
import {generateData} from '../Mod Content Generator V0.8.5/data.js';
import {nativeRows,levelRows} from '../Mod Content Generator V0.8.5/batch.js';
import {activate,deactivate} from '../Mod Content Generator V0.8.5/main.js';

test('base generators open independently and optional research does not lock basic content',()=>{
 const sim={unlocks:{classes:false,items:false,gear:false,professions:false,abilities:false,mobAbilities:false,pvp:false,pets:false,stables:false,dungeons:false,raids:false,arenas:false}};
 assert.deepEqual(baseRequirements('zone'),[]);assert.deepEqual(baseMissing(sim,'mobs'),[]);assert.deepEqual(baseMissing(sim,'symbols'),[]);assert.deepEqual(baseMissing(sim,'races'),[]);
 assert.deepEqual(baseMissing(sim,'classes'),['classes']);
 assert.deepEqual(baseMissing(sim,'raid'),['dungeons','raids','items','gear']);
 assert.deepEqual(baseMissing(sim,'arena'),['pvp','arenas']);
 assert.doesNotThrow(()=>requireResearch(sim,'mobs',{a:'none'}));
 assert.throws(()=>requireResearch(sim,'mobs',{a:'random'}),/Способности мобов/);
 assert.doesNotThrow(()=>requireResearch(sim,'zone',{pvp:false}));
 assert.throws(()=>requireResearch(sim,'zone',{pvp:true}),/PvP/);
 assert.deepEqual(defaultsForResearch(sim,'items'),{autoAbilities:false,kind:'material',mobAbility:'none'});
 sim.unlocks.items=true;
 assert.doesNotThrow(()=>requireResearch(sim,'items',{kind:'material'}));
 assert.throws(()=>requireResearch(sim,'items',{kind:'mixed'}),/Экипировка/);
 sim.unlocks.classes=true;
 assert.doesNotThrow(()=>requireResearch(sim,'classes',{autoAbilities:false}));
 assert.throws(()=>requireResearch(sim,'classes',{autoAbilities:true}),/Способности/);
 sim.unlocks.abilities=true;assert.doesNotThrow(()=>requireResearch(sim,'classes',{autoAbilities:true}));
});
test('every selected optional feature is subject to its own technology',()=>{
 assert.deepEqual(requirementsFor('quests',{kind:'profession',c:'3',d:'4',e:'5',f:'daily'}),['quests','professions','items','titles','reputations','repeatableQuests']);
 assert.deepEqual(requirementsFor('items',{kind:'material',a:'5',b:'7'}),['items']); // invisible gear controls
 assert.deepEqual(requirementsFor('pets',{a:'13'}),['pets','abilities','mobAbilities']);
 assert.deepEqual(requirementsFor('reputations',{a:'4',b:'5'}),['reputations','titles','stables']);
 assert.deepEqual(optionRequirements('achievements','kind','crafts'),['professions']);
 assert.deepEqual(optionRequirements('abilities','wielder','mob'),['abilities','mobAbilities']);
 assert.ok(baseRequirements('levelPack').includes('classes'));assert.ok(baseRequirements('levelPack').includes('abilities'));
 assert.ok(!baseRequirements('levelPack').includes('pets'));assert.ok(!baseRequirements('levelPack').includes('stables'));
});
test('builders refuse locked research before generating any rows',()=>{
 const sim={unlocks:{abilities:false,mobAbilities:false,classes:false,items:false}};
 assert.throws(()=>nativeRows(sim,'classes',{autoAbilities:false}),/Классы/);
 assert.throws(()=>generateData(sim,'items',{kind:'material'}),/Предметы/);
 assert.throws(()=>generateData(sim,'mobs',{a:'random'}),/Способности мобов/);
 assert.throws(()=>levelRows(sim,{}),/Классы/);
});
test('research fingerprint responds to unlocks and active research, not simulation ticks',()=>{
 const sim={unlocks:{classes:false},research:{activeKey:'classes',startDay:1,endDay:3},tick:1};
 const a=researchSignature(sim);sim.tick++;assert.equal(researchSignature(sim),a);
 sim.research.activeKey=null;assert.notEqual(researchSignature(sim),a);
 const b=researchSignature(sim);sim.unlocks.classes=true;assert.notEqual(researchSignature(sim),b);
});
function mockUi(){
 let cursor=0, dirty=true, tree, renderWindow,toolbar,handler,storeHandler,disposed=0,load;
 const hooks=[],cleanups=[];
 const R={
  createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
  useState(initial){const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return [hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;dirty=true;}];},
  useRef(initial){const i=cursor++;if(!(i in hooks))hooks[i]={current:initial};return hooks[i];},
  useEffect(cb){const i=cursor++;if(!(i in hooks)){hooks[i]=true;cleanups.push(cb());}}
 };
 const sim={unlocks:{classes:false,abilities:false,mobAbilities:false,items:false,gear:false},research:{activeKey:null},classes:{defs:[]}};
 const mmos={state:{sim,store:{subscribe(cb){storeHandler=cb;return()=>{disposed++;storeHandler=null;};}}},libs:{React:R},events:{on(type,cb){assert.equal(type,'research');handler=cb;return()=>{disposed++;handler=null;};}},save:{get:()=>undefined,onLoad(cb){load=cb;return()=>{};}},ui:{registerWindow(d){renderWindow=d.render;return()=>{};},registerToolbarButton(d){toolbar=d;return()=>{};},registerGuideArticle(){return()=>{};},openWindow(){},toast(){}},log:{warn(){}}};
 activate(mmos);
 const render=()=>{let limit=10;while(dirty&&limit--){dirty=false;cursor=0;tree=renderWindow().type();}assert.ok(limit);return tree;};
 const flatten=node=>node==null||typeof node!=='object'?[]:[node,...(node.children||[]).flatMap(flatten)];
 const label=node=>node&&typeof node==='object'?(node.children||[]).map(label).join(''):typeof node==='string'?node:'';
 const find=(type,txt)=>flatten(render()).find(n=>n.type===type&&label(n).includes(txt));
 return {sim,render,find,toolbar,emit:()=>handler?.({type:'research',key:'classes'}),refresh:()=>storeHandler?.(),unmount:()=>{for(const cleanup of cleanups)cleanup?.();deactivate();return disposed;}};
}
test('in-window technology cards unlock live; locked actions absent, optional controls stay gated',()=>{
 const ui=mockUi();
 assert.equal(ui.toolbar.glyph,'🎲');
 assert.ok(ui.find('button','🔒 Классы'));
 assert.equal(ui.find('button','Сгенерировать'),undefined);
 ui.sim.research.activeKey='classes';ui.refresh();assert.ok(ui.find('span','изучается'));
 ui.sim.unlocks.classes=true;ui.sim.research.activeKey=null;ui.emit();
 assert.ok(ui.find('button','Сгенерировать'));assert.equal(ui.find('button','🔒 Классы'),undefined);
 const auto=ui.find('label','Автогенерация способностей');assert.ok(auto.children.find(c=>c?.type==='input').props.disabled);
 ui.find('button','Мобы').props.onClick();
 assert.ok(ui.find('button','Сгенерировать'));
 assert.equal(ui.find('option','Создать случайную способность').props.disabled,true);
 ui.sim.unlocks.abilities=true;ui.sim.unlocks.mobAbilities=true;ui.refresh();
 assert.equal(ui.find('option','Создать случайную способность').props.disabled,false);
 assert.equal(ui.unmount(),2);
});
