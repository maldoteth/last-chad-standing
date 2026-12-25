// Fight music. Each stage has its own loop, and the menus share one. A loop
// is fetched when it is first needed and only one is kept decoded.
// Seconds per loop. Every file opens with the last tenth of a second of its
// own loop, so the join stays clean whatever delay the decoder adds.
const lengths={menu:88.61537,lawn:71.83673,beach:45,row:81.23077,bridge:72,gym:83.02703,
  volcano:59.07692,quay:68.57143,lake:47.99995}
const lead=.1
// Level, how much treble gets through and how fast it changes. Between
// rounds the band plays behind a door, and the call to fight throws it open.
const moods={
  menu:[.42,18000,.5],hold:[.36,620,.3],fight:[.46,18000,.09],last:[.54,18000,.4],
  rest:[.2,480,.2],off:[0,240,.07]
}
export function jukebox(ctx,out){
  const tone=ctx.createBiquadFilter(),room=ctx.createGain()
  tone.type='lowpass';tone.Q.value=.5
  tone.frequency.value=moods.off[1];room.gain.value=0
  tone.connect(room);room.connect(out)
  let track=null,mood='off',playing=null
  function stop(){
    if(!playing)return
    const t=ctx.currentTime
    playing.fade.gain.setTargetAtTime(0,t,.16)
    playing.src.stop(t+1)
    playing=null
  }
  function load(name){
    track=name
    stop()
    if(name)fetch('/island/kit/music/'+name+'.mp3').then(r=>{
      if(!r.ok)throw new Error('Missing music')
      return r.arrayBuffer()
    }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
      if(track!==name||playing)return
      const src=ctx.createBufferSource(),fade=ctx.createGain()
      src.buffer=buffer;src.loop=true
      src.loopStart=lead;src.loopEnd=lead+lengths[name]
      src.connect(fade);fade.connect(tone)
      src.start(ctx.currentTime,lead)
      playing={src,fade}
    }).catch(()=>{})
  }
  // Called every frame. A null track turns the band off.
  return (name,next)=>{
    if(name!==track)load(name)
    if(next===mood)return
    mood=next
    const [level,treble,time]=moods[next],t=ctx.currentTime
    room.gain.setTargetAtTime(level,t,time)
    tone.frequency.setTargetAtTime(treble,t,time)
  }
}
