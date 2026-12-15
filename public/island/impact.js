import * as T from 'three'

// Two short bursts can overlap during a counter. All droplets in each
// burst share one origin and inherit the direction of the contact.
export function impacts(scene,low){
  const g=new T.BufferGeometry(),seeds=[]
  for(let i=0;i<(low?16:38);i++){
    const r=Math.sqrt((i+.5)/38)
    seeds.push(Math.cos(i*2.4)*r,Math.sin(i*2.4)*r,(i*.618)%1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const bursts=[0,1].map(()=>{
    const m=new T.ShaderMaterial({
      uniforms:{age:{value:1},power:{value:1}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`uniform float age,power;
        varying float alpha;
        void main(){
          vec3 v=vec3(2.4*position.x,1.+position.y*2.,.45+position.z*2.6);
          vec3 p=v*power*age;
          p.y-=4.9*age*age;
          vec4 eye=modelViewMatrix*vec4(p,1.);
          alpha=(1.-smoothstep(.016,.25,age))*(.39+.49*position.z);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp((2.1+position.z*2.)/-eye.z,1.,5.);
        }`,
      fragmentShader:`varying float alpha;
        void main(){
          vec2 q=gl_PointCoord-.5;
          gl_FragColor=vec4(.94,.96,1.,alpha*exp(-15.*dot(q,q)));
        }`
    })
    const burst=new T.Points(g,m)
    burst.frustumCulled=false;burst.visible=false;scene.add(burst)
    return burst
  })
  let cursor=0
  return {
    hit(f,direction,heavy){
      const o=bursts[cursor++%2]
      o.visible=true
      const joint=f.bodyHit?f.targets.chest:f.targets.head
      joint.getWorldPosition(o.position)
      o.position.addScaledVector(direction,-.09)
      o.rotation.y=Math.atan2(direction.x,direction.z)
      o.material.uniforms.age.value=0
      o.material.uniforms.power.value=heavy?1.3:.89
    },
    update(dt,active){
      for(const o of bursts)if(o.visible){
        o.material.uniforms.age.value+=dt
        o.visible=active&&o.material.uniforms.age.value<.25
      }
    }
  }
}
