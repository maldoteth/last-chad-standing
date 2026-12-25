import {Vector3 as V} from 'three'
import {aimsLow,strikeAt,twice} from './styles.js'

// Two strikes thrown at the same moment meet in the middle instead of
// passing through each other. Shins bounce off. Fists keep coming, faster
// each time, until one pair of hands gives way: tapping punch wins it.
const volley=['cross','jab','cross','jab']
// How far apart two outstretched arms or legs put them.
const room=a=>a.kind==='k'?1.55:a.cross?1.76:1.56
const meets=a=>!!a&&a.kind!=='f'&&!a.done&&!a.landed&&!a.special&&!a.rush&&!a.upper&&!twice(a)&&
  (a.kind==='k'?a.round:!aimsLow(a))
const pause=3.5
const left=a=>strikeAt(a)*a.duration-a.age
const fit=f=>f.hp>0&&!(f.stun>0)&&!(f.fall>0)&&!(f.evade>0)&&!f.heldBy&&!f.wind&&!f.swim

// strike(f,token) throws the next punch, met(live,point) plays the contact
// and over(winner,loser,live) hands out the reward. winner is null when both
// are thrown back.
export function clashes({strike,met,over}){
  let live=null,rest=-9
  function bind(f,b){
    const a=f.attack,c=b.attack,both=(left(a)+left(c))/2
    a.tempo=left(a)/both;c.tempo=left(c)/both
    a.clash=c.clash=live
    live.a=a;live.c=c;live.hit=false;live.wait=0
  }
  function drop(now){
    if(!live)return
    for(const x of [live.a,live.c]){x.clash=null;x.done=true}
    live=null;rest=now+pause
  }
  return {
    get live(){return live},
    // Still going, or over a moment ago.
    busy:now=>!!live||now<rest-pause+.25,
    has:f=>!!live&&(live.f===f||live.b===f),
    tap(){if(live)live.taps++},
    clear(){live=null;rest=-9},
    // Look for two strikes about to land together.
    // ring is off with other fighters around: one quick bang, no trading.
    watch(f,b,now,ring){
      if(live||now<rest)return false
      const a=f.attack,c=b.attack
      if(!meets(a)||!meets(c)||a.kind!==c.kind||a.target!==b||c.target!==f||!fit(f)||!fit(b))return false
      if(Math.abs(left(a)-left(c))>.08||Math.min(left(a),left(c))<.07||f.p.distanceTo(b.p)>2.1||
        !ring&&f.p.distanceTo(b.p)<1.2)return false
      this.begin(f,b,ring)
      return true
    },
    begin(f,b,ring){
      const kind=f.attack.kind,trade=ring&&kind==='j'&&!f.remote&&!b.remote
      live={f,b,kind,ring,step:0,rounds:trade?volley.length:0,taps:0,point:new V()}
      bind(f,b)
    },
    // Holding the button counts as slow tapping.
    step(dt,now,held){
      if(!live)return
      if(held)live.taps+=dt*3
      const {f,b,kind}=live
      if(!fit(f)||!fit(b)||f.attack!==live.a||b.attack!==live.c){drop(now);return}
      const line=b.p.clone().sub(f.p).setY(0),gap=line.length()||1
      line.multiplyScalar(1/gap)
      const push=Math.max(-dt*2.6,Math.min(dt*2.6,(room(live.a)-gap)/2))*(live.ring?1:0)
      if(!f.remote)f.p.addScaledVector(line,-push)
      if(!b.remote)b.p.addScaledVector(line,push)
      f.root.rotation.y=Math.atan2(line.x,line.z)
      b.root.rotation.y=Math.atan2(-line.x,-line.z)
      f.block=b.block=false;f.link=b.link=null
      const heads=[f,b].map(x=>(kind==='k'&&x.attack?.rib?x.targets.chest:x.targets.head).getWorldPosition(new V()))
      live.point.copy(f.p).add(b.p).multiplyScalar(.5)
      live.point.y=(heads[0].y+heads[1].y)/2-(kind==='k'?.16:.07)
      if(!live.hit)return
      live.wait+=dt
      if(live.wait<.045)return
      if(live.step>=live.rounds){
        const last=live
        drop(now)
        over(last)
        return
      }
      const token=volley[live.step++]
      strike(f,token);strike(b,token)
      if(!f.attack||!b.attack){drop(now);return}
      // Each exchange comes a little sooner than the one before.
      f.attack.duration=b.attack.duration=.3-.02*live.step
      bind(f,b)
    },
    // Called once both bodies are posed, so the freeze shows them touching.
    contact(){
      if(!live||live.hit||live.f.attack!==live.a||live.b.attack!==live.c||live.a.age<(strikeAt(live.a)-(live.kind==='k'?.03:.02))*live.a.duration-1e-6)return
      live.hit=true
      live.a.done=live.c.done=true
      met(live)
    }
  }
}
