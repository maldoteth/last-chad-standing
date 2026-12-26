import * as T from 'three'

// Still water under a fight, ankle deep, drawn by the lens over the finished
// picture: it mirrors, bends what lies below, and closes over the feet.
const depth=.085,hits=3,clouds=4
const row=n=>({value:Array.from({length:n},()=>new T.Vector4())})
// The middle of the water, the height of its bed, and what kind: none, a lake
// to wade in, or a floor that is wet from the rain.
export const lake={value:new T.Vector4()}
// Rings run out from where somebody wades, and from where something fell in:
// place, age and force. Blood drifts apart in it: place, size and strength.
const waders=row(2),drops=row(hits),clouded=row(clouds)
export const shallows={lake,waders,drops,clouded}
let nextDrop=0,nextCloud=0
export function plunge(p,force){drops.value[nextDrop++%hits].set(p.x,p.z,0,force)}
export function bleed(p,force){clouded.value[nextCloud++%clouds].set(p.x,p.z,.1,Math.min(1,.45+.3*force))}
export function drain(){
  lake.value.w=0
  for(const v of [...drops.value,...clouded.value])v.w=0
}
export function wade(x,y,z,fighters,dt,rained=false){
  lake.value.set(x,y,z,rained?2:1)
  for(const [i,f] of fighters.entries())if(f){
    const w=waders.value[i],busy=Math.min(1,Math.hypot(f.v.x,f.v.z)/3+(f.attack?.5:0)+(f.fall>0?.6:0))
    w.set(f.p.x,f.p.z,w.z+(.016+.07*busy-w.z)*(1-Math.exp(-dt*5)),0)
  }
  for(const d of drops.value)if(d.w>0){d.z+=dt;if(d.z>3)d.w=0}
  for(const c of clouded.value)if(c.w>0){c.z=Math.min(1.5,c.z+dt*(.1+.5*Math.exp(-c.z*4)));c.w=Math.max(0,c.w-dt*.07)}
}
export const shallowWater=low=>`
      uniform vec4 lake,waders[2],drops[${hits}],clouded[${clouds}];
      float bedOf(vec2 away){return ${depth}*(1.-smoothstep(5.5,9.4,length(away)));}
      float speckle(vec2 p){
        vec2 i=floor(p),f=p-i;
        f*=f*(3.-2.*f);
        vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*43758.5453);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      // Where the rain is still standing.
      float puddled(vec2 p){
        return smoothstep(.52,.6,.62*speckle(p*.42+3.7)+.27*speckle(p*1.1)+.11*speckle(p*3.7));
      }
      vec2 rippled(vec2 at,float z){
        vec2 slope=.006*vec2(sin(dot(at,vec2(3.1,1.7))+clock*1.3),cos(dot(at,vec2(-1.9,3.7))-clock*1.1));
        slope+=.004*vec2(sin(dot(at,vec2(9.3,-6.1))-clock*2.3),cos(dot(at,vec2(7.7,8.9))+clock*2.));
        for(int i=0;i<2;i++){
          vec2 gap=at-waders[i].xy;
          float d=length(gap);
          slope+=gap/max(d,.05)*waders[i].z*sin(d*19.-clock*11.)*exp(-d*1.5)*smoothstep(.05,.3,d);
        }
        for(int i=0;i<${hits};i++)if(drops[i].w>0.){
          vec2 gap=at-drops[i].xy;
          float d=length(gap),front=d-.25-2.1*drops[i].z;
          slope+=gap/max(d,.05)*drops[i].w*.34*sin(front*13.)*exp(-front*front*(front>0.?26.:3.2))*exp(-drops[i].z*1.7);
        }
        return slope*(1.-smoothstep(5.,24.,z)*.8);
      }
      // Light gathers in a moving net on the bed.
      float netted(vec2 p){
        float net=0.;
        p*=2.3;
        for(int i=0;i<3;i++){
          p=mat2(.8,.6,-.6,.8)*p*1.27+.75*vec2(sin(p.y*1.1+clock*.9),cos(p.x*1.2-clock*.7));
          net+=1.-abs(sin(p.x)*cos(p.y*.8));
        }
        return pow(net/3.,7.);
      }
      // The bed or a foot is at world, z away. Water marks its bed with alpha.
      vec3 inShallows(vec3 world,vec3 base,float z,float alpha){
        vec2 away=world.xz-lake.xz;
        bool rained=lake.w>1.5;
        float over=rained?0.:bedOf(away),level=lake.y+over,sunk=level-world.y;
        if(abs(sunk)>(rained?.02+.002*z:.5))return base;
        float puddle=rained?puddled(world.xz):1.,bed=rained?1.-smoothstep(focus+3.5,focus+9.,z):1.-smoothstep(.72,.95,alpha),deep=smoothstep(.02,.05,over),drawn=${low?'alpha>.86&&alpha<.94?1.:0.':'clamp(alpha-1.,0.,1.)'};
        // The water climbs a little where it meets a leg.
        if(sunk<0.&&deep>0.)return base+vec3(.07,.09,.09)*deep*(1.-drawn)*smoothstep(-.009,-.002,sunk)*(.5+.5*sin(world.x*31.+world.z*23.));
        float wet=max(bed,deep);
        vec3 plain=base;
        float blood=0.;
        vec3 sight=world-eyePosition;
        vec3 site=sunk>0.?eyePosition+sight*(eyePosition.y-level)/(eyePosition.y-world.y):world;
        float reach=length(world-site),near=length(site-eyePosition);
        vec2 slope=rippled(site.xz,near);
        if(rained){
          slope*=.45*puddle;
          if(bed<.01)return base;
          base*=mix(vec3(1.),mix(vec3(.74,.76,.8),vec3(.46,.5,.54),puddle),bed);
          ${low?'if(puddle<.02)return mix(base,plain,drawn);':''}
        }
        if(sunk>.002&&over>.01){
          // Bent by the waves, unless that would show something above them.
          vec2 bent=vUv+slope*vec2(.5,.9)*min(1.,reach*4.)*.16;
          if(distanceAt(bent)>near)base=textureLod(color,bent,0.).rgb;
          float shade=dot(base,vec3(.3,.6,.1));
          base*=1.+${low?'.5':'1.1'}*netted(world.xz+slope*2.)*exp(-near*.12)*smoothstep(.0,.05,sunk);
          base=mix(base,vec3(.02,.17,.18)+shade*vec3(.2,.72,.7),wet*(1.-exp(-reach*4.6)));
          for(int i=0;i<${clouds};i++)if(clouded[i].w>0.){
            vec2 gap=site.xz-clouded[i].xy;
            float swirl=.5*sin(gap.x*7.+clock*.5+float(i)*2.)+.5*sin(gap.y*9.-clock*.4+gap.x*4.);
            float d=length(gap+.16*clouded[i].z*vec2(sin(gap.y*13.+clock*.6),cos(gap.x*11.-clock*.5)))/clouded[i].z;
            blood=max(blood,clouded[i].w*(1.-smoothstep(.15,1.,d+.28*swirl)));
          }
        }
        // Follow the reflected ray over the picture until it meets something.
        // Past the edge, and up in the sky, the picture at its far end will do.
        vec3 ray=normalize(sight),n=normalize(vec3(-slope.x,1.,-slope.y)),bounce=reflect(ray,n);
        bounce.y=max(bounce.y,.012);
        bounce=normalize(bounce);
        // In steps of a few pixels, so that legs keep their edges. Each pixel
        // starts a little further on, which hides the steps.
        vec4 start=seaProjection*vec4(site,1.),end=seaProjection*vec4(site+bounce*40.,1.);
        if(end.w<.1)end=mix(start,end,(start.w-.1)/(start.w-end.w));
        vec2 from=.5+.5*start.xy/start.w,path=.5+.5*end.xy/end.w-from,uv=vUv;
        float total=720.*length(path*vec2(pixel.y/pixel.x,1.)),jitter=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584)))+.618*floor(clock*60.));
        float t=0.,last=0.,was=start.w,hit=0.;
        for(int i=0;i<${low?20:46};i++){
          float n=float(i)+jitter;
          t=(${low?'9.*n+.75*n*n':'4.*n+.09*n*n'}+1.)/total;
          if(t>1.)break;
          uv=from+path*t;
          if(uv.y>1.||uv.x<0.||uv.x>1.)break;
          float deep=1./mix(1./start.w,1./end.w,t),there=distanceAt(uv);
          if(deep>there&&was<there+.05+.02*there){hit=1.;break;}
          last=t;was=deep;
        }
        // Drops in the air are far thinner than a body.
        if(hit>0.&&${low?'abs(textureLod(color,uv,0.).a-.9)<.03':'textureLod(color,uv,0.).a>1.05'}&&1./mix(1./start.w,1./end.w,t)-distanceAt(uv)>.05)hit=0.;
        if(hit>0.)for(int i=0;i<4;i++){
          float mid=.5*(last+t);
          vec2 at=from+path*mid;
          if(1./mix(1./start.w,1./end.w,mid)>distanceAt(at)){t=mid;uv=at;}else last=mid;
        }
        else{
          vec4 q=seaProjection*vec4(bounce,0.);
          uv=.5+.5*q.xy/max(q.w,.001);
          uv=vec2(clamp(uv.x,.01,.99),1.-abs(1.-clamp(uv.y,0.,1.9)));
        }
        float far=hit>0.?distanceAt(uv):60.;
        vec4 image=textureLod(color,uv,${low?'0.':'mix(4.2,far<focus+1.5?.4:2.6,puddle)'});
        float facing=1.-max(0.,dot(n,-ray));
        float strength=mix(.05+.55*facing*facing*facing*facing,.4+.6*facing*facing,puddle)*wet*(.6+.4*bed)*(1.-smoothstep(28.,46.,length(away)));
        // Blood hangs just below the surface and dulls the mirror.
        base=mix(base,vec3(.2,.003,.006),blood*wet*.9);
        vec3 glitter=vec3(1.,.93,.8)*pow(max(0.,dot(bounce,vec3(-.471,.788,-.398))),900.)*3.*(hit>0.?0.:1.);
        return mix(mix(base,image.rgb*vec3(.9,.98,1.),strength*(1.-.92*blood))+glitter*wet*puddle,plain,drawn);
      }
`
