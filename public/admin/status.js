const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const paths={grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',map:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',key:'M14 14a6 6 0 1 0-4-4L2 18v4h4v-3h3v-2zM16 8h.1',chat:'M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2M8 9h8M8 13h5',plus:'M12 4v16M4 12h16',refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m0 14v3m-6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',ram:'M2 6h20v12H2zM6 10v3m4-3v3m4-3v3m4-3v3M5 18v2m4-2v2m6-2v2m4-2v2',disk:'M2 14l3-9h14l3 9v5H2zM2 14h20M6 16.5h.1m3 0h.1',game:'M9 7h6c3-2 5-1 6 4 3 12-2 10-6 5H9c-4 5-9 7-6-5 1-5 3-6 6-4M6 12h4m-2-2v4m8-1h.1m2-2h.1',arrow:'M5 12h14m-5-5 5 5-5 5',close:'M6 6l12 12M6 18 18 6',copy:'M9 9h12v12H9zM5 15H3V3h12v2'};
const icon=k=>`<svg class="icon" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`;
all('[data-icon]').forEach(n=>n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon)));
for(let i=0;i<40;i++)$('#stars').insertAdjacentHTML('beforeend',`<i style="left:${Math.random()*90}%;top:${Math.random()*42}%;animation-delay:-${Math.random()*10}s"></i>`);
function line(pts){return pts.map(([x,y],i)=>{if(i===0)return `M${x},${y}`;const [a,b]=pts[i-1],dx=(x-a)*.39;return `C${a+dx},${b} ${x-dx},${y} ${x},${y}`}).join('')}
function area(id,d,color,base){return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity=".012"/></linearGradient></defs><path d="${d}${base}Z" fill="url(#${id})"/><path d="${d}" stroke="${color}" stroke-width="2.2" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>`}
const valid=Number.isFinite;
const formatTime=(at,seconds=false)=>new Date(at).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,hour:'2-digit',minute:'2-digit',...(seconds?{second:'2-digit'}:{})});
function bytes(n){
  if(!valid(n))return '—';
  const i=n>=1e9?3:n>=1e6?2:n>=1000?1:0;
  return (n/1000**i).toFixed([0,1,1,2][i])+' '+['B','KB','MB','GB'][i];
}
const rate=n=>valid(n)?bytes(n)+'/s':'—';
const usage=(used,total)=>valid(used)&&total>0?Math.min(100,used*100/total):null;
const percent=n=>valid(n)?n.toFixed(1):'—';
const plot=$('#plot');
let samples=[],minutes=60,snapshot=null,visits=[],busy=false;
function stats(){
  const s=snapshot||{},g=s.game||{};
  const info=[
    ['cpu','处理器',s.cpuPercent,'%','CPU 使用率','#367bf3'],
    ['memory','内存',usage(s.memoryUsed,s.memoryTotal),'%',`${bytes(s.memoryUsed)} / ${bytes(s.memoryTotal)}`,'#8162df'],
    ['disk','磁盘',usage(s.diskUsed,s.diskTotal),'%',`${bytes(s.diskUsed)} / ${bytes(s.diskTotal)}`,'#10a793'],
    ['connections','游戏服务',g.online?g.connections:null,'连接',!snapshot?'等待采样':g.online?`${valid(g.rooms)?g.rooms:'—'} 个房间`:'服务暂不可达','#e98d31']
  ];
  $('#stats').innerHTML=info.map(([key,name,value,unit,note,color])=>{
    const values=samples.slice(-20).map(row=>row[key]).filter(valid);
    const min=Math.min(...values),max=Math.max(...values);
    const spark=values.length>1?area(key,line(values.map((v,i)=>[108*i/(values.length-1),max===min?27:42-35*(v-min)/(max-min)])),color,'V48H0'):'';
    const number=valid(value)?(unit==='%'?percent(value):value):'—';
    return `<section class="card stat" style="--c:${color}"><div class="label"><span>${icon(({memory:'ram',connections:'game'})[key]||key)}</span>${name}</div><strong class="${String(number).length>4?'long':''}">${number}<em>${unit}</em></strong><small>${note}</small><svg aria-hidden="true" class="spark" viewBox="0 0 108 48" preserveAspectRatio="none">${spark}</svg></section>`;
  }).join('');
}
function draw(){
  const w=plot.clientWidth,h=plot.clientHeight;if(!w)return;
  const end=Date.parse(snapshot?.updatedAt),start=end-minutes*60000;
  const points=samples.filter(p=>valid(p.out)&&p.time>=start&&p.time<=end);
  const values=points.map(p=>p.out),max=values.length?Math.max(...values):null;
  $('#instant').textContent=rate(snapshot?.traffic?.outBytesPerSecond);
  $('#peak').textContent=rate(max);
  $('#avg').textContent=rate(values.reduce((a,b)=>a+b,0)/values.length);
  plot.onpointermove=plot.onblur=plot.onpointerleave=plot.onkeydown=null;
  $('#unit').textContent='';
  if(points.length<2){plot.textContent='等待更多速率采样';return;}
  const scale=max>=1e6?1e6:max>=1000?1000:1;
  $('#unit').textContent=scale===1e6?'MB/s':scale===1000?'KB/s':'B/s';
  const inc=Math.max(.1,Math.ceil(max/scale*2.5)/10),top=inc*4;
  const left=40,right=w-18,base=h-24,steps=w<450||minutes===15?3:6;
  const x=t=>left+(right-left)*(t-start)/(end-start),y=v=>base-v/scale*(base-6)/top;
  const rows=Array.from({length:5},(_,i)=>{
    const v=i*inc,pos=y(v*scale);
    return `<path d="M${left} ${pos}H${right}" stroke="#dfe7f3" stroke-dasharray="3 4"/><text x="0" y="${pos+4}">${+v.toFixed(1)}</text>`;
  });
  const ticks=Array.from({length:steps+1},(_,i)=>{
    const t=start+(end-start)*i/steps;
    return `<text text-anchor="middle" x="${x(t)}" y="${h-3}">${formatTime(t)}</text>`;
  });
  // Do not connect points across a monitoring outage.
  const segments=[];
  for(const p of points){if(!segments.length||p.time-segments.at(-1).at(-1).time>180000)segments.push([]);segments.at(-1).push(p);}
  const curves=segments.map((group,i)=>group.length===1?`<circle fill="#397bf1" cx="${x(group[0].time)}" cy="${y(group[0].out)}" r="2"/>`:area('traffic'+i,line(group.map(p=>[x(p.time),y(p.out)])),'#397bf1',`V${base}H${x(group[0].time)}`));
  plot.innerHTML=`<svg viewBox="0 0 ${w} ${h}">${rows.join('')}${ticks.join('')}${curves.join('')}<path id="guide" stroke="#739ee9" stroke-dasharray="4 4"/><circle id="dot" r="4" fill="#3374ef" stroke="white" stroke-width="2"/></svg><div class="tooltip" hidden></div>`;
  const tip=$('.tooltip');let cursor=points.length-1;
  function show(i,hide=false){
    cursor=Math.max(0,Math.min(points.length-1,i));const p=points[cursor],px=x(p.time),py=y(p.out);
    $('#guide').setAttribute('d',hide?'':`M${px} 0 V${base}`);$('#dot').setAttribute('cx',px);$('#dot').setAttribute('cy',py);
    tip.hidden=hide;tip.textContent=formatTime(p.time,true)+' · '+rate(p.out);
    tip.style.left=Math.min(w-72,Math.max(72,px))+'px';tip.style.top=(py>42?py-41:py+12)+'px';
  }
  plot.onpointermove=e=>{const px=e.clientX-plot.getBoundingClientRect().left;show(points.reduce((i,p,j)=>Math.abs(x(p.time)-px)<Math.abs(x(points[i].time)-px)?j:i,0));};
  plot.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();show(cursor+(e.key==='ArrowRight'?1:-1));}};
  plot.onpointerleave=plot.onblur=()=>show(points.length-1,true);plot.onblur();
}
new ResizeObserver(draw).observe(plot);
for(const b of all('#ranges button'))b.onclick=()=>{minutes=Number(b.dataset.min);$('#ranges .selected').classList.remove('selected');b.classList.add('selected');draw();};
function quota(t={}){
  const {monthlyBytes:used,budgetBytes:limit}=t;
  const ratio=valid(used)&&limit>0?100*used/limit:null;
  $('#month').textContent=t.month?t.month.replace('-',' 年 ')+' 月':'—';
  $('#arc').setAttribute('stroke-dasharray',`${Math.min(100,ratio||0)} 100`);
  $('#arc').style.visibility=ratio?'visible':'hidden';
  $('#arc').setAttribute('stroke',t.protected?'#d74356':ratio>=80?'#e98d31':'#3877ee');
  $('.dial strong').textContent=ratio===null?'—':Math.round(ratio)+'%';
  const amounts=[used,ratio===null?null:Math.max(0,limit-used),limit];
  all('.legend b').forEach((n,i)=>n.textContent=bytes(amounts[i]));
  $('.quota-foot b').textContent=bytes(t.dailyBytes);
  $('#coverage').textContent=t.coverageStartedAt?'统计起始：'+new Date(t.coverageStartedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+'（北京时间）':'';
  return t.protected?'已启用流量保护，公开网站响应受限。':ratio>=80?'本月出站流量已达到额度的 80% 以上。':'';
}
function table(node,rows){
  const table=document.createElement('table');
  table.innerHTML='<thead><tr><th>网络地址</th><th>城市 / 地区</th><th>记录次数</th></tr></thead><tbody></tbody>';
  const body=table.tBodies[0];
  for(const row of rows){const tr=body.insertRow();for(const v of [row.ip,[row.city,row.country].filter(Boolean).join(' · ')||'—',row.visits])tr.insertCell().textContent=v;}
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=3;cell.textContent=visits.length?'没有匹配的访问记录':'暂无访问记录';}
  node.replaceChildren(table);
}
function search(){const q=$('#search').value.trim().toLowerCase();table($('#all'),visits.filter(r=>[r.ip,r.city,r.country].join(' ').toLowerCase().includes(q)));}
$('#search').oninput=search;
function state(label,warn=true){$('#state').textContent=label;$('.status').classList.toggle('warn',warn);}
function render(data){
  snapshot=data.snapshot;samples=(data.history||[]).map(p=>({...p,time:Date.parse(p.at)})).filter(p=>valid(p.time));
  const warn=quota(snapshot?.traffic),hours=Math.floor(snapshot?.uptimeSeconds/3600);
  $('#alert').hidden=!warn;$('#alert').textContent=warn;
  if(!snapshot)state('等待接入');else if(data.stale)state('采样延迟');else if(snapshot.traffic.protected)state('流量保护');else state('运行正常',false);
  $('#uptime').textContent=valid(snapshot?.uptimeSeconds)?`已运行 ${hours>=24?Math.floor(hours/24)+' 天 ':''}${hours%24} 小时`:'运行时长未知';
  $('#stamp').textContent=snapshot?(data.stale?new Date(snapshot.updatedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'})+' ':'')+formatTime(snapshot.updatedAt,true)+' 更新':'等待采样';
  stats();draw();
  const v=data.visitors||{};visits=v.rows||[];
  $('#total').textContent=`${v.observations??0} 条记录 · ${v.networks??0} 个网络`;
  table($('#recent'),visits.slice(0,4));search();
}
async function refresh(){
  if(document.hidden||busy)return;
  busy=true;$('#refresh').classList.add('spin');
  try{
    const response=await fetch('/api/status',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error();render(await response.json());
  }catch{state('读取失败');$('#alert').hidden=false;$('#alert').textContent='暂时无法读取监控数据。'+(snapshot?'当前显示上次采样。':'')+'请稍后刷新。';}
  finally{busy=false;$('#refresh').classList.remove('spin');}
}
$('#refresh').onclick=refresh;
function autoRefresh(){if($('#auto').checked)refresh();}
setInterval(autoRefresh,60000);document.addEventListener('visibilitychange',autoRefresh);
stats();refresh();

// The independent read-only site serves only the dashboard assets.
const readonly=location.hostname==='status.wenyihao.cn';
const dialog=$('#issue');
function route(){
  const target=all('.page').find(n=>'#'+n.id===location.hash&&(!readonly||['overview','visits'].includes(n.id)))||$('#overview');
  if(dialog.open)dialog.close();
  if(!readonly&&target.id!=='feedback'&&!$('#feedback').hidden)$('#feedback-admin-logout')?.click();
  all('.page').forEach(n=>n.hidden=n!==target);
  for(const n of all('nav a')){
    const active=n.hash==='#'+target.id;n.classList.toggle('active',active);
    if(active)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);draw();
}
if(readonly){$('#friends').remove();$('#feedback').remove();all('[data-private]').forEach(n=>n.remove());}
else{
  try{
    const manager=$('#manager');
    await import('/admin/friends/friends.js?v=moon1');
    $('#manage-friends').hidden=$('.actions').hidden=false;
    $('#new-code').onclick=()=>{
      dialog.append(manager);$('#dismiss').hidden=false;$('#friend-title').textContent='生成朋友访问码';
      dialog.showModal();dialog.scrollTop=0;
      ($('#password').disabled?$('#presets button[aria-pressed=true]'):$('#password')).focus();
    };
    $('#dismiss').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      $('#friend-home').append(manager);$('#dismiss').hidden=true;$('#friend-title').textContent='朋友访问码';
      $('#password').value='';
    };
  }catch{ $('#friends').textContent='访问码管理加载失败，请刷新重试。';$('#manage-friends').hidden=false; }
  try{await import('/tools/feedback-admin.js');}
  catch{$('#feedback').textContent='反馈管理加载失败，请刷新重试。';}
  $('a[href="#feedback"]').hidden=false;
}
window.addEventListener('hashchange',route);route();
