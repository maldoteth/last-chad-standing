import * as T from 'three'
import {catchFirelight} from './ventLight.js'
import {lips,lavaWidth,lavaHeight} from './magma.js'
import {reflectedFire} from './crossingFires.js'
import {shelfRadius,shelfSegments,craterFloor,furnaceFloor} from './scale.js'

// Project the final posed joints away from the broad western fall.
// The foot pads stay sharp while raised knees and gloves cast softer
// silhouettes. Keep the two decks in their own local coordinate spaces.
const receivers=[]
const pelvis=new T.Vector3(),otherHip=new T.Vector3()
export function shelfShadows(pose,player,rival){
  for(const {origin,deck,source,span,points} of receivers){
    for(let i=0;i<2;i++){
      const base=i*13,start=i*12,actor=i?rival:player
      const hips=points[base+12]
      hips.w=0
      if(!actor?.root.visible)continue
      const x=actor.p.x-origin.x,z=actor.p.z-origin.z
      if(Math.abs(actor.p.y-deck)>.32||Math.abs(x)>span||z< -span||z>span*4)continue
      const weight=(i?1-T.MathUtils.smoothstep(actor.p.distanceTo(player.p),3.25,4.6):1)*
        (1-T.MathUtils.smoothstep(z,span*1.6,span*3.4))
      if(weight<=0)continue
      function project(out,joint){
        const h=Math.max(0,joint.y-actor.p.y)
        const a=joint.x-origin.x,b=joint.z-origin.z
        const ratio=h/Math.max(1,source.y-h)
        out.set(a+(a-source.x)*ratio,b+(b-source.z)*ratio,h,weight)
      }
      for(let j=0;j<12;j++)project(points[base+j],pose[start+j])
      actor.targets.legs[0][0].getWorldPosition(pelvis)
      pelvis.lerp(actor.targets.legs[1][0].getWorldPosition(otherHip),.5)
      project(hips,pelvis)
    }
  }
}

// Layer thin broken faces over the joint between deck and cliff.
// Put the variation below the tread so a planted boot stays level.
export function brokenLip(root,material,vault,low){
  const geo=new T.CylinderGeometry(1,1,1,7,3).toNonIndexed()
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),h=p.getY(i)
    const ring=Math.round((.5-h)*3)
    const fault=Math.sin(6*x+3*z)
    const breadth=[.81,1,.92,.63][ring]*(1+.16*fault)
    const depth=[0,.14,.53,1][ring]+.054*x+.027*z
    p.setXYZ(i,x*breadth-.18*depth,-depth,z*breadth+.13*depth)
  }
  geo.computeVertexNormals()
  const rows=[],piece=new T.Object3D()
  let seed=3819
  const next=()=> (seed=seed*16807%2147483647)/2147483647
  const top=vault?121.03:12,span=vault?6:2.85,radius=vault?32:8.67
  function shard(x,z,yaw,w,d,h,lift){
    piece.position.set(x,top+lift,z)
    piece.scale.set(w,h,d)
    piece.rotation.y=yaw
    piece.updateMatrix()
    rows.push([piece.matrix.clone(),new T.Color(0xb5a497).multiplyScalar(.58+.61*next())])
  }
  function cluster(x,z,a,size){
    const dx=Math.sin(a),dz=Math.cos(a)
    const yaw=a+(next()-.5)*.8+(next()>.5?Math.PI:0)
    const depth=.26+.38*next()
    shard(x,z,yaw,size,depth*size,.39+.73*size,.012+.042*next())
    // Delamination leaves a thinner tongue below the exposed joint.
    if(next()<.52)shard(x+dx*.09*size,z+dz*.09*size,yaw+.14,
      size*.81,depth*size,.57*size,-.21*size)
    const count=low?1:1+Math.floor(next()*4)
    for(let i=0;i<count;i++){
      const side=(next()-.5)*1.8*size,inset=.18+next()*.59
      const scale=.047+.14*next()**2
      const px=x-dx*inset+dz*side,pz=z-dz*inset-dx*side
      // Tangential scatter can cross a notch in the irregular rim.
      const limit=radius*shelfRadius(Math.atan2(px,pz))/8.67
      if((pz<0||Math.abs(px)>span)&&Math.hypot(px,pz)>limit-.04)continue
      shard(px,pz,yaw+next()*3,scale,.68*scale,scale,scale*.33)
    }
  }
  for(const side of [-1,1]){
    for(let z=vault?33:9;z<(vault?259:30);){
      const size=(.26+.65*next()**2)*(vault?1.58:1)
      cluster(side*(span-.13+.19*next()),z,side*Math.PI*.5,size)
      z+=size*(.84+1.14*next())+.97*next()**4
    }
  }
  for(let a=0;a<Math.PI*2;){
    const r=radius*shelfRadius(a)/8.67-.09
    const size=(.34+.67*next())*(vault?1.52:1)
    if(Math.cos(a)<0||Math.abs(r*Math.sin(a))>span+.14)
      cluster(r*Math.sin(a),r*Math.cos(a),a,size)
    a+=size*(.79+1.39*next())/radius
  }
  const chips=new T.InstancedMesh(geo,material,rows.length)
  rows.forEach(([matrix,tint],i)=>{
    chips.setMatrixAt(i,matrix)
    chips.setColorAt(i,tint)
  })
  chips.castShadow=chips.receiveShadow=true
  root.add(chips)
}

