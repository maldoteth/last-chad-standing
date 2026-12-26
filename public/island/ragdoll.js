import {Vector3} from 'three'
import {boxContact} from './boxContact.js'

// A knocked out body as sixteen weighted points. Bones hold their exact
// length, joints stop at natural limits and the muscles let go over the
// first moments, so the fall starts from the pose that took the blow.
export const joints={hipL:0,hipR:1,shoulderL:2,shoulderR:3,neck:4,head:5,elbowL:6,elbowR:7,handL:8,handR:9,
  kneeL:10,kneeR:11,ankleL:12,ankleR:13,toeL:14,toeR:15}
export const mass=[5,5,3.4,3.4,2.6,1.7,1.1,1.1,.6,.6,2,2,1,1,.35,.35]
const radius=[.105,.105,.085,.085,.075,.115,.05,.05,.055,.055,.07,.07,.05,.05,.025,.025]
const bones=[[0,1],[2,3],[2,4],[3,4],[4,5],[2,6],[3,7],[6,8],[7,9],[0,10],[1,11],[10,12],[11,13],[12,14],[13,15]]
// Trunk braces give a little. The spine can curl, but never fold.
const braces=[[0,2,.4],[1,3,.4],[0,3,.4],[1,2,.4],[0,4,.35],[1,4,.35],[2,5,.5],[3,5,.5]]
// Closest and furthest a pair may come, as shares of the rest distance.
const limits=[[0,12,.34,.995],[1,13,.34,.995],[2,8,.3,.995],[3,9,.3,.995],[10,14,.86,1.13],[11,15,.86,1.13],
  [4,12,.5,1.2],[4,13,.5,1.2]]
// Limbs lie beside the body and each other, never inside it.
const apart=[[10,11,.17],[12,13,.13],[8,4,.2],[9,4,.2],[6,7,.34],[8,9,.12],[6,0,.17],[7,1,.17],[8,0,.17],[9,1,.17],[8,1,.17],[9,0,.17]]
// The trunk is a flattened column from hips to neck. Points along each
// forearm, out to the knuckles, stay on the side they fell from.
const trunk={wide:.175,deep:.125},forearm=[[.5,.04],[1,.045],[1.4,.055]]
const gravity=9.81

