import {earth} from './field.js'
import {islandAsset} from './islandAsset.js'
import {scale,shift,region} from './scale.js'
import * as T from 'three'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {groundLevel} from './world.js'

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const {sin,cos,PI}=Math
export async function scenery(scene,blocks,low){
  const tasks=[]
  function place(name,entries,obstacle,tint){
    const obj=new T.Object3D()
    const matrices=entries.map(([x,z,ry,size=1,dy=0,stretch=1,tilt=0])=>{
      const cargo=name==='wooden_crate_01'||name==='barrel_03'
      const [px,pz]=cargo?shift(region(x,z),x,z):[x*scale,z*scale]
      obj.position.set(px,earth(px,pz)+dy,pz)
      obj.rotation.set(tilt,ry,0,'YXZ')
      if(name==='sand_rocks_small_01'){
        // The scan has a flat sand bed. Fit that plane to the local
        // bank before rotating it onto the terrain.
        const normal=new T.Vector3(groundLevel(x-.84,z)-groundLevel(x+.84,z),
          1.68,groundLevel(x,z-.84)-groundLevel(x,z+.84)).normalize()
        obj.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal))
      }
      obj.scale.set(size,size*stretch,size)
      obj.updateMatrix()
      return obj.matrix.clone()
    })
    tasks.push(islandAsset(loader,'/island/scenery/'+name+'.glb').then(({scene:root})=>{
      root.updateMatrixWorld(true)
      root.traverse(o=>{
        if(!o.isMesh)return
        // A single island-wide bound submits every boulder to both
        // the light and the camera even when only one beach is visible.
        const groups=new Map()
        entries.forEach(([x,z],i)=>{
          const key=Math.floor(x/16)+','+Math.floor(z/16)
          if(!groups.has(key))groups.set(key,[])
          groups.get(key).push(i)
        })
        for(const ids of groups.values()){
          const batch=new T.InstancedMesh(o.geometry,o.material,ids.length)
          ids.forEach((id,i)=>{
            if(tint)batch.setColorAt(i,new T.Color(tint[id%tint.length]))
            batch.setMatrixAt(i,matrices[id].clone().multiply(o.matrixWorld))
          })
          batch.castShadow=!!obstacle||!low
          batch.receiveShadow=true
          batch.computeBoundingSphere()
          scene.add(batch)
        }
      })
      if(obstacle)for(const [x,z,ry,size=1,dy=0] of entries){
        if(dy>.16)continue
        const [w,d]=obstacle
        blocks.push({x,z,loose:true,area:name==='wooden_crate_01'||name==='barrel_03'?region(x,z):null,w:size*(Math.abs(w*cos(ry))+Math.abs(d*sin(ry))),
          d:size*(Math.abs(w*sin(ry))+Math.abs(d*cos(ry)))})
      }
    }).catch(e=>console.warn('Scenery unavailable',name,e.message)))
  }
  place('dead_tree_trunk_02',[
    [-15.6,16.7,.48,.79,-.09],[-8.2,22,1.26,.65,-.14],
    [31,-18.6,.52,.81,-.09],[36.3,-12.6,1.37,.87,-.16],
    [-12.9,-34,.7,.65,-.14],[-19.8,-32,1.32,.72,-.14]
  ],[1.54,.27])
  place('concrete_road_barrier_02',[
    [-24,-12.73,.06,1.15],[-26,-12.7,-.16],[-18,-12.7,-.27],
    [26.8,11.45,.31,1.16,-.095],[37,11.6,-.32,1.12,-.09],
    [10.26,31.8,.08,1.1],[22.43,31.68,-.12],[25.8,-.92,1.48,1,-.13]
  ],[.75,.2])
  const crates=[],drums=[]
  for(const [x,z,a] of [[13.86,33.11,1.53],[18.95,31.67,.15],[-23.1,-17.3,1.57],[-18.98,-20.37,-.1],
    [-38.2,13.9,.16],[-29.26,13.27,-.22],[-39.6,-5.17,.15],[-32.6,-4.9,-.32]]){
    crates.push([x,z,a,1.36],[x,z,a+.12,1.3,.45],[x+.63*sin(a),z+.63*cos(a),a-.04,1.32])
    drums.push([x+1.07*cos(a),z-1.07*sin(a),a,1.03])
  }
  place('wooden_crate_01',crates,[.53,.44])
  place('barrel_03',drums,[.29,.29])
  // Stagger the outcrops along the contour and leave an open
  // ascent on the south side. Large pieces share collision bounds.
  const basalt=[]
  for(let i=0;i<48;i++){
    const a=i*2.4,r=3.72+(i%7)*1.01,x=20+sin(a)*r,z=-34+cos(a)*r
    if(r<4.52||Math.abs(x-20)<2.52&&z> -34||Math.hypot(x,z)>45.2)continue
    const size=1.07+.38*(i%4)
    basalt.push([x,z,a+.4*sin(i),size,-size*.31,.92+.26*cos(i*1.37),.39])
  }
  place('boulder_01',basalt,[.48,.56],[0x998d85,0x726e72,0x897d79,0xaba299])
  const shelves=[]
  for(const [x,z,angle,scale] of [[-21,-35,1.15,.76],[-11.5,-35,1.96,.66],[-38,16,.24,.75],
    [-29,32,.83,.69],[-5,43,1.37,.71],[26,34,2.48,.81],[41,8,.32,.76],[40,-10,-.32,.72]]){
    shelves.push([x,z,angle,scale,-.38*scale,1.03])
  }
  place('coast_land_rocks_02',shelves,null,[0xcebca2,0xb3b3a1])
  const rubble=[]
  for(const [x,z] of [[-19,40],[-12,41],[-23,36],[-30,29],[-40,6],[-38,-12],[-18,-34],[-14,-33],
    [10,38],[24,34],[26,25],[38,18],[41,-8],[33,-23],[-6,8],[6,-8]]){
    rubble.push([x,z,x+z,.62+.19*sin(x),-.065])
  }
  place('sand_rocks_small_01',low?rubble.filter((_,i)=>i%2===0):rubble)
  await Promise.all(tasks)
}
