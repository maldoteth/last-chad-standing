import {Box3,Mesh,Raycaster,Vector3} from 'three'

// Keep the camera in front of exposed rock without treating a low
// shelf as a wall. Index the existing instance transforms once.
export function rockOrbit(material){
  const cells=new Map(),cell=x=>Math.floor(x/24),key=(i,j)=>i*1024+j
  const ray=new Raycaster(),end=new Vector3(),target=new Mesh(undefined,material)
  const hits=[]
  function index(geometry,rows){
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    for(const [matrix] of rows){
      const box=new Box3().copy(geometry.boundingBox).applyMatrix4(matrix)
      const rock={box,geometry,matrix}
      // Include the full reach of a shoreline camera in each bin.
      for(let i=cell(box.min.x-8);i<=cell(box.max.x+8);i++){
        for(let j=cell(box.min.z-8);j<=cell(box.max.z+8);j++){
          const id=key(i,j)
          if(!cells.has(id))cells.set(id,[])
          cells.get(id).push(rock)
        }
      }
    }
  }
  function room(origin,direction,limit){
    const nearby=cells.get(key(cell(origin.x),cell(origin.z)))
    if(!nearby)return limit
    ray.set(origin,direction)
    ray.far=limit+.19
    for(const {box,geometry,matrix} of nearby){
      if(box.distanceToPoint(origin)>ray.far)continue
      if(!box.containsPoint(origin)&&(!ray.ray.intersectBox(box,end)||end.distanceTo(origin)>ray.far))continue
      target.geometry=geometry
      target.matrixWorld.copy(matrix)
      hits.length=0
      target.raycast(ray,hits)
      for(const hit of hits)ray.far=Math.min(ray.far,hit.distance)
    }
    return Math.max(0,ray.far-.19)
  }
  // Sample the top of the visible rock, including tilted shelves.
  // Reuse nearby foot probes through stance changes and short steps.
  // The cache belongs to this static coast, never to the moving camera.
  const tops=new Map(),down=new Vector3(0,-1,0),probe=new Vector3()
  function top(nearby,x,z){
    const i=Math.round(x*8),j=Math.round(z*8),id=i*65536+j
    const cached=tops.get(id)
    if(cached!==undefined)return cached
    x=i/8;z=j/8
    let y=-Infinity
    for(const {box,geometry,matrix} of nearby){
      if(x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z||box.max.y<=y)continue
      probe.set(x,box.max.y+.1,z)
      ray.set(probe,down)
      ray.far=probe.y-box.min.y+.1
      target.geometry=geometry
      target.matrixWorld.copy(matrix)
      hits.length=0
      target.raycast(ray,hits)
      for(const hit of hits)y=Math.max(y,hit.point.y)
    }
    if(tops.size>=16384)tops.clear()
    tops.set(id,y)
    return y
  }
  // Interpolate neighbouring probes for the ankle solver. Treat
  // empty samples as sand and exclude walls from the support plane.
  function footing(x,z,base){
    const nearby=cells.get(key(cell(x),cell(z)))
    if(!nearby)return base
    const u=Math.floor(x*8)/8,v=Math.floor(z*8)/8
    const a=8*(x-u),b=8*(z-v)
    const lift=(px,pz)=>{
      const rise=top(nearby,px,pz)-base
      return rise>0&&rise<=.29?rise:0
    }
    const near=lift(u,v)*(1-a)+lift(u+.125,v)*a
    const far=lift(u,v+.125)*(1-a)+lift(u+.125,v+.125)*a
    return base+near*(1-b)+far*b
  }
  function blocked(x,z,pad,ground){
    const nearby=cells.get(key(cell(x),cell(z)))
    if(!nearby)return false
    const shin=ground(x,z)+.29
    return top(nearby,x,z)>shin||top(nearby,x+pad,z)>shin||top(nearby,x-pad,z)>shin||
      top(nearby,x,z+pad)>shin||top(nearby,x,z-pad)>shin
  }
  function slide(p,x,z,ground){
    if(!cells.has(key(cell(p.x),cell(p.z))))return
    const distance=Math.hypot(p.x-x,p.z-z)
    if(distance<.00001)return
    // The closing fence has priority and can force a fighter inside
    // a shelf. Never pin that fighter there on the following tick.
    if(blocked(x,z,.34,ground))return
    // Include the lunge and the push from another fighter. Split long
    // knockbacks so the foot cannot skip a narrow corner of a ledge.
    const steps=Math.min(16,Math.ceil(distance/.18)),dx=(p.x-x)/steps,dz=(p.z-z)/steps
    for(let i=0;i<steps;i++){
      if(!blocked(x+dx,z+dz,.34,ground)){x+=dx;z+=dz}
      else if(dx&&!blocked(x+dx,z,.34,ground))x+=dx
      else if(dz&&!blocked(x,z+dz,.34,ground))z+=dz
      else break
    }
    p.x=x;p.z=z
  }
  return {index,room,blocked,slide,footing}
}