// The causeway and the central shelf use one rock field in metres.
// Their top faces share the collision height and the same fracture lines.
// A fight on the inner shelf wants black rock with only the lava glowing:
// 0 in the open world, 1 during a one on one in the crater.
export const forge={value:0}
export function causeway(root,stone,clock,vault=false){
  const radius=vault?32:8.67,half=vault?6:2.85
  const [bearing,,height]=lips[0],deck=vault?121.03:12
  const reach=(17.8+3.9*.8+9.3*.8**6)*(vault?9:1)
  const source=new T.Vector3(Math.sin(bearing)*reach,(3.15+.8*height)*(vault?12:1)-deck,Math.cos(bearing)*reach)
  const points=Array.from({length:26},()=>new T.Vector4(0,0,0,0))
  receivers.push({origin:root.position,source,deck,points,span:vault?72:10})
  const surface=stone.clone()
  surface.roughness=.79
  surface.normalScale.set(.97,.97)
  surface.onBeforeCompile=shader=>{
    shader.uniforms.craterTime=clock
    shader.uniforms.forge=forge
    shader.uniforms.shelfJoints={value:points}
    shader.uniforms.shelfOrigin={value:root.position}
    shader.uniforms.shelfSize={value:new T.Vector4(radius,half,vault?213:25,vault?260:32)}
    shader.vertexShader='attribute vec4 shelfCoord;varying vec2 shelfUV;varying float columnIndex;varying float spillLight;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n shelfUV=shelfCoord.xy;columnIndex=shelfCoord.z;spillLight=shelfCoord.w;')
    shader.fragmentShader=`
      varying vec2 shelfUV;
      varying float columnIndex;
      varying float spillLight;
      uniform float craterTime,forge;
      uniform vec3 shelfOrigin;
      uniform vec4 shelfSize;
      uniform vec4 shelfJoints[26];
      ${reflectedFire}
      float limbShade(vec2 site,vec3 a,vec3 b,float width){
        vec2 axis=b.xy-a.xy;
        float u=clamp(dot(site-a.xy,axis)/max(.00001,dot(axis,axis)),0.,1.);
        vec3 nearest=mix(a,b,u);
        float spread=.024+.19*nearest.z;
        float d=distance(site,nearest.xy);
        return (1.-smoothstep(max(0.,width-spread*.48),width+spread,d))*width/(width+.75*spread);
      }
      float castShade(vec2 site,int j){
        vec4 hips=shelfJoints[j+12];
        if(hips.w<=0.||distance(site,hips.xy)>4.8)return 0.;
        vec3 chest=shelfJoints[j].xyz;
        float shade=max(limbShade(site,hips.xyz,chest,.22),limbShade(site,chest,shelfJoints[j+1].xyz,.136));
        for(int i=0;i<2;i++){
          int k=j+2+i*5;
          vec3 elbow=shelfJoints[k].xyz,knee=shelfJoints[k+2].xyz,heel=shelfJoints[k+3].xyz;
          shade=max(shade,limbShade(site,chest,elbow,.092));
          shade=max(shade,limbShade(site,elbow,shelfJoints[k+1].xyz,.078));
          shade=max(shade,limbShade(site,hips.xyz,knee,.125));
          shade=max(shade,limbShade(site,knee,heel,.087));
          shade=max(shade,limbShade(site,heel,shelfJoints[k+4].xyz,.072));
        }
        return shade*hips.w;
      }
      vec2 columnSeed(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.xx+a.yz)*a.zy);
      }
      vec2 crustNoise(vec2 uv){
        vec2 i=floor(uv),t=fract(uv);
        t=t*t*(3.-2.*t);
        return mix(mix(columnSeed(i),columnSeed(i+vec2(1.,0.)),t.x),
                   mix(columnSeed(i+vec2(0.,1.)),columnSeed(i+1.),t.x),t.y);
      }
      vec4 jointField(vec2 uv,out vec2 centre){
        vec2 cell=floor(uv),local=fract(uv);
        float a=8.,b=8.,tint=0.;
        vec2 nearestSite=vec2(0.),nextSite=vec2(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(float(i),float(j));
          vec2 seed=columnSeed(cell+offset);
          vec2 delta=offset+mix(vec2(.08),vec2(.92),seed)-local;
          float dist=dot(delta,delta);
          if(dist<a){
            b=a;nextSite=nearestSite;
            a=dist;nearestSite=delta;tint=seed.y;
          }else if(dist<b){
            b=dist;nextSite=delta;
          }
        }
        centre=nearestSite;
        return vec4(sqrt(b)-sqrt(a),tint,nextSite-nearestSite);
      }
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>','diffuseColor.rgb*=1.-.55*forge;\n#include <lights_physical_fragment>').replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 site=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-shelfOrigin;
      vec2 p=site.xz;
      float lip=shelfSize.x-length(shelfUV);
      if(p.y>0.)lip=max(lip,shelfSize.y-abs(p.x));
      vec2 warp=texture2D(map,p*.071).rg-.18;
      float grain=texture2D(map,p*.92).r;
      if(shelfSize.x>16.)totalEmissiveRadiance+=bridgeFire(site,craterTime)*(.43+grain);
      mat2 columnBasis=mat2(.61,.29,-.26,.84);
      // Slow folds group the columns into plates. Use the same cooling
      // field across both banks so a hot seam doesn't blink at its centre.
      vec2 folds=crustNoise(p*vec2(.21,.14)+4.73);
      vec2 fault=crustNoise(p*vec2(.73,.56)+folds*.57);
      vec2 q=columnBasis*p+.91*folds+.24*fault;
      // Offset both banks together along short, angular shear planes.
      // Fade the small offsets before a pixel spans a whole plane.
      vec2 shearUV=mat2(2.37,1.31,-1.58,2.93)*p+fault;
      vec2 shearCell=floor(shearUV),t=fract(shearUV);
      vec2 corner=step(t.yx,t.xy);
      vec2 shear=columnSeed(shearCell)*(1.-max(t.x,t.y))
        +columnSeed(shearCell+corner)*abs(t.x-t.y)
        +columnSeed(shearCell+1.)*min(t.x,t.y)-.5;
      float detail=1.-smoothstep(.24,.89,length(fwidth(shearUV)));
      vec2 broad=q+.29*warp+.034*grain+.054*sin(q.yx*4.7);
      vec2 broken=broad+.108*detail*shear;
      vec2 slabCore;
      vec4 field=jointField(broken,slabCore);
      float gap=field.x;
      // The unsigned gap can have the same value on opposite sides
      // of a thin seam. Project the pixel onto the joint normal before
      // filtering, so the far end of the bridge doesn't sparkle.
      vec2 seamDir=field.zw*inversesqrt(max(.0001,dot(field.zw,field.zw)));
      // Differentiate the two scales separately. The fade itself uses
      // derivatives, so differentiating the filtered gap is undefined.
      vec2 across=dFdx(broad)+.108*detail*dFdx(shear);
      vec2 along=dFdy(broad)+.108*detail*dFdy(shear);
      float footprint=abs(dot(across,seamDir))+abs(dot(along,seamDir));
      float sharp=clamp(footprint,.004,.12);
      float aperture=.006+.016*smoothstep(.19,.81,fault.y+.21*warp.x+.71*detail*shear.x);
      float fracture=1.-smoothstep(max(0.,aperture-sharp),aperture+sharp,gap);
      fracture*=min(1.,2.*aperture/(aperture+footprint));
      float bevel=1.-smoothstep(.01,.068+sharp,gap);
      // The line between the two column centres is perpendicular to
      // their shared fracture. Tilt each bank toward the seam, fading
      // the relief before the edge becomes smaller than a pixel.
      vec2 bankAxis=field.zw*columnBasis;
      bankAxis*=inversesqrt(max(.0001,dot(bankAxis,bankAxis)));
      float resolved=1.-smoothstep(.028,.155,2.*footprint);
      float crown=smoothstep(.55,.93,(normal*mat3(viewMatrix)).y);
      float exposed=smoothstep(.17,.72,folds.x*.47+fault.y*.53+warp.x*.23);
      // Small splits travel inwards from one edge and die out before
      // crossing the entire slab. Their width tapers with the distance.
      float angle=6.283185*field.y;
      vec2 axis=vec2(cos(angle),sin(angle));
      float run=dot(slabCore,axis);
      float split=abs(dot(slabCore,vec2(-axis.y,axis.x))+.061*sin(run*19.+angle)+.025*grain);
      float branch=resolved*crown*smoothstep(-.075,.26,run)*smoothstep(.34,.72,field.y);
      branch*=1.-smoothstep(.002,.013+sharp*.54,split);
      float chipped=resolved*crown*(1.-smoothstep(.018,.126,gap))*(.36+.64*exposed);
      float slope=chipped*(.37+.31*field.y+.24*grain)*(1.-.72*fracture);
      normal=normalize(normal+mat3(viewMatrix)*vec3(bankAxis.x,0.,bankAxis.y)*slope);
      roughnessFactor=mix(roughnessFactor,.49+.22*grain,chipped);
      float flake=(.39+grain*1.41)*(.6+.67*field.y);
      diffuseColor.rgb*=vec3(.44,.44,.49)*flake*(1.-bevel*(.18+.41*exposed))*(1.-.59*branch);
      float edge=1.-smoothstep(.04,2.65,lip+warp.x);
      float heatField=.42*folds.y+.58*fault.x+.16*warp.y+.13*grain;
      float hot=smoothstep(.32,.73,heatField+.061*sin(craterTime*1.27+p.y));
      float cooling=1.-smoothstep(shelfSize.z,shelfSize.w,p.y);
      float wallDepth=(shelfSize.x>16.?121.04:12.)-site.y;
      float columnPixel=fwidth(columnIndex);
      float crust=1.-smoothstep(.07,.61,wallDepth);
      // Heat penetrates the outer shelf along a few broken faults.
      // Use the existing column joints for the fine cracks. The broad
      // field describes where the molten rock can reach those joints.
      vec2 plate=p/shelfSize.x;
      float reach=length(plate);
      vec2 bend=(folds-.5)*.24+(fault-.5)*.085;
      vec2 faultSite=plate+bend;
      float westRift=abs(dot(faultSite,vec2(.61,-.792))+.134);
      float eastRift=abs(dot(faultSite,vec2(.91,.415))-.119);
      float northRift=abs(faultSite.y+.53-.16*faultSite.x);
      float feed=min(min(westRift,eastRift),northRift);
      float fingers=(1.-smoothstep(.028,.179,feed))*smoothstep(mix(.22,.03,forge),mix(.62,.3,forge),reach);
      fingers*=1.-smoothstep(.88,1.05,reach);
      float shelfPulse=.77+.23*sin(.86*craterTime+reach*9.+folds.y*3.);
      float veins=fingers*shelfPulse*(.47+.53*hot)*crust*crown;
      // Fractures open inward from the exposed bridge edges. A broad
      // pressure field connects broken runs of joints without outlining
      // every individual stone. Keep the centre of the shelf cool.
      float bridge=smoothstep(shelfSize.x-.8,shelfSize.x+1.4,p.y);
      float depthIn=mix(lip,shelfSize.y-abs(p.x),bridge);
      vec2 stress=crustNoise(vec2(.12*p.x+.19*p.y,.31*p.x-.074*p.y)+
        .56*(folds-.5)+.19*(fault-.5)+vec2(8.7,2.4));
      float pressure=stress.x-.49+.17*(fault.x-.5)+.045*warp.y;
      float path=abs(pressure);
      float band=1.-smoothstep(.028,.19,path);
      float inlet=1.-smoothstep(.18,1.15,depthIn/mix(2.6,shelfSize.y,bridge));
      float supply=crust*crown*cooling*inlet*smoothstep(.15,.64,stress.y+.31*folds.x);
      // Use pressure only to select existing fractured edges. Drawing
      // the contour itself creates loops through otherwise solid stone.
      // Opposite faces share the same alignment across each joint.
      vec2 stressAxis=normalize(vec2(.63+.46*folds.x,1.42*folds.y-.71));
      float alignment=abs(dot(seamDir,stressAxis));
      float openJoint=smoothstep(.22,.83,alignment);
      // Cold bridges of crust interrupt the glow between successive
      // openings. Keep their unlit joints visible in reflected light.
      float vent=smoothstep(.27,.73,.54*openJoint+.46*hot+.31*detail*shear.y);
      float fire=hot*cooling*(.08+edge*.92)*crust*(.09+.35*band+.62*vent);
      fire+=supply*(.055+.92*vent)*band;
      fire+=veins*.64*(1.-edge);
      // Soft reflected heat catches the rough banks either side of
      // the narrow core and falls away before the next column.
      totalEmissiveRadiance+=vec3(.18,.024,.002)*veins*chipped*(1.-fracture);
      // Trace the eye ray from the opening down to the incandescent
      // floor. The nearest column changes across the joint, reversing
      // both the signed clearance and the projected ray together.
      vec3 toEye=normalize(vViewPosition)*mat3(viewMatrix);
      float rake=dot(toEye.xz,bankAxis)/max(.18,abs(toEye.y));
      float recessDepth=aperture*(.53+.68*fault.y+.37*folds.x);
      float floorGap=abs(gap+rake*recessDepth);
      float visibleFloor=1.-smoothstep(max(0.,aperture-sharp),aperture+sharp,floorGap);
      float relief=crown*crust*resolved;
      float core=fracture*mix(1.,visibleFloor,relief);
      float lining=fracture-core;
      float glowWidth=core*2.43+bevel*.37/(1.+6.*footprint)+branch*.81;
      totalEmissiveRadiance+=mix(vec3(.82,.044,.002),vec3(1.32,.22,.017),hot*core)*fire*glowWidth;
      totalEmissiveRadiance+=vec3(.69,.052,.003)*fire*lining*(.48+grain);
      diffuseColor.rgb*=1.-.56*lining;
      totalEmissiveRadiance+=vec3(.35,.036,.004)*cooling*edge*(.14+grain)*crust;
      if(wallDepth>.07){
        // Project cooling bands down the flanks, independently of the
        // cracks above. Low facets pick up light from the lake below.
        vec2 faceUV=vec2(dot(p,vec2(.31,.47)),wallDepth*.28);
        float scree=texture2D(map,faceUV).g;
        float strata=sin(wallDepth*3.2+dot(p,vec2(.26,.17))+scree*3.);
        float lower=clamp(.45-.55*(normal*mat3(viewMatrix)).y,0.,1.);
        diffuseColor.rgb*=mix(1.,.51+1.63*scree+.24*strata,1.-crust);
        // The shelf hides the pool from the upper courses. Open up the
        // reflected light toward the waterline in each chamber, keeping
        // the size of the smaller rock layers in world metres.
        float descent=clamp(wallDepth/(shelfSize.x>16.?80.24:8.6),0.,1.);
        float poolView=smoothstep(.03,1.,descent+.052*strata);
        float bounce=(.08+.92*lower*lower)*(.32+1.48*poolView);
        float coal=(.25+scree)*(.86+.14*strata);
        vec3 lakeLight=mix(vec3(.48,.044,.004),vec3(1.46,.256,.018),poolView);
        totalEmissiveRadiance+=lakeLight*bounce*coal*(1.-crust)*cooling;
        // Deep vertical clefts between columns catch light from below.
        // Use the nearest rib's index on both banks of the same cut.
        // Negative indices belong to the tread and the straight span.
        if(columnIndex>=0.){
          float rib=floor(columnIndex+.5);
          vec2 seed=columnSeed(vec2(mod(rib,${shelfSegments.toFixed(1)}),3.7));
          float width=abs(columnIndex-rib);
          float resolvedWall=1.-smoothstep(.15,.83,columnPixel);
          float bevelShade=(1.-smoothstep(.02,.31,width))*resolvedWall*(1.-crust);
          float recess=1.-smoothstep(.012,.065+columnPixel,width);
          float opening=smoothstep(.04,.52,descent+.48*seed.x-.19+.065*strata);
          float light=opening*smoothstep(.27,.82,seed.y)*(.63+.37*poolView);
          diffuseColor.rgb*=1.-bevelShade*.64;
          float glint=spillLight*(.36+1.24*scree)*(.86+.14*strata);
          totalEmissiveRadiance+=vec3(.69,.105,.012)*glint*(1.-crust)*(1.-.78*bevelShade);
          totalEmissiveRadiance+=lakeLight*bevelShade*light*(.32+recess*2.7);
        }
      }
    `).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      // Shade only reflected light. Hot cracks remain luminous.
      if(crust*crown>.01){
        float shade=crust*crown*max(castShade(p,0),castShade(p,13));
        reflectedLight.directDiffuse*=1.-.78*shade;
        reflectedLight.directSpecular*=1.-.83*shade;
        reflectedLight.indirectDiffuse*=1.-.32*shade;
      }
    `)
  }
  surface.defines={...surface.defines,LCS_BRIDGE_STONE:1}
  catchFirelight(surface)
  function shelf(geometry,z,broken=false,faceted=false){
    const {position,uv,normal}=geometry.attributes
    const planar=new T.BufferAttribute(new Float32Array(position.count*4),4)
    for(let i=0;i<position.count;i++){
      let x=position.getX(i),v=position.getZ(i)+z
      const y=position.getY(i)
      // Interpolate the original coordinates across the displaced fan
      // so hot seams track the lip while rock grain stays metre-scaled.
      const column=broken?uv.getX(i)*shelfSegments:-1
      planar.setXYZ(i,x,v,column)
      if(broken&&Math.hypot(x,v)>1){
        const top=vault?121.04:12,depth=vault?105:12
        const a=Math.atan2(x,v)
        const u=T.MathUtils.clamp((top-y)/depth,0,1)
        // Concentrate the first ledges at the lip, then break the shaft
        // into deeper, staggered steps. Keep the two end rings welded
        // to the caps and the top chord identical to the walking surface.
        const rib=Math.sin(23*a+.44*Math.sin(7*a))
        const notch=Math.cos(37*a+2.7*Math.sin(5*a))
        const level=u*10
        const t=u*u*(1+.068*(1-u)*Math.sin(level*2.7+4*a))
        const rock=shelfRadius(a)/8.67
        const toe=vault?23:6.2
        const width=T.MathUtils.lerp(radius*rock,toe,t)
        const joint=.026*rib+.019*notch+.013*Math.sin(13*a+level)
        const undercut=.037+.043*Math.sin(level*2.34+.48*Math.sin(6*a))
        const cut=radius*Math.min(1,level)*(1-t)*Math.min(0,joint-undercut)
        // Recess the shared boundary between neighbouring ribs.
        // The extra vertices at either side leave a broad flat face.
        // Keep the exact polygon chord at the walkable upper edge.
        const cleft=Math.max(0,1-3*Math.abs(column-Math.round(column)))
        const recess=cleft*radius*(.024+.016*Math.sin(19*a+.4*level))*
          Math.min(1,level)*(1-t)
        const ratio=(width+cut-recess)/Math.hypot(x,v)
        x*=ratio;v*=ratio
        position.setXYZ(i,x,top-t*depth,v-z)
      }
      if(Math.abs(normal.getY(i))>.5)uv.setXY(i,x/13.2,v/13.2)
      else if(!broken)uv.setXY(i,(Math.abs(normal.getX(i))>.5?v:x)/13.2,y/13.2)
      else uv.setXY(i,uv.getX(i)*(vault?19:5),position.getY(i)/13.2)
    }
    geometry.setAttribute('shelfCoord',planar)
    if(broken||faceted){
      const smooth=geometry
      geometry=smooth.toNonIndexed()
      smooth.dispose()
      geometry.computeVertexNormals()
    }
    if(broken){
      // Bake the light from the five falling sheets into the split
      // faces. Adjacent sides of a cut see different parts of each fall.
      const {position:p,normal:n,shelfCoord}=geometry.attributes
      const scaleXZ=vault?lavaWidth:1,scaleY=vault?lavaHeight:1
      for(const [angle,width,height] of lips){
        const dx=Math.sin(angle),dz=Math.cos(angle)
        for(const v of [.12,.42,.76]){
          const r=(17.8+3.9*v+9.3*v**6)*scaleXZ
          const y=(3.15+height*v)*scaleY
          for(let i=0;i<p.count;i++){
            const x=dx*r-p.getX(i),h=y-p.getY(i),z=dz*r-p.getZ(i)
            // The mass of the shelf blocks light from the far bank.
            const exposure=T.MathUtils.smoothstep(x*p.getX(i)+z*p.getZ(i),0,radius*width*scaleXZ)
            if(!exposure)continue
            const facing=x*n.getX(i)+h*n.getY(i)+z*n.getZ(i)
            if(facing<=0)continue
            const d2=x*x+h*h+z*z
            const area=width*height*scaleXZ*scaleY/3
            shelfCoord.setW(i,shelfCoord.getW(i)+exposure*area*facing/(d2*Math.sqrt(d2)))
          }
        }
      }
    }
    const o=new T.Mesh(geometry,surface)
    o.position.z=z
    o.castShadow=o.receiveShadow=true
    root.add(o)
  }
  const {vertices,indices}=vault?furnaceFloor:craterFloor
  const tread=new T.BufferGeometry()
  tread.setAttribute('position',new T.BufferAttribute(vertices,3))
  tread.setAttribute('uv',new T.BufferAttribute(new Float32Array(vertices.length/3*2),2))
  tread.setIndex(indices)
  tread.computeVertexNormals()
  shelf(tread,0)
  // The straight span keeps its full collision width at shoe height.
  // Break the sides into offset courses below the lip, using the same
  // displacement at duplicate box vertices so the underside stays shut.
  function spanRock(length,thickness,centre,top){
    const count=Math.ceil(length/(vault?1.64:.54))
    const geo=new T.BoxGeometry(2*half,thickness,length,1,6,count)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),side=Math.sign(x)
      const u=T.MathUtils.clamp(.5-p.getY(i)/thickness,0,1)
      const station=(z+centre)/(vault?3:1)
      const rib=Math.sin(station*2.17+side*.84)+.52*Math.cos(station*4.29+side*2.7)
      const split=Math.sin(18*u+station*.93+side*.61)
      const undercut=u*(.19+.091*rib)
      const ledge=Math.sin(Math.PI*u)*(.058*rib+.043*split)
      const depth=u*thickness*(1+.14*rib+.051*split)
      p.setXYZ(i,side*half*(1-undercut+ledge),top-depth,z)
    }
    // Keep the original box normals for the projection choice in shelf.
    // Assign flat facet normals only once those UVs have been laid out.
    return geo
  }
  if(vault){
    shelf(new T.CylinderGeometry(radius,23,105,3*shelfSegments,10,true).translate(0,68.54,0),0,true)
    shelf(spanRock(230,9,145,121.03),145,false,true)
    return
  }
  shelf(new T.CylinderGeometry(radius,6.2,12,3*shelfSegments,10,true).translate(0,6,0),0,true)
  // Terminate under the rim. Avoid a coplanar patch at the join.
  shelf(spanRock(24.24,2.41,20.12,11.998),20.12,false,true)
}
