import * as T from 'three'
import {haze,lamps} from './lens.js'
import {styles} from './styles.js'
import {spatter} from './spatter.js'

// Powder, dust, fire and blood from fluid simulations, played back on cards and
// lit by the sun of the scene. One grey picture holds sixteen moments of every
// clip side by side: how much there is and, in the strip below, how much light
// gets through from the right, the left, the top and the front.
const frames=16,tall=3488,wide=256
// `time` is when each moment happens in the simulation and `reach` how far it
// has spread by then, so the card can glide from one to the next.
const slow=[1,2,3,4.5,6,8,10.5,13.5,17,21,26,31,37,44,52,61]
const roll=[1.5,3,5,7,9.5,12.5,16,20,25,30,36,43,51,60,70,82]
const spill=[.16,.32,.5,.7,.92,1.15,1.4,1.68,2,2.35,2.75,3.2,3.7,4.25,4.85,5.5]
const clips={
  side:{y:0,h:224,anchor:[.17,.5],time:slow,pace:62,reach:[.068,.118,.161,.219,.266,.315,.369,.405,.431,.456,.481,.499,.513,.528,.542,.551]},
  other:{y:448,h:224,anchor:[.17,.5],time:slow,pace:62,reach:[.067,.117,.163,.221,.267,.315,.37,.408,.434,.46,.484,.501,.515,.529,.543,.551]},
  toward:{y:896,h:224,anchor:[.3,.5],time:slow,pace:62,reach:[.054,.085,.114,.151,.181,.21,.242,.265,.281,.298,.314,.325,.336,.345,.355,.362]},
  front:{y:1344,h:224,anchor:[.5,.5],time:slow,pace:62,reach:[.042,.058,.073,.09,.104,.117,.132,.142,.15,.156,.161,.164,.165,.166,.167,.168]},
  dust:{y:1792,h:128,anchor:[.13,.03],time:roll,pace:70,reach:[.08,.133,.193,.242,.298,.336,.366,.396,.422,.44,.459,.479,.496,.511,.524,.533]},
  drift:{y:2048,h:128,anchor:[.13,.03],time:roll,pace:70,reach:[.083,.135,.194,.242,.303,.347,.381,.414,.442,.461,.482,.501,.518,.533,.543,.551]},
  fire:{y:2304,h:160,anchor:[.22,.5]},
  spray:{y:2464,h:256,anchor:[.14,.5],time:spill,pace:10.4,wet:true},
  splash:{y:2720,h:256,anchor:[.14,.5],time:spill,pace:10.4,wet:true},
  spit:{y:2976,h:256,anchor:[.3,.5],time:spill,pace:10.4,wet:true},
  splat:{y:3232,h:256,anchor:[.3,.5],wet:true},
  flash:{y:0,h:256,anchor:[.5,.5]}
}
const names=Object.keys(clips)
const SMOKE=0,FIRE=1,FLASH=2
const tones={
  smoke:[.6,.56,.5],steel:[.72,.74,.78],turf:[.4,.32,.22],sand:[.68,.54,.37],ash:[.2,.185,.18],grit:[.33,.305,.275],
  blood:[1,1,1],sweat:[1,1,1]
}
const fires={}
// A signature move throws powder and fire in the fighter's own colour.
for(const [i,{hue}] of styles.entries()){
  const most=Math.max(hue.r,hue.g,hue.b),pure=hue.clone().multiplyScalar(1/most)
  tones['hue'+i]=pure.toArray().map(v=>.06+.6*v**1.25)
  fires['hue'+i]=pure.toArray()
}
const warm=new T.Color(1,.8,.55)
const pick=list=>list[Math.floor(Math.random()*list.length)]

