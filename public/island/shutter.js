import {Vector3,Vector4} from 'three'
import {limb} from './styles.js'

// The pose sampler runs before this pass. Project both samples through
// the current camera so pans and a change of framing cannot smear a fist.
export function shutter(camera){
  const segments=[0,1].map(()=>({
    socket:new Vector3(),socketMotion:new Vector3(),socketUV:new Vector4(),
    joint:new Vector3(),tip:new Vector3(),motion:new Vector4(),radius:0,
    toe:new Vector3(),toeMotion:new Vector3(),
    jointUV:new Vector4(),tipUV:new Vector4(),toeUV:new Vector4()
  }))
  const history=new WeakMap()
  const socket=new Vector3(),deltaSocket=new Vector3(),start=new Vector3(),end=new Vector3()
  const deltaA=new Vector3(),deltaB=new Vector3(),toe=new Vector3(),deltaToe=new Vector3()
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
    // Reserve the two available slots for live strikes first. A block
    // can use the spare slot without displacing a simultaneous counter.
    for(let pass=0;pass<2&&count<segments.length;pass++)for(const fighter of fighters){
      const blocking=pass===1
      const action=blocking?fighter.guardImpact:fighter.attack
      if(!action||fighter.p.distanceToSquared(camera.position)>25)continue
      if(blocking){
        if(fighter.attack||!(fighter.flinch>0)||!fighter.targets.arms[fighter.guardArm])continue
      }else if(action.kind==='f')continue
      const kick=!blocking&&action.kind==='k'
      const side=blocking?fighter.guardArm:limb(action)
      const chain=kick?fighter.targets.legs[side]:fighter.targets.arms[side]
      chain[0].getWorldPosition(socket)
      chain[1].getWorldPosition(start)
      chain[2].getWorldPosition(end)
      // The second segment follows either the forefoot or the fist.
      // A turning glove can still sweep across the shot as the wrist
      // slows down. Keep the actual contact on the shorter exposure.
      const pad=kick&&fighter.targets.feet?.[side]
      if(pad?.skinned)toe.copy(pad.front)
      else{
        const joint=kick?chain[2].children.find(b=>b.isBone):fighter.targets.knuckles?.[side]
        if(joint)joint.getWorldPosition(toe)
        else toe.copy(end)
      }
      const reach=toe.distanceTo(end)
      const hasTip=reach>.044&&reach<(kick?.32:.18)
      if(!hasTip)toe.copy(end)
      const prev=history.get(action)
      if(prev&&prev.frame===frame-1&&dt>.001&&dt<.09&&count<segments.length){
        // A late block can land after the nominal extension frame.
        // Keep the exact contact sharp, then reopen over the recoil.
        let exposure
        if(blocking){
          // Each catch starts fresh at contact. Open briefly as the
          // forearm gives way, then close as the guard settles.
          const phase=Math.min(1,fighter.flinch/.18)
          exposure=(.19+1.31*Math.sin(Math.PI*phase))/110
        }else{
          if(action.landed&&prev.impact==null)prev.impact=action.age/action.duration
          const impact=prev.impact??(kick?.475:.45)
          const span=Math.min(1,Math.abs(action.age/action.duration-impact)*12)
          const minimum=prev.impact==null?1:.19
          exposure=(minimum+(2-minimum)*span*span*(3-2*span))/110
        }
        // The socket turns with the body even when the striking pad
        // stops at contact. Keep a little of the follow-through.
        project(socket,prev.socket,deltaSocket,dt,Math.max(exposure,.006))
        project(start,prev.start,deltaA,dt,exposure)
        project(end,prev.end,deltaB,dt,exposure)
        if(hasTip)project(toe,prev.toe,deltaToe,dt,exposure)
        else deltaToe.copy(deltaB)
        if(Math.max(deltaB.lengthSq(),deltaA.lengthSq(),deltaToe.lengthSq(),deltaSocket.lengthSq())>.000012){
          const s=segments[count++]
          s.socket.copy(socket);s.socketMotion.copy(deltaSocket)
          s.joint.copy(start);s.tip.copy(end)
          s.toe.copy(toe);s.toeMotion.copy(deltaToe)
          s.motion.set(deltaA.x,deltaA.y,deltaB.x,deltaB.y)
          s.radius=kick?.172:.136
        }
      }
      if(!prev)history.set(action,{frame,socket:socket.clone(),start:start.clone(),end:end.clone(),toe:toe.clone()})
      else {prev.frame=frame;prev.socket.copy(socket);prev.start.copy(start);prev.end.copy(end);prev.toe.copy(toe)}
    }
    return count
  }
  return {segments,sample}
}
