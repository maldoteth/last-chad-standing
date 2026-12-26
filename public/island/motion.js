import * as T from 'three'
import {footprints} from './soles.js'
import {land as ground,earth,riverUnderpass,groundBelowSpan} from './field.js'
import {keys,clips,sample,frameSet} from './moves.js'
import {mass as heft,ragdoll} from './ragdoll.js'
import {formOf,forms,leadKick,aimsLow,limb,strikeAt,twice,kneeing,tumbling} from './styles.js'

const Q=T.Quaternion,V=T.Vector3
const {clamp,lerp,smoothstep}=T.MathUtils
const up=new V(0,1,0),ahead=new V(0,0,1),axisX=new V(1,0,0),axisZ=ahead,identity=new Q()
const id=Object.fromEntries(keys.map((key,i)=>[key,i]))
const above={spine_01:'pelvis',spine_02:'spine_01',spine_03:'spine_02',neck:'spine_03',Head:'neck',
  clavicle:'spine_03',upperarm:'clavicle',lowerarm:'upperarm',hand:'lowerarm',
  thigh:'pelvis',calf:'thigh',foot:'calf',toe:'foot'}
const parents=keys.map(key=>{
  const [name,side]=/_[lr]$/.test(key)?[key.slice(0,-2),key.slice(-2)]:[key,'']
  const p=above[name]
  return p?id[p]??id[p+side]:-1
})
const sides=['_l','_r']
const upperBody=keys.map(key=>/spine|neck|Head|clavicle|arm|hand/.test(key))
const armKeys=keys.map(key=>/clavicle|arm|hand/.test(key))
// The recorded ankle sits this far above the floor, in leg lengths.
const ankleRest=.1073,toeRest=.0375
// When the kicking foot is back on the floor, shared with the landing
// camera and sound.
const plants={Side:.92,Axe:.74,Crescent:.85,Back:.87,Switch:.83,Double:.97,Compass:.82,Flying:.68,Knee:.77,Cartwheel:.68}
export const kickPlant=a=>plants[forms[a.form]]??(a.rib?.8:a.round?.94:.72)
export const kickSettle=.196

// The move that carries each attack, and where its wind-up ends.
const spins={0:'Tornado',4:'SpinBack',7:'Compass'}
function moveFor(f,a){
  if(forms[a.form])return forms[a.form]
  if(a.kind==='k'){
    if(a.special&&spins[f.id])return spins[f.id]
    return a.rib?'Rib':a.round?'Round':a.special?'Teep':'Front'
  }
  return a.upper?'Upper':a.hook?a.high?'Hook':'BodyHook':a.cross?'Cross':'Jab'
}
const windShare=.44
// Frames between the two blows of a double kick.
const doubleGap=7
// Each fighter stands in their own way over the shared footwork: where the
// lead and rear fists sit from the head, how low the hips are, how far the
// chest leans, how much the body turns side on, how wide and how long the feet
// are set, how much they bounce and sway, and how lively the rhythm is.
const guards=[
  // Luchador: arms open, ready to grab.
  {lead:[.32,-.12,.36],rear:[-.31,-.1,.3],hold:.85,low:.05,lean:.08,turn:0,wide:1.3,long:.92,bob:0,sway:.02,pace:.92},
  // BMF Fighter: a brawler with his chest out and his hands low.
  {lead:[.24,-.27,.33],rear:[-.21,-.17,.2],hold:.8,low:.012,lean:-.03,turn:.06,wide:1.15,long:1,bob:.006,sway:.012,pace:1},
  // Dave: a wrestler, low and long with both hands out in front.
  {lead:[.16,-.3,.46],rear:[-.14,-.32,.36],hold:.85,low:.095,lean:.19,turn:0,wide:1.3,long:1.02,bob:0,sway:.014,pace:.86},
  // John: a boxer behind a tight, high guard, always on his toes.
  {lead:[.09,-.07,.22],rear:[-.09,-.06,.17],hold:.9,low:.022,lean:.09,turn:.05,wide:1,long:.95,bob:.016,sway:.022,pace:1.12},
  // BMF Blue: a kickboxer side on, the lead hand hanging low.
  {lead:[.2,-.38,.31],rear:[-.09,-.08,.15],hold:.85,low:0,lean:-.04,turn:-.24,wide:.85,long:1.12,bob:.014,sway:0,pace:1.06},
  // Malik: Muay Thai, tall and square with the long guard.
  {lead:[.12,.03,.46],rear:[-.12,.02,.15],hold:.85,low:-.02,lean:-.02,turn:.1,wide:1.1,long:.8,bob:.008,sway:0,pace:.9},
  // Mike: a heavyweight in the shoulder roll, one arm across the body.
  {lead:[.05,-.4,.2],rear:[-.09,-.05,.14],hold:.85,low:.014,lean:-.03,turn:-.2,wide:1.1,long:1.05,bob:0,sway:.018,pace:.92},
  // Luchador Azul: a high flyer who never stops swaying.
  {lead:[.29,.02,.33],rear:[-.27,-.25,.24],hold:.85,low:.05,lean:.05,turn:0,wide:1.3,long:.9,bob:.01,sway:.05,pace:1.1},
  // Based Chad: hands wide and low, walking forward.
  {lead:[.27,-.26,.4],rear:[-.25,-.22,.32],hold:.75,low:.045,lean:.1,turn:0,wide:1.25,long:1,bob:0,sway:.01,pace:.84},
  // Kayne Famooser: short, square and solid, elbows in.
  {lead:[.15,-.13,.37],rear:[-.14,-.12,.27],hold:.75,low:.02,lean:.05,turn:.06,wide:1.1,long:.95,bob:0,sway:0,pace:.82}
]
// Room past the wrist or ankle at contact: the rest of the fist or foot,
// then how far the face or the ribs stand out in front of the rival.
const past=(leg,name)=>leg?name==='Flying'?.42:/Front|Teep|Side|^Back$/.test(name)?.21:name==='Knee'?.2:.12:/^Body/.test(name)?.24:.23
const strikes={Jab:[0,0],Cross:[0,1],Hook:[0,0],BodyHook:[0,0],Upper:[0,1],Front:[1,0],Teep:[1,0],Round:[1,1],Rib:[1,1],
  Side:[1,0],Axe:[1,0],Crescent:[1,1],Backfist:[0,0],BodyJab:[0,0],BodyCross:[0,1],Back:[1,0],Tornado:[1,1],SpinBack:[1,1],
  Switch:[1,0],Double:[1,0],Overhand:[0,1],Compass:[1,1],Flying:[1,0],Knee:[1,0],Superman:[0,1],Cartwheel:[1,1]}

