import {familyLetter,afterHand,rabbitCaption,afterEffects} from './afterhours.js';
import {phone,pocket,cover} from './pocket.js';
import {route,monitor} from './link.js';
import {bindBook} from './book.js';
import {theatre,grade,grades,wheel,gesture} from './stage.js';
import {payouts} from './timing.js';
import {script} from './dialogue.js';
import {play as sfx,mixer,haptic,scene,stopSpeech} from './foley.js';
import {capture,drawSeats,perform,stop,calm,highlight} from './motion.js';
import {portrait as actor,speak,propArt,throwProp} from './cast.js';
import {reactions,gestures,CAPACITY,titles,specialFor,nextSpecial,pledges,BUY_IN,GIFT,quips,poolName} from './rules.js';
import {pages,prop} from './guide.js';
import {chip,card,pile,bank,materials} from './art.js';

const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US');
const esc=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const npcSpace=matchMedia('(max-aspect-ratio:6/5) and (min-height:700px)');
function placeHostess(){
  const parent=phone.matches&&npcSpace.matches&&!state?.awards.length?$('play'):document.body;
  if($('hostess').parentElement!==parent)parent.append($('hostess'));
}
npcSpace.addEventListener('change',placeHostess);
const panel=$('panel'),portrait=matchMedia('(max-aspect-ratio:6/5)');
let state,room='',socket,retry,toastTimer,token='',ends=0,busy=false,chosenBots=0;
const saved=key=>sessionStorage.getItem('poker-'+key);
const remember=(key,value)=>sessionStorage.setItem('poker-'+key,value);
const button=(id,text,kind='',disabled=false)=>'<button id="'+id+'" class="'+kind+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
const emblem='<svg><use href="#logo"/></svg>';
let sample,studio;
const express=body=>{
  if(sample){
    if(body.type==='archive')book.receive(sample.archive);
    if(body.type==='gesture')gesture({seat:0,label:body.label});
    if(body.type==='pin'){state.players[0].featured=body.name;render(state);}
    if(body.type==='interact'&&body.kind!=='gift')react({from:0,target:body.target,kind:body.kind});
    return;
  }
  if(socket?.readyState===1)socket.send(JSON.stringify({...body,match:state?.match}));
};
const book=bindBook({get:()=>state,dialog,send:express,medals});
const stageFx=theatre({state:()=>state,send:express,sfx,open:book.open});
document.body.classList.toggle('quiet',localStorage.getItem('poker-quiet')==='yes');
mixer(dialog,()=>{stop();stageFx.clear();});
materials();
$('art').innerHTML='<div class="fan">'+[8,22,49,24,12].map((c,i)=>card(c).replace('class="card','style="--angle:'+(i-2)*19+'deg" class="card')).join('')+'</div>'+
  chip(100,9)+chip(1000,5)+chip(50)+chip(1000,10)+chip(5000,4)+chip(100);
