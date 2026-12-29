import {faces,script,titleLines,titleDuration} from './dialogue.js';
import {dealerCommentary} from './dealer.js';
import {stopSpeech} from './foley.js';
import {ms} from './timing.js';
import {portrait,speak,propArt,gestureSound,emote,winged} from './cast.js';
import {gestures,pledges} from './rules.js';
import {prop} from './guide.js';
import {chip,card} from './art.js';

const $=id=>document.getElementById(id);
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const grades=['普通','稀有','史诗','耻辱','传说','神话'];
const groups=[
  '小康 温饱 月光 富豪 财主 东家 破产 倾囊 巨鳄 财神',
  '单骑 金对 双喜 三杰 顺风 头彩 连胜 分金 空城 上岸 德高望重 散财童子 铁公鸡 梭哈战神',
  '花魁 福禄 通吃 逆袭 奇兵 三连 反复横跳 赌徒心理 命硬 诈金花出身 以小博大 打工皇帝 大难不死',
  '肾宝片 裸奔 妻离子散 败家子 悔断肠 万人嫌 慈善赌王 千年老苟 时间管理大师 人菜瘾大 粪发图强 冤种 至尊冤种 到嘴的鸭子飞了 一贫如洗 裸贷专家 牢底坐穿 步行回家',
  '四喜 天梯 冠军 绝地翻盘 一夜暴富 天选之子 大仇得报 资本家 医学奇迹 有家不能回',
  '家破人亡 逆天改命 皇者'
].map(x=>x.split(' '));
export const grade=name=>Math.max(0,groups.findIndex(g=>g.includes(name)));

