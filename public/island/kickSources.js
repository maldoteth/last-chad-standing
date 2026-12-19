import {MathUtils,Quaternion,Vector3} from 'three'

// The capture uses centimetres and an arbitrary room heading. Sample
// segment directions only, leaving stride, contact and limb lengths
// under the control of the fighter's own rig.
function extract({skeleton,clip},side){
  const bone=name=>skeleton.bones.find(b=>b.name===side+name)
  const thigh=bone('Leg').position.clone(),shin=bone('Foot').position.clone()
  const length=thigh.length()+shin.length()
  const track=name=>clip.tracks.find(t=>t.name===name+'.quaternion')
  const hips=track('Hips'),upper=track(side+'UpLeg'),lower=track(side+'Leg')
  const frames=[]
  let peak=0,best=-Infinity
  for(let i=0;i<hips.times.length;i++){
    const q=new Quaternion().fromArray(hips.values,i*4)
      .multiply(new Quaternion().fromArray(upper.values,i*4))
    const a=thigh.clone().applyQuaternion(q)
    const b=shin.clone().applyQuaternion(q.multiply(new Quaternion().fromArray(lower.values,i*4)))
    const end=a.clone().add(b).divideScalar(length)
    // Pick a long, elevated strike rather than a tucked knee or the
    // perfectly straight leg in the initial standing calibration.
    const score=Math.hypot(end.x,end.z)+.48*end.y
    if(score>best){best=score;peak=i}
    frames.push({a:a.normalize(),b:b.normalize(),end})
  }
  if(best<.68||peak<4||peak>frames.length-5)return null
  const forward=frames[peak].end
  const yaw=-Math.atan2(forward.x,forward.z)
  const up=new Vector3(0,1,0)
  for(const frame of frames){
    for(const dir of [frame.a,frame.b]){
      dir.applyAxisAngle(up,yaw)
      if(side==='Left')dir.x=-dir.x
    }
  }
  // Trim the approach and the hold after touchdown, keeping the
  // different takeoff and recovery durations of the performer.
  let start=peak-3,finish=peak+3
  while(start>0&&frames[start].end.y>-.86&&peak-start<19)start--
  while(finish<frames.length-1&&frames[finish].end.y>-.86&&finish-peak<19)finish++
  return t=>{
    const f=t<.48?MathUtils.lerp(start,peak,t/.48):MathUtils.lerp(peak,finish,(t-.48)/.52)
    const i=Math.floor(f),next=Math.min(i+1,finish)
    const sample=key=>frames[i][key].clone().lerp(frames[next][key],f-i).normalize()
    const a=sample('a'),b=sample('b')
    // Keep the cross product unnormalised. Near extension the bend
    // plane loses definition and should contribute less to thigh roll.
    return {pitch:Math.acos(MathUtils.clamp(-a.y,-1,1)),arc:Math.atan2(a.x,a.z),
      knee:a.angleTo(b),hinge:a.clone().cross(b)}
  }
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
