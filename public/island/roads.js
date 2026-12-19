import * as T from 'three'

// Both decks meet the feeders 26 m from their survey origin. Keep
// tyre wear, paint widths and the nine metre stripe cycle in metres.
export const laneFinish=`
  vec3 finishAsphalt(vec3 tar,float grit,float lateral,float travel,float footprint,float junction){
    float tracks=min(abs(lateral-1.11),abs(lateral-2.85));
    float tyre=1.-smoothstep(.06,.43,tracks);
    vec3 lane=tar*(.51+.27*grit-.09*tyre);
    float margin=1.-smoothstep(.05,.12+footprint*.43,abs(lateral-3.98));
    float dash=1.-smoothstep(1.52,1.71+footprint,abs(mod(travel,9.)-4.5));
    float centre=(1.-smoothstep(.06,.12+footprint*.44,lateral))*dash;
    float paint=smoothstep(.04,.31,grit+.38*tar.g)*junction;
    paint*=1.-smoothstep(.13,.96,footprint);
    lane=mix(lane,vec3(.69,.66,.54),.77*margin*paint);
    return mix(lane,vec3(.82,.51,.17),.83*centre*paint);
  }
`

// The two feeders join the outer circuit at the saddle and cape.
// Coordinates are metres, shared by the grading pass and the radar.
const routes=[
  [[0,-1010],[412,-1048],[786,-1238],[1047,-1614],[1360,-1820],[1638,-1742],[1905,-1570],
   [2100,-1160],[2470,-882],[2569,-480],[2821,-156],[2701,201],[2354,557],[2218,1084],
   [1859,1664],[1412,1847],[1150,2238],[716,2410],[426,2780],[104,2938],[-274,2825],
   [-673,2450],[-1147,2270],[-1382,1901],[-1742,1729],[-2018,1350],[-1990,952],
   [-2316,594],[-2441,148],[-2250,-312],[-2310,-780],[-2020,-1158],[-1855,-1614],
   [-1456,-1885],[-1169,-1744],[-928,-1312],[-517,-1054]],
  [[0,-300],[0,-422],[-106,-598],[-131,-743],[-37,-902],[0,-1010],[0,-1170],[0,-1330]],
  [[0,300],[0,427],[-86,642],[-122,890],[90,1270],[54,1580],[-176,1944],[-143,2236],[108,2610],[104,2938]]
]
const paths=routes.map((line,i)=>{
  const curve=new T.CatmullRomCurve3(line.map(([x,z])=>new T.Vector3(x,0,z)),i===0)
  const points=curve.getPoints(line.length*24)
  // Hold the deck centreline through the guardrails before the
  // shoulder bends inland. Keep the radar and terrain in step.
  if(i)for(const p of points)p.x*=T.MathUtils.smoothstep(Math.abs(p.z),385,444)
  return points
})
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep
const lanes=new Map()
const cell=(i,j)=>i*1024+j
const northLength=paths[1].reduce((length,p,i)=>i?length+p.distanceTo(paths[1][i-1]):0,0)
// The amber feeder runs monotonically north. Interpolate the same
// chords used by the pavement and radar, including the straight decks
// before the first bend and beyond the last asphalt marker.
export function northAxis(z){
  const path=paths[1]
  let a=0,b=path.length-1
  if(z>=path[a].z||z<=path[b].z)return 0
  while(b-a>1){
    const mid=(a+b)>>1
    if(path[mid].z>z)a=mid
    else b=mid
  }
  return T.MathUtils.lerp(path[a].x,path[b].x,(z-path[a].z)/(path[b].z-path[a].z))
}
// Pull beneath the transfer galleries. Leave both doors clear and
// room for the first exchange in front of the loading shutter.
export const foundryStop=-241
export function foundryGuide(p,angle,speed){
  if(p.x> -106||p.x<foundryStop-1||Math.abs(p.z-92)>4||speed<-.1)return null
  const lead=5.8+.54*Math.max(0,speed)
  const cross=92-p.z
  const forward=-lead*Math.sin(angle)-cross*Math.cos(angle)
  if(forward<.74*Math.hypot(lead,cross))return null
  const side=-lead*Math.cos(angle)+cross*Math.sin(angle)
  const curvature=2*side/(lead*lead+cross*cross)
  return {curvature,limit:Math.min(18,Math.sqrt(8/Math.max(.001,Math.abs(curvature)))),
    remaining:p.x-foundryStop}
}
export function furnaceGuide(p,angle,speed){
  if(p.z> -246||p.z< -2028||speed<-.1||Math.abs(p.x-northAxis(p.z))>5.5)return null
  const lead=5.8+.54*Math.max(0,speed)
  const dx=northAxis(p.z-lead)-p.x
  const forward=lead*Math.cos(angle)+dx*Math.sin(angle)
  if(forward<.57*Math.hypot(dx,lead))return null
  // Fit a turning circle through the look-ahead point. Return curvature
  // in inverse metres so steering still respects the car's speed limit.
  const side=dx*Math.cos(angle)-lead*Math.sin(angle)
  const curvature=2*side/(lead*lead+dx*dx)
  const ahead=northAxis(p.z-2*lead)-northAxis(p.z-lead)
  const bend=Math.abs(ahead-dx)/(lead*lead)
  const limit=Math.sqrt(8/Math.max(.001,bend,Math.abs(curvature)))
  return {curvature,limit}
}
// Use the very same chords as the asphalt, including across the seam
// at the north junction. A feeder crossing must never steal the route.
function circuitPoint(x,z){
  const nearby=lanes.get(cell(Math.floor(x/32),Math.floor(z/32)))
  let best=null,closest=5.5**2
  for(const segment of nearby??[]){
    const {a,dx,dz,len,ring}=segment
    if(ring==null)continue
    const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1)
    const px=a.x+u*dx,pz=a.z+u*dz
    const d=(px-x)**2+(pz-z)**2
    if(d>=closest)continue
    closest=d
    best={x:px,z:pz,segment}
  }
  return best
}
function aheadOnRing(point,metres,direction){
  const path=paths[0],count=path.length-1
  let {x,z}=point
  let i=point.segment.ring+(direction>0?1:0)
  for(let j=0;j<count;j++){
    const next=path[i],dx=next.x-x,dz=next.z-z
    const length=Math.hypot(dx,dz)
    if(length>=metres)return [x+dx*metres/length,z+dz*metres/length]
    metres-=length
    x=next.x;z=next.z
    i=(i+direction+count)%count
  }
  return [x,z]
}
export function circuitStart(x,z,accept){
  const point=circuitPoint(x,z)
  if(!point)return null
  // Follow the same west-to-east order as the coastal flight.
  for(const offset of [0,5,-5,12,-12,22,-22]){
    const spawn=offset?aheadOnRing(point,Math.abs(offset),Math.sign(offset)):[point.x,point.z]
    const start=offset?circuitPoint(...spawn):point
    if(!start)continue
    const aim=aheadOnRing(start,16,-1)
    if(!accept||accept(spawn,aim))return {spawn,aim}
  }
  return null
}
export function circuitGuide(p,angle,speed){
  if(speed<-.1)return null
  const point=circuitPoint(p.x,p.z)
  if(!point)return null
  const {dx,dz}=point.segment
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const direction=dx*sin-dz*cos>=0?1:-1
  const lead=5.8+.54*Math.max(0,speed)
  const [x,z]=aheadOnRing(point,lead,direction)
  const a=x-p.x,b=z-p.z
  if(a*sin-b*cos<.57*Math.hypot(a,b))return null
  const curvature=2*(a*cos+b*sin)/Math.max(.01,a*a+b*b)
  const [farX,farZ]=aheadOnRing(point,2*lead,direction)
  const bend=Math.hypot(farX-x-a,farZ-z-b)/(lead*lead)
  return {curvature,limit:Math.sqrt(8/Math.max(.001,bend,Math.abs(curvature)))}
}
export function gateDistance(x,z){
  if(z>=-300&&z<=-246&&Math.abs(x)<6)return northLength+300+z+81
  const nearby=lanes.get(cell(Math.floor(x/32),Math.floor(z/32)))
  let distance=null,closest=81
  for(const {a,dx,dz,len,north} of nearby??[]){
    if(north===null)continue
    const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1)
    const offset=(x-a.x-u*dx)**2+(z-a.z-u*dz)**2
    if(offset>=closest)continue
    closest=offset
    // The stone gate is 81 metres beyond the end of the asphalt.
    distance=northLength-north-u*Math.sqrt(len)+81
  }
  return distance
}
export function onRoad(x,z){
  const nearby=lanes.get(cell(Math.floor(x/32),Math.floor(z/32)))
  if(!nearby)return false
  return nearby.some(({a,dx,dz,len})=>{
    const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/len,0,1)
    return (x-a.x-u*dx)**2+(z-a.z-u*dz)**2<81
  })
}

