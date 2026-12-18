import {MathUtils} from 'three'

// The road junction lies on a grid vertex. Each shelf follows the
// existing diagonal edges, so a single step never cuts a triangle.
export const saltX=1859,saltZ=1664
const {smoothstep,lerp,clamp}=MathUtils
export function gradeSalt(terrain,heights,step,n){
  const stride=n+1,road=terrain.attributes.roadCoord
  const centre=(n/2+saltZ/step)*stride+n/2+saltX/step
  const first=Math.max(heights[centre]-.75,15)
  const fall=clamp((first-4)/8,1.25,5.4)
  for(let i=-13;i<=36;i++)for(let j=-13;j<=36;j++){
    const u=i+j,v=i-j
    if(u<2||u>49)continue
    const index=centre+j*stride+i
    const clearance=road.getY(index)<0?128:Math.abs(road.getX(index))
    const width=15+2*Math.sin(u*.32)+1.4*Math.cos(u*.65)
    const blend=smoothstep(clearance,17,42)*smoothstep(u,1,5)*
      (1-smoothstep(u,39,49))*(1-smoothstep(Math.abs(v),width,width+10))
    if(!blend)continue
    const level=Math.floor(Math.max(0,u-5)/5)
    heights[index]=lerp(heights[index],first-fall*Math.min(6,level),blend)
    terrain.attributes.position.setY(index,heights[index])
  }
}

// A film of brine lies directly on the salt bed. Leave a broken dry
// rim between levels and a walking line that winds across the pans.
export const saltMaterial=`
  float brineFilm=0.;
  float saltSlope=max(abs(dFdx(hillside.y))/max(.001,length(pathDx)),abs(dFdy(hillside.y))/max(.001,length(pathDy)));
  vec2 saltSite=m-vec2(${saltX}.,${saltZ}.);
  if(dot(saltSite,saltSite)<450.*450.){
    vec2 shelfSite=vec2(saltSite.x+saltSite.y,saltSite.x-saltSite.y)/13.;
    float alongSalt=shelfSite.x;
    float acrossSalt=shelfSite.y;
    float shelfBand=floor((alongSalt-5.)*.2);
    float shelfEdge=mod(alongSalt-5.,5.);
    float saltWidth=15.+2.*sin(alongSalt*.32)+1.4*cos(alongSalt*.65);
    float saltBlend=smoothstep(3.,6.,alongSalt)*(1.-smoothstep(38.,40.,alongSalt));
    saltBlend*=1.-smoothstep(saltWidth-3.,saltWidth+2.,abs(acrossSalt)+coarse.r*2.);
    float saltPixel=clamp(pavingPixel*.078,.008,.84);
    float driftSalt=.37*sin(acrossSalt*1.17+shelfBand)+.18*cos(acrossSalt*2.52);
    float foldSalt=1.87+.34*sin(shelfBand*1.87)+driftSalt;
    float shoreSalt=abs(shelfEdge-foldSalt)-1.04-.26*sin(acrossSalt*.91);
    float outerSalt=abs(acrossSalt-1.6*sin(shelfBand*2.43))-8.2-1.5*cos(shelfBand);
    float pathSalt=.49-abs(acrossSalt-2.7*sin(alongSalt*.24));
    float pond=max(max(shoreSalt,outerSalt),pathSalt)+.82*(coarse.r-.26)+.24*(bed.g-.3);
    pond=max(pond,.19-min(shelfEdge,4.-shelfEdge));
    float lipSalt=1.-smoothstep(.04,.31+saltPixel,abs(pond));
    vec3 crust=vec3(.69,.65,.53)*(.53+.81*bed.r+.48*fine.g);
    vec3 ledgeSalt=bed*vec3(1.16,.83,.57)*(.91+.14*sin(4.5*hillside.y+bed.r*5.));
    float bankSalt=smoothstep(3.83,4.14,shelfEdge)*(1.-smoothstep(4.84,5.,shelfEdge));
    crust=mix(crust,ledgeSalt,bankSalt*.86);
    crust+=vec3(.28,.29,.26)*lipSalt;
    brineFilm=saltBlend*(1.-smoothstep(-saltPixel,.06+saltPixel,pond))*
      (1.-smoothstep(.03,.24,saltSlope));
    vec3 saltPool=mix(vec3(.037,.21,.21),vec3(.29,.57,.46),smoothstep(-1.04,.04,pond+.31*bed.r));
    base=mix(mix(base,crust,saltBlend),saltPool,brineFilm);
  }
`
