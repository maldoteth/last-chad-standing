import {kickClip} from './kicks.js'
import * as T from 'three'

const response=await fetch('/island/motion.json')
if(!response.ok)throw new Error('Motion library unavailable')
const clips=await response.json()
clips.FrontKick=kickClip(clips.Punch_Jab,false)
clips.RoundKick=kickClip(clips.Punch_Jab,true)
const Q=T.Quaternion,V=T.Vector3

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
  const sampled=new Q(),offset=new V(),current=new V()
  // Solve the two leg segments against the target surface, preserving
  // the animated knee plane and the foot rotation from the clip.
  const thigh=get('thigh_r','R_Thigh').o,calf=get('calf_r','R_Calf').o,foot=get('foot_r','R_Foot').o
  function aim(bone,from,to){
    const parent=bone.parent.getWorldQuaternion(new Q())
    const delta=new Q().setFromUnitVectors(from.normalize(),to.normalize())
    bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent))
  }
  function contact(f,phase){
    const target=f.attack.target
    const approach=T.MathUtils.smoothstep(phase,.31,.48)*(1-T.MathUtils.smoothstep(phase,.54,.71))
    if(!approach||target.evade>0||target.hp<=0)return
    const forward=new V(0,0,1).applyQuaternion(f.root.quaternion)
    const toward=target.p.clone().sub(f.p)
    if(toward.dot(forward)<.5||toward.length()>1.53)return
    const hip=thigh.getWorldPosition(new V()),knee=calf.getWorldPosition(new V())
    const end=foot.getWorldPosition(new V()),rotation=foot.getWorldQuaternion(new Q())
    const depth=end.clone().sub(target.p).dot(forward)
    if(depth<-.21)return
    const goal=end.clone().addScaledVector(forward,-(depth+.21)*approach)
    const a=knee.distanceTo(hip),b=end.distanceTo(knee),axis=goal.clone().sub(hip)
    const d=T.MathUtils.clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001)
    axis.normalize()
    const projection=(a*a-b*b+d*d)/(2*d)
    const bend=knee.clone().sub(hip)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize()
    const joint=axis.multiplyScalar(projection).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-projection*projection)))
    aim(thigh,knee.sub(hip),joint)
    const now=calf.getWorldPosition(new V())
    aim(calf,foot.getWorldPosition(new V()).sub(now),goal.sub(now))
    foot.quaternion.copy(foot.parent.getWorldQuaternion(new Q()).invert().multiply(rotation))
  }
  const planted=get('foot_l','L_Foot').o
  const ankle=()=>model.parent.worldToLocal(planted.getWorldPosition(new V()))
  let last=-1,anchor=null,previous=null
  return {
    reset(){
      for(const [bone,track] of tracks)bone.quaternion.copy(track.rest)
    },
    play(f,t,moving){
      const dt=t-last,blend=last<0||dt<=0||dt>.16?1:1-Math.exp(-dt*38)
      last=t
      let name='Punch_Jab',phase=0,weight=1,drive=0
      const kicking=f.attack?.kind==='k'&&f.down==null
      if(kicking&&!anchor){
        anchor=previous||ankle()
        anchor.y=get('foot_l','L_Foot').p.y
      }
      if(!kicking)anchor=null
      if(f.preview){
        weight=.16+.08*Math.sin(t*2.7)
      }else if(f.down!=null){
        name='Death01';phase=Math.min(1,f.down/1.5)
      }else if(f.heldBy){
        name='Hit_Head'
        phase=.1;weight=.35
      }else if(kicking){
        name=f.attack.round?'RoundKick':'FrontKick'
        phase=f.attack.age/f.attack.duration
      }else if(f.stun>0){
        name='Hit_Head';phase=(1-f.stun/.25)*.72;weight=Math.sin(Math.PI*(1-f.stun/.25))
      }else if(f.attack?.kind==='j'){
        name=f.attack.hook?'Hook':f.attack.cross?'Punch_Cross':'Punch_Jab'
        const u=f.attack.age/f.attack.duration,impact=f.attack.hook?8/32:f.attack.cross?9/30:6/26
        phase=u<.45?u*impact/.45:impact+(u-.45)*(1-impact)/.55
        drive=(f.attack.hook?0:.15)*Math.sin(Math.PI*u)
      }else if(f.attack||f.evade>0||f.block){
        weight=0
      }else if(moving>.05){
        name=moving>1?'Sprint_Loop':'Jog_Fwd_Loop'
        phase=f.clock/(2*Math.PI)%1
      }
      const clip=clips[name],frame=phase*(clip.root.length-1)
      const a=Math.floor(frame),b=Math.min(a+1,clip.root.length-1),u=frame-a
      for(const [bone,track] of tracks){
        const samples=track.samples[name]
        sampled.slerpQuaternions(samples[a],samples[b],u)
        bone.quaternion.slerp(sampled,weight)
        track.current.slerp(bone.quaternion,blend)
        bone.quaternion.copy(track.current)
      }
      if(f.down==null&&moving<.05&&f.stun<=0&&!f.attack&&!f.preview){
        waist.quaternion.premultiply(new Q().setFromAxisAngle(hinge,.26))
      }
      offset.fromArray(clip.root[a]).lerp(new V().fromArray(clip.root[b]),u).multiplyScalar(height)
      offset.z+=drive
      if(f.down==null&&moving<.05)offset.y+=.008*Math.sin(t*3.6+f.id)
      current.lerp(model.position.lerp(offset,weight),blend)
      model.position.copy(current)
      model.rotation.y*=1-weight*.85
      model.rotation.z*=1-weight
      if(!kicking)previous=ankle()
      if(anchor){
        const pin=1-T.MathUtils.smoothstep(phase,.76,1)
        model.position.addScaledVector(anchor.clone().sub(ankle()),pin)
        contact(f,phase)
      }
    }
  }
}
