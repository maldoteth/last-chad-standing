import * as T from 'three'
import {height,riverZ} from './world.js'

const {sin,cos,PI}=Math
const tau=PI*2
export function districts(scene,blocks,surface,low){
  const plaster=surface('damaged_plaster',1),wood=surface('brown_planks_03',1)
  const cement=surface('cracked_concrete',1),tiles=surface('clay_roof_tiles',1)
  const iron=new T.MeshStandardMaterial({roughness:.42,metalness:.42})
  const glow=new T.MeshBasicMaterial(),stone=surface('rock_face_03',1)
  const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,20)
  const rock=new T.IcosahedronGeometry(1,2)
  const points=rock.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
    const s=1+.14*sin(6*x+3*z)*cos(3*y)+.09*sin(9*z-4*y)
    points.setXYZ(i,s*x,s*y,s*z)
  }
  rock.computeVertexNormals()
  const groups=new Map(),obj=new T.Object3D(),labels=[]
  function part(geo,mat,c,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    const key=geo.id+'-'+mat.id
    if(!groups.has(key))groups.set(key,{geo,mat,rows:[]})
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,'YXZ')
    obj.scale.set(w,h,d);obj.updateMatrix()
    groups.get(key).rows.push([obj.matrix.clone(),new T.Color(c)])
  }
  const box=(...args)=>part(cube,...args)
  const post=(m,c,x,y,z,r,h)=>part(tube,m,c,x,y,z,r,h,r)
  const solid=(x,z,w,d)=>blocks.push({x,z,w:w/2,d:d/2})
  const dark=0x273236,cream=0xffeed0,gold=0xe89835,teal=0x4e9384,red=0xb44934
  function sign(text,x,y,z,w,color='#ffd79e',angle=0){
    const canvas=document.createElement('canvas')
    canvas.width=768;canvas.height=112
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#122328';ctx.fillRect(0,0,768,112)
    ctx.fillStyle=color;ctx.fillRect(6,5,756,3);ctx.fillRect(6,104,756,3)
    ctx.font='bold 72px Arial';ctx.textAlign='center'
    ctx.fillText(text,384,82,730)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    const board=new T.Mesh(new T.PlaneGeometry(w,w*112/768),new T.MeshBasicMaterial({map}))
    board.position.set(x,y,z);board.rotation.y=angle;scene.add(board);labels.push(board)
  }
  function facade(x,z,w,d,h,paint,roof=true){
    const y=height(x,z)
    box(plaster,paint,x,y+h/2-.22,z,w,h+.44,d)
    solid(x,z,w,d)
    for(const side of [-1,1]){
      const front=z+side*(d*.5+.035)
      for(const col of [-.32,.32]){
        const cx=x+col*w
        box(iron,0x162a31,cx,y+1.55,front,w*.21,1.27,.1)
        for(const dy of [.89,2.21])box(wood,cream,cx,y+dy,front,w*.25,.105,.18)
        for(const dx of [-.115,0,.115])box(iron,cream,cx+dx*w,y+1.55,front+side*.065,.065,1.29,.08)
      }
      box(wood,dark,x,y+1.12,front,1.02,2.24,.1)
      for(let j=0;j<8;j++)box(wood,0x957656,x,y+.17+j*.26,front+side*.07,.91,.2,.045)
      box(wood,cream,x,y+h-.25,front,w+.26,.16,.25)
      if(roof)box(tiles,cream,x,y+h+.29,z+side*d*.25,w+.68,.19,d*.57+.44,0,0,side*.33)
    }
    if(roof)box(wood,dark,x,y+h+.34+d*.09,z,w+.55,.17,.2)
    return y
  }
  // Octagonal courtyard, broken double colonnade and two gallery wings.
  const floor=new T.CylinderGeometry(7.7,7.7,.09,8)
  part(floor,cement,0xd8d4be,0,1.071,0,1,1,1,PI/8)
  for(let i=0;i<8;i++){
    const a=i*PI/4,x=sin(a)*10,z=cos(a)*10,y=1.1
    const h=[5,4.7,5,3.7,5,5,4.1,5][i]
    solid(x,z,1.45,1.45)
    post(plaster,cream,x,y+h/2-.2,z,.49,h+.4)
    for(const [level,r,t] of [[.19,.84,.52],[.56,.68,.2],[.8,.57,.17],[h-.44,.6,.2],[h-.19,.76,.34]]){
      post(cement,cream,x,y+level,z,r,t)
    }
    for(let j=0;j<12;j++){
      const u=j*PI/6
      post(plaster,0xdfceb4,x+.48*cos(u),y+h/2+.19,z+.48*sin(u),.056,h-1.3)
    }
    if(i!==2&&i!==3&&i!==6){
      const b=a+PI/8,cx=sin(b)*9.24,cz=cos(b)*9.24
      for(const [level,w,t,d,m] of [[4.88,7.81,.59,1.15,plaster],[5.26,8.16,.22,1.63,cement],[4.49,7.92,.16,1.39,cement]]){
        box(m,cream,cx,y+level,cz,w,t,d,b)
      }
      for(let j=-7;j<=7;j++)box(wood,0x997450,cx+j*.51*cos(b),y+5.48,cz-j*.51*sin(b),.19,.17,1.97,b)
      for(const side of [-1,1]){
        box(wood,0x785740,cx+side*2.92*cos(b),y+3.97,cz-side*2.92*sin(b),2.42,.21,.34,b,side*.73)
      }
    }
    box(iron,0xe6ba67,sin(a)*5.5,1.122,cos(a)*5.5,4.58,.012,.09,a)
    box(iron,0x354146,sin(a)*5.35,1.122,cos(a)*5.35,4.42,.012,.16,a)
  }
  for(const side of [-1,1]){
    const x=side*14.5,z=0,y=facade(x,z,5.5,6,3.4,0xe1bc89,false)
    box(cement,cream,x,y+3.38,z,6.6,.31,7.1)
    for(const end of [-1,1]){
      for(let j=-3;j<=3;j++){
        box(wood,dark,x+j*.91,y+4.05,z+end*3.3,.094,1.15,.094)
      }
      box(wood,dark,x,y+4.62,z+end*3.3,5.7,.1,.14)
      for(const col of [-1,1])box(plaster,cream,x+col*2.51,y+4.9,z+end*2.5,.37,3,.37)
      box(tiles,cream,x,y+6.65,z+end*1.61,6.7,.23,3.68,0,0,end*.28)
    }
    sign('SHIREDEAN',x,y+3.19,z+3.61,4.8)
  }
  // Bars above the surf and striped awnings in the market.
  for(const [x,z,name,c] of [[-29,25,'THE PALMS',teal],[-24,25,'PALMY ROW',red],[-19,25,'SUNSET',gold],[-36,10,'MARKET',red],[-31,10,'LEE’S PARK',teal]]){
    const y=facade(x,z,4.6,3.2,3.15,c)
    for(let j=-5;j<=5;j++)box(wood,j%2?cream:c,x+j*.42,y+2.41,z+2.26,.425,.089,1.6,0,0,.26)
    for(const side of [-1,1])box(wood,dark,x+side*2.16,y+1.16,z+2.87,.11,2.47,.11)
    sign(name,x,y+2.96,z+1.82,3.87,c===teal?'#7affd2':'#ffd99b')
    box(wood,0x785239,x,y+.53,z+1.99,3.96,1.04,.65)
    box(wood,cream,x,y+1.09,z+2,4.1,.1,.8)
    solid(x,z+2,4,.68)
  }
  // Market counters, fruit trays and shaded seating.
  for(const x of [-36,-31,-29,-24,-19]){
    const z=x< -30?10:25,y=height(x,z)
    for(let j=-1;j<=1;j++){
      const px=x+j*1.24
      if(x< -30){
        box(wood,0xbc8a54,px,y+1.24,z+2,.95,.19,.48)
        for(let k=0;k<7;k++)part(rock,plaster,j===0?gold:red,px+.35*sin(k*2.5),y+1.38,z+2+.17*cos(k*3),.12,.13,.12,k)
      }else{
        post(iron,dark,px,y+.36,z+2.79,.074,.78)
        post(wood,red,px,y+.79,z+2.79,.29,.13)
        for(let k=0;k<4;k++)post(iron,k%2?teal:gold,px+.16*k-.25,y+1.31,z+1.9,.05,.33)
      }
    }
  }
  const shade=new T.ConeGeometry(1.32,.55,12)
  for(let i=0;i<5;i++){
    const x=-25+i*4.2,z=36.6+1.16*sin(i*4),y=height(x,z)
    if(Math.abs(x+16)<2.5)continue
    post(wood,dark,x,y+.97,z,.046,2.31)
    part(shade,plaster,i%2?teal:red,x,y+2.2,z,1,1,1)
    for(const side of [-1,1]){
      box(wood,cream,x+side*.67,y+.25,z,.62,.14,1.52)
      box(wood,cream,x+side*.67,y+.53,z-.91,.62,.12,.8,0,0,.91)
      for(const end of [-1,1])box(wood,dark,x+side*.67,y+.1,z+end*.61,.56,.24,.09)
    }
  }
  // Terraced gardens, distribution yard and port.
  facade(-36,-7,5.8,3.9,3.4,0x944634)
  for(let i=0;i<5;i++){
    const x=-40+i*1.7
    box(wood,0x664532,x,height(x,-1),-1,1.16,.28,5.8)
    for(let j=0;j<13;j++){
      const z=-3.8+j*.45
      part(rock,plaster,j%2?0x498334:0x729145,x,height(x,z)+.17,z,.39,.38,.39,j)
    }
  }
  function cargo(x,z,c,stack=0){
    const y=height(x,z)+stack*2.56
    if(!stack)solid(x,z,2.5,5.5)
    box(iron,c,x,y+1.16,z,2.46,2.72,5.49)
    for(let j=-5;j<=5;j++)box(iron,c,x+.21*j,y+2.54,z,.09,.058,5.44)
    for(const side of [-1,1]){
      box(iron,dark,x,y+2.46,z+side*2.78,2.56,.12,.1)
      box(iron,dark,x,y+.08,z+side*2.78,2.56,.12,.1)
      box(iron,dark,x,y+1.27,z+side*2.771,.042,2.47,.09)
      for(const dx of [-.5,.5])box(iron,dark,x+dx,y+1.1,z+side*2.87,.36,.052,.056)
    }
    for(const s of [-1,1]){
      for(let i=-11;i<=11;i++)box(iron,c,x+s*1.245,y+1.29,z+i*.23,.094,2.38,.095)
      for(const h of [.1,2.49])box(iron,dark,x+s*1.23,y+h,z,.14,.12,5.6)
      for(let i=-2;i<=2;i++)box(iron,cream,x+i*.5,y+1.25,z+s*2.79,.049,2.41,.06)
      box(iron,cream,x+.7,y+1.82,z+s*2.82,.48,.3,.04)
    }
  }
  cargo(12,35,red);cargo(12,35,teal,1);cargo(19,35,teal);cargo(22,35,gold)
  cargo(-25,-16,teal);cargo(-17,-18,gold)
  facade(-21,-23,8,4,4.4,0x948074,false)
  for(const x of [-25,-17]){
    const y=height(x,-23)
    post(iron,0x714539,x,y+3.5,-23,.66,7.9)
    for(let j=0;j<5;j++)post(iron,j%2?cream:red,x,y+6+j*.47,-23,.71,.45)
  }
  const dock=height(16,38)
  for(let j=0;j<28;j++){
    const z=38+j*.36
    box(wood,0xab8061,16,dock-.04,z,4,.16,.349)
    if(j%4===0)for(const s of [-1,1])post(wood,dark,16+s*1.94,dock-.5,z,.145,2)
  }
  for(const x of [20,21.6])for(const z of [38,39.6])box(iron,gold,x,4,z,.24,8,.24)
  for(let i=0;i<8;i++){
    box(iron,gold,20.8,i+.5,38,1.86,.11,.12,0,i%2?.51:-.51)
    box(iron,gold,20.8,i+.5,39.6,1.86,.11,.12,0,i%2?.51:-.51)
  }
  for(let i=0;i<15;i++)box(iron,gold,11+i,8.5,38.8,1.44,.14,.18,0,i%2?.78:-.78)
  for(const y of [8,9])box(iron,gold,18,y,38.8,16,.19,.79)
  box(iron,dark,24,7.9,38.8,2.65,1.62,1.79)
  post(iron,dark,13,6.1,38.8,.035,3.9);box(iron,gold,13,4.1,38.8,.61,.53,.49)
  // Squat concrete shelters and open-air training court.
  for(const [x,z] of [[30,15],[37,15],[34,22]]){
    const y=height(x,z)
    post(cement,0x8a8e7d,x,y+1.07,z,2.46,2.91)
    post(cement,0x777b6c,x,y+2.5,z,2.81,.48)
    solid(x,z,4.68,4.68)
    for(let j=0;j<16;j++){
      const a=j*PI/8
      if(j%8===0)continue
      box(cement,0x828070,x+sin(a)*2.46,y+.95,z+cos(a)*2.46,.22,2.83,.25,a)
    }
    post(iron,dark,x,y+2.79,z,.93,.18)
    post(iron,0x7a7368,x,y+2.89,z,.79,.1)
    for(let j=-3;j<=3;j++)box(iron,dark,x+j*.16,y+2.97,z,.07,.055,1.12)
    post(iron,dark,x+1.5,y+3.9,z,.037,2.68)
    post(glow,0xff6346,x+1.5,y+5.29,z,.095,.16)
    for(const s of [-1,1]){
      box(iron,dark,x,y+1.08,z+s*2.4,1.55,2.32,.21)
      box(glow,s>0?0x8bffcf:0xff7f3a,x,y+2.31,z+s*2.54,1.36,.085,.08)
      for(let j=0;j<6;j++)box(iron,0x435550,x,y+.21+j*.34,z+s*2.51,1.34,.29,.048)
    }
  }
  const bags=[]
  for(const x of [17.8,24.2]){
    const y=height(x,-4)
    for(const z of [-7,-1]){
      post(iron,dark,x,y+1.4,z,.108,3.35)
      solid(x,z,.22,.22)
    }
    box(iron,dark,x,y+3,-4,.24,.24,6.4)
    for(const z of [-5.6,-2.4]){
      const bag=new T.Group()
      bag.position.set(x,y+3,z)
      const skin=new T.MeshStandardMaterial({color:0x95231b,roughness:.54})
      const sack=new T.Mesh(new T.CylinderGeometry(.245,.24,1.27,16),skin)
      sack.position.y=-1.53;sack.castShadow=true;bag.add(sack)
      for(const h of [-1,-2]){
        const band=new T.Mesh(new T.CylinderGeometry(.25,.25,.12,16),iron)
        band.position.y=h;bag.add(band)
      }
      const chain=new T.Mesh(new T.CylinderGeometry(.026,.026,.94,6),iron)
      chain.position.y=-.45;bag.add(chain)
      scene.add(bag);bags.push(bag)
    }
  }
  sign('RIPPED ROAD',21,4.32,-7.1,4.3)
  for(let j=-4;j<=4;j++){
    const x=-16+j*2.6,z=39+1.5*cos(j*.6)
    if(Math.abs(j)!==1){
      box(cement,cream,x,height(x,z)+.16,z,2.58,.94,.48)
      solid(x,z,2.58,.48)
    }
  }
  // A shallow channel connects the falls to the eastern coast.
  const water=new T.MeshStandardMaterial({color:0x238987,roughness:.28,metalness:.08})
  water.onBeforeCompile=shader=>{
    shader.uniforms.flow=stream.uniforms.time
    shader.fragmentShader='uniform float flow;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      if(p.z< -38.7||length(p.xz)>46.)discard;
      if(length(p.xz)>42.&&abs(p.z+14.)>2.25)discard;
      float ripple=.095*sin(p.x*8.-flow*3.+sin(p.z*9.))+.067*cos(p.z*13.+flow*2.);
      normal=normalize(normal+vec3(ripple,ripple*.4,-ripple));
      float ripples=sin(p.x*7.-p.z*4.-flow*1.3+cos(p.x*2.1)+sin(p.z*6.));
      diffuseColor.rgb*=.68+.12*ripples;
      diffuseColor.rgb+=vec3(.21,.32,.31)*smoothstep(.76,.99,ripples)*smoothstep(.32,.98,cos(p.z*15.+p.x*3.-flow*2.));
    `)
  }
  const channel=new T.PlaneGeometry(68,33,68,1).rotateX(-PI/2)
  const bed=channel.attributes.position
  for(let i=0;i<bed.count;i++){
    bed.setY(i,-.43*T.MathUtils.smoothstep(bed.getX(i)+10,36,43))
  }
  channel.computeVertexNormals()
  const river=new T.Mesh(channel,water)
  river.position.set(10,.39,-23.5);river.receiveShadow=true
  const zBridge=riverZ(13)
  for(let i=-10;i<=10;i++){
    box(wood,0xaa8058,13,1.17,zBridge+i*.33,3.32,.15,.313)
    if(i%5===0)for(const side of [-1,1]){
      post(wood,dark,13+side*1.57,1.13,zBridge+i*.33,.082,2.1)
    }
  }
  for(const side of [-1,1])box(wood,0x825e41,13+side*1.57,2.13,zBridge,.12,.12,6.82)
  for(let i=0;i<80;i++){
    const x=-16+i*.72
    if(Math.abs(x-13)<2.2)continue
    const z=riverZ(x)+(i%2?1:-1)*(1.46+.45*sin(i*6.1))
    const size=.17+.14*(1+sin(i*5.3))
    part(rock,stone,0x766e5b,x,height(x,z)-.18,z,size*1.6,size,size,i)
  }
  // Basalt, glowing caldera fissures and the falls.
  const hot=new T.MeshBasicMaterial({color:0xff5e0c})
  for(let i=0;i<54;i++){
    const a=i*2.4,r=3.8+(i%7)*.94,x=20+sin(a)*r,z=-34+cos(a)*r
    const y=height(x,z),s=.68+(i%4)*.29
    if(Math.abs(x-20)<2.35&&z> -34)continue
    part(rock,stone,0x403733,x,y-.82,z,s,s*.77,s*1.28,a,.2)
    if(s>1)solid(x,z,s*1.3,s*1.35)

  }
  post(hot,0xff9630,20,height(20,-34)+.19,-34,2.22,.12)
  const cinders=new T.BufferGeometry(),ember=[]
  for(let i=0;i<(low?72:180);i++)ember.push(20+sin(i*2.4)*1.6,i*.217,-34+cos(i*2.4)*1.6)
  cinders.setAttribute('position',new T.Float32BufferAttribute(ember,3))
  for(let j=-6;j<=6;j++){
    const x=-16+j*1.49,z=-39+.08*j*j,h=6.8-.61*Math.abs(j)
    part(rock,stone,0x75807b,x,h*.35,z,2,h*.81,1.95,j*.43,.15)
    solid(x,z,2.5,2.4)
  }
  const stream=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time;void main(){
      float h=v.y*5.+time*2.8;
      float p=sin(155.*v.x+sin(h*2.))*.19+sin(62.*v.x-h)*.16+sin(277.*v.x+2.*h)*.17;
      float mist=1.-smoothstep(0.,.22,v.y);
      gl_FragColor=vec4(mix(vec3(.27,.56,.63),vec3(.94,.99,1.),clamp(.56+p+mist,0.,1.)),smoothstep(0.,.14,min(v.x,1.-v.x))*.92);
    }`
  })
  scene.add(river)
  const sparks=new T.Points(cinders,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:stream.uniforms,
    vertexShader:`uniform float time;varying float alpha;void main(){
      float a=fract(time*.41+position.y);
      vec3 p=vec3(position.x+a*.86,7.56+4.*a,position.z+sin(position.y*8.+time)*a);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      alpha=1.-a;gl_PointSize=clamp(54./-eye.z,1.,14.);gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying float alpha;void main(){vec2 uv=gl_PointCoord-.5;gl_FragColor=vec4(1.,.27,.03,alpha*exp(-11.*dot(uv,uv)));}`
  }))
  sparks.frustumCulled=false;scene.add(sparks)
  const falls=new T.Mesh(new T.PlaneGeometry(6,7.22),stream)
  falls.position.set(-16,3.95,-36.49);falls.rotation.x=-.15;scene.add(falls)
  const spray=new T.BufferGeometry(),drops=[]
  for(let i=0;i<(low?230:520);i++)drops.push(-16+2.52*sin(i*4.5),i*.21,-35.8+cos(i*.15)*.76)
  spray.setAttribute('position',new T.Float32BufferAttribute(drops,3))
  scene.add(new T.Points(spray,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:stream.uniforms,
    vertexShader:`uniform float time;varying float alpha;void main(){
      float a=fract(time*.68+position.y);
      vec3 p=vec3(position.x,.38+sin(3.14159*a)*(.52+.34*cos(position.y)),position.z+a*1.2);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      alpha=(1.-a)*.46;gl_PointSize=clamp(124./-eye.z,1.,38.);gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying float alpha;void main(){vec2 uv=gl_PointCoord-.5;gl_FragColor=vec4(.85,.96,1.,alpha*exp(-14.*dot(uv,uv)));}`
  })))
  for(const {geo,mat,rows} of groups.values()){
    const set=new T.InstancedMesh(geo,mat,rows.length)
    rows.forEach(([matrix,tint],j)=>{set.setMatrixAt(j,matrix);set.setColorAt(j,tint)})
    set.castShadow=mat!==glow&&mat!==hot;set.receiveShadow=true
    scene.add(set)
  }
  return (time,eye,player)=>{
    stream.uniforms.time.value=time
    for(const board of labels)board.visible=eye.distanceToSquared(board.position)<900
    for(const bag of bags){
      const near=player&&Math.hypot(player.p.x-bag.position.x,player.p.z-bag.position.z)<1.6
      if(near&&player.attack?.done&&bag.userData.last!==player.attack){
        bag.userData.last=player.attack;bag.userData.t=time
      }
      const age=time-(bag.userData.t??-10)
      bag.rotation.z=.65*sin(age*5.4)*Math.exp(-age*1.9)
    }
  }
}
