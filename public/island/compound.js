// The service apron surrounds all three shafts. Keep the two open ends
// of the sunken passage clear of concrete, including its sloping floors.
export function compound({box,post,solid,sign,iron,glow,cement}){
  const soot=0x313635,ochre=0xeb9f31,steel=0x607073,ash=0x939580,red=0xb14429
  const x=195,z=120.25
  for(const s of [-1,1]){
    box(cement,ash,x+s*12.75,.96,z,21.2,.29,49)
    box(cement,ash,x,.96,z+s*15.58,4.32,.29,17.85)
    for(const k of [-1,1]){
      const gate=z+k*23
      for(let j=0;j<6;j++){
        const px=x+s*(6.65+j*3)
        box(cement,ash,px,2.49,gate,2.97,3.1,.65)
        box(iron,soot,px,4.12,gate,3,.21,.75)
        box(iron,ochre,px,1.77,gate,2.99,.29,.69)
        box(cement,ash,px+s*1.34,2.58,gate,.32,3.62,1.13)
      }
      solid(x+s*14.15,gate,18,1.11)
      const tower=x+s*20,tz=z+k*20
      solid(tower,tz,4.64,4.64)
      box(cement,ash,tower,4.7,tz,4.57,8.42,4.57)
      for(const y of [2.14,5.95,8.92,11.88]){
        box(iron,soot,tower,y,tz,5.28,.26,5.28)
      }
      box(iron,steel,tower,9.54,tz,4.92,1.07,4.92)
      box(iron,0x183338,tower,10.95,tz,4.67,1.83,4.67)
      for(let j=-2;j<=2;j++)for(const side of [-1,1]){
        box(iron,soot,tower+side*2.37,10.87,tz+j*1.16,.129,1.94,.12)
        box(iron,soot,tower+j*1.16,10.87,tz+side*2.37,.12,1.94,.129)
      }
      post(iron,soot,tower,13.97,tz,.074,4.26)
      post(glow,0xff5037,tower,16.17,tz,.113,.21)
      const bay=x+s*12.3,bz=z+k*14.68
      // Stepped concrete vaults with recessed shutter bays.
      box(cement,0x797c69,bay,3.18,bz,8.16,4.62,8.2)
      solid(bay,bz,8.16,8.2)
      for(let j=0;j<4;j++)box(cement,ash,bay,5.53+j*.39,bz,8.54-j*1.45,.46,8.7)
      for(let j=0;j<13;j++)box(iron,j%4?steel:soot,bay,1.26+j*.259,bz-k*4.16,4.13,.24,.18)
      box(iron,soot,bay,4.83,bz-k*4.42,5.1,.27,.97)
      box(glow,0xfacc83,bay,4.67,bz-k*4.67,3.4,.07,.37)
      for(const side of [-1,1]){
        box(iron,ochre,bay+side*2.32,2.89,bz-k*4.21,.24,3.66,.34)
        for(let j=0;j<6;j++)box(iron,soot,bay+side*2.32,1.35+j*.59,bz-k*4.21,.253,.26,.36)
      }
      box(iron,soot,x+s*5,4.08,gate,.48,6.04,.46)
      solid(x+s*5,gate,.48,.46)
      box(iron,soot,x+s*2.5,6.59,gate,5.04,1.2,1.04)
      for(let j=0;j<7;j++)box(iron,j%2?ochre:soot,x+s*(j+.5)*.71,5.91,gate,.7,.19,1.03)
      for(let j=0;j<9;j++)box(iron,ochre,x+s*3.4,1.12,z+k*(8+j*1.88),.111,.015,1.18)
    }
    for(const k of [-1,1]){
      box(cement,ash,x+s*22,2.5,z+k*12.64,1,3.26,14.72)
      solid(x+s*22,z+k*12.64,1,14.72)
      box(iron,soot,x+s*22,4.21,z+k*12.64,1.06,.24,14.72)
      for(let j=0;j<3;j++){
        const tank=x+s*16.78,tz=z+k*(1.48+2.91*j)
        post(iron,j%2?steel:0x576563,tank,3.69,tz,1.28,5.46)
        solid(tank,tz,2.52,2.52)
        for(const y of [1.38,4.68,5.23,6.38])post(iron,y===4.68?red:soot,tank,y,tz,1.31,.189)
        post(iron,soot,tank,6.78,tz,.23,.94)
      }
      box(iron,soot,x+s*16.78,7.15,z+k*3.88,.42,.39,8.1)
    }
    sign(s>0?'SOUTH   /   BAY 03':'NORTH   /   BAY 01',x,6.61,z+s*23.54,7.62,'#ffcb7d',s>0?0:Math.PI)
  }
}
