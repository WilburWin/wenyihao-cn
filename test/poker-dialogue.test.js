import test from 'node:test';
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {script,faces,titleLines,titleDuration} from '../public/games/poker/dialogue.js';
import {dealerCommentary} from '../public/games/poker/dealer.js';
import {pledges} from '../public/games/poker/rules.js';

test('poker dialogue: each table and loan cue has a Chinese caption and local English performance',async()=>{
  assert.equal(faces.length,5);
  for(const [n,count] of [6,3,3,3,3].entries()){
    for(let i=0;i<count;i++)assert.equal(script['t'+n+i].n,n);
  }
  for(const key of ['welcome','again','last',...pledges.flatMap(o=>[o.id,'deal-'+o.id])]){
    assert.equal(script[key].n,0);
  }
  for(const line of Object.values(script)){
    assert.match(line.zh,/\p{Script=Han}/u);
    assert.match(line.en,/^[\x20-\x7e]+$/);
    assert.match(line.delivery,/\p{Script=Han}/u);
    assert.ok(line.ms>500);
    const file=new URL('../public/games/poker/sound/en/'+line.key+'.mp3',import.meta.url);
    assert.ok((await stat(file)).size>5000);
  }
  assert.equal(new Set(Object.values(script).map(x=>x.delivery)).size,Object.keys(script).length);
});

const table=(hand,changes={})=>({
  match:'room',hand,stage:'betting',board:[],turn:0,bet:100,big:100,pot:150,
  players:[{stack:1000,last:'',badges:[],cards:[null,null]}],awards:[],...changes
});

test('dealer: live openings, special hands and reconnects',()=>{
  const heard=[];
  const update=dealerCommentary(line=>heard.push(line.key));
  update(null,table(1));
  assert.deepEqual(heard,[]);
  update(table(0,{match:undefined}),table(1));
  assert.match(heard.shift(),/^dealer-(welcome|start)$/);
  for(const hand of [4,8,12]){
    update(table(hand-1),table(hand));
    update(table(hand),table(hand));
  }
  assert.deepEqual(heard,['dealer-flash','dealer-double','dealer-triple']);
  assert.equal(Object.values(script).filter(l=>l.n===1).length,23);
});

test('dealer: rotate accepted lines, at most two per hand, no repeated raise or runout commentary',()=>{
  const heard=[];
  let muted=true;
  const update=dealerCommentary(line=>!muted&&heard.push(line.key));
  const raised=hand=>table(hand,{bet:300,players:[{stack:700,last:'加注'}]});
  const allin=hand=>table(hand,{stage:'runout',players:[{stack:0,last:'全下'}]});
  update(table(1),raised(1));
  muted=false;
  update(table(2),raised(2));
  update(raised(2),table(2,{...raised(2),bet:450}));
  update(raised(2),allin(2));
  update(allin(2),table(2,{awards:[{winners:[0]}]}));
  update(table(3),raised(3));
  update(raised(3),allin(3));
  update(table(6,{stage:'runout'}),table(6,{stage:'runout',board:[1,2,3]}));
  assert.deepEqual(heard,['dealer-raise','dealer-allin','dealer-raise2','dealer-allin2']);
});

test('dealer: public board changes and settlements, no chatter over the loan scene',()=>{
  const heard=[];
  const update=dealerCommentary(line=>heard.push(line.key));
  for(const hand of [3,4,5]){
    const board=[1,2,3,4,5].slice(0,hand);
    update(table(hand,{board:hand===3?[]:board.slice(0,-1)}),table(hand,{board}));
  }
  const result={stage:'result',show:true,awards:[{winners:[0]}]};
  update(table(6),table(6,{...result,awards:[{winners:[0,1]}]}));
  update(table(7),table(7,{...result,show:false}));
  update(table(8),table(8,{...result,pot:4000}));
  update(table(9),table(9,{...result,players:[{badges:[{name:'三连',hand:9}]}]}));
  update(table(10),table(10,{...result,stage:'rebuy'}));
  assert.deepEqual(heard,['dealer-flop','dealer-turn','dealer-river','dealer-split','dealer-fold','dealer-pot','dealer-streak']);
});

test('poker dialogue: badge staging leaves time for the punchline and the pause before it',()=>{
  for(const [name,{at,line}] of Object.entries(titleLines)){
    assert.ok(titleDuration(name,3400)>=at+line.ms+350);
    assert.equal(titleDuration(name,20000),20000);
  }
  assert.equal(titleDuration('悔断肠',3400),3400);
});

test('poker dialogue: superseded loads, closing and backgrounding never restart speech',async t=>{
  const events={},pending={},started=[];
  let focused=true;
  const on=(name,fn)=>{events[name]=fn;};
  const element={setAttribute(){},after(){},querySelector(){return element;}};
  const param={setTargetAtTime(){},cancelScheduledValues(){}};
  const link={gain:param,frequency:param,threshold:{},ratio:{},connect(n){return n;}};
  class Context{
    state='running';
    currentTime=0;
    createGain(){return link;}
    createBiquadFilter(){return link;}
    createDynamicsCompressor(){return link;}
    decodeAudioData(data){return Promise.resolve({data,duration:2});}
    createBufferSource(){
      return {...link,start(){started.push(this);},stop(){this.stopped=true;},disconnect(){}};
    }
    suspend(){this.state='suspended';return Promise.resolve();}
    resume(){this.state='running';return Promise.resolve();}
  }
  const mocks={
    document:{hasFocus:()=>focused,body:{classList:{toggle(){}}},querySelector:()=>element,
      createElement:()=>element,addEventListener:on},
    window:{AudioContext:Context,addEventListener:on},
    AudioContext:Context,localStorage:{getItem:()=>null},setInterval(){},
    fetch:url=>new Promise(resolve=>{
      const name=url.pathname.split('/').pop();
      pending[name]=()=>resolve({ok:true,arrayBuffer:()=>name});
    })
  };
  for(const [key,value] of Object.entries(mocks)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else delete globalThis[key];});
    Object.defineProperty(globalThis,key,{value,configurable:true});
  }
  const {mixer,speakClip,stopSpeech}=await import('../public/games/poker/foley.js');
  mixer();
  events.keydown();
  const root={id:'panel',isConnected:true,open:true};
  const a=speakClip(root,'car'),b=speakClip(root,'house');
  pending['house.mp3']();await b;
  pending['car.mp3']();await a;
  assert.deepEqual(started.map(x=>x.buffer.data),['house.mp3']);
  await speakClip({id:'hostess',isConnected:true},'t00');
  assert.equal(started[0].stopped,undefined);
  stopSpeech(root);
  assert.ok(started[0].stopped);
  const c=speakClip(root,'rag');
  events.blur();
  pending['rag.mp3']();await c;
  assert.equal(started.length,1);
  events.focus();
  await speakClip(root,'rag');
  assert.equal(started.length,2);
  focused=false;
  events.blur();
  assert.ok(started[1].stopped);
  await speakClip(root,'house');
  assert.equal(started.length,2);
});
