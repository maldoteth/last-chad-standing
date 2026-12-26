import * as T from 'three'
import {haze,lamps} from './lens.js'
import {styles} from './styles.js'
import {spatter} from './spatter.js'
import {carry,soften,splashes} from './splash.js'

// Smoke and fire from fluid simulations, played back on cards and lit by
// the sun of the scene. One grey picture holds sixteen moments of every
// clip side by side: how much there is and, in the strip below, how much light
// gets through from the right, the left, the top and the front.
const frames=16,tall=2208,wide=256
// `time` is when each moment happens in the simulation and `reach` how far it
// has spread by then, so the card can glide from one to the next.
const jets=[.4,.8,1.2,1.7,2.3,3,3.8,4.7,5.7,6.8,8,9.2,10.5,12,13.5,15]
const clips={
  side:{y:0,h:224,anchor:[.12,.5],time:jets,reach:[.059,.09,.116,.15,.178,.201,.233,.26,.28,.297,.312,.33,.344,.352,.367,.373]},
  other:{y:448,h:224,anchor:[.12,.5],time:jets,reach:[.059,.089,.117,.152,.181,.205,.239,.266,.287,.304,.319,.337,.351,.359,.373,.38]},
  toward:{y:896,h:224,anchor:[.3,.5],time:jets,reach:[.046,.064,.081,.101,.119,.134,.155,.171,.184,.195,.203,.214,.223,.229,.239,.243]},
  front:{y:1344,h:224,anchor:[.5,.5],time:jets,reach:[.036,.047,.057,.07,.081,.091,.104,.116,.124,.131,.137,.145,.152,.156,.163,.165]},
  fire:{y:1792,h:160,anchor:[.22,.5]},
  splat:{y:1952,h:256,anchor:[.3,.5]},
  flash:{y:0,h:256,anchor:[.5,.5]}
}
const names=Object.keys(clips)
const SMOKE=0,FIRE=1,FLASH=2
const tones={
  smoke:[.6,.56,.5],steel:[.72,.74,.78],turf:[.25,.195,.13],sand:[.68,.54,.37],ash:[.2,.185,.18],grit:[.33,.305,.275],rust:[.25,.205,.17],wood:[.33,.265,.19],
  blood:[1,1,1]
}
const fires={}
// A signature move throws powder and fire in the fighter's own colour.
for(const [i,{hue}] of styles.entries()){
  const most=Math.max(hue.r,hue.g,hue.b),pure=hue.clone().multiplyScalar(1/most)
  tones['hue'+i]=pure.toArray().map(v=>.06+.6*v**1.25)
  fires['hue'+i]=pure.toArray()
  tones['lit'+i]=pure.toArray().map((v,k)=>.55*tones.smoke[k]+.2*v)
}
const warm=new T.Color(1,.8,.55),ember=[.6,.42,.22]
const pick=list=>list[Math.floor(Math.random()*list.length)]

