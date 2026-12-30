import test from 'node:test';
import assert from 'node:assert/strict';
import {handName,five,best,compare,table,addPlayer,deal,options,act,view,settle,street,titleOf,pot,pawn,repay,expireOffers} from '../worker/poker-engine.js';
import {stacks} from '../public/games/poker/art.js';
import {examples} from '../public/games/poker/guide.js';
import {PokerRoom} from '../worker/poker-room.js';
import {CAPACITY,specialFor,pledges} from '../public/games/poker/rules.js';

const cards=text=>text.split(' ').map(c=>'shdc'.indexOf(c[1])*13+'23456789TJQKA'.indexOf(c[0]));
const build=(n=2)=>{
  const t=table();
  for(let i=0;i<n;i++)addPlayer(t,'Player-'+i);
  return t;
};
test('poker: illustrated hand examples and amount-dependent stacks match their labels',()=>{
  assert.equal(new Set(examples.map(([name])=>name)).size,10);
  for(const [name,cards] of examples)assert.equal(handName(five(cards)),name);
  for(const rail of [true,false]){
    assert.ok(stacks(100000,rail).flat().length>stacks(10000,rail).flat().length);
    assert.ok(stacks(10000,rail).flat().length>stacks(1000,rail).flat().length);
  }
  for(const amount of [0,1,25,49,50,98,125,500,1234,9999,10000,25775,99999,355000]){
    for(const rail of [true,false]){
      const towers=stacks(amount,rail);
      assert.ok(towers.length<=3);
      assert.equal(towers.flat().reduce((a,b)=>a+b,0),amount);
    }
  }
});
test('poker: hand categories, wheel, counterfeited pairs, board and kickers',()=>{
  for(const [i,line] of ['2c 3h 7s 8s Th','2c 2h 3s 4s Th','2c 2h 3s 3c Th','2c 2h 2s 8s Th',
    'Ac 2c 3s 4d 5h','2s 3s 5s 8s Ts','2c 2h 2s Th Ts','2c 2h 2s 2d Th','As Ks Qs Js Ts'].entries()){
    assert.equal(five(cards(line))[0],i);
  }
  assert.deepEqual(five(cards('Ac 2c 3s 4d 5h')),[4,5]);
  assert.deepEqual(best(cards('Ac Ah As Td Th Ts 8d')).score,[6,14,10]);
  assert.deepEqual(best(cards('8s 8d 9s 9h Jc Jh 2c')).score,[2,11,9,8]);
  assert.equal(compare(best(cards('5s 6s 7s 8s 9s Kh Qd')).score,best(cards('5s 6s 7s 8s 9s 3c 4d')).score),0);
  assert.ok(compare(five(cards('Ac Ad Js Th 8c')),five(cards('As Ah Js Th 7c')))>0);
});
test('poker: starts equal, heads up dealer posts SB, checking through rotates positions',()=>{
  const t=build();
  deal(t);
  assert.deepEqual(t.players.map(p=>p.stack+p.in),[10000,10000]);
  assert.deepEqual(t.players.map(p=>p.in),[50,100]);
  assert.equal(t.turn,t.dealer);
  assert.equal(view(t,0).players[1].cards[0],null);
  assert.equal(view(t,1).players[0].cards[0],null);
  assert.equal('deck' in view(t,0),false);
  assert.throws(()=>act(t,1,'call'));
  assert.throws(()=>act(t,0,'raise',150));
  act(t,0,'call');assert.equal(t.turn,1);act(t,1,'call');
  assert.equal(t.board.length,3);
  assert.equal(t.turn,1);
  while(t.stage==='betting')act(t,t.turn,'call');
  assert.equal(t.board.length,5);
  assert.equal(t.paid,200);
  assert.equal(t.stage,'result');
  assert.equal(typeof view(t,0).players[1].cards[0],'number');
  deal(t);assert.equal(t.dealer,1);
  act(t,1,'fold');
  assert.equal(t.paid,100);
  assert.deepEqual(view(t,0).players[1].cards,[null,null]);
});
test('poker: short all-in does not reopen action; cumulative full raise does',()=>{
  for(const size of [450,500]){
    const t=build(4);t.players[0].stack=350;t.players[1].stack=size;
    deal(t);assert.equal(t.turn,3);
    act(t,3,'raise',300);act(t,0,'raise',350);act(t,1,'raise',size);act(t,2,'call');
    assert.equal(options(t).canRaise,size===500);
    act(t,3,'call');
  }
  const t=build(3);t.players[1].stack=250;deal(t);
  act(t,0,'raise',200);act(t,1,'raise',250);act(t,2,'call');
  assert.equal(options(t).canRaise,false);assert.throws(()=>act(t,0,'raise',400));
  act(t,0,'call');assert.equal(t.board.length,3);
});
test('poker: folded chips, main and side pots, unmatched return and odd-chip split',()=>{
  const t=build(4);
  t.dealer=0;t.board=cards('2s 4c 6d 8s Jh');
  t.players.forEach((p,i)=>Object.assign(p,{stack:0,total:[100,300,500,300][i],won:0,
    cards:cards(['As Ad','Ks Kd','Qc Qh','Jc Js'][i]),fold:i===3}));
  settle(t);
  assert.deepEqual(t.players.map(p=>p.stack),[400,600,200,0]);
  assert.deepEqual(t.awards.map(a=>a.amount),[400,600]);
  const s=build(3);s.dealer=0;s.board=cards('As Ks Qs Js Ts');
  s.players.forEach((p,i)=>Object.assign(p,{stack:0,total:3,won:0,cards:cards(['4d 2s','3h 8h','7s 6d'][i]),fold:i===2}));
  settle(s);assert.deepEqual(s.players.map(p=>p.stack),[4,5,0]);
});
test('poker: folded bets do not split one tied pot into separately rounded payouts',()=>{
  const t=build(5);t.dealer=0;t.board=cards('As Ks Qs Js Ts');
  t.players.forEach((p,i)=>Object.assign(p,{stack:0,total:[3,3,1,2,3][i],won:0,
    cards:cards(['4d 2s','3h 8h','7s 6d','8s 9c','Tc Qd'][i]),fold:i>=2}));
  settle(t);
  assert.deepEqual(t.awards,[{amount:12,winners:[1,0]}]);
  assert.deepEqual(t.players.map(p=>p.stack),[6,6,0,0,0]);
});
test('poker: a short blind is all-in before the first action',()=>{
  const t=build();t.players[0].stack=35;deal(t);
  assert.equal(t.stage,'runout');
  assert.equal(t.players[0].title,'倾囊');
  while(t.stage==='runout')street(t);
  assert.equal(t.paid,70);
  assert.equal(t.players[0].stack+t.players[1].stack,10035);
});
test('poker: public title announcements, all-in runout, eliminated seats skipped',()=>{
  const t=build(3);deal(t);act(t,0,'raise',5000);
  assert.equal(t.players[0].title,titleOf(5000));
  assert.match(view(t,1).log[0].text,/温饱/);
  act(t,1,'raise',10000);act(t,2,'fold');act(t,0,'call');
  assert.equal(t.stage,'runout');assert.equal(t.players[1].title,'倾囊');
  while(t.stage==='runout')street(t);
  expireOffers(t);
  assert.equal(t.stage,'result');
  assert.equal(t.paid,20100);
  deal(t);assert.ok(t.players[t.turn].stack>0);
});
test('poker: simulated tables conserve every chip across blind changes, folds, and all-ins',()=>{
  let seed=123;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let n=2;n<=10;n++){
    for(let run=0;run<8;run++){
      const t=build(n);
      for(let hand=0;hand<100&&t.stage!=='finished';hand++){
        deal(t);
        let count=0;
        while(['betting','runout'].includes(t.stage)){
          assert.ok(++count<150);
          if(t.stage==='runout')street(t);
          else{
            const o=options(t),x=random();
            const move=x<.2?'fold':o.canRaise&&x>.72?'raise':'call';
            act(t,t.turn,move,x>.95?o.max:o.min);
          }
          assert.ok(t.players.every(p=>p.stack>=0&&Number.isInteger(p.stack)));
          assert.equal(t.players.reduce((s,p)=>s+p.stack,0)+pot(t),10000*n);
        }
        expireOffers(t);
      }
    }
  }
});
test('poker: announced special schedule keeps base blinds fixed and ten independent hands',()=>{
  const t=build(CAPACITY);
  assert.equal(CAPACITY,10);
  assert.throws(()=>addPlayer(t,'one too many'));
  for(let hand=1;hand<=16;hand++){
    deal(t);
    const variant=specialFor(hand)?.id;
    assert.equal(variant,({4:'flash',8:'double',12:'triple',16:'flash'})[hand]);
    assert.equal(t.board.length,variant==='flash'?3:0);
    assert.equal(t.big,hand===8?200:100);
    assert.equal(pot(t),t.big*1.5);
    const count=hand===12?3:2;
    const holes=t.players.flatMap(p=>p.cards);
    assert.equal(new Set(holes).size,10*count);
    assert.deepEqual(view(t,0).players[1].cards,Array(count).fill(null));
    if(variant==='flash'){
      assert.equal(view(t,0).players[0].best.length,5);
      assert.equal(view(t,0).players[1].best,undefined);
      for(let n=0;n<10;n++)act(t,t.turn,'call');
      assert.equal(t.board.length,4);
    }
    while(t.stage==='betting')act(t,t.turn,'call');
    assert.equal(t.board.length,5);
    assert.equal(new Set([...holes,...t.board,...t.deck]).size,49);
    assert.equal(t.players.reduce((s,p)=>s+p.stack,0),100000);
    if(variant)assert.ok(t.players.some(p=>p.won&&p.badges.some(b=>b.name==='奇兵')));
  }
  const royal=best(cards('As Ks Qs Js Ts 2c 4h 5d'));
  assert.deepEqual(royal.cards,cards('As Ks Qs Js Ts'));
  assert.deepEqual(best(cards('As 4h 5c 2d 3s 8h 9s')).cards,cards('5c 4h 3s 2d As'));
});
test('poker: a strong losing hand earns a public hand badge only at showdown, folded cards never do',()=>{
  const t=build(3);
  deal(t);
  t.board=cards('Qs Js Ts 4h 9c');
  t.players[0].cards=cards('As Ks');
  t.players[1].cards=cards('Kc Ac');
  t.players[2].cards=cards('Kd Ad');
  act(t,0,'call');act(t,1,'call');act(t,2,'fold');
  assert.equal(t.players[1].won,0);
  assert.deepEqual(t.players[1].badges.map(b=>b.name),['顺风']);
  assert.deepEqual(t.players[2].badges,[]);
  assert.equal(view(t,0).players[2].best,undefined);
});
test('poker: public hand and event titles stack, persist once and never reveal a mucked hand',()=>{
  const t=build();
  deal(t);
  t.players[0].cards=cards('As Ks');t.players[1].cards=cards('2d 3d');
  t.board=cards('Qs Js Ts 4h 9c');
  assert.equal(view(t,0).players[0].hand,'皇家同花顺');
  assert.equal(view(t,1).players[0].best,undefined);
  assert.deepEqual(view(t,1).players[0].badges,[]);
  act(t,0,'call');act(t,1,'call');
  const winner=view(t,1).players[0];
  assert.deepEqual(winner.best,cards('As Ks Qs Js Ts'));
  assert.equal(winner.title,titleOf(winner.stack));
  assert.deepEqual(winner.badges.map(b=>b.name),['头彩','皇者']);
  assert.ok(t.log.some(e=>e.type==='honor'&&e.text.includes('皇者')));
  deal(t);act(t,1,'fold');
  const hidden=view(t,1).players[0];
  assert.deepEqual(hidden.cards,[null,null]);
  assert.equal(hidden.best,undefined);
  assert.equal(hidden.hand,'');
  assert.deepEqual(hidden.badges.map(b=>b.name),['连胜','空城','头彩','皇者']);
  deal(t);act(t,0,'raise',300);act(t,1,'fold');
  assert.deepEqual(t.players[0].badges.map(b=>b.name),['三连','连胜','空城','头彩','皇者']);
});
function bustOthers(t){
  deal(t);
  t.board=cards('Qs Js Ts 4h 9c');
  t.players.forEach((p,i)=>Object.assign(p,{stack:0,in:10000,total:10000,last:'全下',
    cards:cards(['As Ks','2d 3d','7c 7d'][i])}));
  settle(t);
}
test('poker: first bankruptcy pauses the final win, permits one fixed pledge, or spectating',()=>{
  assert.equal(titleOf(10000),'小康');
  assert.equal(titleOf(5000),'温饱');
  for(const o of pledges){
    const t=build();
    bustOthers(t);
    assert.equal(t.stage,'rebuy');
    assert.ok(!t.players[0].badges.some(b=>b.name==='冠军'));
    assert.equal(view(t,1).canPawn,true);
    assert.equal(view(t,0).canPawn,false);
    assert.throws(()=>deal(t));
    assert.throws(()=>pawn(t,0,o.id));
    assert.throws(()=>pawn(t,1,'fake'));
    assert.equal(t.players[1].stack,0);
    pawn(t,1,o.id);
    assert.equal(t.stage,'result');
    assert.equal(t.players[1].stack,0);
    assert.equal(t.players[1].returning,o.amount);
    assert.equal(t.players[1].title,'破产');
    assert.ok(view(t,0).players[1].badges.some(b=>b.name===o.mark));
    assert.equal(t.paid,20000);
    assert.throws(()=>pawn(t,1,o.id));
    deal(t);
    assert.equal(t.players[1].cards.length,2);
    assert.equal(t.players[1].stack+t.players[1].in,o.amount);
    t.board=cards('Qs Js Ts 4h 9c');
    t.players.forEach((p,i)=>Object.assign(p,{stack:i?0:20000-o.amount,total:o.amount,cards:cards(i?'2d 3d':'As Ks')}));
    settle(t);
    assert.equal(t.stage,'rebuy');
    assert.equal(t.players[1].offer,true);
    assert.throws(()=>pawn(t,1,o.id));
    assert.equal(t.players[0].stack,20000+o.amount);
  }
  const t=build();bustOthers(t);
  pawn(t,1,'pass');
  assert.equal(t.stage,'finished');
  assert.ok(t.players[0].badges.some(b=>b.name==='冠军'));
  const bots=build();bots.players[1].bot=true;bustOthers(bots);
  assert.equal(bots.stage,'finished');
});
test('poker: loan principal is reclaimed exactly once with a full starting stack left over',()=>{
  const t=build();bustOthers(t);pawn(t,1,'house');
  deal(t);
  t.board=cards('Qs Js Ts 4h 9c');
  t.players.forEach((p,i)=>Object.assign(p,{stack:i?0:10000,total:10000,cards:cards(i?'As Ks':'2d 3d')}));
  settle(t);
  const p=t.players[1];
  assert.equal(view(t,1).debt,0);
  assert.equal(p.stack,10000);
  assert.equal(p.loans[0].paid,true);
  assert.ok(p.badges.some(b=>b.name==='上岸'));
  assert.ok(p.badges.some(b=>b.kind==='debt'));
  bustOthers(t);
  assert.equal(t.stage,'rebuy');
  assert.throws(()=>pawn(t,1,'house'));
  pawn(t,1,'car');
});
test('poker: one item per bust, all four permanent badges, then family help',()=>{
  const t=build();
  for(const [i,o] of pledges.entries()){
    bustOthers(t);
    assert.deepEqual(view(t,1).used,pledges.slice(0,i).map(l=>l.id));
    pawn(t,1,o.id);
    assert.throws(()=>pawn(t,1,pledges[(i+1)%4].id));
    assert.ok(t.players[1].badges.some(b=>b.name===o.mark));
    assert.equal(t.players[1].badges.some(b=>b.name==='家破人亡'),i===3);
  }
  assert.equal(view(t,1).debt,25500);
  bustOthers(t);
  assert.equal(t.stage,'rebuy');
  assert.equal(view(t,1).canFamily,true);
  pawn(t,1,'family');
  assert.equal(view(t,1).debt,25500);
  assert.equal(t.players[1].returning,5000);
  assert.ok(t.players[1].badges.some(b=>b.name==='债台高筑'));
  assert.throws(()=>pawn(t,1,'family'));
});
test('poker: regret requires a complete board and a strictly stronger folded hand; cards stay private',()=>{
  for(const [board,regret] of [['Qs Js Ts 5h 3s',true],['Qs Js Ts',false],['Qs Js Ts 9s 8s',false]]){
    const t=build();deal(t);t.board=cards(board);
    Object.assign(t.players[0],{cards:cards('2c 4h'),total:100});
    Object.assign(t.players[1],{cards:cards(regret?'As Ks':'2s 5d'),fold:true,total:100});
    settle(t);
    const p=view(t,0).players[1];
    assert.equal(p.badges.some(b=>b.name==='悔断肠'),regret);
    assert.deepEqual(p.cards,[null,null]);
    assert.equal(p.hand,'');
    assert.equal(p.won,0);
  }
});
function roomSetup(){
  const room=new PokerRoom({storage:{get:()=>null,put:()=>{}},blockConcurrencyWhile:f=>f(),waitUntil(){}});
  const client=()=>({readyState:1,msg:[],send(json){this.msg.push(JSON.parse(json));},close(){},get last(){return this.msg.at(-1);}});
  const send=(ws,type,b={})=>room.receive(ws,{version:ws.last?.version,type,...b});
  return {room,client,send};
}
test('poker room: online pledges have no deadline and survive concurrent choices and reconnect',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client(),c=client(),resume=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});send(c,'join',{name:'C'});
  room.r.match='loans';bustOthers(room.r.game);room.publish();
  const {version,hand}=b.last,due=room.r.due;
  assert.equal(c.last.pending,2);
  assert.equal(due,0);assert.equal(c.last.time,0);
  room.tick();
  assert.equal(b.last.canPawn,true);
  assert.throws(()=>send(b,'pawn',{version:version-1,hand,id:'car'}));
  assert.throws(()=>send(b,'pawn',{hand:hand-1,id:'car'}));
  send(b,'pawn',{hand,id:'car',amount:999999});
  assert.equal(b.last.players[1].returning,5000);
  assert.throws(()=>send(b,'pawn',{hand,id:'house'}));
  send(resume,'resume',{token:c.msg[0].token});
  assert.equal(resume.last.canPawn,true);
  assert.equal(room.r.due,due);
  send(resume,'pawn',{hand,version,id:'house'});
  assert.equal(a.last.stage,'result');
  assert.equal(a.last.players[2].returning,10000);
  room.tick();
  assert.equal(a.last.hand,1);
  assert.equal(a.last.time,0);
  for(const ws of [a,b,resume])send(ws,'ready',{hand,match:'loans',choice:0,value:true});
  assert.equal(a.last.hand,2);
  assert.equal(a.last.players[1].cards.length,2);
  const expired=build();bustOthers(expired);
  expireOffers(expired);
  assert.equal(expired.stage,'finished');
  assert.throws(()=>pawn(expired,1,'kidney'));
});
test('poker room: reactions leave turns intact, gifts are fixed and never change the pot or deadline',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});send(a,'start',{bots:0});
  const {hand,version}=a.last;
  const react=(ws,target,kind)=>send(ws,'interact',{hand,target,kind,amount:999999});
  assert.throws(()=>react(a,0,'poop'));
  assert.throws(()=>react(a,1,'gift'));
  assert.throws(()=>react(a,1,'hurry'));
  react(b,0,'hurry');
  assert.deepEqual(a.last.reaction,{from:1,target:0,kind:'hurry'});
  assert.equal(room.r.version,version);
  assert.throws(()=>react(b,0,'like'));
  send(a,'action',{move:'fold',version});
  const {pot,players}=a.last,due=room.r.due;
  react(a,1,'gift');
  assert.equal(room.r.due,due);
  const s=b.msg.at(-2);
  assert.equal(s.pot,pot);
  assert.equal(s.players[0].stack,players[0].stack-100);
  assert.equal(s.players[1].stack,players[1].stack+100);
  assert.throws(()=>react(a,1,'gift'));
  room.r.game.players[0].stack=0;
  assert.throws(()=>react(b,0,'gift'));
});
test('poker room: fills nine distinct bot seats or ten human seats and rejects an eleventh',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client();
  send(a,'create',{name:'A'});
  assert.throws(()=>send(a,'start',{bots:10}));
  for(let i=1;i<=9;i++)send(client(),'join',{name:'B'+i});
  assert.throws(()=>send(client(),'join',{name:'C'}));
  assert.throws(()=>send(a,'start',{bots:1}));
  send(a,'start',{bots:0});
  assert.equal(a.last.players.length,10);
  const other=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(other.room.timer));
  const host=other.client();
  other.send(host,'create',{name:'D'});
  other.send(host,'start',{bots:9});
  assert.equal(new Set(host.last.players.map(p=>p.name)).size,10);
  assert.ok(host.last.players.every(p=>!p.name.includes('undefined')));
});
test('poker room: host and guest receive only their own cards, stale action rejected, reconnect retains seat',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client(),c=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});
  send(a,'start',{bots:0});
  assert.deepEqual(a.last.players[1].cards,[null,null]);
  assert.equal('token' in a.last.players[1],false);
  assert.equal('deck' in a.last,false);
  assert.throws(()=>send(b,'action',{move:'fold'}));
  assert.throws(()=>send(a,'action',{move:'call',version:0}));
  assert.throws(()=>send(c,'join',{name:'C'}));
  const hand=b.last.players[1].cards;
  send(c,'resume',{token:b.msg[0].token});
  assert.deepEqual(c.last.players[1].cards,hand);
  assert.ok(!room.peers.has(b));
  send(a,'action',{move:'call'});send(c,'action',{move:'call'});
  assert.deepEqual(a.last.board,c.last.board);
  assert.equal(c.last.board.length,3);
});
test('poker room: host stays with the same player when seats change, bots take over departures next hand',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client(),c=client(),d=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});send(c,'join',{name:'C'});
  room.peers.delete(a);room.publish();
  send(d,'resume',{token:a.msg[0].token});
  assert.equal(b.last.owner,1);
  send(d,'leave');
  assert.equal(b.last.owner,0);
  send(b,'start',{bots:1});
  send(b,'leave');room.tick();
  assert.equal(c.last.owner,1);
  send(c,'action',{move:'fold'});
  assert.equal(c.last.stage,'result');
  assert.throws(()=>send(c,'next'));
  room.tick();
  assert.equal(c.last.stage,'result');
  send(c,'ready',{match:c.last.match,hand:1,choice:0,value:true});
  assert.equal(c.last.players[0].bot,true);
  assert.equal(c.last.hand,2);
  room.r.game.stage='finished';room.publish();
  send(c,'again');
  assert.equal(c.last.owner,0);
  assert.equal(c.last.players[0].name,'C');
  assert.equal(c.last.players.length,1);
});
test('poker room: practice can restart after elimination, not mid-hand',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client();
  send(a,'create',{practice:true,name:'A'});
  assert.throws(()=>send(a,'again'));
  room.r.game.stage='result';room.r.game.players[0].stack=0;room.publish();
  send(a,'again');
  assert.equal(a.last.hand,1);
  assert.equal(a.last.players.length,4);
  assert.equal(a.last.players[0].stack,10000);
});

