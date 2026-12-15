import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {height} from './world.js'

export async function woodland(scene,blocks,low,random){
  const loader=new T.TextureLoader()
  function map(name,normal=false){
    const t=loader.load('/island/'+name)
    t.wrapS=t.wrapT=T.RepeatWrapping
    if(!normal)t.colorSpace=T.SRGBColorSpace
    return t
  }
  const bark=new T.MeshStandardMaterial({map:map('bark_brown_02_Diffuse.jpg'),normalMap:map('bark_brown_02_nor_gl.jpg',true),roughness:.91})
  for(const t of [bark.map,bark.normalMap])t.repeat.set(2,6)
  const foliage=path=>new T.MeshStandardMaterial({map:map(path),side:T.DoubleSide,alphaTest:.45,roughness:.86})
  const leaf=foliage('leaves.webp'),fern=foliage('fern.webp')
  const trunk=new T.CylinderGeometry(.38,1,1,12,10)
  const pos=trunk.attributes.position
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i)+.5
    const r=1+.64*Math.exp(-h*23)+.08*Math.sin(7*Math.atan2(pos.getX(i),pos.getZ(i)))
    pos.setX(i,pos.getX(i)*r+.18*Math.sin(h*7))
    pos.setZ(i,pos.getZ(i)*r)
  }
  trunk.computeVertexNormals()
  const card=new T.PlaneGeometry(1,1)
  const plants=(await new GLTFLoader().loadAsync('/island/fern.gltf')).scene.children
  const batches=new Map(),dummy=new T.Object3D()
  function add(g,m,x,y,z,w,h,d,ax,ay,az,tint){
    dummy.position.set(x,y,z);dummy.rotation.set(ax,ay,az,'YXZ')
    dummy.scale.set(w,h,d);dummy.updateMatrix()
    if(!batches.has(g))batches.set(g,{m,items:[]})
    batches.get(g).items.push([dummy.matrix.clone(),new T.Color(tint)])
  }
  const turn=()=>random()*Math.PI*2
  const rock=new T.IcosahedronGeometry(1,2)
  const points=rock.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
    const scale=1+.12*Math.sin(6*x+2*z)*Math.cos(4*y+z)+.07*Math.sin(8*z)
    points.setXYZ(i,x*scale,y*scale,z*scale)
  }
  rock.computeVertexNormals()
  const moss=new T.MeshStandardMaterial({map:map('mossy_rock_Diffuse.jpg'),normalMap:map('mossy_rock_nor_gl.jpg',true),roughness:.96})
  const roots=new T.CylinderGeometry(.04,.2,1,7)
  const fallen=[]
  for(const [x,z] of [[-15.6,17.8],[-16.3,20.8],[-17.8,22],[-12.8,14],[-8.1,18.3],[-20,17.5],[-19,24]]){
    fallen.push([x,z])
  }
  for(let i=0;i<85;i++){
    const a=i*2.4,r=4+Math.sqrt(random())*16,x=-12+r*Math.sin(a),z=20+r*Math.cos(a)
    if(Math.hypot(x,z)>37||Math.hypot(x,z)<12||Math.abs(x+12)<2.4&&Math.abs(z-20)<7)continue
    if(blocks.some(b=>Math.abs(x-b.x)<b.w+1.4&&Math.abs(z-b.z)<b.d+1.4))continue
    const y=height(x,z),h=7+random()*9,w=.19+random()*.33
    add(trunk,bark,x,y+h*.5-.35,z,w,h,w,0,turn(),.035,0xa49b85)
    blocks.push({x,z,w,d:w})
    if(i%3===0)fallen.push([x+.5,z-.5])
    for(let j=0;j<5;j++){
      const a=j*1.256+i
      add(roots,bark,x+.52*Math.cos(a),y+.08,z-.52*Math.sin(a),1,1.35,1,0,a,-1.23,0x79684e)
    }
    for(let j=0;j<6;j++){
      const angle=turn(),dx=Math.cos(angle),dz=-Math.sin(angle),level=y+h*(.48+j*.075)
      add(trunk,bark,x+dx,level,z+dz,.12,3,.12,0,angle,-.92,0x887866)
      for(let k=0;k<(low?6:12);k++){
        const size=1.15+random()*1.75
        add(card,leaf,x+dx*2+random()*3-1.5,level+random()*2,z+dz*2+random()*3-1.5,size,size,1,random()*1.7,turn(),turn(),j%2?0x9cbb80:0xb8cf92)
      }
    }
    for(let j=0;j<(low?2:5);j++){
      const px=x+random()*3-1.5,pz=z+random()*3-1.5,s=.6+random()*1.3
      add(plants[j%plants.length].geometry,fern,px,height(px,pz)-.04,pz,s,s,s,0,turn(),0,0x91ae6b)
    }
  }
  for(const [x,z] of fallen){
    for(let j=0;j<6;j++){
      const a=turn(),r=j?.4+random():0,s=j?.13+random()*.3:.72
      const px=x+r*Math.sin(a),pz=z+r*Math.cos(a)
      add(rock,moss,px,height(px,pz)-s*.19,pz,s*1.5,s,s*.88,.22,a,.19,0xaaa78e)
      add(plants[j%4].geometry,fern,px+.33,height(px+.33,pz),pz,1.3,1.6,1.3,0,a,0,0xb0c68e)
    }
  }
  // Layer low growth between the tree trunks at the clearing edge.
  for(let i=0;i<(low?48:96);i++){
    const a=turn(),r=6+random()*6
    const x=-12+Math.sin(a)*r,z=20+Math.cos(a)*r
    const scale=1.15+random()*1.55
    add(plants[2+i%2].geometry,fern,x,height(x,z)-.06,z,scale,scale*1.4,scale,0,a,0,0x859851)
  }
  // A broken overhead canopy casts individual patches of light.
  for(let i=0;i<110;i++){
    const x=-16+random()*6,z=14+random()*7
    add(card,leaf,x,6+random()*2,z,1.6,1.6,1,1.38,turn(),turn(),0x81935b)
  }
  for(const [g,{m,items}] of batches){
    const mesh=new T.InstancedMesh(g,m,items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    if(m===leaf||m===bark)mesh.userData.canopy=true
    mesh.castShadow=m!==fern;mesh.receiveShadow=true
    scene.add(mesh)
  }
}
