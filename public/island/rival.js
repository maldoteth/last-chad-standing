// How the computer fights once someone is in range. A rival reads the
// other fighter, answers what it sees after a human delay, then picks its
// moment to step in with a combination and step out again. mash is how often
// it taps while fists clash, dash how often a second it sprints in, spring
// how often it jumps straight back up from a knockdown.
export const levels={
  easy:{name:'Easy',react:.34,see:.32,dodge:.04,parry:0,rest:[.5,1.2],combo:[1,3],punish:.25,special:.35,power:.5,mash:2.4,dash:.3,chase:0,spring:.15},
  normal:{name:'Normal',react:.18,see:.56,dodge:.12,parry:.07,rest:[.06,.4],combo:[2,4],punish:.6,special:.9,power:.6,mash:3.6,dash:.8,chase:.35,spring:.55},
  hard:{name:'Hard',react:.12,see:.82,dodge:.2,parry:.17,rest:[.02,.18],combo:[3,5],punish:.88,special:2,power:.84,mash:5,dash:1.4,chase:.75,spring:.9}
}
const reach={j:1.64,k:1.78,f:1.3},cost={j:6,k:12,f:20}
const between=([low,high])=>low+Math.random()*(high-low)
const clamp=(x,low,high)=>Math.min(high,Math.max(low,x))

export function mindset(){
  return {target:null,threat:null,answer:null,hurt:false,seen:0,guard:0,alarm:0,shell:0,
    combo:[],patience:0,rest:.2,turn:Math.random()<.5?1:-1,turning:1,opening:false,stay:1.5}
}

// Build a combination from what this fighter is good at.
function combination(style,target,covered,level,energy){
  const size=Math.round(between(level.combo)),keys=[]
  const kick=style.kick**4,grab=.5*style.grab**5
  // Gloves up for a while: go around them with a throw or under with a kick.
  if(covered>.45&&Math.random()<(.35+.4*grab)*level.see*1.3)return energy>28?['j','f']:['j','j']
  for(let i=0;i<size;i++){
    const last=i===size-1
    keys.push(Math.random()*(1.7+kick)<(last?kick*1.35:kick*.35)?'k':'j')
  }
  if(size<3&&Math.random()<.16*grab*level.see&&!target.attack)keys[keys.length-1]='f'
  return keys
}

export function think(f,target,dist,dt,now,level,style){
  const m=f.mind??=mindset(),out={ahead:0,side:0,block:false,key:null}
  if(m.target!==target){
    Object.assign(m,mindset(),{target})
    m.rest=between(level.rest)*.6
  }
  m.guard-=dt;m.alarm-=dt;m.turning-=dt;m.rest-=dt
  m.shell=target.block&&target.stun<=0?m.shell+dt:0
  const ready=f.cd<=0&&!f.attack&&!f.wind&&f.stun<=0&&f.fall<=0&&!f.heldBy
  if(f.stun>0||f.fall>0){
    // Hit: forget the plan and expect more of the same.
    m.combo.length=0;m.alarm=.7;m.hurt=true
  }else if(m.hurt){
    // Cover up on the way out of it, or swing straight back.
    m.hurt=false
    if(Math.random()<level.see*.75)m.guard=.24+.2*Math.random()
    m.rest=.5*between(level.rest)
  }

  // Watch for a strike or a special aimed this way.
  const a=target.attack,wound=target.wind?.target===f?target.wind:null
  const threat=a&&a.target===f&&!a.done&&dist<2.1?a:wound
  if(threat!==m.threat){
    m.threat=threat;m.seen=0;m.answer=null
    if(threat){
      const kind=wound?'x':a.kind,roll=Math.random()
      const see=clamp(level.see+(m.alarm>0?.15:0)-(kind==='j'?.08:0),0,.95)
      if(kind==='f')m.answer=roll<see*.55?'dodge':null
      else if(roll<level.parry)m.answer='parry'
      else if(roll<level.parry+level.dodge*(kind==='x'?2.4:kind==='k'?1.3:.5))m.answer='dodge'
      else if(roll<see)m.answer=kind==='x'&&dist<1.25&&Math.random()<level.punish*.4?'stop':'block'
    }
  }
  if(threat){
    m.seen+=dt
    // Under fire the guard is already on its way up.
    const noticed=m.seen>=level.react*(m.alarm>0?.45:1)
    const left=wound?1:a.duration*(a.kind==='k'?.505:a.kind==='f'?.28:.47)-a.age
    if(m.answer==='block'&&noticed)m.guard=.16
    else if(m.answer==='parry'&&left<.13)m.guard=.1
    else if(m.answer==='dodge'&&noticed&&left<.2&&f.en>=22&&ready){out.key='v';m.answer=null;m.rest=.1;return out}
    else if(m.answer==='stop'&&noticed&&ready){out.key='j';m.answer=null;return out}
  }

  // A missed swing, a parried arm or a reeling rival is an opening.
  const open=target.open>now||target.stun>.1||!!a&&a.done&&(!a.landed||a.guarded)&&a.age<a.duration*.8
  if(open&&!m.opening&&f.stun<=0&&Math.random()<level.punish){
    if(!m.combo.length)m.combo=combination(style,target,0,level,f.en)
    m.rest=0
  }
  m.opening=open
  const tired=f.en<16
  if(!m.combo.length&&m.rest<=0&&!tired&&target.fall<=0){
    m.combo=combination(style,target,m.shell,level,f.en)
    m.patience=1.5
  }
  if(m.combo.length){
    const key=m.combo[0]
    m.patience-=dt
    out.ahead=clamp((dist-reach[key]+.16)*3.2,-.2,.92)
    if(target.fall>0||m.patience<0||f.en<cost[key]+4)m.combo.length=0
    else if(ready&&dist<=reach[key]&&m.guard<=0){
      out.key=m.combo.shift()
      m.patience=1
    }
    if(!m.combo.length){
      m.rest=between(level.rest)
      m.stay=1.32+.36*Math.random()
    }
  }else{
    // Out of range between exchanges: drift around the rival, test the
    // distance and wait longer when short of breath.
    // Someone getting up is met at arm's length, with the next blow ready.
    if(target.fall>0)m.rest=Math.min(m.rest,.3*(1-level.punish))
    const stay=target.fall>.75?1.9:target.fall>0?1.5:tired?1.9:m.stay+.13*Math.sin(now*2.3+f.id)
    out.ahead=clamp((dist-stay)*1.5,-.34,.5)
    if(m.turning<=0){
      m.turning=.7+1.7*Math.random()
      if(Math.random()<.55)m.turn=-m.turn
    }
    out.side=m.turn*(dist<2.4?.17:.08)
  }
  if(m.guard>0&&!f.attack&&!f.wind){out.block=true;out.key=null;out.ahead=Math.min(out.ahead,0)}
  return out
}
