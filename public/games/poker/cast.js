import {chip} from './art.js';
import {play,speakClip} from './foley.js';
import {ms} from './timing.js';
const quiet=()=>document.hidden||document.body.classList.contains('quiet')||matchMedia('(prefers-reduced-motion:reduce)').matches;
const vector=body=>'<svg class="cartoon" aria-hidden="true" viewBox="0 0 80 80" stroke="#30151b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>';
const palm='<path fill="#ffdfaa" d="M24 68Q20 56 9 46C2 34 10 29 23 42L19 17Q21 6 29 13L34 33V10Q38 2 44 10L45 32 51 13Q57 9 60 17L55 37 65 27Q75 26 69 40L59 64Z"/><path d="M22 42Q42 40 41 55M31 33L34 38M44 32L44 38M55 36L54 41" fill="none"/><path fill="#fff" d="M21 62L61 58V72L23 76Z"/>';
const gold='<path fill="#fac14b" d="M8 36H22Q37 21 35 9C49 -3 55 17 48 29H65Q76 29 71 41L66 62Q66 69 53 69L21 64H8Z"/><path d="M22 36V64M55 42H71M54 53H68" fill="none"/><path d="M31 39L41 26M52 35H65" stroke="#fff2a9" stroke-width="5"/><circle cx="15" cy="57" r="3" fill="#fff"/>';
const eye='<ellipse cx="26" cy="47" rx="8" ry="10" fill="white"/><ellipse cx="50" cy="47" rx="8" ry="10" fill="white"/><path d="M28 47v3M52 47v3" stroke-width="6"/>';
const steam='<path class="steam" fill="none" stroke="#fff1c7" d="M24 24Q15 19 26 7M38 23Q29 12 42 5M51 21L54 12"/>';
const drawings={
  poop:'<path fill="#834122" d="M14 49Q5 38 21 31Q17 22 32 18Q40 14 32 5Q55 6 55 24Q71 27 64 44Q85 56 66 68Q40 78 12 67Q-3 60 14 49Z"/><path fill="none" stroke="#cd8041" d="M17 55L31 54M20 38Q39 38 49 29M35 23L43 20"/>'+eye+'<path fill="white" d="M31 60H46Q38 72 31 60Z"/>',
  hurry:'<g class="ringBell" fill="#dd3a26"><path d="M10 30Q-2 5 29 9ZM50 9Q81 3 70 30Z"/><path d="M25 59L16 73M55 59L64 73" stroke-width="6"/><circle cx="40" cy="42" r="29"/></g><circle cx="40" cy="42" r="23" fill="#ffecc4"/><path class="minute" d="M40 25V42L51 49" fill="none" stroke-width="5"/>',
  like:gold,
  tomato:'<path fill="#e93c24" d="M40 21C2 6 -7 60 30 71Q70 77 73 43Q74 14 40 21Z"/><path d="M15 42Q17 29 27 31" stroke="#ffb682" stroke-width="6"/><path fill="#7ec45e" d="M38 22L18 9 37 13 46 4 43 18 62 13 49 24 52 35 37 26 24 34Z"/>',
  shoe:'<g transform="rotate(29 40 40)"><path fill="#f4a543" d="M19 42C7 -4 67 -9 62 33L56 62C52 85 28 78 27 64Z"/><path fill="#ffcb63" d="M24 37C13 3 63 -3 58 31L52 59C47 75 31 72 31 61Z"/><path fill="none" d="M23 44L37 24 58 41" stroke="#b62231" stroke-width="8"/><circle cx="37" cy="24" r="5" fill="#fff"/></g>',
  flower:'<path d="M37 72Q60 27 28 23" stroke="#97bc39" stroke-width="6"/><path fill="#75a541" d="M42 55Q14 59 8 40Q33 32 42 55M42 61Q56 36 73 46Q64 66 42 61"/><path fill="#ee394f" d="M15 18Q16 -1 36 10Q48 1 57 22L54 38Q21 52 15 18Z"/><path fill="#ff7776" d="M14 13Q35 17 43 35Q46 14 62 12Q62 37 39 41Q21 39 14 13Z"/>',
  coffee:steam+'<path fill="#eee8c2" d="M48 33Q83 26 72 48Q69 56 52 57ZM9 30H59Q59 71 38 71H27Q8 65 9 30Z"/><ellipse cx="34" cy="30" rx="25" ry="7" fill="#683124"/><path d="M19 44L23 56" stroke="white" stroke-width="5"/>',
  flag:'<path stroke-width="6" stroke="#b17b42" d="M19 73L12 8"/><path class="wave" fill="#fffbe9" d="M13 13C30 -2 54 29 68 10L72 43C51 63 35 31 16 48Z"/>',
  nose:'<ellipse cx="39" cy="44" rx="33" ry="30" fill="#c5122e"/><ellipse cx="35" cy="37" rx="28" ry="22" fill="#ff3741" stroke="none"/><ellipse cx="27" cy="30" rx="11" ry="6" fill="white" stroke="none" transform="rotate(-30 27 30)"/>',
  palm,glove:palm.replace('#ffdfaa','#fffbef'),
  fist:'<path fill="#ffc278" d="M12 52L9 27Q13 15 25 21Q38 8 44 19Q59 14 59 26Q74 21 70 44L59 62 26 70Z"/><path d="M25 22L26 38M43 19L43 35M59 26L58 35M14 43L40 36Q54 40 40 48L33 52" fill="none"/><path stroke="#ffe34b" stroke-width="8" d="M33 25L36 30"/>',
  money:'<path fill="#78ac63" d="M8 21L62 6 70 53 17 72Z"/><path fill="#a3d48b" d="M12 27L68 12 76 60 19 76Z"/><ellipse cx="43" cy="42" rx="13" ry="17" fill="#578756"/><path d="M36 43H51M43 34V52" stroke="#fff7cd" stroke-width="5"/>',
  turtle:'<path d="M15 54L12 65M45 54L48 65" stroke="#8dd870" stroke-width="10"/><circle cx="61" cy="40" r="15" fill="#a4d962"/><circle cx="66" cy="37" r="3"/><path fill="#43804d" d="M4 55Q28 -7 57 55Z"/><path d="M21 32L29 42 40 32M29 42V55M5 55L56 55" fill="none" stroke="#e8cf65" stroke-width="5"/>',
  truck:'<path fill="#ffad34" d="M5 54L6 39H44V21H60L75 39V57H5Z"/><path fill="#abe7fa" d="M50 27H58L68 39H50Z"/><path d="M36 39L16 13H4V27" stroke-width="6" fill="none"/><g fill="#463840"><circle cx="21" cy="59" r="10"/><circle cx="61" cy="59" r="10"/></g>',
  crown:'<path fill="#ffbd26" d="M7 15L27 32 40 6 53 32 73 15 62 63H18Z"/><path d="M17 53H63" stroke="#fff794" stroke-width="6"/><path d="M40 27L47 38 40 47 33 38Z" fill="#c82034"/>',
  wing:'<path fill="#fff6dc" d="M74 60C42 70 22 61 18 48L27 47Q7 40 11 29L21 30Q5 23 5 8Q20 22 48 22Q70 25 74 60Z"/><path fill="none" d="M22 30L49 38M28 47L48 50"/>',
  fly:'<ellipse cx="40" cy="41" rx="13" ry="26" fill="#304129"/><path fill="#bceaf6" d="M40 33C0 1 -8 72 40 42C91 72 78 1 40 33Z"/><circle cx="31" cy="21" r="10" fill="#da4228"/><circle cx="49" cy="21" r="10" fill="#da4228"/>',
  chain:'<g stroke="#c6bdb3" fill="none" stroke-width="8" transform="rotate(38 40 40)"><rect x="19" y="7" width="24" height="37" rx="11"/><rect x="19" y="36" width="24" height="36" rx="11"/></g>'
};
export const propArt=k=>k==='gift'?chip(100):vector(drawings[k]||palm);
export const winged=()=>propArt('wing')+chip(100)+propArt('wing');
const clips={poop:'squish',hurry:'bing',gift:'stack',like:'confirmation',shoe:'thud',tomato:'squish',flower:'pluck',coffee:'glass',flag:'fan',nose:'drop'};
export function throwProp({from,target,kind},label){
  const loc=i=>document.querySelectorAll('#seats .tag')[i]?.getBoundingClientRect();
  const a=loc(from),b=loc(target);
  if(!a||!b||!clips[kind])return;
  const el=document.createElement('div'),x=b.x+b.width/2,y=b.y+b.height/2;
  el.className='reaction '+kind;el.innerHTML=propArt(kind)+'<b>'+label+'</b>';
  el.style.left=x+'px';el.style.top=y+'px';document.body.append(el);
  if(quiet()){setTimeout(()=>el.remove(),900);return;}
  const dx=a.x+a.width/2-x,dy=a.y+a.height/2-y,pan=x/innerWidth*2-1;
  play(kind==='gift'?'lay':'pull',a.x/innerWidth*2-1,pan,.58);
  const duration=ms('prop',1620);
  el.animate([{translate:dx+'px '+dy+'px',scale:'.45',opacity:.5},
    {translate:dx*.55+'px '+Math.max(40-y,dy*.55-96)+'px',rotate:kind==='shoe'?'-200deg':'-18deg',scale:'1.15',opacity:1,offset:.2},
    {translate:'0 0',rotate:kind==='shoe'?'-360deg':'0deg',scale:'1',offset:.38},
    {scale:'1.36 .62',offset:.414},{scale:kind==='like'?'1.6':'1.15',offset:.5},{scale:'1',opacity:1,offset:.8},
    {opacity:0,translate:'0 -18px'}],{duration,easing:'linear'}).onfinish=()=>el.remove();
  setTimeout(()=>{
    if(!el.isConnected||quiet())return;
    play(clips[kind],pan);
    if(kind==='hurry')setTimeout(()=>play('bing',pan),165);
    if(kind!=='poop'&&kind!=='tomato')return;
    for(let i=0;i<12;i++){
      const drop=document.createElement('i'),r=15+Math.random()*25;
      el.append(drop);
      drop.animate([{translate:'0 0',opacity:1},{translate:Math.cos(i*2.4)*r+'px '+Math.sin(i*2.4)*r+'px',opacity:.9,offset:.35},{translate:Math.cos(i*2.4)*r+'px '+(Math.sin(i*2.4)*r+13)+'px',opacity:0}],870);
    }
    if(kind==='poop')el.insertAdjacentHTML('beforeend','<span class="swarm">'+propArt('fly').repeat(3)+'</span>');
  },duration*.38);
}

