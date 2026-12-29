const labels=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'];
const rank=c=>c%13+2, suit=c=>Math.floor(c/13);
export const handName=score=>score[0]===8&&score[1]===14?'皇家同花顺':labels[score[0]];
export function compare(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
  return 0;
}
// Rank vectors compare lexicographically, including all remaining kickers.
export function five(cards){
  const values=cards.map(rank).sort((a,b)=>b-a);
  const flush=cards.every(c=>suit(c)===suit(cards[0]));
  const counts=new Map();
  for(const v of values)counts.set(v,(counts.get(v)||0)+1);
  const keys=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||b-a);
  const [a,b]=keys;
  const high=keys.length===5?(a-keys[4]===4?a:a===14&&b===5?5:0):0;
  if(flush&&high)return [8,high];
  if(counts.get(a)===4)return [7,a,b];
  if(counts.get(a)===3&&counts.get(b)===2)return [6,a,b];
  if(flush)return [5,...values];
  if(high)return [4,high];
  if(counts.get(a)===3)return [3,...keys];
  if(counts.get(a)===2)return [counts.get(b)===2?2:1,...keys];
  return [0,...values];
}
export function best(cards){
  if(cards.length<5)return null;
  let top=null;
  function pick(from,chosen){
    if(chosen.length===5){
      const score=five(chosen);
      if(!top||compare(score,top.score)>0)top={score,cards:chosen};
      return;
    }
    for(let i=from;i<=cards.length-5+chosen.length;i++)pick(i+1,[...chosen,cards[i]]);
  }
  pick(0,[]);
  // Lay sets together and place the ace last in a five-high straight.
  const [category,high]=top.score;
  const wheel=(category===4||category===8)&&high===5;
  const value=c=>wheel&&rank(c)===14?1:rank(c);
  const counts=new Map();
  for(const c of top.cards)counts.set(rank(c),(counts.get(rank(c))||0)+1);
  top.cards.sort((a,b)=>counts.get(rank(b))-counts.get(rank(a))||value(b)-value(a));
  return top;
}
