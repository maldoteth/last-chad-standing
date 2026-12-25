import * as T from 'three'
import {limb} from './styles.js'

// The suspension and shell rotate together around the overhead eye.
export function trainingBags(){
  const profile=[[0,-2.16],[.162,-2.16],[.217,-2.144],[.243,-2.11],[.247,-2.04],
    [.244,-1.98],[.25,-1.6],[.243,-1.32],[.248,-1.01],[.235,-.95],[.198,-.91],[0,-.91]]
  const shell=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),24)
  const leather=new T.MeshStandardMaterial({color:0x9a3026,roughness:.55})
  const trim=new T.MeshStandardMaterial({color:0x231e21,roughness:.78})
  const metal=new T.MeshStandardMaterial({color:0xa3a5a2,metalness:.68,roughness:.37})
  const fittings=new T.CylinderGeometry(.253,.253,.107,24,1,true)
  const hardware=new T.TorusGeometry(.049,.012,6,12)
  const yoke=new T.BoxGeometry(.046,1,.014)
  const cable=new T.CylinderGeometry(.014,.014,.52,8)
  const up=new T.Vector3(0,1,0)
  const bags=[]
  function hang(){
    const bag=new T.Group()
    function add(geo,mat,y){
      const mesh=new T.Mesh(geo,mat)
      mesh.position.y=y
      mesh.receiveShadow=true
      bag.add(mesh)
      return mesh
    }
    const sack=add(shell,leather,0)
    sack.castShadow=true
    for(const y of [-1.035,-2.045])add(fittings,trim,y)
    add(cable,metal,-.26)
    add(hardware,metal,-.54)
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+Math.PI/4
      const end=new T.Vector3(.242*Math.sin(a),-1.03,.242*Math.cos(a))
      const start=new T.Vector3(0,-.56,0)
      const strap=add(yoke,trim,0)
      strap.position.lerpVectors(start,end,.5)
      const axis=start.sub(end)
      strap.scale.y=axis.length()
      strap.quaternion.setFromUnitVectors(up,axis.normalize())
    }
    bags.push({bag,sack,angle:new T.Vector2(),velocity:new T.Vector2(),previous:new T.Vector3()})
    return bag
  }

  // Exact damped pendulum between impulses. Store angular velocity
  // separately so a second hit can reinforce or stop a returning bag.
  function advance(item,time){
    const {angle,velocity,bag,sack}=item
    const dt=Math.max(0,time-(item.time??time))
    item.time=time
    const drag=.93,w=2.32,decay=Math.exp(-drag*dt)
    const s=Math.sin(w*dt)/w,c=Math.cos(w*dt)
    for(const axis of ['x','y']){
      const a=angle[axis],v=velocity[axis]
      angle[axis]=decay*((c+drag*s)*a+s*v)
      velocity[axis]=decay*((c-drag*s)*v-(w*w+drag*drag)*s*a)
    }
    bag.rotation.set(-angle.y,0,angle.x)
    const age=time-(item.hit??-1)
    const press=age>=0&&age<.13?Math.sin(Math.PI*age/.13)*item.force:0
    sack.scale.set(1+.026*press,1-.015*press,1+.026*press)
    sack.position.y=-.023*press
  }
  function update(time,player,sound){
    const strike=player?.attack
    for(const item of bags){
      if(item.hit!=null){
        advance(item,time)
        if(time-item.hit>9){
          item.angle.set(0,0)
          item.velocity.set(0,0)
          item.bag.rotation.set(0,0,0)
          item.hit=null
        }
      }
      if(!strike||strike.kind==='f'||strike===item.last||strike.landed)continue
      const {bag,previous}=item
      const dx=bag.position.x-player.p.x,dz=bag.position.z-player.p.z
      const range=Math.hypot(dx,dz),phase=strike.age/strike.duration
      if(range>2.65||phase<.2||phase>.63)continue
      const kick=strike.kind==='k'
      const joint=kick?player.targets.legs[limb(strike)][2]:player.targets.arms[strike.cross?1:0][2]
      const tip=joint.getWorldPosition(new T.Vector3())
      const dt=strike.age-item.age
      const tracked=item.action===strike&&dt>.001&&dt<.14
      const motion=tracked?tip.clone().sub(previous):null
      const local=bag.worldToLocal(tip.clone())
      const current=local.clone()
      // Sweep in the moving bag's frame so fast boots cannot cross
      // the leather between two rendered poses without a response.
      if(tracked){
        const segment=local.clone().sub(item.local)
        const length=segment.x**2+segment.z**2
        if(length>1e-8){
          const u=-(item.local.x*segment.x+item.local.z*segment.z)/length
          local.copy(item.local).addScaledVector(segment,T.MathUtils.clamp(u,0,1))
        }
      }
      item.local=current
      previous.copy(tip)
      item.age=strike.age
      item.action=strike
      if(phase<.29||local.y< -2.28||local.y>-.78||Math.hypot(local.x,local.z)>(kick?.5:.39))continue
      const speed=motion?motion.length()/dt:null
      const strength=speed==null?.64:T.MathUtils.smoothstep(speed,1,kick?10:7.5)
      const direction=new T.Vector2(dx,dz).normalize()
      if(motion&&motion.x**2+motion.z**2>.0001){
        const travel=new T.Vector2(motion.x,motion.z).normalize()
        if(travel.dot(direction)>-.2)direction.lerp(travel,.68).normalize()
      }
      item.force=.38+.62*strength
      item.velocity.addScaledVector(direction,(kick?1.66:1.04)*item.force*(-local.y/1.53)).clampLength(0,2.1)
      item.hit=item.time=time
      item.last=strike
      sound?.(strike,tip,speed)
    }
  }
  return {hang,update}
}