const lender=`<svg class="face puppet" role="img" aria-label="金大牙" data-n="0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" stroke="#230f1b" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">
<defs>
  <linearGradient id="uidface" x2=".24" y2="1"><stop stop-color="#fff2bb"/><stop offset=".65" stop-color="#ffb46e"/><stop offset="1" stop-color="#c55744"/></linearGradient>
  <linearGradient id="uidsuit" x2=".8" y2="1"><stop stop-color="#656283"/><stop offset=".5" stop-color="#2b273f"/><stop offset="1" stop-color="#110e20"/></linearGradient>
  <linearGradient id="uidgold"><stop stop-color="#ffe384"/><stop offset=".5" stop-color="#fff9a3"/><stop offset="1" stop-color="#db7213"/></linearGradient>
</defs>

<path fill="url(#uidsuit)" d="M5 199L14 165Q20 150 64 137L125 135Q177 143 177 169L183 200Z"/>
<path fill="#fff5e7" d="M64 133L105 199L137 135Z"/>
<path class="tie" fill="#bb253e" d="M91 149L104 163L97 191L112 199L121 191L112 163L123 148Z"/>
<path fill="#464461" d="M69 128L40 149L65 154L51 163L105 199ZM130 128L153 149L139 154L149 161L111 199Z"/>
<path fill="none" stroke="#a999a4" stroke-width="2" d="M16 196L23 166L42 157M71 158L93 189M144 168L121 191"/>
<path fill="#ea4c50" d="M23 178L35 165L41 171L51 163L64 177Z"/>
<g class="skull">
<path fill="#211a2b" d="M44 94Q8 54 31 32L15 28Q28 13 55 16L46 4Q81 15 127 7Q171 3 150 47Q166 65 146 90Z"/>
<path stroke="none" fill="#50475d" d="M32 25Q90 27 129 11Q96 40 46 34L53 41Q33 38 32 25M144 15Q123 37 79 38Q134 45 144 15"/>
<path fill="url(#uidface)" d="M48 79Q26 59 28 86Q31 105 52 101Q56 123 92 140Q125 150 145 104L150 73Q151 55 138 35Q111 55 62 44L65 58L56 54L62 86Z"/>
<path stroke="none" fill="#db6944" d="M62 94Q76 125 129 124Q107 158 62 94M36 81Q44 77 46 94L39 87Z"/>
<circle cx="43" cy="101" r="6" fill="url(#uidgold)" stroke-width="2"/>
<g class="eyes"><path fill="#fffce7" d="M66 69L103 79Q78 95 66 69M118 76L145 62Q144 86 118 76"/>
<path fill="none" stroke-width="8" d="M60 58Q68 54 98 70"/>
<path class="brow" fill="none" stroke-width="7" d="M118 64Q140 43 147 53"/>
<path stroke-width="6" d="M88 77L89 81M132 71V76"/>
</g><path fill="#ea774d" stroke-width="2.8" d="M109 74L120 88L106 92"/>
<g class="lens" fill="none" stroke="#d89642" stroke-width="3"><circle cx="80" cy="80" r="19"/><path d="M62 80L49 75M63 89Q52 124 75 147"/></g>
<path fill="white" stroke="none" opacity=".7" d="M64 82Q66 65 85 64Q68 71 64 82"/>
<g class="mouth"><path fill="#421024" d="M76 96Q100 108 139 87Q125 121 98 115Q84 111 76 96"/>
<path stroke="none" fill="#fff7d5" d="M82 100Q104 109 134 92Q111 121 82 100"/>
<path fill="url(#uidgold)" stroke-width="1" d="M115 100L126 96L127 102L119 108Z"/>
<path fill="none" stroke-width="2.5" d="M71 97L78 91M135 84L141 89M104 125L115 123"/>
<path class="spark" fill="#fff" stroke="#ffda58" stroke-width="1" d="M125 86L127 98L137 100L127 102L125 114L123 102L113 100L123 98Z"/>
</g>
<ellipse class="gasp" fill="#431322" cx="109" cy="105" rx="11" ry="12"/>
<path class="drop" fill="#96daff" d="M53 45Q29 85 53 84Q73 82 53 45Z"/>
</g>
<g class="other"><path fill="url(#uidsuit)" d="M8 196Q5 158 44 162L78 177 64 199Z"/><path fill="url(#uidface)" d="M48 167L62 150 89 137Q102 137 94 146L80 154Q110 140 111 154L86 176 62 185Z"/></g>
<g class="arm"><g class="palm"><path fill="url(#uidface)" d="M156 168Q133 160 140 142L154 109Q160 102 165 110L162 132Q175 112 180 120L172 135Q195 127 193 140L183 154L180 171Z"/>
<path fill="none" stroke-width="2.5" d="M162 132L157 142M172 135L166 145M144 136Q168 144 155 155M183 139L177 147"/>
<path fill="url(#uidgold)" stroke-width="2" d="M149 116L163 120L162 128L146 123Z"/>
</g><path fill="white" d="M142 155L189 168L184 183L136 168Z"/>
<path fill="url(#uidsuit)" d="M117 200L133 164L188 179L185 200Z"/>
<circle cx="173" cy="187" r="4" fill="url(#uidgold)" stroke-width="1"/>
<g class="cashNotes"><path fill="#90bd7d" d="M119 119L135 63 182 79 163 135Z"/><path fill="#c6dc94" d="M130 122L159 74 194 99 167 138Z"/><circle cx="161" cy="107" r="11" fill="#578147"/></g></g></svg>
`;

