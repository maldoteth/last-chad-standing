import {MathUtils,Vector3} from 'three'

// Ignore room translation. Reconstruct the performer from the pelvis up
// and express hand travel in units of their own arm span.
function measure({skeleton,clip},side,hook){
  const bone=name=>skeleton.bones.find(b=>b.name===name)
  const shoulder=bone(side+'Arm'),elbow=bone(side+'ForeArm'),wrist=bone(side+'Hand')
  const opposite=bone((side==='Left'?'Right':'Left')+'Arm')
  const span=elbow.position.length()+wrist.position.length()
  const tracks=[]
  const chain=new Set()
  for(let tip of [wrist,opposite]){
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
    const fore=elbow.getWorldPosition(new Vector3()).sub(origin).divideScalar(span)
    const hand=wrist.getWorldPosition(new Vector3()).sub(origin).divideScalar(span)
    const line=hand.clone().add(socket)
    // Measure from the chest so a bent hook peaks as the shoulder turns.
    // Disregard a calibration pose with both arms extended sideways.
    const sideways=hand.dot(socket)/Math.max(.001,socket.length())
    const score=Math.hypot(line.x,line.z)-.38*Math.abs(line.y+(hook?.21:0))-
      .88*MathUtils.smoothstep(sideways,.78,.98)
    if(frame>=2&&frame<tracks[0][1].times.length-2&&score>best){best=score;peak=frame}
    frames.push({hand,fore,socket,line})
  }
  if(!(best>.45)||peak<2||peak>=frames.length-2)throw new Error('No punch extension')
  const up=new Vector3(0,1,0),line=frames[peak].line
  const turn=-Math.atan2(line.x,line.z)
  for(const f of frames){
    for(const dir of [f.hand,f.fore,f.socket])dir.applyAxisAngle(up,turn)
  }
  const rate=1/(tracks[0][1].times[1]-tracks[0][1].times[0])
  if(!Number.isFinite(rate)||rate<=0)throw new Error('Invalid capture timing')
  const start=Math.max(0,peak-Math.round(.32*rate))
  const end=Math.min(frames.length-1,peak+Math.round(.39*rate))
  return u=>{
    const frame=u<.45?MathUtils.lerp(start,peak,u/.45):MathUtils.lerp(peak,end,(u-.45)/.55)
    const i=Math.floor(frame),next=Math.min(i+1,end)
    const at=key=>frames[i][key].clone().lerp(frames[next][key],frame-i)
    const hand=at('hand'),reach=hand.length()
    hand.normalize()
    const bend=at('fore').projectOnPlane(hand)
    const shoulderShift=at('socket').sub(frames[start].socket)
    return {hand,reach,bend,shoulderShift}
  }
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
    captures.set(index,measure(data,index===1?'Right':'Left',index===2))
  }catch(error){
    console.warn('Using base punch for '+name,error)
  }
}
files.forEach(load)

// Switch sources only between punches, never halfway through a strike.
export function punchPose(attack,u){
  if(attack.punchSource===undefined)
    attack.punchSource=captures.get(attack.hook?2:attack.cross?1:0)??null
  return attack.punchSource?.(MathUtils.clamp(u,0,1))
}
