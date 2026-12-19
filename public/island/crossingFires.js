import * as T from 'three'

export const piers=[33,68,114,153,196,231,259]
const stations=piers.slice(1,-1),offset=7.8
const pulse=`
  float basketPulse(float time,float seed){
    return .94+.12*sin(time*13.+seed)+.08*sin(time*23.4-seed*2.);
  }
`

// The two baskets at a pier overlap across the centre of the road.
// Adjacent piers are far enough apart to evaluate one pair at a time.
export const basketLight=`
  ${pulse}
  float fireStation(vec3 site){
    if(abs(site.y-122.6)>12.||abs(site.x)>${offset+12}||site.z<${stations[0]-12}.||site.z>${stations.at(-1)+12}.)return -1.;
    float station=${stations[0]}.;
    ${stations.slice(1).map((z,i)=>`if(site.z>${(z+stations[i]).toFixed(1)})station=${z}.;`).join('\n')}
    return abs(station-site.z)<12.?station:-1.;
  }
  vec3 basketRay(vec3 site,float station,float side){
    return vec3(side*${offset},122.6,station)-site;
  }
  vec3 basketGlow(vec3 delta,float time,float seed){
    float d2=dot(delta,delta);
    float light=(1.-smoothstep(20.,144.,d2))/(1.+.22*d2);
    return vec3(1.48,.33,.041)*light*basketPulse(time,seed);
  }
`
export const reflectedFire=`
  ${basketLight}
  vec3 bridgeFire(vec3 site,float time){
    float z=fireStation(site);
    if(z<0.)return vec3(0.);
    return basketGlow(basketRay(site,z,-1.),time,z-1.)+
           basketGlow(basketRay(site,z,1.),time,z+1.);
  }
`

export function crossingFires(root,clock,low){
  const group=new T.Group(),bars=[],flames=[]
  root.add(group)
  const part=new T.Object3D(),axis=new T.Vector3(0,1,0),dir=new T.Vector3()
  function beam(a,b,width){
    dir.subVectors(b,a)
    part.position.lerpVectors(a,b,.5)
    part.scale.set(width,dir.length()+width*.42,width)
    part.quaternion.setFromUnitVectors(axis,dir.normalize())
    part.updateMatrix()
    bars.push(part.matrix.clone())
  }
  for(const z of stations)for(const side of [-1,1]){
    const x=side*offset
    const point=(y,r=0,a=0)=>new T.Vector3(x+r*Math.cos(a),y,z+r*Math.sin(a))
    const foot=point(120.2)
    beam(new T.Vector3(side*4,120.2,z),foot,.62)
    for(const end of [-1,1])beam(new T.Vector3(side*4.8,114,z+end*3),foot,.47)
    beam(foot,point(121.6),.42)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=a+Math.PI/4
      beam(point(121.6),point(121.6,.68,a),.19)
      beam(point(121.6,.68,a),point(122.43,1.04,a),.12)
      beam(point(122.36,1,a),point(122.36,1,b),.14)
      beam(point(121.7,.71,a),point(121.7,.71,b),.17)
    }
    for(let i=0;i<(low?5:9);i++){
      part.position.copy(point(121.65,i ? .48 : 0,i*2.4))
      part.quaternion.identity()
      const radius=i ? .43 : .82
      part.scale.set(radius,i?1.66+.48*Math.sin(i*7+z):2.94,radius)
      part.updateMatrix()
      flames.push(part.matrix.clone())
    }
  }
  function batch(geometry,material,poses){
    const mesh=new T.InstancedMesh(geometry,material,poses.length)
    poses.forEach((pose,i)=>mesh.setMatrixAt(i,pose))
    group.add(mesh)
  }
  batch(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0x49332b,metalness:.54,roughness:.58,emissive:0x321107
  }),bars)
  const cone=new T.CylinderGeometry(.018,1,1,7,6).translate(0,.5,0)
  batch(cone,new T.ShaderMaterial({
    uniforms:{fireTime:clock},
    vertexShader:`
      uniform float fireTime;
      varying float heat;
      ${pulse}
      void main(){
        vec3 base=instanceMatrix[3].xyz;
        float seed=base.z+sign(base.x);
        float phase=fireTime*9.3+base.x*7.+base.z*4.;
        float h=position.y;
        vec3 p=position;
        p.xz*=1.+.21*sin(h*9.-phase);
        p.y*=basketPulse(fireTime,floor(base.z+.5)+sign(base.x))+.11*sin(phase);
        vec4 local=instanceMatrix*vec4(p,1.);
        local.xz+=h*h*vec2(.34+.29*sin(phase-h*4.),.28*cos(phase*.74-h*6.+seed));
        heat=h+.12*sin(phase-5.*h);
        gl_Position=projectionMatrix*modelViewMatrix*local;
      }`,
    fragmentShader:`
      varying float heat;
      void main(){
        vec3 tint=mix(vec3(5.,2.15,.42),vec3(2.4,.21,.012),smoothstep(.06,.68,heat));
        gl_FragColor=vec4(tint*(1.-.72*smoothstep(.64,1.,heat)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }),flames)
  return distance=>{group.visible=distance<(low?550:850)}
}
