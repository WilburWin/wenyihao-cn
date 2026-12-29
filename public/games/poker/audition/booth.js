import {portrait} from '../cast.js';
import {script,faces} from '../dialogue.js';

const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const wave=$('wave'), pen=wave.getContext('2d');
const cast=[
  ['黑心放贷人','精明奸诈的中年男声，话中带笑，翻盘时难掩错愕。'],
  ['发牌与控场','轻快俏皮的年轻成年女声，像在逗熟悉的朋友，有时自己先忍不住笑。'],
  ['贵宾厅主管','沉稳的中年男声，像在平静地吩咐下属。'],
  ['牌桌特派员','兴奋的青年男声，像在现场抢报头条。'],
  ['秩序维护员','一本正经的成年男声，语气严肃，带冷幽默。']
].map(([role,style],n)=>({name:faces[n],role,style,lines:Object.values(script).filter(l=>l.n===n)}));
const overrides=new Map();
let actor=0, scene=0;
let ctx, clip, node, startTime, offset=0, frame, serial=0, comparing=false, bars=[], mouth;
const current=()=>cast[actor].lines[scene];
$('prompt').onclick=async()=>{
  const line=current();
  const prompt='请为游戏角色'+faces[actor]+'录制自然英文对白。'+cast[actor].style+'情境：'+line.title+'。本句表演：'+line.delivery+'。只说以下英文台词一次，单人干声，无音乐、无音效。\n'+line.en;
  try{
    await navigator.clipboard.writeText(prompt);
    setMessage('已复制当前场景的英文配音提示词。');
  }catch{
    $('manual').hidden=false;
    $('manual').value=prompt;
    $('manual').select();
  }
};
const now=()=>node?Math.min(clip.duration,ctx.currentTime-startTime):offset;
const setMessage=text=>{$('status').textContent=text;};

function buttons(id,items,active,choose){
  $(id).replaceChildren(...items.map((label,i)=>{
    const el=document.createElement('button');
    el.innerHTML=label;
    el.setAttribute('aria-pressed',i===active);
    el.onclick=()=>choose(i);
    return el;
  }));
}
function mark(id,i){
  Array.from($(id).children).forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
}
// Estimate syllable progress from voiced time, skipping long pauses between phrases.
let cues=[];
function subtitleCues(buffer){
  const pcm=buffer.getChannelData(0), step=Math.round(buffer.sampleRate*.02);
  let total=0;
  const weights=[];
  for(let i=0;i<pcm.length;i+=step){
    let power=0;
    for(let j=i;j<Math.min(i+step,pcm.length);j++)power+=pcm[j]**2;
    total+=Math.min(1,Math.sqrt(power/step)*24);
    weights.push(total);
  }
  return weights.map(v=>v/(total||1));
}
function drawWave(){
  const {width,height}=wave.getBoundingClientRect();
  const dpr=devicePixelRatio;
  wave.width=Math.round(width*dpr);
  wave.height=Math.round(height*dpr);
  pen.scale(dpr,dpr);
  bars=[];
  if(clip){
    const pcm=clip.getChannelData(0);
    const count=Math.max(1,Math.floor(width/4));
    for(let i=0;i<count;i++){
      let peak=0;
      for(let j=Math.floor(i*pcm.length/count);j<(i+1)*pcm.length/count;j++)
        peak=Math.max(peak,Math.abs(pcm[j]));
      bars.push(Math.max(3,Math.sqrt(peak)*height));
    }
  }
  paint();
}
new ResizeObserver(drawWave).observe(wave);
function paint(){
  const t=now(), ratio=clip?t/clip.duration:0;
  $('seek').value=ratio;
  $('clock').textContent=clip?t.toFixed(1)+' / '+clip.duration.toFixed(1)+'s':'—';
  const w=wave.clientWidth,h=wave.clientHeight;
  pen.clearRect(0,0,w,h);
  bars.forEach((v,i)=>{
    pen.fillStyle=i<bars.length*ratio?'#ffd17a':'#609989';
    pen.fillRect(i*w/bars.length,(h-v)/2,2.5,v);
  });
  const chars=$('line').children;
  const spoken=ratio===1?1:ratio?cues[Math.floor(ratio*cues.length)]||0:0;
  for(let i=0;i<chars.length;i++)chars[i].classList.toggle('spoken',i<spoken*chars.length);
  if(mouth){
    let rms=0;
    if(node&&!reduced.matches){
      const pcm=clip.getChannelData(0),j=Math.floor(t*clip.sampleRate);
      const end=Math.min(pcm.length,j+Math.round(.045*clip.sampleRate));
      for(let i=j;i<end;i++)rms+=pcm[i]**2;
      rms=Math.min(1,Math.sqrt(rms/Math.max(1,end-j))*5);
    }
    mouth.style.scale=node&&!reduced.matches?'1 '+(.58+1.17*rms):'';
  }
}
function tick(){
  paint();
  if(node)frame=requestAnimationFrame(tick);
}
function updateButtons(){
  $('play').classList.toggle('playing',!!node);
  $('play').setAttribute('aria-label',node?'暂停':'播放');
  $('compare').textContent=comparing?'停止连播':'连续播放';
}
function stop(){
  cancelAnimationFrame(frame);
  if(node){
    node.onended=null;
    node.stop();
    node.disconnect();
    node=null;
  }
  updateButtons();
  paint();
}
function start(){
  if(!clip||document.hidden)return;
  if(offset>=clip.duration)offset=0;
  node=ctx.createBufferSource();
  node.buffer=clip;
  node.connect(ctx.destination);
  node.onended=()=>{
    offset=clip.duration;
    stop();
    if(comparing&&scene+1<cast[actor].lines.length){select(actor,scene+1,true,true);return;}
    comparing=false;
    updateButtons();
  };
  startTime=ctx.currentTime-offset;
  node.start(0,offset);
  updateButtons();
  tick();
}
function pause(){
  offset=now();
  comparing=false;
  stop();
}
$('play').onclick=()=>{
  if(node)return pause();
  if(!clip)return select(actor,scene,true);
  ctx.resume();
  start();
};
$('seek').oninput=()=>{
  if(!clip)return;
  const running=!!node;
  offset=Number($('seek').value)*clip.duration;
  stop();
  if(running)start();
};
$('compare').onclick=()=>{
  if(comparing){serial++;pause();}
  else select(actor,0,true,true);
};
window.addEventListener('blur',()=>{serial++;pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){serial++;pause();}});
window.addEventListener('pagehide',()=>{serial++;pause();});

