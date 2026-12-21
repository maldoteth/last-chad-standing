import {MathUtils,Vector3} from 'three'

// Keep the timing between joints, but let each fighter's own guard
// determine the final pad position and the width of the parry.
function measure({skeleton,clip},side,middle){
  const bone=name=>skeleton.bones.find(b=>b.name===name)
  const hips=bone('Hips')
  const joints=['Hand','ForeArm','Arm'].map(name=>bone(side+name))
  const tracks=[]
  for(let b=joints[0];b?.isBone;b=b.parent){
    const track=clip.tracks.find(t=>t.name===b.name+'.quaternion')
    if(track)tracks.push([b,track])
  }
  const times=tracks[0][1].times
  const frames=[]
  let peak=0
  for(let i=0;i<times.length;i++){
    for(const [b,track] of tracks)b.quaternion.fromArray(track.values,i*4)
    const origin=hips.getWorldPosition(new Vector3())
    const pose=joints.map(b=>b.getWorldPosition(new Vector3()).sub(origin))
    frames.push(pose)
    if(pose[0].y>frames[peak][0].y)peak=i
  }
  if(middle){
    // At rib level a high wrist often belongs to the resting guard.
    // Find the forearm excursion shared by entry and recovery, ignoring
    // any translation of the performer across the capture floor.
    const last=frames.length-1
    let best=0
    for(let i=2;i<=last-2;i++){
      const gap=end=>frames[i][0].distanceTo(frames[end][0])+
        .86*frames[i][1].distanceTo(frames[end][1])
      const score=Math.min(gap(0),gap(last))
      if(score>best){best=score;peak=i}
    }
  }
  if(peak<2||peak>frames.length-3)throw new Error('Incomplete block')
  const span=joints[0].position.length()+joints[1].position.length()
  const windowSize=Math.round(.36/(times[1]-times[0]))
  const start=Math.max(0,peak-windowSize),end=Math.min(frames.length-1,peak+windowSize)
  function curve(base){
    return frames.map(pose=>pose.map((point,j)=>{
      const from=frames[base][j]
      const axis=frames[peak][j].clone().sub(from)
      // Disregard tiny changes in the shoulder on a stationary catch.
      if(axis.length()<span*(j===2?.035:.09))return null
      return MathUtils.clamp(point.clone().sub(from).dot(axis)/axis.lengthSq(),0,1)
    }))
  }
  const enter=curve(start),exit=curve(end)
  return (u,tuck)=>{
    const rising=u<.45,rows=rising?enter:exit
    const t=rising?MathUtils.lerp(start,peak,u/.45):MathUtils.lerp(peak,end,(u-.45)/.55)
    const k=Math.floor(t),next=Math.min(end,k+1)
    // Pin the contact interval and fade into the normal stance at
    // either end so the recording cannot shift a resolved collision.
    const blend=.94*tuck*(1-tuck)
    return rows[k].map((value,j)=>value===null?tuck:
      MathUtils.lerp(tuck,MathUtils.lerp(value,rows[next][j],t-k),blend))
  }
}

const blocks=new Map()
async function load(side,name,middle=false){
  try{
    const [response,{BVHLoader},{inflateSync}]=await Promise.all([
      fetch('/island/capture/'+name+'.bvh.deflate',{signal:AbortSignal.timeout(8000)}),
      import('three/addons/loaders/BVHLoader.js'),
      import('three/addons/libs/fflate.module.js')
    ])
    if(!response.ok)throw new Error('HTTP '+response.status)
    const bytes=inflateSync(new Uint8Array(await response.arrayBuffer()))
    const data=new BVHLoader().parse(new TextDecoder().decode(bytes))
    blocks.set(side+(middle?'Middle':'High'),measure(data,side,middle))
  }catch(error){
    console.warn('Using base guard for '+name,error)
  }
}
load('Left','Male2_E11_BlockLeftHigh')
load('Right','Male2_E13_BlockRightHigh')
load('Left','Male2_E15_BlockLeftMiddle',true)
load('Right','Male2_E16_BlockRightMiddle',true)

export function blockPose(strike,u,tuck){
  if(strike.blockSource===undefined){
    const key=strike.rib?'LeftMiddle':strike.hook?'RightMiddle':strike.cross?'LeftHigh':'RightHigh'
    strike.blockSource=blocks.get(key)??null
  }
  return strike.blockSource?.(u,tuck)??[tuck,tuck,tuck]
}
