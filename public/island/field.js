import {abutments,crossingHeight} from './crossings.js'
import {coastalGround,promenade,palmyLift} from './southern.js'
import {grade,road} from './west.js'
import * as T from 'three'
import {height,groundLevel,gallery,zones,bank as riverBank} from './world.js'
import {scale,bay,bayLevel,bridge,pier,spawn,region,hotelArcade,quaySlip,onSlip} from './scale.js'
import {profile} from './caldera.js'
import {outerHeight,causewayHeight,regions,summitZ} from './highlands.js'
import {reefHeight} from './headlands.js'
import {spanHeight} from './viaduct.js'
import {poolFloor,poolInset} from './pools.js'
import {duneRise} from './dunes.js'

const N=512,width=110*scale
const smooth=T.MathUtils.smoothstep
let samples
function relief(x,z){
  const a=x/scale,b=z/scale
  let h=groundLevel(a,b)
  // Replace the original bunker cut and volcanic mound. Their new
  // dimensions are independent of the atlas grid.
  if(Math.abs(a-30)<3.08&&Math.abs(b-18.5)<7.92)h=1.1
  if(Math.hypot(a-20,b+34)<14)h=Math.min(h,1.28)
  const r=Math.hypot(x,z)
  const undulation=2.8*Math.sin(.049*x)*Math.cos(z*.084)+1.31*Math.cos(x*.114+z*.082)
  const hills=Math.max(0,undulation+2.2)*smooth(r,21,54)*(1-smooth(r,201,259))
  const open=smooth(h,.53,1.08)*smooth(Math.abs(r-130),8,33)
  h+=open*hills
  // Keep the wet line, shallow water and road grades unchanged.
  if(h>.46&&r>263&&r<305)h+=duneRise(x,z)*smooth(h,.46,.91)
  // Local pads preserve the original scale of stair treads and doors.
  for(const [cx,cz,rx,rz,y] of pads){
    const d=Math.max(Math.abs(cx-x)-rx,Math.abs(cz-z)-rz)
    if(d<8)h=T.MathUtils.lerp(y,h,smooth(d,0,8))
  }
  if(z>16&&z<30&&Math.abs(x)<14){
    const inset=poolInset(x,z)
    if(inset>0)h=Math.min(h,poolFloor(inset))
  }
  // Cut the bed after grading paths so a flat pad cannot dam a bend.
  // Keep the banks at wading depth and continue below the sea at the mouth.
  if(b< -7&&b> -38.7&&a> -21&&a<51){
    const channel=riverBank(a,b)
    if(channel<1.46){
      const pool=1-smooth(Math.hypot(a+16,b+35),1.2,3.8)
      const reach=smooth(b,-38.7,-37.3)*(1-smooth(a,47,51))
      const cut=reach*(1-smooth(channel,.37,1.46))
      h=T.MathUtils.lerp(h,Math.min(h,-1.45-.95*pool-.26*smooth(a,36,43)),cut)
    }
  }
  // The abutments meet the planks without a bulge through the deck.
  if(Math.abs(x-221)<10&&Math.abs(z+91)<31){
    const dz=Math.abs(z+91)
    const deck=.87+.32*(dz/24.05)**2
    const bank=T.MathUtils.lerp(Math.min(h,deck-.24),1.165,smooth(dz,21,24))
    h=T.MathUtils.lerp(bank,h,smooth(Math.max(Math.abs(x-221)-4.42,dz-24.3),0,5.1))
  }
  // The pier crosses the tide line on the south side.
  if(Math.abs(x-104)<40&&z>256){
    const bank=Math.abs(x-104)+1.38*Math.cos(z*.54)+.73*Math.cos(x*.41)
    const basin=.68-2.3*smooth(z,256,262)
    h=T.MathUtils.lerp(Math.min(h,basin),h,smooth(bank,26,38))
  }
  h=abutments(x,z,h)
  const ground=profile(x,z,grade(x,z,coastalGround(x,z,h)))
  const bank=Math.max(Math.abs(x)-8,236-Math.abs(z),Math.abs(z)-315)
  if(bank>=10)return ground
  const channel=1.1-4.1*smooth(Math.abs(z),249,279)
  return T.MathUtils.lerp(channel,ground,smooth(bank,0,10))
}
const pads=[[-117,-201.5,7.8,6.3,.95],[0,0,38,36,1.1],[-156,173.5,9,5,1.96],[-214.5,76,7,5,1.03],
  [-234,-20,27,32,1.15],[-136.5,-124,24,27,1.03],[136.5,-26,26,34,1.1],
  [195,120.25,25,26,1.1],[104,254,10,4,.71],[-78,130,6,6,1.1]]