test('poker room: new props are whitelisted, throttled and never modify the game or social counters',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});send(a,'start',{bots:0});
  const {hand,version}=a.last,due=room.r.due;
  const snapshot=()=>JSON.stringify(room.r.game.players.map(p=>[p.life,p.badges,p.stack,p.total]));
  const before=snapshot();
  const react=kind=>send(a,'interact',{kind,hand,target:1});
  for(const kind of ['unknown','constructor','__proto__',['tomato']])assert.throws(()=>react(kind));
  for(const kind of ['tomato','shoe','flower','coffee','flag','nose']){
    room.r.game.players[0].reactedAt=0;react(kind);
    assert.deepEqual(b.last.reaction,{from:0,target:1,kind});
    assert.throws(()=>react(kind));
  }
  assert.equal(room.r.version,version);assert.equal(room.r.due,due);assert.equal(snapshot(),before);
});

test('poker: repayment uses server principal, cannot reuse collateral or drain a seat',()=>{
  const t=build(),p=t.players[1];
  bustOthers(t);pawn(t,1,'rag');
  assert.throws(()=>repay(t,1,'all'));
  bustOthers(t);pawn(t,1,'car');deal(t);
  act(t,t.turn,'fold');
  const before=p.stack,paid=t.paid;
  assert.throws(()=>repay(t,1,'all'));
  assert.throws(()=>repay(t,1,'unknown'));
  repay(t,1,'rag');
  assert.equal(p.stack,before-3000);
  assert.equal(view(t,1).debt,5000);
  assert.equal(view(t,1).loans[0].paid,true);
  assert.equal(p.badges.some(b=>b.name==='上岸'),false);
  assert.throws(()=>repay(t,1,'rag'));
  p.stack=5000;
  assert.throws(()=>repay(t,1,'all'));
  p.stack++;
  repay(t,1,'all');
  assert.equal(p.stack,1);assert.equal(view(t,1).debt,0);
  assert.equal(t.paid,paid);assert.equal(p.title,titleOf(1));
  assert.deepEqual(view(t,1).used,['rag','car']);
  assert.ok(p.badges.some(b=>b.name==='上岸'));
  assert.throws(()=>repay(t,1,'all'));
});
test('poker: a repayment reservation is private, cancellable and only applied after settlement',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});
  const g=room.r.game;room.r.match='test';
  bustOthers(g);pawn(g,1,'car');deal(g);room.publish();
  const {version,hand}=b.last,request={version,hand,match:'test',id:'all',amount:1};
  const before=g.players[1].stack,due=room.r.due;
  assert.throws(()=>send(b,'repay',{...request,match:'old'}));
  assert.throws(()=>send(b,'repay',{...request,version:version-1}));
  send(b,'repay',request);
  assert.equal(view(g,0).repayment,null);
  assert.equal(view(g,1).repayment,'all');
  assert.equal(g.players[1].stack,before);
  assert.equal(room.r.version,version);assert.equal(room.r.due,due);
  send(b,'repay',{...request,id:'cancel'});
  assert.equal(view(g,1).repayment,null);
  send(b,'repay',request);
  act(g,1,'call');act(g,0,'fold');
  assert.equal(g.players[1].stack,100);
  assert.equal(view(g,1).debt,0);
  assert.equal(view(g,1).repayment,null);
});
test('poker: insufficient settlement cancels repayment, disconnected offers alone can lapse',async t=>{
  const {room,client,send}=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(room.timer));
  const a=client(),b=client(),c=client();
  send(a,'create',{name:'A'});send(b,'join',{name:'B'});send(c,'join',{name:'C'});
  const g=room.r.game;
  bustOthers(g);room.peers.delete(c);room.publish();
  assert.ok(g.players[2].absentUntil>0);
  g.players[2].absentUntil=Date.now()-1;room.tick();
  assert.equal(g.players[2].offer,false);
  assert.equal(b.last.canPawn,true);assert.equal(b.last.pending,1);
  pawn(g,1,'rag');deal(g);repay(g,1,'all');
  act(g,1,'fold');
  assert.equal(view(g,1).skipped,true);assert.equal(view(g,1).repayment,null);
  assert.equal(view(g,1).debt,3000);
});

