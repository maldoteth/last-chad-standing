import * as T from 'three'

// The people who gather round a one on one. Ten figures share a texture
// and four poses: at ease, hands apart, hands together and arms up. Each
// copy keeps its own place, beat and nerve.
const V=T.Vector3
// Byte offset, vertices and indices of each figure in people.bin.
const figures=[
  [0,1086,4500],[65472,1073,4500],[130268,1060,4497],
  [194384,1111,4485],[261128,1039,4500],[324156,1087,4497],
  [389676,1137,4500],[457800,1125,4494],[525288,1082,4500],
  [590552,1035,4500]
]
// Fighters stay inside the first row.
export const ringSize=5.3
const rows=[[9.1,.95],[10,1.04]],room=13
const shared=`attribute vec3 apart,together,raised,turnApart,turnRaised;
attribute vec4 seat;
uniform vec3 mood,look,eye;
varying float aside;
float pick(float n){return fract(sin(seat.w*n)*4375.5);}
float clapping(){return smoothstep(pick(1.7)-.12,pick(1.7)+.12,mood.y);}
float cheering(){return smoothstep(pick(2.9)-.16,pick(2.9)+.16,mood.z);}
vec3 faced(vec3 p){
  float a=atan(look.x-seat.x,look.z-seat.z)+(pick(3.1)-.5)*.34;
  return vec3(p.x*cos(a)+p.z*sin(a),p.y,p.z*cos(a)-p.x*sin(a));
}
// Step out of the shot when standing on the lens or in its way.
float inTheWay(){
  vec2 at=seat.xz-eye.xz,line=look.xz-eye.xz;
  float t=dot(at,line)/max(.01,dot(line,line));
  float across=length(at-line*t);
  float blocking=step(0.,t)*step(t,.95)*(1.-smoothstep(1.1,1.7,across));
  return max(blocking,1.-smoothstep(1.5,2.5,length(at)));
}
vec3 stood(){
  float clap=clapping(),up=cheering(),time=mood.x;
  float beat=.5+.5*sin(time*(15.+5.*pick(5.3))+seat.w*40.);
  vec3 p=mix(position,mix(apart,together,beat),clap);
  p=mix(p,raised,up)*3.2767;
  float sway=sin(time*(1.1+.7*pick(7.1))+seat.w*30.);
  p.x+=.017*sway*p.y;
  p.z+=.03*p.y*clap*(.6+.4*sin(time*2.3+seat.w*9.));
  p.y+=.13*up*abs(sin(time*(5.4+1.6*pick(4.3))+seat.w*20.));
  p*=.95+.1*pick(6.7);
  return faced(p)+seat.xyz;
}
`

