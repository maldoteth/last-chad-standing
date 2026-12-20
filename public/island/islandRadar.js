import {coast,molten} from './scale.js'
import {land} from './field.js'
import {outerHeight,inLake,summitZ} from './highlands.js'
import {drawRoads,drivingRoads} from './roads.js'

// Keep the bonnet towards the top of the display while the camera
// orbits. Reserve more room ahead, reversing the offset in reverse.
function drivingMap(ctx,whole,core,{p,yaw,speed,radius,alive,me,exploring,parked,pickup,gate}){
  const scale=145/(98+Math.abs(speed)*3.9)
  const centre=150+44*Math.tanh(speed*.23)
  ctx.save()
  ctx.translate(150,centre)
  ctx.rotate(-yaw)
  ctx.scale(scale,scale)
  ctx.translate(-p.x,-p.z)
  ctx.drawImage(whole,-coast,-coast,2*coast,2*coast)
  ctx.drawImage(core,-360,-360,720,720)
  drivingRoads(ctx,scale)
  // Show the actual octagonal limit, including its corners.
  ctx.beginPath()
  const r=radius/Math.cos(Math.PI/8)
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4
    ctx.lineTo(r*Math.sin(a),r*Math.cos(a))
  }
  ctx.closePath()
  ctx.strokeStyle='#ff6753'
  ctx.lineWidth=6/scale
  if(!exploring)ctx.stroke()
  for(const {group,heading} of parked){
    const {x,z}=group.position
    if(((x-p.x)**2+(z-p.z)**2)*scale*scale>270**2)continue
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(heading)
    ctx.scale(1/scale,1/scale)
    ctx.fillStyle='#10212a'
    ctx.fillRect(-8,-12,16,24)
    ctx.fillStyle='#ffe2a0'
    ctx.fillRect(-6,-10,12,20)
    ctx.fillStyle='#142d39'
    ctx.fillRect(-5,-6,10,4)
    ctx.fillRect(-5,4,10,3)
    ctx.restore()
  }
  if(pickup){
    // Keep the bearing in the same rotating frame as the roads.
    const dx=pickup.group.position.x-p.x,dz=pickup.group.position.z-p.z
    const range=Math.hypot(dx,dz)*scale
    ctx.save()
    ctx.translate(p.x,p.z)
    ctx.rotate(Math.atan2(dx,-dz))
    ctx.scale(1/scale,1/scale)
    ctx.translate(0,-Math.min(107,range))
    ctx.beginPath()
    if(range>107){
      ctx.moveTo(0,-15)
      ctx.lineTo(13,10)
      ctx.lineTo(0,5)
      ctx.lineTo(-13,10)
      ctx.closePath()
    }else ctx.arc(0,0,18,0,Math.PI*2)
    ctx.strokeStyle='#10212a'
    ctx.lineJoin='round'
    ctx.lineWidth=7
    ctx.stroke()
    ctx.fillStyle=ctx.strokeStyle='#ffcb59'
    ctx.lineWidth=3
    if(range>107)ctx.fill()
    else ctx.stroke()
    ctx.restore()
  }
  if(gate){
    ctx.beginPath()
    ctx.arc(gate.x,gate.z,9/scale,0,Math.PI*2)
    ctx.fillStyle='#53edff'
    ctx.fill()
  }
  for(const rival of alive){
    if(rival===me)continue
    ctx.beginPath()
    ctx.arc(rival.p.x,rival.p.z,7/scale,0,Math.PI*2)
    ctx.fillStyle='#ff7059'
    ctx.fill()
    ctx.strokeStyle='#301c19'
    ctx.lineWidth=2/scale
    ctx.stroke()
  }
  ctx.restore()
  ctx.save()
  ctx.translate(150,centre)
  ctx.beginPath()
  ctx.moveTo(0,-18)
  ctx.lineTo(13,13)
  ctx.lineTo(0,8)
  ctx.lineTo(-13,13)
  ctx.closePath()
  ctx.lineJoin='round'
  ctx.strokeStyle='#111f24'
  ctx.lineWidth=7
  ctx.stroke()
  ctx.fillStyle='#dcff49'
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.translate(150-122*Math.sin(yaw),150-122*Math.cos(yaw))
  ctx.font='bold 24px sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.strokeStyle='#111f24'
  ctx.lineWidth=5
  ctx.strokeText('N',0,0)
  ctx.fillStyle='#fff'
  ctx.fillText('N',0,0)
  ctx.restore()
}

// Bake two north-up relief images from the same elevations the fighters
// walk on. A separate central tile retains the channels as the cage closes.
function relief(extent,n,central){
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=n
  const ctx=sheet.getContext('2d')
  const image=ctx.createImageData(n,n),pixels=image.data
  const stride=n+2,pitch=extent*2/n
  const heights=new Float32Array(stride*stride)
  const coord=i=>(i-.5)*pitch-extent
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const x=coord(i),z=coord(j)
    heights[j*stride+i]=central||x*x+z*z<925*925?land(x,z):outerHeight(x,z)
  }
  for(let j=1;j<=n;j++)for(let i=1;i<=n;i++){
    const k=j*stride+i,x=coord(i),z=coord(j),y=heights[k]
    const dx=(heights[k+1]-heights[k-1])/(pitch*2)
    const dz=(heights[k+stride]-heights[k-stride])/(pitch*2)
    const slope=1/Math.sqrt(1+dx*dx+dz*dz)
    const light=Math.max(.56,Math.min(1.38,.67+(.34+.68*dx+.58*dz)*slope))
    const d=x*x+(z-summitZ)**2
    const lava=central?molten(x,z):d<230*230&&inLake(x,z)
    const water=y<=0
    let ink=0x435f47
    if(lava)ink=0xf66b2b
    else if(water)ink=y< -1?0x092e40:0x155368
    else if(y<.58)ink=0xb7aa80
    else if(d<665*665)ink=y>335?0x986955:0x584441
    else if(y>70)ink=y>155?0x938a69:0x697854
    const tint=water||lava?1:light
    const at=((j-1)*n+i-1)*4
    pixels[at]=(ink>>16)*tint
    pixels[at+1]=(ink>>8&255)*tint
    pixels[at+2]=(ink&255)*tint
    pixels[at+3]=255
  }
  ctx.putImageData(image,0,0)
  return sheet
}
export function islandRadar(){
  const whole=relief(coast,352,false),core=relief(360,256,true)
  return (ctx,scale,drive)=>{
    ctx.fillStyle='#072835'
    ctx.fillRect(0,0,300,300)
    if(drive)return drivingMap(ctx,whole,core,drive)
    ctx.save()
    ctx.beginPath()
    ctx.arc(150,150,Math.min(148,coast*scale),0,Math.PI*2)
    ctx.clip()
    const draw=(tile,r)=>ctx.drawImage(tile,150-r,150-r,2*r,2*r)
    if(360*scale<148)draw(whole,coast*scale)
    draw(core,360*scale)
    drawRoads(ctx,scale)
    // The entrance and crossing share a single line at island scale.
    ctx.beginPath()
    ctx.moveTo(150,150-1330*scale)
    ctx.lineTo(150,150+summitZ*scale)
    ctx.strokeStyle='#301e16'
    ctx.lineWidth=5
    ctx.stroke()
    ctx.strokeStyle='#ffcb73'
    ctx.lineWidth=2
    ctx.stroke()
    ctx.restore()
  }
}
