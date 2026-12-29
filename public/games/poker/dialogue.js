import {pledges} from './rules.js';
import {dialogue} from './sound/en/dialogue.js';

export const faces=['金大牙','荷官小姐','赌场经理','赌场记者','保安大哥'];
const lines=[
 ['哟，老板，刚才不是还挺有实力的吗？','熟客啊，这回带了什么好东西？','别急着高兴，先把我的账结了。','坏了，真让他翻身了！','我做了这么多年生意，头一回见你这么干净的客户。','嫂子知道这事儿吗？'],
 ['哎？这就走啦？给你留个座呀。','喂喂，看牌啦！又不是看我。','不会吧？！河牌来救你啦！'],
 ['撤掉他的贵宾席，换把塑料凳。','给冠军留个靠窗的位置！','贵宾厅今晚只留两把椅子。'],
 ['明早的头版有了！','别走，报社还缺张合影！','号外！今晚的账本印好了。'],
 ['先生，您是在思考人生，还是网络不太好？','这里是赌场，不是养殖场。','下一位，请把手从投掷键上挪开。']
];
const subtitles={
  'dealer-welcome':'嗨！嘻嘻，你这扑克脸真可爱。',
  'dealer-start':'谁都不许笑！嘻……好吧，我输了。',
  'dealer-flop':'哈哈，抓到你偷笑啦！',
  'dealer-flop2':'一、二、三！咦，怎么都不吭声啦？',
  'dealer-turn':'还剩一张哦。许愿没？',
  'dealer-turn2':'呼……差点忘了呼吸的是我！',
  'dealer-river':'锵锵！可以睁眼啦。',
  'dealer-river2':'想换一张？嘻嘻，想得美哦。',
  'dealer-raise':'哟，胆子大了嘛！我喜欢。',
  'dealer-raise2':'加注啦！谁说今晚要乖乖的？',
  'dealer-allin':'等一下……全、全押啦？！',
  'dealer-allin2':'全下？嘘……我能听见你的心跳哦。',
  'dealer-pot':'这么多筹码！搭把手嘛！',
  'dealer-split':'你一枚，你一枚！不许抢哦。',
  'dealer-fold':'让我看一眼嘛！就一眼？',
  'dealer-winner':'呜呼！再来一次嘛！',
  'dealer-flash':'惊喜！开局就送三张公共牌！',
  'dealer-double':'盲注翻倍。哎呀，瞧你那表情！',
  'dealer-triple':'每人三张！我会数数的好嘛。',
  'dealer-streak':'又是你？！都连赢三手啦！',
  welcome:'手气这么背？别急着走。让我瞧瞧，你还剩点什么？',
  again:'哟，又见面了。今天打算留下点什么？',
  last:'就剩最后一件了。押完，可就「家破人亡」喽。'
};
for(const o of pledges){
  subtitles[o.id]=o.quip;
  subtitles['deal-'+o.id]='成交！「'+o.mark+'」，下一手见。';
}
lines.forEach((row,n)=>row.forEach((text,i)=>{subtitles['t'+n+i]=text;}));
export const script=Object.fromEntries(Object.entries(dialogue).map(([key,line])=>[
  key,{...line,key,zh:subtitles[key]}
]));

// Synchronize the spoken punchline with the stage action, not the game clock.
export const titleLines={
  逆天改命:{line:script.t03,at:1300},
  家破人亡:{line:script.t04,at:2300},
  妻离子散:{line:script.t05,at:0}
};
export function titleDuration(name,base){
  const cue=titleLines[name];
  return cue?Math.max(base,cue.at+cue.line.ms+350):base;
}
