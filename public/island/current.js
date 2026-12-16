import * as T from 'three'

// Store the height of the rendered riverbed in a narrow strip from the
// pool to the estuary. Decks and walkways never enter the depth field.
export function current(floor,time){
  const w=544,h=264,bytes=new Uint8Array(w*h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i+.5)/8-24,z=(j+.5)/8-40
    bytes[j*w+i]=Math.round(255*T.MathUtils.clamp(floor(x,z)+.3,0,1))
  }
  const bed=new T.DataTexture(bytes,w,h,T.RedFormat)
  bed.magFilter=bed.minFilter=T.LinearFilter
  bed.needsUpdate=true
  const water=new T.MeshStandardMaterial({color:0x295951,roughness:.47,metalness:.014})
  water.onBeforeCompile=shader=>{
    shader.uniforms.flow=time
    shader.uniforms.bedLevel={value:bed}
    shader.fragmentShader=`
    uniform float flow;
    uniform sampler2D bedLevel;
    float foamSeed(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
      v+=dot(v,v.yzx+19.19);
      return fract((v.x+v.y)*v.z);
    }
    float eddy(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(foamSeed(i),foamSeed(i+vec2(1.,0.)),f.x),
                 mix(foamSeed(i+vec2(0.,1.)),foamSeed(i+1.),f.x),f.y);
    }
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      p.xz/=6.5;
      if(p.z< -38.7||length(p.xz)>46.)discard;
      if(length(p.xz)>42.&&abs(p.z+14.)>2.25)discard;
      float level=texture2D(bedLevel,(p.xz+vec2(24.,40.))/vec2(68.,33.)).r-.3;
      float depth=max(0.,p.y-level);
      float run=max(0.,p.x+16.);
      float bend=exp(-.145*run);
      vec2 tangent=normalize(vec2(1.,3.045*bend+.3255*cos(run*.31)));
      float along=p.x+.8*p.z-flow*.96;
      float crossFlow=(p.z+14.+21.*bend-1.05*sin(run*.31))*tangent.x;
      vec2 st=vec2(along,crossFlow);
      float swell=eddy(st*vec2(1.2,3.8));
      float chop=eddy(st*vec2(4.2,16.)+vec2(-flow*.54,2.3*swell));
      float grain=eddy(p.xz*24.-flow*tangent*3.);
      float pool=length(p.xz-vec2(-16.,-35.));
      // Interfering wakes spread out from separate impact points.
      float west=length(p.xz-vec2(-17.83,-35.56));
      float east=length(p.xz-vec2(-14.54,-35.64));
      float band=.42*sin(west*11.-flow*5.+2.1*swell)+.32*sin(east*14.-flow*6.+chop)
                 +.26*sin(pool*8.-flow*4.2+3.*chop);
      float surge=1.-smoothstep(.75,3.,pool);
      vec2 wave=tangent*(chop-.5)+vec2(-tangent.y,tangent.x)*(swell-.5);
      normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*(.18+.17*surge));
      float sky=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      vec3 shallow=vec3(.124,.165,.098)*(.69+.48*grain);
      diffuseColor.rgb=mix(shallow,diffuseColor.rgb*(.47+.54*swell),smoothstep(.012,.285,depth));
      diffuseColor.rgb+=vec3(.16,.24,.29)*sky;
      float edge=1.-smoothstep(.008,.108,depth+.038*(.5-chop));
      float lace=smoothstep(.42,.76,.56*chop+.28*grain+.16*swell);
      float bubbles=surge*(.19+.28*band+.27*grain+.26*lace)+edge*lace+.22*smoothstep(.73,.94,chop)*swell;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.7,.66),clamp(bubbles,0.,1.));
    `).replace('#include <opaque_fragment>',`
      // Compress the reflected sun on the shallow upstream bend.
      vec3 spec=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      outgoingLight-=spec;
      outgoingLight+=spec/(1.+2.6*spec);
      #include <opaque_fragment>
    `)
  }
  return water
}
