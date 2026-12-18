import * as T from 'three'

const start=246,end=326,half=5.6,bays=20
const level=t=>1.12-.26*t+16*t*(1-t)
export function spanHeight(x,z){
  const r=Math.abs(z)
  if(Math.abs(x)>half||r<start||r>end)return null
  const u=(r-start)*bays/(end-start),i=Math.floor(u)
  return T.MathUtils.lerp(level(i/bays),level((i+1)/bays),u-i)
}

export function viaducts(scene,blocks,asphalt,normal){
  const steel=new T.MeshStandardMaterial({roughness:.72,metalness:.42})
  const pavement=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,color:0xbab4aa,roughness:.94})
  const box=new T.BoxGeometry(),up=new T.Vector3(0,1,0),pose=new T.Object3D()
  for(const sign of [-1,1]){
    const pieces=[],xyz=[],uv=[],indices=[]
    function beam(a,b,w,d,color){
      const delta=b.clone().sub(a)
      pose.position.lerpVectors(a,b,.5)
      pose.scale.set(w,delta.length(),d)
      pose.quaternion.setFromUnitVectors(up,delta.normalize())
      pose.updateMatrix()
      pieces.push([pose.matrix.clone(),new T.Color(color)])
    }
    const rust=0x8c4830,iron=0x372d29,lip=0xb46943
    const point=(x,i,h=0)=>new T.Vector3(x,level(i/bays)+h,sign*(start+4*i))
    const rise=i=>.52+14*Math.sin(Math.PI*i/bays)
    for(let i=0;i<=bays;i++){
      for(const side of [-1,1]){
        const x=side*half,p=point(x,i)
        xyz.push(p.x,p.y,p.z)
        uv.push(x/4,-p.z/4)
        const edge=(j,h)=>point(x,j,h)
        const post=(j,h)=>point(side*5.31,j,h)
        const rib=(j,h)=>edge(j,rise(j)+h)
        if(i===0||i===bays){
          beam(edge(i,-5),edge(i,1.43),1.05,1.45,0x847970)
          beam(edge(i,1.43),edge(i,1.56),1.2,1.56,0x433832)
        }else{
          beam(edge(i,.18),rib(i,0),.064,.064,iron)
          beam(rib(i,-.49),rib(i,.49),.46,.53,rust)
          for(const h of [-.22,.22])beam(point(x-.26,i,rise(i)+h),point(x+.26,i,rise(i)+h),.094,.094,iron)
        }
        if(i===bays)continue
        beam(edge(i,-.56),edge(i+1,-.56),.66,.94,iron)
        beam(post(i,0),post(i+1,0),.45,.31,0x87817a)
        for(const j of [i,i+.5])beam(post(j,0),post(j,1.19),.115,.115,rust)
        for(const h of [.49,1.06])beam(post(i,h),post(i+1,h),.146,.092,iron)
        beam(rib(i,0),rib(i+1,0),.21,.74,rust)
        for(const h of [-.37,.37])beam(rib(i,h),rib(i+1,h),.56,.092,lip)
        if(i>=4&&i<16)beam(rib(i,0),point(-x,i+1,rise(i+1)),.16,.19,iron)
        beam(point(side*4.68,i,.014),point(side*4.68,i+1,.014),.11,.012,0xeee1c4)
      }
      if(i>=4&&i<=16)beam(point(-half,i,rise(i)),point(half,i,rise(i)),.36,.27,rust)
      if(i===bays)continue
      const k=i*2
      if(sign>0)indices.push(k,k+2,k+1,k+1,k+2,k+3)
      else indices.push(k,k+1,k+2,k+1,k+3,k+2)
      beam(point(0,i,-.28),point(0,i+1,-.28),half*2,.52,0x65594f)
      beam(point(0,i+.16,.018),point(0,i+.74,.018),.14,.014,0xdbaa54)
      if(i%5===0)beam(point(-half,i,.012),point(half,i,.012),.018,.083,iron)
    }
    for(const side of [-1,1])blocks.push({x:side*5.31,z:sign*(start+end)/2,w:.24,d:(end-start)/2,metric:true,rail:true})
    const deck=new T.BufferGeometry()
    deck.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    deck.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    deck.setIndex(indices)
    deck.computeVertexNormals()
    const lane=new T.Mesh(deck,pavement)
    lane.receiveShadow=true
    const frame=new T.InstancedMesh(box,steel,pieces.length)
    pieces.forEach(([matrix,color],i)=>{frame.setMatrixAt(i,matrix);frame.setColorAt(i,color)})
    frame.castShadow=frame.receiveShadow=true
    scene.add(frame,lane)
  }
}
