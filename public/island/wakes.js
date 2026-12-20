import * as T from 'three'
import {waterLevel,disturbRiver,driftRiver,driftImpacts} from './current.js'
import {earth,riverUnderpass} from './field.js'
import {scale} from './scale.js'
import {swashHeight} from './sandTracks.js'
import {poolLevel,poolInset} from './pools.js'

// Follow the final pose so a high kick, a missed swing or an idle boot
// above the water cannot leave a disturbance.
export function wakes(scene,low,bed,passage,sea,onBeach,bank){
  const {fluid,shoals,waveVertex,swellHeight}=sea
  const clock={value:0}
  const limit=low?8:16,count=low?18:38
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const tracks=new WeakMap(),point=new T.Vector3(),velocity=new T.Vector3()
  const joint=new T.Vector3()
  // Follow the leg up from the wet sole to the surface. The toe can
  // swing well ahead of the shin during a submerged step.
  function waterline(f,i,level){
    const [hip,knee,ankle]=f.targets.legs[i]
    for(const bone of [ankle,knee,hip,f.targets.chest]){
      bone.getWorldPosition(joint)
      if(joint.y>=level){
        const t=(level-point.y)/Math.max(.001,joint.y-point.y)
        point.lerp(joint,T.MathUtils.clamp(t,0,1))
        break
      }
      point.copy(joint)
    }
  }
  const pool=Array.from({length:limit},()=>({p:new T.Vector3(),age:2,v:new T.Vector3(),power:0}))
  const trail=Array.from({length:22},()=>({p:new T.Vector3(),age:2}))
  const lastStroke=new T.Vector3()
  let tail=0,tracking=false
  let cursor=0,frame=0
  const divisions=low?3:6
  const quad=new T.PlaneGeometry(2,2,divisions,divisions).rotateX(-Math.PI/2)
  const rings=new T.InstancedMesh(quad,new T.ShaderMaterial({
    uniforms:{t:clock,shoals:{value:shoals}},
    transparent:true,depthWrite:false,
    vertexShader:waveVertex+`varying vec2 coord;varying vec3 state;
      void main(){
        coord=position.xz;state=instanceColor;
        vec4 site=instanceMatrix*vec4(position,1.);
        if(instanceMatrix[3].y==0.&&length(site.xz)>240.){
          vec2 cell=floor(site.xz),f=fract(site.xz);
          bool upper=f.x+f.y>1.;
          if(upper){cell+=1.;f=1.-f;}
          float stepX=upper?-1.:1.;
          site.y+=(1.-f.x-f.y)*swellAt(cell).x
            +f.x*swellAt(cell+vec2(stepX,0.)).x+f.y*swellAt(cell+vec2(0.,stepX)).x;
        }
        site.y+=.012;
        gl_Position=projectionMatrix*modelViewMatrix*site;
      }`,
    fragmentShader:`varying vec2 coord;varying vec3 state;
      void main(){
        float age=state.x,power=state.y;
        float r=length(coord),a=atan(coord.y,coord.x);
        if(state.z>1.5){
          float drift=state.z+coord.y*1.6-age*3.;
          float x=abs(coord.x+.034*sin(3.*drift)+.018*sin(19.*coord.y+drift));
          float rim=exp(-92.*(x-.69)*(x-.69));
          float bubbles=.5+.24*sin(47.*coord.x+drift)+.26*sin(15.*coord.y-23.*x+drift);
          float froth=smoothstep(.27,.81,bubbles);
          float mask=(1.-smoothstep(.06,.98,abs(coord.y)))*(1.-smoothstep(.71,.96,x));
          float curl=rim*(.25+.75*froth)+.48*exp(-9.*x*x)*froth;
          gl_FragColor=vec4(mix(vec3(.026,.18,.19),vec3(.8,.96,.93),clamp(curl*1.8,0.,1.)),
            power*mask*(.09+.63*curl));
        }else if(state.z>.5){
          float contact=exp(-r*r*5.);
          gl_FragColor=vec4(.007,.049,.057,power*contact);
        }else{
          float chop=.025*sin(11.*a+age*5.)+.018*sin(17.*a-age*3.);
          float d=r+chop;
          float crest=exp(-pow(abs(d-.78)*22.,2.))+.46*exp(-pow(abs(d-.57)*32.,2.));
          float trough=exp(-pow(abs(d-.7)*12.,2.));
          float streak=.47+.26*sin(a*7.+age*6.)+.24*sin(a*13.+r*12.)+.18*sin(a*27.-age*9.);
          float broken=.16+.84*smoothstep(.27,.87,streak);
          vec3 tint=mix(vec3(.012,.087,.096),vec3(.86,.99,1.),min(1.,crest*1.4));
          gl_FragColor=vec4(tint,(.43*trough+.58*crest)*power*broken*(1.-smoothstep(.08,.92,age)));
        }
      }`
  }),limit+32+trail.length)
  rings.name='Surface wakes'
  rings.frustumCulled=false;rings.visible=false
  rings.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(rings)
  const transform=new T.Object3D(),state=new T.Color()
  function stamp(p,w,d,yaw,age,power,contact){
    transform.position.copy(p);transform.rotation.y=yaw
    transform.scale.set(w,1,d);transform.updateMatrix()
    rings.setMatrixAt(rings.count,transform.matrix)
    rings.setColorAt(rings.count++,state.setRGB(age,power,contact))
  }
  const g=new T.BufferGeometry(),seeds=[],birth=[],speed=[]
  for(let j=0;j<limit;j++)for(let i=0;i<count;i++){
    const a=i*2.4+j,r=.29+.95*((i*.618)%1)
    seeds.push(Math.cos(a)*r,.56+1.86*((i*.377)%1),Math.sin(a)*r)
    birth.push(0,0,-5,0);speed.push(0,0,0)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  g.setAttribute('source',new T.Float32BufferAttribute(birth,4))
  g.setAttribute('drift',new T.Float32BufferAttribute(speed,3))
  const spray=new T.Points(g,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 source;attribute vec3 drift;uniform float clock;
      varying float alpha;
      void main(){
        float age=clock-source.z;
        vec3 p=vec3(source.x,drift.z+.018,source.y)+position*age*source.w;
        p.xz+=drift.xy*age;
        p.y-=4.91*age*age;
        alpha=(.38+.34*fract(19.*position.y))*(1.-smoothstep(.33,.64,age))*smoothstep(0.,.035,p.y-drift.z);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((1.6+position.y*2.1)/max(.1,-eye.z),.7,4.5);
      }`,
    fragmentShader:`varying float alpha;
      void main(){vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(.91,.98,1.,alpha*(1.-smoothstep(.04,.25,dot(d,d))));}`
  }))
  spray.name='Contact spray';spray.frustumCulled=false;spray.visible=false;scene.add(spray)
  // Leave each patch in the water where the swimmer passed. Turning
  // or stopping changes the bow wave but cannot rotate the older wake.
  function advect(p,dt){
    if(p.y<=0||p.y===poolLevel)return
    driftRiver(p,bank(p.x/scale,p.z/scale),dt,clock.value)
    p.y=waterLevel(p.x,p.z)
  }
  function trailWake(f,dt){
    if(f?.swim>.55&&f.paddle>.17){
      const dx=f.p.x-lastStroke.x,dz=f.p.z-lastStroke.z
      const distance=Math.hypot(dx,dz)
      if(tracking&&distance>=.17&&distance<.7){
        const patch=trail[tail++%trail.length]
        patch.p.set(f.p.x,f.water,f.p.z)
        patch.yaw=Math.atan2(dx,dz)
        patch.age=0
        patch.strength=f.swim*f.paddle*(.74+.23*Math.cos(2*f.stroke))
        patch.phase=2+f.stroke%(2*Math.PI)
      }
      if(!tracking||distance>=.17)lastStroke.copy(f.p)
      tracking=true
    }else tracking=false
    for(const patch of trail){
      if(patch.age>=1.68)continue
      if(patch.age>0)advect(patch.p,dt)
      patch.age+=dt
      const age=patch.age
      const fade=T.MathUtils.smoothstep(age,.055,.29)*(1-T.MathUtils.smoothstep(age,.45,1.68))
      if(fade>0)stamp(patch.p,.39+.73*age,.265+.08*age,patch.yaw,age,patch.strength*fade,patch.phase)
    }
  }
  return (time,dt,eye,fighters,strokeSound,channelBed,player)=>{
    frame++;clock.value=time
    if(dt>0)driftImpacts(time,dt,bank)
    rings.count=0;spray.visible=false;rings.visible=false
    if(reduced.matches||!fighters.length){
      tracking=false
      for(const patch of trail)patch.age=2
    }else if(dt>0)trailWake(player,dt)
    if(!fighters.length||dt<=0){
      if(pool.some(item=>item.age<.92)){
        g.attributes.source.array.fill(0)
        g.attributes.source.needsUpdate=true
        for(const item of pool)item.age=2
      }
      return
    }
    let dirty=false
    for(const f of fighters){
      if(f.p.y>(f.water??0)+.62||f.p.distanceToSquared(eye)>196||passage(f.p.x,f.p.z))continue
      // Track hands before the last wading step leaves the bed. The
      // separate bone histories preserve the first wrist crossing and
      // the last lower-leg wake, including when climbing back out.
      const pull=T.MathUtils.smoothstep(f.swim||0,.18,.64)
      const step=1-T.MathUtils.smoothstep(f.swim||0,.32,.72)
      const legs=f.targets.legs.length
      for(let limb=0;limb<legs+f.targets.arms.length;limb++){
        const swimming=limb>=legs
        const strength=swimming?pull:step
        if(strength<=.001)continue
        const i=swimming?limb-legs:limb
        const [, ,boot,sole]=swimming?f.targets.arms[i]:f.targets.legs[i]
        const pad=f.targets.feet[i]
        if(swimming)boot.getWorldPosition(point)
        else if(pad.valid){
          // Let the lower end of the rolling boot break the surface
          // first. Blend across the sole to avoid a speed spike at pivot.
          const roll=T.MathUtils.smoothstep(pad.rear.y-pad.front.y,-.067,.067)
          point.lerpVectors(pad.rear,pad.front,roll)
        }else{
          boot.getWorldPosition(point)
          point.y-=sole
        }
        if(!swimming&&f.p.y<f.water){
          const surface=f.water===0?swellHeight(point.x,point.z,time):f.water
          if(point.y<surface)waterline(f,i,surface)
        }
        let prev=tracks.get(boot)
        if(!prev){
          prev={p:point.clone(),frame:-1,rest:0}
          tracks.set(boot,prev)
        }
        const {x,z}=point
        const water=waterLevel(x,z),radius2=x*x+z*z
        const ground=swimming&&riverUnderpass(x,z)?earth(x,z):swimming&&channelBed?channelBed(x,z):bed(x,z)
        // The run-up is a thin film painted onto the sloping beach.
        // Use the crest to decide which steps are wet, then emit from
        // the sand itself rather than a horizontal plane above it.
        const wash=water===0&&ground>=.018&&ground<.26&&
          radius2>=260*260&&radius2<=318*318&&onBeach?.(x,z)
        const level=wash?ground:water===0?swellHeight(x,z,time):water
        const depth=wash?swashHeight(x,z,time)-ground:level-ground
        const gap=point.y-level
        const lastGap=prev.gap??gap
        prev.gap=gap
        const wet=depth>(wash?0:-.018)&&point.y<level+.045
        if(wet&&!wash&&(!swimming||gap>-.16)){
          const yaw=!swimming&&pad.valid?Math.atan2(pad.front.x-pad.rear.x,pad.front.z-pad.rear.z):f.root.rotation.y
          stamp({x,y:water,z},.24,.39,yaw,0,.72*strength,1)
        }
        // A fast hand can cross the surface in one render. Interpolate
        // the crossing instead of following the hand below the water.
        const entering=gap<=0
        const stroke=swimming&&depth>.04&&entering!==(lastGap<=0)
        if(prev.frame===frame-1&&(swimming?stroke:wet)&&time>=prev.rest){
          velocity.subVectors(point,prev.p).multiplyScalar(1/dt)
          const speed=velocity.length()
          if(speed<25&&(stroke?speed>.54:speed>1.1&&(prev.p.y>level+.035||velocity.y<-.61||speed>2.4))){
            prev.rest=time+(stroke?.14:.235)
            if(stroke)strokeSound?.(point,speed*strength,entering)
            if(reduced.matches){
              prev.frame=frame;prev.p.copy(point)
              continue
            }
            const index=cursor++%limit,item=pool[index]
            item.age=0;item.p.set(x,level,z)
            if(stroke)item.p.lerpVectors(prev.p,point,lastGap/(lastGap-gap))
            // The ring follows the surface. Spray leaves the moving
            // surface once and keeps its launch elevation in flight.
            const launch=stroke?item.p.y:level
            if(!wash)item.p.y=water
            item.power=strength*Math.min(1.19,.49+.064*speed+.047*Math.abs(velocity.y))
            if(stroke&&!entering)item.power*=.66
            if(stroke&&water>0)disturbRiver(item.p,time,item.power)
            item.wash=wash
            if(wash)item.power*=.28+.58*T.MathUtils.smoothstep(depth,0,.15)
            item.v.copy(velocity).multiplyScalar(.105).clampLength(0,1.07)
            if(!wash&&water===0)fluid.displace(item.p.x/scale,item.p.z/scale,.61,.036*item.power)
            for(let j=index*count;j<(index+1)*count;j++){
              g.attributes.source.setXYZW(j,item.p.x,item.p.z,time,item.power)
              g.attributes.drift.setXYZ(j,item.v.x,item.v.z,launch)
            }
            dirty=true
          }
        }
        prev.frame=frame;prev.p.copy(point)
      }
    }
    if(dirty)g.attributes.source.needsUpdate=g.attributes.drift.needsUpdate=true
    for(const item of pool){
      if(reduced.matches)item.age=2
      if(item.age>=.92)continue
      if(item.age<.63)spray.visible=true
      // On sand the droplets fall back into the moving sheet. Keep
      // expanding rings and current drift on open water only.
      if(item.wash){item.age+=dt;continue}
      const r=.15+item.age*(1.13-.37*item.age)
      const drift=Math.min(1,Math.hypot(item.v.x,item.v.z))
      const stretch=drift*(1-T.MathUtils.smoothstep(item.age,.14,.73))
      const poolFade=item.p.y===poolLevel?T.MathUtils.smoothstep(poolInset(item.p.x,item.p.z),.075,.075+r):1
      stamp(item.p,r,r*(1.09+.49*stretch),Math.atan2(item.v.x,item.v.z),item.age,item.power*poolFade,0)
      const carry=Math.exp(-item.age*6)*dt
      item.p.x+=carry*item.v.x
      item.p.z+=carry*item.v.z
      if(item.p.y===poolLevel){
        if(poolInset(item.p.x,item.p.z)<=.075)item.age=2
      }else advect(item.p,dt)
      item.age+=dt
    }
    if(rings.count){
      rings.visible=true
      rings.instanceMatrix.needsUpdate=rings.instanceColor.needsUpdate=true
    }
  }
}
