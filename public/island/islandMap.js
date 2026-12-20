import {ridgePoint} from './rimTrail.js'
import {bridgeCeiling} from './viaduct.js'
import {wheelStation} from './windingHouse.js'
import {CatmullRomCurve3,MathUtils} from 'three'
import {regions,summitZ,crownPitch,outerHeight} from './highlands.js'
import {brokenCorner,rockCycles,impactStation} from './gateArches.js'
import {saltX,saltZ} from './saltSteps.js'
import {seaArch} from './southCape.js'
import {circuitStart,foundryStop} from './roads.js'
import {zones as source,V,fallsBridgeZ} from './world.js'
import {land as height,terrainLevel} from './field.js'
import {shift,spawn,across,scale,ridgeX,ridgeZ} from './scale.js'
const zones=source.map(([name,x,z],i)=>[name,...(i===8?[221,-91]:i===11?[104,240]:i===3?[-224,92]:i===7?across(x,z):spawn(i,x,z))])

const entries=[
  [2,6],[-16,42],[-24,31],[-32,26],[-36,3.42],[-21,-11],[-18,-31],[20,-23.8],[34,-10],[21,2],[34,12],[16,30]
]
const descriptions=['Hotel arcades and garden court','Lifeguard tower and seawalls','Hillside bars and beach stairs','Foundry yard and steel arches','Irrigation lanes and seed barn','Loading yard and river passage','Plunge pool and high bridge','South entrance · 1 vs 1 inside crater','Canopy trail','Athletic club and sprint lanes','Containment yard and passage','Freight lanes and ferry pier']
// The inner rim of the broken drum reaches within 13 m of the
// centreline. Pass between the wheels before widening for portrait.
function lakeEntry(reach){
  return [
    [-6,136,wheelStation],
    [-22*reach,146,wheelStation-41+33*(reach-1)],
    [-37*reach,154,83*reach]
  ]
}
// Frame the deck and the lava beyond it together. Aim halfway
// between their sight lines, keeping the deck above centre even
// when the portrait camera sits further back over the lake.
function lakeAim(eye){
  const run=Math.hypot(eye.x,eye.z-summitZ)
  const deck=Math.atan2(121-eye.y,run)
  const lava=Math.atan2(40.8-eye.y,run+48)
  return eye.y+run*Math.tan((deck+lava)*.5)
}
// One second per station. The camera accelerates after clearing the
// steelwork and slows again as the stone span comes into view.
function approachRail(reach){
  const stations=[
    [0,3,-244],[.4,6,-262],[.8,7.7,-284],[.5,6.8,-307],[0,5,-333],
    [-2,13,-374],[-11,33,-435],[-51,56,-525],[-112,79,-637],
    [-126,99,-772],[-49,127,-923],[16,158,-1080],[39,174,-1220],
    [13,118,-1330],[2,91,-1419],[-6,98,-1495],[-10,113,-1565],
    [-6,128,-1631],[2,138,-1692],[5,134,-1742],[2,126,-1785],
    [0,124.4,-1823],[-3,128,-1858],
    ...lakeEntry(reach).map(([x,y,z])=>[x,y,summitZ+z])
  ]
  const path=new CatmullRomCurve3(stations.map(p=>new V(...p)),false,'catmullrom',.42)
  return {path,duration:stations.length-1}
}
const rails=[approachRail(1),approachRail(1.32)]
// Film the outer ring from the water side. The two splines keep the
// horizon turning inland while the eye sweeps past each headland.
function coastRail(){
  const eyes=[],aims=[],stops=[],times=[]
  let seconds=0
  function frame(eye,aim,zone,duration){
    if(eyes.length)seconds+=duration??MathUtils.clamp(eye.distanceTo(eyes.at(-1))/167,2.9,6.8)
    if(zone!=null)stops.push({zone,seconds})
    times.push(seconds)
    eyes.push(eye)
    aims.push(aim)
  }
  function station(x,z,dx,dz,rise,focus,zone){
    const floor=height(x,z)
    const eye=new V(x+dx,Math.max(floor+rise,height(x+dx,z+dz)+105),z+dz)
    frame(eye,new V(x,floor+focus,z),zone)
  }
  function stop(i,...pose){
    const [,x,z]=regions[i]
    station(x,z,...pose,i)
  }
  stop(2,-565,-56,244,141)
  station(-1870,-1185,-594,-146,344,26)
  stop(3,-428,-91,199,26)
  station(-2480,462,-463,48,272,18)
  station(-2130,1190,-388,172,248,25)
  stop(4,-259,244,154,38)
  station(-1120,2250,-278,444,311,44)
  station(-485,2740,-85,561,264,16)
  // Swing out to sea, clear the offshore stack, then descend through
  // the opening on its centreline before banking east on the land side.
  const cx=seaArch.x-seaArch.half*seaArch.offset,cz=seaArch.z
  const gate=eyes.length
  frame(new V(cx-237,184,cz+322),new V(cx,58,cz),null,3.8)
  frame(new V(cx-32,99,cz+276),new V(cx,35,cz-52),null,2.6)
  frame(new V(cx,58,cz+155),new V(cx,24,cz-116),null,2)
  frame(new V(cx,29,cz+82),new V(cx,22,cz-177),null,1.65)
  frame(new V(cx,23,cz),new V(cx+5,28,cz-264),5,2)
  frame(new V(cx,31,cz-97),new V(cx+78,34,cz-339),null,2.1)
  frame(new V(cx+85,82,cz-188),new V(cx+272,45,cz-466),null,2.3)
  frame(new V(cx+346,172,cz-217),new V(cx+469,50,cz-568),null,3)
  station(715,2640,186,535,238,29)
  station(1380,2110,351,398,327,38)
  stop(6,403,317,251,12)
  station(2390,1070,352,233,272,27)
  station(2630,482,472,91,254,26)
  stop(7,344,52,136,31)
  station(2490,-776,531,-154,251,38)
  station(2080,-1360,515,-124,336,83)
  stop(8,462,77,215,164)
  const path=new CatmullRomCurve3(eyes),look=new CatmullRomCurve3(aims)
  const target=new V()
  return {age:0,last:null,paused:false,frame(cam,scene,shadow,narrow){
    // Ease just the ends. Preserve a continuous speed through the stops
    // by interpolating station time with shared endpoint tangents.
    const t=Math.min(seconds,this.age)
    let i=0
    while(i<times.length-2&&t>times[i+1])i++
    const dt=times[i+1]-times[i],f=(t-times[i])/dt
    const a=i===0?0:2*dt/(times[i+1]-times[i-1])
    const b=i===times.length-2?0:2*dt/(times[i+2]-times[i])
    const u=(i+f*f*(3-2*f)+f*(1-f)*(a*(1-f)-b*f))/(times.length-1)
    path.getPoint(u,cam.position)
    look.getPoint(u,target)
    // Keep portrait widening out of the throat. Pulling back along
    // the sightline here would put the eye inside the seaward stack.
    const index=u*(times.length-1)-gate
    const passage=MathUtils.smoothstep(index,0,1.9)*(1-MathUtils.smoothstep(index,5.5,7))
    const clearance=MathUtils.lerp(86,12,passage)
    clearRidge(path,u,.009,cam.position,clearance)
    if(narrow){
      cam.position.lerp(target,-.28*(1-passage))
      cam.position.y=Math.max(cam.position.y,height(cam.position.x,cam.position.z)+clearance)
    }
    cam.lookAt(target)
    cam.near=3-2.6*passage
    shadow.centre.copy(target)
    shadow.centre.lerp(cam.position,.85*passage)
    shadow.span=660-410*passage
    scene.fog.density=.00043
    let nearest=stops[0]
    for(const next of stops)if(t>=(nearest.seconds+next.seconds)*.5)nearest=next
    return {zone:nearest.zone,done:t>=seconds}
  }}
}
// Continue from the last district orbit. Share the bridge spline so
// the dive onto the road and the run beneath the steelwork join smoothly.
function resortRail(cam,shadow){
  const from=cam.position.clone()
  const points=[from,new V(from.x*.61,Math.max(48,from.y*.93),from.z*.49),new V(-3,53,-12),
    new V(-18,57,-56),new V(-29,52,-104),new V(-21,39,-151),
    new V(-8,24,-189),new V(-1,10,-222)]
  return {
    count:points.length,rotation:cam.quaternion.clone(),
    centre:shadow.centre.clone(),span:shadow.span,clearance:shadow.branchClearance,
    paths:rails.map(({path})=>new CatmullRomCurve3([...points,...path.points],false,'catmullrom',.42))
  }
}
// Follow the ring road around either shoulder of the mountain. The
// last bend feeds into the same downhill line used by the bridge tour.
function flankRail(cam,east){
  const stations=east?[
    [1865,-1702,133],[1638,-1742,68],[1402,-1812,78],[1186,-1748,115],
    [1037,-1580,149],[925,-1396,175],[784,-1236,194],[598,-1114,193],
    [372,-1037,162],[166,-1002,144],[52,-1074,121]
  ]:[
    [-1693,-1821,149],[-1456,-1885,81],[-1247,-1802,89],[-1112,-1642,117],
    [-1002,-1447,160],[-909,-1295,169],[-753,-1164,191],[-563,-1066,185],
    [-350,-1021,157],[-165,-998,136],[-47,-1076,113]
  ]
  const points=[cam.position.clone(),...stations.map(([x,z,lift])=>new V(x,height(x,z)+lift,z))]
  // Lift the neighbouring controls as well as the peak to avoid a
  // vertical jolt over an isolated ridge. Leave the starting pose alone.
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    for(let k=1;k<6;k++){
      const u=k/6
      const crest=height(MathUtils.lerp(a.x,b.x,u),MathUtils.lerp(a.z,b.z,u))+36
      const missing=crest-MathUtils.lerp(a.y,b.y,u)
      if(missing>0){
        if(i>1)a.y+=missing
        b.y+=i>1?missing:missing/u
      }
    }
  }
  return {
    heading:cam.getWorldDirection(new V()),
    paths:rails.map(({path})=>new CatmullRomCurve3(
      [...points,...path.points.slice(points.length)],false,'catmullrom',.42))
  }
}
// A continuous lap from the bridge overlook. Cross the deck line high,
// descend beside the supports and rise above the far side of the shelf.
// The low arc stays outside the basalt columns and inside the vent ring.
function lakeOrbit(time,flight,narrow,cam,scene,shadow){
  const t=MathUtils.clamp((time-flight.start)/26,0,1)
  const ease=MathUtils.smoothstep
  // Short acceleration ramps leave a steady angular velocity past the
  // columns, where a change of speed is particularly visible.
  const ramp=.13
  const u=(t<ramp?t*t/(2*ramp):t>1-ramp?1-ramp-(1-t)**2/(2*ramp):t-ramp/2)/(1-ramp)
  const reach=narrow?1.32:1
  const entry=1-ease(u,0,.19),exit=ease(u,.78,1)
  const azimuth=-Math.atan2(37,83)
  const angle=azimuth-2*Math.PI*u+(flight.bearing-azimuth)*entry
  const radius=82+13*ease(u,.32,.61)-12*ease(u,.64,.85)
  const range=MathUtils.lerp(MathUtils.lerp(radius,flight.range,entry),Math.hypot(37,83)*reach,exit)
  const dive=ease(u,.015,.24)*(1-ease(u,.31,.57))
  const crest=ease(u,.4,.65)*(1-ease(u,.68,.94))
  const y=154+(flight.height-154)*entry-93*dive+54*crest
  cam.position.set(Math.sin(angle)*range,y,summitZ+Math.cos(angle)*range)
  // Lower the aim with the lens so the surface remains visible beneath
  // the far rim. Hold the bridge in view on the climb back out.
  const aimY=MathUtils.lerp(121-36*dive-14*crest,lakeAim(cam.position),entry+exit)
  cam.lookAt(0,aimY,summitZ+27*crest)
  cam.near=1-.64*dive
  scene.fog.density=.0016+.00055*dive
  shadow.centre.set(0,122,summitZ+57)
  shadow.span=240
  return t===1
}
const look=new V(),summitRay=new V(),probe=new V()
const gateFloor=z=>outerHeight(0,summitZ+z)
// Use the same clock as the molten channels. Follow the main stone
// through the arch opening, then let the deck lead back into the lake.
function gateView(cam,time,target){
  const p=cam.position,v=p.z-summitZ
  const ease=MathUtils.smoothstep
  const visibility=ease(v,427,496)*(1-ease(v,527,624))
  if(visibility<=0){cam.lookAt(target);return}
  const floor=gateFloor(impactStation)-.905
  const direction=probe.copy(target).sub(p).normalize()
  let total=0
  summitRay.set(0,0,0)
  for(const {side,offset,period} of rockCycles){
    const age=(time+offset)%period-4
    const stone=brokenCorner(side,gateFloor)
    const duration=Math.sqrt((stone.y-floor)/4.905)
    const elapsed=MathUtils.clamp(duration+age,0,duration)
    const weight=ease(duration+age,-.45,.62)*(1-ease(age,-.12,1.08))
    if(!weight)continue
    stone.x=MathUtils.lerp(stone.x,26*side,elapsed/duration)
    stone.z=summitZ+MathUtils.lerp(stone.z,impactStation,elapsed/duration)
    stone.y-=4.905*elapsed*elapsed
    // Keep the road in frame even when both sides shed debris.
    summitRay.addScaledVector(stone.sub(p).normalize(),weight)
    total+=weight
  }
  if(total>0)direction.lerp(summitRay.normalize(),.58*visibility*Math.min(1,total))
  cam.lookAt(direction.add(p))
}
// Sample both sides of the camera along the flight path. Begin lifting
// before a crest instead of following every triangle at ground level.
function clearRidge(path,u,span,eye,margin){
  let minimum=height(eye.x,eye.z)+margin
  for(const step of [-2,-1,1,2]){
    path.getPoint(MathUtils.clamp(u+span*step,0,1),probe)
    const run=Math.hypot(probe.x-eye.x,probe.z-eye.z)
    minimum=Math.max(minimum,height(probe.x,probe.z)+margin-.46*run)
  }
  const gap=eye.y-minimum
  eye.y=minimum+.5*(gap+Math.sqrt(gap*gap+4))
}
function approach(seconds,narrow,cam,scene,shadow,flank,resort,time){
  const index=narrow?1:0
  const {duration}=rails[index]
  const path=resort?.paths[index]??flank?.paths[index]??rails[index].path
  const lead=resort?.count??0
  const stations=duration+lead
  // Accelerate from the still overlook into one station per second.
  const travel=(flank||resort?(seconds<1.6?seconds*seconds/3.2:seconds-.8):seconds)-lead
  // Coast down to zero over the final two stations without first
  // speeding up as the camera passes the exposed edge of the span.
  const brake=MathUtils.clamp((travel-duration+2)/4,0,1)
  const t=travel<duration-2?Math.max(-lead,travel):duration-2*(1-brake)**2
  const ease=MathUtils.smoothstep
  const station=t+lead
  path.getPoint(station/stations,cam.position)
  const p=cam.position
  // Follow the deck first. Let the road lead the eye until the ridge
  // fills the frame, then look through the gate rather than at its roof.
  const coast=flank?1:ease(t,3,7),gate=ease(t,11,14),lake=ease(t,18,24)
  const rise=coast*(1-gate)
  const floor=height(p.x,p.z)
  if((flank||t>3.5)&&t<15){
    const weight=(flank?ease(t,0,.7):ease(t,3.5,5))*(1-ease(t,13,15))
    const y=p.y
    clearRidge(path,station/stations,.21/stations,p,2.25+rise*18)
    p.y=MathUtils.lerp(Math.max(y,floor+2.25),p.y,weight)
  }else p.y=Math.max(p.y,floor+2.25)
  if(!flank&&t>=0&&t<5){
    const roof=bridgeCeiling(p.x,p.z)
    p.y=Math.min(p.y,roof-1.38)
  }
  path.getPoint(Math.min(1,(station+1.6)/stations),look)
  const sweep=flank?1-ease(t,8,11):0
  if(sweep>0)probe.copy(look).sub(p).normalize()
  if(rise>0){
    // Blend directions, not world heights. Keep the highway inside
    // the lower frame as the northern rim breaks above the foothills.
    const roadY=height(look.x,look.z)
    const run=Math.hypot(look.x-p.x,look.z-p.z)
    const roadPitch=Math.atan2(roadY-p.y,run)
    const halfView=Math.atan(Math.tan(cam.fov*Math.PI/360)/cam.zoom)
    const skyline=crownPitch(p)
    // Let the near road leave the bottom of the shot as the crest
    // fills it. Return to the entrance line before the first arch.
    const reveal=ease(t,5,8)*(1-ease(t,10.4,13.2))
    const roadLimit=roadPitch+halfView*(narrow?.49:.78)
    const rimLine=skyline-halfView*.69
    const top=MathUtils.lerp(roadLimit,Math.max(roadLimit,rimLine),reveal)
    const pitch=Math.min(top,Math.max(rimLine,Math.atan2(316-p.y,Math.hypot(p.x,p.z-summitZ))))
    summitRay.set(-p.x,0,summitZ-p.z).setLength(run)
    summitRay.y=run*Math.tan(pitch)
    look.lerp(summitRay.add(p),.83*rise)
    const limit=p.y+Math.hypot(look.x-p.x,look.z-p.z)*Math.tan(top)
    look.y=MathUtils.lerp(look.y,Math.min(look.y,limit),rise)
  }
  if(sweep>0){
    // Keep the summit above the moving road as the view turns south.
    // Blend in direction space so a distant target cannot snap the pan.
    summitRay.set(-p.x,285-p.y,summitZ-p.z).normalize()
    probe.lerp(summitRay,narrow?.73:.59).normalize()
    probe.lerp(flank.heading,1-ease(t,0,2.1)).normalize()
    look.sub(p).normalize().lerp(probe,sweep).normalize().add(p)
  }
  look.x*=1-lake
  const overlook=ease(t,duration-2,duration)
  look.y=MathUtils.lerp(look.y,MathUtils.lerp(121,lakeAim(p),overlook),lake)
  look.z=MathUtils.lerp(look.z,summitZ,lake)
  gateView(cam,time,look)
  cam.near=.32+rise*2.7+.68*lake
  scene.fog.density=.00045+.00115*lake
  shadow.centre.set(p.x*(1-lake),MathUtils.lerp(floor,122,lake),
    MathUtils.lerp(p.z-25,summitZ+57,lake))
  shadow.span=92+rise*415+gate*148
  if(resort&&t<0){
    const leave=ease(station,0,2.8)
    const dive=ease(station,2,lead)
    cam.quaternion.slerp(resort.rotation,1-leave)
    scene.fog.density=MathUtils.lerp(.0042,.00045,dive)
    cam.near=MathUtils.lerp(1,.32,dive)
    shadow.centre.lerp(resort.centre,1-leave)
    shadow.span=MathUtils.lerp(resort.span,shadow.span,leave)
    shadow.branchClearance=(resort.clearance??0)*(1-dive)
  }
  return t===duration
}

