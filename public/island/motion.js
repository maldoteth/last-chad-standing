import {intercept,bootGuard,gloveSurface} from './guard.js'
import {footprints} from './soles.js'
import {land as ground,earth,riverUnderpass,groundBelowSpan} from './field.js'
import {kickClip,kickPlant,kickSettle} from './kicks.js'
import {kickSources} from './kickSources.js'
import {punchPose,guardBounce} from './punchSources.js'
import * as T from 'three'

const [response,[push,high,bodyKick]]=await Promise.all([fetch('/island/motion.json'),kickSources()])
if(!response.ok)throw new Error('Motion library unavailable')
const clips=await response.json()
clips.FrontKick=kickClip(clips.Punch_Jab,false,false,false,push)
clips.FrontMiss=kickClip(clips.Punch_Jab,false,false,true,push)
clips.RoundKick=kickClip(clips.Punch_Jab,true,false,false,high)
clips.RibKick=kickClip(clips.Punch_Jab,true,true,false,bodyKick)
clips.RoundMiss=kickClip(clips.Punch_Jab,true,false,true,high)
clips.RibMiss=kickClip(clips.Punch_Jab,true,true,true,bodyKick)
// Reflect the captured rear hook across the sagittal plane for the
// lead-hand finish. Keep the jab stance below the hips so the feet
// stay in the same order as the preceding cross.
const rear=clips.Hook
clips.Hook=Object.fromEntries(Object.keys(rear).map(key=>{
  const opposite=key.replace(/_[lr]$/,side=>side==='_r'?'_l':'_r')
  const frames=rear[opposite].map(([x,y,z,w])=>key==='root'?[-x,y,z]:[x,-y,-z,w])
  return [key,frames]
}))
const Q=T.Quaternion,V=T.Vector3
const ribOffset=f=>f.id===0||f.id===7 ? .374 : .353

