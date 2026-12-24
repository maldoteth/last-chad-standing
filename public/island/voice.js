// Proximity voice. Each remote voice passes through its own gain and
// panner, driven by the distance between the two fighters.
const near=3,far=42
export const hearing=far
export function voices(getContext){
  let mic=null,open=false,context=null
  const peers=new Map(),pending=new Map()
  function attach(id,track){
    drop(id)
    pending.set(id,track)
    context??=getContext()
    if(!context)return
    const stream=new MediaStream([track])
    // Chrome only decodes a remote stream once a media element plays it.
    const element=new Audio()
    element.muted=true
    element.srcObject=stream
    element.play().catch(()=>{})
    const source=context.createMediaStreamSource(stream)
    const gain=context.createGain(),pan=context.createStereoPanner(),meter=context.createAnalyser()
    meter.fftSize=256
    gain.gain.value=0
    source.connect(meter)
    source.connect(gain).connect(pan).connect(context.destination)
    peers.set(id,{element,source,gain,pan,meter,data:new Uint8Array(256),muted:false,level:0})
  }
  function drop(id){
    pending.delete(id)
    const p=peers.get(id)
    if(!p)return
    p.source.disconnect();p.gain.disconnect();p.pan.disconnect()
    p.element.srcObject=null
    peers.delete(id)
  }
  return {
    attach,drop,
    get open(){return open},
    get track(){return mic?.getAudioTracks()[0]??null},
    async start(){
      context??=getContext()
      if(!mic)mic=await navigator.mediaDevices.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
      open=true
      this.track.enabled=true
      for(const [id,track] of [...pending])if(!peers.has(id))attach(id,track)
      return this.track
    },
    stop(){
      open=false
      // Release the device so the browser's recording light goes out.
      mic?.getTracks().forEach(t=>t.stop())
      mic=null
    },
    // Distance null means the lobby, where everyone hears everyone.
    place(id,distance,side,allowed){
      const p=peers.get(id)
      if(!p)return
      const u=distance==null?0:Math.min(1,Math.max(0,(distance-near)/(far-near)))
      const level=!allowed||p.muted?0:(1-u)**2
      p.gain.gain.setTargetAtTime(level,context.currentTime,.07)
      p.pan.pan.setTargetAtTime(distance==null?0:Math.max(-.85,Math.min(.85,side)),context.currentTime,.07)
      p.meter.getByteTimeDomainData(p.data)
      let peak=0
      for(const v of p.data)peak=Math.max(peak,Math.abs(v-128))
      p.level=Math.max(peak/128,p.level*.9)
    },
    speaking(id){return (peers.get(id)?.level??0)>.045},
    muted(id){return !!peers.get(id)?.muted},
    mute(id){const p=peers.get(id);if(p)p.muted=!p.muted;return !!p?.muted}
  }
}
