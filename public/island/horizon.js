import * as T from 'three'

// Two cloud layers pass over a distant broken ridgeline. The camera stays
// at the centre of the dome so the horizon is stable in every district.
export function horizon(scene,sun){
  const data=new Uint8Array(256*256)
  let seed=493
  for(let i=0;i<data.length;i++)data[i]=(seed=seed*16807%2147483647)%256
  const field=new T.DataTexture(data,256,256,T.RedFormat)
  field.wrapS=field.wrapT=T.RepeatWrapping
  field.minFilter=field.magFilter=T.LinearFilter
  field.needsUpdate=true
  const clock={value:0}
  const sky=new T.Mesh(new T.SphereGeometry(1700,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{wind:clock,sun:{value:sun},field:{value:field}},
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`varying vec3 ray;uniform sampler2D field;uniform vec3 sun;uniform float wind;
      float n(vec2 p){return texture2D(field,p/256.).r;}
      float cloud(vec2 p){
        return .49*n(p)+.27*n(2.13*p)+.14*n(4.42*p)+.07*n(9.3*p)+.03*n(19.*p);
      }
      void main(){
        vec3 rd=normalize(ray);
        float h=max(0.,rd.y),glare=max(0.,dot(sun,rd));
        vec3 sky=mix(vec3(.74,.88,.92),vec3(.048,.207,.45),pow(h,.42));
        vec2 uv=rd.xz*3.3/(h+.087)+wind*vec2(.033,.008);
        float v=cloud(uv);
        float density=smoothstep(.46,.69,v)*smoothstep(.008,.16,h);
        float light=clamp(.54+3.*(v-cloud(uv+sun.xz*.31)),0.,1.);
        vec3 vapor=mix(vec3(.42,.52,.61),vec3(1.43,1.32,1.14),light);
        sky=mix(sky,vapor,density);
        sky+=vec3(1.,.81,.52)*(.37*pow(glare,9.)+1.7*pow(glare,320.)+10.*smoothstep(.99976,.99994,glare));
        vec2 coast=normalize(rd.xz+vec2(.0001))*8.;
        for(int i=0;i<3;i++){
          float j=float(i);
          float v=cloud(coast*(1.+.28*j)+j*9.);
          float ridge=(v-.32)*(.39-.075*j)+.008*n(coast*42.);
          vec3 mist=mix(vec3(.34,.47,.53),vec3(.106,.217,.252),j*.45);
          float veil=1.-smoothstep(.0,.075,h);
          float slope=cloud(coast*(1.+.28*j)+j*9.+vec2(.024,-.016))-v;
          mist*=1.+clamp(slope*2.4,-.18,.19);
          mist=mix(mist,vec3(.34,.472,.516),veil);
          sky=mix(sky,mist,1.-smoothstep(ridge-.001,ridge+.001,h));
        }
        sky=mix(vec3(.34,.472,.516),sky,smoothstep(.0,.026,h));
        gl_FragColor=vec4(sky,1.);
      }`
  }))
  sky.renderOrder=900
  sky.frustumCulled=false
  scene.add(sky)
  return t=>{clock.value=t}
}
