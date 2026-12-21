import * as T from 'three'

// Fractured outcrops in the lake. Build the tilted caps and broken
// flanks together so the lava can show between neighbouring shafts.
export function lakeSpires(root,material,lips,vents,low,random,width=1,height=1){
  const {sin,cos,PI,abs,hypot}=Math
  const points=[],uv=[]
  const face=(a,b,c)=>{
    for(const [x,y,z] of [a,b,c]){
      points.push(x*width,y*height,z*width)
      uv.push((x+z)*.11,y*.16)
    }
  }
  function shaft(x,z,angle,w,d,rise,seed){
    const sides=5+seed%3
    const rings=[]
    const cut=.27+.35*sin(seed*4.8)**2
    const split=.19+.13*cos(seed*1.14)
    const levels=low?[0,cut,cut+.07,.91,1]:[0,cut,cut+.047,.74,.87,.96,1]
    for(const t of levels){
      const row=[]
      const shear=t>cut?1:0
      for(let j=0;j<sides;j++){
        const a=j*2*PI/sides+.21*sin(seed+3*j)
        const bevel=Math.max(0,(t-.87)/.13)
        const span=1.09+.13*sin(17*j+seed)-.19*t-.12*shear-
          bevel*(.08+.22*sin(j+seed)**2)
        const u=w*(span*cos(a)-.31*t+split*shear)
        const v=d*(span*sin(a)+.21*t*cos(seed))
        const cap=.23*cos(a+seed)+.12*sin(2*a+.41*seed)
        row.push([x+u*cos(angle)+v*sin(angle),1.7+t*(1.7+rise*(1+cap)),
          z-u*sin(angle)+v*cos(angle)])
      }
      rings.push(row)
    }
    const top=rings[rings.length-1]
    const centre=[0,.043,0]
    for(const p of top)for(let k=0;k<3;k++)centre[k]+=p[k]/sides
    for(let j=0;j<sides;j++){
      const next=(j+1)%sides
      face(centre,top[next],top[j])
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],b=rings[k]
        face(a[j],b[j],a[next]);face(a[next],b[j],b[next])
      }
    }
  }
  for(let i=0;i<93;i++){
    const a=2*PI*random(),r=12+11*random()
    const x=sin(a)*r,z=cos(a)*r
    if(abs(x)<5&&z>0)continue
    // Keep the original sequence for the bridge debris and embers.
    const w=.7+random()*2,rise=1.3+random()**3*8-1.5,d=.94+random(),seed=i*3+Math.floor(random()*3)
    if(rise<.12||z>0&&abs(x)<w+(width>1?3.6:2.9))continue
    if(vents.some(p=>hypot(x-p.x,z-p.y)<w+1.55))continue
    if(lips.some(([angle,span])=>hypot(x-17.8*sin(angle),z-17.8*cos(angle))<span*.52+w+.6))continue
    shaft(x,z,a,w*.81,d*.82,rise,seed)
    if(rise<1.6)continue
    for(const side of [-1,1]){
      const offset=side*w*(.64+.16*sin(seed+side))
      const run=.48*d*cos(seed*2.7+side)
      const h=rise*(.42+.23*sin(seed+side*2))
      shaft(x+offset*cos(a)+run*sin(a),z-offset*sin(a)+run*cos(a),
        a+side*.37,w*.32,d*.54,h,seed+side+3)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  const outcrops=new T.Mesh(g,material)
  outcrops.castShadow=outcrops.receiveShadow=true
  root.add(outcrops)
}

// Draw a broken shelf between neighbouring lava sheets. Sections run
// from the buried back of the slab over its crown and under the lip.
// Both chambers use the same local coordinates as the falling streams.
export function basaltShelves(root,material,lips,low,width=1,height=1){
  const {sin,cos,PI}=Math
  const positions=[],uv=[]
  function face(a,b,c){
    for(const [x,y,z] of [a,b,c]){
      positions.push(x*width,y*height,z*width)
      uv.push(x*.1,z*.1)
    }
  }
  function join(prev,ring,j,count){
    if(prev)for(let k=1;k<ring.length;k++){
      face(prev[k-1],ring[k-1],prev[k])
      face(prev[k],ring[k-1],ring[k])
    }
    if(j===0||j===count)for(let k=2;k<ring.length;k++){
      if(j===0)face(ring[0],ring[k-1],ring[k])
      else face(ring[0],ring[k],ring[k-1])
    }
    return ring
  }
  const ports=lips.map(([a,w])=>{
    const centre=a<0?a+2*PI:a
    // Reserve room for the lateral motion of a ribbon at its foot.
    const half=Math.asin((w*.5+1.16)/17.8)
    return [centre-half,centre+half]
  }).sort((a,b)=>a[0]-b[0])
  // Keep the entire southern tunnel open. Two overlapping outlets
  // share a single cut through the rock.
  const gaps=[]
  let start=.81
  for(const [left,right] of [...ports,[2*PI-.81,2*PI]]){
    if(left-start>.15)gaps.push([start,left])
    start=Math.max(start,right)
  }
  for(const [lo,hi] of gaps){
    for(let layer=0;layer<4;layer++){
      const seed=lo*29+layer*7.7
      const centre=(lo+hi)*.5+.18*(hi-lo)*sin(seed)
      const half=Math.min(.38,(hi-lo)*(.32+.15*cos(seed*1.7)))
      const left=Math.max(lo,centre-half),right=Math.min(hi,centre+half)
      const count=Math.max(4,Math.ceil((right-left)*(low?10:21)))
      const level=7.6+layer*5.45+1.65*sin(seed*.58)
      let prev
      for(let j=0;j<=count;j++){
        const t=j/count,a=left+(right-left)*t
        const chip=sin(39*a+seed)*cos(16*a-seed)
        const end=1-Math.pow(sin(PI*t),.55)
        const r=16.5+layer*.87+4.4*end+1.31*sin(a*12+seed)+.72*chip
        const y=level+1.68*sin(5*a+lo)+.53*cos(17*a)+.28*chip+
          (t-.5)*2.34*cos(seed)
        const h=(1.34+.77*cos(a*8-seed)**2)*(1-.59*end)
        const point=(radius,rise)=>[sin(a)*radius,y+rise,cos(a)*radius]
        const ring=[point(34,h+.85),point(r+.63,h),point(r,.56*h),
          point(r+.23+.21*chip,-.32*h),point(r+1.42,-h),point(34,-h-1.6)]
        prev=join(prev,ring,j,count)
      }
    }
  }
  // A narrow crown parts the sheet. Carry the fractured underside
  // back into the cliff so it remains solid from below the bridge.
  for(const [a,w,h,v] of lips){
    if(!v)continue
    const radius=17.8+3.9*v+9.3*v**6
    const centre=.4*cos(8*v+a)
    const level=3.15+h*v
    let prev
    for(let j=0;j<=8;j++){
      const t=j/4-1,edge=Math.abs(t)
      const chip=.17*sin(27*t+a)
      const x=centre+t*w*.29
      const tip=radius-2.03+1.57*edge+chip
      const top=level+.83-1.83*edge+.24*t+chip
      const point=(r,y)=>[sin(a)*r+cos(a)*x,y,cos(a)*r-sin(a)*x]
      const ring=[point(34,top+1),point(tip+.64,top),point(tip,top-.58),
        point(tip+.32,level-2.18+.45*t+chip),point(radius+2,level-3.1+edge),point(34,level-4)]
      prev=join(prev,ring,j,8)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.computeVertexNormals()
  const shelves=new T.Mesh(geometry,material)
  shelves.castShadow=shelves.receiveShadow=true
  root.add(shelves)
}

// Use one continuous projection across the cut faces. The stock mesh
// UVs restart on each column and squeeze the relief along tall shafts.
export function basaltFace(shader,origin,frequency){
  return shader.replace('#include <map_fragment>',`
    vec3 rockSite=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-${origin};
    vec3 rockAxis=abs(normalize(cross(dFdx(rockSite),dFdy(rockSite))));
    vec3 rockWeight=rockAxis*rockAxis;
    rockWeight*=rockWeight;
    rockWeight/=max(.0001,dot(rockWeight,vec3(1.)));
    // Broad folds bend the grain before it reaches the next tile.
    // Both maps follow the same fold even at a corner or overhang.
    vec3 grainSite=rockSite*${frequency};
    grainSite+=.19*sin(grainSite.zxy*1.63+grainSite.yzx*.77)
              +.11*sin(grainSite.yzx*2.39-grainSite.xyz*.64);
    vec3 rockGrain=texture2D(map,grainSite.zy).rgb*rockWeight.x+
      texture2D(map,grainSite.xz+vec2(.31,.67)).rgb*rockWeight.y+
      texture2D(map,grainSite.xy+vec2(.71,.23)).rgb*rockWeight.z;
    diffuseColor.rgb*=mix(rockGrain,vec3(.18,.115,.076),.23);
  `).replace('#include <normal_fragment_maps>',`
    #ifdef USE_NORMALMAP
      vec2 reliefX=texture2D(normalMap,grainSite.zy).xy*2.-1.;
      vec2 reliefY=texture2D(normalMap,grainSite.xz+vec2(.31,.67)).xy*2.-1.;
      vec2 reliefZ=texture2D(normalMap,grainSite.xy+vec2(.71,.23)).xy*2.-1.;
      vec3 relief=vec3(0.,reliefX.y,reliefX.x)*rockWeight.x+
        vec3(reliefY.x,0.,reliefY.y)*rockWeight.y+
        vec3(reliefZ,0.)*rockWeight.z;
      vec3 slope=mat3(viewMatrix)*relief;
      normal=normalize(normal+normalScale.x*(slope-normal*dot(normal,slope)));
    #endif
  `)
}

// Both chambers use local metres. Let a fracture travel across adjacent
// rock meshes, with a different scale for the much taller outer volcano.
export const basaltBeds=`
  float bedLight;
  {
  vec2 bedPlane=vec2(dot(bedSite.xz,vec2(.73,-.68)),
                     bedSite.y+.19*bedSite.x+.07*bedSite.z);
  vec2 bedding=texture2D(map,bedPlane*.051+vec2(.37,.16)).rg;
  float shear=sin(dot(bedSite.xz,vec2(.45,.32))+.23*bedSite.y);
  float faultSlip=smoothstep(-.16,.11,shear+.82*(bedding.r-.14));
  float layer=bedPlane.y*.49+.38*faultSlip+.19*shear+
    .31*sin(.82*bedSite.y+.41*bedPlane.x)+.72*bedding.g+.48*bedGrain;
  // Open a joint only where the bed is exposed. Keep the lower lip
  // bright from below and fade out the bevel as it gets subpixel.
  float cut=fract(layer+.5)-.5;
  float spread=max(.012,fwidth(layer));
  float exposed=(1.-smoothstep(.10,.39,bedding.r))*(1.-smoothstep(.09,.42,spread));
  float splitRock=exposed*(1.-smoothstep(.021,.065+spread,abs(cut)));
  float rockLip=exposed*(1.-smoothstep(.012,.049+spread,abs(cut-.094)));
  bedLight=(.90+.10*faultSlip)*(1.-.61*splitRock+.29*rockLip);
  }
`
