import * as T from 'three'

export function athletics({box,part,post,solid,iron,cement,glow,wood,sign}){
  const red=0xb93929,blue=0x266782,ink=0x222d35,cream=0xffeed3,yellow=0xe6a337
  const rubber=new T.MeshStandardMaterial({roughness:.94})
  const disc=new T.CylinderGeometry(1,1,1,16)
  // A service lane connects the north and south gates through the original ring.
  const x=136.5,z=-26
  box(cement,0xbaab95,x,1.016,z,31,.18,53)
  for(const s of [-1,1]){
    const lane=x+s*20.5
    box(rubber,red,lane,1.056,z,7.88,.126,64)
    for(let i=-3;i<=3;i++)box(rubber,cream,lane+i*1.24,1.123,z,.055,.009,64)
    for(let i=-3;i<=3;i++){
      box(rubber,cream,lane,1.126,z+i*10,7.5,.012,.12)
      for(let j=0;j<6;j++)box(rubber,yellow,lane+1.24*j-3.1,1.125,z+i*10+.32,.23,.01,.38)
    }
    for(const end of [-1,1]){
      const gate=z+end*25
      post(iron,ink,x+s*5,4.26,gate,.21,6.65)
      solid(x+s*5,gate,.45,.45)
      for(let i=0;i<5;i++)post(iron,i%2?ink:yellow,x+s*5,1.27+i*.24,gate,.23,.22)
      box(iron,ink,x+s*2.6,6.95,gate,5.2,1.54,.61)
      box(iron,s>0?blue:red,x+s*2.6,6.09,gate,5.2,.18,.66)
      box(iron,ink,x+s*4,5.24,gate,3,.23,.22,0,s*.78)
      const hall=x+s*10.4,centre=z+end*15.35
      // Open weight rooms with clerestory trusses and alternating team colours.
      const color=s>0?blue:red
      box(rubber,ink,hall,1.07,centre,10,.13,13.7)
      for(const k of [-1,1]){
        const p=hall+k*4.63
        for(const row of [-6.5,0,6.5]){
          box(iron,ink,p,3.78,centre+row,.28,5.65,.28)
          solid(p,centre+row,.29,.29)
          box(iron,color,p,1.84,centre+row,.39,1.48,.39)
          box(iron,ink,hall+2.34*k,6.96,centre+row,5.16,.17,.16,0,-k*.32)
        }
        box(iron,ink,p,6.21,centre,.28,.32,14.61)
        box(iron,color,hall+2.82*k,7.22,centre,5.29,.167,14.54,0,-k*.32)
        box(glow,cream,hall+2.26*k,6.11,centre,.12,.05,11.7)
        for(let j=-6;j<=6;j++)box(iron,ink,hall+2.82*k,7.32,centre+j*1.13,5.3,.071,.061,0,-k*.32)
        const bench=centre+k*3.35
        box(rubber,color,hall,1.62,bench,.68,.18,2.1)
        solid(hall,bench,2.6,2.1)
        for(const d of [-1,1]){
          box(iron,ink,hall,1.31,bench+d*.77,.48,.57,.16)
          post(iron,cream,hall+d*.78,1.85,bench-.65,.062,1.58)
          for(let j=0;j<3;j++)part(disc,rubber,j===1?color:ink,hall+d*(.91+j*.121),2.38,bench-.65,.32,.117,.32,0,Math.PI/2)
        }
        part(disc,iron,cream,hall,2.38,bench-.65,.032,2.79,.032,0,Math.PI/2)
      }
    }
    // Stepped timber seats face the ring. Access stays clear at either end.
    for(let row=0;row<6;row++){
      const xx=x+s*(8.4+row*.96),y=1.41+row*.43
      box(wood,0xac7951,xx,y,z,.95,.16,13.6)
      for(let j=-6;j<=6;j++){
        const color=(j+row)%4===0?cream:s===1?blue:red
        box(rubber,color,xx,y+.19,z+j,.56,.22,.86)
        box(rubber,color,xx+s*.29,y+.44,z+j,.1,.51,.86,0,-s*.14)
        if(j%3===0)box(iron,ink,xx,(1+y)*.5,z+j,.18,y-1,.18)
      }
    }
    solid(x+s*10.8,z,5.8,13.6)
    for(const end of [-1,1]){
      const tx=x+s*14.5,tz=z+end*6.75
      post(iron,ink,tx,6.6,tz,.16,11.3)
      solid(tx,tz,.42,.42)
      box(iron,ink,tx,12.18,tz,.46,1.96,4.38)
      for(let i=-2;i<=2;i++)for(const j of [-1,1])
        box(glow,cream,tx-s*.24,12.18+j*.45,tz+i*.84,.12,.69,.65)
    }
  }
  sign('RIPPED ROAD   /   ATHLETIC CLUB',x,6.97,z+25.32,9.59)
  sign('RIPPED ROAD   /   ATHLETIC CLUB',x,6.97,z-25.32,9.59,'#ffe3aa',Math.PI)
}
