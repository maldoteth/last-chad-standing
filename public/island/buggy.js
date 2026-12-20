import * as T from 'three'

// Built in metres, nose along +Z. One set of wheel parts is shared
// across both axles. Only the suspension links need new matrices.
export function duneBuggy(){
  const model=new T.Group(),wheels=[]
  const V=T.Vector3,up=new V(0,1,0),pose=new T.Object3D()
  const steel=new T.MeshStandardMaterial({metalness:.64,roughness:.39})
  const rubber=new T.MeshStandardMaterial({roughness:.92})
  const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,12)
  const iron=0x32353a,alloy=0x989994,bronze=0xad6841,black=0x17191c
  const frame=[],plates=[],rims=[],blocks=[],sleeves=[],driver=new T.Group()
  model.add(driver)
  function part(batch,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    pose.position.set(x,y,z)
    pose.rotation.set(rx,ry,rz)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    batch.push([pose.matrix.clone(),new T.Color(color)])
  }
  const axis=new V()
  function link(a,b,r){
    pose.position.lerpVectors(a,b,.5)
    axis.subVectors(b,a)
    pose.scale.set(r,axis.length(),r)
    pose.quaternion.setFromUnitVectors(up,axis.normalize())
    pose.updateMatrix()
    return pose.matrix
  }
  function bar(a,b,r=.028,color=iron,batch=frame){
    batch.push([link(new V(...a),new V(...b),r).clone(),new T.Color(color)])
  }
  function batch(parent,geometry,material,items){
    const mesh=new T.InstancedMesh(geometry,material,items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  function mesh(parent,geometry,material,x,y,z){
    const o=new T.Mesh(geometry,material)
    o.castShadow=o.receiveShadow=true
    o.position.set(x,y,z)
    parent.add(o)
    return o
  }
  const brake=new T.MeshStandardMaterial({color:0x9a1710,emissive:0xff1704})
  const lens=new T.BoxGeometry(.2,.064,.043)
  // Tubular chassis, paired roof hoops and triangulated rear stays.
  for(const s of [-1,1]){
    const hip=[s*.47,.39,-.54],rear=[s*.36,.54,-1.47]
    const shoulder=[s*.48,1.04,-.48],roof=[s*.38,1.59,-.34]
    const brow=[s*.35,1.55,.29],dash=[s*.46,.94,.71],nose=[s*.32,.56,1.49]
    bar(hip,rear,.04);bar(hip,nose,.042);bar(hip,shoulder,.036)
    bar(rear,shoulder);bar(shoulder,roof,.036);bar(roof,brow,.038)
    bar(brow,dash,.035);bar(dash,nose,.039);bar(dash,shoulder,.032)
    bar(hip,dash);bar(rear,roof,.032)
    bar(shoulder,[-s*.47,.39,-.54],.024,alloy)
    bar(roof,[-s*.35,1.55,.29],.019)
    bar(rear,[-s*.48,1.04,-.48],.022)
    part(plates,0x84462c,s*.448,.68,.03,.044,.39,1.16,.06)
    part(plates,bronze,s*.473,.81,.03,.009,.038,1.13,.06)
    part(plates,iron,s*.32,.77,-1.22,.25,.11,.14)
    mesh(model,lens,brake,s*.32,.77,-1.312)
    // Paired exhausts and short rear headers.
    bar([s*.22,.67,-.79],[s*.26,.61,-1.43],.069,alloy)
    bar([s*.26,.61,-1.43],[s*.26,.605,-1.47],.055,black)
    bar([s*.17,.73,-.84],[s*.265,.61,-.95],.044,bronze)
    bar([s*.17,.73,-.98],[s*.265,.61,-1.09],.044,bronze)
    // Harness straps and sleeves inside the cockpit.
    bar([s*.15,1.14,-.12],[s*.096,.77,.13],.036,bronze,sleeves)
    bar([s*.19,1.09,-.09],[s*.265,.92,.16],.074,black,sleeves)
    bar([s*.265,.92,.16],[s*.16,1.04,.39],.057,iron,sleeves)
  }
  for(const [x,y,z] of [[.36,.54,-1.47],[.48,1.04,-.48],[.38,1.59,-.34],
    [.35,1.55,.29],[.46,.94,.71],[.32,.56,1.49]])bar([-x,y,z],[x,y,z],.036)
  part(plates,black,0,.4,0,.82,.16,2.4)
  part(plates,iron,0,.58,-1.05,.48,.41,.62)
  for(let i=0;i<9;i++)part(plates,alloy,0,.8,-.81-.053*i,.46,.032,.021)
  part(plates,bronze,0,.76,1.08,.64,.065,.82,.42)
  part(plates,iron,0,.71,1.08,.69,.085,.86,.42)
  part(plates,black,0,.9,-.26,.55,.69,.15,-.14)
  const suit=new T.MeshStandardMaterial({roughness:.82,metalness:.04})
  const arms=batch(driver,tube,suit,sleeves)
  arms.instanceMatrix.setUsage(T.DynamicDrawUsage)
  arms.frustumCulled=false
  const torso=[]
  part(torso,iron,0,.91,-.028,.413,.48,.26,-.13)
  batch(driver,box,suit,torso)
  const dark=new T.MeshStandardMaterial({color:iron,metalness:.56,roughness:.46})
  const head=new T.Group()
  head.position.set(0,1.15,-.06)
  driver.add(head)
  const helmet=mesh(head,new T.SphereGeometry(.19,20,14),dark,0,.17,0)
  helmet.scale.set(.88,1,1.08)
  mesh(head,new T.SphereGeometry(.155,16,10),new T.MeshStandardMaterial({
    color:0x151d27,roughness:.12,metalness:.47
  }),0,.18,.119).scale.set(.98,.44,.7)
  const wheel=mesh(model,new T.TorusGeometry(.164,.019,8,24),dark,0,1.01,.398)
  wheel.rotation.x=-.31
  bar([0,1.01,.398],[0,.91,.72],.028)
  const spokes=[]
  bar([-.16,0,0],[.16,0,0],.016,alloy,spokes)
  bar([0,0,0],[0,-.16,0],.014,alloy,spokes)
  bar([0,0,-.026],[0,0,.02],.046,black,spokes)
  bar([0,.164,-.016],[0,.164,.016],.021,bronze,spokes)
  batch(wheel,tube,steel,spokes)
  const glove=new T.SphereGeometry(.059,12,8)
  const leather=new T.MeshStandardMaterial({color:0x372b24,roughness:.62})
  const hands=[-1,1].map(s=>mesh(driver,glove,leather,s*.16,1.04,.39))
  const shoulder=new V(),reach=new V(),elbow=new V()
  function steerDriver(steer,bank,dive){
    wheel.rotation.z=T.MathUtils.clamp(steer*2.35,-1.03,1.03)
    if(!driver.visible)return
    head.rotation.set(-dive*.68,-steer*.71,bank*.92,'YXZ')
    for(let i=0;i<2;i++){
      const s=i?1:-1,hand=hands[i]
      hand.position.set(s*.16,.036,0).applyQuaternion(wheel.quaternion).add(wheel.position)
      hand.quaternion.copy(wheel.quaternion)
      hand.scale.set(.85,1.18,.92)
      shoulder.set(s*.19,1.09,-.09)
      // Swing the elbow below the shoulder-to-grip line with fixed
      // upper arm and forearm lengths throughout the steering arc.
      reach.subVectors(hand.position,shoulder)
      const span=reach.length()
      reach.normalize()
      const along=(.30**2-.28**2+span*span)/(2*span)
      elbow.set(s*.46,-1,-.12).projectOnPlane(reach).normalize()
        .multiplyScalar(Math.sqrt(Math.max(0,.30**2-along*along)))
        .add(shoulder).addScaledVector(reach,along)
      arms.setMatrixAt(3*i+1,link(shoulder,elbow,.074))
      arms.setMatrixAt(3*i+2,link(elbow,hand.position,.057))
    }
    arms.instanceMatrix.needsUpdate=true
  }
  batch(model,tube,steel,frame)
  batch(model,box,steel,plates)

  // Stagger the two rows of tread. The tyre crown and both shoulders
  // share a rounded lathe profile around the axle.
  const profile=[[.21,-.153],[.32,-.17],[.377,-.142],[.405,-.094],
    [.405,.094],[.377,.142],[.32,.17],[.21,.153]]
  const tyre=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),40).rotateZ(Math.PI/2)
  const tread=new T.MeshStandardMaterial({color:0x252629,roughness:.89})
  for(const s of [-1,1]){
    for(let i=0;i<28;i++){
      const a=(i+s*.22)*Math.PI/14
      part(blocks,i%3?0x292a2b:0x262728,s*.078,.405*Math.cos(a),.405*Math.sin(a),
        .151,.048,.061,a,s*.29,0)
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      part(rims,alloy,s*.122,.131*Math.cos(a),.131*Math.sin(a),.057,.162,.043,a)
      part(rims,bronze,s*.162,.075*Math.cos(a),.075*Math.sin(a),.03,.024,.024,a)
    }
  }
  const ring=new T.TorusGeometry(.216,.021,8,32).rotateY(Math.PI/2)
  // Open the barrel behind the spokes. The recessed rotor turns
  // with the hub, leaving daylight around its outer edge.
  const rim=new T.CylinderGeometry(.217,.217,.263,32,1,true).rotateZ(Math.PI/2)
  const rotor=new T.CylinderGeometry(.145,.145,.018,28).rotateZ(Math.PI/2)
  const disc=new T.MeshStandardMaterial({color:0x64605a,metalness:.78,roughness:.36})
  const hub=new T.CylinderGeometry(.081,.081,.345,16).rotateZ(Math.PI/2)
  for(const z of [-1.06,1.06])for(const s of [-1,1]){
    const w=new T.Group()
    w.name=z>0?'front':'back'
    w.position.set(s*.86,.429,z)
    mesh(w,tyre,tread,0,0,0)
    mesh(w,rim,dark,0,0,0)
    mesh(w,rotor,disc,s*.071,0,0)
    mesh(w,ring,steel,s*.146,0,0)
    mesh(w,hub,dark,0,0,0)
    batch(w,box,rubber,blocks)
    batch(w,box,steel,rims)
    wheels.push(w)
    model.add(w)
  }
  const links=new T.InstancedMesh(tube,steel,24)
  links.instanceMatrix.setUsage(T.DynamicDrawUsage)
  links.boundingSphere=new T.Sphere(new V(0,.64,0),1.65)
  links.castShadow=links.receiveShadow=true
  model.add(links)
  // A single helix around each damper. Scale the pitch between the
  // spring seats while keeping the diameter constant through travel.
  const turns=[]
  for(let j=0;j<=84;j++){
    const u=j/84,angle=u*14*Math.PI
    turns.push(new V(.068*Math.cos(angle),.62*(u-.5),.068*Math.sin(angle)))
  }
  const coil=new T.TubeGeometry(new T.CatmullRomCurve3(turns),84,.011,5,false)
  coil.scale(1,1/.62,1)
  const springs=new T.InstancedMesh(coil,steel,4)
  springs.instanceMatrix.setUsage(T.DynamicDrawUsage)
  springs.castShadow=springs.receiveShadow=true
  springs.boundingSphere=links.boundingSphere.clone()
  for(let j=0;j<4;j++)springs.setColorAt(j,new T.Color(0xcf7134))
  model.add(springs)
  const upperSeat=new V(),lowerSeat=new V()
  const a=new V(),b=new V(),c=new V()
  for(let i=0;i<24;i++)links.setColorAt(i,new T.Color(i%6===5?bronze:i%6===4?alloy:iron))
  function suspension(braking,steer=0,bank=0,dive=0){
    steerDriver(steer,bank,dive)
    brake.emissiveIntensity=braking?3.5:.22
    let i=0
    for(const w of wheels){
      const {x,y,z}=w.position
      for(const lift of [-.066,.071])for(const offset of [-.245,.245]){
        a.set(x*.31,.47+lift,z+offset)
        b.set(x*.94,y+lift,z)
        links.setMatrixAt(i++,link(a,b,.021))
      }
      a.set(x*.49,.96,z*.57)
      b.set(x*.81,y,z)
      c.lerpVectors(a,b,.39/a.distanceTo(b))
      links.setMatrixAt(i++,link(a,b,.025))
      links.setMatrixAt(i++,link(a,c,.052))
      upperSeat.lerpVectors(a,b,.09)
      lowerSeat.lerpVectors(a,b,.86)
      springs.setMatrixAt(i/6-1,link(upperSeat,lowerSeat,1))
    }
    links.instanceMatrix.needsUpdate=true
    springs.instanceMatrix.needsUpdate=true
  }
  const cockpit={hip:new V(0,.668,.015),height:.842,pedal:new V(.136,.51,.698),
    grip:(side,p)=>p.set(side*.16,.036,0).applyQuaternion(wheel.quaternion).add(wheel.position)}
  return {model,wheels,suspension,driver,cockpit,sport:false}
}
