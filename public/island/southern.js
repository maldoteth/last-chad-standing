import * as T from 'three'

const {abs,sin,cos,PI}=Math
const {smoothstep,lerp}=T.MathUtils
const terrace=10.96,run=24,count=56,rise=.18,base=terrace-count*rise
const tread=run/count
export const palmyLift=9
export function coastalGround(x,z,h){
  if(z<124)return h
  if(x>50){
    const apron=Math.max(abs(x-104)-32,abs(z-235)-22)
    return lerp(.68,h,smoothstep(apron,0,6))
  }
  if(x> -50||x< -220)return h
  const plateau=Math.max(abs(x+156)-29,147-z)
  const beach=Math.max(abs(x+156)-28,z-217)
  const hill=1-smoothstep(plateau,0,23)
  const stairs=1-smoothstep(abs(x+156),3.25,7.8)
  const slope=(210-z)/run
  const incline=lerp(base,terrace,smoothstep(slope,0,1))
  const linear=base+(terrace-base)*T.MathUtils.clamp(slope,0,1)
  const cut=lerp(incline,linear-.35* smoothstep(z,184,186)*(1-smoothstep(z,210,212)),stairs)
  const sand=lerp(base,h,smoothstep(beach,0,8))
  return lerp(lerp(h,sand,smoothstep(z,189,210)),cut,hill*(1-smoothstep(z,210,218)))
}

export function promenade(x,z){
  if(abs(x+156)<=3.15&&z>=185&&z<=211.5){
    const step=T.MathUtils.clamp(Math.ceil((210-z)/tread),0,count)
    return base+step*rise
  }
  if(abs(x-104)<=32&&z>=213&&z<=257)return .71
  return null
}
export const reserved=(x,z)=>x>69&&x<139&&z>209&&z<262||
  x< -125&&x> -187&&z>146&&z<190||abs(x+156)<5&&z>=190&&z<218||
  x> -132&&x< -73&&z>243&&z<268

