import * as T from 'three'
import {catchFirelight} from './ventLight.js'

// Bearing, wall height and catenary scale in chamber metres.
export const chainStations=[[-2.86,278,224],[2.54,237,196],[-.96,254,218],[1.14,292,231]]
export const socketHeight=104

// The chain lies in a vertical plane. Space the alternating eyes by
// length along the hanging curve, including on the steep wall climbs.
export function shelfChains(root,ledge,low){
  const iron=new T.MeshStandardMaterial({color:0x59433a,metalness:.57,roughness:.48})
  iron.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 ironSite=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 faceWorld=normal*mat3(viewMatrix);
      float heat=1.-smoothstep(65.,217.,ironSite.y);
      float scaleMark=.87+.13*sin(dot(ironSite,vec3(3.1,1.9,.94)));
      float underLight=clamp(.26-.74*faceWorld.y,0.,1.);
      totalEmissiveRadiance+=vec3(.82,.099,.009)*heat*scaleMark*underLight;
    `)
  }
  catchFirelight(iron)
  // Two round ends and straight flanks. Keep the rod section circular.
  const link=new T.TorusGeometry(1.32,.39,low?5:8,low?12:20,Math.PI*2)
  const p=link.attributes.position
  // Rotate by half a segment so the two straight runs straddle x=0.
  link.rotateZ(Math.PI/(low?12:20))
  for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+Math.sign(p.getX(i))*1.12)
  link.computeBoundingSphere()
  const eyes=[],anchors=[],piece=new T.Object3D()
  const {sinh,cosh,asinh,atan2,sin,cos}=Math
  for(const [angle,top,tension] of chainStations){
    const dx=sin(angle),dz=cos(angle)
    const start=ledge(angle)-5,run=350-start,base=socketHeight
    const origin=run/2-tension*asinh((top-base)/(2*tension*sinh(run/(2*tension))))
    const offset=tension*sinh(origin/tension)
    const floor=base-tension*cosh(origin/tension)
    const length=offset+tension*sinh((run-origin)/tension)
    // Neighbouring curved rods meet on their inside edges.
    const count=Math.ceil(length/(2*(1.12+1.32-.39)))
    for(let i=0;i<=count;i++){
      const s=i*length/count-offset
      const u=asinh(s/tension)
      const r=start+origin+tension*u
      piece.position.set(dx*r,floor+tension*cosh(u),dz*r)
      piece.rotation.set(0,angle-Math.PI/2,atan2(s,tension),'YZX')
      piece.rotateX((i%2)*Math.PI/2+.11*sin(i*.81+angle))
      piece.updateMatrix()
      eyes.push(piece.matrix.clone())
    }
    // A stepped iron socket beds the inner end below the walkable lip.
    for(const [depth,width,height] of [[0,6.8,20],[4,5.3,14],[7,3.8,9]]){
      piece.position.set(dx*(start+depth),base-1,dz*(start+depth))
      piece.rotation.set(0,angle,0)
      piece.scale.set(width,height,width)
      piece.updateMatrix()
      anchors.push(piece.matrix.clone())
    }
    piece.scale.setScalar(1)
  }
  function batch(geometry,material,rows){
    const mesh=new T.InstancedMesh(geometry,material,rows.length)
    rows.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    mesh.receiveShadow=true
    root.add(mesh)
    return mesh
  }
  const chain=batch(link,iron,eyes)
  const sockets=batch(new T.CylinderGeometry(.76,1,1,8),iron,anchors)
  return distance=>{chain.visible=sockets.visible=distance<(low?540:870)}
}
