import * as T from 'three'
import {scale} from './scale.js'

// The channel has one vertex per atlas unit and drops into the sea
// along its last seven columns. Match the mesh between those vertices.
export const channelHeight=x=>.39-.43*T.MathUtils.smoothstep(x,36,43)
export function waterLevel(x,z){
  const u=x/scale,v=z/scale
  if(u< -24||u>44||v< -38.7||v> -7)return 0
  const radius=Math.hypot(u,v)
  if(radius>46||radius>42&&Math.abs(v+14)>2.25)return 0
  const column=Math.floor(u)
  return Math.max(0,T.MathUtils.lerp(channelHeight(column),channelHeight(column+1),u-column))
}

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
  const water=new T.MeshStandardMaterial({color:0x1b504b,roughness:.39,metalness:.014})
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
      // Express propagation in metres per second. Let slower
      // pockets shear away from the centre of the current.
      float along=p.x+.8*p.z-flow*.27;
      float crossFlow=(p.z+14.+21.*bend-1.05*sin(run*.31))*tangent.x;
      vec2 st=vec2(along,crossFlow);
      float swell=eddy(st*vec2(1.2,3.8));
      float chop=eddy(st*vec2(4.2,16.)+vec2(-flow*.54,2.3*swell));
      vec2 across=vec2(-tangent.y,tangent.x);
      // Advect in channel coordinates so neighbouring ripples stay
      // coherent even after a long match around a bend.
      vec2 metres=vec2(along*6.5,crossFlow*6.5);
      float grain=eddy(metres*4.+2.2*vec2(chop,swell));
      float riffle=eddy(metres*vec2(1.63,3.9)+vec2(swell,chop));
      float resolved=1.-smoothstep(.08,.36,length(fwidth(metres)));
      grain=mix(.5,grain,resolved);
      float pool=length(p.xz-vec2(-16.,-35.));
      // Interfering wakes spread out from separate impact points.
      float west=length(p.xz-vec2(-17.83,-35.56));
      float east=length(p.xz-vec2(-14.54,-35.64));
      float band=.42*sin(west*11.-flow*5.+2.1*swell)+.32*sin(east*14.-flow*6.+chop)
                 +.26*sin(pool*8.-flow*4.2+3.*chop);
      float surge=1.-smoothstep(.75,3.,pool);
      vec2 wave=tangent*(chop-.5+.82*(riffle-.5))+across*(swell-.5+grain-.5);
      normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*(.18+.17*surge));
      float sky=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      vec3 shallow=vec3(.124,.165,.098)*(.69+.48*grain);
      diffuseColor.rgb=mix(shallow,diffuseColor.rgb*(.47+.54*swell),smoothstep(.012,.285,depth));
      // Sample the opposite bank in the reflected view direction.
      // Sloping banks occlude open sky in the outer lanes.
      vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      vec2 reach=reflected.xz*(1.36+.42*chop)/max(.35,reflected.y);
      float bank=texture2D(bedLevel,(p.xz+reach+vec2(24.,40.))/vec2(68.,33.)).r;
      float canopy=smoothstep(.58,.94,bank+.14*(riffle-.5));
      vec3 mirror=mix(vec3(.46,.63,.78),vec3(.037,.072,.043),canopy);
      diffuseColor.rgb=mix(diffuseColor.rgb,mirror,.032+.45*sky);
      diffuseColor.rgb*=1.-.24*canopy;
      float edge=1.-smoothstep(.008,.108,depth+.038*(.5-chop));
      float lace=smoothstep(.42,.76,.56*chop+.28*grain+.16*swell);
      float drift=smoothstep(.66,.9,chop*.43+riffle*.41+grain*.16);
      float streak=1.-smoothstep(.012,.086,abs(.48-riffle+.17*(swell-.5)));
      float bubbles=surge*(.17+.29*band+.29*grain+.24*lace)+edge*lace*(.21+.79*riffle)
        +drift*(.05+.27*streak)*(.26+.74*resolved);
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