export function bindMotion(model,bones,get,cc){
  const middle=['_l','_r'].map((s,i)=>get('middle_01'+s,'LR'[i]+'_Mid1'))
  const find=key=>{
    const side=key.slice(-1),prefix=side.toUpperCase()+'_'
    const name=key.slice(0,-2)
    switch(key){
      case 'pelvis':return get('pelvis','Hip')
      case 'spine_01':return get('spine_01','Waist')
      case 'spine_02':return get('spine_02','Spine01')
      case 'spine_03':return get('spine_03','Spine02')
      case 'neck':return get('neck_01','NeckTwist01')
      case 'Head':return get('head','Head')
    }
    if(name==='upperarm'){
      const arm=get(key,prefix+'Upperarm')
      return arm||bones.get(get('lowerarm_'+side,prefix+'Forearm').o.parent.name)
    }
    if(name==='toe')return get('ball_'+side,prefix+'ToeBase')
    return get(key,prefix+{clavicle:'Clavicle',lowerarm:'Forearm',hand:'Hand',thigh:'Thigh',calf:'Calf',foot:'Foot'}[name])
  }
  const bone=keys.map(find),home=bone.map(b=>b.p.clone())
  const direction=(a,b)=>home[b].clone().sub(home[a]).normalize()
  // Each limb rests at its own slope. Turn it onto the axes of the
  // recorded T pose before applying a recorded rotation.
  const fix=keys.map((key,k)=>{
    const side=key.slice(-2),s=side==='_l'?1:-1
    const out=new V(s,0,0),down=new V(0,-1,0)
    const turn=(from,to)=>new Q().setFromUnitVectors(from,to)
    if(key.startsWith('upperarm'))return turn(direction(k,id['lowerarm'+side]),out)
    if(key.startsWith('lowerarm'))return turn(direction(k,id['hand'+side]),out)
    if(key.startsWith('hand'))return turn(middle[s===1?0:1].p.clone().sub(home[k]).normalize(),out)
    if(key.startsWith('thigh'))return turn(direction(k,id['calf'+side]),down)
    if(key.startsWith('calf'))return turn(direction(k,id['foot'+side]),down)
    if(key.startsWith('foot')||key.startsWith('toe')){
      const line=direction(id['foot'+side],id['toe'+side])
      return new Q().setFromAxisAngle(up,-Math.atan2(line.x,line.z))
    }
    return new Q()
  })
  const parentRest=bone.map(b=>b.o.parent.getWorldQuaternion(new Q()).invert())
  const step=home.map((p,k)=>parents[k]<0?p.clone():p.clone().sub(home[parents[k]]))
  const legs=sides.map(s=>['thigh','calf','foot'].map(n=>bone[id[n+s]].o))
  const arms=sides.map(s=>['upperarm','lowerarm','hand'].map(n=>bone[id[n+s]].o))
  legs.forEach((leg,i)=>leg.push(home[id['foot'+sides[i]]].y))
  const legLength=home[id.thigh_l].distanceTo(home[id.calf_l])+home[id.calf_l].distanceTo(home[id.foot_l])
  const armLength=home[id.upperarm_l].distanceTo(home[id.lowerarm_l])+home[id.lowerarm_l].distanceTo(home[id.hand_l])
  const scale=home[id.Head].y/1.62
  const hipCentre=home[id.thigh_l].clone().lerp(home[id.thigh_r],.5).sub(home[id.pelvis])
  const targets={head:bone[id.Head].o,headHeight:home[id.Head].y,chest:bone[id.spine_03].o,arms,legs,
    knuckles:middle.map(b=>b.o)}
  const floorPoints=footprints(model,legs)
  const soleY=floorPoints.map(floor=>{const y=floor();return Number.isFinite(y)?y:0})
  const ankleY=sides.map((s,i)=>home[id['foot'+s]].y-soleY[i])
  const toeY=sides.map((s,i)=>home[id['toe'+s]].y-soleY[i])

  // Helper bones share the roll of a limb along its length and split
  // the bend at the knee and elbow, so the skin keeps its volume.
  const helpers=[]
  function helper(name,limb,kind){
    const b=bones.get(name)
    if(!b)return
    const main=bone[id[limb]],end=id[{upperarm:'lowerarm',lowerarm:'hand',thigh:'calf',calf:'foot'}[limb.slice(0,-2)]+limb.slice(-2)]
    const line=home[end].clone().sub(main.p),length=line.length()
    line.normalize()
    helpers.push({o:b.o,kind,k:id[limb],end,line,along:clamp(b.p.clone().sub(main.p).dot(line)/length,0,1),
      before:main.q.clone().invert(),after:b.q.clone()})
  }
  for(const s of sides){
    const side=s.slice(1),prefix='CC_Base_'+side.toUpperCase()+'_'
    for(const [limb,label] of [['upperarm','Upperarm'],['lowerarm','Forearm'],['thigh','Thigh']]){
      if(cc)for(const n of ['01','02'])helper(prefix+label+'Twist'+n,limb+s,limb==='lowerarm'?'tip':'root')
      else helper(limb+'_twist_01'+s,limb+s,limb==='lowerarm'?'tip':'root')
    }
    if(cc){
      helper(prefix+'ElbowShareBone','lowerarm'+s,'share')
      helper(prefix+'KneeShareBone','calf'+s,'share')
    }
  }
  for(const h of helpers){
    const next=helpers.filter(o=>o!==h&&o.k===h.k&&o.kind===h.kind&&o.along>h.along+.05).map(o=>o.along)
    h.centre=(h.along+Math.min(1,...next))/2
  }

  // Pose state. `rel` holds each joint against its parent, `world` the
  // turn in fighter space, `full` the change from the bind pose.
  const rel=keys.map(()=>new Q()),world=keys.map(()=>new Q()),full=keys.map(()=>new Q())
  const add=keys.map(()=>new Q()),at=keys.map(()=>new V())
  const shown=keys.map(()=>new Q()),gap=keys.map(()=>new Q())
  const hips=new V(),shownHips=new V(),gapHips=new V(),toes=[new V(),new V()],lift=[0,0],down=[1,1]
  const main=frameSet(),second=frameSet()
  const q1=new Q(),q2=new Q(),v1=new V(),v2=new V(),v3=new V()

  function relative(set,out,open=1){
    for(let k=0;k<keys.length;k++){
      const p=parents[k]
      if(p<0)out[k].copy(set.turn[k])
      else out[k].copy(set.turn[p]).invert().multiply(set.turn[k])
    }
    if(open)posture(out,open)
  }
  // The performer carries the shoulders high and the chin far forward.
  // On these builds that buries the neck, so stand them up: part of the
  // shrug goes, the arms keep their direction, the back and neck open.
  const slack=new Q(),loose=new Q()
  function posture(out,open){
    for(const key of ['spine_02','spine_03','neck']){
      // Either sign of a quaternion is the same turn. Read the short way.
      const q=out[id[key]],pitch=2*Math.atan(q.x/(q.w||1e-6))
      if(pitch>0)q.multiply(slack.setFromAxisAngle(axisX,-pitch*(key==='neck'?.45:.3)*open))
    }
    for(const side of sides){
      const c=out[id['clavicle'+side]],arm=out[id['upperarm'+side]]
      loose.copy(c)
      c.slerp(identity,.55*open)
      arm.premultiply(loose.premultiply(slack.copy(c).invert()))
    }
  }
  const spare=keys.map(()=>new Q())
  function pelvisAt(clip,set,out){
    if(clip.offset)return out.copy(set.hips).multiplyScalar(home[id.pelvis].y/.92).add(home[id.pelvis])
    out.set(set.hips.x*legLength,(set.hips.y-ankleRest)*legLength+(ankleY[0]+ankleY[1])/2,set.hips.z*legLength)
    return out.sub(v3.copy(hipCentre).applyQuaternion(set.turn[0]))
  }
  function take(name,frame){
    const clip=clips[name]
    sample(clip,frame,main)
    // Pushing off the floor takes the whole reach of the arms and back.
    relative(main,rel,name==='Press'?smoothstep(frame/(clip.count-1),.45,.9):1)
    pelvisAt(clip,main,hips)
    for(let i=0;i<2;i++){
      toes[i].copy(main.toes[i]).multiplyScalar(legLength)
      lift[i]=Math.max(0,main.toes[i].y-toeRest)*legLength
      down[i]=main.down[i]
    }
  }
  // Where each strike lands on this body, and how far the performer had
  // wandered by the end of the take.
  const landing={},wander={}
  const standing=new V()
  function survey(){
    for(const name of ['Rise','Press']){
      take(name,0)
      v1.copy(up).applyQuaternion(rel[0])
      risers[name]={from:hips.clone().setY(0),head:Math.atan2(v1.x,v1.z)}
    }
    take('Guard',0)
    standing.copy(hips)
    for(const [name,[leg,i]] of Object.entries(strikes)){
      const clip=clips[name]
      take(name,clip.count-1)
      wander[name]=new V().copy(hips).sub(standing).setY(0)
      take(name,clip.contact)
      compose()
      landing[name]=at[id[(name==='Knee'?'calf':leg?'foot':'hand')+sides[i]]].clone()
    }
  }
  // The distance at which a strike lands at full stretch.
  targets.range=(f,a)=>{
    const name=moveFor(f,a)
    return landing[name]?landing[name].z+past(strikes[name][0],name):null
  }
  const warp=new V(),warpGoal=new V()
  // Bring the recorded strike to the rival's actual distance, then end
  // the recovery back over the fighter's own spot.
  function space(f,name,frame,dt){
    warpGoal.set(0,0,0)
    if(strikes[name]&&(f.attack||f.wind)){
      const clip=clips[name],rival=(f.attack||f.wind).target
      const gap=Math.hypot(rival.p.x-f.p.x,rival.p.z-f.p.z)
      const pad=past(strikes[name][0],name)
      const into=smoothstep(frame,0,clip.contact*.92)*(1-smoothstep(frame,clip.contact+1,clip.contact+(clip.count-clip.contact)*.7))
      const home=smoothstep(frame,clip.contact+1,clip.contact+(clip.count-clip.contact)*.85)
      if(gap<2.2)warpGoal.set(clamp(-landing[name].x,-.16,.16),0,clamp(gap-pad-landing[name].z,-.2,.3)).multiplyScalar(into)
      warpGoal.addScaledVector(wander[name],-home)
    }
    if(dt)warp.lerp(warpGoal,1-Math.exp(-dt*24))
    else warp.copy(warpGoal)
    hips.add(warp)
    for(const toe of toes)toe.add(warp)
  }
  function mixIn(name,frame,weight,only=null,feet=true,stride=null){
    if(weight<=0)return
    const clip=clips[name]
    sample(clip,frame,second)
    // Longer or shorter steps about the middle of each foot's path.
    if(stride)second.toes.forEach((toe,i)=>{
      const {x,z}=stride.middle[i]
      toe.x=x+(toe.x-x)*stride.reach;toe.z=z+(toe.z-z)*stride.reach
    })
    if(stride)second.hips.y+=stride.rise
    relative(second,spare)
    for(let k=0;k<keys.length;k++)if(!only||only[k])rel[k].slerp(spare[k],weight)
    if(!feet)return
    hips.lerp(pelvisAt(clip,second,v1),weight)
    for(let i=0;i<2;i++){
      toes[i].lerp(v1.copy(second.toes[i]).multiplyScalar(legLength),weight)
      lift[i]=lerp(lift[i],Math.max(0,second.toes[i].y-toeRest)*legLength,weight)
      if(weight>.5)down[i]=second.down[i]
    }
  }
  // Recorded fight steps in, out and to either side. The cycle follows
  // the ground covered, so a planted foot stays where it is.
  const gaits=[['Advance',0,1],['Retreat',0,-1],['StepLeft',1,0],['StepRight',-1,0]].map(([name,x,z])=>{
    const clip=clips[name],cycle=clip.count-1,middle=[new V(),new V()]
    let low=0
    for(let i=0;i<cycle;i++){
      sample(clip,i,second)
      low+=second.hips.y/cycle
      middle.forEach((m,j)=>m.addScaledVector(second.toes[j],1/cycle))
    }
    // The performer drops into a crouch to step. Walk nearer the height
    // of the stance.
    sample(clips.Guard,0,second)
    return {name,x,z,cycle,middle,rise:Math.max(0,second.hips.y-low)*.72,speed:clip.speed*legLength,share:0,at:0,reach:1}
  })
  let gait=null
  function tread(f,velocity,travelled,amount,dt){
    v1.copy(velocity).applyQuaternion(q1.copy(f.root.quaternion).invert())
    const {x,z}=v1,speed=Math.hypot(x,z)
    let best=null,most=0
    if(amount>0)for(const g of gaits){
      const pull=(g.x*x+g.z*z)*(g===gait?1.35:1)
      if(pull>most){most=pull;best=g}
    }
    if(best&&best!==gait){gait=best;if(best.share<.05)best.at=0}
    let total=0
    for(const g of gaits){
      g.share=dt?lerp(g.share,g===gait?amount:0,1-Math.exp(-dt*13)):0
      if(g.share<.004){g.share=0;continue}
      if(g===gait)g.reach=lerp(g.reach,clamp(Math.sqrt(speed/g.speed),.72,1.24),1-Math.exp(-dt*10))
      g.at=(g.at+travelled*30/(g.speed*g.reach))%g.cycle
      total+=g.share
    }
    let sum=Math.max(0,1-total)
    for(const g of gaits)if(g.share){
      sum+=g.share
      mixIn(g.name,g.at,g.share/sum,null,true,g)
    }
    return Math.min(1,total)
  }
  function compose(){
    for(let k=0;k<keys.length;k++){
      const p=parents[k]
      if(p<0)world[k].copy(rel[k])
      else world[k].multiplyQuaternions(world[p],rel[k])
      if(add[k].w<1)world[k].premultiply(add[k])
      full[k].multiplyQuaternions(world[k],fix[k])
      if(p<0)at[k].copy(hips)
      else at[k].copy(step[k]).applyQuaternion(full[p]).add(at[p])
    }
  }
  function follow(k){
    // Refresh one joint after its parent has moved.
    const p=parents[k]
    world[k].multiplyQuaternions(world[p],rel[k])
    full[k].multiplyQuaternions(world[k],fix[k])
    at[k].copy(step[k]).applyQuaternion(full[p]).add(at[p])
  }
  function write(){
    for(let k=0;k<keys.length;k++){
      const p=parents[k],o=bone[k].o
      o.quaternion.copy(parentRest[k])
      if(p>=0)o.quaternion.multiply(q1.copy(full[p]).invert())
      o.quaternion.multiply(full[k]).multiply(bone[k].q).normalize()
    }
    model.position.copy(at[0]).sub(home[0])
    for(const h of helpers){
      if(h.kind==='share')q1.copy(full[h.k]).invert().multiply(q2.copy(full[parents[h.k]]).slerp(full[h.k],.5))
      else{
        const [a,b]=h.kind==='root'?[parents[h.k],h.k]:[h.k,h.end]
        q1.copy(full[a]).invert().multiply(full[b])
        // Isolate the roll about the bone from the swing.
        const along=q1.x*h.line.x+q1.y*h.line.y+q1.z*h.line.z
        let roll=2*Math.atan2(along,q1.w)
        roll-=2*Math.PI*Math.round(roll/(2*Math.PI))
        // Roll loses its meaning past a half turn or when an arm folds
        // right across the chest. Fade it there so the skin cannot flip.
        roll*=(1-smoothstep(Math.abs(roll),2.3,3.1))*smoothstep(Math.hypot(along,q1.w),.15,.45)
        q1.setFromAxisAngle(h.line,h.kind==='root'?roll*(h.centre-1):roll*h.centre)
      }
      h.o.quaternion.copy(h.before).multiply(q1).multiply(h.after)
    }
  }
  const bend=(key,axis,angle)=>{
    if(angle)add[id[key]].premultiply(q1.setFromAxisAngle(axis,angle))
  }
  // Share a lean over the whole spine instead of folding one joint.
  function curl(pitch,yaw=0,roll=0,neck=-.55){
    for(const [key,share] of [['spine_01',.3],['spine_02',.36],['spine_03',.34],['neck',neck*.5],['Head',neck*.5]]){
      bend(key,axisX,pitch*share)
      bend(key,up,yaw*share)
      bend(key,axisZ,roll*share)
    }
  }
  // Two-segment solve in fighter space. The recorded hinge decides
  // where the knee or elbow points; the lengths never change.
  const hinge=new V(),line=new V(),dir=new V(),basis=new T.Matrix4(),side=new V(),fore=new V()
  function aim(k,direction,axis,arm,s){
    // Rebuild the turn of a segment from its direction and hinge.
    if(arm){
      side.copy(direction).multiplyScalar(s)
      fore.copy(axis).multiplyScalar(-s)
      fore.addScaledVector(side,-fore.dot(side)).normalize()
      basis.makeBasis(side,fore,v3.crossVectors(side,fore))
    }else{
      fore.copy(direction).negate()
      side.copy(axis).addScaledVector(fore,-axis.dot(fore)).normalize()
      basis.makeBasis(side,fore,v3.crossVectors(side,fore))
    }
    world[k].setFromRotationMatrix(basis)
    full[k].multiplyQuaternions(world[k],fix[k])
  }
  // How each winner holds their arms, left and right: the upper arm, then
  // the forearm, each as out, up and forward.
  const flex=[[.93,.2,.2],[-.3,.93,.16]],wide=[[.72,.66,.12],[.4,.9,.1]],high=[[.42,.88,.2],[.12,.98,.1]]
  const poses=[null,[flex,flex],[wide,wide],[high,flex],[flex,flex],[flex,high],[wide,wide],null,[flex,flex],[high,high]]
  const grip=new V(),outward=new V(),collar=new V(),crest=new V()
  const elbow=new V(),bow=new V()
  let wrist=.06
  function reach(limb,i,goal,weight,twist=0,pole=null,track=0){
    if(weight<=0)return 0
    const arm=limb==='arm',s=i?-1:1,suffix=sides[i]
    const a=id[(arm?'upperarm':'thigh')+suffix],b=id[(arm?'lowerarm':'calf')+suffix],c=id[(arm?'hand':'foot')+suffix]
    const start=at[a],one=step[b].length(),two=step[c].length()
    const to=v1.copy(at[c]).lerp(goal,weight)
    line.copy(to).sub(start)
    const want=line.length(),d=clamp(want,Math.abs(one-two)+.02,(one+two)*.997)
    if(want<.001)return 0
    line.divideScalar(want)
    hinge.set(arm?0:1,arm?-s:0,0).applyQuaternion(world[a])
    if(twist)hinge.applyAxisAngle(line,twist)
    hinge.addScaledVector(line,-hinge.dot(line))
    if(track>0){
      // A loaded knee bends the way its foot points.
      fore.copy(ahead).applyQuaternion(world[c]).setY(0)
      bow.crossVectors(fore,line)
      if(bow.lengthSq()>.05&&hinge.lengthSq()>.05){
        bow.normalize();hinge.normalize()
        const off=Math.atan2(v2.crossVectors(hinge,bow).dot(line),hinge.dot(bow))
        const most=.14
        if(Math.abs(off)>most)hinge.applyAxisAngle(line,(off-Math.sign(off)*most)*track)
      }
    }
    if(arm){
      // Close to a straight line through the shoulder the recorded
      // hinge says little. Let the elbow hang naturally there instead.
      const sure=hinge.length()
      elbow.set(s*.45,-1,-.25)
      if(pole)elbow.copy(pole)
      bow.crossVectors(elbow,line)
      const w=(pole?1:1-smoothstep(sure,.25,.75))*smoothstep(weight,0,.6)
      if(w>0&&bow.lengthSq()>.0004)hinge.multiplyScalar(1-w).addScaledVector(bow.normalize(),w)
    }
    if(hinge.lengthSq()<.0004)return 0
    hinge.normalize()
    const angle=Math.acos(clamp((one*one+d*d-two*two)/(2*one*d),-1,1))
    const tip=q2.copy(world[c])
    dir.copy(line).applyAxisAngle(hinge,-angle)
    aim(a,dir,hinge,arm,s)
    at[b].copy(start).addScaledVector(dir,one)
    v2.copy(line).multiplyScalar(d).add(start)
    dir.copy(v2).sub(at[b]).normalize()
    aim(b,dir,hinge,arm,s)
    at[c].copy(v2)
    world[c].copy(tip)
    full[c].multiplyQuaternions(world[c],fix[c])
    if(!arm)follow(id['toe'+suffix])
    return want-d
  }

  // Damped springs carry the shock of a blow through the body on top
  // of whatever move is playing.
  const shock={pitch:[0,0],yaw:[0,0],roll:[0,0],nod:[0,0],turn:[0,0],tilt:[0,0],x:[0,0],z:[0,0],y:[0,0]}
  const stiffness={pitch:13,yaw:13,roll:13,nod:17,turn:17,tilt:16,x:10,z:10,y:12}
  function settle(dt){
    for(const key in shock){
      const s=shock[key],w=stiffness[key]
      for(let left=dt;left>0;left-=.008){
        const h=Math.min(.008,left)
        s[1]+=(-w*w*s[0]-1.15*w*s[1])*h
        s[0]+=s[1]*h
      }
    }
  }
  const kick=(key,amount)=>{shock[key][1]+=amount*stiffness[key]}
  let lastFooting=null,lastGuard=null,lastSwept=null,lastWall=null,rocked=null,flung=0,winded=0,splayed=0
  function absorb(f){
    const local=v=>v.clone().applyQuaternion(q1.copy(f.root.quaternion).invert())
    if(f.footing&&f.footing!==lastFooting&&f.stun>0){
      const blow=local(f.footing.impulse),force=(f.footing.response??1)*(f.footing.heavy?1.28:1)
      // The head goes the way the blow was travelling.
      const across=Math.abs(blow.x)>.1?Math.sign(blow.x)*Math.min(1,Math.abs(blow.x)*2.2):0
      rocked={age:0,body:!!f.bodyHit,across,rise:clamp((f.footing.lift??0)*1.6,0,1),
        force:clamp(force*(f.footing.heavy?1.3:1.18),.85,1.75),long:Math.max(.3,f.stun*1.35),heavy:f.stun>.26}
      if(f.bodyHit){
        kick('pitch',.2*force);kick('nod',.12*force);kick('roll',-.3*blow.x*force)
        kick('z',.1*blow.z*force);kick('x',.1*blow.x*force);kick('y',-.07*force)
      }else{
        kick('nod',.6*blow.z*force);kick('turn',.5*across*force);kick('tilt',-.5*blow.x*force)
        kick('pitch',.25*blow.z*force);kick('roll',-.2*blow.x*force)
        kick('z',.17*blow.z*force);kick('x',.19*blow.x*force);kick('y',-.09*force)
      }
    }
    lastFooting=f.footing
    if(f.swept&&f.swept!==lastSwept&&f.stun>0)rocked={turned:true,age:0,across:f.swept.across}
    lastSwept=f.swept
    const wall=f.splat?.hit?f.splat:null
    if(wall&&wall!==lastWall){rocked={wall,age:0};kick('y',-.12)}
    lastWall=wall
    if(f.guardImpact&&f.guardImpact!==lastGuard){
      const hit=f.guardImpact,blow=local(hit.impulse),force=(hit.response??1)*(hit.kick?1:.62)
      kick('pitch',(hit.low?.36:-.26)*force);kick('yaw',.42*(hit.turn||0)*force);kick('roll',-.42*blow.x*force)
      kick('z',.15*blow.z*force);kick('x',.13*blow.x*force);kick('y',-.1*force);kick('nod',.2*force)
    }
    lastGuard=f.guardImpact
  }

  // A clean hit takes over the upper body: the struck part gives first, the
  // rest is dragged after it, the hands fly off the guard and come back.
  function rock(f,dt){
    flung=winded=splayed=0
    if(!rocked)return
    if(f.attack&&!f.attack.swept||f.fall>0||f.down!=null||f.heldBy||f.evade>0){rocked=null;return}
    const {body,across,rise,force,long,heavy}=rocked,t=rocked.age+=dt
    const wave=(from,up,stay,back)=>smoothstep(t,from,from+up)*(1-smoothstep(t,from+up+stay,from+up+stay+back))
    if(rocked.turned){
      // Pulled round after their own arm, chest open, hands out of place.
      const lurch=wave(0,.13,.2,.36)
      curl(.62*lurch,1.05*across*lurch,-.3*across*lurch,.15)
      bend('neck',axisX,.1*lurch);bend('Head',axisX,.08*lurch)
      hips.x+=.13*across*lurch*scale;hips.z+=.12*lurch*scale;hips.y-=.09*lurch*scale
      flung=.7*lurch
      if(t>.72)rocked=null
      return
    }
    if(rocked.wall){
      // Flat against the wall: the head cracks back, then drops onto the
      // chest, the arms splay out and the knees give.
      const flat=(.6+.4*smoothstep(t,0,.04))*(1-smoothstep(t,.38,.68)),snap=1-smoothstep(t,.06,.2),slump=wave(.07,.14,.2,.34)
      curl(-.12*flat+.24*slump,.12*slump,.08*slump,0)
      bend('neck',axisX,-.25*snap+.26*slump);bend('Head',axisX,-.3*snap+.3*slump);bend('Head',axisZ,.14*slump)
      hips.y-=(.03*flat+.085*slump)*scale;hips.z-=.03*flat*scale
      splayed=flat
      if(t>.8)rocked=null
      return
    }
    // With a wall right behind there is no room to bend back.
    const room=f.splat?.3:1
    const first=wave(0,.05,.03+.12*long,.2+.35*long),then=wave(.03,.085,.05+.2*long,.24+.5*long)
    if(t>.4+long*1.2){rocked=null;return}
    if(body){
      // Folded over the glove or the foot, hips thrown back. A punch only
      // buckles them, a kick doubles them up, and the eyes stay on the rival.
      const fold=(heavy?.34:.25)*then*force
      curl(fold,.3*across*then,-.12*across*then,.12)
      bend('neck',axisX,-.3*fold);bend('Head',axisX,-.28*fold)
      hips.z-=(heavy?.065:.05)*then*force*scale;hips.y-=.022*then*scale;hips.x+=.07*across*then*scale
      winded=then*(heavy?.85:.5)
    }else{
      const back=((heavy?.54:.4)*(1-.45*Math.abs(across))+.4*rise)*(.4+.6*room)
      for(const [joint,share] of [['neck',.42],['Head',.58]]){
        bend(joint,axisX,-back*first*force*share)
        bend(joint,up,.95*across*first*force*share)
        bend(joint,axisZ,-.32*across*first*share)
      }
      curl((-(heavy?.36:.2)*then*force*(1-.35*Math.abs(across))-.16*rise*then)*room,.52*across*then*force,-.16*across*then,0)
      hips.z-=(heavy?.1:.05)*then*force*scale*room;hips.x+=.08*across*then*scale;hips.y-=(heavy?.02:.01)*then*scale
      flung=then*(heavy?.8:.4)
    }
  }
  // Where the hands go while the guard is broken.
  function loosen(){
    const most=Math.max(flung,winded,splayed)
    if(most<.02)return
    for(let i=0;i<2;i++){
      const s=i?-1:1
      if(splayed)fist.set(s*.43,i?-.3:-.2,.05).multiplyScalar(scale).add(at[id['upperarm'+sides[i]]])
      else if(flung)fist.set(s*(i?.2:.27),i?-.34:-.22,i?.1:.2).multiplyScalar(scale).add(at[id['upperarm'+sides[i]]])
      else fist.set(s*.1,-.02+.05*i,.24).multiplyScalar(scale).applyQuaternion(world[id.spine_02]).add(at[id.spine_02])
      reach('arm',i,fist.clone(),most,0,v3.set(s*.8,-1,-.35).clone())
    }
  }

  // Each foot holds its place until the move lifts it or the body has
  // drifted away, then takes a real step.
  const feet=sides.map(()=>({lock:new V(),yaw:0,planted:false,offset:new V(),turn:0,swing:null,weight:0,raise:0,flat:0,air:0}))
  const footYaw=i=>{
    dir.copy(ahead).applyQuaternion(world[id['foot'+sides[i]]])
    return Math.atan2(dir.x,dir.z)
  }
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  const velocity=new V(),lastBase=new V()
  let sink=0,floorShift=0
  function plant(f,dt,mode){
    const heading=f.root.rotation.y,inverse=q2.copy(f.root.quaternion).invert().clone()
    const paced=mode==='run'||mode==='step'
    const moving=paced?0:Math.min(5,Math.hypot(velocity.x,velocity.z))
    const goals=[]
    for(let i=0;i<2;i++){
      const foot=feet[i],other=feet[1-i]
      const want=v1.copy(toes[i]).setY(0).applyQuaternion(f.root.quaternion).add(f.p).clone()
      const yaw=footYaw(i)
      foot.raise=0
      if(mode==='air'||mode==='hop'){
        foot.planted=false;foot.swing=null
        foot.offset.multiplyScalar(Math.exp(-dt*14))
        foot.turn*=Math.exp(-dt*14)
      }else if(foot.swing){
        const s=foot.swing
        s.age+=dt
        const u=clamp(s.age/s.time,0,1),ease=u*u*(3-2*u)
        v2.copy(velocity).setY(0).multiplyScalar(.55*s.time)
        foot.offset.copy(s.from).lerp(v2,ease)
        foot.turn=s.turn*(1-ease)
        foot.raise=s.height*Math.sin(Math.PI*Math.min(1,u*1.06))
        if(u>=1||!down[i]&&u>.6){
          foot.swing=null
          foot.planted=!!down[i]
          foot.lock.copy(want).add(foot.offset);foot.yaw=heading+yaw+foot.turn
        }
      }else if(down[i]){
        if(!foot.planted){
          foot.planted=true
          foot.lock.copy(want).add(foot.offset);foot.yaw=heading+yaw+foot.turn
        }
        foot.offset.copy(foot.lock).sub(want).setY(0)
        if(paced&&foot.offset.length()>.14){
          // The stride already matches the ground. Let go of anything
          // left from an earlier stance instead of dragging that leg.
          foot.offset.setLength(lerp(.14,foot.offset.length(),Math.exp(-dt*22)))
          foot.lock.copy(want).add(foot.offset)
        }
        if(mode==='stance')foot.turn=wrap(foot.yaw-heading-yaw)
        else{
          foot.turn*=Math.exp(-dt*11)
          foot.yaw=heading+yaw+foot.turn
        }
        if(mode==='act'||rocked){
          // The ball of the foot drags along under a lunge.
          foot.offset.multiplyScalar(Math.exp(-dt*9))
          foot.lock.copy(want).add(foot.offset)
        }
        const drift=foot.offset.length()
        const limit=paced?.6:mode==='stance'?.1+.035*moving:.09
        if(drift>limit||Math.abs(foot.turn)>.52){
          const worse=other.planted?other.offset.length():0
          if(paced||drift>.85)foot.planted=false
          else if(!other.swing&&(drift>=worse-.02||Math.abs(foot.turn)>.52)){
            const time=clamp(.21-.022*moving,.12,.21)
            foot.swing={from:foot.offset.clone(),turn:foot.turn,age:0,time,height:.035+.055*Math.min(1,drift/.45)}
            foot.planted=false
          }else if(drift>limit*2.6)foot.lock.addScaledVector(foot.offset,-.3)
        }
      }else{
        foot.planted=false
        foot.offset.multiplyScalar(Math.exp(-dt*13))
        foot.turn*=Math.exp(-dt*13)
      }
      const held=foot.planted||foot.swing
      // The recorded steps skim the mat. Pick the feet up off real ground.
      foot.air=lerp(foot.air,mode==='step'&&!held&&other.planted?1:0,1-Math.exp(-dt*22))
      foot.weight=mode==='air'?0:clamp(foot.weight+dt*(held||mode==='step'?14:-12),0,1)
      if(mode!=='air'&&held)foot.weight=Math.max(foot.weight,.5)
      const toe=want.add(foot.offset)
      const floor=ground(toe.x,toe.z)-f.p.y
      goals.push({toe:toe.sub(f.p).applyQuaternion(inverse),floor:Math.abs(floor)<.5?floor:0,
        height:(foot.swing?foot.raise:foot.planted||mode==='step'?Math.min(lift[i],mode==='step'?.012:.07):lift[i])+.055*foot.air})
    }
    return goals
  }
  const slope=new Q(),normal=new V()
  function stand(f,goals,dt,dip){
    const flat=Math.max(stance,guard)
    const lowest=Math.min(goals[0].floor*feet[0].weight,goals[1].floor*feet[1].weight,0)
    floorShift=lerp(floorShift,lowest,1-Math.exp(-dt*16))
    hips.y+=floorShift
    // Lower the hips when a planted leg would otherwise overstretch.
    compose()
    const ankles=[]
    let need=0
    for(let i=0;i<2;i++){
      const foot=feet[i],suffix=sides[i],k=id['foot'+suffix],toe=id['toe'+suffix]
      foot.flat=lerp(foot.flat,foot.planted?flat:flat*.35,1-Math.exp(-dt*16))
      if(foot.flat>.01){
        // Sit into the floor; only the rear heel stays light.
        v3.copy(up).applyQuaternion(world[k])
        level.setFromUnitVectors(v3,up)
        world[k].premultiply(q1.copy(identity).slerp(level,foot.flat*(i?.4:.85)))
        full[k].multiplyQuaternions(world[k],fix[k])
      }
      if(foot.turn){
        world[k].premultiply(q1.setFromAxisAngle(up,clamp(foot.turn,-.7,.7)*foot.weight))
        full[k].multiplyQuaternions(world[k],fix[k])
      }
      const w=foot.weight,p=goals[i]
      if(w>.4){
        const x=p.toe.x,z=p.toe.z,g=(dx,dz)=>{
          v3.set(x+dx,0,z+dz).applyQuaternion(f.root.quaternion).add(f.p)
          return ground(v3.x,v3.z)
        }
        normal.set(g(-.09,0)-g(.09,0),.18,g(0,-.09)-g(0,.09)).normalize()
        if(normal.y>.74){
          world[k].premultiply(slope.setFromUnitVectors(up,normal))
          full[k].multiplyQuaternions(world[k],fix[k])
        }
      }
      // Measure from the ball of the foot, so the heel can lift and
      // turn over a toe that stays on its mark.
      const ankle=v2.copy(p.toe)
      ankle.y=toeY[i]+p.floor+p.height
      ankle.sub(v3.copy(step[toe]).applyQuaternion(full[k]))
      ankles.push(ankle.clone())
      if(w>.4){
        const span=(step[id['calf'+suffix]].length()+step[k].length())*.985
        const hip=at[id['thigh'+suffix]],spread=Math.hypot(ankle.x-hip.x,ankle.z-hip.z)
        // Past a natural lunge the foot slides in rather than pulling
        // the hips down to it.
        const most=Math.sqrt(Math.max(.02,span*span-Math.max(.1,hip.y-ankle.y-dip)**2)),wide=Math.min(spread,most)
        if(spread>most){
          const pull=most/spread
          v3.set((ankle.x-hip.x)*(pull-1),0,(ankle.z-hip.z)*(pull-1))
          ankles[i].add(v3)
          v3.applyQuaternion(f.root.quaternion)
          foot.lock.add(v3);foot.offset.add(v3)
        }
        const room=Math.sqrt(Math.max(.01,span*span-wide*wide))
        need=Math.max(need,(hip.y-ankle.y-room)*w)
      }
    }
    need=clamp(need,0,dip)
    sink=need>sink?lerp(sink,need,1-Math.exp(-dt*40)):lerp(sink,need,1-Math.exp(-dt*9))
    const drop=Math.max(sink,need)
    if(drop>.0005){
      hips.y-=drop
      for(const p of at)p.y-=drop
    }
    for(let i=0;i<2;i++){
      const foot=feet[i],k=id['foot'+sides[i]]
      const goal=ankles[i]
      if(foot.weight<1){
        // Keep a free foot out of the ground.
        const toe=v3.copy(step[id['toe'+sides[i]]]).applyQuaternion(full[k]).y+at[k].y
        const rise=Math.max(0,ankleY[i]*.6+goals[i].floor-at[k].y,toeY[i]*.7+goals[i].floor-toe)
        goal.lerp(v3.copy(at[k]).setY(at[k].y+rise),1-foot.weight)
        reach('leg',i,goal.clone(),1,foot.turn*.45*foot.weight,null,foot.weight*.9)
      }else reach('leg',i,goal.clone(),1,foot.turn*.45,null,.9)
    }
  }

  const fist=new V(),level=new Q()
  const toWorld=(f,v)=>v.applyQuaternion(f.root.quaternion).add(f.p)
  const toLocal=(f,v)=>v.sub(f.p).applyQuaternion(q1.copy(f.root.quaternion).invert())
  let woke=.73
  let last=-1,source='',blendAge=1,blendTime=.1,run=0,runPhase=0,guard=0,stance=0,firm=1,ease=0,windup=0,going=0,settled=false
  const fresh=()=>{
    for(const foot of feet){foot.planted=false;foot.swing=null;foot.offset.set(0,0,0);foot.turn=0;foot.weight=1}
    for(const key in shock)shock[key].fill(0)
    rocked=null;flung=winded=splayed=0
    sink=0;floorShift=0;run=going=0;gait=null
    for(const g of gaits)g.share=0
  }
  // Joint by joint, a leg lying flat would swing up over the hips on its way
  // to being tucked in. Whole bones go straight from where they lie to where
  // the get-up has them by then.
  let whole=false
  const posed=keys.map(()=>new Q()),target=keys.map(()=>new Q()),lain=keys.map(()=>new Q()),lainHips=new V()
  function chainUp(out,from){
    for(let k=0;k<keys.length;k++)if(parents[k]<0)out[k].copy(from[k])
    else out[k].multiplyQuaternions(out[parents[k]],from[k])
  }
  function blendFrom(time,bones=false){
    whole=bones
    if(whole){
      chainUp(lain,shown);chainUp(gap,rel);lainHips.copy(shownHips)
      for(let k=0;k<keys.length;k++)if(gap[k].dot(lain[k])<0)gap[k].set(-gap[k].x,-gap[k].y,-gap[k].z,-gap[k].w)
    }else for(let k=0;k<keys.length;k++){
      gap[k].copy(shown[k]).multiply(q1.copy(rel[k]).invert()).normalize()
      if(gap[k].w<0)gap[k].set(-gap[k].x,-gap[k].y,-gap[k].z,-gap[k].w)
    }
    gapHips.copy(shownHips).sub(hips)
    blendAge=0;blendTime=time
  }

  // A dodge ducks under the blow, to the side the fighter is leaving by.
  let weave=null,lastSide=0
  function duck(f,t,moving){
    if(f.evade>0&&!weave&&!f.attack){
      const across=v1.copy(f.v).applyQuaternion(q1.copy(f.root.quaternion).invert()).x
      lastSide=Math.abs(across)>3?Math.sign(across):lastSide>0?-1:1
      weave={at:t,name:(f.slip?'Slip':'Duck')+(lastSide>0?'Left':'Right')}
    }
    const age=weave?t-weave.at:0
    if(weave&&(age<0||age>.56||f.attack||f.wind||f.block||f.stun>0||f.heldBy||f.evade<=0&&moving>.05))weave=null
    if(!weave)return null
    const {count,contact}=clips[weave.name],deep=.15
    return [weave.name,age<deep?contact*Math.sin(age/deep*Math.PI/2):contact+(count-1-contact)*(age-deep)/(.56-deep),'act',.07]
  }

  function choose(f,t,moving){
    const a=f.attack
    if(f.down!=null)return ['Out',Math.min(1,f.down/1.5)*(clips.Out.count-1),'air',.12]
    if(f.fall>0){
      const age=1.88-f.fall
      if(age<woke)return ['Fall',age/.73*(clips.Fall.count-1),'air',.07]
      const up=(age-woke)/(1.88-woke)
      // The hands find the floor first.
      return [riser,(riser==='Press'?Math.max(0,up-.12)/.88:up)*(clips[riser].count-1),'air',.1]
    }
    if(f.cheer!=null&&!a)return f.joy&&!flaunt(f)?[f.joy,f.cheer*30,'act',.22]:['Guard',f.cheer*30%(clips.Guard.count-1),'act',.35]
    // Face to camera before a special: a fist drawn back, or both up high.
    if(f.wind&&f.glare){
      const name=f.wind.move.key==='j'?'Overhand':'Cross'
      return [name,clips[name].contact*(.34+.14*clamp(f.wind.age/f.wind.time,0,1)),'act',.05]
    }
    if(f.wind){
      const spin=f.wind.move.wind==='spin',m=f.wind.move
      const name=moveFor(f,{kind:m.key,special:!m.dash,form:m.dash?formOf(m.hand??m.kick):0,round:m.kick&&!leadKick(m.kick),rib:m.kick==='rib',
        cross:m.hand==='cross'||m.hand==='upper',upper:m.hand==='upper',hook:m.hand==='high'||m.hand==='hook',high:m.hand==='high'})
      if(m.key==='f')return ['Guard',t*30%96,'stance',.1]
      const u=clamp(f.wind.age/f.wind.time,0,1)
      return [name,clips[name].contact*(spin?windShare:.3)*u,spin?'act':'stance',.09]
    }
    if(a&&a.kind!=='f'){
      const name=moveFor(f,a),clip=clips[name],u=a.age/a.duration,c=strikeAt(a)
      const from=a.special&&!a.ender||tumbling(a)?clip.contact*(clip===clips[spins[f.id]]?windShare:.3):0
      // Come back at a natural speed. The next move takes over from
      // wherever the limb has got to.
      if(twice(a)){
        const pop=strikeAt({kind:'k'}),head=strikeAt({kind:'k',second:true})
        return [name,u<pop?clip.contact*u/pop:u<head?clip.contact+doubleGap*(u-pop)/(head-pop):
          clip.contact+doubleGap+(clip.count-1-clip.contact-doubleGap)*(u-head)/(1-head),'act',.075]
      }
      const left=clip.count-1-clip.contact
      const rate=Math.min(left/(1-c),a.duration*30*(a.kind==='k'?2.2:1.7))
      const frame=u<c?from+(clip.contact-from)*u/c:clip.contact+rate*(u-c)
      return [name,frame,'act',.075]
    }
    // A perfect block: the near hand sweeps the strike aside, picked up on
    // the beat of the hit.
    const turn=f.sweep,since=turn?t-turn.at:-1
    if(since>=0&&since<.5&&f.stun<=0&&!f.heldBy&&f.evade<=0&&moving<.6){
      const name='Parry'+(turn.arm?'Right':'Left')+(turn.low?'Low':turn.high?'High':''),clip=clips[name]
      return [name,Math.min(clip.count-1,clip.contact-3+since*42),'act',.06]
    }
    const weaving=duck(f,t,moving)
    if(weaving)return weaving
    if(f.taunt>0){
      const name=f.id%2?'Dare':'Beckon'
      return [name,Math.min(1,f.taunt)*(clips[name].count-1),'stance',.2]
    }
    return ['Guard',(t*30*guards[f.id%guards.length].pace+f.id*23)%96,'stance',f.stun>0?.12:.17]
  }

  // The knocked out body, from the last pose to a heap on the ground.
  const pointKeys=['thigh_l','thigh_r','upperarm_l','upperarm_r','neck','Head','lowerarm_l','lowerarm_r','hand_l','hand_r',
    'calf_l','calf_r','foot_l','foot_r','toe_l','toe_r'].map(key=>id[key])
  const crown=new V(0,.1*scale,.015*scale)
  const heap=ragdoll(pointKeys.map((k,i)=>home[k].clone().add(i===5?crown:v1.set(0,0,0))),scale)
  targets.air=heap
  const speeds=pointKeys.map(()=>new V()),seen=pointKeys.map(()=>new V()),here=pointKeys.map(()=>new V())
  const trunk=new Q(),ribs=new Q(),skull=new Q(),chain=new Q(),bends=sides.flatMap(()=>[new V(),new V()])
  let limp=false,watched=0
  // Lifted, turned on the back and slammed. Each row is a share of the
  // attack: how far in front of the thrower the hips are, how high above
  // standing height, and how far the body has tipped over.
  const path=[[.34,.6,0,0],[.44,.44,-.05,.1],[.51,.38,.12,.42],[.57,.36,.42,1.02],[.62,.46,.48,1.36],[.67,.58,.1,1.44]]
  const seized=.34,released=.67
  function liftAt(u){
    let i=0
    while(i<path.length-2&&u>path[i+1][0])i++
    const a=path[i],b=path[i+1],span=b[0]-a[0],t=clamp((u-a[0])/span,0,1)
    const slope=(j,k)=>j===0||j===path.length-1?0:(path[j+1][k]-path[j-1][k])/(path[j+1][0]-path[j-1][0])*span
    const steep=i===path.length-2
    return [1,2,3].map(k=>{
      const m0=slope(i,k),m1=steep?1.5*(b[k]-a[k]):slope(i+1,k),s=t*t,c=s*t
      return (2*c-3*s+1)*a[k]+(c-2*s+t)*m0+(3*s-2*c)*b[k]+(c-s)*m1
    })
  }
  const held=pointKeys.slice(0,4).map(()=>new V()),from=held.map(()=>new V())
  const breadth=[home[id.thigh_l].x,home[id.upperarm_l].x].map(Math.abs)
  const waist=home[id.thigh_l].y,ribcage=home[id.upperarm_l].y-waist
  function hoist(f){
    const {root,p,attack}=f.heldBy,u=attack.age/attack.duration
    const [forward,rise,tip]=liftAt(u),y=root.rotation.y
    const take=smoothstep(u,seized,.47)
    dir.set(Math.sin(y),0,Math.cos(y));side.set(-dir.z,0,dir.x)
    v1.copy(up).multiplyScalar(Math.cos(tip)).addScaledVector(dir,Math.sin(tip))
    held.forEach((v,i)=>{
      v.copy(p).addScaledVector(dir,forward*scale).addScaledVector(side,(i%2?-1:1)*breadth[i>>1])
      v.y+=waist+rise*(attack.special?1.18:1)*scale
      if(i>1)v.addScaledVector(v1,ribcage)
      v.lerpVectors(from[i],v,take)
    })
    heap.carry(held,.5)
  }
  // Where the feet belong once this body gets up again. Someone on their
  // back sits up, someone on their front pushes off the hands. Either way
  // they start along the line they lie in and come round to face the rival.
  const risers={}
  let riser='Rise',askew=0
  function settleOn(f){
    v1.set(0,0,1).applyQuaternion(trunk)
    if(v1.y<-.35)riser='Press'
    else if(v1.y>-.1)riser='Rise'
    v1.copy(up).applyQuaternion(trunk)
    askew=Math.atan2(v1.x,v1.z)-risers[riser].head
    askew=Math.atan2(Math.sin(askew),Math.cos(askew))
    f.landing=(f.landing??new V()).copy(risers[riser].from).applyAxisAngle(up,askew).negate()
      .applyQuaternion(f.root.quaternion).add(f.sprawl)
  }
  function mark(f,dt){
    // Remember how fast each joint is travelling through the world.
    for(let i=0;i<pointKeys.length;i++){
      v1.copy(at[pointKeys[i]])
      if(i===5)v1.add(v2.copy(crown).applyQuaternion(world[id.Head]))
      toWorld(f,v1)
      if(dt&&watched)speeds[i].lerp(v2.copy(v1).sub(seen[i]).divideScalar(dt).clampLength(0,7),.6)
      else speeds[i].set(0,0,0)
      seen[i].copy(v1)
    }
    watched=1
  }
  function collapse(f){
    const push=f.v.length()
    dir.copy(f.v).setY(0)
    if(dir.lengthSq()<.01)dir.copy(ahead).applyQuaternion(f.root.quaternion).negate()
    dir.normalize()
    // Someone who is getting up again always goes over on their back.
    const power=clamp(push/7,.55,1.15),low=f.bodyHit&&f.down!=null,turn=clamp(f.reactionSide||0,-1,1)
    side.set(dir.z,0,-dir.x)
    // The struck part leads and the rest is dragged after it.
    const share=low?[2.2,2.2,1.7,1.7,1.4,1,1.2,1.2,.9,.9,1,1,.2,.2,0,0]:[1.5,1.5,3,3,3.8,5.6,2.1,2.1,1.5,1.5,.5,.5,0,0,0,0]
    const rise=low?.3:1.5
    // A big blow takes the feet off the ground: folded round a shot to the
    // body, laid out flat by one to the head. When it ends the fight the body
    // turns over in the air: head back and feet through, all at one height.
    const flight=f.down==null?Math.max(smoothstep(push,6.4,11.5),.85):Math.max(smoothstep(push,6,10.2),.4),over=f.down==null?0:flight
    const away=low?[2.7,2.7,2.4,2.4,2.3,2.1,1.6,1.6,1,1,1.9,1.9,1.3,1.3,1.1,1.1]:[1.3,1.3,.9,.9,.7,.4,.9,.9,.9,.9,1.2,1.2,1.1,1.1,1.1,1.1]
    const loft=low?[2.3,2.3,1.3,1.3,1,.7,1.5,1.5,1.7,1.7,2.9,2.9,3.3,3.3,3.4,3.4]:[1.5,1.5,.8,.8,.6,.4,.9,.9,.9,.9,2.1,2.1,2.5,2.5,2.5,2.5]
    speeds.forEach((v,i)=>{
      v.multiplyScalar(.7).addScaledVector(dir,share[i]*(over?Math.max(power,.85):power)*(low?1:1-.35*over))
      if(i<8)v.y+=rise*power*(push>9.5?1.7:push>8?1.4:1)*(1-over)
      v.addScaledVector(dir,away[i]*flight);v.y+=low?loft[i]*flight:loft[i]*flight*(1-over)+1.6*over
      // Caught under the chin: the head snaps back and the feet trail.
      if(f.lofted&&over)v.addScaledVector(dir,i===5?1.8:i>1&&i<5?1:i>9?-.5:0)
      if(i===2||i===3)v.addScaledVector(side,0).addScaledVector(dir,(i===2?1:-1)*turn*1.5*power)
    })
    // Whatever the limbs do against each other, the body as a whole leaves
    // at a set speed: the harder the last blow, the further it carries.
    if(over>.1){
      // An uppercut sends them up more than back.
      const big=smoothstep(push,7.4,10.4),up=f.lofted?1:0
      v3.copy(dir).multiplyScalar((2.7+3*big)*(1-.3*up)).setY(1.35+.75*smoothstep(over,.4,.85)+.9*big+1.5*up)
      let whole=0
      v2.set(0,0,0)
      speeds.forEach((v,i)=>{v2.addScaledVector(v,heft[i]);whole+=heft[i]})
      v3.addScaledVector(v2,-1/whole).multiplyScalar(smoothstep(over,.1,.5))
      for(const v of speeds)v.add(v3)
    }
    const hurled=f.down==null&&f.hurled
    if(hurled)launch(hurled)
    heap.start(seen,speeds,hurled?.12:1-(low?.97:f.down==null?.75:.6)*(over?Math.max(over,.8):flight),hurled?.2:1)
    f.v.set(0,0,0)
    hinges()
  }
  // Sent flying: the whole body leaves at the speed of the blow and turns onto
  // its back on the way. The arms are thrown wide and the legs trail.
  function launch({back,up,spin}){
    let whole=0
    v2.set(0,0,0);v3.set(0,0,0)
    speeds.forEach((v,i)=>{v2.addScaledVector(v,heft[i]);v3.addScaledVector(seen[i],heft[i]);whole+=heft[i]})
    v2.multiplyScalar(1/whole);v3.multiplyScalar(1/whole)
    speeds.forEach((v,i)=>{
      v1.subVectors(seen[i],v3)
      const height=v1.y,ahead=v1.dot(dir)
      v.sub(v2).multiplyScalar(.35).addScaledVector(dir,back+spin*height)
      v.y+=up-spin*ahead
      const out=i%2?-1:1
      if(i>5&&i<10)v.addScaledVector(v1.subVectors(seen[2],seen[3]).normalize(),out*(i<8?1.1:2)).addScaledVector(dir,i<8?-.4:-1.1).y+=i<8?.8:1.6
      else if(i>9)v.addScaledVector(dir,i<12?-.3:0).y+=i%2?.5:1.1
    })
  }
  function hinges(){
    // Start each elbow and knee on the side it already bends to.
    for(let i=0;i<2;i++){
      bends[i].set(0,i?1:-1,0).applyQuaternion(world[id['upperarm'+sides[i]]])
      bends[2+i].set(1,0,0).applyQuaternion(world[id['thigh'+sides[i]]])
    }
  }
  const across=new V(),rising=new V(),facing=new V()
  function frameOf(out,left,right,top,bottom){
    across.subVectors(left,right).normalize()
    rising.subVectors(top,bottom)
    rising.addScaledVector(across,-rising.dot(across)).normalize()
    facing.crossVectors(across,rising)
    return out.setFromRotationMatrix(basis.makeBasis(across,rising,facing))
  }
  function lie(f,dt){
    heap.step(dt,(x,z,y)=>{
      const h=ground(x,z)
      return h-y>.6?f.p.y:h
    },f.walls)
    if(heap.slam.speed){f.slam={...heap.slam,at:heap.slam.at.clone()};heap.slam.speed=0}
    f.sprawl=(f.sprawl??new V()).addVectors(heap.p[0],heap.p[1]).multiplyScalar(.5)
    q1.copy(f.root.quaternion).invert()
    heap.p.forEach((v,i)=>here[i].copy(v).sub(f.p).applyQuaternion(q1))
    const [hl,hr,sl,sr,nk,hd]=here
    v1.addVectors(hl,hr).multiplyScalar(.5)
    frameOf(trunk,hl,hr,v2.addVectors(sl,sr).multiplyScalar(.5).clone(),v1)
    frameOf(ribs,sl,sr,nk,v1)
    hips.copy(v1).sub(v2.copy(hipCentre).applyQuaternion(trunk))
    world[0].copy(trunk);full[0].copy(trunk);at[0].copy(hips)
    for(const [key,u] of [['spine_01',.3],['spine_02',.65],['spine_03',1]]){
      const k=id[key],b=parents[k]
      world[k].copy(trunk).slerp(ribs,u)
      full[k].copy(world[k])
      at[k].copy(step[k]).applyQuaternion(full[b]).add(at[b])
    }
    // The neck gives first, then carries the head.
    v1.subVectors(hd,nk).normalize()
    v2.copy(home[id.Head]).add(crown).sub(home[id.neck]).normalize().applyQuaternion(ribs)
    chain.setFromUnitVectors(v2,v1)
    skull.copy(identity).slerp(chain,.55).multiply(ribs)
    world[id.neck].copy(skull);world[id.Head].copy(chain).multiply(ribs)
    for(const key of ['neck','Head']){
      const k=id[key],b=parents[k]
      full[k].copy(world[k])
      at[k].copy(step[k]).applyQuaternion(full[b]).add(at[b])
    }
    for(let i=0;i<2;i++){
      follow(id['clavicle'+sides[i]])
      const s=i?-1:1
      for(const arm of [true,false]){
        const [a,b,c]=(arm?['upperarm','lowerarm','hand']:['thigh','calf','foot']).map(n=>id[n+sides[i]])
        const [from,mid,to]=arm?[here[2+i],here[6+i],here[8+i]]:[here[i],here[10+i],here[12+i]]
        const bend=bends[(arm?0:2)+i]
        at[a].copy(step[a]).applyQuaternion(full[parents[a]]).add(at[parents[a]])
        line.subVectors(to,from).normalize()
        v1.subVectors(mid,from)
        v1.addScaledVector(line,-v1.dot(line))
        // A nearly straight limb keeps the hinge it had.
        const sure=smoothstep(v1.length(),.012,.06)
        hinge.crossVectors(v1.normalize(),line)
        if(hinge.dot(bend)<0&&sure<.5)hinge.negate()
        bend.lerp(hinge,sure*Math.min(1,dt*30+.05))
        bend.addScaledVector(line,-bend.dot(line)).normalize()
        aim(a,dir.subVectors(mid,from).normalize(),bend,arm,s)
        at[b].copy(step[b]).applyQuaternion(full[a]).add(at[a])
        aim(b,dir.subVectors(to,mid).normalize(),bend,arm,s)
        at[c].copy(step[c]).applyQuaternion(full[b]).add(at[b])
        if(arm){
          rel[c].slerp(identity,1-Math.exp(-dt*5))
          world[c].multiplyQuaternions(world[b],rel[c])
        }else{
          facing.subVectors(here[14+i],to).normalize()
          across.copy(bend).addScaledVector(facing,-bend.dot(facing)).normalize()
          rising.crossVectors(facing,across)
          // The toe joint sits below the ankle, so level the sole.
          world[c].setFromRotationMatrix(basis.makeBasis(across,rising,facing))
            .multiply(q2.setFromAxisAngle(axisX,-Math.atan2(-step[id['toe'+sides[i]]].y,Math.hypot(step[id['toe'+sides[i]]].x,step[id['toe'+sides[i]]].z))))
        }
        full[c].multiplyQuaternions(world[c],fix[c])
        if(!arm)follow(id['toe'+sides[i]])
      }
    }
    write()
    // Getting up blends out of this pose.
    for(let k=0;k<keys.length;k++){
      if(parents[k]<0)shown[k].copy(world[k])
      else shown[k].copy(world[parents[k]]).invert().multiply(world[k])
    }
    shownHips.copy(hips)
  }
  survey()
  return {
    align,targets,legs,floorPoints,
    reset(){},
    play(f,t,moving){
      const raw=t-last,dt=raw>0&&raw<.16?raw:0
      const jumped=raw<0||raw>=.16||last<0||lastBase.distanceToSquared(f.p)>4
      last=t
      const hold=f.heldBy?.attack,carried=hold?.kind==='f'&&hold.age>seized*hold.duration&&hold.age<released*hold.duration
      if((f.down!=null||carried||(f.slammed||f.flung)&&(f.fall>.98||hold))&&!(f.swim>.2)){
        if(!limp){
          limp=true
          if(!watched){take('Guard',0);compose();mark(f,0)}
          if(carried){
            f.slammed=true
            heap.start(seen,speeds)
            hinges()
            from.forEach((v,i)=>v.copy(seen[i]))
          }else collapse(f)
        }
        if(carried)hoist(f)
        else heap.release()
        lastBase.copy(f.p)
        model.rotation.set(0,0,0)
        lie(f,raw>0&&raw<.16?raw:0)
        if((f.slammed||f.flung)&&f.down==null)settleOn(f)
        return
      }
      const waking=limp&&(f.slammed||f.flung)&&!jumped
      if(limp){
        limp=false;watched=0;f.sprawl=f.landing=null;f.slammed=f.flung=false;f.hurled=null
        woke=waking&&f.fall>0?1.88-f.fall:.73
        if(!waking){riser='Rise';askew=0}
      }else if(f.fall<=0){woke=.73;riser='Rise';askew=0}
      if(jumped){fresh();watched=0;velocity.set(0,0,0);settled=false}
      else if(dt)velocity.lerp(v1.copy(f.p).sub(lastBase).divideScalar(dt),1-Math.exp(-dt*18))
      const travelled=jumped?0:Math.hypot(f.p.x-lastBase.x,f.p.z-lastBase.z)
      lastBase.copy(f.p)
      for(const q of add)q.identity()
      model.rotation.set(0,0,0)
      let [name,frame,mode,time]=choose(f,t,moving)
      take(name,frame)
      if(askew&&name===riser){
        q1.setFromAxisAngle(up,askew*(1-smoothstep(frame/(clips[name].count-1),.3,.85)))
        rel[0].premultiply(q1);hips.applyQuaternion(q1)
      }
      if(name==='Knee'||name==='Superman'){
        // Hands up on the way in, then out of the jump into the guard.
        if(name==='Knee')mixIn('Guard',0,.8,armKeys,false)
        mixIn('Guard',0,smoothstep(frame,19,27))
      }
      const free=name==='Guard'&&!f.attack&&!f.wind
      // Drop the hands when nobody is near.
      const calm=free&&!f.preview&&!f.block&&f.stun<=0&&!f.heldBy?smoothstep(f.atEase??0,.03,.98):0
      ease=lerp(ease,calm,dt?1-Math.exp(-dt*7):1)
      if(ease>.002)mixIn('Rest',t*24%(clips.Rest.count-1),ease)
      // Match the run to the ground actually covered.
      const running=free&&moving>.05&&!f.block&&!f.shortStep&&f.evade<=0&&f.stun<=0&&!f.heldBy
      // Near a rival, anything slower than a run is footwork: the feet
      // step under a guard that keeps facing them.
      const along=v1.copy(ahead).applyQuaternion(f.root.quaternion).dot(velocity)
      const pace=running?smoothstep(moving,.05,.55)*Math.max(1-(f.alertness||0)*2,smoothstep(along,2.8,3.15)):0
      run=dt?lerp(run,pace,1-Math.exp(-dt*(pace>run?13:11))):pace
      if(run>.003){
        const cycle=clips.Run.count-1
        runPhase=(runPhase+travelled/(clips.Run.speed*legLength*cycle/30)*cycle)%cycle
        mixIn('Run',runPhase,run)
        const hands=run*.55*(f.alertness||0)
        if(hands>.01)mixIn('Guard',0,hands,armKeys,false)
        if(run>.5)mode='run'
      }else runPhase=0
      const stepping=free&&!f.preview&&!f.block&&f.evade<=0&&!f.heldBy
      going=tread(f,velocity,travelled,stepping?smoothstep(Math.hypot(velocity.x,velocity.z),.3,1.05)*(1-run)*(1-ease):0,dt)
      if(going>.01){
        // The hands stay in this fighter's own guard.
        mixIn('Guard',frame,.75*going,armKeys,false)
        if(going>.5&&mode==='stance')mode='step'
      }
      if(f.evade>0)mode='hop'
      if(f.swim>.2)mode='air'
      const key=name+(f.attack&&name!=='Guard'?'!':'')
      if(jumped||!settled){blendAge=1;blendTime=.1;settled=true}
      else if(waking)blendFrom(riser==='Press'?.34:.46,true)
      else if(key!==source&&!(f.attack&&source===name))blendFrom(time)
      source=key
      if(blendAge<blendTime){
        blendAge+=dt
        const u=clamp(blendAge/blendTime,0,1),w=1-u*u*u*(u*(6*u-15)+10)
        if(whole)chainUp(target,rel)
        for(let k=0;k<keys.length;k++){
          if(!whole){rel[k].premultiply(q1.copy(identity).slerp(gap[k],w));continue}
          // Keep to the way round this bone set off on.
          const a=lain[k],b=target[k],side=b.dot(gap[k])<0?w-1:1-w
          gap[k].copy(b);if(side<0)gap[k].set(-b.x,-b.y,-b.z,-b.w)
          posed[k].set(a.x*w+b.x*side,a.y*w+b.y*side,a.z*w+b.z*side,a.w*w+b.w*side).normalize()
          if(parents[k]<0)rel[k].copy(posed[k])
          else rel[k].copy(posed[parents[k]]).invert().multiply(posed[k])
        }
        if(whole)hips.lerp(lainHips,w)
        else hips.addScaledVector(gapHips,w)
      }
      for(let k=0;k<keys.length;k++)shown[k].copy(rel[k])
      shownHips.copy(hips)
      if(mode!=='air')space(f,name,frame,jumped?0:dt)

      if(mode==='air'){
        compose()
        if(woke!==.73&&(blendAge<blendTime||name==='Press')){
          // Turning from the heap into the get-up must not dip into the floor.
          // On a slope they lie lower or higher than where they will stand.
          toWorld(f,v1.copy(hips))
          const lies=clamp(ground(v1.x,v1.z)-f.p.y,-.5,.5)*Math.max(0,1-blendAge/blendTime)+.05
          const low=Math.min(...pointKeys.filter((k,i)=>i<6||i>9).map(k=>at[k].y))
          if(low<lies){hips.y+=lies-low;compose()}
        }
        if(name==='Press')for(let i=0;i<2;i++){
          // The left hand leaves the floor first, then the right.
          const on=smoothstep(blendAge/blendTime,.35,.9)*(1-smoothstep(frame/(clips.Press.count-1),i?.48:.34,i?.62:.46))
          if(on<=0)continue
          const palm=v3.copy(at[id['hand'+sides[i]]])
          toWorld(f,v2.copy(palm))
          palm.y=clamp(ground(v2.x,v2.z)-f.p.y,-.3,.3)+.09
          reach('arm',i,palm,on)
        }
        mark(f,dt)
        for(const foot of feet){foot.planted=false;foot.swing=null;foot.weight=0;foot.offset.set(0,0,0);foot.turn=0}
        write()
        if(f.swim>0&&f.down==null&&!f.fall)swimPose(f)
        return
      }
      absorb(f)
      if(dt)settle(dt)
      // Hold a high guard, tucking the elbows and sinking a little.
      const sweeping=name.startsWith('Parry')
      const defending=f.block&&!f.attack&&!f.heldBy&&f.evade<=0&&!sweeping
      guard=dt?clamp(guard+dt*(defending?9:sweeping?-22:-7),0,1):defending?1:0
      const shell=smoothstep(guard,0,1),low=shell*Math.max(f.ribCover||0,f.frontCover||0,f.hookCover||0)
      hips.y-=scale*(.035*shell+.05*low)
      hips.z-=.02*shell
      const proud=poses[f.id%poses.length]?flaunt(f):0
      if(proud)curl(-.2*smoothstep(proud,.1,.7),0,0,.5)
      if(shell)curl(.1*shell+.13*low,-.12*shell*((f.crossCover||0)-(f.jabCover||0)),0,-.4)
      if(f.evade>0){
        const slip=Math.sin(Math.PI*clamp(f.evade/.24,0,1))
        if(!weave)curl(-.34*slip,.1*slip,.12*slip,-.9)
        hips.y-=.07*slip
      }
      if(f.wind&&f.wind.move.wind!=='spin'){
        windup=smoothstep(f.wind.age,0,f.wind.time*.7)
        curl(.12*windup,-.34*windup)
        hips.y-=.075*windup*scale
      }else windup=0
      // Settle into this fighter's own stance whenever they are free.
      const own=(f.cheer!=null?0:name==='Guard'?1:weave?.85:0)*(1-ease)*(1-run)*(1-shell)
      stance=dt?lerp(stance,own,1-Math.exp(-dt*(own>stance?9:16))):own
      const style=guards[f.id%guards.length]
      // The performer sat low between moves. Stand up out of the knees.
      hips.y+=.048*scale*Math.max(stance*(1-.65*going),smoothstep(proud,.1,.8))
      hips.y-=style.low*stance*scale*(1-.65*going)
      if(stance>.01){
        const still=stance*(1-going),beat=t*5.6*style.pace+f.id
        hips.y-=style.bob*scale*still*(.5+.5*Math.cos(beat*2))
        hips.x+=style.sway*scale*still*Math.sin(beat*.5)
        curl(style.lean*stance,style.turn*stance,-1.4*style.sway*still*Math.sin(beat*.5),-.8)
        for(const toe of toes){
          toe.x*=1+(style.wide-1)*still
          toe.z*=1+(style.long-1)*still
        }
      }
      grapple(f)
      rock(f,dt)
      // Both feet stay on this side of the wall.
      if(f.splat)for(const toe of toes)toe.z=Math.max(toe.z,-.13*scale)
      const s=shock
      hips.x+=s.x[0]*scale;hips.z+=s.z[0]*scale;hips.y+=Math.min(.02,s.y[0])*scale
      curl(clamp(s.pitch[0],-.7,.7),clamp(s.yaw[0],-.7,.7),clamp(s.roll[0],-.5,.5),0)
      for(const [joint,share] of [['neck',.45],['Head',.55]]){
        bend(joint,axisX,clamp(s.nod[0],-.75,.75)*share)
        bend(joint,up,clamp(s.turn[0],-.85,.85)*share)
        bend(joint,axisZ,clamp(s.tilt[0],-.6,.6)*share)
      }
      compose()
      steadyNeck()
      watch(f,run)
      stand(f,plant(f,dt||1/60,mode),dt||1/60,mode==='run'?.04:rocked?.03:mode==='hop'||mode==='step'?.08:.13)
      firm=dt?lerp(firm,f.stun>0?.3:1,1-Math.exp(-dt*14)):1
      if(stance>.01)hands(guards[f.id%guards.length],stance*firm,f.preview)
      loosen()
      if(proud)salute(f,proud)
      cover(f,shell)
      shrug()
      const handsOn=!!f.heldBy||f.attack?.kind==='f'||f.wind?.move.kind==='f'
      wrist=dt?lerp(wrist,handsOn?.5:.06,1-Math.exp(-dt*12)):handsOn?.5:.06
      clench(wrist)
      write()
      mark(f,dt)
      if(f.swim>0)swimPose(f)
    }
  }

  // However hard the blow, a neck only gives so far off the shoulders.
  function steadyNeck(){
    if(!rocked)return
    const head=world[id.Head],chest=q2.copy(world[id.spine_03])
    const bent=chest.invert().multiply(head)
    if(bent.w<0)bent.set(-bent.x,-bent.y,-bent.z,-bent.w)
    const angle=2*Math.acos(clamp(bent.w,-1,1))
    if(angle<.5)return
    const most=.5+.35*(1-Math.exp((.5-angle)/.35))
    // What takes the head from here to there, shared over two joints.
    q1.copy(identity).slerp(bent,most/angle)
    const back=world[id.spine_03].clone().multiply(q1).multiply(head.clone().invert())
    add[id.neck].premultiply(q1.copy(identity).slerp(back,.45))
    add[id.Head].premultiply(q1.copy(identity).slerp(back,.55))
  }
  // Keep the eyes on the rival through the turn of the shoulders.
  function watch(f,running){
    const near=(f.alertness||0)*(1-.5*running)*(f.stun>0?.25:1)*(f.cheer!=null?0:1)
    const spinning=f.attack?.special&&spins[f.id]||f.wind?.move.wind==='spin'||tumbling(f.attack)||f.wind?.move.kick==='cartwheel'
    if(near<.02||spinning)return
    dir.copy(ahead).applyQuaternion(world[id.Head])
    const yaw=f.lookYaw||0,pitch=(f.lookLift||0)-.05
    line.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    q2.setFromUnitVectors(dir,line)
    const angle=2*Math.acos(clamp(q2.w,-1,1))
    if(angle<.005)return
    let amount=near*.85*Math.min(1,.8/angle)
    // A neck only turns so far off the shoulders before the skin wrings.
    v1.copy(ahead).applyQuaternion(world[id.spine_03])
    const furthest=Math.min(dir.dot(v1),Math.cos(.86))
    for(let i=0;i<6&&amount>.02;i++){
      v2.copy(dir).applyQuaternion(q1.copy(identity).slerp(q2,amount))
      if(v2.dot(v1)>=furthest)break
      amount*=.72
    }
    add[id.neck].premultiply(q1.copy(identity).slerp(q2,amount*.45))
    add[id.Head].premultiply(q1.copy(identity).slerp(q2,amount*.55))
  }
  // The recorded hands keep their rhythm around the fighter's own guard.
  function hands(style,amount,shown){
    for(let i=0;i<2;i++){
      fist.fromArray(i?style.rear:style.lead)
      fist.multiplyScalar(scale).add(at[id.Head])
      reach('arm',i,fist.clone(),amount*style.hold)
    }
  }
  // The winner shows off: both arms flexed, arms wide, or one fist up and
  // one arm flexed. The masked fighters have their own recorded pose.
  // Seconds into it: the recorded celebration plays out first.
  function flaunt(f){
    return f.cheer==null?0:Math.max(0,f.cheer-(f.joy?(clips[f.joy].count-7)/30:0))
  }
  function salute(f,age){
    const pose=poses[f.id%poses.length]
    const rise=smoothstep(age,.1,.8),pump=Math.sin(age*5.2)*smoothstep(age,.8,1.4)
    const chest=world[id.spine_03]
    for(let i=0;i<2;i++){
      const s=i?-1:1,[upper,fore]=pose[i],shoulder=at[id['upperarm'+sides[i]]]
      const one=step[id['lowerarm'+sides[i]]].length(),two=step[id['hand'+sides[i]]].length()
      grip.set(upper[0]*s,upper[1]+.05*pump,upper[2]).normalize().multiplyScalar(one)
      outward.set((fore[0]-.12*pump)*s,fore[1],fore[2]).normalize().multiplyScalar(two)
      const pole=grip.clone()
      reach('arm',i,grip.add(outward).applyQuaternion(chest).add(shoulder).clone(),rise,0,pole.applyQuaternion(chest))
      // Straight wrists: the fist carries on the line of the forearm.
      const fist=id['hand'+sides[i]]
      world[fist].slerp(world[id['lowerarm'+sides[i]]],rise*.9)
      full[fist].multiplyQuaternions(world[fist],fix[fist])
    }
  }
  // An arm can't rise past the shoulder on its own: the collarbone lifts
  // with it and carries the joint up and in. Without this the skin folds
  // into a notch and the arm looks bolted on.
  function shrug(){
    for(const side of sides){
      const k=id['clavicle'+side],a=id['upperarm'+side],b=id['lowerarm'+side],c=id['hand'+side]
      crest.copy(up).applyQuaternion(world[id.spine_03])
      line.subVectors(at[b],at[a]).normalize()
      const lift=.66*smoothstep(Math.asin(clamp(line.dot(crest),-1,1)),-.1,1.35)
      if(lift<.005)continue
      collar.subVectors(at[a],at[k])
      hinge.crossVectors(collar,crest).normalize()
      world[k].premultiply(q1.setFromAxisAngle(hinge,lift))
      full[k].multiplyQuaternions(world[k],fix[k])
      v1.copy(at[a])
      at[a].copy(step[a]).applyQuaternion(full[k]).add(at[k])
      v1.subVectors(at[a],v1)
      at[b].add(v1);at[c].add(v1)
    }
  }
  // Fists sit in line with the forearm. The recorded hands and the guard on top
  // of them each turn the forearm on their own, and the wrist would take up all
  // of the difference.
  function clench(most){
    for(let i=0;i<2;i++){
      const b=id['lowerarm'+sides[i]],c=id['hand'+sides[i]]
      line.subVectors(at[c],at[b]).normalize()
      dir.set(i?-1:1,0,0).applyQuaternion(world[c])
      const off=Math.acos(clamp(dir.dot(line),-1,1))
      if(off<=most)continue
      world[c].premultiply(q1.copy(identity).slerp(q2.setFromUnitVectors(dir,line),1-most/off))
      full[c].multiplyQuaternions(world[c],fix[c])
    }
  }
  function cover(f,shell){
    if(shell<=.01)return
    const head=at[id.Head]
    for(let i=0;i<2;i++){
      const s=i?-1:1
      const low=Math.max(i?f.hookCover||0:f.ribCover||0,.8*(f.frontCover||0))
      const temple=(i?f.farTempleCover:f.templeCover)||0
      fist.set(s*(.088+.04*temple),.035+.05*temple-.17*low,.135-.05*temple+.03*low).multiplyScalar(scale).add(head)
      reach('arm',i,fist.clone(),shell*.92)
    }
  }

  // Close range: step in with the hips, take the shoulders, turn and throw.
  function grapple(f){
    const holding=f.attack?.kind==='f'?f.attack:null
    if(holding){
      const u=holding.age/holding.duration,caught=holding.target.heldBy===f||holding.landed
      const enter=smoothstep(u,.02,.28)*(1-smoothstep(u,caught?.42:.34,caught?.56:.7))
      // Drop under the hips, stand up with the weight, then drive it down.
      const load=caught?smoothstep(u,.29,.41)*(1-smoothstep(u,.46,.57)):0
      const heave=caught?smoothstep(u,.48,.59)*(1-smoothstep(u,.61,.67)):0
      const drive=caught?smoothstep(u,.61,.69)*(1-smoothstep(u,.77,.99)):0
      curl(.3*enter+.26*load-.3*heave+.72*drive,0,0,-.6)
      hips.y-=scale*(.09*enter+.17*load-.02*heave+.17*drive)
      hips.z+=.1*enter-.05*heave+.08*drive
    }else if(f.heldBy?.attack){
      const u=f.heldBy.attack.age/f.heldBy.attack.duration
      const pull=smoothstep(u,.28,.48),lifted=smoothstep(u,.5,.67)
      curl(.34*pull-.5*lifted,-.3*pull,.2*lifted,-.5)
      hips.y+=scale*(-.08*pull+.2*lifted)
    }
  }
  function holdOn(f,other,amount,defending,under=0){
    for(let i=0;i<2;i++){
      const joint=other.targets.arms[1-i][defending?1:0]
      const goal=toLocal(f,joint.getWorldPosition(new V()))
      goal.z-=defending?.04:.06
      goal.y+=defending?.03:.02
      if(under){
        // From the shoulders down to an arm around each hip.
        const hip=toLocal(f,other.targets.legs[1-i][0].getWorldPosition(new V()))
        hip.x+=i?-.05:.05;hip.y-=.07;hip.z+=.07
        goal.lerp(hip,under)
      }
      reach('arm',i,goal,amount,0,v3.set(i?-.8:.8,-1,-.2).clone())
    }
    write()
  }

  // Meet the target. The clip already swings the limb there, so this
  // only closes the last hand's width at the moment of contact.
  function align(f){
    if(f.down!=null||f.fall>0||f.swim>.2||limp)return
    if(f.heldBy?.attack){
      const a=f.heldBy.attack
      holdOn(f,f.heldBy,.8*smoothstep(a.age/a.duration,.28,.44)*(1-smoothstep(a.age/a.duration,.58,.67)),true)
      return
    }
    const a=f.attack
    // A knee is already where the jump takes it.
    if(!a||kneeing(a))return
    const u=a.age/a.duration,b=a.target
    if(a.kind==='f'){
      const caught=b.heldBy===f||a.landed
      const amount=smoothstep(u,.08,.28)*(1-(caught?smoothstep(u,.665,.76):smoothstep(u,.3,.46)))
      if(amount>.01&&(caught||b.hp>0)&&b.p.distanceTo(f.p)<a.reach+.6)holdOn(f,b,amount,false,caught?smoothstep(u,.29,.42):0)
      return
    }
    const kicking=a.kind==='k',c=strikeAt(a)
    const hold=a.guarded||a.landed?.03:.015
    // The first half of a double kick lets go in time for the second.
    const lead=a.second?.115:kicking?.24:.22,free=twice(a)&&!a.second?.045:kicking?.17:.15
    const weight=smoothstep(u,c-lead,c-.025)*(1-smoothstep(u,c+Math.min(hold,free/3),c+Math.min(hold,free/3)+free))
    if(weight<=0)return
    if(a.clash){
      // Fist to fist, or shin across shin, halfway between the two.
      const i=limb(a),goal=toLocal(f,a.clash.point.clone()),tip=at[id[(kicking?'foot':'hand')+sides[i]]]
      goal.z-=kicking?-.06:.09
      const root=at[id[(kicking?'thigh':'upperarm')+sides[i]]],length=tip.distanceTo(root)
      const off=goal.sub(root)
      off.setLength(Math.max(off.length(),length*.7)).add(root)
      reach(kicking?'leg':'arm',i,off,weight)
      if(!kicking)clench(.06)
      write()
      return
    }
    if(!a.mark||!a.landed&&!a.guarded&&!a.done){
      const delta=b.p.clone().sub(f.p)
      const lost=b.evade>0||b.hp<=0||b.fall>0||delta.length()>a.reach+.2||
        delta.dot(v1.copy(ahead).applyQuaternion(f.root.quaternion))<.35
      if(lost){if(!a.mark)return}
      else a.mark=true
    }
    if(a.mark===true||!a.landed&&!a.guarded&&!a.done){
      const body=aimsLow(a)
      const goal=toLocal(f,(body?b.targets.chest:b.targets.head).getWorldPosition(new V()))
      const i=limb(a)
      const tip=at[id[(kicking?'foot':'hand')+sides[i]]]
      // Stop short along the line the limb is already travelling.
      const straight=!a.round&&!a.hook&&!a.upper
      dir.copy(goal).sub(tip).setY(0)
      if(straight||dir.lengthSq()<.01)dir.set(goal.x*.5,0,1)
      dir.normalize()
      if(a.upper){goal.y-=.17;goal.addScaledVector(dir,-.09)}
      else if(kicking)goal.addScaledVector(dir,a.round?a.rib?-.3:-.19:-.28)
      else goal.addScaledVector(dir,body?-.27:-.2)
      goal.y+=kicking?a.rib?-.08:a.round?0:-.05:body?-.06:a.upper?0:.03
      a.mark=toWorld(f,goal)
    }
    const goal=toLocal(f,(a.guarded&&a.contact?a.contact:a.mark).clone())
    const i=limb(a)
    const tip=at[id[(kicking?'foot':'hand')+sides[i]]]
    const off=goal.clone().sub(tip),far=off.length(),limit=kicking?.36:.3
    if(far>limit*2)return
    if(far>limit)off.multiplyScalar(limit/far)
    // Turn the limb onto the mark without folding it.
    const root=at[id[(kicking?'thigh':'upperarm')+sides[i]]],length=tip.distanceTo(root)
    off.add(tip).sub(root)
    off.setLength(clamp(off.length(),length*(a.hook||a.upper?.9:.96),length*1.08)).add(root)
    reach(kicking?'leg':'arm',i,off,weight)
    if(!kicking)clench(.06)
    write()
  }

  // World-space solve for the swimming strokes.
  function solve([a,b,c],goal,amount,pole){
    const hip=a.getWorldPosition(new V()),knee=b.getWorldPosition(new V()),end=c.getWorldPosition(new V())
    const one=knee.distanceTo(hip),two=end.distanceTo(knee)
    goal=end.clone().lerp(goal,amount)
    const axis=goal.clone().sub(hip),d=clamp(axis.length(),Math.abs(one-two)+.02,(one+two)*.995)
    if(axis.lengthSq()<1e-6)return
    axis.normalize()
    const out=(pole??knee.clone().sub(hip)).clone().addScaledVector(axis,-axis.dot(pole??knee.clone().sub(hip)))
    if(out.lengthSq()<1e-6)return
    out.normalize()
    const along=(one*one-two*two+d*d)/(2*d),bow=Math.sqrt(Math.max(0,one*one-along*along))
    const joint=hip.clone().addScaledVector(axis,along).addScaledVector(out,bow)
    const swing=(o,from,to)=>{
      const p=o.parent.getWorldQuaternion(new Q())
      const turn=new Q().setFromUnitVectors(from.normalize(),to.normalize())
      o.quaternion.premultiply(p.clone().invert().multiply(turn).multiply(p))
    }
    swing(a,knee.clone().sub(hip),joint.clone().sub(hip))
    const knee2=b.getWorldPosition(new V()),end2=c.getWorldPosition(new V())
    swing(b,end2.sub(knee2),hip.clone().addScaledVector(axis,d).sub(knee2))
  }
  function swimPose(f){
    const w=f.swim,pace=f.paddle,beat=f.stroke
    const rest=bone.map((b,k)=>q1.copy(parentRest[k]).multiply(b.q).clone())
    bone.forEach((b,k)=>b.o.quaternion.slerp(rest[k],w))
    const waist=bone[id.spine_01].o,head=bone[id.Head].o
    const local=(o,x,y,z)=>new V(x,y,z).applyQuaternion(parentRest[bone.findIndex(b=>b.o===o)])
    model.position.x*=1-w
    const lean=(.22+1.02*pace)*w,roll=.13*pace*Math.sin(beat-.35)*w,twist=.32*pace*Math.sin(beat+.31)*w
    model.rotation.x+=lean
    model.rotation.z+=roll
    // Fit one water plane to the torso and all four stroke targets.
    const inverseRoot=f.root.quaternion.clone().invert()
    const slant=f.waveSlope.clone().applyQuaternion(inverseRoot).clampLength(0,.19)
    const floatTurn=new Q().setFromUnitVectors(up,new V(-slant.x,1,-slant.z).normalize())
    floatTurn.slerp(new Q(),1-w*(.32+.68*pace))
    model.quaternion.premultiply(floatTurn)
    const frame=f.root.quaternion.clone().multiply(floatTurn)
    waist.quaternion.premultiply(new Q().setFromAxisAngle(local(waist,0,1,0),twist))
    const breath=smoothstep(Math.sin(beat+.45),.25,.98)*pace*w
    head.quaternion.premultiply(new Q().setFromAxisAngle(local(head,0,1,0),.51*breath-twist))
    head.quaternion.premultiply(new Q().setFromAxisAngle(local(head,1,0,0),-.82*lean))
    const crown=head.getWorldPosition(new V()),shift=crown.clone().sub(f.p).applyQuaternion(inverseRoot)
    model.position.z+=w*(.47*pace-shift.z)
    const waterline=f.surfaceY+slant.x*shift.x+slant.z*.47*pace
    model.position.y+=w*(waterline+.245-.075*pace+.045*breath+.027*Math.cos(2*beat)-crown.y)
    const place=(x,y,z)=>new V(x,y,z).applyQuaternion(frame)
    const bed=(x,z)=>riverUnderpass(x,z)?earth(x,z):groundBelowSpan(x,z)
    for(let i=0;i<2;i++){
      const s=i?-1:1,a=beat+i*Math.PI,swing=Math.sin(a),sweep=Math.cos(a)
      const rise=Math.max(0,swing),pull=Math.max(0,-swing)
      const stroke=place(s*(.56+.13*swing),-.32+.13*swing,.26-.27*sweep)
      stroke.lerp(place(s*(.11+.36*rise-.17*pull),-.23+.38*rise-.55*pull,.055-.9*sweep-.13*rise*rise),pace).clampLength(0,.985)
      const elbow=place(s*.56,-.27+pace*(.42+.82*rise),-.19-.31*rise*pace)
      solve(arms[i],arms[i][0].getWorldPosition(new V()).addScaledVector(stroke,armLength),w,elbow)
      const flutter=Math.sin(beat*3+i*Math.PI-.48),fold=.5+.5*Math.cos(beat*3+i*Math.PI)
      const trail=place(s*.135,-.76+.13*flutter,-.21+.054*flutter)
      trail.lerp(place(s*.092,-.18+.16*flutter,-.96+.084*fold),pace).clampLength(0,.992)
      const pole=place(s*.12,-pace,.98-pace*.7)
      solve(legs[i],legs[i][0].getWorldPosition(new V()).addScaledVector(trail,legLength),w,pole)
      const ankle=legs[i][2].getWorldPosition(new V()),floor=bed(ankle.x,ankle.z)
      if(ankle.y<floor+.1&&floor<f.water+.08){
        ankle.y=Math.min(floor+.1,ankle.y+.31*legLength)
        solve(legs[i],ankle,smoothstep(w,0,.18),pole)
      }
    }
    fresh()
  }
}
