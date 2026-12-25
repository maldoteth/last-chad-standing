import * as T from 'three'

// Flatten the ferns, tall grass and loose stones where a bout is held, so
// nothing stands between the camera and the fighters. They spring back afterwards.
export function clearing(scene){
  const folded=[],matrix=new T.Matrix4(),none=new T.Matrix4().makeScale(0,0,0)
  function close(){
    for(const [mesh,i,was] of folded){
      mesh.setMatrixAt(i,was)
      mesh.instanceMatrix.needsUpdate=true
    }
    folded.length=0
  }
  return {
    close,
    open(x,z,radius){
      close()
      for(const mesh of scene.children){
        if(!mesh.userData.undergrowth)continue
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix)
          const e=matrix.elements
          if(Math.hypot(e[12]-x,e[14]-z)>radius)continue
          folded.push([mesh,i,matrix.clone()])
          mesh.setMatrixAt(i,none)
          mesh.instanceMatrix.needsUpdate=true
        }
      }
    }
  }
}
