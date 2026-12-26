import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {haze} from './lens.js'

// The steel cage round the ring at the gym: padded posts and rails, and wire
// that bulges and rattles when somebody is thrown into it.
const {sin,cos,tan,max,exp,PI}=Math
const reach=3.95,tall=1.9,half=reach*tan(PI/8),life=1.6
const faces=Array.from({length:8},(_,i)=>new T.Vector3(sin(i*PI/4),0,cos(i*PI/4)))

function tinted(g,hex){
  g=g.toNonIndexed()
  const c=new T.Color(hex),n=g.attributes.position.count,list=new Float32Array(n*3)
  for(let i=0;i<n;i++)c.toArray(list,i*3)
  g.setAttribute('color',new T.BufferAttribute(list,3))
  g.deleteAttribute('uv')
  return g
}
// One side of the frame and the post on its left.
function side(low){
  const round=low?8:14,black=0x14161a,red=0xa51622,list=[]
  const bar=(r,length,x,y,z,hex)=>list.push(tinted(new T.CylinderGeometry(r,r,length,round,1).rotateZ(PI/2).translate(x,y,z),hex))
  bar(.052,2*half-.1,0,tall,reach,red)
  bar(.034,2*half,0,.27,reach,red)
  list.push(tinted(new T.BoxGeometry(2*half,.24,.075).translate(0,.13,reach+.01),black))
  const [x,z]=[-half*1.01,reach*1.01]
  list.push(tinted(new T.CapsuleGeometry(.088,tall-.06,4,round).translate(x,tall/2+.06,z),black))
  for(const y of [.42,1.62])list.push(tinted(new T.CylinderGeometry(.092,.092,.07,round,1,true).translate(x,y,z),red))
  return mergeGeometries(list)
}
const wire={
  vertex:`uniform vec4 dents[3];
    uniform vec3 face;
    uniform float shiver,clock;
    varying vec2 vAt;
    varying float vRange;
    varying vec3 vPlace;
    void main(){
      vAt=position.xy;
      vec4 place=modelMatrix*vec4(position,1.);
      // It is tied to the frame all round and gives most in the middle.
      float free=smoothstep(.28,.62,position.y)*smoothstep(0.,.4,${(tall-.05).toFixed(2)}-position.y)*smoothstep(0.,.45,${half.toFixed(3)}-abs(position.x));
      float give=0.;
      for(int i=0;i<3;i++){
        vec3 away=place.xyz-dents[i].xyz;
        give+=dents[i].w*exp(-dot(away,away)*2.7);
      }
      give+=shiver*(sin(position.x*19.+position.y*13.+clock*88.)+sin(position.x*-11.+position.y*23.+clock*71.))*.009;
      place.xyz+=face*give*free;
      vPlace=place.xyz;
      vec4 eye=viewMatrix*place;
      vRange=-eye.z;
      gl_Position=projectionMatrix*eye;
    }`,
  fragment:`uniform sampler2D depths;
    uniform vec2 room;
    uniform float nearest,focus,cut;
    uniform vec3 face;
    varying vec2 vAt;
    varying float vRange;
    varying vec3 vPlace;
    void main(){
      // Whoever stands in front of it hides it.
      float solid=nearest/max(1e-5,1.-texture2D(depths,gl_FragCoord.xy*room).r);
      float seen=smoothstep(-.03,.02,solid-vRange)*cut;
      if(seen<.004)discard;
      // Two sets of wires, a hand's breadth of diamonds.
      vec2 g=vec2(vAt.x+vAt.y,vAt.x-vAt.y)*${(1/(Math.SQRT2*.052)).toFixed(3)};
      vec2 off=fract(g+.5)-.5,far=abs(off);
      // Pixels and the lens both soften it. The steel it adds up to stays the same.
      vec2 soft=fwidth(g)*.8+.17*abs(vRange-focus)/max(.6,focus);
      const float thick=.05;
      vec2 wide=max(vec2(thick),soft);
      vec2 veil=thick/wide*(1.-smoothstep(wide*.55,wide*1.45,far));
      veil=mix(veil,vec2(thick*2.),smoothstep(.3,.62,wide));
      float a=1.-(1.-veil.x)*(1.-veil.y);
      // Black coating with the sky along its upper edge.
      vec2 lit=.5+.5*clamp(off/max(vec2(thick),fwidth(g)*.6),-1.,1.);
      float sheen=(lit.x*veil.x+(1.-lit.y)*veil.y)/max(.001,veil.x+veil.y);
      vec3 view=normalize(cameraPosition-vPlace);
      float sun=max(0.,dot(normalize(vec3(-.52,.87,-.44)+view),vec3(0.,.8,0.)+face*sign(dot(view,face))*.6));
      vec3 c=mix(vec3(.018,.02,.024),vec3(.2,.215,.235),sheen*sheen)+vec3(1.,.93,.8)*pow(sun,24.)*sheen*.5;
      a*=seen;
      gl_FragColor=vec4(c*a,a);
    }`
}

