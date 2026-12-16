import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Small work launch with flared topsides and a rising bow. All fittings
// share one vertex-coloured mesh so the complete craft moves as a unit.
export function launch(scene){
  const pieces=[],ink=0x213236,blue=0x285963,bone=0xe3d9bb,red=0xd45129,steel=0x8b8981
  function tint(g,color){
    g.deleteAttribute('uv')
    if(g.index)g=g.toNonIndexed()
    const c=new T.Color(color),n=g.attributes.position.count
    const rgb=new Float32Array(n*3)
    for(let i=0;i<n;i++)c.toArray(rgb,i*3)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    pieces.push(g)
  }
  function box(c,x,y,z,w,h,d,ax=0){
    tint(new T.BoxGeometry(w,h,d).rotateX(ax).translate(x,y,z),c)
  }
  function pole(c,x,y,z,r,h){
    tint(new T.CylinderGeometry(r,r,h,10).translate(x,y,z),c)
  }
  // Each station stores longitudinal position, half beam and freeboard.
  const frames=[[-2.9,.89,.76],[-1.9,1.03,.69],[-.3,1.1,.69],[1.1,1.06,.78],[2,.82,.89],[2.7,.45,1.03],[3.26,.013,1.16]]
  function strip(point,color){
    const vertices=[]
    for(let i=1;i<frames.length;i++){
      const a=point(...frames[i-1]),b=point(...frames[i])
      vertices.push(...a[0],...a[1],...b[0],...b[0],...a[1],...b[1])
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.computeVertexNormals();tint(g,color)
  }
  for(const s of [-1,1]){
    strip((z,w,y)=>[[0,-.51,z],[s*w*.88,.1,z+.02*y]],ink)
    strip((z,w,y)=>[[s*w*.88,.1,z+.02*y],[s*w,y-.17,z]],blue)
    strip((z,w,y)=>[[s*w,y-.17,z],[s*w,y-.06,z]],bone)
    strip((z,w,y)=>[[s*w,y-.06,z],[s*w,y,z]],ink)
    strip((z,w,y)=>[[s*w,y,z],[s*w*.92,y,z]],steel)
    strip((z,w,y)=>[[s*w*.92,y,z],[s*w*.92,.48,z]],bone)
    strip((z,w)=>[[0,.48,z],[s*w*.92,.48,z]],0x8d7e61)
    for(const z of [-1.82,-.5,.81]){
      pole(ink,s*1.06,.51,z,.014,.44)
      tint(new T.TorusGeometry(.181,.068,8,24).rotateY(Math.PI/2).translate(s*1.115,.34,z),ink)
    }
    for(const z of [-.31,.87])pole(bone,s*.755,1.65,z,.049,1.08)
    box(ink,s*.754,1.65,.26,.048,.73,1.11)
    box(steel,s*.785,1.66,.22,.018,.74,.062)
    box(red,s*.74,2.24,.35,.096,.12,.28)
    box(steel,s*.76,1.26,.26,.08,.07,1.29)
  }
  box(blue,0,.39,-2.9,1.78,.7,.074)
  box(bone,0,.89,.26,1.57,.82,1.42)
  box(red,0,1.21,.26,1.61,.13,1.48)
  box(0x18373f,0,1.67,.87,1.48,.78,.062,-.18)
  box(bone,0,1.67,.91,.057,.78,.067,-.18)
  box(ink,0,1.65,-.335,1.43,.75,.067)
  box(bone,0,2.09,.25,1.87,.13,1.72)
  box(blue,0,2.18,.25,1.9,.063,1.75)
  pole(steel,0,2.81,.14,.04,1.31)
  pole(ink,0,3.91,.14,.012,.89)
  pole(red,0,3.49,.14,.072,.12)
  box(bone,0,2.83,.14,.91,.084,.12)
  box(ink,0,.36,-3.1,.62,.87,.43)
  box(ink,0,-.27,-3.16,.19,.58,.23)
  for(let j=0;j<3;j++){
    const x=j===2?.42:-.42,z=j===2?-1.74:-1.27
    box(red,x,.66+j%2*.32,z,.63,.32,.68)
    for(let k=0;k<3;k++)box(ink,x,.58+j%2*.32+.085*k,z-.342,.51,.028,.018)
  }
  const craft=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.63,metalness:.14}))
  craft.name='Quay launch'
  craft.castShadow=craft.receiveShadow=true
  scene.add(craft)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  return time=>{
    const t=reduced.matches?0:time
    craft.position.set(107.62+.063*Math.sin(.63*t),.043*Math.sin(1.34*t),265.57+.081*Math.cos(.69*t))
    craft.rotation.set(.019*Math.sin(1.34*t+.74),.023*Math.sin(.63*t),.042*Math.cos(t*1.17))
  }
}