const cards=`attribute vec4 spot,lean,look,tone,glide,cell;
  uniform vec3 sun;
  varying vec2 at;
  flat varying vec4 vLook,vTone,vGlide,vCell;
  flat varying vec3 ex,ey,ez,toSun;
  flat varying vec2 vPivot;
  varying vec3 eyeAt;
  void main(){
    vLook=look;vTone=tone;vGlide=glide;vCell=cell;vPivot=lean.zw;
    at=position.xy;
    toSun=normalize(mat3(viewMatrix)*sun);
    vec2 p=(position.xy-lean.zw)*vec2(1.,cell.z)*spot.w;
    vec4 eye;
    if(look.w<0.){
      // Flat on the floor, turned by the lean.
      eye=viewMatrix*vec4(spot.xyz+vec3(p.x*lean.x-p.y*lean.y,0.,-p.x*lean.y-p.y*lean.x),1.);
      eye.xyz*=1.-.012/max(.4,-eye.z);
      ex=mat3(viewMatrix)*vec3(lean.x,0.,-lean.y);ey=mat3(viewMatrix)*vec3(-lean.y,0.,-lean.x);ez=mat3(viewMatrix)*vec3(0.,1.,0.);
    }else{
      eye=viewMatrix*vec4(spot.xyz,1.);
      float far=max(.4,-eye.z);
      // In front of the bodies or behind them.
      eye.xyz*=1.+look.z/far;
      // Clouds shrink out of the way of a lens that comes close. Fire stays.
      p*=vec2(look.w,1.)*max(step(.5,cell.w),smoothstep(.35,1.7,far));
      float side=sign(lean.x),c=abs(lean.x);
      ex=vec3(c*side,lean.y,0.);ey=vec3(-lean.y*side,c,0.);ez=vec3(0.,0.,1.);
      eye.xy+=p.x*ex.xy+p.y*ey.xy;
    }
    eyeAt=eye.xyz;
    gl_Position=projectionMatrix*eye;
  }`
const shared=`uniform sampler2D map;
  uniform vec3 sunlight,skylight;
  varying vec2 at;
  flat varying vec4 vLook,vTone,vGlide,vCell;
  flat varying vec3 ex,ey,ez,toSun;
  flat varying vec2 vPivot;
  varying vec3 eyeAt;
  // Its neighbours on the sheet must not shine through along the edge.
  float inside(){vec2 e=min(at,1.-at);return smoothstep(.004,.035,min(e.x,e.y));}
  // Each moment is stretched to the size the splash has right now.
  vec2 grown(float by){return vPivot+(at-vPivot)*by;}
  float mass(vec2 p,float f){
    vec2 q=clamp(p,vec2(.004),vec2(.996));
    return texture2D(map,vec2((f+q.x)/${frames}.,vCell.x+(1.-q.y)*vCell.y)).r;
  }`
// On the sheet of the lens there is no depth test, so nothing ends in a hard
// line where it meets a body or the ground.
const soften=`uniform sampler2D depths;
  uniform vec2 room;
  uniform float nearest;
  float clearance(float over){
    float z=nearest/max(.00001,1.-texture2D(depths,gl_FragCoord.xy*room).r);
    return smoothstep(0.,over,z+eyeAt.z);
  }`
