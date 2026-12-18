import * as T from 'three'

const {sin,cos,PI}=Math

// A handful of folded ribbons caught together at the stipe. The
// opposing faces curl in different directions as they dry on the sand.
function strand(low){
  const vertices=[],colors=[],faces=[]
  const steps=low?6:10
  for(let j=0;j<(low?3:5);j++){
    const angle=j*2.39,run=.19+.26*cos(j*3.62)**2
    for(let i=0;i<=steps;i++){
      const u=i/steps,t=i*PI/steps
      const x=u*run,z=.045*sin(2*t+j)*sin(t)
      const width=.003+.027*sin(t)**.68
      const lift=.009+(.029+.023*sin(j+1))*sin(t)**2+.02*u**4
      const fold=.88*sin(3*t+j)
      const v=vertices.length/3
      for(const side of [-1,0,1]){
        const b=z+side*width*cos(fold)
        const y=lift+side*width*sin(fold)+(side===0?.009:0)
        vertices.push(x*cos(angle)-b*sin(angle),y,x*sin(angle)+b*cos(angle))
        const tint=(.55+.33*u+.19*cos(j*5))*(side===0?1.27:1)
        colors.push(tint,tint*(.66+.23*sin(j*4)),tint*.28)
      }
      if(i)for(const k of [v,v+1])faces.push(k-3,k-2,k,k,k-2,k+1)
    }
  }
  return geometry(vertices,colors,faces)
}

// Fluted shell with a buried hinge and a scalloped lip.
function valve(){
  const vertices=[],colors=[],faces=[]
  for(let i=0;i<=16;i++){
    const a=1.68*(i/16-.5),rib=i%2
    for(let j=0;j<=4;j++){
      const u=j/4,r=.003+u*(.086+.004*rib)
      const y=.032*sin(PI*u)**.83*cos(a*1.6)+.004*rib*u
      vertices.push(r*sin(a),y,r*cos(a)-.041)
      const tint=(.54+.42*u)*(rib?1:.76)
      colors.push(tint,tint*(.74+.21*u),tint*(.58+.28*u))
      const k=vertices.length/3-1
      if(i&&j)faces.push(k-6,k-5,k,k-6,k,k-1)
    }
  }
  return geometry(vertices,colors,faces)
}
function geometry(vertices,colors,faces){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function stormLine(scene,low,height,open,patches){
  const kelp=strand(low),shell=valve()
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.72,vertexColors:true})
  const up=new T.Vector3(0,1,0),normal=new T.Vector3(),pose=new T.Object3D()
  const tiles=new Map()
  const count=low?241:396
  for(let i=0;i<count;i++){
    const a=(i+.33*sin(i*7.31))*2*PI/count-PI/2
    const sx=sin(a),sz=cos(a)
    const level=.91+.16*sin(a*37)+.112*cos(a*17)+.067*sin(i*8.46)
    let lo=266,hi=318
    for(let n=0;n<8;n++){
      const r=(lo+hi)*.5
      if(height(sx*r,sz*r)>level)lo=r
      else hi=r
    }
    const x=sx*lo,z=sz*lo
    if(Math.abs(height(x,z)-level)>.1||!open(x,z))continue
    const amount=(low?5:9)+Math.floor(4*cos(i*2.1))
    for(let k=0;k<amount;k++){
      const seed=i*9.54+k*2.39
      const along=.28*k*sin(seed),across=.11*Math.sqrt(k)*cos(seed*3)
      const px=x+sz*along+sx*across,pz=z-sx*along+sz*across
      const y=height(px,pz)
      if(Math.abs(y-level)>.16||!open(px,pz))continue
      const weed=k%4===0
      const size=weed?.52+.68*cos(seed)**2:.61+.79*sin(seed*3)**2
      const d=weed?.19:.05
      normal.set(height(px-d,pz)-height(px+d,pz),2*d,height(px,pz-d)-height(px,pz+d)).normalize()
      if(normal.y<.965)continue
      pose.position.set(px,y+(weed?.001:-.003),pz)
      pose.quaternion.setFromUnitVectors(up,normal)
      pose.rotateY(a+.81*sin(seed*2.8)+k*PI)
      pose.scale.set(size,size,size*(.84+.25*cos(seed)))
      pose.updateMatrix()
      const key=Math.floor(i/10)*2+(weed?1:0)
      if(!tiles.has(key))tiles.set(key,{shape:weed?kelp:shell,items:[]})
      const tint=weed?(i%3?0x675631:0x795131):(k%3?0xd4bea1:0x977257)
      tiles.get(key).items.push([pose.matrix.clone(),new T.Color(tint)])
    }
  }
  for(const {shape,items} of tiles.values()){
    const mesh=new T.InstancedMesh(shape,material,items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=shape===kelp&&!low
    mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    patches.push(mesh)
    scene.add(mesh)
  }
}