const icons={
  watch:'<path d="M13 1H28L26 35H12Z" fill="#7e4e25"/><circle cx="20" cy="18" r="13" fill="#f3cf73"/><circle cx="20" cy="18" r="10" fill="#15252a"/><path d="M20 10V18L27 21" stroke="#ffe3a0" stroke-width="2"/>',
  gold:'<path fill="#b46c1e" d="M0 30L5 16L30 9L39 26L10 35Z"/><path fill="#ffe680" d="M6 16L29 9L35 14L11 22Z"/><path fill="#fff4ae" d="M8 22L35 14L39 26L10 35Z"/>',
  ring:'<circle cx="20" cy="23" r="10" fill="none" stroke="#fad275" stroke-width="5"/><path fill="#bee4ff" d="M9 9L15 3H25L31 9L20 21Z"/><path stroke="#fff" d="M10 9H30M15 3L20 20L25 3"/>',
  key:'<path fill="#dfad5b" d="M0 32L18 12L24 18L16 26L10 26L8 33Z"/><rect x="16" y="1" width="22" height="19" rx="6" fill="#1e2029" stroke="#dad3bc" stroke-width="2"/><path d="M22 7H32L27 16Z" fill="#de9225"/>',
  pen:'<path stroke-width="6" stroke="#12141e" d="M7 31L34 5"/><path fill="#ffca64" d="M2 36L6 25L13 30ZM24 9L30 15L33 12L27 6Z"/>',
  wallet:'<rect x="2" y="5" width="36" height="27" rx="5" fill="#562c1d" stroke="#d3a068"/><path stroke="#e9a166" stroke-dasharray="2 2" fill="none" d="M5 8H35V29H5Z"/><rect fill="#8c4b29" x="22" y="14" width="17" height="9"/><circle cx="27" cy="18" r="2" fill="#ecd190"/>',
  purse:'<path d="M11 9Q-6 32 13 34Q40 37 31 15L26 8Z" fill="#a2693a"/><path d="M10 11L28 9M18 10L23 4M20 10L16 4" stroke="#cbad79" stroke-width="4"/>',
  box:'<rect fill="#211b16" x="1" y="7" width="38" height="25" rx="3" stroke="#f2ce77"/><path stroke="#f1b438" stroke-width="4" d="M7 13H32M7 26H32"/><path stroke="#bd3032" stroke-width="4" d="M7 20H32"/>'
};
const items={watch:'腕表',gold:'金条',key:'跑车钥匙',wallet:'皮夹',purse:'零钱包',box:'筹码箱',pen:'钢笔',ring:'钻戒'};
export function assets(p,large=false){
  const v=p.stack,used=p.pledged||[];
  if(!p.cards.length&&!v&&!p.returning&&p.last!=='出局'&&!large)return '';
  const list=v>=50000?['watch','gold','ring','box']:v>=30000?['key','watch']:v>=20000?['wallet','pen']:v>=10000?['wallet','watch']:v>=5000?['wallet']:v>=1000?['purse']:['wallet'];
  if(!used.includes('car')&&v>=50000)list.push('key');
  const shown=list.filter(k=>!(k==='key'&&used.includes('car')||k==='wallet'&&used.includes('rag')));
  if(!shown.length)shown.push('purse');
  return '<span class="estate '+(large?'macro':'')+' '+(v<1000?'broke':'')+'">'+shown.map(k=>'<svg role="img" aria-label="'+items[k]+'" viewBox="0 0 40 38" stroke="#231510" stroke-width="1">'+icons[k]+'</svg>').join('')+
    (!v&&p.title==='破产'?'<i>'+propArt('fly')+'</i>':v<1000?'<i>●</i>':'')+'</span>';
}
export function wheel(){
  return gestures.map((g,i)=>'<button data-gesture="'+i+'"><span>'+emote(i)+'</span>'+g+'</button>').join('');
}
function floatAt(i,html,cls=''){
  const anchor=$('seats').children[i]?.querySelector('.tag');
  if(!anchor)return;
  const r=anchor.getBoundingClientRect(),el=document.createElement('div');
  el.className='seatFx '+cls;el.innerHTML=html;
  el.style.left=Math.max(48,Math.min(innerWidth-48,r.x+r.width/2))+'px';
  el.style.top=Math.max(60,r.top)+'px';
  if(cls==='evolve'){
    el.style.top=Math.min(innerHeight-65,r.bottom+10)+'px';
    el.style.translate='-50% -35%';
  }
  document.body.append(el);setTimeout(()=>el.remove(),1800);
}
export function gesture({seat,label}){
  const k=gestures.indexOf(label);if(k<0)return;gestureSound(k);
  floatAt(seat,'<i>'+emote(k)+'</i><b>'+label+'</b>','g'+k);
}
const flies='<svg viewBox="0 0 28 24" style="stroke:#221d18;stroke-width:1.3"><ellipse cx="14" cy="12" rx="5" ry="10" fill="#323e27"/><path fill="#bde9fa" d="M14 8C-2 -5 -3 24 14 12C31 24 30 -5 14 8Z"/><circle cx="11" cy="6" r="3" fill="#ef4b35"/><circle cx="17" cy="6" r="3" fill="#ef4b35"/></svg>'.repeat(3);
function vignette(name){
  const item=pledges.find(o=>o.mark===name);
  if(item)return '<div class="stunt '+item.id+'">'+(item.id==='kidney'?portrait(0,'squint'):'')+prop(item.id)+
    ({rag:propArt('fist'),house:'<b>已抵押</b>',car:propArt('chain')+propArt('truck'),kidney:propArt('glove')}[item.id])+'</div>';
  if(name==='家破人亡')return '<div class="audit">'+portrait(0,'count')+'<div class="ledger">账<br>本</div><div class="abacus">'+[1,2,3,4].map(i=>'<b style="--i:'+i+'">●● ●</b>').join('')+'</div></div><div class="inventory">'+pledges.map((o,i)=>'<span style="--i:'+i+'">'+prop(o.id)+'<small>已抵押</small></span>').join('')+'</div>';
  if(name==='逆天改命')return '<div class="stunt reversal"><div class="memory">'+pledges.map(o=>prop(o.id)).join('')+'</div>'+portrait(0,'smirk')+'<i class="contract">借据</i><i class="contract half">借据</i>'+propArt('crown')+'</div>';
  if(name==='悔断肠')return '<div class="stunt regret"><i>'+card(null)+'</i><i>'+card(null)+'</i></div>';
  if(name==='千年老苟')return '<div class="stunt turtle">'+propArt('turtle')+'</div>';
  if(name==='慈善赌王')return '<div class="stunt charity">'+winged()+'</div>';
  if(name==='万人嫌')return '<div class="stunt flies">'+flies+'</div>';
  if(name==='大仇得报')return '<div class="stunt snapped"><span>'+propArt('chain')+'</span>✦<span>'+propArt('chain')+'</span></div>';
  return '';
}
export function theatre({state,send,sfx,open}){
  const cues=new Set();
  let queue=[],timer,npcTimer,cool=0,major=false;
  const reduce=()=>document.body.classList.contains('quiet')||matchMedia('(prefers-reduced-motion:reduce)').matches;
  function clear(){
    cues.forEach(clearTimeout);cues.clear();
    clearTimeout(timer);clearTimeout(npcTimer);timer=null;queue=[];major=false;
    stopSpeech($('hostess'));stopSpeech($('bulletin'));
    $('bulletin').hidden=$('hostess').hidden=true;
    $('curtain').replaceChildren();
    document.body.classList.remove('spot');
    $('seats').querySelectorAll('.star').forEach(el=>el.classList.remove('star'));
  }
  const dealer=dealerCommentary(announce);
  function talk(n,j){return announce(script['t'+n+j]);}
  function announce(line){
    const now=Date.now(),s=state();
    if(now<cool||!s?.hand||document.hidden||!document.hasFocus()||$('panel').open||s.stage==='rebuy')return false;
    const box=$('hostess'),n=line.n;
    cool=now+(n===1?8000:14500);
    clearTimeout(npcTimer);
    box.innerHTML=portrait(n)+'<div><b>'+faces[n]+'</b>'+line.zh+'</div>';
    box.hidden=false;
    speak(box,line);
    npcTimer=setTimeout(()=>{box.hidden=true;stopSpeech(box);},Math.max(3500,line.ms+800));
    return true;
  }
  function play(){
    timer=null;
    const s=state(),next=queue.shift();
    if(!next||!s||document.hidden)return;
    if(s.stage==='rebuy'){queue.unshift(next);return;}
    const {i,badges}=next,p=s.players[i],name=badges[0].name,rank=grade(name);
    const ending=['result','finished','rebuy'].includes(s.stage);
    const big=!major&&ending&&rank>=3&&!reduce();
    if(big)major=true;
    const base=reduce()?1500:ms('badge',big?(rank===5?3750:2550):1763);
    const duration=big?titleDuration(name,base):base;
    const box=$('bulletin'),seat=$('seats').children[i];
    box.className='tier'+rank+(big?' epicShow':'')+(name==='家破人亡'&&big?' bankrupt':'');
    box.innerHTML='<div class="billing"><small>'+esc(p.name)+'　·　'+grades[rank]+'称号</small>'+
      '<strong>'+badges.map(b=>b.name).join(' · ')+'</strong><span>'+esc(badges[0].why)+'</span></div>'+
      (big?vignette(name):'')+(i!==s.seat&&p.online?'<button aria-label="点赞" data-kind="like">'+propArt('like')+'</button><button aria-label="丢粪便" data-kind="poop">'+propArt('poop')+'</button>':'');
    for(const btn of box.querySelectorAll('button'))btn.onclick=()=>send({type:'interact',target:i,kind:btn.dataset.kind,hand:s.hand});
    box.hidden=false;seat?.classList.add('star');
    box.dataset.scene=name;
    if(!reduce()){
      const cueAt=(t,fn)=>{const id=setTimeout(()=>{cues.delete(id);if(!box.hidden&&box.dataset.scene===name&&!reduce())fn();},t);cues.add(id);};
      if(big&&titleLines[name]){
        const {line,at}=titleLines[name];
        box.querySelector('.billing span').textContent='金大牙：'+line.zh;
        cueAt(at,()=>speak(box,line));
      }
      if(rank===1||rank===2)sfx('toggle');
      if(big&&name==='逆天改命'){
        cueAt(2290,()=>sfx('tear'));
        cueAt(3260,()=>{sfx('metal');sfx('clap');});
      }else if(big&&name==='家破人亡'){
        box.insertAdjacentHTML('beforeend','<div class="chains">'+propArt('chain').repeat(6)+'</div><div class="dust"></div>');
        sfx('roll');cueAt(1550,()=>sfx('slam'));
      }else if(big){
        const sound={肾宝片:'squish',裸奔:'pull',妻离子散:'stamp',败家子:'roll',悔断肠:'tear',千年老苟:'knock',慈善赌王:'fan',大仇得报:'metal'};
        if(sound[name])cueAt(460,()=>sfx(sound[name]));
      }
    }
    if(big){
      const beam=$('curtain');
      beam.replaceChildren();
      if(seat){
        const r=seat.getBoundingClientRect();
        beam.style.setProperty('--focus-x',r.x+r.width/2+'px');
        beam.style.setProperty('--focus-y',r.y+r.height/2+'px');
      }
      const extra=badges.slice(1).map(b=>b.name);
      const banner=box.querySelector('strong');
      banner.textContent=name;
      if(extra.length)banner.insertAdjacentHTML('afterend','<em>同时获得 · '+extra.join('、')+'</em>');
    }
    if(big&&rank>=4&&name!=='家破人亡'){
      document.body.classList.add('spot');
      for(let n=0;n<18;n++){
        const el=document.createElement('div');el.className='rain';
        el.style.cssText='left:'+((n%2?81:2)+Math.random()*16)+'%;animation-delay:'+Math.random()*1.3+'s';
        el.innerHTML=chip(5000);$('curtain').append(el);setTimeout(()=>el.remove(),3400);
      }
    }
    if(big&&name==='万人嫌')floatAt(i,flies,'buzz');
    if(big&&name==='千年老苟')floatAt(i,propArt('turtle'),'crawl');
    if(big&&name==='慈善赌王'&&seat){
      const start=seat.getBoundingClientRect();
      for(const [k,el] of Array.from($('seats').children).entries()){
        if(i===k||!s.players[k].stack)continue;
        const end=el.getBoundingClientRect(),wing=document.createElement('div');
        wing.className='winged';
        wing.innerHTML=winged();
        wing.style.left=start.x+'px';wing.style.top=start.y+'px';$('curtain').append(wing);
        wing.animate([{opacity:0},{opacity:1,offset:.3},{translate:(end.x-start.x)+'px '+(end.y-start.y)+'px',opacity:0}],
          {duration:1150,delay:k*70,fill:'both'}).onfinish=()=>wing.remove();
      }
    }
    if(big&&name==='大仇得报'&&s.revenge?.[2]===s.hand){
      const [a,b,,count]=s.revenge;
      const points=[a,b].map(k=>$('seats').children[k].getBoundingClientRect());
      const chain=document.createElement('div');
      chain.className='splitChain';
      const [u,v]=points,dx=v.left-u.left,dy=v.top-u.top;
      chain.style.cssText='width:'+Math.hypot(dx,dy)+'px;left:'+(u.left+u.width/2)+'px;top:'+(u.top+u.height/2)+'px;rotate:'+Math.atan2(dy,dx)+'rad';
      chain.innerHTML='<i></i><i></i>';$('curtain').append(chain);
      setTimeout(()=>chain.remove(),1650);
      box.querySelector('.billing span').textContent='击败 '+s.players[b].name+'，结束 '+count+' 连败！';
    }
    if(!reduce())sfx(name==='家破人亡'?'grab':rank===3?'thud':rank>3?'bell':rank===2?'confirmation':'glass');
    timer=setTimeout(()=>{
      if(!reduce()&&seat?.isConnected){
        const r=box.getBoundingClientRect(),to=seat.getBoundingClientRect();
        const tag=document.createElement('b');tag.className='flyTitle';tag.textContent=name;
        tag.style.left=r.x+r.width/2+'px';tag.style.top=r.y+'px';document.body.append(tag);
        tag.animate([{transform:'translate(-50%,0)'},{transform:'translate('+(to.left+to.width/2-r.x-r.width/2)+'px,'+(to.bottom-r.top)+'px) scale(.25)',opacity:0}],{duration:480}).onfinish=()=>tag.remove();
      }
      stopSpeech(box);
      box.hidden=true;seat?.classList.remove('star');$('seats').children[i]?.classList.remove('star');document.body.classList.remove('spot');play();
    },duration);
  }

  function cue(i,badges){
    if(!badges.length)return;
    let row=queue.find(x=>x.i===i);
    if(!row){row={i,badges:[]};queue.push(row);}
    row.badges.push(...badges);
    row.badges.sort((a,b)=>grade(b.name)-grade(a.name));
    queue.sort((a,b)=>grade(b.badges[0].name)-grade(a.badges[0].name));
    if(!timer&&state()?.stage!=='rebuy')timer=setTimeout(play,state()?.awards.length&&state()?.match!=='tour'?1660:350);
  }
  function update(old,s,freshPractice=false){
    const changed=old?.hand!==s.hand||s.match!==old?.match;
    if(changed)clear();
    const body=document.body,live=s.players.filter(p=>p.stack||p.returning||!p.fold&&p.cards.length&&!s.awards.length).length;
    body.dataset.light=!s.hand?'day':s.stage==='finished'?'final':live===2?'duel':live===3?'three':s.hand>=20?'night':s.hand>=10?'neon':'day';
    const fresh=s.paper&&s.paper!==old?.paper;
    if(fresh){
      const paper=$('paperSlip');paper.hidden=false;paper.textContent='晚报 · '+s.paper/5;
      paper.onclick=()=>{paper.hidden=true;open('晚报');};
      setTimeout(()=>{if(state()?.paper===s.paper)paper.hidden=true;},8000);
    }
    // Practice starts on hand one without a lobby snapshot. Never greet a reconnect.
    if(!old&&!freshPractice)return;
    if(!old||s.match!==old.match){
      cool=0;
      dealer(old??{hand:0},s);
      return;
    }
    if(s.stage==='finished'&&old.stage!=='finished'&&!reduce()){
      for(let i=0;i<34;i++){
        const piece=document.createElement('i');piece.className='streamer';
        piece.style.cssText='left:'+(i%2?82+Math.random()*17:Math.random()*17)+'%;animation-delay:'+Math.random()*1.1+'s';
        document.body.append(piece);setTimeout(()=>piece.remove(),4200);
      }
    }
    const end=s.awards.length&&!old.awards.length;
    for(const [i,p] of s.players.entries()){
      const was=old.players[i];if(!was)continue;
      if(was.title!==p.title&&!reduce()){
        floatAt(i,was.title+(was.stack<p.stack?' ↑ ':' ↓ ')+p.title,'evolve');
        $('seats').children[i].querySelector('.rank')?.classList.add('flipRank');
      }
      const earned=p.badges.filter(b=>!was.badges.some(x=>x.name===b.name));
      cue(i,earned);
      if(earned.some(b=>titleLines[b.name])&&!reduce())cool=Date.now()+8500;
      if(earned.some(b=>b.name==='时间管理大师'))talk(4,0);
      if(earned.some(b=>b.name==='上岸'))talk(0,3);
      if(earned.some(b=>b.name==='一贫如洗'))talk(2,0);
      if(p.title==='破产'&&was.title!=='破产'&&!p.bot)talk(0,p.pledged?.length?1:0);
      if(end&&p.won&&p.pledged?.length)talk(0,2);
    }
    if(s.revenge?.[2]===s.hand&&end){
      const [i,j,,n]=s.revenge;
      if(old.players[i].badges.some(b=>b.name==='大仇得报'))cue(i,[{name:'大仇得报',why:'击败 '+s.players[j].name+'，结束 '+n+' 连败。'}]);
    }
    if(queue.length&&!timer&&s.stage!=='rebuy')timer=setTimeout(play,650);
    if(s.stage==='finished'&&old.stage!=='finished')talk(2,1);
    else if(fresh)talk(3,(s.paper/5)%3);
    else if(changed&&live===2&&s.hand>1&&old.players.filter(p=>p.cards.length).length>2)talk(2,2);
    dealer(old,s);
  }
  return {update,talk,clear,cue};
}
