import {causeway,brokenLip} from './causeway.js'
import {magma,lips,vents,fallMotion,sprayCentre,sprayPower,lakeContact} from './magma.js'
import {gradeRim} from './rimTrail.js'
import {basaltBeds,basaltFace,basaltShelves} from './basaltBeds.js'
import * as T from 'three'
import {ridgeX,ridgeZ,shelfRadius} from './scale.js'
const {sin,cos,hypot,abs,PI}=Math
const smooth=T.MathUtils.smoothstep
function flank(u,v){
  const r=hypot(u,v),a=Math.atan2(u,v)
  // Wind the radial gullies down the slope. Widen their fans as
  // they leave the steep upper cone and meet the ash field.
  const phi=a+.031*sin(r*.19+3*a)+.043*sin(a*7)
  const channel=abs(sin(17*phi+.31*cos(9*a)))
  const ledge=abs(sin(36*phi+.13*r+sin(a*5)))
  const ridge=61+7*sin(7*a)+3*cos(13*a)+6*(channel-.5)+2.7*ledge+
    1.65*cos(1.26*u)*sin(.63*v)+.91*sin(.62*u+1.3*v)
  const toe=87+4*cos(11*a)
  const crest=39+1.6*sin(5*a)+1.2*cos(12*a)
  return 2+ridge*smooth(r,24,crest)*Math.pow(1-smooth(r,crest,toe),1.45)
}
export function profile(x,z,y){
  const u=x-ridgeX,v=z-ridgeZ,r=hypot(u,v)
  if(r>=91)return y
  const shell=flank(u,v)
  const ramp=12-9*smooth(v,48,77)
  const road=T.MathUtils.lerp(ramp,shell,smooth(abs(u),5.7,12.4))
  const gap=smooth(v,23,28)*(1-smooth(v,76,89))
  return gradeRim(u,v,T.MathUtils.lerp(T.MathUtils.lerp(shell,road,gap),y,smooth(r,74,91)))
}
export function caldera(scene,stone,low,tunnel=[]){
  const root=new T.Group()
  root.name='Tidy Mountain • Inner caldera'
  root.position.set(ridgeX,0,ridgeZ);scene.add(root)
  const clock={value:0}
  const falls=lips.map(([a,w,h])=>new T.Vector4(sin(a),cos(a),w,h))
  const basalt=stone.clone()
  basalt.roughness=.88
  basalt.onBeforeCompile=s=>{
    s.uniforms.fallTime=clock
    s.uniforms.falls={value:falls}
    s.fragmentShader=basaltFace(s.fragmentShader,'vec3(130.,0.,-221.)','.24')
    s.fragmentShader=fallMotion+lakeContact(s,clock)+`uniform float fallTime;
      uniform vec4 falls[${falls.length}];
    `+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 p=rockSite;
      vec3 shale=rockGrain;
      vec3 bedSite=p;
      float bedGrain=shale.r;
      ${basaltBeds}
      diffuseColor.rgb*=(vec3(.51)+shale*2.7)*bedLight;
      float heat=(1.-smoothstep(3.,21.,p.y))*(1.-smoothstep(21.,41.,length(p.xz)));
      vec3 face=normal*mat3(viewMatrix);
      float recess=bedLight;
      totalEmissiveRadiance+=lavaContact(p,1.,face,shale,recess);
      totalEmissiveRadiance+=vec3(1.,.086,.008)*heat*heat*(.15+.85*diffuseColor.r)*(.7-.51*face.y)*recess;
      // Integrate the nearby luminous sheet along the height of the
      // wall. Use its actual bend and width to shade the basalt faces.
      float bounce=0.;
      for(int i=0;i<${falls.length};i++){
        vec4 lip=falls[i];
        float v=clamp((p.y-3.15)/lip.w,0.,1.);
        float radius=17.8+3.9*v+9.3*pow(v,6.);
        vec2 loc=lip.xy*radius;
        vec3 ray=vec3(loc.x,3.15+lip.w*v,loc.y)-p;
        float d2=dot(ray,ray);
        float exposure=.12+1.03*max(0.,dot(face,ray*inversesqrt(d2+.001)));
        float pulse=.89+.11*sin(lavaPhase((1.-v)*lip.w,lip.w,fallTime));
        bounce+=exposure*pulse*lip.z/(4.6+d2);
      }
      totalEmissiveRadiance+=bounce*vec3(.84,.113,.018)*(.35+1.87*shale.r)*recess;
      // Narrow vents follow faults in the south passage. Their light
      // falls off up the wall and dies out before the central crossing.
      if(p.z>28.&&p.z<67.&&abs(p.x)<9.){
        float rise=p.y-(12.-9.*smoothstep(48.,77.,p.z));
        float along=p.z+sign(p.x)*4.7;
        float fault=rise+.54*sin(1.37*along)+.16*sin(4.32*along)+shale.g*.61;
        float lip=abs(fault-1.42-.56*cos(along*.61));
        float vent=smoothstep(.04,.87,sin(along*.87)+.42*cos(along*1.63));
        vent*=smoothstep(28.,33.,p.z)*(1.-smoothstep(60.,67.,p.z));
        float core=1.-smoothstep(.012,.065+min(.19,fwidth(fault)),lip);
        float pulse=.91+.09*sin(fallTime*2.7+along);
        totalEmissiveRadiance+=vec3(1.,.112,.009)*vent*pulse*
          (core*2.52+(.16+shale.r)*exp(-lip*1.4));
      }
    `)
  }
  let seed=1277
  const rnd=()=> (seed=seed*16807%2147483647)/2147483647
  const rock=new T.DodecahedronGeometry(1,1),dummy=new T.Object3D()
  const rows=[]
  function crag(x,y,z,w,h,d,rot,tilt=0,tint=rnd()){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(.09*sin(z),rot,tilt,'YXZ')
    dummy.updateMatrix()
    rows.push([dummy.matrix.clone(),new T.Color(0x5d5352).multiplyScalar(.47+.67*tint)])
  }
  // The gullet stays level to the stone crossing. Two converging
  // buttresses frame a vaulted tunnel cut through the south wall.
  for(let j=0;j<17;j++){
    const z=28+j*2.07
    for(const s of [-1,1]){
      crag(s*(9.3+rnd()),15.5,z,5.22,9+rnd()*4,3.34,.13*s,.18*s)
      // The walls lean over the ramp. Follow the lower section of
      // each buttress and leave the mountain trail above it clear.
      const base=12-9*smooth(z,48,77)
      const section=(base+.8-dummy.position.y)/dummy.scale.y
      const spread=Math.sqrt(Math.max(0,1-section*section))
      if(spread>0){
        const centre=new T.Vector3(0,section,0).applyMatrix4(dummy.matrix)
        const radius=3.1*spread
        tunnel.push({x:ridgeX+centre.x,z:ridgeZ+centre.z,w:1.88*spread,radius,top:base+6})
      }
      crag(s*6.48,25.4,z,5.2,8,3.9,.21*s,.51*s)
    }
    crag(0,26+rnd()*2,z,10,5.6,3.41,0,.12*sin(j))
    if(z<50)crag(0,36,z,10.8,9+rnd()*3,4.8,0,.07*sin(j))
  }
  for(let i=0;i<98;i++){
    const a=(i+.5)*PI*2/98
    if(cos(a)>.9)continue
    const r=27+3*rnd()
    crag(sin(a)*r,11,cos(a)*r,1.7+2*rnd(),10+rnd()*17,2.4+rnd()*3,a,.22*sin(7*a))
    crag(sin(a)*r,32,cos(a)*r,4,7+rnd()*6,7+6*rnd(),a,.28*cos(a*9))
    if(i%3===0)crag(sin(a)*23,34,cos(a)*23,1.4,6+6*rnd(),3.85,a,.11)
  }
  // Overlapping radial vaults leave an open flue above the central pit.
  for(let j=0;j<42;j++){
    const a=j*PI/21
    crag(sin(a)*25,43+2*sin(5*a),cos(a)*25,6,7+rnd()*6,12+5*rnd(),a,.34*sin(a*7))
  }
  for(let i=0;i<93;i++){
    const a=2*PI*rnd(),r=12+11*rnd()
    if(abs(sin(a))*r<5&&cos(a)>0)continue
    crag(sin(a)*r,1.9,cos(a)*r,.7+rnd()*2,1.3+rnd()**3*8,.94+rnd(),a,.22)
  }
  // Carry the same ridges over the tunnel as a separate surface.
  // Fold its front edge down into a lintel, leaving the path below.
  const roof=new T.PlaneGeometry(31,37,44,58).rotateX(-PI/2)
  const verts=roof.attributes.position
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),v=verts.getZ(i)+46.5
    const z=v+.87*sin(.63*x)+.58*cos(.29*x)
    const bottom=19.4-6.7*smooth(abs(x),1,8)+.62*sin(x*2.2)
    const top=Math.max(27,flank(x,z)-3.8*smooth(abs(x),11,15))
    const h=T.MathUtils.lerp(top,bottom,smooth(v,58,65))
    verts.setXYZ(i,x,h,z)
  }
  roof.computeVertexNormals()
  const crownMat=basalt.clone()
  crownMat.onBeforeCompile=basalt.onBeforeCompile
  crownMat.color.set(0x564947)
  crownMat.side=T.DoubleSide
  const crown=new T.Mesh(roof,crownMat)
  crown.castShadow=crown.receiveShadow=true
  root.add(crown)
  // Splintered basalt at the raised edges above the pool.
  for(const s of [-1,1])for(let j=0;j<53;j++){
    const z=8.2+.443*j,x=s*(2.86+.13*sin(j))
    crag(x,10.96,z,.36+rnd()*.33,.44+.44*rnd(),.39+.22*rnd(),j,.22*sin(j))
  }
  // Concentrate fallen stone at the base of a few broken buttresses.
  // Leave both shoulders of the bridge open to the lake below.
  function buttress(a){
    const ridge=cos(6*a+.8*sin(3*a)+.43*sin(9*a))
    return smooth(ridge,-.24,.94)*smooth(1-cos(a),.16,.44)
  }
  for(let j=0;j<91;j++){
    const a=j*2*PI/91
    if(cos(a)>.93)continue
    const out=buttress(a),r=shelfRadius(a)-.75+.62*out
    const height=1.01+.36*rnd(),depth=.59+rnd()*.65,tint=rnd()
    if(out>.18)crag(r*sin(a),10.44,r*cos(a),.64,height,depth*(.41+.59*out),a,.23*sin(j),tint)
  }
  // Clinker piles break the straight seam between the floor and the vault.
  for(let j=0;j<(low?130:360);j++){
    const z=27+rnd()*34,side=j%2?1:-1
    const x=side*(2.57+rnd()*2.05),r=.07+rnd()**2*.43
    const y=12-9*smooth(z,48,77)
    crag(x,y-.04,z,r*1.35,r*.74,r,j,.31*sin(j))
  }
  for(let j=0;j<(low?240:590);j++){
    const a=rnd()*2*PI,run=.48+rnd()*1.8,r=shelfRadius(a)+run
    if(abs(sin(a))*r<3.6&&cos(a)>0)continue
    const height=1+rnd()*6.75,depth=.75+rnd(),tint=rnd()
    const out=buttress(a)
    if(out<.09&&height>2.1)continue
    // A broad foot slopes back towards the vertical shaft. Keep the
    // smallest detached fragments barely above the molten surface.
    const mass=out*(1-.83*smooth(run,.58,2.28))
    const h=.36+height*(.085+.85*mass)
    crag(r*sin(a),3.4+h*.39,r*cos(a),.26+.54*mass,h*.64,
      depth*(.27+.61*mass),a,.13*cos(7*a),tint)
  }
  // Grow the broken spurs from below the lake. A continuous column
  // runs behind each tilted cap even where the cavern curves away.
  const positions=[],uv=[],tints=[]
  for(let j=0;j<152;j++){
    const a=j*2.39996
    if(cos(a)>.86)continue
    // Recess the spurs behind the falling streams. Between them,
    // broken terraces advance into the lake on different fault lines.
    let setback=0
    for(const [angle,width] of lips){
      const gap=40*abs(sin((a-angle)*.5))-width*.5
      setback=Math.max(setback,1-smooth(gap,.6,3.8))
    }
    const thicket=.5+.5*sin(8*a+.53*cos(19*a))
    const terrace=(.5+.5*cos(3*a+1.16*sin(5*a)+.24*sin(17*a)))*(1-setback)
    const r=20.4+2.17*rnd()+1.54*thicket+3.1*setback-4.1*terrace
    const top=6.8+thicket*10+12.1*rnd()+terrace*5-3*setback
    const w=.89+1.46*rnd(),tilt=(rnd()-.5)*.75
    const shoulder=.32+.39*sin(3*a+1.7)**2
    const hue=new T.Color(0x676063).multiplyScalar(.53+.47*rnd())
    // Let adjacent stacks shear at a common height. Keep a narrow
    // bevel along each break to pick up the light from the lake.
    const sides=5+j%3
    const fracture=.21+.44*(.5+.5*cos(5*a+.22*sin(17*a)))
    const ledge=.12+.21*sin(a*13)**2
    const levels=low?[0,fracture,fracture+.054,.87,1]:
      [0,fracture*.68,fracture,fracture+.039,fracture+.13,.89,.967,1]
    const rim=Array.from({length:6},(_,k)=>{
      const t=k*2*PI/sides+a*.5
      return [cos(t)*(.81+.34*rnd()),sin(t)*(.81+.34*rnd()),.32*(rnd()-.5)]
    })
    // Keep the random sequence for the tunnel and sparks unchanged.
    if(sides===5)rim.pop()
    if(sides===7){
      const t=12*PI/7+a*.5
      rim.push([cos(t),sin(t),.13*cos(3*a)])
    }
    function corner(k,t){
      const [dx,dz,chip]=rim[k%sides]
      const split=smooth(t,shoulder-.06,shoulder+.07)*terrace
      const slip=smooth(t,fracture,fracture+.039)
      const cap=smooth(t,.89,1)*(.18+.21*sin(a+dx*3)**2)
      const radius=w*(1.37-.24*t+.054*sin(41*t+a+dx)-.15*split-ledge*slip-cap)
      const x=dx*radius+tilt*t+.6*split*sin(a*7)+slip*w*.22*cos(a*8)
      const z=r+dz*radius+1.4*t+.83*split+w*ledge*slip
      const ridge=w*(chip+tilt*dx+.23*dz*cos(a*4))
      return [sin(a)*z+cos(a)*x,1+t*(top-1+ridge),cos(a)*z-sin(a)*x]
    }
    function face(v1,v2,v3,cap=false){
      for(const point of [v1,v2,v3]){
        const [x,y,z]=point
        positions.push(...point)
        uv.push(cap?x*.088:(x*cos(a)-z*sin(a))*.095,cap?z*.088:y*.094)
        tints.push(hue.r,hue.g,hue.b)
      }
    }
    const rings=levels.map(u=>rim.map((_,k)=>corner(k,u)))
    const cap=rings[rings.length-1],centre=[0,.14*w,0]
    for(const point of cap)for(let axis=0;axis<3;axis++)centre[axis]+=point[axis]/sides
    for(let k=0;k<sides;k++){
      const next=(k+1)%sides
      for(let i=1;i<rings.length;i++){
        const p=rings[i-1][k],q=rings[i-1][next],s=rings[i][k],t=rings[i][next]
        face(p,s,q);face(q,s,t)
      }
      face(centre,cap[next],cap[k],true)
    }
  }
  const cliffs=new T.BufferGeometry()
  cliffs.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  cliffs.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  cliffs.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  cliffs.computeVertexNormals()
  const columnMat=basalt.clone()
  columnMat.vertexColors=true
  columnMat.onBeforeCompile=basalt.onBeforeCompile
  const columns=new T.Mesh(cliffs,columnMat)
  columns.castShadow=columns.receiveShadow=true
  root.add(columns)
  const ledges=basalt.clone()
  ledges.color.set(0x514b4c)
  ledges.onBeforeCompile=basalt.onBeforeCompile
  basaltShelves(root,ledges,lips,low)
  // Broken basalt pipes step down either side of the ramp. Their
  // exposed caps and smaller splinters give a scale cue in the vault.
  const pipes=[]
  for(const s of [-1,1])for(let i=0;i<45;i++){
    const z=29.2+i*.74+.15*rnd()
    const y=12-9*smooth(z,48,77)
    const cluster=.5+.5*cos(.66*z+s*1.8)
    const h=1.38+cluster*(1.9+3.4*rnd())+.84*rnd()
    for(let j=0;j<2;j++){
      const r=.39+.23*rnd()
      const size=j?h+.8+2.7*rnd():h
      const lean=.035+.13*rnd()
      const x=s*(3.92+r*1.16+.13*sin(z*.46)+.19*rnd()+j*.64)
      dummy.position.set(x+s*lean*(size+1)*.5,y+size*.5-.52,z+.28*j)
      dummy.rotation.set(.053*sin(i),rnd()*.6,-s*lean,'YXZ')
      dummy.scale.set(r,size+1,r*1.16)
      dummy.updateMatrix()
      pipes.push([dummy.matrix.clone(),new T.Color(0x706463).multiplyScalar(.48+.48*rnd())])
      const base=new T.Vector3(0,-.5+.55/(size+1),0).applyMatrix4(dummy.matrix)
      tunnel.push({x:ridgeX+base.x,z:ridgeZ+base.z,w:0,radius:r,top:y+size-.52})
    }
  }
  const pipesMesh=new T.InstancedMesh(new T.CylinderGeometry(.83,1,1,6),basalt,pipes.length)
  pipes.forEach(([m,c],i)=>{pipesMesh.setMatrixAt(i,m);pipesMesh.setColorAt(i,c)})
  pipesMesh.castShadow=pipesMesh.receiveShadow=true
  root.add(pipesMesh)
  const mesh=new T.InstancedMesh(rock,basalt,rows.length)
  rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
  mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh)
  function deck(geo,x,y,z){
    const o=new T.Mesh(geo,basalt)
    o.position.set(x,y,z);o.receiveShadow=true;o.castShadow=true;root.add(o)
  }
  for(const z of [11,19,27])deck(new T.CylinderGeometry(2.82,2,10,8),0,5,z)
  causeway(root,stone,clock)
  brokenLip(root,basalt,false,low)
  const spray=magma(root,stone,clock,low)
  const sparks=[]
  for(let i=0;i<(low?350:1030);i++){
    const a=rnd()*2*PI,r=9+16*rnd()
    sparks.push(r*sin(a),rnd(),r*cos(a))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(sparks,3))
  const embers=new T.Points(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`uniform float clock;varying float fade;
      void main(){
        float t=fract(clock*(.087+.051*fract(position.z))+position.y);
        vec3 p=vec3(position.x,3.46+t*(9.+17.*position.y),position.z);
        p.xz+=t*vec2(sin(11.*t+p.z),cos(8.*t+p.x))*1.9;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;gl_PointSize=clamp(55./-eye.z,1.,8.);fade=1.-t;
      }`,
    fragmentShader:`varying float fade;void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(1.,.25,.024,fade*exp(-10.*dot(d,d)));}`
  }))
  embers.frustumCulled=false;root.add(embers)
  // Keep the sources over open lava. A point inside the broken edge
  // of the shelf burns a white spot into whichever facet faces it.
  const hearths=vents.map(v=>[v.x,3.43,v.y])
  hearths.push([-6,7.8,22.4])
  const lights=hearths.map(([x,y,z])=>{
    const lamp=new T.PointLight(0xff5615,165,28)
    lamp.position.set(x,y,z);root.add(lamp);return lamp
  })
  return (t,eye)=>{
    clock.value=t
    const distance=hypot(eye.x-ridgeX,eye.z-ridgeZ)
    const near=distance<105
    const visibility=1-smooth(distance,77,105)
    embers.visible=near;spray(near)
    for(const [i,lamp] of lights.entries()){
      const shimmer=1+.088*sin(t*4+i)+.061*cos(t*7-i)
      lamp.intensity=visibility*142*shimmer
      if(!near||!vents[i])continue
      const vent=vents[i],age=(t+vent.z)%vent.w
      const pulse=sprayPower(age)
      lamp.position.y=sprayCentre(age)
      lamp.intensity=visibility*(167*shimmer+182*pulse)
      lamp.color.setRGB(1,.093+.136*pulse,.007+.027*pulse)
    }
  }
}
