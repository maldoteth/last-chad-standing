import {Quaternion,Vector3,MathUtils,Euler} from 'three'

// First grounded pose shared by the animation and simulation clocks.
export const kickPlant=.936
export const kickSettle=.196

// Character-space rotations share the jab's starting guard. Swing and
// extension are separate so the knee leads both the strike and recovery.
const turn=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const down=new Vector3(0,-1,0)
function point(x,y,z,roll=0){
  const axis=new Vector3(x,y,z).normalize()
  return new Quaternion().setFromAxisAngle(axis,roll).multiply(new Quaternion().setFromUnitVectors(down,axis))
}
export function kickClip(guard,round,rib=false,miss=false,capture=null){
  const result=Object.fromEntries(Object.keys(guard).map(key=>[key,[]]))
  const restChest=new Quaternion().fromArray(guard.spine_03[0]).invert()
  const rest=key=>new Quaternion().fromArray(guard[key][0])
  const relative=(parent,child)=>parent.clone().invert().multiply(child)
  const chains=['l','r'].map(side=>{
    const thigh='thigh_'+side,shin='calf_'+side,boot='foot_'+side
    return {thigh,shin,boot,striking:side===(round?'r':'l'),
      knee:relative(rest(thigh),rest(shin)),ankle:relative(rest(shin),rest(boot))}
  })
  for(let i=0;i<=40;i++){
    const t=i/40
    const ramp=(a,b)=>MathUtils.smoothstep(t,a,b)
    const weight=ramp(0,.27)*(1-ramp(.69,1))
    // Let the thigh start down before opening the knee. The rising
    // heel then passes behind the knee instead of dropping with it.
    const chamber=ramp(.06,.34)*(1-ramp(.623,.928))
    const curl=ramp(.06,.34)*(1-ramp(.713,.948))
    const snap=ramp(.301,.48)*(1-ramp(.497,.715))
    const load=ramp(0,.14)*(1-ramp(.14,.32))
    // Both clips share the pose through the last possible contact.
    // With no opposing impulse the hip keeps turning, the shin follows,
    // then the chest takes up the remaining turn over the planted toe.
    const carry=round&&miss?ramp(.56,.656)*(1-ramp(.656,.832)):0
    const sweepThrough=round&&miss?ramp(.56,.673)*(1-ramp(.673,.813)):0
    const follow=round&&miss?ramp(.583,.706)*(1-ramp(.706,.898)):0
    // On a missed push kick the heel travels straight on. Keep the
    // first sample after the contact window identical as well so
    // interpolation cannot change a possible hit. Fold the heel back
    // while the thigh is still raised before stepping down.
    const pass=!round&&miss?ramp(.575,.641)*(1-ramp(.641,.739)):0
    const foldBack=!round&&miss?ramp(.658,.741)*(1-ramp(.741,.894)):0
    const pivot=(round?1.23:.46)*ramp(.146,.453)*(1-ramp(.546,.883))+.135*carry
    // Let the pelvis lead. The ribs stay wound against it through the
    // chamber, then carry on turning while the knee starts to fold.
    const coil=round?ramp(.012,.173)*(1-ramp(.173,.366)):0
    const trail=round?ramp(.19,.506)*(1-ramp(.57,.846)):0
    const hips=pivot-.097*coil+.053*carry
    const chest=round?(rib?.71:.48)*trail-.162*coil+.224*follow:pivot*.38
    const gather=round?ramp(.62,.749)*(1-ramp(.75,.963)):0
    // As the shin folds back past vertical, the outward swing plane
    // would carry the heel in toward the standing calf. Unwind the
    // whole hinge toward the line of travel before the boot descends.
    const sweep=rib?-1.34+1.51*ramp(.19,.53)-.98*ramp(.56,.77):round?-1.12+1.27*ramp(.22,.54)-.83*ramp(.56,.76):-.12
    const square=round?ramp(.632,.811):0
    let arc=MathUtils.lerp(sweep,-.105,square)+(rib?.258:.218)*sweepThrough
    const retract=round?ramp(.65,.778)*(1-ramp(.778,.932)):0
    const bank=ramp(.14,.415)*(1-ramp(.57,.855))
    const lean=rib?.12+.17*bank:round?.18+.31*bank:.12
    const pose={
      pelvis:turn(-.11,hips,lean*.5),
      spine_01:turn(-.16+.048*gather,round?hips*.63+chest*.37:pivot*.78,-lean*.6),
      spine_02:turn(-.26+.082*gather-.06*pass+.08*foldBack,round?hips*.28+chest*.72:pivot*.55,-lean),
      spine_03:turn((rib?-.105:-.3)+.108*gather+.063*coil-.088*pass+.126*foldBack,chest,-lean),
      Head:turn(.16+.038*gather,-.07+.044*coil+.052*follow,-lean*.3),
      thigh_l:point(.085,-1,.11+.3*load,-pivot*.6),
      calf_l:point(.09,-1,-.24-.38*load,-pivot*.64),
      foot_l:turn(0,.18+pivot,0)
    }
    let pitch=.48+chamber*(rib?.995:1.18)+snap*(rib?.43:round?.62:.24)-.112*retract+.067*carry+.09*pass+.13*foldBack
    let knee=.96+.84*curl-(rib?1.48:1.62)*snap+.318*retract-.36*pass+.282*foldBack
    const bankIn=ramp(.135,.354)
    const bankOut=1-ramp(miss?.552:.51,miss?.755:.705)
    let roll=round?bankIn*bankOut*(1.245-.413*snap):0
    if(capture){
      const sample=capture(t)
      // The supporting foot is measured in the same frame as the
      // strike. Follow its horizontal heading through the pivot,
      // fading out if the toe points down or the performer steps away.
      if(sample.sole){
        const {x,z}=sample.sole
        const heading=.18+pivot
        const delta=Math.atan2(x,z)-heading
        const angle=Math.atan2(Math.sin(delta),Math.cos(delta))
        const trust=MathUtils.smoothstep(Math.hypot(x,z),.38,.8)*
          (1-MathUtils.smoothstep(Math.abs(angle),.94,1.64))
        const plant=ramp(.125,.322)*(1-ramp(miss?.552:.643,.842))
        const yaw=heading+plant*trust*MathUtils.clamp(angle,-.48,.57)
        pose.foot_l=turn(0,yaw,0)
        // Rotate the bend around the equal-length clip's leg axis.
        // The live rig pins the ankle using its own segment lengths.
        const upper=down.clone().applyQuaternion(pose.thigh_l)
        const lower=down.clone().applyQuaternion(pose.calf_l)
        const axis=upper.clone().add(lower).normalize()
        const bend=upper.clone().projectOnPlane(axis).normalize()
        const toe=new Vector3(Math.sin(yaw),0,Math.cos(yaw)).projectOnPlane(axis).normalize()
        const sweep=Math.atan2(axis.dot(bend.clone().cross(toe)),bend.dot(toe))
        const steer=new Quaternion().setFromAxisAngle(axis,plant*.58*sweep)
        for(const [segment,dir] of [[pose.thigh_l,upper],[pose.calf_l,lower]]){
          const target=dir.clone().applyQuaternion(steer)
          segment.premultiply(new Quaternion().setFromUnitVectors(dir,target))
        }
      }
      // Follow the performer's counterbalance without rotating the
      // pelvis, the kick target or the planted leg. Ease back into the
      // authored follow-through on a miss. Mirror with the legs below.
      if(sample.torso?.y>.42){
        const axis=new Vector3()
        for(const segment of [pose.spine_01,pose.spine_02,pose.spine_03])
          axis.add(new Vector3(0,1,0).applyQuaternion(segment))
        const tilt=new Quaternion().setFromUnitVectors(axis.normalize(),sample.torso)
        const angle=2*Math.acos(MathUtils.clamp(tilt.w,-1,1))
        const followThrough=miss?1-.67*ramp(.575,.7):1
        const blend=ramp(.04,.23)*(1-ramp(.75,.956))*followThrough*
          MathUtils.smoothstep(sample.torso.y,.42,.65)*Math.min(.69,.215/Math.max(.001,angle))
        for(const [key,share] of [['spine_01',.52],['spine_02',.93],['spine_03',1],['Head',.24]])
          pose[key].premultiply(new Quaternion().slerp(tilt,blend*share))
        // Turn around the tilted spine so the shoulder sweep doesn't
        // undo the lean. Keep the eyes on target and the hips free to
        // finish the pivot even as the upper body starts to unwind.
        if(sample.across){
          const up=new Vector3(0,1,0).applyQuaternion(pose.spine_03)
          const lateral=new Vector3(1,0,0).applyQuaternion(pose.spine_03)
          const measured=sample.across.clone().projectOnPlane(up)
          const trust=MathUtils.smoothstep(measured.length(),.45,.84)
          const sine=up.dot(lateral.cross(measured.normalize()))
          const twist=.43*Math.tanh(2*sine)*trust*followThrough*
            ramp(.055,.275)*(1-ramp(.66,.935))
          for(const [key,share] of [['spine_01',.22],['spine_02',.62],['spine_03',1]])
            pose[key].premultiply(new Quaternion().setFromAxisAngle(up,twist*share))
        }
      }
      // Keep target alignment authoritative through the contact window.
      // Preserve the longer follow-through when a strike misses.
      const strength=.86*ramp(.065,.19)*(1-ramp(.78,.952))*
        (1-.83*ramp(.36,.466)*(1-ramp(.555,.638)))*(miss?1-.59*ramp(.575,.67):1)
      const adapt=(pose,actual,limit)=>pose+strength*MathUtils.clamp(actual-pose,-limit,limit)
      pitch=adapt(pitch,sample.pitch,.43)
      knee=adapt(knee,sample.knee,.61)
      const delta=sample.arc-arc
      arc+=strength*MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.37,.37)*
        MathUtils.smoothstep(sample.pitch,.33,.92)
      if(round&&sample.hinge){
        // Compare the captured bend axis with local +X after aiming
        // the thigh. The signed sine stays continuous across half turns.
        // Keep the boot on its authored line during impact and planting.
        const swing=turn(-pitch,arc,0).multiply(turn(0,roll,0))
        const axis=sample.hinge.clone().applyQuaternion(swing.invert())
        const free=ramp(.12,.27)*(1-ramp(.34,.43)+ramp(.57,.69))*(1-ramp(.77,.87))
        roll-=axis.z*strength*free*.72
      }
    }
    // Swing the entire bent leg from the hip. The yaw places the
    // knee on its arc and the local thigh roll turns the hinge plane.
    // Roll out of the chamber before the heel passes the planted leg.
    pose.thigh_r=turn(-pitch,arc,0).multiply(turn(0,roll,0))
    // Flex only around the thigh's lateral axis. Interpolating a
    // separate world-space shin pose also twisted the knee under load.
    const shin=pose.thigh_r.clone().multiply(turn(knee,0,0))
    pose.calf_r=shin
    // Take up the extra bend at the ankle so the toe doesn't spear
    // downward while the heel passes behind the supporting foot.
    // Work in the shin frame for both kicks. A push kick has no thigh
    // roll, so undo its net pitch to recover the authored ankle angle.
    let ankle=round?1.22*curl*(1-.35*ramp(.54,.74))-.36*retract
      :.38-1.41*snap-.45*pass+.18*foldBack+pitch-knee
    if(capture?.anklePitch){
      // Let the foot unfold with the captured shin, then yield to the
      // contact pose before the pad reaches the guard. On a miss keep
      // the longer follow-through and blend back before touchdown.
      const airborne=ramp(.15,.295)*(1-ramp(.737,.855))
      const contact=ramp(.32,.425)*(1-ramp(.565,.685))
      const free=airborne*(1-contact)*(miss?1-.56*ramp(.575,.661):1)
      const measured=MathUtils.clamp(capture.anklePitch(t),-.42,.92)
      ankle+=free*.84*MathUtils.clamp(measured-ankle,-.84,.84)
    }
    pose.foot_r=shin.clone().multiply(turn(ankle,0,0))
    const counter=round?turn(.32,-1.12*snap,1.08*snap):turn(.1,-.23,.1)
    // Reflect the front kick into the lead leg before blending with
    // the original guard. Mirroring quaternions preserves bone lengths.
    if(!round){
      const reflected={}
      for(const [name,q] of Object.entries(pose)){
        const side=name.replace(/_[lr]$/,s=>s==='_l'?'_r':'_l')
        reflected[side]=new Quaternion(q.x,-q.y,-q.z,q.w)
      }
      Object.assign(pose,reflected)
    }
    // Blend flexion relative to the parent segment. Separate shortest
    // paths in character space can turn the shin away from the thigh
    // as the raised knee folds back into the starting stance.
    if(weight>0&&weight<1)for(const chain of chains){
      const {thigh:thighKey,shin:shinKey,boot:bootKey}=chain
      const thigh=rest(thighKey).slerp(pose[thighKey],weight)
      result[thighKey].push(thigh.toArray())
      const flex=relative(pose[thighKey],pose[shinKey])
      const calf=thigh.multiply(chain.knee.clone().slerp(flex,weight))
      result[shinKey].push(calf.toArray())
      // The planted boot keeps its ground heading in character space.
      // Only the airborne boot follows the returning shin.
      if(chain.striking){
        const ankle=relative(pose[shinKey],pose[bootKey])
        result[bootKey].push(calf.multiply(chain.ankle.clone().slerp(ankle,weight)).toArray())
      }
    }
    // Clavicles inherit the chest turn. Preserve their offsets in
    // the starting guard, then roll just the trailing shoulder back.
    const shoulderFrame=pose.spine_03.clone().multiply(restChest)
    const reach=ramp(.2,.51)*(1-ramp(.56,.87))
    for(const key of Object.keys(result)){
      if(result[key].length>i)continue
      if(key==='root'){
        result.root.push(guard.root[0].slice())
        continue
      }
      const base=new Quaternion().fromArray(guard[key][0])
      if(key.startsWith('clavicle_')){
        const right=key.endsWith('_r')
        const roll=round
          ?turn(0,right?-.185*reach:-.078*bank,right?.109*reach:.063*bank)
          :turn(0,right?.04*reach:.075*reach,right?-.056*reach:0)
        pose[key]=shoulderFrame.clone().multiply(roll).multiply(base)
      }
      if(/arm_r|hand_r/.test(key))pose[key]=(round?counter:turn(-.11,-.14,-.02)).clone().multiply(base)
      if(/arm_l|hand_l/.test(key))pose[key]=(round?turn(-.15,.23,.06):turn(.26,.35,-.24)).multiply(base)
      result[key].push((pose[key]?base.slerp(pose[key],weight):base).toArray())
    }
  }
  return result
}