export function southern({box,post,part,sign,solid,rail,cargo,wood,iron,tiles,plaster,cement,glow,earth}){
  const navy=0x243738,red=0xb94838,ochre=0xe9a63b,teal=0x318988,cream=0xffebbc
  const oak=0xa47953,slate=0x4f5756,sky=0x6199ac
  const stripe=[teal,ochre,red,sky],sides=[-1,1]
  const bulb=new T.IcosahedronGeometry(.084,1)
  function festoon(x,z,y,w,n){
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,px=x+w*(u-.5),py=y-.9*sin(u*PI)
      box(iron,navy,px,py,z,w/n+.05,.026,.026,0,-.9*PI*cos(u*PI)/w)
      post(iron,navy,px,py-.088,z,.024,.17)
      part(bulb,glow,i%3===0?0xffb35e:0xffebbc,px,py-.196,z,1,1,1)
    }
  }
  // A broad, continuous escape lane runs behind the uphill row.
  for(let i=-4;i<=4;i++){
    const x=-156+i*5.2,z=173.5,y=terrace,tint=stripe[(i+4)%4]
    if(abs(i)>1){
      const h=i%2?5.8:4.2
      box(plaster,tint,x,y+h/2-.25,z,5.12,h+.5,4.9)
      solid(x,z,5.12,4.9)
      for(const s of sides){
        const f=z+s*2.49
        for(const dx of [-1.94,1.94])box(wood,cream,x+dx,y+h/2,f,.16,h,.15)
        box(wood,navy,x,y+1.64,f,3.66,2.62,.13)
        for(let j=-4;j<=4;j++)box(wood,oak,x+j*.39,y+1.6,f+s*.078,.32,2.38,.086)
        if(h>5){
          for(const dx of [-1.15,1.15]){
            box(iron,navy,x+dx,y+4.46,f,1.52,1.7,.11)
            for(const u of [-.78,0,.78])box(wood,cream,x+dx+u,y+4.46,f+s*.09,.09,1.81,.097)
          }
          box(wood,oak,x,y+3.49,f+s*.51,5.22,.19,1.2)
          for(let j=-6;j<=6;j++)post(wood,cream,x+j*.411,y+3.99,f+s*1.04,.042,.94)
          box(wood,cream,x,y+4.47,f+s*1.04,5.2,.094,.096)
        }
        box(tiles,red,x,y+h+.44,z+s*1.51,5.37,.29,3.26,0,0,s*.31)
      }
      for(let j=-5;j<=5;j++)box(plaster,j%2?cream:tint,x+j*.438,y+3.13,z+3.28,.44,.092,1.91,0,0,.24)
      sign(['TIDE CLUB','THE DECK','COCOS','LIDO','PALOMA','LA ISLA'][i<0?i+4:i+1],x,y+2.69,z+4.24,3.82)
    }
    for(const dz of [166.8,182.6]){
      if(i===0)continue
      post(wood,oak,x,terrace+2.32,dz,.105,4.91)
      solid(x,dz,.23,.23)
      if(i===-1)festoon(x+5.2,dz,terrace+4.66,10.4,17)
      else if(i<4)festoon(x+2.6,dz,terrace+4.66,5.2,8)
    }
  }
  // Keep the centre of the staircase and the bar approach clear.
  for(const s of sides){
    for(let j=0;j<4;j++){
      const x=-156+s*(6.5+j*5.6)
      box(cement,cream,x,terrace+.17,185.21,5.41,1.16,.62)
      box(wood,oak,x,terrace+.79,185.21,5.5,.11,.75)
      solid(x,185.21,5.41,.62)
    }
    const x=-156+s*3.04
    rail(x,198,.16,24.5)
    for(let i=0;i<=count;i+=4){
      post(iron,teal,x,base+i*rise+.41,210-i*tread,.069,1.28)
      if(i%8===0)post(glow,0xffcd7b,x,base+i*rise+1.094,210-i*tread,.095,.129)
    }
    for(const y of [.44,1.03])box(wood,oak,x,base+count*rise/2+y,198,.14,.13,Math.hypot(run,rise*count),0,0,Math.atan2(rise,tread))
  }
  for(let i=0;i<count;i++){
    const z=210-(i+.5)*tread,y=base+(i+1)*rise
    box(cement,0xdeceb0,-156,y-.45,z,6.3,.9,tread+.002)
    box(wood,oak,-156,y-.03,z+tread*.43,6.29,.06,.06)
  }
  box(cement,cream,-156,base-.32,210.75,6.3,.64,1.5)
  box(cement,cream,-156,terrace-.35,185.5,6.3,.7,1)
  // Bathing huts overlook a winding low wall with gaps onto the sand.
  for(let i=0;i<9;i++){
    const x=-130+i*6.8,z=247+1.74*cos(i*.72)
    if(x> -117&&x< -99)continue
    const y=earth(x,z),tint=stripe[i%4]
    box(wood,tint,x,y+1.35,z,4,3.44,3.87)
    solid(x,z,4,3.87)
    for(let j=-8;j<=8;j++)box(wood,tint,x+j*.229,y+1.51,z+1.96,.037,3.03,.054)
    for(const s of sides){
      box(tiles,0x714137,x+s*1.13,y+3.56,z,2.52,.15,4.64,0,-s*.46)
      box(wood,cream,x+s*1.94,y+1.56,z+1.99,.15,3.18,.15)
      box(wood,cream,x+s*1.13,y+3.56,z+2.37,2.57,.15,.13,0,-s*.46)
    }
    box(wood,cream,x,y+1.35,z+2.032,1.53,2.66,.1)
    box(wood,navy,x,y+1.31,z+2.1,1.29,2.53,.095)
    for(let j=0;j<5;j++)box(wood,tint,x,y+1.64+.12*j,z+2.18,1.07,.08,.05)
    box(wood,cream,x,y+3.06,z+2.14,4.12,.17,.14)
    for(let j=0;j<10;j++)box(wood,tint,x,y+3.16+.094*j,z+1.96,3.77-.39*j,.103,.11)
  }
  for(let i=0;i<22;i++){
    const x=-153+i*2.7,z=216+i*2
    if(i%6===4||z>253)continue
    const y=earth(x,z)
    box(cement,0xd3c9a9,x,y+.13,z,3.3,1.27,.69,-.638)
    box(wood,oak,x,y+.81,z,3.34,.094,.81,-.638)
    for(const s of sides)solid(x+s*.675,z+s*.5,1.42,1.14)
  }
  // A lookout over the lifeguard lane marks the end of the highway.
  const lx=-97,lz=251,ly=earth(lx,lz)
  for(const s of sides)for(const t of sides)post(wood,oak,lx+1.61*s,ly+2.36,lz+t*1.45,.18,5.4)
  solid(lx,lz,3.48,3.36)
  box(wood,cream,lx,ly+3.6,lz,5.48,.29,5.14)
  box(wood,red,lx,ly+4.49,lz,3.91,1.57,3.74)
  box(iron,navy,lx,ly+5.75,lz,3.8,1.05,3.67)
  for(const s of sides)for(const t of sides)box(wood,cream,lx+1.93*s,ly+5.75,lz+1.82*t,.19,1.36,.17)
  box(wood,cream,lx,ly+6.48,lz,4.75,.23,4.41)
  for(const h of [4.2,4.88])box(iron,cream,lx,ly+h,lz+2.53,5.4,.09,.09)
  for(let j=-4;j<=4;j++)post(iron,cream,lx+j*.65,ly+4.29,lz+2.53,.034,1.26)
  sign('WITTERINGS',lx,ly+4.58,lz+2.63,4.69)
  // Reinforced harbour edge and battered pilings below the apron.
  const tyre=new T.TorusGeometry(.47,.147,8,20)
  for(const side of sides)for(let i=0;i<10;i++){
    const x=104+side*(3.5+3*i)
    box(cement,slate,x,-.7,256.93,3.02,2.82,1.28)
    box(iron,navy,x,.49,257.61,3.01,.36,.19)
    for(let j=0;j<4;j++)box(iron,ochre,x-1.12+.75*j,.49,257.72,.34,.31,.036,0,.48)
    post(wood,oak,x,.06,258,.237,2.17)
    if(i%2===0)part(tyre,iron,0x242528,x,.32,258.27,1,1,1)
    post(iron,ochre,x,1.09,258,.29,.14)
    solid(x,258,.56,.54)
  }
  // Two inland freight lanes with two transverse passages to the pier.
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const x=74+8*i,z=215.75+5.5*j
    box(cement,0xb6ae94,x+2,.49,z,8,.44,5.5)
  }
  for(const side of sides){
    for(let lane=0;lane<3;lane++){
      const x=104+side*(7+lane*7)
      for(let j=0;j<4;j++){
        const z=222+7*j+(j>=2?3:0)
        if((lane===1&&j===1)||(lane===0&&j===3))continue
        const n=1+((j+lane+(side>0?1:0))%3)
        for(let k=0;k<n;k++)cargo(x,z,stripe[(j+lane+k+(side>0?2:0))%4],k,.71)
      }
      for(const s of sides)for(let i=0;i<8;i++)box(iron,ochre,x+s*1.76,.722,221+i*3.62,.095,.015,2.62)
    }
    for(let j=0;j<3;j++){
      const x=104+side*27,z=220+j*14
      post(iron,slate,x,6.35,z,.16,11.47)
      solid(x,z,.39,.39)
      box(iron,navy,x,12.2,z,4.53,.28,.77)
      for(let k=-2;k<=2;k++)box(glow,cream,x+k*.84,12.01,z,.69,.115,.58)
    }
  }
  for(let j=0;j<9;j++){
    const x=104+3.6*(j-4)
    if(abs(x-104)<3)continue
    box(iron,navy,x,.93,214.02,3.6,.65,.49)
    solid(x,214.02,3.6,.49)
    for(let k=-2;k<=2;k++)box(iron,ochre,x+k*.7,1,214.29,.29,.45,.051,0,.45)
  }
}
