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


// Draft-only safety curve. The game's fitItemsToTarget is authoritative:
// do not replace the operator's custom curve with these fallback coefficients.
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
