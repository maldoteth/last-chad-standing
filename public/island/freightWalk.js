// Test the whole segment so even a thin liner between two gloves
// stops contact. The separating axes are X, Z and the segment normal.
function blocked(walls,a,b,pad){
  const dx=b.x-a.x,dz=b.z-a.z
  const ax=Math.abs(dx),az=Math.abs(dz)
  for(const wall of walls){
    const x=wall.x-a.x,z=wall.z-a.z,w=wall.w+pad,d=wall.d+pad
    if(Math.abs(x-.5*dx)>.5*ax+w||Math.abs(z-.5*dz)>.5*az+d)continue
    if(Math.abs(x*dz-z*dx)<=w*az+d*ax)return true
  }
  return false
}
const span=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const inYard=p=>p.x>=78&&p.x<=130&&p.z>=215&&p.z<=253

// Build only after district coordinates have been converted to metres.
// The same side walls that stop movement leave the doors open here.
export function freightWalk(blocks){
  const cargo=blocks.filter(b=>b.freightWall===true)
  const yard=cargo.filter(inYard)
  const turns=[],plans=new WeakMap()
  function connect(){
    for(const wall of yard)for(const sx of [-1,1])for(const sz of [-1,1]){
      const corner={x:wall.x+sx*(wall.w+.53),z:wall.z+sz*(wall.d+.53),links:[]}
      if(blocked(yard,corner,corner,.4))continue
      const i=turns.length
      for(let j=0;j<i;j++){
        const other=turns[j]
        if(blocked(yard,corner,other,.42))continue
        const cost=span(corner,other)
        corner.links.push([j,cost])
        other.links.push([i,cost])
      }
      turns.push(corner)
    }
  }
  // Search backwards from the moving target. Keep the first corner
  // visible from the pursuer and drop it as soon as the lane clears.
  function nextTurn(from,to){
    if(!turns.length)connect()
    const costs=turns.map(p=>blocked(yard,p,to,.39)?Infinity:span(p,to))
    const visited=new Uint8Array(turns.length)
    let best=Infinity,turn=null
    for(;;){
      let i=-1,least=best
      for(let j=0;j<turns.length;j++){
        if(!visited[j]&&costs[j]<least){least=costs[j];i=j}
      }
      if(i<0)return turn
      visited[i]=1
      const p=turns[i],gap=span(p,from)
      if(gap+least<best&&!blocked(yard,from,p,.39)){
        best=gap+least
        turn=p
      }
      for(const [j,cost] of p.links)costs[j]=Math.min(costs[j],least+cost)
    }
  }
  return {
    separates:(a,b)=>blocked(cargo,a,b,.035),
    steer(actor,target,walk,time){
      const from=actor.p,to=target.p
      if(!inYard(from)||!inYard(to)||!blocked(yard,from,to,.39)){
        plans.delete(actor)
        return
      }
      let plan=plans.get(actor)
      if(!plan||plan.target!==target||time<plan.at||time-plan.at>.32||
        span(plan.turn,from)<.23||blocked(yard,from,plan.turn,.39)){
        const turn=nextTurn(from,to)
        if(!turn){plans.delete(actor);return}
        plan={turn,target,at:time}
        plans.set(actor,plan)
      }
      walk.set(plan.turn.x-from.x,0,plan.turn.z-from.z)
    }
  }
}
