import {Group,Vector3 as V,Quaternion as Q,Euler,MathUtils} from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'

// Keep the fighting skeleton available for combat contacts. The driver
// shares the selected fighter's mesh and textures, with independent bones.
export function driverRig(model,bones,targets,grips){
  const bind=new Map()
  for(const [name,{o,q,p}] of bones){
    bind.set(name,{p,q,local:o.quaternion.clone(),position:o.position.clone(),
      parent:o.quaternion.clone().multiply(q.clone().invert())})
  }
  const origin=model.position.clone(),orientation=model.quaternion.clone()
  const at=o=>bind.get(o.name)
  let actor,joints
  function prepare(){
    const copy=clone(model),nodes=new Map()
    copy.position.copy(origin)
    copy.quaternion.copy(orientation)
    copy.traverse(o=>{
      if(!o.isBone)return
      nodes.set(o.name,o)
      const b=at(o)
      o.position.copy(b.position)
      o.quaternion.copy(b.local)
      const closed=grips.get(o.name)
      if(closed)o.quaternion.slerp(closed,.73)
    })
    joints=nodes
    actor=copy
  }
  return seat=>{
    if(!actor)prepare()
    const root=new Group()
    const hips=at(targets.legs[0][0]).p.clone().lerp(at(targets.legs[1][0]).p,.5)
    const scale=seat.height/(at(targets.head).p.y-hips.y+.162)
    root.scale.setScalar(scale)
    root.rotation.x=-.14
    const upright=root.quaternion.clone().invert()
    root.position.copy(seat.hip).addScaledVector(hips.clone().applyQuaternion(root.quaternion),-scale)
    const local=p=>p.sub(root.position).applyQuaternion(upright).divideScalar(scale)
    // Apply absolute deltas in bind space. Cancel the ancestor's delta
    // before applying a child's, including for rigs with twist helpers.
    function joint(o){
      const b=at(o),bone=joints.get(o.name),inverse=new Q()
      return (delta,ancestor)=>{
        bone.quaternion.copy(b.parent)
        if(ancestor)bone.quaternion.multiply(inverse.copy(ancestor).invert())
        bone.quaternion.multiply(delta).multiply(b.q).normalize()
      }
    }
    function limb([a,b,c],pole){
      const start=at(a).p,mid=at(b).p,end=at(c).p
      const upper=mid.clone().sub(start),lower=end.clone().sub(mid)
      const l=upper.length(),r=lower.length()
      upper.normalize();lower.normalize()
      const first=joint(a),second=joint(b),tip=joint(c)
      const line=new V(),bend=new V(),direction=new V(),rest=new V(),qa=new Q(),qb=new Q()
      return (goal,rotation)=>{
        line.subVectors(goal,start)
        const span=MathUtils.clamp(line.length(),Math.abs(l-r)+.001,l+r-.001)
        line.normalize()
        const along=(l*l-r*r+span*span)/(2*span)
        bend.copy(pole).projectOnPlane(line).normalize()
          .multiplyScalar(Math.sqrt(Math.max(0,l*l-along*along))).addScaledVector(line,along)
        direction.copy(line).multiplyScalar(span).sub(bend)
        qa.setFromUnitVectors(upper,bend.normalize())
        qb.setFromUnitVectors(rest.copy(lower).applyQuaternion(qa),direction.normalize()).multiply(qa)
        first(qa);second(qb,qa);tip(rotation,qb)
      }
    }
    const turn=joint(targets.head),look=new Q(),angles=new Euler(0,0,0,'YXZ')
    const hands=targets.arms.map((arm,i)=>{
      const side=i?-1:1,reach=limb(arm,new V(side*.48,-1,-.14))
      const foot=limb(targets.legs[i],new V(side*.18,1,.32))
      const pedal=seat.pedal.clone()
      pedal.x*=side
      const boot=new Q(),ankle=local(pedal),axis=new V(1,0,0)
      let pressed
      const palm=at(targets.knuckles[i]).p.clone().sub(at(arm[2]).p)
      const length=palm.length()
      palm.normalize()
      const grip=new V(),toward=new V(),wrist=new Q()
      return braking=>{
        const brake=i===1&&braking
        if(pressed!==brake){
          pressed=brake
          foot(ankle,boot.setFromAxisAngle(axis,brake?-.23:-.43).premultiply(upright))
        }
        local(seat.grip(side,grip))
        toward.subVectors(grip,at(arm[0]).p).normalize()
        wrist.setFromUnitVectors(palm,toward)
        reach(grip.addScaledVector(toward,-length*.85),wrist)
      }
    })
    function update(steer,bank,dive,braking){
      angles.set(-dive*.68+(braking?.058:0),-steer*.76,bank*.92)
      turn(look.setFromEuler(angles).premultiply(upright))
      for(const grip of hands)grip(braking)
    }
    update(0,0,0,false)
    root.add(actor)
    return {root,update}
  }
}
