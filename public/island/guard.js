import {Vector3,Line3,MathUtils} from 'three'

// Work in world space after both fighters have sampled their poses.
// A high cover presents the glove, a tucked elbow shields the ribs.
export function guardSurface(arms,point){
  const segment=new Line3(),near=new Vector3()
  let best=null
  for(let i=0;i<arms.length;i++){
    const [,elbow,wrist]=arms[i]
    elbow.getWorldPosition(segment.start)
    wrist.getWorldPosition(segment.end)
    const along=segment.closestPointToPointParameter(point,true)
    segment.at(along,near)
    const radius=.173+.072*MathUtils.smoothstep(along,.68,1)
    const gap=near.distanceTo(point)-radius
    if(!best||best.gap>gap)best={arm:i,gap,point:near.clone(),radius}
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
