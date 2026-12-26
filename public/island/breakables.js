import * as T from 'three'

// Tables, crates and barriers around every ring, nailed together from boards.
// A body that flies into one goes straight through it: boards snap, tumble and
// come to rest on the ground. They stand again when the next round starts.
const {sin,cos,abs,min,max,PI}=Math
const V=T.Vector3,Q=T.Quaternion
// Where each board lies on the photo, left and right edge.
const strips=[[.012,.112],[.133,.23],[.252,.338],[.361,.449],[.471,.548],[.571,.652],[.673,.765],[.787,.87],[.893,.985]]
const old=[1.32,1.2,1.02],fresh=[2.15,1.72,1.18],pale=[2.5,2.1,1.55],red=[1.75,.3,.2],white=[2.75,2.7,2.55]

// Every board: centre, length, thickness, width, then turn (up axis) and tilt
// (round its own width) in that order, and its colour.
function table(tone){
  const list=[]
  for(let i=0;i<5;i++)list.push([0,.74,-.3+.15*i,1.8,.042,.138,0,0,tone])
  for(const s of [-1,1]){
    for(const i of [0,1])list.push([0,.44,s*(.62+.145*i),1.8,.042,.132,0,0,tone])
    for(const e of [-1,1])list.push([.62*e,.355,s*.42,.88,.045,.09,PI/2,s*1.02,tone])
  }
  for(const e of [-1,1])list.push([.575*e,.395,0,1.52,.045,.09,PI/2,0,tone],[.575*e,.69,0,.72,.045,.07,PI/2,0,tone])
  return {boards:list,w:.93,d:.8,top:.78}
}
function crate(size,tone,x=0,y=0,z=0,turn=0){
  const h=size/2,list=[],rows=4,step=(size-.02)/rows,c=cos(turn),s=sin(turn)
  const add=(px,py,pz,l,t,w,ry,rz,stand)=>list.push([x+px*c+pz*s,y+py,z-px*s+pz*c,l,t,w,ry+turn,rz,tone,stand])
  for(const e of [-1,1])for(let i=0;i<rows;i++){
    add(0,.02+step*(i+.5),e*(h-.012),size,.024,step-.012,0,0,true)
    add(e*(h-.036),.02+step*(i+.5),0,size-.05,.024,step-.012,PI/2,0,true)
  }
  for(let i=0;i<rows;i++)add(0,size+.012,-h+.01+step*(i+.5),size,.024,step-.012,0,0)
  for(const a of [-1,1])for(const b of [-1,1])add(a*(h-.05),size/2,b*(h+.012),size-.02,.026,.085,0,PI/2,true)
  return list
}
function crates(tone,big=.82){
  return {boards:[...crate(big,tone,-.45,0,.02,.06),...crate(big*.92,tone,.46,0,-.05,-.13),...crate(big*.7,tone,-.12,big+.03,0,.35)],w:.9,d:.48,top:big*1.7}
}
function barrier(){
  const list=[]
  for(const [y,k] of [[.94,0],[.62,1]])for(let i=0;i<4;i++)list.push([-.72+.48*i,y,.035,.478,.03,.19,0,0,(i+k)%2?white:red,true])
  for(const e of [-1,1])for(const s of [-1,1])list.push([.74*e,.53,s*.2,1.12,.04,.085,PI/2,s*1.2,fresh])
  for(const e of [-1,1])list.push([.74*e,.2,0,.62,.035,.07,PI/2,0,fresh])
  return {boards:list,w:.98,d:.3,top:1.02}
}
function bench(tone){
  const list=[]
  for(const i of [-1,0,1])list.push([0,.45,.13*i,1.7,.045,.122,0,0,tone])
  for(const e of [-1,1]){
    for(const s of [-1,1])list.push([.66*e,.22,s*.13,.44,.045,.09,PI/2,PI/2,tone])
    list.push([.66*e,.4,0,.38,.04,.07,PI/2,0,tone])
  }
  return {boards:list,w:.87,d:.24,top:.48}
}
const kinds={
  table:()=>table(fresh),driftwood:()=>table(pale),oldTable:()=>table(old),
  crates:()=>crates(old),newCrates:()=>crates(fresh),
  boxes:()=>crates(pale,.72),barrier,bench:()=>bench(fresh),oldBench:()=>bench(old)
}
// What stands round a ring, by the look of the place: which one, and whether
// it is turned a quarter. They are spread evenly, starting at the given angle.
const sets={
  lawn:[.65,'table','newCrates','bench','table/','newCrates'],
  beach:[.5,'driftwood','crates','driftwood/','boxes','driftwood'],
  row:[.8,'crates','oldTable','barrier/','newCrates','oldTable/'],
  bridge:[.1,'barrier','crates','barrier/','barrier','crates'],
  gym:[.5,'boxes','bench','newCrates','bench/','boxes'],
  volcano:[.9,'crates','oldBench','oldTable','crates','oldBench/'],
  quay:[.6,'crates','newCrates','barrier','crates','barrier/'],
  lake:[.4,'oldTable','crates','driftwood/','oldTable/','boxes']
}
const reach=5.2

