import * as T from 'three'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bare} from './lens.js'

// What a blow does under the skin. A real skeleton is fitted inside the
// struck fighter, drawn on a sheet of its own and laid over the body, so that
// the skin stays along the outline and the inside shows through the middle.
const V=T.Vector3,Q=T.Quaternion,M=T.Matrix4
const {lerp,smoothstep}=T.MathUtils
const parts=['skull','jaw','ribs','pelvis','shoulderL','shoulderR','upperL','upperR','lowerL','lowerR','handL','handR',
  'thighL','thighR','shinL','shinR','c1','c2','c3','c4','c5','c6','c7','l1','l2','l3','l4','l5']
const at=Object.fromEntries(parts.map((name,i)=>[name,i]))
// Where the joints of that skeleton are, standing, in metres.
const joint={shoulder:[.1565,1.3265,.0746],elbow:[.2108,1.0557,.0653],wrist:[.245,.8136,.1146],hip:[.079,.82,.093],
  knee:[.0737,.4225,.0657],ankle:[.0723,.0704,.0598],nape:[0,1.392,.063],eyes:[0,1.533,.15],collar:[.014,1.345,.135]}
const spot=(name,side=1)=>new V(joint[name][0]*side,joint[name][1],joint[name][2])
// Vertebrae hang between two solid parts, each by its share of the way.
const loose=[['c7',.1],['c6',.24],['c5',.4],['c4',.56],['c3',.72],['c2',.9],['c1',1]].map(([n,u])=>[at[n],at.ribs,at.skull,u])
  .concat([['l5',.05],['l4',.25],['l3',.47],['l2',.7],['l1',.9]].map(([n,u])=>[at[n],at.pelvis,at.ribs,u]))
const middle={c1:1.481,c2:1.468,c3:1.446,c4:1.433,c5:1.42,c6:1.406,c7:1.392,l1:1.055,l2:1.028,l3:.998,l4:.97,l5:.938}

async function unpack(url){
  await MeshoptDecoder.ready
  const file=await (await fetch(url)).arrayBuffer(),[vertices,indices,a,b]=new Uint32Array(file,0,4)
  const packed=new Uint8Array(vertices*24),index=new Uint8Array(indices*4)
  MeshoptDecoder.decodeGltfBuffer(packed,vertices,24,new Uint8Array(file,16,a),'ATTRIBUTES')
  MeshoptDecoder.decodeGltfBuffer(index,indices,4,new Uint8Array(file,16+a,b),'TRIANGLES')
  const view=new DataView(packed.buffer),position=new Float32Array(vertices*3),normal=new Float32Array(vertices*3)
  const splinter=new Float32Array(vertices*4),part=new Uint8Array(vertices*4),weight=new Float32Array(vertices*4)
  for(let i=0;i<vertices;i++){
    const o=i*24
    for(let j=0;j<3;j++){
      const lift=j===1?1:0
      position[i*3+j]=view.getInt16(o+j*2,true)/16000+lift
      normal[i*3+j]=view.getInt8(o+8+j)/127
      splinter[i*4+j]=view.getInt16(o+12+j*2,true)/16000+lift
    }
    splinter[i*4+3]=view.getUint8(o+7)/255
    part[i*4]=view.getUint8(o+6);weight[i*4]=1
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position,3)).setAttribute('normal',new T.BufferAttribute(normal,3))
  g.setAttribute('splinter',new T.BufferAttribute(splinter,4))
  g.setAttribute('skinIndex',new T.BufferAttribute(part,4)).setAttribute('skinWeight',new T.BufferAttribute(weight,4))
  g.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer),1))
  g.boundingSphere=new T.Sphere(new V,1e4)
  return g
}

