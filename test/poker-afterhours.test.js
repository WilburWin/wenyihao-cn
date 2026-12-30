import test from 'node:test';
import assert from 'node:assert/strict';
import {table,addPlayer,deal,act,settle,view,street,chooseRuns,expose,hunt,pawn,gift} from '../worker/poker-engine.js';
import {archive,relationships} from '../worker/poker-life.js';
import {PokerRoom} from '../worker/poker-room.js';
import {pledges,FAMILY} from '../public/games/poker/rules.js';

const has=(p,name)=>p.badges.some(b=>b.name===name);
function start(n=2,hand=1){
  const t=table();t.hand=hand-1;
  for(let i=0;i<n;i++)addPlayer(t,'P'+i);
  deal(t);return t;
}
function folded(hand=1){
  const t=start(2,hand);
  t.players[0].cards=hand===12?[0,16,34]:[0,16];
  act(t,0,'raise',300);act(t,1,'fold');
  return t;
}
test('exposure: the chosen card only is visible on the table and in the replay, including triple hands',()=>{
  for(const hand of [1,12]){
    const t=folded(hand),i=t.players[0].cards.length-1;
    assert.equal(view(t,0).canExpose,true);assert.equal(view(t,1).canExpose,false);
    assert.throws(()=>expose(t,1,'all',0));
    for(const mode of [-1,i+1,'0','other',{},null])assert.throws(()=>expose(t,0,mode,0));
    assert.throws(()=>expose(t,0,'all',99));
    expose(t,0,i,2);
    const masked=t.players[0].cards.map((c,k)=>k===i?c:null);
    assert.deepEqual(view(t,1).players[0].cards,masked);
    assert.equal(view(t,1).players[0].hand,'');
    assert.equal(view(t,1).players[0].best,undefined);
    const film=archive(t,1).films[0];
    assert.deepEqual(film.cards[0],masked);
    assert.equal('bluff' in film,false);
    assert.equal(film.titles.includes('最成功诈唬'),false);
    assert.equal(has(t.players[0],'空城计'),false);
    assert.throws(()=>expose(t,0,'all',1));
    deal(t);assert.equal(t.exposure,undefined);
    assert.ok(view(t,1).players[0].cards.every(c=>c===null));
  }
});
test('exposure: a public bluff is voluntary; no extra chips or access to folded hands',()=>{
  for(const mode of ['all','slam']){
    const t=folded(),before=t.players.map(p=>p.stack);
    expose(t,0,mode,3);
    assert.ok(has(t.players[0],'空城计'));
    assert.deepEqual(view(t,1).players[0].cards,t.players[0].cards);
    assert.deepEqual(archive(t,1).films[0].cards[0],t.players[0].cards);
    assert.deepEqual(view(t,0).players[1].cards,[null,null]);
    assert.deepEqual(t.players.map(p=>p.stack),before);
  }
});
test('rabbit: keep original burn order and never change the competitive board, accounts or ranks',()=>{
  for(const length of [0,3,4,5]){
    const t=start();
    assert.throws(()=>hunt(t,1));
    while(t.board.length<length)street(t);
    act(t,t.turn,'fold');
    if(length===5){assert.throws(()=>hunt(t,0));continue;}
    const before=structuredClone(t);
    const simulation=structuredClone(t);
    while(simulation.board.length<5)street(simulation);
    hunt(t,0);
    assert.deepEqual(t.rabbit,simulation.board);
    for(const k of ['deck','players','board','awards','paid','stage'])assert.deepEqual(t[k],before[k]);
    assert.deepEqual(archive(t,1).films[0].rabbit,t.rabbit);
    assert.throws(()=>hunt(t,1));
    deal(t);assert.equal(t.rabbit,undefined);
  }
});
test('double runout: disjoint draws with shared flop or turn, even ten players with three hole cards',()=>{
  for(const length of [0,3,4]){
    const t=start(10,12);
    while(t.board.length<length)act(t,t.turn,'call');
    assert.throws(()=>chooseRuns(t,true));
    act(t,t.turn,'raise',t.players[t.turn].stack+t.players[t.turn].in);
    while(t.stage==='betting')act(t,t.turn,'call');
    chooseRuns(t,true);
    assert.throws(()=>chooseRuns(t,true));
    while(t.stage==='runout')street(t);
    assert.deepEqual(t.second.slice(0,length),t.board.slice(0,length));
    const cards=t.players.flatMap(p=>p.cards).concat(t.board,t.second.slice(length),t.deck);
    assert.equal(cards.length,52-[6,5,4][[0,3,4].indexOf(length)]);
    assert.equal(new Set(cards).size,cards.length);
    assert.equal(t.players.reduce((s,p)=>s+p.stack,0),100000);
    assert.ok(t.players.every(p=>p.life.played===1));
    assert.equal(t.players.reduce((s,p)=>s+p.life.net,0),0);
    assert.deepEqual(archive(t,2).films[0].second,t.second);
    assert.throws(()=>hunt(t,1));assert.throws(()=>expose(t,0,'all',0));
  }
});
test('double runout: odd main pot, side pot, refund and attribution use the actual payouts',()=>{
  const t=start(3);
  t.board=[12,25,2,6,40]; // Seat 0: quad aces
  t.second=[11,24,5,7,42]; // Seat 1: quad kings
  t.players.forEach((p,i)=>{
    const total=[101,200,350][i];
    Object.assign(p,{cards:[[38,51],[37,50],[36,49]][i],total,stack:p.opening-total});
  });
  settle(t);
  assert.deepEqual(t.awards.map(a=>[a.run,a.pool,a.amount,a.winners]),[
    [0,0,152,[0]],[0,1,99,[1]],[1,0,151,[1]],[1,1,99,[1]]
  ]);
  assert.equal(t.paid,501);
  assert.deepEqual(t.players.map(p=>p.life.net),[51,149,-200]);
  for(const p of t.players)assert.equal(Object.values(p.life.duels).reduce((n,d)=>n+d.net,0),p.life.net);
  assert.equal(view(t,0).players[1].other.hand,'四条');
});
test('family: no bypass of collateral, no extra debt or duplicate claims, only next deal refills',()=>{
  const t=start(),p=t.players[0],other=t.players[1];
  for(let k=0;k<14;k++){
    t.board=[12,25,2,6,40];
    const cost=p.opening;
    Object.assign(p,{cards:[11,24],stack:0,total:cost});
    Object.assign(other,{cards:[38,51],stack:other.opening-cost,total:cost});
    settle(t);
    const before=p.life.net;
    if(k<4){
      assert.equal(view(t,0).canFamily,false);
      assert.throws(()=>pawn(t,0,'family'));
      pawn(t,0,pledges[k].id);
    }else{
      assert.equal(view(t,0).canFamily,true);
      assert.equal(view(t,1).canFamily,false);
      assert.throws(()=>pawn(t,0,'kidney'));
      pawn(t,0,'family');
      assert.throws(()=>pawn(t,0,'family'));
      assert.equal(view(t,0).debt,25500);
      assert.equal(p.life.net,before);
      assert.equal(p.returning,FAMILY);
      assert.equal(p.stack,0);
      assert.equal(p.life.family,k-3);
      assert.equal(has(p,'债台高筑'),true);
      assert.equal(has(p,'不肖子孙'),k>=5);
    }
    deal(t);
    if(k>=4)assert.equal(p.stack+p.in,FAMILY);
  }
  assert.ok(has(p,'啃老族')&&has(p,'家底掏空'));
  assert.equal(p.badges.filter(b=>b.name==='债台高筑').length,1);
});
test('friends: gift, betrayal, nemesis, public rematch and revenge use actual head-to-head flows',()=>{
  const t=folded(),[a,b]=t.players;
  gift(t,0,1);
  for(let k=0;k<4;k++){
    deal(t);
    if(k===3)assert.equal(view(t,0).rivalry.tag,'一生之敌');
    t.board=[12,25,2,6,40];
    t.players.forEach((p,i)=>Object.assign(p,{total:2100,stack:p.opening-2100,cards:i===Number(k!==3)?[38,51]:[11,24]}));
    settle(t);
  }
  assert.ok(has(a,'农夫与蛇')&&has(b,'恩将仇报'));
  assert.ok(has(a,'伯乐')&&has(b,'贵人相助'));
  assert.ok(has(a,'大仇得报'));
  assert.ok(relationships(a)[1].tags.includes('复仇成功'));
});
test('room: all eligible humans must consent, stale/duplicate votes rejected, decline or timeout means once',async t=>{
  for(const scenario of ['agree','decline','timeout','leave']){
    const room=new PokerRoom({storage:{get:()=>null,put:()=>{}},blockConcurrencyWhile:f=>f(),waitUntil(){}});
    await Promise.resolve();t.after(()=>clearTimeout(room.timer));
    const clients=Array.from({length:3},()=>({readyState:1,send(m){this.s=JSON.parse(m);},close(){}}));
    const send=(i,type,data={})=>{
      const ws=clients[i],{hand,version,match}=ws.s||{};
      room.receive(ws,{type,hand,match,version,...data});
    };
    clients.forEach((_,i)=>send(i,i?'join':'create',{name:'P'+i}));
    send(0,'start',{bots:0});
    send(0,'action',{move:'raise',amount:10000});
    send(1,'action',{move:'fold'});
    send(2,'action',{move:'call'});
    const {version,vote}=clients[0].s;
    assert.deepEqual(vote,{can:true,total:2,yes:0});
    assert.equal(clients[1].s.vote.can,false);
    assert.throws(()=>send(1,'runs',{value:true}));
    assert.throws(()=>send(2,'runs',{hand:0,value:true}));
    assert.throws(()=>send(2,'runs',{match:'stale',value:true}));
    send(0,'runs',{value:true});
    assert.throws(()=>send(0,'runs',{value:true}));
    if(scenario==='leave')send(2,'leave');
    else if(scenario==='timeout')room.tick();
    else send(2,'runs',{value:scenario==='agree',version});
    assert.equal(clients[0].s.vote,undefined);
    assert.equal(room.r.game.runChoice,scenario==='agree'?2:1);
    while(room.r.game.stage==='runout')room.tick();
    assert.equal(clients[0].s.second?.length,scenario==='agree'?5:undefined);
    assert.deepEqual(clients[0].s.players[1].cards,[null,null]);
    assert.equal(clients[0].s.players[1].other,undefined);
    clearTimeout(room.timer);
  }
});