// Start on the strand, follow the western shops and the falls to the
// north rim, then travel down the eastern shore to the resort. Each
// shot keeps the drop in view for a short arc before the next climb.
const circuit=[1,2,3,4,5,6,7,8,9,10,11,0]
const bearing=[.36,.23,.19,1.12,-.62,.43,.365,.18,1.76,.34,-2.79,.58]
const distance=[56,42,45,71,64,56,85,147,42,49,47,59]
const coverage=[68,63,68,105,74,69,94,153,65,60,56,64]
function districtShot(i,angle,scale){
  const [,x,z]=zones[i],y=height(x,z),range=distance[i]*scale
  const raised=i===8||i===0
  return {
    x,z,y,angle,range,
    lift:range*(i===0?.84:i===7?.64:i===8?1.22:.78),
    focus:y+(i===3?7:i===7?17:i===6?2.45:1.2),
    lightX:x+(i===3?24:i===6?12:0),lightY:y+(i===7?19:4),lightZ:z+(i===6?23:0),
    span:coverage[i],clearance:range*(i===7?.23:raised?.12:.46)+7.8,
    fog:i===3?.0034:i===7?.0026:i===6||i===8?.004:.0042
  }
}
function districtCamera(shot,cam,scene,shadow){
  const {x,y,z,angle,range,lift,focus}=shot
  cam.up.set(0,1,0)
  cam.position.set(x+Math.sin(angle)*range,y+lift,z+Math.cos(angle)*range)
  cam.lookAt(x,focus,z)
  scene.fog.density=shot.fog
  shadow.centre.set(shot.lightX,shot.lightY,shot.lightZ)
  shadow.span=shot.span
  shadow.branchClearance=shot.clearance
  cam.near=1
}
// Finish each pass on a feature that reads from the air. Offsets are
// metres from the district centre, followed by the aim height, camera
// radius and camera height above the original ground reference.
const closePass=[
  [0,3,3,37,23],       // Resort court
  [7,-8,4,27,15],      // Lifeguard stand
  [1,10,4,29,18],      // Beach stairs
  [6,-4,9,47,26],      // Steelworks
  [18,9,6,32,18],      // Wind pump and header tank
  [0,10,5,34,19],      // Travelling crane
  [4,5,6,53,29],       // Plunge pool
  [0,5,13,98,68],      // Crater approach
  [0,0,2,29,32],       // Canopy bridge
  [0,1,4,31,20],       // Ring walk
  [-4,2,3,32,19],      // Bunker entrance
  [4,23,3,28,14]       // Ferry pier and tug
]
// Follow the Tidy Mountain road under the south lintel. The camera
// stays between the basalt pipes until it has cleared the last arch.
function craterRail(cam,narrow){
  const from=cam.position.clone()
  const rotation=cam.quaternion.clone()
  const path=new CatmullRomCurve3([from,...[
    [(from.x-ridgeX)*.53,from.y*.61,94+(from.z-ridgeZ-94)*.54],
    [4,31,93],[.8,15.7,76],[0,14.4,66],[-.32,14.8,57],
    [.31,15.1,47],[.42,14.6,37],[0,14.2,28],[-.35,14.6,20],
    [-1.8,16.3,14],[-5.8,19.5,10],[-9.2,narrow?24:21.3,6.6]
  ].map(([x,y,z])=>new V(ridgeX+x,y,ridgeZ+z))],false,'catmullrom',.36)
  return {path,rotation,start:null,crater:true}
}
function craterCamera(flight,time,cam,scene,shadow){
  flight.start??=time
  const t=MathUtils.clamp((time-flight.start)/17,0,1)
  // Ramp up from the district orbit and ease into the final overlook.
  const ramp=.14
  const u=(t<ramp?t*t/(2*ramp):t>1-ramp?1-ramp-(1-t)**2/(2*ramp):t-ramp/2)/(1-ramp)
  const stage=u*(flight.path.points.length-1)
  flight.path.getPoint(u,cam.position)
  const through=MathUtils.smoothstep(stage,2,4.6)
  const reveal=MathUtils.smoothstep(stage,7.8,11.8)
  const opening=MathUtils.lerp(67,Math.max(0,cam.position.z-ridgeZ-21),through)
  cam.lookAt(ridgeX,MathUtils.lerp(14.1,12.5,reveal),ridgeZ+opening*(1-reveal))
  cam.quaternion.slerp(flight.rotation,1-MathUtils.smoothstep(stage,0,2.7))
  cam.near=MathUtils.lerp(1,.12,through)
  scene.fog.density=.0026+.0023*through
  shadow.centre.set(ridgeX,MathUtils.lerp(31,12,through),ridgeZ+opening*(1-reveal))
  shadow.span=MathUtils.lerp(153,36,through)
  shadow.branchClearance=6
}
const passTime=4.8
function circuitShot(index,seconds,time,scale,u=0){
  const here=circuit[index],next=circuit[index+1]
  const ease=MathUtils.smoothstep
  // Keep the camera on the shore side of the bunker and avoid a
  // half-turn crossing the running track. Rise above the jungle.
  const heading=i=>i===10?.93:i===8?1.04:i===4?.04:bearing[i]
  const arc=ease(seconds,0,passTime)
  const shot=districtShot(here,heading(here)-.19+.38*arc,scale)
  // Pull up to the normal map orbit at the end of the last pass.
  const reveal=next==null?arc*(1-ease(seconds,passTime,passTime+3)):arc
  const [dx,dz,aim,radius,lift]=closePass[here]
  shot.x+=dx*reveal
  shot.z+=dz*reveal
  shot.focus=MathUtils.lerp(shot.focus,shot.y+aim,reveal)
  shot.range=MathUtils.lerp(shot.range,radius*scale,reveal)
  shot.lift=MathUtils.lerp(shot.lift,lift*scale,reveal)
  shot.lightX=MathUtils.lerp(shot.lightX,shot.x,reveal)
  shot.lightZ=MathUtils.lerp(shot.lightZ,shot.z,reveal)
  shot.span*=1-.24*reveal
  shot.clearance*=1-.26*reveal
  if(next==null){
    shot.angle=MathUtils.lerp(shot.angle,bearing[here]+Math.sin(time*.18)*.14,ease(seconds,passTime,passTime+3))
    return shot
  }
  if(u<=0)return shot
  const to=districtShot(next,heading(next)-.19,scale)
  const span=Math.hypot(to.x-shot.x,to.z-shot.z)
  // Gain height before crossing the first row of roofs or trees.
  const crest=Math.sin(Math.PI*u)
  for(const key of Object.keys(shot))shot[key]=MathUtils.lerp(shot[key],to[key],u)
  // Pull up between districts so the player can see the intervening
  // roads, river and ridgeline. Keep the two end poses unchanged.
  shot.lift+=crest*(19+.23*span)
  shot.range+=crest*.13*span
  shot.span+=crest*span*.77
  shot.fog*=1-.47*crest
  return shot
}

