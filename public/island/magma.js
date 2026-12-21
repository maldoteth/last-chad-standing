import * as T from 'three'
import {brokenCorner,fallenArch,rockCycles,impactStation} from './gateArches.js'

// The same lips feed the cataracts, the hot upwellings and the ejecta.
// The optional last coordinate locates a rock spur above the lake as
// a fraction of the full drop. Basalt and lava share that elevation.
export const lips=[[-2.48,5.8,29,.68],[-2.32,2.1,24],[2.04,4.2,27,.49],[2.93,3.7,36],[-1.3,3,22]]
export const lavaWidth=9,lavaHeight=12
// Longer feeds release broader, less frequent surges. Keep the two
// chambers on the same source rhythm without changing free fall.
const fastFeed=4.46,slowFeed=2.83
export function feedRate(height){
  return T.MathUtils.lerp(fastFeed,slowFeed,T.MathUtils.smoothstep(height,20,38))
}
// Invert distance = launch speed * time + gravity * time² / 2.
// The same parcel passes a point on the stream and lights the rock
// beside it. Distance is measured from each lip in world metres.
export const fallMotion=`
  float feedRate(float metres){
    float height=metres>100.?metres/${lavaHeight.toFixed(1)}:metres;
    return mix(${fastFeed},${slowFeed},smoothstep(20.,38.,height));
  }
  float lavaPhase(float dropMetres,float heightMetres,float seconds){
    float elapsed=(sqrt(4.+19.62*max(0.,dropMetres))-2.)/9.81;
    return feedRate(heightMetres)*(elapsed-seconds)+.73*heightMetres;
  }
`
// Local x/z, time offset and cycle length. The reflected light, molten
// surface and ejected droplets all follow the same eruption.
export const vents=[new T.Vector4(-6.8,14.4,0,5.6),new T.Vector4(7.7,17.1,2.4,6.8)]
// Track the hottest part of the spray after the first drops leave
// the pool. Both chambers use local metres and their own eruption clock.
export function sprayCentre(age){
  const t=Math.max(0,age-.245)
  return 3.43+Math.max(0,t*(12.4-4.905*t))
}
export function sprayPower(age){
  return T.MathUtils.smoothstep(age,0,.32)*(1-T.MathUtils.smoothstep(age,1.35,2.77))
}
const pressure=`
  uniform float eruption;
  uniform vec4 vents[2];
  float ring(float r,float age){
    float front=r-1.37*age;
    return exp(-front*front*1.86)*(1.-smoothstep(1.,3.6,age));
  }
`
const lakeLevel=pressure+`
  uniform float clock;
  float poolHeight(vec2 basin,float flow,float pulse){
    float h=.18*sin(basin.x*.85+flow)*cos(basin.y*.63-flow*.74)
      +.067*sin(basin.y*2.+basin.x+flow);
    for(int i=0;i<2;i++){
      float age=mod(pulse+vents[i].z,vents[i].w);
      float r=length(basin-vents[i].xy);
      float uplift=smoothstep(0.,.31,age)*(1.-smoothstep(.38,1.3,age));
      h+=.88*exp(-r*r*.74)*uplift+.29*ring(r,age)*smoothstep(0.,.19,age);
    }
    return h;
  }
`
const field=`
  uniform float clock;
  uniform sampler2D stone;
  float hash21(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float crustNoise(vec2 p){
    vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
    return mix(mix(hash21(a),hash21(a+vec2(1.,0.)),b.x),
               mix(hash21(a+vec2(0.,1.)),hash21(a+1.),b.x),b.y);
  }
  float lobe(vec2 p){
    mat2 spin=mat2(1.76,1.32,-1.32,1.76);
    return .54*crustNoise(p)+.29*crustNoise(spin*p)+.17*crustNoise(spin*spin*p);
  }
  vec3 thermal(float m){
    vec3 c=mix(vec3(.012,.005,.006),vec3(.48,.025,.003),smoothstep(.06,.59,m));
    c+=vec3(3.1,.24,.009)*smoothstep(.49,.84,m);
    c+=vec3(2.6,1.33,.12)*smoothstep(.74,1.06,m);
    return c;
  }
`

// Two shallow faults carry heat down the south ramp. Follow each row
// of the ground lattice so the banks hide the sides of the moving rock.
// Five fissures on each bank, staggered by two terrain cells.
// The mouth, the airborne fragments and the light share one cycle.
export const channelPulse=`
  // Signed seconds from impact, with enough lead time for the fall.
  float rockAge(float side,float seconds){
    return mod(seconds+(side<0.?${rockCycles[0].offset}:${rockCycles[1].offset}),
      side<0.?${rockCycles[0].period}:${rockCycles[1].period})-4.;
  }
  float fractureAge(float z,float seconds){
    return mod(seconds+mod(z*.273,7.3),7.6+1.4*sin(z*.13));
  }
  float fractureHeat(vec2 site,float seconds){
    float first=site.x<0.?299.:325.;
    float z=first+65.*clamp(floor((site.y-first)/65.+.5),0.,4.);
    float gap=abs(site.y-z);
    float impact=rockAge(site.x,seconds);
    float splash=smoothstep(-.04,.12,impact)*(1.-smoothstep(.17,1.63,impact))*
      (1.-smoothstep(.5,8.,abs(site.y-${impactStation.toFixed(1)})));
    if(gap>25.)return splash;
    float age=fractureAge(z,seconds);
    return max(splash,smoothstep(0.,.42,age)*(1.-smoothstep(.72,3.2,age))*(1.-smoothstep(1.,25.,gap)));
  }
`

