import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mountainAir,outerHeight} from './highlands.js'
import {onRoad} from './roads.js'

const {sin,cos,PI}=Math

// Follow the high ground on either side of the western switchback.
// Sample the graded mesh so the footing meets the same ground as boots.
function bench(cx,cz){
  let best=null,score=-Infinity
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
    const x=cx+i*13,z=cz+j*13
    let top=outerHeight(x,z),bottom=top,clear=true
    for(let k=0;k<8;k++){
      const a=k*PI/4,u=x+4*cos(a),v=z+4*sin(a)
      const h=outerHeight(u,v)
      top=Math.max(top,h)
      bottom=Math.min(bottom,h)
      if(onRoad(u,v))clear=false
    }
    const rank=top-13*(top-bottom)-.61*(i*i+j*j)
    if(clear&&bottom>1&&rank>score){
      best={x,z,y:top+.16,depth:top-bottom+.85}
      score=rank
    }
  }
  return best
}

export function bluffWind(scene,blocks,low){
  const enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.57,fog:false})
  enamel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      {
        vec3 hillside=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
        float airLift=0.;
        ${mountainAir}
      }
    `)
  }
  const ivory=0xd9d8c9,red=0xb43e26,slate=0x343e43,steel=0x748082
  const pieces=[]
  function part(geo,tint,x=0,y=0,z=0){
    const c=new T.Color(tint)
    const rgb=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,3*i)
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    pieces.push(geo.translate(x,y,z))
  }
  function finish(){
    const geo=mergeGeometries(pieces)
    pieces.length=0
    return geo
  }
  const sides=low?12:24
  part(new T.CylinderGeometry(1.54,2.77,83,sides),ivory,0,41.5)
  for(const y of [1,19,41,62,81]){
    const radius=2.84-1.23*y/83
    part(new T.CylinderGeometry(radius,radius,y===1?1.95:.18,sides),y===1?steel:slate,0,y)
  }
  part(new T.BoxGeometry(4.4,4.2,10.8),ivory,0,84,-1.7)
  part(new T.BoxGeometry(4.5,1.02,2.6),red,0,84,-5.84)
  part(new T.CylinderGeometry(1.3,1.3,3,16).rotateX(PI/2),slate,0,84,4.65)
  const tower=finish()
  // The door, hinges, threshold and base bolts give the mast a
  // human scale at the entrance. Cull these close details together.
  part(new T.BoxGeometry(1.56,2.68,.22),slate,0,1.36,2.74)
  part(new T.BoxGeometry(1.32,2.47,.12),0x6a9496,0,1.35,2.85)
  part(new T.BoxGeometry(.4,.084,.13),ivory,.39,1.18,2.95)
  part(new T.BoxGeometry(1.89,.12,.76),steel,0,.06,3.04)
  for(const y of [.42,1.38,2.32])part(new T.BoxGeometry(.21,.17,.12),steel,-.64,y,2.93)
  for(let i=0;i<24;i++){
    const a=PI*i/12
    if(cos(a)>.94)continue
    part(new T.CylinderGeometry(.095,.095,.15,6),slate,3.07*sin(a),.073,3.07*cos(a))
  }
  for(const side of [-1,1])for(let i=0;i<6;i++)
    part(new T.BoxGeometry(.14,.12,3.1),slate,side*2.2,83.5+i*.32,-2.14)
  const fittings=finish()
  // Loft the blade through twisted elliptical sections. The thick
  // circular root transitions to a swept tip with a painted end.
  const tip=new T.Color(red),base=new T.Color(ivory)
  const rows=low?18:32,rings=low?6:10
  const profile=new T.CylinderGeometry(1,1,1,rings,rows)
  const p=profile.attributes.position
  const colors=[]
  for(let i=0;i<p.count;i++){
    const u=p.getY(i)+.5
    const root=T.MathUtils.smoothstep(u,0,.19)
    const chord=T.MathUtils.lerp(.76,2.08-1.94*u,root)
    const thick=T.MathUtils.lerp(.76,.38-.32*u,root)
    const a=.63*(1-u)**3+.08
    const x=p.getX(i)*chord,z=p.getZ(i)*thick
    p.setXYZ(i,x*cos(a)-z*sin(a)+1.85*u**3,1.36+40*u,x*sin(a)+z*cos(a)+1.24*u*u)
    const c=u>.913||u>.742&&u<.817?tip:base
    colors.push(c.r,c.g,c.b)
  }
  profile.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  profile.computeVertexNormals()
  for(let i=0;i<3;i++)pieces.push(profile.clone().rotateZ(i*2*PI/3))
  part(new T.SphereGeometry(2.16,16,10).scale(1,1,1.42),ivory)
  const wheel=finish()
  const footing=new T.CylinderGeometry(3.54,3.65,1,sides)
  const concrete=new T.MeshStandardMaterial({color:0x878376,roughness:.98})
  const sites=[[-2030,1507],[-1810,1696],[-1606,1603],[-1452,1786],[-1283,1975],[-1448,2130]]
  const machines=[]
  for(const [index,[cx,cz]] of sites.entries()){
    const site=bench(cx,cz)
    if(!site)continue
    const {x,y,z,depth}=site
    const group=new T.Group()
    group.position.set(x,y,z)
    group.rotation.y=-.83+.096*sin(index*3.4)
    const pad=new T.Mesh(footing,concrete)
    pad.scale.y=depth
    pad.position.y=-depth*.5
    const mast=new T.Mesh(tower,enamel),trim=new T.Mesh(fittings,enamel)
    const rotor=new T.Mesh(wheel,enamel)
    rotor.position.set(0,84,6.2)
    group.add(mast,trim,pad,rotor)
    group.traverse(o=>{if(o.isMesh)o.receiveShadow=o.castShadow=true})
    scene.add(group)
    // Two overlapping boxes follow the round footing at the corners.
    for(const [w,d] of [[3.48,2.21],[2.21,3.48]])blocks.push({x,z,w,d,metric:true})
    machines.push({group,trim,rotor,index})
  }
  return (time,eye,tour)=>{
    for(const {group,trim,rotor,index} of machines){
      const range=group.position.distanceTo(eye)
      group.visible=!!tour||range<4550
      if(!group.visible)continue
      // Only nearby rotors can reach the ground in the shadow map.
      rotor.castShadow=range<320
      trim.visible=range<(low?140:260)
      // Integrate a slow gust analytically so returning to the ridge
      // after a camera cut preserves the angular position.
      const phase=.31*time+.74*index
      rotor.rotation.z=index*2.41-time*(1.02+.089*sin(index*7))-.24*sin(phase)
    }
  }
}
