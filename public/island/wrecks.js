import * as T from 'three'

// Local +X points to the radiator. Raised arches follow the tyre rather
// than burying the wheels inside a rectangular passenger compartment.
const sides=[-1,1]
const coal=0x191a1a,rust=0x853f27,trim=0x787875
function skin(rows){
  const vertices=[],indices=[]
  const n=rows[0].length
  for(const row of rows){
    for(const [x,y,z] of row){
      const i=vertices.length/3
      vertices.push(x,y,z)
      if(i>=n&&i%n)indices.push(i-n-1,i-1,i,i-n-1,i,i-n)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
function panels(crushed){
  const flanks=[],roof=[],bonnet=[],boot=[]
  for(let j=0;j<=88;j++){
    const x=j*.05-2.2
    const end=Math.max(0,Math.abs(x)-1.85)
    const inset=Math.abs(Math.abs(x)-1.4)
    const arch=Math.sqrt(Math.max(0,.445**2-inset**2))
    const lip=arch>0?1.431+arch:1.31
    const dent=crushed?.093*Math.exp(-14*(x-1.83)**2):.024*Math.exp(-9*(x+1.54)**2)
    const edge=1.991-.06*x*x-.26*end+.136*arch+.134*Math.max(0,1-Math.abs(x)*.83)
    const w=.902-.33*end-.019*x*x
    const side=s=>[
      [x,lip,s*(w-.056)],[x,lip+.026,s*(w+.011)],[x,lip+.075,s*(w+.018)],
      [x,edge-.105,s*w-dent],[x,edge-.042,s*(w-.012)-dent],
      [x,edge,s*(w-.067)-dent],[x,edge-.017,s*(w-.154)]
    ]
    flanks.push([...side(-1),[x,1.51,-.51],[x,1.51,.51],...side(1).reverse()])
    if(x>=.85||x<=-1.36){
      const strip=[]
      for(let i=-8;i<=8;i++){
        const t=i/8
        const buckle=.042*(1-t*t)+dent*(.36+.59*Math.cos(t*7+x*9))
        strip.push([x,edge-.012+buckle,t*(w-.082)-dent])
      }
      if(x>0)bonnet.push(strip)
      else boot.push(strip)
    }
  }
  for(let j=0;j<=21;j++){
    const u=j/21,x=-.991+u*1.36
    const row=[]
    for(let i=-7;i<=7;i++){
      const v=i/7
      const crush=crushed?.103*Math.exp(-8*(u-.65)**2-7*(v+.48)**2):0
      row.push([x,2.659+.068*Math.sin(u*Math.PI)-.066*v*v-crush,v*(.678+.028*Math.sin(Math.PI*u))])
    }
    roof.push(row)
  }
  return [flanks,roof,bonnet,boot].map(skin)
}
export function wrecks({build,solid,pipe,paint,tread,tyre}){
  const hull=new T.MeshStandardMaterial({roughness:.66,metalness:.33,side:T.DoubleSide})
  const rim=new T.TorusGeometry(.204,.021,6,24)
  const steering=new T.TorusGeometry(.163,.018,6,20).rotateY(1.19)
  function car(cx,cz,yaw,color,crushed){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    function fit(mat,tint,x,y,z,w,h,d,rz=0,geo,rx=0){
      build(mat,tint,cx+c*x+s*z,y,cz+c*z-s*x,w,h,d,rz,geo,rx,yaw,'YZX')
    }
    // Two short collision volumes follow the angle of the wreck and
    // keep the clear lane between the left and right shoulders.
    for(const side of sides)solid(cx+side*1.09*c,cz-side*1.09*s,2.28,1.91+2*Math.abs(s))
    for(const panel of panels(crushed))fit(hull,color,0,0,0,1,1,1,0,panel)
    fit(tread,coal,0,1.515,0,4.12,.29,1.32)
    fit(tread,coal,0,1.791,0,1.79,.32,1.52)
    fit(paint,coal,.77,2.015,0,.33,.152,1.37)
    fit(paint,coal,-.99,2.033,0,.52,.19,1.34)
    fit(tread,coal,.47,2.218,-.391,1,1,1,0,steering)
    for(const k of sides){
      fit(tread,coal,-.08,2.191,k*.389,.133,.48,.503,.19)
      fit(tread,0x423c36,-.127,2.465,k*.389,.127,.16,.31,.18)
      fit(paint,color,-.286,2.328,k*.735,.082,.582,.08,0,undefined,-k*.19)
      fit(paint,color,-1.18,2.273,k*.699,.205,.79,.088,-.62,undefined,-k*.124)
      fit(paint,color,.623,2.313,k*.72,.089,.805,.068,.713,undefined,-k*.142)
      fit(paint,trim,-.257,2.591,k*.677,1.34,.044,.051)
      fit(paint,coal,.704,2.078,k*.879,.18,.098,.208)
      fit(paint,trim,.685,2.102,k*.976,.07,.114,.147)
      fit(paint,coal,-.245,1.691,k*.906,.014,.641,.015)
      fit(paint,trim,0,1.394,k*.911,1.89,.036,.028)
      for(const a of sides){
        fit(paint,trim,-.205+.55*a,1.862,k*.901,.16,.029,.026)
        const x=a*1.4,z=k*.852
        fit(tread,0x242323,x,1.428,z,.974,.974,1.05,0,tyre)
        fit(paint,rust,x,1.428,z,.226,.179,.226,0,pipe,Math.PI/2)
        fit(tread,coal,x,1.428,z+k*.086,.172,.018,.172,0,pipe,Math.PI/2)
        fit(paint,trim,x,1.428,z+k*.101,1,1,1,0,rim)
        for(let i=0;i<5;i++){
          const t=2*Math.PI*i/5
          fit(paint,trim,x+.11*Math.cos(t),1.428+.11*Math.sin(t),z+k*.108,.162,.047,.019,t)
        }
        fit(paint,0x8f8371,x,1.428,z+k*.117,.069,.049,.069,0,pipe,Math.PI/2)
      }
      fit(paint,coal,k*2.14,1.501,0,.145,.338,1.44)
      fit(paint,trim,k*2.192,1.37,0,.121,.079,1.47,.028*k)
      fit(paint,color,k*2.171,1.633,0,.083,.067,1.48)
      fit(paint,0x591712,-2.218,1.555,k*.529,.039,.12,.29)
      fit(paint,rust,2.214,1.538,k*.564,.055,.19,.283)
      if(!crushed||k===1)fit(paint,0xdcba80,2.248,1.554,k*.57,.023,.113,.228)
      fit(paint,coal,2.239,1.474,k*.564,.016,.018,.293)
    }
    for(let i=0;i<7;i++)fit(paint,trim,2.219,1.451+i*.028,0,.023,.012,.77)
    fit(paint,0xb1a284,2.259,1.407,.084,.031,.102,.327,0,undefined,.082)
  }
  car(-207,95.65,-.178,0x54625c,true)
  car(-238,88.08,.138,0x8b432d,false)
}
