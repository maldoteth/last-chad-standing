import * as T from 'three'

const {sin,cos,abs}=Math
const brokenZ=406,archStep=Math.PI/31
export const archRadius=37,archStations=[596,493,brokenZ,309]
const lastRight=4,firstLeft=24
export const rockCycles=[
  {side:-1,offset:4.1,period:13.7},
  {side:1,offset:10.7,period:16.3}
]
export const impactStation=416

// Fallen portions of the third arch. Each vec4 records the centre
// on the channel, half the surviving depth and exposed radial height.
// Keep the plunge at 416 open for the pieces still falling from above.
export const fallenArch=[
  new T.Vector4(-26.9,brokenZ-12,3.8,5.3),
  new T.Vector4(-25.4,brokenZ-2,2.1,2.3),
  new T.Vector4(26.4,brokenZ-5,4.3,6.1),
  new T.Vector4(25.7,brokenZ+2,1.8,1.6)
]

// Inner corners of the surviving wedges on the approach side.
export function brokenCorner(side,floor){
  const a=(side<0?firstLeft:lastRight+1)*archStep
  const r=archRadius-4.42
  return new T.Vector3(r*cos(a),floor(brokenZ)+29+r*sin(a),brokenZ+4.46)
}

// Build the masonry in two batches. Arch stones widen at their
// outer edge so the radial joints stay tight around the curve.
export function gateArches(root,material,ground){
  const radius=archRadius,angle=archStep
  const block=new T.Object3D(),inner=new T.Vector3(),p=new T.Vector3()
  const courses=[],wedges=[],stations=[]
  function place(batch,x,y,z,w,h,d,turn,seed){
    block.position.set(x,y,z)
    block.scale.set(w,h,d)
    block.rotation.set(0,0,turn)
    block.updateMatrix()
    batch.push([block.matrix.clone(),new T.Color(0xd0bda6).multiplyScalar(.86+.21*sin(seed*4.31))])
  }
  // The posts sit on the outer banks, beyond the channels. Follow
  // the grade but keep the spring line level across each station.
  for(const [index,z] of archStations.entries()){
    const floor=ground(0,z)
    stations.push({floor,z})
    const spring=floor+[49,35,29,18][index]
    for(const side of [-1,1]){
      const x=side*radius
      const base=Math.min(floor,ground(x,z))-5
      const rows=Math.ceil((spring-base)/2.46)
      const height=(spring-base)/rows
      for(let j=0;j<rows;j++){
        const seed=side*11+index*17+j
        const y=base+height*(j+.5)
        const band=j===rows-1||j%6===1
        const width=band?11.2:9.55+.24*cos(seed)
        place(courses,x,y,z,width,height,band?12:10+.26*sin(seed),0,seed)
        if(band)continue
        // Raised courses divide each pier at human scale.
        for(const face of [-1,1])for(const flank of [-1,1]){
          place(courses,x+flank*3.18,y,z+face*5.18,1.31,height,1.37,0,seed+flank)
        }
      }
    }
    for(let i=0;i<31;i++){
      // Only the two haunches remain at the third crossing.
      if(index===2&&i>lastRight&&i<firstLeft)continue
      const a=(i+.5)*angle
      const seed=i+index*7.2
      place(wedges,radius*cos(a),spring+radius*sin(a),z+.14*cos(seed*2.7),
        1,1,i===15?13.4:9.8+.65*sin(4*seed),a,seed)
    }
  }
  // Stand the sheared wedges on their narrow ends. Sink the lower
  // portion below the stream, even on the downhill side of the block.
  for(const [i,stone] of fallenArch.entries()){
    const {x,y:z,z:half,w:rise}=stone
    const top=ground(0,z)-.905+rise
    block.position.set(x,top-4.775,z)
    block.rotation.set(.16*sin(i*3.7+.8),.085*cos(i*4.2),Math.PI*.5+.09*sin(i+1),'YXZ')
    block.scale.set(1,1,half*2)
    block.updateMatrix()
    wedges.push([block.matrix.clone(),new T.Color(0x9b8278)])
  }
  for(const batch of [courses,wedges]){
    const geo=new T.BoxGeometry(1,1,1,3,3,3).toNonIndexed()
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i)
      // Move the inner subdivisions out to form chipped bevels.
      for(const axis of ['x','y','z'])if(abs(p[axis])<.4)p[axis]*=2.58
      inner.copy(p).clampScalar(-.43,.43)
      // Leave full bearing faces between courses. Limit erosion to
      // corners so daylight cannot cut straight through every joint.
      const chip=p.distanceToSquared(inner)>.007?.061+.009*sin(147*p.x+81*p.y+52*p.z):.07
      p.sub(inner).setLength(chip).add(inner)
      if(batch===wedges){
        p.x*=9.55
        p.y*=2*(radius+p.x)*Math.tan(angle*.5)
      }
      pos.setXYZ(i,p.x,p.y,p.z)
    }
    geo.computeVertexNormals()
    const masonry=new T.InstancedMesh(geo,material,batch.length)
    batch.forEach(([matrix,tint],i)=>{
      masonry.setMatrixAt(i,matrix)
      masonry.setColorAt(i,tint)
    })
    masonry.receiveShadow=masonry.castShadow=true
    root.add(masonry)
  }
  return stations
}
