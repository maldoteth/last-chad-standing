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

// Blood leaves the far side of a head in gouts: a heavy front with a tail that
// was thrown a moment later. Air stops the front first, so each one shoots out
// as a spike, gathers into a sickle and tears into drops.
const drag=17
const gout=`
  attribute vec4 spot,fly,pull,trait;
  varying vec2 at;
  varying vec3 across,along,eyeAt;
  varying float girth;
  flat varying float seed,torn,clear;
  vec3 flight(float t){return fly.xyz*(1.-exp(-${drag}.*t))/${drag}.+pull.xyz*t*t;}
  void main(){
    float s=position.x,age=spot.w,late=fly.w*(1.-s),t=max(0.,age-late),r=pull.w;
    seed=trait.x;torn=trait.y;clear=trait.z;at=position.xy;
    vec3 way=normalize(fly.xyz*exp(-${drag}.*t)+pull.xyz*2.*t+fly.xyz*.02);
    // Never shorter than it is thick.
    vec3 p=spot.xyz+flight(t)+way*r*(s*2.3-1.15);
    float front=(s-.8)/.2;
    girth=s<.8?pow(s/.8,.85)*(.9+.1*sin(s*19.+seed*40.)):sqrt(max(0.,1.-front*front));
    girth*=1.-.35*torn;
    vec4 eye=viewMatrix*vec4(p,1.);
    along=normalize(mat3(viewMatrix)*way);
    across=normalize(cross(along,eye.xyz));
    eye.xyz+=across*position.y*r*girth;
    eyeAt=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`
const flesh=`
  uniform vec3 sun,sunlight,skylight;
  varying vec2 at;
  varying vec3 across,along,eyeAt;
  varying float girth;
  flat varying float seed,torn,clear;
  void main(){
    float x=at.y,s=at.x;
    // It pinches where it is thinnest, and the pieces draw together.
    float bead=.5+.5*sin(s*(9.+9.*fract(seed*7.3))+seed*31.+1.7*sin(s*5.+seed*13.));
    float left=1.-smoothstep(.1,1.,torn)*(1.25-.75*bead-.35*s);
    float edge=max(0.,left)-abs(x)*(1.+.12*sin(s*31.+seed*17.)*(1.-s)),soft=max(.02,fwidth(edge));
    float a=smoothstep(0.,soft,edge);
    if(a<.4||girth<.02)discard;
    x=clamp(x/max(.05,left),-1.,1.);
    vec3 view=normalize(-eyeAt),front=normalize(view-along*dot(view,along));
    float round=sqrt(max(0.,1.-x*x)),cap=smoothstep(.78,1.,s);
    vec3 n=normalize(normalize(across)*(x+.16*sin(s*37.+x*3.+seed*9.))+front*round*(1.-.55*cap)+normalize(along)*(cap*.9-.15*(1.-s)));
    vec3 toSun=normalize(mat3(viewMatrix)*sun),upward=mat3(viewMatrix)*vec3(0.,1.,0.),bounce=reflect(-view,n);
    float thick=round*girth,fresnel=.045+.955*pow(1.-clamp(dot(n,view),.1,1.),5.);
    float spark=max(0.,dot(bounce,toSun)),glint=pow(spark,160.)*9.+pow(spark,24.)*.4,sky=smoothstep(-.25,.7,dot(bounce,upward));
    // Dark where it is deep, and the sun shines through the thin edges.
    vec3 red=mix(vec3(.36,.006,.005),vec3(.075,.0012,.0016),thick);
    float wrap=max(0.,.25+.75*dot(n,toSun)),through=max(0.,dot(-n,toSun))*(1.-thick);
    vec3 c=red*(sunlight*(wrap+through)+skylight*(.62+.38*dot(n,upward)))+sunlight*glint+skylight*vec3(1.,.6,.55)*sky*fresnel*.45;
    if(clear>.5){
      // Water: the light goes through, bright where the sheet is thin.
      float froth=.5+.5*sin(s*83.+x*9.+seed*50.+3.*sin(s*29.-x*7.+seed*21.));
      froth*=froth*(1.-.6*thick);
      c=skylight*mix(vec3(1.),vec3(.55,.9,.92),thick)*(.8+.3*dot(n,upward)+.7*froth)+sunlight*(glint+(.22+.2*froth)*wrap)+skylight*sky*fresnel*1.5;
      a*=mix(.42,.9,froth)*(1.-.35*thick);
    }
    gl_FragColor=vec4(c*a,a);
  }`
