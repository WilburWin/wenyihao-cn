// Local demonstration only: construct legal example snapshots, never contact a room.
import {examples} from './guide.js';
import {best,handName,compare} from './evaluate.js';
import {titles} from './rules.js';
import {exhibition} from './showcase.js';

function example([label,five]){
  const free=Array.from({length:52},(_,i)=>(i*17+13)%52).filter(c=>!five.includes(c));
  for(const a of free)for(const b of free){
    if(a>=b||Math.floor(a/13)===Math.floor(b/13))continue;
    const board=[five[2],a,five[3],b,five[4]],hero=five.slice(0,2);
    const won=best([...board,...hero]);
    if(handName(won.score)!==label||!hero.every(c=>won.cards.includes(c)))continue;
    for(const x of free)for(const y of free){
      if(x>=y||board.includes(x)||board.includes(y)||Math.floor(x/13)===Math.floor(y/13))continue;
      const lost=best([...board,x,y]);
      if(compare(won.score,lost.score)>0)return {board,hero,opp:[x,y]};
    }
  }
  throw Error(label);
}
export function frames(k=0){
  const result=exhibition().match,{hero,opp,board}=example(examples[k]);

  let s={...result,match:'studio',dealer:3,hand:1,show:false,board:[],stage:'betting',big:100,
    awards:[],revenge:null,links:{},turn:2,pot:150,players:result.players.map((p,i)=>({
      ...p,stack:[9950,9900,10000,10000][i],in:[50,100,0,0][i],committed:[50,100,0,0][i],
      pledged:[],cards:i?[null,null]:hero,fold:false,title:'小康',badges:[],best:null,hand:'',won:0,
      last:['小盲','大盲','',''][i]
    }))};
  const list=[];
  function frame(at,text,edit=()=>{}){
    s=structuredClone(s);edit();
    s.log=[{id:1,type:'deal',text}];
    s.pot=s.awards.length?20000:s.players.reduce((n,p)=>n+p.committed,0);
    s.players.forEach((p,i)=>{
      p.title=!p.stack&&!s.awards.length?'倾囊':titles.find(([v])=>v<=p.stack)[1];
      const hand=(i===0||s.show&&!p.fold)&&best([...p.cards,...s.board]);
      if(hand){p.best=hand.cards;p.hand=handName(hand.score);}
    });
    list.push({at,s});
  }
  function street(n){
    s.board=board.slice(0,n);
    s.players.forEach(p=>{p.in=0;if(p.stack&&!p.fold)p.last='';});
  }
  function bet(i,value,action,next){
    const p=s.players[i];p.last=action;p.in+=value;p.committed+=value;p.stack-=value;s.turn=next;
  }
  frame(0,'庄位左手起发 · 按住自己的底牌试试');
  frame(1660,'阿洛、晚风弃牌',()=>{s.turn=0;for(const i of [2,3])Object.assign(s.players[i],{fold:true,last:'弃牌'});});
  frame(2310,'跟注 50',()=>bet(0,50,'跟注',1));
  frame(3020,'翻牌',()=>street(3));
  frame(4170,'青松下注 2,400',()=>bet(1,2400,'下注',0));
  frame(5140,'跟注 2,400',()=>bet(0,2400,'跟注',1));
  frame(6050,'转牌',()=>street(4));
  frame(7110,'青松全下',()=>bet(1,7500,'全下',0));
  frame(8570,'全下跟注 · 双方亮牌',()=>{
    bet(0,7500,'全下',-1);s.show=true;s.stage='runout';s.players[1].cards=opp;
  });
  frame(10280,'河牌',()=>street(5));
  frame(11500,'流星 · '+examples[k][0]+' · 收下主池 20,000',()=>{
    s.stage='result';s.awards=[{winners:[0],amount:20000}];
    s.players.forEach(p=>p.committed=0);s.players[0].won=s.players[0].stack=20000;
  });
  return list;
}
export function studio({dialog,render,stage,react,loan}){
  let timers=[],choice=0;
  const cancel=()=>{timers.forEach(clearTimeout);timers=[];stage.clear();};
  const panel=document.getElementById('panel');
  function run(short){
    panel.close();cancel();
    const list=frames(choice).slice(short?-2:0);
    list.forEach(({at,s},i)=>{
      const show=()=>render(s,i===0);
      if(i===0)show();else timers.push(setTimeout(show,at-list[0].at));
    });
  }
  function menu(){
    dialog('视听演示场','<p>观看一手完整对局，或直接选一种牌型试听结算。这里不会连接好友房。</p>'+
      '<button id="premiere" class="primary">发牌到收池 · 15 秒</button><h3>亮牌与重音</h3><div class="demoGrid">'+
      examples.map(([name],i)=>'<button data-film="'+i+'">'+name+'</button>').join('')+
      '</div><h3>桌边演出</h3><div class="demoGrid"><button id="credit">黑心放贷</button><button id="rise">逆天改命</button><button id="fall">家破人亡</button><button id="mess">丢粪便</button></div>','studio');
    panel.querySelector('#premiere').onclick=()=>run(false);
    panel.querySelector('#credit').onclick=()=>{cancel();loan(true);};
    panel.querySelector('#mess').onclick=()=>{panel.close();react({kind:'poop',from:0,target:1});};
    for(const b of panel.querySelectorAll('[data-film]'))b.onclick=()=>{choice=+b.dataset.film;run(true);};
    for(const id of ['rise','fall'])panel.querySelector('#'+id).onclick=()=>{
      panel.close();cancel();
      const s=exhibition().match;render(s,true);stage.cue(0,[s.players[0].badges[id==='rise'?0:4]]);
    };
  }
  return {menu,run,cancel};
}
