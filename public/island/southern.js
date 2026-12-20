import * as T from 'three'

const {abs,sin,cos,PI}=Math
const {smoothstep,lerp}=T.MathUtils
const terrace=10.96,run=24,count=56,rise=.18,base=terrace-count*rise
const tread=run/count
export const palmyLift=9

// Cut limestone in offset courses, with two glazed wave borders
// running parallel to the shopfronts. Use metre UVs for the stone.
function promenadeStone(cement){
  const stone=cement.clone()
  stone.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vMapUv*3.;
      vec2 cell=p/vec2(.88,.44);
      cell.x+=.5*mod(floor(cell.y),2.);
      vec2 gap=abs(fract(cell+.5)-.5)*vec2(.88,.44);
      float edge=min(gap.x,gap.y);
      float aa=clamp(fwidth(p.y)+fwidth(p.x),.001,.055);
      float grout=1.-smoothstep(.002,.007+aa,edge);
      float tint=fract(52.982*fract(dot(floor(cell),vec2(.06711,.00584))));
      float worn=smoothstep(.03,.24,diffuseColor.g);
      vec3 slab=mix(vec3(.83,.63,.45),vec3(1.37,1.21,.97),tint);
      float band=abs(p.y-4.4)-3.08;
      float border=1.-smoothstep(.396,.4+aa,abs(band));
      float line=abs(band-.145*sin(5.71*p.x+1.6*band));
      float wave=1.-smoothstep(.043,.047+aa,min(line,abs(abs(band)-.321)));
      vec3 glaze=mix(vec3(.073,.35,.37),vec3(1.42,1.18,.74),wave);
      diffuseColor.rgb*=mix(slab,glaze,border*(.54+.46*worn))*(1.-grout*.49);
    `)
  }
  return stone
}

// One fabric panel stretches between two ribs. Bow the cloth down
// between supports and carry the fold into a scalloped hanging hem.
export function beachPanel(){
  const points=[],indices=[],uv=[]
  for(let i=0;i<8;i++)for(let j=0;j<=6;j++){
    const t=Math.min(1,i/6),u=j/6,a=u*PI/6
    const fold=sin(u*PI),hem=i===7
    const r=.028+1.45*t-.055*fold*t
    const y=.53-.53*t*t-.091*t*fold-(hem?.125+.11*fold:0)
    points.push(r*cos(a),y,r*sin(a))
    uv.push(u,t+(hem?.12:0))
    if(i&&j){
      const n=points.length/3-1
      indices.push(n-8,n-7,n,n-8,n,n-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}
export function coastalGround(x,z,h){
  if(z<124)return h
  if(x>50){
    const apron=Math.max(abs(x-104)-32,abs(z-235)-22)
    return lerp(.68,h,smoothstep(apron,0,6))
  }
  if(x> -50||x< -220)return h
  const plateau=Math.max(abs(x+156)-29,147-z)
  const beach=Math.max(abs(x+156)-28,z-217)
  const hill=1-smoothstep(plateau,0,23)
  const stairs=1-smoothstep(abs(x+156),3.25,7.8)
  const slope=(210-z)/run
  const incline=lerp(base,terrace,smoothstep(slope,0,1))
  const linear=base+(terrace-base)*T.MathUtils.clamp(slope,0,1)
  const cut=lerp(incline,linear-.35* smoothstep(z,184,186)*(1-smoothstep(z,210,212)),stairs)
  const sand=lerp(base,h,smoothstep(beach,0,8))
  return lerp(lerp(h,sand,smoothstep(z,189,210)),cut,hill*(1-smoothstep(z,210,218)))
}

export function promenade(x,z){
  if(abs(x+156)<=3.15&&z>=185&&z<=211.5){
    const step=T.MathUtils.clamp(Math.ceil((210-z)/tread),0,count)
    return base+step*rise
  }
  if(abs(x+156)<=23.1&&abs(z-180.8)<=4.4)return terrace+.009
  if(abs(x-104)<=32&&z>=213&&z<=257)return .71
  return null
}
export const reserved=(x,z)=>x>69&&x<139&&z>209&&z<262||
  x< -125&&x> -187&&z>146&&z<190||abs(x+156)<5&&z>=190&&z<218||
  x> -132&&x< -73&&z>243&&z<268

// The Deck sits above the west end of the promenade. Keep the four
// openings clear through the tower so the bell reads against the sky.
function belfry({box,post,part,plaster,iron,wood,cloth}){
  const x=-156-3*5.2,z=173.5,floor=terrace+5.8
  const ivory=0xffecc9,coral=0xce6843,brass=0xc48b40,patina=0x327473
  const sides=[-1,1]
  function course(h,w,d,tint){
    box(plaster,tint,x,floor+h,z,w,d,w)
  }
  course(.09,5.18,.26,ivory)
  course(.34,4.76,.32,coral)
  course(.58,4.88,.18,ivory)
  course(1.11,4.34,.9,coral)
  course(1.59,4.59,.18,ivory)
  const spring=floor+4.08,span=1.42
  for(const a of sides)for(const b of sides){
    const px=x+a*1.72,pz=z+b*1.72
    box(plaster,ivory,px,spring-1.22,pz,.61,2.52,.61)
    for(const dy of [-2.27,-.12])box(plaster,coral,px,spring+dy,pz,.78,.26,.78)
    post(iron,brass,px+a*.279,spring-1.17,pz+b*.279,.076,2.17)
  }
  // Fill the spandrels down to a semicircle on each face.
  const shape=new T.Shape()
  shape.moveTo(-2.04,0)
  shape.lineTo(-span,0)
  shape.absarc(0,0,span,PI,0,true)
  shape.lineTo(2.04,0)
  shape.lineTo(2.04,1.81)
  shape.lineTo(-2.04,1.81)
  shape.closePath()
  const arch=new T.ExtrudeGeometry(shape,{depth:.61,curveSegments:12,bevelSegments:1,
    bevelThickness:.025,bevelSize:.023}).translate(0,0,-.305)
  for(let i=0;i<4;i++){
    const a=PI*.5*i,dx=sin(a),dz=cos(a)
    part(arch,plaster,ivory,x+1.72*dx,spring,z+1.72*dz,1,1,1,a)
    for(let k=0;k<15;k++){
      const u=(k+.5)*PI/15,offset=1.55*cos(u)
      box(plaster,k===7?brass:coral,x+2.057*dx+offset*dz,spring+1.55*sin(u),
        z+2.057*dz-offset*dx,k===7?.44:.25,.297,.099,a,u)
    }
  }
  course(5.96,4.34,.18,coral)
  course(6.14,4.61,.21,ivory)
  course(6.34,4.38,.2,patina)
  function turned(profile,tint,h,segments){
    const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments)
    part(geo,iron,tint,x,floor+h,z,1,1,1)
  }
  // Bronze skirt with a hollow mouth, suspended from a timber yoke.
  for(const a of sides)box(wood,0x6a4831,x+a*1.72,floor+4.61,z,.32,.38,3.59)
  box(wood,0x6a4831,x,floor+4.26,z,3.74,.35,.39)
  for(const a of sides)box(iron,brass,x+a*.23,floor+4.01,z,.086,.81,.48)
  turned([[0,1.28],[.29,1.22],[.46,.56],[.62,.21],[.74,.06],[.87,0],[.91,.094],[.82,.18],[.79,.24],[.69,.28],
    [.57,.56],[.46,1.13],[.49,1.19],[.48,1.24],[.44,1.26],[.41,1.39],[.24,1.48],
    [0,1.48]],0xb87a36,2.29,32)
  post(iron,0x563e2d,x,floor+2.81,z,.054,1.37)
  part(new T.SphereGeometry(.159,12,8),iron,0x774524,x,floor+2.16,z,1,1,1)
  // Patinated cupola, raised seams and a narrow brass finial.
  const roof=[[2.18,0],[2.18,.11],[1.97,.2],[1.78,.44],[1.68,.88],
    [1.43,1.36],[1.12,1.73],[.56,2.12],[.27,2.46],[.21,2.69],[0,2.69]]
  turned(roof,patina,6.42,48)
  const seam=new T.TubeGeometry(new T.CatmullRomCurve3(roof.slice(1,-1).map(([r,h])=>
    new T.Vector3(r+.015,h,0))),24,.039,5,false)
  for(let i=0;i<12;i++)part(seam,iron,brass,x,floor+6.42,z,1,1,1,i*PI/6)
  post(iron,brass,x,floor+10.06,z,.067,2.52)
  part(new T.SphereGeometry(.29,16,10),iron,brass,x,floor+9.32,z,1,1,1)
  const banner=new T.PlaneGeometry(2.62,1.14,24,12).translate(1.31,0,0)
  const p=banner.attributes.position,colors=[]
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)/2.62,v=abs(p.getY(i))/.57
    p.setX(i,p.getX(i)-.74*(1-v)*u**3)
    const c=new T.Color(v>.79||u<.07?ivory:patina)
    colors.push(c.r,c.g,c.b)
  }
  banner.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  banner.computeBoundingSphere()
  banner.boundingSphere.radius+=.81
  part(banner,cloth,0xffffff,x,floor+10.64,z,1.48,1,1,-.38)
}

const stackCount=(side,lane,row)=>1+((row+lane+(side>0?1:0))%3)
const freightRow=j=>222+7*j+(j>=2?3:0)
// Keep the short daylight break between each pair inside the camera
// corridor. The two containers still have independent steel walls.
const freightPasses=[{x:83,start:freightRow(0),end:freightRow(1)},
  {x:125,start:freightRow(2),end:freightRow(3)}]
export function freightPass(x,z,pad=0){
  if(z<219-pad||z>249+pad)return null
  for(const lane of freightPasses){
    if(abs(x-lane.x)<1.32+pad&&z>lane.start-2.8-pad&&z<lane.end+2.8+pad)return lane
  }
  return null
}
// Lash each corner to a mast on the container below. The centre of
// the loading lane stays clear for vehicles and the ferry approach.
function freightCanvas({part,box,post,iron,clock}){
  const cloth=new T.MeshStandardMaterial({roughness:.92,side:T.DoubleSide,vertexColors:true})
  const sheet=new T.PlaneGeometry(1,1,48,28).rotateX(-PI/2)
  const colour=[]
  const positions=sheet.attributes.position
  for(let i=0;i<positions.count;i++){
    const u=positions.getX(i)+.5,v=positions.getZ(i)+.5
    const seam=(i%49)%8===0
    const hem=Math.min(u,1-u,v,1-v)<.025
    const sun=.87+.11*cos(u*21+v*5)+.04*sin(42*v-18*u)
    const dye=hem ? .38 : seam ? .62 : sun
    colour.push(dye,dye,dye)
  }
  sheet.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  const wave=`
    uniform float portTime;
    vec3 sheetSite(vec3 p){
      vec2 uv=p.xz*2.;
      vec2 slack=1.-uv*uv;
      float phase=portTime*2.7+instanceMatrix[3].x*.37;
      float gust=phase+1.6*uv.y-2.7*uv.x+.39*sin(phase*.54);
      float fold=sin(uv.x*12.56+gust)+.36*sin(uv.y*17.+gust*1.35);
      p.y+=.21*uv.x*uv.y-.89*slack.x-.29*slack.y;
      p.y+=(.58*slack.x+.42*slack.y)*(.18*sin(gust)+.057*fold);
      p.z-=.067*uv.y*slack.x;
      p.x-=.036*uv.x*slack.y;
      return p;
    }
  `
  function deform(s){
    s.uniforms.portTime=clock
    s.vertexShader=wave+s.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=sheetSite(position);')
  }
  cloth.onBeforeCompile=s=>{
    deform(s)
    s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vec3 here=sheetSite(position);
      objectNormal=normalize(cross(sheetSite(position+vec3(0.,0.,.002))-here,
        sheetSite(position+vec3(.002,0.,0.))-here));
    `)
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  depth.onBeforeCompile=deform
  depth.customProgramCacheKey=()=>'port-canvas-depth'
  cloth.userData.windDepth=depth
  sheet.computeBoundingSphere()
  sheet.boundingSphere.radius+=1.55
  function rig(x,z,width,y,left,right,tint){
    part(sheet,cloth,tint,x,y,z,width,1,4.96)
    for(const side of [-1,1]){
      const roof=.71+2.56*(side<0?left:right)
      const px=x+side*width*.5
      for(const end of [-1,1]){
        const pz=z+end*2.48,top=y+.21*side*end
        post(iron,0x423e37,px,(roof+top)*.5,pz,.074,top-roof+.26)
        box(iron,0x66544a,px,roof+.04,pz,.32,.13,.36)
        post(iron,0xc6904c,px,top,pz,.123,.16)
      }
      box(iron,0x66544a,px,roof+.18,z,.12,.17,5.08)
    }
  }
  rig(104,freightRow(0),11.86,7.44,stackCount(-1,0,0),stackCount(1,0,0),0xd18c42)
  for(const [side,row,y,tint] of [[-1,2,6.43,0x9e5941],[1,2,9.12,0xe2bc7c],[1,3,8.98,0xb47c41]]){
    rig(104+side*17.5,freightRow(row),4.86,y,
      stackCount(side,side<0?2:1,row),stackCount(side,side<0?1:2,row),tint)
  }
}

