const TAU=Math.PI*2;
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}
// Procedural felt nap, dimpled leather, and satin walnut.
export function materials(){
  const rng=random(127);
  for(const kind of ['felt','leather','walnut']){
    const c=canvas(512,512);
    const pixels=c.createImageData(512,512);
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){
      const i=(y*512+x)*4;
      let n=rng()+rng()-1;
      if(kind==='walnut'){
        const t=TAU*x/512,v=TAU*y/512;
        const grain=v*32+Math.sin(t*2+v*3)*1.4+2*Math.sin(v*8+t)+Math.sin(t)*3;
        n=.36*n+.32*Math.sin(grain)+.22*Math.sin(2*grain)+.12*Math.sin(5*grain)+.32*Math.sin(7*v+Math.sin(t));
      }
      const l=128+n*104;
      for(let k=0;k<3;k++)pixels.data[i+k]=l;
      pixels.data[i+3]=255;
    }
    c.putImageData(pixels,0,0);
    if(kind==='felt'){
      c.lineWidth=.8;
      for(let i=0;i<28000;i++){
        const x=rng()*512,y=rng()*512;
        c.strokeStyle=rng()>.5?'#ffffff49':'#00000040';
        c.beginPath();c.moveTo(x,y);c.lineTo(x+2*rng()-1,y+rng()*4);c.stroke();
      }
    }
    if(kind==='leather'){
      for(let i=0;i<8500;i++){
        const x=rng()*512,y=rng()*512,w=1+rng()*3;
        c.fillStyle='#fff5';c.beginPath();c.ellipse(x,y+.8,w,w*.8,0,0,TAU);c.fill();
        c.fillStyle='#1414148c';c.beginPath();c.ellipse(x,y,w,w*.8,0,0,TAU);c.fill();
      }
    }
    document.documentElement.style.setProperty('--'+kind,'url('+c.canvas.toDataURL()+')');
  }
}
const colors={
  5:['#cf6293','#782757','#ffdf99'],25000:['#20889b','#023552','#ffdb5e'],
  1:['#cad6d7','#405056','#c88e31'],25:['#279975','#0d433e','#dfbd65'],50:['#264f8b','#121d31','#8bbdde'],
  100:['#d13a37','#750c19','#f2ad60'],500:['#5b51a9','#302461','#c4aeec'],
  1000:['#23272b','#101115','#f4bb48'],5000:['#df9731','#8b4917','#4b2422']
};
const cache=new Map();
function coinArt(layers){
  const count=layers.length,value=layers.at(-1);
  const id=layers.join('-');
  if(cache.has(id))return cache.get(id);
  const height=174+(count-1)*19,c=canvas(212,height);
  const rand=random(count*15+value);

  const ring=(r,color,line=0,start=0,end=TAU)=>{
    c.beginPath();c.arc(0,0,r,start,end);
    if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke();}
    else{c.fillStyle=color;c.fill();}
  };
  const grad=(x,y,x1,y1,...colors)=>{
    const g=c.createLinearGradient(x,y,x1,y1);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  };
  for(let n=0;n<count;n++){
    const [paint,base,accent]=colors[layers[n]];
    const off=rand()*.75;
    c.save();c.translate(106+(rand()-.5)*6,height-94-19*n);c.scale(1,.73);
    // Continue the inlays over the bevel and around the cylindrical edge.
    for(let j=24;j>=0;j-=2){
      c.save();c.translate(0,j);
      ring(100,j===24?'#100e11':j>20?base:paint);
      for(let k=0;k<8;k++){
        const a=k*TAU/8+off;
        ring(89,'#fff4dc',21,a-.129,a+.129);
        ring(90,accent,20,a-.049,a+.049);
      }
      c.restore();
    }
    c.save();c.translate(0,23);
    ring(100,grad(-100,0,100,0,'#0b0606a6','#0d080440','#ffffff16','#2013114d','#0a09088c','#060408c9'));
    ring(99,'#0009',2);c.restore();
    ring(100,paint);
    for(let k=0;k<8;k++){
      const a=k*TAU/8+off;
      ring(86,'#fff4dc',27,a-.129,a+.129);ring(86,accent,27,a-.049,a+.049);
      ring(83,'#fff5d9',6,a+.21,a+.57);
    }
    ring(98,'#ffffff85',2);ring(72,base);ring(69,'#f2da9d',2);
    if(n===count-1){
      ring(64,paint,5);
      for(let k=0;k<48;k++)ring(62,'#fff5d9',3,k*TAU/48,k*TAU/48+.06);
      ring(57,'#f9e5ac',1.8);
      c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#ffdc87';c.font='bold 28px Georgia';
      c.fillText('♠',0,-35);c.fillText('✦',0,36);
      c.font='bold '+(value>5000?32:value>500?39:48)+'px Georgia';
      c.shadowColor='#000';c.shadowOffsetY=2;c.shadowBlur=2;c.fillStyle='#fff6d8';c.fillText(value,0,3);
      c.shadowColor='transparent';
      for(let i=0;i<6500;i++){
        const x=200*rand()-100,y=200*rand()-100;
        if(x*x+y*y<9700){c.fillStyle=rand()<.5?'#fff2':'#0002';c.fillRect(x,y,1,1);}
      }
    }
    ring(99,grad(-60,-100,45,100,'#fff9','#fff2','#fff0','#0001','#0004'));
    c.restore();
  }
  const src=c.canvas.toDataURL();
  if(cache.size>=96)cache.delete(cache.keys().next().value);
  cache.set(id,src);return src;
}
export const tower=layers=>'<img class="chip" alt="" draggable="false" src="'+coinArt(layers)+'">';
export const chip=(v,count=1)=>tower(Array(count).fill(v));
export function stacks(amount,rail=false){
  if(!amount)return [];
  // Make change toward a growing visual height. Keep exact denominations even
  // for split pots with odd chips; never draw a fixed pile for a large pot.
  const values=[25000,5000,1000,500,100,50,25,5,1];
  let left=amount;
  const counts=values.map(v=>{
    const n=Math.floor(left/v);
    left%=v;
    return n;
  });
  let total=counts.reduce((a,b)=>a+b,0);
  const target=Math.min(30,Math.ceil(Math.log2(1+amount/250)*(rail?3:2.7)));
  while(total<target){
    const i=counts.findLastIndex((n,k)=>
      values[k]>100&&n&&counts[k+1]<5&&total+values[k]/values[k+1]-1<=target);
    if(i<0)break;
    const change=values[i]/values[i+1];
    counts[i]--;counts[i+1]+=change;
    total+=change-1;
  }
  const coins=values.flatMap((v,i)=>Array(counts[i]).fill(v));
  const size=Math.ceil(total/Math.min(3,Math.ceil(total/(rail?5:7))));
  const groups=[];
  while(coins.length)groups.unshift(coins.splice(0,size).reverse());
  if(groups.length===3)[groups[1],groups[2]]=[groups[2],groups[1]];
  return groups;
}
export const bank=amount=>stacks(amount,true).map(tower).join('');
export const pile=amount=>stacks(amount).map(tower).join('');