export function gradeRoads(mesh,heights,step,n,ground){
  const stride=n+1,coords=new Float32Array(4*heights.length)
  // A signed lateral coordinate gives crisp shoulders even when the
  // pavement is narrower than one terrain triangle.
  for(let i=0;i<heights.length;i++)coords[4*i+1]=coords[4*i+3]=-32768
  lanes.clear()
  const mainHeight=new Map()
  for(const [index,path] of paths.entries()){
    const nearest=new Map()
    const grades=path.map(p=>ground(p.x,p.z))
    // Cut through sharp knolls and fill dips over a rolling 160 m span.
    const deck=path.map((p,i)=>{
      let sum=0,total=0
      for(let j=-10;j<=10;j++){
        let k=i+j
        if(!index)k=(k+path.length-1)%(path.length-1)
        if(k<0||k>=path.length)continue
        const w=Math.max(0,1-p.distanceTo(path[k])/82)
        sum+=grades[k]*w;total+=w
      }
      return Math.max(.69,sum/total)
    })
    for(let pass=0;pass<2;pass++){
      for(let i=1;i<path.length;i++)deck[i]=Math.min(deck[i],deck[i-1]+.28*path[i].distanceTo(path[i-1]))
      if(!index)deck[0]=deck[deck.length-1]=Math.min(deck[0],deck[deck.length-1])
      for(let i=path.length-2;i>=0;i--)deck[i]=Math.min(deck[i],deck[i+1]+.28*path[i].distanceTo(path[i+1]))
    }
    let distance=0
    for(let k=1;k<path.length;k++){
      const a=path[k-1],b=path[k],dx=b.x-a.x,dz=b.z-a.z
      const len=dx*dx+dz*dz,span=Math.sqrt(len)
      if(span<.001)continue
      const segment={a,dx,dz,len,north:index===1?distance:null,ring:index===0?k-1:null}
      for(let i=Math.floor((Math.min(a.x,b.x)-10)/32);i<=Math.floor((Math.max(a.x,b.x)+10)/32);i++)
        for(let j=Math.floor((Math.min(a.z,b.z)-10)/32);j<=Math.floor((Math.max(a.z,b.z)+10)/32);j++){
          const id=cell(i,j)
          if(!lanes.has(id))lanes.set(id,[])
          lanes.get(id).push(segment)
        }
      const reach=96
      for(let i=Math.ceil((Math.min(a.x,b.x)-reach)/step);i<=Math.floor((Math.max(a.x,b.x)+reach)/step);i++)
        for(let j=Math.ceil((Math.min(a.z,b.z)-reach)/step);j<=Math.floor((Math.max(a.z,b.z)+reach)/step);j++){
          const id=i+n/2+(j+n/2)*stride
          const x=i*step-a.x,z=j*step-a.z
          const u=clamp((x*dx+z*dz)/len,0,1)
          const r2=(x-u*dx)**2+(z-u*dz)**2
          if(r2>reach*reach||r2>=(nearest.get(id)?.r2??Infinity))continue
          const along=distance+u*span
          const y=T.MathUtils.lerp(deck[k-1],deck[k],u)
          nearest.set(id,{r2,along,y,side:Math.sign(x*dz-z*dx)||1})
        }
      distance+=span
    }
    for(const [id,{r2,along,y,side}] of nearest){
      const offset=4*id+(index?2:0),r=Math.sqrt(r2)
      coords[offset]=side*r
      // Fade the last few metres into the existing rock and beach.
      coords[offset+1]=index&&(along===0||along===distance)?-32768:along
      const blend=1-smooth(r,19,91)
      const ends=index?smooth(along,0,62)*smooth(distance-along,0,80):1
      const junction=index?smooth(mainHeight.get(id)??100,21,89):1
      if(!index)mainHeight.set(id,r)
      heights[id]=T.MathUtils.lerp(heights[id],y,blend*ends*junction)
      mesh.attributes.position.setY(id,heights[id])
    }
  }
  mesh.setAttribute('roadCoord',new T.BufferAttribute(coords,4))
}

