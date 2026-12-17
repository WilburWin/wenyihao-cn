'use strict';
// 山月: the approved half-speed timing is baked into the visual timeline only.
function createGoMotion(board, cells, playPoint, primeAudio, tap) {
  const impact = 230, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Map(), timers = new Set(), ghosts = new Map();
  let prior, lastStone, turn, drag, preview;
  const key = (x,y) => y*19+x;
  function locate(node,x,y) {
    node.style.left = `${5+x*5}%`;
    node.style.top = `${5+y*5}%`;
  }
  function later(fn,delay) {
    const id=setTimeout(()=>{ timers.delete(id); fn(); },delay);
    timers.add(id);
  }
  function animate(node,frames,options,remove=false) {
    const animation=node.animate(frames,options);
    const cleanup=()=>{
      animations.delete(animation);
      if(remove) node.remove();
      if(ghosts.get(node.dataset.point)===node) ghosts.delete(node.dataset.point);
    };
    animations.set(animation,cleanup);
    animation.onfinish=animation.oncancel=cleanup;
  }
  function clearPreview() { preview?.remove(); preview=null; }
  function stop() {
    for(const id of timers) clearTimeout(id);
    timers.clear();
    for(const [animation,cleanup] of animations) { animation.cancel(); cleanup(); }
    ghosts.clear();
    board.querySelectorAll('.hint-ring').forEach(el=>el.remove());
    clearPreview(); drag=null;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  reduced.addEventListener?.('change',stop);

  function drop(stone,x,y,color,removed) {
    if(document.hidden)return;
    if(reduced.matches||!stone.animate){ tap(color); return; }
    const shadow=getComputedStyle(stone).boxShadow;
    animate(stone,[
      {transform:'translateY(-30%) scale(1.095)',boxShadow:'1px 9px 10px #35170578',easing:'cubic-bezier(.45,0,.8,.5)'},
      {transform:'translateY(0) scale(1.005,.984)',boxShadow:shadow,offset:.52,easing:'ease-out'},
      {transform:'translateY(-3%) scale(1.006)',boxShadow:shadow,offset:.705},
      {transform:'none',boxShadow:shadow}
    ],{duration:440});
    later(()=>{
      tap(color);
      const ring=document.createElement('i');
      ring.className='moon-halo';locate(ring,x,y);board.append(ring);
      animate(ring,[{transform:'scale(.88)',opacity:.92},{transform:'scale(1.53)',opacity:0}],
        {duration:720,easing:'ease-in-out',fill:'both'},true);
    },impact);
    if(!removed.length)return;
    const distance=p=>Math.hypot(p.x-x,p.y-y);
    removed.sort((a,b)=>distance(a)-distance(b)).slice(0,40).forEach((p,i)=>{
      const ghost=p.node, delay=impact+110+Math.min(470,i*60);
      ghost.classList.remove('last');ghost.classList.add('moon-lift');
      ghost.dataset.point=key(p.x,p.y);ghosts.set(ghost.dataset.point,ghost);
      locate(ghost,p.x,p.y);board.append(ghost);
      animate(ghost,[{transform:'none',opacity:1},
        {transform:'translateY(-22%) scale(1.08)',opacity:1,boxShadow:'1px 7px 8px #53301680',offset:.34},
        {transform:'translate(68%,-115%) scale(.57)',opacity:0}],
        {duration:690,delay,easing:'ease-in-out',fill:'both'},true);
      if(i<3)later(()=>tap(3-color,true),delay+200);
    });
    const count=document.getElementById(color===1?'blackCaptures':'whiteCaptures');
    animate(count,[{transform:'none'},{transform:'scale(1.28)',color:'#ffeaab'},{transform:'none'}],
      {duration:600,delay:impact+280});
    const plus=document.createElement('i');plus.className='moon-plus';plus.textContent='+'+removed.length;
    count.parentElement.append(plus);
    animate(plus,[{opacity:0,transform:'translateY(0)'},{opacity:1,offset:.3},{opacity:0,transform:'translateY(-36px)'}],
      {duration:1080,delay:impact+260,easing:'ease-in-out',fill:'both'},true);
  }

  // Only committed moves animate. A lobby, a poll and a reloaded snapshot are not moves.
  function update(state,canPlay,move) {
    const next=state.board, removed=[];
    if(!canPlay||turn!==state.turn){clearPreview();drag=null}
    turn=state.turn;
    board.classList.toggle('playable',canPlay);
    let added=null;
    for(let y=0;y<19;y++)for(let x=0;x<19;x++){
      const cell=cells[y][x], color=next[y][x],disabled=!canPlay||!!color;
      if(cell.disabled!==disabled)cell.disabled=disabled;
      if(color===(prior?.[y][x]??0))continue;
      if(cell.firstElementChild){
        removed.push({x,y,node:cell.firstElementChild});
        cell.firstElementChild.remove();
      }
      if(!color)continue;
      const point=String(key(x,y));
      ghosts.get(point)?.remove();ghosts.delete(point);
      const node=document.createElement('i');
      node.className='stone-piece '+(color===1?'black':'white');
      node.style.setProperty('--grain',`${(key(x,y)*53)%140}deg`);
      cell.append(node);
      if(state.last?.x===x&&state.last?.y===y)added={node,x,y,color};
    }
    prior=next;
    const last=state.last&&cells[state.last.y]?.[state.last.x]?.firstElementChild;
    if(last!==lastStone){lastStone?.classList.remove('last');last?.classList.add('last');lastStone=last}
    if(move&&added)drop(added.node,added.x,added.y,added.color,removed);
  }

  function point(event) {
    const r=board.getBoundingClientRect();
    const x=Math.round(20*(event.clientX-r.left)/r.width)-1;
    const y=Math.round(20*(event.clientY-r.top)/r.height)-1;
    return cells[y]?.[x]&&!cells[y][x].disabled?{x,y}:null;
  }
  function guide(event) {
    const p=point(event);
    if(!p){clearPreview();return}
    if(!preview){
      preview=document.createElement('i');
      preview.className='stone-piece moon-preview '+(turn===1?'black':'white');
      board.append(preview);
    }
    locate(preview,p.x,p.y);
  }
  board.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||!point(event))return;
    primeAudio();guide(event);
    if(event.pointerType==='mouse')return;
    drag=event.pointerId;board.setPointerCapture(drag);
  });
  board.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse'||drag===event.pointerId)guide(event);
  });
  board.addEventListener('pointerleave',clearPreview);
  board.addEventListener('lostpointercapture',()=>{drag=null;clearPreview()});
  board.addEventListener('pointerup',event=>{
    if(drag!==event.pointerId)return;
    const p=point(event);drag=null;clearPreview();
    if(p)playPoint(p.x,p.y);
  });
  // Captured touch/pen pointers target the board on release. Keep native keyboard clicks.
  board.addEventListener('click',event=>{
    if(event.detail&&['touch','pen'].includes(event.pointerType))event.stopPropagation();
  },true);
  for(let i=0;i<14;i++){
    const mote=document.createElement('i');mote.className='moon-dust';
    mote.style.cssText=`left:${Math.random()*100}%;top:${Math.random()*100}%;animation-delay:-${Math.random()*10}s`;
    document.querySelector('.scene-grain').append(mote);
  }
  return {update,stop};
}