let serial=0;
export function portrait(n,mood='smirk'){
  if(!n)return lender.replaceAll('uid','goldtooth'+(++serial)).replace('data-n="0"','data-n="0" data-mood="'+mood+'"');
  const hats=[
    '',
    '<path fill="#33141e" d="M14 46Q1 13 23 11Q36 -4 50 14L64 19L55 52L49 24Q20 42 14 46"/><path fill="#e34451" d="M44 13Q40 2 49 7Q60 4 55 14L50 19Z"/>',
    '<path fill="#65657a" d="M11 38Q0 4 31 8Q67 3 60 34L48 22L42 27L39 20L19 27Z"/><path d="M23 45Q36 37 49 45L45 50L36 47L29 50Z" fill="#512729"/>',
    '<path fill="#bc8f56" d="M15 22L19 4L47 7L54 20L67 24L7 26Z"/><path fill="#fff4cc" d="M32 6H49V18H32Z"/><text x="36" y="15" fill="black" stroke="none" font-size="7">报</text>',
    '<path fill="#23374d" d="M14 28L4 15L37 3L68 15L55 29Z"/><path fill="#dbb34d" d="M29 13H43L36 22Z"/><path fill="#131d2d" d="M14 23H57Q39 38 14 23Z"/>'
  ];
  return '<svg class="face puppet" data-n="'+n+'" data-mood="'+mood+'" viewBox="0 0 72 78" style="stroke:#261521;stroke-width:2;fill:#ffbc79;stroke-linejoin:round">'+
    '<path fill="'+['','#9a192d','#262033','#697148','#294263'][n]+'" d="M2 78Q4 52 35 52T70 78"/><path fill="#fff5d3" d="M20 56L36 77L53 56Z"/><path class="tie" fill="#231626" d="M24 57L47 68V57L24 68Z"/>'+
    '<g class="skull"><path d="M14 31Q1 31 14 44Q36 75 57 44Q70 31 56 31V17L15 15Z"/><path fill="#d97350" stroke="none" d="M17 44Q37 66 54 44Q36 72 17 44"/>'+
    '<g class="eyes"><path stroke-width="4" d="M24 35V38M46 35V38"/><path class="brow" fill="none" d="M20 32Q24 28 28 32M41 31Q46 27 51 30"/></g>'+
    '<path class="mouth" fill="#981d38" d="M30 48Q36 '+(n===4?43:57)+' 43 48Z"/>'+hats[n]+
    (n===3?'<g class="lens" fill="none"><circle cx="24" cy="37" r="9"/><circle cx="47" cy="37" r="9"/></g>':'')+
    '</g><g class="arm"><path fill="#f7e1b4" d="M57 77Q48 64 49 59Q53 55 56 61L58 48Q61 43 63 50V59Q74 54 69 69L67 77Z"/></g></svg>';
}
export function speak(root,line){
  const el=root.querySelector('.puppet');
  if(el)el.dataset.mood=line.mood;
  speakClip(root,line.key,buffer=>{
    if(quiet()||!el?.isConnected)return;
    const mouth=el.querySelector(line.mood==='shock'?'.gasp':'.mouth');
    if(!mouth)return;
    const samples=buffer.getChannelData(0),step=Math.round(buffer.sampleRate*.04);
    const frames=[];
    for(let i=0;i<samples.length;i+=step){
      let sum=0;
      for(let j=i;j<Math.min(i+step,samples.length);j++)sum+=samples[j]**2;
      frames.push({scale:'1 '+(.56+Math.min(1.12,Math.sqrt(sum/step)*5))});
    }
    return mouth.animate([...frames,{scale:'1 1'}],buffer.duration*1000);
  });
}
export function emote(k){
  if(k===1)return chip(100,3);
  if(k===2||k===3)return portrait(0,k===2?'sweat':'grit');
  if(k===5||k===6||k===9)return '<span class="hands">'+propArt('palm').repeat(2)+'</span>';
  return propArt(({0:'fist',4:'palm',7:'coffee',8:'money'})[k]);
}
export function gestureSound(k){
  play(['knock','push','gasp','thud','stamp','question','clap','glass','fan','pluck'][k]);
}