export function ragdoll(rest,scale){
  const p=rest.map(v=>v.clone()),before=p.map(v=>v.clone()),floor=p.map(()=>0),firm=[]
  const length=(a,b)=>rest[a].distanceTo(rest[b])
  const rods=bones.map(([a,b])=>[a,b,length(a,b),1])
  const soft=braces.map(([a,b,k])=>[a,b,length(a,b),k])
  const legs=[[0,10,12],[1,11,13]].map(([a,b,c])=>[a,b,c,length(a,b)+length(b,c)])
  const arms=[[2,6,8],[3,7,9]].map(([a,b,c])=>[a,b,c,length(a,b)+length(b,c)])
  const delta=new Vector3(),axis=new Vector3(),front=new Vector3(),side=new Vector3(),spine=new Vector3(),near=new Vector3()
  const centre=new Vector3(),spot=new Vector3(),facing=[1,1]
  // The hips and shoulders while someone else has hold of them.
  const grips=[0,1,2,3].map(()=>({from:new Vector3(),to:new Vector3(),now:new Vector3()}))
  let held=0,slammed=false,landed=Infinity
  let age=0,rested=0,tense=1,weight=1,hang=0
  // The hardest the trunk ran into something upright since the last look.
  const face={x:0,z:0,depth:0},slam={at:new Vector3(),x:0,z:0,speed:0,through:null}
  let braked=0
  // Boards give way to anyone who comes in with some speed, from the side or
  // from above, and take a part of it. True once they have.
  function crash(b){
    for(let i=0;i<p.length;i++){
      if(p[i].y-radius[i]*scale>b.top||!boxContact(p[i].x-b.x,p[i].z-b.z,b.w,b.d,radius[i]*scale,face))continue
      const speed=p[i].distanceTo(before[i])*120
      if(speed<1.7||i>7&&i<10)continue
      b.broken=true
      slam.at.copy(p[i]);slam.through=b;slam.speed=speed
      slam.x=p[i].x-before[i].x;slam.z=p[i].z-before[i].z
      for(let k=0;k<p.length;k++)before[k].lerp(p[k],.3)
      return true
    }
    return false
  }
  // A solid block, or one side of a cage, which gives a little.
  function touches(b,q,r){
    if(!b.mesh)return boxContact(q.x-b.x,q.z-b.z,b.w,b.d,r,face)
    const deep=b.nx*q.x+b.nz*q.z+r-.09-b.off
    if(deep<=0)return false
    face.x=-b.nx;face.z=-b.nz;face.depth=deep
    return true
  }
  function meet(b,first){
    if(b.brittle&&(b.broken||crash(b)))return
    let speed=0,x=0,z=0,at=0
    for(let i=0;i<p.length;i++){
      if(b.brittle&&p[i].y>b.top)continue
      if(!touches(b,p[i],(radius[i]+(i<4?.04:0))*scale))continue
      const vx=(p[i].x-before[i].x)*120,vz=(p[i].z-before[i].z)*120,into=-(vx*face.x+vz*face.z)
      p[i].x+=face.x*face.depth;p[i].z+=face.z*face.depth
      if(i<6&&into>speed){speed=into;x=face.x;z=face.z;at=i}
      // It gives back next to nothing, and rough steel holds on to skin.
      const drag=first?.6:.94,back=Math.max(0,into)*.12
      const slide=-vx*face.z+vz*face.x
      before[i].x=p[i].x-(back*face.x-slide*drag*face.z)/120
      before[i].z=p[i].z-(back*face.z+slide*drag*face.x)/120
      before[i].y=p[i].y-(p[i].y-before[i].y)*(first?.8:.985)
    }
    if(speed<2.2||braked>age-.5||b.brittle)return
    braked=age;slam.through=null
    slam.at.copy(p[at]);slam.x=x;slam.z=z;slam.speed=speed
    // Flattened against it for a moment, then the body slides down.
    weight=.3;hang=.1+.02*Math.min(speed,6)
    for(let i=0;i<p.length;i++)before[i].lerp(p[i],.45)
  }
  function pull(a,b,want,k){
    delta.subVectors(p[b],p[a])
    const d=delta.length()
    if(d<1e-5)return
    const total=mass[a]+mass[b]
    delta.multiplyScalar((d-want)/d*k)
    p[a].addScaledVector(delta,mass[b]/total)
    p[b].addScaledVector(delta,-mass[a]/total)
  }
  function clearTrunk(){
    centre.addVectors(p[0],p[1]).multiplyScalar(.5)
    spine.addVectors(p[2],p[3]).multiplyScalar(.5).sub(centre)
    const tall=spine.length()
    spine.divideScalar(tall)
    side.subVectors(p[0],p[1]).add(p[2]).sub(p[3])
    side.addScaledVector(spine,-side.dot(spine)).normalize()
    front.crossVectors(side,spine)
    for(const i of [0,1]){
      const elbow=p[6+i],hand=p[8+i],own=i?-1:1
      for(const [along,thick] of forearm){
        spot.lerpVectors(elbow,hand,along).sub(centre)
        const y=spot.dot(spine),x=spot.dot(side),z=spot.dot(front)
        if(y<-.12*scale||y>tall+.05*scale)continue
        const wide=(trunk.wide+thick)*scale,deep=(trunk.deep+thick)*scale
        if((x/wide)**2+(z/deep)**2>=1){
          if(along===1)facing[i]=z<0?-1:1
          continue
        }
        // Out through the front or back it came from, or past the ribs.
        const ahead=facing[i]*deep*Math.sqrt(Math.max(0,1-(x/wide)**2))-z
        const out=own*wide*Math.sqrt(Math.max(0,1-(z/deep)**2))-x
        // An arm caught between the back and the ground slides out sideways.
        const buried=centre.y+spot.y+front.y*ahead<floor[8+i]+.5*thick*scale
        if(buried||Math.abs(out)<Math.abs(ahead))delta.copy(side).multiplyScalar(out)
        else delta.copy(front).multiplyScalar(ahead)
        const near=Math.max(0,1-along),far=Math.min(1,along),share=.7/(near*near+far*far)
        elbow.addScaledVector(delta,near*share)
        hand.addScaledVector(delta,far*share)
      }
    }
  }
  function relax(){
    for(const [a,b,want,k] of soft)pull(a,b,want,k)
    // Tension left in the body: it topples before it crumples.
    const hold=tense*Math.exp(-age*7)
    if(hold>.02)for(const [a,b,want] of firm)pull(a,b,want,.12*hold)
    for(const [pair,list] of [[legs,limits.slice(0,2)],[arms,limits.slice(2,4)]])pair.forEach(([a,,c,full],i)=>{
      const d=p[a].distanceTo(p[c]),[,,low,high]=list[i]
      if(d<full*low)pull(a,c,full*low,1)
      else if(d>full*high)pull(a,c,full*high,1)
    })
    for(const [a,b,low,high] of limits.slice(4)){
      const r=length(a,b),d=p[a].distanceTo(p[b])
      if(d<r*low)pull(a,b,r*low,.7)
      else if(d>r*high)pull(a,b,r*high,.7)
    }
    for(const [a,b,want] of apart){
      const w=want*scale
      if(p[a].distanceToSquared(p[b])<w*w)pull(a,b,w,.6)
    }
    clearTrunk()
    if(held)grips.forEach((g,i)=>p[i].lerp(g.now,held))
    // Knees fold one way only.
    side.subVectors(p[0],p[1])
    spine.addVectors(p[2],p[3]).sub(p[0]).sub(p[1])
    front.crossVectors(side,spine).normalize()
    for(const [a,b,c] of legs){
      axis.subVectors(p[c],p[a])
      const l=axis.lengthSq()
      if(l<1e-4)continue
      near.copy(p[a]).addScaledVector(axis,delta.subVectors(p[b],p[a]).dot(axis)/l)
      delta.copy(front).addScaledVector(axis,-front.dot(axis)/l)
      if(delta.lengthSq()<.04)continue
      delta.normalize()
      const bow=axis.subVectors(p[b],near).dot(delta)
      if(bow<.015){
        p[b].addScaledVector(delta,(.015-bow)*.6)
        p[a].addScaledVector(delta,-(.015-bow)*.12)
        p[c].addScaledVector(delta,-(.015-bow)*.28)
      }
    }
    for(const [a,b,want] of rods)pull(a,b,want,1)
  }
  // What to draw: slow motion asks for less than a whole step at a time.
  const shown=p.map(()=>new Vector3()),last=p.map(()=>new Vector3())
  let spare=0,rough=1
  return {
    p:shown,slam,
    get age(){return age},
    // Speeds are in metres a second, one per point. The harder the blow,
    // the less the muscles hold the pose together: 1 is braced, 0 is limp.
    // A body that comes in fast skids: the ground holds it less.
    start(points,speeds,braced=1,skid=1){
      tense=braced;rough=skid
      age=rested=held=spare=0;slammed=false;landed=Infinity;weight=1;braked=-1;slam.speed=0
      facing.fill(1)
      points.forEach((v,i)=>{p[i].copy(v);last[i].copy(v);shown[i].copy(v);before[i].copy(v).addScaledVector(speeds[i],-1/120)})
      firm.length=0
      for(const [a,b] of [[0,12],[1,13],[2,8],[3,9],[4,12],[4,13]])firm.push([a,b,p[a].distanceTo(p[b])])
    },
    // Take the trunk to these four points by the end of the next step.
    carry(points,strength){
      grips.forEach((g,i)=>{g.from.copy(held?g.to:p[i]);g.to.copy(points[i])})
      held=strength;rested=0
    },
    // Hang in the air for whoever is on the way to catch them again.
    float(share,rise){
      weight=share;hang=.7
      for(let i=0;i<p.length;i++){
        delta.subVectors(p[i],before[i])
        delta.set(delta.x*.7,delta.y*.3+rise/120*.7,delta.z*.7)
        before[i].subVectors(p[i],delta)
      }
    },
    // Running into someone takes most of the speed.
    slow(share){for(let i=0;i<p.length;i++)before[i].lerp(p[i],1-share)},
    // Hit once more: the trunk takes the new speed, the limbs trail behind.
    // Turn brings the feet up and the head down.
    strike(way,turn){
      weight=1;tense=.2;rough=1;slammed=false;landed=Infinity;rested=0
      for(let i=0;i<p.length;i++){
        delta.subVectors(p[i],before[i]).multiplyScalar(.25).addScaledVector(way,(i<6?1.08:i<8?.8:i<10?.6:.75)/120)
        delta.y+=(i===5?-1:i===4?-.8:i<4&&i>1?-.6:i<2?.3:i<10?-.5:i<12?1:1.5)*turn/120
        before[i].subVectors(p[i],delta)
      }
    },
    // Let go: the trunk keeps its speed and the legs come along with it
    // instead of whipping over the head.
    release(){
      if(!held)return
      held=0;slammed=true
      delta.set(0,0,0)
      for(let i=0;i<4;i++)delta.add(p[i]).sub(before[i])
      delta.multiplyScalar(.25)
      for(let i=10;i<16;i++){
        spot.subVectors(p[i],before[i]).lerp(delta,.85)
        before[i].subVectors(p[i],spot)
      }
    },
    step(time,ground,walls){
      if(rested>.6)return
      for(let i=0;i<p.length;i++)floor[i]=ground(p[i].x,p[i].z,p[i].y)
      let quick=0
      const whole=Math.min(time,.05),until=spare+whole+1e-6
      for(let left=until;left>=1/120;left-=1/120){
        const dt=1/120
        age+=dt
        if(weight<1&&(hang-=dt)<0)weight=1
        if(held)for(const g of grips)g.now.lerpVectors(g.from,g.to,Math.min(1,(until-left+dt)/until))
        for(let i=0;i<p.length;i++)last[i].copy(p[i])
        for(let i=0;i<p.length;i++){
          // The ground takes the speed out of a body slammed flat on it.
          delta.subVectors(p[i],before[i]).multiplyScalar(age<landed?.9965:age-landed<.1?.94:.985)
          const l=delta.length()
          if(l>.12)delta.multiplyScalar(.12/l)
          before[i].copy(p[i])
          p[i].add(delta)
          p[i].y-=weight*gravity*dt*dt
        }
        for(let n=0;n<10;n++){
          relax()
          for(let i=0;i<p.length;i++){
            const low=floor[i]+radius[i]*scale
            if(p[i].y>=low)continue
            p[i].y=low
            if(slammed&&i<4)landed=Math.min(landed,age)
            // Skin drags on the ground, and nothing bounces twice.
            before[i].y=low+(before[i].y-low)*.25
            const grip=(n?.06:.3)*rough
            before[i].x+=(p[i].x-before[i].x)*grip
            before[i].z+=(p[i].z-before[i].z)*grip
          }
          if(walls)for(const b of walls)meet(b,!n)
        }
      }
      spare=until-1e-6-Math.floor(until*120)/120
      for(let i=0;i<p.length;i++)shown[i].lerpVectors(last[i],p[i],Math.min(1,Math.max(0,spare*120)))
      for(let i=0;i<p.length;i++)quick=Math.max(quick,p[i].distanceToSquared(before[i]))
      rested=age>1.2&&quick<1e-7?rested+time:0
    }
  }
}
