import {best,compare,handName} from '../public/games/poker/evaluate.js';
import {BUY_IN,GIFT} from '../public/games/poker/rules.js';

export function career(){
  return {
    played:0,folds:0,foldRun:0,passive:0,all:0,allRun:0,survive:0,timeouts:0,losing:0,
    swings:0,poor:null,likes:0,poop:0,gifts:0,bluffs:0,beats:0,net:0,won:0,
    peak:BUY_IN,low:BUY_IN,curve:[[0,BUY_IN]],best:null,duels:{},events:[]
  };
}
function note(t,p,text){
  p.life.events.push([t.hand,text]);
  if(p.life.events.length>48)p.life.events.shift();
}
export function award(t,p,name,why){
  if(p.badges.some(b=>b.name===name))return;
  p.badges.unshift({hand:t.hand,kind:'event',name,why});
  t.log.unshift({type:'honor',hand:t.hand,text:p.name+' 解锁「'+name+'」',id:++t.serial});
  t.log.length=Math.min(t.log.length,80);
}
function balance(t,p){
  const s=p.life;
  s.peak=Math.max(s.peak,p.stack);s.low=Math.min(s.low,p.stack);
  const pt=[t.hand,p.stack];
  if(s.curve.at(-1)[0]===t.hand)s.curve[s.curve.length-1]=pt;
  else s.curve.push(pt);
  // Downsample old points, preserving the start and recent hands.
  if(s.curve.length>120)s.curve=s.curve.filter((_,i)=>i%2===0||i>=80);
  if(p.stack>=50000&&!p.loans.length)award(t,p,'资本家','未借过一枚筹码，资产达到 50,000。');
}
export function borrowed(t,p,o){
  const s=p.life;
  note(t,p,'押上'+o.item+'，下手返场 +'+o.amount);
  s.lastLoan=t.hand;
  if(p.loans.length>=2)award(t,p,'人菜瘾大','本场两次破产后借款返场。');
  if(p.loans.some(l=>l.id==='kidney')&&p.loans.some(l=>l.id==='rag'))award(t,p,'裸贷专家','衣服和肾都押出去了。');
  if(p.loans.reduce((n,l)=>n+l.principal,0)>=25500)award(t,p,'牢底坐穿','本场累计借款达到 25,500。');
}
export function familyHelp(t,p,amount){
  const s=p.life;
  s.family=(s.family||0)+1;
  note(t,p,'第 '+s.family+' 次向家里求助，下手返场 +'+amount);
  award(t,p,'债台高筑','本场四项抵押都已用尽，再次破产，第一次向家里求助。');
  if(s.family>=2)award(t,p,'不肖子孙','本场第二次收下父母血汗钱。');
  if(s.family>=5)award(t,p,'啃老族','本场五次靠父母血汗钱返回牌桌。');
  if(s.family>=10)award(t,p,'家底掏空','本场向家里求助十次，父母的钱包比牌桌还薄。');
}
export function paid(t,p,debt){
  note(t,p,'还清 '+debt+' 枚本金');
  if(p.loans.filter(l=>l.paid).length>=3)award(t,p,'打工皇帝','已还清至少三笔借款。');
}
export function crowned(t,p){
  note(t,p,'独揽全桌筹码，成为冠军');
  if(p.loans.length===4)award(t,p,'逆天改命','押完四件家当后赢得全场冠军。');
}
export function startFilm(t){
  t.moves=[];
  for(const p of t.players){
    p.opening=p.stack;p.raised=false;
    if(p.stack&&p.stack<500)p.life.trough=p.stack;
    if(p.stack===1)p.life.single=true;
  }
}
export function move(t,p,label,amount=0){
  if(!t.moves)return;
  // For exceptionally long betting rounds retain monetary deltas, coalescing
  // the oldest raises on the same street instead of losing the final action.
  if(t.moves.length>=160){
    const first=t.moves.findIndex(([i,,v,n],k)=>v&&t.moves.some(([j,,w,m],l)=>l>k&&j===i&&w&&n===m));
    if(first>=0){
      const [i,,v,n]=t.moves.splice(first,1)[0];
      const later=t.moves.find(([j,,w,m])=>j===i&&w&&n===m);
      later[2]+=v;later[1]='累计投入';
    }
  }
  t.moves.push([t.players.indexOf(p),label,amount,t.board.length]);
}
export function timed(t,p,automatic){
  p.life.timeouts=automatic?p.life.timeouts+1:0;
  if(p.life.timeouts>=3)award(t,p,'时间管理大师','连续三次行动超时。');
}
const duel=(p,i)=>p.life.duels[i]??={games:0,wins:0,net:0,streak:0,large:0,knockouts:0,poop:0};
export function social(t,i,j,kind){
  const a=t.players[i],b=t.players[j],x=duel(a,j),y=duel(b,i);
  if(kind==='gift'){
    a.life.gifts+=GIFT;y.givenAt=t.hand;
    if(a.life.gifts>=1000)award(t,a,'散财童子','赠送了至少 1,000 枚筹码。');
    balance(t,a);balance(t,b);
  }
  if(kind==='like'&&++b.life.likes>=10)award(t,b,'德高望重','收到十次点赞。');
  if(kind==='poop'){
    x.poop++;
    if(++a.life.poop>=10)award(t,a,'粪发图强','本场成功投掷十次粪便。');
    y.received=(y.received||0)+1;
    if(t.players.filter(p=>p.life.duels[j]?.poop>0).length>=5)award(t,b,'万人嫌','被五位不同玩家丢过粪便。');
  }
}
export function relationships(p){
  const links={};
  for(const [i,x] of Object.entries(p.life.duels)){
    const tags=[];
    if(x.streak<=-3)tags.push('宿敌');
    if(x.streak>=3)tags.push('血脉压制');
    if(x.large>=3)tags.push('一生之敌');
    if(x.net<=-10000)tags.push('ATM提款机');
    if(x.savior)tags.push('再生父母');
    if(x.knockouts>=2)tags.push('夺命债主');
    if(x.bustedBy>=2)tags.push('天敌');
    if(x.together>=2)tags.push('难兄难弟');
    if(x.revenges)tags.push('复仇成功');
    if(x.betrayed)tags.push('恩将仇报');
    if(x.poop>=5&&x.received>=5)tags.push('相爱相杀');
    links[i]={...x,tags};
  }
  return links;
}
// Only actual heads-up contests trigger a public rematch. Never inspect cards.
export function faceoff(t){
  if(!['betting','runout'].includes(t.stage))return;
  const seats=t.players.flatMap((p,i)=>p.cards.length&&!p.fold?[i]:[]);
  if(seats.length!==2)return;
  const [i,j]=seats,x=t.players[i].life.duels[j];
  if(!x)return;
  const tag=x.knockouts>=2||x.bustedBy>=2?'天敌再战':x.large>=3?'一生之敌':
    Math.abs(x.streak)>=3?'宿敌对决':x.together>=2?'难兄难弟':x.poop>=5&&x.received>=5?'相爱相杀':'';
  if(tag)return {seats,tag,games:x.games};
}
// Allocate losses from each pot's actual contribution layers. Cancel the winner's
// own stake first and attribute split shares in seat order (odd chips included).
function rivalry(t,pools){
  const flows=new Map();
  for(const [index,pool] of pools.entries()){
    const {stakes}=pool;
    const receipts=stakes.map(()=>0);
    for(const [k,a] of t.awards.entries()){
      if((a.pool??k)!==index)continue;
      a.winners.forEach((i,n)=>{
        receipts[i]+=Math.floor(a.amount/a.winners.length)+Number(n<a.amount%a.winners.length);
      });
    }
    const losses=[],gains=[];
    stakes.forEach((cost,i)=>{
      if(!cost)return;
      const gain=receipts[i]-cost;
      if(gain>0)gains.push([i,gain]);else if(gain<0)losses.push([i,-gain]);
    });
    for(const a of gains)for(const b of losses){
      const value=Math.min(a[1],b[1]);
      if(!value)continue;
      a[1]-=value;b[1]-=value;
      const k=Math.min(a[0],b[0])*10+Math.max(a[0],b[0]);
      flows.set(k,(flows.get(k)||0)+(a[0]<b[0]?value:-value));
    }
  }
  const broke=t.players.flatMap((p,i)=>p.cards.length&&!p.stack?[i]:[]);
  for(const i of broke)for(const j of broke)if(i!==j){
    const d=duel(t.players[i],j);
    d.together=(d.together||0)+1;
    if(d.together===2)award(t,t.players[i],'难兄难弟','和 '+t.players[j].name+' 两次在同一手破产。');
  }
  for(const [k,v] of flows){
    if(!v)continue;
    const i=v>0?Math.floor(k/10):k%10,j=v>0?k%10:Math.floor(k/10);
    const a=t.players[i],b=t.players[j],x=duel(a,j),y=duel(b,i);
    x.games++;y.games++;x.wins++;x.net+=Math.abs(v);y.net-=Math.abs(v);
    if(!b.stack){x.knockouts++;y.bustedBy=(y.bustedBy||0)+1;}
    if(x.givenAt===t.hand-1&&Math.abs(v)>=1000){
      x.betrayed=true;
      award(t,a,'恩将仇报','收下 '+b.name+' 的赠礼，下一手就从对方赢走至少 1,000 枚。');
      award(t,b,'农夫与蛇','刚送出筹码，下一手就被 '+a.name+' 赢走至少 1,000 枚。');
    }
    if(Math.abs(v)>=2000){x.large++;y.large++;}
    if(!b.stack&&x.bustedBy>=2){
      award(t,a,'复仇成功','让两次令自己破产的天敌 '+b.name+' 筹码归零。');
      note(t,a,'反击天敌 '+b.name);
    }
    if(x.streak<=-3||(!b.stack&&x.bustedBy>=2))x.revenges=(x.revenges||0)+1;
    if(x.streak<=-3){
      note(t,a,'击败宿敌 '+b.name+'，结束 '+(-x.streak)+' 连败');
      award(t,a,'大仇得报','终结对同一玩家至少三次的连续败绩。');
      t.revenge=[i,j,t.hand,-x.streak];
    }
    x.streak=Math.max(0,x.streak)+1;y.streak=-x.streak;
  }
}
function habits(t,p,gain){
  const s=p.life,all=p.total>=p.opening&&p.opening>0;
  s.played++;s.net+=gain;
  if(p.fold)s.folds++;
  if(p.won)s.won++;
  s.foldRun=p.fold?s.foldRun+1:0;
  s.passive=p.raised?0:s.passive+1;
  s.losing=gain<0?s.losing+1:0;
  if(all){s.all++;s.survive=p.stack?s.survive+1:0;}
  s.allRun=all?s.allRun+1:0;
  if(s.foldRun>=5)award(t,p,'千年老苟','连续五手弃牌。');
  if(s.losing>=5)award(t,p,'慈善赌王','连续五手净亏损。');
  if(s.all>=5)award(t,p,'梭哈战神','单场全下五次。');
  if(s.allRun>=3)award(t,p,'赌徒心理','连续三手全下。');
  if(s.survive>=3)award(t,p,'命硬','连续三次全下都保住了筹码。');
  if(s.passive>=10)award(t,p,'铁公鸡','连续十手没有主动下注或加注。');
  if(p.stack>=15000||p.stack<4000){
    if(s.poor!==null&&s.poor!==(p.stack<4000))s.swings++;
    s.poor=p.stack<4000;
    if(s.swings>=3)award(t,p,'反复横跳','三次在不足 4,000 和至少 15,000 之间跨越。');
  }
  if(gain>=20000)award(t,p,'一夜暴富','单手净赢至少 20,000。');
  if(gain<=-20000)award(t,p,'一贫如洗','单手净输至少 20,000。');
  if(p.stack>0&&p.stack<500)s.trough=p.stack;
  if(p.stack===1)s.single=true;
  if(s.single&&gain>0&&p.stack>1)award(t,p,'大难不死','只剩一枚筹码后成功翻盘。');
  if(s.trough&&p.stack>=10000)award(t,p,'绝地翻盘','从 '+s.trough+' 枚重回 10,000 以上。');
  if(p.stack===0){s.trough=null;s.single=false;note(t,p,'筹码归零');}
  if(p.loans.some(l=>l.id==='kidney')&&p.streak>=5)award(t,p,'医学奇迹','抵押肾脏后连赢五手。');
  if(p.loans.at(-1)?.id==='car'&&s.lastLoan+1===t.hand&&!p.stack)award(t,p,'步行回家','抵押跑车返场第一手就破产。');
  if(p.loans.some(l=>l.id==='house')){
    s.houseProfit=(s.houseProfit||0)+gain;
    if(s.houseProfit>=10000)award(t,p,'有家不能回','抵押房产证后净赢回一万筹码。');
  }
  if(gain>0)for(const [i,x] of Object.entries(s.duels))if(x.givenAt<t.hand&&!x.savior){
    x.savior=true;
    const friend=t.players[i];
    award(t,p,'贵人相助','收下 '+friend.name+' 的赠礼后首次盈利。');
    award(t,friend,'伯乐','送出筹码后，'+p.name+' 重新赢下一手。');
  }
  if(Math.abs(gain)>=3000)note(t,p,'单手净'+(gain>0?'赢 ':'输 ')+Math.abs(gain));
}

