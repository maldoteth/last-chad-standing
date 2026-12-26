import * as T from 'three'
import {recedingSurf} from './sandTracks.js'
import {magma,lips,rampFlows,rampChannel,fallMotion,channelPulse,lavaWidth,lavaHeight,lakeContact,vents} from './magma.js'
import {gradeRoads,laneFinish} from './roads.js'
import {gradeSalt,saltMaterial,saltX,saltZ} from './saltSteps.js'
import {valeX,valeZ,scour as valleyFloor,fallout,ashFlakes} from './ashVale.js'
import {updateVentLight,vaultShade} from './ventLight.js'
import {basaltBeds,basaltFace,basaltShelves,lakeSpires} from './basaltBeds.js'
import {causeway,brokenLip,forge} from './causeway.js'
import {gateArches} from './gateArches.js'
import {furnaceGalleries} from './furnaceGalleries.js'
import {shelfChains,chainStations,socketHeight} from './shelfChains.js'
import {crossingFires,piers} from './crossingFires.js'
import {windingHouse} from './windingHouse.js'
import {capeRocks} from './southCape.js'
import {shelfRadius,furnaceFloor,ridgeX,ridgeZ} from './scale.js'

const {sin,cos,hypot,abs,max}=Math
const smooth=T.MathUtils.smoothstep
export const summitZ=-2028
const outlets=lips.map(([a,w,h])=>new T.Vector4(sin(a),cos(a),w*lavaWidth*.5,(h+3.15)*lavaHeight))
// Each fall curves from 31 local metres at the lip to 17.8 at the
// pool. Cut a recess behind that curve and bury its top in the rim.
function spillway(x,z,level){
  let blend=0,target=0
  for(const port of outlets){
    const along=x*port.x+z*port.y
    if(along<148||along>365)continue
    const lateral=abs(x*port.y-z*port.x)
    const weight=(1-smooth(lateral,port.z+9,port.z+35))*smooth(along,148,185)*(1-smooth(along,312,365))
    if(weight<=blend)continue
    const foot=along-226+3*sin(.27*x+.21*z)
    const cut=9+(port.w+24)*smooth(foot,0,45)
    target=cut+smooth(along,265,312)*(13*cos(x*.25)+9*sin(z*.31))
    blend=weight
  }
  return T.MathUtils.lerp(level,target,blend)
}
// Each pair of cooled tongues leads to a strip of stone between two
// gate piers. Keep the crossings on terrain rows, clear of the vents.
const bankRoutes=[[-1,338,377],[1,442,468],[-1,533,572]]
const bankPath=(side,v,margin)=>bankRoutes.some(([s,a,b])=>
  s===side&&v>=a-margin&&v<=b+margin)
const atCrossing=(side,v,margin)=>bankRoutes.some(([s,a,b])=>
  s===side&&Math.min(abs(v-a),abs(v-b))<margin)
const spillLight=fallMotion+channelPulse+`
  // Distance to the nearest crossing and to its outer return path.
  vec2 routeDistance(vec2 site){
    vec2 gap=vec2(1000.);
    ${bankRoutes.map(([side,a,b])=>`
      if(site.x*${side.toFixed(1)}>0.){
        float ends=min(abs(site.y-${a.toFixed(1)}),abs(site.y-${b.toFixed(1)}));
        float past=max(${a.toFixed(1)}-site.y,site.y-${b.toFixed(1)});
        gap=min(gap,vec2(ends,max(past,abs(abs(site.x)-35.))));
      }`).join('')}
    return gap;
  }
  uniform float fallSeconds;
  vec3 bankLight(vec3 site,float time){
    float reach=smoothstep(261.,287.,site.z)*(1.-smoothstep(621.,650.,site.z));
    if(reach<=0.)return vec3(0.);
    reach*=smoothstep(2.,11.,routeDistance(site.xz).x);
    float floorY=121.-93.*smoothstep(271.,773.,site.z)-.905;
    float bank=max(0.,abs(abs(site.x)-26.)-3.8);
    vec2 gap=vec2(bank,site.y-floorY);
    float s=site.z+87.*sign(site.x);
    float pulse=.82+.11*sin(.32*s-.55*time)+.07*sin(.79*s-1.36*time);
    float flash=fractureHeat(site.xz,time/.61)*smoothstep(0.,14.,abs(site.x));
    vec2 flare=gap-vec2(0.,4.);
    return vec3(1.13,.098,.006)*pulse*reach/(1.+.118*dot(gap,gap))
      +vec3(1.56,.23,.016)*flash/(1.+.034*dot(flare,flare));
  }
  uniform vec4 outlets[5];
  vec3 reflectedFire(vec3 p,vec3 rockFace){
    float light=0.;
    for(int i=0;i<5;i++){
      vec4 vent=outlets[i];
      float u=clamp((p.y-37.8)/(vent.w-37.8),0.,1.);
      float curve=160.2+35.1*u+83.7*pow(u,6.);
      float edge=max(0.,abs(dot(p.xz,vec2(vent.y,-vent.x)))-vent.z*.77);
      vec3 gap=vec3(dot(p.xz,vent.xy)-curve,edge,max(p.y-vent.w,0.));
      float pulse=.84+.16*sin(lavaPhase((1.-u)*(vent.w-37.8),vent.w-37.8,fallSeconds));
      vec2 side=vec2(vent.y,-vent.x);
      vec2 target=vent.xy*curve+side*clamp(dot(p.xz,side),-vent.z*.5,vent.z*.5);
      vec3 ray=vec3(target.x,37.8+u*(vent.w-37.8),target.y)-p;
      float incidence=max(0.,dot(rockFace,ray)*inversesqrt(dot(ray,ray)+1.));
      light+=pulse*(.16+1.12*incidence)/(1.+dot(gap,gap)*.0019);
    }
    return light*vec3(1.54,.136,.006);
  }
`
export const regions=[
  ['Furnace Crown',0,summitZ,'South gate · lava chasm',0,-1495,0,summitZ],
  ['Ember Crossing',0,summitZ+118,'Basalt spine · inner crater',0,summitZ+134,0,summitZ],
  ['Cinder Ridge',-1456,-1885,'Western overlook',-1456,-1885,0,summitZ],
  ['Pine Sound',-2250,-312,'Forested ridges',-2250,-312,0,0],
  ['Sunset Bluffs',-1742,1729,'Wind farm · western slopes',-1742,1729,0,0],
  ['South Cape',104,2938,'Sea arch · southern headland',104,2938,104,3380],
  ['Salt Steps',saltX,saltZ,'Mineral pools · terraced highlands',saltX,saltZ,saltX+130,saltZ+130],
  ['Eastwatch',2821,-156,'Lookout tower · eastern coast',2821,-156,2782,-146],
  ['Ash Vale',valeX,valeZ,'Ash pass · eastern foothills',valeX,valeZ,0,summitZ]
]
// Shared grid in metres. Interpolate the same triangle visible underfoot.
const n=512,step=13,stride=n+1
let heights
export function outerHeight(x,z){
  if(!heights)return -2
  const u=x/step+n/2,v=z/step+n/2,i=Math.floor(u),j=Math.floor(v)
  if(i<0||j<0||i>=n||j>=n)return -2
  const a=u-i,b=v-j,k=i+j*stride
  if(a+b<=1)return heights[k]*(1-a-b)+heights[k+1]*a+heights[k+stride]*b
  return heights[k+stride+1]*(a+b-1)+heights[k+1]*(1-b)+heights[k+stride]*(1-a)
}
// Both the flyover and the chase camera sight the near rim. The
// shoulders rise several hundred metres in front of the lake centre.
const crownSites=[-260,-208,-156,156,208,260].map(x=>
  [x,summitZ+Math.sqrt(366**2-x*x)])
