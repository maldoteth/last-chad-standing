import * as T from 'three'
import {scale} from './scale.js'
import {waterOptics,surfaceFilm} from './waterOptics.js'
import {poolInset,poolLevel} from './pools.js'

// The channel has one vertex per atlas unit and drops into the sea
// along its last seven columns. Match the mesh between those vertices.
export const channelHeight=x=>.39-.43*T.MathUtils.smoothstep(x,36,43)
const streamSpeed=.64
const impactBuffer=()=>Array.from({length:6},()=>new T.Vector4(0,0,-10,0))
const impacts=impactBuffer()
export const poolImpacts=impactBuffer()
let nextImpact=0,nextPool=0
export function disturbRiver(point,time,power){
  if(point.y===poolLevel){
    poolImpacts[nextPool].set(point.x,point.z,time,power)
    nextPool=(nextPool+1)%poolImpacts.length
    return
  }
  impacts[nextImpact].set(point.x,point.z,time,power)
  nextImpact=(nextImpact+1)%impacts.length
}
const ripple=new T.Vector3()
export function driftImpacts(time,dt,bank){
  for(const hit of impacts){
    const age=time-hit.z
    if(age<=0||age>1.26)continue
    ripple.set(hit.x,0,hit.y)
    driftRiver(ripple,bank(hit.x/scale,hit.y/scale),Math.min(dt,age),time)
    hit.x=ripple.x;hit.y=ripple.z
  }
}
// The same bend and downstream speed drive the swimmer and the ripples.
export function driftRiver(p,bank,seconds,time){
  const u=p.x/scale,v=p.z/scale
  if(bank>=1.46||u>=44)return
  const run=Math.max(0,u+16)
  const slope=3.045*Math.exp(-.145*run)+.3255*Math.cos(.31*run)
  const strength=T.MathUtils.smoothstep(run,0,3)*(1-T.MathUtils.smoothstep(u,36,44))
  const speed=streamSpeed*strength/Math.hypot(1,slope)
  const step=seconds*(1-.76*T.MathUtils.smoothstep(bank,.38,1.46))
  let dx=0,dz=0,total=0
  // The falling sheets spread outward on impact. Average overlapping
  // sheets so a swimmer can still push upstream between two outlets.
  if(Math.abs(u+16)<7&&Math.abs(v+35.5)<4){
    for(let i=0;i<inlets.length;i++){
      const site=inlets[i],timing=chuteTimings[i]
      const x=u-site.x-T.MathUtils.clamp(u-site.x,-site.z*.74,site.z*.74)
      const z=v-site.y,r=Math.hypot(x,z)
      if(r>=2.38)continue
      const energy=1-T.MathUtils.smoothstep(r,.22,2.38)
      const t=time-timing.x-r*(12/5.6),phase=timing.y
      const wave=Math.sin(3.21*t+phase+.62*Math.sin(1.43*t+phase*.47))
      const pulse=T.MathUtils.smoothstep(wave+.31*Math.sin(6.91*t+phase),-.46,.92)
      const flow=energy*(.48+.65*pulse)/Math.max(.18,r)
      dx+=x*flow;dz+=z*flow
      total+=energy
    }
  }
  p.x+=step*(speed+dx/Math.max(1,total))
  p.z+=step*(slope*speed+dz/Math.max(1,total))
}
export const falls=[[-18.54,-37.37,1.41,5.25],[-17.95,-37.49,.88,6.3],[-16.32,-37.59,1.84,6.82],[-14.46,-37.56,1.36,5.98],[-13.82,-37.32,.79,4.72]]
// Seconds since release at the lip, shared by falling ribbons and
// the rings moving out from their impact on the pool.
export const chutePulse=`
  float chuteSurge(float release,float phase){
    float wave=sin(3.21*release+phase+.62*sin(1.43*release+phase*.47));
    return smoothstep(-.46,.92,wave+.31*sin(6.91*release+phase));
  }
`
// Intersect the falling sheet with the river surface, using the same
// lateral spread and lip curvature as the visible ribbon.
export function poolEntry(index,u){
  const [x,z,width,h]=falls[index%falls.length]
  const t=Math.sqrt(1-channelHeight(x)/(4*h))
  const phase=x*scale*5.71,lane=u*9+phase
  const px=x+(u-.5)*(width+.74*t*t)+.18*Math.cos(phase)*t
  const pz=z+1.94*t+.155*Math.sin(lane)+.093*Math.cos(lane*3+t)
  return new T.Vector3(px,pz,width*.5)
}
const inlets=falls.map((_,i)=>poolEntry(i,.5))
export const chuteTimings=falls.map(([x,,,h])=>
  new T.Vector2(Math.sqrt(2*(4*h-channelHeight(x))/9.81),x*scale*5.71))
