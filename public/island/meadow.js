import * as T from 'three'
import {land,earth} from './field.js'
import {clearings} from './clearings.js'
import {promenade,reserved} from './southern.js'
import {road} from './west.js'
import {onRoad} from './roads.js'
import {inLake,summitZ} from './highlands.js'
import {poolInset} from './pools.js'

// Tufts, daisies and clover grown with WeedsJS (MIT, see SOURCES.md) and
// baked into meadow.json. Planting, wind and footfalls run here because
// the island uses the classic WebGL renderer.
const smooth=T.MathUtils.smoothstep
const cell=.5,span=80

// Where the ground of a fight is greened: x, z, radius, amount.
export const turf={value:new T.Vector4()}
export function meadow(scene,low,world){
  const group=new T.Group()
  group.visible=false
  scene.add(group)
  // A square of ground samples that wraps around the camera. Walking
  // half a metre only replaces the row that has just come into range.
  const field=new Float32Array(span*span*4)
  const map=new T.DataTexture(field,span,span,T.RGBAFormat,T.FloatType)
  map.minFilter=map.magFilter=T.NearestFilter
  map.needsUpdate=true
  const columns=new Map()
  function index(blocks){
    for(const b of blocks){
      if(b.w>90||b.d>90)continue
      for(let i=Math.floor((b.x-b.w-.4)/8);i<=Math.floor((b.x+b.w+.4)/8);i++)
        for(let j=Math.floor((b.z-b.d-.4)/8);j<=Math.floor((b.z+b.d+.4)/8);j++){
          const key=i*4096+j
          if(!columns.has(key))columns.set(key,[])
          columns.get(key).push(b)
        }
    }
  }
  const covered=(x,z)=>columns.get(Math.floor(x/8)*4096+Math.floor(z/8))
    ?.some(b=>Math.abs(x-b.x)<b.w+.22&&Math.abs(z-b.z)<b.d+.22)
  // The ground of a fight: thick grass, or none through a laid floor.
  const plot={x:0,z:0,r:0,amount:0}
  function density(x,z,y){
    const inside=plot.r?1-smooth(Math.hypot(x-plot.x,z-plot.z),plot.r,plot.r+(plot.amount?3:.01)):0
    if(inside===1&&!plot.amount)return 0
    const r=Math.hypot(x,z)
    if(y<(inside===1?.3:.8)||y>205||poolInset(x,z)>-1.2||inLake(x,z))return 0
    if(Math.abs(y-earth(x,z))>.07||covered(x,z))return 0
    const slope=Math.max(Math.abs(land(x+.5,z)-y),Math.abs(land(x,z+.5)-y))*2
    let amount=1-smooth(slope,.42,.78)
    if(inside===1)return amount*plot.amount
    if(r<330){
      if(road(x,z)||promenade(x,z)||reserved(x,z))return 0
      amount*=smooth(world.trail(x,z),.86,1.42)*(1-smooth(r,212,262))*smooth(y,.8,1.12)
      amount*=smooth(Math.hypot(x-130,z+221),88,104)
      for(const [cx,cz] of clearings)amount*=.3+.7*smooth(Math.hypot(x-cx,z-cz),6,17)
      if(Math.abs(x+234)<30&&Math.abs(z+20)<31)amount*=.25
    }else{
      if(onRoad(x,z))return 0
      amount*=smooth(Math.hypot(x,z-summitZ),820,1020)*smooth(y,2.4,5)*.9
    }
    return amount+(plot.amount-amount)*inside*(plot.amount?1:0)
  }
  function sample(i,j){
    const x=i*cell,z=j*cell,k=4*(((j%span+span)%span)*span+(i%span+span)%span)
    const y=land(x,z)
    field[k]=y
    field[k+1]=Number.isFinite(y)?density(x,z,y):0
    field[k+2]=smooth(Math.sin(x*.071+1.7*Math.cos(z*.053))+.6*Math.sin(z*.19-x*.11),-.6,1.3)
    if(!Number.isFinite(y))field[k]=0
  }
  let col=Infinity,row=Infinity
  function follow(x,z){
    const i=Math.round(x/cell),j=Math.round(z/cell),half=span/2
    if(i===col&&j===row)return
    const jump=!Number.isFinite(col)||Math.abs(i-col)>=span||Math.abs(j-row)>=span
    for(let b=j-half;b<j+half;b++)for(let a=i-half;a<i+half;a++){
      if(!jump&&a>=col-half&&a<col+half&&b>=row-half&&b<row+half)continue
      sample(a,b)
    }
    col=i;row=j
    map.needsUpdate=true
  }
  const clock={value:0},eye={value:new T.Vector3()}
  const bodies={value:Array.from({length:8},()=>new T.Vector4(0,0,0,0))}
  function plant(shape,{step,count,inner=0,outer,size,share=1,salt=0,sway=1}){
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(shape.position,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(shape.normal,3))
    g.setAttribute('color',new T.Float32BufferAttribute(shape.color,3))
    g.setAttribute('thin',new T.Float32BufferAttribute(shape.transmission,1))
    g.setIndex(shape.index)
    const slots=new Float32Array(count*count*2)
    // Visit the lattice in a scattered order. Drawing only the first part
    // of the list then thins the whole field evenly on a slow device.
    const total=count*count
    let stride=Math.floor(total*.618)|1
    const gcd=(a,b)=>b?gcd(b,a%b):a
    while(gcd(stride,total)>1)stride+=2
    for(let i=0,n=0;i<total;i++,n=(n+stride)%total){slots[2*i]=n%count;slots[2*i+1]=Math.floor(n/count)}
    g.setAttribute('slot',new T.InstancedBufferAttribute(slots,2))
    g.instanceCount=count*count
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86})
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{field:{value:map},windTime:clock,lens:eye,bodies})
      s.vertexShader=`
        attribute vec2 slot;
        attribute float thin;
        uniform sampler2D field;
        uniform float windTime;
        uniform vec3 lens;
        uniform vec4 bodies[8];
        varying float glow,rootShade;
        vec4 ground(ivec2 p){
          ivec2 q=((p%${span})+${span})%${span};
          return texelFetch(field,q,0);
        }
        vec3 hash3(vec2 p){
          vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
          q+=dot(q,q.yxz+33.33);
          return fract((q.xxy+q.yzz)*q.zyx);
        }
      `+s.vertexShader.replace('#include <beginnormal_vertex>',`
        // Snap the lattice to the camera so a tuft keeps its root, its
        // turn and its height for as long as it stays in range.
        vec2 base=floor(lens.xz/${step.toFixed(3)});
        vec2 site=base+mod(slot-base,${count.toFixed(1)})-${(count/2).toFixed(1)};
        vec3 seed=hash3(site+${salt.toFixed(1)});
        vec2 root=(site+.5+.86*(seed.xy-.5))*${step.toFixed(3)};
        vec2 f=root/${cell.toFixed(2)};
        ivec2 at=ivec2(floor(f));
        vec2 w=f-floor(f);
        vec4 soil=mix(mix(ground(at),ground(at+ivec2(1,0)),w.x),
          mix(ground(at+ivec2(0,1)),ground(at+ivec2(1,1)),w.x),w.y);
        float away=distance(root,lens.xz);
        float keep=smoothstep(seed.z*.82,seed.z*.82+.16,soil.y*${share.toFixed(3)});
        keep*=1.-smoothstep(${(outer*.72).toFixed(2)},${outer.toFixed(2)},away+2.*seed.x);
        ${inner?`keep*=smoothstep(${(inner-1.2).toFixed(2)},${inner.toFixed(2)},away);`:''}
        // Blades right against the lens would cover the fighters.
        keep*=smoothstep(.55,1.5,away);
        float turn=6.283*fract(seed.x*7.31+seed.y);
        mat2 yaw=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
        float tall=${size.toFixed(3)}*(.62+.76*fract(seed.y*5.7+seed.z))*(1.-.22*soil.z)*(1.-.45*smoothstep(${(outer*.45).toFixed(2)},${outer.toFixed(2)},away));
        vec3 blade=position*vec3(1.12,1.,1.12);
        blade.xz=yaw*blade.xz;
        blade*=tall;
        float rise=max(0.,position.y);
        float bend=rise*rise*2.6*tall;
        float gust=sin(windTime*1.6+dot(root,vec2(.31,.23)))+.45*sin(windTime*3.7+dot(root,vec2(-.7,.9))+seed.x*3.);
        vec2 push=vec2(.52,.3)*bend*(.5+.62*gust)*${sway.toFixed(2)};
        float press=0.;
        for(int i=0;i<8;i++){
          vec4 body=bodies[i];
          vec2 gap=root-body.xy;
          float d=length(gap);
          float hold=(1.-smoothstep(body.z*.35,body.z,d))*step(.001,body.z)*(1.-smoothstep(.4,1.3,abs(soil.x-body.w)));
          push+=normalize(gap+vec2(.0001))*hold*rise*tall*1.15;
          press=max(press,hold);
        }
        blade.xz+=push;
        blade.y*=1.-.72*press;
        vec3 planted=vec3(root.x,soil.x-.012,root.y)+blade*step(.02,keep)*mix(.55,1.,keep);
        glow=thin*smoothstep(0.,.35,position.y);
        rootShade=mix(.42,1.,smoothstep(0.,.24,position.y));
        vec3 leafNormal=normal;
        leafNormal.xz=yaw*leafNormal.xz;
        // Share most of the ground's lighting, like the lawn below.
        vec3 objectNormal=normalize(mix(vec3(0.,1.,0.),leafNormal*(leafNormal.y<0.?-1.:1.),.36));
      `).replace('#include <begin_vertex>',`vec3 transformed=planted;
        // Straw patches follow the same field as the density.
        vColor.rgb*=mix(vec3(1.),vec3(1.75,1.12,.7),soil.z*.75)*(.82+.36*fract(seed.z*9.1));
      `)
      s.fragmentShader='varying float glow,rootShade;\n'+s.fragmentShader
        // Both faces use the soft ground normal set in the vertex stage.
        .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
        .replace('#include <opaque_fragment>',`
          vec3 sun=mat3(viewMatrix)*normalize(vec3(-.52,.87,-.44));
          float against=pow(max(0.,dot(-normalize(vViewPosition),sun)),2.);
          outgoingLight*=rootShade;
          outgoingLight+=diffuseColor.rgb*vec3(1.1,1.,.42)*glow*against*.9*rootShade;
          #include <opaque_fragment>
        `)
    }
    mat.customProgramCacheKey=()=>'meadow-'+[step,count,inner,outer,size,share,salt].join()
    const mesh=new T.Mesh(g,mat)
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.userData.total=total
    group.add(mesh)
    return mesh
  }
  let ready=false,share=1,pace=16,since=0,before=0
  function balance(){
    const now=performance.now(),frame=now-before
    before=now
    if(frame>250)return
    pace+=(frame-pace)*.04
    if(now-since<2500)return
    const next=pace>30?Math.max(.4,share*.8):pace<17.5?Math.min(1,share*1.2):share
    if(next===share)return
    share=next;since=now
    for(const mesh of group.children)mesh.geometry.instanceCount=Math.ceil(mesh.userData.total*share)
  }
  const load=fetch('/island/meadow.json').then(r=>{
    if(!r.ok)throw Error('meadow '+r.status)
    return r.json()
  }).then(shapes=>{
    if(low){
      plant(shapes.far,{step:.19,count:90,outer:8.4,size:.6})
      plant(shapes.daisy,{step:1.3,count:12,outer:7.6,size:.42,share:.2,salt:31,sway:.5})
    }else{
      plant(shapes.tuft,{step:.152,count:80,outer:6,size:.6})
      plant(shapes.far,{step:.21,count:168,inner:4.6,outer:17.4,size:.68})
      plant(shapes.daisy,{step:.92,count:36,outer:16,size:.44,share:.3,salt:31,sway:.5})
      plant(shapes.clover,{step:.8,count:34,outer:13,size:.5,share:.34,salt:77,sway:.4})
    }
    index(world.blocks)
    ready=true
  }).catch(error=>console.warn('Meadow unavailable',error))
  return {
    load,
    // How thickly the grass stands at a spot, 0 to 1.
    thickness(x,z){const y=land(x,z);return Number.isFinite(y)?density(x,z,y):0},
    tend(x,z,r,amount=0){
      if(r===plot.r&&amount===plot.amount&&(!r||Math.hypot(x-plot.x,z-plot.z)<.01))return
      Object.assign(plot,{x,z,r,amount})
      turf.value.set(x,z,r,r?amount:0)
      col=row=Infinity
    },
    update(p,time,fighters,map){
      group.visible=ready&&!map&&p.y<260
      if(!group.visible)return
      balance()
      follow(p.x,p.z)
      clock.value=time
      eye.value.copy(p)
      let i=0
      for(const f of fighters){
        if(i===8)break
        if(!f.root.visible)continue
        const flat=f.fall>0||f.down!=null
        bodies.value[i++].set(f.p.x,f.p.z,flat?1.25:.62,f.p.y)
      }
      for(;i<8;i++)bodies.value[i].z=0
    }
  }
}
