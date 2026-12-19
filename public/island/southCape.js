import * as T from 'three'

const {sin,cos,PI,abs}=Math
export const seaArch={x:104,z:3380,half:185,depth:54,offset:.035}
// Offshore beyond the playable coast. Each slice runs around the
// cliff face, over the crown and back along the underside of the span.
export function capeRocks(scene,rock,low){
  const vertices=[],uv=[],colors=[],faces=[]
  function shelf(cx,cz,half,depth,height,opening,seed){
    const cuts=opening?(low?64:112):(low?14:24)
    const rings=low?20:36
    const base=vertices.length/3
    for(let i=0;i<=cuts;i++){
      const u=2*i/cuts-1,x=u*half
      const phase=seed+x*.083
      const end=1-T.MathUtils.smoothstep(abs(u),.69,1)
      const peak=.79+.095*sin(phase)+.065*cos(phase*2.6)+.036*sin(phase*6)
      const roof=height*(opening?peak+.31*Math.exp(-((u+.58)**2)/.027):peak)*end-9
      const gap=(u+seaArch.offset)/.415
      const arch=Math.sqrt(Math.max(0,1-gap*gap))
      const floor=opening?-18+arch*(83+6*sin(phase*1.6)+3*cos(phase*4)):-16
      const top=Math.max(floor+22*arch+2,roof)
      const spine=cz+depth*(.17*sin(phase*.56)+.23*u)
      for(let j=0;j<=rings;j++){
        const a=2*PI*(j%rings)/rings
        const rise=Math.sign(sin(a))*abs(sin(a))**.63
        const face=Math.sign(cos(a))*abs(cos(a))**.58
        const h=(rise+1)*.5
        const y=T.MathUtils.lerp(floor,top,h)
        const bed=y+.119*x+3*sin(.039*x+seed)
        const ledge=sin(bed*.51)+.38*cos(bed*1.25)
        const flutes=sin(phase*3+.025*y)+.55*cos(phase*7-.043*y)
        const waveCut=Math.exp(-((y-3)**2)/31)
        const width=depth*(.7+.3*end)*(.98-.29*h+.1*flutes+.049*ledge-.17*waveCut)
        const z=spine+face*width+depth*.22*h
        vertices.push(cx+x+depth*.12*rise,y,z)
        uv.push(x/69,j/rings*depth*.134)
        const wet=T.MathUtils.smoothstep(y,1,11)
        const stratum=.78+.12*ledge+.052*flutes+.14*cos(bed*.145)
        const sun=(.44+.56*wet)*stratum*(1-.53*arch*(1-h)**4)
        colors.push(sun*.94,sun*(.88+.04*wet),sun*(.86-.12*wet))
        if(i&&j){
          const k=base+i*(rings+1)+j,l=k-rings-1
          faces.push(l-1,k-1,k,l-1,k,l)
        }
      }
    }
  }
  shelf(seaArch.x,seaArch.z,seaArch.half,seaArch.depth,143,true,1.3)
  for(const stack of [
    [-124,3352,45,36,93],[288,3331,35,27,64],[341,3360,23,21,49],
    [-181,3454,31,24,64],[-87,3307,25,17,29],[226,3303,27,21,32],
    [89,3537,39,26,34],[410,3463,57,38,86]
  ])shelf(...stack,false,stack[0]*.37)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  const material=rock.clone()
  material.vertexColors=true
  material.side=T.DoubleSide
  const headland=new T.Mesh(g,material)
  headland.castShadow=headland.receiveShadow=true
  scene.add(headland)
  return g
}
