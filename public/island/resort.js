import * as T from 'three'
import {poolImpacts} from './current.js'
import {poolLevel,basinSlope,basinBottom,waterEdge} from './pools.js'
import {waterOptics} from './waterOptics.js'

// Leave the centre lines open from the garden gate through the north loggia.
export function resort({clock,box,part,post,sign,solid,wood,cement,tiles,plaster,iron,glow}){
  const cream=0xffe9c5,clay=0xda996e,ink=0x28343a,green=0x488880
  const arch=new T.Shape()
  arch.moveTo(-2.5,1.67)
  arch.lineTo(-2.5,0)
  arch.absellipse(0,0,2.24,1.49,Math.PI,0,true)
  arch.lineTo(2.5,0)
  arch.lineTo(2.5,1.67)
  arch.closePath()
  const span=new T.ExtrudeGeometry(arch,{depth:.54,bevelEnabled:false,curveSegments:9}).translate(0,0,-.27)
  // Keep the curved stones on a single shared mesh. Follow the
  // underside of the arcade and leave narrow mortar joints.
  const stones=[]
  for(let i=0;i<15;i++){
    const a=Math.PI*(i+.034)/15,b=Math.PI*(i+.966)/15
    const stone=new T.Shape()
    stone.moveTo(2.24*Math.cos(a),1.49*Math.sin(a))
    stone.lineTo(2.24*Math.cos(b),1.49*Math.sin(b))
    stone.lineTo(2.46*Math.cos(b),1.65*Math.sin(b))
    stone.lineTo(2.46*Math.cos(a),1.65*Math.sin(a))
    stone.closePath()
    stones.push(stone)
  }
  const surround=new T.ExtrudeGeometry(stones,{depth:.102,bevelEnabled:false}).translate(0,0,-.051)
  const leaves=new T.MeshStandardMaterial({roughness:.91})
  const basin=new T.MeshStandardMaterial({roughness:.235,metalness:.015})
  // Both tiers spill over the lip and clear the stone plinth. Parameterise
  // the parabola by elapsed time so highlights accelerate as they fall.
  function spill(start,end,top,bottom,radius){
    const path=new T.QuadraticBezierCurve3(
      new T.Vector3(start,top,0),new T.Vector3((start+end)/2,top+.036,0),
      new T.Vector3(end,bottom,0))
    const geo=new T.TubeGeometry(path,15,radius,7,false)
    const {position,uv}=geo.attributes
    for(let i=0;i<position.count;i++){
      const t=path.getUtoTmapping(uv.getX(i))
      const centre=path.getPoint(t)
      const vertex=new T.Vector3().fromBufferAttribute(position,i)
      vertex.lerp(centre,.41*Math.sqrt(t))
      position.setXYZ(i,vertex.x,vertex.y,vertex.z)
      uv.setXY(i,t,Math.sqrt(2*(top-bottom)/9.81))
    }
    return geo
  }
  const upper=spill(.398,.718,3.211,2.573,.049)
  const lower=spill(.83,1.56,2.617,1.48,.064)
  const stream=new T.MeshStandardMaterial({roughness:.14,transparent:true,opacity:.73,depthWrite:false})
  stream.userData.castShadow=false
  stream.onBeforeCompile=shader=>{
    shader.uniforms.flowTime=clock
    shader.vertexShader='varying vec2 travelUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      travelUV=vec2(uv.x*uv.y,dot(instanceMatrix[0].xz,vec2(8.7,4.2)));
    `)
    shader.fragmentShader='varying vec2 travelUV;uniform float flowTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float travel=travelUV.x-flowTime;
      float streak=.5+.5*sin(56.*travel+travelUV.y+sin(29.*travel));
      diffuseColor.a*=.68+.32*streak;
      diffuseColor.rgb*=.55+.81*streak;
    `)
  }
  basin.onBeforeCompile=shader=>{
    shader.uniforms.poolTime=clock
    shader.uniforms.poolHits={value:poolImpacts}
    shader.fragmentShader=waterOptics+'uniform float poolTime;uniform vec4 poolHits[6];\n'+shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 basinSite=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      vec2 p=basinSite.xz;
      bool swimmingLane=abs(basinSite.y-${poolLevel})<.012;
      vec2 uv=vec2(abs(p.x)-10.,p.y-23.);
      float r=length(uv);
      // Fold the basin into twelve sectors and measure from the nearest
      // falling stream. Broader waves merge beyond the splash crowns.
      float sector=.523598776;
      float az=mod(atan(uv.y,uv.x+.00001)+.5*sector,sector)-.5*sector;
      float splash=length(vec2(r*cos(az)-1.56,r*sin(az)));
      float aeration=1.-smoothstep(.043,.194,splash);
      float localWave=sin(36.*splash-9.4*poolTime)*exp(-4.3*splash);
      float wake=abs(r-1.56);
      float ripple=sin(19.*wake-5.5*poolTime)*exp(-.73*wake)+localWave;
      float caustic=sin(uv.x*8.+sin(uv.y*3.+poolTime))+sin(uv.y*7.+cos(uv.x*3.-poolTime));
      float edge=min(4.-abs(uv.x),7.-abs(uv.y));
      float shore=smoothstep(0.,1.8,edge);
      float web=1.-smoothstep(.0,.21,abs(caustic+.24*ripple));
      float ring=pow(clamp(ripple,0.,1.),3.);
      diffuseColor.rgb*=.46+.38*shore+.84*ring+.36*web;
      diffuseColor.rgb+=vec3(.029,.077,.056)*(1.-shore)*smoothstep(.0,.19,edge);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.85,.82),aeration*(.72+.21*localWave));
    `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      vec2 crosswind=vec2(dot(uv,vec2(2.7,3.1)),dot(uv,vec2(-5.4,2.2)));
      vec2 slope=.033*cos(crosswind+sin(crosswind.yx*1.19+poolTime)+poolTime*.62);
      slope+=.017*sin(uv.yx*12.1+crosswind+caustic-poolTime);
      slope+=uv/max(.01,r)*.091*cos(19.*wake-5.5*poolTime)*exp(-.73*wake)*sign(r-1.56);
      slope.x*=sign(p.x);
      float churn=0.;
      for(int i=0;i<6;i++){
        vec4 hit=poolHits[i];
        float age=poolTime-hit.z;
        if(age<0.||age>1.3)continue;
        vec2 delta=p-hit.xy;
        float distanceHit=length(delta);
        float front=distanceHit-.08-age*1.35;
        float pulse=hit.w*exp(-19.*front*front)*(1.-smoothstep(.05,1.3,age));
        slope+=.19*pulse*sin(22.*front)*delta/max(.04,distanceHit);
        churn+=pulse*(.5+.32*caustic);
      }
      slope*=1.-.46*smoothstep(23.,56.,length(vViewPosition));
      normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      vec3 poolEye=normalize(vViewPosition);
      float reflection=dielectric(clamp(dot(normal,poolEye),0.,1.));
      // Intersect the refracted sightline with the same four sloping
      // banks and level bed that support the swimmer's feet.
      vec3 below=refract(-poolEye,normal,.75)*mat3(viewMatrix);
      vec2 travel=below.xz*vec2(sign(p.x),1.);
      vec2 extent=vec2(4.,7.)-${waterEdge};
      vec2 farBank=(extent-uv)/max(vec2(.001),travel-below.y/${basinSlope});
      vec2 nearBank=(extent+uv)/max(vec2(.001),-travel-below.y/${basinSlope});
      vec2 bankRay=min(farBank,nearBank);
      float bedRay=${(poolLevel-basinBottom).toFixed(3)}/max(.01,-below.y);
      float path=swimmingLane?max(0.,min(bedRay,min(bankRay.x,bankRay.y))):0.;
      vec2 floorSite=uv+travel*path;
      vec2 tile=floorSite*3.;
      vec2 pixelWidth=clamp(fwidth(tile),vec2(.01),vec2(.5));
      vec2 joint=smoothstep(.46-pixelWidth,.46+pixelWidth,abs(fract(tile)-.5));
      float detail=1.-smoothstep(.22,.49,max(pixelWidth.x,pixelWidth.y));
      float borderGap=min(4.-abs(floorSite.x),7.-abs(floorSite.y));
      float border=smoothstep(.15,.19,borderGap)*(1.-smoothstep(.47,.51,borderGap));
      float mosaic=mod(floor(tile.x)+floor(tile.y),2.);
      vec3 pattern=mix(vec3(.012,.061,.092),vec3(.115,.33,.31),mix(.5,mosaic,detail));
      diffuseColor.rgb=mix(diffuseColor.rgb,pattern,border*.76);
      diffuseColor.rgb+=vec3(.019,.048,.036)*max(joint.x,joint.y)*detail;
      vec3 transmission=exp(-path*vec3(.87,.34,.23));
      diffuseColor.rgb=mix(vec3(.009,.105,.122),diffuseColor.rgb,transmission);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.61,.68),.67*reflection);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.93,.92),clamp(churn,0.,.78));
    `).replace('#include <opaque_fragment>',`
      #include <opaque_fragment>
      if(swimmingLane){
        vec3 reflected=reflect(-poolEye,normal)*mat3(viewMatrix);
        float rise=reflected.y-(poolEye*mat3(viewMatrix)).y;
        gl_FragColor.a=mix(.35+clamp(rise/.21,-.25,.25),1.,smoothstep(.13,.77,max(aeration,churn)));
      }
    `)
  }
  const flower=new T.IcosahedronGeometry(1,0)
  function column(x,z,h=4.6){
    post(plaster,cream,x,1.1+h/2,z,.32,h)
    for(const y of [1.25,1.57,h+.84,h+1])box(cement,cream,x,y,z,.91,.21,.91)
    solid(x,z,.84,.84)
  }
  // Close the attic under the tiles. The spring line is inset so
  // the edge of each roof casts a shadow over the plaster.
  const end=new T.Shape()
  end.moveTo(-.5,0)
  end.lineTo(.5,0)
  end.lineTo(0,1)
  end.closePath()
  const attic=new T.ExtrudeGeometry(end,{depth:1,bevelEnabled:false})
    .translate(0,0,-.5)
  function roof(x,z,w,d,y){
    const tower=w<12
    const width=tower?8.4:30,depth=tower?8.4:12
    const spring=y+(d/4-depth/2)*Math.tan(.29)
    const floor=tower?15.505:10.135
    part(attic,plaster,tower?clay:cream,x,spring,z,depth,depth*.5*Math.tan(.29),width,Math.PI/2)
    box(wood,ink,x,(spring+floor)/2,z,width+.18,spring-floor+.045,depth+.18)
    for(const s of [-1,1]){
      box(tiles,cream,x,y,z+s*d/4,w,.23,d*.53,0,0,s*.29)
      box(wood,ink,x,y-d*.074-.15,z+s*d*.492,w,.16,.13)
      // The end grain and braces are visible under the overhang.
      for(const k of [-1,1]){
        box(wood,ink,x+k*(width/2+.065),y-.16,z+s*d/4,.14,.18,d*.51,0,0,s*.29)
      }
    }
    box(tiles,clay,x,y+d*.075,z,w+.2,.32,.36)
  }
  function towerBays(tx,angle){
    const c=Math.cos(angle),s=Math.sin(angle)
    function face(mat,tint,u,y,out,w,h,d,pitch=0){
      box(mat,tint,tx+u*c+out*s,y,-24-u*s+out*c,w,h,d,angle,0,pitch)
    }
    for(let j=-1;j<=1;j++){
      const u=j*2.31
      face(wood,ink,u,13.84,4.21,1.49,2.46,.06)
      for(const k of [-1,1])face(plaster,clay,u+k*.83,13.84,4.28,.17,2.45,.24)
      face(cement,cream,u,15.08,4.31,1.97,.18,.39)
      // Leave deep shade at the top and between the pitched slats.
      for(let i=0;i<8;i++){
        if(i===3&&j===1&&angle<0)continue
        face(wood,(i+j)%3?green:0x376a61,u,12.8+i*.28,4.34,1.47,.07,.29,.64)
      }
      face(wood,ink,u,13.84,4.47,.065,2.4,.08)
    }
  }
  // The ninth row folds over the front rail. Keep the two rails fixed
  // while the loose canvas between them and the scalloped edge catch wind.
  const shade=new T.PlaneGeometry(1,1,64,10)
  const {position,uv}=shade.attributes
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),row=Math.round(10*(1-uv.getY(i)))
    const reach=Math.min(row/8,1),lip=Math.max(0,(row-8)/2)
    const scallop=.25-.055*Math.cos(32*Math.PI*u)
    position.setXYZ(i,3.8*(u-.5),1.69-.62*reach-.09*Math.sin(Math.PI*reach)-lip*scallop,
      .08+1.91*reach+.055*Math.sin(lip*2.15))
  }
  shade.computeVertexNormals()
  const canvas=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.96})
  const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  canvas.userData.windDepth=shadow
  for(const material of [canvas,shadow]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.breezeTime=clock
      shader.vertexShader='uniform float breezeTime; varying vec2 stripeUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        stripeUV=uv;
        float wave=sin(instanceMatrix[3].x*.57+uv.x*7.0-breezeTime*2.7);
        float flap=max(0.0,1.0-uv.y*5.0);
        transformed.z+=flap*flap*(.034*wave+.013*sin(uv.x*25.0-breezeTime*5.3));
        transformed.y+=.022*wave*sin(3.141593*min(1.0,(1.0-uv.y)*1.25));`)
      if(material===canvas){
        shader.fragmentShader='varying vec2 stripeUV;\n'+shader.fragmentShader.replace(
          '#include <color_fragment>',`#include <color_fragment>
          float band=stripeUV.x*8.0;
          float blur=max(.001,fwidth(band));
          float dye=smoothstep(.25-blur,.25+blur,abs(fract(band+.25)-.5));
          dye=mix(dye,.5,smoothstep(.22,.5,blur));
          vec3 cloth=mix(vec3(.045,.245,.215),vec3(.97,.79,.51),dye);
          float piping=1.0-smoothstep(.014,.015+fwidth(stripeUV.y),stripeUV.y);
          diffuseColor.rgb*=mix(cloth,vec3(.033,.115,.112),piping)
            *(.83+.17*stripeUV.y+.035*sin(band*12.56637)*(1.0-smoothstep(.05,.25,blur)));`)
      }
    }
  }
  function opening(x,z,y,side,ruined){
    box(wood,ink,x,y,z,1.84,2.63,.18)
    box(iron,0x677773,x,y+.42,z+.107,1.58,1.51,.07)
    for(const s of [-1,1]){
      box(wood,green,x+s*1.34,y,z+.19,.74,2.5,.14,s*.27)
      box(wood,cream,x+s*.38,y+.35,z+.19,.07,1.8,.1)
    }
    box(cement,cream,x,y+1.4,z+.12,2.24,.22,.48)
    if(ruined)return
    part(shade,canvas,0xffffff,x,y,z,1,1,1)
    box(iron,ink,x,y+1.66,z+.08,3.88,.1,.16)
    box(iron,ink,x,y+1.025,z+1.976,3.84,.077,.077)
    for(const s of [-1,1]){
      box(iron,ink,x+s*1.82,y+.63,z+1.03,.052,.052,2.045,0,0,-.394)
    }
    box(wood,ink,x,y-.33,z+1.78,4.97,.11,.12)
    for(let j=-5;j<=5;j++)box(wood,ink,x+j*.44,y-.84,z+1.78,.06,1,.07)
    for(let i=0;i<10;i++){
      const a=i*2.36+side
      part(flower,leaves, i%3?0x38582a:0xd22b53,x+1.84*Math.sin(a),y-.49-i*.053,z+1.99,.56,.32,.39,a)
    }
  }
  // Keep the five-metre central bay open from the arcade to the rear
  // garden. The side rooms still support the upper storey and towers.
  function hall(s){
    const centre=17.5*s
    const wall=(u,z,w,d)=>{
      box(plaster,clay,u*s,3.35,z,w,4.7,d)
      solid(u*s,z,w,d)
    }
    wall(7.5,-26,5,8)
    wall(30,-26,10,8)
    box(plaster,clay,20*s,7.83,-26,30,4.28,8)
    for(const z of [-29.8,-22.2]){
      for(const u of [12.5,22.5])wall(u,z,5,.4)
      part(span,plaster,cream,centre,4.02,z,1,1,1)
      for(const dz of [-.3,.3])part(surround,cement,cream,centre,4.02,z+dz,1,1,1)
      for(const u of [15,20])column(u*s,z,4.47)
    }
    box(wood,ink,centre,5.83,-18.12,3.66,.66,.16)
    sign(s<0?'RECEPTION':'PALM LOUNGE',centre,5.83,-18.025,3.46)
    // Inlaid floor guide continues across both thresholds.
    for(const k of [-1,1]){
      box(tiles,green,centre+k*1.76,1.28,-24.12,.19,.01,11.8)
      box(cement,ink,centre+k*1.94,1.28,-24.12,.065,.01,11.8)
    }
    for(let i=0;i<11;i++)box(tiles,i%2?green:ink,centre,1.28,-29.4+i*1.05,.51,.01,.51,Math.PI/4)
    for(const u of [12.5,17.5,22.5]){
      box(wood,ink,u*s,5.52,-26,.21,.23,7.3)
      post(iron,ink,u*s,5.13,-26,.035,.68)
      post(iron,green,u*s,4.84,-26,.46,.12)
      post(glow,0xffdc98,u*s,4.72,-26,.29,.21)
    }
    for(const side of [-1,1]){
      const u=17.5+side*7.42
      box(wood,ink,s*u,1.93,-26,.14,1.31,7.2)
      box(wood,green,s*u,2.61,-26,.19,.1,7.2)
      for(let j=0;j<12;j++)box(wood,clay,s*(u-side*.085),1.96,-29.26+.59*j,.055,1.1,.07)
      if(s<0&&side<0){
        // Slatted front desk and brass service bell.
        box(wood,green,-12.76,1.81,-26,1.16,1.07,4.44)
        box(cement,cream,-12.76,2.39,-26,1.37,.13,4.6)
        solid(-12.76,-26,1.37,4.6)
        for(let j=0;j<24;j++)box(wood,ink,-12.15,1.81,-28.08+.18*j,.074,.96,.066)
        post(iron,0xd3a152,-12.46,2.53,-25.1,.12,.16)
        post(iron,ink,-12.46,2.63,-25.1,.04,.05)
      }else{
        const seat=s*(u-side*.7)
        box(wood,ink,seat,1.45,-26,1.23,.33,4.52)
        solid(seat,-26,1.23,4.52)
        for(let j=-1;j<=1;j++){
          box(plaster,cream,seat,1.73,-26+1.49*j,1.15,.24,1.46)
          box(plaster,green,seat+s*side*.44,2.04,-26+1.49*j,.29,.8,1.46)
        }
      }
    }
  }
  for(const s of [-1,1]){
    const x=20*s
    hall(s)
    for(const y of [1.13,5.79,9.99]){
      box(cement,cream,x,y,-24.2,30.5,.29,12)
      box(wood,ink,x,y+.18,-18.27,30.6,.11,.18)
    }
    roof(x,-24,31,13,11.09)
    for(let j=0;j<=6;j++){
      const u=s*(5+j*5)
      column(u,-18.7)
      if(j!==2+(s+1))columnTop(u)
      if(j===6)break
      const cx=u+s*2.5
      part(span,plaster,cream,cx,4.02,-18.7,1,1,1)
      part(surround,cement,0xeccba3,cx,4.02,-18.4,1,1,1)
      box(cement,cream,cx,5.57,-18.35,.32,.29,.19)
      if(j!==2)opening(cx,-21.98,2.66,s,true)
      opening(cx,-20.17,7.28,s,j===2||j===4&&s<0)
      box(plaster,j%2?clay:0xedc69a,cx,7.91,-21.07,5,4.03,1.86)
      box(glow,0xffdb90,u,3.32,-18.3,.17,.37,.23)
    }
    // Tower above each corner and a partly collapsed east cloister.
    const tx=s*30
    box(plaster,cream,tx,13.04,-24,8.4,4.93,8.4)
    box(cement,cream,tx,12.52,-24,8.83,.22,8.83)
    box(cement,clay,tx,15.23,-24,8.75,.12,8.75)
    for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2])towerBays(tx,angle)
    roof(tx,-24,9.94,10,16.17)
    for(let j=0;j<8;j++){
      const z=-17+j*5,broken=s>0&&j>=4&&j<=6
      for(const d of [26,32])column(s*d,z,broken?1.37+.86*Math.sin(j*d):4.6)
      if(j===7||s>0&&j>=3&&j<=6)continue
      for(const d of [26,32]){
        part(span,plaster,cream,s*d,4.02,z+2.5,1,1,1,Math.PI/2)
        const face=s*(d+(d===26?-.3:.3))
        part(surround,cement,0xeccba3,face,4.02,z+2.5,1,1,1,Math.PI/2)
      }
      box(wood,ink,s*29,5.79,z,7,.31,.29)
      for(const k of [-1,1]){
        box(tiles,cream,s*29+k*1.76,6.32,z+2.5,3.86,.19,5.06,0,-k*.29)
      }
    }
    box(cement,0xcfbca0,s*29,1.085,.5,7,.11,36)
    // Twin reflecting pools with stepped coping and raised fountains.
    const px=10*s
    box(basin,0x11666e,px,poolLevel-.12,23,8,.24,14)
    solid(px,23,2.1,2.1)
    for(const k of [-1,1]){
      for(const [run,top] of [[1.12,1.296],[.78,1.492]]){
        const height=top-1.06
        box(cement,cream,px+k*(4+run*.5),1.06+height*.5,23,run,height,14+2*run)
        box(cement,cream,px,1.06+height*.5,23+k*(7+run*.5),8,height,run)
      }
      box(cement,cream,px+k*4.19,1.33,23,.46,.58,14.85)
      box(cement,cream,px,1.33,23+k*7.19,8,.58,.46)
      box(iron,green,px+k*4.43,1.42,23,.06,.13,14.86)
      for(let j=0;j<15;j++)
        box(cement,j%4?cream:0xe7d2af,px+k*4.19,1.651,23+(j-7)*.99,.53,.074,.974)
      for(let j=0;j<8;j++)
        box(cement,j%3?cream:0xe7d2af,px+j-3.5,1.651,23+k*7.19,.982,.074,.53)
    }
    for(const [r,y,h] of [[1.2,1.59,.32],[.37,2.04,.73],[.89,2.49,.19],[.18,2.81,.55],[.44,3.1,.17]])
      post(cement,cream,px,y,23,r,h)
    post(basin,0x23797b,px,3.196,23,.438,.026)
    post(basin,0x23797b,px,2.598,23,.88,.03)
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      part(lower,stream,0xb7e6ea,px,0,23,1,1,1,a)
      if(j%2===0)part(upper,stream,0xb7e6ea,px,0,23,1,1,1,a+Math.PI/12)
    }
    for(const z of [-12,13,21,29]){
      post(cement,cream,s*20,1.41,z,1.5,.69)
      post(wood,ink,s*20,1.77,z,1.42,.09)
      solid(s*20,z,2.75,2.75)
      for(let j=0;j<19;j++){
        const a=j*2.4
        part(flower,leaves,j%5?0x587529:0xec4461,s*20+1.1*Math.cos(a),1.92,z+1.1*Math.sin(a),.59,.39,.57,a)
      }
    }
  }
  function columnTop(x){
    box(plaster,cream,x,7.9,-18.7,.42,4,.42)
    box(cement,cream,x,9.71,-18.7,.72,.27,.72)
  }
  for(let j=-15;j<=15;j++){
    if(Math.abs(j)<5)continue
    for(const s of [-1,1])box(cement,j%3?0xd2bfa4:0xc8b99d,s*2.48,1.068,j*2.18,4.93,.13,2.16)
  }
  box(plaster,cream,0,9.27,-18.7,10.3,1.76,.8)
  box(cement,cream,0,10.27,-18.7,11,.32,1.23)
  sign('SHIREDEAN   •   GRAND HOTEL',0,9.29,-18.27,9.41)
}
