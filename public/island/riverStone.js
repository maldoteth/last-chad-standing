// Adapted from Salmon Run geometry.js and world.wgsl at 47a7e346.
// Copyright (c) 2026 Peter (petergpt) and Salmon Run contributors.
// MIT license and permission notice in waterOptics.js.
import * as T from 'three'

const {PI,sin,cos,abs,max,min}=Math
const power=(x,k)=>Math.sign(x)*abs(x)**k

// Keep the poles shared and close the last sector into the first.
// Extra rings on the exposed upper side resolve the worn shoulder.
export function bankShape(index,pebble,low){
  const j=2.7+index*4.62,k=1.3+index*2.71,r=.28*sin(k)
  const f=.715+.205*sin(j),g=.695+.275*cos(k)
  const line=.705+.2*sin(j*.79),slab=.77+.147*cos(k+1.17)
  const sectors=pebble?(low?7:11):(low?12:22)
  const rings=pebble?(low?[-.58,.148,.731,1.178]:[-.59,.04,.439,.864,1.24]):
    Array.from({length:low?7:13},(_,i)=>PI*((i+1)/(low?8:14)-.5))
  const positions=[],indices=[]
  function vertex(a,b){
    if(pebble){
      const u=cos(b)*cos(a),v=sin(b),w=cos(b)*sin(a)
      const chip=max(0,u*cos(k*2.61)+w*sin(k*2.61)+.31*v-.66)
      const shape=1+.052*sin(2.47*u+v+j)*sin(2.12*w+v+k)+.027*cos(5.21*v-u+j)*sin(3.83*w+k)-.13*chip
      positions.push(u*shape+.086*v,(v*shape+r*.51*u)*(.794+.081*sin(j)+.039*cos(k*.671)),w*shape+.126*v)
    }else{
      const h=power(sin(b),f),i=max(0,cos(b))**f,l=i*power(cos(a),g),q=i*power(sin(a),g)
      let n=1+.085*sin(3*l+q+j)*sin(5*q+2*h+k)+.069*cos(6*h+q+j)*sin(4*l+q+k)
      n+=.032*cos(h*8+9*q-j)*sin(l*8-k)+.017*cos(14*h+17*l+j)*cos(12*q+k)
      const d=l*sin(k*2.3)+q*cos(k*2.3)+.41*h,e=l*cos(j*1.4)+q*sin(j*1.4)-.52*h
      const cut=min(1,line/max(.33,d),slab/max(.33,e))
      n=1+(n-1)*(.51+.49*cut)-.8*(1-cut)
      positions.push(l*n+.2*h*r,h*n+l*r,q*n+.21*h)
    }
  }
  vertex(0,-PI*.5)
  for(let i=0;i<rings.length;i++)for(let l=0;l<sectors;l++){
    const current=positions.length/3,prev=l?current-1:current+sectors-1
    vertex((l+.35*(i%2))*2*PI/sectors,rings[i])
    if(!i)indices.push(0,prev,current)
    else indices.push(prev-sectors,prev,current,current,current-sectors,prev-sectors)
  }
  const pole=positions.length/3
  vertex(0,PI*.5)
  for(let l=0;l<sectors;l++)indices.push(pole,pole-sectors+((l+1)%sectors),pole-sectors+l)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// A continuous projection over the top and sides keeps mineral seams
// together on fractured blocks. Sample the scan in its native orientation.
export const rockScan=`
  uniform sampler2D bankRock,bankRelief,swellBands;
  uniform float scanReady;
  vec3 scanBed(vec3 site,vec3 face,vec3 weights,float wetEdge,float seed,float pebble,
               out vec3 relief,out float moss){
    vec3 uv=site*mix(.72,1.3,pebble)+seed*vec3(.73,.57,.81);
    vec3 stone=texture2D(bankRock,uv.zy).rgb*weights.x+
               texture2D(bankRock,uv.xz).rgb*weights.y+
               texture2D(bankRock,uv.xy).rgb*weights.z;
    vec2 dx=texture2D(bankRelief,uv.zy).xy-.5;
    vec2 dy=texture2D(bankRelief,uv.xz).xy-.5;
    vec2 dz=texture2D(bankRelief,uv.xy).xy-.5;
    vec3 grain=vec3(0.,-dx.y,dx.x)*weights.x+vec3(dy.x,0.,-dy.y)*weights.y+vec3(dz.x,-dz.y,0.)*weights.z;
    vec2 p=site.xz+site.y*vec2(.613,-.418);
    vec3 slow=texture2D(swellBands,p*.107).rgb;
    vec3 flock=texture2D(swellBands,p*.68+slow.rg*.05).rgb;
    vec3 detail=texture2D(swellBands,p*4.67+flock.gb*.034).rgb;
    vec3 base=pow(stone,vec3(2.15));
    float grey=dot(base,vec3(.2126,.7152,.0722));
    float quartz=pow(max(0.,sin(seed*22.8)),9.);
    float layer=dot(site,vec3(4.1*sin(seed*31.),9.6+seed*6.1,5.77*cos(seed*23.)))+.47*flock.b+.147*detail.g;
    float freq=min(.43,fwidth(layer));
    float inclusion=(1.-smoothstep(.011,.026+freq,abs(fract(layer)-.5)))*(1.-smoothstep(.058,.241,freq));
    float bands=sin(layer*6.28)*.5+.5;
    float grit=mix(.019,.108,flock.r)*(.76+detail.b*.37);
    vec3 ore=mix(vec3(.59,.729,.864),vec3(1.31,.863,.532),.51+.46*sin(seed*47.));
    vec3 vein=mix(vec3(.035,.053,.068),vec3(.176,.142,.091),quartz);
    float marbling=mix(.67,1.25,clamp(grey*2.14+.15*bands+.28*detail.r,0.,1.));
    float body=(grit+.369*grey+.14*grey*grey+.096*quartz)*marbling;
    base=mix(base,body*ore+vein*inclusion,pebble);
    float slope=smoothstep(.07,.68,face.y+.32*(slow.r-.5));
    float habitat=slow.b*.58+flock.r*.41+detail.r*.28+.338*slope+.14*slow.g+.056*sin(seed*8.3);
    moss=smoothstep(.788,1.045,habitat)*smoothstep(.054,.235,wetEdge)*(1.-.83*pebble);
    vec3 felt=mix(vec3(.024,.037,.008),vec3(.124,.161,.028),clamp(1.57*slow.r-.289+flock.b*.13,0.,1.));
    float tips=mix(.29,1.52,clamp(1.26*detail.b+flock.r-.595,0.,1.));
    float spore=smoothstep(.845,1.023,detail.r+.26*flock.g);
    vec3 fleece=felt*tips*(.67+grey*1.83)+spore*vec3(.052,.039,.009);
    float crust=smoothstep(.785,.94,flock.b+.19*slow.g+.15*detail.g)*smoothstep(.04,.31,wetEdge);
    base=mix(base,vec3(.23,.247,.197),.66*crust);
    relief=mix(grain*mix(1.62,1.133,pebble),vec3(detail.g-.5,0.,detail.r-.5)*.75+grain*.58,moss);
    return mix(base,fleece,moss);
  }
`

export function bankMaterial(maps){
  const material=new T.MeshStandardMaterial({roughness:.82})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,maps)
    shader.vertexShader='varying vec3 bankLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      bankLocal=vec3(position.y,length(instanceMatrix[0].xyz),fract(dot(origin.xz,vec2(.313,.837))));
    `)
    shader.fragmentShader=rockScan+'varying vec3 bankLocal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 site=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      vec3 face=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz);
      vec3 weights=pow(abs(face),vec3(4.));
      weights/=max(.001,weights.x+weights.y+weights.z);
      float line=length(site.xz)<266. ? .39-.43*smoothstep(234.,279.5,site.x) : 0.;
      float wet=1.-smoothstep(.015,.23,site.y-line);
      float moss=0.;
      vec3 relief=vec3(0.);
      if(scanReady>.5){
        vec3 tint=scanBed(site,face,weights,site.y-line,bankLocal.z,1.-smoothstep(.18,.42,bankLocal.y),relief,moss);
        diffuseColor.rgb=tint*mix(vec3(.79),vec3(1.32),diffuseColor.rgb);
      }
      diffuseColor.rgb*=mix(.45,1.,smoothstep(-.32,.68,bankLocal.x))*(1.-.48*wet);
    `).replace('#include <normal_fragment_maps>',`
      normal=normalize(mat3(viewMatrix)*(face+relief-face*dot(relief,face)));
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=mix(.84,.24,wet)+.09*moss;
    `)
  }
  return material
}
