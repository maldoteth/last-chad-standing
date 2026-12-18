import * as T from 'three'

// Wind bends the deposit around two shoulders on its way to the coast.
// Measure from the road crossing so the low pass meets the drop.
export const valeX=1638,valeZ=-1742
const slope=286/valeX
function drift(x){
  const u=x-valeX
  return valeZ+slope*u+43*Math.sin(u*.009)+17*Math.sin(u*.016)
}

export function scour(x,z,y){
  if(x<735||x>2130)return y
  const gap=Math.abs(z-drift(x))
  if(gap>208)return y
  const ease=T.MathUtils.smoothstep
  const reach=ease(x,735,975)*(1-ease(x,1770,2130))
  const floor=51+13*Math.cos(x*.006)+6*Math.sin(x*.014)+.014*gap
  const valley=1-ease(gap,32,208)
  const shoulder=ease(gap,42,110)*(1-ease(gap,122,203))
  const banks=shoulder*(19+13*Math.sin(.033*x+.017*z))
  return T.MathUtils.lerp(y,floor,reach*valley*.96)+reach*banks
}

export const fallout=`
  if(m.x>460.&&m.x<2420.){
    float fetchX=m.x-${valeX}.;
    float axisZ=${valeZ}.+${slope}*fetchX+43.*sin(fetchX*.009)+17.*sin(fetchX*.016);
    float lee=m.y-axisZ;
    float widthAsh=178.+.135*m.x;
    float flake=coarse.g-.21;
    float cloudBand=1.-smoothstep(.31,1.,abs(lee+59.*flake)/widthAsh);
    float deposit=cloudBand*smoothstep(460.,842.,m.x)*(1.-smoothstep(1850.,2420.,m.x));
    float shelfAsh=smoothstep(.55,.95,faceUp.y);
    float groove=abs(lee-6.4*sin(m.x*.042)+4.*flake);
    float trackAsh=1.-smoothstep(3.,16.,groove+4.*bed.r);
    float strata=sin(hillside.y*1.41+4.1*bed.g+.06*m.x);
    vec3 screeAsh=bed*vec3(.62,.46,.39)*(1.+.21*strata);
    vec3 settled=vec3(.225,.203,.193)*(.48+1.12*coarse.r+.84*fine.g);
    vec3 dustBed=mix(screeAsh,settled,shelfAsh);
    dustBed=mix(dustBed,bed*vec3(.28,.261,.29),trackAsh);
    float rust=1.-smoothstep(.3,3.8,abs(groove-10.-6.*flake));
    dustBed+=vec3(.127,.049,.015)*rust;
    base=mix(base,dustBed,deposit*smoothstep(3.,13.,hillside.y));
  }
`

// Wrap in world space with a soft boundary. Walking into the wind
// changes the relative speed without dragging the ash with the lens.
export function ashFlakes(scene,low){
  const count=low?276:684,xyz=new Float32Array(count*3)
  let seed=5943
  for(let i=0;i<xyz.length;i++)xyz[i]=(seed=seed*16807%2147483647)/2147483647
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(xyz,3))
  const second={value:0},density={value:0}
  const flakes=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{second,density},
    vertexShader:`
      uniform float second,density;
      varying float shade,alpha;
      void main(){
        float phase=position.z*87.;
        float t=second*(.76+.49*position.x);
        vec3 travel=vec3(t*2.35,-t*(.64+.47*position.y),t*.41);
        travel.y+=.31*sin(phase+t*1.42);
        travel.z+=.73*cos(phase+t*.87);
        vec3 span=vec3(19.,12.,19.);
        vec3 local=mod(position*span+travel-cameraPosition,span)-.5*span;
        float rangeM=length(local);
        vec4 eye=viewMatrix*vec4(cameraPosition+local,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((4.+4.*position.z)/max(.4,-eye.z),1.,4.);
        shade=.48+.43*cos(phase+second*2.64);
        alpha=density*smoothstep(.9,2.1,rangeM)*(1.-smoothstep(4.,9.4,rangeM))*
          (1.-smoothstep(4.,6.,abs(local.y)));
      }`,
    fragmentShader:`
      varying float shade,alpha;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float mask=1.-smoothstep(.12,.49,length(p));
        gl_FragColor=vec4(mix(vec3(.036,.024,.021),vec3(.68,.57,.45),shade),mask*.62*alpha);
      }`
  }))
  flakes.frustumCulled=false
  scene.add(flakes)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  return (time,eye,tour)=>{
    const ease=T.MathUtils.smoothstep
    const crosswind=Math.abs(eye.z-drift(eye.x))
    density.value=ease(eye.x,515,864)*(1-ease(eye.x,1800,2320))*(1-ease(crosswind,82,370))
    flakes.visible=!tour&&!still.matches&&density.value>.001
    second.value=time
  }
}