export function waterLevel(x,z){
  if(z>16&&z<30&&poolInset(x,z)>.075)return poolLevel
  const u=x/scale,v=z/scale
  if(u< -24||u>44||v< -38.7||v> -7)return 0
  const radius=Math.hypot(u,v)
  if(radius>46||radius>42&&Math.abs(v+14)>2.25)return 0
  const column=Math.floor(u)
  return Math.max(0,T.MathUtils.lerp(channelHeight(column),channelHeight(column+1),u-column))
}

export function sprayRock(material,time){
  const lips=falls.map(([x,z,w,h])=>new T.Vector4(x*scale,z*scale,w*scale*.5,h*4))
  material.onBeforeCompile=shader=>{
    shader.uniforms.lips={value:lips}
    shader.uniforms.sprayTime=time
    shader.fragmentShader=chutePulse+`
      uniform vec4 lips[5];
      uniform float sprayTime;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      // Sample in metres so grit stays the same size from the small
      // ledges to the largest buttresses. Blend across tilted faces.
      vec3 cliffPoint=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec3 cliffAxis=normalize(cross(dFdx(cliffPoint),dFdy(cliffPoint)));
      vec3 weights=cliffAxis*cliffAxis;
      weights*=weights;
      weights/=max(.001,dot(weights,vec3(1.)));
      vec3 pRock=cliffPoint*.213;
      vec3 grit=texture2D(map,pRock.zy).rgb*weights.x
               +texture2D(map,pRock.xz).rgb*weights.y
               +texture2D(map,pRock.xy).rgb*weights.z;
      diffuseColor.rgb*=grit;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Follow each ribbon out from its lip. Spray spreads toward
      // the foot of the wall and lingers between surges.
      float film=0.;
      for(int i=0;i<5;i++){
        vec4 lip=lips[i];
        float dropHeight=max(0.,lip.w-cliffPoint.y);
        float age=sqrt(2.*dropHeight/9.81);
        float t=min(1.,sqrt(dropHeight/lip.w));
        float pulse=chuteSurge(sprayTime-age,lip.x*5.71);
        vec2 delta=cliffPoint.xz-lip.xy;
        delta.x=max(0.,abs(delta.x)-lip.z-2.405*t*t);
        delta.y-=12.61*t;
        float dist=length(delta*vec2(1.,.58));
        float mist=1.-smoothstep(.7,3.8+6.2*t*t+1.15*pulse,dist);
        film=max(film,mist*(.76+.24*pulse)*(1.-smoothstep(lip.w,lip.w+1.6,cliffPoint.y)));
      }
      float grain=dot(grit,vec3(.27,.56,.17));
      float stain=sin(cliffPoint.x*1.35+.37*sin(cliffPoint.y)+cliffPoint.z*.75);
      float moss=smoothstep(.32,.91,cliffAxis.y+.28*stain+.52*(grain-.28))*(1.-film*.76);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.29,.085)*grain,.71*moss);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.54,.56),film);
      roughnessFactor=mix(roughnessFactor,.24+.19*grain,film);
    `)
  }
  return material
}

