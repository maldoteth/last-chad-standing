import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three'

export const underTruss=p=>Math.abs(p.x+21)<2.12&&Math.abs(p.z+23.42)<3.4

// A through bay keeps the loading yard connected to the river path.
// Leave a clear central lane between the two pump galleries.
export function pumpHouse(scene,{box,post,part,cement,plaster,iron,glow,solid,sign}){
  const black=0x202c31,rust=0x9d472d,safety=0xf8b541,green=0x40716a
  const tube=new T.CylinderGeometry(1,1,1,16)
  const flange=new T.TorusGeometry(.235,.025,6,24)
  const fans=[]
  const {sin,cos,PI}=Math
  const blades=mergeGeometries(Array.from({length:6},(_,i)=>
    new T.BoxGeometry(.49,.176,.052).rotateX(.29).translate(.345,0,0).rotateZ(i*PI/3)))
  const enamel=new T.MeshStandardMaterial({color:0x90a399,roughness:.61})
  for(const side of [-1,1]){
    const x=-21+side*3.04
    solid(x,-23.44,2.27,5.23)
    box(cement,0x9d978a,x,1.27,-23.44,2.26,.82,5.18)
    box(plaster,0xaba28b,x+side*.68,3.49,-23.44,1.04,3.97,5.18)
    // Fluted pressure vessels and bolted inspection wheels.
    for(const z of [-22.06,-24.8]){
      const px=x-side*.36
      post(iron,green,px,2.97,z,.594,2.71)
      for(const h of [1.71,1.83,3.53,4.21])post(iron,black,px,h,z,.638,.083)
      post(iron,safety,px,3.34,z,.6,.12)
      post(iron,0x747b72,px,4.65,z,.178,.76)
      part(tube,iron,black,px-side*.63,2.53,z,.103,.53,.103,0,PI/2)
      part(flange,iron,rust,px-side*.907,2.53,z,1,1,1,PI/2)
      for(let i=0;i<3;i++)box(iron,rust,px-side*.907,2.53,z,.04,.46,.036,0,0,i*PI/3)
      for(let i=0;i<8;i++){
        const a=PI*i/4
        post(iron,0xc7ab7d,px+.59*cos(a),3.59,z+.59*sin(a),.037,.052)
      }
    }
    for(const dx of [.21,.58]){
      const px=x-side*dx
      part(tube,iron,dx>.4?rust:safety,px,4.66,-23.44,.125,5.31,.125,0,0,PI/2)
      for(let i=0;i<6;i++)part(tube,iron,black,px,4.66,-25.9+i,.147,.089,.147,0,0,PI/2)
    }
    // Twin roof slopes with an open monitor along the ridge.
    box(iron,green,-21+side*2.47,5.81,-23.44,3.88,.135,5.79,0,-side*.22)
    for(let i=0;i<22;i++){
      box(iron,0x345652,-21+side*2.47,5.91,-26.19+i*.26,3.92,.059,.054,0,-side*.22)
    }
    for(const face of [-1,1]){
      const z=-23.44+face*2.59
      box(plaster,0xb99972,x,3.24,z,2.21,4.46,.32)
      box(iron,black,x,2.97,z+face*.17,1.45,1.56,.13)
      const rotor=new T.Mesh(blades,enamel)
      rotor.position.set(x,2.97,z+face*.277)
      scene.add(rotor);fans.push(rotor)
      part(tube,iron,black,x,2.97,z+face*.33,.165,.176,.165,0,0,PI/2)
      for(let i=-4;i<=4;i++)box(iron,black,x+i*.159,2.97,z+face*.45,.026,1.51,.034)
      const jamb=-21+side*1.95
      box(iron,black,jamb,2.95,z,.25,4.07,.58)
      for(let i=0;i<10;i++){
        box(iron,safety,jamb,1.25+i*.356,z+face*.303,.251,.171,.039,0,side*.42)
      }
      box(iron,green,x,1.56,z+face*.19,1.83,.88,.075)
      box(glow,face>0?0xffb457:0x91e5d2,jamb-side*.145,3.77,z,.044,.85,.48)
    }
    for(let i=0;i<13;i++){
      const z=-25.75+i*.97
      box(iron,safety,-21+side*1.46,1.042,z,.084,.015,.742)
    }
  }
  for(const face of [-1,1]){
    const z=-23.44+face*2.59
    box(iron,black,-21,5.03,z,4.1,1.02,.47)
    for(let i=0;i<4;i++)box(iron,0x667a78,-21,4.61+i*.109,z+face*.25,3.57,.084,.06)
    box(iron,black,-21,5.32,z+face*.29,4.17,.716,.102)
    sign(face>0?'WATT’S ALLEY':'PUMP HOUSE',-21,5.32,z+face*.351,4.04,face>0?'#ffbc55':'#b9f4e6',face>0?0:PI)
    box(glow,0xffdfae,-21,4.467,z,2.25,.058,.21)
  }
  for(let j=-2;j<=2;j++){
    const z=-23.44+j*1.13
    box(iron,black,-21,5.16,z,6.55,.15,.152)
    for(const side of [-1,1])box(iron,rust,-21+side*1.5,5.61,z,3.27,.12,.14,0,-side*.32)
    box(iron,black,-21,6.2,z,1.61,.085,.09)
  }
  // Recessed trench drains flank the threshold.
  for(const z of [-20.31,-26.57]){
    box(iron,black,-21,1.04,z,3.69,.014,.27)
    for(let i=-16;i<=16;i++)box(iron,0x79847a,-21+i*.11,1.055,z,.056,.014,.257)
  }
  return (time,eye)=>{
    for(const fan of fans){
      fan.visible=eye.distanceToSquared(fan.position)<28*28
      if(fan.visible)fan.rotation.z=time*(fan.position.x< -21?2.34:-1.91)
    }
  }
}
