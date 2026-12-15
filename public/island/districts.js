import * as T from 'three'
import {height} from './world.js'

const {sin,cos,PI}=Math
const tau=PI*2
export function districts(scene,blocks,surface,low){
  const plaster=surface('damaged_plaster',1),wood=surface('brown_planks_03',1)
  const cement=surface('cracked_concrete',1),tiles=surface('clay_roof_tiles',1)
  const iron=new T.MeshStandardMaterial({roughness:.42,metalness:.42})
  const glow=new T.MeshBasicMaterial(),stone=surface('rock_face_03',1)
  const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,20)
  const rock=new T.DodecahedronGeometry(1,1)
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
    for(const s of [-1,1]){
      for(let i=-11;i<=11;i++)box(iron,c,x+s*1.245,y+1.29,z+i*.23,.065,2.38,.095)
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
  // Basalt, glowing caldera fissures and the falls.
  const hot=new T.MeshBasicMaterial({color:0xff5e0c})
  for(let i=0;i<54;i++){
    const a=i*2.4,r=2.5+(i%7)*.94,x=20+sin(a)*r,z=-34+cos(a)*r
    const y=height(x,z),s=1.2+(i%4)*.34
    part(rock,stone,0x403733,x,y-.82,z,s,s*.77,s*1.28,a,.2)
    if(i%4===0)box(hot,0xff8d31,x,y+.13,z,.13,.1,1.8,a,.25)
  }
  post(hot,0xff9630,20,height(20,-34)+.04,-34,2.15,.12)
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
  const falls=new T.Mesh(new T.PlaneGeometry(6,6.4),stream)
  falls.position.set(-16,4.04,-36.82);scene.add(falls)
  for(const [i,{geo,mat,rows}] of groups.entries()){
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
