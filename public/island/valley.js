import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,PI,abs}=Math
const sides=[-1,1]
const cream=0xf3deb3,oak=0xb3814b,red=0xb05239,ink=0x283337,brass=0xe99932,green=0x38746c
export const valleyLane=(x,z)=>x< -200&&x> -268&&z> -56&&z<16||
  x< -109&&x> -165&&z> -157&&z< -95||
  abs(x+234)<4&&z>8&&z<63||
  x>=-238&&x<=-149&&abs(z+51+(x+234)*.64)<4.6||
  z< -149&&z> -199&&abs(x+136.5+(z+153)*.72)<4.3

// Ease the chase camera under the trusses before the lens reaches
// either side door or the hanging flowers over the southern track.
export function valleyCeiling({x,z}){
  const edge=Math.max(0,abs(x+136.5)-22,abs(z+139)-7.5)
  if(edge<5)return 4.55+1.6*edge*edge
  const dx=abs(x+234)
  if(dx>12)return Infinity
  const barn=Math.max(0,dx-5.73,abs(z+41)-7.96)
  const arch=Math.max(0,abs(dx-7.6)-1.22,abs(z-2.5)-5.59)
  return Math.min(3.71+1.6*barn*barn,3.32+1.6*arch*arch)
}

function leaves(count=8){
  // A fluted blade with a folded central vein and a drooping tip.
  const vertices=[],indices=[],colors=[]
  for(let j=0;j<count;j++){
    const a=j*2.4,r=.24+.12*cos(j*4),h=.46+.19*sin(j*5)
    for(let i=0;i<=4;i++){
      const t=i/4,w=.088*sin(PI*t)+.002,d=r*t
      for(const k of [-1,0,1]){
        vertices.push(d*cos(a)-w*k*sin(a),h*sin(t*1.96)-abs(k)*w*.58,d*sin(a)+w*k*cos(a))
        const light=(.39+.65*t)*(k===0?1.14:.93)+.07*sin(8*j)
        colors.push(light*(.86+.25*t),light,light*.87)
        if(i&&k<1){
          const b=vertices.length/3-1
          indices.push(b-3,b,b+1,b-3,b+1,b-2)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  g.computeBoundingSphere()
  g.boundingSphere.radius+=.13
  return g
}

function seedBed(low){
  // Two planted ridges above a shallow centre furrow. Lower the soil
  // against the boards and keep the rim vertices shared in height.
  const soil=new T.BoxGeometry(1,1,1,12,1,low?16:36)
  const {position,uv,normal}=soil.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    if(position.getY(i)>0){
      const ridge=sin(2*PI*x)**2
      const lump=.043*sin(73*z+14*x)+.036*cos(133*z-3*x)
      position.setY(i,.29+.23*ridge+lump)
    }
    if(normal.getY(i)>.5)uv.setXY(i,x*.92,z*6.1)
  }
  soil.computeVertexNormals()
  return soil
}

export function valley(scene,{box,part,post,sign,solid,cargo,wood,cement,tiles,plaster,iron,glow,low,earth,mulch}){
  let seed=9141
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const leaf=leaves(),greens=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.83,vertexColors:true})
  const soil=seedBed(low),windTime={value:0}
  const windDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  // Root the stems and carry the same wave across neighbouring plots.
  // Resolve the breeze in local axes so randomly rotated plants agree.
  function rustle(shader){
    shader.uniforms.cropTime=windTime
    shader.vertexShader='uniform float cropTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 plot=instanceMatrix[3].xz;
      float phase=cropTime*1.8-dot(plot,vec2(.31,.19));
      float wave=sin(phase)+.36*sin(phase*2.7+.61*cropTime);
      float tip=position.y*position.y;
      vec3 breeze=vec3(.85,0.,.527);
      vec2 axes=vec2(dot(normalize(instanceMatrix[0].xyz),breeze),dot(normalize(instanceMatrix[2].xyz),breeze));
      transformed.xz+=axes*tip*(.081*wave+.038*sin(5.3*cropTime+position.z*7.+phase));
      transformed.y-=tip*.038*wave*wave;
    `)
  }
  greens.onBeforeCompile=windDepth.onBeforeCompile=rustle
  greens.userData.windDepth=windDepth
  const fruit=new T.IcosahedronGeometry(1,0)
  const vine=leaves(low?3:4)
  const water=new T.MeshStandardMaterial({color:0x48796d,roughness:.19,metalness:.32})
  const tube=new T.CylinderGeometry(1,1,1,12)
  const drum=(c,x,y,z,r,d)=>part(tube,iron,c,x,y,z,r,d,r,0,0,PI/2)
  // Keep bare lateral furrows between plots and a continuous footpath
  // down the centre through the original potting shed.
  for(const s of sides)for(let j=0;j<4;j++)for(let i=0;i<6;i++){
    if(j===0&&s===1&&i>=2||j===1&&s===1&&i>=3)continue
    const x=-234+s*(7.6+3.47*i),z=2.5-j*13.7
    const y=earth(x,z)
    const kind=(i+2*j+(s>0?1:0))%4
    // Cut two cart tracks through the beds. Each remaining section
    // carries its own end boards, crop boundary and collision box.
    const lane=j===0?2.5:j===3?-40:null
    const plots=lane===null?[[z-5.2,z+5.2]]:[[z-5.2,lane-2.1],[lane+2.1,z+5.2]]
    for(const [start,end] of plots){
      const mid=(start+end)/2,length=end-start
      part(soil,mulch,kind%2?0xa5805e:0x92755c,x,y+.021,mid,1.58,.21,length-.04)
      for(const tip of [start+.038,end-.038])box(wood,oak,x,y+.096,tip,1.61,.22,.076)
      for(const side of sides)box(wood,oak,x+side*.8,y+.096,mid,.084,.22,length-.01)
      solid(x,mid,1.68,length)
      if(i%2===0){
        const ditch=x+s*1.66
        box(cement,0x9d906b,ditch,y+.021,mid,.55,.075,length)
        box(water,0xffffff,ditch,y+.064,mid,.456,.014,length-.04)
      }
    }
    // Flowering vines over the four beds flanking the market approach.
    // Keep all uprights inside the existing raised timber footprint.
    if(i===0&&j<2){
      const top=y+(j===0?3.72:3.04)
      for(const side of sides){
        const px=x+side*.55
        box(wood,oak,px,top,z,.135,.215,10.56)
        for(let n=-2;n<=2;n++){
          const pz=z+2.4*n
          if(j===0&&n===0)continue
          box(wood,green,px,(top+y)/2,pz,.14,top-y,.14)
          box(iron,ink,px,y+.31,pz,.165,.4,.165)
          box(wood,cream,px,top-.19,pz,.19,.09,.19)
          for(const d of sides){
            if(n*d===2)continue
            box(wood,oak,px,top-.37,pz+.31*d,.091,.87,.091,0,0,d*.785)
          }
          for(let k=0;k<6;k++){
            const a=k*2.7+n
            part(vine,greens,0x557733,px+.09*cos(a),y+.34+k*.39,pz+.09*sin(a),.75,.95,.79,a,.58)
          }
        }
      }
      for(let n=0;n<17;n++){
        const pz=z-4.8+.6*n
        box(wood,n%4?oak:cream,x,top+.128,pz,1.74,.117,.103)
        const phase=n*4.9+j*9+s
        for(const d of sides){
          const px=x+.52*d
          const lush=.87+.31*cos(phase+2*d)
          part(vine,greens,d===1?0x72933b:0x51702c,px,top+.16,pz,1.84,lush,1.72,phase)
          const drop=.38+.66*(.5+.5*sin(phase+d))
          for(let k=0;k<(low?2:4);k++){
            const t=k/(low?2:4),h=top+.23-drop*t
            const vx=px+d*(.18+.08*sin(k+n))
            part(vine,greens,0x547833,vx,h,pz,1.27-t*.5,.82,1.03,phase+k,2.7)
            if(cos(phase+d)<-.24)continue
            for(let b=0;b<3;b++){
              const a=phase+b*2.1,r=(.095-.042*t)*(1+.21*sin(a))
              part(fruit,plaster,b===1?0xff9274:j?0xd13b63:0xb42654,
                vx+d*.135+r*cos(a),h+r*sin(a)-.08,pz+.12*sin(a),r,r*1.12,r*.84,a)
            }
          }
        }
      }
    }
    for(let k=0;k<(low?13:19);k++)for(const side of sides){
      const px=x+side*.37+.13*(random()-.5),pz=z-4.86+9.72*k/(low?12:18)
      const size=.88+.43*random(),h=size*[1.05,1.48,.75,1.93][kind]
      const heading=random()*PI,fruitTurn=kind%2?0:random()
      if(lane!==null&&abs(pz-lane)<2.33)continue
      part(leaf,greens,[0x6e932f,0x42682a,0x909e3e,0x647733][kind],px,y+.097,pz,size,h,size,heading)
      if(kind===0||kind===2){
        part(fruit,plaster,kind===0?0xe78020:0xa63223,px+.14,y+.19+h*.15,pz,.137,.124,.134,fruitTurn)
      }
    }
  }
  // An open threshing barn with sliding doors, ridge vents and braces.
  for(const s of sides){
    const x=-234+s*4.78
    // Opposing side doors meet the northern track. Keep the sliding
    // panels on the outside of the wall, clear of the through route.
    for(const [mid,length] of [[-45.075,6.15],[-35.925,4.15]]){
      box(wood,red,x,3.39,mid,.22,4.86,length)
      solid(x,mid,.4,length+.22)
    }
    box(wood,red,x,5.47,-40,.22,.71,4)
    box(iron,ink,x+s*.23,5.14,-40,.19,.16,8.52)
    for(const side of sides){
      const centre=-40+side*3.14
      for(let slat=0;slat<8;slat++)
        box(wood,slat%2?0x2d594d:green,x+s*.24,3.12,centre+(slat-3.5)*.24,.14,3.87,.232)
      for(const h of [1.46,4.76])box(wood,cream,x+s*.34,h,centre,.08,.14,1.94)
      box(wood,oak,x+s*.34,3.11,centre,.08,3.77,.145,0,0,side*.493)
      box(iron,ink,x+s*.42,3.1,centre-side*.76,.09,.43,.075)
      box(glow,0xffcb71,x+s*.23,4.61,-40+side*2.03,.15,.29,.17)
    }
    box(tiles,0xa25a41,-234+s*2.65,7.04,-41,6.02,.21,15.49,0,-s*.45)
    for(let k=0;k<=7;k++){
      const z=-48+k*2
      if(z!==-40)box(wood,cream,x,3.59,z,.4,5.26,.24)
      box(wood,oak,-234+s*2.47,6.71,z,5.48,.21,.22,0,-s*.45)
      box(wood,oak,-234+s*3.71,5.04,z,2.75,.19,.19,0,-s*.71)
      if(s===1)box(wood,cream,-234,5.94,z,9.68,.18,.21)
    }
    for(const z of [-48,-34]){
      const side=z===-48?-1:1
      const px=-234+s*3.51
      box(wood,red,px,3.49,z,2.65,4.83,.26)
      solid(px,z,2.65,.26)
      for(const y of [1.4,5.55])box(wood,cream,px,y,z+side*.16,2.64,.19,.12)
      box(wood,cream,px,3.46,z+side*.16,4.86,.16,.11,0,s*1.05)
      if(s===1)for(let k=0;k<8;k++)box(wood,red,-234,6.11+k*.242,z,9.6-k*1.09,.26,.24)
      box(wood,cream,-234+s*2.61,7.09,z+side*.61,5.91,.212,.2,0,-s*.45)
    }
    for(let k=0;k<3;k++){
      const px=-234+s*3.63,pz=[-36.12,-43.42,-45.62][k]
      for(let layer=0;layer<=k%2;layer++){
        const py=1.62+layer*.99
        box(wood,0xe6ba65,px,py,pz,1.55,.98,1.96)
        for(const t of sides)box(iron,0x60492e,px,py,pz+t*.57,1.58,1,.054)
      }
      solid(px,pz,1.55,1.96)
    }
  }
  for(const z of [-34,-48])sign('SEED HOUSE',-234,6.19,z+(z===-34?.22:-.22),4.95,'#f6dc9c',z===-34?0:PI)
  // Wind pump and elevated header tank feed the southern furrows.
  const mx=-212,mz=-4
  for(const s of sides)for(const t of sides){
    box(iron,green,mx+s*1.07,6.88,mz+t*1.07,.22,12.15,.22,0,s*.096,-t*.096)
  }
  solid(mx,mz,3.3,3.3)
  for(let k=0;k<5;k++){
    const y=1.69+2.23*k,w=3.16-k*.41
    box(wood,oak,mx,y,mz,w,.16,w)
    for(const s of sides)box(iron,green,mx,y+1.12,mz+s*(w-.29)*.5,Math.hypot(w,2.26),.138,.12,0,s*Math.atan2(2.26,w))
  }
  const vanes=[]
  for(let k=0;k<18;k++){
    const a=k*PI/9
    vanes.push(new T.BoxGeometry(.161,3.69,.14).translate(0,1.91,0).rotateZ(a))
    vanes.push(new T.BoxGeometry(.77,2.11,.079).rotateY(.34).translate(0,2.91,0).rotateZ(a))
  }
  // Both blade hoops and the crank behind the tower share the axle.
  for(const r of [1.91,3.8])vanes.push(new T.TorusGeometry(r,.046,6,54).translate(0,0,.03))
  vanes.push(new T.BoxGeometry(.61,.15,.13).translate(.199,0,-2.16),
    new T.CylinderGeometry(.094,.094,.36,12).rotateX(PI/2).translate(.385,0,-2.32))
  const rotor=new T.Mesh(mergeGeometries(vanes),new T.MeshStandardMaterial({color:0xc1bc9d,metalness:.38,roughness:.65}))
  rotor.position.set(mx,12.55,mz+1.06);rotor.castShadow=true;scene.add(rotor)
  drum(red,mx,12.55,mz+.71,.49,1.39)
  drum(ink,mx,12.55,mz-.54,.133,1.25)
  box(iron,green,mx,12.32,mz,1.28,.65,1.26)
  const drive=pumpDrive(scene,mx,mz-1.31)
  drive(0)
  post(iron,green,mx,4.14,mz-1.31,.26,6.22)
  for(const y of [1.56,6.38,7.23])post(iron,brass,mx,y,mz-1.31,.32,.13)
  // The delivery line crosses above the footpath and discharges inside
  // the tank rim. Keep both supports within the existing footprints.
  const line=mx+.75
  part(tube,iron,green,mx+.376,6.72,mz-1.31,.129,.76,.129,0,PI/2)
  drum(green,line,6.72,-8.455,.132,6.29)
  for(const z of [-5.31,-7.41,-10.51,-11.6])drum(ink,line,6.72,z,.201,.15)
  post(iron,green,line,6.48,-11.6,.137,.58)
  post(iron,brass,line,6.21,-11.6,.17,.08)
  post(iron,ink,line,5.94,-10.51,.086,1.52)
  post(wood,oak,-212,3.48,-13,2.89,4.78)
  solid(-212,-13,5.81,5.81)
  for(let k=0;k<5;k++)post(iron,ink,-212,1.41+k*1.08,-13,2.95,.138)
  part(new T.CylinderGeometry(2.89,2.89,.51,40,1,true),wood,oak,mx,6.1,-13,1,1,1)
  const lining=new T.MeshStandardMaterial({roughness:.71,side:T.BackSide})
  part(new T.CylinderGeometry(2.82,2.82,.51,40,1,true),lining,0x684530,mx,6.1,-13,1,1,1)
  part(new T.TorusGeometry(2.89,.081,6,40),iron,ink,mx,6.355,-13,1,1,1,0,0,PI/2)
  post(water,0xffffff,-212,5.89,-13,2.82,.035)
  for(const s of sides)for(let i=0;i<6;i++){
    const x=-234+s*(5.4+i*4.2)
    for(const z of [10,-30.6]){
      post(wood,oak,x,1.72,z,.13,1.5)
      if(i<5){
        for(const h of [1.56,2.17])box(wood,cream,x+s*2.1,h,z,4.23,.146,.104)
        solid(x+s*2.1,z,4.23,.18)
      }
    }
  }
  // Twin engine halls share a covered service lane with the pump house.
  const transfer=loadingBridge(scene,{box,part,post,solid,sign,iron,cement,glow,tube})
  const wheels=[]
  const rim=[
    new T.TorusGeometry(1.48,.126,8,48),
    new T.TorusGeometry(1.22,.043,6,40),
    new T.CylinderGeometry(.37,.37,.61,20).rotateX(PI/2)
  ]
  for(let i=0;i<8;i++){
    const angle=i*PI/4
    rim.push(new T.BoxGeometry(.152,1.29,.21).rotateY(.42).rotateZ(.19).translate(0,.86,0).rotateZ(angle))
    rim.push(new T.CylinderGeometry(.054,.054,.31,6).rotateX(PI/2).translate(0,1.48,0).rotateZ(angle))
  }
  const flywheel=mergeGeometries(rim)
  const bronze=new T.MeshStandardMaterial({color:brass,metalness:.55,roughness:.36})
  for(const s of sides){
    const x=-136.5+16*s
    const wall=x-5.56*s
    const paint=s<0?0x95543c:0x9c9176
    for(const [a,b] of [[-144.5,-144.18],[-133.82,-115.5]]){
      box(plaster,paint,x,4.15,(a+b)/2,11.1,6.74,b-a)
      solid(x,(a+b)/2,11.1,b-a)
    }
    box(plaster,paint,x,6.73,-139,11.1,1.58,10.36)
    box(cement,0x867f70,x,1.022,-139,11.1,.04,10.36)
    box(cement,0x675e51,x,1.29,-139,5,.52,1.6)
    solid(x,-139,5,1.6)
    const wheel=new T.Mesh(flywheel,bronze)
    wheel.position.set(x,3.32,-139)
    wheel.castShadow=true
    scene.add(wheel)
    wheels.push(wheel)
    drum(ink,x,3.32,-139,.18,1.54)
    for(const t of sides){
      const bearing=-139+t*.58
      box(iron,green,x,2.4,bearing,.47,1.76,.24)
      drum(green,x,3.32,bearing,.31,.26)
      drum(brass,x,3.32,bearing+.14*t,.21,.062)
      const pipe=x+t*2.08
      post(iron,green,pipe,3.74,-139,.247,4.46)
      for(const h of [1.71,2.92,3.21,5.48])post(iron,ink,pipe,h,-139,.32,.11)
      const jamb=x+t*5.42
      for(const z of [-144.04,-139,-133.96]){
        box(iron,ink,jamb,3.5,z,.26,4.95,.28)
        solid(jamb,z,.26,.28)
        for(let i=0;i<4;i++)box(iron,brass,jamb,1.28+.32*i,z,.28,.14,.29)
      }
      for(const z of [-141.59,-136.41]){
        box(iron,green,jamb,5.57,z,.52,.71,4.9)
        box(glow,cream,jamb,5.18,z,.24,.086,3.52)
        box(iron,ink,x,5.72,z,11,.44,.19)
        box(glow,cream,x,5.48,z,4.4,.062,.14)
        box(iron,ink,jamb,1.05,z,.37,.015,4.8)
        for(let i=-8;i<=8;i++)box(iron,0x757770,jamb,1.063,z+i*.27,.37,.013,.067)
      }
      for(const dz of [1,4.78])box(iron,brass,x,1.05,-139+t*dz,10.4,.014,.078)
    }
    for(const t of sides){
      box(iron,green,x+2.97*t,8.32,-130,6.39,.19,30.95,0,-t*.29)
      for(let j=0;j<30;j++)box(iron,ink,x+2.97*t,8.41,-144.5+j,6.41,.079,.084,0,-t*.29)
    }
    for(let k=2;k<5;k++){
      const z=-142+k*6
      box(iron,ink,wall,3.47,z,.34,4.92,4.52)
      for(let j=0;j<18;j++)box(iron,0x606865,wall-.22*s,1.24+j*.222,z,.18,.168,4.22)
      box(iron,brass,wall-.39*s,5.42,z,.58,.15,4.73)
      box(glow,cream,wall-.58*s,5.29,z,.21,.078,3.76)
      for(const t of sides)post(iron,brass,wall-.65*s,1.65,z+2.23*t,.092,1.19)
    }
    for(const t of sides){
      const z=-130+14.55*t
      for(let k=0;k<6;k++){
        const px=x-4.24+k*1.68
        box(iron,ink,px,5.87,z,1.44,2.12,.12)
        for(let j=0;j<4;j++)box(iron,0x939584,px,5.12+j*.48,z+.084*t,1.44,.051,.068)
      }
      box(iron,green,x,3.3,z,7.2,3.71,.16)
      sign(s===1?'TURBINE   02':'INTAKE   01',x,3.29,z+t*.16,6.54,'#ffcf62',t<0?PI:0)
    }
    for(let i=0;i<3;i++){
      const px=-136.5+s*(4.35+i*.78)
      drum(i===1?brass:green,px,6.2,-136,.31,22)
      for(let k=0;k<8;k++)drum(ink,px,6.2,-146+3*k,.364,.12)
    }
    for(let i=0;i<4;i++){
      const z=-127-i*6
      const px=-136.5+s*4.76
      post(iron,ink,px,3.45,z,.17,5.48)
      solid(px,z,.37,.37)
      box(iron,green,px,5.72,z,3.2,.28,.42)
      for(let k=0;k<6;k++)post(iron,k%2?ink:brass,px,1.3+.27*k,z,.182,.29)
    }
    for(let i=0;i<3;i++)cargo(-136.5+s*(15+i*3.2),-110,s===1?red:green,0,1.03)
    cargo(-136.5+s*18.2,-110,brass,1,1.03)
  }
  for(let j=0;j<18;j++){
    const z=-128.5-j
    box(iron,0x4b6664,-136.5,6.81,z,11.11,.15,1.01)
    box(iron,ink,-136.5,6.61,z,11.24,.26,.093)
    if(j%3===0)box(glow,cream,-136.5,6.44,z,2.87,.084,.21)
    for(const s of sides)box(iron,brass,-136.5+s*1.64,1.041,z,.103,.018,.71)
  }
  for(const z of [-127.92,-146.08]){
    box(iron,ink,-136.5,5.88,z,10.33,1.47,.29)
    sign(z> -130?'JON LOCH   ↑':'WATT’S ALLEY',-136.5,5.84,z+(z> -130?.17:-.17),7.68,'#ffd28f',z> -130?0:PI)
  }
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  return time=>{
    if(still.matches)return
    windTime.value=time
    rotor.rotation.z=-time*.41
    drive(rotor.rotation.z)
    transfer(time)
    wheels[0].rotation.z=time*1.72
    wheels[1].rotation.z=-time*1.55
  }
}

function pumpDrive(scene,x,z){
  const length=4.34
  const rod=new T.Mesh(mergeGeometries([
    new T.CylinderGeometry(.057,.057,length,8).translate(0,-length*.5,0),
    new T.CylinderGeometry(.152,.152,.117,12).rotateX(PI/2),
    new T.CylinderGeometry(.124,.124,.147,12).rotateX(PI/2).translate(0,-length,0)
  ]),new T.MeshStandardMaterial({color:brass,metalness:.49,roughness:.4}))
  const piston=new T.Mesh(new T.CylinderGeometry(.098,.098,1.67,10),rod.material)
  rod.castShadow=piston.castShadow=true
  const flow=new T.Mesh(new T.CylinderGeometry(.098,.073,.31,12),
    new T.MeshStandardMaterial({color:0x9ec8bc,roughness:.23}))
  flow.position.set(x+.75,6.035,-11.6)
  const ripple=new T.Mesh(new T.TorusGeometry(1,.039,5,28),flow.material)
  ripple.rotation.x=PI/2
  ripple.position.set(x+.75,5.911,-11.6)
  scene.add(rod,piston,flow,ripple)
  return angle=>{
    const dx=.385*cos(angle),y=12.55+.385*sin(angle)
    // Constrain the bottom pin to the vertical guide for the entire turn.
    rod.position.set(x+dx,y,z)
    rod.rotation.z=-Math.asin(dx/length)
    piston.position.set(x,y-Math.sqrt(length*length-dx*dx)-.835,z)
    const pulse=.79+.21*cos(angle)
    flow.scale.set(pulse,1,pulse)
    const phase=(-angle*4/PI)%1
    ripple.position.y=5.888+.023*sin(phase*PI)
    ripple.scale.set(.106+.69*phase,.106+.69*phase,.46)
  }
}

// The rail span crosses the southern end of the loading yard. The
// stanchions straddle the container stacks and leave the lane below open.
function loadingBridge(scene,{box,part,post,solid,sign,iron,cement,glow,tube}){
  const cx=-136.5,z=-105.1,rust=0x9c492c,steel=0x41494b,paint=0xdda039
  const span=36.4,bay=span/14
  for(const s of sides){
    const x=cx+s*span/2
    for(const d of sides){
      const p=z+d*1.35
      solid(x,p,1.08,1.09)
      box(cement,0xb19d80,x,1.32,p,1.08,.72,1.09)
      box(iron,ink,x,1.73,p,.91,.16,.9)
      box(iron,rust,x,5.08,p,.22,6.65,.45)
      for(const edge of sides){
        box(iron,rust,x+edge*.18,5.08,p,.095,6.65,.58)
        for(const t of sides)post(iron,steel,x+.34*edge,1.84,p+.34*t,.055,.15)
      }
      for(let j=0;j<6;j++)box(iron,j%2?ink:paint,x,1.96+j*.248,p,.505,.245,.624)
      box(iron,rust,x-s*1.52,6.86,p,4.35,.245,.26,0,-s*.77)
      box(iron,steel,x,8.32,p,.83,.44,.74)
    }
    for(let i=0;i<3;i++){
      box(iron,steel,x,3.98+1.75*i,z,.134,.122,2.77)
      box(iron,steel,x,3.11+1.75*i,z,.132,.128,3.25,0,0,i%2?.574:-.574)
    }
    post(iron,steel,x,11.31,z,.092,2.41)
    post(glow,0xff8427,x,12.59,z,.136,.24)
    // Paired girders carry the walkway, handrail and roller tracks.
    const face=z+s*1.35
    for(const y of [8.52,10.36]){
      box(iron,rust,cx,y,face,span+.84,.32,.27)
      for(const h of [-.169,.169])box(iron,steel,cx,y+h,face,span+.9,.053,.41)
    }
    for(let i=0;i<=14;i++){
      const px=cx-span*.5+bay*i
      box(iron,rust,px,9.43,face,.15,1.84,.22)
      if(s>0)box(iron,steel,px,8.62,z,.137,.22,2.81)
      for(const y of [8.7,10.17]){
        box(iron,steel,px,y,face+s*.153,.43,.42,.061)
        for(const d of sides)part(tube,iron,0x92755a,px+.136*d,y,face+s*.195,.046,.071,.046,0,0,PI/2)
      }
      if(i<14)box(iron,rust,px+bay*.5,9.44,face,Math.hypot(bay,1.84),.182,.16,0,(i%2?1:-1)*Math.atan2(1.84,bay))
      post(iron,paint,px,11.08,face,.039,1.21)
    }
    for(const y of [10.98,11.62])box(iron,paint,cx,y,face,span+.12,.057,.058)
    for(let i=-3;i<=3;i++){
      box(iron,ink,cx+5*i,8.21,face,.76,.19,.56)
      box(glow,cream,cx+5*i,8.09,face,.61,.062,.39)
    }
    box(iron,ink,cx,9.44,face+s*.28,8.29,1.56,.116)
    sign('WATT’S   /   TRANSFER   03',cx,9.44,face+s*.348,7.99,'#ffcb71',s===1?0:PI)
  }
  box(iron,steel,cx,10.48,z,span+.75,.143,2.71)
  // Keep the trolley, cables and spreader in three moving batches.
  const top=[],lines=[],frame=[]
  const piece=(batch,color,x,y,z,w,h,d,angle=0,round=false)=>{
    const g=round?tube.clone():new T.BoxGeometry()
    g.scale(w,h,d).rotateZ(angle).translate(x,y,z)
    const rgb=new T.Color(color)
    const colors=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<colors.count;i++)colors.setXYZ(i,rgb.r,rgb.g,rgb.b)
    g.setAttribute('color',colors)
    batch.push(g)
  }
  piece(top,paint,0,.24,0,3.56,.53,2.5)
  for(const s of sides){
    const x=s*1.29
    for(const d of sides){
      const p=d*.91
      piece(lines,ink,x,-.5,p,.034,1,.034,0,true)
      piece(top,steel,x,0,p,.302,.29,.302,PI/2,true)
      piece(frame,steel,x,-.11,p,.37,.45,.32)
    }
    piece(frame,paint,x,.03,0,.25,.28,2.18)
    piece(frame,paint,0,0,s*.91,3.44,.32,.25)
    for(let j=-4;j<=4;j++)
      piece(frame,ink,.35*j,0,s*1.044,.157,.32,.025,-.46)
  }
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.44,roughness:.58})
  const [carriage,ropes,bar]=[top,lines,frame].map(batch=>{
    const mesh=new T.Mesh(mergeGeometries(batch),metal)
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  })
  ropes.matrixAutoUpdate=false
  const move=time=>{
    // Hoist before travelling. The suspended bar trails acceleration
    // and swings past the trolley as it brakes at the far stack.
    const t=time%16,dir=time%32<16?1:-1
    const travel=T.MathUtils.smoothstep(t,3,13)
    const x=cx+dir*9.2*(2*travel-1)
    const lift=T.MathUtils.smoothstep(t,.6,3)*(1-T.MathUtils.smoothstep(t,13,15.4))
    const length=3.27-1.74*lift
    const wave=a=>a>0&&a<3?Math.exp(-a*.92)*sin(a*2.35)*(1-T.MathUtils.smoothstep(a,2,3)):0
    const sway=dir*(.117*(wave(t-13)-wave(t-3))-.064*sin(2*PI*travel))
    const drop=Math.sqrt(length*length-sway*sway)
    carriage.position.set(x,7.75,z)
    bar.position.set(x+sway,7.75-drop,z)
    ropes.matrix.set(1,-sway,0,x, 0,drop,0,7.75, 0,0,1,z, 0,0,0,1)
    ropes.matrixWorldNeedsUpdate=true
  }
  move(0)
  return move
}
