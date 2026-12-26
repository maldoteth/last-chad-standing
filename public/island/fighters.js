import {roundBody} from './roundBody.js'
import {islandAsset} from './islandAsset.js'
import {catchFirelight} from './ventLight.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {bindMotion} from './motion.js'
import {limb} from './styles.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {driverRig} from './driverRig.js'
import {V,sin,cos,PI,clamp} from './world.js'
import {land as height} from './field.js'

const names=['Luchador','BMF_Fighter','Dave','John','BMF_Fighter_Blue','Malik','Mike','Based_Chad','Kayne_Famooser']
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const Q=T.Quaternion
const xAxis=new V(1,0,0),yAxis=new V(0,1,0),zAxis=new V(0,0,1)
const rotation=(axis,angle)=>new Q().setFromAxisAngle(axis,angle)
const mix=T.MathUtils.lerp
// The four separate shorts meshes and the skin below them use
// different weights at the hip. Reserve clearance in the bind pose,
// tapering out at the hem and waist, without cutting holes in the skin.
function fitShorts(scene){
  const cloth=new T.Box3(),point=new V(),skin=[],shorts=[]
  scene.traverse(o=>{
    if(!o.isSkinnedMesh)return
    if(/^Std_Skin_(Body|Leg)/.test(o.material.name))skin.push(o)
    if(!/^obj_default/.test(o.material.name))return
    shorts.push(o)
    const position=o.geometry.attributes.position
    for(let i=0;i<position.count;i++){
      cloth.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(o.bindMatrix))
    }
  })
  if(cloth.isEmpty())return
  const length=cloth.max.y-cloth.min.y
  if(length<.32||length>.5)return
  for(const mesh of shorts){
    easeCrotch(mesh,cloth,length)
    // Measure up from the hem before skinning so light entering the
    // leg opening follows the fabric as the knee turns out.
    const position=mesh.geometry.attributes.position
    const inset=new T.BufferAttribute(new Float32Array(position.count),1)
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix)
      inset.setX(i,(point.y-cloth.min.y)/length)
    }
    mesh.geometry.setAttribute('hemInset',inset)
    const clothMaterial=mesh.material
    clothMaterial.side=T.DoubleSide
    clothMaterial.shadowSide=T.DoubleSide
    clothMaterial.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float hemInset; varying float vInset;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vInset=hemInset;
        `)
      shader.fragmentShader='varying float vInset;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=gl_FrontFacing?max(.46,roughnessFactor):.89;
        `)
        .replace('#include <opaque_fragment>',`
          if(!gl_FrontFacing){
            float opening=1.-smoothstep(.015,.39,vInset);
            vec3 lining=diffuseColor.rgb*(.034+.092*opening);
            outgoingLight=lining+outgoingLight*(.056+.21*opening);
          }
          #include <opaque_fragment>
        `)
    }
  }
  for(const mesh of skin){
    const position=mesh.geometry.attributes.position
    const inverse=mesh.bindMatrix.clone().invert()
    const fit=new T.Float32BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix)
      const u=(point.y-cloth.min.y)/length
      if(u>0&&u<.93){
        const ease=T.MathUtils.smoothstep
        const amount=ease(u,0,.145)*(1-ease(u,.72,.93))
        const thigh=1-ease(u,.23,.58)
        const centre=Math.sign(point.x)*.097*thigh
        // Leave the thigh full at the opening. The deepest clearance
        // belongs inside the fabric, away from the visible leg.
        const scale=amount*(.24+.19*thigh)*mix(.34,1,ease(u,.075,.36))
        point.x+=(centre-point.x)*scale
        point.z+=(-.014-point.z)*scale
      }
      point.applyMatrix4(inverse)
      fit.setXYZ(i,point.x,point.y,point.z)
    }
    mesh.geometry.setAttribute('position',fit)
  }
}
// Neighbouring points round the crotch follow the thigh or the hips with
// nothing in between, so a raised knee tears the cloth into a long flap.
// Let the pull spread through the weave between the legs instead.
function easeCrotch(mesh,cloth,length){
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes,index=mesh.geometry.index
  const point=new V(),share=new Float32Array(position.count),welds=new Map(),home=[]
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix)
    const key=[point.x,point.y,point.z].map(v=>Math.round(v*5000)).join()
    if(!welds.has(key))welds.set(key,i)
    home[i]=welds.get(key)
    const u=(point.y-cloth.min.y)/length
    share[i]=(1-T.MathUtils.smoothstep(Math.abs(point.x),.075,.14))*(1-T.MathUtils.smoothstep(u,.46,.7))
  }
  const near=new Map(),bones=[]
  for(let i=0;i<position.count;i++)if(home[i]===i&&share[i]>0)near.set(i,new Set())
  for(let t=0;t<index.count;t+=3){
    const [a,b,c]=[0,1,2].map(k=>home[index.getX(t+k)])
    for(const [from,to] of [[a,b],[b,c],[c,a],[b,a],[c,b],[a,c]])if(from!==to)near.get(from)?.add(to)
  }
  const slot=new Map(),pull=new Map()
  const read=i=>{
    if(pull.has(i))return
    const w=[]
    for(let k=0;k<4;k++){
      const amount=skinWeight.getComponent(i,k)
      if(!amount)continue
      const bone=skinIndex.getComponent(i,k)
      if(!slot.has(bone)){slot.set(bone,bones.length);bones.push(bone)}
      w[slot.get(bone)]=(w[slot.get(bone)]??0)+amount
    }
    pull.set(i,w)
  }
  for(const [i,set] of near){read(i);for(const j of set)read(j)}
  for(const w of pull.values())for(let k=0;k<bones.length;k++)w[k]??=0
  for(let pass=0;pass<70;pass++){
    const next=[]
    for(const [i,set] of near){
      if(!set.size)continue
      const w=pull.get(i),mean=w.map(()=>0)
      for(const j of set){const other=pull.get(j);for(let k=0;k<mean.length;k++)mean[k]+=other[k]/set.size}
      next.push([i,w.map((v,k)=>mix(v,mean[k],.6*share[i]))])
    }
    for(const [i,w] of next)pull.set(i,w)
  }
  for(let i=0;i<position.count;i++){
    if(!near.has(home[i]))continue
    const top=pull.get(home[i]).map((v,k)=>[v,bones[k]]).sort((a,b)=>b[0]-a[0]).slice(0,4)
    while(top.length<4)top.push([0,0])
    const sum=top.reduce((n,[v])=>n+v,0)
    skinIndex.setXYZW(i,...top.map(([v,bone])=>v?bone:0))
    skinWeight.setXYZW(i,...top.map(([v])=>v/sum))
  }
}
// Hair is drawn twice: a solid core, then the fine ends blended over it.
// Cut at a single threshold, strands turned into chips and brows vanished.
const dyes={Malik:[.42,.42,.46],John:[.72,.72,.74],Dave:[.74,.7,.66]}
// One long sheet of loose strands runs round the shaved sides. From any
// distance it reads as painted stripes, so keep only the short tufts.
function shave(geometry){
  const index=geometry.index,parent=Array.from({length:geometry.attributes.position.count},(_,i)=>i)
  const root=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i}
  for(let t=0;t<index.count;t+=3)for(const k of [1,2])parent[root(index.getX(t))]=root(index.getX(t+k))
  const size=new Map(),kept=[]
  for(let t=0;t<index.count;t+=3){const r=root(index.getX(t));size.set(r,(size.get(r)??0)+1)}
  for(let t=0;t<index.count;t+=3)if(size.get(root(index.getX(t)))<400)kept.push(index.getX(t),index.getX(t+1),index.getX(t+2))
  geometry.setIndex(kept)
}
// Swept-back hair stands off the crown, so the scalp under it takes the
// colour of the roots. Bare skin showed through as a bald stripe.
function dyeScalp(scene){
  const step=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
  scene.traverse(o=>{
    if(!o.isSkinnedMesh||!/Skin_Head/.test(o.material.name))return
    const {position}=o.geometry.attributes,tint=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++){
      const roots=step(position.getY(i),1.765,1.79)*(1-step(position.getZ(i),-.035,-.005))
      tint.fill(1-.93*roots,i*3,i*3+3)
    }
    o.geometry.setAttribute('color',new T.BufferAttribute(tint,3))
    o.material.vertexColors=true
  })
}
// Short curls are flat cards. Lit by its own facing, every card caught the
// sun on its own and the hair looked like dry leaves. Light it as one rounded
// shape instead, darker towards the roots and without the shine of the sky.
const curly=['John','Dave']
function roundHair(meshes){
  const box=new T.Box3(),part=new T.Box3(),v=new V(),centre=new V(),span=new V()
  for(const o of meshes){
    o.geometry.computeBoundingBox()
    box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.bindMatrix))
  }
  box.getCenter(centre);box.getSize(span).multiplyScalar(.5)
  centre.y-=span.y*.35
  const done=new Set()
  for(const o of meshes){
    if(done.has(o.geometry))continue
    done.add(o.geometry)
    const {position,normal}=o.geometry.attributes,depth=new Float32Array(position.count)
    const turn=new T.Matrix3().setFromMatrix4(o.bindMatrix.clone().invert()),n=new V(),own=new V()
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(o.bindMatrix).sub(centre)
      n.copy(v).divide(span)
      depth[i]=T.MathUtils.smoothstep(n.length(),.62,1.12)
      n.copy(v).normalize().applyMatrix3(turn).normalize()
      own.fromBufferAttribute(normal,i)
      if(own.dot(n)<0)own.negate()
      n.multiplyScalar(.72).addScaledVector(own,.28).normalize()
      normal.setXYZ(i,n.x,n.y,n.z)
    }
    o.geometry.setAttribute('depth',new T.BufferAttribute(depth,1))
  }
}
function hairShader(s){
  s.vertexShader='attribute float depth;varying float vDepth;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvDepth=depth;')
  s.fragmentShader='#define CURLS\nvarying float vDepth;\n'+s.fragmentShader
    // The sheet is filled with a pale tone between the strands, which showed
    // up as a grey edge. Hold the tone and keep only the strands' own shade.
    .replace('#include <map_fragment>',`
      vec4 lock=texture2D(map,vMapUv);
      vec3 even=texture2D(map,vMapUv,6.).rgb;
      lock.rgb=min(lock.rgb,mix(even,lock.rgb,.35))*mix(.3,.95,vDepth);
      diffuseColor*=lock;`)
    // Both sides of a card belong to the same shape.
    .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directSpecular*=.45;
      reflectedLight.indirectSpecular*=.12;`)
}
function groom(scene,name,low){
  if(name==='Malik')dyeScalp(scene)
  const strands=[]
  scene.traverse(o=>{
    const m=o.material
    if(o.isSkinnedMesh&&m.alphaTest&&!/lash|_Base/i.test(m.name)&&!/scalp_down/i.test(m.name))strands.push(o)
  })
  const done=new Map(),head=curly.includes(name)?strands.filter(o=>/^Hair/.test(o.material.name)):[]
  if(head.length)roundHair(head)
  for(const o of strands){
    if(name==='Dave'&&/^Hair/.test(o.material.name))shave(o.geometry)
    const core=o.material,brow=/Brow|Flat|Trimmed/.test(core.name),scalp=/scalp/i.test(core.name)
    if(!done.has(core)){
      if(dyes[name]&&!brow)core.color.setRGB(...dyes[name])
      if(head.includes(o)){
        core.onBeforeCompile=hairShader;core.customProgramCacheKey=()=>'locks'
        core.roughness=.8;core.normalMap=null
      }
      const ends=core.clone()
      Object.assign(ends,{transparent:true,alphaTest:.02,depthWrite:false,name:core.name+'_ends'})
      if(head.includes(o)){ends.onBeforeCompile=hairShader;ends.customProgramCacheKey=()=>'lock-ends'}
      if(brow||scalp){ends.customProgramCacheKey=()=>brow?'brow-ends':'cap-ends';ends.onBeforeCompile=s=>{
        // Fill the partings of the cap from its own surroundings.
        s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',(brow?
          'diffuseColor.a=min(1.,diffuseColor.a*2.2);diffuseColor.rgb*=.45;':
          'vec4 near=texture2D(map,vMapUv,4.);diffuseColor.a=max(diffuseColor.a,near.a*smoothstep(.3,.6,near.a));')+
          '\n#include <alphatest_fragment>')
      }}
      done.set(core,ends)
    }
    // Phones keep the solid strands, with soft brows and stubble.
    if(low&&!brow&&!scalp)continue
    const soft=new T.SkinnedMesh(o.geometry,done.get(core))
    soft.name=o.name+'_ends';soft.position.copy(o.position);soft.quaternion.copy(o.quaternion);soft.scale.copy(o.scale)
    soft.bind(o.skeleton,o.bindMatrix);soft.renderOrder=scalp?6.5:7
    o.parent.add(soft)
    // The cap under the hair only needs its soft pass.
    if(scalp)o.visible=false
  }
}
export async function loadRoster(progress,low){
  let count=0
  const models=await Promise.all(names.map(async name=>{
    const {scene}=await islandAsset(loader,'/island/roster/'+name+'.glb')
    fitShorts(scene)
    if(!low)roundBody(scene)
    groom(scene,name,low)
    const surfaces=new Set()
    scene.traverse(o=>{
      if(!o.isMesh)return
      // These cards tint the skin under brows and hairlines. Their alpha
      // was lost on export, so they cover the face as solid pale patches.
      if(/(Brow|Flat|Trimmed)_Base|Scalp_down/i.test(o.material.name)){
        o.visible=false
        return
      }
      const ends=o.material.name.endsWith('_ends')
      if(!low&&o.material.alphaTest&&!ends)o.material.alphaToCoverage=true
      o.castShadow=!ends;o.receiveShadow=true
      // Enclose the full strike, stride and fall in bind space. The
      // per-mesh inverse also handles centimetre-scale imported rigs.
      if(o.isSkinnedMesh){
        o.updateWorldMatrix(true,false)
        o.boundingSphere=new T.Sphere(new V(0,.95,0),2.25)
          .applyMatrix4(o.matrixWorld.clone().invert())
      }
      o.frustumCulled=true
      if(surfaces.has(o.material))return
      surfaces.add(o.material)
      if(/Skin|Body/.test(o.material.name)){
        const mat=o.material
        mat.roughness=.58
        mat.onBeforeCompile=s=>{
          // The shared atlases carry boots and trunks as well as skin.
          s.fragmentShader=`
            uniform vec4 incoming[2];
            // The state of the body: where it has been hit (centre and
            // strength), then how wet and how dirty the skin has become.
            uniform vec2 worn;
            ${blood}
            // Estimate the blocked hemisphere from the nearest point
            // on a posed limb. Back-facing centres exclude the limb's
            // own skin and keep the silhouette free of dark outlines.
            float blockedSky(vec3 p,vec3 n,vec3 a,vec3 b,float radius){
              vec3 axis=b-a;
              float u=clamp(dot(p-a,axis)/max(.0001,dot(axis,axis)),0.,1.);
              vec3 delta=a+axis*u-p;
              float d2=max(.0001,dot(delta,delta));
              float facing=clamp(dot(delta,n)*inversesqrt(d2),0.,1.);
              return facing*min(1.,radius*radius/d2)*(1.-smoothstep(.06,.32,d2));
            }
          `+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            vec3 tint=diffuseColor.rgb;
            float skin=smoothstep(.007,.052,tint.r-tint.b)*smoothstep(.16,.36,tint.g/max(.001,tint.r));
            float muck=0.,gore=0.;
            #ifdef USE_MAP
              if(vViewPosition.z<11.){
                vec3 bodyPoint=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
                float patchy=clouds(vMapUv*46.);
                float sore=0.;
                for(int i=0;i<6;i++){
                  vec3 away=bodyPoint-marks[i].xyz;
                  sore+=marks[i].w*exp(-dot(away,away)*(105.+190.*patchy));
                }
                // Red first and wide, then dark in the middle.
                float flush=smoothstep(.06,.75,sore),deep=smoothstep(.62,1.35,sore)*(.55+.6*patchy);
                diffuseColor.rgb*=mix(vec3(1.),vec3(1.02,.52,.53),skin*flush*.88);
                diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.36,.5),skin*min(1.,deep)*.75);
                diffuseColor.rgb+=vec3(.014,.001,.003)*skin*flush;
                // A few smears of earth and grass from the falls.
                if(worn.y>0.){
                  float where=clouds(vMapUv*7.3+3.1),grit=clouds(vMapUv*vec2(150.,95.));
                  muck=smoothstep(.71-.13*worn.y,.86-.1*worn.y,where+.16*(patchy-.5))*(.35+.65*smoothstep(.3,.62,grit));
                  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.06,.03)+diffuseColor.rgb*.3,muck*.78);
                }
              }
              diffuseColor.rgb*=1.-.07*worn.x*skin;
              ${bleeding()}
              tint=diffuseColor.rgb;
            #endif
            // Anchor the thin surface film to the character UVs. Fade
            // the fine variation as soon as the pixels outgrow it.
            #ifdef USE_MAP
              vec2 patchUV=vMapUv*153.;
              vec2 weave=sin(patchUV*1.87+sin(patchUV.yx*3.3));
              vec2 cell=floor(patchUV);
              vec3 seed=fract(cell.xyx*vec3(.1031,.11369,.13787));
              seed+=dot(seed,seed.yzx+19.19);
              vec2 centre=.22+.56*fract((seed.xx+seed.yz)*seed.zy);
              float visibleFilm=1.-smoothstep(.16,.71,length(fwidth(patchUV)));
              float bead=(1.-smoothstep(.03,.213,length(fract(patchUV)-centre)))*visibleFilm;
              float film=.41+.074*(weave.x+weave.y)*visibleFilm-.139*bead;
              film-=worn.x*(.17+.05*bead);
              roughnessFactor=mix(roughnessFactor,clamp(film,.245-.09*worn.x,.52),skin*.87);
              roughnessFactor=mix(roughnessFactor,.86,muck*.8);
              roughnessFactor=mix(roughnessFactor,.2,gore);
            #endif
          `).replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            ${raised}
          `).replace('#include <opaque_fragment>',`
            float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            // Hold colour in direct sun without muting the moving glint.
            vec3 diffuseEnergy=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
            float peakSkin=max(diffuseEnergy.r,max(diffuseEnergy.g,diffuseEnergy.b));
            outgoingLight-=diffuseEnergy*skin*(.062+.17*smoothstep(.37,1.18,peakSkin));
            vec3 fillDirection=mat3(viewMatrix)*normalize(vec3(.58,.43,-.62));
            float wrap=max(.0,dot(fillDirection,normal)*.55+.45);
            float rim=pow(1.-facing,3.)*wrap;
            outgoingLight+=skin*(tint*vec3(.18,.087,.052)*wrap+vec3(.107,.081,.062)*rim);
            // Sky bounce on the shaded side of the face and torso.
            // Weight it by existing illumination so sunlit skin keeps
            // its contrast, including in moving patches of canopy light.
            float shade=1.-smoothstep(.19,.93,dot(outgoingLight,vec3(.24,.67,.09))/max(.04,dot(tint,vec3(.24,.67,.09))));
            float softKey=max(0.,dot(normal,normalize(vec3(-.48,.74,.51)))*.65+.35);
            outgoingLight+=shade*skin*(tint*vec3(.31,.36,.44)*softKey+
              vec3(.052,.059,.068)*pow(1.-facing,2.)*smoothstep(-.33,.87,normal.y));
            vec3 site=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
            if(vViewPosition.z<6.){
              vec3 wn=normal*mat3(viewMatrix);
              float cover=blockedSky(site,wn,guardPoints[0],guardPoints[1],.084)
                         +blockedSky(site,wn,guardPoints[2],guardPoints[3],.084)
                         +blockedSky(site,wn,guardPoints[4],guardPoints[5],.119);
              // At a folded knee the thigh and shin share an end cap.
              // Count that shadow once, even in a tight kick chamber.
              float leftFold=max(blockedSky(site,wn,guardPoints[6],guardPoints[7],.116),
                                 blockedSky(site,wn,guardPoints[7],guardPoints[8],.076));
              float rightFold=max(blockedSky(site,wn,guardPoints[9],guardPoints[10],.116),
                                  blockedSky(site,wn,guardPoints[10],guardPoints[11],.076));
              cover+=.86*(leftFold+rightFold);
              // Shade the receiving surface as a glove or instep closes
              // the gap. A passing limb can occlude light even on a miss.
              if(incoming[0].w>0.){
                cover+=incoming[1].w*blockedSky(site,wn,incoming[0].xyz,incoming[1].xyz,incoming[0].w);
              }
              cover=(1.-exp(-1.6*cover))*(1.-smoothstep(3.,6.,vViewPosition.z));
              vec3 ambient=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
              outgoingLight-=min(outgoingLight*.63,ambient*.78+outgoingLight*.24)
                *cover*vec3(.84,.96,1.);
            }
            #include <opaque_fragment>
          `)
        }
      }
      if(o.material.name.includes('Cornea'))o.material.roughness=.21
      // Leather keeps it wet, cloth and fur soak it up.
      const soaks={Gloves:{wet:.18},obj_def:{wet:.5},Suit:{wet:.45,grain:2.7,hand:1.35,hair:true}}[o.material.name.match(/^(Gloves|obj_def|Suit)/)?.[1]]
      if(soaks)bloodied(o.material,soaks)
      // Leather catches the light, the satin of the shorts a little less.
      if(/^Gloves/.test(o.material.name))o.material.roughness=.46
      if(/^obj_default/.test(o.material.name))o.material.roughness=.6
      // Bodies come after the floor of the arena, which is laid over the
      // finished ground. Glass, lashes and ground shadows keep their
      // original passes.
      if(!o.material.transparent&&o.renderOrder===0)o.renderOrder=6
      if(o.material.isMeshStandardMaterial){
        const group=/Skin|Body/.test(o.material.name)?1:
          o.material.transparent||/Cornea|Eye|Teeth/.test(o.material.name)?3:2
        o.material.defines={...o.material.defines,LCS_ROSTER_PASS:group}
        catchFirelight(o.material)
        if(!o.material.transparent||o.material.name.endsWith('_ends'))catchStudioLight(o.material)
      }
    })
    progress(++count,names.length)
    return scene
  }))
  // The blue Luchador shares the first model and keeps his place on the list.
  models.splice(7,0,clone(models[0]))
  return models
}

// Only inspect compiler output on a failed link. The normal path uses
// the existing offscreen roster draw with no extra render or readback.
export function warmRoster(renderer,models,draw){
  const previous=renderer.debug.onShaderError
  const rejected=new Set()
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
    const source=gl.getShaderSource(fragment)||''
    const pass=source.match(/#define\s+LCS_ROSTER_PASS\s+(\d+)/)
    if(pass)rejected.add(Number(pass[1]))
    if(previous)previous(gl,program,vertex,fragment)
    else console.error('Shader link failed',pass?.[0]||'',gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment))
  }
  try{
    draw()
  }finally{
    renderer.debug.onShaderError=previous
  }
  if(!rejected.size)return
  // Keep the original textures, normals, alpha settings and skinning.
  // Cloning a standard material drops its custom compile hooks.
  const replacements=new Map()
  for(const model of models)model.traverse(o=>{
    if(!o.isMesh||!rejected.has(o.material.defines?.LCS_ROSTER_PASS))return
    const source=o.material
    if(!replacements.has(source)){
      const standard=source.clone()
      standard.defines={...standard.defines}
      delete standard.defines.LCS_ROSTER_PASS
      replacements.set(source,standard)
    }
    o.material=replacements.get(source)
  })
  if(replacements.size)draw()
}

// Retarget in character space. Both bind poses have different arm angles,
// bone rolls and naming conventions. Preserve the original inverse binds.
function rig(model){
  model.updateMatrixWorld(true)
  const bones=new Map()
  model.traverse(o=>{
    if(o.isBone)bones.set(o.name,{o,q:o.getWorldQuaternion(new Q()),p:o.getWorldPosition(new V())})
  })
  const cc=bones.has('CC_Base_Hip')
  const get=(a,b)=>bones.get(cc?'CC_Base_'+b:a)
  const motion=bindMotion(model,bones,get,cc)
  // The head bone axes differ across the two roster rigs. Retain the
  // bind-space directions so the light follows the final neck pose.
  const headFrame=get('head','Head').q.clone().invert()
  motion.targets.browAxis=new V(0,1,0).applyQuaternion(headFrame)
  motion.targets.noseAxis=new V(0,0,1).applyQuaternion(headFrame)
  // SkeletonUtils copies enumerable user data. The live solver contains
  // references back into this specific skeleton and must stay here.
  Object.defineProperty(model.userData,'contactRig',{value:motion,configurable:true})
  const grips=new Map()
  // Each finger opens and closes between its rest and a fist.
  const fingers=[]
  for(const s of [1,-1]){
    const suffix=s===1?'_l':'_r',prefix=s===1?'L_':'R_'
    const bone=(a,b)=>get(a+suffix,prefix+b)
    const hand=bone('hand','Hand')
    const direction=(a,b)=>b.p.clone().sub(a.p).normalize()
    // Build the fist in the plane of each hand. The two rigs have
    // different thumb rolls, so a shared Euler curl splays one side.
    const palm=new Q().setFromUnitVectors(new V(s,0,0),direction(hand,bone('middle_01','Mid1')))
    for(const digit of ['Index','Mid','Ring','Pinky','Thumb']){
      const nodes=[1,2,3].map(i=>bone((digit==='Mid'?'middle':digit.toLowerCase())+'_0'+i,digit+i))
      let previous=new Q()
      for(let i=0;i<nodes.length;i++){
        const b=nodes[i]
        if(!b)continue
        const thumb=digit==='Thumb'
        const target=thumb
          ?[new V(s*.87,-.46,-.13),new V(s*.77,-.55,-.32),new V(-s*.04,.1,-1)]
          :[new V(s*.19,-1,0),new V(-s,-.25,0),new V(-s*.38,1,0)]
        const from=nodes[i+1]?direction(b,nodes[i+1]):direction(nodes[i-1],b)
        const desired=target[i].normalize().applyQuaternion(palm)
        const delta=new Q().setFromUnitVectors(from,desired)
        const closed=b.o.parent.getWorldQuaternion(new Q()).invert()
          .multiply(previous.clone().invert()).multiply(delta).multiply(b.q).normalize()
        fingers.push([b.o,b.o.quaternion.clone(),closed])
        grips.set(b.o.name,closed)
        previous=delta
      }
    }
  }
  motion.driver=driverRig(model,bones,motion.targets,grips)
  const {smoothstep}=T.MathUtils
  let open=0,before=0
  return (f,t,moving)=>{
    let want=0
    if(f.attack?.kind==='f'){
      // Open the hands on the way in, then close them on the hold.
      const u=f.attack.age/f.attack.duration,caught=f.attack.target.heldBy===f||f.attack.landed
      const near=smoothstep(u,0,.28)*(1-(caught?smoothstep(u,.69,.97):smoothstep(u,.29,.64)))
      want=near*(.84-(f.attack.target.heldBy===f?.68*smoothstep(u,.27,.41):0))
    }
    open=T.MathUtils.lerp(open,want,1-Math.exp(-clamp(t-before,0,.1)*26))
    before=t
    for(const [o,rest,closed] of fingers)o.quaternion.slerpQuaternions(rest,closed,1-open)
    motion.play(f,t,moving)
  }
}

const contact=new T.ShaderMaterial({
  uniforms:{opacity:{value:.42}},
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 point;
    void main(){point=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 point;
    uniform float opacity;
    void main(){gl_FragColor=vec4(.006,.004,.002,opacity*exp(-dot(point,point)*16.));}`
})
const shadowPlane=new T.PlaneGeometry(1.35,1.65).rotateX(-PI/2)
// Anchor a small receiver grid to the ground. Moving the soft centre
// independently keeps the shadow continuous across grid boundaries.
function bodyShadow(root,model){
  const shadow=new T.Mesh(shadowPlane,contact)
  root.add(shadow)
  const grid=new T.PlaneGeometry(2,2,8,8).rotateX(-PI/2)
  const pos=grid.attributes.position,index=grid.index
  const faces=index.array.slice()
  const patch=contact.clone()
  const centre=new V(),offset=new V(),right=new V()
  patch.uniforms.centre={value:centre}
  patch.uniforms.across={value:right}
  patch.vertexShader=`varying vec2 point;
    varying float clearance;
    uniform vec3 centre,across;
    void main(){
      vec4 site=modelMatrix*vec4(position,1.);
      vec2 delta=site.xz-centre.xz;
      point=vec2(dot(delta,across.xz),dot(delta,vec2(-across.z,across.x)))/vec2(1.35,1.65);
      clearance=abs(site.y-centre.y);
      gl_Position=projectionMatrix*viewMatrix*site;
    }`
  patch.fragmentShader=`varying vec2 point;
    varying float clearance;
    uniform float opacity;
    void main(){
      float density=opacity*exp(-dot(point,point)*16.)*(1.-smoothstep(.2,.52,clearance));
      gl_FragColor=vec4(.006,.004,.002,density);
    }`
  // Only sample newly exposed rows as the fighter advances. A fixed
  // quarter-metre lattice also reuses the coastal rock contact cache.
  const levels=new Float32Array(81)
  let col=Infinity,row=Infinity,base=0
  function move(x,z){
    for(let i=0;i<pos.count;i++){
      const u=x+i%9-4,v=z+Math.floor(i/9)-4
      const slot=((u%9+9)%9)+9*((v%9+9)%9)
      if(Math.abs(u-col)>4||Math.abs(v-row)>4)levels[slot]=height(u*.25,v*.25)
      pos.setY(i,levels[slot])
    }
    col=x;row=z;base=pos.getY(40)
    for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)-base)
    let count=0
    for(let i=0;i<faces.length;i+=3){
      const a=pos.getY(faces[i]),b=pos.getY(faces[i+1]),c=pos.getY(faces[i+2])
      // Do not stretch a dark triangle from the lip down to the lake.
      if(Math.max(a,b,c)-Math.min(a,b,c)>.23)continue
      index.array[count++]=faces[i]
      index.array[count++]=faces[i+1]
      index.array[count++]=faces[i+2]
    }
    grid.setDrawRange(0,count)
    pos.needsUpdate=index.needsUpdate=true
    grid.computeBoundingSphere()
  }
  return camera=>{
    if(root.position.distanceToSquared(camera.position)>24*24){
      shadow.geometry=shadowPlane;shadow.material=contact
      shadow.position.set(model.position.x,.028,model.position.z)
      shadow.quaternion.identity()
      return
    }
    centre.set(model.position.x,0,model.position.z).applyQuaternion(root.quaternion).add(root.position)
    right.set(1,0,0).applyQuaternion(root.quaternion)
    const x=Math.round(centre.x*4),z=Math.round(centre.z*4)
    if(x!==col||z!==row)move(x,z)
    shadow.geometry=grid;shadow.material=patch
    shadow.quaternion.copy(root.quaternion).invert()
    offset.set(x*.25,base+.018,z*.25).sub(root.position)
    shadow.position.copy(offset).applyQuaternion(shadow.quaternion)
  }
}
// Project two skinned contact points onto one patch. A grounded toe
// still casts a tight shadow as the heel lifts during the pivot.
const footprint=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{heel:{value:new V()},ball:{value:new V()},touch:{value:new V()}},
  vertexShader:`varying vec2 ground;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      ground=p.xz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader:`varying vec2 ground;
    uniform vec3 heel,ball,touch;
    void main(){
      vec2 axis=ball.xz-heel.xz;
      float u=clamp(dot(ground-heel.xz,axis)/max(.00001,dot(axis,axis)),0.,1.);
      vec3 centre=mix(heel,ball,u);
      float lift=clamp(centre.y,0.,.39);
      vec2 d=ground-centre.xz;
      float radius=.058+.017*u+.43*lift;
      float r=dot(d,d)/(radius*radius);
      float amount=.61*exp(-r)+.24*exp(-.28*r);
      float opacity=amount*(1.-smoothstep(0.,.39,lift));
      vec2 pad=ground-touch.xz;
      float pressure=1.-smoothstep(.005,.074,touch.y);
      float printShade=.81*exp(-dot(pad,pad)/.0038)*pressure;
      opacity+=printShade*(1.-opacity);
      gl_FragColor=vec4(.003,.002,.001,opacity);
    }`
})
function soleShadows(model,root){
  const world=new V(),normal=new V(),rotation=new Q()
  const rig=model.userData.contactRig
  const feet=[]
  rig.targets.feet=feet
  const soles=rig.legs.map(([, ,boot,clearance],i)=>{
    const mark=new T.Mesh(shadowPlane,footprint.clone())
    mark.scale.set(.84,1,.72)
    root.add(mark)
    const {heel,ball,touch}=mark.material.uniforms
    const contact={rear:new V(),front:new V(),ankle:new V(),valid:false,skinned:false}
    feet.push(contact)
    return {boot,clearance,mark,contact,heel:heel.value,ball:ball.value,touch:touch.value,sample:rig.floorPoints[i].sample}
  })
  return (f,camera)=>{
    const near=f.p.distanceToSquared(camera.position)<144
    for(const {boot,clearance,mark,contact,heel,ball,touch,sample} of soles){
      mark.visible=false
      contact.valid=near
      contact.skinned=false
      if(!near)continue
      boot.getWorldPosition(world)
      contact.ankle.copy(world)
      if(world.y-f.p.y>.82){
        // Keep the same two skin samples through extension. Only the
        // ground plane and pressure calculation can be skipped in air.
        contact.skinned=sample(contact.rear,contact.front)
        if(contact.skinned)continue
        contact.rear.copy(world)
        const toe=boot.children.find(b=>b.isBone)
        if(toe)toe.getWorldPosition(contact.front)
        else contact.front.copy(world)
        continue
      }
      contact.skinned=sample(heel,ball,touch,height)
      if(!contact.skinned){
        heel.copy(world);heel.y-=clearance
        ball.set(0,0,.14).applyQuaternion(root.quaternion).add(heel)
        touch.copy(ball)
      }
      // Keep the posed world points before converting the shadow to
      // ground-relative heights. The fight camera uses these same soles.
      contact.rear.copy(heel);contact.front.copy(ball)
      world.lerpVectors(heel,ball,.5)
      const x=world.x,z=world.z,y=height(x,z)
      heel.y-=height(heel.x,heel.z)
      ball.y-=height(ball.x,ball.z)
      touch.y-=height(touch.x,touch.z)
      if(Math.min(heel.y,ball.y)>.39||y<.07||Math.abs(y-f.p.y)>.45)continue
      normal.set(height(x-.1,z)-height(x+.1,z),.2,height(x,z-.1)-height(x,z+.1)).normalize()
      if(normal.y<.66)continue
      mark.visible=true
      world.y=y+.014
      mark.position.copy(root.worldToLocal(world))
      normal.applyQuaternion(rotation.copy(root.quaternion).invert())
      mark.quaternion.setFromUnitVectors(yAxis,normal)
    }
  }
}
// Linear skinning compresses the bend plane but leaves the hinge axis
// intact. Recover the compressed components without widening the knee.
function kneeVolume(targets){
  const centres=targets.legs.map(([,joint])=>joint.getWorldPosition(new V()))
  const upper=targets.legs.map(([hip],i)=>hip.getWorldPosition(new V()).sub(centres[i]))
  const lower=targets.legs.map(([,,foot],i)=>foot.getWorldPosition(new V()).sub(centres[i]))
  const prepare=shader=>{
    shader.uniforms.kneeCentres={value:centres}
    shader.uniforms.kneeUpper={value:upper}
    shader.uniforms.kneeLower={value:lower}
    shader.vertexShader='uniform vec3 kneeCentres[2],kneeUpper[2],kneeLower[2];\n'+shader.vertexShader.replace(
      '#include <skinbase_vertex>',`
        #include <skinbase_vertex>
        #ifdef USE_SKINNING
          // Measure the rest surface before the normal and position
          // paths diverge. Both passes use the same bounded recovery.
          vec3 kneeOffset=vec3(0.);
          mat3 kneeFrame=mat3(0.);
          vec3 bindPoint=(bindMatrix*vec4(position,1.)).xyz;
          vec3 fromLeft=bindPoint-kneeCentres[0];
          vec3 fromRight=bindPoint-kneeCentres[1];
          int limb=dot(fromLeft,fromLeft)<dot(fromRight,fromRight)?0:1;
          vec3 radial=limb==0?fromLeft:fromRight;
          float restRadius=length(radial);
          if(restRadius<.61 && dot(skinWeight,skinWeight)<.9999){
            // Move the pivot onto the shaft of the thigh or shin away
            // from the joint. Fade before the hip and ankle take over.
            bool thighSide=dot(radial,kneeUpper[limb])>0.;
            vec3 shaft=thighSide?kneeUpper[limb]:kneeLower[limb];
            float along=clamp(dot(radial,shaft)/max(.001,dot(shaft,shaft)),0.,1.);
            vec3 spoke=radial-shaft*along*smoothstep(.096,.19,restRadius);
            float shaftMask=(1.-smoothstep(.52,.81,along))*(1.-smoothstep(.32,.41,restRadius));
            vec3 longAxis=normalize(kneeUpper[limb]-kneeLower[limb]);
            vec3 anterior=vec3(0.,0.,1.)-longAxis*longAxis.z;
            anterior*=inversesqrt(max(.001,dot(anterior,anterior)));
            float front=smoothstep(-.073,.037,dot(spoke,anterior));
            float recover=mix(.31,.91,front)*shaftMask*(1.-smoothstep(.14,.20,length(spoke)));
            // Shift the centre of rotation to the ankle as the calf
            // narrows. Protect the heel, sole and forefoot sampled by
            // the contact solver. Each rig supplies its own shin length.
            float ankleMask=0.;
            if(!thighSide){
              vec3 ankleDelta=radial-shaft;
              float aboveAnkle=-dot(ankleDelta,normalize(shaft));
              float collar=smoothstep(.53,.86,along);
              vec3 ankleSpoke=ankleDelta+normalize(shaft)*max(0.,aboveAnkle-.028);
              ankleMask=collar*smoothstep(-.026,.018,aboveAnkle)*
                (1.-smoothstep(.081,.128,length(ankleSpoke)));
              spoke=mix(spoke,ankleSpoke,ankleMask);
              recover=max(recover,.84*ankleMask);
            }
            // The thigh rolls under the pelvis when a kick chambers.
            // Keep the cross section about its own shaft, fading at
            // the hip socket and where both legs share the inseam.
            if(thighSide){
              float separate=abs(length(fromLeft)-length(fromRight));
              float thigh=smoothstep(.35,.68,along)*(1.-smoothstep(.81,1.,along));
              thigh*=smoothstep(.006,.045,separate)*(1.-smoothstep(.15,.205,length(spoke)));
              thigh*=1.-smoothstep(.55,.61,restRadius);
              recover=max(recover,.82*thigh);
            }
            if(recover>.0001){
              mat3 blendRotation=mat3(boneMatX)*skinWeight.x+mat3(boneMatY)*skinWeight.y+
                mat3(boneMatZ)*skinWeight.z+mat3(boneMatW)*skinWeight.w;
              // Polar rotation by bounded iteration. No matrix inversion
              // at deep flexion and no displacement for a rigid rotation.
              mat3 rotation=blendRotation;
              for(int j=0;j<3;j++){
                rotation=rotation*(mat3(1.5)-.5*transpose(rotation)*rotation);
              }
              vec3 correction=(rotation-blendRotation)*spoke;
              float limit=mix(.034,.016,smoothstep(.11,.23,restRadius));
              if(thighSide)limit+=.009*smoothstep(.44,.75,along);
              limit=mix(limit,.011,ankleMask);
              recover*=min(1.,limit/max(.0001,length(correction)));
              kneeOffset=mat3(bindMatrixInverse)*correction*recover;
              kneeFrame=mat3(bindMatrixInverse)*(rotation-blendRotation)*mat3(bindMatrix)*recover;
            }
          }
        #endif
      `).replace('#include <skinnormal_vertex>',`
        #ifdef USE_SKINNING
          vec3 kneeNormal=kneeFrame*objectNormal;
          #ifdef USE_TANGENT
            vec3 kneeTangent=kneeFrame*objectTangent;
          #endif
        #endif
        #include <skinnormal_vertex>
        #ifdef USE_SKINNING
          objectNormal+=kneeNormal;
          #ifdef USE_TANGENT
            objectTangent+=kneeTangent;
          #endif
        #endif
      `).replace('#include <skinning_vertex>',`
        #include <skinning_vertex>
        #ifdef USE_SKINNING
          transformed+=kneeOffset;
        #endif
      `)
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.onBeforeCompile=prepare
  depth.customProgramCacheKey=()=>'knee-volume-depth'
  return {prepare,depth}
}
// Blood on whatever a fighter is made of: skin, gloves, cloth or fur.
const blood=`
  uniform vec3 guardPoints[12];
  // Where the body has been hit, centre and strength.
  uniform vec4 marks[6];
  // Open cuts on the head: the way blood runs and how far it has
  // got. Then blood on the left fist, the right one, and flecks
  // from the other man.
  uniform vec4 runs[3];
  uniform vec3 skull;
  uniform vec3 stained;
  float speck(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float clouds(vec2 p){
    float sum=0.,share=.55;
    for(int i=0;i<3;i++){
      vec2 c=floor(p),u=fract(p);
      u*=u*(3.-2.*u);
      sum+=share*mix(mix(speck(c),speck(c+vec2(1.,0.)),u.x),mix(speck(c+vec2(0.,1.)),speck(c+1.),u.x),u.y);
      share*=.5;p=p*2.13+7.7;
    }
    return sum/.9625;
  }`
// grain is how fine the texture is laid out, hand how big the fist is, and hair
// lets it cling in strands.
const bleeding=({grain=1,hand=1,hair=false}={})=>`
  // Blood wells out of a cut and finds its way down in a few
  // crooked threads. It covers cloth and masks as well as skin.
  if(vViewPosition.z<11.&&stained.x+stained.y+stained.z+runs[0].w+runs[1].w+runs[2].w>0.){
    vec3 bodyPoint=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
    vec2 laid=vMapUv*float(${grain});
    float rag=clouds(laid*61.),thread=clouds(laid*23.+4.7);${hair?`
    // Between the hairs it runs dark, on top of them hardly any stays.
    float strand=dot(diffuseColor.rgb,vec3(.3,.6,.1)),lock=clouds(laid*vec2(210.,64.));
    rag=mix(rag,lock,.45);`:''}
    // Cuts lie on a ball the size of a head, so they show on every
    // face however deep the fist went in.
    vec3 fromSkull=bodyPoint-skull,onBall=skull+normalize(fromSkull)*.115;
    for(int i=0;i<3;i++){
      float ran=runs[i].w;
      if(ran<=0.||dot(fromSkull,fromSkull)>.05)continue;
      vec3 away=onBall-marks[i].xyz;
      float down=dot(away,runs[i].xyz);
      vec3 aside=away-runs[i].xyz*down;
      // Smeared by the glove that made it: torn at the edge, with
      // skin showing through away from the cut itself.
      float from=length(away+runs[i].zxy*.03*(thread-.5));
      float well=max(.002,.011+.06*min(ran,.15)+.05*(rag-.45));
      gore=max(gore,1.-smoothstep(well*.8,well,from));
      gore=max(gore,.62*smoothstep(.56,.66,thread+.4*(rag-.5))*(1.-smoothstep(.02,.055,from)));
      // Narrower the further it has run, and never straight.
      float side=length(aside+runs[i].yzx*.022*(thread-.5)*smoothstep(0.,.05,down));
      float lane=abs(side-.017*step(.5,rag)*smoothstep(.01,.05,down));
      float wide=mix(.015,.0055,clamp(down/max(.001,ran),0.,1.))*(.65+.8*rag);
      gore=max(gore,(1.-smoothstep(wide*.7,wide,lane))*step(0.,down)*(1.-smoothstep(ran*(.72+.28*thread)-.004,ran*(.72+.28*thread),down)));
    }
    float cover=0.;
    for(int i=0;i<2;i++){
      vec3 off=bodyPoint-guardPoints[i*2+1]-(guardPoints[i*2+1]-guardPoints[i*2])*float(${(hand-1)*.45});
      cover=max(cover,stained[i]*(1.-smoothstep(.05,.115,length(off)/float(${hand}))));
    }
    gore=max(gore,smoothstep(.8-.42*cover,.84-.42*cover,.55*rag+.45*thread+.1*cover)*step(.001,cover));
    // Flecks come in bursts, drawn out the way they flew.
    if(stained.z>0.){
      vec2 fine=laid*118.,box=floor(fine);
      float burst=smoothstep(.76-.26*stained.z,.86-.2*stained.z,clouds(laid*6.7+9.1));
      float luck=speck(box),big=speck(box+31.7),lean=9.*clouds(laid*2.1+2.7)+luck;
      vec2 at=fract(fine)-.5-.44*(vec2(speck(box+7.1),speck(box+13.9))-.5);
      at=mat2(cos(lean),sin(lean),-sin(lean),cos(lean))*at;at.x*=.22+.5*speck(box+3.3);
      float drop=.035+.2*pow(big,5.);
      gore=max(gore,step(.5,luck)*step(.35,burst)*(1.-smoothstep(drop*.8,drop,length(at))));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.19,.006,.005),vec3(.06,.0015,.0015),smoothstep(.35,.7,rag))${hair?'*(.45+.9*lock+.35*min(1.,strand*2.))':''},gore*${hair?'(.7+.25*smoothstep(.3,.6,lock))':'.95'});
  }`
const raised=`
  // It stands on the skin, so its edge catches the light.
  if(gore>0.){
    vec3 alongX=dFdx(-vViewPosition),alongY=dFdy(-vViewPosition);
    vec3 r1=cross(alongY,normal),r2=cross(normal,alongX);
    float area=dot(alongX,r1)*faceDirection;
    vec3 slope=sign(area)*(dFdx(gore)*r1+dFdy(gore)*r2);
    normal=normalize(abs(area)*normal-.0011*slope);
  }`
function bloodied(material,stuff){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-blood'+stuff.wet
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.fragmentShader=blood+'\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float gore=0.;
      #ifdef USE_MAP
        ${bleeding(stuff)}
        roughnessFactor=mix(roughnessFactor,float(${stuff.wet}),gore);
      #endif
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      ${raised}
    `)
  }
}
// What a fight does to a body. Marks are carried by the bone they landed on,
// two or three blows to the same spot make one bad bruise.
function wear(targets){
  const marks=Array.from({length:6},()=>new T.Vector4(0,-9,0,0)),worn=new T.Vector2()
  const runs=Array.from({length:3},()=>new T.Vector4()),stained=new T.Vector3(),skull=new V()
  const spots=marks.map((_,i)=>({bone:i<3?targets.head:targets.chest,at:new V(),force:0,ran:0}))
  // Standing straight, this is down for the head.
  const p=new V(),turn=new T.Quaternion(),down=new V(0,-1,0).applyQuaternion(targets.head.getWorldQuaternion(turn).invert())
  // The middle of the head sits a little above its joint.
  const centre=()=>{
    targets.head.getWorldQuaternion(turn)
    return targets.head.getWorldPosition(skull).addScaledVector(p.copy(down).applyQuaternion(turn),-.05)
  }
  let sweat=0,dirt=0
  return {
    marks,worn,runs,stained,skull,
    bruise(point,force,body){
      if(!body)point=point.clone().sub(centre()).setLength(.115).add(skull)
      const own=spots.slice(body?3:0,body?6:3)
      let spot=own.find(s=>s.force&&s.bone.localToWorld(p.copy(s.at)).distanceToSquared(point)<.0064)
      if(!spot){
        spot=own.reduce((a,b)=>b.force<a.force?b:a)
        spot.force=spot.ran=0
        spot.bone.worldToLocal(spot.at.copy(point))
      }
      spot.force=Math.min(1.45,spot.force+force)
      // Hard enough, or often enough in one place, and the skin splits.
      if(!body&&spot.force>.55)spot.ran=Math.max(.012,spot.ran)
      return !body&&spot.force>.55
    },
    // What a bleeding face leaves on the fist, and on whoever stands near.
    stain(fist,amount){stained.setComponent(fist,Math.min(1,stained.getComponent(fist)+amount))},
    spatter(amount){stained.z=Math.min(1,stained.z+amount)},
    bleed(dt){for(const s of spots)if(s.ran)s.ran=Math.min(.06+.1*s.force,s.ran+dt*.025*s.force)},
    sweat(amount){sweat=Math.min(1,sweat+amount)},
    soil(amount){dirt=Math.min(1,dirt+amount)},
    clean(){sweat=dirt=0;stained.set(0,0,0);for(const s of spots)s.force=s.ran=0},
    update(){
      worn.set(sweat,dirt)
      spots.forEach((s,i)=>{
        if(s.force)s.bone.localToWorld(p.copy(s.at))
        else p.set(0,-9,0)
        marks[i].set(p.x,p.y,p.z,s.force)
      })
      centre()
      runs.forEach((r,i)=>r.set(p.x,p.y,p.z,spots[i].ran))
    }
  }
}
function guardLighting(model,targets,wear){
  const knees=kneeVolume(targets)
  const points=Array.from({length:12},()=>new V())
  const incoming=[new T.Vector4(),new T.Vector4()]
  const from=new V(),tip=new V()
  // The final roster slot shares its mesh with the first fighter.
  // Isolate uniforms per actor while reusing the compiled program.
  const materials=new Map()
  model.traverse(o=>{
    // Fit the separate shorts and the underlying leg with the same
    // deformation in the colour and depth passes. Preserve the lining.
    if(!o.isMesh)return
    const shorts=o.isSkinnedMesh&&o.geometry.hasAttribute('hemInset')
    const legwear=o.isSkinnedMesh&&/boot|sock|shin|knee|shoe|calf/i.test(o.material.name)
    const legs=shorts||legwear||/Skin|Body/.test(o.material.name)
    if(!legs&&!/^(Gloves|obj_def|Suit)/.test(o.material.name))return
    if(legs&&o.isSkinnedMesh&&!o.customDepthMaterial)o.customDepthMaterial=knees.depth
    const source=o.material
    if(!materials.has(source)){
      const local=source.clone()
      local.defines={...source.defines}
      local.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile(shader,renderer)
        if(legs)knees.prepare(shader)
        shader.uniforms.guardPoints={value:points}
        shader.uniforms.incoming={value:incoming}
        shader.uniforms.marks={value:wear.marks}
        shader.uniforms.worn={value:wear.worn}
        shader.uniforms.runs={value:wear.runs}
        shader.uniforms.skull={value:wear.skull}
        shader.uniforms.stained={value:wear.stained}
      }
      local.customProgramCacheKey=()=>source.customProgramCacheKey()+(legs?'-knee-volume':'')
      materials.set(source,local)
    }
    o.material=materials.get(source)
  })
  return attackers=>{
    incoming[0].w=0
    for(let i=0;i<2;i++){
      const [,elbow,wrist]=targets.arms[i]
      elbow.getWorldPosition(points[i*2])
      wrist.getWorldPosition(points[i*2+1]).lerp(points[i*2],-.17)
      const [hip,knee,ankle]=targets.legs[i],base=6+i*3
      hip.getWorldPosition(points[base])
      knee.getWorldPosition(points[base+1])
      ankle.getWorldPosition(points[base+2])
    }
    targets.chest.getWorldPosition(points[4])
    targets.head.getWorldPosition(points[5])
    wear.update()
    if(!attackers)return
    let best=.64
    for(const attacker of attackers){
      const a=attacker.attack
      if(!a||a.target?.targets!==targets||a.kind==='f')continue
      const u=a.age/a.duration
      if(u<=.15||u>=.81)continue
      const kick=a.kind==='k'
      const chain=kick?attacker.targets.legs[limb(a)]:attacker.targets.arms[a.cross?1:0]
      chain[2].getWorldPosition(tip)
      const gap=Math.min(tip.distanceToSquared(points[4]),tip.distanceToSquared(points[5]))
      if(gap>=best)continue
      best=gap
      chain[1].getWorldPosition(from)
      const toe=kick&&chain[2].children.find(b=>b.isBone)
      if(toe){
        from.copy(tip)
        toe.getWorldPosition(tip)
      }
      tip.lerp(from,kick?-.23:-.32)
      const weight=T.MathUtils.smoothstep(u,.15,.37)*(1-T.MathUtils.smoothstep(u,.58,.81))
      incoming[0].set(from.x,from.y,from.z,kick?.097:.089)
      incoming[1].set(tip.x,tip.y,tip.z,weight*1.35)
    }
  }
}
// In a one on one the fighters get their own lights, as they would on a set:
// a soft key over each of the camera's shoulders that only fills what the sun leaves
// dark, and a pair of back lights that lift their outline off the scene.
export const studioLight={value:new T.Vector2()}
function catchStudioLight(material){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-studio'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.studioLight=studioLight
    shader.fragmentShader='uniform vec2 studioLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(studioLight.x+studioLight.y>0.){
        vec3 weight=vec3(.24,.67,.09);
        float dim=1.-smoothstep(.45,1.35,dot(outgoingLight,weight)/max(.03,dot(diffuseColor.rgb,weight)));
        // One either side of the camera, so whoever faces right has light on
        // their face as well.
        float keyed=max(0.,max(dot(normal,normalize(vec3(-.5,.6,.62))),.9*dot(normal,normalize(vec3(.62,.38,.69))))*.8+.2);
        // Dark skin needs a larger share to keep its features in the shade.
        outgoingLight+=studioLight.x*dim*keyed*pow(diffuseColor.rgb,vec3(.72))*.9*vec3(1.04,.97,.88);
        float away=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float warm=smoothstep(-.05,.8,dot(normal,normalize(vec3(.8,.42,-.42))));
        float cool=smoothstep(-.05,.8,dot(normal,normalize(vec3(-.8,.42,-.42))));
        // Black curls keep only a thin edge, or the back light greys them.
        #ifdef CURLS
          const float edge=.04;
        #else
          const float edge=.2;
        #endif
        outgoingLight+=studioLight.y*pow(away,2.6)*(diffuseColor.rgb*.8+edge)*
          (warm*vec3(1.,.82,.58)+cool*vec3(.62,.82,1.));
      }
      #include <opaque_fragment>
    `)
  }
}
// The eighth fighter shares the first one's textures. Swap the red kit
// for blue in the shader and leave skin, tattoos and gold trim alone.
function secondColours(model){
  const swapped=new Map()
  model.traverse(o=>{
    if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.transparent)return
    const source=o.material
    if(!swapped.has(source)){
      const local=source.clone()
      local.defines={...source.defines}
      local.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile(shader,renderer)
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec3 kit=diffuseColor.rgb;
          float red=smoothstep(3.1,4.6,kit.r/max(.004,kit.g))*smoothstep(1.9,3.,kit.r/max(.004,kit.b))*smoothstep(.02,.09,kit.r);
          diffuseColor.rgb=mix(kit,vec3(kit.g*.7,kit.r*.27+kit.g*.3,kit.r*1.05),red);
        `)
      }
      local.customProgramCacheKey=()=>source.customProgramCacheKey()+'-second'
      swapped.set(source,local)
    }
    o.material=swapped.get(source)
  })
}
// How far hair, ears or a hat reach above the joint of the head.
function crownOf(model,head){
  const joint=head.getWorldPosition(new V()),p=new V()
  let top=0
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return
    o.skeleton.update()
    for(let i=0,n=o.geometry.attributes.position.count;i<n;i+=7){
      o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld)
      if(p.distanceToSquared(joint)<.25)top=Math.max(top,p.y-joint.y)
    }
  })
  return top
}
export function fighter(scene,id,model){
  const pose=rig(model),root=new T.Group()
  scene.add(root);root.add(model)
  const groundBody=bodyShadow(root,model)
  const bar=new T.Group();root.add(bar);bar.position.y=2.08;bar.visible=!!id
  const line=new T.Mesh(new T.PlaneGeometry(.76,.038),new T.MeshBasicMaterial({color:0xff5148}))
  bar.add(line)
  const f={id,root,bar,hp:100,en:100,cd:0,stun:0,evade:0,block:false,clock:0,attack:null,v:new V(),p:root.position}
  const groundFeet=soleShadows(model,root)
  f.targets=model.userData.contactRig.targets
  f.targets.crown=crownOf(model,f.targets.head)
  f.driver=model.userData.contactRig.driver
  f.wear=wear(f.targets)
  const lightGuard=guardLighting(model,f.targets,f.wear)
  if(id===7)secondColours(model)
  f.lightGuard=lightGuard
  f.align=cam=>{
    model.userData.contactRig.align(f)
    if(f.down==null&&f.fall<=0)model.userData.contactRig.settleKnees?.(f.attack)
    groundFeet(f,cam)
  }
  f.pose=(t,moving,cam,willAlign=false)=>{
    bar.quaternion.copy(root.quaternion).invert().multiply(cam.quaternion)
    line.scale.x=clamp(f.hp/100)
    pose(f,t,moving)
    groundBody(cam)
    if(!willAlign){
      if(f.down==null&&f.fall<=0)model.userData.contactRig.settleKnees?.(f.attack)
      lightGuard();groundFeet(f,cam)
    }
  }
  return f
}
