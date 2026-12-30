import {card} from './art.js';
import {play,haptic} from './foley.js';

export const phone=matchMedia('(max-width:760px), (max-width:1024px) and (max-height:560px), (pointer:coarse) and (max-width:1024px)');
const body=document.body;
function layout(){
  cover(true);
  body.classList.toggle('phone',phone.matches);
  body.classList.remove('peeking');
}
layout();
phone.addEventListener('change',layout);

export function pocket(cards){
  return '<button class="hole pocket" aria-pressed="false" aria-label="点击查看手牌">'+
    cards.map((c,i)=>'<span class="leaf" style="--i:'+i+'" aria-hidden="true">'+
      '<span class="turner">'+card(null)+card(c)+'</span></span>').join('')+'</button>';
}
function setOpen(el,open,instant=false){
  if(!el)return;
  if(instant)el.classList.add('instant');
  el.setAttribute('aria-pressed',String(open));
  el.setAttribute('aria-label',open?'扣回手牌':'点击查看手牌');
  for(const leaf of el.children){
    leaf.setAttribute('aria-hidden',String(!open));
    leaf.querySelector('.back').setAttribute('aria-hidden','true');
  }
  if(open)el.setAttribute('aria-label',Array.from(el.querySelectorAll('.card:not(.back)'),c=>c.ariaLabel).join('，')+'，点击扣回');
  if(instant){
    // Finish concealment before a background tab can be captured or restored.
    void el.offsetWidth;
    el.classList.remove('instant');
  }
}
export function cover(instant=false){
  setOpen(document.querySelector('.pocket[aria-pressed="true"]'),false,instant);
}
document.getElementById('seats').addEventListener('click',e=>{
  const el=e.target.closest('.pocket');
  if(!el||document.hidden)return;
  const open=el.getAttribute('aria-pressed')!=='true';
  setOpen(el,open);
  play(open?'fan':'place');haptic(7);
});
for(const event of ['pagehide','blur'])window.addEventListener(event,()=>cover(true));
document.addEventListener('visibilitychange',()=>cover(true));
