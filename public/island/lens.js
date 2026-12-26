import {shutter} from './shutter.js'
import {reflectionRange} from './waterOptics.js'
import {poolLevel} from './pools.js'
import {cloudLayer} from './horizon.js'
import {ridgeX,ridgeZ} from './scale.js'
import {fallMotion,lips,lavaHeight,lavaWidth} from './magma.js'
import {shallowWater,shallows} from './shallows.js'
import * as T from 'three'

// How wide the lens opens. A one on one throws the crowd further out of focus.
export const iris={value:1}
// Where a special starts, and how far the scenery around it dims.
export const spotlight={value:new T.Vector3()}
// The biggest blows: where they land on screen, how far the scenery drops away
// behind the two bodies, and how old the pressure wave is. The flare is a light
// at the point of contact, with its reach in w. A signature move tints both.
export const burst={value:new T.Vector4(),rush:{value:0},wave:{value:0},hue:{value:new T.Vector4()}}
export const blaze={value:0}
// How white the struck body burns, for a picture or two.
export const sear={value:0}
// The joints of the arm or leg that landed the blow.
export const weapon={value:[new T.Vector3(),new T.Vector3(),new T.Vector3()]}
export const flare={value:new T.Vector4()}
export const bodies={value:[new T.Vector4(),new T.Vector4()]}
// Smoke and spray are drawn on a sheet of their own, against the depth of
// the finished scene, and laid over it once the background is out of focus.
export const haze={scene:new T.Scene(),uniforms:{depths:{value:null},room:{value:new T.Vector2()},nearest:{value:.06}}}
// What is under the skin, on another sheet. Its alpha says how much of the
// body gives way to it.
export const bare={scene:new T.Scene(),amount:{value:0},uniforms:{depths:haze.uniforms.depths,room:{value:new T.Vector2()},nearest:haze.uniforms.nearest}}

