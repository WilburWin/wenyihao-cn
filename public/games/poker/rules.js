export const CAPACITY=10;
export const BUY_IN=10000;
export const gestures=['敲击桌面','把玩筹码','擦汗','扶额','拍桌','摊手','鼓掌','喝茶','假装数钱','双手祈祷'];
export const GIFT=100;
export const FAMILY=5000;
export const quips=['','这张够不够？','早知道就跟了吧？','我就试试，你们真信啊？','承让，承让！'];
export function poolName(award,index){
  const n=award.pool??index;
  return (award.run===undefined?'':award.run?'乙 · ':'甲 · ')+(n?'边池 '+n:'主池');
}
export const reactions={
  poop:['丢粪便','接招！'],hurry:['催促','快出牌！'],like:['点赞','好牌！'],
  tomato:['番茄','红红火火'],shoe:['拖鞋','接住！'],flower:['鲜花','漂亮！'],
  coffee:['咖啡','提提神'],flag:['白旗','服了！'],nose:['小丑鼻子','逗你玩儿'],
  gift:['送 '+GIFT+' 筹码','+'+GIFT]
};
export const pledges=[
  {id:'kidney',item:'额的肾啊',amount:7500,mark:'肾宝片',quip:'啧，这么新鲜？合同拿稳，别抖啊。'},
  {id:'rag',item:'破布烂衫',amount:3000,mark:'裸奔',quip:'鳄鱼皮包配貂皮？在我这儿，按斤收。'},
  {id:'house',item:'房产证',amount:10000,mark:'妻离子散',quip:'钥匙留下。门口那张长椅，今晚归你。'},
  {id:'car',item:'破二手车',amount:5000,mark:'败家子',quip:'保时捷？落地就打折。回去那段路，走走吧。'}
];
export const titles=[
  [50000,'财神'],[30000,'巨鳄'],[20000,'富豪'],[15000,'财主'],[11000,'东家'],
  [8000,'小康'],[4000,'温饱'],[1,'月光'],[0,'破产']
];
// The schedule is public and depends only on the hand number, never the deck or a seat.
export const specials=[
  {id:'flash',name:'开门见山',rule:'先翻三张公共牌再开始首轮下注，保留盲注和首轮顺序，之后直接转牌。'},
  {id:'double',name:'双倍盲注',rule:'本手大小盲注翻倍，下一手恢复正常进度。'},
  {id:'triple',name:'三张底牌',rule:'每人三张底牌，可用其中任意张数，与公共牌组成最佳五张。'}
];
export const specialFor=hand=>hand>0&&hand%4===0?specials[(hand/4-1)%specials.length]:null;
export const nextSpecial=hand=>specialFor(hand+4-hand%4);
