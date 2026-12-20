import * as T from 'three'
import {mountainAir} from './highlands.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,PI,hypot,abs}=Math
const banks=[]
export function reefHeight(x,z){
  let floor=-Infinity
  for(const sample of banks)floor=Math.max(floor,sample(x/6.5,z/6.5))
  return floor
}

// Separate rock shelves beyond the cage. The camera can move almost
// 100 metres across the island, so these need real parallax.
export function headlands(scene,low,sun,stone){
  const stacks=[
    [-78,37,11,8,6,.3],[-91,15,19,12,19,.6],[-74,6,6,4,9,.35],
    [-47,92,26,13,17,-.16],[9,101,14,9,11,.48],[36,87,9,7,6,-.38],
    [89,46,22,14,22,.69],[73,58,6,5,9,.3],[91,-31,14,8,12,.36],
    [23,-106,34,16,15,-.24],[-63,-87,28,10,11,.57],[-98,-39,17,12,17,-.7]
  ]
  // The channels between the two inner banks stay open. Each broken
  // ridge has a low apron toward the beach and a higher seaward tooth.
  const outerCount=stacks.length
  const benches=[]
  stacks.push(
    [-59.1,-5.7,3.8,2.1,5.9,.61,'bench'],[-56.4,-3.45,1.36,.98,2.31,.84],
    [-59.7,6.8,2.76,1.54,3.94,-.7,'spire'],[-58.16,4.87,1.12,.72,1.53,-.89],
    [58.3,-13.7,3.31,1.87,5.03,.82,'spire'],[56.53,-16.3,1.51,.91,2.62,.65],
    [57.2,17.4,3.82,1.42,3.56,-.44,'bench'],[54.2,18.19,1.44,.81,1.96,-.64]
  )
  const maskSize=low?256:512
  // Red stores shoal height. Reserve green for the distance from the
  // actual triangulated waterline, including the small inlet stacks.
  // Blue preserves the full relief above the surf. The red shoal
  // channel saturates only 7.44 metres above the waterline.
  const mask=new Uint8Array(maskSize*maskSize*4)
  const shores=[]
  const clamp=x=>T.MathUtils.clamp(x,0,1)
  const smooth=T.MathUtils.smoothstep
  const colour=new T.Color()
  const wornStone=new T.Color(.32,.259,.175)
  const material=new T.ShaderMaterial({
    uniforms:{stone:{value:stone},sun:{value:sun}},
    vertexShader:`attribute vec3 tint;
      varying vec3 site,norm,albedo;
      void main(){
        site=position*vec3(6.5,3.,6.5);
        norm=normalize(normal/vec3(6.5,3.,6.5));albedo=tint;
        gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
      }`,
    fragmentShader:`uniform sampler2D stone;
      uniform vec3 sun;
      varying vec3 site,norm,albedo;
      void main(){
        // Keep broad slopes continuous but let broken strata catch
        // sunlight on their own faces, especially above the tree line.
        vec3 face=cross(dFdx(site),dFdy(site));
        face*=inversesqrt(max(1.e-16,dot(face,face)));
        if(dot(face,norm)<0.)face=-face;
        vec3 n=normalize(mix(norm,face,.54*(1.-smoothstep(.66,.97,norm.y))));
        // Wrap the beds around vertical faces and across the tops.
        vec3 w=pow(abs(n),vec3(4.));
        w/=max(.001,w.x+w.y+w.z);
        float bed=site.y+.095*site.x+.24*sin(.37*site.z);
        vec3 strata=w.x*texture2D(stone,vec2(site.z,bed)*.155).rgb
                   +w.y*texture2D(stone,site.xz*.14).rgb
                   +w.z*texture2D(stone,vec2(site.x,bed)*.155).rgb;
        float ripple=bed*1.7+strata.g*2.;
        float seam=(1.-smoothstep(.02,.16,abs(sin(ripple))))*(1.-smoothstep(.4,2.,fwidth(ripple)));
        float mottling=(.56+2.35*strata.g)*(1.-.29*seam*(1.-w.y));
        vec3 light=vec3(.45,.59,.64)*(.58+.42*n.y)+vec3(1.12,1.,.79)*max(0.,dot(n,sun));
        // Broad outcrops follow the rock texture rather than a repeating
        // height interval. Narrow runoff stains cross the bedding planes.
        vec2 fault=texture2D(stone,site.xz*.012+site.y*vec2(.004,-.007)).rg;
        vec2 flow=site.xz*.046+fault*.24+site.y*vec2(.002,.003);
        float stain=texture2D(stone,flow).g;
        float exposure=smoothstep(.055,.37,.59*fault.r+.41*stain);
        float cliff=1.-smoothstep(.55,.91,n.y+.16*(strata.r-.24)+.23*(fault.g-.18));
        vec3 rock=mix(vec3(.168,.134,.103),vec3(.299,.244,.191),exposure);
        vec3 c=mix(albedo,rock,cliff*.87)*light*mottling;
        float dry=smoothstep(.15,1.3,site.y+.46*strata.g);
        gl_FragColor=vec4(c*mix(.52,1.,dry),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 hillside=site;
        float airLift=6.;
        ${mountainAir}
      }`
  })
  stacks.forEach(([x,z,rx,rz,h,angle,form],i)=>{
    const ca=cos(angle),sa=sin(angle)
    const inner=i>=outerCount
    const res=form==='bench'?(low?52:80):form?(low?36:64):inner?(low?20:36):(low?32:56)
    // Swing around the detached stack on the landward side. Work in
    // metres across the trail so the narrower eastern shelf still
    // carries two fighters. Reserve the same corridor for tree roots.
    const sign=Math.sign(x)
    function trail(run,v){
      const bend=sign*(.39+.074*sin(5*run+i))*(1-smooth(run,-.57,.32))
      const width=1.84+.52*cos(7*run+i)**2+.64*(1-smooth(run,-.91,-.6))
      return (1-smooth(abs(v-bend)*rz*6.5,width,width+2.85))*
        smooth(run,-1.32,-1.12)*(1-smooth(run,.34,.54))
    }
    if(form==='bench'){
      const offset=.36*rx*sign
      benches.push([(x+offset*ca)*6.5,(z+offset*sa)*6.5,(px,pz)=>{
        const dx=px/6.5-x,dz=pz/6.5-z
        return trail(sign*(dx*ca+dz*sa)/rx,(dz*ca-dx*sa)/rz)>.73
      }])
    }
    function level(u,v){
      const rough=.078*sin(7*u+i)*cos(8*v+2*u)+.048*sin(16*v+5*u+i)+.037*cos(21*u-13*v)
      if(inner){
        // Shear the bedding in the direction of the ridge. A tidal
        // cleft separates the blocks but stops at a common low shelf.
        const run=u*Math.sign(x),across=v+.13*sin(4*run+i)
        const edge=hypot(run,across)+rough
        const foot=1-smooth(edge,.69,1.09)
        const crest=1-smooth(edge,.39,.79)
        const split=abs(run+.31*across+.064*sin(7*across)-.07*cos(i))
        const notch=1-smooth(split,.035,.23)
        const lid=.69+.23*run+.13*sin(4*across+i)+.56*rough
        const bed=crest*lid*(1-.79*notch)
        const layer=bed*5+.43*run-.18*across
        const phase=layer-Math.floor(layer)
        const step=.084*crest*(smooth(phase,.32,.61)-phase)
        const base=-1.23+foot*1.52+h*(bed+step+.046*foot*sin(19*run+4*across))
        if(!form||form!=='bench'&&edge>.93)return base
        // Keep the tidal apron and channel width. The high seaward
        // slab survives on one bank, leaving a broken fin opposite.
        const inland=(1-smooth(edge,.69,.93))*smooth(base,.08,.51)
        if(form==='bench'){
          const rim=hypot((run-.36)*1.84,v)+.31*rough
          const bench=h*(.89+.047*run-.064*v+.053*rough)
          const slab=T.MathUtils.lerp(base,bench,inland*(1-smooth(rim,.36,.67)))
          // Start beneath swimming depth and round over onto the pine
          // shelf. Shallow ribs across the grade follow the tilted beds.
          const climb=smooth(run,-1.13,.34)
          const rib=.039*sin(36*run+4*v+i)+.078*rough
          const ramp=T.MathUtils.lerp(-.69,bench,climb)+rib*sin(PI*climb)
          return T.MathUtils.lerp(slab,ramp,trail(run,v))
        }
        // Intersect two tilted faults to make a short broad shoulder
        // and a higher, narrower tooth. Offset the ledges on each side.
        const fault=run+.26*v+.024*sin(v*13+i)
        const face=v-.28*run+rough*.52
        const blade=1-smooth(Math.max(abs(fault-.29)*1.38,abs(face+.16)),.123,.43)
        const spur=1-smooth(Math.max(abs(fault+.19)*1.11,abs(face-.19)),.076,.37)
        const top=Math.max(blade*(1.94+.34*face+.22*rough),spur*(1.22-.39*face))
        const splitFace=top*4.2+.63*face
        const lip=splitFace-Math.floor(splitFace)
        const broken=top+.117*(smooth(lip,.37,.59)-lip)*smooth(top,0,.54)
        return base+inland*Math.max(0,h*broken-base)*smooth(top,0,.24)
      }
      const r=hypot(u+.14*sin(v*4+i),v+.09*sin(u*6))+rough
      const spine=.79+.19*sin(u*4+i)+.12*cos(5*v+i*.74)+rough
      const shelf=1-smooth(r,.48,1.01)
      const top=i===0?1-.32*smooth(r,.12,.54):spine
      // Carve gullies across the crest and step the exposed flanks.
      // Keep the lighthouse foundation and the tidal contour intact.
      const base=h*top*shelf-1.23+.21*sin(18*u+13*v)*smooth(r,.17,.42)
      if(i===0||base<=.65)return base
      const fold=sin(u*9+v*3+i+.55*sin(v*7+i))
      const cut=1-smooth(Math.abs(fold),.06,.66)
      const spur=sin(v*11-u*5+i)*cos(8*u+i)
      const flank=smooth(base,.65,3.8)
      const relief=Math.min(h,2.1*(base-.65))*flank
      const worn=base+relief*(.091*spur-.193*cut*(.7+.3*cos(v*5)))
      const bed=worn*.53+.37*u+.18*sin(6*v+i)
      const layer=bed-Math.floor(bed)
      return worn+flank*.91*(smooth(layer,.32,.72)-layer)
    }
    const g=new T.PlaneGeometry(2.84,2.84,res,res)
    const p=g.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=-p.getY(j)
      p.setXYZ(j,x+rx*u*ca-rz*v*sa,level(u,v),z+rx*u*sa+rz*v*ca)
    }
    g.computeVertexNormals()
    // The old distant silhouettes are now reachable across the sound.
    // Undo the island rotation and sample the displaced mesh triangle.
    const halfX=1.42*(abs(ca)*rx+abs(sa)*rz),halfZ=1.42*(abs(sa)*rx+abs(ca)*rz)
    banks.push((px,pz)=>{
      if(abs(px-x)>halfX||abs(pz-z)>halfZ)return -Infinity
      const u=((px-x)*ca+(pz-z)*sa)/rx
      const v=(-(px-x)*sa+(pz-z)*ca)/rz
      const a=(u/2.84+.5)*res,b=(v/2.84+.5)*res
      if(a<0||b<0||a>=res||b>=res)return -Infinity
      const i=Math.floor(a),j=Math.floor(b),k=i+j*(res+1)
      const s=a-i,t=b-j
      return 3*(s+t<=1?p.getY(k)*(1-s-t)+p.getY(k+1)*s+p.getY(k+res+1)*t:
        p.getY(k+res+2)*(s+t-1)+p.getY(k+1)*(1-t)+p.getY(k+res+1)*(1-s))
    })
    const colors=new Float32Array(p.count*3)
    for(let j=0;j<p.count;j++){
      const y=p.getY(j),ny=g.attributes.normal.getY(j)
      const slope=ny/hypot(ny,3/6.5*Math.sqrt(Math.max(0,1-ny*ny)))
      const variation=sin(p.getX(j)*2.3)*cos(p.getZ(j)*3.7)
      const grass=smooth(slope+.08*variation,.71,.958)*smooth(y,.55,2.4)
      colour.setRGB(.226,.181,.135).lerp(new T.Color(.083,.136,.045),grass)
      if(form==='bench'){
        const dx=p.getX(j)-x,dz=p.getZ(j)-z
        const wear=trail(sign*(dx*ca+dz*sa)/rx,(dz*ca-dx*sa)/rz)
        colour.lerp(wornStone,wear*smooth(y,-.12,.66)*(.65+.2*variation))
      }
      colour.multiplyScalar((.78+.22*variation)*(.46+.54*smooth(y,0,1.65)))
      colour.toArray(colors,j*3)
    }
    g.setAttribute('tint',new T.BufferAttribute(colors,3))
    // The shader scales survey coordinates directly. Give the camera
    // the same world-space bounds so a reef cannot vanish during a turn.
    g.computeBoundingBox()
    const metres=new T.Vector3(6.5,3,6.5)
    g.boundingBox.min.multiply(metres)
    g.boundingBox.max.multiply(metres)
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere())
    const ridge=new T.Mesh(g,material)
    shores.push(g)
    ridge.name=(inner?'Inlet reef ':'Outer reef ')+i;scene.add(ridge)
    const extent=Math.ceil(Math.max(rx,rz)*1.49)
    const scale=maskSize/288
    for(let row=Math.max(0,Math.floor((z+144-extent)*scale));row<Math.min(maskSize,(z+144+extent)*scale);row++){
      for(let col=Math.max(0,Math.floor((x+144-extent)*scale));col<Math.min(maskSize,(x+144+extent)*scale);col++){
        const dx=(col+.5)/scale-144-x,dz=(row+.5)/scale-144-z
        const y=level((dx*ca+dz*sa)/rx,(dz*ca-dx*sa)/rz)
        const at=4*(row*maskSize+col)
        mask[at]=Math.max(mask[at],Math.round(255*clamp((y+1.52)/4)))
        mask[at+2]=Math.max(mask[at+2],Math.round(255*clamp(y/32)))
      }
    }
  })
  const shoal=new T.DataTexture(mask,maskSize,maskSize,T.RGBAFormat)
  shoal.magFilter=shoal.minFilter=T.LinearFilter;shoal.needsUpdate=true
  const pieces=[]
  function cast(g,c,x,y,z){
    g.translate(x,y,z)
    const tint=new Float32Array(g.attributes.position.count*3)
    colour.setHex(c)
    for(let j=0;j<tint.length;j+=3)colour.toArray(tint,j)
    g.setAttribute('color',new T.BufferAttribute(tint,3))
    pieces.push(g)
  }
  const iron=0x253438
  for(let j=0;j<5;j++)cast(new T.CylinderGeometry(1.44-j*.115,1.555-j*.115,1.93,20),j%2?0xab3525:0xe7ddbd,0,1+j*1.93,0)
  cast(new T.CylinderGeometry(1.73,1.12,.57,20),iron,0,9.91,0)
  cast(new T.CylinderGeometry(.89,.89,1.46,16),0x648b91,0,10.95,0)
  cast(new T.ConeGeometry(1.28,1.03,16),iron,0,12.16,0)
  for(let j=0;j<12;j++){
    const a=j*PI/6
    cast(new T.CylinderGeometry(.048,.048,1.03,6),iron,sin(a)*1.62,10.69,cos(a)*1.62)
    cast(new T.CylinderGeometry(.057,.057,1.53,6),iron,sin(a)*.9,10.94,cos(a)*.9)
  }
  cast(new T.TorusGeometry(1.62,.064,6,24).rotateX(PI/2),iron,0,11.19,0)
  cast(new T.BoxGeometry(2.85,2.71,2.46),0xc1b197,1.97,1.04,0)
  cast(new T.BoxGeometry(3.14,.29,2.8),iron,1.97,2.5,0)
  const tower=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,fog:false}))
  tower.position.set(-507,12.99,240.5);scene.add(tower)
  const lamp=new T.Mesh(new T.SphereGeometry(.46,10,8),new T.MeshBasicMaterial({color:0xffd793,fog:false}))
  lamp.position.set(-506.15,23.98,240.5);scene.add(lamp)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  return {shoal,shores,benches,update(t){
    lamp.material.color.setHex(0xffd793).multiplyScalar(still.matches?1.3:1+6*Math.pow(.5+.5*cos(t*1.46),12))
  }}
}
