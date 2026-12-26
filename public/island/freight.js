import * as T from 'three'

// Fold a continuous sheet so the directional light picks out the flanks
// and the markings follow each ridge without bridging the recesses.
function sheet(){
  const vertices=[],uv=[],index=[]
  for(let i=0;i<23;i++){
    for(const [phase,depth] of [[0,0],[.095,.004],[.22,.051],[.28,.056],[.61,.056],[.67,.051],[.8,.004],[.89,0]]){
      const u=(i+phase)/23
      for(const v of [0,1]){
        vertices.push((u-.5)*5.43,(v-.5)*2.32,depth)
        uv.push(u,v)
      }
    }
  }
  const n=vertices.length/3
  vertices.push(2.715,-1.16,0,2.715,1.16,0)
  uv.push(1,0,1,1)
  for(let i=0;i<n;i+=2)index.push(i,i+2,i+1,i+1,i+2,i+3)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index);g.computeVertexNormals()
  return g
}

function paint(color,code,port,low){
  const canvas=document.createElement('canvas')
  canvas.width=low?512:1024;canvas.height=canvas.width/2
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  let seed=code
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  c.fillStyle='#'+color.toString(16).padStart(6,'0')
  c.fillRect(0,0,1024,512)
  c.fillStyle='#f5e9c7'
  c.font='900 80px Arial'
  c.fillText(port?'SHIREDEAN':'WATT’S',112,244)
  c.font='bold 22px monospace'
  c.fillText(port?'I S L A N D   F R E I G H T':'E L E C T R I C   W O R K S',119,283)
  c.fillRect(118,301,390,4)
  c.font='bold 21px monospace'
  c.fillText((port?'SHDU ':'WATU ')+code,799,72)
  c.fillText('22G1',799,101)
  c.fillStyle='#f4c554';c.fillRect(858,346,104,32)
  c.fillStyle='#292927'
  c.font='bold 15px monospace';c.fillText('TARE 2200',867,368)
  for(let i=0;i<23;i++){
    const x=i*1024/23
    c.fillStyle='rgba(23,19,11,'+(.06+.16*rand())+')'
    c.fillRect(x+33,0,15,512)
    c.fillStyle='rgba(248,238,210,.075)';c.fillRect(x+11,0,12,512)
  }
  const dirt=c.createLinearGradient(0,0,0,512)
  for(const [offset,alpha] of [[0,.58],[.1,.07],[.48,0],[.81,.11],[1,.69]]){
    dirt.addColorStop(offset,'rgba(40,25,17,'+alpha+')')
  }
  c.fillStyle=dirt;c.fillRect(0,0,1024,512)
  for(let j=0;j<240;j++){
    const x=rand()*1024,y=rand()<.45?rand()*14:512-145*rand()**3
    const len=9+rand()**3*176
    const rust=c.createLinearGradient(x,y,x,y+len)
    rust.addColorStop(0,'rgba(95,39,13,.47)')
    rust.addColorStop(1,'rgba(128,52,17,0)')
    c.fillStyle=rust;c.fillRect(x,y,1+rand()*8,len)
    for(let i=0;i<18;i++){
      c.fillStyle=i%3?'#67321788':'#bb6c3466'
      c.fillRect(x+rand()*13,y+rand()**3*16,rand()*5,rand()*4)
    }
  }
  for(let i=0;i<5900;i++){
    c.fillStyle=i%3?'#24170924':'#fff4cd2c'
    c.fillRect(rand()*1024,rand()*512,.6+rand()**6*14,.5+rand()*1.7)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  // Some stand open, so the inside shows as well.
  return new T.MeshStandardMaterial({map,roughness:.69,metalness:.24,side:T.DoubleSide,shadowSide:T.BackSide})
}

export function freight(part,low){
  const panel=sheet(),finishes=new Map()
  return (x,y,z,color)=>{
    const code=100000+Math.abs(1921*x+7919*z+Math.round(y*4167))
    const key=[color,x>0,code%3].join('/')
    if(!finishes.has(key))finishes.set(key,paint(color,code,x>0,low))
    const mat=finishes.get(key)
    for(const s of [-1,1])part(panel,mat,0xffffff,x+1.234*s,y+1.29,z,1,1,1,s*Math.PI/2)
  }
}
