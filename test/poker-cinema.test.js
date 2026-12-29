import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {contacts,dealOrder,payouts,patterns,suspense,wagerTime} from '../public/games/poker/timing.js';
import {frames} from '../public/games/poker/studio.js';
import {best,compare,handName} from '../public/games/poker/evaluate.js';
import {samples} from '../public/games/poker/sound/samples.js';
import {examples} from '../public/games/poker/guide.js';

test('poker cinema: clockwise passes start after the dealer and skip seats without cards',()=>{
  const players=[2,2,0,2,2].map(n=>({cards:Array(n).fill(null)}));
  assert.deepEqual(dealOrder(players,3),[[4,0],[0,0],[1,0],[3,0],[4,1],[0,1],[1,1],[3,1]]);
  assert.equal(dealOrder(Array(10).fill({cards:[null,null,null]}),9).length,30);
  assert.deepEqual([wagerTime(50,100,false,true),wagerTime(100,100),wagerTime(1500,100),wagerTime(300,100,true)],[351,451,700,1200]);
});
test('poker cinema: tied main and side pots distribute odd chips in server order once',()=>{
  assert.deepEqual(payouts([{amount:13,winners:[4,0,3]},{amount:7,winners:[3,0]}]),[
    {i:4,pool:0,value:5},{i:0,pool:0,value:4},{i:3,pool:0,value:4},
    {i:3,pool:1,value:4},{i:0,pool:1,value:3}
  ]);
});
test('poker cinema: suspense ignores unseen cards, titles and the future runout',()=>{
  const s={stage:'betting',board:[1,2,3,4],pot:600,players:Array.from({length:4},()=>({cards:[null,null]}))};
  assert.equal(suspense(s),false);
  s.players[0].cards=[50,51];s.players[0].hand='四条';
  assert.equal(suspense(s),false);
  assert.equal(suspense({...s,pot:17000}),true);
  assert.equal(suspense({...s,stage:'runout'}),true);
});
test('poker cinema: all ten preview hands are legal, conceal opponents and conserve chips',()=>{
  for(const [i,[name]] of examples.entries()){
    const list=frames(i),last=list.at(-1).s;
    for(const {s} of list){
      assert.equal(s.players.reduce((n,p)=>n+p.stack+p.committed,0),40000);
      for(const p of s.players.slice(1))if(!s.show||p.fold)assert.ok(p.cards.every(c=>c===null));
    }
    assert.equal(new Set([...last.board,...last.players.slice(0,2).flatMap(p=>p.cards)]).size,9);
    const [won,lost]=last.players.slice(0,2).map(p=>best([...p.cards,...last.board]));
    assert.equal(handName(won.score),name);
    assert.ok(compare(won.score,lost.score)>0);
    assert.equal(patterns[name].length,5);
  }
});
test('poker cinema: sample sprites have distinct non-overlapping local cues',async()=>{
  const ends={};
  for(const [file,t,len] of Object.values(samples).flat().sort((a,b)=>a[1]-b[1])){
    assert.ok(t>=(ends[file]||0)&&len>0);
    ends[file]=t+len;
  }
  assert.equal(Object.values(samples).flat().length,153);
  for(const file of Object.keys(ends)){
    const b=await readFile(new URL('../public/games/poker/sound/'+file+'.mp3',import.meta.url));
    assert.ok(b.length>10000);
  }
});

test('poker cinema: chip contacts occur only on crossing routes; frames stay finite and monotone',()=>{
  const a={a:{x:0,y:0},b:{x:110,y:0},mass:2};
  const b={a:a.b,b:a.a,mass:1};
  const {paths,impact}=contacts([a,b],28,650,22);
  assert.ok(impact>0&&impact<650);
  assert.equal(contacts([a,{a:{x:0,y:95},b:{x:110,y:95},mass:1}],28,650,22).impact,0);
  for(const path of paths)path.forEach(({offset,x,y,spin},i)=>{
    assert.ok(offset>(path[i-1]?.offset||0)&&offset<1);
    assert.ok([x,y,spin].every(Number.isFinite));
  });
});
