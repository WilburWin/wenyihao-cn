import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPlayer,pawn,table,deal,settle,act,view,expireOffers} from '../worker/poker-engine.js';
import {archive,share,social,relationships} from '../worker/poker-life.js';
import {PokerRoom} from '../worker/poker-room.js';
import {grade} from '../public/games/poker/stage.js';
function build(n=2){
  const t=table();
  for(let i=0;i<n;i++)addPlayer(t,'P'+i);
  return t;
}
const has=(p,name)=>p.badges.some(b=>b.name===name);
function duel(t,first,second,board,amount=100){
  deal(t);
  t.board=board;
  t.players.forEach((p,i)=>{
    p.cards=i?second:first;p.stack=p.opening-amount;p.total=amount;
  });
  settle(t);
}
test('life: five-hand issue, river reversal, rematch streaks, profiles and projections',()=>{
  const t=build(),[a,b]=t.players;
  for(let i=0;i<4;i++)duel(t,[12,25],[4,5],[0,1,23,46,3]);
  assert.ok(has(a,'冤种')&&has(a,'到嘴的鸭子飞了'));
  assert.ok(has(b,'天选之子'));
  assert.equal(a.life.net,-400);
  assert.equal(a.life.net,-b.life.net);
  assert.deepEqual(view(t,0).links[1].tags,['宿敌']);
  assert.ok(view(t,1).links[0].tags.includes('血脉压制'));
  duel(t,[4,5],[12,25],[0,1,23,46,3]);
  assert.ok(has(a,'大仇得报'));
  assert.deepEqual(t.revenge,[0,1,5,4]);
  assert.equal(a.life.net,-300);
  const book=archive(t,0);
  assert.equal(book.papers[0].hand,5);
  assert.ok(book.films.some(f=>f.titles.includes('最大逆转')));
  assert.ok(book.films.some(f=>f.titles.includes('最近一手')));
  assert.equal(book.lives[0].best.name,'同花');
  assert.equal(book.lives[0].curve.length,6);
  assert.equal(view(t,1).players[0].life,undefined);
  assert.equal(view(t,1).films,undefined);
});
test('life: uncalled high-card bets and folded cards stay private until per-seat consent',()=>{
  const t=build();deal(t);
  t.players[0].cards=[12,24];t.players[1].cards=[11,22];
  t.board=[0,19,29,41,9];
  act(t,0,'raise',300);act(t,1,'fold');
  assert.equal(view(t,0).players[0].privateBluff,1);
  assert.equal(view(t,1).players[0].privateBluff,undefined);
  const own=archive(t,0),other=archive(t,1);
  assert.deepEqual(other.films[0].cards[0],[null,null]);
  assert.deepEqual(own.films[0].cards[1],[null,null]);
  assert.ok(own.films[0].titles.includes('最成功诈唬'));
  assert.ok(!other.films[0].titles.includes('最成功诈唬'));
  assert.equal(other.lives[0].best,null);
  assert.equal(other.lives[0].bluffs,undefined);
  assert.throws(()=>share(t,0,2));
  share(t,0,1);assert.throws(()=>share(t,0,1));
  assert.ok(has(t.players[0],'诈金花出身'));
  assert.deepEqual(archive(t,1).films[0].cards[0],[12,24]);
  assert.deepEqual(archive(t,0).films[0].cards[1],[null,null]);
  assert.deepEqual(view(t,1).players[0].cards,[null,null]);
});
test('life: multiple titles with social thresholds survive and do not duplicate',()=>{
  const t=build(6);deal(t);
  for(let i=0;i<12;i++){
    social(t,1,0,'like');social(t,0,1,'poop');
    social(t,(i%5)+1,0,'poop');
  }
  const p=t.players[0];
  assert.ok(has(p,'万人嫌')&&has(p,'粪发图强'));
  assert.equal(p.badges.filter(b=>b.name==='德高望重').length,1);
  for(let i=0;i<5;i++)social(t,1,0,'poop');
  assert.ok(relationships(p)[1].tags.includes('相爱相杀'));
  assert.ok(grade('家破人亡')>grade('天选之子')&&grade('天选之子')>grade('裸奔'));
});
test('life: repeated folds, timed moves and archive retention',()=>{
  const t=build();
  for(let k=0;k<30;k++){
    if(t.stage==='finished')break;
    deal(t);
    if(t.turn===1)act(t,1,'call');
    act(t,0,'fold',undefined,true);
    expireOffers(t);
  }
  assert.ok(['慈善赌王','千年老苟','铁公鸡','时间管理大师'].every(n=>has(t.players[0],n)));
  assert.ok(Object.keys(t.films).length<=6);
});
test('life: four loans, full repayment, mythic comeback and conserved duel flows',()=>{
  const t=build(),[a,b]=t.players;
  b.bot=true;
  const hand=(win,amount)=>{
    duel(t,win?[4,5]:[12,25],win?[12,25]:[4,5],[0,1,23,46,3],amount);
    assert.equal(a.life.net,-b.life.net);
    assert.equal(relationships(a)[1].net,a.life.net);
  };
  for(const item of ['kidney','rag','house','car']){
    hand(false,a.stack||a.returning);
    pawn(t,0,item);
  }
  assert.ok(['裸贷专家','人菜瘾大','家破人亡','牢底坐穿'].every(n=>has(a,n)));
  for(const amount of [5000,10000,20000,5500])hand(true,amount);
  assert.equal(t.stage,'finished');
  assert.ok(['冠军','逆天改命','大仇得报','打工皇帝','有家不能回','命硬','梭哈战神'].every(n=>has(a,n)));
  assert.equal(a.stack,20000);
  assert.equal(view(t,0).debt,0);
});
test('life: socket-only gestures, pin validation and reconnect persistence do not disturb action deadline',async t=>{
  const values=new Map();
  const make=()=>new PokerRoom({storage:{
    put:data=>Object.entries(structuredClone(data)).forEach(([k,v])=>values.set(k,v)),get:k=>values.get(k)
  },blockConcurrencyWhile:f=>f(),waitUntil(){}});
  const room=make();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const client=()=>({readyState:1,messages:[],send(s){this.messages.push(JSON.parse(s));},get last(){return this.messages.at(-1);}});
  const a=client(),b=client();
  room.receive(a,{type:'create',name:'A'});room.receive(b,{type:'join',name:'B'});
  room.receive(a,{type:'start',version:room.r.version,bots:0});
  const {version,due,match}=room.r;
  room.receive(b,{type:'interact',target:0,kind:'like',hand:1});
  const links=a.messages.at(-2);
  assert.ok(links.socialLinks);
  assert.ok(!('links' in links));
  room.receive(a,{type:'gesture',label:'喝茶',hand:1});
  assert.equal(b.last.gesture.label,'喝茶');
  assert.throws(()=>room.receive(a,{type:'gesture',label:'喝茶',hand:1}));
  assert.throws(()=>room.receive(a,{type:'pin',match,name:'冠军'}));
  assert.equal(room.r.version,version);assert.equal(room.r.due,due);
  room.receive(a,{type:'action',version,move:'fold'});
  room.receive(b,{type:'pin',match,name:'头彩'});
  assert.equal(a.last.profile.featured,'头彩');
  room.receive(a,{type:'archive'});
  assert.deepEqual(a.last.archive.films[0].cards[1],[null,null]);
  assert.throws(()=>room.receive(a,{type:'share',match:'old',hand:1}));
  const next=make();await new Promise(r=>setImmediate(r));
  assert.equal(next.r.game.players[1].featured,'头彩');
  assert.equal(next.r.game.films[1].cards.length,2);
  assert.equal(next.r.game.players[1].life.won,1);
});