function bestSeat(scores){
  return scores.reduce((leader,s,i)=>s&&(leader<0||compare(s.score,scores[leader].score)>0)?i:leader,-1);
}
function laneHighlights(t,board,scores,highlights,beats){
  const {players,paid:pot}=t;
  const turn=scores.map((s,i)=>s&&board.length===5?best([...players[i].cards,...board.slice(0,4)]):null);
  const top=bestSeat(turn),winner=bestSeat(scores);
  if(winner>=0){
    const score=scores[winner].score;
    highlights.push(['最强牌型',score.reduce((v,n,i)=>v+n*15**(5-i),0)]);
    if(top>=0&&compare(turn[top].score,turn[winner].score)>0){
      award(t,players[winner],'天选之子','河牌反超，拿下主池。');
      highlights.push(['最大逆转',pot]);
      for(const [i,s] of turn.entries())if(s&&!compare(s.score,turn[top].score)&&compare(scores[i].score,score)<0){
        if(beats.has(i))continue;
        beats.add(i);players[i].life.beats++;
        award(t,players[i],'到嘴的鸭子飞了','转牌领先，河牌遭反超。');
        note(t,players[i],'被河牌逆转');
      }
    }
  }
}

export function record(t,scores,pools,second){
  rivalry(t,pools);
  const {players,hand,board,paid:pot}=t;
  const highlights=[['最大底池',pot],['最近一手',hand]];
  const highest=players.reduce((a,b)=>a.stack>b.stack?a:b);
  if(highest.stack>=15000&&players.every(p=>p===highest||p.stack<highest.stack)&&t.richSeat!==players.indexOf(highest)){
    t.richSeat=players.indexOf(highest);
    note(t,highest,'登上首富席位，持有 '+highest.stack+' 枚筹码');
  }
  const beats=new Set();
  laneHighlights(t,board,scores,highlights,beats);
  if(second)laneHighlights(t,t.second,second,highlights,beats);
  let bluff;
  for(const [i,p] of players.entries()){
    if(!p.cards.length)continue;
    const gain=p.stack-p.opening;
    habits(t,p,gain);
    const f=second?.[i]&&compare(second[i].score,scores[i].score)>0?second[i]:scores[i],s=p.life;
    if(p.regretAt===hand)highlights.push(['最离谱弃牌',pot]);
    if(f){
      if(!s.best||compare(f.score,s.best.score)>0)s.best={...f,name:handName(f.score),hand};
      if(!p.won&&p.cards.filter(c=>c%13===12).length>=2){
        award(t,p,'冤种','摊牌时拿着一对 A，却没赢到筹码。');
        highlights.push(['最惨冤种',pot]);
      }
      if(!p.won&&[scores,second].some(lane=>lane?.[i]?.score[0]===7&&lane.some(s=>s?.score[0]===8))){
        award(t,p,'至尊冤种','四条输给同花顺。');highlights.push(['最惨冤种',1e6+pot]);
      }
      if(p.won&&p.cards.length===2&&p.cards.some(c=>c%13===0)&&p.cards.some(c=>c%13===5)&&
          Math.floor(p.cards[0]/13)!==Math.floor(p.cards[1]/13))
        award(t,p,'以小博大','不同花色的 2 和 7 摊牌获胜。');
    }
    // An uncalled high-card win is saved privately; no rank or badge is
    // broadcast until the owner opts in to showing this hand in the archive.
    if(!t.show&&p.won&&p.raised&&p.lastRaise===board.length){
      const values=[...p.cards,...board];
      const made=best(values);
      if(made?made.score[0]===0:new Set(values.map(c=>c%13)).size===values.length){
        bluff=i;s.bluffs++;s.bluffHand??=hand;
        highlights.push(['最成功诈唬',pot,i]);
      }
    }
  }
  const film={hand,pot,bluff,second:t.second?[...t.second]:undefined,board:[...board],names:players.map(p=>p.name),moves:t.moves||[],
    open:players.map(p=>p.opening),cards:players.map(p=>[...p.cards]),
    shown:players.map(p=>!!(t.show&&!p.fold)),shared:[],awards:t.awards,
    folded:players.map(p=>p.fold),closing:players.map(p=>p.stack)};
  t.films??={};t.picks??={};
  for(const [title,weight,secret] of highlights){
    const key=secret===undefined?title:title+secret;
    if((t.picks[key]?.weight??-1)<weight)t.picks[key]={hand,title,weight,secret};
  }
  t.films[hand]=film;
  const keep=new Set(Object.values(t.picks).map(x=>x.hand));
  for(const h of Object.keys(t.films))if(!keep.has(+h))delete t.films[h];
}
export function report(t){
  for(const p of t.players)if(p.cards.length)balance(t,p);
  if(t.hand%5)return;
  const list=t.players;
  const leader=field=>list.reduce((a,b)=>field(a)>=field(b)?a:b);
  // Settlement balances include repayments. Headlines use the actual hand delta.
  const gain=p=>t.films[t.hand].closing[list.indexOf(p)]-p.opening;
  const rich=leader(p=>p.stack),fall=leader(p=>-gain(p));
  const best=leader(gain);
  const loss=-gain(fall);
  const poop=list.reduce((n,p)=>n+p.life.poop,0);
  const lead=loss>=3000?fall:best;
  const why=lead.badges.filter(b=>b.hand===t.hand).map(b=>b.name);
  t.papers??=[];
  t.papers.unshift({hand:t.hand,headline:loss>=3000?fall.name+' 一手蒸发 '+loss+' 枚！':best.name+' 领跑，底池共 '+t.paid+' 枚',
    story:'第 '+t.hand+' 手，'+best.name+' 净赢 '+gain(best)+' 枚。'+
      (why.length?lead.name+' 领走「'+why.join('」「')+'」。':'')+
      (fall.stack===0&&loss>0?fall.name+' 两手空空，正望向借款柜台。':'首富席位目前属于 '+rich.name+'。'),
    rich:rich.name,fish:loss>0?fall.name:'暂无',charity:leader(p=>p.life.gifts).life.gifts?leader(p=>p.life.gifts).name:'暂无',poop});
  t.papers.length=Math.min(t.papers.length,24);
}
export function share(t,i,hand){
  const f=t.films?.[hand];
  if(!Number.isInteger(hand)||!f?.cards[i]?.length||f.shown[i]||f.shared.includes(i))throw Error('无法公开这手牌');
  f.shared.push(i);
  if(t.picks['最成功诈唬'+i]?.hand===hand)award(t,t.players[i],'诈金花出身','以高牌下注，迫使全桌弃牌。');
}
export function archive(t,seat){
  const films=Object.values(t.films||{}).map(f=>{
    const titles=Object.values(t.picks).filter(x=>x.hand===f.hand&&
      (x.secret===undefined||x.secret===seat||f.shared.includes(x.secret))).map(x=>x.title);
    const cards=f.cards.map((c,i)=>i===seat||f.shown[i]||f.shared.includes(i)?c:
      c.map((v,k)=>f.single?.seat===i&&f.single.index===k?v:null));
    const {bluff,...visible}=f;
    return {...visible,titles,cards};
  }).filter(f=>f.titles.length);
  const lives=t.players.map((p,i)=>{
    const {best,events,curve,low,peak,won,net,poop,likes,bluffs,folds,played,beats,gifts}=p.life;
    return {best,events,curve,low,peak,won,net,poop,likes,folds,played,beats,gifts,family:p.life.family||0,
      bluffs:i===seat||t.stage==='finished'?bluffs:undefined,
      links:relationships(p),loans:p.loans.map(l=>l.id)};
  });
  return {films,papers:t.papers||[],lives,hand:t.hand,finished:t.stage==='finished'};
}
