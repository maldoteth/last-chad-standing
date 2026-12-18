import * as T from 'three'

// The two feeders join the outer circuit at the saddle and cape.
// Coordinates are metres, shared by the grading pass and the radar.
const routes=[
  [[0,-1010],[412,-1048],[786,-1238],[1047,-1614],[1360,-1820],[1638,-1742],[1905,-1570],
   [2100,-1160],[2470,-882],[2569,-480],[2821,-156],[2701,201],[2354,557],[2218,1084],
   [1859,1664],[1412,1847],[1150,2238],[716,2410],[426,2780],[104,2938],[-274,2825],
   [-673,2450],[-1147,2270],[-1382,1901],[-1742,1729],[-2018,1350],[-1990,952],
   [-2316,594],[-2441,148],[-2250,-312],[-2310,-780],[-2020,-1158],[-1855,-1614],
   [-1456,-1885],[-1169,-1744],[-928,-1312],[-517,-1054]],
  [[0,-300],[0,-422],[-106,-598],[-131,-743],[-37,-902],[0,-1010],[0,-1170],[0,-1330]],
  [[0,300],[0,427],[-86,642],[-122,890],[90,1270],[54,1580],[-176,1944],[-143,2236],[108,2610],[104,2938]]
]
const paths=routes.map((line,i)=>{
  const curve=new T.CatmullRomCurve3(line.map(([x,z])=>new T.Vector3(x,0,z)),i===0)
  return curve.getPoints(line.length*24)
})
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep
const lanes=new Map()
const cell=(i,j)=>i*1024+j
export function onRoad(x,z){
  const nearby=lanes.get(cell(Math.floor(x/32),Math.floor(z/32)))
  if(!nearby)return false
  return nearby.some(({a,dx,dz,len})=>{
    const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1)
    return (x-a.x-u*dx)**2+(z-a.z-u*dz)**2<81
  })
}

export function gradeRoads(mesh,heights,step,n,ground){
  const stride=n+1,coords=new Float32Array(4*heights.length)
  // A signed lateral coordinate gives crisp shoulders even when the
  // pavement is narrower than one terrain triangle.
  for(let i=0;i<heights.length;i++)coords[4*i+1]=coords[4*i+3]=-32768
  lanes.clear()
  const mainHeight=new Map()
  for(const [index,path] of paths.entries()){
    const nearest=new Map()
    const grades=path.map(p=>ground(p.x,p.z))
    // Cut through sharp knolls and fill dips over a rolling 160 m span.
    const deck=path.map((p,i)=>{
      let sum=0,total=0
      for(let j=-10;j<=10;j++){
        let k=i+j
        if(!index)k=(k+path.length-1)%(path.length-1)
        if(k<0||k>=path.length)continue
        const w=Math.max(0,1-p.distanceTo(path[k])/82)
        sum+=grades[k]*w;total+=w
      }
      return Math.max(.69,sum/total)
    })
    for(let pass=0;pass<2;pass++){
      for(let i=1;i<path.length;i++)deck[i]=Math.min(deck[i],deck[i-1]+.28*path[i].distanceTo(path[i-1]))
      if(!index)deck[0]=deck[deck.length-1]=Math.min(deck[0],deck[deck.length-1])
      for(let i=path.length-2;i>=0;i--)deck[i]=Math.min(deck[i],deck[i+1]+.28*path[i].distanceTo(path[i+1]))
    }
    let distance=0
    for(let k=1;k<path.length;k++){
      const a=path[k-1],b=path[k],dx=b.x-a.x,dz=b.z-a.z
      const len=dx*dx+dz*dz,span=Math.sqrt(len)
      if(span<.001)continue
      const segment={a,dx,dz,len}
      for(let i=Math.floor((Math.min(a.x,b.x)-10)/32);i<=Math.floor((Math.max(a.x,b.x)+10)/32);i++)
        for(let j=Math.floor((Math.min(a.z,b.z)-10)/32);j<=Math.floor((Math.max(a.z,b.z)+10)/32);j++){
          const id=cell(i,j)
          if(!lanes.has(id))lanes.set(id,[])
          lanes.get(id).push(segment)
        }
      const reach=96
      for(let i=Math.ceil((Math.min(a.x,b.x)-reach)/step);i<=Math.floor((Math.max(a.x,b.x)+reach)/step);i++)
        for(let j=Math.ceil((Math.min(a.z,b.z)-reach)/step);j<=Math.floor((Math.max(a.z,b.z)+reach)/step);j++){
          const id=i+n/2+(j+n/2)*stride
          const x=i*step-a.x,z=j*step-a.z
          const u=clamp((x*dx+z*dz)/len,0,1)
          const r2=(x-u*dx)**2+(z-u*dz)**2
          if(r2>reach*reach||r2>=(nearest.get(id)?.r2??Infinity))continue
          const along=distance+u*span
          const y=T.MathUtils.lerp(deck[k-1],deck[k],u)
          nearest.set(id,{r2,along,y,side:Math.sign(x*dz-z*dx)||1})
        }
      distance+=span
    }
    for(const [id,{r2,along,y,side}] of nearest){
      const offset=4*id+(index?2:0),r=Math.sqrt(r2)
      coords[offset]=side*r
      // Fade the last few metres into the existing rock and beach.
      coords[offset+1]=index&&(along===0||along===distance)?-32768:along
      const blend=1-smooth(r,19,91)
      const ends=index?smooth(along,0,62)*smooth(distance-along,0,80):1
      const junction=index?smooth(mainHeight.get(id)??100,21,89):1
      if(!index)mainHeight.set(id,r)
      heights[id]=T.MathUtils.lerp(heights[id],y,blend*ends*junction)
      mesh.attributes.position.setY(id,heights[id])
    }
  }
  mesh.setAttribute('roadCoord',new T.BufferAttribute(coords,4))
}

const radar=new Path2D()
for(const side of [-1,1]){
  radar.moveTo(0,side*246)
  radar.lineTo(0,side*300)
}
for(const path of paths){
  radar.moveTo(path[0].x,path[0].z)
  for(let i=4;i<path.length;i+=4)radar.lineTo(path[i].x,path[i].z)
}
export function drawRoads(ctx,scale){
  ctx.save()
  ctx.beginPath();ctx.arc(150,150,124,0,Math.PI*2);ctx.clip()
  ctx.translate(150,150);ctx.scale(scale,scale)
  ctx.strokeStyle='#253c35';ctx.lineWidth=3.5/scale;ctx.stroke(radar)
  ctx.strokeStyle='#dfc991';ctx.lineWidth=1.35/scale;ctx.stroke(radar)
  ctx.restore()
}
