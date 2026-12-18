import * as T from 'three'
import {catchFirelight} from './ventLight.js'

// The old winding house straddles the fourth pier. Both drums are
// seized. The left rim has fallen away above the broken spokes.
export function windingHouse(root,stone,low){
  const iron=new T.MeshStandardMaterial({roughness:.62,metalness:.49})
  catchFirelight(iron)
  const {sin,cos,PI}=Math
  const masonry=[],bars=[],hubs=[]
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
    const n=48,arc=2*PI/n
    for(let j=0;j<n;j++){
      const a=arc*(j+.5)
      const broken=side<0&&j>=5&&j<18
      function segment(r,z,w,h,tint){
        place(bars,x+r*cos(a),center+r*sin(a),z,w,h,.47,a,tint)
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
      place(bars,x+radius*cos(a),center+radius*sin(a),0,1.22,chord*1.05,2.4,a,dark)
      place(bars,x+19.81*cos(a),center+19.81*sin(a),0,1.12,.96,2.74,a,j%3?rust:edge)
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
  const group=new T.Group()
  group.position.z=153
  root.add(group)
  function batch(rows,geometry,material){
    const mesh=new T.InstancedMesh(geometry,material,rows.length)
    rows.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
    })
    mesh.receiveShadow=true
    mesh.castShadow=!low
    group.add(mesh)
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
  batch(bars,new T.BoxGeometry(),iron)
  batch(hubs,new T.CylinderGeometry(1,1,1,low?12:24).rotateX(PI/2),iron)
  return distance=>{group.visible=distance<(low?670:1100)}
}
