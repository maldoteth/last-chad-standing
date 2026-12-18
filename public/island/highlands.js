import * as T from 'three'
import {magma} from './magma.js'

const {sin,cos,hypot,abs,max}=Math
const smooth=T.MathUtils.smoothstep
export const summitZ=-2028
export const regions=[
  ['Furnace Crown',0,summitZ,'South gate · lava chasm',0,-1495,0,summitZ],
  ['Ember Crossing',0,summitZ+118,'Basalt spine · inner crater',0,summitZ+134,0,summitZ],
  ['Cinder Ridge',-1456,-1885,'Western overlook',-1456,-1885,0,summitZ],
  ['Pine Sound',-2250,-312,'Forested ridges',-2250,-312,0,0],
  ['Sunset Bluffs',-1742,1729,'High grass · western slopes',-1742,1729,0,0],
  ['South Cape',104,2938,'Headland above the sea',104,2938,104,240],
  ['Salt Steps',1859,1664,'Terraced highlands',1859,1664,0,0],
  ['Eastwatch',2821,-156,'Eastern coast',2821,-156,0,0],
  ['Ash Vale',1638,-1742,'Northern foothills',1638,-1742,0,summitZ]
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
function ridge(x,z){
  const r=hypot(x,z)
  if(r<260||r>3318)return -4
  const angle=Math.atan2(x,z)
  const rise=sin(.003*x+sin(.007*z))*cos(.0043*z)+.27*sin(.016*x+.008*z)+.11*cos(.026*z-.018*x)
  const folds=sin(.034*x+.021*z)*cos(.023*z)+.51*sin(.057*z-.065*x)
  const spine=1-abs(sin(.0028*x+.0017*z+rise*.87))
  const plateau=18+63*(.96+rise)+154*spine**3+6*folds
  const shore=3155+51*cos(angle*8)+23*cos(angle*25)
  const inlet=408+37*sin(angle*7)+17*sin(angle*21)
  const ford=1-smooth(abs(sin(angle*5)),.055,.17)
  const land=2+max(0,plateau)*smooth(r,inlet,1280)*(1-smooth(r,2510,shore))
  const shelf=T.MathUtils.lerp(-.28+1.12*ford,land,smooth(r,inlet-54,inlet))
  const outer=T.MathUtils.lerp(-3,shelf,smooth(r,260,295))-7*smooth(r,shore,shore+82)
  const v=z-summitZ,d=hypot(x,v)
  if(d>=936)return outer
  const a=Math.atan2(x,v)
  const fissure=abs(sin(a*23+sin(a*9)+.004*d))
  const crown=366+23*sin(5*a)+17*cos(11*a)
  const wall=550+72*sin(7*a)+44*cos(13*a)+39*fissure+12*folds
  const cone=wall*smooth(d,190,crown)*Math.pow(1-smooth(d,crown,936),1.32)
  const gate=v>0?1-smooth(abs(x),39,134):0
  const ramp=121-93*smooth(v,271,773)
  const mouth=T.MathUtils.lerp(9+cone,ramp,gate*smooth(v,175,235))
  return T.MathUtils.lerp(mouth,outer,smooth(d,746,936))
}
export function causewayHeight(x,z){
  const v=z-summitZ
  if(v< -34||v>260||abs(x)>35)return null
  if(hypot(x,v)<=32||v>=0&&abs(x)<=6)return 121.04
  return null
}
export function inLake(x,z){
  return abs(x)<230&&abs(z-summitZ)<230&&causewayHeight(x,z)==null&&outerHeight(x,z)<44
}
export function highlands(scene,stone,grass,low){
  heights=new Float32Array(stride*stride)
  const terrain=new T.PlaneGeometry(n*step,n*step,n,n).rotateX(-Math.PI/2)
  const clock={value:0},tiles=[]
  const p=terrain.attributes.position,uv=terrain.attributes.uv
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    heights[i]=ridge(x,z)
    p.setY(i,heights[i]);uv.setXY(i,x/9,-z/9)
  }
  terrain.computeVertexNormals()
  const ground=stone.clone()
  ground.onBeforeCompile=s=>{
    s.uniforms.sward={value:grass}
    s.uniforms.furnaceTime=clock
    s.vertexShader='varying vec3 hillside,faceUp;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hillside=position;faceUp=normal;
    `)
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
      base=mix(base,vec3(.63,.69,.74)*(.64+bed),frost);
      base=mix(base,bed*vec3(.38,.31,.32)*(.64+coarse*1.6),ash);
      float gate=1.-smoothstep(4.,8.,abs(m.x)+2.4*coarse.r+.64*sin(.12*m.y));
      gate*=smoothstep(-1810.,-1740.,m.y)*(1.-smoothstep(-1310.,-1070.,m.y));
      base=mix(base,bed*vec3(.76,.55,.42),gate);
      diffuseColor.rgb=base*mix(.48,1.,smoothstep(.05,1.4,hillside.y));
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float lit=(1.-smoothstep(182.,392.,d))*(1.-smoothstep(55.,290.,hillside.y));
      totalEmissiveRadiance+=lit*vec3(.62,.061,.003)*(.16+bed.r);
      if(d<840.&&hillside.y>68.){
        float az=atan(m.x,m.y+2028.);
        float vein=abs(sin(17.*az+1.6*sin(6.*az)+.011*d+.61*coarse.g+.14*bed.r));
        float channel=(1.-smoothstep(.019,.12,vein))*smoothstep(68.,357.,hillside.y);
        float rush=.72+.28*sin(.12*d-1.42*furnaceTime+coarse.r*6.);
        totalEmissiveRadiance+=vec3(3.2,.26,.009)*channel*rush;
      }
    `)
  }
  const cells=32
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
    tile.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const section=new T.Mesh(tile,ground)
    section.receiveShadow=section.castShadow=true
    tiles.push(section)
    scene.add(section)
  }
  const throat=new T.Group()
  throat.position.z=summitZ
  scene.add(throat)
  const lava=new T.Group()
  lava.scale.set(9,12,9)
  throat.add(lava)
  const spray=magma(lava,stone,clock,low)
  const basalt=stone.clone()
  basalt.color.set(0x65555a)
  basalt.emissive.set(0x300b03)
  const spires=[],dummy=new T.Object3D()
  function pipe(x,y,z,w,h,d,angle,lean){
    dummy.position.set(x,y-h*.5,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(0,angle,lean,'YXZ')
    dummy.updateMatrix()
    spires.push(dummy.matrix.clone())
  }
  // The colonnade bridges a deep chamber. Stagger the supports, never
  // the top of the walkable slabs, and expose the falls on both sides.
  for(let j=0;j<82;j++){
    const a=j*2.4,r=34+7*sin(j*7.13)
    pipe(r*sin(a),95+23*cos(a*8),r*cos(a),5,114,6,a,.08*sin(j))
  }
  for(let i=0;i<60;i++)for(const side of [-1,1]){
    const z=31+i*3.83
    pipe(side*5.4,119.7+.92*sin(i*7.3),z,2.4,97,3.8,i*.12,.04*sin(i))
  }
  for(let i=0;i<207;i++){
    const a=i*2.39996,r=206+28*sin(i*4.4)
    if(cos(a)>.85)continue
    pipe(r*sin(a),124+178*sin(a*5)**2+43*cos(i),r*cos(a),12+6*sin(i),360,19,a,.13*cos(i))
  }
  for(let i=0;i<44;i++)for(const side of [-1,1]){
    const z=260+i*8.6
    const top=149+22*sin(i*.8+side)+42*cos(i*2.7)**2
    pipe(side*(78+9*sin(i+side)),top,z,23,top+7,27,i,.07*sin(i))
    const floor=outerHeight(0,summitZ+z)
    const h=7+22*sin(i*1.217+side)**4
    pipe(side*(32+5*cos(i)),floor+h,z,5,h+12,7,i*.31,.13*side)
  }
  const grove=new T.InstancedMesh(new T.CylinderGeometry(.76,1,1,6),basalt,spires.length)
  spires.forEach((m,i)=>grove.setMatrixAt(i,m))
  grove.receiveShadow=grove.castShadow=true
  throat.add(grove)
  function slab(geo,y,z){
    const tex=geo.attributes.uv
    for(let i=0;i<tex.count;i++)tex.setXY(i,tex.getX(i)*8,tex.getY(i)*23)
    const mesh=new T.Mesh(geo,basalt)
    mesh.position.set(0,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    throat.add(mesh)
  }
  slab(new T.CylinderGeometry(32,23,105,64),68.54,0)
  slab(new T.BoxGeometry(12,9,230),116.53,145)
  // The vault cuts through the south face. Join the arch ribs into a
  // continuous rock ceiling, with a different fracture at each station.
  const roof=new T.PlaneGeometry(1,1,38,64)
  const points=roof.attributes.position
  for(let i=0;i<points.count;i++){
    const a=points.getX(i)*Math.PI,v=points.getY(i)+.5
    const radius=76+8*sin(v*32+4*a)+5*sin(18*a+v*61)+2*sin(i*4.7)
    points.setXYZ(i,sin(a)*radius,104+cos(a)*radius,265+352*v+11*sin(7*a))
  }
  roof.computeVertexNormals()
  const cap=basalt.clone()
  cap.side=T.DoubleSide
  const archUV=roof.attributes.uv
  for(let i=0;i<points.count;i++){
    archUV.setXY(i,archUV.getX(i)*16,archUV.getY(i)*23)
  }
  const arch=new T.Mesh(roof,cap)
  arch.receiveShadow=arch.castShadow=true
  throat.add(arch)
  // Rising ash catches the lake light low in the throat. Wind carries
  // the cooler plume across the broken rim above the southern entrance.
  const smoke=new T.BufferGeometry(),ash=[]
  for(let i=0;i<(low?115:260);i++)ash.push(sin(i*3.48),i/(low?115:260),cos(i*7.01))
  smoke.setAttribute('position',new T.Float32BufferAttribute(ash,3))
  const plume=new T.Points(smoke,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock,cloud:{value:stone.map}},
    vertexShader:`uniform float clock;varying float life,phase;
      void main(){
        float u=fract(position.y+clock*.028);
        life=u;phase=position.z;
        float w=49.+u*139.;
        vec3 p=vec3(position.x*w+u*u*480.,128.+u*990.,position.z*w-43.);
        p.xz+=28.*sin(p.y*.014+position.zx*2.+clock*.17);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((59000.+63000.*u)/max(1.,-eye.z),1.,196.);
      }`,
    fragmentShader:`uniform sampler2D cloud;varying float life,phase;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float density=texture2D(cloud,q*.56+vec2(phase,life)).g;
        float veil=1.-smoothstep(.04,.49,length(q)+.19*density);
        vec3 c=mix(vec3(.64,.103,.015),vec3(.078,.073,.077),smoothstep(.02,.38,life));
        gl_FragColor=vec4(c*(.83+.56*density),veil*(.11+.28*density)*smoothstep(0.,.16,life)*(1.-smoothstep(.7,1.,life)));
      }`
  }))
  plume.frustumCulled=false
  scene.add(plume);plume.position.z=summitZ
  return (time,eye,tour)=>{
    clock.value=time*.61
    const distance=hypot(eye.x,eye.z-summitZ)
    throat.visible=distance<1560||!!tour
    plume.visible=distance<3200
    spray(distance<530)
    if(!tour){
      const far=smooth(hypot(eye.x,eye.z),270,550)
      scene.fog.density=T.MathUtils.lerp(.0049,.00061+.00064*(1-smooth(distance,205,490)),far)
    }
    const range=2.56/scene.fog.density
    for(const mesh of tiles){
      const sphere=mesh.geometry.boundingSphere
      mesh.visible=!!tour||sphere.center.distanceToSquared(eye)<(range+sphere.radius)**2
    }
  }
}
