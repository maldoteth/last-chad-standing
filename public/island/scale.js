// Atlas coordinates describe geography. Fighters, buildings, stairs and
// props stay in metres while open country separates the district origins.
export const scale=6.5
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
export function bridge(x,z){
  const u=x-ridgeX,v=z-ridgeZ
  if(Math.abs(u)>11||v< -11||v>32)return null
  const radius=Math.hypot(u,v)
  if(radius<8||v>0&&Math.abs(u)<2.85||radius<=11&&radius<=shelfRadius(Math.atan2(u,v)))return 12
  return null
}
export function molten(x,z){
  const u=x-ridgeX,v=z-ridgeZ
  return u*u+v*v<27*27&&bridge(x,z)==null
}