function toast(text){
  clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3000);
}
function dialog(title,html,kind=''){
  cover(true);
  stopSpeech(panel);
  if(panel.dataset.kind!==kind)panel.scrollTop=0;
  if(panel.dataset.kind==='demo'&&kind!=='demo')scene(state);
  panel.dataset.kind=kind;$('panelTitle').textContent=title;
  $('content').innerHTML=html;
  if(!panel.open)panel.showModal();
}
panel.querySelector('.close').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel){
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
}};
function guide(start=0){
  const tabs=Object.keys(pages);
  dialog('游戏规则','<nav class="tabs">'+tabs.map((t,i)=>button('tab'+i,t)).join('')+
    '</nav><div id="lesson"></div>'+button('motion',''),'guide');
  const refresh=()=>$('motion').textContent='精简动效：'+(document.body.classList.contains('quiet')?'已开启':'已关闭');
  refresh();
  $('motion').onclick=()=>{
    localStorage.setItem('poker-quiet',document.body.classList.toggle('quiet')?'yes':'no');stop();stageFx.clear();refresh();
  };
  const show=i=>{
    tabs.forEach((_,j)=>$('tab'+j).setAttribute('aria-pressed',String(i===j)));
    $('lesson').innerHTML=pages[tabs[i]]();
    $('lesson').scrollTop=0;
    if($('previewLoan'))$('previewLoan').onclick=()=>pawnshop(true);
  };
  tabs.forEach((_,i)=>$('tab'+i).onclick=()=>show(i));
  show(start);
}
$('rules').onclick=()=>guide();
$('honors').onclick=()=>medals(state.seat);
let badgePage=0;
setInterval(()=>{
  if(!state||document.hidden)return;
  badgePage++;
  for(const el of document.querySelectorAll('[data-medals] .rank')){
    const p=state.players[el.parentElement.dataset.medals];
    if((p.badges.length>1||p.privateBluff)&&!el.matches(':focus-within,:hover'))el.innerHTML=badgeList(p);
  }
},3900);
function titleInfo(p){
  const notes=['独占至少半桌满员开局的筹码。','本金翻了三倍，能左右一桌的走势。','筹码已是起始金额的两倍。','家底比开局厚了至少一半。','有了盈余，坐稳东家。','手头宽裕，进退自如。','尚可温饱，筹码得精打细算。','手头见底，翻身看下一手。','本手结算后，筹码归零。'];
  const i=titles.findIndex(([,name])=>name===p.title);
  let why='全部筹码已入池，等待结算。';
  if(i>=0){
    const min=titles[i][0],max=i?titles[i-1][0]-1:null;
    const range=!i?fmt(min)+' 及以上':min===max?fmt(min):fmt(min)+'–'+fmt(max);
    why=notes[i]+' 可用筹码：'+range+' 枚。';
  }
  const list=[{name:p.title,kind:'wealth',why},...p.badges];
  if(p.privateBluff&&!list.some(b=>b.name==='诈金花出身'))list.push({
    name:'诈金花出身',hand:p.privateBluff,kind:'event',private:true,
    why:'以高牌下注迫使全桌弃牌。仅你可见，主动在回放中公开最佳诈唬底牌后才会全桌通报。'
  });
  return list;
}
function badgeList(p,full=false){
  const chips=titleInfo(p);
  const stamp=b=>'<button type="button" class="stamp tier'+grade(b.name)+'" data-badge="'+b.name+'" aria-label="查看称号：'+b.name+'"><i class="'+b.kind+'">'+b.name+'</i></button>';
  if(full)return chips.map(b=>'<div>'+stamp(b)+'<span>'+esc(b.why)+(b.hand?' · 第 '+b.hand+' 手':'')+'</span></div>').join('');
  const latest=[chips[0]];
  const pinned=p.badges.find(x=>x.name===p.featured);
  const extra=chips.slice(1).filter(x=>x!==pinned);
  if(pinned)latest.push(pinned);
  // Cycle every badge, keeping the wealth title pinned even on ten-seat phones.
  if(extra.length){
    const first=extra[(pinned?Math.floor(badgePage/2):badgePage)%extra.length];
    if(!pinned||pinned.name.length+first.name.length<=5)latest.push(first);
    else if(badgePage%2)latest.splice(1,1,first);
    if(!pinned&&extra.length>1){
      const second=extra[(badgePage+1)%extra.length];
      if(first.name.length+second.name.length<=5)latest.push(second);
    }
  }
  return latest.map(stamp).join('')+(chips.length>latest.length?'<small>+'+(chips.length-latest.length)+'</small>':'');
}
function medals(seat){
  const list=[seat,...state.players.map((_,i)=>i).filter(i=>i!==seat).sort((a,b)=>state.players[b].stack-state.players[a].stack)];
  const nav=state.hand?'<nav class="tabs">'+['人生','晚报','回放',...(state.stage==='finished'?['颁奖']:[])].map(t=>'<button data-book="'+t+'">'+t+'</button>').join('')+'</nav>':'';
  dialog('本场荣誉榜',nav+list.map(i=>{
    const p=state.players[i];
    return '<section class="medals" data-medals="'+i+'"><h3>'+esc(p.name)+' · '+fmt(p.stack)+(p.featured?'　★ '+p.featured:'')+'</h3>'+badgeList(p,true)+'</section>';
  }).join(''),'medals');
  panel.dataset.seat=seat;
  for(const b of panel.querySelectorAll('[data-book]'))b.onclick=()=>book.open(b.dataset.book,seat);
}
function explainBadge(seat,name){
  const p=state.players[seat],b=titleInfo(p).find(b=>b.name===name);
  if(!b)return;
  const kind={wealth:'财富称号',hand:'牌型称号',event:'事件称号',debt:'放贷绰号'}[b.kind];
  dialog('「'+b.name+'」','<p class="legend">'+grades[grade(name)]+' · '+kind+' · '+esc(p.name)+(b.hand?' · 第 '+b.hand+' 手':'')+'</p>'+
    '<p>'+esc(b.why)+'</p>'+(state.hand&&seat===state.seat&&!b.private&&b.kind!=='wealth'?button('pin',p.featured===name?'取消主称号':'设为主称号'):'')+button('allBadges','查看本场荣誉榜','primary'),'meaning');
  if($('pin'))$('pin').onclick=()=>{express({type:'pin',name:p.featured===name?'':name});panel.close();};
  $('allBadges').onclick=()=>medals(seat);
}
function badgeClick(e){
  const target=e.target.closest('[data-medals]');
  if(!target)return;
  const name=e.target.closest('[data-badge]')?.dataset.badge;
  const seat=+target.dataset.medals;
  if(name)explainBadge(seat,name);
  else if(seat===state.seat&&state.hand&&target.closest('#seats'))selfMenu();
  else if(seat!==state.seat&&state.hand&&target.closest('#seats'))interactions(seat);
  else if(target.closest('#seats'))medals(seat);
}
function selfMenu(){
  dialog('我的座位','<div class="wheel">'+wheel()+'</div>'+button('mine','查看人生履历')+button('myRanks','称号与荣誉榜','primary'),'self');
  $('mine').onclick=()=>book.open('人生');$('myRanks').onclick=()=>medals(state.seat);
  for(const el of panel.querySelectorAll('[data-gesture]'))el.onclick=()=>{
    panel.close();express({type:'gesture',label:gestures[+el.dataset.gesture],hand:state.hand});
  };
}
function interactions(i){
  const p=state.players[i],me=state.players[state.seat];
  const canGive=state.stage==='result'&&!state.gifted&&me.stack>GIFT&&p.stack>0;
  const reason=!p.online?'对方已离线':state.gifted?'本手已赠送':canGive?'赠送直接扣除你的 '+GIFT+' 枚筹码':'结算后可送一次，赠送后双方都需有余筹';
  const d=state.links?.[i];
  const duel=d?'<h3>恩怨录 · '+(d.tags.join(' / ')||'初交锋')+'</h3><p>交锋 '+d.games+' 次 · 你胜 '+d.wins+' 次 · '+(d.games?Math.round(d.wins/d.games*100)+'%':'—')+
    '<br>大额交锋 '+d.large+' 次 · 令对方破产 '+d.knockouts+' 次 · 被对方打空 '+(d.bustedBy||0)+' 次'+
    '<br>共同破产 '+(d.together||0)+' 次 · 复仇 '+(d.revenges||0)+' 次'+
    '<br>净'+(d.net<0?'输 ':'赢 ')+fmt(Math.abs(d.net))+' 枚 · 被丢 '+(d.received||0)+' 次'+(d.streak<0?' · 连败 '+(-d.streak)+' 次':'')+'</p>':'<p>尚未交锋</p>';
  dialog(p.name+' · '+fmt(p.stack),'<div class="interactions">'+Object.entries(reactions).map(([kind,[label]])=>
    button('react-'+kind,'<span>'+propArt(kind)+'</span>'+label,'',
      !p.online||kind==='gift'&&!canGive||kind==='hurry'&&state.turn!==i)).join('')+
    '</div><p>'+reason+'</p>'+duel+button('viewPlayer','查看对方荣誉','primary'),'social');
  panel.dataset.seat=i;
  $('viewPlayer').onclick=()=>medals(i);
  for(const kind of Object.keys(reactions))$('react-'+kind).onclick=()=>{
    panel.close();
    express({type:'interact',target:i,kind,hand:state.hand});
  };
}
function react(event){
  if(Object.hasOwn(reactions,event.kind))throwProp(event,reactions[event.kind][1]);
}
$('seats').onclick=badgeClick;
$('content').addEventListener('click',badgeClick);
function showdowns(){
  if(!state.show)return [];
  return payouts(state.awards).map(({pool:j,i,value})=>{
    const a=state.awards[j],p=state.players[i],rank=a.run?p.other:p;
    return {player:p,amount:value,run:a.run,rank,
      pool:poolName(a,j)+(a.winners.length>1?' · 平分所得':'')};
  });
}
function history(){
  const board=state.board.length?'<h3>第 '+state.hand+' 手 · '+(state.second?'甲路':'')+'公共牌</h3>'+miniCards(state.board):'';
  const results=showdowns().map(({pool,player:p,rank})=>'<h3>'+pool+' · '+esc(p.name)+' · '+rank.hand+'</h3>'+miniCards(rank.best)).join('');
  dialog('牌局记录',board+(state.second?'<h3>乙路公共牌</h3>'+miniCards(state.second):'')+
    (state.rabbit?'<h3>兔子狩猎 · 未计入结算</h3>'+miniCards(state.rabbit):'')+results+'<ul>'+state.log.map(ev=>'<li class="'+ev.type+'">'+esc(ev.text)+'</li>').join('')+'</ul>','log');
}
$('historyBtn').onclick=history;
function invite(){
  if(state?.practice)return;
  const url=location.origin+location.pathname+'?room='+room;
  navigator.clipboard?.writeText(url).then(()=>toast('邀请链接已复制 · 房间 '+room)).catch(()=>toast('请分享房间号 '+room));
  if(!navigator.clipboard)toast('请分享房间号 '+room);
}
$('room').onclick=invite;
function entry(create,code=''){
  dialog(create?'创建好友房':'加入好友房','<form id="enter">'+
    '<label>牌桌昵称<input id="nickname" required maxlength="8" autocomplete="off" placeholder="输入昵称" value="'+esc(localStorage.getItem('poker-name')||'')+'"></label>'+
    (create?'<p>最多 10 人，可用电脑补位。创建后复制链接邀请好友，每人起始 10,000 筹码。</p>':
      '<label>六位房间号<input id="number" inputmode="numeric" pattern="[0-9]{6}" placeholder="输入房间号" maxlength="6" required value="'+code+'"></label>')+
    button('enterBtn',create?'创建房间':'加入房间','primary')+'</form>');
  $('enter').onsubmit=e=>{
    e.preventDefault();
    const name=$('nickname').value.trim();if(!name){$('nickname').focus();return;}
    localStorage.setItem('poker-name',name);
    const joinCode=create?null:$('number').value;
    panel.close();
    connect({type:create?'create':'join',name},joinCode);
  };
}
$('create').onclick=()=>entry(true);
$('join').onclick=()=>entry(false);
$('practiceBtn').onclick=()=>connect({type:'create',practice:true,name:localStorage.getItem('poker-name')||'玩家'});
function reset(){
  clearTimeout(retry);clearTimeout(resultTimer);clearTimeout(awardTimer);awardTimer=null;announcements=[];$('toast').hidden=true;token='';state=null;busy=false;chosenBots=0;
  stop();scene(null);stageFx.clear();book.clear();$('paperSlip').hidden=true;delete document.body.dataset.light;
  const old=socket;socket=null;old?.close();
  sessionStorage.removeItem('poker-seat');window.history.replaceState(null,'',location.pathname);
  document.body.classList.remove('playing');panel.close();
  delete document.querySelector('.table').dataset.mood;
  $('encounter').hidden=true;
  document.querySelector('.table').classList.remove('full','triple');
  for(const id of ['play','room','dock','honors','historyBtn','special','lender','latency'])$(id).hidden=true;
  $('lobby').hidden=$('intro').hidden=false;
  $('seats').replaceChildren();$('center').replaceChildren();
}
$('exit').onclick=e=>{
  if(sample){e.preventDefault();location.replace(location.pathname+'?lobby');return;}
  if(!socket&&!token)return;
  e.preventDefault();
  dialog('确定离桌？','<p>离桌后不能恢复当前席位，剩余筹码不会带入下一场。</p>'+button('leave','确认离桌','primary'));
  $('leave').onclick=()=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({type:'leave'}));
    reset();
  };
};
function connect(request,code,fallback=false){
  if(socket)return;
  const link=route(location,code,fallback);
  room=link.room;
  toast(token?'正在重连…':'正在入座…');
  const ws=socket=new WebSocket(link.url);
  const canFallback=link.ecs&&request.type==='create';
  let pong,opened=false;
  const timeout=setTimeout(()=>{if(socket===ws&&!opened)ws.close();},canFallback?3200:10000);
  ws.onopen=()=>{
    if(socket!==ws)return;
    opened=true;
    ws.send(JSON.stringify(request));
    pong=monitor(ws,link.label,$('latency'));
  };
  ws.onmessage=e=>{
    if(socket!==ws)return;
    const msg=JSON.parse(e.data);
    if(msg.pong)return pong?.();
    if(msg.left)return;
    if(Object.hasOwn(msg,'repayment')&&!msg.players){
      busy=false;state.repayment=msg.repayment;
      controls();lenderStatus();
      toast(msg.repayment?'已预约 · 本手结算后自动扣款':'已取消预约');return;
    }
    if(msg.archive)return book.receive(msg.archive);
    if(msg.socialLinks){state.links=msg.socialLinks;return;}
    if(msg.gesture)return gesture(msg.gesture);
    if(msg.profile){
      const {seat,badges,featured}=msg.profile,p=state.players[seat];
      stageFx.cue(seat,badges.filter(b=>!p.badges.some(x=>x.name===b.name)));
      Object.assign(p,{badges,featured});
      $('seats').children[seat].querySelector('.rank').innerHTML=badgeList(p);
      if(panel.open&&panel.dataset.kind==='medals')medals(+panel.dataset.seat);
      return;
    }
    if(msg.reaction){
      if(msg.reaction.kind==='poop')stageFx.talk(4,Math.random()<.5?1:2);
      return react(msg.reaction);
    }
    if(msg.error){
      busy=false;
      if(!state||(request.type==='resume'&&!ws.resumed))reset();
      else controls();
      toast(msg.error);return;
    }
    if(msg.token){
      token=msg.token;ws.resumed=true;
      remember('seat',JSON.stringify({room,token}));
      return;
    }
    const old=state;
    $('toast').hidden=true;
    if(old&&old.match!==msg.match){book.clear();panel.close();}
    if(old&&((msg.actions&&!old.actions)||(msg.canPawn&&!old.canPawn))&&
      ['mixer','book','social','medals','self','log','meaning'].includes(panel.dataset.kind))panel.close();
    busy=false;state=msg;ends=Date.now()+msg.time;
    if(!old){
      $('toast').hidden=true;
      $('lobby').hidden=$('intro').hidden=true;
      for(const id of ['play','room','dock','honors','historyBtn'])$(id).hidden=false;
      document.body.classList.add('playing');
      if(!msg.practice)window.history.replaceState(null,'','?room='+room);
    }
    if(panel.open&&panel.dataset.kind==='break'&&(msg.hand!==old?.hand||msg.stage!=='betting'||msg.players[msg.seat].fold))panel.close();
    if(panel.open&&panel.dataset.kind==='raise'&&(!msg.actions||msg.hand!==old?.hand||msg.bet!==old.bet))panel.close();
    if(panel.open&&['flash','ghost'].includes(panel.dataset.kind)&&msg.hand!==old?.hand)panel.close();
    if(panel.open&&panel.dataset.kind==='pawn'&&!msg.canPawn)panel.close();
    if(panel.open&&panel.dataset.kind==='ledger'){
      if(msg.canPawn)pawnshop();
      else if(msg.actions&&!old?.actions)panel.close();
      else ledger();
    }
    if(msg.skipped&&!old?.skipped)toast('结算后筹码不足，本次还款预约已取消');
    if(panel.open&&panel.dataset.kind==='social'){
      if(msg.hand!==old?.hand||!msg.players[panel.dataset.seat])panel.close();
      else interactions(+panel.dataset.seat);
    }
    if(panel.open&&panel.dataset.kind==='log')history();
    if(panel.open&&panel.dataset.kind==='medals'){
      if(msg.players[panel.dataset.seat])medals(+panel.dataset.seat);else panel.close();
    }
    if(msg.hand!==old?.hand){
      clearTimeout(awardTimer);awardTimer=null;announcements=[];
    }
    if(request.type!=='resume'||ws.painted){
      const honors=msg.log.filter(x=>x.type==='honor'&&x.id>(old?.log[0]?.id||0));
      announcements.push(...honors.reverse().map(x=>x.text));
    }
    const resume=request.type==='resume'&&!ws.painted;
    ws.painted=true;
    if(resume)stop();
    render(old,resume);
    stageFx.update(resume?null:old,msg,!old&&request.type==='create'&&msg.practice);
    if(msg.players[msg.seat].privateBluff&&!old?.players[old.seat]?.privateBluff)
      toast('解锁「诈金花出身」· 仅自己可见');
    if(!resume&&msg.stage==='finished'&&old?.stage!=='finished'){
      const match=msg.match;
      setTimeout(()=>{if(state?.stage==='finished'&&state.match===match&&!panel.open)book.open('颁奖');},6950);
    }
  };
  ws.onclose=e=>{
    clearTimeout(timeout);
    if(socket!==ws)return;
    cover(true);socket=null;
    if(!opened&&canFallback)return connect(request,null,true);
    $('latency').textContent='重连中';$('latency').dataset.quality='slow';
    if(!token||e.code===4001){reset();toast(e.code===4001?'此座位已在其他窗口打开':'连接失败，请稍后重试');return;}
    $('controls').textContent='正在重连…';
    retry=setTimeout(()=>connect({type:'resume',token},room),850);
  };
}

