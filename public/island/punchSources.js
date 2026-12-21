import {MathUtils,Vector3} from 'three'

// Ignore room translation. Reconstruct the performer around the pelvis
// and express hand travel in units of their own arm span.
function measure({skeleton,clip},side,hook){
  const bone=name=>skeleton.bones.find(b=>b.name===name)
  const shoulder=bone(side+'Arm'),elbow=bone(side+'ForeArm'),wrist=bone(side+'Hand')
  const opposite=bone((side==='Left'?'Right':'Left')+'Arm')
  const hips=bone('Hips')
  const knees=['Left','Right'].map(prefix=>bone(prefix+'Leg'))
  const ankles=['Left','Right'].map(prefix=>bone(prefix+'Foot'))
  const toe=bone('RightToeBase')
  const stance=toe&&knees.every(Boolean)&&ankles.every(Boolean)
  const span=elbow.position.length()+wrist.position.length()
  const tracks=[]
  const chain=new Set()
  for(let tip of [wrist,opposite,...(stance?ankles:[])]){
    while(tip?.isBone){
      chain.add(tip)
      tip=tip.parent
    }
  }
  for(const joint of chain){
    const track=clip.tracks.find(t=>t.name===joint.name+'.quaternion')
    if(track)tracks.push([joint,track])
  }
  const frames=[]
  let best=-Infinity,peak=0
  for(let frame=0;frame<tracks[0][1].times.length;frame++){
    for(const [joint,track] of tracks)joint.quaternion.fromArray(track.values,4*frame)
    const origin=shoulder.getWorldPosition(new Vector3())
    const socket=origin.clone().sub(opposite.getWorldPosition(new Vector3())).multiplyScalar(.5/span)
    const spine=origin.clone().addScaledVector(socket,-span).sub(hips.getWorldPosition(new Vector3())).normalize()
    const fore=elbow.getWorldPosition(new Vector3()).sub(origin).divideScalar(span)
    const hand=wrist.getWorldPosition(new Vector3()).sub(origin).divideScalar(span)
    const line=hand.clone().add(socket)
    // Measure from the chest so a bent hook peaks as the shoulder turns.
    // Disregard a calibration pose with both arms extended sideways.
    const sideways=hand.dot(socket)/Math.max(.001,socket.length())
    const score=Math.hypot(line.x,line.z)-.38*Math.abs(line.y+(hook?.21:0))-
      .88*MathUtils.smoothstep(sideways,.78,.98)
    if(frame>=2&&frame<tracks[0][1].times.length-2&&score>best){best=score;peak=frame}
    // Both knee angles are independent of room heading. Keep the rear
    // toe in room space to measure its turn relative to the entry pose.
    const flex=stance?knees.map((knee,i)=>knee.position.angleTo(
      ankles[i].position.clone().applyQuaternion(knee.quaternion))):null
    const lever=stance?toe.getWorldPosition(new Vector3()).sub(ankles[1].getWorldPosition(new Vector3())):null
    frames.push({hand,fore,socket,line,spine,flex,lever})
  }
  if(!(best>.45)||peak<2||peak>=frames.length-2)throw new Error('No punch extension')
  const up=new Vector3(0,1,0),line=frames[peak].line
  const turn=-Math.atan2(line.x,line.z)
  for(const f of frames){
    for(const dir of [f.hand,f.fore,f.socket,f.spine])dir.applyAxisAngle(up,turn)
  }
  const rate=1/(tracks[0][1].times[1]-tracks[0][1].times[0])
  if(!Number.isFinite(rate)||rate<=0)throw new Error('Invalid capture timing')
  const start=Math.max(0,peak-Math.round(.32*rate))
  const end=Math.min(frames.length-1,peak+Math.round(.39*rate))
  const pitch=v=>Math.atan2(-v.y,Math.hypot(v.x,v.z))
  const entry=frames[start].lever
  const flat=stance?Math.min(pitch(entry),pitch(frames[end].lever)):0
  // Match playback speed across contact even if the recording ends
  // sooner on one side. Preserve the measured hand and torso timing.
  const enter=(peak-start)/.45,exit=(end-peak)/.55
  const shared=2*enter*exit/(enter+exit)
  return u=>{
    const before=u<.45,v=before?u/.45:(u-.45)/.55
    const frame=before?MathUtils.lerp(start,peak,v)+.45*(enter-shared)*v*v*(1-v):
      MathUtils.lerp(peak,end,v)+.55*(shared-exit)*v*(1-v)*(1-v)
    const i=Math.floor(frame),next=Math.min(i+1,end)
    const at=key=>frames[i][key].clone().lerp(frames[next][key],frame-i)
    const hand=at('hand'),reach=hand.length()
    hand.normalize()
    const bend=at('fore').projectOnPlane(hand)
    const socket=at('socket')
    const shoulderShift=socket.clone().sub(frames[start].socket)
    let feet=null
    if(stance){
      const lever=at('lever')
      const yaw=Math.atan2(entry.z*lever.x-entry.x*lever.z,entry.x*lever.x+entry.z*lever.z)
      const lift=MathUtils.clamp(pitch(lever)-flat,0,.46)
      const flex=frames[i].flex.map((v,k)=>MathUtils.lerp(v,frames[next].flex[k],frame-i))
      if(Number.isFinite(yaw+lift+flex[0]+flex[1]))feet={yaw,lift,flex}
    }
    return {hand,reach,bend,shoulderShift,socket,spine:at('spine').normalize(),feet}
  }
}

