import * as T from 'three'
import {limb,styles} from './styles.js'
import {grain} from './paint.js'

// What a fight leaves in the air: a streak behind a fast glove or boot,
// and the dust that a falling body beats out of the ground.
const samples=12,steps=4,rungs=(samples-1)*steps+1
// Brighter than white, so a streak still reads against a sunny lawn.
const tones={plain:new T.Color(1.15,1.25,1.35),heavy:new T.Color(1.6,1.42,1.12)}

// A brush stroke in the fighter's own colour, for signature moves. The bristles
// follow the length of the stroke, so they stay put while it dries up.
const brush=()=>new T.ShaderMaterial({
  uniforms:{hue:{value:new T.Color()}},side:T.DoubleSide,vertexColors:true,
  vertexShader:`varying vec4 mark;
    void main(){
      mark=color;
      // A hand's width further off, so it never draws over their own back.
      vec4 eye=modelViewMatrix*vec4(position,1.);
      eye.xyz*=1.+.13/max(.4,-eye.z);
      gl_Position=projectionMatrix*eye;
    }`,
  fragmentShader:`uniform vec3 hue;
    varying vec4 mark;
    ${grain}
    void main(){
      float across=1.-abs(2.*mark.g-1.);
      float bristle=.62*grain(vec2(mark.g*17.,mark.r*2.3))+.38*grain(vec2(mark.g*41.,mark.r*5.));
      if(mark.a*(.08+1.25*across)<bristle*.8+.08)discard;
      vec3 tone=.95*pow(hue,vec3(mix(2.,.8,bristle)));
      gl_FragColor=vec4(mix(tone,vec3(1.7,1.6,1.45),.7*smoothstep(.7,1.,mark.a)*smoothstep(.55,.95,across)*smoothstep(.25,.6,bristle)),1.);
    }`
})
function ribbon(scene,paint){
  const geometry=new T.BufferGeometry(),index=[]
  const position=new T.BufferAttribute(new Float32Array(rungs*9),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(rungs*12),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  for(let i=0;i<rungs-1;i++)for(const q of [3*i,3*i+1])index.push(q,q+1,q+3,q+1,q+4,q+3)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,paint?brush():new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,fog:false}))
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5
  scene.add(mesh)
  // Newest first: the tip, a point just up the limb, and an age. The band
  // is brightest along the tip's path and fades out on both sides.
  const trail=[],tip=new T.Vector3(),root=new T.Vector3(),life=paint?.34:.2
  let tone=tones.plain,strength=0
  const curve=(a,b,c,d,u)=>.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u*u*u)
  return {
    clear(){trail.length=0;mesh.visible=false},
    update(dt,limb,kind,hue){
      for(const t of trail)t.age+=dt
      while(trail.length&&trail[trail.length-1].age>life)trail.pop()
      if(limb&&dt>0){
        limb[2].getWorldPosition(tip)
        limb[1].getWorldPosition(root).lerp(tip,.7)
        const last=trail[0]
        // A new swing starts its own streak.
        if(last&&last.tip.distanceTo(tip)>1.3)trail.length=0
        const speed=trail[0]?trail[0].tip.distanceTo(tip)/dt:0
        if(paint)mesh.material.uniforms.hue.value.copy(hue)
        else{tone=tones[kind];strength=kind==='heavy'?.3:.2}
        trail.unshift({tip:tip.clone(),root:root.clone(),age:0,run:(trail[0]?.run??0)+speed*dt,power:T.MathUtils.smoothstep(speed,3.2,8.5)})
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
          position.array[9*i+j]=edge+(paint?.95:.55)*(edge-inner)
          position.array[9*i+3+j]=paint?edge-.25*(edge-inner):edge
          position.array[9*i+6+j]=paint?inner-.45*(edge-inner):inner
        }
        if(paint){
          // Leave the glove itself clean: the stroke starts just behind it.
          const age=b.age+(c.age-b.age)*u,wet=(b.power+(c.power-b.power)*u)*T.MathUtils.smoothstep(age,0,.03)*(1-(age/life)**1.6)*(1-.8*(s/(n-1))**1.4)
          for(let j=0;j<3;j++)color.setXYZW(3*i+j,b.run+(c.run-b.run)*u,j/2,0,Math.max(0,wet))
        }else for(let j=0;j<3;j++)color.setXYZW(3*i+j,tone.r,tone.g,tone.b,j===1?Math.max(0,fade):0)
      }
      position.needsUpdate=color.needsUpdate=true
    }
  }
}

