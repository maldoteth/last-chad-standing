import * as T from 'three'
import {limb} from './styles.js'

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
  const chestAt=new T.Vector3()
  const g=new T.BufferGeometry(),seeds=[]
  const count=low?16:38
  for(let i=0;i<count;i++){
    const r=Math.sqrt((i+.5)/count)
    seeds.push(Math.cos(i*2.4)*r,Math.sin(i*2.4)*r,(i*.618)%1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const filmHeight={value:360}
  const bursts=[0,1].map(()=>{
    const m=new T.ShaderMaterial({
      uniforms:{filmHeight,age:{value:1},power:{value:1},lift:{value:0},caught:{value:0}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`uniform float age,power,lift,caught,filmHeight;
        varying float alpha,spread;
        varying vec2 trail;
        void main(){
          vec3 v=vec3(2.4*position.x,1.+lift+position.y*2.,.45+position.z*2.6);
          v.z=mix(v.z,.34-1.6*position.z,caught);
          // Fine droplets spread wider and lose speed sooner.
          float drag=mix(5.4,1.3,position.z);
          vec3 p=v*power*(1.-exp(-drag*age))/drag;
          p.y-=4.9*age*age;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          alpha=(1.-smoothstep(.016,.25-.09*caught,age))*(.39+.49*position.z);
          alpha*=smoothstep(0.,.019,age)*mix(1.,.51*step(.61,position.z),caught);
          gl_Position=projectionMatrix*eye;
          // Project the ballistic tangent over a short shutter interval.
          vec3 speed=mat3(modelViewMatrix)*(v*power*exp(-drag*age)-vec3(0.,9.8*age,0.));
          float depth=max(.12,-eye.z);
          float pixels=.5*filmHeight*projectionMatrix[1][1]/depth;
          vec2 motion=(speed.xy+eye.xy*speed.z/depth)*pixels*vec2(1.,-1.);
          float diameter=clamp(pixels*(.012+.011*position.z),2.3,7.);
          float distancePx=length(motion)*min(.007,age);
          float streak=min(distancePx,1.8*diameter);
          gl_PointSize=diameter+streak;
          trail=.5*motion*min(.007,age)*streak/max(.001,distancePx)/gl_PointSize;
          spread=gl_PointSize/diameter;
          alpha/=1.+.32*(spread-1.);
        }`,
      fragmentShader:`varying float alpha,spread;
        varying vec2 trail;
        void main(){
          vec2 q=gl_PointCoord-.5;
          q-=trail*clamp(dot(q,trail)/max(.00001,dot(trail,trail)),-1.,1.);
          q*=spread;
          gl_FragColor=vec4(.94,.96,1.,alpha*exp(-15.*dot(q,q)));
        }`
    })
    const burst=new T.Points(g,m)
    burst.onBeforeRender=renderer=>{
      filmHeight.value=renderer.getRenderTarget()?.height??renderer.domElement.height
    }
    burst.frustumCulled=false;burst.visible=false;scene.add(burst)
    return burst
  })
  let cursor=0
  // One quad per accent: a white pressure ring on a clean hit, gold for a
  // counter, blue sparks on a parry and a low dust ring under a slam.
  const flashes=Array.from({length:5},()=>{
    const flat=new T.PlaneGeometry(1,1)
    const m=new T.ShaderMaterial({
      uniforms:{age:{value:9},life:{value:.3},size:{value:1},mode:{value:0},seed:{value:0},
        tint:{value:new T.Color()}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      vertexShader:`uniform float size,mode;
        varying vec2 at;
        void main(){
          at=position.xy*2.;
          if(mode>2.5){
            gl_Position=projectionMatrix*viewMatrix*vec4(modelMatrix[3].xyz+vec3(at.x,0.,at.y)*size,1.);
          }else{
            vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
            // Sit just in front of the skin so the ring isn't cut in half.
            eye.xyz*=1.-min(.4,.24/max(.3,-eye.z));
            eye.xy+=at*size;
            gl_Position=projectionMatrix*eye;
          }
        }`,
      fragmentShader:`uniform float age,life,mode,seed;
        uniform vec3 tint;
        varying vec2 at;
        float rand(float n){return fract(sin(n*91.7+seed)*4375.5);}
        void main(){
          float u=clamp(age/life,0.,1.),r=length(at),fade=(1.-u)*(1.-u);
          if(r>1.)discard;
          float a=atan(at.y,at.x),light=0.;
          if(mode>2.5){
            float edge=.18+.72*sqrt(u);
            float puff=.55+.45*sin(a*9.+seed)*sin(a*5.-seed*2.);
            light=exp(-pow((r-edge)*6.5,2.))*fade*puff*.42;
          }else{
            // Uneven streaks thrown off the glove, not an even star.
            float slots=mode>1.5?3.183:2.228;
            float edge=.16+.78*(1.-pow(1.-u,3.));
            float ring=exp(-pow((r-edge)*(15.+11.*u),2.));
            float slot=floor((a+3.1416)*slots);
            float ray=pow(max(0.,1.-abs(fract((a+3.1416)*slots)-.5)*2.),mode>1.5?9.:12.);
            float reach=(.35+.65*rand(slot))*(.35+.75*sqrt(u));
            float spark=ray*smoothstep(reach,reach*.35,r)*smoothstep(.03,.16,r-.42*u);
            float core=exp(-r*r*70.)*(1.-smoothstep(0.,.34,u));
            light=(ring*(mode>1.5?.4:.16)+spark*(mode>1.5?1.7:1.25)+core*(mode>1.5?.7:.4))*fade;
          }
          gl_FragColor=vec4(tint*light*3.1,light);
        }`
    })
    const o=new T.Mesh(flat,m)
    o.frustumCulled=false;o.visible=false;o.renderOrder=6
    scene.add(o)
    return o
  })
  let next=0
  function flash(point,mode,color,size,life){
    const o=flashes[next++%flashes.length],u=o.material.uniforms
    o.position.copy(point);o.visible=true
    u.age.value=0;u.mode.value=mode;u.size.value=size;u.life.value=life;u.seed.value=Math.random()*40
    u.tint.value.set(color)
  }
  return {
    slam(p){flash(new T.Vector3(p.x,p.y+.06,p.z),3,0xcdb58c,2.3,.62)},
    // Two strikes meeting: white hot in the middle, sparks to both sides.
    clash(f,direction,attack,at,big){
      flash(at,1,0xe8c27a,big?1.05:.7,.16)
      this.hit(f,direction,attack,at,at,true)
      flash(at,2,0xf1f4ff,big?1.15:.75,big?.28:.2)
    },
    charge(f){f.targets.chest.getWorldPosition(chestAt);flash(chestAt,1,0x9db832,.5,.3)},
    hit(f,direction,attack,tip,contact,parry=false,counter=false,framed=false){
      if(parry)flash(tip,2,0x5f9dbb,.68,.3)
      // An impact frame draws its own burst.
      else if(framed)flash(tip,1,0xc98a2c,.7,.14)
      else if(attack.special&&!contact)flash(tip,2,0xc98a2c,1.15,.4)
      else if(counter)flash(tip,2,0xb0924a,.72,.3)
      else if(!contact)flash(tip,1,0xb58a55,attack.kind==='k'||attack.hook||attack.upper?.62:.42,.19)
      const o=bursts[cursor++%2]
      o.visible=true
      if(contact)o.position.copy(contact)
      else (f.bodyHit?f.targets.chest:f.targets.head).getWorldPosition(o.position)
      // Place the burst at the skin facing the actual wrist or ankle.
      // A glancing kick carries it sideways across the contact plane.
      const delta=tip.clone().sub(o.position)
      o.position.add(delta.clampLength(0,contact?.078:f.bodyHit?.175:.117))
      const kick=attack.kind==='k'
      const heavy=kick||attack.hook
      const yaw=Math.atan2(direction.x,direction.z)
      let glance=(limb(attack)?1:-1)*(kick&&attack.round?.62:attack.hook?.51:0)
      let lift=0,speed=1
      if(attack.approachTip){
        const travel=tip.clone().sub(attack.approachTip)
        const dt=attack.age-attack.approachAge
        const span=travel.length()
        if(dt>.006&&dt<.145&&span>.016){
          const across=travel.x*direction.z-travel.z*direction.x
          const along=Math.max(.22*span,travel.x*direction.x+travel.z*direction.z)
          glance=T.MathUtils.lerp(glance,Math.atan2(across,along),.76)
          lift=T.MathUtils.clamp(1.48*travel.y/span,-.91,1.12)
          speed=T.MathUtils.clamp(span/dt*.16,.78,1.23)
        }
      }
      o.rotation.y=yaw+glance
      const uniforms=o.material.uniforms
      uniforms.age.value=0
      uniforms.lift.value=lift
      uniforms.caught.value=contact?1:0
      uniforms.power.value=speed*(contact?.73:heavy?1.3:.89)
    },
    update(dt,active){
      for(const o of flashes)if(o.visible){
        o.material.uniforms.age.value+=dt
        o.visible=active&&o.material.uniforms.age.value<o.material.uniforms.life.value
      }
      for(const o of bursts)if(o.visible){
        o.material.uniforms.age.value+=dt
        o.visible=active&&o.material.uniforms.age.value<.25
      }
    }
  }
}
