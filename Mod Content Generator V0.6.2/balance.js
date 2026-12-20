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
