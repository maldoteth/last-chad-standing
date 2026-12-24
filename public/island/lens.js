import {clearings,lightSites} from './clearings.js'
import {shutter} from './shutter.js'
import {reflectionRange} from './waterOptics.js'
import {poolLevel} from './pools.js'
import {cloudLayer} from './horizon.js'
import {ridgeX,ridgeZ} from './scale.js'
import {fallMotion,lips,lavaHeight,lavaWidth} from './magma.js'
import * as T from 'three'

// One depth sample keeps foreground silhouettes sharp while distant scenery softens.
export function lens(renderer,camera,low,branchMask,weather){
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
  // Sample the final guard after alignment. Keep the two nearest
  // fighters, including a stationary defender outside the shutter pass.
  const guards=Array.from({length:4},()=>({
    shoulder:new T.Vector3(),elbow:new T.Vector3(),wrist:new T.Vector3(),fist:new T.Vector3(),
    radii:new T.Vector3()
  }))
  const faces=Array.from({length:2},()=>({
    pivot:new T.Vector3(),up:new T.Vector3(),forward:new T.Vector3(),scale:1
  }))
  const headFrame=new T.Quaternion()
  const headWeights=[0,0]
  function sampleGuards(fighters){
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
      const face=faces[count/2]
      headWeights[count/2]=1-T.MathUtils.smoothstep(actor.p.distanceToSquared(camera.position),16,25)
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
      if(low){count+=2;continue}
      for(let side=0;side<2;side++){
        const [shoulder,elbow,wrist]=actor.targets.arms[side]
        const arm=guards[count++]
        shoulder.getWorldPosition(arm.shoulder)
        elbow.getWorldPosition(arm.elbow)
        wrist.getWorldPosition(arm.wrist)
        const finger=actor.targets.knuckles?.[side]??wrist
        finger.getWorldPosition(arm.fist)
        // Fit each shadow to the posed rig. Keep a minimum for the
        // glove on skeletons whose knuckle marker is at the wrist.
        arm.radii.set(
          T.MathUtils.clamp(.29*arm.shoulder.distanceTo(arm.elbow),.073,.115),
          T.MathUtils.clamp(.25*arm.elbow.distanceTo(arm.wrist),.055,.084),
          T.MathUtils.clamp(arm.wrist.distanceTo(arm.fist),.085*face.scale,.105*face.scale))
      }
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
    guards:{value:guards},guardCount:{value:0},faces:{value:faces},
    ashBasin:{value:new T.Vector4()},ashStrength:{value:0},heatMotion:{value:0},
    fallMouths:{value:lips.map(([a,w,h])=>new T.Vector4(Math.sin(a),Math.cos(a),w,h))},
    limbs:{value:exposure.segments},moving:{value:0},sweepBounds:{value:sweepBounds},
    eyePosition:{value:camera.position},canopy:{value:noise},inverseViewProjection:{value:new T.Matrix4()},clock:{value:0},woods:{value:0},
    color:{value:target.texture},depthMap:{value:target.depthTexture},branchMask,
    seaProjection:{value:new T.Matrix4()},farClip:{value:camera.far},
    nearClip:{value:camera.near},focus:{value:2},fightDepth:{value:2},pixel:{value:new T.Vector2()}
  }
  const material=new T.ShaderMaterial({
    defines:low?{}:{LIGHT_SCATTER:1},uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 vUv;
      ${lightSites}
      ${reflectionRange}
      ${cloudLayer}
      uniform sampler2D color,depthMap;
      uniform float nearClip,focus,fightDepth;
      uniform vec2 pixel;
      uniform sampler2D canopy,branchMask;
      uniform vec3 eyePosition;
      uniform mat4 inverseViewProjection;
      uniform mat4 seaProjection;
      uniform float farClip;
      uniform float clock,woods;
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
      uniform int guardCount;
      // Confine the bounce to the front of the posed head. A tilted
      // chin moves the receiver, while the sky remains in world space.
      float faceReceiver(vec3 point,FaceFrame face){
        vec3 local=(point-face.pivot)/face.scale;
        float front=dot(local,face.forward);
        float rise=dot(local,face.up);
        float side=dot(local,cross(face.up,face.forward));
        vec3 q=vec3(side/.139,(rise-.066)/.182,(front-.081)/.112);
        return (1.-smoothstep(.42,1.22,dot(q,q)))*smoothstep(-.032,.048,front);
      }
      #ifdef LIGHT_SCATTER
      struct Guard {vec3 shoulder;vec3 elbow;vec3 wrist;vec3 fist;vec3 radii;};
      uniform Guard guards[4];
      // The key already casts a shadow. Remove only the diffuse fill
      // hidden by a nearby forearm or glove on the outward hemisphere.
      // The centre of a surface's own limb lies behind its normal.
      float coverFill(vec3 p,vec3 normalAtP,vec3 a,vec3 b,float radius){
        vec3 axis=b-a;
        float u=clamp(dot(p-a,axis)/max(.00001,dot(axis,axis)),0.,1.);
        vec3 delta=a+u*axis-p;
        float dist2=max(.00001,dot(delta,delta));
        float facing=dot(delta,normalAtP)*inversesqrt(dist2);
        float reach=1.-smoothstep(.0324,.1444,dist2);
        return reach*smoothstep(.04,.82,facing)*min(1.,radius*radius/dist2);
      }
      // Only attenuate the extra light from canopy gaps. The scene
      // already contains shadows from the directional light. Project
      // each sleeve and glove across the beam, softening with distance.
      float coverBeam(vec3 p,vec3 normalAtP,vec3 lightDir,vec3 a,vec3 b,float radius){
        vec3 axis=b-a;
        vec3 transverse=axis-lightDir*dot(axis,lightDir);
        float u=clamp(dot(p-a,transverse)/max(.00001,dot(transverse,transverse)),0.,1.);
        vec3 delta=a+u*axis-p;
        float ahead=dot(delta,lightDir);
        float facing=smoothstep(.0,.074,dot(normalAtP,delta));
        float reach=smoothstep(.036,.105,ahead)*(1.-smoothstep(.48,.91,ahead));
        float softness=.014+.065*max(0.,ahead);
        float gap=length(delta-lightDir*ahead);
        return facing*reach*(1.-smoothstep(radius-softness,radius+softness,gap));
      }
      #endif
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
        if(gap<1.15&&guardCount>0){
          float face=faceReceiver(world,faces[0]);
          if(guardCount>2)face=max(face,faceReceiver(world,faces[1]));
          gap+=1.15*face;
        }
        return vec2(u,gap+1.16*(1.-smoothstep(.07,.38,u)));
      }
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
          for(int k=1;k<=5;k++){
            float age=float(k)*.19;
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
          base+=strength*.19*(sum-coverage*base);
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
        vec3 sum=base*2.;
        float total=2.;
        for(int j=1;j<=5;j++){
          vec2 uv=vUv+velocity*(float(j)*.2);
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
      // Project the same moving gaps in the crowns onto solids and air.
      vec2 projected(vec3 p){return p.xz+p.y*vec2(.598,.506);}
      vec2 sunPlane(vec3 p){
        vec2 uv=projected(p);
        uv+=p.x<0.?vec2(66.,-110.):vec2(-186.,76.);
        return uv+.036*vec2(sin(clock*1.5+uv.y),cos(clock+uv.x));
      }
      float clearing(vec2 uv){
        return .63*pattern(uv*1.54)+.37*pattern(uv*4.2);
      }
      // Reuse the crown's alpha at a softer mip level. Fade the card
      // perimeter so no straight edge travels over a shoulder or face.
      float leafShadow(vec2 p,float level){
        vec2 edge=abs(fract(p)-.5);
        float weight=1.-smoothstep(.38,.49,max(edge.x,edge.y));
        float cover=textureLod(branchMask,p,level).a;
        return weight*smoothstep(.12,.72,cover);
      }
      // Distance lit along a view segment crossing the break in the
      // canopy. Integrate the soft edges so a narrow shaft doesn't
      // pulse as the camera moves between the regular mist samples.
      float gapIntegral(float x){
        float u=clamp((abs(x)-.19)/.5,0.,1.);
        return sign(x)*(min(abs(x),.19)+.5*u*(1.-u*u*(1.-.5*u)));
      }
      float canopyBand(vec2 p){
        return dot(p,vec2(.54,.842))-1.96;
      }
      // Taper from the parent limb toward a twig. Evaluate in the
      // sun plane so the fork casts one continuous shadow across
      // moving shoulders, raised arms and the clearing floor.
      float limbCover(vec2 p,vec2 a,vec2 b,float root,float tip,float softness){
        vec2 axis=b-a;
        float u=clamp(dot(p-a,axis)/dot(axis,axis),0.,1.);
        float d=length(p-a-u*axis)-mix(root,tip,u);
        return 1.-smoothstep(-softness,softness,d);
      }
      // The bough texture grows from the middle of its lower edge.
      // Anchor that point to the fork and turn its local Y up the twig.
      float forkLeaves(vec2 p,vec2 base,vec2 tip,float level){
        vec2 axis=tip-base;
        vec2 local=p-base;
        vec2 uv=vec2(dot(local,vec2(axis.y,-axis.x)),dot(local,axis))/dot(axis,axis);
        if(abs(uv.x)>=.5||uv.y<=0.||uv.y>=1.)return 0.;
        float edge=max(abs(uv.x),uv.y-.5);
        float cover=textureLod(branchMask,uv+vec2(.5,0.),level).a;
        return smoothstep(.16,.76,cover)*(1.-smoothstep(.38,.5,edge));
      }
      float forkCover(vec2 p,float softness,float level){
        vec2 joint=vec2(1.48,.21)+.014*vec2(sin(clock*.83),cos(clock*1.12));
        vec2 sway=.035*vec2(sin(clock*1.26),cos(clock*.87));
        float stem=limbCover(p,vec2(2.84,-.74),joint,.094,.047,softness);
        float tip=limbCover(p,joint,vec2(.61,.48)+sway,.048,.009,softness);
        float shoot=limbCover(p,joint,vec2(1.12,1.07)+sway,.033,.007,softness);
        float bank=max(stem,max(tip,shoot));
        // A second bough crosses the bright split in the upper crown.
        // Its offshoots fan out from a shared, wind-driven joint.
        vec2 elbow=vec2(1.81,1.39)+.46*sway;
        vec2 endPoint=vec2(.93,1.57)+sway;
        vec2 bend=vec2(2.26,1.63)+.23*sway;
        float limb=max(limbCover(p,vec2(3.21,1.86),bend,.079,.041,softness),
          limbCover(p,bend,elbow,.041,.026,softness));
        float twig=limbCover(p,elbow,endPoint,.027,.008,softness);
        vec2 lowTip=vec2(1.35,.76)+sway;
        vec2 highTip=vec2(2.58,.89)+vec2(-sway.y,sway.x);
        float leaves=max(forkLeaves(p,elbow,lowTip,level),forkLeaves(p,bend,highTip,level));
        return max(bank,max(max(limb,twig),leaves));
      }
      float shaftLength(vec3 ray,float distanceLimit,float floorY){
        vec2 centre=eyePosition.x<0.?groveSite:jungleSite;
        float start=canopyBand(projected(eyePosition)-centre);
        float slope=dot(projected(ray),vec2(.54,.842));
        float span=min(10.,distanceLimit);
        float delta=span*slope;
        float mid=clamp((.02-start*delta)/(.04+delta*delta),0.,1.);
        vec3 samplePoint=eyePosition+ray*(span*mid);
        float altitude=samplePoint.y-floorY;
        float density=smoothstep(.03,1.4,altitude)*(1.-smoothstep(4.,8.,altitude));
        density*=1.-smoothstep(1.6,5.4,length(projected(samplePoint)-centre-vec2(1.35,.67)));
        float fraction=abs(delta)<.002?1.-smoothstep(.19,.69,abs(start+.5*delta)):
          (gapIntegral(start+delta)-gapIntegral(start))/delta;
        return density*span*clamp(fraction,0.,1.);
      }
      float skylight(vec3 point){
        vec3 ray=point-eyePosition;
        float span=min(length(ray),12.);
        vec3 direction=normalize(ray);
        float scatter=0.;
        for(int i=0;i<${low?4:9};i++){
          float t=(float(i)+.5)/${low?'4.':'9.'};
          vec3 p=eyePosition+direction*span*t;
          scatter+=smoothstep(.56,.75,clearing(sunPlane(p)))*(1.-smoothstep(5.,8.,p.y));
        }
        float glow=pow(max(0.,dot(direction,normalize(vec3(-.52,.87,-.44)))),4.);
        return scatter*(span/${low?'4.':'9.'})*(.004+.041*glow);
      }
      void main(){
        float depth=texture2D(depthMap,vUv).r;
        float z=nearClip/max(.00001,1.-depth);
        vec4 point=inverseViewProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);
        vec3 world=point.xyz/point.w;
        vec2 imageUV=vUv;
        vec4 ashPath=vec4(0.,0.,0.,1.);
        if(ashStrength>.001&&depth<1.)ashPath=lakeAsh(world,z,imageUV);
        // A resolved edge can contain sky colour and the depth of a
        // nearby leaf. Keep those pixels out of direct canopy light.
        float discontinuity=smoothstep(.24,1.45,fwidth(z));
        // Use one focal falloff across a leaf. Looking through gaps at
        // the sky to set edge sharpness produces bright moving outlines.
        float woodlandFocus=woods*(1.-smoothstep(3.8,7.,focus));
        float subject=mix(focus,fightDepth,woodlandFocus);
        float blur=smoothstep(subject+mix(.64,.39,woodlandFocus),subject+mix(7.,3.24,woodlandFocus),z);
        // A moving fighter needs to read routes beyond the next turn.
        float travel=smoothstep(4.,9.,focus);
        // Keep tree lines and rock edges resolved in traversal and flight.
        // Let the lens open continuously as a duel closes the distance.
        blur*=1.-travel;
        float aperture=woodlandFocus*smoothstep(.22,.96,blur);
        // Keep the first row of trunks distinct from the distant canopy.
        // Vary the aperture across the whole shot, never from a single
        // leaf's depth at the edge of a bright clearing.
        // Separate optical defocus from the haze and canopy exposure.
        // Reciprocal depth keeps nearby bark distinct even when both
        // the first row and distant forest receive the full air pass.
        float separation=clamp(1.-subject/max(z,.01),0.,1.);
        float disc=blur*mix(1.,.22+.58*separation,woodlandFocus);
        float lod=${low?'0.':'(1.52-.21*aperture)*disc'};
        vec4 scenePixel=textureLod(color,imageUV,lod);
        vec3 c=scenePixel.rgb;
        // Average the air path over the lens aperture. A single depth
        // sample would outline each blurred branch against the haze.
        float path=0.;
        float sunlitAir=0.;
        float mistPath=0.;
        if(blur>.03){
          float angle=0.;
          float throughput=1.;
          vec2 stride=pixel*disc*(1.+.055*aperture);
          for(int i=0;i<${low?6:12};i++){
            angle+=2.39996;
            vec2 offset=vec2(cos(angle),sin(angle))*sqrt(float(i)+1.)*stride;
            vec3 tap=textureLod(color,imageUV+offset,lod).rgb;
            float transmission=1.;
            if(woodlandFocus>.01){
              // Keep a bright shoulder out of the defocused trees just
              // behind it. Retain the light in small distant sky gaps.
              float metres=distanceAt(imageUV+offset);
              float behind=smoothstep(subject+.14,subject+.98,metres);
              float farLight=smoothstep(4.,17.,metres);
              float energyAtTap=dot(tap,vec3(.24,.61,.15));
              float glint=smoothstep(.21,1.12,energyAtTap)*farLight;
              transmission=mix(1.,behind*(1.+.86*glint),aperture);
              // Integrate light through distant gaps before the dark
              // branches are averaged into them. Exclude both fighters.
              sunlitAir+=transmission*farLight*smoothstep(.096,.62,energyAtTap);
              path+=transmission*smoothstep(3.,26.,metres);
              mistPath+=transmission*min(10.,metres);
            }
            c+=tap*transmission;
            throughput+=transmission;
          }
          c/=throughput;
          float airWeight=max(${low?'2.':'4.'},throughput-1.);
          path/=airWeight;
          mistPath/=airWeight;
          sunlitAir=aperture*sunlitAir/airWeight;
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
          if(moving>0&&z<5.5)c=integrate(world,c,z);
          if(depth<1.&&focus<100.){
            // Trees and slopes share the shadow of the visible cloud bank.
            // Leave distant air, the glowing lake and the vault untouched.
            float range=length(world-eyePosition);
            float daylight=(1.-smoothstep(420.,2350.,range))*(1.-woods);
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
          // Take derivatives before neighbouring pixels choose different
          // paths. At .99 both blur weights saturate, so none of the
          // detailed lighting or skylight samples reach the image.
          vec3 alongX=dFdx(world),alongY=dFdy(world);
          float groundY=world.x<0.?${clearings[0][2].toFixed(2)}:${clearings[1][2].toFixed(2)};
          vec3 lit=vec3(0.);
          float shadeScale=1.;
          if(woods>.001&&blur<.99){
            vec3 plane=cross(alongX,alongY);
            float area2=dot(plane,plane);
            vec3 facingSun=gladeSun();
            float incidence=dot(plane,facingSun)*inversesqrt(max(1.e-20,area2));
            // Ignore derivatives spanning a silhouette or a gap between
            // glove and cheek. Those pixels belong to different surfaces.
            float span2=max(dot(alongX,alongX),dot(alongY,alongY));
            float reliable=(1.-smoothstep(.0004,.0049,span2))*smoothstep(1.e-18,1.e-15,area2);
            // Use the posed material normal for the key. Depth gradients
            // still describe the geometric plane for contact shadows.
            // Reject mixed samples at silhouettes and in the far blur.
            float posed=smoothstep(1.06,1.125,scenePixel.a)*reliable*
              (1.-smoothstep(.025,.25,blur))*woodlandFocus;
            incidence=mix(incidence,gladeIncidence(scenePixel.a),posed);
            vec2 uv=sunPlane(world);
            float crown=clearing(uv);
            // Smaller gaps interrupt even a broad patch of shade. Shear
            // their projection along the branch, keeping it in world space.
            vec2 twig=mat2(.81,.59,-.59,.81)*uv;
            float leaves=pattern(twig*vec2(6.6,3.8));
            float detail=pattern(uv*16.);
            float shade=mix(.57*crown+.31*leaves+.12*detail,
              .39*crown+.39*leaves+.22*detail,woodlandFocus);
            // Restrict leaf-edge suppression to the background. A bright
            // shoulder should retain the same light up to its silhouette.
            float rim=discontinuity*smoothstep(3.2,5.4,z)*(1.-smoothstep(.15,.9,blur));
            #ifdef LIGHT_SCATTER
            if(rim>.01){
              vec3 local=textureLod(color,vUv,1.25).rgb;
              c=mix(c,min(c,local*.78+.012),rim);
            }
            #endif
            // Wider breaks in the crowns at the two woodland clearings.
            float opening=1.-smoothstep(1.6,5.4,gladeDistance(projected(world)-vec2(1.35,.67)));
            float beam=smoothstep(.61,.78,.82*leaves+.18*detail);
            float sun=max(smoothstep(.543,.652,shade+(.047-.034*woodlandFocus)*opening),
              beam*opening*(1.-.38*woodlandFocus))*(1.-.91*rim);
            float directGap=0.;
            float crownBreak=0.;
            float branchCover=0.;
            float sprayCover=0.;
            float skyWindow=1.;
            // Distance above the clearing belongs to the surface.
            // Orbiting over a shoulder must not move the light up a leg.
            float aboveFloor=smoothstep(.04,.96,world.y-groundY);
            float nearClearing=woodlandFocus*opening*(1.-smoothstep(2.8,5.4,z));
            // Stagger the forks at two heights. Wind moves the shadows
            // over the fighters and floor in the same sunlight plane.
            if(woodlandFocus>.001&&blur<1.){
              vec2 bough=mat2(.94,-.342,.342,.94)*twig;
              // Keep the near branches in focus over the upper body.
              // The high crown casts a softer shadow across the same gap.
              float penumbra=smoothstep(2.7,6.,z);
              float shoulderZone=aboveFloor*nearClearing;
              // Break up parallel leaflets with gaps between the sprays.
              // Both scales move in the sunlight plane, independent of
              // camera movement and the rotation of a fighter's torso.
              vec2 spray=bough+vec2(.081*(leaves-.5),.074*(crown-.5));
              float lower=leafShadow(spray*.416+vec2(.23,.41),2.82+penumbra-.19*shoulderZone);
              // A low spray sits beneath both gaps. Use the same leaf
              // silhouette across all rays of direct light, even where
              // a gap in the upper crown opens onto a second sunbeam.
              // A shorter distance to the receiver sharpens its edge.
              vec2 closeSpray=mat2(.8,-.6,.6,.8)*spray;
              closeSpray.y+=.045*sin(1.47*clock+closeSpray.x*2.1);
              // Retain narrow leaflets on raised surfaces. Widen the
              // penumbra towards the ground and on grazing surfaces
              // where a single pixel covers several leaflets.
              vec2 bladeUV=closeSpray*.68+vec2(.34,.58);
              vec2 dx=projected(alongX),dy=projected(alongY);
              float footprint=max(dot(dx,dx),dot(dy,dy));
              float texelsPerMetre=.68*float(textureSize(branchMask,0).x);
              float pixelLevel=.5*log2(max(1.,footprint*texelsPerMetre*texelsPerMetre));
              float leafLevel=max(pixelLevel,4.76+penumbra-2.27*aboveFloor);
              float lowLeaves=textureLod(branchMask,bladeUV,leafLevel).a;
              lowLeaves=mix(lowLeaves,smoothstep(.095,.64,lowLeaves),shoulderZone);
              vec2 card=abs(fract(bladeUV)-.5);
              float tips=1.-smoothstep(.34,.54,length(card*card)*2.);
              sprayCover=lowLeaves*tips*opening*woodlandFocus*(1.-blur);
              float cluster=pattern(mat2(.67,-.74,.74,.67)*bough*vec2(4.3,6.1));
              float windowLight=smoothstep(.43,.71,.64*cluster+.29*leaves+.07*detail);
              lower*=1.-.84*windowLight;
              vec2 upper=mat2(-.61,.79,.79,.61)*uv;
              upper.x+=.057*sin(.91*clock+upper.y*.72);
              float higher=leafShadow(upper*.319+vec2(.67,.14),3.49+penumbra+.71*shoulderZone);
              float shadeLine=1.-(1.-.86*lower)*(1.-.68*higher);
              // Sky fill comes from a wider cone than the sun. Let
              // the high crown block it over a whole shoulder without
              // stamping individual leaf silhouettes into the shade.
              skyWindow=smoothstep(.22,.74,.58*crown+.42*(1.-higher));
              // A long split between the crowns crosses the clearing
              // at shoulder height. Project the same strip down onto
              // the ground so the light stays put during an orbit.
              vec2 groveOffset=projected(world)-(world.x<0.?groveSite:jungleSite);
              // The low branch casts a tighter edge on a raised glove
              // than on the floor. Keep the shadow stable in an orbit.
              float penumbraWidth=.013+.011*clamp(2.-(world.y-groundY),0.,2.);
              // These sprays span about 80 cm versus the 1.47 m low
              // canopy card. Match their filter widths in world space.
              branchCover=forkCover(groveOffset,penumbraWidth,leafLevel+.88)*
                opening*woodlandFocus*(1.-blur);
              float branchEdge=.19*(leaves-.5)+.37*(crown-.5)+.047*sin(clock*.81+twig.y);
              float bandDistance=abs(canopyBand(groveOffset)+branchEdge);
              float sunbreak=(1.-smoothstep(.12+.14*crown,.42+.41*leaves,bandDistance))*opening;
              // Leave the lower spray in silhouette against the gap.
              // Fine gaps in the upper leaves soften the outer edge.
              // A broad part of the opening lights a whole shoulder.
              // Keep a soft edge as the guard moves across the beam.
              float spill=(1.-smoothstep(.31,.91,bandDistance))*opening;
              // Let light carry through the outer edges of the gap,
              // but keep the silhouettes of the low bough across it.
              float throughLeaves=(1.-.94*lower)*(1.-.29*higher);
              float shaft=max(sunbreak,.46*spill)*(.81+.19*detail)*throughLeaves;
              // Low growth breaks up the direct beam below the waist.
              // Keep the fill and the existing flecks of sun on the floor.
              float understory=smoothstep(.71,1.39,world.y-groundY+.17*(leaves-.5));
              // The open centre of the split admits direct sun even
              // where the high canopy texture is dense. Retain the
              // sharp shadows of the lower spray across that opening.
              float coreWidth=.45+.16*windowLight;
              float openBand=1.-smoothstep(coreWidth,coreWidth+.29,bandDistance);
              crownBreak=openBand*opening*(1.-.94*lower)*(.91+.09*detail)
                *understory*woodlandFocus*(1.-blur)*(1.-.91*rim);
              float fringeLight=smoothstep(.26-.16*windowLight,.83-.21*windowLight,spill)*understory;
              shaft=max(shaft,fringeLight*throughLeaves);
              shaft*=mix(.24+.27*leaves,.97,understory);
              // A shorter fork opens toward the river. Its long axis
              // follows the bank, cutting the approach across the shoulder.
              // Project onto the same plane as the leaves so the light
              // stays on the clearing when the fighters trade sides.
              vec2 fork=groveOffset-vec2(2.06,.23);
              vec2 patchUV=vec2(dot(fork,vec2(.95,.312)),dot(fork,vec2(-.312,.95)));
              patchUV.y+=.13*branchEdge+.052*sin(1.13*clock+twig.x);
              // Carry the opening down the bank across the guard and
              // trailing hip. The low leaves still cut through the gap.
              float radius=length(patchUV*vec2(.91,1.53));
              float patchEdge=radius+.41*(leaves-.5)+.22*(detail-.5);
              float gapLight=1.-smoothstep(.51,1.19,patchEdge);
              float cutout=(1.-.94*lower)*(1.-.49*higher);
              directGap=gapLight*cutout*mix(.19,1.,understory)*
                woodlandFocus*(1.-blur)*(1.-.91*rim);
              // A long break in the low branches lets light reach the
              // footpath. Use the same projection across the leaf litter,
              // ankles and bent knee so a moving leg crosses the patch.
              vec2 trail=groveOffset-vec2(.91,-.26);
              float along=dot(trail,vec2(.198,-.98));
              float across=dot(trail,vec2(.98,.198))+.62*branchEdge;
              float fringe=length(vec2(across*2.08,along*.62))
                +.31*(.5-leaves)+.23*(.5-detail);
              float lowGap=1.-smoothstep(.42,1.08,fringe);
              float filtered=(1.-.54*lower)*(1.-.32*higher)*(.73+.27*crown);
              float lowLight=lowGap*filtered*(1.-understory)*woodlandFocus*
                (1.-blur)*(1.-.91*rim);
              sun*=1.-shadeLine*woodlandFocus*(1.-blur);
              sun=max(sun,lowLight*mix(.52,.84,smoothstep(.02,.39,world.y-groundY)));
              sun=max(sun,shaft*woodlandFocus*(1.-blur)*(1.-.91*rim));
              sun=max(sun,directGap);
            }
            // A broad patch of open sky still fills the shadows beneath
            // individual leaves. Keep the floor and distant trunks dark.
            float fill=woodlandFocus*aboveFloor*(1.-smoothstep(2.8,5.4,z))*(.36+.64*opening);
            // Separate broken light through leaves from the open sky.
            // Keep the darkest fabric readable and leave travel exposure
            // alone. The light stays attached to the projected canopy.
            float closeLight=woodlandFocus*opening*(1.-blur);
            // Wrap the key over shoulders and raised knees. A turned
            // forearm keeps its sky fill when the direct beam falls away.
            float wrap=smoothstep(-.32,.82,incidence);
            float sunward=smoothstep(.04,.72,incidence)*reliable;
            sun=max(sun,crownBreak*sunward);
            // A solid limb occludes every opening in the upper crown.
            // Keep sky and ground bounce in the shaded strip.
            // Integrate partial branch coverage after shaping the light.
            // Applying it before the squared beam terms darkens the edge
            // at a different rate for each opening.
            float leafPass=(1.-(.84+.15*aboveFloor)*sprayCover)*(1.-branchCover);
            float shaping=nearClearing*aboveFloor*reliable*(1.-blur);
            // A turning shoulder changes incidence, not the size of
            // the canopy opening. Shape the light after the nonlinear
            // gap response so a half-lit cheek doesn't lose the key twice.
            float exposure=mix(1.,.25+1.12*wrap,shaping);
            float openSun=smoothstep(.33,.86,sun);
            float keyLight=mix(sun,sun*(.48+.85*openSun),closeLight);
            vec3 skylit=vec3(.183,.217,.224)+vec3(.125,.145,.164)*fill;
            // Diffuse sky reaches around the guard below the narrow
            // sunbeam. Retain the contact shadow at the planted sole.
            skylit+=vec3(.081,.098,.123)*nearClearing*smoothstep(.03,.44,world.y-groundY);
            // The dark tree line cuts the horizontal sky on both
            // sides of the trail. Keep the top of a bent knee and
            // upturned forearm lit as they rotate through the guard.
            float up=plane.y*inversesqrt(max(1.e-20,area2));
            float skyView=smoothstep(-.35,.86,up);
            skylit*=mix(1.,.38+.35*skyView+.29*skyWindow,shaping);
            float albedoLight=dot(c,vec3(.2126,.7152,.0722));
            skylit*=1.-.34*closeLight*smoothstep(.045,.31,albedoLight);
            vec3 directSun=vec3(2.66,2.61,2.31)*keyLight;
            directSun+=vec3(1.38,1.24,.96)*directGap*directGap;
            // Both openings share a single source. Keep a shoulder
            // turning away from the beam under the cool sky fill.
            float beamCore=crownBreak*crownBreak*sunward;
            directSun=max(directSun,vec3(5.8,5.48,4.59)*beamCore);
            // Separate the shoulder facing the gap from the fighter
            // turned away from it. The same branch cuts both beams.
            float litSide=posed*aboveFloor*opening;
            float keySide=smoothstep(-.19,.66,incidence);
            // Skin and fabric already respond to the light direction.
            // Replace the extra pair of incidence curves on posed surfaces
            // with one broad response, retaining both exposure endpoints.
            float bodyKey=mix(.13,2.4,smoothstep(-.36,.51,incidence));
            exposure=mix(exposure,bodyKey,litSide);
            // Hold the cool sky fill under the leaves while the open
            // parts of the beam reach the pale shoulder of the film curve.
            // Byte targets lack the material normal in alpha. Use the
            // reconstructed plane there so they still receive the key.
            float clearBeam=max(litSide,shaping)*openSun*keySide*leafPass;
            directSun*=1.+1.46*clearBeam;
            skylit*=1.-.26*litSide*(1.-keySide);
            skylit*=1.-.19*shaping*(1.-sunward)*(1.-skyWindow);
            // Keep cool diffuse light on the side turned away from
            // the gap. A raised arm also picks up warm ground bounce
            // on its underside, strongest just below the direct beam.
            float skyLoss=sun*leafPass*min(1.,exposure);
            float underside=1.-smoothstep(-.74,.19,up);
            vec3 reflected=vec3(.092,.066,.042)*shaping*underside*(1.-skyLoss);
            if(shaping>.01&&guardCount>0){
              float receiver=faceReceiver(world,faces[0]);
              if(guardCount>2)receiver=max(receiver,faceReceiver(world,faces[1]));
              // Diffuse sky from the clearing wraps over the brow.
              // Ground bounce reaches the jaw even under a high guard.
              // Both still pass through the moving arm occlusion below.
              float indirect=receiver*shaping*(1.-skyLoss)*
                (1.-smoothstep(.34,1.21,albedoLight));
              skylit+=vec3(.26,.31,.36)*indirect*(.42+.58*skyView)*(.71+.29*skyWindow);
              reflected+=vec3(.17,.123,.093)*indirect*(.28+.72*underside);
            }
            #ifdef LIGHT_SCATTER
            if(shaping>.01&&guardCount>0){
              vec3 surfaceDir=plane*inversesqrt(max(1.e-20,area2));
              float blocked=0.;
              float shadow=0.;
              for(int i=0;i<4;i++){
                if(i>=guardCount)break;
                Guard arm=guards[i];
                // Skip receivers beyond the reach of even the longest
                // beam shadow. All three segments meet near this elbow.
                vec3 deltaArm=world-arm.elbow;
                if(dot(deltaArm,deltaArm)>2.56)continue;
                vec3 r=arm.radii;
                float upper=coverFill(world,surfaceDir,arm.shoulder,arm.elbow,r.x);
                float sleeve=coverFill(world,surfaceDir,arm.elbow,arm.wrist,r.y);
                float glove=coverFill(world,surfaceDir,arm.wrist,arm.fist,r.z);
                // Overlap at the elbow is a single occluder. Avoid a
                // dark seam as the arm folds back across the chest.
                blocked=max(blocked,max(upper,max(sleeve,glove)));
                if(sun>.035&&incidence>0.){
                  float upperCut=coverBeam(world,surfaceDir,facingSun,arm.shoulder,arm.elbow,.91*r.x);
                  float forearmCut=coverBeam(world,surfaceDir,facingSun,arm.elbow,arm.wrist,.94*r.y);
                  float gloveCut=coverBeam(world,surfaceDir,facingSun,arm.wrist,arm.fist,.90*r.z);
                  shadow=max(shadow,max(upperCut,max(forearmCut,gloveCut)));
                }
              }
              // Preserve diffuse sky under the guard. Bring out broad
              // upward planes in the gap as a shoulder turns into it.
              float occlusion=shadow*shaping*smoothstep(.035,.22,sun)*smoothstep(0.,.26,incidence);
              directSun*=1.-.78*occlusion;
              skyLoss*=1.-occlusion;
              directSun+=vec3(.94,.92,.79)*openSun*sunward*shaping*(1.-occlusion);
              skylit*=1.-.56*blocked*shaping;
              reflected*=1.-.43*blocked*shaping;
            }
            #endif
            // Keep a fight readable under the thickest leaves. Skin and
            // fabric take more of the lift, so both fighters stand out
            // from the trunks while the sunbeams keep their level.
            skylit*=2.3+.8*max(posed,.6*aboveFloor);
            // Apply the low spray once, after combining the openings.
            // Squaring its shadow inside each beam crushes the midtones.
            vec3 shafts=skylit*(1.-skyLoss)+directSun*exposure*leafPass+reflected;
            vec3 forest=mix(shafts,vec3(.54,.65,.52),smoothstep(4.,13.,z));
            lit=c*forest;
            float energy=dot(lit,vec3(.2126,.7152,.0722));
            // Preserve mask colour and skin texture in the hottest gaps.
            // Roll the three channels off together ahead of the film curve.
            float excess=max(energy-.36,0.);
            float brightGap=closeLight*openSun*leafPass*smoothstep(.23,.89,energy);
            // Let the open sun read as a pale highlight on a turning
            // shoulder. Leave the mask and shaded planes in colour.
            // Use the surface response only where depth is continuous.
            float shoulder=shaping*brightGap*mix(wrap,keySide,litSide);
            float silver=shoulder*smoothstep(.35,1.42,energy);
            float pale=.115+.11*sun*leafPass+.17*brightGap+.28*silver;
            float hot=clearBeam*smoothstep(.28,1.24,energy);
            lit=mix(lit,vec3(energy),min(.94,pale+.37*hot));
            float compression=2.35+1.12*woodlandFocus-.68*brightGap;
            float rolloff=inversesqrt(1.+mix(compression,.86-.45*beamCore,max(shoulder,hot))*excess);
            lit*=mix(1.,rolloff,mix(sun,1.,woodlandFocus));
            lit+=skylight(world)*vec3(1.,.96,.76);
            float shadeFloor=1.-smoothstep(.012,.19,energy);
            shadeScale=1.-.08*shadeFloor*woodlandFocus*(1.-sun*leafPass);
          }
          if(woods>.001){
            // Dilute the projected shadow on heavily defocused pixels.
            // The sky beyond a leaf has a different depth than its edge.
            vec3 soft=c*vec3(.316,.354,.269)+vec3(.005,.007,.004);
            // Hold the dark trunks apart from sunlit clearings in a
            // close shot without dimming distant scenery during travel.
            float skyGap=smoothstep(.058,.54,dot(c,vec3(.24,.61,.15)));
            soft*=mix(1.,.51+.65*skyGap,woodlandFocus);
            // Humid air fills the darkest trunks. A dark fighter needs
            // a lighter bank behind the shoulders to keep an outline.
            soft=soft*(1.+1.5*(1.-skyGap))+vec3(.017,.025,.018)*(1.-skyGap);
            // Beyond the focal plane use one exposure for sky gaps
            // and defocused leaves, regardless of the depth sample.
            float distant=smoothstep(.68,.99,blur);
            float gap=smoothstep(.12,.88,dot(c,vec3(.24,.61,.15)));
            soft=mix(soft,vec3(dot(soft,vec3(.24,.61,.15)))*vec3(1.07,1.08,.91),gap*.84);
            soft*=1.+gap*1.14;
            // Keep near bark dark, reveal layers of trunks beyond it.
            // Light caught in humid air is warmer toward the sun.
            vec3 viewRay=normalize(world-eyePosition);
            float backlit=pow(max(dot(viewRay,normalize(vec3(-.52,.52,-.44))),0.),3.);
            // Keep the first bank in silhouette against the opposite
            // shore. Build the haze through the deeper rows of trees.
            float haze=(.009+.35*path*path)*woodlandFocus;
            vec3 air=mix(vec3(.115,.151,.139),vec3(.38,.339,.202),backlit);
            // Leave narrow shafts of sky between dark trunks. Apply
            // the same curve to defocused foliage on either side of
            // a depth edge so an orbit cannot outline the branches.
            soft=mix(soft,air,haze*.52*(1.-.94*gap));
            soft*=mix(1.,.61+.84*smoothstep(.16,.76,gap),woodlandFocus);
            // Hold the opening behind the dark understory in daylight,
            // tapering the lift where the sky is already near white.
            soft+=vec3(.47,.481,.357)*sunlitAir*(1.-.73*gap);
            // Stop the beam at the visible surface. In defocus, average
            // the air column with the same taps that resolved the bark.
            if(woodlandFocus>.001){
              float travelMetres=length(world-eyePosition);
              float airDepth=mix(travelMetres,mistPath*travelMetres/max(z,.01),aperture);
              float column=shaftLength(viewRay,airDepth,groundY);
              vec3 lightDust=vec3(1.,.927,.735)*woodlandFocus*
                (.006+.021*backlit)*(1.-exp(-.51*column));
              lit+=lightDust*smoothstep(.5,2.7,z);
              soft+=lightDust*(1.-.87*gap);
            }
            lit*=shadeScale;
            c=mix(c,mix(lit,soft,smoothstep(.28,.91,blur)*.84+.16*distant),woods);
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
          c+=halo*vec3(.035,.032,.028)*(1.-.58*woods);
        }
        #endif
        float luma=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(luma),c,1.035);
        c*=mix(vec3(.925,.987,1.055),vec3(1.057,1.016,.954),smoothstep(.035,.86,luma));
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
    if(uniforms.moving.value)boundSweep(uniforms.moving.value)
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
    const [[gx,gz],[jx,jz]]=clearings
    const grove=1-T.MathUtils.smoothstep(Math.hypot(x-gx,z-gz),6,17)
    const distance=Math.hypot(x-jx,z-jz)
    const jungle=1-T.MathUtils.smoothstep(distance,29,65)
    const canopy=.81+.17*(1-T.MathUtils.smoothstep(distance,6,19))
    uniforms.woods.value=focus>100?0:(menu?.26:1)*Math.max(grove,canopy*jungle)
    uniforms.guardCount.value=uniforms.moving.value>0||(uniforms.woods.value>.001&&focus<7)
      ?sampleGuards(fighters):0
    // Measure both heads along the optical axis, in the same space
    // as the depth texture. Ease out before the five metre sampling
    // limit so a fighter leaving the shot cannot snap the lens back.
    let fightDepth=focus
    if(!menu&&uniforms.woods.value>.001&&focus<7){
      for(let i=0;i<uniforms.guardCount.value/2;i++){
        projected.copy(faces[i].pivot).applyMatrix4(camera.matrixWorldInverse)
        const depth=-projected.z
        fightDepth=Math.max(fightDepth,focus+headWeights[i]*Math.min(1.75,depth-focus))
      }
    }
    uniforms.fightDepth.value=fightDepth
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
