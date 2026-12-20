import * as T from 'three'

// Sample the same cross sections used to build the hull. Transform
// the sea plane into the moving boat's frame before finding the chine.
const stations=[[-7,1.88],[-6.3,2.52],[-5,2.68],[2,2.68],[4.5,2.37],[6,1.76],[7.3,.65],[7.65,.06]]
const wash=`
  #define QUAY_WASH
  uniform mat4 tugFromWorld;
  uniform vec3 tugPosition;
  const vec2 station[8]=vec2[8](${stations.map(([z,w])=>'vec2('+z.toFixed(2)+','+w.toFixed(2)+')').join(',')});
  float hullGap(vec3 local){
    float chine=clamp((.14-local.y)/.69,0.,1.);
    float along=local.z/(1.-.04*chine);
    float across=abs(local.x)/(1.-.18*chine);
    float nearest=100.;
    for(int i=1;i<8;i++){
      vec2 edge=station[i]-station[i-1];
      vec2 delta=vec2(along,across)-station[i-1];
      vec2 gap=delta-edge*clamp(dot(delta,edge)/dot(edge,edge),0.,1.);
      nearest=min(nearest,dot(gap,gap));
    }
    vec2 ends=vec2(max(0.,across-station[0].y),along-station[0].x);
    return sqrt(min(nearest,dot(ends,ends)));
  }
`


