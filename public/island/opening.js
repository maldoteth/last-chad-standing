const byId=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))

// Draw a crop around a point in the source illustration.
function crop(ctx,image,x,y,zoom){
  if(!image.complete||!image.naturalWidth)return
  const {width:w,height:h}=ctx.canvas
  const scale=zoom*Math.max(w/image.naturalWidth,h/image.naturalHeight)
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale
  ctx.drawImage(image,Math.max(w-width,Math.min(0,w/2-x*width)),
    Math.max(h-height,Math.min(0,h/2-y*height)),width,height)
}

function splitScreen(bay,cast){
  const canvas=byId('panels')
  const scale=Math.min(1,1080/Math.max(innerWidth,innerHeight))
  const w=canvas.width=Math.round(innerWidth*scale)
  const h=canvas.height=Math.round(innerHeight*scale)
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.fillStyle='#171410'
  ctx.fillRect(0,0,w,h)
  crop(ctx,bay,.61,.62,1.35)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0,0)
  ctx.lineTo(w*.59,0)
  ctx.lineTo(w*.34,h)
  ctx.lineTo(0,h)
  ctx.closePath()
  ctx.clip()
  const portrait=cast.naturalHeight>cast.naturalWidth
  ctx.translate(-.26*w,0)
  crop(ctx,cast,portrait?.53:.31,portrait?.60:.326,portrait?2.45:3.65)
  ctx.restore()
  ctx.beginPath()
  ctx.moveTo(w*.59,0)
  ctx.lineTo(w*.34,h)
  ctx.strokeStyle='#100f0e'
  ctx.lineWidth=Math.max(5,w*.012)
  ctx.stroke()
  if(!reduced.matches)canvas.animate([
    {clipPath:'polygon(0 0,15% 0,0 100%,0 100%)'},
    {clipPath:'polygon(0 0,120% 0,100% 100%,0 100%)'}
  ],{duration:280,easing:'ease-out'})
}

// A single low-resolution backing store supplies every fragment. No
// readback of the WebGL framebuffer or extra copy per shard.
function fracture(canvas){
  const {width:w,height:h}=canvas
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const source=document.createElement('canvas')
  source.width=w
  source.height=h
  source.getContext('2d').drawImage(canvas,0,0)
  const fragments=[]
  const corners=[[0,0],[w,0],[w,h],[0,h],[0,0]]
  for(let side=0;side<4;side++){
    const [x,y]=corners[side],[u,v]=corners[side+1]
    const point=t=>[x+(u-x)*t,y+(v-y)*t]
    for(let i=0;i<5;i++){
      const a=point(i/5),b=point((i+1)/5)
      const dx=(a[0]+b[0]-w)/2,dy=(a[1]+b[1]-h)/2
      const path=new Path2D()
      path.moveTo(w/2,h/2)
      path.lineTo(...a)
      path.lineTo(...b)
      path.closePath()
      fragments.push({path,dx,dy,spin:(Math.random()-.5)*2,speed:1.3+Math.random()})
    }
  }
  const start=performance.now()
  const paint=now=>{
    const t=Math.min(1,(now-start)/510)
    ctx.clearRect(0,0,w,h)
    if(t>=1||!canvas.isConnected)return
    for(const {path,dx,dy,spin,speed} of fragments){
      ctx.save()
      ctx.globalAlpha=1-t*t
      ctx.translate(w/2+dx*speed*t,h/2+dy*speed*t+h*.12*t*t)
      ctx.rotate(spin*t)
      ctx.translate(-w/2,-h/2)
      ctx.clip(path)
      ctx.drawImage(source,0,0)
      ctx.strokeStyle='#ffcf79'
      ctx.lineWidth=3
      ctx.stroke(path)
      ctx.restore()
    }
    requestAnimationFrame(paint)
  }
  requestAnimationFrame(paint)
}

