import {CAPACITY,titles,specialFor,pledges,GIFT,BUY_IN,FAMILY,quips,poolName} from '../public/games/poker/rules.js';
export {BUY_IN};
import {career,faceoff,award,share,familyHelp,borrowed,paid,crowned,startFilm,move,timed,record,report,social,relationships} from './poker-life.js';
export const titleOf=stack=>titles.find(([min])=>stack>=min)[1];
import {best,compare,handName} from '../public/games/poker/evaluate.js';
export {best,compare,handName,five} from '../public/games/poker/evaluate.js';
const rank=c=>c%13+2,suit=c=>Math.floor(c/13);
function shuffled(){
  const a=Array.from({length:52},(_,i)=>i);
  const word=new Uint32Array(1);
  for(let n=a.length;n>1;n--){
    do{crypto.getRandomValues(word);}while(word[0]>=Math.floor(4294967296/n)*n);
    const j=word[0]%n;
    [a[n-1],a[j]]=[a[j],a[n-1]];
  }
  return a;
}
const sum=(a,fn)=>a.reduce((s,p)=>s+fn(p),0);
export const pot=t=>sum(t.players,p=>p.total);
function next(t,start,ok){
  for(let k=1;k<=t.players.length;k++){
    const i=(start+k)%t.players.length;
    if(ok(t.players[i]))return i;
  }
  return -1;
}
const live=p=>!p.fold;
const able=p=>live(p)&&p.stack>0;
export function log(t,text,type='action'){
  t.log.unshift({text,type,id:++t.serial,hand:t.hand});
  if(t.log.length>80)t.log.pop();
}
export function table(){
  return {players:[],hand:0,dealer:-1,board:[],turn:-1,stage:'waiting',log:[],serial:0,awards:[],big:100,bet:0};
}
export function addPlayer(t,name,bot=false){
  if(t.players.length>=CAPACITY)throw Error('房间已满');
  const p={name,bot,life:career(),loans:[],returning:0,badges:[],streak:0,stack:BUY_IN,cards:[],total:0,in:0,fold:false,last:'',title:titleOf(BUY_IN)};
  t.players.push(p);
  return p;
}
function honors(t){
  for(const p of t.players){
    const title=!p.stack&&!p.fold&&['betting','runout'].includes(t.stage)?'倾囊':titleOf(p.stack);
    if(p.title===title)continue;
    p.title=title;
    log(t,p.name+' 获得「'+title+'」','honor');
  }
}
// Only publish the regret badge, never a folded hand's rank or cards.
function achievements(t,scores,second){
  const lanes=second?[scores,second]:[scores];
  const boards=second?[t.board,t.second]:[t.board];
  const leaders=lanes.map((lane,k)=>boards[k].length===5?t.players.reduce((high,p,i)=>{
    if(p.fold)return high;
    const score=(lane[i]||best([...p.cards,...boards[k]])).score;
    return !high||compare(score,high)>0?score:high;
  },null):null);
  const names=['单骑','金对','双喜','三杰','顺风','花魁','福禄','四喜','天梯'];
  for(const [i,p] of t.players.entries()){
    if(!p.cards.length&&!p.won)continue;
    p.streak=p.won?(p.streak||0)+1:0;
    const regret=p.fold&&p.cards.length&&leaders.some((high,k)=>high&&compare(best([...p.cards,...boards[k]]).score,high)>0);
    if(!regret&&!p.won&&!lanes.some(lane=>lane[i]?.score[0]>=4))continue;
    const earned=[];
    p.badges??=[];
    function give(kind,name,why){
      if(p.badges.some(b=>b.name===name))return;
      const badge={kind,name,why,hand:t.hand};
      p.badges.unshift(badge);
      earned.push(name);
    }
    if(regret){
      p.regretAt=t.hand;
      give('event','悔断肠','公共牌发齐后才发现，弃掉的牌本能独赢。');
    }else if(!t.show)give('event','空城','未摊牌就拿下底池');
    else for(const [k,lane] of lanes.entries()){
      const score=lane[i].score;
      const won=t.awards.some(a=>(a.run??0)===k&&a.winners.includes(i));
      if(!won&&score[0]<4)continue;
      give('hand',handName(score)==='皇家同花顺'?'皇者':names[score[0]],
        (second?(k?'乙路 · ':'甲路 · '):'')+(won?'以'+handName(score)+'赢得底池':'摊牌亮出'+handName(score)));
    }
    if(p.won)victoryBadges(t,p,i,give);
    if(earned.length)log(t,p.name+' 解锁「'+earned.join('」「')+'」','honor');
  }
}
function victoryBadges(t,p,i,give){
    if(t.hand===1)give('event','头彩','拿下本桌第一手');
    if(p.streak===2)give('event','连胜','连续两手获胜');
    if(p.streak===3)give('event','三连','连续三手获胜');
    if(p.last==='全下')give('event','逆袭','全下后赢得底池');
    if(t.awards.some(a=>a.winners.length>1&&a.winners.includes(i)))give('event','分金','与其他玩家平分底池');
    if(t.second&&[0,1].every(run=>t.awards.some(a=>a.run===run&&a.pool===0&&a.winners.length===1&&a.winners[0]===i)))
      give('event','双喜临门','双重命运中独赢两条线路的主池。');
    if(t.awards.some((a,k)=>(a.pool??k)>0)&&t.awards.every(a=>a.winners.length===1&&a.winners[0]===i))give('event','通吃','独赢主池和全部边池');
    if(specialFor(t.hand))give('event','奇兵','赢得特殊牌局');

}
// A loan decision is possible only between hands. Never re-open a settled pot.
export const nextSeat=p=>p.stack>0||p.returning>0;
function finishSettlement(t){
  if(t.players.some(p=>p.offer)){t.stage='rebuy';return;}
  const remaining=t.players.filter(nextSeat);
  if(remaining.length>1){t.stage='result';return;}
  t.stage='finished';
  const champion=remaining[0];
  champion.badges.unshift({name:'冠军',kind:'event',why:'独揽全桌筹码',hand:t.hand});
  crowned(t,champion);
  log(t,champion.name+' 成为本桌冠军','honor');
}
const exhausted=p=>pledges.every(o=>p.loans.some(l=>l.id===o.id));
export function pawn(t,seat,id){
  const p=t.players[seat];
  if(t.stage!=='rebuy'||!p?.offer||p.stack||p.returning||p.bot)throw Error('当前不能借款');
  if(id==='pass'){
    log(t,p.name+' 选择观战','deal');
  }else if(id==='family'){
    if(!exhausted(p))throw Error('还有抵押物可用');
    p.returning=FAMILY;
    familyHelp(t,p,FAMILY);
    log(t,p.name+' 收下父母血汗钱 · 第 '+p.life.family+' 次，下一手 +'+FAMILY,'deal');
  }else{
    const offer=pledges.find(o=>o.id===id);
    if(!offer||p.loans.some(l=>l.id===id))throw Error('抵押物不可用');
    p.loans.push({id,principal:offer.amount,paid:false});
    p.returning=offer.amount;
    borrowed(t,p,offer);
    p.badges.unshift({name:offer.mark,kind:'debt',hand:t.hand,
      why:'抵押「'+offer.item+'」借入 '+offer.amount+' 枚虚拟筹码。'+offer.quip});
    log(t,p.name+' 抵押「'+offer.item+'」，下一手 +'+offer.amount+'，获称「'+offer.mark+'」','honor');
    if(p.loans.length===pledges.length){
      p.badges.unshift({name:'家破人亡',kind:'debt',hand:t.hand,why:'本场已把四件道具全部抵押给黑心放贷人。'});
      log(t,p.name+' 已押光家当，解锁「家破人亡」','honor');
    }
  }
  p.offer=false;
  finishSettlement(t);
}
export function expireOffers(t,absent=()=>true){
  if(t.stage!=='rebuy')return;
  for(const p of t.players)if(p.offer&&absent(p)){
    p.offer=false;
    log(t,p.name+' 离线，转入观战席','deal');
  }
  finishSettlement(t);
}
function outstanding(p,id){
  const loans=p.loans.filter(l=>!l.paid&&(id==='all'||l.id===id));
  return {loans,amount:sum(loans,l=>l.principal)};
}
function collect(t,p,{loans,amount}){
  p.stack-=amount;
  for(const loan of loans)loan.paid=true;
  paid(t,p,amount);
  if(p.loans.some(l=>!l.paid)){
    log(t,p.name+' 主动偿还本金 '+amount,'deal');
    return;
  }
  if(!p.badges.some(b=>b.name==='上岸'))
    p.badges.unshift({name:'上岸',kind:'event',hand:t.hand,why:'首次还清黑心放贷人的全部本金。'});
  log(t,p.name+' 还清本金 '+amount+'，成功上岸','honor');
}
// Outstanding bets and side pots are immutable until settlement.
export function repay(t,seat,id){
  const p=t.players[seat];
  if(!p||p.bot||p.left||p.returning)throw Error('当前不能还款');
  if(['betting','runout'].includes(t.stage)){
    if(id==='cancel'&&p.repay){delete p.repay;return;}
    if(!outstanding(p,id).amount||p.repay)throw Error('请先核对还款预约');
    p.repay=id;return;
  }
  const due=outstanding(p,id);
  if(!['result','rebuy'].includes(t.stage)||!due.amount)throw Error('当前无此待还借款');
  if(p.stack<=due.amount)throw Error('还款后需至少保留 1 枚筹码');
  collect(t,p,due);
  honors(t);
}
function settleLoans(t){
  for(const p of t.players){
    if(!p.cards.length)continue;
    const all=outstanding(p,'all');
    if(all.amount&&p.stack>=BUY_IN+all.amount)collect(t,p,all);
    else if(p.repay){
      const due=outstanding(p,p.repay);
      if(due.amount&&p.stack>due.amount)collect(t,p,due);
      else p.skipped=t.hand;
    }
    delete p.repay;
    p.offer=!!(!p.bot&&!p.left&&!p.stack&&p.cards.length);
  }
}
export function gift(t,from,to){
  const p=t.players[from],q=t.players[to];
  if(t.stage!=='result'||!p||!q||p===q||p.stack<=GIFT||!q.stack||p.gifted===t.hand)
    throw Error('仅限结算后双方有余筹时赠送，每手一次');
  p.stack-=GIFT;q.stack+=GIFT;p.gifted=t.hand;
  social(t,from,to,'gift');
  log(t,p.name+' 送给 '+q.name+' '+GIFT+' 枚筹码','deal');
  honors(t);
}
function put(p,n){
  p.stack-=n;p.in+=n;p.total+=n;
}
export function deal(t,include=()=>true){
  // Sitting out is not elimination: preserve the seat, chips and any pending buy-in.
  const playing=new Set(t.players.filter(p=>nextSeat(p)&&!p.away&&include(p)));
  if(!['waiting','result'].includes(t.stage)||playing.size<2)throw Error('还不能发牌');
  t.hand++;
  for(const p of playing)if(p.returning){
    p.stack=p.returning;p.returning=0;
    log(t,p.name+' 带着 '+p.stack+' 枚筹码返场','deal');
  }
  startFilm(t);
  t.big=100;
  delete t.second;delete t.runChoice;delete t.rabbit;delete t.exposure;
  const special=specialFor(t.hand);
  if(special?.id==='double')t.big*=2;
  t.deck=shuffled();t.board=[];t.awards=[];t.paid=0;t.show=false;t.stage='betting';
  t.bet=t.raise=t.big;
  for(const p of t.players){
    const active=playing.has(p);
    Object.assign(p,{ready:false,fold:!active,last:active?'':nextSeat(p)?'本手轮休':'出局',total:0,in:0,acted:null,cards:[],won:0});
  }
  t.dealer=next(t,t.dealer,live);
  const small=t.smallBlind=playing.size===2?t.dealer:next(t,t.dealer,live);
  const big=t.bigBlind=next(t,small,live);
  const holeCount=special?.id==='triple'?3:2;
  for(let i=0;i<holeCount;i++)for(let j=1;j<=t.players.length;j++){
    const p=t.players[(t.dealer+j)%t.players.length];
    if(live(p))p.cards.push(t.deck.pop());
  }
  for(const [i,blind,label] of [[small,t.big/2,'小盲'],[big,t.big,'大盲']]){
    const p=t.players[i];
    put(p,Math.min(blind,p.stack));p.last=label;move(t,p,label,p.in);
  }
  log(t,'第 '+t.hand+' 手 · '+t.players[t.dealer].name+' 坐庄 · 盲注 '+t.big/2+' / '+t.big,'deal');
  if(special){
    if(special.id==='flash')drawBoard(t);
    log(t,'特别局 · '+special.name+' · '+special.rule,'deal');
  }
  advance(t,big);
  if(t.stage==='betting'||t.stage==='runout')honors(t);
}
export function options(t){
  if(t.stage!=='betting'||t.turn<0)return null;
  const p=t.players[t.turn],max=p.in+p.stack;
  const min=t.bet+t.raise;
  const others=t.players.some(o=>o!==p&&able(o));
  const open=p.acted===null||t.bet-p.acted>=t.raise;
  return {call:Math.min(p.stack,Math.max(0,t.bet-p.in)),max,min:Math.min(max,min),
    canRaise:others&&open&&max>t.bet};
}
export function act(t,seat,action,amount,automatic=false){
  const o=options(t);
  if(!o||seat!==t.turn)throw Error('还没轮到你');
  const p=t.players[seat];
  const previous=p.in;
  if(action==='fold'){p.fold=true;p.last='弃牌';}
  else if(action==='call'){
    put(p,o.call);
    p.last=!p.stack?'全下':o.call?'跟注':'过牌';
  }else if(action==='raise'&&o.canRaise&&Number.isSafeInteger(amount)&&amount>=o.min&&amount<=o.max){
    put(p,amount-p.in);
    p.last=!p.stack?'全下':t.bet?'加注':'下注';
    t.raise=Math.max(t.raise,amount-t.bet);t.bet=amount;
  }else throw Error('无效的下注金额');
  if(action==='raise'){p.raised=true;p.lastRaise=t.board.length;}
  timed(t,p,automatic);
  move(t,p,p.last,p.in-previous);
  p.acted=t.bet;
  log(t,p.name+' · '+p.last+(['弃牌','过牌'].includes(p.last)?'':' '+p.in));
  advance(t,seat);
  if(t.stage==='betting'||t.stage==='runout')honors(t);
}
function advance(t,after){
  const active=t.players.filter(able);
  if(t.players.filter(live).length===1)return settle(t);
  // A single stack facing only all-ins can still call/fold, but not bet into an empty side pot.
  if(active.length===1)t.bet=Math.max(...t.players.filter(live).map(p=>p.in));
  t.turn=next(t,after,p=>able(p)&&(p.in<t.bet||p.acted===null&&active.length>1));
  if(t.turn!==-1)return;
  if(t.board.length===5)return settle(t);
  if(active.length<2){t.stage='runout';t.show=true;return;}
  street(t);
}
function drawBoard(t){
  t.deck.pop();
  const count=t.board.length?1:3;
  for(let i=0;i<count;i++)t.board.push(t.deck.pop());
}
export function street(t){
  if(t.board.length===5)return settle(t);
  drawBoard(t);
  if(t.second)drawBoard({deck:t.deck,board:t.second});
  t.bet=0;t.raise=t.big;
  for(const p of t.players){
    p.in=0;p.acted=null;
    if(able(p))p.last='';
  }
  log(t,['','','','翻牌','转牌','河牌'][t.board.length],'deal');
  if(t.stage==='betting')t.turn=next(t,t.dealer,able);
}
// The two lanes have the same prefix, but use separate burns and draws from one deck.
export function chooseRuns(t,twice){
  if(t.stage!=='runout'||t.board.length>=5||t.runChoice)throw Error('已结束选择');
  t.runChoice=twice?2:1;
  if(twice)t.second=[...t.board];
  log(t,twice?'双重命运 · 甲乙两路各分一半':'按原牌局发一组公共牌','deal');
}
function uncontested(t){
  return !t.show&&t.awards.length>0&&['result','rebuy','finished'].includes(t.stage);
}
export function hunt(t,seat){
  if(!uncontested(t)||t.rabbit||t.board.length===5||!t.players[seat]?.cards.length)
    throw Error('本手无法追兔子');
  // Simulate the unplayed streets, never change the actual board, deck or scores.
  const ghost={deck:[...t.deck],board:[...t.board]};
  while(ghost.board.length<5)drawBoard(ghost);
  t.rabbit=ghost.board;
  t.films[t.hand].rabbit=t.rabbit;
  log(t,t.players[seat].name+' 发起兔子狩猎 · 假设牌面不计输赢','deal');
}
export function expose(t,seat,mode,line){
  const p=t.players[seat];
  if(!uncontested(t)||!p?.won||t.exposure||!Number.isInteger(line)||!Object.hasOwn(quips,line)||
     !(Number.isInteger(mode)&&mode>=0&&mode<p.cards.length||mode==='all'||mode==='slam'))
    throw Error('只能由未摊牌的赢家亮牌一次');
  const full=typeof mode==='string',film=t.films[t.hand];
  if(full){
    if(!film.shared.includes(seat))share(t,seat,t.hand);
    if(film.bluff===seat)award(t,p,'空城计','高牌下注逼退所有对手，主动亮出整手底牌。');
  }else film.single={seat,index:mode};
  t.exposure={seat,mode,line};
  log(t,p.name+(full?mode==='slam'?' 甩牌亮相':' 亮出全部底牌':' 只亮一张')+(line?'：「'+quips[line]+'」':''),'win');
}
export function settle(t){
  t.turn=-1;t.show=t.players.filter(live).length>1;t.paid=pot(t);
  const lanes=(t.second?[t.board,t.second]:[t.board]).map(board=>
    t.players.map(p=>t.show&&live(p)?best([...p.cards,...board]):null));
  const scores=lanes[0];
  const levels=[...new Set(t.players.map(p=>p.total))].sort((a,b)=>a-b);
  const pools=[];
  let prev=0;
  for(const level of levels){
    if(!level)continue;
    const contributors=t.players.filter(p=>p.total>=level);
    const stakes=t.players.map(p=>p.total>=level?level-prev:0);
    const amount=(level-prev)*contributors.length;
    prev=level;
    if(contributors.length===1){contributors[0].stack+=amount;t.paid-=amount;continue;}
    const eligible=t.players.map((p,i)=>i).filter(i=>live(t.players[i])&&t.players[i].total>=level);
    if(!eligible.length)throw Error('底池无人可领');
    // Folded contributions alone don't form a new side pot. Round odd chips once per pot.
    const last=pools.at(-1);
    if(last&&last.eligible.length===eligible.length){
      last.amount+=amount;last.stakes=last.stakes.map((v,i)=>v+stakes[i]);
    }else pools.push({amount,eligible,stakes});
  }
  for(const [run,lane] of lanes.entries())for(const [pool,part] of pools.entries()){
    const {eligible}=part;
    const amount=t.second?(run?Math.floor(part.amount/2):Math.ceil(part.amount/2)):part.amount;
    if(!amount)continue;
    let winners=[eligible[0]];
    for(const i of eligible.slice(1)){
      const c=compare(lane[i].score,lane[winners[0]].score);
      if(c>0)winners=[i];else if(!c)winners.push(i);
    }
    const distance=i=>(i-t.dealer+t.players.length-1)%t.players.length;
    winners.sort((a,b)=>distance(a)-distance(b));
    winners.forEach((i,n)=>{
      const share=Math.floor(amount/winners.length)+(n<amount%winners.length?1:0);
      t.players[i].stack+=share;t.players[i].won+=share;
    });
    t.awards.push(t.second?{amount,winners,run,pool}:{amount,winners});
  }
  t.stage='result';
  for(const [k,a] of t.awards.entries()){
    const names=a.winners.map(i=>t.players[i].name).join('、');
    log(t,names+(a.winners.length>1?' 平分':' 赢得')+poolName(a,k)+' · '+a.amount+
      (t.show?' · '+handName(lanes[a.run??0][a.winners[0]].score):''),'win');
  }
  // Count play, stakes and streaks once, even when a player wins both boards.
  achievements(t,scores,lanes[1]);
  record(t,scores,pools,lanes[1]);
  for(const p of t.players){p.in=0;p.total=0;}
  settleLoans(t);
  report(t);
  honors(t);
  finishSettlement(t);
}
// Decisions see only own cards and public board/bets, not the deck or rivals' cards.
export function botMove(t){
  const p=t.players[t.turn],o=options(t);
  const [a,b,c]=p.cards.map(rank).sort((a,b)=>b-a);
  const suited=p.cards.some((card,i)=>p.cards.slice(i+1).some(other=>suit(card)===suit(other)));
  const post=best([...p.cards,...t.board]);
  const strength=post?Math.min(.96,.22+post.score[0]*.17+post.score[1]/100):
    (a===b||b===c) ? .75+a/70 : (a+b)/40+(suited?.13:0);
  if(o.canRaise&&Math.random()<(strength**3+.025)*(p.acted===null?1:.12)){
    return ['raise',Math.min(o.max,Math.max(o.min,t.bet+Math.round(pot(t)*.012)*50))];
  }
  if(o.call&&o.call/(pot(t)+o.call)+Math.random()*.36>strength+.16)return ['fold'];
  return ['call'];
}
export function view(t,seat){
  const players=t.players.map((p,i)=>{
    const reveal=i===seat||t.show&&live(p);
    const exposed=t.exposure?.seat===i?t.exposure.mode:undefined;
    const cards=reveal?p.cards:p.cards.map((c,k)=>exposed===k||typeof exposed==='string'?c:null);
    const second=reveal&&t.second&&p.cards.length?best([...cards,...t.second]):null;
    const hand=reveal&&p.cards.length?best([...cards,...t.board]):null;
    return {name:p.name,bot:p.bot,ready:!!p.ready,away:!!p.away,returning:p.returning,stack:p.stack,fold:p.fold,last:p.last,won:p.won||0,
      other:second?{hand:handName(second.score),best:second.cards}:undefined,
      privateBluff:i===seat?p.life.bluffHand:undefined,
      title:p.title,featured:p.featured,pledged:p.loans.map(l=>l.id),badges:p.badges||[],in:p.in,committed:p.total,cards,hand:hand?handName(hand.score):'',best:hand?.cards};
  });
  const me=t.players[seat];
  return {seat,players,choice:me?.choice||0,rivalry:faceoff(t),links:me?relationships(me):{},revenge:t.revenge,paper:t.papers?.[0]?.hand,used:me?.loans.map(l=>l.id)||[],gifted:me?.gifted===t.hand,
    family:me?.life.family||0,canFamily:!!me?.offer&&exhausted(me),
    canHunt:!!(uncontested(t)&&!t.rabbit&&t.board.length<5&&me?.cards.length),
    canExpose:!!(uncontested(t)&&!t.exposure&&me?.won),
    second:t.second,rabbit:t.rabbit,exposure:t.exposure,
    loans:me?.loans.map(({id,principal,paid})=>({id,principal,paid}))||[],
    repayment:me?.repay||null,skipped:!!me&&me.skipped===t.hand,
    debt:me?sum(me.loans,l=>l.paid?0:l.principal):0,canPawn:!!t.players[seat]?.offer,pending:t.players.filter(p=>p.offer).length,
    show:!!t.show,turn:t.turn,hand:t.hand,dealer:t.dealer,smallBlind:t.smallBlind,bigBlind:t.bigBlind,board:t.board,log:t.log,stage:t.stage,
    pot:t.paid||pot(t),big:t.big,bet:t.bet,awards:t.awards,actions:t.turn===seat&&!me?.away?options(t):null};
}
