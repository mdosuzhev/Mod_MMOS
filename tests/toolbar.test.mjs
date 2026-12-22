import test from 'node:test';
import assert from 'node:assert/strict';
import {findOperatorButton,findEditorToolbar,editorButtonPosition,installLaunchers} from '../Mod Content Generator V0.8.4/toolbar.js';
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
const element=(text,r,tag='DIV',parent=null,own=false)=>({textContent:text,tagName:tag,parentElement:parent,closest:()=>own?{}:null,getBoundingClientRect:()=>r,getAttribute:()=>null});
test('operator finds only visible registered generator launcher, not native buttons or own layer',()=>{
 const launcher=element('🎲 Генератор',rect(710,10,75,82),'BUTTON');
 const doc={querySelectorAll:()=>[element('Генератор контента',rect(0,0,500,700)),element('🎲 Генератор',rect(0,-100,75,80),'BUTTON'),element('🎲 Генератор',rect(30,10,75,82),'BUTTON',null,true),launcher]};
 assert.equal(findOperatorButton(doc,800,600),launcher);
});
test('editor locates symmetry toolbar and positions outside native controls',()=>{
 const body={},toolbar=element('Симметрия: Выкл.',rect(250,580,600,100),'DIV',body),label=element('Симметрия:',rect(260,630,65,20),'SPAN',toolbar);
 const doc={body,querySelectorAll:()=>[toolbar,label]};
 assert.equal(findEditorToolbar(doc,1200,700),toolbar);
 const side=editorButtonPosition(toolbar.getBoundingClientRect(),1200,700);assert.ok(side.left>=850);
 const above=editorButtonPosition(rect(0,580,1200,100),1200,700);assert.ok(above.top+46<580);
 const fallback=editorButtonPosition(null,1200,700);assert.ok(fallback.left+46<=1200&&fallback.top+46<=700);
});
test('launcher gracefully falls back when document unavailable',()=>assert.doesNotThrow(()=>installLaunchers({},()=>{},null)()));
