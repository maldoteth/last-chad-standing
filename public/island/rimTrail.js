import * as T from 'three'
import {ridgeX,ridgeZ} from './scale.js'

const {sin,cos,hypot}=Math
const {smoothstep,lerp,clamp}=T.MathUtils
const start=.19,span=2.65
const radius=t=>79-41*t
export function ridgePoint(t,offset=0){
  const a=start+span*t,r=radius(t)+offset
  return [ridgeX-r*sin(a),ridgeZ+r*cos(a)]
}
export function gradeRim(u,v,h){
  if(u>0)return h
  const t=(Math.atan2(-u,v)-start)/span
  const r=hypot(u,v)
  const dx=r-radius(clamp(t,0,1))
  const d=hypot(dx,(t-clamp(t,0,1))*span*r)
  const landing=smoothstep(t,.883,.987)
  const blend=1-smoothstep(d,3.95+landing,8.96+landing)
  if(!blend)return h
  // Equal angles cover less ground towards the top. Taper the rise
  // with the circumference, levelling out at the lookout.
  const progress=clamp(t,0,1)
  const ascent=(79*progress-20.5*progress*progress)/58.5
  const shelf=lerp(3.1+62.9*ascent,66,landing)
  return lerp(h,shelf+.048*sin(u)*cos(v),blend)
}
export function followRim(p,direction){
  const u=p.x-ridgeX,v=p.z-ridgeZ
  const t=(Math.atan2(-u,v)-start)/span
  if(t<-.004||t>1.025||Math.abs(hypot(u,v)-radius(t))>3.2)return
  const [x,z]=ridgePoint(t+direction*3/(radius(t)*span))
  return Math.atan2(direction*(x-p.x),direction*(p.z-z))
}
export function waystones(scene,blocks,earth){
  const stones=new T.InstancedMesh(new T.CylinderGeometry(.097,.156,1.33,6),new T.MeshStandardMaterial({color:0x423334}),46)
  const reflectors=new T.InstancedMesh(new T.CylinderGeometry(.13,.137,.172,6),new T.MeshBasicMaterial(),46)
  const dummy=new T.Object3D()
  let i=0
  for(let k=0;k<=22;k++)for(const s of [-1,1]){
    const [x,z]=ridgePoint(k/22,2.86*s)
    const y=earth(x,z)
    dummy.position.set(x,y+.38,z);dummy.updateMatrix()
    stones.setMatrixAt(i,dummy.matrix)
    dummy.position.y+=.51;dummy.updateMatrix()
    reflectors.setMatrixAt(i,dummy.matrix)
    reflectors.setColorAt(i,new T.Color(s<0?0xffb135:0x8fe1e1))
    blocks.push({x,z,w:.13,d:.13,metric:true})
    i++
  }
  stones.castShadow=true;stones.receiveShadow=true
  scene.add(stones,reflectors)

  // Guard the inside of the final turn and close the end of the path.
  // The rail and its collision samples share the same surveyed points.
  const bars=[],struts=[],gravel=[]
  function bar(p,q,w,list){
    const dir=q.clone().sub(p)
    dummy.position.lerpVectors(p,q,.5)
    dummy.scale.set(w,dir.length(),w)
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
    dummy.updateMatrix()
    list.push(dummy.matrix.clone())
  }
  const fixings=[]
  for(let j=0;j<6;j++)fixings.push(ridgePoint(.91+j*.02,-2.86))
  for(let j=1;j<=4;j++)fixings.push(ridgePoint(1.01,-2.86+1.43*j))
  for(let j=1;j<=5;j++)fixings.push(ridgePoint(1.01-j*.02,2.86))
  let last
  for(const [x,z] of fixings){
    const y=earth(x,z),foot=new T.Vector3(x,y-.22,z),top=new T.Vector3(x,y+1.03,z)
    bar(foot,top,.087,struts)
    if(last){
      for(const dy of [0,-.49]){
        const v=new T.Vector3(0,dy,0)
        bar(last.clone().add(v),top.clone().add(v),.049,bars)
      }
      const n=Math.ceil(last.distanceTo(top)/.28)
      for(let i=0;i<=n;i++){
        const p=last.clone().lerp(top,i/n)
        blocks.push({x:p.x,z:p.z,w:.094,d:.094,metric:true,rail:true})
      }
    }
    last=top
  }
  // Broken clinker and wind-scoured shelves below the waystones.
  for(let i=0;i<510;i++){
    const s=i%2?1:-1,t=.017+.88*((i*.618034)%1)
    const [x,z]=ridgePoint(t,s*(2.16+1.63*sin(i*78)**2))
    const w=.055+.36*cos(i*4.51)**6
    dummy.position.set(x,earth(x,z)-w*.23,z)
    dummy.rotation.set(.31*sin(i),i,.36*cos(i))
    dummy.scale.set(w*1.42,w*.71,w)
    dummy.updateMatrix()
    gravel.push(dummy.matrix.clone())
  }
  for(const [list,geo,color] of [
    [struts,new T.CylinderGeometry(1,1.2,1,8),0x513725],
    [bars,new T.CylinderGeometry(1,1,1,8),0xc88638],
    [gravel,new T.IcosahedronGeometry(1,0),0x493a33]
  ]){
    const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color,roughness:.86}),list.length)
    list.forEach((matrix,index)=>{
      mesh.setMatrixAt(index,matrix)
      mesh.setColorAt(index,new T.Color(0xffffff).multiplyScalar(.67+.5*sin(index*8.36)**2))
    })
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh)
  }
}
