import * as T from 'three'
import {catchFirelight} from './ventLight.js'

export const wheelStation=153

// The old winding house straddles the fourth pier. Its left rim has
// fallen away above the broken spokes. The right drum still turns.
export function windingHouse(root,stone,low){
  const iron=new T.MeshStandardMaterial({roughness:.62,metalness:.49})
  catchFirelight(iron)
  const {sin,cos,PI}=Math
  const masonry=[],bars=[],hubs=[]
  const drum=[],basket=[],ballast=[],downLine=[],upLine=[]
  const piece=new T.Object3D()
  function place(batch,x,y,z,w,h,d,angle,color){
    piece.position.set(x,y,z)
    piece.scale.set(w,h,d)
    piece.rotation.set(0,0,angle)
    piece.updateMatrix()
    batch.push([piece.matrix.clone(),new T.Color(color)])
  }
  const dark=0x392c2a,rust=0x854633,edge=0xac7854
  const center=145,radius=18.6
  for(const side of [-1,1]){
    const x=side*33
    // Flared foot below the lake, then shorter block courses above
    // the water. Twin bearings leave an open slot for the rim.
    for(let i=0;i<15;i++){
      const width=23-i*.65+(i%4===0?2:0)
      place(masonry,x,34+i*6,0,width,6.12,width+.8,.016*sin(i*3),i%4?0xbbada1:0x887b78)
    }
    for(const face of [-1,1]){
      const z=face*4.75
      for(let j=0;j<7;j++){
        place(masonry,x,122.5+3*j,z,11-j*.77,3.04,4.4,0,j%3?0xb7a69c:0x877774)
      }
      place(bars,x,143,z,8.2,.95,5.1,0,dark)
      place(bars,x,144.1,z,5.3,1.58,4.4,0,rust)
      for(const [r,d,offset,tint] of [[2.55,1.3,7.2,dark],[1.68,1.1,8.2,rust],[.83,.56,8.86,edge]]){
        place(hubs,x,center,face*offset,r,r,d,0,tint)
      }
    }
    place(hubs,x,center,0,1.81,1.81,16,0,dark)
    place(hubs,x,center,0,5,5,3.95,0,rust)
    const rim=side>0?drum:bars
    const n=48,arc=2*PI/n
    for(let j=0;j<n;j++){
      const a=arc*(j+.5)
      const broken=side<0&&j>=5&&j<18
      function segment(r,z,w,h,tint,depth=.47){
        place(rim,x+r*cos(a),center+r*sin(a),z,w,h,depth,a,tint)
      }
      if(j%4===0){
        const span=broken?3.4+2.7*cos(j)**2:14.5
        for(const z of [-1.25,1.25]){
          segment(4.5+span*.5,z,span,1.11,dark)
          segment(4.5+span*.5,z+Math.sign(z)*.26,span,.37,rust)
          if(!broken)segment(16.7,z,3.1,1.94,rust)
        }
      }
      if(broken)continue
      const chord=2*radius*Math.tan(arc/2)
      for(const z of [-1.25,1.25]){
        segment(radius,z,1.6,chord*1.05,j%4?rust:dark)
        segment(radius+.68,z+Math.sign(z)*.23,.26,chord*1.06,edge)
      }
      place(rim,x+radius*cos(a),center+radius*sin(a),0,1.22,chord*1.05,2.4,a,dark)
      // The surviving wheel has two flanges around a cable groove.
      if(side<0)segment(19.81,0,1.12,.96,j%3?rust:edge,2.74)
      else for(const face of [-1,1])segment(19.81,face*1.12,1.12,.96,j%3?rust:edge)
    }
    // A one-metre rail and 30 cm ladder spacing give a human scale
    // to the wheel from either side of the crossing.
    for(const face of [-1,1]){
      const z=face*7.7
      place(bars,x,139,z,10.6,.25,2.55,0,dark)
      place(bars,x,120.35,face*8,6.6,.31,4.7,0,dark)
      for(const k of [-1,1]){
        place(bars,x+k*3.1,137.46,face*6.66,.32,4,.34,-k*.68,rust)
        place(bars,x+k*.36,130.3,face*9.36,.1,20,.1,0,edge)
        for(let j=0;j<5;j++)place(bars,x+k*.36,122+j*4,face*8,.11,.14,2.8,0,dark)
        place(bars,x+k*2,119,face*7.9,.45,2.7,3.8,0,rust)
      }
      for(let i=0;i<66;i++)place(bars,x,120.6+i*.3,face*9.36,.77,.07,.07,0,rust)
      for(const k of [-1,1]){
        for(let i=0;i<4;i++)place(bars,x+k*(.64+i*1.52),139.62,face*8.94,.09,1.14,.09,0,dark)
        for(const y of [139.6,140.17])place(bars,x+k*2.92,y,face*8.94,4.65,.08,.08,0,edge)
      }
    }
  }
  // The two-person cage stops just below bridge level. Run
  // both ropes over the intact drum to the weight above the lake.
  const groove=radius+.71,cage=33-groove,weight=33+groove
  const floor=118.62,roof=floor+2.42
  for(const s of [-1,1]){
    const z=s*.49
    for(let i=0;i<24;i++){
      const a=PI*(i+.5)/24
      place(bars,33+groove*cos(a),center+groove*sin(a),z,
        .18,2*groove*Math.tan(PI/48)+.018,.18,a,edge)
    }
    for(const [x,y,line,end] of [[cage,roof+.24,downLine,basket],[weight,72,upLine,ballast]]){
      place(line,x,(center+y)/2,z,.17,center-y,.17,0,dark)
      place(end,x,y+.25,z,.31,.76,.31,0,edge)
      for(const h of [.11,.54])place(end,x,y+h,z,.37,.09,.37,0,dark)
    }
    place(ballast,weight+s*1.06,69.34,0,.24,5.8,1.84,0,rust)
  }
  for(let i=0;i<8;i++)place(ballast,weight,66.94+i*.68,0,2.6,.64,1.65,0,i%3?dark:edge)

  place(basket,cage,roof+.15,0,.52,.33,2.04,0,rust)
  place(basket,cage,roof,0,2.39,.14,2.16,0,dark)
  place(basket,cage,floor-.13,0,2.31,.24,2.05,0,dark)
  for(const s of [-1,1]){
    const z=s*.94,x=cage+s*1.06
    for(const k of [-1,1]){
      place(basket,x,floor+1.2,k*.94,.13,2.46,.13,0,rust)
      place(basket,x,floor+.26,k*.94,.18,.51,.18,0,edge)
    }
    for(const h of [.14,.58,1.06,2.29]){
      place(basket,cage,floor+h,z,2.17,.085,.09,0,edge)
      place(basket,x,floor+h,0,.09,.085,1.92,0,edge)
    }
    // Riveted knee plates and open bars leave a clear silhouette
    // against the lava. The bridge side has a central latch.
    if(s<0)place(basket,x-.09,floor+1.06,0,.14,.19,.39,0,rust)
    place(basket,cage,floor+.29,z,2.08,.48,.07,0,rust)
    for(let i=-3;i<=3;i++){
      place(basket,cage+i*.26,floor+1.43,z,.044,1.79,.044,0,dark)
      place(basket,x,floor+1.19,i*.24,i===0?.12:.044,2.28,.05,0,dark)
      if(!low)place(basket,cage+i*.26,floor+.35,z+s*.05,.062,.062,.055,0,edge)
    }
    place(basket,cage+s*.53,floor+1.65,-.99,1.59,.07,.07,s*.84,rust)
  }
  const group=new T.Group()
  group.position.z=wheelStation
  root.add(group)
  function batch(rows,geometry,material,x=0,y=0){
    const mesh=new T.InstancedMesh(geometry,material,rows.length)
    mesh.position.set(x,y,0)
    rows.forEach(([matrix,color],i)=>{
      matrix.elements[12]-=x
      matrix.elements[13]-=y
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
    })
    mesh.receiveShadow=true
    mesh.castShadow=!low
    group.add(mesh)
    return mesh
  }
  const block=new T.BoxGeometry(1,1,1,3,2,3).toNonIndexed()
  const corners=block.attributes.position
  for(let i=0;i<corners.count;i++){
    const x=corners.getX(i),y=corners.getY(i),z=corners.getZ(i)
    const chip=.068*sin(17*x+8*y+5*z)**2
    corners.setXYZ(i,x*(1-chip),y+.025*cos(x*14+z*13),z*(1-chip))
  }
  block.computeVertexNormals()
  batch(masonry,block,stone)
  const box=new T.BoxGeometry()
  batch(bars,box,iron)
  batch(hubs,new T.CylinderGeometry(1,1,1,low?12:24).rotateX(PI/2),iron)
  const wheel=batch(drum,box,iron,33,center)
  const lift=batch(basket,box,iron),counter=batch(ballast,box,iron)
  const left=batch(downLine,box,iron,0,center),right=batch(upLine,box,iron,0,center)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  return (distance,time)=>{
    group.visible=distance<(low?670:1100)
    if(!group.visible)return
    // One rope length drives both loads and the drum. Brake at each
    // stop, dwell for two seconds, then reverse without a velocity jump.
    const phase=still.matches?0:time%32
    const t=T.MathUtils.clamp((Math.min(phase,32-phase)-1)/14,0,1)
    const drop=32*t*t*t*(10+t*(6*t-15))
    wheel.rotation.z=drop/groove
    lift.position.y=-drop
    counter.position.y=drop
    left.scale.y=1+drop/(center-roof-.24)
    right.scale.y=1-drop/(center-72)
  }
}
