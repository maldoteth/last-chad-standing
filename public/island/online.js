import {directory,room} from './link.js'
import {voices,hearing} from './voice.js'
import {stages} from './bout.js'
import {raise} from './styles.js'

const seats=8,letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const arenas={
  duel:{name:'Duel',detail:'1 vs 1, best of 3',duel:true},
  brawl:{name:'Resort brawl',detail:'4 minute match',zone:{wall:92,warn:25,close:150},ring:38},
  island:{name:'Island royale',detail:'10 minute match',zone:{wall:310,warn:60,close:420},ring:0}
}
const islandSpawns=[[-78,130],[-104,176],[-212,83],[-136,-110],[-97,-202],[137,-20],[199,113],[104,238]]
const make=(tag,cls,text)=>{
  const o=document.createElement(tag)
  if(cls)o.className=cls
  if(text!=null)o.textContent=text
  return o
}
const button=(text,run,cls='')=>{
  const o=make('button',cls,text)
  o.type='button'
  o.onclick=run
  return o
}
const clean=(text,n)=>String(text??'').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g,'').trim().slice(0,n)
const number=(v,lo,hi)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):lo
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(5)),v=>letters[v%letters.length]).join('')
function stored(key,value){
  try{
    if(value===undefined)return localStorage.getItem(key)
    localStorage.setItem(key,value)
  }catch{return null}
}

