// Signed distance inside either Shiredean pool, in metres.
export const poolInset=(x,z)=>Math.min(4-Math.abs(Math.abs(x)-10),7-Math.abs(z-23))
export const poolLevel=1.51
export const basinSlope=1.02,basinBottom=.09,waterEdge=.075
export function poolFloor(inset){
  if(inset< -1.12)return null
  if(inset< -.78)return 1.296
  if(inset< -.44)return 1.492
  if(inset<waterEdge)return 1.688
  // The submerged ledges descend into a level swimming lane.
  return Math.max(basinBottom,poolLevel-(inset-waterEdge)*basinSlope)
}
