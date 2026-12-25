import {clearings} from './clearings.js'
import {islandAsset} from './islandAsset.js'
import {boughs} from './boughs.js'
import {corridor} from './west.js'
import {earth} from './field.js'
import {scale,shift,region} from './scale.js'
import {beds} from './gardens.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {height,groundLevel,gallery,fallsBridgeZ,riverZ,bank,nearPlanks} from './world.js'

// A trailing stem and its folded leaves share the same bend. Local
// height runs from zero at the branch to -1 at the free end.
function riverVine(){
  const points=[],colors=[],faces=[]
  const {sin,cos,PI}=Math
  for(let i=0;i<=16;i++){
    const u=i/16,r=.017-.012*u
    for(let k=0;k<5;k++){
      const a=k*2*PI/5
      points.push(r*cos(a),-u,r*sin(a))
      colors.push(.23,.18,.065)
      if(i){
        const p=5*i+k,q=5*i+(k+1)%5
        faces.push(p-5,p,q,q,q-5,p-5)
      }
    }
  }
  for(let i=0;i<11;i++){
    const u=.067+.077*i+.026*sin(i*7.82)
    const a=2.4*i+.52*cos(5.1*i),dx=cos(a),dz=sin(a)
    const reach=(.137+.081*sin(i*4.73)**2)*(1-.45*u)
    const first=points.length/3
    for(let j=0;j<=4;j++){
      const t=j/4,fold=sin(t*PI)
      for(let side=-1;side<=1;side++){
        const w=side*(.002+reach*.35*fold)
        const y=-u-.104*t*t+.029*fold-.018*fold*Math.abs(side)
        points.push(dx*reach*t-dz*w,y,dz*reach*t+dx*w)
        const light=.46+.36*t+(side===0?.18:0)
        colors.push(.49*light,light,.19*light)
        if(j&&side<1){
          const p=first+3*j+side+1
          faces.push(p-3,p-2,p,p,p-2,p+1)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

// Light scattered through a crown reaches its inner leaves from every
// side. Without it the shaded half of each tree falls to black.
export const crownLight=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    float crownFace=.62+.38*abs(dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)));
    outgoingLight+=diffuseColor.rgb*vec3(.72,.8,.46)*crownFace;
    #include <opaque_fragment>
  `)
}
export async function woodland(scene,blocks,low,random,loadMap,wind,trail){
  function map(name,normal=false){
    const t=loadMap(name,name==='leaves.webp'?boughs:undefined)
    t.wrapS=t.wrapT=T.RepeatWrapping
    if(!normal)t.colorSpace=T.SRGBColorSpace
    return t
  }
  const bark=new T.MeshStandardMaterial({map:map('bark_brown_02_Diffuse.webp'),normalMap:map('bark_brown_02_nor_gl.webp',true),roughness:.91})
  // Bark is dark by nature. Lift it, or trunks in the shade read as black.
  bark.color.setRGB(1.7,1.6,1.45)
  for(const t of [bark.map,bark.normalMap])t.repeat.set(2,6)
  const foliage=path=>new T.MeshStandardMaterial({map:map(path),side:T.DoubleSide,alphaTest:.45,roughness:.86})
  const leaf=foliage('leaves.webp'),fern=foliage('fern.webp')
  const fernRange={value:135},bedsInView=[],wood=[]
  fern.onBeforeCompile=shader=>{
    shader.uniforms.fernRange=fernRange
    shader.vertexShader='uniform float fernRange;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float rangeToRoot=distance(cameraPosition,instanceMatrix[3].xyz);
      transformed*=1.-smoothstep(fernRange-50.,fernRange,rangeToRoot);
    `)
  }
  leaf.alphaTest=.315
  leaf.alphaToCoverage=fern.alphaToCoverage=!low
  leaf.map.anisotropy=4
  // Use the same wind phase for the canopy and its projected shadows.
  const leafDepth=new T.MeshDepthMaterial({
    depthPacking:T.RGBADepthPacking,map:leaf.map,alphaTest:leaf.alphaTest,side:T.DoubleSide
  })
  leafDepth.onBeforeCompile=shader=>{
    shader.uniforms.groveTime=wind
    shader.vertexShader='uniform float groveTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      float phase=dot(origin.xz,vec2(.69,.42))+groveTime*1.74;
      float gust=sin(phase)+.36*sin(phase*2.4+origin.y);
      float flex=uv.y*(.024+.043*smoothstep(2.,8.,origin.y));
      transformed.z+=flex*gust;
      transformed.x+=flex*.45*sin(phase+uv.x*4.);
    `)
  }
  leaf.onBeforeCompile=(shader,renderer)=>{
    leafDepth.onBeforeCompile(shader,renderer)
    // A bough is one flat card. Shaded by its own facing, a crown breaks up
    // into light and dark plates. Lean every card towards the sky, so the
    // crown takes the light as one mass and its shadows give it depth.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 skyward=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      if(dot(normal,skyward)<0.)normal=-normal;
      normal=normalize(mix(normal,skyward,.64));
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Facing up, the leaves would mirror the pale sky and turn grey.
      reflectedLight.indirectSpecular*=.25;
      reflectedLight.directSpecular*=.6;
    `)
    crownLight(shader)
    if(low)return
    // Thin leaves pass some of the light hitting the far side. Use
    // the incident light after shadowing, so a trunk still cuts the
    // sunlight and the wind and depth passes keep a common silhouette.
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',`
      #include <lights_physical_pars_fragment>
      void lightLeaf(const in IncidentLight light, const in vec3 point,
        const in vec3 n, const in vec3 viewDir, const in vec3 coatNormal,
        const in PhysicalMaterial surface, inout ReflectedLight result){
        RE_Direct_Physical(light,point,n,viewDir,coatNormal,surface,result);
        float back=max(0.,-dot(n,light.direction));
        float forwardScatter=max(0.,-dot(viewDir,light.direction));
        float transmitted=back*(.32+.46*forwardScatter*forwardScatter);
        result.directDiffuse+=light.color*transmitted*BRDF_Lambert(
          surface.diffuseColor*vec3(1.,.92,.48));
      }
      #undef RE_Direct
      #define RE_Direct lightLeaf
    `)
  }
  const trunk=new T.CylinderGeometry(.38,1,1,12,10)
  const pos=trunk.attributes.position
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i)+.5
    const r=1+.64*Math.exp(-h*23)+.08*Math.sin(7*Math.atan2(pos.getX(i),pos.getZ(i)))
    pos.setX(i,pos.getX(i)*r+.18*Math.sin(h*7))
    pos.setZ(i,pos.getZ(i)*r)
  }
  trunk.computeVertexNormals()
  // Sample the original rings so the distant bark keeps the same bend,
  // UVs and root flare. Keep both caps for overhead views.
  const distant=trunk.clone(),barkIndices=[],rings=[0,3,6,9,10]
  for(let i=1;i<rings.length;i++)for(let j=0;j<12;j+=2){
    const a=13*rings[i-1]+j,b=13*rings[i]+j
    barkIndices.push(a,b,a+2,b,b+2,a+2)
  }
  barkIndices.push(...trunk.index.array.slice(12*10*6))
  distant.clearGroups()
  distant.setIndex(barkIndices)
  const card=new T.PlaneGeometry(1,1)
  const plants=(await islandAsset(new GLTFLoader(),'/island/fern.gltf')).scene.children
  const batches=new Map(),dummy=new T.Object3D()
  let origin=null,decor=false,metric=false
  function treeOrigin(x,z,y){
    const start=Math.hypot(x+12,z-20)<9
    const dx=start?-66:x*(scale-1),dz=start?110:z*(scale-1)
    origin={skip:corridor(x+dx,z+dz),dx,dz,dy:earth(x+dx,z+dz)-y}
  }
  function treeBlock(x,z,w){
    if(!origin.skip)blocks.push({x,z,w,d:w,tree:origin})
  }
  function add(g,m,x,y,z,w,h,d,ax,ay,az,tint){
    if(!metric&&(m===moss||m===fern)&&(trail(x,z)<.83||nearPlanks(x,z)))return
    if(!metric){
      if(decor)[x,z]=shift(region(x,z),x,z)
      else if(origin&&(m===leaf||m===bark)){
        if(origin.skip)return
        x+=origin.dx;y+=origin.dy;z+=origin.dz
      }else{
        const base=height(x,z)
        if(Math.hypot(x+12,z-20)<8){x-=66;z+=110}
        else{x*=scale;z*=scale}
        if(corridor(x,z)||Math.hypot(x-130,z+221)<86)return
        y+=earth(x,z)-base
      }
    }
    dummy.position.set(x,y,z);dummy.rotation.set(ax,ay,az,'YXZ')
    dummy.scale.set(w,h,d);dummy.updateMatrix()
    if(!batches.has(g))batches.set(g,{m,items:[]})
    batches.get(g).items.push([dummy.matrix.clone(),new T.Color(tint)])
  }
  const turn=()=>random()*Math.PI*2
  const rock=new T.IcosahedronGeometry(1,2)
  const points=rock.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
    const scale=1+.12*Math.sin(6*x+2*z)*Math.cos(4*y+z)+.07*Math.sin(8*z)
    points.setXYZ(i,x*scale,y*scale,z*scale)
  }
  rock.computeVertexNormals()
  const moss=new T.MeshStandardMaterial({map:map('mossy_rock_Diffuse.webp'),normalMap:map('mossy_rock_nor_gl.webp',true),roughness:.96})
  // In the root frame +X points into the soil. Drop away from the
  // trunk quickly and carry a narrow, winding ridge out to the tip.
  const roots=new T.CylinderGeometry(.04,.2,1,7,low?2:5)
  const rootPos=roots.attributes.position
  for(let i=0;i<rootPos.count;i++){
    const u=rootPos.getY(i)+.5
    const bow=Math.sin(Math.PI*u)
    rootPos.setX(i,rootPos.getX(i)*(1+.25*bow)+.058*bow)
    rootPos.setZ(i,rootPos.getZ(i)*(.74+.26*u)+.051*Math.sin(2*Math.PI*u))
  }
  roots.computeVertexNormals()
  function rooted(x,y,z,w,h,angle,lean,tint){
    // Trace the downhill edge of the flare, including the shift from
    // leaning about the centre of a tall trunk.
    treeOrigin(x,z,y)
    if(origin.skip)return
    // Sample metre offsets around the transplanted tree. The trunk
    // and roots share a translation, including its vertical offset.
    const soil=(px,pz)=>earth(px+origin.dx,pz+origin.dz)-origin.dy
    let base=y-.29
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5,r=1.64*w+.52*h*lean
      base=Math.min(base,soil(x+r*Math.cos(a),z-r*Math.sin(a))-.19)
    }
    const crown=y+h-.27
    add(trunk,bark,x,(base+crown)*.5,z,w,crown-base,w,0,angle,lean,tint)
    const start=y+w*.93
    const localY=(start-(base+crown)*.5)/Math.cos(lean)
    const bend=.18*w*Math.sin(7*(.5+localY/(crown-base)))
    const shift=bend*Math.cos(lean)-localY*Math.sin(lean)
    const heelX=x+shift*Math.cos(angle),heelZ=z-shift*Math.sin(angle)
    const count=w>.25?6:4
    for(let j=0;j<count;j++){
      const a=angle+j*2*Math.PI/count+.19*Math.sin(3*j+z)
      const r=w*(2.6+.65*Math.cos(j*4+x)),dx=r*Math.cos(a),dz=-r*Math.sin(a)
      if(trail(heelX+dx,heelZ+dz)<.86)continue
      const end=soil(heelX+dx,heelZ+dz)-.105
      const drop=start-end
      if(drop<.09)continue
      add(roots,bark,heelX+dx*.5,(start+end)*.5,heelZ+dz*.5,3.2*w,Math.hypot(drop,r),3.2*w,
        0,a,-Math.atan2(r,-drop),0x806b52)
    }
  }
  const fallen=[]
  for(const [x,z] of [[-15.6,17.8],[-16.3,20.8],[-17.8,22],[-12.8,14],[-8.1,18.3],[-20,17.5],[-19,24]]){
    fallen.push([x,z])
  }
  for(let i=0;i<85;i++){
    const a=i*2.4,r=4+Math.sqrt(random())*16,x=-12+r*Math.sin(a),z=20+r*Math.cos(a)
    if(trail(x,z)<1.07||gallery(x,z)!=null||Math.hypot(x,z)>37||Math.hypot(x,z)<12||Math.abs(x+12)<2.4&&Math.abs(z-20)<7)continue
    if(blocks.some(b=>Math.abs(x-b.x)<b.w+1.4&&Math.abs(z-b.z)<b.d+1.4))continue
    const y=height(x,z),h=7+random()*9,w=.19+random()*.33
    rooted(x,y,z,w,h,turn(),.035,0xa49b85)
    treeBlock(x,z,w)
    if(i%3===0)fallen.push([x+.5,z-.5])
    for(let j=0;j<6;j++){
      const angle=turn(),dx=Math.cos(angle),dz=-Math.sin(angle),level=y+h*(.48+j*.075)
      add(trunk,bark,x+dx,level,z+dz,.12,3,.12,0,angle,-.92,0x887866)
      for(let k=0;k<(low?6:12);k++){
        const size=1.15+random()*1.75
        add(card,leaf,x+dx*2+random()*3-1.5,level+random()*2,z+dz*2+random()*3-1.5,size,size,1,random()*1.7,turn(),turn(),j%2?0x9cbb80:0xb8cf92)
      }
    }
    for(let j=0;j<(low?2:5);j++){
      const px=x+random()*3-1.5,pz=z+random()*3-1.5,s=.6+random()*1.3
      if(gallery(px,pz)!=null)continue
      add(plants[j%plants.length].geometry,fern,px,height(px,pz)-.04,pz,s,s,s,0,turn(),0,0x91ae6b)
    }
  }
  for(const [x,z] of fallen){
    for(let j=0;j<6;j++){
      const a=turn(),r=j?.4+random():0,s=j?.13+random()*.3:.72
      const px=x+r*Math.sin(a),pz=z+r*Math.cos(a)
      if(gallery(px,pz)!=null)continue
      add(rock,moss,px,height(px,pz)-s*.19,pz,s*1.5,s,s*.88,.22,a,.19,0xaaa78e)
      add(plants[j%4].geometry,fern,px+.33,height(px+.33,pz),pz,1.3,1.6,1.3,0,a,0,0xb0c68e)
    }
  }
  // Layer low growth between the tree trunks at the clearing edge.
  for(let i=0;i<(low?48:96);i++){
    const a=turn(),r=6+random()*6
    const x=-12+Math.sin(a)*r,z=20+Math.cos(a)*r
    if(gallery(x,z)!=null)continue
    const scale=1.15+random()*1.55
    add(plants[2+i%2].geometry,fern,x,height(x,z)-.06,z,scale,scale*1.4,scale,0,a,0,0x859851)
  }
  // Riverbank undergrowth and the eastern canopy use the same batches as
  // the clearing. Leave the landing, bridge and training yard unobstructed.
  for(let i=0;i<(low?85:162);i++){
    const x=-16+random()*56,z=riverZ(x)+(i%2?-1:1)*(1.45+random()*1.76)
    if(trail(x,z)<1.4||Math.abs(x+12)<4.98&&Math.abs(z-fallsBridgeZ)<1.4||Math.abs(x-13)<2.3||Math.hypot(x,z)>43)continue
    const y=height(x,z),size=.55+random()*1.1
    add(plants[2+i%2].geometry,fern,x,y-.05,z,size,size*1.45,size,0,turn(),0,0x8bac69)
    if(i%3===0)add(rock,moss,x,y-.09,z,size*.43,size*.22,size*.34,.3,turn(),.25,0xb2b794)
  }
  for(let i=0;i<58;i++){
    const x=27+random()*14,z=-25+random()*17
    if(trail(x,z)<1.27||Math.hypot(x,z)>43||bank(x,z)<2||Math.abs(x-34)<2.2&&z> -17)continue
    if(blocks.some(b=>Math.abs(b.x-x)<b.w+1.12&&Math.abs(b.z-z)<b.d+1.12))continue
    const y=height(x,z),h=6+random()*7,w=.17+.25*random()
    rooted(x,y,z,w,h,turn(),.037,0x8f8768)
    treeBlock(x,z,w)
    for(let j=0;j<5;j++){
      const a=turn(),dx=Math.cos(a),dz=-Math.sin(a),cy=y+h*(.55+.085*j)
      add(trunk,bark,x+dx,cy,z+dz,.12,3,.12,0,a,-.98,0x847d64)
      for(let k=0;k<(low?5:9);k++){
        const size=1.6+random()*2
        add(card,leaf,x+2*dx+random()*2-1,cy+random()*2,z+2*dz+random()*2-1,size,size,1,random()*1.6,turn(),turn(),j%2?0x9fce96:0xa5c267)
      }
      const px=x+dx*1.2,pz=z+dz*1.2
      add(plants[2+j%2].geometry,fern,px,height(px,pz)-.025,pz,2.1,2.75,2.1,0,a,0,0x81a96c)
    }
  }
  decor=true
  // Climbing foliage, flowering borders and terraced crops.
  for(const [i,x] of beds.entries()){
    for(let j=0;j<13;j++){
      const z=-3.62+j*.43,y=height(x,z)
      add(plants[2+i%2].geometry,fern,x,y+.24,z,1.19,2.16+.82*random(),1,0,turn(),0,i%2?0xafcc82:0x81bf81)
    }
  }
  // Retire the fifth row without shifting the seeded canopy layout.
  for(let i=0;i<26;i++)random()
  const bud=new T.IcosahedronGeometry(1,0)
  const bloom=new T.MeshStandardMaterial({roughness:.85})
  for(const [cx,cz,len,y] of [[-36,-4.91,6,3.36],[-33.5,11.91,9,3.06],[-24,26.82,14,3.17],[-14.5,3.52,6,6.39],[14.5,3.52,6,6.39]]){
    for(let j=0;j<len*3;j++){
      const x=cx+random()*len-len*.5
      const offset=cz===11.91?2.5:0
      const shop=cx+offset+5*Math.round((x-cx-offset)/5)
      const h=groundLevel(cz>10?shop:cx,cz>10?Math.round(cz-1.86):cz>0?0:-7)+y
      if(cz===3.52&&Math.abs(x-cx)<2.39)continue
      if(cz>10&&Math.abs(x-shop)<2.09)continue
      const drop=.19+random()**3*1.18
      for(let k=0;k<3;k++){
        const z=cz+.21*random(),py=h-drop*k*.43
        if(cz!==-4.91||Math.abs(x+36)>1.75)add(card,leaf,x,py,z,.72,.74,1,-.26,.52*random(),turn(),0x86a751)
        if((cz!==-4.91||Math.abs(x+36)>1.75)&&j%3===0)add(bud,bloom,x+.095*Math.sin(k*9),py,z+.17,.093,.114,.11,0,turn(),0,j%2?0xd53f45:0xff9972)
      }
    }
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    for(let j=0;j<12;j++){
      const r=10+random()*1.42,x=Math.sin(a)*r+Math.sin(j*3.7),z=Math.cos(a)*r+Math.cos(j*3.7)
      const size=.55+random()
      add(plants[j%2+2].geometry,fern,x,height(x,z)-.03,z,size,size*1.55,size,0,turn(),0,0x95ac67)
    }
  }
  decor=false
  // Fill gaps below the tall canopy with a mid-storey along the
  // clearing. Keep the exits open to the beach and courtyard.
  for(let i=0;i<48;i++){
    const a=i*2.4,r=6.5+random()*4,x=-12+Math.sin(a)*r,z=20+Math.cos(a)*r
    if(trail(x,z)<1.07||gallery(x,z)!=null||Math.abs(x+12)<2.35||blocks.some(b=>Math.abs(b.x-x)<b.w+.67&&Math.abs(b.z-z)<b.d+.67))continue
    const y=height(x,z),h=2.7+random()*3.6
    treeOrigin(x,z,y)
    add(trunk,bark,x,y+h*.46,z,.092,h,.092,0,a,.073,0x827864)
    treeBlock(x,z,.095)
    for(let j=0;j<8;j++){
      const b=j*2.4+a,s=1.41+random()*.63
      add(card,leaf,x+Math.sin(b)*.62,y+h*(.28+.091*j),z+Math.cos(b)*.62,s,s,1,random(),b,turn(),0x708749)
    }
    add(plants[3].geometry,fern,x,y-.04,z,2.2,3.16,2.2,0,a,0,0x768e55)
  }
  treeOrigin(-12,20,height(-12,20))
  // A broken overhead canopy casts individual patches of light.
  for(let i=0;i<110;i++){
    const x=-16+random()*6,z=14+random()*7
    add(card,leaf,x,6+random()*2,z,1.6,1.6,1,1.38,turn(),turn(),0x81935b)
  }
  // Plants grow in pockets beside the worn edge, leaving the tread
  // clear. Shared centres keep the largest clumps on both detail levels.
  let seed=17391
  const scatter=()=> (seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<2200;i++){
    const x=scatter()*80-40,z=scatter()*72-36
    if(trail(x,z)<1.13||trail(x,z)>1.74||Math.hypot(x,z)>40||bank(x,z)<1.58)continue
    if(Math.hypot(x-20,z+34)<10||gallery(x,z)!=null||Math.hypot(x,z)<12)continue
    if(x>26&&x<40&&z>10&&z<25||x>10&&z>29||x< -15&&z< -11)continue
    if(blocks.some(b=>Math.abs(x-b.x)<b.w+.48&&Math.abs(z-b.z)<b.d+.48))continue
    const size=.53+.74*scatter(),a=scatter()*6.28
    for(let j=0;j<(low?2:4);j++){
      const px=x+.21*j*Math.cos(a+j),pz=z+.21*j*Math.sin(a+j)
      const scale=size*(1-.14*j)
      add(plants[2+(i+j)%2].geometry,fern,px,height(px,pz)-.027,pz,scale,scale*1.36,scale,0,a+j*2.4,0,j%2?0x8a9942:0x649154)
    }
    if(i%3===0)add(rock,moss,x,height(x,z)-.03,z,size*.23,size*.19,size*.31,.13,a,.28,0x968568)
  }
  // Frame the clearings with forked younger growth beneath the crowns.
  // A separate seed keeps the paths and existing trunk layout stable.
  for(const [cx,cz] of [[-12,20],[34,-15]]){
    for(let i=0;i<56;i++){
      const a=i*2.4,r=4.95+scatter()*5.25
      const x=cx+r*Math.sin(a),z=cz+r*Math.cos(a)
      if(Math.hypot(x,z)>42||bank(x,z)<2.1||gallery(x,z)!=null||trail(x,z)<1.39)continue
      if(cx<0&&Math.abs(x+12)<2.65||cx>0&&Math.abs(x-34)<1.83)continue
      if(blocks.some(b=>Math.abs(b.x-x)<b.w+.78&&Math.abs(b.z-z)<b.d+.78))continue
      const y=height(x,z),h=3.55+scatter()*4.18,w=.11+.123*scatter()
      rooted(x,y,z,w,h,a,.022,0x786958)
      treeBlock(x,z,w)
      for(let j=0;j<4;j++){
        const angle=a+j*2.4,len=1.26+scatter()*1.02
        const dx=Math.cos(angle)*len*.81,dz=-Math.sin(angle)*len*.81
        const base=y+h*(.27+j*.137)
        add(trunk,bark,x+dx*.5,base+len*.295,z+dz*.5,.064,len,.064,0,angle,-.945,0x635742)
        for(let k=0;k<6;k++){
          const b=k*2.4,s=1.45+.55*Math.cos(i+k)
          if(low&&k%2)continue
          add(card,leaf,x+dx+.54*Math.sin(b),base+len*.59+Math.sin(k)*.67,z+dz+.54*Math.cos(b),
            s,s,1,.5+.51*Math.cos(k),angle+b,k, j%2?0x637845:0x778c59)
        }
      }
      for(let j=0;j<3;j++){
        const b=a+j*2.1
        add(plants[2+j%2].geometry,fern,x+.37*Math.cos(b),y-.036,z+.37*Math.sin(b),1.7,2.42,1.7,0,b,0,0x91a451)
      }
    }
  }
  // The river cuts through three fingers of woodland. Keep sight lines
  // from the bridges down the channel and leave the road shoulders open.
  const groves=[[-7,-29,5,4],[-4,-16,5,3],[5,-22,6,4],[6,-10,4,2],[21,-18,4,3],[25,-11,3,3]]
  for(const [cx,cz,rx,rz] of groves){
    for(let i=0;i<19;i++){
      const a=i*2.4,r=Math.sqrt(scatter()),x=cx+rx*r*Math.cos(a),z=cz+rz*r*Math.sin(a)
      if(nearPlanks(x,z)||trail(x,z)<1.47||bank(x,z)<2.47||Math.hypot(x,z)<12)continue
      const road=Math.hypot(x,z)-20-1.2*Math.sin(4*Math.atan2(z,x))
      if(Math.abs(road)<1.96||Math.abs(z+20)<1.85&&x>0&&x<14||Math.abs(z+9)<2&&x>18)continue
      if(blocks.some(b=>Math.abs(x-b.x)<b.w+1.39&&Math.abs(z-b.z)<b.d+1.39))continue
      const y=height(x,z),w=.12+scatter()*.19,h=4.4+scatter()*6.1
      rooted(x,y,z,w,h,a,.028,0x907e65)
      treeBlock(x,z,w)
      for(let j=0;j<5;j++){
        const b=a+j*2.4,l=(1.28+scatter()*1.28)*(1-j*.084)
        const dx=l*.84*Math.cos(b),dz=-l*.84*Math.sin(b),cy=y+h*(.45+j*.102)
        add(trunk,bark,x+dx*.5,cy+l*.27,z+dz*.5,w*.41,l,w*.41,0,b,-1,0x705840)
        for(let k=0;k<7;k++){
          const c=k*2.4,s=1.54+scatter()*.92
          if(low&&k%2)continue
          add(card,leaf,x+dx+.82*Math.sin(c),cy+l*.57+.61*Math.cos(k),z+dz+.82*Math.cos(c),
            s,s,1,.81+.63*Math.sin(k),c+b,c,j<2?0x658050:0xadc477)
        }
      }
      for(let j=0;j<6;j++){
        const b=a+2.4*j,px=x+.91*Math.cos(b),pz=z+.91*Math.sin(b),s=.82+scatter()
        const base=height(px,pz)
        if(j%3===0)add(rock,moss,px,base-.14,pz,.39,.34,.27,.12,b,.22,0x9e937b)
        add(plants[2+j%2].geometry,fern,px,base-.046,pz,s,s*1.43,s,0,b,0,0x8fba63)
      }
    }
  }
  // Broken mossy ledges at the river mouth. Keep the deck and its
  // approaches clear while softening the exposed triangulated bank.
  for(let i=0;i<98;i++){
    const x=36.6+6.35*scatter(),z=riverZ(x)+(i%2?1:-1)*(.85+2.35*scatter())
    const y=groundLevel(x,z)
    if(y<-.08||trail(x,z)<1.35)continue
    const steep=Math.max(Math.abs(groundLevel(x,z-.32)-groundLevel(x,z+.32)),
      Math.abs(groundLevel(x-.32,z)-groundLevel(x+.32,z)))
    if(steep<.23)continue
    const r=.17+.36*scatter()
    add(rock,moss,x,y-.15,z,r*1.35,r,r*.95,.28,i*2.4,.31,0x968e79)
    if(i%3===0)add(plants[2].geometry,fern,x,y-.08,z,1.17,1.92,1.17,0,i,0,0xacc37d)
  }
  // Low banks of salt-tolerant shrubs follow the sheltered shoulders
  // of the island. Grow outward from a woody centre over uneven sand.
  // Fold each blade along its midrib. All the leaves meet below the
  // soil, even on a steep bank viewed from the opposite shore.
  const rosette=new T.BufferGeometry(),xyz=[],tints=[],indices=[],outline=[],shrubs=[]
  const wax=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.56})
  const bladeUV=[]
  const jointCount=low?4:7
  for(let i=0;i<(low?8:13);i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    const young=(i%5)/4,extent=.89-.59*young+.083*Math.sin(i*8)
    const rise=.25+.59*young+.105*Math.cos(i*3)
    const first=xyz.length/3
    // Keep the tip, shoulders and base of every distant blade.
    const inner=first+3*Math.round(jointCount/3),outer=first+3*Math.round(2*jointCount/3)
    outline.push(first+1,inner+2,inner,inner,inner+2,outer,
      outer,inner+2,outer+2,outer,outer+2,first+jointCount*3+1)
    for(let j=0;j<=jointCount;j++){
      const u=j/jointCount,middle=Math.sin(u*Math.PI)
      const dry=1-young
      const y=rise*u+.28*middle*(1-.42*young)-.136*dry*u**4
      const r=extent*u*(.63+.37*u)
      const twist=.39*Math.sin(i*3.67)*u+.27*dry*u*u
      for(let k=-1;k<=1;k++){
        const width=.002+.12*Math.pow(middle,.83)*(.81+.24*young)
        const off=width*k*Math.cos(twist)+.044*u*Math.cos(a+u*3.)
        const fold=width*(Math.abs(k)*.29+k*Math.sin(twist))
        xyz.push(c*r-s*off,y+fold,s*r+c*off)
        bladeUV.push(k,u,dry)
        const light=.22+.62*u+.19*middle
        tints.push(light*(.89+.15*dry),light*(.97-.16*dry),light*(.87+.28*young))
        if(j&&k<1){
          const v=first+j*3+k+1
          indices.push(v-3,v-2,v,v,v-2,v+1)
        }
      }
    }
  }
  rosette.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  rosette.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  rosette.setAttribute('bladeUV',new T.Float32BufferAttribute(bladeUV,3))
  rosette.setIndex(indices)
  rosette.computeVertexNormals()
  const farRosette=new T.BufferGeometry()
  for(const [name,attr] of Object.entries(rosette.attributes))farRosette.setAttribute(name,attr)
  farRosette.setIndex(outline)
  const waxDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  wax.onBeforeCompile=waxDepth.onBeforeCompile=shader=>{
    shader.uniforms.breeze=wind
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=breeze*1.87+dot(instanceMatrix[3].xz,vec2(.59,.67));
      transformed.x+=.058*position.y*position.y*sin(phase+position.z*3.);
    `)
  }
  // Trailing vines share the wind and shadow pass but have no midrib.
  const succulent=wax.clone()
  succulent.onBeforeCompile=shader=>{
    wax.onBeforeCompile(shader)
    shader.vertexShader='attribute vec3 bladeUV;varying vec4 leafSite;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float gust=breeze*1.87+dot(instanceMatrix[3].xz,vec2(.59,.67))+position.z*3.;
        objectNormal.yz-=objectNormal.x*vec2(.116*position.y*sin(gust),.174*position.y*position.y*cos(gust));
        leafSite=vec4(bladeUV,dot(instanceMatrix[3].xz,vec2(.53,.73)));
      `)
    shader.fragmentShader='varying vec4 leafSite;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // A pale midrib branches toward the margins. Fade out fine
        // fibres as the whole leaf approaches a few pixels in width.
        float bladeX=abs(leafSite.x),bladeY=leafSite.y;
        float resolvedLeaf=1.-smoothstep(.064,.44,fwidth(leafSite.x));
        float strand=bladeY*13.-bladeX*(1.46-.61*bladeY)+.08*sin(17.*bladeY+leafSite.w);
        float fibres=1.-smoothstep(.02,.13+min(.31,fwidth(strand)),abs(fract(strand+.5)-.5));
        fibres*=1.-smoothstep(.17,.57,fwidth(strand));
        float vein=(1.-smoothstep(.018,.093,bladeX))*(1.-smoothstep(.62,1.,bladeY));
        float rim=smoothstep(.79,.99,bladeX);
        float fleck=.5+.5*sin(leafSite.w+bladeY*28.+leafSite.x*5.);
        float weathered=leafSite.z*smoothstep(.67,1.,bladeY+.07*fleck+.11*rim);
        diffuseColor.rgb*=1.+resolvedLeaf*(.21*fibres+.46*vein+.16*rim);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.151,.041),.75*weathered);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.47+.25*weathered+.09*rim-.11*vein*resolvedLeaf,.33,.84);
      `)
  }
  const borders=[
    [-41,-4,1.6,8.7],[-39.7,8,2.1,6],[-30,5,2.8,4.7],
    [-27,-3,3.1,6.5],[-28,-21,3.4,6],[-23,-31,4.3,3],
    [-9,-34,4,4],[-3,-39,6.8,3.1],[-33,21,3.5,4.1],
    [-6,37,5,3.8],[6,36,3.6,5],[8,23,3.1,4.8],
    [23,26,3,5.3],[24,16,3.2,5.1],[37,8,4.1,4.3],
    [31,1,5,4.5],[29,-6,3.2,3.3],[33,-24,4.8,3.1]
  ]
  for(const [cx,cz,rx,rz] of borders){
    for(let i=0;i<31;i++){
      const a=i*2.4,r=Math.sqrt(scatter())
      const x=cx+rx*r*Math.cos(a),z=cz+rz*r*Math.sin(a)
      if(trail(x,z)<1.09||bank(x,z)<2.1||nearPlanks(x,z)||gallery(x,z)!=null)continue
      const shore=Math.hypot(x,z)
      const road=shore-20-1.2*Math.sin(Math.atan2(z,x)*4)
      if(shore>44||Math.abs(road)<1.85||Math.abs(x-16)<2.5&&z>25)continue
      if(z>8&&z<26&&x>26&&x<36||x< -31&&x> -40&&z> -10&&z<4)continue
      if(Math.abs(x+16)<4.3&&z>37||Math.abs(x+24)<7.5&&z>22&&z<31)continue
      if(blocks.some(b=>Math.abs(b.x-x)<b.w+.53&&Math.abs(b.z-z)<b.d+.53))continue
      const y=groundLevel(x,z)
      if(y<.32||y>3.6)continue
      const size=.42+.36*(1-r)+.41*scatter()
      const tone=i%3===0?0x94a649:i%3===1?0x6a953b:0x50743b
      if(i%3===0){
        add(rock,moss,x,y-size*.18,z,size*.56,size*.42,size*.63,.17,a,.31,0x9a9574)
      }
      add(rosette,wax,x,y-.062,z,size,size*.9,size,0,a,0,tone)
      for(let j=0;j<3;j++){
        const b=j*2.4+a,spread=size*(.52+.21*j)
        const px=x+Math.cos(b)*spread,pz=z+Math.sin(b)*spread
        const floor=groundLevel(px,pz)
        if(Math.abs(floor-y)>.36||floor<.21||trail(px,pz)<.84)continue
        const h=size*(.67-.12*j)
        if(j===1)add(plants[2+i%2].geometry,fern,px,floor-.07,pz,size*1.37,size*2.1,size*1.37,0,b,0,0x98b462)
        else add(rosette,wax,px,floor-.04,pz,h,h,h,0,b,0,tone)
      }
    }
  }
  // Root the hanging plants on the exposed surface of the falls,
  // including the overhangs that don't exist in the height field.
  metric=true
  const cliffs=scene.children.filter(o=>o.userData.fallsRock)
  const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-.31,-1).normalize(),0,52)
  const runner=new T.BufferGeometry(),vertices=[],colors=[]
  function triangle(a,b,c,tint){
    for(const v of [a,b,c]){
      vertices.push(...v)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  const stem=new T.Color(0x596b31)
  for(let i=0;i<16;i++){
    const a=i*.76
    let start=[0,0,0]
    const end=[.043*Math.sin(a),-.084*(i+1),.28*(1-Math.exp(-a))]
    if(i)start=[.043*Math.sin(a-.76),-.084*i,.28*(1-Math.exp(.76-a))]
    const offset=([x,y,z])=>[x+.014,y,z]
    triangle(start,offset(start),end,stem)
    triangle(offset(start),offset(end),end,stem)
    const size=.145-.004*i+.027*Math.cos(5*i)
    const dx=(i%2?-1:1)*size,dz=size*(.52+.41*Math.sin(4*i))
    const [x,y,z]=end
    const tip=[x+dx,y-size,z+dz],mid=[x+dx*.5,y-size*.5,z+dz*.5+.029]
    const upper=[x+dx*.77,y+size*.12,z+dz*.32],lower=[x+dx*.03,y-size*.89,z+dz*.37]
    const tint=new T.Color(i%3?0xa3ba59:0x739945)
    triangle(end,upper,mid,tint)
    triangle(upper,tip,mid,tint)
    tint.multiplyScalar(.67)
    triangle(tip,lower,mid,tint)
    triangle(lower,end,mid,tint)
  }
  runner.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  runner.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  runner.computeVertexNormals()
  for(let i=0;i<86;i++){
    const x=-23.7+15.4*((i*.618034)%1)
    const y=1.72+(6.31-.42*Math.abs(x+16))*((i*.373)%1)
    if(Math.abs(x+16)<2.81&&y<6.47||low&&i%3===0)continue
    probe.ray.origin.set(x*scale,y*4+1.11,-213)
    const hit=probe.intersectObjects(cliffs,false)[0]
    if(!hit||hit.point.y<.82)continue
    const {y:h,z}=hit.point
    const size=.33+.54*Math.sin(i*3.32)**2
    const fan=size*(.53+.5*Math.cos(i*43)**2)
    const tint=i%4===0?0x94b562:i%3?0x518361:0x6a9541
    add(rosette,wax,x*scale,h-.06,z-.076,fan,fan,fan,.56+.42*Math.cos(i),.51*Math.sin(i),.43*Math.sin(i*3),tint)
    for(let j=0;j<3;j++){
      const length=size*(1+.59*Math.cos(i+j*4))
      add(runner,wax,x*scale+.105*(j-1),h,z-.063,size,length,size,0,.23*(j-1),.13*Math.sin(i+j),0xf2ffbc)
    }
  }
  metric=false;decor=true
  // Bougainvillea climbs the old pergola in broken clusters. Follow the
  // surviving beams, leaving the banners and gallery views unobstructed.
  for(const i of [0,1,4,5,7]){
    const b=(i+.5)*Math.PI/4,s=Math.sin(b),c=Math.cos(b)
    for(let j=0;j<(low?14:24);j++){
      const offset=j*2.4+i
      const u=(j%3?1:-1)*(2.12+.94*Math.sin(offset))
      const r=9.17+.68*Math.cos(offset*3.74)
      const x=s*r+c*u,z=c*r-s*u
      const size=.47+.37*Math.sin(j*17+i)**2
      add(card,leaf,x,6.61,z,size*1.72,size*1.39,1,1.32,b,offset,0x6a933e)
      if(j%2===0){
        const side=r<9.17?-1:1
        const px=s*(9.24+.91*side)+c*u,pz=c*(9.24+.91*side)-s*u
        add(runner,wax,px,6.63,pz,.89,.51+.73*Math.sin(j*36)**2,.87,0,b+(side<0?Math.PI:0),.14*Math.sin(j),0xc2e598)
      }
      if(j%4!==0)for(let k=0;k<4;k++){
        const angle=offset+k*1.62
        add(bud,bloom,x+.143*Math.sin(angle),6.74+.074*Math.sin(k*2),z+.115*Math.cos(angle),
          .116,.12,.107,k,angle,i,k%2?0xcd3b50:0x9c254a)
      }
    }
  }
  // Break the open ground into groves, with longer sight lines along
  // the district roads. Group the crowns with their own trunk.
  metric=true
  // Two windbreak rows above the western beach. Keep a cross lane
  // between each pair of plots and room to walk under the branches.
  for(let row=0;row<2;row++)for(let j=0;j<12;j++){
    const phase=j*2.39+row*9
    const x=-263.2-row*5.7+.39*Math.cos(phase)
    const z=6-j*4.5-2*Math.floor(j/3)+row*.72
    const y=earth(x,z)
    if(y<.45||trail(x/scale,z/scale)<.48)continue
    const h=3.92+.64*Math.cos(phase*3)+.58*row
    add(trunk,bark,x,y+h*.5-.24,z,.24,h+.53,.24,0,phase,.03,0x92745a)
    blocks.push({x,z,w:.26,d:.26,metric:true})
    for(let k=0;k<5;k++){
      const a=phase+k*1.257,dx=Math.sin(a),dz=Math.cos(a)
      const top=y+h+.37*Math.sin(k*4+phase)
      add(trunk,bark,x+.66*dx,top-.63,z+.66*dz,.093,1.96,.093,0,a-1.571,-.82,0x92745a)
      for(let n=0;n<(low?2:4);n++){
        const r=n===3?.24:1.26
        add(card,leaf,x+r*dx,top+n*.17,z+r*dz,2.68,2.22,1,.46+n*.33,a+n,phase+n,
          n%2?0xa9bf58:0x708840)
      }
      for(let f=0;f<(low?1:3);f++){
        const r=1.28+f*.23
        add(bud,bloom,x+r*dx,top-.49+.27*Math.sin(a+f*3),z+r*dz,.109,.114,.109,0,a,0,
          f===0?0xe67016:0xffb232)
      }
      const px=x+dx*.83,pz=z+dz*.83
      add(rosette,wax,px,earth(px,pz)-.055,pz,.97,.85,.97,0,a,0,0x91a449)
    }
  }
  for(let i=0;i<250;i++){
    const angle=i*2.4,r=42+220*Math.sqrt(scatter())
    const cx=Math.sin(angle)*r,cz=Math.cos(angle)*r
    for(let j=0;j<(low?5:9);j++){
      const a=j*2.4+i,d=scatter()*18
      const x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d
      if(corridor(x,z)||Math.hypot(x-130,z+221)<91||trail(x/scale,z/scale)<.88)continue
      if(Math.abs(Math.hypot(x,z)/scale-20-1.2*Math.sin(Math.atan2(z,x)*4))<1.45)continue
      if(Math.abs(x-104)<7&&z>85||Math.abs(x+78)<12&&Math.abs(z-130)<13)continue
      if(Math.hypot(x-195,z-120)<19||Math.hypot(x+136,z+118)<20||
         Math.hypot(x-136,z+26)<15||Math.hypot(x+234,z+20)<17)continue
      const y=earth(x,z)
      if(y<.73)continue
      const h=5+scatter()*12,w=.138+.24*scatter()
      add(trunk,bark,x,y+h*.5-.42,z,w,h+1,w,0,a,.018,0x9f9477)
      blocks.push({x,z,w,d:w,metric:true})
      for(let k=0;k<(low?6:11);k++){
        const u=2.4*k+a
        const size=3.61+scatter()*2.43
        add(card,leaf,x+Math.sin(u)*1.73,y+h*(.64+.047*(k%9)),z+Math.cos(u)*1.73,size,size,1,
          .4+scatter()*1.18,u,a,k%2?0x829955:0xa1c273)
      }
      for(let k=0;k<4;k++){
        const px=x+2*Math.sin(a+k*2),pz=z+2*Math.cos(a+k*2)
        add(rosette,wax,px,earth(px,pz)-.05,pz,1.36,1.51,1.36,0,k,0,0x739047)
      }
    }
  }
  // Two bands of forest follow the bends above and below Sherwood.
  // Keep the approach, the timber span and a clearing beyond it open.
  let jungleSeed=214
  const grove=()=> (jungleSeed=jungleSeed*16807%2147483647)/2147483647
  for(let i=0;i<640;i++){
    const x=174+grove()*92,z=-158+grove()*128
    const u=Math.abs(x-221)
    if(u<7.1||Math.hypot(x-221,z+65)<14||Math.hypot(x-221,z+136)<11)continue
    if(Math.hypot(x-130,z+221)<93||Math.hypot(x,z)>284||corridor(x,z))continue
    if(Math.abs(z-riverZ(x/scale)*scale)<12||earth(x,z)<.7)continue
    if(Math.abs(Math.hypot(x,z)/scale-20-1.2*Math.sin(Math.atan2(z,x)*4))<1.46)continue
    const y=earth(x,z),a=grove()*6.28,h=7+grove()*15,w=.17+grove()*.33
    add(trunk,bark,x,y+h*.5-.61,z,w,h+1.32,w,0,a,.027,0xa69170)
    blocks.push({x,z,w,d:w,metric:true})
    for(let j=0;j<5;j++){
      const t=a+j*2.4,dx=Math.cos(t),dz=-Math.sin(t)
      const level=y+3.33+h*(.26+.092*j),r=1.95+grove()*1.35
      add(trunk,bark,x+dx*r*.48,level,z+dz*r*.48,.102,r*1.22,.102,0,t,-.99,0x9e8663)
      for(let k=0;k<2;k++){
        const size=3.21+grove()*2.5
        add(card,leaf,x+dx*r,y+h*(.51+.096*j)+1.6*k,z+dz*r,size,size,1,.61+.47*grove(),t+k*1.37,a*.27,j%2?0x91b16b:0xbed790)
      }
      const px=x+1.35*dx,pz=z+1.35*dz
      const size=1.06+grove()*1.72
      if(j<(low?1:3))add(plants[j].geometry,fern,px,earth(px,pz)-.08,pz,size,size*1.14,size,0,t,0,0x95ae56)
      if(j===3)add(rock,moss,px,earth(px,pz)-.41,pz,size*.69,size*.58,size*.85,.37,a,.22,0x978b74)
    }
  }
  // Ground cover follows the two faces of the Palmy Row slope.
  for(let i=0;i<(low?155:365);i++){
    const side=i%2?1:-1,x=-156+side*(4.46+22*scatter()),z=187+24*scatter()
    const a=i*2.4,s=.61+scatter()**2*1.64
    const y=earth(x,z)
    add(plants[i%4].geometry,fern,x,y-.065,z,s,1.38*s,s,.22,a,.18,0x7a9a52)
    if(i%3===0)add(rock,moss,x,y-.34,z,s*.95,s*.66,s*.82,.14,a,.35,0xa59674)
    if(i%4===1)add(rosette,wax,x,y,z,1.35,1.66,1.23,.37,a,.17,0x6a8539)
  }
  // Retain close woods around both sides of the fighting lane.
  // Stagger the understory between the trunks instead of filling
  // the sightline between the camera and the fighters.
  for(const [cx,cz,spread] of clearings){
    for(let i=0;i<(low?73:118);i++){
      const a=i*2.39996+.47*scatter(),r=(6.4+Math.sqrt(scatter())*21)*spread
      const x=cx+Math.sin(a)*r,z=cz+Math.cos(a)*r
      if(corridor(x,z)||Math.abs(x-cx)<3.9||Math.abs(z-cz)<2.6||earth(x,z)<.76)continue
      if(cx>0&&z< -68&&Math.abs(x-cx)<13)continue
      const y=earth(x,z),h=8+scatter()*14,w=.21+.39*scatter()
      add(trunk,bark,x,y+h/2-.57,z,w,h+1.27,w,0,a,.029,0x998778)
      blocks.push({x,z,w,d:w,metric:true})
      // Lower forks break up gaps under the high crowns. Root the
      // branch on the leaning trunk and every spray on its own joint.
      if(r<23&&i%3!==1){
        const base=2.48+1.36*Math.sin(i*3.71)**2
        const lean=.029*(h/2-.57-base)
        const rootX=x+lean*Math.cos(a),rootZ=z-lean*Math.sin(a)
        const yaw=a+Math.PI/2+.92*Math.cos(i*5.7)
        const pitch=1.05+.31*Math.sin(i*1.72)
        const length=1.24+2.01*w
        const dx=length*Math.sin(pitch)*Math.sin(yaw),dy=length*Math.cos(pitch)
        const dz=length*Math.sin(pitch)*Math.cos(yaw)
        add(trunk,bark,rootX+dx*.5,y+base+dy*.5,rootZ+dz*.5,
          w*.27,length,w*.27,pitch,yaw,0,0x756753)
        for(let j=0;j<(low?3:5);j++){
          const at=1-.145*j,u=yaw+(j%2?1:-1)*.43*j
          const tilt=1.16+.76*Math.sin(i*3.2+j*1.3)
          const size=1.16+.94*Math.cos(i+j*3.65)**2
          const reach=size*.5*Math.sin(tilt)
          add(card,leaf,rootX+dx*at+reach*Math.sin(u),y+base+dy*at+size*.5*Math.cos(tilt),
            rootZ+dz*at+reach*Math.cos(u),size*.86,size,1,tilt,u,0,j%2?0x86a46b:0x68884a)
        }
      }
      for(let k=0;k<4;k++){
        const u=k*2.4+a,dx=Math.cos(u),dz=-Math.sin(u)
        const level=y+3.6+h*(.16+.093*k)
        add(trunk,bark,x+dx,level,z+dz,.116,3.12,.116,0,u,-.93,0x897665)
        for(let j=0;j<(low?2:4);j++){
          const size=2.32+scatter()*2.95
          add(card,leaf,x+2*dx+scatter()*2-1,level+.72+scatter()*2,z+2*dz+scatter()*2-1,
            size,size,1,.78+scatter(),u+j,a,0x90ad77)
        }
        const px=x+dx*(.77+scatter()),pz=z+dz*(.77+scatter())
        const size=1.23+1.62*scatter()
        add(plants[k].geometry,fern,px,earth(px,pz)-.06,pz,size,size*1.24,size,0,u,0,0x78944e)
        if(k===0)add(rock,moss,px,earth(px,pz)-.16,pz,.82,.39,.59,.12,u,.22,0x807955)
      }
    }
  }
  // The river breaks the canopy at the bridge. Grow long forks out
  // from the banks, leaving a window down the middle of the crossing.
  // Stagger the trunks so they separate in profile during a fight.
  const [bankX,bankZ]=clearings[1]
  const vine=riverVine(),ivy=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.71})
  const ivyDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  ivy.onBeforeCompile=ivyDepth.onBeforeCompile=shader=>{
    shader.uniforms.riverWind=wind
    shader.vertexShader='uniform float riverWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float hang=clamp(-position.y,0.,1.);
      vec2 rootXZ=instanceMatrix[3].xz;
      float sway=dot(rootXZ,vec2(.59,.67))+1.87*riverWind-1.23*hang;
      transformed.x+=hang*(.092*sin(hang*6.4+rootXZ.x)+.13*hang*sin(sway));
      transformed.z+=hang*(.086*cos(hang*5.7+rootXZ.y)+.07*hang*sin(.73*sway));
    `)
  }
  // The river lane stays clear at deck height. Bend the lower canopy
  // into the light above it, alternating open and leafy stretches.
  const bough=new T.CylinderGeometry(.76,1,1,low?5:8)
  function forkFrom(root,yaw,pitch,length,width){
    const step=new T.Vector3(Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),
      Math.cos(yaw)*Math.sin(pitch)).multiplyScalar(length)
    const mid=root.clone().addScaledVector(step,.5)
    add(bough,bark,mid.x,mid.y,mid.z,width,length+.45*width,width,pitch,yaw,0,0x897566)
    return root.clone().add(step)
  }
  function riverArch(x,y,z,side,phase,width,heading=-side*Math.PI*.5){
    const yaw=heading+.28*Math.sin(phase*1.52)
    const start=new T.Vector3(x,Math.max(4.26,y+3.1)+.57*Math.cos(phase),z)
    const knee=forkFrom(start,yaw,.92,2.24,width*.58)
    const split=forkFrom(knee,yaw+.21*Math.cos(phase),1.37,2.15,width*.45)
    for(const dir of [-1,1]){
      const bearing=yaw+dir*(.41+.22*Math.sin(phase))
      const bend=1.48+.38*Math.cos(phase+dir*1.34)
      const tip=forkFrom(split,bearing,bend,1.8+.76*Math.sin(phase+dir),width*.34)
      const end=forkFrom(tip,bearing+.36*dir,bend+.35,1.14,width*.24)
      for(let k=0;k<(low?4:7);k++){
        const seed=phase+dir*4.8+k*2.4
        const point=k<3?tip.clone().lerp(end,k/2):split.clone().lerp(tip,(k-3)*.25)
        const angle=bearing+.97*Math.cos(seed)
        const size=1.14+.92*Math.sin(seed*.79)**2
        // Even a downward spray must clear a fighter on the timber deck.
        const limit=Math.acos(Math.max(-1,Math.min(1,(3.82-point.y)/size)))
        const tilt=Math.min(limit,1.51+.91*Math.sin(seed*1.31))
        const reach=size*.5*Math.sin(tilt)
        add(card,leaf,point.x+reach*Math.sin(angle),point.y+.5*size*Math.cos(tilt),
          point.z+reach*Math.cos(angle),size*.87,size,1,tilt,angle,0,
          k%3===0?0xaaba68:k%3===1?0x618039:0x728a47)
      }
      if(dir===side){
        const drop=Math.min(tip.y-3.85,1.38+1.1*Math.sin(phase*2)**2)
        if(drop>.48)add(vine,ivy,tip.x,tip.y,tip.z,.95,drop,.95,0,bearing,0,0x9ca85a)
      }
    }
  }
  // Follow the bend west of the clearing. Short stems split toward
  // the river below the taller forest, leaving a gap between crowns.
  for(const [dx,dz,bearing,width] of [[-12.4,-3.3,2.68,.34],[-18.7,-8.6,3.8,.47],
    [-22.3,-4.2,2.16,.27],[-31.6,-10.9,3.49,.38]]){
    const x=bankX+dx,z=bankZ+dz,y=earth(x,z)
    if(y<.36||corridor(x,z)||trail(x/scale,z/scale)<.42)continue
    const phase=dx*1.74
    const h=Math.max(4.85,5.67-y)+.81*Math.cos(phase)**2
    add(trunk,bark,x,y+h*.5-.26,z,width,h+.52,width,0,bearing,0,0x897456)
    blocks.push({x,z,w:width,d:width,metric:true})
    riverArch(x,y,z,1,phase,width,bearing)
    for(let i=0;i<3;i++){
      const yaw=bearing+1.62+i*1.73
      const root=new T.Vector3(x,y+h-1.6-.42*i,z)
      const tip=forkFrom(root,yaw,.69+.26*i,2.45+.53*Math.cos(i+phase),width*.43)
      for(let j=0;j<(low?3:6);j++){
        const a=yaw+j*2.4,size=1.48+.92*Math.sin(a+phase)**2
        const tilt=1.27+.79*Math.cos(a*2)
        const reach=.5*size*Math.sin(tilt)
        add(card,leaf,tip.x+reach*Math.sin(a),tip.y+.5*size*Math.cos(tilt),
          tip.z+reach*Math.cos(a),size*.91,size,1,tilt,a,0,j%2?0xa2bd67:0x70834a)
      }
    }
  }
  for(const side of [-1,1])for(let i=0;i<5;i++){
    const phase=i*3.71+side
    const x=bankX+side*(6.78+1.85*Math.sin(phase)**2)
    const z=bankZ-2.37-i*3.86+side*.81+.84*Math.sin(phase*1.41)
    const y=earth(x,z)
    if(y<.36||corridor(x,z))continue
    const h=11.4+3.1*Math.cos(phase)
    const width=.29+.13*Math.cos(2.4*phase)**2
    add(trunk,bark,x,y+h*.5-.34,z,width,h+.68,width,0,phase,0,0x897456)
    blocks.push({x,z,w:width,d:width,metric:true})
    if(side===1?(i===1||i===3):i===2)riverArch(x,y,z,side,phase,width)
    // At the far end of the bridge, frame the bright river opening
    // with an uneven fork. Keep the centre open below the crown.
    if(i===4||i===3&&side<0){
      const bearing=-side*Math.PI*.5+.32*Math.cos(phase)
      const source=new T.Vector3(x,Math.max(y+3.3,side<0?4.7:5.6),z)
      const elbow=forkFrom(source,bearing,1.14,2.7,width*.69)
      const joint=forkFrom(elbow,bearing+.19,1.68,2.46,width*.49)
      for(const branch of [-1,0,1]){
        const yaw=bearing+branch*.74
        const from=branch===1?elbow:joint
        const tip=forkFrom(from,yaw,1.43+.4*Math.sin(phase+branch),
          2.92+.83*Math.cos(phase*3+branch),width*.27)
        const sprig=forkFrom(tip,yaw-.43,1.89,1.24,width*.13)
        for(let k=0;k<(low?4:8);k++){
          const angle=yaw+(k%2?1:-1)*(.51+.84*Math.sin(k*3.71+phase)**2)
          const point=k<2?tip.clone().lerp(sprig,k):from.clone().lerp(tip,(k-1)/7)
          const size=1.36+.84*Math.sin(angle*5.2+k)**2
          const drop=Math.min(point.y-3.98,size*(.21+.53*Math.cos(k*3.11+phase)))
          const tilt=Math.acos(T.MathUtils.clamp(-drop/size,-1,1))
          const reach=.5*size*Math.sin(tilt)
          add(card,leaf,point.x+reach*Math.sin(angle),point.y-.5*drop,
            point.z+reach*Math.cos(angle),size*.87,size,1,tilt,angle,0,
            k%3===0?0xb5c878:k%3===1?0x749247:0x546d33)
        }
        const length=Math.min(tip.y-3.92,1.18+.86*Math.sin(phase+branch)**2)
        if(branch!==0&&length>.45)add(vine,ivy,tip.x,tip.y,tip.z,1.12,length,1.12,0,yaw,0,0xacc26b)
      }
    }
    for(let j=0;j<3;j++){
      const yaw=-side*Math.PI*.5+.56*Math.sin(phase+j*2.7)
      const base=Math.max(3.92,y+2.94+.49*Math.cos(phase*3))+j*1.76
      const pitch=1.28-.17*j+.14*Math.sin(phase+j)
      const length=3.38+.86*Math.cos(phase*1.6+j)+.48*j
      const reach=length*Math.sin(pitch),rise=length*Math.cos(pitch)
      const dx=reach*Math.sin(yaw),dz=reach*Math.cos(yaw)
      add(trunk,bark,x+dx*.5,base+rise*.5,z+dz*.5,
        width*.54,length,width*.54,pitch,yaw,0,0x81694e)
      for(let k=0;k<(low?3:6);k++){
        const u=.47+.51*(k%3)/2
        const angle=yaw+(k%2?1:-1)*(.47+.25*k)
        const tilt=1.12+.79*Math.sin(phase+j+2*k)
        const size=1.85+.68*Math.cos(3*phase+k+j)
        const run=.5*size*Math.sin(tilt)
        add(card,leaf,x+dx*u+run*Math.sin(angle),base+rise*u+.5*size*Math.cos(tilt),
          z+dz*u+run*Math.cos(angle),size*.86,size,1,tilt,angle,0,k%2?0x769553:0x516e42)
      }
      if(j!==0)continue
      // Leave bare stretches between clusters. A long runner can
      // carry a shorter offshoot near the same fork.
      const count=1+(Math.cos(phase*2.17)>.12?1:0)
      for(let k=0;k<count;k++){
        const seed=phase*5.17+2.41*k
        const u=.24+.57*Math.sin(seed)**2
        const drop=.65+1.35*Math.cos(seed*1.38)**4
        const px=x+dx*u,pz=z+dz*u,py=base+rise*u
        if(Math.abs(px-bankX)<3.42)continue
        const size=.76+.54*Math.sin(seed*3.2)**2
        add(vine,ivy,px,py,pz,size,drop,size,0,seed,0,0x8db461)
        if(!low&&drop>1.46)add(vine,ivy,px+.044*dx,py+.044*rise,pz+.044*dz,
          size*.76,drop*.43,size*.76,0,seed+1.93,0,0xb7c67a)
      }
    }
  }
  // Low clumps can grow inside the tree exclusion zone. Keep the
  // crossing and the central pocket clear, even on the downhill side.
  for(const [cx,cz] of clearings){
    for(let i=0;i<32;i++){
      const a=i*2.39996,r=5.1+3.4*Math.sin(i*1.94)**2
      const bx=cx+Math.cos(a)*r,bz=cz+Math.sin(a)*r
      for(let j=0;j<(low?2:4);j++){
        const u=a+j*2.06,x=bx+.35*j*Math.sin(u),z=bz+.35*j*Math.cos(u)
        const d=Math.hypot(x-cx,z-cz)
        if(d<4.4||Math.abs(x-221)<4.8&&z< -66||trail(x/scale,z/scale)<.37)continue
        const y=earth(x,z)
        if(y<.48)continue
        const size=.49+.47*Math.sin(u*3.1)**2+.21*(d-4.4)
        if(!j&&d>5.6)add(plants[i%4].geometry,fern,x,y-.063,z,size,size*1.32,size,.06,u,.11,0x899e55)
        else add(rosette,wax,x,y-.042,z,size*.74,size*.52,size*.74,.08,u,.11,
          i%3?0x788b4d:0x9ca359)
      }
    }
  }
  function tiles(items,span){
    const grid=new Map()
    for(const item of items){
      const e=item[0].elements
      const key=Math.floor(e[12]/span)+','+Math.floor(e[14]/span)
      if(!grid.has(key))grid.set(key,[])
      grid.get(key).push(item)
    }
    return grid.values()
  }
  function* groveTiles(items,g,m){
    for(const tile of tiles(items,m===fern?54:69)){
      // Subdivide dense groves around the small combat shadow frustum.
      if(((g===trunk||g===rosette)&&tile.length>=240)||(m===leaf&&tile.length>=1024))
        yield* tiles(tile,23)
      else yield tile
    }
  }
  for(const [g,{m,items}] of batches){
    for(const tile of groveTiles(items,g,m)){
      const mesh=new T.InstancedMesh(g,g===rosette?succulent:m,tile.length)
      let windMargin=0
      tile.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)
        // The largest gust bends a card by .067 times the combined
        // lateral and depth amplitudes. Keep its tips in both frusta.
        if(m===leaf)windMargin=Math.max(windMargin,.097*matrix.getMaxScaleOnAxis())
      })
      if(g===trunk)mesh.renderOrder=-1
      if(m===leaf)mesh.customDepthMaterial=leafDepth
      if(m===ivy)mesh.customDepthMaterial=ivyDepth
      if(m===leaf||m===bark||m===ivy)mesh.userData.canopy=true
      if(m===fern||g===rosette)mesh.userData.undergrowth=true
      mesh.castShadow=m!==fern&&(!low||m!==wax);mesh.receiveShadow=true
      if(m===wax&&mesh.castShadow)mesh.customDepthMaterial=waxDepth
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius+=windMargin
      if(m===ivy)mesh.boundingSphere.radius+=.42
      if(m===fern){
        const roots=new T.Box3(),point=new T.Vector3()
        for(const [matrix] of tile)roots.expandByPoint(point.setFromMatrixPosition(matrix))
        bedsInView.push({mesh,roots})
      }
      if(g===trunk||g===rosette)mesh.computeBoundingBox()
      if(g===rosette)shrubs.push(mesh)
      if(g===trunk)wood.push(mesh)
      scene.add(mesh)
    }
  }
  function update(eye,tour){
    fernRange.value=tour?2000:135
    for(const {mesh,roots} of bedsInView){
      mesh.visible=tour||roots.distanceToPoint(eye)<fernRange.value+2
    }
    for(const shrub of shrubs){
      const range=shrub.geometry===rosette?59:48
      shrub.geometry=shrub.boundingBox.distanceToPoint(eye)<range?rosette:farRosette
    }
    for(const tree of wood){
      const range=tree.geometry===trunk?86:74
      tree.geometry=tree.boundingBox.distanceToPoint(eye)<range?trunk:distant
    }
  }
  return {update,branchMask:leaf.map}
}
