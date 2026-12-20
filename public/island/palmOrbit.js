import {MathUtils,Vector3} from 'three'

const profiles=new WeakMap()

// Sweep a vertical body against the same tapered sections seen by
// the camera. The widest part of the buried flare stays underground.
export function palmContact(tree,p,pad,out){
  const profile=profiles.get(tree)
  if(!profile)return false
  const reach=profile.trunkReach+pad
  if(Math.abs(p.x-tree.x)>reach||Math.abs(p.z-tree.z)>reach)return false
  // Spawn searches use zero until the location has been accepted.
  const floor=p.y||tree.stem.base
  const top=floor+1.82
  let deepest=0
  for(const {a,b,dx,dz,r,dr} of profile.sections){
    if(a.y>=top)break
    if(b.y<=floor)continue
    const lo=Math.max(floor-a.y,0),hi=Math.min(top,b.y)-a.y
    const x=p.x-a.x,z=p.z-a.z
    const speed2=dx*dx+dz*dz
    // Minimise distance to the bark. A widening section can touch
    // above the closest point on its centreline, a taper below it.
    let t=dr>0?hi:lo
    if(speed2>dr*dr+1e-10){
      const shift=dr*Math.abs(x*dz-z*dx)/Math.sqrt(speed2-dr*dr)
      t=MathUtils.clamp((x*dx+z*dz+shift)/speed2,lo,hi)
    }
    const u=x-dx*t,v=z-dz*t,d=Math.hypot(u,v)
    const depth=pad+r+dr*t-d
    if(depth<=deepest)continue
    if(!out)return true
    deepest=depth
    out.x=d>1e-6?u/d:1
    out.z=d>1e-6?v/d:0
    out.depth=depth
  }
  return deepest>0
}

