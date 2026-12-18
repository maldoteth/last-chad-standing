import * as T from 'three'

const start=246,end=326,half=5.6,bays=20
const level=t=>1.12-.26*t+16*t*(1-t)
export function spanHeight(x,z){
  const r=Math.abs(z)
  if(Math.abs(x)>half||r<start||r>end)return null
  const u=(r-start)*bays/(end-start),i=Math.floor(u)
  return T.MathUtils.lerp(level(i/bays),level((i+1)/bays),u-i)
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

export function viaducts(scene,blocks,asphalt,normal,patina){
  const steel=bridgeSteel(patina)
  const masonry=new T.MeshStandardMaterial({roughness:.92})
  const pavement=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,color:0xbab4aa,roughness:.94})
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
    const rise=i=>.52+14*Math.sin(Math.PI*i/bays)
    for(let i=0;i<=bays;i++){
      for(const side of [-1,1]){
        const x=side*half,p=point(x,i)
        xyz.push(p.x,p.y,p.z)
        uv.push(x/4,-p.z/4)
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
        beam(point(side*4.68,i,.014),point(side*4.68,i+1,.014),.11,.012,0xeee1c4,concrete)
      }
      if(i>=4&&i<=16)beam(point(-half,i,rise(i)),point(half,i,rise(i)),.36,.27,rust)
      if(i===bays)continue
      const k=i*2
      if(sign>0)indices.push(k,k+2,k+1,k+1,k+2,k+3)
      else indices.push(k,k+1,k+2,k+1,k+3,k+2)
      beam(point(0,i,-.28),point(0,i+1,-.28),half*2,.52,0x65594f,concrete)
      beam(point(0,i+.16,.018),point(0,i+.74,.018),.14,.014,0xdbaa54,concrete)
      if(i%5===0)beam(point(-half,i,.012),point(half,i,.012),.018,.083,iron)
    }
    // Clip a service line to the outer hangers. The cable sags in
    // world space between clamps, independently of the arched roadway.
    for(const side of [-1,1]){
      blocks.push({x:side*5.31,z:sign*(start+end)/2,w:.24,d:(end-start)/2,metric:true,rail:true})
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
