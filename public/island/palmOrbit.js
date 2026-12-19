import {MathUtils,Vector3} from 'three'

// Prefer an unobstructed two-shot over cutting a hole in a trunk.
// Evaluate short arcs on the current side of the exchange. Retain the
// last choice until a different angle has a clear advantage.
export function palmOrbit(blocks){
  const palms=blocks.filter(b=>b.palm&&b.stem).map(tree=>{
    const {dx,dz,base,height,radius,rings}=tree.stem
    const path=rings??[
      {point:new Vector3(tree.x,base,tree.z),radius},
      {point:new Vector3(tree.x+dx*height,base+height,tree.z+dz*height),radius}
    ]
    const sections=[]
    for(let i=1;i<path.length;i++){
      const {point:a,radius:r}=path[i-1],{point:b,radius:s}=path[i]
      const dy=b.y-a.y
      sections.push({a,b,dx:(b.x-a.x)/dy,dz:(b.z-a.z)/dy,r,dr:(s-r)/dy})
    }
    return {x:tree.x,z:tree.z,sections}
  })
  const up=new Vector3(0,1,0),eye=new Vector3(),ray=new Vector3()
  const nearby=[],previous=new Vector3(),travel=new Vector3(),ahead=new Vector3()
  let tracking=false
  let angle=0
  function cover(actor,tree,lift,width){
    const y=actor.y+lift,vy=eye.y-y
    const floor=Math.min(y,eye.y),top=Math.max(y,eye.y)
    let worst=0
    for(const {a,b,dx,dz,r,dr} of tree.sections){
      if(a.y>top)break
      if(b.y<floor)continue
      // Only minimise the gap over the part of the ray inside this
      // ring interval. A steep view can cross several different bends.
      let lo=0,hi=1
      if(Math.abs(vy)>.00001){
        lo=Math.max(0,((vy>0?a.y:b.y)-y)/vy)
        hi=Math.min(1,((vy>0?b.y:a.y)-y)/vy)
      }
      const x=actor.x-a.x-dx*(y-a.y),z=actor.z-a.z-dz*(y-a.y)
      const vx=eye.x-actor.x-dx*vy,vz=eye.z-actor.z-dz*vy
      const t=MathUtils.clamp(-(x*vx+z*vz)/Math.max(.000001,vx*vx+vz*vz),lo,hi)
      const gap=Math.hypot(x+t*vx,z+t*vz)-r-dr*(y+t*vy-a.y)
      worst=Math.max(worst,1-MathUtils.smoothstep(gap,.015,width+.19*t))
      if(worst===1)break
    }
    return worst
  }
  function obstruction(actor,tree){
    return .44*cover(actor,tree,1.23,.33)+.38*cover(actor,tree,1.62,.26)+
      .18*cover(actor,tree,.39,.39)
  }
  return (head,back,distance,player,rival,weight,dt,clear,pair=1)=>{
    if(weight<=0){angle=0;tracking=false;return}
    // Predict the next fraction of a stride from actual displacement.
    // Ignore drops and teleports, and stop leading as the duel takes over.
    travel.subVectors(player,previous)
    previous.copy(player)
    if(!tracking||dt<=0||travel.lengthSq()>(8*dt)**2)travel.setScalar(0)
    else travel.multiplyScalar(.115*(1-pair)/dt).clampLength(0,.54)
    tracking=true
    ahead.copy(player).add(travel)
    const lead=MathUtils.smoothstep(travel.lengthSq(),.001,.036)
    nearby.length=0
    for(const tree of palms){
      if((tree.x-head.x)**2+(tree.z-head.z)**2<(distance+2.6)**2)nearby.push(tree)
    }
    function score(turn){
      ray.copy(back).applyAxisAngle(up,turn)
      eye.copy(head).addScaledVector(ray,distance)
      let cost=0
      for(const tree of nearby){
        const now=obstruction(player,tree)
        let future=0
        if(lead>0){
          eye.add(travel)
          future=obstruction(ahead,tree)
          eye.sub(travel)
        }
        cost+=Math.max(now,.72*lead*future)
        if(rival&&pair>0)cost+=pair*obstruction(rival,tree)
      }
      return cost+.92*Math.abs(turn)+.74*Math.abs(turn-angle)
    }
    let next=0
    if(nearby.length){
      let best=score(0)
      if(best>.035){
        for(const offset of [.105,-.105,.21,-.21,.32,-.32]){
          const turn=offset*weight
          const cost=score(turn)
          if(cost>=best||!clear(ray,distance))continue
          best=cost;next=turn
        }
      }
    }
    angle=MathUtils.lerp(angle,next,1-Math.exp(-dt*(next?8:5)))
    if(Math.abs(angle)<.001){angle=0;return}
    back.applyAxisAngle(up,angle)
  }
}
