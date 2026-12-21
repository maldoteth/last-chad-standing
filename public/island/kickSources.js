import {MathUtils,Quaternion,Vector3} from 'three'
import {kickPlant} from './kicks.js'

// The capture uses centimetres and an arbitrary room heading. Sample
// segment directions only, leaving stride, contact and limb lengths
// under the control of the fighter's own rig.
function extract({skeleton,clip},side){
  const bone=name=>skeleton.bones.find(b=>b.name===side+name)
  const thigh=bone('Leg').position.clone(),shin=bone('Foot').position.clone()
  const length=thigh.length()+shin.length()
  const track=name=>clip.tracks.find(t=>t.name===name+'.quaternion')
  const hips=track('Hips'),upper=track(side+'UpLeg'),lower=track(side+'Leg')
  const toe=bone('ToeBase')?.position,foot=track(side+'Foot')
  // Measure flexion from the capture's own ankle-to-toe offset. The
  // barefoot rig already points down toward the ball in the bind pose.
  const neutral=toe&&shin.angleTo(toe)
  // Measure the opposite knee in its parent's frame. Hip rotation
  // and the room heading cancel out of the angle between segments.
  const support=side==='Left'?'Right':'Left'
  const femur=skeleton.bones.find(b=>b.name===support+'Leg')?.position
  const tibia=skeleton.bones.find(b=>b.name===support+'Foot')?.position
  const hinge=track(support+'Leg')
  const supportToe=skeleton.bones.find(b=>b.name===support+'ToeBase')?.position
  const stance=[hips,track(support+'UpLeg'),hinge,track(support+'Foot')]
  const socket=skeleton.bones.find(b=>b.name===support+'UpLeg')?.position
  const strikeSocket=bone('UpLeg')?.position
  const pivotSpan=femur&&tibia&&femur.length()+tibia.length()
  const hasStance=supportToe&&stance.every(Boolean)
  // Follow the striking side from the pelvis to the wrist. Height
  // and reach relative to the shoulder survive changes of heading.
  const chain=['Hips','ToSpine','Spine','Spine1',side+'Shoulder',side+'Arm'].map(track)
  // The spine channels use different local axes. Accumulate their
  // offsets in capture space to obtain the pelvis-to-neck direction.
  const spine=['ToSpine','Spine','Spine1','Neck'].map(name=>
    skeleton.bones.find(b=>b.name===name)?.position)
  const hasSpine=spine.every(Boolean)&&chain.slice(0,4).every(Boolean)
  // Measure the line between the two upper arm sockets. Each collar
  // moves independently under Spine1 as the arms counter the kick.
  const collars=[support,side].map(prefix=>({
    base:skeleton.bones.find(b=>b.name===prefix+'Shoulder')?.position,
    socket:skeleton.bones.find(b=>b.name===prefix+'Arm')?.position,
    rotation:track(prefix+'Shoulder')
  }))
  const hasCollars=hasSpine&&collars.every(c=>c.base&&c.socket&&c.rotation)
  const arm=bone('ForeArm')?.position,forearm=bone('Hand')?.position
  const elbow=track(side+'ForeArm')
  const span=arm&&forearm&&arm.length()+forearm.length()
  const guardArm=skeleton.bones.find(b=>b.name===support+'ForeArm')?.position
  const guardForearm=skeleton.bones.find(b=>b.name===support+'Hand')?.position
  const guardSpan=guardArm&&guardForearm&&guardArm.length()+guardForearm.length()
  const guardChain=[collars[0].rotation,track(support+'Arm'),track(support+'ForeArm')]
  const hasGuard=guardSpan&&guardChain.every(Boolean)
  const frames=[]
  let peak=0,best=-Infinity
  for(let i=0;i<hips.times.length;i++){
    const pelvis=new Quaternion().fromArray(hips.values,i*4)
    const q=pelvis.clone()
      .multiply(new Quaternion().fromArray(upper.values,i*4))
    const a=thigh.clone().applyQuaternion(q)
    const b=shin.clone().applyQuaternion(q.multiply(new Quaternion().fromArray(lower.values,i*4)))
    const end=a.clone().add(b).divideScalar(length)
    // Pick a long, elevated strike rather than a tucked knee or the
    // perfectly straight leg in the initial standing calibration.
    const score=Math.hypot(end.x,end.z)+.48*end.y
    if(score>best){best=score;peak=i}
    const flex=femur&&tibia&&hinge
      ? femur.angleTo(tibia.clone().applyQuaternion(new Quaternion().fromArray(hinge.values,i*4)))
      : null
    const ankle=toe&&foot?neutral-shin.angleTo(toe.clone().applyQuaternion(
      new Quaternion().fromArray(foot.values,i*4))):null
    let reach=null,lift=null,hand=null,bend=null
    if(span&&elbow&&chain.every(Boolean)){
      const rot=new Quaternion(),part=new Quaternion()
      for(const joint of chain)rot.multiply(part.fromArray(joint.values,i*4))
      const joint=arm.clone().applyQuaternion(rot)
      const wrist=joint.clone()
      wrist.add(forearm.clone().applyQuaternion(rot.multiply(part.fromArray(elbow.values,i*4))))
      reach=wrist.length()/span
      lift=wrist.y/span
      hand=wrist.normalize()
      bend=joint.projectOnPlane(hand).divideScalar(span)
    }
    let torso=null,across=null,guardWrist=null,guardBend=null
    if(hasSpine){
      const rot=new Quaternion(),part=new Quaternion()
      torso=new Vector3()
      for(let j=0;j<spine.length;j++){
        rot.multiply(part.fromArray(chain[j].values,i*4))
        torso.add(spine[j].clone().applyQuaternion(rot))
      }
      torso.normalize()
      if(hasGuard){
        const q=rot.clone()
        for(let j=0;j<2;j++)q.multiply(part.fromArray(guardChain[j].values,i*4))
        const joint=guardArm.clone().applyQuaternion(q)
        q.multiply(part.fromArray(guardChain[2].values,i*4))
        guardWrist=guardForearm.clone().applyQuaternion(q).add(joint).divideScalar(guardSpan)
        guardBend=joint.projectOnPlane(guardWrist).divideScalar(guardSpan)
      }
      if(hasCollars){
        const [guard,strike]=collars.map(c=>c.socket.clone()
          .applyQuaternion(part.fromArray(c.rotation.values,i*4)).add(c.base))
        across=guard.sub(strike).applyQuaternion(rot).normalize()
      }
    }
    let sole=null,offset=null,clearance=null,toeDown=null,stanceVector=null,stanceAxis=null,kneeOffset=null
    if(hasStance){
      const rot=new Quaternion(),part=new Quaternion()
      // Reconstruct the supporting ankle relative to the pelvis. Its
      // horizontal distance survives mirroring and the performer's turn.
      const base=new Vector3()
      const segments=[socket,femur,tibia]
      for(const [j,joint] of stance.entries()){
        rot.multiply(part.fromArray(joint.values,i*4))
        if(!segments[j])continue
        const segment=segments[j].clone().applyQuaternion(rot)
        if(j===1)kneeOffset=segment.clone()
        if(j===2&&kneeOffset&&pivotSpan){
          stanceAxis=kneeOffset.clone().add(segment).normalize()
          // Keep the distance off the hip-to-ankle line. Normalising
          // a nearly straight knee would amplify capture noise.
          kneeOffset.projectOnPlane(stanceAxis).divideScalar(pivotSpan)
        }
        base.add(segment)
      }
      if(socket&&pivotSpan){
        offset=Math.hypot(base.x,base.z)/pivotSpan
        stanceVector=base.clone().divideScalar(pivotSpan)
      }
      sole=supportToe.clone().applyQuaternion(rot)
      if(strikeSocket&&socket&&pivotSpan&&toe&&foot){
        // Compare both soles in the same pelvis-relative frame. A tilted
        // pelvis or crouching support knee can lower a folded leg to ground.
        const heel=strikeSocket.clone().applyQuaternion(pelvis).add(a).add(b)
        const ball=toe.clone().applyQuaternion(q.multiply(part.fromArray(foot.values,i*4)))
        const floor=base.y+Math.min(-.065*pivotSpan,sole.y)
        clearance=(heel.y+Math.min(-.065*length,ball.y)-floor)/length
        // Compare the ball to the heel pad rather than the ankle joint.
        // A flat bare foot already slopes down from the ankle to the toes.
        toeDown=Math.atan2(-ball.y-.065*length,Math.hypot(ball.x,ball.z))
      }
      sole.normalize()
    }
    frames.push({a:a.normalize(),b:b.normalize(),end,flex,ankle,reach,lift,hand,bend,torso,across,sole,
      offset,clearance,toeDown,stanceVector,stanceAxis,kneeOffset,guardWrist,guardBend})
  }
  if(best<.68||peak<4||peak>frames.length-5)return null
  const forward=frames[peak].end
  const yaw=-Math.atan2(forward.x,forward.z)
  const up=new Vector3(0,1,0)
  for(const frame of frames){
    // The runtime plants the original support leg. Preserve its signed
    // position before reflecting the left kick into the clip template.
    if(frame.stanceVector)frame.lateral=frame.stanceVector.applyAxisAngle(up,yaw).x
    if(frame.sole){
      const {x,y,z}=frame.sole
      frame.supportPitch=Math.atan2(-y,Math.hypot(x,z))
    }
    frame.stanceAxis?.applyAxisAngle(up,yaw)
    frame.kneeOffset?.applyAxisAngle(up,yaw)
    // The guarding arm is applied directly on its original side.
    frame.guardWrist?.applyAxisAngle(up,yaw)
    frame.guardBend?.applyAxisAngle(up,yaw)
    for(const dir of [frame.a,frame.b,frame.torso,frame.across,frame.sole,frame.hand,frame.bend]){
      if(!dir)continue
      dir.applyAxisAngle(up,yaw)
      if(side==='Left')dir.x=-dir.x
    }
  }
  // Trim the approach and the hold after touchdown, keeping the
  // different takeoff and recovery durations of the performer.
  let start=peak-3,finish=peak+3
  const airborne=frame=>frame.clearance===null?frame.end.y>-.86:frame.clearance>.045
  while(start>0&&airborne(frames[start])&&peak-start<19)start--
  while(finish<frames.length-1&&airborne(frames[finish])&&finish-peak<19)finish++
  // Use one playback speed through contact even when the approach and
  // recoil contain different numbers of samples. Ease to rest at plant.
  const contact=.48
  const rise=(peak-start)/contact,fall=(finish-peak)/(kickPlant-contact)
  const speed=2*rise*fall/(rise+fall)
  const frameAt=t=>{
    if(t<=0)return start
    if(t>=kickPlant)return finish
    const early=t<contact
    const duration=early?contact:kickPlant-contact
    const u=(early?t:t-contact)/duration,v=1-u
    const from=early?start:peak,to=early?peak:finish
    const tangent=v*(early?rise:speed)-u*(early?speed:0)
    return MathUtils.clamp(MathUtils.lerp(from,to,u*u*(3-2*u))+duration*u*v*tangent,from,to)
  }
  const capture=t=>{
    const f=frameAt(t)
    const i=Math.floor(f),next=Math.min(i+1,finish)
    const sample=key=>frames[i][key].clone().lerp(frames[next][key],f-i).normalize()
    const a=sample('a'),b=sample('b')
    // Keep the cross product unnormalised. Near extension the bend
    // plane loses definition and should contribute less to thigh roll.
    return {pitch:Math.acos(MathUtils.clamp(-a.y,-1,1)),arc:Math.atan2(a.x,a.z),
      knee:a.angleTo(b),hinge:a.clone().cross(b),torso:hasSpine?sample('torso'):null,
      across:hasCollars?sample('across'):null,sole:hasStance?sample('sole'):null}
  }
  for(const [key,name] of [['flex','supportBend'],['ankle','anklePitch'],
    ['reach','armReach'],['lift','wristLift'],['offset','supportOffset'],['lateral','supportSide'],
    ['clearance','soleGap'],['toeDown','toeDown'],['supportPitch','supportPitch']]){
    if(!frames.every(frame=>Number.isFinite(frame[key])))continue
    const smooth=frames.map((frame,i)=>
      .5*frame[key]+.25*(frames[Math.max(0,i-1)][key]+frames[Math.min(frames.length-1,i+1)][key]))
    capture[name]=t=>{
      const f=frameAt(t),i=Math.floor(f)
      return MathUtils.lerp(smooth[i],smooth[Math.min(i+1,finish)],f-i)
    }
  }
  if(capture.supportPitch){
    // The ankle sits above the toe even with a flat foot. Remove the
    // shallower of the two standing angles before transferring the roll.
    const flat=Math.min(capture.supportPitch(0),capture.supportPitch(kickPlant))
    capture.heelRise=t=>Math.max(0,capture.supportPitch(t)-flat)
  }
  if(capture.soleGap&&capture.toeDown){
    // Remove the capture's floor bias at each end independently. If
    // trimming ran out of frames in mid-air, keep the authored landing.
    const takeoff=capture.soleGap(0),landing=capture.soleGap(kickPlant)
    capture.footFlight=t=>{
      const base=t<contact?takeoff:landing
      if(Math.abs(base)>.09)return null
      return {gap:Math.max(0,capture.soleGap(t)-base),pitch:capture.toeDown(t)}
    }
  }
  if(frames.every(frame=>frame.stanceAxis&&frame.kneeOffset)){
    capture.standingKnee=t=>{
      const f=frameAt(t),i=Math.floor(f),next=Math.min(i+1,finish)
      const axis=frames[i].stanceAxis.clone().lerp(frames[next].stanceAxis,f-i).normalize()
      const bend=frames[i].kneeOffset.clone().lerp(frames[next].kneeOffset,f-i).projectOnPlane(axis)
      return {axis,bend}
    }
  }
  // Keep the elbow offset unnormalised. A straight arm has no
  // reliable bend plane and should contribute almost no swivel.
  if(frames.every(frame=>frame.hand&&frame.bend)){
    capture.armPose=t=>{
      const f=frameAt(t),i=Math.floor(f),next=Math.min(i+1,finish)
      const sample=key=>frames[i][key].clone().lerp(frames[next][key],f-i)
      return {hand:sample('hand').normalize(),bend:sample('bend')}
    }
  }
  if(frames.every(frame=>frame.guardWrist&&frame.guardBend)){
    capture.guardPose=t=>{
      const f=frameAt(t),i=Math.floor(f),next=Math.min(i+1,finish)
      const sample=key=>frames[i][key].clone().lerp(frames[next][key],f-i)
      // Remove the performer's resting reach and return drift. The
      // fighter's own jaw and stance set both ends of the trajectory.
      const rest=frames[start].guardWrist.clone().lerp(frames[finish].guardWrist,(f-start)/(finish-start))
      const wrist=sample('guardWrist')
      return {delta:wrist.clone().sub(rest),hand:wrist.normalize(),bend:sample('guardBend')}
    }
  }
  return capture
}

export async function kickSources(){
  const files=['Male2_G17_PushKickLeft','Male2_G9_RoundhouseRightT2','Male2_G15_RoundhouseBodyRight']
  try{
    const {BVHLoader}=await import('three/addons/loaders/BVHLoader.js')
    return await Promise.all(files.map(async (name,i)=>{
      try{
        const response=await fetch('/island/capture/'+name+'.bvh',{signal:AbortSignal.timeout(6000)})
        if(!response.ok)throw new Error('HTTP '+response.status)
        const sample=extract(new BVHLoader().parse(await response.text()),i?'Right':'Left')
        if(!sample)throw new Error('No extended kick')
        return sample
      }catch(error){
        console.warn('Using authored kick for '+name,error)
        return null
      }
    }))
  }catch(error){
    console.warn('Using authored kicks',error)
    return []
  }
}