// A board with softened edges. The shader gives it its size, so the edges stay
// equally thin however long the board is.
function plank(){
  const corner=[],normal=[],index=[],faces={}
  for(const axis of [0,1,2])for(const s of [-1,1]){
    const n=[0,0,0];n[axis]=s
    const [a,b]=[(axis+1)%3,(axis+2)%3],ring=[]
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const c=[0,0,0];c[axis]=s;c[a]=u;c[b]=v
      ring.push(corner.length/3);faces[axis+'/'+c.join()]=corner.length/3
      corner.push(...c);normal.push(...n)
    }
    index.push(...s>0?[ring[0],ring[1],ring[2],ring[0],ring[2],ring[3]]:[ring[0],ring[2],ring[1],ring[0],ring[3],ring[2]])
  }
  const at=(axis,c)=>faces[axis+'/'+c.join()]
  const tri=(a,b,c,out)=>{
    const p=i=>new V(...corner.slice(3*i,3*i+3)).addScaledVector(new V(...normal.slice(3*i,3*i+3)),.2)
    const turned=p(b).sub(p(a)).cross(p(c).sub(p(a))).dot(new V(...out))<0
    index.push(a,...turned?[c,b]:[b,c])
  }
  for(const free of [0,1,2]){
    const [a,b]=[(free+1)%3,(free+2)%3]
    for(const u of [-1,1])for(const v of [-1,1]){
      const c=[0,0,0],d=[0,0,0],out=[0,0,0]
      c[free]=-1;d[free]=1;c[a]=d[a]=out[a]=u;c[b]=d[b]=out[b]=v
      tri(at(a,c),at(b,c),at(b,d),out);tri(at(a,c),at(b,d),at(a,d),out)
    }
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
    const c=[x,y,z];tri(at(0,c),at(1,c),at(2,c),c)
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(corner,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(corner.flatMap((_,i)=>i%3?[]:[0,0]),2))
  g.setIndex(index)
  return g
}
const head=`attribute vec3 size;
  attribute vec4 board,rip;
  varying vec4 vGrain,vRip;`
const shape=`vec3 soft=min(vec3(.0045),size*.2)*(1.-abs(normal));
  // No seam where the two halves of a whole board meet.
  if(rip.z<.5&&position.x*rip.x>0.)soft.x=0.;
  vec3 transformed=position*(size*.5-soft);
  {
    float along=board.w+transformed.x,across=abs(normal.z)>.5?.5*size.z*position.z-transformed.y*position.z:transformed.z;
    vec2 strip=board.xy;
    vGrain=vec4(mix(strip.x,strip.y,clamp(.5+across/max(size.z,.02),0.,1.)),board.z+along/1.35,abs(normal.x),across);
    vRip=vec4(transformed.x*rip.x+size.x*.5,rip.yzw);
  }`
// The torn end of a snapped board: long fibres that reach out by turns.
const torn=`if(vRip.w>0.&&fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))<vRip.w)discard;
  if(vRip.z>.5){
    float w=vGrain.w*95.+vRip.y*31.,k=floor(w),f=fract(w);
    float a=fract(sin(k*12.99+vRip.y*7.)*43758.5),b=fract(sin((k+1.)*12.99+vRip.y*7.)*43758.5);
    float fibre=mix(a,b,smoothstep(.55,1.,f))*.085+.05*(.5+.5*sin(vGrain.w*30.+vRip.y*9.))+.02;
    if(vRip.x>vRip.z-fibre)discard;
  }`

