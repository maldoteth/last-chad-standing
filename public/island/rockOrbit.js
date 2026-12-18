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
  return {index,room}
}
