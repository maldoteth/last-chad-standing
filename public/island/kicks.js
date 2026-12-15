import {Quaternion,Vector3,MathUtils,Euler} from 'three'

// Character-space rotations share the jab's starting guard. Swing and
// extension are separate so the knee leads both the strike and recovery.
const turn=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const down=new Vector3(0,-1,0)
function point(x,y,z,roll=0){
  const axis=new Vector3(x,y,z).normalize()
  return new Quaternion().setFromAxisAngle(axis,roll).multiply(new Quaternion().setFromUnitVectors(down,axis))
}
export function kickClip(guard,round){
  const result=Object.fromEntries(Object.keys(guard).map(key=>[key,[]]))
  for(let i=0;i<=40;i++){
    const t=i/40
    const ramp=(a,b)=>MathUtils.smoothstep(t,a,b)
    const weight=ramp(0,.27)*(1-ramp(.69,1))
    const chamber=ramp(.06,.34)*(1-ramp(.64,.91))
    const snap=ramp(.31,.5)*(1-ramp(.52,.72))
    const load=ramp(0,.14)*(1-ramp(.14,.32))
    const pivot=(round?1.23:.46)*ramp(.13,.49)*(1-ramp(.57,.93))
    const arc=round?-.96+.99*ramp(.24,.51)-.6*ramp(.52,.76):-.12
    const lean=round?.39:.12
    const pose={
      pelvis:turn(-.11,pivot,lean*.5),
      spine_01:turn(-.16,pivot*.78,-lean*.6),
      spine_02:turn(-.26,pivot*.55,-lean),
      spine_03:turn(-.3,pivot*.38,-lean),
      Head:turn(.16,-.07,-lean*.3),
      thigh_l:point(.085,-1,.11+.3*load,-pivot*.6),
      calf_l:point(.09,-1,-.24-.38*load,-pivot*.64),
      foot_l:turn(0,.18+pivot,0)
    }
    const pitch=.48+chamber*1.18+snap*(round?.62:.24)
    const knee=.96+.84*chamber-1.62*snap
    const leg=a=>point(Math.sin(arc)*Math.sin(a),-Math.cos(a),Math.cos(arc)*Math.sin(a),round?-.85*snap:0)
    pose.thigh_r=leg(pitch)
    pose.calf_r=leg(pitch-knee)
    pose.foot_r=turn(-.26-(round?1.4:.38)*snap,arc,round?-.85*snap:0)
    const counter=round?turn(.23,-.8*snap,.81*snap):turn(.1,-.23,.1)
    for(const key of Object.keys(result)){
      if(key==='root'){
        result.root.push(guard.root[0].slice())
        continue
      }
      const base=new Quaternion().fromArray(guard[key][0])
      if(/arm_r|hand_r/.test(key))pose[key]=counter.clone().multiply(base)
      if(/arm_l|hand_l/.test(key))pose[key]=turn(-.15,.23,.06).multiply(base)
      result[key].push((pose[key]?base.slerp(pose[key],weight):base).toArray())
    }
  }
  return result
}
