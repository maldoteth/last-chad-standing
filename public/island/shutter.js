import {Vector3,Vector4} from 'three'

// The pose sampler runs before this pass. Project both samples through
// the current camera so pans and a change of framing cannot smear a fist.
export function shutter(camera){
  const segments=[0,1].map(()=>({
    joint:new Vector3(),tip:new Vector3(),motion:new Vector4(),radius:0
  }))
  const history=new WeakMap()
  const start=new Vector3(),end=new Vector3()
  const deltaA=new Vector3(),deltaB=new Vector3()
  let frame=0
  function project(point,previous,out,dt,exposure){
    out.copy(point).project(camera).sub(previous.project(camera))
    out.z=0
    // Shorten the exposure at contact to keep the striking surface clear.
    out.multiplyScalar(Math.min(.72,exposure/dt)*.5).clampLength(0,.041)
  }
  function sample(fighters,dt){
    frame++
    let count=0
    for(const fighter of fighters){
      const action=fighter.attack
      if(!action||action.kind==='f'||fighter.p.distanceToSquared(camera.position)>25)continue
      const kick=action.kind==='k'
      const chain=kick?fighter.targets.legs[action.round?1:0]:fighter.targets.arms[action.cross?1:0]
      chain[1].getWorldPosition(start)
      chain[2].getWorldPosition(end)
      const prev=history.get(action)
      if(prev&&prev.frame===frame-1&&dt>.001&&dt<.09&&count<2){
        const impact=kick?.475:.45
        const span=Math.min(1,Math.abs(action.age/action.duration-impact)*12)
        const exposure=(1+span*span*(3-2*span))/110
        project(start,prev.start,deltaA,dt,exposure)
        project(end,prev.end,deltaB,dt,exposure)
        if(deltaB.lengthSq()>.000012||deltaA.lengthSq()>.000012){
          const s=segments[count++]
          s.joint.copy(start);s.tip.copy(end)
          s.motion.set(deltaA.x,deltaA.y,deltaB.x,deltaB.y)
          s.radius=kick?.172:.136
        }
      }
      if(!prev)history.set(action,{frame,start:start.clone(),end:end.clone()})
      else {prev.frame=frame;prev.start.copy(start);prev.end.copy(end)}
    }
    return count
  }
  return {segments,sample}
}
