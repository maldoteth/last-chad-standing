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
    return ()=>{
      foot.updateWorldMatrix(true,true)
      let y=Infinity
      for(const [mesh,i] of rim){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld)
        y=Math.min(y,point.y)
      }
      return y
    }
  })
}
