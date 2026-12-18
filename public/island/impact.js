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

// Two short bursts can overlap during a counter. All droplets in each
// burst share one origin and inherit the direction of the contact.
export function impacts(scene,low){
  const g=new T.BufferGeometry(),seeds=[]
  const count=low?16:38
  for(let i=0;i<count;i++){
    const r=Math.sqrt((i+.5)/count)
    seeds.push(Math.cos(i*2.4)*r,Math.sin(i*2.4)*r,(i*.618)%1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const bursts=[0,1].map(()=>{
    const m=new T.ShaderMaterial({
      uniforms:{age:{value:1},power:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`uniform float age,power;
        varying float alpha;
        void main(){
          vec3 v=vec3(2.4*position.x,1.+position.y*2.,.45+position.z*2.6);
          // Fine droplets spread wider and lose speed sooner.
          float drag=mix(5.4,1.3,position.z);
          vec3 p=v*power*(1.-exp(-drag*age))/drag;
          p.y-=4.9*age*age;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          alpha=(1.-smoothstep(.016,.25,age))*(.39+.49*position.z);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp((2.1+position.z*2.)/-eye.z,1.,5.);
        }`,
      fragmentShader:`varying float alpha;
        void main(){
          vec2 q=gl_PointCoord-.5;
          gl_FragColor=vec4(.94,.96,1.,alpha*exp(-15.*dot(q,q)));
        }`
    })
    const burst=new T.Points(g,m)
    burst.frustumCulled=false;burst.visible=false;scene.add(burst)
    return burst
  })
  let cursor=0
  return {
    hit(f,direction,attack,tip){
      const o=bursts[cursor++%2]
      o.visible=true
      const joint=f.bodyHit?f.targets.chest:f.targets.head
      joint.getWorldPosition(o.position)
      // Place the burst at the skin facing the actual wrist or ankle.
      // A glancing kick carries it sideways across the contact plane.
      const delta=tip.clone().sub(o.position)
      o.position.add(delta.clampLength(0,f.bodyHit?.175:.117))
      const kick=attack.kind==='k'
      const heavy=kick||attack.hook
      const glance=kick&&attack.round?.62:attack.hook?-.51:0
      o.rotation.y=Math.atan2(direction.x,direction.z)+glance
      o.material.uniforms.age.value=0
      o.material.uniforms.power.value=heavy?1.3:.89
    },
    update(dt,active){
      for(const o of bursts)if(o.visible){
        o.material.uniforms.age.value+=dt
        o.visible=active&&o.material.uniforms.age.value<.25
      }
    }
  }
}
