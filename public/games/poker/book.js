import {card,pile} from './art.js';
import {poolName,pledges} from './rules.js';
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US');
const signed=n=>(n>0?'+':'')+fmt(n);
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const cards=values=>values.map(card).join('');
const top=(list,fn)=>list.reduce((a,b)=>fn(a)>=fn(b)?a:b);
const action=(id,text)=>'<button id="'+id+'">'+text+'</button>';
const loanName=id=>pledges.find(o=>o.id===id)?.item||'';
function prizes(s,a){
  const list=a.lives.map((v,i)=>({...v,name:s.players[i].name,champ:s.players[i].badges.some(b=>b.name==='冠军')}));
  return [
    ['今晚赌神',p=>+p.champ],['最大赢家',p=>p.net],['全场肥鱼',p=>-p.net],
    ['最佳演员',p=>p.bluffs],['忍者神龟',p=>p.folds/(p.played||1)],['厕所所长',p=>p.poop],
    ['人气之王',p=>p.likes],['年度败家子',p=>p.loans.length],['最惨冤种',p=>p.beats]
  ].map(([title,fn])=>{
    const value=fn(top(list,fn));
    return [title,value>0?list.filter(p=>fn(p)===value).map(p=>p.name).join('、'):'空缺'];
  });
}
function assessment(v,champ){
  if(!v.played)return '牌局刚开场，故事等你来写。';
  if(champ)return v.loans.length?'他失去过一切，除了离谱的运气。':'筹码清点完了，整桌都是他的。';
  if(v.poop>=5)return '算不清底池，但投掷的准头无可挑剔。';
  if(v.loans.length>=2)return '来时带着梦想，走时留下了家当。';
  if(v.beats)return '离传奇只差最后一张河牌。';
  if(v.folds>v.played/2)return '看过最多的风景，是牌背。';
  return v.net>0?'今夜的风，刚好吹向了他的座位。':'筹码留在了桌上，故事带回了家。';
}
function graph(curve){
  if(curve.length===1)curve=[curve[0],[1,curve[0][1]]];
  const ymax=Math.max(...curve.map(x=>x[1]),1);
  const end=curve.at(-1)[0]||1;
  const d=curve.map(([h,v],i)=>(i?'L':'M')+(5+350*h/end)+' '+(89-80*v/ymax)).join(' ');
  return '<svg class="curve" viewBox="0 0 360 95" role="img" aria-label="结算余额走势"><path d="M5 9H355M5 49H355M5 89H355" stroke="#e7c58c35"/><path d="'+d+' L355 89H5Z" fill="#f9cd7318" stroke="none"/><path d="'+d+'" stroke="#ffda85" stroke-width="2.4"/></svg>';
}
function story(s,v,i,a){
  const p=s.players[i],champ=p.badges.some(b=>b.name==='冠军');
  const rival=Object.keys(v.links).filter(j=>v.links[j].games).sort((a,b)=>v.links[b].games-v.links[a].games)[0];
  const events=[...v.events,...p.badges.map(b=>[b.hand,'获得「'+b.name+'」'])].sort((a,b)=>a[0]-b[0]);
  const rank=1+a.lives.filter(x=>x.net>v.net).length;
  return {p,v,events,rank,rival:s.players[rival]?.name||'暂无',line:assessment(v,champ)};
}
function poster(s,b,a){
  const {p,v,events,rival,line}=b;
  const canvas=document.createElement('canvas');canvas.width=1080;
  const extra=Math.max(0,Math.ceil((p.badges.length+1)/7)-5)*38;
  canvas.height=1680+extra;
  const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,800,1500);
  g.addColorStop(0,'#473221');g.addColorStop(.4,'#12362c');g.addColorStop(1,'#071713');
  c.fillStyle=g;c.fillRect(0,0,1080,canvas.height);
  c.strokeStyle='#dfb763';c.lineWidth=4;c.strokeRect(39,40,1002,1600+extra);c.strokeRect(51,52,978,1576+extra);
  const print=(text,y,size,color='#ffe3a4',x=540,align='center',width=905)=>{
    c.textAlign=align;c.fillStyle=color;c.font='bold '+size+'px Georgia,SimSun,serif';c.fillText(text,x,y,width);
  };
  print('♦     L A S   V E G A S     /     '+(a.finished?'F I N A L':'L I V E')+'     ♦',140,34);
  print(p.name+' 的拉斯维加斯之旅',265,70,'#fff4d9');
  print('收益第 '+b.rank+' 名    /    '+v.won+' 胜    /    牌局净收益',360,37);
  print(signed(v.net),504,136,'#ffcf6a');
  print('峰值 '+fmt(v.peak)+'    ·    谷底 '+fmt(v.low)+'    ·    余额 '+fmt(p.stack),590,36);
  c.beginPath();if(v.curve.length===1){c.moveTo(112,653);c.lineTo(962,653);}v.curve.forEach(([h,val],i)=>c[i?'lineTo':'moveTo'](112+850*h/(v.curve.at(-1)[0]||1),811-158*val/v.peak));c.stroke();
  print('最强摊牌 '+(v.best?.name||'暂无')+'    /    宿敌 '+rival,899,38);
  print('抵押记录：'+(v.loans.map(loanName).join(' · ')||'零借款'),969,33,'#d5e8cd');
  const marks=[p.title,...p.badges.map(t=>t.name)];
  const lines=Math.max(1,Math.ceil(marks.length/7));
  for(let j=0;j<lines;j++)print(marks.slice(j*7,j*7+7).join(' · '),1030+j*38,31);
  if(!events.length)print('第 0 手     获授 10,000 枚筹码',1124,34);
  const selected=events.filter(([h],i)=>!i||events[i-1][0]!==h).slice(-Math.max(1,6-lines));
  selected.forEach(([h,text],i)=>print('第 '+h+' 手     '+text,1084+lines*38+i*56,34,'#fff4dd',106,'left',870));
  print('「'+line+'」',1502+extra,42);
  print('激情拉斯维加斯    ·    朋友局纪念票    ·    仅限虚拟筹码',1587+extra,25,'#b3bba5');
  return canvas.toDataURL('image/png');
}
export function bindBook({get,dialog,send,medals}){
  const panel=$('panel');
  let page='人生',data,stop=()=>{},request=0,index=0,focus,retry;
  const clean=()=>{stop();stop=()=>{};};
  panel.addEventListener('close',clean);
  function open(tab='人生',i=get().seat){
    page=tab;index=i;focus=undefined;
    if(data&&data.hand===get().hand&&data.finished===(get().stage==='finished'))draw();
    else dialog('牌桌档案','<p>正在取出本场记录…</p>','book');
    clearTimeout(retry);
    const ask=()=>{request=Date.now();send({type:'archive'});};
    if(Date.now()-request>=220)ask();else retry=setTimeout(ask,240);
  }
  function receive(a){
    data=a;
    if(panel.open&&panel.dataset.kind==='book')draw();
  }
  function draw(){
    clean();
    const s=get(),a=data;
    if(!a||!s||!a.lives[index])return;
    const tabs=['人生','晚报','回放',...(a.finished?['颁奖']:[])];
    if(!tabs.includes(page))page='人生';
    dialog('牌桌档案','<nav class="tabs">'+tabs.map(t=>'<button data-section="'+t+'" aria-pressed="'+(page===t)+'">'+t+'</button>').join('')+
      '</nav><div id="folio"></div>'+action('backMedals','返回本场荣誉榜'),'book');
    for(const el of panel.querySelectorAll('[data-section]'))el.onclick=()=>{page=el.dataset.section;focus=undefined;draw();};
    $('backMedals').onclick=()=>{clean();medals(s.seat);};
    const root=$('folio');
    if(page==='人生'){
      const b=story(s,a.lives[index],index,a),{p,v,events,line,rival}=b;
      root.innerHTML='<select id="person" aria-label="查看玩家">'+s.players.map((q,i)=>'<option value="'+i+'" '+(index===i?'selected':'')+'>'+esc(q.name)+'</option>').join('')+'</select>'+
        '<div class="ticket"><small>收益第 '+b.rank+' 名　/　'+v.played+' 手 · '+v.won+' 胜</small><strong>'+signed(v.net)+'</strong>牌局净收益 · 不含借款、赠送和家里补贴'+
        graph(v.curve)+'峰值 '+fmt(v.peak)+'　/　谷底 '+fmt(v.low)+'　/　余额 '+fmt(p.stack)+'</div>'+
        '<blockquote>'+line+'</blockquote>'+action('poster','生成纪念海报')+
        '<h3>最强摊牌 · '+(v.best?.name||'暂无')+'</h3>'+(v.best?'<div class="filmCards">'+cards(v.best.cards)+'</div>':'')+
        '<p>交锋最多：'+esc(rival)+'<br>抵押：'+(v.loans.map(loanName).join('、')||'暂无')+(v.family?'<br>父母血汗钱：'+v.family+' 次':'')+'<br>称号：'+[p.title,...p.badges.map(x=>x.name)].join('、')+'</p>'+
        '<h3>个人履历</h3><ul><li>开局　获授 10,000 枚筹码</li>'+events.map(([h,text])=>'<li>第 '+h+' 手　'+esc(text)+'</li>').join('')+'</ul>';
      $('person').onchange=e=>{index=+e.target.value;draw();};
      $('poster').onclick=()=>{
        const src=poster(s,b,a);
        root.innerHTML='<img id="souvenir" alt="个人战绩纪念海报"><a id="download" download="拉斯维加斯纪念票.png">保存 PNG · 手机也可长按图片</a>';
        $('download').href=$('souvenir').src=src;root.scrollTop=0;
      };
    }
    if(page==='颁奖'){
      const awards=prizes(s,a);
      root.innerHTML='<div class="gala"><small>♠　THE FINAL TABLE　♠</small><h3>今 夜 赌 神</h3><strong>'+esc(awards[0][1])+'</strong>'+
        awards.slice(1).map(([title,name],i)=>'<div style="--i:'+i+'"><b>'+title+'</b><span>'+esc(name)+'</span></div>').join('')+'</div>'+action('souvenirBtn','我的人生结算与海报');
      $('souvenirBtn').onclick=()=>{page='人生';index=s.seat;draw();};
    }
    if(page==='晚报'){
      const issues=[...a.papers];
      if(a.finished){
        const awards=prizes(s,a);
        issues.unshift({hand:a.hand,final:true,headline:awards[0][1]+' 摘得桂冠',story:'历经 '+a.hand+' 手，终场钟声敲响。'+awards.slice(1).filter(x=>x[1]!=='空缺').map(x=>x.join('：')).join('。')+'。',
          rich:awards[0][1],fish:awards[2][1],charity:top(a.lives,x=>x.gifts).gifts?s.players[a.lives.indexOf(top(a.lives,x=>x.gifts))].name:'暂无',poop:a.lives.reduce((n,p)=>n+p.poop,0)});
      }
      if(!issues.length){root.innerHTML='<p>每五手出刊。首期将在第 5 手结算后送到桌边。</p>';return;}
      const n=issues[focus||0];
      root.innerHTML='<select id="issue" aria-label="往期晚报">'+issues.map((x,i)=>'<option value="'+i+'" '+(x===n?'selected':'')+'>'+(x.final?'散场纪念刊':'第 '+x.hand/5+' 期')+'</option>').join('')+'</select>'+
        '<article class="times"><b>THE LAS VEGAS TIMES</b><strong>拉斯维加斯晚报</strong><small>♦　牌桌特派员　/　第 '+n.hand+' 手　♦</small><h3>'+esc(n.headline)+'</h3>'+
        '<img src="./lender.svg" alt="金大牙版画"><p>'+esc(n.story)+'</p><footer>今日首富　'+esc(n.rich)+'<br>今日冤种　'+esc(n.fish)+'<br>今日慈善家　'+esc(n.charity)+'<br>累计粪便投掷量　'+n.poop+' 次</footer></article>';
      $('issue').onchange=e=>{focus=+e.target.value;draw();};
    }
    if(page==='回放'){
      const films=[...a.films].reverse();
      if(!films.length){root.innerHTML='<p>首手结算后，精彩牌局将在这里自动收录。</p>';return;}
      const f=films[focus||0];
      root.innerHTML='<select id="film" aria-label="选择精彩牌局">'+films.map((x,i)=>'<option value="'+i+'" '+(x===f?'selected':'')+'>第 '+x.hand+' 手 · '+x.titles.join(' / ')+'</option>').join('')+'</select><div id="screen"></div>';
      $('film').onchange=e=>{focus=+e.target.value;draw();};
      stop=screen(f,s.seat,send);
    }
  }
  return {open,receive,clear(){clean();clearTimeout(retry);data=null;request=0;}};
}