export function ringside(scene,{height,clear,low}){
  const uniforms={mood:{value:new V(0,.2,0)},look:{value:new V()},eye:{value:new V()}}
  const group=new T.Group(),people=[],centre=new V()
  group.visible=false
  scene.add(group)
  let loading=null,seated=null,clap=.2,roar=0,hold=0
  const fit=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\n'+shared)
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=faced(normalize(mix(mix(normal,turnApart,clapping()),turnRaised,cheering())+vec3(0.,.003,0.)));')
      .replace('#include <begin_vertex>','vec3 transformed=stood();aside=inTheWay();')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float aside;')
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if(aside>fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+.001)discard;`)
      // Opposed normals can cancel inside a folded sleeve. A single bad
      // pixel would spread into a block through the background blur.
      .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
        if(!(dot(normal,normal)>.5))normal=vec3(0.,0.,1.);`)
  }
  function load(){
    return loading??=Promise.all([
      fetch('/island/crowd/people.bin').then(r=>{
        if(!r.ok)throw new Error('The crowd is missing')
        return r.arrayBuffer()
      }),
      new T.TextureLoader().loadAsync('/island/crowd/people.webp')
    ]).then(([data,map])=>{
      map.flipY=false
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=4
      const skin=new T.MeshStandardMaterial({map,roughness:.88,alphaTest:.45,side:T.DoubleSide})
      const shade=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:.45,side:T.DoubleSide})
      skin.onBeforeCompile=shade.onBeforeCompile=fit
      for(const [at,count,length] of figures){
        const g=new T.InstancedBufferGeometry()
        const place=new T.InterleavedBuffer(new Int16Array(data,at,count*16),16)
        const turn=new T.InterleavedBuffer(new Int8Array(data,at+count*32,count*16),16)
        for(const [i,name] of ['position','apart','together','raised'].entries())
          g.setAttribute(name,new T.InterleavedBufferAttribute(place,3,i*4,true))
        for(const [i,name] of [[0,'normal'],[1,'turnApart'],[3,'turnRaised']])
          g.setAttribute(name,new T.InterleavedBufferAttribute(turn,3,i*4,true))
        g.setAttribute('uv',new T.BufferAttribute(new Uint16Array(data,at+count*48,count*2),2,true))
        g.setIndex(new T.BufferAttribute(new Uint16Array(data,at+count*52,length),1))
        g.setAttribute('seat',new T.InstancedBufferAttribute(new Float32Array(room*4),4))
        g.instanceCount=0
        const mesh=new T.Mesh(g,skin)
        mesh.customDepthMaterial=shade
        mesh.frustumCulled=false
        mesh.castShadow=!low;mesh.receiveShadow=true
        group.add(mesh)
        people.push(mesh)
      }
      if(seated)sit()
    }).catch(()=>{loading=null})
  }
  function sit(){
    // Give each place to the figure whose nearest twin is furthest off.
    const taken=people.map(()=>[])
    seated.forEach((seat,i)=>{
      let best=0,most=-1
      for(let k=0;k<people.length;k++){
        const n=(k+i*3)%people.length
        if(taken[n].length>=room)continue
        const apart=Math.min(99,...taken[n].map(s=>Math.hypot(s[0]-seat[0],s[2]-seat[2])))
        if(apart>most){most=apart;best=n}
      }
      if(most>=0)taken[best].push(seat)
    })
    people.forEach(({geometry:g},n)=>{
      taken[n].forEach((seat,i)=>g.attributes.seat.setXYZW(i,...seat))
      g.attributes.seat.needsUpdate=true
      g.instanceCount=taken[n].length
    })
  }
  return {
    load,
    get active(){return group.visible},
    // Fill the clear, level ground around a fight.
    gather(x,z){
      load()
      if(seated&&Math.hypot(centre.x-x,centre.z-z)<1.5){group.visible=true;return}
      centre.set(x,height(x,z),z)
      seated=[]
      const at=new V()
      for(const [row,[radius,gap]] of rows.entries()){
        if(low&&row)break
        const n=Math.floor(2*Math.PI*radius/gap)
        for(let i=0;i<n;i++){
          const seed=(Math.sin((i+1)*12.99+row*78.2+x)*43758.5)%1
          const a=(i+row*.5+.24*seed)/n*2*Math.PI,r=radius+.22*seed
          at.set(x+r*Math.sin(a),0,z+r*Math.cos(a))
          at.y=height(at.x,at.z)
          if(Math.abs(at.y-centre.y)<1.15&&clear(at))seated.push([at.x,at.y,at.z,Math.abs(seed)+.01])
        }
      }
      if(people.length)sit()
      clap=.2;roar=hold=0
      group.visible=true
    },
    leave(){group.visible=false},
    // Keep a fighter off the front row.
    contain(p,v){
      const x=p.x-centre.x,z=p.z-centre.z,d=Math.hypot(x,z)
      if(!group.visible||d<=ringSize)return
      p.x=centre.x+x/d*ringSize
      p.z=centre.z+z/d*ringSize
      const out=(v.x*x+v.z*z)/d
      if(out>0){v.x-=out*x/d;v.z-=out*z/d}
    },
    react(strength){
      clap=Math.min(1,Math.max(clap,.25+.75*strength))
      if(strength>.55)roar=Math.max(roar,strength)
      hold=Math.max(hold,strength>=1?3.4:.35*strength)
    },
    // Too close to the front row for a body to come down.
    near:p=>group.visible&&Math.hypot(p.x-centre.x,p.z-centre.z)>8,
    update(dt,time,focus,lens){
      if(!group.visible)return
      hold-=dt
      if(hold<0){
        clap+=(.2-clap)*(1-Math.exp(-dt*.7))
        roar*=Math.exp(-dt*2.2)
      }
      const {mood,look,eye}=uniforms,ease=1-Math.exp(-dt*9)
      mood.value.set(time,mood.value.y+(clap-mood.value.y)*ease,mood.value.z+(roar-mood.value.z)*ease)
      look.value.lerp(focus,1-Math.exp(-dt*3))
      eye.value.copy(lens)
    }
  }
}
