// Durations are wall-clock ms, tuned at the table's 0.75 pace.
// Nothing here schedules a game action or looks beyond the public snapshot.
export const pace={button:1,prop:1,deal:.8,card:.75,chip:.75,all:.65,win:.65,actor:.85,badge:.75};
export const ms=(kind,base)=>Math.round(base/pace[kind]);
export function dealOrder(players,dealer){
  const order=players.map((_,j)=>(dealer+j+1)%players.length);
  return [0,1,2].flatMap(round=>order.filter(i=>players[i].cards.length>round).map(i=>[i,round]));
}
export function payouts(awards){
  // Server order already encodes distance from the dealer for odd chips.
  return awards.flatMap(({amount,winners},pool)=>winners.map((i,k)=>({
    pool,i,value:Math.floor(amount/winners.length)+Number(k<amount%winners.length)
  })));
}
export function suspense(old){
  return old?.board.length===4&&(old.stage==='runout'||old.pot>=15000||
    old.players.filter(p=>p.cards.length&&!p.fold).length===2);
}
export const patterns={
  高牌:[0,55,85,110,140],一对:[0,0,110,145,180],两对:[0,0,150,150,225],
  三条:[0,0,0,135,170],顺子:[260,195,130,65,0],同花:[0,80,160,80,0],
  葫芦:[0,0,0,190,190],四条:[40,40,40,40,235],同花顺:[0,70,140,210,280],皇家同花顺:[320,220,140,65,0]
};
export function wagerTime(value,big,all,blind){
  return all?ms('all',780):ms('chip',blind?263:value>big?525:338);
}

// Bake the small lateral impacts into compositor frames, not a perpetual
// animation loop. Moving stacks have mass; the last stretch settles them
// back on exact rack anchors so the renderer never invents or loses a chip.
export function contacts(routes,width,flight,gap){
  const step=16,paths=routes.map(()=>[]);
  const bodies=routes.map(({a,b,mass},k)=>({
    a,b,mass,start:k*gap,x:a.x,y:a.y,u:0,v:0,vx:0,vy:0
  }));
  let impact=0,strongest=0;
  for(let t=0;t<=flight+gap*(routes.length-1);t+=step){
    const live=[];
    for(const p of bodies){
      const f=(t-p.start)/flight;
      if(f<.03||f>.96)continue;
      const curve=1-(1-f)**2*(1+f);
      p.vx=p.vx*.74-p.u*.18;p.vy=p.vy*.74-p.v*.18;
      p.u+=p.vx;p.v+=p.vy;
      const x=p.a.x+(p.b.x-p.a.x)*curve+p.u,y=p.a.y+(p.b.y-p.a.y)*curve+p.v;
      p.speedX=x-p.x;p.speedY=y-p.y;p.x=x;p.y=y;p.f=f;
      live.push(p);
    }
    for(let i=0;i<live.length;i++)for(let j=0;j<i;j++){
      const a=live[i],b=live[j],dx=b.x-a.x,dy=b.y-a.y;
      const d=Math.hypot(dx,dy),limit=width*.76;
      if(d>=limit||d<.01||a.f>.83||b.f>.83)continue;
      const nx=dx/d,ny=dy/d;
      const approach=(a.speedX-b.speedX)*nx+(a.speedY-b.speedY)*ny;
      if(approach<=0)continue;
      const impulse=Math.min(width*.16,1.3*approach/(1/a.mass+1/b.mass));
      if(impulse>strongest){impact=t;strongest=impulse;}
      a.vx-=nx*impulse/a.mass;a.vy-=ny*impulse/a.mass;
      b.vx+=nx*impulse/b.mass;b.vy+=ny*impulse/b.mass;
    }
    if(t%(step*2))continue;
    bodies.forEach((p,k)=>{
      const f=(t-p.start)/flight;
      if(f<=.03||f>=.96)return;
      const inertia=f>.72?Math.sin((f-.72)*Math.PI/.28)*Math.min(width*.12,4):0;
      const dx=p.a.x-p.b.x,dy=p.a.y-p.b.y,dist=Math.hypot(dx,dy)||1;
      paths[k].push({offset:f,x:p.x-p.b.x-inertia*dx/dist,y:p.y-p.b.y-inertia*dy/dist,
        spin:(1-f)*Math.cos(f*5)+p.vx/width});
    });
  }
  return {paths,impact};
}
