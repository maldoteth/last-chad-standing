import * as T from 'three'
import {haze} from './lens.js'

// On the sheet of the lens there is no depth test, so nothing ends in a hard
// line where it meets a body or the ground.
export const soften=`uniform sampler2D depths;
  uniform vec2 room;
  uniform float nearest;
  float clearance(float over){
    float z=nearest/max(.00001,1.-texture2D(depths,gl_FragCoord.xy*room).r);
    return smoothstep(0.,over,z+eyeAt.z);
  }`

// The splash of a blow: a crown of blood that bursts open round the fist, whips
// out into curved tongues and tears into sickles and drops. It is a real body
// in the scene. The surface is a coarse bowl and the tongues are cut out of it
// for every pixel, so their points stay sharp however close the lens is.
const shape=`
  const float TAU=6.2831853;
  attribute vec4 spot,form,look;
  attribute vec3 aim;
  attribute float when;
  varying vec2 at;
  varying vec3 across,along,face,eyeAt;
  varying float arc;
  flat varying vec4 vForm,vLook;
  flat varying float age,big;
  // A bowl of petals that bend back as they fly.
  vec3 petal(float th,float v){
    float lean=form.y*(1.+.34*sin(th*2.+form.x*7.)+.2*sin(th*3.+form.x*13.))+look.w*v*v;
    lean=min(lean,1.05+.3*lean);
    vec3 z=aim.xyz,x=normalize(abs(z.y)<.95?cross(vec3(0.,1.,0.),z):cross(vec3(1.,0.,0.),z)),y=cross(z,x);
    vec3 p=(z*cos(lean)+(x*cos(th)+y*sin(th))*sin(lean))*v*(1.+.5*when);
    p.y-=.34*when*when*v;
    return p;
  }
  void main(){
    vForm=form;vLook=look;big=spot.w;age=when;
    at=vec2(position.x*TAU,position.y*1.4);
    float v=max(.015,at.y);
    vec3 p=petal(at.x,v),a=(petal(at.x+.02,v)-p)/.02,b=(petal(at.x,v+.02)-p)/.02;
    arc=length(a);
    mat3 turn=mat3(viewMatrix);
    across=turn*normalize(a);along=turn*normalize(b);face=turn*normalize(cross(a,b));
    vec4 eye=viewMatrix*vec4(spot.xyz+p*spot.w,1.);
    eye.xyz*=1.-look.z/max(.5,-eye.z);
    eyeAt=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`
const cut=(wet,light=false)=>`
  const float TAU=6.2831853;
  varying vec2 at;
  varying vec3 across,along,face,eyeAt;
  varying float arc;
  flat varying vec4 vForm,vLook;
  flat varying float age,big;
  float chance(float n){return fract(sin(n*12.9898+vForm.x*78.233)*43758.5453);}
  float sum,lean,tip,wide;
  void add(float d,float x,float s,float w){
    float k=exp(clamp(d*70.,-30.,30.));
    sum+=k;lean+=k*clamp(x,-1.,1.);tip+=k*s;wide+=k*w;
  }
  // How far inside the splash a point lies, where across its tongue, how close
  // to the tip and how wide the tongue is there.
  vec4 tongues(){
    float v=max(0.,at.y),loose=smoothstep(.12,.45,age);
    sum=lean=tip=wide=0.;
    // Edges are never quite straight, and the waves run outward.
    float sway=.018*sin(v*17.-age*9.+at.x*3.+vForm.x)+.009*sin(v*39.-age*16.-at.x*5.);
    for(float i=0.;i<vLook.y;i++){
      float a=chance(i),b=chance(i+17.),c=chance(i+31.);
      // Broad tongues, and between them threads that fly further.
      float thread=step(.5,fract(i*.5)),reach=mix(mix(.42,.86,b),mix(.6,1.,b),thread);
      float head=reach*(1.-pow(1.-min(1.,age*(2.3+c)+.12),3.));
      float tail=head*smoothstep(.1+.16*c,.92,age)*.93;
      float middle=(i+.62*a)/vLook.y*TAU+vForm.z*(.45+.9*c)*pow(v,1.35);
      float off=mod(at.x-middle+TAU*.5,TAU)-TAU*.5;
      off=off*arc+sway*v*(1.+thread);
      float s=(v-tail)/max(.02,head-tail),knob=(s-.9)*(s<.9?5.:12.);
      float full=vForm.w*(.55+.75*a)*(1.-.6*age*age)*(.86+.3*sin(v*15.+a*20.-age*7.));
      ${wet?`if(s>0.&&s<1.){
        // Broad where it leaves the fist, then a sickle with two points.
        float w=full*mix(1.,1.75*pow(s,.75),loose)*pow(1.-s,.85);
        // A thread carries a drop at its end.
        w=mix(w,full*(.15*pow(1.-s,.3)*mix(1.,s,loose)+.2*exp(-knob*knob)),thread);
        // At the end it pinches off.
        w*=1.-smoothstep(.38,.9,age)*(.72+.7*sin(s*(8.+7.*b)+a*20.+sin(s*5.+c*9.)));
        add(w-abs(off),off/max(.004,w),s,w);
      }`:''}
      // Drops that already tore off the tip.
      float gap=${wet?'.05+.3*age*(.6+b)':'-.42+.4*age*(.6+b)'},r=full*(${wet?'.17+.16*c':'.13+.12*c'})*smoothstep(.03,.12,age)*(1.-.7*age);
      for(float j=0.;j<${light?'0.':wet?'2.':'5.'};j++){
        vec2 to=vec2(off+${wet?'.02*(j-.5)*(b-.5)':'.07*(chance(i*7.+j)-.5)'},(v-head-gap*(1.+j*1.3)${wet?'':'-j*.13'})*.55);
        // Round in front, drawn out behind.
        float back=max(0.,-to.y/max(.003,r)),l=length(vec2(to.x*(1.+.75*back),to.y*(to.y<0.?.36:1.)));
        add(r-l,l/max(.003,r)*sign(off),1.,r*.6);
        r*=${wet?'.62':'.86'};
      }
    }
    ${wet?`// The sheet between them. It tears open from the middle.
    float rim=.3*(1.-pow(1.-min(1.,age*4.+.1),3.))+.05*sin(at.x*5.+vForm.x*4.)+.03*sin(at.x*11.-vForm.x);
    float hole=smoothstep(.1,.5,age)*.42+.05*sin(at.x*7.+vForm.x*3.)*smoothstep(.06,.2,age);
    add(min(rim-v,v-hole),0.,.3,.09);`:'if(sum<=0.)return vec4(-1.);'}
    return vec4(log(sum)/70.,lean/sum,tip/sum,wide/sum);
  }`
