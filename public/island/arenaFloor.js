import * as T from 'three'

// What they fight on. Each stage paints its own floor over the island's
// ground, with the fist in the middle and the name facing the camera.
// Drawn in metres from the middle, +y toward the camera.
const span=11.8
const edge=5.5
const {PI,cos,sin}=Math
const images=new Map()
function picture(path){
  if(!images.has(path)){
    const o=new Image()
    o.src=path
    images.set(path,o.decode().then(()=>o).catch(()=>{images.delete(path);return null}))
  }
  return images.get(path)
}
const ground=name=>picture('/island/'+name+'_Diffuse.webp')
// The same scuffs every time, so a rematch looks like the same place.
function seeded(n){
  return ()=>{
    n=n+0x6D2B79F5|0
    let t=Math.imul(n^n>>>15,1|n)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function octagon(c,r){
  c.beginPath()
  for(let i=0;i<8;i++)c.lineTo(r*sin((i+.5)*PI/4),r*cos((i+.5)*PI/4))
  c.closePath()
}
function ring(c,r){c.beginPath();c.arc(0,0,r,0,2*PI)}
function fill(c,image,size,mode='source-over',strength=1){
  if(!image)return
  const p=c.createPattern(image,'repeat')
  p.setTransform(new DOMMatrix().scale(size/image.width))
  c.save()
  c.globalCompositeOperation=mode;c.globalAlpha=strength
  c.fillStyle=p;c.fillRect(-6,-6,12,12)
  c.restore()
}
function tint(c,colour,mode='multiply',strength=1){
  c.save()
  c.globalCompositeOperation=mode;c.globalAlpha=strength
  c.fillStyle=colour;c.fillRect(-6,-6,12,12)
  c.restore()
}
function outline(c,path,r,width,colour){
  path(c,r);c.lineWidth=width;c.strokeStyle=colour;c.stroke()
}
// Worn paint: the fist in the middle and the name on the far side, both
// facing the camera.
function brand(c,{fist,name},strength){
  c.save()
  c.globalAlpha=strength
  for(const [image,w,y] of [[fist,2,0],[name,3.4,-3.4]]){
    if(!image)continue
    const h=w*image.height/image.width
    c.drawImage(image,-w/2,y-h/2,w,h)
  }
  c.restore()
}
function scuffs(c,random,count,colour){
  c.save()
  c.strokeStyle=colour;c.lineCap='round'
  for(let i=0;i<count;i++){
    const a=random()*2*PI,r=4.6*Math.sqrt(random()),turn=random()*2*PI
    c.globalAlpha=.25+.75*random();c.lineWidth=.012+.05*random()*random()
    c.beginPath();c.arc(r*sin(a),r*cos(a),.2+1.1*random(),turn,turn+.25+.7*random());c.stroke()
  }
  c.restore()
}
// Keep the floor inside its edge. A soft edge melts into the ground.
function trim(c,path,r,soft=0){
  c.save()
  c.globalCompositeOperation='destination-in'
  if(soft){
    const g=c.createRadialGradient(0,0,r-soft,0,0,r)
    g.addColorStop(0,'#000');g.addColorStop(.5,'#000a');g.addColorStop(1,'#0000')
    c.fillStyle=g;c.fillRect(-6,-6,12,12)
  }else{path(c,r);c.fillStyle='#000';c.fill()}
  c.restore()
}
function boards(c,random,width,dark){
  for(let y=-6;y<6;y+=width){
    c.fillStyle=random()<.5?'#fff':'#000'
    c.globalAlpha=.02+.09*random()
    c.fillRect(-6,y,12,width)
    c.globalAlpha=1
    c.fillStyle=dark;c.fillRect(-6,y,12,.018)
    for(let x=-6+3*random();x<6;x+=2.2+1.4*random())c.fillRect(x,y,.016,width)
  }
}
// Resort lawn, Iron bridge, Volcano hill and Lakeside fight on the grass.
const floors=[null,
  // Palm beach: dry sand, raked by the wind.
  {maps:['coast_sand_01'],draw(c,[sand]){
    fill(c,sand,1.9);tint(c,'#e8c78f','overlay',.7);tint(c,'#fff1d2','soft-light',.6)
    for(let r=-9;r<9;r+=.13){
      for(const [y,colour] of [[0,'#6b4a2430'],[.05,'#fff3d230']]){
        c.beginPath()
        for(let x=-6;x<=6;x+=.15)c.lineTo(x,r+y+.3*x+.11*sin(x*1.7+r*.6)+.05*sin(x*4.1-r*1.3))
        c.lineWidth=.045;c.strokeStyle=colour;c.stroke()
      }
    }
    trim(c,ring,5.85,1.6)
  }},
  // Palmy Row: a painted boardwalk stage.
  {maps:['brown_planks_03'],draw(c,[wood],marks,random){
    fill(c,wood,2);tint(c,'#f3cf9a','overlay',.55)
    boards(c,random,.24,'#2a1709a0')
    outline(c,octagon,5.12,.72,'#0f8f8ad0')
    outline(c,octagon,4.74,.09,'#fff2d6')
    outline(c,octagon,5.44,.16,'#fff2d6')
    outline(c,ring,1.8,.1,'#e4572edd')
    brand(c,marks,.5)
    fill(c,wood,2,'soft-light',.5)
    scuffs(c,random,70,'#2a170930')
    trim(c,octagon,edge)
  }},
  null,
  // Ripped Road gym: a competition mat.
  {maps:['damaged_plaster'],draw(c,[grain],marks,random){
    c.fillStyle='#c6cacb';c.fillRect(-6,-6,12,12)
    outline(c,octagon,5.15,.9,'#c8202b')
    outline(c,octagon,4.68,.07,'#14181c')
    outline(c,ring,1.9,.12,'#c8202b')
    c.fillStyle='#14181c18'
    for(let i=-3;i<=3;i++){c.fillRect(i*1.55-.008,-6,.016,12);c.fillRect(-6,i*1.55-.008,12,.016)}
    c.save()
    c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle'
    c.font="italic .52px Anton,Impact,'Arial Narrow',sans-serif"
    for(let i=0;i<8;i++){c.fillText(i%2?'LAST CHAD STANDING':'RIPPED ROAD',0,4.79);c.rotate(PI/4)}
    c.restore()
    brand(c,marks,.3)
    fill(c,grain,2.6,'multiply',.28)
    scuffs(c,random,120,'#39434b40')
    trim(c,octagon,edge)
  }},
  null,
  // The Quay: painted dock concrete.
  {maps:['cracked_concrete'],draw(c,[cement],marks,random){
    fill(c,cement,1.7);tint(c,'#dfe6ea','soft-light',.9)
    c.save();octagon(c,4.7);c.clip()
    tint(c,'#2e86b8','source-over',.82);fill(c,cement,1.7,'overlay',.5)
    c.restore()
    outline(c,octagon,4.74,.13,'#ffd12e')
    outline(c,ring,1.85,.1,'#f4f7f8')
    brand(c,marks,.32)
    fill(c,cement,1.7,'soft-light',.4)
    scuffs(c,random,90,'#e9eef140')
    trim(c,octagon,edge)
  }},null
]
// A disc that follows the ground. It is drawn after everything the island
// lays down and before the fighters, and only its depth is pulled forward,
// so paving and worn grass can't show through and feet never sink in.
function disc(height,x,z){
  const across=64,out=18,r=span/2,position=[],uv=[],index=[]
  for(let i=0;i<=out;i++)for(let j=0;j<=across;j++){
    const a=j/across*2*PI,d=r*i/out,px=d*sin(a),pz=d*cos(a)
    position.push(px,height(x+px,z+pz),pz)
    uv.push(.5+px/span,.5+pz/span)
    if(i&&j){
      const n=i*(across+1)+j,m=n-across-1
      index.push(m-1,n-1,n,m-1,n,m)
    }
  }
  return {position,uv,index}
}
export function arenaFloor(scene,height,low){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1
  const paint=new T.CanvasTexture(canvas),turn={value:new T.Vector2(1,0)}
  paint.colorSpace=T.SRGBColorSpace
  paint.flipY=false
  paint.anisotropy=low?4:8
  const material=new T.MeshStandardMaterial({map:paint,roughness:.74,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor})
  material.onBeforeCompile=s=>{
    s.uniforms.turn=turn
    s.vertexShader='uniform vec2 turn;\n'+s.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        vMapUv=mat2(turn.x,turn.y,-turn.y,turn.x)*(uv-.5)+.5;`)
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 nearer=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.5,.34/length(mvPosition.xyz))),1.);
        gl_Position.z=nearer.z/nearer.w*gl_Position.w;`)
    s.fragmentShader='uniform vec2 turn;\n'+s.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        const vec3 lum=vec3(.3,.59,.11);
        vec2 slope=vec2(dot(textureLod(map,vMapUv+vec2(.0009,0.),0.).rgb,lum),dot(textureLod(map,vMapUv+vec2(0.,.0009),0.).rgb,lum))-dot(diffuseColor.rgb,lum);
        slope=slope*mat2(turn.x,turn.y,-turn.y,turn.x)*(1.-smoothstep(3.,11.,vViewPosition.z));
        normal=normalize(normal-mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*1.2);`)
  }
  const mesh=new T.Mesh(new T.BufferGeometry(),material)
  mesh.renderOrder=5
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.visible=false
  scene.add(mesh)
  let shown=-1,due=0
  function place(x,z){
    if(mesh.position.x===x&&mesh.position.z===z&&mesh.geometry.index)return
    const {position,uv,index}=disc(height,x,z),g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(index)
    g.computeVertexNormals()
    mesh.geometry.dispose()
    mesh.geometry=g
    mesh.position.set(x,0,z)
  }
  return {
    // The picture stays while a rematch or the next round uses the same one.
    has:stage=>!!floors[stage],
    async lay(stage,x,z){
      const mine=++due
      mesh.visible=false
      if(!floors[stage])return
      place(x,z)
      mesh.visible=shown===stage
      if(shown===stage)return
      const {maps,draw}=floors[stage]
      const [fist,name,...grounds]=await Promise.all([picture('/media/fa645b0b-fcbe-46f6-9054-45d5ab0929d6.png'),
        picture('/island/last-chad-standing.png'),...maps.map(ground)])
      if(mine!==due)return
      const size=low?1024:2048
      if(canvas.width!==size){canvas.width=canvas.height=size;paint.dispose()}
      const c=canvas.getContext('2d')
      c.setTransform(1,0,0,1,0,0)
      c.clearRect(0,0,size,size)
      c.setTransform(size/span,0,0,size/span,size/2,size/2)
      draw(c,grounds,{fist,name},seeded(stage+5))
      paint.needsUpdate=true
      shown=stage
      mesh.visible=true
    },
    // Turn the name toward the camera.
    face(eye){
      const a=Math.atan2(eye.x-mesh.position.x,eye.z-mesh.position.z)
      turn.value.set(cos(a),sin(a))
    },
    lift(){due++;mesh.visible=false}
  }
}
