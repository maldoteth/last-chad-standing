import {zones,height,V,fallsBridgeZ} from './world.js'

const entries=[
  [2,6],[-16,42],[-24,31],[-33,16],[-36,3.42],[-21,-11],[-16,-31],[20,-23.8],[34,-10],[21,2],[34,12],[16,30]
]
const descriptions=['The old courtyard','Surf and seawalls','Hillside bars','Market street','Terraces and potting shed','Loading yard and pump house','Waterfall ledge','Volcanic ridge','Canopy trail','Training yard','Underground passage','Cargo terminal']
export function islandMap(scene,cam,open,back,start){
  const el=id=>document.getElementById(id)
  const buttons=[],pins=[]
  const fog=scene.fog.density
  const routes={
    0:['Gallery stairs',14.5,11.31,14.5,0],
    10:['Bay 01 tunnel',30,9.1,30,22],
    11:['Ferry pier',16,37.4,16,47],
    6:['High bridge',-16.07,fallsBridgeZ,-6,fallsBridgeZ]
  }
  const route=document.createElement('button')
  route.hidden=true
  el('starts').before(route)
  route.onclick=()=>{
    const [,x,z,tx,tz]=routes[current]
    exit();start([x,z],zones[current],[tx,tz],false,true)
  }
  let current=-1,overview=true
  function pick(i){
    current=i;overview=false
    el('landing').textContent=zones[i][0]
    el('terrain').textContent=descriptions[i]
    route.hidden=!routes[i]
    if(routes[i])route.textContent=routes[i][0]+' ↗'
    el('confirm').disabled=el('faceoff').disabled=false
    el('island').classList.add('tour')
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  }
  zones.forEach(([label],i)=>{
    const row=document.createElement('button'),pin=document.createElement('button')
    const number=String(i+1).padStart(2,'0')
    row.textContent=number+'   '+label
    pin.textContent=number;pin.setAttribute('aria-label',label)
    row.onclick=pin.onclick=()=>pick(i)
    buttons.push(row);pins.push(pin)
    el('districts').append(row);el('pins').append(pin)
  })
  function atlas(){
    route.hidden=true
    overview=true
    el('island').classList.remove('tour')
    el('landing').textContent='Select a drop'
    el('terrain').textContent='12 districts'
    el('confirm').disabled=el('faceoff').disabled=true
  }
  function exit(){
    el('island').hidden=true
    scene.fog.density=fog
    cam.up.set(0,1,0)
    cam.near=.06;cam.clearViewOffset()
    back()
  }
  el('atlas').onclick=()=>{open();el('island').hidden=false;atlas()}
  el('overview').onclick=atlas
  el('return').onclick=exit
  function engage(pair){
    exit()
    start(entries[current],zones[current],current===4?[-36,-7]:undefined,pair)
  }
  el('confirm').onclick=()=>engage(false)
  el('faceoff').onclick=()=>engage(true)
  return {exit,render(time){
    const narrow=innerWidth<720&&innerHeight>500
    cam.near=.06;cam.clearViewOffset()
    if(overview){
      scene.fog.density=.002
      const panel=el('route').getBoundingClientRect()
      const margin=narrow?panel.height:0
      const left=narrow?0:panel.width
      const span=110/Math.min(innerWidth-left,innerHeight-margin)*innerHeight
      cam.up.set(0,0,-1)
      cam.position.set(-span*left/innerHeight/2,span/(2*Math.tan(cam.fov*Math.PI/360)),span*margin/innerHeight/2)
      cam.lookAt(cam.position.x,0,cam.position.z)
      cam.updateMatrixWorld()
      zones.forEach(([,x,z],i)=>{
        const v=new V(x,height(x,z)+.5,z).project(cam)
        pins[i].style.left=(v.x+1)*50+'%'
        pins[i].style.top=(1-v.y)*50+'%'
      })
    }else{
      scene.fog.density=.0105
      const [,x,z]=zones[current],y=height(x,z)
      const angle=[.54,.23,.19,-.27,-.62,.43,.365,-.68,1.1,.34,-2.79,-2.65][current]+Math.sin(time*.18)*.14
      const dist=[21,15,14,12,12,16,13.5,18,12,10,15,16][current]*(narrow?1.48:1)
      cam.up.set(0,1,0)
      cam.position.set(x+Math.sin(angle)*dist,y+dist*(current===0?.84:current===7?.64:.78),z+Math.cos(angle)*dist)
      cam.lookAt(x,y+(current===7?-2:current===6?2.45:1.2),z)
      const panel=el('route').getBoundingClientRect()
      cam.near=dist*.46
      cam.setViewOffset(innerWidth,innerHeight,narrow?0:-panel.width/2,narrow?panel.height/2:0,innerWidth,innerHeight)
    }
  }}
}