// Approach the ferry along the water. Stay between the pier ropes
// and below the travelling hook, then climb out between canvas rows.
const quayRoute=[
  [115,24,302,106,4,264],[108,12,296,108,3,267],
  [104,5,289,108,2.4,268],[103,2.4,281,107,2.1,267],
  [103.6,2.6,274,105.5,2.6,261],[104,2.5,268,104.4,3.2,252],
  [104,2.3,262,104,3.4,246],[104,2.35,256,103,3.1,238],
  [103,2.7,248,102,3,230],[101.7,3.1,240,104,3.7,222],
  [103,2.9,233,105,3.3,216],[104.6,2.6,226,104,3,211],
  [105,2.8,219,103,3.2,207],[104.3,3,225,101,3.7,214],
  [104,4.6,231,99,5,219],[105,10,235,97,5,222],
  [108,16,240,96,5,229],[114,20,248,99,4,238],
  [119,21,257,103,4,248],[122,19,269,106,4,258]
]

// Descend east of the first arch and stay in the vehicle lane beneath
// both spans before rising through the open court.
const steelRoute=[
    [-130,42,128,-184,10,96],[-111,26,110,-158,8,92],
    [-106,12,96,-142,6,92],[-110,5.3,92,-138,4.4,92],
    [-121,3.8,91.6,-146,3.9,92],[-135,3.2,91.3,-158,3.6,92],
    [-150,3.4,91.8,-175,3.7,92],[-165,3.1,92.6,-191,3.6,92],
    [-180,3.3,92.8,-204,3.8,92],[-194,3.5,92.3,-221,4.4,92],
    [-205,4.1,92,-232,6,92],[-216,3.7,92.4,-238,5,92],
    // Dip under the sagging wires, then back clear of the canvas
    // before climbing. Stay inside the lane between the wrecks.
    [-227,3.1,92.6,-246,4.3,92],[foundryStop+4,3.4,92,-252,4.7,92],
    [-229,3.6,91.4,-248,4.9,92],[-217,4.1,91.7,-243,5.6,92],
    [-212,9,92,-238,8,92],
    [-211,18,92,-241,10,92],[-200,26,95,-235,10,92]
]

