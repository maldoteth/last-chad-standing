import * as T from 'three'

// The imported bodies have long straight edges across shoulders and
// thighs. Split the ones that cross a curve and lift each new point onto
// the arc between its neighbours, once, before the first fight.
const quantum=1e4
const place=p=>Math.round(p.x*quantum)+','+Math.round(p.y*quantum)+','+Math.round(p.z*quantum)

function sharedNormals(meshes){
  const sums=new Map(),p=new T.Vector3(),n=new T.Vector3()
  for(const mesh of meshes){
    const {position,normal}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const key=place(p.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix))
      n.fromBufferAttribute(normal,i).transformDirection(mesh.bindMatrix)
      const sum=sums.get(key)
      if(sum)sum.add(n);else sums.set(key,n.clone())
    }
  }
  for(const sum of sums.values())sum.normalize()
  return sums
}

function blendWeights(ia,wa,ib,wb){
  const total=new Map()
  for(let k=0;k<4;k++){
    if(wa[k]>0)total.set(ia[k],(total.get(ia[k])||0)+wa[k])
    if(wb[k]>0)total.set(ib[k],(total.get(ib[k])||0)+wb[k])
  }
  const kept=[...total].sort((a,b)=>b[1]-a[1]).slice(0,4)
  const sum=kept.reduce((a,b)=>a+b[1],0)||1
  while(kept.length<4)kept.push([0,0])
  return [kept.map(k=>k[0]),kept.map(k=>k[1]/sum)]
}

function split(mesh,normals,shortest,bend){
  const g=mesh.geometry,inverse=mesh.bindMatrix.clone().invert()
  const count=g.attributes.position.count,columns={}
  for(const [name,a] of Object.entries(g.attributes)){
    const data=[]
    for(let i=0;i<count;i++)for(let k=0;k<a.itemSize;k++)data.push(a.getComponent(i,k))
    columns[name]={data,size:a.itemSize}
  }
  const points=[],curves=[]
  for(let i=0;i<count;i++){
    const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.bindMatrix)
    points.push(p);curves.push(normals.get(place(p)))
  }
  const middle=new Map(),read=(name,i)=>{
    const {data,size}=columns[name]
    return data.slice(i*size,(i+1)*size)
  }
  let next=count
  function cut(a,b){
    const key=a<b?a+'/'+b:b+'/'+a
    if(middle.has(key))return middle.get(key)
    const pa=points[a],pb=points[b],na=curves[a],nb=curves[b]
    if(pa.distanceTo(pb)<shortest||na.dot(nb)>bend){middle.set(key,-1);return -1}
    const flat=pa.clone().add(pb).multiplyScalar(.5)
    const onA=flat.clone().addScaledVector(na,-flat.clone().sub(pa).dot(na))
    const onB=flat.clone().addScaledVector(nb,-flat.clone().sub(pb).dot(nb))
    flat.lerp(onA.add(onB).multiplyScalar(.5),.72)
    points.push(flat);curves.push(na.clone().add(nb).normalize())
    const local=flat.clone().applyMatrix4(inverse)
    for(const [name,{data}] of Object.entries(columns)){
      const u=read(name,a),v=read(name,b)
      if(name==='position')data.push(local.x,local.y,local.z)
      else if(name==='normal'||name==='tangent'){
        const n=new T.Vector3(u[0]+v[0],u[1]+v[1],u[2]+v[2]).normalize()
        data.push(n.x,n.y,n.z)
        if(name==='tangent')data.push(u[3])
      }else if(name==='skinIndex'){
        const [joints,weights]=blendWeights(u,read('skinWeight',a),v,read('skinWeight',b))
        data.push(...joints);columns.skinWeight.data.push(...weights)
      }else if(name!=='skinWeight')data.push(...u.map((value,k)=>(value+v[k])/2))
    }
    middle.set(key,next)
    return next++
  }
  const index=[],old=g.index
  for(let i=0;i<old.count;i+=3){
    const v=[old.getX(i),old.getX(i+1),old.getX(i+2)]
    const m=[cut(v[0],v[1]),cut(v[1],v[2]),cut(v[2],v[0])]
    const open=m.filter(k=>k>=0).length
    if(!open)index.push(...v)
    else if(open===3)index.push(v[0],m[0],m[2],m[0],v[1],m[1],m[2],m[1],v[2],m[0],m[1],m[2])
    else{
      // Turn the triangle so the pattern starts from the same corner.
      const r=open===1?m.findIndex(k=>k>=0):(m.findIndex(k=>k<0)+1)%3
      const [a,b,c]=[v[r],v[(r+1)%3],v[(r+2)%3]]
      const x=m[r],y=m[(r+1)%3]
      if(open===1)index.push(a,x,c,x,b,c)
      else index.push(x,b,y,a,x,y,a,y,c)
    }
  }
  const result=new T.BufferGeometry()
  for(const [name,{data,size}] of Object.entries(columns)){
    const array=name==='skinIndex'?new Uint16Array(data):new Float32Array(data)
    result.setAttribute(name,new T.BufferAttribute(array,size))
  }
  result.setIndex(new T.BufferAttribute(new Uint32Array(index),1))
  mesh.geometry=result
}

export function roundBody(model){
  const skin=[]
  model.updateMatrixWorld(true)
  model.traverse(o=>{
    if(o.isSkinnedMesh&&/Skin|Body/.test(o.material.name)&&o.geometry.index)skin.push(o)
  })
  if(!skin.length)return
  // The second pass follows the shape the first one made.
  for(const [shortest,bend] of [[.012,.986],[.024,.988]]){
    const normals=sharedNormals(skin)
    for(const mesh of skin)split(mesh,normals,shortest,bend)
  }
}
