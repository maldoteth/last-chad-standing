import * as T from 'three'
import {V,sin,cos,PI,clamp} from './world.js'
const ball=new T.SphereGeometry(1,14,10),kit=new T.CylinderGeometry(.84,1,1,16)
export function fighter(scene,id){
  const root=new T.Group(),body=new T.Group()
  scene.add(root);root.add(body)
  const skin=[0xb56e49,0x81472d,0xe3ac7b,0x67392b][id%4]
  const hair=0x211918,cloth=id?0xd43a2e:0xd2fa29
  const mats=new Map()
  function part(parent,color,x,y,z,w,h,d,geo=ball){
    if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.68}))
    let m=new T.Mesh(geo,mats.get(color))
    m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m
  }
  function joint(parent,x,y,z){
    const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o
  }
  part(body,skin,0,1.26,0,.252,.39,.16)
  part(body,skin,0,1.45,0,.335,.23,.194)
  part(body,skin,0,1.65,0,.115,.18,.11)
  part(body,skin,0,1.835,0,.155,.207,.166)
  part(body,hair,0,1.936,-.025,.16,.125,.165)
  part(body,hair,0,1.77,.118,.127,.113,.06)
  part(body,skin,0,1.82,.15,.036,.053,.05)
  part(body,0x17202b,0,.945,0,.246,.235,.182,kit)
  part(body,cloth,0,1.048,0,.246,.072,.185,kit)
  const limbs=[-1,1].map(s=>{
    part(body,skin,s*.14,1.45,.113,.16,.114,.106)
    part(body,hair,s*.061,1.867,.148,.046,.013,.016)
    const arm=joint(body,s*.327,1.487,0)
    part(arm,skin,0,-.023,0,.128,.146,.135)
    part(arm,skin,0,-.185,0,.106,.215,.112)
    const elbow=joint(arm,0,-.37,0)
    part(elbow,skin,0,-.122,0,.088,.195,.093)
    part(elbow,cloth,0,-.27,0,.098,.085,.098,kit)
    part(elbow,0x171d23,0,-.385,0,.117,.148,.126)
    part(elbow,cloth,0,-.43,.064,.107,.088,.091)
    const leg=joint(body,s*.15,.93,0)
    part(leg,skin,0,-.22,0,.138,.28,.141)
    part(leg,0x17202b,0,-.126,0,.164,.319,.17,kit)
    part(leg,cloth,0,-.28,0,.167,.033,.172,kit)
    const knee=joint(leg,0,-.425,0)
    part(knee,skin,0,-.175,-.024,.092,.246,.108)
    part(knee,0x171d23,0,-.375,0,.08,.145,.08,kit)
    part(knee,skin,0,-.43,.068,.095,.073,.171)
    return {arm,elbow,leg,knee,s}
  })
  const bar=new T.Group();root.add(bar);bar.position.y=2.35;bar.visible=!!id
  const line=part(bar,0xff5148,0,0,0,1,.064,.05,new T.BoxGeometry())
  line.material=new T.MeshBasicMaterial({color:0xff5148})
  const f={id,root,hp:100,en:100,cd:0,stun:0,evade:0,block:false,clock:0,attack:null,v:new V(),p:root.position}
  f.pose=(t,moving,cam)=>{
    bar.quaternion.copy(root.quaternion).invert().multiply(cam.quaternion)
    line.scale.x=clamp(f.hp/100)
    const hit=f.attack?sin(PI*clamp(f.attack.age/f.attack.duration)):0
    body.rotation.y=hit*.39
    body.rotation.x=f.stun>0?-.26:f.block?.24:.1
    body.position.y=-.055+.027*sin(t*4+id)+moving*.035*Math.abs(sin(f.clock))
    for(const {arm,elbow,leg,knee,s} of limbs){
      const stride=moving*s*sin(f.clock)
      const reach=f.attack?.kind==='f'||(s===1&&f.attack?.kind==='j')?hit:0
      const kick=f.attack?.kind==='k'&&s===-1?hit:0
      arm.rotation.x=-.56-.2*stride-reach*1.13
      arm.rotation.z=s*(.19-reach*.2)
      elbow.rotation.x=f.block?-2.37:-1.87+reach*1.82
      leg.rotation.x=-.23+.55*stride+.12*s-kick*1.6
      leg.rotation.z=s*.15
      knee.rotation.x=(.35+Math.max(0,-stride)*.72)*(1-kick)
    }
  }
  return f
}
