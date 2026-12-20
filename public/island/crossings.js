import {scale} from './scale.js'

export const riverZ=x=>-14-21*Math.exp(-.145*(x+16))+1.05*Math.sin((x+16)*.31)
export const fallsBridgeZ=riverZ(-12)
export const spans=[
  {x:-78,z:fallsBridgeZ*scale,half:31.5,across:true,rise:3.2,bays:14},
  {x:84.5,z:riverZ(13)*scale,half:22.75,across:false,rise:.68,bays:10}
]
const arch=(u,b)=>1.14+b.rise*(1-(u/b.half)**2)
function local(x,z,b){
  return b.across?[x-b.x,z-b.z]:[z-b.z,x-b.x]
}
export function abutments(x,z,y){
  for(const b of spans){
    if(Math.abs(x-b.x)>48||Math.abs(z-b.z)>48)continue
    const [u,v]=local(x,z,b),end=Math.abs(u)-b.half
    const t=Math.min(1,Math.max(0,Math.max((end-2)/12,(Math.abs(v)-4.55)/6)))
    const level=1.12+Math.min(0,end*.15)
    const h=level+(Math.min(y,.82)-level)*Math.max(0,Math.min(1,(-end-2)/3))
    return h+(y-h)*t*t*(3-2*t)
  }
  return y
}
export function crossingHeight(x,z){
  for(const b of spans){
    const [u,v]=local(x,z,b)
    if(Math.abs(u)<=b.half&&Math.abs(v)<4.5)return arch(u,b)
  }
  return null
}
export function spansLane(x,z){
  return spans.some(b=>Math.abs(x-b.x)<(b.across?39:7)&&Math.abs(z-b.z)<(b.across?7:32))
}

// Each 3 m board uses one strip of the nine-board texture. The long
// axis changes at the second crossing. Rotate the normal map with it.
export function deckTimber(wood){
  const timber=wood.clone()
  timber.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 boardFace;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      bool across=length(instanceMatrix[2].xyz)>2.;
      vec2 local=across?position.xz:position.zx;
      vec2 centre=instanceMatrix[3].xz;
      float seed=fract(dot(centre,vec2(.7931,.3137)));
      const float strips[9]=float[9](.063,.184,.296,.405,.51,.612,.718,.83,.942);
      float strip=strips[int(floor(seed*9.))];
      boardFace=local*vec2(.30,2.989);
      if(normal.y>.5){
        vMapUv=vec2(strip+.087*local.x,1.04*local.y+fract(seed*17.));
        vNormalMapUv=vMapUv;
      }
    `)
    shader.fragmentShader='varying vec2 boardFace;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 edge=vec2(.15,1.4945)-abs(boardFace);
      float bevel=smoothstep(.0,.018,min(edge.x,edge.y));
      vec2 stud=edge-vec2(.071,.117);
      float r=length(stud);
      float aa=max(.001,fwidth(r));
      float head=(1.-smoothstep(.017-aa,.017+aa,r))*(1.-smoothstep(.016,.052,aa));
      float stain=1.-smoothstep(.018,.064,r);
      diffuseColor.rgb*=mix(.52,1.,bevel);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.053,.018,.009),.58*stain);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.146,.119),head);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.82,.36,head);
    `)
  }
  return timber
}

export function spanDeck(b,{box,post,wood,iron,glow,rail}){
  const {x,z,half,across,rise,bays}=b
  const bay=2*half/bays,step=bay/15
  const palette=[0xc9a37e,0xb0977b,0xa3876b,0xc3ac91,0xba9d7d]
  const paint=across?0x783d2a:0x325960
  function beam(mat,color,u,v,y,l,w,h,angle=0){
    if(across)box(mat,color,x+u,y,z+v,l,h,w,0,angle)
    else box(mat,color,x+v,y,z+u,w,h,l,0,0,-angle)
  }
  function peg(mat,color,u,v,y,r,h){
    post(mat,color,x+(across?u:v),y,z+(across?v:u),r,h)
  }
  for(let i=0;i<bays*15;i++){
    const u=-half+step*(i+.5),slope=Math.atan(-2*rise*u/(half*half))
    for(let j=-1;j<=1;j++)
      beam(wood,palette[(i*13+j*3+23+Math.floor(i/7))%5],u,j*3,arch(u,b)-.076,step/Math.cos(slope)-.009,2.989,.152,slope)
  }
  for(const side of [-1,1]){
    const v=4.27*side
    const piles=[]
    rail(x+(across?0:v),z+(across?v:0),across?half*2:.23,across?.23:half*2,piles)
    for(let i=0;i<=bays;i++){
      const u=-half+bay*i,y=arch(u,b)
      const tower=across&&(i===3||i===bays-3)
      const top=tower?7.3:1.31
      const radius=tower?.32:.135
      peg(iron,paint,u,v,(y+top-1.5)/2,radius,y+top+1.5)
      piles.push({x:x+(across?u:v),z:z+(across?v:u),radius})
      for(const h of [.17,1.13,top])peg(iron,0x493d31,u,v,y+h,tower?.39:.181,.102)
      if(i%2===0||tower){
        peg(glow,0xffb660,u,v,y+top+.23,.122,.36)
        peg(iron,paint,u,v,y+top+.44,.175,.08)
      }
      if(tower)beam(iron,paint,u,0,y+6.83,.42,9.22,.43)
      if(i===bays)break
      const next=arch(u+bay,b),angle=Math.atan((next-y)/bay)
      const length=Math.hypot(bay,next-y)
      // Bearers under the plank ends, aligned with the bolt pairs.
      for(const inset of [1.5,4.39]){
        beam(iron,0x473831,u+bay/2,side*inset,(y+next)/2-.287,length+.04,.29,.31,angle)
      }
      for(const h of [-.33,.48,1.07]){
        beam(iron,paint,u+bay/2,v,(y+next)/2+h,length,h<0?.31:.096,h<0?.43:.087,angle)
      }
      for(let j=1;j<6;j++)peg(iron,paint,u+j*bay/6,v,y+(next-y)*j/6+.52,.032,1.04)
      if(!across)continue
      const cable=t=>1.55+5.3*(t<3?t/3:t>bays-3?(bays-t)/3:((t-7)/4)**2)
      for(let j=0;j<3;j++){
        const a=i+j/3,lo=arch(a*bay-half,b)+cable(a),hi=arch((a+1/3)*bay-half,b)+cable(a+1/3)
        beam(iron,0x473831,u+(j+.5)*bay/3,v,(lo+hi)/2,Math.hypot(bay/3,hi-lo)+.04,.118,.122,Math.atan((hi-lo)*3/bay))
        peg(iron,paint,u+j*bay/3,v,lo-cable(a)/2,.038,cable(a))
      }
    }
  }
}