// The light of the blow: a star with hard points, longest on the way out of
// the body. Two or three pictures and it is gone.
const flash=`
  attribute vec4 spot,look;
  attribute vec3 aim;
  varying vec2 at;
  varying vec3 eyeAt;
  flat varying vec2 lead;
  flat varying vec4 vLook;
  void main(){
    vLook=look;at=position.xy*2.;
    vec4 eye=viewMatrix*vec4(spot.xyz,1.);
    lead=(viewMatrix*vec4(aim,0.)).xy;
    eye.xy+=at*spot.w*1.7;
    eye.xyz*=1.-.35/max(.5,-eye.z);
    eyeAt=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`
const attributes={gout:{spot:4,fly:4,pull:4,trait:4},star:{spot:4,look:4,aim:3}}

export function splashes(scene,low,uniforms){
  const over={transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}
  // The lens reads the alpha to keep blood at full strength while the scenery
  // drops away, see flipbook.js.
  const solid={...over,depthWrite:true,depthTest:true,
    ...low?{blendSrcAlpha:T.ConstantAlphaFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,blendAlpha:.9}:{blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor}}
  function deck(name,sheet,most,material,home,order){
    const g=new T.InstancedBufferGeometry(),slots={}
    g.setAttribute('position',sheet.getAttribute('position'));g.setIndex(sheet.index)
    for(const [slot,width] of Object.entries(attributes[name])){
      slots[slot]=new T.InstancedBufferAttribute(new Float32Array(most*width),width).setUsage(T.DynamicDrawUsage)
      g.setAttribute(slot,slots[slot])
    }
    const mesh=new T.Mesh(g,material)
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=order
    home.add(mesh)
    return {g,mesh,slots,most,n:0}
  }
  const strip=new T.PlaneGeometry(1,2,low?14:26,2).translate(.5,0,0)
  const blood=deck('gout',strip,low?48:180,new T.ShaderMaterial({...solid,uniforms,vertexShader:gout,fragmentShader:flesh}),scene,7)
  const star=deck('star',new T.PlaneGeometry(1,1),low?4:10,new T.ShaderMaterial({...over,uniforms,vertexShader:flash,
    fragmentShader:`
      varying vec2 at;
      varying vec3 eyeAt;
      flat varying vec2 lead;
      flat varying vec4 vLook;
      ${soften}
      float chance(float n){return fract(sin(n*12.9898+vLook.x*78.233)*43758.5453);}
      void main(){
        // Its first picture is the fattest, then the points fly out of it.
        float age=vLook.y,best=0.,l=length(at)*1.7,to=atan(lead.y,lead.x),sure=min(1.,length(lead)*1.4);
        for(float i=0.;i<vLook.w;i++){
          float a=(i+.7*chance(i))/vLook.w*6.2831853,ahead=.5+.5*cos(a-to);
          float reach=mix(.4,1.,chance(i+9.))*mix(1.,mix(.42,1.75,ahead*ahead),sure)*(.95+.25*age);
          vec2 d=vec2(cos(a),sin(a));
          float u=dot(at*1.7,d),v=abs(at.x*d.y-at.y*d.x)*1.7;
          float w=.115*(.6+.7*chance(i+21.))*(1.-.75*age)*pow(max(0.,1.-u/reach),1.25);
          if(u>0.)best=max(best,smoothstep(0.,.012,w-v));
        }
        float core=1.-smoothstep(.13,.2,l/(1.-.6*age));
        float heat=max(best,core)*(1.-smoothstep(.6,1.,age)*.6)*clearance(.12);
        if(heat<.01)discard;
        gl_FragColor=vec4(mix(vec3(1.,.8,.52),vec3(1.,.97,.9),max(core,1.-l))*6.*vLook.z*heat,heat*.8);
      }`}),haze.scene,3)
  const live=[],decks=[blood,star]
  const side=new T.Vector3(),rise=new T.Vector3(),v=new T.Vector3()
  const kept=()=>live.reduce((n,s)=>n+(s.gouts?.length??0),0)
  return {
    flash(point,way,size,{count=11,life=.075,hot=1,on=null}={}){
      if(live.filter(s=>!s.gouts).length>=star.most)live.splice(live.findIndex(s=>!s.gouts),1)
      live.push({at:point.clone(),way:way.clone().normalize(),size,count,life,hot,on,was:null,age:0,seed:Math.random()*10})
    },
    // Everything goes the way of the blow. One or two big ones lead and the
    // rest follow, spread wider the smaller they are.
    burst(point,way,size,{count=16,life=.34,open=1,on=null}={}){
      count=Math.round(low?count*.5:count)
      while(live.length&&kept()+count>blood.most)live.splice(live.findIndex(s=>s.gouts),1)
      side.set(way.z,0,-way.x).normalize();rise.crossVectors(way,side).normalize()
      const swirl=Math.random()<.5?-1:1,gouts=[]
      for(let i=0;i<count;i++){
        const rank=i/count,small=.13+.87*Math.pow(1-rank,2.6)
        const up=open*((i%3-1)*(.2+.3*rank)+(.12+.3*rank)*(Math.random()*2-1))+.14,out=open*(.1+.4*rank)*(Math.random()*2-1)
        v.copy(way).normalize().addScaledVector(rise,up*(rise.y<0?-1:1)).addScaledVector(side,out).normalize()
        const fast=size*drag*(.85+.75*Math.random())*(.8+.5*rank)
        gouts.push({fly:[v.x*fast,v.y*fast,v.z*fast,(.026+.03*Math.random())*(1.25-.5*rank)],
          pull:[side.x*swirl*out,-2.6+9*up,side.z*swirl*out,size*(.1*small+.007)],
          trait:[Math.random(),.8+.4*Math.random(),0,0]})
      }
      live.push({at:point.clone(),gouts,life,on,was:null,age:0})
    },
    // Water that something heavy comes down in: a ring of tongues that leaps up
    // around it, highest on the side it moves to.
    crown(point,round,size,travel){
      const count=low?16:64,gouts=[],turn=Math.random()*6.3
      while(live.length&&kept()+count>blood.most)live.splice(live.findIndex(s=>s.gouts),1)
      const lean=travel?Math.min(1,Math.hypot(travel.x,travel.z)/2):0
      if(lean)side.set(travel.x,0,travel.z).normalize()
      for(let i=0;i<count;i++){
        const a=turn+(i+.8*Math.random())/count*2*Math.PI,small=Math.random()**1.6
        v.set(Math.sin(a),0,Math.cos(a))
        const from=[v.x*round,0,v.z*round],ahead=lean*v.dot(side),high=size*(.45+.75*Math.random())*(1+.7*ahead)
        const wide=size*(.35+.6*Math.random())
        if(lean)v.addScaledVector(side,.7*lean)
        gouts.push({from,fly:[v.x*wide*drag,high*drag,v.z*wide*drag,.03+.05*Math.random()],pull:[v.x*.5,-3.4-2*Math.random(),v.z*.5,size*(.01+.042*small)],
          trait:[Math.random(),1.1+.7*Math.random(),1,0]})
      }
      live.push({at:point.clone(),gouts,life:.5+.22*size,on:null,was:null,age:0})
    },
    warm(){for(const d of decks){d.g.instanceCount=1;d.mesh.visible=true}},
    clear(){live.length=0;for(const d of decks)d.mesh.visible=false},
    update(dt,real){
      blood.n=star.n=0
      for(let i=live.length-1;i>=0;i--){
        const s=live[i]
        // The first moments play on through a frozen hit, then hang with it. The
        // light never hangs.
        s.age+=Math.max(dt,!s.gouts||s.age<.07?Math.min(real,.034):real*.25)
        if(s.age>=s.life){live.splice(i,1);continue}
        carry(s,s.life)
        if(!s.gouts){
          const n=star.n++,{spot,look,aim}=star.slots
          spot.setXYZW(n,s.at.x,s.at.y,s.at.z,s.size);look.setXYZW(n,s.seed,s.age/s.life,s.hot,s.count)
          aim.setXYZ(n,s.way.x,s.way.y,s.way.z)
          continue
        }
        const {spot,fly,pull,trait}=blood.slots
        for(const q of s.gouts){
          const n=blood.n++
          spot.setXYZW(n,s.at.x+(q.from?.[0]??0),s.at.y,s.at.z+(q.from?.[2]??0),s.age);fly.setXYZW(n,...q.fly);pull.setXYZW(n,...q.pull)
          trait.setXYZW(n,q.trait[0],Math.min(1,Math.max(0,(s.age/s.life-.22)/.78*q.trait[1])),q.trait[2],0)
        }
      }
      for(const d of decks){
        d.g.instanceCount=d.n;d.mesh.visible=d.n>0
        if(d.n)for(const slot of Object.values(d.slots))slot.needsUpdate=true
      }
    }
  }
}
