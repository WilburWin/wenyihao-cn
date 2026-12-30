import {FAMILY,quips} from './rules.js';
import {card} from './art.js';
import {best,handName} from './evaluate.js';
import {play,haptic} from './foley.js';
import {calm} from './motion.js';

const $=id=>document.getElementById(id);
export function familyLetter(n,dialog,choose){
  const lines=['妈给你留了饭，凉了记得热。','你爸又多接了个夜班。别熬太晚，早点回家。','家里一切都好。你爸那双鞋，补补还能穿。','电饭锅先不换了。别担心，家里有我们。'];
  const next=n+1,mark=({1:'债台高筑',2:'不肖子孙',5:'啃老族',10:'家底掏空'})[next];
  dialog('父母血汗钱','<div class="letter"><small>家书　/　第 '+next+' 封</small><p>孩子，</p><p>'+lines[Math.min(n,3)]+'</p><div>爸妈</div>'+
    '<b>＋'+FAMILY.toLocaleString('en-US')+' <small>枚虚拟筹码</small></b></div>'+
    '<p>四件抵押物已用完。下一手到账，不增加待还本金，不计入牌局净收益。'+(mark?'本次将解锁「'+mark+'」。':'')+'</p>'+
    '<button class="primary" id="acceptFamily">收下家书 · 下一手返场</button><button id="watch">不收，转入观战</button>','pawn');
  $('acceptFamily').onclick=()=>{play('stamp');choose('family');};
  $('watch').onclick=()=>choose('pass');
}

function revealMenu(s,dialog,commit){
  const cards=s.players[s.seat].cards;
  const labels=cards.length===3?['左','中','右']:['左','右'];
  dialog('亮牌与嘲讽','<p>选好再确认。只公开所选的牌，本桌与回放均可见，不能撤回。</p>'+
    '<div class="showChoices">'+labels.map((label,i)=>'<button data-flash="'+i+'">'+card(null)+'只亮'+label+'牌</button>').join('')+'</div>'+
    '<div class="showChoices"><button data-flash="all">全部亮出</button><button data-flash="slam">甩到桌上</button></div>'+
    '<label>台词　<select id="taunt">'+quips.map((q,i)=>'<option value="'+i+'">'+(q||'不说话')+'</option>').join('')+'</select></label>'+
    '<button id="flashConfirm" class="primary" disabled>请选择亮牌方式</button><button id="muck">不亮，保留暗牌</button>','flash');
  const buttons=document.querySelectorAll('[data-flash]');
  for(const b of buttons)b.onclick=()=>{
    for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));
    const value=b.dataset.flash,mode=Number.isInteger(+value)?+value:value;
    $('flashConfirm').disabled=false;
    $('flashConfirm').textContent='确认 · '+b.textContent;
    $('flashConfirm').onclick=()=>commit('expose',{mode,line:+$('taunt').value});
  };
  $('muck').onclick=()=>$('panel').close();
}
export function afterHand(s,old,dialog,send,resume){
  const act=(type,data)=>{$('panel').close();send(type,{...data,match:s.match,hand:s.hand});};
  const ask=$('hunt'),flash=$('flash');
  ask.hidden=!s.canHunt;flash.hidden=!s.canExpose;
  if(s.canExpose)flash.onclick=()=>revealMenu(s,dialog,act);
  if(s.canHunt)ask.onclick=()=>act('hunt');
  const el=$('encounter'),same=s.hand===old?.hand&&s.match===old?.match;
  if(!same||resume)el.hidden=true;
  const live=s.players.filter(p=>!p.fold&&p.cards.length);
  const duel=live.length===2&&!s.awards.length;
  const all=live.some(p=>!p.stack);
  const royal=s.show&&s.awards.length&&s.players.some(p=>!p.fold&&(p.hand==='皇家同花顺'||p.other?.hand==='皇家同花顺'));
  const table=document.querySelector('.table');
  table.dataset.mood=royal?'royal':s.awards.length?'paid':all?'all':s.pot>=15000?'vault':duel?'duel':'warm';
  const names=s.rivalry?.seats.map(i=>s.players[i].name);
  if(!resume&&names&&(!same||!old.rivalry)){
    el.textContent=names[0]+'  ×  '+names[1]+'　·　'+s.rivalry.tag+'　交锋 '+s.rivalry.games+' 次';
    el.hidden=false;clearTimeout(bannerTimer);
    bannerTimer=setTimeout(()=>el.hidden=true,3200);
    if(!calm())play('knock');
  }else if(!s.rivalry)el.hidden=true;
}
let bannerTimer;
export function rabbitCaption(s){
  const played=s.players[s.seat].cards.length>0;
  // Only compute the local hypothetical rank. Nothing is sent to the other seats.
  return '<div class="ghostNote">兔子狩猎 · 假设牌面，不计输赢'+
    (played?'<button id="ghostRank">查看我的假设牌型</button>':'')+'</div>';
}
export function afterEffects(s,old,resume,dialog){
  if($('ghostRank'))$('ghostRank').onclick=()=>{
    const hand=best([...s.rabbit,...s.players[s.seat].cards]);
    dialog('如果没弃牌 · '+handName(hand.score),'<div class="imagined">'+hand.cards.map(card).join('')+'</div><p>仅自己可见。不推测其他人的底牌，不参与结算和称号判定。</p>','ghost');
  };
  if(resume||calm()||!old||old.hand!==s.hand)return;
  if(s.rabbit&&!old.rabbit){
    play('fan');
    document.querySelectorAll('.phantom').forEach((el,i)=>el.animate([
      {opacity:0,transform:'perspective(350px) rotateY(90deg) translateY(-14px)'},{}
    ],{duration:490,delay:i*150,fill:'backwards',easing:'ease-out'}));
  }
  if(s.exposure&&!old.exposure){
    const slam=s.exposure.mode==='slam';
    play(slam?'shove':'fan');haptic(slam?16:6);
    document.querySelectorAll('.winning-hole .card:not(.back)').forEach((el,i)=>{
      const start=slam?'translateY(-48px) scale(1.6) rotate('+(i%2?23:-20)+'deg)':'perspective(420px) rotateY(110deg)';
      el.animate([{transform:start,opacity:.2},{transform:'scale(.94)',offset:.76},{}],
        {duration:slam?360:490,delay:i*55,easing:'ease-out',fill:'backwards'});
    });
  }
}
