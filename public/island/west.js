import {salvage} from './salvage.js'
import {bridgeSteel} from './viaduct.js'
import {foundryStop} from './roads.js'
import {belt as line,beltLength,parcels,lightCount,millDoor} from './oreLine.js'
import {spansLane} from './crossings.js'
import {valleyLane} from './valley.js'
import {reserved} from './southern.js'
import * as T from 'three'

// Southbound arterial, westbound exit and the foundry yard.
export const corridor=(x,z)=>spansLane(x,z)||Math.hypot(x+117,z+201.5)<13||Math.abs(x-195)<26&&Math.abs(z-120.25)<27||Math.abs(x-136.5)<27&&Math.abs(z+26)<35||Math.abs(x)<38&&Math.abs(z)<36||Math.abs(x-221)<5.81&&Math.abs(z+91)<48||valleyLane(x,z)||reserved(x,z)||Math.abs(x+108)<10&&z> -64&&z<247||
  Math.abs(x)<10&&Math.abs(z)>233||
  x< -108&&x> -209&&Math.abs(z-92)<10||
  x< -204&&x> -267&&z>61&&z<124

export function grade(x,z,h){
  const ramp=Math.max(Math.abs(x+108)-8,-60-z,z-244)
  const yard=Math.max(x+205,-264-x,62-z,z-122)
  const rampEnd=Math.max(Math.abs(z-92)-7.5,x+108,-210-x)
  const d=Math.min(ramp,yard,rampEnd)
  const ground=T.MathUtils.lerp(.96,h,T.MathUtils.smoothstep(d,0,6))
  // Cut through the embankment below the suspended road deck.
  const cut=Math.max(Math.abs(x+163)-33,Math.abs(z-92)-14+3.8*Math.sin(x*.14)+1.17*Math.sin(z*.62+x*.21))
  return T.MathUtils.lerp(-3.5,ground,T.MathUtils.smoothstep(cut,0,6))
}
const pressX=-236.45
const archStarts=[-122,-162]
const archHeight=metres=>2+12*Math.sin(Math.PI*metres/40)
const entryX=archStarts[0]-6,entryY=7.38,entryWidth=7.21
const entryHalfHeight=entryWidth*112/1024
export function pressCeiling(x,z){
  // Follow the underside of each four-metre chord, including the
  // suspended walk. Ease down before the eye reaches a beam or sign.
  if(x> -203&&x< -119&&Math.abs(z-92)<6.1){
    const gap=Math.max(0,Math.abs(x-entryX)-.6)
    let roof=entryY-entryHalfHeight-.49+.17*gap*gap
    for(const start of archStarts){
      const station=start-x
      if(station<0||station>40)continue
      const along=T.MathUtils.clamp(station,8,32)
      const a=Math.min(28,4*Math.floor(along/4))
      const y=T.MathUtils.lerp(archHeight(a),archHeight(a+4),(along-a)/4)
      const end=Math.max(0,Math.abs(station-along)-.65)
      roof=Math.min(roof,y-.75+.16*end*end)
    }
    return roof
  }
  if(Math.abs(x-pressX)>5)return Infinity
  const end=Math.max(0,Math.abs(Math.abs(z-92)-16)-6.3)
  return 5.38+end*end
}
export function road(x,z){
  return (Math.abs(x+108)<=6&&z>=-60&&z<=244)||
    (Math.abs(x-pressX)<=3.1&&Math.abs(z-92)<=28)||
    (x>=-264&&x<=-114&&Math.abs(z-92)<=(x< -254?3.8:5.6))
}
export function west(scene,blocks,surface,wind,low){
  const iron=surface('cracked_concrete',1),tar=surface('asphalt_02',1)
  const zinc=surface('damaged_plaster',1),wood=surface('brown_planks_03',1)
  const paint=new T.MeshStandardMaterial({roughness:.69,metalness:.32})
  const girder=bridgeSteel(zinc.map)
  const deck=iron.clone()
  deck.onBeforeCompile=shader=>{
    // The whole crossing shares a metre-scale concrete surface. Avoid
    // repeating the same crack on each four-metre section of the deck.
    shader.vertexShader='varying vec2 roadway;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      roadway=(instanceMatrix*vec4(position,1.)).xz-vec2(-122.,92.);
      if(normal.y>.5){
        vMapUv=vec2(roadway.x,-roadway.y)*.29;
        vNormalMapUv=vMapUv;
      }
    `)
    shader.fragmentShader='varying vec2 roadway;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float stone=texture2D(map,roadway*.73).r;
      float silt=texture2D(map,roadway*.083).g;
      float lane=abs(roadway.y+.13*sin(.31*roadway.x)+.11*stone);
      float wheel=abs(abs(lane-2.66)-.84);
      float trail=(1.-smoothstep(.07,.38,wheel))*(1.-smoothstep(.19,.62,stone));
      float shoulder=smoothstep(3.66,5.18,lane+.57*silt);
      float joint=abs(fract(roadway.x/4.+.5)-.5)*4.;
      float pixelWidth=max(.001,fwidth(roadway.x));
      float cut=1.-smoothstep(.0,.027+pixelWidth,joint);
      float band=1.-smoothstep(.047,.079+pixelWidth,joint);
      float steelBand=band*(1.-smoothstep(.03,.14,pixelWidth));
      diffuseColor.rgb*=.79+.41*stone+.32*silt-.24*trail;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.132,.066,.029),shoulder*(.42+.46*silt));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.108,.087)*(1.-.91*cut),steelBand);
      // Worn enamel breaks at the expansion strips. Filter across the
      // paint as well as along the road at shallow driving angles.
      float across=abs(roadway.y);
      float blur=max(.008,.5*fwidth(roadway.y));
      float stripe=1.-smoothstep(.078-blur,.078+blur,abs(across-4.51));
      float dash=1.-smoothstep(.069-blur,.069+blur,across);
      float endGap=abs(mod(roadway.x,4.)-2.);
      dash*=1.-smoothstep(1.06-pixelWidth,1.06+pixelWidth,endGap);
      float fleck=smoothstep(.04,.31,stone+.16*silt);
      float paint=max(stripe,dash)*fleck*(1.-steelBand)*(1.-smoothstep(.08,.27,blur));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.665,.49),paint*.83);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.92-.19*trail,.42,steelBand);
    `)
  }
  // Keep corrosion in world metres on long beams, rails and short
  // brackets alike. Secondary pitting comes from the same zinc map.
  paint.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:zinc.map}
    shader.fragmentShader='uniform sampler2D patina;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec2 sheet=vec2(site.x+.61*site.z,site.y+.37*site.z);
      vec3 stains=texture2D(patina,sheet*vec2(.43,.16)).rgb;
      float pits=texture2D(patina,sheet*2.69).r;
      float decay=(1.-smoothstep(.035,.32,stains.r+.27*pits))*.51;
      float apron=1.-smoothstep(1.,2.4,site.y+.45*pits);
      diffuseColor.rgb*=.8+.38*stains.g+.22*pits-.23*apron;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.052,.017),decay*(.31+.69*apron));
    `)
  }
  tar.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      bool crossLane=abs(site.x-(${pressX.toFixed(2)}))<3.11&&abs(site.z-92.)>5.6;
      vec2 lane=crossLane?vec2(site.x-(${pressX.toFixed(2)}),site.z):
        site.x< -114.?vec2(site.z-92.,site.x):vec2(site.x+108.,site.z);
      float grit=texture2D(map,site.xz*.76).r;
      float offset=.1*sin(lane.y*.36)+.1*sin(lane.y*.61)+.08*grit;
      float tracks=abs(abs(abs(lane.x+offset)-2.66)-.84);
      float wear=1.-smoothstep(.06,.39,tracks);
      float seam=1.-smoothstep(.008,.056,abs(fract((lane.y+grit*.15)/4.)-.5)*4.);
      float verge=smoothstep(3.45,5.47,abs(lane.x)+grit);
      diffuseColor.rgb*=.96+.47*grit-.26*wear-.42*seam;
      diffuseColor.rgb+=vec3(.058,.036,.021)*verge;
      // Worn wheel paths converge on the loading line. Keep the
      // diagonals out of the truck lane and filter them at a distance.
      vec2 bay=vec2(site.x-(${foundryStop.toFixed(1)}),site.z-92.);
      float pixel=max(fwidth(bay.x),fwidth(bay.y));
      if(crossLane){
        float hall=abs(bay.y)-16.;
        float shade=1.-smoothstep(4.5,6.6,abs(hall));
        float lamps=exp(-1.32*pow(abs(mod(hall+2.,4.)-2.),2.)-.63*pow(abs(abs(lane.x)-1.51),2.));
        float tread=1.-smoothstep(.1,.38,abs(abs(lane.x+offset)-.86));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.36,.33)+lamps*vec3(.67,.46,.23),shade);
        diffuseColor.rgb*=1.-.33*tread;
        float stripe=1.-smoothstep(.047,.047+max(.012,pixel),abs(abs(lane.x)-2.15));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.31,.06),stripe*smoothstep(.03,.24,grit));
      }
      if(site.x< -251.&&abs(bay.y)<3.8){
        float shade=1.-smoothstep(3.,5.5,abs(site.x+257.));
        float row=abs(mod(site.x+257.,2.67)-1.335);
        float lamp=exp(-1.77*row*row-.62*pow(abs(abs(bay.y)-1.55),2.));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.36,.33,.31)+vec3(.65,.46,.24)*lamp,shade);
      }
      if(abs(bay.x)<15.&&abs(bay.y)<4.8){
        float side=abs(bay.y);
        float edge=clamp(pixel,.014,.29);
        float detail=1.-smoothstep(.085,.29,pixel);
        float bayLength=1.-smoothstep(8.,14.,abs(bay.x-1.));
        float rubber=1.-smoothstep(.06,.32,abs(abs(bay.y+offset)-.81));
        float stopLine=1.-smoothstep(.09,.09+edge,abs(bay.x+2.35));
        float stripe=1.-smoothstep(.045,.045+edge,abs(side-2.21));
        float diagonal=abs(fract((bay.x+side)*.79)-.5);
        float hatch=(1.-smoothstep(.18,.18+edge,diagonal))*smoothstep(2.42,2.52,side);
        float paint=max(stripe,max(stopLine,hatch))*(1.-smoothstep(3.76,3.91,side))*
          smoothstep(2.42,2.77,abs(site.x-(${pressX.toFixed(2)})));
        float chips=smoothstep(.018,.19,grit+.035*sin(bay.x*32.+bay.y*14.));
        diffuseColor.rgb*=1.-.39*bayLength*rubber;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.34,.047),
          detail*bayLength*paint*chips*(.8-.48*rubber));
      }
    `)
  }
  const bulbs=new T.MeshBasicMaterial()
  const oxide=0x633523,rust=0x91452b,black=0x27282a,grey=0x687277,gold=0xd88a2e,white=0xf7ead2
  const box=new T.BoxGeometry(),pipe=new T.CylinderGeometry(1,1,1,16)
  const obj=new T.Object3D(),batches=new Map()
  const solid=(x,z,w,d)=>blocks.push({x,z,w:w/2,d:d/2,metric:true})
  function build(mat,color,x,y,z,w,h,d,rz=0,geo=box,rx=0,ry=0,order=ry?'ZYX':'XYZ'){
    const key=[geo.id,mat.id,Math.floor(x/50),Math.floor(z/50)].join('/')
    if(!batches.has(key))batches.set(key,{mat,geo,items:[]})
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,order);obj.scale.set(w,h,d);obj.updateMatrix()
    batches.get(key).items.push([obj.matrix.clone(),new T.Color(color)])
  }
  function sign(x,y,z,w,label,angle,single=false){
    const canvas=document.createElement('canvas')
    canvas.width=1024;canvas.height=224
    const c=canvas.getContext('2d')
    c.fillStyle='#10353c';c.fillRect(0,0,1024,224)
    c.strokeStyle='#fcebd0';c.lineWidth=6;c.strokeRect(9,9,1006,206)
    c.font='bold 115px Arial';c.fillStyle='#fff9df';c.textAlign='center'
    c.fillText(label,512,153,945)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    const plate=new T.Mesh(new T.PlaneGeometry(w,w*224/1024),new T.MeshBasicMaterial({map,side:single?T.FrontSide:T.DoubleSide}))
    plate.position.set(x,y,z);plate.rotation.y=angle;scene.add(plate)
  }
  for(let i=0;i<76;i++){
    const z=-58+4*i
    build(tar,0xaaa7a6,-108,.77,z,12,.52,4)
    build(paint,white,-108,1.041,z,.12,.015,2.12)
    for(const s of [-1,1]){
      const x=-108+5.79*s
      // Draw and collide with the very same four-metre sections.
      // Wider exits give a turning car room to clear
      // the ends of the rails on both sides of the carriageway.
      if(s<0&&Math.abs(z-92)<8||(z-2)%28===0||(z-34)%84===0)continue
      solid(x,z,.17,4)
      build(paint,white,x-s*.48,1.04,z,.145,.014,4)
      build(paint,grey,x,1.73,z,.16,.27,4)
      build(paint,grey,x,1.38,z,.12,.12,4)
      for(const y of [1.61,1.83])build(paint,0xa9b2ac,x-s*.078,y,z,.058,.047,4)
      if(i%3===0)build(bulbs,s>0?0xffcb72:0xfff4de,x-s*.095,1.94,z,.087,.127,.12)
      build(paint,black,x,1.36,z,.14,.85,.14)
      build(paint,white,x,1.96,z,.09,.08,4)
      if(i%7===0){
        build(paint,grey,x,4.6,z,.091,7.3,.091,0,pipe)
        build(paint,grey,x-s*.86,8.56,z,2,.09,.12,-s*.4)
        build(bulbs,white,x-s*2,8.91,z,.9,.084,.32)
      }
    }
  }
  for(const x of [-114,-102])build(paint,grey,x,4.5,42,.25,7.4,.25)
  for(const y of [6.9,7.96])build(paint,grey,-108,y,42,12.4,.13,.13)
  for(let i=0;i<12;i++)build(paint,grey,-113.5+i,7.42,42,1.47,.084,.084,i%2?.81:-.81)
  sign(-105,7.39,41.81,5.87,'WITTERINGS   ↑',Math.PI)
  sign(-111,7.39,41.81,5.87,'LEE’S PARK   →',Math.PI)
  for(let i=0;i<35;i++){
    const x=-116-i*4
    build(i<2||i>=22?tar:deck,0xb4a99c,x,.75,92,4,.56,11.2)
    if(i<2||i>=22)continue
    build(paint,black,x,.23,92,.48,.65,11.9)
    for(const s of [-1,1]){
      const z=92+5.23*s
      build(paint,rust,x,.59,z,4,.98,.45)
      for(const y of [1.43,1.94])build(paint,grey,x,y,z,4,.079,.09)
      build(paint,black,x,1.54,z,.13,1.22,.16)
      if(i%5===2)build(iron,0x77716a,x,-1,z,2.22,4.2,2.22)
    }
  }
  for(const s of [-1,1])solid(-162,92+s*5.28,80,.45)
  build(tar,0x897e72,-259,.75,92,10,.56,7.6)
  for(const start of archStarts){
    for(let i=0;i<20;i++){
      const x=start-2*i,y=archHeight(i*2),b=archHeight(i*2+2)
      const a=Math.atan2(y-b,2),len=Math.hypot(2,b-y)
      for(const s of [-1,1]){
        const z=92+5.17*s
        for(const offset of [0,1.22]){
          const cy=(y+b)/2+offset
          build(girder,rust,x-1,cy,z,len+.12,.43,.19,a)
          for(const flange of [-.21,.21]){
            build(girder,oxide,x-1-flange*Math.sin(a),cy+flange*Math.cos(a),z,len+.16,.074,.63,a)
          }
        }
        build(paint,black,x-1,(y+b)/2+.61,z,Math.hypot(2,y-b+1.22),.18,.33,Math.atan2(y-b+1.22,2))
        build(paint,black,x,(y+1)/2,z,.074,y-1,.074)
        build(paint,rust,x,y+.61,z,.38,1.6,.72)
        if(i%4===1)build(paint,gold,x,1.88,z-s*.2,.32,.48,.18)
      }
      // Bolted gussets on each suspension joint. The diagonal
      // ties alternate between the two chords at the crown.
      if(i%2===0)for(const s of [-1,1]){
        const z=92+s*4.83
        build(girder,oxide,x,y+.61,z,.65,1.78,.12)
        for(const k of [-1,1])for(const h of [0,1.22])
          build(paint,grey,x+.19*k,y+h,z-s*.081,.076,.106,.076,0,pipe,Math.PI/2)
      }
      if(y>7&&i%2===0){
        build(paint,black,x,y+.4,92,.39,.3,10.56)
      }
    }
  }
  for(const start of archStarts){
    for(let j=0;j<6;j++){
      const u=8+j*4,x=start-u-2
      // Join the actual crossbeam centres. The crest of the curved
      // arch sits above this straight chord between suspension points.
      const near=.4+archHeight(u)
      const far=.4+archHeight(u+4)
      const y=(near+far)/2,tilt=Math.atan2(near-far,4)
      const span=Math.hypot(4,near-far)
      for(const s of [-1,1]){
        build(girder,0x614740,x,y,92,Math.hypot(span,10.24),.16,.19,tilt,box,0,s*Math.atan2(10.24,span))
      }
      // Remnants of the overhead timber walk. Support both ends on
      // the steelwork and leave daylight through the missing boards.
      const bay=j+(start===-122?0:6)
      const centre=92+(start===-122?-1.27:1.27)
      for(const side of [-1,1]){
        const z=centre+side*2.35
        build(girder,oxide,x,y-.48,z,span+.08,.22,.14,tilt)
        build(girder,rust,x,y-.38,z,span+.08,.048,.3,tilt)
        build(paint,black,x+2,near-.3,z,.26,.56,.27)
        if(j===5)build(paint,black,x-2,far-.3,z,.26,.56,.27)
      }
      const count=Math.round(span/.34),pitch=span/count
      for(let k=0;k<count;k++){
        const seed=bay*47+k*13
        if(((bay===2||bay===9)&&k>1&&k<count-2)||Math.sin(seed*1.73)>.78)continue
        const t=(k+.5)/count
        const overhang=.44+.28*Math.sin(seed*.94)
        const tint=[0x724432,0x875738,0x58372a,0x94623d][seed%4]
        build(wood,tint,x+2-4*t,near+(far-near)*t-.31,
          centre+.13*Math.cos(seed),pitch-.023,.095,5.12+overhang,tilt)
      }
    }
  }
  // Bolt the two sign faces to the uprights at the six-metre station.
  build(girder,oxide,entryX,entryY,92,.18,2*entryHalfHeight+.12,entryWidth+.14)
  for(const s of [-1,1]){
    build(girder,grey,entryX,entryY+s*.56,92,.14,.12,10.36)
    const z=92+s*5.17
    build(girder,rust,entryX,entryY,z,.32,1.93,.36)
    for(const h of [-.56,.56])build(paint,grey,entryX,entryY+h,z,.082,.48,.082,Math.PI/2,pipe)
  }
  sign(entryX+.1,entryY,92,entryWidth,'LEE’S PARK',Math.PI/2,true)
  sign(entryX-.1,entryY,92,entryWidth,'WITTERINGS   →',-Math.PI/2,true)
  // Workshops frame the arrival court. The original market remains
  // accessible from the north lane below the water tower.
  function shed(x,z,w,d,h,color,opening=0,cross=false){
    const lintel=7.65
    if(cross){
      for(const [left,right] of [[x-w/2,pressX-2.85],[pressX+2.85,x+w/2]]){
        const mid=(left+right)/2
        const side=mid<pressX?-1:1
        solid(mid-side*.12,z,right-left+.24,d+.22)
        build(zinc,color,mid,1+h/2,z,right-left,h,d)
      }
      build(zinc,color,pressX,(h+7.8)/2,z,5.7,h-5.8,d)
    }else if(opening){
      const flank=(d-opening)/2
      for(const side of [-1,1]){
        const centre=z+side*(opening+flank)/2
        solid(x,centre,w,flank)
        build(zinc,color,x,1+h/2,centre,w,h,flank)
      }
      build(zinc,color,x,(1+h+lintel)/2,z,w,1+h-lintel,opening)
    }else{
      solid(x,z,w,d)
      build(zinc,color,x,1+h/2,z,w,h,d)
    }
    build(iron,black,x,1+h,z,w+.82,.44,d+.82)
    for(const s of [-1,1]){
      for(let i=0;i<w;i+=.48){
        const px=x-w/2+i
        if(!cross||Math.abs(px-pressX)>2.85)build(paint,color,px,h*.5+1,z+s*d/2,.09,h,.14)
      }
      if(s>0)for(let i=0;i<d;i+=.46){
        const base=Math.abs(i-d/2)<opening/2+.05?lintel:1
        build(paint,color,x+w/2,(h+1+base)/2,z-d/2+i,.15,h+1-base,.088)
      }
      for(let i=0;i<w-2;i+=3){
        if(cross&&Math.abs(x-w/2+i+1.5-pressX)<4.03)continue
        build(paint,black,x-w/2+i+1.5,h*.71+1,z+s*(d/2+.12),2.24,1.47,.18)
        for(let j=0;j<3;j++)build(bulbs,(i+j)%4?0x564638:0xffbd69,x-w/2+i+.84+j*.66,h*.71+1,z+s*(d/2+.23),.57,1.13,.068)
      }
      for(const t of [-1,1])build(paint,black,x+t*w/2,h*.5+1,z+s*d/2,.42,h+.6,.42)
    }
    for(const v of [1.5,h*.46,h+.48]){
      if(opening&&v<lintel)continue
      build(paint,black,x+w/2+.13,v,z,.33,.28,d+.8)
    }
  }
  const lip=new T.CylinderGeometry(1.71,1.71,1.17,32,1,true)
  const lining=new T.MeshStandardMaterial({roughness:.89,side:T.DoubleSide})
  const walkway=new T.RingGeometry(1.62,2.58,32).rotateX(-Math.PI/2)
  const rail=new T.TorusGeometry(2.49,.045,6,32).rotateX(-Math.PI/2)
  for(const s of [-1,1]){
    const hall=92+s*16
    shed(-233,hall,17,11,10+s*2,s<0?0x87402b:0x706354,0,true)
    // Both workshops open onto the same cross street. End the asphalt
    // at the existing truck lane so the two surfaces never overlap.
    build(tar,0x927c6a,pressX,.75,92+s*16.8,6.2,.56,22.4)
    for(const side of [-1,1]){
      const portal=hall+side*5.5
      sign(pressX,7.56,portal+side*.22,5.52,s<0?'02   /   PRESS HALL':'03   /   ROLLING MILL',side<0?Math.PI:0)
      build(girder,black,pressX,6.61,portal,6.23,.43,.45)
      for(const y of [2.12,2.58,4.76]){
        const px=pressX+side*2.7
        build(paint,y>3?oxide:grey,px,y,hall,.095,10.96,.095,0,pipe,Math.PI/2)
        for(const offset of [-4,0,4])build(iron,black,px,y,hall+offset,.156,.13,.156,0,pipe,Math.PI/2)
      }
    }
    for(const offset of [-5.46,-4,0,4,5.46]){
      const station=hall+offset
      build(girder,oxide,pressX,6.33,station,5.7,.44,.28)
      for(const side of [-1,1]){
        const px=pressX+side*2.74
        build(girder,black,px,3.62,station,.24,5.24,.32)
        build(girder,oxide,px-side*.54,5.65,station,1.52,.16,.17,side*Math.PI/4)
        for(let band=0;band<4;band++)build(paint,gold,px,1.28+band*.43,station,.26,.18,.34)
        if(Math.abs(offset)<=4){
          build(iron,black,pressX+side*1.51,6.03,station,1.74,.19,.32)
          build(bulbs,0xffd697,pressX+side*1.51,5.91,station,1.58,.067,.25)
        }
      }
    }
    shed(-251,92+s*21,12,14,16,0x554d43)
    shed(-221,92+s*8.7,6,4,6,0x88604a)
    for(let i=0;i<5;i++){
      const x=i===4?-240.72:-212-7*i,z=92+s*(5.5+1.8*Math.sin(i*13))
      build(wood,0xad794b,x,1.77,z,1.72,1.55,1.65)
      solid(x,z,1.72,1.65)
      for(const y of [1.17,2.35])build(paint,black,x,y,z,1.78,.061,1.69)
    }
    const x=-248,z=92+12*s
    build(iron,0x764339,x,17,z,1.67,34,1.67,0,pipe)
    solid(x,z,3.34,3.34)
    for(let i=0;i<11;i++)build(paint,i>8?white:black,x,2+i*3.1,z,1.8,.37,1.8,0,pipe)
    build(paint,0x151514,x,34.025,z,1.69,.06,1.69,0,pipe)
    build(lining,0x4c3b33,x,34.58,z,1,1,1,0,lip)
    build(lining,0x56493e,x,29.3,z,1,1,1,0,walkway)
    for(const y of [29.3,29.83,30.39])build(paint,y===29.3?black:gold,x,y,z,1,1,1,0,rail)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,dx=Math.cos(a),dz=-Math.sin(a)
      build(paint,gold,x+2.49*dx,29.84,z+2.49*dz,.041,1.14,.041,0,pipe)
      if(i%2===0)build(paint,oxide,x+2.02*dx,28.76,z+2.02*dz,1.48,.14,.12,.76,box,0,a,'YXZ')
    }
    for(let i=0;i<3;i++){
      const x=-233-i*9
      const line=92+s*6
      build(girder,oxide,x,11.55,line,.54,21.2,.54)
      for(const side of [-1,1])build(girder,black,x+side*.29,11.55,line,.075,21.2,.66)
      build(iron,grey,x,1.42,line,.66,.94,.66)
      // Knee braces carry each gallery without narrowing the truck lane.
      for(const floor of [12,17,22]){
        build(girder,black,x,floor-.56,92,.42,.52,16)
        build(girder,oxide,x,floor-1.94,line-s*1.35,.27,.25,3.83,0,box,s*Math.PI/4)
        build(paint,grey,x+.343,floor-3.24,line,.045,.64,.59)
        if(i<2){
          build(girder,oxide,x-4.5,floor-.58,line,9,.54,.32)
          if(floor>12)for(const dir of [-1,1])
            build(girder,black,x-4.5+dir*2.25,floor-2.6,line,6.12,.21,.23,dir*Math.atan2(4.15,4.5))
        }
      }
      solid(x,92+s*6,.66,.66)
    }
  }
  stackDrift(scene,wind,zinc.map,low)
  shed(-257,92,9,19,24,0x503a32,7.6)
  for(const y of [12,17,22]){
    build(iron,0x55483d,-245,y,92,23,.67,16)
    for(const h of [.87,1.58])build(paint,gold,-233.4,y+h,92,.1,.1,16)
    for(let i=0;i<=16;i++)build(paint,black,-233.4,y+.94,84+i,.09,1.6,.09)
    for(let i=0;i<4;i++)build(zinc,rust,-245+i*3.4,y+2,85,3,3.5,2.64)
  }
  // The receiving bay sits in the sightline all the way across the river.
  // Set the shutter back behind a pair of flanged jambs and a rain hood.
  // Leave the bottom of the roller shutter above the truck clearance.
  // The illuminated ribs continue through the mill to the shore exit.
  build(paint,black,millDoor-.1,7.58,92,.22,1.84,8.48)
  for(let i=19;i<24;i++){
    const y=1.21+i*.292
    build(paint,i===19?gold:0x684636,-252.27,y,92,.14,.255,7.63)
    for(const side of [-1,1])
      build(bulbs,i===19?0xffbc53:0xed712d,-252.19,y,92+side*1.8,.047,.14,3.33)
  }
  for(const x of [-253,-255.65,-258.35,-261]){
    build(girder,oxide,x,7.31,92,.34,.64,7.6)
    build(paint,black,x,6.98,92,.54,.08,7.6)
    for(const side of [-1,1]){
      const z=92+side*3.79
      build(girder,black,x,4.02,z,.41,6,.19)
      for(let j=0;j<4;j++)build(paint,gold,x,1.26+.41*j,z,.43,.19,.21)
      build(girder,oxide,x,6.21,z-side*.78,.22,.21,2.18,0,box,-side*Math.PI/4)
      build(paint,black,x,6.86,92+side*1.55,.31,.16,2.17)
      build(bulbs,0xffdb94,x,6.76,92+side*1.55,.21,.057,1.97)
    }
  }
  for(const s of [-1,1]){
    const z=92+s*3.77
    build(iron,grey,-257,1.41,z,9,.78,.2)
    solid(-257,z,9,.2)
    build(paint,gold,-257,1.82,z,9,.06,.22)
    for(const y of [4.23,4.68]){
      build(paint,y>4.5?rust:grey,-257,y,z-s*.21,.119,8.98,.119,Math.PI/2,pipe)
      for(const x of [-254,-257,-260])build(iron,black,x,y,z-s*.21,.17,.1,.17,Math.PI/2,pipe)
    }
    build(paint,gold,-258.4,1.041,92+s*2.21,10.8,.015,.096)
  }
  sign(-261.55,8.8,92,6.5,'04   /   STEEL BRIDGE',-Math.PI/2)
  for(const s of [-1,1]){
    const z=92+s*4.08
    solid(-252.17,z,.66,.64)
    build(girder,black,-252.18,4.86,z,.52,7.77,.41)
    build(girder,oxide,-251.89,4.86,z,.09,7.77,.64)
    build(paint,black,-251.8,8.46,z,1.46,.22,.21)
    build(paint,black,-251.22,8.1,z,.66,.36,.53)
    build(bulbs,0xffd697,-251.22,7.91,z,.55,.077,.43)
  }
  build(zinc,rust,-251.56,8.71,92,2.1,.19,9.6,-.13)
  // Two dust collectors rise above the top deck. The return pipes
  // disappear through the deck beside the hoppers.
  const hopper=new T.CylinderGeometry(1,.21,1,16)
  for(const s of [-1,1]){
    const z=92+s*3.35,x=-246,top=s>0?32.8:29.9
    build(paint,black,x,22.94,z,.36,1.32,.36,0,pipe)
    build(paint,oxide,x,25,z,1.69,3,1.69,0,hopper)
    build(paint,s>0?rust:grey,x,(top+26.5)/2,z,1.69,top-26.5,1.69,0,pipe)
    for(const y of [26.5,top-.24,top])build(paint,black,x,y,z,1.79,.124,1.79,0,pipe)
    for(const k of [-1,1]){
      build(girder,black,x+k*1.68,24.53,z,.18,4.51,.24)
      build(girder,oxide,x+k*1.68,23.41,z+s*1.11,.16,.18,3.14,0,box,s*Math.PI/4)
    }
    build(paint,grey,x,top+.51,z,.49,1.14,.49,0,pipe)
    build(paint,grey,x+1.62,top+1,z,.49,4.14,.49,Math.PI/2,pipe)
    build(paint,grey,x+3.24,(top+23)/2,z,.49,top-21,.49,0,pipe)
    for(const y of [23,26,top+.42])build(paint,black,x+3.24,y,z,.58,.135,.58,0,pipe)
  }
  build(girder,black,-233.23,14.6,92,.18,2.46,10.36)
  sign(-233.12,14.6,92,10,'FOUNDRY  04',Math.PI/2)
  // Hanging fabric is pinned at the four corners. Ragged edges
  // and deep folds cast broken shadows on the crossing below.
  const canvas=surface('damaged_plaster',1)
  canvas.side=T.DoubleSide
  const sailDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  function billow(shader){
    shader.uniforms.millTime=wind
    shader.vertexShader=`
      uniform float millTime;
      varying vec2 sailUv;
      vec3 gust(vec3 p,vec2 st,vec2 centre){
        vec2 edge=abs(st*2.-1.);
        float slack=1.-edge.x*edge.x*edge.y*edge.y;
        float phase=1.8*millTime+dot(centre,vec2(.31,.19));
        float wave=phase-p.x*1.14-p.z*.47;
        float lift=.14*sin(wave)+.08*sin(.63*phase-.36*p.z);
        float flutter=.067*sin(2.37*wave+p.z*1.27)*pow(edge.y,4.);
        return slack*vec3(.039*cos(wave),lift+flutter,.6*flutter);
      }
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      sailUv=uv;
      transformed+=gust(position,uv,instanceMatrix[3].xz);
    `)
  }
  sailDepth.onBeforeCompile=billow
  canvas.onBeforeCompile=shader=>{
    billow(shader)
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vec2 tie=instanceMatrix[3].xz;
      vec3 offset=gust(position,uv,tie);
      float dx=gust(position+vec3(.05,0.,0.),uv,tie).y-offset.y;
      float dz=gust(position+vec3(0.,0.,.05),uv,tie).y-offset.y;
      objectNormal=normalize(objectNormal-vec3(dx,0.,dz)*20.*objectNormal.y);
    `)
    shader.fragmentShader='varying vec2 sailUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 border=min(sailUv,1.-sailUv);
      float edging=min(border.x,border.y);
      float hem=1.-smoothstep(.017,.024,edging);
      float seam=abs(fract(sailUv.x*4.+.5)-.5);
      float panel=1.-smoothstep(.012,.024+fwidth(seam),seam);
      float cord=1.-smoothstep(.0008,.0018+fwidth(edging),abs(edging-.016));
      float fade=1.-smoothstep(.003,.018,fwidth(edging));
      diffuseColor.rgb*=1.-.39*hem-.24*panel;
      diffuseColor.rgb+=vec3(.32,.21,.08)*cord*fade;
    `)
  }
  function tarp(x,y,z,w,d,sag,tint,lean){
    const geo=new T.PlaneGeometry(w,d,32,22).rotateX(-Math.PI/2)
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)/w,v=pos.getZ(i)/d
      const dip=sag*(1-4*u*u)*(1-2.5*v*v)
      const fold=.13*Math.sin(u*37+v*4)+.054*Math.cos(u*81-v*9)
      const loose=Math.max(0,1-4*u*u)
      pos.setY(i,-dip+fold*loose+v*lean)
      if(Math.abs(v)>.49)pos.setZ(i,v*d+.73*loose*Math.sin(365*i)**7)
    }
    geo.computeVertexNormals()
    build(canvas,tint,x,y,z,1,1,1,0,geo)
  }
  function wire(a,b,drop,r=.041){
    const steps=[]
    for(let i=0;i<=14;i++){
      const u=i/14
      steps.push(new T.Vector3(...a).lerp(new T.Vector3(...b),u).add(new T.Vector3(0,-drop*4*u*(1-u),0)))
    }
    build(paint,black,0,0,0,1,1,1,0,new T.TubeGeometry(new T.CatmullRomCurve3(steps),24,r,5,false))
  }
  for(const x of [-142,-182]){
    tarp(x,13.53,93,15,8.1,3.5,0xb76a38,1.07)
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        const corner=[x+7.5*end,13.53+s*.535,93+s*4.05]
        const anchor=[x+6*end,2+12*Math.cos(Math.PI*6/40)+1.22,92+s*5.17]
        wire(corner,anchor,.064,.038)
        build(paint,gold,...corner,.095,.085,.095,0,pipe)
      }
      wire([x-16,6.2,92+5*s],[x,14,92+5*s],2.55,.089)
      wire([x,14,92+5*s],[x+16,6.2,92+5*s],2.55,.089)
      for(let k=0;k<3;k++){
        const u=x+8*s+k*1.28,z=92+s*3.57
        const h=k===1?2.38:1.41
        build(wood,0x976545,u,1.03+h/2,z,1.26,h,1.8)
        for(const j of [-1,1])build(paint,black,u+.5*j,1+h/2,z,.069,h+.13,1.85)
        solid(u,z,1.26,1.8)
      }
    }
  }
  for(const s of [-1,1]){
    const z=92+6*s
    for(let k=0;k<4;k++)wire([-199,5.6,92+5*s],[-233,12+k,z],3.6+k*.54,.055)
    for(const x of [-205,-211]){
      build(paint,black,x,5,z,.22,8,.22)
      solid(x,z,.23,.23)
    }
    tarp(-208,8.5,92+s*10,6,9,1.2,s<0?0xb47438:0x955637,1.42*s)
    for(let k=0;k<3;k++){
      const x=-223-k*1.18
      build(paint,k===1?gold:rust,x,4.93,z,.36,8,.36,0,pipe)
      for(let j=0;j<4;j++)build(paint,black,x,1.83+2*j,z,.42,.2,.42,0,pipe)
      solid(x,z,.74,.74)
    }
    for(const x of [-230,-242]){
      build(iron,0x675044,x,3.37,92+s*9.8,4.4,4.68,.57)
      solid(x,92+s*9.8,4.4,.57)
      for(let i=0;i<19;i++)build(paint,0x484345,x,1.31+.216*i,92+s*9.44,4,.061,.12)
      build(bulbs,0xffcb75,x,5.69,92+s*9.24,2.47,.13,.33)
    }
    for(let j=0;j<4;j++){
      const x=-243+j*3.25
      build(paint,0x976035,x,26.32,92+s*4,1.39,7,1.39,0,pipe)
      for(const y of [23.9,27.3,29.67])build(paint,black,x,y,92+s*4,1.48,.22,1.48,0,pipe)
    }
    for(let j=0;j<8;j++){
      const x=-233-j*2.85
      build(paint,black,x,17,92+7.8*s,.21,12,.21)
      build(paint,rust,x-1.43,19.5,92+7.82*s,5.68,.24,.26,j%2?1.04:-1.04)
    }
  }
  for(let k=0;k<3;k++)wire([-222,7.33,85],[-226,8.7,99],1.29+.38*k)
  tarp(-227,9.4,92,9,14,2.8,0x99532c,.88)
  // Keep the shutter slats and transom exposed below the rain hood.
  build(girder,black,-252.18,10.06,92,.26,2.11,8.52)
  sign(-252.02,10.06,92,7.61,'04   /   LOADING',Math.PI/2)
  // The north mill carries an enclosed ore conveyor to the top
  // transfer floor. Keep all supports inside existing footprints.
  const {run,rise}=line,slope=-Math.atan2(rise,run)
  const belt=(u,y,z,w,h,d,angle=0,material=paint,color=oxide)=>{
    build(material,color,line.x-run*u,line.y+rise*u+y,line.z+z,w,h,d,slope+angle)
  }
  const length=beltLength
  belt(.5,0,0,length,.42,3.1,0,iron,0x453832)
  belt(.5,.49,0,length,.41,1.29,0,paint,black)
  // Hide the return at both transfer hoods. The belt and its cargo
  // share a local frame, so the load stays seated all the way uphill.
  for(const u of [.035,.965]){
    belt(u,1.76,0,2.38,.19,2.19,0,zinc,rust)
    for(const s of [-1,1])belt(u,.94,s*.97,2.28,1.68,.14,0,paint,oxide)
  }
  const ore=new T.IcosahedronGeometry(1,0)
  const cargo=new T.MeshStandardMaterial({roughness:.91,flatShading:true})
  const cargoDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  const payload=new T.InstancedMesh(ore,cargo,low?lightCount:parcels.length)
  const travel=[]
  for(let i=0;i<payload.count;i++){
    const {offset,size,skew}=parcels[i]
    payload.setMatrixAt(i,obj.matrix.makeTranslation(0,.49*Math.cos(slope)+.205+size*.72,.37*Math.sin(i*4.38)))
    payload.setColorAt(i,new T.Color([0x4f4035,0x765040,0x483e38,0x9a7051][i%4]))
    travel.push(offset,size,skew)
  }
  ore.setAttribute('parcel',new T.InstancedBufferAttribute(new Float32Array(travel),3))
  for(const mat of [cargo,cargoDepth])mat.onBeforeCompile=shader=>{
    shader.uniforms.beltTime=wind
    shader.uniforms.beltLength={value:length}
    shader.vertexShader='uniform float beltTime,beltLength;attribute vec3 parcel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        float u=fract(parcel.x+beltTime*${line.speed}/beltLength);
        float admit=smoothstep(0.,.04,u)*(1.-smoothstep(.96,1.,u));
        #include <begin_vertex>
        transformed*=vec3(1.37+.28*parcel.z,.95,.91)*parcel.y*admit;
        transformed.x+=(.5-u)*beltLength;
      `)
  }
  payload.customDepthMaterial=cargoDepth
  payload.castShadow=payload.receiveShadow=true
  payload.position.set(line.x-run*.5,line.y+rise*.5,line.z)
  payload.rotation.z=slope
  payload.boundingSphere=new T.Sphere(new T.Vector3(),length*.5+2)
  scene.add(payload)
  for(const side of [-1,1]){
    for(const h of [-.76,1.16,1.62])belt(.5,h,side*1.47,length,.13,.13)
    for(let j=0;j<=15;j++){
      belt(j/15,.42,side*1.47,.11,2.54,.12,-slope)
      if(j<15)belt((j+.5)/15,-.34,side*1.47,2.26,.103,.117,j%2?.46:-.46)
      if(j%4===0)belt(j/15,1.07,side*1.46,.29,.15,.24,0,bulbs,0xffbf57)
    }
  }
  for(let j=0;j<5;j++){
    const x=j===3?-240.42:-220-j*6.3,base=8.6+rise*(-218-x)/run
    for(const s of [-1,1]){
      const z=85.3+s*1.32
      build(paint,black,x,base/2,z,.29,base,.32)
      build(iron,oxide,x+1.04,base-1.97,z,3.02,.21,.27,.76)
      solid(x,z,.31,.33)
    }
  }
  // External steam headers and flanged returns wrap the near bay.
  for(const s of [-1,1]){
    const z=92+5.74*s
    for(let j=0;j<3;j++){
      const y=6.49+.46*j
      build(paint,j===0?rust:grey,-224,y,z,.156,18.2,.156,Math.PI/2,pipe)
      for(let n=0;n<6;n++)build(paint,black,-215.2-3.1*n,y,z,.21,.108,.21,Math.PI/2,pipe)
    }
    for(let j=0;j<5;j++){
      const x=-215.7-3.94*j
      build(paint,black,x,6.07,z,.14,.14,1.34)
      build(paint,black,x,7.04,z-s*.44,.108,2.01,.107)
      build(paint,black,x,8.04,z,.14,.14,1.34)
      wire([x,7.95,z],[x-3.94,7.95,z],.51+j*.091,.031)
    }
  }
  salvage({build,solid,wire,tarp,paint,iron,wood,zinc,pipe,bulbs})
  for(const {mat,geo,items} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    if(mat===canvas)mesh.customDepthMaterial=sailDepth
    items.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
    mesh.castShadow=mat!==bulbs;mesh.receiveShadow=true;scene.add(mesh)
  }
}

// The hot column rises straight out of each flue before the wind
// carries it across the galleries. Both columns use one draw call.
function stackDrift(scene,wind,noise,low){
  const quad=new T.PlaneGeometry(1,1)
  const smoke=new T.InstancedBufferGeometry()
  smoke.setIndex(quad.index)
  smoke.setAttribute('position',quad.attributes.position)
  const seeds=[],count=low?14:28
  for(const s of [-1,1])for(let i=0;i<count;i++){
    seeds.push(s,(i+.27*s)/count,Math.sin(i*3.1+s*4.2))
  }
  smoke.instanceCount=seeds.length/3
  smoke.setAttribute('puff',new T.InstancedBufferAttribute(new Float32Array(seeds),3))
  smoke.boundingSphere=new T.Sphere(new T.Vector3(16,14,0),58)
  const plume=new T.Mesh(smoke,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{millTime:wind,soot:{value:noise},density:{value:low?.34:.21}},
    vertexShader:`
      uniform float millTime;
      attribute vec3 puff;
      varying vec2 offset,swirl;
      varying float age,opacity;
      void main(){
        float u=fract(puff.y+millTime*(.099+.008*puff.x));
        float angle=puff.z*4.1+u*(1.34+.42*puff.z);
        vec3 p=vec3(36.*u*u,32.*u-8.*u*u,12.*puff.x+6.*u*u);
        p.xz+=u*vec2(2.2*sin(12.*u+millTime*.94+puff.x),3.*puff.z);
        float width=3.1+u*(19.+5.*puff.z);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        offset=position.xy;
        swirl=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*offset
          +vec2(puff.z+u*.36,puff.y-u*.41);
        age=u;
        opacity=smoothstep(.22,1.,-eye.z/width)*(1.-smoothstep(220.,580.,-eye.z));
        eye.xy+=width*offset;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D soot;
      uniform float density;
      varying vec2 offset,swirl;
      varying float age,opacity;
      void main(){
        float n=texture2D(soot,swirl*.63).g;
        float detail=texture2D(soot,swirl*1.89+n*.14).r;
        float edge=length(offset)+.29*(n-.32)+.11*(detail-.28);
        float mask=(1.-smoothstep(.085,.46,edge))*(1.-smoothstep(.39,.5,length(offset)));
        float lift=smoothstep(-.26,.53,offset.y-.47*offset.x+.43*n);
        vec3 tint=mix(vec3(.045,.037,.034),vec3(.43,.39,.33),lift*(.41+.5*age));
        float fade=smoothstep(0.,.042,age)*(1.-smoothstep(.33,1.,age));
        gl_FragColor=vec4(tint,opacity*mask*fade*density);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  plume.position.set(-248,35.14,92)
  scene.add(plume)
}