async function friends(t,count=3,bots=0){
  const f=roomSetup();await Promise.resolve();
  t.after(()=>clearTimeout(f.room.timer));
  const peers=Array.from({length:count},f.client);
  peers.forEach((ws,i)=>f.send(ws,i?'join':'create',{name:'玩家'+i}));
  f.send(peers[0],'start',{bots});
  const vote=(ws,type='ready',value=true,s=ws.last)=>f.send(ws,type,{
    match:s.match,hand:s.hand,choice:s.choice,version:s.version,value
  });
  return {...f,peers,vote};
}
test('friends: each hand requires fresh votes, simultaneous votes and cancellation are seat scoped',async t=>{
  const {room,peers:[a,b,c],send,vote}=await friends(t);
  assert.throws(()=>vote(a));
  send(a,'action',{move:'fold'});send(b,'action',{move:'fold'});
  const {hand,version}=a.last;
  assert.deepEqual(a.last.lineup,{count:3,required:3,ready:0,spectate:false});
  assert.equal(room.r.due,0);
  const first=a.last;
  vote(a);vote(a,'ready',false);
  assert.throws(()=>vote(a,'ready',true,first));
  assert.equal(a.last.lineup.ready,0);
  assert.throws(()=>vote(c,'watchNext'));
  const concurrent=[a,b,c].map(ws=>ws.last);
  vote(a);vote(c,'ready',true,concurrent[2]);
  room.tick();
  assert.equal(a.last.hand,hand);
  assert.equal(a.last.lineup.ready,2);
  assert.ok(a.last.version>version);
  vote(b,'ready',true,concurrent[1]);
  assert.equal(a.last.hand,hand+1);
  assert.equal(a.last.players.some(p=>p.ready),false);
  assert.throws(()=>vote(a,'ready',true,first));
});
test('friends: heads-up roles persist past the flop, one seat cannot start, return requires confirmation',async t=>{
  const {room,peers:[a,b],send,vote}=await friends(t,2);
  const positions=()=>[a.last.dealer,a.last.smallBlind,a.last.bigBlind];
  assert.deepEqual(positions(),[0,0,1]);
  send(a,'action',{move:'call'});send(b,'action',{move:'call'});
  assert.equal(a.last.board.length,3);
  assert.deepEqual(positions(),[0,0,1]);
  send(b,'action',{move:'fold'});
  vote(b,'away');vote(a);
  assert.equal(a.last.lineup.count,1);assert.equal(a.last.stage,'result');
  assert.throws(()=>vote(b));
  room.tick();assert.equal(a.last.hand,1);
  vote(b,'away',false);
  assert.equal(a.last.lineup.ready,1);
  vote(b);
  assert.equal(a.last.hand,2);
  assert.deepEqual(positions(),[1,1,0]);
});
test('friends: a break never buys a call, preserves the seat and skips cards, blinds and stats',async t=>{
  const {room,peers:[a,b,c],send,vote}=await friends(t);
  const g=room.r.game;
  const {version}=a.last,due=room.r.due;
  vote(b,'away');
  assert.equal(room.r.due,due);assert.equal(a.last.version,version);
  send(a,'action',{move:'call',version});
  assert.equal(g.turn,1);assert.equal(b.last.actions,null);
  room.tick();assert.equal(g.players[1].last,'弃牌');
  assert.equal(g.players[1].stack,9950);
  assert.equal(g.players[1].life.timeouts,0);
  send(c,'action',{move:'fold'});
  const {stack,life:{played}}=g.players[1];
  vote(a);vote(c);
  assert.equal(a.last.hand,2);assert.equal(g.dealer,2);
  assert.equal(g.smallBlind,2);assert.equal(g.bigBlind,0);
  assert.deepEqual(b.last.players[1].cards,[]);
  assert.equal(g.players[1].stack,stack);assert.equal(g.players[1].total,0);
  vote(b,'away',false);
  assert.deepEqual(b.last.players[1].cards,[]);
  send(c,'action',{move:'fold'});
  assert.equal(g.players[1].life.played,played);
  assert.equal(g.players[1].stack,stack);
  vote(a);vote(c);assert.equal(a.last.stage,'result');
  vote(b);assert.equal(b.last.players[1].cards.length,2);
});
test('friends: reconnect restores break, skips offline seats, and never deals just to bots without a click',async t=>{
  const {room,peers:[a,b,c],client,send,vote}=await friends(t,3,2);
  const g=room.r.game;
  while(g.stage==='betting')act(g,g.turn,'fold');
  room.publish();
  vote(a,'away');
  const resumed=client();send(resumed,'resume',{token:a.msg[0].token});
  assert.ok(resumed.last.players[0].away);
  room.peers.delete(c);room.publish();
  vote(b,'away');room.tick();
  assert.equal(g.hand,1);
  assert.equal(b.last.lineup.required,0);
  assert.throws(()=>vote(b,'watchNext'));
  vote(b,'away',false);vote(b);
  assert.equal(g.hand,2);
  assert.equal(g.players[0].cards.length,0);
  assert.equal(g.players[2].cards.length,0);
  assert.equal(g.players[3].cards.length,2);
  assert.equal(g.players[4].cards.length,2);
});
test('friends: last human eliminated can opt in to watching the remaining bots',async t=>{
  const {room,peers:[a],vote}=await friends(t,1,2);
  const g=room.r.game;
  while(g.stage==='betting')act(g,g.turn,'fold');
  g.players[0].stack=0;room.publish();
  assert.equal(a.last.lineup.spectate,true);
  assert.throws(()=>vote(a));
  vote(a,'watchNext');
  assert.equal(g.hand,2);assert.deepEqual(g.players[0].cards,[]);
});
