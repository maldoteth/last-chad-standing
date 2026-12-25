import * as T from 'three'

// Cut away whatever stands between the lens and the fighters: a ring post,
// a punching bag, someone in the crowd. The near plane moves up to just
// short of the closest glove, and never into the ground.
const {clamp,lerp}=T.MathUtils
const rest=.06

export function cutaway({height}){
  const p=new T.Vector3(),ray=new T.Vector3()
  let near=rest
  const apply=cam=>{cam.near=near;cam.updateProjectionMatrix()}
  // How far the bottom of the picture reaches before it meets the ground.
  function footing(cam,most){
    const y=Math.tan(cam.fov*Math.PI/360)/cam.zoom,x=y*cam.aspect
    let depth=most
    for(const side of [-1,0,1]){
      ray.set(side*x,-y,-1).applyQuaternion(cam.quaternion)
      for(let s=.3;s<depth+.2;s+=.15){
        p.copy(cam.position).addScaledVector(ray,s)
        if(p.y<height(p.x,p.z)+.03){depth=Math.min(depth,s-.2);break}
      }
    }
    return depth
  }
  return {
    update(cam,pair,dt){
      cam.updateMatrixWorld()
      let depth=6.5
      for(const f of pair){
        const {head,chest,arms,legs}=f.targets
        for(const bone of [head,chest,...arms.flatMap(a=>a.slice(1)),...legs.flatMap(l=>l.slice(1,3))])
          depth=Math.min(depth,-bone.getWorldPosition(p).applyMatrix4(cam.matrixWorldInverse).z)
      }
      const goal=clamp(footing(cam,depth-.5),rest,6)
      near=goal<near?goal:lerp(near,goal,1-Math.exp(-dt*14))
      apply(cam)
    },
    clear(cam){
      if(near===rest)return
      near=rest
      apply(cam)
    }
  }
}
