import {crownLight} from './woodland.js'
import * as T from 'three'
import {outerHeight,mountainAir,inletRadius,behindRim,clearingMargin} from './highlands.js'
import {reefHeight} from './headlands.js'
import {onRoad} from './roads.js'
import {lookoutX,lookoutZ} from './eastwatch.js'

const {sin,cos,hypot,floor}=Math
const stems=new Map()
const key=(x,z)=>x*1024+z

export function pineContact(p,pad,resolve=false){
  if(p.x*p.x+p.z*p.z<376*376)return false
  const i=floor(p.x/12),j=floor(p.z/12)
  let hit=false
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
    const bin=stems.get(key(a,b))
    if(!bin)continue
    for(const tree of bin){
      const x=p.x-tree.x,z=p.z-tree.z,r=pad+.24*tree.scale
      if(x*x+z*z>=r*r)continue
      if(!resolve)return true
      const d=hypot(x,z)
      p.x=tree.x+(d?x/d:1)*r
      p.z=tree.z+(d?z/d:0)*r
      hit=true
    }
  }
  return hit
}

// Fold each spray along its stem and lift the new growth at its tip.
// At distance retain the split skirts and sunlit edges in solid geometry.
function crown(close){
  const pos=[],uv=[],rgb=[],indices=[]
  function point(x,y,z,u,v,c){
    pos.push(x,y,z);uv.push(u,v);rgb.push(...c)
  }
  for(let k=0;k<(close?11:5);k++){
    const t=k/(close?10:4),y=5+10*t,r=3.25-2.67*t
    const count=close?8:9
    for(let i=0;i<count;i++){
      const n=pos.length/3,a=i*2*Math.PI/count+k*2.39
      const length=r*(.94+.14*sin(i*7+k*4)+.092*cos(a*3+k)),h=y+.38*cos(a*7+k)
      const dx=cos(a),dz=sin(a)
      if(close){
        for(let row=0;row<3;row++){
          const v=row/2,d=length*v
          for(let col=-1;col<=1;col++){
            const w=col*length*.46
            const rise=v*(1.9*t-.85)-.47*sin(v*Math.PI)-.34*Math.abs(col)
            const c=.42+.42*v+.22*t
            point(d*dx-w*dz,h+rise,d*dz+w*dx,(col+1)/2,v,[.46*c,.84*c,.61*c])
          }
        }
        for(const m of [n,n+1,n+3,n+4])indices.push(m,m+3,m+1,m+1,m+3,m+4)
      }else{
        // Overlap the whorls to keep the centre dense. Break up the
        // skirt around each tip instead of drawing five regular cones.
        const shade=.47+.42*t+.18*cos(3*a+k)
        const cap=k===4?16.15:y+3.45
        point(0,cap,0,0,0,[.05*shade,.122*shade,.067*shade])
        for(const b of [-.42,0,.42]){
          const d=length*(b ? .79 : 1)
          const edge=shade*(b?.92:1.28)
          const drop=b?.26+.18*sin(a*5):1.24-.92*t
          point(d*cos(a+b),h-drop,d*sin(a+b),0,0,[.071*edge,.168*edge,.084*edge])
        }
        indices.push(n,n+2,n+1,n,n+3,n+2)
      }
    }
  }
  if(!close){
    for(let i=0;i<4;i++){
      const n=pos.length/3
      for(const a of [i*Math.PI/2,(i+1)*Math.PI/2]){
        point(.28*cos(a),-.8,.28*sin(a),0,0,[.074,.042,.026])
        point(.16*cos(a),7,.16*sin(a),0,0,[.034,.024,.016])
      }
      indices.push(n,n+1,n+2,n+1,n+3,n+2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

export function pineWoods(scene,bark,map,wind,low,terrain,benches=[]){
  const leaves=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.315,alphaToCoverage:!low})
  const distant=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const depth=new T.MeshDepthMaterial({map,alphaTest:.315,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
  const near=low?86:142,blend=low?36:58,horizon=terrain.pineRange
  const ranges={value:new T.Vector4(near,near+blend,horizon*.78,horizon)}
  for(const material of [leaves,distant,bark,depth]){
    material.onBeforeCompile=s=>{
      s.uniforms.pineTime=wind
      s.vertexShader='varying vec3 hillside;uniform float pineTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        // Adjacent trees share exposure to the prevailing coastal wind.
        // Bend the trunk and both crown meshes in the same world direction.
        // The first two metres stay plumb at the collision cylinder.
        float pineExposure=.5+.25*sin(root.x*.037+root.z*.021)+.25*cos(root.z*.054);
        float growth=length(instanceMatrix[1].xyz);
        float girth=length(instanceMatrix[0].xyz);
        float skirt=smoothstep(.1024,1.82,dot(position.xz,position.xz))*(1.-smoothstep(4.,13.,position.y));
        float thicket=1.-smoothstep(.46,1.38,growth);
        float habit=sin(dot(root.xz,vec2(.71,.34)));
        transformed.y+=skirt*max(.95-position.y,.83*habit-1.68*thicket);
        transformed.xz*=1.+skirt*(.14*thicket-.094*habit);
        // The lower skirts lean away from the prevailing wind. Keep
        // branch tips irregular in both representations of the tree.
        float branch=smoothstep(.15,1.35,length(position.xz));
        float whorl=sin(root.x*.31+root.z*.47+position.y*1.63);
        float spray=sin(dot(position.xz,vec2(1.43,-1.82))+habit*3.);
        transformed.xz*=1.+branch*(.13*whorl+.16*spray);
        transformed.y+=branch*(.32*spray+.19*whorl);
        vec2 drift=vec2(.94,.34);
        vec2 localWind=vec2(dot(instanceMatrix[0].xz,drift),dot(instanceMatrix[2].xz,drift));
        float bend=max(0.,transformed.y*growth-2.);
        transformed.xz+=localWind*(bend*bend*(.0007+.0054*pineExposure*pineExposure)/(girth*girth));
        float phase=dot(root.xz,vec2(.13,.21))+pineTime*1.3;
        transformed.x+=.001*position.y*position.y*(sin(phase)+.22*sin(phase*2.8));
        hillside=(instanceMatrix*vec4(transformed,1.)).xyz;
      `)
      if(material===depth)return
      if(material===leaves)crownLight(s)
      // Both representations see the same root and screen sample. A
      // pixel belongs to one or the other during the handover.
      s.uniforms.pineRanges=ranges
      s.vertexShader='uniform vec4 pineRanges;varying vec2 pineFade;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        float pineRange=distance(cameraPosition,root);
        pineFade=vec2(smoothstep(pineRanges.x,pineRanges.y,pineRange),
                      smoothstep(pineRanges.z,pineRanges.w,pineRange));
        if(${material===distant?'pineFade.x<=0.||pineFade.y>=1.':'pineFade.x>=1.'})
          gl_Position=vec4(2.,2.,2.,1.);
      `)
      s.fragmentShader='varying vec3 hillside;varying vec2 pineFade;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        float pineSample=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
        ${material===distant?
          'if(pineSample>=pineFade.x||pineSample<pineFade.y)discard;':
          'if(pineSample<pineFade.x)discard;'}
      `).replace('#include <fog_fragment>',`
        float airLift=6.;
        ${mountainAir}
      `)
    }
  }
  const trunk=new T.CylinderGeometry(.035,.27,15,7).translate(0,6.8,0)
  const detail=crown(true),silhouette=crown(false)
  const tiles=new Map()
  const westernTrees=[]
  const treeLine=(x,z)=>151+21*sin(.023*z+.012*x)+11*cos(.061*z-.024*x)
  stems.clear()
  let seed=13973
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  function stand(cx,cz,rx,rz,count,ledge=false,coastal=false,onTrail=null,gully=false){
    for(let k=0;k<count;k++){
      const a=random()*6.283185,d=Math.sqrt(random())
      const x=cx+rx*d*cos(a),z=cz+rz*d*sin(a)
      const r=hypot(x,z),base=outerHeight(x,z)
      const y=ledge?reefHeight(x,z):base
      if(r<(coastal?388:414)||y<1.6||r>3120)continue
      if(gully){
        // Leave the exposed ridges and the open shore above the ford
        // bare. End each stand against the rock, below the skyline.
        const limit=treeLine(x,z)
        if(y<8||y>limit||Math.abs(outerHeight(x-3,z)-y)>1.65||
          Math.abs(outerHeight(x,z-3)-y)>1.65)continue
      }
      if(coastal&&!ledge){
        // Bare gravel on the tidal flats and across the fords. Keep
        // roots back from the crumbling downhill edge of each bank.
        if(y<2.8||y>16||Math.abs(x)<72||Math.abs(sin(5*Math.atan2(x,z)))<.17)continue
        if(Math.min(outerHeight(x-1,z),outerHeight(x+1,z),
          outerHeight(x,z-1),outerHeight(x,z+1))<y-.53)continue
      }
      if(ledge){
        // Only root trees on exposed benches. Sample the same mesh
        // triangles used by the fighters, including the downhill side.
        if(y<base+.6||y<5||r>925||onTrail?.(x,z))continue
        if(Math.abs(reefHeight(x-2,z)-y)>1.16||Math.abs(reefHeight(x,z-2)-y)>1.16||
           Math.abs(reefHeight(x+2,z)-y)>1.16||Math.abs(reefHeight(x,z+2)-y)>1.16)continue
      }else if(r<940&&reefHeight(x,z)>y-.4)continue
      if(hypot(x+2250,z+312)<11||hypot(x-2821,z+156)<11||hypot(x-104,z-2938)<11)continue
      if(x>-2250&&x<-1980&&Math.abs(z+312-(x+2250)*.139-4*sin(.048*x))<5)continue
      if(!ledge&&(Math.abs(outerHeight(x+2,z)-y)>1.65||Math.abs(outerHeight(x,z+2)-y)>1.65))continue
      if(onRoad(x,z)||pineContact({x,z},coastal?3.2:gully?5.4:4.6))continue
      const tree={x,y,z,scale:.72+random()*.81,angle:random()*6.28,tint:.71+random()*.4}
      // Short, wind-pruned crowns on exposed shelves above the sound.
      // Use the same scale for trunk collision and the distant canopy.
      const ridge=x< -686&&x> -1530&&Math.abs(z)<690&&y>96
      if(ridge){
        const exposure=T.MathUtils.smoothstep(y+15*sin(.028*z+.017*x),96,185)
        tree.scale*=1-.62*exposure
        tree.tint*=1+.19*exposure
      }
      if(ledge)tree.scale*=.73
      if(coastal){
        const shelter=T.MathUtils.smoothstep(r-inletRadius(Math.atan2(x,z)),-16,48)
        tree.scale*=ledge?.72:.39+.34*shelter
        tree.tint*=1.14-.19*shelter
        tree.coastal=true
      }
      const cell=key(floor(x/12),floor(z/12)),tile=key(floor(x/144),floor(z/144))
      const bank=x< -375&&x> -882&&Math.abs(z)<420
      if(!ledge&&(bank||ridge))westernTrees.push({tree,cell,tile,bank,ridge})
      for(const [grid,id] of [[stems,cell],[tiles,tile]]){
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(tree)
      }
    }
  }
  for(const z of [-365,-257,-126,-49,92,198,344])stand(-520-90*random(),z,148,55,94)
  for(const [x,z] of [[-2250,-312],[-1620,112],[-1070,-271],[2821,-156],[104,2938]]){
    stand(x,z,107,81,172)
    for(let i=0;i<19;i++)stand(x+random()*860-430,z+random()*590-295,74+random()*92,40+random()*45,81)
  }
  // Follow the bends beyond the north bridge. Leave the outside of
  // each bend open so the road and the summit reappear between stands.
  for(const [x,z,rx,rz,count] of [
    [35,-518,65,57,58],[-146,-537,62,41,46],
    [-198,-674,78,112,118],[-63,-732,54,76,71],
    [31,-851,94,58,66],[-149,-956,84,53,62],
    [88,-1003,57,47,37]
  ])stand(x,z,rx,rz,count)
  // Populate the raised shelves last to preserve the mainland layout.
  for(const [x,z,rx,rz] of [[-592,98,93,65],[-637,-254,89,61],[-410,-566,127,51],
    [592,-202,67,44],[578,299,103,71],[-306,598,121,58]]){
    stand(x,z,rx,rz,138,true)
  }
  // Follow the scalloped inlet in broken groups. The shorter, wider
  // seaward trees give way to the established stands above the beach.
  for(let i=0;i<48;i++){
    const a=(i+.64*random())*Math.PI/24
    const shore=inletRadius(a)
    if(shore<360||Math.abs(sin(a))<.2)continue
    const size=12+random()*15
    for(let j=0;j<3;j++){
      const bearing=a+.054*j,r=Math.max(397,inletRadius(bearing)+j*13+random()*14-8)
      stand(r*sin(bearing),r*cos(bearing),size,size*.78,14,false,true)
    }
  }
  // Use the exposed shelf test on the rock itself. The mainland
  // surface at these roots can be several metres under water.
  for(const [x,z,onTrail] of benches)stand(x,z,5.8,4.5,32,true,true,onTrail)
  // Follow the foot of the four western scarps with uneven fingers
  // of forest. A separate final pass preserves all earlier positions.
  for(const [z0,lean,width] of [[-352,.34,57],[-201,-.21,48],[-68,.18,39],
    [109,-.24,68],[238,.31,52],[387,-.16,44]]){
    for(let i=0;i<10;i++){
      const x=-646-i*45+random()*23
      const z=z0+lean*(x+760)+19*sin(.027*x+z0)+13*cos(.046*x-.07*z0)
      const breadth=width*(.43+.64*random())
      stand(x,z,49,breadth,52,false,false,null,true)
    }
  }
  // Let three winding clearings descend from the western ridges.
  // Thin after seeding so rejected neighbours and the random sequence
  // in the other districts stay unchanged. Keep the rock benches intact.
  for(const {tree,cell,tile,bank,ridge} of westernTrees){
    const {x,y,z,angle}=tree
    const inland=-x-440
    const shelter=bank?T.MathUtils.smoothstep(inland,-80,6)*(1-T.MathUtils.smoothstep(inland,295,442)):0
    const edge=bank?T.MathUtils.smoothstep(clearingMargin(x,z),-4,23):1
    // Older mainland stands cross the same scarps as the gully trees.
    // Thin both over the last 22 metres below the wind-exposed crest.
    const cover=ridge?T.MathUtils.smoothstep(treeLine(x,z)-y,0,22):1
    const growth=cover*(1-shelter*(1-edge))
    if(growth<.08+.68*(angle/6.28)){
      for(const [grid,id] of [[stems,cell],[tiles,tile]]){
        const group=grid.get(id)
        group.splice(group.indexOf(tree),1)
        if(!group.length)grid.delete(id)
      }
      continue
    }
    if(!bank)continue
    // Young stands on exposed edges share lighter, lower crowns.
    // Retain the individual variation inside each group.
    const standAge=.5+.27*cos(.047*x+.062*z)+.23*sin(.036*x-.085*z)
    const age=T.MathUtils.lerp(1,(.68+.46*standAge)*(.48+.52*edge),shelter)
    tree.scale*=age
    tree.tint*=1+.34*(1-age)
  }
  // Cut the lookout clearing after seeding the woods so the rest of
  // the island keeps its tree positions. Clear both collision and art.
  for(const [grid,size] of [[stems,12],[tiles,144]]){
    for(let i=floor((lookoutX-14)/size);i<=floor(2826/size);i++){
      for(let j=floor((lookoutZ-15)/size);j<=floor((lookoutZ+14)/size);j++){
        const id=key(i,j),trees=grid.get(id)
        if(!trees)continue
        const kept=trees.filter(({x,z})=>hypot(x-lookoutX,z-lookoutZ)>13&&
          !(x>=lookoutX&&x<=2821&&Math.abs(z-lookoutZ+(x-lookoutX)*10/39)<4))
        if(kept.length)grid.set(id,kept)
        else grid.delete(id)
      }
    }
  }
  const batches=[],dummy=new T.Object3D(),color=new T.Color()
  for(const trees of tiles.values()){
    const wood=new T.InstancedMesh(trunk,bark,trees.length)
    const needles=new T.InstancedMesh(detail,leaves,trees.length)
    const far=new T.InstancedMesh(silhouette,distant,trees.length)
    needles.customDepthMaterial=depth
    const bounds=new T.Box3()
    trees.forEach(({x,y,z,angle,scale,tint,coastal},i)=>{
      // Young trees fill gaps below the older crowns. Keep trunk
      // diameter and the existing collision radius unchanged.
      const maturity=.5+.5*sin(x*1.71+z*2.35)
      const height=scale*(.52+.55*Math.sqrt(maturity))*(coastal?.79:1)
      const spread=scale*(1.36-.32*maturity+.09*cos(z))*(coastal?1.19:1)
      terrain.registerPine(x,y,z,spread,height)
      dummy.position.set(x,y,z);dummy.rotation.y=angle;dummy.scale.set(spread,height,spread)
      bounds.expandByPoint(dummy.position)
      dummy.updateMatrix()
      const sun=.5+.5*cos(.081*x-.032*z)
      for(const mesh of [needles,far]){
        mesh.setMatrixAt(i,dummy.matrix)
        mesh.setColorAt(i,color.setRGB(tint*(.81+.42*sun),tint*(.89+.19*sun),tint*(1.09-.36*sun)))
      }
      dummy.scale.set(scale,height,scale)
      dummy.updateMatrix()
      wood.setMatrixAt(i,dummy.matrix)
      wood.setColorAt(i,color.setRGB(tint,tint,.93*tint))
    })
    wood.receiveShadow=needles.receiveShadow=true
    wood.castShadow=needles.castShadow=true
    wood.visible=needles.visible=far.visible=false
    scene.add(wood,needles,far)
    far.computeBoundingSphere()
    // Include displaced tips in the frustum and batch distance tests.
    far.boundingSphere.radius+=8
    needles.boundingSphere=far.boundingSphere.clone()
    wood.boundingSphere=far.boundingSphere.clone()
    // Include both crown representations and the wind displacement.
    bounds.expandByVector(new T.Vector3(14,32,14))
    batches.push({wood,needles,far,bounds})
  }
  terrain.finishWoods()
  return (eye,tour)=>{
    ranges.value.z=tour?40000:horizon*.78
    ranges.value.w=tour?41000:horizon
    for(const {wood,needles,far,bounds} of batches){
      if(!tour&&behindRim(eye,bounds)){
        wood.visible=needles.visible=far.visible=false
        continue
      }
      const sphere=far.boundingSphere
      const distance=sphere.center.distanceTo(eye)
      const d=distance-sphere.radius
      needles.visible=d<near+blend
      far.visible=distance+sphere.radius>near&&(tour||d<horizon)
      wood.visible=needles.visible
      wood.castShadow=d<110
    }
  }
}