const attributes={spot:4,aim:3,when:1,form:4,look:4}
// What bursts out of a body goes along with that body and falls behind bit by
// bit, so it stays at the spot that was hit.
const step=new T.Vector3(),now=new T.Vector3()
export function carry(s,life){
  if(!s.on)return
  s.on.getWorldPosition(now)
  s.was??=now.clone()
  step.copy(now).sub(s.was)
  s.was.copy(now)
  if(step.lengthSq()<1)s.at.addScaledVector(step,1-.4*Math.min(1,Math.max(0,s.age/life)))
}
export function splashes(scene,low,uniforms){
  const most=low?8:20
  const over={transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}
  // The lens reads the alpha to keep blood at full strength while the scenery
  // drops away, see flipbook.js.
  const solid={...over,depthWrite:true,depthTest:true,
    ...low?{blendSrcAlpha:T.ConstantAlphaFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,blendAlpha:.9}:{blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor}}
  function deck(material,home,order){
    const g=new T.InstancedBufferGeometry(),sheet=new T.PlaneGeometry(1,1,low?28:48,low?6:12).translate(.5,.5,0)
    g.setAttribute('position',sheet.getAttribute('position'));g.setIndex(sheet.index)
    const slots={}
    for(const [name,width] of Object.entries(attributes)){
      slots[name]=new T.InstancedBufferAttribute(new Float32Array(most*width),width).setUsage(T.DynamicDrawUsage)
      g.setAttribute(name,slots[name])
    }
    const mesh=new T.Mesh(g,material)
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=order
    home.add(mesh)
    return {g,mesh,slots,n:0}
  }
  const body=`
        // Threads are round. A broad tongue is a sheet with a thick rim.
        float x=clamp(t.y,-1.,1.),flatter=smoothstep(.025,.075,t.w);
        float bend=mix(x,x*x*x*1.15-.42*x*(1.-x*x),flatter);
        float thick=mix(sqrt(max(0.,1.-x*x))*.8,.28+.6*smoothstep(.35,.8,abs(x)),flatter);
        thick=clamp(thick*(.55+t.w*7.),0.,1.);
        // Fine streaks run along it.
        float run=at.x*arc,streak=sin(run*85.+sin(at.y*11.+vForm.x*5.)*2.2)*.6+sin(run*140.-at.y*15.+vForm.x*9.)*.3;
        float ripple=sin(at.y*21.-age*16.+at.x*4.+vForm.x)*.6+sin(at.y*37.+at.x*9.)*.25;
        vec3 view=normalize(-eyeAt),front=normalize(face);
        if(dot(front,view)<0.)front=-front;
        vec3 n=normalize(normalize(across)*(bend*1.25+streak*.2)+front*(1.05-.85*abs(bend))+normalize(along)*(smoothstep(.75,1.,t.z)*.7+.2*ripple));
        vec3 toSun=normalize(mat3(viewMatrix)*sun),upward=mat3(viewMatrix)*vec3(0.,1.,0.),bounce=reflect(-view,n);
        float facing=clamp(dot(n,view),.1,1.),fresnel=.045+.955*pow(1.-facing,5.);
        float spark=max(0.,dot(bounce,toSun)),glint=pow(spark,140.)*10.+pow(spark,26.)*.5;
        float sky=smoothstep(-.25,.7,dot(bounce,upward));`
  const liquid=(options,wet,colour,head='')=>new T.ShaderMaterial({...options,uniforms,vertexShader:shape,
    fragmentShader:`uniform vec3 sun,sunlight,skylight;
      ${cut(wet)}
      ${head}
      void main(){
        vec4 t=tongues();
        float soft=max(.0006,fwidth(t.x)*.8);
        float a=smoothstep(-soft,soft,t.x);
        if(a<.35||t.w<soft*1.7)discard;
        ${body}
        ${colour}
      }`})
  const blood=deck(liquid(solid,true,`vec3 red=mix(vec3(.42,.009,.006),vec3(.1,.0016,.002),thick);
        float wrap=max(0.,.25+.75*dot(n,toSun)),through=max(0.,dot(-n,toSun))*(1.-thick);
        vec3 c=red*(sunlight*(wrap+through*.9)+skylight*(.62+.38*dot(n,upward)));
        c+=sunlight*glint+skylight*vec3(1.,.55,.5)*sky*fresnel*.4;
        // Lit up by the blow it comes from.
        c+=red*vec3(5.,3.2,2.)*exp(-age*22.)*vLook.x;
        gl_FragColor=vec4(c*a,a);`),scene,7)
  // Sweat flies off in drops, and they are clear: only their edges and their
  // shine show.
  const sweat=deck(liquid(over,false,`float old=1.-smoothstep(.45,.95,age);
        a*=(.2+.6*fresnel+.25*abs(bend))*old;
        gl_FragColor=vec4(skylight*a*.9+old*(sunlight*min(1.2,glint*.6)+skylight*sky*fresnel*1.2),max(a,min(1.,glint*.35)*old))*clearance(.05);`,soften),haze.scene,2)
  // The light of the blow: a star of hard points, gone after a few pictures.
  const star=deck(new T.ShaderMaterial({...over,uniforms,vertexShader:shape,
    fragmentShader:`${cut(true,true)}
      ${soften}
      void main(){
        vec4 t=tongues();
        float inner=smoothstep(-.004,max(.02,t.w*.9),t.x),near=max(0.,1.-at.y);
        float heat=inner*(.25+near)*(1.-age)*(1.-age)*clearance(.1);
        if(heat<.003)discard;
        gl_FragColor=vec4((mix(vLook.xxx*vec3(1.,.55,.2),vec3(1.,.9,.72),inner*near)*5.)*heat,heat*.4);
      }`}),haze.scene,3)
  const decks={blood,sweat,star}
  const live=[]
  return {
    // Shape: opening of the crown, swirl of the tongues, width, number, bend.
    throw(kind,point,way,size,{open=.8,swirl=1,wide=.2,count=9,bend=.45,life=.4,near=0,hot=1,on=null}={}){
      if(live.length>=most)live.shift()
      live.push({deck:decks[kind],at:point.clone(),way:way.clone().normalize(),size,open,swirl,wide,count:low?Math.min(count,7):count,bend,life,near,age:0,hot,on,was:null,seed:Math.random()*10})
    },
    warm(){for(const d of Object.values(decks)){d.g.instanceCount=1;d.mesh.visible=true}},
    clear(){live.length=0;for(const d of Object.values(decks))d.mesh.visible=false},
    update(dt,real){
      for(const d of Object.values(decks))d.n=0
      for(let i=live.length-1;i>=0;i--){
        const s=live[i]
        // The first moments play on through a frozen hit, then hang with it.
        s.age+=Math.max(dt,s.age<.09?Math.min(real,.034):real*.1)
        if(s.age>=s.life){live.splice(i,1);continue}
        carry(s,s.life)
        const {slots:{spot,aim,when,form,look}}=s.deck,n=s.deck.n++
        spot.setXYZW(n,s.at.x,s.at.y,s.at.z,s.size)
        aim.setXYZ(n,s.way.x,s.way.y,s.way.z);when.setX(n,s.age/s.life)
        form.setXYZW(n,s.seed,s.open,s.swirl,s.wide)
        look.setXYZW(n,s.hot,s.count,s.near,s.bend)
      }
      for(const d of Object.values(decks)){
        d.g.instanceCount=d.n;d.mesh.visible=d.n>0
        if(d.n)for(const slot of Object.values(d.slots))slot.needsUpdate=true
      }
    }
  }
}