export function southern({box,post,part,sign,solid,rail,cargo,wood,iron,tiles,plaster,cement,glow,earth,clock}){
  const navy=0x243738,red=0xb94838,ochre=0xe9a63b,teal=0x318988,cream=0xffebbc
  const oak=0xa47953,slate=0x4f5756,sky=0x6199ac
  const stripe=[teal,ochre,red,sky],sides=[-1,1]
  const bulb=new T.IcosahedronGeometry(.084,1)
  const paving=new T.PlaneGeometry(46.2,8.8).rotateX(-PI/2)
  const tex=paving.attributes.uv
  for(let i=0;i<tex.count;i++)tex.setXY(i,tex.getX(i)*15.4,tex.getY(i)*8.8/3)
  part(paving,promenadeStone(cement),0xf0dfc7,-156,terrace+.009,180.8,1,1,1)
  function festoon(x,z,y,w,n){
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,px=x+w*(u-.5),py=y-.9*sin(u*PI)
      box(iron,navy,px,py,z,w/n+.05,.026,.026,0,-.9*PI*cos(u*PI)/w)
      post(iron,navy,px,py-.088,z,.024,.17)
      part(bulb,glow,i%3===0?0xffb35e:0xffebbc,px,py-.196,z,1,1,1)
    }
  }
  // A broad, continuous escape lane runs behind the uphill row.
  for(let i=-4;i<=4;i++){
    const x=-156+i*5.2,z=173.5,y=terrace,tint=stripe[(i+4)%4]
    if(abs(i)>1){
      const h=i%2?5.8:4.2
      box(plaster,tint,x,y+h/2-.25,z,5.12,h+.5,4.9)
      solid(x,z,5.12,4.9)
      for(const s of sides){
        const f=z+s*2.49
        for(const dx of [-1.94,1.94])box(wood,cream,x+dx,y+h/2,f,.16,h,.15)
        box(wood,navy,x,y+1.64,f,3.66,2.62,.13)
        for(let j=-4;j<=4;j++)box(wood,oak,x+j*.39,y+1.6,f+s*.078,.32,2.38,.086)
        if(h>5){
          for(const dx of [-1.15,1.15]){
            box(iron,navy,x+dx,y+4.46,f,1.52,1.7,.11)
            for(const u of [-.78,0,.78])box(wood,cream,x+dx+u,y+4.46,f+s*.09,.09,1.81,.097)
          }
          box(wood,oak,x,y+3.49,f+s*.51,5.22,.19,1.2)
          for(let j=-6;j<=6;j++)post(wood,cream,x+j*.411,y+3.99,f+s*1.04,.042,.94)
          box(wood,cream,x,y+4.47,f+s*1.04,5.2,.094,.096)
        }
        if(i!==-3)box(tiles,red,x,y+h+.44,z+s*1.51,5.37,.29,3.26,0,0,s*.31)
      }
      for(let j=-5;j<=5;j++)box(plaster,j%2?cream:tint,x+j*.438,y+3.13,z+3.28,.44,.092,1.91,0,0,.24)
      sign(['TIDE CLUB','THE DECK','COCOS','LIDO','PALOMA','LA ISLA'][i<0?i+4:i+1],x,y+2.69,z+4.24,3.82)
    }
    for(const dz of [166.8,182.6]){
      if(i===0)continue
      post(wood,oak,x,terrace+2.32,dz,.105,4.91)
      solid(x,dz,.23,.23)
      if(i===-1)festoon(x+5.2,dz,terrace+4.66,10.4,17)
      else if(i<4)festoon(x+2.6,dz,terrace+4.66,5.2,8)
    }
  }
  // Keep the centre of the staircase and the bar approach clear.
  for(const s of sides){
    for(let j=0;j<4;j++){
      const x=-156+s*(6.5+j*5.6)
      box(cement,cream,x,terrace+.17,185.21,5.41,1.16,.62)
      box(wood,oak,x,terrace+.79,185.21,5.5,.11,.75)
      for(const d of sides){
        const px=x+d*2.39
        box(cement,cream,px,terrace+.52,185.21,.58,1.32,.82)
        box(wood,teal,px,terrace+1.14,185.21,.65,.085,.86)
        box(cement,cream,px,terrace+1.24,185.21,.71,.12,.89)
        post(iron,navy,px,terrace+1.36,185.21,.132,.134)
        part(bulb,glow,0xffdb97,px,terrace+1.54,185.21,1.73,1.91,1.73)
      }
      box(wood,teal,x,terrace+.59,184.886,4.24,.099,.048)
      for(let k=-4;k<=4;k++)
        box(tiles,j%2?red:teal,x+k*.444,terrace+.31,184.89,.23,.23,.048,0,PI/4)
      solid(x,185.21,5.41,.62)
    }
    const x=-156+s*3.04
    rail(x,198,.16,24.5)
    for(let i=0;i<=count;i+=4){
      post(iron,teal,x,base+i*rise+.41,210-i*tread,.069,1.28)
      if(i%8===0)post(glow,0xffcd7b,x,base+i*rise+1.094,210-i*tread,.095,.129)
    }
    for(const y of [.44,1.03])box(wood,oak,x,base+count*rise/2+y,198,.14,.13,Math.hypot(run,rise*count),0,0,Math.atan2(rise,tread))
  }
  for(let i=0;i<count;i++){
    const z=210-(i+.5)*tread,y=base+(i+1)*rise
    box(cement,0xdeceb0,-156,y-.45,z,6.3,.9,tread+.002)
    box(wood,oak,-156,y-.03,z+tread*.43,6.29,.06,.06)
  }
  box(cement,cream,-156,base-.32,210.75,6.3,.64,1.5)
  box(cement,cream,-156,terrace-.35,185.5,6.3,.7,1)
  // Rounded rails taper to a rockered nose. Use the same board blank
  // with different paint and rack heights along the beach.
  const blank=new T.SphereGeometry(1,16,32)
  const pos=blank.attributes.position,paint=[]
  for(let i=0;i<pos.count;i++){
    const u=pos.getY(i),v=pos.getX(i)
    const rocker=.074*Math.max(u,0)**3+.021*u*u
    pos.setXYZ(i,v*(.32-.044*u),1.31*u,.068*pos.getZ(i)+rocker)
    const stripe=abs(u-.42)<.094||abs(u+.56)<.052
    const c=new T.Color(stripe?0xfef5de:abs(v)>.83?0x213d45:0xffbd30)
    paint.push(c.r,c.g,c.b)
  }
  blank.setAttribute('color',new T.Float32BufferAttribute(paint,3))
  blank.computeVertexNormals()
  const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.38})
  const ring=new T.TorusGeometry(.343,.102,10,40)
  const bands=[]
  for(let i=0;i<ring.attributes.position.count;i++){
    const angle=ring.attributes.uv.getX(i)*PI*2
    const c=new T.Color(abs(cos(2*angle))<.32?0xffebce:0xe54719)
    bands.push(c.r,c.g,c.b)
  }
  ring.setAttribute('color',new T.Float32BufferAttribute(bands,3))
  function rescueRing(x,y,z){
    box(iron,navy,x,y+.31,z-.091,.094,.36,.19)
    part(ring,enamel,0xffffff,x,y,z,1,1,1,0,.12*sin(x))
  }
  function boardRack(x,y,z,side){
    const tint=side<0?0xffffed:0xffb5ba
    part(blank,enamel,tint,x,y+1.52,z,.96,1,1,0,.074*side)
    for(const h of [.65,2.1]){
      box(wood,oak,x,y+h,z-.12,.87,.114,.125)
      for(const s of sides)box(iron,navy,x+s*.387,y+h,z,.061,.092,.29)
      box(iron,navy,x,y+h,z+.123,.788,.056,.031)
    }
  }
  // Bathing huts overlook a winding low wall with gaps onto the sand.
  for(let i=0;i<9;i++){
    const x=-130+i*6.8,z=247+1.74*cos(i*.72)
    if(x> -117&&x< -99)continue
    const y=earth(x,z),tint=stripe[i%4]
    box(wood,tint,x,y+1.35,z,4,3.44,3.87)
    solid(x,z,4,3.87)
    if(i===1||i===6||i===8)boardRack(x+(i===6?-1.35:1.35),y,z+2.153,i===6?-1:1)
    if(i===0||i===6||i===7)rescueRing(x+(i===6?1.34:-1.34),y+1.74,z+2.114)
    for(let j=-8;j<=8;j++)box(wood,tint,x+j*.229,y+1.51,z+1.96,.037,3.03,.054)
    for(const s of sides){
      box(tiles,0x714137,x+s*1.13,y+3.56,z,2.52,.15,4.64,0,-s*.46)
      box(wood,cream,x+s*1.94,y+1.56,z+1.99,.15,3.18,.15)
      box(wood,cream,x+s*1.13,y+3.56,z+2.37,2.57,.15,.13,0,-s*.46)
    }
    box(wood,cream,x,y+1.35,z+2.032,1.53,2.66,.1)
    box(wood,navy,x,y+1.31,z+2.1,1.29,2.53,.095)
    for(let j=0;j<5;j++)box(wood,tint,x,y+1.64+.12*j,z+2.18,1.07,.08,.05)
    box(wood,cream,x,y+3.06,z+2.14,4.12,.17,.14)
    for(let j=0;j<10;j++)box(wood,tint,x,y+3.16+.094*j,z+1.96,3.77-.39*j,.103,.11)
  }
  for(let i=0;i<22;i++){
    const x=-153+i*2.7,z=216+i*2
    if(i%6===4||z>253)continue
    const y=earth(x,z)
    box(cement,0xd3c9a9,x,y+.13,z,3.3,1.27,.69,-.638)
    box(wood,oak,x,y+.81,z,3.34,.094,.81,-.638)
    for(const s of sides)solid(x+s*.675,z+s*.5,1.42,1.14)
  }
  // A lookout over the lifeguard lane marks the end of the highway.
  const lx=-97,lz=251,ly=earth(lx,lz)
  for(const s of sides)for(const t of sides)post(wood,oak,lx+1.61*s,ly+2.36,lz+t*1.45,.18,5.4)
  solid(lx,lz,3.48,3.36)
  box(wood,cream,lx,ly+3.6,lz+.35,5.48,.29,4.44)
  for(const s of sides)box(wood,cream,lx+s*1.65,ly+3.6,lz-2.22,2.18,.29,.7)
  solid(lx,lz-1.95,1.02,.58)
  box(wood,red,lx,ly+4.49,lz,3.91,1.57,3.74)
  box(iron,navy,lx,ly+5.75,lz,3.8,1.05,3.67)
  for(const s of sides)for(const t of sides)box(wood,cream,lx+1.93*s,ly+5.75,lz+1.82*t,.19,1.36,.17)
  box(wood,cream,lx,ly+6.48,lz,4.75,.23,4.41)
  for(const h of [4.2,4.88])box(iron,cream,lx,ly+h,lz+2.53,5.4,.09,.09)
  for(let j=-4;j<=4;j++)post(iron,cream,lx+j*.65,ly+4.29,lz+2.53,.034,1.26)
  sign('WITTERINGS',lx,ly+4.58,lz+2.63,4.69)
  // Tie the four stilts together below the deck, keeping the braces
  // inside the existing solid footprint. Leave the ladder bay open.
  for(const s of sides){
    for(const d of sides){
      box(wood,oak,lx+s*1.61,ly+1.81,lz,.154,.19,4.23,0,0,d*.827)
      box(wood,oak,lx,ly+1.81,lz+s*1.45,4.47,.19,.154,0,d*.761)
    }
    for(const h of [4.2,4.88])box(iron,cream,lx+s*2.65,ly+h,lz,.088,.09,5.08)
    for(let i=-3;i<=3;i++)post(iron,cream,lx+s*2.65,ly+4.29,lz+i*.65,.034,1.26)
    post(iron,cream,lx+s*.43,ly+2.28,lz-2.21,.062,4.91)
    for(const h of [.55,3.1])box(iron,navy,lx+s*.43,ly+h,lz-1.81,.092,.085,.84)
  }
  for(let i=0;i<11;i++)box(iron,ochre,lx,ly+.25+.302*i,lz-2.21,.91,.068,.108)
  for(const s of sides){
    for(const h of [4.2,4.88])box(iron,cream,lx+s*1.65,ly+h,lz-2.51,2.1,.09,.09)
    for(let i=0;i<4;i++)post(iron,cream,lx+s*(.61+i*.66),ly+4.29,lz-2.51,.034,1.26)
  }
  rescueRing(lx+1.61,ly+1.82,lz+1.75)
  const mast=lx-1.73
  post(iron,cream,mast,ly+8.23,lz,.062,3.54)
  part(bulb,glow,0xffdb97,mast,ly+10.06,lz,1,1,1)
  const flag=new T.PlaneGeometry(2.62,1.47,28,12).translate(1.31,0,0)
  const cloth=new T.MeshStandardMaterial({roughness:.87,side:T.DoubleSide})
  // Attach the hoist edge to the mast. Wind travels down the length
  // of the cloth and its slope turns the lit face of each fold.
  const wave=`
    uniform float flagTime;
    vec3 flagSite(vec3 p){
      float u=p.x/2.62;
      float breeze=flagTime*4.6-.61*sin(flagTime*1.3);
      float fold=4.7*p.x-breeze+.67*p.y;
      p.z+=u*(.24*sin(fold)+.068*sin(1.84*fold+p.y)+.38*sin(flagTime*1.43));
      p.y+=u*(.12*sin(fold*.71)-.22+.061*sin(2.8*p.x-flagTime*3.));
      p.x-=u*(.23+.085*sin(fold));
      return p;
    }
  `
  function billow(shader){
    shader.uniforms.flagTime=clock??{value:0}
    shader.vertexShader=wave+shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed=flagSite(position);')
  }
  cloth.onBeforeCompile=shader=>{
    billow(shader)
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vec3 here=flagSite(position);
      objectNormal=normalize(cross(flagSite(position+vec3(.01,0.,0.))-here,
        flagSite(position+vec3(0.,.01,0.))-here));
    `)
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  depth.onBeforeCompile=billow
  cloth.userData.windDepth=depth
  const signalColors=[]
  for(let i=0;i<flag.attributes.position.count;i++){
    const c=new T.Color(flag.attributes.uv.getY(i)>.5?0xd62715:0xffc829)
    signalColors.push(c.r,c.g,c.b)
  }
  flag.setAttribute('color',new T.Float32BufferAttribute(signalColors,3))
  cloth.vertexColors=true
  belfry({box,post,part,plaster,iron,wood,cloth})
  part(flag,cloth,0xffffff,mast,ly+9.13,lz,1,1,1,-.28)
  // Reinforced harbour edge and battered pilings below the apron.
  const tyre=new T.TorusGeometry(.47,.147,8,20)
  for(const side of sides)for(let i=0;i<10;i++){
    const x=104+side*(3.5+3*i)
    box(cement,slate,x,-.7,256.93,3.02,2.82,1.28)
    box(iron,navy,x,.49,257.61,3.01,.36,.19)
    for(let j=0;j<4;j++)box(iron,ochre,x-1.12+.75*j,.49,257.72,.34,.31,.036,0,.48)
    post(wood,oak,x,.06,258,.237,2.17)
    if(i%2===0)part(tyre,iron,0x242528,x,.32,258.27,1,1,1)
    post(iron,ochre,x,1.09,258,.29,.14)
    solid(x,258,.56,.54)
  }
  // Two inland freight lanes with two transverse passages to the pier.
  freightCanvas({part,box,post,iron,clock})
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const x=74+8*i,z=215.75+5.5*j
    box(cement,0xb6ae94,x+2,.49,z,8,.44,5.5)
  }
  for(const side of sides){
    for(let lane=0;lane<3;lane++){
      const x=104+side*(7+lane*7)
      for(let j=0;j<4;j++){
        const z=freightRow(j)
        if((lane===1&&j===1)||(lane===0&&j===3))continue
        const n=stackCount(side,lane,j)
        const open=freightPass(x,z)
        for(let k=0;k<n;k++)cargo(x,z,stripe[(j+lane+k+(side>0?2:0))%4],k,.71,k===0&&!!open)
      }
      for(const s of sides)for(let i=0;i<8;i++)box(iron,ochre,x+s*1.76,.722,221+i*3.62,.095,.015,2.62)
    }
    for(let j=0;j<3;j++){
      const x=104+side*27,z=220+j*14
      post(iron,slate,x,6.35,z,.16,11.47)
      solid(x,z,.39,.39)
      box(iron,navy,x,12.2,z,4.53,.28,.77)
      for(let k=-2;k<=2;k++)box(glow,cream,x+k*.84,12.01,z,.69,.115,.58)
    }
  }
  for(let j=0;j<9;j++){
    const x=104+3.6*(j-4)
    if(abs(x-104)<3)continue
    box(iron,navy,x,.93,214.02,3.6,.65,.49)
    solid(x,214.02,3.6,.49)
    for(let k=-2;k<=2;k++)box(iron,ochre,x+k*.7,1,214.29,.29,.45,.051,0,.45)
  }
}