export function cage(scene,low){
  const frame=new T.Group(),net=new T.Group(),dents=[0,1,2].map(()=>new T.Vector4()),hits=[]
  const shared={dents:{value:dents},shiver:{value:0},clock:{value:0},focus:{value:3},...haze.uniforms}
  frame.visible=net.visible=false
  scene.add(frame);haze.scene.add(net)
  const shape=side(low),mesh=new T.PlaneGeometry(2*half,tall-.25,low?16:36,low?12:24).translate(0,.25+(tall-.25)/2,reach)
  const panels=faces.map((face,i)=>{
    const gone={value:0},cut={value:1}
    const pad=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.05})
    pad.onBeforeCompile=s=>{
      s.uniforms.gone=gone
      s.fragmentShader='uniform float gone;\n'+s.fragmentShader.replace('#include <map_fragment>',
        'if(gone>0.&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))<gone)discard;')
    }
    const bars=new T.Mesh(shape,pad)
    bars.castShadow=bars.receiveShadow=true
    const links=new T.Mesh(mesh,new T.ShaderMaterial({
      transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      uniforms:{...shared,face:{value:face},cut},vertexShader:wire.vertex,fragmentShader:wire.fragment
    }))
    links.frustumCulled=false
    bars.rotation.y=links.rotation.y=i*PI/4
    frame.add(bars);net.add(links)
    return {face,gone,cut,links}
  })
  // What a falling body leans on. Same shape as the solid blocks elsewhere.
  const walls=faces.map(({x,z})=>({mesh:true,nx:x,nz:z,off:0}))
  const at=new T.Vector3()
  let on=false
  return {
    walls,reach,
    get on(){return on},
    // Built round this spot.
    raise(x,y,z){
      on=true
      at.set(x,y,z)
      for(const g of [frame,net]){g.position.copy(at);g.visible=true;g.updateMatrixWorld(true)}
      walls.forEach(w=>{w.off=w.nx*x+w.nz*z+reach})
      hits.length=0
    },
    lift(){on=frame.visible=net.visible=false},
    warm(){frame.visible=net.visible=true},
    // How far past the wire a round thing this wide would be. Under zero inside.
    past(p,pad){
      let most=-9
      for(const w of walls)most=max(most,w.nx*p.x+w.nz*p.z+pad-w.off)
      return most
    },
    // Nobody walks through it.
    keep(p,pad){
      for(const w of walls){
        const over=w.nx*p.x+w.nz*p.z+pad-w.off
        if(over>0){p.x-=w.nx*over;p.z-=w.nz*over}
      }
    },
    // Somebody lands in the wire here, this hard.
    hit(p,force){
      hits.unshift({p:p.clone(),force,age:0})
      hits.length=Math.min(hits.length,3)
    },
    update(dt,eye,focus,time){
      frame.visible=net.visible=on
      if(!on)return
      shared.focus.value=focus;shared.clock.value=time%60
      let shiver=0
      dents.forEach((d,i)=>{
        const h=hits[i]
        if(!h||(h.age+=dt)>life){d.w=0;return}
        // It gives and swings out while they hang in it.
        d.set(h.p.x,h.p.y,h.p.z,h.force*(h.age<.04?h.age/.04:1)*(.24*exp(-2.1*h.age)+.1*exp(-3.4*h.age)*cos(19*max(0,h.age-.04))))
        shiver+=h.force*exp(-4.2*h.age)
      })
      shared.shiver.value=Math.min(1.3,shiver)
      // The side the lens looks through gets out of the way.
      const x=eye.x-at.x,z=eye.z-at.z
      panels.forEach((q,i)=>{
        const near=k=>T.MathUtils.smoothstep(faces[k].x*x+faces[k].z*z-reach,-.75,-.1)
        q.cut.value=1-.93*near(i)
        q.gone.value=max(near(i),near((i+7)%8)*.999)
      })
    }
  }
}
