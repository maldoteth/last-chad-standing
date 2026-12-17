import * as T from 'three'

// Find the skin vertices that form the outside of each boot at bind time.
// The heel, instep and toe do not share a single rigid transform. Sample
// only the hull witnesses again when the leg rolls or bends.
export function footprints(model,legs){
  const directions=[]
  for(let i=0;i<48;i++){
    const y=1-2*i/48,r=Math.sqrt(1-y*y)
    directions.push(new T.Vector3(r*Math.sin(i*2.4),y,r*Math.cos(i*2.4)))
  }
  const point=new T.Vector3()
  return legs.map(([, ,foot])=>{
    // Find the underside of the heel and forefoot in bind space.
    // The toe bone supplies the forward axis even on turned-out feet.
    const ankle=foot.getWorldPosition(new T.Vector3())
    const toe=foot.children.find(o=>o.isBone)
    const forward=toe?toe.getWorldPosition(new T.Vector3()).sub(ankle):new T.Vector3(0,0,1)
    forward.y=0
    if(forward.lengthSq()<.0001)forward.set(0,0,1)
    forward.normalize()
    const across=new T.Vector3(forward.z,0,-forward.x)
    const pads=[null,null],scores=[Infinity,Infinity],delta=new T.Vector3()
    const nodes=new Set()
    foot.traverse(o=>{if(o.isBone)nodes.add(o)})
    const values=directions.map(()=>Infinity),points=[]
    model.traverse(mesh=>{
      if(!mesh.isSkinnedMesh)return
      const ids=mesh.skeleton.bones.map(b=>nodes.has(b))
      const index=mesh.geometry.attributes.skinIndex
      for(let i=0;i<index.count;i++){
        if(!ids[index.getX(i)])continue
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld)
        delta.subVectors(point,ankle)
        const z=delta.dot(forward),x=delta.dot(across)
        const pad=z>.063?1:0
        const score=point.y+3.6*(x*x+(z-(pad?.155:-.012))**2)
        if(score<scores[pad]){
          scores[pad]=score
          pads[pad]=[mesh,i]
        }
        let vertex
        for(let j=0;j<directions.length;j++){
          const dot=point.dot(directions[j])
          if(dot>=values[j])continue
          values[j]=dot
          points[j]=vertex??=[mesh,i]
        }
      }
    })
    const rim=[...new Set(points)]
    function floor(){
      foot.updateWorldMatrix(true,true)
      let y=Infinity
      for(const [mesh,i] of rim){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld)
        y=Math.min(y,point.y)
      }
      return y
    }
    floor.sample=(heel,ball)=>{
      if(!pads[0]||!pads[1])return false
      foot.updateWorldMatrix(true,true)
      for(let j=0;j<2;j++){
        const [mesh,i]=pads[j]
        mesh.getVertexPosition(i,j?ball:heel).applyMatrix4(mesh.matrixWorld)
      }
      return true
    }
    return floor
  })
}
