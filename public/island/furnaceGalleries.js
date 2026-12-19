import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,PI}=Math

// All dimensions are metres. The handrail and ladder repeat at the same
// height on every pier, even where the arches rise to different levels.
export function furnaceGalleries(root,stations,low){
  const iron=0x392d2b,rust=0x955734,edge=0x72554a
  const fixtures=new T.Group()
  root.add(fixtures)
  const steel=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.65})
  const pieces=[]
  const up=new T.Vector3(0,1,0)
  function add(geo,tint,x,y,z){
    const c=new T.Color(tint)
    const rgb=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    pieces.push(geo.translate(x,y,z))
  }
  function box(tint,x,y,z,w,h,d){
    add(new T.BoxGeometry(w,h,d),tint,x,y,z)
  }
  function brace(tint,x,y,z,u,v,w,r){
    const delta=new T.Vector3(u-x,v-y,w-z)
    const bar=new T.CylinderGeometry(r,r,delta.length(),low?5:8)
    bar.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,delta.normalize()))
    add(bar,tint,(x+u)/2,(y+v)/2,(z+w)/2)
  }
  function finish(){
    const geo=mergeGeometries(pieces)
    pieces.length=0
    return geo
  }
  // The cantilever is embedded in the masonry at x=32. Its lower
  // diagonals return to the wall on either side of the hanging load.
  box(iron,30.5,0,0,5.2,.27,9.3)
  for(const s of [-1,1]){
    box(rust,30.5,-.17,s*4.52,5.4,.33,.2)
    brace(edge,28.2,-.25,s*4.52,32.7,-4.37,s*4.52,.19)
    for(const y of [.57,1.15])box(edge,30.28,y,s*4.52,4.46,.074,.074)
    box(iron,29.3,3.55,s*.56,7.88,.46,.24)
    brace(rust,28.23,.1,s*.56,26.8,3.46,s*.56,.19)
    brace(edge,30.8,.1,s*.56,28.23,3.46,s*.56,.15)
    for(const x of [28.23,30.8])box(edge,x,1.72,s*.56,.2,3.48,.2)
    for(const y of [.57,1.15])box(edge,28.06,y,s*2.53,.08,.08,4.04)
    for(let i=0;i<=3;i++)box(iron,28.06,.65,s*(.55+i*1.32),.112,1.16,.112)
    box(edge,31.59,1.97,-2+s*.36,.095,6.1,.095)
  }
  for(let i=0;i<18;i++)box(rust,31.59,.23+i*.28,-2,.11,.08,.75)
  for(const y of [.21,4.88])box(iron,32.19,y,-2,1.32,.19,.91)
  add(new T.CylinderGeometry(.61,.61,.82,16).rotateX(PI/2),rust,26,3.47,0)
  add(new T.CylinderGeometry(.21,.21,1.62,10).rotateX(PI/2),iron,26,3.47,0)
  const platform=finish()

  // A pair of chains with alternating oval links hangs from the sheave. The
  // basket and both strands rotate together about the axle.
  const length=7.6
  for(const s of [-1,1]){
    for(let i=0;i<19;i++){
      const loop=new T.TorusGeometry(.165,.042,low?4:6,low?8:12)
      loop.scale(1,1.62,1).rotateY(i%2?PI/2:0)
      add(loop,i%3?edge:rust,0,-.2-i*.4,s*.32)
    }
    for(const k of [-1,1])brace(rust,0,-length,s*.32,k*.98,-length-1.6,s*.98,.074)
  }
  const bowl=-length-1.6
  for(let i=0;i<16;i++){
    const a=PI*i/8
    brace(iron,1.42*cos(a),bowl,1.42*sin(a),.83*cos(a),bowl-1.54,.83*sin(a),.094)
  }
  for(const h of [0,.24,1.3,1.54]){
    const radius=1.42-.59*h/1.54
    add(new T.TorusGeometry(radius,.105,6,24).rotateX(PI/2),h===0?rust:iron,0,bowl-h,0)
  }
  add(new T.CylinderGeometry(.9,.68,.39,16),iron,0,bowl-1.7,0)
  const cage=finish()
  const bars=cage.attributes.position
  const bounce=[]
  for(let i=0;i<bars.count;i++){
    const y=bars.getY(i)-bowl+.74
    const radius=Math.hypot(bars.getX(i),bars.getZ(i))
    const inside=1-T.MathUtils.smoothstep(radius-1.13-y*.38,-.085,.11)
    const light=(.065+inside*.75)/(1.+y*y*.96)
    bounce.push(light,.116*light,.012*light)
  }
  cage.setAttribute('bounceLight',new T.Float32BufferAttribute(bounce,3))
  const hotIron=steel.clone()
  hotIron.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 bounceLight;varying vec3 reflectedHeat;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n reflectedHeat=bounceLight;')
    shader.fragmentShader='varying vec3 reflectedHeat;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=reflectedHeat;')
  }
  const coal=new T.CylinderGeometry(1.29,.72,1.4,16,5)
  const p=coal.attributes.position
  const heat=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    const crust=sin(7*x+13*z)*cos(8*z+9*y)
    p.setY(i,y+.094*crust)
    const glow=.08+.92*T.MathUtils.smoothstep(crust-.35*y,-.63,.47)
    heat.push(glow,glow*glow,glow)
  }
  coal.setAttribute('color',new T.Float32BufferAttribute(heat,3))
  const fire=new T.MeshBasicMaterial({vertexColors:true})
  // Hang standards from the approach face, clear of the gallery and
  // the loads. The crossbars keep their width as the vault steps down.
  const panels=[]
  const cols=low?16:32,rows=low?20:44
  for(const [index,{z,floor}] of stations.entries()){
    const top=floor+[44,32,25,16][index]
    for(const side of [-1,1]){
      const x=37*side,seed=side*3.13+index*7.7
      const span=[27,19,side===1?4:11,10][index]
      brace(iron,x-4.6,top,z+8,x+4.6,top,z+8,.15)
      for(const end of [-1,1]){
        const post=x+end*4.12
        box(rust,post,top,z+5.52,.68,1.35,2.4)
        brace(iron,post,top,z+5,post,top,z+8,.19)
        brace(edge,post,top-1.6,z+4.3,post,top,z+7.86,.13)
        box(edge,post,top,z+8,.49,.5,.5)
      }
      const sheet=new T.PlaneGeometry(7.5,span,cols,rows)
      const pos=sheet.attributes.position,uv=sheet.attributes.uv
      const indices=[]
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const k=j*(cols+1)+i,u=i/cols,t=j/rows
        const wear=sin(13*u+seed)**8+.48*sin(33*u+seed)**6
        const tear=(index===2?.52:.17)*wear+.21*Math.abs(u-.5)
        // Compress the rows toward each torn edge without folding
        // the last triangles back over the cloth.
        const drop=span*t*(1-tear)/(1-tear+t*tear)
        pos.setXYZ(k,x+7.5*(u-.5),top-drop,z+8)
        uv.setXY(k,u,drop)
        if(i&&j){
          const a=k-cols-2
          indices.push(a,k-1,a+1,k-1,k,a+1)
        }
      }
      sheet.setIndex(indices)
      panels.push(sheet)
    }
  }
  const brackets=new T.Mesh(finish(),steel)
  brackets.castShadow=brackets.receiveShadow=true
  fixtures.add(brackets)
  const gust={value:0}
  const drape=`
    uniform float gust;
    vec3 foldBanner(vec3 p,vec2 cloth){
      float d=cloth.y,u=cloth.x;
      float phase=p.z*.12+sign(p.x)*1.44;
      float wave=gust*1.52-d*.57+phase;
      float loose=1.-exp(-d*.17);
      float sway=sin(wave+.64*sin(u*6.+wave));
      float pleat=sin(u*19.+.8*sway+phase)+.33*sin(u*32.-wave);
      p.z+=loose*(1.34+.85*sway+.52*pleat);
      p.x+=loose*(.46*sin(wave*.67)+.22*sway);
      p.y+=loose*(.29+.22*sway);
      return p;
    }
  `
  function moveCloth(shader){
    shader.uniforms.gust=gust
    shader.vertexShader=drape+shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=foldBanner(position,uv);')
  }
  const fabric=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.94})
  fabric.onBeforeCompile=shader=>{
    moveCloth(shader)
    shader.vertexShader='varying vec2 weave;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      weave=uv;
      vec3 across=foldBanner(position+vec3(.04,0.,0.),uv+vec2(.04/7.5,0.))-foldBanner(position,uv);
      vec3 down=foldBanner(position-vec3(0.,.04,0.),uv+vec2(0.,.04))-foldBanner(position,uv);
      vec3 objectNormal=normalize(cross(down,across));
    `)
    shader.fragmentShader='varying vec2 weave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float hem=abs(weave.x-.5)*7.5;
      float cut=weave.y-.86*hem;
      float aa=max(.024,fwidth(cut));
      float stitch=min(abs(hem-3.39),abs(hem-3.09)+.055);
      float chevron=min(abs(cut-1.65),abs(cut-3.04));
      float trim=1.-smoothstep(-aa,aa,min(stitch-.098,max(chevron-.29,hem-2.67)));
      float ash=.65+.23*sin(weave.x*18.+.8*sin(weave.y))+.12*cos(weave.y*2.+hem);
      diffuseColor.rgb=mix(vec3(.34,.024,.016),vec3(.89,.46,.126),trim)*ash;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.28,.11,.056);
    `)
  }
  const cloth=new T.Mesh(mergeGeometries(panels),fabric)
  cloth.geometry.computeBoundingSphere()
  cloth.geometry.boundingSphere.radius+=4
  cloth.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  cloth.customDepthMaterial.onBeforeCompile=moveCloth
  cloth.castShadow=cloth.receiveShadow=true
  fixtures.add(cloth)
  const pendulums=[],decks=[]
  for(const [index,{z,floor}] of stations.entries()){
    for(const side of [-1,1]){
      const y=floor+[19,15,12,13][index]
      const deck=new T.Mesh(platform,steel)
      deck.position.set(0,y,z)
      deck.rotation.y=side<0?PI:0
      deck.receiveShadow=true
      fixtures.add(deck)
      decks.push(deck)
      // The broken span lost a basket when the upper courses fell.
      if(index===2&&side>0)continue
      const load=new T.Group()
      load.position.set(26*side,y+3.47,z)
      const embers=new T.Mesh(coal,fire)
      embers.position.y=bowl-.77
      load.add(new T.Mesh(cage,hotIron),embers)
      fixtures.add(load)
      pendulums.push({load,offset:z+side*2.2})
    }
  }
  return (time,eyeZ,near)=>{
    fixtures.visible=near&&eyeZ> -110
    if(!fixtures.visible)return
    gust.value=time
    fire.color.setRGB(3.1+.36*sin(time*7.7),.38+.086*sin(time*5.31)+.032*sin(time*19),.018)
    for(const deck of decks)deck.visible=Math.abs(deck.position.z-eyeZ)<(low?330:580)
    for(const {load,offset} of pendulums){
      load.visible=Math.abs(load.position.z-eyeZ)<(low?330:580)
      if(!load.visible)continue
      const phase=time*Math.sqrt(9.81/(length+2.3))+offset
      load.rotation.x=.066*sin(phase)+.013*sin(phase*.39)
    }
  }
}