export const rampChannel={first:20,last:50,centre:26,half:9,drop:.905}
export function rampFlows(root,stone,clock,spacing,floor,low){
  const positions=[],indices=[]
  const {first:start,last,centre,half,drop}=rampChannel
  for(const side of [-1,1]){
    const first=positions.length/3
    for(let i=start;i<=last;i++){
      const z=i*spacing,y=floor(z)-drop
      positions.push(side*centre-half,y,z,side*centre+half,y,z)
      const j=first+2*(i-start)
      if(i>start)indices.push(j-2,j,j-1,j-1,j,j+1)
    }
  }
  const strip=new T.BufferGeometry()
  strip.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  strip.setIndex(indices)
  const material=new T.ShaderMaterial({
    uniforms:{clock,stone:{value:stone.map},fallen:{value:fallenArch}},
    vertexShader:`varying vec3 channel;varying float rangeToEye;
      void main(){
        channel=position;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        rangeToEye=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:field+channelPulse+`varying vec3 channel;varying float rangeToEye;
      uniform vec4 fallen[${fallenArch.length}];
      void main(){
        float side=sign(channel.x);
        float s=channel.z+side*87.;
        float bend=.81*sin(s*.113)+.26*sin(s*.46);
        float x=abs(channel.x)-26.+bend;
        float edge=smoothstep(1.7,4.7,abs(x));
        float speed=mix(1.42,.51,edge);
        // Move broad cooling slabs together. Shear the molten threads
        // along their edges without stretching the crust over time.
        vec2 p=vec2(x*.55,(s-clock*1.72)*.32);
        // Split the moving crust at the upstream face, exposing a hot
        // rim and two streams that reunite below the fallen masonry.
        float scour=0.;
        if(channel.z>379.&&channel.z<424.){
          for(int i=0;i<${fallenArch.length};i++){
            vec4 stoneSite=fallen[i];
            vec2 d=channel.xz-stoneSite.xy;
            float across=d.x*side;
            float endGap=abs(d.y)-stoneSite.z;
            float reach=(1.-smoothstep(0.,d.y<0.?4.:9.,endGap))*
              (1.-smoothstep(1.7,4.9,abs(across)));
            p.x-=.72*clamp(across,-1.,1.)*reach;
            float rim=length(max(vec2(abs(across)-1.61,endGap),0.));
            scour=max(scour,(1.-smoothstep(.15,1.53,rim))*
              (1.-.56*smoothstep(-stoneSite.z,stoneSite.z,d.y)));
          }
        }
        float fold=lobe(p*.61);
        vec2 q=p+vec2(fold,.39*sin(2.1*fold+p.x));
        float crust=lobe(q);
        float seams=1.-smoothstep(.017,.073,abs(crust-.48));
        float grain=texture2D(stone,q*.31).g;
        float thread=crustNoise(vec2(x*2.7+fold,s*.68-speed*clock));
        float heat=.61+.37*fold+.21*thread+.27*seams-.37*edge;
        heat-=.58*smoothstep(.48,.62,crust+.11*grain);
        heat+=scour*(.36+.44*thread);
        heat+=.89*fractureHeat(channel.xz,clock/.61)*exp(-x*x*.41)*(1.-edge);
        float mouth=smoothstep(260.,286.,channel.z)*(1.-smoothstep(621.,650.,channel.z));
        vec3 glow=thermal(heat*mouth);
        glow+=vec3(.16,.085,.068)*grain*(1.-smoothstep(.25,.65,heat*mouth));
        float haze=1.-exp(-.0016*rangeToEye);
        gl_FragColor=vec4(mix(glow,vec3(.19,.084,.057),haze),1.);
      }`
  })
  root.add(new T.Mesh(strip,material))
  // Throw dense clumps first, then a fan of fine spray. Release at
  // exact strip vertices so the jets stay seated on the sloping flow.
  const clasts=new T.InstancedBufferGeometry()
  clasts.setAttribute('position',new T.IcosahedronGeometry(1,0).attributes.position)
  const mouths=[],launch=[],count=low?18:48
  for(const side of [-1,1])for(let i=0;i<=5;i++){
    const z=i===5?impactStation:(side<0?299:325)+65*i
    for(let j=0;j<count;j++){
      const a=j*2.4+z,d=j/count
      const spread=.24+1.34*d
      mouths.push(side*26,floor(z)-.905,z,d)
      launch.push(Math.sin(a)*spread,5.6+9.4*Math.sin(a*3.1)**2,
        .56+Math.cos(a)*spread,.062+.27*(1-d)**3)
    }
  }
  clasts.setAttribute('mouth',new T.InstancedBufferAttribute(new Float32Array(mouths),4))
  clasts.setAttribute('launch',new T.InstancedBufferAttribute(new Float32Array(launch),4))
  clasts.instanceCount=mouths.length/4
  const jets=new T.Mesh(clasts,new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:channelPulse+`
      uniform float clock;
      attribute vec4 mouth,launch;
      varying float warmth;
      void main(){
        float age=mouth.z==${impactStation.toFixed(1)}?rockAge(mouth.x,clock/.61)-mouth.w*.26:
          fractureAge(mouth.z,clock/.61)-.33-mouth.w*.56;
        float t=max(0.,age);
        vec3 p=mouth.xyz+launch.xyz*t;
        p.y-=4.905*t*t;
        float scale=launch.w*smoothstep(0.,.055,t)*(1.-smoothstep(2.*launch.y/9.81,2.*launch.y/9.81+.14,t));
        float spin=mouth.w*19.+t*6.;
        vec3 chip=position*vec3(.87,1.58,.91);
        chip.xy=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*chip.xy;
        warmth=(1.-smoothstep(.16,3.35,t))*(.82+.18*position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+chip*scale,1.);
      }`,
    fragmentShader:`varying float warmth;
      void main(){
        gl_FragColor=vec4(.28+2.7*warmth,.027+.69*warmth*warmth,.009+.088*warmth,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  clasts.boundingSphere=new T.Sphere(new T.Vector3(0,94,442),167)
  root.add(jets)
  // The fragment at the centre of each fan reaches the stream at
  // age zero. Smaller pieces shear off later and trail the main block.
  const debris=new T.InstancedBufferGeometry()
  const rock=new T.IcosahedronGeometry(1,0)
  debris.setAttribute('position',rock.attributes.position)
  debris.setAttribute('normal',rock.attributes.normal)
  const seeds=[],starts=[],pieces=low?7:19
  for(const side of [-1,1]){
    const corner=brokenCorner(side,floor)
    for(let i=0;i<pieces;i++){
      const a=i*2.4,d=i/pieces
      starts.push(corner.x,corner.y,corner.z,floor(impactStation)-.905)
      seeds.push(26*side+1.85*d*Math.cos(a),impactStation+1.7*d*Math.sin(a),d,
        i===0?1.05:.11+.41*(1-d)**3)
    }
  }
  debris.instanceCount=starts.length/4
  debris.setAttribute('startPoint',new T.InstancedBufferAttribute(new Float32Array(starts),4))
  debris.setAttribute('landing',new T.InstancedBufferAttribute(new Float32Array(seeds),4))
  debris.boundingSphere=new T.Sphere(new T.Vector3(0,floor(impactStation)+26,impactStation-3),48)
  root.add(new T.Mesh(debris,new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:channelPulse+`
      uniform float clock;
      attribute vec4 startPoint,landing;
      varying vec3 stoneColor;
      void main(){
        float drop=startPoint.y-startPoint.w;
        float duration=sqrt(drop/4.905);
        float age=rockAge(landing.x,clock/.61)-.39*landing.z;
        float t=max(0.,duration+age);
        vec3 p=startPoint.xyz;
        p.xz=mix(p.xz,landing.xy,t/duration);
        p.y-=4.905*t*t;
        float size=landing.w*smoothstep(0.,.16,t)*(1.-smoothstep(.01,.09,age));
        float spin=landing.z*37.+t*(1.9+landing.z*4.);
        mat2 turn=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
        vec3 n=normal;
        vec3 shard=position*vec3(.86,1.34,.73);
        n.yz=turn*n.yz;
        shard.yz=turn*shard.yz;
        float glow=1.-smoothstep(0.,32.,p.y-startPoint.w);
        stoneColor=vec3(.083,.059,.054)*(.52+.38*n.y)+
          vec3(1.38,.171,.016)*(.54-.46*n.y)*glow*glow;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+shard*size,1.);
      }`,
    fragmentShader:`varying vec3 stoneColor;
      void main(){
        gl_FragColor=vec4(stoneColor,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })))
}

const sources=lips.map(([a,w,h])=>new T.Vector4(17.8*Math.sin(a),17.8*Math.cos(a),w,h))
const lakeMotion=lakeLevel+`
  // Carry the pressure at the foot of each fall into the lake. One
  // local second spans sqrt(vertical scale) seconds in the large vault.
    float arrival(float height,float pulse,float stretch,float run){
      float metres=height*stretch;
      // Widen the surge in the deeper vault. Keep the crest resolved
      // on the coarse lake grid even when the fall is 400 metres tall.
      return lavaPhase(metres,metres,pulse*sqrt(stretch)-run*.28*pow(stretch,.115));
    }
      uniform vec4 sources[5];
      float surfaceRise(vec2 basin,float stretch,out float wash,out vec2 surgeOffset,out vec2 tilt){
        float rise=poolHeight(basin,clock,eruption);
        wash=0.;
        surgeOffset=vec2(0.);
        // The slow background roll also sets the resting plane of a raft.
        float u=basin.x*.85+clock,v=basin.y*.63-clock*.74;
        tilt=vec2(.153*cos(u)*cos(v),-.1134*sin(u)*sin(v))
          +.067*cos(basin.y*2.+basin.x+clock)*vec2(1.,2.);
        for(int i=0;i<2;i++){
          vec2 offset=basin-vents[i].xy;
          float r=length(offset);
          if(r>7.)continue;
          float age=mod(eruption+vents[i].z,vents[i].w);
          vec2 radial=offset/max(.36,r);
          float pulse=ring(r,age)*smoothstep(0.,.19,age);
          surgeOffset+=.22*pulse*radial;
          tilt-=1.0788*(r-1.37*age)*pulse*radial;
        }
        for(int i=0;i<5;i++){
          vec4 port=sources[i];
          vec2 offset=basin-port.xy;
          if(dot(offset,offset)>64.)continue;
          // A broad sheet leaves an oval disturbance. The wall side
          // is sheltered and the longer wave rolls toward the deck.
          vec2 axis=port.xy/17.8;
          float inward=-dot(offset,axis);
          float along=dot(offset,vec2(axis.y,-axis.x));
          float width=.91+.14*port.z;
          float run=length(vec2(inward,along/width));
          float reach=smoothstep(-3.,.1,inward)*(1.-smoothstep(1.1,6.6,run))*
            (1.-smoothstep(36.,64.,dot(offset,offset)));
          float phase=arrival(port.w,eruption,stretch,run);
          float crest=sin(phase);
          // Along the oval front, move the crust forward at the crest
          // and back in the trough. The gradient tips the loose slabs.
          vec2 outward=(-axis*inward+vec2(axis.y,-axis.x)*along/(width*width))/max(.51,run);
          vec2 push=reach*cos(phase)*outward;
          surgeOffset+=.31*push;
          tilt+=.305*feedRate(port.w*stretch)*.28*pow(stretch,.115)*push;
          float roll=reach*(.5+.5*crest);
          wash=max(wash,roll);
          rise+=reach*(.21*crest+.19*roll);
        }
        return rise;
      }`

// Both wall shaders already include lavaPhase. Sample in the same local
// coordinates as the lake grid, including the tall chamber's slower swell.
export function lakeContact(shader,clock,eruption=clock){
  Object.assign(shader.uniforms,{clock,eruption,sources:{value:sources},vents:{value:vents}})
  return lakeMotion+`
    vec3 lavaContact(vec3 site,float stretch,vec3 facing,vec3 grain,float bed){
      float radius=length(site.xz);
      if(radius>=27.8||site.y>6.8||site.y<2.8)return vec3(0.);
      float wash;
      vec2 transport,tilt;
      float level=3.4+surfaceRise(site.xz,stretch,wash,transport,tilt);
      // Hot material collects against the upstream side and drains
      // down fractures. Break the line on dry ridges above the pool.
      float runup=max(0.,-dot(facing.xz,transport))+.12*wash;
      float channel=1.-smoothstep(.42,.93,bed);
      float lip=site.y-level-runup-.19*channel-.23*(grain.r-.15);
      float film=1.-smoothstep(.015,.19,lip);
      float scale=1.-smoothstep(.11,.65,lip);
      float charred=smoothstep(.04,.31,grain.g+.13*channel);
      float slope=clamp(.65-.48*facing.y-.28*dot(tilt,facing.xz),.15,1.);
      float glow=exp(-1.47*max(0.,lip))*slope*(.32+.94*grain.r);
      float molten=film*(.33+.67*charred)+scale*channel*.52;
      vec3 hot=vec3(2.8,.51,.041)*molten+vec3(1.02,.108,.007)*glow;
      return hot*(1.-smoothstep(26.6,27.8,radius))*(1.-smoothstep(5.8,6.8,site.y));
    }
  `
}

export function magma(root,stone,clock,low,eruption=clock){
  const uniforms={clock,stone:{value:stone.map}}
  const lakeUniforms={...uniforms,eruption,sources:{value:sources},vents:{value:vents}}
  const surface=fallMotion+lakeMotion
  const lake=new T.ShaderMaterial({
    uniforms:lakeUniforms,
    vertexShader:surface+`
      varying vec2 basin,transport;varying float wash;
      void main(){
        vec3 p=position;basin=p.xz;
        vec2 tilt;
        p.y+=surfaceRise(basin,length(modelMatrix[1].xyz),wash,transport,tilt);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+pressure+`varying vec2 basin,transport;varying float wash;uniform vec4 sources[5];
      void main(){
        float t=clock*.14;
        vec2 p=basin-transport;
        float d=60.;
        for(int i=0;i<5;i++)d=min(d,length(p-sources[i].xy));
        float surge=1.-smoothstep(.4,5.,d);
        p+=vec2(.57*sin(p.y*.5+t),.48*cos(p.x*.72-t));
        vec2 drift=vec2(lobe(p*.27+vec2(t*.53,0.)),lobe(p*.36-vec2(0.,t*.47)))-.5;
        vec2 q=p+drift*2.6;
        float skin=texture2D(stone,q*.137+t*.017).r;
        float grit=texture2D(stone,q*.69-drift*.24).r;
        float fold=lobe(q*.72+drift+skin*.31);
        float band=abs(fold-.48+.13*(skin-.22));
        float crack=1.-smoothstep(.0,.058,band);
        float core=lobe(p*.17+drift*.26+t*.12);
        // The inflows tear open broad lanes. Between them the skin
        // wrinkles, cools and splits into overlapping dark plates.
        float tear=fold+.19*(skin-.26)+.24*(core-.5);
        float aa=min(.12,.58*fwidth(tear));
        float lid=smoothstep(.47-aa,.58+aa,tear);
        float current=smoothstep(.38,.72,core+.14*skin);
        float openRock=1.-lid*(1.-.84*surge)*(1.-.73*wash);
        float rim=1.-smoothstep(.012,.065+aa,abs(tear-.49));
        float heat=.075+.12*skin+.078*current+.46*openRock*current;
        heat+=.22*openRock+.24*rim+.17*crack*(1.-lid*.65)-.12*grit;
        heat+=surge*.19+wash*(.19+.17*crack+.13*skin);
        for(int i=0;i<2;i++){
          float age=mod(eruption+vents[i].z,vents[i].w);
          float r=length(basin-vents[i].xy)+.23*(skin-.3);
          float flare=(1.-smoothstep(.2,2.3,r))*(1.-smoothstep(.35,2.8,age));
          float ripple=ring(r,age);
          heat+=.67*flare+.29*ripple;
        }
        vec3 c=thermal(heat)+vec3(.08,.059,.047)*grit;
        c+=lid*vec3(.12,.044,.024)*rim*(.6+grit);
        gl_FragColor=vec4(c,1.);
      }`
  })
  const pool=new T.Mesh(new T.RingGeometry(.01,27.8,low?80:144,low?32:54).rotateX(-Math.PI/2),lake)
  pool.position.y=3.4
  // Fill the opaque shelf, bridge and columns first so their depth
  // rejects the submerged part of the lake before shading it.
  pool.renderOrder=1
  root.add(pool)
  // Detached clinker rafts gather in the quieter reaches between falls.
  // Keep the bevel above the lake and extend the broken rim below it.
  const crust=new T.BufferGeometry(),vertices=[],sites=[],edges=[],faces=[]
  const countRafts=low?42:88
  for(let i=0;i<countRafts;i++){
    const theta=i*2.399963,run=10.4+8.8*((i*.75487766)%1)
    const x=run*Math.sin(theta),z=run*Math.cos(theta)
    if((z>0&&Math.abs(x)<4)||sources.some(v=>Math.hypot(v.x-x,v.y-z)<3.1))continue
    const size=.32+.89*Math.sin(i*7.61)**4
    const start=vertices.length/3,phase=i*1.73
    function point(u,h,v,edge){
      vertices.push(u*size,h*size,v*size)
      sites.push(x,z,phase)
      edges.push(edge)
    }
    point(0,.224,0,0)
    for(let k=0;k<7;k++){
      const a=k*Math.PI*2/7+phase
      const r=.83+.21*Math.sin(phase+12.17*k*k)
      const u=Math.cos(a)*r,v=Math.sin(a)*r*.71
      point(u*.82,.17+.043*Math.sin(a*3),v*.82,.24)
      point(u,.065,v,.84)
      point(u*.92,-.53,v*.92,1)
      const j=start+1+k*3,b=start+1+((k+1)%7)*3
      faces.push(start,b,j)
      for(let m=0;m<2;m++)faces.push(j+m,b+m,j+m+1,b+m,b+m+1,j+m+1)
    }
  }
  crust.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  crust.setAttribute('raft',new T.Float32BufferAttribute(sites,3))
  crust.setAttribute('rimHeat',new T.Float32BufferAttribute(edges,1))
  crust.setIndex(faces)
  crust.boundingSphere=new T.Sphere(new T.Vector3(),24)
  const plates=new T.Mesh(crust,new T.ShaderMaterial({
    uniforms:lakeUniforms,side:T.DoubleSide,
    vertexShader:surface+`
      attribute vec3 raft;attribute float rimHeat;
      varying vec3 stoneSite;varying vec2 heat;
      void main(){
        float phase=raft.z+eruption*.47;
        vec2 centre=raft.xy+vec2(.48*sin(phase),.34*cos(phase*.79));
        float wash;
        vec2 transport,gradient;
        float h=surfaceRise(centre,length(modelMatrix[1].xyz),wash,transport,gradient);
        centre+=transport;
        float a=.27*sin(.64*phase),c=cos(a),s=sin(a);
        vec2 offset=mat2(c,s,-s,c)*position.xz;
        // Rotate the whole slab onto the tangent plane without stretching
        // the raised rim. Follow the height at the displaced centre.
        gradient/=max(1.,length(gradient)/.34);
        h+=dot(gradient,transport);
        vec3 up=normalize(vec3(-gradient.x,1.,-gradient.y));
        vec3 across=normalize(vec3(1.,gradient.x,0.));
        vec3 p=vec3(centre.x,h,centre.y)+across*offset.x+up*position.y+cross(across,up)*offset.y;
        stoneSite=position+vec3(raft.x,0.,raft.y);
        heat=vec2(rimHeat,wash);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+`
      varying vec3 stoneSite;varying vec2 heat;
      void main(){
        vec3 grit=texture2D(stone,stoneSite.xz*.78+stoneSite.y*.19).rgb;
        float edge=smoothstep(.22,.96,heat.x+.27*(grit.g-.29));
        float seam=abs(crustNoise(stoneSite.xz*4.3)-.51);
        float split=1.-smoothstep(.007,.039+min(.08,fwidth(seam)),seam);
        float glow=.19+.59*edge+.23*split*heat.x+.15*heat.y;
        gl_FragColor=vec4(thermal(glow)+grit*vec3(.23,.12,.085),1.);
      }`
  }))
  plates.position.y=pool.position.y
  root.add(plates)
  const curtain=`
    // Transport a slowly changing supply with the same parcel as the
    // hot core. A lean interval leaves thinner ropes with more crust.
    float supply(float seed,float travel){
      return .63*sin(.317*travel+.71*seed)+.37*sin(.133*travel-.49*seed);
    }
    // Work in release time so a crust fragment stretches as it gains
    // speed. The cooling shell and its raised ridges share this frame.
    vec2 foldSite(float u,float seed,float travel){
      float lane=6.7*(u-.5)+seed;
      return vec2(lane+.21*sin(1.7*travel+lane)+.09*sin(3.1*lane-travel),
        1.43*travel+.37*sin(2.4*lane)+.18*cos(5.3*lane+travel));
    }
    vec3 curtainSite(vec3 p,vec2 coord,float seed,float travel){
      float fall=1.-coord.y;
      float finger=sin(17.*coord.x+seed);
      // The dense crest fans out over the ledges. Hold the source
      // against the rock and let the two margins shear independently.
      float side=coord.x-.5;
      float swell=.5+.5*sin(travel);
      float spread=smoothstep(.03,.34,fall)*(1.-smoothstep(.76,1.,fall));
      float surge=supply(seed,travel);
      p.x+=side*spread*(.64+.95*swell+.29*sin(seed+side*7.+travel)+.52*surge);
      p.z-=spread*(.31*swell+.21*finger+.18*surge);
      p.x+=fall*(.38*sin(seed-travel)+.16*sin(2.3*travel+finger));
      p.z+=fall*(.18*finger+.27*cos(coord.x*23.+travel));
      p.x+=.44*sin(coord.y*11.+seed)*sin(fall*3.14);
      vec2 fold=foldSite(coord.x,seed,travel);
      float ridge=.5+.5*cos(4.4*fold.x+1.6*sin(fold.y));
      p.z-=spread*ridge*(.105+.16*pow(.5+.5*cos(3.7*fold.y),2.));
      return p;
    }`
  const spill=new T.ShaderMaterial({
    defines:low?{}:{LAKE_REFLECTION:1},
    side:T.DoubleSide,uniforms:lakeUniforms,
    vertexShader:surface+curtain+`varying vec2 sheet;varying float seed,travel;
      varying vec3 toEye;
      attribute float lipHeight,lipWidth,parting;
      varying float divided;
      varying vec2 span;
      void main(){
        sheet=uv;seed=modelMatrix[3].y*4.3;
        divided=parting;
        span=vec2(uv.x-.5,1.)*lipWidth*length(modelMatrix[0].xyz);
        vec3 p=position;
        float fall=1.-max(0.,uv.y);
        // The heavy centre accelerates down the face. Thinner
        // rivulets separate laterally on the way to the lake.
        float stretch=length(modelMatrix[1].xyz);
        float metres=lipHeight*stretch;
        travel=lavaPhase(fall*metres,metres,eruption*sqrt(stretch));
        p=curtainSite(p,vec2(uv.x,1.-fall),seed,travel);
        // Roll the last two metres over the impact mound. The apron
        // shares its first row with the falling sheet and disappears
        // under the moving pool, even at the trough of a pressure wave.
        float turn=1.-smoothstep(0.,2.15,uv.y*lipHeight);
        if(turn>0.){
          float fan=max(0.,-uv.y);
          float side=uv.x-.5;
          float tongue=.5+.5*sin(21.*side+seed);
          float run=fan*(2.85+1.13*tongue-2.1*side*side);
          if(fan>0.)travel=arrival(lipHeight,eruption,stretch,run);
          p.x+=side*(turn*.78+run*1.38);
          p.z-=.42*turn+run;
          vec2 radial=normalize(modelMatrix[2].xz);
          vec2 site=radial*p.z+vec2(radial.y,-radial.x)*p.x;
          float wash;
          vec2 offset,tilt;
          float level=surfaceRise(site,length(modelMatrix[1].xyz),wash,offset,tilt);
          float roll=sin(3.14159*fan);
          float rib=.13*tongue+.11*sin(travel+side*7.);
          float mound=.48*(1.-fan)+roll*(.21+rib+.29*wash);
          float sink=.85*smoothstep(.57,1.,fan);
          p.y+=turn*(.25+level+mound-sink);
        }
        toEye=cameraPosition-(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+curtain+`varying vec2 sheet;varying float seed,travel;
      varying vec3 toEye;
      varying float divided;
      varying vec2 span;
      // The gap between the two closest moving crust centres locates
      // the hot fracture. Keep a separate cooling age for each piece.
      vec2 plateField(vec2 site){
        vec2 cell=floor(site),within=fract(site);
        float nearest=8.,nextBest=8.,age=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 offset=vec2(float(i),float(j));
          vec2 id=cell+offset;
          vec2 centre=.16+.68*vec2(hash21(id),hash21(id+vec2(17.,41.)));
          vec2 gap=offset+centre-within;
          float d=dot(gap,gap);
          if(d<nearest){
            nextBest=nearest;
            nearest=d;
            age=hash21(id+vec2(3.7,9.3));
          }else nextBest=min(nextBest,d);
        }
        return vec2(sqrt(nextBest)-sqrt(nearest),age);
      }
      void main(){
        float fan=max(0.,-sheet.y);
        float fall=1.-max(0.,sheet.y);
        vec2 p=vec2(sheet.x*6.+seed,travel*.5);
        float streak=lobe(p*vec2(1.4,.68));
        float splash=smoothstep(.83,1.,fall);
        float edge=abs(sheet.x-.5+.18*(streak-.52)+.05*sin(19.*fall+seed));
        float fine=texture2D(stone,p*vec2(.86,.34)).r;
        float pulse=.5+.5*sin(travel);
        float surge=supply(seed,travel)*(1.-splash);
        float width=.275+.137*max(0.,sheet.y)+.17*splash+.25*(streak-.5)+.082*pulse;
        width+=.075*surge;
        float mask=1.-smoothstep(width-.16,width+.02,edge);
        // A new hot centre forms on each side of the rock. Keep a
        // continuous molten core even when the outside sheds clinker.
        float branch=abs(abs(sheet.x-.5)-.146-.035*(streak-.5));
        float fresh=divided*(1.-smoothstep(.043,.165,branch));
        mask=max(mask,fresh);
        float vein=lobe(vec2(p.x*2.25,p.y*.42));
        float fault=lobe(vec2(p.x*3.1,p.y*.82+streak));
        float cinder=lobe(vec2(p.x*5.+streak,p.y*2.4+seed));
        float cool=smoothstep(.53,.74,cinder+.13*streak)*(.15+edge*.69);
        float heat=.24*mask+.49*streak+.26*vein+.27*fine+.13*splash;
        heat+=.29*(fault-.5)-.31*smoothstep(.56,.79,vein+.23*streak);
        heat+=.14*smoothstep(.59,.81,fault+.19*streak)-cool;
        // Islands of cold crust stretch with the flow. Where a
        // plate tears open the brightest material lies at its rim.
        vec2 fold=p*vec2(.76,1.27)+vec2(.49*streak,.64*vein);
        float crust=lobe(fold)+.16*(fine-.32)+.32*edge-.112*surge;
        float shell=smoothstep(.53,.72,crust);
        float split=1.-smoothstep(.015,.067,abs(crust-.53));
        float thread=1.-smoothstep(.04,.18,abs(sheet.x-.48+.16*sin(fold.y+seed)));
        heat+=.17*split+.085*thread+.16*(streak-.55)-.46*shell+.074*sin(travel)*mask;
        // Stretch the cool skin along the margins while the faster
        // centre shows through, splitting into tongues on the way down.
        float fork=abs(sheet.x-.5+.098*(vein-.5)+.042*sin(2.*travel+seed));
        float core=1.-smoothstep(.06,.19+.071*pulse,fork);
        heat+=mask*(.144*core*(1.-shell)+.084*pulse-.115*edge);
        // Broad falls carry several separate molten channels. Measure
        // across the lip in metres and advect the crust with the same
        // accelerating parcels that drive the surge below.
        if(span.y>8.){
          float drift=span.x+.76*sin(travel*.69+seed)+1.4*(streak-.5);
          vec2 lane=vec2(drift*.34+seed,travel*.27);
          float band=crustNoise(lane);
          float pixels=fwidth(lane.x)+fwidth(lane.y);
          float resolved=1.-smoothstep(.21,.72,pixels);
          vec2 sliver=vec2(drift*1.17+2.3*band,travel*.83+vein);
          float grain=crustNoise(sliver);
          float detail=1.-smoothstep(.2,.68,fwidth(sliver.x)+fwidth(sliver.y));
          float seam=band+.27*(grain-.5)*detail;
          float plate=smoothstep(.57,.74,seam);
          float rim=1.-smoothstep(.016,.09+pixels*.32,abs(seam-.57));
          float exposed=smoothstep(.15,.55,fall)*(1.-splash);
          heat+=resolved*mask*(.14*rim+.09*(.5-band)-(.22+.21*exposed)*plate);
          mask-=resolved*exposed*smoothstep(.73,.92,seam)*smoothstep(.12,.37,edge);
        }
        // Fast molten ribs slip past slower clinker. Break the outside
        // into separate ropes before the sheet strikes the lake.
        float unwind=smoothstep(.08,.65,fall)*(1.-splash);
        float across=sheet.x*5.7+.55*(vein-.5)+.28*sin(seed+fall*8.);
        float rib=crustNoise(vec2(across,travel*.18+seed));
        float grainMask=1.-smoothstep(.25,.91,fwidth(across));
        float rind=rib+.38*(fault-.5)+.28*(fine-.32)+.41*edge;
        float clinker=smoothstep(.52,.77,rind);
        float lipGlow=1.-smoothstep(.02,.106,abs(rind-.54));
        float gap=smoothstep(.6,.81,rind)*smoothstep(.055,.32,edge);
        mask-=grainMask*unwind*gap*1.35;
        mask=max(mask,.84*fresh);
        heat+=fresh*(.12+.079*sin(1.7*travel+sheet.x*13.));
        heat+=grainMask*(.105*lipGlow-(.21+.2*unwind)*clinker);
        // The bright fold splits around islands of cooling clinker.
        // Carry the same moving seams out into the lake.
        float apron=smoothstep(0.,.68,fan);
        heat+=.19*smoothstep(.93,1.,fall)*(1.-apron)*mask;
        heat+=apron*(.21*split+.13*lipGlow-.28*shell-.17*edge);
        mask-=apron*gap*.86;
        // The fall cools from its outer surface. As the sheet opens,
        // separate islands of clinker reveal a thin incandescent edge.
        // On impact the skin spreads sideways and remelts in the lake.
        vec2 parcels=foldSite(sheet.x,seed,travel);
        parcels.x+=.19*(fine-.3)+.21*(fault-.5)+fan*(sheet.x-.5)*3.;
        parcels.y+=.21*(cinder-.5);
        float pixel=max(length(dFdx(parcels)),length(dFdy(parcels)));
        vec2 cell=plateField(parcels);
        float resolvedPlate=1.-smoothstep(.24,.91,pixel);
        float contact=1.-smoothstep(.015,.083+.32*pixel,cell.x);
        float shellAge=smoothstep(.04,.64,fall+.17*edge);
        float chilled=smoothstep(.36,.78,cell.y+.27*shellAge+.38*edge-.22*core);
        float cover=resolvedPlate*mask*(1.-smoothstep(.09,.74,fan));
        float weight=cover*chilled*(.43+.46*shellAge)*(1.-contact);
        heat=mix(heat,.18+.14*fine+.097*vein,weight);
        heat+=cover*contact*(.13+.14*chilled);
        heat+=cover*(1.-chilled)*(.11*vein-.065);
        heat=mix(.055,heat,smoothstep(.045,.69,mask));
        // Reflect the lake in the chilled folds. Keep the luminous
        // channels independent of the viewing angle. Differentiate
        // the continuous plate edge before masking the torn margins.
        vec3 bounce=vec3(0.);
        #ifdef LAKE_REFLECTION
          vec3 dx=-dFdx(toEye),dy=-dFdy(toEye);
          vec3 face=cross(dx,dy);
          float area=max(length(face),1.e-8);
          vec3 normal=face/area;
          float relief=min(.085,span.y*.009)*smoothstep(.012,.19,cell.x);
          vec3 slope=dFdx(relief)*cross(dy,normal)+dFdy(relief)*cross(normal,dx);
          normal-=slope*(resolvedPlate/area);
          normal*=inversesqrt(max(dot(normal,normal),1.e-8));
          vec3 sight=normalize(toEye);
          float grazing=1.-clamp(dot(normal,sight),0.,1.);
          float lake=smoothstep(.04,.77,-reflect(-sight,normal).y);
          float coolSkin=max(weight,.74*max(shell,clinker))*(1.-smoothstep(.36,.79,heat));
          float poolLight=mix(.23,1.,fall*fall)*(1.-apron);
          float sheen=lake*(.18+.82*grazing*grazing);
          bounce=vec3(1.,.254,.064)*coolSkin*poolLight*mask*
            (.58*sheen+.14*max(0.,-normal.y));
        #endif
        if(mask<.08||heat<.09&&edge>.22)discard;
        vec3 lava=thermal(heat);
        gl_FragColor=vec4(lava+bounce+(shell+clinker)*vec3(.066,.026,.016)*fine,1.);
      }`
  })
  const jets=[],peels=[],flow=[],fumeSites=[],fumeCycles=[]
  for(const [a,w,h,spur] of lips){
    // Duplicate the central edge on split falls. Both halves meet at
    // the lip and apron without a triangle stretching across the gap.
    // Negative sheet coordinates measure travel across the lake.
    const apronRows=low?7:13
    const half=low?9:18,rows=low?62:112
    const stride=2*half+(spur?2:1)
    const geo=new T.PlaneGeometry(w,h,stride-1,rows+apronRows)
    if(spur){
      const indices=geo.getIndex().array
      geo.setIndex(Array.from(indices).filter((_,j)=>Math.floor(j/6)%(stride-1)!==half))
    }
    const p=geo.attributes.position
    const parting=new T.BufferAttribute(new Float32Array(p.count),1)
    geo.setAttribute('parting',parting)
    geo.setAttribute('lipHeight',new T.BufferAttribute(new Float32Array(p.count).fill(h),1))
    geo.setAttribute('lipWidth',new T.BufferAttribute(new Float32Array(p.count).fill(w),1))
    for(let i=0;i<p.count;i++){
      const row=Math.floor(i/stride),column=i%stride
      const right=column>half
      const v=Math.max(0,1-row/rows),u=(column-(spur&&right?1:0))/(2*half)-.5
      geo.attributes.uv.setX(i,u+.5)
      geo.attributes.uv.setY(i,row>rows?(rows-row)/apronRows:v)
      p.setY(i,h*(v-.5))
      const ridge=Math.sin(31*u+a)+.33*Math.cos(73*u-4*v)
      p.setZ(i,17.8+v*3.9+v**6*9.3+.24*ridge+.11*Math.sin(v*13+a))
      let x=u*w+.4*Math.cos(8*v+a)
      if(spur){
        const below=spur-v
        const open=T.MathUtils.smoothstep(below,-.085,.054)*T.MathUtils.smoothstep(v,.035,spur-.18)
        const side=right?1:-1
        parting.setX(i,open)
        // Bow each channel toward the lake. A curved cross section
        // retains depth even when viewed edge-on from the causeway.
        const outer=side*Math.sign(a)
        const crown=Math.sin(Math.PI*Math.min(1,Math.abs(u)/.39))
        x+=side*open*(.19*w+.21+.18*outer)*(1-.31*Math.abs(u))
        p.setZ(i,p.getZ(i)-open*(.88+.67*outer+.15*w*crown))
      }
      p.setX(i,x)
    }
    geo.computeBoundingSphere()
    geo.boundingSphere.radius+=6
    const stream=new T.Mesh(geo,spill)
    stream.rotation.y=a;stream.position.y=h*.5+3.15
    root.add(stream)
    // Sample the rolled lip and both edges of the split over a spur.
    // Keep the birth sites on actual vertices at either mesh resolution.
    const clouds=low?10:24
    for(let i=0;i<clouds+(spur?clouds:0);i++){
      const split=i>=clouds
      const k=i%clouds,side=k%2?1:-1
      const v=split?spur-.034-.057*Math.sin(k*4.3)**2:.976-.048*Math.cos(k*3.1+a)**2
      const lane=split?.03+.14*Math.sin(k*2.7)**2:.88*((k*.618034)%1)
      const column=half+side*Math.round(half*lane)+(spur&&side>0?1:0)
      const index=Math.round(rows*(1-v))*stride+column
      fumeSites.push(p.getX(index),p.getY(index)+stream.position.y,p.getZ(index),geo.attributes.uv.getX(index))
      fumeCycles.push(geo.attributes.uv.getY(index),h,a,(k*.381966+.17*a+2)%1)
    }
    for(let i=0;i<(low?9:27);i++){
      const row=Math.floor(rows*(.258+.5*((i*.618+2+a*.21)%1)))
      const index=row*stride+half+(i%2?1:-1)*(1+i%4)*(half/9)+(spur&&i%2?1:0)
      peels.push(p.getX(index),p.getY(index)+stream.position.y,p.getZ(index),geo.attributes.uv.getX(index))
      flow.push(geo.attributes.uv.getY(index),h,a,i*.731+4+a)
    }
    for(let i=0;i<(low?45:130);i++){
      const angle=i*2.4+a,r=.27+1.89*(i*.618%1)
      jets.push(17.8*Math.sin(a),17.8*Math.cos(a),i*.736%1,r*Math.cos(angle),r*Math.sin(angle),.32+2.08*(i*.329%1)**3)
    }
  }
  // Gas initially follows the falling melt, then separates and rises
  // in the updraft. Use the same time and length scales as the spray.
  const fumes=new T.InstancedBufferGeometry()
  const sheet=new T.PlaneGeometry(1,1)
  fumes.setIndex(sheet.index)
  fumes.setAttribute('position',sheet.attributes.position)
  fumes.setAttribute('birth',new T.InstancedBufferAttribute(new Float32Array(fumeSites),4))
  fumes.setAttribute('cycle',new T.InstancedBufferAttribute(new Float32Array(fumeCycles),4))
  fumes.instanceCount=fumeSites.length/4
  const wisps=new T.Mesh(fumes,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{eruption,stone:uniforms.stone},
    vertexShader:fallMotion+curtain+`
      attribute vec4 birth,cycle;
      uniform float eruption;
      varying vec2 offset;
      varying float age,phase,light,visibility;
      void main(){
        float stretch=length(modelMatrix[1].xyz);
        float span=length(modelMatrix[0].xyz);
        float height=cycle.y;
        float drop=height*(1.-cycle.x);
        phase=cycle.w*19.+cycle.z+cycle.x*7.;
        float lifetime=2.95+.56*sin(phase);
        age=fract(eruption/lifetime+cycle.w);
        float t=age*lifetime;
        float travel=lavaPhase(drop*stretch,height*stretch,(eruption-t)*sqrt(stretch));
        float seed=(modelMatrix[3].y+stretch*(3.15+.5*height))*4.3;
        vec3 p=curtainSite(birth.xyz,vec2(birth.w,cycle.x),seed,travel);
        float carried=.14*(1.-exp(-t*7.));
        p.y+=t*t*(.81+.22*sin(phase))-carried*sqrt(4./stretch+19.62*drop);
        p.z-=t*(1.63+.42*sin(phase+t));
        p.x+=t*(1.46*(birth.w-.5)+.57*cos(phase+t*2.));
        p.xz=mat2(cos(cycle.z),-sin(cycle.z),sin(cycle.z),cos(cycle.z))*p.xz;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float width=span*(1.44+5.9*age)*(.95+.22*cos(phase));
        visibility=smoothstep(.35,1.3,-eye.z/width);
        light=.81+.19*sin(travel);
        offset=position.xy;
        eye.xy+=offset*width*vec2(1.,1.24);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D stone;
      varying vec2 offset;
      varying float age,phase,light,visibility;
      void main(){
        vec2 q=offset;
        float turn=phase+age*1.72;
        vec2 uv=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*q;
        vec2 eddy=texture2D(stone,uv*.29+vec2(phase,age*.17)).rg;
        float grit=texture2D(stone,uv*.73+eddy*.14-vec2(0.,age*.38)).g;
        float cloud=1.-smoothstep(.06,.49,length(q)+.18*(eddy.r-.4)+.09*(grit-.4));
        cloud*=1.-smoothstep(.38,.5,length(q));
        float fade=smoothstep(0.,.12,age)*(1.-smoothstep(.37,1.,age));
        float glow=light*(1.-smoothstep(.04,.64,age+.29*q.y));
        vec3 tint=mix(vec3(.104,.079,.075),vec3(1.7,.34,.048),glow);
        gl_FragColor=vec4(tint*(.72+eddy.g),cloud*fade*visibility*(.12+.31*grit));
      }`
  }))
  wisps.frustumCulled=false
  root.add(wisps)
  const shower=new T.BufferGeometry(),data=new T.InterleavedBuffer(new Float32Array(jets),6)
  shower.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
  shower.setAttribute('burst',new T.InterleavedBufferAttribute(data,3,3))
  // Project the flight tangent onto the screen. The same arc seen
  // head-on should stay round while a side view shows a molten tail.
  const dropVertex=`
    varying vec2 along;
    varying float stretch,heat,visibility;
    void moltenDrop(vec4 eye,vec3 speed,float diameter,float age,float fade){
      vec3 v=mat3(modelViewMatrix)*speed;
      float depth=max(.1,-eye.z);
      vec2 projected=v.xy+eye.xy*v.z/depth;
      float motion=length(projected);
      along=motion>.0001?vec2(projected.x,-projected.y)/motion:vec2(0.,1.);
      float scale=length(modelMatrix[0].xyz);
      float pixels=diameter*scale/depth;
      stretch=1.+1.42*smoothstep(1.,13.,motion/scale)*smoothstep(1.,4.,pixels);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(pixels*sqrt(stretch),1.,28.);
      heat=1.-smoothstep(.06,.97,age);
      visibility=fade*smoothstep(.35,1.8,depth);
    }`
  const dropFragment=`
    varying vec2 along;
    varying float stretch,heat,visibility;
    void main(){
      vec2 d=gl_PointCoord-.5;
      float y=dot(d,along);
      float tail=(stretch-1.)*.6;
      float x=dot(d,vec2(-along.y,along.x))*stretch*(1.-tail*y);
      float radius=length(vec2(x,y-.05*tail));
      float core=1.-smoothstep(.07,.31,radius);
      float halo=exp(-19.*radius*radius)*(1.-smoothstep(.36,.45,radius));
      vec3 color=mix(vec3(1.25,.085,.009),vec3(2.85,.94,.13),heat*core);
      gl_FragColor=vec4(color,visibility*(.64*core+.36*halo));
    }`
  const splash=new T.Points(shower,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:eruption},
    vertexShader:`attribute vec3 burst;uniform float clock;${dropVertex}
      void main(){
        float rate=sqrt(1.225/burst.z);
        float t=fract(position.z+clock*rate);
        vec2 loc=position.xy+burst.xy*(.35+1.48*t);
        vec4 eye=modelViewMatrix*vec4(loc.x,3.43+4.*burst.z*t*(1.-t),loc.y,1.);
        vec3 speed=rate*vec3(1.48*burst.x,4.*burst.z*(1.-2.*t),1.48*burst.y);
        moltenDrop(eye,speed,54.+45.*position.z,t,smoothstep(0.,.05,t)*(1.-smoothstep(.48,1.,t)));
      }`,
    fragmentShader:dropFragment
  }))
  splash.frustumCulled=false;root.add(splash)
  const drops=[],launches=[],speeds=[]
  for(let i=0;i<(low?76:192);i++){
    const a=2.4*i,r=.34+1.83*(i*.319%1)
    const seed=[i%2,i*.0671%1,i*.729%1]
    const speed=[r*Math.cos(a),r*Math.sin(a),6+8*(i*.5117%1)]
    // A solid fragment occludes its own centre. Keep the point spray
    // for small drops so it cannot make a luminous ring around the rock.
    if(seed[2]<.79)drops.push(...seed,...speed)
    else{launches.push(...seed);speeds.push(...speed)}
  }
  const plume=new T.BufferGeometry(),stream=new T.InterleavedBuffer(new Float32Array(drops),6)
  plume.setAttribute('position',new T.InterleavedBufferAttribute(stream,3,0))
  plume.setAttribute('velocity',new T.InterleavedBufferAttribute(stream,3,3))
  const spray=new T.Points(plume,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:eruption,vents:{value:vents}},
    vertexShader:`attribute vec3 velocity;uniform vec4 vents[2];uniform float clock;
      ${dropVertex}
      void main(){
        vec4 vent=vents[int(position.x)];
        float age=mod(clock+vent.z,vent.w)-position.y*.59;
        float flight=2.*velocity.z/9.81;
        float t=clamp(age,0.,flight);
        vec2 point=vent.xy+velocity.xy*(.17+t);
        vec4 eye=modelViewMatrix*vec4(point.x,3.43+t*(velocity.z-4.905*t),point.y,1.);
        vec3 speed=vec3(velocity.x,velocity.z-9.81*t,velocity.y);
        float fade=smoothstep(0.,.09,age)*(1.-smoothstep(.51,1.,age/flight));
        moltenDrop(eye,speed,46.+131.*position.z,t/flight,fade);
      }`,
    fragmentShader:dropFragment
  }))
  spray.frustumCulled=false;root.add(spray)
  // Give the heaviest droplets a rotating crust that survives the
  // incandescent spray and falls back through the surface.
  const clasts=new T.InstancedBufferGeometry()
  const shard=new T.IcosahedronGeometry(1,0)
  // Start each strand on a moving vertex of the curtain. Sample its
  // position at release so a later surge can't pull it back sideways.
  const strands=new T.InstancedBufferGeometry()
  strands.setAttribute('position',shard.attributes.position)
  strands.instanceCount=peels.length/4
  strands.setAttribute('originSite',new T.InstancedBufferAttribute(new Float32Array(peels),4))
  strands.setAttribute('flow',new T.InstancedBufferAttribute(new Float32Array(flow),4))
  const rain=new T.Mesh(strands,new T.ShaderMaterial({
    uniforms:{eruption},
    vertexShader:fallMotion+curtain+`
      attribute vec4 originSite,flow;
      uniform float eruption;
      varying float heat;
      void main(){
        float height=flow.y;
        float stretch=length(modelMatrix[1].xyz);
        float start=height*(1.-flow.x);
        float speed=sqrt(4./stretch+19.62*start);
        float flight=(sqrt(4./stretch+19.62*(height+1.))-speed)/9.81;
        float age=mod(eruption+flow.w,flight+fract(flow.w*3.1)*.52);
        float t=min(age,flight);
        float seed=(modelMatrix[3].y+stretch*(3.15+.5*height))*4.3;
        float phase=lavaPhase(start*stretch,height*stretch,(eruption-t)*sqrt(stretch));
        vec3 p=curtainSite(originSite.xyz,vec2(originSite.w,flow.x),seed,phase);
        float scatter=fract(flow.w*13.23);
        p.x+=t*(originSite.w-.5)*(3.+6.*scatter);
        p.z-=t*(2.3+2.6*scatter);
        p.y-=t*(speed+4.905*t);
        p.xz=mat2(cos(flow.z),-sin(flow.z),sin(flow.z),cos(flow.z))*p.xz;
        float radius=(.034+.092*scatter*scatter)*smoothstep(0.,.052,t);
        vec3 form=position*vec3(.76,1.35+2.7*t/flight,.76);
        heat=.87+.18*position.y-.34*t/flight+.11*scatter;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+radius*form,1.);
      }`,
    fragmentShader:field+`
      varying float heat;
      void main(){gl_FragColor=vec4(thermal(heat),1.);}`
  }))
  rain.frustumCulled=false
  root.add(rain)
  clasts.setAttribute('position',shard.attributes.position)
  clasts.instanceCount=launches.length/3
  clasts.setAttribute('launch',new T.InstancedBufferAttribute(new Float32Array(launches),3))
  clasts.setAttribute('speed',new T.InstancedBufferAttribute(new Float32Array(speeds),3))
  const rocks=new T.Mesh(clasts,new T.ShaderMaterial({
    uniforms:{clock:eruption,stone:uniforms.stone,vents:{value:vents}},
    vertexShader:`
      attribute vec3 launch,speed;
      uniform vec4 vents[2];
      uniform float clock;
      varying vec3 shellSite;
      varying float cooling;
      void main(){
        vec4 vent=vents[int(launch.x)];
        float age=mod(clock+vent.z,vent.w)-launch.y*.59;
        float flight=2.*speed.z/9.81;
        // Keep the rock intact until it passes beneath the trough.
        float t=clamp(age,0.,flight+.16);
        float size=(.055+.42*(launch.z-.79))*smoothstep(0.,.09,age)*(1.-smoothstep(flight+.11,flight+.16,age));
        vec2 lateral=vent.xy+speed.xy*(.17+t);
        vec3 centre=vec3(lateral.x,3.43+t*(speed.z-4.905*t),lateral.y);
        shellSite=position+launch;
        cooling=min(1.,t/flight);
        vec3 piece=position*vec3(.76,1.,.61)*size;
        float a=t*(3.+launch.y*6.)+speed.x;
        piece.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*piece.xy;
        piece.yz=mat2(cos(a*.7),sin(a*.7),-sin(a*.7),cos(a*.7))*piece.yz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(centre+piece,1.);
      }`,
    fragmentShader:field+`
      varying vec3 shellSite;
      varying float cooling;
      void main(){
        vec2 site=shellSite.xy+.47*shellSite.z;
        float grain=texture2D(stone,site*.42).r;
        float seam=1.-smoothstep(.012,.097,abs(lobe(site*2.)-.49));
        float heat=.87-.83*cooling+.61*seam-.36*grain;
        gl_FragColor=vec4(thermal(heat)+vec3(.094,.036,.023)*grain,1.);
      }`
  }))
  rocks.frustumCulled=false
  root.add(rocks)
  // Skin pulled off the hot crust retains some launch velocity. Trace
  // the release point back along the arc, then let the thinner melt
  // fall under gravity. Near the apex the strand turns with the rock.
  const tails=new T.InstancedBufferGeometry()
  const tube=new T.CylinderGeometry(1,1,1,low?4:6,low?4:7,true)
  tails.setIndex(tube.index)
  tails.setAttribute('position',tube.attributes.position)
  tails.setAttribute('launch',clasts.attributes.launch)
  tails.setAttribute('speed',clasts.attributes.speed)
  tails.instanceCount=clasts.instanceCount
  const melt=new T.Mesh(tails,new T.ShaderMaterial({
    uniforms:rocks.material.uniforms,
    vertexShader:`
      attribute vec3 launch,speed;
      uniform vec4 vents[2];
      uniform float clock;
      varying float warmth;
      void main(){
        vec4 vent=vents[int(launch.x)];
        float age=mod(clock+vent.z,vent.w)-launch.y*.59;
        float flight=2.*speed.z/9.81;
        if(age<=0.||age>=flight){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float u=position.y+.5;
        float hot=1.-smoothstep(.26,.97,age/flight);
        float size=.055+.42*(launch.z-.79);
        float lag=u*min(age,.087+.66*size)*hot;
        float release=age-lag;
        vec3 v=vec3(speed.x,speed.z-9.81*release,speed.y);
        vec2 xz=vent.xy+speed.xy*(.17+release);
        vec3 p=vec3(xz.x,3.43+release*(speed.z-4.905*release),xz.y);
        p+=.47*lag*v;
        p.y-=4.905*lag*lag;
        vec3 axis=normalize(v+vec3(0.,9.81*lag,0.));
        vec3 across=normalize(vec3(-speed.y,0.,speed.x));
        float pinch=.8+.2*sin(release*82.+launch.y*39.);
        float width=size*hot*pinch*(1.-u*u)*.64*smoothstep(0.,.09,age);
        p+=width*(across*position.x+cross(axis,across)*position.z);
        warmth=.38+hot*(.63-.48*u)+.18*(pinch-.8);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+`
      varying float warmth;
      void main(){gl_FragColor=vec4(thermal(warmth),1.);}`
  }))
  melt.frustumCulled=false
  root.add(melt)
  // Each heavy fragment throws up a broken lip of fresh melt. Reuse
  // its launch data so the splash follows the returning rock through
  // both scales of the crater, even when the lake is heaving.
  const crowns=new T.InstancedBufferGeometry()
  const rim=new T.CylinderGeometry(1,1,1,low?9:16,1,true)
  crowns.setIndex(rim.index)
  crowns.setAttribute('position',rim.attributes.position)
  crowns.setAttribute('launch',clasts.attributes.launch)
  crowns.setAttribute('speed',clasts.attributes.speed)
  crowns.instanceCount=clasts.instanceCount
  const returns=new T.Mesh(crowns,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...uniforms,eruption,vents:{value:vents}},
    vertexShader:lakeLevel+`
      attribute vec3 launch,speed;
      varying vec3 rimSite;
      varying float warmth;
      void main(){
        vec4 vent=vents[int(launch.x)];
        float age=mod(eruption+vent.z,vent.w)-launch.y*.59;
        float flight=2.*speed.z/9.81;
        float since=age-flight;
        if(since<-.17||since>.96){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 hit=vent.xy+speed.xy*(.17+flight);
        // The descending vertical speed at the mean surface equals
        // the launch speed. Correct the crossing for the local swell.
        float flowRate=clock/max(.001,eruption);
        float delay=(.03-poolHeight(hit,clock-since*flowRate,eruption-since))/speed.z;
        float t=since-delay;
        float strength=(launch.z-.79)/.21;
        float lift=1.62+.093*speed.z+.68*strength;
        float duration=2.*lift/9.81;
        if(t<=0.||t>=duration){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 dir=position.xz;
        float crest=position.y+.5;
        float seed=dot(dir,vec2(8.7,4.2))+launch.y*31.;
        float height=t*(lift-4.905*t)*(.81+.22*sin(seed)+.13*cos(seed*2.7));
        float radius=.07+.09*strength+t*(.74+.24*sin(seed*.7))+.39*height*crest;
        vec2 loc=hit+speed.xy*(delay+.19*t)+dir*radius;
        float y=3.4+poolHeight(loc,clock,eruption)+mix(-.36,height,crest);
        rimSite=vec3(dir,crest);
        warmth=1.-t/duration;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(loc.x,y,loc.y,1.);
      }`,
    fragmentShader:field+`
      varying vec3 rimSite;
      varying float warmth;
      void main(){
        float grain=texture2D(stone,rimSite.xy*.49).g;
        if(rimSite.z>1.-.43*grain-.33*(1.-warmth))discard;
        float heat=.47+.52*warmth+.17*rimSite.z-.38*grain;
        gl_FragColor=vec4(thermal(heat),1.);
      }`
  }))
  returns.frustumCulled=false
  root.add(returns)
  return near=>{wisps.visible=rain.visible=returns.visible=rocks.visible=melt.visible=splash.visible=spray.visible=near}
}
