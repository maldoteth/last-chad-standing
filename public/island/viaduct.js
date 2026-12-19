import * as T from 'three'
import {laneFinish} from './roads.js'
import {foundry} from './foundry.js'

const start=246,end=326,half=5.6,bays=20
const level=t=>1.12-.26*t+16*t*(1-t)
const rise=i=>.52+14*Math.sin(Math.PI*i/bays)
const braceDrop=2.37,galleryBeam=8.78
let galleryFloor=Infinity
// Clearance under the frames and gallery, including a gentle approach
// on either side. Use the same dimensions as the steelwork below.
export function bridgeCeiling(x,z){
  const across=Math.abs(x),r=Math.abs(z)
  if(across>8||r<240||r>364)return Infinity
  const ramp=gap=>.058*Math.max(0,gap)**2
  let ceiling=z<0?galleryFloor+galleryBeam-.24+ramp(Math.abs(r-340)-2.1):Infinity
  if(r<332&&across<6.4){
    const brace=z<0?braceDrop*T.MathUtils.clamp((across+.42-half*.55)/(half*.45),0,1):0
    for(let i=4;i<=16;i++){
      const shoulder=i%4===0?brace:0
      const bottom=level(i/bays)+rise(i)-shoulder-.37
      ceiling=Math.min(ceiling,bottom+ramp(Math.abs(r-start-4*i)-.48))
    }
  }
  return ceiling
}
export function spanHeight(x,z){
  const r=Math.abs(z)
  if(Math.abs(x)>half||r<start||r>end)return null
  const u=(r-start)*bays/(end-start),i=Math.floor(u)
  return T.MathUtils.lerp(level(i/bays),level((i+1)/bays),u-i)
}
// The concrete slab drops 54 cm below the road. Side girders reach
// 1.03 m down. Allow for the sloped sections between beam endpoints.
export function spanUnderside(x,z,pad=0){
  const across=Math.abs(x),r=Math.abs(z)
  if(across>half+.33+pad||r<start-pad||r>end+pad)return Infinity
  const deck=spanHeight(0,T.MathUtils.clamp(r,start,end))
  return deck-(across+pad>half-.34?1.06:.57)-pad*.21
}

// Box beams share a finish across the three crossings. Measure wear in
// metres so a long girder and a small gusset have the same rolled edge.
export function bridgeSteel(patina){
  const steel=new T.MeshStandardMaterial({roughness:.71,metalness:.39})
  steel.onBeforeCompile=s=>{
    s.uniforms.millScale={value:patina}
    const surface='varying vec3 millSite,beamU,beamV;varying vec4 flange;\n'
    s.vertexShader=surface+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      millSite=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 uAxis=abs(normal.zxy),vAxis=abs(normal.yzx);
      vec3 uSpan=mat3(instanceMatrix)*uAxis,vSpan=mat3(instanceMatrix)*vAxis;
      beamU=normalize(mat3(modelViewMatrix)*uSpan);
      beamV=normalize(mat3(modelViewMatrix)*vSpan);
      vec2 localFace=vec2(dot(position,uAxis),dot(position,vAxis));
      vec2 span=vec2(length(uSpan),length(vSpan));
      flange=vec4(localFace*span,span*.5);
    `)
    s.fragmentShader=surface+'uniform sampler2D millScale;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 plate=vec2(millSite.x+.73*millSite.z,millSite.y+.21*millSite.z);
      vec2 oxide=texture2D(millScale,plate*vec2(.51,.083)).rg;
      float pit=texture2D(millScale,plate*3.2).r;
      vec2 clearance=flange.zw-abs(flange.xy);
      vec2 extent=max(fwidth(flange.xy),vec2(.0001));
      vec2 roll=(1.-smoothstep(vec2(0.),vec2(.014)+.45*extent,clearance))
        *(1.-smoothstep(vec2(.014),vec2(.061),extent));
      float wear=max(roll.x,roll.y)*smoothstep(.055,.38,pit+.23*oxide.g);
      float rust=(1.-smoothstep(.04,.31,oxide.r+.21*pit))*(1.-wear);
      diffuseColor.rgb*=.72+.48*oxide.g+.41*pit;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.044,.009),rust*.67);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.28,.24),wear*.78);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 bevel=sign(flange.xy)*roll;
      normal=normalize(normal+.72*(beamU*bevel.x+beamV*bevel.y));
      metalnessFactor=mix(.39-.32*rust,.83,wear);
      roughnessFactor=mix(.67+.24*rust,.33,wear);
    `)
  }
  return steel
}

