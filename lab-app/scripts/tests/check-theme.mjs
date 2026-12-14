import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

// Measure the actual inherited colors, including transparent wrappers around text.
export async function checkTheme(page,name,day,selectors){
 const results=await page.evaluate(({day,selectors})=>{
  const errors=[];
  const rgb=value=>value.match(/[.\d]+/g).map(Number);
  function lum([r,g,b]){
   const f=v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4;
   return .2126*f(r)+.7152*f(g)+.0722*f(b);
  }
  for(const selector of selectors){
   const el=document.querySelector(selector);
   if(!el){errors.push('missing '+selector);continue}
   let node=el, bg;
   while(node){
    bg=rgb(getComputedStyle(node).backgroundColor);
    if(bg.length===3||bg[3]>.95)break;
    node=node.parentElement;
   }
   const color=rgb(getComputedStyle(el).color);
   const x=lum(color),y=lum(bg);
   const contrast=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
   if((day?y<.63:y>.22)||contrast<4.5)errors.push({selector,color,bg,contrast});
  }
  if(document.documentElement.scrollWidth>innerWidth+1)errors.push('horizontal overflow');
  return errors;
 },{day,selectors});
 mkdirSync('/tmp/labgame-ux',{recursive:true});
 await page.screenshot({path:'/tmp/labgame-ux/theme-'+name+(day?'-day':'-night')+'.png'});
 assert.deepEqual(results,[],name+' '+JSON.stringify(results));
}