// Match the normal district poses at both ends, including portrait.
function districtPass(index,scale,route){
  const eyes=[],targets=[]
  function endpoint(seconds){
    const s=circuitShot(index,seconds,0,scale)
    eyes.push(new V(s.x+Math.sin(s.angle)*s.range,s.y+clearance(s),s.z+Math.cos(s.angle)*s.range))
    targets.push(new V(s.x,s.focus,s.z))
  }
  endpoint(0)
  for(const [x,y,z,tx,ty,tz] of route){
    eyes.push(new V(x,y,z))
    targets.push(new V(tx,ty,tz))
  }
  endpoint(passTime)
  const eye=new CatmullRomCurve3(eyes),aim=new CatmullRomCurve3(targets)
  return (t,cam,shadow)=>{
    const u=t*t*(3-2*t)
    const street=MathUtils.smoothstep(u,0,.25)*(1-MathUtils.smoothstep(u,.82,1))
    eye.getPoint(u,cam.position)
    const target=aim.getPoint(u)
    cam.lookAt(target)
    cam.near=1-.86*street
    shadow.centre.lerp(target.lerp(cam.position,.54),street)
    shadow.span=MathUtils.lerp(shadow.span,46,street)
    shadow.branchClearance=MathUtils.lerp(shadow.branchClearance,5,street)
  }
}

