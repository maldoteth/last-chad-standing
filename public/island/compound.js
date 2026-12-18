import * as T from 'three'

// Build in bay coordinates so each pair of overhead pipes connects
// to the same header on the adjacent tank bank.
function vaultKit({box,post,part,iron,glow,cement}){
  const arch=new T.Shape()
  arch.moveTo(-4.22,0)
  arch.bezierCurveTo(-3.85,3.54,3.85,3.54,4.22,0)
  arch.closePath()
  const roof=new T.ExtrudeGeometry(arch,{depth:8.52,curveSegments:18,
    bevelSegments:2,bevelThickness:.062,bevelSize:.055}).translate(0,0,-4.26)
  const rib=new T.TubeGeometry(new T.CubicBezierCurve3(
    new T.Vector3(-4.22,0,0),new T.Vector3(-3.85,3.54,0),
    new T.Vector3(3.85,3.54,0),new T.Vector3(4.22,0,0)),22,.115,7,false)
  const header=new T.CylinderGeometry(1,1,1,16).rotateX(Math.PI/2)
  const duct=new T.TubeGeometry(new T.CatmullRomCurve3([
    [0,0,0],[0,0,1.25],[0,.24,1.84],[0,1.33,2.38],
    [0,1.55,3.08],[0,1.55,4.1],[0,1.55,5.4]
  ].map(p=>new T.Vector3(...p))),26,.224,12,false)
  const carbon=0x293133,brass=0xc38c41
  return (x,z,s,k)=>{
    part(roof,cement,0xa7a292,x,5.4,z,1,1,1)
    for(let i=-2;i<=2;i++){
      part(rib,iron,i===-2*k?brass:carbon,x,5.44,z+i*2.15,1,1,1)
    }
    // Recessed vents on the end above each rolling door.
    const face=z-k*4.34
    box(iron,carbon,x,6.42,face,3.4,1.22,.19)
    for(let i=0;i<5;i++)box(iron,0x69716a,x,5.97+i*.22,face-k*.15,3.15,.058,.29,0,0,k*.31)
    const tank=x+s*4.48,band=s===k?0xc55330:0xd9a543
    // Offset paired risers from the tank spine before turning up
    // over the service aisle. Leave the paving entirely unobstructed.
    const feed=z-k*7.38
    box(iron,carbon,tank,7.15,feed,1.45,.53,.58)
    for(const dir of [-1,1]){
      const px=tank+dir*.43
      part(duct,iron,dir===s?band:0x788783,px,7.15,feed,1,1,1,k<0?Math.PI:0)
      for(const d of [.92,3.43,4.87]){
        part(header,iron,carbon,px,d<1?7.15:8.7,feed+k*d,.298,.298,.116)
      }
    }
    const top=9.74+(s===k?2.45:.44)
    box(iron,carbon,tank,6.93,z-k*1.98,1.68,4.2,1.63)
    for(const edge of [-.61,.61]){
      box(iron,carbon,tank-s*.14,4.74,z-k*1.98+edge,1.94,.18,.16)
      box(iron,0x596667,tank+s*.06,4.22,z-k*1.98+edge,1.53,.14,.15,0,s*.71)
    }
    box(iron,0x686f69,tank-s*.99,6.86,z-k*1.98,.65,1.44,1.42)
    post(iron,0x697576,tank,(top+9)/2,z-k*1.98,.68,top-9)
    for(const h of [9.13,top-.48,top])post(iron,h===top-.48?band:carbon,tank,h,z-k*1.98,.74,.18)
    post(iron,0x121919,tank,top+.098,z-k*1.98,.61,.025)
    for(const side of [-1,1]){
      post(iron,carbon,tank+side*.56,top+.33,z-k*1.98,.045,.58)
    }
    post(iron,carbon,tank,top+.64,z-k*1.98,.95,.13)
    post(glow,0xff8844,tank,top+.8,z-k*1.98,.087,.19)
  }
}

// The service apron surrounds all three shafts. Keep the two open ends
// of the sunken passage clear of concrete, including its sloping floors.
export function compound({box,post,part,solid,sign,iron,glow,cement}){
  const vault=vaultKit({box,post,part,iron,glow,cement})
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
      // Reinforced concrete vaults with recessed shutter bays.
      box(cement,0x797c69,bay,3.18,bz,8.16,4.62,8.2)
      solid(bay,bz,8.16,8.2)
      vault(bay,bz,s,k)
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
