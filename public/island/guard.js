import {Vector3,Line3,MathUtils} from 'three'

// Sample incoming round kicks before either skeleton moves. A guard may
// face several attackers, but only one can drive the defender's pose.
export function prepareRibCover(fighters){
  for(const f of fighters)f.ribCover=0
  for(const attacker of fighters){
    const kick=attacker.attack
    if(!kick?.rib||attacker.down!=null)continue
    const f=kick.target
    if(f.attack||f.heldBy||f.down!=null||f.fall||f.evade>0||f.hp<=0)continue
    if(!kick.guarded&&(kick.landed||!f.block||f.en<=7))continue
    const u=kick.age/kick.duration
    const tuck=MathUtils.smoothstep(u,.155,.399)*(1-MathUtils.smoothstep(u,.588,.854))
    if(!tuck)continue
    const facing=-Math.cos(f.root.rotation.y-attacker.root.rotation.y)
    const reach=kick.guarded?1:1-MathUtils.smoothstep(f.p.distanceTo(attacker.p),kick.reach,kick.reach+.16)
    f.ribCover=Math.max(f.ribCover,tuck*reach*MathUtils.smoothstep(facing,.52,.92))
  }
}

// Work in world space after both fighters have sampled their poses.
// A high cover presents the glove, a tucked elbow shields the ribs.
export function guardSurface(arms,point,padding=0){
  const segment=new Line3(),near=new Vector3()
  let best=null
  for(let i=0;i<arms.length;i++){
    const [,elbow,wrist]=arms[i]
    elbow.getWorldPosition(segment.start)
    wrist.getWorldPosition(segment.end)
    const along=segment.closestPointToPointParameter(point,true)
    segment.at(along,near)
    const radius=.173+.072*MathUtils.smoothstep(along,.68,1)+padding
    const gap=near.distanceTo(point)-radius
    if(!best||best.gap>gap)best={arm:i,along,gap,point:near.clone(),radius}
  }
  return best
}

// The ankle can be well behind the glove at contact. Sample the boot
// along its animated axis, tapering from the cuff toward the toe box.
export function bootGuard(arms,boot,ankle){
  const toe=boot.children.find(b=>b.isBone)
  let best=guardSurface(arms,ankle)
  best.pad=ankle.clone()
  if(!toe)return best
  const axis=toe.getWorldPosition(new Vector3()).sub(ankle)
  const length=axis.length()
  if(length<.044||length>.32)return best
  const sample=new Vector3()
  for(const u of [.38,.76,1.12]){
    sample.copy(ankle).addScaledVector(axis,u)
    const hit=guardSurface(arms,sample,-.031*u)
    if(hit.gap<best.gap){
      best=hit
      best.pad=sample.clone()
    }
  }
  return best
}

export function intercept(arms,goal,forward){
  // Sample the incoming path, not the far side of the body. Only
  // shorten extension when the line of the blow crosses the guard.
  const sample=goal.clone()
  let stop=0
  for(const retreat of [0,.105,.21]){
    sample.copy(goal).addScaledVector(forward,-retreat)
    const guard=guardSurface(arms,sample)
    if(guard.gap>=0)continue
    const offset=goal.clone().sub(guard.point)
    const depth=offset.dot(forward)
    const side=offset.addScaledVector(forward,-depth).lengthSq()
    const entry=depth+Math.sqrt(Math.max(0,guard.radius**2-side))
    stop=Math.max(stop,entry-.018)
  }
  return goal.addScaledVector(forward,-Math.min(.234,stop))
}
