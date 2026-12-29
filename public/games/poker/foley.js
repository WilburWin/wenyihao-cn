import {samples} from './sound/samples.js';

const defaults={master:80,chips:100,cards:80,props:60,voices:50,hall:25,music:15,
  space:true,duck:true,night:false,peek:false,touch:false};
export const settings={...defaults};
try{Object.assign(settings,JSON.parse(localStorage.getItem('poker-mix')));}catch{}
const channels={master:'总音量',chips:'筹码',cards:'纸牌',props:'互动与提示',voices:'人物（英文配音）',hall:'环境',music:'爵士乐'};
const flags={space:'立体声场',duck:'自动压低配乐',night:'夜间柔和',peek:'按住才看底牌',touch:'触觉反馈'};
const $=s=>document.querySelector(s);
let enabled=true,ctx,low,compressor,mode='lobby',beat=0,nextBeat=0,lastTick=0;
const bus={},buffers={},pending={},last={},voices=new Set();
const foreground=()=>!document.hidden&&document.hasFocus();
const active=()=>ctx&&enabled&&foreground()&&ctx.state==='running';
const save=()=>localStorage.setItem('poker-mix',JSON.stringify(settings));
const gain=(node,v,time=.075)=>node.gain.setTargetAtTime(v,ctx.currentTime,time);
export function haptic(pattern){
  if(settings.touch&&!document.hidden&&navigator.userActivation?.hasBeenActive)navigator.vibrate?.(pattern);
}
function levels(){
  document.body.classList.toggle('conceal',settings.peek);
  if(!ctx)return;
  for(const key of Object.keys(channels)){
    let v=settings[key]/100;
    if(key==='music'&&speech?.src&&settings.duck)v*=.24;
    if(key==='music')v*=mode==='silence'||mode==='all'?0:mode==='large'?.28:1;
    if(key==='hall'&&mode==='silence')v=0;
    if(key==='master')v*=!enabled?0:settings.night?.52:1;
    bus[key].gain.cancelScheduledValues(ctx.currentTime);
    gain(bus[key],v,key==='master'?.015:.07);
  }
  low.frequency.setTargetAtTime(settings.night?3800:18000,ctx.currentTime,.08);
  compressor.threshold.value=settings.night?-28:-12;
}
function load(key){
  if(!pending[key])pending[key]=fetch(new URL('./sound/'+key+'.mp3',import.meta.url))
    .then(r=>{if(!r.ok)throw Error(key);return r.arrayBuffer();})
    .then(b=>ctx.decodeAudioData(b)).then(buffer=>buffers[key]=buffer)
    .catch(()=>{delete pending[key];return null;});
  return pending[key];
}
function activate(){
  if(!enabled||!window.AudioContext||!foreground())return;
  if(!ctx){
    ctx=new AudioContext();
    compressor=ctx.createDynamicsCompressor();compressor.ratio.value=5;
    low=ctx.createBiquadFilter();low.type='lowpass';
    for(const key of Object.keys(channels)){
      bus[key]=ctx.createGain();
      bus[key].connect(key==='master'?low:bus.master);
    }
    low.connect(compressor).connect(ctx.destination);levels();
    load('table');
    setInterval(score,105);
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{});
}
function track(src){
  voices.add(src);src.onended=()=>{voices.delete(src);src.disconnect();};
}
function hush(){
  stopSpeech();
  for(const src of voices)try{src.stop();}catch{}
  voices.clear();nextBeat=0;
}
function visibility(){
  if(!ctx)return;
  if(!foreground()){hush();ctx.suspend().catch(()=>{});}
  else activate();
}
// A single foreground dialogue slot. Modal > title sequence > table banter.
let speech=null;
export function stopSpeech(root){
  if(!speech||root&&speech.root!==root)return;
  const old=speech;
  speech=null;
  old.animation?.cancel();
  if(old.src){
    old.src.onended=null;
    old.src.stop();
    voices.delete(old.src);
    old.src.disconnect();
    levels();
  }
}
export async function speakClip(root,key,animate){
  const priority=root.id==='panel'?3:root.id==='bulletin'?2:1;
  if(!ctx||!enabled||!foreground()||!settings.voices||!settings.master||
    speech?.priority>priority||priority<3&&mode==='loan')return;
  stopSpeech();
  const ticket=speech={root,priority};
  const buf=await load('en/'+key);
  if(ticket!==speech)return;
  if(!buf||!active()||!root.isConnected||root.hidden||priority===3&&!root.open){
    speech=null;return;
  }
  const src=ticket.src=ctx.createBufferSource();
  src.buffer=buf;
  const pan=priority===1?-.22:0;
  route(src,'voices',pan,pan,buf.duration,1);
  src.onended=()=>{
    voices.delete(src);
    src.disconnect();
    if(ticket===speech){
      ticket.animation?.cancel();
      speech=null;
      levels();
    }
  };
  src.start();
  duck();
  ticket.animation=animate?.(buf);
}
function duck(){
  if(!settings.duck||['all','silence'].includes(mode))return;
  const v=settings.music/100*(mode==='large'?.28:1);
  const t=ctx.currentTime;
  bus.music.gain.cancelScheduledValues(t);
  gain(bus.music,v*.24,.045);
  if(!speech?.src)bus.music.gain.setTargetAtTime(v,t+.72,.32);
}
function route(src,key,a,b,duration,amp){
  const level=ctx.createGain();level.gain.value=amp;
  src.connect(level);
  if(settings.space&&ctx.createStereoPanner){
    const pan=ctx.createStereoPanner();
    pan.pan.setValueAtTime(a*.85,ctx.currentTime);
    pan.pan.linearRampToValueAtTime(b*.85,ctx.currentTime+Math.min(.58,duration));
    level.connect(pan).connect(bus[key]);
  }else level.connect(bus[key]);
  track(src);return level;
}
function take(key,group,a,b,amp,rate=1){
  const bank=samples[key];if(!bank||!settings[group]||!settings.master)return;
  let n=Math.floor(Math.random()*bank.length);
  if(n===last[key])n=(n+1)%bank.length;
  last[key]=n;
  const [file,start,len]=bank[n],now=performance.now();
  function emit(buf){
    if(!active()||voices.size>=48||performance.now()-now>450)return;
    if(!buf){tone(0,group==='chips'?1740:590,.085,.025,group);return;}
    if(group==='voices'||group==='props'&&amp>.65)duck();
    const src=ctx.createBufferSource();src.buffer=buf;
    const speed=rate*(.966+Math.random()*.068);
    src.playbackRate.value=speed;
    const d=len/speed,vol=route(src,group,a,b,d,amp*.35);
    if(d>.6){
      const t=ctx.currentTime;
      vol.gain.setValueAtTime(amp*.35,t+d*.75);vol.gain.linearRampToValueAtTime(0,t+d-.01);
    }
    src.start(ctx.currentTime,start,len);
  }
  if(buffers[file])emit(buffers[file]);else load(file).then(emit);
}
// Original electric-piano chords, walking bass, brushed offbeats and muted brass.
function tone(delay,hz,dur,amp,group='music',shape='sine',glide=hz){
  if(!active()||!settings[group]||voices.size>50)return;
  const t=ctx.currentTime+delay,src=ctx.createOscillator();
  src.type=shape;src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(glide,t+dur);
  const env=route(src,group,-.06,.06,dur,0);
  env.gain.setValueAtTime(.0001,t);env.gain.linearRampToValueAtTime(amp,t+.014);
  env.gain.exponentialRampToValueAtTime(.0001,t+dur);
  src.start(t);src.stop(t+dur);
}
const hz=n=>440*2**((n-69)/12);
const changes=[[38,53,60,64,69],[43,53,59,64,68],[36,52,59,62,67],[41,52,57,60,67],
  [35,53,57,62,65],[40,50,56,60,67],[33,48,55,59,64],[45,49,55,60,65]];
