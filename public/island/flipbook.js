import * as T from 'three'
import {styles} from './styles.js'

// Hits, blood and dust are drawn frame by frame, like a cartoon, and stand in
// the scene between the fighters and the lens. One picture holds every frame.
// Each colour channel is a frame of its own, in five flat steps: nothing, the
// outline, the shade, the body and the light.
const across=6,down=6
const clips={
  burst:{from:[0,12],count:12,rate:21,anchor:[.17,.5]},
  blood:{from:[24,36],count:12,rate:23,anchor:[.13,.53]},
  puff:{from:[48],count:12,rate:17,anchor:[.5,.45]},
  dust:{from:[60,72],count:12,rate:18,anchor:[.12,.262]},
  star:{from:[84],count:6,rate:26,anchor:[.5,.5]},
  flame:{from:[90],count:12,rate:24,anchor:[.24,.5]},
  splat:{from:[102,103,104,105,106,107],count:1,rate:1/24,anchor:[.32,.5]}
}
const linear=(r,g,b,gain=1)=>new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace).multiplyScalar(gain)
const paper=linear(255,246,226,1.75)
// Outline, shade, body, light.
const palettes={
  blood:[linear(46,1,5),linear(138,4,10),linear(216,12,16,1.15),linear(255,176,156,1.3)],
  dried:[linear(40,2,5,.8),linear(92,6,10,.8),linear(132,10,14,.85),linear(232,150,136,.95)],
  sweat:[linear(52,84,112),linear(140,180,205),linear(206,232,244,1.3),linear(255,255,255,1.75)],
  smoke:[linear(58,40,74),linear(158,140,192),linear(224,212,232,1.35),paper],
  gold:[linear(70,22,6),linear(240,140,30,1.2),linear(255,200,62,1.5),linear(255,252,236,2.1)],
  steel:[linear(14,34,70),linear(70,140,214,1.2),linear(148,206,250,1.4),linear(250,253,255,2)],
  turf:[linear(84,60,32),linear(148,116,70),linear(190,158,102),linear(232,208,158,1.12)],
  sand:[linear(98,70,42),linear(186,146,96),linear(224,192,140,1.05),linear(250,230,190,1.25)],
  ash:[linear(20,17,18),linear(84,78,78),linear(140,132,130),linear(206,198,192,1.1)],
  grit:[linear(52,48,48),linear(136,130,124),linear(188,182,174),linear(232,228,220,1.2)]
}
// A signature move colours its own smoke.
const cream=linear(255,240,214,1.55)
for(const [i,{hue}] of styles.entries()){
  const deep=hue.clone().multiplyScalar(.13),shade=hue.clone().multiplyScalar(.62),body=hue.clone().multiplyScalar(1.25).lerp(cream,.16)
  palettes['hue'+i]=[deep,shade,body,cream.clone().lerp(hue,.06)]
}
const names=Object.keys(palettes)
const pick=list=>list[Math.floor(Math.random()*list.length)]

