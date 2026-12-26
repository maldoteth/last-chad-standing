import {forge} from './causeway.js'
import {riverZ,fallsBridgeZ} from './crossings.js'
import {waterOptics,surfaceFilm} from './waterOptics.js'
import {bankShape,bankMaterial,rockScan} from './riverStone.js'
import {stormLine} from './stormLine.js'
import {islandAsset} from './islandAsset.js'
import {waystones} from './rimTrail.js'
import {roadside} from './roads.js'
import {bluffWind} from './bluffWind.js'
import {eastwatch} from './eastwatch.js'
import {west,corridor} from './west.js'
import {turf} from './meadow.js'
import {landscape,earth,land,setShoreFooting,groundBelowSpan} from './field.js'
import {caldera} from './caldera.js'
import {scale,shift,bay,initialWall} from './scale.js'
import {headlands} from './headlands.js'
import {viaducts} from './viaduct.js'
import {harbourTug} from './harbourTug.js'
import {duneTuft,duneWind,duneRunners} from './dunes.js'
import {sandTracks,recedingSurf} from './sandTracks.js'
import {pineWoods} from './pines.js'
import {highlands,summitZ,outerHeight,regions} from './highlands.js'
import {archRadius,archStations,fallenArch} from './gateArches.js'
import {wakes} from './wakes.js'
import {leafFloor} from './leafFloor.js'
import {clearings,lightSites} from './clearings.js'
import {trails,catwalk,spanZ} from './trails.js'
import {section,passage} from './shelters.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import {scenery as dress} from './scenery.js'
import {districts} from './districts.js'
import {woodland} from './woodland.js'
import * as T from 'three'
import {horizon} from './horizon.js'
import {rockOrbit} from './rockOrbit.js'
import {createFluid} from './fluid/fluid.js'

export const {sin,cos,hypot,PI}=Math, tau=2*PI, V=T.Vector3
export const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
export const zones=[['Shiredean Resort',0,0],['Witterings',-16,39],['Palmy Row',-25,27],['Lee’s Park',-33,12],['Princess Gardens',-39,-3],['Watt’s Alley',-21,-18],['Jon Loch Falls',-16,-36],['Tidy Mountain',20,-34],['Sherwood Jungle',36,-16],['Ripped Road',21,-4],['Boomsday Bunkers',34,17],['The Quay',16,36]]
export const district=(x,z)=>gallery(x,z)!=null||Math.abs(Math.abs(x)-14.5)<1.6&&Math.abs(z)<11.8?zones[0]:
  Math.abs(z-fallsBridgeZ)<1.4&&Math.abs(x+12)<5?zones[6]:zones.reduce((a,b)=>hypot(b[1]-x,b[2]-z)<hypot(a[1]-x,a[2]-z)?b:a)
