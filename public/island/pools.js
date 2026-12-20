// Signed distance inside either Shiredean pool, in metres.
export const poolInset=(x,z)=>Math.min(4-Math.abs(Math.abs(x)-10),7-Math.abs(z-23))
export const poolLevel=1.51
export function poolFloor(inset){
  if(inset< -1.12)return null
  if(inset< -.78)return 1.296
  if(inset< -.44)return 1.492
  if(inset< .075)return 1.688
  // The submerged ledges descend into a level swimming lane.
  return Math.max(.09,1.51-(inset-.075)*1.02)
}