const radar=new Path2D()
const highway=new Path2D(),furnaceRoad=new Path2D()
for(const [i,path] of paths.entries()){
  const line=i===1?furnaceRoad:highway
  if(i)line.moveTo(0,i===1?-246:246)
  else line.moveTo(path[0].x,path[0].z)
  for(const p of path)line.lineTo(p.x,p.z)
}
furnaceRoad.lineTo(0,-2028)
export function drivingRoads(ctx,scale){
  ctx.lineJoin='round'
  ctx.lineCap='round'
  for(const [path,color] of [[highway,'#e1d6b3'],[furnaceRoad,'#ffb554']]){
    ctx.strokeStyle='#1b2527'
    ctx.lineWidth=9+5/scale
    ctx.stroke(path)
    ctx.strokeStyle=color
    ctx.lineWidth=9
    ctx.stroke(path)
  }
}
for(const side of [-1,1]){
  radar.moveTo(0,side*246)
  radar.lineTo(0,side*300)
}
for(const path of paths){
  radar.moveTo(path[0].x,path[0].z)
  for(let i=4;i<path.length;i+=4)radar.lineTo(path[i].x,path[i].z)
}
export function drawRoads(ctx,scale){
  ctx.save()
  ctx.beginPath();ctx.arc(150,150,124,0,Math.PI*2);ctx.clip()
  ctx.translate(150,150);ctx.scale(scale,scale)
  ctx.strokeStyle='#253c35';ctx.lineWidth=3.5/scale;ctx.stroke(radar)
  ctx.strokeStyle='#dfc991';ctx.lineWidth=1.35/scale;ctx.stroke(radar)
  ctx.restore()
}

