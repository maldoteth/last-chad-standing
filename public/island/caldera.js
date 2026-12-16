import {gradeRim} from './rimTrail.js'
import * as T from 'three'
import {ridgeX,ridgeZ} from './scale.js'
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
export function caldera(scene,stone,low){
  const root=new T.Group()
  root.name='Tidy Mountain • Inner caldera'
  root.position.set(ridgeX,0,ridgeZ);scene.add(root)
  const basalt=stone.clone()
  basalt.roughness=.88
  basalt.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-vec3(130.,0.,-221.);
      vec3 rockMix=abs(normalize(cross(dFdx(p),dFdy(p))));
      rockMix=pow(rockMix,vec3(4.));rockMix/=max(.001,rockMix.x+rockMix.y+rockMix.z);
      vec3 shale=texture2D(map,p.yz*.24).rgb*rockMix.x+texture2D(map,p.xz*.24).rgb*rockMix.y+texture2D(map,p.xy*.24).rgb*rockMix.z;
      float seam=sin(p.y*4.2+p.x*.69+shale.r*8.+sin(p.z*.8));
      diffuseColor.rgb*=vec3(.51)+shale*2.7;
      diffuseColor.rgb*=.74+.26*smoothstep(-1.,-.7,seam);
      float heat=(1.-smoothstep(3.,21.,p.y))*(1.-smoothstep(21.,41.,length(p.xz)));
      totalEmissiveRadiance+=vec3(1.,.086,.008)*heat*heat*(.15+.85*diffuseColor.r);
    `)
  }
  let seed=1277
  const rnd=()=> (seed=seed*16807%2147483647)/2147483647
  const rock=new T.DodecahedronGeometry(1,1),dummy=new T.Object3D()
  const rows=[]
  function crag(x,y,z,w,h,d,rot,tilt=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(.09*sin(z),rot,tilt,'YXZ')
    dummy.updateMatrix()
    rows.push([dummy.matrix.clone(),new T.Color(0x5d5352).multiplyScalar(.47+.67*rnd())])
  }
  // The gullet stays level to the stone crossing. Two converging
  // buttresses frame a vaulted tunnel cut through the south wall.
  for(let j=0;j<17;j++){
    const z=28+j*2.07
    for(const s of [-1,1]){
      crag(s*(9.3+rnd()),15.5,z,5.22,9+rnd()*4,3.34,.13*s,.18*s)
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
    if(i%3===0)crag(sin(a)*21,28,cos(a)*21,1.4,3+6*rnd(),1.85,a,.11)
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
    crag(x,11.39,z,.36+rnd()*.33,.44+.44*rnd(),.39+.22*rnd(),j,.22*sin(j))
  }
  for(let j=0;j<91;j++){
    const a=j*2*PI/91
    if(cos(a)>.93)continue
    crag(8.47*sin(a),10.86,8.47*cos(a),.64,1.01+.36*rnd(),.59+rnd()*.65,a,.23*sin(j))
  }
  const mesh=new T.InstancedMesh(rock,basalt,rows.length)
  rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
  mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh)
  function deck(geo,x,y,z){
    const o=new T.Mesh(geo,basalt)
    o.position.set(x,y,z);o.receiveShadow=true;o.castShadow=true;root.add(o)
  }
  deck(new T.CylinderGeometry(8.6,6.2,12,48),0,6,0)
  deck(new T.BoxGeometry(5.7,2.41,25),0,10.795,20.5)
  for(const z of [11,19,27])deck(new T.CylinderGeometry(2.82,2,10,8),0,5,z)
  const clock={value:0}
  const pool=new T.Mesh(new T.CircleGeometry(27.8,96).rotateX(-PI/2),new T.ShaderMaterial({
    uniforms:{clock,stone:{value:stone.map}},
    vertexShader:`varying vec3 pos;
      void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 pos;uniform float clock;uniform sampler2D stone;
      vec2 cell(vec2 p){return fract(sin(vec2(dot(p,vec2(19.,73.)),dot(p,vec2(61.,7.))))*9321.);}
      void main(){
        vec2 p=pos.xz*.68;
        float t=clock*.32;
        float lava=texture2D(stone,p*.15+vec2(t*.036,0.)).r;
        p+=.27*vec2(cos(p.y+t),sin(p.x*.87+t))+.43*lava;
        float d=4.,e=4.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 id=vec2(i,j);
          float r=length(id+.5+.38*sin(cell(floor(p)+id)*6.28+t)-fract(p));
          e=min(e,max(r,d));d=min(d,r);
        }
        float gap=e-d;
        float hot=1.-smoothstep(.014,.19,gap);
        float flicker=.83+.17*sin(3.*t+p.x+2.*p.y);
        vec3 slag=vec3(.21,.022,.009)*(.52+lava);
        vec3 c=slag+vec3(3.6,.273,.012)*exp(-gap*6.)*flicker+hot*hot*vec3(3.9,1.38,.084);
        gl_FragColor=vec4(c,1.);
      }`
  }))
  pool.position.y=3.4;root.add(pool)
  // Veins spill over the inside face of the rim into the lake.
  const spill=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock,stone:{value:stone.map}},
    vertexShader:`varying vec2 uvLava;
      void main(){uvLava=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 uvLava;uniform float clock;uniform sampler2D stone;
      void main(){
        vec2 q=uvLava;
        float t=clock*.29;
        float n=texture2D(stone,vec2(q.x*1.4,q.y*2.+t)).r;
        float f=texture2D(stone,vec2(q.x*3.1,q.y+t*.7)).r;
        float ribbon=.1*sin(q.y*13.+q.x)+.04*sin(q.y*39.+t*1.6);
        float edge=abs(q.x-.5+ribbon+.43*(n-.2)+.28*f);
        float hot=1.-smoothstep(.04,.25+.31*n,edge);
        if(hot<.04)discard;
        gl_FragColor=vec4(vec3(3.3,.31,.012)*hot*(.12+f+n)+vec3(2.,1.1,.21)*pow(hot,5.)*f,1.);
      }`
  })
  for(const [a,w,h] of [[-2.48,4,29],[-2.32,1.7,24],[2.04,3,27],[2.93,2.3,36],[-1.3,2,22]]){
    const geo=new T.PlaneGeometry(w,h,1,24)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      const v=p.getY(i)/h+.5
      p.setZ(i,17.8+v*3.9+v**6*8)
    }
    const stream=new T.Mesh(geo,spill)
    stream.rotation.y=a;stream.position.y=h*.5+3.26
    root.add(stream)
  }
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
  const lights=[[-7,10,3],[6,10,14],[-4,14,31]].map(([x,y,z])=>{
    const lamp=new T.PointLight(0xff5615,165,28)
    lamp.position.set(x,y,z);root.add(lamp);return lamp
  })
  return (t,eye)=>{
    clock.value=t
    const near=hypot(eye.x-ridgeX,eye.z-ridgeZ)<105
    embers.visible=near
    for(let i=0;i<lights.length;i++)lights[i].intensity=near?192+28*sin(t*4+i)+18*cos(t*7-i):0
  }
}
