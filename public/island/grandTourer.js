import * as T from 'three'

// Load the alternate factory finishes from the same GLB. Keep the
// original clearcoat, metal flakes and upholstery texture transforms.
export async function tourerFinish(parser,finish){
  const overrides=new Map()
  await Promise.all(['Paint 1','Paint 2','Interior 3'].map(async part=>{
    const index=parser.json.materials.findIndex(m=>m.name===part+' '+finish)
    if(index<0)throw new Error('Missing '+part+' '+finish)
    overrides.set(part,await parser.getDependency('material',index))
  }))
  return overrides
}

// Car Concept, Eric Chadwick / Darmstadt Graphics Group GmbH, CC BY 4.0.
// The imported root converts Z-up to Y-up. Keep the body in its original
// frame and put the moving hubs in the garage's +Z forward convention.
export function grandTourer(model,name,finish=null){
  const scale=.9,tyreRadius=.384*scale
  const body=model.getObjectByName('BodyUnderside')
  if(!body)throw new Error('Missing GT chassis')
  body.position.z-=.248
  model.updateMatrixWorld(true)
  const wheels=[],calipers=[]
  for(const axle of ['Front','Rear'])for(const side of ['L','R']){
    const id='Wheel'+axle+side
    const assembly=model.getObjectByName(id)
    if(!assembly)throw new Error('Missing '+id)
    const pivot=new T.Group()
    pivot.name='wheel-'+(axle==='Front'?'front':'back')+'-'+(side==='L'?'left':'right')
    assembly.getWorldPosition(pivot.position)
    model.add(pivot)
    pivot.attach(assembly)
    // Both front wheels are presented at 30 degrees of lock. Remove
    // only that yaw, retaining the individual angular offsets of the rims.
    const axis=new T.Vector3(1,0,0).applyQuaternion(assembly.quaternion)
    assembly.rotateOnWorldAxis(new T.Vector3(0,1,0),Math.atan2(axis.z,axis.x))
    const pad=assembly.getObjectByName(id+'BrakePad')
    if(pad){
      const mount=new T.Group()
      pivot.add(mount)
      mount.attach(pad)
      calipers.push([pivot,mount])
    }
    wheels.push(pivot)
  }
  const column=body.getObjectByName('InteriorSteeringCylinder')
  const neutral=column?.quaternion.clone()
  const doors=['BodyDoorLColor1','BodyDoorRColor1'].map(id=>body.getObjectByName(id))
  const closed=doors.map(door=>door?.quaternion.clone())
  let brakeLight
  model.traverse(o=>{
    if(o.name==='InteriorSteeringEmblem'||o.name==='License_Plate'||o.name==='LicensePlate')o.visible=false
    if(!o.isMesh)return
    const mat=o.material
    if(finish){
      const part=/^(Paint [12]|Interior 3) (Carmine|Graphite|Pearl)$/.exec(mat.name)
      if(part)o.material=finish.get(part[1])
    }
    if(mat.name==='License')o.visible=false
    if(mat.name==='Brakelight'){
      brakeLight??=mat.clone()
      o.material=brakeLight
    }
    if(mat.name==='Glass'){
      // Avoid a second full-scene transmission render for parked cars.
      mat.transmission=0
      mat.transparent=true
      mat.opacity=.41
      mat.depthWrite=false
      mat.color.setHex(0x172531)
      mat.roughness=.13
      mat.side=T.FrontSide
    }
  })
  model.scale.setScalar(scale)
  let doorSide=0,age=1
  function open(side){
    if(!side)return
    doorSide=side>0?1:-1
    age=0
  }
  function animateDoor(dt){
    if(age>=1)return
    age=Math.min(1,age+dt/.61)
    const swing=T.MathUtils.smoothstep(age,0,.37)*(1-T.MathUtils.smoothstep(age,.41,1))
    doors.forEach((door,i)=>{
      if(!door)return
      door.quaternion.copy(closed[i])
      if(doorSide===(i?-1:1))door.rotateZ(-.86*doorSide*swing)
    })
  }
  function controls(braking,steer){
    for(const [pivot,mount] of calipers)mount.rotation.x=-pivot.userData.rollAngle
    if(brakeLight)brakeLight.emissiveIntensity=braking?5.8:.36
    if(column){
      column.quaternion.copy(neutral)
      column.rotateY(steer*3.1)
    }
  }
  // The GT has a central driving position. Transform both grips through
  // the inclined steering column and the imported Z-up body.
  const cockpit=column&&{hip:new T.Vector3(0,.347,.258),height:.712,pedal:new T.Vector3(.112,.21,.854),
    grip:(side,p)=>p.set(side*.142,.252,.029).applyQuaternion(column.quaternion)
      .add(column.position).applyQuaternion(body.quaternion).add(body.position)}
  return {model,name,wheels,sport:true,tyreRadius,track:.98*scale,controls,open,animateDoor,cockpit}
}
