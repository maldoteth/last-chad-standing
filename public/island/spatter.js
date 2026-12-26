import * as T from 'three'

// Drops of blood and sweat and the sparks off a perfect block: small solid
// bodies that fly on their own arcs, stretch along their way and fall.
const kinds={
  blood:{size:[.0035,.012],life:[.5,1],pull:9.8,drag:.7,stretch:.16,cone:.62,look:0},
  sweat:{size:[.002,.0055],life:[.35,.7],pull:9.8,drag:1.6,stretch:.12,cone:.8,look:1},
  // Thrown up out of shallow water, light enough to hang for a moment.
  water:{size:[.002,.0095],life:[.45,1],pull:9.8,drag:.55,stretch:.2,cone:.5,look:1.3},
  spark:{size:[.0016,.0036],life:[.18,.5],pull:7,drag:2.2,stretch:.55,cone:1,look:2}
}
export function spatter(scene,low,light){
  const most=low?56:300
  const g=new T.InstancedBufferGeometry(),ball=new T.IcosahedronGeometry(1,low?0:1)
  g.setAttribute('position',ball.getAttribute('position'))
  const spot=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage)
  const pull=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('spot',spot);g.setAttribute('pull',pull)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{sun:light.sun,sunlight:light.sunlight,skylight:light.skylight},
    vertexShader:`attribute vec4 spot,pull;
      varying vec3 n,seen;
      flat varying float kind;
      void main(){
        kind=pull.w;
        float fast=length(pull.xyz);
        vec3 way=fast>.01?pull.xyz/fast:vec3(0.,1.,0.);
        // A tear: round in front, drawn out behind.
        float along=dot(position,way);
        vec3 p=position+way*along*(fast*(along<0.?1.35:.3));
        p-=(position-way*along)*(1.-1./sqrt(1.+fast))*(along<0.?1.:.55);
        n=normalize(position-way*along*min(.6,fast*.4));
        vec4 world=vec4(spot.xyz+p*spot.w,1.);
        seen=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`uniform vec3 sun,sunlight,skylight;
      varying vec3 n,seen;
      flat varying float kind;
      void main(){
        vec3 m=normalize(n),view=normalize(seen),bounce=reflect(-view,m);
        float glint=pow(max(0.,dot(bounce,normalize(sun))),40.)*4.,rim=pow(1.-clamp(dot(m,view),0.,1.),4.);
        vec3 c;
        if(kind>1.5)c=mix(vec3(7.,2.6,.55),vec3(9.,7.,4.4),fract(kind)*1.9);
        else if(kind>.5)c=skylight*(.35+.5*max(0.,bounce.y))+sunlight*glint*1.3+skylight*rim+step(1.2,kind)*skylight*(.55+.45*m.y);
        else c=vec3(.3,.006,.008)*(sunlight*max(0.,.3+.7*dot(m,normalize(sun)))+skylight*(.6+.4*m.y))+sunlight*glint+skylight*rim*.7;
        gl_FragColor=vec4(c,${low?.9:'2.'});
      }`
  }))
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=6
  scene.add(mesh)
  const live=[],side=new T.Vector3(),over=new T.Vector3(),between=(a,b)=>a+(b-a)*Math.random()
  return {
    throw(name,point,way,count,speed,floor){
      const kind=kinds[name]
      side.set(way.z,0,-way.x)
      if(side.lengthSq()<.001)side.set(1,0,0)
      side.normalize();over.crossVectors(side,way).normalize()
      for(let i=0;i<Math.round(count);i++){
        if(live.length>=most)live.shift()
        const a=Math.random()*2*Math.PI,wide=kind.cone*Math.sqrt(Math.random()),fast=speed*between(.35,1.15)
        const v=way.clone().normalize().addScaledVector(side,Math.cos(a)*wide).addScaledVector(over,Math.sin(a)*wide).multiplyScalar(fast)
        v.y+=.5
        live.push({kind,p:point.clone().addScaledVector(v,.012),v,size:kind.size[0]+(kind.size[1]-kind.size[0])*Math.random()**2.2,age:0,life:between(...kind.life),floor,tint:Math.random()*.49})
      }
    },
    warm(){g.instanceCount=1;mesh.visible=true},
    clear(){live.length=0;mesh.visible=false},
    update(dt,real){
      let n=0
      for(let i=live.length-1;i>=0;i--){
        const s=live[i],{kind}=s,step=s.age<.12?Math.max(dt,Math.min(real,.04)):dt
        s.age+=step
        s.v.y-=kind.pull*step;s.v.multiplyScalar(Math.exp(-kind.drag*step))
        s.p.addScaledVector(s.v,step)
        if(s.p.y<s.floor+.01){
          if(kind.look<2){live.splice(i,1);continue}
          // Sparks skip over the ground.
          s.p.y=s.floor+.01;s.v.y=Math.abs(s.v.y)*.4
        }
        if(s.age>s.life){live.splice(i,1);continue}
        const left=1-s.age/s.life,reach=Math.min(kind.look===2?2.4:1.1,s.v.length()*kind.stretch)/Math.max(.01,s.v.length())
        spot.setXYZW(n,s.p.x,s.p.y,s.p.z,s.size*Math.min(1,left*3))
        pull.setXYZW(n++,s.v.x*reach,s.v.y*reach,s.v.z*reach,kind.look+(kind.look===2?s.tint:0))
      }
      g.instanceCount=n;mesh.visible=n>0
      if(n)spot.needsUpdate=pull.needsUpdate=true
    }
  }
}
