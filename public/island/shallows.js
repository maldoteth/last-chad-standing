import * as T from 'three'

// Still water under a fight, ankle deep, drawn by the lens over the finished
// picture: it mirrors, bends what lies below, and closes over the feet.
const depth=.085,hits=3,clouds=4
const row=n=>({value:Array.from({length:n},()=>new T.Vector4())})
// The middle of the water, the height of its bed, and whether there is any.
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
export function wade(x,y,z,fighters,dt){
  lake.value.set(x,y,z,1)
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
        float over=bedOf(away),level=lake.y+over,sunk=level-world.y;
        if(abs(sunk)>.5)return base;
        float bed=1.-smoothstep(.72,.95,alpha),deep=smoothstep(.02,.05,over),drawn=${low?'alpha>.86&&alpha<.94?1.:0.':'clamp(alpha-1.,0.,1.)'};
        // The water climbs a little where it meets a leg.
        if(sunk<0.&&deep>0.)return base+vec3(.07,.09,.09)*deep*(1.-drawn)*smoothstep(-.009,-.002,sunk)*(.5+.5*sin(world.x*31.+world.z*23.));
        float wet=max(bed,deep);
        vec3 plain=base;
        float blood=0.;
        vec3 sight=world-eyePosition;
        vec3 site=sunk>0.?eyePosition+sight*(eyePosition.y-level)/(eyePosition.y-world.y):world;
        float reach=length(world-site),near=length(site-eyePosition);
        vec2 slope=rippled(site.xz,near);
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
        // Each pixel starts a little further on, so edges come out soft.
        float t=.03*(1.+${low?'.5':'.14'}*fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))),last=0.,hit=0.;
        vec2 uv=vUv;
        for(int i=0;i<${low?16:48};i++){
          vec4 q=seaProjection*vec4(site+bounce*t,1.);
          if(q.w<=.05)break;
          uv=.5+.5*q.xy/q.w;
          if(uv.y>1.||uv.x<0.||uv.x>1.)break;
          float gap=q.w-distanceAt(uv);
          if(gap>0.&&gap<.18+t*.22){hit=1.;break;}
          last=t;t*=${low?'1.5':'1.14'};
        }
        // Drops in the air are far thinner than a body.
        if(hit>0.&&${low?'abs(textureLod(color,uv,0.).a-.9)<.03':'textureLod(color,uv,0.).a>1.05'}&&(seaProjection*vec4(site+bounce*t,1.)).w-distanceAt(uv)>.05)hit=0.;
        if(hit>0.)for(int i=0;i<4;i++){
          float mid=.5*(last+t);
          vec4 q=seaProjection*vec4(site+bounce*mid,1.);
          vec2 at=.5+.5*q.xy/q.w;
          if(q.w>distanceAt(at)){t=mid;uv=at;}else last=mid;
        }
        else{
          vec4 q=seaProjection*vec4(bounce,0.);
          uv=.5+.5*q.xy/max(q.w,.001);
          uv=vec2(clamp(uv.x,.01,.99),1.-abs(1.-clamp(uv.y,0.,1.9)));
        }
        float far=hit>0.?distanceAt(uv):60.;
        vec4 image=textureLod(color,uv,${low?'0.':'far<focus+1.5?.4:3.2'});
        float facing=1.-max(0.,dot(n,-ray));
        float strength=(.4+.6*facing*facing)*wet*(.6+.4*bed)*(1.-smoothstep(28.,46.,length(away)));
        // Blood hangs just below the surface and dulls the mirror.
        base=mix(base,vec3(.2,.003,.006),blood*wet*.9);
        return mix(mix(base,image.rgb*vec3(.9,.98,1.),strength*(1.-.92*blood)),plain,drawn);
      }
`
