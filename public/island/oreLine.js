// World coordinates of the inclined conveyor at Lee's Park.
export const belt={x:-218,y:8.6,z:85.3,run:28,rise:11.3,speed:1.38}
export const beltLength=Math.hypot(belt.run,belt.rise)
export const parcels=Array.from({length:126},(_,i)=>({
  offset:(i*.618033989)%1,
  size:.11+.147*Math.sin(13*i+.5)**4,
  skew:Math.sin(i*7.13)
}))
export const lightCount=70
export const millDoor=-252.33
// Clear span between the shutter guides, including the projecting hood.
export const loadingLane=(x,z)=>x> -262&&x<millDoor+2.2&&Math.abs(z-92)<4.4
