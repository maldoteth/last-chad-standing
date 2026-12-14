import * as T from 'three'
import {V,tau,cos,sin} from './world.js'

export function makePortal(scene,renderer,low){
  const buffer=new T.WebGLRenderTarget(low?256:512,low?256:512)
  const eye=new T.PerspectiveCamera(78,1,.08,400)
  const mat=new T.ShaderMaterial({
    uniforms:{viewTex:{value:buffer.texture},clock:{value:0}},
    transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D viewTex;uniform float clock;
    void main(){
      vec2 p=2.*st-1.;float a=atan(p.y,p.x),r=length(p);
      float d=r-.79-.04*sin(3.*a+2.*clock)-.027*cos(5.*a-clock*2.3);
      if(d>.16)discard;
      vec3 iridescence=.55+.45*cos(vec3(0.,2.,4.)+a*3.+r*9.+clock*2.);
      vec2 sampleUV=st+p*.06*sin(r*6.-clock)*r;
      vec3 col=texture2D(viewTex,sampleUV).rgb;
      col+=iridescence*.26*r+(.3+iridescence)*exp(-abs(d)*32.)*3.;
      gl_FragColor=vec4(col,1.-smoothstep(.0,.16,d));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const gate=new T.Mesh(new T.PlaneGeometry(3.7,3.7),mat)
  scene.add(gate)
  const dots=new T.BufferGeometry(),v=[]
  for(let i=0;i<400;i++){
    const a=tau*Math.random(),r=1.42+Math.random()**3*.49
    v.push(cos(a)*r,sin(a)*r,Math.random()*.5)
  }
  dots.setAttribute('position',new T.Float32BufferAttribute(v,3))
  const dust=new T.Points(dots,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(30./-p.z,1.,12.);}`,
    fragmentShader:`void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(.5,.87,1.,exp(-18.*dot(p,p)));}`
  }))
  gate.add(dust)
  const destination=new V()
  let last=-1
  return {gate,destination,draw(cam,t){
    if(!gate.visible)return
    mat.uniforms.clock.value=t;dust.rotation.z=t*.5
    gate.quaternion.copy(cam.quaternion)
    if(t-last<(low?.065:.03))return
    last=t
    const direction=destination.clone().multiplyScalar(-1);direction.y=0;direction.normalize()
    eye.position.copy(destination);eye.position.y+=1.7
    eye.lookAt(eye.position.clone().add(direction))
    gate.visible=false
    renderer.setRenderTarget(buffer);renderer.render(scene,eye);renderer.setRenderTarget(null)
    gate.visible=true
  }}
}
