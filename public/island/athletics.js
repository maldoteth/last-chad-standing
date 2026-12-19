import * as T from 'three'

// A repeating sail stretched between two cantilever ribs. The fabric
// sags between the seams and rises at the lip facing the ring.
function sailPanel(){
  const points=[],indices=[]
  for(let i=0;i<=8;i++)for(let j=0;j<=10;j++){
    const u=i/8,v=j/10
    const sag=Math.sin(Math.PI*v)*(.25+.19*Math.sin(Math.PI*u))
    points.push(6.7*u,.69*u-sag,3.4*v)
    if(i&&j){
      const n=points.length/3-1
      indices.push(n-12,n-11,n,n-12,n,n-1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function seatShell(){
  const profile=new T.Shape()
  profile.moveTo(-.25,.04)
  profile.quadraticCurveTo(-.27,.11,-.19,.1)
  profile.quadraticCurveTo(.18,.024,.195,.16)
  profile.lineTo(.234,.47)
  profile.quadraticCurveTo(.245,.52,.288,.485)
  profile.lineTo(.251,.1)
  profile.quadraticCurveTo(.24,-.05,-.25,.04)
  return new T.ExtrudeGeometry(profile,{depth:.53,steps:1,curveSegments:3,
    bevelSegments:1,bevelSize:.009,bevelThickness:.012}).translate(0,0,-.265)
}

// One flush practice mat between the racks. Lay the drill circles
// directly under the four suspension eyes, 2.82 m off centre.
function clubMat(){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=1024
  const ctx=sheet.getContext('2d')
  ctx.translate(512,512)
  ctx.scale(128,128)
  ctx.fillStyle='#283638'
  ctx.fillRect(-4,-4,8,8)
  function ring(x,z,r,width,color){
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.beginPath()
    ctx.arc(x,z,r,0,Math.PI*2)
    ctx.stroke()
  }
  const chalk='#eadcbe'
  for(let i=0;i<2;i++){
    const color=i?'#397696':'#b14533'
    ctx.fillStyle=color
    ctx.fillRect(-4,-4,.56,8)
    ctx.fillRect(-3.44,-4,3.44,.56)
    for(const z of [-1.6,1.6]){
      ring(-2.82,z,.99,.14,color)
      ring(-2.82,z,.89,.036,chalk)
      ring(-2.82,z,.21,.045,chalk)
    }
    ctx.fillStyle=chalk
    ctx.textAlign='center'
    ctx.font='italic 900 48px Arial'
    ctx.save()
    ctx.scale(1/128,1/128)
    ctx.fillText('RIPPED ROAD',0,398)
    ctx.restore()
    ctx.fillRect(-.14,1.61,.28,.09)
    ctx.rotate(Math.PI)
  }
  ring(0,0,1.4,.052,chalk)
  ring(0,0,1.28,.018,chalk)
  ring(0,0,.24,.055,'#e1a332')
  // Rub marks and panel seams are baked once into the mip chain.
  for(let i=1;i<=280;i++){
    const x=(i*.618034%1)*8-4,z=(i*.41367%1)*8-4
    ctx.beginPath()
    ctx.arc(x,z,.034+.093*(i*.791%1),i,i+.45+(i*.327%1)*1.5)
    ctx.strokeStyle='rgba(9,12,16,.14)'
    ctx.lineWidth=.016
    ctx.stroke()
  }
  ctx.fillStyle='rgba(8,16,19,.44)'
  for(let i=-3;i<=3;i++){
    ctx.fillRect(i-.004,-4,.008,8)
    ctx.fillRect(-4,i-.004,8,.008)
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshStandardMaterial({map,roughness:.83,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  mat.userData.castShadow=false
  return mat
}

export function athletics({box,part,post,solid,iron,cement,glow,wood,sign}){
  const red=0xb93929,blue=0x266782,ink=0x222d35,cream=0xffeed3,yellow=0xe6a337
  const rubber=new T.MeshStandardMaterial({roughness:.94})
  const disc=new T.CylinderGeometry(1,1,1,16)
  const housing=new T.CylinderGeometry(.358,.186,.39,16)
  const bezel=new T.CylinderGeometry(.366,.345,.087,16,1,true)
  const sail=sailPanel(),shell=seatShell()
  const canvas=new T.MeshStandardMaterial({roughness:.91,side:T.DoubleSide})
  // A service lane connects the north and south gates through the original ring.
  const x=136.5,z=-26
  box(cement,0xbaab95,x,1.016,z,31,.18,53)
  part(new T.PlaneGeometry(8,8).rotateX(-Math.PI/2),clubMat(),0xffffff,x,1.106,z,1,1,1)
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
    // Two banks of seats flank the central stair. Keep the existing
    // footprint so the end aisles and ring walk stay clear.
    const team=s>0?blue:red,turn=s>0?0:Math.PI
    for(let row=0;row<6;row++){
      const xx=x+s*(8.4+row*.96),y=1.41+row*.43
      box(wood,0xac7951,xx,y,z,.95,.16,13.6)
      box(iron,ink,xx-s*.43,y-.16,z,.09,.43,13.59)
      box(iron,ink,xx+s*.08,y+.205,z,.15,.25,13.45)
      for(const end of [-1,1]){
        for(let j=0;j<10;j++){
          const color=Math.abs(j-row-1)<=1?cream:team
          part(shell,rubber,color,xx,y+.318,z+end*(.91+j*.61),1,1,1,turn)
        }
        for(const offset of [2.4,6.45])
          box(iron,ink,xx,(1+y)*.5,z+end*offset,.14,y-1,.14)
        post(iron,ink,xx,y+.55,z+end*6.67,.038,1.08)
      }
      box(cement,0x776b59,xx+s*.24,y+.19,z,.48,.22,1.17)
      box(iron,yellow,xx+s*.022,y+.31,z,.042,.022,1.17)
    }
    for(let i=0;i<=4;i++){
      const seam=z-6.8+3.4*i
      const rear=x+s*13.39
      box(iron,ink,rear,5.04,seam,.174,3.31,.16)
      box(iron,ink,x+s*10.15,6.944,seam,6.79,.154,.122,0,-s*.1026)
      box(iron,ink,rear-s*1.14,6.11,seam,2.77,.12,.105,0,-s*.56)
      box(iron,cream,x+s*10.15,7.043,seam,6.81,.046,.16,0,-s*.1026)
      if(i<4)part(sail,canvas,i===1||i===2?cream:team,x+s*13.5,6.72,
        seam+(s>0?3.4:0),1,1,1,s>0?Math.PI:0)
    }
    for(const end of [-1,1]){
      box(iron,cream,x+s*10.8,3.575,z+end*6.67,5.66,.08,.08,0,s*.421)
      const face=x+s*13.3
      box(iron,team,face,5.39,z+end*3.4,.09,1.28,6.69)
      sign(end===s?'RIPPED ROAD':'ATHLETIC CLUB',face-s*.06,5.39,z+end*3.4,
        5.94,'#ffecba',-s*Math.PI/2)
    }
    box(iron,ink,x+s*6.8,7.065,z,.14,.23,13.78)
    box(glow,0xffdeb1,x+s*6.8,6.935,z,.09,.032,13.46)
    solid(x+s*10.8,z,5.8,13.6)
    for(const end of [-1,1]){
      const tx=x+s*14.5,tz=z+end*6.75
      post(iron,ink,tx,6.6,tz,.16,11.3)
      solid(tx,tz,.42,.42)
      // Open rack with two diagonal stays below the lamp banks.
      for(const side of [-1,1]){
        box(iron,ink,tx,11.79,tz+side*2.08,.14,1.09,.12)
        box(iron,ink,tx,10.75,tz+side*.88,.09,.09,2.14,0,0,-side*.59)
      }
      for(const j of [-1,1]){
        const y=12.18+j*.45
        box(iron,ink,tx,y-.39,tz,.17,.13,4.31)
        for(let i=-2;i<=2;i++){
          const dz=tz+i*.84
          const yaw=-s*Math.atan2(dz-z,Math.abs(tx-x))
          const pitch=Math.atan2(y-2.6,Math.hypot(tx-x,dz-z))-.085*j
          const tilt=s*(Math.PI/2+pitch)
          post(iron,ink,tx,y-.19,dz,.069,.38)
          // Local cylinder axis points from the socket toward the ring.
          const lamp=(geo,mat,tint,depth,r,h)=>part(geo,mat,tint,
            tx-s*depth*Math.cos(pitch)*Math.cos(yaw),y-depth*Math.sin(pitch),
            dz+s*depth*Math.cos(pitch)*Math.sin(yaw),r,h,r,yaw,tilt)
          lamp(housing,iron,0x455158,.14,1,1)
          lamp(bezel,iron,0xb6b8af,.359,1,1)
          lamp(disc,glow,j>0?0xfff5dc:0xffe6bd,.35,.313,.03)
        }
      }
    }
  }
  sign('RIPPED ROAD   /   ATHLETIC CLUB',x,6.97,z+25.32,9.59)
  sign('RIPPED ROAD   /   ATHLETIC CLUB',x,6.97,z-25.32,9.59,'#ffe3aa',Math.PI)
}
