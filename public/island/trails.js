import * as T from 'three'

// Control points are in island metres. Keep the approaches on the same
// centre lines as the gaps between the sheds, colonnades and footbridges.
const paths=[
  [[-36,5],[-36,-10],[-31,-10],[-30,-6]],
  [[-16,-10],[-25,-9],[-30,-6],[-30,1],[-32,4],[-37,4]],
  [[-30,-6],[-29,-12],[-27,-18]],
  [[-30,1],[-27,8],[-27,13],[-32,15],[-38,15],[-39,9],[-36,5],[-32,4]],
  [[-18,7],[-23,10],[-27,13],[-27,17],[-31,21],[-32,27],[-28,30],[-24,30],[-18,30],[-15,34],[-16,40]],
  [[-31,21],[-25,21],[-18,21],[-14,17]],
  [[-17,30],[-17,25],[-18,21]],
  [[-12,16],[-12,21],[-12,26],[-15,34]],
  [[-12,26],[-7,29],[1,32],[10,31],[16,30],[23,27],[30,26],[35,22],[34,17],[34,12],[30,9],[24,7],[19,7]],
  [[16,30],[16,35],[16,39]],
  [[30,9],[30,12.5]],[[30,24.5],[30,26]],
  [[30,9],[30,2],[27,-4],[27,-8],[30,-10],[34,-10],[34,-14],[34,-18],[31,-21],[26,-22],[20,-23.8],[13,-21],[7,-21]],
  [[21,-7],[22,-9],[27,-8]],
  [[13,-10],[13,-14],[13,-18],[13,-21],[10,-27],[6,-31],[-1,-32],[-8,-30],[-12,-30],[-16,-31]],
  [[-21,-25],[-21,-27.4],[-19.8,-29],[-16,-31]],
  [[-8,-30],[-4,-25],[0,-20]],
  [[-2,20],[-3,14],[-4,10],[-3,7]],
  [[3,-7],[4,-11],[2,-15],[0,-20]]
]

// Bake distance only near the splines. One texture sample can then drive
// the soil, ruts and shoulder breakup regardless of the number of paths.
export function trails(){
  const size=1024,scale=size/110
  const data=new Uint8Array(size*size*2)
  for(let i=0;i<data.length;i+=2)data[i]=255
  const range=2.4*scale
  for(const line of paths){
    const spline=new T.CatmullRomCurve3(line.map(([x,z])=>new T.Vector3(x,0,z)))
    const points=spline.getPoints((line.length-1)*9)
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      const x=(a.x+55)*scale-.5,z=(a.z+55)*scale-.5
      const dx=(b.x-a.x)*scale,dz=(b.z-a.z)*scale
      const extent=dx*dx+dz*dz
      if(extent<.0001)continue
      const maxX=Math.min(size-1,x+Math.max(dx,0)+range)
      const maxZ=Math.min(size-1,z+Math.max(dz,0)+range)
      for(let v=Math.max(0,Math.floor(z+Math.min(dz,0)-range));v<=maxZ;v++){
        for(let u=Math.max(0,Math.floor(x+Math.min(dx,0)-range));u<=maxX;u++){
          const t=T.MathUtils.clamp(((u-x)*dx+(v-z)*dz)/extent,0,1)
          const r=u-x-dx*t,s=v-z-dz*t
          const index=2*(v*size+u)
          data[index]=Math.min(data[index],Math.round(Math.sqrt(r*r+s*s)*255/range))
        }
      }
    }
  }
  // Store the sand caught around each root beside the trail distance.
  // The field is complete before the terrain's first texture upload.
  function root(x,z,radius){
    const cx=(x+55)*scale-.5,cz=(z+55)*scale-.5,r=radius*scale
    for(let v=Math.max(0,Math.ceil(cz-r));v<=Math.min(size-1,cz+r);v++){
      for(let u=Math.max(0,Math.ceil(cx-r));u<=Math.min(size-1,cx+r);u++){
        const falloff=1-((u-cx)**2+(v-cz)**2)/(r*r)
        if(falloff<=0)continue
        const cell=2*(v*size+u)+1
        data[cell]+=Math.round((255-data[cell])*.76*falloff*falloff)
      }
    }
  }
  const map=new T.DataTexture(data,size,size,T.RGFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  function distance(x,z){
    return (data[2*(Math.floor((z+55)*scale)*size+Math.floor((x+55)*scale))]??255)*2.4/255
  }
  return {map,distance,root}
}

