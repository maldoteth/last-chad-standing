import * as T from 'three'

// A tuft of marram. The inner leaves stand up, while older blades
// curl out of the tussock and turn straw-coloured towards their tips.
export function duneTuft(low){
  const vertices=[],colors=[],indices=[]
  const {sin,cos}=Math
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