// Prefer an unobstructed two-shot over cutting a hole in a trunk.
// Evaluate short arcs on the current side of the exchange. Retain the
// last choice until a different angle has a clear advantage.
export function palmOrbit(blocks){
  const palms=blocks.filter(b=>b.palm&&b.stem).map(tree=>{
    const {dx,dz,base,height,radius,rings}=tree.stem
    const path=rings??[
      {point:new Vector3(tree.x,base,tree.z),radius},
      {point:new Vector3(tree.x+dx*height,base+height,tree.z+dz*height),radius}
    ]
    const sections=[]
    let trunkReach=0
    for(const ring of path){
      trunkReach=Math.max(trunkReach,Math.hypot(ring.point.x-tree.x,ring.point.z-tree.z)+ring.radius)
    }
    for(let i=1;i<path.length;i++){
      const {point:a,radius:r}=path[i-1],{point:b,radius:s}=path[i]
      const dy=b.y-a.y
      sections.push({a,b,dx:(b.x-a.x)/dy,dz:(b.z-a.z)/dy,r,dr:(s-r)/dy})
    }
    const fans=tree.stem.fans??[]
    let spread=0,lowest=Infinity
    for(const {point,radius} of fans){
      spread=Math.max(spread,Math.hypot(point.x-tree.x,point.z-tree.z)+radius)
      lowest=Math.min(lowest,point.y-radius)
    }
    const profile={x:tree.x,z:tree.z,sections,fans,spread,lowest,trunkReach}
    profiles.set(tree,profile)
    return profile
  })
  const up=new Vector3(0,1,0),eye=new Vector3(),ray=new Vector3()
  const nearby=[],previous=new Vector3(),travel=new Vector3(),ahead=new Vector3()
  const lastRival=new Vector3(),rivalTravel=new Vector3(),rivalAhead=new Vector3()
  const eyeTravel=new Vector3()
  const exchange=[new Vector3(),new Vector3(),new Vector3()]
  let trackedPlayer=null,trackedRival=null
  let angle=0
  function predict(point,last,delta,same,dt){
    delta.subVectors(point,last)
    last.copy(point)
    if(!same||dt<=0||dt>.16||delta.lengthSq()>(8*dt)**2)delta.setScalar(0)
    else delta.multiplyScalar(.115/dt).clampLength(0,.54)
  }
  function cover(actor,tree,lift,width){
    // Reject rays outside the full bent stem before walking its rings.
    const ax=actor.x-tree.x,az=actor.z-tree.z
    const rx=eye.x-actor.x,rz=eye.z-actor.z
    const u=MathUtils.clamp(-(ax*rx+az*rz)/Math.max(.000001,rx*rx+rz*rz),0,1)
    if((ax+rx*u)**2+(az+rz*u)**2>(tree.trunkReach+width+.19)**2)return 0
    const y=actor.y+lift,vy=eye.y-y
    const floor=Math.min(y,eye.y),top=Math.max(y,eye.y)
    let worst=0
    for(const {a,b,dx,dz,r,dr} of tree.sections){
      if(a.y>top)break
      if(b.y<floor)continue
      // Only minimise the gap over the part of the ray inside this
      // ring interval. A steep view can cross several different bends.
      let lo=0,hi=1
      if(Math.abs(vy)>.00001){
        lo=Math.max(0,((vy>0?a.y:b.y)-y)/vy)
        hi=Math.min(1,((vy>0?b.y:a.y)-y)/vy)
      }
      const x=actor.x-a.x-dx*(y-a.y),z=actor.z-a.z-dz*(y-a.y)
      const vx=eye.x-actor.x-dx*vy,vz=eye.z-actor.z-dz*vy
      const t=MathUtils.clamp(-(x*vx+z*vz)/Math.max(.000001,vx*vx+vz*vz),lo,hi)
      const gap=Math.hypot(x+t*vx,z+t*vz)-r-dr*(y+t*vy-a.y)
      worst=Math.max(worst,1-MathUtils.smoothstep(gap,.015,width+.19*t))
      if(worst===1)break
    }
    return worst
  }
  function obstruction(actor,tree){
    const trunk=.44*cover(actor,tree,1.23,.33)+.38*cover(actor,tree,1.62,.26)+
      .18*cover(actor,tree,.39,.39)
    return trunk>=.72?trunk:Math.max(trunk,frondCover(actor,tree))
  }
  function frondCover(actor,tree){
    if(tree.lowest>Math.max(eye.y,actor.y+1.48)+.48)return 0
    // Test the segment from the upper guard to the camera. A frond
    // behind the fighter or above the lens should not turn the view.
    const x=eye.x-actor.x,y=eye.y-actor.y-1.48,z=eye.z-actor.z
    const lengthSq=Math.max(.001,x*x+y*y+z*z)
    let foliage=0
    for(const {point,radius} of tree.fans){
      const dx=point.x-actor.x,dy=point.y-actor.y-1.48,dz=point.z-actor.z
      const t=MathUtils.clamp((dx*x+dy*y+dz*z)/lengthSq,0,1)
      const distanceSq=(dx-x*t)**2+(dy-y*t)**2+(dz-z*t)**2
      if(distanceSq>=(radius+.48-.12*t)**2)continue
      const gap=Math.sqrt(distanceSq)-radius
      foliage=Math.max(foliage,1-MathUtils.smoothstep(gap,-.1,.48-.12*t))
      if(foliage===1)break
    }
    return .72*foliage
  }
  return (head,back,distance,player,rival,weight,dt,clear,pair=1)=>{
    if(weight<=0){angle=0;trackedPlayer=trackedRival=null;return}
    // The boom follows the midpoint in a duel. When one fighter
    // sidesteps, their two sightlines can move in opposite directions
    // even while the centre of the shot barely moves.
    predict(player,previous,travel,player===trackedPlayer,dt)
    if(rival&&pair>0){
      predict(rival,lastRival,rivalTravel,player===trackedPlayer&&rival===trackedRival,dt)
      rivalAhead.copy(rival).add(rivalTravel)
    }else rivalTravel.setScalar(0)
    trackedPlayer=player
    trackedRival=pair>0?rival:null
    eyeTravel.copy(travel).lerp(rivalTravel,rival?pair*.5:0)
    ahead.copy(player).add(travel)
    const lead=.72*MathUtils.smoothstep(Math.max(travel.lengthSq(),eyeTravel.lengthSq()),.001,.036)
    const otherLead=rival&&pair>0?
      .72*pair*MathUtils.smoothstep(Math.max(rivalTravel.lengthSq(),eyeTravel.lengthSq()),.001,.036):0
    // At profile a trunk can sit entirely between two clear silhouettes
    // and hide the instant a glove or instep crosses the guard. Reserve
    // the space between them before the strike starts, even at rest.
    const crossing=rival?pair*(1-MathUtils.smoothstep(player.distanceToSquared(rival),2.6**2,3.8**2)):0
    if(crossing>0)for(let i=0;i<exchange.length;i++)
      exchange[i].lerpVectors(player,rival,(i+1)*.25)
    nearby.length=0
    for(const tree of palms){
      const reach=distance+Math.max(2.6,tree.spread+1.1,tree.trunkReach+1.13)
      if((tree.x-head.x)**2+(tree.z-head.z)**2<reach*reach)nearby.push(tree)
    }
    function obstructionAt(turn){
      ray.copy(back).applyAxisAngle(up,turn)
      eye.copy(head).addScaledVector(ray,distance)
      let cost=0
      for(const tree of nearby){
        let first=obstruction(player,tree)
        let second=rival&&pair>0?pair*obstruction(rival,tree):0
        if(first<lead||second<otherLead){
          eye.add(eyeTravel)
          if(first<lead)first=Math.max(first,lead*obstruction(ahead,tree))
          if(second<otherLead)second=Math.max(second,otherLead*obstruction(rivalAhead,tree))
          eye.sub(eyeTravel)
        }
        let middle=0
        if(crossing>0&&Math.max(first,second)<.8){
          for(const spot of exchange){
            const guard=cover(spot,tree,1.52,.27)
            const ribs=cover(spot,tree,1.07,.28)
            middle=Math.max(middle,guard,ribs,frondCover(spot,tree))
            if(middle===1)break
          }
        }
        // Count a palm covering a fighter and the strike only once.
        cost+=Math.max(first+second,.8*crossing*middle)
      }
      return cost
    }
    let next=0
    if(nearby.length){
      // The eased camera travels along an arc. Two clear endpoints can
      // sit on opposite sides of a stem, especially on the way back
      // to profile. Charge only for new cover along the arc so a lens
      // already behind a trunk can still escape in either direction.
      const current=obstructionAt(angle)
      const radius=distance*Math.hypot(back.x,back.z)
      function score(turn,limit){
        const sweep=turn-angle
        const end=sweep===0?current:obstructionAt(turn)
        const cost=end+.92*Math.abs(turn)+.74*Math.abs(sweep)
        if(cost>=limit)return cost
        if(turn!==0&&!clear(ray,distance))return Infinity
        const steps=Math.min(9,Math.ceil(radius*Math.abs(sweep)/.19))
        const baseline=Math.max(current,end)
        let peak=baseline
        for(let i=1;i<steps;i++){
          peak=Math.max(peak,obstructionAt(angle+sweep*i/steps))
          if(cost+peak-baseline>=limit)return Infinity
        }
        return cost+peak-baseline
      }
      let best=score(0,Infinity)
      if(best>.035){
        if(angle!==0&&Math.abs(angle)<=.32*weight){
          const hold=current+.92*Math.abs(angle)
          if(hold<best&&clear(ray.copy(back).applyAxisAngle(up,angle),distance)){
            best=hold;next=angle
          }
        }
        for(const offset of [.105,-.105,.21,-.21,.32,-.32]){
          const turn=offset*weight
          if(turn===angle)continue
          const cost=score(turn,best)
          if(cost>=best)continue
          best=cost;next=turn
        }
      }
    }
    const step=MathUtils.lerp(angle,next,1-Math.exp(-dt*(next?8:5)))
    // A clear destination may be across a post from the lens. Avoid
    // starting a detour that immediately retracts the camera boom.
    if(next&&Math.abs(step-angle)>.001&&!clear(ray.copy(back).applyAxisAngle(up,step),distance)){
      angle=MathUtils.lerp(angle,0,1-Math.exp(-dt*5))
    }else angle=step
    if(Math.abs(angle)<.001){angle=0;return}
    back.applyAxisAngle(up,angle)
  }
}
