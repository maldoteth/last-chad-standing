// Use the nearest point on a wall or parked chassis. Coordinates are
// relative to the box centre in its own axes. A query needs no vector.
export function boxContact(x,z,w,d,r,out){
  const u=Math.abs(x)-w
  if(u>=r)return false
  const v=Math.abs(z)-d
  if(v>=r)return false
  const sx=x<0?-1:1,sz=z<0?-1:1
  if(u>0&&v>0){
    const squared=u*u+v*v
    if(squared>=r*r)return false
    if(out){
      const length=Math.sqrt(squared)
      out.x=sx*u/length
      out.z=sz*v/length
      out.depth=r-length
    }
  }else if(out){
    // Inside the footprint use the shortest route back to a face.
    out.x=u>v?sx:0
    out.z=u>v?0:sz
    out.depth=r-Math.max(u,v)
  }
  return true
}
