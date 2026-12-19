import * as T from 'three'

// The planting positions and collision footprints share a single layout.
// A straight aisle connects the market path to the passage through the shed.
export const beds=[-40.05,-38.37,-33.63,-32.23]
export const inGarden=p=>Math.abs(p.x+36)<3.45&&Math.abs(p.z+7)<2.6

export function gardens({box,part,post,wood,tiles,iron,cement,fabric,solid,sign,glow,citrus}){
  const beam=0x95643a,paint=0xe6d5ad,green=0x33716a,red=0xa44c34
  const floor=1.15
  const pot=new T.LatheGeometry([[0,0],[.113,0],[.154,.218],[.17,.223],[.17,.27],[.143,.27],[.138,.21],[0,.21]].map(([r,y])=>new T.Vector2(r,y)),14)
  const leaf=new T.SphereGeometry(1,6,4)
  const soil=new T.MeshStandardMaterial({roughness:.98})
  const seedling=(x,y,z,s,tint)=>{
    for(let j=0;j<6;j++){
      const a=j*2.4+x*11+z,l=s*(.078+.027*Math.sin(j+x))
      part(leaf,fabric,tint,x+l*Math.cos(a),y+l,z-l*Math.sin(a),l*1.58,.012*s,.052*s,a,.57+.29*Math.cos(a))
    }
  }
  for(const [row,x] of beds.entries()){
    const y=floor+.23
    box(wood,0x67412a,x,floor+.065,-1,1.1,.29,5.78)
    box(soil,0x472f1c,x,y,-1,.96,.044,5.66)
    solid(x,-1,1.14,5.84)
    for(const side of [-1,1]){
      box(wood,0xc1986a,x+side*.525,floor+.19,-1,.105,.21,5.86)
      box(wood,0xb38651,x,floor+.19,-1+side*2.88,1.15,.21,.11)
    }
    for(let j=0;j<12;j++){
      const z=-3.54+j*.46
      for(const side of [-1,1]){
        const px=x+side*.273+.046*Math.cos(j*27)
        seedling(px,y+.03,z,.84+.35*Math.cos(j*3.4+x),row%2?0x60913a:0x708b44)
        if((j+row)%3!==0){
          part(citrus,fabric,[0xf6b332,0xb63418,0xd0551c,0xacc444][row],px,y+.114,z,.084,.088,.084,j)
          post(wood,0x486126,px,y+.21,z,.011,.055)
        }
      }
      if(j%3===0){
        post(wood,beam,x,y+.27,z,.031,.65)
        box(wood,paint,x,y+.51,z,.75,.046,.045)
      }
    }
  }

  // Flowering espaliers rise only from the two outside beds. Keep
  // the centre rows low for a clear view down the aisle to the barn.
  const trail=new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.08,-.13,.34),
    new T.Vector3(-.06,-.22,.81),new T.Vector3(.04,-.11,1.22),
    new T.Vector3(0,0,1.76)
  ])
  const runner=new T.TubeGeometry(trail,15,.022,5,false)
  // Offset each ring of petals around the stem. One shared mesh
  // gives the pendant clusters scalloped edges from either side.
  const raceme=new T.SphereGeometry(1,12,6)
  const vertices=raceme.attributes.position
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i)
    const wave=Math.cos(5*Math.atan2(z,x)+3.6*y)
    const radius=(.87-.22*y)*(1+.24*wave)
    vertices.setXYZ(i,x*radius,y*.5+.075*wave*(1-y*y),z*radius)
  }
  raceme.computeVertexNormals()
  function espalier(x,side){
    const top=floor+(side<0?2.54:2.17)
    const tint=side<0?[0x693b82,0xa768ae,0xe2acce]:[0xad3844,0xe16a65,0xffbc92]
    const vineX=x+side*.09
    for(let j=0;j<4;j++){
      const z=-3.64+1.76*j
      box(wood,green,x,(top+floor)/2,z,.113,top-floor,.113)
      box(wood,paint,x,top+.085,z,.17,.086,.17)
      box(wood,beam,x,top-.084,z,.79,.095,.102)
      post(wood,0x534123,vineX,(top+floor)/2,z,.036,top-floor)
      for(let k=0;k<6;k++){
        const a=k*2.39+z
        part(leaf,fabric,k%2?0x47672d:0x68843b,vineX+.09*Math.cos(a),
          top-.26*k,z-.09*Math.sin(a),.15,.027,.093,a,.61)
      }
    }
    for(const dx of [-.31,0,.31])box(wood,green,x+dx,top-.013,-1,.081,.11,5.63)
    for(let bay=0;bay<3;bay++){
      const z=-3.64+1.76*bay
      part(runner,wood,0x59432b,vineX,top,z,1,1,1)
      for(let j=0;j<13;j++){
        const p=trail.getPoint((j+.5)/13)
        const px=vineX+p.x,py=top+p.y,pz=z+p.z
        const a=j*2.4+z+side
        part(leaf,fabric,j%2?0x507039:0x87964e,px+.104*Math.cos(a),
          py+.045,pz-.104*Math.sin(a),.217,.047,.127,a,.29*Math.cos(a))
        if(Math.sin(a*3.1)<-.56)continue
        const length=.33+.35*Math.sin(a)**2
        // Overlapping tiers taper to the last unopened flowers.
        for(let k=0;k<3;k++){
          const r=(.109-.029*k)*(1+.17*Math.sin(a))
          part(raceme,fabric,tint[k],px+.023*k*Math.cos(a),py-length*(.14+.29*k),
            pz+.018*k*Math.sin(a),r,length*.56,r,a,Math.PI+.12*Math.cos(a))
        }
      }
    }
  }
  espalier(beds[0],-1)
  espalier(beds[beds.length-1],1)

  // Two banks of potting benches under an open ridge and tiled eaves.
  const clay=[0xb6653b,0x77604d,0x9a4725,0xb38359]
  for(const side of [-1,1]){
    const x=-36+side*2.46
    solid(x,-7,1.48,4.12)
    box(cement,0xb39c7a,x,floor+.18,-7,1.46,.52,4.06)
    box(wood,red,x+side*.64,2.36,-7,.135,2.46,4.09)
    for(const h of [2.12,2.92]){
      box(wood,paint,x,h,-7,1.32,.097,3.88)
      for(let j=0;j<8;j++){
        const z=-8.52+j*.43
        const px=x-side*(.32+.11*Math.cos(j))
        const s=.83+.32*Math.sin(j*2.7+h)**2
        part(pot,cement,clay[j%4],px,h+.05,z,s,s,s)
        post(soil,0x362317,px,h+.05+.24*s,z,.14*s,.015)
        seedling(px,h+.05+.24*s,z,s*1.16,j%2?0x74943b:0x547744)
      }
    }
    // Louvres leave shafts of sunlight across the walkway.
    for(let j=0;j<8;j++){
      box(wood,green,x+side*.64,3.63+.114*j,-7,.235,.055,4.02,0,-side*.26)
    }
    box(tiles,0xd2916a,-36+side*1.985,4.97,-7,3.22,.137,4.97,0,-side*.32)
    box(wood,paint,-36+side*3.5,4.48,-7,.133,.218,5.02)
    for(const z of [-9,-7,-5]){
      box(wood,beam,x-side*.605,2.93,z,.18,3.67,.18)
      for(const h of [1.47,3.98,4.29])box(iron,0x393831,x-side*.605,h,z,.2,.086,.2)
      box(wood,beam,-36+side*1.74,4.89,z,3.7,.17,.136,0,-side*.32)
      box(wood,beam,-36+side*1.5,4.12,z,.95,.119,.129,0,-side*.71)
    }
    // Half-open sliding shutters face the approach at either end.
    for(const z of [-9.08,-4.92]){
      box(wood,green,x,2.76,z,1.45,3.18,.114)
      const front=z+(z< -7?-.079:.079)
      for(const h of [1.44,2.63,4.08])box(wood,paint,x,h,front,1.46,.122,.055)
      box(wood,paint,x,3.35,front,1.83,.097,.054,0,side*.79)
      post(iron,0xb88b4a,x-side*.53,2.43,front+(z< -7?-.063:.063),.034,.31)
    }
  }
  for(const z of [-9,-7,-5]){
    box(wood,beam,-36,4.55,z,6.75,.216,.206)
    if(z===-7)continue
    const s=z===-5?1:-1
    box(wood,green,-36,4.69,z+s*.17,3.47,.63,.13)
    sign('PRINCESS GARDENS',-36,4.69,z+s*.246,3.31,'#ffe6ac',s>0?0:Math.PI)
    for(const x of [-37.38,-34.62]){
      post(iron,0x443728,x,4.19,z,.016,.5)
      post(glow,0xffcd81,x,3.87,z,.102,.218)
      for(const h of [3.748,3.997])post(iron,0x5d4436,x,h,z,.135,.047)
    }
  }
  for(let j=0;j<14;j++){
    const z=-9.35+j*.36
    box(wood,j%2?0xb98e60:0x9b7350,-36,floor-.058,z,3.41,.13,.345)
  }
}