export function bank(x,z){
  if(x<-21||z<-41||z> -7)return 50
  const pool=hypot(x+16,z+35)-1.9
  // Continue the tangent across the western bank, with a rounded cap
  // at the pool. Switching abruptly at x=-16 made a one-metre step.
  if(x< -12){
    const u=clamp(x,-16,-12)
    const tangent=3.045*Math.exp(-.145*(u+16))+.3255*cos((u+16)*.31)
    const dx=x-u,dz=z-riverZ(u)
    const along=(dx+tangent*dz)/Math.sqrt(1+tangent*tangent)
    const across=(dz-tangent*dx)/Math.sqrt(1+tangent*tangent)
    const channel=hypot(across,Math.min(0,along+u+16))
    return Math.min(pool,channel)
  }
  const slope=3.045*Math.exp(-.145*(x+16))+.3255*cos((x+16)*.31)
  return Math.min(pool,Math.abs(z-riverZ(x))/Math.sqrt(1+slope*slope))
}
export const groundLevel=(x,z)=>{
  const d=hypot(x,z)
  const volcano=hypot(x-20,z+34)
  const cone=7.6*(1-T.MathUtils.smoothstep(volcano,1.7,14))
  const peak=cone-1.4*(1-T.MathUtils.smoothstep(volcano,1.7,3.8))
  const edge=clamp((49-d)/6)
  const terrace=1.55*Math.exp(-((x+24)**2+(z-25)**2)/58)
  const headland=clamp((-z+21)/23)*(.85+.52*sin(x*.47+z*.23)+.48*cos(z*.79-x*.29))
  const shore=Math.min(1.1+clamp((d-8)/12)*(.38*sin(x*.22)*cos(z*.32)+.16*sin(z*.63)),(45+headland*2.1-d+.85*sin(x*.36)+.7*cos(z*.46))*.23)
  const crags=clamp((volcano-2.3)/2)*(1-T.MathUtils.smoothstep(volcano,6,13))
  const ridge=crags*(.32*sin(x*1.85+z)+.43*sin(z*1.48)+.23*cos(x*.75-z*1.86))
  const bluff=T.MathUtils.smoothstep(d,35,43)*(1-T.MathUtils.smoothstep(d,43,48))
  const relief=clamp((d-10)/9)*(.081*sin(x*.93)*cos(z*1.2)+.044*cos(x*2.6+z*1.9))
  let site=shore+edge*(peak+terrace+ridge+relief+bluff*headland*1.36)
  // A broad shelf at the base of the ascent gives both fighters a
  // common plane before the path climbs onto the crater rim.
  if(z> -28.5&&z< -19&&Math.abs(x-20)<5.5){
    const ledge=hypot((x-20)*.8,z+23.8)
    site=T.MathUtils.lerp(2.79+.041*(x-20)-.108*(z+23.8),site,T.MathUtils.smoothstep(ledge,1.84,4.37))
  }
  // A level vent joins the uneven lip through a band of cooled rock.
  if(volcano<3.75){
    const rim=T.MathUtils.smoothstep(volcano,1.66,3.75)
    site=T.MathUtils.lerp(7.36,site,rim)+.26*Math.sin(PI*rim)
  }
  // Grade the building pads before sampling the river. The terrain mesh,
  // character soles, foundations and grass all read the same elevations.
  const pad=(cx,cz,w,d,y)=>{
    const outer=Math.max(Math.abs(x-cx)-w,Math.abs(z-cz)-d)
    site=T.MathUtils.lerp(y,site,T.MathUtils.smoothstep(outer,0,1.84))
  }
  if(Math.abs(z)<14&&Math.abs(x)>8)pad(Math.sign(x)*14.5,0,3.16,10.89,1.1)
  if(x< -12&&z< -8)pad(-21,-19.55,6.15,7.55,1.03)
  if(x>7&&z>27)pad(17,34.65,6.78,3.3,.71)
  if(x< -29&&Math.abs(z)<12)pad(-36.4,-3,4.59,6.5,1.15)
  if(x< -15&&z>19)pad(-24,25.75,7.7,2.78,1.96)
  if(x< -26&&z>5&&z<17)pad(-33.5,10.6,5.13,2.51,1.03)
  if(x>16&&x<27&&z<1&&z> -10)pad(21,-4,3.38,3.32,1.1)
  if(x>24&&x<36&&z>7&&z<30){
    pad(30,18.5,3.08,7.92,1.1)
    if(Math.abs(x-30)<2.21&&Math.abs(z-18.5)<6.4){
      const depth=Math.max(0,6.4-Math.abs(z-18.5))
      site=section(z)-.184*Math.min(1,depth*1.6)
    }
  }
  if(Math.abs(x-34)<4&&Math.abs(z-spanZ)<7)pad(34,spanZ,1.53,4.32,1.18)
  const water=T.MathUtils.smoothstep(bank(x,z),.79,2.82)
  return Math.min(site,T.MathUtils.lerp(.06-.3*T.MathUtils.smoothstep(x,36,43),site,water))
}
// The same profile drives tread placement, collision and foot planting.
export function gallery(x,z){
  const dx=Math.abs(Math.abs(x)-14.5),dz=Math.abs(z)
  if(dx<=2.98&&dz<=3.53)return 4.635
  if(dx<=1.38&&dz>3.53&&dz<=10.91)return 1.1+3.535*(10.91-dz)/7.38
  return null
}
export {riverZ,fallsBridgeZ}
export function nearPlanks(x,z){
  return Math.abs(x-16)<2.32&&z>37.8||Math.abs(x+12)<5.24&&Math.abs(z-fallsBridgeZ)<1.68||
    Math.abs(x-13)<2.05&&Math.abs(z-riverZ(13))<3.96||
    Math.abs(x-34)<1.55&&Math.abs(z-spanZ)<4.16
}
// Match the diagonal split in PlaneGeometry. Near steep banks sampling
// the analytic surface between vertices could put soles in empty space.
let terrain
function triangleFloor(x,z){
  if(!terrain||Math.abs(x)>=55||Math.abs(z)>=55)return groundLevel(x,z)
  const u=(x+55)*240/110,v=(z+55)*240/110
  const col=Math.floor(u),row=Math.floor(v),a=u-col,b=v-row
  const i=row*241+col
  const right=terrain.getY(i+1),below=terrain.getY(i+241)
  if(a+b<=1)return terrain.getY(i)*(1-a-b)+right*a+below*b
  return terrain.getY(i+242)*(a+b-1)+right*(1-b)+below*(1-a)
}
export const height=(x,z)=>{
  const walk=catwalk(x,z)
  if(walk!==null)return walk
  if(passage(x,z))return section(z)
  const deck=gallery(x,z)
  if(deck!=null)return deck
  if(Math.abs(z-fallsBridgeZ)<1.22&&Math.abs(x+12)<4.85){
    return Math.max(triangleFloor(x,z),1.52-.54*(Math.abs(x+12)/4.85)**2)
  }
  if(x>=13.99&&x<=18.01&&z>=37.82&&z<48)return groundLevel(16,38)+.03
  if(Math.abs(x-13)<1.65&&Math.abs(z-riverZ(13))<3.5)return Math.max(1.24,triangleFloor(x,z))
  return triangleFloor(x,z)
}
// One moving waterline on both sides of the sand and sea intersection.
const runup=`
  // The lip passes the zero-depth contour on the rising half-cycle.
  // Oblique wave groups stagger the arrival and split the leading edge.
  vec2 shorePulse(vec2 p,float time){
    float cycle=sin(dot(p,vec2(.107,-.163))+.68*time);
    float flank=sin(dot(p,vec2(.61,.45))-.37*time+.56*cycle);
    float split=sin(dot(p,vec2(-1.27,.83))+.51*time+1.23*flank);
    float phase=time*1.43+.64*cycle+.54*flank+.18*split;
    return vec2(phase,.188+.045*cycle+.022*flank+.013*split);
  }
  float pulseReach(vec2 pulse){
    float crest=.5+.5*sin(pulse.x);
    return .012+pulse.y*crest*crest;
  }
  float swashHeight(vec2 p,float time){
    return pulseReach(shorePulse(p,time));
  }
`
export function build(scene,low){
  let seed=47
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const sun=new V(-.52,.87,-.44).normalize()
  // Sunset stands over the sea off Palm beach. The light comes in steeper than
  // the disc sits, so shadows stay near the feet and faces stay bright.
  const noon=sun.clone(),setting=new V(.11,.29,.95).normalize(),beam=sun.clone()
  const weather=horizon(scene,sun)
  const skyFill=new T.HemisphereLight(0xc8d9ed,0xd5b492,1.14)
  const groundTint=skyFill.groundColor.clone(),daylight=skyFill.color.clone()
  const reflectedFire=new T.Color(0xff490e),ashSky=new T.Color(0x646781)
  const airTint=new T.Color(0x889790),smokeTint=new T.Color(0x46201c)
  scene.add(skyFill)
  // Leave the direct sun to the shadow-casting key. Bound the HDR
  // highlight before convolution to avoid a second sharp light source.
  const openSky=.45
  const environment=islandAsset(new HDRLoader(),'/island/scenery/sky.hdr').then(map=>{
    const pixels=map.image.data,limit=T.DataUtils.toHalfFloat(12)
    for(let i=0;i<pixels.length;i++)if(pixels[i]>limit)pixels[i]=limit
    map.mapping=T.EquirectangularReflectionMapping
    map.needsUpdate=true
    scene.environment=map
    scene.environmentRotation.y=1.83
    scene.environmentIntensity=openSky
    skyFill.intensity=.76
  }).catch(e=>console.warn('Sky lighting unavailable',e.message))
  scene.fog=new T.FogExp2(0x889790,.0049)
  const key=new T.DirectionalLight(0xffedcd,5.1)
  key.position.copy(sun).multiplyScalar(80)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:160})
  key.shadow.mapSize.setScalar(low?1024:2048);key.shadow.normalBias=.009;key.shadow.bias=-.00016
  scene.add(key,key.target)
  const portrait=new T.SpotLight(0xffe8cf,0,9,.62,.8)
  scene.add(portrait,portrait.target)
  const rim=new T.DirectionalLight(0xffe2be,1.25)
  rim.position.set(4,2,-3);scene.add(rim)
  const loader=new T.ImageLoader()
  const pending=[]
  function loadMap(name,prepare){
    // Keep the original texture source shared by every UV variant
    // even when a second image request completes the transfer.
    const texture=new T.Texture()
    pending.push(islandAsset(loader,'/island/'+name).then(image=>{
      texture.image=prepare?prepare(image):image
      texture.needsUpdate=true
    }))
    return texture
  }
  // Districts use the same stone, timber, concrete and asphalt as the
  // rest of the island. Share the image and GPU source even where two
  // surfaces need different UV scales. Prepared canopy maps stay separate.
  const surfaces=new Map()
  function texture(name,n,normal=false){
    const path=name+'_'+(normal?'nor_gl':'Diffuse')+'.webp'
    const existing=surfaces.get(path)
    if(existing){
      if(existing.repeat.x===n&&existing.repeat.y===n)return existing
      const tile=existing.clone()
      tile.repeat.set(n,n)
      return tile
    }
    const t=loadMap(path)
    t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(n,n);t.anisotropy=4
    if(!normal)t.colorSpace=T.SRGBColorSpace
    surfaces.set(path,t)
    return t
  }
  function surface(name,n){
    return new T.MeshStandardMaterial({map:texture(name,n),normalMap:texture(name,n,true),normalScale:new T.Vector2(.65,.65)})
  }
  const asphalt=texture('asphalt_02',1),roadN=texture('asphalt_02',1,true)
  const sand=surface('coast_sand_01',17),rock=surface('rock_face_03',3)
  const grass=texture('grass_ground',1),grassNormal=texture('grass_ground',1,true)
  const litter=texture('forest_leaves_03',1),litterN=texture('forest_leaves_03',1,true)
  const paths=trails()
  sand.onBeforeCompile=s=>{
    s.uniforms.footpaths={value:paths.map};s.uniforms.turf=turf
    s.uniforms.asphalt={value:asphalt};s.uniforms.roadN={value:roadN}
    s.uniforms.lavaRock={value:rock.map};s.uniforms.basalt={value:rock.normalMap};s.uniforms.swell=wind
    s.uniforms.litter={value:litter};s.uniforms.litterN={value:litterN}
    s.uniforms.lawn={value:grass};s.uniforms.lawnN={value:grassNormal}
    s.fragmentShader=lightSites+runup+recedingSurf+`float pathDistance(vec2 p,vec2 a,vec2 b){
      vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
    }
    vec2 plateSeed(vec2 cell){
      vec3 q=fract(cell.xyx*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+19.19);
      return fract((q.xx+q.yz)*q.zy);
    }
    // Track the two nearest crust plates. Their shared border is the
    // exposed seam, with a slower moving dark interior on either side.
    float plateGap(vec2 uv,float t){
      vec2 cell=floor(uv),p=fract(uv);
      float first=8.,second=8.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 d=vec2(float(x),float(y));
        vec2 seed=plateSeed(cell+d);
        vec2 q=d+.5+.34*sin(seed*6.283+t*.36)-p;
        float w=dot(q,q);
        second=min(second,max(w,first));
        first=min(first,w);
      }
      return sqrt(second)-sqrt(first);
    }
    uniform vec4 turf;uniform float swell;uniform sampler2D footpaths,lawn,lawnN,litter,litterN,asphalt,roadN,lavaRock,basalt;\n`+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 metres=(vMapUv/17.-.5)*vec2(715.,-715.);
      if(abs(metres.x-195.)<1.55&&abs(metres.y-120.25)<6.14)discard;
      diffuseColor.rgb=texture2D(map,vMapUv*6.5).rgb;
      float radius=length(vMapUv/17.-.5)*110.;
      float woods=1.-smoothstep(12.,20.,length((vMapUv/17.-.5)*110.-vec2(-12.,-20.))+sin(vMapUv.x*4.));
      float inland=1.-smoothstep(29.,40.,radius+sin(vMapUv.x*3.)*2.+cos(vMapUv.y*3.));
      diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(lawn,vMapUv*5.85).rgb*vec3(.75,1.12,.72),inland);
      vec3 fallenLeaves=texture2D(litter,vMapUv*15.5).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,fallenLeaves,woods);
      vec2 site=(vMapUv/17.-.5)*vec2(110.,-110.);
      float variation=sin(site.x*.54+sin(site.y*.82))*cos(site.y*.45)+.43*sin(site.x*1.73+site.y*2.17);
      vec3 grassland=texture2D(lawn,vMapUv*9.11+variation*.009).rgb;
      float grove=smoothstep(-.32,1.08,variation+2.*(1.-smoothstep(4.,12.,length(site-vec2(35.,-17.)))));
      diffuseColor.rgb=mix(diffuseColor.rgb,grassland*vec3(.38,.68,.35),grove*(1.-smoothstep(36.,44.,radius)));
      vec2 coverField=texture2D(footpaths,site/110.+.5).rg;
      float trail=coverField.r*2.4;
      vec3 pebbles=texture2D(map,vMapUv*8.7).rgb;
      float grit=dot(pebbles,vec3(.24,.64,.12));
      float shoulder=trail+.15*variation+.37*(grit-.38);
      float worn=1.-smoothstep(.55,1.27,shoulder);
      float rut=1.-smoothstep(.04,.18,abs(trail-.42+.05*variation));
      vec3 earth=mix(texture2D(litter,vMapUv*9.2).rgb,pebbles*vec3(.52,.417,.335),.76);
      diffuseColor.rgb=mix(diffuseColor.rgb,earth*(.95-.25*rut+.13*variation),worn);
      // The fighting clearings have a worn centre and a thicker mat
      // of leaves under the trees, broken by the approach trails.
      float glade=gladeDistance(metres)+variation*1.7+.51*grit;
      float mulch=(1.-smoothstep(8.,15.,glade))*(.49+.43*smoothstep(1.7,5.8,glade))*(1.-.54*worn);
      woods=max(woods,mulch);
      vec3 duff=fallenLeaves*vec3(.69,.78,.57);
      diffuseColor.rgb=mix(diffuseColor.rgb,duff,mulch);
      // Follow the raised beds and irrigation lanes on the western
      // farm. Keep the potting shed approach clear of planted soil.
      vec2 plot=vec2(abs(metres.x+234.),metres.y+18.05);
      vec2 limits=vec2(plot.x-26.,abs(plot.y)-27.);
      float farm=1.-smoothstep(-.3,4.5,max(limits.x,limits.y)+variation+1.7*(grit-.44));
      float rowIndex=clamp(floor((plot.x-7.6)/3.47+.5),0.,5.);
      float bayIndex=clamp(floor((20.55-plot.y)/13.7+.5),0.,3.);
      float rowEdge=abs(plot.x-7.6-3.47*rowIndex)-.81;
      float furrow=max(rowEdge,abs(plot.y-20.55+13.7*bayIndex)-5.18);
      if(metres.x>-234.&&bayIndex<2.&&rowIndex>=bayIndex+2.)furrow=4.;
      float trackDist=min(abs(metres.y-2.5),abs(metres.y+40.));
      furrow=max(furrow,2.1-trackDist);
      float soil=1.-smoothstep(.05,.98,furrow+.24*(grit-.36));
      vec3 groundCover=mix(grassland*vec3(.55,.78,.39),earth*vec3(.87,.72,.57),
        max(worn,smoothstep(-.56,.69,.72*variation+grit)));
      // Wheel ruts run beneath the flowering arches and through the
      // open barn. Keep an uneven strip of grass between the wheels.
      float wheelLine=abs(trackDist-.79+.08*variation+.052*(grit-.5));
      float cartRut=1.-smoothstep(.096,.29,wheelLine);
      float track=1.-smoothstep(1.19,2.09,trackDist+.19*variation);
      groundCover=mix(groundCover,earth*mix(vec3(.91,.75,.54),vec3(.43,.32,.24),cartRut),
        track*(.42+.58*cartRut));
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(groundCover,earth*vec3(.42,.33,.25),soil),farm);
      vec2 groveEdge=abs(metres+vec2(266.,21.))-vec2(6.3,30.);
      float orchard=1.-smoothstep(-1.,4.,max(groveEdge.x,groveEdge.y)+variation*1.7+grit);
      float aisle=1.-smoothstep(.65,1.85,abs(metres.x+266.)+.3*variation);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(grassland*vec3(.57,.74,.36),earth*.85,
        max(aisle,.52*grit)),orchard*(1.-worn));
      float crater=length(site-vec2(20.,-34.));
      float ash=1.-smoothstep(10.,14.,crater+.42*sin(site.x)*cos(site.y));
      vec3 rockAxis=abs(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)))*mat3(viewMatrix));
      rockAxis=pow(rockAxis,vec3(3.));
      rockAxis/=max(.0001,dot(rockAxis,vec3(1.)));
      float altitude=cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y;
      // A broad damp band follows the tide across sand and river gravel.
      // Keep the glossy edge narrow where waves have just drained away.
      float strand=altitude+.086*variation+.18*(grit-.36);
      float damp=(1.-smoothstep(.15,.65,strand))*(1.-ash);
      float tideGloss=(1.-smoothstep(.07,.29,strand))*(1.-ash);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.43,.51,.54),damp);
      float shorePixel=clamp(fwidth(altitude),.008,.09);
      float surfaceFilm=0.;
      if(radius>39.&&altitude<1.12&&ash<.99){
        float beach=smoothstep(39.,42.,radius)*(1.-ash)*(1.-worn)*rockAxis.y;
        float reach=swashHeight(metres,swell);
        float waveline=altitude-reach+.051*(grit-.36)+.019*variation;
        float sheet=1.-smoothstep(-shorePixel,shorePixel,waveline);
        float lace=1.-smoothstep(.006,.026+shorePixel,abs(waveline));
        float flecks=pebbles.g+.22*variation+.19*fallenLeaves.r;
        float bubbles=smoothstep(.22,.58,flecks);
        vec2 drain=vec2(0.);
        if(waveline<.39&&beach>.01)
          drain=drainedFilm(metres,swell,waveline,reach,shorePixel,flecks);
        // A thin layer bridges individual grains as the wave drains.
        // Break up the old crest before the next sheet reaches it.
        lace*=mix(.42,1.,smoothstep(.012,.086,reach));
        float residue=max(drain.x,1.-smoothstep(.018,.116,waveline));
        surfaceFilm=beach*max(sheet,drain.x)*(1.-.72*lace);
        vec3 shallows=mix(diffuseColor.rgb,vec3(.092,.235,.213),.56*sheet);
        shallows*=mix(vec3(1.),vec3(.61,.77,.84),drain.x);
        shallows=mix(shallows,vec3(.69,.85,.82),.46*drain.y);
        shallows=mix(shallows,vec3(.79,.94,.93),(.31+.63*bubbles)*lace+.05*sheet);
        diffuseColor.rgb=mix(diffuseColor.rgb,shallows,beach);
        tideGloss=max(tideGloss,beach*residue);
        tideGloss*=1.-.39*beach*lace;
        // A broken line of dried weed remains above the reach of the surf.
        float wrack=abs(strand-.48-.081*variation);
        float driftBand=(1.-smoothstep(.014,.116,wrack))*smoothstep(.18,.65,grit+.29*variation);
        diffuseColor.rgb=mix(diffuseColor.rgb,fallenLeaves*vec3(.51,.43,.23),beach*driftBand*.82);
      }
      float scree=smoothstep(.035,.51,1.-rockAxis.y)*(1.-ash)*(1.-worn);
      vec3 basal=texture2D(lavaRock,site*1.27).rgb*rockAxis.y;
      basal+=texture2D(lavaRock,vec2(metres.x,altitude)*.148).rgb*rockAxis.z;
      basal+=texture2D(lavaRock,vec2(metres.y,altitude)*.148).rgb*rockAxis.x;
      diffuseColor.rgb=mix(diffuseColor.rgb,basal*vec3(.89,.81,.68),scree*.73);
      vec3 fracture=texture2D(lavaRock,site*4.88+basal.rg*.09).rgb;
      vec2 ridge=site-vec2(20.,-34.);
      float flow=atan(ridge.y,ridge.x)*4.+variation*.31+.29*sin(crater*1.8)+.83*fracture.r;
      float channel=abs(sin(flow));
      float split=abs(sin(flow+.44*sin(crater*3.)+basal.g));
      float edge=min(channel,split+.067);
      float crust=1.-smoothstep(3.2,9.6,crater+1.9*variation);
      float core=crust*(1.-smoothstep(.013,.103,edge))*(.72+.28*sin(swell*2.-crater*4.+fracture.r*8.));
      float cooling=crust*(1.-smoothstep(.04,.28,edge));
      vec3 rockColor=basal*vec3(.35,.34,.37)*(.59+1.64*fracture.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,rockColor,ash);
      totalEmissiveRadiance+=cooling*vec3(.31,.022,.003)+core*core*vec3(4.8,.55,.022);
      if(crater<3.){
        float bank=1.-smoothstep(1.63,2.43,crater+.16*variation+.34*(fracture.r-.24));
        vec2 drift=vec2(sin(1.63*ridge.y+swell*.51),cos(2.17*ridge.x+swell*.39));
        float gap=plateGap(ridge*1.95+.139*drift+.27*fracture.rg,swell);
        float vent=1.-smoothstep(.008,.126,gap);
        float pulse=.79+.21*sin(swell*2.3+ridge.x*4.+ridge.y*6.+fracture.r*14.);
        vec3 melt=vec3(4.9,.57,.025)*vent*vent*pulse+vec3(2.,1.28,.22)*pow(vent,7.);
        melt+=vec3(.46,.042,.004)*(1.-smoothstep(.03,.43,gap))*pulse;
        totalEmissiveRadiance=mix(totalEmissiveRadiance,melt,bank);
        diffuseColor.rgb=mix(diffuseColor.rgb,rockColor*.43,bank);
      }
      vec2 mouth=metres-vec2(130.,-221.);
      if(mouth.x<0.&&crater<14.){
        float u=(atan(-mouth.x,mouth.y)-.19)/2.65;
        float progress=clamp(u,0.,1.);
        float span=length(mouth);
        float verge=length(vec2(span-79.+41.*progress,(u-progress)*2.65*span));
        float path=1.-smoothstep(1.96,3.47,verge+.9*(grit-.4)+.19*variation);
        vec3 clinker=mix(earth,basal, .44)*vec3(.78,.66,.56);
        diffuseColor.rgb=mix(diffuseColor.rgb,clinker,path);
        totalEmissiveRadiance*=smoothstep(2.95,4.73,verge);
      }
      if(crater<4.2||mouth.y>0.&&mouth.y<73.&&abs(mouth.x)<6.4)totalEmissiveRadiance=vec3(0.);
      float roadDist=abs(length(site)-20.-1.2*sin(atan(site.y,site.x)*4.)+4.*(1.-smoothstep(0.,11.,length(site-vec2(-12.,20.)))));
      float spur=max(abs(site.y+9.),max(20.-site.x,site.x-26.));
      float route=min(roadDist,min(max(abs(site.x-16.),15.-site.y),spur));
      route=min(route,min(pathDistance(site,vec2(-16.,-11.),vec2(-27.,-18.)),pathDistance(site,vec2(2.,-20.),vec2(13.,-20.))));
      vec2 yard=(abs(metres-vec2(-136.5,-124.))-vec2(24.,27.))*.35;
      vec2 docks=abs(site-vec2(17.,34.65))-vec2(6.78,3.3);
      float concrete=1.-smoothstep(-.2,.85,min(max(yard.x,yard.y),max(docks.x,docks.y))+.1*variation);
      diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(asphalt,site*1.31).rgb*vec3(1.12,1.05,.95),concrete);
      float lane=min(pathDistance(metres,vec2(-234.,64.),vec2(-234.,-51.)),
        min(pathDistance(metres,vec2(-234.,-51.),vec2(-152.,-103.)),
            pathDistance(metres,vec2(-136.5,-149.),vec2(-104.,-196.))));
      float pathEdge=1.-smoothstep(1.66,2.92,lane+.61*grit+.21*variation);
      float ruts=1.-.2*(1.-smoothstep(.04,.19,abs(lane-1.15+.08*variation)));
      diffuseColor.rgb=mix(diffuseColor.rgb,earth*ruts*vec3(1.2,.98,.73),pathEdge*(1.-concrete));
      route*=2.57;
      float paved=(1.-smoothstep(1.22,1.57,route))*(1.-smoothstep(33.,36.,length(site)));
      vec3 tar=texture2D(asphalt,site*1.02).rgb*.56;
      float tracks=1.-smoothstep(.03,.23,abs(route-.58+.04*variation));
      tar*=1.-.23*tracks+.085*variation;
      float gravel=1.-smoothstep(1.3,1.84,route+.15*variation+.18*grit);
      diffuseColor.rgb=mix(diffuseColor.rgb,earth*.68,gravel*(1.-concrete)*(1.-smoothstep(33.,36.,radius)));
      float stripe=(1.-smoothstep(.025,.06,abs(route-1.06)))*(1.-concrete);
      diffuseColor.rgb=mix(diffuseColor.rgb,tar+vec3(.39,.32,.21)*stripe*smoothstep(.03,.19,tar.r+.06*variation),paved);
      // The loading apron carries paired wheel marks into the bays.
      // Filter the narrow joints and worn paint in distant map views.
      vec2 apron=metres-vec2(-136.5,-105.1);
      float footprint=max(fwidth(apron.x),fwidth(apron.y));
      if(abs(apron.x)<24.&&abs(apron.y)<14.&&footprint<.38){
        float aa=clamp(footprint,.002,.21);
        float detail=1.-smoothstep(.085,.38,aa);
        vec2 panel=abs(fract(apron/vec2(4.55,3.8)+.5)-.5)*vec2(4.55,3.8);
        float joint=1.-smoothstep(.007,.018+aa,min(panel.x,panel.y));
        float bend=length(vec2(abs(apron.x)-8.6,apron.y+6.6));
        float straight=abs(abs(apron.x)-1.04);
        float turn=abs(abs(bend-8.6)-1.04);
        float tyre=mix(straight,turn,smoothstep(-6.9,-6.3,apron.y));
        float rubber=(1.-smoothstep(.114,.27+aa,tyre+.026*variation))
          *(1.-smoothstep(8.35,9.3,abs(apron.x)));
        float scuff=smoothstep(.08,.45,grit+.18*variation);
        float caution=abs(apron.y-1.42);
        float stripeEdge=abs(fract((apron.x+.65*apron.y)*1.23)-.5);
        float hatch=(1.-smoothstep(.19,.195+aa,stripeEdge))*(1.-smoothstep(.62,.64+aa,caution));
        float stopLine=1.-smoothstep(.04,.05+aa,abs(caution-.74));
        float paint=max(hatch,stopLine)*smoothstep(2.4,2.53,abs(apron.x))*
          (1.-smoothstep(16.55,16.67,abs(apron.x)));
        float blend=(1.-smoothstep(11.,14.,abs(apron.y)))*(1.-smoothstep(21.,24.,abs(apron.x)));
        vec3 finish=mix(diffuseColor.rgb,vec3(.61,.331,.054),paint*scuff*detail*.82);
        finish*=1.-.39*joint*detail-.38*rubber*(.53+.47*scuff);
        diffuseColor.rgb=mix(diffuseColor.rgb,finish,blend);
      }

      // The breeze leaves short, asymmetric crests above the wash.
      // Lower down, water returning to sea cuts longer grooves along
      // the beach. Keep both fields stationary as the tide covers them.
      vec2 sandSlope=vec2(0.);
      float loose=smoothstep(40.,42.,radius)*(1.-smoothstep(1.65,2.77,altitude));
      loose*=rockAxis.y*(1.-max(max(paved,concrete),max(ash,worn)));
      loose*=(1.-max(orchard,farm))*(1.-pathEdge)*(1.-tideGloss);
      // Stems trap dry litter and interrupt wind ripples. Use the same
      // grass footprints at a distance after the blades have faded out.
      float roots=smoothstep(.04,.89,coverField.g*(.86+.64*grit+.18*variation));
      roots*=loose*smoothstep(.31,.72,strand);
      vec3 thatch=mix(fallenLeaves*vec3(.83,.73,.39),grassland*vec3(.71,.74,.36),.59);
      diffuseColor.rgb=mix(diffuseColor.rgb,thatch,.72*roots);
      loose*=1.-.91*roots;
      loose*=1.-smoothstep(.034,.12,footprint);
      if(loose>.001){
        vec2 windDir=vec2(.85,.527);
        float downwind=dot(metres,windDir);
        float acrossWind=dot(metres,vec2(-windDir.y,windDir.x));
        float curl=sin(1.57*acrossWind+.29*downwind);
        float train=downwind*21.6+2.6*curl+1.24*sin(4.1*acrossWind+.72*downwind);
        float ridgelet=sin(train+.38*sin(train)+.73*grit);
        float drySand=smoothstep(.22,.7,strand);
        float pocket=smoothstep(-.56,.54,variation+.31*curl+.74*(grit-.34));
        float crest=drySand*pocket*(1.-smoothstep(.016,.061,footprint));
        vec2 radial=normalize(metres);
        float washLine=length(metres)*11.8+3.1*variation+.82*sin(acrossWind*2.7)+1.2*grit;
        float wetSand=(1.-drySand)*smoothstep(.04,.26,altitude);
        float lee=crest*ridgelet+wetSand*sin(washLine);
        diffuseColor.rgb*=1.+loose*(.093*lee-.062*abs(lee));
        sandSlope=loose*(windDir*(.142*crest*cos(train)*(1.+.38*cos(train)))+
          radial*(.092*wetSand*cos(washLine)));
      }
      // Fights on open ground get a lawn under the thick grass.
      float sward=turf.w*(1.-smoothstep(turf.z-1.,turf.z+4.,length(metres-turf.xy)+variation));
      // Shaded moss and roots, so no bare soil shows between the blades.
      vec3 moss=mix(grassland,vec3(dot(grassland,vec3(.36,.5,.14))),.7)*vec3(.34,.7,.19);
      // The blades stop some way out. From there on the ground takes over
      // their sunny green, or the lawn seems to end at a dark line.
      float beyond=smoothstep(${low?"5.,8.":"10.,17."},distance(metres,cameraPosition.xz));
      moss=mix(moss,grassland*vec3(.67,1.24,.48)+vec3(.007,.024,0.),beyond);
      diffuseColor.rgb=mix(diffuseColor.rgb,moss*(.76+.42*grit),.95*sward);
      sandSlope*=1.-sward;surfaceFilm*=1.-sward;tideGloss*=1.-sward;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      normal=normalize(normal-mat3(viewMatrix)*vec3(sandSlope.x,0.,sandSlope.y));
      if(surfaceFilm>.001)
        normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.65*surfaceFilm));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.31,tideGloss*(1.-max(paved,concrete)));
      roughnessFactor=mix(roughnessFactor,.155,surfaceFilm*(1.-max(paved,concrete)));
    `).replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv ).xyz','mix(mix(mix(mix(mix(texture2D(normalMap,vNormalMapUv*6.5).xyz,texture2D(lawnN,vMapUv*5.85).xyz,inland),texture2D(litterN,vMapUv*15.5).xyz,woods),texture2D(normalMap,vNormalMapUv*1.37).xyz,worn),texture2D(roadN,site*1.02).xyz,max(paved,concrete)),texture2D(basalt,site*1.27).xyz,ash)'))
  }
  const ground=new T.PlaneGeometry(110,110,240,240).rotateX(-PI/2)
  const pos=ground.attributes.position
  for(let i=0;i<pos.count;i++)pos.setY(i,groundLevel(pos.getX(i),pos.getZ(i)))
  terrain=pos
  ground.computeVertexNormals()
  const beachBed=landscape(scene,sand)
  const outer=highlands(scene,rock,grass,low,sand.map,runup,asphalt)
  const tunnel=[]
  const mountain=caldera(scene,rock,low,tunnel)
  const reef=new T.IcosahedronGeometry(1,low?2:4)
  const crag=new T.IcosahedronGeometry(1,low?4:8)
  const headwall=new T.IcosahedronGeometry(1,low?7:13)
  const outcrop=g=>g===reef||g===crag||g===headwall
  let blade
  const batches=new Map(),blocks=[],dummy=new T.Object3D()
  // Keep the dry banks between the arch piers open. Use the same
  // contact and sliding response as the rest of the island masonry.
  for(const station of archStations)for(const side of [-1,1])
    blocks.push({x:side*archRadius,z:summitZ+station,w:5.6,d:6,metric:true})
  for(const stone of fallenArch)
    blocks.push({x:stone.x,z:summitZ+stone.y,w:3.85,d:stone.z,metric:true})
  // The root and growing tip stay on the planted axis. Curve only the
  // exposed shaft so the collision footprint and moving fronds still meet it.
  function palmStem(low){
    const sides=low?8:12,steps=low?18:36
    const stem=new T.CylinderGeometry(.65,1,1,sides,steps)
    const p=stem.attributes.position
    const tone=[]
    function centre(t){
      const u=T.MathUtils.smoothstep(t,.22,1)
      return Math.sin(Math.PI*u)
    }
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)+.5,x=p.getX(i),z=p.getZ(i)
      const bend=centre(t)
      const collar=T.MathUtils.smoothstep(t,.79,.97)
      const base=1-T.MathUtils.smoothstep(t,.06,.22)
      const scar=Math.cos(t*9*Math.PI*2+.73*x+.42*z)
      const flare=1+.44*collar+.68*base+.042*scar
      p.setXYZ(i,x*flare-1.09*bend,t-.5,z*flare+.34*bend*Math.sin(5*t))
      const light=1-.29*base-.31*collar+.078*scar
      tone.push(light,light,light)
    }
    // Old frond bases spiral up the shaft. Each flares from a buried
    // heel to a folded dry lip, narrower on the wind-worn side.
    const xyz=Array.from(p.array),uv=Array.from(stem.attributes.uv.array)
    const indices=Array.from(stem.index.array)
    const count=low?11:21
    for(let i=0;i<count;i++){
      const yaw=2.4*i,start=.804+.148*i/count
      const width=.63+.12*Math.sin(7*i)
      const reach=1.34+.36*Math.cos(i*13.4)+.38*i/count
      const first=xyz.length/3
      for(let row=0;row<3;row++)for(let j=-1;j<=1;j++){
        const a=yaw+j*width*(row===2?.62:1)
        const t=start+row*.023+(row===2?.007*Math.sin(i+3*j):0)
        const r=[.56,1.08,reach][row]*(1-.16*Math.abs(j))
        const bend=centre(t)
        xyz.push(Math.sin(a)*r-1.09*bend,t-.5,Math.cos(a)*r+.34*bend*Math.sin(5*t))
        uv.push(.34+j*.12+.09*Math.sin(i),t)
        const light=(.52+.28*row)*(1+.18*Math.cos(4*i))
        tone.push(light,light*.87,light*.67)
        if(row&&j>-1){
          const k=first+row*3+j+1
          indices.push(k-4,k-3,k,k-4,k,k-1)
        }
      }
    }
    stem.clearGroups()
    stem.setIndex(indices)
    stem.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    stem.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    stem.setAttribute('color',new T.Float32BufferAttribute(tone,3))
    stem.deleteAttribute('normal')
    stem.computeVertexNormals()
    // The wrap in the bark texture duplicates a vertex at each ring.
    const normals=stem.attributes.normal
    for(let i=0;i<=steps;i++){
      const a=i*(sides+1),b=a+sides
      const n=new T.Vector3().fromBufferAttribute(normals,a)
        .add(new T.Vector3().fromBufferAttribute(normals,b)).normalize()
      normals.setXYZ(a,n.x,n.y,n.z)
      normals.setXYZ(b,n.x,n.y,n.z)
    }
    // Both mesh resolutions have rings at these heights. Retain the
    // bowed centreline and the widest bark at each sampled ring.
    const rings=stem.userData.rings=[]
    for(let i=0;i<=9;i++){
      const t=i/9,bend=centre(t)
      const axis=new V(-1.09*bend,t-.5,.34*bend*Math.sin(5*t))
      const start=(9-i)*(steps/9)*(sides+1)
      let radius=0
      for(let j=start;j<start+sides;j++)
        radius=Math.max(radius,hypot(xyz[3*j]-axis.x,xyz[3*j+2]-axis.z))
      rings.push({axis,radius})
    }
    return stem
  }
  const box=new T.BoxGeometry(),stone=new T.DodecahedronGeometry(1,1),log=palmStem(low)
  function stemRings(){
    // Use the exact transform just submitted for this trunk, including
    // its buried section, lean and world-space planting offset.
    return log.userData.rings.map(({axis,radius})=>({
      point:axis.clone().applyMatrix4(dummy.matrix),radius:radius*dummy.scale.x
    }))
  }
  let palmShift=null
  function add(g,c,x,y,z,w,h,d,ry=0,rz=0){
    if(g===blade&&nearPlanks(x,z))return
    if(palmShift){
      x+=palmShift.x;y+=palmShift.y;z+=palmShift.z
    }else{
      const base=triangleFloor(x,z)
      x*=scale;z*=scale
      if(outcrop(g)){w*=scale;d*=scale;h*=3}
      else{
        if(Math.hypot(x-130,z+221)<78||corridor(x,z))return
        y+=earth(x,z)-base
      }
    }
    place(g,c,x,y,z,w,h,d,ry,rz)
  }
  function place(g,c,x,y,z,w,h,d,ry,rz=0){
    if(!batches.has(g))batches.set(g,[])
    dummy.position.set(x,y,z);dummy.rotation.set(0,ry,rz);dummy.scale.set(w,h,d);dummy.updateMatrix()
    batches.get(g).push([dummy.matrix.clone(),new T.Color(c)])
  }
  // A curved rib and paired, tapered leaflets form one palm frond.
  const frond=new T.BufferGeometry(),leafPoints=[],leafColors=[],leafUV=[],faces=[]
  const leafCentres=[],leafExtents=[]
  function leaflet(x,y,z,light,u=0,v=0){
    leafPoints.push(x,y,z)
    leafUV.push(u,v)
    leafColors.push(light,light*.98,light*.84)
    return leafPoints.length/3-1
  }
  const ribs=low?15:22
  // Fit each side separately. One large sphere around both tips would
  // steer the camera away from open air below the midrib.
  const fanSamples=Array.from({length:12},()=>[])
  for(let i=0;i<=ribs;i++){
    const f=i/ribs,x=f*3.15,y=2.46*f-3.06*f*f
    const stem=.036*(1-f)+.009
    const l=leaflet(x,y,-stem,.69+.39*f),r=leaflet(x,y,stem,.69+.39*f)
    leafCentres.push(x,y,0,x,y,0)
    leafExtents.push(0,0,stem,0,0,stem)
    if(i===ribs)break
    for(const side of [-1,1]){
      const angle=7*i+side*2
      const wear=sin(4.79*i+side*.83)**12
      const reach=(.12+.61*sin(PI*f)**.72)*(.94+.12*sin(angle))*(1-.33*wear)
      const droop=reach*(.45+.19*cos(angle))
      // Share the next rib point exactly. A tangent approximation
      // leaves a sliver of daylight at the root on the larger palms.
      const nextF=(i+1)/ribs,width=nextF*3.15-x
      const sweep=.15+.3*reach+.06*cos(angle)
      const light=.74+.37*f+.12*sin(angle*.57)-.16*wear
      const a=leaflet(x,y,0,light*.87,0,0)
      const b=leaflet(nextF*3.15,2.46*nextF-3.06*nextF*nextF,0,light,1,0)
      const c=leaflet(x+sweep*.59,y+.043-droop*.18,side*reach*.54,light*1.19,0,.54)
      const d=leaflet(x+sweep*.59+width*.66,y-droop*.22,side*reach*.54,light,1,.54)
      const e=leaflet(x+sweep,y-droop,side*reach,light*(.82-.21*wear),.5,1)
      if(low)faces.push(a,b,c,c,b,d,c,d,e)
      else{
        // A folded blade has two planes facing the sun. Twist the
        // ridge down with the tapered tip, keeping its base on the rib.
        const fold=width*(.12+.16*sin(angle*1.83)**2)
        // Split the normals at the crease so the two faces catch the
        // afternoon light separately even when viewed edge-on.
        const ridgeX=x+sweep*.59+width*.33,ridgeY=y+.022-droop*.2+fold
        const ridge=leaflet(ridgeX,ridgeY,side*reach*.54,light*1.14,.5,.54)
        const back=leaflet(ridgeX,ridgeY,side*reach*.54,light*1.14,.5,.54)
        faces.push(a,b,ridge,a,ridge,c,back,b,d,c,ridge,e,back,d,e)
      }
      const sample=fanSamples[2*Math.floor(f*6)+(side>0?1:0)]
      for(let j=a*3;j<leafPoints.length;j+=3)
        sample.push(new V().fromArray(leafPoints,j))
      // All corners of this blade share one proximity sample. Leave
      // the long central stalk continuous through neighbouring blades.
      const cx=x+sweep*.59+width*.33,cy=y+.022-droop*.2,cz=side*reach*.54
      let ex=0,ey=0,ez=0
      for(let j=a*3;j<leafPoints.length;j+=3){
        // The shader samples the gust at the centre, but each corner
        // bends at its own x. Bound the difference in flex and phase
        // before projecting the entire moving blade onto the near plane.
        const px=leafPoints[j],dx=Math.abs(px-cx)
        const flexDelta=.1*Math.abs(px*px-cx*cx)
        const phaseDelta=.1*cx*cx*dx
        ex=Math.max(ex,dx)
        ey=Math.max(ey,Math.abs(leafPoints[j+1]-cy)+.236*flexDelta+
          .246*phaseDelta+.087*Math.abs(leafPoints[j+2]))
        ez=Math.max(ez,Math.abs(leafPoints[j+2]-cz)+.230*flexDelta+.231*phaseDelta)
      }
      for(let j=a;j<leafPoints.length/3;j++){
        leafCentres.push(cx,cy,cz)
        leafExtents.push(ex,ey,ez)
      }
    }
    const next=leafPoints.length/3
    faces.push(l,r,next,r,next+1,next)
  }
  frond.setAttribute('position',new T.Float32BufferAttribute(leafPoints,3))
  frond.setAttribute('color',new T.Float32BufferAttribute(leafColors,3))
  frond.setAttribute('uv',new T.Float32BufferAttribute(leafUV,2))
  frond.setAttribute('bladeCentre',new T.Float32BufferAttribute(leafCentres,3))
  frond.setAttribute('bladeExtent',new T.Float32BufferAttribute(leafExtents,3))
  frond.setIndex(faces)
  frond.computeVertexNormals()
  // Instance bounds are built from the resting frond. Include the
  // wind excursion before batching so tips can enter the frame first.
  frond.computeBoundingSphere()
  // Peak gust is .55+.72+.22. Enclose the lift, crosswind and
  // twist at every vertex, including the stalk past the last leaflet.
  // Cache these local corners once for the eight poolside crowns.
  const windCorners=[],windPoint=new V()
  for(let j=0;j<leafPoints.length;j+=3){
    const x=leafPoints[j],y=leafPoints[j+1],z=leafPoints[j+2]
    const dy=.0236*x*x+.087*Math.abs(z),dz=.023*x*x
    for(const v of [y-dy,y+dy])for(const w of [z-dz,z+dz]){
      windCorners.push(x,v,w)
      const reach=windPoint.set(x,v,w).distanceTo(frond.boundingSphere.center)
      frond.boundingSphere.radius=Math.max(frond.boundingSphere.radius,reach)
    }
  }
  // Build once from the same folds, tapered tips and worn edges seen
  // in this quality setting. Leave a small allowance for tip flutter.
  const fanBounds=fanSamples.map(points=>{
    const bound=new T.Sphere().setFromPoints(points)
    bound.radius+=.035+.13*(bound.center.x/3.15)**2
    return bound
  })
  function crownLeaves(x,y,z,size,angle,count,tints,bounds=null){
    const fans=[]
    // Young spears stand above the spreading fans. Older leaves
    // droop below them, keeping the trunk junction in shade.
    for(let i=0;i<count;i++){
      const age=i/(count-1)
      const scale=size*(.91+.14*sin(i*7+x))*(.59+.41*T.MathUtils.smoothstep(age,0,.24))
      const elevation=.71-.98*age+.48*(1-T.MathUtils.smoothstep(age,0,.2))
        -.31*T.MathUtils.smoothstep(age,.79,1)+.052*cos(i*13+z)
      const tint=i<2?0x93aa49:i===count-1?0x96783d:tints[i%3]
      add(frond,tint,x,y,z,scale,scale,scale,i*2.4+angle,elevation)
      // Sample the low fans with their actual planting transform.
      // Leave the wind to the blade shader so gusts cannot shake the view.
      if(bounds)for(let j=0;j<windCorners.length;j+=3)
        bounds.expandByPoint(windPoint.fromArray(windCorners,j).applyMatrix4(dummy.matrix))
      if(age>.49)for(const bound of fanBounds){
        const point=bound.center.clone().applyMatrix4(dummy.matrix)
        const radius=scale*bound.radius
        fans.push({point,radius})
      }
    }
    return fans
  }
  function absRoad(x,z){
    return Math.min(Math.abs(hypot(x,z)-20-1.2*sin(Math.atan2(z,x)*4)+4*(1-T.MathUtils.smoothstep(hypot(x+12,z-20),0,11))),Math.max(Math.abs(x-16),26-z),Math.max(Math.abs(z+16),23-x))
  }
  function palm(x,z,size){
    if(Math.abs(Math.abs(x)-14.5)<4&&Math.abs(z)<12||Math.abs(x+12)<5.5&&Math.abs(z-fallsBridgeZ)<2)return
    if(x< -14&&x> -29&&z< -9&&z> -26||x< -30&&z> -10&&z<15||x< -16&&x> -32&&z>22&&z<30)return
    if(Math.abs(x-21)<3.6&&Math.abs(z+4)<3.4)return
    if(bank(x,z)<2.2||absRoad(x,z)<1.55||hypot(x-20,z+34)<12||hypot(x,z)<16||hypot(x-16,z-36)<8)return
    const y=height(x,z),r=random()*tau,h=5.6*size
    // Keep the clear corridor between the bunker doors and their
    // approach free of palm trunks. Preserve the seeded layout elsewhere.
    if(x> -26&&x< -16&&z< -26&&z> -27.5)return
    if(x>26&&x<40&&z>10&&z<25||paths.distance(x,z)<1.18)return
    if(corridor(x*scale,z*scale))return
    palmShift=new V(x*(scale-1),earth(x*scale,z*scale)-y,z*(scale-1))
    // Anchor the lean at the collision footprint and bury the flared
    // base across the downhill side of the terrain triangle.
    const dx=-Math.tan(.11)*cos(r),dz=Math.tan(.11)*sin(r)
    const sink=.49+Math.max(0,y-Math.min(height(x-.33,z),height(x+.33,z),height(x,z-.33),height(x,z+.33)))
    const mid=(h-sink)*.5
    add(log,0xc1a98e,x+dx*mid,y+mid,z+dz*mid,.21,(h+sink)/cos(.11),.21,r,.11)
    const rings=stemRings()
    const fans=crownLeaves(x+dx*h,y+h,z+dz*h,size,r,11,[0x416829,0x538029,0x799936])
    blocks.push({x,z,w:.16,d:.16,natural:true,palm:true,
      stem:{dx,dz,base:y+palmShift.y,height:h,radius:.21,rings,fans}})
    palmShift=null
  }
  for(let i=0;i<98;i++){
    let a=i*2.4,r=31+random()*12
    if(i%4===0)r=14+random()*17
    if(hypot(sin(a)*r+12,cos(a)*r-20)<16)continue
    palm(sin(a)*r,cos(a)*r,.7+random()*.65)
  }
  for(let i=0;i<40;i++)palm(28+random()*10,-22+random()*15,.65+random()*.75)
  // Short inner growth and long bent outer leaves share a dark root.
  const blades=[],bladeTint=[]
  for(let i=0;i<(low?10:19);i++){
    const a=i*2.4,radius=.045+.174*(i*.75487%1)
    const x=sin(a)*radius,z=cos(a)*radius,h=.17+.226*sin(i*2.3)**2
    const w=.012+.01*cos(i)**2,dx=cos(a)*w,dz=-sin(a)*w
    const l=new V(x-dx,0,z-dz),r=new V(x+dx,0,z+dz)
    const m=new V(x*1.37,h*.71,z*1.37)
    const ml=m.clone().add(new V(-dx*.65,0,-dz*.65)),mr=m.clone().add(new V(dx*.65,0,dz*.65))
    blades.push(l,r,ml,r,mr,ml,ml,mr,new V(2.15*x+.05,h*(1.14-1.2*radius),2.15*z))
    const tint=.82+.29*sin(i*6.7)**2
    for(const light of [.21,.21,.91,.21,.91,.91,.91,.91,1.51])
      bladeTint.push(light*tint,light,light*(.63+.27*tint))
  }
  blade=new T.BufferGeometry().setFromPoints(blades)
  blade.setAttribute('color',new T.Float32BufferAttribute(bladeTint,3))
  blade.computeVertexNormals()
  for(let i=0;i<(low?3200:10500);i++){
    const a=random()*tau,r=10+random()*25,x=r*sin(a),z=r*cos(a)
    if(gallery(x,z)!=null)continue
    if(Math.abs(x+21)<6.7&&Math.abs(z+18.75)<7.2||Math.abs(x-17)<7&&z>31)continue
    if(Math.abs(x-30)<2.85&&Math.abs(z-18.5)<6.9)continue
    if(paths.distance(x,z)<.87)continue
    if(Math.abs(x-21)<3.25&&Math.abs(z+4)<3.1)continue
    if(bank(x,z)>1.65&&absRoad(x,z)>1.55&&hypot(x-20,z+34)>12&&hypot(x+12,z-20)>4&&sin(x*.5)+cos(z*.55)>-.5)add(blade,random()<.5?0x58622a:0x85833e,x,height(x,z)-.04,z,1,random()+.25,1,random()*tau)
  }
  // Broken basalt reefs with scattered talus on the exposed slopes.
  for(const shelf of [reef,crag,headwall]){
    const verts=shelf.attributes.position
    for(let i=0;i<verts.count;i++){
      const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i)
      const seam=y+.18*x-.11*z
      const k=1+.135*cos(4*x-6*z)+.09*sin(9*y+3*z)+.044*cos(21*seam+3*x)
      let cap=.69+.12*x+.053*sin(8*z+2*x)
      let width=k
      if(shelf===crag){
        // A broken spine with two tilted beds and a cleft between them.
        // Taper the joint out before it reaches the submerged base.
        const joint=x+.31*z+.08*sin(5*z)
        const cleft=Math.exp(-42*joint*joint)
        const ledge=T.MathUtils.smoothstep(z-.35*x,-.23,-.04)
        const crest=T.MathUtils.smoothstep(y,.03,.69)
        cap+=.16-.24*ledge-.29*cleft+.074*cos(7*x+5*z)
        width*=1-crest*(.15+.13*cleft-.048*sin(13*seam))
      }
      if(shelf===headwall){
        // A stepped ridge split by two steep joints. The lower bed
        // recedes under the lip where wave action hollows the face.
        const cut=x-.29*z+.065*sin(6*z+2*y)
        const joint=Math.exp(-66*cut*cut)+.58*Math.exp(-115*(cut+.48)**2)
        const bed=y+.14*z-.09*x+.029*sin(11*z-5*x)
        const weather=T.MathUtils.smoothstep(y,-.38,.54)
        const hollow=Math.exp(-61*(bed-.06)**2)
        const step=T.MathUtils.smoothstep(bed,.31,.43)
        width=(1+.09*sin(5*x+3*z)+.05*cos(14*bed+4*x)+.021*cos(26*z-8*y))
          *(1-.115*hollow-.065*step-.18*joint*weather)
        cap=.79-.16*x+.07*z+.057*cos(9*x+6*z)-.22*joint
        const top=Math.min(y,cap)-.032*Math.exp(-15*Math.abs(y-cap))
        verts.setXYZ(i,x*width-.14*y,top+.018*sin(19*x-11*z)*weather,z*width+.07*y)
      }else verts.setXYZ(i,x*width+.21*y,Math.min(y,cap)*(.74+.26*k),z*width)
    }
    toCreasedNormals(shelf,shelf===headwall?1.09:.89)
  }
  const bankMaps={bankRock:{value:null},bankRelief:{value:null},scanReady:{value:0},swellBands:{value:null}}
  const bankFinish=bankMaterial(bankMaps)
  const tidal=rock.clone()
  tidal.onBeforeCompile=shader=>{
    // Keep strata and tidal staining at the same scale on everything
    // from loose stones to the large outcrops at the western shore.
    shader.uniforms.reefTime=wind
    Object.assign(shader.uniforms,bankMaps)
    shader.uniforms.beachBed={value:beachBed}
    shader.uniforms.duneSand={value:sand.map}
    shader.fragmentShader=rockScan+runup+recedingSurf+'uniform float reefTime; uniform sampler2D beachBed,duneSand;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 site=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      vec3 face=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz);
      vec3 weights=pow(abs(face),vec3(4.));
      weights/=max(.001,weights.x+weights.y+weights.z);
      vec3 stone=texture2D(map,site.zy*.47).rgb*weights.x+
                 texture2D(map,site.xz*.47).rgb*weights.y+
                 texture2D(map,site.xy*.47).rgb*weights.z;
      vec3 grain=texture2D(map,site.xz*1.12+site.y*vec2(.31,.78)).rgb;
      float bed=site.y+.17*site.x-.066*site.z+.13*grain.g+.047*sin(site.x*2.4);
      float strata=bed*2.4+.22*sin(bed*3.1+grain.g);
      float vein=(1.-smoothstep(.015,.091,abs(fract(strata)-.5)))*(1.-smoothstep(.07,.46,fwidth(strata)));
        float reefReach=swashHeight(site.xz,reefTime);
        float waterline=site.y-reefReach+.12*(grain.g-.32);
        float reefPixel=clamp(fwidth(site.y),.008,.09);
        float wash=1.-smoothstep(.018,.19,waterline);
        vec2 runoff=vec2(0.);
        if(waterline<.39&&waterline>-.1&&length(site.xz)>250.){
          runoff=drainedFilm(site.xz,reefTime,waterline,reefReach,reefPixel,grain.g+.23*stone.r);
          wash=max(wash,runoff.x);
        }
        float wet=max(wash,.82*(1.-smoothstep(.16,.83,site.y+.21*grain.g)));
      float moss=smoothstep(.23,.62,grain.g+.18*stone.g)*smoothstep(.21,.82,face.y);
      vec3 base=stone*(.91+1.31*grain.g)*vec3(1.19,1.28,1.36);
      // Broken bedding planes cut across several metres of cliff.
      // A second, steeper joint terminates where it meets a softer bed.
      vec2 blockUV=vec2(dot(site.xz,vec2(.073,.051)),site.y*.091-site.z*.038);
      vec3 mineral=texture2D(map,blockUV).rgb;
      // Keep high-frequency grit out of the fracture coordinates.
      // Small variations there can flip a normal across a single pixel.
      float bedding=.43*(site.y+.17*site.x-.066*site.z)+mineral.r*.22+
        .107*sin(.72*site.z+.44*site.x);
      float joint=dot(site,vec3(.236,-.092,.157))+.19*mineral.g+.091*sin(2.4*bedding);
      vec2 planes=vec2(bedding,joint);
      vec2 seams=fract(planes+.5)-.5;
      vec2 resolution=max(fwidth(planes),vec2(.0001));
      // Integrate the groove over the pixel footprint. Its two sides
      // cancel in the normal when neither edge is individually visible.
      vec2 radius=.5*resolution+vec2(.014);
      vec2 lo=seams-radius,hi=seams+radius;
      vec2 strength=1.-smoothstep(vec2(.038),vec2(.14),resolution);
      vec2 cuts=(clamp(hi,-.022,.022)-clamp(lo,-.022,.022))/(2.*radius)*strength;
      vec2 slope=(min(abs(hi),vec2(.035))-min(abs(lo),vec2(.035)))/(2.*radius);
      slope*=1.-smoothstep(vec2(.009),vec2(.042),resolution);
      float weather=smoothstep(.09,.38,mineral.g+.21*stone.g);
      float ledges=cuts.x*(.51+.49*weather);
      float fracture=cuts.y*smoothstep(.03,.19,abs(seams.x))*(1.-weather*.6);
      float shale=smoothstep(-.46,.34,sin(3.9*bedding+mineral.r*2.7)+.4*weather);
      float exposed=smoothstep(.24,1.2,site.y)*(1.-smoothstep(62.,145.,length(vViewPosition)));
      base*=mix(vec3(1.),mix(vec3(.62,.79,.92),vec3(1.18,1.09,.92),shale),exposed);
      base*=1.-exposed*(.52*ledges+.64*fracture);
      // A chipped upper edge catches the light above each recess.
      float rim=(clamp(hi.x,.024,.062)-clamp(lo.x,.024,.062))/(2.*radius.x);
      base+=vec3(.054,.047,.038)*rim*weather*strength.x*exposed;
      base=mix(base,vec3(.117,.158,.053)*(.51+grain.g),moss*.78);
      vec3 scanRelief=vec3(0.);
      float scanMix=scanReady*(1.-smoothstep(27.,78.,length(vViewPosition)));
      if(scanMix>0.){
        float growth;
        vec3 scanned=scanBed(site,face,weights,waterline,.42,0.,scanRelief,growth);
        base=mix(base,scanned*(1.-.41*ledges-.52*fracture),scanMix*(.48+.38*growth));
      }
        base*=1.-.26*vein;
        float salt=smoothstep(.22,.31,site.y+.14*grain.r)*(1.-smoothstep(.36,.58,site.y+.21*grain.g));
        base+=vec3(.09,.086,.073)*salt*smoothstep(.12,.48,grain.r)*(1.-wash);
      base*=mix(vec3(1.),vec3(.39,.58,.61),wet);
      diffuseColor.rgb*=base;
      // Sand catches on upward ledges and washes off the exposed wall.
      // Project the same grains as the adjacent ground across the seam.
      vec2 beachUV=site.xz/715.+.5;
      float bedY=texture2D(beachBed,(beachUV*512.+.5)/513.).r*5.-1.;
      float exposureY=site.y-bedY;
      float ledge=smoothstep(-.16,.83,face.y);
      float drift=.075+.23*ledge+.16*(grain.g-.32)+.08*(stone.r-.28);
      float dust=(1.-smoothstep(.0,drift+.08,exposureY))*smoothstep(.02,.35,bedY);
      dust*=smoothstep(250.,270.,length(site.xz))*(1.-wash)*(.49+.46*ledge);
      vec3 sandCoat=texture2D(duneSand,vec2(beachUV.x,1.-beachUV.y)*110.5).rgb;
      sandCoat*=mix(vec3(1.),vec3(.43,.51,.54),1.-smoothstep(.15,.65,site.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,sandCoat,dust);
      diffuseColor.rgb*=1.-.24*dust*(1.-smoothstep(.0,.11,exposureY));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.85,.82),.38*runoff.y*ledge);
    `).replace('#include <color_fragment>',`
      // Scanned rock already contains albedo. Keep the instance's
      // mineral tint without multiplying in a second dark stone base.
      #ifdef USE_INSTANCING_COLOR
        diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,.41);
      #endif
    `).replace('#include <opaque_fragment>',`
      // A low wall facing dry sand receives warm reflected light.
      // The wet, seaward side picks up cooler light from the shallows.
      vec3 shoreNormal=normalize((vec4(normal,0.)*viewMatrix).xyz);
      float wall=1.-smoothstep(.2,.94,abs(shoreNormal.y));
      float bounce=wall*smoothstep(-.04,.36,site.y)*(1.-smoothstep(.5,6.,exposureY));
      float inland=dot(shoreNormal.xz,-site.xz/max(length(site.xz),1.));
      float strand=smoothstep(.04,.62,bedY)*smoothstep(-.58,.46,inland);
      vec3 reflectedShore=mix(vec3(.073,.135,.156),vec3(.23,.184,.131),strand);
      outgoingLight+=diffuseColor.rgb*reflectedShore*bounce*(1.-.52*wet);
      #include <opaque_fragment>
    `).replace('#include <normal_fragment_maps>',`
      // Match the colour projections. Object UVs stretch across the
      // largest shelves and put a seam through the exposed cliff face.
      vec2 reliefX=texture2D(normalMap,site.zy*.47).xy*2.-1.;
      vec2 reliefY=texture2D(normalMap,site.xz*.47).xy*2.-1.;
      vec2 reliefZ=texture2D(normalMap,site.xy*.47).xy*2.-1.;
      vec3 relief=vec3(0.,reliefX.yx)*weights.x+
                  vec3(reliefY.x,0.,reliefY.y)*weights.y+
                  vec3(reliefZ,0.)*weights.z;
      relief=mix(relief,scanRelief,.7*scanMix);
      // Each side of the recess faces into the cut. Project onto
      // the local tangent so tilted shelves retain their silhouette.
      relief-=.46*exposed*(vec3(.17,1.,-.066)*ledges*slope.x+
        vec3(.79,-.31,.53)*fracture*slope.y);
      relief-=face*dot(relief,face);
      normal=normalize(mat3(viewMatrix)*(face+relief*mix(.89,.51,wet)*(1.-.62*dust)));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
        roughnessFactor=mix(.91,.36,wet)-.11*wash;
    `)
  }
  for(let j=0;j<85;j++){
    const angle=j*2.4,exposure=clamp(.62-.9*cos(angle)+.41*sin(angle*9))
    if(exposure<.18||Math.abs(sin(angle)-.94)<.06&&cos(angle)<0)continue
    const reach=exposure*(2+4*random())
    for(let i=0;i<(low?7:15);i++){
      const a=angle+(random()-.5)*.19,r=45.8+reach*(random()-.1)
      const scale=(.35+2*random()**2)*exposure
      if(r*sin(a)>12&&r*sin(a)<22&&r*cos(a)>41){random();random();random();continue}
      const rise=scale*(.8+random()*2)
      const shape=scale>1.28&&rise>1.75&&(i+j)%3!==0?headwall:rise>2.3?crag:reef
      add(shape,[0x96897b,0x777477,0xa09d90][i%3],r*sin(a),-.32,r*cos(a),1.5*scale,rise,scale*1.18,a+random(),random()-.5)
    }
  }
  for(let i=0;i<100;i++){
    let a=Math.floor(i/10)*2.4+random()*.15,r=45+random()*3.1,s=.32+random()*1.25
    if(cos(a)<.35||sin(a)>.6)add(stone,0x888883,r*sin(a),-.6,r*cos(a),s,s*random(),s*1.5,a,.3)
  }
  // Broken runs of rushes mark the wet line. Keep the original tree
  // distribution stable by using a separate deterministic sequence.
  for(let i=0;i<(low?850:1850);i++){
    const x=-16+56*((i*.618033989)%1)
    const z=riverZ(x)+sin(i*5.73)*(2.26+4.83*Math.exp(-.145*(x+16)))
    const y=triangleFloor(x,z)
    if(y<.27||y>.78||sin(x*1.8+z)+cos(z*4.4)<.03||paths.distance(x,z)<1.1)continue
    if(catwalk(x,z)!=null||Math.abs(x-13)<2||Math.abs(z-fallsBridgeZ)<1.6&&Math.abs(x+12)<5)continue
    const scale=.6+.35*sin(i*9.2)
    add(blade,i%3?0x687431:0xb6a358,x,y-.052,z,scale,1.08+scale,scale,i*2.4)
  }
  // Trace the waterline on the rendered bed. Group gravel and sedge
  // at the bends and leave the crossing decks and landing paths open.
  const gravel=bankShape(0,true,low)
  const step=low?.29:.19
  for(let i=0;i<61/step;i++){
    const row=-20+i*step
    const centre=riverZ(Math.max(row,-16))
    const extent=row< -11?10:4.2
    for(let j=0;j*step<extent*2;j++){
      const x=row+.42*step*sin(i*19+j*27)
      const z=centre-extent+step*(j+.4*cos(i*5-j*11))
      if(z< -37.3||bank(x,z)>2.71||nearPlanks(x,z))continue
      const y=triangleFloor(x,z)
      const line=.39-.43*T.MathUtils.smoothstep(x,36,43)
      if(y<line-.11||y>line+.43||paths.distance(x,z)<.66)continue
      const clump=sin(x*1.68+z*.73)+cos(z*2.86-x*.5)+.47*sin(6*x+5*z)
      if(clump<-.54)continue
      const a=i*7.11+j*3.61
      if(y>line+.04&&clump>.45){
        const scale=.61+.43*clump
        add(blade,i%3===0?0x918349:0x557132,x,y-.064,z,scale,scale*1.47,scale,a)
      }else{
        const size=.062+.135*cos(a*2.2)**4
        add(gravel,y<line+.042?0x69645b:i%2?0xa49782:0x878573,x,y-.017,z,size*1.36,size*.78,size,a,.24*sin(a))
      }
    }
  }
  // Patchy dune grass and shingle just above the tide. Use the
  // rendered ground to keep the small stones buried on steep banks.
  const marram=duneTuft(low)
  function plantMarram(tint,x,y,z,h,angle,height=h){
    paths.root(x/scale,z/scale,(.54+.81*h)/scale)
    place(marram,tint,x,y,z,h,height,h,angle)
  }
  duneRunners(low,earth,(x,z)=>!corridor(x,z)&&paths.distance(x/scale,z/scale)>.86,plantMarram)
  for(let i=0;i<(low?1540:3960);i++){
    const a=i*2.39996,r=39.3+5.7*((i*.317811)%1)
    const x=r*sin(a),z=r*cos(a)
    if(bank(x,z)<3||nearPlanks(x,z)||paths.distance(x,z)<.95)continue
    if(Math.abs(x-20)<11&&z< -26||Math.abs(x+36)<5&&Math.abs(z)<7)continue
    const y=triangleFloor(x,z)
    const bed=sin(x*1.13+.43*z)+cos(z*1.67-x*.29)+.57*sin(z*3.2+x)
    if(y<.06||y>2.2||bed<.24)continue
    const w=sin(37*i)**2
    if(y<.39||bed<.78){
      const scale=.045+.22*w*w
      add(gravel,i%2?0x998a71:0xc2b79a,x,y-.026,z,scale,scale*.66,scale*1.29,a,.27)
    }else{
      const h=.36+.47*w+.226*bed
      add(marram,i%3?0xa9a968:0xc9ae71,x,y-.061,z,h,h,h,i*1.4)
    }
  }
  // Sample exposed edges of the actual tilted rock faces. Fragments
  // break off at the sand line and get finer away from the cliff.
  const edgeA=new V(),edgeB=new V(),foot=new V()
  const depositsByCell=new Set()
  const ledgeC=new V(),ab=new V(),ac=new V(),ledgeNormal=new V(),tuft=new V()
  for(const shelf of [headwall,crag,reef]){
    const points=shelf.attributes.position
    for(const [matrix] of batches.get(shelf)??[]){
      const e=matrix.elements
      const radius=hypot(e[0],e[1],e[2])
      if(e[14]>222||radius<1.46)continue
      const shelfEdge=radius<3.6
      // Root short runners in the actual tilted triangles. Placing them
      // on the terrain height alone leaves bare skylines on the shelves.
      if(!shelfEdge&&e[13]+Math.abs(e[5])>1.3){
        let patchesLeft=low?2:5
        const samples=low?24:53
        for(let j=0;j<samples&&patchesLeft;j++){
          const index=3*Math.floor(points.count/3*((.37+j*.754877666)%1))
          edgeA.fromBufferAttribute(points,index).applyMatrix4(matrix)
          if(edgeA.y<1.06)continue
          edgeB.fromBufferAttribute(points,index+1).applyMatrix4(matrix)
          ledgeC.fromBufferAttribute(points,index+2).applyMatrix4(matrix)
          ab.subVectors(edgeB,edgeA);ac.subVectors(ledgeC,edgeA)
          ledgeNormal.crossVectors(ab,ac)
          if(ledgeNormal.y<.14||ledgeNormal.normalize().y<.71)continue
          foot.copy(edgeA).addScaledVector(ab,.33).addScaledVector(ac,.33)
          if(foot.y<earth(foot.x,foot.z)+.42||hypot(foot.x-130,foot.z+221)<95)continue
          const phase=foot.x*.71+foot.z*.39
          if(sin(phase)+cos(foot.y*2.7-phase)<-.24)continue
          patchesLeft--
          const tint=sin(phase)>.12?0x9b9c50:0xc2a266
          for(let k=0;k<(low?3:6);k++){
            const u=.08+.72*((k*.618+.27)%1)
            const v=(.93-u)*(.5+.43*sin(phase+k*3.7))
            tuft.copy(edgeA).addScaledVector(ab,u).addScaledVector(ac,v)
            if(tuft.y<.92)continue
            const size=.61+.73*cos(phase+k*4.2)**2
            plantMarram(tint,tuft.x,tuft.y-.066,tuft.z,size,phase+k*2.4,size*.89)
          }
        }
      }
      const count=shelfEdge?(low?14:28):(low?42:81)
      let fans=0
      for(let j=0;j<count&&fans<(shelfEdge?2:low?3:6);j++){
        const index=3*Math.floor(points.count/3*((j*.618033989+.5)%1))
        edgeA.fromBufferAttribute(points,index).applyMatrix4(matrix)
        edgeB.fromBufferAttribute(points,index+1).applyMatrix4(matrix)
        const a=edgeA.y-earth(edgeA.x,edgeA.z),b=edgeB.y-earth(edgeB.x,edgeB.z)
        if(a*b>0||Math.abs(a-b)<.025)continue
        foot.lerpVectors(edgeA,edgeB,a/(a-b))
        const {x,z}=foot
        const id=Math.floor(x/1.6)*1024+Math.floor(z/1.6)
        if(depositsByCell.has(id)||foot.y<.03||foot.y>3||corridor(x,z)||
          nearPlanks(x/scale,z/scale)||hypot(x-130,z+221)<95||paths.distance(x/scale,z/scale)<.92)continue
        depositsByCell.add(id)
        fans++
        const bearing=Math.atan2(x-e[12],z-e[14])
        const size=(.21+.29*sin(x*2.7+z*1.12)**2)*Math.min(1,radius/3.6)
        for(let k=0;k<(low?5:10);k++){
          const angle=bearing+.97*sin(j+2.4*k)
          const distance=.08+(.11+.19*cos(j*3.1+k)**2)*k
          const px=x+distance*sin(angle),pz=z+distance*cos(angle)
          const y=earth(px,pz)
          if(y<-.03||y>foot.y+.26||corridor(px,pz)||nearPlanks(px/scale,pz/scale)||
            paths.distance(px/scale,pz/scale)<.73)continue
          const w=size/(1+.67*k)
          place(k===0?stone:gravel,k%3?0x958779:0x716b64,px,y-w*.15,pz,
            w*1.52,w*.54,w*.91,bearing+.54*sin(j+4.1*k),.17*cos(k+j))
        }
      }
    }
  }
  // Shingle falls in narrow fans below the reef. Use metre-scale
  // offsets so individual stones sit on the same triangles as feet.
  for(let i=0;i<364;i++){
    const a=i*2.39996,r=282+15*sin(i*7.26)
    const x=r*sin(a),z=r*cos(a)
    if(z>222||corridor(x,z)||hypot(x-130,z+221)<95||paths.distance(x/scale,z/scale)<.82)continue
    const height=earth(x,z)
    if(height<.05||height>2.6)continue
    for(let k=0;k<(low?6:13);k++){
      const t=k*2.4+i,b=1.28*sin(t)*Math.sqrt(k),c=cos(t)*Math.sqrt(k)*.47
      const px=x+b*cos(a)+c*sin(a),pz=z-b*sin(a)+c*cos(a)
      const y=earth(px,pz)
      if(y<-.07)continue
      const w=(.38+.21*cos(i*4.3))/(1+.39*k)
      if(k%4===2&&y>.58){
        const h=.68+.61*sin(t)**2
        const tint=k===2?0xd4b674:0x9d9c62
        plantMarram(tint,px,y-.055,pz,h,t)
        // Grow short runners along the dune instead of repeating
        // single isolated clumps across the tide line.
        for(let l=1;l<=(low?1:3);l++){
          const offset=(l%2?1:-1)*(.28+.23*l+.16*cos(t+l))
          const sx=px+offset*cos(a)+.21*sin(t*l),sz=pz-offset*sin(a)+.18*cos(t+l)
          const sandY=earth(sx,sz)
          if(sandY<.52||Math.abs(sandY-y)>.21||corridor(sx,sz)||paths.distance(sx/scale,sz/scale)<.82)continue
          const size=h*(.41+.38*sin(l*3.79+t)**2)
          plantMarram(tint,sx,sandY-.041,sz,size,t+l*2.4)
        }
      }else{
        place(k<2?stone:gravel,k%3?0xb7a58d:0x91857a,px,y-w*.18,pz,
          w*1.41,w*.55,w*.87,a+.45*sin(t),.27*cos(t))
      }
    }
  }
  // Follow the beach contour in metres. Centre each driftwood fragment
  // between its two ground samples so the ends lie on sloping sand.
  const driftwood=new T.CylinderGeometry(.56,1,1,6).rotateZ(-PI/2)
  const deposits=low?176:328
  for(let i=0;i<deposits;i++){
    const a=tau*(i+.33*sin(i*31.7))/deposits-PI/2
    const sx=sin(a),sz=cos(a)
    let lo=268,hi=332
    for(let j=0;j<8;j++){
      const r=(lo+hi)*.5
      if(earth(sx*r,sz*r)>.49)lo=r
      else hi=r
    }
    const x=lo*sx,z=lo*sz
    if(corridor(x,z)||nearPlanks(x/scale,z/scale)||hypot(x-130,z+221)<95||
      Math.abs(earth(x,z)-.49)>.19||paths.distance(x/scale,z/scale)<.83)continue
    for(let k=0;k<(low?7:15);k++){
      const along=sin(k*4.77+i)*Math.sqrt(k)*.76,across=cos(k*3.71+i)*.37
      const px=x+sz*along+sx*across,pz=z-sx*along+sz*across
      const y=earth(px,pz)
      if(y<.1||y>.84)continue
      const angle=a+.48*sin(k*7.9+i)
      if(k===0||k===4){
        const half=(k?.115:.33)*(.74+.62*sin(i*4.3)**2)
        const dx=half*cos(angle),dz=-half*sin(angle)
        const l=earth(px-dx,pz-dz),r=earth(px+dx,pz+dz)
        const w=.013+half*.079
        if(Math.abs(l-r)<half&&Math.abs((l+r)*.5-y)<w)
          place(driftwood,i%3?0xc2a275:0x96836a,px,(l+r)*.5,pz,2*half,w,w,angle,Math.atan2(r-l,2*half))
      }else{
        const w=.026+.085*cos(i*1.36+k*4.79)**4
        place(gravel,k%4===0?0xe4d6b8:k%3?0x82766a:0x504b3a,px,y-w*.09,pz,w*1.36,w*.54,w*.85,angle,.17)
      }
    }
  }
  // Plant in metres so each tier on the climb reads as a separate
  // group. Preserve the broad lane between the beach and the bars.
  const resortPalms=[]
  function coastalPalm(x,z,size,angle,poolside=false){
    const h=5.65*size,y=earth(x,z)
    const rx=-Math.tan(.11)*cos(angle),rz=Math.tan(.11)*sin(angle)
    palmShift=new V(x,y,z)
    add(log,0xb89468,rx*(h-1)/2,(h-1)/2,rz*(h-1)/2,.186*size,(h+1)/cos(.11),.186*size,angle,.11)
    const rings=stemRings()
    const bounds=poolside?new T.Box3():null
    const fans=crownLeaves(rx*h,h,rz*h,size,angle,15,[0x3b5528,0x688736,0x8e9e3b],bounds)
    if(bounds){
      // Include the upright spears in the aerial view. Keep the trunk
      // base separate so empty space under the crown doesn't widen it.
      resortPalms.push(new V(x,y,z))
      const {min,max}=bounds
      for(const u of [min.x,max.x])for(const v of [min.y,max.y])for(const w of [min.z,max.z])
        resortPalms.push(new V(u,v,w))
    }
    blocks.push({x,z,w:.19*size,d:.19*size,metric:true,palm:true,
      stem:{dx:rx,dz:rz,base:y,height:h,radius:.186*size,rings,fans}})
    palmShift=null
  }
  for(const side of [-1,1]){
    for(const z of [-12,13,21,29])coastalPalm(side*20,z,1.61+.34*sin(z*side),z*.4,true)
    for(let i=0;i<18;i++){
      const dx=6.7+(i*9.31)%18.4,z=188.1+(i*7.21)%22
      coastalPalm(-156+side*dx,z,.88+.76*sin(i*9+side)**2,side*1.58+i*2.4)
    }
    for(let i=0;i<9;i++){
      coastalPalm(-156+side*(25.6+i%2*2.39),148.2+4.39*i,1.19+.34*cos(i),i*4.7)
    }
    for(let i=0;i<8;i++){
      coastalPalm(-108+side*(10+.86*sin(i)),198+i*5.69,1.42+.32*sin(i*7.4),i*2.133)
    }
  }
  for(let i=0;i<17;i++){
    const x=-140+i*4.09
    if(Math.abs(x+108)<8)continue
    coastalPalm(x,241+2.1*cos(i*3.21),1.45+.36*sin(i*4.42),i*2.34)
  }
  const film={swellBands:bankMaps.swellBands,foamCells:{value:null},filmReady:{value:0}}
  const riverMaps={...film,riverStone:{value:null},riverRelief:{value:null},riverSky:{value:null},
    bedReady:{value:0},skyReady:{value:0}}
  // These optional layers can arrive after the first frame. Keep the
  // base material on slow connections and share both film maps at sea.
  async function waterTile(name,slot){
    const image=await islandAsset(loader,'/island/river-'+name+'.jpg')
    const map=new T.Texture(image)
    map.flipY=false
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.needsUpdate=true
    slot.value=map
  }
  function waterDetail(){
    const swell=waterTile('swell',film.swellBands)
    Promise.all([swell,waterTile('rock',bankMaps.bankRock),waterTile('rockN',bankMaps.bankRelief)])
      .then(()=>{bankMaps.scanReady.value=1}).catch(console.warn)
    Promise.all([swell,waterTile('froth',film.foamCells)])
      .then(()=>{film.filmReady.value=1}).catch(console.warn)
    Promise.all([waterTile('gravel',riverMaps.riverStone),waterTile('gravelN',riverMaps.riverRelief)])
      .then(()=>{riverMaps.bedReady.value=1}).catch(console.warn)
    if(!low)waterTile('canopy',riverMaps.riverSky).then(()=>{riverMaps.skyReady.value=1}).catch(console.warn)
  }
  const scenery=districts(scene,blocks,surface,low,(x,z)=>earth(x*scale,z*scale),riverMaps,bankFinish)
  const bark=surface('bark_brown_02',1)
  for(const t of [bark.map,bark.normalMap])t.repeat.set(1,4)
  // Driftwood shares the bark textures but stays opaque beside the lens.
  const washedBark=bark.clone()
  const stemBark=bark.clone()
  stemBark.vertexColors=true
  stemBark.side=T.DoubleSide
  const wind={value:0},patches=[]
  stormLine(scene,low,earth,(x,z)=>
    !corridor(x,z)&&!nearPlanks(x/scale,z/scale)&&paths.distance(x/scale,z/scale)>.83&&
    hypot(x-130,z+221)>95&&!(Math.abs(x-104)<34&&z>209&&z<258)&&
    !(z>213&&z<255&&x< -82&&x> -185),patches)
  const frondDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  const palmWind=(s,lit=false)=>{
    s.uniforms.windTime=wind
    const bend=`
      // Resolve one coastal breeze into each frond's local axes. The
      // same gust lifts upwind blades and bends the far side down.
      vec2 site=instanceMatrix[3].xz;
      vec3 breeze=vec3(.85,0.,.527);
      float crosswind=dot(normalize(instanceMatrix[2].xyz),breeze);
      float lift=dot(normalize(instanceMatrix[1].xyz),breeze);
      // Stiffer upright spears lag the heavy lower fans. Depth and
      // colour passes must sample the same phase at each crown.
      float phase=1.8*windTime-dot(site,vec2(.31,.19))-.48*normalize(instanceMatrix[0].xyz).y;
      float travel=phase-position.x*1.14+.51*crosswind;
      float flex=position.x*position.x*.1;
      float ripple=travel*2.7+.61*phase;
      float gust=.55+.72*sin(travel)+.22*sin(ripple);
      float flutter=4.7*windTime-position.x*4.-dot(site,vec2(.56,.28))+crosswind;
      float twist=.087*sin(flutter);
      vec2 force=vec2(.115*lift*gust+.064*sin(travel+.74),.154*crosswind*gust);
      vec2 drift=flex*force+vec2(position.z*twist,0.);
    `
    s.vertexShader='uniform float windTime;\n'+s.vertexShader
    if(lit){
      s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        ${bend}
        // Inverse transpose of the bend, including the twist across
        // the leaflet. Let highlights travel with the moving surface.
        float dg=-1.14*(.72*cos(travel)+.594*cos(ripple));
        vec2 slope=.2*position.x*force+flex*vec2(.115*lift*dg-.07296*cos(travel+.74),.154*crosswind*dg);
        slope.x-=.348*position.z*cos(flutter);
        objectNormal.z-=twist*objectNormal.y;
        objectNormal.x-=dot(slope,objectNormal.yz);
      `)
    }
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ${lit?'':bend}
      transformed.yz+=drift;
    `)
  }
  frondDepth.onBeforeCompile=s=>palmWind(s)
  const duneEye={value:new V()}
  const bendGrass=duneWind(wind,duneEye)
  const duneDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  duneDepth.onBeforeCompile=bendGrass
  function palmSurface(shader){
    palmWind(shader,true)
    shader.vertexShader='attribute vec3 bladeCentre,bladeExtent; uniform float palmNear; varying float bladeDepth; varying vec2 bladeUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      bladeUV=uv;
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      // Use the blade's centreline gust for every corner. The separate
      // tip flutter must not split the fade across the fold.
      // Test the whole fan before evaluating the gust. All corners of
      // a blade must choose the same path as the camera passes it.
      float fanDepth=-(modelViewMatrix*instanceMatrix[3]).z;
      bladeDepth=palmNear+2.;
      if(fanDepth<palmNear+2.+4.4*length(instanceMatrix[0].xyz)){
        float midTravel=phase-bladeCentre.x*1.14+.51*crosswind;
        float midGust=.55+.72*sin(midTravel)+.22*sin(midTravel*2.7+.61*phase);
        vec2 midForce=vec2(.115*lift*midGust+.064*sin(midTravel+.74),.154*crosswind*midGust);
        vec3 middle=bladeCentre+vec3(0.,midForce*(.1*bladeCentre.x*bladeCentre.x));
        vec3 eyeAxis=vec3(0.,0.,1.)*mat3(modelViewMatrix)*mat3(instanceMatrix);
        bladeDepth=-(modelViewMatrix*(instanceMatrix*vec4(middle,1.))).z
          -dot(abs(eyeAxis),bladeExtent);
      }
    `)
    shader.fragmentShader='varying float bladeDepth; varying vec2 bladeUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Each leaflet has its own midrib. Fade the fine striations
      // before they fall below a pixel during the aerial tour.
      float grainWidth=fwidth(bladeUV.x);
      float fibre=sin(41.*bladeUV.x+2.7*bladeUV.y)*(1.-smoothstep(.032,.096,grainWidth));
      float midrib=1.-smoothstep(.014,.044+grainWidth,abs(bladeUV.x-.5));
      midrib*=1.-smoothstep(.14,.46,grainWidth);
      float lamina=smoothstep(.002,.11,bladeUV.y);
      diffuseColor.rgb*=1.+lamina*(.074*fibre+.28*midrib);
    `).replace('#include <opaque_fragment>',`
      // Light through a leaf warms its underside when looking into
      // the sun. Keep the stalk and thicker central vein opaque.
      vec3 sunlight=mat3(viewMatrix)*normalize(vec3(-.52,.87,-.44));
      float through=smoothstep(.06,.91,-dot(normal,sunlight));
      float against=pow(max(0.,dot(-normalize(vViewPosition),sunlight)),3.);
      outgoingLight+=diffuseColor.rgb*vec3(1.24,.89,.34)*lamina*through*
        (.23+.94*against)*(1.-.73*midrib);
      #include <opaque_fragment>
    `)
  }
  const coastCamera=rockOrbit(tidal)
  // Keep the foreground mask off the small stones underfoot.
  const cliff=tidal.clone()
  cliff.onBeforeCompile=tidal.onBeforeCompile
  for(const [g,rows] of batches){
    if(outcrop(g))coastCamera.index(g,rows)
    const mat=g===log?stemBark:g===driftwood?washedBark:outcrop(g)?cliff:g===stone?tidal:g===gravel?bankFinish:g===box?rock:new T.MeshStandardMaterial({side:T.DoubleSide,flatShading:true})
    if(g===frond||g===blade)mat.vertexColors=true
    if(g===frond){
      mat.flatShading=false
      mat.userData.palmBlade=true
      mat.onBeforeCompile=palmSurface
    }
    if(g===marram){
      mat.vertexColors=true
      mat.onBeforeCompile=bendGrass
    }
    if(g===blade)mat.onBeforeCompile=s=>{
      s.uniforms.windTime=wind
      s.vertexShader='uniform float windTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      float sway=sin(windTime*1.87+dot(origin.xz,vec2(.68,.42))+.32*position.x);
      float gust=.13*sway+.066*sin(windTime*3.36+origin.z+position.z);
      transformed.z+=gust*position.y;
      // Fade each root independently as the player passes. The old
      // batch-centre cutoff dropped tufts right beside the camera.
      transformed*=1.-smoothstep(30.,56.,distance(cameraPosition,origin));`)
    }
    const groups=new Map()
    for(const row of rows){
      const e=row[0].elements
      const span=g===blade?28:g===marram?44:outcrop(g)?69:100
      const key=Math.floor(e[12]/span)+','+Math.floor(e[14]/span)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(row)
    }
    for(const batch of groups.values()){
      const o=new T.InstancedMesh(g,mat,batch.length)
      batch.forEach(([matrix,color],i)=>{o.setMatrixAt(i,matrix);o.setColorAt(i,color)})
      if(g===frond||g===log)o.userData.canopy=o.userData.palm=true
      if(outcrop(g))o.userData.cliff=true
      if(g===frond)o.customDepthMaterial=frondDepth
      if(g===marram)o.customDepthMaterial=duneDepth
      o.castShadow=g!==blade&&g!==gravel;o.receiveShadow=true;scene.add(o)
      if(g===blade||g===marram){o.computeBoundingSphere();patches.push(o)}
      if(g===blade||g===marram||g===gravel)o.userData.undergrowth=true
    }
  }
  setShoreFooting(coastCamera.footing)
  const islands=headlands(scene,low,sun,rock.map)
  viaducts(scene,blocks,asphalt,roadN,texture('damaged_plaster',1),land)
  const mooring=harbourTug(scene,blocks,groundLevel(16,38))
  const washMap=rockWaterline(batches,[reef,crag,headwall],low,outer.cape,islands)
  const sea=ocean(scene,low,islands.shoal,outer,mooring,washMap,film)
  const onBeach=(x,z)=>
    paths.distance(x/scale,z/scale)>.95&&!nearPlanks(x/scale,z/scale)&&
    hypot(x-130,z+221)>95&&!(Math.abs(x-104)<34&&z<258&&z>209)&&
    !(z>213&&z<255&&x< -82&&x> -185)
  const contacts=wakes(scene,low,land,bay,sea,onBeach,bank)
  const tracks=sandTracks(scene,low,earth,land,onBeach)
  const drift=leafFloor(scene,low,land,(x,z)=>paths.distance(x/scale,z/scale))
  let updateGrove,updatePines
  const branchMask={value:null}
  const vegetation=woodland(scene,blocks,low,random,loadMap,wind,paths.distance)
    .then(grove=>{
      updateGrove=grove.update
      branchMask.value=grove.branchMask
      updatePines=pineWoods(scene,bark.clone(),grove.branchMask,wind,low,outer,islands.benches)
    })
  // The fern geometry loads asynchronously. Wait for textures that its
  // materials registered after the geometry request completed as well.
  west(scene,blocks,surface,wind,low)
  waystones(scene,blocks,earth)
  const updateRoadside=roadside(scene,blocks,outerHeight,regions)
  const updateBluffs=bluffWind(scene,blocks,low)
  const updateWatch=eastwatch(scene,blocks,low)
  const ready=Promise.all([environment,vegetation,dress(scene,blocks,low),...pending]).then(()=>{
    waterDetail()
    for(const b of blocks){
      if(b.metric)continue
      if(b.tree){b.x+=b.tree.dx;b.z+=b.tree.dz;continue}
      if(b.area!=null&&b.area!=='wild'){
        const [x,z]=shift(b.area,b.x,b.z)
        b.x=x;b.z=z
      }else{
        b.x*=scale;b.z*=scale
        if(b.rail||b.area==='wild'){b.w*=scale;b.d*=scale}
      }
    }
    return Promise.all(pending)
  })
  const lightRight=new V(),lightUp=new V()
  const aim=()=>{
    lightRight.crossVectors(new V(0,1,0),beam).normalize()
    lightUp.crossVectors(beam,lightRight).normalize()
  }
  aim()
  // One on one arenas with a light of their own. Everything else keeps noon.
  let mood=''
  const setMood=name=>{
    if(name===mood)return
    mood=name
    const on=name==='beach'
    // Fights inside the crater get a strong light on the fighters and black
    // rock behind them, so only the lava glows.
    const fire=name==='volcano'
    forge.value=+fire
    ashSky.set(fire?0xa9a4b4:0x646781)
    smokeTint.set(fire?0x2a120d:0x46201c)
    reflectedFire.set(fire?0xff8450:0xff490e)
    sun.copy(on?setting:noon)
    beam.copy(on?new V(.62,.62,.5).normalize():noon);aim()
    key.color.set(on?0xffb070:0xffedcd)
    rim.color.set(on?0xffd0a0:0xffe2be)
    daylight.set(on?0xd9c3d2:0xc8d9ed)
    airTint.set(on?0xc48f6c:0x889790)
    weather.uniforms.dusk.value=sea.dusk.value=+on
  }
  return {portrait,sun,setMood,trail:(x,z)=>paths.distance(x/scale,z/scale),blocks,tunnel,sea,ready,branchMask,weather,onBeach,resortPalms,rockRoom:coastCamera.room,coastRocks:coastCamera,animate(t,dt,eye,menu,player,radius=initialWall,fighters=[],tour=null,strideTime=dt,bagSound=null,strokeSound=null){
    weather.update(t);islands.update(t);mountain(t,eye);outer.update(t,eye,tour)
    mooring(t,eye,tour,sea.swellHeight)
    // Inside Furnace Crown the lake replaces the daylight bouncing off
    // the ground. Keep a cooler overhead fill to separate heads from ash.
    const chamber=hypot(eye.x,eye.z-summitZ)
    const inside=(1-T.MathUtils.smoothstep(chamber,202,376))*(1-T.MathUtils.smoothstep(eye.y,218,469))
    const flicker=.14*sin(2.81*t)+.075*sin(5.17*t+eye.z*.057)
    key.intensity=5.1-(3.85-1.75*forge.value)*inside
    skyFill.color.copy(daylight).lerp(ashSky,inside)
    skyFill.groundColor.copy(groundTint).lerp(reflectedFire,inside)
    // Leaves overhead scatter a lot of light back down. Raise the fill
    // and thin the shadow in the two woods so fights there stay clear.
    const wooded=menu?0:Math.max(...clearings.map(([cx,cz],i)=>
      1-T.MathUtils.smoothstep(hypot(eye.x-cx,eye.z-cz),i?26:14,i?62:40)))
    key.shadow.intensity=1-.3*wooded
    scene.environmentIntensity=openSky+.3*wooded
    const skylight=(scene.environment ? .76 : 1.14)+.75*wooded
    skyFill.intensity=T.MathUtils.lerp(skylight,3.54-1.9*forge.value+flicker,inside)
    scene.fog.color.copy(airTint).lerp(smokeTint,inside)
    scenery(t,eye,player,radius,bagSound)
    updateRoadside(eye)
    updateBluffs(t,eye,tour)
    updateWatch(t,eye,tour)
    drift(t,strideTime,eye,fighters)
    portrait.intensity=menu?78:0
    // Keep the trusses ahead of a chase camera in the shadow map.
    // Retain the tighter texel spacing for fighters on the same road.
    const driving=!tour&&!menu&&player?.root.visible===false
    const westSpan=driving&&player.p.x< -94&&player.p.x> -260&&Math.abs(player.p.z-92)<18
    const crossing=westSpan||driving&&Math.abs(eye.x)<21&&Math.abs(Math.abs(eye.z)-286)<82
    const anchor=tour?.centre??(crossing?player.p:eye)
    const span=tour?.span??(crossing?38:eye.y>11?29:16)
    // Include the summit in the light path over the approach without
    // widening the shadow texels around a fighter or a passing car.
    const peakRange=hypot(anchor.x,anchor.z-summitZ)
    const localDepth=tour?Math.max(105,span+48):80
    const depth=peakRange<1180?Math.max(1160,localDepth):localDepth
    const farPlane=depth+localDepth
    const step=2*span/key.shadow.mapSize.x
    const rangeChanged=key.shadow.camera.far!==farPlane
    if(key.shadow.camera.right!==span||rangeChanged){
      Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:farPlane})
      key.shadow.camera.updateProjectionMatrix()
      key.shadow.normalBias=tour?step*.72:.009
      key.shadow.bias=(tour?-.00024:-.00016)*2*localDepth/farPlane
    }
    // Orbit shots stay inside a fixed patch of shadow texels. Reuse
    // that patch until the district changes, then resume live shadows
    // immediately on entry to a fight.
    const snap=v=>step*Math.round(v/step)
    const center=key.target.position
    const moved=tour&&center.distanceToSquared(anchor)>step*step
    key.shadow.needsUpdate=!tour||key.shadow.autoUpdate||moved||rangeChanged
    key.shadow.autoUpdate=!tour
    center.set(0,0,0)
    center.addScaledVector(lightRight,snap(anchor.dot(lightRight)))
    center.addScaledVector(lightUp,snap(anchor.dot(lightUp)))
    center.addScaledVector(beam,anchor.dot(beam))
    key.position.copy(center).addScaledVector(beam,depth)
    wind.value=t
    duneEye.value.copy(eye)
    updateGrove?.(eye,!!tour)
    updatePines?.(eye,!!tour)
    for(const patch of patches){
      const {center,radius}=patch.boundingSphere
      patch.visible=eye.distanceToSquared(center)<((patch.geometry===marram?63:57)+radius)**2
    }
    contacts(t,dt,eye,fighters,strokeSound,groundBelowSpan,player)
    tracks(t,dt,eye,fighters)
    sea.update(t,dt,fighters.includes(player)?player:null)
  }}
}

// Intersect the actual sloping faces with sea level once. Store a band
// of squared distances to the cuts so the surf can wrap around notches
// without a second scene render or a per-frame search through the rocks.
function rockWaterline(batches,shapes,low,cape,islands){
  const n=low?768:1536
  const beach=surfBand(n,n,768,0,0,2.5)
  // The headland is a single indexed mesh in world coordinates. Clip
  // each triangle at sea level so the arch opening stays clear, even
  // where the roof projects over the channel.
  const width=low?384:768
  const offshore=surfBand(width,width/2,768,128,3408,22)
  const cut=new V(),other=new V(),corner=new V()
  function trace(geometry,band){
    const positions=geometry.attributes.position,indices=geometry.index.array
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      const x=positions.getY(a)>0,y=positions.getY(b)>0,z=positions.getY(c)>0
      if(x===y&&y===z)continue
      const tip=x===y?2:x===z?1:0
      corner.fromBufferAttribute(positions,indices[i+tip])
      cut.fromBufferAttribute(positions,indices[i+(tip+1)%3])
      other.fromBufferAttribute(positions,indices[i+(tip+2)%3])
      cut.lerp(corner,cut.y/(cut.y-corner.y))
      other.lerp(corner,other.y/(other.y-corner.y))
      band.stamp(cut,other)
    }
  }
  trace(cape,offshore)
  // Inlet meshes and the shoal texture share the same 6.5 m units.
  const size=islands.shoal.image.width
  const sound=surfBand(size,size,288,0,0,2.4,islands.shoal)
  for(const shore of islands.shores)trace(shore,sound)
  const jets=[],occupied=new Set()
  function splash(p,q,matrix){
    const x=(p.x+q.x)*.5,z=(p.z+q.z)*.5
    const cell=low?2.4:1.55
    const key=Math.floor(x/cell)*2048+Math.floor(z/cell)
    if(occupied.has(key)||x*x+z*z<254*254)return
    const dx=q.x-p.x,dz=q.z-p.z,len=hypot(dx,dz)
    if(len<.08)return
    // Choose the seaward normal of the cut. Reject buried faces and
    // crevices too shallow to feed a splash.
    const e=matrix.elements
    const side=(x-e[12])*dz-(z-e[14])*dx<0?-1:1
    const nx=side*dz/len,nz=-side*dx/len
    if(earth(x,z)>.025||earth(x+nx*.83,z+nz*.83)>-.055)return
    occupied.add(key)
    jets.push({x,z,nx,nz})
  }
  const a=new V(),b=new V(),c=new V(),start=new V(),end=new V()
  function surfBand(w,h,metres,cx,cz,radius,shoal=null){
    const scale=w/metres,reach=radius*scale
    const bytes=shoal?.image.data??new Uint8Array(w*h)
    const map=shoal??new T.DataTexture(bytes,w,h,T.RedFormat)
    map.magFilter=map.minFilter=T.LinearFilter
    map.needsUpdate=true
    function stamp(p,q){
      const x=(p.x-cx)*scale+w/2-.5,z=(p.z-cz)*scale+h/2-.5
      const dx=(q.x-p.x)*scale,dz=(q.z-p.z)*scale
      const inv=1/Math.max(.00001,dx*dx+dz*dz)
      const x0=Math.max(0,Math.ceil(x+Math.min(0,dx)-reach))
      const x1=Math.min(w-1,Math.floor(x+Math.max(0,dx)+reach))
      const z0=Math.max(0,Math.ceil(z+Math.min(0,dz)-reach))
      const z1=Math.min(h-1,Math.floor(z+Math.max(0,dz)+reach))
      for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
        const u=clamp(((i-x)*dx+(j-z)*dz)*inv)
        const d2=(i-x-u*dx)**2+(j-z-u*dz)**2
        const value=255*(1-d2/(reach*reach))
        const index=shoal?4*(j*w+i)+1:j*w+i
        if(value>bytes[index])bytes[index]=Math.round(value)
      }
    }
    return {map,stamp}
  }
  for(const shape of shapes){
    const v=shape.attributes.position
    for(const [matrix] of batches.get(shape)??[]){
      const e=matrix.elements
      const level=i=>v.getX(i)*e[1]+v.getY(i)*e[5]+v.getZ(i)*e[9]+e[13]
      // The creased basalt is a triangle list. Reject dry and submerged
      // faces before transforming the two intersection points.
      for(let i=0;i<v.count;i+=3){
        const x=level(i),y=level(i+1),z=level(i+2)
        if((x>0)===(y>0)&&(y>0)===(z>0))continue
        const first=(x>0)===(y>0)?2:(x>0)===(z>0)?1:0
        a.fromBufferAttribute(v,i+first).applyMatrix4(matrix)
        b.fromBufferAttribute(v,i+(first+1)%3).applyMatrix4(matrix)
        c.fromBufferAttribute(v,i+(first+2)%3).applyMatrix4(matrix)
        start.lerpVectors(a,b,a.y/(a.y-b.y))
        end.lerpVectors(a,c,a.y/(a.y-c.y))
        beach.stamp(start,end)
        splash(start,end,matrix)
      }
    }
  }
  return {map:beach.map,cape:offshore.map,jets}
}
function ocean(scene,low,reefs,outer,mooring,washMap,film){
  const dusk={value:0}
  const fluid=createFluid({bounds:{min:{x:-29,y:31},max:{x:-1,y:53}},bed:(x,z)=>earth(x*scale,z*scale),level:0,cell:low?.65:.45})
  // Sample the actual bed, including inlets and headlands. Store the
  // shoreline band in one channel and a seamless wind field in the other.
  const shoreSize=low?256:512
  const texels=new Uint8Array(shoreSize*shoreSize*2)
  let phase=373
  for(let i=0;i<shoreSize*shoreSize;i++){
    const x=((i%shoreSize+.5)/shoreSize-.5)*110
    const z=((Math.floor(i/shoreSize)+.5)/shoreSize-.5)*110
    texels[i*2]=Math.round(255*clamp(.5-.4*earth(x*scale,z*scale)))
    texels[i*2+1]=(phase=phase*16807%2147483647)%256
  }
  const shoals=new T.DataTexture(texels,shoreSize,shoreSize,T.RGFormat)
  // Only the green channel's surface detail needs a filtered pyramid.
  // All bed queries stay at level zero to match the swimmer and terrain.
  shoals.generateMipmaps=true
  shoals.magFilter=T.LinearFilter
  shoals.minFilter=T.LinearMipmapLinearFilter
  shoals.wrapS=shoals.wrapT=T.RepeatWrapping
  shoals.needsUpdate=true
  // The outside row stretches to the horizon. Keep the inner lattice
  // on whole world metres as the camera moves so crests never swim
  // with the lens. The last few rows ease back to the distant plane.
  const cells=low?68:112
  const surface=new T.PlaneGeometry(cells,cells,cells,cells).rotateX(-Math.PI/2)
  // Spread the wind sea and the cross swell over neighbouring bearings.
  // Their crests meet and separate as the faster components pass.
  // Keep the vertex shader and the buoyancy samples on one spectrum.
  const spectrum=[
    // horizontal wave vector (rad/m), angular speed, amplitude, second harmonic
    [.36,.47,2.26,.084,.018],
    [.13,.56,2.34,.039,.006],
    [-.64,.53,2.71,.036,.003],
    [-.75,.19,2.62,.023,.001]
  ]
  // The hand and head samples use the same metre grid as the water.
  // Interpolate across the actual triangle diagonal, including when
  // a stroke crosses a grid line on the way out of the water.
  function nodeHeight(x,z,t){
    const r=hypot(x,z)
    if(r<=242)return 0
    let strength=T.MathUtils.smoothstep(r,242,277)
    if(r<338){
      const u=(x/715+.5)*shoreSize-.5,v=(z/715+.5)*shoreSize-.5
      const i=Math.floor(u),j=Math.floor(v),offset=2*(j*shoreSize+i)
      const row=offset+2*shoreSize
      const a=T.MathUtils.lerp(texels[offset],texels[offset+2],u-i)
      const b=T.MathUtils.lerp(texels[row],texels[row+2],u-i)
      const depth=(T.MathUtils.lerp(a,b,v-j)/255-.5)*2.5
      const shallow=T.MathUtils.smoothstep(depth,.015,.55)
      strength*=.16+.84*T.MathUtils.lerp(shallow,1,T.MathUtils.smoothstep(r,312,338))
    }
    let height=0
    for(const [kx,kz,speed,amplitude,harmonic] of spectrum){
      const crest=sin(kx*x+kz*z+speed*t)
      height+=amplitude*crest+harmonic*(crest*crest-.5)
    }
    return strength*height
  }
  function swellHeight(x,z,t){
    const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j
    const east=nodeHeight(i+1,j,t),south=nodeHeight(i,j+1,t)
    return u+v<=1?(1-u-v)*nodeHeight(i,j,t)+u*east+v*south:
      (u+v-1)*nodeHeight(i+1,j+1,t)+(1-v)*east+(1-u)*south
  }
  const waveVertex=`
    uniform float t;
    uniform sampler2D shoals;
    const float rim=${(cells/2).toFixed(1)};
    vec3 waveBand(vec2 site,vec2 k,float speed,float amplitude,float harmonic){
      float phase=dot(site,k)+speed*t;
      float crest=sin(phase);
      float height=amplitude*crest+harmonic*(crest*crest-.5);
      return vec3(height,(amplitude+2.*harmonic*crest)*cos(phase)*k);
    }
    vec3 swellAt(vec2 site){
      float reach=length(site-cameraPosition.xz);
      float coast=length(site);
      float fade=(1.-smoothstep(.59*rim,rim-2.,reach))*smoothstep(242.,277.,coast);
      if(fade<=0.)return vec3(0.);
      float bed=(textureLod(shoals,site/715.+.5,0.).r-.5)*2.5;
      float shoal=mix(smoothstep(.015,.55,bed),1.,smoothstep(312.,338.,coast));
      float strength=fade*(.16+.84*shoal);
      return strength*(${spectrum.map(([kx,kz,speed,amplitude,harmonic])=>
        `waveBand(site,vec2(${kx},${kz}),${speed},${amplitude},${harmonic})`).join('+')});
    }`
  const n=64,data=new Uint8Array(n*n)
  // UNORM keeps linear filtering available on mobile WebGL as well.
  const field=new T.DataTexture(data,n,n,T.RedFormat)
  field.magFilter=field.minFilter=T.LinearFilter
  const mat=new T.ShaderMaterial({
    uniforms:{...film,dusk,t:{value:0},field:{value:field},shoals:{value:shoals},reefs:{value:reefs},seabed:{value:outer.seabed},
      rockLine:{value:washMap.map},capeLine:{value:washMap.cape},
      swimmer:{value:new T.Vector4(0,0,0,0)},swimPower:{value:0},
      tugFromWorld:{value:mooring.inverse},tugPosition:{value:mooring.position}},
    vertexShader:waveVertex+`
      varying vec3 wp;
      varying vec2 swellSlope;
      void main(){
        vec2 grid=position.xz;
        vec2 site=floor(cameraPosition.xz)+grid;
        site=mix(site,sign(grid)*9300.,step(vec2(rim-.5),abs(grid)));
        vec3 waveSample=swellAt(site);
        wp=vec3(site.x,waveSample.x,site.y);
        swellSlope=waveSample.yz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:waterOptics+surfaceFilm+runup+`varying vec3 wp;varying vec2 swellSlope;uniform float t,dusk;uniform sampler2D field,shoals,reefs;
    uniform highp sampler2D seabed;
    uniform sampler2D rockLine,capeLine;
    uniform vec4 swimmer;
    uniform float swimPower;
    ${mooring.wash||''}
    float shelfDepth(vec2 metres){
      ivec2 last=textureSize(seabed,0)-1;
      vec2 cell=metres/float(${outer.step})+.5*vec2(last);
      ivec2 k=ivec2(floor(cell));
      if(any(lessThan(k,ivec2(0)))||any(greaterThanEqual(k,last)))return 5.;
      vec2 f=fract(cell);
      bool upper=f.x+f.y>1.;
      ivec2 a=upper?k+ivec2(1):k;
      ivec2 dx=ivec2(upper?-1:1,0);
      ivec2 dz=dx.yx;
      if(upper)f=1.-f;
      return -dot(vec3(1.-f.x-f.y,f),vec3(texelFetch(seabed,a,0).r,
        texelFetch(seabed,a+dx,0).r,texelFetch(seabed,a+dz,0).r));
    }
    float noiseSea(vec2 p){return textureLod(shoals,p/float(${shoreSize}),0.).g;}
    float foamNoise(vec2 p){return texture2D(shoals,p/float(${shoreSize})).g;}
    float swellNoise(vec2 p){
      vec2 cell=floor(p);
      return noiseSea(cell+smoothstep(vec2(0.),vec2(1.),fract(p))+.5);
    }
    float wave(vec2 p,float footprint){
      vec2 uv=(p-vec2(-29.,31.))/vec2(28.,22.);
      float h=0.;
      vec2 edgeDist=min(uv,1.-uv);
      float attenuation=smoothstep(.0,.105,min(edgeDist.x,edgeDist.y));
      if(attenuation>0.){
        vec2 tap=vec2(.47/64.,0.);
        float bedWave=texture2D(field,uv+tap).r+texture2D(field,uv-tap).r
          +texture2D(field,uv+tap.yx).r+texture2D(field,uv-tap.yx).r;
        h=(bedWave*.25-.5)*.57*attenuation;
      }
      // Advect a band of wind waves across a longer, slower swell.
      // Independent wind and current stop the crests forming a regular grid.
      p*=3.4;
      footprint*=3.4;
      vec2 drift=p*.32+vec2(.19,-.31)*t;
      vec2 warp=vec2(swellNoise(drift),swellNoise(drift.yx+31.))-.5;
      vec2 swell=p+warp*.89;
      float roll=swellNoise(swell*vec2(.18,.39)+vec2(.04,.24)*t);
      float front=dot(swell,vec2(.39,.67))+t*1.18+roll*2.2;
      h+=.078*sin(front)*(1.-smoothstep(.55,2.6,footprint));
      h+=.135*(roll-.5);
      vec2 wind=mat2(.86,.51,-.51,.86)*p;
      vec2 current=wind*vec2(.63,1.48)+vec2(.27,.76)*t;
      float crest=noiseSea(current+warp*.71);
      float crossing=noiseSea(wind.yx*vec2(.78,1.21)-vec2(.48,.27)*t);
      h+=(.125*(crest-.5)+.062*(crossing-.5))*(1.-smoothstep(.14,.82,footprint));
      h+=.041*(noiseSea(wind*vec2(2.14,4.4)+vec2(.63,1.59)*t+warp)-.5)*(1.-smoothstep(.043,.29,footprint));
      return h;
    }
    void main(){
      vec2 p=wp.xz/6.5;
      float footprint=length(fwidth(p));
      float h=wave(p,footprint);
      vec2 tap=vec2(.048,0.);
      vec3 N=normalize(vec3(wave(p-tap,footprint)-wave(p+tap,footprint),.39,
                            wave(p-tap.yx,footprint)-wave(p+tap.yx,footprint)));
      vec3 eye=normalize(cameraPosition-wp);
      float distanceSea=length(p-cameraPosition.xz/6.5);
      float bed=(textureLod(shoals,p/110.+.5,0.).r-.5)*2.5;
      if(abs(wp.x+163.)<40.&&abs(wp.z-92.)<25.)bed=2.3;
      float depth=bed;
      if(length(p)>48.)depth=mix(bed,shelfDepth(wp.xz),smoothstep(48.,52.,length(p)));
      depth+=wp.y;
      float depthPixel=fwidth(depth);
      N=normalize(N-vec3(swellSlope.x,0.,swellSlope.y));
      // Recover the depth gradient in metres before branching on surf.
      // The signed determinant keeps the shore direction fixed when
      // the camera crosses the break or turns back towards the beach.
      vec2 dxSea=dFdx(wp.xz),dzSea=dFdy(wp.xz);
      float areaSea=dxSea.x*dzSea.y-dxSea.y*dzSea.x;
      float bedDepth=depth-wp.y;
      vec2 slopeSea=dFdx(bedDepth)*vec2(dzSea.y,-dzSea.x)+dFdy(bedDepth)*vec2(-dxSea.y,dxSea.x);
      slopeSea*=sign(areaSea)/max(1.e-9,abs(areaSea));
      // Across the inner sandbar a pixel can cover only a few mm
      // of the byte depth map. Centre the slope on a whole texel
      // there to avoid flipping between adjacent quantised samples.
      if(length(p)<48.&&depth<.72&&footprint<.32){
        vec2 uvBed=p/110.+.5;
        vec2 stepBed=vec2(1./float(${shoreSize}),0.);
        vec2 deltaBed=vec2(
          textureLod(shoals,uvBed+stepBed,0.).r-textureLod(shoals,uvBed-stepBed,0.).r,
          textureLod(shoals,uvBed+stepBed.yx,0.).r-textureLod(shoals,uvBed-stepBed.yx,0.).r);
        slopeSea=mix(deltaBed*(1.25/(715.*stepBed.x)),slopeSea,smoothstep(46.,48.,length(p)));
      }
      float gradeSea=length(slopeSea);
      vec2 onshore=-slopeSea/max(.018,gradeSea);
      float roll=noiseSea(p*.86+vec2(t*.31,t*.16));
      // Filter the warped coordinates before applying the foam thresholds.
      // The short bubbles merge first as the beach recedes in the frame.
      float chop=foamNoise(p*13.7+N.xz*1.36+vec2(-t*.4,t*.66));
      float froth=foamNoise(p*39.7+N.xz*2.6+vec2(t*.93,t*.77));
      // Short ripples break up the reflection close to the surface.
      // Filter the fine band as it recedes instead of sparkling at distance.
      float capillary=1.-smoothstep(.007,.036,footprint);
      float filmLod=clamp(log2(max(1.,footprint*6.5*839.)),0.,6.4);
      vec2 ripples=vec2(chop-.5,froth-.5)*.136;
      if(filmReady>.5&&capillary>.0){
        vec2 surfaceFlow=.41*onshore-swellSlope;
        ripples=.48*ripples+capillarySlope(wp.xz,t,surfaceFlow,filmLod,.26+.36*chop);
      }
      N=normalize(N+vec3(ripples.x,0.,ripples.y)*capillary);
      float bowFoam=0.;
      if(swimPower>0.){
        vec2 delta=wp.xz-swimmer.xy;
        float aft=-dot(delta,swimmer.zw);
        vec2 right=vec2(swimmer.w,-swimmer.z);
        float crossWake=dot(delta,right);
        float ridge=abs(crossWake)-.27-.32*aft;
        float weight=swimPower*smoothstep(-.47,.11,aft)*(1.-smoothstep(.18,1.22,aft));
        float waveFront=ridge+.092*(chop-.5)+.055*sin(7.*aft-4.*t);
        float crest=weight*exp(-16.*waveFront*waveFront);
        N.xz+=right*sign(crossWake)*crest*.26*sin(17.*waveFront);
        N=normalize(N);
        bowFoam=crest*smoothstep(.22,.71,.64*froth+.36*chop);
      }
      float edge=depth+.46*h+.026*(roll-.5)+.054*(chop-.5);
      // Shoaling waves travel towards decreasing depth. Vary their
      // arrival along the coast and let old foam fragment behind them.
      // Stagger the breaking point along the beach. The broader
      // patches travel with the swell while the fine froth drains.
      float surf=(1.-smoothstep(.18,.72,depth))*(1.-smoothstep(.06,.32,footprint));
      float groupSea=.5;
      if(surf>.001)groupSea+=
        (swellNoise(wp.xz*vec2(.31,.43)+vec2(.36,.28)*t)-.5)*(1.-smoothstep(.07,.31,footprint));
      float phase=edge*10.8+t*1.44+3.7*roll+.49*chop+1.86*(groupSea-.5);
      // Let the swell steepen over a beach, but leave the separate
      // rock wash in charge at a cliff or a sharp change of bed.
      float beach=surf*smoothstep(.008,.047,gradeSea)*(1.-smoothstep(.36,.86,gradeSea));
      float pushSea=cos(phase);
      float liftSea=sin(phase);
      float run=0.;
      if(depth<.56&&length(p)>39.){
        vec2 pulse=shorePulse(wp.xz,t);
        run=pulseReach(pulse);
        // Blend the two directions around the cycle, never the angles.
        // Opposing crests cancel in patches as the swell shoals.
        float joinWave=beach*smoothstep(39.,42.,length(p))*(1.-smoothstep(.11,.54,depth));
        float arrival=pulse.x+10.8*depth+.47*(chop-.5);
        pushSea=mix(pushSea,cos(arrival),joinWave);
        liftSea=mix(liftSea,sin(arrival),joinWave);
      }
      float resolvedSea=beach*(1.-smoothstep(.012,.076,footprint));
      if(resolvedSea>.001){
        // Carry the film with the crest, then draw it back down the
        // slope. Blend offset samples to keep the foam from stretching
        // around bends where adjacent current directions diverge.
        vec2 q1,q2;
        vec2 velocity=onshore*(.93*pushSea-.19)+.21*N.xz;
        vec2 filmSite=wp.xz-.41*onshore*liftSea;
        float weight=filmFlow(filmSite,t,vec2(.036,-.052),velocity,q1,q2);
        vec2 gain=filmContrast(length(q2-q1),weight);
        float web=(mix(noiseSea(q1*2.7),noiseSea(q2*2.7),weight)-.5)*gain.x;
        float bead=(mix(noiseSea(q1*8.6),noiseSea(q2*8.6),weight)-.5)*gain.y;
        float film=smoothstep(-.23,.25,web+.43*bead*capillary);
        if(filmReady>.5)film=mix(film,foamFilm(q1,q2,weight,gain,filmLod),.81*capillary);
        froth=mix(froth,film,.82*resolvedSea);
      }
      // Average the breaking edge over the phase swept by one pixel.
      // Use both components so the estimate survives a phase wrap.
      float phaseSpan=length(vec2(fwidth(pushSea),fwidth(liftSea)));
      float lip=smoothstep(.62,.985,pushSea);
      if(surf>.001&&phaseSpan>.04){
        float halfStep=min(1.25,.289*phaseSpan);
        float centre=pushSea*cos(halfStep),spread=liftSea*sin(halfStep);
        lip=.5*(smoothstep(.62,.985,centre-spread)+smoothstep(.62,.985,centre+spread));
      }
      float laceMask=smoothstep(.24,.76,.53*chop+.47*froth+.12*(roll-.5));
      float breakStrength=smoothstep(.22,.63,.64*groupSea+.36*roll);
      float breaker=surf*lip*(.16+.84*laceMask)*(.17+.83*breakStrength);
      // The trailing foam thins as the crest passes. Open clear windows
      // in the returning water instead of painting the whole depth band.
      float spentWave=.5+.5*(pushSea*cos(1.18)+liftSea*sin(1.18));
      float streak=.48*chop+.34*froth+.18*roll;
      float wash=surf*smoothstep(.38,.93,spentWave)*smoothstep(.31,.73,streak)*(.42+.58*breakStrength);
      wash=max(wash,(.12+.34*spentWave)*(1.-smoothstep(.01,.12,edge))*laceMask);
      // On the advancing face the normal tips towards dry land.
      float steepness=(.11+.095*lip)*beach*mix(.56,1.,laceMask);
      N.xz-=onshore*steepness*liftSea;
      N=normalize(N);
      vec3 sky=mix(vec3(.55,.74,.86),vec3(.92,.47,.24),dusk);
      vec3 col=mix(vec3(.034,.265,.209),vec3(.006,.046,.087),smoothstep(.08,1.82,depth+.24*roll));
      float shallows=smoothstep(.05,.4,depth)*(1.-smoothstep(.56,2.1,depth));
      float caustic=1.-smoothstep(.01,.115,abs(.63*roll+.37*chop-.51));
      col+=vec3(.014,.116,.108)*shallows*(.38+caustic*capillary);
      // Anchor sand ripples to the bottom. Wave slopes bend the view
      // through the water, with less displacement at the strand line.
      float facingSea=clamp(dot(N,eye),.035,1.);
      float path=max(0.,depth)/sqrt(.44+.56*facingSea*facingSea);
      if(path<1.6){
        vec2 sand=wp.xz+path*(.34*N.xz-.48*eye.xz);
        float ridges=sin(dot(sand,vec2(9.,17.))+2.6*noiseSea(sand*.77));
        float grains=noiseSea(sand*8.3);
        float detail=1.-smoothstep(.009,.051,footprint);
        vec3 floorLight=vec3(.34,.275,.16)*(.88+detail*(.1*ridges+.24*(grains-.5)));
        floorLight+=vec3(.1,.14,.088)*caustic*shallows*detail;
        vec3 transmission=exp(-path*vec3(4.8,2.1,1.55));
        col=mix(col,floorLight,transmission*(1.-smoothstep(.92,1.6,path)));
      }
      col=mix(col,sky,.84*dielectric(facingSea));
      // Broaden unresolved highlights and conserve their energy as the
      // camera rises from the beach to the district overview.
      float power=mix(134.,26.,smoothstep(.04,.44,footprint));
      vec3 sun=normalize(mix(vec3(-.52,.87,-.44),vec3(.11,.29,.95),dusk));
      float spec=pow(clamp(dot(reflect(-eye,N),sun),0.,1.),power)*power/134.;
      spec*=.46+.54*smoothstep(.16,.75,chop);
      float foam=smoothstep(.093,.172,h)*smoothstep(.5,.86,chop);
      col=mix(col,vec3(.76,.95,.94),.82*bowFoam);
      foam=max(foam,bowFoam);
      col+=vec3(.22,.32,.34)*foam*(1.-smoothstep(.08,.32,footprint));
      col+=mix(vec3(2.63,2.31,1.89),vec3(6.,3.,1.2),dusk)*spec;
      float churn=clamp(.42*wash+breaker*(.35+.63*froth),0.,.89);
      vec3 foamLight=mix(vec3(.83,.96,.97),vec3(.51,.73,.75),
        resolvedSea*(1.-smoothstep(.18,.75,froth))*(1.-.7*lip));
      col=mix(col,foamLight,churn);
      if(depth<.56&&length(p)>39.){
        // A falling wave drains seaward in fingers. Let a fresh crest
        // flood those channels instead of retracing the outgoing foam.
        float falling=smoothstep(-.012,.025,swashHeight(wp.xz,t-.16)-run);
        float spent=1.-smoothstep(.02,.19,run);
        float retreat=spent*(.38+.62*falling);
        vec2 drainSite=wp.xz+onshore*(1.46*retreat);
        float channel=swellNoise(drainSite*.29+vec2(.073,-.04)*t);
        float tongue=smoothstep(.22,.79,.69*channel+.31*roll);
        float reach=retreat*(.075+.21*tongue);
        float scallop=(.018+.071*falling)*(chop-.5)+.043*(froth-.5);
        float contour=depth-reach+scallop;
        // Convert the width in metres to a depth interval on this
        // slope. Conserve coverage when a pixel spans the whole lip.
        float width=clamp(.39*gradeSea,.019,.061)*(.73+.52*tongue);
        float filterWidth=width+min(.19,.5*depthPixel);
        float rim=(1.-smoothstep(.13*filterWidth,filterWidth,abs(contour)))*width/filterWidth;
        float trailing=1.-smoothstep(.01,.12,abs(contour+.074*retreat));
        float gaps=smoothstep(.32,.68,.44*channel+.34*froth+.22*chop);
        float broken=max(rim*(.16+.84*gaps),.57*trailing*falling*gaps*laceMask);
        float foamLine=broken*(.38+.56*froth)*smoothstep(39.,42.,length(p))*
          (1.-smoothstep(.32,.73,gradeSea))*(1.-smoothstep(.14,.55,footprint));
        col=mix(col,foamLight,foamLine);
        foam=max(foam,foamLine);
      }
      // Carry the colour of the outer shelves out over the shallows.
      // Project back along the view ray for a broken dark reflection.
      float rangeXZ=length(p);
      if(rangeXZ>39.&&rangeXZ<58.&&distanceSea<46.){
        float bank=texture2D(rockLine,wp.xz/768.+.5).r;
        if(bank>.01){
          float gap=2.5*sqrt(max(0.,1.-bank));
          float surge=(depth<.56?run:swashHeight(wp.xz,t))*4.+.31*h;
          float reach=.37+1.16*surge+.37*roll+.29*(chop-.5);
          float film=1.-smoothstep(.2,1.08+surge,gap);
          float crest=1.-smoothstep(.045,.31,abs(gap-reach+.22*(froth-.5)));
          float frothMask=smoothstep(.15,.83,.49*froth+.51*chop+.14*surge);
          float lace=clamp(film*(.26+.73*frothMask)+crest*(.24+.54*frothMask),0.,1.);
          lace*=smoothstep(.01,.27,bank)*(1.-smoothstep(27.,46.,distanceSea));
          col=mix(col,vec3(.78,.93,.91),lace);
          foam=max(foam,lace);
        }
      }
      if(rangeXZ>39.&&rangeXZ<145.){
        vec2 flow=p/288.+.5;
        vec2 reefSample=texture2D(reefs,flow).rg;
        float bar=reefSample.r;
        col=mix(col,vec3(.034,.28,.245),smoothstep(.09,.34,bar)*.76);
        // Reflect the resolved swell and part of the finer chop. Trace
        // in metres, with short first steps to catch narrow inlet fins.
        vec3 longNormal=normalize(vec3(-swellSlope.x,1.,-swellSlope.y));
        vec3 ray=reflect(-eye,normalize(mix(longNormal,N,.36)));
        float silhouette=0.;
        if(ray.y>-.09&&ray.y<.85){
          for(int j=1;j<=${low?6:10};j++){
            float stepNo=float(j);
            float reach=stepNo*(3.+stepNo*${low?'2.1':'.96'});
            vec2 sampleUV=flow+ray.xz*(reach/(288.*6.5));
            float summit=textureLod(reefs,sampleUV,0.).b*96.;
            float above=summit-wp.y-max(.012,ray.y)*reach;
            float hit=smoothstep(.04,.65+.024*reach,above)*smoothstep(.05,.72,summit);
            silhouette=max(silhouette,hit*(1.-smoothstep(22.,135.,reach)));
          }
          float visibility=smoothstep(-.09,.016,ray.y)*(1.-smoothstep(.55,.85,ray.y));
          float coverage=smoothstep(39.,46.,rangeXZ)*(1.-smoothstep(134.,145.,rangeXZ));
          col=mix(col,vec3(.033,.073,.082),.74*visibility*silhouette*coverage);
        }
        // Broad breakers wrap around the sea stacks. Leave patches
        // of darker water between the advancing crest and spent foam.
        float gap=15.6*sqrt(max(0.,1.-reefSample.g));
        float surge=.5+.5*sin(.77*gap+1.53*t+3.1*roll);
        float wet=1.-smoothstep(1.7,max(2.,6.8+2.2*roll+7.*h),gap);
        float curl=smoothstep(.62,.96,surge+.21*h)*(1.-smoothstep(5.,13.,gap));
        float lace=clamp(.76*wet+.68*curl,0.,1.)*smoothstep(.15,.83,.47*chop+.53*froth+.29*wet);
        col=mix(col,vec3(.78,.93,.91),lace);
        foam=max(foam,lace);
      }
      // Refract the southern swell around both feet of the arch.
      // Keep the deeper channel between them open to the horizon.
      vec2 capeUV=(wp.xz-vec2(128.,3408.))/vec2(768.,384.);
      if(max(abs(capeUV.x),abs(capeUV.y))<.5){
        float bank=texture2D(capeLine,capeUV+.5).r;
        float gap=22.*sqrt(max(0.,1.-bank));
        float shoal=smoothstep(.04,.84,bank);
        float pulse=.5+.5*sin(.59*gap+1.27*t+1.83*roll);
        float reach=3.6+9.*h+2.7*roll+1.8*pulse;
        float film=1.-smoothstep(1.,max(2.,reach),gap);
        float breaking=shoal*smoothstep(.55,.94,pulse+.34*h);
        float spray=clamp(.89*film+.56*breaking,0.,1.)*smoothstep(.1,.77,.6*chop+.4*froth+.21*film);
        col=mix(col,vec3(.044,.27,.25),.69*shoal);
        col=mix(col,vec3(.81,.92,.89),spray);
        foam=max(foam,spray);
      }
      // The moored boat displaces the chop without a travelling wake.
      // Break up the contact line with the same crests as open water.
      #ifdef QUAY_WASH
      vec2 berth=abs(wp.xz-tugPosition.xz);
      if(berth.x<5.5&&berth.y<10.5&&distanceSea<41.){
        vec3 localHull=(tugFromWorld*vec4(wp,1.)).xyz;
        float gap=hullGap(localHull);
        float detail=1.-smoothstep(.056,.25,footprint);
        float contact=(1.-smoothstep(.0,1.16,gap))*detail;
        float surge=smoothstep(-.11,.16,h+.52*localHull.y+.11*(chop-.5));
        float lace=1.-smoothstep(.024,.14+.33*surge,abs(gap-.09-.17*(froth-.5)));
        float bubbles=lace*smoothstep(.22,.79,froth+.29*surge)*detail;
        col*=1.-.57*contact;
        col=mix(col,vec3(.69,.86,.85),bubbles*.78);
        foam=max(foam,bubbles);
      }
      #endif
      float haze=smoothstep(32.,235.,distanceSea)*(1.-smoothstep(720.,2450.,cameraPosition.y));
      // The opaque sea can carry its signed wave slope in the unused
      // alpha channel of the scene target. Keep the foam nearly opaque.
      // Short cross-waves still interrupt a reflection after the
      // footprint filter has flattened the long swell at grazing angles.
      // Separate the broad wave from the fine chop. Preserve its
      // reflected elevation even where the small ripples average out.
      vec3 crestNormal=normalize(vec3(-swellSlope.x,1.,-swellSlope.y));
      float crestTurn=reflect(-eye,crestNormal).y-eye.y;
      float fineTurn=dot(N.xz-crestNormal.xz,eye.xz)*1.8+.18*(chop-.5)+.095*(roll-.5);
      float rayScale=waterRayScale(wp.xz);
      float ripple=clamp((crestTurn+.21*clamp(fineTurn,-.25,.25))/rayScale,-.25,.25);
      float whitewater=clamp(mix(wash+breaker*.79,churn*1.24,resolvedSea)+foam,0.,1.);
      float seaMask=mix(.35+ripple,1.,smoothstep(.16,.88,max(whitewater,haze)));
      // The stairwell remains dry as the lattice translates over it.
      if(abs(wp.x-195.)<2.13&&abs(wp.z-120.25)<4.7)discard;
      gl_FragColor=vec4(mix(col,mix(vec3(.34,.472,.516),vec3(.78,.43,.27),dusk),haze),seaMask);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  // Let opaque silhouettes and land fill depth before evaluating
  // the swell and its four neighbouring normal samples.
  const water=new T.Mesh(surface,mat)
  water.frustumCulled=false
  water.renderOrder=6
  scene.add(water)
  // Project soft foam particles along the same contour used by the beach.
  const foam=new T.BufferGeometry(),points=[]
  for(let i=0;i<(low?4500:14000);i++){
    const a=Math.random()*tau
    let lo=260,hi=335
    for(let j=0;j<9;j++){
      const m=(lo+hi)/2
      if(earth(sin(a)*m,cos(a)*m)>0)lo=m
      else hi=m
    }
    const r=hi+Math.random()**2*2.4
    points.push(sin(a)*r,Math.random()*.09,cos(a)*r)
  }
  const impulses=new Array(points.length/3*4).fill(0)
  // Keep the salt spray in the shore foam draw. A deterministic fan
  // spreads from each cut, with the highest drops leaving first.
  for(const {x,z,nx,nz} of washMap.jets){
    const count=low?5:12
    for(let i=0;i<count;i++){
      const u=(i+.5)/count-.5
      const seed=.5+.5*sin(x*17.2+z*2.7+i*19.7)
      points.push(x+nx*.13-nz*u,.014,z+nz*.13+nx*u)
      impulses.push(nx,nz,u,seed)
    }
  }
  foam.setAttribute('position',new T.Float32BufferAttribute(points,3))
  foam.setAttribute('impulse',new T.Float32BufferAttribute(impulses,4))
  scene.add(new T.Points(foam,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:mat.uniforms,
    vertexShader:runup+`uniform float t;varying float foam;
      attribute vec4 impulse;
      void main(){
        vec3 p=position;
        float range=distance(cameraPosition,p);
        float size=48.;
        foam=0.;
        if(range>146.){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
        }
        if(dot(impulse.xy,impulse.xy)>.5){
          float seed=impulse.w;
          vec2 coast=impulse.xy;
          vec2 along=vec2(-coast.y,coast.x);
          vec2 origin=p.xz-along*impulse.z;
          float phase=.47*sin(dot(origin,vec2(.73,.61)));
          float age=mod(t+phase+.18*seed+.06*impulse.z,1.08);
          float surge=smoothstep(.068,.228,swashHeight(origin,t-age));
          float speed=(2.18+2.17*seed)*sqrt(surge);
          float life=2.*speed/9.81;
          foam=surge*smoothstep(0.,.052,age)*(1.-smoothstep(.72,1.,age/max(.01,life)));
          p.xz+=age*(coast*(.45+.73*seed)+along*impulse.z*1.84);
          p.y+=age*(speed-4.905*age);
          size=27.+21.*(1.-seed);
        }else{
          float crest=swashHeight(p.xz,t-.16*position.y);
          foam=smoothstep(.016,.22,crest);
          p.xz+=normalize(p.xz)*(.25-.73*foam);
          p.y=p.y*(.25+.75*foam)+.49*crest;
        }
        foam*=1.-smoothstep(75.,146.,range);
        if(foam<.002){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;gl_PointSize=clamp(size/max(.1,-eye.z),1.,21.);
      }`,
    fragmentShader:`varying float foam;
      void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(.93,1.,1.,.62*foam*exp(-10.*dot(d,d)));}`
  })))
  let next=0
  return {fluid,swellHeight,waveVertex,shoals,dusk,update(t,dt,player){
    mat.uniforms.t.value=t
    mat.uniforms.swimPower.value=player?.swim?player.wakePower:0
    if(player?.wakePower>0){
      const {x,z}=player.wakeVelocity
      const speed=Math.hypot(x,z)
      mat.uniforms.swimmer.value.set(player.p.x,player.p.z,x/speed,z/speed)
    }else mat.uniforms.swimmer.value.set(0,0,0,0)
    if(t<next||!dt)return
    next=t+.05
    fluid.step(.05,null,{swell:{x:.12,z:-.7,length:4}})
    for(let i=0;i<n*n;i++)data[i]=Math.round(255*clamp(.5+fluid.surfaceHeight(-29+(i%n+.5)*28/n,31+(Math.floor(i/n)+.5)*22/n)/.6))
    field.needsUpdate=true
  }}
}