export function breakables(scene,{rings,height,blocks,free,low}){
  const shell=plank(),rigs=[]
  const texture=name=>{
    const t=new T.TextureLoader().load('/island/brown_planks_03_'+name+'.webp')
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=low?1:4
    return t
  }
  const map=texture('Diffuse');map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,roughness:.82,metalness:0,side:T.DoubleSide,shadowSide:T.DoubleSide})
  material.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+head).replace('#include <begin_vertex>',shape)
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vGrain,vRip;')
      .replace('#include <map_fragment>',`${torn}
        vec3 grain=texture2D(map,vGrain.xy).rgb;
        // The ends of a board and its raw fibres are paler.
        float raw=vRip.z>.5?smoothstep(.2,.02,vRip.z-vRip.x):0.;
        diffuseColor.rgb*=mix(grain,vec3(dot(grain,vec3(.33)))*.8,vGrain.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.4,.23)*(.55+1.6*grain.r),raw*.8);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*(1.12-.55*grain.r);')
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  depth.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+head)
      .replace('#include <beginnormal_vertex>','').replace('#include <begin_vertex>',shape)
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vGrain,vRip;')
      .replace('#include <map_fragment>',torn)
  }
  const m=new T.Matrix4(),one=new V(1,1,1),up=new V(0,1,0),side=new V(0,0,1),q1=new Q(),q2=new Q()
  let seed=5
  const dice=()=>(seed=seed*16807%2147483647)/2147483647

  for(const [x,z,look] of rings){
    const [start,...set]=sets[look],props=[]
    for(const [n,entry] of set.entries()){
      const [name,quarter]=[entry.replace('/',''),entry.endsWith('/')],angle=start+n/set.length*2*PI
      const kind=kinds[name](),w=quarter?kind.d:kind.w,d=quarter?kind.w:kind.d
      // The first clear and level spot, going round the ring from there.
      const spot=[0,.22,-.22,.44,-.44,.66,-.66,.9,-.9].flatMap(a=>[0,.5].map(out=>[x+sin(angle+a)*(reach+out),z+cos(angle+a)*(reach+out)]))
        .find(([px,pz])=>{
          const floor=height(px,pz)
          return abs(floor-height(x,z))<.3&&[[-w,-d],[w,-d],[-w,d],[w,d],[0,0]].every(([a,b])=>
            abs(height(px+a,pz+b)-floor)<.07&&free(new V(px+a,floor,pz+b),.25))
        })
      if(!spot)continue
      const block={x:spot[0],z:spot[1],w,d,metric:true,brittle:true,top:height(...spot)+kind.top}
      props.push({kind,quarter,block,spot,bodies:[],broken:false,faded:0})
    }
    const total=props.reduce((sum,p)=>sum+2*p.kind.boards.length,0)
    if(!total)continue
    const g=shell.clone()
    const slots={size:3,rip:4,board:4}
    for(const [key,width] of Object.entries(slots))g.setAttribute(key,slots[key]=new T.InstancedBufferAttribute(new Float32Array(total*width),width))
    const mesh=new T.InstancedMesh(g,material,total)
    mesh.customDepthMaterial=depth;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.visible=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    let i=0
    for(const p of props){
      const base=height(...p.spot)
      for(const [bx,by,bz,l,t,w,ry,rz,tone,stand] of p.kind.boards){
        const at=new V(bx,by,bz),turn=new Q().setFromAxisAngle(up,ry).multiply(q1.setFromAxisAngle(side,rz))
        // Boards that stand on edge show their face to the outside.
        if(stand)turn.multiply(q2.setFromAxisAngle(new V(1,0,0),PI/2))
        if(p.quarter){q1.setFromAxisAngle(up,PI/2);at.applyQuaternion(q1);turn.premultiply(q1)}
        at.add(new V(p.spot[0],base,p.spot[1]))
        // Two halves that sit together until the board snaps.
        const share=.36+.28*dice(),strip=strips[Math.floor(dice()*strips.length)],from=dice(),shade=.86+.28*dice(),colour=new T.Color(...tone).multiplyScalar(shade)
        const halves=[-1,1].map(s=>{
          const long=l*(s<0?share:1-share),off=s<0?-l/2+long/2:l/2-long/2,id=i++
          slots.size.setXYZ(id,long,t,w);slots.rip.setXYZW(id,-s,dice(),0,0)
          slots.board.setXYZW(id,strip[0],strip[1],from,off)
          mesh.setColorAt(id,colour)
          return {id,long,off}
        })
        p.bodies.push({home:at,stance:turn,l,t,w,halves})
      }
    }
    scene.add(mesh)
    rigs.push({x,z,mesh,props,slots,moving:[]})
  }
  function write(rig,id,at,turn,off){
    m.compose(off?new V(off,0,0).applyQuaternion(turn).add(at):at,turn,one)
    rig.mesh.setMatrixAt(id,m);rig.mesh.instanceMatrix.needsUpdate=true
  }
  function build(rig,p){
    p.broken=p.block.broken=false;p.faded=0
    if(!blocks.includes(p.block))blocks.push(p.block)
    for(const b of p.bodies)for(const h of b.halves){
      write(rig,h.id,b.home,b.stance,h.off)
      rig.slots.rip.setZ(h.id,0);rig.slots.rip.setW(h.id,0)
    }
    rig.slots.rip.needsUpdate=true
  }
  for(const rig of rigs)for(const p of rig.props)build(rig,p)

  // One loose board or half: a box that tumbles, bounces a little and lies down.
  const arm=new V(),speed=new V(),push=new V(),local=new V(),turnBack=new Q(),spin=new Q()
  function kick(b,at,impulse){
    b.v.addScaledVector(impulse,1/b.mass)
    local.subVectors(at,b.at).cross(impulse).applyQuaternion(turnBack.copy(b.turn).invert())
    local.x/=b.i[0];local.y/=b.i[1];local.z/=b.i[2]
    b.spin.add(local.applyQuaternion(b.turn))
  }
  function tumble(b,dt){
    b.v.y-=9.81*dt
    b.at.addScaledVector(b.v,dt)
    const rate=b.spin.length()
    if(rate>26)b.spin.multiplyScalar(26/rate)
    if(rate>1e-4)b.turn.premultiply(spin.setFromAxisAngle(push.copy(b.spin).divideScalar(rate),min(rate,26)*dt)).normalize()
    let deep=0
    for(let k=0;k<8;k++){
      arm.set(k&1?b.l/2:-b.l/2,k&2?b.t/2:-b.t/2,k&4?b.w/2:-b.w/2).applyQuaternion(b.turn)
      const low=b.floor+.004-(b.at.y+arm.y)
      if(low<=0)continue
      deep=max(deep,low)
      speed.crossVectors(b.spin,arm).add(b.v)
      if(speed.y>=0)continue
      // Mass as felt at that corner, straight up.
      local.set(arm.z,0,-arm.x).multiplyScalar(-1).applyQuaternion(turnBack.copy(b.turn).invert())
      const felt=1/(1/b.mass+local.x*local.x/b.i[0]+local.y*local.y/b.i[1]+local.z*local.z/b.i[2])
      const up=-speed.y*(speed.y<-.8?1.24:1)*felt
      const slide=Math.hypot(speed.x,speed.z),grip=slide>1e-3?min(.55*up,slide*felt*.6)/slide:0
      kick(b,local.copy(b.at).add(arm).clone(),new V(-speed.x*grip,up,-speed.z*grip))
    }
    b.at.y+=deep*.6
    if(deep){b.v.multiplyScalar(1-1.6*dt);b.spin.multiplyScalar(1-5*dt)}
    b.still=deep&&b.v.lengthSq()<.012&&b.spin.lengthSq()<.12?b.still+dt:0
  }
  return {
    rigs,
    warm(){for(const rig of rigs)rig.mesh.visible=true},
    // The way to whatever is close behind someone, if it is nearly on the line
    // they are about to fly along.
    toward(p,way,far){
      let best=null,least=.7
      for(const rig of rigs)for(const {block,broken} of rig.props){
        const dx=block.x-p.x,dz=block.z-p.z,gap=Math.hypot(dx,dz)
        if(broken||gap-min(block.w,block.d)>far)continue
        const off=Math.acos(T.MathUtils.clamp((dx*way.x+dz*way.z)/gap/Math.hypot(way.x,way.z),-1,1))
        if(off<least){least=off;best=new V(dx/gap,0,dz/gap)}
      }
      return best
    },
    // Everything stands again.
    reset(){for(const rig of rigs){rig.moving.length=0;for(const p of rig.props)if(p.broken)build(rig,p)}},
    // Someone goes through it at this point, this way and this fast.
    smash(block,point,way,fast){
      const rig=rigs.find(r=>r.props.some(p=>p.block===block)),p=rig?.props.find(p=>p.block===block)
      if(!p||p.broken)return false
      p.broken=block.broken=true
      const n=blocks.indexOf(block);if(n>=0)blocks.splice(n,1)
      const flat=way.clone().setY(0).normalize()
      for(const b of p.bodies){
        const near=Math.exp(-(b.home.distanceTo(point)**2)/.42),snap=b.l>.4&&Math.random()<.3+.65*near
        const drive=fast*(.2+.62*near)*(.7+.5*Math.random())
        for(const part of snap?b.halves:[null]){
          const l=part?part.long:b.l,mass=l*b.t*b.w*520
          const at=b.home.clone()
          if(part)at.add(new V(part.off,0,0).applyQuaternion(b.stance))
          const out=at.clone().sub(point).setY(0).multiplyScalar(1.6+1.6*Math.random())
          const loose={at,turn:b.stance.clone(),l,t:b.t,w:b.w,mass,still:0,floor:0,
            i:[mass*(b.t**2+b.w**2)/12+2e-4,mass*(l**2+b.w**2)/12+2e-4,mass*(l**2+b.t**2)/12+2e-4],
            v:flat.clone().multiplyScalar(drive).add(out).add(new V((Math.random()-.5)*1.4,(.4+2.4*Math.random())*(.35+near),(Math.random()-.5)*1.4)),
            spin:new V(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(5+15*near),
            parts:part?[{id:part.id,off:0}]:b.halves}
          rig.moving.push(loose)
          if(part)rig.slots.rip.setZ(part.id,part.long)
          for(const h of loose.parts)rig.slots.rip.setW(h.id,0)
        }
      }
      rig.slots.rip.needsUpdate=true
      return true
    },
    // Whatever stands between the lens and the fight fades out of the way.
    // Nothing is set out while a fighter is being picked on the same grass.
    update(dt,eye,centre,picking){
      const sx=centre.x-eye.x,sz=centre.z-eye.z,far=Math.hypot(sx,sz)
      for(const rig of rigs){
        rig.mesh.visible=!picking&&Math.hypot(eye.x-rig.x,eye.z-rig.z)<(low?55:95)
        if(rig.mesh.visible&&far>.1)for(const p of rig.props){
          if(p.broken)continue
          const dx=p.spot[0]-eye.x,dz=p.spot[1]-eye.z,along=(dx*sx+dz*sz)/far,aside=abs(dx*sz-dz*sx)/far
          const wide=max(p.block.w,p.block.d),hides=along>-wide&&along<far-.4&&aside<wide+.5+1.1*max(0,along)/far
          const faded=hides?min(1,p.faded+dt/.16):max(0,p.faded-dt/.3)
          if(faded===p.faded)continue
          p.faded=faded
          for(const b of p.bodies)for(const h of b.halves)rig.slots.rip.setW(h.id,faded)
          rig.slots.rip.needsUpdate=true
        }
        if(!rig.moving.length||dt<=0)continue
        const steps=max(1,Math.ceil(min(dt,.05)/.0085)),step=min(dt,.05)/steps
        rig.moving=rig.moving.filter(b=>{
          b.floor=height(b.at.x,b.at.z)
          for(let n=0;n<steps;n++)tumble(b,step)
          for(const part of b.parts)write(rig,part.id,b.at,b.turn,part.off)
          return b.still<.5
        })
      }
    }
  }
}