export function openIsland(){
  const intro=byId('opening'),cover=byId('cover'),go=byId('go')
  const layer=byId('breakthrough'),bay=byId('islandPlate'),cast=byId('castPlate')
  const fist=byId('impactFist'),meter=byId('loadMeter'),phase=byId('phase')
  const portrait=matchMedia('(orientation:portrait)')
  let playing=false,loaded=false,closed=false,cutAt=0,recovery
  function chooseCast(){
    const url=portrait.matches?'/island/portrait.jpg':'/island/cast.jpg'
    cast.src=url
    intro.style.setProperty('--art','url('+url+')')
  }
  function release(){
    if(closed)return
    closed=true
    clearTimeout(recovery)
    document.body.removeAttribute('data-revealing-match')
    progress.disconnect()
    portrait.removeEventListener('change',chooseCast)
    document.removeEventListener('island:first-frame',impact)
    document.body.removeAttribute('data-awaiting-match')
    cover.inert=false
    intro.hidden=true
    layer.remove()
    intro.querySelector('.planes')?.remove()
    if(parent!==window)parent.postMessage('lcs:entered',location.origin)
  }
  function update(){
    phase.textContent=go.textContent
    const match=go.textContent.match(/(\d+)\s*\/\s*(\d+)/)
    if(match)meter.value=7*Number(match[1])/Number(match[2])
    else if(go.textContent.includes('FINISHING'))meter.value=7
    else if(go.textContent.includes('PREPARING'))meter.value=8
    byId('titleProgress').style.setProperty('--loaded',meter.value/9)
  }
  const progress=new MutationObserver(update)
  progress.observe(go,{childList:true})
  update()
  if(parent!==window)byId('backSite').onclick=event=>{
    event.preventDefault()
    parent.postMessage('lcs:site',location.origin)
  }
  byId('siteTitle').src='/island/last-chad-standing.png'
  byId('siteFist').src=fist.src='/media/fa645b0b-fcbe-46f6-9054-45d5ab0929d6.png'
  bay.src='/island/bay.jpg'
  chooseCast()
  portrait.addEventListener('change',chooseCast)
  intro.classList.add('waiting')
  intro.hidden=false
  cover.inert=true
  Promise.race([Promise.allSettled([bay.decode(),cast.decode()]),delay(1800)]).then(()=>{
    if(closed||playing)return
    intro.classList.remove('waiting')
    intro.classList.add('assembled')
    setTimeout(()=>intro.classList.remove('assembled'),2500)
  })
  byId('matchMenu').onclick=()=>{
    release()
    byId('next').focus()
  }

  async function impact(){
    clearTimeout(recovery)
    document.body.setAttribute('data-revealing-match','')
    meter.value=10
    byId('loadInfo').hidden=true
    try{
      if(!reduced.matches){
        // Let the first WebGL frame reach the compositor before timing the punch.
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await delay(Math.max(0,480-(performance.now()-cutAt)))
        if(closed)return
        performance.mark('island-impact')
        fist.animate([
          {opacity:0,transform:'translate(-50%,-50%) scale(.12) rotate(-24deg)'},
          {opacity:1,transform:'translate(-50%,-50%) scale(1.05) rotate(-8deg)',offset:.24},
          {opacity:1,transform:'translate(-50%,-50%) scale(1.15)',offset:.43},
          {opacity:0,transform:'translate(-50%,-50%) scale(2.5)'}
        ],{duration:640})
        await delay(145)
        if(closed)return
        fracture(byId('panels'))
        performance.mark('island-shards')
        await delay(520)
      }
    }finally{
      release()
      performance.mark('island-breakthrough')
    }
  }
  const start=()=>{
    if(closed||document.hidden)return
    meter.value=9
    phase.textContent='Entering the island'
    document.addEventListener('island:first-frame',impact,{once:true})
    document.body.setAttribute('data-awaiting-match','')
    byId('world').style.opacity=''
    intro.hidden=true
    cover.inert=false
    go.click()
    // Keep pause and recovery controls reachable even after a context loss.
    recovery=setTimeout(()=>{if(!closed)release()},8000)
  }
  function enter(){
    if(closed||playing)return
    playing=true
    layer.hidden=false
    intro.inert=true
    window.focus()
    cutAt=performance.now()
    try{splitScreen(bay,cast)}catch{byId('panels').hidden=true}
    if(loaded)start()
  }
  byId('enterIsland').onclick=enter
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&playing&&loaded&&!closed&&!intro.hidden)start()
  })
  return {
    ready(){
      if(closed)return
      progress.disconnect()
      loaded=true
      byId('titleProgress').hidden=true
      if(playing)start()
    },
    failed:release
  }
}