export function landscape(scene,sand){
  const g=new T.PlaneGeometry(width,width,N,N).rotateX(-Math.PI/2)
  samples=g.attributes.position
  // Only the lowest five metres matter for sand caught on shoreline
  // rocks. Keep the same vertex grid as the ground and collision mesh.
  const beach=new Uint8Array(samples.count)
  for(let i=0;i<samples.count;i++){
    const x=samples.getX(i),z=samples.getZ(i)
    samples.setY(i,relief(x,z))
    beach[i]=Math.round(T.MathUtils.clamp(samples.getY(i)+1,0,5)*51)
  }
  // Bake the exposed ridges and sheltered hollows into the existing
  // vertex colours. Sample the actual height field after grading roads.
  const tint=new T.BufferAttribute(new Float32Array(samples.count*3).fill(1),3)
  const stride=N+1
  for(let j=5;j<N-4;j++)for(let i=5;i<N-4;i++){
    const k=j*stride+i,y=samples.getY(k)
    if(y<-.45||y>15)continue
    const x=samples.getX(k),z=samples.getZ(k)
    if(Math.abs(x-130)<91&&Math.abs(z+221)<91)continue
    const hollow=(samples.getY(k-5)+samples.getY(k+5)+samples.getY(k-stride*5)+samples.getY(k+stride*5))*.25-y
    const water=smooth(hollow,-.37,.64)
    const grass=smooth(y,.44,1.27)
    const patch=Math.sin(.21*x+.106*z+1.6*Math.cos(z*.28))*.56+
      Math.cos(.39*z-.18*x+.77*Math.sin(.37*x))*.27+.17*Math.sin(.71*x-.47*z)
    const straw=grass*smooth(patch-.61*water,.03,.78)
    const occlusion=1-.26*smooth(hollow,.04,1.36)
    const light=occlusion*(.97+.106*patch)
    tint.setXYZ(k,light*(1+.26*straw-.18*grass*water),
      light*(1+.064*straw),light*(1-.23*straw+.053*water))
  }
  g.setAttribute('color',tint)
  sand.vertexColors=true
  g.computeVertexNormals()
  // Cull against both the camera and the moving sun's shadow volume.
  // Each tile shares the full-resolution positions, normals, UVs and
  // colours, including the border vertices used for collision sampling.
  const cells=64
  for(let row=0;row<N;row+=cells)for(let col=0;col<N;col+=cells){
    const tile=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(g.attributes))tile.setAttribute(name,attribute)
    const indices=new Uint32Array(cells*cells*6)
    let min=Infinity,max=-Infinity
    for(let j=0;j<=cells;j++){
      const start=(row+j)*stride+col
      for(let k=start;k<=start+cells;k++){
        const y=samples.getY(k)
        min=Math.min(min,y);max=Math.max(max,y)
      }
      if(j===cells)break
      const first=((row+j)*N+col)*6
      indices.set(g.index.array.subarray(first,first+cells*6),j*cells*6)
    }
    tile.setIndex(new T.BufferAttribute(indices,1))
    const a=row*stride+col,b=a+cells*(stride+1)
    tile.boundingBox=new T.Box3(
      new T.Vector3(samples.getX(a),min,samples.getZ(a)),
      new T.Vector3(samples.getX(b),max,samples.getZ(b)))
    tile.boundingSphere=tile.boundingBox.getBoundingSphere(new T.Sphere())
    const field=new T.Mesh(tile,sand)
    field.renderOrder=2
    field.receiveShadow=true;field.castShadow=true
    scene.add(field)
  }
  const bed=new T.DataTexture(beach,stride,stride,T.RedFormat)
  bed.magFilter=bed.minFilter=T.LinearFilter
  bed.needsUpdate=true
  return bed
}
export function earth(x,z){
  if(!samples)return groundLevel(x/scale,z/scale)
  const u=(x/width+.5)*N,v=(z/width+.5)*N
  const col=Math.floor(u),row=Math.floor(v),a=u-col,b=v-row
  if(col<0||row<0||col>=N||row>=N)return -2
  const i=row*(N+1)+col
  const right=samples.getY(i+1),below=samples.getY(i+N+1)
  if(a+b<=1)return samples.getY(i)*(1-a-b)+right*a+below*b
  return samples.getY(i+N+2)*(a+b-1)+right*(1-b)+below*(1-a)
}
let shoreFooting=null
export function setShoreFooting(sample){
  shoreFooting=sample
}
export function land(x,z){
  const y=terrainLevel(x,z)
  if(!shoreFooting)return y
  const r2=x*x+z*z
  return r2>245**2&&r2<375**2?shoreFooting(x,z,y):y
}
// A raised sole cannot be used as the baseline for the next step
// test or each probe would let the fighter climb a taller ledge.
export function terrainLevel(x,z){
  const span=spanHeight(x,z)
  if(span!==null)return span
  return groundBelowSpan(x,z)
}
export function riverUnderpass(x,z){
  return z< -50&&z> -205&&(crossingHeight(x,z)!==null||
    Math.abs(x-221)<4.2&&Math.abs(z+91)<24.05)
}
export function groundBelowSpan(x,z){
  if(hotelArcade(x,z))return 1.28
  if(z>14&&z<32&&Math.abs(x)<16){
    const bottom=poolFloor(poolInset(x,z))
    if(bottom!==null)return bottom
  }
  const radius=Math.hypot(x,z)
  if(radius>260){
    if(onSlip(x,z))return groundLevel(16,38)+.03-(z-quaySlip.z)*quaySlip.drop/quaySlip.run
    const crossing=causewayHeight(x,z)
    if(crossing!==null)return crossing
    const high=outerHeight(x,z)
    if(radius>925)return high
    if(radius>384)return Math.max(high,reefHeight(x,z))
    if(radius>278&&!pier(x,z)&&!bridge(x,z))return Math.max(high,reefHeight(x,z),earth(x,z))
  }
  const walk=promenade(x,z)
  if(walk!==null)return walk
  if(road(x,z))return 1.03
  if(bay(x,z))return bayLevel(z)
  const stone=bridge(x,z)
  if(stone!==null)return stone
  if(pier(x,z))return groundLevel(16,38)+.03
  const deck=gallery(x,z)
  if(deck!==null)return deck
  // Match the visible slab tops, including the rotated octagon at
  // Shiredean. A centimetre of buried footing hides the toe shadow.
  const ax=Math.abs(x),az=Math.abs(z)
  if(Math.max(ax,az,(ax+az)*Math.SQRT1_2)<=7.7*Math.cos(Math.PI/8))return 1.116
  const track=Math.abs(x-136.5),lane=Math.abs(z+26)
  if(track<=15.5&&lane<=26.5){
    if(Math.abs(track-10.4)<=5&&Math.abs(lane-15.35)<=6.85)return 1.135
    return 1.106
  }
  if(Math.abs(track-20.5)<=3.94&&lane<=32)return 1.119
  const apron=Math.abs(x-195),shaft=Math.abs(z-120.25)
  if(apron<=23.35&&shaft<=24.5&&(apron>=2.15||shaft>=6.655))return 1.105
  const a=x/scale,b=z/scale
  const crossing=crossingHeight(x,z)
  if(crossing!==null)return crossing
  if(Math.abs(x-221)<4.2&&Math.abs(z+91)<24.05)return height(a,b)
  return earth(x,z)
}
export function location(x,z){
  if(Math.hypot(x,z)>360){
    if(causewayHeight(x,z)!==null)return regions[1]
    if(Math.hypot(x,z-summitZ)<936)return regions[0]
    let place=regions[0],distance=Infinity
    for(let i=0;i<regions.length;i++){
      if(i===1)continue
      const entry=regions[i]
      const d=Math.hypot(x-entry[1],z-entry[2])
      if(d<distance){place=entry;distance=d}
    }
    return place
  }
  let best=Infinity,id=0
  zones.forEach(([,a,b],i)=>{
    const d=Math.hypot(x-a*scale,z-b*scale)
    if(d<best){best=d;id=i}
  })
  return zones[id]
}
export function placeDistrict(node,id){
  const p=node.position
  id??=region(p.x,p.z)
  if(id===2)p.y+=palmyLift
  const [x,z]=spawn(id,p.x,p.z)
  p.x=x;p.z=z
}