export function crownPitch(eye){
  let pitch=-Math.PI/2
  for(const [x,z] of crownSites){
    pitch=Math.max(pitch,Math.atan2(outerHeight(x,z)-eye.y,hypot(x-eye.x,z-eye.z)))
  }
  return pitch
}
// Signed distance outside the three open runs between the sound and
// the uplands. The tree line and rock shoulders use the same bends.
export function clearingMargin(x,z){
  const inland=-x-440
  const bend=9*sin(.032*inland)+4*cos(.073*inland+.037*z)
  const north=abs(z+89+.47*inland-bend)-(17+6*cos(.041*inland))
  const centre=abs(z+14+.09*inland+.66*bend)-(9+3*sin(.052*inland))
  const south=abs(z-63-.38*inland-bend)-(26+8*sin(.024*inland))
  return Math.min(north,centre,south)
}
function soundBluffs(x,z,inlet,r){
  if(x>=-406||x<=-729||abs(z)>=293||r<=inlet+5)return 0
  // Leave one full terrain cell beyond each trail edge before
  // raising the banks. This also keeps the waterline unchanged.
  const open=smooth(clearingMargin(x,z),15,52)*smooth(r-inlet,5,52)
  if(!open)return 0
  const inland=-x-440
  const fault=6*sin(.049*z+.021*x)+3*cos(.082*z-.041*x)
  // Short sea cliffs rise to sloping shelves. The gentler inland
  // ramps run out below the mountain gullies, with a second rib
  // showing through the saddle between the two lower promontories.
  function rib(depth,centre,width,lean,height,dip){
    const along=z-centre-lean*inland
    const across=inland-depth-.22*along-fault
    const shoulder=1-smooth(abs(along+.13*across),width*.29,width)
    const wall=smooth(across,-42,0)*(1-smooth(across,14,144))
    const roof=height+dip*along+1.9*sin(.093*along+.034*across)+.16*fault
    return shoulder*wall*max(0,roof)
  }
  const crest=max(rib(63,-173,91,-.24,21,-.064),
    rib(88,-51,62,-.27,32,.11),rib(49,25,48,.15,18,-.087),
    rib(141,31,71,.12,24,.053),rib(75,156,88,.19,26,-.091))
  return crest*open*(1-smooth(abs(z),236,293))*(1-smooth(inland,221,289))
}
// Wind cuts gaps through the inner banks. The shallows, walking
// surface and tree roots all sample these same ridges and coves.
function inletBank(x,z,r,inlet,ford){
  if(r<338||r>612||ford>=1)return 0
  const open=(1-ford)*smooth(r,338,383)*(1-smooth(r,534,612))
  // Keep the bridge approaches clear even where the feeder bends.
  const road=smooth(abs(x),43,91)*smooth(abs(x),.61*max(0,r-380),.61*max(0,r-380)+45)
  const fault=sin(x*.037+z*.051+1.24*sin(z*.024-x*.016))
  const reef=.55*sin(x*.016-z*.031)+.31*cos(x*.052+z*.013)+.14*fault
  const spur=smooth(reef,-.23,.69)
  const cut=r-inlet+17*reef+7*fault
  // Short, steep faces on the water side and a longer backslope.
  // A second, offset ridge emerges through gaps in the first.
  const brow=smooth(cut,-46,-6)*(1-smooth(cut,-3,63))
  const ridge=smooth(cut,-8,37)*(1-smooth(cut,40,120))
  const gravel=sin(x*.107+z*.068)*cos(z*.083-x*.046)
  const windward=brow*(1.9+10.7*spur+1.18*gravel)
  const leeward=ridge*(2.3+4.4*(1-spur)+1.55*fault)
  return open*road*(windward+leeward)
}
export const inletRadius=angle=>408+37*sin(angle*7)+17*sin(angle*21)
// A broken escarpment above the western sound. Each spur climbs
// gently from inland and drops sharply towards the water. Overlap
// the shoulders without adding their heights at the saddle.
function soundRidge(x,z,base){
  if(x<=-1530||x>=-686||abs(z)>=690)return 0
  const edge=smooth(x,-1530,-1370)*(1-smooth(x,-810,-686))*(1-smooth(abs(z),520,690))
  const fold=11*sin(z*.024+x*.009)+5*sin(z*.064-x*.018)
  let crest=0
  function spur(cx,cz,lean,width,rise){
    const along=z-cz
    const across=x-cx-lean*along-fold
    const flank=abs(across)/(across>0?146:346)
    const run=abs(along+.31*across)/width
    const shoulder=1-smooth(run,.035,1)
    const face=1-smooth(flank,.04,1)
    const peak=rise*face*shoulder
    const join=max(0,1-abs(peak-crest)/26)
    crest=max(crest,peak)+6.5*join*join*smooth(Math.min(peak,crest),0,13)
  }
  spur(-1140,-285,.29,295,91)
  spur(-1030,-82,-.38,215,146)
  spur(-1120,93,.21,192,87)
  spur(-966,314,-.53,281,119)
  // The hard beds above the sound break into tilted slabs. Intersect
  // three planes for each top so one side ends in a scarp while the
  // opposite side descends into the saddle. The same relief feeds
  // footing, road cuts and the distant terrain.
  function slab(cx,cz,lean,span,height,tilt){
    const u=z-cz,v=x-cx-lean*u-.52*fold
    const back=-v/162,front=v/64
    const ends=max(-u/span,(u+.28*v)/(.68*span))
    const roof=.91+tilt*u/span-.002*v
    return max(0,Math.min(roof,1.42-1.57*max(front,back),1.25-1.36*ends))*height
  }
  const caps=max(slab(-1134,-314,.28,134,48,-.41),
    slab(-1047,-118,-.42,94,83,.49),
    slab(-1035,-24,.24,69,46,-.32),
    slab(-1124,118,.37,106,65,-.56),
    slab(-988,284,-.57,165,54,.36))
  const cleft=abs(z+63-.33*(x+1030)+.46*fold)
  const notch=(1-smooth(cleft,4,36))*(1-smooth(abs(x+1010),38,142))
  crest+=caps-32*notch*smooth(crest,24,86)
  // Cut the exposed beds at a common elevation. Adding their heights
  // to the rolling watershed repeats every underlying peak at the rim.
  // The scarp faces the sea. The inland side has a long dip slope.
  function bed(cx,cz,lean,span,height,dip,north,south,peak,relief){
    const u=z-cz+.19*fold
    const v=x-cx-lean*u-.67*fold
    // Two intersecting ridges rise out of each bed. The leading edge
    // falls away faster than the long dip slope behind the peak.
    const along=u-peak+.32*v
    const cross=v+24+.24*along
    const summit=relief-abs(along)*.68-max(.83*cross,-.32*cross)
    const spur=.57*relief-abs(along+span*.73-.47*cross)*.59-.46*abs(cross-19)
    const crown=max(0,summit,spur)
    const roof=height+dip*u+.12*v+3.4*sin(.047*u+.021*v)+.14*fold+crown
    const wall=height+Math.min(54-1.63*v,71+.61*v)+.65*crown
    const ends=height+Math.min(north*(span+u),south*(span-u))
    return Math.min(roof,wall,ends)
  }
  const skyline=max(
    bed(-1140,-347,.25,117,185,-.19,.76,1.27,19,51),
    bed(-1044,-139,-.29,76,237,.33,1.24,2.4,28,63),
    bed(-1088,112,.14,132,212,-.23,1.92,.64,-43,78),
    bed(-975,333,-.42,83,164,.09,.76,1.42,6,39))
  const split=abs(z+43-.37*(x+1040)+.26*fold)
  const pass=(1-smooth(split,6,54))*(1-smooth(abs(x+1040),62,194))
  const ledge=skyline-51*pass
  // Join the broken foothills below the cap. Keep the pass above
  // the local watershed and carry the same surface into road grading.
  const upper=smooth(crest,29,111)
  const cap=ledge-base
  const relief=cap>52?cap:52*Math.exp((cap-52)/52)
  crest=T.MathUtils.lerp(crest,relief,upper)
  // Carry fluted gullies down the water-facing scarps. Vary their
  // depth along the slope and keep a continuous shoulder at the top.
  const gully=abs(sin(.039*z+.012*x+.55*sin(.019*x-.031*z)))
  const cut=(1-smooth(gully,.04,.74))*smooth(crest,9,47)*(1-smooth(crest,130,220))
  const fluting=abs(sin(.067*z-.021*x+.028*fold))
  const chimney=(1-smooth(fluting,.06,.71))*smooth(crest,62,132)*smooth(x,-1170,-995)
  // Where the blended surface meets the rock bed, keep the full
  // channel depth. Fade it out on the lower slopes below the bed.
  const exposed=upper*smooth(base+crest-ledge,-62,-6)
  const gullies=(18+11*smooth(crest,40,120))*cut+16*chimney
  return edge*max(0,crest-gullies*(.19+.81*exposed))
}
// At radius 39 the Tidy Mountain shell rises above 32 m even at the
// lowest gully. Allow for both vertices of a terrain cell on either
// side of the road cut. Keep the entire southern opening in view.
export function behindRim(eye,box){
  const u=eye.x-ridgeX,v=eye.z-ridgeZ
  if(eye.y>=32||eye.y<3||u*u+v*v>31*31)return false
  const dx=max(0,box.min.x-eye.x,eye.x-box.max.x)
  const dz=max(0,box.min.z-eye.z,eye.z-box.max.z)
  const south=box.max.z-eye.z
  if(south>0&&dx*(34-v)<=south*(16+abs(u)))return false
  // The longest possible ray to the rim is 39 + 31 metres. Compare
  // the top of the box at its nearest distance, keeping nearby tiles
  // for sunlight and shadow even if they are below the sightline.
  const distance=hypot(dx,dz)
  return distance>210&&(box.max.y-eye.y)*70<(32-eye.y)*distance
}
function ridge(x,z,uncut=false){
  const r=hypot(x,z)
  if(r<260||r>3318)return -4
  const angle=Math.atan2(x,z)
  const sweep=sin(.003*x+sin(.007*z))*cos(.0043*z)
  const spur=sin(.016*x+.008*z),seam=cos(.026*z-.018*x)
  const rise=sweep+.27*spur+.11*seam
  const folds=sin(.034*x+.021*z)*cos(.023*z)+.51*sin(.057*z-.065*x)
  // Carry the long watershed across several 13 m samples. A sharp
  // absolute-value crest loses height whenever it falls between rows,
  // leaving a string of triangular nicks against the sky.
  const faultLine=.0028*x+.0017*z+.87*sweep+.15*spur+.036*seam
  const offset=abs(sin(faultLine))
  const along=.0076*z-.0046*x+.69*sweep
  const saddle=cos(along)
  const width=.19+.055*saddle
  const shoulder=offset<width?(width+offset*offset/width)*.5:offset
  const spine=1-shoulder
  // Broad high points alternate with lower passes. Keep the smaller
  // broken rock on the flanks, away from the crown of the watershed.
  const mass=185+39*saddle+15*cos(.011*x+.005*z-1.6*sweep)
  const plateau=18+63*(.96+rise)+mass*spine**3+(2+4*smooth(offset,.06,.29))*folds
  const shore=3155+51*cos(angle*8)+23*cos(angle*25)
  const inlet=inletRadius(angle)
  const ford=1-smooth(abs(sin(angle*5)),.055,.17)
  // Split the broad faces below the crest into tributaries. The
  // secondary cuts join the main gullies as the slope levels out.
  const flank=smooth(offset,.048,.22)*(1-smooth(offset,.48,.85))*smooth(plateau,52,161)
  let erosion=0
  if(flank>0){
    const channel=along*2.52+.72*spur+.34*sin(7*faultLine+along)
    const fork=abs(sin(channel))
    const branch=abs(sin(channel+(1-smooth(offset,.18,.52))*(.96+.31*seam)))
    const gorge=1-smooth(fork,.045,.71)
    const feeder=(1-smooth(branch,.03,.48))*(1-smooth(offset,.31,.52))
    erosion=flank*(24+8*seam+6*spur)*max(gorge,.63*feeder)
  }
  const base=2+max(0,plateau-erosion)*smooth(r,inlet,1280)*(1-smooth(r,2510,shore))
  const land=base+soundRidge(x,z,base)+soundBluffs(x,z,inlet,r)
  const shelf=T.MathUtils.lerp(-.28+1.12*ford,land,smooth(r,inlet-54,inlet))+inletBank(x,z,r,inlet,ford)
  const outer=valleyFloor(x,z,T.MathUtils.lerp(-3,shelf,smooth(r,260,295))-7*smooth(r,shore,shore+82))
  const v=z-summitZ,d=hypot(x,v)
  if(d>=936)return outer
  const a=Math.atan2(x,v)
  const fissure=abs(sin(a*23+sin(a*9)+.004*d))
  const crown=366+23*sin(5*a)+17*cos(11*a)
  const wall=550+72*sin(7*a)+44*cos(13*a)+39*fissure+12*folds
  // Follow the same winding faults as the incandescent seams below.
  // Leave the cataract lips and the floor of the chamber untouched.
  const fault=abs(sin(17*a+1.6*sin(6*a)+.011*d))
  const run=smooth(d,314,378)*(1-smooth(d,586,765))
  const scour=(1-smooth(fault,.035,.68))*(18+22*cos(5*a+.006*d)**2)
  // Isolated remnants of the old rim rise above the softer shoulders.
  // Sample the mantle over the south gate from this profile too.
  const crest=1-smooth(abs(d-crown),8,71)
  const stack=max(0,cos(14*a+.57*sin(9*a)+.009*(d-crown)))
  const tooth=crest*stack**3*(38+81*sin(4*a+.77)**4)*smooth(d,317,352)
  const cone=wall*smooth(d,190,crown)*Math.pow(1-smooth(d,crown,936),1.32)+tooth-run*scour
  if(uncut)return 9+cone
  const gate=v>0?1-smooth(abs(x),39,134):0
  // The cut peaks at the second grid column on either side. Its
  // molten surface meets the inner bank beyond the walkable lane.
  const trough=abs(x)===2*step&&!atCrossing(Math.sign(x),v,.1)?
    smooth(v,260,286)*(1-smooth(v,624,650)):0
  const ramp=121-93*smooth(v,271,773)-1.35*trough
  const wallHeight=d<390?spillway(x,v,9+cone):9+cone
  const mouth=T.MathUtils.lerp(wallHeight,ramp,gate*smooth(v,175,235))
  return T.MathUtils.lerp(mouth,outer,smooth(d,746,936))
}
const ledge=a=>32*shelfRadius(a)/8.67
export function causewayHeight(x,z){
  const v=z-summitZ
  if(v< -42||v>260||abs(x)>42)return null
  if(v<=42&&hypot(x,v)<=ledge(Math.atan2(x,v)))return furnaceFloor.height(x,v)
  if(v>=30&&abs(x)<=6)return 121.03
  return null
}
export function inLake(x,z){
  return abs(x)<230&&abs(z-summitZ)<230&&causewayHeight(x,z)==null&&outerHeight(x,z)<44
}
// The molten strip is partly buried in the terrain. Test the edge of
// the footprint closest to the trough against the same visible triangles.
export function inRampFlow(x,z,pad){
  const v=z-summitZ
  if(v<rampChannel.first*step-pad||v>rampChannel.last*step+pad)return false
  const gap=abs(x)-rampChannel.centre
  if(abs(gap)>rampChannel.half+pad)return false
  const edge=x-T.MathUtils.clamp(gap,-pad,pad)*Math.sign(x)
  // The flow emerges from beneath the ground at both ends.
  const middle=(rampChannel.first+rampChannel.last)*step*.5
  const sample=z+Math.sign(middle-v)*pad
  return outerHeight(edge,z)<=outerHeight(0,z)-rampChannel.drop||
    outerHeight(edge,sample)<=outerHeight(0,sample)-rampChannel.drop
}
// A route includes its two dry tongues and the outer bank between
// them. Treat each half of a tongue as part of the nearer bank.
function outerRoute(x,v){
  if(abs(x)<rampChannel.centre||abs(x)>42)return null
  return bankRoutes.find(([s,a,b])=>x*s>0&&v>=a-10&&v<=b+10)
}
function bankAim(route,x,v,tx,tz,outward,escaping){
  const [side,a,b]=route
  const near=outward?19:34,far=outward?34:19
  // Compare the entire detour. Once on a tongue, finish crossing
  // there even if the opponent moves past the midpoint of the path.
  const distance=z=>hypot(side*x-near,v-z)+hypot(side*tx-far,tz-z)
  const onTongue=side*x>21&&side*x<31&&Math.min(abs(v-a),abs(v-b))<7
  const end=onTongue?(abs(v-a)<abs(v-b)?a:b):
    escaping||distance(b)<distance(a)?b:a
  const aligned=abs(v-end)<2.5
  const lane=aligned||onTongue?far:near
  return [side*lane,end]
}
// The shelf is wider than the bridge, and the tunnel widens again
// beyond its foot. Keep the opponent's actual lateral position whenever
// the line of approach fits through both ends of the narrow span.
export function crossingWalk(walk,from,target,escaping){
  const x=from.x,v=from.z-summitZ
  if(v< -42||v>650||abs(x)>42)return
  const u=target.z-summitZ
  const here=outerRoute(x,v),there=escaping?null:outerRoute(target.x,u)
  // Follow the bank when both fighters share it. A straight line
  // between the two inner corners can cut through the molten strip.
  if(here&&here===there){
    const side=here[0]
    if(abs(u-v)>6&&abs(x)<32)walk.set(side*34-x,0,0)
    else if(abs(u-v)>6&&abs(target.x)<32)walk.set(side*34-x,0,u-v)
    else walk.set(target.x-x,0,u-v)
    return
  }
  if(here){
    const [exit,z]=bankAim(here,x,v,target.x,u,false,escaping)
    walk.set(exit-x,0,z-v)
    return
  }
  const onStone=causewayHeight(x,from.z)!==null
  const inGate=v>=235&&abs(x)<rampChannel.centre
  if(!onStone&&!inGate)return
  const chase=!escaping&&(causewayHeight(target.x,target.z)!==null||
    u>=235&&u<=650&&abs(target.x)<rampChannel.centre)
  const aim=there?bankAim(there,x,v,target.x,u,true,false):null
  let tx=aim?aim[0]:chase?target.x:0
  const tz=aim?aim[1]:chase?u:668
  // Step off the inner lip before turning along the channel. The
  // same rule in reverse keeps the pursuit dry on the final approach.
  if(abs(x)>21&&abs(tz-v)>5){
    walk.set(Math.sign(x)*19-x,0,0)
    return
  }
  if(!there&&abs(tx)>21&&abs(tz-v)>5)tx=Math.sign(tx)*19
  const dx=tx-x,dz=tz-v
  // Pass through the near mouth first. Aim a little beyond each
  // opening so the approach never stalls exactly on its boundary.
  const inward=dz<0
  for(let i=0;i<2;i++){
    const gate=(inward?1-i:i)===0?30:235
    const narrowFrom=gate===30?v>gate:v<gate
    const narrowTo=gate===30?tz>gate:tz<gate
    if(narrowFrom===narrowTo)continue
    const crossing=x+dx*(gate-v)/dz
    if(abs(crossing)<=5.45)continue
    const aim=T.MathUtils.clamp(tx,-3.6,3.6)
    const lead=narrowFrom?3:1
    walk.set(aim-x,0,gate-v+(inward?-lead:lead))
    return
  }
  // A chord between two protrusions of the broken rim may cross a
  // notch. Cut inside the rim until the straight pursuit clears it.
  if(v<30&&tz<30&&max(hypot(x,v),hypot(tx,tz))>29){
    for(let i=1;i<8;i++){
      if(causewayHeight(x+dx*i/8,from.z+dz*i/8)===null){
        walk.set(-x,0,-v)
        return
      }
    }
  }
  walk.set(dx,0,dz)
}
// Keep distant crowns and their supporting slopes in the same air.
export const mountainAir=`
  float travel=length(hillside-cameraPosition);
  float above=smoothstep(0.,172.,hillside.y+airLift);
  float atlasView=smoothstep(720.,2450.,cameraPosition.y);
  float optical=travel*mix(.00116,.00059,above)*mix(1.,.026,atlasView);
  float waterMist=exp(-max(0.,hillside.y)*.048)*(1.-atlasView);
  optical+=waterMist*smoothstep(24.,480.,travel)*.61;
  float air=1.-exp(-optical);
  vec3 mist=mix(vec3(.172,.273,.333),vec3(.385,.519,.596),smoothstep(230.,2500.,travel));
  mist+=waterMist*vec3(.086,.08,.063);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,air);
`
export function highlands(scene,stone,grass,low,sand,runup,asphalt){
  const cape=capeRocks(scene,stone,low)
  heights=new Float32Array(stride*stride)
  const terrain=new T.PlaneGeometry(n*step,n*step,n,n).rotateX(-Math.PI/2)
  const clock={value:0},tiles=[]
  const p=terrain.attributes.position,uv=terrain.attributes.uv
  const shelterMap=new T.BufferAttribute(new Float32Array(p.count),1)
  terrain.setAttribute('pineCover',shelterMap)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    heights[i]=ridge(x,z)
    p.setY(i,heights[i]);uv.setXY(i,x/9,-z/9)
  }
  gradeRoads(terrain,heights,step,n,outerHeight)
  gradeSalt(terrain,heights,step,n)
  // The broad offshore shelf overlaps the finer quay seabed. Dredge
  // both the rendered surface and its collision samples past the tug.
  for(let row=20;row<=29;row++)for(let col=5;col<=11;col++){
    const i=(n/2+row)*stride+n/2+col
    const z=row*step
    const centre=104+8*sin((z-260)*.033)
    const fade=max(smooth(abs(col*step-centre),15,39),smooth(z,338,377))
    heights[i]=T.MathUtils.lerp(Math.min(heights[i],-2.42),heights[i],fade)
    p.setY(i,heights[i])
  }
  // Keep the tidal channel open beneath both arches and flatten the exits.
  for(const side of [-1,1])for(let row=20;row<=28;row++)for(let col=-3;col<=3;col++){
    const i=(n/2+side*row)*stride+n/2+col
    const r=row*step,x=Math.abs(col)*step
    const bed=-3+3.84*smooth(r,284,312)
    const fade=Math.max(smooth(x,13,39),smooth(r,340,364))
    heights[i]=T.MathUtils.lerp(bed,heights[i],fade)
    p.setY(i,heights[i])
  }
  terrain.computeVertexNormals()
  // Estimate how much sky the opposite banks hide at 39 and 91 m.
  // Pair the samples so a planar incline stays fully exposed. Bake
  // after road grading so cuttings and ravines share the same light.
  const recess=new Uint8Array(p.count)
  for(let row=7;row<=n-7;row++)for(let col=7;col<=n-7;col++){
    const k=row*stride+col,y=heights[k]
    if(y<18)continue
    const dz=row*step-n*step/2-summitZ,dx=col*step-n*step/2
    const exposure=smooth(dx*dx+dz*dz,936**2,1092**2)
    if(!exposure)continue
    const near=max(0,heights[k-3]+heights[k+3]-2*y)+
      max(0,heights[k-3*stride]+heights[k+3*stride]-2*y)
    const far=max(0,heights[k-7]+heights[k+7]-2*y)+
      max(0,heights[k-7*stride]+heights[k+7*stride]-2*y)
    recess[k]=Math.round(255*exposure*smooth(y,18,57)*smooth(near/78+far/182,.024,.95))
  }
  terrain.setAttribute('recess',new T.BufferAttribute(recess,1,true))
  // Follow the sun back over the ridge once, including the rock above
  // the tunnel. Keep the road surface in the collision height field.
  // At each westward grid crossing the ray lies exactly on a mesh edge.
  const peakRow=n/2+summitZ/step
  const skyline=heights.slice()
  for(let row=peakRow+21;row<=peakRow+47;row++)for(let col=-11;col<=11;col++){
    const at=row*stride+n/2+col,x=col*step,z=(row-n/2)*step
    const shoulder=1-smooth(abs(x)/145,.47,1)
    const top=max(210,ridge(x,z,true))
    skyline[at]=max(heights[at],T.MathUtils.lerp(heights[at]-18,top,shoulder))
  }
  const rays=[]
  for(let i=1;i<=44;i++){
    const north=i*.44/.52,row=Math.floor(north)
    rays.push({offset:i+row*stride,blend:north-row,rise:i*step*.87/.52})
  }
  function ridgeShadow(geometry){
    const sites=geometry.attributes.position
    const shade=new Uint8Array(sites.count)
    if(geometry===terrain){
      // Sweep from the sunlit corner. At the previous column the ray
      // crosses between two rows. Carry the upper envelope of terrain
      // and shadow so a cliff can shade a road several cells below it.
      // Only the last row is needed, including its northwest corner.
      const horizon=skyline.slice(0,stride)
      const north=.44/.52,rise=step*.87/.52
      for(let row=1;row<=n;row++){
        const start=row*stride
        let northwest=horizon[0]
        horizon[0]=skyline[start]
        for(let col=1;col<=n;col++){
          const k=start+col
          const limit=T.MathUtils.lerp(horizon[col-1],northwest,north)-rise
          northwest=horizon[col]
          horizon[col]=max(skyline[k],limit)
          if(heights[k]>=0&&limit>heights[k])
            shade[k]=Math.round(255*smooth(limit-heights[k],0,step*.63))
        }
      }
    }
    for(let i=0;i<sites.count;i++){
      const x=sites.getX(i),z=sites.getZ(i),y=sites.getY(i)
      if(y<0||abs(x)>1140||abs(z-summitZ)>1140)continue
      const col=Math.round(x/step)+n/2,row=Math.round(z/step)+n/2
      const at=row*stride+col
      let blocked=0
      for(const ray of rays){
        if(y+ray.rise>920)break
        const k=at-ray.offset
        if(k<stride)break
        const elevation=T.MathUtils.lerp(skyline[k],skyline[k-stride],ray.blend)
        const clearance=elevation-y-ray.rise
        blocked=max(blocked,clearance/(5+.032*ray.rise))
        if(blocked>=1)break
      }
      const taper=1-smooth(max(abs(x),abs(z-summitZ)),990,1140)
      // Retain full ray samples across the vault and blend back to
      // the island horizon outside the volcanic foothills.
      shade[i]=Math.round(T.MathUtils.lerp(shade[i],255*smooth(blocked,0,1),taper))
    }
    geometry.setAttribute('ridgeCover',new T.BufferAttribute(shade,1,true))
  }
  ridgeShadow(terrain)
  // Share the collision lattice directly with the sea. Fetch the
  // three corners of the visible triangle, including at the tidal flats.
  const seabed=new T.DataTexture(heights,stride,stride,T.RedFormat,T.FloatType)
  seabed.minFilter=seabed.magFilter=T.NearestFilter
  seabed.needsUpdate=true
  const tide={value:0}
  // Follow ten rising sections of the ash column. Project their
  // centres along the key light onto a common horizontal plane.
  const shadows=Array.from({length:10},()=>new T.Vector4())
  function ashShadow(time){
    for(let i=0;i<shadows.length;i++){
      const u=(i/shadows.length+time*.028)%1
      const cap=smooth(u,.43,.88)
      const y=146+u*1110-cap*95
      const x=u*u*510+18*sin(y*.014+time*.17)
      const z=summitZ-43+u*u*89+18*sin(y*.014+time*.17+1.4)
      shadows[i].set(x+y*.52/.87,z+y*.44/.87,y,u)
    }
  }
  const ground=stone.clone()
  // Project each crown once into a single-channel sun-space texture.
  // The detailed moving shadow camera takes over near the fighter.
  const shadeSize=low?1024:2048
  const shadeData=new Uint8Array(shadeSize*shadeSize)
  const pineShade=new T.DataTexture(shadeData,shadeSize,shadeSize,T.RedFormat)
  pineShade.magFilter=T.LinearFilter
  pineShade.minFilter=T.LinearMipmapLinearFilter
  pineShade.generateMipmaps=true
  pineShade.needsUpdate=true
  ground.onBeforeCompile=s=>{
    s.uniforms.pineShade={value:pineShade}
    s.uniforms.ashSections={value:shadows}
    s.uniforms.sward={value:grass}
    s.uniforms.roadSurface={value:asphalt}
    s.uniforms.strandSand={value:sand}
    s.uniforms.tide=tide
    s.uniforms.fallSeconds=tide
    s.uniforms.furnaceTime=clock
    s.uniforms.outlets={value:outlets}
    s.fragmentShader=runup+recedingSurf+'uniform sampler2D strandSand;uniform float tide;\n'+spillLight+s.fragmentShader
    s.vertexShader='attribute float pineCover;varying float forest;attribute vec4 roadCoord;varying vec4 carriageway;varying vec3 hillside,faceUp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      forest=pineCover;
      hillside=position;faceUp=normal;carriageway=roadCoord;
    `)
    s.vertexShader=`
      attribute float recess;
      attribute float ridgeCover;
      varying float rimShadow;
      varying float bankShade;
      uniform vec4 ashSections[10];
      varying float ashCover;
    `+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      bankShade=recess;
      rimShadow=ridgeCover;
      ashCover=0.;
      vec2 sundial=hillside.xz+hillside.y*vec2(.52,.44)/.87;
      if(sundial.x> -400.&&sundial.x<1700.&&abs(sundial.y+1760.)<880.){
        for(int i=0;i<10;i++){
          vec4 billow=ashSections[i];
          float age=billow.w;
          float width=112.+112.*age+141.*smoothstep(.43,.88,age);
          vec2 offset=(sundial-billow.xy)/width;
          float density=smoothstep(.04,.31,age)*(1.-smoothstep(.66,1.,age));
          float above=smoothstep(0.,width,billow.z-hillside.y);
          ashCover+=above*density*pow(max(0.,1.-dot(offset,offset)),2.);
        }
      }
    `)
    s.fragmentShader='uniform sampler2D pineShade;varying float forest,ashCover,bankShade,rimShadow;\n'+s.fragmentShader
    s.fragmentShader=laneFinish+vaultShade+'varying vec4 carriageway;uniform sampler2D roadSurface;\n'+s.fragmentShader
    s.fragmentShader='varying vec3 hillside,faceUp;uniform sampler2D sward;uniform float furnaceTime;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 m=hillside.xz;
      float d=length(m-vec2(0.,-2028.));
      vec3 w=pow(abs(normalize(faceUp)),vec3(3.));
      w/=max(.001,w.x+w.y+w.z);
      vec3 bed=texture2D(map,hillside.zy*.103).rgb*w.x+texture2D(map,m*.103).rgb*w.y+texture2D(map,hillside.xy*.103).rgb*w.z;
      vec3 coarse=texture2D(map,m*.0061).rgb;
      vec3 fine=texture2D(sward,m*.166+coarse.rg*.086).rgb;
      float ash=1.-smoothstep(530.,990.,d+84.*coarse.r);
      float meadow=smoothstep(.71,.96,faceUp.y+.19*(coarse.g-.3))*(1.-ash);
      float frost=smoothstep(212.,302.,hillside.y+coarse.g*68.)*(1.-ash)*w.y;
      vec3 turf=mix(vec3(.48,.75,.39),vec3(.99,.74,.38),smoothstep(.05,.46,coarse.g+.13*sin(m.x*.012)));
      vec3 base=mix(bed*(.73+coarse*1.14),fine*turf,meadow);
      // Shade collects under groups of trees. Leave breaks in the
      // canopy and let the road, shoreline and snow cover this layer.
      float understory=smoothstep(.04,1.34,forest*(.78+.68*coarse.r+.39*fine.g));
      base*=mix(vec3(1.),vec3(.56,.64,.53),understory);
      vec2 crownUV=(m+hillside.y*vec2(.52,.44)/.87)/${(n*step).toFixed(1)}+.5;
      float crownShadow=texture2D(pineShade,crownUV).r;
      crownShadow*=smoothstep(10.,28.,length(cameraPosition-hillside))*smoothstep(-.05,.27,faceUp.y);
      // Expose the bedding on scoured faces between the beach and
      // the treeline. Keep the low shore available for tidal foam.
      float inletRange=length(m);
      float bedding=hillside.y*.63+dot(m,vec2(.043,-.021))+.41*coarse.g+.13*bed.g;
      float bedPixel=clamp(fwidth(bedding),.016,.46);
      if(inletRange>330.&&inletRange<615.&&hillside.y<23.){
        float bank=smoothstep(330.,385.,inletRange)*(1.-smoothstep(530.,615.,inletRange));
        float shelfTilt=length(faceUp.xz)+.21*coarse.r+.09*bed.g;
        float face=bank*smoothstep(.15,.38,shelfTilt)*smoothstep(.64,2.4,hillside.y);
        float seam=abs(fract(bedding)-.5);
        float seamShade=(1.-smoothstep(.027,.073+bedPixel,seam))*(1.-smoothstep(.12,.46,bedPixel));
        vec3 ledge=bed*mix(vec3(.71,.64,.53),vec3(1.34,1.15,.88),coarse.r);
        ledge*=1.-.44*seamShade;
        base=mix(base,ledge,face);
      }
      // The ground-scale rock resolves to its average across the
      // sound. Project the cliff face again in vertical sections so
      // that ledges keep their height on almost vertical slopes.
      float rockLift=hillside.y+dot(m,vec2(.085,-.037))
        +8.5*sin(.009*m.x+.012*m.y)+3.6*sin(.026*m.y-.017*m.x);
      vec2 sideWeights=abs(faceUp.xz);
      sideWeights*=sideWeights;
      float sideMix=sideWeights.x/max(.0001,sideWeights.x+sideWeights.y);
      vec3 cliffX=texture2D(map,vec2(m.y*.0037,rockLift*.0078)).rgb;
      vec3 cliffZ=texture2D(map,vec2(m.x*.0043,rockLift*.0078)+vec2(.36,.14)).rgb;
      vec3 outcrop=mix(cliffZ,cliffX,sideMix);
      float rockValue=dot(outcrop,vec3(.25,.62,.13));
      // Beds pinch out and change thickness at a fold. Keep the
      // discontinuities on the rock even when viewed across the bay.
      float foldPhase=.012*m.x+.017*m.y+rockLift*.016;
      float stratum=rockLift*.037+.62*rockValue+.26*coarse.r+
        .43*sin(foldPhase)+.19*sin(.047*m.y-.021*m.x+rockLift*.033);
      float rockPixel=fwidth(stratum);
      float rockSplit=abs(fract(stratum)-.5);
      float fissureShade=(1.-smoothstep(.018,.064+rockPixel,rockSplit))*
        (1.-smoothstep(.09,.32,rockPixel));
      // Some seams run into solid rock. Vary their length along
      // the face instead of wrapping every bed around the summit.
      float seamEnd=sin(.028*m.y-.022*m.x+1.79*stratum)+
        .56*sin(.057*m.x+.044*m.y-.43*stratum);
      fissureShade*=mix(.12,1.,smoothstep(-.85,.37,seamEnd));
      float lowBluff=smoothstep(406.,469.,-m.x)*(1.-smoothstep(636.,729.,-m.x))*
        (1.-smoothstep(236.,293.,abs(m.y)))*smoothstep(5.,17.,hillside.y);
      float cliffMask=max(lowBluff,smoothstep(29.,81.,hillside.y))*smoothstep(920.,1130.,d)*
        smoothstep(.23,.71,length(faceUp.xz)+.26*(rockValue-.18)+.14*bankShade);
      cliffMask*=1.-.84*understory;
      vec3 mineral=mix(vec3(.69,.75,.81),vec3(1.35,1.12,.84),
        smoothstep(.08,.38,rockValue+.23*coarse.g));
      vec3 bluff=mix(bed,outcrop,.68)*mineral*(.86+.92*coarse.r);
      float exposedBed=smoothstep(.04,.31,rockValue+.12*sin(2.1*foldPhase));
      base=mix(base,bluff*(1.-(.11+.42*exposedBed)*fissureShade),cliffMask);
      base=mix(base,vec3(.63,.69,.74)*(.64+bed),frost);
      base=mix(base,bed*vec3(.38,.31,.32)*(.64+coarse*1.6),ash);
      ${fallout}
      // The mountain skin also covers the vault. Confine the approach
      // to the ramp elevation so the trail cannot run over the summit.
      float station=m.y+2028.;
      float grade=121.-93.*smoothstep(271.,773.,station);
      float floorMask=1.-smoothstep(2.,7.,abs(hillside.y-grade));
      float gate=floorMask*smoothstep(227.,255.,station)*(1.-smoothstep(686.,727.,station));
      gate*=1.-smoothstep(5.3,7.8,abs(m.x)+1.4*coarse.r+.41*sin(.12*m.y));
      float pathOffset=abs(m.x);
      if(floorMask>.001&&abs(m.x)<40.&&station>330.&&station<580.){
        vec2 distances=routeDistance(vec2(m.x,station));
        float spur=max(distances.x,abs(m.x)-35.);
        float offset=min(spur,distances.y);
        float wear=offset+coarse.g+.24*sin(.87*m.x+.23*station);
        gate=max(gate,floorMask*(1.-smoothstep(2.45,3.8,wear)));
        pathOffset=min(pathOffset,offset*1.73);
      }
      float worn=0.;
      vec2 pathDx=dFdx(m),pathDy=dFdy(m);
      float pavingPixel=max(.001,length(abs(pathDx)+abs(pathDy)));
      ${saltMaterial}
      if(gate>.001){
        // Remnants of the old crossing. Offset courses and let broken
        // shoulders disappear into ash before they reach the asphalt.
        vec2 deck=m+vec2(.074*bed.g,.068*bed.r)+.023*sin(m.yx*6.);
        float row=floor(deck.y/1.82);
        float pitch=2.24+.38*sin(row*7.9);
        float along=deck.x/pitch+.5*mod(row,2.)+.18*sin(row*2.7);
        vec2 joints=abs(fract(vec2(along,deck.y/1.82)+.5)-.5)*vec2(pitch,1.82);
        float seam=min(joints.x,joints.y);
        float chip=1.-smoothstep(.01,.058+pavingPixel*.61,seam);
        float bevel=1.-smoothstep(.04,.13+pavingPixel*.61,seam);
        float tile=sin(23.73*floor(along)+16.36*row);
        float scour=pathOffset+1.53*coarse.g+bed.r*.71+.47*sin(station*.17);
        float intact=(1.-smoothstep(3.1,6.6,scour))*(1.-smoothstep(.085,.51,pavingPixel));
        float gravel=textureGrad(map,m*.87,pathDx*.87,pathDy*.87).g;
        worn=gate*intact*(1.-bevel);
        vec3 slab=bed*vec3(.94,.78,.69)*(.84+.19*tile+.55*gravel);
        slab*=1.-.56*chip-.21*bevel;
        base=mix(base,mix(bed*vec3(.76,.55,.42),slab,intact),gate);
      }
      float wet=0.;
      float pixel=clamp(fwidth(hillside.y),.004,.095);
      if(hillside.y<4.){
        vec3 grain=texture2D(strandSand,m*.22+.035*coarse.rg).rgb;
        float strand=hillside.y+.58*(coarse.r-.25)+.14*(grain.g-.38);
        float sandbank=(1.-smoothstep(.76,3.54,strand))*smoothstep(.74,.97,faceUp.y);
        base=mix(base,grain*(.77+.67*bed.r),sandbank);
        float reach=swashHeight(m,tide);
        float line=hillside.y-reach+.047*(grain.r-.34)+.031*(bed.r-.18);
        float damp=1.-smoothstep(.16,.76,strand);
        wet=1.-smoothstep(.012,.22,line);
        base*=mix(vec3(1.),vec3(.42,.53,.58),damp);
        float wash=1.-smoothstep(-pixel,pixel,line);
        float foam=1.-smoothstep(.005,.021+pixel,abs(line));
        float bubbles=smoothstep(.22,.62,grain.g+.47*bed.g);
        if(line<.39&&sandbank>.01){
          vec2 drain=drainedFilm(m,tide,line,reach,pixel,grain.g+.47*bed.g)*sandbank;
          wet=max(wet,drain.x);
          base*=mix(vec3(1.),vec3(.62,.78,.85),drain.x);
          base=mix(base,vec3(.69,.85,.82),.46*drain.y);
          foam*=mix(.48,1.,smoothstep(.012,.078,reach));
        }
        base=mix(base,vec3(.072,.245,.21),.61*wash);
        base=mix(base,vec3(.78,.93,.91),foam*(.32+.58*bubbles));
      }
      float loopWidth=carriageway.y<0.?128.:abs(carriageway.x);
      float feeder=carriageway.w<0.?128.:abs(carriageway.z);
      float lateral=min(loopWidth,feeder);
      cliffMask*=smoothstep(8.,16.,lateral)*(1.-frost)*(1.-brineFilm);
      float footprint=clamp(pavingPixel,.015,4.);
      if(lateral<13.){
        float travel=loopWidth<feeder?carriageway.y:carriageway.w;
        vec3 tar=texture2D(roadSurface,m*.125).rgb;
        float grit=texture2D(roadSurface,m*.89).r;
        float ragged=lateral+.62*(bed.g-.18)+.21*grit;
        float shoulder=1.-smoothstep(5.2,8.4,ragged+1.6*coarse.r);
        float paved=1.-smoothstep(4.23-.45*footprint,4.52+.45*footprint,ragged);
        vec3 lane=finishAsphalt(tar,grit,lateral,travel,footprint,smoothstep(4.6,6.7,max(loopWidth,feeder)));
        base=mix(base,bed*vec3(.74,.61,.49),shoulder);
        base=mix(base,lane,paved);
      }
      float shelter=underArch(hillside+vec3(0.,0.,2028.));
      diffuseColor.rgb=base*mix(vec3(1.),vec3(.31,.26,.29),shelter);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.29,wet);
      roughnessFactor=mix(roughnessFactor,.57,worn);
      roughnessFactor=mix(roughnessFactor,.156,brineFilm);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Vary the lighting across the same beds as the colour pass.
      // Use a surface gradient in metres so the two projections meet
      // without flipping the relief as the camera circles the ridge.
      float ledgeHeight=3.4*rockValue-.53*fissureShade;
      vec3 cliffDx=dFdx(hillside),cliffDy=dFdy(hillside);
      vec3 cliffUp=faceUp*inversesqrt(max(.000001,dot(faceUp,faceUp)));
      vec3 acrossX=cross(cliffDy,cliffUp),acrossY=cross(cliffUp,cliffDx);
      float projectedArea=dot(cliffDx,acrossX);
      vec3 relief=(acrossX*dFdx(ledgeHeight)+acrossY*dFdy(ledgeHeight))*
        sign(projectedArea)/max(.000001,abs(projectedArea));
      float cliffStrength=cliffMask*(1.-smoothstep(6.,21.,pavingPixel));
      normal=normalize(normal-mat3(viewMatrix)*relief*(cliffStrength/(1.+1.65*length(relief))));
      if(brineFilm>.001){
        float rippleFade=1.-smoothstep(.08,.51,pavingPixel);
        float washA=sin(dot(m,vec2(4.3,1.9))-tide*2.7+.6*sin(m.y*.53));
        float washB=sin(dot(m,vec2(-1.7,6.1))-tide*1.92);
        vec3 poolNormal=normalize(vec3(.021*washA*rippleFade,1.,.017*washB*rippleFade));
        normal=normalize(mix(normal,mat3(viewMatrix)*poolNormal,brineFilm));
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float lit=(1.-smoothstep(182.,392.,d))*(1.-smoothstep(55.,290.,hillside.y));
      totalEmissiveRadiance+=shelter*vec3(.082,.012,.002)*(.29+bed.r);
      vec3 rockFace=normal*mat3(viewMatrix);
      totalEmissiveRadiance+=lit*vec3(.62,.061,.003)*(.16+bed.r)*(.68-.48*rockFace.y);
      if(d<375.)totalEmissiveRadiance+=reflectedFire(hillside+vec3(0.,0.,2028.),rockFace)*(.32+bed.r);
      if(abs(m.x)<64.)totalEmissiveRadiance+=bankLight(hillside+vec3(0.,0.,2028.),furnaceTime)*(.34+bed.r);
      if(d<840.&&hillside.y>68.){
        float az=atan(m.x,m.y+2028.);
        float faultPhase=17.*az+1.6*sin(6.*az)+.011*d;
        float vein=abs(sin(faultPhase+.32*(coarse.g-.25)+.14*(bed.r-.25)));
        // Keep narrow seams stable across the bay. Spread their energy
        // over the pixel footprint instead of blinking between samples.
        float spread=min(.48,pavingPixel*17./max(190.,d));
        float seamHeat=1.-smoothstep(.019,.12+spread,vein);
        float channel=seamHeat*(.14/(.14+spread))*smoothstep(68.,357.,hillside.y);
        float rush=.72+.28*sin(.12*d-1.42*furnaceTime+coarse.r*6.);
        totalEmissiveRadiance+=vec3(3.2,.26,.009)*channel*rush*(1.-gate);
      }
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Only attenuate daylight. Keep the seams, molten channels and
      // reflected fire visible under the moving shadow.
      float penumbra=1.-exp(-.79*ashCover);
      // The local shadow map handles nearby fighters, vehicles and
      // stonework. Keep the distant shadow on the road beyond it.
      float ridgeDim=rimShadow*smoothstep(9.,27.,length(cameraPosition-hillside));
      ridgeDim=max(ridgeDim,crownShadow);
      reflectedLight.indirectDiffuse*=1.-.19*crownShadow;
      reflectedLight.directDiffuse*=1.-ridgeDim*vec3(.87,.82,.74);
      reflectedLight.directSpecular*=1.-ridgeDim*.91;
      reflectedLight.directDiffuse*=1.-penumbra*vec3(.69,.61,.48);
      reflectedLight.directSpecular*=1.-penumbra*.72;
      // Shallow brine would throw the whole sun back at the lens.
      reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(mix(99.,.3,brineFilm)));
      reflectedLight.indirectDiffuse*=1.-bankShade*vec3(.62,.54,.43);
      reflectedLight.directDiffuse*=1.-bankShade*vec3(.32,.29,.26);
    `).replace('#include <fog_fragment>',`
      // The dense local fog would saturate before the first ridge.
      // Fade the lower valleys faster than the peaks above the mist.
      float airLift=coarse.g*16.;
      ${mountainAir}
      // Tells the lens where the water lies.
      gl_FragColor.a=mix(1.,.7,brineFilm);
    `)
  }
  const cells=32
  const wooded=new Set()
  function registerPine(x,y,z,spread,height){
    const u=x/step+n/2,v=z/step+n/2
    const col=Math.floor(u),row=Math.floor(v)
    wooded.add(Math.floor(row/cells)*cells*stride+Math.floor(col/cells)*cells)
    // Accumulate at the four surrounding terrain samples just once.
    for(let j=row;j<=row+1;j++)for(let i=col;i<=col+1;i++){
      const density=.51*spread*max(0,1.16-(i-u)**2-(j-v)**2)
      const k=j*stride+i
      shelterMap.array[k]=Math.min(2,shelterMap.array[k]+density)
    }
    // Three overlapping whorls taper towards the tip. Integrate small
    // crowns over the texel footprint so young trees don't turn into
    // full-sized shadows on the lower resolution map.
    const scale=shadeSize/(step*n)
    for(let ring=0;ring<3;ring++){
      const h=y+height*(5.2+ring*4.1)
      const a=(x+h*.52/.87)*scale+shadeSize*.5-.5
      const b=(z+h*.44/.87)*scale+shadeSize*.5-.5
      const radius=spread*(3.28-.94*ring)*scale
      const outer=radius+.76,inner=max(0,radius-.76)
      const amount=(.82-.09*ring)*Math.min(1,radius*radius*2.35)
      for(let j=Math.ceil(b-outer);j<=b+outer;j++)for(let i=Math.ceil(a-outer);i<=a+outer;i++){
        if(i<0||j<0||i>=shadeSize||j>=shadeSize)continue
        const distance=Math.sqrt((i-a)**2+(j-b)**2)
        if(distance>=outer)continue
        const opacity=amount*(1-smooth(distance,inner,outer))
        const k=j*shadeSize+i
        shadeData[k]+=Math.round((255-shadeData[k])*opacity)
      }
    }
  }
  // Keep the entire skyline in view. Distant tiles reuse the original
  // samples, including every border point where a finer neighbour joins.
  function horizonIndex(i,j){
    const coarse=[]
    // Measure the error of each 52 m fan against the original ridge.
    // A fan can preserve its corners and still lose a narrow crest
    // halfway along a spoke. Keep those blocks on the collision grid.
    const cx=(i+2-n/2)*step,cz=(j+2-n/2)*step-summitZ
    const across=cells/4,detail=new Uint8Array(across*across)
    const tolerance=low?6:3.5
    const dense=(a,b)=>detail[(b*across+a)/4]===1
    // Reserve all 32 triangles for a sharp fold. Smaller deviations
    // need only a split on the affected edge of the fan.
    const bent=(at,delta)=>abs(heights[at+delta]-.5*(heights[at]+heights[at+2*delta]))>tolerance*1.8
    for(let b=0;b<cells;b+=4)for(let a=0;a<cells;a+=4){
      const centre=(j+b+2)*stride+i+a+2
      if((cx+a*step)**2+(cz+b*step)**2<515**2||
         (abs(cx+a*step)<68&&cz+b*step>485&&cz+b*step<665)||
         (cx+a*step-saltX-130)**2+(cz+b*step+summitZ-saltZ-130)**2<315**2||
         bent(centre,stride+1)||bent(centre,stride-1)||
         bent(centre,-stride+1)||bent(centre,-stride-1)||
         bent(centre,stride)||bent(centre,-stride)||bent(centre,1)||bent(centre,-1)){
        detail[(b*across+a)/4]=1
      }
    }
    for(let b=0;b<cells;b+=4)for(let a=0;a<cells;a+=4){
      const start=(j+b)*stride+i+a,centre=start+2*stride+2
      if(dense(a,b)){
        for(let row=0;row<4;row++)for(let col=0;col<4;col++){
          const v=start+row*stride+col
          coarse.push(v,v+stride,v+1,v+stride,v+stride+1,v+1)
        }
        continue
      }
      function edge(from,delta,full){
        // Test the same three samples from either direction. Adjacent
        // fans must agree on every split or daylight leaks through.
        let skip=1
        if(!full){
          const first=heights[from],last=heights[from+4*delta],mid=heights[from+2*delta]
          const split=abs(mid-.5*(first+last))>tolerance
          const centreY=split?mid:.5*(first+last)
          if(abs(heights[from+delta]-.5*(first+centreY))<=tolerance&&
             abs(heights[from+3*delta]-.5*(last+centreY))<=tolerance)skip=split?2:4
        }
        for(let k=0;k<4;k+=skip)coarse.push(centre,from+k*delta,from+(k+skip)*delta)
      }
      edge(start,stride,a===0||dense(a-4,b))
      edge(start+4*stride,1,b===cells-4||dense(a,b+4))
      edge(start+4*stride+4,-stride,a===cells-4||dense(a+4,b))
      edge(start+4,-1,b===0||dense(a,b-4))
    }
    return new T.BufferAttribute(new Uint32Array(coarse),1)
  }
  for(let j=0;j<n;j+=cells)for(let i=0;i<n;i+=cells){
    const tile=new T.BufferGeometry(),indices=new Uint32Array(cells*cells*6)
    for(const [name,attr] of Object.entries(terrain.attributes))tile.setAttribute(name,attr)
    const box=new T.Box3(),point=new T.Vector3()
    for(let b=0;b<=cells;b++){
      for(let a=0;a<=cells;a++)box.expandByPoint(point.fromBufferAttribute(p,(j+b)*stride+i+a))
      if(b===cells)break
      const start=((j+b)*n+i)*6
      indices.set(terrain.index.array.subarray(start,start+cells*6),b*cells*6)
    }
    if(box.max.y<0)continue
    tile.setIndex(new T.BufferAttribute(indices,1))
    tile.boundingBox=box
    tile.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const section=new T.Mesh(tile,ground)
    section.receiveShadow=section.castShadow=true
    tiles.push({section,fine:tile.index,coarse:horizonIndex(i,j),key:j*stride+i})
    scene.add(section)
  }
  const throat=new T.Group()
  throat.position.z=summitZ
  scene.add(throat)
  const lava=new T.Group()
  lava.scale.set(lavaWidth,lavaHeight,lavaWidth)
  throat.add(lava)
  const eruption={value:0}
  const spray=magma(lava,stone,clock,low,eruption)
  rampFlows(throat,stone,clock,step,z=>outerHeight(0,summitZ+z),low)
  // The spray at the five impact sites rolls up into the chamber.
  // Wind pulls it inward from the cliff as it cools above the pool.
  const steam=new T.InstancedBufferGeometry(),billows=[]
  const veilPlane=new T.PlaneGeometry(1,1)
  steam.setIndex(veilPlane.index)
  steam.setAttribute('position',veilPlane.attributes.position)
  const count=low?18:42
  for(const port of outlets)for(let i=0;i<count;i++){
    const across=port.z*.78*sin(i*2.4)
    billows.push(port.x*160.2+port.y*across,i/count,port.y*160.2-port.x*across)
  }
  steam.setAttribute('sourceSite',new T.InstancedBufferAttribute(new Float32Array(billows),3))
  steam.instanceCount=billows.length/3
  const vapor=new T.Mesh(steam,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock,cloud:{value:stone.map},volumeScale:{value:low?1.26:1}},
    vertexShader:`uniform float clock,volumeScale;attribute vec3 sourceSite;
      varying float age,phase,visibility;
      varying vec2 offset;
      void main(){
        phase=dot(sourceSite.xz,vec2(.17,.21));
        age=fract(sourceSite.y+clock*(.083+.019*sin(phase)));
        vec2 drift=vec2(sin(phase+age*7.),cos(phase-age*9.));
        vec2 centre=sourceSite.xz*(1.-.26*age*age)+(4.+age*15.)*drift;
        vec4 eye=modelViewMatrix*vec4(centre.x,40.+age*(74.+19.*sin(phase)),centre.y,1.);
        // Project metres through the same lens as the falls, including
        // when the camera sweeps past the centre of a cloud.
        float width=(16.+48.*age)*volumeScale;
        visibility=smoothstep(.22,.91,-eye.z/width);
        offset=position.xy;
        eye.xy+=offset*width*vec2(1.,1.24);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform sampler2D cloud;varying float age,phase,visibility;
      varying vec2 offset;
      void main(){
        vec2 q=offset;
        float noise=texture2D(cloud,q*.43+vec2(phase,age*.28)).g;
        float mask=1.-smoothstep(.03,.49,length(q)+.21*noise);
        float fade=smoothstep(0.,.09,age)*(1.-smoothstep(.28,1.,age));
        vec3 colour=mix(vec3(1.,.31,.048),vec3(.146,.094,.084),smoothstep(.04,.67,age));
        gl_FragColor=vec4(colour*(.82+.87*noise),visibility*mask*fade*(.17+.28*noise));
      }`
  }))
  vapor.frustumCulled=false
  throat.add(vapor)
  const basalt=stone.clone()
  basalt.color.set(0x65555a)
  basalt.onBeforeCompile=s=>{
    s.uniforms.chamberTime=clock
    s.uniforms.forge=forge
    s.uniforms.fallSeconds=tide
    s.uniforms.outlets={value:outlets}
    s.fragmentShader=spillLight+lakeContact(s,clock,eruption)+basaltFace(s.fragmentShader,'vec3(0.,0.,-2028.)','.17')
    s.fragmentShader='uniform float chamberTime,forge;\n'+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=1.-.62*forge;\n#include <opaque_fragment>').replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 vaultPos=rockSite;
      vec3 facets=rockWeight;
      vec3 chips=rockGrain;
      vec3 bedSite=vaultPos*.33;
      float bedGrain=chips.g;
      ${basaltBeds}
      diffuseColor.rgb*=(.52+chips*2.7)*bedLight;
      float hearth=1.-smoothstep(44.,226.,vaultPos.y);
      float pool=1.-smoothstep(178.,364.,length(vaultPos.xz));
      float drift=.88+.12*sin(chamberTime*3.1+vaultPos.x*.11+vaultPos.z*.033);
      vec3 rockFace=normal*mat3(viewMatrix);
      float exposure=(.66-.49*rockFace.y)*bedLight;
      totalEmissiveRadiance+=lavaContact(vaultPos/vec3(${lavaWidth}.,${lavaHeight}.,${lavaWidth}.),
        ${lavaHeight}.,rockFace,chips,bedLight);
      totalEmissiveRadiance+=vec3(1.,.092,.004)*hearth*hearth*pool*drift*(.29+1.23*chips.r)*exposure;
      if(length(vaultPos.xz)<346.)totalEmissiveRadiance+=reflectedFire(vaultPos,rockFace)*(.38+chips.r)*bedLight;
      totalEmissiveRadiance+=bankLight(vaultPos,chamberTime)*(.45+chips.r)*bedLight;
      // The banks are long light sources. Their broad reflection on the
      // broken ceiling outlasts the tight glow around the channel edges.
      if(vaultPos.z>252.&&vaultPos.z<634.&&vaultPos.y>98.){
        float bore=smoothstep(252.,302.,vaultPos.z)*(1.-smoothstep(574.,634.,vaultPos.z));
        float lift=vaultPos.y-121.+93.*smoothstep(271.,773.,vaultPos.z);
        float gap=abs(vaultPos.x)-26.;
        float bounce=bore*smoothstep(7.,32.,lift)*inversesqrt(625.+gap*gap+lift*lift);
        totalEmissiveRadiance+=vec3(3.9,.45,.041)*bounce*drift*(.23+facets.y+.73*chips.r);
      }
    `)
  }
  const stations=gateArches(throat,basalt,(x,z)=>outerHeight(x,summitZ+z))
  const galleries=stations?furnaceGalleries(throat,stations,low):null
  const spires=[],dummy=new T.Object3D()
  function pipe(x,y,z,w,h,d,angle,lean){
    dummy.position.set(x,y-h*.5,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(0,angle,lean,'YXZ')
    dummy.updateMatrix()
    spires.push(dummy.matrix.clone())
  }
  // Carry each chain socket on a buttress. Leave the rock between
  // stations exposed, especially on the approach from the south.
  for(const [angle] of chainStations){
    const dx=sin(angle),dz=cos(angle),rim=ledge(angle)
    function spur(across,out,top,width,depth,lean){
      const r=rim+out
      pipe(dx*r+dz*across,top,dz*r-dx*across,width,top-23,depth,angle,lean)
    }
    // The centre meets the underside of the iron, leaving the
    // outgoing chain clear. The flanks split into narrower shafts.
    spur(0,.8,socketHeight-4,5.1,6.3,0)
    for(const side of [-1,1]){
      const fault=sin(13*angle+side)
      spur(side*5.7,-1.7,111+4*fault,3.8,5.6,-side*.026)
      spur(side*8.6,-.6,84-9*fault,2.9,4.2,side*.042)
      spur(side*4.2,5.3,79+8*fault,3.5,4.5,side*.05)
      for(let j=0;j<4;j++){
        const chip=sin(angle*23+side*7+j*4.1)
        spur(side*(1.6+j*2.9),10-j+2*chip,55+7*chip,2.1+.44*chip,3.4,.11*chip)
      }
    }
  }
  // Open the gaps between the surviving piers. Each span has a
  // different fracture line where the basalt broke away underneath.
  const baskets=crossingFires(throat,clock,low)
  for(const [i,z] of piers.entries()){
    const width=6.9+1.24*sin(5*i)
    pipe(0,116,z,6.8,104,width,.12*sin(i),0)
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const x=side*(4.8+.65*cos(3*i+end))
        const top=117+1.45*sin(5*i+side+end)
        pipe(x,top,z+end*width*.53,3.5,102,4.4,.31*i,.018*side)
      }
      // Shorter, splayed columns at the waterline buttress each foot.
      for(let j=0;j<3;j++){
        const top=55+28*sin(i*4.3+j*5.2+side)**2
        pipe(side*(8.1+1.2*sin(i+j)),top,z+(j-1)*5,3.8,top-18,4.8,0,.085*side)
      }
    }
    if(!i)continue
    const start=piers[i-1],run=z-start,count=Math.ceil(run/3.6)
    for(let j=0;j<count;j++){
      const t=(j+.5)/count,station=start+run*t
      const arch=1-Math.sqrt(4*t*(1-t))
      for(const side of [-1,1]){
        const drop=12+42*arch+3.1*sin(station*1.41+side)
        pipe(side*(3.25+.46*sin(station)),119.3+.64*cos(station+side),station,
          4.12,drop,2.96,.14*sin(j*4),.034*side)
      }
    }
  }
  // The wall breaks along broad faults. Group the tall needles around
  // ridges, with split-off blocks stepping down towards the lake.
  for(let i=0;i<207;i++){
    const a=i*2.39996,r=206+28*sin(i*4.4)
    if(cos(a)>.85)continue
    // Keep the leaning columns on the shoulders of the cataracts.
    if(outlets.some(o=>sin(a)*o.x+cos(a)*o.y>0&&abs(sin(a)*o.y-cos(a)*o.x)*r<o.z+32))continue
    const ridge=.5+.5*sin(a*5+.68*cos(9*a))
    const top=117+168*ridge+37*cos(i)
    const width=12+6*sin(i)
    const lean=.13*cos(i)
    pipe(r*sin(a),top,r*cos(a),width,top+36,16+4*cos(i*7),a,lean)
    if(ridge<.42||i%3===0)continue
    const count=low?1:3
    for(let k=0;k<count;k++){
      const run=r-10-6*k
      const side=width*(.79*cos(11*i+k*2.7))
      const peak=49+(top-49)*(.78-.19*k+.09*sin(i*3+k))
      pipe(run*sin(a)+side*cos(a),peak,run*cos(a)-side*sin(a),
        width*(.74-.12*k),peak+8,11-1.6*k,a+.22*sin(i+k),lean*.6+.046*cos(i+k))
    }
  }
  for(let i=0;i<44;i++)for(const side of [-1,1]){
    const z=260+i*8.6
    const top=149+22*sin(i*.8+side)+42*cos(i*2.7)**2
    pipe(side*(78+9*sin(i+side)),top,z,23,top+7,27,i,.07*sin(i))
    if(bankPath(side,z,16))continue
    const floor=outerHeight(0,summitZ+z)
    const h=7+22*sin(i*1.217+side)**4
    pipe(side*(32+5*cos(i)),floor+h,z,5,h+12,7,i*.31,.13*side)
  }
  // Split each long shaft into ledges instead of stretching a single
  // flat face from the lake to the roof. Leave both end rings intact
  // so the cap stones still meet the arches above the crossing.
  const shaft=new T.CylinderGeometry(.76,1,1,6,low?4:7).toNonIndexed()
  const joints=shaft.attributes.position
  for(let i=0;i<joints.count;i++){
    const x=joints.getX(i),y=joints.getY(i),z=joints.getZ(i)
    if(abs(y)>=.5)continue
    const level=y+.5
    const offset=.047*sin(x*3+z*2+level*7)
    const breadth=1+.088*sin(19*level+z*1.7)+.043*cos(x*4+z)
    joints.setXYZ(i,x*breadth+.051*sin(7*level),y+offset,z*breadth+.046*cos(9*level))
  }
  shaft.computeVertexNormals()
  const grove=new T.InstancedMesh(shaft,basalt,spires.length)
  spires.forEach((m,i)=>grove.setMatrixAt(i,m))
  grove.receiveShadow=grove.castShadow=true
  throat.add(grove)
  basaltShelves(throat,basalt,lips,low,lavaWidth,lavaHeight)
  let lakeSeed=863
  lakeSpires(throat,basalt,lips,vents,low,()=> (lakeSeed=lakeSeed*16807%2147483647)/2147483647,lavaWidth,lavaHeight)
  causeway(throat,stone,clock,true)
  // Keep the crossing clear down its centre. Stack broken scales of
  // basalt below the lip, then scatter smaller chips at shoe height.
  const chunks=[]
  // Rock fragments follow the downhill edge of each surviving course.
  // Keep debris ankle-low and leave the middle open for the approach.
  for(const side of [-1,1])for(let i=0;i<235;i++){
    const z=262+i*1.82+.31*cos(i*11+side)
    if(atCrossing(side,z,4.6))continue
    if(sin(z*.17+side)+cos(i*4.11)<.04)continue
    const x=side*(5.48+.92*sin(z*.13)+2.64*cos(i*3.71+side)**4)
    const r=.084+.39*sin(i*7.08+side)**4
    dummy.position.set(x,outerHeight(x,summitZ+z)-.054,z)
    dummy.rotation.set(.16*cos(i),.38*sin(i*11.4),.072*side,'YXZ')
    dummy.scale.set(r*1.63,.068+.12*r,r)
    dummy.updateMatrix()
    chunks.push(dummy.matrix.clone())
  }
  // Alternate shelves, broken edges and gravel along the outer fault
  // lines. Leave gaps where the bright current can be seen end-on.
  for(const side of [-1,1])for(let i=0;i<226;i++){
    const z=273+1.6*i+.48*sin(i*7.2+side)
    if(atCrossing(side,z,6))continue
    const drift=sin(z*.18+side)+.55*cos(z*.37)
    for(const bank of [-1,1]){
      if(bank>0&&bankPath(side,z,6))continue
      const x=side*(26+bank*(4.68+.72*drift+.56*sin(i*3.47)))
      const size=.32+.98*sin(i*4.18+bank)**4
      dummy.position.set(x,outerHeight(x,summitZ+z)-size*.18,z)
      dummy.rotation.set(.16*sin(i),i*1.71+side,.23*cos(i*3.4),'YXZ')
      dummy.scale.set(size,.55*size,size*1.58)
      dummy.updateMatrix()
      chunks.push(dummy.matrix.clone())
    }
  }
  brokenLip(throat,basalt,true,low)
  const chains=shelfChains(throat,ledge,low)
  const wheels=windingHouse(throat,basalt,low)
  const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),basalt,chunks.length)
  chunks.forEach((m,i)=>rubble.setMatrixAt(i,m))
  rubble.castShadow=rubble.receiveShadow=true
  throat.add(rubble)
  const sparks=new T.BufferGeometry(),seeds=[]
  for(let i=0;i<(low?440:1390);i++){
    const x=(i%2?1:-1)*(6.6+46*sin(i*13.72)**4)
    seeds.push(x,(i*.61803399)%1,233*cos(i*2.4))
  }
  sparks.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const cinders=new T.Points(sparks,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{clock},
    vertexShader:`uniform float clock;varying float heat;
      void main(){
        float u=fract(position.y+clock*(.047+.026*fract(position.z)));
        float rise=128.+36.*sin(position.x);
        vec3 p=vec3(position.x,41.+u*rise,position.z);
        p.xz+=u*vec2(4.2*sin(12.*u+p.z)+2.*cos(23.*u),6.*cos(7.*u+p.x));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(107./max(.1,-eye.z),1.,11.);
        heat=smoothstep(.0,.08,u)*(1.-smoothstep(.59,1.,u))*smoothstep(.7,3.5,-eye.z);
      }`,
    fragmentShader:`varying float heat;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(2.7,.57,.047,heat*exp(-16.*dot(q,q)));
      }`
  }))
  cinders.frustumCulled=false
  throat.add(cinders)
  // The vault cuts through the south face. Join the arch ribs into a
  // continuous rock ceiling, with a different fracture at each station.
  const roof=new T.PlaneGeometry(1,1,38,64)
  const points=roof.attributes.position
  for(let i=0;i<points.count;i++){
    const a=points.getX(i)*Math.PI,v=points.getY(i)+.5
    const radius=76+8*sin(v*32+4*a)+5*sin(18*a+v*61)+2*sin(i*4.7)
    const root=114*Math.pow(abs(sin(a)),10)
    points.setXYZ(i,sin(a)*radius,104+cos(a)*radius-root,265+352*v+11*sin(7*a))
  }
  roof.computeVertexNormals()
  const cap=basalt.clone()
  cap.onBeforeCompile=basalt.onBeforeCompile
  cap.side=T.DoubleSide
  const archUV=roof.attributes.uv
  for(let i=0;i<points.count;i++){
    archUV.setXY(i,archUV.getX(i)*16,archUV.getY(i)*23)
  }
  const arch=new T.Mesh(roof,cap)
  arch.receiveShadow=arch.castShadow=true
  throat.add(arch)
  // Successive faults break the smooth tunnel silhouette. Start each
  // column at an actual roof vertex so its upper end stays buried even
  // on the ridges. Keep the centre clear of the flight and combat lens.
  const teeth=[]
  const column=new T.CylinderGeometry(1,.54,1,6,3).toNonIndexed()
  const joint=column.attributes.position
  for(let i=0;i<joint.count;i++){
    const x=joint.getX(i),y=joint.getY(i),z=joint.getZ(i)
    const fracture=sin(4.6*x+2.7*z+5*y)
    const width=1+.13*fracture
    joint.setXYZ(i,x*width,y+.092*fracture,z*width)
  }
  column.computeVertexNormals()
  for(const side of [-1,1])for(let seam=0;seam<10;seam++){
    const seed=seam*7.37+side*2.9
    const row=3+6*seam+Math.round(1.7*sin(seed))
    const breakAt=3+Math.round(1.7*cos(2*seed))
    for(let n=breakAt;n<=11;n++){
      const station=row+Math.round(1.35*sin(.54*n+seed))
      const i=station*39+19+n*side
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
      const floor=outerHeight(0,summitZ+z)
      const outer=smooth(abs(x),19,47)
      const clearance=T.MathUtils.lerp(151,max(floor+22,97),outer)
      const size=2.7+2.2*sin(n*3.47+seed)**2
      const depth=Math.min(y-clearance,(11+outer*34)*(.34+.66*cos(seed+n*1.93)**4))
      if(depth<4)continue
      const height=depth+size*2
      dummy.position.set(x,y+size-depth*.5,z)
      dummy.rotation.set(.095*sin(i),seed+.27*sin(n),-.094*side,'YXZ')
      dummy.scale.set(size,height,size*1.43)
      dummy.updateMatrix()
      teeth.push(dummy.matrix.clone())
    }
  }
  const faults=new T.InstancedMesh(column,basalt,teeth.length)
  teeth.forEach((m,i)=>faults.setMatrixAt(i,m))
  faults.receiveShadow=faults.castShadow=true
  throat.add(faults)
  // Carry the unbroken summit over the passage. Wrap both exposed
  // ends back to the exact lip vertices, leaving the central bore open.
  const mantle=roof.clone(),skin=mantle.attributes.position
  const faces=Array.from(mantle.index.array)
  const vertices=[],tex=[]
  for(let i=0;i<points.count;i++){
    const u=i%39/19-1,v=Math.floor(i/39)/64
    const x=u*145,z=points.getZ(i)+13*sin(11*u+v*5)*sin(Math.PI*v)
    const shoulder=1-smooth(abs(u),.47,1)
    const crown=ridge(x,summitZ+z,true)
    const capY=Math.max(210+11*sin(17*u+z*.12),crown+12*sin(z*.08+u*7))
    skin.setXYZ(i,x,T.MathUtils.lerp(outerHeight(x,summitZ+z)-18,capY,shoulder),z)
  }
  // Fractured ledges on the portal faces cast shadows into the entry.
  for(const row of [0,64]){
    const dir=row===0?1:-1
    for(let k=0;k<=8;k++)for(let j=0;j<=38;j++){
      const i=row*39+j,t=k/8
      const relief=k===0||k===8?0:sin(t*Math.PI)*(9+6*sin(4.7*j+k*.51)+4*cos(2.4*k+j))
      const x=T.MathUtils.lerp(points.getX(i),skin.getX(i),t)
      const y=T.MathUtils.lerp(points.getY(i),skin.getY(i),t)
      const z=points.getZ(i)+dir*relief
      const a=vertices.length/3
      vertices.push(x,y,z);tex.push(x/14,y/14)
      if(k&&j)faces.push(points.count+a-40,points.count+a-39,points.count+a,
        points.count+a-40,points.count+a,points.count+a-1)
    }
  }
  mantle.setAttribute('position',new T.Float32BufferAttribute([...skin.array,...vertices],3))
  mantle.setAttribute('uv',new T.Float32BufferAttribute([...archUV.array,...tex],2))
  mantle.deleteAttribute('normal')
  mantle.setIndex(faces)
  mantle.computeVertexNormals()
  // Match the ridge shader at atlas distance, even when the interior
  // props are culled. Its texture projections use world coordinates.
  mantle.translate(0,0,summitZ)
  ridgeShadow(mantle)
  const offroad=new Float32Array(4*mantle.attributes.position.count).fill(-32768)
  mantle.setAttribute('roadCoord',new T.BufferAttribute(offroad,4))
  mantle.setAttribute('recess',new T.BufferAttribute(new Uint8Array(mantle.attributes.position.count),1,true))
  mantle.setAttribute('pineCover',new T.BufferAttribute(new Float32Array(mantle.attributes.position.count),1))
  const crust=ground.clone()
  crust.onBeforeCompile=ground.onBeforeCompile
  crust.side=T.DoubleSide
  const massif=new T.Mesh(mantle,crust)
  massif.receiveShadow=massif.castShadow=true
  scene.add(massif)
  // Rising ash catches the lake light low in the throat. Wind carries
  // the cooler plume across the broken rim above the southern entrance.
  // Billboards in metres keep their silhouette when their centres pass
  // the edge of the frame. Use fewer, larger billows on low settings.
  const smoke=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1)
  smoke.setIndex(quad.index)
  smoke.setAttribute('position',quad.attributes.position)
  const ash=[],columnCount=low?36:72
  for(let i=0;i<columnCount;i++)ash.push(sin(i*2.4),i/columnCount,cos(i*2.4))
  smoke.setAttribute('eddy',new T.InstancedBufferAttribute(new Float32Array(ash),3))
  smoke.instanceCount=columnCount
  const plume=new T.Mesh(smoke,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock,cloud:{value:stone.map},bulk:{value:low?1.26:1}},
    vertexShader:`uniform float clock,bulk;
      attribute vec3 eddy;
      varying vec2 offset,swirl;
      varying vec3 hillside;
      varying float life,opacity;
      void main(){
        float u=fract(eddy.y+clock*.028);
        life=u;
        float cap=smoothstep(.43,.88,u);
        float width=26.+58.*u+113.*cap;
        vec3 p=vec3(eddy.x*width+u*u*510.,146.+u*1110.-cap*95.,eddy.z*width-43.+u*u*89.);
        p.xz+=28.*sin(p.y*.014+eddy.zx*2.+clock*.17);
        float size=(119.+165.*u+59.*eddy.x*eddy.z)*bulk;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        opacity=smoothstep(.24,1.12,-eye.z/size)*smoothstep(0.,.17,u)*(1.-smoothstep(.72,1.,u));
        offset=position.xy;
        float a=eddy.x*4.+u*eddy.z*5.;
        swirl=mat2(cos(a),sin(a),-sin(a),cos(a))*offset+eddy.xz+vec2(.13,-.41)*u;
        hillside=(modelMatrix*vec4(p,1.)).xyz;
        eye.xy+=offset*size;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform sampler2D cloud;
      varying vec2 offset,swirl;
      varying vec3 hillside;
      varying float life,opacity;
      void main(){
        vec2 n=texture2D(cloud,swirl*.53).rg;
        float dust=texture2D(cloud,swirl*1.72+n*.11).g;
        float edge=length(offset)+.27*(n.g-.26)+.12*(dust-.25);
        float veil=(1.-smoothstep(.19,.46,edge))*(1.-smoothstep(.41,.5,length(offset)));
        // The bright edge follows the sun as the camera circles the
        // mountain. Give the dense core a cooler, darker interior.
        vec3 sunEye=mat3(viewMatrix)*normalize(vec3(-.52,.87,-.44));
        float facingSun=dot(offset,sunEye.xy);
        float light=smoothstep(-.28,.43,facingSun+.37*n.r);
        vec3 soot=mix(vec3(.037,.029,.032),vec3(.29,.252,.222),light*(.48+n.g));
        float fringe=smoothstep(.15,.43,edge)*smoothstep(.01,.34,facingSun);
        soot*=mix(vec3(.57,.62,.71),vec3(1.),light);
        soot+=vec3(.92,.74,.54)*fringe*(.29+.85*max(0.,-sunEye.z));
        float heat=(1.-smoothstep(.04,.48,life))*(.86-offset.y+.41*dust);
        gl_FragColor=vec4(soot+vec3(1.05,.17,.018)*heat,veil*opacity*(.33+.36*dust));
        float airLift=0.;
        ${mountainAir}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  plume.frustumCulled=false
  scene.add(plume);plume.position.z=summitZ
  const updateFlakes=ashFlakes(scene,low)
  function update(time,eye,tour){
    updateFlakes(time,eye,tour)
    tide.value=time
    clock.value=time*.61
    ashShadow(clock.value)
    // Scale flight duration with the square root of the height so
    // ballistic motion retains the same acceleration in world units.
    eruption.value=time/Math.sqrt(lavaHeight)
    updateVentLight(eruption.value,summitZ,lava.scale,time)
    const distance=hypot(eye.x,eye.z-summitZ)
    throat.visible=distance<1560||!!tour
    chains(distance)
    baskets(distance)
    wheels(distance,time)
    galleries?.(time,eye.z-summitZ,Math.abs(eye.x)<(low?242:420))
    spray(distance<530)
    vapor.visible=distance<720
    cinders.visible=distance<490
    if(!tour){
      const far=smooth(hypot(eye.x,eye.z),270,550)
      scene.fog.density=T.MathUtils.lerp(.0049,.00061+.00064*(1-smooth(distance,205,490)),far)
    }
    for(const {section,fine,coarse,key} of tiles){
      const g=section.geometry,sphere=g.boundingSphere
      section.visible=!!tour||!behindRim(eye,g.boundingBox)
      if(!section.visible)continue
      const range=g.index===fine?1260:1030
      const close=sphere.center.distanceToSquared(eye)<(range+sphere.radius)**2
      // Match the exact triangles used by outerHeight until even the
      // last treetops have faded. The atlas shows all stands at once.
      const trees=wooded.has(key)&&(tour||sphere.center.distanceToSquared(eye)<(sphere.radius+pineRange+24)**2)
      const index=close||trees?fine:coarse
      if(g.index!==index)g.setIndex(index)
      section.renderOrder=close?2:4
      section.castShadow=close||!!tour
    }
  }
  const pineRange=low?920:1450
  return {update,seabed,step,cape,pineRange,registerPine,finishWoods(){
    shelterMap.needsUpdate=true
    pineShade.needsUpdate=true
  }}
}