// Keep eight metres clear along the near half of the viewing ray.
// The far end stays on the landmark as the camera rises.
function clearance(shot){
  const dx=Math.sin(shot.angle)*shot.range,dz=Math.cos(shot.angle)*shot.range
  let lift=shot.lift
  for(let i=0;i<=6;i++){
    const u=1-i/12
    // Include the maximum 29 cm of shore footing without tracing
    // individual beach stones for every sample of an aerial path.
    const ridge=terrainLevel(shot.x+dx*u,shot.z+dz*u)
    lift=Math.max(lift,shot.focus-shot.y+(ridge+8.3-shot.focus)/u)
  }
  return lift
}

// Measure one crossing at a time. Include the climb and the sweep of
// the camera around its aim point, especially when leaving the crater.
function crossingPath(index,scale){
  if(index===circuit.length-1)return {pass:passTime,duration:3,progress:()=>0,raise:()=>0}
  const steps=36,poses=[],arc=[0],rise=[]
  for(let i=0;i<=steps;i++){
    const shot=circuitShot(index,passTime,0,scale,i/steps)
    poses.push(shot)
    rise.push(clearance(shot)-shot.lift)
  }
  // Spread the climb across neighbouring samples so a narrow ridge
  // cannot lift the lens for just one frame. Preserve both end poses.
  const extra=rise.map((value,i)=>{
    const taper=MathUtils.smoothstep(Math.min(i,steps-i),0,4)
    for(let j=Math.max(0,i-5);j<=Math.min(steps,i+5);j++){
      value=Math.max(value,taper*rise[j]*(1-MathUtils.smoothstep(Math.abs(i-j),0,6)))
    }
    return value
  })
  let last
  for(const [i,s] of poses.entries()){
    const eye=new V(s.x+Math.sin(s.angle)*s.range,s.y+s.lift+extra[i],s.z+Math.cos(s.angle)*s.range)
    if(i){
      const target=Math.hypot(s.x-poses[i-1].x,s.z-poses[i-1].z)
      arc.push(arc[i-1]+Math.hypot(eye.distanceTo(last),.48*target))
    }
    last=eye
  }
  const length=arc[steps]
  const duration=MathUtils.clamp(1.46+length/47,3.4,9.8)
  const route=circuit[index]===3?steelRoute:circuit[index]===11?quayRoute:null
  const fly=route?districtPass(index,scale,route):null
  return {duration,fly,pass:fly?28:passTime,
    progress(t){
      const distance=length*MathUtils.smoothstep(t,0,duration)
      let i=1
      while(i<steps&&arc[i]<distance)i++
      const part=(distance-arc[i-1])/Math.max(.00001,arc[i]-arc[i-1])
      return (i-1+part)/steps
    },
    raise(u){
      const x=u*steps,i=Math.min(steps-1,Math.floor(x))
      return MathUtils.lerp(extra[i],extra[i+1],x-i)
    }
  }
}

