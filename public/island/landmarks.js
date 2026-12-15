import * as T from 'three'
import {height} from './world.js'

const {sin,cos,PI}=Math
export function landmarks(scene,kit){
  const {part,post,box,iron,wood,glow,solid,sign,clock}=kit
  const brass=0xc09252,ink=0x253539,ivory=0xf0deb5,red=0xb84731
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  c.translate(512,512)
  function ring(r,width,color){
    c.beginPath();c.arc(0,0,r,0,2*PI);c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  ring(386,228,'#14282c')
  for(const r of [235,257,282,458,494])ring(r,8,'#ffce7c')
  for(let i=0;i<64;i++){
    c.rotate(PI/32);c.fillStyle='#ffce7c';c.fillRect(-4,466,8,19)
  }
  c.textAlign='center';c.font='900 102px Arial'
  const letters='LAST CHAD • STANDING • '
  for(const letter of letters){
    c.fillText(letter,0,-338)
    c.rotate(2*PI/letters.length)
  }
  c.beginPath()
  for(const [x,y] of [[-126,86],[-179,-96],[-70,-27],[0,-166],[70,-27],[179,-96],[126,86]])c.lineTo(x,y)
  c.closePath();c.fillStyle='#18373b';c.fill();c.strokeStyle='#ffe1a3';c.lineWidth=13;c.stroke()
  c.fillStyle='#18373b';c.fillRect(-124,109,248,23)
  let seed=147
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<24000;i++){
    c.globalAlpha=rand()*.85
    c.fillRect(rand()*1024-512,rand()*1024-512,rand()*8,rand()*4)
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const seal=new T.Mesh(new T.PlaneGeometry(6.8,6.8),new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.82}))
  seal.rotation.x=-PI/2;seal.position.y=1.123;seal.receiveShadow=true;scene.add(seal)
  const banner=new T.PlaneGeometry(1,1,10,16)
  const cloth=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87})
  cloth.onBeforeCompile=s=>{
    s.uniforms.breeze=clock
    s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.y-=.18*abs(position.x)*(1.-uv.y);
      transformed.z+=(1.-uv.y)*(.15*sin(breeze*2.+instanceMatrix[3].x+uv.y*3.)+.047*cos(uv.x*17.+breeze));
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=vCloth-.5;
      float d=abs(p.x)+abs(p.y)*2.;
      if(abs(d-.31)<.028||d<.147||abs(p.x)>.435||abs(p.y+.38)<.018)diffuseColor.rgb=vec3(.91,.62,.215);
    `)
    s.vertexShader='varying vec2 vCloth;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvCloth=uv;')
    s.fragmentShader='varying vec2 vCloth;\n'+s.fragmentShader
  }
  for(let i=0;i<8;i++){
    const a=i*PI/4
    const y=[5,4.7,5,3.7,5,5,4.1,5][i]+.52
    box(iron,brass,sin(a)*9.12,y,cos(a)*9.12,1.67,.085,.086,a)
    part(banner,cloth,i%2?0x883522:0x16494c,sin(a)*9.13,y-1.22,cos(a)*9.13,1.26,2.45,1,a)
    for(const side of [-1,1]){
      const x=sin(a)*9.4+side*.57*cos(a),z=cos(a)*9.4-side*.57*sin(a)
      post(iron,brass,x,y,z,.043,.58)
    }
  }
  // Strings of shaded bulbs follow the sag of each cable.
  const orb=new T.SphereGeometry(1,8,6)
  for(const [left,right,z,y] of [[-31,-17,28.12,4.25],[-38,-29,13.16,4.02],[-24,-12,35,3.9]]){
    for(const x of [left,right])post(wood,ink,x,y/2,z,.072,y+.46)
    for(let i=0;i<24;i++){
      const u=(i+.5)/24,x=left+(right-left)*u,h=y-.65*sin(u*PI)
      box(iron,ink,x,h,z,(right-left)/24+.026,.024,.024,0,-2.04*cos(u*PI)/(right-left))
      if(i%2)continue
      post(iron,ink,x,h-.074,z,.031,.16)
      part(orb,glow,0xffcb74,x,h-.19,z,.088,.11,.088)
      if(z===13.16||z===35)part(banner,cloth,i%4?0xbd5637:0x256561,x+.26,h-.24,z,.31,.46,1)
    }
  }
  // Filter ducts, access ladders, service lights and numbered bays.
  for(const x of [-25,-17]){
    const y=height(x,-23)
    for(let i=0;i<6;i++)post(iron,ink,x,y+i+.32,-23,.71,.085)
    for(const dx of [-.26,.26])post(iron,brass,x+dx,y+3.9,-22.22,.035,7.8)
    for(let i=0;i<21;i++)box(iron,brass,x,y+i*.36+.32,-22.22,.59,.043,.051)
  }
  for(const [i,x,z] of [[1,30,15],[2,37,15],[3,34,22]]){
    sign('BAY   0'+i,x,height(x,z)+2.57,z-2.84,1.69,'#f4bf66',PI)
    for(const side of [-1,1]){
      const y=height(x,z)
      for(let j=-2;j<=2;j++)box(iron,ink,x+side*2.41,y+1.5+j*.12,z,.22,.08,1.04)
      post(iron,brass,x+side*1.12,y+1.18,z-2.37,.068,2.42)
    }
  }
  for(const [x,z] of [[10,34],[23,32],[-27,-19],[-19,-21],[26,-6],[26,-2]]){
    const y=height(x,z)
    solid(x+.28,z+.28,1.12,1.12)
    for(let j=0;j<3;j++){
      const px=x+.58*(j%2),pz=z+.61*Math.floor(j/2)
      post(iron,j%2?red:0x446468,px,y+.405,pz,.28,.93)
      for(const h of [.06,.28,.62,.87])post(iron,h===.62?ivory:ink,px,y+h,pz,.291,.043)
    }
  }
  // Open at both ends so the road still leads through the practice ring.
  const pad=new T.MeshStandardMaterial({roughness:.78})
  const rope=new T.CylinderGeometry(.026,.026,1,8)
  const mesh=new T.MeshStandardMaterial({roughness:.58})
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    const color=i===0?0x8b3125:i===5?0x205668:(j+i)%2?0x293a3e:0x2e4146
    box(pad,color,18.5+i,1.072,-6.5+j,.996,.083,.996)
  }
  const print=seal.clone()
  print.position.set(21,1.116,-4);print.scale.setScalar(.54);scene.add(print)
  for(const side of [-1,1]){
    const x=21+side*3.2,color=side===1?0x266782:0xb43726
    solid(x,-4,.28,5.94)
    for(const z of [-7,-1]){
      box(pad,color,x,2.14,z,.35,1.32,.36)
      for(const dy of [-.51,.51])box(pad,ivory,x,2.14+dy,z,.36,.061,.37)
      for(const dx of [.44,.95,1.46]){
        box(pad,ivory,x-side*dx,1.118,z+(z===-7?.17:-.17),.38,.006,.063)
      }
    }
    for(let i=0;i<4;i++){
      const level=1.61+i*.312
      for(let j=0;j<8;j++){
        const u=(j+.5)/8
        const drop=.093*sin(u*PI)
        part(rope,mesh,i===3||!i?color:ivory,x,level-drop,-7+6*u,1,.756,1,0,0,PI/2+.049*cos(u*PI))
      }
      for(const z of [-6.57,-1.43])box(iron,ink,x,level-.021,z,.077,.078,.4)
    }
    for(const z of [-6.01,-4,-1.99])box(pad,ivory,x,2.001,z,.07,.998,.078)
    for(let j=0;j<3;j++){
      const z=-6+j*2
      box(iron,ink,x,3.99,z,.28,.11,1.25)
      box(glow,0xffedca,x,3.925,z,.204,.023,1.16)
    }
  }
  for(const side of [-1,1]){
    const x=21+side*3.2
    post(iron,ink,x,2.66,-7, .095,3.69)
    box(iron,ink,x-side*1.6,4.32,-7,3.2,.16,.1)
    for(const z of [-1,-7]){
      for(let j=0;j<4;j++)post(iron,j%2?ink:brass,x,height(x,z)+.15+j*.13,z,.14,.135)
    }
  }
}