// Store the height of the rendered riverbed in a narrow strip from the
// pool to the estuary. Decks and walkways never enter the depth field.
export function current(floor,time,gravel,riverMaps){
  const w=544,h=264,bytes=new Uint8Array(w*h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i+.5)/8-24,z=(j+.5)/8-40
    bytes[j*w+i]=Math.round(255*T.MathUtils.clamp((floor(x,z)+2.5)/3.2,0,1))
  }
  const bed=new T.DataTexture(bytes,w,h,T.RedFormat)
  bed.magFilter=bed.minFilter=T.LinearFilter
  bed.needsUpdate=true
  const water=new T.MeshStandardMaterial({color:0x1b504b,roughness:.39,metalness:.014})
  water.onBeforeCompile=shader=>{
    shader.uniforms.flow=time
    shader.uniforms.riverHits={value:impacts}
    shader.uniforms.bedLevel={value:bed}
    Object.assign(shader.uniforms,riverMaps)
    shader.uniforms.bankStone={value:gravel}
    shader.uniforms.fallSites={value:inlets}
    shader.uniforms.chuteTiming={value:chuteTimings}
    shader.fragmentShader=waterOptics+surfaceFilm+chutePulse+`
    uniform float flow;
    uniform vec4 riverHits[6];
    uniform sampler2D bedLevel;
    uniform sampler2D riverStone,riverRelief,riverSky,bankStone;
    uniform float bedReady,skyReady;
    uniform vec3 fallSites[5];
    uniform vec2 chuteTiming[5];
    float foamSeed(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
      v+=dot(v,v.yzx+19.19);
      return fract((v.x+v.y)*v.z);
    }
    float eddy(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(foamSeed(i),foamSeed(i+vec2(1.,0.)),f.x),
                 mix(foamSeed(i+vec2(0.,1.)),foamSeed(i+1.),f.x),f.y);
    }
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      p.xz/=6.5;
      if(p.z< -38.7||length(p.xz)>46.)discard;
      if(length(p.xz)>42.&&abs(p.z+14.)>2.25)discard;
      float level=texture2D(bedLevel,(p.xz+vec2(24.,40.))/vec2(68.,33.)).r*3.2-2.5;
      float depth=max(0.,p.y-level);
      float run=max(0.,p.x+16.);
      float bend=exp(-.145*run);
      vec2 tangent=normalize(vec2(1.,3.045*bend+.3255*cos(run*.31)));
      // Express propagation in metres per second. Let slower
      // pockets shear away from the centre of the current.
      float downstream=smoothstep(0.,3.,run)*(1.-smoothstep(36.,44.,p.x));
      float along=p.x+.8*p.z-flow*${streamSpeed}/6.5;
      float crossFlow=(p.z+14.+21.*bend-1.05*sin(run*.31))*tangent.x;
      vec2 st=vec2(along,crossFlow);
      float swell=eddy(st*vec2(1.2,3.8));
      float chop=eddy(st*vec2(4.2,16.)+vec2(-flow*.54,2.3*swell));
      vec2 across=vec2(-tangent.y,tangent.x);
      // Advect in channel coordinates so neighbouring ripples stay
      // coherent even after a long match around a bend.
      vec2 metres=vec2(along*6.5,crossFlow*6.5);
      float grain=eddy(metres*4.+2.2*vec2(chop,swell));
      float riffle=eddy(metres*vec2(1.63,3.9)+vec2(swell,chop));
      float resolved=1.-smoothstep(.08,.36,length(fwidth(metres)));
      grain=mix(.5,grain,resolved);
      float surge=0.,band=0.,whitewater=0.;
      vec2 wash=vec2(0.),outflow=vec2(0.);
      if(abs(p.x+16.)<7.&&abs(p.z+35.5)<4.){
        float weight=0.;
        for(int i=0;i<5;i++){
          vec3 inlet=fallSites[i];
          vec2 offset=p.xz-inlet.xy;
          offset.x-=clamp(offset.x,-inlet.z*.74,inlet.z*.74);
          float r=length(offset);
          float energy=1.-smoothstep(.22,2.38,r);
          // A crest travels at just over three metres per second.
          // Trace it back through free fall to the water at the lip.
          float release=flow-chuteTiming[i].x-r*(12./5.6);
          float pulse=chuteSurge(release,chuteTiming[i].y);
          float crest=sin(r*12.-flow*5.6+1.7*swell+float(i))*(.64+.65*pulse);
          whitewater=max(whitewater,energy*pulse*(1.-smoothstep(.06,1.43,r)));
          band+=energy*crest;
          wash+=offset/max(.05,r)*energy*crest;
          outflow+=offset/max(.18,r)*energy*(.48+.65*pulse);
          weight+=energy;
          surge=max(surge,energy);
        }
        band/=max(1.,weight);
        wash/=max(1.,weight);
        outflow/=max(1.,weight);
      }
      vec2 wave=tangent*(chop-.5+.82*(riffle-.5))+across*(swell-.5+grain-.5);
      wave*=.69+.31*downstream;
      // Transport each hand entry with the current. The reflected bank
      // bends around the ripple even after the initial splash subsides.
      float churn=0.;
      for(int i=0;i<6;i++){
        vec4 hit=riverHits[i];
        float age=flow-hit.z;
        if(age<0.||age>1.26)continue;
        vec2 delta=p.xz*6.5-hit.xy;
        float d2=dot(delta,delta);
        if(d2>4.)continue;
        float radius=sqrt(d2);
        float front=radius-.08-1.28*age;
        float energy=hit.w*(1.-smoothstep(.0,1.26,age))*exp(-22.*front*front);
        wave+=delta/max(.04,radius)*sin(23.*front)*energy*1.35;
        churn+=energy*smoothstep(.28,.78,grain)*(.84-.52*age);
      }
      wave+=.54*wash;
      float filmLod=clamp(log2(max(1.,839.*length(fwidth(p.xz*6.5)))),0.,6.4);
      if(filmReady>.5&&resolved>.0){
        vec2 localFlow=tangent*${streamSpeed}*downstream+outflow;
        vec2 ripple=capillarySlope(p.zx*6.5,flow,localFlow.yx,filmLod,
          clamp(.27+.44*downstream+surge+churn,0.,1.));
        wave+=ripple.yx*resolved*4.4;
      }
      normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*(.18+.17*surge));
      vec3 toEye=normalize(vViewPosition);
      float incidence=clamp(dot(normal,toEye),0.,1.);
      float sky=dielectric(incidence);
      // Bend the view through the moving interface, then refine the
      // intersection against the sloping bank. Keep the bed world-fixed.
      vec3 through=refract(-toEye,normal,.7502)*mat3(viewMatrix);
      float vertical=max(.32,-through.y);
      vec2 riverSite=p.xz*6.5;
      vec2 probe=p.xz+through.xz*(depth/(vertical*6.5));
      float bedY=texture2D(bedLevel,(probe+vec2(24.,40.))/vec2(68.,33.)).r*3.2-2.5;
      float pathLength=clamp(p.y-bedY,.45*depth,1.55*depth)/vertical;
      vec2 bottom=riverSite+through.xz*pathLength;
      vec3 gravelTint;
      if(bedReady>.5){
        vec2 bedUv=bottom*.615;
        vec3 grit=texture2D(riverStone,bedUv).rgb;
        vec2 relief=texture2D(riverRelief,bedUv).xy-.5;
        vec3 bedNormal=normalize(vec3(relief.x*1.72,1.,-relief.y*1.72));
        float lightBed=max(0.,dot(bedNormal,normalize(vec3(-.52,.87,-.44))));
        float silt=smoothstep(.33,.64,eddy(bottom*.107)+.34*(eddy(bottom*.68)-.5));
        gravelTint=pow(grit,vec3(2.15))*mix(vec3(.89,.92,.935),vec3(1.275,1.038,.821),silt);
        gravelTint*=.41+1.12*lightBed;
      }else{
        gravelTint=vec3(.058,.048,.029)+texture2D(bankStone,bottom*.71).rgb;
      }
      float caustic=1.-smoothstep(.014,.108,abs(.58*riffle+.42*chop-.5));
      gravelTint*=.83+.58*caustic*resolved*smoothstep(.04,.31,depth);
      vec3 clarity=exp(-pathLength*vec3(2.42,1.35,1.64));
      vec3 scatter=mix(vec3(.008,.049,.057),vec3(.031,.106,.084),swell);
      diffuseColor.rgb=mix(scatter*(.7+.51*swell),gravelTint,clarity);
      // Sample the opposite bank in the reflected view direction.
      // Sloping banks occlude open sky in the outer lanes.
      vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      vec2 reach=reflected.xz*(1.36+.42*chop)/max(.35,reflected.y);
      float bank=texture2D(bedLevel,(p.xz+reach+vec2(24.,40.))/vec2(68.,33.)).r;
      float canopy=smoothstep(.28,.64,bank*3.2-2.5+.14*(riffle-.5));
      vec3 mirror=mix(vec3(.46,.63,.78),vec3(.037,.072,.043),canopy);
      if(skyReady>.5){
        vec2 envUv=vec2(.5+atan(-reflected.x,-reflected.z)*.159154943,
          .5-asin(clamp(reflected.y,-1.,1.))*.318309886);
        vec3 env=textureLod(riverSky,envUv,.83+.63*filmLod+1.4*surge).rgb;
        vec3 radiance=(exp2(env*12.)-1.)/60.;
        radiance*=mix(vec3(.676,.823,.802),vec3(.919,.946,.934),
          smoothstep(.15,2.,dot(radiance,vec3(.2126,.7152,.0722))));
        mirror=mix(mirror,radiance/(1.+.39*radiance),.87-.46*canopy);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,mirror,.73*sky);
      diffuseColor.rgb*=1.-.24*canopy;
      float edge=1.-smoothstep(.008,.108,depth+.038*(.5-chop));
      float lace=smoothstep(.42,.76,.56*chop+.28*grain+.16*swell);
      float drift=smoothstep(.66,.9,chop*.43+riffle*.41+grain*.16);
      float streak=1.-smoothstep(.012,.086,abs(.48-riffle+.17*(swell-.5)));
      float bubbles=surge*(.17+.29*band+.29*grain+.24*lace)+edge*lace*(.21+.79*riffle)
        +drift*(.05+.27*streak)*(.26+.74*resolved);
      bubbles+=whitewater*(.14+.26*riffle);
      bubbles+=churn;
      if(resolved>.0&&bubbles>.003){
        vec2 q1,q2;
        vec2 bulk=vec2(${streamSpeed},0.);
        float bankGap=min(abs(crossFlow),length(p.xz+vec2(16.,35.))-1.9);
        vec2 transport=(tangent*${streamSpeed}*downstream+outflow)*(1.-.76*smoothstep(.38,1.46,bankGap));
        float weight=filmFlow(riverSite,flow,bulk,transport+wave*.31,q1,q2);
        vec2 gain=filmContrast(length(q2-q1),weight);
        vec2 scaleFilm=vec2(1.29,.521);
        float strands=mix(eddy(q1*scaleFilm),eddy(q2*scaleFilm),weight)-.5;
        float beads=mix(eddy(q1*5.7),eddy(q2*5.7),weight)-.5;
        float strandMask=smoothstep(-.26,.24,strands*gain.x+.55*beads*gain.y);
        if(filmReady>.5){
          float cells=foamFilm(q1.yx,q2.yx,weight,gain,filmLod);
          strandMask=mix(strandMask,cells,.89);
          bubbles+=cells*(.47*whitewater+.24*surge+.11*churn+.21*edge);
        }
        bubbles*=mix(1.,.32+1.47*strandMask,resolved);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.7,.66),clamp(bubbles,0.,1.));
    `).replace('#include <opaque_fragment>',`
      // Compress the reflected sun on the shallow upstream bend.
      vec3 spec=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      outgoingLight-=spec;
      outgoingLight+=spec/(1.+2.6*spec);
      #include <opaque_fragment>
      // The lens reads the same signed slope as the sea. Break up the
      // reflected scene where whitewater covers the moving surface.
      vec3 worldEye=toEye*mat3(viewMatrix);
      float slope=clamp(dot(wave,worldEye.xz)*.36+.12*(chop-.5),-.24,.24);
      gl_FragColor.a=mix(.35+slope*.21/waterRayScale(p.xz*6.5),1.,smoothstep(.11,.68,bubbles));
    `)
  }
  return water
}
