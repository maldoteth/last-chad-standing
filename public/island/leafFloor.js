import * as T from 'three'
import {clearings as sitesForFights} from './clearings.js'

// Fold each blade around its midrib. Slightly curled edges catch the light
// as the leaf tumbles and the centre rests on sloped ground.
export function leafFloor(scene,low,height,trail){
  const leaf=new T.BufferGeometry()
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,.1,-.55,-.18,.065,-.18,0,0,-.18,.205,.12,-.18,
    -.17,.11,.17,0,.018,.17,.169,.065,.17,.038,.155,.53
  ],3))
  leaf.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6,4,7,5,5,7,6])
  leaf.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({roughness:.83,side:T.DoubleSide})
  const obj=new T.Object3D(),up=new T.Vector3(0,1,0),normal=new T.Vector3()
  const palette=[0x61452a,0x724922,0x96723b,0x7e6c34,0x524329,0x564430,0x947148]
  const sites=[...sitesForFights.map(([x,z])=>[x,z,8]),[218,-111,7.6]]
  let seed=217
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const foot=new T.Vector3(),v=new T.Vector3(),steps=new WeakMap()
  let frame=0
  const clearings=sites.map(([cx,cz,radius])=>{
    const leaves=[],count=low?275:680
    const mesh=new T.InstancedMesh(leaf,mat,count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow=true
    function write(i,item){
      const {p,yaw,roll,size}=item
      normal.set(height(p.x-.074,p.z)-height(p.x+.074,p.z),.148,
        height(p.x,p.z-.074)-height(p.x,p.z+.074)).normalize()
      obj.position.copy(p)
      obj.quaternion.setFromUnitVectors(up,normal)
      obj.rotateY(yaw);obj.rotateZ(roll)
      obj.scale.setScalar(size);obj.updateMatrix()
      mesh.setMatrixAt(i,obj.matrix)
    }
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,r=radius*random()**.64
      const x=cx+Math.sin(a)*r,z=cz+Math.cos(a)*r
      const y=height(x,z)
      if(y<.42||Math.abs(x-221)<4.2&&Math.abs(z+91)<24.05)continue
      if(trail(x,z)<.51&&random()<.38)continue
      const index=leaves.length
      const item={p:new T.Vector3(x,y+.012,z),v:new T.Vector3(),yaw:random()*6.28,roll:0,
        size:.07+.093*random(),spin:0,active:false,rest:0}
      leaves.push(item)
      mesh.setColorAt(index,new T.Color(palette[Math.floor(random()*palette.length)]))
      write(index,item)
    }
    mesh.count=leaves.length;mesh.computeBoundingSphere()
    mesh.boundingSphere.radius+=2
    scene.add(mesh)
    return {cx,cz,mesh,leaves,write}
  })
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  reduce.addEventListener('change',()=>{
    if(!reduce.matches)return
    for(const {leaves,mesh,write} of clearings){
      leaves.forEach((item,i)=>{
        if(!item.active)return
        item.active=false;item.roll=0
        item.p.y=height(item.p.x,item.p.z)+.012
        write(i,item)
        mesh.instanceMatrix.needsUpdate=true
      })
    }
  })
  return (time,dt,eye,fighters)=>{
    frame++
    const nearby=clearings.filter(({cx,cz,mesh})=>{
      mesh.visible=Math.hypot(eye.x-cx,eye.z-cz)<17&&eye.y<10
      return mesh.visible
    })
    if(!nearby.length||dt<=0)return
    if(!reduce.matches)for(const fighter of fighters){
      if(fighter.down!=null||!nearby.some(({cx,cz})=>Math.hypot(fighter.p.x-cx,fighter.p.z-cz)<11))continue
      fighter.targets.legs.forEach(leg=>{
        leg[2].getWorldPosition(foot)
        const old=steps.get(leg)
        if(!old){
          steps.set(leg,{at:foot.clone(),frame})
          return
        }
        v.subVectors(foot,old.at)
        old.at.copy(foot)
        const continuous=old.frame===frame-1
        old.frame=frame
        if(!continuous)return
        const speed=v.length()/dt
        if(speed<1.4||speed>24||foot.y-height(foot.x,foot.z)>leg[3]+.16)return
        for(const {leaves} of nearby){
          for(const item of leaves){
            if(item.active||time<item.rest||item.p.distanceToSquared(foot)>.111)continue
            item.active=true
            item.v.copy(v).multiplyScalar(.12/dt)
            item.v.x+=random()-.5;item.v.z+=random()-.5
            item.v.y=.62+random()*.78
            item.spin=(random()-.5)*23
          }
        }
      })
    }
    for(const {mesh,leaves,write} of nearby){
      let dirty=false
      leaves.forEach((item,i)=>{
        if(!item.active)return
        const {p,v}=item
        v.y-=dt*6.7
        v.multiplyScalar(Math.exp(-dt*2.4))
        p.addScaledVector(v,dt)
        item.yaw+=dt*item.spin*.65;item.roll+=dt*item.spin
        const y=height(p.x,p.z)+.012
        if(p.y<=y){
          p.y=y;item.roll=0;item.rest=time+.37;item.active=false
        }
        write(i,item);dirty=true
      })
      if(dirty)mesh.instanceMatrix.needsUpdate=true
    }
  }
}
