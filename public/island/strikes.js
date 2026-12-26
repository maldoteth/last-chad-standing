import * as T from 'three'
import {limb,styles} from './styles.js'

// Bristles for the brush strokes.
const grain=`float speck(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453);}
float grain(vec2 p){
  vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);
  return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y);
}`

// What a fight leaves in the air: a drawn stroke behind a fast glove or boot,
// and the turf that a falling body tears out of the ground.
const samples=12,steps=4,rungs=(samples-1)*steps+1,life=.3
const plain=new T.Color(1.5,1.02,.42)

// The bristles follow the length of the stroke, so they stay put while it
// dries up. Gold for a plain strike, the fighter's own colour for a signature.
const brush=low=>new T.ShaderMaterial({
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
      float bristle=.55*grain(vec2(mark.g*19.,mark.r*1.7))+.45*grain(vec2(mark.g*43.,mark.r*3.4));
      float wet=mark.a*(.1+1.25*across)-bristle*.8-.08;
      if(wet<0.)discard;
      // Flat steps like the rest of the drawn effects: outline, body, light.
      vec3 tone=hue*mix(.42,1.,step(.36,bristle));
      tone=mix(tone,vec3(1.9,1.75,1.45),step(.62,mark.a)*step(.5,across)*step(.3,bristle));
      gl_FragColor=vec4(mix(hue*.07,tone,step(.035,wet)),${low?.9:'2.'});
    }`
})
function ribbon(scene,low){
  const geometry=new T.BufferGeometry(),index=[]
  const position=new T.BufferAttribute(new Float32Array(rungs*9),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(rungs*12),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  for(let i=0;i<rungs-1;i++)for(const q of [3*i,3*i+1])index.push(q,q+1,q+3,q+1,q+4,q+3)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,brush(low))
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=5
  scene.add(mesh)
  // Newest first: the tip, a point just up the limb, and an age.
  const trail=[],tip=new T.Vector3(),root=new T.Vector3()
  const curve=(a,b,c,d,u)=>.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u*u*u)
  return {
    warm(){mesh.visible=true},
    clear(){trail.length=0;mesh.visible=false},
    update(dt,limb,hue,width,real){
      // Slow motion must not leave a finished stroke hanging in the air.
      for(const t of trail)t.age+=limb||!dt?dt:Math.max(dt,Math.min(real,.04))
      while(trail.length&&trail[trail.length-1].age>life)trail.pop()
      if(limb&&dt>0){
        limb[2].getWorldPosition(tip)
        limb[1].getWorldPosition(root).lerp(tip,1-.3*width)
        const last=trail[0]
        // A new swing starts its own streak.
        if(last&&last.tip.distanceTo(tip)>1.3)trail.length=0
        const speed=trail[0]?trail[0].tip.distanceTo(tip)/dt:0
        mesh.material.uniforms.hue.value.copy(hue)
        trail.unshift({tip:tip.clone(),root:root.clone(),age:0,run:(trail[0]?.run??0)+speed*dt,power:T.MathUtils.smoothstep(speed,3.2,8.5)})
        if(trail.length>samples)trail.pop()
      }
      mesh.visible=trail.length>2
      if(!mesh.visible)return
      const n=trail.length,at=k=>trail[Math.max(0,Math.min(n-1,k))]
      for(let i=0;i<rungs;i++){
        const s=Math.min(n-1,i/steps),k=Math.min(n-2,Math.floor(s)),u=s-k
        const [a,b,c,d]=[at(k-1),at(k),at(k+1),at(k+2)]
        const on=(key,axis)=>curve(a[key][axis],b[key][axis],c[key][axis],d[key][axis],u)
        for(const [j,axis] of ['x','y','z'].entries()){
          const edge=on('tip',axis),inner=on('root',axis)
          position.array[9*i+j]=edge+.95*(edge-inner)
          position.array[9*i+3+j]=edge-.25*(edge-inner)
          position.array[9*i+6+j]=inner-.45*(edge-inner)
        }
        // Leave the glove itself clean: the stroke starts just behind it.
        const age=b.age+(c.age-b.age)*u,wet=(b.power+(c.power-b.power)*u)*T.MathUtils.smoothstep(age,0,.03)*T.MathUtils.smoothstep(s,0,1.8)*(1-(age/life)**1.6)*(1-.8*(s/(n-1))**1.4)
        for(let j=0;j<3;j++)color.setXYZW(3*i+j,b.run+(c.run-b.run)*u,j/2,0,Math.max(0,wet))
      }
      position.needsUpdate=color.needsUpdate=true
    }
  }
}

export function strikeTrails(scene,low){
  const ribbons=[ribbon(scene,low),ribbon(scene,low)]
  return {
    warm(){for(const r of ribbons)r.warm()},
    clear(){for(const r of ribbons)r.clear()},
    update(dt,pair,real){
      for(const [i,r] of ribbons.entries()){
        const f=pair[i],a=f?.attack
        if(!f){r.clear();continue}
        const u=a?a.age/a.duration:1,kick=a?.kind==='k'
        const swinging=a&&a.kind!=='f'&&u>.16&&u<(kick?.58:.55)
        const moving=swinging?kick?f.targets.legs[limb(a)]:f.targets.arms[a.cross?1:0]:null
        const signed=a?.special||a?.rush||a?.air
        r.update(dt,moving,signed?styles[f.id].hue:plain,signed?1:kick||a?.hook||a?.upper?.8:.55,real)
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
    warm(){for(const mesh of pools)mesh.visible=true},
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