function screen(f,seat,send){
  const stacks=[...f.open],live=f.open.map(Boolean);
  const steps=[];
  const addStep=x=>steps.push({...x,live:[...live],stacks:[...stacks]});
  addStep({n:0,label:'发底牌',pot:0});
  let pot=0,n=0;
  function reveal(count){
    while(n<count){
      n=n===0?3:n+1;
      addStep({n,pot,label:['','','','翻牌','转牌','河牌'][n],zoom:true});
    }
  }
  for(const [i,label,value,count] of f.moves){
    reveal(count);pot+=value;stacks[i]-=value;
    if(label==='弃牌')live[i]=false;
    addStep({i,value,label:esc(f.names[i])+' · '+label+(value?' +'+fmt(value):''),n,pot});
  }
  reveal(f.board.length);
  if(pot>f.pot){
    const bets=f.open.map((v,i)=>v-stacks[i]);
    const index=bets.indexOf(Math.max(...bets));
    stacks[index]+=pot-f.pot;
    addStep({n,pot:f.pot,i:index,label:'退回未跟注部分 '+fmt(pot-f.pot)});
  }
  pot=f.pot;
  if(f.second)addStep({n,pot,second:true,label:'双重命运 · 乙路公共牌'});
  for(const [k,a] of f.awards.entries()){
    a.winners.forEach((i,j)=>{stacks[i]+=Math.floor(a.amount/a.winners.length)+(j<a.amount%a.winners.length?1:0);});
    addStep({n,pot,win:a.winners,second:a.run===1,label:poolName(a,k)+' · '+a.winners.map(i=>esc(f.names[i])).join('、')+' +'+fmt(a.amount),zoom:true});
    pot-=a.amount;
  }
  if(f.rabbit)addStep({n:5,pot:0,rabbit:true,label:'兔子狩猎 · 假设牌面，不计输赢'});
  $('screen').innerHTML='<div id="scene"></div><input type="range" id="scrub" aria-label="回放进度" min="0" max="'+(steps.length-1)+'" value="0"><nav class="tabs">'+action('rewind','重播')+action('pause','暂停')+action('speed','1×')+action('skipStep','下一帧')+'</nav>'+
    '<p>仅展示自己的牌及已公开的牌。胜率为已亮牌的最终争池者在该街的估算池份额，平分折算，不含边池。</p>';
  if(f.cards[seat].length&&!f.shown[seat]&&!f.shared.includes(seat)){
    $('screen').insertAdjacentHTML('beforeend',action('shareHand','授权全桌在回放查看我这手暗牌'));
    $('shareHand').onclick=()=>{
      if(confirm('确认向本桌所有人公开第 '+f.hand+' 手自己的底牌？本场内不能撤回。'))send({type:'share',hand:f.hand});
    };
  }
  let timer,worker,step=0,speed=1,running=true;
  const cache={};
  const contenders=f.cards.map((c,i)=>!f.folded[i]&&c.length&&c.every(x=>x!==null)?i:-1).filter(i=>i>=0);
  function frame(){
    clearTimeout(timer);
    if(!$('scene'))return;
    const x=steps[step];
    if(step===steps.length-1)running=false;
    $('pause').textContent=running?'暂停':'播放';$('scrub').value=step;
    const line=idx=>'<div id="cast'+idx+'" class="actor '+(!x.live[idx]?'out ':'')+(x.win?.includes(idx)||idx===x.i?'on':'')+'"><span>'+esc(f.names[idx])+'</span><div class="filmCards">'+cards(f.cards[idx])+'</div><small>'+fmt(x.stacks[idx])+'</small><b id="odds'+idx+'"></b></div>';
    $('scene').innerHTML='<div class="filmCards '+(x.zoom?'zoom':'')+'">'+cards((x.second?f.second:x.rabbit?f.rabbit:f.board).slice(0,x.n).concat(Array(5-x.n).fill(null)))+'</div>'+
      '<div class="moviePot '+(x.win?'moviePaid':'')+'">'+pile(x.pot)+' 底池 '+fmt(x.pot)+'</div><strong>'+x.label+'</strong><div class="cast">'+f.cards.map((c,i)=>c.length?line(i):'').join('')+'</div>';
    if((x.value||x.win)&&!document.body.classList.contains('quiet')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const center=$('scene').querySelector('.moviePot').getBoundingClientRect();
      const destinations=x.win||[x.i];
      for(const i of destinations){
        const actor=$('cast'+i)?.getBoundingClientRect();if(!actor)continue;
        const dx=actor.x+actor.width/2-center.x-center.width/2,dy=actor.y-center.y;
        const el=document.createElement('span');
        el.className='filmFlow';el.innerHTML=pile(x.value||x.pot);
        $('scene').append(el);
        const frames=[{translate:dx+'px '+dy+'px',opacity:.2},{opacity:1},{translate:'0 0',opacity:0}];
        if(x.win)frames.reverse();
        el.animate(frames,{duration:550/speed}).onfinish=()=>el.remove();
      }
    }
    const odds=()=>{
      if(!$('scene')||steps[step].second||steps[step].rabbit||!cache[steps[step].n])return;
      cache[steps[step].n].forEach((v,k)=>{$('odds'+contenders[k]).textContent=v+'%';});
    };
    if(contenders.length>=2&&!x.second&&!x.rabbit){
      if(!worker){
        worker=new Worker(new URL('./equity.js',import.meta.url),{type:'module'});
        worker.onmessage=e=>{cache[e.data.step]=e.data.rates;odds();};
      }
      if(!(x.n in cache)){
        cache[x.n]=null;
        worker.postMessage({holes:contenders.map(i=>f.cards[i]),board:f.board.slice(0,x.n),step:x.n});
      }
      odds();
    }
    if(running)timer=setTimeout(()=>{step++;frame();},(x.zoom?2000:970)/speed);
  }
  $('rewind').onclick=()=>{step=0;running=true;frame();};
  $('scrub').oninput=e=>{step=+e.target.value;running=false;frame();};
  $('pause').onclick=()=>{if(step===steps.length-1)step=0;running=!running;frame();};
  $('speed').onclick=e=>{speed=speed===1?2:speed===2?.5:1;e.target.textContent=speed+'×';frame();};
  $('skipStep').onclick=()=>{step=Math.min(steps.length-1,step+1);running=false;frame();};
  frame();
  return ()=>{clearTimeout(timer);worker?.terminate();};
}