export const spanZ=-14
export function catwalk(x,z){
  const u=(z-spanZ)/3.7
  if(Math.abs(x-34)>1.13||Math.abs(u)>1)return null
  return 1.19+.83*(1-u*u)
}

export function footbridge({box,post,wood,iron,solid,glow}){
  const timber=[0xb98c61,0xa67952,0xc89e72,0x956451,0x9b7253]
  const step=48.1/156,start=-115.05
  const deck=z=>catwalk(34,T.MathUtils.clamp(z/6.5,-17.7,-10.3))??1.19
  for(let i=0;i<156;i++){
    const z=start+(i+.5)*step,y=deck(z)
    const tilt=-Math.atan((deck(z+.14)-deck(z-.14))/.28)
    for(let j=0;j<3;j++){
      const x=218.2+j*2.8
      box(wood,timber[(i*13+j*7+Math.floor(i/5))%5],x,y-.073,z,2.791,.146,step-.012,0,0,tilt)
      if(i%3===0)for(const s of [-1,1])post(iron,0x4e4035,x+s*1.24,y+.003,z,.03,.014)
    }
    for(const side of [-1,1]){
      const x=221+side*4
      const sag=.17*Math.sin(Math.PI*(i+.5)/13)**2
      const angle=tilt+.17*Math.PI/(13*step)*Math.sin(2*Math.PI*(i+.5)/13)
      for(const h of [.53,1.04])box(wood,0xc5985e,x,y+h-sag,z,.056,.059,step+.019,0,0,angle)
      if(i%3===1)post(wood,0x856848,x,y+.52-.5*sag,z,.019,1.04-sag)
    }
  }
  for(const side of [-1,1]){
    const x=221+side*4,piles=[]
    for(let i=0;i<=12;i++){
      const z=start+i*step*13,y=deck(z)
      const gate=i===0||i===12
      const radius=gate?.226:.143
      post(wood,0x6f5136,x,y+(gate?.72:-.15),z,radius,gate?5.85:3.08)
      piles.push({x,z,radius})
      for(const h of [.26,1.04,1.19])post(iron,0x574539,x,y+h,z,gate?.25:.158,.093)
      for(let j=0;j<4;j++)post(wood,0xe4c492,x,y+.68+j*.066,z,gate?.258:.162,.059)
      if(i<12)for(const dx of [0,-2.59*side]){
        const length=step*13
        const h=deck(z+length)
        box(wood,0x554338,x+dx,(h+y)*.5-.28,z+length*.5,.34,.37,length+.016,0,0,-Math.atan((h-y)/length))
      }
      if(i%3===0){
        const h=y+(gate?2.57:1.72)
        box(iron,0x372e24,x+side*.177,h+.37,z,.76,.083,.14)
        post(iron,0x38312b,x,h-.19,z,.047,.93)
        post(glow,0xffb54a,x+side*.46,h+.061,z,.121,.4)
        for(const dy of [-.17,.29])post(iron,0x39332c,x+side*.46,h+dy,z,.153,.083)
      }
      if(gate){
        box(wood,0x50372a,221,4.53,z,9.22,.31,.41)
        box(wood,0x8a5d35,x-side*.73,3.66,z,2.04,.21,.23,0,-side*.79)
      }
    }
    solid(x,-91,.27,48.1,piles)
  }
}
