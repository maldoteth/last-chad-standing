import * as T from 'three'

// Two interrupted dune rows on the exposed beaches. Distances are
// measured in world metres so the windward slope stays long enough
// for a car to climb and the shorter lee side spans several ground cells.
const {sin,cos,abs,hypot}=Math
const smooth=T.MathUtils.smoothstep
const westPasses=[2.5,-40,92],eastPasses=[9,75]
export function duneRise(x,z){
  if(abs(x)<242||abs(x)>306||z< -150||z>155)return 0
  const west=x<0
  const extent=west?smooth(z,-150,-114)*(1-smooth(z,127,155)):
    smooth(z,-49,-23)*(1-smooth(z,96,124))
  if(!extent)return 0
  const r=hypot(x,z)
  if(r<263||r>305)return 0
  // Keep the farm and mill approaches open from the orchard to the
  // wet sand. Break the opposite beach at the two low passes.
  let gap=Infinity
  for(const centre of west?westPasses:eastPasses)gap=Math.min(gap,abs(z-centre))
  const access=smooth(gap,4.6,11.8)*smooth(abs(x),242,254)
  if(!access)return 0
  const along=z+(west?0:36)
  const bend=3.4*sin(.127*along)+1.2*cos(.31*along)
  const outer=r-290-bend
  const inner=r-277+.57*bend-2.7*sin(.23*along)
  const lee=west?1:-1
  const bank=1-smooth(abs(outer),.25,outer*lee>0?10.6:6.7)
  const back=1-smooth(abs(inner),.3,inner*lee>0?8.7:5.8)
  const drift=.5+.5*cos(.217*along+.66*sin(.18*r+.12*along))
  const margin=west?smooth(abs(x),269,276):1
  return extent*access*margin*(bank*(.32+.81*drift)+back*(.77-.54*drift))
}

// Seed runners along the crowns and taper to low straw on the slopes.
// Read each root from the final ground triangles after the pads and
// access lanes have been graded. Leave the existing scatter stream alone.
export function duneRunners(low,earth,clear,plant){
  // Sand scoured flat at each pass still carries runners. Grow them
  // outwards from small sheltered stands, thinning towards the track.
  for(const side of [-1,1])for(const centre of side<0?westPasses:eastPasses){
    for(const edge of [-1,1]){
      // Independent seed per bank. Keep the same stand centres on
      // smaller devices, dropping only the outermost runners.
      let state=Math.floor(centre*173)+edge*4099+side*12347
      const next=()=>{
        state=(Math.imul(state,1664525)+1013904223)>>>0
        return state/4294967296
      }
      const stands=3+Math.floor(next()*3)
      for(let i=0;i<stands;i++){
        const phase=next()*Math.PI*2
        const radius=273+24*(i+next())/stands
        const offset=3.25+4.4*next()**1.5
        const size=.89+.82*next()
        const length=1.1+2.45*next()
        const width=.63+1.26*next()
        const tilt=1.86*next()-.93
        const density=9+Math.round(2.6*length*width)
        const count=low?Math.ceil(density*.55):density
        const tint=next()<.5?0x889447:0x9ca354
        for(let j=0;j<count;j++){
          const spread=(j/density)**.62,turn=phase+j*2.39996
          const u=length*cos(turn)*spread,v=width*sin(turn)*spread
          const run=u*cos(tilt)-v*sin(tilt)
          const distance=offset+u*sin(tilt)+v*cos(tilt)+.38*sin(run+phase)
          if(distance<2.8)continue
          const z=centre+edge*distance,r=radius+run
          const x=side*Math.sqrt(r*r-z*z)
          if(!clear(x,z))continue
          const y=earth(x,z)
          if(y<.48||y>3.1)continue
          const vigour=smooth(y,.48,.95)*smooth(distance,2.8,4.6)
          const h=size*(.46+.64*vigour)*(1-.53*spread**3)*(.87+.22*cos(turn*5)**2)
          const straw=vigour<.32?0xc6a663:j%4===0?0xb5ab59:tint
          plant(straw,x,y-.065*h,z,h,turn)
        }
      }
    }
  }
  for(const side of [-1,1])for(let i=0;i<164;i++){
    const z=-143+1.79*i+.43*sin(i*7.9)
    const r=273+23*((i*.618034+.37)%1)
    const x=side*Math.sqrt(r*r-z*z)
    const rise=duneRise(x,z)
    if(rise<.26||!clear(x,z))continue
    const centre=earth(x,z)
    if(centre<.69+rise*.66)continue
    const size=.68+.56*rise
    const tint=i%5===0?0xc8ae67:i%3===0?0x9d9a51:0x888d49
    const count=(low?5:10)+Math.floor(6*rise)
    for(let k=0;k<count;k++){
      const step=k/(count-1),t=i*3.47+k*2.39996
      const along=sin(t)*3.1*step,across=cos(t)*1.13*step+.27*sin(2*along)
      const px=x+(x*across-z*along)/r,pz=z+(z*across+x*along)/r
      const y=earth(px,pz)
      if(y<.71||duneRise(px,pz)<.12||!clear(px,pz))continue
      const h=size*(.81+.35*cos(t*4.3)**2)*(1-.59*step)
      plant(tint,px,y-.067*h,pz,h,t)
    }
  }
}

