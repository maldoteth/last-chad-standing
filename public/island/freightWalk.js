// Test the whole segment so even a thin liner between two gloves
// stops contact. The separating axes are X, Z and the segment normal.
function blocked(walls,a,b,pad){
  const dx=b.x-a.x,dz=b.z-a.z
  const ax=Math.abs(dx),az=Math.abs(dz)
  const normalPad=pad*Math.hypot(ax,az)
  for(const wall of walls){
    const x=wall.x-a.x,z=wall.z-a.z,w=wall.w+pad,d=wall.d+pad
    if(Math.abs(x-.5*dx)>.5*ax+w||Math.abs(z-.5*dz)>.5*az+d)continue
    // At a rounded corner the fighter can stand inside the padded
    // square. Use the actual radius along the normal and at each end
    // so a fighter brushing the corner can still turn away from it.
    if(Math.abs(x*dz-z*dx)>wall.w*az+wall.d*ax+normalPad)continue
    if(outsideCorner(x,z,dx,dz,wall,pad)||outsideCorner(x-dx,z-dz,-dx,-dz,wall,pad))continue
    return true
  }
  return false
}
function outsideCorner(x,z,dx,dz,wall,pad){
  const u=Math.abs(x)-wall.w,v=Math.abs(z)-wall.d
  if(u<=0||v<=0||u*u+v*v<=pad*pad)return false
  return Math.sign(x)*u*dx+Math.sign(z)*v*dz<=0
}
const span=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const inYard=p=>p.x>=78&&p.x<=130&&p.z>=215&&p.z<=253
const inside=(west,east,north,south)=>p=>p.x>=west&&p.x<=east&&p.z>=north&&p.z<=south

// Build only after district coordinates have been converted to metres.
// The same side walls that stop movement leave the doors open here.
export function freightWalk(blocks){
  const cargo=blocks.filter(b=>b.freightWall===true)
  // Only single-level yards share the planar solver. Leave viaducts,
  // swim passages and the moving vehicle footprints to their own rules.
  const districts=[
    inside(-267,-202,61,124), // Lee's Park
    inside(-268,-200,-56,16), // Princess Gardens
    inside(-165,-109,-157,-95), // Watt's Alley
    inside(109,164,-62,10) // Ripped Road
  ]
  const fixed=blocks.filter(b=>!b.tree&&!b.palm&&!b.natural&&!b.rail&&!b.piles&&!b.deck&&!b.span)
  const routes=districts.map(contains=>{
    const walls=fixed.filter(contains)
    return {contains,walls,guide:localRoutes(walls,contains)}
  })
  routes.push({contains:inYard,walls:cargo,guide:localRoutes(cargo.filter(inYard),inYard)})
  return {
    separates(a,b){
      for(const route of routes){
        if((route.walls===cargo||route.contains(a)||route.contains(b))&&blocked(route.walls,a,b,.035))return true
      }
      return false
    },
    steer(actor,target,walk,time){
      for(const route of routes){
        if(route.contains(actor.p)&&route.contains(target.p)){
          route.guide(actor,target,walk,time)
          return
        }
      }
    }
  }
}

function localRoutes(yard,contains){
  const turns=[],plans=new WeakMap()
  let ready=false
  function corners(){
    ready=true
    for(const wall of yard)for(const sx of [-1,1])for(const sz of [-1,1]){
      const corner={x:wall.x+sx*(wall.w+.53),z:wall.z+sz*(wall.d+.53),links:null}
      if(!contains(corner)||blocked(yard,corner,corner,.42))continue
      turns.push(corner)
    }
  }
  // Only expand corners reached by the search. Cache their sightlines
  // for every fighter in this district, including later rounds.
  function links(p){
    if(p.links)return p.links
    p.links=[]
    for(let i=0;i<turns.length;i++){
      const other=turns[i]
      if(p!==other&&!blocked(yard,p,other,.42))p.links.push([i,span(p,other)])
    }
    return p.links
  }
  // Search backwards from the moving target. Keep the first corner
  // visible from the pursuer and drop it as soon as the lane clears.
  function nextTurn(from,to){
    if(!ready)corners()
    const costs=turns.map(p=>blocked(yard,p,to,.39)?Infinity:span(p,to))
    const gaps=turns.map(p=>span(p,from))
    const visited=new Uint8Array(turns.length)
    for(;;){
      let i=-1,estimate=Infinity
      for(let j=0;j<turns.length;j++){
        const score=costs[j]+gaps[j]
        if(!visited[j]&&score<estimate){estimate=score;i=j}
      }
      if(i<0)return null
      visited[i]=1
      const p=turns[i]
      // The straight-line estimate becomes exact at the first corner
      // with a clear final segment to the pursuer.
      if(!blocked(yard,from,p,.39))return p
      for(const [j,cost] of links(p))costs[j]=Math.min(costs[j],costs[i]+cost)
    }
  }
  return function steer(actor,target,walk,time){
    const from=actor.p,to=target.p
    if(!blocked(yard,from,to,.39)){
      plans.delete(actor)
      return
    }
    let plan=plans.get(actor)
    if(!plan||plan.target!==target||time<plan.at||time-plan.at>.32||
      (plan.turn&&(span(plan.turn,from)<.23||blocked(yard,from,plan.turn,.39)))){
      plan={turn:nextTurn(from,to),target,at:time}
      plans.set(actor,plan)
    }
    if(plan.turn)walk.set(plan.turn.x-from.x,0,plan.turn.z-from.z)
  }
}
