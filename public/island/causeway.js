import * as T from 'three'
import {shelfRadius,shelfSegments} from './scale.js'

// The causeway and the central shelf use one rock field in metres.
// Their top faces share the collision height and the same fracture lines.
export function causeway(root,stone,clock){
  const surface=stone.clone()
  surface.roughness=.79
  surface.normalScale.set(.97,.97)
  surface.onBeforeCompile=shader=>{
    shader.uniforms.craterTime=clock
    shader.vertexShader='attribute vec2 shelfCoord;varying vec2 shelfUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n shelfUV=shelfCoord;')
    shader.fragmentShader=`
      varying vec2 shelfUV;
      uniform float craterTime;
      vec2 columnSeed(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.xx+a.yz)*a.zy);
      }
      vec2 jointField(vec2 uv){
        vec2 cell=floor(uv),local=fract(uv);
        float a=8.,b=8.,tint=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(float(i),float(j));
          vec2 seed=columnSeed(cell+offset);
          vec2 delta=offset+mix(vec2(.08),vec2(.92),seed)-local;
          float dist=dot(delta,delta);
          if(dist<a){b=a;a=dist;tint=seed.y;}
          else b=min(b,dist);
        }
        return vec2(sqrt(b)-sqrt(a),tint);
      }
    `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 site=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-vec3(130.,0.,-221.);
      vec2 p=site.xz;
      float lip=8.67-length(shelfUV);
      if(p.y>0.)lip=max(lip,2.85-abs(p.x));
      vec2 warp=texture2D(map,p*.071).rg-.18;
      float grain=texture2D(map,p*.92).r;
      vec2 q=mat2(.61,.29,-.26,.84)*p;
      vec2 field=jointField(q+.29*warp+.034*grain+.054*sin(q.yx*4.7));
      float gap=field.x;
      float sharp=max(.004,min(.06,fwidth(gap)*.48));
      float fracture=1.-smoothstep(.005,.016+sharp,gap);
      float bevel=1.-smoothstep(.01,.068+sharp,gap);
      float flake=(.39+grain*1.41)*(.6+.67*field.y);
      diffuseColor.rgb*=vec3(.44,.44,.49)*flake*(1.-bevel*.53);
      float edge=1.-smoothstep(.04,2.65,lip+warp.x);
      float hot=smoothstep(.32,.86,field.y+warp.y+.14*sin(craterTime*1.27+p.y));
      float cooling=1.-smoothstep(25.,32.,p.y);
      float fire=hot*cooling*(.08+edge*.92);
      totalEmissiveRadiance+=vec3(1.,.103,.009)*fire*(fracture*2.43+bevel*.37);
      totalEmissiveRadiance+=vec3(.35,.036,.004)*cooling*edge*(.14+grain);
    `)
  }
  function shelf(geometry,z,broken=false){
    const {position,uv,normal}=geometry.attributes
    const planar=new T.BufferAttribute(new Float32Array(position.count*2),2)
    for(let i=0;i<position.count;i++){
      let x=position.getX(i),v=position.getZ(i)+z
      const y=position.getY(i)
      // Interpolate the original coordinates across the displaced fan
      // so hot seams track the lip while rock grain stays metre-scaled.
      planar.setXY(i,x,v)
      if(broken&&y>0&&Math.hypot(x,v)>1){
        const ratio=shelfRadius(Math.atan2(x,v))/8.67
        x*=ratio;v*=ratio
        position.setXYZ(i,x,y,v-z)
      }
      if(normal.getY(i)>.5)uv.setXY(i,x/13.2,v/13.2)
      else uv.setXY(i,uv.getX(i)*2.42,y/13.2)
    }
    geometry.setAttribute('shelfCoord',planar)
    if(broken)geometry.computeVertexNormals()
    const o=new T.Mesh(geometry,surface)
    o.position.z=z
    o.castShadow=o.receiveShadow=true
    root.add(o)
  }
  shelf(new T.CylinderGeometry(8.67,6.2,12,shelfSegments).translate(0,6,0),0,true)
  // Terminate under the rim. Avoid a coplanar patch at the join.
  shelf(new T.BoxGeometry(5.7,2.41,24.24).translate(0,10.793,0),20.12)
}
