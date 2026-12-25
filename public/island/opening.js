const byId=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))

function splitScreen(image){
  const canvas=byId('panels')
  const scale=Math.min(devicePixelRatio,1280/Math.max(innerWidth,innerHeight))
  const w=canvas.width=Math.round(innerWidth*scale)
  const h=canvas.height=Math.round(innerHeight*scale)
  const ctx=canvas.getContext('2d')
  if(!ctx||!image.naturalWidth)return
  const aspect=image.naturalWidth/image.naturalHeight
  const width=Math.max(w,h*aspect*.78)
  const height=Math.max(h,w/aspect)
  ctx.drawImage(image,(w-width)/2,(h-height)*.4,width,height)
  if(!reduced.matches)canvas.animate([
    {transform:'scale(1.42) translateX(10%)'},
    {transform:'scale(1.04) translateX(-1%)',offset:.65},
    {transform:'none'}
  ],{duration:900,easing:'cubic-bezier(.15,.55,.3,1)'})
}

// Divide the image into irregular rings with shared vertices so the
// complete picture is intact until the first impact frame.
function fracture(canvas){
  const {width:w,height:h}=canvas
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const source=document.createElement('canvas')
  source.width=w
  source.height=h
  source.getContext('2d').drawImage(canvas,0,0)
  const pieces=[],sparks=[],rand=Math.random
  const count=innerWidth<600?14:21
  function shard(points,ring){
    const path=new Path2D()
    const x=points.reduce((sum,p)=>sum+p[0],0)/points.length
    const y=points.reduce((sum,p)=>sum+p[1],0)/points.length
    path.moveTo(...points[0])
    for(const point of points.slice(1))path.lineTo(...point)
    path.closePath()
    const angle=Math.atan2(y-h/2,x-w/2)
    const speed=.45+rand()*.65
    pieces.push({x,y,path,ring,spin:(rand()-.5)*3,tilt:rand()*4,
      dx:w*speed*Math.cos(angle),dy:h*speed*Math.sin(angle)})
  }
  const rays=Array.from({length:count},(_,i)=>{
    const a=2*Math.PI*(i+rand()*.52)/count
    const point=r=>[w*(.5+r*Math.cos(a)),h*(.5+r*Math.sin(a))]
    return [point(0),point(.10+rand()*.12),point(.28+rand()*.17),point(.9)]
  })
  rays.forEach((a,i)=>{
    const b=rays[(i+1)%count]
    shard([a[0],a[1],b[1]],0)
    for(let n=1;n<3;n++){
      shard([a[n],a[n+1],b[n]],n)
      shard([b[n],a[n+1],b[n+1]],n)
    }
  })
  for(let i=0;i<120;i++){
    const a=rand()*Math.PI*2
    sparks.push({x:Math.cos(a),y:Math.sin(a),speed:.18+rand()*.84,size:.5+rand()*2})
  }
  const start=performance.now()
  function paint(now){
    const t=Math.max(0,Math.min(1,(now-start)/990))
    ctx.clearRect(0,0,w,h)
    if(t>=1||!canvas.isConnected)return
    const flash=Math.max(0,1-t*1.65)
    const fire=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,h*.85)
    fire.addColorStop(0,'#fffde4')
    fire.addColorStop(.24,'#ffb02c')
    fire.addColorStop(.48,'#71330b')
    fire.addColorStop(1,'#0e1114')
    ctx.globalAlpha=Math.min(1,flash*2)
    ctx.fillStyle=fire
    ctx.fillRect(0,0,w,h)
    for(const p of pieces){
      const f=Math.max(0,t-p.ring*.044)
      const travel=f*(.42+f)
      ctx.save()
      ctx.globalAlpha=Math.min(1,(1-t)*4)
      ctx.translate(p.x+travel*p.dx,p.y+travel*p.dy+h*.15*f*f)
      ctx.rotate(p.spin*f)
      ctx.scale(Math.cos(p.tilt*f),1+f*.23)
      ctx.translate(-p.x,-p.y)
      ctx.clip(p.path)
      ctx.drawImage(source,0,0)
      ctx.strokeStyle='#ffae30'
      ctx.lineWidth=5
      ctx.stroke(p.path)
      ctx.strokeStyle='#fff9b8'
      ctx.lineWidth=2
      ctx.stroke(p.path)
      ctx.restore()
    }
    ctx.globalAlpha=1-t
    for(const s of sparks){
      const r=h*s.speed*Math.sqrt(t)
      const x=w/2+r*s.x,y=h/2+r*s.y+h*.15*t*t
      ctx.strokeStyle=s.size>1.5?'#ffad22':'#fffacf'
      ctx.lineWidth=s.size
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+s.x*h*.04,y+s.y*h*.04)
      ctx.stroke()
    }
    ctx.globalAlpha=1
    requestAnimationFrame(paint)
  }
  paint(start)
}
export function openIsland(){
  const intro=byId('opening'),cover=byId('cover'),go=byId('go')
  const layer=byId('breakthrough'),bay=byId('islandPlate'),cast=byId('castPlate')
  const fist=byId('impactFist'),meter=byId('loadMeter'),phase=byId('phase')
  const palm=byId('palmPlate'),duel=new Image()
  let online=false
  let playing=false,quick=false,loaded=false,closed=false,cutAt=0,recovery
  function release(){
    if(closed)return
    closed=true
    clearTimeout(recovery)
    document.body.removeAttribute('data-revealing-match')
    progress.disconnect()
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
  byId('siteFist').src='/media/fa645b0b-fcbe-46f6-9054-45d5ab0929d6.png'
  bay.src='/island/panorama.jpg'
  cast.src='/island/fighters.jpg'
  palm.src='/island/palm.jpg'
  duel.src='/island/duel.jpg'
  fist.src='/island/knuckles.jpg'
  intro.classList.add('waiting')
  intro.hidden=false
  cover.inert=true
  const mattes=['palm','fighters','knuckles'].map(name=>{
    const img=new Image()
    img.src='/island/'+name+'-alpha.png'
    return img
  })
  const assets=[bay,cast,palm,duel,fist,...mattes]
  Promise.race([Promise.allSettled(assets.map(img=>img.decode())),delay(2200)]).then(async()=>{
    if(closed||playing)return
    intro.classList.remove('waiting')
    intro.classList.add('assembled')
    if(!reduced.matches)await delay(4050)
    intro.classList.remove('assembled')
  })
  // The lobby needs the fighters for its preview. Open it as soon as
  // the island is ready if the button was pressed during the download.
  byId('playOnline').onclick=()=>{
    if(closed||playing)return
    if(!loaded){
      online=true
      byId('playOnline').textContent='Opening the lobby…'
      return
    }
    release()
    byId('online').click()
  }
  // Skip the fighter select screen and drop straight into the big match.
  byId('matchMenu').onclick=()=>{quick=true;enter()}

  async function impact(){
    clearTimeout(recovery)
    document.body.setAttribute('data-revealing-match','')
    meter.value=10
    byId('loadInfo').hidden=true
    try{
      if(!reduced.matches){
        // Let the first WebGL frame reach the compositor before timing the punch.
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        await delay(Math.max(0,1120-(performance.now()-cutAt)))
        if(closed)return
        performance.mark('island-impact')
        layer.classList.add('broken')
        fracture(byId('panels'))
        performance.mark('island-shards')
        fist.animate([
          {opacity:1,transform:'translate(-50%,-50%) scale(.04) rotate(-25deg)'},
          {opacity:1,transform:'translate(-50%,-50%) scale(1.05) rotate(-5deg)',offset:.19},
          {opacity:1,transform:'translate(-50%,-50%) scale(.94) rotate(-4deg)',offset:.29},
          {opacity:1,transform:'translate(-48%,-50%) scale(1.02) rotate(-2deg)',offset:.56},
          {opacity:1,transform:'translate(-41%,-48%) scale(1.32)',offset:.71},
          {opacity:1,transform:'translate(120%,-145%) scale(2.1) rotate(21deg)'}
        ],{duration:940})
        await delay(1010)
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
    if(quick)go.click()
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
    try{splitScreen(duel.naturalWidth?duel:bay)}catch{byId('panels').hidden=true}
    if(loaded)start()
  }
  byId('enterIsland').onclick=()=>enter()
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
      else if(online)byId('playOnline').click()
    },
    failed:release
  }
}