const shapes=[
  'M0 -45 C-8 -32 -40 -14 -40 9 C-40 32 -16 35 -4 18 Q-5 35 -17 42 L17 42 Q5 35 4 18 C16 35 40 32 40 9 C40 -14 8 -32 0 -45Z',
  'M0 42 C-9 26 -41 6 -41 -17 C-41 -45 -10 -46 0 -25 C10 -46 41 -45 41 -17 C41 6 9 26 0 42Z',
  'M0 -45 L34 0 L0 45 L-34 0Z',
  'M-11 -5 A21 21 0 1 1 11 -5 A20 20 0 1 1 4 19 Q5 35 17 42 H-17 Q-5 35 -4 19 A20 20 0 1 1 -11 -5'
];
function pip(s,x,y,size=20){
  return '<path d="'+shapes[s]+'" transform="translate('+x+' '+y+') scale('+size/90+')" fill="currentColor"/>';
}
function court(rank,s){
  const king=rank==='K',queen=rank==='Q';
  const half='<g stroke="#222b34" stroke-width="1.4" stroke-linejoin="round">'+
  '<path fill="#152c46" d="M27 98V80L49 60 84 58 109 76V98Z"/>'+
  '<path fill="#bc2933" d="M29 97V80L52 62 109 96V98H95L54 76 34 98Z"/>'+
  '<path fill="#e4b452" d="M27 98L96 63 102 70 40 98Z"/>'+
  '<path fill="#dda550" d="M46 39Q36 58 39 65L57 60 76 73 90 63 85 31Z"/>'+
  '<path fill="#fff0cc" d="M55 38L52 47 47 52 52 54 53 60 63 64 67 71 76 62 77 38Z"/>'+
  '<path d="M54 45L63 44M55 47L60 48M53 56L58 55M74 38Q68 44 79 61M79 38Q76 48 85 60" fill="none"/>'+
  '<path fill="#e8b84b" d="M49 39L42 21 54 28 60 17 67 27 77 17 81 27 91 20 85 38Z"/>'+
  '<path fill="#c32c30" d="M48 32L86 31 85 37 50 38Z"/>'+
  '<path fill="#fff" d="M58 35L64 31 70 34 64 38Z"/>'+
  '<path d="M41 79L74 98 M31 85L40 93M35 81L45 89M91 76L109 87" stroke="#fff2d6" stroke-width="3"/>'+
  (king?'<path fill="#c28a35" d="M52 58Q66 61 71 49L76 61 64 76 53 69 57 66Z"/>':'')+
  (queen?'<path d="M96 91L101 53" stroke="#3c6737" stroke-width="3"/><path fill="#cc2133" d="M102 59Q82 53 95 44Q90 33 101 36Q114 29 110 45Q121 57 102 59"/><circle cx="103" cy="48" r="5" fill="#fdd15c"/>':'<path fill="#edf0eb" d="M98 77V29L103 18 108 29V77Z"/><path fill="#f8cb67" d="M91 71H109V76H91Z"/>')+
  '<path d="M109 97L96 86Q94 79 103 79L109 84Z" fill="#ffebcf"/></g>'+pip(s,36,50,16);
  return '<g transform="translate(7.5 0) scale(.89 1)"><path fill="#fff8dd" stroke="currentColor" d="M27 15H109V181H27Z"/>'+half+'<g transform="rotate(180 68 98)">'+half+'</g></g>';
}
function face(n,s){
  if(n>10&&n<14)return court('JQK'[n-11],s);
  if(n===14){
    return pip(s,68,98,85)+'<g fill="#e0b666" transform="translate(68 98)"><path d="M-15 7L-21 -10 -8 -1 0 -17 8 -1 21 -10 15 7ZM-14 10H14V13H-14Z"/></g>';
  }
  const rows=n<4?[39,157]:n<6?[39,157]:n<9?[36,98,160]:[34,77,119,162];
  let a=rows.flatMap(y=>n<4?[[68,y]]:[[41,y],[95,y]]);
  if([3,5,9].includes(n))a.push([68,98]);
  if([7,8,10].includes(n))a.push([68,n===10?55:67]);
  if([8,10].includes(n))a.push([68,n===10?141:129]);
  return a.map(([x,y])=>pip(s,x,y,y>98?-32:32)).join('');
}
export function card(c){
  if(c==null)return '<span class="card back" role="img" aria-label="暗牌"><i>♠</i></span>';
  const s=Math.floor(c/13),n=c%13+2,r=n>10?'JQKA'[n-11]:n;
  const corner='<text x="15" y="35" text-anchor="middle" font-family="Georgia,serif" font-size="'+(r===10?22:29)+'" font-weight="bold" fill="currentColor">'+r+'</text>'+pip(s,15,51,21);
  return '<span class="card '+(s===1||s===2?'red':'')+'" role="img" aria-label="'+'♠♥♦♣'[s]+r+'"><svg viewBox="0 0 136 196">'+face(n,s)+corner+'<g transform="rotate(180 68 98)">'+corner+'</g></svg></span>';
}
