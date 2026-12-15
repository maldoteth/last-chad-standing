import {shutter} from './shutter.js'
import * as T from 'three'

// One depth sample keeps foreground silhouettes sharp while distant scenery softens.
export function lens(renderer,camera,low){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),samples:low?0:2,
    type:!low&&renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  })
  if(!low){
    target.texture.generateMipmaps=true
    target.texture.minFilter=T.LinearMipmapLinearFilter
  }
  const quad=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  // Project the canopy pattern along the sunlight in world space, so it
  // stays on the ground as the camera circles a moving pair of fighters.
  const seed=new Uint8Array(128*128)
  let v=713
  for(let i=0;i<seed.length;i++){
    v=v*16807%2147483647
    seed[i]=v%256
  }
  const noise=new T.DataTexture(seed,128,128,T.RedFormat)
  noise.wrapS=noise.wrapT=T.RepeatWrapping
  noise.minFilter=noise.magFilter=T.LinearFilter
  noise.needsUpdate=true
  const exposure=shutter(camera)
  const uniforms={
    limbs:{value:exposure.segments},moving:{value:0},
    canopy:{value:noise},inverseViewProjection:{value:new T.Matrix4()},clock:{value:0},woods:{value:0},
    color:{value:target.texture},depthMap:{value:target.depthTexture},
    nearClip:{value:camera.near},focus:{value:2},pixel:{value:new T.Vector2()}
  }
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D color,depthMap;
      uniform float nearClip,focus;
      uniform vec2 pixel;
      uniform sampler2D canopy;
      uniform mat4 inverseViewProjection;
      uniform float clock,woods;
      struct Limb {vec3 joint;vec3 tip;vec4 motion;float radius;};
      uniform Limb limbs[2];
      uniform int moving;
      vec3 integrate(vec3 world,vec3 base,float z){
        vec2 velocity=vec2(0.);
        for(int i=0;i<2;i++){
          if(i>=moving)break;
          Limb limb=limbs[i];
          vec3 bone=limb.tip-limb.joint;
          float u=clamp(dot(world-limb.joint,bone)/max(.001,dot(bone,bone)),0.,1.35);
          float r=length(world-limb.joint-u*bone)/limb.radius;
          vec2 v=(1.-smoothstep(.55,1.15,r))*mix(limb.motion.xy,limb.motion.zw,min(1.,u));
          if(dot(v,v)>dot(velocity,velocity))velocity=v;
        }
        if(dot(velocity,velocity)<.000004)return base;
        vec3 sum=base*2.;
        float total=2.;
        for(int j=1;j<=5;j++){
          vec2 uv=vUv-velocity*(float(j)*.2);
          float sampleZ=nearClip/max(.00001,1.-texture2D(depthMap,uv).r);
          float w=(1.-float(j)*.125)*smoothstep(z-.23,z-.04,sampleZ);
          sum+=w*textureLod(color,uv,0.).rgb;
          total+=w;
        }
        return sum/total;
      }
      float distanceAt(vec2 uv){
        return nearClip/max(.00001,1.-texture2D(depthMap,uv).r);
      }
      // Opposing rays cancel the slope of a continuous surface.
      float cavity(float z){
        float radius=clamp(.19/z,.0015,.045);
        vec2 ray=vec2(.89,.45);
        float shade=0.;
        for(int i=0;i<${low?3:6};i++){
          vec2 offset=ray*vec2(pixel.x/pixel.y,1.)*radius*(.28+.23*float(i));
          float a=z-distanceAt(vUv+offset),b=z-distanceAt(vUv-offset);
          float gap=max(abs(a),abs(b));
          shade+=smoothstep(.012,.19,a+b)*(1.-smoothstep(.21,.66,gap));
          ray=mat2(.362,.932,-.932,.362)*ray;
        }
        return 1.-shade*${low?'.18':'.093'};
      }
      float pattern(vec2 uv){return texture2D(canopy,uv/128.).r;}
      void main(){
        float z=nearClip/max(.00001,1.-texture2D(depthMap,vUv).r);
        float blur=smoothstep(focus+.64,focus+7.,z);
        vec3 c=texture2D(color,vUv).rgb;
        if(blur>.03){
          float angle=0.;
          for(int i=0;i<${low?6:12};i++){
            angle+=2.39996;
            vec2 offset=vec2(cos(angle),sin(angle))*sqrt(float(i)+1.)*pixel*blur;
            c+=textureLod(color,vUv+offset,${low?'0.':'1.35*blur'}).rgb;
          }
          c/=${low?'7.':'13.'};
        }
        if(z<62.)c*=mix(cavity(z),1.,smoothstep(30.,62.,z));
        if(woods>.001||moving>0){
          float depth=texture2D(depthMap,vUv).r;
          vec4 point=inverseViewProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);
          vec3 world=point.xyz/point.w;
          if(moving>0&&z<5.5)c=integrate(world,c,z);
          if(woods>.001){
            vec2 uv=world.xz+world.y*vec2(.598,.506);
            uv+=.026*vec2(sin(clock*1.5+uv.y),cos(clock+uv.x));
            float shade=.47*pattern(uv*2.1)+.34*pattern(uv*7.)+.19*pattern(uv*19.);
            float sunlight=smoothstep(.51,.62,shade);
            vec3 shafts=mix(vec3(.56,.58,.6),vec3(2.28,2.21,2.06),sunlight);
            vec3 forest=mix(shafts,vec3(.38,.445,.411),smoothstep(4.,11.,z));
            c*=mix(vec3(1.),forest,woods);
          }
        }
        float luma=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(luma),c,1.09);
        vec2 edge=vUv-.5;
        c*=1.16-.91*dot(edge,edge);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  quad.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  const size=new T.Vector2()
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  return (scene,focus,time,menu,fighters=[],dt=0,warm=false)=>{
    camera.updateMatrixWorld()
    uniforms.moving.value=low||reduce.matches?0:exposure.sample(fighters,dt)
    uniforms.inverseViewProjection.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    uniforms.clock.value=time
    uniforms.woods.value=focus>100?0:(menu?.26:1)*(1-T.MathUtils.smoothstep(Math.hypot(camera.position.x+12,camera.position.z-20),6,17))
    renderer.getDrawingBufferSize(size)
    target.setSize(warm?160:size.x,warm?90:size.y)
    uniforms.pixel.value.set(size.y/size.x,1).multiplyScalar(low?.0022:.0029)
    uniforms.nearClip.value=camera.near
    uniforms.focus.value=focus
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    if(!warm)renderer.render(quad,flat)
  }
}