export function harbourTug(scene,blocks,dock){
  const boat=new T.Group()
  boat.position.set(109.54,0,267.6)
  scene.add(boat)
  const navy=0x20363d,cream=0xe7d5ab,red=0xad462d,rubber=0x222020,trim=0xe7942a
  const paint=new T.MeshStandardMaterial({roughness:.67,metalness:.18,vertexColors:true,side:T.DoubleSide})
  const vertices=[],colors=[]
  function face(a,b,c,d,colour){
    const tint=new T.Color(colour)
    for(const point of [a,b,c,a,c,d]){
      vertices.push(...point)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  // Hull stations run aft to bow. Narrow the submerged chine and
  // raise the sheer towards the stem, carrying the rubbing strip with it.
  const section=([z,w],s)=>[[0,-1.62,z*.89],[s*w*.82,-.55,z*.96],[s*w,.14,z],
    [s*w,1.05,z],[s*(w+.09),1.09,z],[s*(w+.09),1.29,z],[s*w,1.32,z],[s*w,1.48,z],[0,1.48,z]]
  const bands=[red,red,navy,rubber,rubber,rubber,trim,0x646058]
  for(const s of [-1,1]){
    let last
    for(const station of stations){
      const row=section(station,s)
      for(const p of row)p[1]+=Math.max(0,p[2]-2)**2*.014*Math.max(0,p[1]/1.48)
      for(let j=0;j<bands.length;j++){
        if(last)face(last[j],last[j+1],row[j+1],row[j],bands[j])
        if(!last||station===stations.at(-1)){
          const a=row[j],b=row[j+1]
          face(a,b,[0,b[1],b[2]],[0,a[1],a[2]],bands[j])
        }
      }
      last=row
    }
  }
  const hull=new T.BufferGeometry()
  hull.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  hull.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  hull.computeVertexNormals()
  const shell=new T.Mesh(hull,paint)
  shell.castShadow=shell.receiveShadow=true
  boat.add(shell)
  const parts=[],dummy=new T.Object3D()
  function box(x,y,z,w,h,d,c,roll=0,pitch=0){
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(pitch,0,roll)
    dummy.updateMatrix()
    parts.push([dummy.matrix.clone(),new T.Color(c)])
  }
  box(0,2.12,.53,3.54,1.31,5.21,cream)
  box(0,2.86,1.16,4.14,.36,3.86,red)
  box(0,3.53,1.16,3.97,1.04,3.63,0x233d48)
  box(0,4.14,1.16,4.42,.19,4.12,cream)
  box(0,4.28,1.16,4.47,.11,4.16,red)
  for(const s of [-1,1]){
    for(let i=-2;i<=2;i++){
      box(.97*i,3.54,1.16+s*1.83,.083,1.13,.09,cream)
      box(s*1.99,3.54,1.16+i*.9,.09,1.13,.083,cream)
      box(s*2.47,1.86,-2+i*1.62,.052,.77,.052,navy)
    }
    for(const y of [1.88,2.24])box(s*2.47,y,-2,.053,.054,6.53,cream)
    box(s*1.78,2.12,-.91,.067,1.23,.86,navy)
    box(s*1.79,2.42,-.91,.071,.42,.51,0x7d9694)
    for(let i=0;i<3;i++)box(s*1.78,2.26,.14+i*.79,.09,.43,.58,0x263e43)
    box(s*1.22,3.17,-2.61,.64,3.41,.84,red,0,-.12)
    box(s*1.22,4.85,-2.82,.74,.57,.91,rubber,0,-.12)
    box(s*1.22,4.46,-2.76,.66,.23,.87,cream,0,-.12)
    box(s*1.92,4.41,2.82,.22,.21,.23,s>0?0x55ac74:0xef3321)
    for(const z of [-5.47,4.07]){
      box(s*1.95,1.82,z,.22,.68,.22,rubber)
      box(s*1.95,2.15,z,.31,.08,.31,trim)
    }
  }
  box(0,6.03,.82,.13,3.55,.13,cream)
  box(0,6.43,.82,2.31,.09,.12,cream)
  box(0,7.85,.82,.18,.23,.18,red)
  box(0,5.21,1.92,.17,1.84,.17,navy)
  box(0,6.09,1.92,1.38,.22,.31,cream)
  box(0,1.81,-4.65,2.12,.7,1.72,navy)
  for(let i=-3;i<=3;i++)box(0,2.18,-4.65+i*.18,1.92,.055,.086,0x818478)
  const work=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.58,metalness:.23}),parts.length)
  parts.forEach(([m,c],i)=>{work.setMatrixAt(i,m);work.setColorAt(i,c)})
  work.castShadow=work.receiveShadow=true
  boat.add(work)
  const tyres=new T.InstancedMesh(new T.TorusGeometry(.45,.16,8,24),new T.MeshStandardMaterial({color:rubber}),10)
  let index=0
  for(const s of [-1,1])for(let i=0;i<5;i++){
    dummy.position.set(s*2.79,.92,-5+i*2.04)
    dummy.rotation.set(0,Math.PI/2,.11*i)
    dummy.scale.setScalar(1)
    dummy.updateMatrix()
    tyres.setMatrixAt(index++,dummy.matrix)
  }
  tyres.castShadow=true
  boat.add(tyres)
  for(const [z,w,d] of [[-2,2.93,5],[4.25,2.48,1.25],[6.1,1.74,.65],[7.2,.83,.5]]){
    blocks.push({x:boat.position.x,z:boat.position.z+z,w,d,metric:true})
  }
  const lines=[-5.47,4.07].map((z,i)=>{
    const cleat=new T.Vector3(-1.95,2.02,z),post=new T.Vector3(105.94,dock+.46,i?266.64:260.88)
    const length=post.distanceTo(cleat.clone().add(boat.position))+.12
    return {cleat,post,length}
  })
  const links=12
  const ropes=new T.InstancedMesh(new T.CylinderGeometry(.036,.036,1,7),
    new T.MeshStandardMaterial({color:0x967248}),lines.length*links)
  ropes.castShadow=true
  ropes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ropes.boundingSphere=new T.Sphere(new T.Vector3(107,2,266),10)
  scene.add(ropes)
  const inverse=new T.Matrix4()
  const up=new T.Vector3(0,1,0),tip=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3()
  // Fit a water plane to the submerged footprint. Give the broad
  // midship sections more displacement than the fine bow, and keep
  // the pitch axis at the centre of flotation.
  const sections=[]
  let area=0,moment=0,pitchMass=0,rollMass=0
  for(let i=1;i<stations.length;i++){
    const [z0,w0]=stations[i-1],[z1,w1]=stations[i]
    const z=(z0+z1)*.5,width=(w0+w1)*.5
    const weight=width*(z1-z0),beam=width*.78
    sections.push({z,weight,beam})
    area+=weight
    moment+=weight*z
    rollMass+=weight*beam*beam
  }
  const centre=moment/area
  for(const s of sections)pitchMass+=s.weight*(s.z-centre)**2
  let lastTime=-Infinity
  function update(time,eye,tour,swellHeight){
    const visible=!!tour||boat.position.distanceToSquared(eye)<640*640
    boat.visible=ropes.visible=visible
    if(!visible)return
    let lift=0,pitch=0,roll=0
    const x=boat.position.x
    for(const s of sections){
      const z=boat.position.z+s.z
      const left=swellHeight(x-s.beam,z,time),right=swellHeight(x+s.beam,z,time)
      const load=(left+right)*.5*s.weight
      lift+=load
      pitch+=(s.z-centre)*load
      roll+=(right-left)*.5*s.weight*s.beam
    }
    // Let the hull lag short chop without carrying the previous
    // view's pose across a cut or a long absence from the harbour.
    const dt=time-lastTime
    lastTime=time
    const carry=dt<0||dt>.5?0:Math.exp(-dt*5)
    boat.position.y=T.MathUtils.lerp(lift/area-centre*pitch/pitchMass,boat.position.y,carry)
    boat.rotation.x=T.MathUtils.lerp(-Math.atan(pitch/pitchMass),boat.rotation.x,carry)
    boat.rotation.z=T.MathUtils.lerp(Math.atan(roll/rollMass),boat.rotation.z,carry)
    boat.updateMatrixWorld()
    inverse.copy(boat.matrixWorld).invert()
    let slot=0
    for(const {cleat,post,length} of lines){
      tip.copy(cleat).applyMatrix4(boat.matrixWorld)
      // Short slack line approximation. Keep both ends fixed and
      // take up the sag as the rolling boat pulls away from the pier.
      const chord=post.distanceTo(tip)
      const sag=Math.sqrt(.375*chord*Math.max(0,length-chord))
      a.copy(post)
      for(let j=1;j<=links;j++){
        const u=j/links
        b.lerpVectors(post,tip,u)
        b.y-=4*sag*u*(1-u)
        axis.subVectors(b,a)
        dummy.position.lerpVectors(a,b,.5)
        dummy.scale.set(1,axis.length()+.008,1)
        dummy.quaternion.setFromUnitVectors(up,axis.normalize())
        dummy.updateMatrix()
        ropes.setMatrixAt(slot++,dummy.matrix)
        a.copy(b)
      }
    }
    ropes.instanceMatrix.needsUpdate=true
  }
  return Object.assign(update,{wash,inverse,position:boat.position})
}
