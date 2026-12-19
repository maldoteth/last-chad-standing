import * as T from 'three'

// The six metre turnoff stays open between the transfer towers and
// the mill. Use the same graded bank for the footings and collision.
export function foundry(scene,blocks,ground,beam,concrete){
  const iron=0x342e2a,rust=0x9c5037,oxide=0x6b3930,zinc=0x778383
  const soot=0x211e20,cream=0xd6b37a,glass=0x30434a
  const xyz=[],rgb=[]
  function face(color,...points){
    const c=new T.Color(color)
    for(const p of points){
      xyz.push(p.x,p.y,p.z)
      rgb.push(c.r,c.g,c.b)
    }
  }
  function pad(x,z,w,d){
    const levels=[ground(x,z)]
    for(const i of [-1,1])for(const j of [-1,1])levels.push(ground(x+i*w,z+j*d))
    const y=Math.max(...levels)+.22,base=Math.min(...levels)-1.2
    blocks.push({x,z,w,d,metric:true})
    beam(new T.Vector3(x,base,z),new T.Vector3(x,y,z),2*w,2*d,0x776b5e,concrete)
    const at=(u,h,v)=>new T.Vector3(x+u,y+h,z+v)
    function box(u,h,v,width,height,depth,color,batch){
      beam(at(u,h-height/2,v),at(u,h+height/2,v),width,depth,color,batch)
    }
    return {at,box}
  }
  const {at,box}=pad(-18,-367,8,11)
  box(0,4.4,0,15.4,8.8,21.5,oxide)
  box(0,1.27,0,15.72,2.54,21.74,0x877761,concrete)
  // Three north lights with a steep glazed face and a long sheet
  // roof. Close the triangular ends so daylight never leaks through.
  for(let i=0;i<3;i++){
    const a=10.8-7.2*i,b=a-5.8,c=a-7.2
    beam(at(0,8.8,a),at(0,11.6,b),16.34,.19,i===1?rust:oxide)
    beam(at(0,11.6,b),at(0,8.8,c),15.7,.13,glass)
    box(0,11.62,b,16.4,.22,.35,iron)
    for(let k=-4;k<=4;k++){
      beam(at(k*1.93,11.66,b-.08),at(k*1.93,8.8,c-.08),.09,.13,zinc)
    }
    for(const side of [-1,1]){
      const x=side*7.68
      face(oxide,at(x,8.8,a),at(x,11.6,b),at(x,8.8,c))
      beam(at(x,8.8,a),at(x,11.6,b),.21,.28,iron)
      box(x,4.4,a,.31,8.8,.24,iron)
    }
    // Shutter, concrete jambs, transom and cantilevered loading canopy.
    const v=a-3.6
    box(7.87,2.27,v,.16,4.54,4.87,i===1?soot:zinc)
    for(const s of [-1,1]){
      box(7.91,2.45,v+s*2.53,.17,4.9,.26,cream)
      beam(at(7.86,6,v+s*2.26),at(9.81,4.7,v+s*2.26),.086,.086,iron)
    }
    for(let k=1;k<10;k++)box(7.97,k*.44,v,.06,.045,4.82,iron)
    box(8.95,4.68,v,2.38,.14,5.92,rust)
    box(7.74,7.23,v,.13,1.67,6.43,glass)
    for(let j=-3;j<=3;j++)box(7.84,7.23,v+j*.94,.12,1.76,.083,iron)
  }
  box(0,7.09,10.8,14.85,2.12,.15,glass)
  for(let i=-6;i<=6;i++)box(i*1.17,7.09,10.93,.095,2.25,.13,zinc)
  for(const x of [-6,-2,2,6]){
    box(x,3,10.89,.32,6,.22,iron)
    box(x,1,10.92,.37,2,.25,cream)
  }
  // Tapered brick flues with alternating painted collars and open,
  // dark throats visible from the flyover. Batch the curved faces.
  for(const [x,z,h] of [[-4,5,32],[2,-6,24]]){
    box(x,10,z,3.8,5,3.8,iron)
    const rim=(a,y,r)=>at(x+r*Math.sin(a),y,z+r*Math.cos(a))
    const rings=[[12,1.66,oxide],[h-8,1.2,rust],[h-6,1.18,cream],[h-4,1.15,rust],
      [h-2,1.12,cream],[h-.45,1.1,rust],[h-.45,1.23,iron],[h,1.23,iron],[h,.94,iron],[h-4,.94,soot]]
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,b=(i+1)*Math.PI/10
      for(let j=1;j<rings.length;j++){
        const [y,r]=rings[j-1],[top,radius,color]=rings[j]
        const p=rim(a,y,r),q=rim(b,y,r),s=rim(a,top,radius),t=rim(b,top,radius)
        face(color,p,q,s,q,t,s)
      }
      face(soot,rim(a,h-4,.94),rim(b,h-4,.94),at(x,h-4,z))
    }
  }
  const shell=new T.BufferGeometry()
  shell.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  shell.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  shell.computeVertexNormals()
  const flues=new T.Mesh(shell,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86}))
  flues.castShadow=flues.receiveShadow=true
  scene.add(flues)

  // Offset the stacks so the service lane opens towards the road.
  for(const [x,z,colors] of [[9,-360,[zinc,rust]],[9,-369,[0x476665]],
    [14,-367,[rust,0x476665,oxide]],[12,-378,[oxide,cream]]]){
    const crate=pad(x,z,1.31,3.1)
    colors.forEach((color,i)=>{
      const y=1.28+2.56*i
      crate.box(0,y,0,2.4,2.53,5.94,color)
      for(const s of [-1,1]){
        crate.box(0,y+s*1.18,0,2.56,.14,6.09,iron)
        crate.box(s*.62,y,3.01,.074,2.32,.081,zinc)
        crate.box(s*1.18,y,3,.14,2.52,.13,iron)
      }
      for(let k=-7;k<=7;k++)crate.box(-1.23,y,k*.38,.09,2.24,.106,color)
      crate.box(0,y,3,.067,2.4,.1,iron)
      crate.box(-.28,y+.61,3.01,.36,.25,.04,cream,concrete)
    })
  }
}