const cards=`attribute vec4 spot,lean,look,tone,glide,cell;
  attribute vec3 heat;
  uniform vec3 sun;
  varying vec2 at;
  flat varying vec4 vLook,vTone,vGlide,vCell;
  flat varying vec3 ex,ey,ez,toSun,vHeat;
  flat varying vec2 vPivot;
  varying vec3 eyeAt;
  void main(){
    vHeat=heat;vLook=look;vTone=tone;vGlide=glide;vCell=cell;vPivot=lean.zw;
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
      // Smoke shrinks out of the way of a lens that comes close. Fire stays.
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
  flat varying vec3 ex,ey,ez,toSun,vHeat;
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
export function flipbook(scene,low){
  const most=low?34:84,stains=low?10:26
  const map={value:null}
  const ready=new T.ImageLoader().loadAsync(`/island/flipbook${low?'-small':''}.webp?v=5`).then(async picture=>{
    await picture.decode?.().catch(()=>{})
    const sheet=new T.Texture(picture)
    sheet.format=T.RedFormat;sheet.colorSpace=T.NoColorSpace;sheet.flipY=false
    sheet.anisotropy=1;sheet.needsUpdate=true
    map.value=sheet
  },()=>{}) // A fight without effects beats no fight.
  const sun={value:new T.Vector3(-.47,.79,-.4)},sunlight={value:new T.Color(1.6,1.4,1.1)},skylight={value:new T.Color(.42,.5,.6)}
  let key=null,fill=null
  const layout={spot:4,lean:4,look:4,tone:4,glide:4,cell:4,heat:3}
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
      put(at,size,cos,sin,clip,frame,shift,width,tone,opacity,s0,s1,glow,kind,seed=0,hue=ember){
        if(n>=slots.spot.count)return
        slots.spot.setXYZW(n,at.x,at.y,at.z,size)
        slots.lean.setXYZW(n,cos,sin,clip.anchor[0],clip.anchor[1])
        slots.look.setXYZW(n,frame,0,shift,width)
        slots.tone.setXYZW(n,tone[0],tone[1],tone[2],opacity)
        slots.glide.setXYZW(n,s0,s1,0,seed)
        slots.heat.setXYZ(n,hue[0]*glow,hue[1]*glow,hue[2]*glow)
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
  const uniforms={map,sun,sunlight,skylight,...haze.uniforms}
  // What reached a hard floor. The lens leaves it alone, see splash.js.
  const pools=deck(stains,new T.ShaderMaterial({
    ...over,depthTest:true,uniforms,vertexShader:cards,
    fragmentShader:`${shared}
      float deep(vec2 o){return mass(at+o,floor(vLook.x));}
      void main(){
        float v=deep(vec2(0.))*inside(),soft=max(.025,fwidth(v)*.75);
        float a=smoothstep(.315-soft,.315+soft,v);
        if(a<.02)discard;
        const float e=.0052;
        vec2 slope=vec2(deep(vec2(e,0.))-v,deep(vec2(0.,e/vCell.z))-v);
        vec3 n=normalize(vec3(-slope*6.,.5+.4*smoothstep(.3,.9,v)));
        n=normalize(ex*n.x+ey*n.y+ez*n.z);
        vec3 view=normalize(-eyeAt),bounce=reflect(-view,n);
        // It dries where it lies.
        vec3 c=mix(vec3(.15,.005,.003),vec3(.034,.0007,.0005),smoothstep(.36,.8,v))*(sunlight*max(0.,.25+.75*dot(n,toSun))+skylight*.9);
        c+=sunlight*pow(max(0.,dot(bounce,toSun)),60.)*1.6*smoothstep(.004,.03,length(slope));
        gl_FragColor=vec4(c*a,a);
      }`
  }),7)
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
      float chance(vec2 p){p=fract(p*vec2(.1031,.1173));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.3);}
      float blur(vec2 p){
        vec2 i=floor(p),u=fract(p);u*=u*(3.-2.*u);
        return mix(mix(chance(i),chance(i+vec2(1.,0.)),u.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),u.x),u.y);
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
        float a=mix(mass(p,f),mass(q,next),u),gone=vCell.w*2.;
        if(gone>0.){
          // It breaks up from the fist outward, holes first, so the curls at the
          // far end are the last to go.
          float eat=gone*(1.5-1.3*smoothstep(.05,.5,length(centre)))+gone*.9*(blur(centre*13.+vGlide.w)+.5*blur(centre*29.-vGlide.w)-.75);
          a=clamp((a-eat)/max(.05,1.-eat),0.,1.);
        }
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
        c+=vHeat*exp(-dot(centre,centre)*26.)*(.35+.65*(1.-a*.6));
        gl_FragColor=vec4(c*a,a);
      }`
  }),1,haze.scene)
  const drops=spatter(scene,low,uniforms),splash=splashes(scene,low,uniforms)
  const live=[],marks=[],burning=new Map(),right=new T.Vector3(),up=new T.Vector3(),off=new T.Vector3(),still=new T.Vector3()
  function play(kind,tone,point,size,{way=still,shift=0,delay=0,rate=1,opacity=1,glow=0,flip=false,life=0,on=null,hue=null,flat=false}={}){
    if(live.length>=most)live.shift()
    live.push({clip:clips[kind],tone:tones[tone]??tone,at:point.clone(),size,way:way.clone(),shift,
      age:-delay,rate,opacity,glow,flip,life,on,hue,flat,was:null,seed:Math.random()*40})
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
  // Dust kicked up off the ground: the same jets, low and in all directions, or
  // all of them one way.
  function puffs(point,count,tone,size,travel=null){
    const turn=Math.random()*6.3
    for(let i=0;i<count;i++){
      const a=turn+(i+.5*Math.random())/count*2*Math.PI
      spread.set(Math.sin(a),0,Math.cos(a))
      if(travel)spread.multiplyScalar(.45).addScaledVector(travel,1).normalize()
      spread.y=.12+.16*Math.random()
      // Always from the side: head on a low jet looks like a ball.
      play(pick(['side','other']),tone,at.copy(point).addScaledVector(spread,.12),size*(.8+.6*Math.random()),
        {way:spread,flat:true,delay:.03*Math.random(),rate:1+.35*Math.random(),opacity:.42})
    }
  }
  const back=new T.Vector3(),burst=new T.Vector3()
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
    warm(){pools.warm();vapour.warm();splash.warm();drops.warm()},
    // Dust thrown out in a circle by a body that slams down.
    ring(point,tone,force=1){puffs(point,low?5:8,tone,1.15*force)},
    // A body slams into a wall: dust shoots out sideways along it.
    wall(point,out,force=1){
      const along=new T.Vector3(-out.z,0,out.x),count=low?4:7
      // It starts at the wall, behind the body.
      burst.copy(point).addScaledVector(out,-.12)
      splash.throw('star',burst,out,.5*force,{open:1.35,swirl:.15,wide:.09,count:9,bend:.1,life:.08})
      for(let i=0;i<count;i++){
        const a=(i+.6*Math.random())/count*2*Math.PI
        // Mostly down and to the sides, never a plume over the head.
        spread.copy(along).multiplyScalar(Math.cos(a)).addScaledVector(out,.35+.5*Math.random())
        spread.y+=Math.min(.3,Math.sin(a))
        powder(at.copy(burst).addScaledVector(spread,.1),spread,'rust',force*(.6+.6*Math.random()),{shift:.34,delay:.05*Math.random(),rate:.8+.3*Math.random(),opacity:.45})
      }
    },
    // A body goes through boards: a flash where they give, and wood dust that
    // shoots on with it.
    boards(point,way,force=1){
      splash.throw('star',point,way,.55*force,{open:1.25,swirl:.15,wide:.09,count:11,bend:.1,life:.08})
      for(let i=0,count=low?2:3;i<count;i++){
        spread.copy(way).multiplyScalar(.5+.7*Math.random())
        spread.x+=(Math.random()-.5)*1.5;spread.z+=(Math.random()-.5)*1.5;spread.y+=.05+.22*Math.random()
        powder(at.copy(point).addScaledVector(spread,.12),spread.normalize(),'wood',force*(.55+.45*Math.random()),{shift:.2,delay:.03+.07*Math.random(),rate:.85+.3*Math.random(),opacity:.38})
      }
    },
    // Powder in a fighter's colour bursts out one way.
    blast(point,way,tone,size,shift=.3){powder(point,way,tone,size,{shift,opacity:.8,glow:4})},
    // Weight runs from .5 for a jab to 2.2 for the blow that ends a fight.
    hit(point,direction,{weight=1,guard=false,parry=false,body=false,signed=null,floor=null,soil='grit',on=null}={}){
      const way=direction.clone().normalize(),ground=floor?.y??point.y-1.4
      if(guard){
        // Leather on leather: a puff of chalk, and sparks off a perfect block.
        splash.throw('star',point,way,parry?.62:.2+.12*weight,{open:parry?1.35:1.1,swirl:.15,wide:.09,count:parry?11:7,bend:.1,life:parry?.11:.07,hot:parry?1.6:.7})
        powder(point,way.negate(),'smoke',(parry?.95:.45)+.25*weight,{shift:.02,opacity:parry?.6:.4,glow:parry?4:0,rate:1.3})
        if(parry)drops.throw('spark',point,way,low?12:30,5.5,ground)
        return
      }
      const spray=way.clone();spray.y+=.16
      splash.throw('star',point,way,.3+.3*weight,{on,open:.62,swirl:.15,wide:.1,count:9,bend:.12,life:.06+.02*weight})
      // A crown round the fist, and on a hard blow a second one that shoots
      // out on the far side. A shot to the body only bursts out of the back:
      // round a waist it would read as cloth.
      const from=burst.copy(point),wet=!body||weight>1.6,kind=wet?'blood':'sweat',swirl=(Math.random()<.5?-1:1)*(.9+.5*Math.random())
      if(body&&wet)from.copy(point).addScaledVector(way,.3)
      else splash.throw(kind,point,spray,.31+.09*weight,{on,open:.95,swirl,count:11,wide:.15,life:.3+.07*weight})
      if(weight>=.7)splash.throw(kind,from,spray,.34+.25*weight,{on,open:.42,swirl:swirl*.8,count:13,wide:.14,bend:.3,life:.32+.08*weight})
      drops.throw(kind,point,spray,(low?5:14)*(.5+weight),2+1.6*weight,ground)
      // Smoke shoots out of the punch, through to the other side, and a little of
      // it back round the fist.
      const powdery=signed?signed.replace('hue','lit'):'smoke',lit={on,glow:signed?7:3,hue:signed&&fires[signed],rate:1.2-.16*weight}
      powder(point,way,powdery,.6+.68*weight,{...lit,shift:.16,opacity:signed?.95:.6+.2*Math.min(1.5,weight)})
      powder(point,back.copy(way).negate().setY(.25),powdery,.3+.2*weight,{...lit,shift:-.04,opacity:.55,rate:1.5})
      if(weight>=1.2&&floor)puffs(floor,Math.round(1+weight),soil,.45+.2*weight,way.setY(0).normalize())
    },
    clear(){live.length=marks.length=0;burning.clear();lamps.count.value=0;for(const d of [pools,vapour])d.mesh.visible=false;splash.clear();drops.clear()},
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
      for(const d of [pools,vapour])d.start()
      right.setFromMatrixColumn(cam.matrixWorld,0);up.setFromMatrixColumn(cam.matrixWorld,1)
      for(const s of marks){
        // It has to fall first.
        s.grow=Math.min(1,s.grow+dt*9)
        if(s.grow>0)pools.put(s.at,s.size*(.3+.7*s.grow),Math.cos(s.turn),Math.sin(s.turn),clips.splat,s.frame,0,-1,tones.blood,1,1,1,0,0)
      }
      for(let i=live.length-1;i>=0;i--){
        const s=live[i],{clip}=s
        s.age+=Math.max(dt,s.age<.12?Math.min(real,.034):real*.1)
        if(s.age>0)carry(s,.3)
        // A blast is at its full size after three pictures, then it hangs and tears.
        if(clip.time&&s.age>0)s.now=5.6*(1-Math.exp(-s.age*30))+15*s.age*s.rate
        if(s.age>(s.life||.33/s.rate))live.splice(i,1)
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
        const {clip}=s,last=clip.time[frames-1],ahead=s.way.dot(right)
        let k=0
        while(k<frames-2&&clip.time[k+1]<=s.now)k++
        const u=Math.min(1,Math.max(0,(s.now-clip.time[k])/(clip.time[k+1]-clip.time[k])))
        const rise=clip===clips.front?0:s.way.dot(up)
        const tilt=T.MathUtils.clamp(Math.atan2(rise,Math.max(.05,Math.abs(ahead))),-.8,.8),side=(ahead<0?-1:1)*(s.flip?-1:1)
        const a=clip.reach[k],b=clip.reach[k+1],now=a+(b-a)*u
        const frame=Math.min(frames-1.001,k+u)
        const old=T.MathUtils.smoothstep(s.age*s.rate,.085,.33)
        vapour.put(s.at,s.size,Math.cos(tilt)*side,Math.sin(tilt),clip,frame,s.shift,s.flat?.4+.6*Math.min(1,Math.abs(ahead)):1,s.tone,s.opacity*(1-old*old*old),a/now,b/now,s.glow*Math.exp(-s.age*17),.49*old,s.seed,s.hue??ember)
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
      for(const d of [pools,vapour])d.finish()
      splash.update(dt,real);drops.update(dt,real)
    }
  }
}
