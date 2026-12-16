import * as T from 'three'

// Salvage is grouped along the two verges. Leave the centre open all
// the way from the exit off the highway through the last loading bay.
export function salvage({build,solid,wire,tarp,paint,iron,wood,zinc,pipe,bulbs}){
  const coal=0x201e1d,oxide=0x793922,dust=0x956d49,brass=0xd89a45
  const tyre=new T.TorusGeometry(.308,.105,9,24)
  const cable=new T.TorusGeometry(.335,.014,6,22)
  const tread=new T.MeshStandardMaterial({roughness:.96})
  const sheet=new T.PlaneGeometry(1,1,64,11)
  const pos=sheet.attributes.position
  for(let j=0;j<pos.count;j++){
    const u=pos.getX(j),v=pos.getY(j)
    pos.setZ(j,.019*Math.sin(96*u)+.024*Math.cos(7*u+v*5))
    if(v<-.48)pos.setY(j,v+.061*Math.sin(142*u)**8)
  }
  sheet.computeVertexNormals()
  const tin=zinc.clone()
  tin.side=T.DoubleSide
  function pallet(x,y,z){
    for(const k of [-1,0,1])build(wood,dust,x+k*.5,y+.085,z,.124,.124,1)
    for(let j=0;j<6;j++)build(wood,j%2?0xac8254:0x886442,x,y+.159,z-.435+j*.174,1.22,.062,.15)
  }
  function wheel(x,y,z){
    build(tread,coal,x,y,z,1,1,1,0,tyre)
    build(paint,oxide,x,y,z,.239,.24,.239,0,pipe,Math.PI/2)
    build(paint,coal,x,y,z,.17,.261,.17,0,pipe,Math.PI/2)
    build(paint,dust,x,y,z,.072,.292,.072,0,pipe,Math.PI/2)
  }
  function shell(x,z,color){
    solid(x,z,4.34,1.97)
    build(paint,coal,x,1.43,z,4.39,.22,1.68)
    build(iron,color,x,1.69,z,4.28,.57,1.71)
    build(paint,coal,x-.08,1.99,z,2.17,.11,1.53)
    build(iron,color,x-.17,2.63,z,1.81,.104,1.66,-.043)
    for(const s of [-1,1]){
      build(paint,coal,x+s*2.17,1.49,z,.17,.19,1.85)
      build(iron,oxide,x+s*2.16,1.77,z,.08,.21,1.45)
      for(const k of [-1,1]){
        wheel(x+s*1.39,1.42,z+k*.87)
        build(iron,color,x-.09+s*1.02,2.29,z+k*.76,.095,.88,.082,s*.5)
        build(paint,coal,x+s*.42,1.87,z+k*.872,.17,.038,.043)
        build(paint,0xd5af7c,x+s*2.22,1.82,z+k*.66,.086,.16,.22)
      }
      build(paint,coal,x-.22,2.29,z+s*.77,.079,.78,.072)
      build(paint,coal,x-.5,2.15,z+s*.46,.21,.61,.55,.13)
    }
  }
  shell(-207,95.65,0x4b554f)
  shell(-238,88.08,0x995032)
  for(const s of [-1,1]){
    const gate=92+s*5.13
    for(const x of [-133,-152,-173,-192]){
      // Patch the deck with inset plates and rows of rivets.
      build(iron,0x6b5645,x,1.04,92+s*3.6,4.18,.029,2.78)
      for(let i=0;i<8;i++)build(paint,coal,x-1.84+i*.519,1.063,92+s*2.38,.043,.024,.043,0,pipe)
      for(let i=0;i<3;i++)build(tin,i===1?0x794631:0x544438,x+i,2.16,gate,1.08,2.27,1,.076*Math.sin(i+x),sheet)
      for(let i=0;i<6;i++)build(tread,coal,x-1,1.19+i*.204,gate-s*.58,1,1,1,0,tyre,Math.PI/2)
      solid(x-1,gate-s*.58,.8,.8)
    }
    const stop=s>0?-218:-207
    const z=92+s*4.5
    for(let j=0;j<3;j++){
      const x=stop+j*1.38
      for(let k=0;k<3+j*2;k++)pallet(x,1.04+k*.196,z)
      solid(x,z,1.22,1)
      build(tin,j%2?oxide:0x6a604c,x,3.55,z+s*.73,1.46,5.11,1,.048*j,sheet)
      build(iron,coal,x+.67,3.66,z+s*.81,.104,5.73,.1)
      for(let k=0;k<4;k++)build(paint,0x453b31,x,3.46,z-s*(.02+k*.039),1,1,1,0,cable)
      build(paint,coal,x,3.79,z+s*.31,.09,.09,1.06)
    }
    tarp(stop+1.38,6.01,z+s*1.81,5.72,6.32,1.31,s<0?0xb17c3e:0x77624d,.78*s)
    for(const x of [-228,-244]){
      for(let i=0;i<4;i++){
        const u=x+i*.89
        const h=1.7+(i%2)*.1
        build(iron,i%3?oxide:0x335456,u,h,z,.423,1.37,.423,0,pipe)
        for(const dy of [-.55,0,.53])build(paint,coal,u,h+dy,z,.438,.061,.438,0,pipe)
      }
      solid(x+1.34,z,3.55,.87)
    }
    for(const x of [-222,-231,-241]){
      build(paint,brass,x,5.47,92+5.8*s,.85,.28,.52)
      build(bulbs,0xffcf8e,x,5.33,92+5.8*s,.71,.074,.44)
      wire([x,5.55,92+5.8*s],[x-8,10,92+s*10],1.65)
    }
  }
  for(const x of [-138,-178]){
    tarp(x,8.58,94.21,6.4,5.31,1.62,0xa46d36,3.84)
    for(const k of [-1,1])wire([x+3*k,11.8,97],[x+3*k,6.37,91.51],.34)
  }
}