const arrangements={lobby:[78,0,4],waiting:[72,2,0],table:[82,0,0],large:[64,4,-2],
  duel:[98,4,2],loan:[101,5,-3],finished:[72,2,5],result:[92,6,0]};
function score(){
  if(!active()||mode==='silence'||ctx.currentTime+.15<nextBeat)return;
  const [tempo,offset,transpose]=arrangements[mode]||[78,0,0];
  const d=60/tempo,t=Math.max(0,nextBeat-ctx.currentTime);
  nextBeat=ctx.currentTime+t+d;
  if(mode==='all'){play('pulse');return;}
  const bar=Math.floor(beat/4),j=beat++%4,chord=changes[(bar+offset)%8];
  if(beat%16===6)play('crowd',-.4,.5,.13);
  if(!settings.music)return;
  tone(t,hz(chord[0]+transpose+[0,7,12,7][j]),d*1.12,.31);
  if(j===0||j===2&&bar%2===0)for(const [k,note] of chord.slice(1).entries()){
    const f=hz(note+transpose);
    tone(t+k*.013+(j?d*.62:0),f,d*2,.076);
    tone(t+k*.013+(j?d*.62:0),f*2.002,d*.8,.019,'music','triangle');
  }
  if(j===1||j===3){
    tone(t+d*.66,hz(chord[2+bar%3]+12+transpose),d*.64,.062,'music','triangle');
    if(buffers.table)take(mode==='loan'?'stack':'tick','music',-.3,.3,.15,.73);
  }
}
export function scene(s){
  const next=typeof s==='string'?s:!s?'lobby':!s.hand?'waiting':s.stage==='finished'?'finished':
    s.awards.length?'result':s.players.some(p=>!p.stack&&!p.fold&&p.cards.length)?'all':
    s.pot>=15000?'large':s.players.filter(p=>!p.fold&&p.cards.length).length===2?'duel':'table';
  if(mode===next)return;
  if(next==='silence'||next==='all')beat=0;
  mode=next;nextBeat=0;levels();
  if(next==='lobby')hush();
  if(next==='loan')play('roll');
  if(next==='finished')play('clap');
}
const channel={
  chips:'push clack lay stack heap grab plink roll',cards:'slide fan shuffle place shove pull tear',
  voices:'evil hey gasp laugh question',hall:'crowd clap'
};
const fanfares=[[60,67],[60,64,67],[60,64,62,69],[60,64,67,72],[60,62,64,65,67],
  [60,67,71,76],[55,59,62,65,72],[48,60,67,72],[55,60,64,67,71,76],[48,55,60,64,67,72,79]];
