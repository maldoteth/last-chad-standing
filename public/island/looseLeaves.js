import * as T from 'three'
import {earth} from './field.js'
import {clearings} from './clearings.js'

// The centre vein and curled edges catch light at different angles
// as a dry leaf rolls over. The pointed tip sits higher than the stem.
function blade(){
  const g=new T.BufferGeometry()
  const vertices=[],colors=[],faces=[]
  for(let i=0;i<6;i++){
    const u=i/5,w=.006+.24*Math.sin(Math.PI*u)**.74
    for(const side of [-1,0,1]){
      vertices.push(side*w,.21*(u-.32)**2+side*side*w*(.26+.14*side),u-.5)
      colors.push(...(side?[.72,.66,.54]:[1,.96,.78]))
    }
    if(!i)continue
    for(let j=0;j<2;j++){
      const a=i*3+j
      faces.push(a-3,a,a-2,a-2,a,a+1)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function looseLeaves(scene,low){
  const count=low?210:460
  const mesh=new T.InstancedMesh(blade(),new T.MeshStandardMaterial({
    roughness:.83,side:T.DoubleSide,vertexColors:true
  }),count)
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.visible=false
  scene.add(mesh)
  const pose=new T.Object3D(),normal=new T.Vector3(),up=new T.Vector3(0,1,0)
  const palette=[0x9b622d,0x765437,0xb08a45,0x746e38,0xc09154,0x774632].map(c=>new T.Color(c))
  const leaves=[],last=new Map()
  let site=null
  function place(p){
    const {x,z,size}=p
    const floor=earth(x,z)
    normal.set(earth(x-.067,z)-earth(x+.067,z),.134,earth(x,z-.067)-earth(x,z+.067)).normalize()
    pose.position.set(x,floor+.004,z)
    pose.quaternion.setFromUnitVectors(up,normal)
    pose.rotateY(p.yaw)
    pose.scale.set(size*p.width,size,size)
    pose.updateMatrix()
    mesh.setMatrixAt(p.index,pose.matrix)
    p.floor=floor
  }
  function seed([cx,cz]){
    leaves.length=0
    last.clear()
    let state=937
    function random(){
      state=state*16807%2147483647
      return state/2147483647
    }
    let x,z
    for(let i=0;i<count;i++){
      if(i%4===0){
        const angle=random()*Math.PI*2,r=4.8*random()**.68
        x=cx+r*Math.cos(angle)
        z=cz+r*Math.sin(angle)
      }
      const p={index:i,x:x+(random()-.5)*.84,z:z+(random()-.5)*.84,
        yaw:random()*Math.PI*2,width:.61+.77*random(),size:.072+.118*random(),flight:0}
      leaves.push(p)
      mesh.setColorAt(i,palette[Math.floor(random()*palette.length)])
      place(p)
    }
    mesh.instanceColor.needsUpdate=true
    mesh.instanceMatrix.needsUpdate=true
  }
  function brush(point,dt){
    const prev=last.get(point)
    if(!prev){last.set(point,point.clone());return}
    const dx=point.x-prev.x,dz=point.z-prev.z,drop=prev.y-point.y
    prev.copy(point)
    if(point.y-earth(point.x,point.z)>.072)return
    const speed=Math.hypot(dx,dz,Math.max(0,drop)*.7)/dt
    if(speed<.69||speed>18)return
    const force=Math.min(1,speed*.26)
    for(const p of leaves){
      if(p.flight)continue
      const x=p.x-point.x,z=p.z-point.z,d=x*x+z*z
      if(d>.0576)continue
      const strength=force*(1-.65*d/.0576)
      const direction=Math.atan2(z+.05*dz/dt,x+.05*dx/dt)+.38*Math.sin(p.yaw)
      const reach=.135+.46*strength
      p.dx=reach*Math.cos(direction)
      p.dz=reach*Math.sin(direction)
      p.end=earth(p.x+p.dx,p.z+p.dz)
      p.flight=.21+.32*strength
      p.age=0
    }
  }
  return (eye,actors,dt)=>{
    const near=clearings.find(([x,z])=>(eye.x-x)**2+(eye.z-z)**2<32**2)
    mesh.visible=!!near
    if(near!==site){
      site=near
      if(site)seed(site)
    }
    if(!near)return
    if(dt<=0)return
    if(!actors||dt>.12)last.clear()
    for(const actor of actors??[]){
      if(actor.down!=null||actor.p.distanceToSquared(eye)>100)continue
      for(const foot of actor.targets.feet){
        if(!foot.valid)continue
        brush(foot.rear,dt)
        brush(foot.front,dt)
      }
    }
    let moved=false
    for(const p of leaves){
      if(!p.flight)continue
      moved=true
      p.age+=dt
      const u=Math.min(1,p.age/p.flight),travel=u*(1.6-.6*u)
      if(u===1){
        p.x+=p.dx;p.z+=p.dz;p.yaw+=2.8
        p.flight=0
        place(p)
        continue
      }
      const lift=4.9*p.flight*p.flight*u*(1-u)
      pose.position.set(p.x+p.dx*travel,T.MathUtils.lerp(p.floor,p.end,travel)+lift+.004,p.z+p.dz*travel)
      pose.rotation.set(Math.sin(2*Math.PI*u)*1.48,p.yaw+2.8*travel,Math.sin(Math.PI*u+p.yaw)*lift*3,'YXZ')
      pose.scale.set(p.size*p.width,p.size,p.size)
      pose.updateMatrix()
      mesh.setMatrixAt(p.index,pose.matrix)
    }
    if(moved)mesh.instanceMatrix.needsUpdate=true
  }
}
