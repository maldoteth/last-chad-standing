import {Vector3,Line3,MathUtils} from 'three'
import {highBlock} from './blockSources.js'

// Sample incoming strikes before posing either skeleton. Take the
// strongest request per direction so a crowd cannot amplify the tuck.
export function prepareBodyCover(fighters){
  for(const f of fighters){
    f.ribCover=f.frontCover=f.hookCover=0
    f.jabCover=f.crossCover=f.templeCover=0
    f.jabElbow=f.crossElbow=f.jabShoulder=f.crossShoulder=0
  }
  for(const attacker of fighters){
    const strike=attacker.attack
    if(!strike||attacker.down!=null)continue
    if(strike.kind!=='j'&&strike.kind!=='k')continue
    const f=strike.target
    if(f.attack||f.heldBy||f.down!=null||f.fall||f.evade>0||f.hp<=0)continue
    if(!strike.guarded&&(strike.landed||!f.block||f.en<=7))continue
    const u=strike.age/strike.duration
    const straight=strike.kind==='j'&&!strike.hook
    const temple=strike.kind==='k'&&strike.round&&!strike.rib
    const tuck=straight?MathUtils.smoothstep(u,.135,.409)*(1-MathUtils.smoothstep(u,.545,.913)):
      temple?MathUtils.smoothstep(u,.19,.405)*(1-MathUtils.smoothstep(u,.55,.802)):
      strike.hook?MathUtils.smoothstep(u,.21,.425)*(1-MathUtils.smoothstep(u,.54,.784)):
      strike.rib?MathUtils.smoothstep(u,.219,.432)*(1-MathUtils.smoothstep(u,.566,.827)):
      MathUtils.smoothstep(u,.188,.414)*(1-MathUtils.smoothstep(u,.565,.796))
    if(!tuck)continue
    const facing=-Math.cos(f.root.rotation.y-attacker.root.rotation.y)
    const reach=strike.guarded?1:1-MathUtils.smoothstep(f.p.distanceTo(attacker.p),strike.reach,strike.reach+.16)
    const scale=reach*MathUtils.smoothstep(facing,.52,.92)
    const amount=tuck*scale
    if(straight){
      const [hand,elbow,shoulder]=highBlock(strike,u,tuck)
      const key=strike.cross?'cross':'jab'
      f[key+'Cover']=Math.max(f[key+'Cover'],hand*scale)
      f[key+'Elbow']=Math.max(f[key+'Elbow'],elbow*scale)
      f[key+'Shoulder']=Math.max(f[key+'Shoulder'],shoulder*scale)
    }else if(temple)f.templeCover=Math.max(f.templeCover,amount)
    else if(strike.hook)f.hookCover=Math.max(f.hookCover,amount)
    else if(strike.rib)f.ribCover=Math.max(f.ribCover,amount)
    else f.frontCover=Math.max(f.frontCover,amount)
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

// The wrist is a useful estimate during entry. Once both poses are
// resolved, measure the striking knuckles against the defender's
// forearm and glove separately so a bent wrist cannot extend the pad.
export function gloveSurface(body,knuckle){
  const pad=knuckle.getWorldPosition(new Vector3())
  const line=new Line3(),near=new Vector3()
  let best=null
  for(let i=0;i<body.arms.length;i++){
    const [,elbow,wrist]=body.arms[i]
    elbow.getWorldPosition(line.start)
    wrist.getWorldPosition(line.end)
    for(let section=0;section<2;section++){
      if(section){
        line.start.copy(line.end)
        body.knuckles[i].getWorldPosition(line.end)
      }
      if(line.start.distanceToSquared(line.end)<.00001)continue
      const along=line.closestPointToPointParameter(pad,true)
      line.at(along,near)
      const radius=section?.151+.015*along:.155-.004*along
      const gap=near.distanceTo(pad)-radius
      if(!best||gap<best.gap)best={arm:i,glove:!!section,along,gap,point:near.clone(),pad,radius}
    }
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
