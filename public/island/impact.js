import * as T from 'three'

// Loose stone at the edge of Ember Crossing. Each chip takes a short
// hop off the broken lip before dropping past the basalt supports.
export function rockfall(scene,low){
  const count=low?5:10
  const batch=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.93,flatShading:true}),count*8)
  batch.frustumCulled=false
  batch.visible=false
  scene.add(batch)
  const dummy=new T.Object3D(),tint=new T.Color()
  const bursts=Array.from({length:8},()=>({age:Infinity}))
  let cursor=0,cooldown=0
  return {
    clear(){
      for(const burst of bursts)burst.age=Infinity
      batch.visible=false
      cooldown=0
    },
    scatter(p,speed){
      if(cooldown>0)return
      cooldown=.19
      const burst=bursts[cursor++%bursts.length]
      burst.age=0
      burst.side=Math.sign(p.x)
      burst.y=p.y
      burst.z=p.z
      burst.force=Math.min(1,Math.max(0,speed)*.17)
    },
    update(dt,active){
      cooldown=Math.max(0,cooldown-dt)
      if(!active){batch.visible=false;return}
      let n=0
      for(const burst of bursts){
        if(burst.age>4.5)continue
        burst.age+=dt
        for(let i=0;i<count;i++){
          const seed=i*2.39996+burst.z
          const t=burst.age-.012*i
          if(t<0)continue
          const speed=3.6+1.23*Math.sin(seed)+1.4*burst.force
          const lift=.75+.52*Math.cos(2.4*seed)+burst.force*.81
          const y=burst.y+.074+t*(lift-4.905*t)
          if(y<40.8)continue
          const size=(.041+.076*Math.sin(seed*3.1)**4)*(1+.52*burst.force)
          dummy.scale.set(size,.55*size,1.26*size)
          dummy.position.set(burst.side*(5.95+speed*t),y,burst.z+(.35+1.7*t)*Math.sin(seed*.79))
          dummy.rotation.set(t*9+seed,seed-t*5,t*12*Math.cos(seed))
          dummy.updateMatrix()
          const heat=.042+Math.max(0,1-(y-40.8)/80)**2
          tint.setRGB(.057+.75*heat,.042+.107*heat,.038)
          batch.setColorAt(n,tint)
          batch.setMatrixAt(n++,dummy.matrix)
        }
      }
      batch.count=n
      batch.visible=n>0
      if(n){
        batch.instanceMatrix.needsUpdate=true
        batch.instanceColor.needsUpdate=true
      }
    }
  }
}
