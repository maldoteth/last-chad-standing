import {plant as underTruss,bay as passage} from './scale.js'

const {sin,cos,hypot,random}=Math
const fade=(d,inner,outer)=>Math.max(0,Math.min(1,(outer-d)/(outer-inner)))
export function soundscape(ctx){
  const bus=ctx.createGain(),effects=ctx.createGain()
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-10;limiter.ratio.value=5
  effects.connect(bus);bus.connect(limiter);limiter.connect(ctx.destination)
  // Early reflections under the two shelters. No feedback path.
  const reflections=ctx.createGain()
  reflections.gain.value=0
  for(const [delay,level,pan] of [[.038,.32,-.56],[.076,.22,.64],[.118,.13,-.2]]){
    const line=ctx.createDelay(.15),gain=ctx.createGain(),side=ctx.createStereoPanner()
    line.delayTime.value=delay;gain.gain.value=level;side.pan.value=pan
    effects.connect(line);line.connect(gain);gain.connect(side);side.connect(reflections)
  }
  reflections.connect(bus)
  const air=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate)
  const samples=air.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=random()*2-1
  function noise(type,hz,width){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    src.buffer=air
    filter.type=type;filter.frequency.value=hz;filter.Q.value=width
    src.connect(filter)
    return {src,filter}
  }
  function bed(hz,pan){
    const {src,filter}=noise('lowpass',hz,.38)
    const side=ctx.createStereoPanner(),amp=ctx.createGain()
    amp.gain.value=0;side.pan.value=pan
    filter.connect(side);side.connect(amp);amp.connect(bus)
    src.loop=true;src.start(0,random()*4)
    return (level,p=pan)=>{
      const t=ctx.currentTime
      amp.gain.setTargetAtTime(level,t,.126)
      side.pan.setTargetAtTime(p,t,.12)
    }
  }
  const shore=bed(610,-.46),wash=bed(1590,.54),water=bed(3450,0),cascade=bed(430,0),grove=bed(2070,-.33)
  let quiet=false,under=false,lastMix=-1
  function layer(src,node,level,attack,length,delay,pan){
    const t=ctx.currentTime+delay
    const env=ctx.createGain(),side=ctx.createStereoPanner()
    side.pan.value=pan
    env.gain.setValueAtTime(.0001,t)
    env.gain.exponentialRampToValueAtTime(level,t+attack)
    env.gain.exponentialRampToValueAtTime(.0001,t+length)
    node.connect(env);env.connect(side);side.connect(effects)
    if(src.buffer)src.start(t,random()*3)
    else src.start(t)
    src.stop(t+length+.01)
  }
  function burst(hz,strength,len,delay=0,pan=0,rise=.004,end=hz*.51){
    const {src,filter}=noise('bandpass',hz,.72)
    const t=ctx.currentTime+delay
    filter.frequency.setValueAtTime(hz,t)
    filter.frequency.exponentialRampToValueAtTime(end,t+len)
    layer(src,filter,strength,rise,len,delay,pan)
  }
  function body(hz,end,level,len,delay=0,pan=0){
    const o=ctx.createOscillator(),t=ctx.currentTime+delay
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+len*.76)
    layer(o,o,level,.004,len,delay,pan)
  }
  return {
    output:bus,
    mute(value){
      quiet=value
      bus.gain.setTargetAtTime(value?0:1,ctx.currentTime,.009)
    },
    update(p,yaw,time,playing){
      if(ctx.currentTime-lastMix<.055)return
      lastMix=ctx.currentTime
      under=hypot(p.x-130,p.z+221)<53||passage(p.x,p.z)||underTruss(p)
      reflections.gain.setTargetAtTime(under?1:0,ctx.currentTime,.11)
      const mix=playing&&!quiet?1:0
      const coast=under?0:mix*(1-fade(hypot(p.x,p.z),219,292))
      const wave=.5+.5*sin(time*1.35+.62*sin(time*.44))
      shore(coast*(.072+.133*wave))
      wash(coast*.063*wave*wave)
      const x=-104-p.x,z=-234-p.z,d=hypot(x,z)
      const falls=mix*fade(d,12,88)
      const side=(x*cos(yaw)+z*sin(yaw))/Math.max(d,1)
      water(falls*(.115+.022*sin(time*2)),side*.79)
      cascade(.27*falls,side*.55)
      const cover=Math.max(fade(hypot(p.x-221,p.z+91),2,13),fade(hypot(p.x+78,p.z-130),4,15))
      grove(mix*cover*(.019+.012*sin(time*.87)))
    },
    step(p,wet,pace,foot){
      if(quiet)return
      const x=p.x,z=p.z,pan=foot*.13
      const steel=passage(x,z)||underTruss(p)||Math.abs(x+136.5)<5.36&&Math.abs(z+132)<15||Math.abs(x-105)<7&&z>250
      const leaves=hypot(x+78,z-130)<10||hypot(x-221,z+91)<11
      const level=Math.min(1,pace)
      const pitch=.89+random()*.21
      body(109*pitch,46,.072*level,.094,0,pan)
      if(wet){
        burst(1640,.14,.27,0,pan,.026,3680)
        burst(870,.19,.18,.038,-pan)
      }else if(steel){
        burst(2400,.13,.122,0,pan)
        for(const f of [379,702,1213])body(f*pitch,f*.97*pitch,.019,.18,.009,pan)
      }else{
        burst(leaves?2850:1130,.077*level,.13,.008,pan)
        if(leaves)for(let i=0;i<3;i++)burst(3250+random()*2300,.048,.084,.028+i*.03,pan)
      }
    },
    swing(kick,pan){
      if(!quiet)burst(kick?590:920,kick?.29:.16,kick?.235:.138,0,pan,kick?.084:.054,2400)
    },
    hit(kind,guard,heavy){
      if(quiet)return
      const kick=kind==='k',level=guard?.46:heavy?1:.74,pitch=.93+random()*.13
      burst((guard?2840:1770)*pitch,.57*level,.098)
      burst(460*pitch,.83*level,kick?.235:.16,.008)
      body((kick?122:158)*pitch,guard?79:41,.38*level,kick?.244:.168,.005)
      burst(3800,.15*level,.116,.032,.19)
    }
  }
}
