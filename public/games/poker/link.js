// A room number pins its backend for every guest and every reconnect.
export function route(location,code,fallback=false){
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  const ecs=code?code.startsWith('0'):!fallback&&(
    location.origin==='https://wenyihao.cn'||local&&new URLSearchParams(location.search).has('ecs'));
  const room=code||(ecs?'0'+String(Math.floor(Math.random()*100000)).padStart(5,'0'):
    String(100000+Math.floor(Math.random()*900000)));
  const url=ecs?(local?'ws://127.0.0.1:8788':'wss://game.wenyihao.cn')+'/realtime/poker/'+room:
    (location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/poker/'+room;
  return {room,url,ecs,label:local?(ecs?'本地直连':'本地'):(ecs?'阿里云':'Cloudflare')};
}

// Exactly one ping in flight; never count time spent suspended as network delay.
export function monitor(ws,label,el){
  let sent=null;
  const paint=(value,quality='')=>{
    el.hidden=false;el.dataset.quality=quality;
    el.textContent=label+' · '+value;
  };
  function probe(){
    if(ws.readyState!==1||document.hidden)return;
    if(sent!==null){
      if(performance.now()-sent>12000)ws.close(4000,'heartbeat');
      return;
    }
    sent=performance.now();
    ws.send('{"type":"ping"}');
  }
  function visibility(){
    sent=null;
    if(!document.hidden)probe();
  }
  paint('测速中');
  const timer=setInterval(probe,5000);
  document.addEventListener('visibilitychange',visibility);
  const stop=()=>{
    clearInterval(timer);
    document.removeEventListener('visibilitychange',visibility);
  };
  ws.addEventListener('close',stop,{once:true});
  probe();
  return ()=>{
    if(sent===null)return;
    const ms=Math.max(1,Math.round(performance.now()-sent));
    sent=null;
    paint(ms+' ms',ms<100?'fast':ms<220?'fair':'slow');
  };
}
