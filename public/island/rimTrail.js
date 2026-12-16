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
  if(t<-.004||t>1.006||Math.abs(hypot(u,v)-radius(t))>3.2)return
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
}
