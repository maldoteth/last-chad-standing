import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {islandAsset} from './islandAsset.js'
import {duneBuggy} from './buggy.js'
import {grandTourer,tourerFinish} from './grandTourer.js'
import {catchFirelight} from './ventLight.js'
import {land} from './field.js'
import {poolInset} from './pools.js'
import {coast,molten,bay,hotelArcade} from './scale.js'
import {inLake,summitZ,crownPitch} from './highlands.js'
import {furnaceGuide,northAxis,circuitGuide,foundryGuide,foundryStop} from './roads.js'
import {bridgeCeiling} from './viaduct.js'
import {loadingLane} from './oreLine.js'
import {valleyCeiling} from './valley.js'
import {pressCeiling} from './west.js'
import {boxContact} from './boxContact.js'
import {wheelDust,tyreSurface,hardSurface} from './wheelDust.js'

const {sin,cos,hypot,abs,exp}=Math
const {clamp,lerp}=T.MathUtils
// Kenney Car Kit 3.1 (CC0). Keep the four independent wheel pivots.
// The rear spare on the SUV belongs to the body, not the rear axle.
export function garage(scene,free,normals,onLoad=()=>{},onJoint=()=>{}){
  const loader=new GLTFLoader(),cars=new Map(),pending=new Map()
  const chassis=new T.Group(),probe=new T.Vector3()
  scene.add(chassis)
  let car=null,speed=0,angle=0,steer=0,boom=6,braking=false
  let orbit=0,elevation=0,hold=0,follow=0,grade=0,reveal=0,truss=0,bend=0
  let approach=0,pickup=null
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let dust=null
  let loadFactor=0,guide=false
  let rearSlip=0,scrubLeft=0,scrubRight=0
  let roadPitch=0
  const fleet=[]
  const namesByType={'hatchback-sports':'sports hatch','sedan-sports':'sports sedan','island-gt':'Island GT','parked-gt':'Island GT',
    'gt-pearl':'Pearl GT','gt-graphite':'Graphite GT','suv-luxury':'luxury SUV',suv:'SUV'}
  const roadside=['parked-gt','gt-pearl','gt-graphite']
  function closestParking(p,range,sport=false){
    let best=range*range,match=null
    for(const entry of fleet){
      if(sport==='buggy'?!entry.vehicle.suspension:sport&&!entry.vehicle.sport)continue
      const d=p.distanceToSquared(entry.group.position)
      if(d<best){best=d;match=entry}
    }
    return match
  }
  // Keep the contact shade directly below each tyre even when braking
  // pitches the body forward. Share one draw across nearby vehicles.
  const shade=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:`varying vec2 patchUV;
        void main(){
          patchUV=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 patchUV;
        void main(){
          float r=dot(patchUV,patchUV);
          gl_FragColor=vec4(.009,.007,.006,.56*exp(-6.*r)+.26*exp(-26.*r));
        }`
    }),128)
  shade.count=0
  shade.frustumCulled=false
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(shade)
  const patch=new T.Object3D()
  function tyreShade(vehicle,group,eye){
    if(group.position.distanceToSquared(eye)>36**2)return
    for(const matrix of vehicle.patches){
      if(shade.count===shade.instanceMatrix.count)break
      shade.setMatrixAt(shade.count++,matrix)
    }
  }
  let selected=null,generation=0
  let backOut=false
  const contacts=[]
  const frontSpring={height:0,velocity:0},rearSpring={height:0,velocity:0}
  function settleAxle(axle,target,dt,rate,limit){
    // Closed-form damped spring. Keep the rebound independent of the
    // frame interval, including a long frame at a bridge entrance.
    const offset=axle.height-target
    const drag=.64*rate,omega=Math.sqrt(rate*rate-drag*drag)
    const fade=exp(-drag*dt),c=cos(omega*dt),s=sin(omega*dt)/omega
    const next=target+fade*(offset*c+(axle.velocity+drag*offset)*s)
    axle.velocity=fade*(axle.velocity*c-(drag*axle.velocity+rate*rate*offset)*s)
    axle.height=clamp(next,-limit,limit)
    if(next!==axle.height&&next*axle.velocity>0)axle.velocity=0
    return axle.height
  }
  // Sample the posed wheels at the audio cadence, independent of the
  // dust display setting. Banked turns load the outside tyres first.
  function tyreContacts(camera){
    if(!car)return []
    const right=camera.matrixWorld.elements
    const curve=Math.tan(steer)/car.wheelbase
    const turn=clamp(speed*speed*curve/12,-1,1)
    let count=0
    for(const wheel of car.wheels){
      wheel.getWorldPosition(probe)
      const {x,z}=probe,y=land(x,z)
      const radius=car.tyreRadius??.429
      const weight=1-T.MathUtils.smoothstep(probe.y-y-radius,.041,.211)
      // Keep the same sound source assigned when a wheel lifts.
      const kind=tyreSurface(x,y,z)
      const side=-Math.sign(wheel.position.x)
      const travel=wheel.position.y*car.model.scale.x-radius
      const patch=contacts[count]??={}
      patch.kind=kind
      patch.pan=clamp(((x-chassis.position.x)*right[0]+(z-chassis.position.z)*right[2])*.46,-.85,.85)
      patch.load=weight*clamp(1-.29*side*turn+travel*1.6,.38,1.56)
      const sliding=wheel.name.includes('front')?0:T.MathUtils.smoothstep(abs(rearSlip),.025,.23)
      const scrape=side>0?scrubRight:scrubLeft
      patch.scrub=hardSurface(kind)?Math.max(scrape,sliding,braking ? .82 : 0,T.MathUtils.smoothstep(abs(turn),.48,.96)):0
      count++
    }
    contacts.length=count
    return contacts
  }
  function remove(entry){
    scene.remove(entry.group)
    fleet.splice(fleet.indexOf(entry),1)
    selected=null
  }
  function clearParked(){
    generation++
    for(const entry of fleet)scene.remove(entry.group)
    fleet.length=0
    selected=null
  }
  function storeCar(vehicle,heading,position,rotation){
    const group=new T.Group()
    group.position.copy(position)
    group.rotation.copy(rotation)
    group.add(vehicle.model)
    scene.add(group)
    fleet.push({group,vehicle,heading,label:namesByType[vehicle.name]??'buggy'})
  }
  // Use the parked chassis axes. A diagonal car should not block an
  // empty corner, and a high camera can pass above the roof.
  const parkedContact={x:0,z:0,depth:0}
  function obstruction(p,pad,slide=false,detour=0,contact=null){
    for(const entry of fleet)if(overlap(entry,p,pad,slide,detour,contact))return true
    return false
  }
  function overlap({group,heading:angle,vehicle:parked},p,pad,slide,detour,contact){
    const centre=group.position
    const x=p.x-centre.x,z=p.z-centre.z
    if(abs(x)>5||abs(z)>5||p.y-centre.y>2+pad||p.y<centre.y-1)return false
    const c=cos(angle),s=sin(angle)
    const across=x*c+z*s,along=x*s-z*c
    if(!boxContact(across,along,1.09,parked.suspension?1.52:1.99,pad,slide||contact?parkedContact:null))return false
    if(contact){
      contact.x=parkedContact.x*c+parkedContact.z*s
      contact.z=parkedContact.x*s-parkedContact.z*c
      contact.depth=parkedContact.depth
    }
    if(slide){
      const {x:nx,z:nz,depth}=parkedContact
      const turn=detour*Math.sign(nx*along-nz*across||1)
      const a=nx*depth-nz*turn
      const b=nz*depth+nx*turn
      p.x+=a*c+b*s;p.z+=a*s-b*c
    }
    return true
  }
  // The cage, wheel assemblies and trim share finishes. Install the
  // light response once per finish, including instanced suspension.
  const lit=new WeakSet()
  function park(name,vehicle){
    const {model}=vehicle
    // Axle stations are measured from each vehicle's own origin.
    const stations=vehicle.wheels.map(w=>w.position.z*model.scale.z)
    const rear=Math.min(...stations),base=Math.max(...stations)-rear
    vehicle.wheelbase=base>1&&base<3.5?base:2.04
    vehicle.rear=base>1&&base<3.5?rear:-1.02
    for(const wheel of vehicle.wheels)wheel.userData.rollAngle=0
    model.traverse(o=>{
      if(!o.isMesh)return
      o.castShadow=o.receiveShadow=true
      for(const finish of Array.isArray(o.material)?o.material:[o.material]){
        if(!finish?.isMeshStandardMaterial||lit.has(finish))continue
        lit.add(finish)
        finish.defines={...finish.defines,LCS_VEHICLE:1}
        catchFirelight(finish)
      }
    })
    model.visible=false
    chassis.add(model)
    cars.set(name,vehicle)
  }
  function axles(model){
    const wheels=[]
    model.traverse(o=>{
      if(/^wheel-(front|back)-(left|right)$/.test(o.name))wheels.push(o)
    })
    return wheels
  }
  // Keep the main garage responsive while the detailed coupe streams.
  // Share the mesh buffers and textures, but keep each steering column,
  // wheel rig, door animation and brake light independent.
  function loadGT(){
    if(cars.has('island-gt'))return
    if(pending.has('island-gt'))return pending.get('island-gt')
    const request=islandAsset(loader,'/island/kit/CarConcept.glb').then(async ({scene,parser})=>{
      const source=scene.clone(true)
      const primary=grandTourer(scene,'island-gt')
      park(primary.name,primary)
      if(!pending.has('sedan-sports'))onLoad(true,'ready')
      park('parked-gt',grandTourer(source.clone(true),'parked-gt'))
      await Promise.all(['Pearl','Graphite'].map(async finish=>{
        const name='gt-'+finish.toLowerCase()
        try{
          const materials=await tourerFinish(parser,finish)
          park(name,grandTourer(source.clone(true),name,materials))
        }catch(error){console.warn('GT finish unavailable',finish,error)}
      }))
    }).catch(error=>console.warn('GT unavailable',error)).finally(()=>pending.delete('island-gt'))
    pending.set('island-gt',request)
    return request
  }
  function load(name){
    if(cars.has(name))return
    if(pending.has(name))return pending.get(name)
    const sport=name.endsWith('-sports'),menu=name==='sedan-sports'||name==='suv'
    if(menu)onLoad(sport,'loading')
    const request=islandAsset(loader,'/island/kit/'+name+'.glb').then(({scene:model})=>{
      const wheels=axles(model)
      model.scale.setScalar(1.43)
      park(name,{model,wheels,sport,name})
    }).catch(error=>console.warn('Car unavailable',name,error)).finally(()=>{
      pending.delete(name)
      if(menu)onLoad(sport,cars.has(name)||sport&&cars.has('island-gt')?'ready':'failed')
    })
    pending.set(name,request)
    return request
  }
  const bumper={x:0,z:0,depth:0}
  function fits(x,y,z,heading,radius,contact=null){
    if(contact)contact.depth=0
    const dx=sin(heading),dz=-cos(heading)
    if(hypot(x,z)>coast-2.4||normals.some(n=>n.x*x+n.z*z>radius-2.4))return false
    for(const offset of [0,1.06,-1.06]){
      const px=x+dx*offset,pz=z+dz*offset
      const floor=land(px,pz)
      if(poolInset(px,pz)>-1.42)return false
      if(!Number.isFinite(floor)||floor<.13||abs(floor-y)>.81||molten(px,pz)||inLake(px,pz)||bay(px,pz)||
         !free(probe.set(px,floor,pz),1.04,false,false,contact))return false
      for(const side of [-.87,.87]){
        const edge=land(px-dz*side,pz+dx*side)
        if(edge<.06||abs(edge-floor)>.53)return false
      }
    }
    return true
  }
  // Sample the same chassis and grade as a moving car. Signed steps
  // keep the wheels facing the original direction when backing out.
  function clearance(x,z,heading,radius,steps,traffic){
    const dx=.5*sin(heading)*Math.sign(steps),dz=-.5*cos(heading)*Math.sign(steps)
    let prior=land(x,z)
    for(let i=1;i<=abs(steps);i++){
      const px=x+i*dx,pz=z+i*dz,y=land(px,pz)
      if(abs(y-prior)>.11+.5*.63||!fits(px,y,pz,heading,radius)||
        traffic?.(px,y,pz))return i-1
      prior=y
    }
    return abs(steps)
  }
  // Check a door landing before adding the parked car to the obstacles.
  function access(p,heading){
    for(const side of [-1,1]){
      const x=p.x+side*1.86*cos(heading),z=p.z+side*1.86*sin(heading)
      const y=land(x,z)
      if(y>=.13&&abs(y-p.y)<=.39&&poolInset(x,z)<-1.12&&!molten(x,z)&&!inLake(x,z)&&
        free(probe.set(x,y,z),.59))return true
    }
    return false
  }
  // Integrate the rear tyre contact arc, then move the body origin
  // back from the axle. This also preserves the pivot in reverse.
  function curvature(){
    return (Math.tan(steer)*cos(rearSlip)-sin(rearSlip))/car.wheelbase
  }
  function advance(p,travel){
    // The front tyre follows the steering line while the rear contact
    // moves outward. Use the same arc for pedestrian look-ahead.
    const sweep=travel*curvature()
    const next=angle+sweep,mid=angle+sweep*.5
    const chord=travel*(abs(sweep)<.0001?1:2*sin(sweep*.5)/sweep)
    const x=p.x+sin(mid+rearSlip)*chord+car.rear*(sin(angle)-sin(next))
    const z=p.z-cos(mid+rearSlip)*chord+car.rear*(cos(next)-cos(angle))
    return {x,z,next}
  }
  let occupant=null
  function occupy(create){
    if(car.driver)car.driver.visible=true
    if(!car.cockpit||!create)return
    try{
      occupant=create(car.cockpit)
      car.model.add(occupant.root)
      if(car.driver)car.driver.visible=false
    }catch(error){
      occupant=null
      console.warn('Driver unavailable',error)
    }
  }
  function pose(p,dt,acceleration=0,body=chassis,vehicle=car,heading=angle){
    const car=vehicle,angle=heading
    const steerAngle=dt?steer:0
    const dx=sin(angle),dz=-cos(angle)
    const floor=(a,b)=>land(p.x+dx*a-dz*b,p.z+dz*a+dx*b)
    const {rear,wheelbase}=car
    const track=car.track??(car.suspension?.86:.79)
    const radius=car.tyreRadius??.429
    const frontStation=rear+wheelbase
    const fl=floor(frontStation,-track),fr=floor(frontStation,track)
    const rl=floor(rear,-track),rr=floor(rear,track)
    const nose=(fl+fr)*.5,tail=(rl+rr)*.5
    const slope=Math.atan2(nose-tail,wheelbase)
    const roll=Math.atan2((fl-fr+rl-rr)*.5,2*track)
    const ease=dt?1-exp(-dt*13):1
    // Sample the running car only. Parking another vehicle must not
    // change the slope acting on the driver during the next step.
    if(body===chassis)roadPitch=lerp(roadPitch,clamp(slope,-.57,.57),ease)
    body.position.copy(p)
    const curve=Math.tan(steerAngle)/wheelbase
    const travelGain=reduced.matches?0:car.sport?.68:car.suspension?1.18:1
    let dive=0
    if(dt&&travelGain){
      // Measure the road under both axles relative to the centre.
      // A constant grade should pitch the car without compressing it.
      const height=clamp(lerp(tail,nose,-rear/wheelbase)-p.y,-.055,.055)
      const load=clamp(acceleration,-23,16)*.0021*travelGain
      const rate=car.sport?17:car.suspension?11:13
      const limit=car.suspension?.13:.084
      const front=settleAxle(frontSpring,height+frontStation*load,dt,rate,limit)
      const back=settleAxle(rearSpring,height+rear*load,dt,rate*1.08,limit)
      body.position.y+=lerp(back,front,-rear/wheelbase)
      dive=Math.atan2(back-front,wheelbase)
    }
    const bankLoad=clamp(speed*speed*curve,-12,12)*.0042*travelGain
    body.rotation.set(lerp(body.rotation.x,-slope+dive,ease),
      Math.PI-angle,lerp(body.rotation.z,roll-bankLoad,ease),'YXZ')
    if(!car.patches)car.patches=car.wheels.map(()=>new T.Matrix4())
    let tyre=0
    for(const w of car.wheels){
      const front=w.name.includes('front')
      const scale=car.model.scale.x
      const a=w.position.z*scale,b=car.suspension?-w.position.x:w.position.x>0?-track:track
      const pitch=body.rotation.x,bank=body.rotation.z
      const ground=a===(front?frontStation:rear)?(front?(b<0?fl:fr):(b<0?rl:rr)):floor(a,b)
      const travel=ground-body.position.y+a*sin(pitch)+b*sin(bank)*cos(pitch)
      const lift=(radius+travel)/Math.max(.75,cos(bank)*cos(pitch))-radius
      const limit=car.suspension?.19:.118
      w.position.y=(radius+clamp(lift,-limit,limit))/scale
      // The inner wheel runs a shorter arc and steers more tightly.
      // Only the rolling component spins the tyre during a slide.
      const rolling=dt?cos(rearSlip):1
      const along=rolling-b*(dt?curvature():0),side=front?wheelbase*curve*rolling:0
      patch.position.set(p.x+dx*a-dz*b,ground+.012,p.z+dz*a+dx*b)
      patch.rotation.set(-slope,Math.PI-angle,roll,'YXZ')
      if(front)patch.rotateY(-Math.atan2(side,along))
      patch.scale.set(.56,1,.71)
      patch.updateMatrix()
      car.patches[tyre++].copy(patch.matrix)
      const arc=speed*dt*hypot(along,side)
      const spin=w.userData.rollAngle=(w.userData.rollAngle+arc/radius)%(Math.PI*2)
      w.rotation.set(spin,-Math.atan2(side,along),0,'YXZ')
    }
    car.suspension?.(dt>0&&braking,steerAngle,bankLoad,dive)
    car.controls?.(dt>0&&braking,steerAngle)
    if(body===chassis)occupant?.update(steerAngle,bankLoad,dive,dt>0&&braking)
  }
  return {
    preload(sport){
      if(sport!==false)loadGT()
      if(sport===undefined)return Promise.all([load('suv'),load('sedan-sports')])
      return load(sport?'sedan-sports':'suv')
    },
    get gtReady(){return cars.has('island-gt')},
    ready(sport){return sport==='buggy'||sport&&this.gtReady||cars.has(sport?'sedan-sports':'suv')},
    canStart([x,z],[tx,tz],radius){
      // Check the whole chassis through the first two car lengths,
      // including the same grade limit as the moving vehicle.
      const heading=Math.atan2(tx-x,z-tz)
      return fits(x,land(x,z),z,heading,radius)&&clearance(x,z,heading,radius,16)===16
    },
    get active(){return !!car},
    get parking(){return fleet},
    // Transform camera-space foliage rays into the pitched and banked
    // chassis frame. Dimensions here are in metres after model scaling.
    sightline(cam,viewToCar,bounds){
      chassis.updateWorldMatrix(true,false)
      cam.updateWorldMatrix(true,false)
      viewToCar.copy(chassis.matrixWorld).invert().multiply(cam.matrixWorld)
      bounds.set(car.suspension?1.06:1.09,car.sport?1.38:car.suspension?1.63:1.87,
        car.suspension?1.54:1.94)
    },
    obstruction,clearParked,tyreContacts,
    shadeTyres(eye,playing){
      shade.count=0
      if(!playing)return
      if(car)tyreShade(car,chassis,eye)
      for(const entry of fleet){
        if(entry.distant){
          const close=entry.group.position.distanceToSquared(eye)<(entry.vehicle.model.visible?145:126)**2
          entry.distant.visible=!close
          entry.vehicle.model.visible=close
        }
        tyreShade(entry.vehicle,entry.group,eye)
      }
      if(shade.count)shade.instanceMatrix.needsUpdate=true
    },
    updateDust(dt,playing){
      dust?.update(dt,playing&&!reduced.matches)
      if(playing){
        cars.get('island-gt')?.animateDoor(reduced.matches?1:dt)
        for(const name of roadside)cars.get(name)?.animateDoor(reduced.matches?1:dt)
      }
    },
    async scatter(sites,radius,players,spawn){
      const round=++generation
      const origin=spawn?.clone()??players[0]?.p.clone()??new T.Vector3()
      const names=['hatchback-sports','suv-luxury','sedan-sports','suv']
      await Promise.all(names.map(load))
      if(round!==generation)return
      const available=names.filter(name=>cars.has(name))
      const p=new T.Vector3(),body=new T.Group()
      let foundry=false,buggies=0
      for(const [x,z,heading,marked,area] of sites){
        if(area==='local'&&closestParking(p.set(x,land(x,z),z),32))continue
        for(let attempt=0;attempt<6;attempt++){
          const across=(Math.random()-.5)*(marked?.36:attempt?3:1)
          const along=(Math.random()-.5)*(marked?.74:attempt?12:2)
          const px=x+cos(heading)*across+sin(heading)*along
          const pz=z+sin(heading)*across-cos(heading)*along
          p.set(px,land(px,pz),pz)
          let face=heading+(Math.random()-.5)*(marked?.09:.24)
          if(players.some(f=>f.p.distanceToSquared(p)<25)||
            !fits(px,p.y,pz,face,radius)||!access(p,face))continue
          if(clearance(px,pz,face,radius,6)<6){
            if(clearance(px,pz,face,radius,-6)<6)continue
            face+=Math.PI
          }
          let vehicle
          const byBridge=area==='foundry'&&!foundry
          if(byBridge||area==='circuit'&&buggies<3&&Math.random()<.42){
            // Each driver and suspension closes over its own wheel
            // pivots. Reuse complete rigs across matches, never clones
            // that would steer another parked car or the summoned buggy.
            const slot='roadside-buggy-'+buggies++
            if(!cars.has(slot))park(slot,duneBuggy())
            vehicle=cars.get(slot)
            vehicle.driver.visible=false
            if(byBridge)foundry=true
          }else{
            if(!available.length)break
            const template=cars.get(available[Math.floor(Math.random()*available.length)])
            const model=template.model.clone(true)
            vehicle={...template,model,wheels:axles(model),patches:null}
          }
          vehicle.model.visible=true
          pose(p,0,0,body,vehicle,face)
          storeCar(vehicle,face,p,body.rotation)
          break
        }
      }
      await pending.get('island-gt')
      if(round!==generation)return
      // Start near the player, then spread the other coupes across
      // different districts. Only use bays that passed the exit checks.
      const slots=fleet.filter(e=>!e.vehicle.used&&!e.vehicle.suspension&&cars.get(e.vehicle.name)!==e.vehicle)
      const placed=[]
      for(const name of roadside){
        const gt=cars.get(name)
        if(!gt||gt===car||fleet.some(e=>e.vehicle===gt))continue
        let slot=null,best=Infinity
        for(const entry of slots){
          const site=entry.group.position
          if(placed.some(other=>other.distanceToSquared(site)<155**2))continue
          const score=origin.distanceTo(site)+(entry.vehicle.sport?0:26)
          if(score<best){best=score;slot=entry}
        }
        if(!slot)break
        placed.push(slot.group.position)
        // Retain a light silhouette at long range. The full rig is
        // always restored on entry, even after an instant camera cut.
        const sedan=cars.get('sedan-sports')
        if(sedan&&slot.vehicle.name!==sedan.name){
          slot.group.remove(slot.vehicle.model)
          const model=sedan.model.clone(true)
          const distant={...sedan,model,wheels:axles(model),patches:null}
          slot.group.add(model)
          pose(slot.group.position,0,0,slot.group,distant,slot.heading)
          slot.distant=model
        }else slot.distant=slot.vehicle.model
        slot.distant.visible=false
        slot.vehicle=gt
        slot.label=namesByType[gt.name]
        slot.group.add(gt.model)
        gt.model.visible=true
        pose(slot.group.position,0,0,slot.group,gt,slot.heading)
      }
    },
    closestParking,
    nearby(p,sport=false){
      selected=closestParking(p,3.2,sport)
      return !!selected
    },
    get parkedAt(){return selected?.group.position},
    get parkedName(){return selected?.label},
    get speed(){return speed},
    // Predict where the body will pass a runner, using the same rear
    // axle arc as step(). Limit the forecast through tight corners.
    passingLine(p){
      if(!car||abs(speed)<2.5)return null
      const x=p.x-chassis.position.x,z=p.z-chassis.position.z
      const reach=4.5+abs(speed)*1.15
      if(x*x+z*z>reach*reach)return null
      const run=(x*sin(angle)-z*cos(angle))*Math.sign(speed)
      if(run< -2.7)return null
      const travel=Math.sign(speed)*Math.max(0,run)
      if(abs(travel*Math.tan(steer))>car.wheelbase*1.25)return null
      const path=advance(chassis.position,travel)
      const rightX=cos(path.next),rightZ=sin(path.next)
      const offset=(p.x-path.x)*rightX+(p.z-path.z)*rightZ
      if(abs(offset)>5.2||abs(land(path.x,path.z)-p.y)>2.4)return null
      return {offset,x:rightX,z:rightZ}
    },
    get loadFactor(){return loadFactor},
    get engineType(){return car?.sport?'sport':car?.suspension?'buggy':'suv'},
    get guided(){return !!guide},
    get circling(){return guide===circuitGuide},
    get toFoundry(){return guide===foundryGuide},
    toggleGuide(p){
      if(guide)guide=false
      else if(foundryGuide(p,angle,speed))guide=foundryGuide
      else if(circuitGuide(p,angle,speed))guide=circuitGuide
      else if(furnaceGuide(p,angle,speed))guide=furnaceGuide
      return !!guide
    },
    get angle(){return angle},
    get reverseExit(){return backOut},
    enter(p,yaw,radius,sport,traffic,cam,createDriver){
      backOut=false
      frontSpring.height=rearSpring.height=frontSpring.velocity=rearSpring.velocity=0
      scrubLeft=scrubRight=0
      if(this.nearby(p,sport)){
        if(normals.some(n=>selected.group.position.dot(n)>radius-2.5))return 'Move clear of the cage'
        car=selected.vehicle
        car.used=true
        car.model.visible=true
        angle=selected.heading
        const centre=selected.group.position
        if(!reduced.matches)car.open?.((centre.x-p.x)*cos(angle)+(centre.z-p.z)*sin(angle))
        p.copy(centre)
        // Continue from the on-foot view when entering a parked car.
        // Interpolate an arc around the roof, never a chord through it.
        pickup=null
        if(cam&&!reduced.matches){
          const x=p.x-cam.position.x,z=cam.position.z-p.z
          const range=hypot(x,z)
          const delta=Math.atan2(x,z)-angle
          const turn=Math.atan2(sin(delta),cos(delta))
          if(range>1.6&&range<9&&abs(turn)<1.92){
            pickup={turn,range,age:0,slope:clamp((cam.position.y-p.y-1.85)/range,.025,.59)}
          }
        }
        chassis.add(car.model)
        remove(selected)
        // A parked vehicle must keep its orientation. Test after
        // removing its own footprint from the obstacle list.
        const ahead=clearance(p.x,p.z,angle,radius,6,traffic)
        backOut=ahead<3&&clearance(p.x,p.z,angle,radius,-6,traffic)>ahead
        occupy(createDriver)
        speed=steer=loadFactor=rearSlip=0;braking=false;boom=6
        orbit=elevation=hold=grade=reveal=truss=bend=approach=0;follow=angle
        pose(p,0)
        return ''
      }
      if(normals.some(n=>p.dot(n)>radius-2.5))return 'Move clear of the cage'
      const name=sport==='buggy'?'buggy':sport?(cars.has('island-gt')?'island-gt':'sedan-sports'):'suv'
      if(name==='buggy'&&!cars.has(name)){
        park(name,duneBuggy())
      }
      if(!cars.has(name)){load(name);return 'Loading car • Try again in a moment'}
      // Prefer the player's heading with three metres of clear road.
      // In tight parking spaces retain the longest usable way out.
      let chosen=null,best=-1
      for(const turn of [0,.45,-.45,.95,-.95,Math.PI/2,-Math.PI/2]){
        const heading=yaw+turn
        if(!fits(p.x,p.y,p.z,heading,radius))continue
        const ahead=clearance(p.x,p.z,heading,radius,6,traffic)
        if(ahead>best||(ahead===best&&backOut)){
          chosen=heading;best=ahead;backOut=false
        }
        if(ahead===6)break
        if(best<6){
          const behind=clearance(p.x,p.z,heading,radius,-6,traffic)
          if(behind>best){chosen=heading;best=behind;backOut=true}
        }
      }
      if(chosen!==null){
        car=cars.get(name)
        const previous=fleet.find(entry=>entry.vehicle===car)
        if(previous)remove(previous)
        chassis.add(car.model)
        occupy(createDriver)
        car.model.visible=true
        angle=chosen;speed=steer=loadFactor=rearSlip=0;braking=false;boom=6
        orbit=elevation=hold=grade=reveal=truss=bend=approach=0;follow=angle
        pose(p,0)
        return ''
      }
      return 'Move onto open, level ground'
    },
    leave(keep=false,exit=null){
      occupant?.root.removeFromParent()
      occupant=null
      pickup=null
      dust?.split?.()
      if(car&&keep){
        if(exit&&!reduced.matches)car.open?.((chassis.position.x-exit.x)*cos(angle)+(chassis.position.z-exit.z)*sin(angle))
        if(car.driver)car.driver.visible=false
        // Settle onto the local grade before storing the parked car.
        const rest=chassis.position.clone()
        rest.y=land(rest.x,rest.z)
        braking=false
        pose(rest,0)
        storeCar(car,angle,chassis.position,chassis.rotation)
      }else if(car)chassis.remove(car.model)
      car=null;speed=rearSlip=0;guide=false
    },
    step(p,dt,throttle,turn,brake,radius){
      const prior=speed
      const release=exp(-dt*13)
      scrubLeft*=release
      scrubRight*=release
      const path=guide&&abs(turn)<.12&&throttle>=0&&guide(p,angle,speed)
      if(!path)guide=false
      else{
        // The driver supplies all acceleration. Ease off into bends and
        // bring the vehicle down to a crawl before the far shelf.
        const remaining=path.remaining??(guide===circuitGuide?Infinity:p.z-summitZ-15)
        const limit=Math.min(path.limit,Math.sqrt(16+20*Math.max(0,remaining-19)),
          Math.sqrt(12*Math.max(0,remaining)))
        if(remaining<.25||speed>limit+.6)brake=true
        else if(speed>limit-.9)throttle*=clamp((limit-speed)/.9,0,1)
      }
      braking=brake||speed*throttle<-.2
      // Resolve gravity along the axle grade, independent of the
      // camera and suspension dive. Hold at rest when pedals are up.
      const gravity=9.81*sin(roadPitch)
      const effort=gravity*Math.sign(throttle)
      loadFactor=braking?0:clamp(abs(throttle)*(1+.064*effort),0,1)
      const drag=.013*speed*abs(speed)+.24*speed
      const pull=braking?0:throttle*(car.sport?16:car.suspension?14:12)
      const rolling=T.MathUtils.smoothstep(abs(speed),.08,.72)
      const downhill=gravity*Math.max(rolling,loadFactor)
      speed+=dt*(pull-drag-downhill)
      const friction=(braking?23:throttle?0:3.7)*dt
      speed=Math.sign(speed)*Math.max(0,abs(speed)-friction)
      speed=clamp(speed,-9,car.sport?29:car.suspension?25:22)
      // Limit lateral acceleration on the highway. At walking pace
      // retain the full steering lock for turning out of a corner.
      const {wheelbase}=car
      const lock=Math.min(.56/(1+.05*abs(speed)),Math.atan2(wheelbase*12,speed*speed))
      const desired=path?clamp(Math.atan(wheelbase*path.curvature),-lock,lock):turn*lock
      steer=lerp(steer,desired,1-exp(-dt*(path?14:9)))
      // Brake into a bend to break rear traction. Retain the parking
      // geometry in reverse and the guide's exact curvature on bridges.
      if(path||speed<=3)rearSlip=0
      else{
        const surface=tyreSurface(p.x,p.y,p.z)
        const loose=surface==='sand'||surface==='ash'?1:surface==='earth'?.62:0
        const grip=1-loose*(car.suspension?.19:.36)
        const demand=speed*speed*Math.tan(steer)/wheelbase
        const threshold=grip*(braking?3.6:11.4)
        const slide=T.MathUtils.smoothstep(abs(demand),threshold,threshold+6)
        // Bound extra yaw rate even at the sports car's top speed.
        const limit=Math.min(.29,wheelbase*(braking?1.06:.34)/speed)
        const target=-Math.sign(demand)*limit*slide*T.MathUtils.smoothstep(speed,3,9)
        const counter=steer*rearSlip>0
        rearSlip=lerp(rearSlip,target,1-exp(-dt*(counter?12:braking?8:5*grip)))
        speed*=exp(-dt*abs(rearSlip)*(.56+.36*loose))
      }
      let {x,z,next}=advance(p,speed*dt)
      let y=land(x,z)
      const rise=.11+abs(speed)*dt*.63
      let clear=abs(y-p.y)<=rise&&fits(x,y,z,next,radius,bumper)
      // Keep the distance parallel to a wall on a shallow scrape.
      // Try steering free first. Retain the old heading only when
      // turning would push the far end of the car into the wall.
      if(!clear&&abs(y-p.y)<=rise&&bumper.depth>0&&abs(speed)>.001){
        const dx=x-p.x,dz=z-p.z,run=hypot(dx,dz)
        const normal=dx*bumper.x+dz*bumper.z
        if(normal>-.48*run&&bumper.depth<run*.82+.002){
          const out=Math.max(0,-normal)+Math.min(.001,run*.04)
          const tx=x+bumper.x*out,tz=z+bumper.z*out,ty=land(tx,tz)
          const canTurn=abs(ty-p.y)<=rise&&fits(tx,ty,tz,next,radius)
          if(canTurn||(abs(ty-p.y)<=rise&&next!==angle&&fits(tx,ty,tz,angle,radius))){
            x=tx;y=ty;z=tz;clear=true
            if(!canTurn)next=angle
            const incidence=abs(normal)/Math.max(.001,run)
            // A glancing scrape loads the tyres nearest the wall.
            // Let the existing tyre mix carry that side through the turn.
            const scrub=T.MathUtils.smoothstep(abs(speed),1.3,7)*Math.min(.94,.28+1.6*incidence)
            if(bumper.x*cos(angle)+bumper.z*sin(angle)>0)scrubLeft=Math.max(scrubLeft,scrub)
            else scrubRight=Math.max(scrubRight,scrub)
            speed*=exp(-dt*(.84+7*incidence))
            rearSlip*=exp(-dt*12)
          }
        }
      }
      if(!clear){
        speed=rearSlip=0
        dust?.split?.()
        pose(p,dt)
        return abs(prior)>3
      }
      // Pick out the expansion joints at the ends and midpoints of
      // both foundry arches. Trigger each axle separately in reverse too.
      const west=abs(z-92)<5.2&&x< -119&&x> -205
      if((west||abs(x)<5.6&&abs(z)>243&&abs(z)<309)&&abs(speed)>1.4){
        for(const wheel of car.wheels){
          if(wheel.position.x<=0)continue
          const axle=wheel.position.z*car.model.scale.x
          const from=west?-p.x-sin(angle)*axle:abs(p.z-cos(angle)*axle)
          const to=west?-x-sin(next)*axle:abs(z-cos(next)*axle)
          const first=west?122:246
          const spacing=west?4:20
          const strip=Math.floor((Math.min(from,to)-first)/spacing)+1
          if(strip>=0&&strip<(west?21:4)&&Math.max(from,to)>=first+spacing*strip){
            // The narrow panel seams make a quieter double tap between
            // expansion joints, timed by actual axle travel in either gear.
            const strength=west&&strip%5!==0?.26:1
            if(!reduced.matches){
              const spring=axle>0?frontSpring:rearSpring
              spring.velocity+=strength*Math.min(.62,.037*abs(speed))*(car.sport?.68:1)
            }
            onJoint(abs(speed)*strength,axle>0)
          }
        }
      }
      p.set(x,y,z);angle=next
      // Only tyre forces transfer load, not free acceleration downhill.
      pose(p,dt,dt>0?(speed-prior)/dt+downhill:0)
      if(abs(speed)<=2.4&&abs(prior)>2.4)dust?.split?.()
      if(!reduced.matches&&abs(speed)>2.4){
        dust??=wheelDust(scene)
        dust.emit(car,speed,angle,braking,steer,dt,rearSlip)
      }
      return false
    },
    look(dx,dy){
      if(pickup){
        const remaining=1-T.MathUtils.smoothstep(pickup.age,0,.72)
        orbit+=pickup.turn*remaining
        elevation+=(pickup.slope-.31)*remaining
        pickup=null
      }
      orbit+=dx*.006
      orbit=Math.atan2(sin(orbit),cos(orbit))
      elevation=clamp(elevation+dy*.004,-.24,.68)
      hold=1.3
    },
    camera(cam,p,dt,dragging,rear){
      if(!dragging)hold=Math.max(0,hold-dt)
      const manual=dragging||hold>0
      if(!manual&&abs(speed)>.45){
        const decay=exp(-dt*3.6)
        orbit*=decay;elevation*=decay
      }
      const gap=Math.atan2(sin(angle-follow),cos(angle-follow))
      follow=reduced.matches?angle:follow+gap*(1-exp(-dt*8))
      let entry=0
      if(pickup){
        pickup.age+=dt
        if(rear||reduced.matches||pickup.age>=.72)pickup=null
        else entry=1-T.MathUtils.smoothstep(pickup.age,0,.72)
      }
      const view=rear?angle+Math.PI:follow+orbit+entry*(pickup?.turn??0)
      const dx=sin(view),dz=-cos(view)
      // Look along the next stretch of road rather than at a fixed
      // height. Limit the response to cliffs and bridge edges.
      const run=4+abs(speed)*.22
      // The chord to a point on the steering arc turns through half
      // its swept angle. Read the grade along this bend so the chase
      // view follows the road instead of pitching toward the verge.
      const auto=!manual&&!rear&&!reduced.matches&&speed>0
      const weight=auto?T.MathUtils.smoothstep(speed,3,11)*(1-T.MathUtils.smoothstep(abs(orbit),.04,.4)):0
      const delta=Math.atan2(sin(angle-view),cos(angle-view))
      const arc=run*curvature()
      const target=weight*clamp(delta+rearSlip+.5*arc,-.37,.37)
      bend=rear||reduced.matches?0:lerp(bend,target,1-exp(-dt*(auto?7:13)))
      const aheadX=sin(view+bend),aheadZ=-cos(view+bend)
      const rise=land(p.x+aheadX*run,p.z+aheadZ*run)-p.y
      grade=lerp(grade,clamp(rise/run,-.24,.24),1-exp(-dt*5))
      // Rise clear of the arch to reveal the lake on both sides.
      // Keep steering aligned with the horizon and settle back into
      // chase before the braking zone on the far shelf.
      const station=p.z-summitZ,smooth=T.MathUtils.smoothstep
      const open=manual||rear||speed<0?0:
        smooth(station,70,133)*(1-smooth(station,175,247))*
        (1-smooth(abs(p.x),5,7))*smooth(cos(view),.83,.99)
      reveal=reduced.matches?0:lerp(reveal,open,1-exp(-dt*(manual||rear?9:4)))
      // Lower the chase view under the steelwork so the next portal
      // clears the roof of the car. Blend back before the road bends.
      const northSpan=
        smooth(-p.z,212,246)*(1-smooth(-p.z,326,362))*
        (1-smooth(abs(p.x),4.8,6))*smooth(abs(cos(view)),.8,.98)
      // Stay below the low cable run across the foundry canopy.
      // Rise into the normal parking view under the transfer gallery.
      const steelSpan=
        smooth(-p.x,103,124)*smooth(p.x,foundryStop,foundryStop+13)*
        (1-smooth(abs(p.z-92),3.6,5))*smooth(abs(dx),.8,.98)
      const crossing=manual||rear||speed<0?0:
        Math.max(northSpan,steelSpan)*smooth(cam.aspect,1.1,1.6)
      truss=reduced.matches?0:lerp(truss,crossing,1-exp(-dt*(manual||rear?10:4)))
      // From the last saddle the southern rim rises out of the
      // windshield. Open the shot on the straight, yielding to bends,
      // the first gate, rear view and manual orbit.
      const envelope=smooth(station,605,805)*(1-smooth(station,1060,1340))
      const straight=envelope===0?0:envelope*
        (1-smooth(abs(p.x-northAxis(p.z)),4.5,10))*smooth(-aheadZ,.83,.988)*
        (1-smooth(abs(bend),.07,.26))
      const frame=manual||rear||speed<0?0:straight*(1-smooth(abs(orbit),.045,.35))
      approach=rear||reduced.matches?0:lerp(approach,frame,1-exp(-dt*(manual?10:3.1)))
      let far=(cam.aspect<1?7.4:5.7)+abs(speed)*.061+reveal*3.1+approach*1.52
      let slope=.31+elevation-grade*.68+reveal*.52-truss*.115
      if(pickup){
        far=lerp(far,Math.max(2.65,pickup.range),entry)
        slope=lerp(slope,pickup.slope,entry)
      }
      // A low eye behind the SUV can hide the road completely. Keep
      // sight of the lane ahead over the front edge of the roof.
      const horizonRun=14+abs(speed)*.32
      let horizonY=p.y
      if(approach>.001){
        const roadZ=p.z+aheadZ*horizonRun
        horizonY=land(northAxis(roadZ),roadZ)
        const roofHeight=car.sport?1.38:car.suspension?1.63:1.87
        const roofY=p.y+roofHeight+.27+grade*1.6
        const minimum=roofY+(roofY-horizonY)*(far+1.6)/(horizonRun-1.6)
        const floorSlope=(minimum-p.y-1.85)/far
        slope-=approach*clamp(slope-floorSlope,0,.165)
      }
      // Protect the entire line back to the car, even when a manual
      // orbit puts the lens beyond a beam. Keep the requested zoom.
      if(abs(p.x)<18&&abs(abs(p.z)-302)<72){
        for(let i=1;i<=16;i++){
          const d=far*i/16
          const roof=bridgeCeiling(p.x-dx*d,p.z-dz*d)
          slope=Math.min(slope,(roof-.56-p.y-1.85)/d)
        }
      }
      let length=far
      if((abs(p.x+161)<far+42&&abs(p.z-92)<far+6.1)||
        (abs(p.x+234)<far+12&&(abs(p.z+19)<far+31||abs(p.z-92)<far+25))||
        (abs(p.x+136.5)<far+27&&abs(p.z+139)<far+13)){
        // Check the whole boom before testing walls so an eye outside
        // the barn cannot look back through a truss or the vine canopy.
        for(let i=1;i<=16;i++){
          const d=far*i/16
          probe.set(p.x-dx*d,0,p.z-dz*d)
          const roof=Math.min(valleyCeiling(probe),pressCeiling(probe.x,probe.z))
          slope=Math.min(slope,(roof-p.y-1.85)/d)
        }
      }
      if(abs(p.x+257)<far+7&&abs(p.z-92)<far+5){
        for(let i=1;i<=16;i++){
          const d=far*i/16
          if(loadingLane(p.x-dx*d,p.z-dz*d))slope=Math.min(slope,(5.91-p.y-1.85)/d)
        }
      }
      for(let d=1.6;d<far;d+=.45){
        if(hotelArcade(p.x-dx*d,p.z-dz*d))slope=Math.min(slope,(3.77-p.y-1.85)/d)
        probe.set(p.x-dx*d,p.y+1.85+slope*d,p.z-dz*d)
        if(!free(probe,.27,false,true)||land(probe.x,probe.z)>probe.y-.35){
          length=Math.max(1.1,d-.47);break
        }
      }
      boom=Math.min(length,lerp(boom,length,1-exp(-dt*5)))
      const lift=Math.max(0,3.8-boom)*.43
      cam.position.set(p.x-dx*boom,p.y+1.85+boom*slope+lift,p.z-dz*boom)
      if(hotelArcade(cam.position.x,cam.position.z))cam.position.y=Math.min(3.77,cam.position.y)
      cam.position.y=Math.min(cam.position.y,valleyCeiling(cam.position),pressCeiling(cam.position.x,cam.position.z))
      const lead=Math.min(3,boom*.55)*(rear?1:Math.max(0,cos(orbit)))*(1-entry)
      const preview=smooth(boom,2.4,5.6)*clamp(cam.aspect,.52,1)
      const aimX=p.x+lerp(dx,aheadX,preview)*lead
      const aimZ=p.z+lerp(dz,aheadZ,preview)*lead
      let aimY=p.y+.88+.37*entry+grade*lead+.34*truss*smooth(boom,3.8,5.6)
      if(approach>.001&&boom>4){
        const eye=cam.position
        const distance=hypot(aimX-eye.x,aimZ-eye.z)
        const chase=Math.atan2(aimY-eye.y,distance)
        const lens=Math.tan(cam.fov*Math.PI/360)/cam.zoom
        const summit=crownPitch(eye)-Math.atan(.81*lens)
        const road=Math.atan2(horizonY-eye.y,horizonRun+boom)+Math.atan(.43*lens)
        const rearEdge=car.suspension?1.54:1.94
        const tyres=Math.atan2(p.y-grade*rearEdge-eye.y,boom-rearEdge)+Math.atan(.86*lens)
        const lift=clamp(Math.min(summit,road,tyres)-chase,0,.31)
        const pitch=chase+lift*approach*smooth(boom,4,6)
        aimY=eye.y+distance*Math.tan(pitch)
      }
      cam.lookAt(aimX,aimY,aimZ)
    }
  }
}
