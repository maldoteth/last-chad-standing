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
  const data=new Uint8Array(size*size).fill(255)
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
          const index=v*size+u
          data[index]=Math.min(data[index],Math.round(Math.sqrt(r*r+s*s)*255/range))
        }
      }
    }
  }
  const map=new T.DataTexture(data,size,size,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  function distance(x,z){
    return (data[Math.floor((z+55)*scale)*size+Math.floor((x+55)*scale)]??255)*2.4/255
  }
  return {map,distance}
}

export const spanZ=-14
export function catwalk(x,z){
  const u=(z-spanZ)/3.7
  if(Math.abs(x-34)>1.13||Math.abs(u)>1)return null
  return 1.19-.32*(1-u*u)
}

export function footbridge({box,post,wood,iron,solid}){
  const timber=[0xb98c61,0xa67952,0xc89e72,0x956451]
  for(let i=0;i<32;i++){
    const z=spanZ-3.7+(i+.5)*7.4/32,y=catwalk(34,z)
    const tilt=-Math.atan(.64*(z-spanZ)/(3.7*3.7))
    box(wood,timber[(i*13+Math.floor(i/5))%4],34,y-.066,z,2.21+.12*Math.sin(i*7.1),.131,.221,0,0,tilt)
    for(const side of [-1,1]){
      const x=34+side*1.055
      box(wood,0x554338,x,y-.21,z,.142,.214,.245,0,0,tilt)
      post(iron,0x514a3e,x,y+.009,z,.033,.023)
      const sag=.14*Math.sin(Math.PI*(i+.5)/8)**2
      const slope=.64*(z-spanZ)/(3.7*3.7)-.14*Math.PI/1.85*Math.sin(Math.PI*(i+.5)/4)
      for(const h of [.56,1.09]){
        box(wood,0xc5985e,x,y+h-sag,z,.056,.059,.264,0,0,-Math.atan(slope))
      }
      if(i%2===1)post(wood,0x856848,x,y+.53-.5*sag,z,.019,1.04-sag)
    }
  }
  for(const side of [-1,1]){
    const x=34+side*1.055
    for(let i=-2;i<=2;i++){
      const z=spanZ+i*1.85,y=catwalk(34,z)
      post(wood,0x6f5136,x,y-.13,z,.098,2.89)
      for(const h of [.26,1.04,1.19])post(iron,0xc18b42,x,y+h,z,.113,.085)
    }
    solid(x,spanZ,.12,7.33)
  }
}