function send(type,body={}){
  if(busy||socket?.readyState!==1)return;
  busy=true;
  for(const b of $('controls').querySelectorAll('button'))b.disabled=true;
  socket.send(JSON.stringify({type,version:state.version,...body}));
}
function action(move,amount){cover();panel.close();send('action',{move,amount});}
function seatChoice(type,value){
  cover(true);
  send(type,{value,match:state.match,hand:state.hand,choice:state.choice});
}
$('breakBtn').onclick=()=>{
  const me=state.players[state.seat];
  if(me.away)return seatChoice('away',false);
  if(state.stage!=='betting'||me.fold)return seatChoice('away',true);
  dialog('暂时离桌？','<p>本手轮到你时，能过牌就过牌，否则自动弃牌。已投入的筹码留在底池。</p>'+
    '<p>从下一手起不发牌、不扣盲注，筹码和称号保留。回来后点「回桌」再准备。</p>'+
    button('confirmBreak','确认暂离','primary'),'break');
  $('confirmBreak').onclick=()=>{panel.close();seatChoice('away',true);};
};
function lenderStatus(){
  const el=$('lender');
  el.hidden=!!sample;
  el.textContent=state.canFamily?'父母血汗钱':'黑心放贷';
  el.classList.toggle('outstanding',!!state.debt);
  el.title=state.canFamily?'收下家书，下一手返场':state.repayment?'已预约还款':state.debt?'待还 '+fmt(state.debt):'查看抵押和还款';
}
$('lender').onclick=()=>state.canPawn?pawnshop():ledger();
function ledger(){
  const {loans=[],debt,stage,players,seat,repayment}=state;
  const me=players[seat],reserve=['betting','runout'].includes(stage);
  const canPay=!me.returning&&(reserve||['rebuy','result'].includes(stage));
  const pay=(id,n)=>'<button data-pay="'+id+'" '+(!canPay||repayment||(!reserve&&me.stack<=n)?'disabled':'')+'>'+
    (reserve?'预约':'')+(id==='all'?'全部还清':'还款')+'</button>';
  const rows=pledges.map(o=>{
    const l=loans.find(l=>l.id===o.id);
    const status=!l?'未使用':l.paid?'已还清':repayment==='all'||repayment===o.id?'已预约':pay(o.id,l.principal);
    return '<div>'+prop(o.id)+'<span>'+o.item+'</span><b>'+fmt(l?.principal??o.amount)+'</b>'+status+'</div>';
  }).join('');
  const tip=stage==='finished'?'本场已结束，下场重新记账。':me.returning?'下一手到账 '+fmt(me.returning)+' 枚。':
    !debt&&loans.length===pledges.length?'四件抵押物已用完。再次破产时，家里会寄来一封信。':
    !debt?'筹码归零时可选一件抵押物，下手返场。每件限用一次，在线选择不限时。':
    (reserve?'本手结算后扣款，筹码不足则取消预约。':'现在还款，立即扣除本金。')+'还款后至少保留 1 枚。结算时能留下 10,000 枚则自动还清。';
  dialog('黑心放贷','<div class="loanBook"><div>'+actor(0)+'<span>金大牙 · 待还本金</span><strong>'+fmt(debt)+'</strong></div>'+
    rows+'</div>'+(state.family?'<p>父母血汗钱 · 已领取 '+state.family+' 次，不计本金。</p>':'')+'<p>'+tip+'</p>'+(repayment?button('cancelPay','取消还款预约'):
    loans.filter(l=>!l.paid).length>1&&canPay?pay('all',debt):''),'ledger');
  for(const el of panel.querySelectorAll('[data-pay],#cancelPay'))el.onclick=()=>{
    if(busy||socket?.readyState!==1)return;
    const id=el.dataset.pay||'cancel';
    panel.close();
    send('repay',{id,hand:state.hand,match:state.match});
  };
}
function pawnshop(preview=false){
  if(!preview&&state.canFamily)return familyLetter(state.family,dialog,choosePawn);
  const used=preview?[]:state.used;
  const debt=preview?0:state.debt;
  dialog('黑心放贷'+(preview?' · 试玩':''),'<div class="pawnbroker">'+actor(0)+''+
    '<div class="bubble"><b>金大牙</b> <button id="repeatLine" type="button" aria-label="重播英文配音" title="重播英文配音">↻ 重播</button>'+
    '<p id="line" aria-live="polite"></p></div></div>'+
    '<div class="pledges">'+pledges.map(o=>'<button class="pledge" data-item="'+o.id+'" aria-pressed="false" '+(used.includes(o.id)?'disabled':'')+'>'+
      prop(o.id)+'<span>'+o.item+'</span><b>+'+fmt(o.amount)+'</b><small>'+(used.includes(o.id)?'已抵押':'绰号 · '+o.mark)+'</small></button>').join('')+'</div>'+
    '<p id="terms">在线选择不限时。每次破产只选一件，每件本场限用一次。下一手到账，场终清账。仅限虚拟道具和筹码。</p>'+
    button('sign','请选择抵押物','primary',true)+button('watch',preview?'返回游戏规则':'不借，转入观战','skip'),preview?'demo':'pawn');
  clock();
  scene('loan');
  panel.addEventListener('close',()=>{stopSpeech(panel);scene(state);},{once:true});
  function say(key){
    const line=script[key],text=line.zh;
    $('repeatLine').onclick=()=>speak(panel,line);
    speak(panel,line);
    $('line').textContent=text;
    if(document.body.classList.contains('quiet')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const bubble=panel.querySelector('.bubble');
    bubble.animate([{transform:'scale(.91) rotate(-2deg)'},{transform:'none'}],{duration:260});
    $('line').innerHTML=Array.from(text,(c,i)=>'<span style="animation-delay:'+Math.min(85,Math.round(line.ms*.68/text.length))*i+'ms">'+esc(c)+'</span>').join('');
  }
  say(used.length===3?'last':used.length?'again':'welcome');
  for(const el of panel.querySelectorAll('.pledge'))el.onclick=()=>{
    const o=pledges.find(x=>x.id===el.dataset.item);
    for(const other of panel.querySelectorAll('.pledge'))other.setAttribute('aria-pressed',String(other===el));
    say(o.id);
    $('terms').textContent='下一手到账 '+fmt(o.amount)+'，获称「'+o.mark+'」。结算满 '+fmt(BUY_IN+debt+o.amount)+' 自动还清 '+fmt(debt+o.amount)+' 本金，绰号保留。';
    $('sign').textContent=(preview?'模拟抵押':'确认抵押')+' · 借入 '+fmt(o.amount);
    $('sign').disabled=false;
    $('sign').onclick=()=>{
      sfx('stamp');
      if(!preview)return choosePawn(o.id);
      say('deal-'+o.id);
      $('terms').textContent='试玩结束，未扣除道具，也不会改变牌局。可以继续试选其他道具。';
      $('sign').disabled=true;
    };
  };
  $('watch').onclick=()=>preview?guide(2):choosePawn('pass');
}
function choosePawn(id){
  if(!state.canPawn)return;
  panel.close();
  send('pawn',{id,hand:state.hand,match:state.match});
}
function raisePanel(){
  const {min,max,call}=state.actions;
  const suggest=ratio=>Math.round((state.bet+(state.pot+call)*ratio)/25)*25;
  let amount=min;
  dialog(state.bet?'加注至':'下注','<div class="stepper">'+button('minus','−')+'<output id="raiseValue"></output>'+button('plusAmt','+')+'</div>'+
    '<input id="amount" type="range" step="1" aria-label="本轮投入总额" min="'+min+'" max="'+max+'">'+
    '<div class="quick">'+['半池','¾ 池','满池','全下'].map((label,i)=>button('quick'+i,label)).join('')+'</div>'+
    '<p id="balance"></p>'+button('commit','确认','primary'),'raise');
  function update(value){
    if(value!==amount){sfx('tick');haptic(4);}
    amount=Math.max(min,Math.min(max,value));
    $('amount').value=amount;$('raiseValue').textContent=fmt(amount);
    $('minus').disabled=amount===min;$('plusAmt').disabled=amount===max;
    $('balance').textContent='本次再投 '+fmt(amount-state.players[state.seat].in)+' · 剩余 '+fmt(max-amount);
    $('commit').textContent=(amount===max?'确认全下':state.bet?'确认加注至':'确认下注')+' '+fmt(amount);
  }
  $('amount').oninput=e=>update(+e.target.value===max?max:Math.round(+e.target.value/25)*25);
  $('minus').onclick=()=>update(amount-25);$('plusAmt').onclick=()=>update(amount+25);
  [.5,.75,1,0].forEach((r,i)=>$('quick'+i).onclick=()=>update(r?suggest(r):max));
  $('commit').onclick=()=>action('raise',amount);
  update(min);
}

const layout={
  1:['S'],2:['S','N'],3:['S','NW','NE'],4:['S','W','N','E'],
  5:['S','SW','NW','NE','SE'],6:['S','SW','NW','N','NE','SE'],
  7:['S','SW','W','NW','NE','E','SE'],
  8:['S','SW','W','NW','N','NE','E','SE'],
  9:['S','SW','WL','WH','NW','NE','EH','EL','SE'],
  10:['S','SW','WL','WH','NW','N','NE','EH','EL','SE']
};
const wide={S:[50,89],N:[50,15],NW:[21,27],NE:[79,27],W:[12,50],E:[88,50],SW:[15,69],SE:[85,69]};
const tall={S:[50,90],N:[50,13],NW:[21,26],NE:[79,26],W:[21,27],E:[79,27],SW:[19,71],SE:[81,71]};
const wideFull={S:[50,90],N:[50,14],NW:[26,17],NE:[74,17],W:[11,48],E:[89,48],
  WH:[12,37],EH:[88,37],WL:[12,60],EL:[88,60],SW:[21,81],SE:[79,81]};
const tallFull={S:[50,93],N:[50,10],NW:[19,13.5],NE:[81,13.5],W:[16,31],E:[84,31],
  WH:[16,30.5],EH:[84,30.5],WL:[16,65.5],EL:[84,65.5],SW:[18,81.5],SE:[82,81.5]};
const tints=['#b38442','#437883','#8a4547','#726295','#537e60','#a6593c','#716541','#783c6a','#4e699f','#8b674d'];
function miniCards(cards){
  return '<span class="minis">'+cards.map(c=>{
    const s=Math.floor(c/13),r=c%13+2;
    return '<i class="'+(s===1||s===2?'red':'')+'">'+(r>10?'JQKA'[r-11]:r)+'<b>'+'♠♥♦♣'[s]+'</b></i>';
  }).join('')+'</span>';
}
function personal(p){
  if(!p.cards.length)return '';
  if(p.other)return '<span class="private twoRanks"><b>甲 · '+p.hand+'</b>'+miniCards(p.best)+
    '<b>乙 · '+p.other.hand+'</b>'+miniCards(p.other.best)+'</span>';
  const copies=new Set(p.cards.map(c=>c%13)).size;
  const start=copies===1&&p.cards.length===3?'三条':copies<p.cards.length?'一对':'高牌';
  return '<span class="private"><b>'+(p.fold?'已弃 · ':p.best?'最佳 · ':'起手 · ')+(p.hand||start)+'</b>'+miniCards(p.best||p.cards)+'</span>';
}
function player(p,i){
  const {players,seat,dealer,turn,stage}=state;
  const me=i===seat,waiting=stage==='waiting',won=!!p.won;
  const place=layout[players.length][(i-seat+players.length)%players.length];
  const full=players.length>6;
  const [x,y]=(portrait.matches?(full?tallFull:tall):(full?wideFull:wide))[place];
  const style='--x:'+x+'%;--y:'+y+'%;--tint:'+tints[i];
  const tucked=me&&phone.matches&&p.cards.length;
  const hole=tucked?pocket(p.cards):(!p.fold||me)?p.cards.map(card).join(''):'';
  const name=p.bot?p.name.split('·').at(-1):p.name;
  let marker=p.last;
  if(waiting)marker=state.owner===i?'房主':'已入座';
  else if(won)marker='+'+fmt(p.won);
  else if(p.returning)marker='下手 +'+fmt(p.returning);
  else if(!p.stack)marker=state.awards.length||!p.cards.length?'破产':'全下';
  const eligible=p.stack||p.returning;
  const status=p.away?'暂离':!p.online?'离线':state.lineup&&eligible&&!p.bot?(p.ready?'已准备':'待准备'):
    !waiting&&eligible&&!p.cards.length?'下手回桌':'';
  if(marker==='小盲'||marker==='大盲')marker='已投';
  const summary=status||(phone.matches&&turn===i&&!me?'行动中':marker+(p.in&&!won?' '+fmt(p.in):''));
  const roles=[dealer===i&&'庄家',state.smallBlind===i&&'小盲',state.bigBlind===i&&'大盲'].filter(Boolean).join('·');
  const position=roles?'<span class="position '+(dealer===i?'dealer':state.smallBlind===i?'smallBlind':'bigBlind')+'">'+roles+'</span>':'';
  const rivalry=state.rivalry?.seats.includes(i);
  const all=!waiting&&!state.awards.length&&p.cards.length&&!p.stack&&!p.fold;
  const plaque=all?'<b class="ingot">ALL IN <small>全下 · '+fmt(p.committed||p.in)+'</small></b>':'';
  return '<div class="seat '+(me?'me ':'')+(rivalry?'nemesis ':'')+(p.fold?'fold ':'')+(p.away?'away ':'')+(p.ready?'prepared ':'')+(turn===i?'current ':'')+(won?'winner':'')+'" data-place="'+place+'" style="'+style+'">'+
    (tucked?hole:'<div class="hole" '+(me&&hole?'tabindex="0" aria-label="按住查看底牌"':'')+'>'+hole+'</div>')+
    (p.stack?'<div class="bank">'+bank(p.stack)+'</div>':'')+
    (state.links?.[i]?.streak<=-3?'<span class="enemy">宿敌</span>':'')+
    '<div class="identity" data-medals="'+i+'"><button class="tag" aria-label="'+esc(name)+(roles?' · '+roles:'')+(waiting?' 的荣誉榜':me?' · 动作与履历':' · 互动')+'"><span class="initial">'+esc(Array.from(name)[0])+'</span><span class="who"><span>'+esc(name)+(me?' · 我':p.bot&&!phone.matches?' · 电脑':'')+'</span><b class="cash">'+fmt(p.stack)+'</b></span>'+
    position+'</button>'+
    '<span class="rank">'+badgeList(p)+'</span></div>'+
    (summary?'<div class="put '+(won?'win ':'')+(status?'seatStatus':'')+'">'+
    (p.in||won?'<span class="stack">'+pile(p.in||p.won)+'</span>':'')+(status||plaque||summary)+'</div>':'')+
    (me?personal(p):'')+'</div>';
}
let resultIndex=0,resultTimer;
function winningRow(result,switcher){
  const {player:p,pool,amount,rank}=result;
  const {show,exposure}=state;
  // Even the winner's own podium must mask every unselected card.
  const holes=p.cards.map((c,i)=>{
    const visible=show||exposure?.mode===i||typeof exposure?.mode==='string';
    const hit=show&&rank.best.includes(c);
    return card(visible?c:null).replace('class="card','class="card '+(hit?'hit':''));
  }).join('');
  return '<div class="podium"><div class="laureate"><b><svg viewBox="0 0 24 20" aria-hidden="true"><path fill="currentColor" stroke="none" d="M2 4l6 5 4-8 4 8 6-5-3 11H5zM5 17h14v2H5z"/></svg> '+esc(p.name)+'</b><span>'+
    (show?rank.hand:quips[exposure?.line]||(exposure?'主动亮牌':'未摊牌获胜'))+'</span></div><div class="winning-hole">'+holes+'</div></div>'+
    '<div class="presentation"><div class="payout"><span class="stack">'+pile(amount)+'</span>'+pool+' <b>'+fmt(amount)+'</b></div>'+switcher+'</div>';
}
function center(old,result,count){
  const {players,stage,board,hand,pot,show}=state;
  if(stage==='waiting')return '<h2>等候好友入座</h2><div class="room-id">'+room+'</div><div class="round">'+players.filter(p=>p.online).length+' / '+CAPACITY+' 人 · 初始筹码 10,000</div>';
  const special=specialFor(hand),street=['翻牌前','','','翻牌','转牌','河牌'][board.length];
  let caption=street+' · 第 '+hand+' 手';
  if(special)caption='<strong>✦ '+special.name+'</strong> · '+caption;
  const switcher=count>1?'<button class="switch" id="switchWin" aria-label="下一组赢家">'+(resultIndex+1)+' / '+count+' ›</button>':'';
  const top=result?winningRow(result,switcher):'<div class="pot"><div class="stack">'+pile(pot)+'</div>底池 <b>'+fmt(pot)+'</b></div>';
  const rows=state.second?[board,state.second]:[state.rabbit||board];
  const boardRow=rows.map((lane,k)=>{
    const active=!state.second||!result||result.run===k;
    return '<div class="board'+(active?' focusLane':'')+'" data-lane="'+(k?'乙':'甲')+'">'+Array.from({length:5},(_,i)=>{
      if(lane[i]===undefined)return '<div class="slot">'+emblem+'</div>';
      const hit=active&&result&&show&&result.rank.best.includes(lane[i]);
      const ghost=state.rabbit&&i>=board.length;
      return card(lane[i]).replace('class="card','class="card '+(hit?'hit ':ghost?'phantom ':''));
    }).join('')+'</div>';
  }).join('');
  if(!result)return top+boardRow+'<div class="round">'+(state.second?'双重命运 · ':state.vote?'双重命运 · 等待选择 · ':'')+caption+'</div>';
  return top+boardRow+(state.rabbit?rabbitCaption(state):'');
}
function moveToPodium(el,from,delay,duration){
  if(!from||!el)return;
  const to=el.getBoundingClientRect();
  if(!to.width||!to.height)return;
  const x=from.x+from.width/2-to.x-to.width/2,y=from.y+from.height/2-to.y-to.height/2;
  el.animate([
    {transform:'translate('+x+'px,'+y+'px) scale('+from.width/to.width+','+from.height/to.height+')',opacity:.56},
    {transform:'none',opacity:1}
  ],{delay,duration,easing:'cubic-bezier(.2,.75,.2,1)',fill:'backwards'});
}
function animateResult(result,original){
  const root=$('center');
  const source=$('seats').children[state.players.indexOf(result.player)];
  const rect=el=>el?.getBoundingClientRect();
  moveToPodium(root.querySelector('.laureate'),rect(source.querySelector('.tag')),240,720);
  const hole=source.querySelectorAll('.hole > .card,.hole > .leaf');
  root.querySelectorAll('.winning-hole .card').forEach((el,i)=>moveToPodium(el,rect(hole[i]),340+i*80,680));
  root.querySelectorAll('.focusLane>*').forEach((el,i)=>{
    moveToPodium(el,original[i],0,405);
  });
}
function renderCenter(old,cycle=false,resume=false){
  const root=$('center'),ending=state.awards.length>0;
  const same=ending&&old?.awards.length&&old.hand===state.hand&&old.match===state.match;
  const extra=same&&(!old.rabbit&&state.rabbit||!old.exposure&&state.exposure);
  if(same&&!cycle&&!extra)return;
  clearTimeout(resultTimer);
  if(!same)resultIndex=0;
  const results=showdowns();
  if(ending&&!state.show)results.push({player:state.players.find(p=>p.won),pool:'底池',amount:state.pot});
  const result=results[resultIndex];
  const original=Array.from(root.querySelectorAll('.board>*'),el=>el.getBoundingClientRect());
  root.classList.toggle('reveal',ending);
  root.classList.toggle('contested',ending&&state.show);
  root.classList.toggle('twice',!!state.second);
  const keep=!ending&&!!old?.second===!!state.second&&!!old?.vote===!!state.vote&&old?.hand===state.hand&&old.match===state.match&&state.hand&&old.board.length===state.board.length;
  if(keep){
    const pot=root.querySelector('.pot');
    if(pot&&old.pot!==state.pot)pot.innerHTML='<div class="stack">'+pile(state.pot)+'</div>底池 <b>'+fmt(state.pot)+'</b>';
    return;
  }
  root.innerHTML=center(old,result,results.length);
  if(!ending)return;
  if(!resume&&!extra&&!calm()){animateResult(result,original);highlight(result,state,cycle);}
  if($('switchWin')){
    const next=()=>{resultIndex=(resultIndex+1)%results.length;renderCenter(state,true);};
    $('switchWin').onclick=next;
    resultTimer=setTimeout(next,3400);
  }
}
let reminded='';
function clock(){
  document.body.classList.toggle('lastFive',!!state?.time&&state.stage==='betting'&&ends>Date.now()&&ends-Date.now()<=5000&&!state.players[state.turn]?.bot);
  if(state?.stage==='betting'&&state.time&&!state.players[state.turn]?.bot&&ends-Date.now()<7000){
    const id=state.match+':'+state.hand+':'+state.turn;
    if(reminded!==id){reminded=id;stageFx.talk(4,0);}
  }
  for(const el of document.querySelectorAll('#clock')){
    el.textContent=Math.max(0,Math.ceil((ends-Date.now())/1000))+'s';
  }
}
setInterval(clock,250);
function controls(){
  const {stage,seat,players,owner,practice,turn,actions,time,bet}=state;
  const host=owner===seat,me=players[seat],dock=$('controls');
  const timed=time&&stage==='betting'&&!players[turn].bot;
  const pause=$('breakBtn');
  pause.hidden=!!(sample||practice||state.choice===undefined||!state.hand||stage==='finished'||(!me.stack&&!me.returning));
  pause.textContent=me.away?'回桌':'暂离';
  pause.title=me.away?'回桌后需重新准备':'保留座位，下手起不发牌、不扣盲注';
  pause.classList.toggle('primary',!!me.away);
  const hint=text=>'<span class="hint">'+text+(timed?'<span id="clock"></span>':'')+'</span>';
  if(studio){
    dock.innerHTML=button('screening','视听演示','primary')+button('restart','再来一手')+button('toTour','称号演出');
    $('screening').onclick=studio.menu;
    $('restart').onclick=()=>studio.run(false);
    $('toTour').onclick=()=>location.hash='#tour';
    return;
  }
  if(sample){
    dock.innerHTML=button('showtime','称号演出','primary')+button('gala','颁奖')+button('tourBook','回放');
    $('gala').onclick=()=>book.open('颁奖');$('tourBook').onclick=()=>book.open('回放');
    $('showtime').onclick=()=>{
      const demo=players.flatMap((p,i)=>p.badges.map(b=>({i,b})));
      ['慈善赌王','万人嫌','顺风','以小博大'].forEach(name=>demo.push({i:1,b:{name,why:'演示场 · 称号演出'}}));
      dialog('称号演出 · 演示场','<div class="demoGrid">'+demo.map(({b},i)=>button('scene'+i,b.name)).join('')+'</div>');
      demo.forEach(({b,i},k)=>$('scene'+k).onclick=()=>{panel.close();stageFx.clear();stageFx.cue(i,[b]);});
    };
    return;
  }
  if(stage==='waiting'){
    const n=players.filter(p=>p.online).length;
    chosenBots=Math.min(CAPACITY-n,chosenBots);
    dock.innerHTML=button('invite','复制邀请','single')+(host?
      '<select id="bots" aria-label="电脑人数">'+Array.from({length:CAPACITY+1-n},(_,i)=>'<option value="'+i+'" '+(i===chosenBots?'selected':'')+'>'+(i?i+' 位电脑':'不加电脑')+'</option>').join('')+'</select>'+
      button('start','开始游戏','primary single',n+chosenBots<2):hint('等待房主开局'));
    $('invite').onclick=invite;
    if(host){
      $('bots').onchange=e=>{chosenBots=+e.target.value;$('start').disabled=n+chosenBots<2;};
      $('start').onclick=()=>send('start',{bots:chosenBots});
    }
  }else if(state.vote){
    const v=state.vote;
    if(v.can&&$('twice')){
      $('voteProgress').textContent=v.yes+'/'+v.total;
      for(const b of dock.querySelectorAll('button'))b.disabled=busy;
      clock();return;
    }
    dock.innerHTML=hint('双重命运 <span id="voteProgress">'+v.yes+'/'+v.total+'</span> <span id="clock"></span>')+
      (v.can?button('once','只发一次')+button('twice','同意发两次','primary'):'');
    for(const id of ['once','twice'])if($(id))$(id).onclick=()=>send('runs',{value:id==='twice',match:state.match,hand:state.hand});
  }else if(stage==='rebuy'){
    if(state.canPawn){
      dock.innerHTML=button('pawn',state.canFamily?'父母血汗钱':'黑心放贷','primary')+button('pass','观战');
      $('pawn').onclick=()=>pawnshop();
      $('pass').onclick=()=>choosePawn('pass');
    }else dock.innerHTML=button('details','结算记录')+hint('等待 '+state.pending+' 人选择');
    if($('details'))$('details').onclick=history;
  }else if(stage==='finished'||(stage==='result'&&practice&&!me.stack&&!me.returning)){
    dock.innerHTML=stage==='result'?button('next','观战下一手'):button('gala','散场颁奖');
    dock.innerHTML+=host?button('again',practice?'重新练习':'再来一场','primary single'):hint('等待房主重开');
    if($('next'))$('next').onclick=()=>send('next');
    if($('gala'))$('gala').onclick=()=>book.open('颁奖');
    if(host)$('again').onclick=()=>send('again');
  }else if(stage==='result'&&!practice&&!state.lineup){
    dock.innerHTML=button('details','结算记录')+hint('等待牌桌更新');
    $('details').onclick=history;
  }else if(stage==='result'&&!practice){
    const {ready,required,spectate}=state.lineup;
    const progress=ready+' / '+required;
    const readyLabel=(me.ready?'取消准备 ':'准备 ')+progress;
    // Other players can vote between pointerdown and click. Preserve the target.
    if($('ready')&&!spectate&&!me.away&&(me.stack||me.returning)){
      $('ready').textContent=readyLabel;
      $('ready').className=me.ready?'':'primary';
      for(const b of dock.querySelectorAll('button'))b.disabled=busy;
      return;
    }
    dock.innerHTML=button('details','结算记录')+(spectate?button('watchNext','观战下一手','primary'):
      me.away?hint('暂离中 · 保留座位'):!me.stack&&!me.returning?hint('观战 · 准备 '+progress):
      button('ready',readyLabel,me.ready?'':'primary'));

    $('details').onclick=history;
    if($('ready'))$('ready').onclick=()=>seatChoice('ready',!state.players[state.seat].ready);
    if($('watchNext'))$('watchNext').onclick=()=>seatChoice('watchNext');
  }else if(stage==='result'){
    const next=me.returning?'下一手 +'+fmt(me.returning):specialFor(state.hand+1)?.name||'下一手';
    dock.innerHTML=button('details','结算记录')+button('next',next,'primary');
    $('details').onclick=history;
    if($('next'))$('next').onclick=()=>send('next');
  }else if(me.away){
    dock.innerHTML=hint('暂离中 · 筹码和座位保留');
  }else if(actions){
    const all=actions.call===me.stack;
    const callLabel=actions.call?(all?'全下 ':'跟注 ')+fmt(actions.call):'过牌';
    dock.innerHTML=button('fold','弃牌','danger')+button('call',callLabel)+
      button('raise',actions.min===actions.max?'全下':bet?'加注':'下注','primary',!actions.canRaise);
    $('fold').onclick=()=>action('fold');
    $('call').onclick=()=>{
      if(!all)return action('call');
      dialog('全下跟注？','<p>将投入剩余的 '+fmt(me.stack)+' 筹码。</p>'+button('confirm','确认全下','primary'),'raise');
      $('confirm').onclick=()=>action('call');
    };
    $('raise').onclick=raisePanel;
  }else if(stage==='runout')dock.innerHTML=hint('已停止下注 · 亮牌中');
  else dock.innerHTML=hint((me.fold?'观战中 · ':'')+esc(players[turn].name)+' 正在行动');
  clock();
}
function render(old,resume=false){
  const {players,practice,big,hand}=state;
  const table=document.querySelector('.table'),n=Math.max(2,players.length);
  if(resume||old?.match!==state.match||old?.hand!==hand||
    (!old?.players[old.seat]?.fold&&players[state.seat].fold)||old?.actions&&!state.actions)cover(true);
  table.style.setProperty('--seats',n);
  table.style.setProperty('--rows',Math.max(1,Math.ceil((players.length-1)/3)));
  table.dataset.count=players.length;
  table.dataset.stage=state.stage;
  table.classList.toggle('full',n>6);
  table.classList.toggle('triple',specialFor(hand)?.id==='triple');
  $('room').innerHTML='<span>'+(practice?'人机练习':'房间 '+room+' ↗')+'</span>'+(hand?'<span>盲注 '+big/2+' / '+big+'</span>':'');
  if(sample)$('room').textContent=studio?'试听场':'演示场';
  $('room').title=practice?'人机练习':'复制邀请链接';
  const special=specialFor(hand),upcoming=nextSpecial(hand);
  $('special').hidden=!hand||!!sample;
  $('special').textContent=special?'✦ '+special.name:'第 '+(hand+4-hand%4)+' 手\n'+upcoming.name;
  $('special').onclick=()=>dialog((special?'本手 · ':'预告 · ')+(special||upcoming).name,
    '<p>'+(special||upcoming).rule+'</p><p>每四手轮换一次，牌堆始终独立洗牌。</p>');
  placeHostess();lenderStatus();
  const prev=capture();
  if(!old||old.hand!==hand||state.awards.length&&!old.awards.length)badgePage=0;
  drawSeats(state,old,players.map(player).join(''));
  renderCenter(old,false,resume);
  afterHand(state,old,dialog,send,resume);
  afterEffects(state,old,resume,dialog);
  perform(old,state,prev,resume);
  updateNotice();
  controls();
}
// Keep the turn timer visible while honors rotate, without covering any player's hand.
let announcements=[],awardTimer;
function updateNotice(){
  const {actions,time,log}=state;
  const notice=$('notice'),award=announcements[0];
  const event=log.find(e=>e.type!=='honor'||e.text.endsWith('本桌冠军'));
  notice.className=award||state.canPawn?'honor':event?.type||'';
  if(state.canPawn&&!award){
    notice.textContent=state.canFamily?'四件都押完了 · 家里寄来一封信':'筹码归零 · 可抵押虚拟道具返场，或选择观战';
    return;
  }
  if(state.lineup&&!award){
    const {count,spectate}=state.lineup,me=state.players[state.seat];
    const waiting=state.players.filter(p=>p.online&&!p.bot&&!p.away&&!p.ready&&(p.stack||p.returning));
    const text=me.away?'点「回桌」后再准备':spectate?'仅剩电脑对局，可继续观战':
      count<2?'至少需要两位在桌玩家，等待回桌':
      !me.ready&&me.returning?'下一手到账 '+fmt(me.returning)+' · 请准备':
      '等待 '+waiting.map(p=>p===me?'你':p.name).join('、')+' 准备';
    notice.innerHTML='<span class="message">'+esc(text)+'</span>';return;
  }
  if(state.players[state.seat].returning&&!award){
    notice.textContent='下一手发牌时返场 · +'+fmt(state.players[state.seat].returning);return;
  }
  if(state.vote){
    notice.textContent='全员同意分两路，各分半池；超时只发一次';return;
  }
  const turn=actions?'轮到你了'+(time?' <span id="clock"></span>':'')+' · ':'';
  notice.innerHTML=turn+'<span class="message">'+esc(award?'✦ '+award:event?.text||'')+'</span>';
  clock();
  if(award&&!awardTimer)awardTimer=setTimeout(()=>{
    announcements.shift();awardTimer=null;
    if(state)updateNotice();
  },announcements.length>3?1200:1900);
}
phone.addEventListener('change',()=>{if(state)render(state,true);});
portrait.addEventListener('change',()=>{if(state)render(state);});
const code=new URL(location.href).searchParams.get('room');
let previous;
try{previous=JSON.parse(saved('seat'));}catch{}
if(['#tour','#studio'].includes(location.hash)){
  import('./showcase.js').then(async({exhibition})=>{
    sample=exhibition();state=sample.match;
    $('lobby').hidden=$('intro').hidden=true;
    for(const id of ['play','room','dock','honors','historyBtn'])$(id).hidden=false;
    document.body.classList.add('playing');
    if(location.hash==='#studio'){
      const mod=await import('./studio.js');
      studio=mod.studio({dialog,stage:stageFx,react,loan:pawnshop,render:(next,first)=>{
        const old=first?null:state;
        state=next;render(old);stageFx.update(null,state);
      }});
      render(null,true);studio.menu();return;
    }
    render();stageFx.update(null,state);
    stageFx.cue(0,[state.players[0].badges[0]]);
  });
}else if(previous?.token&&(!code||code===previous.room)){
  token=previous.token;
  connect({type:'resume',token},previous.room);
}else if(/^\d{6}$/.test(code))entry(false,code);
function previewLink(){
  if(location.hash!=='#loan')return;
  window.history.replaceState(null,'',location.pathname+location.search);
  pawnshop(true);
}
window.addEventListener('hashchange',()=>{
  if(['#tour','#studio'].includes(location.hash)||sample)location.reload();
  else previewLink();
});
previewLink();