export function onlineMatch(game){
  const {low,roster,styles,portraits}=game,cast=styles.length
  const self=crypto.randomUUID(),$=id=>document.getElementById(id)
  const panel=make('section');panel.id='lobby';panel.hidden=true;panel.setAttribute('aria-label','Online lobby')
  const layer=make('div');layer.id='tags'
  const feed=make('div');feed.id='feed'
  const talk=make('form');talk.id='talk';talk.hidden=true
  const line=make('input');line.maxLength=120;line.placeholder='Say something to nearby players';line.autocomplete='off'
  line.setAttribute('aria-label','Chat message')
  talk.append(line)
  const tools=make('div');tools.id='comms';tools.hidden=true
  const banner=make('div');banner.id='banner';banner.hidden=true;banner.setAttribute('role','status')
  document.body.append(layer,panel)
  $('hud').append(feed,tools,banner)
  document.body.append(talk)

  let link=null,browse=null,open=[],people=[],me=null,joinedAt=0,error='',busy=false
  let match=null,live=false,startsAt=Infinity,played='',sendAt=0,quickAt=0,placed=0,result=null
  let log=[],listing=''
  const names=new Map(),tags=new Map(),rates=new Map(),arrived=new Set()
  // Duels: the round each player is in place for, and how the host called it.
  const inPlace=new Map(),rulings=new Map()
  let setAt=0,setRound=0
  const voice=voices(game.audio)
  const settings={code:'',public:false,quick:false,arena:'brawl',bots:true,stage:-1}
  const sorted=()=>people.slice().sort((a,b)=>a.joined-b.joined||(a.id<b.id?-1:1))
  const host=()=>sorted()[0]??null
  const hosting=()=>host()?.id===self
  // The winner of a duel stays on. The loser goes to the back of the line.
  const queue=()=>people.slice().sort((a,b)=>(a.since??a.joined)-(b.since??b.joined)||(a.id<b.id?-1:1))
  const person=id=>people.find(p=>p.id===id)
  const nameOf=id=>names.get(id)??'Player'
  const slotOf=f=>match?.slots.find(s=>s.f===f)
  // Bots belong to the match host. If the host leaves, the next player
  // in line takes them over without a vote.
  function keeper(){
    if(!match)return null
    return match.order.find(id=>id===self||person(id))??self
  }
  const ownerOf=f=>slotOf(f)?.peer??keeper()

  function tell(who,text,tone=''){
    log.push({who,text,tone})
    if(log.length>40)log.shift()
    const row=make('p',tone)
    if(who)row.append(make('b','',who+' '))
    row.append(document.createTextNode(text))
    feed.append(row)
    while(feed.children.length>5)feed.firstChild.remove()
    setTimeout(()=>row.classList.add('old'),7000)
    setTimeout(()=>row.remove(),7700)
    const box=panel.querySelector('.log')
    if(box){box.append(row.cloneNode(true));box.scrollTop=box.scrollHeight}
  }
  // The lobby -------------------------------------------------------
  function info(){
    return {name:me.name,fighter:me.fighter,ready:me.ready,voice:voice.open,joined:joinedAt,since:me.since??joinedAt,
      ...(hosting()||people.length===0?{arena:settings.arena,bots:settings.bots,public:settings.public,quick:settings.quick,stage:settings.stage}:{}),
      match:match&&(keeper()===self||hosting())?match:null}
  }
  const publish=()=>{
    if(!link)return
    link.track(info()).catch(()=>{})
    advertise()
  }
  function advertise(){
    if(!browse)return
    if(!link||!hosting()||!settings.public){browse.unlist();listing='';return}
    const next=JSON.stringify([settings.code,me.name,people.length,!!match,settings.arena])
    if(next===listing)return
    listing=next
    browse.list({code:settings.code,name:me.name,players:Math.max(1,people.length),playing:!!match,arena:settings.arena,quick:settings.quick})
  }
  function freeFighter(want,others){
    const taken=new Set(others.map(p=>p.fighter))
    for(let i=0;i<cast;i++){const f=(want+i)%cast;if(!taken.has(f))return f}
    return want
  }
  function onMembers(list){
    const before=new Set(people.map(p=>p.id)),wasHost=hosting()
    people=list.filter(p=>Number.isFinite(p.joined)).map(p=>({...p,name:clean(p.name,16)||'Player',
      fighter:Number.isInteger(p.fighter)&&p.fighter>=0&&p.fighter<cast?p.fighter:0}))
    for(const p of people){
      names.set(p.id,p.name)
      if(p.id!==self&&!before.has(p.id)&&before.size)tell('',p.name+' joined')
    }
    const order=sorted(),chief=order[0]
    if(!me||!chief)return
    if(order.findIndex(p=>p.id===self)>=seats){
      exit('That lobby is full. Try another one.')
      return
    }
    if(chief.id!==self){
      if(arenas[chief.arena])settings.arena=chief.arena
      settings.bots=chief.bots!==false
      settings.public=!!chief.public
      settings.quick=!!chief.quick
      settings.stage=stages[chief.stage]?chief.stage:-1
    }
    // Whoever arrived first keeps a contested fighter.
    const ahead=order.slice(0,Math.max(0,order.findIndex(p=>p.id===self)))
    if(!match&&ahead.some(p=>p.fighter===me.fighter)){
      me.fighter=freeFighter(me.fighter,people.filter(p=>p.id!==self))
      game.pick(me.fighter)
      publish()
    }else if(!wasHost&&hosting())publish()
    if(!match)for(const p of people)if(p.match&&p.id===chief.id)begin(p.match,p.id)
    if(settings.quick&&!match&&hosting()){
      if(people.length>1&&!quickAt)quickAt=Date.now()+(arenas[settings.arena].duel?5000:15000)
      if(people.length<2)quickAt=0
    }
    advertise()
    draw()
  }
  function onLeave(id){
    voice.drop(id)
    tags.get(id)?.remove();tags.delete(id)
    tell('',nameOf(id)+' left')
    if(match){
      const slot=match.slots.find(s=>s.peer===id)
      people=people.filter(p=>p.id!==id)
      if(live&&slot)game.remove(slot.f)
      if(keeper()===self){
        for(const s of match.slots)if(!s.peer)game.adopt(s.f)
        publish()
      }
    }
  }
  async function enter(room_,options={}){
    if(busy)return
    busy=true;error='';draw()
    game.audio()
    me={name:clean($('lobbyName')?.value??stored('lcs-name'),16)||'Chad '+Math.floor(100+Math.random()*900),
      fighter:game.selection,ready:false}
    stored('lcs-name',me.name)
    Object.assign(settings,{code:room_,public:false,quick:false,arena:'brawl',bots:true,stage:-1},options)
    joinedAt=Date.now()
    people=[];log=[];match=null;result=null;quickAt=0
    try{
      link=room(room_,self,{onMembers,onMessage,onLeave,onTrack:(id,track)=>voice.attach(id,track)})
      await link.ready
      if(voice.track)link.microphone(voice.track)
      await link.track(info())
      const url=new URL(location.href)
      url.search='?room='+room_
      history.replaceState(null,'',url)
    }catch{
      link?.leave();link=null
      error='Could not reach the lobby server. Check your connection and try again.'
    }
    busy=false
    draw()
  }
  function exit(message=''){
    if(live)stop()
    match=null
    link?.leave()
    link=null;people=[];me=null;error=message;quickAt=0
    voice.stop()
    for(const t of tags.values())t.remove()
    tags.clear()
    browse?.unlist();listing=''
    const url=new URL(location.href)
    url.search=''
    history.replaceState(null,'',url)
    draw()
  }
  function quick(arena){
    const duel=!!arenas[arena].duel,room=duel?2:seats
    const found=open.filter(l=>!l.playing&&l.players<room&&!!arenas[l.arena]?.duel===duel).sort((a,b)=>b.players-a.players)[0]
    if(found)enter(found.code)
    else enter(code(),{public:true,quick:true,arena})
  }
  // Match start -----------------------------------------------------
  function launch(){
    if(!hosting()||match)return
    const arena=arenas[settings.arena],order=(arena.duel?queue():sorted()).slice(0,seats)
    const taken=new Set(),slots=[]
    for(const p of arena.duel?order.slice(0,2):order){
      let f=p.fighter
      while(taken.has(f))f=(f+1)%cast
      taken.add(f)
      slots.push({f,peer:p.id,name:p.name})
    }
    if(arena.duel){
      if(slots.length<2){
        const f=(slots[0].f+1+Math.floor(Math.random()*(cast-1)))%cast
        slots.push({f,peer:null,name:portraits[f]})
      }
      const stage=stages[settings.stage]?settings.stage:Math.floor(Math.random()*stages.length)
      game.corners(stage).forEach(([x,z],i)=>Object.assign(slots[i],{x,z}))
      begin({id:crypto.randomUUID(),arena:settings.arena,stage,slots,order:order.map(p=>p.id)},self)
      publish()
      return
    }
    if(settings.bots||slots.length<2){
      const spare=portraits.map((name,f)=>({f,peer:null,name})).filter(s=>!taken.has(s.f)).sort(()=>Math.random()-.5)
      slots.push(...spare.slice(0,seats-slots.length))
    }
    const turn=Math.random()*Math.PI*2,mix=islandSpawns.slice().sort(()=>Math.random()-.5)
    slots.forEach((s,i)=>{
      const a=turn+i*Math.PI*2/slots.length
      const [x,z]=arena.ring?[arena.ring*Math.sin(a),arena.ring*Math.cos(a)+6]:mix[i]
      s.x=x;s.z=z
    })
    begin({id:crypto.randomUUID(),arena:settings.arena,slots,order:order.map(p=>p.id)},self)
    publish()
  }
  function valid(m){
    return m&&typeof m.id==='string'&&arenas[m.arena]&&Array.isArray(m.slots)&&m.slots.length>1&&m.slots.length<=seats&&
      (!arenas[m.arena].duel||m.slots.length===2&&!!stages[m.stage])&&
      Array.isArray(m.order)&&m.order.length<=seats&&new Set(m.slots.map(s=>s?.f)).size===m.slots.length&&
      m.slots.every(s=>Number.isInteger(s.f)&&s.f>=0&&s.f<cast&&Math.abs(s.x)<3300&&Math.abs(s.z)<3300)
  }
  function begin(m,from){
    if(match||m?.id===played||!valid(m)||from!==self&&host()?.id!==from)return
    const mine=m.slots.find(s=>s.peer===self),duel=!!arenas[m.arena].duel
    // The rest of a duel lobby watches from the crowd.
    if(!mine&&!(duel&&m.order.includes(self)))return
    match={id:m.id,arena:m.arena,order:m.order.slice(),zone:arenas[m.arena].zone,mine:mine?.f??null,
      duel,stage:m.stage,place:duel?stages[m.stage][0]:null,
      slots:m.slots.map(s=>({f:s.f,peer:s.peer??null,name:clean(s.name,16),x:s.x,z:s.z}))}
    played=m.id
    live=true;result=null;placed=0;startsAt=duel?0:Infinity;quickAt=0
    arrived.clear();inPlace.clear();rulings.clear();setRound=0
    for(const f of roster){
      const slot=slotOf(f.id)
      f.label=slot?slot.name:null
      f.human=!!slot?.peer
    }
    panel.hidden=true
    $('cover').inert=false
    banner.className=''
    banner.hidden=duel
    banner.textContent='Waiting for players'
    game.begin()
    tools.hidden=false
    drawTools()
    if(duel)return
    link.send({y:'in',m:match.id})
    arrived.add(self)
    const id=match.id
    // A slow device can't hold everyone else at the start.
    setTimeout(()=>{if(match?.id===id&&startsAt===Infinity&&keeper()===self)go()},14000)
    ready()
  }
  function ready(){
    if(!match||startsAt!==Infinity||keeper()!==self)return
    if(match.slots.every(s=>!s.peer||arrived.has(s.peer)||!person(s.peer)))go()
  }
  function go(){
    link.send({y:'go',m:match.id})
    startsAt=performance.now()+3600
  }
  function stop(){
    live=false
    tools.hidden=talk.hidden=banner.hidden=true
    game.leave()
    for(const f of roster){f.label=null;f.human=false}
    if(me)game.pick(me.fighter)
  }
  // Match traffic ---------------------------------------------------
  const flags=f=>(f.block?1:0)|(f.swim>.5?2:0)|(f.fall>0?4:0)
  const short=(v,n=2)=>+(+v||0).toFixed(n)
  function stream(now){
    if(now<sendAt)return
    sendAt=now+66
    const rows=[]
    for(const f of game.alive){
      if(f.remote)continue
      const last=f.sent??{x:f.p.x,z:f.p.z,at:now-66},dt=Math.max(.02,(now-last.at)/1000)
      const vx=number((f.p.x-last.x)/dt,-14,14),vz=number((f.p.z-last.z)/dt,-14,14)
      f.sent={x:f.p.x,z:f.p.z,at:now}
      rows.push([f.id,short(f.p.x),short(f.p.y),short(f.p.z),short(f.root.rotation.y%(2*Math.PI)),short(vx,1),short(vz,1),
        short(f.moving),flags(f),Math.ceil(f.hp),Math.round(f.en),Math.round(f.hype)])
    }
    if(rows.length)link.send({y:'s',n:game.round,e:keeper()===self?short(game.elapsed):0,r:rows},true)
  }
  function onMessage(from,d){
    if(d.y==='c'){hear(from,d);return}
    if(!match)return
    if(d.y==='in'){
      if(d.m===match.id){arrived.add(from);ready()}
      return
    }
    if(d.y==='n'){
      if(d.m!==match.id||!Number.isInteger(d.n)||(inPlace.get(from)??0)>=d.n)return
      inPlace.set(from,d.n)
      // They may have missed our own call while they were loading.
      if(setRound>=d.n)link.send({y:'n',m:match.id,n:setRound})
      // They saw this round end and we didn't: they lost it.
      const winner=match.slots.find(s=>s.peer!==from)
      if(keeper()===self&&d.n===game.round+1&&game.state==='fight'&&match.slots.some(s=>s.peer===from))game.ruled(game.round,winner.f,false)
      return
    }
    if(d.y==='r'){
      if(d.m!==match.id||from!==keeper()||!Number.isInteger(d.n)||!slotOf(d.w))return
      rulings.set(d.n,{f:d.w,time:!!d.t})
      game.ruled(d.n,d.w,!!d.t)
      return
    }
    if(d.y==='go'){
      if(d.m===match.id&&from===keeper()&&startsAt===Infinity)startsAt=performance.now()+3500
      return
    }
    if(!live)return
    const mineToTell=f=>Number.isInteger(f)&&!!slotOf(f)&&ownerOf(f)===from
    if(d.y==='s'){
      if(!Array.isArray(d.r)||(d.n??0)!==game.round)return
      if(from===keeper()&&d.e>0)clock=d.e-game.elapsed
      for(const row of d.r.slice(0,seats)){
        if(!Array.isArray(row)||!mineToTell(row[0]))continue
        const f=roster[row[0]],[,x,y,z,yaw,vx,vz,moving,bits,hp,en,hype]=row
        if(!f.remote||![x,y,z,yaw].every(Number.isFinite))continue
        const block=!!(bits&1)
        if(block&&!f.net?.block)raise(f,game.elapsed)
        f.net={x:number(x,-3300,3300),y:number(y,-20,900),z:number(z,-3300,3300),yaw,
          vx:number(vx,-14,14),vz:number(vz,-14,14),moving:number(moving,0,2.6),block,swim:bits&2?1:0,age:0}
        f.hp=number(hp,1,100);f.en=number(en,0,100);f.hype=number(hype,0,100)
      }
      return
    }
    if(!mineToTell(d.f))return
    const f=roster[d.f],b=roster[d.t]
    if(d.y==='k'){
      game.knocked(d.f,Number.isInteger(d.by)?d.by:null)
      report(d.f,d.by)
      return
    }
    if(d.y==='v'&&d.u){f.sprung=f.fall>0;return}
    if(d.y==='v'){f.evade=.24;f.slip=!!d.s;f.attack=null;return}
    if(!b||!slotOf(d.t)||b===f||!game.alive.includes(b)||!game.alive.includes(f)||!f.remote)return
    if(d.y==='w')game.wind(f,b,['j','k'].includes(d.d)?d.d:null,!!d.u)
    else if(d.y==='a'&&['j','k','f'].includes(d.k)&&Array.isArray(d.m))game.attack(f,b,d.k,number(d.d,.2,1.6),d.m)
    else if(d.y==='g'){if(f.attack)game.seize(f,b)}
    else if(d.y==='x')game.clash(f,b)
    else if(d.y==='h'){
      // The defender has the last word on a hit from out of range, or on
      // one that met their own strike halfway.
      if(!b.remote&&(game.clashing||b.p.distanceTo(f.p)>(d.b?7:4)||b.evade>0||b.fall>0&&!(d.u&&b.smashed)))return
      game.hit(f,b,{guard:!!d.guard,parry:!!d.parry,counter:!!d.counter,drop:!!d.drop,air:!!d.u,bowled:number(d.b,0,4),k:['j','k','f'].includes(d.k)?d.k:'j',
        damage:number(d.damage,0,60)})
    }
  }
  let clock=0
  function report(f,by){
    const loser=slotOf(f)?.name??'A fighter',winner=slotOf(by)?.name
    tell('',winner&&by!==f?winner+' knocked out '+loser:loser+' was caught by the cage','ko')
  }
  // Chat --------------------------------------------------------------
  function say(text){
    text=clean(text,120)
    if(!text||!link)return
    const spectating=live&&game.watching
    link.send({y:'c',x:text,o:spectating?1:0})
    tell(me.name,text,'mine')
  }
  function distance(id){
    if(!live)return null
    const slot=match?.slots.find(s=>s.peer===id),f=slot&&roster[slot.f]
    return f&&f.root.visible?f.p.distanceTo(game.me.p):Infinity
  }
  function fallen(id){
    const slot=match?.slots.find(s=>s.peer===id)
    return !slot||!game.alive.includes(roster[slot.f])
  }
  function hear(from,d){
    const text=clean(d.x,120)
    if(!text||voice.muted(from)||silenced.has(from))return
    const now=performance.now(),recent=(rates.get(from)??[]).filter(t=>now-t<4000)
    if(recent.length>=5)return
    recent.push(now);rates.set(from,recent)
    if(live&&!match.duel){
      // Knocked out players only talk to each other.
      if(fallen(from)&&!game.watching)return
      if(!fallen(from)&&distance(from)>hearing)return
    }
    tell(nameOf(from),text)
    const t=tags.get(from)
    if(t){
      t.lastChild.textContent=text
      t.lastChild.hidden=false
      clearTimeout(t.timer)
      t.timer=setTimeout(()=>{t.lastChild.hidden=true},5200)
    }
  }
  const silenced=new Set()
  function silence(id){
    if(silenced.has(id))silenced.delete(id)
    else silenced.add(id)
    draw()
  }
  async function toggleVoice(){
    if(voice.open){
      voice.stop()
      link?.microphone(null)
    }else{
      try{link?.microphone(await voice.start())}
      catch{tell('','Allow the microphone in your browser to use voice chat')}
    }
    drawTools();publish();draw()
  }
  function drawTools(){
    tools.replaceChildren(
      button(voice.open?'Mic on':'Mic off',toggleVoice,voice.open?'on':''),
      button('Chat',openTalk))
  }
  function openTalk(){
    if(!link)return
    talk.hidden=false
    line.value=''
    line.focus()
  }
  talk.onsubmit=e=>{e.preventDefault();say(line.value);talk.hidden=true;line.blur()}
  line.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'){talk.hidden=true;line.blur()}
  }
  line.onblur=()=>{talk.hidden=true}

  // Lobby panel -------------------------------------------------------
  function draw(){
    if(panel.hidden)return
    const active=document.activeElement
    const kept=panel.contains(active)&&active.id?{id:active.id,value:active.value,at:active.selectionStart}:null
    const draft={name:$('lobbyName')?.value,join:$('lobbyCode')?.value,chat:$('lobbyChat')?.value}
    panel.replaceChildren(...(link&&me?inside(draft):outside(draft)))
    if(kept){
      const field=$(kept.id)
      if(field){
        field.focus()
        if(field.setSelectionRange&&kept.at!=null)field.setSelectionRange(kept.at,kept.at)
      }
    }
    const box=panel.querySelector('.log')
    if(box)box.scrollTop=box.scrollHeight
  }
  function outside(draft){
    const out=[]
    out.push(make('h2','','Play online'))
    const name=make('label','field','Your name'),field=make('input')
    field.id='lobbyName';field.maxLength=16;field.autocomplete='nickname'
    field.value=draft.name??stored('lcs-name')??''
    field.placeholder='Chad'
    name.append(field)
    out.push(name)
    const main=make('div','row')
    main.append(button(busy?'Connecting…':'Quick duel',()=>quick('duel'),'primary'),button('Quick brawl',()=>quick('brawl')),
      button('Create private lobby',()=>enter(code(),{arena:'duel'})))
    for(const b of main.children)b.disabled=busy
    out.push(main)
    const join=make('form','row'),box=make('input')
    box.id='lobbyCode';box.maxLength=5;box.placeholder='Lobby code';box.autocomplete='off'
    box.setAttribute('aria-label','Lobby code')
    box.value=draft.join??''
    const send=button('Join',null)
    send.type='submit';send.disabled=busy
    join.append(box,send)
    join.onsubmit=e=>{
      e.preventDefault()
      const value=box.value.toUpperCase().replace(/[^A-Z0-9]/g,'')
      if(value.length===5)enter(value)
      else{error='Lobby codes have 5 letters or numbers.';draw()}
    }
    out.push(join)
    if(error){const p=make('p','error',error);p.setAttribute('role','alert');out.push(p)}
    out.push(make('h3','','Open lobbies'))
    const list=make('div','list')
    const rows=open.filter(l=>!l.playing&&l.players<seats).slice(0,12)
    for(const l of rows){
      const b=button('',()=>enter(l.code),'entry')
      b.disabled=busy
      b.append(make('span','',clean(l.name,16)+'’s lobby'),
        make('span','quiet',(arenas[l.arena]??arenas.brawl).name),make('span','',number(l.players,1,seats)+' / '+seats))
      list.append(b)
    }
    if(!rows.length)list.append(make('p','quiet','No open lobbies right now. Quick duel starts one, and another player can join it.'))
    out.push(list,button('Back',()=>{panel.hidden=true;$('cover').inert=false},'plain'))
    return out
  }
  function inside(draft){
    const out=[],chief=hosting(),order=sorted(),duel=!!arenas[settings.arena].duel
    const next=duel&&order.length>2?queue().slice(0,2):[]
    if(result)out.push(make('p','result',result))
    const head=make('div','head')
    head.append(make('h2','','Lobby '+settings.code))
    const share=button('Copy invite link',async()=>{
      const url=location.origin+'/play?room='+settings.code
      try{
        if(low&&navigator.share)await navigator.share({title:'Last Chad Standing',text:'Fight me in Last Chad Standing',url})
        else{await navigator.clipboard.writeText(url);share.textContent='Link copied'}
      }catch{/* The share sheet was closed. */}
    })
    head.append(share)
    out.push(head)
    const list=make('ul','players')
    for(const p of order){
      const row=make('li',p.id===self?'self':''),mine=p.id===self
      const title=make('span','who',p.name)
      if(p===order[0])title.append(make('em','','Host'))
      if(next.includes(p))title.append(make('em','up','Fights next'))
      row.append(title,make('span','quiet',styles[p.fighter].name+' • '+styles[p.fighter].school))
      row.append(make('span',p.ready||p===order[0]?'yes':'quiet',p===order[0]?'':p.ready?'Ready':'Not ready'))
      if(!mine)row.append(button(silenced.has(p.id)?'Unmute':'Mute',()=>silence(p.id),'mini'))
      list.append(row)
    }
    out.push(list)
    const pick=make('div','row pick')
    const step=n=>{
      const others=people.filter(p=>p.id!==self).map(p=>p.fighter)
      let f=me.fighter
      do f=(f+n+cast)%cast
      while(others.includes(f)&&f!==me.fighter)
      me.fighter=f
      game.pick(f);publish();draw()
    }
    const last=button('‹',()=>step(-1)),after=button('›',()=>step(1))
    last.setAttribute('aria-label','Previous fighter');after.setAttribute('aria-label','Next fighter')
    pick.append(last,make('strong','',styles[me.fighter].name),after,make('span','quiet',styles[me.fighter].school+' • '+styles[me.fighter].special.name))
    out.push(pick)
    const rules=make('div','row')
    for(const [key,a] of Object.entries(arenas)){
      const b=button(a.name+' • '+a.detail,()=>{settings.arena=key;publish();draw()},settings.arena===key?'on':'')
      b.disabled=!chief;b.setAttribute('aria-pressed',settings.arena===key)
      rules.append(b)
    }
    const bots=button(settings.bots?'Bots fill empty places':'Players only',()=>{settings.bots=!settings.bots;publish();draw()},settings.bots?'on':'')
    const seen=button(settings.public?'Public lobby':'Private lobby',()=>{settings.public=!settings.public;publish();draw()},settings.public?'on':'')
    bots.disabled=seen.disabled=!chief
    if(!duel)rules.append(bots)
    rules.append(seen)
    out.push(rules)
    if(duel){
      const place=make('div','row pick'),count=stages.length+1
      const move=n=>{settings.stage=(settings.stage+1+n+count)%count-1;publish();draw()}
      const back=button('‹',()=>move(-1)),on=button('›',()=>move(1))
      back.setAttribute('aria-label','Previous stage');on.setAttribute('aria-label','Next stage')
      back.disabled=on.disabled=!chief
      place.append(back,make('strong','',stages[settings.stage]?.[0]??'Any stage'),on,
        make('span','quiet',order.length>2?'Winner stays on, everyone else watches':'Stage'))
      out.push(place)
    }
    const talkBox=make('div','log')
    for(const row of log.slice(-30)){
      const p=make('p',row.tone)
      if(row.who)p.append(make('b','',row.who+' '))
      p.append(document.createTextNode(row.text))
      talkBox.append(p)
    }
    const form=make('form','row'),field=make('input')
    field.id='lobbyChat';field.maxLength=120;field.placeholder='Message the lobby';field.autocomplete='off'
    field.setAttribute('aria-label','Message the lobby')
    field.value=draft.chat??''
    const send=button('Send',null);send.type='submit'
    form.append(field,send,button(voice.open?'Mic on':'Mic off',toggleVoice,voice.open?'on':''))
    form.onsubmit=e=>{e.preventDefault();say(field.value);field.value=''}
    out.push(talkBox,form)
    const foot=make('div','row')
    const waiting=(duel?queue().slice(0,2):order).filter(p=>p!==order[0]&&!p.ready).length
    if(chief){
      const left=quickAt?Math.max(0,Math.ceil((quickAt-Date.now())/1000)):0
      foot.append(button(left?'Start now • '+left:waiting?'Start • '+waiting+' not ready':duel&&order.length<2?'Practise against a bot':result?'Rematch':'Start match',launch,'primary'))
    }else foot.append(button(me.ready?'Ready':'Ready up',()=>{me.ready=!me.ready;publish();draw()},me.ready?'on':'primary'),
      make('span','quiet',person(order[0]?.id)?.match?'A match is running. You’ll join the next one.':'The host starts the match'))
    foot.append(button('Leave lobby',()=>exit(),'plain'))
    out.push(foot)
    return out
  }
  setInterval(()=>{
    if(!quickAt||match||!hosting())return
    if(Date.now()>=quickAt)launch()
    else draw()
  },1000)
  // Browsers stop drawing a hidden tab. Keep its fighters moving on a
  // timer so the rest of the match doesn't freeze with it.
  let hiddenAt=0
  setInterval(()=>{
    if(!live||!document.hidden){hiddenAt=0;return}
    const now=performance.now()
    if(hiddenAt&&now>startsAt)game.tick(Math.min(1.5,(now-hiddenAt)/1000))
    hiddenAt=now
    if(live){sendAt=0;stream(now)}
  },200)

  function conclude(text){
    result=text
    match=null
    stop()
    if(me)me.ready=false
    publish()
    lobby.open()
  }
  addEventListener('pagehide',()=>link?.leave())
  const lobby={
    get active(){return live},
    get frozen(){return live&&performance.now()<startsAt},
    get match(){return match},
    owns:f=>ownerOf(f)===self,
    // Rounds of a duel. The host calls each one, and both sides wait
    // for each other before the next.
    get judge(){return live&&keeper()===self},
    get deserted(){return live&&match.slots.some(s=>s.peer&&s.peer!==self&&!person(s.peer))},
    present(f){
      const peer=slotOf(f.id)?.peer
      return !peer||peer===self||!!person(peer)
    },
    set(round){
      setRound=round;setAt=performance.now();clock=0
      if(match.mine!==null)link.send({y:'n',m:match.id,n:round})
      const called=rulings.get(round),id=match.id
      if(called)setTimeout(()=>{if(match?.id===id)game.ruled(round,called.f,called.time)})
    },
    waiting(round){
      const slow=match.slots.find(s=>s.peer&&s.peer!==self&&person(s.peer)&&!(inPlace.get(s.peer)>=round))
      const since=performance.now()-setAt,wait=!!slow&&since<(round>1?6000:20000)
      if(banner.className!=='asking'){
        banner.hidden=!wait||since<2600
        if(!banner.hidden)banner.textContent='Waiting for '+slow.name
      }
      return wait
    },
    rule(round,winner,time){
      rulings.set(round,{f:winner.id,time})
      link.send({y:'r',m:match.id,n:round,w:winner.id,t:time?1:0})
    },
    ruling(round){
      const called=rulings.get(round)
      return called?roster[called.f]:null
    },
    decided(winner,wins){
      const slot=slotOf(winner.id),won=slot.peer===self,score=Math.max(...wins)+' rounds to '+Math.min(...wins)
      if(match.mine!==null&&!won&&me)me.since=Date.now()
      conclude(this.deserted?won?'Your rival left. You win.':'The duel ended early. '+slot.name+' wins.':
        (won?'You win ':slot.name+' wins ')+score)
    },
    open(){
      panel.hidden=false
      $('cover').inert=true
      if(!browse){
        browse=directory(list=>{open=list;if(!link)draw()})
        browse.ready.catch(()=>{error='Could not reach the lobby server. Check your connection and try again.';draw()})
      }
      draw()
      panel.querySelector('input,button')?.focus()
    },
    invited(value){
      const room_=String(value).toUpperCase()
      this.open()
      if(!/^[A-Z0-9]{5}$/.test(room_))return
      const field=$('lobbyCode')
      field.value=room_
      if(stored('lcs-name'))enter(room_)
      else $('lobbyName').focus()
    },
    emit(y,data){
      if(!live)return
      if(y==='k')report(data.f,data.by)
      link?.send({y,...data})
    },
    // Follow the host's match clock without jumping during an exchange.
    drift(elapsed,dt){
      if(!live||keeper()===self||!clock)return 0
      const step=Math.abs(clock)>1.2?clock:clock*Math.min(1,dt*1.5)
      clock-=step
      return Math.max(-elapsed,step)
    },
    key(e){
      if(!live)return false
      if(e.key==='Enter'){e.preventDefault();openTalk();return true}
      if(e.key.toLowerCase()==='t'){if(!e.repeat)toggleVoice();return true}
      return this.frozen&&e.key!=='Escape'
    },
    menu(){
      banner.hidden=false
      banner.replaceChildren(make('strong','','The match is still running'),
        button('Keep fighting',()=>{banner.hidden=true;if(game.watching)this.out(placed)},'primary'),
        button('Leave match',()=>{exit();panel.hidden=true;$('cover').inert=false}))
      banner.className='asking'
    },
    out(place){
      placed=place
      banner.hidden=false
      banner.className='out'
      banner.replaceChildren(make('strong','','Knocked out • Place '+place),
        make('span','',low?'Tap to watch another fighter':'Click to watch another fighter'),button('Leave match',()=>this.menu()))
    },
    finished(winner,seconds,kos){
      const slot=winner&&slotOf(winner.id),won=slot?.peer===self
      const text=(won?'You are the last Chad standing':slot?slot.name+' is the last Chad standing':'Nobody was left standing')+
        ' • '+kos+(kos===1?' KO':' KOs')+(won||!placed?'':' • Place '+placed)
      conclude(text)
    },
    draw(cam,dt){
      if(!live&&!link)return
      const now=performance.now()
      if(live){
        if(now<startsAt){
          const left=Math.ceil((startsAt-now)/1000)
          const text=startsAt===Infinity?'Waiting for players':String(left)
          if(banner.textContent!==text){banner.className=startsAt===Infinity?'':'count';banner.textContent=text;banner.hidden=false}
        }else if(banner.className==='count'){
          banner.className='count go';banner.textContent='Fight'
          setTimeout(()=>{if(banner.className==='count go')banner.hidden=true},700)
        }
        stream(now)
      }
      for(const p of people){
        if(p.id===self)continue
        const gap=distance(p.id),slot=match?.slots.find(s=>s.peer===p.id),f=slot&&roster[slot.f]
        let side=0
        const at=f&&live?f.p.clone():null
        if(at){
          const local=at.clone().applyMatrix4(cam.matrixWorldInverse)
          side=local.x/Math.max(2,Math.hypot(local.x,local.z))
        }
        const ghost=live&&fallen(p.id)
        voice.place(p.id,live?(ghost||match.duel?0:gap):null,side,!silenced.has(p.id)&&(!ghost||game.watching||match.duel))
        let tag=tags.get(p.id)
        if(!live||!f||!f.root.visible||f===game.me||gap>60){if(tag)tag.hidden=true;continue}
        if(!tag){
          tag=make('div','tag')
          tag.append(make('b','',p.name),make('span','bubble'))
          tag.lastChild.hidden=true
          layer.append(tag);tags.set(p.id,tag)
        }
        at.y+=f.fall>0?1.1:2.22
        at.project(cam)
        tag.hidden=at.z>1||Math.abs(at.x)>1.1||Math.abs(at.y)>1.1
        tag.classList.toggle('speaking',voice.speaking(p.id))
        tag.classList.toggle('plain',match.duel)
        tag.style.transform='translate(-50%,-100%) translate('+((at.x+1)*innerWidth/2).toFixed(1)+'px,'+((1-at.y)*innerHeight/2).toFixed(1)+'px)'
      }
    }
  }
  return lobby
}