export function flipbook(scene,low){
  const most=low?40:80,stains=low?10:26
  const map={value:null}
  const ready=new T.TextureLoader().loadAsync('/island/flipbook.webp?v=2').then(picture=>{
    picture.flipY=false;picture.colorSpace=T.NoColorSpace
    map.value=picture
  },()=>{}) // A fight without drawings beats no fight.
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,1,1,0,0,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  const slots=Object.fromEntries(Object.entries({spot:4,lean:4,look:4}).map(([name,size])=>{
    const slot=new T.InstancedBufferAttribute(new Float32Array((most+stains+16)*size),size).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,slot)
    return [name,slot]
  }))
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{map,ink:{value:names.flatMap(name=>palettes[name])}},
    side:T.DoubleSide,
    vertexShader:`attribute vec4 spot,lean;
      attribute vec4 look;
      uniform vec3 ink[${names.length*4}];
      varying vec2 at;
      varying vec3 line,shade,body,light;
      flat varying ivec2 frame;
      void main(){
        int k=int(look.y)*4,f=int(look.x);
        line=ink[k];shade=ink[k+1];body=ink[k+2];light=ink[k+3];
        frame=ivec2(f/3,f%3);
        at=position.xy;
        if(look.w<0.){
          // Flat on the floor, turned by the lean.
          vec2 q=(position.xy-lean.zw)*spot.w;
          vec4 floor4=viewMatrix*vec4(spot.xyz+vec3(q.x*lean.x-q.y*lean.y,0.,q.x*lean.y+q.y*lean.x),1.);
          floor4.xyz*=1.-.012/max(.4,-floor4.z);
          gl_Position=projectionMatrix*floor4;
          return;
        }
        vec4 eye=viewMatrix*vec4(spot.xyz,1.);
        float far=max(.4,-eye.z);
        // In front of the bodies or behind them.
        eye.xyz*=1.+look.z/far;
        // Clouds shrink out of the way of a lens that comes close. Fire stays.
        float fire=step(1.5,look.w);
        vec2 p=(position.xy-lean.zw)*vec2(look.w-fire,1.)*spot.w*max(fire,smoothstep(.35,1.7,far));
        float side=sign(lean.x);
        p=vec2(p.x*abs(lean.x)-p.y*lean.y,p.x*lean.y+p.y*abs(lean.x));
        eye.xy+=vec2(p.x*side,p.y);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform sampler2D map;
      varying vec2 at;
      varying vec3 line,shade,body,light;
      flat varying ivec2 frame;
      void main(){
        vec2 cell=vec2(frame.x%${across},frame.x/${across});
        float v=texture2D(map,(cell+vec2(at.x,1.-at.y))/vec2(${across}.,${down}.))[frame.y];
        if(v<.125)discard;
        float w=max(.02,fwidth(v)*.6);
        vec3 c=mix(line,shade,smoothstep(.375-w,.375+w,v));
        c=mix(c,body,smoothstep(.625-w,.625+w,v));
        c=mix(c,light,smoothstep(.875-w,.875+w,v));
        // The lens reads this alpha and leaves the drawing at full strength.
        // Two is out of reach for the edges of leaves. The small target stops at one.
        gl_FragColor=vec4(c,${low?.9:'2.'});
      }`
  }))
  // After the painted floors, which come late and would cover it.
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=7
  scene.add(mesh)
  const live=[],marks=[],fires=new Map(),right=new T.Vector3(),up=new T.Vector3(),still=new T.Vector3()
  function draw(kind,palette,point,size,{way=still,shift=0,run=null,delay=0,rate=1,flip=false}={}){
    if(live.length>=most)live.shift()
    live.push({clip:clips[kind],from:pick(clips[kind].from),ink:names.indexOf(palette),at:point.clone(),size,way:way.clone(),shift,
      run:run?.clone()??null,age:-delay,rate,flip})
  }
  const spread=new T.Vector3(),at=new T.Vector3()
  // Low rolls of dust that run off over the ground.
  function puffs(point,count,palette,size,push,travel=null){
    const turn=Math.random()*6.3
    for(let i=0;i<count;i++){
      const a=turn+(i+.6*Math.random())/count*2*Math.PI
      spread.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(push*(.7+.6*Math.random()))
      if(travel)spread.addScaledVector(travel,.6+.5*Math.random())
      draw('dust',palette,at.copy(point).addScaledVector(spread,.05),size*(.7+.6*Math.random()),{run:spread,way:spread,delay:.05*Math.random(),rate:.9+.35*Math.random()})
    }
  }
  const back=new T.Vector3()
  return {
    ready,puffs,
    // Fire on a fist or a boot, called every frame. It streams off behind the
    // limb and climbs while the limb is still. No point lets it die down. It
    // stands behind the head, so a raised guard never covers the face.
    flame(slot,point,palette,size,dt){
      let s=fires.get(slot)
      if(!point&&!s)return
      if(!s){
        s={clip:clips.flame,from:clips.flame.from[0],at:point.clone(),was:point.clone(),way:new T.Vector3(0,1,0),age:slot*.13,heat:0,shift:.42}
        fires.set(slot,s)
      }
      if(point){
        s.ink=names.indexOf(palette);s.full=size
        if(dt>0){
          back.copy(s.was).sub(point).divideScalar(dt).clampLength(0,14)
          s.way.lerp(back.multiplyScalar(.45).add(up.set(0,1,0)),1-Math.exp(-dt*22))
          s.was.copy(point)
        }
        s.at.copy(point)
      }
      s.heat=T.MathUtils.clamp(s.heat+(point?dt/.07:-dt/.24),0,1)
      if(s.heat<=0&&!point){fires.delete(slot);return}
      s.age+=dt
      s.size=s.full*(.35+.65*s.heat)*(.8+.075*Math.min(6,s.way.length()))
    },
    // Blood that reached a hard floor stays there.
    stain(point,way,size){
      if(marks.length>=stains)marks.shift()
      marks.push({at:point.clone(),turn:Math.atan2(way.z,way.x)+(Math.random()-.5)*.7,size,from:pick(clips.splat.from),grow:-3.2})
    },
    // Compiled and uploaded with the fighters, so the first hit never stutters.
    warm(){g.instanceCount=1;mesh.visible=true},
    // Dust thrown out in a circle by a body that slams down.
    ring(point,palette,force=1){
      const n=low?7:13,turn=Math.random()
      for(let i=0;i<n;i++){
        const a=(i+turn+.4*Math.random())/n*2*Math.PI
        spread.set(Math.sin(a),0,Math.cos(a)).multiplyScalar(force*(2.2+.9*Math.random()))
        draw('dust',palette,at.copy(point).addScaledVector(spread,.08),(.8+.55*Math.random())*force,{run:spread,way:spread,delay:.03*Math.random(),rate:.85+.25*Math.random()})
      }
    },
    cloud(point,way,palette,size,shift=.4){draw('burst',palette,point,size,{way,shift})},
    // Weight runs from .5 for a jab to 2.2 for the blow that ends a fight.
    hit(point,direction,{weight=1,guard=false,parry=false,body=false,signed=null,floor=null,soil='grit'}={}){
      const way=direction.clone().normalize()
      if(guard){
        draw('star','steel',point,parry?1.1:.3+.14*weight,{shift:-.3,flip:Math.random()<.5})
        if(parry)draw('burst','steel',point,1.15,{way:way.negate(),shift:.3})
        else draw('puff','smoke',point,.45+.22*weight,{shift:.05,flip:Math.random()<.5,rate:1.35})
        return
      }
      draw('star','gold',point,.42+.2*weight,{shift:-.34,flip:Math.random()<.5})
      const spray=way.clone();spray.y+=.22
      if(!body||weight>1.6)draw('blood','blood',point,.72+.62*weight,{way:spray,shift:-.22})
      else draw('blood','sweat',point,.6+.5*weight,{way:spray,shift:-.22})
      if(weight>=.85)draw('burst',signed??'smoke',point,.7+.86*weight,{way,shift:.42})
      if(weight>=1&&floor)puffs(floor,Math.round(2+2*weight),soil,.8+.24*weight,1,way.setY(0).multiplyScalar(1.7))
    },
    clear(){live.length=0;marks.length=0;fires.clear();mesh.visible=false},
    // The first drawings play on through a frozen hit, then hang with it.
    update(dt,real,cam){
      let n=0
      for(let i=live.length-1;i>=0;i--){
        const s=live[i]
        s.age+=s.age<.15?Math.max(dt,Math.min(real,.04)):dt
        if(s.run&&s.age>0){
          s.at.addScaledVector(s.run,dt)
          s.run.multiplyScalar(Math.exp(-dt*4.6))
        }
        if(s.age*s.clip.rate*s.rate>=s.clip.count)live.splice(i,1)
      }
      for(const s of marks){
        // It has to fall first.
        s.grow=Math.min(1,s.grow+dt*9)
        if(s.grow<=0)continue
        slots.spot.setXYZW(n,s.at.x,s.at.y+.015,s.at.z,s.size*(.3+.7*s.grow))
        slots.lean.setXYZW(n,Math.cos(s.turn),Math.sin(s.turn),...clips.splat.anchor)
        slots.look.setXYZW(n++,s.from,names.indexOf('dried'),0,-1)
      }
      right.setFromMatrixColumn(cam.matrixWorld,0);up.setFromMatrixColumn(cam.matrixWorld,1)
      for(const s of live){
        if(s.age<0)continue
        const ahead=s.way.dot(right),rise=s.clip===clips.dust?0:s.way.dot(up)
        const tilt=T.MathUtils.clamp(Math.atan2(rise,Math.max(.05,Math.abs(ahead))),-.8,.8),side=(ahead<0?-1:1)*(s.flip?-1:1)
        slots.spot.setXYZW(n,s.at.x,s.at.y,s.at.z,s.size)
        slots.lean.setXYZW(n,Math.cos(tilt)*side,Math.sin(tilt),...s.clip.anchor)
        // Dust that runs toward the lens or away from it looks shorter.
        const run=s.clip===clips.dust?.5+.5*Math.min(1,Math.abs(ahead)/Math.max(.01,s.way.length())):1
        slots.look.setXYZW(n,s.from+Math.min(s.clip.count-1,Math.floor(s.age*s.clip.rate*s.rate)),s.ink,s.shift,run)
        n++
      }
      for(const s of fires.values()){
        const turn=Math.atan2(s.way.dot(up),s.way.dot(right)),flat=Math.cos(turn)
        slots.spot.setXYZW(n,s.at.x,s.at.y,s.at.z,s.size)
        slots.lean.setXYZW(n,Math.abs(flat)<.001?.001:flat,Math.sin(turn),...s.clip.anchor)
        slots.look.setXYZW(n++,s.from+Math.floor(s.age*s.clip.rate)%s.clip.count,s.ink,s.shift,2)
      }
      g.instanceCount=n;mesh.visible=n>0
      if(n)for(const slot of Object.values(slots))slot.needsUpdate=true
    }
  }
}
