import * as T from 'three'
import {onRoad} from './roads.js'
import {summitZ,causewayHeight} from './highlands.js'
import {land} from './field.js'

// Keep each wake in world space after its tyre has moved on. A single
// batch serves both wheels and survives a stop or a change of vehicle.
export function wheelDust(scene){
  const count=64,quad=new T.PlaneGeometry(1,1)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position',quad.attributes.position)
  const attribute=()=>new T.InstancedBufferAttribute(new Float32Array(count*4),4)
    .setUsage(T.DynamicDrawUsage)
  const origin=attribute(),drift=attribute(),tint=attribute()
  geometry.setAttribute('birth',origin)
  geometry.setAttribute('drift',drift)
  geometry.setAttribute('dustTint',tint)
  geometry.instanceCount=count
  const clock={value:0}
  const cloud=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      attribute vec4 birth,drift,dustTint;
      varying vec2 local;
      varying vec4 pigment;
      void main(){
        float age=clock-birth.w;
        float u=age*drift.w;
        if(u>=1.||dustTint.w<=0.){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float growth=1.-exp(-3.2*u);
        vec3 p=birth.xyz+drift.xyz*growth;
        p.xz+=vec2(.72,.37)*age*age;
        vec4 eye=viewMatrix*vec4(p,1.);
        float width=.23+growth*(.62+drift.y);
        eye.xy+=position.xy*width*vec2(1.38,1.);
        float angle=birth.w*7.+u*drift.x;
        local=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xy;
        pigment=dustTint;
        pigment.w*=smoothstep(.0,.08,u)*(1.-u)*(1.-u)*smoothstep(.6,2.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      varying vec2 local;
      varying vec4 pigment;
      void main(){
        vec2 fold=sin(local.yx*17.+sin(local*24.));
        float edge=length(local+.045*fold);
        float density=(1.-smoothstep(.06,.46,edge))*(1.-smoothstep(.36,.5,length(local)));
        gl_FragColor=vec4(pigment.rgb*(1.+.14*fold.x),density*pigment.w);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  cloud.frustumCulled=false
  cloud.visible=false
  scene.add(cloud)
  const point=new T.Vector3()
  let slot=0,metres=0,until=0
  function emit(car,speed,angle,braking,steer,dt){
    const pace=Math.abs(speed)
    if(pace<2.4)return
    metres+=pace*dt
    if(metres<.81)return
    metres%=.81
    const slip=Math.min(1,Math.abs(steer)*pace*.34+(braking?.78:0))
    for(const wheel of car.wheels){
      if(wheel.name.includes('front')!==(speed<0))continue
      wheel.getWorldPosition(point)
      const {x,z}=point,y=land(x,z)
      if(y<.3||point.y-y>.64)continue
      const stone=causewayHeight(x,z)!=null
      const paved=stone||onRoad(x,z)||Math.abs(x)<6&&Math.abs(z)>246&&Math.abs(z)<326
      if(paved&&slip<.23)continue
      const ash=Math.hypot(x,z-summitZ)<820
      const sand=!ash&&y<4
      const color=paved?[.24,.23,.22]:ash?[.29,.17,.12]:sand?[.66,.48,.29]:[.32,.22,.14]
      const strength=Math.min(1,pace/13)*(paved?.32*slip:.38+.31*slip)
      const side=-Math.sign(wheel.position.x)*(.19+.45*Math.random()+.38*slip)
      const back=-speed*(.016+.015*Math.random())
      origin.setXYZW(slot,x,y+.09,z,clock.value)
      drift.setXYZW(slot,side*Math.cos(angle)+back*Math.sin(angle),.27+.38*Math.random()+.23*slip,
        side*Math.sin(angle)-back*Math.cos(angle),.87+.49*Math.random())
      tint.setXYZW(slot,...color,strength)
      slot=(slot+1)%count
      until=clock.value+1.16
      origin.needsUpdate=drift.needsUpdate=tint.needsUpdate=true
    }
  }
  function update(dt,playing){
    clock.value+=dt
    if(!playing&&until>clock.value){
      clock.value=until
      metres=0
    }
    cloud.visible=playing&&clock.value<until
  }
  return {emit,update}
}
