import * as T from 'three'

// The same lips feed the cataracts, the hot upwellings and the ejecta.
export const lips=[[-2.48,5.8,29],[-2.32,2.1,24],[2.04,4.2,27],[2.93,3.7,36],[-1.3,3,22]]
// Local x/z, time offset and cycle length. The reflected light, molten
// surface and ejected droplets all follow the same eruption.
export const vents=[new T.Vector4(-6.8,14.4,0,5.6),new T.Vector4(7.7,17.1,2.4,6.8)]
const pressure=`
  uniform vec4 vents[2];
  float ring(float r,float age){
    float front=r-1.37*age;
    return exp(-front*front*1.86)*(1.-smoothstep(1.,3.6,age));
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

export function magma(root,stone,clock,low){
  const uniforms={clock,stone:{value:stone.map}}
  const sources=lips.map(([a])=>new T.Vector2(17.8*Math.sin(a),17.8*Math.cos(a)))
  const lake=new T.ShaderMaterial({
    uniforms:{...uniforms,sources:{value:sources},vents:{value:vents}},
    vertexShader:pressure+`uniform float clock;varying vec2 basin;
      void main(){
        vec3 p=position;basin=p.xz;
        p.y+=.18*sin(p.x*.85+clock)*cos(p.z*.63-clock*.74)+.067*sin(p.z*2.+p.x+clock);
        for(int i=0;i<2;i++){
          float age=mod(clock+vents[i].z,vents[i].w);
          float r=length(basin-vents[i].xy);
          float uplift=smoothstep(0.,.31,age)*(1.-smoothstep(.38,1.3,age));
          p.y+=.88*exp(-r*r*.74)*uplift+.29*ring(r,age)*smoothstep(0.,.19,age);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+pressure+`varying vec2 basin;uniform vec2 sources[5];
      void main(){
        float t=clock*.14;
        vec2 p=basin;
        float d=60.;
        for(int i=0;i<5;i++)d=min(d,length(p-sources[i]));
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
        float heat=.13+.58*smoothstep(.35,.74,core)+.31*crack+.17*skin-.17*grit;
        heat+=surge*(.38+.14*cos(6.*d-24.*t));
        for(int i=0;i<2;i++){
          float age=mod(clock+vents[i].z,vents[i].w);
          float r=length(basin-vents[i].xy)+.23*(skin-.3);
          float flare=(1.-smoothstep(.2,2.3,r))*(1.-smoothstep(.35,2.8,age));
          float ripple=ring(r,age);
          heat+=.67*flare+.29*ripple;
        }
        vec3 c=thermal(heat)+vec3(.08,.059,.047)*grit;
        gl_FragColor=vec4(c,1.);
      }`
  })
  const pool=new T.Mesh(new T.RingGeometry(.01,27.8,low?64:128,low?22:54).rotateX(-Math.PI/2),lake)
  pool.position.y=3.4
  root.add(pool)
  const spill=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
    vertexShader:`varying vec2 sheet;varying float seed;uniform float clock;
      void main(){
        sheet=uv;seed=modelMatrix[3].y*4.3;
        vec3 p=position;
        float fall=1.-uv.y;
        // The heavy centre accelerates down the face. Thinner
        // rivulets separate laterally on the way to the lake.
        float travel=sqrt(fall+.04)*10.-clock*3.72;
        float finger=sin(17.*uv.x+seed);
        p.x+=fall*(.38*sin(seed-travel)+.16*sin(2.3*travel+finger));
        p.z+=fall*(.18*finger+.27*cos(uv.x*23.+travel));
        p.x+=.44*sin(uv.y*11.+seed)*sin(fall*3.14);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:field+`varying vec2 sheet;varying float seed;
      void main(){
        float t=clock*.31;
        float fall=1.-sheet.y;
        vec2 p=vec2(sheet.x*6.+seed,sqrt(fall+.04)*5.-t*6.);
        float streak=lobe(p*vec2(1.4,.68));
        float splash=smoothstep(.83,1.,fall);
        float edge=abs(sheet.x-.5+.18*(streak-.52)+.05*sin(19.*fall+seed));
        float fine=texture2D(stone,p*vec2(.86,.34)).r;
        float width=.23+.15*sheet.y+.23*splash+.3*(streak-.5);
        float mask=1.-smoothstep(width-.16,width+.02,edge);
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
        float crust=lobe(fold)+.16*(fine-.32)+.32*edge;
        float shell=smoothstep(.53,.72,crust);
        float split=1.-smoothstep(.015,.067,abs(crust-.53));
        float thread=1.-smoothstep(.04,.18,abs(sheet.x-.48+.16*sin(fold.y+seed)));
        heat+=.17*split+.085*thread+.16*(streak-.55)-.46*shell;
        if(mask<.08||heat<.09&&edge>.22)discard;
        vec3 lava=thermal(heat);
        gl_FragColor=vec4(lava+shell*vec3(.066,.019,.009)*fine,1.);
      }`
  })
  const jets=[]
  for(const [a,w,h] of lips){
    const geo=new T.PlaneGeometry(w,h,18,62)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      const v=p.getY(i)/h+.5,u=p.getX(i)/w
      const ridge=Math.sin(31*u+a)+.33*Math.cos(73*u-4*v)
      p.setZ(i,17.8+v*3.9+v**6*9.3+.24*ridge+.11*Math.sin(v*13+a))
      p.setX(i,p.getX(i)+.4*Math.cos(8*v+a))
    }
    const stream=new T.Mesh(geo,spill)
    stream.rotation.y=a;stream.position.y=h*.5+3.15
    root.add(stream)
    for(let i=0;i<(low?45:130);i++){
      const angle=i*2.4+a,r=.27+1.89*(i*.618%1)
      jets.push(17.8*Math.sin(a),17.8*Math.cos(a),i*.736%1,r*Math.cos(angle),r*Math.sin(angle),.32+2.08*(i*.329%1)**3)
    }
  }
  const shower=new T.BufferGeometry(),data=new T.InterleavedBuffer(new Float32Array(jets),6)
  shower.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
  shower.setAttribute('burst',new T.InterleavedBufferAttribute(data,3,3))
  const splash=new T.Points(shower,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`attribute vec3 burst;uniform float clock;varying float energy;
      void main(){
        float t=fract(position.z+clock*sqrt(1.225/burst.z));
        vec2 loc=position.xy+burst.xy*(.35+1.48*t);
        vec4 eye=modelViewMatrix*vec4(loc.x,3.43+4.*burst.z*t*(1.-t),loc.y,1.);
        gl_Position=projectionMatrix*eye;gl_PointSize=clamp(87./-eye.z,1.,9.);
        energy=1.-t;
      }`,
    fragmentShader:`varying float energy;void main(){
      vec2 d=gl_PointCoord-.5;
      gl_FragColor=vec4(3.,.18+energy*.57,.028,exp(-15.*dot(d,d))*energy);
    }`
  }))
  splash.frustumCulled=false;root.add(splash)
  const drops=[]
  for(let i=0;i<(low?76:192);i++){
    const a=2.4*i,r=.34+1.83*(i*.319%1)
    drops.push(i%2,i*.0671%1,i*.729%1,r*Math.cos(a),r*Math.sin(a),6+8*(i*.5117%1))
  }
  const plume=new T.BufferGeometry(),stream=new T.InterleavedBuffer(new Float32Array(drops),6)
  plume.setAttribute('position',new T.InterleavedBufferAttribute(stream,3,0))
  plume.setAttribute('velocity',new T.InterleavedBufferAttribute(stream,3,3))
  const spray=new T.Points(plume,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock,vents:{value:vents}},
    vertexShader:`attribute vec3 velocity;uniform vec4 vents[2];uniform float clock;
      varying float glow;
      void main(){
        vec4 vent=vents[int(position.x)];
        float age=mod(clock+vent.z,vent.w)-position.y*.59;
        float flight=2.*velocity.z/9.81;
        float t=clamp(age,0.,flight);
        vec2 point=vent.xy+velocity.xy*(.17+t);
        vec4 eye=modelViewMatrix*vec4(point.x,3.43+t*(velocity.z-4.905*t),point.y,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((46.+131.*position.z)/max(.1,-eye.z),1.,22.);
        glow=smoothstep(0.,.09,age)*(1.-smoothstep(.51,1.,age/flight));
      }`,
    fragmentShader:`varying float glow;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float core=exp(-19.*dot(d,d));
        gl_FragColor=vec4(3.1,.19+.86*glow*core,.045,glow*core);
      }`
  }))
  spray.frustumCulled=false;root.add(spray)
  return near=>{splash.visible=spray.visible=near}
}
