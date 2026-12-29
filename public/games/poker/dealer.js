import {specialFor} from './rules.js';
import {script} from './dialogue.js';

const variants={
  opening:['dealer-welcome','dealer-start'],
  reminder:['t11','dealer-start'],
  exit:['t10'],comeback:['t12'],
  raise:['dealer-raise','dealer-raise2'],
  allin:['dealer-allin','dealer-allin2'],
  flop:['dealer-flop','dealer-flop2'],
  turn:['dealer-turn','dealer-turn2'],
  river:['dealer-river','dealer-river2']
};

// Only react to public changes. No hand strength, hole cards or future board.
function scene(old,s){
  if(s.hand!==old.hand||s.match!==old.match){
    if(s.stage!=='betting')return;
    if(s.hand===1)return 'opening';
    const special=specialFor(s.hand);
    if(special)return special.id;
    if(s.hand%6===1)return 'reminder';
    return;
  }
  if(s.awards.length&&!old.awards.length){
    const earned=name=>s.players.some(p=>p.badges.some(b=>b.name===name&&b.hand===s.hand));
    if(earned('天选之子'))return 'comeback';
    if(earned('三连'))return 'streak';
    if(s.awards.some(a=>a.winners.length===2))return 'split';
    if(!s.show)return 'fold';
    if(s.players.some(p=>!p.stack&&!p.returning&&p.cards.length))return 'exit';
    return s.pot>=30*s.big?'pot':'winner';
  }
  if(old.stage!=='betting'||old.turn<0)return;
  const actor=s.players[old.turn];
  if(actor.last==='全下'&&!actor.stack&&old.players[old.turn].stack)return 'allin';
  if(s.stage!=='betting')return;
  if(s.bet>old.bet&&actor.last==='加注')return 'raise';
  // Spotlight one street per hand rather than calling every card.
  if(s.board.length>old.board.length&&s.board.length===3+(s.hand%3))
    return ['flop','turn','river'][s.hand%3];
}

export function dealerCommentary(announce){
  const rotation=new Map();
  let match,hand,count;
  return (old,s)=>{
    if(!old||!s.hand||s.stage==='rebuy'||s.stage==='finished')return;
    if(match!==s.match){
      match=s.match;hand=null;rotation.clear();
    }
    if(s.hand!==hand){hand=s.hand;count=0;}
    if(count>=2)return;
    const cue=scene(old,s);
    if(!cue)return;
    const choices=variants[cue]||['dealer-'+cue];
    const previous=rotation.get(cue);
    if(previous?.hand===hand||choices.length===1&&previous?.hand===hand-1)return;
    const first=cue==='opening'?Math.floor(Math.random()*choices.length):0;
    const index=previous?(previous.index+1)%choices.length:first;
    if(!announce(script[choices[index]]))return;
    rotation.set(cue,{hand,index});
    count++;
  };
}
