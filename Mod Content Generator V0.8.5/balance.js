// The game's own gear curve and live prices are authoritative where available.
export function recipeRatio(inputPrice,outputPrice,maxOutput=1){
 if(!Number.isFinite(inputPrice)||inputPrice<=0||!Number.isFinite(outputPrice)||outputPrice<=0)return null;
 let best=null;
 for(let outputQty=1;outputQty<=Math.min(4,maxOutput);outputQty++)for(let qty=1;qty<=20;qty++){
  const margin=1-inputPrice*qty/(outputPrice*outputQty);
  const penalty=Math.abs(margin-.20)+(margin<0?2:0)+.002*(outputQty-1);
  if(!best||penalty<best.penalty)best={qty,outputQty,margin,penalty};
 }
 return best;
}
export function marketPrice(game,id){
 if(typeof game.getItemMarketValue!=='function')return null;
 const v=game.getItemMarketValue(id);
 const price=v?.value>0?v.value:v?.estimate;
 return Number.isFinite(price)&&price>0?price:null;
}
export function adjustRecipe(game,recipe,maxOutput){
 const ratio=recipeRatio(marketPrice(game,recipe.inputs[0].itemId),marketPrice(game,recipe.outputItemId),maxOutput);
 if(!ratio)return {recipe,note:'Нет рыночных цен: экономика не проверена.'};
 return {recipe:{...recipe,inputs:[{...recipe.inputs[0],qty:ratio.qty}],outputQty:ratio.outputQty},note:'Расчётная маржа: '+Math.round(ratio.margin*100)+'% (цель 20%, до комиссий).'};
}


// Stable level budget. Never derive it from a changing population of gear.
export const rarityFactors=[1,1.12,1.24,1.38,1.52];
export function chooseGearQuality(level,rarity,roll){
 if(rarity!=null&&rarity!=='auto')return Math.max(0,Math.min(4,Math.trunc(Number(rarity)||0)));
 const t=Math.max(0,Math.min(1,(level-1)/59));
 const weights=[65-24*t,25+6*t,8+11*t,1.7+5.8*t,.3+1.2*t];
 let n=Math.max(0,Math.min(.999999999,roll))*100;
 for(let q=0;q<weights.length;q++){n-=weights[q];if(n<0)return q;}
 return 4;
}
export function draftGearBudget(level,quality){
 return Math.max(1,(Math.max(1,level)+4)*rarityFactors[quality]);
}
// Fixed integer stats compatible with the editor. Each mix shares a budget;
// this is NOT a second quality multiplier on top of the native fitted stats.
export function draftGearEffects({level,quality,slot,role,weapon,armor}){
 const budget=draftGearBudget(level,quality),amount=share=>Math.max(1,Math.round(budget*share));
 if(weapon?.guard)return [{stat:'armor',amount:amount(.27)},{stat:'maxHealth',amount:amount(.65)}];
 if(weapon){
  if(role==='healer')return [{stat:'damage',amount:amount(.20)},{stat:'healPower',amount:amount(.32)}];
  if(role==='tank')return [{stat:'damage',amount:amount(.32)},{stat:'maxHealth',amount:amount(.45)}];
  if(role==='support')return [{stat:'damage',amount:amount(.32)},{stat:'healPower',amount:amount(.18)}];
  if(['dagger','wand','fist','bow','crossbow','gun','staff','orb','book'].includes(weapon.key))
   return [{stat:'damage',amount:amount(.45)},{stat:'maxHealth',amount:amount(.20)}];
  return [{stat:'damage',amount:amount(.5)}];
 }
 const stat=role==='tank'?'maxHealth':role==='healer'||role==='support'?'healPower':'damage';
 const protection=armor==='heavy'?.27:armor==='medium'?.23:armor==='light'?.19:.14;
 return [{stat,amount:amount(stat==='maxHealth'?.75:.30)},{stat:'armor',amount:amount(protection)}];
}
export function draftSetBonuses(level,quality){
 const budget=draftGearBudget(level,quality);
 return {bonus2:{effects:[{stat:'maxHealth',amount:Math.max(1,Math.round(budget*.35))}]},bonus3:{effects:[{stat:'damage',amount:Math.max(1,Math.round(budget*.12))}]}};
}

// Default drop chance (in percent) for generated level-pack gear only.
export const qualityDropChance=q=>[10,9,7,4,2][q]??10;


// A linear, conservative, independent starting curve for a blank world.
// Power is per item, not raw damage or the power of a full equipment set.
export const defaultGearCurve=()=>[1,5,10,15,20,25,30,40,50,60].map(level=>({level,power:level+4}));
export function readGearCurve(mmos){
 const curve=mmos.state.sim.tuning?.gearCurve;
 if(Array.isArray(curve))return curve.map(a=>({level:a.level,power:a.power}));
 try{
  const c=mmos.state.store?.getState?.()?.gearCurve;
  if(Array.isArray(c))return c.map(a=>({level:a.level,power:a.power}));
 }catch{}
 return null; // Unknown, not safe to replace or restore.
}
export function curveBasePower(curve,level){
 const anchors=(curve||[]).filter(a=>Number.isFinite(a.level)&&Number.isFinite(a.power)&&a.power>0).sort((a,b)=>a.level-b.level);
 if(!anchors.length)return Math.max(1,level)+4;
 if(level<=anchors[0].level)return anchors[0].power;
 for(let i=1;i<anchors.length;i++)if(level<=anchors[i].level){
  const a=anchors[i-1],b=anchors[i],t=(level-a.level)/Math.max(1,b.level-a.level);
  return a.power+(b.power-a.power)*t;
 }
 return anchors[anchors.length-1].power;
}
export function readGearMeter(game,id){
 try{const p=game.gearStrength?.(id);return p?.kind==='ok'&&Number.isFinite(p.score)&&p.score>=0?p:null;}catch{return null;}
}
export function stableGearTarget(item,curve,meter){
 const level=Math.max(1,Number(item.minLevel)||1),q=Math.max(0,Math.min(4,Math.trunc(Number(item.quality)||0))),base=curveBasePower(curve,level);
 // Only a positively identified operator-set curve is safe to trust.
 // gear/trend/below/curve verdicts may be derived from inflated peers.
 if(curve?.length&&meter?.basis==='set'&&Number.isFinite(meter.target)&&meter.target>0&&meter.target>=base*.5&&meter.target<=base*3)
  return {power:meter.target,source:'set'};
 return {power:base*rarityFactors[q],source:curve?.length?'anchors':'fixed'};
}
const integerStats=new Set(['damage','maxHealth','armor','healPower']);
export function scaleGearRows(effects,ratio){
 return (effects||[]).map(e=>{
  const multiplier=integerStats.has(e.stat)?1:1000;
  let amount=Math.round(e.amount*ratio*multiplier)/multiplier;
  if(e.amount!==0&&amount===0)amount=Math.sign(e.amount)/multiplier;
  return {...e,amount};
 });
}
export const acceptablePower=(score,target)=>Math.abs(score-target)<=Math.max(1,target*.10);
