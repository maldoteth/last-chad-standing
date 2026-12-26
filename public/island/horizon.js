import * as T from 'three'

// Keep cloud movement and sunlight on one plane above the summit.
// The low-angle bias limits stretching as rays approach the horizon.
export const cloudLayer=`
  uniform sampler2D field;
  uniform float wind;
  uniform vec3 cloudSun;
  float n(vec2 p){return texture2D(field,p/256.).r;}
  vec2 cloudSite(vec3 origin,vec3 direction){
    float reach=max(0.,1350.-origin.y)/(max(0.,direction.y)+.087);
    return (origin.xz+direction.xz*reach)*(3.3/1350.)+wind*vec2(.033,.008);
  }
  float cloud(vec2 p){
    return .49*n(p)+.27*n(2.13*p)+.14*n(4.42*p)+.07*n(9.3*p)+.03*n(19.*p);
  }
`

// The dome follows the camera. The ranges beyond the coast stay fixed
// in the world so the near peaks move across the far ones on a crossing.
export function horizon(scene,sun){
  const data=new Uint8Array(256*256)
  let seed=493
  for(let i=0;i<data.length;i++)data[i]=(seed=seed*16807%2147483647)%256
  const field=new T.DataTexture(data,256,256,T.RedFormat)
  field.wrapS=field.wrapT=T.RepeatWrapping
  field.minFilter=field.magFilter=T.LinearFilter
  field.needsUpdate=true
  const clock={value:0}
  const uniforms={dusk:{value:0},wind:clock,cloudSun:{value:sun},field:{value:field}}
  const sky=new T.Mesh(new T.SphereGeometry(1700,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`varying vec3 ray;
      uniform float dusk;
      ${cloudLayer}
      void main(){
        vec3 sun=cloudSun;
        vec3 rd=normalize(ray);
        float h=max(0.,rd.y),glare=max(0.,dot(sun,rd));
        vec3 sky=mix(vec3(.74,.88,.92),vec3(.048,.207,.45),pow(h,.42));
        // Gold low down on the sun's side, rose further round, blue overhead.
        vec3 warm=mix(mix(vec3(.72,.36,.36),vec3(1.3,.47,.11),pow(.5+.5*dot(normalize(sun.xz),normalize(rd.xz+1e-5)),2.)),
          vec3(.08,.13,.34),pow(h,.75));
        sky=mix(sky,warm,dusk);
        vec2 uv=cloudSite(cameraPosition,rd);
        float v=cloud(uv);
        float density=smoothstep(.46,.69,v)*smoothstep(.008,.16,h)
          *(1.-smoothstep(1100.,1350.,cameraPosition.y));
        float light=clamp(.54+3.*(v-cloud(uv+sun.xz*.31)),0.,1.);
        vec3 vapor=mix(vec3(.42,.52,.61),vec3(1.43,1.32,1.14),light);
        vapor=mix(vapor,mix(vec3(.36,.2,.3),vec3(1.45,.55,.2),light),dusk);
        sky=mix(sky,vapor,density);
        sky+=mix(vec3(1.,.81,.52),vec3(1.,.6,.26),dusk)*(mix(.37,.6,dusk)*pow(glare,9.)+1.7*pow(glare,320.)+10.*smoothstep(.99976,.99994,glare));
        vec3 air=mix(vec3(.34,.472,.516),vec3(.78,.43,.27),dusk);
        vec2 bearing=rd.xz/max(length(rd.xz),.0001);
        float along=dot(cameraPosition.xz,bearing);
        float across2=max(0.,dot(cameraPosition.xz,cameraPosition.xz)-along*along);
        float pitch=rd.y/max(length(rd.xz),.001);
        for(int i=0;i<3;i++){
          float j=float(i);
          float radius=16500.-4800.*j;
          float rangeM=max(1.,sqrt(max(0.,radius*radius-across2))-along);
          vec2 coast=(cameraPosition.xz+bearing*rangeM)*(8./radius);
          vec2 site=coast*(1.+.28*j)+j*9.;
          float relief=cloud(site);
          float detail=n(coast*42.)-.5;
          float peak=radius*((relief-.32)*(.39-.075*j)+.004+.005*detail);
          float ridge=(peak-cameraPosition.y)/rangeM;
          float edge=clamp(.65*fwidth(pitch-ridge),.0006,.009);
          vec3 mist=mix(vec3(.34,.47,.53),vec3(.106,.217,.252),j*.45);
          mist=mix(mist,mix(vec3(.62,.36,.29),vec3(.2,.14,.18),j*.45),dusk);
          float veil=1.-smoothstep(0.,.075,pitch+cameraPosition.y/rangeM);
          float slope=relief-cloud(site+sun.xz*.031);
          mist*=1.+clamp(slope*2.4,-.18,.19);
          mist=mix(mist,air,veil);
          sky=mix(sky,mist,1.-smoothstep(ridge-edge,ridge+edge,pitch));
        }
        sky=mix(air,sky,smoothstep(.0,.026,pitch+cameraPosition.y/16500.));
        gl_FragColor=vec4(sky,1.);
      }`
  }))
  sky.renderOrder=900
  sky.frustumCulled=false
  scene.add(sky)
  return {uniforms,update(t){clock.value=t}}
}
