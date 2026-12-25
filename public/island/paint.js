import * as T from 'three'

// A signature move paints the air in its fighter's own colour: a splash
// thrown out behind the point of contact, and the noise the brush strokes
// behind a glove or boot share with it. Solid paint with hard edges, so the
// lens keeps it as sharp and as lit as the bodies in front of it.
export const grain=`float speck(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453);}
float grain(vec2 p){
  vec2 i=floor(p),f=p-i;f*=f*(3.-2.*f);
  return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y);
}`
const life=.62
export function splashes(scene){
  const flat=new T.PlaneGeometry(2,2)
  const pool=[0,1,2].map(()=>{
    const mesh=new T.Mesh(flat,new T.ShaderMaterial({
      uniforms:{age:{value:9},size:{value:1},seed:{value:0},along:{value:new T.Vector2(1,0)},hue:{value:new T.Color()}},
      side:T.DoubleSide,
      vertexShader:`uniform float size;
        varying vec2 at;
        void main(){
          at=position.xy*1.4;
          vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
          // Behind the pair, so nobody disappears in the paint.
          eye.xyz*=1.+.42/max(.4,-eye.z);
          eye.xy+=at*size;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`uniform float age,seed;
        uniform vec2 along;
        uniform vec3 hue;
        varying vec2 at;
        ${grain}
        void main(){
          vec2 q=vec2(dot(at,along),dot(at,vec2(-along.y,along.x)));
          // Bend the strokes so they run like liquid, not like a drawn star.
          float r=length(q);
          q+=r*(.7*vec2(grain(q*2.3+seed),grain(q*2.3-seed))-.35+.22*vec2(grain(q*6.5+seed),grain(q*6.5-seed))-.11);
          // Longer on the far side of the blow, short behind the glove.
          q.x*=q.x>0.?.68:1.25;
          r=length(q);
          vec2 way=q/max(r,.0001);
          float forward=max(0.,way.x),open=1.-exp(-17.*age);
          float lobe=grain(way*1.3+seed),spike=grain(way*4.1+seed*1.7);
          float reach=(.23+.24*lobe+.75*spike*spike*spike)*(.8+.35*forward)*open;
          float fibre=.6*grain(way*3.4+q*6.+seed)+.4*grain(way*8.+q*15.-seed);
          fibre=mix(grain(q*11.+seed),fibre,smoothstep(.02,.2,r));
          bool wet=r<reach*(.8+.36*fibre);
          // Drops fly on past the edge, stretched along their way out.
          float turn=(atan(q.y,q.x)*.1591549+.5)*23.,slot=floor(turn);
          float pick=speck(vec2(slot,seed)),far=speck(vec2(seed,slot+7.));
          float centre=(.4+.52*far)*(.85+.3*forward)*(1.-exp(-9.*age));
          vec2 drop=vec2((r-centre)*.42,(fract(turn)-.3-.4*far)*r*.273);
          bool flung=pick>.42&&length(drop)<.006+.022*pick*far;
          if(!wet&&!flung)discard;
          // It thins out from the middle until only a few strokes are left.
          float gone=smoothstep(.24,${life.toFixed(2)},age);
          if(grain(q*vec2(5.,9.)+seed)*.62+.38*fibre<gone*1.12-.3*gone*r)discard;
          // Thick paint: deep and rich in the folds, lit along the ridges.
          vec3 tone=.92*pow(hue,vec3(mix(2.1,.8,smoothstep(.2,.75,fibre))));
          float heart=(1.-smoothstep(.05,.8,r/max(reach,.01)))*(1.-smoothstep(.05,.26,age));
          tone=mix(tone,vec3(1.7,1.6,1.45),heart*smoothstep(.2,.6,fibre)*.85);
          gl_FragColor=vec4(tone,1.);
        }`
    }))
    mesh.frustumCulled=false;mesh.visible=false
    scene.add(mesh)
    return mesh
  })
  const from=new T.Vector3(),to=new T.Vector3()
  let next=0
  return {
    // The splash leans the way the blow travels across the picture.
    burst(point,way,hue,size,cam){
      const mesh=pool[next++%pool.length],u=mesh.material.uniforms
      from.copy(point).project(cam);to.copy(point).addScaledVector(way,.3).project(cam)
      u.along.value.set((to.x-from.x)*cam.aspect,to.y-from.y)
      if(u.along.value.lengthSq()<1e-5)u.along.value.set(1,0)
      u.along.value.normalize()
      u.age.value=0;u.size.value=size;u.seed.value=Math.random()*40;u.hue.value.copy(hue)
      mesh.position.copy(point);mesh.visible=true
    },
    clear(){for(const mesh of pool)mesh.visible=false},
    // Thrown out at full speed, then it hangs with a frozen hit.
    update(dt,frame){
      for(const mesh of pool)if(mesh.visible){
        const {age}=mesh.material.uniforms
        age.value+=age.value<.14?Math.max(dt,Math.min(frame,.04)):dt
        mesh.visible=age.value<life
      }
    }
  }
}