// Fit the skeleton to a fighter's own joints, once, in the pose the model was
// made in. Returns which joint carries every part, and where on it.
function fit(f){
  let skin=null
  f.root.traverse(o=>{if(o.isSkinnedMesh&&(!skin||o.skeleton.bones.length>skin.skeleton.bones.length))skin=o})
  const {bones,boneInverses}=skin.skeleton,{head,chest,arms,legs}=f.targets
  // The joint itself, or the nearest one above it that moves the skin.
  const near=j=>{while(!bones.includes(j))j=j.parent;return j}
  const rest=j=>new V().setFromMatrixPosition(new M().copy(boneInverses[bones.indexOf(near(j))]).invert())
  const carried=[]
  const hang=(name,j,matrix)=>{const b=near(j);carried[at[name]]={bone:b,matrix:new M().multiplyMatrices(boneInverses[bones.indexOf(b)],matrix),rest:matrix}}
  // Turn and stretch a limb so that both of its ends meet the fighter's.
  const span=(a,b,to,end)=>{
    const from=b.clone().sub(a),line=end.clone().sub(to),s=line.length()/from.length()
    return new M().compose(to,new Q().setFromUnitVectors(from.normalize(),line.normalize()),new V(s,s,s)).multiply(new M().makeTranslation(-a.x,-a.y,-a.z))
  }
  const place=(from,to,scale)=>new M().compose(to,new Q,scale).multiply(new M().makeTranslation(-from.x,-from.y,-from.z))
  const shoulders=arms.map(([a])=>rest(a)),hips=legs.map(([a])=>rest(a)),skullAt=rest(head)
  const seat=hips[0].clone().lerp(hips[1],.5),broad=Math.abs(shoulders[0].x-shoulders[1].x)/2/joint.shoulder[0]
  // The base of the neck is a fifth of the way down from the head to the hips.
  const nape=new V(0,lerp(skullAt.y,seat.y,.113),skullAt.z-.03)
  const tall=(nape.y-seat.y)/(joint.nape[1]-joint.hip[1]),wide=1+(broad-1)*.62
  hang('ribs',chest,place(spot('nape'),nape,new V(wide,tall,wide*1.04)))
  hang('pelvis',legs[0][0].parent,place(new V(0,joint.hip[1],joint.hip[2]),seat,new V(1.12,1.08,1.12)))
  // The skin itself, without hair, lashes and other see-through layers.
  const skins=[]
  f.root.traverse(o=>{if(o.isSkinnedMesh&&!/Transparency|Hair|Scalp|lash|Nails|_ends|Eye_|Cornea/i.test(o.material.name+o.name))skins.push(o)})
  // The skull fills the head it is in: a finger's width under the crown, the
  // brow and the back of the head.
  const brow=measure(skins,skullAt)
  for(const name of ['skull','jaw'])hang(name,head,place(new V(0,1.638,.182),new V(0,brow.top-.007,brow.front-.007),new V(brow.size,brow.size,brow.size)))
  for(const [i,letter,side] of [[0,'L',1],[1,'R',-1]]){
    const [shoulder,elbow,hand]=arms[i],[hip,knee,foot]=legs[i]
    const collar=spot('collar',side).applyMatrix4(carried[at.ribs].rest)
    hang('shoulder'+letter,shoulder.parent,span(spot('collar',side),spot('shoulder',side),collar,rest(shoulder)))
    hang('upper'+letter,shoulder,span(spot('shoulder',side),spot('elbow',side),rest(shoulder),rest(elbow)))
    hang('lower'+letter,elbow,span(spot('elbow',side),spot('wrist',side),rest(elbow),rest(hand)))
    const wrist=rest(hand),reach=wrist.clone().sub(rest(elbow)).normalize()
    // The palm faces the front in one pose and the ground in the other.
    const turn=new Q().setFromAxisAngle(reach,side*Math.PI/2).multiply(new Q().setFromUnitVectors(new V(.16*side,-.97,.17).normalize(),reach))
    hang('hand'+letter,hand,new M().compose(wrist,turn,new V(1.08,1.08,1.08)).multiply(new M().makeTranslation(-joint.wrist[0]*side,-joint.wrist[1],-joint.wrist[2])))
    hang('thigh'+letter,hip,span(spot('hip',side),spot('knee',side),rest(hip),rest(knee)))
    hang('shin'+letter,knee,span(spot('knee',side),spot('ankle',side),rest(knee),rest(foot)))
  }
  return {carried,skins}
}

