import * as T from 'three'

export function quayCrane(scene,{box,post,iron,cement,glow,gold,dark}){
  const rust=0x925128,steel=0x536062,trim=0xffde88
  const beam=(x1,y1,x2,y2,z,size,c)=>box(iron,c,(x1+x2)/2,(y1+y2)/2,z,
    Math.hypot(x2-x1,y2-y1),size,size,0,Math.atan2(y2-y1,x2-x1))
  for(const x of [20,21.6])for(const z of [38,39.6]){
    post(cement,0xa49882,x,.21,z,.36,1.14)
    post(iron,rust,x,.81,z,.297,.15)
    box(iron,gold,x,4.3,z,.224,7,.224)
    for(const h of [1,3.9,6.9])box(iron,rust,x,h,z,.26,.148,.26)
  }
  for(let i=0;i<7;i++){
    const angle=i%2?.56:-.56
    for(const z of [38,39.6])box(iron,gold,20.8,i+1.47,z,1.89,.108,.107,0,angle)
    for(const x of [20,21.6])box(iron,0xd68929,x,i+1.47,38.8,1.89,.095,.107,Math.PI/2,angle)
  }
  for(const x of [20.53,21.07])post(iron,dark,x,4.29,37.81,.036,7)
  for(let i=0;i<23;i++)box(iron,steel,20.8,1.04+.29*i,37.81,.56,.041,.056)
  for(const y of [3.98,7.42]){
    box(iron,dark,20.8,y,38.8,2.37,.14,2.29)
    box(iron,rust,20.8,y+.081,38.8,2.31,.043,2.25)
  }
  post(iron,dark,20.8,7.72,38.8,1.13,.37)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8
    post(iron,steel,20.8+Math.cos(a),7.93,38.8+Math.sin(a),.055,.092)
  }

  // Braced lattice and paired stays above the slewing ring.
  for(const z of [38.39,39.21]){
    for(const y of [8,9])box(iron,gold,18,y,z,16,.166,.144)
    for(let i=0;i<16;i++){
      box(iron,i%4?gold:0xe6a138,10.5+i,8.5,z,1.388,.106,.102,0,i%2?.785:-.785)
      if(i%2===0)box(iron,rust,10+i,8,z,.197,.19,.17)
    }
    for(const x of [10,26])box(iron,gold,x,8.5,z,.13,1,.15)
    for(const x of [19.7,21.9])beam(x,9,20.8,10.95,z,.15,gold)
    for(const x of [10.8,15.45,25.5])beam(x,9.06,20.8,10.9,z,.048,dark)
  }
  for(let i=0;i<=16;i++)box(iron,steel,10+i,9,38.8,.114,.132,.81)
  box(iron,gold,20.8,10.93,38.8,.36,.21,1.04)
  post(iron,dark,20.8,11.12,38.8,.082,.24)
  post(glow,0xff4636,20.8,11.31,38.8,.091,.16)
  for(let i=0;i<5;i++){
    const x=23.19+i*.55
    box(cement,0x938f80,x,7.84,38.8,.522,1.68,1.71)
    box(iron,dark,x,7.16,38.8,.54,.14,1.75)
  }
  for(const z of [37.93,39.67])for(const x of [23.28,25.28])
    box(iron,rust,x,7.9,z,.145,1.81,.05)

  // Glazed cab, visor, inspection walkway and twin guard rails.
  const glass=new T.MeshStandardMaterial({color:0x23424c,roughness:.18,metalness:.55})
  box(iron,dark,19.78,7.28,37.66,3.22,.137,1.29)
  box(iron,trim,19.11,7.63,37.74,1.61,.59,1.25)
  box(glass,0xffffff,19.11,8.41,37.74,1.55,1.02,1.21)
  for(const z of [37.122,38.36])for(const x of [18.34,19,19.89])
    box(iron,dark,x,8.41,z,.06,1.02,.06)
  box(iron,gold,19.11,8.99,37.71,1.95,.168,1.55)
  box(iron,dark,19.11,8.9,37.71,1.93,.045,1.53)
  for(const x of [18.51,19.71])box(glow,0xffe3ac,x,7.68,37.096,.195,.116,.045)
  for(const x of [20,20.64,21.29])post(iron,gold,x,7.77,37.08,.026,.88)
  for(const y of [7.75,8.19])box(iron,gold,20.65,y,37.08,1.38,.038,.038)

  // Keep the cable pair and pulley block on the same moving carriage.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const car=new T.Group(),unit=new T.BoxGeometry()
  const paint=new T.MeshStandardMaterial({roughness:.55,metalness:.24})
  const pieces=[]
  function part(x,y,z,w,h,d,c,angle=0){pieces.push({x,y,z,w,h,d,c,angle})}
  part(0,0,0,1.29,.27,1.15,dark)
  for(const s of [-1,1]){
    part(.44*s,.18,0,.208,.31,1.17,steel)
    part(.206*s,-1.59,0,.032,3.12,.032,dark)
  }
  part(0,-3.18,0,.78,.473,.43,gold)
  for(const s of [-1,1])for(let i=-1;i<=1;i++)
    part(.24*i,-3.18,s*.222,.104,.479,.022,dark,-.41)
  part(0,-3.49,0,.135,.21,.154,steel)
  for(let i=0;i<10;i++){
    const a=i*.49
    part(.156*Math.sin(a),-3.74+.156*Math.cos(a),0,.107,.085,.097,dark,-a)
  }
  const set=new T.InstancedMesh(unit,paint,pieces.length),o=new T.Object3D()
  pieces.forEach(({x,y,z,w,h,d,c,angle},i)=>{
    o.position.set(x,y,z);o.rotation.z=angle;o.scale.set(w,h,d);o.updateMatrix()
    set.setMatrixAt(i,o.matrix);set.setColorAt(i,new T.Color(c))
  })
  set.castShadow=true;set.receiveShadow=true
  car.add(set);scene.add(car)
  return time=>{
    const t=reduced.matches?0:time
    car.position.set(103.07+1.75*Math.sin(t*.32),7.79,258.8)
    car.rotation.z=.019*Math.sin(t*.32)+.006*Math.sin(t*1.78)
  }
}