export function viaducts(scene,blocks,asphalt,normal,patina,ground){
  const steel=bridgeSteel(patina)
  const masonry=new T.MeshStandardMaterial({roughness:.92})
  const pavement=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,roughness:.94})
  pavement.onBeforeCompile=s=>{
    s.fragmentShader=laneFinish+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 deckSite=vMapUv*8.;
      float deckSide=abs(deckSite.x);
      float deckPixel=clamp(length(abs(dFdx(deckSite))+abs(dFdy(deckSite))),.015,4.);
      vec3 deckTar=texture2D(map,vMapUv).rgb;
      float deckGrit=texture2D(map,deckSite*.89).r;
      diffuseColor.rgb=finishAsphalt(deckTar,deckGrit,deckSide,abs(deckSite.y)-300.,deckPixel,1.);
      diffuseColor.rgb*=1.-.53*smoothstep(4.41,5.32,deckSide);
    `)
  }
  const box=new T.BoxGeometry(),up=new T.Vector3(0,1,0),pose=new T.Object3D()
  for(const sign of [-1,1]){
    const pieces=[],concrete=[],xyz=[],uv=[],indices=[]
    function beam(a,b,w,d,color,batch=pieces){
      const delta=b.clone().sub(a)
      pose.position.lerpVectors(a,b,.5)
      pose.scale.set(w,delta.length(),d)
      pose.quaternion.setFromUnitVectors(up,delta.normalize())
      pose.updateMatrix()
      batch.push([pose.matrix.clone(),new T.Color(color)])
    }
    const rust=0x8c4830,iron=0x372d29,lip=0xb46943
    const point=(x,i,h=0)=>new T.Vector3(x,level(i/bays)+h,sign*(start+4*i))
    for(let i=0;i<=bays;i++){
      for(const side of [-1,1]){
        const x=side*half,p=point(x,i)
        xyz.push(p.x,p.y,p.z)
        uv.push(x/8,p.z/8)
        const edge=(j,h)=>point(x,j,h)
        const post=(j,h)=>point(side*5.31,j,h)
        const rib=(j,h)=>edge(j,rise(j)+h)
        if(i===0||i===bays){
          beam(edge(i,-5),edge(i,1.43),1.05,1.45,0x847970,concrete)
          beam(edge(i,1.43),edge(i,1.56),1.2,1.56,0x433832)
        }else{
          beam(edge(i,.18),rib(i,0),.064,.064,iron)
          beam(rib(i,-.49),rib(i,.49),.46,.53,rust)
          for(const h of [-.22,.22])beam(point(x-.26,i,rise(i)+h),point(x+.26,i,rise(i)+h),.094,.094,iron)
        }
        if(i===bays)continue
        beam(edge(i,-.56),edge(i+1,-.56),.66,.94,iron)
        beam(post(i,0),post(i+1,0),.45,.31,0x87817a,concrete)
        for(const j of [i,i+.5])beam(post(j,0),post(j,1.19),.115,.115,rust)
        for(const h of [.49,1.06])beam(post(i,h),post(i+1,h),.146,.092,iron)
        beam(rib(i,0),rib(i+1,0),.21,.74,rust)
        for(const h of [-.37,.37])beam(rib(i,h),rib(i+1,h),.56,.092,lip)
        if(i>=4&&i<16)beam(rib(i,0),point(-x,i+1,rise(i+1)),.16,.19,iron)
      }
      if(i>=4&&i<=16)beam(point(-half,i,rise(i)),point(half,i,rise(i)),.36,.27,rust)
      if(i===bays)continue
      const k=i*2
      if(sign>0)indices.push(k,k+2,k+1,k+1,k+2,k+3)
      else indices.push(k,k+1,k+2,k+1,k+3,k+2)
      beam(point(0,i,-.28),point(0,i+1,-.28),half*2,.52,0x65594f,concrete)
      if(i%5===0)beam(point(-half,i,.012),point(half,i,.012),.018,.083,iron)
    }
    // The north span carries a second arch chord above the hangers.
    // Tie the chords together with alternating webs and carry the
    // transverse frames down the outside of the driving envelope.
    if(sign<0){
      const crown=i=>rise(i)+.54+1.32*Math.sin(Math.PI*i/bays)
      for(const side of [-1,1]){
        const x=side*half
        const upper=i=>point(x,i,crown(i))
        const lower=i=>point(x,i,rise(i))
        for(let i=0;i<bays;i++){
          beam(upper(i),upper(i+1),.43,.31,rust)
          beam(lower(i+i%2),upper(i+1-i%2),.18,.21,lip)
          if(i===0)continue
          beam(lower(i),upper(i),.22,.19,iron)
          if(i<3||i>17)continue
          // A forked socket spreads the hanger load into the deck.
          const fork=point(x,i,2.38)
          for(const direction of [-1,1]){
            const shoe=point(x,i+direction*.19,.12)
            beam(shoe,fork,.105,.114,rust)
            beam(shoe,point(x,i+direction*.19,.39),.34,.31,lip)
          }
          beam(point(x,i,2.17),point(x,i,2.5),.23,.25,iron)
        }
      }
      for(let i=4;i<=16;i+=4){
        const h=rise(i)
        beam(point(-half,i,crown(i)),point(half,i,crown(i)),.32,.32,lip)
        for(let j=0;j<8;j++){
          const x=half*(j/4-1),next=x+half/4
          beam(point(x,i,j%2?h:crown(i)),point(next,i,j%2?crown(i):h),.135,.17,rust)
        }
        for(const side of [-1,1]){
          const x=side*half
          beam(point(x,i,0),point(x,i,h),.34,.36,rust)
          beam(point(x,i,h-braceDrop),point(x*.55,i,h),.285,.31,lip)
          for(const y of [1.32,h-braceDrop,h]){
            beam(point(x,i,y-.14),point(x,i,y+.14),.54,.56,iron)
          }
        }
      }
    }
    // A pump house on its own piles marks the outbound bank. Keep the
    // landing clear of the arch, the service line and the traffic rail.
    if(sign<0){
      const base=point(9.7,16,.47)
      const local=(x,y,z)=>new T.Vector3(base.x+x,base.y+y,base.z+z)
      const panel=(x,y,z,w,h,d,c,batch)=>beam(local(x,y-h/2,z),local(x,y+h/2,z),w,d,c,batch)
      const enamel=0x9a613d,glass=0x25424b
      panel(0,-.17,0,6.6,.34,8.2,0x776b5e,concrete)
      for(const side of [-1,1]){
        const x=side*2.52
        for(const z of [-3,3]){
          panel(x,-4.6,z,.74,8.6,.84,0x61594c,concrete)
          panel(x,-.61,z,1.1,.55,1.25,iron)
          beam(local(x,-3.7,z),local(x,-.41,-z),.19,.2,rust)
          beam(local(x,-3.1,z),local(-x,-.4,z),.16,.19,iron)
        }
        for(const h of [.52,1.03]){
          panel(side*3.2,h,0,.068,.071,8,lip)
          panel(0,h,side*4,6.4,.071,.068,rust)
        }
        for(let i=-2;i<=2;i++){
          panel(side*3.2,.54,i*2,.082,1.08,.082,iron)
          if(Math.abs(i)<2)panel(i*1.6,.54,side*4,.082,1.08,.082,iron)
        }
      }
      // Recess the strip windows behind the mullions and sun hood.
      panel(0,.69,0,4.35,1.38,5.62,enamel)
      panel(0,1.98,0,4.18,1.2,5.45,glass)
      panel(0,2.77,0,4.4,.38,5.68,rust)
      for(const side of [-1,1]){
        for(let i=-2;i<=2;i++){
          panel(side*2.15,1.49,i*1.38,.14,2.98,.126,iron)
          panel(i*1.07,1.49,side*2.79,.124,2.98,.14,iron)
        }
        panel(side*2.28,1.38,0,.36,.078,5.74,lip)
        panel(0,1.38,side*2.92,4.6,.078,.36,lip)
      }
      panel(0,3.04,0,5.54,.18,6.91,iron)
      for(let j=-9;j<=9;j++)panel(j*.29,3.15,0,.056,.073,6.86,rust)
      panel(.68,3.53,-1.05,1.75,.88,1.55,iron)
      for(let j=0;j<5;j++)panel(.68,3.32+j*.123,-.24,1.63,.045,.15,0x89847a)
      panel(.68,4,-1.05,1.94,.11,1.74,0x686457)
      panel(-1.6,5.21,1.86,.105,4.2,.105,iron)
      for(let j=0;j<3;j++)panel(-1.6,6.4+j*.38,1.86,1.43-j*.23,.048,.05,lip)
    }
    // Clip a service line to the outer hangers. The cable sags in
    // world space between clamps, independently of the arched roadway.
    for(const side of [-1,1]){
      blocks.push({x:side*5.31,z:sign*(start+end)/2,w:.24,d:(end-start)/2,metric:true,rail:true,span:true})
      const outside=side*(half+.36)
      let previous
      for(let i=1;i<bays;i+=3){
        const height=Math.min(4.2,rise(i)-.23)
        const clamp=point(outside,i,height)
        beam(point(side*half,i,height),clamp,.086,.084,iron)
        beam(point(outside,i,height-.17),point(outside,i,height+.14),.115,.147,lip)
        if(previous){
          let from=previous
          for(let j=1;j<=6;j++){
            const u=j/6
            const to=previous.clone().lerp(clamp,u)
            to.y-=(.69+.14*side)*4*u*(1-u)
            beam(from,to,.049,.049,iron)
            from=to
          }
        }
        previous=clamp
      }
    }
    // Continue the bridge alignment onto the bank. Leave a six metre
    // opening between runs so players can turn off into the hills.
    if(ground){
      if(sign<0){
        foundry(scene,blocks,ground,beam,concrete)
        // The transfer gallery crosses above the chase camera. Both
        // towers sit behind the crash rails, short of the turn at 351.
        const datum=Math.max(ground(-10,-340),ground(10,-340),ground(0,-340))
        galleryFloor=datum
        const bay=(x,y,z)=>new T.Vector3(x,datum+y,z-340)
        const panel=(x,y,z,w,h,d,c,batch)=>beam(bay(x,y-h/2,z),bay(x,y+h/2,z),w,d,c,batch)
        const zinc=0x788282,sand=0xc39963,coal=0x242425
        for(const s of [-1,1]){
          const x=s*10,roof=s<0?16.8:12.9
          const foot=ground(x,-340)-datum
          blocks.push({x,z:-340,w:2.52,d:3.12,metric:true})
          panel(x,foot-.65,0,5.04,1.9,6.24,0x776b59,concrete)
          panel(x,(foot+6)/2,0,4.7,6-foot,5.96,0x827867,concrete)
          panel(x,(roof+6)/2,0,4.7,roof-6,5.96,s<0?rust:zinc)
          for(const j of [-1,1]){
            // Ribbed cladding and a recessed band of louvres.
            for(let k=-4;k<=4;k++){
              panel(x+k*.54,(roof+6)/2,j*3,.068,roof-6,.1,iron)
            }
            panel(x,roof-1.6,j*3.06,3.78,1.54,.18,coal)
            for(let i=0;i<6;i++)panel(x,roof-2.22+i*.24,j*3.19,3.84,.081,.21,zinc)
            for(const k of [-1,1]){
              const edge=x+k*2.35
              panel(edge,(roof+foot)/2,j*2.98,.21,roof-foot,.21,iron)
              panel(edge,foot+.92,j*2.98,.32,1.84,.32,sand)
            }
          }
          panel(x,roof,0,5.44,.24,6.72,iron)
          panel(x,roof+.17,0,5.21,.13,6.52,zinc)
          panel(x,6,0,5.15,.33,6.32,iron)
          // Roll-up door, guide rails and a sloping rain hood.
          const face=x-s*2.4
          panel(face,2.38,0,.15,4.16,4.32,coal)
          for(let k=0;k<15;k++)panel(face-s*.08,.49+k*.263,0,.072,.237,4.05,zinc)
          for(const j of [-1,1]){
            panel(face-s*.14,2.46,j*2.14,.19,4.42,.19,iron)
            beam(bay(face,3.98,j*2),bay(face-s*1.14,4.67,j*2),.11,.12,rust)
          }
          beam(bay(face,5.06,0),bay(face-s*1.48,4.67,0),.14,5.13,lip)
        }
        // Open lattice around a narrow belt leaves slits of sunlight
        // between the walkway and the return rollers.
        panel(0,9.21,0,15.46,.38,1.58,coal)
        panel(0,9.04,1.33,15.46,.12,.84,zinc)
        panel(0,11.72,0,15.46,.16,3.98,rust)
        for(const s of [-1,1]){
          const z=s*1.73
          for(const y of [galleryBeam,11.51]){
            panel(0,y,z,15.46,.32,.14,iron)
            for(const h of [-.16,.16])panel(0,y+h,z,15.46,.06,.36,lip)
          }
          for(let k=0;k<8;k++){
            const x=(k-4)*1.92
            panel(x,10.15,z,.14,2.76,.18,rust)
            beam(bay(x,k%2?8.86:11.42,z),bay(x+1.92,k%2?11.42:8.86,z),.14,.15,sand)
            if(s>0)panel(x+.96,8.85,0,.21,.23,3.52,iron)
          }
          panel(0,10.07,z,15.46,.068,.071,zinc)
        }
      }
      const rails=[],normals=[]
      for(const side of [-1,1]){
        const x=side*5.31
        function kerb(r,h=0,inset=0){
          const y=r===end?level(1):ground(x,sign*r)
          return new T.Vector3(x-side*inset,y+h,sign*r)
        }
        // Fold a double wave into one continuous sheet along the road.
        // Keep the ridges sharp and carry their normals around bends.
        const fold=[[.21,.17],[.13,.14],[.065,.27],[0,.17],[-.065,.27],[-.13,.14],[-.21,.17]]
        for(const [first,last] of [[end,348],[354,382]]){
          blocks.push({x:side*5.22,z:sign*(first+last)/2,w:.21,d:(last-first)/2,metric:true,rail:true})
          let previous
          for(let r=first;r<=last;r++){
            const startDrop=first===end?0:1-T.MathUtils.smoothstep(r,first,first+3)
            const ramp=Math.max(startDrop,T.MathUtils.smoothstep(r,last-3,last))
            const h=.78-.81*ramp+.13*(1-T.MathUtils.smoothstep(r,end,end+5))
            const row=fold.map(([lift,inset])=>kerb(r,h+lift,inset))
            if(previous){
              for(let k=1;k<row.length;k++){
                const a=previous[k-1],b=previous[k],c=row[k-1],d=row[k]
                const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
                const flip=side*normal.x>0
                if(flip)normal.negate()
                for(const v of flip?[a,c,b,c,d,b]:[a,b,c,c,b,d]){
                  rails.push(v.x,v.y,v.z)
                  normals.push(normal.x,normal.y,normal.z)
                }
              }
            }
            previous=row
            if((r-first)%2||ramp>.55)continue
            beam(kerb(r,-.37),kerb(r,h+.13),.128,.128,0x646560)
            beam(kerb(r,h,-.024),kerb(r,h,.17),.109,.18,iron)
            if((r-first)%6===0){
              beam(kerb(r,h+.16),kerb(r,h+.37),.132,.087,iron)
              beam(kerb(r,h+.24),kerb(r,h+.32),.14,.112,0xffb33e,concrete)
            }
          }
        }
        for(const r of [331,359,379]){
          const foot=kerb(r,0,-.55)
          blocks.push({x:foot.x,z:foot.z,w:.26,d:.26,metric:true})
          const at=(u,h)=>foot.clone().add(new T.Vector3(-side*u,h,0))
          beam(at(0,-.49),at(0,.39),.54,.54,0x968c78,concrete)
          beam(at(0,.39),at(0,1.15),.275,.275,iron)
          beam(at(0,1.15),at(0,7.6),.139,.139,0x737776)
          let from=at(0,7.6)
          for(let i=1;i<=6;i++){
            const angle=i*Math.PI/12
            const to=at(1.48*(1-Math.cos(angle)),7.6+1.48*Math.sin(angle))
            beam(from,to,.121,.121,0x737776)
            from=to
          }
          beam(from,at(2.42,9.08),.109,.125,0x737776)
          beam(at(2.42,8.94),at(2.42,9.18),1.23,.56,iron)
          beam(at(2.42,8.89),at(2.42,8.95),1.04,.43,0xffe6ad,concrete)
        }
      }
      const sheet=new T.BufferGeometry()
      sheet.setAttribute('position',new T.Float32BufferAttribute(rails,3))
      sheet.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
      const barrier=new T.Mesh(sheet,new T.MeshStandardMaterial({
        color:0x9ca5a5,metalness:.63,roughness:.43,side:T.DoubleSide
      }))
      barrier.castShadow=barrier.receiveShadow=true
      scene.add(barrier)
    }
    const deck=new T.BufferGeometry()
    deck.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    deck.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    deck.setIndex(indices)
    deck.computeVertexNormals()
    const lane=new T.Mesh(deck,pavement)
    lane.receiveShadow=true
    scene.add(lane)
    for(const [batch,material] of [[pieces,steel],[concrete,masonry]]){
      const frame=new T.InstancedMesh(box,material,batch.length)
      batch.forEach(([matrix,color],i)=>{frame.setMatrixAt(i,matrix);frame.setColorAt(i,color)})
      frame.castShadow=frame.receiveShadow=true
      scene.add(frame)
    }
  }
}
