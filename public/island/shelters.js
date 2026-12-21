import * as T from 'three'
import {shift,initialWall,closing} from './scale.js'

// Both mouths share one longitudinal section, including the camera,
// character soles and the exact slopes of the steel deck.
export const section=z=>1.1-2.55*T.MathUtils.clamp((6-Math.abs(z-18.5))/4.75,0,1)
export const passage=(x,z)=>Math.abs(x-30)<1.54&&Math.abs(z-18.5)<6.15
export function shelters(scene,kit){
  const {box,post,part,solid,sign,cement,glow,dark}=kit
  const ochre=0xe8a548,carbon=0x273635
  const lamps=[]
  // Keep the passage lights local to the steelwork. Each strip shares
  // its transform with the visible fitting and its colour with the
  // corresponding exit, even while only the south door is closing.
  const strips=[],colours=[]
  const iron=kit.iron.clone()
  iron.customProgramCacheKey=()=>kit.iron.customProgramCacheKey()+'-bay-strips'
  iron.onBeforeCompile=(shader,renderer)=>{
    kit.iron.onBeforeCompile(shader,renderer)
    shader.uniforms.bayStrip={value:strips}
    shader.uniforms.bayTint={value:colours}
    shader.fragmentShader='uniform vec3 bayStrip[8],bayTint[2];\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 baySite=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 bayNormal=normal*mat3(viewMatrix);
        vec3 bayView=normalize(vViewPosition)*mat3(viewMatrix);
        vec3 bayReturn=reflect(-bayView,bayNormal);
        for(int i=0;i<8;i++){
          vec3 delta=bayStrip[i]-baySite;
          // Project onto the finite light bar for broad reflections
          // along the handrail and narrow ones across the treads.
          delta.x-=clamp(delta.x,-.89,.89);
          float d2=dot(delta,delta);
          if(d2>=12.25)continue;
          vec3 ray=delta*inversesqrt(max(.0001,d2));
          float facing=max(0.,dot(ray,bayNormal));
          float downlight=smoothstep(.0,.32,delta.y);
          float falloff=downlight*(1.-smoothstep(5.,12.25,d2))/(1.+d2);
          float shine=pow(max(0.,dot(ray,bayReturn)),12.);
          outgoingLight+=bayTint[i/4]*falloff*facing*
            (diffuseColor.rgb*1.72+vec3(.09+.46*shine));
        }
        #include <opaque_fragment>
      `)
  }
  const speed=(initialWall-5.5)/closing
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  // The diagonal wall advances in world metres. Translate each mouth
  // independently, retaining the twelve metres between the two doors.
  const edgeAt=z=>{
    const [x,p]=shift(10,30,z)
    return (x+p)*Math.SQRT1_2+.38
  }
  const north=edgeAt(12.5),south=edgeAt(24.5)
  // One connected inlay per tread, with the point facing Bay 01.
  // Tilt the complete chevron with the deck, including the flat landing.
  const arrow=new T.BufferGeometry()
  arrow.setAttribute('position',new T.Float32BufferAttribute([
    -.31,0,.037, 0,0,-.139, .31,0,.037,
    -.31,0,.127, 0,0,-.049, .31,0,.127
  ],3))
  arrow.setIndex([0,3,1,1,3,4,1,4,2,2,4,5])
  const guides=Array.from({length:4},()=>{
    const mat=new T.MeshBasicMaterial({color:0x74d9bd})
    mat.userData.castShadow=false
    return mat
  })
  for(let i=0;i<12;i++){
    const z=24-i,dir=Math.sign(z-18.5)
    const pitch=Math.abs(z-18.5)>1.25?-dir*Math.atan(2.55/4.75):0
    part(arrow,guides[i%4],0xffffff,30,section(z)+.042,z,1,1,1,0,0,pitch)
  }
  const shell=new T.CylinderGeometry(2.63,2.63,1,26,1,true,.63,Math.PI-1.26)
  const lining=cement.clone()
  lining.side=T.DoubleSide
  const rib=new T.CylinderGeometry(2.67,2.67,1,26,1,true,.63,Math.PI-1.26)
  for(const side of [-1,1]){
    const x=30+side*1.8
    box(cement,0x88897f,x,.95,18.5,.62,5.45,11.78)
    solid(x,18.5,.65,11.88)
    box(iron,carbon,x-side*.306,.53,18.5,.06,4.51,11.76)
    for(let j=0;j<=16;j++){
      const z=12.82+j*.71,y=section(z)
      box(iron,j%4?0x465551:0x886739,30+side*1.433,y+1.27,z,.09,2.57,.68)
      box(iron,dark,30+side*1.37,y+1.28,z-.34,.11,2.61,.069)
      for(const level of [.25,2.17]){
        box(iron,ochre,30+side*1.355,y+level,z,.076,.094,.65)
      }
    }
  }
  for(const dir of [-1,1]){
    const z=18.5+dir*3.75,mouth=18.5+dir*6
    const id=dir<0?'01':'03'
    const tint=dir<0?0x6fe5d0:0xffb253
    const light=new T.MeshBasicMaterial({color:tint})
    light.userData.castShadow=false
    lamps.push({light,tint,edge:dir<0?north:south})
    colours.push(light.color)
    for(const side of [-1,1]){
      const a=side>0?0:Math.PI
      part(shell,lining,0x9d9c88,30,2.21,z,1,3.43,1,a)
      for(const y of [1.22,3.59])part(rib,iron,carbon,30,y,z,1,.21,1,a)
      for(let j=-2;j<=2;j++){
        const b=a+j*.38
        box(cement,0x908b77,30+2.62*Math.cos(b),2.31,z-2.62*Math.sin(b),.18,2.8,.145,b)
      }
      solid(30+side*2.34,z,.55,3.67)
      const x=30+side*1.51
      box(iron,dark,x,2.36,mouth,.33,2.78,.47)
      for(let i=0;i<7;i++)box(iron,ochre,x,1.33+i*.34,mouth+dir*.25,.32,.145,.036,0,side*.27)
      box(light,0xffffff,x-side*.19,2.36,mouth,.049,2.31,.29)
      for(let i=0;i<5;i++)box(iron,0x596d67,x+side*.215,2.31+i*.115,mouth-dir*.12,.42,.047,.19)
    }
    post(cement,0x979384,30,3.99,z,2.81,.46)
    post(iron,dark,30,4.27,z,1.38,.14)
    for(let j=-5;j<=5;j++)box(iron,0x667674,30+j*.2,4.39,z,.093,.11,2.26-.035*j*j)
    post(iron,dark,31.57,5.08,z,.049,2.28)
    post(light,0xffffff,31.57,6.25,z,.089,.21)
    box(iron,carbon,30,3.93,mouth,3.51,.58,1.19)
    sign('BAY   '+id,30,3.95,mouth+dir*.63,2.47,dir<0?'#97ffef':'#ffbf67',dir<0?Math.PI:0)
    box(light,0xffffff,30,3.579,mouth,2.66,.067,.58)
    box(iron,carbon,30,1.05,mouth+dir*.18,3.08,.105,.41)
    const angle=-dir*Math.atan(2.55/4.75)
    const length=Math.hypot(2.55,4.75)
    const mid=18.5+dir*3.625
    box(iron,0x536562,30,-.24,mid,3.1,.114,length+.05,0,0,angle)
    for(const side of [-1,1]){
      for(const level of [.94,1.82]){
        box(iron,0x918267,30+side*1.29,-.175+level,mid,.071,.073,length,0,0,angle)
      }
      box(light,0xffffff,30+side*1.12,-.158,mid,.041,.018,length,0,0,angle)
    }
    for(let i=0;i<20;i++){
      const p=mouth-dir*(i+.5)*4.75/20
      box(iron,i%5?carbon:ochre,30,section(p)+.015,p,2.14,.022,.043,0,0,angle)
    }
    for(let i=0;i<4;i++){
      const p=mouth-dir*(i+.5)*1.15
      box(iron,dark,30,section(p)+2.78,p,3.06,.18,.22)
      const y=section(p)+2.676
      box(light,0xffffff,30,y,p,1.78,.043,.139)
      const [lampX,lampZ]=shift(10,30,p)
      strips.push(new T.Vector3(lampX,y,lampZ))
    }
    sign('EXIT   '+id,30,1.035,18.5+dir*1.21,1.51,dir<0?'#97ffef':'#ffbf67',dir<0?0:Math.PI)
  }
  box(iron,0x495855,30,-1.51,18.5,3.08,.12,2.54)
  box(cement,0x6a735b,30,1.344,18.5,4.42,.32,3.21)
  for(let i=-3;i<=3;i++)box(iron,carbon,30,-1.435,18.5+i*.35,2.69,.023,.085)
  for(const side of [-1,1]){
    box(glow,0xffce8e,30+side*1.115,-1.43,18.5,.046,.024,2.5)
  }
  const bulb=new T.PointLight(0xffdaaa,0,6,1.6)
  bulb.position.set(30,.91,18.5);scene.add(bulb)
  const warm=bulb.color.clone(),alarm=new T.Color(0xff6135)
  const clear=new T.Color(0x74d9bd),sealed=new T.Color(0xff3419)
  return (time,eye,radius)=>{
    bulb.intensity=11*(1-T.MathUtils.smoothstep(eye.distanceTo(bulb.position),6,13))
    const urgency=1-T.MathUtils.smoothstep(radius,south,south+speed*6)
    const closed=radius<=north
    bulb.color.copy(warm).lerp(alarm,.81*urgency)
    for(let i=0;i<guides.length;i++){
      const chase=still.matches ? .75 : .5+.5*Math.cos(time*4.8-i*Math.PI/2)
      guides[i].color.copy(closed?sealed:clear)
        .multiplyScalar(closed?1:.32+urgency*(.31+1.68*chase))
    }
    for(const {light,tint,edge} of lamps){
      const approach=1-T.MathUtils.smoothstep(radius,edge,edge+speed*3)
      light.color.setHex(tint).lerp(sealed,approach)
    }
  }
}