// One depth sample keeps foreground silhouettes sharp while distant scenery softens.
export function lens(renderer,camera,low,weather){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),samples:low?0:4,
    type:!low&&renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  })
  if(!low){
    target.texture.generateMipmaps=true
    target.texture.minFilter=T.LinearMipmapLinearFilter
  }
  const mist=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false,generateMipmaps:!low,minFilter:low?T.LinearFilter:T.LinearMipmapLinearFilter,
    type:renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')?T.HalfFloatType:T.UnsignedByteType
  })
  haze.uniforms.depths.value=target.depthTexture
  const inside=new T.WebGLRenderTarget(1,1,{samples:low?0:4,type:mist.texture.type})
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
  // Keep the shoulder's trail off the cheek. Follow the two nearest
  // heads, including a stationary defender outside the shutter pass.
  const faces=Array.from({length:2},()=>({
    pivot:new T.Vector3(),up:new T.Vector3(),forward:new T.Vector3(),scale:1
  }))
  const headFrame=new T.Quaternion()
  function sampleFaces(fighters){
    let first=null,second=null,a=25,b=25
    for(const f of fighters){
      const d=f.p.distanceToSquared(camera.position)
      if(d<a){second=first;b=a;first=f;a=d}
      else if(d<b){second=f;b=d}
    }
    let count=0
    for(const actor of [first,second]){
      if(!actor)continue
      const {head,browAxis,noseAxis,headHeight}=actor.targets
      const face=faces[count++]
      head.getWorldPosition(face.pivot)
      head.getWorldQuaternion(headFrame)
      if(browAxis&&noseAxis){
        face.up.copy(browAxis).applyQuaternion(headFrame)
        face.forward.copy(noseAxis).applyQuaternion(headFrame)
      }else{
        face.up.set(0,1,0)
        face.forward.set(0,0,1).applyQuaternion(actor.root.quaternion)
      }
      face.scale=T.MathUtils.clamp((headHeight??1.61)/1.61,.83,1.22)
    }
    return count
  }
  const sweepBounds=exposure.segments.map(()=>new T.Vector4())
  const projected=new T.Vector3()
  // Project once per pose. Each endpoint carries UV, reciprocal depth
  // and a conservative screen radius in fractions of the frame height.
  function boundSweep(count){
    for(let i=0;i<count;i++){
      const {socket,socketMotion,socketUV,joint,tip,toe,motion,toeMotion,radius,jointUV,tipUV,toeUV}=exposure.segments[i]
      const rect=sweepBounds[i].set(1,1,0,0)
      const extent=radius*1.48
      for(const point of [socket,joint,tip,toe]){
        projected.copy(point).applyMatrix4(camera.matrixWorldInverse)
        const depth=-projected.z
        const endpoint=point===socket?socketUV:point===joint?jointUV:point===tip?tipUV:toeUV
        endpoint.set(0,0,0,0)
        if(depth<extent+.04||depth>6.4)continue
        projected.applyMatrix4(camera.projectionMatrix)
        const x=projected.x*.5+.5,y=projected.y*.5+.5
        const vx=point===socket?socketMotion.x:point===joint?motion.x:point===tip?motion.z:toeMotion.x
        const vy=point===socket?socketMotion.y:point===joint?motion.y:point===tip?motion.w:toeMotion.y
        const scale=.5*extent/(depth-extent)
        const w=scale*(camera.projectionMatrix.elements[0]+Math.abs(projected.x))
        const h=scale*(camera.projectionMatrix.elements[5]+Math.abs(projected.y))
        endpoint.set(x,y,1/depth,Math.max(h,w*camera.aspect))
        rect.x=Math.min(rect.x,x-w,x-vx-w)
        rect.y=Math.min(rect.y,y-h,y-vy-h)
        rect.z=Math.max(rect.z,x+w,x-vx+w)
        rect.w=Math.max(rect.w,y+h,y-vy+h)
      }
    }
  }
  const uniforms={
    ...weather.uniforms,
    faces:{value:faces},faceCount:{value:0},
    ashBasin:{value:new T.Vector4()},ashStrength:{value:0},heatMotion:{value:0},
    fallMouths:{value:lips.map(([a,w,h])=>new T.Vector4(Math.sin(a),Math.cos(a),w,h))},
    limbs:{value:exposure.segments},moving:{value:0},sweepBounds:{value:sweepBounds},
    eyePosition:{value:camera.position},canopy:{value:noise},inverseViewProjection:{value:new T.Matrix4()},clock:{value:0},
    color:{value:target.texture},depthMap:{value:target.depthTexture},
    seaProjection:{value:new T.Matrix4()},farClip:{value:camera.far},
    nearClip:{value:camera.near},focus:{value:2},iris,spotlight,burst,blaze,sear,weapon,flare,bodies,...shallows,rush:burst.rush,wave:burst.wave,hue:burst.hue,mist:{value:mist.texture},misty:{value:0},inside:{value:inside.texture},bared:bare.amount,pixel:{value:new T.Vector2()}
  }
  const material=new T.ShaderMaterial({
    defines:low?{}:{LIGHT_SCATTER:1},uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    toneMapped:false,
    fragmentShader:`varying vec2 vUv;
      #include <tonemapping_pars_fragment>
      ${reflectionRange}
      ${cloudLayer}
      uniform sampler2D color,depthMap,mist;
      uniform float misty,bared;
      uniform sampler2D inside;
      uniform float nearClip,focus,iris;
      uniform vec3 spotlight;
      uniform vec4 burst;
      uniform vec4 hue;
      uniform vec4 bodies[2];
      uniform vec4 flare;
      uniform float blaze,sear,rush,wave;
      uniform vec3 weapon[3];
      uniform vec2 pixel;
      uniform sampler2D canopy;
      uniform vec3 eyePosition;
      uniform mat4 inverseViewProjection;
      uniform mat4 seaProjection;
      uniform float farClip;
      uniform float clock;
      uniform vec4 ashBasin;
      uniform float ashStrength,heatMotion;
      uniform vec4 fallMouths[${lips.length}];
      ${fallMotion}
      struct Limb {
        vec3 socket;vec3 socketMotion;vec4 socketUV;
        vec3 joint;vec3 tip;vec4 motion;float radius;vec3 toe;vec3 toeMotion;
        vec4 jointUV;vec4 tipUV;vec4 toeUV;
      };
      uniform Limb limbs[2];
      uniform vec4 sweepBounds[2];
      uniform int moving;
      struct FaceFrame {vec3 pivot;vec3 up;vec3 forward;float scale;};
      uniform FaceFrame faces[2];
      uniform int faceCount;
      float faceReceiver(vec3 point,FaceFrame face){
        vec3 local=(point-face.pivot)/face.scale;
        float front=dot(local,face.forward);
        float rise=dot(local,face.up);
        float side=dot(local,cross(face.up,face.forward));
        vec3 q=vec3(side/.139,(rise-.066)/.182,(front-.081)/.112);
        return (1.-smoothstep(.42,1.22,dot(q,q)))*smoothstep(-.032,.048,front);
      }
      // Fit the middle of the exposure in screen space, then recover
      // the position along the bone in 3D. A hook aimed into the lens
      // can put the wrist considerably closer than the elbow.
      vec3 sweepLine(vec4 a,vec4 b,vec2 va,vec2 vb){
        if(min(a.z,b.z)<=0.)return vec3(0.,0.,4.);
        vec2 aspect=vec2(pixel.y/pixel.x,1.);
        vec2 p=(vUv-a.xy+.5*va)*aspect;
        vec2 axis=(b.xy-a.xy+.5*(va-vb))*aspect;
        float u=clamp(dot(p,axis)/max(.000001,dot(axis,axis)),0.,1.);
        float t=u*b.z/mix(a.z,b.z,u);
        vec2 speed=mix(va,vb,t);
        float edge=mix(a.w,b.w,u)+.5*length(speed*aspect);
        return vec3(speed,length(p-u*axis)/max(.0001,edge));
      }
      // Measure the upper arm or thigh in the posed frame. Taper
      // coverage into the socket so the shoulder cannot drag a cheek
      // or the chest along with it when the guard closes.
      vec2 upperGap(Limb limb,vec3 world){
        vec3 axis=limb.joint-limb.socket;
        vec3 offset=world-limb.socket;
        float u=clamp(dot(offset,axis)/max(.001,dot(axis,axis)),0.,1.);
        float radius=limb.radius*mix(1.02,.81,u);
        float gap=length(offset-u*axis)/radius;
        if(gap<1.15&&faceCount>0){
          float face=faceReceiver(world,faces[0]);
          if(faceCount>1)face=max(face,faceReceiver(world,faces[1]));
          gap+=1.15*face;
        }
        return vec2(u,gap+1.16*(1.-smoothstep(.07,.38,u)));
      }
      // Shift the exposure samples from pixel to pixel. Evenly spaced
      // copies of a fist read as a stack of outlines.
      const int exposures=14;
      float grain(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
      // Reconstruct previous coverage on the trailing side of the
      // silhouette. A depth match alone could pick up a nearby face.
      vec3 sweepTip(vec3 base,float z){
        for(int i=0;i<2;i++){
          if(i>=moving)break;
          vec4 rect=sweepBounds[i];
          if(any(lessThan(vUv,rect.xy))||any(greaterThan(vUv,rect.zw)))continue;
          Limb limb=limbs[i];
          vec3 foot=limb.toe-limb.tip;
          float span2=dot(foot,foot);
          vec3 shaft=sweepLine(limb.jointUV,limb.tipUV,limb.motion.xy,limb.motion.zw);
          vec3 endPart=sweepLine(limb.tipUV,limb.toeUV,limb.motion.zw,limb.toeMotion.xy);
          vec3 upper=sweepLine(limb.socketUV,limb.jointUV,limb.socketMotion.xy,limb.motion.xy);
          if(min(upper.z,min(shaft.z,endPart.z))>1.)continue;
          vec2 speed=mix(shaft.xy,endPart.xy,smoothstep(-.12,.12,shaft.z-endPart.z));
          speed=mix(speed,upper.xy,smoothstep(-.12,.12,min(shaft.z,endPart.z)-upper.z));
          vec3 bone=limb.joint-limb.tip;
          float bone2=max(.001,dot(bone,bone));
          float strength=smoothstep(.004,.018,length(speed));
          if(strength<=0.)continue;
          vec3 sum=vec3(0.);
          float coverage=0.;
          float start=grain();
          for(int k=0;k<exposures;k++){
            float age=(float(k)+start)*.95/float(exposures);
            vec2 uv=vUv+speed*age;
            if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
            float raw=textureLod(depthMap,uv,0.).r;
            float depth=nearClip/max(.00001,1.-raw);
            if(depth+.045>=z||depth>5.8)continue;
            vec4 hit=inverseViewProjection*vec4(uv*2.-1.,raw*2.-1.,1.);
            vec3 delta=hit.xyz/hit.w-limb.tip;
            float t=clamp(dot(delta,foot)/max(.001,span2),0.,1.24);
            float along=clamp(dot(delta,bone)/bone2,0.,1.);
            float shaftGap=length(delta-along*bone)/limb.radius;
            float endGap=length(delta-t*foot)/mix(.136,.09,min(t,1.));
            float upperDistance=upperGap(limb,delta+limb.tip).y;
            float mask=1.-smoothstep(.66,1.1,min(upperDistance,min(shaftGap,endGap)));
            float weight=mask*(1.-age)*smoothstep(.045,.23,z-depth);
            sum+=textureLod(color,uv,0.).rgb*weight;
            coverage+=weight;
          }
          base+=strength*.95/float(exposures)*(sum-coverage*base);
        }
        return base;
      }
      vec3 integrate(vec3 world,vec3 base,float z){
        vec2 velocity=vec2(0.);
        for(int i=0;i<2;i++){
          if(i>=moving)break;
          Limb limb=limbs[i];
          vec3 bone=limb.tip-limb.joint;
          vec3 foot=limb.toe-limb.tip;
          float lengthSqFoot=dot(foot,foot);
          float u=clamp(dot(world-limb.joint,bone)/max(.001,dot(bone,bone)),0.,lengthSqFoot>.001?1.:1.35);
          float r=length(world-limb.joint-u*bone)/limb.radius;
          vec2 v=mix(limb.motion.xy,limb.motion.zw,min(1.,u));
          if(lengthSqFoot>.001){
            float along=clamp(dot(world-limb.tip,foot)/lengthSqFoot,0.,1.24);
            float boot=length(world-limb.tip-along*foot)/mix(.136,.09,min(1.,along));
            float blend=smoothstep(-.12,.12,r-boot);
            v=mix(v,mix(limb.motion.zw,limb.toeMotion.xy,min(1.,along)),blend);
            r=min(r,boot);
          }
          vec2 upper=upperGap(limb,world);
          vec2 armSpeed=mix(limb.socketMotion.xy,limb.motion.xy,upper.x);
          v=mix(v,armSpeed,smoothstep(-.12,.12,r-upper.y));
          r=min(r,upper.y);
          v*=1.-smoothstep(.55,1.15,r);
          if(dot(v,v)>dot(velocity,velocity))velocity=v;
        }
        if(dot(velocity,velocity)<.000004)return base;
        vec3 sum=base*5.;
        float total=5.,start=grain();
        for(int j=0;j<exposures;j++){
          float age=(float(j)+start)/float(exposures);
          vec2 uv=vUv+velocity*age;
          float sampleZ=nearClip/max(.00001,1.-texture2D(depthMap,uv).r);
          float w=(1.-.625*age)*smoothstep(z-.23,z-.04,sampleZ);
          sum+=w*textureLod(color,uv,0.).rgb;
          total+=w;
        }
        return sum/total;
      }
      float distanceAt(vec2 uv){
        return nearClip/max(.00001,1.-texture2D(depthMap,uv).r);
      }
      // Continue the bank a short distance past the edge without
      // stretching the last column of trees into a stripe. Fold the
      // colour and depth at exactly the same screen coordinates.
      vec2 bankUV(vec2 p){
        return 1.-abs(1.-abs(p));
      }
      // Start on the reflected horizon. The depth at that point tells
      // us how far back toward the waterline to place a nearby bank.
      // Both samples come from the original scene, before lens effects.
      vec3 coastReflection(vec3 water,vec3 site,float slope,float waterDepth,float rayScale){
        vec3 ray=normalize(site-eyePosition);
        float grazing=1.-smoothstep(.04,.41,-ray.y);
        if(grazing<=0.)return water;
        ray.y=-ray.y+rayScale*(slope-.35);
        vec4 projected=seaProjection*vec4(ray,0.);
        if(projected.w<=.01||ray.y<=0.)return water;
        vec2 horizon=.5+.5*projected.xy/projected.w;
        vec2 bounds=abs(horizon-.5);
        float visibility=1.-smoothstep(.56,.62,max(bounds.x,bounds.y));
        if(visibility<=0.)return water;
        vec2 sampleUV=horizon;
        float weight=visibility*smoothstep(.0,.034,ray.y);
        for(int i=0;i<${low?1:2};i++){
          float depth=textureLod(depthMap,bankUV(sampleUV),0.).r;
          float ratio=waterDepth*(1.-depth+depth*nearClip/farClip)/nearClip;
          // Reject a fighter, rock or tree in front of the reflecting
          // point. Off-screen scenery falls back to the sky colour.
          weight*=1.-smoothstep(.76,1.,ratio);
          if(weight<=0.)return water;
          sampleUV=mix(horizon,vUv,ratio);
        }
        // Only taper the portion actually outside the frame. Applying
        // a border on every depth refinement washed out both edges.
        vec2 outside=max(abs(sampleUV-.5)-.5,vec2(0.));
        float spill=length(outside);
        weight*=1.-smoothstep(.0,.046,spill);
        sampleUV=bankUV(sampleUV);
        float bankDepth=textureLod(depthMap,sampleUV,0.).r;
        float bankRatio=waterDepth*(1.-bankDepth+bankDepth*nearClip/farClip)/nearClip;
        // Blend the skyline into the water colour over the same depth
        // interval as the distant haze. Never switch on one depth code.
        weight*=smoothstep(nearClip/2800.,nearClip/930.,1.-bankDepth);
        weight*=1.-smoothstep(.76,1.,bankRatio);
        vec4 bank=textureLod(color,sampleUV,${low?'0.':'1.42+abs(slope-.35)*4.+min(2.,spill*64.)'});
        weight*=smoothstep(.71,.99,bank.a)*(1.-smoothstep(.56,.82,slope));
        float glare=smoothstep(.57,.91,water.g);
        return mix(water,bank.rgb*vec3(.72,.86,.92)+vec3(.018,.056,.063),
          .71*grazing*weight*(1.-glare));
      }
      ${shallowWater(low)}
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
      float pattern(vec2 uv){return textureLod(canopy,uv/128.,0.).r;}
      // Intersect the view segment with the ash above the lake. Work
      // in chamber units so the tall vault and the small crater share
      // the same optical depth without fogging nearby fighters.
      // Follow each impact up through the air. Use the same arrival
      // time as the lake crest, delayed by the rise of each parcel.
      float impactCloud(vec3 q,float drift,float soot,float stride){
        float stretch=ashBasin.w>2.?${lavaHeight.toFixed(1)}:1.;
        float height=max(0.,q.y*ashBasin.w/stretch);
        float cover=0.;
        vec2 eddy=vec2(drift,soot)-.5;
        vec2 site=q.xz+eddy*(1.12+.32*height);
        for(int j=0;j<${lips.length};j++){
          vec4 mouth=fallMouths[j];
          vec2 offset=site-mouth.xy*(17.8-.85-.16*height);
          float across=dot(offset,vec2(mouth.y,-mouth.x));
          float along=dot(offset,mouth.xy);
          // A broad, elliptical splash expands into rolling columns.
          // Soften the boundary over coarse march intervals.
          vec2 radius=vec2(1.37+.49*mouth.z,2.52)+.14*height+.13*stride;
          vec2 delta=vec2(across,along)/radius;
          float d2=dot(delta,delta);
          if(d2>=1.69)continue;
          float drop=mouth.w*stretch;
          float age=height*(.23+.01*height)*sqrt(stretch);
          float stepPhase=3.72*(.23+.02*height)*stride*ashBasin.w/sqrt(stretch);
          float wave=sin(lavaPhase(drop,drop,clock-age))*(1.-smoothstep(2.,5.,stepPhase));
          float curl=smoothstep(.15,.83,.57*drift+.43*soot+.17*wave);
          float column=1.-smoothstep(.06,1.69,d2);
          cover=max(cover,column*(.19+.81*curl));
        }
        return cover*(1.-smoothstep(4.,14.,height));
      }
      // The upper sheets extend well above the ash sphere. Intersect
      // each tilted veil analytically so thin columns survive long views
      // across the vault without adding steps to the lake march.
      vec3 curtainLight(vec3 start,vec3 dir,float nearRay,float reach){
        float stretch=ashBasin.w>2.?${lavaHeight.toFixed(1)}:1.;
        float scale=ashBasin.w/stretch;
        vec3 light=vec3(0.);
        for(int j=0;j<${lips.length};j++){
          vec4 mouth=fallMouths[j];
          vec2 across=vec2(mouth.y,-mouth.x);
          // Project into the sheet's frame. Follow its outward slope
          // up to the bend where the stream disappears into the cliff.
          float v=(start.y*scale+.25)/mouth.w;
          float dv=dir.y*scale/mouth.w;
          vec3 radius=vec3(2.1+.63*mouth.z,3.8,.47);
          vec3 p=vec3(dot(start.xz,across),dot(start.xz,mouth.xy)-17.4-5.4*v,v-.5)/radius;
          vec3 d=vec3(dot(dir.xz,across),dot(dir.xz,mouth.xy)-5.4*dv,dv)/radius;
          float a=dot(d,d);
          float centre=-dot(p,d)/a;
          vec3 offset=p+d*centre;
          float margin=1.-dot(offset,offset);
          if(margin<=0.)continue;
          float halfPath=sqrt(margin/a);
          float entry=max(nearRay,centre-halfPath);
          float exitRay=min(reach,centre+halfPath);
          if(exitRay<=entry)continue;
          float mid=.5*(entry+exitRay);
          float height=v+mid*dv;
          float metres=mouth.w*stretch;
          float drop=(1.-height)*metres;
          float wave=lavaPhase(drop,metres,clock);
          float span=(exitRay-entry)*abs(dir.y)*ashBasin.w;
          float blur=3.72*span*inversesqrt(4.+19.62*max(0.,drop));
          float pulse=1.+.21*sin(wave)*(1.-smoothstep(1.,5.,blur));
          vec3 site=start+dir*mid;
          float haze=pattern(vec2(dot(site.xz,across),site.y-clock*.71/sqrt(stretch))*.39);
          // Integrate a quadratic density over only the visible chord.
          float lengthRay=exitRay-entry;
          float shift=mid-centre;
          float mass=lengthRay*max(0.,margin-a*(shift*shift+lengthRay*lengthRay/12.));
          light+=vec3(.39,.073,.012)*pulse*(.52+.71*haze)*(1.-exp(-.15*mass));
        }
        return light;
      }
      vec4 lakeAsh(vec3 world,float depthMetres,inout vec2 imageUV){
        const vec4 clearAir=vec4(0.,0.,0.,1.);
        vec3 start=(eyePosition-ashBasin.xyz)/ashBasin.w;
        vec3 ray=(world-eyePosition)/ashBasin.w;
        float reach=length(ray);
        float nearRay=2.4/ashBasin.w;
        if(reach<=nearRay)return clearAir;
        vec3 dir=ray/reach;
        vec3 veil=vec3(0.);
        vec3 endSite=start+ray;
        if(max(start.y,endSite.y)>0.&&min(start.y,endSite.y)<48.){
          float nearest=clamp(-dot(start.xz,dir.xz)/max(.000001,dot(dir.xz,dir.xz)),nearRay,reach);
          vec2 closeSite=start.xz+nearest*dir.xz;
          if(dot(closeSite,closeSite)<784.&&max(dot(start.xz,start.xz),dot(endSite.xz,endSite.xz))>169.)
            veil=curtainLight(start,dir,nearRay,reach);
        }
        float b=dot(start,dir);
        float det=b*b+26.*26.-dot(start,start);
        if(det<=0.)return vec4(veil,1.);
        float chord=sqrt(det);
        float front=max(nearRay,-b-chord);
        float back=min(reach,-b+chord);
        if(back<=front)return vec4(veil,1.);
        const int steps=${low?3:6};
        float stride=(back-front)/float(steps);
        vec3 scatter=vec3(0.);
        float transmission=1.;
        vec2 refraction=vec2(0.);
        float seconds=clock*inversesqrt(ashBasin.w);
        for(int i=0;i<steps;i++){
          vec3 q=start+dir*(front+(float(i)+.5)*stride);
          float layer=max(0.,q.y);
          float bank=length(q.xz);
          float limit=(1.-smoothstep(20.,26.,length(q)))*smoothstep(-2.,.2,q.y);
          // Broad eddies advect upward. Two sloping projections keep
          // the vapour volumetric even when looking straight down.
          vec2 swirl=q.xz*.19+vec2(.13,-.09)*(q.y-seconds*.76);
          float drift=pattern(swirl+vec2(.033*seconds,0.));
          float soot=pattern(q.zy*.37+vec2(.16*q.x,-.31*seconds)+drift);
          float warm=exp(-.173*layer);
          // Both the scattering and the distortion originate over the
          // exposed lake. Air mixing softens the shadow of the causeway.
          float island=ashBasin.w>2.?4.4:10.1;
          float deck=ashBasin.w>2.?.82:3.1;
          float openPool=smoothstep(island,island+2.,bank);
          openPool*=1.-smoothstep(0.,2.,q.z)*(1.-smoothstep(deck,deck+1.,abs(q.x)));
          float plume=mix(openPool,.56,smoothstep(3.,16.,layer));
          float density=limit*warm*(.022+.048*drift+.038*soot)*(.31+.69*plume);
          float impact=0.;
          if(openPool>.001&&layer<19.&&limit>0.){
            impact=impactCloud(q,drift,soot,stride*abs(dir.y))*openPool;
            density+=limit*impact*(.084+.18*warm);
          }
          float opacity=1.-exp(-density*stride);
          #ifdef LIGHT_SCATTER
          refraction+=transmission*opacity*openPool*(vec2(soot,drift)-.5);
          #endif
          float rim=smoothstep(8.,18.,bank);
          vec3 glow=mix(vec3(.054,.042,.052),vec3(.91,.132,.021),warm*(.25+.75*plume));
          glow*=.63+.42*drift+.22*rim;
          // Incandescent at the foot of the fall, cooling to dark ash
          // where the plume rises between the viewer and the rock.
          vec3 plumeLight=mix(vec3(.048,.033,.039),vec3(2.15,.45,.065),warm*warm);
          glow=mix(glow,plumeLight,smoothstep(.01,.56,impact));
          scatter+=transmission*opacity*glow;
          transmission*=1.-opacity;
        }
        #ifdef LIGHT_SCATTER
        // Refract before depth of field so the blur taps share one
        // offset. Reject samples across silhouettes and near the lens.
        float weight=heatMotion*ashStrength*smoothstep(5.5,11.,depthMetres);
        if(weight>.001){
          vec2 ripple=clamp(refraction*5.,vec2(-.82),vec2(.82))*pixel*weight;
          vec2 sampleSite=clamp(imageUV+ripple,vec2(0.),vec2(1.));
          float jump=abs(distanceAt(sampleSite)-depthMetres)/max(depthMetres,1.);
          imageUV=mix(imageUV,sampleSite,1.-smoothstep(.018,.089,jump));
        }
        #endif
        return vec4(scatter+veil*transmission,transmission);
      }
      float inBody(vec4 body,vec3 world){
        return (1.-smoothstep(1.12,1.3,length(world-body.xyz)))*smoothstep(.03,.14,world.y-body.w);
      }
      // How far a point is from the line between two others.
      float beside(vec3 world,vec3 from,vec3 to){
        vec3 way=to-from;
        return length(world-from-way*clamp(dot(world-from,way)/max(.001,dot(way,way)),0.,1.));
      }
      // Air pushed outward by the blow bends the picture in a thin ring.
      vec2 pressed(vec2 uv){
        vec2 ray=(uv-burst.xy)*vec2(pixel.y/pixel.x,1.);
        float r=length(ray),front=.04+.95*(1.-exp(-rush*7.));
        float off=(r-front)/(.035+.12*front);
        return -ray/max(r,.001)*wave*off*exp(-off*off)*vec2(pixel.x/pixel.y,1.);
      }
      // Project the same moving gaps in the crowns onto solids and air.
      void main(){
        vec2 site=wave>0.?clamp(vUv+pressed(vUv),vec2(0.),vec2(1.)):vUv;
        float depth=texture2D(depthMap,site).r;
        float z=nearClip/max(.00001,1.-depth);
        vec4 point=inverseViewProjection*vec4(site*2.-1.,depth*2.-1.,1.);
        vec3 world=point.xyz/point.w;
        vec2 imageUV=site;
        vec4 ashPath=vec4(0.,0.,0.,1.);
        if(ashStrength>.001&&depth<1.)ashPath=lakeAsh(world,z,imageUV);
        float blur=smoothstep(focus+1.35,focus+9.,z);
        // A moving fighter needs to read routes beyond the next turn.
        float travel=smoothstep(4.,9.,focus);
        // Keep tree lines and rock edges resolved in traversal and flight.
        // Let the lens open continuously as a duel closes the distance.
        blur*=1.-travel;
        float lod=${low?'0.':'(1.52+1.1*(iris-1.))*blur'};
        vec4 scenePixel=textureLod(color,imageUV,lod);
        vec3 c=scenePixel.rgb;
        if(blur>.03){
          float angle=0.;
          float throughput=1.;
          vec2 stride=pixel*blur*iris;
          // A fighter's outline must not smear into the scenery behind.
          // Beside one, read the full image and skip the sharp samples.
          float sharp=focus+1.35,outline=0.;
          vec2 toward=vec2(0.);
          for(int i=0;i<4;i++){
            vec2 side=vec2(i<2?1.:-1.,i%2==0?1.:-1.);
            float near=distanceAt(imageUV+side*stride*3.2);
            near=1.-smoothstep(sharp,sharp+1.2,near);
            outline=max(outline,near);
            toward+=side*near;
          }
          if(outline>0.){
            lod*=1.-.2*outline;
            c=textureLod(color,imageUV,lod).rgb;
            // The softened copy carries some of the fighter a little past the
            // outline. Test each sample that much closer to them, or their
            // edge comes back as faint rings.
            toward=dot(toward,toward)>.01?normalize(toward)*(1.3*exp2(lod)+.6)/vec2(textureSize(color,0)):vec2(0.);
          }
          // Fewer samples count beside an outline, so take more of them.
          int taps=outline>0.?${low?10:36}:iris>1.?${low?14:20}:${low?6:12};
          float spread=sqrt(${low?'6.':'12.'}/float(taps));
          for(int i=0;i<taps;i++){
            angle+=2.39996;
            vec2 offset=vec2(cos(angle),sin(angle))*sqrt(float(i)+1.)*spread*stride;
            float keep=1.;
            if(outline>0.){
              float near=distanceAt(imageUV+offset+toward);
              keep=smoothstep(sharp,sharp+1.2,near);
            }
            c+=textureLod(color,imageUV+offset,lod).rgb*keep;
            throughput+=keep;
          }
          c/=throughput;
        }
        if(z<62.&&blur<.99)c*=mix(cavity(z),1.,max(blur,smoothstep(30.,62.,z)));
        {
          bool resortPool=abs(abs(world.x)-10.)<4.02&&abs(world.z-23.)<7.02&&abs(world.y-${poolLevel})<.055;
          if(scenePixel.a<.82&&(abs(world.y)<.87||resortPool)&&eyePosition.y>.1&&blur<.36&&focus<60.){
            float seaDepth=nearClip/(1.-depth+depth*nearClip/farClip);
            // Reconstructed sea level loses precision at shallow angles.
            // Feather uncertainty over depth instead of clipping a row.
            float level=resortPool?${poolLevel}:0.;
            if(world.x> -156.&&world.x<286.&&world.z> -252.&&world.z< -45.){
              float river=max(0.,.39-.43*smoothstep(234.,279.5,world.x));
              if(abs(world.y-river)<abs(world.y))level=river;
            }
            // Use the reconstructed crest nearby. Beyond the moving
            // grid, return to mean sea level before depth loses precision.
            float ocean=smoothstep(242.,277.,length(world.xz));
            float reach=length(world.xz-eyePosition.xz);
            float swell=ocean*(1.-smoothstep(${low?'20.,34.':'33.,56.'},reach));
            float relief=clamp(world.y-level,-.20,.20)*swell;
            float confidence=1.-smoothstep(.04,.48,abs(world.y-level-relief));
            confidence*=1.-smoothstep(.03,.36,blur);
            vec3 surfacePoint=vec3(world.x,level+relief,world.z);
            c=mix(c,coastReflection(c,surfacePoint,scenePixel.a,seaDepth,waterRayScale(world.xz)),confidence);
          }
          if(lake.w>0.&&depth<1.)c=inShallows(world,c,z,scenePixel.a);
          if(moving>0&&z<5.5)c=integrate(world,c,z);
          if(depth<1.&&focus<100.){
            // Trees and slopes share the shadow of the visible cloud bank.
            // Leave distant air, the glowing lake and the vault untouched.
            float range=length(world-eyePosition);
            float daylight=(1.-smoothstep(420.,2350.,range));
            // Its crisp outlines would show through a deep blur.
            if(iris>1.)daylight*=1.-smoothstep(.12,.6,blur);
            float crater=length(world.xz-vec2(0.,-2028.));
            daylight*=max(smoothstep(635.,855.,crater),smoothstep(190.,350.,world.y));
            if(daylight>.001){
              float cover=smoothstep(.46,.69,cloud(cloudSite(world,cloudSun)));
              vec3 light=mix(vec3(1.065,1.045,1.),vec3(.58,.68,.81),cover);
              c*=mix(vec3(1.),light,daylight);
            }
          }
          if(ashStrength>.001&&depth<1.){
            float peak=max(c.r,max(c.g,c.b));
            float hold=.32*smoothstep(.86,3.8,peak);
            c=mix(c,c*ashPath.a+ashPath.rgb,ashStrength*(1.-hold));
          }
        }
        // The trailing edge is in front of the background haze.
        if(moving>0)c=sweepTip(c,z);
        // Scatter only the brighter light around the focal subject.
        // The scene pyramid already exists for the depth-of-field pass.
        #ifdef LIGHT_SCATTER
        if(focus<60.){
          vec3 halo=vec3(0.);
          for(int i=0;i<3;i++){
            float level=2.25+float(i)*1.48;
            vec3 light=textureLod(color,vUv,level).rgb;
            float peak=max(light.r,max(light.g,light.b));
            halo+=light*(smoothstep(.56,1.69,peak)/max(1.,peak*.31));
          }
          c+=halo*vec3(.056,.051,.043);
        }
        #endif
        if(spotlight.z>0.){
          float around=depth<1.?smoothstep(1.3,5.,length(world.xz-spotlight.xy)):1.;
          c*=1.-spotlight.z*around;
        }
        if(burst.z>0.||blaze>0.){
          float one=depth<1.?inBody(bodies[0],world):0.,two=depth<1.?inBody(bodies[1],world):0.;
          // Blood keeps its own light, in the flash and in the dark.
          float drawn=${low?'scenePixel.a>.86&&scenePixel.a<.94?1.:0.':'clamp(scenePixel.a-1.,0.,1.)'};
          if(blaze>0.&&depth<1.&&z<16.){
            // Which way it faces follows from the depth next to it.
            vec2 px=1./vec2(textureSize(depthMap,0));
            float r=distanceAt(site+vec2(px.x,0.))-z,l=z-distanceAt(site-vec2(px.x,0.));
            float t=distanceAt(site+vec2(0.,px.y))-z,b=z-distanceAt(site-vec2(0.,px.y));
            vec3 ray=(world-eyePosition)/z;
            vec4 next=point+inverseViewProjection[0]*2.*px.x,above=point+inverseViewProjection[1]*2.*px.y;
            vec3 across=next.xyz/next.w-world+ray*(abs(r)<abs(l)?r:l);
            vec3 upward=above.xyz/above.w-world+ray*(abs(t)<abs(b)?t:b);
            vec3 n=normalize(cross(across,upward));
            // A light at the point of contact, on whatever faces it.
            vec3 away=flare.xyz-world;
            float d=length(away),theirs=one*smoothstep(-.12,.16,distance(world.xz,bodies[1].xz)-distance(world.xz,bodies[0].xz)),struck=.4*theirs;
            float lit=(.22+.78*max(0.,dot(n,away/max(d,.001))))*exp(-d*d/(flare.w*flare.w))+struck*exp(-d*d/(flare.w*flare.w*2.5));
            c+=(c*7.+.05)*mix(vec3(1.,.78,.52),hue.rgb*1.3,.55*hue.w)*lit*blaze*(1.-drawn);
            // The struck body lights up along its edges, and burns white all
            // over when the blow was a big one. The arm or leg that landed it
            // stays as it is.
            if(theirs>.01&&drawn<.5){
              float edge=1.-clamp(dot(n,-ray),0.,1.);
              theirs*=smoothstep(.16,.22,min(beside(world,weapon[0],weapon[1]),beside(world,weapon[1],weapon[2])));
              c+=vec3(1.,.93,.82)*edge*edge*edge*theirs*blaze*.6;
              c=mix(c,vec3(1.,.95,.88)*(.55+1.6*dot(c,vec3(.3,.5,.2))+1.4*edge),theirs*sear);
            }
          }
          if(burst.z>0.){
            float behind=1.-max(max(one,two),drawn);
            // The scenery rushes past the lens while it drops into the dark.
            if(behind>.02){
              vec2 ray=burst.xy-site;
              vec3 smear=vec3(0.);
              float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
              for(int i=0;i<${low?6:12};i++){
                smear+=textureLod(color,site+ray*(float(i)+jitter)*${low?'.03':'.015'}*(1.+2.*exp(-rush*6.)),${low?'0.':'2.'}).rgb;
              }
              c=mix(c,smear/${low?'6.':'12.'},behind*min(1.,burst.z*1.2)*.85);
            }
            c*=1.-.8*burst.z*behind;
            c+=hue.rgb*hue.w*burst.z*behind*.035;
          }
        }
        if(bared>0.){
          // Everything but the body steps back into the dark.
          c*=1.-.72*bared*smoothstep(.5,2.6,depth<1.?abs(z-focus):9.);
          vec4 under=textureLod(inside,site,0.);
          c=mix(c,under.rgb,under.a*bared);
        }
        if(misty>0.){
          vec4 veil=textureLod(mist,site,0.);
          c=c*(1.-veil.a)+veil.rgb;
          #ifdef LIGHT_SCATTER
          // Fire and flashes glow over what stands next to them.
          for(int i=0;i<3;i++){
            vec3 light=textureLod(mist,site,2.6+float(i)*1.5).rgb;
            float peak=max(light.r,max(light.g,light.b));
            c+=light*smoothstep(.5,2.2,peak)*.085;
          }
          #endif
        }
        float luma=dot(c,vec3(.2126,.7152,.0722));
        c=max(vec3(0.),mix(vec3(luma),c,1.1));
        c*=mix(vec3(.925,.987,1.055),vec3(1.057,1.016,.954),smoothstep(.035,.86,luma));
        vec2 edge=vUv-.5;
        c*=1.1-.52*dot(edge,edge);
        gl_FragColor=sRGBTransferOETF(vec4(ACESFilmicToneMapping(max(c,vec3(0.))),1.));
      }`
  })
  const sheet=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.add(sheet)
  // Leaves, hair and the edges cut by the depth effects still step from
  // pixel to pixel after multisampling. Smooth the finished frame along
  // each edge, then restore the fine texture everywhere else.
  const graded=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const finish=new T.ShaderMaterial({
    uniforms:{image:{value:graded.texture},texel:{value:new T.Vector2()}},
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:material.vertexShader,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D image;
      uniform vec2 texel;
      vec3 at(vec2 o){return textureLod(image,vUv+o*texel,0.).rgb;}
      float grey(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){
        vec3 c=at(vec2(0.));
        vec3 n=at(vec2(0.,1.)),s=at(vec2(0.,-1.)),e=at(vec2(1.,0.)),w=at(vec2(-1.,0.));
        float ln=grey(n),ls=grey(s),le=grey(e),lw=grey(w),lc=grey(c);
        float low=min(lc,min(min(ln,ls),min(le,lw))),high=max(lc,max(max(ln,ls),max(le,lw)));
        float range=high-low;
        float edge=smoothstep(.045,.13,range-.09*high);
        if(edge>0.){
          float nw=grey(at(vec2(-1.,1.))),ne=grey(at(vec2(1.,1.)));
          float sw=grey(at(vec2(-1.,-1.))),se=grey(at(vec2(1.,-1.)));
          vec2 along=vec2((sw+se)-(nw+ne),(ne+se)-(nw+sw));
          float reduce=max((nw+ne+sw+se)*.03125,.0078);
          along=clamp(along/(min(abs(along.x),abs(along.y))+reduce),-8.,8.);
          vec3 inner=.5*(at(along*-.16667)+at(along*.16667));
          vec3 outer=.5*inner+.25*(at(along*-.5)+at(along*.5));
          float lo=grey(outer);
          float least=min(low,min(min(nw,ne),min(sw,se))),most=max(high,max(max(nw,ne),max(sw,se)));
          c=mix(c,lo<least||lo>most?inner:outer,edge);
        }
        // Limit the sharpening to the local range so it cannot ring.
        vec3 detail=c-.25*(n+s+e+w);
        c+=clamp(detail*.42*(1.-edge),-.045,.045);
        gl_FragColor=vec4(clamp(c,0.,1.),1.);
      }`
  })
  const size=new T.Vector2(),clear=new T.Color()
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  return (scene,focus,time,menu,fighters=[],dt=0,warm=false)=>{
    camera.updateMatrixWorld()
    uniforms.moving.value=low||reduce.matches?0:exposure.sample(fighters,dt)
    if(uniforms.moving.value)boundSweep(uniforms.moving.value)
    uniforms.faceCount.value=uniforms.moving.value?sampleFaces(fighters):0
    uniforms.inverseViewProjection.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    uniforms.seaProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    uniforms.farClip.value=camera.far
    uniforms.clock.value=time
    const {x,z}=camera.position
    const giant=z< -1100
    const basin=uniforms.ashBasin.value
    if(giant)basin.set(0,3.4*lavaHeight,-2028,lavaWidth)
    else basin.set(ridgeX,3.4,ridgeZ,1)
    const range=Math.hypot(x-basin.x,camera.position.y-basin.y,z-basin.z)/basin.w
    uniforms.ashStrength.value=1-T.MathUtils.smoothstep(range,32,68)
    uniforms.heatMotion.value=low||reduce.matches?0:1
    renderer.getDrawingBufferSize(size)
    target.setSize(warm?160:size.x,warm?90:size.y)
    uniforms.pixel.value.set(size.y/size.x,1).multiplyScalar(low?.0022:.0029)
    uniforms.nearClip.value=camera.near
    uniforms.focus.value=focus
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    const bared=bare.amount.value>0
    if(!bared&&inside.width>1)inside.setSize(1,1)
    if(bared){
      inside.setSize(target.width,target.height)
      bare.uniforms.room.value.set(1/target.width,1/target.height)
      haze.uniforms.nearest.value=camera.near
      renderer.getClearColor(clear)
      const alpha=renderer.getClearAlpha()
      renderer.setClearColor(0x5e0f0b,0)
      renderer.setRenderTarget(inside)
      renderer.render(bare.scene,camera)
      renderer.setClearColor(clear,alpha)
    }
    const veiled=haze.scene.children.some(o=>o.visible)
    uniforms.misty.value=veiled?1:0
    if(veiled){
      const share=low?.6:1
      mist.setSize(Math.ceil(target.width*share),Math.ceil(target.height*share))
      haze.uniforms.room.value.set(1/mist.width,1/mist.height)
      haze.uniforms.nearest.value=camera.near
      renderer.getClearColor(clear)
      const alpha=renderer.getClearAlpha()
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(mist)
      renderer.render(haze.scene,camera)
      renderer.setClearColor(clear,alpha)
    }
    if(!warm){
      graded.setSize(size.x,size.y)
      finish.uniforms.texel.value.set(1/size.x,1/size.y)
      sheet.material=material
      renderer.setRenderTarget(graded)
      renderer.render(quad,flat)
      sheet.material=finish
    }
    renderer.setRenderTarget(null)
    if(!warm)renderer.render(quad,flat)
  }
}
