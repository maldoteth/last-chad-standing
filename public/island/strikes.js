import * as T from 'three'
import {limb} from './styles.js'

// What a fight leaves in the air: a streak behind a fast glove or boot,
// and the dust that a falling body beats out of the ground.
const samples=12,steps=4,rungs=(samples-1)*steps+1
const life=.2
// Brighter than white, so a streak still reads against a sunny lawn.
const tones={plain:new T.Color(1.15,1.25,1.35),heavy:new T.Color(1.6,1.42,1.12),special:new T.Color(3.4,1.75,.38)}

function ribbon(scene){
  const geometry=new T.BufferGeometry(),index=[]
  const position=new T.BufferAttribute(new Float32Array(rungs*9),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(rungs*12),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  for(let i=0;i<rungs-1;i++)for(const q of [3*i,3*i+1])index.push(q,q+1,q+3,q+1,q+4,q+3)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,fog:false}))
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5
  scene.add(mesh)
  // Newest first: the tip, a point just up the limb, and an age. The band
  // is brightest along the tip's path and fades out on both sides.
  const trail=[],tip=new T.Vector3(),root=new T.Vector3()
  let tone=tones.plain,strength=0
  const curve=(a,b,c,d,u)=>.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u*u*u)
  return {
    clear(){trail.length=0;mesh.visible=false},
    update(dt,limb,kind){
      for(const t of trail)t.age+=dt
      while(trail.length&&trail[trail.length-1].age>life)trail.pop()
      if(limb&&dt>0){
        limb[2].getWorldPosition(tip)
        limb[1].getWorldPosition(root).lerp(tip,.7)
        const last=trail[0]
        // A new swing starts its own streak.
        if(last&&last.tip.distanceTo(tip)>1.3)trail.length=0
        const speed=trail[0]?trail[0].tip.distanceTo(tip)/dt:0
        tone=tones[kind]
        strength=kind==='special'?.8:kind==='heavy'?.3:.2
        trail.unshift({tip:tip.clone(),root:root.clone(),age:0,power:T.MathUtils.smoothstep(speed,3.2,8.5)})
        if(trail.length>samples)trail.pop()
      }
      mesh.visible=trail.length>2
      if(!mesh.visible)return
      const n=trail.length,at=k=>trail[Math.max(0,Math.min(n-1,k))]
      for(let i=0;i<rungs;i++){
        const s=Math.min(n-1,i/steps),k=Math.min(n-2,Math.floor(s)),u=s-k
        const [a,b,c,d]=[at(k-1),at(k),at(k+1),at(k+2)]
        const fade=(1-(b.age+(c.age-b.age)*u)/life)*(b.power+(c.power-b.power)*u)*strength*(1-s/(n-1))
        const on=(key,axis)=>curve(a[key][axis],b[key][axis],c[key][axis],d[key][axis],u)
        for(const [j,axis] of ['x','y','z'].entries()){
          const edge=on('tip',axis),inner=on('root',axis)
          position.array[9*i+j]=edge+.55*(edge-inner)
          position.array[9*i+3+j]=edge
          position.array[9*i+6+j]=inner
        }
        for(let j=0;j<3;j++)color.setXYZW(3*i+j,tone.r,tone.g,tone.b,j===1?Math.max(0,fade):0)
      }
      position.needsUpdate=color.needsUpdate=true
    }
  }
}

export function strikeTrails(scene){
  const ribbons=[ribbon(scene),ribbon(scene)]
  return {
    clear(){for(const r of ribbons)r.clear()},
    update(dt,pair){
      for(const [i,r] of ribbons.entries()){
        const f=pair[i],a=f?.attack
        if(!f){r.clear();continue}
        const u=a?a.age/a.duration:1,kick=a?.kind==='k'
        const swinging=a&&a.kind!=='f'&&u>.16&&u<(kick?.58:.55)
        r.update(dt,swinging?kick?f.targets.legs[limb(a)]:f.targets.arms[a.cross?1:0]:null,
          a?.special?'special':kick||a?.hook||a?.upper?'heavy':'plain')
      }
    }
  }
}

export function groundDust(scene,low){
  const count=low?12:26,seeds=[]
  for(let i=0;i<count;i++)seeds.push((i*2.39996)%(2*Math.PI),Math.sqrt((i+.5)/count),(i*.618)%1)
  const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const lens={value:360}
  const clouds=[0,1].map(()=>{
    const cloud=new T.Points(geometry,new T.ShaderMaterial({
      uniforms:{lens,age:{value:9},force:{value:1}},
      transparent:true,depthWrite:false,
      vertexShader:`uniform float age,force,lens;
        varying float alpha,shade;
        void main(){
          // Low and fast at first, then it hangs and thins out.
          float run=(.35+1.05*position.y*force)*(1.-exp(-4.6*age));
          float rise=(.05+.42*position.z*force)*(1.-exp(-2.4*age));
          vec4 eye=modelViewMatrix*vec4(sin(position.x)*run,.05+rise,cos(position.x)*run,1.);
          gl_Position=projectionMatrix*eye;
          float size=(.2+.34*position.z)*(.45+1.5*(1.-exp(-3.*age)));
          gl_PointSize=min(260.,size*.5*lens*projectionMatrix[1][1]/max(.3,-eye.z));
          alpha=.3*force*smoothstep(0.,.05,age)*(1.-smoothstep(.12+.3*position.z,.95,age));
          shade=.82+.18*position.z;
        }`,
      fragmentShader:`varying float alpha,shade;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float soft=alpha*pow(max(0.,1.-r),1.5);
          if(soft<.004)discard;
          gl_FragColor=vec4(vec3(.56,.49,.4)*shade,soft);
        }`
    }))
    cloud.onBeforeRender=renderer=>{lens.value=renderer.getRenderTarget()?.height??renderer.domElement.height}
    cloud.frustumCulled=false;cloud.visible=false;cloud.renderOrder=4
    scene.add(cloud)
    return cloud
  })
  let next=0
  return {
    puff(p,force=1){
      const cloud=clouds[next++%clouds.length]
      cloud.position.copy(p);cloud.visible=true
      cloud.material.uniforms.age.value=0
      cloud.material.uniforms.force.value=force
    },
    update(dt){
      for(const cloud of clouds)if(cloud.visible){
        const age=cloud.material.uniforms.age
        age.value+=dt
        cloud.visible=age.value<1
      }
    }
  }
}