export function play(kind,a=0,b=a,amp=1){
  if(!active())return;
  if(kind==='tick'){
    if(performance.now()-lastTick<70)return;
    lastTick=performance.now();
  }
  if(kind.startsWith('win')){
    duck();
    const n=Number(kind.slice(3));
    fanfares[n].forEach((v,i)=>{
      tone(i*.095,hz(v),.59,.11,'props','triangle');
      tone(i*.095,hz(v)*1.997,.29,.023,'props','sawtooth');
    });
    if(n>=6)play('clap');return;
  }
  if(kind==='bust'){tone(0,196,.4,.08,'props','triangle',158);tone(.32,155,.86,.13,'props','triangle',78);return;}
  if(kind==='pulse'){tone(0,81,.34,.18,'hall','sine',47);tone(.19,74,.27,.16,'hall','sine',43);return;}
  if(kind==='metal'||kind==='slam'){duck();tone(0,115,.46,.22,'props','sine',45);play('thud',a);kind='bong';}
  if(kind==='bell'){play('plink',a,b,.68);kind='bing';}
  if(kind==='stamp'){play('switch',a);kind='thud';}
  const group=Object.keys(channel).find(k=>channel[k].split(' ').includes(kind))||'props';
  take(kind,group,a,b,amp,kind==='crowd'?.86:1);
}
export function mixer(dialog,reset){
  enabled=localStorage.getItem('poker-audio')!=='off';
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('blur',()=>{hush();ctx?.suspend().catch(()=>{});});
  window.addEventListener('focus',visibility);
  window.addEventListener('pagehide',hush);
  const icon=$('#audio');
  const label=()=>{
    icon.querySelector('use').setAttribute('href',enabled?'#sound':'#muted');
    icon.title='声音与动效';icon.setAttribute('aria-label',enabled?'静音':'开启声音');
  };
  function toggle(){
    enabled=!enabled;localStorage.setItem('poker-audio',enabled?'on':'off');label();
    if(enabled)activate();else hush();
    levels();play('toggle');
  }
  label();icon.onclick=toggle;
  document.addEventListener('pointerdown',e=>{
    activate();
    const btn=e.target.closest('button:not(:disabled)');
    if(btn&&btn.id!=='audio'){
      const k=btn.matches('.close')?'close':btn.matches('.tabs button,[data-book]')?'scroll':
        btn.matches('.pledge')?'scratch':btn.matches('.primary')?'select':'click';
      play(k,0,0,.41);
      if(btn.matches('#commit,#confirm'))haptic(14);
    }
  },{passive:true});
  document.addEventListener('keydown',activate);
  function open(){
    dialog('声音与动效','<small>角色对白为 AI 合成英文配音，字幕为中文。</small><div class="mix">'+Object.entries(channels).map(([k,v])=>
      '<label>'+v+'<input type="range" min="0" max="100" data-volume="'+k+'" value="'+settings[k]+'"><output>'+settings[k]+'%</output></label>').join('')+
      '</div><div class="mixFlags">'+Object.entries(flags).map(([k,v])=>'<button data-flag="'+k+'" aria-pressed="'+settings[k]+'">'+v+'</button>').join('')+
      '<button id="simple" aria-pressed="'+document.body.classList.contains('quiet')+'">精简动效</button></div>'+
      '<button class="primary" id="mixMute">'+(enabled?'全部静音':'开启声音')+'</button>','mixer');
    for(const el of document.querySelectorAll('[data-volume]')){
      const k=el.dataset.volume;
      el.oninput=()=>{settings[k]=+el.value;el.nextElementSibling.value=el.value+'%';levels();save();};
      el.onchange=()=>play(({cards:'slide',chips:'stack',props:'bing',voices:'click',hall:'clap',master:'clack'})[k]||'click');
    }
    for(const el of document.querySelectorAll('[data-flag]'))el.onclick=()=>{
      const k=el.dataset.flag;settings[k]=!settings[k];save();levels();el.setAttribute('aria-pressed',settings[k]);haptic(9);
    };
    $('#simple').onclick=()=>{
      const on=document.body.classList.toggle('quiet');
      localStorage.setItem('poker-quiet',on?'yes':'no');$('#simple').setAttribute('aria-pressed',on);reset();
    };
    $('#mixMute').onclick=()=>{toggle();open();};
  }
  icon.oncontextmenu=e=>{e.preventDefault();open();};
  const btn=document.createElement('button');btn.id='mixBtn';btn.className='icon';btn.setAttribute('aria-label','声音与动效');btn.title='声音与动效';
  btn.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 7h4m4 0h8M4 17h8m4 0h4"/><circle cx="10" cy="7" r="2.4"/><circle cx="14" cy="17" r="2.4"/></svg>';
  icon.after(btn);btn.onclick=open;
}