// A straight chord from contact to the returning boot shortens the
// leg even if both poses have the same knee bend. Interpolate the
// reach in knee angle and carry it around the hip on the shorter arc.
function recoverBoot(upper,lower,ankle,goal,weight,release){
  const hip=upper.getWorldPosition(new V()),knee=lower.getWorldPosition(new V())
  const a=hip.distanceTo(knee),b=knee.distanceTo(ankle)
  const from=ankle.clone().sub(hip),to=goal.clone().sub(hip)
  const r=from.length(),s=to.length()
  if(Math.min(a,b,r,s)<.001)return ankle.lerp(goal,weight)
  from.divideScalar(r)
  to.divideScalar(s)
  const bend=d=>Math.acos(T.MathUtils.clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
  const flex=T.MathUtils.lerp(bend(r),bend(s),weight)
  const reach=Math.sqrt(Math.max(0,a*a+b*b+2*a*b*Math.cos(flex)))
  // If the target lies beyond extension, keep the same excess reach
  // until the final solve so it can fade out without a step at release.
  const extra=Math.max(0,s-a-b)*weight**4
  const arc=new Q().setFromUnitVectors(from,to)
  const turn=new Q().slerp(arc,weight)
  const aligned=from.clone().applyQuaternion(turn).multiplyScalar(reach+extra).add(hip)
  // Opposite rays have no unique shortest arc. Fall back gradually
  // when a late turn leaves the contact behind the supporting hip.
  return ankle.lerp(goal,weight).lerp(aligned,release*T.MathUtils.smoothstep(from.dot(to),-.94,-.52))
}

// Use the same point on the lead arm when estimating hip travel
// and when solving the contact. Leave the opposite glove at the jaw.
function coverAnkle(goal,attack,forward,amount){
  const target=attack.target
  if(target.attack||target.heldBy||target.down!=null||target.fall||target.evade>0||
    !(attack.guarded||!attack.done&&target.block&&target.en>7))return
  const front=new V(0,0,1).applyQuaternion(target.root.quaternion)
  const cover=amount*T.MathUtils.smoothstep(-front.dot(forward),.52,.92)
  if(cover<=0)return
  const [,elbow,wrist]=target.targets.arms[0]
  const pad=wrist.getWorldPosition(new V())
  if(attack.rib)pad.lerp(elbow.getWorldPosition(new V()),.59)
  const near=1-T.MathUtils.smoothstep(pad.distanceTo(goal),.26,.45)
  pad.addScaledVector(forward,attack.rib?-.159:-.139)
  pad.y-=attack.rib?.006:.038
  goal.lerp(pad,cover*near)
}

// Convert world-space rotation changes from the common T pose into each
// skeleton's local rotations once, including the sloped arms on the CC rigs.
export function bindMotion(model,bones,get,cc){
  const tracks=new Map()
  function track(key,b,tip,axis){
    const correction=tip?new Q().setFromUnitVectors(tip.p.clone().sub(b.p).normalize(),axis):new Q()
    const parent=b.o.parent.getWorldQuaternion(new Q()).invert()
    let node=b.o.parent
    while(node&&!tracks.has(node))node=node.parent
    const ancestor=tracks.get(node)
    const samples={}
    for(const [name,clip] of Object.entries(clips)){
      samples[name]=clip[key].map((value,i)=>{
        const local=parent.clone()
        if(ancestor)local.multiply(new Q().fromArray(clip[ancestor.key][i]).multiply(ancestor.correction).invert())
        return local.multiply(new Q().fromArray(value)).multiply(correction).multiply(b.q).normalize()
      })
    }
    const rest=b.o.quaternion.clone()
    tracks.set(b.o,{key,correction,samples,rest,current:rest.clone()})
  }
  const pelvis=get('pelvis','Hip')
  track('pelvis',pelvis)
  track('spine_01',get('spine_01','Spine01'))
  if(!cc)track('spine_02',get('spine_02'))
  track('spine_03',get('spine_03','Spine02'))
  track('Head',get('head','Head'))
  for(const side of ['l','r']){
    const prefix=side.toUpperCase()+'_',suffix='_'+side
    const bone=(a,b)=>get(a+suffix,prefix+b)
    const fore=bone('lowerarm','Forearm'),hand=bone('hand','Hand')
    const arm=bone('upperarm','Upperarm')||bones.get(fore.o.parent.name)
    const out=new V(side==='l'?1:-1,0,0),down=new V(0,-1,0)
    track('clavicle'+suffix,bone('clavicle','Clavicle'))
    track('upperarm'+suffix,arm,fore,out)
    track('lowerarm'+suffix,fore,hand,out)
    track('hand'+suffix,hand,bone('middle_01','Mid1'),out)
    const calf=bone('calf','Calf'),foot=bone('foot','Foot')
    track('thigh'+suffix,bone('thigh','Thigh'),calf,down)
    track('calf'+suffix,calf,foot,down)
    track('foot'+suffix,foot)
  }
  const height=pelvis.p.y/.92
  const waist=get('spine_01','Spine01').o
  const hinge=new V(1,0,0).applyQuaternion(waist.parent.getWorldQuaternion(new Q()).invert())
  const swivel=new V(0,1,0).applyQuaternion(waist.parent.getWorldQuaternion(new Q()).invert())
  const neck=targetsForRecoil()
  function targetsForRecoil(){
    const head=get('head','Head').o
    const local=head.parent.getWorldQuaternion(new Q()).invert()
    return {head,pitch:new V(1,0,0).applyQuaternion(local),turn:new V(0,1,0).applyQuaternion(local),roll:new V(0,0,1).applyQuaternion(local),
      torso:new V(0,0,1).applyQuaternion(waist.parent.getWorldQuaternion(new Q()).invert())}
  }
  const sampled=new Q(),offset=new V(),current=new V()
  // Carry the chin behind the advancing shoulder, then roll under the
  // returning glove. Measure the lean already present in each clip so
  // a tall rig and a compact rig don't both get the same extra tilt.
  function punchSlip(f,u){
    const a=f.attack
    const sample=punchPose(a,u)
    const ramp=(lo,hi)=>T.MathUtils.smoothstep(u,lo,hi)
    const reach=ramp(.025,.405)*(1-ramp(.49,.81))
    const roll=ramp(.475,.706)*(1-ramp(.706,.994))
    const gather=ramp(.015,.232)*(1-ramp(.232,.493))
    if(reach+roll+gather<.001)return
    const side=a.cross?-1:1
    const right=new V(1,0,0).applyQuaternion(f.root.quaternion)
    const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
    const spine=neck.head.getWorldPosition(new V()).sub(waist.getWorldPosition(new V()))
    const rise=Math.max(.24,spine.y)
    const span=arms[0][0].getWorldPosition(new V()).distanceTo(arms[1][0].getWorldPosition(new V()))
    const width=T.MathUtils.clamp(span,.26*height,.49*height)
    let aim=side*width*((a.hook?.21:a.cross?.26:.17)*reach-.135*roll)
    const blend=Math.max(reach,roll)
    if(sample){
      const shift=T.MathUtils.clamp(sample.spine.x,-.32,.32)*rise
      aim=T.MathUtils.lerp(aim,shift*blend,.61)
    }
    const lean=T.MathUtils.clamp((spine.dot(right)*blend-aim)/rise,-.22,.22)
    const tuck=(a.hook?.167:.043)*gather+(a.hook?.136:.076)*roll
    const gaze=neck.head.getWorldQuaternion(new Q())
    const local=waist.parent.getWorldQuaternion(new Q()).invert()
    waist.quaternion.premultiply(new Q().setFromAxisAngle(forward.applyQuaternion(local),lean))
    waist.quaternion.premultiply(new Q().setFromAxisAngle(right.applyQuaternion(local),tuck))
    if(sample){
      // Match the horizontal shoulder line already posed by the base
      // clip. Rotate only the remaining angle above the planted hips.
      const arm=a.cross?1:0
      const line=arms[arm][0].getWorldPosition(new V()).sub(arms[1-arm][0].getWorldPosition(new V()))
      line.applyQuaternion(f.root.quaternion.clone().invert())
      const target=sample.socket
      const error=Math.atan2(line.z*target.x-line.x*target.z,line.x*target.x+line.z*target.z)
      const trust=1-T.MathUtils.smoothstep(Math.abs(error),1.19,2.38)
      const carry=ramp(.015,.207)*(1-ramp(.68,.99))*(a.guarded?1-.53*ramp(.45,.62):1)
      const yaw=T.MathUtils.clamp(error,-.49,.49)*trust*carry*.78
      const vertical=new V(0,1,0)
      waist.quaternion.premultiply(new Q().setFromAxisAngle(vertical.clone().applyQuaternion(local),yaw*.38))
      const chest=targets.chest
      vertical.applyQuaternion(chest.parent.getWorldQuaternion(new Q()).invert())
      chest.quaternion.premultiply(new Q().setFromAxisAngle(vertical,yaw*.62))
    }
    // Let the neck take up most of the turn while retaining the
    // performer's head direction. The wrist solve follows this pose.
    gaze.premultiply(neck.head.parent.getWorldQuaternion(new Q()).invert())
    neck.head.quaternion.slerp(gaze,.73)
    model.position.y-=supportLength*((a.hook?.062:.014)*gather+.034*roll)
  }
  // The wrist gives first. Keep the attacking ankle and the blocking
  // forearm on the same timing when the kick lands below the shoulder.
  function wristGive(f){
    const u=1-f.flinch/.18
    return (f.guardImpact?.response??1)*T.MathUtils.smoothstep(u,0,.24)*(1-T.MathUtils.smoothstep(u,.29,.88))
  }
  // Predict the same ankle target during the chamber that the leg
  // will meet at extension. Only the live solve may lock the point.
  function kickMark(f,forward,hip,sweep=.076,cover=1){
    const attack=f.attack,target=attack.target,body=target.targets
    const side=new V(-forward.z,0,forward.x)
    if(attack.rib||!attack.round){
      const mark=body.chest.getWorldPosition(new V())
      mark.addScaledVector(forward,attack.rib?-ribOffset(f):-.306)
      mark.y-=attack.rib?.081:.061
      if(attack.rib)mark.addScaledVector(side,sweep)
      coverAnkle(mark,attack,forward,cover)
      return mark
    }
    // At short range wrap around the cheek. A raised wrist only
    // intercepts the kick if it actually overlaps that arc.
    const mark=body.head.getWorldPosition(new V()).addScaledVector(forward,-.235)
    mark.y-=.018
    const tight=1-T.MathUtils.smoothstep(hip.distanceTo(mark)/height,.56,.89)
    const arc=tight*1.14
    mark.addScaledVector(forward,.235*(1-Math.cos(arc)))
    mark.addScaledVector(side,.235*Math.sin(arc))
    mark.y+=tight*.046
    if(target.block&&target.en>7){
      const glove=body.arms[0][2].getWorldPosition(new V())
      const shielding=1-T.MathUtils.smoothstep(glove.distanceTo(mark),.32,.51)
      glove.addScaledVector(forward,-.164).addScaledVector(side,.076)
      glove.y+=.016
      mark.lerp(glove,shielding)
    }
    return mark
  }

  // Only forward travel can change after the support foot plants.
  function kickDrive(f,hip,forward,length,min,max){
    const span=kickMark(f,forward,hip).sub(hip)
    const along=span.dot(forward)
    const crossSq=Math.max(0,span.lengthSq()-along*along)
    const reach=Math.sqrt(Math.max(0,length*length-crossSq))
    return T.MathUtils.clamp(along-reach,min,max)
  }

  // The supporting knee starts yielding before the shoulders reverse.
  // Apply the return in fighter space even when the pelvis is side-on.
  function kickBrake(f,phase){
    const a=f.attack,age=a.age-a.blockedAt
    if(age<=.026||age>=.31||phase>=.9)return
    const ramp=(lo,hi)=>T.MathUtils.smoothstep(age,lo,hi)
    const fade=1-T.MathUtils.smoothstep(phase,.72,.9)
    const load=ramp(.026,.119)*(1-ramp(.119,.268))*fade
    const unwind=ramp(.051,.153)*(1-ramp(.153,.31))*fade
    const turn=(a.blockTurn??0)*unwind
    const gaze=neck.head.getWorldQuaternion(new Q())
    const frame=waist.parent.getWorldQuaternion(new Q()).invert().multiply(f.root.getWorldQuaternion(new Q()))
    const pitch=new V(1,0,0).applyQuaternion(frame)
    const yaw=new V(0,1,0).applyQuaternion(frame)
    waist.quaternion.premultiply(new Q().setFromAxisAngle(pitch,(a.round?.094:.131)*load))
    waist.quaternion.premultiply(new Q().setFromAxisAngle(yaw,.176*turn))
    // Let the chin dip slightly, keeping most of the original gaze.
    gaze.premultiply(neck.head.parent.getWorldQuaternion(new Q()).invert())
    neck.head.quaternion.slerp(gaze,.78)
  }
  // Solve the two leg segments against the target surface, preserving
  // the animated knee plane and the foot rotation from the clip.
  const thigh=get('thigh_r','R_Thigh').o,calf=get('calf_r','R_Calf').o,foot=get('foot_r','R_Foot').o
  function aim(bone,from,to){
    const parent=bone.parent.getWorldQuaternion(new Q())
    const delta=new Q().setFromUnitVectors(from.normalize(),to.normalize())
    bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent))
  }
  // Cache the actual bones for the second pass, after both actors have
  // sampled their clips. This also handles opponents standing on slopes.
  const arms=['l','r'].map(side=>{
    const bone=(a,b)=>get(a+'_'+side,side.toUpperCase()+'_'+b)?.o
    const fore=bone('lowerarm','Forearm')
    return [bone('upperarm','Upperarm')||fore.parent,fore,bone('hand','Hand')]
  })
  const collars=[get('clavicle_l','L_Clavicle').o,get('clavicle_r','R_Clavicle').o]
  const armSpans=arms.map(([upper,fore,hand])=>{
    const elbow=fore.getWorldPosition(new V())
    return elbow.distanceTo(upper.getWorldPosition(new V()))+elbow.distanceTo(hand.getWorldPosition(new V()))
  })
  const headBind=get('head','Head')
  const knuckles=[get('middle_01_l','L_Mid1').o,get('middle_01_r','R_Mid1').o]
  const targets={head:headBind.o,headHeight:headBind.p.y,chest:get('spine_03','Spine02').o,arms,knuckles}
  const faceAxis=new V(0,0,1).applyQuaternion(headBind.q.clone().invert())
  const faceDirection=new V(),sightLine=new V(),headRotation=new Q()
  function watchRival(f,amount,tuck){
    // Measure the animated head in the fighter's frame. Compensate for
    // shoulder roll and hip drive without straightening the torso.
    const head=targets.head
    const local=head.parent.getWorldQuaternion(headRotation).invert().multiply(f.root.quaternion)
    faceDirection.copy(faceAxis).applyQuaternion(head.quaternion)
    const yaw=f.lookYaw??0
    sightLine.set(Math.sin(yaw),Math.tan((f.lookLift??0)-.105-.048*tuck),Math.cos(yaw))
    sightLine.normalize().applyQuaternion(local)
    sampled.setFromUnitVectors(faceDirection,sightLine)
    const angle=2*Math.acos(Math.min(1,sampled.w))
    head.quaternion.premultiply(headRotation.identity().slerp(sampled,amount*Math.min(1,.49/Math.max(.001,angle))))
  }
  // Carry the captured elbow around the live shoulder-to-wrist line.
  // A nearly straight elbow has no reliable bend direction.
  function followElbow(sample,facing,shoulder,wrist,guide,weight){
    const axis=wrist.clone().sub(shoulder).normalize()
    const hand=sample.hand.clone().applyQuaternion(facing)
    const trust=T.MathUtils.smoothstep(hand.dot(axis),-.52,.46)*
      T.MathUtils.smoothstep(sample.bend.length(),.033,.16)
    if(!trust)return
    const pole=sample.bend.clone().applyQuaternion(facing)
      .applyQuaternion(new Q().setFromUnitVectors(hand,axis)).projectOnPlane(axis).normalize()
    const base=guide.clone().projectOnPlane(axis).normalize()
    const twist=axis.dot(base.cross(pole))
    guide.applyAxisAngle(axis,.94*trust*weight*twist)
  }
  function kickGuard(source,phase,i,facing,wrist,pole,weight){
    if(!source?.guardPose||weight<=0)return
    const sample=source.guardPose(phase)
    // Follow the wrist relative to the cheek. Keep the glove on its
    // side and ahead of the chin even on a long-armed fighter.
    const delta=sample.delta.multiplyScalar(armSpans[i])
    const side=.059*height,lift=.089*height,depth=(delta.z<0?.047:.139)*height
    delta.set(side*Math.tanh(delta.x/side),lift*Math.tanh(delta.y/lift),depth*Math.tanh(delta.z/depth))
    wrist.addScaledVector(delta.applyQuaternion(facing),weight)
    const shoulder=arms[i][0].getWorldPosition(new V())
    followElbow(sample,facing,shoulder,wrist,pole,.72*weight)
  }
  function solve(thigh,calf,foot,goal,amount,pole,carry=false,rotateTip=carry,pivot=null,kick=null,poleWeight=amount){
    const hip=thigh.getWorldPosition(new V()),knee=calf.getWorldPosition(new V())
    const end=foot.getWorldPosition(new V()),rotation=foot.getWorldQuaternion(new Q())
    goal.lerp(end,1-amount)
    const a=knee.distanceTo(hip),b=end.distanceTo(knee),axis=goal.clone().sub(hip)
    const leg=legs.some(chain=>chain[0]===thigh)
    if(axis.lengthSq()<1e-8)return
    // Keep a small bend at extension. Clamp the ankle itself as well
    // as the triangle, or the shin aims past the solved joint.
    const d=T.MathUtils.clamp(axis.length(),leg?Math.hypot(a-b,.5*Math.sqrt(a*b)):Math.abs(a-b)+.001,
      a+b-(leg?.0025:.001))
    axis.normalize()
    if(leg)goal.copy(hip).addScaledVector(axis,d)
    const projection=(a*a-b*b+d*d)/(2*d)
    const bend=knee.clone().sub(hip)
    let transport
    if(carry||leg){
      // Transfer the animated hinge plane to the new leg axis. Using
      // the old knee position as the pole can flip the bend when the
      // target crosses in front of an almost straight leg.
      const source=end.clone().sub(hip).normalize()
      bend.addScaledVector(source,-bend.dot(source))
      transport=new Q().setFromUnitVectors(source,axis)
      bend.applyQuaternion(transport)
    }
    if(leg){
      // Carry the kneecap and the measured bend through the same turn.
      // Near extension an inverted bend can cancel the kneecap vector
      // during a linear blend. Steer around the leg instead, giving
      // less weight to samples that point behind the kneecap.
      const front=hinges.get(thigh).front.clone().applyQuaternion(thigh.getWorldQuaternion(new Q()))
      front.applyQuaternion(transport).projectOnPlane(axis)
      const confidence=T.MathUtils.smoothstep(bend.length(),.018,.088)
      if(front.lengthSq()>.001&&(pole||confidence<1||front.dot(bend)<=0)){
        front.normalize()
        bend.normalize()
        const agreement=front.dot(bend)
        const angle=Math.atan2(axis.dot(front.clone().cross(bend)),agreement)
        const trust=T.MathUtils.smoothstep(agreement,-.96,-.24)
        let turn=angle*confidence*trust
        if(pole){
          // A knee offset shrinks to zero at extension. Interpolate
          // signed angles about the same kneecap reference instead
          // of mixing that offset with a unit direction.
          const target=pole.clone().projectOnPlane(axis)
          if(target.lengthSq()>1e-8){
            target.normalize()
            const facing=front.dot(target)
            const desired=Math.atan2(axis.dot(front.clone().cross(target)),facing)
            turn=T.MathUtils.lerp(turn,desired*T.MathUtils.smoothstep(facing,-.96,-.24),poleWeight)
          }
        }
        bend.copy(front).applyAxisAngle(axis,turn)
      }else if(pole){
        const target=pole.clone().projectOnPlane(axis)
        if(target.lengthSq()>1e-8)bend.normalize().lerp(target.normalize(),poleWeight)
      }
      if(pivot){
        // Steer only after carrying the hinge onto the new ankle axis.
        // Projecting the old knee onto that axis can reverse the bend
        // as a nearly straight leg rolls over the ball of the foot.
        const toe=pivot.direction.clone().projectOnPlane(axis)
        if(toe.lengthSq()>.0004){
          toe.normalize()
          bend.normalize()
          const sweep=Math.atan2(axis.dot(new V().crossVectors(bend,toe)),bend.dot(toe))
          const trust=1-T.MathUtils.smoothstep(Math.abs(sweep),2.18,2.95)
          const steer=pivot.weight*trust*T.MathUtils.lerp(.46,.88,confidence)
          bend.applyAxisAngle(axis,T.MathUtils.clamp(sweep,-1.34,1.34)*steer)
        }
      }
    }else if(pole)bend.lerp(pole,amount)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize()
    const radius=Math.sqrt(Math.max(0,a*a-projection*projection))
    if(kick){
      // Transport the last bend with the moving ankle. Near extension
      // a few millimetres of lateral motion can reverse the sampled
      // pole. Limit only the excess roll, leaving reach and arc intact.
      const last=kick.kneePlane
      const phase=kick.age/kick.duration
      const dt=last?kick.age-last.age:Infinity
      if(dt>=0&&dt<.12&&last.axis.dot(axis)>.5){
        const carried=last.bend.clone().applyQuaternion(new Q().setFromUnitVectors(last.axis,axis))
        if(bend.lengthSq()<.001)bend.copy(carried)
        const turn=Math.atan2(axis.dot(carried.clone().cross(bend)),carried.dot(bend))
        const open=1-T.MathUtils.smoothstep(Math.min(radius,last.radius)/(a+b),.055,.165)
        const guide=T.MathUtils.smoothstep(phase,.24,.34)*(1-T.MathUtils.smoothstep(phase,.59,.72))
        const limit=T.MathUtils.lerp(18,6,open)*dt
        const excess=turn-T.MathUtils.clamp(turn,-limit,limit)
        bend.applyAxisAngle(axis,-excess*open*guide)
      }
      // The cover and toe corrections can still move this knee.
      // Record the final hinge in settleKnees after both passes.
    }
    const joint=axis.multiplyScalar(projection).addScaledVector(bend,radius)
    aim(thigh,knee.clone().sub(hip),joint)
    const now=calf.getWorldPosition(new V())
    aim(calf,foot.getWorldPosition(new V()).sub(now),goal.sub(now))
    if(rotateTip){
      const shin=end.sub(knee).normalize()
      const aimed=foot.getWorldPosition(new V()).sub(now).normalize()
      rotation.premultiply(new Q().setFromUnitVectors(shin,aimed))
    }
    foot.quaternion.copy(foot.parent.getWorldQuaternion(new Q()).invert().multiply(rotation))
  }
  function align(f){
    if(f.down!=null)return
    function brace(other,amount,defending){
      const front=new V(0,0,1).applyQuaternion(f.root.quaternion)
      const side=new V(front.z,0,-front.x)
      for(let i=0;i<2;i++){
        const sign=i?-1:1
        const shoulder=other.targets.arms[1-i][0].getWorldPosition(new V())
        const goal=shoulder.addScaledVector(front,defending?-.22:-.088)
        goal.addScaledVector(side,sign*(defending?.078:.023))
        goal.y+=defending?-.105:i?-.056:.022
        const pole=side.clone().multiplyScalar(sign*.15)
        pole.y=-.28
        if(!defending)f.attack.grips[i]=goal.clone()
        solve(...arms[i],goal,amount,pole)
      }
    }
    if(f.heldBy?.attack){
      const a=f.heldBy.attack
      brace(f.heldBy,T.MathUtils.smoothstep(a.age/a.duration,.28,.44),true)
      return
    }
    const attack=f.attack
    if(!attack)return
    const {target,kind,age,duration}=attack
    const phase=age/duration,grab=kind==='f'
    const ramp=(a,b)=>T.MathUtils.smoothstep(phase,a,b)
    if(grab){
      // Keep the hands at the last contact through release, even as
      // the opponent falls away. A miss recovers before the drive.
      const release=attack.landed?ramp(.67,.81):ramp(.28,.42)
      const amount=ramp(.08,.28)*(1-release)
      if(!amount)return
      if(attack.tried&&target.heldBy!==f){
        attack.grips?.forEach((point,i)=>{
          const pole=new V(i?-.15:.15,-.28,0).applyQuaternion(f.root.quaternion)
          solve(...arms[i],point.clone(),amount,pole)
        })
      }else if(target.hp>0&&!target.fall&&target.evade<=0&&target.p.distanceTo(f.p)<attack.reach+.18){
        attack.grips??=[]
        brace(target,amount,false)
      }
      return
    }
    const caught=kind==='k'&&attack.guarded&&Number.isFinite(attack.blockedAt)
    const since=caught?Math.max(0,age-attack.blockedAt):0
    // Keep the full contact pose through pad compression. A late catch
    // must not hand the foot back to a clip already folding at the knee.
    const returnEnd=.726
    const unload=caught?ramp((attack.blockedAt+.022)/duration,returnEnd):0
    let weight=caught?1-unload:kind==='k'?ramp(.238,.474)*(1-ramp(.507,.722)):ramp(.25,.445)*(1-ramp(.54,.73))
    if(kind==='k'&&!attack.round){
      const boot=legs[0][2]
      // A push kick presents the sole. Derive the ankle from the
      // original foot frame, independent of the solved shin angle.
      const sole=f.root.quaternion.clone().multiply(new Q().setFromAxisAngle(axisX,-1.24)).multiply(soleRest)
      const local=boot.parent.getWorldQuaternion(new Q()).invert().multiply(sole)
      boot.quaternion.slerp(local,ramp(.23,.435)*(1-ramp(.56,.73)))
    }
    if(!weight&&(kind!=='k'||!attack.done||phase>.79))return
    const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
    const delta=target.p.clone().sub(f.p)
    const lost=target.evade>0||target.hp<=0||target.fall>0||
      delta.length()>attack.reach+.16||delta.dot(forward)<.4
    if(kind==='k'&&!attack.landed){
      // Once the boot has been guided into the swing, dropping the
      // constraint on a dodge snaps it back to the chamber. Carry the
      // last aim through empty space and let the normal recoil fold it.
      if((lost||attack.done)&&attack.contact)attack.committed=true
      if(!attack.committed){
        if(lost||attack.done)return
        attack.guidance=1-T.MathUtils.smoothstep(delta.length(),attack.reach,attack.reach+.16)
      }
      if(!attack.guidance)return
      weight*=attack.guidance
    }
    // A dodge can remove the aim constraint between extension frames.
    // Keep the last guided line through the miss. Never acquire a new
    // target on the return if this punch had no aim point to begin with.
    if(kind==='j'&&!attack.landed&&(lost||attack.done)){
      if(!attack.contact)return
      attack.committed=true
    }
    const locked=(attack.landed||attack.committed)&&attack.contact
    if(!locked&&lost){
      attack.contact=null
      return
    }
    const body=target.targets
    // Track the point on the moving forearm only while the padding
    // compresses. Once the strike rebounds it follows its own arc.
    function guardTravel(surface,limit){
      const [,elbow,wrist]=body.arms[surface.arm]
      const start=surface.glove?wrist:elbow
      const end=surface.glove?body.knuckles[surface.arm]:wrist
      return start.getWorldPosition(new V())
        .lerp(end.getWorldPosition(new V()),surface.along)
        .sub(surface.point).clampLength(0,limit)
    }
    // Let the striking limb travel with the first few centimetres of
    // recoil. Project only along the strike so a turning chin cannot
    // pull the ankle upward or sideways as the defender steps away.
    const hit=attack.strikeHit
    const after=hit?Math.max(0,age-hit.at):0
    function followHit(point){
      const kick=kind==='k'
      const end=kick?.087:.059
      if(!hit||after>=end)return
      const mark=hit.body?body.chest:body.head
      const shift=mark.getWorldPosition(new V()).sub(hit.centre).dot(hit.impulse)
      const limit=kick?(attack.round?.059:.084):attack.hook?.041:.053
      const press=T.MathUtils.clamp(shift,0,limit)*T.MathUtils.smoothstep(after,0,.019)
      const touch=hit.tip.clone().addScaledVector(hit.impulse,press)
      point.lerp(touch,1-T.MathUtils.smoothstep(after,kick?.031:.02,end))
    }
    function contact(bone,depth,rise){
      if(locked)return locked.clone()
      const goal=bone.getWorldPosition(new V()).addScaledVector(forward,-depth)
      goal.y+=rise
      attack.contact=goal.clone()
      return goal
    }
    if(kind==='k'){
      // The instep extends beyond the ankle, especially on the heavy
      // wrestling boots. Leave room under the forearm for the toe.
      const instep=attack.rib?ribOffset(f):0
      const goal=locked?locked.clone():kickMark(f,forward,
        attack.round&&!attack.rib?legs[1][0].getWorldPosition(new V()):null,
        .23-.154*ramp(.29,.512),ramp(.24,.426)*(1-ramp(.548,.731)))
      if(!locked)attack.contact=goal.clone()
      // Recoil starts at contact. Draw the heel back under a raised
      // knee before dropping the thigh, with a shorter rebound on a miss.
      // The guard can catch the boot anywhere in the contact window.
      // Start the fold from that frame, even when the catch is late.
      const release=caught?unload
        :hit?ramp((hit.at+.024)/duration,.695):ramp(attack.landed?.479:.539,.688)
      // The guard normal below already pushes a caught foot back.
      // Applying the free-strike retreat as well shortens the leg twice
      // and makes the knee fold abruptly as the heel leaves the glove.
      if(!caught){
        goal.y-=release*(attack.round?.188:.067)
        goal.addScaledVector(forward,-release*(attack.round?.202:.263))
      }
      if(attack.landed&&!attack.guarded&&attack.round){
        const start=hit?hit.at/duration:.477
        const peak=Math.max(.565,start+.071)
        const sweep=ramp(start,peak)*(1-ramp(peak,.704))
        goal.addScaledVector(new V(-forward.z,0,forward.x),-.075*sweep)
      }
      const [upper,lower,boot]=legs[attack.round?1:0]
      const currentBoot=boot.getWorldPosition(new V())
      const returning=caught?1:T.MathUtils.smoothstep(release,0,.24)
      const destination=attack.landed&&returning>0&&weight>0&&weight<1
        ? recoverBoot(upper,lower,currentBoot,goal,weight,returning):currentBoot.lerp(goal,weight)
      followHit(destination)
      // During compression the pad travels with the exact spot it hit
      // between elbow and glove. Let go before the guard springs back.
      const surfaceHit=attack.blockSurface
      let compression=0
      if(caught&&surfaceHit){
        compression=1-T.MathUtils.smoothstep(since,.022,.079)
        if(compression>0){
          const shift=guardTravel(surfaceHit,.067)
          destination.lerp(attack.contact.clone().add(shift),compression)
        }
      }
      let rebound=0,normal=null
      if(caught&&(attack.round||surfaceHit)){
        // Keep the outside arc around a high glove. Let the angle of
        // the caught instep steer the first part of the return path.
        // Fade the deflection on the same clock as the ankle target.
        // Both reach zero before the landing solver takes the foot.
        rebound=T.MathUtils.smoothstep(since,.022,.096)*(1-unload*unload)
        if(attack.round){
          destination.addScaledVector(new V(-forward.z,0,forward.x),(attack.rib?.069:.169)*rebound)
          destination.addScaledVector(forward,-(attack.rib?.037:.085)*rebound)
        }
        if(surfaceHit&&rebound>0){
          normal=surfaceHit.pad.clone().sub(surfaceHit.point)
          // A deeply compressed pad must still recoil towards the hip.
          normal.addScaledVector(forward,Math.min(0,-.076-normal.dot(forward))).normalize()
          destination.addScaledVector(normal,(attack.round?.064:.106)*rebound)
        }
      }
      // Test against the current silhouette as the boot descends,
      // independently of the fixed impact point or damage decision.
      const chest=body.chest.getWorldPosition(new V())
      const head=body.head.getWorldPosition(new V())
      const high=T.MathUtils.smoothstep(destination.y,chest.y,Math.max(chest.y+.02,head.y))
      const centre=chest.lerp(head,high)
      const relative=centre.sub(destination)
      const depth=relative.dot(forward)
      const lateral=Math.abs(relative.x*forward.z-relative.z*forward.x)
      const clear=(1-T.MathUtils.smoothstep(lateral,.21,.49))*ramp(.28,.42)*(1-ramp(.69,.79))
      const wrap=attack.round&&weight?high*weight*ramp(.34,.45)*(1-ramp(.54,.63)):0
      const roundDepth=Math.sqrt(Math.max(.009,.229**2-lateral**2))
      const surface=attack.rib?instep:attack.round?.34-.111*high-wrap*(.229-roundDepth):.307
      const margin=surface+(attack.done&&!attack.landed?.089*ramp(.48,.61):0)
      if(depth<margin)destination.addScaledVector(forward,(depth-margin)*clear)
      else if(!weight)return
      let pole=null
      if(attack.round&&weight){
        // Shorter targets can leave a tall fighter with a deeply bent
        // knee. Keep the knee ahead of the trailing instep in the
        // direction of the hip turn, including on a short contact.
        const hip=upper.getWorldPosition(new V())
        const knee=lower.getWorldPosition(new V())
        const axis=destination.clone().sub(hip).normalize()
        const source=boot.getWorldPosition(new V()).sub(hip).normalize()
        const hinge=knee.sub(hip)
        hinge.addScaledVector(source,-hinge.dot(source)).normalize()
        hinge.applyQuaternion(new Q().setFromUnitVectors(source,axis))
        const side=new V(forward.z,.18,-forward.x)
        side.addScaledVector(axis,-side.dot(axis)).normalize()
        const open=ramp(.283,.436)*(1-ramp(.53,.708))
        if(attack.rib){
          // Rotate within the transported hinge plane. A straight
          // vector blend can shrink to zero and flip the knee.
          const angle=Math.atan2(axis.dot(hinge.clone().cross(side)),hinge.dot(side))
          pole=hinge.applyAxisAngle(axis,T.MathUtils.clamp(angle,-.54,.54)*weight*open)
        }
        else{
          // On a short arc the thigh must open to the side before the
          // instep reaches a high guard. Roll the hinge around the leg
          // axis without shifting either endpoint of the kick.
          const tight=1-T.MathUtils.smoothstep(hip.distanceTo(destination)/legLengths[1],.72,.966)
          const turn=axis.dot(hinge.clone().cross(side))
          pole=hinge.applyAxisAngle(axis,1.28*turn*tight*weight*open)
          // A low chamber sends the shin up beneath the chin. Bring
          // the knee around earlier on steep kicks, keeping the ankle
          // on its original arc and the bend in the same hemisphere.
          const steep=T.MathUtils.smoothstep(axis.y,.42,.78)
          const up=new V(0,1,0).addScaledVector(axis,-axis.y)
          const lift=axis.dot(pole.clone().cross(up))
          pole.applyAxisAngle(axis,.68*lift*steep*weight*open)
        }
      }
      solve(upper,lower,boot,destination,1,pole,true,attack.round,null,attack)
      if(attack.round&&!attack.rib&&weight>0){
        // The toe bones sit at different depths inside the boots. Use
        // the actual sole line to ease a steep instep toward the shin.
        const heel=new V(),toe=new V()
        if(floorPoints[1].sample(heel,toe)){
          const sole=toe.sub(heel).normalize()
          const shin=boot.getWorldPosition(new V()).sub(lower.getWorldPosition(new V())).normalize()
          const steep=T.MathUtils.smoothstep(sole.y,.55,.88)
          const point=.55*steep*weight*ramp(.28,.432)*(1-ramp(.53,.69))
          if(point>0)aim(boot,sole,sole.clone().lerp(shin,point).normalize())
        }
      }
      // The guard stops the instep while the sampled clip keeps
      // rotating. Hold its actual contact angle during compression,
      // then carry that angle with the returning shin before giving
      // the ankle back to the clip. Limit the bend on steep catches.
      if(caught&&attack.caughtBoot&&unload<.86){
        const shin=boot.getWorldPosition(new V()).sub(lower.getWorldPosition(new V())).normalize()
        const swing=new Q().setFromUnitVectors(attack.caughtShin,shin)
        const carried=new Q().slerp(swing,1-compression).multiply(attack.caughtBoot)
        const local=boot.parent.getWorldQuaternion(new Q()).invert().multiply(carried)
        const blend=1-T.MathUtils.smoothstep(unload,.06,.86)
        const angle=boot.quaternion.angleTo(local)
        boot.quaternion.slerp(local,blend*Math.min(1,.52/Math.max(.001,angle)))
      }
      // Pressure near the toe rolls the boot away from the arm. At
      // the ankle there is no lever, so keep the clip's foot angle.
      if(normal){
        const toe=boot.children.find(b=>b.isBone)
        if(toe){
          const axis=toe.getWorldPosition(new V()).sub(boot.getWorldPosition(new V()))
          const lever=T.MathUtils.smoothstep(surfaceHit.pad.distanceTo(attack.contact),.018,.154)
          if(lever>0&&axis.lengthSq()>.0019){
            const deflected=axis.clone().normalize().addScaledVector(normal,.27*lever*rebound)
            aim(boot,axis,deflected)
          }
        }
      }
      // The roundhouse rolls the foot during the leg solve. Compensate
      // for that rotation at the contacting part of the boot only.
      if(attack.guarded&&surfaceHit&&compression>0){
        const toe=boot.children.find(b=>b.isBone)
        const offset=surfaceHit.pad.clone().sub(attack.contact)
        if(toe&&offset.lengthSq()>.00001){
          const ankle=boot.getWorldPosition(new V())
          const axis=toe.getWorldPosition(new V()).sub(ankle)
          if(axis.lengthSq()>.0019){
            offset.sub(axis.setLength(offset.length())).clampLength(0,.038)
            ankle.addScaledVector(offset,compression)
            solve(upper,lower,boot,ankle,1,null,true,false)
          }
        }
      }
      // Resolve the cover after the foot has rolled into its final
      // orientation. Carry the knee bend and keep the ankle rotation
      // intact while the padding compresses against the forearm.
      if(!attack.committed&&target.block&&target.en>7&&!target.attack&&
        !target.heldBy&&!target.fall&&target.down==null&&target.evade<=0&&
        (!attack.done||attack.guarded)&&phase>.32&&phase<.714){
        const ankle=boot.getWorldPosition(new V())
        const hit=bootGuard(body.arms,boot,ankle)
        const press=ramp(.32,.454)*(1-ramp(.56,.714))
        if(hit.gap<-.018){
          const away=hit.pad.clone().sub(hit.point)
          // Keep the boot on the incoming side even if a long toe
          // passed the centre of the guard between display frames.
          const plane=away.dot(forward)
          away.addScaledVector(forward,Math.min(0,-.085-plane)).normalize()
          const retreat=Math.min(.126,-hit.gap-.018)*press
          ankle.addScaledVector(away,retreat)
          solve(upper,lower,boot,ankle,1,null,true,false)
        }
      }
      // The relaxed lead glove sits in the path of a high roundhouse.
      // Fold it back to the collar as the shin comes across, then hand
      // the arm back to the recoil pose. Never steer a block or counter.
      if(attack.round&&!attack.rib&&!target.block&&!target.attack&&!target.heldBy&&
        target.down==null&&target.evade<=0&&!target.fall&&(!attack.committed||attack.landed)){
        const facing=new V(0,0,1).applyQuaternion(target.root.quaternion)
        const front=T.MathUtils.smoothstep(-facing.dot(forward),.64,.95)
        const near=1-T.MathUtils.smoothstep(delta.length(),attack.reach,attack.reach+.16)
        const fold=ramp(.246,.405)*(1-ramp(.49,.625))*front*(attack.landed?1:near)
        if(fold>0){
          const arm=body.arms[0]
          const shoulder=arm[0].getWorldPosition(new V())
          const span=shoulder.distanceTo(arm[1].getWorldPosition(new V()))
          // Let the glove dip under the rising instep before it
          // returns to cheek height, especially on longer forearms.
          const dip=1-ramp(.409,.522)
          const cuff=new V(.29,-.19-.26*dip,.52-.15*dip).multiplyScalar(span)
            .applyQuaternion(target.root.quaternion).add(shoulder)
          const hinge=new V(.11,-.29,.046).applyQuaternion(target.root.quaternion)
          solve(...arm,cuff,.94*fold,hinge,false,true)
        }
      }
    }else{
      const goal=attack.high?contact(body.head,.19,.012):attack.hook?contact(body.chest,.249,-.037):
        attack.upper?contact(body.head,.15,-.1):contact(body.head,.205,.025)
      let pole
      followHit(goal)
      const missed=attack.committed&&!attack.landed
      if(missed){
        // Continue through empty space on the attacker's own clock.
        // The elbow starts to fold before the glove draws back.
        const from=attack.aimPhase??phase
        const pass=ramp(from,Math.max(.55,from+.065))
        const retract=ramp(.57,.73)
        const travel=attack.hook?.026:attack.cross?.087:.058
        goal.addScaledVector(forward,travel*pass-.11*retract)
      }
      if(attack.hook){
        // Carry the wrist around the near ribs instead of punching
        // through the centre of the torso on the way out.
        const sweep=.277-.174*ramp(.29,.53)
        const side=new V(forward.z,0,-forward.x)
        if(!locked)goal.addScaledVector(side,sweep)
        if(missed){
          const previous=T.MathUtils.smoothstep(attack.aimPhase??phase,.29,.53)
          const remaining=.174*(ramp(.29,.53)-previous)
          goal.addScaledVector(side,-remaining-.083*ramp(.51,.647))
        }
        // The forearm sweeps inward with the elbow still outside the
        // glove. Keep a bend on shorter rigs, even when missing long.
        const [shoulder,elbow,wrist]=arms[0].map(o=>o.getWorldPosition(new V()))
        const reach=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
        goal.sub(shoulder).clampLength(0,reach*.895).add(shoulder)
        pole=side.clone().multiplyScalar(.31)
        pole.y=-.14+.087*ramp(.28,.49)
      }
      if(attack.upper&&!locked){
        // Dip the rear glove to the belt, then drive it up the
        // centre line to the chin with the elbow kept underneath.
        const climb=ramp(.27,.47),carry=ramp(.47,.6)
        goal.y+=-.5*(1-climb)+.13*carry
        goal.addScaledVector(forward,-.16*(1-climb))
        pole=forward.clone().multiplyScalar(-.12)
        pole.y=-.4
      }
      if(!locked){
        if(target.block&&target.en>7)intercept(body.arms,goal,forward)
        attack.contact=goal.clone()
        attack.aimPhase=phase
      }
      let compression=0,shoulderGive=0
      if(attack.guarded){
        // A guard without a recorded contact time uses the first
        // frame of the punch window. Never pass an absent time to IK.
        const impact=Number.isFinite(attack.blockedAt)?attack.blockedAt:duration*.45
        const since=Math.max(0,age-impact)
        if(attack.blockSurface&&since<.058){
          compression=1-T.MathUtils.smoothstep(since,.021,.058)
          goal.addScaledVector(guardTravel(attack.blockSurface,.045),compression)
        }
        // For a late block, finish the rebound while the wrist is
        // still constrained to the strike and before the elbow tucks.
        const release=Math.min(duration*.175,duration*.645-impact)
        const rebound=T.MathUtils.smoothstep(since,.012,Math.max(.032,release))
        goal.addScaledVector(forward,-.092*rebound)
        // The elbow yields before the shoulder takes the load.
        shoulderGive=T.MathUtils.smoothstep(since,.009,.057)*(1-ramp(.61,.73))
      }
      const index=attack.cross?1:0
      const arm=arms[index]
      if(!attack.hook){
        // Roll the shoulder up beside the chin during extension. The
        // nearer the cover, the less forward travel the collar needs.
        // Stop adding reach as the wrist rebounds off a raised arm.
        const collar=collars[index]
        const socket=arm[0].getWorldPosition(new V())
        const clavicle=socket.clone().sub(collar.getWorldPosition(new V()))
        const length=clavicle.length()
        if(length>.01){
          const reach=T.MathUtils.smoothstep(socket.distanceTo(goal)/armSpans[index],.61,.97)
          const drive=ramp(.26,.432)*(1-ramp(.49,.682))
          const travel=(attack.cross?.24:.19)*drive*reach-.17*shoulderGive
          const rise=drive*(.105+.074*reach)+.056*shoulderGive
          const line=clavicle.clone().addScaledVector(forward,length*travel)
          line.y+=length*rise
          aim(collar,clavicle,line)
        }
        // A glove stopped short by a high cover needs room for the
        // elbow to fold. Measure the remaining reach on this rig.
        const [shoulder,elbow,wrist]=arm.map(o=>o.getWorldPosition(new V()))
        const span=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
        const tuck=1-T.MathUtils.smoothstep(shoulder.distanceTo(goal),span*.54,span*.94)
        pole=new V(forward.z,0,-forward.x).multiplyScalar((attack.cross?-1:1)*(.18-.072*tuck))
        pole.y=-.115-.19*tuck
      }
      // Transport the elbow plane through extension and keep the
      // glove in line with the redirected forearm on the rebound.
      const capture=punchPose(attack,phase)
      if(capture)followElbow(capture,f.root.quaternion,arm[0].getWorldPosition(new V()),goal,pole,.75)
      solve(...arm,goal,weight,pole,true)
      // The wrist target follows the moving guard, but a rotating
      // forearm can still drag the knuckles across it. Hold the pad
      // direction through compression and ease back to the clip.
      if(compression>0&&!attack.hook&&attack.blockSurface?.pad&&locked){
        const wrist=arm[2].getWorldPosition(new V())
        const hand=knuckles[index].getWorldPosition(new V()).sub(wrist)
        const caughtPad=attack.blockSurface.pad.clone().sub(locked)
        if(hand.lengthSq()>.0004&&caughtPad.lengthSq()>.0004){
          const limit=Math.min(1,.38/Math.max(.001,hand.angleTo(caughtPad)))
          const target=hand.clone().lerp(caughtPad,compression*limit)
          aim(arm[2],hand,target)
        }
      }
      // Settle the padding at the end of a straight punch. Stay on
      // the approach line and leave misses and rebound poses alone.
      if(!attack.hook&&!locked&&target.block&&target.en>7&&phase>.32&&phase<=.525){
        const pad=gloveSurface(body,knuckles[index])
        if(pad&&pad.gap<.092){
          const toGuard=pad.point.clone().sub(pad.pad)
          const depth=toGuard.dot(forward)
          const sideSq=toGuard.addScaledVector(forward,-depth).lengthSq()
          const radius=pad.radius-.009
          if(depth>0&&sideSq<radius*radius){
            const shift=depth-Math.sqrt(radius*radius-sideSq)
            const blend=ramp(.32,.45)*(1-T.MathUtils.smoothstep(pad.gap,.05,.092))
            const wrist=arm[2].getWorldPosition(new V())
            wrist.addScaledVector(forward,T.MathUtils.clamp(shift,-.054,.067)*blend)
            solve(...arm,wrist,1,null,true,false)
          }
        }
      }
    }
  }
  const soleRest=get('foot_l','L_Foot').q
  const planted=get('foot_l','L_Foot').o
  const legs=[
    [get('thigh_l','L_Thigh').o,get('calf_l','L_Calf').o,planted,get('foot_l','L_Foot').p.y],
    [thigh,calf,foot,get('foot_r','R_Foot').p.y]
  ]
  targets.legs=legs
  // Both skeleton families have their own bind rotations. Keep the
  // lateral axis of the knee consistent through flexion, without
  // changing joint positions or a planted boot's world rotation.
  const hinges=new Map()
  for(const [hip,knee,ankle] of legs)for(const [bone,tip] of [[hip,knee],[knee,ankle]]){
    const bind=bones.get(bone.name)
    const down=bones.get(tip.name).p.clone().sub(bind.p).normalize()
    const right=new V(1,0,0).projectOnPlane(down).normalize()
    const inv=bind.q.clone().invert()
    hinges.set(bone,{front:down.clone().cross(right).applyQuaternion(inv),right:right.applyQuaternion(inv)})
  }
  const bootSides=legs.map(([,,boot])=>
    new V(1,0,0).applyQuaternion(bones.get(boot.name).q.clone().invert()))
  function settleKnees(attack){
    const support=attack?.kind==='k'?(attack.round?0:1):-1
    const phase=support>=0?attack.age/attack.duration:0
    const plantedTurn=T.MathUtils.smoothstep(phase,.19,.32)*(1-T.MathUtils.smoothstep(phase,.69,.874))
    for(const [hip,knee,ankle] of legs){
      const joint=knee.getWorldPosition(new V())
      const socket=hip.getWorldPosition(new V())
      const tip=ankle.getWorldPosition(new V())
      const upper=joint.clone().sub(socket).normalize()
      const lower=tip.clone().sub(joint).normalize()
      const sole=ankle.getWorldQuaternion(new Q())
      const thighQ=hip.getWorldQuaternion(new Q()),shinQ=knee.getWorldQuaternion(new Q())
      const lateral=hinges.get(hip).right.clone().applyQuaternion(thighQ)
      const axis=upper.clone().cross(lower)
      const flex=T.MathUtils.smoothstep(axis.length(),.09,.46)*
        T.MathUtils.smoothstep(Math.abs(axis.dot(lateral)),0,.16)
      if(axis.dot(lateral)<0)axis.negate()
      const shared=lateral.lerp(axis.normalize(),flex).normalize()
      if(support>=0&&ankle===legs[1-support][2]&&phase>.18&&phase<.76){
        const line=tip.sub(socket).normalize()
        const bend=joint.sub(socket).projectOnPlane(line)
        const radius=bend.length()
        const last=attack.kneePlane
        const dt=last?attack.age-last.age:Infinity
        // The pad can stop the boot while the pelvis is still turning.
        // Carry the previous side of the knee onto the new leg axis.
        // Only damp excess twist while the leg is nearly straight.
        if(dt>=0&&dt<.12&&last.axis.dot(line)>.5&&last.side){
          const carry=last.side.clone().applyQuaternion(new Q().setFromUnitVectors(last.axis,line))
          const side=shared.clone().projectOnPlane(line)
          if(side.lengthSq()>.25){
            const turn=Math.atan2(line.dot(carry.clone().cross(side)),carry.dot(side))
            const limit=dt*(attack.guarded?6.4:10.2)
            const excess=turn-T.MathUtils.clamp(turn,-limit,limit)
            const guide=T.MathUtils.smoothstep(phase,.25,.39)*(1-T.MathUtils.smoothstep(phase,.57,.72))
            shared.applyAxisAngle(line,-excess*guide*(1-flex))
          }
        }
        if(radius>.0001&&line.lengthSq()>.99){
          const side=shared.clone().projectOnPlane(line)
          attack.kneePlane={axis:line,bend:bend.normalize(),radius,age:attack.age,
            side:side.lengthSq()>.25?side.normalize():null}
        }
      }
      // As the knee straightens its bend plane becomes ambiguous.
      // Share the boot's turn across the thigh and shin, keeping
      // the planted sole fixed. Use the rig's own neutral boot roll.
      if(plantedTurn>0&&ankle===legs[support][2]&&flex<1){
        const line=upper.clone().add(lower).normalize()
        const across=bootSides[support].clone().applyQuaternion(sole).projectOnPlane(line)
        const side=shared.clone().projectOnPlane(line)
        if(across.lengthSq()>.25&&side.lengthSq()>.25){
          const twist=Math.atan2(line.dot(side.clone().cross(across)),side.dot(across))
          const trust=1-T.MathUtils.smoothstep(Math.abs(twist),1.75,2.65)
          const share=.58*plantedTurn*(1-flex)*trust
          shared.applyAxisAngle(line,T.MathUtils.clamp(twist,-.94,.94)*share)
        }
      }
      for(const [bone,dir,rotation] of [[hip,upper,thighQ],[knee,lower,shinQ]]){
        const side=hinges.get(bone).right.clone().applyQuaternion(rotation)
        const want=shared.clone().projectOnPlane(dir).normalize()
        const angle=Math.atan2(dir.dot(side.clone().cross(want)),side.dot(want))
        const limit=bone===hip?.63:.94
        rotation.premultiply(new Q().setFromAxisAngle(dir,T.MathUtils.clamp(angle,-limit,limit)*.84))
        bone.quaternion.copy(bone.parent.getWorldQuaternion(new Q()).invert().multiply(rotation))
      }
      ankle.quaternion.copy(ankle.parent.getWorldQuaternion(new Q()).invert().multiply(sole))
    }
  }
  const legLengths=legs.map(([hip,knee,ankle])=>{
    const joint=knee.getWorldPosition(new V())
    return hip.getWorldPosition(new V()).distanceTo(joint)+ankle.getWorldPosition(new V()).distanceTo(joint)
  })
  const supportLength=(legLengths[0]+legLengths[1])*.5
  // In stance, keep each boot on its own patch of terrain. Blend in
  // over the last step and release the rear foot for forward drive.
  const soles=[null,null]
  let plantWeight=0
  const lastBase=new V(),velocity=new V()
  const steps=[new V(),new V()]
  let stepping=-1,travel=0
  const facingAtPlant=[null,null]
  let turning=false,turnArc=0,aimed=false
  const turnAxis=new V(0,1,0)
  const angleGap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  const toeTurn=new Q(),toeParent=new Q()
  function pivotBoot(i,yaw,arc){
    if(facingAtPlant[i]==null)return
    // Let the sole turn with the lifted foot. The planted side can
    // yield a little at the ankle while the hips lead the turn.
    const gap=angleGap(facingAtPlant[i]+arc-yaw)
    if(Math.abs(gap)<.001)return
    const boot=legs[i][2]
    boot.parent.getWorldQuaternion(toeParent)
    toeTurn.setFromAxisAngle(turnAxis,.41*Math.tanh(gap/.47))
    toeTurn.multiply(toeParent).premultiply(toeParent.invert())
    boot.quaternion.premultiply(toeTurn)
  }
  const takeoff=new V(),landing=new V(),correction=new V()
  const heelPad=new V(),toePad=new V(),bootAxis=new V(),rollAxis=new V()
  const stepTurn=new Q(),parentTurn=new Q(),bankTurn=new Q()
  const groundTurn=new Q(),padRise={rear:0,front:0,even:0,ankle:bootAxis}
  function followGround(i,at,surface,phase,weight,goal,planted,settle=false){
    if(!floorPoints[i].sample(heelPad,toePad))return
    const boot=legs[i][2],ankle=boot.getWorldPosition(bootAxis)
    heelPad.sub(ankle)
    toePad.sub(ankle)
    const x=toePad.x-heelPad.x,z=toePad.z-heelPad.z
    const span=Math.hypot(x,z)
    if(span<.06||span>.39)return
    // Measure along this boot's heading, including the turned-out
    // rear foot. Reject a stair edge rather than pitching over it.
    const rear=ground(at.x+heelPad.x,at.z+heelPad.z)-surface
    const front=ground(at.x+toePad.x,at.z+toePad.z)-surface
    const grade=(front-rear)/span
    // Project the ankle-to-heel offset onto a unit heading. Grade
    // is already rise per metre, so the offset must stay in metres.
    const error=Math.abs(rear-grade*(heelPad.x*x+heelPad.z*z)/span)
    const even=(1-T.MathUtils.smoothstep(error,.012,.044))*
      (1-T.MathUtils.smoothstep(Math.abs(grade),.46,.78))
    let pitch=-Math.atan(grade)*even
    // Measure the animated boot before adding the slope. A planted
    // lead foot settles flatter than the rear foot, which stays ready
    // to push off. Leave the kick pivot and airborne roll untouched.
    if(settle&&planted){
      const tilt=Math.atan2(toePad.y-heelPad.y,span)
      const retained=T.MathUtils.clamp(tilt,i?-.16:-.055,.035)
      pitch+=T.MathUtils.clamp(tilt-retained,-.28,.28)*even*planted
    }
    if(phase>0&&phase<1){
      // Roll off the forefoot going forward and reverse the roll
      // when retreating. Side steps and pivots stay close to level.
      const direction=((goal.x-takeoff.x)*x+(goal.z-takeoff.z)*z)/span
      const push=T.MathUtils.clamp(direction/.21,-1,1)
      const pulse=Math.sin(phase*Math.PI*2)
      pitch+=push*pulse*(pulse>0?.225:.124)
    }
    rollAxis.set(z/span,0,-x/span)
    let bank=0
    if(planted){
      const dx=.09*rollAxis.x,dz=.09*rollAxis.z
      const outer=ground(at.x+dx,at.z+dz)-surface
      const inner=ground(at.x-dx,at.z-dz)-surface
      const slope=(outer-inner)/.18
      const continuous=(1-T.MathUtils.smoothstep(Math.abs(outer+inner),.012,.045))*
        (1-T.MathUtils.smoothstep(Math.abs(slope),.46,.78))
      bank=T.MathUtils.clamp(Math.atan(slope),-.15,.15)*continuous*planted
    }
    if(Math.abs(pitch)+Math.abs(bank)<.0005)return
    stepTurn.setFromAxisAngle(rollAxis,pitch*weight)
    if(bank)stepTurn.multiply(bankTurn.setFromAxisAngle(rollAxis.set(x/span,0,z/span),bank*weight))
    boot.parent.getWorldQuaternion(parentTurn)
    boot.quaternion.premultiply(groundTurn.copy(parentTurn).invert().multiply(stepTurn).multiply(parentTurn))
    padRise.rear=rear
    padRise.front=front
    padRise.even=even
    return padRise
  }
  function guardFoot(i,at,surface,phase,weight,goal,planted=0){
    if(i===0)model.updateMatrixWorld(true)
    const grade=followGround(i,at,surface,phase,weight,goal,planted,true)
    if(grade){
      const {rear,front,even}=grade
      // Preserve the lowest pad's clearance through the roll.
      const low=Math.min(heelPad.y,toePad.y)
      heelPad.applyQuaternion(stepTurn)
      toePad.applyQuaternion(stepTurn)
      at.y+=T.MathUtils.clamp(low-Math.min(heelPad.y-rear*even*weight,toePad.y-front*even*weight),-.06,.06)
    }
    // Even on level ground the ankle height depends on the boot mesh.
    if(planted){
      const ankle=grade?.ankle??legs[i][2].getWorldPosition(bootAxis)
      const bottom=floorPoints[i](at,ground)
      const neutral=surface+legs[i][3]
      if(Number.isFinite(bottom)){
        const contact=neutral+T.MathUtils.clamp(ankle.y+surface-bottom-neutral,-.055,.055)*weight
        at.y=T.MathUtils.lerp(at.y,contact,planted)
      }
    }
  }
  // Both ankles share one pelvis. Find the hip height that leaves a
  // bend in each knee before solving either side of the stance.
  function legDrop(i,at,end,flex=0){
    const socket=legs[i][0].getWorldPosition(new V())
    const bend=legs[i][1].getWorldPosition(new V())
    const a=socket.distanceTo(bend),b=bend.distanceTo(end)
    const spanSq=flex>0?a*a+b*b+2*a*b*Math.cos(flex):(a+b-.006)**2
    const lateral=(socket.x-at.x)**2+(socket.z-at.z)**2
    return socket.y-at.y-Math.sqrt(Math.max(0,spanSq-lateral))
  }
  // A boot can overhang the deck while its owner is still on top.
  // Shorten the footprint to the last reachable patch on this side
  // of the stance. Keep some separation even on a very narrow lip.
  function foothold(base,at,limit,weight=1){
    const surface=ground(at.x,at.z)
    const gap=surface-base.y
    if(Math.abs(gap)<=limit)return surface
    const dx=at.x-base.x,dz=at.z-base.z
    const span=Math.hypot(dx,dz)
    const minimum=Math.max(.4,.105/Math.max(.001,span))
    if(weight>0&&minimum<1&&Math.abs(gap)>limit+.035){
      let near=minimum,far=1
      const sample=u=>ground(base.x+dx*u,base.z+dz*u)
      if(Math.abs(sample(near)-base.y)<=limit){
        for(let j=0;j<5;j++){
          const mid=(near+far)*.5
          if(Math.abs(sample(mid)-base.y)<=limit)near=mid
          else far=mid
        }
        const hold=weight*T.MathUtils.smoothstep(Math.abs(gap),limit+.035,limit+.16)
        const u=T.MathUtils.lerp(1,Math.max(minimum,near-.035/span),hold)
        at.x=base.x+dx*u
        at.z=base.z+dz*u
        return sample(u)
      }
    }
    return surface
  }
  let shuffleDrop=0
  function shuffle(f,dt,moving,bridging){
    velocity.subVectors(f.p,lastBase)
    velocity.y=0
    lastBase.copy(f.p)
    const distance=velocity.length()
    velocity.clampLength(0,Math.max(0,dt*2.25))
    const stationary=moving<=.05&&distance<.012
    if(!(f.block||f.shortStep||stationary)||f.preview||f.attack||bridging||f.heldBy||f.fall>0||f.stun>0||f.down!=null||f.evade>0||dt<=0||dt>.16||distance>.48){
      stepping=-1
      facingAtPlant.fill(null)
      shuffleDrop=0
      return false
    }
    const yaw=f.root.rotation.y
    // A rapid about-face can put both anchors on the wrong side of
    // their hips. Blend back into stance before the legs cross.
    if(stationary&&facingAtPlant.some(a=>a!=null&&Math.abs(angleGap(yaw-a))>1.36)){
      stepping=-1
      facingAtPlant.fill(yaw)
      soles.fill(null)
      plantWeight=shuffleDrop=0
      return false
    }
    const advancing=moving>.05&&distance>.0001
    for(let i=0;i<2;i++)facingAtPlant[i]??=yaw
    if(stepping<0){
      turning=!advancing
      if(turning){
        // A circling opponent can rotate a stationary fighter. Step the
        // foot furthest behind the turn before its ankle lock releases.
        const left=angleGap(yaw-facingAtPlant[0]),right=angleGap(yaw-facingAtPlant[1])
        if(Math.max(Math.abs(left),Math.abs(right))<.38){
          shuffleDrop=Math.max(0,shuffleDrop-dt*.42)
          model.position.y-=shuffleDrop
          return false
        }
        stepping=Math.abs(left-right)<.01?(left>0?0:1):Math.abs(left)>Math.abs(right)?0:1
        // Commit to one short arc. A reversal during the step must
        // not swing the lifted foot back across the supporting leg.
        turnArc=T.MathUtils.clamp(stepping===0?left:right,-.92,.92)
      }else{
        const local=velocity.clone().applyQuaternion(f.root.quaternion.clone().invert())
        stepping=(Math.abs(local.x)>Math.abs(local.z)?local.x:local.z)>0?0:1
      }
      for(let i=0;i<2;i++){
        if(soles[i]&&soles[i].distanceToSquared(f.p)<.81)steps[i].copy(soles[i])
        else legs[i][2].getWorldPosition(steps[i])
      }
      takeoff.copy(steps[stepping])
      aimed=false
      travel=0
    }
    // Drive the swing from actual distance covered. When a wall stops
    // the fighter, complete the current step without cycling in place.
    const stride=.265*height
    if(advancing)turning=false
    travel+=Math.max(distance,dt*(turning?1.64:.96))
    const phase=Math.min(1,travel/stride)
    const lift=Math.sin(Math.PI*phase)
    const side=stepping===0?1:-1
    // Predict the base at touchdown. A constant-speed shuffle should
    // aim for one spot on the ground even as the hips move over it.
    const speed=velocity.length()/Math.max(.001,dt)
    const remaining=stride*(1-phase)/Math.max(.96,speed)
    const goal=correction.set(side*.205*height,0,side*.155*height)
      .applyQuaternion(f.root.quaternion).add(f.p)
      .addScaledVector(velocity,advancing?(remaining+.072)/Math.max(.001,dt):0)
    const swing=T.MathUtils.smoothstep(phase,0,1)
    if(turning){
      steps[stepping].copy(takeoff).sub(f.p).applyAxisAngle(turnAxis,turnArc*swing).add(f.p)
      landing.copy(steps[stepping])
      aimed=true
    }else{
      // Brake or turn early in the swing. Once the sole descends,
      // leave any large course correction to the next step.
      const steer=1-T.MathUtils.smoothstep(phase,.32,.94)
      goal.y=takeoff.y
      if(!aimed||phase<.32)landing.copy(goal)
      else landing.add(goal.sub(landing).clampLength(0,dt*3.2*steer))
      aimed=true
      steps[stepping].lerpVectors(takeoff,landing,swing)
    }
    model.position.x-=side*.041*lift
    model.position.y+=.019*lift
    model.rotation.z+=side*.027*lift
    let lower=0
    for(let i=0;i<2;i++){
      const [,,boot,sole]=legs[i],footprint=steps[i]
      const swingFoot=i===stepping
      const surface=foothold(f.p,footprint,.19,swingFoot?1-lift:1)
      // Keep the planted boot on its old heading even when a pivot
      // turns into a travelling step. Only the raised foot catches up.
      const arc=turning?turnArc:angleGap(yaw-facingAtPlant[i])
      pivotBoot(i,yaw,swingFoot?arc*swing:0)
      footprint.y=T.MathUtils.clamp(surface,f.p.y-.19,f.p.y+.19)+sole+
        (swingFoot?(turning?.054:.074)*lift*lift:0)
      // Match the cross-slope used in the idle stance. Bank the
      // swinging sole near takeoff and landing. Keep the step-height cap
      // on broken ground where the pads could sample a lower ledge.
      const planted=Math.abs(surface-f.p.y)>.19?0:swingFoot?1-T.MathUtils.smoothstep(lift,0,.68):1
      guardFoot(i,footprint,surface,swingFoot&&!turning?phase:0,1,landing,planted)
      const brace=swingFoot?.28:.28+.14*lift
      lower=Math.max(lower,legDrop(i,footprint,boot.getWorldPosition(new V()),brace))
    }
    // Let the hips rise gradually as the trailing foot catches up.
    shuffleDrop=Math.min(.098*supportLength,Math.max(lower,shuffleDrop-dt*.53))
    model.position.y-=shuffleDrop
    for(let i=0;i<2;i++){
      const [hip,knee,boot]=legs[i],footprint=steps[i]
      const pole=loadedKnee(f,i,footprint,boot.getWorldPosition(new V()),i===stepping?.46:.74)
      solve(hip,knee,boot,footprint.clone(),1,pole)
      if(!soles[i])soles[i]=new V()
      soles[i].copy(footprint)
    }
    plantWeight=1
    if(phase>=1){
      facingAtPlant[stepping]=turning?facingAtPlant[stepping]+turnArc:yaw
      stepping=advancing?1-stepping:-1
      if(stepping>=0){
        takeoff.copy(steps[stepping])
        aimed=false
      }
      travel=stepping>=0?Math.min(travel-stride,stride*.6):0
    }
    return true
  }
  // The two feet land half a turn apart. Around mid-stance lock
  // the supporting sole to a world point, then roll off onto the toe.
  const landings=[null,null]
  const axisX=new V(1,0,0)
  const axisY=new V(0,1,0)
  function runContact(f,phase,sprintWeight,weight=1){
    const angle=phase*Math.PI*2
    const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
    // The loaded leg sets pelvis height before the swing foot clears
    // the ground. Contact lasts less than half a stride.
    const first=angle<Math.PI?0:1
    for(let pass=0;pass<2;pass++){
      const i=first^pass
      const [hip,knee,boot,sole]=legs[i]
      const end=boot.getWorldPosition(new V())
      const original=end.clone()
      const u=(angle+i*Math.PI)%(Math.PI*2)
      const load=T.MathUtils.smoothstep(u,.2,.72)*(1-T.MathUtils.smoothstep(u,1.3,1.88))
      if(load>0){
        // Anchor ahead of mid-stance when entering at the heel.
        const key=Math.floor((f.clock+i*Math.PI)/(2*Math.PI))
        let foot=landings[i]
        if(!foot||foot.key!==key||foot.p.distanceTo(f.p)>1.1){
          const p=f.p.clone().addScaledVector(forward,(1.03-u)*.5)
          const right=new V(forward.z,0,-forward.x)
          const offset=T.MathUtils.clamp(end.clone().sub(f.p).dot(right),-.19,.19)
          p.addScaledVector(right,offset)
          foot=landings[i]={key,p}
        }
        // Anchor the ball of the foot as the heel comes up. A fixed
        // ankle makes the toes scrape backwards during push-off.
        model.updateMatrixWorld(true)
        const target=foot.p.clone()
        if(floorPoints[i].sample(heelPad,toePad)){
          toePad.sub(original)
          toePad.y=0
          foot.lever??=toePad.clone()
          target.add(heelPad.subVectors(foot.lever,toePad).clampLength(0,.085))
        }
        const offset=target.sub(original)
        offset.y=0
        // Release an old footprint on a hard cut instead of pulling
        // the trailing shin across the new direction of travel.
        const release=T.MathUtils.smoothstep(offset.length(),.27,.53)
        end.addScaledVector(offset,load*(1-release))
      }else landings[i]=null
      const groundY=foothold(f.p,end,.26,load)
      const slope=T.MathUtils.clamp(groundY-f.p.y,-.26,.26)
      const toe=T.MathUtils.smoothstep(u,1.04,1.77)*.093*height
      const contactY=f.p.y+slope+sole+toe
      const clearance=f.p.y+slope+sole
      end.y=Math.max(clearance,T.MathUtils.lerp(end.y,contactY,load))
      if(load>.01){
        const ahead=ground(end.x+forward.x*.17,end.z+forward.z*.17)
        const continuous=1-T.MathUtils.smoothstep(Math.abs(groundY-ahead),.11,.2)
        const pitch=T.MathUtils.clamp(Math.atan2(groundY-ahead,.17),-.47,.47)*continuous
        const axis=axisX.clone().applyQuaternion(f.root.quaternion)
        const rotation=new Q().setFromAxisAngle(axis,pitch*load*weight)
        const parent=boot.parent.getWorldQuaternion(new Q())
        boot.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent))
        // Use the rolled boot's lowest vertex, including the studs,
        // rather than the neutral ankle height on a sloping path.
        const bottom=floorPoints[i](end,ground)
        if(Number.isFinite(bottom)){
          const contact=original.y+f.p.y+slope-bottom
          end.y+=load*T.MathUtils.clamp(contact-contactY,-.078,.078)
        }
        const flex=T.MathUtils.lerp(.34,.26,sprintWeight)*load
        const sink=T.MathUtils.clamp(legDrop(i,end,original,flex),0,.085)*load
        model.position.y-=sink*weight
      }
      const posed=boot.getWorldPosition(new V())
      if(end.distanceToSquared(posed)>1e-6){
        const pole=load>.01?loadedKnee(f,i,end,posed,.64*load):null
        solve(hip,knee,boot,end,weight,pole)
      }
    }
  }
  function catchStep(f){
    const start=f.footing
    if(!start||f.stun<=0||f.down!=null||f.heldBy||f.fall>0)return false
    const u=1-f.stun/.25
    const shift=f.p.clone().sub(start.origin)
    shift.y=0
    // A wall can absorb the entire shove. Only travel that's actually
    // happened should move the ankle or raise the heel off the ground.
    const travel=shift.length()
    const load=T.MathUtils.smoothstep(travel,.018,.22)
    const airborne=start.ankles.map((p,i)=>{
      const floor=ground(p.x,p.z)
      const support=Math.abs(floor-start.origin.y)>.26?start.origin.y:floor
      const clearance=p.y-support-legs[i][3]
      return start.interrupted?.index===i?Math.max(0,clearance):T.MathUtils.clamp(clearance,0,.42*height)
    })
    // Let a checked kick fold under the hip before lowering the boot.
    // A counter during the wind-up still uses the normal catch step.
    const raised=start.interrupted
    const arc=raised?T.MathUtils.smoothstep(airborne[raised.index]/height,.14,.63):0
    const release=T.MathUtils.smoothstep(u,.025,.78)
    const stance=start.ankles[0].clone().sub(start.ankles[1])
    const first=Math.abs(airborne[0]-airborne[1])>.07
      ?(airborne[0]>airborne[1]?0:1)
      :(start.impulse&&stance.dot(start.impulse)>.045?0:1)
    let lower=0
    for(let i=0;i<2;i++){
      const [,,foot,sole]=legs[i]
      const rear=i===first
      const swing=raised?.index===i?arc:0
      const stride=rear?T.MathUtils.smoothstep(u,0,.495+.12*swing):T.MathUtils.smoothstep(u,.49+.15*arc,.97)
      const target=foot.getWorldPosition(new V())
      const launch=start.ankles[i]
      const planted=launch.clone()
      // Don't let the lead leg stretch past its reach on a heavy hit.
      const limit=rear?.29:.137
      if(travel>limit)planted.addScaledVector(shift,1-limit/travel)
      planted.lerp(target,stride)
      const y=T.MathUtils.clamp(foothold(f.p,planted,.23),f.p.y-.23,f.p.y+.23)+sole
      const high=airborne[i]
      const lift=rear?(start.heavy?.136:.092):.066
      const drop=T.MathUtils.smoothstep(u,.07*swing,.55+.23*swing)
      planted.y=y+T.MathUtils.lerp(high,launch.y-y,swing)*(1-drop)
        +lift*load*Math.sin(Math.PI*stride)*(1-swing)
      lower=Math.max(lower,legDrop(i,planted,target))
      if(!soles[i])soles[i]=new V()
      soles[i].copy(planted)
    }
    // Solve both legs from the same hip height. When a long shove
    // exceeds leg reach, shorten the footprint before lifting a sole.
    model.position.y-=Math.min(lower,.156)
    for(let i=0;i<2;i++){
      const [hip,knee,foot]=legs[i],at=soles[i]
      const socket=hip.getWorldPosition(new V())
      const bend=knee.getWorldPosition(new V())
      const span=socket.distanceTo(bend)+bend.distanceTo(foot.getWorldPosition(new V()))-.004
      const reach=Math.sqrt(Math.max(0,span*span-(socket.y-at.y)**2))
      const gap=Math.hypot(at.x-socket.x,at.z-socket.z)
      if(gap>reach){
        at.x=socket.x+(at.x-socket.x)*reach/gap
        at.z=socket.z+(at.z-socket.z)*reach/gap
      }
      const pole=new V(i?-.086:.086,0,.39).applyQuaternion(f.root.quaternion)
      const retain=raised?.index===i?arc*(1-release):0
      if(retain){
        // Carry the original bend plane through the retraction. The
        // pelvis is already turning away, so restore the thigh and boot
        // in world space while preserving the knee's local hinge.
        const boot=foot.getWorldQuaternion(new Q()).slerp(raised.boot,retain)
        hip.quaternion.slerp(hip.parent.getWorldQuaternion(new Q()).invert().multiply(raised.thigh),retain)
        knee.quaternion.slerp(raised.knee,retain)
        foot.quaternion.copy(foot.parent.getWorldQuaternion(new Q()).invert().multiply(boot))
      }
      solve(hip,knee,foot,at.clone(),1,pole,true,false,null,null,1-retain)
    }
    plantWeight=1
    return true
  }
  // Follow the toe through compression, even when the next punch starts
  // before the hips rise. Preserve the swing plane on a moving ankle.
  function loadedKnee(f,i,anchor,p,load,planted=false){
    if(!load&&!planted)return null
    const [hip,knee,boot]=legs[i]
    const origin=hip.getWorldPosition(new V())
    const axis=anchor.clone().sub(origin).normalize()
    const source=p.clone().sub(origin).normalize()
    const bend=knee.getWorldPosition(new V()).sub(origin).projectOnPlane(source)
    bend.applyQuaternion(new Q().setFromUnitVectors(source,axis))
    const line=new V(i?-.29:.14,0,1).normalize().applyQuaternion(f.root.quaternion)
    // The first child can be a helper joint, and the ankle-to-toe
    // vector changes as the boot rolls. Use the same two contact pads
    // that set its bank on the ground, including on barefoot rigs.
    const direction=new V()
    if(floorPoints[i].sample(heelPad,toePad))direction.subVectors(toePad,heelPad)
    if(direction.x*direction.x+direction.z*direction.z<.0025){
      const toe=boot.children.find(b=>b.isBone)
      if(toe)toe.getWorldPosition(direction).sub(p)
    }
    direction.y=0
    const span=direction.length()
    if(span>.001){
      direction.divideScalar(span)
      const toeWeight=T.MathUtils.smoothstep(span,.025,.065)*
        T.MathUtils.smoothstep(direction.dot(line),-.32,.38)
      line.lerp(direction,.76*toeWeight)
    }
    line.projectOnPlane(axis).normalize()
    // Measure the animated knee around the hip-to-ankle axis, relative
    // to the foot. Blending opposite vectors through zero can flip a
    // nearly straight knee as the sole takes the fighter's weight.
    const radius=bend.length()
    if(line.lengthSq()<.001)return bend
    const angle=Math.atan2(axis.dot(line.clone().cross(bend)),line.dot(bend))
    const confidence=T.MathUtils.smoothstep(radius,.017,.081)
    // In a relaxed guard leave normal turnout alone. As weight comes
    // off a foot, retain a guide for a knee drifting across the boot.
    const drift=planted?Number(planted)*T.MathUtils.smoothstep(Math.abs(angle),.32,.93):0
    const pressure=Math.max(T.MathUtils.clamp(load,0,1),.68*drift)
    if(!pressure)return null
    const reliable=1-T.MathUtils.smoothstep(Math.abs(angle),1.48,Math.PI)
    const retained=(1-pressure)*T.MathUtils.lerp(1,confidence*reliable,T.MathUtils.smoothstep(pressure,0,.24))
    return line.applyAxisAngle(axis,angle*retained).multiplyScalar(Math.max(.127*pressure,radius))
  }
  // As the hips move over the receiving leg, the opposite boot can
  // rock back on its heel. Use the actual sole pads so different boot
  // lengths keep the same contact point. Leave the stance anchor intact.
  function guardRoll(i,at,pressure){
    if(pressure<.002||!floorPoints[i].sample(heelPad,toePad))return
    const boot=legs[i][2]
    const ankle=boot.getWorldPosition(bootAxis)
    heelPad.sub(ankle)
    toePad.sub(ankle)
    const dx=toePad.x-heelPad.x,dz=toePad.z-heelPad.z
    const span=Math.hypot(dx,dz)
    if(span<.06||span>.39)return
    const rise=ground(at.x+toePad.x,at.z+toePad.z)-ground(at.x+heelPad.x,at.z+heelPad.z)
    const even=1-T.MathUtils.smoothstep(Math.abs(rise),.019,.063)
    if(!even)return
    stepTurn.setFromAxisAngle(rollAxis.set(dz/span,0,-dx/span),-.16*pressure*even)
    at.add(heelPad).sub(heelPad.applyQuaternion(stepTurn))
    boot.parent.getWorldQuaternion(parentTurn)
    boot.quaternion.premultiply(groundTurn.copy(parentTurn).invert().multiply(stepTurn).multiply(parentTurn))
  }
  // Carry pressure from the pivot to the returning boot as it plants.
  // Use the same distribution in the kick, guard and follow-up punch.
  function landingPressure(i,load){
    if(!load)return 0
    const transfer=T.MathUtils.smoothstep(landingAge,-.014,.045)
    const bias=T.MathUtils.lerp(-.68,.29,transfer)
    return load*(1+(i?-1:1)*landingSide*bias)
  }
  const guardPressure=new V()
  const stanceTargets=[new V(),new V()]
  let guardRise=0
  function stance(f,dt,moving,release,guardLoad,landingLoad){
    if(f.preview||f.down!=null||f.fall>0||moving>.06||f.evade>0||release>=1||dt<=0){
      plantWeight=0
      soles.fill(null)
      return
    }
    plantWeight=Math.min(1,plantWeight+dt*9)
    const weight=plantWeight*(1-release)
    const planted=!f.attack&&!f.heldBy&&!(f.stun>0)
    let transfer=0
    if(planted&&guardLoad&&soles[0]&&soles[1]){
      const base=new V().subVectors(soles[1],soles[0])
      base.y=0
      transfer=T.MathUtils.clamp(base.dot(guardPressure)/Math.max(.24,base.length()),-guardLoad,guardLoad)
    }
    // Both feet constrain a single pelvis. The guard tuck, shoulder
    // slip and two overlapping impacts can all lower it in one pose.
    // Preserve room for the first catch and yield further under load.
    const brace=planted?T.MathUtils.smoothstep(guardPhase,0,1)*(1-release):0
    // Replace the carried height only once both feet can be measured.
    if(planted)model.position.y-=guardRise
    let drop=0,rise=0,room=Infinity
    for(let i=0;i<2;i++){
      const [,,boot,sole]=legs[i]
      const p=boot.getWorldPosition(new V())
      let anchor=soles[i]
      if(!anchor||Math.hypot(anchor.x-p.x,anchor.z-p.z)>.39){
        anchor=soles[i]=p.clone()
        if(facingAtPlant[i]!=null)facingAtPlant[i]=f.root.rotation.y
      }
      const surface=T.MathUtils.clamp(foothold(f.p,anchor,.23),f.p.y-.23,f.p.y+.23)
      anchor.y=surface+sole
      const target=stanceTargets[i].copy(anchor)
      if(planted){
        pivotBoot(i,f.root.rotation.y,0)
        guardFoot(i,target,surface,0,weight,null,1)
        anchor.y=target.y
        // Rolling off the front of the boot moves the ankle. Include
        // that displacement in reach without moving the foot anchor.
        const share=i?transfer:-transfer
        if(share<0)guardRoll(i,target,-share*weight)
        const slope=T.MathUtils.smoothstep(Math.abs(surface-f.p.y),.008,.06)
        const pressure=landingPressure(i,landingLoad)
        const reachWeight=Math.max(slope,stanceShift,guardLoad,pressure)
        const load=Math.max(pressure,guardLoad+share*.55)
        if(reachWeight||brace){
          const reach=legDrop(i,target,p,.28+.16*load)
          drop=Math.max(drop,reachWeight*reach)
          if(brace){
            room=Math.min(room,-reach)
            const flex=.94+.32*T.MathUtils.clamp(load,0,1)
            rise=Math.max(rise,-legDrop(i,target,p,flex))
          }
        }
      }
    }
    // On a slope the downhill leg can reach full extension first.
    // Prefer contact there, even if the uphill knee has to fold more.
    if(planted){
      guardRise=weight*brace*Math.max(0,Math.min(room,rise,.095*supportLength))
      model.position.y+=guardRise
    }
    model.position.y-=Math.min(drop,.1)*weight
    for(let i=0;i<2;i++){
      const [hip,knee,boot]=legs[i],target=stanceTargets[i]
      const p=boot.getWorldPosition(new V())
      const steer=planted&&facingAtPlant[i]!=null
        ? .69*T.MathUtils.smoothstep(Math.abs(angleGap(f.root.rotation.y-facingAtPlant[i])),.025,.38):0
      const share=i?transfer:-transfer
      const pole=loadedKnee(f,i,target,p,Math.max(landingPressure(i,landingLoad),
        guardLoad+.38*share,steer,planted?.42*stanceShift:0),planted)
      solve(hip,knee,boot,target,weight,pole)
    }
  }
  const ankle=side=>model.parent.worldToLocal(legs[side][2].getWorldPosition(new V()))
  let guardPhase=0,stanceShift=0,bounceWeight=0
  let last=-1,anchor=null,cycle=null,plant=null,ball=null,forefoot=null
  // The boot turns around the metatarsals. Use the rig's toe offset
  // so a long wrestling boot and a bare foot can share the same pivot.
  // The ankle can be offset to one side of the sole. Use the actual
  // forefoot for position and the heel-to-pad line for knee heading.
  function pivotSole(i,ankle){
    const heel=new V(),pad=new V()
    if(floorPoints[i].sample(heel,pad)){
      const direction=pad.clone().sub(heel)
      const span=Math.hypot(direction.x,direction.z)
      const offset=pad.sub(ankle)
      const length=Math.hypot(offset.x,offset.z)
      if(span>.064&&span<.39&&length>.035&&length<.32){
        const pitch=Math.atan2(direction.y,span)
        direction.y=0
        return {direction,offset,pitch,lever:new V(offset.x,0,offset.z)}
      }
    }
    const toe=legs[i][2].children.find(o=>o.isBone)
    if(!toe)return null
    const lever=toe.getWorldPosition(new V()).sub(ankle)
    lever.y=0
    if(lever.length()<.044||lever.length()>.32)return null
    return {direction:lever.clone(),lever:lever.multiplyScalar(.78)}
  }
  function pivotFoot(f,support,phase,plant){
    const [hip,knee,boot,sole]=legs[support]
    const ankle=boot.getWorldPosition(new V())
    const contact=pivotSole(support,ankle)
    if(!contact)return
    const {direction,lever,offset}=contact
    if(!ball)ball=plant.clone().add(lever)
    const amount=T.MathUtils.smoothstep(phase,.19,.32)*(1-T.MathUtils.smoothstep(phase,.69,.874))
    const source=f.attack.round?(f.attack.rib?bodyKick:high):push
    const recorded=source?.heelRise?.(phase)
    const authored=f.attack.round?.21:.09
    let lift=authored*amount
    let rise=(lever.length()+.081)*Math.sin(lift)
    const axis=new V(direction.z,0,-direction.x).normalize()
    // Transfer the change in pitch to the sole, not the ankle bone.
    // Measure the pad's arc around the ankle before the slope pass.
    if(offset){
      if(Number.isFinite(recorded)){
        const pitch=T.MathUtils.lerp(authored,Math.min(recorded,.41),.84)
        lift=T.MathUtils.clamp(pitch+contact.pitch,-.22,.43)*amount
      }
      const rotated=offset.clone().applyAxisAngle(axis,lift)
      rise=offset.y-rotated.y
      lever.x=rotated.x
      lever.z=rotated.z
    }
    const roll=new Q().setFromAxisAngle(axis,lift)
    const turn=roll.clone().multiply(boot.getWorldQuaternion(new Q()))
    const shift=ball.clone().sub(lever).sub(ankle)
    shift.y=0
    const target=ankle.clone().addScaledVector(shift.clampLength(0,.134),amount)
    const y=f.p.y+T.MathUtils.clamp(ground(target.x,target.z)-f.p.y,-.26,.26)
    target.y=T.MathUtils.lerp(ankle.y,y+sole,amount)+rise
    // Release the ankle, knee and heel together at a ledge instead of
    // dropping all three corrections on the first frame past 20 cm.
    const hold=1-T.MathUtils.smoothstep(target.distanceTo(ankle),.15,.2)
    if(!hold)return
    if(hold<1)turn.slerp(boot.getWorldQuaternion(new Q()),1-hold)
    solve(hip,knee,boot,target,hold,null,true,false,{direction,weight:amount*hold})
    boot.quaternion.copy(boot.parent.getWorldQuaternion(new Q()).invert().multiply(turn))
  }
  const floorPoints=footprints(model,legs)
  // The straight clips add a forward weight shift after the entry
  // step. Spend only the part that still fits behind a raised guard.
  // Measure before planting either leg so both knees share the change.
  function checkDrive(f,u){
    const a=f.attack,b=a.target
    if(a.hook||u<=.12||u>=.81)return
    // Keep the last measurement if the guard drops mid-swing. The
    // recoil below releases it without a one-frame lurch forward.
    if(u<=.45&&!a.done&&b?.block&&b.en>7&&b.evade<=0&&!b.fall&&b.hp>0){
      const axis=new V(0,0,1).applyQuaternion(f.root.quaternion)
      const goal=b.targets.head.getWorldPosition(new V()).addScaledVector(axis,-.205)
      goal.y+=.025
      intercept(b.targets.arms,goal,axis)
      const [shoulder,elbow,wrist]=arms[a.cross?1:0].map(bone=>bone.getWorldPosition(new V()))
      const span=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
      const line=goal.sub(shoulder)
      const along=line.dot(axis)
      const offAxis=line.addScaledVector(axis,-along).lengthSq()
      const reach=Math.sqrt(Math.max(0,(.94*span)**2-offAxis))
      a.guardRoom=along-reach
      // Do not chase an opponent who moves out of range or pull the
      // torso back farther than the extra forward drive in this clip.
      a.shortening=T.MathUtils.clamp(reach-along,0,.135)*
        T.MathUtils.smoothstep(along,.03,.19)
    }
    if(!a.shortening)return
    const load=T.MathUtils.smoothstep(u,.12,.438)
    const release=T.MathUtils.smoothstep(u,.49,.81)
    model.position.z-=Math.min(.15*Math.sin(Math.PI*u),a.shortening*load*(1-release))
  }
  const punchFeet=[{},{}]
  function punchStep(f,attack,phase,moving,landingLoad){
    const {start,feet}=attack
    const recorded=punchPose(attack,phase)?.feet
    const ramp=(a,b)=>T.MathUtils.smoothstep(phase,a,b)
    const travel=f.p.clone().sub(start)
    travel.y=0
    const distance=travel.length()
    // The lead foot advances during the entry. The rear stays on its
    // ball through the turn and gathers under the hip as the hand returns.
    const shift=T.MathUtils.smoothstep(distance,0,.17)
    const pivot=ramp(.11,.41)*(1-ramp(.57,.9))
    // A punch thrown in place has no gathering step. Release pressure
    // with actual travel and never pull a returning fighter back to the
    // original toe mark after a shove or a change of direction.
    attack.stride=Math.max(attack.stride??0,distance)
    const staying=1-T.MathUtils.smoothstep(attack.stride,.012,.095)
    model.updateMatrixWorld(true)
    let drop=0
    for(let i=0;i<2;i++){
      const boot=legs[i][2]
      const foot=punchFeet[i]
      foot.target=null
      const mark=feet[i]
      const step=i?(feet[0].press?ramp(.468,.738):ramp(.49,.92)):ramp(0,.31)
      const end=boot.getWorldPosition(new V())
      // As the rear shoulder comes through, let the heel rise over
      // the ball before solving reach. Keep any stronger roll already
      // in the clip. The front knee takes the load until recoil.
      const transfer=attack.cross&&!mark.airborne?pivot:0
      const target=mark.at.clone().addScaledVector(travel,step)
      const bearing=i?1-step*(1-staying):staying
      // Only correct the turn missing from the base pose. Rotate before
      // measuring the pad so its world anchor survives the heel sweep.
      if(i&&recorded&&bearing&&pivot&&mark.pivot&&mark.toe){
        const toe=mark.toe.getWorldPosition(new V()).sub(end)
        const from=mark.lever
        const current=Math.atan2(from.z*toe.x-from.x*toe.z,from.x*toe.x+from.z*toe.z)
        const error=angleGap(recorded.yaw-current)
        const trust=1-T.MathUtils.smoothstep(Math.abs(error),.69,1.36)
        const yaw=T.MathUtils.clamp(error,-.38,.38)*pivot*bearing*trust*.81
        const local=turnAxis.clone().applyQuaternion(boot.parent.getWorldQuaternion(new Q()).invert())
        boot.quaternion.premultiply(new Q().setFromAxisAngle(local,yaw))
      }
      const heel=recorded?T.MathUtils.lerp(.26,recorded.lift,.84):.26
      const drivePad=i&&transfer&&bearing&&mark.pivot
        ?rollSole(i,boot,transfer*bearing,heel,true,target):null
      const ball=mark.toe
      if(ball){
        const lever=ball.getWorldPosition(new V()).sub(end)
        const arc=mark.lever.clone().sub(lever)
        arc.y=0
        target.addScaledVector(arc.clampLength(0,.122),.78*pivot)
      }
      // Keep up with manual movement without pulling a leg past its reach.
      const trail=travel.clone().multiplyScalar(1-step)
      if(trail.length()>.245)target.addScaledVector(trail,1-.245/trail.length())
      if(moving>.05)target.lerp(end,.38)
      // Rotate both ankles around the skinned contact pads on a planted
      // cross. A stepping lead foot hands off to its new mark below.
      let pressure=0
      if(mark.pivot&&bearing>0&&(i||!mark.press)){
        const ballSite=drivePad||new V()
        if(drivePad||floorPoints[i].sample(new V(),ballSite)){
          const correction=mark.pivot.clone().sub(ballSite).add(end).sub(target)
          correction.y=0
          const drift=correction.length()/supportLength
          pressure=bearing*(1-T.MathUtils.smoothstep(drift,.105,.254))
          target.addScaledVector(correction,pressure)
        }
      }
      // On a moving punch the front foot has already landed when the
      // shoulder drives through. Turn around the ball of the foot until
      // the rear leg catches up. Keep the anchor through hit slowdown.
      let gatherLift=0
      if(i===0&&phase>=.31&&phase<.985&&(mark.press||moving>.05||staying<.5)){
        const pad=new V()
        if(floorPoints[i].sample(new V(),pad)){
          pad.sub(end)
          pad.y=0
          const site=target.clone().add(pad)
          if(!mark.press&&phase<=.46)mark.press=site.clone()
          if(mark.press){
            const correction=mark.press.clone().sub(site)
            correction.y=0
            // A shove or a change of direction can take the root
            // outside the support leg's reach. Slide the anchor with
            // that excess instead of snapping back on the next step.
            const drift=correction.length()
            const limit=.19*supportLength
            if(drift>limit){
              correction.setLength(limit)
              mark.press.copy(site).add(correction)
            }
            // Return the trailing foot to the ground before the
            // lead boot picks up again. One leg always bears weight.
            const release=ramp(.74,.985)
            target.addScaledVector(correction,1-release)
            gatherLift=.046*height*T.MathUtils.smoothstep(drift,.038,.16)*Math.sin(Math.PI*release)
          }
        }
      }
      // Hand off the last running contact after the animated toe turn.
      // The leading boot releases first as it starts the entry step.
      const hold=mark.stridePad?strideContact(i,target,end,phase,!i,mark.stridePad):0
      const lift=shift*(i?.054:.073)*Math.sin(Math.PI*step)*(1-hold)+gatherLift
      const blend=mark.airborne?1-ramp(0,.27):0
      const plantedWeight=(1-blend)*(1-T.MathUtils.smoothstep(lift,.004,.046))
      const floor=T.MathUtils.clamp(foothold(f.p,target,.22,plantedWeight),f.p.y-.22,f.p.y+.22)
      const bottom=floorPoints[i](target,ground)
      if(!Number.isFinite(bottom))continue
      target.y=end.y+floor-bottom+lift
      target.lerp(end,blend)
      foot.target=target
      foot.planted=plantedWeight
      const planted=mark.press?1-ramp(.74,.985):1-T.MathUtils.smoothstep(distance,.18,.34)
      const leadLoad=i?0:.67*transfer*step*planted
      foot.load=Math.max(landingPressure(i,landingLoad),.54*pressure*pivot,leadLoad,.48*hold)
      // Measure both legs before moving the pelvis. The lower foot
      // can run out of reach while the other is already on the ground.
      const minimum=legDrop(i,target,end)
      // Keep the measured bend on the loaded leg. Release it during
      // the gathering step rather than pulling the pelvis down in air.
      let flex=.52*foot.load
      if(recorded&&!mark.airborne){
        const support=i?bearing:step*planted
        const blend=pivot*support*(1-T.MathUtils.smoothstep(moving,.05,.42))
        flex=T.MathUtils.lerp(flex,T.MathUtils.clamp(recorded.flex[i],.14,.86),.83*blend)
      }
      const bent=flex>0?legDrop(i,target,end,flex):minimum
      drop=Math.max(drop,(1-blend)*Math.max(minimum,bent))
    }
    model.position.y-=Math.min(drop,.087*supportLength)
    let supportGap=Infinity
    for(let i=0;i<2;i++){
      const {target,load,planted}=punchFeet[i]
      if(!target)continue
      const [hip,knee,boot]=legs[i]
      const end=boot.getWorldPosition(new V())
      const pole=loadedKnee(f,i,target,end,load,planted)
      solve(hip,knee,boot,target,1,pole,true,false)
      const landed=soles[i]=boot.getWorldPosition(new V())
      const surface=f.p.y+T.MathUtils.clamp(ground(landed.x,landed.z)-f.p.y,-.22,.22)
      supportGap=Math.min(supportGap,floorPoints[i](landed,ground)-surface)
    }
    // A straight knee can run out of reach during entry. Settle the
    // shared root by the remaining gap without stretching either leg.
    if(Number.isFinite(supportGap)){
      const settle=T.MathUtils.clamp(supportGap,-.025,.068)
      model.position.y-=settle
      for(const sole of soles)if(sole)sole.y-=settle
    }
    plantWeight=1
  }
  const entry=[new V(),new V()]
  const entryLift=[0,0]
  const stridePads=[null,null]
  // Keep the part of the boot that carried the last stride stationary.
  // A heel strike and a toe-off have very different ankle trajectories.
  function strideContact(i,at,ankle,phase,striking,pad=stridePads[i]){
    if(!pad||phase>=.28)return 0
    const heel=new V(),toe=new V()
    if(!floorPoints[i].sample(heel,toe))return 0
    const now=heel.lerp(toe,pad.front)
    const drift=pad.site.clone().sub(now).add(ankle).sub(at)
    drift.y=0
    // Let a long lunge or sharp turn break contact smoothly rather
    // than pulling the knee across the other leg to keep the lock.
    const release=striking?T.MathUtils.smoothstep(phase,.112,.206):
      T.MathUtils.smoothstep(phase,.159,.28)
    const weight=pad.weight*(1-release)*(1-T.MathUtils.smoothstep(drift.length(),.103,.247))
    at.addScaledVector(drift,weight)
    return weight
  }
  let wasRunning=false
  const touchdown=[null,null]
  const landingAxis=new V(),landingShift=new V()
  const returningFeet=[{},{}]
  let landingPad=null
  function rollSole(i,boot,amount,angle,liftOnly=false,site=null){
    const heel=new V(),pad=new V()
    if(!floorPoints[i].sample(heel,pad))return null
    const line=pad.clone().sub(heel)
    const span=Math.hypot(line.x,line.z)
    if(span<.064||span>.39)return null
    // Sample the landing patch before IK moves the ankle there.
    // Leave the pad itself in world space for the toe lock below.
    const offset=site?site.clone().sub(boot.getWorldPosition(new V())):null
    const dx=offset?.x??0,dz=offset?.z??0
    const grade=(ground(pad.x+dx,pad.z+dz)-ground(heel.x+dx,heel.z+dz))/span
    // Let the existing sole solver handle kerbs and sharp ledges.
    const blend=amount*(1-T.MathUtils.smoothstep(Math.abs(grade),.38,.68))
    if(blend>0){
      const pitch=Math.atan2(line.y,span)
      const target=Math.atan(grade)-angle
      const delta=T.MathUtils.clamp(target-pitch,-.38,liftOnly?0:.38)*blend
      const axis=new V(line.z,0,-line.x).normalize()
      aim(boot,line.clone(),line.applyAxisAngle(axis,-delta))
      floorPoints[i].sample(heel,pad)
    }
    return pad
  }
  // Guide the returning boot past the standing calf. Measure heel and
  // toe against the actual shin segment so an extended foot in front
  // of the leg keeps its original arc. Separate along the hip line
  // even when the heel has already crossed to the inside.
  function clearCalf(i,at,amount){
    const [hip,knee,ankle]=legs[1-i]
    const out=legs[i][0].getWorldPosition(new V()).sub(hip.getWorldPosition(new V()))
    out.y=0
    if(out.lengthSq()<.0025)return false
    out.normalize()
    const base=ankle.getWorldPosition(new V())
    const shin=knee.getWorldPosition(new V()).sub(base)
    const span=Math.max(.001,shin.lengthSq())
    const heel=new V(),toe=new V()
    const points=floorPoints[i].sample(heel,toe)?[at,heel,toe]:[at]
    const radius=.163*supportLength
    let move=0
    for(const point of points){
      const gap=point.clone().sub(base)
      gap.addScaledVector(shin,-T.MathUtils.clamp(gap.dot(shin)/span,0,1))
      const side=gap.dot(out)
      const across=gap.addScaledVector(out,-side).length()
      const proximity=1-T.MathUtils.smoothstep(across,.46*radius,radius)
      move=Math.max(move,proximity*(radius-side))
    }
    if(move<=.0005)return false
    at.addScaledVector(out,amount*Math.min(move,.088*supportLength))
    return true
  }
  function landKick(f,phase,support,landingLoad){
    const plantedLength=legLengths[support]
    // Leave extension to align(). Set the returning boot's pitch
    // before sampling the lowest skinned point for floor clearance.
    model.updateMatrixWorld(true)
    const ramp=(a,b)=>T.MathUtils.smoothstep(phase,a,b)
    const source=f.attack.round?(f.attack.rib?bodyKick:high):push
    const flight=source?.footFlight?.(phase)
    const follow=f.attack.done&&!f.attack.landed ? .42 : 1
    let drop=0
    for(let i=0;i<2;i++){
      const foot=returningFeet[i]
      foot.at=null
      const striking=i!==support
      if(striking&&phase>.312&&phase<.726)continue
      const boot=legs[i][2]
      const at=boot.getWorldPosition(new V())
      const start=stridePads[i]&&phase<.28?at.clone():null
      // Tilt the pivot with the terrain before measuring the pressure
      // pad. Keep the heel lift from pivotFoot and let the skinned
      // sole below determine height once, after the turn.
      if(!striking){
        const weight=1-T.MathUtils.smoothstep(entryLift[i],.025,.14)*(1-ramp(0,.155))
        if(weight>0)followGround(i,at,ground(at.x,at.z),0,weight,null,1)
      }
      // The pressure pad moves with the skinned boot as the heel
      // rolls up. Recheck the contact after banking on the slope. Keep that
      // patch in place as the heel unwinds. The other foot cannot
      // take weight until landKick records the grounded stance.
      let pinned=false
      if(!striking&&phase>=.305&&!touchdown[i]){
        const pad=new V()
        if(floorPoints[i].sample(new V(),pad)){
          if(!forefoot)forefoot=pad.clone()
          else{
            const drift=forefoot.clone().sub(pad)
            drift.y=0
            const distance=drift.length()
            if(distance>.0003){
              // Keep the ball planted through the strike. If a collision
              // carries the hip too far, slide the contact only by the
              // excess so recoil cannot pull the foot back to a stale mark.
              const reach=.067*plantedLength
              if(distance>reach){
                forefoot.addScaledVector(drift,reach/distance-1)
                drift.multiplyScalar(reach/distance)
              }
              at.add(drift)
              pinned=true
            }
          }
        }
      }
      // Step the pivot foot under the hip while the other foot still
      // carries weight. Release the kicking leg after the step lands.
      const step=ramp(0,.155)
      // The trailing foot may already be in flight. Let it swing
      // under the knee instead of waiting behind the hip for a plant.
      const airborne=T.MathUtils.smoothstep(entryLift[i],.035,.16)
      const transfer=striking?ramp(.145-.096*airborne,.294):step
      if(transfer<1){
        const from=entry[i]
        const dx=from.x-at.x,dz=from.z-at.z
        const hold=(1-transfer)*Math.min(1,.34/Math.max(.001,Math.hypot(dx,dz)))
        at.x+=hold*dx
        at.z+=hold*dz
      }
      const pressure=start?strideContact(i,at,start,phase,striking):0
      if(pressure>0)pinned=true
      // Keep the landing patch fixed while both knees take the load.
      // Release a stale contact if collision response displaces the rig.
      const mark=touchdown[i]
      const roll=ramp(.811,.926)*(1-ramp(kickPlant,.999))
      // Bring the returning boot onto the same slope as the next
      // stance before the ball touches down. The toe roll below aims
      // at an absolute pitch, leaving the cross-slope bank intact.
      const validMark=mark&&Math.hypot(mark.x-at.x,mark.z-at.z)<.19
      const site=validMark?mark:at
      if(striking&&phase>.811){
        const surface=ground(site.x,site.z)
        const weight=ramp(.811,kickPlant)*(1-T.MathUtils.smoothstep(Math.abs(surface-f.p.y),.16,.23))
        if(weight>0)followGround(i,site,surface,0,weight,null,1)
      }
      const toeAngle=f.attack.round?.214:.134
      // Land ball first so the pressure pad can remain fixed while the
      // heel lowers. The grade is applied separately inside rollSole.
      const pitch=flight?T.MathUtils.lerp(toeAngle,T.MathUtils.clamp(flight.pitch,.048,.34),.77*follow):toeAngle
      const pad=striking&&(roll>0||landingPad)?rollSole(i,boot,roll,pitch,false,site):null
      if(striking&&!mark&&phase>.726&&phase<kickPlant){
        const guide=ramp(.726,.793)*(1-ramp(.852,kickPlant))
        if(clearCalf(i,at,guide))pinned=true
      }
      if(validMark){
        if(pad&&landingPad&&Math.hypot(landingPad.x-pad.x,landingPad.z-pad.z)<.19){
          at.x+=landingPad.x-pad.x
          at.z+=landingPad.z-pad.z
        }else{
          at.x=mark.x
          at.z=mark.z
          if(striking)landingPad=null
        }
        pinned=true
      }else if(mark){
        touchdown[i]=null
        if(striking)landingPad=null
      }
      const beforeX=at.x,beforeZ=at.z
      const surface=foothold(f.p,at,.23,striking?ramp(.811,kickPlant):1)
      const floor=T.MathUtils.clamp(surface,f.p.y-.23,f.p.y+.23)
      if(at.x!==beforeX||at.z!==beforeZ){
        pinned=true
        touchdown[i]=null
        if(striking)landingPad=null
        else forefoot=null
      }
      const gap=floorPoints[i](at,ground)-floor
      if(!Number.isFinite(gap))continue
      const contactY=at.y-gap
      // Pick up the toe as the knee chambers. On recovery, let the
      // heel pass under the hip before transferring weight back to it.
      const rise=.15*ramp(.15,.269)
      const sink=.155*(1-ramp(.774,kickPlant))
      // Settle an airborne support boot into the pivot. A lifted
      // striking foot carries its clearance straight into the chamber.
      const strideLift=entryLift[i]
      const fold=T.MathUtils.smoothstep(phase,0,.269)
      const carry=T.MathUtils.lerp(strideLift,.15*airborne,fold)
      let clearance=striking?(phase<.269?Math.max(rise,carry):Math.min(rise,sink)):
        strideLift*(1-step)+.038*4*step*(1-step)*(1-airborne)*(1-pressure)
      if(striking&&flight&&phase<kickPlant){
        // Match the performer's lift in leg lengths. Fade out at the
        // free swing on both sides so the contact solver takes over
        // without a step. Keep stride clearance when entering at speed.
        const early=phase<.312
        const amount=early?ramp(.105,.219)*(1-ramp(.269,.312)):ramp(.726,.808)*follow
        const measured=Math.min(.29,flight.gap)*legLengths[i]
        const floorGap=early?Math.max(carry,.47*rise):.29*clearance
        clearance=T.MathUtils.lerp(clearance,Math.max(floorGap,measured),.84*amount)
      }
      const dy=clearance-gap
      // The knee is free through the swing. Only pull the ankle down
      // once the heel is passing under the pelvis on the return.
      const settle=ramp(.843,kickPlant)
      const correction=striking&&dy<0?dy*(1-transfer+settle):dy
      foot.at=at
      foot.contactY=contactY
      foot.pad=pad
      const landing=landingPressure(i,landingLoad)
      foot.load=Math.max(landing,.68*pressure)
      foot.adjust=pinned||transfer<1||landingLoad||Math.abs(correction)>.0005
      at.y+=T.MathUtils.clamp(correction,-.24,.24)
      if(settle>0){
        // Keep a soft knee as the heel comes down. Match the stance
        // solver at the clip boundary so the shin never locks first.
        const flex=.28+.16*landing
        drop=Math.max(drop,legDrop(i,at,boot.getWorldPosition(new V()),flex))
      }
    }
    // Both targets must be reachable at the same hip height. Settle
    // over the lower foot before solving either knee, in either stance.
    drop=ramp(.843,kickPlant)*Math.min(drop,.1,.11*supportLength)
    // Measure reach after the sole has rolled onto its actual pressure
    // pad. Pinning the toe can move the ankle away from the hip again,
    // especially for a bare foot or a pivot across a slope.
    const planted=returningFeet[support].at
    // Load the standing leg while the other toe still carries pressure.
    // Keep both ankle targets fixed and fade out before strike alignment.
    const gather=ramp(0,.14)*(1-ramp(.16,.308))
    if(gather>0&&source?.supportOffset&&planted){
      const centre=legs[0][0].getWorldPosition(new V()).lerp(legs[1][0].getWorldPosition(new V()),.5)
      const toward=planted.clone().sub(centre)
      toward.y=0
      const gap=toward.length()-plantedLength*source.supportOffset(phase)
      const grounded=1-T.MathUtils.smoothstep(entryLift[support],.025,.14)
      const travel=gather*grounded*T.MathUtils.clamp(gap,0,.085*plantedLength)
      if(travel>0){
        toward.normalize().applyQuaternion(f.root.quaternion.clone().invert())
        model.position.addScaledVector(toward,travel)
        for(const [i,foot] of returningFeet.entries()){
          if(!foot.at)continue
          const end=legs[i][2].getWorldPosition(new V())
          drop=Math.max(drop,Math.min(travel,legDrop(i,foot.at,end)))
          foot.adjust=true
        }
      }
    }
    const pivot=ramp(.19,.32)*(1-ramp(.69,.874))
    // Let the standing knee absorb the return until the two-foot
    // landing solver has taken over the full reach correction.
    const supportLoad=ramp(.19,.32)*(1-ramp(.843,kickPlant))
    if(planted&&supportLoad>0){
      // Follow the performer's lateral transfer over the planted ankle.
      // Preserve the forward drive calculated from the opponent's range.
      // Hand off before the returning boot needs its own ground target.
      const balance=ramp(.26,.393)*(1-ramp(.603,.756))
      if(balance>0&&source?.supportSide){
        const centre=legs[0][0].getWorldPosition(new V()).lerp(legs[1][0].getWorldPosition(new V()),.5)
        const across=new V(1,0,0).applyQuaternion(f.root.quaternion)
        const offset=planted.clone().sub(centre).dot(across)/plantedLength
        const error=offset-source.supportSide(phase)
        const transfer=.076*plantedLength*Math.tanh(error/.105)*balance
        model.position.x+=transfer
        for(const foot of returningFeet)if(foot.at)foot.adjust=true
      }
      const load=ramp(.24,.4)*(1-ramp(.56,.74))
      const minimum=.24+load*(f.attack.round?.16:.09)
      const flex=T.MathUtils.clamp(source?.supportBend?.(phase)??minimum,minimum,.79)
      const end=legs[support][2].getWorldPosition(new V())
      const settle=legDrop(support,planted,end,flex)
      const supportDrop=supportLoad*T.MathUtils.clamp(settle,0,.082*plantedLength)
      drop=phase>.843?drop+supportDrop:Math.max(drop,supportDrop)
    }
    model.position.y-=drop
    for(let i=0;i<2;i++){
      const {at,contactY,pad,load,adjust}=returningFeet[i]
      if(!at)continue
      const [hip,knee,boot]=legs[i]
      const recorded=i===support&&pivot>0&&source?.standingKnee?.(phase)
      if(adjust||drop>0||recorded){
        const end=boot.getWorldPosition(new V())
        const pole=load?loadedKnee(f,i,at,end,load):null
        // The last floor correction can straighten the standing knee.
        // Carry the foot heading into that solve while the hinge is weak.
        let guide=null
        if(i===support&&pivot>0){
          const direction=pivotSole(i,end)?.direction
          if(direction){
            const origin=hip.getWorldPosition(new V())
            const axis=end.clone().sub(origin).normalize()
            const bend=knee.getWorldPosition(new V()).sub(origin).projectOnPlane(axis).length()
            const weak=1-T.MathUtils.smoothstep(bend/plantedLength,.036,.112)
            let influence=weak
            if(recorded){
              // The capture and this fighter can have different hip
              // offsets, leg lengths and ground slopes. Carry the knee
              // around the new leg axis without rotating the boot.
              const line=at.clone().sub(origin).normalize()
              const from=recorded.axis.applyQuaternion(f.root.quaternion)
              const trust=T.MathUtils.smoothstep(recorded.bend.length(),.028,.105)*
                T.MathUtils.smoothstep(from.dot(line),.48,.91)
              if(trust>0&&direction.lengthSq()>.0004){
                const captured=recorded.bend.applyQuaternion(f.root.quaternion)
                  .applyQuaternion(new Q().setFromUnitVectors(from,line)).projectOnPlane(line).normalize()
                const facing=direction.clone().projectOnPlane(line).normalize()
                const turn=Math.atan2(line.dot(facing.clone().cross(captured)),facing.dot(captured))
                const blend=trust*(1-T.MathUtils.smoothstep(Math.abs(turn),.84,1.67))
                // Allow the knee to lead the pivot, but keep it on the
                // same side as the toes when a block changes the stance.
                direction.applyAxisAngle(line,T.MathUtils.clamp(turn,-.55,.55)*blend)
                influence=Math.max(weak,.88*blend)
              }
            }
            if(influence>0)guide={direction,weight:influence*pivot}
          }
        }
        solve(hip,knee,boot,at,1,pole,true,false,guide)
      }
      // Restore the stance anchors at touch-down, before the next
      // input can start a second kick from the opposite leg.
      if(phase>=kickPlant){
        const landed=boot.getWorldPosition(new V())
        if(Math.abs(landed.y-contactY)<.012){
          touchdown[i]??=landed
          if(pad&&!landingPad){
            const planted=new V()
            if(floorPoints[i].sample(new V(),planted))landingPad=planted
          }
          soles[i]=landed.clone()
          plantWeight=1
        }
      }
    }
    // Measure the line of support once, before a chained attack can
    // replace either anchor. Keep the line in world space through yaw.
    if(phase>=kickPlant&&touchdown[0]&&touchdown[1]&&!landingAxis.lengthSq()){
      landingAxis.subVectors(touchdown[0],touchdown[1])
      landingAxis.y=0
      if(landingAxis.lengthSq()<.0225)landingAxis.setScalar(0)
      else landingAxis.normalize()
    }
  }
  // Blend from an upright scull into a head-up crawl. Place the head
  // after rolling the body so the mouth stays above the waterline on
  // different rigs. All stroke targets are relative to the live joints.
  const swimBed=(x,z)=>riverUnderpass(x,z)?earth(x,z):groundBelowSpan(x,z)
  function swimPose(f){
    const w=f.swim,pace=f.paddle,beat=f.stroke
    // Let the land clip fall away with depth. Leave the clip history
    // intact so the first step out of the shallows can blend back in.
    for(const [bone,track] of tracks)bone.quaternion.slerp(track.rest,w)
    model.position.x*=1-w
    const lean=(.22+1.02*pace)*w
    const roll=.13*pace*Math.sin(beat-.35)*w
    const twist=.32*pace*Math.sin(beat+.31)*w
    model.rotation.x+=lean
    model.rotation.z+=roll
    // Fit one water plane to the torso and all four stroke targets.
    // Fade it in as the feet unload and keep treading more upright.
    const inverseRoot=f.root.quaternion.clone().invert()
    const slope=f.waveSlope.clone().applyQuaternion(inverseRoot).clampLength(0,.19)
    const normal=new V(-slope.x,1,-slope.z).normalize()
    const floatTurn=new Q().setFromUnitVectors(new V(0,1,0),normal)
    floatTurn.slerp(new Q(),1-w*(.32+.68*pace))
    model.quaternion.premultiply(floatTurn)
    const strokeFrame=f.root.quaternion.clone().multiply(floatTurn)
    waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,twist))
    const breath=T.MathUtils.smoothstep(Math.sin(beat+.45),.25,.98)*pace*w
    neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,.51*breath-twist))
    neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,-.82*lean))
    const head=targets.head.getWorldPosition(new V())
    const shift=head.clone().sub(f.p).applyQuaternion(inverseRoot)
    model.position.z+=w*(.47*pace-shift.z)
    const waterline=f.surfaceY+slope.x*shift.x+slope.z*.47*pace
    model.position.y+=w*(waterline+.245-.075*pace+.045*breath+.027*Math.cos(2*beat)-head.y)
    const local=(x,y,z)=>new V(x,y,z).applyQuaternion(strokeFrame)
    for(let i=0;i<2;i++){
      const side=i?-1:1,a=beat+i*Math.PI
      const swing=Math.sin(a),sweep=Math.cos(a)
      const lift=Math.max(0,swing),pull=Math.max(0,-swing)
      const shoulder=arms[i][0].getWorldPosition(new V())
      // The wrist trails a raised elbow on recovery, enters ahead of
      // the shoulder and sweeps under the chest on the power stroke.
      const reach=local(side*(.56+.13*swing),-.32+.13*swing,.26-.27*sweep)
      reach.lerp(local(side*(.11+.36*lift-.17*pull),
        -.23+.38*lift-.55*pull,.055-.9*sweep-.13*lift*lift),pace).clampLength(0,.985)
      const elbow=local(side*.56,-.27+pace*(.42+.82*lift),-.19-.31*lift*pace)
      solve(...arms[i],shoulder.addScaledVector(reach,armSpans[i]),w,elbow,false,true)
      const [hip,knee,boot]=legs[i]
      const kick=beat*3+i*Math.PI
      const flutter=Math.sin(kick-.48)
      const fold=.5+.5*Math.cos(kick)
      const trail=local(side*.135,-.76+.13*flutter,-.21+.054*flutter)
      trail.lerp(local(side*.092,-.18+.16*flutter,-.96+.084*fold),pace).clampLength(0,.992)
      const ankle=hip.getWorldPosition(new V()).addScaledVector(trail,legLengths[i])
      const pole=local(side*.12,-pace,.98-pace*.7)
      solve(hip,knee,boot,ankle,w,pole,true)
      // The trailing foot can still be over the bank after the shoulders
      // are afloat. Check the actual boot against the bed under that foot,
      // excluding bridge decks above the swimmer.
      const at=boot.getWorldPosition(new V())
      const bed=swimBed(at.x,at.z)
      if(at.y<bed+.34&&bed<f.water+.08){
        const gap=bed-floorPoints[i](at,swimBed)
        if(gap>0&&Number.isFinite(gap)){
          at.y+=Math.min(.31*legLengths[i],gap)
          solve(hip,knee,boot,at,T.MathUtils.smoothstep(w,0,.18),null,true,false)
        }
      }
    }
    soles.fill(null)
    facingAtPlant.fill(null)
    plantWeight=0
    stepping=-1
    lastBase.copy(f.p)
    previous.fill(null)
  }
  const previous=[null,null],lastFoot=[new V(),new V()]
  const sprintPose=new Q(),sprintRoot=new V(),nextRoot=new V()
  let strideBlend=0
  let coil=0,landingAge=Infinity,landingDepth=0,landingSide=0,landingKick=null
  let woundFor=null
  return {
    align,targets,legs,floorPoints,settleKnees,
    reset(){
      for(const [bone,track] of tracks)bone.quaternion.copy(track.rest)
    },
    play(f,t,moving){
      const dt=t-last
      // The clip can end one simulation step before the next punch
      // starts. Retain its foot anchors through that step, even when
      // the player holds a direction throughout the combination.
      const bridging=!f.attack&&f.link?.key==='j'&&f.link.from?.feet&&
        !f.heldBy&&f.stun<=0&&f.fall<=0&&f.evade<=0&&f.down==null&&!f.preview
      const windup=f.attack&&f.attack.age<.085
      const rate=windup?20:f.attack||f.stun>0?44:f.fall>0?23:18
      const blend=last<0||dt<=0||dt>.16?1:1-Math.exp(-dt*rate)
      last=t
      // Block input is immediate. Animate the hands and weight shift
      // independently, including a reversal before the guard has settled.
      const defending=f.block&&!f.attack&&!f.heldBy&&f.down==null&&!f.fall&&f.evade<=0
      if(dt<0||dt>.16||f.preview||f.down!=null)guardPhase=0
      else guardPhase=T.MathUtils.clamp(guardPhase+dt*(defending?9:-6.8),0,1)
      const guard=T.MathUtils.smoothstep(guardPhase,0,1)
      if(dt<0||dt>.16||f.preview||f.fall||f.heldBy||f.down!=null||f.swim||f.stun>0)guardRise=0
      let name='Punch_Jab',phase=0,weight=1,drive=0,heave=0,carry=0
      const kicking=f.attack?.kind==='k'&&f.down==null
      const support=f.attack?.round?0:1
      const kickEntry=kicking&&cycle!==f.attack
      const punchEntry=f.attack?.kind==='j'&&f.attack.feet&&f.down==null&&!f.attack.sampledStride
      if(kickEntry){
        cycle=f.attack
        touchdown.fill(null)
        stridePads.fill(null)
        landingPad=null
        anchor=previous[support]?.clone()||ankle(support)
        anchor.z=T.MathUtils.clamp(anchor.z,-.085,.18)
        anchor.x=(support?-1:1)*T.MathUtils.clamp(Math.abs(anchor.x),.065,.27)
        plant=null;ball=null;forefoot=null
      }
      if(kickEntry||punchEntry){
        if(punchEntry)f.attack.sampledStride=true
        for(let i=0;i<2;i++){
          const recent=previous[i]&&lastFoot[i].distanceToSquared(f.p)<1.44
          if(kicking){
            if(recent)entry[i].copy(lastFoot[i])
            else legs[i][2].getWorldPosition(entry[i])
            entryLift[i]=0
          }
          // Read the previous rendered stride before sampling the strike.
          // Test each pad against its own patch of sloping ground.
          const pad=targets.feet?.[i]
          if(wasRunning&&recent&&dt>0&&dt<=.16&&pad?.valid){
            const {rear,front}=pad
            const heelGap=rear.y-ground(rear.x,rear.z),toeGap=front.y-ground(front.x,front.z)
            const gap=Math.min(heelGap,toeGap)
            if(kicking&&Number.isFinite(gap))entryLift[i]=T.MathUtils.clamp(gap,0,.42*height)
            if(pad.skinned&&gap>-.06&&gap<.052&&Math.abs(heelGap-toeGap)<.24){
              const roll=T.MathUtils.smoothstep(heelGap-toeGap,-.023,.023)
              const contact={site:rear.clone().lerp(front,roll),front:roll,
                weight:1-T.MathUtils.smoothstep(gap,.012,.052)}
              if(kicking)stridePads[i]=contact
              else{
                const mark=f.attack.feet[i]
                mark.stridePad=contact
                if(gap<.025)mark.airborne=false
              }
            }
          }
        }
      }
      if(!kicking)anchor=null
      if(f.preview){
        weight=.16+.08*Math.sin(t*2.7)
      }else if(f.down!=null){
        name='Death01';phase=Math.min(1,f.down/1.5)
      }else if(f.fall>0){
        const age=1.88-f.fall
        // Continue the lift through release, fading into the back landing.
        carry=1-T.MathUtils.smoothstep(age,0,.27)
        heave=Math.max(0,1+3.1*age-22.3*age*age)
        name=age<.73?'Hit_Knockback':'LayToIdle'
        phase=age<.73?age/.73:(age-.73)/1.15
        weight=T.MathUtils.smoothstep(age,0,.085)*T.MathUtils.smoothstep(f.fall,0,.19)
      }else if(f.heldBy){
        name='Hit_Head'
        phase=.11;weight=.42
        const a=f.heldBy.attack
        if(a){
          const u=a.age/a.duration
          const pull=T.MathUtils.smoothstep(u,.28,.48)*(1-T.MathUtils.smoothstep(u,.49,.65))
          heave=T.MathUtils.smoothstep(u,.48,.67)
          carry=heave
          model.rotation.x=.092*pull
          model.position.y-=.129*pull
        }
      }else if(kicking){
        name=f.attack.rib?'RibKick':f.attack.round?'RoundKick':'FrontKick'
        phase=f.attack.age/f.attack.duration
        if(f.attack.done&&!f.attack.landed&&phase>.555){
          name=f.attack.rib?'RibMiss':f.attack.round?'RoundMiss':'FrontMiss'
        }
      }else if(f.stun>0&&f.bodyHit){
        // Keep the feet and shoulders in the guard while compressing
        // the torso. The chest clip throws the chin back on a rib hit.
        name='Punch_Jab';phase=0
      }else if(f.stun>0){
        phase=(1-f.stun/.25)*.72
        name='Hit_Head';weight=.72*Math.sin(Math.PI*(1-f.stun/.25))
      }else if(f.attack?.kind==='j'){
        name=f.attack.hook?'Hook':f.attack.cross?'Punch_Cross':'Punch_Jab'
        const u=f.attack.age/f.attack.duration,impact=f.attack.hook?8/32:f.attack.cross?9/30:6/26
        phase=u<.45?u*impact/.45:impact+(u-.45)*(1-impact)/.55
        drive=f.attack.hook?.165*T.MathUtils.smoothstep(u,.14,.42)*(1-T.MathUtils.smoothstep(u,.49,.79)):.15*Math.sin(Math.PI*u)
      }else if(f.attack||f.evade>0){
        weight=0
      }else if(moving>.05&&!f.block&&!f.shortStep&&!bridging){
        name='Jog_Fwd_Loop'
        phase=f.clock/(2*Math.PI)%1
      }
      // Bring the guard back as the strike retracts. The input can
      // introduce a single idle frame between two held attacks.
      const strike=f.attack?.kind==='j'||kicking
      const progress=strike?f.attack.age/f.attack.duration:0
      const ramp=(a,b)=>T.MathUtils.smoothstep(progress,a,b)
      const active=strike?ramp(0,kicking?.19:.24)*(1-ramp(.69,.985)):0
      const recover=strike?ramp(.74,.98):0
      // The stride clock already follows actual travel. Blend at the
      // same footfall in each clip even when their sample counts differ.
      const running=name==='Jog_Fwd_Loop'
      wasRunning=running
      const targetStride=running?T.MathUtils.smoothstep(moving,1,1.52):0
      if(!running||dt<0||dt>.16)strideBlend=targetStride
      else strideBlend=T.MathUtils.lerp(strideBlend,targetStride,1-Math.exp(-dt*17))
      const sprint=strideBlend<.001?0:strideBlend
      const fastRoot=clips.Sprint_Loop.root
      const fastFrame=running?phase*(fastRoot.length-1):0
      const first=Math.floor(fastFrame),second=Math.min(first+1,fastRoot.length-1)
      const fraction=fastFrame-first
      // Keep some arm drive at speed, then bring the hands up as the
      // opponent comes into range without changing the block input.
      const approach=running?f.alertness*(1-.46*sprint*(1-f.alertness)):0
      // The recovery clip ends in a neutral standing pose. Borrow its
      // upper body only, so the planted feet retain their terrain anchors.
      const restPose=!f.preview&&!f.attack&&!f.link&&!f.block&&!f.shortStep&&
        f.evade<=0&&f.stun<=0&&f.down==null&&!f.fall&&!f.heldBy&&!f.swim&&moving<.05
        ?T.MathUtils.smoothstep(f.atEase??0,.03,.98)*(1-guard):0
      const inhale=Math.sin(1.86*t+f.id)
      const clip=clips[name],frame=phase*(clip.root.length-1)
      const a=Math.floor(frame),b=Math.min(a+1,clip.root.length-1),u=frame-a
      for(const [bone,track] of tracks){
        const samples=track.samples[name]
        sampled.slerpQuaternions(samples[a],samples[b],u)
        if(restPose&&/arm_|hand_|clavicle|spine|Head/.test(track.key)){
          const standing=track.samples.LayToIdle
          sampled.slerp(standing[standing.length-1],restPose)
        }
        if(sprint){
          const fast=track.samples.Sprint_Loop
          sprintPose.slerpQuaternions(fast[first],fast[second],fraction)
          sampled.slerp(sprintPose,sprint)
        }
        if(approach&&/arm_|hand_|clavicle|spine|Head/.test(track.key)){
          const arms=/arm_|hand_|clavicle/.test(track.key)
          sampled.slerp(track.samples.Punch_Jab[0],approach*(arms?.94:.64))
        }
        if(name==='Hit_Head'&&!f.heldBy){
          const base=/pelvis|thigh|foot|calf/.test(track.key)
          const arm=/arm_|hand_|clavicle/.test(track.key)
          // Return to the fighting stance at both ends of the recoil.
          // A zero clip weight would blend back to the relaxed idle rig.
          sampled.slerp(track.samples.Punch_Jab[0],1-weight*(base?.18:arm?.41:.92))
        }
        if(name==='Hook'){
          // Retain the shoulder swing without the deep crouch of the source.
          const lower=/pelvis|calf|thigh|foot/.test(track.key)
          const upper=/arm_l|hand_l|clavicle_l/.test(track.key)
          const progress=f.attack.age/f.attack.duration
          const swing=T.MathUtils.smoothstep(progress,0,.26)*(1-T.MathUtils.smoothstep(progress,.61,.98))
          sampled.slerp(track.samples.Punch_Jab[0],1-swing*(lower?.12:upper?.92:.56))
        }
        // The entire kick clip returns to guard. Fading the upper body
        // twice stops the shoulder turn while the leg is still moving.
        if(recover&&!kicking){
          sampled.slerp(track.samples.Punch_Jab[0],recover)
        }
        bone.quaternion.slerp(sampled,name==='Hit_Head'&&!f.heldBy?1:weight)
        track.current.slerp(bone.quaternion,blend)
        bone.quaternion.copy(track.current)
      }
      // The guarded shuffle uses the same upper-body pose as a planted
      // guard. Removing the hinge on the first step rocks the chest back.
      const stancePose=(moving<.05||defending||f.shortStep)&&!f.fall&&!f.heldBy&&f.down==null&&
        f.stun<=0&&(!f.attack||strike)&&!f.preview
      if(stancePose){
        // Bring the ribs forward as the striking knee folds. Counter
        // at the neck to keep the gaze level through the transfer.
        const gather=kicking?ramp(.57,.76)*(1-ramp(.76,.966))*(f.attack.rib?.114:.066):0
        const posture=T.MathUtils.lerp(.26*(1-active)+gather,.034-.022*inhale,restPose)
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,posture))
        if(restPose){
          // The stance keeps the jab's pelvis. Measure the actual
          // shoulder line over the hips after blending the recovery
          // clip so its different hip pitch cannot tip the chest back.
          const shoulders=arms[0][0].getWorldPosition(new V())
            .lerp(arms[1][0].getWorldPosition(new V()),.5)
          const hips=legs[0][0].getWorldPosition(new V())
            .lerp(legs[1][0].getWorldPosition(new V()),.5)
          const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
          const right=axisX.clone().applyQuaternion(f.root.quaternion)
          const line=shoulders.sub(hips)
          const tilt=Math.atan2(line.dot(forward),Math.max(.22,line.y))
          const correction=restPose*T.MathUtils.clamp(.052-.018*inhale-tilt,-.36,.52)
          const local=right.clone().applyQuaternion(waist.parent.getWorldQuaternion(new Q()).invert())
          waist.quaternion.premultiply(new Q().setFromAxisAngle(local,correction))
          // Settle the gaze just below the horizon without undoing yaw.
          const view=faceAxis.clone().applyQuaternion(neck.head.getWorldQuaternion(new Q()))
          const pitch=Math.asin(T.MathUtils.clamp(view.y,-1,1))
          const level=restPose*T.MathUtils.clamp(pitch+.054,-.41,.41)
          right.applyQuaternion(neck.head.parent.getWorldQuaternion(new Q()).invert())
          neck.head.quaternion.premultiply(new Q().setFromAxisAngle(right,level))
          const glance=.108*Math.sin(.82*t+f.id)*Math.sin(.49*t)
          neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,restPose*glance))
          neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,.017*restPose*inhale))
        }
        if(gather)neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,-.64*gather))
      }
      offset.fromArray(clip.root[a]).lerp(nextRoot.fromArray(clip.root[b]),u)
      if(sprint){
        sprintRoot.fromArray(fastRoot[first]).lerp(nextRoot.fromArray(fastRoot[second]),fraction)
        offset.lerp(sprintRoot,sprint)
      }
      offset.multiplyScalar(height)
      if(name==='Hook'){
        const u=f.attack.age/f.attack.duration
        const load=T.MathUtils.smoothstep(u,0,.23)*(1-T.MathUtils.smoothstep(u,.34,.68))
        const turn=T.MathUtils.smoothstep(u,.21,.49)*(1-T.MathUtils.smoothstep(u,.55,.91))
        offset.lerp(new V().fromArray(clips.Punch_Jab.root[0]).multiplyScalar(height),.82)
        // Rotate the lead shoulder through the swing and shift over
        // the lead leg. The stance solver holds both planted boots.
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.18*load-.29*turn))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.113*turn))
        offset.z+=.043*turn
        offset.x+=.063*load-.054*turn
        offset.y-=.096*load+.031*turn
      }
      if(name==='Hit_Head'&&!f.heldBy){
        offset.lerp(new V().fromArray(clips.Punch_Jab.root[0]).multiplyScalar(height),1-weight)
        weight=1
      }
      if(recover)offset.lerp(new V().fromArray(clips.Punch_Jab.root[0]).multiplyScalar(height),recover)
      offset.z+=drive
      if(f.down==null&&moving<.05)offset.y+=.008*T.MathUtils.lerp(Math.sin(t*3.6+f.id),inhale,restPose)
      // Lead the shoulder roll with the pelvis. Work along the planted
      // stance, even when the feet straddle a slope or a change of yaw.
      const rhythm=t*(4.18+.19*(f.id%4))+f.id*2.19
      const beat=rhythm+.54*Math.sin(t*1.87+f.id)
      const catchAge=f.guardImpact?t-f.guardImpact.at:Infinity
      const lastCatch=catchAge>=0&&catchAge<.106?f.guardImpact?.previous:null
      const remaining=lastCatch?1-T.MathUtils.smoothstep(catchAge,.008,.106):0
      const braceAt=age=>T.MathUtils.smoothstep(age,0,.052)*(1-T.MathUtils.smoothstep(age,.112,.29))
      const sway=1-.86*Math.max(braceAt(catchAge),lastCatch?remaining*braceAt(t-lastCatch.at):0)
      const balanced=stancePose&&!f.attack&&!bridging&&moving<.05&&f.evade<=0&&soles[0]&&soles[1]
      stanceShift=balanced?T.MathUtils.lerp(f.alertness,1,guard)*plantWeight:0
      const bounce=guardBounce(t,f.id)
      const settle=bounce&&balanced&&f.stun<=0&&!f.heldBy&&!f.preview?stanceShift:0
      if(dt<0||dt>.16||f.down!=null||f.fall||f.swim)bounceWeight=0
      else bounceWeight=T.MathUtils.lerp(bounceWeight,settle,1-Math.exp(-dt*(settle?11:24)))
      const bounceMix=bounce?bounceWeight*sway*(1-active):0
      if(stanceShift>0){
        const line=new V().subVectors(soles[0],soles[1])
        line.y=0
        line.applyQuaternion(f.root.quaternion.clone().invert()).clampLength(0,.82)
        const rock=Math.sin(beat+.39)*sway
        const shift=T.MathUtils.lerp(.092*rock,bounce?.shift??0,bounceMix)
        offset.addScaledVector(line,shift*stanceShift)
        // Flex through the middle of the transfer, then settle over
        // the receiving foot. Blend out with the base clip on attack.
        const sink=.012+.023*(1-rock*rock)*sway
        offset.y-=supportLength*T.MathUtils.lerp(sink,.029-(bounce?.rise??0),bounceMix)*stanceShift
      }
      current.lerp(model.position.lerp(offset,weight),blend)
      model.position.copy(current)
      if(f.swim>0&&!f.attack&&!f.heldBy&&!f.fall&&f.down==null&&!f.preview){
        // Keep the last weighted footfall through the first pull. The
        // shoulder lean and the swimming legs then take over together.
        if(running&&f.swim<.55&&!riverUnderpass(f.p.x,f.p.z)&&Math.abs(ground(f.p.x,f.p.z)-f.p.y)<.12)
          runContact(f,phase,sprint,1-T.MathUtils.smoothstep(f.swim,.035,.55))
        else landings.fill(null)
        swimPose(f)
        return
      }
      if(f.evade>0){
        const slip=Math.sin(Math.PI*f.evade/.24)
        model.position.y-=.095*slip
        model.position.x+=.115*slip
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.29*slip))
      }
      if(f.stun>0&&f.down==null&&!f.heldBy){
        const progress=1-f.stun/.25
        const response=f.footing?.response??1
        const swing=response*(f.reactionSide||0)*Math.sin(Math.PI*Math.sqrt(progress))
        const recoil=swing*(f.bodyHit?.23:1)
        const push=f.footing?.impulse?.clone().applyQuaternion(f.root.quaternion.clone().invert())
        if(f.bodyHit){
          const drive=response*T.MathUtils.smoothstep(progress,0,.24)*(1-T.MathUtils.smoothstep(progress,.4,1))
          const fold=response*T.MathUtils.smoothstep(progress,.06,.39)*(1-T.MathUtils.smoothstep(progress,.54,1))
          const kick=f.footing?.heavy
          const rib=kick&&(f.footing?.rib??Math.abs(f.reactionSide)>.5)
          // A turning kick loads one side before the torso folds.
          // Keep the straight push centred over the recovering feet.
          const twist=T.MathUtils.smoothstep(progress,.02,.23)*(1-T.MathUtils.smoothstep(progress,.31,.85))
          if(rib){
            const lean=T.MathUtils.clamp(f.reactionSide/.87,-1,1)
            model.position.x+=.038*twist*lean
            waist.quaternion.premultiply(new Q().setFromAxisAngle(neck.torso,-.146*twist*lean))
            neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.roll,.088*fold*lean))
          }
          model.position.z-=(rib?.112:kick?.146:.09)*drive
          model.position.x+=(push?.x??0)*.085*drive
          model.position.y-=(kick?.122:.085)*fold
          waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.26+(rib?.355:kick?.41:.34)*fold))
          waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.19*swing))
        }else{
          // The chin turns before the ribs, then the weight sinks onto
          // the rear leg. Recover under the hands as the stun ends.
          const carry=T.MathUtils.smoothstep(progress,.06,.36)*(1-T.MathUtils.smoothstep(progress,.43,.92))
          const sink=T.MathUtils.smoothstep(progress,.22,.59)*(1-T.MathUtils.smoothstep(progress,.62,1))
          const side=f.reactionSide||0
          const scale=response*(.54+.46*Math.abs(side))
          const pitch=-.22*(f.footing?.lift??0)*carry*response
          neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,pitch))
          model.position.y-=.115*scale*sink
          model.position.z-=.077*scale*carry
          model.position.x+=(push?.x??0)*.064*carry
          waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.28*side*carry))
          waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.26*(1-carry)+scale*(.28*sink-.081*carry)))
        }
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,.43*recoil))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.roll,-.16*recoil))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(neck.torso,-.12*swing))
        model.position.x+=.046*swing
      }
      let guardLoad=0
      guardPressure.set(0,0,0)
      if(f.guardImpact&&f.down==null&&!f.preview&&!f.fall&&!f.heldBy&&f.evade<=0){
        // Keep the feet pinned while the hips receive the blow. The
        // shoulder returns first, with the knees uncoiling underneath.
        // Release the previous catch along its original line of force
        // while the new glove compresses. Sum the pressure vectors so
        // opposite blows can unload a foot before the hips change sides.
        for(let pass=lastCatch?0:1;pass<2;pass++){
          const hit=pass?f.guardImpact:lastCatch
          const age=t-hit.at
          const {straight,cross,kick,low}=hit
          const end=kick?.325:straight?(cross?.35:.298):.231
          if(age<0||age>=end)continue
          const force=(kick?1:cross?.86:straight?.73:.64)*hit.response
          const drive=T.MathUtils.smoothstep(age,.011,.078)*(1-T.MathUtils.smoothstep(age,.091,end*.88))
          const load=T.MathUtils.smoothstep(age,.034,.106)*(1-T.MathUtils.smoothstep(age,.114,end))
          const share=pass?1-guardLoad:remaining
          const yieldWeight=force*share*(f.attack?1-T.MathUtils.smoothstep(f.attack.age,0,.082):1)
          const pressure=Math.min(1-guardLoad,.89*Math.max(drive,load)*yieldWeight)
          guardLoad+=pressure
          if(hit.shift)guardPressure.addScaledVector(hit.shift,pressure)
          const inverse=f.root.quaternion.clone().invert()
          const local=hit.impulse.clone().applyQuaternion(inverse)
          if(straight){
            // After the glove gives, slip behind the catching shoulder.
            // The hips follow a shorter arc, leaving the feet planted
            // and the eyes on the opponent as the guard comes back up.
            const side=hit.arm===1?-1:1
            const slip=T.MathUtils.smoothstep(age,.038,.137)*(1-T.MathUtils.smoothstep(age,.153,end))
            const bend=slip*yieldWeight
            const sink=bend*(1-T.MathUtils.smoothstep(moving,.05,.38))
            model.position.x+=side*.034*supportLength*sink
            model.position.y-=.049*supportLength*sink
            waist.quaternion.premultiply(new Q().setFromAxisAngle(neck.torso,-side*.146*bend))
            waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.118*bend))
            neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.roll,side*.091*bend))
            neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,-.086*bend))
          }
          model.position.addScaledVector(local,.084*drive*yieldWeight)
          model.position.y-=(low?.078:.052)*load*yieldWeight
          waist.quaternion.premultiply(new Q().setFromAxisAngle(neck.torso,-.097*local.x*load*yieldWeight))
          if(hit.shift){
            const weightShift=hit.shift.clone().applyQuaternion(inverse)
            const settle=T.MathUtils.smoothstep(age,.046,.138)*(1-T.MathUtils.smoothstep(age,.148,end))
            const absorb=settle*yieldWeight*(1-T.MathUtils.smoothstep(moving,.05,.38))
            model.position.addScaledVector(weightShift,.067*supportLength*absorb)
            model.position.y-=.027*supportLength*absorb
            // The rib cage turns over the loaded hip. Let the shoulder
            // unwind before the knees straighten, keeping both ankles
            // on their anchors through the change of direction.
            const twist=hit.turn*yieldWeight
            const roll=T.MathUtils.smoothstep(age,.009,.071)*(1-T.MathUtils.smoothstep(age,.087,Math.min(end,.236)))
            const chest=targets.chest
            const axis=new V(0,1,0).applyQuaternion(chest.parent.getWorldQuaternion(new Q()).invert())
            chest.quaternion.premultiply(new Q().setFromAxisAngle(axis,.174*twist*roll))
            waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.083*twist*settle))
            neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-.12*twist*roll))
          }
        }
      }
      if(f.flinch>0){
        // Let the struck shoulder yield before the legs take the load.
        // A body block closes the ribs instead of throwing the chin up.
        const u=1-f.flinch/.18
        const side=f.guardArm===1?-1:1
        const force=(f.guardKick?1:.64)*(f.guardImpact?.response??1)
        const recoil=force*T.MathUtils.smoothstep(u,.045,.36)*(1-T.MathUtils.smoothstep(u,.41,.97))
        const load=force*T.MathUtils.smoothstep(u,.19,.59)*(1-T.MathUtils.smoothstep(u,.61,1))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,(f.guardLow?.155:-.146)*recoil))
        const torque=T.MathUtils.smoothstep(Math.abs(f.guardImpact?.turn??0),0,.45)
        const give=side*T.MathUtils.lerp(.164,.078,torque)
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,give*recoil))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-side*.097*recoil))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,.081*load))
      }
      model.rotation.y*=1-weight*.85
      model.rotation.z*=1-weight
      const ready=stancePose&&f.evade<=0
      const cover=ready||approach?T.MathUtils.lerp(f.alertness,1,guard)*(1-active):0
      // The chest rolls under the guard while the head counter-turns.
      // Offset the rhythms so two idle fighters don't bob in lockstep.
      const lead=Math.sin(beat)*sway
      if(cover){
        const turn=T.MathUtils.lerp(.108*lead,bounce?.twist??0,bounceMix)
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,cover*turn))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,cover*(.042-.046*lead)))
        // Counter the lean of the jab stance so the eyes stay up.
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,-.19*cover))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-cover*(turn+.03*lead)))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.roll,.054*cover*Math.cos(rhythm)*sway))
      }
      const sideCover=f.ribCover||0,front=f.frontCover||0
      const brace=cover*Math.max(sideCover,front)
      const straight=front/Math.max(.001,front+sideCover)
      // Fold the rear elbow over the ribs without pulling the lead
      // hand down. A simultaneous kick takes priority on the torso.
      const hookBrace=cover*(f.hookCover||0)
      // The torso follows the catching hand. Leave the opposite side
      // free to close over a body strike if two attacks overlap.
      const highCover=cover*(1-Math.max(brace,hookBrace))
      const temple=highCover*(f.templeCover||0)
      const jab=highCover*(f.jabCover||0)*(1-temple)
      const cross=highCover*(f.crossCover||0)*(1-temple)
      const shell=Math.max(temple,jab,cross)
      if(shell){
        const shoulders=(f.crossShoulder??f.crossCover??0)-(f.jabShoulder??f.jabCover??0)
        const roll=.093*highCover*(1-temple)*shoulders+.122*temple
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,roll))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-.76*roll))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,.057*shell))
        model.position.y-=.019*shell
        model.position.z-=.026*temple
      }
      if(hookBrace){
        const roll=cover*(f.hookShoulder??f.hookCover??0)*(1-brace)
        model.position.y-=.024*roll
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.132*roll))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.076*roll))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-.097*roll))
      }
      if(brace){
        // A straight kick loads both legs. Keep the chest square and
        // draw the hips back while the lower hand crosses the midline.
        const shoulderBrace=cover*Math.max(f.ribShoulder??sideCover,front)
        const turn=shoulderBrace*(1-.76*straight)
        model.position.y-=(.036+.012*straight)*brace
        model.position.z-=.043*straight*brace
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,-.235*turn))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,(.101+.038*straight)*brace))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,.183*turn))
      }
      if(guard&&cover){
        const tuck=guard*cover
        model.position.y-=.063*tuck
        model.position.z-=.042*tuck
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.095*tuck))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.pitch,.076*tuck))
      }
      if(ready){
        const idle=t*4.4+f.id,breath=(1-active)*(1-.64*guard)*(1-stanceShift)*(1-restPose)
        model.position.x+=.018*restPose*Math.sin(1.13*t+f.id)
        model.position.y+=.021*breath*Math.sin(idle*2)
        model.position.x+=.039*breath*Math.cos(idle)
        model.position.z+=.031*breath*Math.sin(idle)
        model.rotation.y+=.086*breath*Math.sin(idle)
        model.rotation.z+=.042*breath*Math.cos(idle)
      }
      // Wind the next shoulder while the previous glove retracts.
      // A rear cross loads over the rear hip, a hook over the lead.
      // Release before extension so the contact solver keeps its aim.
      if(dt<=0||dt>.16||f.down!=null||f.heldBy||f.stun>0||f.fall>0||f.preview){
        coil=0
        woundFor=null
      }else{
        const link=f.link
        const rear=link&&(link.key==='k'?!f.round:f.nextRear)
        const amount=link?(rear?-1:1):0
        // Release a linked punch by clip phase alone. Decaying the
        // same turn by frame time as well loses most of the shoulder
        // load on the first frame after a slow render.
        if(link){
          woundFor=link.key==='j'?link.from:null
          coil=T.MathUtils.lerp(coil,amount,1-Math.exp(-dt*19))
        }else if(woundFor&&f.attack?.kind==='j'&&woundFor!==f.attack&&
                 woundFor.target===f.attack.target){
          if(progress>=.305){coil=0;woundFor=null}
        }else{
          woundFor=null
          coil*=Math.exp(-dt*(strike?32:16))
        }
      }
      const wind=coil*(strike&&!f.link?1-ramp(.08,.305):1)
      if(Math.abs(wind)>.001){
        model.position.x+=.043*wind
        model.position.y-=.042*Math.abs(wind)
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,.158*wind))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.063*Math.abs(wind)))
        neck.head.quaternion.premultiply(new Q().setFromAxisAngle(neck.turn,-.115*wind))
      }
      if(f.attack?.kind==='j'&&f.down==null&&!f.heldBy&&f.stun<=0){
        punchSlip(f,progress)
        checkDrive(f,progress)
      }
      // On a straight the chest travels over the lead leg before the
      // glove reaches its target. Keep the weight there through contact
      // and bring the head back behind the guard during retraction.
      if((name==='Punch_Jab'||name==='Punch_Cross')&&f.attack?.kind==='j'&&
        !f.preview&&!f.heldBy&&!f.fall&&f.down==null&&f.stun<=0){
        const transfer=ramp(.055,.414)*(1-ramp(.486,.864))
        if(transfer){
          const line=arms[0][0].getWorldPosition(new V()).lerp(arms[1][0].getWorldPosition(new V()),.5)
          line.sub(legs[0][0].getWorldPosition(new V()).lerp(legs[1][0].getWorldPosition(new V()),.5))
          const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
          const tilt=Math.atan2(line.dot(forward),Math.max(.22,line.y))
          // Measure after clip blending so an already pitched torso
          // doesn't double up the lean on the second punch of a combo.
          const sample=punchPose(f.attack,progress)
          let pitch=f.attack.cross?.315:.253
          if(sample){
            const recorded=Math.atan2(sample.spine.z,sample.spine.y)
            pitch=T.MathUtils.lerp(pitch,T.MathUtils.clamp(recorded,.05,.46),.68)
          }
          let lean=transfer*T.MathUtils.clamp(pitch-tilt,0,.29)
          // Check the gap after the entry step. Hold the last measurement
          // through contact so the head never chases a recoiling glove.
          if(f.attack.guardRoom!=null){
            const travel=Math.max(.2,line.y)*lean
            const freedom=T.MathUtils.smoothstep(f.attack.guardRoom,-.045,.012+travel)
            lean*=.12+.88*freedom
          }
          const right=axisX.clone().applyQuaternion(f.root.quaternion)
          const local=right.clone().applyQuaternion(waist.parent.getWorldQuaternion(new Q()).invert())
          waist.quaternion.premultiply(new Q().setFromAxisAngle(local,lean))
          right.applyQuaternion(neck.head.parent.getWorldQuaternion(new Q()).invert())
          neck.head.quaternion.premultiply(new Q().setFromAxisAngle(right,-.72*lean))
        }
      }
      if(heave>0){
        model.position.y+=.178*heave
        model.rotation.z+=.092*carry
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,-.28*carry))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.15*carry))
      }
      // When the boot touches down, let the knees take the load
      // after contact and carry the rebound across the clip boundary.
      // Follow attack time through hit stop, then use simulation time.
      if(dt<0||dt>.16||f.preview||f.down!=null||f.fall>0||f.heldBy||f.stun>0||f.evade>0){
        landingAge=Infinity
      }else if(kicking&&phase>=.862){
        if(landingKick!==f.attack){
          landingKick=f.attack
          landingAxis.setScalar(0)
        }
        landingAge=(phase-kickPlant)*f.attack.duration
        landingDepth=f.attack.round?.045:.032
        landingSide=f.attack.round?-1:1
      }else landingAge+=dt
      let sink=0,landingLoad=0
      landingShift.setScalar(0)
      if(landingAge<kickSettle){
        const pulse=(rise,peak,end)=>T.MathUtils.smoothstep(landingAge,rise,peak)*
          (1-T.MathUtils.smoothstep(landingAge,peak,end))
        const follow=f.attack&&(!kicking||phase<.862)?1-ramp(0,.15):1
        sink=supportLength*landingDepth*pulse(-.043,.044,.177)*follow
        landingLoad=.74*pulse(-.043,.044,.177)*follow
        // Roll the hips onto the returning leg a beat after the knees
        // compress. The torso counterbalances until both feet settle.
        landingShift.set(1,0,0)
        if(landingAxis.lengthSq()){
          const local=landingAxis.clone().applyQuaternion(f.root.quaternion.clone().invert())
          local.y=0
          local.normalize()
          // A fast turn can leave the old stance behind the new one.
          // Release the correction before the legs would cross.
          const weight=T.MathUtils.smoothstep(landingAge,0,.056)*T.MathUtils.smoothstep(local.x,0,.38)
          landingShift.lerp(local,weight)
        }
        landingShift.multiplyScalar(landingSide*supportLength*landingDepth*pulse(-.022,.079,kickSettle)*follow)
        const settle=landingDepth*pulse(-.018,.066,kickSettle)*follow
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,settle*1.1))
        waist.quaternion.premultiply(new Q().setFromAxisAngle(swivel,landingSide*settle*.86))
        if(!anchor){
          model.position.y-=sink
          model.position.add(landingShift)
        }
      }
      // The landing pass owns both feet through the final kick frame.
      // Let stance inherit its anchors instead of locking a raised toe.
      const release=kicking?ramp(.01,.155):0
      // Hand the last guard height to the opening step or counter.
      // Apply it before those solvers measure their own leg reach.
      guardRise=Math.max(0,guardRise-Math.max(0,dt)*.72*supportLength)
      model.position.y+=guardRise
      if(!shuffle(f,dt,moving,bridging)&&!catchStep(f)){
        if(bridging)punchStep(f,f.link.from,1,moving,landingLoad)
        else if(f.attack?.feet&&f.down==null)punchStep(f,f.attack,progress,moving,landingLoad)
        else if(!kicking||phase<.87)stance(f,dt,moving,Math.max(release,carry),guardLoad,kicking?0:landingLoad)
      }
      if(running)runContact(f,phase,sprint)
      else landings.fill(null)

      if(anchor){
        const pin=ramp(0,.18)*(1-ramp(.76,1))
        // Let the step-in travel through the load. Once the knee rises,
        // keep the pivot on the same patch of ground through the recoil.
        const at=f.root.localToWorld(anchor.clone())
        if(!plant&&phase>=.2)plant=at.clone()
        if(plant){
          const travel=plant.clone().sub(at)
          travel.y=0
          at.add(travel.clampLength(0,.18))
        }
        at.y=f.p.y+T.MathUtils.clamp(ground(at.x,at.z)-f.p.y,-.26,.26)+legs[support][3]
        const target=f.root.worldToLocal(at.clone())
        const correction=target.sub(ankle(support))
        model.position.addScaledVector(correction,pin)
        const limit=T.MathUtils.clamp(model.position.z,-.2,.22)
        // Drive the pelvis toward the body on extension. Lower the
        // support hip along the arc of the planted leg to keep the heel
        // on the floor even on a shorter rig.
        let push=0
        if(f.attack.rib&&phase>.196&&phase<.813){
          // Estimate reach from the striking hip before contact. Keep
          // some bend at the knee, including against a short, low guard.
          if(phase<.39||f.attack.ribDrive==null){
            const hip=legs[1][0].getWorldPosition(new V())
            const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
            hip.addScaledVector(forward,limit-model.position.z)
            const drive=kickDrive(f,hip,forward,.956*legLengths[1],-.184,.078)
            f.attack.ribDrive=T.MathUtils.lerp(f.attack.ribDrive??drive,drive,1-Math.exp(-dt*24))
          }
          push=f.attack.ribDrive*ramp(.196,.461)*(1-ramp(.533,.813))
        }
        if(!f.attack.round&&phase>.22&&phase<.78){
          // Measure the gap as the knee lifts. Freeze the drive before
          // impact so the opponent's recoil cannot drag the hip forward.
          if(phase<.41||f.attack.hipDrive==null){
            const hip=legs[0][0].getWorldPosition(new V())
            const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
            hip.addScaledVector(forward,limit-model.position.z)
            const drive=kickDrive(f,hip,forward,.947*legLengths[0],-.081,.123)
            f.attack.hipDrive=T.MathUtils.lerp(f.attack.hipDrive??drive,drive,1-Math.exp(-dt*24))
          }
          push=f.attack.hipDrive*ramp(.22,.465)*(1-ramp(.54,.78))
        }
        if(f.attack.round&&!f.attack.rib&&phase>.205&&phase<.79){
          // A long femur can fold the knee against the chest when a
          // shorter opponent closes in. Settle back over the support
          // leg during the chamber and keep that span through contact.
          if(phase<.385||f.attack.settle==null){
            const hip=legs[1][0].getWorldPosition(new V())
            const other=f.attack.target
            const guarded=other.block&&other.en>7
            const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
            hip.addScaledVector(forward,limit-model.position.z)
            const mark=kickMark(f,forward,hip)
            const slack=.966*legLengths[1]-hip.distanceTo(mark)
            const shift=T.MathUtils.clamp(slack*1.15,0,guarded?.204:.149)
            f.attack.settle=T.MathUtils.lerp(f.attack.settle??shift,shift,1-Math.exp(-dt*28))
          }
          push=-f.attack.settle*ramp(.205,.452)*(1-ramp(.545,.79))
        }
        // A stopped strike loads the planted knee after the ankle
        // rebounds. Time this from the actual block so late contact
        // cannot snap the hip backwards or move the landing mark.
        if(f.attack.blockedAt!=null){
          const age=f.attack.age-f.attack.blockedAt
          const recoil=T.MathUtils.smoothstep(age,.014,.091)*
            (1-T.MathUtils.smoothstep(age,.102,.234))*(1-ramp(.72,.855))
          push-=(f.attack.rib?.047:f.attack.round?.034:.058)*recoil
          model.position.y-=supportLength*.026*recoil
        }
        if(push||limit!==model.position.z){
          model.position.z=limit+push
          if(push){
            const hip=legs[support][0].getWorldPosition(new V())
            const lateral=(hip.x-at.x)**2+(hip.z-at.z)**2
            const maxRise=Math.sqrt(Math.max(0,(legLengths[support]-.003)**2-lateral))
            model.position.y-=T.MathUtils.clamp(hip.y-at.y-maxRise,0,.112)
          }
          solve(...legs[support].slice(0,3),at,pin)
        }
        // Absorb the return through both legs after the kick unfolds.
        // Apply this before the sole solve so the boots stay on the floor.
        const load=ramp(.046,.167)*(1-ramp(.167,.353))
        model.position.y-=sink+supportLength*.039*load
        model.position.add(landingShift)
        if(plant&&phase<.874)pivotFoot(f,support,phase,plant)
        landKick(f,phase,support,landingLoad)
      }
      if(kicking&&Number.isFinite(f.attack.blockedAt))kickBrake(f,progress)
      if(!f.bodyHit&&f.stun>0&&f.down==null&&!f.heldBy){
        const u=1-f.stun/.25
        const chin=targets.head.getWorldPosition(new V())
        for(let i=0;i<2;i++){
          const side=i?-1:1
          const near=side*f.reactionSide>0
          const lift=T.MathUtils.smoothstep(u,near?.18:.035,near?.61:.29)*(1-T.MathUtils.smoothstep(u,.72,1))
          const glove=new V(side*(near?.183:.146),near?-.115:-.047,near?.19:.215)
          glove.multiplyScalar(height).applyQuaternion(f.root.quaternion).add(chin)
          const pole=new V(side*.134,-.31,-.066).applyQuaternion(f.root.quaternion)
          solve(...arms[i],glove,.86*lift,pole,false,true)
        }
      }
      if(f.bodyHit&&f.stun>0&&!f.heldBy&&f.down==null){
        // Draw both elbows in after the first shock. Keep the far hand
        // higher on a hook, and bring both down on a straight body kick.
        const progress=1-f.stun/.25
        const tuck=T.MathUtils.smoothstep(progress,.1,.4)*(1-T.MathUtils.smoothstep(progress,.54,1))
        const ribs=targets.chest.getWorldPosition(new V())
        for(let i=0;i<2;i++){
          const side=i?-1:1
          const high=side*f.reactionSide<0&&(f.footing?.heavy?f.footing.rib:true)
          const glove=new V(side*.133,high?.22:.087,.283).multiplyScalar(height).applyQuaternion(f.root.quaternion).add(ribs)
          const pole=new V(side*.109,-.31,-.075).applyQuaternion(f.root.quaternion)
          solve(...arms[i],glove,.89*tuck,pole)
        }
      }
      if(cover){
        // Let the head move with the hit first, then reacquire the rival.
        const recoverView=1-.46*T.MathUtils.smoothstep(f.flinch,0,.113)*(1-T.MathUtils.smoothstep(f.flinch,.113,.18))
        watchRival(f,.86*cover*recoverView,guard)
        // The wrist gives first. Roll the struck collar along the incoming
        // path before placing the elbow and glove, keeping bone lengths fixed.
        if(f.flinch>0&&f.guardImpact&&collars[f.guardArm]){
          const age=.18-f.flinch
          const give=T.MathUtils.smoothstep(age,.013,.064)*(1-T.MathUtils.smoothstep(age,.078,.18))
          const collar=collars[f.guardArm]
          const reach=arms[f.guardArm][0].getWorldPosition(new V()).sub(collar.getWorldPosition(new V()))
          const push=f.guardImpact.impulse.clone()
          push.y=(f.guardLow?-.36:.58)+.45*f.guardImpact.lift
          const load=cover*give*(f.guardKick?.245:.164)*f.guardImpact.response
          if(reach.lengthSq()>.0001)aim(collar,reach,reach.clone().addScaledVector(push,reach.length()*load))
        }
        const chin=targets.head.getWorldPosition(new V())
        for(let i=0;i<2;i++){
          const side=i?-1:1
          const reach=i?.153:.256+.048*lead
          const lift=i?-.077+.016*lead:-.119+.032*Math.cos(rhythm)
          const target=new V(side*(i?.163:.147),lift,reach)
            .lerp(new V(side*.126,(i?-.036:-.018)+.009*lead,i?.179:.212),guard)
            .multiplyScalar(height)
            .applyQuaternion(f.root.quaternion).add(chin)
          // Opposing stances mirror one another. The rear glove catches
          // the jab and the lead glove closes toward the cross. Raise
          // the outside forearm beside the brow for a high roundhouse.
          const meet=i?jab:cross
          // Retain the little independent lifts of each glove until
          // a catch needs the exact wrist target in front of the face.
          if(bounceMix>0)target.y+=bounce.hands[i]*supportLength*bounceMix*
            (1-Math.max(shell,brace,hookBrace))*(1-.67*guard)
          const cheek=Math.max(0,shell-Math.max(meet,i?0:temple))
          if(shell){
            const catchOffset=new V(side*(.042*cheek-.041*meet),.047*meet+.018*cheek,
              .052*meet-.026*cheek)
            if(!i)catchOffset.addScaledVector(new V(.042,.083,-.045),temple)
            target.add(catchOffset.multiplyScalar(height).applyQuaternion(f.root.quaternion))
          }
          const elbowCover=i?(f.jabElbow??f.jabCover):(f.crossElbow??f.crossCover)
          const fold=highCover*(1-temple)*(elbowCover??0)
          const pole=new V(side*(.13-.038*fold+(i?0:.092*temple)),-.32,
            -.078+.057*fold).applyQuaternion(f.root.quaternion)
          const hit=f.flinch>0&&f.guardArm===i?f.guardImpact:null
          const leverage=T.MathUtils.smoothstep(hit?.leverage??.64,.09,.96)
          const compression=hit?wristGive(f):0
          const give=compression*(.29+.81*leverage)
          if(brace){
            const offset=i?new V(-.094,-.112,.201):new V(.128,.073+.022*give,.249-.044*give)
            if(!i&&straight)offset.lerp(new V(.051,-.035+.039*give,.293-.057*give),straight)
            const anchor=i?chin:targets.chest.getWorldPosition(new V())
            offset.multiplyScalar(height).applyQuaternion(f.root.quaternion).add(anchor)
            if(i&&straight){
              const span=arms[i][1].getWorldPosition(new V()).distanceTo(arms[i][2].getWorldPosition(new V()))
              const backHand=new V(-.126,.122+.028*give,.249-.046*give)
                .multiplyScalar(T.MathUtils.clamp(span/.27,.87,1.14))
                .applyQuaternion(f.root.quaternion).add(targets.chest.getWorldPosition(new V()))
              offset.lerp(backHand,straight)
            }
            const elbow=i?new V(-.083,-.33,.012):new V(.114,-.34,.065-.079*give)
            if(!i){
              // Preserve a bent elbow even on a short rig with a turned
              // shoulder. Leave room for the wrist to yield on impact.
              const shoulder=arms[i][0].getWorldPosition(new V())
              const hinge=arms[i][1].getWorldPosition(new V())
              const upper=shoulder.distanceTo(hinge)
              const lower=hinge.distanceTo(arms[i][2].getWorldPosition(new V()))
              const span=upper+lower
              if(straight<1){
                // Fold against the ribs from the shoulder first. The
                // forearm rises from that elbow toward the cheek, even
                // when the torso turns away from an incoming shin.
                const tuck=new V(.14,-.94,.39-.19*give).setLength(upper)
                const rise=new V(-.26,.91,.32-.14*give).setLength(lower)
                const wrist=tuck.clone().add(rise).applyQuaternion(f.root.quaternion).add(shoulder)
                // Preserve some chest-relative reach as the support
                // shoulder yields, then let the glove follow the roll.
                offset.lerp(wrist,(1-straight)*.76)
                elbow.lerp(tuck,1-straight)
              }
              offset.sub(shoulder).clampLength(0,span*(.78+.07*straight)).add(shoulder)
            }
            target.lerp(offset,brace)
            if(i&&straight)elbow.lerp(new V(-.084,-.32,.062-.107*give),straight)
            if(!i&&straight)elbow.lerp(new V(.145,-.27,-.096-.034*give),straight)
            const elbowBrace=i?brace:cover*Math.max(f.ribElbow??sideCover,front)
            pole.lerp(elbow.applyQuaternion(f.root.quaternion),elbowBrace)
          }
          const rear=i?hookBrace:0
          if(rear){
            const span=arms[i][1].getWorldPosition(new V()).distanceTo(arms[i][2].getWorldPosition(new V()))
            const glove=new V(-.158,.092+.028*give,.223-.046*give)
              .multiplyScalar(T.MathUtils.clamp(span/.27,.87,1.14))
              .applyQuaternion(f.root.quaternion).add(targets.chest.getWorldPosition(new V()))
            const elbow=new V(-.16,-.32,.062-.107*give).applyQuaternion(f.root.quaternion)
            const share=rear*(1-.5*brace)
            target.lerp(glove,share)
            pole.lerp(elbow,cover*(f.hookElbow??f.hookCover??0)*(1-.5*brace))
          }
          if(hit){
            // Apply contact after the rib and hook poses. A glove catch
            // folds the wrist first. A short lever carries the same
            // impulse into the elbow while the glove stays by the cheek.
            const age=.18-f.flinch
            const shift=new V(-side*.035,hit.low?-.056:.044,-.061).applyQuaternion(f.root.quaternion)
            shift.lerp(hit.impulse.clone().multiplyScalar(.082),.42)
            shift.y+=(hit.low?-.018:.017)+.043*hit.lift
            const braced=Math.max(brace,rear)
            target.addScaledVector(shift,give*(hit.kick?1:.76)*(1-.68*braced))
            const delay=.023*leverage
            const fold=T.MathUtils.smoothstep(age,delay,.052+delay)*
              (1-T.MathUtils.smoothstep(age,.079+delay,.18))
            const load=fold*hit.response*(hit.kick?1:.81)*(1-.76*leverage)
            const push=hit.impulse.clone()
            push.y=.42*hit.lift+(hit.low?-.24:.17)
            pole.addScaledVector(push,.093*load)
            target.addScaledVector(push,.026*load)
          }
          const amount=cover*T.MathUtils.lerp(i?.87:.78,.97,guard)
          solve(...arms[i],target,T.MathUtils.lerp(amount,1,Math.max(brace,rear)),pole,false,true)
        }
      }
      if(kicking&&f.attack.round){
        // Set both hands before either fighter tests contact. Build
        // the counter-swing and recovery as one continuous wrist path.
        const hold=ramp(.034,.211)*(1-ramp(.78,.967))
        if(hold>0){
          const facing=f.root.quaternion
          const chin=targets.head.getWorldPosition(new V())
          const screen=ramp(.136,.365)*(1-ramp(.56,.788))
          const leadWrist=new V(.154-.037*screen,-.083+.035*screen,.211+.025*screen)
            .multiplyScalar(height).applyQuaternion(facing).add(chin)
          const leadPole=new V(.132,-.32,-.078*(1-screen)).applyQuaternion(facing)
          const source=f.attack.rib?bodyKick:high
          kickGuard(source,progress,0,facing,leadWrist,leadPole,hold)
          solve(...arms[0],leadWrist,hold*(.94+.06*screen),leadPole,false,true)

          // The hip stops first on a block. Let the elbow fold before
          // the glove comes back to the cheek, even on a late catch.
          const age=f.attack.blockedAt==null?0:f.attack.age-f.attack.blockedAt
          const brake=T.MathUtils.smoothstep(age,.018,.121)
          // A missed swing needs the rear hand out for balance until
          // the turning chest slows. Bring it back before touchdown.
          const miss=name==='RoundMiss'||name==='RibMiss'
          const back=ramp(.222,.581)*(1-ramp(miss?.67:.6,.858))*(1-.28*brake)
          const open=ramp(.27,.55)*(1-ramp(.58,.775))
          const pass=ramp(.215,.409)*(1-ramp(.442,.64))
          const fold=ramp(.574,.752)*(1-ramp(.79,.925))
          const swing=ramp(.14,.33)*(1-ramp(.662,.89))
          const [shoulder,elbow,wrist]=arms[1].map(o=>o.getWorldPosition(new V()))
          const span=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
          const arc=new V(-.16-.49*open-.13*pass+.06*fold,
            -.09-.24*back-.35*pass-.26*fold,.48-.97*back)
          const extension=arc.length()
          if(extension>.72)arc.setLength(.72+.17*Math.tanh((extension-.72)/.17))
          // Keep the glove on its outside path while the performer's
          // elbow opens and folds. Yield to the catch on a blocked kick.
          const balance=source?.armPose?.(progress)
          const free=swing*(1-.83*brake)
          if(source?.armReach&&source.wristLift){
            const blend=.68*free
            const reach=T.MathUtils.lerp(arc.length(),T.MathUtils.clamp(source.armReach(progress),.5,.965),blend)
            const lift=T.MathUtils.lerp(arc.y,T.MathUtils.clamp(source.wristLift(progress),-.79,.18),blend)
            const y=T.MathUtils.clamp(lift,-.95*reach,.95*reach)
            const flat=Math.sqrt(reach*reach-y*y)/Math.hypot(arc.x,arc.z)
            arc.set(arc.x*flat,y,arc.z*flat)
          }
          // Carry the performer's horizontal sweep through the same
          // turn as the kick. Fade out when the hand hangs vertically
          // or the two arcs point in opposite directions.
          if(balance&&free>0){
            const flat=balance.hand.clone().setY(0)
            const trust=T.MathUtils.smoothstep(flat.length(),.18,.56)
            const outside=arc.clone().setY(0).normalize()
            const turn=outside.cross(flat.normalize()).y
            const heading=Math.atan2(arc.z,-arc.x)
            const sweep=T.MathUtils.clamp(heading+.64*free*trust*turn,-1.47,1.47)
            arc.applyAxisAngle(axisY,sweep-heading)
          }
          const far=arc.multiplyScalar(span).applyQuaternion(facing).add(shoulder)
          const rearWrist=new V(-.166,-.079,.184).multiplyScalar(height)
            .applyQuaternion(facing).add(chin).lerp(far,swing)
          const rearPole=new V(-.129,-.332,-.094)
            .lerp(new V(-.11+.17*back,-.33+.08*pass,-.19-.13*pass),swing)
            .applyQuaternion(facing)
          if(balance&&free>0)followElbow(balance,facing,shoulder,rearWrist,rearPole,free)
          solve(...arms[1],rearWrist,hold*(.91+.09*swing),rearPole,false,true)
        }
      }
      if(kicking&&!f.attack.round){
        // As the front knee rises, bring the lead elbow outside it.
        // Recover the hand ahead of the descending leg. Keep the rear
        // wrist beside the jaw throughout the weight transfer.
        const tuck=ramp(.05,.31)*(1-ramp(.68,.95))
        // Bring the free hand forward as the unsupported heel folds.
        // The rear glove stays beside the face through the catch step.
        const balance=name==='FrontMiss'?ramp(.592,.727)*(1-ramp(.727,.9)):0
        const counter=ramp(.12,.47)*(1-ramp(.53,.81))
        const chin=targets.head.getWorldPosition(new V())
        for(let i=0;i<2&&tuck>0;i++){
          const offset=i?new V(-.165,-.071,.184):
            new V(.165+.161*counter+.061*balance,-.091-.171*counter,.29-.164*counter+.137*balance)
          const facing=f.root.quaternion
          const elbow=new V(i?-.11:.12+.17*counter,-.32,-.09).applyQuaternion(facing)
          const goal=offset.multiplyScalar(height).applyQuaternion(facing).add(chin)
          if(i===1)kickGuard(push,progress,i,facing,goal,elbow,tuck)
          if(i===0&&push?.armPose&&push.armReach&&push.wristLift){
            // The import normalises every kick to the right. Mirror
            // the push-kick arm back with the left leg, in local space.
            const sample=push.armPose(progress)
            sample.hand.x*=-1
            sample.bend.x*=-1
            const shoulder=arms[0][0].getWorldPosition(new V())
            const reach=T.MathUtils.clamp(push.armReach(progress),.36,.96)
            const arc=sample.hand.clone().multiplyScalar(reach)
            arc.y=T.MathUtils.clamp(push.wristLift(progress),-.84,.27)
            // Guide the glove outside the raised knee even when the
            // captured hand passes close to a narrower performer's hip.
            arc.x=Math.max(arc.x,.08+.14*counter)
            arc.z=Math.max(arc.z,-.46)
            arc.clampLength(.32,.96).multiplyScalar(armSpans[0]).applyQuaternion(facing)
            const caught=f.attack.blockedAt
            const brake=caught==null?0:T.MathUtils.smoothstep(f.attack.age-caught,.024,.164)
            const free=ramp(.09,.34)*(1-ramp(name==='FrontMiss'?.62:.54,.84))*(1-.63*brake)
            goal.lerp(arc.add(shoulder),.86*free)
            followElbow(sample,facing,shoulder,goal,elbow,free)
          }
          solve(...arms[i],goal,tuck*(i?.91:.86),elbow,false,true)
        }
      }
      if(f.attack?.kind==='j'&&f.down==null){
        const a=f.attack,u=a.age/a.duration
        const power=T.MathUtils.smoothstep(u,0,.16)*(1-T.MathUtils.smoothstep(u,.71,1))
        const striking=a.cross?1:0
        const sample=punchPose(a,u)
        if(sample){
          const arm=arms[striking],collar=collars[striking]
          const facing=f.root.quaternion
          const follow=power*(a.guarded?1-.69*ramp(.45,.63):1)
          if(collar&&follow>0){
            const axis=arm[0].getWorldPosition(new V()).sub(collar.getWorldPosition(new V()))
            const shift=sample.shoulderShift.clone().applyQuaternion(facing)
              .multiplyScalar(armSpans[striking]).clampLength(0,.39*axis.length())
            // The rib cage already carries most of the shoulder turn.
            if(axis.lengthSq()>.0001)aim(collar,axis,axis.clone().addScaledVector(shift,.28*follow))
          }
          // Hand off to the moving target during contact. A miss can
          // carry farther into the performer's return than a blocked hit.
          const arc=power*(1-.82*ramp(.26,.425)*(1-ramp(.51,.69)))
          const shoulder=arm[0].getWorldPosition(new V())
          const line=sample.hand.clone().multiplyScalar(T.MathUtils.clamp(sample.reach,.24,.987))
          line.x=T.MathUtils.clamp(line.x,-.54,.54)
          line.y=T.MathUtils.clamp(line.y,-.48,.41)
          line.z=Math.max(.12,line.z)
          const goal=line.clampLength(0,.987).multiplyScalar(armSpans[striking]).applyQuaternion(facing).add(shoulder)
          const pole=new V(striking?-.17:.17,a.hook?-.16:-.31,-.04).applyQuaternion(facing)
          followElbow(sample,facing,shoulder,goal,pole,1)
          solve(...arm,goal,.86*arc*(a.guarded?1-.58*ramp(.45,.56):1),pole,true)
        }
        const chin=targets.head.getWorldPosition(new V())
        for(let i=0;i<2;i++){
          // Keep the opposite hand beside the cheek and shorten the
          // hook's wind-up. Leave the striking wrist free through impact.
          const amount=i!==striking?.83*power:a.hook?.74*power*(1-T.MathUtils.smoothstep(u,.16,.37)):0
          // On the way back, lift a body hook to cheek height and
          // fold the elbow below the wrist before the next strike.
          const retrace=i===striking?ramp(.55,.79)*(1-ramp(.81,.989)):0
          if(retrace){
            const lift=a.hook?.112*(1-ramp(.61,.81)):0
            const glove=new V(i?-.153:.153,-.066-lift,(i?.177:.234)+.098*(1-ramp(.6,.82)))
              .multiplyScalar(height).applyQuaternion(f.root.quaternion).add(chin)
            const elbow=new V(i?-.136:.136,-.33,-.092).applyQuaternion(f.root.quaternion)
            solve(...arms[i],glove,.84*retrace,elbow,false,true)
          }
          if(!amount)continue
          const offset=new V(i?-.169:.169,-.094,i===striking?.09:.181)
            .multiplyScalar(height).applyQuaternion(f.root.quaternion)
          solve(...arms[i],chin.clone().add(offset),amount)
        }
      }
      if(!kicking||phase>.8){
        previous[0]=ankle(0)
        previous[1]=ankle(1)
        for(let i=0;i<2;i++)legs[i][2].getWorldPosition(lastFoot[i])
      }
    }
  }
}
