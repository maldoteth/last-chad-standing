import * as T from 'three'
import {mountainAir,outerHeight} from './highlands.js'

export const lookoutX=2782,lookoutZ=-146
const {PI,sin,cos}=Math
const iron=0x343e3b,oxide=0x963c26,cream=0xe6d7ae,wood=0x845937

// A raised fire lookout. The first ties clear the high side of the
// slope so the lower bay remains open to the coastal trail.
export function eastwatch(scene,blocks,low){
  const root=new T.Group(),vane=new T.Group()
  root.position.set(lookoutX,0,lookoutZ)
  scene.add(root)
  const frame=[],detail=[],weather=[],piece=new T.Object3D()
  const V=T.Vector3,up=new V(0,1,0)
  function box(rows,tint,x,y,z,w,h,d,yaw=0){
    piece.position.set(x,y,z)
    piece.rotation.set(0,yaw,0)
    piece.scale.set(w,h,d)
    piece.updateMatrix()
    rows.push([piece.matrix.clone(),new T.Color(tint)])
  }
  function beam(rows,tint,a,b,w,d=w){
    const vector=b.clone().sub(a)
    piece.position.lerpVectors(a,b,.5)
    piece.scale.set(w,vector.length(),d)
    piece.quaternion.setFromUnitVectors(up,vector.normalize())
    piece.updateMatrix()
    rows.push([piece.matrix.clone(),new T.Color(tint)])
  }
  const ground=(x,z)=>outerHeight(lookoutX+x,lookoutZ+z)
  let high=ground(0,0)
  for(const x of [-7,0,7])for(const z of [-7,0,7])high=Math.max(high,ground(x,z))
  const base=high+5,deck=base+31
  const square=(i,r,h)=>new V(i===0||i===3?-r:r,h,i<2?-r:r)
  for(let i=0;i<4;i++){
    const corner=square(i,5.4,base),{x,z}=corner
    const level=ground(x,z)
    const heights=[-1,1].flatMap(a=>[-1,1].map(b=>ground(x+a,z+b)))
    const crown=Math.max(level,...heights)+.42,heel=Math.min(level,...heights)-.48
    box(frame,0x776e5c,x,(heel+crown)/2,z,1.84,crown-heel,1.84)
    box(detail,iron,x,crown+.09,z,1.26,.19,1.26)
    blocks.push({x:lookoutX+x,z:lookoutZ+z,w:.92,d:.92,metric:true})
    beam(frame,wood,new V(x,crown,z),corner,.61)
    beam(frame,wood,corner,square(i,3.8,deck),.61)
    for(let j=0;j<4;j++){
      const radius=5.4-j*.4,h=base+j*7.75,next=(i+1)%4
      const a=square(i,radius,h),b=square(next,radius,h)
      beam(frame,iron,a,b,.37)
      beam(frame,j%2?wood:oxide,a,square(next,radius-.4,h+7.75),.24)
      beam(frame,j%2?oxide:wood,b,square(i,radius-.4,h+7.75),.21)
      box(detail,iron,a.x,h,a.z,.72,.84,.72)
    }
    const a=square(i,5.22,deck+1.23),b=square((i+1)%4,5.22,deck+1.23)
    beam(frame,oxide,a,b,.105)
    beam(detail,iron,a.clone().addScaledVector(up,-.51),b.clone().addScaledVector(up,-.51),.066)
    for(let j=0;j<8;j++){
      const p=a.clone().lerp(b,j/8)
      beam(detail,iron,p,p.clone().addScaledVector(up,-1.23),.078)
    }
    // A row of divided windows around each face of the cabin.
    const yaw=i*PI/2
    for(let j=-3;j<=3;j++){
      const u=j*1.03
      box(detail,cream,3.11*sin(yaw)+u*cos(yaw),deck+2.32,3.11*cos(yaw)-u*sin(yaw),.11,2.38,.14,yaw)
    }
  }
  box(frame,iron,0,deck-.24,0,10.87,.48,10.87)
  box(frame,cream,0,deck+.58,0,6.34,1.16,6.34)
  box(frame,cream,0,deck+3.51,0,7.85,.19,7.85)
  for(let i=0;i<4;i++){
    const corner=square(i,4.14,deck+3.62)
    const next=square((i+1)%4,4.14,deck+3.62)
    beam(frame,oxide,corner,next,.19)
    for(let j=0;j<10;j++){
      const a=corner.clone().lerp(next,j/10)
      beam(detail,0x76271a,a,new V(0,deck+5.68,0),.074)
    }
  }
  // An access ladder follows the tapered corner above the open bay.
  for(const dx of [-.36,.36])beam(detail,iron,new V(-4.3+dx,base,-5.7),new V(-2.7+dx,deck,-4.1),.093)
  for(let j=0;j<86;j++){
    const t=j/86
    box(detail,0xaea385,-4.3+1.6*t,base+31*t,-5.7+1.6*t,.78,.062,.083)
  }
  box(frame,iron,0,deck+7,0,.146,4,.146)
  box(weather,iron,0,0,0,3.4,.11,.11)
  box(weather,cream,-1.18,0,0,.96,.78,.068)
  for(const sign of [-1,1])beam(weather,oxide,new V(1.75,0,0),new V(1,sign*.34,0),.122)
  vane.position.y=deck+8.76
  root.add(vane)
  const material=new T.MeshStandardMaterial({roughness:.65,metalness:.16,fog:false})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      {
        vec3 hillside=cameraPosition-vViewPosition*mat3(viewMatrix);
        float airLift=0.;
        ${mountainAir}
      }
    `)
  }
  const roof=new T.Mesh(new T.ConeGeometry(5.85,2.06,4).rotateY(PI/4),material.clone())
  roof.material.color.setHex(0xb44224)
  roof.material.onBeforeCompile=material.onBeforeCompile
  roof.position.y=deck+4.65
  roof.castShadow=roof.receiveShadow=true
  root.add(roof)
  const cube=new T.BoxGeometry()
  const glass=new T.Mesh(cube,material.clone())
  glass.material.onBeforeCompile=material.onBeforeCompile
  glass.material.color.setHex(0x395967)
  glass.material.roughness=.16
  glass.material.metalness=.64
  glass.scale.set(6.2,2.32,6.2)
  glass.position.y=deck+2.32
  glass.receiveShadow=true
  root.add(glass)
  function batch(parent,rows){
    const mesh=new T.InstancedMesh(cube,material,rows.length)
    rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  batch(root,frame)
  const trim=batch(root,detail)
  batch(vane,weather)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  return (time,eye,tour)=>{
    const range=Math.hypot(eye.x-lookoutX,eye.z-lookoutZ)
    root.visible=!!tour||range<3100
    trim.visible=vane.visible=range<(low?370:680)
    if(vane.visible)vane.rotation.y=-.55+(still.matches?0:.19*sin(time*.78)+.054*cos(time*2.7))
  }
}
