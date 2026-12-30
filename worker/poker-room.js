import {table,addPlayer,deal,nextSeat,act,street,botMove,view,log,titleOf,BUY_IN,pawn,repay,gift,expireOffers,hunt,expose,chooseRuns} from './poker-engine.js';
import {career,archive,social,share,relationships} from './poker-life.js';
import {CAPACITY,gestures,reactions} from '../public/games/poker/rules.js';

const HOUR=3600000;
const names=['青松','晚风','阿洛','南星','小满','明月','星河','山岚','白露'];
const firstHuman=r=>r.game.players.findIndex(p=>!p.bot&&!p.left);

export class PokerRoom {
  constructor(ctx){
    this.ctx=ctx;
    this.peers=new Map();
    ctx.blockConcurrencyWhile(async()=>{
      this.r=await ctx.storage.get('game');
      if(!this.r)return;
      const t=this.r.game;
      t.films=await ctx.storage.get('films')||{};
      t.players.forEach(p=>{p.life??=career();p.loans??=[];p.opening??=p.stack+p.total;});
    });
  }
  async fetch(){
    const [client,server]=Object.values(new WebSocketPair());
    server.accept();this.attach(server);
    return new Response(null,{status:101,webSocket:client});
  }
  attach(ws){
    const onClose=()=>{
      const p=this.peers.get(ws);
      if(!this.peers.delete(ws))return;
      p.ready=false;
      this.publish();
    };
    ws.addEventListener('close',onClose);
    ws.addEventListener('error',onClose);
    ws.addEventListener('message',e=>{
      try{
        if(typeof e.data!=='string'||e.data.length>1024)throw Error('无效消息');
        this.receive(ws,JSON.parse(e.data));
      }catch(e){this.send(ws,{error:e.message});}
    });
  }
  send(ws,msg){
    if(ws.readyState===1)ws.send(JSON.stringify(msg));
  }
  online(p){
    return [...this.peers.values()].includes(p);
  }
  receive(ws,m){
    if(m.type==='ping')return this.send(ws,{pong:true});
    const now=Date.now();
    if(!this.peers.has(ws)){
      if(!['create','join','resume'].includes(m.type))throw Error('请先入座');
      const expired=!this.r||(!this.peers.size&&now-this.r.updated>HOUR);
      let p;
      if(m.type==='resume'){
        p=!expired&&this.r.game.players.find(q=>!q.bot&&!q.left&&q.token===m.token);
        if(!p)throw Error('座位已失效，请重新入座');
        for(const [other,player] of this.peers)if(player===p){
          this.peers.delete(other);other.close(4001,'replaced');
        }
      }else{
        const name=Array.from(String(m.name||'').trim()).slice(0,8).join('');
        if(!name)throw Error('请输入昵称');
        if(m.type==='create'){
          if(!expired&&firstHuman(this.r)>=0)throw Error('房间号已占用，请重试');
          this.r={game:table(),owner:0,practice:m.practice===true,version:0,due:0};
        }else{
          if(expired||!this.peers.size||this.r.practice)throw Error('房间不存在或已关闭');
          if(this.r.game.stage!=='waiting')throw Error('本场已开始，暂不能加入');
          if(this.r.game.players.length>=CAPACITY)throw Error('房间已满');
          if(this.r.game.players.some(q=>q.name===name))throw Error('昵称重复，请换一个');
        }
        p=addPlayer(this.r.game,name);p.token=crypto.randomUUID();
        log(this.r.game,name+' 入座','deal');
      }
      this.peers.set(ws,p);
      this.send(ws,{token:p.token});
      if(this.r.practice&&this.r.game.stage==='waiting')this.start(3);
      if(this.r.game.stage==='waiting'&&!this.online(this.r.game.players[this.r.owner]))
        this.r.owner=this.r.game.players.indexOf(p);
      this.publish();return;
    }
    const r=this.r,t=r.game,p=this.peers.get(ws),i=t.players.indexOf(p);
    if(i<0)throw Error('座位不存在');
    if(m.type==='leave'){
      this.peers.delete(ws);
      if(p.offer){
        pawn(t,i,'pass');
        if(t.stage!=='rebuy')r.due=0;
      }
      p.left=true;p.away=false;p.ready=false;
      if(t.stage==='waiting'){
        const owner=t.players[r.owner];
        t.players.splice(i,1);r.owner=t.players.indexOf(owner);
      }
      log(t,p.name+' 离桌','deal');
      this.send(ws,{left:true});
      ws.close(1000,'left');this.publish();return;
    }
    if(m.type==='archive'){
      if(now-p.readAt<200)throw Error('请稍后再读档');
      p.readAt=now;
      return this.send(ws,{archive:archive(t,i),match:r.match});
    }
    if(m.type==='share'||m.type==='pin'){
      if(!r.match||m.match!==r.match)throw Error('已换场，请重新查看');
      if(m.type==='share')share(t,i,m.hand);
      else{
        if(m.name!==''&&!p.badges.some(b=>b.name===m.name))throw Error('尚未获得该称号');
        p.featured=m.name;
      }
      this.save();
      this.profile(i);
      if(m.type==='share')this.send(ws,{archive:archive(t,i),match:r.match});
      return;
    }
    if(m.type==='gesture'){
      if(!t.hand||t.hand!==m.hand||!gestures.includes(m.label))throw Error('无效动作');
      if(now-p.reactedAt<1800)throw Error('互动太快了，稍等一下');
      p.reactedAt=now;
      for(const peer of this.peers.keys())this.send(peer,{gesture:{seat:i,label:m.label}});
      return;
    }
    if(m.type==='interact'){
      const {target,kind,hand}=m,q=t.players[target];
      if(!Number.isInteger(target)||!q||q===p||(!q.bot&&!this.online(q))||
        !hand||hand!==t.hand||typeof kind!=='string'||!Object.hasOwn(reactions,kind))throw Error('当前无法互动');
      if(kind==='hurry'&&target!==t.turn)throw Error('只能催促正在行动的人');
      if(kind==='gift'){
        if(r.due&&now>=r.due)throw Error('赠送时间已过');
        gift(t,i,target);
        this.publish();
      }else{
        // Reactions are ephemeral; don't invalidate pending bets or change deadlines.
        if(now-p.reactedAt<1800)throw Error('互动太快了，稍等一下');
        p.reactedAt=now;
        if(kind==='poop'||kind==='like'){
          const before=[p.badges.length,q.badges.length];
          social(t,i,target,kind);
          this.save();
          for(const [peer,viewer] of this.peers)if(viewer===p||viewer===q)
            this.send(peer,{socialLinks:relationships(viewer)});
          if(before[0]!==p.badges.length)this.profile(i);
          if(before[1]!==q.badges.length)this.profile(target);
        }
      }
      for(const peer of this.peers.keys())this.send(peer,{reaction:{from:i,target,kind}});
      return;
    }
    if(['expose','hunt','runs'].includes(m.type)){
      if(!r.match||m.match!==r.match||m.hand!==t.hand)throw Error('本手已结束');
      if(m.type==='runs'){
        const v=r.vote;
        if(!v||t.stage!=='runout'||now>=v.end||typeof m.value!=='boolean'||
           !v.seats.includes(i)||v.yes.includes(i))throw Error('当前不能投票');
        if(m.value)v.yes.push(i);
        if(!m.value||v.yes.length===v.seats.length)this.resolveRuns(m.value);
      }else if(m.type==='hunt')hunt(t,i);
      else expose(t,i,m.mode,m.line??0);
      this.publish();return;
    }
    if(m.type==='ready'||m.type==='away'||m.type==='watchNext'){
      // Bind to this seat and hand, not the room version: simultaneous taps must all count.
      if(r.practice||!r.match||m.match!==r.match||m.hand!==t.hand||m.choice!==(p.choice||0))
        throw Error('座位已更新，请重新确认');
      if(m.type==='watchNext'){
        if(t.stage!=='result'||!this.lineup().spectate)throw Error('目前不能推进观战');
        this.dealNext();
      }else{
        if(typeof m.value!=='boolean'||!nextSeat(p)||!['betting','runout','rebuy','result'].includes(t.stage))
          throw Error('当前不能改变座位状态');
        if(m.type==='ready'){
          if(t.stage!=='result'||p.away)throw Error('请先回桌并等待本手结算');
          p.ready=m.value;
        }else{
          if(!!p.away===m.value)throw Error('座位状态未变化');
          p.away=m.value;p.ready=false;
          // A player returning during the short auto-action delay gets a full turn.
          if(!p.away&&t.turn===i)r.due=0;
          log(t,p.name+(p.away?' 暂离，保留座位':' 回到牌桌'),'deal');
        }
        p.choice=(p.choice||0)+1;
        if(t.stage==='betting'&&t.turn===i&&p.away){
          act(t,i,p.in>=t.bet?'call':'fold');
          r.due=0;
        }else if(t.stage==='betting'||t.stage==='runout'){
          // No change to bets or the current player's clock.
          this.publish(true);return;
        }
      }
      this.publish();
      return;
    }
    if(m.type==='repay'){
      if(!r.match||r.match!==m.match||t.hand!==m.hand||m.version!==r.version||
        (r.due&&now>=r.due))throw Error('牌桌已更新，请重新确认还款');
      repay(t,i,m.id);
      if(t.stage==='betting'||t.stage==='runout'){
        // A private instruction must not invalidate someone else's action.
        this.save();
        this.send(ws,{repayment:p.repay||null});
      }else this.publish();
      return;
    }
    // Several busted seats may answer the same offer concurrently. Bind to the hand
    // and the individual unconsumed offer, not to another player's room update.
    if(m.type==='pawn'){
      if((m.match!==undefined&&m.match!==r.match)||(m.id==='family'&&m.match!==r.match)||m.hand!==t.hand||!Number.isInteger(m.version)||m.version<r.offerFrom||m.version>r.version)throw Error('本手借款已失效');
      pawn(t,i,m.id);
      if(t.stage!=='rebuy')r.due=0;
      this.publish();return;
    }
    if(m.version!==r.version)throw Error('牌桌已更新，请重新操作');
    if(m.type==='start'&&i===r.owner&&t.stage==='waiting'){
      this.start(m.bots);
    }else if(m.type==='next'&&r.practice&&t.stage==='result'&&i===r.owner){
      deal(t);
    }else if(m.type==='action'){
      if(p.away)throw Error('请先回桌');
      act(t,i,m.move,m.amount);
    }else if(m.type==='again'&&i===r.owner&&(t.stage==='finished'||(r.practice&&t.stage==='result'&&!p.stack&&!p.returning))){
      r.game=table();
      for(const q of t.players)if(this.online(q)){
        const next=addPlayer(r.game,q.name);
        next.token=q.token;
        if(q===p)r.owner=r.game.players.indexOf(next);
        for(const [sock,current] of this.peers)if(current===q)this.peers.set(sock,next);
      }
      if(r.practice)this.start(3);
    }else throw Error('现在不能这样操作');
    r.due=0;this.publish();
  }
  profile(i){
    const p=this.r.game.players[i];
    for(const peer of this.peers.keys())this.send(peer,{profile:{seat:i,badges:p.badges,featured:p.featured}});
  }
  save(){
    // Never duplicate replay frames in live snapshots.
    const {films={},...game}=this.r.game;
    this.ctx.waitUntil(this.ctx.storage.put({game:{...this.r,game},films}));
  }
  start(bots){
    const t=this.r.game;
    const owner=t.players[this.r.owner];
    const seats=t.players.filter(p=>this.online(p));
    if(!Number.isInteger(bots)||bots<0||seats.length+bots<2||seats.length+bots>CAPACITY)throw Error('需要 2 至 10 人开局');
    this.r.match=crypto.randomUUID();
    t.players=seats;
    this.r.owner=Math.max(0,seats.indexOf(owner));
    for(let i=0;i<bots;i++)addPlayer(t,'电脑·'+names[i],true);
    log(t,'全桌获授「'+titleOf(BUY_IN)+'」 · 每人 10,000 筹码','honor');
    deal(t);
  }
  lineup(){
    const seats=this.r.game.players.filter(nextSeat);
    const humans=seats.filter(p=>!p.bot&&!p.left);
    const present=humans.filter(p=>!p.away&&this.online(p));
    const count=seats.length-humans.length+present.length;
    return {count,required:present.length,ready:present.filter(p=>p.ready).length,spectate:!humans.length};
  }
  dealNext(){
    const t=this.r.game;
    for(const [i,p] of t.players.entries())if(p.left&&nextSeat(p)){
      log(t,p.name+' 的席位由电脑接替','deal');
      p.bot=true;p.name='电脑·代打'+(i+1);
      delete p.left;delete p.token;p.badges=[];delete p.featured;p.streak=0;
    }
    deal(t,p=>p.bot||this.online(p));
    this.r.due=0;
  }
  resolveRuns(twice){
    chooseRuns(this.r.game,twice);
    delete this.r.vote;this.r.due=0;
  }
  // A missing or offline voter must never be treated as consent.
  runClock(t,now){
    const r=this.r;
    if(!t.runChoice){
      const seats=t.players.flatMap((p,i)=>!p.fold&&!p.bot?[i]:[]);
      r.vote??={seats,yes:[],end:now+15000};
      const absent=seats.some(i=>t.players[i].away||!this.online(t.players[i]));
      if(!seats.length||absent||now>=r.vote.end)this.resolveRuns(false);
      else{r.due=r.vote.end;return r.due-now;}
    }
    return t.second?1450:1050;
  }
  publish(presenceOnly=false){
    clearTimeout(this.timer);
    const r=this.r,t=r.game,now=Date.now();
    const i=this.peers.size?t.players.findIndex(p=>this.online(p)):-1;
    if(!this.online(t.players[r.owner]))r.owner=i;
    let lineup;
    if(t.stage==='result'&&!r.practice){
      lineup=this.lineup();
      if(lineup.count>=2&&lineup.required>0&&lineup.ready===lineup.required){
        this.dealNext();
        lineup=undefined;
      }
    }
    const active=t.players[t.turn];
    let ms=0;
    if(t.stage==='runout')ms=this.runClock(t,now);
    else delete r.vote;
    // No deadline for a connected borrower. Give disconnected seats a minute to resume.
    if(t.stage==='rebuy'){
      let wake=Infinity;
      for(const p of t.players){
        if(!p.offer||this.online(p)||!this.peers.size)delete p.absentUntil;
        else wake=Math.min(wake,p.absentUntil??=now+60000);
      }
      if(wake<Infinity)this.timer=setTimeout(()=>this.tick(),Math.max(0,wake-now));
    }
    if(t.stage==='betting')ms=active.bot?(t.players.length>6?690:1100)+Math.floor(Math.random()*600):(active.left||active.away)?500:r.practice?0:35000;
    if(!this.peers.size||!ms)r.due=0;
    else{
      if(!r.due||active?.left&&r.due>now+ms)r.due=now+ms;
      this.timer=setTimeout(()=>this.tick(),Math.max(0,r.due-now));
    }
    r.updated=now;
    if(!presenceOnly)r.version++;
    if(t.stage==='rebuy')r.offerFrom??=r.version;
    else delete r.offerFrom;
    this.save();
    if(this.ctx.storage.setAlarm)this.ctx.waitUntil(this.ctx.storage.setAlarm(now+HOUR));
    for(const [ws,p] of this.peers){
      const s=view(t,t.players.indexOf(p));
      s.players.forEach((q,k)=>{q.online=q.bot||this.online(t.players[k]);});
      const vote=r.vote?{yes:r.vote.yes.length,total:r.vote.seats.length,
        can:r.vote.seats.includes(s.seat)&&!r.vote.yes.includes(s.seat)}:undefined;
      this.send(ws,{...s,vote,lineup,match:r.match,version:r.version,owner:r.owner,practice:r.practice,
        time:r.due?Math.max(0,r.due-now):0});
    }
  }
  tick(){
    const r=this.r,t=r.game;
    if(!this.peers.size)return;
    if(t.stage==='result')return;
    if(t.stage==='rebuy')expireOffers(t,p=>!this.online(p)&&p.absentUntil<=Date.now());
    else if(t.stage==='runout'){
      if(r.vote)this.resolveRuns(false);
      else street(t);
    }
    else if(t.stage==='betting'){
      const seat=t.turn,p=t.players[seat];
      if(p.bot)act(t,seat,...botMove(t));
      else act(t,seat,p.in>=t.bet?'call':'fold',undefined,!p.left&&!p.away);
    }
    r.due=0;this.publish();
  }
  async alarm(){
    if(!this.peers.size&&Date.now()-this.r?.updated>=HOUR){
      this.r=null;
      await this.ctx.storage.delete(['game','films']);
    }else if(this.r)await this.ctx.storage.setAlarm(Date.now()+HOUR);
  }
}