// A tuft of marram. The inner leaves stand up, while older blades
// curl out of the tussock and turn straw-coloured towards their tips.
export function duneTuft(low){
  const vertices=[],colors=[],indices=[]
  function strip(i,spray){
    const angle=i*2.39996
    const age=spray?.18:(i*.618034)%1
    const root=.026+.126*age
    const h=(spray?.68:.53-.22*age)*(.78+.36*sin(i*1.72)**2)
    const length=spray?.13:.065+.33*age
    const width=spray?.004:.006+.006*cos(i*4.11)**2
    const steps=spray?8:low?3:5
    for(let j=0;j<=steps;j++){
      const u=j/steps,arc=length*u*u
      const x=cos(angle)*(root+arc)+.091*u*u
      const z=sin(angle)*(root+arc)+.036*sin(i+u*3)*u
      const y=h*u-(spray?.031:.24*age*age)*u**3
      const turn=angle+.67*u*sin(i*1.42)
      const seed=spray&&j>=6
      const w=j===steps?.0003:seed?.016:width*(1-.69*u*u)
      const a=vertices.length/3
      const light=.28+.73*u+.14*sin(i*.72)**2
      const dry=seed?1:age**2*u
      for(const s of [-1,1]){
        vertices.push(x+s*w*sin(turn),y+s*w*.25,z-s*w*cos(turn))
        colors.push(light*(.67+.78*dry),light*(.88+.24*dry),light*(.37+.34*dry))
      }
      if(j)indices.push(a-2,a-1,a,a,a-1,a+1)
    }
  }
  for(let i=0;i<(low?14:27);i++)strip(i,false)
  for(let i=0;i<(low?1:3);i++)strip(31+i,true)
  const tuft=new T.BufferGeometry()
  tuft.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  tuft.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  tuft.setIndex(indices)
  tuft.computeVertexNormals()
  return tuft
}

// Convert a shared coastal wind into each tuft's rotated local axes.
// Colour and shadow passes bend the same stems around their roots.
export function duneWind(wind,eye){
  return shader=>{
    shader.uniforms.duneTime=wind
    shader.uniforms.duneEye=eye
    shader.vertexShader='uniform float duneTime;uniform vec3 duneEye;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 patchBase=instanceMatrix[3].xyz;
      float breeze=dot(patchBase.xz,vec2(.55,.28))-duneTime*1.67;
      float gust=.13+.12*sin(breeze)+.049*sin(2.81*breeze+position.z*7.);
      vec2 direction=vec2(.86,.51);
      vec2 localWind=vec2(dot(normalize(instanceMatrix[0].xz),direction),
                          dot(normalize(instanceMatrix[2].xz),direction));
      transformed.xz+=localWind*gust*position.y*position.y;
      transformed*=1.-smoothstep(37.,62.,distance(duneEye,patchBase));
    `)
  }
}