// Sample changes around the performer's own guard. Keep room heading,
// stance width and absolute glove height out of the retargeted motion.
function measureBounce({skeleton,clip}){
  const bone=name=>skeleton.bones.find(b=>b.name===name)
  const hips=bone('Hips'),root=clip.tracks.find(t=>t.name==='Hips.position')
  const span=bone('LeftLeg').position.length()+bone('LeftFoot').position.length()
  const tracks=skeleton.bones.map(b=>[b,clip.tracks.find(t=>t.name===b.name+'.quaternion')])
    .filter(([,track])=>track)
  const get=name=>bone(name).getWorldPosition(new Vector3())
  const frames=[]
  const step=root.times[1]-root.times[0]
  if(!(step>0&&span>0&&root.times.length>=12))throw new Error('Invalid stance timing')
  for(let i=0;i<root.times.length;i++){
    for(const [joint,track] of tracks)joint.quaternion.fromArray(track.values,i*4)
    hips.updateWorldMatrix(true,true)
    const front=get('LeftFoot'),back=get('RightFoot')
    const line=front.clone().sub(back)
    line.y=0
    const centre=back.lerp(front,.5)
    const balance=get('Hips').sub(centre).dot(line.normalize())/span
    const left=get('LeftArm'),right=get('RightArm')
    const across=left.clone().sub(right),base=get('LeftUpLeg').sub(get('RightUpLeg'))
    const twist=Math.atan2(base.z*across.x-base.x*across.z,base.x*across.x+base.z*across.z)
    const chin=get('Head').y
    frames.push([root.values[i*3+1]/span,balance,twist,
      (get('LeftHand').y-chin)/span,(get('RightHand').y-chin)/span])
  }
  const mean=frames[0].map((_,k)=>frames.reduce((sum,f)=>sum+f[k],0)/frames.length)
  if(!mean.every(Number.isFinite))throw new Error('Invalid guard pose')
  const overlap=Math.min(Math.floor(frames.length/4),Math.max(3,Math.round(.24/step)))
  const cycle=frames.length-1-overlap
  const at=(u,k)=>{
    const i=Math.floor(u)
    return MathUtils.lerp(frames[i][k],frames[Math.min(i+1,frames.length-1)][k],u-i)
  }
  return time=>{
    const u=MathUtils.euclideanModulo(time/step,cycle)
    const weight=MathUtils.smoothstep(u,0,overlap)
    const sample=(k,limit)=>{
      const value=u<overlap?MathUtils.lerp(at(u+cycle,k),at(u,k),weight):at(u,k)
      return limit*Math.tanh((value-mean[k])/limit)
    }
    return {rise:sample(0,.054),shift:sample(1,.12),twist:sample(2,.19),
      hands:[sample(3,.061),sample(4,.061)]}
  }
}

let bounce
export function guardBounce(time,id){
  return bounce?.(time*(.94+.032*(id%5))+.37*id)
}

const captures=new Map()
const files=['Male2_E1_JabLeft','Male2_E4_CrossRight','Male2_E9_BodyHookLeft']
async function load(name,index){
  try{
    const [response,{BVHLoader},{inflateSync}]=await Promise.all([
      fetch('/island/capture/'+name+'.bvh.deflate',{signal:AbortSignal.timeout(8000)}),
      import('three/addons/loaders/BVHLoader.js'),
      import('three/addons/libs/fflate.module.js')
    ])
    if(!response.ok)throw new Error('HTTP '+response.status)
    const bytes=inflateSync(new Uint8Array(await response.arrayBuffer()))
    const data=new BVHLoader().parse(new TextDecoder().decode(bytes))
    if(index===-1)bounce=measureBounce(data)
    else captures.set(index,measure(data,index===1?'Right':'Left',index===2))
  }catch(error){
    console.warn('Using base motion for '+name,error)
  }
}
files.forEach(load)
load('Male2_E8_Bounce',-1)

// Switch sources only between punches, never halfway through a strike.
export function punchPose(attack,u){
  if(attack.punchSource===undefined)
    attack.punchSource=captures.get(attack.hook?2:attack.cross?1:0)??null
  if(!attack.punchSource)return null
  if(attack.sampleTime!==u){
    attack.punchSample=attack.punchSource(MathUtils.clamp(u,0,1))
    attack.sampleTime=u
  }
  return attack.punchSample
}