// Crown, brow and back of a head, over the middle of the face.
function measure(skins,neck){
  const p=new V(),strip=[]
  for(const o of skins){
    const a=o.geometry.attributes.position
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(o.bindMatrix)
      if(p.y>neck.y&&Math.abs(p.x)<.022)strip.push([p.y,p.z])
    }
  }
  const top=Math.max(...strip.map(q=>q[0])),level=strip.filter(([y])=>y<top-.055&&y>top-.09).map(q=>q[1])
  const front=Math.max(...level),length=front-Math.min(...level)
  if(!(length>.15&&length<.25&&top-neck.y<.26))return {top:neck.y+.182,front:neck.z+.11,size:1.05}
  return {top,front,size:Math.min(1.15,Math.max(.96,(length-.014)/.184))}
}

export function xray(){
  const {scene,uniforms}=bare
  const key=new T.DirectionalLight(0xfff4e2,3.1),rim=new T.DirectionalLight(0xa9ccff,2.2),fill=new T.HemisphereLight(0xffe9dc,0x5a1410,1.25)
  scene.add(key,key.target,rim,rim.target,fill)
  const shared={...uniforms,strike:{value:new V},push:{value:new V},since:{value:-1},force:{value:0},spread:{value:.012},reach:{value:.5}}
  // How far something lies under the skin, in metres.
  const under=`uniform sampler2D depths;uniform vec2 room;uniform float nearest,reach;uniform vec3 strike;
    float below(float z){return -z-nearest/max(1e-5,1.-texture2D(depths,gl_FragCoord.xy*room).r);}`
  const bone=new T.MeshStandardMaterial({color:0xe9dcc0,roughness:.5,side:T.DoubleSide})
  bone.onBeforeCompile=s=>{
    Object.assign(s.uniforms,shared)
    s.vertexShader=`attribute vec4 splinter;uniform vec3 strike,push;uniform float since,force,spread;varying float torn;varying vec3 grain;
      mat3 spin(vec3 k,float a){float c=cos(a),s=sin(a),t=1.-c;return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y,t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x,t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c);}
      `+s.vertexShader.replace('#include <skinnormal_vertex>',`#include <skinnormal_vertex>
      vec3 mid=(boneMatX*vec4(splinter.xyz,1.)).xyz,out_=mid-strike;
      float far=length(out_),gone=max(0.,since);
      vec3 dice=fract(splinter.w*vec3(255.*.6180,255.*.4142,255.*.7321)+.13);
      // Small bits next to the blow fly, the rest cracks open and gives way.
      torn=force*exp(-far*far/spread)*step(0.,since);
      float open=1.-exp(-gone*34.);
      vec3 dir=normalize(out_+push*.05+(dice-.5)*.06);
      vec3 shift=(push*(.03+.055*dice.x)*(spread>.015?1.:.45)+dir*(.016+.04*dice.y))*torn*open+(dir*.9+push*.9*dice.z)*torn*torn*gone*step(.5,dice.x+.3*torn);
      mat3 roll=spin(normalize(dice-.47),torn*(open*.55+gone*9.*dice.y)*(dice.z>.5?1.:-1.));
      objectNormal=roll*objectNormal;grain=position;`).replace('#include <skinning_vertex>',`#include <skinning_vertex>
      transformed=mid+roll*(transformed-mid)+shift;`)
    s.fragmentShader=under+'varying float torn;varying vec3 grain;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float mottle=sin(grain.x*310.+sin(grain.y*190.)*2.)*sin(grain.y*260.+sin(grain.z*230.)*2.)*sin(grain.z*290.);
      diffuseColor.rgb*=1.+.09*mottle;
      // Broken edges show the red marrow inside.
      if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.03,.02),.75);`).replace('#include <opaque_fragment>',`#include <opaque_fragment>
      float deep=max(0.,below(-vViewPosition.z));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.17,.008,.006),(1.-exp(-deep*5.5))*.93);
      gl_FragColor.a=0.;`).replace('#include <tonemapping_fragment>','').replace('#include <colorspace_fragment>','')
  }
  const vertex=`#include <common>
    #include <skinning_pars_vertex>
    varying vec3 facing,seen,site;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 world=modelMatrix*vec4(transformed,1.),view=viewMatrix*world;
      site=world.xyz;seen=view.xyz;facing=normalMatrix*objectNormal;
      gl_Position=projectionMatrix*view;
    }`
  // The far side of the body, from within: wet and dark.
  const flesh=new T.ShaderMaterial({uniforms:shared,side:T.BackSide,vertexShader:vertex,fragmentShader:under+`varying vec3 facing,seen,site;
    void main(){
      vec3 n=-normalize(facing);
      float deep=below(seen.z);
      // Linings of masks and clothes lie right under the surface.
      if(deep<.03)discard;
      float light=.35+.65*max(0.,dot(n,normalize(vec3(.4,.7,.6))));
      gl_FragColor=vec4(mix(vec3(.3,.022,.016)*light,vec3(.03,.002,.002),1.-exp(-deep*7.)),0.);
    }`})
  // The near side: how much of the inside shows. Seen flat on it is clear, and
  // along the outline the skin stays.
  const pane=new T.ShaderMaterial({uniforms:shared,transparent:true,depthTest:false,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.ZeroFactor,
    vertexShader:vertex,fragmentShader:under+`varying vec3 facing,seen,site;
    void main(){
      if(abs(below(seen.z))>.035)discard;
      // Along the line of sight, so an arm in front of it clears as well.
      vec3 core=(viewMatrix*vec4(strike,1.)).xyz;
      float flat_=abs(dot(normalize(facing),normalize(seen)));
      float clear=smoothstep(.12,.62,flat_)*(1.-smoothstep(reach*.6,reach,length(seen.xy*(core.z/seen.z)-core.xy)));
      gl_FragColor=vec4(vec3(.5,.16,.11)*pow(1.-flat_,2.)*.5,clear);
    }`})
  let bones=null,shown=null,mids=[]
  const fits=new WeakMap(),group=new T.Group,inner=[],cover=[],still=new M
  group.visible=false;scene.add(group)
  let ready=null,warmed=0
  const load=()=>ready??=unpack('/island/skeleton.bin').then(g=>{
    const {splinter,skinIndex}=g.attributes,known=new Map()
    for(let i=0;i<splinter.count;i++){
      const at=new V().fromBufferAttribute(splinter,i),name=at.toArray().join()
      if(!known.has(name))known.set(name,{at,part:skinIndex.getX(i)})
    }
    mids=[...known.values()]
    bones=new T.SkinnedMesh(g,bone)
    bones.skeleton=new T.Skeleton(parts.map(()=>{const b=new T.Bone;b.matrixWorldAutoUpdate=b.matrixAutoUpdate=false;return b}),parts.map(()=>new M))
    bones.bindMode='detached';bones.bindMatrix.copy(still);bones.bindMatrixInverse.copy(still)
    bones.frustumCulled=false;bones.renderOrder=1;group.add(bones)
  }).catch(()=>{})
  function sheet(list,i,source,material,order){
    const m=list[i]??=group.add(new T.SkinnedMesh(source.geometry,material)).children.at(-1)
    m.geometry=source.geometry;m.material=material;m.skeleton=source.skeleton;m.bindMode=source.bindMode
    m.bindMatrix.copy(source.bindMatrix);m.bindMatrixInverse.copy(source.bindMatrixInverse)
    m.matrixAutoUpdate=m.matrixWorldAutoUpdate=false;m.matrixWorld.copy(source.matrixWorld)
    m.frustumCulled=false;m.renderOrder=order;m.visible=true
  }
  const a=new V,b=new V,p=new V,q=new Q,r=new Q,s=new V,t=new V
  function pose(fitted){
    const list=bones.skeleton.bones
    fitted.carried.forEach((c,i)=>list[i].matrixWorld.multiplyMatrices(c.bone.matrixWorld,c.matrix))
    for(const [i,from,to,u] of loose){
      const own=p.set(0,middle[parts[i]],.075).clone()
      a.copy(own).applyMatrix4(list[from].matrixWorld);b.copy(own).applyMatrix4(list[to].matrixWorld)
      const w=u*u*(3-2*u)
      list[from].matrixWorld.decompose(p,q,s);list[to].matrixWorld.decompose(p,r,t)
      list[i].matrixWorld.compose(a.lerp(b,w),q.slerp(r,u),s.lerp(t,u)).multiply(new M().makeTranslation(-own.x,-own.y,-own.z))
    }
  }
  const breaks=/skull|jaw|ribs|shoulder|pelvis|^[cl]\d/
  const fitted=f=>{
    let known=fits.get(f.root)
    if(!known)fits.set(f.root,known=fit(f))
    return known
  }
  return {
    get ready(){return load()},
    get on(){return group.visible},
    // Fetch the bones once a fight is on, and draw them once, unseen, so that
    // the replay does not have to wait for anything.
    prepare(f,camera){
      load()
      if(!bones||warmed>1)return
      if(warmed++)return this.hide()
      this.show(f,{point:f.p,way:new V(0,0,1),amount:.002,since:-1},camera)
    },
    // Where a bone is now.
    where(f,bone){pose(fitted(f));return bone.at.clone().applyMatrix4(bones.skeleton.bones[bone.part].matrixWorld)},
    // The first bone in the way of a blow that ends at `point`, wherever its
    // fist or foot got to by then.
    first(f,point,way){
      if(!bones)return null
      pose(fitted(f))
      const list=bones.skeleton.bones
      let least=1e9,found=null
      for(const m of mids)if(breaks.test(parts[m.part])){
        p.copy(m.at).applyMatrix4(list[m.part].matrixWorld).sub(point)
        const along=p.dot(way),off=Math.sqrt(Math.max(0,p.lengthSq()-along*along)),cost=along+(off<.05?off*.6:.03+(off-.05)*4)
        if(cost<least){least=cost;found=m}
      }
      return {bone:found,at:found.at.clone().applyMatrix4(list[found.part].matrixWorld),head:/skull|jaw|^c[123]$/.test(parts[found.part])}
    },
    // Look inside `f` around the point of a blow. `amount` fades it in,
    // `since` is how long ago the blow landed, negative while it is coming.
    show(f,{point,way,struck,body,amount,since,force=1,reach=.62},camera){
      if(!bones||amount<=0)return this.hide()
      const own=fitted(f)
      if(shown!==f){for(const m of [...inner,...cover])m.visible=false;shown=f}
      own.skins.forEach((o,i)=>{
        sheet(cover,i,o,pane,2)
        if(!/mask/i.test(o.name))sheet(inner,i,o,flesh,0)
      })
      pose(own)
      // The bone that takes it carries the wound along.
      if(struck)point.copy(struck.at).applyMatrix4(bones.skeleton.bones[struck.part].matrixWorld)
      shared.strike.value.copy(point);shared.push.value.copy(way);shared.since.value=since
      // A chest gives way over a hand's width, a skull right at the spot.
      shared.spread.value=body?.024:.011
      shared.force.value=force;shared.reach.value=reach
      // Lit from over the camera's shoulder, with a cold edge from behind.
      const side=a.set(1,0,0).applyQuaternion(camera.quaternion),back=b.set(0,0,1).applyQuaternion(camera.quaternion)
      key.target.position.copy(point);key.position.copy(point).addScaledVector(side,-1.2).addScaledVector(back,1.4);key.position.y+=1.7
      rim.target.position.copy(point);rim.position.copy(point).addScaledVector(side,1.6).addScaledVector(back,-1.2);rim.position.y+=.7
      group.visible=true;bare.amount.value=smoothstep(amount,0,1)
      return true
    },
    hide(){group.visible=false;shown=null;bare.amount.value=0}
  }
}
