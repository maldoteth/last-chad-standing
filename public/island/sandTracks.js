import * as T from 'three'

// World metres and the same clock as swashHeight in the shore material.
export function swashHeight(x,z,time){
  const cycle=Math.sin(.107*x-.163*z+.68*time)
  const crest=.5+.5*Math.sin(time*1.43+.64*cycle+.31*Math.sin(.61*x+.45*z))
  return .012+(.193+.052*cycle)*crest*crest
}

// Short-lived sand depressions share the contact points used by the
// moving sole shadows. Each patch stays in world space after lift-off.
export function beachHeight(x,z,earth,land,onBeach){
  const r=x*x+z*z
  if(r<260*260||r>318*318)return null
  const y=earth(x,z)
  return y>=.055&&y<=2.2&&Math.abs(land(x,z)-y)<=.022&&onBeach(x,z)?y:null
}
export function sandTracks(scene,low,earth,land,onBeach){
  const limit=low?24:48
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:`
        varying vec2 sole;
        varying vec3 pressure;
        void main(){
          sole=position.xz;
          pressure=instanceColor;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 sole;
        varying vec3 pressure;
        void main(){
          vec2 p=sole;
          p.x*=pressure.z;
          float heel=length((p-vec2(.04,-.42))*vec2(2.31,2.77));
          float ball=length((p-vec2(-.04,.34))*vec2(1.81,2.19));
          float arch=length((p-vec2(.18,-.03))*vec2(3.21,1.94));
          float d=min(min(heel,ball),arch);
          d+=.047*sin(32.*p.x+sin(41.*p.y))+.038*sin(37.*p.y);
          float pad=1.-smoothstep(.72,1.13,d);
          float lip=smoothstep(.86,1.04,d)*(1.-smoothstep(1.04,1.24,d));
          float weight=mix(pressure.x,pressure.y,smoothstep(-.31,.27,p.y));
          vec3 sand=mix(vec3(.073,.041,.018),vec3(.69,.51,.29),lip);
          gl_FragColor=vec4(sand,(pad*.48+lip*.22)*weight);
        }`
    }),limit)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  const prints=Array.from({length:limit},()=>({matrix:new T.Matrix4(),life:0}))
  const contacts=new Map(),normal=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3()
  const color=new T.Color(),clamp=T.MathUtils.clamp
  let next=0
  return (time,dt,eye,fighters)=>{
    mesh.visible=false
    if(!fighters.length){
      if(contacts.size){
        contacts.clear()
        for(const print of prints)print.life=0
      }
      return
    }
    for(const f of fighters){
      if(f.down!=null||f.p.y>2.3||f.p.distanceToSquared(eye)>144)continue
      const feet=f.targets.feet
      for(let i=0;i<feet.length;i++){
        const foot=feet[i]
        if(!foot.valid)continue
        const {rear,front}=foot
        const x=(rear.x+front.x)*.5,z=(rear.z+front.z)*.5
        const y=beachHeight(x,z,earth,land,onBeach)
        if(y===null)continue
        const heel=1-T.MathUtils.smoothstep(rear.y-earth(rear.x,rear.z),.012,.059)
        const ball=1-T.MathUtils.smoothstep(front.y-earth(front.x,front.z),.012,.059)
        if(Math.max(heel,ball)<.18)continue
        let print=contacts.get(foot)
        if(print&&print.life>0&&print.foot===foot&&Math.hypot(print.x-x,print.z-z)<.117){
          print.heel=Math.max(print.heel,heel)
          print.ball=Math.max(print.ball,ball)
          continue
        }
        normal.set(earth(x-.09,z)-earth(x+.09,z),.18,earth(x,z-.09)-earth(x,z+.09)).normalize()
        if(normal.y<.89)continue
        forward.subVectors(front,rear).projectOnPlane(normal)
        const span=forward.length()
        if(span<.06||span>.36)continue
        side.crossVectors(normal,forward).normalize().multiplyScalar(.121)
        forward.setLength(clamp(span*.5+.082,.146,.204))
        print=prints[next]
        next=(next+1)%limit
        print.matrix.makeBasis(side,normal,forward).setPosition(x,y+.005,z)
        Object.assign(print,{x,y,z,heel,ball,foot,sign:i?1:-1,life:1})
        contacts.set(foot,print)
      }
    }
    mesh.count=0
    for(const print of prints){
      if(print.life<=0)continue
      const {x,y,z}=print
      // Match the swash phase in the shore material. A retreating
      // wave must not reveal a footprint it has already washed away.
      const wet=swashHeight(x,z,time)
      print.life-=dt*(wet>=y?3.7:.071)
      if(print.life<=0||(x-eye.x)**2+(z-eye.z)**2>400)continue
      const fade=T.MathUtils.smoothstep(print.life,0,.53)
      mesh.setMatrixAt(mesh.count,print.matrix)
      mesh.setColorAt(mesh.count++,color.setRGB(print.heel*fade,print.ball*fade,print.sign))
    }
    if(!mesh.count)return
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
    mesh.visible=true
  }
}
