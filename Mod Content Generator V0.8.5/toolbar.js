import {brandIcon,brandGlyph} from './brand.js';
// The SDK registers one text-only operator launcher. Only mod-owned DOM
// elements are added here: an inert icon face over our registered launcher,
// and a real launcher beside the dungeon editor's native toolbar.
const compact=s=>String(s??'').replace(/[\s\uFE0F]/gu,'');
const box=e=>e?.getBoundingClientRect?.();
const valid=r=>r&&r.width>0&&r.height>0;
const inView=(r,w,h)=>valid(r)&&r.bottom>0&&r.right>0&&r.top<h&&r.left<w;
export function findOperatorButton(doc,w,h){
 const label=compact(brandGlyph+'Генератор');
 const candidates=Array.from(doc.querySelectorAll('button,[role="button"],div')).filter(e=>{
  if(e.closest('[data-cg-launcher]'))return false;
  const r=box(e);return inView(r,w,h)&&r.width>=40&&r.width<=125&&r.height>=35&&r.height<=125&&compact(e.textContent)===label;
 });
 return candidates.find(e=>e.tagName==='BUTTON'||e.getAttribute('role')==='button')||candidates[0]||null;
}
export function findEditorToolbar(doc,w,h){
 const labels=new Set(['Симметрия','Симметрия:','Symmetry','Symmetry:'].map(compact));
 for(const e of doc.querySelectorAll('label,span,div')){
  if(!labels.has(compact(e.textContent))||e.closest('[data-cg-launcher]'))continue;
  for(let p=e.parentElement;p&&p!==doc.body;p=p.parentElement){
   const r=box(p);
   if(inView(r,w,h)&&r.width>=240&&r.width<=w&&r.height>=65&&r.height<=210&&r.top>=h*.48)return p;
  }
 }
 return null;
}
export function editorButtonPosition(rect,w,h,size=46){
 if(valid(rect)){
  // The native toolbar may fill the bottom edge. Prefer beside it rather
  // than overlaying a paint/erase/symmetry button.
  if(rect.right+size+8<=w)return {left:rect.right+5,top:Math.max(4,Math.min(h-size-4,rect.top+6))};
  return {left:Math.max(4,Math.min(w-size-4,rect.right-size)),top:Math.max(4,rect.top-size-5)};
 }
 return {left:Math.max(4,w-size-12),top:Math.max(4,h-size-16)};
}
export function installLaunchers(mmos,onEditor,doc=globalThis.document){
 if(!doc?.body)return ()=>{};
 const view=doc.defaultView||globalThis;
 const create=(tag,kind)=>{const e=doc.createElement(tag);e.setAttribute('data-cg-launcher',kind);Object.assign(e.style,{position:'fixed',zIndex:'100',boxSizing:'border-box',margin:'0',padding:'0',display:'none'});doc.body.appendChild(e);return e;};
 const img=()=>{const e=doc.createElement('img');e.src=brandIcon;e.alt='';Object.assign(e.style,{width:'24px',height:'24px',display:'block',objectFit:'contain',flexShrink:'0'});e.draggable=false;return e;};
 const face=create('div','operator');face.setAttribute('aria-hidden','true');
 Object.assign(face.style,{pointerEvents:'none',alignItems:'center',flexDirection:'column',justifyContent:'flex-start',paddingTop:'5px',gap:'3px',background:'#d2cbb7',color:'#30291b',font:'12px Arial,sans-serif'});
 const label=doc.createElement('span');label.textContent='Генератор';face.append(img(),label);
 const button=create('button','editor');button.type='button';button.title='Генератор текущего подземелья / рейда';button.setAttribute('aria-label',button.title);
 Object.assign(button.style,{width:'46px',height:'46px',alignItems:'center',justifyContent:'center',background:'#d5cdb8',border:'2px solid #aa9d7c',borderTopColor:'#fff5da',borderLeftColor:'#fff5da',borderRadius:'3px',cursor:'pointer',pointerEvents:'auto'});
 button.append(img());
 const click=e=>{e.stopPropagation();onEditor();};button.addEventListener('click',click);
 // Do not leak pointer events through to the game world's painting tool.
 const stop=e=>e.stopPropagation();button.addEventListener('pointerdown',stop);button.addEventListener('pointerup',stop);button.addEventListener('mousedown',stop);button.addEventListener('mouseup',stop);
 face.style.display='none';
 let elapsed=1;
 const update=(dt=.25)=>{
  elapsed+=dt;if(elapsed<.25)return;elapsed=0;
  try{
   const ui=mmos.state.store?.getState?.()||{},w=view.innerWidth||doc.documentElement.clientWidth,h=view.innerHeight||doc.documentElement.clientHeight;
   const editing=ui.editingInstanceId!=null;
   let op=editing?null:findOperatorButton(doc,w,h);
   if(op&&doc.elementFromPoint){const r=box(op),hit=doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(hit&&!op.contains(hit))op=null;}
   if(op){
    const r=box(op),style=view.getComputedStyle?.(op);
    const bg=style?.backgroundColor;
    Object.assign(face.style,{display:'flex',left:r.left+3+'px',top:r.top+3+'px',width:Math.max(0,r.width-6)+'px',height:Math.max(0,r.height-6)+'px',background:bg&&bg!=='rgba(0, 0, 0, 0)'&&bg!=='transparent'?bg:'#d2cbb7',color:style?.color||'#30291b',fontFamily:style?.fontFamily||'Arial,sans-serif'});
   }else face.style.display='none';
   if(editing){
    const pos=editorButtonPosition(box(findEditorToolbar(doc,w,h)),w,h);
    Object.assign(button.style,{display:'flex',left:pos.left+'px',top:pos.top+'px'});
   }else button.style.display='none';
  }catch{face.style.display='none';button.style.display='none';}
 };
 update();
 const off=typeof mmos.render?.onFrame==='function'?mmos.render.onFrame(update):null;
 const timer=off?null:view.setInterval?.(update,250);
 return ()=>{if(typeof off==='function')off();if(timer!=null)view.clearInterval?.(timer);button.removeEventListener('click',click);for(const ev of ['pointerdown','pointerup','mousedown','mouseup'])button.removeEventListener(ev,stop);button.remove();face.remove();};
}
