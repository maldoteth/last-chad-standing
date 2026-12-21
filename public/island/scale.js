// Atlas coordinates describe geography. Fighters, buildings, stairs and
// props stay in metres while open country separates the district origins.
export const scale=6.5
export function hotelArcade(x,z){
  return z>=-30.2&&z<=-18.2&&Math.abs(Math.abs(x)-20)<=15.25
}
export const coast=3200,initialWall=3240,warning=90,closing=1080
export const anchors=[
  [0,0],[-16,40],[-24,27],[-33,12],[-36,-3],[-21,-18],
  [-16,-36],[20,-34],[34,-14],[21,-4],[30,18.5],[16,40]
]
export const shift=(i,x,z)=>[x+anchors[i][0]*(scale-1),z+anchors[i][1]*(scale-1)]
export const local=(i,x,z)=>[x-anchors[i][0]*(scale-1),z-anchors[i][1]*(scale-1)]
export const across=(x,z)=>[x*scale,z*scale]
export const spawn=(i,x,z)=>i===7?[130,-149]:i===8||i===6?across(x,z):shift(i,x,z)
export function region(x,z){
  if(z>31)return x>0?11:1
  if(x< -16&&z>19)return 2
  if(x< -27&&z>5)return 3
  if(x< -29&&z>=-10.5)return 4
  if(z< -9&&x< -11)return 5
  if(x>23&&z>7)return 10
  if(x>16&&z<2)return 9
  return 0
}
export const bay=(x,z)=>Math.abs(x-195)<1.54&&Math.abs(z-120.25)<6.15
export const bayLevel=z=>1.1-2.55*Math.min(1,Math.max(0,(6-Math.abs(z-120.25))/4.75))
export const garden=p=>Math.abs(p.x+234)<3.45&&Math.abs(p.z+23.5)<2.6
export const plant=p=>Math.abs(p.x+136.5)<2.12&&Math.abs(p.z+122.42)<3.4
export const pier=(x,z)=>Math.abs(x-104)<2.01&&z>=257.82&&z<268
// Metres from the outer edge of the last dry plank. The toe stays
// below swimming depth so crossing the end cannot lift the swimmer.
export const quaySlip={x:104,z:268,half:1.32,run:6.48,drop:2.29}
export const onSlip=(x,z)=>z>=quaySlip.z&&z<=quaySlip.z+quaySlip.run&&Math.abs(x-quaySlip.x)<=quaySlip.half
export const ridgeX=130,ridgeZ=-221
// The upper basalt shelf breaks along radial faults. Keep the bridge
// joint intact and use the exact polygon chord for footing at the edge.
export const shelfSegments=96
const step=2*Math.PI/shelfSegments
const shelfRadii=Array.from({length:shelfSegments},(_,i)=>{
  const a=i*step
  const spur=Math.max(0,Math.sin(3*a+.8)+.39*Math.sin(7*a-.7))
  const chip=.28*Math.cos(11*a)+.17*Math.sin(23*a)+.12*Math.cos(37*a)
  return 8.67+Math.min(1,Math.max(0,(.91-Math.cos(a))*6))*(1.16*spur+chip)
})
export function shelfRadius(angle){
  const t=(angle/step+shelfSegments)%shelfSegments
  const i=Math.floor(t),u=(t-i)*step
  const a=shelfRadii[i],b=shelfRadii[(i+1)%shelfSegments]
  return a*b*Math.sin(step)/(b*Math.sin(step-u)+a*Math.sin(u))
}
// Build the tread and its height sampler from the same radial grid.
// The outer ring follows the exact broken chord of the column wall.
function basaltFloor(radius,top,rings,rise){
  const positions=[0,top+.515*rise,0],indices=[]
  const at=(ring,i)=>ring===0?0:1+(ring-1)*shelfSegments+i%shelfSegments
  for(let k=1;k<=rings;k++)for(let i=0;i<shelfSegments;i++){
    const t=k/rings,r=t*radius*shelfRadii[i]/8.67
    const x=r*Math.sin(i*step),z=r*Math.cos(i*step)
    // Broad folds split into smaller tilted plates. Taper to zero at
    // the rim and before the straight bridge overlaps the shelf.
    const u=x*8.67/radius,v=z*8.67/radius
    const fold=Math.sin(1.29*u+.61*v+.48*Math.sin(v*1.9))
    const bed=Math.cos(1.13*v-.75*u)+.38*Math.sin(2.74*v+1.57*u)
    const split=Math.abs(Math.sin(2.2*u-.94*v+bed*.57))
    const edge=Math.min(1,(1-t)*7,Math.max(0,7.88-v))
      // Keep the bridge approach worn low. Ease back into the full
      // relief toward the centre and the shoulders of the shelf.
      const wear=Math.min(1,Math.max(0,(v-1.6)/2.8))*Math.min(1,Math.max(0,(2.75-Math.abs(u))/1.85))
      const lift=rise*edge*(1-.76*wear*wear*(3-2*wear))*(.5+.19*fold+.13*bed+.23*(split-.5))
    positions.push(x,top+lift,z)
    const a=at(k-1,i),b=at(k-1,i+1),c=at(k,i),d=at(k,i+1)
    if(k>1)indices.push(a,c,b)
    indices.push(b,c,d)
  }
  const vertices=new Float32Array(positions)
  const y=(k,i)=>vertices[3*at(k,i)+1]
  function height(x,z){
    const a=Math.atan2(x,z)
    const i=Math.floor((a/step+shelfSegments)%shelfSegments)
    const r=Math.hypot(x,z),limit=shelfRadius(a)*radius/8.67
    if(r>=limit)return top
    // Resolve the point in the two bounding ray directions. The weight
    // on the next ray decides which side of the diagonal contains it.
    const t=r/limit*rings,k=Math.min(rings-1,Math.floor(t)),f=t-k
    const nextRadius=shelfRadii[(i+1)%shelfSegments]*radius/8.67
    const along=r*rings*Math.sin(a-i*step)/(nextRadius*Math.sin(step))
    const diagonal=k*(1-f)
    if(k>0&&along<=diagonal){
      const b=along/k
      return y(k,i)*(1-f-b)+y(k,i+1)*b+y(k+1,i)*f
    }
    const d=(along-diagonal)/(k+1)
    return y(k,i+1)*(1-f)+y(k+1,i)*(f-d)+y(k+1,i+1)*d
  }
  return {vertices,indices,height}
}
export const craterFloor=basaltFloor(8.67,12,24,.168)
export const furnaceFloor=basaltFloor(32,121.04,38,.246)
export function bridge(x,z){
  const u=x-ridgeX,v=z-ridgeZ
  if(Math.abs(u)>11||v< -11||v>32)return null
  const radius=Math.hypot(u,v)
  if(radius<8||v>0&&Math.abs(u)<2.85||radius<=11&&radius<=shelfRadius(Math.atan2(u,v)))return craterFloor.height(u,v)
  return null
}
export function molten(x,z){
  const u=x-ridgeX,v=z-ridgeZ
  return u*u+v*v<27*27&&bridge(x,z)==null
}
