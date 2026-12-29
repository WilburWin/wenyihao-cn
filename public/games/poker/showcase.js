// Isolated, read-only sample. No room, tokens or game messages.
import {pledges} from './rules.js';
export function exhibition(){
  const names=['流星','青松','阿洛','晚风'],hand=15;
  const board=[0,1,23,46,3],holes=[[4,5],[12,25],[],[]];
  const badges=[
    ['逆天改命','冠军','天选之子','大仇得报','家破人亡','肾宝片','裸奔','妻离子散','败家子'],
    ['冤种','到嘴的鸭子飞了'],['悔断肠'],['千年老苟']
  ];
  const why=['押完四件家当后，逆转成为全桌冠军。','独揽全桌筹码。','河牌反超，拿下主池。','结束对青松的四次连败。','四件家当已全部抵押。',...pledges.map(o=>'抵押'+o.item+'，下一手返场。')];
  const players=names.map((name,i)=>({name,stack:i?0:40000,pledged:i?[]:pledges.map(o=>o.id),
    badges:badges[i].map((name,k)=>({name,why:i?['','一对 A 在河牌遭逆转。','弃掉的牌本能独赢。','连续五手弃牌。'][i]:why[k],
      hand:i>1?6:k<4?15:k===4?11:2*(k-4)+3,kind:k>=4?'debt':'event'})),
    title:i?'破产':'巨鳄',in:0,fold:i>1,bot:!!i,online:true,won:i?0:65500,last:'全下',cards:holes[i],
    hand:['同花','一对','',''][i],best:[[5,4,3,1,0],[12,25,23,46,3],[],[]][i]}));
  const awards=[{amount:65500,winners:[0]}];
  const match={players,board,awards,hand,turn:-1,seat:0,dealer:0,owner:0,practice:true,time:0,pot:65500,big:150,
    stage:'finished',match:'tour',revenge:[0,1,15,4],show:true,links:{1:{games:8,wins:3,net:3500,streak:1,tags:['一生之敌'],received:3}},
    log:[{text:'演示场 · 点顶部荣誉榜查看晚报、回放和人生',type:'honor',id:1}]};
  const film={names,hand,board,awards,cards:holes,pot:65500,shown:[true,true,false,false],shared:[],open:[32750,32750,0,0],
    moves:[[0,'小盲',75,0],[1,'大盲',150,0],[0,'跟注',75,0],[1,'过牌',0,0],[1,'下注',5000,3],[0,'跟注',5000,3],[1,'全下',27600,4],[0,'全下',27600,4]],
    folded:[false,false,true,true],titles:['最大底池','最大逆转','最近一手']};
  const lives=players.map((p,i)=>({
    played:[15,15,6,8][i],net:i?-10000:30000,folds:[3,5,2,5][i],poop:[1,2,6,0][i],likes:[12,1,0,2][i],bluffs:i?0:2,
    beats:i===1?1:0,peak:[40000,37000,12500,10000][i],low:0,won:[7,6,2,0][i],gifts:0,
    links:i?{}:match.links,events:i?[]:[[5,'第一次破产'],[13,'击败宿敌青松'],[15,'还清 25,500 枚本金']],
    loans:p.pledged,best:i>1?null:{name:p.hand,cards:p.best},
    curve:i?[[0,10000],[4,[0,37000,12500,5000][i]],[p.fold?6:15,0]]:
      [[0,10000],[2,12500],[5,0],[6,7500],[7,0],[8,3000],[9,0],[10,10000],[11,0],[12,5000],[13,28000],[14,32750],[15,40000]]
  }));
  const archive={hand,finished:true,films:[film],lives,papers:[{hand:15,headline:'河牌翻盘，金大牙看傻了！',
    story:'流星押光四件家当，一路追到决赛桌。最后一张黑桃 5 落地，青松的一对 A 输给了同花。金大牙数完本金，默默合上账本。',rich:'流星',fish:'青松',charity:'暂无',poop:9}]};
  return {match,archive};
}