export function strikeTrails(scene){
  const ribbons=[ribbon(scene),ribbon(scene)],strokes=[ribbon(scene,true),ribbon(scene,true)]
  return {
    clear(){for(const r of [...ribbons,...strokes])r.clear()},
    update(dt,pair){
      for(const [i,r] of ribbons.entries()){
        const f=pair[i],a=f?.attack
        if(!f){r.clear();strokes[i].clear();continue}
        const u=a?a.age/a.duration:1,kick=a?.kind==='k'
        const swinging=a&&a.kind!=='f'&&u>.16&&u<(kick?.58:.55)
        const moving=swinging?kick?f.targets.legs[limb(a)]:f.targets.arms[a.cross?1:0]:null
        const signed=a?.special||a?.rush||a?.air
        r.update(dt,signed?null:moving,kick||a?.hook||a?.upper?'heavy':'plain')
        strokes[i].update(dt,signed?moving:null,'signed',styles[f.id].hue)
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

// Torn turf, sand or grit thrown up when a body or a hard step digs in. Each
// piece flies on its own arc, lies where it lands and shrinks away.
const soils={
  turf:{blade:[.2,.34,.055],clod:[.11,.072,.038],share:.62},
  sand:{blade:[.62,.5,.33],clod:[.5,.39,.25],share:.12},
  ash:{blade:[.1,.09,.085],clod:[.065,.058,.055],share:.1},
  grit:{blade:[.34,.31,.27],clod:[.24,.215,.185],share:.05}
}
export function torn(scene,low){
  const count=low?34:84,last=1.5
  const shape=new T.OctahedronGeometry(1,0)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',shape.getAttribute('position'))
  g.setAttribute('normal',shape.getAttribute('normal'))
  const seeds=[]
  for(let i=0;i<count;i++)seeds.push((i*2.39996)%(2*Math.PI),(i*.618034)%1,(i*.754878)%1,(i*.569840)%1)
  g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seeds),4))
  const pools=[0,1,2].map(()=>{
    const mesh=new T.Mesh(g.clone(),new T.ShaderMaterial({
      uniforms:{age:{value:9},force:{value:1},push:{value:new T.Vector2()},turn:{value:0},share:{value:.5},
        blade:{value:new T.Color()},clod:{value:new T.Color()}},
      vertexShader:`attribute vec4 seed;
        uniform float age,force,turn,share;
        uniform vec2 push;
        uniform vec3 blade,clod;
        varying vec3 tone;
        vec3 spin(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}
        void main(){
          float leaf=step(seed.w,share),angle=seed.x+turn;
          vec2 out2=vec2(sin(angle),cos(angle))*(.5+2.3*seed.y)*force+push*(.35+.65*seed.z);
          float up=(1.1+3.1*seed.z*(1.2-.5*seed.y))*sqrt(force);
          // Blades catch the air and drift down, clods drop like stones.
          float pull=mix(9.8,5.2,leaf),drag=mix(.5,2.6,leaf);
          float t=min(age,2.*up/pull);
          vec3 at=vec3(out2.x,0.,out2.y)*(1.-exp(-drag*t))/drag;
          at.y=.02+up*t-.5*pull*t*t;
          vec3 size=mix(vec3(.017,.012,.015)*(.6+1.5*fract(seed.w*7.3)),
            vec3(.0045,.05,.0016)*(.7+.9*fract(seed.w*5.1)),leaf);
          size*=smoothstep(0.,.03,age)*(1.-smoothstep(${(last-.4).toFixed(2)},${last.toFixed(2)},age));
          vec3 axis=normalize(vec3(sin(seed.x*3.1),.4*cos(seed.x*5.3),cos(seed.x*2.3)));
          float roll=seed.x*4.+(9.+17.*seed.y)*t;
          vec3 n=normalize(spin(normal/max(size,vec3(.0001)),axis,roll));
          float sun=max(0.,dot(n,normalize(vec3(.58,.62,-.5))));
          tone=mix(clod,blade,leaf)*(.5+.75*sun+.18*n.y)*(.75+.5*fract(seed.w*3.7));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(at+spin(position*size,axis,roll),1.);
        }`,
      fragmentShader:`varying vec3 tone;
        void main(){gl_FragColor=vec4(tone,1.);}`
    }))
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=6
    scene.add(mesh)
    return mesh
  })
  let next=0
  return {
    burst(p,force,kind,travel){
      const mesh=pools[next++%pools.length],u=mesh.material.uniforms,soil=soils[kind]??soils.grit
      mesh.position.copy(p);mesh.visible=true
      mesh.geometry.instanceCount=Math.round(count*Math.min(1,.25+.75*force))
      u.age.value=0;u.force.value=Math.min(1.15,.45+.6*force);u.turn.value=Math.random()*6.3;u.share.value=soil.share
      u.push.value.set(travel?.x??0,travel?.z??0).clampLength(0,1.6)
      u.blade.value.setRGB(...soil.blade);u.clod.value.setRGB(...soil.clod)
    },
    clear(){for(const mesh of pools)mesh.visible=false},
    update(dt){
      for(const mesh of pools)if(mesh.visible){
        const age=mesh.material.uniforms.age
        age.value+=dt
        mesh.visible=age.value<last
      }
    }
  }
}
