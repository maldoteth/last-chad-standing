import * as T from 'three'
import {land as height} from './field.js'
import {warning as delay} from './scale.js'

// The physics planes use the apothem. Sample the same eight planes for
// the fence, including the raised deck above the shoreline.
export function boundary(scene,normals){
  const fence=new T.Group()
  scene.add(fence)
  const segments=72,half=Math.tan(Math.PI/8)
  const panels=[],clock={value:0},radius={value:50},warning={value:0}
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const postGeometry=new T.CylinderGeometry(.092,.127,1,12)
  const steel=new T.MeshStandardMaterial({color:0x24313a,metalness:.46,roughness:.61})
  const collar=new T.CylinderGeometry(.143,.143,.122,12)
  const brass=new T.MeshStandardMaterial({color:0xd99947,metalness:.37,roughness:.57})
  const cover=new T.MeshBasicMaterial({color:0xff692f})
  const posts=[]
  for(let i=0;i<8;i++){
    const group=new T.Group()
    group.rotation.y=i*Math.PI/4
    fence.add(group)
    const g=new T.PlaneGeometry(2*half,1,segments,1)
    const material=new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,
      uniforms:{clock,radius,warning,cut:{value:1}},
      vertexShader:`varying vec2 xy;varying float panelDepth;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          xy=uv;panelDepth=-eye.z;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`varying vec2 xy;varying float panelDepth;
        uniform float clock,radius,warning,cut;
        void main(){
          float width=radius*.8284271;
          vec2 p=vec2((xy.x-.5)*width,xy.y*5.7);
          vec2 grid=vec2(p.x+p.y,p.x-p.y)*6.8;
          vec2 dist=abs(fract(grid+.5)-.5);
          vec2 footprint=max(fwidth(grid),vec2(.001));
          vec2 loom=1.-smoothstep(vec2(.023),.023+footprint,dist);
          float fine=1.-smoothstep(.19,.76,max(footprint.x,footprint.y));
          float links=mix(.063,max(loom.x,loom.y),fine);
          float fade= smoothstep(5.,26.,panelDepth);
          vec3 paint=mix(vec3(.047,.074,.075),vec3(.34,.42,.45),loom.x*.62);
          float alpha=links*(.54-.25*fade);
          float top=5.7-p.y;
          float edge=min(top,abs(p.y-1.69));
          float bevel=1.-smoothstep(.032,.064,edge);
          float dash=1.-smoothstep(.13,.16,abs(fract(p.x/2.65)-.5));
          float running=1.-smoothstep(.05,.19,abs(fract(p.x*.15-clock*.34)-.5));
          float light=clamp(dash+warning*(.51+running),0.,1.);
          vec3 border=mix(vec3(.031,.049,.057),vec3(.92,.133,.029),light);
          paint=mix(paint,border,bevel);
          alpha=max(alpha,bevel*mix(.83,.26,fade));
          gl_FragColor=vec4(paint,alpha*cut);
        }`
    })
    const net=new T.Mesh(g,material);net.position.z=1;group.add(net)
    const mast=new T.Group()
    mast.position.set(half,0,1);group.add(mast)
    const pole=new T.Mesh(postGeometry,steel)
    pole.scale.y=5.94;pole.position.y=1.37;mast.add(pole)
    for(const h of [.13,.31,3.77,4.04]){
      const ring=new T.Mesh(collar,h===4.04?cover:brass)
      ring.position.y=h;mast.add(ring)
    }
    panels.push(net);posts.push(mast)
  }
  let last=0
  const count=segments*8,raw=new Float32Array(count),base=new Float32Array(count)
  function update(r,eye,t,elapsed){
    if(!fence.visible)return
    radius.value=r;clock.value=still.matches?0:t
    warning.value=T.MathUtils.smoothstep(elapsed,delay-3,delay)
    for(let i=0;i<8;i++){
      const d=eye.dot(normals[i])-r
      panels[i].material.uniforms.cut.value=1-.95*T.MathUtils.smoothstep(d,-.56,.04)
      posts[i].visible=d<-.13&&eye.dot(normals[(i+1)%8])<r-.13
    }
    if(r===last)return
    last=r
    fence.scale.set(r,1,r)
    for(let i=0;i<8;i++){
      const n=normals[i]
      for(let j=0;j<segments;j++){
        const u=half*(2*j/segments-1)
        const x=r*(n.x+n.z*u),z=r*(n.z-n.x*u)
        raw[i*segments+j]=Math.max(0,height(x,z))
      }
    }
    // Share the top and bottom corners across adjacent panels and ease
    // short changes in the ground so the mesh doesn't saw through rocks.
    for(let k=0;k<count;k++){
      base[k]=.5*raw[k]+.25*(raw[(k+1)%count]+raw[(k+count-1)%count])
    }
    for(let i=0;i<8;i++){
      const g=panels[i].geometry,p=g.attributes.position
      for(let j=0;j<=segments;j++){
        const floor=base[(i*segments+j)%count]
        p.setY(j,floor+4.1);p.setY(j+segments+1,floor-1.6)
      }
      p.needsUpdate=true;g.computeBoundingSphere()
      posts[i].position.y=base[((i+1)*segments)%count]
      posts[i].scale.set(1/r,1,1/r)
    }
  }
  return {fence,update}
}
