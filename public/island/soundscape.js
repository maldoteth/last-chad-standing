import {plant as underTruss,bay as passage,ridgeX,ridgeZ,pier,onSlip} from './scale.js'
import {vents,sprayPower,lavaWidth,lavaHeight} from './magma.js'
import {summitZ} from './highlands.js'
import {crossingHeight} from './crossings.js'
import {belt,beltLength,parcels,lightCount,millDoor} from './oreLine.js'

const {sin,hypot,random}=Math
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
  // Reflections from the gallery walls arrive first. The far side of
  // the lava lake returns a darker, wider tail as the passage opens.
  const chamber=ctx.createGain(),stone=ctx.createBiquadFilter()
  chamber.gain.value=0
  stone.type='lowpass';stone.frequency.value=1650;stone.Q.value=.43
  effects.connect(stone);stone.connect(chamber)
  for(const [path,gain,pan] of [[81,.23,.58],[116,.17,-.67],[187,.105,.32],[276,.066,-.46],[382,.038,.16]]){
    const line=ctx.createDelay(1.2),amp=ctx.createGain(),side=ctx.createStereoPanner()
    line.delayTime.value=path/343;amp.gain.value=gain;side.pan.value=pan
    chamber.connect(line);line.connect(amp);amp.connect(side);side.connect(bus)
  }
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
  const furnace=bed(173,0),crackle=bed(1160,.26)
  const turbines=[bed(236,0),bed(194,0)]
  const jets=vents.map(()=>({hiss:bed(840,0),lastCycle:null}))
  function ventSound(p,right,time,giant,level){
    const width=giant?lavaWidth:1,height=giant?lavaHeight:1
    const duration=Math.sqrt(height)
    for(let i=0;i<jets.length;i++){
      const jet=jets[i],vent=vents[i]
      if(!level){
        if(jet.lastCycle!==null)jet.hiss(0)
        jet.lastCycle=null
        continue
      }
      const dx=(giant?0:ridgeX)+vent.x*width-p.x
      const dz=(giant?summitZ:ridgeZ)+vent.y*width-p.z
      const distance=hypot(dx,dz,3.43*height-p.y-1.42)
      const pan=.86*(dx*right.x+dz*right.z)/Math.max(1,distance)
      // The sound of the initial uplift reaches the crossing before
      // the long hiss of the spray. Use the same slowed clock as the
      // scaled fountain, with propagation measured in world metres.
      const local=(time-distance/343)/duration+vent.z
      const cycle=Math.floor(local/vent.w),age=local-cycle*vent.w
      const power=level*fade(distance,12*width,44*width)
      const plume=sprayPower(age)
      jet.hiss(.165*power*plume*(.81+.19*sin(17*age+i)),pan)
      if(power>.01&&jet.lastCycle===cycle-1&&age*duration<.24){
        const strength=power*(i?.86:1)
        burst(giant?148:238,1.08*strength,giant?1.87:.84,0,pan,.063,62)
        burst(giant?518:870,.36*strength,giant?1.42:.71,.08,pan,.12,154)
        body(giant?78:106,giant?34:49,.063*strength,giant?.96:.48,.025,pan*.6)
      }
      jet.lastCycle=cycle
    }
  }
  // Kenney Impact Sounds 1.0 (CC0). Keep the procedural layers available
  // during loading and on browsers without an Ogg Vorbis decoder.
  const clips=new Map(),last=new Map()
  // Align the recorded attack with the procedural low end. Inspect
  // only the lead-in at decode time, leaving a short ramp before the
  // first audible sample. Quiet or gradually rising clips play whole.
  function impactStart(buffer){
    const rate=buffer.sampleRate
    let first=Math.min(buffer.length,Math.floor(rate*.045))
    let found=false
    for(let channel=0;channel<buffer.numberOfChannels;channel++){
      const data=buffer.getChannelData(channel)
      for(let i=0;i<first;i++){
        if(Math.abs(data[i])<.003)continue
        first=i
        found=true
        break
      }
    }
    return found?Math.max(0,first/rate-.002):0
  }
  function sample(name,volume,pan=0,rate=1,delay=0,cutoff=0){
    const bank=clips.get(name)
    if(!bank?.length||quiet)return false
    const previous=last.get(name)
    let n=Math.floor(random()*(previous===undefined?bank.length:bank.length-1))
    if(bank.length>1&&previous!==undefined&&n>=previous)n++
    last.set(name,n)
    const src=ctx.createBufferSource(),gain=ctx.createGain(),side=ctx.createStereoPanner()
    const {buffer,offset}=bank[n]
    src.buffer=buffer;src.playbackRate.value=rate*(.93+.13*random())
    gain.gain.value=volume;side.pan.value=pan
    if(cutoff>0){
      const filter=ctx.createBiquadFilter()
      filter.type='lowpass';filter.frequency.value=Math.min(cutoff,ctx.sampleRate*.46)
      filter.Q.value=.62
      src.connect(filter);filter.connect(gain)
    }else src.connect(gain)
    gain.connect(side);side.connect(effects);src.start(ctx.currentTime+delay,offset)
    return true
  }
  if(document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"')){
    for(const name of ['impactPunch_heavy','impactPunch_medium','impactSoft_heavy','impactSoft_medium',
      'footstep_concrete','footstep_grass','footstep_wood','impactMetal_medium']){
      const bank=[]
      clips.set(name,bank)
      const impact=name.startsWith('impactPunch')||name.startsWith('impactSoft')
      const count=impact?5:name==='impactMetal_medium'?1:3
      for(let i=0;i<count;i++){
        fetch('/island/kit/'+name+'_00'+i+'.ogg').then(r=>r.arrayBuffer())
          .then(data=>ctx.decodeAudioData(data)).then(buffer=>{
            const offset=impact?impactStart(buffer):0
            bank.push({buffer,offset})
          }).catch(()=>{})
      }
    }
  }
  // The ringside announcer. Lines load with the first sound and a new
  // call cuts off the last one.
  const lines=new Map()
  let speaking=null
  for(const name of ['round_1','round_2','final_round','fight','time','you_win','you_lose','flawless_victory','choose_your_character'])
    fetch('/island/kit/voice/'+name+'.ogg').then(r=>{
      if(!r.ok)throw new Error('Missing line')
      return r.arrayBuffer()
    }).then(data=>ctx.decodeAudioData(data)).then(buffer=>lines.set(name,buffer)).catch(()=>{})
  function announce(name,delay=0){
    const buffer=lines.get(name)
    if(!buffer)return false
    speaking?.stop()
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    src.buffer=buffer;gain.gain.value=.92
    src.connect(gain);gain.connect(bus)
    src.onended=()=>{if(speaking===src)speaking=null}
    speaking=src
    src.start(ctx.currentTime+delay)
    return true
  }
  // The people round the ring: a murmur under the fight, and a gasp, a
  // cheer or a roar for what they see. Loaded with the first bout.
  let ringside=null,nextCall=0
  function openStands(){
    if(ringside)return
    ringside={gain:ctx.createGain(),level:0}
    ringside.gain.gain.value=0
    ringside.gain.connect(bus)
    const read=name=>fetch('/island/crowd/'+name+'.mp3').then(r=>{
      if(!r.ok)throw new Error('Missing crowd')
      return r.arrayBuffer()
    }).then(data=>ctx.decodeAudioData(data))
    read('murmur').then(buffer=>{
      const src=ctx.createBufferSource()
      src.buffer=buffer;src.loop=true
      src.connect(ringside.gain);src.start(0,random()*buffer.duration)
    }).catch(()=>{})
    for(const [name,count] of [['ooh',3],['cheer',2],['roar',2]]){
      const bank=[]
      clips.set(name,bank)
      for(let i=0;i<count;i++)read(name+'_'+i).then(buffer=>bank.push({buffer,offset:0})).catch(()=>{})
    }
  }
  // Rolling cutoff, level and tread texture for each contact surface.
  const rubber={asphalt:[410,.043,.48],deck:[690,.052,.84],stone:[840,.061,.63],
    ash:[1170,.048,.52],sand:[335,.083,.46],earth:[930,.059,.61]}
  function tyreVoice(){
    const {src,filter}=noise('lowpass',400,.5)
    const tread=ctx.createGain(),scrub=ctx.createGain(),resonance=ctx.createBiquadFilter()
    const pan=ctx.createStereoPanner()
    tread.gain.value=scrub.gain.value=0
    resonance.type='bandpass';resonance.Q.value=5
    filter.connect(tread);tread.connect(pan)
    src.connect(resonance);resonance.connect(scrub);scrub.connect(pan)
    pan.connect(effects)
    src.loop=true;src.start(0,random()*4)
    return {src,filter,tread,scrub,resonance,pan}
  }
  // Load on first drive. A late decode belongs to the sound bank,
  // never to a car the player may have already left.
  const revs=Array.from({length:6},(_,i)=>({file:i?'loop_'+i+'_0':'loop_0'}))
  function loadRevs(){
    for(const clip of revs){
      if(clip.buffer||clip.loading)continue
      clip.loading=true
      fetch('/island/kit/engine/'+clip.file+'.wav').then(response=>{
        if(!response.ok)throw new Error('Missing engine loop')
        return response.arrayBuffer()
      }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
        // Match perceived level across recordings without flattening
        // the exhaust pulses within any individual loop.
        const pcm=buffer.getChannelData(0)
        let energy=0
        for(let i=0;i<pcm.length;i++)energy+=pcm[i]*pcm[i]
        clip.trim=Math.min(3,.16/Math.max(.001,Math.sqrt(energy/pcm.length)))
        clip.buffer=buffer
      }).catch(()=>{}).finally(()=>{clip.loading=false})
    }
  }
  function exhaust(engine,t,type,rev,push){
    const tuning=type==='sport'?1.04:type==='buggy'?.93:.8
    const position=rev*(revs.length-1)
    let power=0
    for(const [i,clip] of revs.entries()){
      const gap=position-i
      const weight=Math.abs(gap)<1?Math.cos(gap*Math.PI*.5):0
      let voice=engine.loops[i]
      if(!voice&&weight>0&&clip.buffer){
        const src=ctx.createBufferSource(),amp=ctx.createGain()
        src.buffer=clip.buffer
        src.loop=true
        amp.gain.value=0
        src.connect(amp);amp.connect(engine.intake)
        src.playbackRate.value=tuning*(1+.115*gap)
        src.start(t)
        voice=engine.loops[i]={src,amp}
      }
      if(!voice)continue
      power+=weight*weight
      voice.amp.gain.setTargetAtTime(weight*clip.trim,t,.036)
      voice.src.playbackRate.setTargetAtTime(tuning*(1+.115*Math.max(-1,Math.min(1,gap))),t,.043)
    }
    // Close the intake on a lift or shift, keeping the quieter low
    // exhaust note audible while the tyres roll through the change.
    engine.intake.frequency.setTargetAtTime(540+rev*1450+push*(1350+rev*2450),t,.047)
    engine.exhaust.gain.setTargetAtTime(.135+.115*rev+.145*push,t,.04)
    return Math.min(1,power)
  }
  let engine=null,lastRev=-1
  function motor(speed,load=0,type='suv',tyreContacts,camera){
    const t=ctx.currentTime
    if(speed==null){
      if(engine){
        engine.level.gain.setTargetAtTime(0,t,.025)
        engine.exhaust.gain.setTargetAtTime(0,t,.025)
        for(const voice of engine.loops)voice?.src.stop(t+.16)
        for(const voice of engine.tyres){
          voice.tread.gain.setTargetAtTime(0,t,.025)
          voice.scrub.gain.setTargetAtTime(0,t,.025)
          voice.src.stop(t+.16)
        }
        engine.src.stop(t+.16);engine=null
      }
      return
    }
    if(!engine){
      loadRevs()
      const intake=ctx.createBiquadFilter(),output=ctx.createGain()
      intake.type='lowpass';intake.Q.value=.53
      output.gain.value=0
      intake.connect(output);output.connect(effects)
      const src=ctx.createOscillator(),level=ctx.createGain(),tone=ctx.createBiquadFilter()
      const partials=type==='buggy'?[0,.49,.38,.28,.43,.09,.16,.13,.19]:
        type==='sport'?[0,.29,.58,.21,.33,.14,.26,.08,.14]:[0,.66,.23,.47,.12,.17,.22,.07,.095]
      src.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9),new Float32Array(partials)))
      src.frequency.value=type==='sport'?44:type==='buggy'?39:31
      level.gain.value=0
      src.connect(tone);tone.connect(level);level.connect(effects)
      src.start()
      engine={src,level,tone,intake,exhaust:output,loops:[],tyres:Array.from({length:4},tyreVoice),
        gear:0,shiftEnd:0,blipEnd:0};lastRev=-1
    }
    if(t-lastRev<.04)return
    lastRev=t
    const v=Math.abs(speed)
    // Keep a lower downshift threshold so a held speed cannot chatter
    // between ratios. Unload the engine briefly on each upshift.
    if(speed<=0){
      engine.gear=0
      engine.blipEnd=engine.shiftEnd=0
    }
    else if(v>[8,16,23,Infinity][engine.gear]){
      engine.gear++;engine.shiftEnd=t+.115
    }else if(v<[0,6.4,13.8,20.6][engine.gear]){
      engine.gear--
      if(v>3)engine.blipEnd=t+.145
    }
    const gear=[1,1.54,2.16,2.79][engine.gear]
    const blip=Math.max(0,(engine.blipEnd-t)/.145)
    const push=t<engine.shiftEnd?0:Math.max(load,.44*blip)
    const rev=Math.min(1,.9*v/(gear*10.6)+.081*push+.084*blip)
    const recorded=exhaust(engine,t,type,rev,push)
    const idle=type==='sport'?44:type==='buggy'?39:31
    const pulse=idle+v*(type==='sport'?13.2:10.7)/gear+push*7+1.3*sin(13*t)
    engine.src.frequency.setTargetAtTime(pulse,t,.072)
    engine.tone.frequency.setTargetAtTime(135+pulse*(1.9+2.6*push),t,.056)
    engine.level.gain.setTargetAtTime((.042+.024*Math.min(1,v/9)+.041*push)*(1-.89*recorded),t,.046)
    // Let the tyres coast through shifts and throttle lift. Each side
    // crosses a verge at its own time and follows the camera on look-back.
    const contacts=v>.1?tyreContacts?.(camera):null
    const pace=Math.min(1,v/22)
    for(const [i,voice] of engine.tyres.entries()){
      const patch=contacts?.[i]
      const [hz,level,q]=rubber[patch?.kind]??rubber.asphalt
      const pressure=patch?.load??0
      voice.pan.pan.setTargetAtTime(patch?.pan??0,t,.055)
      voice.filter.frequency.setTargetAtTime(hz*(.66+.73*pace),t,.065)
      voice.filter.Q.setTargetAtTime(q,t,.065)
      voice.tread.gain.setTargetAtTime(level*pressure*pace,t,.058)
      voice.resonance.frequency.setTargetAtTime(530+410*pace+110*pressure+16*i,t,.042)
      voice.scrub.gain.setTargetAtTime(.052*pressure*(patch?.scrub??0)*Math.min(1,v/9),t,.039)
    }
  }
  const sweeps=new WeakMap()
  const bagHits=new WeakSet()
  const receivers=new WeakMap()
  // Keep the receiver's pose on the same simulation clock as the
  // incoming wrist or ankle. Which arm catches it is only known later.
  function listen(action){
    const target=action.target,rig=target?.targets
    if(!rig)return
    let pose=receivers.get(action)
    if(!pose){
      const point=()=>target.p.clone()
      pose={arms:[0,1].map(()=>[point(),point(),point()]),mark:point()}
      receivers.set(action,pose)
    }
    pose.at=action.age
    const bodyHit=action.hook||action.kind==='k'&&(!action.round||action.rib)
    pose.joint=bodyHit?rig.chest:rig.head
    pose.joint.getWorldPosition(pose.mark)
    for(let i=0;i<2;i++){
      const [,elbow,wrist]=rig.arms[i]
      elbow.getWorldPosition(pose.arms[i][0])
      wrist.getWorldPosition(pose.arms[i][1])
      const finger=rig.knuckles?.[i]??wrist
      finger.getWorldPosition(pose.arms[i][2])
    }
  }
  function relativeMotion(action,surface){
    const velocity=action.contactVelocity
    const pose=receivers.get(action)
    if(!velocity||!pose)return velocity
    const dt=action.age-pose.at
    if(dt<.006||dt>.14)return velocity
    let travel
    if(surface){
      const arm=pose.arms[surface.arm],i=surface.glove?1:0
      const before=arm[i].clone().lerp(arm[i+1],surface.along)
      travel=surface.point.clone().sub(before)
    }else{
      travel=pose.joint.getWorldPosition(pose.mark.clone()).sub(pose.mark)
    }
    // Limit the influence of a late pose correction on the sound.
    return velocity.clone().sub(travel.multiplyScalar(1/dt).clampLength(0,4.5))
  }
  // The raised shutter and lintel return the engine and impact sounds.
  // Inside the passage the first reflection comes from the nearer wall.
  // Build this path on the first visit to the mill.
  const loads=parcels.slice(0,lightCount).filter(piece=>piece.size>.229)
  let shutter=null,previousPass=null
  function millSound(p,right,time,mix){
    const lane=Math.abs(p.z-92)
    const distance=p.x-millDoor
    const tunnel=fade(Math.abs(p.x+257),3.8,5.6)*fade(lane,3.55,3.8)
    const outside=fade(lane,4,10)*fade(distance,20,51)*(1-fade(distance,0,3))
    const yard=mix*(outside+.91*tunnel)
    const path=(1-tunnel)*hypot(distance,4.7)+tunnel*Math.max(.45,3.8-lane)
    if(yard>0&&!shutter){
      const line=ctx.createDelay(.32),filter=ctx.createBiquadFilter()
      const amp=ctx.createGain(),pan=ctx.createStereoPanner()
      filter.type='lowpass';filter.Q.value=.53
      line.delayTime.value=2*path/343
      amp.gain.value=0
      effects.connect(filter);filter.connect(line);line.connect(amp);amp.connect(pan);pan.connect(bus)
      shutter={line,filter,amp,pan,active:false}
    }
    if(shutter&&yard>0){
      const t=ctx.currentTime
      if(!shutter.active)shutter.line.delayTime.setValueAtTime(2*path/343,t)
      else shutter.line.delayTime.setTargetAtTime(2*path/343,t,.087)
      shutter.active=true
      shutter.filter.frequency.setTargetAtTime(3600-49*path,t,.11)
      const bearing=tunnel*right.z*Math.tanh(p.z-92)-(1-tunnel)*right.x
      shutter.pan.pan.setTargetAtTime(.81*bearing,t,.064)
      shutter.amp.gain.setTargetAtTime(.26*yard/(1+.044*path),t,.08)
    }else if(shutter?.active){
      shutter.active=false
      shutter.amp.gain.setTargetAtTime(0,ctx.currentTime,.045)
    }
    // The largest visible pieces disappear into the upper transfer
    // hood. Skip old events after a pause or a jump across the island.
    const dx=belt.x-.98*belt.run-p.x,dz=belt.z-p.z
    const range=hypot(dx,dz,belt.y+.98*belt.rise-p.y-1.42)
    const volume=mix*fade(range,18,53)
    const pass=(time-range/343)*belt.speed/beltLength
    if(volume>.01&&previousPass!==null&&pass>previousPass&&
       pass-previousPass<.24*belt.speed/beltLength){
      for(const {offset,size,skew} of loads){
        const cycle=offset-.98
        if(Math.floor(pass+cycle)===Math.floor(previousPass+cycle))continue
        const side=.88*(dx*right.x+dz*right.z)/Math.max(1,range)
        const strength=volume*(size-.18)*.91
        body(146-23*skew,65,strength,.17,0,side)
        if(!sample('impactMetal_medium',strength*.68,side,.73+.14*skew,.014))
          burst(1260,strength,.097,.014,side)
        burst(760+180*skew,strength*.76,.13,.048,side)
      }
    }
    previousPass=volume>.01?pass:null
    return yard*(1-fade(-p.x,222,235))
  }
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
    motor,
    joint(speed,front){
      if(quiet)return
      const force=Math.min(1,speed/18)*(front?1:.82)
      body(front?112:91,53,.086*force,.098)
      burst(840,.19*force,.055,0,0,.002,267)
    },
    collision(){
      if(quiet)return
      sample('impactMetal_medium',.41)
      burst(215,.82,.22)
    },
    mute(value){
      quiet=value
      bus.gain.setTargetAtTime(value?0:1,ctx.currentTime,.009)
    },
    update(p,right,time,playing){
      if(ctx.currentTime-lastMix<.055)return
      lastMix=ctx.currentTime
      const station=p.z-summitZ
      const cone=hypot(p.x,station),pit=hypot(p.x-ridgeX,p.z-ridgeZ)
      const roof=fade(p.y,146,176)
      const vault=roof*fade(Math.abs(p.x),39,67)*fade(station,573,640)*(1-fade(station,222,308))
      const lake=roof*fade(cone,192,286)
      const shelter=passage(p.x,p.z)||underTruss(p)
      const mix=playing&&!quiet?1:0
      const gallery=millSound(p,right,time,mix)
      const bay=fade(Math.abs(Math.abs(p.x+136.5)-16),4.8,7)*fade(Math.abs(p.z+139),5,6)*fade(p.y,5,8)
      for(let i=0;i<2;i++){
        const dx=-152.5+32*i-p.x,dz=-139-p.z,distance=hypot(dx,dz,3.32-p.y)
        const pan=.81*(dx*right.x+dz*right.z)/Math.max(1,distance)
        const phase=(time-distance/343)*(i?1.55:1.72)
        turbines[i](mix*fade(distance,2,24)*(.17+.034*sin(8*phase)+.019*sin(phase)),pan)
      }
      const enclosed=Math.max(shelter?1:0,fade(pit,39,65),.74*vault,.24*lake,.78*bay)
      const early=Math.max(enclosed,.68*gallery)
      under=enclosed>.1
      reflections.gain.setTargetAtTime(early,ctx.currentTime,.11)
      chamber.gain.setTargetAtTime(mix*Math.max(lake,.48*vault),ctx.currentTime,.17)
      stone.frequency.setTargetAtTime(1910-960*lake,ctx.currentTime,.19)
      const fire=mix*Math.max(roof*fade(cone,210,580),fade(pit,32,71),vault*.74)
      const ventMix=Math.max(lake,fade(pit,32,71))
      ventSound(p,right,time,cone<pit,mix*ventMix)
      furnace(fire*(.42-.10*ventMix+.086*sin(time*1.17)+.038*sin(time*3.49)))
      crackle(fire*(.038+.024*sin(time*2.7+sin(time*6)))*(1-.42*ventMix))
      const coast=under?0:mix*(1-gallery)*fade(p.y,.62,5.6)*(1-fade(hypot(p.x,p.z),219,292))
      const wave=.5+.5*sin(time*1.35+.62*sin(time*.44))
      shore(coast*(.072+.133*wave))
      wash(coast*.063*wave*wave)
      const x=-104-p.x,z=-234-p.z,d=hypot(x,z)
      const falls=mix*fade(d,12,88)
      const side=(x*right.x+z*right.z)/Math.max(d,1)
      water(falls*(.115+.022*sin(time*2)),side*.79)
      cascade(.27*falls,side*.55)
      const cover=Math.max(fade(hypot(p.x-221,p.z+78),16,36),fade(hypot(p.x+78,p.z-130),4,15))
      grove(mix*cover*(.019+.012*sin(time*.87)))
    },
    stroke(pan,level,entering){
      if(quiet||level<.016)return
      const pitch=.87+random()*.25
      if(entering){
        burst(2150*pitch,.14*level,.116,0,pan,.004,830)
        burst(630*pitch,.18*level,.32,.018,pan,.045,275)
        body(148*pitch,65,.036*level,.109,.009,pan)
      }else{
        burst(840*pitch,.1*level,.19,0,pan,.022,2470)
        burst(3220*pitch,.057*level,.15,.068,pan,.017,1810)
      }
    },
    step(p,wet,pace,foot,pan=foot*.13,wash=null){
      if(quiet)return
      const x=p.x,z=p.z
      const steel=passage(x,z)||underTruss(p)||Math.abs(x+136.5)<5.36&&Math.abs(z+132)<15
      const leaves=hypot(x+78,z-130)<10||hypot(x-221,z+78)<26
      const level=Math.min(1,pace)
      if(level<.002)return
      const pitch=.89+random()*.21
      body(109*pitch,46,(wash===null?.072:.042)*level,.094,0,pan)
      if(wash!==null){
        const dry=1-fade(-wash,.012,.34)
        const splash=Math.min(1,Math.max(0,wash/.097))
        burst(740*pitch,.108*level,.11,0,pan,.009,330)
        burst(1850+dry*1750,(.034+.058*dry)*level,.13+.075*dry,.023,pan,.019,970)
        if(splash>0)burst(1410,.17*level*splash,.19,.012,pan,.015,3870)
      }else if(crossingHeight(x,z)!==null||pier(x,z)||onSlip(x,z)){
        if(!sample('footstep_wood',.24*level,pan))burst(940,.097*level,.091,0,pan)
        body(194*pitch,163*pitch,.026*level,.15,.008,pan)
        if(wet)burst(1470,.135*level,.21,.012,pan,.02,3620)
      }else if(wet){
        burst(1640,.14*level,.27,0,pan,.026,3680)
        burst(870,.19*level,.18,.038,pan*.89)
      }else if(steel){
        burst(2400,.13*level,.122,0,pan)
        for(const f of [379,702,1213])body(f*pitch,f*.97*pitch,.019*level,.18,.009,pan)
      }else if(!sample(leaves?'footstep_grass':'footstep_concrete',.23*level,pan)){
        burst(leaves?2850:1130,.077*level,.13,.008,pan)
        if(leaves)for(let i=0;i<3;i++)burst(3250+random()*2300,.048*level,.084,.028+i*.03,pan)
      }
    },
    swing(action,pan,gain,speed,remaining){
      if(quiet||bagHits.has(action))return
      listen(action)
      const kick=action.kind==='k',t=ctx.currentTime
      const power=speed==null ? .46 : 1-fade(speed,1.3,kick?10:7.5)
      const centre=(kick?510:action.hook?680:860)*(1+1.52*power)
      const level=gain*(kick?.32:action.hook?.23:.17)*(.22+.78*power)
      const sweep=sweeps.get(action)
      if(sweep){
        sweep.side.pan.setTargetAtTime(pan,t,.009)
        if(speed==null)return
        sweep.filter.frequency.setTargetAtTime(centre,t,.013)
        sweep.drive.gain.setTargetAtTime(level,t,.012)
        return
      }
      if(remaining>(kick?.136:action.hook?.116:.086)||remaining<.009)return
      // One moving air sound per strike. The envelope expires even
      // when the action is interrupted and no more poses arrive.
      const {src,filter}=noise('bandpass',centre,.68)
      const drive=ctx.createGain(),side=ctx.createStereoPanner()
      drive.gain.value=level
      side.pan.value=pan
      filter.connect(drive);drive.connect(side)
      const end=t+remaining+(kick?.104:.067)
      const env=ctx.createGain()
      env.gain.setValueAtTime(.001,t)
      env.gain.linearRampToValueAtTime(1,t+remaining*.78)
      env.gain.exponentialRampToValueAtTime(.001,end)
      side.connect(env);env.connect(effects)
      src.start(t,random()*3);src.stop(end+.01)
      sweeps.set(action,{filter,side,drive})
    },
    bag(action,pan,speed){
      if(quiet)return
      bagHits.add(action)
      const kick=action.kind==='k'
      const force=speed==null?.64:1-fade(speed,1,kick?10:7.5)
      const level=.24+.57*force
      this.hit(action,true,pan,level,speed)
      body(kick?94:126,49,.124*level,.19,.008,pan)
      // Short clinks as the eye takes up the load on the straps.
      if(!sample('impactMetal_medium',.078*level,pan,1.43,.052))
        burst(3460,.047*level,.081,.052,pan)
    },
    landing(p,pan,gain,thrown,wet,wash){
      if(quiet)return
      const level=gain*(thrown?1:.72)
      const pitch=(thrown?.81:.91)*(.96+.08*random())
      const recorded=sample('impactSoft_heavy',.84*level,pan,pitch)
      const weight=level*(recorded?.58:1)
      burst(136*pitch,1.52*weight,.36,.003,pan,.007,88)
      body(92*pitch,46,.18*weight,.29,.008,pan)
      // Bring in the same surface texture as a footfall at this spot.
      this.step(p,wet,.73*level,1,pan,wash)
    },
    hit(action,guard,pan=0,gain=1,speed=null){
      if(quiet)return
      const kind=action.kind,heavy=kind!=='j'||action.hook||action.cross
      // A catch arrests the sweep. A miss keeps its natural tail.
      const sweep=sweeps.get(action)
      if(sweep){
        sweep.side.pan.setTargetAtTime(pan,ctx.currentTime,.004)
        sweep.drive.gain.setTargetAtTime(0,ctx.currentTime,guard?.004:.009)
        sweeps.delete(action)
      }
      // The grip releases in the air. Save the heavy sample for
      // contact with the ground, including a finishing throw.
      if(kind==='f'){
        burst(890,.17*gain,.16,0,pan,.014,270)
        burst(2110,.074*gain,.11,.015,pan,.016,830)
        return
      }
      const kick=kind==='k'
      const ribs=action.hook||kick&&(!action.round||action.rib)
      // Separate a sliding boot from a square catch. The contact
      // coordinate starts over at the wrist on the glove segment.
      const surface=guard&&!bagHits.has(action)&&action.blockSurface
      const glove=surface?.glove?1:surface?1-fade(surface.along,.57,.97):0
      const relative=bagHits.has(action)?null:relativeMotion(action,surface)
      const pace=relative?.length()??speed
      const power=!Number.isFinite(pace)?.62:1-fade(pace,1.3,kick?10:7.5)
      let brush=0
      if(surface&&relative&&pace>1.3){
        const pad=surface.pad??action.sampleTip
        if(pad){
          const normal=surface.point.clone().sub(pad)
          if(normal.lengthSq()>.0004){
            const direct=relative.dot(normal.normalize())/pace
            brush=power*fade(Math.abs(direct),.22,.91)
          }
        }
      }
      const level=gain*(guard?(kick?.74:.56):heavy?1:.77)*(.67+.36*power)*(1-.24*brush)
      const pitch=(ribs?.92:1)*(.93+.11*power+.06*random())*(1-.12*glove)
      const thud=kick?192:heavy?232:306
      // Only a square catch carries the weight of the rear hand.
      const loaded=guard&&heavy&&power*(1-brush)>.42
      const tail=guard?(kick?.145:loaded?.124:.095):kick?.26:heavy?.21:.14
      const clip=guard?(kick||loaded?'impactSoft_heavy':'impactSoft_medium'):
        heavy?'impactPunch_heavy':'impactPunch_medium'
      // Padding absorbs the sharp edge before the slower compression.
      // Keep the sliding sound separate so a glancing boot still reads.
      const cutoff=surface?8200-5300*glove+900*power:ribs&&!guard?4650+1500*power:0
      const recorded=sample(clip,.86*level,pan,pitch,0,cutoff)
      // Separate glove contact from the slower compression of the
      // guard or torso. Keep the synthetic snap for missing recordings.
      if(!recorded)burst((guard?2120:1290)*pitch,.71*level,.063,0,pan,.0018,620)
      if(guard){
        const delay=.016-.011*power+.004*glove
        const snap=level*(1-.52*glove)*(1-.48*brush)
        const crack=loaded&&glove<.55?'impactPunch_heavy':'impactPunch_medium'
        if(!sample(crack,.31*snap,pan,(loaded?1:1.12)*pitch,delay,cutoff))
          burst(1470*pitch,.44*snap,.081,delay,pan*.85)
        if(brush>.04)burst(2850*pitch,.29*level*brush,.076+.06*brush,.003,pan,.009,760)
      }else if(ribs){
        sample('impactSoft_medium',.38*level,pan,.84*pitch,.014)
      }else burst(3200*pitch,.14*level,.137,.014,pan,.011,820)
      const weight=level*(recorded?.58:1)*(1-.48*brush)
      burst(thud*pitch,1.52*weight,tail,.003,pan,.007,88)
      burst(730*pitch,.59*weight,tail*.72,.009,pan,.004,286)
      body((guard?124:kick?94:113)*pitch,guard?85:55,(guard?.09:.19)*weight,tail*.84,.006,pan)
    },
    say(name,delay){return !quiet&&announce(name,delay)},
    // Raise or drop the murmur as people arrive and settle.
    stands(level){
      if(level)openStands()
      if(!ringside||Math.abs(ringside.level-level)<.01)return
      ringside.level=level
      ringside.gain.gain.setTargetAtTime(level,ctx.currentTime,.45)
    },
    crowd(strength){
      if(quiet||!ringside)return
      const t=ctx.currentTime,roar=strength>=1
      if(t<nextCall&&!roar||strength<.35)return
      if(strength<.6&&random()<.55)return
      nextCall=t+(roar?3.2:1.5)
      const pan=random()*.7-.35
      if(roar)sample('roar',.95,0,1,.05)
      else if(strength>=.7){
        sample('ooh',.72*strength,pan,1,.07)
        sample('cheer',.3,-pan,1,.42)
      }else sample(random()<.5?'ooh':'cheer',.34,pan,1,.09)
    },
    // The last blow: a heavy crack over a falling low note.
    knockout(pan=0){
      if(quiet)return
      sample('impactPunch_heavy',1,pan,.72)
      body(118,31,.34,1.25,.004,pan*.4)
      burst(95,1.3,.62,.004,pan*.4,.006,60)
      burst(420,.2,.9,.03,0,.12,120)
    },
    cue(freq){
      if(quiet)return
      const dark=freq<300
      const base=dark?94:freq===430?330:246
      for(const [ratio,amp,len] of [[1,.067,.79],[2.71,.022,.49],[4.18,.011,.26]]){
        const tone=base*ratio
        body(tone,tone*.994,amp,len)
      }
      burst(1760,.086,.084)
    }
  }
}
