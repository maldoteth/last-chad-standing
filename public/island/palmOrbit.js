import {MathUtils,Vector3} from 'three'

// Prefer an unobstructed two-shot over cutting a hole in a trunk.
// Evaluate short arcs on the current side of the exchange. Retain the
// last choice until a different angle has a clear advantage.
export function palmOrbit(blocks){
  const palms=blocks.filter(b=>b.palm&&b.stem)
  const up=new Vector3(0,1,0),eye=new Vector3(),ray=new Vector3()
  const nearby=[]
  let angle=0
  function obstruction(actor,tree){
    // Express the camera ray relative to the leaning stem. Its horizontal
    // distance is then a quadratic along the entire sight line.
    const {dx,dz,base,height,radius}=tree.stem
    const y=actor.y+1.23
    const x=actor.x-tree.x-dx*(y-base),z=actor.z-tree.z-dz*(y-base)
    const vx=eye.x-actor.x-dx*(eye.y-y),vz=eye.z-actor.z-dz*(eye.y-y)
    const t=MathUtils.clamp(-(x*vx+z*vz)/Math.max(.001,vx*vx+vz*vz),0,1)
    const along=y+t*(eye.y-y)-base
    if(along<-.3||along>height+.24)return 0
    const gap=Math.hypot(x+t*vx,z+t*vz)-radius
    const margin=.33+.19*t
    return 1-MathUtils.smoothstep(gap,.015,margin)
  }
  return (head,back,distance,player,rival,weight,dt,clear)=>{
    if(weight<=0||!rival){angle=0;return}
    nearby.length=0
    for(const tree of palms){
      if((tree.x-head.x)**2+(tree.z-head.z)**2<(distance+2.6)**2)nearby.push(tree)
    }
    function score(turn){
      ray.copy(back).applyAxisAngle(up,turn)
      eye.copy(head).addScaledVector(ray,distance)
      let cost=0
      for(const tree of nearby){
        cost+=obstruction(player,tree)+obstruction(rival,tree)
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