export function flipbook(scene,low){
  const most=low?34:84,stains=low?10:26
  const map={value:null}
  const ready=new T.ImageLoader().loadAsync(`/island/flipbook${low?'-small':''}.webp?v=3`).then(async picture=>{
    await picture.decode?.().catch(()=>{})
    const sheet=new T.Texture(picture)
    sheet.format=T.RedFormat;sheet.colorSpace=T.NoColorSpace;sheet.flipY=false
    sheet.anisotropy=1;sheet.needsUpdate=true
    map.value=sheet
  },()=>{}) // A fight without effects beats no fight.
  const sun={value:new T.Vector3(-.47,.79,-.4)},sunlight={value:new T.Color(1.6,1.4,1.1)},skylight={value:new T.Color(.42,.5,.6)}
  let key=null,fill=null
  const layout={spot:4,lean:4,look:4,tone:4,glide:4,cell:4}
  function deck(size,material,order,home=scene){
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,1,1,0,0,1,0],3))
    g.setIndex([0,1,2,0,2,3])
    const slots={}
    for(const [name,width] of Object.entries(layout)){
      slots[name]=new T.InstancedBufferAttribute(new Float32Array(size*width),width).setUsage(T.DynamicDrawUsage)
      g.setAttribute(name,slots[name])
    }
    const mesh=new T.Mesh(g,material)
    // After the painted floors, which come late and would cover it.
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=order
    home.add(mesh)
    let n=0
    return {
      mesh,start(){n=0},
      put(at,size,cos,sin,clip,frame,shift,width,tone,opacity,s0,s1,glow,kind){
        if(n>=slots.spot.count)return
        slots.spot.setXYZW(n,at.x,at.y,at.z,size)
        slots.lean.setXYZW(n,cos,sin,clip.anchor[0],clip.anchor[1])
        slots.look.setXYZW(n,frame,0,shift,width)
        slots.tone.setXYZW(n,tone[0],tone[1],tone[2],opacity)
        slots.glide.setXYZW(n,s0,s1,glow,0)
        slots.cell.setXYZW(n++,clip.y/tall,clip.h/tall,clip.h/wide,kind)
      },
      finish(){
        g.instanceCount=n;mesh.visible=n>0
        if(n)for(const slot of Object.values(slots))slot.needsUpdate=true
      },
      warm(){g.instanceCount=1;mesh.visible=true}
    }
  }
  const over={transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}
  // Blood is solid and stands in the scene itself. The lens reads the alpha to
  // keep it at full strength while the scenery drops away. Above one is out of
  // reach for leaves and water. The small target stops at one, so there it is
  // pulled down to nine tenths.
  const solid={...over,depthWrite:true,depthTest:true,
    ...low?{blendSrcAlpha:T.ConstantAlphaFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,blendAlpha:.9}:{blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor}}
  const uniforms={map,sun,sunlight,skylight,...haze.uniforms}
  const fluid=clear=>new T.ShaderMaterial({
    ...clear?over:solid,uniforms,vertexShader:cards,
    fragmentShader:`${shared}
      ${clear?soften:''}
      float deep(vec2 o){
        vec2 a=(at-vPivot+o);
        return mix(mass(vPivot+a*vGlide.x,floor(vLook.x)),mass(vPivot+a*vGlide.y,min(${frames-1}.,floor(vLook.x)+1.)),fract(vLook.x));
      }
      void main(){
        float v=(deep(vec2(0.))-vGlide.z)*inside();
        float soft=max(.025,fwidth(v)*.75);
        float a=smoothstep(.315-soft,.315+soft,v)*vTone.a;
        if(a<.4)discard;
        // The thickness bends the surface, so light runs over it.
        const float e=.0052;
        vec2 slope=vec2(deep(vec2(e,0.))-vGlide.z-v,deep(vec2(0.,e/vCell.z))-vGlide.z-v);
        float body=smoothstep(.3,.9,v);
        vec3 n=normalize(vec3(-slope*${low?'6.':'7.'},.5+.4*body));
        n=normalize(ex*n.x+ey*n.y+ez*n.z);
        vec3 view=normalize(-eyeAt);
        float wrap=max(0.,.25+.75*dot(n,toSun));
        vec3 upward=mat3(viewMatrix)*vec3(0.,1.,0.);
        vec3 bounce=reflect(-view,n);
        float sky=smoothstep(-.35,.7,dot(bounce,upward));
        float facing=max(${clear?'0.':'.35'},dot(n,view)),fresnel=.04+.96*pow(1.-facing,5.);
        float glint=pow(max(0.,dot(bounce,toSun)),90.)*5.+pow(max(0.,dot(bounce,toSun)),14.)*.16;
        // A flat patch would flare up all at once.
        glint*=smoothstep(.004,.03,length(slope));
        ${clear?`// Sweat is clear: only its edges and its shine show.
        a*=(.12+.5*fresnel+.3*(1.-body))*clearance(.05);
        glint=min(1.1,glint*.5)*(1.-.85*body)*clearance(.05);
        vec3 c=skylight*.8;`:`// Thin blood lets the light through. Thick blood goes almost black.
        vec3 red=mix(vec3(.34,.011,.006),vec3(.075,.0016,.0012),smoothstep(.36,.8,v));
        if(vLook.w<0.)red*=.45; // It dries on the floor.
        vec3 c=red*(sunlight*wrap+skylight*(.7+.3*dot(n,upward)))+(1.-body)*vec3(.045,.0008,.0008)*sunlight;`}
        c=c*a+vTone.a*smoothstep(.3,.36,v)*(sunlight*glint+skylight*sky*fresnel*${clear?'1.3':'.45'}${clear?'*clearance(.05)':''});
        gl_FragColor=vec4(c,max(a,min(1.,glint*vTone.a*.4)));
      }`
  })
  const liquid=deck(most+stains,fluid(false),7),sweat=deck(low?8:20,fluid(true),2,haze.scene)
  const vapour=deck(most+16,new T.ShaderMaterial({
    ...over,uniforms,vertexShader:cards,
    fragmentShader:`${shared}
      ${soften}
      vec4 light(vec2 p,float f){
        vec2 q=vec2(clamp(p.x,.012,.988),clamp(1.-p.y,.02,.98))*.5;
        float x=(f+q.x)/${frames}.,y=vCell.x+vCell.y*(1.+q.y);
        const float across=.5/${frames}.;
        return vec4(texture2D(map,vec2(x,y)).r,texture2D(map,vec2(x+across,y)).r,
          texture2D(map,vec2(x,y+.5*vCell.y)).r,texture2D(map,vec2(x+across,y+.5*vCell.y)).r);
      }
      void main(){
        vec2 centre=(at-vPivot)*vec2(1.,vCell.z);
        if(vCell.w>1.5){
          // The light of the blow itself, gone after a few pictures.
          float r=length(centre)*2.;
          float g=pow(max(0.,1.-r),3.)*.9+.1*pow(max(0.,1.-r),1.2);
          g*=clearance(.12);
          gl_FragColor=vec4(vTone.rgb*g*vTone.a,g*min(1.,vTone.a)*.5);
          return;
        }
        float f=floor(vLook.x),u=fract(vLook.x);
        if(vCell.w>.5){
          float next=mod(f+1.,${frames}.);
          float v=mix(mass(at,f),mass(at,next),u);v*=v*1.5;
          v*=vTone.a*clearance(.1)*inside();
          // White hot in the middle, the fighter's colour further out.
          vec3 c=vTone.rgb*(3.4*v+.5*sqrt(v))+vec3(1.,.82,.6)*2.4*smoothstep(.4,1.3,v)*v;
          gl_FragColor=vec4(c,min(1.,v*.9));
          return;
        }
        vec2 p=grown(vGlide.x),q=grown(vGlide.y);
        float next=min(${frames-1}.,f+1.);
        float a=mix(mass(p,f),mass(q,next),u);
        // Fine wisps the simulation is too coarse for, and thin parts go first.
        a=clamp((a-vCell.w)/(1.-vCell.w),0.,1.);
        a=1.-pow(1.-min(.995,a),vTone.a*2.2);
        a*=clearance(.22)*inside();
        if(a<.004)discard;
        vec4 through=${low?'light(u<.5?p:q,u<.5?f:next)':'mix(light(p,f),light(q,next),u)'};
        vec3 s=vec3(dot(toSun,ex),dot(toSun,ey),dot(toSun,ez));
        vec3 s2=s*s;
        float lit=(s.x>0.?through.x:through.y)*s2.x+(s.y>0.?through.z:.3*through.z)*s2.y;
        // With the sun behind it, the thin edges light up.
        lit+=s.z>0.?through.w*s2.z:s2.z*(.16+1.5*pow(1.-a,1.6));
        lit=lit*lit*1.25;
        float open=.62*through.z+.2*through.w+.09*(through.x+through.y);
        vec3 c=vTone.rgb*(sunlight*lit*.95+skylight*open*1.05+sunlight*vec3(.09,.075,.05)*(1.-.5*through.z));
        // Lit from inside by the blow.
        c+=vTone.rgb*vec3(1.,.72,.42)*vGlide.z*exp(-dot(centre,centre)*26.)*(.35+.65*(1.-a*.6));
        gl_FragColor=vec4(c*a,a);
      }`
  }),1,haze.scene)
  const drops=spatter(scene,low,uniforms)
  const live=[],marks=[],burning=new Map(),right=new T.Vector3(),up=new T.Vector3(),off=new T.Vector3(),still=new T.Vector3()
  function play(kind,tone,point,size,{way=still,shift=0,run=null,delay=0,rate=1,opacity=1,glow=0,flip=false,clear=false,life=0}={}){
    if(live.length>=most)live.shift()
    live.push({clip:clips[kind],tone:tones[tone]??tone,at:point.clone(),size,way:way.clone(),shift,
      run:run?.clone()??null,age:-delay,rate,opacity,glow,flip,clear,life})
  }
  // The jet is simulated once and seen from three sides. Take the closest.
  const jet=new T.Vector3()
  function toward(way,cam=lens){
    if(!cam)return 'side'
    jet.copy(way).normalize()
    const near=jet.dot(off.setFromMatrixColumn(cam.matrixWorld,2))
    return near>.86?'front':near>.42?'toward':pick(['side','other'])
  }
  let lens=null
  const spread=new T.Vector3(),at=new T.Vector3()
  const powder=(point,way,tone,size,options)=>play(toward(way),tone,point,size,{way,...options})
  // Low rolls of dust that run off over the ground.
  function puffs(point,count,tone,size,push,travel=null){
    const turn=Math.random()*6.3
    for(let i=0;i<count;i++){
      const a=turn+(i+.6*Math.random())/count*2*Math.PI
      spread.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(push*(.7+.6*Math.random()))
      if(travel)spread.addScaledVector(travel,.6+.5*Math.random())
      play(pick(['dust','drift']),tone,at.copy(point).addScaledVector(spread,.05),1.25*size*(.7+.6*Math.random()),
        {run:spread,way:spread,delay:.04*Math.random(),rate:1+.4*Math.random(),opacity:.3})
    }
  }
  const back=new T.Vector3()
  return {
    ready,puffs,
    // Fire on a fist or a boot, called every frame. It streams off behind the
    // limb and climbs while the limb is still. No point lets it die down. It
    // stands behind the head, so a raised guard never covers the face.
    flame(slot,point,palette,size,dt){
      let s=burning.get(slot)
      if(!point&&!s)return
      if(!s){
        s={at:point.clone(),was:point.clone(),way:new T.Vector3(0,1,0),age:slot*.13,heat:0}
        burning.set(slot,s)
      }
      if(point){
        s.tone=fires[palette];s.full=size
        if(dt>0){
          back.copy(s.was).sub(point).divideScalar(dt).clampLength(0,14)
          s.way.lerp(back.multiplyScalar(.45).add(up.set(0,1,0)),1-Math.exp(-dt*22))
          s.was.copy(point)
        }
        s.at.copy(point)
      }
      s.heat=T.MathUtils.clamp(s.heat+(point?dt/.07:-dt/.24),0,1)
      if(s.heat<=0&&!point){burning.delete(slot);return}
      s.age+=dt
      s.size=s.full*(.5+.5*s.heat)*(.85+.075*Math.min(6,s.way.length()))
    },
    // Blood that reached a hard floor stays there.
    stain(point,way,size){
      if(marks.length>=stains)marks.shift()
      marks.push({at:point.clone(),turn:Math.atan2(-way.z,way.x)+(Math.random()-.5)*.7,size,frame:Math.floor(Math.random()*frames),grow:-3.2})
    },
    // Compiled and uploaded with the fighters, so the first hit never stutters.
    warm(){liquid.warm();sweat.warm();vapour.warm();drops.warm()},
    // Dust thrown out in a circle by a body that slams down.
    ring(point,tone,force=1){
      const n=low?6:11,turn=Math.random()
      for(let i=0;i<n;i++){
        const a=(i+turn+.4*Math.random())/n*2*Math.PI
        spread.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(force*(1.6+.9*Math.random()))
        play(pick(['dust','drift']),tone,at.copy(point).addScaledVector(spread,.08),(1.15+.7*Math.random())*force,
          {run:spread,way:spread,delay:.03*Math.random(),rate:.85+.3*Math.random(),opacity:.38})
      }
    },
    cloud(point,way,tone,size,shift=.4){powder(point,way,tone,size,{shift,rate:.8,opacity:.5,glow:3})},
    // Weight runs from .5 for a jab to 2.2 for the blow that ends a fight.
    hit(point,direction,{weight=1,guard=false,parry=false,body=false,signed=null,floor=null,soil='grit'}={}){
      const way=direction.clone().normalize(),ground=floor?.y??point.y-1.4
      if(guard){
        // Leather on leather: a puff of chalk, and sparks off a perfect block.
        play('flash',parry?[2.6,3.2,4.2]:[1.5,1.35,1.1],point,parry?1.5:.4+.2*weight,{shift:-.3,life:.09})
        play('front','smoke',point,(parry?1.5:.65)+.4*weight,{shift:.05,flip:Math.random()<.5,rate:1.5,opacity:parry?.4:.24,glow:parry?4:0})
        if(parry)drops.throw('spark',point,way.negate(),low?12:30,5.5,ground)
        return
      }
      const spray=way.clone();spray.y+=.22
      play('flash',[3.4,2.5,1.5],point,.5+.42*weight,{shift:-.3,life:.075})
      const wet=!body||weight>1.6
      play(pick(way.dot(off.setFromMatrixColumn(lens?.matrixWorld??scene.matrixWorld,2))>.42?['spit']:['spray','splash']),wet?'blood':'sweat',point,wet?.62+.32*weight:.42+.36*weight,{way:spray,shift:-.2,clear:!wet,rate:wet?1:1.4})
      drops.throw(wet?'blood':'sweat',point,spray,(low?5:12)*(.6+weight),2.4+1.6*weight,ground)
      if(wet&&weight>.7)drops.throw('sweat',point,spray,(low?3:9)*weight,3+1.4*weight,ground)
      if(weight>=.7)powder(point,way,signed??'smoke',.85+.95*weight,{shift:.4,opacity:signed?.55:.12+.13*weight,glow:signed?5:2.2,rate:1.15-.13*weight})
      if(weight>=1&&floor)puffs(floor,Math.round(2+2*weight),soil,.8+.24*weight,1,way.setY(0).multiplyScalar(1.7))
    },
    clear(){live.length=marks.length=0;burning.clear();lamps.count.value=0;for(const d of [liquid,sweat,vapour])d.mesh.visible=false;drops.clear()},
    // The first moments play on through a frozen hit, then hang with it.
    update(dt,real,cam){
      lens=cam
      if(!key)for(const o of scene.children){
        if(o.isDirectionalLight&&o.castShadow)key=o
        if(o.isHemisphereLight)fill=o
      }
      if(key){
        sun.value.copy(key.position).sub(key.target.position).normalize()
        sunlight.value.copy(key.color).multiplyScalar(key.intensity/Math.PI)
        skylight.value.copy(fill.color).multiplyScalar(.32+.2*fill.intensity)
      }
      for(const d of [liquid,sweat,vapour])d.start()
      right.setFromMatrixColumn(cam.matrixWorld,0);up.setFromMatrixColumn(cam.matrixWorld,1)
      for(const s of marks){
        // It has to fall first.
        s.grow=Math.min(1,s.grow+dt*9)
        if(s.grow>0)liquid.put(s.at,s.size*(.3+.7*s.grow),Math.cos(s.turn),Math.sin(s.turn),clips.splat,s.frame,0,-1,tones.blood,1,1,1,0,0)
      }
      for(let i=live.length-1;i>=0;i--){
        const s=live[i],{clip}=s
        s.age+=s.age<.15?Math.max(dt,Math.min(real,.04)):dt
        if(s.run&&s.age>0){
          s.at.addScaledVector(s.run,dt)
          s.run.multiplyScalar(Math.exp(-dt*4.6))
        }
        if(clip.time&&s.age>0)s.now=s.age*clip.pace*s.rate+clip.time[0]
        if(s.age>(s.life||1.35*clip.time[frames-1]/clip.pace/s.rate))live.splice(i,1)
        else s.far=off.copy(s.at).applyMatrix4(cam.matrixWorldInverse).z-s.shift
      }
      // See-through things go from the back to the front.
      live.sort((a,b)=>a.far-b.far)
      const fireAt=()=>{
        for(const s of burning.values()){
          const turn=Math.atan2(s.way.dot(up),s.way.dot(right)),flat=Math.cos(turn)
          vapour.put(s.at,s.size,Math.abs(flat)<.001?.001:flat,Math.sin(turn),clips.fire,s.age*26%frames,.42,1,s.tone,.4+.6*s.heat,1,1,0,FIRE)
        }
      }
      let lit=false
      for(const s of live){
        if(s.age<=0)continue
        // Fire stands behind its fist, the powder in front of it comes after.
        if(!lit&&s.shift<.42){fireAt();lit=true}
        if(s.life){
          const left=1-s.age/s.life
          vapour.put(s.at,s.size*(1.15-.3*left),1,0,clips.flash,0,s.shift,1,s.tone,left*left,1,1,0,FLASH)
          continue
        }
        const {clip}=s,last=clip.time[frames-1],ahead=s.way.dot(right),flat=clip.h===128
        let k=0
        while(k<frames-2&&clip.time[k+1]<=s.now)k++
        const u=Math.min(1,Math.max(0,(s.now-clip.time[k])/(clip.time[k+1]-clip.time[k])))
        const over=Math.max(0,s.now/last-1)/.35
        const rise=flat||clip===clips.front?0:s.way.dot(up)
        const tilt=T.MathUtils.clamp(Math.atan2(rise,Math.max(.05,Math.abs(ahead))),-.8,.8),side=(ahead<0?-1:1)*(s.flip?-1:1)
        // Dust that runs toward the lens or away from it looks shorter.
        const width=flat?.6+.4*Math.min(1,Math.abs(ahead)/Math.max(.01,s.way.length())):1
        const spreadOf=i=>clip.wet?1-Math.exp(-.62*clip.time[i]):clip.reach[i]
        const a=spreadOf(k),b=spreadOf(k+1),now=a+(b-a)*u
        const frame=Math.min(frames-1.001,k+u)
        if(clip.wet){
          // It runs dry from the thin parts inward.
          (s.clear?sweat:liquid).put(s.at,s.size,Math.cos(tilt)*side,Math.sin(tilt),clip,frame,s.shift,1,s.tone,s.clear?1-T.MathUtils.smoothstep(s.now/last,.25,.7):1,a/now,b/now,.3*over,0)
        }else{
          const old=T.MathUtils.smoothstep(s.now/last,.45,1.35)
          vapour.put(s.at,s.size*(1+.12*over),Math.cos(tilt)*side,Math.sin(tilt),clip,frame,s.shift,width,s.tone,s.opacity*(1-old),a/now,b/now,s.glow*Math.exp(-s.age*17),.22*old)
        }
      }
      if(!lit)fireAt()
      // The nearest fires throw light, never quite steady.
      let bright=0
      for(const s of burning.values()){
        if(bright>3||s.at.distanceToSquared(cam.position)>81)continue
        const flicker=.8+.13*Math.sin(s.age*41)+.07*Math.sin(s.age*73+2)
        lamps.at.value[bright].set(s.at.x,s.at.y,s.at.z,.3+.38*s.size)
        lamps.hue.value[bright++].setRGB(...s.tone).lerp(warm,.3).multiplyScalar(.85*s.heat*flicker)
      }
      lamps.count.value=bright
      for(const d of [liquid,sweat,vapour])d.finish()
      drops.update(dt,real)
    }
  }
}