export function islandMap(scene,cam,open,back,start,resortPalms=[]){
  const localPalm=new V()
  function frameResort(panel,narrow,weight){
    if(weight<=0||!resortPalms.length)return
    // The view offset centres the orbit in the uncovered rectangle.
    // Work in camera space before applying that offset. A metre of
    // pullback buys one more half-angle tangent on each edge.
    const slope=.94*Math.tan(cam.fov*Math.PI/360)/cam.zoom
    const xSlope=slope*Math.max(1,innerWidth-(narrow?0:panel.width))/innerHeight
    const ySlope=slope*Math.max(1,innerHeight-(narrow?panel.height:0))/innerHeight
    const inverse=cam.quaternion.clone().invert()
    let left=-Infinity,right=Infinity,bottom=-Infinity,top=Infinity
    for(const point of resortPalms){
      const {x,y,z}=localPalm.copy(point).sub(cam.position).applyQuaternion(inverse)
      left=Math.max(left,x+z*xSlope)
      right=Math.min(right,x-z*xSlope)
      bottom=Math.max(bottom,y+z*ySlope)
      top=Math.min(top,y-z*ySlope)
    }
    // Keep the intended aim where possible. If one crown reaches an
    // edge, move sideways before pulling the whole district further away.
    const pull=Math.max(0,(left-right)/(2*xSlope),(bottom-top)/(2*ySlope))
    const dx=MathUtils.clamp(0,left-pull*xSlope,right+pull*xSlope)
    const dy=MathUtils.clamp(0,bottom-pull*ySlope,top+pull*ySlope)
    cam.position.addScaledVector(localPalm.set(dx,dy,pull).applyQuaternion(cam.quaternion),weight)
  }
  const el=id=>document.getElementById(id)
  const buttons=[],pins=[]
  const fog=scene.fog.density
  const root=el('pins')
  const ns='http://www.w3.org/2000/svg'
  const leaders=document.createElementNS(ns,'svg')
  leaders.setAttribute('aria-hidden','true')
  root.append(leaders)
  const lines=[],tags=[]
  const inner=zones.length
  for(const [name,x,z] of regions)zones.push([name,x,z])
  let layout='',wide=true
  function highlight(i,on){
    for(const node of [buttons[i],pins[i],lines[i]])node.classList.toggle('lit',on)
  }
  function plot(left,margin){
    const w=innerWidth-left,h=innerHeight-margin
    const key=[w,h,left,margin,wide].join('/')
    if(layout===key)return
    layout=key
    const named=wide?w>=284&&h>=264:w>710&&h>=440&&w>h*1.18
    root.classList.toggle('named',named)
    root.classList.toggle('wide',wide)
    const reach=Math.min(w*.5-14,h*.54+154)
    const rows=[.5,.882,.739,.604,.466,.298,.106,.108,.323,.49,.674,.862]
    zones.forEach(([,x,z],i)=>{
      const visible=wide?i===0||i>=inner&&i!==inner+1:i<inner
      pins[i].hidden=!visible
      lines[i].style.display=visible?'':'none'
      if(!visible)return
      if(i===0){
        pins[i].firstChild.nodeValue=wide?'＋':'01'
        tags[i].textContent=wide?'Central island':zones[i][0]
        pins[i].setAttribute('aria-label',wide?'Zoom to 12 central districts':zones[i][0])
      }
      const v=new V(x,height(x,z)+.5,z).project(cam)
      const px=(v.x+1)*innerWidth*.5,py=(1-v.y)*innerHeight*.5
      const pin=pins[i]
      pin.style.left=px+'px'
      pin.style.top=py+'px'
      if(!named)return
      if(wide){
        const tag=tags[i]
        const major=i===inner||i===0
        const across=Math.min(w,h)
        const show=major||across>=570
        tag.hidden=!show
        lines[i].style.display=show?'':'none'
        if(!show)return
        // Side labels point inward so coast names stay inside the map.
        // Keep the summit and the centre off the north-south road.
        const sign=x>0?-1:1
        const shift=major||Math.abs(x)<300?0:Math.sign(z)*14
        const gap=across<440?18:32
        const overhead=i===inner&&across>=570
        const tx=overhead?px:px+sign*gap,ty=py+(overhead?-42:shift)
        tag.style.left='calc(50% + '+(tx-px)+'px)'
        tag.style.top='calc(50% + '+(ty-py)+'px)'
        tag.style.transform='translate('+(overhead?'-50%':sign<0?'-100%':'0')+',-50%)'
        lines[i].setAttribute('d','M'+px+' '+py+' L'+tx+' '+ty)
        return
      }
      tags[i].hidden=false
      const sign=x<0?-1:1
      const ty=i?h*rows[i]:py+49
      const tx=i?left+w*.5+sign*(reach-128):px
      const tag=tags[i]
      tag.style.left='calc(50% + '+(tx-px)+'px)'
      tag.style.top='calc(50% + '+(ty-py)+'px)'
      tag.style.transform='translate('+(i?sign<0?'-100%':'0':'-50%')+',-50%)'
      const knee=tx-sign*Math.min(Math.abs(tx-px)*.44,42)
      lines[i].setAttribute('d',i?'M'+px+' '+py+' L'+knee+' '+ty+' H'+tx:'M'+px+' '+py+' V'+ty)
    })
  }
  const routes={
    [inner]:['North bridge',0,-249,0,-332],
    [inner+1]:['South road to crater',0,summitZ+820,0,summitZ],
    [inner+5]:['South bridge',0,249,0,332],
    0:['Gallery stairs',14.5,11.31,14.5,0],
    2:['Beach stairs',-156,214,-156,172],
    4:['Farm track',-234,13,-234,-51],
    5:['Pump gallery',-136.5,-102,-136.5,-150],
    3:['Steel bridge',-110,92,-232,92],
    8:['Canopy bridge',221,-62,221,-136],
    7:['Lava crossing',130,-196,130,-221],
    9:['Ring walk',136.5,6,136.5,-58],
    10:['Bay 01 tunnel',195,110.85,195,123.75],
    11:['Ferry pier',104,257.4,104,267],
    6:['High bridge',...across(-17.5,fallsBridgeZ),...across(-6,fallsBridgeZ)]
  }
  const route=document.createElement('button')
  route.hidden=true
  const summit=document.createElement('button')
  summit.textContent='Rim trail ↗'
  summit.hidden=true
  summit.onclick=()=>{
    exit();start(ridgePoint(0),zones[7],ridgePoint(.02),false,'rim')
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const passage=document.createElement('button')
  let flight=null,arrival=null
  // Only offer the stretch under the lens on the inbound flight.
  // Past the bridge the camera is over open lava, so keep the fixed
  // bridge start there and throughout the orbit.
  function inbound(){
    if(current!==inner+1||!flight||flight.orbit||flight.start==null||reduced.matches)return null
    const station=cam.position.z-summitZ
    if(station<124||station>714||Math.abs(cam.position.x)>18)return null
    const z=cam.position.z-14
    const clearance=cam.position.y-height(0,z)
    if(clearance<2||clearance>68)return null
    return z
  }
  function landingLabel(){
    const z=inbound()
    const text=z==null?regions[1][3]:z-summitZ>617?'Drop on the south road':
      z-summitZ>260?'Drop inside the volcano':'Drop on the bridge'
    if(el('terrain').textContent!==text)el('terrain').textContent=text
  }
  passage.hidden=true
  passage.onclick=()=>{
    if(flight){
      flight=null
      arrival=null
      passage.textContent='South gate'
      return
    }
    if(current===inner+1){pick(inner);return}
    const from=cam.position.clone()
    pick(inner+1)
    if(reduced.matches||from.z-summitZ<940||from.y<650)return
    // Clear the outer buttresses before descending under the arch.
    // Sample by station so the approach slows to walking scale at the deck.
    const reach=innerWidth<720&&innerHeight>500?1.32:1
    const path=new CatmullRomCurve3([from,...[
      [from.x*.47,488,1000],[19,218,813],[4,104,688],
      [-4,96,577],[-7,119,467],[1,137,360],[5,133,271],
      [0,124.4,202],...lakeEntry(reach)
    ].map(([x,y,z])=>new V(x,y,summitZ+z))])
    flight={path,start:null}
    passage.textContent='Skip to bridge'
  }
  const extent=document.createElement('button')
  const coastline=document.createElement('button')
  let coast=null
  coastline.textContent='Fly around the coast ↗'
  coastline.onclick=()=>{
    if(reduced.matches)return
    coast=coastRail()
    pick(inner+2,true)
  }
  const fly=document.createElement('button')
  let tour=null
  fly.textContent='Fly through volcano ↗'
  fly.onclick=()=>{
    if(coast&&!coast.done){
      coast.paused=!coast.paused
      fly.textContent=coast.paused?'Resume flight ↗':'Pause flight'
      return
    }
    if(tour){
      tour.paused=!tour.paused
      fly.textContent=tour.paused?'Resume flight ↗':'Pause flight'
      return
    }
    if(overview&&!wide){
      if(reduced.matches)return
      tour={index:0,age:0,last:null,paused:false}
      pick(circuit[0],true)
      return
    }
    if(!overview&&(current===3||current===11)&&!reduced.matches){
      tour={index:circuit.indexOf(current),age:0,last:null,paused:false,single:true}
      pick(current,true)
      return
    }
    if(!overview&&current===7){
      if(reduced.matches||flight){pick(7);return}
      flight={crater:true}
      fly.textContent='Back to summit'
      el('terrain').textContent='South arch · Drop on lava crossing'
      return
    }
    if(!overview&&current===inner+1){
      if(reduced.matches||flight)return
      const {x,y,z}=cam.position
      flight={orbit:true,start:null,bearing:Math.atan2(x,z-summitZ),range:Math.hypot(x,z-summitZ),height:y}
      fly.hidden=true
      passage.textContent='Skip to bridge'
      return
    }
    const resort=!overview&&current===0&&resortReady&&!reduced.matches?resortRail(cam,shadow):null
    const flank=!overview&&(current===inner+2||current===inner+8)&&!reduced.matches
      ?flankRail(cam,current===inner+8):null
    pick(inner+1)
    if(reduced.matches)return
    flight={approach:true,start:null,flank,resort}
    passage.textContent='Skip to bridge'
  }
  extent.onclick=()=>atlas(!wide)
  const buggy=document.createElement('button')
  buggy.hidden=true
  buggy.onclick=()=>{
    if(current===3){
      const [,x,z,tx,tz]=routes[current]
      exit()
      start([x,z],zones[current],[tx,tz],false,'steel')
      return
    }
    const [,x,z]=zones[current]
    const road=circuitStart(x,z)
    if(!road)return
    exit()
    start(road.spawn,zones[current],road.aim,false,'circuit')
  }
  const explore=document.createElement('button')
  explore.textContent='FREE ROAM HERE ↗'
  explore.hidden=true
  explore.onclick=()=>engage(false,true)
  el('starts').before(route,summit,passage,fly,coastline,buggy,extent,explore)
  route.onclick=()=>{
    const [,x,z,tx,tz]=routes[current]
    exit();start([x,z],zones[current],[tx,tz],false,current===inner+1?'furnace':true)
  }
  let current=-1,overview=true,resortReady=false
  function pick(i,flying=false){
    resortReady=false
    if(!flying){tour=null;coast=null}
    coastline.hidden=true
    flight=null
    arrival=null
    passage.hidden=i!==inner&&i!==inner+1
    passage.textContent=i===inner?'Enter volcano':'South gate'
    current=i;overview=false
    explore.hidden=false
    buggy.hidden=i!==3&&(i<inner+2||!circuitStart(zones[i][1],zones[i][2]))
    buggy.textContent=i===3?'Drive steel bridge ↗':'Drive coastal road ↗'
    el('landing').textContent=zones[i][0]
    el('terrain').textContent=i<inner?descriptions[i]:regions[i-inner][3]
    extent.hidden=true
    fly.hidden=!flying&&(reduced.matches||![0,3,7,11,inner+2,inner+8].includes(i))
    if(!fly.hidden&&!flying)fly.textContent=i===3?'Fly under steel arches ↗':i===11?'Fly through freight lanes ↗':
      i===0?'Fly to Furnace Crown ↗':i===7?'Fly into crater ↗':'Fly to the south gate ↗'
    summit.hidden=i!==7
    route.hidden=!routes[i]
    if(routes[i])route.textContent=routes[i][0]+' ↗'
    if(flying){
      summit.hidden=route.hidden=true
      fly.textContent='Pause flight'
    }
    el('confirm').disabled=el('faceoff').disabled=false
    el('island').classList.add('tour')
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    if(!passage.hidden||coast)buttons[i].scrollIntoView({block:'nearest'})
  }
  zones.forEach(([label],i)=>{
    const row=document.createElement('button'),pin=document.createElement('button')
    const number=String(i+1).padStart(2,'0')
    const index=document.createElement('span')
    index.textContent=number
    row.append(index,' '+label)
    pin.textContent=number;pin.setAttribute('aria-label',label)
    const line=document.createElementNS(ns,'path')
    lines.push(line);leaders.append(line)
    const tag=document.createElement('span')
    tag.textContent=label
    pin.append(tag);tags.push(tag)
    for(const node of [pin,row]){
      node.onpointerenter=node.onfocus=()=>highlight(i,true)
      node.onpointerleave=node.onblur=()=>highlight(i,false)
      node.onclick=()=>{
        highlight(i,false)
        if(node===pin&&wide&&i===0)atlas(false)
        else pick(i)
      }
    }
    buttons.push(row);pins.push(pin)
    el('districts').append(row);el('pins').append(pin)
  })
  function atlas(full=true){
    resortReady=false
    explore.hidden=true
    coast=null
    coastline.hidden=!full||reduced.matches
    buggy.hidden=true
    tour=null
    wide=full
    fly.textContent=wide?'Fly through volcano ↗':'Fly over 12 districts ↗'
    fly.hidden=reduced.matches
    extent.hidden=false
    extent.textContent=wide?'Zoom to 12 central districts':'Show all 6.4 km'
    flight=null
    route.hidden=summit.hidden=passage.hidden=true
    overview=true;layout=''
    buttons.forEach((b,i)=>{b.setAttribute('aria-pressed','false');highlight(i,false)})
    el('island').classList.remove('tour')
    el('landing').textContent='Select a drop'
    el('terrain').textContent=wide?'6.4 km · 21 drops':'Central island · 12 districts'
    el('confirm').disabled=el('faceoff').disabled=true
  }
  function exit(){
    coast=null
    tour=null
    el('island').hidden=true
    scene.fog.density=fog
    cam.up.set(0,1,0)
    cam.far=16000;cam.near=.06;cam.clearViewOffset()
    back()
  }
  el('atlas').onclick=()=>{open();el('island').hidden=false;atlas()}
  el('overview').onclick=()=>atlas()
  el('return').onclick=exit
  function engage(pair,solo=false){
    if(overview||current<0)return
    const mode=solo?'roam':false
    if(current===7&&(flight?.crater||solo)&&!pair){
      exit()
      start([ridgeX,ridgeZ+25],zones[7],[ridgeX,ridgeZ],false,solo?'roam':true)
      return
    }
    const z=inbound()
    // The settled overlook is on the lake side of the bridge. Start
    // there only after the crossing camera has drawn its first frame.
    // Mid-orbit views can be beneath the deck or behind a chain.
    const overlook=current===inner+1&&!flight&&arrival!=null&&!reduced.matches
    // Only descend from an actual resort frame. A selection made
    // during the tour may still be looking across the harbour.
    const resort=current===0&&resortReady&&!tour&&!reduced.matches
    if(z!=null||overlook||resort){
      const descent={from:cam.position.clone(),rotation:cam.quaternion.clone(),
        view:cam.view?.enabled?{...cam.view}:null,age:0,overlook,resort}
      exit()
      if(resort){
        start(spawn(0,...entries[0]),zones[0],undefined,pair,mode,descent)
        return
      }
      const [, , , ,x,bridgeZ]=regions[1]
      start([x,z??bridgeZ],zones[current],[0,summitZ],pair,mode||(overlook?false:'furnace'),descent)
      return
    }
    exit()
    if(current>=inner){
      const [, , , ,x,z,tx,tz]=regions[current-inner]
      start([x,z],zones[current],[tx,tz],pair,mode)
    }else if(pair&&current===7)start([130,-218],zones[current],[130,-222],true)
    else start(spawn(current,...entries[current]),zones[current],current===4?shift(4,-36,-7):undefined,pair,mode)
  }
  el('confirm').onclick=()=>engage(false)
  el('faceoff').onclick=()=>engage(true)
  const shadow={centre:new V(),span:354,branchClearance:null}
  function crossing(time,narrow){
    const hideOrbit=!!flight||reduced.matches
    if(fly.hidden!==hideOrbit)fly.hidden=hideOrbit
    if(!fly.hidden&&fly.textContent!=='Circle the lava lake ↗')fly.textContent='Circle the lava lake ↗'
    if(reduced.matches&&flight){
      flight=null
      arrival=null
      passage.textContent='South gate'
    }
    if(flight){
      flight.start??=time
      if(flight.approach||flight.orbit){
        const done=flight.orbit?lakeOrbit(time,flight,narrow,cam,scene,shadow):
          approach(time-flight.start,narrow,cam,scene,shadow,flight.flank,flight.resort,time)
        if(done){
          flight=null
          arrival=time
          passage.textContent='South gate'
        }
        return
      }
      const progress=Math.min(1,(time-flight.start)/14)
      const u=progress*progress*(3-2*progress)
      flight.path.getPoint(u,cam.position)
      clearRidge(flight.path,u,.018,cam.position,3)
      const v=cam.position.z-summitZ
      const gate=MathUtils.smoothstep(u,0,.285)
      const bridge=MathUtils.smoothstep(u,.51,.92)
      const rise=MathUtils.smoothstep(u,.29,.62)
      const y=MathUtils.lerp(281,106+23*rise-8*bridge,gate)
      const overlook=MathUtils.smoothstep(u,1-2/(flight.path.points.length-1),1)
      look.set(0,MathUtils.lerp(y,lakeAim(cam.position),overlook),summitZ+gate*(1-bridge)*Math.max(0,v-161))
      gateView(cam,time,look)
      scene.fog.density=.00036+.00124*bridge
      cam.near=26-25*gate
      shadow.centre.set(0,200-78*bridge,summitZ+282-225*bridge)
      shadow.span=840-600*bridge
      if(progress===1){
        flight=null
        arrival=time
        passage.textContent='South gate'
      }
      return
    }
    // Remain on the lake side of the arch even in portrait orientation.
    arrival??=time
    const age=time-arrival
    const drift=reduced.matches?0:Math.sin(age*.16)*MathUtils.smoothstep(age,0,1.4)
    const reach=narrow?1.32:1
    cam.position.set((-37+26*drift)*reach,154+6*drift,summitZ+(83+11*drift)*reach)
    cam.lookAt(0,lakeAim(cam.position),summitZ)
    cam.near=1
    scene.fog.density=.0016
    shadow.centre.set(0,122,summitZ+57);shadow.span=240
  }
  return {exit,shadow,render(time){
    shadow.branchClearance=null
    const narrow=innerWidth<720&&innerHeight>500
    cam.far=overview&&wide?36000:16000
    cam.near=.06;cam.clearViewOffset()
    if(overview){
      shadow.centre.set(0,0,0);shadow.span=wide?3350:354
      scene.fog.density=wide?.000027:.00037
      if(wide)cam.near=100
      cam.updateProjectionMatrix()
      const panel=el('route').getBoundingClientRect()
      const margin=narrow?panel.height:0
      const left=narrow?0:panel.width
      const span=(wide?6912:110*scale)/Math.min(innerWidth-left,innerHeight-margin)*innerHeight
      cam.up.set(0,0,-1)
      cam.position.set(-span*left/innerHeight/2,span/(2*Math.tan(cam.fov*Math.PI/360)),span*margin/innerHeight/2)
      cam.lookAt(cam.position.x,0,cam.position.z)
      cam.updateMatrixWorld()
      plot(left,margin)
    }else if(current>=inner){
      const [,pinX,pinZ]=zones[current]
      const salt=pinX===saltX&&pinZ===saltZ
      const x=pinX+(salt?130:0),z=pinZ+(salt?130:0)
      const crown=current===inner,inside=current===inner+1
      const overlook=current===inner+2||current===inner+8
      cam.up.set(0,1,0)
      if(coast&&reduced.matches)pick(current)
      if(coast){
        if(!coast.paused&&coast.last!=null)coast.age+=Math.max(0,time-coast.last)
        coast.last=time
        const {zone,done}=coast.frame(cam,scene,shadow,narrow)
        if(current!==inner+zone)pick(inner+zone,true)
        if(done&&!coast.done){
          coast.done=true
          fly.textContent='Fly to the south gate ↗'
        }
      }else if(inside){
        crossing(time,narrow)
        landingLabel()
      }
      else if(current===inner+5){
        // Look out along the feeder road, with the turnoff below
        // the lens and clear water visible through the sea arch.
        const yaw=.27+(reduced.matches?0:.19*Math.sin(time*.14))
        const range=narrow?374:212
        const px=x+range*Math.sin(yaw),pz=z-range*Math.cos(yaw)
        const floor=height(x,z)
        cam.position.set(px,Math.max(floor+121,height(px,pz)+74),pz)
        cam.lookAt(x,35,z+238)
        cam.near=2
        scene.fog.density=.00066
        shadow.centre.set(x,42,z+238)
        shadow.span=620
      }
      else if(overlook){
        // The two overlooks face one another across the caldera.
        // Leave the local road low in frame and the plume above the rim.
        const yaw=Math.atan2(x,z-summitZ)+(reduced.matches?0:.081*Math.sin(time*.14))
        const distance=narrow?715:465
        const px=x+Math.sin(yaw)*distance,pz=z+Math.cos(yaw)*distance
        const floor=height(x,z)
        // Clear intervening knolls as the orbit crosses a ridge.
        let lift=Math.max(floor+174,height(px,pz)+62)
        for(let i=1;i<=12;i++){
          const u=i/16
          const ridge=height(px+(x-px)*u,pz+(z-pz)*u)
          lift=Math.max(lift,ridge+52+u*52)
        }
        cam.position.set(px,lift,pz)
        cam.lookAt(x*.77,lift-distance*.083,summitZ+(z-summitZ)*.77)
        scene.fog.density=.00045
        shadow.centre.set(x,floor,z)
        shadow.span=distance
        cam.near=3
      }
      else{
        const y=crown?281:height(x,z)
        const dist=(crown?1140:salt?382:237)*(narrow?1.39:1)
        const angle=(crown?.08:.53)+(reduced.matches?0:Math.sin(time*.18)*.17)
        scene.fog.density=crown?.00036:.00092
        shadow.centre.set(x,y,z);shadow.span=crown?930:dist*1.2
        cam.position.set(x+Math.sin(angle)*dist,y+dist*.59,z+Math.cos(angle)*dist)
        cam.lookAt(x,y,z)
        cam.near=crown?26:2
      }
      const panel=el('route').getBoundingClientRect()
      cam.setViewOffset(innerWidth,innerHeight,narrow?0:-panel.width/2,narrow?panel.height/2:0,innerWidth,innerHeight)
    }else{
      const reach=narrow?1.48:1
      if((tour||flight?.crater)&&reduced.matches)pick(current)
      if(flight?.crater){
        // A fast selection can still have the atlas camera overhead.
        // Establish the actual summit pose before constructing the rail.
        if(!flight.path){
          const angle=bearing[7]+Math.sin(time*.18)*.14
          districtCamera(districtShot(7,angle,reach),cam,scene,shadow)
          flight=craterRail(cam,narrow)
        }
        craterCamera(flight,time,cam,scene,shadow)
      }else if(tour){
        if(!tour.paused&&tour.last!=null)tour.age+=Math.max(0,time-tour.last)
        if(!tour.paused||tour.poseTime==null)tour.poseTime=time
        tour.last=time
        if(tour.reach!==reach){
          const previous=tour.path
          tour.path=crossingPath(tour.index,reach)
          tour.reach=reach
          if(previous&&tour.age>previous.pass)
            tour.age=tour.path.pass+(tour.age-previous.pass)*tour.path.duration/previous.duration
        }
        while(!tour.single&&tour.index<circuit.length-1&&tour.age>=tour.path.pass+tour.path.duration){
          tour.age-=tour.path.pass+tour.path.duration
          tour.path=crossingPath(++tour.index,reach)
        }
        const {index,age:seconds,path}=tour
        const progress=tour.single?0:path.progress(seconds-path.pass)
        const zone=circuit[index+(progress>=.5?1:0)]
        if(zone!==current)pick(zone,true)
        const shot=circuitShot(index,path.fly?seconds*passTime/path.pass:seconds,tour.poseTime,reach,progress)
        shot.lift=Math.max(clearance(shot),shot.lift+path.raise(progress))
        districtCamera(shot,cam,scene,shadow)
        if(path.fly&&seconds<path.pass)path.fly(seconds/path.pass,cam,shadow)
        if(tour.single){
          // Leave and rejoin the live district orbit above roof level.
          const blend=1-MathUtils.smoothstep(Math.min(seconds,path.pass-seconds),0,3.8)
          if(blend>0){
            const eye=cam.position.clone(),rotation=cam.quaternion.clone()
            const centre=shadow.centre.clone(),{span,branchClearance}=shadow
            const near=cam.near,fog=scene.fog.density
            const angle=bearing[current]+Math.sin(tour.poseTime*.18)*.14
            districtCamera(districtShot(current,angle,reach),cam,scene,shadow)
            cam.position.lerp(eye,1-blend)
            cam.quaternion.slerp(rotation,1-blend)
            cam.near=MathUtils.lerp(near,cam.near,blend)
            scene.fog.density=MathUtils.lerp(fog,scene.fog.density,blend)
            shadow.centre.lerp(centre,1-blend)
            shadow.span=MathUtils.lerp(span,shadow.span,blend)
            shadow.branchClearance=MathUtils.lerp(branchClearance,shadow.branchClearance,blend)
          }
          if(seconds>=path.pass)pick(current)
        }else if(index===circuit.length-1&&seconds>=passTime+3){
          pick(current)
          resortReady=true
        }
      }else{
        const angle=bearing[current]+(reduced.matches?0:Math.sin(time*.18)*.14)
        districtCamera(districtShot(current,angle,reach),cam,scene,shadow)
        resortReady=current===0
      }
      const panel=el('route').getBoundingClientRect()
      if(current===0&&(!tour||tour.index===circuit.length-1)){
        const settle=tour?MathUtils.smoothstep(tour.age,passTime,passTime+3):1
        frameResort(panel,narrow,settle)
      }
      cam.setViewOffset(innerWidth,innerHeight,narrow?0:-panel.width/2,narrow?panel.height/2:0,innerWidth,innerHeight)
    }
  }}
}
