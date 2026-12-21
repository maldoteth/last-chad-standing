import * as T from 'three'
import {onRoad} from './roads.js'
import {road as westRoad} from './west.js'
import {summitZ,causewayHeight} from './highlands.js'
import {land} from './field.js'
import {pier,onSlip} from './scale.js'

export function tyreSurface(x,y,z){
  if(pier(x,z)||onSlip(x,z))return 'deck'
  if(Math.abs(x+136.5)<21.55&&Math.abs(z+139)<5.18)return 'stone'
  if(causewayHeight(x,z)!=null)return 'stone'
  if(Math.abs(x)<6&&Math.abs(z)>246&&Math.abs(z)<326)return 'deck'
  // The western arterial and foundry exit are built separately from
  // the island road grid. Only the twenty central panels are suspended.
  if(westRoad(x,z))return x<=-122&&x>=-202?'deck':'asphalt'
  if(onRoad(x,z))return 'asphalt'
  if(Math.hypot(x,z-summitZ)<820)return 'ash'
  return y<4?'sand':'earth'
}
export const hardSurface=kind=>kind==='stone'||kind==='deck'||kind==='asphalt'

// Keep a short strip behind each trailing wheel. The shared edge
// between samples follows the grade even while the suspension rolls.
function tyreTracks(scene,clock){
  // Two strips at 29 m/s and one sample per .81 m for thirteen seconds.
  const capacity=960,geometry=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage)
  const details=new T.BufferAttribute(new Float32Array(capacity*16),4).setUsage(T.DynamicDrawUsage)
  const indices=[]
  for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+1,i+3,i+2)
  geometry.setIndex(indices)
  geometry.setAttribute('position',points)
  geometry.setAttribute('trace',details)
  const surface=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`
      uniform float clock;
      attribute vec4 trace;
      varying vec3 tread;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float fade=(1.-smoothstep(8.,13.,clock-trace.z))*(1.-smoothstep(32.,58.,-eye.z));
        tread=vec3(trace.xy,trace.w*fade);
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      varying vec3 tread;
      void main(){
        float edge=abs(tread.x);
        float sharp=1.-smoothstep(.06,.32,fwidth(tread.x));
        float groove=1.-smoothstep(.045,.109,abs(edge-.49));
        float pitch=tread.y*34.+edge*3.;
        float lug=smoothstep(.32,.84,sin(pitch))*(1.-smoothstep(.6,2.7,fwidth(pitch)));
        float grain=.89+.11*sin(tread.y*7.+tread.x);
        float ink=(1.-smoothstep(.68,1.,edge))*(1.-sharp*(.35*groove+.22*lug));
        gl_FragColor=vec4(.023,.016,.012,tread.z*ink*grain);
      }
    `
  }))
  surface.frustumCulled=false
  surface.visible=false
  scene.add(surface)
  const ends=new Map()
  let slot=0,until=0
  function write(i,p){
    points.setXYZ(i,p.x-p.dx,p.left,p.z-p.dz)
    points.setXYZ(i+1,p.x+p.dx,p.right,p.z+p.dz)
    details.setXYZW(i,-1,p.run,p.age,p.ink)
    details.setXYZW(i+1,1,p.run,p.age,p.ink)
  }
  function stamp(wheel,x,y,z,angle,width,ink){
    const last=ends.get(wheel)
    const dx=Math.cos(angle)*width,dz=Math.sin(angle)*width
    const left=land(x-dx,z-dz)+.009,right=land(x+dx,z+dz)+.009
    if(Math.max(Math.abs(left-y),Math.abs(right-y))>.14){ends.delete(wheel);return}
    const gap=last?Math.hypot(x-last.x,z-last.z):Infinity
    const linked=gap<1.6&&clock.value-last.age<.5&&
      Math.max(Math.abs(last.left-left),Math.abs(last.right-right))<.12+.55*gap
    const next={x,z,dx,dz,left,right,ink,age:clock.value,run:linked?last.run+gap:0}
    if(linked&&gap>.02&&(ink||last.ink)){
      write(slot,last)
      write(slot+2,next)
      points.addUpdateRange?.(slot*3,12)
      details.addUpdateRange?.(slot*4,16)
      points.needsUpdate=details.needsUpdate=true
      slot=(slot+4)%(capacity*4)
      until=clock.value+13
    }
    ends.set(wheel,next)
  }
  return {stamp,split:()=>ends.clear(),update(playing){
    if(!playing&&until){
      ends.clear()
      details.array.fill(0)
      details.clearUpdateRanges?.()
      details.addUpdateRange?.(0,details.array.length)
      details.needsUpdate=true
      until=0
    }
    surface.visible=playing&&clock.value<until
  }}
}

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
  const tracks=tyreTracks(scene,clock)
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
  function emit(car,speed,angle,braking,steer,dt,rearSlip=0){
    const pace=Math.abs(speed)
    if(pace<2.4)return
    metres+=pace*dt
    if(metres<.81)return
    metres%=.81
    const sideways=speed*Math.sin(rearSlip)
    const slip=Math.min(1,Math.abs(steer)*pace*.34+(braking?.78:0)+Math.abs(sideways)*.28)
    for(const wheel of car.wheels){
      if(wheel.name.includes('front')!==(speed<0))continue
      wheel.getWorldPosition(point)
      const {x,z}=point,y=land(x,z)
      if(y<.3||point.y-y>.64){tracks.split();continue}
      const surface=tyreSurface(x,y,z),paved=hardSurface(surface)
      // Free-rolling rubber leaves a print on loose ground. On hard
      // surfaces it only marks under braking or a loaded turn.
      const scrub=T.MathUtils.smoothstep(slip,.29,.88)
      const ink=(paved?.51*scrub:.25+.21*scrub)*T.MathUtils.smoothstep(pace,2.4,6)
      tracks.stamp(wheel,x,y,z,angle,car.suspension?.167:.143,ink)
      if(paved&&slip<.23)continue
      const ash=surface==='ash',sand=surface==='sand'
      const color=paved?[.24,.23,.22]:ash?[.29,.17,.12]:sand?[.66,.48,.29]:[.32,.22,.14]
      const strength=Math.min(1,pace/13)*(paved?.32*slip:.38+.31*slip)
      const side=-Math.sign(wheel.position.x)*(.19+.45*Math.random()+.38*slip)+sideways*.54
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
    tracks.update(playing)
    if(!playing&&until>clock.value){
      clock.value=until
      metres=0
    }
    cloud.visible=playing&&clock.value<until
  }
  return {emit,update,split:tracks.split}
}
