import * as T from 'three'

// Torn turf, sand or grit thrown up when a body or a hard step digs in. Each
// piece flies on its own arc, lies where it lands and shrinks away.
const soils={
  turf:{blade:[.2,.34,.055],clod:[.11,.072,.038],share:.62},
  sand:{blade:[.62,.5,.33],clod:[.5,.39,.25],share:.12},
  ash:{blade:[.1,.09,.085],clod:[.065,.058,.055],share:.1},
  // Hard floors only give up a little grit.
  grit:{blade:[.2,.185,.165],clod:[.16,.145,.125],share:0,bulk:.5},
  // Splinters off a broken board.
  wood:{blade:[.74,.47,.21],clod:[.5,.3,.13],share:.7,long:1.5}
}
export function torn(scene,low){
  const count=low?34:84,last=1.5
  // Lumps of earth, and flat chips for wood.
  const shapes=[new T.OctahedronGeometry(1,0),new T.BoxGeometry(2.4,.5,1.3).toNonIndexed()].map(shape=>{
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',shape.getAttribute('position'))
    g.setAttribute('normal',shape.getAttribute('normal'))
    return g
  })
  const seeds=[]
  for(let i=0;i<count;i++)seeds.push((i*2.39996)%(2*Math.PI),(i*.618034)%1,(i*.754878)%1,(i*.569840)%1)
  for(const g of shapes)g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seeds),4))
  const pools=[0,0,0,1,1].map(n=>{
    const mesh=new T.Mesh(shapes[n].clone(),new T.ShaderMaterial({
      uniforms:{age:{value:9},force:{value:1},push:{value:new T.Vector2()},rise:{value:0},stretch:{value:1},turn:{value:0},share:{value:.5},bulk:{value:1},
        blade:{value:new T.Color()},clod:{value:new T.Color()}},
      vertexShader:`attribute vec4 seed;
        uniform float age,force,turn,share,bulk,rise,stretch;
        uniform vec2 push;
        uniform vec3 blade,clod;
        varying vec3 tone;
        vec3 spin(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}
        void main(){
          float leaf=step(seed.w,share),angle=seed.x+turn;
          vec2 out2=vec2(sin(angle),cos(angle))*(.5+2.3*seed.y)*force+push*(.35+.65*seed.z);
          float up=(1.1+3.1*seed.z*(1.2-.5*seed.y))*sqrt(force);
          // Blades catch the air and drift down, clods drop like stones.
          float pull=mix(9.8,5.2,leaf),drag=mix(.5,2.6,leaf);
          float t=min(age,(up+sqrt(up*up+2.*pull*rise))/pull);
          vec3 at=vec3(out2.x,0.,out2.y)*(1.-exp(-drag*t))/drag;
          at.y=.02+rise+up*t-.5*pull*t*t;
          vec3 size=mix(vec3(.017,.012,.015)*bulk*(.6+1.5*fract(seed.w*7.3)),
            vec3(.0045,.05,.0016)*stretch*(.7+.9*fract(seed.w*5.1)),leaf);
          size*=smoothstep(0.,.03,age)*(1.-smoothstep(${(last-.4).toFixed(2)},${last.toFixed(2)},age));
          vec3 axis=normalize(vec3(sin(seed.x*3.1),.4*cos(seed.x*5.3),cos(seed.x*2.3)));
          float roll=seed.x*4.+(9.+17.*seed.y)*t;
          vec3 n=normalize(spin(normal/max(size,vec3(.0001)),axis,roll));
          float sun=max(0.,dot(n,normalize(vec3(.58,.62,-.5))));
          tone=mix(clod,blade,leaf)*(.5+.75*sun+.18*n.y)*(.75+.5*fract(seed.w*3.7));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(at+spin(position*size,axis,roll),1.);
        }`,
      fragmentShader:`varying vec3 tone;
        void main(){gl_FragColor=vec4(tone,1.);}`
    }))
    mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=6
    scene.add(mesh)
    return mesh
  })
  let next=0,nextChips=0
  return {
    // It can also start above the ground.
    burst(p,force,kind,travel,above=0){
      const mesh=kind==='wood'?pools[3+nextChips++%2]:pools[next++%3],u=mesh.material.uniforms,soil=soils[kind]??soils.grit
      mesh.position.copy(p);mesh.visible=true
      const bulk=soil.bulk??1
      mesh.geometry.instanceCount=Math.round(count*bulk*Math.min(1,.25+.75*force))
      u.rise.value=above;u.stretch.value=soil.long??1
      u.age.value=0;u.force.value=Math.min(1.15,.45+.6*force);u.turn.value=Math.random()*6.3;u.share.value=soil.share;u.bulk.value=bulk
      u.push.value.set(travel?.x??0,travel?.z??0).clampLength(0,1.6)
      u.blade.value.setRGB(...soil.blade);u.clod.value.setRGB(...soil.clod)
    },
    warm(){for(const mesh of pools)mesh.visible=true},
    clear(){for(const mesh of pools)mesh.visible=false},
    update(dt){
      for(const mesh of pools)if(mesh.visible){
        const age=mesh.material.uniforms.age
        age.value+=dt
        mesh.visible=age.value<last
      }
    }
  }
}
