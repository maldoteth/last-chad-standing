import * as T from 'three'
import {height} from './world.js'

// Surface plant for the three bays. The shafts use the wall's radial
// coordinate frame so the grille, fan and motor share the same axle.
export function airPlant(scene,{box,post,part,iron,glow,sign,solid}){
  const carbon=0x1d2525,brass=0xd19243,teal=0x547178,alloy=0x98a5a0
  const wheels=[],rim=new T.TorusGeometry(1,.071,8,40)
  const sleeve=new T.CylinderGeometry(1,1,1,36)
  const vane=new T.BoxGeometry(.185,.33,.028)
  const enamel=new T.MeshStandardMaterial({color:0xaebaac,metalness:.49,roughness:.46})
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  for(const [x,z,r,y,start,id] of [
    [37,15,2.46,height(37,15),Math.PI*1.5,'02'],
    [30,14.75,2.63,1.1,Math.PI*.5,'01'],
    [30,22.25,2.63,1.1,Math.PI*.5,'03']
  ]){
    const a=start+(id==='02'?-3:1)*Math.PI/16
    const sin=Math.sin(a),cos=Math.cos(a)
    const at=(u,h,d)=>[x+sin*(r+d)+cos*u,y+h,z+cos*(r+d)-sin*u]
    function block(c,u,h,d,w,l,t,m=iron){
      box(m,c,...at(u,h,d),w,l,t,a)
    }
    function disk(c,h,d,size,depth){
      part(sleeve,iron,c,...at(0,h,d),size,depth,size,a,0,Math.PI/2)
    }
    const [cx,,cz]=at(0,0,.16)
    if(id==='02')solid(cx,cz,1.1,1.18)
    else solid(cx,cz,.61,1.52)
    block(carbon,0,1.29,.029,1.49,1.59,.153)
    block(teal,0,1.29,.122,1.43,1.54,.052)
    disk(brass,1.29,.167,.651,.049)
    disk(carbon,1.29,.203,.593,.061)
    const fan=new T.InstancedMesh(vane,enamel,7)
    const pivot=new T.Group(),blade=new T.Object3D()
    pivot.position.set(...at(0,1.29,.293));pivot.rotation.y=a
    for(let j=0;j<7;j++){
      const t=j*2*Math.PI/7
      blade.position.set(-.36*Math.sin(t),.36*Math.cos(t),0)
      blade.rotation.set(0,.39,t-.33,'ZXY');blade.updateMatrix()
      fan.setMatrixAt(j,blade.matrix)
    }
    fan.receiveShadow=true;pivot.add(fan);scene.add(pivot);wheels.push(fan)
    disk(teal,1.29,.343,.138,.065)
    disk(brass,1.29,.379,.061,.037)
    for(const q of [.21,.33,.441,.574]){
      part(rim,iron,carbon,...at(0,1.29,.39),q,q,.24,a)
    }
    for(let j=0;j<4;j++){
      box(iron,carbon,...at(0,1.29,.403),1.18,.023,.028,a,j*Math.PI/4)
    }
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        part(sleeve,iron,alloy,...at(.655*side,.637+j*.324,.167),.03,.042,.03,a,0,Math.PI/2)
      }
      const p=side*1.07
      post(iron,side>0?brass:teal,...at(p,1.08,-.071),.075,2.67)
      for(const level of [.33,.77,1.84,2.12]){
        post(iron,carbon,...at(p,level,-.071),.102,.077)
        post(iron,alloy,...at(p,level+.043,-.071),.104,.015)
      }
    }
    block(carbon,0,2.19,.162,1.39,.13,.24)
    block(id==='02'?0xffab43:0xa0eadc,0,2.177,.289,1.16,.071,.023,glow)
    for(let j=-4;j<=4;j++)block(carbon,.13*j,2.18,.309,.021,.111,.028)
    block(carbon,0,.37,.081,1.44,.214,.144)
    sign('INTAKE    '+id,...at(0,.37,.158),1.32,'#eed8a2',a)
  }
  return t=>{
    if(reduced.matches)return
    wheels.forEach((fan,j)=>{fan.rotation.z=t*(j%2?-2.32:1.83)+j})
  }
}
