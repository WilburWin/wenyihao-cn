import {best,compare} from './evaluate.js';
// Only the current board and the exposed contenders reach this worker.
// Split tied trials fractionally, not as a win for every player.
self.onmessage=({data:{holes,board,step}})=>{
  const known=new Set([...holes.flat(),...board]);
  const deck=Array.from({length:52},(_,i)=>i).filter(c=>!known.has(c));
  const count=board.length===5?1:board.length===4?deck.length:400;
  const wins=holes.map(()=>0);
  let seed=42;
  for(let n=0;n<count;n++){
    const run=[...board];
    if(run.length===4)run.push(deck[n]);
    else for(let j=0;run.length<5;j++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const k=j+Math.floor((seed/4294967296)*(deck.length-j));
      [deck[k],deck[j]]=[deck[j],deck[k]];run.push(deck[j]);
    }
    const scores=holes.map(h=>best([...h,...run]).score);
    const top=scores.reduce((a,b)=>compare(a,b)>0?a:b);
    const tie=scores.filter(s=>!compare(s,top)).length;
    scores.forEach((s,i)=>{if(!compare(s,top))wins[i]+=1/tie;});
  }
  self.postMessage({step,rates:wins.map(x=>Math.round(x/count*1000)/10)});
};
