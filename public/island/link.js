import {RealtimeClient} from './net/realtime.js'

// Lobbies and introductions go through the site's Supabase project. The
// match itself runs directly between the players' browsers. A pair that
// cannot connect directly keeps playing through a slower relay.
const url='wss://fltmwfygptfblwypsjgh.supabase.co/realtime/v1'
const key='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZsdG13ZnlncHRmYmx3eXBzamdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYzNTAyMjYsImV4cCI6MjA3MTkyNjIyNn0.l3hlUxo5w1vCGvR4M2sRfgqHvH2g1UKFuQlq56gPH6k'
const ice=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}]
let client
const socket=()=>client??=new RealtimeClient(globalThis.lcsRealtime??url,{vsn:'1.0.0',params:{apikey:key}})

// One presence entry per member. A reconnect can briefly list the same
// member twice, so keep the newest record.
function members(channel){
  const list=[]
  for(const [id,entries] of Object.entries(channel.presenceState())){
    const row=entries.reduce((a,b)=>(b.rev??0)>=(a.rev??0)?b:a)
    list.push({...row,id})
  }
  return list
}
function join(channel){
  return new Promise((resolve,reject)=>{
    channel.subscribe((status,error)=>{
      if(status==='SUBSCRIBED')resolve()
      else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')reject(error??Error('No connection'))
    },9000)
  })
}
export function directory(onList){
  const id=crypto.randomUUID()
  const channel=socket().channel('lcs-lobbies',{config:{presence:{key:id}}})
  channel.on('presence',{event:'sync'},()=>onList(members(channel).filter(l=>typeof l.code==='string')))
  let rev=0,listed=false
  const ready=join(channel)
  ready.catch(()=>{})
  return {
    ready,
    list(info){ready.then(()=>{listed=true;return channel.track({...info,rev:++rev})}).catch(()=>{})},
    unlist(){if(listed)channel.untrack().catch(()=>{});listed=false}
  }
}

export function room(code,self,{onMembers,onMessage,onTrack,onLeave}){
  const channel=socket().channel('lcs-room-'+code,{config:{presence:{key:self},broadcast:{self:false}}})
  const peers=new Map(),lastSeen=new Map()
  let closed=false,microphone=null,rev=0
  const signal=(to,data)=>channel.send({type:'broadcast',event:'signal',payload:{to,from:self,...data}})
  function connect(id){
    if(peers.has(id))return peers.get(id)
    const pc=new RTCPeerConnection({iceServers:ice})
    const peer={id,pc,open:false,queue:[],candidates:[],relayAt:0,since:performance.now()}
    peers.set(id,peer)
    const caller=self<id
    // Both channels and the audio line exist from the first offer, so
    // turning the microphone on never renegotiates mid-match.
    const events=pc.createDataChannel('events',{negotiated:true,id:0})
    const state=pc.createDataChannel('state',{negotiated:true,id:1,ordered:false,maxRetransmits:0})
    peer.events=events;peer.state=state
    events.onopen=()=>{
      peer.open=true
      for(const text of peer.queue.splice(0))events.send(text)
    }
    events.onclose=()=>{peer.open=false}
    events.onmessage=state.onmessage=e=>receive(id,e.data)
    if(caller){
      peer.audio=pc.addTransceiver('audio',{direction:'sendrecv'})
      if(microphone)peer.audio.sender.replaceTrack(microphone)
    }
    pc.ontrack=e=>onTrack(id,e.track)
    pc.onicecandidate=e=>{if(e.candidate)signal(id,{ice:e.candidate.toJSON()})}
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed'){
        peer.open=false
        if(caller)offer(peer,true)
      }
    }
    if(caller)offer(peer)
    return peer
  }
  async function offer(peer,restart=false){
    try{
      await peer.pc.setLocalDescription(await peer.pc.createOffer({iceRestart:restart}))
      signal(peer.id,{sdp:peer.pc.localDescription.toJSON()})
    }catch(error){console.warn('Direct link unavailable',error)}
  }
  async function negotiate({from,sdp,ice}){
    const peer=connect(from),{pc}=peer
    try{
      if(sdp){
        await pc.setRemoteDescription(sdp)
        for(const c of peer.candidates.splice(0))await pc.addIceCandidate(c)
        if(sdp.type==='offer'){
          peer.audio??=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio')
          if(peer.audio){
            peer.audio.direction='sendrecv'
            if(microphone)await peer.audio.sender.replaceTrack(microphone)
          }
          await pc.setLocalDescription(await pc.createAnswer())
          signal(from,{sdp:pc.localDescription.toJSON()})
        }
      }else if(ice){
        if(pc.remoteDescription)await pc.addIceCandidate(ice)
        else peer.candidates.push(ice)
      }
    }catch(error){console.warn('Direct link unavailable',error)}
  }
  function receive(id,text){
    if(typeof text!=='string'||text.length>6000)return
    let data
    try{data=JSON.parse(text)}catch{return}
    if(data&&typeof data==='object')onMessage(id,data)
  }
  function close(id){
    const peer=peers.get(id)
    if(!peer)return
    peer.events.onclose=null
    peer.pc.close()
    peers.delete(id)
    onLeave(id)
  }
  channel.on('broadcast',{event:'signal'},({payload})=>{
    if(payload?.to===self&&typeof payload.from==='string'&&lastSeen.has(payload.from))negotiate(payload)
  })
  channel.on('broadcast',{event:'relay'},({payload})=>{
    if(payload?.from!==self&&(!payload.to||payload.to===self)&&lastSeen.has(payload.from))receive(payload.from,payload.text)
  })
  channel.on('presence',{event:'sync'},()=>{
    if(closed)return
    const list=members(channel),now=performance.now()
    for(const m of list)if(m.id!==self){lastSeen.set(m.id,now);connect(m.id)}
    onMembers(list)
  })
  // A dropped lobby socket doesn't end a match while the direct link
  // between two players is still up.
  const sweep=setInterval(()=>{
    const present=new Set(members(channel).map(m=>m.id)),now=performance.now()
    for(const [id,peer] of peers){
      if(present.has(id))lastSeen.set(id,now)
      else if(!peer.open||now-lastSeen.get(id)>12000)if(now-lastSeen.get(id)>4000){lastSeen.delete(id);close(id)}
    }
  },1000)
  return {
    ready:join(channel),
    track(info){return channel.track({...info,rev:++rev})},
    linked:id=>!!peers.get(id)?.open,
    // Events are ordered and always arrive. State is a stream where
    // only the newest packet matters.
    send(data,stream=false,only=null){
      const text=JSON.stringify(data),now=performance.now()
      for(const peer of peers.values()){
        if(only&&peer.id!==only)continue
        if(peer.open){
          if(!stream)peer.events.send(text)
          else if(peer.state.readyState==='open'&&peer.state.bufferedAmount<20000)peer.state.send(text)
        }else if(!stream||now-peer.relayAt>220){
          if(stream)peer.relayAt=now
          channel.send({type:'broadcast',event:'relay',payload:{to:peer.id,from:self,text}})
        }
      }
    },
    microphone(track){
      microphone=track
      for(const peer of peers.values())peer.audio?.sender.replaceTrack(track).catch(()=>{})
    },
    leave(){
      closed=true
      clearInterval(sweep)
      for(const id of [...peers.keys()])close(id)
      channel.untrack().catch(()=>{})
      socket().removeChannel(channel)
    }
  }
}
