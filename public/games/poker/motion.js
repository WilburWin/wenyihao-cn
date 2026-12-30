import {bank,card,stacks,tower} from './art.js';
import {contacts,dealOrder,ms,patterns,payouts,suspense,wagerTime} from './timing.js';
import {play,haptic,scene,settings} from './foley.js';

const $=s=>document.querySelector(s);
const seats=()=>Array.from($('#seats').children);
const slow=matchMedia('(prefers-reduced-motion: reduce)');
export const calm=()=>slow.matches||document.hidden||document.body.classList.contains('quiet');
const light=()=>innerWidth<610||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4;
const fmt=n=>n.toLocaleString('en-US');
const ease='cubic-bezier(.18,.73,.28,1)';
const plane=document.createElement('div');
plane.id='flightDeck';plane.setAttribute('aria-hidden','true');document.body.append(plane);
const timers=new Set(),running=new Set();
let lastAll=-Infinity,lastRattle=0,currentTable;
function later(t,fn){
  const key=setTimeout(()=>{timers.delete(key);if(!calm())fn();},t);
  timers.add(key);
}
function animate(el,frames,duration,delay=0,easing=ease,remove=false){
  const a=el.animate(frames,{duration,delay,easing,fill:'backwards'});
  running.add(a);
  a.oncancel=a.onfinish=()=>{running.delete(a);if(remove)el.remove();};
  return a;
}
export function stop(){
  timers.forEach(clearTimeout);timers.clear();
  running.forEach(a=>a.cancel());running.clear();
  plane.replaceChildren();lastAll=-Infinity;
  for(const finish of balances.values())finish();
  balances.clear();
  document.body.classList.remove('peeking');
  if(currentTable&&seats().length){
    seats().forEach((el,i)=>{
      const p=currentTable.players[i];if(!p)return;
      el.querySelector('.cash').textContent=fmt(p.stack);
      if(el.querySelector('.bank'))el.querySelector('.bank').innerHTML=bank(p.stack);
    });
    if(!$('#panel[open] .pawnbroker'))scene(currentTable);
  }
}
slow.addEventListener('change',stop);
document.addEventListener('visibilitychange',stop);
function point(el){
  const r=el?.getBoundingClientRect();
  return r?.width?{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}:null;
}
const pan=p=>!p?0:Math.max(-1,Math.min(1,2*p.x/innerWidth-1));
function snapshot(el){
  const at=s=>point(el.querySelector(s)),tag=at('.tag');
  return {tag,bank:at('.bank')||tag,bet:at('.put .stack')||at('.put')||tag,
    chips:Array.from(el.querySelectorAll('.bank .chip'),point).filter(Boolean)};
}
export function capture(){
  return {seats:seats().map(snapshot),dealer:point($('.dealer')),pot:point($('.pot .stack'))};
}
// Keep active card and balance animations mounted across peer updates.
export function drawSeats(s,old,html){
  const root=$('#seats'),nodes=seats();
  if(!old||old.hand!==s.hand||old.match!==s.match||nodes.length!==s.players.length){
    stop();root.innerHTML=html;return;
  }
  const next=document.createElement('template');next.innerHTML=html;
  Array.from(next.content.children).forEach((row,i)=>{
    const el=nodes[i],p=s.players[i],was=old.players[i];
    row.classList.toggle('star',el.classList.contains('star'));
    el.className=row.className;el.style.cssText=row.style.cssText;
    for(const child of Array.from(el.children)){
      const dest=row.querySelector(':scope > .'+child.classList[0]);
      if(!dest){child.remove();continue;}
      if(child.matches('.identity')){
        if(p.stack===was.stack&&child.querySelector('.tag').ariaLabel===dest.querySelector('.tag').ariaLabel){
          const rank=child.querySelector('.rank'),nextRank=dest.querySelector('.rank');
          if(rank.innerHTML!==nextRank.innerHTML)rank.replaceWith(nextRank);
          continue;
        }
        if(p.stack===was.stack){
          const cash=child.querySelector('.cash');
          dest.querySelector('.cash').replaceWith(cash);
        }
        const dealer=child.querySelector('.dealer');
        if(dealer&&dest.querySelector('.dealer'))dest.querySelector('.dealer').replaceWith(dealer);
        child.replaceWith(dest);continue;
      }
      if(child.matches('.bank')&&p.stack===was.stack)continue;
      if(child.matches('.hole')&&child.matches('.pocket')===dest.matches('.pocket')&&p.fold===was.fold&&String(was.cards)===String(p.cards))continue;
      if(child.outerHTML!==dest.outerHTML)child.replaceWith(dest.cloneNode(true));
    }
    for(const child of Array.from(row.children)){
      if(!el.querySelector(':scope > .'+child.classList[0]))el.append(child);
    }
  });
}
function obj(cls,html,p,width){
  const el=document.createElement('div');
  el.className=cls;el.innerHTML=html;
  el.style.cssText='left:'+p.x+'px;top:'+p.y+'px;width:'+width+'px';
  plane.append(el);return el;
}
const shift=(x,y)=>'translate('+x+'px,'+y+'px)';
function flipFace(el,delay,dur,slide=0){
  const back=document.createElement('span');
  back.className='facing';back.innerHTML=card(null);el.append(back);
  animate(back,[{opacity:1},{opacity:1,offset:.49},{opacity:0,offset:.5},{opacity:0}],dur,delay,'linear',true);
  animate(el,[
    {transform:shift(slide,-9)+' rotate(-7deg)',opacity:0},
    {transform:shift(slide,-6)+' rotate(-5deg)',opacity:1,offset:.15},
    {transform:'perspective(380px) rotateY(88deg) translateY(-8%) skewY(-8deg)',offset:.5},
    {transform:'perspective(380px) rotateY(-16deg) translateY(-3%)',offset:.78},
    {transform:'none'}
  ],dur,delay,'linear');
  const pos=pan(point(el));
  later(delay+dur*.51,()=>play('place',pos));
}
function deal(s,now){
  const order=dealOrder(s.players,s.dealer),rail=point($('.dealer'))||now[s.dealer].tag;
  const shoe={x:rail.x*.76+innerWidth*.12,y:rail.y*.76+innerHeight*.12};
  const step=Math.min(ms('deal',87),760/Math.max(1,order.length-1));
  const pack=obj('shoe',card(null),shoe,Math.min(38,innerWidth*.065));
  animate(pack,[{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.8},{opacity:0}],order.length*step+300,0,'linear',true);
  const rows=seats();
  order.forEach(([i,k],index)=>{
    const el=rows[i].querySelector('.hole').children[k];
    const end=point(el);if(!end)return;
    const dx=shoe.x-end.x,dy=shoe.y-end.y;
    const dur=ms('deal',318),delay=index*step;
    const flying=obj('ticket',card(null),end,el.offsetWidth);
    animate(flying,[
      {transform:shift(dx,dy)+' rotate(-27deg) scale(.76)',opacity:.35},
      {transform:shift(dx*.39,dy*.42-16)+' rotate(12deg) skewY(-5deg) scale(1.04)',opacity:1,offset:.46},
      {transform:shift(-dx*.02,-dy*.02)+' rotate('+(k?11:-12)+'deg)',offset:.86},
      {transform:'rotate('+(k?8:-9)+'deg)'}
    ],dur,delay,'ease-out',true);
    animate(el,[{opacity:0},{opacity:1}],90,delay+dur-76);
    if(index%Math.ceil(order.length/12)===0)later(delay,()=>play('slide',pan(shoe),pan(end),.6));
  });
}
function board(s,old,start){
  const cards=$('.board').children,drama=!start&&suspense(old);
  const count=start?0:old.board.length;
  if(s.board.length<=count)return;
  if(!count)play('fan',-.25,.25);
  if(drama){
    scene('silence');
    animate($('.cloth'),[{filter:'brightness(1)'},{filter:'brightness(.65)',offset:.45},{filter:'brightness(1)'}],870);
    later(750,()=>scene(s));
  }
  for(let k=count;k<s.board.length;k++){
    const dur=ms('card',drama?535:390);
    if(s.second)flipFace($('#center .board[data-lane=乙]').children[k],(k-count)*91+285,dur,18);
    flipFace(cards[k],drama?175:(k-count)*91,dur,!count?(1-k)*(cards[k].offsetWidth+8):16);
  }
}
const balances=new Map();
function balance(i,from,to,start,end){
  const row=seats()[i],cash=row.querySelector('.cash'),rack=row.querySelector('.bank');
  let active=true,frame,level=-1;
  const finish=()=>{
    active=false;cancelAnimationFrame(frame);
    cash.textContent=fmt(to);if(rack)rack.innerHTML=bank(to);
    balances.delete(i);
  };
  balances.get(i)?.();balances.set(i,finish);
  function tick(t){
    if(!active)return;
    const x=Math.max(0,Math.min(1,(t-start)/Math.max(1,end-start)));
    if(x===1||!cash.isConnected||calm()){finish();return;}
    const part=x*x*(3-2*x);
    cash.textContent=fmt(Math.round(from+(to-from)*part));
    const steps=light()?4:7,k=Math.floor(part*steps);
    if(rack&&k!==level){
      level=k;rack.innerHTML=bank(Math.round(from+(to-from)*k/steps));
      if(k&&rack.lastElementChild)animate(rack.lastElementChild,[{translate:'0 -4px'},{translate:'0 1px'},{}],130);
    }
    frame=requestAnimationFrame(tick);
  }
  tick(performance.now());
}
function trail(a,b,delay){
  const dist=Math.hypot(b.x-a.x,b.y-a.y);
  if(dist<48||light())return;
  const line=obj('nap','',{x:(a.x+b.x)/2,y:(a.y+b.y)/2},dist*.85);
  line.style.rotate=Math.atan2(b.y-a.y,b.x-a.x)+'rad';
  animate(line,[{scale:'0 1',opacity:0},{scale:'1 1',opacity:.38,offset:.25},{opacity:0}],950,delay,'ease-out',true);
}
function slide(amount,src,dest,dur,delay=0,compact=false){
  if(!amount||!src||!dest)return;
  const towers=stacks(amount,true),layers=[];
  const size=compact||plane.childElementCount>27?99:amount<1000?1:light()?5:3;
  towers.forEach((group,j)=>{
    for(let k=0;k<group.length;k+=size)layers.push({j,coins:group.slice(k,k+size)});
  });
  const gap=Math.min(46,Math.max(20,dur*.32/layers.length)),flight=dur-gap*(layers.length-1);
  const width=Math.max(13,Math.min(innerWidth*.048,innerHeight*.043,36));
  if(!compact)trail(src,dest,delay);
  const routes=layers.map(({j,coins},k)=>({
    mass:coins.length,a:src.chips?.[j]||src,
    b:{x:dest.x+(j-(towers.length-1)/2)*width*.54,y:dest.y-k*1.2}
  }));
  const physical=!compact&&layers.length>1&&plane.childElementCount<26;
  const motion=physical?contacts(routes,width,flight,gap):null;
  if(motion?.impact&&motion.impact<flight*.6)later(delay+motion.impact,()=>play('clack',(pan(src)+pan(dest))/2,pan(dest),.38));
  layers.forEach(({coins},k)=>{
    const {a,b}=routes[k];
    const el=obj('porcelain',tower(coins),b,width);
    if(!compact&&coins.length===1&&k===0)animate(el.firstChild,[
      {transform:'rotate(0) scaleY(1)'},{transform:'rotate(95deg) scaleY(.55)',offset:.46},
      {transform:'rotate(172deg) scaleY(.9)',offset:.78},{transform:'rotate(180deg)'}
    ],flight,delay,'ease-out');
    const dx=a.x-b.x,dy=a.y-b.y,twist=(k%2?1:-1)*(9+Math.random()*14);
    if(motion){
      const frames=motion.paths[k].map(({offset,x,y,spin})=>({
        offset,opacity:Math.min(1,offset*10,(1-offset)*10),
        transform:shift(x,y)+' rotate('+twist*spin+'deg)'
      }));
      animate(el,[{transform:shift(dx,dy)+' rotate('+twist+'deg)',opacity:0},...frames,
        {transform:'none',opacity:0}],flight,delay+gap*k,'linear',true);
      return;
    }
    animate(el,[
      {transform:shift(dx,dy)+' rotate('+twist+'deg) scale(.97)',opacity:0},
      {opacity:1,offset:.1},
      {transform:shift(dx*.33+twist*.39,dy*.33-7)+' rotate('+(-twist*.6)+'deg)',offset:.48},
      {transform:shift(-dx*.028,-dy*.028)+' rotate('+twist*.17+'deg)',offset:.8},
      {transform:shift(dx*.01,dy*.01),opacity:1,offset:.94},
      {transform:'none',opacity:0}
    ],flight,delay+gap*k,'ease-in-out',true);
  });
  later(delay,()=>play(amount>=1000?'push':'lay',pan(src),pan(dest),compact?.5:.85));
  later(delay+flight*.79,()=>play(layers.length>1?'clack':'stack',pan(dest),pan(dest),compact?.4:.8));
  if(!compact&&amount>=3000)later(delay+dur-80,()=>play('heap',pan(dest)));
}
function allIn(el,dur,value){
  const recent=performance.now()-lastAll<1450;
  lastAll=performance.now();
  if(!recent){
    const shade=obj('velvet','',{x:innerWidth/2,y:innerHeight/2},innerWidth);
    animate(shade,[{opacity:0},{opacity:1,offset:.34},{opacity:0}],1330,0,'ease',true);
  }
  let plaque=el.querySelector('.ingot');
  if(!plaque){
    const at=point(el.querySelector('.put'))||point(el);
    plaque=obj('ingot flashBet','ALL IN · '+fmt(value),at,98);
    animate(plaque,[{opacity:1},{opacity:0}],200,dur*.95,'linear',true);
  }
  if(plaque)animate(plaque,[{opacity:0,transform:'translateY(-105%) rotate(-14deg) scale(1.25)'},
    {opacity:1,transform:'translateY(3px) scale(1.04,.91)',offset:.72},
    {transform:'translateY(-2px)',offset:.85},{transform:'none'}],recent?230:420,dur*.38);
  later(dur*.38+(recent?165:300),()=>{
    play('metal',pan(point(el)));if(el.matches('.me'))haptic([18,33,26]);
    animate(el,[{translate:'0 0'},{translate:'1px 2px'},{translate:'-1px -1px'},{translate:'0 0'}],145);
  });
}
export function perform(old,s,prev,resumed){
  currentTable=s;
  if(!$('#panel[open] .pawnbroker'))scene(s);
  const start=old?.hand!==s.hand||old?.match!==s.match;
  const ending=!!s.awards.length;
  if(!s.hand||resumed||calm()||start&&ending)return;
  const now=seats().map(snapshot),rows=seats(),epoch=performance.now();
  const pot=point($('.pot .stack,.payout .stack'))||point($('#center'));
  const street=!start&&s.board.length>old.board.length;
  const paid=ending&&!old?.awards.length;
  if(start){
    if(s.hand>1)play('shuffle',-.42,.24,.36);
    deal(s,now);
    const d=$('.dealer'),to=point(d);
    if(to&&prev.dealer)animate(d,[{transform:shift(prev.dealer.x-to.x,prev.dealer.y-to.y)+' rotate(-620deg)'},{transform:'none'}],660);
  }
  if(!ending&&(start||street))board(s,old,start);
  if(!start&&old.turn>=0&&old.turn!==s.turn&&s.players[old.turn]?.last==='过牌')play('knock',pan(now[old.turn].tag));
  let flips=0,slowest=0;
  const closing=new Map();
  if(!ending&&s.pot!==(old?.pot||0)){
    const el=$('.pot b'),from=start?0:old.pot;
    const change=s.pot-from;
    const duration=wagerTime(change,s.big,s.players.some((p,i)=>!p.stack&&p.cards.length&&!p.fold&&(start||old.players[i]?.stack>0)),start);
    const count=t=>{
      if(!el?.isConnected)return;
      const at=calm()?1:Math.max(0,Math.min(1,(t-epoch)/duration));
      el.textContent=fmt(from+Math.round(change*(1-(1-at)**2)));
      if(at<1)requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  }
  s.players.forEach((p,i)=>{
    const was=!start&&old?.players[i],row=rows[i],a=prev.seats[i]||now[i];
    if(!start&&s.show&&!old.show&&i!==s.seat&&!p.fold&&p.cards[0]!=null){
      Array.from(row.querySelectorAll('.hole .card')).forEach((el,j)=>flipFace(el,flips*57+j*42,345));
      flips++;
    }
    if((street||paid)&&was?.in)slide(was.in,a.bet,pot,415,i*22,true);
    if(was&&!was.fold&&p.fold){
      play('shove',pan(a.tag),0);
      const fold=obj('ticket',card(null),a.tag,Math.min(40,innerWidth*.065));
      animate(fold,[{transform:'rotate(-8deg)'},{transform:shift((pot.x-a.tag.x)*.53,(pot.y-a.tag.y)*.53)+' rotate(68deg)',opacity:0}],425,0,'ease',true);
    }
    const before=was?was.stack:p.stack+p.in;
    if(!start&&ending&&!paid){
      if(before!==p.stack)balance(i,before,p.stack,epoch+250,epoch+650);
      return;
    }
    // A river call and the payout can arrive in the same snapshot. The
    // increase in the pot is not the amount called if there was a refund.
    const spent=paid?(i===old.turn&&!p.fold?Math.min(before,Math.max(0,old.bet-was.in)):0):before-p.stack;
    if(paid)closing.set(i,before-spent);
    if(paid&&p.stack>before-spent+p.won){
      // Uncalled bets return to the contributor; never send them to a pot winner.
      slide(p.stack-before+spent-p.won,pot,now[i].bank,580,425,true);
    }
    if(!spent){
      if(paid&&!p.won&&p.stack!==before)balance(i,before,p.stack,epoch+350,epoch+750);
      return;
    }
    const all=spent>0&&spent===before&&!p.fold&&p.cards.length;
    const dur=wagerTime(spent,s.big,all,start);
    if(spent>0){
      const direct=paid||street;
      slide(spent,{...a.bank,chips:a.chips},direct?pot:now[i].bet,dur);
      if(all)allIn(row,dur,(was?.committed||0)+spent);
      slowest=Math.max(slowest,dur);
      if(!direct)row.querySelectorAll('.put .chip').forEach((el,k)=>animate(el,[{opacity:0,scale:'.8'},{opacity:1,scale:'1'}],155,dur*.62+k*39));
    }
    balance(i,before,paid?before-spent:p.stack,epoch,epoch+dur*.86);
  });
  if(paid){
    const parts=payouts(s.awards),dur=ms('win',975),gap=Math.min(220,850/Math.max(1,parts.length-1));
    const arrivals=new Map();
    parts.forEach(({i,value},k)=>{
      const delay=Math.max(s.show?1130:550,slowest)+k*gap;
      slide(value,pot,now[i].bank,dur,delay,parts.length>4);
      arrivals.set(i,[arrivals.get(i)?.[0]??delay+dur*.57,delay+dur]);
    });
    for(const [i,[a,b]] of arrivals){
      const p=s.players[i],from=closing.get(i);
      if(from!==old.players[i].stack){
        later(slowest,()=>{if(rows[i].isConnected&&currentTable.players[i]?.stack===p.stack)balance(i,from,p.stack,epoch+a,epoch+b);});
      }else balance(i,from,p.stack,epoch+a,epoch+b);
      rows[i].querySelectorAll('.put .chip').forEach(el=>animate(el,[{opacity:0},{opacity:1}],180,a));
    }
    if(!s.players[s.seat].stack&&old.players[s.seat].cards.length)later(2550,()=>play('bust'));
  }
}
export function highlight(result,s,cycle){
  const {player:p,rank:score}=result;
  if(!s.show||!patterns[score.hand]||!score.best)return;
  const pattern=patterns[score.hand],rank=Object.keys(patterns).indexOf(score.hand);
  const pairs=[...Array.from($('.focusLane').children,(el,k)=>[el,(result.run?s.second:s.board)[k]]),
    ...Array.from($('.winning-hole').children,(el,k)=>[el,p.cards[k]])];
  for(const [el,c] of pairs){
    const index=score.best.indexOf(c);
    if(index<0)continue;
    const start=610+pattern[index];
    if(el.parentElement.matches('.board'))animate(el,[{translate:'0 0'},{translate:'0 -56%',offset:.83},{translate:'0 -50%'}],470,start);
    const trace=document.createElement('i');trace.className='gilt';
    trace.innerHTML='<svg viewBox="0 0 100 145"><rect pathLength="1" x="1" y="1" width="98" height="143" rx="7"/></svg>';
    el.append(trace);
    animate(trace.querySelector('rect'),[{strokeDashoffset:'1'},{strokeDashoffset:'0'}],540,start);
    animate(el,[{outlineColor:'transparent',boxShadow:'0 4px 7px #0008'},
      {outlineColor:'#fffbc4',boxShadow:'0 0 22px #ffd461'},{}],530,start);
    // Grouped ranks close in together; straights run in order and flushes fan.
    const lean=index%2?-1:1;
    const accents=[
      [index===0?1.09:1,0], [index<2?1.065:1,index<2?lean*3:0],
      [index<4?1.05:1,index<4?lean*-4:0], [index<3?1.08:1,index<3?(index-1)*4:0],
      [1.07,-3], [1.045,(index-2)*3], [index<3?1.07:1.05,index<3?-3:3],
      [index<4?1.09:1,0], [1.075,(index-2)*2], [1.1,index-2]
    ];
    const [scale,tilt]=accents[rank];
    animate(el,[{scale:'1'},{scale:String(scale),rotate:tilt+'deg'},{scale:'1'}],430,start+270);
    if(rank>=8){
      const glint=document.createElement('i');glint.className='royalRay';el.append(glint);
      animate(glint,[{backgroundPosition:'120% 0',opacity:0},{opacity:1},{backgroundPosition:'-20% 0',opacity:0}],570,start+330,'ease',true);
    }
  }
  if(!cycle)later(715,()=>play('win'+rank));
  const name=$('.laureate span');
  if(name){
    name.dataset.accent=rank;
    animate(name,[{opacity:0,letterSpacing:'.18em'},{opacity:1,letterSpacing:'0em'}],550,540);
  }
}

function rattle(target){
  const rack=target.closest('.me .bank');
  if(!rack||calm()||performance.now()-lastRattle<700)return;
  lastRattle=performance.now();
  Array.from(rack.children).forEach((el,i)=>animate(el,[{rotate:'0deg'},{rotate:'8deg',translate:'0 -15%'},{rotate:'-4deg'},{}],430,i*60));
  play('push',pan(point(rack)));
}
const root=$('#seats');
root.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')rattle(e.target);});
root.addEventListener('pointerdown',e=>{
  rattle(e.target);
  if(e.target.closest('.me .hole:not(.pocket)'))peek(true);
});
function peek(on){
  if(on&&!document.body.classList.contains('peeking')){play('fan');haptic(7);}
  document.body.classList.toggle('peeking',on);
}
root.addEventListener('keydown',e=>{if(e.target.matches('.me .hole:not(.pocket)')&&[' ','Enter'].includes(e.key)){e.preventDefault();peek(true);}});
for(const ev of ['pointerup','pointercancel','blur','keyup'])window.addEventListener(ev,()=>peek(false));
document.body.classList.toggle('conceal',settings.peek);
