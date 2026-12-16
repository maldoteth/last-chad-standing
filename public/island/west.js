import {salvage} from './salvage.js'
import {spansLane} from './crossings.js'
import {valleyLane} from './valley.js'
import {reserved} from './southern.js'
import * as T from 'three'

// Southbound arterial, westbound exit and the foundry yard.
export const corridor=(x,z)=>spansLane(x,z)||Math.hypot(x+117,z+201.5)<13||Math.abs(x-195)<26&&Math.abs(z-120.25)<27||Math.abs(x-136.5)<27&&Math.abs(z+26)<35||Math.abs(x)<38&&Math.abs(z)<36||Math.abs(x-221)<5.81&&Math.abs(z+91)<48||valleyLane(x,z)||reserved(x,z)||Math.abs(x+108)<10&&z> -64&&z<247||
  x< -108&&x> -209&&Math.abs(z-92)<10||
  x< -204&&x> -267&&z>61&&z<124

export function grade(x,z,h){
  const ramp=Math.max(Math.abs(x+108)-8,-60-z,z-244)
  const yard=Math.max(x+205,-264-x,62-z,z-122)
  const rampEnd=Math.max(Math.abs(z-92)-7.5,x+108,-210-x)
  const d=Math.min(ramp,yard,rampEnd)
  const ground=T.MathUtils.lerp(.96,h,T.MathUtils.smoothstep(d,0,6))
  // Cut through the embankment below the suspended road deck.
  const cut=Math.max(Math.abs(x+163)-33,Math.abs(z-92)-14+3.8*Math.sin(x*.14)+1.17*Math.sin(z*.62+x*.21))
  return T.MathUtils.lerp(-3.5,ground,T.MathUtils.smoothstep(cut,0,6))
}
export function road(x,z){
  return (Math.abs(x+108)<=6&&z>=-60&&z<=244)||
    (x>=-253&&x<=-114&&Math.abs(z-92)<=5.6)
}
export function west(scene,blocks,surface){
  const iron=surface('cracked_concrete',1),tar=surface('asphalt_02',1)
  const zinc=surface('damaged_plaster',1),wood=surface('brown_planks_03',1)
  const paint=new T.MeshStandardMaterial({roughness:.69,metalness:.32})
  const bulbs=new T.MeshBasicMaterial()
  const rust=0x91452b,black=0x27282a,grey=0x687277,gold=0xd88a2e,white=0xf7ead2
  const box=new T.BoxGeometry(),pipe=new T.CylinderGeometry(1,1,1,16)
  const obj=new T.Object3D(),batches=new Map()
  const solid=(x,z,w,d)=>blocks.push({x,z,w:w/2,d:d/2,metric:true})
  function build(mat,color,x,y,z,w,h,d,rz=0,geo=box,rx=0){
    const key=[geo.id,mat.id,Math.floor(x/50),Math.floor(z/50)].join('/')
    if(!batches.has(key))batches.set(key,{mat,geo,items:[]})
    obj.position.set(x,y,z);obj.rotation.set(rx,0,rz);obj.scale.set(w,h,d);obj.updateMatrix()
    batches.get(key).items.push([obj.matrix.clone(),new T.Color(color)])
  }
  function sign(x,y,z,w,label,angle){
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=224
    const c=canvas.getContext('2d')
    c.fillStyle='#10353c';c.fillRect(0,0,1024,224)
    c.strokeStyle='#fcebd0';c.lineWidth=6;c.strokeRect(9,9,1006,206)
    c.font='bold 115px Arial';c.fillStyle='#fff9df';c.textAlign='center'
    c.fillText(label,512,153,945)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    const plate=new T.Mesh(new T.PlaneGeometry(w,w*224/1024),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
    plate.position.set(x,y,z);plate.rotation.y=angle;scene.add(plate)
  }
  for(let i=0;i<76;i++){
    const z=-58+4*i
    build(tar,0xaaa7a6,-108,.77,z,12,.52,4)
    build(paint,white,-108,1.041,z,.12,.015,2.12)
    for(const s of [-1,1]){
      const x=-108+5.79*s
      if(s<0&&Math.abs(z-92)<8||Math.abs(z-2-Math.round((z-2)/28)*28)<1)continue
      build(paint,white,x-s*.48,1.04,z,.145,.014,4)
      build(paint,grey,x,1.73,z,.16,.27,4)
      build(paint,black,x,1.36,z,.14,.85,.14)
      build(paint,white,x,1.96,z,.09,.08,4)
      if(i%7===0){
        build(paint,grey,x,4.6,z,.091,7.3,.091,0,pipe)
        build(paint,grey,x-s*.86,8.56,z,2,.09,.12,-s*.4)
        build(bulbs,white,x-s*2,8.91,z,.9,.084,.32)
      }
    }
  }
  // Leave pedestrian gaps in the roadside barriers.
  for(const s of [-1,1])for(let z=-56;z<242;z+=4){
    if(s<0&&Math.abs(z-92)<10||z%28===0)continue
    solid(-108+s*5.79,z,.17,4)
  }
  for(const x of [-114,-102])build(paint,grey,x,4.5,42,.25,7.4,.25)
  for(const y of [6.9,7.96])build(paint,grey,-108,y,42,12.4,.13,.13)
  for(let i=0;i<12;i++)build(paint,grey,-113.5+i,7.42,42,1.47,.084,.084,i%2?.81:-.81)
  sign(-105,7.39,41.81,5.87,'WITTERINGS   ↑',Math.PI)
  sign(-111,7.39,41.81,5.87,'LEE’S PARK   →',Math.PI)
  for(let i=0;i<35;i++){
    const x=-116-i*4
    build(i<2||i>=22?tar:iron,0xb4a99c,x,.75,92,4,.56,11.2)
    if(i<2||i>=22)continue
    build(paint,black,x,.23,92,.48,.65,11.9)
    for(const s of [-1,1]){
      const z=92+5.23*s
      build(paint,rust,x,.59,z,4,.98,.45)
      for(const y of [1.43,1.94])build(paint,grey,x,y,z,4,.079,.09)
      build(paint,black,x,1.54,z,.13,1.22,.16)
      if(i%5===2)build(iron,0x77716a,x,-1,z,2.22,4.2,2.22)
    }
  }
  for(const s of [-1,1])solid(-162,92+s*5.28,80,.45)
  for(const start of [-122,-162]){
    const arch=u=>2+12*Math.sin(Math.PI*u)
    for(let i=0;i<20;i++){
      const x=start-2*i,y=arch(i/20),b=arch((i+1)/20)
      const a=Math.atan2(y-b,2),len=Math.hypot(2,b-y)
      for(const s of [-1,1]){
        const z=92+5.17*s
        for(const offset of [0,1.22])build(iron,rust,x-1,(y+b)/2+offset,z,len+.22,.43,.57,a)
        build(paint,black,x-1,(y+b)/2+.61,z,Math.hypot(2,y-b+1.22),.18,.33,Math.atan2(y-b+1.22,2))
        build(paint,black,x,(y+1)/2,z,.074,y-1,.074)
        build(paint,rust,x,y+.61,z,.38,1.6,.72)
        if(i%4===1)build(paint,gold,x,1.88,z-s*.2,.32,.48,.18)
      }
      if(y>7&&i%2===0){
        build(paint,black,x,y+.4,92,.39,.3,10.56)
        build(wood,0x78432d,x,y+.21,90+i%3,2.9,.088,6.77,.09*Math.sin(i))
      }
    }
  }
  sign(-128,7.38,92,7.21,'LEE’S PARK',Math.PI/2)
  // Workshops frame the arrival court. The original market remains
  // accessible from the north lane below the water tower.
  function shed(x,z,w,d,h,color){
    solid(x,z,w,d)
    build(zinc,color,x,1+h/2,z,w,h,d)
    build(iron,black,x,1+h,z,w+.82,.44,d+.82)
    for(const s of [-1,1]){
      for(let i=0;i<w;i+=.48)build(paint,color,x-w/2+i,h*.5+1,z+s*d/2,.09,h,.14)
      for(let i=0;i<d;i+=.46)build(paint,color,x+w/2,h*.5+1,z-d/2+i,.15,h,.088)
      for(let i=0;i<w-2;i+=3){
        build(paint,black,x-w/2+i+1.5,h*.71+1,z+s*(d/2+.12),2.24,1.47,.18)
        for(let j=0;j<3;j++)build(bulbs,(i+j)%4?0x564638:0xffbd69,x-w/2+i+.84+j*.66,h*.71+1,z+s*(d/2+.23),.57,1.13,.068)
      }
      for(const t of [-1,1])build(paint,black,x+t*w/2,h*.5+1,z+s*d/2,.42,h+.6,.42)
    }
    for(const v of [1.5,h*.46,h+.48])build(paint,black,x+w/2+.13,v,z,.33,.28,d+.8)
  }
  for(const s of [-1,1]){
    shed(-233,92+s*16,17,11,10+s*2,s<0?0x87402b:0x706354)
    shed(-251,92+s*21,12,14,16,0x554d43)
    shed(-221,92+s*8.7,6,4,6,0x88604a)
    for(let i=0;i<5;i++){
      const x=-212-7*i,z=92+s*(5.5+1.8*Math.sin(i*13))
      build(wood,0xad794b,x,1.77,z,1.72,1.55,1.65)
      solid(x,z,1.72,1.65)
      for(const y of [1.17,2.35])build(paint,black,x,y,z,1.78,.061,1.69)
    }
    const x=-248,z=92+12*s
    build(iron,0x764339,x,17,z,1.67,34,1.67,0,pipe)
    solid(x,z,3.34,3.34)
    for(let i=0;i<11;i++)build(paint,i>8?white:black,x,2+i*3.1,z,1.8,.37,1.8,0,pipe)
    for(let i=0;i<3;i++){
      const x=-233-i*9
      build(paint,black,x,8,92+s*6,.66,15,.66)
      solid(x,92+s*6,.66,.66)
    }
  }
  shed(-257,92,9,19,24,0x503a32)
  for(const y of [12,17,22]){
    build(iron,0x55483d,-245,y,92,23,.67,16)
    for(const h of [.87,1.58])build(paint,gold,-233.4,y+h,92,.1,.1,16)
    for(let i=0;i<=16;i++)build(paint,black,-233.4,y+.94,84+i,.09,1.6,.09)
    for(let i=0;i<4;i++)build(zinc,rust,-245+i*3.4,y+2,85,3,3.5,2.64)
  }
  sign(-233,14.6,92,10,'FOUNDRY  04',Math.PI/2)
  // Hanging fabric is pinned at the four corners. Ragged edges
  // and deep folds cast broken shadows on the crossing below.
  const canvas=surface('damaged_plaster',1)
  canvas.side=T.DoubleSide
  function tarp(x,y,z,w,d,sag,tint,lean){
    const geo=new T.PlaneGeometry(w,d,32,22).rotateX(-Math.PI/2)
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)/w,v=pos.getZ(i)/d
      const dip=sag*(1-4*u*u)*(1-2.5*v*v)
      const fold=.13*Math.sin(u*37+v*4)+.054*Math.cos(u*81-v*9)
      pos.setY(i,-dip+fold+v*lean)
      if(Math.abs(v)>.49)pos.setZ(i,v*d+.73*Math.sin(365*i)**7)
    }
    geo.computeVertexNormals()
    build(canvas,tint,x,y,z,1,1,1,0,geo)
  }
  function wire(a,b,drop,r=.041){
    const steps=[]
    for(let i=0;i<=14;i++){
      const u=i/14
      steps.push(new T.Vector3(...a).lerp(new T.Vector3(...b),u).add(new T.Vector3(0,-drop*4*u*(1-u),0)))
    }
    build(paint,black,0,0,0,1,1,1,0,new T.TubeGeometry(new T.CatmullRomCurve3(steps),24,r,5,false))
  }
  for(const x of [-142,-182]){
    tarp(x,13.53,93,15,8.1,3.5,0xb76a38,1.07)
    for(const s of [-1,1]){
      wire([x-16,6.2,92+5*s],[x,14,92+5*s],2.55,.089)
      wire([x,14,92+5*s],[x+16,6.2,92+5*s],2.55,.089)
      for(let k=0;k<3;k++){
        const u=x+8*s+k*1.28,z=92+s*3.57
        const h=k===1?2.38:1.41
        build(wood,0x976545,u,1.03+h/2,z,1.26,h,1.8)
        for(const j of [-1,1])build(paint,black,u+.5*j,1+h/2,z,.069,h+.13,1.85)
        solid(u,z,1.26,1.8)
      }
    }
  }
  for(const s of [-1,1]){
    const z=92+6*s
    for(let k=0;k<4;k++)wire([-199,5.6,92+5*s],[-233,12+k,z],3.6+k*.54,.055)
    for(const x of [-205,-211]){
      build(paint,black,x,5,z,.22,8,.22)
      solid(x,z,.23,.23)
    }
    tarp(-208,8.5,92+s*10,6,9,1.2,s<0?0xb47438:0x955637,1.42*s)
    for(let k=0;k<3;k++){
      const x=-223-k*1.18
      build(paint,k===1?gold:rust,x,4.93,z,.36,8,.36,0,pipe)
      for(let j=0;j<4;j++)build(paint,black,x,1.83+2*j,z,.42,.2,.42,0,pipe)
      solid(x,z,.74,.74)
    }
    for(const x of [-230,-242]){
      build(iron,0x675044,x,3.37,92+s*9.8,4.4,4.68,.57)
      solid(x,92+s*9.8,4.4,.57)
      for(let i=0;i<19;i++)build(paint,0x484345,x,1.31+.216*i,92+s*9.44,4,.061,.12)
      build(bulbs,0xffcb75,x,5.69,92+s*9.24,2.47,.13,.33)
    }
    for(let j=0;j<4;j++){
      const x=-243+j*3.25
      build(paint,0x976035,x,26.32,92+s*4,1.39,7,1.39,0,pipe)
      for(const y of [23.9,27.3,29.67])build(paint,black,x,y,92+s*4,1.48,.22,1.48,0,pipe)
    }
    for(let j=0;j<8;j++){
      const x=-233-j*2.85
      build(paint,black,x,17,92+7.8*s,.21,12,.21)
      build(paint,rust,x-1.43,19.5,92+7.82*s,5.68,.24,.26,j%2?1.04:-1.04)
    }
  }
  for(let k=0;k<3;k++)wire([-222,7.33,85],[-226,8.7,99],1.29+.38*k)
  tarp(-227,9.4,92,9,14,2.8,0x99532c,.88)
  for(let i=0;i<22;i++){
    build(paint,0x443d34,-252.3,1.3+i*.35,92,.32,.24,10)
  }
  sign(-251.93,6,92,7.61,'04   /   LOADING',Math.PI/2)
  salvage({build,solid,wire,tarp,paint,iron,wood,zinc,pipe,bulbs})
  for(const {mat,geo,items} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    items.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
    mesh.castShadow=mat!==bulbs;mesh.receiveShadow=true;scene.add(mesh)
  }
}