async function select(n,s,play=false,sequence=false){
  $('manual').hidden=true;
  const request=++serial;
  comparing=sequence;
  offset=0;
  stop();
  actor=n;scene=s;
  const a=cast[n],{mood,zh:line,key:id}=current(),file=overrides.get(id);
  mark('cast',n);
  $('actor').innerHTML=portrait(n,mood);
  mouth=$('actor').querySelector(mood==='shock'?'.gasp':'.mouth');
  $('name').textContent=a.name;
  $('role').textContent=a.role;
  $('take').textContent=current().title;
  $('voices').textContent=current().delivery;
  if($('scenes').dataset.actor!==String(n)){
    $('scenes').dataset.actor=n;
    buttons('scenes',a.lines.map(l=>l.title),s,i=>select(n,i,true));
  }
  mark('scenes',s);
  $('line').replaceChildren(...Array.from(line,ch=>{
    const span=document.createElement('span');
    span.textContent=ch;
    return span;
  }));
  $('source').textContent=file?'本地录音 · '+file.name+'（仅本页）':'Qwen3-TTS · AI 合成配音';
  $('reset').hidden=!file;
  clip=null;
  drawWave();
  setMessage('正在载入…');
  try{
    ctx??=new AudioContext();
    if(play)ctx.resume();
    const response=file||await fetch('../sound/en/'+id+'.mp3');
    if(!file&&!response.ok)throw Error('missing');
    const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
    if(request!==serial)return;
    clip=buffer;
    cues=subtitleCues(buffer);
    drawWave();
    setMessage('');
    if(play)start();
  }catch{
    if(request!==serial)return;
    comparing=false;
    updateButtons();
    setMessage(file?'无法播放这段录音，请换用 MP3 或 WAV。':'音频未能加载，请点击播放重试。');
  }
}
$('load').onclick=() => {serial++;pause();$('file').click();};
$('file').onchange=()=>{
  const file=$('file').files[0];
  if(!file)return;
  $('file').value='';
  if(file.size>10*1024*1024)return setMessage('请选择 10 MB 以内的录音。');
  overrides.set(current().key,file);
  select(actor,scene,true);
};
$('reset').onclick=()=>{overrides.delete(current().key);select(actor,scene,true);};
buttons('cast',cast.map((a,i)=>portrait(i)+a.name),0,n=>select(n,0,true));
// A shared cue opens on its Chinese caption without starting audio.
function openCue(){
  const line=script[location.hash.slice(1)];
  if(!line?.key)return select(0,0);
  return select(line.n,cast[line.n].lines.indexOf(line));
}
window.addEventListener('hashchange',openCue);
await openCue();