// Mount the signs on the graded surface, using the same centre lines
// as the radar. Text on the reverse faces traffic in the other lane.
export function roadside(scene,blocks,ground,regions){
  const steel=new T.MeshStandardMaterial({color:0x555d59,metalness:.48,roughness:.62})
  const concrete=new T.MeshStandardMaterial({color:0x918879,roughness:.96})
  const cube=new T.BoxGeometry()
  const faces=new Map(),boards=[]
  function face(title,caption){
    const key=title+caption
    if(faces.has(key))return faces.get(key)
    const sheet=document.createElement('canvas')
    sheet.width=512;sheet.height=128
    const c=sheet.getContext('2d')
    c.fillStyle='#153735';c.fillRect(0,0,512,128)
    c.strokeStyle='#e6e1bf';c.lineWidth=4;c.strokeRect(7,7,498,114)
    c.fillStyle='#efb254';c.fillRect(16,16,8,96)
    c.font='bold 22px sans-serif'
    c.fillText(caption,41,43,439)
    c.fillStyle='#fff9dc';c.font='bold 55px sans-serif'
    c.fillText(title.toUpperCase(),38,101,449)
    // Worn enamel and exposed fasteners.
    for(let i=1;i<=560;i++){
      c.fillStyle=i%2?'#191c193d':'#fffde222'
      c.fillRect(i*139%512,i*i*31%127,1+i%4,1)
    }
    for(const x of [30,494])for(const y of [16,112]){
      c.fillStyle='#899491';c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fill()
    }
    const map=new T.CanvasTexture(sheet)
    map.colorSpace=T.SRGBColorSpace
    const enamel=new T.MeshStandardMaterial({map,roughness:.49,emissiveMap:map,emissive:0x636363})
    faces.set(key,enamel)
    return enamel
  }
  const panel=new T.PlaneGeometry(4.16,1.04)
  function board(path,index,name,back=null){
    const p=path[index],v=path[index+1].clone().sub(path[index-1]).normalize()
    const x=p.x-v.z*6.92,z=p.z+v.x*6.92
    const group=new T.Group()
    group.position.set(x,ground(x,z),z)
    group.rotation.y=Math.atan2(-v.x,-v.z)
    blocks.push({x,z,w:.245,d:.245,metric:true})
    function beam(mat,y,depth,w,h,d){
      const o=new T.Mesh(cube,mat)
      o.position.set(0,y,depth);o.scale.set(w,h,d)
      o.castShadow=o.receiveShadow=true
      group.add(o)
    }
    beam(concrete,.14,0,.49,.79,.49)
    beam(steel,1.84,0,.16,3.54,.18)
    beam(steel,3.19,0,4.24,1.12,.21)
    for(const y of [2.64,3.74])beam(steel,y,0,4.29,.061,.32)
    for(const side of [-1,1]){
      const label=side<0&&back?back:name
      const plate=new T.Mesh(panel,face(label,back?'AHEAD   /   ISLAND ROAD':'OUTER CIRCUIT'))
      plate.rotation.y=side<0?Math.PI:0
      plate.position.set(0,3.19,side*.11)
      plate.receiveShadow=true
      group.add(plate)
    }
    scene.add(group);boards.push(group)
  }
  const [loop,north,south]=paths
  for(const [name,x,z] of regions.slice(2)){
    let nearest=1
    for(let i=2;i<loop.length-1;i++){
      if(Math.hypot(loop[i].x-x,loop[i].z-z)<Math.hypot(loop[nearest].x-x,loop[nearest].z-z))nearest=i
    }
    // Leave the Cape junction clear of the incoming feeder.
    board(loop,Math.max(1,nearest-2),name)
  }
  for(const index of [21,106,166])board(north,index,regions[0][0],'Central Island')
  for(const index of [22,102,187])board(south,index,'South Cape','Central Island')

  // Flexible shoulder blades are batched by location. Follow the
  // curve at fixed metre intervals independent of spline sampling.
  const cells=new Map(),obj=new T.Object3D()
  for(const path of paths){
    let next=19
    for(let i=1;i<path.length;i++){
      const a=path[i-1],v=path[i].clone().sub(a),length=v.length()
      if(length<.001)continue
      v.normalize()
      for(;next<length;next+=38){
        const p=a.clone().addScaledVector(v,next)
        if(Math.hypot(p.x,p.z)<386||Math.hypot(p.x,p.z+1010)<24||Math.hypot(p.x-104,p.z-2938)<34)continue
        for(const side of [-1,1]){
          const x=p.x+side*v.z*5.52,z=p.z-side*v.x*5.52
          if(boards.some(b=>Math.hypot(b.position.x-x,b.position.z-z)<3))continue
          const key=Math.floor(x/320)+','+Math.floor(z/320)
          if(!cells.has(key))cells.set(key,[])
          const rows=cells.get(key),y=ground(x,z)
          obj.rotation.set(0,Math.atan2(v.x,v.z),.036*side,'YXZ')
          for(const [lift,w,h,d,color] of [[.36,.127,1.26,.072,0xb6b298],[.804,.14,.27,.09,0x29302d],[.84,.104,.09,.11,0xffac32]]){
            obj.position.set(x,y+lift,z)
            obj.scale.set(w,h,d);obj.updateMatrix()
            rows.push([obj.matrix.clone(),new T.Color(color).multiplyScalar(color===0xffac32?2.3:1)])
          }
        }
      }
      next-=length
    }
  }
  const paint=new T.MeshStandardMaterial({roughness:.73}),markers=[]
  for(const rows of cells.values()){
    const mesh=new T.InstancedMesh(cube,paint,rows.length)
    rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.computeBoundingSphere()
    mesh.receiveShadow=true
    scene.add(mesh);markers.push(mesh)
  }
  return eye=>{
    for(const b of boards)b.visible=b.position.distanceToSquared(eye)<380**2
    for(const m of markers)m.visible=m.boundingSphere.distanceToPoint(eye)<310
  }
}
